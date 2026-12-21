import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { getTurnFromFen, normalizeEpd } from './chessRules';
import {
  addMoveAtNode,
  addMoveToTree,
  createEmptyGameTree,
  getPathNodes,
  importPgnToTree,
} from './gameTree';
import type { GameTree, PieceColor, PieceRole, RepertoireChapter } from '../types/chess';
import {
  computeFsrsRetrievability,
  createEmptyFsrsCard,
  FSRS_DEFAULT_RETENTION,
  migrateSm2CardToFsrs,
  sanitizeTargetRetention,
  scheduleFsrsReview,
  type FsrsCardState,
  type FsrsRating,
} from './repertoireFsrs';

export function extractPromotionFromUci(uci?: string): PieceRole | undefined {
  if (!uci || uci.length !== 5) return undefined;
  switch (uci[4].toLowerCase()) {
    case 'q':
      return 'queen';
    case 'r':
      return 'rook';
    case 'b':
      return 'bishop';
    case 'n':
      return 'knight';
    default:
      return undefined;
  }
}

export interface SrsCardProgress {
  cardKey: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  lapses: number;
  dueAt: number;
  lastReviewedAt?: number;
  fsrs?: FsrsCardState;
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
export function canonicalTranspositionEpd(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) return normalizeEpd(fen);
  const [board, turn, castling, ep] = parts;
  if (!ep || ep === '-') {
    return `${board} ${turn} ${castling} -`;
  }
  try {
    const setupRes = parseFen(fen);
    if (setupRes.isOk) {
      const posRes = Chess.fromSetup(setupRes.unwrap());
      if (posRes.isOk) {
        const pos = posRes.unwrap();
        if (pos.epSquare !== undefined) {
          const epFile = pos.epSquare % 8;
          const pawnColor = pos.turn;
          for (const [fromSq, dests] of pos.allDests()) {
            const piece = pos.board.get(fromSq);
            if (piece?.role === 'pawn' && piece.color === pawnColor && dests.has(pos.epSquare)) {
              if ((fromSq % 8) !== epFile) {
                return `${board} ${turn} ${castling} ${ep}`;
              }
            }
          }
        }
      }
    }
  } catch {
    // ignore and strip ep
  }
  return `${board} ${turn} ${castling} -`;
}

export function resolveSrsCardProgress(
  store: SrsProgressStore,
  chapterId: string,
  side: PieceColor,
  fen: string
): SrsCardProgress | undefined {
  return (
    store[buildTranspositionSrsKey(fen, side)] ??
    store[buildTranspositionSrsKey(fen)] ??
    store[makeSrsCardKey(chapterId, fen)]
  );
}

export function extractRepertoireDecisionNodes(
  chapter: Pick<RepertoireChapter, 'id' | 'side'>,
  tree: GameTree,
  opts?: { useTranspositionKeys?: boolean }
): RepertoireDecisionNode[] {
  const results: RepertoireDecisionNode[] = [];
  const seenKeys = new Set<string>();

  const walk = (nodeId: string, tokens: string[]) => {
    const node = tree.nodes[nodeId];
    if (!node || node.children.length === 0) return;

    const turn = getTurnFromFen(node.fen);
    if (turn === chapter.side) {
      const epd = normalizeEpd(node.fen);
      const cardKey = opts?.useTranspositionKeys
        ? buildTranspositionSrsKey(node.fen, chapter.side)
        : `${chapter.id}|${epd}`;
      if (!seenKeys.has(cardKey)) {
        seenKeys.add(cardKey);
        const allChildNodes = node.children
          .map((cid) => tree.nodes[cid])
          .filter((n): n is NonNullable<typeof n> => Boolean(n && n.san));
        const NEGATIVE_MOVE_NAGS = new Set([2, 4, 6]); // ?, ??, ?!
        const goodChildNodes = allChildNodes.filter(
          (n) => !(n.nags ?? []).some((nag) => NEGATIVE_MOVE_NAGS.has(nag))
        );
        const childNodes = goodChildNodes.length > 0 ? goodChildNodes : allChildNodes;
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
        child.turnBefore === 'w'
          ? `${child.moveNumber}.${child.san}`
          : tokens.length === 0
            ? `${child.moveNumber}...${child.san}`
            : child.san;
      walk(cid, [...tokens, moveLabel]);
    }
  };

  walk(tree.rootId, []);
  return results;
}

/**
 * Extracts all repertoire positions for the Novelty & Theory Deviation Scanner.
 */
export function extractNoveltyScanPositionsWithMeta(
  tree: GameTree,
  side: PieceColor,
  maxNodes = 250
): { positions: RepertoireNoveltyScanNode[]; truncated: boolean; totalUniquePositions: number } {
  const out: RepertoireNoveltyScanNode[] = [];
  const visited = new Set<string>();
  let truncated = false;

  const walk = (nodeId: string, tokens: string[]) => {
    const node = tree.nodes[nodeId];
    if (!node) return;
    const epd = normalizeEpd(node.fen);
    if (!visited.has(epd)) {
      visited.add(epd);
      if (out.length < maxNodes) {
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
      } else {
        truncated = true;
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
  return { positions: out, truncated, totalUniquePositions: visited.size };
}

export function extractNoveltyScanPositions(
  tree: GameTree,
  side: PieceColor,
  maxNodes = 250
): RepertoireNoveltyScanNode[] {
  return extractNoveltyScanPositionsWithMeta(tree, side, maxNodes).positions;
}

/**
 * Ensures an SrsCardProgress entry has an FSRS-6 v2 state migrated cleanly from SM-2 without altering dueAt.
 */
export function ensureFsrsCardState(
  cardKey: string,
  entry: SrsCardProgress | undefined,
  nowMs = Date.now()
): FsrsCardState {
  if (entry?.fsrs && entry.fsrs.schemaVersion === 2) {
    return entry.fsrs;
  }
  if (!entry) {
    return createEmptyFsrsCard(cardKey, nowMs);
  }
  return migrateSm2CardToFsrs(entry, nowMs);
}

/**
 * Non-destructively migrates an entire SrsProgressStore from SM-2 to FSRS-6,
 * keeping every card's dueAt and tx::side::epd key untouched.
 */
export function migrateSrsStoreToFsrs6(
  store: SrsProgressStore,
  nowMs = Date.now()
): { store: SrsProgressStore; migratedCount: number; hadLegacySm2Cards: boolean } {
  let migratedCount = 0;
  let hadLegacySm2Cards = false;
  const nextStore: SrsProgressStore = {};

  for (const [key, entry] of Object.entries(store)) {
    if (!entry || typeof entry !== 'object') continue;
    if (entry.fsrs && entry.fsrs.schemaVersion === 2) {
      nextStore[key] = entry;
      continue;
    }
    hadLegacySm2Cards = true;
    migratedCount += 1;
    const fsrs = migrateSm2CardToFsrs({ ...entry, cardKey: entry.cardKey || key }, nowMs);
    nextStore[key] = {
      ...entry,
      cardKey: entry.cardKey || key,
      dueAt: fsrs.dueAt,
      fsrs,
    };
  }

  return { store: nextStore, migratedCount, hadLegacySm2Cards };
}

/**
 * Records an FSRS-6 graded review (Again=1, Hard=2, Good=3, Easy=4) while keeping SrsCardProgress fields synced.
 */
export function recordFsrsSrsReview(
  store: SrsProgressStore,
  cardKey: string,
  rating: FsrsRating,
  options?: {
    requestRetention?: number;
    nowMs?: number;
    previousEntrySnapshot?: SrsCardProgress;
  }
): SrsProgressStore {
  const nowMs = options?.nowMs ?? Date.now();
  const baseEntry = options?.previousEntrySnapshot !== undefined
    ? options.previousEntrySnapshot
    : store[cardKey];
  const prevFsrs = ensureFsrsCardState(cardKey, baseEntry, nowMs);
  const nextFsrs = scheduleFsrsReview(prevFsrs, rating, {
    requestRetention: sanitizeTargetRetention(options?.requestRetention).retention,
    nowMs,
  });

  // Synthesize a legacy-compatible easeFactor approximation from difficulty [1..10] -> [2.8..1.3]
  const approxEase = Number((2.8 - ((nextFsrs.difficulty - 1) / 9) * 1.5).toFixed(2));
  const next: SrsCardProgress = {
    cardKey,
    intervalDays: nextFsrs.scheduledDays,
    easeFactor: Math.max(1.3, Math.min(3.0, approxEase)),
    repetitions: rating === 1 ? 0 : nextFsrs.reps,
    lapses: nextFsrs.lapses,
    dueAt: nextFsrs.dueAt,
    lastReviewedAt: nowMs,
    fsrs: nextFsrs,
  };

  return {
    ...store,
    [cardKey]: next,
  };
}

/**
 * FSRS-6 backed Spaced Repetition scheduler (backward-compatible boolean wrapper: true -> Good(3), false -> Again(1)).
 */
export function recordSrsReview(
  store: SrsProgressStore,
  cardKey: string,
  wasCorrect: boolean,
  nowMs = Date.now(),
  requestRetention = FSRS_DEFAULT_RETENTION
): SrsProgressStore {
  return recordFsrsSrsReview(store, cardKey, wasCorrect ? 3 : 1, {
    nowMs,
    requestRetention,
  });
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
export function extractChapterLineSummariesWithMeta(
  tree: GameTree,
  maxLines = 50
): { lines: RepertoireLineSummary[]; truncated: boolean; totalLines: number } {
  const out: RepertoireLineSummary[] = [];
  let totalLines = 0;

  const walk = (nodeId: string, tokens: string[], plies: number) => {
    const node = tree.nodes[nodeId];
    if (!node) return;
    if (node.children.length === 0) {
      if (plies > 0) {
        totalLines += 1;
        if (out.length < maxLines) {
          out.push({
            lineNumber: out.length + 1,
            leafNodeId: nodeId,
            plyCount: plies,
            lineText: tokens.join(' '),
          });
        }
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
  return { lines: out, truncated: totalLines > maxLines, totalLines };
}

export function extractChapterLineSummaries(
  tree: GameTree,
  maxLines = 50
): RepertoireLineSummary[] {
  return extractChapterLineSummariesWithMeta(tree, maxLines).lines;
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
      out = addMoveToTree(out, n.from, n.to, extractPromotionFromUci(n.uci)) ?? out;
    }
  }
  return out;
}

export function resetChapterSrsProgress(
  chapter: { id: string; side?: PieceColor },
  store: SrsProgressStore,
  tree?: GameTree
): SrsProgressStore {
  const prefix = `${chapter.id}|`;
  const txKeys = new Set<string>();
  if (tree && chapter.side) {
    for (const n of extractRepertoireDecisionNodes({ id: chapter.id, side: chapter.side }, tree, {
      useTranspositionKeys: true,
    })) {
      txKeys.add(n.cardKey);
    }
  }
  const next: SrsProgressStore = {};
  for (const [k, v] of Object.entries(store)) {
    if (!k.startsWith(prefix) && !txKeys.has(k)) {
      next[k] = v;
    }
  }
  return next;
}

export function computeChapterSrsSummary(
  chapter: Pick<RepertoireChapter, 'id' | 'side'>,
  tree: GameTree,
  store: SrsProgressStore,
  nowMs = Date.now(),
  opts?: { useTranspositionKeys?: boolean }
): ChapterSrsSummary {
  const nodes = extractRepertoireDecisionNodes(chapter, tree, opts);
  let dueCount = 0;
  let masteredCount = 0;
  let lapsedCount = 0;

  for (const n of nodes) {
    const prog = store[n.cardKey] ?? resolveSrsCardProgress(store, chapter.id, chapter.side, n.fen);
    if (!prog || prog.dueAt <= nowMs) {
      dueCount += 1;
    }
    const stability = prog?.fsrs?.stability ?? prog?.intervalDays ?? 0;
    const isReviewState = prog?.fsrs ? prog.fsrs.state === 'review' : (prog?.repetitions ?? 0) >= 2;
    if (prog && isReviewState && stability >= 3) {
      masteredCount += 1;
    }
    const isLapsed = prog?.fsrs
      ? prog.fsrs.lapses > 0 && (prog.fsrs.state === 'relearning' || prog.fsrs.state === 'learning')
      : Boolean(prog && prog.lapses > 0 && prog.repetitions === 0);
    if (isLapsed) {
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
  nowMs = Date.now(),
  opts?: { useTranspositionKeys?: boolean }
): RepertoireDecisionNode[] {
  const all = extractRepertoireDecisionNodes(chapter, tree, opts);
  if (all.length <= 1) return all;

  if (mode === 'random') {
    const copy = [...all];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // FSRS-6 priority: (1) due or unseen cards, ordered by highest lapses / lowest retrievability R(t,S) / earliest dueAt
  const due = all.filter((n) => {
    const p = store[n.cardKey] ?? resolveSrsCardProgress(store, chapter.id, chapter.side, n.fen);
    return !p || p.dueAt <= nowMs;
  });

  const pool = due.length > 0 ? due : all;
  return [...pool].sort((a, b) => {
    const pa = store[a.cardKey] ?? resolveSrsCardProgress(store, chapter.id, chapter.side, a.fen);
    const pb = store[b.cardKey] ?? resolveSrsCardProgress(store, chapter.id, chapter.side, b.fen);
    const lapseDiff = (pb?.lapses ?? 0) - (pa?.lapses ?? 0);
    if (lapseDiff !== 0) return lapseDiff;
    const ra =
      pa?.fsrs && pa.fsrs.stability > 0 && pa.fsrs.lastReviewAt !== null
        ? computeFsrsRetrievability((nowMs - pa.fsrs.lastReviewAt) / DAY_MS, pa.fsrs.stability)
        : 0;
    const rb =
      pb?.fsrs && pb.fsrs.stability > 0 && pb.fsrs.lastReviewAt !== null
        ? computeFsrsRetrievability((nowMs - pb.fsrs.lastReviewAt) / DAY_MS, pb.fsrs.stability)
        : 0;
    if (Math.abs(ra - rb) > 1e-4) return ra - rb;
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

/**
 * Merges a PGN game or variation tree into an existing repertoire GameTree without overwriting
 * existing moves, variations, or comments.
 */
export function mergePgnIntoTree(
  baseTree: GameTree,
  extraPgn: string
): { ok: boolean; tree: GameTree; addedMoves: number; error?: string } {
  const incoming = importPgnToTree(extraPgn);
  if (!incoming) {
    return {
      ok: false,
      tree: baseTree,
      addedMoves: 0,
      error: 'Invalid or empty PGN input.',
    };
  }

  const baseRoot = baseTree.nodes[baseTree.rootId];
  const incRoot = incoming.nodes[incoming.rootId];
  if (!baseRoot || !incRoot) {
    return { ok: false, tree: baseTree, addedMoves: 0, error: 'Missing tree root node.' };
  }

  if (normalizeEpd(baseRoot.fen) !== normalizeEpd(incRoot.fen)) {
    return {
      ok: false,
      tree: baseTree,
      addedMoves: 0,
      error: 'Starting position (FEN) does not match this chapter.',
    };
  }

  let merged: GameTree = baseTree;
  let addedMoves = 0;

  const mergeNode = (baseNodeId: string, incNodeId: string) => {
    const incNode = incoming.nodes[incNodeId];
    if (!incNode) return;

    for (const incChildId of incNode.children) {
      const incChild = incoming.nodes[incChildId];
      if (!incChild || !incChild.from || !incChild.to) continue;

      const curBaseNode = merged.nodes[baseNodeId];
      if (!curBaseNode) continue;

      const existingChildId = curBaseNode.children.find((cid) => {
        const c = merged.nodes[cid];
        return c && (c.uci === incChild.uci || c.san === incChild.san);
      });

      if (existingChildId) {
        const target = merged.nodes[existingChildId];
        if (target) {
          const nextComment =
            !target.comment?.trim() && incChild.comment?.trim()
              ? incChild.comment
              : target.comment;
          const nextStartingComment =
            !target.startingComment?.trim() && incChild.startingComment?.trim()
              ? incChild.startingComment
              : target.startingComment;
          const existingNags = target.nags ?? [];
          const incomingNags = incChild.nags ?? [];
          const mergedNags =
            incomingNags.length > 0
              ? Array.from(new Set([...existingNags, ...incomingNags]))
              : existingNags;
          if (
            nextComment !== target.comment ||
            nextStartingComment !== target.startingComment ||
            mergedNags.length !== existingNags.length
          ) {
            merged = {
              ...merged,
              nodes: {
                ...merged.nodes,
                [existingChildId]: {
                  ...target,
                  ...(nextComment !== undefined ? { comment: nextComment } : {}),
                  ...(nextStartingComment !== undefined
                    ? { startingComment: nextStartingComment }
                    : {}),
                  nags: mergedNags,
                },
              },
            };
          }
        }
        mergeNode(existingChildId, incChildId);
      } else {
        const promo = extractPromotionFromUci(incChild.uci);
        const updated = addMoveAtNode(merged, baseNodeId, incChild.from, incChild.to, promo);
        if (updated) {
          merged = updated;
          addedMoves += 1;
          const nextChildId = updated.currentNodeId;
          const target = merged.nodes[nextChildId];
          if (target) {
            const hasComment = Boolean(incChild.comment && incChild.comment.trim());
            const hasNags = Boolean(incChild.nags && incChild.nags.length > 0);
            if (hasComment || hasNags) {
              merged = {
                ...merged,
                nodes: {
                  ...merged.nodes,
                  [nextChildId]: {
                    ...target,
                    ...(hasComment ? { comment: incChild.comment } : {}),
                    ...(hasNags ? { nags: [...(incChild.nags ?? [])] } : {}),
                  },
                },
              };
            }
          }
          mergeNode(nextChildId, incChildId);
        }
      }
    }
  };

  mergeNode(baseTree.rootId, incoming.rootId);
  return {
    ok: true,
    tree: { ...merged, currentNodeId: baseTree.rootId },
    addedMoves,
  };
}

export interface FolderedChapterItem {
  id: string;
  folderPath?: string;
}

export interface ChapterFolderGroup<T extends FolderedChapterItem> {
  folder: string;
  chapters: T[];
}

export function groupChaptersByFolder<T extends FolderedChapterItem>(
  chapters: T[],
  fallbackFolder = 'General'
): ChapterFolderGroup<T>[] {
  const map = new Map<string, T[]>();
  for (const ch of chapters) {
    const clean = (ch.folderPath ?? '')
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean)
      .join(' / ');
    const key = clean || fallbackFolder;
    const bucket = map.get(key);
    if (bucket) bucket.push(ch);
    else map.set(key, [ch]);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([folder, list]) => ({ folder, chapters: list }));
}

export interface NoveltyFilterableEntry {
  gamesCount: number;
  avgElo?: number;
  latestYear?: number;
}

export interface NoveltyFilterOptions {
  minGames?: number;
  minElo?: number;
  minYear?: number;
}

export function filterNoveltyDeviations<T extends NoveltyFilterableEntry>(
  entries: T[],
  opts: NoveltyFilterOptions
): T[] {
  const minGames = Math.max(0, opts.minGames ?? 0);
  const minElo = Math.max(0, opts.minElo ?? 0);
  const minYear = Math.max(0, opts.minYear ?? 0);
  return entries.filter((item) => {
    if (item.gamesCount < minGames) return false;
    if (minElo > 0 && (item.avgElo ?? 0) < minElo) return false;
    if (minYear > 0 && (item.latestYear ?? 0) < minYear) return false;
    return true;
  });
}

/**
 * Transposition-shared SRS card key across chapters.
 * Two chapters of the same side reaching the same canonical EPD (ignoring illegal/ghost en-passant) share one memory card.
 */
export function buildTranspositionSrsKey(fen: string, side?: PieceColor): string {
  const epd = canonicalTranspositionEpd(fen);
  return side ? `tx::${side}::${epd}` : `tx::${epd}`;
}
