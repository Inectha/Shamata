import type { GameTree, HorizonCandidateLine, LanguageId } from '../types/chess';
import { getTurnFromFen, playUciOnFen } from './chessRules';
import {
  appendUciLineToTree,
  createEmptyGameTree,
  importPgnToTree,
  navigateToNode,
  updateNodeEvaluation,
} from './gameTree';
import { formatEval } from './gmMetrics';

export function evalToNumericScore(scoreCp: number | null, scoreMate: number | null): number {
  if (scoreMate !== null) {
    return scoreMate > 0 ? 100000 - scoreMate * 100 : -100000 - scoreMate * 100;
  }
  return scoreCp ?? 0;
}

export type HorizonConsensusMode = 'average' | 'conservative' | 'primary';

export interface HorizonEngineSpec {
  id: string;
  name: string;
  path: string;
  color: string;
  threads?: number;
  hash?: number;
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

function combineEngineEvaluations(
  evals: Array<{ scoreCp: number | null; scoreMate: number | null }>,
  sideToMove: 'w' | 'b',
  mode: HorizonConsensusMode
): { scoreCp: number | null; scoreMate: number | null } {
  if (evals.length === 0) return { scoreCp: null, scoreMate: null };
  if (evals.length === 1 || mode === 'primary') return evals[0];

  if (mode === 'conservative') {
    let worst = evals[0];
    let worstScore = evalToNumericScore(worst.scoreCp, worst.scoreMate);
    for (let i = 1; i < evals.length; i++) {
      const s = evalToNumericScore(evals[i].scoreCp, evals[i].scoreMate);
      const isWorse = sideToMove === 'w' ? s < worstScore : s > worstScore;
      if (isWorse) {
        worst = evals[i];
        worstScore = s;
      }
    }
    return worst;
  }

  // 'average' consensus (prefer mate if all/majority see mate, otherwise average numerical cp)
  const mateEvals = evals.filter((e) => e.scoreMate !== null);
  if (mateEvals.length === evals.length) {
    const avgMate = Math.round(
      mateEvals.reduce((acc, e) => acc + (e.scoreMate ?? 0), 0) / mateEvals.length
    );
    return { scoreCp: null, scoreMate: avgMate === 0 ? 1 : avgMate };
  }
  const cpVals = evals.map((e) => evalToNumericScore(e.scoreCp, e.scoreMate));
  const avgCp = Math.round(cpVals.reduce((a, b) => a + b, 0) / cpVals.length);
  return { scoreCp: Math.max(-9999, Math.min(9999, avgCp)), scoreMate: null };
}

/**
 * Shamata Horizon Minimax (interactive candidate-tree expansion with N-ply Minimax back-propagation).
 * Supports single or multi-engine consensus, configurable tree depth (2-4 plies), and cancellation.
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
  isCanceled?: () => boolean;
  evaluateTopLines: (req: {
    enginePath: string;
    fen: string;
    multiPv: number;
    movetimeMs: number;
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

  const rootTurn = getTurnFromFen(rootNode.fen);
  let nodesEvaluated = 0;

  // Estimate total steps for clean progress display
  const depthFactor = treeDepth >= 4 ? 1 + repliesPerCandidate * 2 : treeDepth === 3 ? 2 : 1;
  const totalSteps = 1 + topCandidates * depthFactor;
  let completedSteps = 0;

  const evalPositionWithEngines = async (
    fen: string,
    multiPv: number,
    timeMs: number
  ): Promise<{
    primaryLines: HorizonCandidateLine[];
    perEngineTop: HorizonEngineScore[];
    combinedRootEval: { scoreCp: number | null; scoreMate: number | null } | null;
  }> => {
    const results = await Promise.all(
      activeEngines.map(async (eng) => {
        const lines = await evaluateTopLines({
          enginePath: eng.path,
          fen,
          multiPv,
          movetimeMs: timeMs,
        });
        return { eng, lines };
      })
    );
    nodesEvaluated += activeEngines.length;

    const primaryLines = results[0]?.lines ?? [];
    const perEngineTop: HorizonEngineScore[] = results
      .filter((r) => r.lines.length > 0)
      .map((r) => ({
        engineName: r.eng.name,
        color: r.eng.color,
        scoreCp: r.lines[0].scoreCp,
        scoreMate: r.lines[0].scoreMate,
      }));

    // Re-score primary candidate moves using multi-engine consensus when >=2 engines ran
    if (results.length > 1 && primaryLines.length > 0) {
      const side = getTurnFromFen(fen);
      const merged = primaryLines.map((line) => {
        const matchingScores: Array<{ scoreCp: number | null; scoreMate: number | null }> = [
          { scoreCp: line.scoreCp, scoreMate: line.scoreMate },
        ];
        for (let i = 1; i < results.length; i++) {
          const match = results[i].lines.find((l) => l.uciMove === line.uciMove);
          if (match) {
            matchingScores.push({ scoreCp: match.scoreCp, scoreMate: match.scoreMate });
          }
        }
        const combined = combineEngineEvaluations(matchingScores, side, consensusMode);
        return { ...line, scoreCp: combined.scoreCp, scoreMate: combined.scoreMate };
      });
      const combinedRootEval =
        perEngineTop.length > 0 ? combineEngineEvaluations(perEngineTop, side, consensusMode) : null;
      return { primaryLines: merged, perEngineTop, combinedRootEval };
    }

    return {
      primaryLines,
      perEngineTop,
      combinedRootEval:
        primaryLines[0] ? { scoreCp: primaryLines[0].scoreCp, scoreMate: primaryLines[0].scoreMate } : null,
    };
  };

  onProgress?.(
    0,
    totalSteps,
    lang === 'nl' ? 'Kandidaatzetten bepalen...' : 'Identifying candidate moves...',
    nodesEvaluated
  );

  const rootEval = await evalPositionWithEngines(rootNode.fen, topCandidates, movetimeMs + 80);
  completedSteps += 1;

  if (isCanceled?.() || rootEval.primaryLines.length === 0) {
    return {
      updatedTree: tree,
      branches: [],
      rootMinimaxCp: null,
      rootMinimaxMate: null,
      nodesEvaluated,
      canceled: Boolean(isCanceled?.()),
    };
  }

  let nextTree = tree;
  const branches: HorizonBranchResult[] = [];

  // Recursive Minimax helper for plies 2..treeDepth
  const exploreRecursive = async (
    fen: string,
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
    const width = depthRemaining === treeDepth - 1 ? repliesPerCandidate : Math.min(2, repliesPerCandidate);
    const timeSlice = Math.max(140, Math.round(movetimeMs * (depthRemaining === treeDepth - 1 ? 1 : 0.78)));

    const res = await evalPositionWithEngines(fen, width, timeSlice);
    completedSteps = Math.min(totalSteps - 1, completedSteps + 1);

    if (res.primaryLines.length === 0) {
      return {
        scoreCp: fallbackScore.scoreCp,
        scoreMate: fallbackScore.scoreMate,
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

    for (const line of res.primaryLines) {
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

      let outcome: {
        scoreCp: number | null;
        scoreMate: number | null;
        lineUci: string[];
        lineSan: string[];
        endFen: string;
        bestFirstReplySan: string | null;
      };

      if (depthRemaining > 1) {
        outcome = await exploreRecursive(
          played.fen,
          depthRemaining - 1,
          [...pathUci, line.uciMove],
          [...pathSan, played.san],
          { scoreCp: line.scoreCp, scoreMate: line.scoreMate }
        );
      } else {
        outcome = {
          scoreCp: line.scoreCp,
          scoreMate: line.scoreMate,
          lineUci: [...pathUci, line.uciMove],
          lineSan: [...pathSan, played.san],
          endFen: played.fen,
          bestFirstReplySan: pathSan[1] ?? played.san,
        };
      }

      if (autoInsertToTree) {
        const lineEvalStr = formatEval(outcome.scoreCp, outcome.scoreMate);
        nextTree = appendUciLineToTree(
          nextTree,
          nodeId,
          outcome.lineUci,
          lang === 'nl'
            ? `Horizon Minimax: ${lineEvalStr}`
            : `Horizon Minimax: ${lineEvalStr}`
        );
      }

      if (!bestOutcome) {
        bestOutcome = outcome;
      } else {
        const curSc = evalToNumericScore(outcome.scoreCp, outcome.scoreMate);
        const bestSc = evalToNumericScore(bestOutcome.scoreCp, bestOutcome.scoreMate);
        // Side to move at `fen` chooses best move (White maximizes, Black minimizes)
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

  for (let i = 0; i < rootEval.primaryLines.length; i++) {
    if (isCanceled?.()) break;
    const cand = rootEval.primaryLines[i];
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

    const outcome = await exploreRecursive(
      playedCand.fen,
      Math.max(1, treeDepth - 1),
      [cand.uciMove],
      [playedCand.san],
      { scoreCp: cand.scoreCp, scoreMate: cand.scoreMate }
    );

    const directNum = evalToNumericScore(cand.scoreCp, cand.scoreMate);
    const minimaxNum = evalToNumericScore(outcome.scoreCp, outcome.scoreMate);
    const swingCp = rootTurn === 'w' ? minimaxNum - directNum : directNum - minimaxNum;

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
      engineScores: rootEval.perEngineTop.length > 0 ? rootEval.perEngineTop : undefined,
    });
  }

  // Minimax back-propagation to root: rootTurn chooses best candidate
  let rootMinimaxCp: number | null = null;
  let rootMinimaxMate: number | null = null;
  if (branches.length > 0) {
    branches.sort((a, b) => {
      const sa = evalToNumericScore(a.minimaxCp, a.minimaxMate);
      const sb = evalToNumericScore(b.minimaxCp, b.minimaxMate);
      return rootTurn === 'w' ? sb - sa : sa - sb;
    });
    rootMinimaxCp = branches[0].minimaxCp;
    rootMinimaxMate = branches[0].minimaxMate;
    if (autoInsertToTree) {
      nextTree = updateNodeEvaluation(nextTree, nodeId, rootMinimaxCp, rootMinimaxMate);
    }
  }

  // Keep user anchored on the explored root node so they can inspect all newly expanded branches!
  nextTree = { ...nextTree, currentNodeId: nodeId };
  onProgress?.(
    totalSteps,
    totalSteps,
    lang === 'nl' ? 'Boomverkenning voltooid.' : 'Tree exploration complete.',
    nodesEvaluated
  );

  return {
    updatedTree: nextTree,
    branches,
    rootMinimaxCp,
    rootMinimaxMate,
    nodesEvaluated,
    canceled: Boolean(isCanceled?.()),
  };
}

export function serializeHorizonProject(project: HorizonProjectFile): string {
  return JSON.stringify(project, null, 2);
}

export function parseHorizonProject(rawJson: string): HorizonProjectFile | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<HorizonProjectFile>;
    if (
      parsed.format !== 'shamata-horizon-v1' ||
      typeof parsed.rootFen !== 'string' ||
      !Array.isArray(parsed.branches)
    ) {
      return null;
    }
    const rootNodeUciPath = Array.isArray(parsed.rootNodeUciPath)
      ? parsed.rootNodeUciPath.filter((u): u is string => typeof u === 'string' && u.length > 0)
      : undefined;
    return {
      format: 'shamata-horizon-v1',
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      title: typeof parsed.title === 'string' ? parsed.title : 'Horizon Minimax Project',
      rootFen: parsed.rootFen,
      pgn: typeof parsed.pgn === 'string' && parsed.pgn.trim() ? parsed.pgn : undefined,
      rootNodeUciPath: rootNodeUciPath && rootNodeUciPath.length > 0 ? rootNodeUciPath : undefined,
      config: { ...DEFAULT_HORIZON_CONFIG, ...(parsed.config ?? {}) },
      nodesEvaluated: typeof parsed.nodesEvaluated === 'number' ? parsed.nodesEvaluated : 0,
      branches: parsed.branches,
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
  return Array.from(map.values()).sort((a, b) => {
    const sa = evalToNumericScore(a.minimaxCp, a.minimaxMate);
    const sb = evalToNumericScore(b.minimaxCp, b.minimaxMate);
    return rootTurn === 'w' ? sb - sa : sa - sb;
  });
}
