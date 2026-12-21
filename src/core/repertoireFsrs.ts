/**
 * Zero-dependency FSRS-6 (21-parameter) spaced-repetition & chess auto-grading engine.
 *
 * Validated against official FSRS-6 / ts-fsrs@5.4.2 default weights and golden vectors,
 * including safe SM-2 -> FSRS-6 memory-state conversion without bulk dueAt rescheduling.
 */

export type FsrsRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export type FsrsLearningState = 'new' | 'learning' | 'review' | 'relearning';

export interface FsrsCardState {
  key: string; // tx::w::epd or tx::b::epd (or legacy chapterId|epd)
  schemaVersion: 2;
  stability: number; // days, [0.001..36500] (0 when state === 'new')
  difficulty: number; // [1..10] (0 when state === 'new')
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: FsrsLearningState;
  dueAt: number; // epoch ms
  lastReviewAt: number | null;
  migratedFromSm2?: {
    easeFactor: number;
    intervalDays: number;
    migratedAt: number;
  };
}

export interface AutoGradeInput {
  card: FsrsCardState;
  wrongAttempts: number;
  hintLevel: 0 | 1 | 2; // 0=none, 1=piece/concept, 2=target square
  answerRevealed: boolean;
  activeThinkMs: number;
  wasAfk: boolean;
  sharpness: number; // 0..100 from SHAMATA_JSON (fallback ~35)
  ply: number;
  playedAlternativeDeltaWinPct?: number; // defined when user played a non-repertoire legal move
  oppGapCp?: number;
  alreadyUsedFreeAlternativeRetry?: boolean;
}

export interface AutoGradeDecision {
  action: 'retry_good_alternative' | 'grade';
  rating?: FsrsRating;
  referenceThinkSec: number;
  reasonCode:
    | 'wrong_move'
    | 'hint_used'
    | 'slow_recall'
    | 'fast_recall'
    | 'standard_recall'
    | 'good_alt_free_retry';
}

export type ChapterRetentionPreset = 0.85 | 0.9 | 0.94;

export interface RetentionValidationResult {
  retention: number;
  blockedAboveCap: boolean;
}

/**
 * Official 21 FSRS-6 default parameters (w0..w20), matching ts-fsrs@5.4.2.
 */
export const DEFAULT_FSRS6_WEIGHTS: readonly number[] = [
  0.212, // w0: S0(Again)
  1.2931, // w1: S0(Hard)
  2.3065, // w2: S0(Good)
  8.2956, // w3: S0(Easy)
  6.4133, // w4: D0(Again) base
  0.8334, // w5: D0 exponent
  3.0194, // w6: difficulty delta
  0.001, // w7: mean reversion weight
  1.8722, // w8: recall stability growth base
  0.1666, // w9: stability saturation power
  0.796, // w10: retrievability gain factor
  1.4835, // w11: forget stability base
  0.0614, // w12: forget difficulty power
  0.2629, // w13: forget stability power
  1.6483, // w14: forget retrievability factor
  0.6014, // w15: Hard penalty multiplier
  1.8729, // w16: Easy bonus multiplier
  0.5425, // w17: short-term stability exponent
  0.0912, // w18: short-term grade offset
  0.0658, // w19: short-term stability decay
  0.1542, // w20: trainable forgetting curve decay
] as const;

export const FSRS_MIN_STABILITY = 0.001;
export const FSRS_MAX_STABILITY = 36500;
export const FSRS_MIN_DIFFICULTY = 1;
export const FSRS_MAX_DIFFICULTY = 10;
export const FSRS_DEFAULT_RETENTION: ChapterRetentionPreset = 0.9;
export const FSRS_MAX_ALLOWED_RETENTION = 0.96;
export const AFK_CAP_MS = 35000;

const DAY_MS = 24 * 60 * 60 * 1000;
const LEARNING_AGAIN_DELAY_MS = 5 * 60 * 1000; // 5 minutes

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function clampStability(s: number): number {
  return clamp(s, FSRS_MIN_STABILITY, FSRS_MAX_STABILITY);
}

export function clampDifficulty(d: number): number {
  return clamp(d, FSRS_MIN_DIFFICULTY, FSRS_MAX_DIFFICULTY);
}

/**
 * Validates and clamps chapter target retention.
 * Blocks > 0.96 with `blockedAboveCap: true` because 0.97+ more than doubles daily review load (2.02x).
 */
export function sanitizeTargetRetention(raw?: number | null): RetentionValidationResult {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return { retention: FSRS_DEFAULT_RETENTION, blockedAboveCap: false };
  }
  if (raw > FSRS_MAX_ALLOWED_RETENTION) {
    return { retention: FSRS_MAX_ALLOWED_RETENTION, blockedAboveCap: true };
  }
  return { retention: clamp(raw, 0.7, FSRS_MAX_ALLOWED_RETENTION), blockedAboveCap: false };
}

/**
 * FSRS-6 forgetting curve factor: 0.9^(-1 / w20) - 1 (~0.980346 for w20 = 0.1542).
 */
export function computeFsrsFactor(w20 = DEFAULT_FSRS6_WEIGHTS[20]): number {
  const safeDecay = clamp(w20, 0.01, 2.0);
  return Math.pow(0.9, -1 / safeDecay) - 1;
}

/**
 * FSRS-6 power-law retrievability R(t, S) in [0..1].
 */
export function computeFsrsRetrievability(
  elapsedDays: number,
  stability: number,
  w20 = DEFAULT_FSRS6_WEIGHTS[20]
): number {
  if (!Number.isFinite(stability) || stability <= 0) return 0;
  const safeT = Math.max(0, Number.isFinite(elapsedDays) ? elapsedDays : 0);
  const safeS = clampStability(stability);
  const factor = computeFsrsFactor(w20);
  return clamp(Math.pow(1 + (factor * safeT) / safeS, -w20), 0, 1);
}

/**
 * Exact (unrounded) FSRS-6 interval I(S, r) in days where R(I, S) === r.
 */
export function computeExactFsrsIntervalDays(
  stability: number,
  requestRetention: number = FSRS_DEFAULT_RETENTION,
  w20 = DEFAULT_FSRS6_WEIGHTS[20]
): number {
  const safeS = clampStability(stability);
  const { retention } = sanitizeTargetRetention(requestRetention);
  const factor = computeFsrsFactor(w20);
  const raw = (safeS / factor) * (Math.pow(retention, -1 / w20) - 1);
  return clamp(raw, FSRS_MIN_STABILITY, FSRS_MAX_STABILITY);
}

/**
 * Scheduled integer day interval in [1..36500] for review cards.
 */
export function computeNextFsrsScheduledDays(
  stability: number,
  requestRetention: number = FSRS_DEFAULT_RETENTION,
  w20 = DEFAULT_FSRS6_WEIGHTS[20]
): number {
  return clamp(
    Math.round(computeExactFsrsIntervalDays(stability, requestRetention, w20)),
    1,
    FSRS_MAX_STABILITY
  );
}

export function createEmptyFsrsCard(key: string, nowMs = Date.now()): FsrsCardState {
  return {
    key,
    schemaVersion: 2,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: nowMs,
    lastReviewAt: null,
  };
}

function initDifficulty(rating: FsrsRating, w = DEFAULT_FSRS6_WEIGHTS): number {
  return clampDifficulty(w[4] - Math.exp(w[5] * (rating - 1)) + 1);
}

function initStability(rating: FsrsRating, w = DEFAULT_FSRS6_WEIGHTS): number {
  return clampStability(w[rating - 1]);
}

function nextDifficulty(d: number, rating: FsrsRating, w = DEFAULT_FSRS6_WEIGHTS): number {
  const deltaD = -w[6] * (rating - 3);
  const linearDamped = d + (deltaD * (10 - d)) / 9;
  const targetEasyD0 = initDifficulty(4, w);
  const reverted = w[7] * targetEasyD0 + (1 - w[7]) * linearDamped;
  return clampDifficulty(reverted);
}

function shortTermStability(s: number, rating: FsrsRating, w = DEFAULT_FSRS6_WEIGHTS): number {
  const safeS = clampStability(s);
  let sinc = Math.exp(w[17] * (rating - 3 + w[18])) * Math.pow(safeS, -w[19]);
  if (rating >= 3) {
    sinc = Math.max(sinc, 1);
  }
  return clampStability(safeS * sinc);
}

function nextRecallStability(
  d: number,
  s: number,
  r: number,
  rating: FsrsRating,
  w = DEFAULT_FSRS6_WEIGHTS
): number {
  const safeD = clampDifficulty(d);
  const safeS = clampStability(s);
  const safeR = clamp(r, 0, 1);
  const hardPenalty = rating === 2 ? w[15] : 1;
  const easyBonus = rating === 4 ? w[16] : 1;
  const growth =
    1 +
    Math.exp(w[8]) *
      (11 - safeD) *
      Math.pow(safeS, -w[9]) *
      (Math.exp((1 - safeR) * w[10]) - 1) *
      hardPenalty *
      easyBonus;
  return clampStability(safeS * growth);
}

function nextForgetStability(
  d: number,
  s: number,
  r: number,
  w = DEFAULT_FSRS6_WEIGHTS
): number {
  const safeD = clampDifficulty(d);
  const safeS = clampStability(s);
  const safeR = clamp(r, 0, 1);
  const sf =
    w[11] *
    Math.pow(safeD, -w[12]) *
    (Math.pow(safeS + 1, w[13]) - 1) *
    Math.exp((1 - safeR) * w[14]);
  return clampStability(Math.min(safeS, sf));
}

/**
 * Schedules a single FSRS-6 review transition and returns the updated FsrsCardState.
 */
export function scheduleFsrsReview(
  card: FsrsCardState,
  rating: FsrsRating,
  options?: {
    requestRetention?: number;
    nowMs?: number;
    weights?: readonly number[];
  }
): FsrsCardState {
  const nowMs = options?.nowMs ?? Date.now();
  const w = options?.weights ?? DEFAULT_FSRS6_WEIGHTS;
  const { retention } = sanitizeTargetRetention(options?.requestRetention);

  const isBrandNew = card.state === 'new' || card.reps === 0 || card.stability <= 0;
  const elapsedDays =
    !isBrandNew && card.lastReviewAt !== null
      ? Math.max(0, (nowMs - card.lastReviewAt) / DAY_MS)
      : 0;

  // 1. First-time review of a brand-new card
  if (isBrandNew) {
    const s0 = initStability(rating, w);
    const d0 = initDifficulty(rating, w);
    if (rating === 1) {
      return {
        ...card,
        schemaVersion: 2,
        stability: s0,
        difficulty: d0,
        elapsedDays: 0,
        scheduledDays: 0,
        reps: 1,
        lapses: card.lapses + 1,
        state: 'learning',
        dueAt: nowMs,
        lastReviewAt: nowMs,
      };
    }
    const scheduledDays = computeNextFsrsScheduledDays(s0, retention, w[20]);
    return {
      ...card,
      schemaVersion: 2,
      stability: s0,
      difficulty: d0,
      elapsedDays: 0,
      scheduledDays,
      reps: 1,
      lapses: card.lapses,
      state: 'review',
      dueAt: nowMs + scheduledDays * DAY_MS,
      lastReviewAt: nowMs,
    };
  }

  // 2. Existing card transition
  const prevS = clampStability(card.stability);
  const prevD = clampDifficulty(card.difficulty);
  const nextD = nextDifficulty(prevD, rating, w);
  const r = computeFsrsRetrievability(elapsedDays, prevS, w[20]);

  if (rating === 1) {
    const isSameDay = elapsedDays < 1 && (card.state === 'learning' || card.state === 'relearning');
    const nextS = isSameDay
      ? shortTermStability(prevS, 1, w)
      : nextForgetStability(prevD, prevS, r, w);
    const nextLapses = card.lapses + 1;
    const nextState: FsrsLearningState = card.state === 'learning' ? 'learning' : 'relearning';
    return {
      ...card,
      schemaVersion: 2,
      stability: nextS,
      difficulty: nextD,
      elapsedDays,
      scheduledDays: 0,
      reps: card.reps + 1,
      lapses: nextLapses,
      state: nextState,
      dueAt: nowMs,
      lastReviewAt: nowMs,
    };
  }

  const useShortTerm =
    elapsedDays < 1 && (card.state === 'learning' || card.state === 'relearning');
  const nextS = useShortTerm
    ? shortTermStability(prevS, rating, w)
    : nextRecallStability(prevD, prevS, r, rating, w);
  const scheduledDays = computeNextFsrsScheduledDays(nextS, retention, w[20]);

  return {
    ...card,
    schemaVersion: 2,
    stability: nextS,
    difficulty: nextD,
    elapsedDays,
    scheduledDays,
    reps: card.reps + 1,
    lapses: card.lapses,
    state: 'review',
    dueAt: nowMs + scheduledDays * DAY_MS,
    lastReviewAt: nowMs,
  };
}

/**
 * Converts legacy SM-2 state (easeFactor, intervalDays) into FSRS-6 (stability, difficulty)
 * using the analytical FSRS-6 inverse recall-growth formula at sm2_retention = 0.90.
 */
export function memoryStateFromSm2(
  params: {
    easeFactor: number;
    intervalDays: number;
    repetitions?: number;
  },
  w = DEFAULT_FSRS6_WEIGHTS
): { stability: number; difficulty: number; isNew: boolean } {
  const reps = typeof params.repetitions === 'number' && Number.isFinite(params.repetitions)
    ? Math.max(0, Math.floor(params.repetitions))
    : 1;
  if (reps === 0) {
    return { stability: 0, difficulty: 0, isNew: true };
  }

  const safeInterval = Number.isFinite(params.intervalDays) ? params.intervalDays : 0;
  const safeEf = Number.isFinite(params.easeFactor) ? params.easeFactor : 2.3;

  const s0 = clampStability(Math.max(safeInterval, FSRS_MIN_STABILITY));
  const denom =
    Math.exp(w[8]) * Math.pow(s0, -w[9]) * (Math.exp(0.1 * w[10]) - 1);
  const rawD = denom > 0 ? 11 - (safeEf - 1) / denom : FSRS_MAX_DIFFICULTY;
  const d0 = clampDifficulty(rawD);

  return {
    stability: s0,
    difficulty: d0,
    isNew: false,
  };
}

/**
 *Migrates a single legacy SM-2 card record into an FsrsCardState WITHOUT mutating its existing dueAt.
 */
export function migrateSm2CardToFsrs(
  legacy: {
    cardKey: string;
    intervalDays: number;
    easeFactor: number;
    repetitions: number;
    lapses: number;
    dueAt: number;
    lastReviewedAt?: number;
  },
  migratedAt = Date.now(),
  w = DEFAULT_FSRS6_WEIGHTS
): FsrsCardState {
  const reps = Number.isFinite(legacy.repetitions) ? Math.max(0, Math.floor(legacy.repetitions)) : 0;
  const lapses = Number.isFinite(legacy.lapses) ? Math.max(0, Math.floor(legacy.lapses)) : 0;
  const preservedDueAt = Number.isFinite(legacy.dueAt) ? legacy.dueAt : migratedAt;
  const lastReviewAt =
    typeof legacy.lastReviewedAt === 'number' && Number.isFinite(legacy.lastReviewedAt)
      ? legacy.lastReviewedAt
      : null;

  if (reps === 0 && lapses === 0) {
    const empty = createEmptyFsrsCard(legacy.cardKey, preservedDueAt);
    return {
      ...empty,
      dueAt: preservedDueAt,
      lastReviewAt,
    };
  }

  if (reps === 0 && lapses > 0) {
    // Previously lapsed SM-2 card waiting for relearning: keep high difficulty, short stability, and exact dueAt
    const mem = memoryStateFromSm2(
      { easeFactor: legacy.easeFactor, intervalDays: Math.max(1, legacy.intervalDays || 1), repetitions: 1 },
      w
    );
    return {
      key: legacy.cardKey,
      schemaVersion: 2,
      stability: initStability(1, w),
      difficulty: mem.difficulty,
      elapsedDays: 0,
      scheduledDays: 0,
      reps: 0,
      lapses,
      state: 'relearning',
      dueAt: preservedDueAt,
      lastReviewAt,
      migratedFromSm2: {
        easeFactor: Number.isFinite(legacy.easeFactor) ? legacy.easeFactor : 2.3,
        intervalDays: Number.isFinite(legacy.intervalDays) ? legacy.intervalDays : 0,
        migratedAt,
      },
    };
  }

  const mem = memoryStateFromSm2(
    {
      easeFactor: legacy.easeFactor,
      intervalDays: legacy.intervalDays,
      repetitions: reps,
    },
    w
  );

  const safeInterval = Number.isFinite(legacy.intervalDays) ? Math.max(0, legacy.intervalDays) : 0;
  return {
    key: legacy.cardKey,
    schemaVersion: 2,
    stability: mem.stability,
    difficulty: mem.difficulty,
    elapsedDays:
      lastReviewAt !== null ? Math.max(0, (migratedAt - lastReviewAt) / DAY_MS) : safeInterval,
    scheduledDays: safeInterval,
    reps,
    lapses,
    state: 'review',
    dueAt: preservedDueAt, // Strict rule: never bulk-reschedule existing dueAt timestamps!
    lastReviewAt,
    migratedFromSm2: {
      easeFactor: Number.isFinite(legacy.easeFactor) ? legacy.easeFactor : 2.3,
      intervalDays: safeInterval,
      migratedAt,
    },
  };
}

/**
 * Complexity-adjusted reference think time T_ref (in seconds) in [2.5 .. 12.0].
 * T_ref(sharpness, ply) = clamp(2.5 + 0.06 * sharpness + 0.12 * max(0, ply - 8), 2.5, 12.0)
 */
export function computeReferenceThinkSec(sharpness: number, ply: number): number {
  const safeSharpness = clamp(Number.isFinite(sharpness) ? sharpness : 35, 0, 100);
  const safePly = Math.max(0, Number.isFinite(ply) ? ply : 0);
  const raw = 2.5 + 0.06 * safeSharpness + 0.12 * Math.max(0, safePly - 8);
  return clamp(Number(raw.toFixed(3)), 2.5, 12.0);
}

/**
 * Caps a single inactive pointer/visibility gap at AFK_CAP_MS (35s) and flags `wasAfk`.
 */
export function accumulateActiveThinkInterval(
  prevActiveMs: number,
  prevWasAfk: boolean,
  deltaMs: number,
  isWindowVisibleAndFocused: boolean
): { activeThinkMs: number; wasAfk: boolean } {
  if (!isWindowVisibleAndFocused || !Number.isFinite(deltaMs) || deltaMs <= 0) {
    return {
      activeThinkMs: Math.max(0, prevActiveMs),
      wasAfk: prevWasAfk || !isWindowVisibleAndFocused,
    };
  }
  if (deltaMs > AFK_CAP_MS) {
    return {
      activeThinkMs: Math.max(0, prevActiveMs) + AFK_CAP_MS,
      wasAfk: true,
    };
  }
  return {
    activeThinkMs: Math.max(0, prevActiveMs) + deltaMs,
    wasAfk: prevWasAfk,
  };
}

/**
 * Deterministic chess auto-grading decision tree:
 *  - Good non-repertoire alternative (deltaWin% <= 2.5pp and opp_gap < 120, max once/card/session) -> free retry
 *  - Again (1): wrongAttempts >= 1 || answerRevealed || hintLevel >= 2
 *  - Hard  (2): wrongAttempts === 0 && (hintLevel === 1 || (!wasAfk && activeThinkSec > 2.2 * T_ref))
 *  - Easy  (4): wrongAttempts === 0 && hintLevel === 0 && !wasAfk && activeThinkSec <= 0.55 * T_ref && card.reps >= 1
 *  - Good  (3): all other clean recalls
 */
export function evaluateChessAutoGrade(input: AutoGradeInput): AutoGradeDecision {
  const referenceThinkSec = computeReferenceThinkSec(input.sharpness, input.ply);

  // Check good alternative move free retry before counting it as a wrong attempt
  if (
    typeof input.playedAlternativeDeltaWinPct === 'number' &&
    Number.isFinite(input.playedAlternativeDeltaWinPct)
  ) {
    const oppGap = typeof input.oppGapCp === 'number' && Number.isFinite(input.oppGapCp)
      ? input.oppGapCp
      : 0;
    if (
      !input.alreadyUsedFreeAlternativeRetry &&
      input.playedAlternativeDeltaWinPct <= 2.5 &&
      oppGap < 120
    ) {
      return {
        action: 'retry_good_alternative',
        referenceThinkSec,
        reasonCode: 'good_alt_free_retry',
      };
    }
  }

  const activeThinkSec = Math.max(0, (Number.isFinite(input.activeThinkMs) ? input.activeThinkMs : 0) / 1000);

  // 1. Again (1)
  if (input.wrongAttempts >= 1 || input.answerRevealed || input.hintLevel >= 2) {
    const reasonCode = input.hintLevel >= 2 && input.wrongAttempts === 0 && !input.answerRevealed
      ? 'hint_used'
      : 'wrong_move';
    return {
      action: 'grade',
      rating: 1,
      referenceThinkSec,
      reasonCode,
    };
  }

  // 2. Hard (2)
  if (input.hintLevel === 1) {
    return {
      action: 'grade',
      rating: 2,
      referenceThinkSec,
      reasonCode: 'hint_used',
    };
  }
  if (!input.wasAfk && activeThinkSec > 2.2 * referenceThinkSec) {
    return {
      action: 'grade',
      rating: 2,
      referenceThinkSec,
      reasonCode: 'slow_recall',
    };
  }

  // 3. Easy (4) — strictly blocked on brand-new cards (card.reps === 0) to prevent lucky-guess 8.3d jumps
  if (
    input.hintLevel === 0 &&
    !input.wasAfk &&
    activeThinkSec <= 0.55 * referenceThinkSec &&
    input.card.reps >= 1
  ) {
    return {
      action: 'grade',
      rating: 4,
      referenceThinkSec,
      reasonCode: 'fast_recall',
    };
  }

  // 4. Good (3)
  return {
    action: 'grade',
    rating: 3,
    referenceThinkSec,
    reasonCode: 'standard_recall',
  };
}
