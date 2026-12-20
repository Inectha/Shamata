import { makeFen } from 'chessops/fen';
import {
  ChildNode,
  Node as PgnTreeNode,
  makePgn,
  parsePgn,
  startingPosition,
  type Game,
  type PgnNodeData,
} from 'chessops/pgn';
import type {
  BatchEvalResultItem,
  BoardArrow,
  GameHeaders,
  GameTree,
  MoveClassification,
  MoveNode,
  PieceColor,
  PieceRole,
} from '../types/chess';
import {
  INITIAL_FEN,
  isValidFen,
  normalizeEpd,
  playMoveOnFen,
  playSanOnFen,
  playUciOnFen,
} from './chessRules';
import { isOpeningBookFen } from './openings';

export interface NagDefinition {
  code: number;
  glyph: string;
  label: string;
  color: string;
  category: 'move' | 'eval';
}

export const NAG_DEFINITIONS: NagDefinition[] = [
  { code: 3, glyph: '!!', label: 'Brilliant move', color: '#5EC2B7', category: 'move' },
  { code: 1, glyph: '!', label: 'Strong move', color: '#78A989', category: 'move' },
  { code: 5, glyph: '!?', label: 'Interesting move', color: '#C99A5B', category: 'move' },
  { code: 6, glyph: '?!', label: 'Inaccuracy', color: '#D4A253', category: 'move' },
  { code: 2, glyph: '?', label: 'Mistake', color: '#D27D56', category: 'move' },
  { code: 4, glyph: '??', label: 'Blunder', color: '#C85A53', category: 'move' },
  { code: 18, glyph: '+−', label: 'White is winning', color: '#ECE7DF', category: 'eval' },
  { code: 16, glyph: '±', label: 'Clear advantage White', color: '#D5CEC3', category: 'eval' },
  { code: 14, glyph: '⩲', label: 'Slight advantage White', color: '#BEB6A9', category: 'eval' },
  { code: 10, glyph: '=', label: 'Equal position', color: '#9A938A', category: 'eval' },
  { code: 13, glyph: '∞', label: 'Unclear / sharp', color: '#C99A5B', category: 'eval' },
  { code: 15, glyph: '⩱', label: 'Slight advantage Black', color: '#BEB6A9', category: 'eval' },
  { code: 17, glyph: '∓', label: 'Clear advantage Black', color: '#D5CEC3', category: 'eval' },
  { code: 19, glyph: '−+', label: 'Black is winning', color: '#ECE7DF', category: 'eval' },
];

export const NAG_BY_CODE: Record<number, NagDefinition> = Object.fromEntries(
  NAG_DEFINITIONS.map((d) => [d.code, d])
);

let nodeSeq = 1;
function nextNodeId(): string {
  nodeSeq += 1;
  return `n_${Date.now().toString(36)}_${nodeSeq}`;
}

export function createDefaultHeaders(overrides?: Partial<GameHeaders>): GameHeaders {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  return {
    Event: 'Shamata Analysis Studio',
    Site: 'Local',
    Date: today,
    Round: '-',
    White: 'White',
    Black: 'Black',
    Result: '*',
    ...overrides,
  };
}

export function createEmptyGameTree(
  startFen = INITIAL_FEN,
  headers?: Partial<GameHeaders>
): GameTree {
  const validFen = isValidFen(startFen) ? startFen.trim() : INITIAL_FEN;
  const rootNode: MoveNode = {
    id: 'root',
    parentId: null,
    fen: validFen,
    ply: 0,
    san: '',
    uci: '',
    children: [],
    nags: [],
    comment: '',
  };

  const mergedHeaders = createDefaultHeaders(headers);
  if (validFen !== INITIAL_FEN) {
    mergedHeaders.SetUp = '1';
    mergedHeaders.FEN = validFen;
  }

  return {
    rootId: 'root',
    currentNodeId: 'root',
    nodes: { root: rootNode },
    headers: mergedHeaders,
  };
}

export function addMoveAtNode(
  tree: GameTree,
  targetNodeId: string,
  from: string,
  to: string,
  promotion?: PieceRole
): GameTree | null {
  const target = tree.nodes[targetNodeId];
  if (!target) return null;

  const played = playMoveOnFen(target.fen, from, to, promotion);
  if (!played) return null;

  const existingChildId = target.children.find(
    (cid) => tree.nodes[cid]?.san === played.san || tree.nodes[cid]?.uci === played.uci
  );
  if (existingChildId) {
    return {
      ...tree,
      currentNodeId: existingChildId,
    };
  }

  const newId = nextNodeId();
  const newNode: MoveNode = {
    id: newId,
    parentId: target.id,
    fen: played.fen,
    ply: target.ply + 1,
    san: played.san,
    uci: played.uci,
    from: played.from,
    to: played.to,
    turnBefore: played.turnBefore,
    moveNumber: played.moveNumber,
    children: [],
    nags: [],
    comment: '',
  };

  return {
    ...tree,
    currentNodeId: newId,
    nodes: {
      ...tree.nodes,
      [target.id]: {
        ...target,
        children: [...target.children, newId],
      },
      [newId]: newNode,
    },
  };
}

export function addMoveToTree(
  tree: GameTree,
  from: string,
  to: string,
  promotion?: PieceRole
): GameTree | null {
  return addMoveAtNode(tree, tree.currentNodeId, from, to, promotion);
}

export function updateGameHeaders(
  tree: GameTree,
  patch: Partial<GameHeaders>
): GameTree {
  return {
    ...tree,
    headers: {
      ...tree.headers,
      ...patch,
    },
  };
}

export function appendUciLineToTree(
  tree: GameTree,
  fromNodeId: string,
  uciMoves: string[],
  commentOnFirst?: string
): GameTree {
  let cursorId = fromNodeId;
  let nextNodes = { ...tree.nodes };
  let firstCreatedId: string | null = null;

  for (let i = 0; i < uciMoves.length; i++) {
    const parent = nextNodes[cursorId];
    if (!parent) break;

    const played = playUciOnFen(parent.fen, uciMoves[i]);
    if (!played) break;

    const existingId = parent.children.find(
      (cid) => nextNodes[cid]?.uci === played.uci || nextNodes[cid]?.san === played.san
    );

    if (existingId) {
      cursorId = existingId;
      continue;
    }

    const newId = nextNodeId();
    if (!firstCreatedId) firstCreatedId = newId;

    const newNode: MoveNode = {
      id: newId,
      parentId: parent.id,
      fen: played.fen,
      ply: parent.ply + 1,
      san: played.san,
      uci: played.uci,
      from: played.from,
      to: played.to,
      turnBefore: played.turnBefore,
      moveNumber: played.moveNumber,
      children: [],
      nags: [],
      comment: firstCreatedId === newId && commentOnFirst ? commentOnFirst : '',
    };

    nextNodes = {
      ...nextNodes,
      [parent.id]: {
        ...parent,
        children: [...parent.children, newId],
      },
      [newId]: newNode,
    };
    cursorId = newId;
  }

  return {
    ...tree,
    currentNodeId: firstCreatedId ?? cursorId,
    nodes: nextNodes,
  };
}

export function navigateToNode(tree: GameTree, nodeId: string): GameTree {
  if (!tree.nodes[nodeId]) return tree;
  return { ...tree, currentNodeId: nodeId };
}

export function stepBackward(tree: GameTree): GameTree {
  const cur = tree.nodes[tree.currentNodeId];
  if (!cur || !cur.parentId) return tree;
  return { ...tree, currentNodeId: cur.parentId };
}

export function stepForward(tree: GameTree, childIndex = 0): GameTree {
  const cur = tree.nodes[tree.currentNodeId];
  if (!cur || cur.children.length === 0) return tree;
  const targetId = cur.children[Math.min(childIndex, cur.children.length - 1)];
  return { ...tree, currentNodeId: targetId };
}

export function stepToStart(tree: GameTree): GameTree {
  return { ...tree, currentNodeId: tree.rootId };
}

export function stepToEnd(tree: GameTree): GameTree {
  let cursor = tree.currentNodeId;
  while (tree.nodes[cursor] && tree.nodes[cursor].children.length > 0) {
    cursor = tree.nodes[cursor].children[0];
  }
  return { ...tree, currentNodeId: cursor };
}

export function switchSiblingVariation(tree: GameTree, delta: -1 | 1): GameTree {
  const cur = tree.nodes[tree.currentNodeId];
  if (!cur || !cur.parentId) return tree;
  const parent = tree.nodes[cur.parentId];
  if (!parent || parent.children.length <= 1) return tree;

  const idx = parent.children.indexOf(cur.id);
  if (idx === -1) return tree;
  const nextIdx = (idx + delta + parent.children.length) % parent.children.length;
  return { ...tree, currentNodeId: parent.children[nextIdx] };
}

export function promoteVariation(tree: GameTree, nodeId: string): GameTree {
  // Walk up until we find the fork where this branch is a non-zero child
  let cursor: MoveNode | undefined = tree.nodes[nodeId];
  while (cursor && cursor.parentId) {
    const parent: MoveNode | undefined = tree.nodes[cursor.parentId];
    if (!parent) break;
    const idx = parent.children.indexOf(cursor.id);
    if (idx > 0) {
      const reordered = [
        cursor.id,
        ...parent.children.filter((cid) => cid !== cursor!.id),
      ];
      return {
        ...tree,
        nodes: {
          ...tree.nodes,
          [parent.id]: {
            ...parent,
            children: reordered,
          },
        },
      };
    }
    cursor = parent;
  }
  return tree;
}

/**
 * Promotes `nodeId` all the way to the root mainline across every fork along its ancestry.
 */
export function promoteVariationToMainline(tree: GameTree, nodeId: string): GameTree {
  let updated = tree;
  let cursor: MoveNode | undefined = updated.nodes[nodeId];
  let nextNodes: Record<string, MoveNode> | null = null;

  while (cursor && cursor.parentId) {
    const parent: MoveNode | undefined = (nextNodes ?? updated.nodes)[cursor.parentId];
    if (!parent) break;
    const idx = parent.children.indexOf(cursor.id);
    if (idx > 0) {
      if (!nextNodes) nextNodes = { ...updated.nodes };
      nextNodes[parent.id] = {
        ...parent,
        children: [cursor.id, ...parent.children.filter((cid) => cid !== cursor!.id)],
      };
    }
    cursor = parent;
  }

  if (!nextNodes) return tree;
  return {
    ...updated,
    nodes: nextNodes,
  };
}

/**
 * Counts how many moves exist inside the subtree starting at `nodeId` (inclusive, excluding root).
 */
export function countSubtreeMoves(tree: GameTree, nodeId: string): number {
  if (!tree.nodes[nodeId]) return 0;
  let count = 0;
  const stack = [nodeId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    const n = tree.nodes[id];
    if (!n) continue;
    if (id !== tree.rootId) count += 1;
    for (const cid of n.children) stack.push(cid);
  }
  return count;
}

export function formatVariationCode(parentCode: string, siblingIndexOneBased: number): string {
  if (!parentCode) {
    // Top-level variation: A, B, C, ... Z, AA...
    const letterIdx = Math.max(0, siblingIndexOneBased - 1);
    if (letterIdx < 26) return String.fromCharCode(65 + letterIdx);
    return `V${siblingIndexOneBased}`;
  }
  // Alternating letter / number hierarchy: A -> A1 -> A1a -> A1a1
  const endsWithDigit = /\d$/.test(parentCode);
  if (!endsWithDigit) {
    return `${parentCode}${siblingIndexOneBased}`;
  }
  const lowerIdx = Math.max(0, siblingIndexOneBased - 1);
  const suffix =
    lowerIdx < 26 ? String.fromCharCode(97 + lowerIdx) : `.${siblingIndexOneBased}`;
  return `${parentCode}${suffix}`;
}

export interface ActiveLineageFork {
  forkParentId: string;
  mainlineSiblingId: string;
  chosenChildId: string;
  code: string;
  moveLabel: string;
}

export interface ActiveLineageInfo {
  ancestorIds: Set<string>;
  forks: ActiveLineageFork[];
  isInSideVariation: boolean;
  lastSplitReturnId: string | null;
  mainlineSplitReturnId: string | null;
}

export function getActiveLineageInfo(tree: GameTree): ActiveLineageInfo {
  const pathIds: string[] = [];
  let cur: MoveNode | undefined = tree.nodes[tree.currentNodeId];
  const visited = new Set<string>();
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    pathIds.push(cur.id);
    cur = cur.parentId ? tree.nodes[cur.parentId] : undefined;
  }
  pathIds.reverse();

  const ancestorIds = new Set<string>(pathIds);
  const forks: ActiveLineageFork[] = [];
  let currentCode = '';

  for (let i = 1; i < pathIds.length; i++) {
    const parent = tree.nodes[pathIds[i - 1]];
    const child = tree.nodes[pathIds[i]];
    if (!parent || !child) continue;
    const idx = parent.children.indexOf(child.id);
    if (idx > 0) {
      currentCode = formatVariationCode(currentCode, idx);
      const mNum = child.moveNumber ?? Math.ceil(child.ply / 2);
      const moveLabel =
        child.turnBefore === 'w' ? `${mNum}.${child.san}` : `${mNum}...${child.san}`;
      forks.push({
        forkParentId: parent.id,
        mainlineSiblingId: parent.children[0] || parent.id,
        chosenChildId: child.id,
        code: currentCode,
        moveLabel,
      });
    }
  }

  const lastFork = forks.length > 0 ? forks[forks.length - 1] : null;
  const firstFork = forks.length > 0 ? forks[0] : null;

  return {
    ancestorIds,
    forks,
    isInSideVariation: forks.length > 0,
    lastSplitReturnId: lastFork ? lastFork.mainlineSiblingId : null,
    mainlineSplitReturnId: firstFork ? firstFork.mainlineSiblingId : null,
  };
}

export function deleteSubtree(tree: GameTree, nodeId: string): GameTree {
  if (nodeId === tree.rootId) return createEmptyGameTree(tree.nodes[tree.rootId].fen, tree.headers);
  const target = tree.nodes[nodeId];
  if (!target || !target.parentId) return tree;

  const toRemove = new Set<string>();
  const stack = [nodeId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    toRemove.add(id);
    const n = tree.nodes[id];
    if (n) {
      for (const cid of n.children) stack.push(cid);
    }
  }

  const nextNodes: Record<string, MoveNode> = {};
  for (const [id, node] of Object.entries(tree.nodes)) {
    if (toRemove.has(id)) continue;
    if (id === target.parentId) {
      nextNodes[id] = {
        ...node,
        children: node.children.filter((cid) => cid !== nodeId),
      };
    } else {
      nextNodes[id] = node;
    }
  }

  const nextCurrent = toRemove.has(tree.currentNodeId) ? target.parentId : tree.currentNodeId;
  return {
    ...tree,
    currentNodeId: nextCurrent,
    nodes: nextNodes,
  };
}

export function setNodeComment(tree: GameTree, nodeId: string, comment: string): GameTree {
  const node = tree.nodes[nodeId];
  if (!node) return tree;
  return {
    ...tree,
    nodes: {
      ...tree.nodes,
      [nodeId]: { ...node, comment },
    },
  };
}

export function toggleNodeNag(tree: GameTree, nodeId: string, nagCode: number): GameTree {
  const node = tree.nodes[nodeId];
  if (!node || nodeId === tree.rootId) return tree;

  const def = NAG_BY_CODE[nagCode];
  let nextNags: number[];

  if (node.nags.includes(nagCode)) {
    nextNags = node.nags.filter((c) => c !== nagCode);
  } else if (def) {
    // Replace other NAG of the same category (at most 1 move NAG + 1 eval NAG)
    nextNags = [
      ...node.nags.filter((c) => NAG_BY_CODE[c]?.category !== def.category),
      nagCode,
    ];
  } else {
    nextNags = [...node.nags, nagCode];
  }

  return {
    ...tree,
    nodes: {
      ...tree.nodes,
      [nodeId]: { ...node, nags: nextNags },
    },
  };
}

export function updateNodeUserShapes(
  tree: GameTree,
  nodeId: string,
  arrows: BoardArrow[],
  highlights: string[]
): GameTree {
  const node = tree.nodes[nodeId];
  if (!node) return tree;
  return {
    ...tree,
    nodes: {
      ...tree.nodes,
      [nodeId]: {
        ...node,
        userArrows: arrows,
        userHighlights: highlights,
      },
    },
  };
}

export function updateNodeEvaluation(
  tree: GameTree,
  nodeId: string,
  evalCp: number | null,
  evalMate: number | null,
  wdl?: [number, number, number]
): GameTree {
  const node = tree.nodes[nodeId];
  if (!node) return tree;
  return {
    ...tree,
    nodes: {
      ...tree.nodes,
      [nodeId]: {
        ...node,
        evalCp,
        evalMate,
        wdl: wdl ?? node.wdl,
      },
    },
  };
}

export function getPathNodes(tree: GameTree, targetNodeId = tree.currentNodeId): MoveNode[] {
  const path: MoveNode[] = [];
  let cursor: MoveNode | undefined = tree.nodes[targetNodeId];
  while (cursor) {
    path.push(cursor);
    cursor = cursor.parentId ? tree.nodes[cursor.parentId] : undefined;
  }
  return path.reverse();
}

export function getMainlineNodes(tree: GameTree): MoveNode[] {
  const list: MoveNode[] = [];
  let cursor: MoveNode | undefined = tree.nodes[tree.rootId];
  while (cursor) {
    list.push(cursor);
    const nextId: string | undefined = cursor.children[0];
    cursor = nextId ? tree.nodes[nextId] : undefined;
  }
  return list;
}

const PGN_SHAPE_COLOR_TO_HEX: Record<'G' | 'R' | 'Y' | 'B', string> = {
  G: '#5CA66B',
  R: '#D15B5B',
  Y: '#D4A253',
  B: '#5B9BD5',
};

function pgnCodeToHex(code: string | undefined): string {
  const upper = (code ?? 'Y').toUpperCase();
  if (upper === 'G' || upper === 'R' || upper === 'Y' || upper === 'B') {
    return PGN_SHAPE_COLOR_TO_HEX[upper];
  }
  return PGN_SHAPE_COLOR_TO_HEX.Y;
}

function hexToPgnCode(color: string | undefined): 'G' | 'R' | 'Y' | 'B' {
  const norm = (color ?? '').trim().toUpperCase();
  if (norm === '#5CA66B' || norm.includes('GREEN')) return 'G';
  if (norm === '#D15B5B' || norm.includes('RED')) return 'R';
  if (norm === '#5B9BD5' || norm.includes('BLUE')) return 'B';
  return 'Y';
}

function parsePgnShapesFromComments(comments: string[]): {
  userArrows: BoardArrow[];
  userHighlights: string[];
  userHighlightColors: Record<string, string>;
} {
  const userArrows: BoardArrow[] = [];
  const userHighlights: string[] = [];
  const userHighlightColors: Record<string, string> = {};
  const seenArrows = new Set<string>();
  const seenHighlights = new Set<string>();

  for (const raw of comments) {
    if (!raw) continue;
    const calMatches = raw.matchAll(/\[\s*%cal\s+([^\]]+)\]/gi);
    for (const m of calMatches) {
      for (const token of m[1].split(',')) {
        const clean = token.trim();
        const parsed = clean.match(/^([GRYB])?([a-h][1-8])([a-h][1-8])$/i);
        if (!parsed) continue;
        const from = parsed[2].toLowerCase();
        const to = parsed[3].toLowerCase();
        const color = pgnCodeToHex(parsed[1]);
        const key = `${from}-${to}-${color}`;
        if (seenArrows.has(key)) continue;
        seenArrows.add(key);
        userArrows.push({ from, to, color, opacity: 0.82, width: 15 });
      }
    }

    const cslMatches = raw.matchAll(/\[\s*%csl\s+([^\]]+)\]/gi);
    for (const m of cslMatches) {
      for (const token of m[1].split(',')) {
        const clean = token.trim();
        const parsed = clean.match(/^([GRYB])?([a-h][1-8])$/i);
        if (!parsed) continue;
        const sq = parsed[2].toLowerCase();
        const color = pgnCodeToHex(parsed[1]);
        if (!seenHighlights.has(sq)) {
          seenHighlights.add(sq);
          userHighlights.push(sq);
        }
        userHighlightColors[sq] = color;
      }
    }
  }

  return { userArrows, userHighlights, userHighlightColors };
}

function serializePgnShapes(
  arrows?: BoardArrow[],
  highlights?: string[],
  highlightColors?: Record<string, string>
): string[] {
  const tags: string[] = [];
  if (arrows && arrows.length > 0) {
    const tokens = arrows
      .filter((a) => /^[a-h][1-8]$/i.test(a.from) && /^[a-h][1-8]$/i.test(a.to))
      .map((a) => `${hexToPgnCode(a.color)}${a.from.toLowerCase()}${a.to.toLowerCase()}`);
    if (tokens.length > 0) tags.push(`[%cal ${tokens.join(',')}]`);
  }
  if (highlights && highlights.length > 0) {
    const tokens = highlights
      .filter((sq) => /^[a-h][1-8]$/i.test(sq))
      .map((sq) => {
        const lower = sq.toLowerCase();
        return `${hexToPgnCode(highlightColors?.[lower] ?? highlightColors?.[sq])}${lower}`;
      });
    if (tokens.length > 0) tags.push(`[%csl ${tokens.join(',')}]`);
  }
  return tags;
}

function stripPgnShapeTags(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\[\s*%(?:cal|csl)\s+[^\]]*\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function importPgnToTree(inputText: string): GameTree | null {
  const trimmed = inputText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return null;

  // Allow direct FEN paste!
  if (!trimmed.includes('[') && trimmed.split(/\s+/).length >= 4 && isValidFen(trimmed)) {
    return createEmptyGameTree(trimmed);
  }

  const games = parsePgn(trimmed);
  if (games.length === 0) return null;
  const game = games[0];

  const posRes = startingPosition(game.headers);
  if (posRes.isErr) return null;
  const startPos = posRes.unwrap();
  const startFen = makeFen(startPos.toSetup());

  const headersObj = createDefaultHeaders();
  for (const [k, v] of game.headers.entries()) {
    headersObj[k] = v;
  }

  const rootComments = game.comments ? game.comments.map((c) => c.trim()).filter(Boolean) : [];
  const rootShapes = parsePgnShapesFromComments(rootComments);

  const rootNode: MoveNode = {
    id: 'root',
    parentId: null,
    fen: startFen,
    ply: 0,
    san: '',
    uci: '',
    children: [],
    nags: [],
    comment: rootComments.join(' ').trim(),
    ...(rootShapes.userArrows.length > 0 ? { userArrows: rootShapes.userArrows } : {}),
    ...(rootShapes.userHighlights.length > 0 ? { userHighlights: rootShapes.userHighlights } : {}),
    ...(Object.keys(rootShapes.userHighlightColors).length > 0
      ? { userHighlightColors: rootShapes.userHighlightColors }
      : {}),
  };

  const nodes: Record<string, MoveNode> = { root: rootNode };

  function buildBranch(pgnParent: PgnTreeNode<PgnNodeData>, parentNodeId: string): void {
    const parentMoveNode = nodes[parentNodeId];
    if (!parentMoveNode) return;

    for (const child of pgnParent.children) {
      const played = playSanOnFen(parentMoveNode.fen, child.data.san);
      if (!played) continue;

      const id = nextNodeId();
      const startingCommentParts = (child.data.startingComments ?? [])
        .map((c) => c.trim())
        .filter(Boolean);
      const commentParts = (child.data.comments ?? [])
        .map((c) => c.trim())
        .filter(Boolean);
      const shapes = parsePgnShapesFromComments([...startingCommentParts, ...commentParts]);

      const moveNode: MoveNode = {
        id,
        parentId: parentNodeId,
        fen: played.fen,
        ply: parentMoveNode.ply + 1,
        san: played.san,
        uci: played.uci,
        from: played.from,
        to: played.to,
        turnBefore: played.turnBefore,
        moveNumber: played.moveNumber,
        children: [],
        nags: child.data.nags ? [...child.data.nags] : [],
        comment: commentParts.join(' '),
        ...(startingCommentParts.length > 0
          ? { startingComment: startingCommentParts.join(' ') }
          : {}),
        ...(shapes.userArrows.length > 0 ? { userArrows: shapes.userArrows } : {}),
        ...(shapes.userHighlights.length > 0 ? { userHighlights: shapes.userHighlights } : {}),
        ...(Object.keys(shapes.userHighlightColors).length > 0
          ? { userHighlightColors: shapes.userHighlightColors }
          : {}),
      };

      nodes[id] = moveNode;
      parentMoveNode.children.push(id);
      buildBranch(child, id);
    }
  }

  buildBranch(game.moves, 'root');

  const hasParsedMoves = Object.keys(nodes).length > 1;
  if (!hasParsedMoves) {
    // Reject corrupt/garbage text with no explicit PGN headers and no legal moves,
    // or non-comment/non-result move tokens that all failed SAN parsing.
    const hasExplicitHeaderTag = /\[[A-Za-z0-9_]+\s+"(?:\\.|[^"])*"\]/.test(trimmed);
    const bodyWithoutHeadersCommentsOrResult = trimmed
      .replace(/\[[A-Za-z0-9_]+\s+"(?:\\.|[^"])*"\]/g, '')
      .replace(/\{[^}]*\}/g, '')
      .replace(/;[^\r\n]*/g, '')
      .replace(/\b(?:1-0|0-1|1\/2-1\/2)\b|\*/g, '')
      .trim();
    if (
      !hasExplicitHeaderTag ||
      game.moves.children.length > 0 ||
      bodyWithoutHeadersCommentsOrResult.length > 0
    ) {
      return null;
    }
  }

  return {
    rootId: 'root',
    currentNodeId: 'root',
    nodes,
    headers: headersObj,
  };
}

export function exportTreeToPgn(tree: GameTree): string {
  const headersMap = new Map<string, string>();
  const strDefaults: Record<string, string> = {
    Event: '?',
    Site: '?',
    Date: '????.??.??',
    Round: '?',
    White: '?',
    Black: '?',
    Result: '*',
  };
  const orderedKeys = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'];
  for (const k of orderedKeys) {
    const val = tree.headers[k]?.trim();
    headersMap.set(k, val ? val : strDefaults[k]);
  }
  for (const [k, v] of Object.entries(tree.headers)) {
    const val = v?.trim();
    if (val && !headersMap.has(k)) headersMap.set(k, val);
  }

  const root = tree.nodes[tree.rootId];
  if (root && root.fen !== INITIAL_FEN) {
    headersMap.set('SetUp', '1');
    headersMap.set('FEN', root.fen);
  }

  const pgnRoot = new PgnTreeNode<PgnNodeData>();

  function populate(sourceId: string, targetParent: PgnTreeNode<PgnNodeData>): void {
    const src = tree.nodes[sourceId];
    if (!src) return;
    for (const cid of src.children) {
      const child = tree.nodes[cid];
      if (!child) continue;
      const baseComment = stripPgnShapeTags(child.comment);
      const shapeTags = serializePgnShapes(
        child.userArrows,
        child.userHighlights,
        child.userHighlightColors
      );
      const combinedComment = [baseComment, ...shapeTags].filter(Boolean).join(' ').trim();
      const startingComment = child.startingComment?.trim();
      const pgnChild = new ChildNode<PgnNodeData>({
        san: child.san,
        nags: child.nags.length > 0 ? [...child.nags] : undefined,
        startingComments: startingComment ? [startingComment] : undefined,
        comments: combinedComment ? [combinedComment] : undefined,
      });
      targetParent.children.push(pgnChild);
      populate(cid, pgnChild);
    }
  }

  populate(tree.rootId, pgnRoot);

  const rootBaseComment = stripPgnShapeTags(root?.comment);
  const rootShapeTags = serializePgnShapes(
    root?.userArrows,
    root?.userHighlights,
    root?.userHighlightColors
  );
  const combinedRootComment = [rootBaseComment, ...rootShapeTags].filter(Boolean).join(' ').trim();

  const game: Game<PgnNodeData> = {
    headers: headersMap,
    comments: combinedRootComment ? [combinedRootComment] : undefined,
    moves: pgnRoot,
  };

  return makePgn(game);
}

function evalToWhiteWinPercent(scoreCp: number | null, scoreMate: number | null): number {
  if (scoreMate !== null) {
    return scoreMate > 0 ? 100 : 0;
  }
  const cp = Math.max(-1500, Math.min(1500, scoreCp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export interface GameReviewSummary {
  tree: GameTree;
  whiteAccuracy: number;
  blackAccuracy: number;
  counts: Record<PieceColor, Record<MoveClassification, number>>;
}

export interface ExtractedCommentMeta {
  cleanText: string;
  evalText?: string;
  clockText?: string;
}

const PGN_COMMENT_TAG_RE = /\[\s*%(?:eval|clk|cal|csl|emt|mct)\s+[^\]]*\]/gi;
const MATE_EVAL_TOKEN_SRC = '#(?:[+-]?M\\d+|M[+-]?\\d+|-?\\d+)';
const INLINE_EVAL_BOUNDARY_RE = new RegExp(
  `(?:^|\\|)\\s*\\[([+-]?\\d+(?:\\.\\d+)?|${MATE_EVAL_TOKEN_SRC})\\]`,
  'i'
);
const INLINE_EVAL_ANYWHERE_RE = new RegExp(
  `\\[([+-]\\d+(?:\\.\\d+)?|0\\.0+|${MATE_EVAL_TOKEN_SRC})\\]`,
  'i'
);
const STRIP_INLINE_EVAL_BOUNDARY_RE = new RegExp(
  `(?:^|\\|)\\s*\\[(?:[+-]?\\d+(?:\\.\\d+)?|${MATE_EVAL_TOKEN_SRC})\\]\\s*`,
  'gi'
);
const STRIP_INLINE_EVAL_ANYWHERE_RE = new RegExp(
  `\\[(?:[+-]\\d+(?:\\.\\d+)?|0\\.0+|${MATE_EVAL_TOKEN_SRC})\\]`,
  'gi'
);

function normalizeEvalToken(rawToken: string): string | undefined {
  const token = rawToken.split(',')[0]?.trim();
  if (!token) return undefined;
  if (/^#(?:[+-]?M\d+|M[+-]?\d+|-?\d+)$/i.test(token)) {
    return token.replace(/m/i, 'M');
  }
  if (/^[+-]?\d+(?:\.\d+)?$/.test(token)) {
    const val = Number(token);
    if (!Number.isFinite(val)) return undefined;
    if (Math.abs(val) < 0.005) return '0.00';
    return `${val > 0 ? '+' : ''}${val.toFixed(2)}`;
  }
  return token;
}

export function extractPgnCommentMeta(raw: string | undefined): ExtractedCommentMeta {
  const cleanText = formatDisplayComment(raw);
  if (!raw) return { cleanText };

  let evalText: string | undefined;
  const evalTagMatch = raw.match(/\[\s*%eval\s+([^\]]+)\]/i);
  if (evalTagMatch?.[1]) {
    evalText = normalizeEvalToken(evalTagMatch[1]);
  } else {
    const withoutPgnTags = raw.replace(PGN_COMMENT_TAG_RE, '');
    const inlineEvalMatch =
      withoutPgnTags.match(INLINE_EVAL_BOUNDARY_RE) ??
      withoutPgnTags.match(INLINE_EVAL_ANYWHERE_RE);
    if (inlineEvalMatch?.[1]) {
      evalText = normalizeEvalToken(inlineEvalMatch[1]);
    }
  }

  let clockText: string | undefined;
  const clkMatch = raw.match(/\[\s*%clk\s+([^\]]+)\]/i);
  if (clkMatch?.[1]) {
    const trimmed = clkMatch[1].trim();
    if (trimmed) clockText = trimmed;
  }

  return {
    cleanText,
    ...(evalText ? { evalText } : {}),
    ...(clockText ? { clockText } : {}),
  };
}

export function formatDisplayComment(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(PGN_COMMENT_TAG_RE, '')
    .replace(STRIP_INLINE_EVAL_BOUNDARY_RE, (match) =>
      match.trimStart().startsWith('|') ? '|' : ''
    )
    .replace(STRIP_INLINE_EVAL_ANYWHERE_RE, '')
    .replace(/\s*\|\s*(?:\|\s*)+/g, ' | ')
    .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function classifyGameEvaluations(
  tree: GameTree,
  evalItems: BatchEvalResultItem[],
  options?: { bookFens?: Set<string> }
): GameReviewSummary {
  const byNodeId = new Map<string, BatchEvalResultItem>();
  for (const item of evalItems) byNodeId.set(item.nodeId, item);

  const mainline = getMainlineNodes(tree);
  const nextNodes = { ...tree.nodes };

  const emptyCounts = (): Record<MoveClassification, number> => ({
    brilliant: 0,
    great: 0,
    best: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  });

  const counts: Record<PieceColor, Record<MoveClassification, number>> = {
    w: emptyCounts(),
    b: emptyCounts(),
  };

  const whiteAccSamples: number[] = [];
  const blackAccSamples: number[] = [];

  for (let i = 0; i < mainline.length; i++) {
    const node = mainline[i];
    const ev = byNodeId.get(node.id);
    if (!ev) continue;

    let classification = node.classification;
    let updatedNags = [...node.nags];

    if (i > 0) {
      const prevNode = mainline[i - 1];
      const prevEv = byNodeId.get(prevNode.id);
      const mover: PieceColor = node.turnBefore ?? (i % 2 === 1 ? 'w' : 'b');

      if (prevEv) {
        const winBeforeWhite = evalToWhiteWinPercent(prevEv.scoreCp, prevEv.scoreMate);
        const winAfterWhite = evalToWhiteWinPercent(ev.scoreCp, ev.scoreMate);

        const moverWinBefore = mover === 'w' ? winBeforeWhite : 100 - winBeforeWhite;
        const moverWinAfter = mover === 'w' ? winAfterWhite : 100 - winAfterWhite;
        const winLoss = Math.max(0, moverWinBefore - moverWinAfter);

        // Move accuracy formula (103.1668 * exp(-0.04354 * winLoss) - 3.1669)
        const moveAcc = Math.max(
          0,
          Math.min(100, 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669)
        );
        if (mover === 'w') whiteAccSamples.push(moveAcc);
        else blackAccSamples.push(moveAcc);

        const playedBest = prevEv.bestMoveUci && prevEv.bestMoveUci === node.uci;
        const nonMoveQualityNags = node.nags.filter((c) => c < 1 || c > 6);
        const withoutErrorNags = () => node.nags.filter((c) => c !== 2 && c !== 4 && c !== 6);

        const isKnownBook =
          isOpeningBookFen(node.fen) ||
          Boolean(options?.bookFens?.has(normalizeEpd(node.fen)));

        const isBookMove =
          (node.ply <= 6 || (isKnownBook && moverWinBefore <= 68)) &&
          moverWinAfter >= 42 &&
          winLoss < 14;

        if (winLoss >= 20) {
          classification = 'blunder';
          updatedNags = [...nonMoveQualityNags, 4];
        } else if (winLoss >= 10 && (node.ply > 6 || moverWinAfter < 42 || winLoss >= 14)) {
          classification = 'mistake';
          updatedNags = [...nonMoveQualityNags, 2];
        } else if (isBookMove) {
          classification = 'book';
          updatedNags = withoutErrorNags();
        } else if (playedBest && moverWinBefore >= 25 && moverWinBefore <= 75 && winLoss < 1) {
          classification = 'best';
          updatedNags = withoutErrorNags();
        } else if (winLoss >= 6) {
          classification = 'inaccuracy';
          updatedNags = [...nonMoveQualityNags, 6];
        } else if (playedBest || winLoss <= 1.5) {
          classification = 'best';
          updatedNags = withoutErrorNags();
        } else {
          classification = 'good';
          updatedNags = withoutErrorNags();
        }

        counts[mover][classification] += 1;
      }
    }

    nextNodes[node.id] = {
      ...node,
      evalCp: ev.scoreCp,
      evalMate: ev.scoreMate,
      wdl: ev.wdl ?? node.wdl,
      classification,
      nags: updatedNags,
    };
  }

  const avg = (arr: number[]) =>
    arr.length === 0 ? 100 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  return {
    tree: {
      ...tree,
      nodes: nextNodes,
    },
    whiteAccuracy: avg(whiteAccSamples),
    blackAccuracy: avg(blackAccSamples),
    counts,
  };
}
