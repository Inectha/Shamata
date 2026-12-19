import { describe, expect, it } from 'vitest';
import {
  addMoveToTree,
  classifyGameEvaluations,
  createEmptyGameTree,
  exportTreeToPgn,
  extractPgnCommentMeta,
  formatDisplayComment,
  getMainlineNodes,
  importPgnToTree,
} from '../gameTree';

describe('moveTreeOverhaul', () => {
  it('formatDisplayComment and extractPgnCommentMeta strip PGN tags and extract clean eval/clock metadata', () => {
    const raw = '{ [%eval 0.35] [%clk 0:04:55] [%cal Ge2e4] Human insight about the center }'.slice(
      2,
      -2
    );
    expect(formatDisplayComment(raw)).toBe('Human insight about the center');
    expect(extractPgnCommentMeta(raw)).toEqual({
      cleanText: 'Human insight about the center',
      evalText: '+0.35',
      clockText: '0:04:55',
    });

    const mateMeta = extractPgnCommentMeta('[%eval #3] [%clk 0:12:04] Forced mating net');
    expect(mateMeta).toEqual({
      cleanText: 'Forced mating net',
      evalText: '#3',
      clockText: '0:12:04',
    });

    const inlineEval = extractPgnCommentMeta('[+1.25] | Strong central outpost | [#-2]');
    expect(inlineEval.cleanText).toBe('Strong central outpost');
    expect(inlineEval.evalText).toBe('+1.25');

    expect(formatDisplayComment('[%eval -0.00] [%clk 1:30:00]')).toBe('');
    expect(extractPgnCommentMeta('[%eval -0.00] [%clk 1:30:00]')).toEqual({
      cleanText: '',
      evalText: '0.00',
      clockText: '1:30:00',
    });

    expect(formatDisplayComment('[#4] Forced sequence')).toBe('Forced sequence');
    expect(extractPgnCommentMeta('[#4] Forced sequence')).toEqual({
      cleanText: 'Forced sequence',
      evalText: '#4',
    });

    expect(formatDisplayComment(undefined)).toBe('');
    expect(extractPgnCommentMeta(undefined)).toEqual({ cleanText: '' });
  });

  it('formatDisplayComment and extractPgnCommentMeta handle multiple | separators, [#M3]/[#-M2] mates, inline [-1.26], and preserve [note] brackets', () => {
    expect(formatDisplayComment('[%eval 0.35] | [%clk 0:04:55] | Human note')).toBe('Human note');
    expect(extractPgnCommentMeta('[%eval 0.35] | [%clk 0:04:55] | Human note')).toEqual({
      cleanText: 'Human note',
      evalText: '+0.35',
      clockText: '0:04:55',
    });

    expect(formatDisplayComment('First | [%eval 0.35] | Second')).toBe('First | Second');
    expect(formatDisplayComment('Note | |')).toBe('Note');

    expect(formatDisplayComment('[#M3] Forced mate')).toBe('Forced mate');
    expect(extractPgnCommentMeta('[#M3] Forced mate')).toEqual({
      cleanText: 'Forced mate',
      evalText: '#M3',
    });
    expect(formatDisplayComment('[#-M2] Black mates')).toBe('Black mates');
    expect(extractPgnCommentMeta('[#-M2] Black mates')).toEqual({
      cleanText: 'Black mates',
      evalText: '#-M2',
    });

    expect(formatDisplayComment('[%clk 0:05:00] [-1.26] Human note')).toBe('Human note');
    expect(extractPgnCommentMeta('[%clk 0:05:00] [-1.26] Human note')).toEqual({
      cleanText: 'Human note',
      evalText: '-1.26',
      clockText: '0:05:00',
    });

    expect(formatDisplayComment('Before [-1.26] After')).toBe('Before After');
    expect(extractPgnCommentMeta('Before [-1.26] After')).toEqual({
      cleanText: 'Before After',
      evalText: '-1.26',
    });

    expect(formatDisplayComment('Keep [note] intact')).toBe('Keep [note] intact');
    expect(extractPgnCommentMeta('Keep [note] intact')).toEqual({
      cleanText: 'Keep [note] intact',
    });
  });

  it('importPgnToTree -> exportTreeToPgn preserves raw [%eval] / [%clk], NAGs, root comments, and nested variations intact', () => {
    const pgn = [
      '[Event "World Championship"]',
      '[Site "Local"]',
      '[Date "2026.01.01"]',
      '[Round "1"]',
      '[White "Carlsen, M."]',
      '[Black "Gukesh, D."]',
      '[Result "*"]',
      '',
      '{ [%eval 0.12] Game overview note }',
      '1. e4 $1 { [%eval 0.35] [%clk 0:04:55] Human insight } 1... e5 (1... c5 $5 { [%eval 0.28] [%clk 0:04:50] Sicilian sideline } 2. Nf3 (2. c3 { [%eval 0.15] Alapin sub-variation } 2... d5) 2... d6) 2. Nf3 $3 { [%eval 0.42] [%clk 0:04:48] Developing with tempo } *',
    ].join('\n');

    const tree = importPgnToTree(pgn);
    expect(tree).not.toBeNull();

    const root = tree!.nodes[tree!.rootId];
    expect(root.comment).toContain('[%eval 0.12]');
    expect(formatDisplayComment(root.comment)).toBe('Game overview note');

    const e4 = tree!.nodes[root.children[0]];
    expect(e4.san).toBe('e4');
    expect(e4.nags).toContain(1);
    expect(e4.comment).toContain('[%eval 0.35]');
    expect(e4.comment).toContain('[%clk 0:04:55]');
    expect(e4.children.length).toBe(2);

    const c5 = tree!.nodes[e4.children[1]];
    expect(c5.san).toBe('c5');
    expect(c5.nags).toContain(5);
    expect(c5.children.length).toBe(2);
    const nf3Var = tree!.nodes[c5.children[0]];
    expect(nf3Var.san).toBe('Nf3');
    const c3Nested = tree!.nodes[c5.children[1]];
    expect(c3Nested.san).toBe('c3');
    expect(c3Nested.comment).toContain('[%eval 0.15]');

    const exported = exportTreeToPgn(tree!);
    expect(exported).toContain('[%eval 0.12] Game overview note');
    expect(exported).toContain('[%eval 0.35] [%clk 0:04:55] Human insight');
    expect(exported).toContain('[%eval 0.28] [%clk 0:04:50] Sicilian sideline');
    expect(exported).toContain('[%eval 0.15] Alapin sub-variation');
    expect(exported).toContain('[%eval 0.42] [%clk 0:04:48] Developing with tempo');
    expect(exported).toContain('$1');
    expect(exported).toContain('$5');
    expect(exported).toContain('$3');

    const reimported = importPgnToTree(exported);
    expect(reimported).not.toBeNull();
    const reE4 = reimported!.nodes[reimported!.nodes[reimported!.rootId].children[0]];
    expect(reE4.comment).toBe('[%eval 0.35] [%clk 0:04:55] Human insight');
  });

  it('keeps opening ply <= 6 guard against false-positive ?! inaccuracies in classifyGameEvaluations', () => {
    const t0 = createEmptyGameTree();
    const t1 = addMoveToTree(t0, 'c2', 'c4')!;
    const t2 = addMoveToTree(t1, 'c7', 'c6')!;
    const t3 = addMoveToTree(t2, 'g2', 'g3')!;
    const t4 = addMoveToTree(t3, 'd7', 'd5')!;
    const t5 = addMoveToTree(t4, 'f1', 'g2')!;
    const t6 = addMoveToTree(t5, 'g8', 'f6')!;

    const line = getMainlineNodes(t6); // [root, c4, c6, g3, d5, Bg2, Nf6] -> ply 1..6
    // Simulate ~8-11% win-rate oscillation from STM eval shifts while position stays solid (>= 42% win)
    const evals = [
      { nodeId: line[0].id, fen: line[0].fen, bestMoveUci: 'e2e4', scoreCp: 50, scoreMate: null },
      { nodeId: line[1].id, fen: line[1].fen, bestMoveUci: 'e7e5', scoreCp: -40, scoreMate: null },
      { nodeId: line[2].id, fen: line[2].fen, bestMoveUci: 'd2d4', scoreCp: 75, scoreMate: null },
      { nodeId: line[3].id, fen: line[3].fen, bestMoveUci: 'd7d5', scoreCp: -45, scoreMate: null },
      { nodeId: line[4].id, fen: line[4].fen, bestMoveUci: 'f1g2', scoreCp: 50, scoreMate: null },
      { nodeId: line[5].id, fen: line[5].fen, bestMoveUci: 'g8f6', scoreCp: -45, scoreMate: null },
      { nodeId: line[6].id, fen: line[6].fen, bestMoveUci: 'g1f3', scoreCp: 45, scoreMate: null },
    ];

    const summary = classifyGameEvaluations(t6, evals);
    expect(summary.counts.w.inaccuracy).toBe(0);
    expect(summary.counts.b.inaccuracy).toBe(0);
    expect(summary.counts.w.mistake).toBe(0);
    expect(summary.counts.b.mistake).toBe(0);
    for (const n of line.slice(1)) {
      const classified = summary.tree.nodes[n.id];
      expect(classified.nags).not.toContain(6);
      expect(classified.classification).toBe('book');
    }
  });

  it('preserves positional/eval NAGs (e.g. $14, $132) while replacing or clearing move-quality NAGs in classifyGameEvaluations', () => {
    const t0 = createEmptyGameTree();
    const t1 = addMoveToTree(t0, 'e2', 'e4')!;
    const t2 = addMoveToTree(t1, 'e7', 'e5')!;
    const t3 = addMoveToTree(t2, 'g1', 'f3')!;
    const t4 = addMoveToTree(t3, 'b8', 'c6')!;
    const t5 = addMoveToTree(t4, 'f1', 'b5')!;
    const t6 = addMoveToTree(t5, 'a7', 'a6')!;
    const t7 = addMoveToTree(t6, 'b5', 'a4')!; // ply 7: blunder (with $14 + $1)
    const t8 = addMoveToTree(t7, 'g8', 'f6')!; // ply 8: re-classified as best (with $14 + $4)

    const line = getMainlineNodes(t8);
    // Annotate ply 7 with $1 (strong move) and $14 (⩲)
    line[7].nags = [1, 14];
    // Annotate ply 8 with $4 (stale blunder) and $14 (⩲) and $132 (⇆)
    line[8].nags = [4, 14, 132];

    const evals = [
      { nodeId: line[0].id, fen: line[0].fen, bestMoveUci: 'e2e4', scoreCp: 30, scoreMate: null },
      { nodeId: line[1].id, fen: line[1].fen, bestMoveUci: 'e7e5', scoreCp: 30, scoreMate: null },
      { nodeId: line[2].id, fen: line[2].fen, bestMoveUci: 'g1f3', scoreCp: 30, scoreMate: null },
      { nodeId: line[3].id, fen: line[3].fen, bestMoveUci: 'b8c6', scoreCp: 30, scoreMate: null },
      { nodeId: line[4].id, fen: line[4].fen, bestMoveUci: 'f1b5', scoreCp: 30, scoreMate: null },
      { nodeId: line[5].id, fen: line[5].fen, bestMoveUci: 'a7a6', scoreCp: 30, scoreMate: null },
      { nodeId: line[6].id, fen: line[6].fen, bestMoveUci: 'b5a4', scoreCp: 100, scoreMate: null },
      // White drops from +100cp (~59% win) to -300cp (~25% win) => winLoss >= 20 -> blunder ($4)
      { nodeId: line[7].id, fen: line[7].fen, bestMoveUci: 'g8f6', scoreCp: -300, scoreMate: null },
      // Black plays best move, eval stays -300cp => best (stale $4 cleared, $14 & $132 kept)
      { nodeId: line[8].id, fen: line[8].fen, bestMoveUci: 'd2d3', scoreCp: -300, scoreMate: null },
    ];

    const summary = classifyGameEvaluations(t8, evals);
    const classifiedPly7 = summary.tree.nodes[line[7].id];
    expect(classifiedPly7.classification).toBe('blunder');
    expect(classifiedPly7.nags).toEqual([14, 4]);

    const classifiedPly8 = summary.tree.nodes[line[8].id];
    expect(classifiedPly8.classification).toBe('best');
    expect(classifiedPly8.nags).toEqual([14, 132]);
  });
});
