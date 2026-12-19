import { INITIAL_FEN, playUciOnFen } from './chessRules';
import type { PolyglotBookMove } from '../types/chess';

export interface EngineMatchContender {
  engineId: string;
  name: string;
  eloLimit: number | null;
  stylePreset?: string;
}

export type EngineMatchTimeMode = 'movetime' | 'clock';
export type EngineMatchOpeningMode = 'startpos' | 'current' | 'book';

export interface EngineMatchConfig {
  contenderA: EngineMatchContender;
  contenderB: EngineMatchContender;
  totalGames: number;
  swapColors: boolean;
  timeMode: EngineMatchTimeMode;
  movetimeMs: number;
  clockInitialSec: number;
  clockIncrementSec: number;
  openingMode: EngineMatchOpeningMode;
  customStartFen?: string;
  bookDepthPlies: number;
  equalizeHardware: boolean;
  sharedThreads: number;
  sharedHashMb: number;
  adjudicateDraw: boolean;
  adjudicateResign: boolean;
}

export interface EngineMatchGameRecord {
  gameNumber: number;
  whiteContender: 'A' | 'B';
  whiteName: string;
  blackName: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  winnerContender: 'A' | 'B' | 'draw';
  terminationReason: string;
  openingSummary: string;
  plies: number;
  durationMs: number;
  pgn: string;
}

export interface EngineMatchStats {
  completedGames: number;
  winsA: number;
  draws: number;
  winsB: number;
  pointsA: number;
  pointsB: number;
  scorePctA: number;
  eloDiffA: number | null;
  eloErrorMargin: number | null;
  losPctA: number | null;
}

export interface EngineMatchLiveTelemetry {
  thinkingContender: 'A' | 'B' | null;
  depth: number;
  nps: number;
  evalWhiteCp: number | null;
  lastMoveSan: string;
  whiteTimeMs: number;
  blackTimeMs: number;
}

export interface EngineMatchState {
  matchId: string;
  status: 'running' | 'paused' | 'finished' | 'stopped';
  pauseAfterCurrentGame: boolean;
  config: EngineMatchConfig;
  currentGameNumber: number;
  currentWhiteContender: 'A' | 'B';
  pairedOpeningFen: string;
  pairedOpeningMovesUci: string[];
  pairedOpeningMovesSan: string[];
  games: EngineMatchGameRecord[];
  telemetry: EngineMatchLiveTelemetry;
  startedAt: number;
}

/**
 * Standard normal cumulative distribution function Phi(z) (Abramowitz & Stegun 7.1.26).
 */
function normalCdf(z: number): number {
  if (!Number.isFinite(z)) return 0.5;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

function scoreToEloDiff(scoreFraction: number): number {
  // Clamp extreme 0.0 / 1.0 fractions to [0.005, 0.995] so +/- infinity is bounded cleanly (~ +/- 920 Elo)
  const clamped = Math.max(0.005, Math.min(0.995, scoreFraction));
  return -400 * Math.log10(1 / clamped - 1);
}

/**
 * Computes W/D/L, points, score %, Elo difference, 95% trinomial error bar, and Likelihood of Superiority (LOS %).
 */
export function computeMatchStats(games: EngineMatchGameRecord[]): EngineMatchStats {
  let winsA = 0;
  let draws = 0;
  let winsB = 0;

  for (const g of games) {
    if (g.winnerContender === 'A') winsA += 1;
    else if (g.winnerContender === 'B') winsB += 1;
    else draws += 1;
  }

  const completedGames = games.length;
  const pointsA = winsA + draws * 0.5;
  const pointsB = winsB + draws * 0.5;

  if (completedGames === 0) {
    return {
      completedGames: 0,
      winsA: 0,
      draws: 0,
      winsB: 0,
      pointsA: 0,
      pointsB: 0,
      scorePctA: 50,
      eloDiffA: null,
      eloErrorMargin: null,
      losPctA: null,
    };
  }

  const mean = pointsA / completedGames;
  const scorePctA = Math.round(mean * 1000) / 10;
  const eloDiffA = Math.round(scoreToEloDiff(mean));

  let eloErrorMargin: number | null = null;
  if (completedGames >= 4) {
    const wFrac = winsA / completedGames;
    const dFrac = draws / completedGames;
    const lFrac = winsB / completedGames;
    const variance =
      wFrac * Math.pow(1 - mean, 2) +
      dFrac * Math.pow(0.5 - mean, 2) +
      lFrac * Math.pow(0 - mean, 2);
    const stdErr = Math.sqrt(Math.max(1e-6, variance) / completedGames);
    const lowElo = scoreToEloDiff(mean - 1.96 * stdErr);
    const highElo = scoreToEloDiff(mean + 1.96 * stdErr);
    eloErrorMargin = Math.max(1, Math.round((highElo - lowElo) / 2));
  }

  let losPctA: number | null = null;
  const decisive = winsA + winsB;
  if (decisive >= 1) {
    const z = (winsA - winsB) / Math.sqrt(decisive);
    losPctA = Math.round(normalCdf(z) * 1000) / 10;
  } else if (completedGames >= 2) {
    losPctA = 50;
  }

  return {
    completedGames,
    winsA,
    draws,
    winsB,
    pointsA,
    pointsB,
    scorePctA,
    eloDiffA,
    eloErrorMargin,
    losPctA,
  };
}

/**
 * Evaluates match adjudication rules:
 * - Draw adjudication: after ply >= 80 (move 40), if 6 consecutive plies stay within |eval| <= 10 cp.
 * - Resign adjudication: after ply >= 24, if 4 consecutive plies have eval >= +750 cp or <= -750 cp for the same side.
 */
export function checkMatchAdjudication(
  evalHistoryWhiteCp: Array<number | null>,
  plyCount: number,
  options: { adjudicateDraw: boolean; adjudicateResign: boolean }
): {
  adjudicated: boolean;
  result?: '1-0' | '0-1' | '1/2-1/2';
  winnerColor?: 'w' | 'b' | 'draw';
  reason?: string;
} {
  if (options.adjudicateResign && plyCount >= 24 && evalHistoryWhiteCp.length >= 4) {
    const tail4 = evalHistoryWhiteCp.slice(-4);
    if (tail4.every((v): v is number => typeof v === 'number' && v >= 750)) {
      return {
        adjudicated: true,
        result: '1-0',
        winnerColor: 'w',
        reason: 'Match-adjudicatie (Wit wint overtuigend ≥ +7.50)',
      };
    }
    if (tail4.every((v): v is number => typeof v === 'number' && v <= -750)) {
      return {
        adjudicated: true,
        result: '0-1',
        winnerColor: 'b',
        reason: 'Match-adjudicatie (Zwart wint overtuigend ≤ -7.50)',
      };
    }
  }

  if (options.adjudicateDraw && plyCount >= 80 && evalHistoryWhiteCp.length >= 6) {
    const tail6 = evalHistoryWhiteCp.slice(-6);
    if (tail6.every((v): v is number => typeof v === 'number' && Math.abs(v) <= 10)) {
      return {
        adjudicated: true,
        result: '1/2-1/2',
        winnerColor: 'draw',
        reason: 'Match-adjudicatie (Remise na zet 40: 6 plies binnen ±0.10)',
      };
    }
  }

  return { adjudicated: false };
}

/**
 * Samples a weighted Polyglot opening line up to `maxPlies` so paired games share the exact same book line with reversed colors.
 */
export async function samplePairedBookOpening(
  startFen: string,
  maxPlies: number,
  queryBookFn: (fen: string) => Promise<PolyglotBookMove[]>,
  rng: () => number = Math.random
): Promise<{
  finalFen: string;
  uciMoves: string[];
  sanMoves: string[];
}> {
  let fen = startFen || INITIAL_FEN;
  const uciMoves: string[] = [];
  const sanMoves: string[] = [];
  const safeMax = Math.max(0, Math.min(24, Math.floor(maxPlies)));

  for (let ply = 0; ply < safeMax; ply++) {
    let candidates: PolyglotBookMove[] = [];
    try {
      candidates = await queryBookFn(fen);
    } catch {
      break;
    }
    if (!Array.isArray(candidates) || candidates.length === 0) break;

    const validCandidates = candidates.filter((c) => c && c.uci && Math.max(1, c.weight) > 0);
    if (validCandidates.length === 0) break;

    const totalWeight = validCandidates.reduce((acc, c) => acc + Math.max(1, c.weight), 0);
    let pick = rng() * totalWeight;
    let chosen = validCandidates[0];
    for (const cand of validCandidates) {
      pick -= Math.max(1, cand.weight);
      if (pick <= 0) {
        chosen = cand;
        break;
      }
    }

    const applied = playUciOnFen(fen, chosen.uci);
    if (!applied) break;

    fen = applied.fen;
    uciMoves.push(applied.uci);
    sanMoves.push(applied.san);
  }

  return {
    finalFen: fen,
    uciMoves,
    sanMoves,
  };
}

export function formatContenderDisplayLabel(c: EngineMatchContender): string {
  const parts = [c.name.trim() || 'Engine'];
  if (c.eloLimit) parts.push(`${c.eloLimit} Elo`);
  if (c.stylePreset) parts.push(c.stylePreset);
  return parts.join(' · ');
}

/**
 * Exports all completed games of an Engine Match as a clean multi-game `.pgn` archive.
 */
export function exportEngineMatchPgn(state: EngineMatchState): string {
  if (state.games.length === 0) return '';
  return state.games
    .map((g) => g.pgn.trim())
    .filter(Boolean)
    .join('\n\n');
}
