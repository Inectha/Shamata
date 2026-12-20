import { describe, expect, it } from 'vitest';
import {
  classifyGameEvaluations,
  exportTreeToPgn,
  extractPgnCommentMeta,
  formatDisplayComment,
  importPgnToTree,
} from './gameTree';
import { isOpeningBookFen } from './openings';
import type { BatchEvalResultItem } from '../types/chess';

describe('PGN Round-Trip & Openings Integrity', () => {
  it('preserves startingComment separately from post-move comment on import and export', () => {
    const pgn = `[Event "Test"]
[Site "Shamata"]
[Date "2026.12.19"]
[Round "1"]
[White "A"]
[Black "B"]
[Result "*"]

1. e4 e5 ( {Sideline intro} 1... c5 {Sicilian reply} ) 2. Nf3 *`;

    const tree = importPgnToTree(pgn);
    expect(tree).not.toBeNull();
    if (!tree) return;

    const e4 = tree.nodes[tree.nodes.root.children[0]];
    const c5 = tree.nodes[e4.children[1]];
    expect(c5.san).toBe('c5');
    expect(c5.startingComment).toBe('Sideline intro');
    expect(c5.comment).toBe('Sicilian reply');

    const exported = exportTreeToPgn(tree);
    expect(exported).toContain('{ Sideline intro }');
    expect(exported).toContain('{ Sicilian reply }');

    const reimported = importPgnToTree(exported);
    expect(reimported).not.toBeNull();
    if (!reimported) return;
    const reE4 = reimported.nodes[reimported.nodes.root.children[0]];
    const reC5 = reimported.nodes[reE4.children[1]];
    expect(reC5.startingComment).toBe('Sideline intro');
    expect(reC5.comment).toBe('Sicilian reply');
  });

  it('parses and re-exports [%cal] and [%csl] with G/R/Y/B colors without duplicating tags', () => {
    const pgn = `1. e4 { Key center control [%cal Ge2e4,Rd4d5] [%csl Gf3,Bc4] } 1... e5 *`;
    const tree = importPgnToTree(pgn);
    expect(tree).not.toBeNull();
    if (!tree) return;

    const e4 = tree.nodes[tree.nodes.root.children[0]];
    expect(e4.userArrows).toHaveLength(2);
    expect(e4.userArrows?.[0]).toMatchObject({ from: 'e2', to: 'e4', color: '#5CA66B' });
    expect(e4.userArrows?.[1]).toMatchObject({ from: 'd4', to: 'd5', color: '#D15B5B' });
    expect(e4.userHighlights).toEqual(['f3', 'c4']);
    expect(e4.userHighlightColors).toEqual({ f3: '#5CA66B', c4: '#5B9BD5' });

    const exported = exportTreeToPgn(tree);
    expect(exported).toContain('[%cal Ge2e4,Rd4d5]');
    expect(exported).toContain('[%csl Gf3,Bc4]');
    // Should only appear once
    expect(exported.match(/\[%cal\s+/g)?.length).toBe(1);
    expect(exported.match(/\[%csl\s+/g)?.length).toBe(1);
  });

  it('does not strip unsigned prose brackets like [1.5] while preserving signed inline evals', () => {
    const prose = 'See section [1.5] for details';
    expect(formatDisplayComment(prose)).toBe(prose);
    expect(extractPgnCommentMeta(prose).evalText).toBeUndefined();

    const evalComment = 'Strong move [+1.25]';
    expect(extractPgnCommentMeta(evalComment).evalText).toBe('+1.25');
    expect(formatDisplayComment(evalComment)).toBe('Strong move');
  });

  it('recognizes deep opening theory (Marshall Attack ply > 6) as book via openings.ts', () => {
    const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 O-O 8. c3 d5 *';
    const tree = importPgnToTree(pgn);
    expect(tree).not.toBeNull();
    if (!tree) return;

    const evalItems: BatchEvalResultItem[] = [];
    let cur = tree.nodes[tree.rootId];
    while (cur) {
      evalItems.push({ nodeId: cur.id, fen: cur.fen, scoreCp: 20, scoreMate: null, bestMoveUci: cur.uci });
      cur = cur.children[0] ? tree.nodes[cur.children[0]] : undefined!;
    }

    const summary = classifyGameEvaluations(tree, evalItems);
    const lastId = Object.keys(summary.tree.nodes).find(
      (id) => summary.tree.nodes[id].san === 'd5'
    );
    expect(lastId).toBeDefined();
    if (lastId) {
      expect(isOpeningBookFen(summary.tree.nodes[lastId].fen)).toBe(true);
      expect(summary.tree.nodes[lastId].classification).toBe('book');
    }
  });

  it('rejects corrupt/garbage PGN text while still allowing valid header-only studies', () => {
    expect(importPgnToTree('')).toBeNull();
    expect(importPgnToTree('   \n  ')).toBeNull();
    expect(importPgnToTree('not valid pgn @@@ ### 12345')).toBeNull();
    expect(importPgnToTree('[Event "Broken"]\n\n1. Zzz9 Qqx8 *')).toBeNull();

    const headerOnly = importPgnToTree('[Event "Empty Study"]\n[White "White"]\n\n*');
    expect(headerOnly).not.toBeNull();
    expect(headerOnly?.headers.Event).toBe('Empty Study');
  });
});
