import { makeSquare, parseSquare, squareFile, squareRank } from 'chessops';
import type {
  EBoardAdapter,
  EBoardAdapterEvent,
  EBoardCapabilities,
  EBoardConnectOptions,
  EBoardConnectionState,
  EBoardError,
  EBoardErrorCode,
  EBoardLedCommand,
  EBoardSnapshot,
  EBoardSquareMap,
  EBoardSquareOccupation,
} from '../types';

export const CHESSNUT_VENDOR_ID = 0x2d80;
export const CHESSNUT_USAGE_PAGE = 0xff00;
export const CHESSNUT_REPORT_BOARD = 0x01;
export const CHESSNUT_REPORT_LED = 0x0a;
export const CHESSNUT_REPORT_BEEP = 0x0b;
export const CHESSNUT_REPORT_INIT = 0x21;
export const CHESSNUT_REPORT_BATTERY_REQ = 0x29;
export const CHESSNUT_REPORT_BATTERY_RESP = 0x2a;

const MIN_LED_INTERVAL_MS = 500; // <= 2.0 Hz

/** Clean-room MIT EasyLinkSDK nibble piece code mapping (0..12). */
const NIBBLE_TO_PIECE: Record<number, EBoardSquareOccupation | undefined> = {
  0x0: undefined,
  0x1: 'q',
  0x2: 'k',
  0x3: 'b',
  0x4: 'p',
  0x5: 'n',
  0x6: 'R',
  0x7: 'P',
  0x8: 'r',
  0x9: 'B',
  0xa: 'N',
  0xb: 'Q',
  0xc: 'K',
};

export interface HidProviderLike {
  requestDevice(options: {
    filters: Array<{ vendorId: number; usagePage?: number }>;
  }): Promise<HIDDevice[]>;
  getDevices?(): Promise<HIDDevice[]>;
  addEventListener?: (
    type: string,
    listener: EventListenerOrEventListenerObject | null
  ) => void;
  removeEventListener?: (
    type: string,
    listener: EventListenerOrEventListenerObject | null
  ) => void;
}

export function decodeChessnutBoardPacket(payload: Uint8Array): EBoardSquareMap | null {
  if (payload.length < 32) return null;

  let offset = 0;
  if (payload.length >= 34 && payload[0] === CHESSNUT_REPORT_BOARD && payload[1] === 0x24) {
    offset = 2;
  } else if (payload.length >= 33 && payload[0] === 0x24) {
    offset = 1;
  } else if (payload.length >= 33 && payload[0] === CHESSNUT_REPORT_BOARD) {
    offset = 1;
  }

  if (payload.length - offset < 32) return null;

  const map: EBoardSquareMap = {};
  for (let i = 0; i < 32; i++) {
    const byte = payload[offset + i];
    const low = byte & 0x0f;
    const high = (byte >> 4) & 0x0f;
    if (low > 0x0c || high > 0x0c) return null;

    const row = 7 - Math.floor(i / 4); // rank 8 (7) down to rank 1 (0)
    const pairIdx = i % 4;
    const fileLow = 7 - pairIdx * 2; // h, f, d, b
    const fileHigh = fileLow - 1; // g, e, c, a

    const pieceLow = NIBBLE_TO_PIECE[low];
    if (pieceLow) {
      map[makeSquare(row * 8 + fileLow)] = pieceLow;
    }
    const pieceHigh = NIBBLE_TO_PIECE[high];
    if (pieceHigh) {
      map[makeSquare(row * 8 + fileHigh)] = pieceHigh;
    }
  }

  return map;
}

export function encodeChessnutLedPacket(
  squares: string[],
  _calmLeds?: boolean
): Uint8Array {
  const bytes = new Uint8Array(8);
  for (const sqName of squares) {
    const sq = parseSquare(sqName.trim().toLowerCase());
    if (sq === undefined) continue;
    const file = squareFile(sq); // 0..7 (a..h)
    const rank = squareRank(sq); // 0..7 (1..8)
    const rowIdx = 7 - rank; // rank 8 -> byte 0, rank 1 -> byte 7
    const bitMask = 1 << (7 - file); // a -> bit 7 (0x80), h -> bit 0 (0x01)
    bytes[rowIdx] |= bitMask;
  }
  return bytes;
}

function squareMapToFen(map: EBoardSquareMap): string {
  const ranks: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let empty = 0;
    let rowStr = '';
    for (let file = 0; file < 8; file++) {
      const sq = makeSquare(rank * 8 + file);
      const occ = map[sq];
      if (!occ || occ === '?') {
        empty += 1;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += occ;
      }
    }
    if (empty > 0) rowStr += String(empty);
    ranks.push(rowStr);
  }
  return `${ranks.join('/')} w KQkq - 0 1`;
}

export function mapHidExceptionToEBoardError(err: unknown): EBoardError {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name: unknown }).name)
      : '';
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'WebHID error.';
  const lowerMsg = message.toLowerCase();

  if (name === 'AbortError') {
    return {
      code: 'USER_CANCELLED',
      severity: 'info',
      message: 'Device selection canceled.',
      recoverable: true,
      detail: message,
    };
  }
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return {
      code: 'PERMISSION_DENIED',
      severity: 'error',
      message: 'WebHID permission denied.',
      recoverable: true,
      detail: message,
    };
  }
  if (name === 'NotFoundError') {
    return {
      code: 'DEVICE_NOT_FOUND',
      severity: 'warning',
      message: 'No Chessnut HID board found.',
      recoverable: true,
      detail: message,
    };
  }
  if (name === 'NotSupportedError') {
    return {
      code: 'UNSUPPORTED_IN_RUNTIME',
      severity: 'error',
      message: 'WebHID is not supported in this runtime.',
      recoverable: false,
      detail: message,
    };
  }
  if (
    lowerMsg.includes('busy') ||
    lowerMsg.includes('in use') ||
    lowerMsg.includes('claimed') ||
    lowerMsg.includes('access denied')
  ) {
    return {
      code: 'PORT_BUSY',
      severity: 'warning',
      message: 'Chessnut HID interface is currently busy.',
      recoverable: true,
      detail: message,
    };
  }
  if (name === 'InvalidStateError' || name === 'NetworkError') {
    return {
      code: 'DEVICE_DISCONNECTED',
      severity: 'warning',
      message: 'Chessnut HID device disconnected.',
      recoverable: true,
      detail: message,
    };
  }

  return {
    code: 'PROTOCOL_PARSE_ERROR',
    severity: 'error',
    message,
    recoverable: true,
  };
}

export class ChessnutHidAdapter implements EBoardAdapter {
  readonly capabilities: EBoardCapabilities = {
    id: 'chessnut-hid',
    displayName: 'Chessnut (USB WebHID)',
    tier: 'experimental',
    transport: 'webhid',
    supportsPieceIds: true,
    supportsLeds: true,
    supportsClock: false,
    supportsMultiTable: false,
    supportsTakeback: true,
    supportsSetupMode: true,
    supportsBeep: true,
    supportsBattery: true,
    defaultSettleWindowMs: 250,
  };

  private readonly hidProvider: HidProviderLike | null;
  private device: HIDDevice | null = null;
  private connectionState: EBoardConnectionState = 'DISCONNECTED';
  private lastSnapshot: EBoardSnapshot | null = null;
  private batteryPercent: number | null = null;
  private calmLeds = false;
  private listeners = new Set<(event: EBoardAdapterEvent) => void>();

  private lastLedSentMs = 0;
  private ledThrottleTimer: ReturnType<typeof setTimeout> | null = null;
  private queuedLedCommand: EBoardLedCommand | null = null;

  private readonly onInputReport = (ev: HIDInputReportEvent): void => {
    this.handleInputReport(ev);
  };

  private readonly onHidDisconnect = (ev: Event): void => {
    const dev = (ev as HIDConnectionEvent).device;
    if (this.device && (!dev || dev === this.device)) {
      this.handleUnexpectedDisconnect();
    }
  };

  constructor(hidProvider?: HidProviderLike | null) {
    if (hidProvider !== undefined) {
      this.hidProvider = hidProvider;
    } else if (typeof navigator !== 'undefined' && navigator.hid) {
      this.hidProvider = navigator.hid;
    } else {
      this.hidProvider = null;
    }
  }

  getConnectionState(): EBoardConnectionState {
    return this.connectionState;
  }

  getLastSnapshot(): EBoardSnapshot | null {
    return this.lastSnapshot;
  }

  async connect(options?: EBoardConnectOptions): Promise<void> {
    this.calmLeds = Boolean(options?.calmLeds);
    if (!this.hidProvider) {
      const err: EBoardError = {
        code: 'UNSUPPORTED_IN_RUNTIME',
        severity: 'error',
        message: 'WebHID is unavailable in this environment.',
        recoverable: false,
      };
      this.connectionState = 'ERROR';
      this.emit({ type: 'error', error: err });
      this.emit({ type: 'connection', state: 'ERROR', error: err });
      return;
    }

    this.connectionState = 'CONNECTING';
    this.emit({ type: 'connection', state: 'CONNECTING' });

    try {
      const devices = await this.hidProvider.requestDevice({
        filters: [{ vendorId: CHESSNUT_VENDOR_ID, usagePage: CHESSNUT_USAGE_PAGE }],
      });

      if (!devices || devices.length === 0) {
        const err: EBoardError = {
          code: 'USER_CANCELLED',
          severity: 'info',
          message: 'No device selected.',
          recoverable: true,
        };
        this.connectionState = 'DISCONNECTED';
        this.emit({ type: 'error', error: err });
        this.emit({ type: 'connection', state: 'DISCONNECTED', error: err });
        return;
      }

      const dev = devices[0];
      if (!dev.opened) {
        await dev.open();
      }
      this.device = dev;
      dev.addEventListener('inputreport', this.onInputReport);
      this.hidProvider.addEventListener?.('disconnect', this.onHidDisconnect);

      // Switch board into real-time piece-recognition mode (report 0x21)
      await dev.sendReport(CHESSNUT_REPORT_INIT, new Uint8Array([0x01, 0x00]));

      this.connectionState = 'CONNECTED';
      this.emit({ type: 'connection', state: 'CONNECTED' });
    } catch (err) {
      const mapped = mapHidExceptionToEBoardError(err);
      this.connectionState = mapped.code === 'USER_CANCELLED' ? 'DISCONNECTED' : 'ERROR';
      this.emit({ type: 'error', error: mapped });
      this.emit({ type: 'connection', state: this.connectionState, error: mapped });
    }
  }

  async disconnect(): Promise<void> {
    if (this.ledThrottleTimer) {
      clearTimeout(this.ledThrottleTimer);
      this.ledThrottleTimer = null;
    }
    this.queuedLedCommand = null;

    if (this.device) {
      this.device.removeEventListener('inputreport', this.onInputReport);
      try {
        if (this.device.opened) {
          await this.device.close();
        }
      } catch {
        // ignore close errors during teardown
      }
      this.device = null;
    }
    this.hidProvider?.removeEventListener?.('disconnect', this.onHidDisconnect);
    this.connectionState = 'DISCONNECTED';
    this.emit({ type: 'connection', state: 'DISCONNECTED' });
  }

  async sendLeds(command: EBoardLedCommand): Promise<boolean> {
    if (this.connectionState !== 'CONNECTED' || !this.device) return false;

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
      return this.flushLedReport(normalized, now);
    }

    this.queuedLedCommand = normalized;
    if (!this.ledThrottleTimer) {
      const waitMs = Math.max(1, MIN_LED_INTERVAL_MS - elapsed);
      this.ledThrottleTimer = setTimeout(() => {
        this.ledThrottleTimer = null;
        if (this.queuedLedCommand && this.connectionState === 'CONNECTED' && this.device) {
          const pending = this.queuedLedCommand;
          this.queuedLedCommand = null;
          void this.flushLedReport(pending, Date.now());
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
    if (this.connectionState !== 'CONNECTED' || !this.device) return;
    await this.device.sendReport(CHESSNUT_REPORT_LED, new Uint8Array(8));
    this.emit({
      type: 'led-applied',
      command: { intent: 'sync', squares: [], pattern: 'solid', reason: 'clear' },
    });
  }

  async beep(cue: 'move' | 'error' | 'sync' | 'promote'): Promise<boolean> {
    if (this.connectionState !== 'CONNECTED' || !this.device) return false;
    const freqHz = cue === 'error' ? 440 : cue === 'promote' ? 1046 : cue === 'sync' ? 660 : 880;
    const durationMs = cue === 'error' ? 180 : 80;
    const packet = new Uint8Array([
      (freqHz >> 8) & 0xff,
      freqHz & 0xff,
      (durationMs >> 8) & 0xff,
      durationMs & 0xff,
    ]);
    try {
      await this.device.sendReport(CHESSNUT_REPORT_BEEP, packet);
      return true;
    } catch (err) {
      this.emit({ type: 'error', error: mapHidExceptionToEBoardError(err) });
      return false;
    }
  }

  async getBatteryLevel(): Promise<number | null> {
    if (this.connectionState !== 'CONNECTED' || !this.device) return this.batteryPercent;
    try {
      await this.device.sendReport(CHESSNUT_REPORT_BATTERY_REQ, new Uint8Array([0x00]));
    } catch {
      // return cached batteryPercent if device didn't accept poll
    }
    return this.batteryPercent;
  }

  subscribe(listener: (event: EBoardAdapterEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async flushLedReport(command: EBoardLedCommand, nowMs: number): Promise<boolean> {
    if (!this.device) return false;
    this.lastLedSentMs = nowMs;
    const payload = encodeChessnutLedPacket(command.squares, this.calmLeds);
    try {
      await this.device.sendReport(CHESSNUT_REPORT_LED, payload as BufferSource);
      this.emit({ type: 'led-applied', command });
      return true;
    } catch (err) {
      this.emit({ type: 'error', error: mapHidExceptionToEBoardError(err) });
      return false;
    }
  }

  private handleInputReport(ev: HIDInputReportEvent): void {
    const bytes = new Uint8Array(
      ev.data.buffer,
      ev.data.byteOffset,
      ev.data.byteLength
    );

    if (ev.reportId === CHESSNUT_REPORT_BOARD) {
      const map = decodeChessnutBoardPacket(bytes);
      if (!map) {
        this.emit({
          type: 'error',
          error: {
            code: 'PROTOCOL_PARSE_ERROR',
            severity: 'warning',
            message: 'Malformed Chessnut board packet.',
            recoverable: true,
          },
        });
        return;
      }
      const snapshot: EBoardSnapshot = {
        fen: squareMapToFen(map),
        timestampMs: Date.now(),
        sourceId: 'chessnut-hid',
        recognitionKind: 'PR',
        rawBoardMap: map,
        batteryPercent: this.batteryPercent,
      };
      this.lastSnapshot = snapshot;
      this.emit({ type: 'snapshot', snapshot });
      return;
    }

    if (ev.reportId === CHESSNUT_REPORT_BATTERY_RESP && bytes.length >= 1) {
      const rawPct = bytes.length >= 2 && bytes[0] <= 1 ? bytes[1] : bytes[0];
      const clamped = Math.max(0, Math.min(100, rawPct));
      this.batteryPercent = clamped;
      this.emit({ type: 'battery', percent: clamped });
    }
  }

  private handleUnexpectedDisconnect(): void {
    if (this.device) {
      this.device.removeEventListener('inputreport', this.onInputReport);
      this.device = null;
    }
    this.hidProvider?.removeEventListener?.('disconnect', this.onHidDisconnect);
    const err: EBoardError = {
      code: 'DEVICE_DISCONNECTED',
      severity: 'warning',
      message: 'Chessnut HID board disconnected.',
      recoverable: true,
    };
    this.connectionState = 'DISCONNECTED';
    this.emit({ type: 'error', error: err });
    this.emit({ type: 'connection', state: 'DISCONNECTED', error: err });
  }

  private emit(event: EBoardAdapterEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}
