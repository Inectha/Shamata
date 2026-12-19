import type { GameTree, HorizonCandidateLine, LanguageId } from '../types/chess';
import { evaluateGameEnd, getTurnFromFen, isValidFen, playUciOnFen } from './chessRules';
import {
  appendUciLineToTree,
  createEmptyGameTree,
  importPgnToTree,
  navigateToNode,
  setNodeComment,
  updateNodeEvaluation,
} from './gameTree';
import { formatEval } from './gmMetrics';

export function normalizeMateScore(scoreMate: number | null, sideToMove?: 'w' | 'b'): number | null {
  if (scoreMate === null || scoreMate === undefined || Number.isNaN(scoreMate)) return null;
  if (scoreMate === 0) {
    return sideToMove === 'b' ? 1 : -1;
  }
  return scoreMate;
}

export function evalToNumericScore(
  scoreCp: number | null,
  scoreMate: number | null,
  sideToMove?: 'w' | 'b'
): number {
  const normMate = normalizeMateScore(scoreMate, sideToMove);
  if (normMate !== null) {
    return normMate > 0 ? 100000 - normMate * 100 : -100000 - normMate * 100;
  }
  return scoreCp ?? 0;
}

export function evalToCappedCp(
  scoreCp: number | null,
  scoreMate: number | null,
  cap = 1500,
  sideToMove?: 'w' | 'b'
): number {
  const normMate = normalizeMateScore(scoreMate, sideToMove);
  if (normMate !== null) {
    const sign = normMate > 0 ? 1 : -1;
    const bonus = Math.max(0, 120 - Math.abs(normMate) * 10);
    return sign * (cap + bonus);
  }
  return Math.max(-cap, Math.min(cap, Math.round(scoreCp ?? 0)));
}

export type HorizonConsensusMode = 'average' | 'conservative' | 'primary';

export interface HorizonEngineSpec {
  id: string;
  name: string;
  path: string;
  color: string;
  threads?: number;
  hash?: number;
  syzygyPath?: string;
  customOptions?: Record<string, string | number | boolean>;
}

export interface HorizonConfig {
  engineIds: string[];
  topCandidates: number;
  repliesPerCandidate: number;
  treeDepth: 2 | 3 | 4;
  movetimeMs: number;
  autoInsertToTree: boolean;
  consensusMode: HorizonConsensusMode;
}

export const DEFAULT_HORIZON_CONFIG: HorizonConfig = {
  engineIds: [],
  topCandidates: 3,
  repliesPerCandidate: 2,
  treeDepth: 3,
  movetimeMs: 280,
  autoInsertToTree: true,
  consensusMode: 'average',
};

export interface HorizonEngineScore {
  engineId?: string;
  engineName: string;
  color: string;
  scoreCp: number | null;
  scoreMate: number | null;
}

export type HorizonBranchTag = 'none' | 'forced' | 'interesting' | 'forbidden';

export interface HorizonBranchResult {
  candidateSan: string;
  candidateUci: string;
  directCp: number | null;
  directMate: number | null;
  minimaxCp: number | null;
  minimaxMate: number | null;
  swingCp: number;
  bestReplySan: string | null;
  principalLineSan: string[];
  principalLineUci: string[];
  endFen: string;
  engineScores?: HorizonEngineScore[];
  /** Manual Secondant classification preserved across saves and resumable deepening runs */
  tag?: HorizonBranchTag;
  /** Optional custom Secondant note for this branch */
  note?: string;
}

export interface HorizonProjectFile {
  format: 'shamata-horizon-v1';
  savedAt: number;
  title: string;
  rootFen: string;
  pgn?: string;
  rootNodeUciPath?: string[];
  config: HorizonConfig;
  nodesEvaluated: number;
  branches: HorizonBranchResult[];
}

export interface HorizonExplorationOutput {
  updatedTree: GameTree;
  branches: HorizonBranchResult[];
  rootMinimaxCp: number | null;
  rootMinimaxMate: number | null;
  nodesEvaluated: number;
  canceled?: boolean;
}

export function sortHorizonBranches(
  branches: HorizonBranchResult[],
  rootTurn: 'w' | 'b'
): HorizonBranchResult[] {
  return [...branches].sort((a, b) => {
    const aForbid = a.tag === 'forbidden' ? 1 : 0;
    const bForbid = b.tag === 'forbidden' ? 1 : 0;
    if (aForbid !== bForbid) return aForbid - bForbid;
    const sa = evalToNumericScore(a.minimaxCp, a.minimaxMate, rootTurn);
    const sb = evalToNumericScore(b.minimaxCp, b.minimaxMate, rootTurn);
    return rootTurn === 'w' ? sb - sa : sa - sb;
  });
}

export function combineEngineEvaluations(
  evals: Array<{ scoreCp: number | null; scoreMate: number | null }>,
  sideToMove: 'w' | 'b',
  mode: HorizonConsensusMode
): { scoreCp: number | null; scoreMate: number | null } {
  if (evals.length === 0) return { scoreCp: null, scoreMate: null };
  const normalized = evals.map((e) => ({
    scoreCp: e.scoreCp,
    scoreMate: normalizeMateScore(e.scoreMate, sideToMove),
  }));
  if (normalized.length === 1 || mode === 'primary') return normalized[0];

  if (mode === 'conservative') {
    let worst = normalized[0];
    let worstScore = evalToNumericScore(worst.scoreCp, worst.scoreMate, sideToMove);
    for (let i = 1; i < normalized.length; i++) {
      const s = evalToNumericScore(normalized[i].scoreCp, normalized[i].scoreMate, sideToMove);
      const isWorse = sideToMove === 'w' ? s < worstScore : s > worstScore;
      if (isWorse) {
        worst = normalized[i];
        worstScore = s;
      }
    }
    return worst;
  }

  // 'average' consensus: preserve mate only when all engines agree on mate for the SAME side
  const mateEvals = normalized.filter((e) => e.scoreMate !== null);
  if (mateEvals.length === normalized.length) {
    const allPositive = mateEvals.every((e) => (e.scoreMate ?? 0) > 0);
    const allNegative = mateEvals.every((e) => (e.scoreMate ?? 0) < 0);
    if (allPositive || allNegative) {
      const avgAbs = Math.max(
        1,
        Math.round(
          mateEvals.reduce((acc, e) => acc + Math.abs(e.scoreMate ?? 1), 0) / mateEvals.length
        )
      );
      return { scoreCp: null, scoreMate: allPositive ? avgAbs : -avgAbs };
    }
  }

  // Mixed mate + cp (or opposing mates): average using bounded centipawns so +M3 + +800cp never overflows to +99.99
  const cpVals = normalized.map((e) => evalToCappedCp(e.scoreCp, e.scoreMate, 1500, sideToMove));
  const avgCp = Math.round(cpVals.reduce((a, b) => a + b, 0) / cpVals.length);
  return { scoreCp: Math.max(-2000, Math.min(2000, avgCp)), scoreMate: null };
}

export function applyHorizonBranchesToTree(
  tree: GameTree,
  nodeId: string,
  branches: HorizonBranchResult[],
  rootMinimaxCp: number | null,
  rootMinimaxMate: number | null
): GameTree {
  if (!tree.nodes[nodeId] || branches.length === 0) return tree;
  let nextTree = tree;

  for (const br of branches) {
    if (!br.principalLineUci || br.principalLineUci.length === 0) continue;
    const evalStr = formatEval(br.minimaxCp, br.minimaxMate);
    const baseComment = `Horizon Minimax: ${evalStr}`;
    const fullComment = br.note?.trim() ? `${baseComment} — ${br.note.trim()}` : baseComment;

    nextTree = appendUciLineToTree(nextTree, nodeId, br.principalLineUci, fullComment);

    const rootNode = nextTree.nodes[nodeId];
    const candChildId = rootNode?.children.find(
      (cid) => nextTree.nodes[cid]?.uci === br.candidateUci
    );
    if (candChildId) {
      nextTree = setNodeComment(nextTree, candChildId, fullComment);
      nextTree = updateNodeEvaluation(nextTree, candChildId, br.minimaxCp, br.minimaxMate);
    }
  }

  nextTree = updateNodeEvaluation(nextTree, nodeId, rootMinimaxCp, rootMinimaxMate);
  return { ...nextTree, currentNodeId: nodeId };
}

function estimateTotalHorizonSteps(
  topCandidates: number,
  repliesPerCandidate: number,
  treeDepth: 2 | 3 | 4
): number {
  if (treeDepth <= 2) {
    return 1 + topCandidates;
  }
  if (treeDepth === 3) {
    return 1 + topCandidates * (1 + repliesPerCandidate);
  }
  const ply3Width = Math.min(2, repliesPerCandidate);
  return 1 + topCandidates * (1 + repliesPerCandidate * (1 + ply3Width));
}

function evaluateTerminalPosition(
  pathFens: string[],
  depthFromCandPly: number
): { isTerminal: boolean; scoreCp: number | null; scoreMate: number | null } {
  const end = evaluateGameEnd(pathFens, 'en');
  if (!end.isOver) {
    return { isTerminal: false, scoreCp: null, scoreMate: null };
  }
  if (end.status === 'checkmate') {
    const latestFen = pathFens[pathFens.length - 1];
    const matedSide = getTurnFromFen(latestFen);
    const mateDistance = Math.max(1, Math.ceil(depthFromCandPly / 2));
    return {
      isTerminal: true,
      scoreCp: null,
      scoreMate: matedSide === 'w' ? -mateDistance : mateDistance,
    };
  }
  return {
    isTerminal: true,
    scoreCp: 0,
    scoreMate: null,
  };
}

/**
 * Shamata Horizon Minimax (interactive candidate-tree expansion with N-ply Minimax back-propagation).
 * Supports single or multi-engine consensus, configurable tree depth (2-4 plies), terminal mate/stalemate/draw detection, and clean cancellation.
 */
export async function runHorizonTreeExploration(params: {
  tree: GameTree;
  nodeId: string;
  enginePath?: string;
  engines?: HorizonEngineSpec[];
  lang?: LanguageId;
  topCandidates?: number;
  repliesPerCandidate?: number;
  treeDepth?: 2 | 3 | 4;
  movetimeMs?: number;
  autoInsertToTree?: boolean;
  consensusMode?: HorizonConsensusMode;
  excludedCandidateUcis?: string[];
  isCanceled?: () => boolean;
  evaluateTopLines: (req: {
    engineId?: string;
    enginePath: string;
    fen: string;
    multiPv: number;
    movetimeMs: number;
    threads?: number;
    hash?: number;
    syzygyPath?: string;
    customOptions?: Record<string, string | number | boolean>;
  }) => Promise<HorizonCandidateLine[]>;
  onProgress?: (step: number, total: number, label: string, nodesEvaluated?: number) => void;
}): Promise<HorizonExplorationOutput> {
  const {
    tree,
    nodeId,
    enginePath,
    engines,
    lang = 'en',
    topCandidates = 3,
    repliesPerCandidate = 2,
    treeDepth = 2,
    movetimeMs = 280,
    autoInsertToTree = true,
    consensusMode = 'average',
    excludedCandidateUcis = [],
    isCanceled,
    evaluateTopLines,
    onProgress,
  } = params;

  const activeEngines: HorizonEngineSpec[] =
    engines && engines.length > 0
      ? engines
      : enginePath
        ? [{ id: 'primary', name: 'Engine', path: enginePath, color: '#C99A5B' }]
        : [];

  const rootNode = tree.nodes[nodeId];
  if (!rootNode || activeEngines.length === 0) {
    return {
      updatedTree: tree,
      branches: [],
      rootMinimaxCp: null,
      rootMinimaxMate: null,
      nodesEvaluated: 0,
    };
  }

  const excludedSet = new Set(excludedCandidateUcis);
  const rootTurn = getTurnFromFen(rootNode.fen);
  let nodesEvaluated = 0;

  const totalSteps = estimateTotalHorizonSteps(topCandidates, repliesPerCandidate, treeDepth);
  let completedSteps = 0;

  const evalPositionWithEngines = async (
    fen: string,
    multiPv: number,
    timeMs: number
  ): Promise<{
    mergedLines: HorizonCandidateLine[];
    perMoveEngineScores: Map<string, HorizonEngineScore[]>;
  }> => {
    const side = getTurnFromFen(fen);
    const results = await Promise.all(
      activeEngines.map(async (eng) => {
        const rawLines = await evaluateTopLines({
          engineId: eng.id,
          enginePath: eng.path,
          fen,
          multiPv,
          movetimeMs: timeMs,
          threads: eng.threads,
          hash: eng.hash,
          syzygyPath: eng.syzygyPath,
          customOptions: eng.customOptions,
        });
        const lines = rawLines.map((l) => ({
          ...l,
          scoreMate: normalizeMateScore(l.scoreMate, side),
        }));
        return { eng, lines };
      })
    );
    nodesEvaluated += activeEngines.length;

    const perMoveEngineScores = new Map<string, HorizonEngineScore[]>();
    const candidateMap = new Map<string, HorizonCandidateLine>();

    // Collect union of candidate moves across all active engines in priority order
    for (const r of results) {
      for (const l of r.lines) {
        if (!l.uciMove) continue;
        if (!candidateMap.has(l.uciMove)) {
          candidateMap.set(l.uciMove, l);
        }
      }
    }

    if (candidateMap.size === 0) {
      return { mergedLines: [], perMoveEngineScores };
    }

    const mergedLines: HorizonCandidateLine[] = [];
    for (const [uciMove, repLine] of candidateMap.entries()) {
      const explicitScores: HorizonEngineScore[] = [];
      const consensusInputs: Array<{ scoreCp: number | null; scoreMate: number | null }> = [];

      for (const r of results) {
        const found = r.lines.find((l) => l.uciMove === uciMove);
        if (found) {
          explicitScores.push({
            engineId: r.eng.id,
            engineName: r.eng.name,
            color: r.eng.color,
            scoreCp: found.scoreCp,
            scoreMate: found.scoreMate,
          });
          consensusInputs.push({ scoreCp: found.scoreCp, scoreMate: found.scoreMate });
        } else if (r.lines.length > 0) {
          // Engine ran and returned MultiPV lines, yet omitted this move -> slightly worse than its Nth line
          const tail = r.lines[r.lines.length - 1];
          const tailCapped = evalToCappedCp(tail.scoreCp, tail.scoreMate, 1500, side);
          const penalizedCp = side === 'w' ? tailCapped - 35 : tailCapped + 35;
          consensusInputs.push({ scoreCp: penalizedCp, scoreMate: null });
        }
      }

      perMoveEngineScores.set(uciMove, explicitScores);
      const combined = combineEngineEvaluations(consensusInputs, side, consensusMode);
      mergedLines.push({
        ...repLine,
        scoreCp: combined.scoreCp,
        scoreMate: combined.scoreMate,
      });
    }

    mergedLines.sort((a, b) => {
      const sa = evalToNumericScore(a.scoreCp, a.scoreMate, side);
      const sb = evalToNumericScore(b.scoreCp, b.scoreMate, side);
      return side === 'w' ? sb - sa : sa - sb;
    });

    return {
      mergedLines: mergedLines.slice(0, Math.max(1, multiPv)),
      perMoveEngineScores,
    };
  };

  onProgress?.(
    0,
    totalSteps,
    lang === 'nl' ? 'Kandidaatzetten bepalen...' : 'Identifying candidate moves...',
    nodesEvaluated
  );

  const rootTerm = evaluateTerminalPosition([rootNode.fen], 0);
  if (rootTerm.isTerminal) {
    return {
      updatedTree: tree,
      branches: [],
      rootMinimaxCp: rootTerm.scoreCp,
      rootMinimaxMate: rootTerm.scoreMate,
      nodesEvaluated,
    };
  }

  const requestWidth = Math.min(40, topCandidates + excludedSet.size);
  const rootEval = await evalPositionWithEngines(rootNode.fen, requestWidth, movetimeMs + 80);
  completedSteps += 1;

  const filteredRootLines = rootEval.mergedLines
    .filter((l) => !excludedSet.has(l.uciMove))
    .slice(0, topCandidates);

  if (isCanceled?.() || filteredRootLines.length === 0) {
    return {
      updatedTree: tree,
      branches: [],
      rootMinimaxCp: null,
      rootMinimaxMate: null,
      nodesEvaluated,
      canceled: Boolean(isCanceled?.()),
    };
  }

  const branches: HorizonBranchResult[] = [];

  const exploreRecursive = async (
    fen: string,
    pathFens: string[],
    depthRemaining: number,
    pathUci: string[],
    pathSan: string[],
    fallbackScore: { scoreCp: number | null; scoreMate: number | null }
  ): Promise<{
    scoreCp: number | null;
    scoreMate: number | null;
    lineUci: string[];
    lineSan: string[];
    endFen: string;
    bestFirstReplySan: string | null;
  }> => {
    const term = evaluateTerminalPosition(pathFens, pathUci.length);
    if (term.isTerminal) {
      return {
        scoreCp: term.scoreCp,
        scoreMate: term.scoreMate,
        lineUci: pathUci,
        lineSan: pathSan,
        endFen: fen,
        bestFirstReplySan: pathSan[1] ?? null,
      };
    }

    if (depthRemaining <= 0 || isCanceled?.()) {
      return {
        scoreCp: fallbackScore.scoreCp,
        scoreMate: fallbackScore.scoreMate,
        lineUci: pathUci,
        lineSan: pathSan,
        endFen: fen,
        bestFirstReplySan: pathSan[1] ?? null,
      };
    }

    const turn = getTurnFromFen(fen);
    const width =
      depthRemaining === treeDepth - 1
        ? repliesPerCandidate
        : Math.min(2, repliesPerCandidate);
    const timeSlice = Math.max(
      140,
      Math.round(movetimeMs * (depthRemaining === treeDepth - 1 ? 1 : 0.78))
    );

    const res = await evalPositionWithEngines(fen, width, timeSlice);
    completedSteps = Math.min(totalSteps - 1, completedSteps + 1);

    if (res.mergedLines.length === 0) {
      const recheck = evaluateTerminalPosition(pathFens, pathUci.length);
      return {
        scoreCp: recheck.isTerminal ? recheck.scoreCp : fallbackScore.scoreCp,
        scoreMate: recheck.isTerminal ? recheck.scoreMate : fallbackScore.scoreMate,
        lineUci: pathUci,
        lineSan: pathSan,
        endFen: fen,
        bestFirstReplySan: pathSan[1] ?? null,
      };
    }

    let bestOutcome: {
      scoreCp: number | null;
      scoreMate: number | null;
      lineUci: string[];
      lineSan: string[];
      endFen: string;
      bestFirstReplySan: string | null;
    } | null = null;

    for (const line of res.mergedLines) {
      if (isCanceled?.()) break;
      const played = playUciOnFen(fen, line.uciMove);
      if (!played) continue;

      onProgress?.(
        completedSteps,
        totalSteps,
        lang === 'nl'
          ? `Verken ${[...pathSan, played.san].join(' ')}...`
          : `Exploring ${[...pathSan, played.san].join(' ')}...`,
        nodesEvaluated
      );

      const nextPathFens = [...pathFens, played.fen];
      const nextUci = [...pathUci, line.uciMove];
      const nextSan = [...pathSan, played.san];
      const leafTerm = evaluateTerminalPosition(nextPathFens, nextUci.length);

      let outcome: {
        scoreCp: number | null;
        scoreMate: number | null;
        lineUci: string[];
        lineSan: string[];
        endFen: string;
        bestFirstReplySan: string | null;
      };

      if (leafTerm.isTerminal) {
        outcome = {
          scoreCp: leafTerm.scoreCp,
          scoreMate: leafTerm.scoreMate,
          lineUci: nextUci,
          lineSan: nextSan,
          endFen: played.fen,
          bestFirstReplySan: pathSan[1] ?? played.san,
        };
      } else if (depthRemaining > 1) {
        outcome = await exploreRecursive(
          played.fen,
          nextPathFens,
          depthRemaining - 1,
          nextUci,
          nextSan,
          { scoreCp: line.scoreCp, scoreMate: line.scoreMate }
        );
      } else {
        outcome = {
          scoreCp: line.scoreCp,
          scoreMate: line.scoreMate,
          lineUci: nextUci,
          lineSan: nextSan,
          endFen: played.fen,
          bestFirstReplySan: pathSan[1] ?? played.san,
        };
      }

      if (!bestOutcome) {
        bestOutcome = outcome;
      } else {
        const curSc = evalToNumericScore(outcome.scoreCp, outcome.scoreMate, turn);
        const bestSc = evalToNumericScore(bestOutcome.scoreCp, bestOutcome.scoreMate, turn);
        const isBetter = turn === 'w' ? curSc > bestSc : curSc < bestSc;
        if (isBetter) {
          bestOutcome = outcome;
        }
      }
    }

    return (
      bestOutcome ?? {
        scoreCp: fallbackScore.scoreCp,
        scoreMate: fallbackScore.scoreMate,
        lineUci: pathUci,
        lineSan: pathSan,
        endFen: fen,
        bestFirstReplySan: pathSan[1] ?? null,
      }
    );
  };

  for (let i = 0; i < filteredRootLines.length; i++) {
    if (isCanceled?.()) break;
    const cand = filteredRootLines[i];
    const playedCand = playUciOnFen(rootNode.fen, cand.uciMove);
    if (!playedCand) continue;

    onProgress?.(
      completedSteps,
      totalSteps,
      lang === 'nl'
        ? `Verken kandidaat ${playedCand.san}...`
        : `Exploring candidate ${playedCand.san}...`,
      nodesEvaluated
    );

    const candPathFens = [rootNode.fen, playedCand.fen];
    const outcome = await exploreRecursive(
      playedCand.fen,
      candPathFens,
      Math.max(1, treeDepth - 1),
      [cand.uciMove],
      [playedCand.san],
      { scoreCp: cand.scoreCp, scoreMate: cand.scoreMate }
    );

    const directCapped = evalToCappedCp(cand.scoreCp, cand.scoreMate, 1500, rootTurn);
    const minimaxCapped = evalToCappedCp(outcome.scoreCp, outcome.scoreMate, 1500, rootTurn);
    const swingCp = rootTurn === 'w' ? minimaxCapped - directCapped : directCapped - minimaxCapped;
    const moveEngineScores = rootEval.perMoveEngineScores.get(cand.uciMove);

    branches.push({
      candidateSan: playedCand.san,
      candidateUci: cand.uciMove,
      directCp: cand.scoreCp,
      directMate: cand.scoreMate,
      minimaxCp: outcome.scoreCp,
      minimaxMate: outcome.scoreMate,
      swingCp,
      bestReplySan: outcome.bestFirstReplySan,
      principalLineSan: outcome.lineSan,
      principalLineUci: outcome.lineUci,
      endFen: outcome.endFen,
      engineScores: moveEngineScores && moveEngineScores.length > 0 ? moveEngineScores : undefined,
    });
  }

  const canceled = Boolean(isCanceled?.());
  const sortedBranches = sortHorizonBranches(branches, rootTurn);
  const topRecommended =
    sortedBranches.find((b) => b.tag !== 'forbidden') ?? sortedBranches[0] ?? null;
  const rootMinimaxCp = topRecommended ? topRecommended.minimaxCp : null;
  const rootMinimaxMate = topRecommended ? topRecommended.minimaxMate : null;

  let nextTree = tree;
  if (autoInsertToTree && !canceled && sortedBranches.length > 0) {
    nextTree = applyHorizonBranchesToTree(
      tree,
      nodeId,
      sortedBranches,
      rootMinimaxCp,
      rootMinimaxMate
    );
  } else {
    nextTree = { ...tree, currentNodeId: nodeId };
  }

  onProgress?.(
    totalSteps,
    totalSteps,
    lang === 'nl' ? 'Boomverkenning voltooid.' : 'Tree exploration complete.',
    nodesEvaluated
  );

  return {
    updatedTree: nextTree,
    branches: sortedBranches,
    rootMinimaxCp,
    rootMinimaxMate,
    nodesEvaluated,
    canceled,
  };
}

export function serializeHorizonProject(project: HorizonProjectFile): string {
  return JSON.stringify(project, null, 2);
}

export function parseHorizonProject(rawJson: string): HorizonProjectFile | null {
  try {
    const cleaned = rawJson.replace(/^\uFEFF/, '').trim();
    const parsed = JSON.parse(cleaned) as Partial<HorizonProjectFile>;
    if (
      parsed.format !== 'shamata-horizon-v1' ||
      typeof parsed.rootFen !== 'string' ||
      !isValidFen(parsed.rootFen) ||
      !Array.isArray(parsed.branches)
    ) {
      return null;
    }
    const rootNodeUciPath = Array.isArray(parsed.rootNodeUciPath)
      ? parsed.rootNodeUciPath.filter((u): u is string => typeof u === 'string' && u.length > 0)
      : undefined;

    const validTags = new Set<HorizonBranchTag>(['none', 'forced', 'interesting', 'forbidden']);
    const sanitizedBranches: HorizonBranchResult[] = [];
    for (const rawBr of parsed.branches) {
      if (!rawBr || typeof rawBr !== 'object') continue;
      if (typeof rawBr.candidateUci !== 'string' || !rawBr.candidateUci.trim()) continue;
      if (typeof rawBr.candidateSan !== 'string' || !rawBr.candidateSan.trim()) continue;
      const pSan = Array.isArray(rawBr.principalLineSan)
        ? rawBr.principalLineSan.filter((s): s is string => typeof s === 'string' && s.length > 0)
        : [rawBr.candidateSan];
      const pUci = Array.isArray(rawBr.principalLineUci)
        ? rawBr.principalLineUci.filter((s): s is string => typeof s === 'string' && s.length > 0)
        : [rawBr.candidateUci];
      const safeEndFen =
        typeof rawBr.endFen === 'string' && isValidFen(rawBr.endFen)
          ? rawBr.endFen
          : parsed.rootFen;

      sanitizedBranches.push({
        candidateSan: rawBr.candidateSan,
        candidateUci: rawBr.candidateUci,
        directCp: typeof rawBr.directCp === 'number' ? rawBr.directCp : null,
        directMate: typeof rawBr.directMate === 'number' ? rawBr.directMate : null,
        minimaxCp: typeof rawBr.minimaxCp === 'number' ? rawBr.minimaxCp : null,
        minimaxMate: typeof rawBr.minimaxMate === 'number' ? rawBr.minimaxMate : null,
        swingCp: typeof rawBr.swingCp === 'number' ? rawBr.swingCp : 0,
        bestReplySan: typeof rawBr.bestReplySan === 'string' ? rawBr.bestReplySan : null,
        principalLineSan: pSan.length > 0 ? pSan : [rawBr.candidateSan],
        principalLineUci: pUci.length > 0 ? pUci : [rawBr.candidateUci],
        endFen: safeEndFen,
        engineScores: Array.isArray(rawBr.engineScores) ? rawBr.engineScores : undefined,
        tag: rawBr.tag && validTags.has(rawBr.tag) ? rawBr.tag : undefined,
        note: typeof rawBr.note === 'string' ? rawBr.note : undefined,
      });
    }

    return {
      format: 'shamata-horizon-v1',
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      title: typeof parsed.title === 'string' ? parsed.title : 'Horizon Minimax Project',
      rootFen: parsed.rootFen,
      pgn: typeof parsed.pgn === 'string' && parsed.pgn.trim() ? parsed.pgn : undefined,
      rootNodeUciPath: rootNodeUciPath && rootNodeUciPath.length > 0 ? rootNodeUciPath : undefined,
      config: { ...DEFAULT_HORIZON_CONFIG, ...(parsed.config ?? {}) },
      nodesEvaluated: typeof parsed.nodesEvaluated === 'number' ? parsed.nodesEvaluated : 0,
      branches: sanitizedBranches,
    };
  } catch {
    return null;
  }
}

function findNodeIdInTreeForHorizon(
  tree: GameTree,
  rootFen: string,
  uciPath?: string[]
): string | null {
  if (uciPath && uciPath.length > 0) {
    let cursorId = tree.rootId;
    let matchedAll = true;
    for (const uci of uciPath) {
      const node = tree.nodes[cursorId];
      if (!node) {
        matchedAll = false;
        break;
      }
      const nextId = node.children.find((cid) => tree.nodes[cid]?.uci === uci);
      if (!nextId) {
        matchedAll = false;
        break;
      }
      cursorId = nextId;
    }
    if (matchedAll && tree.nodes[cursorId]?.fen === rootFen) {
      return cursorId;
    }
  }
  const byFen = Object.values(tree.nodes).find((n) => n.fen === rootFen);
  return byFen ? byFen.id : null;
}

/**
 * Restores the underlying GameTree for a loaded Horizon project, preserving the
 * original PGN and navigating to the exact explored position when available.
 */
export function restoreHorizonProjectTree(
  project: HorizonProjectFile,
  currentTree?: GameTree
): GameTree {
  if (project.pgn) {
    const imported = importPgnToTree(project.pgn);
    if (imported) {
      const targetId = findNodeIdInTreeForHorizon(
        imported,
        project.rootFen,
        project.rootNodeUciPath
      );
      if (targetId) {
        return navigateToNode(imported, targetId);
      }
    }
  }

  if (currentTree) {
    const existingId = findNodeIdInTreeForHorizon(
      currentTree,
      project.rootFen,
      project.rootNodeUciPath
    );
    if (existingId) {
      return navigateToNode(currentTree, existingId);
    }
  }

  return createEmptyGameTree(project.rootFen, { Event: project.title });
}

/**
 * Merges newly deepened Horizon branches into an existing saved tree while preserving
 * manual Secondant tags/notes and retaining previously explored candidates.
 */
export function mergeHorizonBranches(
  existing: HorizonBranchResult[],
  incoming: HorizonBranchResult[],
  rootTurn: 'w' | 'b'
): HorizonBranchResult[] {
  const map = new Map<string, HorizonBranchResult>();
  for (const b of existing) {
    map.set(b.candidateUci, b);
  }
  for (const inc of incoming) {
    const prev = map.get(inc.candidateUci);
    map.set(inc.candidateUci, {
      ...inc,
      tag: prev?.tag ?? inc.tag,
      note: prev?.note ?? inc.note,
    });
  }
  return sortHorizonBranches(Array.from(map.values()), rootTurn);
}
