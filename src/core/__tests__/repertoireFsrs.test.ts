import { describe, expect, it } from 'vitest';
import {
  build360DrillSession,
  deterministicChoicePair,
  evaluateDrill360Attempt,
  isTrivialOnePlyHangingDrop,
} from '../drill360';
import {
  computeBroadcastAlerts,
  computeBroadcastDramaScore,
  hasEvalSwingAutoExpired,
} from '../liveBroadcasts';
import {
  accumulateActiveThinkInterval,
  AFK_CAP_MS,
  computeExactFsrsIntervalDays,
  computeFsrsRetrievability,
  computeReferenceThinkSec,
  createEmptyFsrsCard,
  DEFAULT_FSRS6_WEIGHTS,
  evaluateChessAutoGrade,
  memoryStateFromSm2,
  sanitizeTargetRetention,
  scheduleFsrsReview,
} from '../repertoireFsrs';
import {
  migrateSrsStoreToFsrs6,
  recordFsrsSrsReview,
  type SrsProgressStore,
} from '../repertoireSrs';

describe('Shamata v2.1 Deel 1 — FSRS-6 Engine, Safe SM-2 Migration, Auto-Grading & 360 Drill', () => {
  it('matches all 21 official FSRS-6 default parameters and satisfies R(S, S) === 0.90', () => {
    expect(DEFAULT_FSRS6_WEIGHTS).toHaveLength(21);
    expect(DEFAULT_FSRS6_WEIGHTS[0]).toBeCloseTo(0.212, 4);
    expect(DEFAULT_FSRS6_WEIGHTS[4]).toBeCloseTo(6.4133, 4);
    expect(DEFAULT_FSRS6_WEIGHTS[8]).toBeCloseTo(1.8722, 4);
    expect(DEFAULT_FSRS6_WEIGHTS[9]).toBeCloseTo(0.1666, 4);
    expect(DEFAULT_FSRS6_WEIGHTS[10]).toBeCloseTo(0.796, 4);
    expect(DEFAULT_FSRS6_WEIGHTS[20]).toBeCloseTo(0.1542, 4);

    for (const s of [1, 6, 30, 90, 180]) {
      expect(computeFsrsRetrievability(s, s)).toBeCloseTo(0.9, 5);
      expect(computeExactFsrsIntervalDays(s, 0.9)).toBeCloseTo(s, 4);
    }

    // Target retention presets & >0.96 workload cap
    expect(sanitizeTargetRetention(0.85)).toEqual({ retention: 0.85, blockedAboveCap: false });
    expect(sanitizeTargetRetention(0.9)).toEqual({ retention: 0.9, blockedAboveCap: false });
    expect(sanitizeTargetRetention(0.94)).toEqual({ retention: 0.94, blockedAboveCap: false });
    expect(sanitizeTargetRetention(0.97)).toEqual({ retention: 0.96, blockedAboveCap: true });
  });

  it('passes golden-vector test for memoryStateFromSm2 across all 6 table rows (tolerance <= 0.02), new cards, extreme inputs, and non-rescheduling store migration', () => {
    // Brand-new card (reps = 0) -> no memoryStateFromSm2 applied
    const newMem = memoryStateFromSm2({ easeFactor: 2.5, intervalDays: 0, repetitions: 0 });
    expect(newMem.isNew).toBe(true);
    expect(newMem.stability).toBe(0);

    const goldenRows = [
      { ef: 1.3, interval: 1, expectedS: 1.0, expectedD: 10.0 },
      { ef: 1.7, interval: 6, expectedS: 6.0, expectedD: 9.25 },
      { ef: 2.5, interval: 6, expectedS: 6.0, expectedD: 7.25 },
      { ef: 2.5, interval: 30, expectedS: 30.0, expectedD: 6.09 },
      { ef: 2.8, interval: 90, expectedS: 90.0, expectedD: 3.93 },
      { ef: 3.0, interval: 180, expectedS: 180.0, expectedD: 2.18 },
    ];

    for (const row of goldenRows) {
      const res = memoryStateFromSm2({
        easeFactor: row.ef,
        intervalDays: row.interval,
        repetitions: 3,
      });
      expect(res.isNew).toBe(false);
      expect(Math.abs(res.stability - row.expectedS)).toBeLessThanOrEqual(0.02);
      expect(Math.abs(res.difficulty - row.expectedD)).toBeLessThanOrEqual(0.02);
    }

    // Extreme adversarial inputs never produce NaN or Infinity
    for (const bad of [
      { easeFactor: 1.0, intervalDays: 0, repetitions: 1 },
      { easeFactor: 4.0, intervalDays: 999999, repetitions: 5 },
      { easeFactor: Number.NaN, intervalDays: -10, repetitions: 2 },
      { easeFactor: Number.POSITIVE_INFINITY, intervalDays: Number.NaN, repetitions: 1 },
    ]) {
      const m = memoryStateFromSm2(bad);
      expect(Number.isFinite(m.stability)).toBe(true);
      expect(Number.isFinite(m.difficulty)).toBe(true);
      expect(m.stability).toBeGreaterThanOrEqual(0.001);
      expect(m.stability).toBeLessThanOrEqual(36500);
      expect(m.difficulty).toBeGreaterThanOrEqual(1);
      expect(m.difficulty).toBeLessThanOrEqual(10);
    }

    // Safe store migration preserves exact dueAt and tx::side::epd transposition keys
    const fixedDue = 1_798_000_000_000;
    const legacyStore: SrsProgressStore = {
      'tx::w::rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': {
        cardKey: 'tx::w::rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -',
        intervalDays: 30,
        easeFactor: 2.5,
        repetitions: 4,
        lapses: 1,
        dueAt: fixedDue,
        lastReviewedAt: fixedDue - 30 * 86400000,
      },
      'tx::b::unseen': {
        cardKey: 'tx::b::unseen',
        intervalDays: 0,
        easeFactor: 2.3,
        repetitions: 0,
        lapses: 0,
        dueAt: fixedDue + 5000,
      },
    };

    const migrated = migrateSrsStoreToFsrs6(legacyStore, fixedDue);
    expect(migrated.hadLegacySm2Cards).toBe(true);
    expect(migrated.migratedCount).toBe(2);
    const matureCard =
      migrated.store['tx::w::rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -'];
    expect(matureCard.dueAt).toBe(fixedDue);
    expect(matureCard.fsrs?.schemaVersion).toBe(2);
    expect(matureCard.fsrs?.state).toBe('review');
    expect(matureCard.fsrs?.stability).toBeCloseTo(30, 2);
    expect(matureCard.fsrs?.difficulty).toBeCloseTo(6.09, 2);

    const newCard = migrated.store['tx::b::unseen'];
    expect(newCard.fsrs?.state).toBe('new');
    expect(newCard.dueAt).toBe(fixedDue + 5000);
  });

  it('passes all 14 deterministic chess auto-grading matrix scenarios & override rollback', () => {
    // 1 & 2: Complexity-adjusted reference think time examples from Spec §1.1.B.2
    expect(computeReferenceThinkSec(15, 6)).toBeCloseTo(3.4, 2);
    expect(computeReferenceThinkSec(80, 18)).toBeCloseTo(8.5, 2);

    // 3: AFK cap helper caps 120s jump to 35s and flags wasAfk
    const afkAcc = accumulateActiveThinkInterval(1200, false, 120_000, true);
    expect(afkAcc.activeThinkMs).toBe(1200 + AFK_CAP_MS);
    expect(afkAcc.wasAfk).toBe(true);

    const newCard = createEmptyFsrsCard('tx::w::epd1', 1_000_000);
    const matureCard = scheduleFsrsReview(newCard, 3, { nowMs: 1_000_000 });
    expect(matureCard.reps).toBe(1);

    // 4: AFK slow think time NEVER downgrades to Hard -> Good (3)
    const dAfk = evaluateChessAutoGrade({
      card: matureCard,
      wrongAttempts: 0,
      hintLevel: 0,
      answerRevealed: false,
      activeThinkMs: 120_000,
      wasAfk: true,
      sharpness: 20,
      ply: 8,
    });
    expect(dAfk).toMatchObject({ action: 'grade', rating: 3, reasonCode: 'standard_recall' });

    // 5: Brand-new card answered in 0.8s -> Good (3), NEVER Easy (4)
    const dNewFast = evaluateChessAutoGrade({
      card: newCard,
      wrongAttempts: 0,
      hintLevel: 0,
      answerRevealed: false,
      activeThinkMs: 800,
      wasAfk: false,
      sharpness: 15,
      ply: 6,
    });
    expect(dNewFast).toMatchObject({ action: 'grade', rating: 3, reasonCode: 'standard_recall' });

    // 6: Mature card (reps >= 1) answered in 0.8s (<= 0.55 * 3.4s = 1.87s) -> Easy (4)
    const dMatureFast = evaluateChessAutoGrade({
      card: matureCard,
      wrongAttempts: 0,
      hintLevel: 0,
      answerRevealed: false,
      activeThinkMs: 800,
      wasAfk: false,
      sharpness: 15,
      ply: 6,
    });
    expect(dMatureFast).toMatchObject({ action: 'grade', rating: 4, reasonCode: 'fast_recall' });

    // 7: Good non-repertoire alternative (deltaWin = 1.8 <= 2.5, opp_gap = 40 < 120) -> free retry
    const dGoodAlt = evaluateChessAutoGrade({
      card: matureCard,
      wrongAttempts: 0,
      hintLevel: 0,
      answerRevealed: false,
      activeThinkMs: 2500,
      wasAfk: false,
      sharpness: 30,
      ply: 10,
      playedAlternativeDeltaWinPct: 1.8,
      oppGapCp: 40,
    });
    expect(dGoodAlt).toMatchObject({
      action: 'retry_good_alternative',
      reasonCode: 'good_alt_free_retry',
    });

    // 8: Alternative in sharp opponent trap (opp_gap = 150 >= 120) with wrongAttempts=1 -> Again (1)
    const dTrapAlt = evaluateChessAutoGrade({
      card: matureCard,
      wrongAttempts: 1,
      hintLevel: 0,
      answerRevealed: false,
      activeThinkMs: 2500,
      wasAfk: false,
      sharpness: 75,
      ply: 14,
      playedAlternativeDeltaWinPct: 1.8,
      oppGapCp: 150,
    });
    expect(dTrapAlt).toMatchObject({ action: 'grade', rating: 1, reasonCode: 'wrong_move' });

    // 9: Second alternative after free retry already used -> grades normally (wrongAttempts=1 -> Again)
    const dSecondAlt = evaluateChessAutoGrade({
      card: matureCard,
      wrongAttempts: 1,
      hintLevel: 0,
      answerRevealed: false,
      activeThinkMs: 3000,
      wasAfk: false,
      sharpness: 30,
      ply: 10,
      playedAlternativeDeltaWinPct: 1.2,
      oppGapCp: 20,
      alreadyUsedFreeAlternativeRetry: true,
    });
    expect(dSecondAlt.rating).toBe(1);

    // 10: wrongAttempts = 1 -> strictly Again (1) even if answered fast
    expect(
      evaluateChessAutoGrade({
        card: matureCard,
        wrongAttempts: 1,
        hintLevel: 0,
        answerRevealed: false,
        activeThinkMs: 900,
        wasAfk: false,
        sharpness: 20,
        ply: 6,
      }).rating
    ).toBe(1);

    // 11: answerRevealed = true -> strictly Again (1)
    expect(
      evaluateChessAutoGrade({
        card: matureCard,
        wrongAttempts: 0,
        hintLevel: 0,
        answerRevealed: true,
        activeThinkMs: 1500,
        wasAfk: false,
        sharpness: 20,
        ply: 6,
      }).rating
    ).toBe(1);

    // 12: hintLevel = 2 (target square shown) -> strictly Again (1)
    expect(
      evaluateChessAutoGrade({
        card: matureCard,
        wrongAttempts: 0,
        hintLevel: 2,
        answerRevealed: false,
        activeThinkMs: 1500,
        wasAfk: false,
        sharpness: 20,
        ply: 6,
      }).rating
    ).toBe(1);

    // 13: hintLevel = 1 (piece/concept hint) with 0 wrong attempts -> Hard (2)
    expect(
      evaluateChessAutoGrade({
        card: matureCard,
        wrongAttempts: 0,
        hintLevel: 1,
        answerRevealed: false,
        activeThinkMs: 1500,
        wasAfk: false,
        sharpness: 20,
        ply: 6,
      })
    ).toMatchObject({ action: 'grade', rating: 2, reasonCode: 'hint_used' });

    // 14: Slow recall (!wasAfk && activeThinkSec > 2.2 * 3.4s = 7.48s) -> Hard (2)
    expect(
      evaluateChessAutoGrade({
        card: matureCard,
        wrongAttempts: 0,
        hintLevel: 0,
        answerRevealed: false,
        activeThinkMs: 9200,
        wasAfk: false,
        sharpness: 15,
        ply: 6,
      })
    ).toMatchObject({ action: 'grade', rating: 2, reasonCode: 'slow_recall' });

    // 1-click Override replaces auto-grade cleanly from pre-review snapshot without double-counting reps
    let store: SrsProgressStore = {};
    store = recordFsrsSrsReview(store, 'tx::w::override', 3, { nowMs: 10_000 });
    const snapBeforeSecond = store['tx::w::override'];
    store = recordFsrsSrsReview(store, 'tx::w::override', 4, {
      nowMs: 10_000 + 3 * 86400000,
      previousEntrySnapshot: snapBeforeSecond,
    });
    const easyInterval = store['tx::w::override'].intervalDays;
    store = recordFsrsSrsReview(store, 'tx::w::override', 2, {
      nowMs: 10_000 + 3 * 86400000,
      previousEntrySnapshot: snapBeforeSecond,
    });
    expect(store['tx::w::override'].fsrs?.reps).toBe(2);
    expect(store['tx::w::override'].intervalDays).toBeLessThan(easyInterval);
  });

  it('keeps quiet_control share strictly between 20% and 30% across 100 sessions of 12 cards and filters trivial 1-ply drops', () => {
    for (let s = 1; s <= 100; s++) {
      const session = build360DrillSession([], 12, s * 7919);
      expect(session).toHaveLength(12);
      const quietCount = session.filter((c) => c.kind === 'quiet_control').length;
      const ratio = quietCount / session.length;
      expect(ratio).toBeGreaterThanOrEqual(0.2);
      expect(ratio).toBeLessThanOrEqual(0.3);
    }

    // Trivial 1-ply hanging queen drop (1. e4 e5 2. Qh5 Nc6 3. Qg6?? hxg6) -> true
    expect(
      isTrivialOnePlyHangingDrop(
        'r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3',
        'h5g6'
      )
    ).toBe(true);

    // Non-trivial positional/tactical blunder (back-rank 18. b3?? allowing ...Rxd1#) -> false (eligible for Blunder Preventer!)
    expect(
      isTrivialOnePlyHangingDrop(
        '3r2k1/pp3ppp/2n1b3/8/2P5/4BN2/PP3PPP/3R2K1 w - - 0 18',
        'b2b3'
      )
    ).toBe(false);

    // Deterministic EPD-hash shuffling & quiet_solid evaluation
    const pair1 = deterministicChoicePair(
      '3r2k1/pp3ppp/2n1b3/8/2P5/4BN2/PP3PPP/3R2K1 w - - 0 18',
      'd1d8',
      'b2b3'
    );
    const pair2 = deterministicChoicePair(
      '3r2k1/pp3ppp/2n1b3/8/2P5/4BN2/PP3PPP/3R2K1 w - - 9 42',
      'd1d8',
      'b2b3'
    );
    expect(pair1).toEqual(pair2);

    const sampleSession = build360DrillSession([], 12, 42);
    const quietCard = sampleSession.find((c) => c.kind === 'quiet_control')!;
    expect(evaluateDrill360Attempt(quietCard, 'quiet_solid').correct).toBe(true);
    expect(evaluateDrill360Attempt(quietCard, quietCard.acceptedMovesUci[0]).correct).toBe(true);
  });

  it('computes NOC composite Drama scores and auto-expires old or recovered broadcast swing alerts', () => {
    const highDrama = computeBroadcastDramaScore({
      deltaWinPct: 38,
      sharpness: 82,
      clockSeconds: 35,
    });
    const lowDrama = computeBroadcastDramaScore({
      deltaWinPct: 14,
      sharpness: 22,
      clockSeconds: 2400,
    });
    expect(highDrama).toBeGreaterThan(lowDrama);
    expect(highDrama).toBeGreaterThanOrEqual(70);

    // Recovered swing auto-expires: blundered from +0.20 to -2.20 on ply 4, opponent blundered back to +0.15 on ply 5
    const recoveredNodes = [
      { ply: 3, cp: 20 },
      { ply: 4, cp: -220 },
      { ply: 5, cp: 15 },
    ];
    expect(hasEvalSwingAutoExpired(recoveredNodes, 20, -220, 4, 5, 6)).toBe(true);

    // Stale swing (> 6 plies old) auto-expires in computeBroadcastAlerts
    const stalePgn = [
      '[Event "NOC"]',
      '[White "GM A"]',
      '[Black "GM B"]',
      '[Result "*"]',
      '',
      '1. e4 { [%eval 0.20] } 1... e5 { [%eval 2.50] } 2. Nf3 { [%eval 2.52] } 2... Nc6 { [%eval 2.48] } 3. Bc4 { [%eval 2.50] } 3... Bc5 { [%eval 2.51] } 4. c3 { [%eval 2.49] } 4... Nf6 { [%eval 2.50] } *',
    ].join('\n');
    const alerts = computeBroadcastAlerts([
      { id: 'stale-1', white: 'GM A', black: 'GM B', result: '*', pgn: stalePgn },
    ]);
    expect(alerts).toHaveLength(0);
  });
});
