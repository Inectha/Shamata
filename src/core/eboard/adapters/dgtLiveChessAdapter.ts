import type { EBoardBridgeEvent } from '../../../types/chess';
import { fenToSquareMap } from '../stateMachine';
import type {
  EBoardAdapter,
  EBoardAdapterEvent,
  EBoardCapabilities,
  EBoardClockState,
  EBoardConnectOptions,
  EBoardConnectionState,
  EBoardError,
  EBoardErrorCode,
  EBoardLedCommand,
  EBoardLiveChessTableInfo,
  EBoardSnapshot,
} from '../types';

export const DEFAULT_DGT_LIVECHESS_ENDPOINT = 'ws://127.0.0.1:1982/api/v1.0';
const MIN_LED_INTERVAL_MS = 500; // <= 2.0 Hz
const RECONNECT_BACKOFF_MS = [1000, 2000, 4000, 8000, 15000] as const;

export interface DgtLiveChessBridgeTransport {
  probe(endpoint?: string): Promise<{
    ok: boolean;
    endpoint: string;
    tables: EBoardLiveChessTableInfo[];
    errorCode?: EBoardErrorCode;
    error?: string;
  }>;
  connect(
    endpoint?: string,
    tableSerial?: string,
    role?: 'desk-input' | 'broadcast-source'
  ): Promise<{ ok: boolean; errorCode?: EBoardErrorCode; error?: string }>;
  disconnect(): Promise<void>;
  subscribeTable(tableSerial: string | null): Promise<{ ok: boolean; error?: string }>;
  sendCommand(
    command: string,
    args?: Record<string, unknown>
  ): Promise<{ ok: boolean; error?: string }>;
  onBridgeEvent(cb: (event: EBoardBridgeEvent) => void): () => void;
}

const ALLOWED_LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function extractRawAuthorityHostAndPort(
  rawUrl: string
): { scheme: string; host: string; portStr: string } | null {
  const schemeIdx = rawUrl.indexOf('://');
  if (schemeIdx === -1) return null;
  const scheme = rawUrl.slice(0, schemeIdx).toLowerCase();
  const afterScheme = rawUrl.slice(schemeIdx + 3);
  const slashIdx = afterScheme.search(/[/?#]/);
  const authority = slashIdx === -1 ? afterScheme : afterScheme.slice(0, slashIdx);
  if (!authority || authority.includes('@')) return null;

  if (authority.startsWith('[')) {
    const closeIdx = authority.indexOf(']');
    if (closeIdx === -1) return null;
    const afterBracket = authority.slice(closeIdx + 1);
    if (afterBracket && !afterBracket.startsWith(':')) return null;
    return {
      scheme,
      host: authority.slice(0, closeIdx + 1).toLowerCase(),
      portStr: afterBracket.startsWith(':') ? afterBracket.slice(1) : '',
    };
  }

  const colonIdx = authority.indexOf(':');
  if (colonIdx === -1) {
    return { scheme, host: authority.toLowerCase(), portStr: '' };
  }
  return {
    scheme,
    host: authority.slice(0, colonIdx).toLowerCase(),
    portStr: authority.slice(colonIdx + 1),
  };
}

export function validateDgtLoopbackEndpoint(rawUrl: string): {
  ok: boolean;
  normalizedUrl?: string;
  errorCode?: EBoardErrorCode;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\s\u0000-\u001f]/.test(trimmed)) {
    return { ok: false, errorCode: 'BRIDGE_UNREACHABLE' };
  }

  const rawAuthority = extractRawAuthorityHostAndPort(trimmed);
  if (!rawAuthority) {
    // Check for unsupported schemes like file:///...
    const colonScheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(trimmed);
    if (colonScheme) {
      const s = colonScheme[1].toLowerCase();
      if (s !== 'ws' && s !== 'http') {
        return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
      }
    }
    return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
  }

  if (rawAuthority.scheme !== 'ws' && rawAuthority.scheme !== 'http') {
    return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
  }

  if (!ALLOWED_LOOPBACK_HOSTS.has(rawAuthority.host)) {
    return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
  }

  if (rawAuthority.portStr !== '') {
    if (!/^\d+$/.test(rawAuthority.portStr)) {
      return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
    }
    const portNum = Number(rawAuthority.portStr);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, errorCode: 'BRIDGE_UNREACHABLE' };
  }

  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'http:') {
    return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_LOOPBACK_HOSTS.has(host)) {
    return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
  }

  return { ok: true, normalizedUrl: parsed.toString() };
}

function normalizeBoardStringToFen(boardOrFen: string): string {
  const trimmed = boardOrFen.trim();
  if (!trimmed) return '';
  if (trimmed.includes(' ')) return trimmed;
  // LiveChess placement string (8 ranks separated by '/')
  if (trimmed.split('/').length === 8) {
    return `${trimmed} w KQkq - 0 1`;
  }
  return trimmed;
}

function normalizeSide(raw: unknown): 'w' | 'b' | null {
  if (typeof raw !== 'string') return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'w' || lower === 'white') return 'w';
  if (lower === 'b' || lower === 'black') return 'b';
  return null;
}

function parseClockObject(obj: Record<string, unknown>): EBoardClockState | undefined {
  const clockObj =
    obj.clock && typeof obj.clock === 'object'
      ? (obj.clock as Record<string, unknown>)
      : obj;

  const whiteMs =
    typeof obj.whiteClockMs === 'number'
      ? obj.whiteClockMs
      : typeof clockObj.whiteMs === 'number'
        ? clockObj.whiteMs
        : typeof clockObj.white === 'number'
          ? clockObj.white * 1000
          : null;

  const blackMs =
    typeof obj.blackClockMs === 'number'
      ? obj.blackClockMs
      : typeof clockObj.blackMs === 'number'
        ? clockObj.blackMs
        : typeof clockObj.black === 'number'
          ? clockObj.black * 1000
          : null;

  if (whiteMs === null && blackMs === null) return undefined;

  return {
    whiteMs: Math.max(0, Math.round(whiteMs ?? 0)),
    blackMs: Math.max(0, Math.round(blackMs ?? 0)),
    activeSide: normalizeSide(clockObj.turn ?? clockObj.activeSide ?? obj.activeSide),
    running: typeof clockObj.run === 'boolean' ? clockObj.run : typeof clockObj.running === 'boolean' ? clockObj.running : undefined,
    flagFallen: normalizeSide(clockObj.flag ?? obj.flagFallen),
    source: 'livechess',
  };
}

function parseTableItem(raw: unknown): EBoardLiveChessTableInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const serialnr =
    typeof rec.serialnr === 'string'
      ? rec.serialnr
      : typeof rec.serial === 'string'
        ? rec.serial
        : null;
  if (!serialnr) return null;

  const boardStr =
    typeof rec.fen === 'string'
      ? rec.fen
      : typeof rec.board === 'string'
        ? normalizeBoardStringToFen(rec.board)
        : undefined;

  const clockState = parseClockObject(rec);

  return {
    serialnr,
    name: typeof rec.name === 'string' ? rec.name : typeof rec.source === 'string' ? rec.source : undefined,
    white: typeof rec.white === 'string' ? rec.white : undefined,
    black: typeof rec.black === 'string' ? rec.black : undefined,
    fen: boardStr,
    pgn: typeof rec.pgn === 'string' ? rec.pgn : undefined,
    whiteClockMs: clockState?.whiteMs,
    blackClockMs: clockState?.blackMs,
    activeSide: clockState?.activeSide ?? normalizeSide(rec.activeSide),
    flagFallen: clockState?.flagFallen ?? normalizeSide(rec.flagFallen),
  };
}

export function parseLiveChessMessage(rawJson: string): {
  tables?: EBoardLiveChessTableInfo[];
  snapshot?: EBoardSnapshot;
  clocks?: EBoardClockState;
  tableSerial?: string;
} | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;

  const root = parsed as Record<string, unknown>;
  const param = root.param !== undefined ? root.param : root;

  // Array of eboards (e.g. response to 'eboards' call)
  const rawList = Array.isArray(param)
    ? param
    : Array.isArray((param as Record<string, unknown>).tables)
      ? ((param as Record<string, unknown>).tables as unknown[])
      : Array.isArray((param as Record<string, unknown>).eboards)
        ? ((param as Record<string, unknown>).eboards as unknown[])
        : null;

  if (rawList) {
    const tables = rawList
      .map(parseTableItem)
      .filter((t): t is EBoardLiveChessTableInfo => t !== null);
    const firstWithFen = tables.find((t) => Boolean(t.fen));
    const snapshot: EBoardSnapshot | undefined = firstWithFen?.fen
      ? {
          fen: firstWithFen.fen,
          timestampMs: Date.now(),
          sourceId: 'dgt-livechess',
          recognitionKind: 'PR',
          rawBoardMap: fenToSquareMap(firstWithFen.fen, 'PR'),
          tableSerial: firstWithFen.serialnr,
        }
      : undefined;
    return {
      tables,
      snapshot,
      tableSerial: firstWithFen?.serialnr ?? tables[0]?.serialnr,
    };
  }

  if (!param || typeof param !== 'object') return null;
  const obj = param as Record<string, unknown>;

  const tableSerial =
    typeof obj.serialnr === 'string'
      ? obj.serialnr
      : typeof obj.tableSerial === 'string'
        ? obj.tableSerial
        : undefined;

  const rawBoard =
    typeof obj.fen === 'string'
      ? obj.fen
      : typeof obj.board === 'string'
        ? obj.board
        : undefined;
  const normalizedFen = rawBoard ? normalizeBoardStringToFen(rawBoard) : undefined;
  const clocks = parseClockObject(obj);

  if (!normalizedFen && !clocks && !tableSerial) {
    return null;
  }

  const snapshot: EBoardSnapshot | undefined = normalizedFen
    ? {
        fen: normalizedFen,
        timestampMs: Date.now(),
        sourceId: 'dgt-livechess',
        recognitionKind: 'PR',
        rawBoardMap: fenToSquareMap(normalizedFen, 'PR'),
        clocks,
        tableSerial,
      }
    : undefined;

  return {
    snapshot,
    clocks,
    tableSerial,
  };
}

export class DgtLiveChessAdapter implements EBoardAdapter {
  readonly capabilities: EBoardCapabilities = {
    id: 'dgt-livechess',
    displayName: 'DGT LiveChess (Bridge)',
    tier: 'experimental',
    transport: 'ws-bridge',
    supportsPieceIds: true,
    supportsLeds: true,
    supportsClock: true,
    supportsMultiTable: true,
    supportsTakeback: true,
    supportsSetupMode: true,
    supportsBeep: false,
    supportsBattery: false,
    defaultSettleWindowMs: 250,
  };

  private readonly transport: DgtLiveChessBridgeTransport;
  private connectionState: EBoardConnectionState = 'DISCONNECTED';
  private lastSnapshot: EBoardSnapshot | null = null;
  private listeners = new Set<(event: EBoardAdapterEvent) => void>();
  private unsubTransport: (() => void) | null = null;

  private role: 'desk-input' | 'broadcast-source' = 'desk-input';
  private endpoint: string = DEFAULT_DGT_LIVECHESS_ENDPOINT;
  private selectedTableSerial: string | undefined;
  private settleWindowMs = 250;
  private calmLeds = false;
  private manualDisconnect = false;

  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;

  private lastLedSentMs = 0;
  private ledThrottleTimer: ReturnType<typeof setTimeout> | null = null;
  private queuedLedCommand: EBoardLedCommand | null = null;

  // Broadcast Source: multi-table Shadow-Sync G & 1-frame glitch cleanup
  private knownTables = new Map<string, EBoardLiveChessTableInfo>();
  private pendingGlitchSignature: string | null = null;

  constructor(transport: DgtLiveChessBridgeTransport) {
    this.transport = transport;
  }

  getConnectionState(): EBoardConnectionState {
    return this.connectionState;
  }

  getLastSnapshot(): EBoardSnapshot | null {
    return this.lastSnapshot;
  }

  async connect(options?: EBoardConnectOptions): Promise<void> {
    this.manualDisconnect = false;
    this.clearTimers();

    const targetEndpoint = options?.endpoint?.trim() || DEFAULT_DGT_LIVECHESS_ENDPOINT;
    const validation = validateDgtLoopbackEndpoint(targetEndpoint);
    if (!validation.ok || !validation.normalizedUrl) {
      const err: EBoardError = {
        code: validation.errorCode ?? 'UNSUPPORTED_IN_RUNTIME',
        severity: 'error',
        message: 'Only local loopback DGT LiveChess endpoints are allowed.',
        recoverable: false,
      };
      this.connectionState = 'ERROR';
      this.emit({ type: 'error', error: err });
      this.emit({ type: 'connection', state: 'ERROR', error: err });
      return;
    }

    this.endpoint = validation.normalizedUrl;
    this.selectedTableSerial = options?.tableSerial;
    this.role = options?.role ?? 'desk-input';
    this.settleWindowMs =
      typeof options?.settleWindowMs === 'number' ? Math.max(0, options.settleWindowMs) : 250;
    this.calmLeds = Boolean(options?.calmLeds);
    this.reconnectAttempt = 0;
    this.pendingGlitchSignature = null;

    this.connectionState = 'CONNECTING';
    this.emit({ type: 'connection', state: 'CONNECTING' });

    if (this.unsubTransport) {
      this.unsubTransport();
    }
    this.unsubTransport = this.transport.onBridgeEvent((ev) => this.handleBridgeEvent(ev));

    const res = await this.transport.connect(
      this.endpoint,
      this.selectedTableSerial,
      this.role
    );
    if (!res.ok) {
      const err: EBoardError = {
        code: res.errorCode ?? 'BRIDGE_UNREACHABLE',
        severity: 'error',
        message: res.error ?? 'Unable to connect to DGT LiveChess bridge.',
        recoverable: true,
      };
      this.connectionState = 'ERROR';
      this.emit({ type: 'error', error: err });
      this.emit({ type: 'connection', state: 'ERROR', error: err });
      return;
    }

    this.connectionState = 'CONNECTED';
    this.emit({ type: 'connection', state: 'CONNECTED' });

    if (this.selectedTableSerial) {
      await this.transport.subscribeTable(this.selectedTableSerial);
    }
  }

  async selectTable(serialnr: string): Promise<void> {
    this.selectedTableSerial = serialnr;
    await this.transport.subscribeTable(serialnr);
    const cached = this.knownTables.get(serialnr);
    if (cached?.fen) {
      this.emitSnapshotNow({
        fen: cached.fen,
        timestampMs: Date.now(),
        sourceId: 'dgt-livechess',
        recognitionKind: 'PR',
        rawBoardMap: fenToSquareMap(cached.fen, 'PR'),
        tableSerial: serialnr,
      });
    }
  }

  async disconnect(): Promise<void> {
    this.manualDisconnect = true;
    this.clearTimers();
    if (this.unsubTransport) {
      this.unsubTransport();
      this.unsubTransport = null;
    }
    await this.transport.disconnect();
    this.connectionState = 'DISCONNECTED';
    this.emit({ type: 'connection', state: 'DISCONNECTED' });
  }

  async sendLeds(command: EBoardLedCommand): Promise<boolean> {
    if (this.connectionState !== 'CONNECTED') return false;

    const clampedRate =
      typeof command.rateHz === 'number' ? Math.min(2.0, Math.max(0.1, command.rateHz)) : 2.0;
    const normalized: EBoardLedCommand = {
      ...command,
      squares: [...command.squares],
      pattern: this.calmLeds ? 'solid' : command.pattern ?? 'solid',
      rateHz: this.calmLeds ? undefined : clampedRate,
    };

    const now = Date.now();
    const elapsed = now - this.lastLedSentMs;
    if (elapsed >= MIN_LED_INTERVAL_MS || this.lastLedSentMs === 0) {
      return this.flushLedCommand(normalized, now);
    }

    this.queuedLedCommand = normalized;
    if (!this.ledThrottleTimer) {
      const waitMs = Math.max(1, MIN_LED_INTERVAL_MS - elapsed);
      this.ledThrottleTimer = setTimeout(() => {
        this.ledThrottleTimer = null;
        if (this.queuedLedCommand && this.connectionState === 'CONNECTED') {
          const pending = this.queuedLedCommand;
          this.queuedLedCommand = null;
          void this.flushLedCommand(pending, Date.now());
        }
      }, waitMs);
    }
    return true;
  }

  async clearLeds(): Promise<void> {
    this.queuedLedCommand = null;
    if (this.ledThrottleTimer) {
      clearTimeout(this.ledThrottleTimer);
      this.ledThrottleTimer = null;
    }
    if (this.connectionState !== 'CONNECTED') return;
    await this.transport.sendCommand('clearleds', {
      tableSerial: this.selectedTableSerial,
    });
    this.emit({
      type: 'led-applied',
      command: { intent: 'sync', squares: [], pattern: 'solid', reason: 'clear' },
    });
  }

  subscribe(listener: (event: EBoardAdapterEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async flushLedCommand(command: EBoardLedCommand, nowMs: number): Promise<boolean> {
    this.lastLedSentMs = nowMs;
    const res = await this.transport.sendCommand('setleds', {
      tableSerial: this.selectedTableSerial,
      intent: command.intent,
      squares: command.squares,
      pattern: command.pattern,
      rateHz: command.rateHz,
      durationMs: command.durationMs,
    });
    if (res.ok) {
      this.emit({ type: 'led-applied', command });
    }
    return res.ok;
  }

  private handleBridgeEvent(event: EBoardBridgeEvent): void {
    switch (event.kind) {
      case 'connection': {
        if (event.state === 'DISCONNECTED' && !this.manualDisconnect) {
          this.scheduleReconnect(event.error);
          return;
        }
        if (event.state) {
          this.connectionState = event.state;
          if (event.state === 'CONNECTED') {
            this.reconnectAttempt = 0;
          }
          this.emit({ type: 'connection', state: event.state, error: event.error });
        }
        break;
      }

      case 'error': {
        if (event.error) {
          this.emit({ type: 'error', error: event.error });
        }
        break;
      }

      case 'clock': {
        if (event.clocks) {
          this.emit({
            type: 'clock',
            clocks: event.clocks,
            tableSerial: event.tableSerial ?? this.selectedTableSerial,
          });
        }
        break;
      }

      case 'tables': {
        if (event.tables) {
          for (const t of event.tables) {
            this.knownTables.set(t.serialnr, t);
          }
          this.emit({ type: 'tables', tables: event.tables });

          // Shadow-Sync G: in broadcast-source mode, match active table serial (or fallback match)
          if (this.role === 'broadcast-source') {
            const matched = this.selectedTableSerial
              ? event.tables.find((t) => t.serialnr === this.selectedTableSerial)
              : event.tables.find((t) => Boolean(t.fen));
            if (matched?.fen) {
              this.processIncomingSnapshot({
                fen: matched.fen,
                timestampMs: Date.now(),
                sourceId: 'dgt-livechess',
                recognitionKind: 'PR',
                rawBoardMap: fenToSquareMap(matched.fen, 'PR'),
                tableSerial: matched.serialnr,
              });
            }
          }
        }
        break;
      }

      case 'snapshot': {
        if (event.snapshot) {
          if (
            this.selectedTableSerial &&
            event.snapshot.tableSerial &&
            event.snapshot.tableSerial !== this.selectedTableSerial
          ) {
            return;
          }
          this.processIncomingSnapshot(event.snapshot);
        }
        break;
      }
    }
  }

  private processIncomingSnapshot(snapshot: EBoardSnapshot): void {
    // Broadcast Source: filter 1-frame empty or phantom-drop glitch packets
    if (this.role === 'broadcast-source' && this.lastSnapshot) {
      const prevCount = Object.keys(this.lastSnapshot.rawBoardMap).length;
      const nextCount = Object.keys(snapshot.rawBoardMap).length;
      const isSuspiciousDrop =
        prevCount >= 4 && (nextCount === 0 || prevCount - nextCount >= 8);

      if (isSuspiciousDrop) {
        const sig = `${snapshot.tableSerial ?? ''}|${snapshot.fen}|${nextCount}`;
        if (this.pendingGlitchSignature !== sig) {
          // Hold 1st glitch frame; only accept if confirmed by a consecutive identical packet
          this.pendingGlitchSignature = sig;
          return;
        }
      }
      this.pendingGlitchSignature = null;
    }

    if (this.role === 'desk-input' && this.settleWindowMs > 0) {
      if (this.settleTimer) {
        clearTimeout(this.settleTimer);
      }
      this.settleTimer = setTimeout(() => {
        this.settleTimer = null;
        this.emitSnapshotNow(snapshot);
      }, this.settleWindowMs);
      return;
    }

    this.emitSnapshotNow(snapshot);
  }

  private emitSnapshotNow(snapshot: EBoardSnapshot): void {
    this.lastSnapshot = snapshot;
    this.emit({ type: 'snapshot', snapshot });
  }

  private scheduleReconnect(error?: EBoardError): void {
    if (this.manualDisconnect) return;
    const delay =
      RECONNECT_BACKOFF_MS[Math.min(this.reconnectAttempt, RECONNECT_BACKOFF_MS.length - 1)];
    this.reconnectAttempt += 1;
    this.connectionState = 'RECONNECTING';
    this.emit({ type: 'connection', state: 'RECONNECTING', error });

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.manualDisconnect) return;
      void this.transport.connect(this.endpoint, this.selectedTableSerial, this.role).then((res) => {
        if (res.ok) {
          this.reconnectAttempt = 0;
          this.connectionState = 'CONNECTED';
          this.emit({ type: 'connection', state: 'CONNECTED' });
        } else {
          this.scheduleReconnect({
            code: res.errorCode ?? 'BRIDGE_UNREACHABLE',
            severity: 'warning',
            message: res.error ?? 'Reconnecting to DGT LiveChess bridge failed.',
            recoverable: true,
          });
        }
      });
    }, delay);
  }

  private clearTimers(): void {
    if (this.settleTimer) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ledThrottleTimer) {
      clearTimeout(this.ledThrottleTimer);
      this.ledThrottleTimer = null;
    }
    this.queuedLedCommand = null;
  }

  private emit(event: EBoardAdapterEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}
