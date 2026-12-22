import { afterEach, describe, expect, it, vi } from 'vitest';

const netHttpSpies = vi.hoisted(() => ({
  createConnection: null as ReturnType<typeof vi.fn> | null,
  httpGet: null as ReturnType<typeof vi.fn> | null,
}));

vi.mock('node:net', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:net')>();
  const createConnection = vi.fn((...args: Parameters<typeof actual.createConnection>) =>
    actual.createConnection(...args)
  );
  netHttpSpies.createConnection = createConnection;
  return {
    ...actual,
    createConnection,
    default: { ...actual, createConnection },
  };
});

vi.mock('node:http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:http')>();
  const get = vi.fn((...args: Parameters<typeof actual.get>) => actual.get(...args));
  netHttpSpies.httpGet = get;
  return {
    ...actual,
    get,
    default: { ...actual, get },
  };
});

import {
  createEBoardBridge,
  isAllowedEBoardOrigin,
  validateLoopbackEndpoint,
  type EBoardBridgeEvent,
  type EBoardDevicePickerRequest,
  type SessionLike,
  type WebContentsLike,
} from '../../../../electron/eboardBridge';
import * as e2eHarness from '../../../../electron/e2eHarness';
import { startMockLiveChessServer } from '../../../../tests/e2e/fixtures/mockLiveChessServer';
import { playMoveOnFen, INITIAL_FEN } from '../../chessRules';

describe('Electron E-Board Bridge (electron/eboardBridge.ts)', () => {
  const serversToClose: Array<() => Promise<void>> = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (serversToClose.length > 0) {
      const close = serversToClose.pop()!;
      await close();
    }
  });

  it('enforces strict loopback SSRF allowlist without opening outbound sockets', async () => {
    expect(validateLoopbackEndpoint('ws://localhost:1982').ok).toBe(true);
    expect(validateLoopbackEndpoint('ws://127.0.0.1:1982/api/v1.0').ok).toBe(true);
    expect(validateLoopbackEndpoint('ws://[::1]:1982/api/v1.0').ok).toBe(true);
    expect(validateLoopbackEndpoint('http://[::1]:1982').ok).toBe(true);
    expect(validateLoopbackEndpoint('http://localhost:1982').normalizedWsUrl).toBe(
      'ws://localhost:1982/api/v1.0'
    );

    const blockedUrls = [
      'ws://192.168.1.50:1982',
      'http://192.168.0.1:1982/eboards',
      'ws://example.com:1982',
      'file:///etc/passwd',
      'ws://user@localhost:1982',
      'ws://user:pass@127.0.0.1:1982',
      'wss://localhost:1982',
      'https://127.0.0.1:1982',
    ];

    netHttpSpies.createConnection?.mockClear();
    netHttpSpies.httpGet?.mockClear();
    const bridge = createEBoardBridge({ onEvent: () => {} });

    for (const url of blockedUrls) {
      expect(validateLoopbackEndpoint(url).ok).toBe(false);
      const probeRes = await bridge.probeLiveChess({ endpoint: url });
      expect(probeRes.ok).toBe(false);
      expect(probeRes.errorCode).toBe('BRIDGE_UNREACHABLE');

      const connRes = await bridge.connectLiveChess({ endpoint: url });
      expect(connRes.ok).toBe(false);
      expect(connRes.errorCode).toBe('BRIDGE_UNREACHABLE');
    }

    expect(netHttpSpies.createConnection).not.toHaveBeenCalled();
    expect(netHttpSpies.httpGet).not.toHaveBeenCalled();
    bridge.dispose();
  });

  it('performs live HTTP /eboards probe and RFC-6455 WebSocket handshake + frame exchange against mockLiveChessServer', async () => {
    const server = await startMockLiveChessServer({
      initialTables: [
        {
          serialnr: 'DGT-TEST-01',
          name: 'Board 1',
          fen: INITIAL_FEN,
          whiteClockMs: 300_000,
          blackClockMs: 300_000,
          activeSide: 'w',
        },
      ],
    });
    serversToClose.push(() => server.close());

    const events: EBoardBridgeEvent[] = [];
    const bridge = createEBoardBridge({
      onEvent: (ev) => events.push(ev),
    });

    const probe = await bridge.probeLiveChess({ endpoint: server.url });
    expect(probe.ok).toBe(true);
    expect(probe.tables).toHaveLength(1);
    expect(probe.tables[0].serialnr).toBe('DGT-TEST-01');

    const conn = await bridge.connectLiveChess({
      endpoint: server.url,
      tableSerial: 'DGT-TEST-01',
      role: 'desk-input',
    });
    expect(conn.ok).toBe(true);

    // Wait briefly for initial eboards/subscribe feed frames
    await new Promise((r) => setTimeout(r, 80));
    expect(events.some((e) => e.kind === 'connection' && e.state === 'CONNECTED')).toBe(true);
    expect(events.some((e) => e.kind === 'tables')).toBe(true);
    expect(events.some((e) => e.kind === 'snapshot')).toBe(true);

    // Emit a live move snapshot and clock update from mock server
    const afterE4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!;
    server.emitSnapshot('DGT-TEST-01', afterE4.fen, {
      whiteClockMs: 294_000,
      blackClockMs: 300_000,
      activeSide: 'b',
    });
    server.emitClock('DGT-TEST-01', {
      whiteClockMs: 293_000,
      blackClockMs: 299_000,
      activeSide: 'b',
    });

    const cmdRes = await bridge.sendLiveChessCommand({
      command: 'setleds',
      args: { squares: ['e2', 'e4'] },
    });
    expect(cmdRes.ok).toBe(true);

    await new Promise((r) => setTimeout(r, 80));
    expect(
      events.some((e) => e.kind === 'snapshot' && e.snapshot?.rawBoardMap.e4 === 'P')
    ).toBe(true);
    expect(
      events.some((e) => e.kind === 'clock' && e.clocks?.blackMs === 299_000)
    ).toBe(true);
    expect(server.getSentCommands().some((c) => c.call === 'setleds')).toBe(true);

    await bridge.disconnectLiveChess();
    bridge.dispose();
  });

  it('gates mock device picker behind isE2eHarnessActive(), resolves/cancels pickers, and cleans up on dispose()', async () => {
    expect(isAllowedEBoardOrigin('app://shamata/index.html')).toBe(true);
    expect(isAllowedEBoardOrigin('file:///app/index.html')).toBe(true);
    expect(isAllowedEBoardOrigin('http://127.0.0.1:5173/')).toBe(true);
    expect(isAllowedEBoardOrigin('https://evil.example.com')).toBe(false);

    const pickerRequests: EBoardDevicePickerRequest[] = [];
    const bridge = createEBoardBridge({
      onEvent: () => {},
      onDevicePickerRequest: (req) => pickerRequests.push(req),
    });

    // When E2E harness is inactive, triggerMockDevicePicker refuses without forceAllowInTest
    const e2eSpy = vi.spyOn(e2eHarness, 'isE2eHarnessActive').mockReturnValue(false);
    expect(bridge.triggerMockDevicePicker()).toEqual({
      ok: false,
      errorCode: 'UNSUPPORTED_IN_RUNTIME',
    });

    // When isE2eHarnessActive() is true, mock picker emits request & resolves selection
    e2eSpy.mockReturnValue(true);
    const mockRes = bridge.triggerMockDevicePicker({ transport: 'webhid' });
    expect(mockRes.ok).toBe(true);
    expect(bridge.getPendingPickerCount()).toBe(1);
    expect(pickerRequests[0]?.devices[0]?.deviceId).toBe('mock-chessnut-air-1');

    bridge.resolveDevicePicker(mockRes.requestId!, 'mock-chessnut-air-1');
    await expect(mockRes.selectionPromise).resolves.toBe('mock-chessnut-air-1');
    expect(bridge.getPendingPickerCount()).toBe(0);

    // Session select-hid-device & dispose() cancels pending pickers with ""
    const hidListeners: Array<(...args: any[]) => void> = [];
    const mockSession: SessionLike = {
      setPermissionCheckHandler: vi.fn(),
      setDevicePermissionHandler: vi.fn(),
      on: vi.fn((event, cb) => {
        if (event === 'select-hid-device') hidListeners.push(cb);
      }),
      removeListener: vi.fn(),
    };
    const mockWebContents: WebContentsLike = {
      on: vi.fn(),
      removeListener: vi.fn(),
    };
    const unreg = bridge.registerEBoardSessionHandlers(mockSession, {
      webContents: mockWebContents,
    });

    const selectedCb = vi.fn();
    hidListeners[0](
      { preventDefault: vi.fn() },
      { deviceList: [{ deviceId: 'hid-1', name: 'Chessnut', vendorId: 0x2d80 }] },
      selectedCb
    );
    expect(bridge.getPendingPickerCount()).toBe(1);

    bridge.dispose();
    expect(bridge.getPendingPickerCount()).toBe(0);
    expect(selectedCb).toHaveBeenCalledWith('');
    unreg();
  });
});
