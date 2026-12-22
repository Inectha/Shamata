import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_FEN } from '../../chessRules';
import {
  CHESSNUT_REPORT_BATTERY_REQ,
  CHESSNUT_REPORT_BATTERY_RESP,
  CHESSNUT_REPORT_BEEP,
  CHESSNUT_REPORT_BOARD,
  CHESSNUT_REPORT_INIT,
  CHESSNUT_REPORT_LED,
  ChessnutHidAdapter,
  decodeChessnutBoardPacket,
  encodeChessnutLedPacket,
  mapHidExceptionToEBoardError,
  type HidProviderLike,
} from '../adapters/chessnutHidAdapter';
import { fenToSquareMap } from '../stateMachine';
import type { EBoardAdapterEvent, EBoardSquareOccupation } from '../types';

const PIECE_TO_NIBBLE: Record<EBoardSquareOccupation, number> = {
  q: 0x1,
  k: 0x2,
  b: 0x3,
  p: 0x4,
  n: 0x5,
  R: 0x6,
  P: 0x7,
  r: 0x8,
  B: 0x9,
  N: 0xa,
  Q: 0xb,
  K: 0xc,
  '?': 0x0,
};

function encodeMockChessnutPacket(fen: string, withHeader = true): Uint8Array {
  const map = fenToSquareMap(fen, 'PR');
  const files = 'abcdefgh';
  const payload = new Uint8Array(withHeader ? 34 : 32);
  let offset = 0;
  if (withHeader) {
    payload[0] = CHESSNUT_REPORT_BOARD;
    payload[1] = 0x24;
    offset = 2;
  }
  for (let i = 0; i < 32; i++) {
    const rank = 8 - Math.floor(i / 4);
    const pairIdx = i % 4;
    const fileLow = 7 - pairIdx * 2;
    const fileHigh = fileLow - 1;
    const sqLow = `${files[fileLow]}${rank}`;
    const sqHigh = `${files[fileHigh]}${rank}`;
    const low = map[sqLow] ? PIECE_TO_NIBBLE[map[sqLow]] : 0;
    const high = map[sqHigh] ? PIECE_TO_NIBBLE[map[sqHigh]] : 0;
    payload[offset + i] = ((high & 0x0f) << 4) | (low & 0x0f);
  }
  return payload;
}

function createMockHidDevice() {
  const listeners = new Map<string, Set<(ev: any) => void>>();
  let opened = false;
  const device: HIDDevice = {
    get opened() {
      return opened;
    },
    vendorId: 0x2d80,
    productId: 0x8001,
    productName: 'Chessnut Air',
    collections: [],
    open: vi.fn(async () => {
      opened = true;
    }),
    close: vi.fn(async () => {
      opened = false;
    }),
    sendReport: vi.fn(async () => {}),
    sendFeatureReport: vi.fn(async () => {}),
    receiveFeatureReport: vi.fn(async () => new DataView(new ArrayBuffer(0))),
    addEventListener: vi.fn((type: string, cb: any) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    }),
    removeEventListener: vi.fn((type: string, cb: any) => {
      listeners.get(type)?.delete(cb);
    }),
    dispatchEvent: vi.fn(() => true),
  };

  return {
    device,
    emitInputReport(reportId: number, bytes: Uint8Array) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const ev = { device, reportId, data: view } as HIDInputReportEvent;
      for (const cb of listeners.get('inputreport') ?? []) {
        cb(ev);
      }
    },
  };
}

describe('ChessnutHidAdapter & Clean-Room Codec', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('decodes 32-byte and prefixed 0x01 nibble packets and encodes 8x8 LED bitmasks', () => {
    const pkt34 = encodeMockChessnutPacket(INITIAL_FEN, true);
    const decoded34 = decodeChessnutBoardPacket(pkt34);
    expect(decoded34).toEqual(fenToSquareMap(INITIAL_FEN, 'PR'));

    const pkt32 = encodeMockChessnutPacket(INITIAL_FEN, false);
    expect(decodeChessnutBoardPacket(pkt32)).toEqual(fenToSquareMap(INITIAL_FEN, 'PR'));

    // Reject short or out-of-range nibble (> 0x0c)
    expect(decodeChessnutBoardPacket(new Uint8Array(10))).toBeNull();
    const bad = new Uint8Array(32);
    bad[0] = 0x0f;
    expect(decodeChessnutBoardPacket(bad)).toBeNull();

    // LED encoding: rank 8 -> byte 0, rank 1 -> byte 7; file a -> 0x80, file h -> 0x01
    const leds = encodeChessnutLedPacket(['a8', 'h1', 'e2', 'e4'], true);
    expect(leds[0]).toBe(0x80);
    expect(leds[7]).toBe(0x01);
    expect(leds[6]).toBe(0x08); // e2
    expect(leds[4]).toBe(0x08); // e4
  });

  it('maps DOMException and WebHID errors to canonical EBoardErrorCode values', () => {
    const makeDomErr = (name: string, message: string) => {
      const e = new Error(message);
      e.name = name;
      return e;
    };
    expect(mapHidExceptionToEBoardError(makeDomErr('AbortError', 'aborted'))).toMatchObject({
      code: 'USER_CANCELLED',
      severity: 'info',
    });
    expect(mapHidExceptionToEBoardError(makeDomErr('NotAllowedError', 'denied'))).toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    expect(mapHidExceptionToEBoardError(makeDomErr('SecurityError', 'sec'))).toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    expect(mapHidExceptionToEBoardError(makeDomErr('NotFoundError', 'none'))).toMatchObject({
      code: 'DEVICE_NOT_FOUND',
    });
    expect(mapHidExceptionToEBoardError(makeDomErr('NotSupportedError', 'unsupported'))).toMatchObject({
      code: 'UNSUPPORTED_IN_RUNTIME',
    });
    expect(mapHidExceptionToEBoardError(makeDomErr('NetworkError', 'device in use'))).toMatchObject({
      code: 'PORT_BUSY',
    });
    expect(mapHidExceptionToEBoardError(makeDomErr('InvalidStateError', 'closed'))).toMatchObject({
      code: 'DEVICE_DISCONNECTED',
    });
  });

  it('manages mock HIDDevice lifecycle, PR snapshots, calmLeds, beep, battery, and disconnect', async () => {
    // Missing provider -> UNSUPPORTED_IN_RUNTIME
    const noHid = new ChessnutHidAdapter(null);
    await noHid.connect();
    expect(noHid.getConnectionState()).toBe('ERROR');

    const mockDev = createMockHidDevice();
    const providerListeners = new Map<string, Set<(ev: any) => void>>();
    const provider: HidProviderLike = {
      requestDevice: vi.fn(async () => [mockDev.device]),
      addEventListener: vi.fn((type, cb: any) => {
        if (!providerListeners.has(type)) providerListeners.set(type, new Set());
        providerListeners.get(type)!.add(cb);
      }),
      removeEventListener: vi.fn((type, cb: any) => {
        providerListeners.get(type)?.delete(cb);
      }),
    };

    const adapter = new ChessnutHidAdapter(provider);
    expect(adapter.capabilities.tier).toBe('experimental');
    expect(adapter.capabilities.transport).toBe('webhid');

    const events: EBoardAdapterEvent[] = [];
    adapter.subscribe((e) => events.push(e));

    await adapter.connect({ calmLeds: true });
    expect(adapter.getConnectionState()).toBe('CONNECTED');
    expect(mockDev.device.sendReport).toHaveBeenCalledWith(
      CHESSNUT_REPORT_INIT,
      new Uint8Array([0x01, 0x00])
    );

    // Board snapshot input report
    mockDev.emitInputReport(CHESSNUT_REPORT_BOARD, encodeMockChessnutPacket(INITIAL_FEN, true));
    expect(adapter.getLastSnapshot()?.rawBoardMap.e1).toBe('K');
    expect(events.some((e) => e.type === 'snapshot')).toBe(true);

    // Malformed packet emits PROTOCOL_PARSE_ERROR
    mockDev.emitInputReport(CHESSNUT_REPORT_BOARD, new Uint8Array(4));
    expect(
      events.some((e) => e.type === 'error' && e.error.code === 'PROTOCOL_PARSE_ERROR')
    ).toBe(true);

    // Battery report + getBatteryLevel
    mockDev.emitInputReport(CHESSNUT_REPORT_BATTERY_RESP, new Uint8Array([0x01, 82]));
    expect(await adapter.getBatteryLevel()).toBe(82);
    expect(mockDev.device.sendReport).toHaveBeenCalledWith(
      CHESSNUT_REPORT_BATTERY_REQ,
      new Uint8Array([0x00])
    );

    // Beep
    expect(await adapter.beep('promote')).toBe(true);
    expect(mockDev.device.sendReport).toHaveBeenCalledWith(
      CHESSNUT_REPORT_BEEP,
      expect.any(Uint8Array)
    );

    // LEDs with calmLeds & throttle
    vi.mocked(mockDev.device.sendReport).mockClear();
    await adapter.sendLeds({ intent: 'move', squares: ['e2', 'e4'], pattern: 'pulse', rateHz: 8 });
    await adapter.sendLeds({ intent: 'move', squares: ['d2', 'd4'], pattern: 'pulse', rateHz: 8 });
    expect(mockDev.device.sendReport).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(mockDev.device.sendReport).toHaveBeenCalledTimes(2);
    const ledApplied = events.filter((e) => e.type === 'led-applied');
    expect(ledApplied[0]).toMatchObject({
      type: 'led-applied',
      command: { pattern: 'solid', rateHz: undefined },
    });

    await adapter.clearLeds();
    expect(mockDev.device.sendReport).toHaveBeenCalledWith(
      CHESSNUT_REPORT_LED,
      new Uint8Array(8)
    );

    // Unexpected HID disconnect event
    for (const cb of providerListeners.get('disconnect') ?? []) {
      cb({ device: mockDev.device });
    }
    expect(adapter.getConnectionState()).toBe('DISCONNECTED');
    expect(
      events.some((e) => e.type === 'error' && e.error.code === 'DEVICE_DISCONNECTED')
    ).toBe(true);
  });
});
