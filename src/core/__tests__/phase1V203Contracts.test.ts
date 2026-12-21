import { describe, expect, it } from 'vitest';
import {
  buildBroadcastAnalysisReport,
  DEFAULT_BROADCAST_ANALYSIS_CONFIG,
} from '../broadcastAnalysis';
import {
  addMoveToTree,
  exportTreeToPgn,
  getMainlineNodes,
  importPgnToTree,
  navigateToNode,
} from '../gameTree';
import { computeLiveShadowSyncStatus } from '../../hooks/useLiveBroadcast';

describe('Shamata v2.0.3 Fase 1 Contracts — PGN Refutation Variations & Live Shadow-Sync', () => {
  it('inserts clickable 3-5 ply stronger-line and refutation PGN variations into GameTree without mutating mainline or breaking PGN round-trip', () => {
    const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Ng5 Qxg5 5. d3 Qf6 *';
    const tree = importPgnToTree(pgn);
    expect(tree).not.toBeNull();
    const baseTree = tree!;
    const mainline = getMainlineNodes(baseTree); // includes root at index 0
    const moves = mainline.slice(1);
    expect(moves.length).toBe(10);

    // Build mock batch evaluations where 4. Ng5?? (ply 7) drops from +20 to -380
    const evals = [
      {
        nodeId: baseTree.rootId,
        ply: 0,
        fen: baseTree.nodes[baseTree.rootId].fen,
        scoreCp: 20,
        scoreMate: null,
        bestMoveUci: 'e2e4',
        pvUci: ['e2e4'],
      },
      ...moves.map((node, idx) => {
        const ply = idx + 1;
        if (ply === 6) {
          // Position before 4. Ng5: best line is 4. c3 Nf6 5. d4 exd4
          return {
            nodeId: node.id,
            ply,
            fen: node.fen,
            scoreCp: 25,
            scoreMate: null,
            bestMoveUci: 'c2c3',
            pvUci: ['c2c3', 'g8f6', 'd2d4', 'e5d4', 'c3d4'],
          };
        }
        if (ply === 7) {
          // After 4. Ng5??: Black refutation 4...Nh6 5. d3 (distinct from played 4...Qxg5 to test side-variation insertion)
          return {
            nodeId: node.id,
            ply,
            fen: node.fen,
            scoreCp: -380,
            scoreMate: null,
            bestMoveUci: 'g8h6',
            pvUci: ['g8h6', 'd2d3', 'd7d6', 'e1g1'],
          };
        }
        return {
          nodeId: node.id,
          ply,
          fen: node.fen,
          scoreCp: ply > 7 ? -370 : 20,
          scoreMate: null,
          bestMoveUci: null,
          pvUci: [],
        };
      }),
    ];

    const report = buildBroadcastAnalysisReport(
      baseTree,
      evals,
      {
        ...DEFAULT_BROADCAST_ANALYSIS_CONFIG,
        insertRefutations: true,
        refutationThreshold: 'mistake',
      },
      'en'
    );

    // Mainline stays completely intact
    const newMoves = getMainlineNodes(report.tree).slice(1);
    expect(newMoves.map((n) => n.san)).toEqual(moves.map((n) => n.san));

    // Before 4. Ng5 (ply 6, Bc5), a clickable variation starting with c3 (5 plies) was added
    const beforeBlunderNode = report.tree.nodes[moves[5].id];
    expect(beforeBlunderNode.children.length).toBeGreaterThanOrEqual(2);
    const betterVarHead = report.tree.nodes[beforeBlunderNode.children[1]];
    expect(betterVarHead.san).toBe('c3');
    expect(betterVarHead.comment).toContain('Stronger line');

    // Follow variation depth (should be 5 plies: c3 Nf6 d4 exd4 cxd4)
    let depth = 1;
    let cur = betterVarHead;
    while (cur.children.length > 0) {
      cur = report.tree.nodes[cur.children[0]];
      depth += 1;
    }
    expect(depth).toBe(5);

    // After 4. Ng5 (ply 7), refutation variation starting with Nh6 was added as side variation
    const blunderNode = report.tree.nodes[moves[6].id];
    expect(blunderNode.children.length).toBeGreaterThanOrEqual(2);
    const refVarHead = report.tree.nodes[blunderNode.children[1]];
    expect(refVarHead.san).toBe('Nh6');
    expect(refVarHead.comment).toContain('Refutation');

    // 100% PGN round-trip preserves both mainline and inserted variations
    const exportedPgn = exportTreeToPgn(report.tree);
    expect(exportedPgn).toContain('4. c3');
    expect(exportedPgn).toContain('4... Nh6');
    const reimported = importPgnToTree(exportedPgn);
    expect(reimported).not.toBeNull();
    expect(getMainlineNodes(reimported!).slice(1).map((n) => n.san)).toEqual(
      moves.map((n) => n.san)
    );
  });

  it('computes shadow-sync jump-back status when commentator steps back or explores a side variation', () => {
    const baseTree = importPgnToTree('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *')!;
    const moves = getMainlineNodes(baseTree).slice(1);
    const liveTipId = moves[moves.length - 1].id; // 3...a6 (ply 6)

    // At live tip -> null
    const atTip = navigateToNode(baseTree, liveTipId);
    expect(computeLiveShadowSyncStatus(atTip, liveTipId, 'game-1')).toBeNull();

    // No active game -> null
    const steppedBack = navigateToNode(baseTree, moves[3].id); // 2...Nc6 (ply 4)
    expect(computeLiveShadowSyncStatus(steppedBack, liveTipId, null)).toBeNull();

    // Stepped back 2 plies -> shows "3...a6" with pliesBehind: 2
    const behindStatus = computeLiveShadowSyncStatus(steppedBack, liveTipId, 'game-1');
    expect(behindStatus).toEqual({
      liveTipNodeId: liveTipId,
      moveLabel: '3...a6',
      pliesBehind: 2,
    });

    // Exploring a side variation at ply 5 -> still offers jump-back to 3...a6 (+1)
    const onSideVar = addMoveToTree(steppedBack, 'f1', 'c4')!;
    const varStatus = computeLiveShadowSyncStatus(onSideVar, liveTipId, 'game-1');
    expect(varStatus).toEqual({
      liveTipNodeId: liveTipId,
      moveLabel: '3...a6',
      pliesBehind: 1,
    });
  });
});
