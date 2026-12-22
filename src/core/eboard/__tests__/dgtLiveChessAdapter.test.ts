import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EBoardBridgeEvent } from '../../../types/chess';
import { INITIAL_FEN } from '../../chessRules';
import {
  DgtLiveChessAdapter,
  parseLiveChessMessage,
  validateDgtLoopbackEndpoint,
  type DgtLiveChessBridgeTransport,
} from '../adapters/dgtLiveChessAdapter';
import { fenToSquareMap } from '../stateMachine';
import type { EBoardAdapterEvent, EBoardLiveChessTableInfo } from '../types';

function createMockTransport() {
  let bridgeListener: ((ev: EBoardBridgeEvent) => void) | null = null;
  const connectResults: Array<{ ok: boolean; errorCode?: 'BRIDGE_UNREACHABLE'; error?: string }> = [];

  const transport: DgtLiveChessBridgeTransport = {
    probe: vi.fn(async (endpoint = 'ws://127.0.0.1:1982/api/v1.0') => ({
      ok: true,
      endpoint,
      tables: [],
    })),
    connect: vi.fn(async () => connectResults.shift() ?? { ok: true }),
    disconnect: vi.fn(async () => {}),
    subscribeTable: vi.fn(async () => ({ ok: true })),
    sendCommand: vi.fn(async () => ({ ok: true })),
    onBridgeEvent: vi.fn((cb) => {
      bridgeListener = cb;
      return () => {
        if (bridgeListener === cb) bridgeListener = null;
      };
    }),
  };

  return {
    transport,
    emitBridge(ev: EBoardBridgeEvent) {
      bridgeListener?.(ev);
    },
    queueConnectResult(res: { ok: boolean; errorCode?: 'BRIDGE_UNREACHABLE'; error?: string }) {
      connectResults.push(res);
    },
  };
}

describe('DgtLiveChessAdapter & LiveChess Codec', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces loopback SSRF allowlist in validateDgtLoopbackEndpoint', () => {
    expect(validateDgtLoopbackEndpoint('ws://127.0.0.1:1982/api/v1.0').ok).toBe(true);
    expect(validateDgtLoopbackEndpoint('ws://localhost:1982').ok).toBe(true);
    expect(validateDgtLoopbackEndpoint('http://[::1]:1982/eboards').ok).toBe(true);

    expect(validateDgtLoopbackEndpoint('').ok).toBe(false);
    expect(validateDgtLoopbackEndpoint('not-a-url').ok).toBe(false);
    expect(validateDgtLoopbackEndpoint('wss://localhost:1982')).toEqual({
      ok: false,
      errorCode: 'UNSUPPORTED_IN_RUNTIME',
    });
    expect(validateDgtLoopbackEndpoint('file:///etc/passwd').ok).toBe(false);
    expect(validateDgtLoopbackEndpoint('ws://192.168.1.50:1982').ok).toBe(false);
    expect(validateDgtLoopbackEndpoint('ws://example.com:1982').ok).toBe(false);
    expect(validateDgtLoopbackEndpoint('ws://user:pass@localhost:1982').ok).toBe(false);
  });

  it('parses LiveChess JSON-RPC table lists, board placement strings, and clocks', () => {
    expect(parseLiveChessMessage('invalid-json')).toBeNull();
    expect(parseLiveChessMessage('{}')).toBeNull();

    const tablesMsg = JSON.stringify({
      response: 'call',
      id: 1,
      param: [
        {
          serialnr: 'DGT-100',
          name: 'Top Board',
          board: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR',
          clock: { white: 295, black: 300, turn: 'black', run: true },
        },
      ],
    });
    const parsedTables = parseLiveChessMessage(tablesMsg);
    expect(parsedTables?.tables).toHaveLength(1);
    expect(parsedTables?.tables?.[0]).toMatchObject({
      serialnr: 'DGT-100',
      whiteClockMs: 295_000,
      blackClockMs: 300_000,
      activeSide: 'b',
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1',
    });
    expect(parsedTables?.snapshot?.rawBoardMap.e4).toBe('P');

    const feedMsg = JSON.stringify({
      response: 'feed',
      param: {
        serialnr: 'DGT-200',
        board: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR',
        whiteMs: 120_000,
        blackMs: 118_500,
        activeSide: 'w',
        flag: 'b',
      },
    });
    const parsedFeed = parseLiveChessMessage(feedMsg);
    expect(parsedFeed?.tableSerial).toBe('DGT-200');
    expect(parsedFeed?.clocks).toMatchObject({
      whiteMs: 120_000,
      blackMs: 118_500,
      activeSide: 'w',
      flagFallen: 'b',
      source: 'livechess',
    });
  });

  it('debounces Desk Input snapshots by settleWindowMs and cleans 1-frame Broadcast glitches via Shadow-Sync G', async () => {
    const mock = createMockTransport();
    const adapter = new DgtLiveChessAdapter(mock.transport);
    expect(adapter.capabilities.tier).toBe('experimental');
    expect(adapter.capabilities.supportsMultiTable).toBe(true);

    const events: EBoardAdapterEvent[] = [];
    adapter.subscribe((e) => events.push(e));

    // Desk input mode (250ms settle)
    await adapter.connect({ role: 'desk-input', settleWindowMs: 250 });
    mock.emitBridge({
      kind: 'snapshot',
      snapshot: {
        fen: INITIAL_FEN,
        timestampMs: 100,
        sourceId: 'dgt-livechess',
        recognitionKind: 'PR',
        rawBoardMap: fenToSquareMap(INITIAL_FEN, 'PR'),
      },
    });
    expect(events.filter((e) => e.type === 'snapshot')).toHaveLength(0);
    vi.advanceTimersByTime(250);
    expect(events.filter((e) => e.type === 'snapshot')).toHaveLength(1);
    await adapter.disconnect();

    // Broadcast source mode: Shadow-Sync G + 1-frame empty/phantom glitch filter
    events.length = 0;
    await adapter.connect({ role: 'broadcast-source', tableSerial: 'TBL-2' });
    const tables: EBoardLiveChessTableInfo[] = [
      { serialnr: 'TBL-1', fen: INITIAL_FEN },
      {
        serialnr: 'TBL-2',
        fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1',
      },
    ];
    mock.emitBridge({ kind: 'tables', tables });
    expect(events.filter((e) => e.type === 'snapshot')).toHaveLength(1);
    expect(adapter.getLastSnapshot()?.tableSerial).toBe('TBL-2');

    // Emit 1-frame empty glitch on TBL-2 -> suppressed
    mock.emitBridge({
      kind: 'snapshot',
      snapshot: {
        fen: '8/8/8/8/8/8/8/8 w - - 0 1',
        timestampMs: 200,
        sourceId: 'dgt-livechess',
        recognitionKind: 'PR',
        rawBoardMap: {},
        tableSerial: 'TBL-2',
      },
    });
    expect(events.filter((e) => e.type === 'snapshot')).toHaveLength(1);

    // Selecting TBL-1 updates subscription and emits cached snapshot immediately
    await adapter.selectTable('TBL-1');
    expect(mock.transport.subscribeTable).toHaveBeenCalledWith('TBL-1');
    expect(adapter.getLastSnapshot()?.tableSerial).toBe('TBL-1');

    // Clock event forwards with tableSerial
    mock.emitBridge({
      kind: 'clock',
      clocks: { whiteMs: 10000, blackMs: 9000, activeSide: 'w', source: 'livechess' },
    });
    expect(events.some((e) => e.type === 'clock' && e.tableSerial === 'TBL-1')).toBe(true);
  });

  it('clamps LED rate <= 2.0 Hz, forces calmLeds, throttles bursts, and handles reconnect backoff', async () => {
    const mock = createMockTransport();
    const adapter = new DgtLiveChessAdapter(mock.transport);
    const events: EBoardAdapterEvent[] = [];
    adapter.subscribe((e) => events.push(e));

    // Non-loopback endpoint rejected before transport.connect
    await adapter.connect({ endpoint: 'ws://evil.example.com:1982' });
    expect(adapter.getConnectionState()).toBe('ERROR');
    expect(mock.transport.connect).not.toHaveBeenCalled();

    // Valid connect with calmLeds=false: rate clamped to 2.0 Hz and throttled at >=500ms
    await adapter.connect({ endpoint: 'ws://127.0.0.1:1982/api/v1.0', calmLeds: false });
    await adapter.sendLeds({ intent: 'move', squares: ['e2', 'e4'], pattern: 'pulse', rateHz: 9 });
    await adapter.sendLeds({ intent: 'move', squares: ['e7', 'e5'], pattern: 'pulse', rateHz: 5 });
    expect(mock.transport.sendCommand).toHaveBeenCalledTimes(1);
    expect(mock.transport.sendCommand).toHaveBeenNthCalledWith(
      1,
      'setleds',
      expect.objectContaining({ pattern: 'pulse', rateHz: 2.0, squares: ['e2', 'e4'] })
    );

    vi.advanceTimersByTime(500);
    expect(mock.transport.sendCommand).toHaveBeenCalledTimes(2);
    expect(mock.transport.sendCommand).toHaveBeenNthCalledWith(
      2,
      'setleds',
      expect.objectContaining({ rateHz: 2.0, squares: ['e7', 'e5'] })
    );

    // calmLeds=true forces solid and clears rateHz
    await adapter.disconnect();
    vi.advanceTimersByTime(500);
    vi.mocked(mock.transport.sendCommand).mockClear();
    await adapter.connect({ calmLeds: true });
    await adapter.sendLeds({ intent: 'hint', squares: ['g1', 'f3'], pattern: 'pulse', rateHz: 1.5 });
    expect(mock.transport.sendCommand).toHaveBeenCalledWith(
      'setleds',
      expect.objectContaining({ pattern: 'solid', rateHz: undefined })
    );

    // Reconnect backoff: 1000ms -> 2000ms
    mock.queueConnectResult({ ok: false, errorCode: 'BRIDGE_UNREACHABLE' });
    mock.queueConnectResult({ ok: true });
    mock.emitBridge({ kind: 'connection', state: 'DISCONNECTED' });
    expect(adapter.getConnectionState()).toBe('RECONNECTING');

    await vi.advanceTimersByTimeAsync(999);
    expect(mock.transport.connect).toHaveBeenCalledTimes(2); // initial 2 connects only
    await vi.advanceTimersByTimeAsync(1); // 1000ms triggers 1st retry (fails)
    expect(mock.transport.connect).toHaveBeenCalledTimes(3);
    expect(adapter.getConnectionState()).toBe('RECONNECTING');

    await vi.advanceTimersByTimeAsync(2000); // 2000ms triggers 2nd retry (succeeds)
    expect(mock.transport.connect).toHaveBeenCalledTimes(4);
    expect(adapter.getConnectionState()).toBe('CONNECTED');
  });
});
