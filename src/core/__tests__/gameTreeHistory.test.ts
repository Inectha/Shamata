import { describe, expect, it } from 'vitest';
import {
  addMoveToTree,
  createEmptyGameTree,
  deleteSubtree,
  setNodeComment,
  toggleNodeNag,
} from '../gameTree';
import {
  canRedoTree,
  canUndoTree,
  createTreeHistory,
  recordTreeChange,
  redoTreeHistory,
  undoTreeHistory,
} from '../gameTreeHistory';

describe('gameTreeHistory (Undo/Redo)', () => {
  it('supports undo and redo after move addition, comment, NAG, and deleteSubtree', () => {
    let history = createTreeHistory(20);
    const t0 = createEmptyGameTree();
    const t1 = addMoveToTree(t0, 'e2', 'e4')!;
    history = recordTreeChange(history, t0, t1);

    const t2 = addMoveToTree(t1, 'e7', 'e5')!;
    history = recordTreeChange(history, t1, t2);

    const t3 = setNodeComment(t2, t2.currentNodeId, 'Strong central reply');
    history = recordTreeChange(history, t2, t3);

    const t4 = toggleNodeNag(t3, t3.currentNodeId, 1); // !
    history = recordTreeChange(history, t3, t4);

    // Accidental delete of entire subtree!
    const t5 = deleteSubtree(t4, t1.currentNodeId);
    history = recordTreeChange(history, t4, t5);
    expect(Object.keys(t5.nodes).length).toBe(1);

    // Undo recovers deleted subtree with comment and NAG intact
    expect(canUndoTree(history)).toBe(true);
    const u1 = undoTreeHistory(history, t5);
    expect(u1.tree).not.toBeNull();
    expect(Object.keys(u1.tree!.nodes).length).toBe(3);
    expect(u1.tree!.nodes[t4.currentNodeId].comment).toBe('Strong central reply');
    expect(u1.tree!.nodes[t4.currentNodeId].nags).toContain(1);

    // Redo reapplies delete
    expect(canRedoTree(u1.history)).toBe(true);
    const r1 = redoTreeHistory(u1.history, u1.tree!);
    expect(r1.tree).not.toBeNull();
    expect(Object.keys(r1.tree!.nodes).length).toBe(1);
  });

  it('ignores pure cursor navigation changes without content edits', () => {
    let history = createTreeHistory(10);
    const t0 = createEmptyGameTree();
    const t1 = addMoveToTree(t0, 'd2', 'd4')!;
    history = recordTreeChange(history, t0, t1);

    const navigated = { ...t1, currentNodeId: t1.rootId };
    const afterNav = recordTreeChange(history, t1, navigated);
    expect(afterNav.past.length).toBe(history.past.length);
  });

  it('respects maxSize cap on history stack', () => {
    let history = createTreeHistory(5);
    let cur = createEmptyGameTree();
    for (let i = 0; i < 12; i++) {
      const next = setNodeComment(cur, cur.rootId, `note-${i}`);
      history = recordTreeChange(history, cur, next);
      cur = next;
    }
    expect(history.past.length).toBe(5);
  });
});
