import { describe, expect, it, vi } from 'vitest';
import { INITIAL_FEN } from '../../chessRules';
import { VirtualEBoardAdapter } from '../virtualAdapter';
import type { EBoardAdapterEvent } from '../types';

describe('VirtualEBoardAdapter', () => {
  it('exposes Simulator tier capabilities and clean connect/disconnect lifecycle', async () => {
    const adapter = new VirtualEBoardAdapter();
    expect(adapter.capabilities.id).toBe('virtual');
    expect(adapter.capabilities.tier).toBe('simulator');
    expect(adapter.capabilities.transport).toBe('virtual');
    expect(adapter.getConnectionState()).toBe('DISCONNECTED');
    expect(adapter.getLastSnapshot()).toBeNull();

    const events: EBoardAdapterEvent[] = [];
    const unsub = adapter.subscribe((ev) => events.push(ev));

    await adapter.connect();
    expect(adapter.getConnectionState()).toBe('CONNECTED');
    expect(adapter.getLastSnapshot()?.rawBoardMap.e2).toBe('P');
    expect(events.map((e) => e.type)).toEqual(['connection', 'snapshot']);

    await adapter.disconnect();
    expect(adapter.getConnectionState()).toBe('DISCONNECTED');
    expect(events[events.length - 1]).toEqual({
      type: 'connection',
      state: 'DISCONNECTED',
    });
    unsub();
  });

  it('supports PR and SO modes, playVirtualMove, liftSquare/placeSquare, and injectSquareCorruption', async () => {
    const adapter = new VirtualEBoardAdapter(INITIAL_FEN);
    await adapter.connect();

    // PR move
    adapter.playVirtualMove('e2', 'e4');
    let snap = adapter.getLastSnapshot()!;
    expect(snap.recognitionKind).toBe('PR');
    expect(snap.rawBoardMap.e2).toBeUndefined();
    expect(snap.rawBoardMap.e4).toBe('P');

    // SO mode maps all occupied squares to '?'
    adapter.setRecognitionKind('SO');
    snap = adapter.getLastSnapshot()!;
    expect(snap.recognitionKind).toBe('SO');
    expect(snap.rawBoardMap.e4).toBe('?');
    expect(snap.rawBoardMap.e2).toBeUndefined();

    // Switch back to PR, lift & place manually, and inject corruption
    adapter.setRecognitionKind('PR');
    adapter.liftSquare('g1');
    expect(adapter.getLastSnapshot()!.rawBoardMap.g1).toBeUndefined();
    adapter.placeSquare('f3', 'N');
    expect(adapter.getLastSnapshot()!.rawBoardMap.f3).toBe('N');

    adapter.injectSquareCorruption('d4', 'q');
    expect(adapter.getLastSnapshot()!.rawBoardMap.d4).toBe('q');
    adapter.injectSquareCorruption('d4', null);
    expect(adapter.getLastSnapshot()!.rawBoardMap.d4).toBeUndefined();

    // Promotion move via setBoardFromFen + playVirtualMove
    adapter.setBoardFromFen('k7/4P3/8/8/8/8/8/4K3 w - - 0 1');
    adapter.playVirtualMove('e7', 'e8', 'n');
    expect(adapter.getLastSnapshot()!.rawBoardMap.e8).toBe('N');
  });

  it('handles simulateDisconnect, sendLeds/clearLeds/getRecordedLedCommands, beep, and getBatteryLevel', async () => {
    const adapter = new VirtualEBoardAdapter();
    expect(await adapter.sendLeds({ intent: 'move', squares: ['e2', 'e4'] })).toBe(false);
    expect(await adapter.beep('move')).toBe(false);
    expect(await adapter.getBatteryLevel()).toBeNull();

    const listener = vi.fn();
    adapter.subscribe(listener);
    await adapter.connect({ calmLeds: true });

    expect(await adapter.beep('sync')).toBe(true);
    expect(await adapter.getBatteryLevel()).toBe(96);

    const ok = await adapter.sendLeds({
      intent: 'hint',
      squares: ['g1', 'f3'],
      pattern: 'pulse',
      rateHz: 10,
    });
    expect(ok).toBe(true);
    await adapter.clearLeds();

    const recorded = adapter.getRecordedLedCommands();
    expect(recorded).toHaveLength(2);
    // calmLeds=true forces solid and strips rateHz
    expect(recorded[0]).toMatchObject({
      intent: 'hint',
      squares: ['g1', 'f3'],
      pattern: 'solid',
      rateHz: undefined,
    });
    expect(recorded[1]).toMatchObject({
      intent: 'sync',
      squares: [],
      reason: 'clear',
    });

    adapter.simulateDisconnect();
    expect(adapter.getConnectionState()).toBe('DISCONNECTED');
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        error: expect.objectContaining({ code: 'DEVICE_DISCONNECTED' }),
      })
    );
  });
});
