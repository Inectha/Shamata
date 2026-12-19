import type { BatchEvalResultItem, GameTree, LanguageId } from '../types/chess';
import { playUciOnFen } from './chessRules';
import {
  classifyGameEvaluations,
  getMainlineNodes,
  setNodeComment,
} from './gameTree';

export type BroadcastPresetId = 'fast' | 'standard' | 'deep' | 'custom';
export type BroadcastSideFilter = 'both' | 'w' | 'b';
export type RefutationThresholdId = 'inaccuracy' | 'mistake' | 'blunder';

export interface BroadcastAnalysisConfig {
  preset: BroadcastPresetId;
  movetimeMs: number;
  engineId?: string;
  side: BroadcastSideFilter;
  startMoveNumber: number;
  annotateNags: boolean;
  addBroadcastComments: boolean;
  addEvalTags: boolean;
  insertRefutations: boolean;
  refutationThreshold: RefutationThresholdId;
  preserveExistingComments: boolean;
}

export const DEFAULT_BROADCAST_ANALYSIS_CONFIG: BroadcastAnalysisConfig = {
  preset: 'standard',
  movetimeMs: 600,
  side: 'both',
  startMoveNumber: 1,
  annotateNags: true,
  addBroadcastComments: true,
  addEvalTags: true,
  insertRefutations: true,
  refutationThreshold: 'mistake',
  preserveExistingComments: true,
};

export interface BroadcastEvalItem {
  nodeId: string;
  fen: string;
  evalCp: number | null;
  evalMate: number | null;
  bestMoveUci?: string;
  pvSan?: string[];
}

export interface BroadcastTurningPoint {
  nodeId: string;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  lossCp: number;
  classification: 'inaccuracy' | 'mistake' | 'blunder';
  headline: string;
}

export interface BroadcastAnalysisReport {
  tree: GameTree;
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteAcpl: number;
  blackAcpl: number;
  rawCounts: ReturnType<typeof classifyGameEvaluations>['counts'];
  counts: {
    brilliant: number;
    best: number;
    good: number;
    inaccuracy: number;
    mistake: number;
    blunder: number;
  };
  turningPoints: BroadcastTurningPoint[];
  summaryText: string;
  analyzedMoves: number;
}

function scoreToCp(evalCp: number | null | undefined, evalMate: number | null | undefined): number {
  if (typeof evalMate === 'number' && evalMate !== 0) {
    return evalMate > 0 ? 1200 : -1200;
  }
  if (typeof evalCp === 'number' && Number.isFinite(evalCp)) {
    return Math.max(-1200, Math.min(1200, evalCp));
  }
  return 0;
}

function formatEvalShort(cp: number): string {
  const pawns = (cp / 100).toFixed(2);
  return cp >= 0 ? `+${pawns}` : pawns;
}

function formatEvalDisplay(
  evalCp: number | null | undefined,
  evalMate: number | null | undefined
): string {
  if (typeof evalMate === 'number' && evalMate !== 0) {
    return evalMate > 0 ? `#${evalMate}` : `-#${Math.abs(evalMate)}`;
  }
  return formatEvalShort(scoreToCp(evalCp, evalMate));
}

function formatPgnEvalTag(
  evalCp: number | null | undefined,
  evalMate: number | null | undefined
): string {
  if (typeof evalMate === 'number' && evalMate !== 0) {
    return `[%eval #${evalMate}]`;
  }
  const cp = scoreToCp(evalCp, evalMate);
  return `[%eval ${(cp / 100).toFixed(2)}]`;
}

const REFUTATION_THRESHOLD_RANK: Record<RefutationThresholdId, number> = {
  inaccuracy: 1,
  mistake: 2,
  blunder: 3,
};

function mergeComment(existing: string | undefined, addition: string, preserve: boolean): string {
  const cleanAdd = addition.trim();
  if (!cleanAdd) return existing ?? '';
  if (!preserve || !existing || !existing.trim()) return cleanAdd;
  if (existing.includes(cleanAdd)) return existing;
  return `${existing.trim()} | ${cleanAdd}`;
}

export function buildBroadcastAnalysisReport(
  originalTree: GameTree,
  results: BatchEvalResultItem[],
  config: BroadcastAnalysisConfig,
  lang: LanguageId
): BroadcastAnalysisReport {
  const isNl = lang === 'nl';
  const reviewed = classifyGameEvaluations(originalTree, results);
  let workingTree = reviewed.tree;

  if (!config.annotateNags) {
    const nextNodes = { ...workingTree.nodes };
    for (const [id, orig] of Object.entries(originalTree.nodes)) {
      if (nextNodes[id]) {
        nextNodes[id] = { ...nextNodes[id], nags: [...(orig.nags ?? [])] };
      }
    }
    workingTree = { ...workingTree, nodes: nextNodes };
  }

  const evalByNodeId = new Map<string, BatchEvalResultItem>();
  for (const r of results) {
    evalByNodeId.set(r.nodeId, r);
  }

  const mainline = getMainlineNodes(workingTree);
  const startPly = Math.max(0, (Math.max(1, Math.round(config.startMoveNumber)) - 1) * 2);

  let whiteLossSum = 0;
  let whiteMovesCount = 0;
  let blackLossSum = 0;
  let blackMovesCount = 0;

  const counts = {
    brilliant: 0,
    best: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };

  const turningCandidates: BroadcastTurningPoint[] = [];

  for (let i = 0; i < mainline.length; i++) {
    const node = mainline[i];
    if (node.id === workingTree.rootId || node.ply === 0) continue;
    const moveIndex = node.ply - 1;
    if (moveIndex < startPly) continue;
    const isWhiteMove = node.ply % 2 === 1;
    const moveColor: 'w' | 'b' = isWhiteMove ? 'w' : 'b';
    if (config.side !== 'both' && config.side !== moveColor) continue;

    const prevNodeId = node.parentId ?? workingTree.rootId;
    const beforeEval = evalByNodeId.get(prevNodeId);
    const afterEval = evalByNodeId.get(node.id);
    if (!beforeEval || !afterEval) continue;

    const beforeCp = scoreToCp(beforeEval.scoreCp ?? null, beforeEval.scoreMate ?? null);
    const afterCp = scoreToCp(afterEval.scoreCp ?? null, afterEval.scoreMate ?? null);
    const lossCp = Math.max(0, isWhiteMove ? beforeCp - afterCp : afterCp - beforeCp);

    if (isWhiteMove) {
      whiteLossSum += lossCp;
      whiteMovesCount += 1;
    } else {
      blackLossSum += lossCp;
      blackMovesCount += 1;
    }

    const moveNum = Math.floor(moveIndex / 2) + 1;
    let classification: 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' = 'good';
    const treeClass = node.classification;
    if (treeClass === 'blunder') {
      classification = 'blunder';
      counts.blunder += 1;
    } else if (treeClass === 'mistake') {
      classification = 'mistake';
      counts.mistake += 1;
    } else if (treeClass === 'inaccuracy') {
      classification = 'inaccuracy';
      counts.inaccuracy += 1;
    } else if (treeClass === 'best' || treeClass === 'great' || treeClass === 'brilliant') {
      classification = 'best';
      counts.best += 1;
    } else if (treeClass === 'book' || treeClass === 'good') {
      classification = 'good';
      counts.good += 1;
    } else if (lossCp >= 200) {
      classification = 'blunder';
      counts.blunder += 1;
    } else if (lossCp >= 100) {
      classification = 'mistake';
      counts.mistake += 1;
    } else if (lossCp >= 50) {
      classification = 'inaccuracy';
      counts.inaccuracy += 1;
    } else if (lossCp <= 12) {
      classification = 'best';
      counts.best += 1;
    } else {
      counts.good += 1;
    }

    const beforeLabel = formatEvalDisplay(beforeEval.scoreCp, beforeEval.scoreMate);
    const afterLabel = formatEvalDisplay(afterEval.scoreCp, afterEval.scoreMate);

    if (classification === 'inaccuracy' || classification === 'mistake' || classification === 'blunder') {
      const headline = isNl
        ? `${moveNum}.${isWhiteMove ? '' : '..'} ${node.san}: ${
            classification === 'blunder'
              ? 'beslissende blunder'
              : classification === 'mistake'
                ? 'serieuze fout'
                : 'onnauwkeurigheid'
          } (${beforeLabel} → ${afterLabel})`
        : `${moveNum}.${isWhiteMove ? '' : '..'} ${node.san}: ${
            classification === 'blunder'
              ? 'decisive blunder'
              : classification === 'mistake'
                ? 'serious mistake'
                : 'inaccuracy'
          } (${beforeLabel} → ${afterLabel})`;

      turningCandidates.push({
        nodeId: node.id,
        moveNumber: moveNum,
        color: moveColor,
        san: node.san,
        evalBeforeCp: beforeCp,
        evalAfterCp: afterCp,
        lossCp,
        classification,
        headline,
      });
    }

    // Build optional Shamata Broadcast commentary & standard PGN [%eval] tag
    const parts: string[] = [];
    if (config.addEvalTags) {
      parts.push(formatPgnEvalTag(afterEval.scoreCp, afterEval.scoreMate));
    }
    if (config.addBroadcastComments) {
      if (classification === 'blunder') {
        parts.push(
          isNl
            ? `Keerpunt: ${node.san} geeft de stelling weg (${beforeLabel} → ${afterLabel}).`
            : `Turning point: ${node.san} gives away the position (${beforeLabel} → ${afterLabel}).`
        );
      } else if (classification === 'mistake') {
        parts.push(
          isNl
            ? `Fout: ${node.san} verliest terrein (${beforeLabel} → ${afterLabel}).`
            : `Mistake: ${node.san} concedes significant ground (${beforeLabel} → ${afterLabel}).`
        );
      } else if (classification === 'inaccuracy' && lossCp >= 65) {
        parts.push(
          isNl
            ? `Onnauwkeurigheid: een scherpere voortzetting had het voordeel beter vastgehouden.`
            : `Inaccuracy: a sharper continuation would have kept tighter control.`
        );
      }
    }
    const thresholdRank = REFUTATION_THRESHOLD_RANK[config.refutationThreshold] ?? 2;
    const classificationRank =
      classification === 'blunder'
        ? 3
        : classification === 'mistake'
          ? 2
          : classification === 'inaccuracy'
            ? 1
            : 0;
    if (
      config.insertRefutations &&
      classificationRank >= thresholdRank &&
      beforeEval.bestMoveUci
    ) {
      const bestUci = beforeEval.bestMoveUci.trim().toLowerCase();
      const playedUci = (node.uci ?? '').trim().toLowerCase();
      if (bestUci && bestUci !== playedUci) {
        const bestMoveLabel =
          playUciOnFen(beforeEval.fen, bestUci)?.san ?? beforeEval.bestMoveUci.trim();
        parts.push(isNl ? `Beter was ${bestMoveLabel}.` : `Better was ${bestMoveLabel}.`);
      }
    }

    if (parts.length > 0) {
      const existing = workingTree.nodes[node.id]?.comment;
      const merged = mergeComment(existing, parts.join(' '), config.preserveExistingComments);
      workingTree = setNodeComment(workingTree, node.id, merged);
    }
  }

  turningCandidates.sort((a, b) => b.lossCp - a.lossCp);
  const turningPoints = turningCandidates.slice(0, 3);

  const whiteAcpl = whiteMovesCount > 0 ? Math.round(whiteLossSum / whiteMovesCount) : 0;
  const blackAcpl = blackMovesCount > 0 ? Math.round(blackLossSum / blackMovesCount) : 0;
  const totalAnalyzed = whiteMovesCount + blackMovesCount;

  const summaryText = isNl
    ? totalAnalyzed === 0
      ? 'Geen zetten geanalyseerd binnen het gekozen bereik.'
      : turningPoints.length === 0
        ? `Zeer solide partij zonder grote fouten (Wit ${reviewed.whiteAccuracy}% · ${whiteAcpl} ACPL, Zwart ${reviewed.blackAccuracy}% · ${blackAcpl} ACPL).`
        : `Wit noteerde ${reviewed.whiteAccuracy}% nauwkeurigheid (${whiteAcpl} ACPL) en Zwart ${reviewed.blackAccuracy}% (${blackAcpl} ACPL). Het grootste keerpunt viel bij ${turningPoints[0].headline}.`
    : totalAnalyzed === 0
      ? 'No moves analyzed inside the selected range.'
      : turningPoints.length === 0
        ? `Very solid game without major errors (White ${reviewed.whiteAccuracy}% · ${whiteAcpl} ACPL, Black ${reviewed.blackAccuracy}% · ${blackAcpl} ACPL).`
        : `White scored ${reviewed.whiteAccuracy}% accuracy (${whiteAcpl} ACPL) and Black ${reviewed.blackAccuracy}% (${blackAcpl} ACPL). The biggest turning point came at ${turningPoints[0].headline}.`;

  return {
    tree: workingTree,
    whiteAccuracy: reviewed.whiteAccuracy,
    blackAccuracy: reviewed.blackAccuracy,
    whiteAcpl,
    blackAcpl,
    rawCounts: reviewed.counts,
    counts,
    turningPoints,
    summaryText,
    analyzedMoves: totalAnalyzed,
  };
}
