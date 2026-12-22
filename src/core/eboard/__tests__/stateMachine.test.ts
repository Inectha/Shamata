import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_FEN, playMoveOnFen } from '../../chessRules';
import { isSrsDrillSpoilerRevealed } from '../../studioModeGuards';
import {
  AMBIGUOUS_CASTLE_WINDOW_MS,
  PENDING_SPECIAL_WATCHDOG_MS,
  PROMOTION_SWAP_WINDOW_MS,
  SILENT_TRANSIENT_WINDOW_MS,
  computeBoardDiff,
  createInitialFsmContext,
  fenToSquareMap,
  normalizeRookCastleUci,
  stepEBoardFsm,
  type EBoardFsmContext,
} from '../stateMachine';
import type { EBoardSnapshot, EBoardSquareMap } from '../types';

function makeSnapshot(
  rawBoardMap: EBoardSquareMap,
  recognitionKind: 'PR' | 'SO' = 'PR',
  timestampMs = 1000,
  flippedOrientation?: boolean
): EBoardSnapshot {
  return {
    fen: INITIAL_FEN,
    timestampMs,
    sourceId: 'virtual',
    recognitionKind,
    rawBoardMap,
    flippedOrientation,
  };
}

function connectSynced(
  fen: string = INITIAL_FEN,
  recognitionKind: 'PR' | 'SO' = 'PR'
): EBoardFsmContext {
  const init = createInitialFsmContext(fen);
  const res = stepEBoardFsm(init, {
    type: 'CONNECT_READY',
    expectedFen: fen,
    snapshot: makeSnapshot(fenToSquareMap(fen, recognitionKind), recognitionKind, 0),
  });
  return res.context;
}

function flipMap(map: EBoardSquareMap): EBoardSquareMap {
  const files = 'abcdefgh';
  const out: EBoardSquareMap = {};
  for (const [sq, occ] of Object.entries(map)) {
    if (!occ) continue;
    const f = 7 - files.indexOf(sq[0]);
    const r = 9 - Number(sq[1]);
    out[`${files[f]}${r}`] = occ;
  }
  return out;
}

describe('EBoard 13-State FSM (stateMachine.ts)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('transitions DISCONNECTED -> IDLE_SYNCED / AWAITING_PHYSICAL_SYNC and back via DISCONNECT', () => {
    const init = createInitialFsmContext(INITIAL_FEN);
    expect(init.state).toBe('DISCONNECTED');

    const synced = stepEBoardFsm(init, {
      type: 'CONNECT_READY',
      expectedFen: INITIAL_FEN,
      snapshot: makeSnapshot(fenToSquareMap(INITIAL_FEN, 'PR'), 'PR', 100),
    });
    expect(synced.context.state).toBe('IDLE_SYNCED');
    expect(synced.soundCue).toBe('sync');
    expect(synced.ledCommands).toEqual([]);

    const missingE2 = fenToSquareMap(INITIAL_FEN, 'PR');
    delete missingE2.e2;
    const unsynced = stepEBoardFsm(init, {
      type: 'CONNECT_READY',
      expectedFen: INITIAL_FEN,
      snapshot: makeSnapshot(missingE2, 'PR', 100),
    });
    expect(unsynced.context.state).toBe('AWAITING_PHYSICAL_SYNC');
    expect(unsynced.ledCommands).toEqual([
      { intent: 'sync', squares: ['e2'], pattern: 'solid' },
    ]);

    const disconnected = stepEBoardFsm(synced.context, { type: 'DISCONNECT' });
    expect(disconnected.context.state).toBe('DISCONNECTED');
  });

  it('treats PIECE_LIFTED != DESYNC, records firstPieceLiftMs, and suppresses audio/UI during 0..800ms silent transient', () => {
    let ctx = connectSynced(INITIAL_FEN, 'PR');

    // Lift movable pawn e2 at t=1000
    const liftMap = fenToSquareMap(INITIAL_FEN, 'PR');
    delete liftMap.e2;
    const liftRes = stepEBoardFsm(ctx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(liftMap, 'PR', 1000),
      timestampMs: 1000,
    });
    expect(liftRes.context.state).toBe('PIECE_LIFTED');
    expect(liftRes.context.firstPieceLiftMs).toBe(1000);
    expect(liftRes.suppressAudioAndErrorUi).toBe(true);
    expect(liftRes.ledCommands).toEqual([]);
    expect(liftRes.soundCue).toBeUndefined();

    // Even at 500ms and 799ms it stays PIECE_LIFTED silently
    vi.advanceTimersByTime(500);
    const tick500 = stepEBoardFsm(liftRes.context, { type: 'TICK', timestampMs: 1500 });
    expect(tick500.context.state).toBe('PIECE_LIFTED');
    expect(tick500.suppressAudioAndErrorUi).toBe(true);

    // Placing non-movable / wrong-piece corruption (extra queen on d4) enters silent transient 0..799ms -> DESYNC at 800ms
    const corruptMap = fenToSquareMap(INITIAL_FEN, 'PR');
    corruptMap.d4 = 'Q';
    const corruptStart = stepEBoardFsm(ctx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(corruptMap, 'PR', 2000),
      timestampMs: 2000,
    });
    expect(corruptStart.context.state).toBe('PIECE_LIFTED');
    expect(corruptStart.suppressAudioAndErrorUi).toBe(true);

    vi.advanceTimersByTime(SILENT_TRANSIENT_WINDOW_MS - 1);
    const beforeThreshold = stepEBoardFsm(corruptStart.context, {
      type: 'TICK',
      timestampMs: 2000 + SILENT_TRANSIENT_WINDOW_MS - 1,
    });
    expect(beforeThreshold.context.state).toBe('PIECE_LIFTED');
    expect(beforeThreshold.suppressAudioAndErrorUi).toBe(true);

    vi.advanceTimersByTime(1);
    const atThreshold = stepEBoardFsm(beforeThreshold.context, {
      type: 'TICK',
      timestampMs: 2000 + SILENT_TRANSIENT_WINDOW_MS,
    });
    expect(atThreshold.context.state).toBe('DESYNC_CONFLICT');
    expect(atThreshold.suppressAudioAndErrorUi).toBe(false);
    expect(atThreshold.soundCue).toBe('illegal');
    expect(atThreshold.ledCommands[0]?.intent).toBe('desync');
  });

  it('normalizes e1h1/e1a1/e8h8/e8a8 and resolves AMBIGUOUS_ROOK_OR_CASTLE after 1500ms', () => {
    const legal = ['e1g1', 'e1c1', 'e8g8', 'e8c8'];
    expect(normalizeRookCastleUci('e1h1', legal)).toBe('e1g1');
    expect(normalizeRookCastleUci('e1a1', legal)).toBe('e1c1');
    expect(normalizeRookCastleUci('e8h8', legal)).toBe('e8g8');
    expect(normalizeRookCastleUci('e8a8', legal)).toBe('e8c8');
    expect(normalizeRookCastleUci('e1h1', ['e1f1'])).toBe('e1h1');

    const castleFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
    const ctx = connectSynced(castleFen, 'PR');

    // Case A: King placed onto rook square (e1 -> h1)
    const kingOnRookMap = fenToSquareMap(castleFen, 'PR');
    delete kingOnRookMap.e1;
    kingOnRookMap.h1 = 'K';

    const ambig = stepEBoardFsm(ctx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(kingOnRookMap, 'PR', 1000),
      timestampMs: 1000,
    });
    expect(ambig.context.state).toBe('AMBIGUOUS_ROOK_OR_CASTLE');
    expect(ambig.suppressAudioAndErrorUi).toBe(true);

    vi.advanceTimersByTime(AMBIGUOUS_CASTLE_WINDOW_MS - 1);
    const stillAmbig = stepEBoardFsm(ambig.context, {
      type: 'TICK',
      timestampMs: 1000 + AMBIGUOUS_CASTLE_WINDOW_MS - 1,
    });
    expect(stillAmbig.context.state).toBe('AMBIGUOUS_ROOK_OR_CASTLE');

    vi.advanceTimersByTime(1);
    const resolvedCastle = stepEBoardFsm(stillAmbig.context, {
      type: 'TICK',
      timestampMs: 1000 + AMBIGUOUS_CASTLE_WINDOW_MS,
    });
    expect(resolvedCastle.resolvedMoves).toHaveLength(1);
    expect(resolvedCastle.resolvedMoves[0].uci).toBe('e1g1');
    expect(resolvedCastle.resolvedMoves[0].isCastle).toBe(true);
    expect(resolvedCastle.soundCue).toBe('castle');
    expect(resolvedCastle.context.state).toBe('AWAITING_PHYSICAL_SYNC');

    // Case B: Rook moves h1 -> f1 while castling legal -> AMBIGUOUS_ROOK_OR_CASTLE then commits h1f1 at 1500ms
    const rookMap = fenToSquareMap(castleFen, 'PR');
    delete rookMap.h1;
    rookMap.f1 = 'R';
    const rookAmbig = stepEBoardFsm(ctx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(rookMap, 'PR', 5000),
      timestampMs: 5000,
    });
    expect(rookAmbig.context.state).toBe('AMBIGUOUS_ROOK_OR_CASTLE');
    const rookDone = stepEBoardFsm(rookAmbig.context, {
      type: 'TICK',
      timestampMs: 5000 + AMBIGUOUS_CASTLE_WINDOW_MS,
    });
    expect(rookDone.context.state).toBe('IDLE_SYNCED');
    expect(rookDone.resolvedMoves[0].uci).toBe('h1f1');
  });

  it('holds PENDING_CASTLING and PENDING_EN_PASSANT up to 6000ms watchdog before DESYNC_CONFLICT', () => {
    // 1) PENDING_CASTLING: king lands on g1, rook still on h1
    const castleFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
    const ctxCastle = connectSynced(castleFen, 'PR');
    const halfCastleMap = fenToSquareMap(castleFen, 'PR');
    delete halfCastleMap.e1;
    halfCastleMap.g1 = 'K';

    const pendCastle = stepEBoardFsm(ctxCastle, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(halfCastleMap, 'PR', 1000),
      timestampMs: 1000,
    });
    expect(pendCastle.context.state).toBe('PENDING_CASTLING');
    expect(pendCastle.suppressAudioAndErrorUi).toBe(true);

    // Watchdog just before 6000ms stays PENDING_CASTLING
    const stillPending = stepEBoardFsm(pendCastle.context, {
      type: 'TICK',
      timestampMs: 1000 + PENDING_SPECIAL_WATCHDOG_MS - 1,
    });
    expect(stillPending.context.state).toBe('PENDING_CASTLING');

    // Completing rook move resolves O-O
    const doneCastleMap = { ...halfCastleMap };
    delete doneCastleMap.h1;
    doneCastleMap.f1 = 'R';
    const doneCastle = stepEBoardFsm(stillPending.context, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(doneCastleMap, 'PR', 6999),
      timestampMs: 6999,
    });
    expect(doneCastle.context.state).toBe('IDLE_SYNCED');
    expect(doneCastle.resolvedMoves[0].uci).toBe('e1g1');

    // Timeout at 6000ms escalates to DESYNC_CONFLICT
    const expiredCastle = stepEBoardFsm(pendCastle.context, {
      type: 'TICK',
      timestampMs: 1000 + PENDING_SPECIAL_WATCHDOG_MS,
    });
    expect(expiredCastle.context.state).toBe('DESYNC_CONFLICT');
    expect(expiredCastle.soundCue).toBe('illegal');

    // 2) PENDING_EN_PASSANT: e5->d6 while d5 pawn still remains
    const epFen = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
    const ctxEp = connectSynced(epFen, 'PR');
    const halfEpMap = fenToSquareMap(epFen, 'PR');
    delete halfEpMap.e5;
    halfEpMap.d6 = 'P';

    const pendEp = stepEBoardFsm(ctxEp, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(halfEpMap, 'PR', 2000),
      timestampMs: 2000,
    });
    expect(pendEp.context.state).toBe('PENDING_EN_PASSANT');
    expect(pendEp.suppressAudioAndErrorUi).toBe(true);

    const expiredEp = stepEBoardFsm(pendEp.context, {
      type: 'TICK',
      timestampMs: 2000 + PENDING_SPECIAL_WATCHDOG_MS,
    });
    expect(expiredEp.context.state).toBe('DESYNC_CONFLICT');

    // Removing captured d5 pawn resolves en passant
    const doneEpMap = { ...halfEpMap };
    delete doneEpMap.d5;
    const doneEp = stepEBoardFsm(pendEp.context, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(doneEpMap, 'PR', 2500),
      timestampMs: 2500,
    });
    expect(doneEp.context.state).toBe('IDLE_SYNCED');
    expect(doneEp.resolvedMoves[0].isEnPassant).toBe(true);
    expect(doneEp.resolvedMoves[0].uci).toBe('e5d6');
  });

  it('handles PENDING_PROMOTION_SWAP (1200-1500ms), inverted-rook null detection, confirm-minor-rook, and PROMOTION_CONFIRMED/CANCELLED', () => {
    const promoFen = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1';
    const ctx = connectSynced(promoFen, 'PR');

    // Inverted rook placed on e8 reads as null (empty square on e8 while e7 pawn lifted)
    const invertedRookMap = fenToSquareMap(promoFen, 'PR');
    delete invertedRookMap.e7;
    const swapStart = stepEBoardFsm(ctx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(invertedRookMap, 'PR', 1000),
      timestampMs: 1000,
    });
    expect(swapStart.context.state).toBe('PENDING_PROMOTION_SWAP');
    expect(swapStart.suppressAudioAndErrorUi).toBe(true);
    expect(swapStart.promptMinorRookConfirm).toBeUndefined();

    // After 1200ms (and within 1200-1500ms) promptMinorRookConfirm triggers
    vi.advanceTimersByTime(PROMOTION_SWAP_WINDOW_MS);
    const swapPrompt = stepEBoardFsm(swapStart.context, {
      type: 'TICK',
      timestampMs: 1000 + PROMOTION_SWAP_WINDOW_MS,
    });
    expect(swapPrompt.context.state).toBe('PENDING_PROMOTION_SWAP');
    expect(swapPrompt.promptMinorRookConfirm).toBe(true);
    expect(swapPrompt.context.pendingPromotionMove?.needsConfirmMinorRook).toBe(true);
    expect(swapPrompt.ledCommands[0]?.intent).toBe('promote');

    // On PR board, placing an upright Knight ('N') unambiguously resolves e7e8n immediately
    const knightMap = fenToSquareMap(promoFen, 'PR');
    delete knightMap.e7;
    knightMap.e8 = 'N';
    const prKnight = stepEBoardFsm(ctx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(knightMap, 'PR', 3000),
      timestampMs: 3000,
    });
    expect(prKnight.context.state).toBe('IDLE_SYNCED');
    expect(prKnight.resolvedMoves[0].uci).toBe('e7e8n');
    expect(prKnight.soundCue).toBe('promote');

    // On SO board, placing '?' on e8 matches q/r/b/n -> PENDING_PROMOTION_SWAP until confirmed
    const soCtx = connectSynced(promoFen, 'SO');
    const soPromoMap = fenToSquareMap(promoFen, 'SO');
    delete soPromoMap.e7;
    soPromoMap.e8 = '?';
    const soPending = stepEBoardFsm(soCtx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(soPromoMap, 'SO', 4000),
      timestampMs: 4000,
    });
    expect(soPending.context.state).toBe('PENDING_PROMOTION_SWAP');
    expect(soPending.promptMinorRookConfirm).toBeUndefined();

    const soPrompt = stepEBoardFsm(soPending.context, {
      type: 'TICK',
      timestampMs: 4000 + PROMOTION_SWAP_WINDOW_MS,
    });
    expect(soPrompt.context.state).toBe('PENDING_PROMOTION_SWAP');
    expect(soPrompt.promptMinorRookConfirm).toBe(true);

    // Explicit confirm-minor-rook via PROMOTION_CONFIRMED commits underpromotion
    const confirmed = stepEBoardFsm(soPrompt.context, {
      type: 'PROMOTION_CONFIRMED',
      piece: 'b',
    });
    expect(confirmed.context.state).toBe('IDLE_SYNCED');
    expect(confirmed.resolvedMoves[0].uci).toBe('e7e8b');
    expect(confirmed.soundCue).toBe('promote');

    // Confirming inverted-rook (from PR swapPrompt) commits e7e8r+
    const confirmedRook = stepEBoardFsm(swapPrompt.context, {
      type: 'PROMOTION_CONFIRMED',
      piece: 'r',
    });
    expect(confirmedRook.resolvedMoves[0].uci).toBe('e7e8r');
    expect(confirmedRook.soundCue).toBe('check');

    // Cancelling promotion transitions safely to AWAITING_PHYSICAL_SYNC when board still differs
    const cancelled = stepEBoardFsm(swapPrompt.context, { type: 'PROMOTION_CANCELLED' });
    expect(cancelled.context.state).toBe('AWAITING_PHYSICAL_SYNC');
    expect(cancelled.ledCommands[0]?.intent).toBe('sync');
  });

  it('detects flipped SO orientation on 1. Nf3 (ranks 1-2 vs 7-8) and supports 2-ply OTB lookahead', () => {
    // 1) SO orientation detection on 1. Nf3:
    // On a 180-degree rotated board, g1 maps to b8 and f3 maps to c6.
    const init = createInitialFsmContext(INITIAL_FEN);
    const afterNf3 = playMoveOnFen(INITIAL_FEN, 'g1', 'f3')!;
    const rotatedNf3SoMap = flipMap(fenToSquareMap(afterNf3.fen, 'SO'));

    const resSo = stepEBoardFsm(
      { ...init, state: 'IDLE_SYNCED', expectedFen: INITIAL_FEN, recognitionKind: 'SO' },
      {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot(rotatedNf3SoMap, 'SO', 1000),
        timestampMs: 1000,
      }
    );
    expect(resSo.context.flippedOrientation).toBe(true);
    expect(resSo.context.state).toBe('IDLE_SYNCED');
    expect(resSo.resolvedMoves).toHaveLength(1);
    expect(resSo.resolvedMoves[0].uci).toBe('g1f3');
    expect(resSo.resolvedMoves[0].san).toBe('Nf3');

    // 2) 2-ply OTB lookahead: 1. e4 e5 landed between snapshots
    const ctxPr = connectSynced(INITIAL_FEN, 'PR');
    const afterE4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!;
    const afterE5 = playMoveOnFen(afterE4.fen, 'e7', 'e5')!;
    const twoPlyRes = stepEBoardFsm(ctxPr, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(fenToSquareMap(afterE5.fen, 'PR'), 'PR', 2000),
      timestampMs: 2000,
    });
    expect(twoPlyRes.context.state).toBe('IDLE_SYNCED');
    expect(twoPlyRes.resolvedMoves.map((m) => m.uci)).toEqual(['e2e4', 'e7e5']);
  });

  it('exercises DETACHED_BROWSING, TRAINING_REVEALED, FREE_SETUP, PAUSED_EXTERNAL_CONTROL, AWAITING_OPPONENT_MOVE_EXECUTION, and non-destructive DESYNC_CONFLICT recovery', () => {
    let ctx = connectSynced(INITIAL_FEN, 'PR');
    const afterE4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!;

    // DETACHED_BROWSING
    const detached = stepEBoardFsm(ctx, {
      type: 'GUI_FEN_CHANGED',
      fen: afterE4.fen,
      isHead: false,
      mode: 'analysis',
    });
    expect(detached.context.state).toBe('DETACHED_BROWSING');
    expect(detached.context.detachedFromHead).toBe(true);

    // Snapshots while detached do not resolve moves
    const snapWhileDetached = stepEBoardFsm(detached.context, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(fenToSquareMap(afterE4.fen, 'PR'), 'PR', 1200),
      timestampMs: 1200,
    });
    expect(snapWhileDetached.context.state).toBe('DETACHED_BROWSING');
    expect(snapWhileDetached.resolvedMoves).toEqual([]);

    // Return to head
    const backHead = stepEBoardFsm(snapWhileDetached.context, {
      type: 'GUI_FEN_CHANGED',
      fen: INITIAL_FEN,
      isHead: true,
      mode: 'analysis',
    });
    expect(backHead.context.state).toBe('AWAITING_PHYSICAL_SYNC');

    // TRAINING_REVEALED
    const revealed = stepEBoardFsm(ctx, {
      type: 'TRAINING_REVEAL_CHANGED',
      revealed: true,
    });
    expect(revealed.context.state).toBe('TRAINING_REVEALED');
    const unrevealed = stepEBoardFsm(revealed.context, {
      type: 'TRAINING_REVEAL_CHANGED',
      revealed: false,
    });
    expect(unrevealed.context.state).toBe('IDLE_SYNCED');

    // FREE_SETUP
    const freeSetup = stepEBoardFsm(ctx, { type: 'SET_FREE_SETUP', enabled: true });
    expect(freeSetup.context.state).toBe('FREE_SETUP');
    const exitFree = stepEBoardFsm(freeSetup.context, { type: 'SET_FREE_SETUP', enabled: false });
    expect(exitFree.context.state).toBe('IDLE_SYNCED');

    // PAUSED_EXTERNAL_CONTROL
    const paused = stepEBoardFsm(ctx, { type: 'SET_EXTERNAL_CONTROL', paused: true });
    expect(paused.context.state).toBe('PAUSED_EXTERNAL_CONTROL');
    const ignoredMove = stepEBoardFsm(paused.context, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(fenToSquareMap(afterE4.fen, 'PR'), 'PR', 1500),
      timestampMs: 1500,
    });
    expect(ignoredMove.context.state).toBe('PAUSED_EXTERNAL_CONTROL');
    expect(ignoredMove.resolvedMoves).toEqual([]);
    const unpaused = stepEBoardFsm(ignoredMove.context, {
      type: 'SET_EXTERNAL_CONTROL',
      paused: false,
    });
    expect(unpaused.context.state).toBe('IDLE_SYNCED');

    // AWAITING_OPPONENT_MOVE_EXECUTION
    const queued = stepEBoardFsm(ctx, {
      type: 'OPPONENT_MOVE_QUEUED',
      uci: 'e2e4',
      nextFen: afterE4.fen,
    });
    expect(queued.context.state).toBe('AWAITING_OPPONENT_MOVE_EXECUTION');
    expect(queued.ledCommands[0]).toEqual({
      intent: 'move',
      squares: ['e2', 'e4'],
      pattern: 'solid',
    });
    const completedOpp = stepEBoardFsm(queued.context, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(fenToSquareMap(afterE4.fen, 'PR'), 'PR', 2000),
      timestampMs: 2000,
    });
    expect(completedOpp.context.state).toBe('IDLE_SYNCED');
    expect(completedOpp.soundCue).toBe('sync');

    // Non-destructive DESYNC_CONFLICT recovery
    const corrupt = fenToSquareMap(afterE4.fen, 'PR');
    corrupt.d5 = 'Q';
    const preDesync = stepEBoardFsm(completedOpp.context, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(corrupt, 'PR', 3000),
      timestampMs: 3000,
    });
    const desynced = stepEBoardFsm(preDesync.context, {
      type: 'TICK',
      timestampMs: 3000 + SILENT_TRANSIENT_WINDOW_MS,
    });
    expect(desynced.context.state).toBe('DESYNC_CONFLICT');
    expect(desynced.context.expectedFen).toBe(afterE4.fen);
    expect(computeBoardDiff(desynced.context.physicalMap, afterE4.fen, 'PR').length).toBe(1);

    // FORCE_SYNC_BOARD_TO_GUI preserves expectedFen and enters AWAITING_PHYSICAL_SYNC
    const forceBoard = stepEBoardFsm(desynced.context, { type: 'FORCE_SYNC_BOARD_TO_GUI' });
    expect(forceBoard.context.state).toBe('AWAITING_PHYSICAL_SYNC');
    expect(forceBoard.context.expectedFen).toBe(afterE4.fen);

    // FORCE_SYNC_GUI_TO_BOARD updates expectedFen to physical board FEN and resets firstPieceLiftMs
    const syncGui = stepEBoardFsm(
      { ...desynced.context, firstPieceLiftMs: 2500 },
      { type: 'FORCE_SYNC_GUI_TO_BOARD' }
    );
    expect(syncGui.context.state).toBe('IDLE_SYNCED');
    expect(syncGui.context.firstPieceLiftMs).toBeNull();
    expect(syncGui.soundCue).toBe('sync');
  });

  it('preserves AWAITING_OPPONENT_MOVE_EXECUTION on matching GUI_FEN_CHANGED, resets firstPieceLiftMs on move commit, and updates expectedFen on FORCE_SYNC_GUI_TO_BOARD', () => {
    const ctx = connectSynced(INITIAL_FEN, 'PR');
    const afterE4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!;

    // 1) GUI_FEN_CHANGED with matching expectedFen must preserve AWAITING_OPPONENT_MOVE_EXECUTION
    const queued = stepEBoardFsm(ctx, {
      type: 'OPPONENT_MOVE_QUEUED',
      uci: 'e2e4',
      nextFen: afterE4.fen,
    });
    expect(queued.context.state).toBe('AWAITING_OPPONENT_MOVE_EXECUTION');

    const guiEcho = stepEBoardFsm(queued.context, {
      type: 'GUI_FEN_CHANGED',
      fen: afterE4.fen,
      isHead: true,
      mode: 'sparring',
    });
    expect(guiEcho.context.state).toBe('AWAITING_OPPONENT_MOVE_EXECUTION');
    expect(guiEcho.context.pendingOpponentUci).toBe('e2e4');

    // 2) Completing a move resets firstPieceLiftMs to null so subsequent FSRS cards work cleanly
    const liftedMap = fenToSquareMap(INITIAL_FEN, 'PR');
    delete liftedMap.e2;
    const lifted = stepEBoardFsm(ctx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(liftedMap, 'PR', 1000),
      timestampMs: 1000,
    });
    expect(lifted.context.firstPieceLiftMs).toBe(1000);

    const moved = stepEBoardFsm(lifted.context, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(fenToSquareMap(afterE4.fen, 'PR'), 'PR', 1200),
      timestampMs: 1200,
    });
    expect(moved.context.state).toBe('IDLE_SYNCED');
    expect(moved.context.firstPieceLiftMs).toBeNull();

    // 3) FORCE_SYNC_GUI_TO_BOARD updates expectedFen to physical board FEN
    const desyncedCtx: EBoardFsmContext = {
      ...moved.context,
      state: 'DESYNC_CONFLICT',
      physicalMap: fenToSquareMap(INITIAL_FEN, 'PR'),
      firstPieceLiftMs: 4200,
    };
    const forced = stepEBoardFsm(desyncedCtx, { type: 'FORCE_SYNC_GUI_TO_BOARD' });
    expect(forced.context.state).toBe('IDLE_SYNCED');
    expect(forced.context.firstPieceLiftMs).toBeNull();
    expect(computeBoardDiff(forced.context.physicalMap, forced.context.expectedFen, 'PR')).toEqual([]);
  });

  it('keeps SO capture-promotion in PENDING_PROMOTION_SWAP past 250ms TICK and pins SRS spoiler lock', () => {
    const promoFen = '3q4/4P3/8/8/8/8/8/4K2k w - - 0 1';
    const ctx = connectSynced(promoFen, 'SO');
    const afterLiftMap = fenToSquareMap(promoFen, 'SO');
    delete afterLiftMap.e7; // e7 pawn lifted, d8 still occupied ('?')
    const snapRes = stepEBoardFsm(ctx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(afterLiftMap, 'SO', 1000),
      timestampMs: 1000,
    });
    expect(snapRes.context.state).toBe('PENDING_PROMOTION_SWAP');
    const tickRes = stepEBoardFsm(snapRes.context, { type: 'TICK', timestampMs: 1300 });
    expect(tickRes.context.state).toBe('PENDING_PROMOTION_SWAP');
    expect(tickRes.context.pendingPromotionMove?.from).toBe('e7');
    expect(tickRes.context.pendingPromotionMove?.to).toBe('d8');

    // SRS spoiler lock must stay closed on card #2 ('correct') and 'good_alternative'
    expect(isSrsDrillSpoilerRevealed({ feedback: 'waiting', hintLevel: 0 })).toBe(false);
    expect(isSrsDrillSpoilerRevealed({ feedback: 'correct', hintLevel: 0 })).toBe(false);
    expect(isSrsDrillSpoilerRevealed({ feedback: 'good_alternative', hintLevel: 0 })).toBe(false);
    expect(isSrsDrillSpoilerRevealed({ feedback: 'wrong', hintLevel: 0 })).toBe(true);
    expect(isSrsDrillSpoilerRevealed({ feedback: 'waiting', hintLevel: 2 })).toBe(true);

    // Right-capturing SO promotion (e7xf8): loop visits empty e8 before f8 — must NOT early-return null!
    const rightPromoFen = '5n2/4P3/8/8/8/8/8/4K2k w - - 0 1';
    const rightCtx = connectSynced(rightPromoFen, 'SO');
    const rightLiftMap = fenToSquareMap(rightPromoFen, 'SO');
    delete rightLiftMap.e7; // e7 pawn lifted, f8 still occupied ('?'), e8 empty
    const rightSnap = stepEBoardFsm(rightCtx, {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot(rightLiftMap, 'SO', 2000),
      timestampMs: 2000,
    });
    expect(rightSnap.context.state).toBe('PENDING_PROMOTION_SWAP');
    const rightTick = stepEBoardFsm(rightSnap.context, { type: 'TICK', timestampMs: 3400 });
    expect(rightTick.context.state).toBe('PENDING_PROMOTION_SWAP');
    expect(rightTick.context.pendingPromotionMove?.from).toBe('e7');
    expect(rightTick.context.pendingPromotionMove?.to).toBe('f8');
  });
});
