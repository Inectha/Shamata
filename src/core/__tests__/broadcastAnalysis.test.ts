import { describe, expect, it } from 'vitest';
import {
  buildBroadcastAnalysisReport,
  DEFAULT_BROADCAST_ANALYSIS_CONFIG,
} from '../broadcastAnalysis';
import {
  addMoveToTree,
  createEmptyGameTree,
  getMainlineNodes,
  setNodeComment,
} from '../gameTree';

describe('broadcastAnalysis', () => {
  it('detects turning points, computes ACPL, preserves existing comments, and emits NL/EN summaries', () => {
    const t0 = createEmptyGameTree();
    const t1 = addMoveToTree(t0, 'e2', 'e4')!;
    const t2 = addMoveToTree(t1, 'e7', 'e5')!;
    const t3 = addMoveToTree(t2, 'g1', 'f3')!;
    const t4 = addMoveToTree(t3, 'b8', 'c6')!;
    const withNote = setNodeComment(t4, t4.currentNodeId, 'Main opening line');

    const line = getMainlineNodes(withNote); // [root, e4, e5, Nf3, Nc6]
    const evals = [
      { nodeId: line[0].id, fen: line[0].fen, bestMoveUci: 'e2e4', scoreCp: 20, scoreMate: null }, // root
      { nodeId: line[1].id, fen: line[1].fen, bestMoveUci: 'e7e5', scoreCp: 25, scoreMate: null }, // e4 good
      { nodeId: line[2].id, fen: line[2].fen, bestMoveUci: 'g1f3', scoreCp: 145, scoreMate: null }, // e5 mistake (+120 loss for black)
      { nodeId: line[3].id, fen: line[3].fen, bestMoveUci: 'b8c6', scoreCp: -120, scoreMate: null }, // Nf3 blunder (-265 loss for white)
      { nodeId: line[4].id, fen: line[4].fen, bestMoveUci: 'f1b5', scoreCp: -115, scoreMate: null }, // Nc6 good
    ];

    const reportNl = buildBroadcastAnalysisReport(
      withNote,
      evals,
      { ...DEFAULT_BROADCAST_ANALYSIS_CONFIG, preserveExistingComments: true },
      'nl'
    );

    expect(reportNl.analyzedMoves).toBe(4);
    expect(reportNl.counts.blunder).toBe(1);
    expect(reportNl.counts.mistake).toBe(1);
    expect(reportNl.turningPoints[0].san).toBe('Nf3');
    expect(reportNl.turningPoints[0].classification).toBe('blunder');
    expect(reportNl.whiteAcpl).toBeGreaterThan(0);
    expect(reportNl.blackAcpl).toBeGreaterThan(0);
    expect(reportNl.tree.nodes[line[4].id].comment).toContain('Main opening line');
    expect(reportNl.summaryText.toLowerCase()).toContain('keerpunt');

    const reportEn = buildBroadcastAnalysisReport(
      withNote,
      evals,
      { ...DEFAULT_BROADCAST_ANALYSIS_CONFIG, side: 'w' },
      'en'
    );
    expect(reportEn.analyzedMoves).toBe(2);
    expect(reportEn.summaryText).toContain('White scored');
  });

  it('respects startMoveNumber filter and handles empty games gracefully', () => {
    const empty = createEmptyGameTree();
    const res = buildBroadcastAnalysisReport(
      empty,
      [],
      DEFAULT_BROADCAST_ANALYSIS_CONFIG,
      'en'
    );
    expect(res.analyzedMoves).toBe(0);
    expect(res.turningPoints).toEqual([]);
  });

  it('does not flag standard opening moves (1. c4 c6 2. g3 d5 3. Bg2) as ?! due to STM tempo swings', () => {
    const t0 = createEmptyGameTree();
    const t1 = addMoveToTree(t0, 'c2', 'c4')!;
    const t2 = addMoveToTree(t1, 'c7', 'c6')!;
    const t3 = addMoveToTree(t2, 'g2', 'g3')!;
    const t4 = addMoveToTree(t3, 'd7', 'd5')!;
    const t5 = addMoveToTree(t4, 'f1', 'g2')!;

    const line = getMainlineNodes(t5); // [root, c4, c6, g3, d5, Bg2]
    const evals = [
      { nodeId: line[0].id, fen: line[0].fen, bestMoveUci: 'e2e4', scoreCp: 52, scoreMate: null },
      { nodeId: line[1].id, fen: line[1].fen, bestMoveUci: 'e7e5', scoreCp: -38, scoreMate: null },
      { nodeId: line[2].id, fen: line[2].fen, bestMoveUci: 'd2d4', scoreCp: 72, scoreMate: null },
      { nodeId: line[3].id, fen: line[3].fen, bestMoveUci: 'd7d5', scoreCp: -38, scoreMate: null },
      { nodeId: line[4].id, fen: line[4].fen, bestMoveUci: 'f1g2', scoreCp: 40, scoreMate: null },
      { nodeId: line[5].id, fen: line[5].fen, bestMoveUci: 'g8f6', scoreCp: -46, scoreMate: null },
    ];

    const report = buildBroadcastAnalysisReport(
      t5,
      evals,
      DEFAULT_BROADCAST_ANALYSIS_CONFIG,
      'nl'
    );

    expect(report.counts.inaccuracy).toBe(0);
    expect(report.counts.mistake).toBe(0);
    expect(report.counts.blunder).toBe(0);
    for (const node of line.slice(1)) {
      expect(report.tree.nodes[node.id].nags).toEqual([]);
    }
  });

  it('emits standard [%eval] tags, preserves nags when annotateNags=false, and formats mate scores as #N', () => {
    const t0 = createEmptyGameTree();
    const t1 = addMoveToTree(t0, 'e2', 'e4')!;
    const t2 = addMoveToTree(t1, 'e7', 'e5')!;
    const line = getMainlineNodes(t2);
    const evals = [
      { nodeId: line[0].id, fen: line[0].fen, bestMoveUci: 'e2e4', scoreCp: null, scoreMate: 3 },
      { nodeId: line[1].id, fen: line[1].fen, bestMoveUci: 'e7e5', scoreCp: null, scoreMate: -2 },
      { nodeId: line[2].id, fen: line[2].fen, bestMoveUci: 'd2d4', scoreCp: 25, scoreMate: null },
    ];

    const report = buildBroadcastAnalysisReport(
      t2,
      evals,
      { ...DEFAULT_BROADCAST_ANALYSIS_CONFIG, annotateNags: false, addEvalTags: true },
      'en'
    );

    expect(report.tree.nodes[line[1].id].comment).toContain('[%eval #-2]');
    expect(report.tree.nodes[line[1].id].comment).toContain('#3 → -#2');
    expect(report.tree.nodes[line[2].id].comment).toContain('[%eval 0.25]');
    expect(report.tree.nodes[line[1].id].nags).toEqual([]);
  });

  it('honors insertRefutations and refutationThreshold while preserving existing comments', () => {
    const t0 = createEmptyGameTree();
    const t1 = addMoveToTree(t0, 'e2', 'e4')!; // inaccuracy (~70cp)
    const t2 = addMoveToTree(t1, 'e7', 'e5')!; // mistake (~130cp)
    const t3 = addMoveToTree(t2, 'g1', 'f3')!; // blunder (~250cp)
    const withNote = setNodeComment(t3, t3.currentNodeId, 'Original note');
    const line = getMainlineNodes(withNote); // [root, e4, e5, Nf3]

    const evals = [
      { nodeId: line[0].id, fen: line[0].fen, bestMoveUci: 'd2d4', scoreCp: 30, scoreMate: null },
      { nodeId: line[1].id, fen: line[1].fen, bestMoveUci: 'c7c5', scoreCp: -40, scoreMate: null }, // white loss 70 (inaccuracy)
      { nodeId: line[2].id, fen: line[2].fen, bestMoveUci: 'b1c3', scoreCp: 90, scoreMate: null }, // black loss 130 (mistake)
      { nodeId: line[3].id, fen: line[3].fen, bestMoveUci: 'd7d5', scoreCp: -160, scoreMate: null }, // white loss 250 (blunder)
    ];

    const withRefutations = buildBroadcastAnalysisReport(
      withNote,
      evals,
      {
        ...DEFAULT_BROADCAST_ANALYSIS_CONFIG,
        addEvalTags: false,
        addBroadcastComments: false,
        insertRefutations: true,
        refutationThreshold: 'mistake',
        preserveExistingComments: true,
      },
      'en'
    );
    expect(withRefutations.tree.nodes[line[1].id].comment ?? '').not.toContain('Better was');
    expect(withRefutations.tree.nodes[line[2].id].comment).toContain('Better was c5.');
    expect(withRefutations.tree.nodes[line[3].id].comment).toContain('Original note | Better was Nc3.');

    const blunderOnly = buildBroadcastAnalysisReport(
      withNote,
      evals,
      {
        ...DEFAULT_BROADCAST_ANALYSIS_CONFIG,
        addEvalTags: false,
        addBroadcastComments: false,
        insertRefutations: true,
        refutationThreshold: 'blunder',
        preserveExistingComments: true,
      },
      'nl'
    );
    expect(blunderOnly.tree.nodes[line[1].id].comment ?? '').not.toContain('Beter was');
    expect(blunderOnly.tree.nodes[line[2].id].comment ?? '').not.toContain('Beter was');
    expect(blunderOnly.tree.nodes[line[3].id].comment).toContain('Original note | Beter was Nc3.');

    const noRefutations = buildBroadcastAnalysisReport(
      withNote,
      evals,
      {
        ...DEFAULT_BROADCAST_ANALYSIS_CONFIG,
        addEvalTags: false,
        addBroadcastComments: false,
        insertRefutations: false,
        refutationThreshold: 'inaccuracy',
        preserveExistingComments: true,
      },
      'en'
    );
    expect(noRefutations.tree.nodes[line[1].id].comment ?? '').not.toContain('Better was');
    expect(noRefutations.tree.nodes[line[2].id].comment ?? '').not.toContain('Better was');
    expect(noRefutations.tree.nodes[line[3].id].comment).toBe('Original note');
  });
});
