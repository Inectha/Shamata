import * as fs from 'fs';
import * as path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { computeNearestStripEdge } from '../../components/LiveBroadcastStrip';
import { Button } from '../../components/ui/Button';
import {
  buildBroadcastAnalysisReport,
  buildRefutationBoardArrows,
  DEFAULT_BROADCAST_ANALYSIS_CONFIG,
} from '../broadcastAnalysis';
import { INITIAL_FEN } from '../chessRules';
import {
  addMoveToTree,
  createEmptyGameTree,
  getMainlineNodes,
  importPgnToTree,
} from '../gameTree';
import { buildGameAnalysisPdfHtml } from '../pdfExport';
import { getInlineFallbackLogoSvg } from '../pdfPrintTheme';
import { buildShamataMoveStory } from '../shamataStory';
import { STORAGE_KEYS } from '../storageKeys';

describe('Shamata v2.0.2 UI, Theme, Control & GM-Secondant Overhaul Contracts', () => {
  it('renders <Button> variants, sizes, active ring, and 6px statusDot strictly with --sh-* tokens and zero loud fills', () => {
    const primaryHtml = renderToStaticMarkup(
      React.createElement(Button, { variant: 'primary', size: 'sm' }, 'Analyze')
    );
    expect(primaryHtml).toContain('var(--sh-primary-bg)');
    expect(primaryHtml).not.toMatch(/bg-red-|bg-green-|bg-emerald-|#2D1918|#1E3524/i);

    const dangerHtml = renderToStaticMarkup(
      React.createElement(
        Button,
        { variant: 'danger', size: 'sm', statusDot: 'danger' },
        'Cancel Analysis'
      )
    );
    expect(dangerHtml).toContain('var(--sh-bg-elevated)');
    expect(dangerHtml).toContain('var(--sh-status-danger)');
    expect(dangerHtml).not.toContain('w-full');
    expect(dangerHtml).not.toMatch(/bg-\[#2D1918\]|bg-\[#8C3F3A\]/i);

    const activeHtml = renderToStaticMarkup(
      React.createElement(
        Button,
        { variant: 'secondary', size: 'xs', active: true, statusDot: 'accent' },
        'Why not f3?'
      )
    );
    expect(activeHtml).toContain('var(--sh-pressed-bg)');
    expect(activeHtml).toContain('var(--sh-accent-text');
  });

  it('supports 4-edge docking in LiveBroadcastStrip (top, right, bottom, left) with persisted STORAGE_KEYS.BROADCAST_STRIP_EDGE and prominent close button', () => {
    expect(STORAGE_KEYS.BROADCAST_STRIP_EDGE).toBe('shamata.broadcastStripEdge.v1');

    // Viewport 1400x900 nearest-edge geometry
    expect(computeNearestStripEdge(700, 30, 1400, 900)).toBe('top');
    expect(computeNearestStripEdge(700, 875, 1400, 900)).toBe('bottom');
    expect(computeNearestStripEdge(25, 450, 1400, 900)).toBe('left');
    expect(computeNearestStripEdge(1375, 450, 1400, 900)).toBe('right');

    const stripSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'components', 'LiveBroadcastStrip.tsx'),
      'utf8'
    );
    expect(stripSrc).toContain('data-testid="live-broadcast-drag-handle"');
    expect(stripSrc).toContain('data-testid="live-broadcast-dock-cycle"');
    expect(stripSrc).toContain('data-testid="live-broadcast-close-btn"');
    expect(stripSrc).toContain('data-dock-edge={edge}');

    const appSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'App.tsx'), 'utf8');
    expect(appSrc).toContain("liveBroadcast.stripEdge === 'right'");
    expect(appSrc).toContain("liveBroadcast.stripEdge === 'left'");
    expect(appSrc).toContain("liveBroadcast.stripEdge === 'bottom'");
  });

  it('eliminates legacy SHAMATA CHESS STUDIO branding and old gold/espresso badge from PDF export and main-process fallback', () => {
    const svg = getInlineFallbackLogoSvg(44);
    expect(svg).toContain('rx="12"');
    expect(svg).toContain('#F5F0E6');
    expect(svg).not.toContain('SHAMATA CHESS STUDIO');

    const tree = createEmptyGameTree();
    const html = buildGameAnalysisPdfHtml(tree, INITIAL_FEN, 'en');
    expect(html).toContain('SHAMATA · v');
    expect(html).not.toContain('SHAMATA CHESS STUDIO');

    const mainSrc = fs.readFileSync(path.join(process.cwd(), 'electron', 'main.ts'), 'utf8');
    expect(mainSrc).toContain("'public', 'shamata-logo.png'");
    expect(mainSrc).not.toContain('SHAMATA CHESS STUDIO');
  });

  it('maps Cool Midnight brown surface tokens in src/index.css and removes loud green/red web-app toast fills', () => {
    const css = fs.readFileSync(path.join(process.cwd(), 'src', 'index.css'), 'utf8');
    expect(css).toContain('.bg-\\[\\#241F18\\]');
    expect(css).toContain('.bg-\\[\\#181512\\]');
    expect(css).toContain('--sh-radius-btn: 3px');

    const appSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'App.tsx'), 'utf8');
    const toastSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'components', 'ui', 'Toast.tsx'),
      'utf8'
    );
    expect(appSrc).toContain('<Toast toast={toast} />');
    expect(toastSrc).toContain('data-testid="studio-toast"');
    expect(toastSrc).not.toContain('bg-[#1B2A20]');
    expect(appSrc).not.toContain('bg-[#1B2A20]');

    // 4-ply refutation arrows alternate crimson and bronze without ply 3 & 4 colliding on red
    const built4 = buildRefutationBoardArrows(
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/5P2/PPPP2PP/RNBQKBNR b KQkq - 0 2',
      ['g8f6', 'c2c3', 'b8c6', 'd2d4'],
      4
    );
    expect(built4.arrows).toHaveLength(4);
    expect(built4.arrows[2].color).not.toBe(built4.arrows[3].color);
  });

  it('ranks turning points by Win% swing over noisy winning-stays-winning centipawn drops and never repeats identical boilerplate across consecutive inaccuracies', () => {
    const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. a4 Ba7';
    const tree = importPgnToTree(pgn)!;
    const line = getMainlineNodes(tree);

    // Construct 5 consecutive White inaccuracies/mistakes + 1 winning-stays-winning +800 -> +540 drop vs 1 real 0 -> -195 turnaround
    const evals = line.map((node, idx) => {
      if (idx === 0) return { nodeId: node.id, fen: node.fen, scoreCp: 30, scoreMate: null, bestMoveUci: 'e2e4' };
      // Move 4 White (idx 7, 4. c3): +820 -> +550 (270cp drop, but still completely winning!)
      if (idx === 6) return { nodeId: node.id, fen: node.fen, scoreCp: 820, scoreMate: null, bestMoveUci: 'd2d4' };
      if (idx === 7) return { nodeId: node.id, fen: node.fen, scoreCp: 550, scoreMate: null, bestMoveUci: 'g8f6' };
      // Move 5 White (idx 9, 5. d3): +20 -> -195 (215cp drop, real Win% collapse from equality to lost!)
      if (idx === 8) return { nodeId: node.id, fen: node.fen, scoreCp: 20, scoreMate: null, bestMoveUci: 'd2d4', pvUci: ['d2d4', 'e5d4', 'c3d4'] };
      if (idx === 9) return { nodeId: node.id, fen: node.fen, scoreCp: -195, scoreMate: null, bestMoveUci: 'd7d5', pvUci: ['d7d5', 'e4d5', 'f6d5'] };
      // Consecutive inaccuracies (75cp losses) on later plies
      if (idx === 10) return { nodeId: node.id, fen: node.fen, scoreCp: 40, scoreMate: null, bestMoveUci: 'h2h3' };
      if (idx === 11) return { nodeId: node.id, fen: node.fen, scoreCp: -35, scoreMate: null, bestMoveUci: 'h7h6' };
      if (idx === 12) return { nodeId: node.id, fen: node.fen, scoreCp: 40, scoreMate: null, bestMoveUci: 'b1d2' };
      if (idx === 13) return { nodeId: node.id, fen: node.fen, scoreCp: -35, scoreMate: null, bestMoveUci: 'h7h6' };
      if (idx === 14) return { nodeId: node.id, fen: node.fen, scoreCp: 40, scoreMate: null, bestMoveUci: 'b1d2' };
      if (idx === 15) return { nodeId: node.id, fen: node.fen, scoreCp: -35, scoreMate: null, bestMoveUci: 'h7h6' };
      return { nodeId: node.id, fen: node.fen, scoreCp: 25, scoreMate: null, bestMoveUci: 'e2e4' };
    });

    const report = buildBroadcastAnalysisReport(
      tree,
      evals,
      {
        ...DEFAULT_BROADCAST_ANALYSIS_CONFIG,
        side: 'w',
        startMoveNumber: 4,
        addEvalTags: false,
        addBroadcastComments: true,
        insertRefutations: true,
        refutationThreshold: 'mistake',
      },
      'en'
    );

    // Real 0.20 -> -1.95 blunder (d3) must rank #1 over +8.20 -> +5.50 (c3) despite smaller raw cp loss
    expect(report.turningPoints[0].san).toBe('d3');

    // +8.20 -> +5.50 must NOT claim it "gives away the position" or is a "decisive blunder"
    const winningDropComment = report.tree.nodes[line[7].id].comment ?? '';
    expect(winningDropComment.toLowerCase()).not.toContain('gives away the position');
    expect(winningDropComment).toMatch(/winning|advantage|margin|finish/i);

    // Concrete PV variation included on d3 mistake/blunder
    const d3Comment = report.tree.nodes[line[9].id].comment ?? '';
    expect(d3Comment).toContain('Better was d4 (d4 exd4 cxd4).');

    // Consecutive inaccuracies (plies 11, 13, 15) must vary their phrasing and never repeat verbatim
    const c11 = report.tree.nodes[line[11].id].comment ?? '';
    const c13 = report.tree.nodes[line[13].id].comment ?? '';
    const c15 = report.tree.nodes[line[15].id].comment ?? '';
    expect(c11.length).toBeGreaterThan(10);
    expect(c13.length).toBeGreaterThan(10);
    expect(c15.length).toBeGreaterThan(10);
    expect(c11).not.toBe(c13);
    expect(c13).not.toBe(c15);
  });

  it('differentiates candidate moves in Position Story after 1. e4 e5 2. f3 without repetitive boilerplate or raw (X/100) numbers in prose', () => {
    let tree = createEmptyGameTree();
    tree = addMoveToTree(tree, 'e2', 'e4')!;
    tree = addMoveToTree(tree, 'e7', 'e5')!;
    tree = addMoveToTree(tree, 'f2', 'f3')!;
    const fenAfterF3 = tree.nodes[tree.currentNodeId].fen;

    const story = buildShamataMoveStory(
      {
        live: true,
        depth: 15,
        sharpness: 11,
        sharpness_label: 'Calm',
        obj_wdl: [301, 556, 143],
        human_wdl: [331, 496, 173],
        engine_move: 'g8f6',
        human_move: 'g8f6',
        candidates: [
          {
            move: 'b8c6',
            obj_cp: 94,
            practical_cp: 90,
            risk: 4,
            depth_jump: 47,
            opp_gap: 20,
            computer_move: false,
            reason: 'Solid positional',
          },
          {
            move: 'f8c5',
            obj_cp: 92,
            practical_cp: 88,
            risk: 9,
            depth_jump: 12,
            opp_gap: 25,
            computer_move: false,
            reason: 'Solid positional',
          },
          {
            move: 'g8f6',
            obj_cp: 95,
            practical_cp: 95,
            risk: 12,
            depth_jump: 45,
            opp_gap: 30,
            computer_move: false,
            reason: 'Solid positional',
          },
        ],
      },
      fenAfterF3,
      'en'
    );

    expect(story.headline).not.toContain('/100');
    const [s1, s2, s3] = story.candidateStories.map((c) => c.summary);
    // Zero raw (4/100) or (+0.47) telemetry dumps in prose
    expect(s1).not.toContain('/100');
    expect(s2).not.toContain('/100');
    expect(s3).not.toContain('/100');
    // Concrete board motifs differentiate Nc6 (e5/d4), Bc5 (a7-g1 diagonal), and Nf6 (e4 pressure)
    expect(s1).toContain('d4');
    expect(s2).toContain('a7–g1');
    expect(s3).toContain('e4');
    expect(new Set([s1, s2, s3]).size).toBe(3);
  });
});
