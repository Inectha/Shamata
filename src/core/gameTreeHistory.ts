import type { GameTree } from '../types/chess';

export interface GameTreeHistoryState {
  past: GameTree[];
  future: GameTree[];
  maxSize: number;
}

export function createTreeHistory(maxSize = 60): GameTreeHistoryState {
  return {
    past: [],
    future: [],
    maxSize: Math.max(5, Math.min(200, Math.round(maxSize))),
  };
}

function cloneTree(tree: GameTree): GameTree {
  if (typeof structuredClone === 'function') {
    return structuredClone(tree);
  }
  return JSON.parse(JSON.stringify(tree)) as GameTree;
}

function treeSignature(tree: GameTree): string {
  const nodeIds = Object.keys(tree.nodes);
  // Fast structural + content signature so simple navigation doesn't spam history
  let contentHash = 0;
  for (const id of nodeIds) {
    const n = tree.nodes[id];
    const s = `${id}:${n.parentId ?? ''}:${n.san}:${n.comment ?? ''}:${(n.nags ?? []).join(',')}:${n.children.join(',')}`;
    for (let i = 0; i < s.length; i++) {
      contentHash = (contentHash * 31 + s.charCodeAt(i)) | 0;
    }
  }
  return `${tree.rootId}|${nodeIds.length}|${contentHash}|${JSON.stringify(tree.headers ?? {})}`;
}

export function recordTreeChange(
  history: GameTreeHistoryState,
  previousTree: GameTree,
  nextTree: GameTree
): GameTreeHistoryState {
  if (treeSignature(previousTree) === treeSignature(nextTree)) {
    return history;
  }
  const past = [...history.past, cloneTree(previousTree)];
  if (past.length > history.maxSize) {
    past.splice(0, past.length - history.maxSize);
  }
  return {
    ...history,
    past,
    future: [],
  };
}

export function undoTreeHistory(
  history: GameTreeHistoryState,
  currentTree: GameTree
): { history: GameTreeHistoryState; tree: GameTree | null } {
  if (history.past.length === 0) {
    return { history, tree: null };
  }
  const past = history.past.slice(0, -1);
  const previous = cloneTree(history.past[history.past.length - 1]);
  const future = [cloneTree(currentTree), ...history.future].slice(0, history.maxSize);
  return {
    history: { ...history, past, future },
    tree: previous,
  };
}

export function redoTreeHistory(
  history: GameTreeHistoryState,
  currentTree: GameTree
): { history: GameTreeHistoryState; tree: GameTree | null } {
  if (history.future.length === 0) {
    return { history, tree: null };
  }
  const next = cloneTree(history.future[0]);
  const future = history.future.slice(1);
  const past = [...history.past, cloneTree(currentTree)].slice(-history.maxSize);
  return {
    history: { ...history, past, future },
    tree: next,
  };
}

export function canUndoTree(history: GameTreeHistoryState): boolean {
  return history.past.length > 0;
}

export function canRedoTree(history: GameTreeHistoryState): boolean {
  return history.future.length > 0;
}
