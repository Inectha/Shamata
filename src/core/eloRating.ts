import type {
  AdaptiveEloOffset,
  BlunderCoachSensitivity,
  PieceColor,
  PlayerRatingLedger,
  RatingHistoryEntry,
} from '../types/chess';

export const MIN_RATED_PLIES = 8;
export const DEFAULT_INITIAL_ELO = 1500;
export const MIN_PLAYER_ELO = 400;
export const MAX_PLAYER_ELO = 3500;

export function clampPlayerElo(elo: number, fallback = DEFAULT_INITIAL_ELO): number {
  if (!Number.isFinite(elo)) return fallback;
  return Math.max(MIN_PLAYER_ELO, Math.min(MAX_PLAYER_ELO, Math.round(elo)));
}

export function createInitialRatingLedger(initialElo = DEFAULT_INITIAL_ELO): PlayerRatingLedger {
  const safeElo = clampPlayerElo(initialElo);
  return {
    currentElo: safeElo,
    peakElo: safeElo,
    ratedGamesCount: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    whiteWins: 0,
    whiteDraws: 0,
    whiteLosses: 0,
    blackWins: 0,
    blackDraws: 0,
    blackLosses: 0,
    streak: 0,
    history: [],
  };
}

export function parseRatingLedger(
  raw: string | null,
  fallbackInitialElo = DEFAULT_INITIAL_ELO
): PlayerRatingLedger {
  const fallback = createInitialRatingLedger(fallbackInitialElo);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerRatingLedger>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const currentElo = clampPlayerElo(Number(parsed.currentElo), fallback.currentElo);
    const peakElo = Math.max(
      currentElo,
      clampPlayerElo(Number(parsed.peakElo), currentElo)
    );
    const history: RatingHistoryEntry[] = Array.isArray(parsed.history)
      ? parsed.history
          .filter(
            (h): h is RatingHistoryEntry =>
              Boolean(h) &&
              typeof h === 'object' &&
              typeof h.opponentName === 'string' &&
              Number.isFinite(h.opponentElo) &&
              (h.playerColor === 'w' || h.playerColor === 'b') &&
              (h.result === 'win' || h.result === 'draw' || h.result === 'loss') &&
              Number.isFinite(h.eloBefore) &&
              Number.isFinite(h.eloAfter)
          )
          .slice(-200)
      : [];

    return {
      currentElo,
      peakElo,
      ratedGamesCount: Math.max(0, Math.floor(Number(parsed.ratedGamesCount) || history.length)),
      wins: Math.max(0, Math.floor(Number(parsed.wins) || 0)),
      draws: Math.max(0, Math.floor(Number(parsed.draws) || 0)),
      losses: Math.max(0, Math.floor(Number(parsed.losses) || 0)),
      whiteWins: Math.max(0, Math.floor(Number(parsed.whiteWins) || 0)),
      whiteDraws: Math.max(0, Math.floor(Number(parsed.whiteDraws) || 0)),
      whiteLosses: Math.max(0, Math.floor(Number(parsed.whiteLosses) || 0)),
      blackWins: Math.max(0, Math.floor(Number(parsed.blackWins) || 0)),
      blackDraws: Math.max(0, Math.floor(Number(parsed.blackDraws) || 0)),
      blackLosses: Math.max(0, Math.floor(Number(parsed.blackLosses) || 0)),
      streak: Math.trunc(Number(parsed.streak) || 0),
      history,
    };
  } catch {
    return fallback;
  }
}

export function isProvisionalRating(ratedGamesCount: number): boolean {
  return Math.max(0, Math.floor(ratedGamesCount)) < 10;
}

/**
 * Dynamic FIDE K-factor:
 * - First 10 rated games (provisional calibration): K = 40
 * - Games 10..29 below 2400 Elo: K = 24
 * - 30+ games below 2400 Elo: K = 20
 * - Master stability (>= 2400 Elo once provisional phase is finished): K = 10
 */
export function computeKFactor(ratedGamesCount: number, currentElo: number): number {
  const n = Math.max(0, Math.floor(ratedGamesCount));
  if (n < 10) return 40;
  if (currentElo >= 2400) return 10;
  if (n < 30) return 24;
  return 20;
}

/**
 * FIDE expected score with official 400-point rating difference cap.
 */
export function computeExpectedScore(playerElo: number, opponentElo: number): number {
  const diff = opponentElo - playerElo;
  const clampedDiff = Math.max(-400, Math.min(400, diff));
  return 1 / (1 + Math.pow(10, clampedDiff / 400));
}

export interface RecordRatedGameInput {
  id?: string;
  timestamp?: number;
  opponentName: string;
  opponentElo: number;
  playerColor: PieceColor;
  result: 'win' | 'draw' | 'loss';
  plies: number;
  /** True when the player used Blunder Coach / takebacks; tracks history without altering pure Elo. */
  assisted?: boolean;
}

export interface RatedGameUpdateResult {
  updatedLedger: PlayerRatingLedger;
  change: {
    before: number;
    after: number;
    delta: number;
    kFactor: number;
    provisional: boolean;
    assisted?: boolean;
  };
}

export function recordRatedGameResult(
  ledger: PlayerRatingLedger,
  input: RecordRatedGameInput
): RatedGameUpdateResult {
  const eloBefore = clampPlayerElo(ledger.currentElo);
  const opponentElo = clampPlayerElo(input.opponentElo, eloBefore);
  const provisional = isProvisionalRating(ledger.ratedGamesCount);

  if (input.assisted) {
    const entry: RatingHistoryEntry & { assisted?: boolean } = {
      id: input.id || `rg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: input.timestamp ?? Date.now(),
      opponentName: input.opponentName.trim() || 'UCI Engine',
      opponentElo,
      playerColor: input.playerColor,
      result: input.result,
      eloBefore,
      eloAfter: eloBefore,
      delta: 0,
      kFactor: 0,
      plies: Math.max(0, Math.floor(input.plies)),
      assisted: true,
    };

    return {
      updatedLedger: {
        ...ledger,
        history: [...ledger.history, entry].slice(-200),
      },
      change: {
        before: eloBefore,
        after: eloBefore,
        delta: 0,
        kFactor: 0,
        provisional,
        assisted: true,
      },
    };
  }

  const kFactor = computeKFactor(ledger.ratedGamesCount, eloBefore);
  const expected = computeExpectedScore(eloBefore, opponentElo);
  const actual = input.result === 'win' ? 1 : input.result === 'draw' ? 0.5 : 0;
  const rawDelta = Math.round(kFactor * (actual - expected));
  const eloAfter = clampPlayerElo(eloBefore + rawDelta);
  const delta = eloAfter - eloBefore;

  const isWhite = input.playerColor === 'w';
  const nextStreak =
    input.result === 'win'
      ? ledger.streak > 0
        ? ledger.streak + 1
        : 1
      : input.result === 'loss'
        ? ledger.streak < 0
          ? ledger.streak - 1
          : -1
        : 0;

  const entry: RatingHistoryEntry = {
    id: input.id || `rg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: input.timestamp ?? Date.now(),
    opponentName: input.opponentName.trim() || 'UCI Engine',
    opponentElo,
    playerColor: input.playerColor,
    result: input.result,
    eloBefore,
    eloAfter,
    delta,
    kFactor,
    plies: Math.max(0, Math.floor(input.plies)),
  };

  const updatedLedger: PlayerRatingLedger = {
    currentElo: eloAfter,
    peakElo: Math.max(ledger.peakElo, eloAfter),
    ratedGamesCount: ledger.ratedGamesCount + 1,
    wins: ledger.wins + (input.result === 'win' ? 1 : 0),
    draws: ledger.draws + (input.result === 'draw' ? 1 : 0),
    losses: ledger.losses + (input.result === 'loss' ? 1 : 0),
    whiteWins: ledger.whiteWins + (isWhite && input.result === 'win' ? 1 : 0),
    whiteDraws: ledger.whiteDraws + (isWhite && input.result === 'draw' ? 1 : 0),
    whiteLosses: ledger.whiteLosses + (isWhite && input.result === 'loss' ? 1 : 0),
    blackWins: ledger.blackWins + (!isWhite && input.result === 'win' ? 1 : 0),
    blackDraws: ledger.blackDraws + (!isWhite && input.result === 'draw' ? 1 : 0),
    blackLosses: ledger.blackLosses + (!isWhite && input.result === 'loss' ? 1 : 0),
    streak: nextStreak,
    history: [...ledger.history, entry].slice(-200),
  };

  return {
    updatedLedger,
    change: {
      before: eloBefore,
      after: eloAfter,
      delta,
      kFactor,
      provisional,
    },
  };
}

/**
 * Computes the adaptive sparring opponent target Elo from the player's current rating.
 */
export function computeAdaptiveTargetElo(
  currentElo: number,
  offset: AdaptiveEloOffset = 0,
  minElo = 800,
  maxElo = 3000
): number {
  const target = Math.round(currentElo + offset);
  return Math.max(minElo, Math.min(maxElo, target));
}

/**
 * Converts normalized White-perspective scoreCp / scoreMate into bounded White centipawns.
 */
export function normalizedScoreToWhiteCp(
  scoreCp: number | null | undefined,
  scoreMate: number | null | undefined
): number | null {
  if (typeof scoreMate === 'number' && Number.isFinite(scoreMate)) {
    if (scoreMate === 0) return 0;
    const sign = scoreMate > 0 ? 1 : -1;
    const dist = Math.min(30, Math.abs(scoreMate));
    return sign * (2500 - dist * 30);
  }
  if (typeof scoreCp === 'number' && Number.isFinite(scoreCp)) {
    return Math.max(-2000, Math.min(2000, Math.round(scoreCp)));
  }
  return null;
}

/**
 * Blunder Coach detector:
 * Evaluates whether the human's move dropped evaluation beyond the selected coaching threshold.
 * Both `evalBeforeWhiteCp` and `evalAfterWhiteCp` are normalized to White's perspective.
 * Ignores drops where the player remains completely winning (>= +700 cp from player's side).
 */
export function detectBlunderCoachDrop(params: {
  evalBeforeWhiteCp: number | null | undefined;
  evalAfterWhiteCp: number | null | undefined;
  playerColor: PieceColor;
  sensitivity: BlunderCoachSensitivity;
}): {
  triggered: boolean;
  dropCp: number;
  playerEvalBeforeCp: number;
  playerEvalAfterCp: number;
} {
  const { evalBeforeWhiteCp, evalAfterWhiteCp, playerColor, sensitivity } = params;
  if (
    sensitivity === 'off' ||
    typeof evalBeforeWhiteCp !== 'number' ||
    !Number.isFinite(evalBeforeWhiteCp) ||
    typeof evalAfterWhiteCp !== 'number' ||
    !Number.isFinite(evalAfterWhiteCp)
  ) {
    return {
      triggered: false,
      dropCp: 0,
      playerEvalBeforeCp: 0,
      playerEvalAfterCp: 0,
    };
  }

  const sign = playerColor === 'w' ? 1 : -1;
  const playerEvalBeforeCp = Math.round(evalBeforeWhiteCp * sign);
  const playerEvalAfterCp = Math.round(evalAfterWhiteCp * sign);
  const dropCp = playerEvalBeforeCp - playerEvalAfterCp;

  // Do not interrupt when still effortlessly winning (+7.00 pawns or better)
  if (playerEvalAfterCp >= 700) {
    return {
      triggered: false,
      dropCp: Math.max(0, dropCp),
      playerEvalBeforeCp,
      playerEvalAfterCp,
    };
  }

  const thresholdCp = sensitivity === 'mistakes' ? 120 : 220;
  return {
    triggered: dropCp >= thresholdCp,
    dropCp: Math.max(0, dropCp),
    playerEvalBeforeCp,
    playerEvalAfterCp,
  };
}
