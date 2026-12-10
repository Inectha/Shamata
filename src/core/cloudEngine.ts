import type { CloudEngineConfig, EngineLiveState, PvLine } from '../types/chess';

export const DEFAULT_CLOUD_ENGINES: CloudEngineConfig[] = [
  {
    id: 'cloud_lichess',
    name: 'Lichess Cloud (Stockfish 16+ Free)',
    provider: 'lichess',
    enabled: false,
    color: '#93C5FD',
    multiPv: 3,
  },
  {
    id: 'cloud_chessdb',
    name: 'ChessDB Opening & Endgame Cloud (Free)',
    provider: 'chessdb',
    enabled: false,
    color: '#A7F3D0',
    multiPv: 3,
  },
];

interface LichessCloudResponse {
  fen?: string;
  knodes?: number;
  depth?: number;
  pvs?: Array<{
    moves?: string;
    cp?: number;
    mate?: number;
  }>;
}

interface ChessDbMove {
  uci?: string;
  san?: string;
  score?: number;
  rank?: number;
  winrate?: string;
}

interface ChessDbResponse {
  status?: string;
  moves?: ChessDbMove[];
}

const cloudCache = new Map<string, EngineLiveState>();

function setCache(key: string, val: EngineLiveState): void {
  if (cloudCache.size >= 150) {
    const firstKey = cloudCache.keys().next().value;
    if (firstKey) cloudCache.delete(firstKey);
  }
  cloudCache.set(key, val);
}

export function parseLichessCloudResponse(
  cfg: CloudEngineConfig,
  fen: string,
  json: LichessCloudResponse
): EngineLiveState {
  const depth = json.depth ?? 0;
  const nodes = (json.knodes ?? 0) * 1000;
  const pvs = Array.isArray(json.pvs) ? json.pvs.slice(0, cfg.multiPv) : [];

  const lines: PvLine[] = pvs
    .filter((p) => Boolean(p.moves))
    .map((p, idx) => ({
      multipv: idx + 1,
      depth,
      scoreCp: typeof p.cp === 'number' ? p.cp : null,
      scoreMate: typeof p.mate === 'number' ? p.mate : null,
      nodes,
      nps: 0,
      timeMs: 0,
      uciMoves: (p.moves ?? '').trim().split(/\s+/).filter(Boolean),
    }));

  return {
    engineId: cfg.id,
    name: cfg.name,
    color: cfg.color,
    status: 'ready',
    fen,
    depth,
    nodes,
    nps: 0,
    lines,
    detectedName: 'Lichess Cloud Eval API',
  };
}

export function parseChessDbResponse(
  cfg: CloudEngineConfig,
  fen: string,
  json: ChessDbResponse
): EngineLiveState {
  const turn = fen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
  const sign = turn === 'w' ? 1 : -1;
  const rawMoves = Array.isArray(json.moves) ? json.moves.slice(0, cfg.multiPv) : [];

  const lines: PvLine[] = rawMoves
    .filter((m) => Boolean(m.uci))
    .map((m, idx) => {
      let scoreCp: number | null = null;
      let scoreMate: number | null = null;
      if (typeof m.score === 'number' && Number.isFinite(m.score)) {
        if (Math.abs(m.score) >= 29000) {
          const plies = Math.max(1, 30000 - Math.abs(m.score));
          scoreMate = (m.score > 0 ? Math.ceil(plies / 2) : -Math.ceil(plies / 2)) * sign;
        } else {
          scoreCp = m.score * sign;
        }
      }
      return {
        multipv: idx + 1,
        depth: 30,
        scoreCp,
        scoreMate,
        nodes: 0,
        nps: 0,
        timeMs: 0,
        uciMoves: [m.uci!],
      };
    });

  return {
    engineId: cfg.id,
    name: cfg.name,
    color: cfg.color,
    status: 'ready',
    fen,
    depth: lines.length > 0 ? 30 : 0,
    nodes: 0,
    nps: 0,
    lines,
    detectedName: 'ChessDB Cloud Query',
  };
}

export async function queryCloudEngine(
  cfg: CloudEngineConfig,
  fen: string,
  signal?: AbortSignal,
  options?: { movetimeMs?: number }
): Promise<EngineLiveState> {
  const mt = options?.movetimeMs ?? 1200;
  const cacheKey =
    cfg.provider === 'custom'
      ? `${cfg.id}|${cfg.multiPv}|${mt}|${cfg.endpointUrl ?? ''}|${fen}`
      : `${cfg.id}|${cfg.multiPv}|${cfg.endpointUrl ?? ''}|${fen}`;
  const cached = cloudCache.get(cacheKey);
  if (cached) return cached;

  const timeoutController = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, 8000);

  const onExternalAbort = () => timeoutController.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    if (cfg.provider === 'lichess') {
      const url = `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=${Math.max(1, Math.min(5, cfg.multiPv))}`;
      const res = await fetch(url, { signal: timeoutController.signal });
      if (res.status === 404) {
        const empty: EngineLiveState = {
          engineId: cfg.id,
          name: cfg.name,
          color: cfg.color,
          status: 'ready',
          fen,
          depth: 0,
          nodes: 0,
          nps: 0,
          lines: [],
          detectedName: 'Lichess Cloud (positie niet gecachet)',
        };
        setCache(cacheKey, empty);
        return empty;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as LichessCloudResponse;
      const state = parseLichessCloudResponse(cfg, fen, json);
      setCache(cacheKey, state);
      return state;
    }

    if (cfg.provider === 'chessdb') {
      const url = `https://www.chessdb.cn/cdb.php?action=queryall&json=1&board=${encodeURIComponent(fen)}`;
      const res = await fetch(url, { signal: timeoutController.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as ChessDbResponse;
      const state = parseChessDbResponse(cfg, fen, json);
      setCache(cacheKey, state);
      return state;
    }

    // Custom Remote Cloud Engine via secure Electron Main IPC proxy
    if (cfg.provider === 'custom' && cfg.endpointUrl && window.shamata?.cloudQueryCustom) {
      const res = await window.shamata.cloudQueryCustom({
        endpointUrl: cfg.endpointUrl,
        apiKey: cfg.apiKey,
        fen,
        multiPv: cfg.multiPv,
        movetimeMs: Math.max(250, Math.min(8000, mt)),
      });
      if (!res.ok) {
        return {
          engineId: cfg.id,
          name: cfg.name,
          color: cfg.color,
          status: 'error',
          error: res.error || 'Custom cloud endpoint error',
          fen,
          depth: 0,
          nodes: 0,
          nps: 0,
          lines: [],
        };
      }
      const lines: PvLine[] = res.lines.slice(0, cfg.multiPv).map((l, idx) => ({
        multipv: idx + 1,
        depth: res.depth ?? 20,
        scoreCp: l.scoreCp,
        scoreMate: l.scoreMate,
        nodes: (res.knodes ?? 0) * 1000,
        nps: 0,
        timeMs: 0,
        uciMoves: l.pvUci,
      }));
      const state: EngineLiveState = {
        engineId: cfg.id,
        name: cfg.name,
        color: cfg.color,
        status: 'ready',
        fen,
        depth: res.depth ?? (lines[0]?.depth ?? 0),
        nodes: (res.knodes ?? 0) * 1000,
        nps: 0,
        lines,
        detectedName: cfg.endpointUrl,
      };
      setCache(cacheKey, state);
      return state;
    }

    return {
      engineId: cfg.id,
      name: cfg.name,
      color: cfg.color,
      status: 'error',
      error: 'Cloud endpoint not configured.',
      fen,
      depth: 0,
      nodes: 0,
      nps: 0,
      lines: [],
    };
  } catch (err) {
    if ((err as Error).name === 'AbortError' && !timedOut) {
      return {
        engineId: cfg.id,
        name: cfg.name,
        color: cfg.color,
        status: 'idle',
        fen,
        depth: 0,
        nodes: 0,
        nps: 0,
        lines: [],
      };
    }
    return {
      engineId: cfg.id,
      name: cfg.name,
      color: cfg.color,
      status: 'error',
      error: timedOut ? 'Cloud timeout (8s)' : err instanceof Error ? err.message : String(err),
      fen,
      depth: 0,
      nodes: 0,
      nps: 0,
      lines: [],
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Selects a sparring move from Cloud MultiPV lines.
 * At >= 2400 Elo (or unlimited), strictly plays the strongest #1 line.
 * Below 2400 Elo, introduces realistic sparring variety among lines within a bounded centipawn loss.
 */
export function selectMoveFromCloudLines(
  lines: PvLine[],
  turn: 'w' | 'b',
  eloLimit: number | null,
  randomRoll = Math.random()
): string | null {
  const validLines = lines.filter((l) => Boolean(l.uciMoves[0]));
  if (validLines.length === 0) return null;
  if (eloLimit == null || eloLimit >= 2400 || validLines.length === 1) {
    return validLines[0].uciMoves[0] ?? null;
  }

  const sign = turn === 'w' ? 1 : -1;
  const lineScoreForMover = (l: PvLine): number => {
    if (typeof l.scoreMate === 'number' && l.scoreMate !== 0) {
      const moverPerspective = l.scoreMate * sign;
      return moverPerspective > 0 ? 10000 - Math.abs(l.scoreMate) : -10000 + Math.abs(l.scoreMate);
    }
    return (l.scoreCp ?? 0) * sign;
  };

  const bestScore = Math.max(...validLines.map(lineScoreForMover));
  const maxDropCp = Math.max(15, Math.min(140, Math.round((2400 - eloLimit) * 0.16)));

  const sortedByStrength = [...validLines].sort(
    (a, b) => lineScoreForMover(b) - lineScoreForMover(a)
  );
  const candidates = sortedByStrength.filter((l) => {
    if (typeof l.scoreMate === 'number' && l.scoreMate * sign < 0) return false;
    return bestScore - lineScoreForMover(l) <= maxDropCp;
  });

  const pool = candidates.length > 0 ? candidates : [sortedByStrength[0]];
  // Bias toward the stronger moves (rank 0 gets highest weight)
  const weights = pool.map((_, idx) => Math.max(1, pool.length - idx) ** 2);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let target = Math.max(0, Math.min(0.999999, randomRoll)) * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    target -= weights[i];
    if (target <= 0) {
      return pool[i].uciMoves[0] ?? null;
    }
  }
  return pool[0].uciMoves[0] ?? null;
}

export interface CloudSparringMoveResult {
  bestMove: string | null;
  usedCloudName?: string;
  canceled?: boolean;
  error?: string;
}

export async function resolveCloudSparringMove(
  cfg: CloudEngineConfig,
  fen: string,
  options: {
    eloLimit: number | null;
    movetimeMs: number;
    fallbackCloud?: CloudEngineConfig;
    signal?: AbortSignal;
  }
): Promise<CloudSparringMoveResult> {
  const turn = fen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
  // Ensure at least multiPv=3 when elo-limited so realistic move variety is possible
  const effectiveCfg: CloudEngineConfig =
    options.eloLimit != null && options.eloLimit < 2400 && cfg.multiPv < 3
      ? { ...cfg, multiPv: 3 }
      : cfg;

  const primary = await queryCloudEngine(effectiveCfg, fen, options.signal, {
    movetimeMs: options.movetimeMs,
  });
  if (options.signal?.aborted) {
    return { bestMove: null, canceled: true };
  }
  if (primary.lines.length > 0) {
    const move = selectMoveFromCloudLines(primary.lines, turn, options.eloLimit);
    if (move) {
      return { bestMove: move, usedCloudName: cfg.name };
    }
  }

  // If primary free cloud DB had a cache miss, check sibling free cloud DB (e.g. Lichess -> ChessDB) before local fallback
  if (
    cfg.provider !== 'custom' &&
    options.fallbackCloud &&
    options.fallbackCloud.id !== cfg.id
  ) {
    const secondary = await queryCloudEngine(options.fallbackCloud, fen, options.signal, {
      movetimeMs: options.movetimeMs,
    });
    if (options.signal?.aborted) {
      return { bestMove: null, canceled: true };
    }
    if (secondary.lines.length > 0) {
      const move = selectMoveFromCloudLines(secondary.lines, turn, options.eloLimit);
      if (move) {
        return { bestMove: move, usedCloudName: options.fallbackCloud.name };
      }
    }
  }

  return {
    bestMove: null,
    error: primary.status === 'error' ? primary.error : undefined,
  };
}
