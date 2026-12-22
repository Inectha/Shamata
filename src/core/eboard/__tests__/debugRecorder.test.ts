import { describe, expect, it } from 'vitest';
import { INITIAL_FEN, playMoveOnFen } from '../../chessRules';
import {
  DEFAULT_DEBUG_RECORDER_CAPACITY,
  EBoardDebugRecorder,
  sanitizeTraceString,
  stepTraceReplay,
} from '../debugRecorder';
import { createInitialFsmContext, fenToSquareMap } from '../stateMachine';

describe('EBoardDebugRecorder & Trace Replay (debugRecorder.ts)', () => {
  it('enforces 2000-event circular ringbuffer capacity and supports markProblemMoment', () => {
    expect(DEFAULT_DEBUG_RECORDER_CAPACITY).toBe(2000);
    const recorder = new EBoardDebugRecorder();

    for (let i = 1; i <= 2050; i++) {
      recorder.record({
        category: 'fsm',
        fsmState: 'IDLE_SYNCED',
        message: `event-${i}`,
      });
    }

    const entries = recorder.getEntries();
    expect(entries).toHaveLength(2000);
    expect(entries[0].seq).toBe(51);
    expect(entries[0].message).toBe('event-51');
    expect(entries[entries.length - 1].seq).toBe(2050);

    recorder.markProblemMoment('King slide bounced', 'DESYNC_CONFLICT');
    const last = recorder.getEntries()[recorder.getEntries().length - 1];
    expect(last.category).toBe('marker');
    expect(last.markedProblem).toBe(true);
    expect(last.fsmState).toBe('DESYNC_CONFLICT');
    expect(last.message).toBe('King slide bounced');

    recorder.clear();
    expect(recorder.getEntries()).toHaveLength(0);
  });

  it('redacts PII, Windows/POSIX file paths, and serial numbers on exportSanitizedJson', () => {
    const rawStr = sanitizeTraceString(
      'User alice@example.com opened C:\\Users\\alice\\games\\test.pgn and /Users/alice/trace.json with serialnr=DGT998877'
    );
    expect(rawStr).not.toContain('alice@example.com');
    expect(rawStr).not.toContain('C:\\Users\\alice');
    expect(rawStr).not.toContain('/Users/alice');
    expect(rawStr).not.toContain('DGT998877');
    expect(rawStr).toContain('[REDACTED_EMAIL]');
    expect(rawStr).toContain('[REDACTED_PATH]');
    expect(rawStr).toContain('REDACTED_SERIAL');

    const recorder = new EBoardDebugRecorder(50);
    recorder.record({
      category: 'bridge',
      fsmState: 'IDLE_SYNCED',
      message: 'Connected table serialnr="DGT-SECRET-123" from /home/bob/board.log',
      data: {
        tableSerial: 'DGT-SECRET-123',
        serialNumber: 'SN-445566',
        deviceId: 'hid-9988',
        ownerEmail: 'bob@chess.org',
        nested: {
          path: 'D:\\Private\\Repertoire\\secret.pgn',
          serial: 'XYZ123',
        },
      },
    });

    const jsonText = recorder.exportSanitizedJson({
      appVersion: '2.3.0-rc.1',
      adapterId: 'dgt-livechess',
    });
    expect(jsonText).not.toContain('DGT-SECRET-123');
    expect(jsonText).not.toContain('SN-445566');
    expect(jsonText).not.toContain('hid-9988');
    expect(jsonText).not.toContain('bob@chess.org');
    expect(jsonText).not.toContain('D:\\Private');
    expect(jsonText).not.toContain('/home/bob');
    expect(jsonText).not.toContain('XYZ123');
    expect(jsonText).toContain('REDACTED_SERIAL');
    expect(jsonText).toContain('[REDACTED_EMAIL]');
    expect(jsonText).toContain('[REDACTED_PATH]');
  });

  it('round-trips exportSanitizedJson through parseTraceReplay and stepTraceReplay', () => {
    const recorder = new EBoardDebugRecorder(50);
    const afterE4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!;

    recorder.record({
      category: 'fsm',
      fsmState: 'IDLE_SYNCED',
      message: 'CONNECT_READY',
      data: {
        eventType: 'CONNECT_READY',
        expectedFen: INITIAL_FEN,
        snapshot: {
          fen: INITIAL_FEN,
          timestampMs: 1000,
          sourceId: 'virtual',
          recognitionKind: 'PR',
          rawBoardMap: fenToSquareMap(INITIAL_FEN, 'PR'),
        },
      },
    });
    recorder.record({
      category: 'fsm',
      fsmState: 'IDLE_SYNCED',
      message: 'Move e4',
      data: {
        timestampMs: 1500,
        snapshot: {
          fen: afterE4.fen,
          timestampMs: 1500,
          sourceId: 'virtual',
          recognitionKind: 'PR',
          rawBoardMap: fenToSquareMap(afterE4.fen, 'PR'),
        },
      },
    });

    const jsonText = recorder.exportSanitizedJson({
      appVersion: '2.3.0-rc.1',
      adapterId: 'virtual',
    });

    expect(EBoardDebugRecorder.parseTraceReplay('{bad').ok).toBe(false);
    expect(EBoardDebugRecorder.parseTraceReplay('{}').ok).toBe(false);

    const parsed = EBoardDebugRecorder.parseTraceReplay(jsonText);
    expect(parsed.ok).toBe(true);
    expect(parsed.entries).toHaveLength(2);

    const ctx0 = createInitialFsmContext(INITIAL_FEN);
    const step1 = stepTraceReplay(parsed.entries, 0, ctx0);
    expect(step1.done).toBe(false);
    expect(step1.fsmResult?.context.state).toBe('IDLE_SYNCED');

    const step2 = stepTraceReplay(parsed.entries, step1.nextCursor, step1.fsmResult!.context);
    expect(step2.done).toBe(true);
    expect(step2.fsmResult?.resolvedMoves[0]?.uci).toBe('e2e4');
  });

  it('redacts inline LiveChess table serial numbers in debug messages', () => {
    const out = sanitizeTraceString('Subscribed to LiveChess table DGT-998877');
    expect(out).not.toContain('DGT-998877');
    expect(out).toBe('Subscribed to LiveChess table REDACTED_SERIAL');
  });
});
