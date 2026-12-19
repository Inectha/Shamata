import { getTurnFromFen, normalizeEpd } from './chessRules';
import { addMoveToTree, createEmptyGameTree, getPathNodes } from './gameTree';
import type { GameTree, PieceColor, RepertoireChapter } from '../types/chess';

export interface SrsCardProgress {
  cardKey: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  lapses: number;
  dueAt: number;
  lastReviewedAt?: number;
}

export type SrsProgressStore = Record<string, SrsCardProgress>;

export interface RepertoireDecisionNode {
  cardKey: string;
  chapterId: string;
  nodeId: string;
  fen: string;
  epd: string;
  pathSan: string;
  expectedSans: string[];
  expectedChildIds: string[];
}

export interface ChapterSrsSummary {
  totalCards: number;
  dueCount: number;
  masteredCount: number;
  lapsedCount: number;
}

export interface RepertoireNoveltyScanNode {
  nodeId: string;
  fen: string;
  pathSan: string;
  repertoireChildSans: string[];
  isOpponentTurn: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function makeSrsCardKey(chapterId: string, fen: string): string {
  return `${chapterId}|${normalizeEpd(fen)}`;
}

/**
 * Walks ALL branches (mainline + every nested sideline) of a repertoire tree and extracts
 * every decision point where it is the player's turn and at least one repertoire move exists.
 */
export function extractRepertoireDecisionNodes(
  chapter: Pick<RepertoireChapter, 'id' | 'side'>,
  tree: GameTree
): RepertoireDecisionNode[] {
  const results: RepertoireDecisionNode[] = [];
  const seenKeys = new Set<string>();

  const walk = (nodeId: string, tokens: string[]) => {
    const node = tree.nodes[nodeId];
    if (!node || node.children.length === 0) return;

    const turn = getTurnFromFen(node.fen);
    if (turn === chapter.side) {
      const epd = normalizeEpd(node.fen);
      const cardKey = `${chapter.id}|${epd}`;
      if (!seenKeys.has(cardKey)) {
        seenKeys.add(cardKey);
        const childNodes = node.children
          .map((cid) => tree.nodes[cid])
          .filter((n): n is NonNullable<typeof n> => Boolean(n && n.san));
        if (childNodes.length > 0) {
          results.push({
            cardKey,
            chapterId: chapter.id,
            nodeId,
            fen: node.fen,
            epd,
            pathSan: tokens.join(' '),
            expectedSans: childNodes.map((c) => c.san),
            expectedChildIds: childNodes.map((c) => c.id),
          });
        }
      }
    }

    for (const cid of node.children) {
      const child = tree.nodes[cid];
      if (!child) continue;
      const moveLabel =
        child.turnBefore === 'w' ? `${child.moveNumber}.${child.san}` : child.san;
      walk(cid, [...tokens, moveLabel]);
    }
  };

  walk(tree.rootId, []);
  return results;
}

/**
 * Extracts all repertoire positions for the Novelty & Theory Deviation Scanner.
 */
export function extractNoveltyScanPositions(
  tree: GameTree,
  side: PieceColor,
  maxNodes = 250
): RepertoireNoveltyScanNode[] {
  const out: RepertoireNoveltyScanNode[] = [];
  const visited = new Set<string>();

  const walk = (nodeId: string, tokens: string[]) => {
    if (out.length >= maxNodes) return;
    const node = tree.nodes[nodeId];
    if (!node) return;
    const epd = normalizeEpd(node.fen);
    if (!visited.has(epd)) {
      visited.add(epd);
      const childSans = node.children
        .map((cid) => tree.nodes[cid]?.san)
        .filter((s): s is string => Boolean(s));
      const turn = getTurnFromFen(node.fen);
      out.push({
        nodeId,
        fen: node.fen,
        pathSan: tokens.join(' '),
        repertoireChildSans: childSans,
        isOpponentTurn: turn !== side,
      });
    }

    for (const cid of node.children) {
      const child = tree.nodes[cid];
      if (!child) continue;
      const moveLabel =
        child.turnBefore === 'w' ? `${child.moveNumber}.${child.san}` : child.san;
      walk(cid, [...tokens, moveLabel]);
    }
  };

  walk(tree.rootId, []);
  return out;
}

/**
 * SM-2 inspired Spaced Repetition scheduler for chess repertoire positions.
 */
export function recordSrsReview(
  store: SrsProgressStore,
  cardKey: string,
  wasCorrect: boolean,
  nowMs = Date.now()
): SrsProgressStore {
  const prev = store[cardKey] ?? {
    cardKey,
    intervalDays: 0,
    easeFactor: 2.3,
    repetitions: 0,
    lapses: 0,
    dueAt: 0,
  };

  let next: SrsCardProgress;
  if (wasCorrect) {
    const repetitions = prev.repetitions + 1;
    const intervalDays =
      repetitions === 1
        ? 1
        : repetitions === 2
          ? 3
          : Math.max(4, Math.round(prev.intervalDays * prev.easeFactor));
    const easeFactor = Math.min(2.8, Number((prev.easeFactor + 0.08).toFixed(2)));
    next = {
      cardKey,
      intervalDays,
      easeFactor,
      repetitions,
      lapses: prev.lapses,
      dueAt: nowMs + intervalDays * DAY_MS,
      lastReviewedAt: nowMs,
    };
  } else {
    next = {
      cardKey,
      intervalDays: 0,
      easeFactor: Math.max(1.3, Number((prev.easeFactor - 0.25).toFixed(2))),
      repetitions: 0,
      lapses: prev.lapses + 1,
      dueAt: nowMs,
      lastReviewedAt: nowMs,
    };
  }

  return {
    ...store,
    [cardKey]: next,
  };
}

export interface RepertoireLineSummary {
  lineNumber: number;
  leafNodeId: string;
  plyCount: number;
  lineText: string;
}

/**
 * Extracts a clean list of root-to-leaf variation lines inside a repertoire chapter
 * so the user can inspect, jump to, or drill any mainline or sideline.
 */
export function extractChapterLineSummaries(
  tree: GameTree,
  maxLines = 50
): RepertoireLineSummary[] {
  const out: RepertoireLineSummary[] = [];

  const walk = (nodeId: string, tokens: string[], plies: number) => {
    if (out.length >= maxLines) return;
    const node = tree.nodes[nodeId];
    if (!node) return;
    if (node.children.length === 0) {
      if (plies > 0) {
        out.push({
          lineNumber: out.length + 1,
          leafNodeId: nodeId,
          plyCount: plies,
          lineText: tokens.join(' '),
        });
      }
      return;
    }

    for (const cid of node.children) {
      const child = tree.nodes[cid];
      if (!child) continue;
      const tok = child.turnBefore === 'w' ? `${child.moveNumber}.${child.san}` : child.san;
      walk(cid, [...tokens, tok], plies + 1);
    }
  };

  walk(tree.rootId, [], 0);
  return out;
}

/**
 * Builds a clean single-line GameTree containing all moves from drillTree.rootId up to targetNodeId,
 * so SRS flashcards show full opening context inside Move Tree & Notation instead of a blank tree.
 */
export function buildPrefixTreeToNode(
  drillTree: GameTree,
  targetNodeId: string,
  eventTitle?: string
): GameTree {
  const root = drillTree.nodes[drillTree.rootId];
  let out = createEmptyGameTree(root?.fen, {
    ...drillTree.headers,
    Event: eventTitle || drillTree.headers.Event || 'SRS Drill',
  });
  const path = getPathNodes(drillTree, targetNodeId);
  for (let i = 1; i < path.length; i++) {
    const n = path[i];
    if (n.from && n.to) {
      out = addMoveToTree(out, n.from, n.to) ?? out;
    }
  }
  return out;
}

export function resetChapterSrsProgress(
  chapter: Pick<RepertoireChapter, 'id'>,
  store: SrsProgressStore
): SrsProgressStore {
  const prefix = `${chapter.id}|`;
  const next: SrsProgressStore = {};
  for (const [k, v] of Object.entries(store)) {
    if (!k.startsWith(prefix)) {
      next[k] = v;
    }
  }
  return next;
}

export function computeChapterSrsSummary(
  chapter: Pick<RepertoireChapter, 'id' | 'side'>,
  tree: GameTree,
  store: SrsProgressStore,
  nowMs = Date.now()
): ChapterSrsSummary {
  const nodes = extractRepertoireDecisionNodes(chapter, tree);
  let dueCount = 0;
  let masteredCount = 0;
  let lapsedCount = 0;

  for (const n of nodes) {
    const prog = store[n.cardKey];
    if (!prog || prog.dueAt <= nowMs) {
      dueCount += 1;
    }
    if (prog && prog.repetitions >= 2 && prog.intervalDays >= 3) {
      masteredCount += 1;
    }
    if (prog && prog.lapses > 0 && prog.repetitions === 0) {
      lapsedCount += 1;
    }
  }

  return {
    totalCards: nodes.length,
    dueCount,
    masteredCount,
    lapsedCount,
  };
}

export function buildSrsDrillQueue(
  chapter: Pick<RepertoireChapter, 'id' | 'side'>,
  tree: GameTree,
  store: SrsProgressStore,
  mode: 'srs' | 'random',
  nowMs = Date.now()
): RepertoireDecisionNode[] {
  const all = extractRepertoireDecisionNodes(chapter, tree);
  if (all.length <= 1) return all;

  if (mode === 'random') {
    const copy = [...all];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // SRS priority: (1) lapsed/due cards first, (2) unseen cards, (3) earliest dueAt
  const due = all.filter((n) => {
    const p = store[n.cardKey];
    return !p || p.dueAt <= nowMs;
  });

  const pool = due.length > 0 ? due : all;
  return [...pool].sort((a, b) => {
    const pa = store[a.cardKey];
    const pb = store[b.cardKey];
    const lapseDiff = (pb?.lapses ?? 0) - (pa?.lapses ?? 0);
    if (lapseDiff !== 0) return lapseDiff;
    return (pa?.dueAt ?? 0) - (pb?.dueAt ?? 0);
  });
}

/**
 * Builds an ordered drill queue strictly along one root-to-leaf variation line
 * so users can drill any specific sideline directly from Repertoire Studio.
 */
export function buildLineDrillQueue(
  chapter: Pick<RepertoireChapter, 'id' | 'side'>,
  tree: GameTree,
  leafNodeId: string
): RepertoireDecisionNode[] {
  const path = getPathNodes(tree, leafNodeId);
  const queue: RepertoireDecisionNode[] = [];
  const tokens: string[] = [];

  for (let i = 0; i < path.length - 1; i++) {
    const node = path[i];
    const nextNode = path[i + 1];
    if (!node || !nextNode) continue;

    if (getTurnFromFen(node.fen) === chapter.side && nextNode.san) {
      queue.push({
        cardKey: makeSrsCardKey(chapter.id, node.fen),
        chapterId: chapter.id,
        nodeId: node.id,
        fen: node.fen,
        epd: normalizeEpd(node.fen),
        pathSan: tokens.join(' '),
        expectedSans: [nextNode.san],
        expectedChildIds: [nextNode.id],
      });
    }

    const tok =
      nextNode.turnBefore === 'w' ? `${nextNode.moveNumber}.${nextNode.san}` : nextNode.san;
    tokens.push(tok);
  }

  return queue;
}
