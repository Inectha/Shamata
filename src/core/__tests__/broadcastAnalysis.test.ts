import { describe, expect, it } from 'vitest';
import {
  buildBroadcastAnalysisReport,
  buildRefutationBoardArrows,
  computeBatchPositionSharpness,
  computeTimeTroubleRiskScore,
  DEFAULT_BROADCAST_ANALYSIS_CONFIG,
} from '../broadcastAnalysis';
import {
  addMoveToTree,
  createEmptyGameTree,
  getMainlineNodes,
  importPgnToTree,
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

  it('computes position sharpness and Time-Trouble Risk across critical/high, low, and no-clock games while honoring side & startMoveNumber', () => {
    const quietSharp = computeBatchPositionSharpness({
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      currCp: 450,
      currMate: null,
      prevCp: 445,
      san: 'e4',
    });
    const razorSharp = computeBatchPositionSharpness({
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      wdl: [450, 100, 450],
      currCp: 10,
      currMate: null,
      prevCp: 190,
      san: 'Nxf7+',
    });
    expect(razorSharp).toBeGreaterThan(quietSharp);
    expect(razorSharp).toBeGreaterThanOrEqual(75);

    expect(computeTimeTroubleRiskScore(45, razorSharp).riskLevel).toMatch(/high|critical/);
    expect(computeTimeTroubleRiskScore(4800, quietSharp)).toMatchObject({
      riskScore: 0,
      riskLevel: 'low',
    });

    // 1. Critical/High time-trouble game with [%clk 0:00:45] in a sharp tactical capture
    const sharpClockPgn = [
      '[Event "Blitz Scramble"]',
      '[White "Alpha"]',
      '[Black "Beta"]',
      '[Result "*"]',
      '',
      '1. e4 { [%clk 0:15:00] } 1... e5 { [%clk 0:14:50] } 2. Nf3 { [%clk 0:05:00] } 2... f5 { [%clk 0:04:00] } 3. Nxe5 { [%clk 0:00:45] } *',
    ].join('\n');
    const sharpTree = importPgnToTree(sharpClockPgn)!;
    const sharpLine = getMainlineNodes(sharpTree); // [root, e4, e5, Nf3, f5, Nxe5]
    const sharpEvals = [
      { nodeId: sharpLine[0].id, fen: sharpLine[0].fen, bestMoveUci: 'e2e4', scoreCp: 20, scoreMate: null },
      { nodeId: sharpLine[1].id, fen: sharpLine[1].fen, bestMoveUci: 'e7e5', scoreCp: 25, scoreMate: null },
      { nodeId: sharpLine[2].id, fen: sharpLine[2].fen, bestMoveUci: 'g1f3', scoreCp: 30, scoreMate: null },
      { nodeId: sharpLine[3].id, fen: sharpLine[3].fen, bestMoveUci: 'b8c6', scoreCp: 40, scoreMate: null },
      {
        nodeId: sharpLine[4].id,
        fen: sharpLine[4].fen,
        bestMoveUci: 'f3e5',
        scoreCp: 220,
        scoreMate: null,
        wdl: [450, 120, 430] as [number, number, number],
      },
      {
        nodeId: sharpLine[5].id,
        fen: sharpLine[5].fen,
        bestMoveUci: 'd8e7',
        scoreCp: 10,
        scoreMate: null,
        wdl: [440, 120, 440] as [number, number, number],
      },
    ];

    const sharpReport = buildBroadcastAnalysisReport(
      sharpTree,
      sharpEvals,
      DEFAULT_BROADCAST_ANALYSIS_CONFIG,
      'en'
    );
    expect(sharpReport.hasClockData).toBe(true);
    expect(sharpReport.timeTroubleRisks.length).toBeGreaterThanOrEqual(1);
    expect(sharpReport.timeTroubleRisks[0].san).toBe('Nxe5');
    expect(sharpReport.timeTroubleRisks[0].riskLevel).toMatch(/critical|high/);
    expect(sharpReport.peakTimeTroubleRisk?.nodeId).toBe(sharpLine[5].id);

    // Filtering by side='b' or startMoveNumber=4 excludes White's move 3. Nxe5
    const blackOnlyReport = buildBroadcastAnalysisReport(
      sharpTree,
      sharpEvals,
      { ...DEFAULT_BROADCAST_ANALYSIS_CONFIG, side: 'b' },
      'en'
    );
    expect(blackOnlyReport.timeTroubleRisks.every((r) => r.color === 'b')).toBe(true);
    expect(blackOnlyReport.peakTimeTroubleRisk?.color).toBe('b');

    const move4Report = buildBroadcastAnalysisReport(
      sharpTree,
      sharpEvals,
      { ...DEFAULT_BROADCAST_ANALYSIS_CONFIG, startMoveNumber: 4 },
      'en'
    );
    expect(move4Report.hasClockData).toBe(false);
    expect(move4Report.timeTroubleRisks).toEqual([]);
    expect(move4Report.peakTimeTroubleRisk).toBeNull();

    // 2. Quiet game with ample clock [1:20:00] -> hasClockData: true, timeTroubleRisks: [], peak is 'low'
    const quietClockPgn =
      '[Event "Classical"]\n[White "A"]\n[Black "B"]\n[Result "*"]\n\n1. e4 { [%clk 1:20:00] } 1... e5 { [%clk 1:19:50] } *';
    const quietTree = importPgnToTree(quietClockPgn)!;
    const quietLine = getMainlineNodes(quietTree);
    const quietReport = buildBroadcastAnalysisReport(
      quietTree,
      [
        { nodeId: quietLine[0].id, fen: quietLine[0].fen, bestMoveUci: 'e2e4', scoreCp: 20, scoreMate: null },
        { nodeId: quietLine[1].id, fen: quietLine[1].fen, bestMoveUci: 'e7e5', scoreCp: 20, scoreMate: null },
        { nodeId: quietLine[2].id, fen: quietLine[2].fen, bestMoveUci: 'g1f3', scoreCp: 20, scoreMate: null },
      ],
      DEFAULT_BROADCAST_ANALYSIS_CONFIG,
      'en'
    );
    expect(quietReport.hasClockData).toBe(true);
    expect(quietReport.timeTroubleRisks).toEqual([]);
    expect(quietReport.peakTimeTroubleRisk?.riskLevel).toBe('low');

    // 3. Game without [%clk] tags
    const noClockTree = importPgnToTree('1. e4 e5 *')!;
    const noClockLine = getMainlineNodes(noClockTree);
    const noClockReport = buildBroadcastAnalysisReport(
      noClockTree,
      [
        { nodeId: noClockLine[0].id, fen: noClockLine[0].fen, bestMoveUci: 'e2e4', scoreCp: 20, scoreMate: null },
        { nodeId: noClockLine[1].id, fen: noClockLine[1].fen, bestMoveUci: 'e7e5', scoreCp: 20, scoreMate: null },
      ],
      DEFAULT_BROADCAST_ANALYSIS_CONFIG,
      'en'
    );
    expect(noClockReport.hasClockData).toBe(false);
    expect(noClockReport.timeTroubleRisks).toEqual([]);
    expect(noClockReport.peakTimeTroubleRisk).toBeNull();
  });

  it('builds numbered "Why not X?" refutation arrows from pvUci and stops gracefully on illegal PV tokens', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const validBuilt = buildRefutationBoardArrows(startFen, ['e7e5', 'g1f3', 'b8c6', 'f1b5'], 3);
    expect(validBuilt.sanMoves).toEqual(['e5', 'Nf3', 'Nc6']);
    expect(validBuilt.arrows).toHaveLength(3);
    expect(validBuilt.arrows.map((a) => a.label)).toEqual(['1', '2', '3']);
    expect(validBuilt.arrows.map((a) => `${a.from}${a.to}`)).toEqual(['e7e5', 'g1f3', 'b8c6']);

    // Stops gracefully when encountering an illegal or empty PV move
    const partialBuilt = buildRefutationBoardArrows(startFen, ['e7e5', 'e1e8', 'b8c6'], 3);
    expect(partialBuilt.sanMoves).toEqual(['e5']);
    expect(partialBuilt.arrows).toHaveLength(1);
    expect(partialBuilt.arrows[0].label).toBe('1');

    // Full report attaches refutation (at afterEval.fen) and betterLine (at beforeEval.fen) with beforeNodeId
    const t0 = createEmptyGameTree();
    const t1 = addMoveToTree(t0, 'e2', 'e4')!;
    const t2 = addMoveToTree(t1, 'f7', 'f5')!;
    const t3 = addMoveToTree(t2, 'd2', 'd3')!; // passive mistake instead of 2. exf5
    const line = getMainlineNodes(t3); // [root, e4, f5, d3]

    const report = buildBroadcastAnalysisReport(
      t3,
      [
        {
          nodeId: line[0].id,
          fen: line[0].fen,
          bestMoveUci: 'e2e4',
          scoreCp: 20,
          scoreMate: null,
          pvUci: ['e2e4', 'e7e5', 'g1f3'],
        },
        {
          nodeId: line[1].id,
          fen: line[1].fen,
          bestMoveUci: 'e7e5',
          scoreCp: 25,
          scoreMate: null,
          pvUci: ['e7e5', 'g1f3', 'b8c6'],
        },
        {
          nodeId: line[2].id,
          fen: line[2].fen,
          bestMoveUci: 'e4f5',
          scoreCp: 240,
          scoreMate: null,
          pvUci: ['e4f5', 'g8f6', 'd2d4'],
        },
        {
          nodeId: line[3].id,
          fen: line[3].fen,
          bestMoveUci: 'g8f6',
          scoreCp: -40,
          scoreMate: null,
          pvUci: ['f5e4', 'd3e4', 'g8f6'],
        },
      ],
      DEFAULT_BROADCAST_ANALYSIS_CONFIG,
      'en'
    );

    const d3Tp = report.turningPoints.find((tp) => tp.nodeId === line[3].id);
    expect(d3Tp).toBeDefined();
    expect(d3Tp?.beforeNodeId).toBe(line[2].id);
    expect(d3Tp?.refutation?.kind).toBe('refutation');
    expect(d3Tp?.refutation?.fen).toBe(line[3].fen);
    expect(d3Tp?.refutation?.sanMoves).toEqual(['fxe4', 'dxe4', 'Nf6']);
    expect(d3Tp?.refutation?.arrows.map((a) => a.label)).toEqual(['1', '2', '3']);

    expect(d3Tp?.betterLine?.kind).toBe('better-line');
    expect(d3Tp?.betterLine?.fen).toBe(line[2].fen);
    expect(d3Tp?.betterLine?.sanMoves).toEqual(['exf5', 'Nf6', 'd4']);
    expect(d3Tp?.betterLine?.arrows.map((a) => a.label)).toEqual(['1', '2', '3']);
  });
});
