/**
 * Offline SHDB v3 Style & Error Report (Deel 3, Shamata v2.2).
 *
 * Implements sample-honest chess diagnostics:
 * - 6 calibrated dimensions (Opening, Tactics, Endgame, Conversion, Resourcefulness, Time Management)
 * - Exact Wilson Score 95% confidence intervals
 * - Empirical Bayes shrinkage toward offline Elo-band peer priors (`m = 12`)
 * - 3-tier confidence dimming (`insufficient` | `indicative` | `reliable`)
 * - 4 Shamata Practical-Risk-Signature indices from SHAMATA_JSON / clock telemetry
 * - 3x2 Phase x Clock accuracy heatmap
 */

import type { LanguageId, PieceColor } from '../types/chess';
import { getPositionFromFen } from './chessRules';
import { parseTimeControlHeader } from './broadcastAnalysis';
import { extractPgnCommentMeta, getMainlineNodes, importPgnToTree } from './gameTree';
import { computeMoverWinPercent } from './secondantCommentary';

export type ConfidenceTier = 'insufficient' | 'indicative' | 'reliable';

export type DiagnosticDimensionId =
  | 'opening'
  | 'tactics'
  | 'endgame'
  | 'conversion'
  | 'resourcefulness'
  | 'time_management';

export interface DiagnosticDimensionMetric {
  id: DiagnosticDimensionId;
  sampleSize: number;
  minSampleSize: number;
  confidenceTier: ConfidenceTier;
  rawValue: number | null; // 0..100
  shrunkValue: number | null; // Empirical Bayes 0..100 (for proportions) or mean/shrunk accuracy
  ciLower: number | null; // Wilson 95% lower bound 0..100 (or IQR Q1 for accuracy)
  ciUpper: number | null; // Wilson 95% upper bound 0..100 (or IQR Q3 for accuracy)
  peerBenchmark: number; // 0..100
  exampleGameIds: string[]; // max 5 direct drill-down games
}

export interface PracticalRiskSignature {
  analyzedGames: number;
  confidenceTier: ConfidenceTier;
  riskAppetite: number; // 0..100
  practicalAlignment: number; // 0..100
  pressureInflicted: number; // 0..100
  clockFragility: number | null; // null if <50% [%clk]
  scoutingBullets: string[]; // max 2 deterministic insights
}

export interface PhaseClockHeatmapCell {
  phase: 'opening' | 'middlegame' | 'endgame';
  clockBucket: 'normal' | 'trouble';
  accuracy: number | null;
  moveCount: number;
}

export interface ShdbStyleErrorReport {
  playerName: string;
  colorFilter: 'all' | 'white' | 'black';
  totalGames: number;
  totalMoves: number;
  clockCoveragePct: number;
  peerElo: number | null;
  dimensions: DiagnosticDimensionMetric[];
  riskSignature: PracticalRiskSignature;
  phaseClockGrid: PhaseClockHeatmapCell[];
}

export interface DiagnosticShamataFrame {
  ply: number;
  risk?: number;
  minCandRisk?: number;
  objCp?: number;
  practicalCp?: number;
  oppGap?: number;
  ownGap?: number;
  fragility?: number;
  sharpness?: number;
  deltaWinPct?: number;
  clockSec?: number | null;
  isTimeTrouble?: boolean;
}

export interface DiagnosticGameInput {
  id: string;
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  result: string;
  date?: string;
  eco?: string;
  pgn: string;
  shamataFrames?: DiagnosticShamataFrame[];
}

export const DIMENSION_MIN_SAMPLE: Record<DiagnosticDimensionId, number> = {
  opening: 15,
  tactics: 25,
  endgame: 12,
  conversion: 10,
  resourcefulness: 10,
  time_management: 20,
};

/**
 * Exact Wilson Score 95% confidence interval expressed on a 0..100 percentage scale.
 * Reference: `wilsonCI(6, 10)` ≈ `{ lower: 31.3, upper: 83.2 }`.
 */
export function wilsonCI(
  successes: number,
  trials: number,
  z = 1.96
): { lower: number; upper: number } {
  if (!Number.isFinite(trials) || trials <= 0) {
    return { lower: 0, upper: 0 };
  }
  const n = Math.max(0, trials);
  const k = Math.max(0, Math.min(n, successes));
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return {
    lower: Math.max(0, Math.min(100, Math.round((center - half) * 1000) / 10)),
    upper: Math.max(0, Math.min(100, Math.round((center + half) * 1000) / 10)),
  };
}

/**
 * Empirical Bayes Beta-Binomial shrinkage toward a peer prior mean (`0..1`) with strength `m = 12`.
 * Reference: `ebShrink(9, 10, 0.60, 12)` ≈ `73.6`; `ebShrink(135, 150, 0.60, 12)` ≈ `87.8`.
 */
export function ebShrink(
  successes: number,
  trials: number,
  priorMean: number,
  priorStrength = 12
): number {
  const n = Math.max(0, trials);
  const k = Math.max(0, Math.min(n, successes));
  const m = Math.max(0, priorStrength);
  const mu = Math.max(0, Math.min(1, priorMean));
  if (n + m <= 0) return Math.round(mu * 1000) / 10;
  return Math.max(0, Math.min(100, Math.round(((k + m * mu) / (n + m)) * 1000) / 10));
}

export function resolveConfidenceTier(
  sampleSize: number,
  minSampleSize: number
): ConfidenceTier {
  if (sampleSize < minSampleSize) return 'insufficient';
  if (sampleSize < 30) return 'indicative';
  return 'reliable';
}

interface EloBandRow {
  maxElo: number;
  benchmarks: Record<DiagnosticDimensionId, number>;
}

const OFFLINE_PEER_TABLE: readonly EloBandRow[] = [
  { maxElo: 1200, benchmarks: { opening: 64, tactics: 52, endgame: 54, conversion: 56, resourcefulness: 18, time_management: 55 } },
  { maxElo: 1400, benchmarks: { opening: 69, tactics: 57, endgame: 59, conversion: 61, resourcefulness: 21, time_management: 61 } },
  { maxElo: 1600, benchmarks: { opening: 74, tactics: 63, endgame: 64, conversion: 66, resourcefulness: 24, time_management: 66 } },
  { maxElo: 1800, benchmarks: { opening: 78, tactics: 68, endgame: 69, conversion: 70, resourcefulness: 27, time_management: 71 } },
  { maxElo: 2000, benchmarks: { opening: 82, tactics: 73, endgame: 73, conversion: 74, resourcefulness: 30, time_management: 75 } },
  { maxElo: 2200, benchmarks: { opening: 85, tactics: 77, endgame: 77, conversion: 78, resourcefulness: 33, time_management: 79 } },
  { maxElo: 2400, benchmarks: { opening: 88, tactics: 81, endgame: 81, conversion: 82, resourcefulness: 36, time_management: 83 } },
  { maxElo: 9999, benchmarks: { opening: 91, tactics: 85, endgame: 85, conversion: 86, resourcefulness: 40, time_management: 87 } },
];

export function getOfflinePeerBenchmark(elo: number | null): Record<DiagnosticDimensionId, number> {
  const safeElo = typeof elo === 'number' && Number.isFinite(elo) && elo > 600 ? elo : 1750;
  for (const row of OFFLINE_PEER_TABLE) {
    if (safeElo <= row.maxElo) {
      return { ...row.benchmarks };
    }
  }
  return { ...OFFLINE_PEER_TABLE[OFFLINE_PEER_TABLE.length - 1].benchmarks };
}

function parseClockToSeconds(clockText: string | undefined): number | null {
  if (!clockText) return null;
  const parts = clockText.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

function parseEvalCpFromNode(
  evalCp: number | null | undefined,
  evalMate: number | null | undefined,
  comment?: string
): number | null {
  if (typeof evalMate === 'number' && Number.isFinite(evalMate) && evalMate !== 0) {
    return evalMate > 0 ? 1500 : -1500;
  }
  if (typeof evalCp === 'number' && Number.isFinite(evalCp)) {
    return Math.max(-1500, Math.min(1500, evalCp));
  }
  const meta = extractPgnCommentMeta(comment);
  if (!meta.evalText) return null;
  const tok = meta.evalText.trim();
  if (tok.startsWith('#') || /^[+-]?M\d+$/i.test(tok)) {
    return tok.includes('-') ? -1500 : 1500;
  }
  if (/^[+-]?\d+(?:\.\d+)?$/.test(tok)) {
    const val = Number(tok);
    if (Number.isFinite(val)) return Math.max(-1500, Math.min(1500, Math.round(val * 100)));
  }
  return null;
}

function accuracyFromWinLoss(winLossPct: number): number {
  const drop = Math.max(0, winLossPct);
  const acc = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

function median(values: number[]): number {
  if (values.length === 0) return 50;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function percentile(values: number[], q: number): number {
  if (values.length === 0) return 50;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(sorted.length - 1, q * (sorted.length - 1)));
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function isEndgameFen(fen: string): boolean {
  const pos = getPositionFromFen(fen);
  if (!pos) return false;
  const hasQueens = !pos.board.queen.isEmpty();
  const pieceCount = pos.board.occupied.size();
  return !hasQueens || pieceCount <= 12;
}

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function pushUniqueCap(list: string[], id: string, cap = 5): void {
  if (!list.includes(id) && list.length < cap) {
    list.push(id);
  }
}

export function buildShdbStyleErrorReport(params: {
  playerName: string;
  colorFilter: 'all' | 'white' | 'black';
  games: DiagnosticGameInput[];
  peerEloOverride?: number | null;
  lang?: LanguageId;
}): ShdbStyleErrorReport {
  const isNl = params.lang === 'nl';
  const target = params.playerName.trim().toLowerCase();
  const filter = params.colorFilter;

  const eloSamples: number[] = [];
  let matchedGames = 0;
  let totalPlayerMoves = 0;
  let gamesWithClocks = 0;

  // Dimension accumulators
  const openingGameAccs: number[] = [];
  const openingExamples: string[] = [];

  let tacticMoments = 0;
  let tacticHits = 0;
  const tacticExamples: string[] = [];

  const endgameGameAccs: number[] = [];
  const endgameExamples: string[] = [];

  let conversionTotal = 0;
  let conversionPoints = 0;
  const conversionExamples: string[] = [];

  let resourceTotal = 0;
  let resourcePoints = 0;
  const resourceExamples: string[] = [];

  const troubleAccs: number[] = [];
  const normalAccs: number[] = [];
  const troubleExamples: string[] = [];

  // Phase x Clock 3x2 grid
  const gridBuckets: Record<
    'opening' | 'middlegame' | 'endgame',
    { normal: number[]; trouble: number[] }
  > = {
    opening: { normal: [], trouble: [] },
    middlegame: { normal: [], trouble: [] },
    endgame: { normal: [], trouble: [] },
  };

  // Practical Risk Signature accumulators (SHAMATA_JSON frames)
  let shamataAnalyzedGames = 0;
  const riskDeltas: number[] = [];
  const practicalDiffs: number[] = [];
  const oppGapsStable: number[] = [];
  let lowClockFragileMoves = 0;
  let lowClockFragileBlunders = 0;
  let calmMoves = 0;
  let calmBlunders = 0;

  for (const g of params.games) {
    const whiteMatch = !target || g.white.toLowerCase().includes(target);
    const blackMatch = !target || g.black.toLowerCase().includes(target);
    if (!whiteMatch && !blackMatch) continue;

    let playerColor: PieceColor | null = null;
    if (filter === 'white') playerColor = whiteMatch ? 'w' : null;
    else if (filter === 'black') playerColor = blackMatch ? 'b' : null;
    else playerColor = whiteMatch ? 'w' : blackMatch ? 'b' : null;
    if (!playerColor) continue;

    matchedGames += 1;
    const rawElo = Number(playerColor === 'w' ? g.whiteElo : g.blackElo);
    if (Number.isFinite(rawElo) && rawElo > 600) eloSamples.push(rawElo);

    const tree = g.pgn?.trim() ? importPgnToTree(g.pgn) : null;
    const frameByPly = new Map<number, DiagnosticShamataFrame>();
    if (g.shamataFrames && g.shamataFrames.length > 0) {
      shamataAnalyzedGames += 1;
      for (const f of g.shamataFrames) {
        frameByPly.set(f.ply, f);
        if (typeof f.risk === 'number' && typeof f.minCandRisk === 'number') {
          riskDeltas.push(Math.max(0, f.risk - f.minCandRisk));
        }
        if (typeof f.practicalCp === 'number' && typeof f.objCp === 'number') {
          practicalDiffs.push(f.practicalCp - f.objCp);
        }
        if (
          typeof f.oppGap === 'number' &&
          (typeof f.deltaWinPct !== 'number' || f.deltaWinPct <= 4)
        ) {
          oppGapsStable.push(Math.max(0, f.oppGap));
        }
        if (typeof f.deltaWinPct === 'number') {
          const isBlunder = f.deltaWinPct >= 20;
          if (f.isTimeTrouble && (f.fragility ?? 0) >= 60) {
            lowClockFragileMoves += 1;
            if (isBlunder) lowClockFragileBlunders += 1;
          } else if (!f.isTimeTrouble) {
            calmMoves += 1;
            if (isBlunder) calmBlunders += 1;
          }
        }
      }
    }

    if (!tree) continue;
    const mainline = getMainlineNodes(tree);
    if (mainline.length <= 1) continue;

    const tcParsed = parseTimeControlHeader(tree.headers.TimeControl);
    const baseSec = tcParsed?.baseSeconds ?? null;
    const incSec = tcParsed?.incrementSeconds ?? 0;

    let gameHasAnyClock = false;
    const gameOpenAccs: number[] = [];
    const gameEndAccs: number[] = [];
    let reachedAdvantage = false;
    let reachedDisadvantage = false;

    for (let i = 1; i < mainline.length; i++) {
      const node = mainline[i];
      const prev = mainline[i - 1];
      const mover: PieceColor = node.turnBefore ?? (node.ply % 2 === 1 ? 'w' : 'b');
      if (mover !== playerColor) continue;

      totalPlayerMoves += 1;
      const meta = extractPgnCommentMeta(node.comment);
      const clockSec = parseClockToSeconds(meta.clockText);
      if (clockSec !== null) gameHasAnyClock = true;

      const frame = frameByPly.get(node.ply);
      const isTimeTrouble =
        frame?.isTimeTrouble ??
        (clockSec !== null &&
          ((baseSec !== null && clockSec < baseSec * 0.15) ||
            (incSec <= 10 && clockSec < 60)));

      const evalBefore = parseEvalCpFromNode(prev.evalCp, prev.evalMate, prev.comment);
      const evalAfter = parseEvalCpFromNode(node.evalCp, node.evalMate, node.comment);
      const winBefore =
        evalBefore !== null
          ? computeMoverWinPercent(evalBefore, null, playerColor === 'w')
          : null;
      const winAfter =
        evalAfter !== null
          ? computeMoverWinPercent(evalAfter, null, playerColor === 'w')
          : null;

      if (winBefore !== null) {
        if (winBefore >= 75) reachedAdvantage = true;
        if (winBefore <= 25) reachedDisadvantage = true;
      }
      if (winAfter !== null) {
        if (winAfter >= 75) reachedAdvantage = true;
        if (winAfter <= 25) reachedDisadvantage = true;
      }

      const deltaWinPct =
        frame?.deltaWinPct !== undefined
          ? Math.max(0, frame.deltaWinPct)
          : winBefore !== null && winAfter !== null
            ? Math.max(0, winBefore - winAfter)
            : null;

      const phase: 'opening' | 'middlegame' | 'endgame' =
        node.ply <= 20 ? 'opening' : isEndgameFen(prev.fen) ? 'endgame' : 'middlegame';

      if (deltaWinPct !== null) {
        const moveAcc = accuracyFromWinLoss(deltaWinPct);
        const bucket: 'normal' | 'trouble' = isTimeTrouble ? 'trouble' : 'normal';
        gridBuckets[phase][bucket].push(moveAcc);

        if (phase === 'opening') gameOpenAccs.push(moveAcc);
        if (phase === 'endgame') gameEndAccs.push(moveAcc);

        if (isTimeTrouble) {
          troubleAccs.push(moveAcc);
          if (deltaWinPct >= 10) pushUniqueCap(troubleExamples, g.id);
        } else if (clockSec !== null) {
          normalAccs.push(moveAcc);
        }

        // Sharp tactical decision moments: explicit Shamata frame or >= 10pp / >= 120cp swing
        const isSharpMoment =
          (frame?.sharpness ?? 0) >= 50 ||
          (frame?.ownGap ?? 0) >= 100 ||
          deltaWinPct >= 10 ||
          (evalBefore !== null &&
            evalAfter !== null &&
            Math.abs(evalAfter - evalBefore) >= 120);
        if (isSharpMoment) {
          tacticMoments += 1;
          if (deltaWinPct < 10) {
            tacticHits += 1;
          } else {
            pushUniqueCap(tacticExamples, g.id);
          }
        }
      }
    }

    if (gameHasAnyClock) gamesWithClocks += 1;

    if (gameOpenAccs.length > 0) {
      const openMean = avg(gameOpenAccs);
      openingGameAccs.push(openMean);
      if (openMean < 75) pushUniqueCap(openingExamples, g.id);
    }

    if (gameEndAccs.length > 0) {
      const endMean = avg(gameEndAccs);
      endgameGameAccs.push(endMean);
      if (endMean < 75) pushUniqueCap(endgameExamples, g.id);
    }

    const scorePts =
      g.result === '1/2-1/2'
        ? 0.5
        : (playerColor === 'w' && g.result === '1-0') ||
            (playerColor === 'b' && g.result === '0-1')
          ? 1
          : g.result === '1-0' || g.result === '0-1'
            ? 0
            : null;

    if (scorePts !== null) {
      if (reachedAdvantage) {
        conversionTotal += 1;
        conversionPoints += scorePts;
        if (scorePts < 1) pushUniqueCap(conversionExamples, g.id);
      }
      if (reachedDisadvantage) {
        resourceTotal += 1;
        resourcePoints += scorePts;
        if (scorePts > 0) pushUniqueCap(resourceExamples, g.id);
      }
    }
  }

  const peerElo =
    typeof params.peerEloOverride === 'number' && Number.isFinite(params.peerEloOverride)
      ? Math.round(params.peerEloOverride)
      : eloSamples.length > 0
        ? Math.round(avg(eloSamples))
        : null;
  const peers = getOfflinePeerBenchmark(peerElo);
  const clockCoveragePct =
    matchedGames > 0 ? Math.round((gamesWithClocks / matchedGames) * 100) : 0;

  const buildAccuracyDim = (
    id: DiagnosticDimensionId,
    values: number[],
    exampleGameIds: string[],
    overrideInsufficient = false
  ): DiagnosticDimensionMetric => {
    const minSample = DIMENSION_MIN_SAMPLE[id];
    const n = values.length;
    const tier: ConfidenceTier = overrideInsufficient
      ? 'insufficient'
      : resolveConfidenceTier(n, minSample);
    const rawValue = n > 0 ? round1(avg(values)) : null;
    if (tier === 'insufficient' || rawValue === null) {
      return {
        id,
        sampleSize: n,
        minSampleSize: minSample,
        confidenceTier: 'insufficient',
        rawValue,
        shrunkValue: null,
        ciLower: null,
        ciUpper: null,
        peerBenchmark: peers[id],
        exampleGameIds,
      };
    }
    const q1 = round1(percentile(values, 0.25));
    const q3 = round1(percentile(values, 0.75));
    return {
      id,
      sampleSize: n,
      minSampleSize: minSample,
      confidenceTier: tier,
      rawValue,
      shrunkValue: rawValue,
      ciLower: q1,
      ciUpper: q3,
      peerBenchmark: peers[id],
      exampleGameIds,
    };
  };

  const buildProportionDim = (
    id: DiagnosticDimensionId,
    successes: number,
    trials: number,
    exampleGameIds: string[]
  ): DiagnosticDimensionMetric => {
    const minSample = DIMENSION_MIN_SAMPLE[id];
    const tier = resolveConfidenceTier(trials, minSample);
    const rawValue = trials > 0 ? round1((successes / trials) * 100) : null;
    if (tier === 'insufficient') {
      return {
        id,
        sampleSize: trials,
        minSampleSize: minSample,
        confidenceTier: 'insufficient',
        rawValue,
        shrunkValue: null,
        ciLower: null,
        ciUpper: null,
        peerBenchmark: peers[id],
        exampleGameIds,
      };
    }
    const ci = wilsonCI(successes, trials);
    const shrunk = ebShrink(successes, trials, peers[id] / 100, 12);
    return {
      id,
      sampleSize: trials,
      minSampleSize: minSample,
      confidenceTier: tier,
      rawValue,
      shrunkValue: shrunk,
      ciLower: ci.lower,
      ciUpper: ci.upper,
      peerBenchmark: peers[id],
      exampleGameIds,
    };
  };

  const dimensions: DiagnosticDimensionMetric[] = [
    buildAccuracyDim('opening', openingGameAccs, openingExamples),
    buildProportionDim('tactics', tacticHits, tacticMoments, tacticExamples),
    buildAccuracyDim('endgame', endgameGameAccs, endgameExamples),
    buildProportionDim('conversion', conversionPoints, conversionTotal, conversionExamples),
    buildProportionDim('resourcefulness', resourcePoints, resourceTotal, resourceExamples),
    buildAccuracyDim(
      'time_management',
      troubleAccs,
      troubleExamples,
      clockCoveragePct < 50
    ),
  ];

  // Practical Risk Signature (requires >= 15 SHAMATA_JSON analyzed games for reliable/indicative tier)
  const riskTier = resolveConfidenceTier(shamataAnalyzedGames, 15);
  const riskAppetite = Math.max(
    0,
    Math.min(100, Math.round(riskDeltas.length > 0 ? Math.min(100, median(riskDeltas) * 2.2) : 50))
  );
  const practicalAlignment = Math.max(
    0,
    Math.min(
      100,
      Math.round(practicalDiffs.length > 0 ? 50 + avg(practicalDiffs) * 0.45 : 50)
    )
  );
  const pressureInflicted = Math.max(
    0,
    Math.min(
      100,
      Math.round(oppGapsStable.length > 0 ? Math.min(100, percentile(oppGapsStable, 0.75) * 0.45) : 50)
    )
  );
  const hasClockFragility = clockCoveragePct >= 50 && lowClockFragileMoves > 0;
  const clockFragility = hasClockFragility
    ? (() => {
        const troubleRate = lowClockFragileBlunders / Math.max(1, lowClockFragileMoves);
        const calmRate = calmMoves > 0 ? calmBlunders / calmMoves : 0.05;
        return Math.max(0, Math.min(100, Math.round(Math.min(100, (troubleRate / Math.max(0.03, calmRate)) * 32))));
      })()
    : null;

  const scoutingBullets: string[] = [];
  if (shamataAnalyzedGames >= 20) {
    if (riskAppetite >= 65) {
      scoutingBullets.push(
        isNl
          ? 'Hoge risicobereidheid: lok scherpe varianten uit waar nauwkeurig tegenspel wordt beloond.'
          : 'High risk appetite: invite sharp, double-edged lines where concrete calculation punishes optimism.'
      );
    } else if (riskAppetite <= 35) {
      scoutingBullets.push(
        isNl
          ? 'Zeer risicomijdend: zet vroege druk met asymmetrische pionstructuren.'
          : 'Risk-averse profile: steer into asymmetrical pawn structures that deny safe simplification.'
      );
    }
    if (scoutingBullets.length < 2 && clockFragility !== null && clockFragility >= 65) {
      scoutingBullets.push(
        isNl
          ? 'Tijdnoodkwetsbaar: houd complexe spanningen op het bord tot de klok onder 5 minuten zakt.'
          : 'Clock fragility detected: keep maximum tension on the board until the clock drops below 5 minutes.'
      );
    }
    if (scoutingBullets.length < 2 && practicalAlignment >= 65) {
      scoutingBullets.push(
        isNl
          ? 'Pragmatische stijl: voorkeur voor makkelijker te spelen stellingen boven engine-scherpe lijnen.'
          : 'Pragmatic alignment: favors low-maintenance human positions over computer-narrow tightropes.'
      );
    } else if (scoutingBullets.length < 2 && practicalAlignment <= 35) {
      scoutingBullets.push(
        isNl
          ? 'Pure rekenaar/theoreticus: verras vroeg buiten de diepe hoofdvarianten.'
          : 'Theory-heavy calculator: aim for practical sidelines that bypass deep computer preparation.'
      );
    }
  }

  const phaseClockGrid: PhaseClockHeatmapCell[] = [];
  for (const phase of ['opening', 'middlegame', 'endgame'] as const) {
    for (const clockBucket of ['normal', 'trouble'] as const) {
      const arr = gridBuckets[phase][clockBucket];
      phaseClockGrid.push({
        phase,
        clockBucket,
        accuracy: arr.length > 0 ? round1(avg(arr)) : null,
        moveCount: arr.length,
      });
    }
  }

  return {
    playerName: params.playerName,
    colorFilter: params.colorFilter,
    totalGames: matchedGames,
    totalMoves: totalPlayerMoves,
    clockCoveragePct,
    peerElo,
    dimensions,
    riskSignature: {
      analyzedGames: shamataAnalyzedGames,
      confidenceTier: riskTier,
      riskAppetite,
      practicalAlignment,
      pressureInflicted,
      clockFragility,
      scoutingBullets: scoutingBullets.slice(0, 2),
    },
    phaseClockGrid,
  };
}

/**
 * Finds the weakest statistically eligible diagnostic axis (largest deficit below peer benchmark)
 * to seed targeted 360 Decision Drills.
 */
export function findWeakestDiagnosticDimension(
  report: ShdbStyleErrorReport
): DiagnosticDimensionMetric | null {
  const eligible = report.dimensions.filter(
    (d) => d.confidenceTier !== 'insufficient' && d.shrunkValue !== null
  );
  if (eligible.length === 0) return null;
  eligible.sort(
    (a, b) =>
      (a.shrunkValue! - a.peerBenchmark) - (b.shrunkValue! - b.peerBenchmark)
  );
  return eligible[0];
}
