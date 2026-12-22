import * as crypto from 'node:crypto';
import * as http from 'node:http';
import * as net from 'node:net';
import { isE2eHarnessActive } from './e2eHarness';

export type EBoardConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'ERROR';

export type EBoardErrorCode =
  | 'USER_CANCELLED'
  | 'PERMISSION_DENIED'
  | 'BRIDGE_UNREACHABLE'
  | 'DEVICE_NOT_FOUND'
  | 'DEVICE_DISCONNECTED'
  | 'PORT_BUSY'
  | 'DRIVER_REQUIRED'
  | 'PROTOCOL_PARSE_ERROR'
  | 'CALIBRATION_REQUIRED'
  | 'UNSUPPORTED_IN_RUNTIME';

export type EBoardSquareOccupation =
  | 'P' | 'N' | 'B' | 'R' | 'Q' | 'K'
  | 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
  | '?';

export type EBoardSquareMap = Record<string, EBoardSquareOccupation>;

export interface EBoardClockState {
  whiteMs: number;
  blackMs: number;
  activeSide?: 'w' | 'b' | null;
  running?: boolean;
  flagFallen?: 'w' | 'b' | null;
  source: 'board' | 'livechess' | 'local';
}

export interface EBoardSnapshot {
  fen: string;
  timestampMs: number;
  sourceId: 'virtual' | 'dgt-livechess' | 'chessnut-hid';
  recognitionKind: 'PR' | 'SO';
  rawBoardMap: EBoardSquareMap;
  clocks?: EBoardClockState;
  tableSerial?: string;
  batteryPercent?: number | null;
  flippedOrientation?: boolean;
}

export interface EBoardError {
  code: EBoardErrorCode;
  severity: 'info' | 'warning' | 'error';
  message: string;
  recoverable: boolean;
  detail?: string;
}

export interface EBoardLiveChessTableInfo {
  serialnr: string;
  name?: string;
  white?: string;
  black?: string;
  fen?: string;
  pgn?: string;
  whiteClockMs?: number;
  blackClockMs?: number;
  activeSide?: 'w' | 'b' | null;
  flagFallen?: 'w' | 'b' | null;
}

export interface EBoardDevicePickerDevice {
  deviceId: string;
  displayName: string;
  vendorId?: number;
  productId?: number;
}

export interface EBoardDevicePickerRequest {
  requestId: string;
  transport: 'webhid' | 'webserial' | 'ble';
  devices: EBoardDevicePickerDevice[];
}

export interface EBoardBridgeEvent {
  kind: 'connection' | 'tables' | 'snapshot' | 'clock' | 'error';
  state?: EBoardConnectionState;
  tables?: EBoardLiveChessTableInfo[];
  snapshot?: EBoardSnapshot;
  clocks?: EBoardClockState;
  tableSerial?: string;
  error?: EBoardError;
}

export interface EBoardBridgeProbeResult {
  ok: boolean;
  endpoint: string;
  tables: EBoardLiveChessTableInfo[];
  errorCode?: EBoardErrorCode;
  error?: string;
}

export interface EBoardBridgeActionResult {
  ok: boolean;
  errorCode?: EBoardErrorCode;
  error?: string;
}

export interface LoopbackValidationResult {
  ok: boolean;
  normalizedWsUrl?: string;
  normalizedHttpUrl?: string;
  host?: string;
  connectHost?: string;
  port?: number;
  wsPath?: string;
  errorCode?: EBoardErrorCode;
  error?: string;
}

export interface SessionLike {
  setPermissionCheckHandler?: (
    handler:
      | ((
          webContents: any,
          permission: string,
          requestingOrigin: string,
          details?: any
        ) => boolean)
      | null
  ) => void;
  setDevicePermissionHandler?: (handler: ((details: any) => boolean) | null) => void;
  on(
    event: 'select-hid-device',
    listener: (
      event: { preventDefault: () => void },
      details: {
        deviceList?: Array<{
          deviceId?: string;
          name?: string;
          vendorId?: number;
          productId?: number;
        }>;
      },
      callback: (deviceId: string) => void
    ) => void
  ): unknown;
  on(
    event: 'select-serial-port',
    listener: (
      event: { preventDefault: () => void },
      portList: Array<{
        portId?: string;
        displayName?: string;
        portName?: string;
        vendorId?: string | number;
        productId?: string | number;
      }>,
      webContents: any,
      callback: (portId: string) => void
    ) => void
  ): unknown;
  removeListener?(event: 'select-hid-device', listener: (...args: any[]) => void): unknown;
  removeListener?(event: 'select-serial-port', listener: (...args: any[]) => void): unknown;
}

export interface WebContentsLike {
  on(
    event: 'select-bluetooth-device',
    listener: (
      event: { preventDefault: () => void },
      deviceList: Array<{ deviceId?: string; deviceName?: string }>,
      callback: (deviceId: string) => void
    ) => void
  ): unknown;
  removeListener?(event: 'select-bluetooth-device', listener: (...args: any[]) => void): unknown;
  getURL?: () => string;
}

const DEFAULT_LIVECHESS_ENDPOINT = 'ws://127.0.0.1:1982/api/v1.0';
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const ALLOWED_LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const MAX_WS_FRAME_BYTES = 16 * 1024 * 1024;
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function extractRawAuthorityHost(rawUrl: string): string | null {
  const schemeIdx = rawUrl.indexOf('://');
  if (schemeIdx === -1) return null;
  const afterScheme = rawUrl.slice(schemeIdx + 3);
  const slashIdx = afterScheme.search(/[/?#]/);
  const authority = slashIdx === -1 ? afterScheme : afterScheme.slice(0, slashIdx);
  if (!authority || authority.includes('@')) return null;
  if (authority.startsWith('[')) {
    const closeIdx = authority.indexOf(']');
    if (closeIdx === -1) return null;
    const afterBracket = authority.slice(closeIdx + 1);
    if (afterBracket && !afterBracket.startsWith(':')) return null;
    return authority.slice(0, closeIdx + 1).toLowerCase();
  }
  const colonIdx = authority.indexOf(':');
  const hostOnly = colonIdx === -1 ? authority : authority.slice(0, colonIdx);
  return hostOnly.toLowerCase();
}

/**
 * Strict loopback SSRF allowlist:
 * - Only ws: or http: schemes
 * - No userinfo (@)
 * - Hostname strictly localhost, 127.0.0.1, [::1], or ::1
 */
export function validateLoopbackEndpoint(rawEndpoint?: string): LoopbackValidationResult {
  const candidate = (rawEndpoint ?? DEFAULT_LIVECHESS_ENDPOINT).trim();
  if (!candidate) {
    return {
      ok: false,
      errorCode: 'BRIDGE_UNREACHABLE',
      error: 'Empty LiveChess endpoint.',
    };
  }
  if (/[\s\u0000-\u001f]/.test(candidate)) {
    return {
      ok: false,
      errorCode: 'BRIDGE_UNREACHABLE',
      error: 'Invalid characters in endpoint URL.',
    };
  }

  const rawHost = extractRawAuthorityHost(candidate);
  if (!rawHost || !ALLOWED_LOOPBACK_HOSTS.has(rawHost)) {
    return {
      ok: false,
      errorCode: 'BRIDGE_UNREACHABLE',
      error:
        'Blocked non-loopback endpoint: only localhost, 127.0.0.1, or ::1 is permitted.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      ok: false,
      errorCode: 'BRIDGE_UNREACHABLE',
      error: 'Malformed endpoint URL.',
    };
  }

  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      errorCode: 'BRIDGE_UNREACHABLE',
      error: `Unsupported protocol "${parsed.protocol}": only ws: or http: is permitted.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      errorCode: 'BRIDGE_UNREACHABLE',
      error: 'Endpoint credentials/userinfo are not permitted.',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_LOOPBACK_HOSTS.has(hostname)) {
    return {
      ok: false,
      errorCode: 'BRIDGE_UNREACHABLE',
      error:
        'Blocked non-loopback hostname: only localhost, 127.0.0.1, or ::1 is permitted.',
    };
  }

  const port = parsed.port ? Number(parsed.port) : 1982;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return {
      ok: false,
      errorCode: 'BRIDGE_UNREACHABLE',
      error: 'Invalid endpoint port.',
    };
  }

  const isIpv6 = hostname === '[::1]' || hostname === '::1';
  const formattedHost = isIpv6 ? '[::1]' : hostname;
  const connectHost = isIpv6 ? '::1' : hostname;
  const wsPath =
    parsed.pathname && parsed.pathname !== '/'
      ? `${parsed.pathname}${parsed.search}`
      : '/api/v1.0';

  return {
    ok: true,
    normalizedWsUrl: `ws://${formattedHost}:${port}${wsPath}`,
    normalizedHttpUrl: `http://${formattedHost}:${port}`,
    host: formattedHost,
    connectHost,
    port,
    wsPath,
  };
}

export function isAllowedEBoardOrigin(originOrUrl: string | undefined | null): boolean {
  if (!originOrUrl || typeof originOrUrl !== 'string') return false;
  const trimmed = originOrUrl.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('app://') || lower.startsWith('file://')) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'app:' || parsed.protocol === 'file:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname.toLowerCase() === 'localhost' || parsed.hostname === '127.0.0.1') &&
      parsed.port === '5173'
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function normalizeFenString(rawBoardOrFen: string): string {
  const trimmed = rawBoardOrFen.trim();
  if (!trimmed) return '8/8/8/8/8/8/8/8 w - - 0 1';
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 4) return trimmed;
  return `${parts[0]} w KQkq - 0 1`;
}

function fenToSquareMap(rawBoardOrFen: string): EBoardSquareMap {
  const placement = rawBoardOrFen.trim().split(/\s+/)[0] || '';
  const ranks = placement.split('/');
  const map: EBoardSquareMap = {};
  if (ranks.length !== 8) return map;

  for (let r = 0; r < 8; r++) {
    const rankNum = 8 - r;
    const row = ranks[r];
    let fileIdx = 0;
    for (let i = 0; i < row.length && fileIdx < 8; i++) {
      const ch = row[i];
      if (ch >= '1' && ch <= '8') {
        fileIdx += Number(ch);
      } else if ('PNBRQKpnbrqk'.includes(ch)) {
        map[`${FILES[fileIdx]}${rankNum}`] = ch as EBoardSquareOccupation;
        fileIdx += 1;
      }
    }
  }
  return map;
}

function parseClockPayload(raw: Record<string, unknown>): EBoardClockState | undefined {
  const clockObj =
    raw.clock && typeof raw.clock === 'object'
      ? (raw.clock as Record<string, unknown>)
      : raw.clocks && typeof raw.clocks === 'object'
      ? (raw.clocks as Record<string, unknown>)
      : null;

  const whiteMsRaw =
    raw.whiteClockMs ??
    raw.whiteMs ??
    clockObj?.whiteMs ??
    clockObj?.whiteClockMs ??
    (typeof clockObj?.white === 'number' ? clockObj.white * 1000 : undefined);
  const blackMsRaw =
    raw.blackClockMs ??
    raw.blackMs ??
    clockObj?.blackMs ??
    clockObj?.blackClockMs ??
    (typeof clockObj?.black === 'number' ? clockObj.black * 1000 : undefined);

  if (typeof whiteMsRaw !== 'number' || typeof blackMsRaw !== 'number') {
    return undefined;
  }

  const rawTurn =
    raw.activeSide ?? clockObj?.activeSide ?? clockObj?.turn ?? clockObj?.active;
  let activeSide: 'w' | 'b' | null | undefined = null;
  if (rawTurn === 'w' || rawTurn === 'white') activeSide = 'w';
  else if (rawTurn === 'b' || rawTurn === 'black') activeSide = 'b';

  const rawFlag = raw.flagFallen ?? clockObj?.flagFallen ?? clockObj?.flag;
  let flagFallen: 'w' | 'b' | null = null;
  if (rawFlag === 'w' || rawFlag === 'white') flagFallen = 'w';
  else if (rawFlag === 'b' || rawFlag === 'black') flagFallen = 'b';

  const runningVal = clockObj?.running ?? clockObj?.run ?? raw.running;

  return {
    whiteMs: Math.max(0, Math.round(whiteMsRaw)),
    blackMs: Math.max(0, Math.round(blackMsRaw)),
    activeSide,
    running: typeof runningVal === 'boolean' ? runningVal : Boolean(activeSide),
    flagFallen,
    source: 'livechess',
  };
}

function normalizeTableEntry(entry: unknown): EBoardLiveChessTableInfo | null {
  if (!entry || typeof entry !== 'object') return null;
  const obj = entry as Record<string, unknown>;
  const serial = String(obj.serialnr ?? obj.serial ?? obj.id ?? '').trim();
  if (!serial) return null;

  const clocks = parseClockPayload(obj);
  const rawBoard =
    typeof obj.fen === 'string'
      ? obj.fen
      : typeof obj.board === 'string'
      ? obj.board
      : undefined;

  return {
    serialnr: serial,
    name: typeof obj.name === 'string' ? obj.name : typeof obj.source === 'string' ? obj.source : undefined,
    white: typeof obj.white === 'string' ? obj.white : undefined,
    black: typeof obj.black === 'string' ? obj.black : undefined,
    fen: rawBoard ? normalizeFenString(rawBoard) : undefined,
    pgn: typeof obj.pgn === 'string' ? obj.pgn : undefined,
    whiteClockMs: clocks?.whiteMs,
    blackClockMs: clocks?.blackMs,
    activeSide: clocks?.activeSide ?? null,
    flagFallen: clocks?.flagFallen ?? null,
  };
}

function extractTablesFromPayload(payload: unknown): EBoardLiveChessTableInfo[] {
  const candidates = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
    ? Array.isArray((payload as Record<string, unknown>).tables)
      ? ((payload as Record<string, unknown>).tables as unknown[])
      : Array.isArray((payload as Record<string, unknown>).param)
      ? ((payload as Record<string, unknown>).param as unknown[])
      : Array.isArray((payload as Record<string, unknown>).eboards)
      ? ((payload as Record<string, unknown>).eboards as unknown[])
      : []
    : [];

  const result: EBoardLiveChessTableInfo[] = [];
  for (const item of candidates) {
    const normalized = normalizeTableEntry(item);
    if (normalized) result.push(normalized);
  }
  return result;
}

class LoopbackWebSocketClient {
  private socket: net.Socket | null = null;
  private buffer = Buffer.alloc(0);
  private handshakeDone = false;
  private expectedAccept = '';
  private closed = false;
  private fragmentOpcode: number | null = null;
  private fragmentChunks: Buffer[] = [];
  private connectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly connectHost: string,
    private readonly hostHeader: string,
    private readonly port: number,
    private readonly wsPath: string,
    private readonly handlers: {
      onMessage: (text: string) => void;
      onClose: (reason?: string) => void;
      onError: (err: Error) => void;
    }
  ) {}

  connect(timeoutMs = 3000): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.closed) {
        reject(new Error('Socket already closed'));
        return;
      }

      let settled = false;
      const fail = (err: Error) => {
        if (this.connectTimer) {
          clearTimeout(this.connectTimer);
          this.connectTimer = null;
        }
        if (!settled) {
          settled = true;
          this.close();
          reject(err);
        } else {
          this.handlers.onError(err);
        }
      };

      const key = crypto.randomBytes(16).toString('base64');
      this.expectedAccept = crypto
        .createHash('sha1')
        .update(`${key}${WS_GUID}`)
        .digest('base64');

      const sock = net.createConnection({ host: this.connectHost, port: this.port });
      this.socket = sock;

      this.connectTimer = setTimeout(() => {
        fail(new Error('WebSocket connection timed out'));
      }, timeoutMs);

      sock.on('connect', () => {
        const req = [
          `GET ${this.wsPath} HTTP/1.1`,
          `Host: ${this.hostHeader}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '',
          '',
        ].join('\r\n');
        sock.write(req);
      });

      sock.on('data', (chunk: Buffer) => {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        if (!this.handshakeDone) {
          const headerEnd = this.buffer.indexOf('\r\n\r\n');
          if (headerEnd === -1) {
            if (this.buffer.length > 16384) {
              fail(new Error('WebSocket handshake response too large'));
            }
            return;
          }
          const headerText = this.buffer.slice(0, headerEnd).toString('ascii');
          this.buffer = this.buffer.slice(headerEnd + 4);
          const lines = headerText.split('\r\n');
          const statusLine = lines[0] || '';
          if (!/\s101\s/.test(statusLine)) {
            fail(new Error(`Unexpected WebSocket status: ${statusLine}`));
            return;
          }
          const acceptHeader = lines.find((l) =>
            l.toLowerCase().startsWith('sec-websocket-accept:')
          );
          const acceptValue = acceptHeader
            ? acceptHeader.slice(acceptHeader.indexOf(':') + 1).trim()
            : '';
          if (acceptValue !== this.expectedAccept) {
            fail(new Error('Invalid Sec-WebSocket-Accept header'));
            return;
          }
          this.handshakeDone = true;
          if (this.connectTimer) {
            clearTimeout(this.connectTimer);
            this.connectTimer = null;
          }
          if (!settled) {
            settled = true;
            resolve();
          }
        }

        this.drainFrames();
      });

      sock.on('error', (err) => {
        fail(err instanceof Error ? err : new Error(String(err)));
      });

      sock.on('close', () => {
        if (this.connectTimer) {
          clearTimeout(this.connectTimer);
          this.connectTimer = null;
        }
        if (!settled) {
          settled = true;
          reject(new Error('WebSocket closed during handshake'));
        } else if (!this.closed) {
          this.closed = true;
          this.handlers.onClose('Socket closed');
        }
      });
    });
  }

  private drainFrames(): void {
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        const hi = this.buffer.readUInt32BE(2);
        const lo = this.buffer.readUInt32BE(6);
        payloadLen = hi * 0x100000000 + lo;
        offset = 10;
      }

      if (payloadLen > MAX_WS_FRAME_BYTES) {
        this.handlers.onError(new Error('WebSocket frame exceeds max allowed size'));
        this.close();
        return;
      }

      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + payloadLen) {
        return;
      }

      let payload = this.buffer.slice(offset + maskLen, offset + maskLen + payloadLen);
      if (masked) {
        const maskKey = this.buffer.slice(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ maskKey[i & 3];
        }
        payload = unmasked;
      }

      this.buffer = this.buffer.slice(offset + maskLen + payloadLen);

      if (opcode === 0x8) {
        this.close();
        this.handlers.onClose('Remote closed WebSocket');
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        this.sendFrame(0x0a, payload);
        continue;
      }
      if (opcode === 0x0a) {
        continue;
      }

      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          this.handlers.onMessage(payload.toString('utf8'));
        } else {
          this.fragmentOpcode = opcode;
          this.fragmentChunks = [payload];
        }
      } else if (opcode === 0x0 && this.fragmentOpcode !== null) {
        this.fragmentChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(this.fragmentChunks);
          this.fragmentOpcode = null;
          this.fragmentChunks = [];
          this.handlers.onMessage(full.toString('utf8'));
        }
      }
    }
  }

  private sendFrame(opcode: number, payload: Buffer): boolean {
    if (this.closed || !this.socket || !this.socket.writable) return false;
    const len = payload.length;
    let headerLen = 2;
    if (len >= 126 && len <= 65535) headerLen = 4;
    else if (len > 65535) headerLen = 10;

    const frame = Buffer.allocUnsafe(headerLen + 4 + len);
    frame[0] = 0x80 | (opcode & 0x0f);
    if (len < 126) {
      frame[1] = 0x80 | len;
    } else if (len <= 65535) {
      frame[1] = 0x80 | 126;
      frame.writeUInt16BE(len, 2);
    } else {
      frame[1] = 0x80 | 127;
      frame.writeUInt32BE(Math.floor(len / 0x100000000), 2);
      frame.writeUInt32BE(len >>> 0, 6);
    }

    const maskKey = crypto.randomBytes(4);
    maskKey.copy(frame, headerLen);
    for (let i = 0; i < len; i++) {
      frame[headerLen + 4 + i] = payload[i] ^ maskKey[i & 3];
    }

    this.socket.write(frame);
    return true;
  }

  sendText(text: string): boolean {
    if (!this.handshakeDone) return false;
    return this.sendFrame(0x1, Buffer.from(text, 'utf8'));
  }

  isOpen(): boolean {
    return !this.closed && this.handshakeDone && Boolean(this.socket && !this.socket.destroyed);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.socket) {
      try {
        if (this.handshakeDone && this.socket.writable) {
          this.sendCloseFrameSafe();
        }
        this.socket.destroy();
      } catch {
        // ignore socket teardown errors
      }
      this.socket = null;
    }
  }

  private sendCloseFrameSafe(): void {
    if (!this.socket || !this.socket.writable) return;
    const maskKey = crypto.randomBytes(4);
    const frame = Buffer.allocUnsafe(6);
    frame[0] = 0x88;
    frame[1] = 0x80;
    maskKey.copy(frame, 2);
    this.socket.write(frame);
  }
}

function httpGetJson(
  urlStr: string,
  timeoutMs: number,
  activeRequests: Set<http.ClientRequest>
): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const req = http.get(urlStr, { timeout: timeoutMs }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => {
        activeRequests.delete(req);
        const text = Buffer.concat(chunks).toString('utf8');
        try {
          resolve({ status: res.statusCode ?? 0, body: text ? JSON.parse(text) : null });
        } catch {
          resolve({ status: res.statusCode ?? 0, body: text });
        }
      });
    });
    activeRequests.add(req);
    req.on('timeout', () => {
      activeRequests.delete(req);
      req.destroy(new Error('HTTP probe timed out'));
    });
    req.on('error', (err) => {
      activeRequests.delete(req);
      reject(err);
    });
  });
}

export interface EBoardBridgeOptions {
  onEvent: (event: EBoardBridgeEvent) => void;
  onDevicePickerRequest?: (request: EBoardDevicePickerRequest) => void;
}

export interface EBoardBridgeInstance {
  probeLiveChess: (payload?: {
    endpoint?: string;
    timeoutMs?: number;
  }) => Promise<EBoardBridgeProbeResult>;
  connectLiveChess: (payload?: {
    endpoint?: string;
    tableSerial?: string;
    role?: 'desk-input' | 'broadcast-source';
  }) => Promise<EBoardBridgeActionResult>;
  disconnectLiveChess: () => Promise<{ ok: boolean }>;
  subscribeLiveChessTable: (payload: {
    tableSerial: string | null;
  }) => Promise<{ ok: boolean; errorCode?: EBoardErrorCode; error?: string }>;
  sendLiveChessCommand: (payload: {
    command: string;
    args?: Record<string, unknown>;
  }) => Promise<{ ok: boolean; errorCode?: EBoardErrorCode; error?: string }>;
  registerEBoardSessionHandlers: (
    targetSession: SessionLike,
    options?: { webContents?: WebContentsLike }
  ) => () => void;
  registerWebContentsBluetoothPicker: (webContents: WebContentsLike) => () => void;
  resolveDevicePicker: (requestId: string, selectedDeviceId: string) => { ok: boolean };
  cancelPendingPickers: () => void;
  triggerMockDevicePicker: (options?: {
    transport?: 'webhid' | 'webserial' | 'ble';
    devices?: EBoardDevicePickerDevice[];
    forceAllowInTest?: boolean;
  }) => {
    ok: boolean;
    requestId?: string;
    errorCode?: EBoardErrorCode;
    selectionPromise?: Promise<string>;
  };
  getPendingPickerCount: () => number;
  dispose: () => void;
}

export function createEBoardBridge(options: EBoardBridgeOptions): EBoardBridgeInstance {
  let disposed = false;
  let wantConnected = false;
  let activeEndpoint = DEFAULT_LIVECHESS_ENDPOINT;
  let activeTableSerial: string | null = null;
  let activeRole: 'desk-input' | 'broadcast-source' = 'desk-input';
  let wsClient: LoopbackWebSocketClient | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempts = 0;
  let rpcCounter = 0;
  let pickerCounter = 0;
  const activeHttpRequests = new Set<http.ClientRequest>();
  const pendingPickers = new Map<
    string,
    { callback: (deviceId: string) => void; resolved: boolean }
  >();

  const emitEvent = (event: EBoardBridgeEvent) => {
    if (disposed) return;
    options.onEvent(event);
  };

  const clearReconnectTimer = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const closeActiveWs = () => {
    if (wsClient) {
      const client = wsClient;
      wsClient = null;
      client.close();
    }
  };

  const cancelPendingPickers = () => {
    const entries = Array.from(pendingPickers.entries());
    pendingPickers.clear();
    for (const [, entry] of entries) {
      if (!entry.resolved) {
        entry.resolved = true;
        try {
          entry.callback('');
        } catch {
          // ignore callback teardown error
        }
      }
    }
  };

  const resolveDevicePicker = (requestId: string, selectedDeviceId: string): { ok: boolean } => {
    const entry = pendingPickers.get(requestId);
    if (!entry) {
      return { ok: true };
    }
    pendingPickers.delete(requestId);
    if (!entry.resolved) {
      entry.resolved = true;
      try {
        entry.callback(typeof selectedDeviceId === 'string' ? selectedDeviceId : '');
      } catch {
        // ignore callback errors
      }
    }
    return { ok: true };
  };

  const enqueuePickerRequest = (
    transport: 'webhid' | 'webserial' | 'ble',
    devices: EBoardDevicePickerDevice[],
    callback: (deviceId: string) => void
  ): string => {
    const requestId = `eboard-picker-${Date.now()}-${++pickerCounter}`;
    pendingPickers.set(requestId, { callback, resolved: false });
    if (!disposed && options.onDevicePickerRequest) {
      options.onDevicePickerRequest({
        requestId,
        transport,
        devices,
      });
    } else {
      resolveDevicePicker(requestId, '');
    }
    return requestId;
  };

  const handleIncomingWsText = (text: string) => {
    if (disposed) return;
    let msg: Record<string, unknown>;
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') return;
      msg = parsed as Record<string, unknown>;
    } catch {
      emitEvent({
        kind: 'error',
        error: {
          code: 'PROTOCOL_PARSE_ERROR',
          severity: 'warning',
          message: 'Received malformed JSON message from LiveChess bridge.',
          recoverable: true,
        },
      });
      return;
    }

    // Direct normalized events (used by mock servers or normalized feeds)
    if (msg.kind === 'tables' || msg.type === 'tables') {
      const tables = extractTablesFromPayload(msg);
      emitEvent({ kind: 'tables', tables });
      return;
    }
    if (msg.kind === 'snapshot' || msg.type === 'snapshot') {
      const rawSnap =
        msg.snapshot && typeof msg.snapshot === 'object'
          ? (msg.snapshot as Record<string, unknown>)
          : msg;
      const boardStr =
        typeof rawSnap.fen === 'string'
          ? rawSnap.fen
          : typeof rawSnap.board === 'string'
          ? rawSnap.board
          : '';
      const tableSerial =
        typeof rawSnap.tableSerial === 'string'
          ? rawSnap.tableSerial
          : typeof rawSnap.serialnr === 'string'
          ? rawSnap.serialnr
          : activeTableSerial || undefined;
      const clocks = parseClockPayload(rawSnap);
      if (boardStr) {
        const fen = normalizeFenString(boardStr);
        emitEvent({
          kind: 'snapshot',
          tableSerial,
          snapshot: {
            fen,
            timestampMs:
              typeof rawSnap.timestampMs === 'number' ? rawSnap.timestampMs : Date.now(),
            sourceId: 'dgt-livechess',
            recognitionKind: 'PR',
            rawBoardMap: fenToSquareMap(fen),
            clocks,
            tableSerial,
            flippedOrientation: Boolean(rawSnap.flippedOrientation ?? rawSnap.flipped),
          },
        });
      }
      if (clocks) {
        emitEvent({ kind: 'clock', clocks, tableSerial });
      }
      return;
    }
    if (msg.kind === 'clock' || msg.type === 'clock') {
      const clocks = parseClockPayload(msg);
      const tableSerial =
        typeof msg.tableSerial === 'string'
          ? msg.tableSerial
          : typeof msg.serialnr === 'string'
          ? msg.serialnr
          : activeTableSerial || undefined;
      if (clocks) {
        emitEvent({ kind: 'clock', clocks, tableSerial });
      }
      return;
    }

    // LiveChess 2.x JSON-RPC response / feed envelope
    if (msg.response === 'call' && Array.isArray(msg.param)) {
      const tables = extractTablesFromPayload(msg.param);
      emitEvent({ kind: 'tables', tables });
      return;
    }

    const feedPayload =
      msg.response === 'feed' && msg.param && typeof msg.param === 'object'
        ? (msg.param as Record<string, unknown>)
        : msg.method === 'eboard' && msg.params && typeof msg.params === 'object'
        ? (msg.params as Record<string, unknown>)
        : null;

    if (feedPayload) {
      const tableSerial =
        typeof feedPayload.serialnr === 'string'
          ? feedPayload.serialnr
          : typeof feedPayload.tableSerial === 'string'
          ? feedPayload.tableSerial
          : activeTableSerial || undefined;
      const clocks = parseClockPayload(feedPayload);
      const rawBoard =
        typeof feedPayload.fen === 'string'
          ? feedPayload.fen
          : typeof feedPayload.board === 'string'
          ? feedPayload.board
          : '';
      if (rawBoard) {
        const fen = normalizeFenString(rawBoard);
        emitEvent({
          kind: 'snapshot',
          tableSerial,
          snapshot: {
            fen,
            timestampMs: Date.now(),
            sourceId: 'dgt-livechess',
            recognitionKind: 'PR',
            rawBoardMap: fenToSquareMap(fen),
            clocks,
            tableSerial,
            flippedOrientation: Boolean(feedPayload.flipped),
          },
        });
      }
      if (clocks) {
        emitEvent({ kind: 'clock', clocks, tableSerial });
      }
    }
  };

  const sendWsJson = (payload: Record<string, unknown>): boolean => {
    if (!wsClient || !wsClient.isOpen()) return false;
    return wsClient.sendText(JSON.stringify(payload));
  };

  const subscribeTableInternal = (tableSerial: string | null) => {
    if (!wsClient || !wsClient.isOpen()) return false;
    const callId = ++rpcCounter;
    return sendWsJson({
      call: 'subscribe',
      id: callId,
      param: {
        feed: 'eboard',
        id: callId,
        param: tableSerial ? { serialnr: tableSerial } : {},
      },
    });
  };

  const scheduleReconnect = () => {
    if (disposed || !wantConnected || reconnectTimer) return;
    const delayMs = Math.min(10_000, 1000 * Math.pow(2, reconnectAttempts));
    reconnectAttempts += 1;
    emitEvent({ kind: 'connection', state: 'RECONNECTING' });
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (disposed || !wantConnected) return;
      void openLiveChessSocket();
    }, delayMs);
    if (typeof reconnectTimer.unref === 'function') {
      reconnectTimer.unref();
    }
  };

  const openLiveChessSocket = async (): Promise<EBoardBridgeActionResult> => {
    const validation = validateLoopbackEndpoint(activeEndpoint);
    if (!validation.ok || !validation.connectHost || !validation.host || !validation.port || !validation.wsPath) {
      const errorMsg = validation.error || 'Blocked non-loopback endpoint.';
      emitEvent({
        kind: 'connection',
        state: 'ERROR',
        error: {
          code: 'BRIDGE_UNREACHABLE',
          severity: 'error',
          message: errorMsg,
          recoverable: true,
        },
      });
      return { ok: false, errorCode: 'BRIDGE_UNREACHABLE', error: errorMsg };
    }

    closeActiveWs();
    emitEvent({ kind: 'connection', state: 'CONNECTING' });

    const client = new LoopbackWebSocketClient(
      validation.connectHost,
      `${validation.host}:${validation.port}`,
      validation.port,
      validation.wsPath,
      {
        onMessage: (text) => handleIncomingWsText(text),
        onClose: () => {
          if (wsClient === client) {
            wsClient = null;
            if (wantConnected && !disposed) {
              scheduleReconnect();
            } else if (!disposed) {
              emitEvent({ kind: 'connection', state: 'DISCONNECTED' });
            }
          }
        },
        onError: (err) => {
          if (!disposed) {
            emitEvent({
              kind: 'error',
              error: {
                code: 'BRIDGE_UNREACHABLE',
                severity: 'warning',
                message: err.message,
                recoverable: true,
              },
            });
          }
        },
      }
    );

    wsClient = client;
    try {
      await client.connect(3000);
      if (disposed || !wantConnected || wsClient !== client) {
        client.close();
        return { ok: false, errorCode: 'USER_CANCELLED', error: 'Connection canceled.' };
      }
      reconnectAttempts = 0;
      emitEvent({ kind: 'connection', state: 'CONNECTED' });

      sendWsJson({ call: 'eboards', id: ++rpcCounter, param: null });
      if (activeTableSerial || activeRole === 'desk-input' || activeRole === 'broadcast-source') {
        subscribeTableInternal(activeTableSerial);
      }
      return { ok: true };
    } catch (err) {
      if (wsClient === client) {
        wsClient = null;
      }
      const message = err instanceof Error ? err.message : String(err);
      if (wantConnected && !disposed) {
        scheduleReconnect();
      } else {
        emitEvent({
          kind: 'connection',
          state: 'ERROR',
          error: {
            code: 'BRIDGE_UNREACHABLE',
            severity: 'error',
            message,
            recoverable: true,
          },
        });
      }
      return { ok: false, errorCode: 'BRIDGE_UNREACHABLE', error: message };
    }
  };

  const probeLiveChess = async (payload?: {
    endpoint?: string;
    timeoutMs?: number;
  }): Promise<EBoardBridgeProbeResult> => {
    const rawEndpoint = payload?.endpoint ?? activeEndpoint;
    const validation = validateLoopbackEndpoint(rawEndpoint);
    if (!validation.ok || !validation.normalizedHttpUrl || !validation.normalizedWsUrl) {
      return {
        ok: false,
        endpoint: rawEndpoint,
        tables: [],
        errorCode: validation.errorCode ?? 'BRIDGE_UNREACHABLE',
        error: validation.error ?? 'Blocked non-loopback endpoint.',
      };
    }

    const timeoutMs = Math.max(250, Math.min(10_000, payload?.timeoutMs ?? 2000));
    const paths = ['/api/v1.0/eboards', '/eboards'];
    let lastError = 'LiveChess bridge did not respond.';

    for (const p of paths) {
      try {
        const res = await httpGetJson(
          `${validation.normalizedHttpUrl}${p}`,
          timeoutMs,
          activeHttpRequests
        );
        if (res.status >= 200 && res.status < 300 && res.body !== null && typeof res.body === 'object') {
          const tables = extractTablesFromPayload(res.body);
          return {
            ok: true,
            endpoint: validation.normalizedWsUrl,
            tables,
          };
        }
        lastError = `HTTP ${res.status} from ${p}`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    // Fallback: try brief WebSocket probe (`call: eboards`)
    if (validation.connectHost && validation.host && validation.port && validation.wsPath) {
      const wsProbeResult = await new Promise<EBoardBridgeProbeResult | null>((resolve) => {
        let done = false;
        const collectedTables: EBoardLiveChessTableInfo[] = [];
        const probeClient = new LoopbackWebSocketClient(
          validation.connectHost!,
          `${validation.host!}:${validation.port!}`,
          validation.port!,
          validation.wsPath!,
          {
            onMessage: (text) => {
              try {
                const parsed = JSON.parse(text);
                const tables = extractTablesFromPayload(parsed);
                if (tables.length > 0 || (parsed && parsed.response === 'call')) {
                  collectedTables.push(...tables);
                  if (!done) {
                    done = true;
                    clearTimeout(timer);
                    probeClient.close();
                    resolve({
                      ok: true,
                      endpoint: validation.normalizedWsUrl!,
                      tables: collectedTables,
                    });
                  }
                }
              } catch {
                // ignore malformed probe frame
              }
            },
            onClose: () => {},
            onError: () => {},
          }
        );

        const timer = setTimeout(() => {
          if (!done) {
            done = true;
            probeClient.close();
            resolve(null);
          }
        }, timeoutMs);

        probeClient
          .connect(timeoutMs)
          .then(() => {
            probeClient.sendText(JSON.stringify({ call: 'eboards', id: 1, param: null }));
            setTimeout(() => {
              if (!done) {
                done = true;
                clearTimeout(timer);
                probeClient.close();
                resolve({
                  ok: true,
                  endpoint: validation.normalizedWsUrl!,
                  tables: collectedTables,
                });
              }
            }, 350);
          })
          .catch(() => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              probeClient.close();
              resolve(null);
            }
          });
      });

      if (wsProbeResult) {
        return wsProbeResult;
      }
    }

    return {
      ok: false,
      endpoint: validation.normalizedWsUrl,
      tables: [],
      errorCode: 'BRIDGE_UNREACHABLE',
      error: lastError,
    };
  };

  const connectLiveChess = async (payload?: {
    endpoint?: string;
    tableSerial?: string;
    role?: 'desk-input' | 'broadcast-source';
  }): Promise<EBoardBridgeActionResult> => {
    if (disposed) {
      return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME', error: 'Bridge disposed.' };
    }
    const targetEndpoint = payload?.endpoint ?? activeEndpoint;
    const validation = validateLoopbackEndpoint(targetEndpoint);
    if (!validation.ok) {
      return {
        ok: false,
        errorCode: validation.errorCode ?? 'BRIDGE_UNREACHABLE',
        error: validation.error,
      };
    }

    clearReconnectTimer();
    activeEndpoint = validation.normalizedWsUrl || targetEndpoint;
    activeTableSerial = payload?.tableSerial ?? null;
    activeRole = payload?.role ?? 'desk-input';
    wantConnected = true;
    reconnectAttempts = 0;

    return openLiveChessSocket();
  };

  const disconnectLiveChess = async (): Promise<{ ok: boolean }> => {
    wantConnected = false;
    clearReconnectTimer();
    closeActiveWs();
    emitEvent({ kind: 'connection', state: 'DISCONNECTED' });
    return { ok: true };
  };

  const subscribeLiveChessTable = async (payload: {
    tableSerial: string | null;
  }): Promise<{ ok: boolean; errorCode?: EBoardErrorCode; error?: string }> => {
    activeTableSerial = payload.tableSerial ?? null;
    if (!wsClient || !wsClient.isOpen()) {
      return {
        ok: false,
        errorCode: 'BRIDGE_UNREACHABLE',
        error: 'LiveChess WebSocket is not connected.',
      };
    }
    const sent = subscribeTableInternal(activeTableSerial);
    return sent
      ? { ok: true }
      : { ok: false, errorCode: 'BRIDGE_UNREACHABLE', error: 'Failed to send subscribe.' };
  };

  const sendLiveChessCommand = async (payload: {
    command: string;
    args?: Record<string, unknown>;
  }): Promise<{ ok: boolean; errorCode?: EBoardErrorCode; error?: string }> => {
    if (!wsClient || !wsClient.isOpen()) {
      return {
        ok: false,
        errorCode: 'BRIDGE_UNREACHABLE',
        error: 'LiveChess WebSocket is not connected.',
      };
    }
    const sent = sendWsJson({
      call: payload.command,
      id: ++rpcCounter,
      param: payload.args ?? null,
    });
    return sent
      ? { ok: true }
      : { ok: false, errorCode: 'BRIDGE_UNREACHABLE', error: 'Failed to send command.' };
  };

  const registerWebContentsBluetoothPicker = (webContents: WebContentsLike): (() => void) => {
    const onSelectBluetooth = (
      event: { preventDefault: () => void },
      deviceList: Array<{ deviceId?: string; deviceName?: string }>,
      callback: (deviceId: string) => void
    ) => {
      event.preventDefault();
      const mapped: EBoardDevicePickerDevice[] = (deviceList || []).map((d, idx) => ({
        deviceId: String(d.deviceId ?? `ble-${idx}`),
        displayName: String(d.deviceName || d.deviceId || `BLE Chessboard ${idx + 1}`),
      }));
      enqueuePickerRequest('ble', mapped, callback);
    };

    webContents.on('select-bluetooth-device', onSelectBluetooth);
    return () => {
      webContents.removeListener?.('select-bluetooth-device', onSelectBluetooth);
    };
  };

  const registerEBoardSessionHandlers = (
    targetSession: SessionLike,
    regOptions?: { webContents?: WebContentsLike }
  ): (() => void) => {
    targetSession.setPermissionCheckHandler?.(
      (webContents, _permission, requestingOrigin) => {
        const wcUrl =
          webContents && typeof (webContents as WebContentsLike).getURL === 'function'
            ? (webContents as WebContentsLike).getURL!()
            : '';
        return isAllowedEBoardOrigin(requestingOrigin || wcUrl);
      }
    );

    targetSession.setDevicePermissionHandler?.((details) => {
      return isAllowedEBoardOrigin(details?.origin);
    });

    const onSelectHid = (
      event: { preventDefault: () => void },
      details: {
        deviceList?: Array<{
          deviceId?: string;
          name?: string;
          vendorId?: number;
          productId?: number;
        }>;
      },
      callback: (deviceId: string) => void
    ) => {
      event.preventDefault();
      const list = details?.deviceList || [];
      const mapped: EBoardDevicePickerDevice[] = list.map((d, idx) => ({
        deviceId: String(d.deviceId ?? `hid-${idx}`),
        displayName: String(
          d.name ||
            `HID Chessboard (${d.vendorId ? `0x${d.vendorId.toString(16)}` : 'USB'})`
        ),
        vendorId: typeof d.vendorId === 'number' ? d.vendorId : undefined,
        productId: typeof d.productId === 'number' ? d.productId : undefined,
      }));
      enqueuePickerRequest('webhid', mapped, callback);
    };

    const onSelectSerial = (
      event: { preventDefault: () => void },
      portList: Array<{
        portId?: string;
        displayName?: string;
        portName?: string;
        vendorId?: string | number;
        productId?: string | number;
      }>,
      _webContents: unknown,
      callback: (portId: string) => void
    ) => {
      event.preventDefault();
      const mapped: EBoardDevicePickerDevice[] = (portList || []).map((p, idx) => ({
        deviceId: String(p.portId ?? `serial-${idx}`),
        displayName: String(p.displayName || p.portName || p.portId || `Serial Port ${idx + 1}`),
        vendorId: p.vendorId !== undefined ? Number(p.vendorId) || undefined : undefined,
        productId: p.productId !== undefined ? Number(p.productId) || undefined : undefined,
      }));
      enqueuePickerRequest('webserial', mapped, callback);
    };

    targetSession.on('select-hid-device', onSelectHid);
    targetSession.on('select-serial-port', onSelectSerial);
    const cleanupBt = regOptions?.webContents
      ? registerWebContentsBluetoothPicker(regOptions.webContents)
      : () => {};

    return () => {
      targetSession.removeListener?.('select-hid-device', onSelectHid);
      targetSession.removeListener?.('select-serial-port', onSelectSerial);
      cleanupBt();
    };
  };

  const triggerMockDevicePicker = (mockOpts?: {
    transport?: 'webhid' | 'webserial' | 'ble';
    devices?: EBoardDevicePickerDevice[];
    forceAllowInTest?: boolean;
  }) => {
    if (!mockOpts?.forceAllowInTest && !isE2eHarnessActive()) {
      return {
        ok: false,
        errorCode: 'UNSUPPORTED_IN_RUNTIME' as const,
      };
    }
    const transport = mockOpts?.transport ?? 'webhid';
    const devices: EBoardDevicePickerDevice[] =
      mockOpts?.devices && mockOpts.devices.length > 0
        ? mockOpts.devices
        : [
            {
              deviceId: 'mock-chessnut-air-1',
              displayName: 'Chessnut Air (Mock WebHID)',
              vendorId: 0x2d80,
              productId: 0x8001,
            },
            {
              deviceId: 'mock-chessnut-pro-2',
              displayName: 'Chessnut Pro (Mock WebHID)',
              vendorId: 0x2d80,
              productId: 0x8002,
            },
          ];

    let resolveSelection!: (id: string) => void;
    const selectionPromise = new Promise<string>((resolve) => {
      resolveSelection = resolve;
    });

    const requestId = enqueuePickerRequest(transport, devices, (selectedId) => {
      resolveSelection(selectedId);
    });

    return {
      ok: true,
      requestId,
      selectionPromise,
    };
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    wantConnected = false;
    clearReconnectTimer();
    closeActiveWs();
    for (const req of activeHttpRequests) {
      try {
        req.destroy();
      } catch {
        // ignore
      }
    }
    activeHttpRequests.clear();
    cancelPendingPickers();
  };

  return {
    probeLiveChess,
    connectLiveChess,
    disconnectLiveChess,
    subscribeLiveChessTable,
    sendLiveChessCommand,
    registerEBoardSessionHandlers,
    registerWebContentsBluetoothPicker,
    resolveDevicePicker,
    cancelPendingPickers,
    triggerMockDevicePicker,
    getPendingPickerCount: () => pendingPickers.size,
    dispose,
  };
}
