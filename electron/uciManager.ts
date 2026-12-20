import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

export interface UciOptionDescriptor {
  name: string;
  type: 'check' | 'spin' | 'combo' | 'string' | 'button';
  defaultValue?: string | number | boolean;
  min?: number;
  max?: number;
  vars?: string[];
}

export interface ProbedUciEngine {
  ok: boolean;
  path: string;
  detectedName?: string;
  detectedAuthor?: string;
  options: UciOptionDescriptor[];
  error?: string;
}

export interface EngineConfig {
  id: string;
  name: string;
  path: string;
  enabled: boolean;
  color: string;
  threads: number;
  hash: number;
  multiPv: number;
  syzygyPath?: string;
  customOptions?: Record<string, string | number | boolean>;
}

export interface PvLine {
  multipv: number;
  depth: number;
  seldepth?: number;
  scoreCp: number | null;
  scoreMate: number | null;
  wdl?: [number, number, number];
  nodes: number;
  nps: number;
  tbhits?: number;
  timeMs: number;
  uciMoves: string[];
}

export interface ShamataStudioCandidate {
  move: string;
  obj_cp: number;
  practical_cp: number;
  risk: number;
  fragility?: number;
  volatility_cp?: number;
  depth_jump: number;
  own_gap?: number;
  opp_gap: number;
  root_nodes?: number;
  computer_move: boolean;
  trades_queen?: boolean;
  pv?: string[];
  reason?: string;
}

export interface ShamataStudioReport {
  live?: boolean;
  depth?: number;
  sharpness: number;
  sharpness_label: string;
  obj_wdl: [number, number, number];
  human_wdl: [number, number, number];
  engine_move: string;
  human_move: string;
  human_mode?: boolean;
  style?: string;
  time_pressure?: number;
  eval_net?: string;
  tb_hit?: boolean;
  move_budget_ms?: number;
  ponder_hit?: boolean;
  headline?: string;
  candidates: ShamataStudioCandidate[];
}

export interface EngineLiveState {
  engineId: string;
  name: string;
  color: string;
  status: 'idle' | 'starting' | 'ready' | 'analyzing' | 'error';
  error?: string;
  fen: string;
  isThreatSearch?: boolean;
  depth: number;
  nodes: number;
  nps: number;
  hashfull?: number;
  lines: PvLine[];
  detectedName?: string;
  detectedAuthor?: string;
  studioReport?: ShamataStudioReport | null;
  infoStrings?: string[];
}

const SHAMATA_JSON_PREFIX = 'info string SHAMATA_JSON ';

export function resolveBundledNnueEvalFile(engineExePath: string): string | null {
  if (!engineExePath) return null;
  try {
    const netsDir = path.join(path.dirname(engineExePath), 'nets');
    if (!fs.existsSync(netsDir) || !fs.statSync(netsDir).isDirectory()) {
      return null;
    }
    const candidates = fs
      .readdirSync(netsDir)
      .filter((name) => name.toLowerCase().endsWith('.nnue'))
      .map((name) => {
        const fullPath = path.join(netsDir, name);
        let mtimeMs = 0;
        try {
          mtimeMs = fs.statSync(fullPath).mtimeMs;
        } catch {
          mtimeMs = 0;
        }
        return {
          name,
          fullPath,
          isBootstrap: name.toLowerCase() === 'bootstrap.nnue',
          mtimeMs,
        };
      })
      .sort((a, b) => {
        if (a.isBootstrap !== b.isBootstrap) return a.isBootstrap ? 1 : -1;
        return b.mtimeMs - a.mtimeMs;
      });
    return candidates[0]?.fullPath ?? null;
  } catch {
    return null;
  }
}

function hasValidCustomEvalFile(customOptions?: Record<string, string | number | boolean>): boolean {
  if (!customOptions) return false;
  for (const [k, v] of Object.entries(customOptions)) {
    if (k.toLowerCase() === 'evalfile' && typeof v === 'string') {
      const trimmed = v.trim();
      if (trimmed && trimmed !== '<embedded>' && fs.existsSync(trimmed)) {
        return true;
      }
    }
  }
  return false;
}

export function parseShamataStudioJson(line: string): ShamataStudioReport | null {
  if (!line.startsWith(SHAMATA_JSON_PREFIX)) return null;
  const raw = line.slice(SHAMATA_JSON_PREFIX.length).trim();
  if (!raw.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ShamataStudioReport>;
    if (
      typeof parsed.sharpness !== 'number' ||
      !Array.isArray(parsed.obj_wdl) ||
      !Array.isArray(parsed.human_wdl)
    ) {
      return null;
    }
    return {
      live: Boolean(parsed.live),
      depth: typeof parsed.depth === 'number' ? parsed.depth : undefined,
      sharpness: Math.max(0, Math.min(100, Math.round(parsed.sharpness))),
      sharpness_label: String(parsed.sharpness_label || 'Balanced'),
      obj_wdl: [
        Number(parsed.obj_wdl[0] ?? 0),
        Number(parsed.obj_wdl[1] ?? 0),
        Number(parsed.obj_wdl[2] ?? 0),
      ],
      human_wdl: [
        Number(parsed.human_wdl[0] ?? 0),
        Number(parsed.human_wdl[1] ?? 0),
        Number(parsed.human_wdl[2] ?? 0),
      ],
      engine_move: String(parsed.engine_move || ''),
      human_move: String(parsed.human_move || ''),
      human_mode: typeof parsed.human_mode === 'boolean' ? parsed.human_mode : undefined,
      style: parsed.style ? String(parsed.style) : undefined,
      time_pressure: typeof parsed.time_pressure === 'number' ? parsed.time_pressure : undefined,
      eval_net: parsed.eval_net ? String(parsed.eval_net) : undefined,
      tb_hit: typeof parsed.tb_hit === 'boolean' ? parsed.tb_hit : undefined,
      move_budget_ms:
        typeof parsed.move_budget_ms === 'number' && Number.isFinite(parsed.move_budget_ms)
          ? parsed.move_budget_ms
          : undefined,
      ponder_hit: typeof parsed.ponder_hit === 'boolean' ? parsed.ponder_hit : undefined,
      headline:
        typeof parsed.headline === 'string' && parsed.headline.length > 0
          ? parsed.headline
          : undefined,
      candidates: Array.isArray(parsed.candidates)
        ? parsed.candidates.slice(0, 5).map((c) => ({
            move: String(c.move || ''),
            obj_cp: Number(c.obj_cp ?? 0),
            practical_cp: Number(c.practical_cp ?? 0),
            risk: Math.max(0, Math.min(100, Number(c.risk ?? 0))),
            fragility: typeof c.fragility === 'number' ? Math.max(0, Math.min(100, c.fragility)) : undefined,
            volatility_cp: typeof c.volatility_cp === 'number' ? c.volatility_cp : undefined,
            depth_jump: Number(c.depth_jump ?? 0),
            own_gap: typeof c.own_gap === 'number' ? c.own_gap : undefined,
            opp_gap: Number(c.opp_gap ?? 0),
            root_nodes: typeof c.root_nodes === 'number' ? c.root_nodes : undefined,
            computer_move: Boolean(c.computer_move),
            trades_queen: typeof c.trades_queen === 'boolean' ? c.trades_queen : undefined,
            pv: Array.isArray(c.pv)
              ? c.pv.filter((m): m is string => typeof m === 'string' && m.length > 0)
              : undefined,
            reason: c.reason ? String(c.reason) : undefined,
          }))
        : [],
    };
  } catch {
    return null;
  }
}

export interface DiscoveredEngine {
  name: string;
  path: string;
}

export interface BatchEvalRequestItem {
  nodeId: string;
  fen: string;
}

export interface BatchEvalResultItem {
  nodeId: string;
  fen: string;
  scoreCp: number | null;
  scoreMate: number | null;
  bestMoveUci: string | null;
  wdl?: [number, number, number];
  pvUci?: string[];
}

export function parseUciInfoLine(
  line: string,
  turn: 'w' | 'b'
): {
  depth?: number;
  seldepth?: number;
  multipv?: number;
  scoreCp?: number | null;
  scoreMate?: number | null;
  isBound?: boolean;
  wdl?: [number, number, number];
  nodes?: number;
  nps?: number;
  tbhits?: number;
  hashfull?: number;
  timeMs?: number;
  uciMoves?: string[];
} | null {
  if (!line.startsWith('info ')) return null;
  // Ignore pure string info lines
  if (line.startsWith('info string ')) return null;

  const tokens = line.trim().split(/\s+/);
  let depth: number | undefined;
  let seldepth: number | undefined;
  let multipv: number | undefined;
  let scoreCp: number | null | undefined;
  let scoreMate: number | null | undefined;
  let isBound = false;
  let wdl: [number, number, number] | undefined;
  let nodes: number | undefined;
  let nps: number | undefined;
  let tbhits: number | undefined;
  let hashfull: number | undefined;
  let timeMs: number | undefined;
  let uciMoves: string[] | undefined;

  const sign = turn === 'w' ? 1 : -1;

  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    switch (t) {
      case 'depth':
        depth = Number(tokens[++i]);
        break;
      case 'seldepth':
        seldepth = Number(tokens[++i]);
        break;
      case 'multipv':
        multipv = Number(tokens[++i]);
        break;
      case 'score': {
        const kind = tokens[++i];
        const rawVal = Number(tokens[++i]);
        if (kind === 'cp' && Number.isFinite(rawVal)) {
          scoreCp = rawVal * sign;
          scoreMate = null;
        } else if (kind === 'mate' && Number.isFinite(rawVal)) {
          scoreMate = rawVal * sign;
          scoreCp = null;
        }
        if (tokens[i + 1] === 'lowerbound' || tokens[i + 1] === 'upperbound') {
          isBound = true;
          i += 1;
        }
        break;
      }
      case 'wdl': {
        const w = Number(tokens[++i]);
        const d = Number(tokens[++i]);
        const l = Number(tokens[++i]);
        if (Number.isFinite(w) && Number.isFinite(d) && Number.isFinite(l)) {
          wdl = turn === 'w' ? [w, d, l] : [l, d, w];
        }
        break;
      }
      case 'nodes':
        nodes = Number(tokens[++i]);
        break;
      case 'nps':
        nps = Number(tokens[++i]);
        break;
      case 'tbhits':
        tbhits = Number(tokens[++i]);
        break;
      case 'hashfull':
        hashfull = Number(tokens[++i]);
        break;
      case 'time':
        timeMs = Number(tokens[++i]);
        break;
      case 'pv':
        uciMoves = tokens.slice(i + 1);
        i = tokens.length;
        break;
      default:
        break;
    }
  }

  return {
    depth,
    seldepth,
    multipv,
    scoreCp,
    scoreMate,
    isBound,
    wdl,
    nodes,
    nps,
    tbhits,
    hashfull,
    timeMs,
    uciMoves,
  };
}

export function resolveValidSyzygyPath(rawPath?: string): string | null {
  if (!rawPath || !rawPath.trim()) return null;
  const validDirs = rawPath
    .split(path.delimiter)
    .map((d) => d.trim())
    .filter((d) => Boolean(d) && fs.existsSync(d));
  if (validDirs.length === 0) return null;
  return validDirs.join(path.delimiter);
}

export function resolveEffectivePlaySyzygyPath(
  explicitSyzygyPath: string | undefined,
  enginePath: string,
  configuredEngines: Array<Pick<EngineConfig, 'path' | 'syzygyPath' | 'enabled' | 'name'>>
): string | undefined {
  const trimmedExplicit = typeof explicitSyzygyPath === 'string' ? explicitSyzygyPath.trim() : '';
  if (trimmedExplicit) return trimmedExplicit;

  const normalizedTarget = enginePath ? path.resolve(enginePath).toLowerCase() : '';
  if (normalizedTarget) {
    const byPath = configuredEngines.find(
      (cfg) =>
        Boolean(cfg.path) &&
        path.resolve(cfg.path).toLowerCase() === normalizedTarget &&
        Boolean(cfg.syzygyPath?.trim())
    );
    if (byPath?.syzygyPath?.trim()) return byPath.syzygyPath.trim();
  }

  const enabledFallback = configuredEngines.find(
    (cfg) => cfg.enabled && Boolean(cfg.syzygyPath?.trim())
  );
  if (enabledFallback?.syzygyPath?.trim()) return enabledFallback.syzygyPath.trim();

  const shamataFallback = configuredEngines.find(
    (cfg) => /shamata/i.test(cfg.name || cfg.path || '') && Boolean(cfg.syzygyPath?.trim())
  );
  return shamataFallback?.syzygyPath?.trim() || undefined;
}

export function computeWarmWorkerSyzygyOptionUpdate(
  rawSyzygyPath: string | undefined,
  lastApplied: string | null
): { shouldSendOption: boolean; optionValue: string; nextLastApplied: string | null } {
  const desiredSyzygy = typeof rawSyzygyPath === 'string' ? rawSyzygyPath.trim() : '';
  const validSyz = desiredSyzygy ? resolveValidSyzygyPath(desiredSyzygy) : null;
  if (validSyz) {
    if (lastApplied !== validSyz) {
      return { shouldSendOption: true, optionValue: validSyz, nextLastApplied: validSyz };
    }
    return { shouldSendOption: false, optionValue: validSyz, nextLastApplied: lastApplied };
  }
  if (lastApplied) {
    return { shouldSendOption: true, optionValue: '', nextLastApplied: '' };
  }
  return { shouldSendOption: false, optionValue: '', nextLastApplied: lastApplied };
}

class SingleUciProcess {
  public config: EngineConfig;
  private proc: ChildProcessWithoutNullStreams | null = null;
  private supportedOptions = new Map<string, string>(); // lowerCaseName -> exactOptionName
  private isUciInitialized = false;
  private isSearching = false;
  private isStopping = false;
  private pendingSearch: { fen: string; isThreatSearch: boolean; maxDepth: number } | null = null;
  private activeFen = '';
  private activeTurn: 'w' | 'b' = 'w';
  private activeIsThreat = false;
  private awaitingReadyForSearch = false;
  private readyWatchdog: NodeJS.Timeout | null = null;
  private lineMap = new Map<number, PvLine>();
  private state: EngineLiveState;
  private onDirty: () => void;
  private disposed = false;

  constructor(config: EngineConfig, onDirty: () => void) {
    this.config = { ...config };
    this.onDirty = onDirty;
    this.state = {
      engineId: config.id,
      name: config.name,
      color: config.color,
      status: config.enabled ? 'starting' : 'idle',
      fen: '',
      depth: 0,
      nodes: 0,
      nps: 0,
      lines: [],
    };
  }

  public getState(): EngineLiveState {
    return {
      ...this.state,
      lines: Array.from(this.lineMap.values())
        .sort((a, b) => a.multipv - b.multipv)
        .slice(0, this.config.multiPv),
    };
  }

  public startIfNeeded(): void {
    if (this.disposed || !this.config.enabled || this.proc) return;

    if (!fs.existsSync(this.config.path)) {
      this.state.status = 'error';
      this.state.error = `Bestand niet gevonden: ${this.config.path}`;
      this.onDirty();
      return;
    }

    try {
      this.state.status = 'starting';
      this.state.error = undefined;
      this.onDirty();

      const cwd = path.dirname(this.config.path);
      this.proc = spawn(this.config.path, [], {
        cwd,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      this.proc.on('error', (err) => {
        this.state.status = 'error';
        this.state.error = err.message;
        this.proc = null;
        this.isUciInitialized = false;
        this.onDirty();
      });

      this.proc.on('exit', (code) => {
        if (!this.disposed && this.config.enabled) {
          this.state.status = code === 0 ? 'idle' : 'error';
          if (code !== 0 && code !== null) {
            this.state.error = `Engine gestopt (code ${code})`;
          }
        }
        this.proc = null;
        this.isUciInitialized = false;
        this.isSearching = false;
        this.onDirty();
      });

      const rl = readline.createInterface({ input: this.proc.stdout });
      rl.on('line', (rawLine) => this.handleStdoutLine(rawLine.trim()));

      this.send('uci');
    } catch (err) {
      this.state.status = 'error';
      this.state.error = err instanceof Error ? err.message : String(err);
      this.onDirty();
    }
  }

  public updateConfig(next: EngineConfig): void {
    const pathChanged = next.path !== this.config.path;
    const enabledChanged = next.enabled !== this.config.enabled;
    const optsChanged =
      next.threads !== this.config.threads ||
      next.hash !== this.config.hash ||
      next.multiPv !== this.config.multiPv ||
      next.syzygyPath !== this.config.syzygyPath ||
      JSON.stringify(next.customOptions ?? {}) !==
        JSON.stringify(this.config.customOptions ?? {});

    this.config = { ...next };
    this.state.name = next.name;
    this.state.color = next.color;

    if (pathChanged || (enabledChanged && !next.enabled)) {
      this.killProcess();
      this.state.status = next.enabled ? 'starting' : 'idle';
      this.lineMap.clear();
      this.onDirty();
      if (next.enabled) {
        this.startIfNeeded();
      }
      return;
    }

    if (enabledChanged && next.enabled) {
      this.startIfNeeded();
      return;
    }

    if (optsChanged && this.proc && this.isUciInitialized) {
      const resumeJob = this.pendingSearch ??
        (this.isSearching && this.activeFen
          ? { fen: this.activeFen, isThreatSearch: this.activeIsThreat, maxDepth: 40 }
          : null);
      this.killProcess();
      this.state.status = next.enabled ? 'starting' : 'idle';
      this.lineMap.clear();
      this.state.studioReport = null;
      this.state.infoStrings = [];
      if (next.enabled) {
        if (resumeJob) {
          this.pendingSearch = resumeJob;
        }
        this.startIfNeeded();
      }
      this.onDirty();
      return;
    }
    this.onDirty();
  }

  public requestSearch(fen: string, isThreatSearch = false, maxDepth = 40): void {
    if (!this.config.enabled) return;
    this.pendingSearch = { fen, isThreatSearch, maxDepth };

    if (!this.proc) {
      this.startIfNeeded();
      return;
    }

    if (!this.isUciInitialized) {
      return;
    }

    // Already waiting for 'bestmove' (stop) or 'readyok' (isready) -> update pendingSearch and ensure watchdog is armed!
    if (this.isStopping || this.awaitingReadyForSearch) {
      if (!this.readyWatchdog) {
        this.armReadyWatchdog();
      }
      return;
    }

    if (this.isSearching) {
      this.isStopping = true;
      this.send('stop');
      this.armReadyWatchdog();
      return;
    }

    this.awaitingReadyForSearch = true;
    this.send('isready');
    this.armReadyWatchdog();
  }

  public stopSearch(): void {
    this.pendingSearch = null;
    this.awaitingReadyForSearch = false;
    this.clearReadyWatchdog();
    if (this.proc && this.isSearching && !this.isStopping) {
      this.isStopping = true;
      this.send('stop');
    }
    if (this.state.status === 'analyzing') {
      this.state.status = 'ready';
      this.onDirty();
    }
  }

  private armReadyWatchdog(): void {
    this.clearReadyWatchdog();
    this.readyWatchdog = setTimeout(() => {
      this.readyWatchdog = null;
      if (this.disposed || !this.proc || !this.config.enabled) return;
      if ((this.awaitingReadyForSearch || this.isStopping) && this.pendingSearch) {
        this.isStopping = false;
        this.isSearching = false;
        this.awaitingReadyForSearch = false;
        const job = this.pendingSearch;
        this.pendingSearch = null;
        this.launchSearchNow(job.fen, job.isThreatSearch, job.maxDepth);
      }
    }, 1500);
  }

  private clearReadyWatchdog(): void {
    if (this.readyWatchdog) {
      clearTimeout(this.readyWatchdog);
      this.readyWatchdog = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearReadyWatchdog();
    this.killProcess();
  }

  private killProcess(): void {
    this.clearReadyWatchdog();
    if (!this.proc) return;
    try {
      this.proc.stdin.write('quit\n');
    } catch {
      // ignore
    }
    const p = this.proc;
    this.proc = null;
    this.isUciInitialized = false;
    this.isSearching = false;
    this.isStopping = false;
    this.awaitingReadyForSearch = false;
    setTimeout(() => {
      try {
        p.kill();
      } catch {
        // ignore
      }
    }, 250);
  }

  private send(cmd: string): void {
    if (!this.proc || !this.proc.stdin.writable) return;
    const sanitized = cmd.replace(/[\r\n]+/g, ' ').trim();
    if (!sanitized) return;
    try {
      this.proc.stdin.write(`${sanitized}\n`);
    } catch {
      // ignore write error
    }
  }

  private applyEngineOptions(): void {
    // Apply user custom UCI options first, then enforce core studio controls
    if (this.config.customOptions) {
      for (const [optName, optVal] of Object.entries(this.config.customOptions)) {
        if (optVal === undefined || optVal === null) continue;
        const lower = optName.toLowerCase();
        if (lower === 'humanmode' || lower === 'broadcastjson' || lower === 'style') {
          continue;
        }
        if (
          lower === 'bookfile' &&
          typeof optVal === 'string' &&
          optVal.trim() &&
          !fs.existsSync(optVal.trim())
        ) {
          continue;
        }
        if (
          lower === 'evalfile' &&
          typeof optVal === 'string' &&
          optVal.trim() &&
          optVal.trim() !== '<embedded>' &&
          !fs.existsSync(optVal.trim())
        ) {
          continue;
        }
        this.setOptionIfSupported(optName, typeof optVal === 'boolean' ? String(optVal) : optVal);
      }
    }
    if (this.supportedOptions.has('evalfile') && !hasValidCustomEvalFile(this.config.customOptions)) {
      const bundledNet = resolveBundledNnueEvalFile(this.config.path);
      if (bundledNet) {
        this.setOptionIfSupported('EvalFile', bundledNet);
      }
    }
    this.setOptionIfSupported('Threads', this.config.threads);
    this.setOptionIfSupported('Hash', this.config.hash);
    this.setOptionIfSupported('MultiPV', this.config.multiPv);
    const showWdlOpt = this.config.customOptions?.UCI_ShowWDL;
    this.setOptionIfSupported('UCI_ShowWDL', showWdlOpt === false ? 'false' : 'true');
    this.applyStudioAnalysisOptions();
    const syz = resolveValidSyzygyPath(this.config.syzygyPath);
    if (syz) {
      this.setOptionIfSupported('SyzygyPath', syz);
    }
  }

  private applyStudioAnalysisOptions(): void {
    const humanModeVal =
      this.config.customOptions?.HumanMode === undefined
        ? true
        : Boolean(this.config.customOptions.HumanMode);
    const broadcastJsonVal =
      this.config.customOptions?.BroadcastJson === undefined
        ? true
        : Boolean(this.config.customOptions.BroadcastJson);
    this.setOptionIfSupported('HumanMode', humanModeVal ? 'true' : 'false');
    this.setOptionIfSupported('BroadcastJson', broadcastJsonVal ? 'true' : 'false');
    const styleVal = String(this.config.customOptions?.Style || 'Practical').trim() || 'Practical';
    this.setOptionIfSupported('Style', styleVal);
  }

  private setOptionIfSupported(name: string, value: string | number | boolean): void {
    const exact = this.supportedOptions.get(name.toLowerCase());
    if (!exact) return;
    this.send(`setoption name ${exact} value ${value}`);
  }

  private handleStdoutLine(line: string): void {
    if (!line) return;

    if (line.startsWith('id name ')) {
      this.state.detectedName = line.slice('id name '.length).trim();
      this.onDirty();
      return;
    }

    if (line.startsWith('id author ')) {
      this.state.detectedAuthor = line.slice('id author '.length).trim();
      return;
    }

    if (line.startsWith('option name ')) {
      const match = /^option name (.+?) type /.exec(line);
      if (match) {
        const optName = match[1].trim();
        this.supportedOptions.set(optName.toLowerCase(), optName);
      }
      return;
    }

    if (line === 'uciok') {
      this.isUciInitialized = true;
      this.applyEngineOptions();
      if (this.pendingSearch) {
        this.awaitingReadyForSearch = true;
        this.send('isready');
      } else {
        this.state.status = 'ready';
        this.onDirty();
      }
      return;
    }

    if (line === 'readyok') {
      this.clearReadyWatchdog();
      this.isStopping = false;
      this.isSearching = false;
      this.awaitingReadyForSearch = false;
      if (this.pendingSearch) {
        const job = this.pendingSearch;
        this.pendingSearch = null;
        this.launchSearchNow(job.fen, job.isThreatSearch, job.maxDepth);
      } else {
        this.state.status = 'ready';
        this.onDirty();
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      this.clearReadyWatchdog();
      this.isSearching = false;
      this.isStopping = false;
      if (this.pendingSearch) {
        this.awaitingReadyForSearch = true;
        this.send('isready');
        this.armReadyWatchdog();
        return;
      }
      if (!this.awaitingReadyForSearch) {
        this.state.status = 'ready';
      }
      this.onDirty();
      return;
    }

    if (line.startsWith('info ')) {
      // Ignore stale info output if another search is stopping or queued
      if (this.isStopping || this.awaitingReadyForSearch || this.pendingSearch) return;

      if (line.startsWith(SHAMATA_JSON_PREFIX)) {
        const report = parseShamataStudioJson(line);
        if (report) {
          this.state.studioReport = report;
          this.onDirty();
        }
        return;
      }

      if (line.startsWith('info string ')) {
        const msg = line.slice('info string '.length).trim();
        if (msg) {
          const prevList = this.state.infoStrings ?? [];
          if (prevList[prevList.length - 1] !== msg) {
            this.state.infoStrings = [...prevList.slice(-11), msg];
            this.onDirty();
          }
        }
        return;
      }

      const parsed = parseUciInfoLine(line, this.activeTurn);
      if (!parsed) return;

      if (parsed.nodes !== undefined) this.state.nodes = parsed.nodes;
      if (parsed.nps !== undefined) this.state.nps = parsed.nps;
      if (parsed.hashfull !== undefined) this.state.hashfull = parsed.hashfull;

      // Only update PV table for complete lines (not upperbound/lowerbound aspiration fails without full PV)
      if (
        parsed.uciMoves &&
        parsed.uciMoves.length > 0 &&
        parsed.depth !== undefined &&
        !parsed.isBound
      ) {
        const mpv = parsed.multipv ?? 1;
        if (mpv <= this.config.multiPv) {
          const prev = this.lineMap.get(mpv);
          this.lineMap.set(mpv, {
            multipv: mpv,
            depth: parsed.depth,
            seldepth: parsed.seldepth ?? prev?.seldepth,
            scoreCp: parsed.scoreCp !== undefined ? parsed.scoreCp : (prev?.scoreCp ?? null),
            scoreMate:
              parsed.scoreMate !== undefined ? parsed.scoreMate : (prev?.scoreMate ?? null),
            wdl: parsed.wdl ?? prev?.wdl,
            nodes: parsed.nodes ?? this.state.nodes,
            nps: parsed.nps ?? this.state.nps,
            tbhits: parsed.tbhits ?? prev?.tbhits,
            timeMs: parsed.timeMs ?? prev?.timeMs ?? 0,
            uciMoves: parsed.uciMoves,
          });
          if (mpv === 1 && parsed.depth >= this.state.depth) {
            this.state.depth = parsed.depth;
          }
          this.onDirty();
        }
      }
    }
  }

  private launchSearchNow(fen: string, isThreatSearch: boolean, maxDepth: number): void {
    this.activeFen = fen;
    this.activeTurn = fen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
    this.activeIsThreat = isThreatSearch;
    this.lineMap.clear();
    this.state.fen = fen;
    this.state.isThreatSearch = isThreatSearch;
    this.state.depth = 0;
    this.state.nodes = 0;
    this.state.nps = 0;
    this.state.studioReport = null;
    this.state.infoStrings = [];
    this.state.status = 'analyzing';
    this.isSearching = true;
    this.onDirty();

    this.applyStudioAnalysisOptions();
    this.send(`position fen ${fen}`);
    this.send(`go depth ${maxDepth}`);
  }
}

export type PlayWorkerSlot = 'sparring' | 'match_a' | 'match_b' | `lichess_bot_${string}`;

export interface PlayClockSpec {
  wtimeMs: number;
  btimeMs: number;
  wincMs: number;
  bincMs: number;
}

interface ActivePlayRequest {
  sessionId: string;
  turn: 'w' | 'b';
  startedAtMs: number;
  appliedElo: number | null;
  lastCp: number | null;
  lastMate: number | null;
  lastDepth: number;
  lastNodes: number;
  lastNps: number;
  lastPvUci: string[];
  lastPvBestMove: string | null;
  canceled: boolean;
  softTimer: NodeJS.Timeout | null;
  hardTimer: NodeJS.Timeout | null;
  resolve: (result: {
    bestMove: string | null;
    scoreCp: number | null;
    scoreMate: number | null;
    depth?: number;
    nodes?: number;
    nps?: number;
    pvUci?: string[];
    elapsedMs?: number;
    appliedElo?: number | null;
    canceled?: boolean;
    error?: string;
  }) => void;
}

/**
 * Dedicated persistent UCI engine worker for Sparring / Play mode.
 * Keeps the engine process warm between moves, supports full move history (3-fold repetition),
 * guarantees responsive moves with soft-stop + hard-stop safety, and supports Move Now & Cancel.
 */
class PersistentUciPlayWorker {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private enginePath = '';
  private uciReady = false;
  private supportedOptions = new Map<string, { exact: string; min?: number; max?: number }>();
  private lastEloApplied: number | null | undefined = undefined;
  private lastResolvedAppliedElo: number | null = null;
  private lastThreadsApplied: number | undefined = undefined;
  private lastHashApplied: number | undefined = undefined;
  private lastSyzygyPathApplied: string | null = null;
  private initPromise: Promise<void> | null = null;
  private readyWaiters: Array<() => void> = [];
  private activeRequest: ActivePlayRequest | null = null;

  public async playMove(payload: {
    sessionId: string;
    enginePath: string;
    startFen: string;
    uciMoves: string[];
    fen: string;
    movetimeMs: number;
    clock?: PlayClockSpec | null;
    moveOverheadMs?: number;
    ponder?: boolean;
    threads?: number;
    hash?: number;
    syzygyPath?: string;
    eloLimit?: number | null;
    customOptions?: Record<string, string | number | boolean>;
    isNewGame?: boolean;
  }): Promise<{
    bestMove: string | null;
    scoreCp: number | null;
    scoreMate: number | null;
    depth?: number;
    nodes?: number;
    nps?: number;
    pvUci?: string[];
    elapsedMs?: number;
    appliedElo?: number | null;
    canceled?: boolean;
    error?: string;
  }> {
    if (!fs.existsSync(payload.enginePath)) {
      return {
        bestMove: null,
        scoreCp: null,
        scoreMate: null,
        error: `Engine bestand niet gevonden: ${payload.enginePath}`,
      };
    }

    // Cancel any previous in-flight move cleanly
    this.cancelCurrentMove();

    try {
      await this.ensureEngineStarted(payload.enginePath);
    } catch (err) {
      return {
        bestMove: null,
        scoreCp: null,
        scoreMate: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }

    // Apply user custom UCI options if provided (strength options are controlled exclusively by applyPlayStrength)
    if (payload.customOptions) {
      for (const [k, v] of Object.entries(payload.customOptions)) {
        if (v === undefined || v === null) continue;
        const lower = k.toLowerCase();
        if (lower === 'uci_limitstrength' || lower === 'uci_elo' || lower === 'skill level') {
          continue;
        }
        if (
          lower === 'bookfile' &&
          typeof v === 'string' &&
          v.trim() &&
          !fs.existsSync(v.trim())
        ) {
          continue;
        }
        if (
          lower === 'evalfile' &&
          typeof v === 'string' &&
          v.trim() &&
          v.trim() !== '<embedded>' &&
          !fs.existsSync(v.trim())
        ) {
          continue;
        }
        this.setOption(lower, typeof v === 'boolean' ? String(v) : v);
      }
    }
    if (this.supportedOptions.has('evalfile') && !hasValidCustomEvalFile(payload.customOptions)) {
      const bundledNet = resolveBundledNnueEvalFile(payload.enginePath);
      if (bundledNet) {
        this.setOption('evalfile', bundledNet);
      }
    }

    const desiredThreads =
      typeof payload.threads === 'number' && payload.threads >= 1
        ? Math.min(64, Math.round(payload.threads))
        : undefined;
    if (desiredThreads !== undefined && this.lastThreadsApplied !== desiredThreads) {
      this.setOption('threads', desiredThreads);
      this.lastThreadsApplied = desiredThreads;
    }

    const desiredHash =
      typeof payload.hash === 'number' && payload.hash >= 8
        ? Math.min(4096, Math.round(payload.hash))
        : undefined;
    if (desiredHash !== undefined && this.lastHashApplied !== desiredHash) {
      this.setOption('hash', desiredHash);
      this.lastHashApplied = desiredHash;
    }

    const syzUpdate = computeWarmWorkerSyzygyOptionUpdate(
      payload.syzygyPath,
      this.lastSyzygyPathApplied
    );
    if (syzUpdate.shouldSendOption) {
      this.setOption('syzygypath', syzUpdate.optionValue);
    }
    this.lastSyzygyPathApplied = syzUpdate.nextLastApplied;

    const overheadMs =
      typeof payload.moveOverheadMs === 'number' && Number.isFinite(payload.moveOverheadMs)
        ? Math.max(0, Math.min(2000, Math.round(payload.moveOverheadMs)))
        : 0;
    if (overheadMs > 0 && this.supportedOptions.has('move overhead')) {
      this.setOption('move overhead', overheadMs);
    }
    if (typeof payload.ponder === 'boolean' && this.supportedOptions.has('ponder')) {
      this.setOption('ponder', String(payload.ponder));
    }

    // Apply strength / Elo configuration if changed
    const normalizedElo = payload.eloLimit && payload.eloLimit > 0 ? payload.eloLimit : null;
    if (this.lastEloApplied !== normalizedElo) {
      this.lastResolvedAppliedElo = this.applyPlayStrength(normalizedElo);
      this.lastEloApplied = normalizedElo;
    }

    if (payload.isNewGame) {
      this.send('ucinewgame');
    }

    // Wait for engine readyok before sending position + go
    const readyOk = await this.waitForReady(8000);
    if (!readyOk) {
      this.dispose();
      return {
        bestMove: null,
        scoreCp: null,
        scoreMate: null,
        error: 'Engine reageerde niet op tijd op isready.',
      };
    }

    const turn: 'w' | 'b' = payload.fen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
    const movetime = Math.max(100, Math.min(20000, Math.round(payload.movetimeMs || 1200)));
    const clock = payload.clock ?? null;
    const activeSideTimeMs = clock
      ? Math.max(50, Math.round(turn === 'w' ? clock.wtimeMs : clock.btimeMs))
      : movetime;
    const softBudgetMs = clock
      ? Math.min(45000, Math.max(3500, activeSideTimeMs + 1500))
      : movetime + 2200;
    const hardBudgetMs = clock ? softBudgetMs + 5000 : movetime + 6500;

    return new Promise((resolve) => {
      const req: ActivePlayRequest = {
        sessionId: payload.sessionId,
        turn,
        startedAtMs: Date.now(),
        appliedElo: this.lastResolvedAppliedElo,
        lastCp: null,
        lastMate: null,
        lastDepth: 0,
        lastNodes: 0,
        lastNps: 0,
        lastPvUci: [],
        lastPvBestMove: null,
        canceled: false,
        softTimer: null,
        hardTimer: null,
        resolve,
      };
      this.activeRequest = req;

      // Soft guard: ask engine to stop nicely if it exceeds budget
      req.softTimer = setTimeout(() => {
        if (this.activeRequest === req && !req.canceled) {
          this.send('stop');
        }
      }, softBudgetMs);

      // Hard guard: never hang forever even if a third-party engine stalls
      req.hardTimer = setTimeout(() => {
        if (this.activeRequest === req) {
          this.completeActiveRequest(
            req.lastPvBestMove,
            req.lastPvBestMove ? undefined : 'Engine reageerde niet op tijd op stop.'
          );
          if (!req.lastPvBestMove) {
            this.dispose();
          }
        }
      }, hardBudgetMs);

      const isInitial =
        payload.startFen.trim() ===
        'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
      const posPrefix = isInitial ? 'position startpos' : `position fen ${payload.startFen}`;
      const movesPart =
        payload.uciMoves && payload.uciMoves.length > 0
          ? ` moves ${payload.uciMoves.join(' ')}`
          : '';

      this.send(`${posPrefix}${movesPart}`);
      if (clock) {
        const rawWt = turn === 'w' ? clock.wtimeMs - overheadMs : clock.wtimeMs;
        const rawBt = turn === 'b' ? clock.btimeMs - overheadMs : clock.btimeMs;
        const wt = Math.max(50, Math.round(rawWt));
        const bt = Math.max(50, Math.round(rawBt));
        const wi = Math.max(0, Math.round(clock.wincMs));
        const bi = Math.max(0, Math.round(clock.bincMs));
        this.send(`go wtime ${wt} btime ${bt} winc ${wi} binc ${bi}`);
      } else {
        this.send(`go movetime ${movetime}`);
      }
    });
  }

  public forceMoveNow(): void {
    if (this.activeRequest && !this.activeRequest.canceled) {
      this.send('stop');
    }
  }

  public cancelCurrentMove(): void {
    if (!this.activeRequest) return;
    const req = this.activeRequest;
    req.canceled = true;
    this.clearTimers(req);
    this.activeRequest = null;
    this.send('stop');
    req.resolve({ bestMove: null, scoreCp: null, scoreMate: null, canceled: true });
  }

  public dispose(): void {
    this.cancelCurrentMove();
    this.readyWaiters.forEach((fn) => fn());
    this.readyWaiters = [];
    this.uciReady = false;
    this.initPromise = null;
    this.lastEloApplied = undefined;
    this.lastResolvedAppliedElo = null;
    this.lastThreadsApplied = undefined;
    this.lastHashApplied = undefined;
    this.lastSyzygyPathApplied = null;
    this.supportedOptions.clear();
    if (this.proc) {
      const p = this.proc;
      this.proc = null;
      try {
        p.stdin.write('quit\n');
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          p.kill();
        } catch {
          // ignore
        }
      }, 150);
    }
    this.enginePath = '';
  }

  private async ensureEngineStarted(targetPath: string): Promise<void> {
    if (this.proc && this.uciReady && this.enginePath.toLowerCase() === targetPath.toLowerCase()) {
      return;
    }

    if (this.proc && this.enginePath.toLowerCase() !== targetPath.toLowerCase()) {
      this.dispose();
    }

    if (this.initPromise && this.enginePath.toLowerCase() === targetPath.toLowerCase()) {
      return this.initPromise;
    }

    this.enginePath = targetPath;
    this.uciReady = false;
    this.supportedOptions.clear();
    this.lastEloApplied = undefined;
    this.lastResolvedAppliedElo = null;
    this.lastThreadsApplied = undefined;
    this.lastHashApplied = undefined;
    this.lastSyzygyPathApplied = null;

    this.initPromise = new Promise<void>((resolve, reject) => {
      const proc = spawn(targetPath, [], {
        cwd: path.dirname(targetPath),
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      this.proc = proc;

      let settled = false;
      const initTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.dispose();
          reject(new Error('UCI initialisatie van engine duurde te lang.'));
        }
      }, 10000);

      proc.on('error', (err) => {
        clearTimeout(initTimeout);
        if (!settled) {
          settled = true;
          this.dispose();
          reject(err);
        } else if (this.activeRequest) {
          this.completeActiveRequest(null, err.message);
        }
      });

      proc.on('exit', () => {
        clearTimeout(initTimeout);
        if (this.proc === proc) {
          this.proc = null;
          this.uciReady = false;
          this.initPromise = null;
        }
        if (this.activeRequest) {
          this.completeActiveRequest(
            this.activeRequest.lastPvBestMove,
            this.activeRequest.lastPvBestMove ? undefined : 'Engine-proces is onverwacht gestopt.'
          );
        }
      });

      const rl = readline.createInterface({ input: proc.stdout });
      rl.on('line', (raw) => {
        const line = raw.trim();
        if (!line) return;

        if (line.startsWith('option name ')) {
          const nameMatch = /^option name (.+?) type /.exec(line);
          if (nameMatch) {
            const exact = nameMatch[1].trim();
            const minMatch = /\bmin\s+(-?\d+)/.exec(line);
            const maxMatch = /\bmax\s+(-?\d+)/.exec(line);
            this.supportedOptions.set(exact.toLowerCase(), {
              exact,
              min: minMatch ? Number(minMatch[1]) : undefined,
              max: maxMatch ? Number(maxMatch[1]) : undefined,
            });
          }
          return;
        }

        if (line === 'uciok') {
          clearTimeout(initTimeout);
          this.uciReady = true;
          this.setOption('threads', 2);
          this.setOption('hash', 128);
          if (!settled) {
            settled = true;
            resolve();
          }
          return;
        }

        if (line === 'readyok') {
          const waiters = this.readyWaiters.splice(0, this.readyWaiters.length);
          waiters.forEach((fn) => fn());
          return;
        }

        if (line.startsWith('info ') && this.activeRequest) {
          const info = parseUciInfoLine(line, this.activeRequest.turn);
          if (info && !info.isBound) {
            if (typeof info.depth === 'number' && info.depth >= this.activeRequest.lastDepth) {
              this.activeRequest.lastDepth = info.depth;
            }
            if (typeof info.nodes === 'number') {
              this.activeRequest.lastNodes = info.nodes;
            }
            if (typeof info.nps === 'number') {
              this.activeRequest.lastNps = info.nps;
            }
            if (info.scoreCp !== undefined) {
              this.activeRequest.lastCp = info.scoreCp;
              if (info.scoreCp !== null) this.activeRequest.lastMate = null;
            }
            if (info.scoreMate !== undefined) {
              this.activeRequest.lastMate = info.scoreMate;
              if (info.scoreMate !== null) this.activeRequest.lastCp = null;
            }
            if (info.uciMoves && info.uciMoves.length > 0) {
              this.activeRequest.lastPvBestMove = info.uciMoves[0];
              this.activeRequest.lastPvUci = info.uciMoves.slice(0, 8);
            }
          }
          return;
        }

        if (line.startsWith('bestmove ')) {
          const parts = line.split(/\s+/);
          const bm = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
          if (this.activeRequest) {
            this.completeActiveRequest(bm);
          }
        }
      });

      this.send('uci');
    });

    return this.initPromise;
  }

  private applyPlayStrength(eloLimit: number | null): number | null {
    const limitOpt = this.supportedOptions.get('uci_limitstrength');
    const eloOpt = this.supportedOptions.get('uci_elo');
    const skillOpt = this.supportedOptions.get('skill level');

    if (eloLimit !== null) {
      if (limitOpt && eloOpt) {
        const minElo = eloOpt.min ?? 1320;
        const maxElo = eloOpt.max ?? 3190;
        const clamped = Math.max(minElo, Math.min(maxElo, Math.round(eloLimit)));
        this.send(`setoption name ${limitOpt.exact} value true`);
        this.send(`setoption name ${eloOpt.exact} value ${clamped}`);
        return clamped;
      } else if (skillOpt) {
        const skill = Math.max(0, Math.min(20, Math.round(((eloLimit - 1200) / 1600) * 20)));
        this.send(`setoption name ${skillOpt.exact} value ${skill}`);
        return Math.round(1200 + (skill / 20) * 1600);
      }
      return null;
    } else {
      if (limitOpt) {
        this.send(`setoption name ${limitOpt.exact} value false`);
      }
      if (skillOpt) {
        this.send(`setoption name ${skillOpt.exact} value ${skillOpt.max ?? 20}`);
      }
      return null;
    }
  }

  private setOption(lowerKey: string, value: string | number | boolean): void {
    const opt = this.supportedOptions.get(lowerKey);
    if (!opt) return;
    this.send(`setoption name ${opt.exact} value ${value}`);
  }

  private waitForReady(timeoutMs: number): Promise<boolean> {
    if (!this.proc) return Promise.resolve(false);
    return new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve(false);
        }
      }, timeoutMs);

      this.readyWaiters.push(() => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(true);
        }
      });
      this.send('isready');
    });
  }

  private completeActiveRequest(bestMove: string | null, error?: string): void {
    const req = this.activeRequest;
    if (!req) return;
    this.activeRequest = null;
    this.clearTimers(req);
    const elapsedMs = Math.max(1, Date.now() - req.startedAtMs);
    req.resolve({
      bestMove: req.canceled ? null : bestMove,
      scoreCp: req.lastCp,
      scoreMate: req.lastMate,
      depth: req.lastDepth || undefined,
      nodes: req.lastNodes || undefined,
      nps: req.lastNps || undefined,
      pvUci: req.lastPvUci.length > 0 ? req.lastPvUci : undefined,
      elapsedMs,
      appliedElo: req.appliedElo,
      canceled: req.canceled,
      error,
    });
  }

  private clearTimers(req: ActivePlayRequest): void {
    if (req.softTimer) clearTimeout(req.softTimer);
    if (req.hardTimer) clearTimeout(req.hardTimer);
    req.softTimer = null;
    req.hardTimer = null;
  }

  private send(cmd: string): void {
    if (!this.proc || !this.proc.stdin.writable) return;
    const sanitized = cmd.replace(/[\r\n]+/g, ' ').trim();
    if (!sanitized) return;
    try {
      this.proc.stdin.write(`${sanitized}\n`);
    } catch {
      // ignore
    }
  }
}

class PersistentHorizonWorker {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private enginePath = '';
  private uciReady = false;
  private options = new Map<string, string>();
  private initPromise: Promise<void> | null = null;
  private readyWaiters: Array<() => void> = [];
  private idleTimer: NodeJS.Timeout | null = null;
  private activeEval: {
    turn: 'w' | 'b';
    multiPv: number;
    pvMap: Map<
      number,
      { uciMove: string; scoreCp: number | null; scoreMate: number | null; pvUci: string[] }
    >;
    softTimer: NodeJS.Timeout | null;
    hardTimer: NodeJS.Timeout | null;
    resolve: (
      lines: Array<{
        uciMove: string;
        scoreCp: number | null;
        scoreMate: number | null;
        pvUci: string[];
      }>
    ) => void;
  } | null = null;

  public async evaluate(payload: {
    enginePath: string;
    fen: string;
    multiPv: number;
    movetimeMs: number;
    threads?: number;
    hash?: number;
    syzygyPath?: string;
    customOptions?: Record<string, string | number | boolean>;
  }): Promise<
    Array<{
      uciMove: string;
      scoreCp: number | null;
      scoreMate: number | null;
      pvUci: string[];
    }>
  > {
    if (!fs.existsSync(payload.enginePath)) return [];
    this.cancelCurrent();
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }

    try {
      await this.ensureStarted(payload.enginePath);
    } catch {
      return [];
    }

    if (payload.customOptions) {
      for (const [k, v] of Object.entries(payload.customOptions)) {
        if (v === undefined || v === null) continue;
        const lower = k.toLowerCase();
        if (
          lower === 'uci_limitstrength' ||
          lower === 'uci_elo' ||
          lower === 'skill level' ||
          lower === 'ownbook' ||
          lower === 'multipv'
        ) {
          continue;
        }
        if (
          lower === 'bookfile' &&
          typeof v === 'string' &&
          v.trim() &&
          !fs.existsSync(v.trim())
        ) {
          continue;
        }
        if (
          lower === 'evalfile' &&
          typeof v === 'string' &&
          v.trim() &&
          v.trim() !== '<embedded>' &&
          !fs.existsSync(v.trim())
        ) {
          continue;
        }
        this.setOption(lower, typeof v === 'boolean' ? String(v) : v);
      }
    }

    if (this.options.has('evalfile') && !hasValidCustomEvalFile(payload.customOptions)) {
      const bundledNet = resolveBundledNnueEvalFile(payload.enginePath);
      if (bundledNet) {
        this.setOption('evalfile', bundledNet);
      }
    }
    this.setOption('ownbook', 'false');
    this.setOption('uci_limitstrength', 'false');
    this.setOption('threads', Math.max(1, Math.min(32, Math.round(payload.threads ?? 2))));
    this.setOption('hash', Math.max(16, Math.min(1024, Math.round(payload.hash ?? 128))));
    const clampedMpv = Math.max(1, Math.min(40, Math.round(payload.multiPv || 3)));
    this.setOption('multipv', clampedMpv);
    const validHorizonSyz = resolveValidSyzygyPath(payload.syzygyPath);
    if (validHorizonSyz) {
      this.setOption('syzygypath', validHorizonSyz);
    }

    const readyOk = await this.waitForReady(7000);
    if (!readyOk) {
      this.dispose();
      return [];
    }

    const turn: 'w' | 'b' = payload.fen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
    const movetime = Math.max(100, Math.min(15000, Math.round(payload.movetimeMs || 280)));

    return new Promise((resolve) => {
      const job: NonNullable<PersistentHorizonWorker['activeEval']> = {
        turn,
        multiPv: clampedMpv,
        pvMap: new Map(),
        softTimer: null,
        hardTimer: null,
        resolve: (lines) => {
          this.armIdleRelease();
          resolve(lines);
        },
      };
      this.activeEval = job;

      job.softTimer = setTimeout(() => {
        if (this.activeEval === job) {
          this.send('stop');
        }
      }, movetime + 1600);

      job.hardTimer = setTimeout(() => {
        if (this.activeEval === job) {
          this.finishActiveEval();
          this.dispose();
        }
      }, movetime + 4800);

      this.send(`position fen ${payload.fen}`);
      this.send(`go movetime ${movetime}`);
    });
  }

  public cancelCurrent(): void {
    if (!this.activeEval) return;
    const job = this.activeEval;
    this.activeEval = null;
    if (job.softTimer) clearTimeout(job.softTimer);
    if (job.hardTimer) clearTimeout(job.hardTimer);
    this.send('stop');
    job.resolve([]);
  }

  public dispose(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.cancelCurrent();
    this.readyWaiters.forEach((fn) => fn());
    this.readyWaiters = [];
    this.uciReady = false;
    this.initPromise = null;
    this.options.clear();
    if (this.proc) {
      const p = this.proc;
      this.proc = null;
      try {
        p.stdin.write('quit\n');
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          p.kill();
        } catch {
          // ignore
        }
      }, 120);
    }
    this.enginePath = '';
  }

  private armIdleRelease(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (!this.activeEval) {
        this.dispose();
      }
    }, 20000);
  }

  private finishActiveEval(): void {
    const job = this.activeEval;
    if (!job) return;
    this.activeEval = null;
    if (job.softTimer) clearTimeout(job.softTimer);
    if (job.hardTimer) clearTimeout(job.hardTimer);
    const list = Array.from(job.pvMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, v]) => v);
    job.resolve(list);
  }

  private async ensureStarted(targetPath: string): Promise<void> {
    if (this.proc && this.uciReady && this.enginePath.toLowerCase() === targetPath.toLowerCase()) {
      return;
    }
    if (this.proc && this.enginePath.toLowerCase() !== targetPath.toLowerCase()) {
      this.dispose();
    }
    if (this.initPromise && this.enginePath.toLowerCase() === targetPath.toLowerCase()) {
      return this.initPromise;
    }

    this.enginePath = targetPath;
    this.uciReady = false;
    this.options.clear();

    this.initPromise = new Promise<void>((resolve, reject) => {
      const proc = spawn(targetPath, [], {
        cwd: path.dirname(targetPath),
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      this.proc = proc;

      let settled = false;
      const initTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.dispose();
          reject(new Error('Horizon UCI init timed out.'));
        }
      }, 8000);

      proc.on('error', (err) => {
        clearTimeout(initTimeout);
        if (!settled) {
          settled = true;
          this.dispose();
          reject(err);
        } else {
          this.finishActiveEval();
        }
      });

      proc.on('exit', () => {
        clearTimeout(initTimeout);
        if (this.proc === proc) {
          this.proc = null;
          this.uciReady = false;
          this.initPromise = null;
        }
        if (this.activeEval) {
          this.finishActiveEval();
        }
      });

      const rl = readline.createInterface({ input: proc.stdout });
      rl.on('line', (raw) => {
        const line = raw.trim();
        if (!line) return;
        if (line.startsWith('option name ')) {
          const m = /^option name (.+?) type /.exec(line);
          if (m) this.options.set(m[1].trim().toLowerCase(), m[1].trim());
          return;
        }
        if (line === 'uciok') {
          clearTimeout(initTimeout);
          this.uciReady = true;
          if (!settled) {
            settled = true;
            resolve();
          }
          return;
        }
        if (line === 'readyok') {
          const waiters = this.readyWaiters.splice(0, this.readyWaiters.length);
          waiters.forEach((fn) => fn());
          return;
        }
        if (line.startsWith('info ') && this.activeEval) {
          const info = parseUciInfoLine(line, this.activeEval.turn);
          if (info && !info.isBound && info.uciMoves && info.uciMoves.length > 0) {
            const mpv = info.multipv ?? 1;
            if (mpv <= this.activeEval.multiPv) {
              this.activeEval.pvMap.set(mpv, {
                uciMove: info.uciMoves[0],
                scoreCp: info.scoreCp !== undefined ? info.scoreCp : null,
                scoreMate: info.scoreMate !== undefined ? info.scoreMate : null,
                pvUci: info.uciMoves.slice(0, 6),
              });
            }
          }
          return;
        }
        if (line.startsWith('bestmove ')) {
          this.finishActiveEval();
        }
      });

      this.send('uci');
    });

    return this.initPromise;
  }

  private setOption(lowerKey: string, value: string | number): void {
    const exact = this.options.get(lowerKey);
    if (!exact) return;
    this.send(`setoption name ${exact} value ${value}`);
  }

  private waitForReady(timeoutMs: number): Promise<boolean> {
    if (!this.proc) return Promise.resolve(false);
    return new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve(false);
        }
      }, timeoutMs);
      this.readyWaiters.push(() => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(true);
        }
      });
      this.send('isready');
    });
  }

  private send(cmd: string): void {
    if (!this.proc || !this.proc.stdin.writable) return;
    const sanitized = cmd.replace(/[\r\n]+/g, ' ').trim();
    if (!sanitized) return;
    try {
      this.proc.stdin.write(`${sanitized}\n`);
    } catch {
      // ignore
    }
  }
}

export class UciMultiEngineManager {
  private engines = new Map<string, SingleUciProcess>();
  private orderedIds: string[] = [];
  private onUpdateCallback: (states: EngineLiveState[]) => void;
  private flushTimer: NodeJS.Timeout | null = null;
  private startDebounceTimer: NodeJS.Timeout | null = null;
  private lastSearchRequest: { fen: string; isThreatSearch: boolean; maxDepth: number } | null =
    null;
  private batchCancelled = false;
  private activeBatchProc: ChildProcessWithoutNullStreams | null = null;
  private playWorkers = new Map<PlayWorkerSlot, PersistentUciPlayWorker>();
  private horizonWorkers = new Map<string, PersistentHorizonWorker>();

  private getPlayWorker(slot: PlayWorkerSlot = 'sparring'): PersistentUciPlayWorker {
    let worker = this.playWorkers.get(slot);
    if (!worker) {
      worker = new PersistentUciPlayWorker();
      this.playWorkers.set(slot, worker);
    }
    return worker;
  }

  constructor(onUpdate: (states: EngineLiveState[]) => void) {
    this.onUpdateCallback = onUpdate;
  }

  public configureEngines(configs: EngineConfig[]): void {
    const incomingIds = new Set(configs.map((c) => c.id));

    for (const [id, inst] of this.engines.entries()) {
      if (!incomingIds.has(id)) {
        inst.dispose();
        this.engines.delete(id);
      }
    }

    this.orderedIds = configs.map((c) => c.id);

    for (const cfg of configs) {
      const existing = this.engines.get(cfg.id);
      if (existing) {
        const wasEnabled = existing.getState().status !== 'idle';
        existing.updateConfig(cfg);
        if (cfg.enabled && !wasEnabled && this.lastSearchRequest) {
          existing.requestSearch(
            this.lastSearchRequest.fen,
            this.lastSearchRequest.isThreatSearch,
            this.lastSearchRequest.maxDepth
          );
        }
      } else {
        const proc = new SingleUciProcess(cfg, () => this.scheduleBroadcast());
        this.engines.set(cfg.id, proc);
        if (cfg.enabled) {
          proc.startIfNeeded();
          if (this.lastSearchRequest) {
            proc.requestSearch(
              this.lastSearchRequest.fen,
              this.lastSearchRequest.isThreatSearch,
              this.lastSearchRequest.maxDepth
            );
          }
        }
      }
    }

    this.broadcastNow();
  }

  public startAnalysis(fen: string, isThreatSearch = false, maxDepth = 38): void {
    this.lastSearchRequest = { fen, isThreatSearch, maxDepth };
    if (this.startDebounceTimer) {
      clearTimeout(this.startDebounceTimer);
    }
    this.startDebounceTimer = setTimeout(() => {
      this.startDebounceTimer = null;
      const req = this.lastSearchRequest;
      if (!req) return;
      for (const id of this.orderedIds) {
        const eng = this.engines.get(id);
        if (eng && eng.config.enabled) {
          eng.requestSearch(req.fen, req.isThreatSearch, req.maxDepth);
        }
      }
      this.scheduleBroadcast();
    }, 40);
  }

  public stopAnalysis(): void {
    if (this.startDebounceTimer) {
      clearTimeout(this.startDebounceTimer);
      this.startDebounceTimer = null;
    }
    this.lastSearchRequest = null;
    for (const eng of this.engines.values()) {
      eng.stopSearch();
    }
    this.broadcastNow();
  }

  public disposeAll(): void {
    if (this.startDebounceTimer) {
      clearTimeout(this.startDebounceTimer);
      this.startDebounceTimer = null;
    }
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.cancelBatchReview();
    this.cancelHorizonEvaluation();
    for (const w of this.playWorkers.values()) {
      w.dispose();
    }
    this.playWorkers.clear();
    for (const eng of this.engines.values()) {
      eng.dispose();
    }
    this.engines.clear();
  }

  public async playSingleMove(payload: {
    workerSlot?: PlayWorkerSlot;
    sessionId?: string;
    enginePath: string;
    startFen?: string;
    uciMoves?: string[];
    fen: string;
    movetimeMs?: number;
    clock?: PlayClockSpec | null;
    moveOverheadMs?: number;
    ponder?: boolean;
    threads?: number;
    hash?: number;
    syzygyPath?: string;
    eloLimit?: number | null;
    customOptions?: Record<string, string | number | boolean>;
    isNewGame?: boolean;
  }): Promise<{
    bestMove: string | null;
    scoreCp: number | null;
    scoreMate: number | null;
    depth?: number;
    nodes?: number;
    nps?: number;
    pvUci?: string[];
    elapsedMs?: number;
    appliedElo?: number | null;
    canceled?: boolean;
    error?: string;
  }> {
    const orderedConfigs = this.orderedIds
      .map((id) => this.engines.get(id)?.config)
      .filter((c): c is EngineConfig => Boolean(c));
    const effectiveSyzygyPath = resolveEffectivePlaySyzygyPath(
      payload.syzygyPath,
      payload.enginePath,
      orderedConfigs
    );
    const worker = this.getPlayWorker(payload.workerSlot ?? 'sparring');
    return worker.playMove({
      sessionId: payload.sessionId ?? 'default',
      enginePath: payload.enginePath,
      startFen: payload.startFen ?? payload.fen,
      uciMoves: payload.uciMoves ?? [],
      fen: payload.fen,
      movetimeMs: payload.movetimeMs ?? 1200,
      clock: payload.clock,
      moveOverheadMs: payload.moveOverheadMs,
      ponder: payload.ponder,
      threads: payload.threads,
      hash: payload.hash,
      syzygyPath: effectiveSyzygyPath,
      eloLimit: payload.eloLimit,
      customOptions: payload.customOptions,
      isNewGame: payload.isNewGame,
    });
  }

  public forcePlayMoveNow(slot?: PlayWorkerSlot): void {
    if (slot) {
      this.playWorkers.get(slot)?.forceMoveNow();
      return;
    }
    for (const w of this.playWorkers.values()) {
      w.forceMoveNow();
    }
  }

  public cancelPlayMove(slot?: PlayWorkerSlot): void {
    if (slot) {
      this.playWorkers.get(slot)?.cancelCurrentMove();
      return;
    }
    for (const w of this.playWorkers.values()) {
      w.cancelCurrentMove();
    }
  }

  public disposePlayEngine(slot?: PlayWorkerSlot): void {
    if (slot) {
      this.playWorkers.get(slot)?.dispose();
      this.playWorkers.delete(slot);
      return;
    }
    for (const w of this.playWorkers.values()) {
      w.dispose();
    }
    this.playWorkers.clear();
  }

  public async requestHintMove(payload: {
    enginePath: string;
    fen: string;
    movetimeMs?: number;
  }): Promise<{ bestMove: string | null; scoreCp: number | null; scoreMate: number | null }> {
    const items = [{ nodeId: 'hint', fen: payload.fen }];
    const res = await this.runBatchGameReview(
      payload.enginePath,
      items,
      payload.movetimeMs ?? 550,
      () => {}
    );
    const first = res[0];
    return {
      bestMove: first?.bestMoveUci ?? null,
      scoreCp: first?.scoreCp ?? null,
      scoreMate: first?.scoreMate ?? null,
    };
  }

  /**
   * Evaluates a single FEN and returns top-N MultiPV candidate lines for Shamata Horizon (IDeA tree expansion).
   * Reuses a warm per-engine worker across nodes so NNUE nets and hash tables stay warm in RAM.
   */
  public async evaluatePositionTopLines(payload: {
    engineId?: string;
    enginePath: string;
    fen: string;
    multiPv: number;
    movetimeMs: number;
    threads?: number;
    hash?: number;
    syzygyPath?: string;
    customOptions?: Record<string, string | number | boolean>;
  }): Promise<
    Array<{
      uciMove: string;
      scoreCp: number | null;
      scoreMate: number | null;
      pvUci: string[];
    }>
  > {
    if (!fs.existsSync(payload.enginePath)) return [];
    const key = (payload.engineId || payload.enginePath).toLowerCase();
    let worker = this.horizonWorkers.get(key);
    if (!worker) {
      worker = new PersistentHorizonWorker();
      this.horizonWorkers.set(key, worker);
    }
    return worker.evaluate(payload);
  }

  public cancelHorizonEvaluation(): void {
    for (const w of this.horizonWorkers.values()) {
      w.dispose();
    }
    this.horizonWorkers.clear();
  }

  public async runBatchGameReview(
    enginePath: string,
    items: BatchEvalRequestItem[],
    movetimeMs: number,
    onProgress: (completed: number, total: number) => void,
    syzygyPath?: string
  ): Promise<BatchEvalResultItem[]> {
    this.cancelBatchReview();
    this.batchCancelled = false;

    if (!fs.existsSync(enginePath) || items.length === 0) {
      return [];
    }

    return new Promise((resolve, reject) => {
      const proc = spawn(enginePath, [], {
        cwd: path.dirname(enginePath),
        windowsHide: true,
      });
      this.activeBatchProc = proc;

      const options = new Map<string, string>();
      const results: BatchEvalResultItem[] = [];
      let index = 0;
      let currentTurn: 'w' | 'b' = 'w';
      let currentCp: number | null = null;
      let currentMate: number | null = null;
      let currentWdl: [number, number, number] | undefined;
      let currentPvUci: string[] = [];

      const cleanup = () => {
        if (this.activeBatchProc === proc) this.activeBatchProc = null;
        try {
          proc.stdin.write('quit\n');
        } catch {
          // ignore
        }
        setTimeout(() => {
          try {
            proc.kill();
          } catch {
            // ignore
          }
        }, 150);
      };

      const startNextItem = () => {
        if (this.batchCancelled || index >= items.length) {
          cleanup();
          resolve(results);
          return;
        }
        const item = items[index];
        currentTurn = item.fen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
        currentCp = 0;
        currentMate = null;
        currentWdl = undefined;
        currentPvUci = [];

        proc.stdin.write(`position fen ${item.fen}\n`);
        proc.stdin.write(`go movetime ${Math.max(80, movetimeMs)}\n`);
      };

      proc.on('error', (err) => {
        cleanup();
        reject(err);
      });

      const rl = readline.createInterface({ input: proc.stdout });
      rl.on('line', (raw) => {
        const line = raw.trim();
        if (line.startsWith('option name ')) {
          const m = /^option name (.+?) type /.exec(line);
          if (m) options.set(m[1].trim().toLowerCase(), m[1].trim());
          return;
        }
        if (line === 'uciok') {
          if (options.has('evalfile')) {
            const bundledNet = resolveBundledNnueEvalFile(enginePath);
            if (bundledNet) {
              proc.stdin.write(`setoption name ${options.get('evalfile')} value ${bundledNet}\n`);
            }
          }
          if (options.has('threads')) {
            proc.stdin.write(`setoption name ${options.get('threads')} value 2\n`);
          }
          if (options.has('hash')) {
            proc.stdin.write(`setoption name ${options.get('hash')} value 128\n`);
          }
          if (options.has('uci_showwdl')) {
            proc.stdin.write(`setoption name ${options.get('uci_showwdl')} value true\n`);
          }
          const validBatchSyz = resolveValidSyzygyPath(syzygyPath);
          if (validBatchSyz && options.has('syzygypath')) {
            proc.stdin.write(`setoption name ${options.get('syzygypath')} value ${validBatchSyz}\n`);
          }
          proc.stdin.write('isready\n');
          return;
        }
        if (line === 'readyok') {
          startNextItem();
          return;
        }
        if (line.startsWith('info ')) {
          const info = parseUciInfoLine(line, currentTurn);
          if (info && !info.isBound && (info.multipv === undefined || info.multipv === 1)) {
            if (info.scoreCp !== undefined && info.scoreCp !== null) {
              currentCp = info.scoreCp;
              currentMate = null;
            }
            if (info.scoreMate !== undefined && info.scoreMate !== null) {
              currentMate = info.scoreMate;
              currentCp = null;
            }
            if (info.wdl) currentWdl = info.wdl;
            if (info.uciMoves && info.uciMoves.length > 0) {
              currentPvUci = info.uciMoves;
            }
          }
          return;
        }
        if (line.startsWith('bestmove ')) {
          const parts = line.split(/\s+/);
          const bestMoveUci = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
          const item = items[index];
          if (item) {
            // Handle terminal checkmate / stalemate positions where engine emits bestmove (none) immediately
            results.push({
              nodeId: item.nodeId,
              fen: item.fen,
              scoreCp: currentCp,
              scoreMate: currentMate,
              bestMoveUci,
              wdl: currentWdl,
              pvUci: currentPvUci.length > 0 ? currentPvUci : undefined,
            });
          }
          index += 1;
          onProgress(index, items.length);
          startNextItem();
        }
      });

      proc.stdin.write('uci\n');
    });
  }

  public cancelBatchReview(): void {
    this.batchCancelled = true;
    if (this.activeBatchProc) {
      try {
        this.activeBatchProc.kill();
      } catch {
        // ignore
      }
      this.activeBatchProc = null;
    }
  }

  private scheduleBroadcast(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.broadcastNow();
    }, 65);
  }

  private broadcastNow(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    const states: EngineLiveState[] = [];
    for (const id of this.orderedIds) {
      const eng = this.engines.get(id);
      if (eng) states.push(eng.getState());
    }
    this.onUpdateCallback(states);
  }
}

export function scanDirectoryForUciEngines(rootDir: string): DiscoveredEngine[] {
  if (!rootDir || !fs.existsSync(rootDir)) return [];

  const found: DiscoveredEngine[] = [];
  const skipDirNames = new Set(['winboard', 'observer', 'w32']);

  function walk(dir: string, depth: number): void {
    if (depth > 4) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!skipDirNames.has(entry.name.toLowerCase())) {
          walk(fullPath, depth + 1);
        }
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.exe')) {
        const lower = entry.name.toLowerCase();
        if (
          lower.includes('unins') ||
          lower.includes('setup') ||
          lower.includes('wcrafty') ||
          lower.includes('w32')
        ) {
          continue;
        }
        found.push({
          name: prettifyEngineName(entry.name),
          path: fullPath,
        });
      }
    }
  }

  walk(rootDir, 0);

  // Prioritize Stockfish & Lc0 at the top
  found.sort((a, b) => {
    const score = (n: string) => {
      const l = n.toLowerCase();
      if (l.includes('stockfish')) return 0;
      if (l.includes('lc0') || l.includes('leela')) return 1;
      if (l.includes('deep')) return 2;
      return 3;
    };
    return score(a.name) - score(b.name);
  });

  return found;
}

export function prettifyEngineName(fileName: string): string {
  const base = fileName.replace(/\.exe$/i, '');
  const lower = base.toLowerCase();
  if (lower === 'shamata' || lower.startsWith('shamata-') || lower.startsWith('shamata_')) {
    return 'Shamata';
  }
  if (lower.startsWith('stockfish')) {
    return 'Stockfish (x64 NNUE)';
  }
  if (lower === 'lc0' || lower.startsWith('lc0')) {
    return 'Leela Chess Zero (Lc0)';
  }
  return base.replace(/[-_]+/g, ' ');
}

/**
 * Parses a standard UCI `option name ... type ...` line into a typed descriptor.
 * Supports spin, check, combo (multiple var entries), string, and button options.
 */
export function parseUciOptionLine(line: string): UciOptionDescriptor | null {
  if (!line.startsWith('option name ')) return null;
  const headerMatch = /^option name (.+?)\s+type\s+(check|spin|combo|string|button)(.*)$/.exec(
    line.trim()
  );
  if (!headerMatch) return null;

  const name = headerMatch[1].trim();
  const type = headerMatch[2] as UciOptionDescriptor['type'];
  const rest = headerMatch[3].trim();

  if (type === 'button') {
    return { name, type };
  }

  if (type === 'check') {
    const defMatch = /\bdefault\s+(true|false)\b/i.exec(rest);
    return {
      name,
      type,
      defaultValue: defMatch ? defMatch[1].toLowerCase() === 'true' : false,
    };
  }

  if (type === 'spin') {
    const defMatch = /\bdefault\s+(-?\d+)/.exec(rest);
    const minMatch = /\bmin\s+(-?\d+)/.exec(rest);
    const maxMatch = /\bmax\s+(-?\d+)/.exec(rest);
    return {
      name,
      type,
      defaultValue: defMatch ? Number(defMatch[1]) : 0,
      min: minMatch ? Number(minMatch[1]) : undefined,
      max: maxMatch ? Number(maxMatch[1]) : undefined,
    };
  }

  if (type === 'string') {
    const defMatch = /\bdefault\s*(.*)$/.exec(rest);
    const rawDef = defMatch ? defMatch[1].trim() : '';
    return {
      name,
      type,
      defaultValue: rawDef === '<empty>' ? '' : rawDef,
    };
  }

  if (type === 'combo') {
    const vars: string[] = [];
    let defaultValue = '';
    const parts = rest.split(/\s+\bvar\b\s+/);
    if (parts.length > 0) {
      const defMatch = /\bdefault\s+(.+)$/.exec(parts[0].trim());
      if (defMatch) defaultValue = defMatch[1].trim();
      for (let i = 1; i < parts.length; i++) {
        const v = parts[i].trim();
        if (v) vars.push(v);
      }
    }
    return {
      name,
      type,
      defaultValue,
      vars,
    };
  }

  return null;
}

/**
 * Probes any local UCI executable by running `uci` and collecting `id name`, `id author`, and all options.
 */
export async function probeUciEngine(exePath: string): Promise<ProbedUciEngine> {
  if (!exePath || !fs.existsSync(exePath)) {
    return {
      ok: false,
      path: exePath,
      options: [],
      error: `Executable not found: ${exePath}`,
    };
  }

  return new Promise((resolve) => {
    let settled = false;
    let detectedName: string | undefined;
    let detectedAuthor: string | undefined;
    const options: UciOptionDescriptor[] = [];

    let proc: ChildProcessWithoutNullStreams;
    try {
      proc = spawn(exePath, [], {
        cwd: path.dirname(exePath),
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({
        ok: false,
        path: exePath,
        options: [],
        error: err instanceof Error ? err.message : String(err),
      });
      return;
    }

    const done = (ok: boolean, error?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        proc.stdin.write('quit\n');
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          proc.kill();
        } catch {
          // ignore
        }
      }, 150);
      resolve({
        ok,
        path: exePath,
        detectedName,
        detectedAuthor,
        options,
        error,
      });
    };

    const timer = setTimeout(() => {
      done(false, 'Engine did not respond with uciok within 6 seconds (not a UCI engine?).');
    }, 6000);

    proc.on('error', (err) => done(false, err.message));
    proc.on('exit', (code) => {
      if (!settled) {
        done(false, `Engine exited early with code ${code ?? 'unknown'}.`);
      }
    });

    const rl = readline.createInterface({ input: proc.stdout });
    rl.on('line', (raw) => {
      const line = raw.trim();
      if (!line) return;
      if (line.startsWith('id name ')) {
        detectedName = line.slice('id name '.length).trim();
        return;
      }
      if (line.startsWith('id author ')) {
        detectedAuthor = line.slice('id author '.length).trim();
        return;
      }
      if (line.startsWith('option name ')) {
        const parsed = parseUciOptionLine(line);
        if (parsed) options.push(parsed);
        return;
      }
      if (line === 'uciok') {
        done(true);
      }
    });

    try {
      proc.stdin.write('uci\n');
    } catch (err) {
      done(false, err instanceof Error ? err.message : String(err));
    }
  });
}
