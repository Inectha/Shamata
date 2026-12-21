import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ChessBoardPanel } from '../../components/ChessBoardPanel';
import type { BoardArrow } from '../../types/chess';
import { INITIAL_FEN } from '../chessRules';
import { buildRefutationOverlayArrows, deriveRefutationSanMoves } from '../refutationArrows';

function extractSvgBlock(html: string, testId: string): string | null {
  const marker = `data-testid="${testId}"`;
  const idx = html.indexOf(marker);
  if (idx === -1) return null;
  const openStart = html.lastIndexOf('<svg', idx);
  const closeIdx = html.indexOf('</svg>', idx);
  if (openStart === -1 || closeIdx === -1) return null;
  return html.slice(openStart, closeIdx + '</svg>'.length);
}

function makeBaseBoardProps() {
  return {
    lang: 'en' as const,
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
    flipped: false,
    pieceSet: 'atelier' as const,
    boardTheme: 'walnut' as const,
    uiTheme: 'dark' as const,
    showEngineArrows: true,
    showXRay: false,
    blindCalcMode: false,
    telemetry: null,
    lastMove: { from: 'g1', to: 'f3' },
    engineArrows: [
      { from: 'b8', to: 'c6', color: '#4E9A6F', opacity: 0.85, width: 14 },
      { from: 'g8', to: 'f6', color: '#5E8AC7', opacity: 0.72, width: 12 },
    ] as BoardArrow[],
    threatArrow: null,
    isThreatMode: false,
    isAnalyzing: false,
    isAutoPlaying: false,
    evalCp: 24,
    evalMate: null,
    whiteName: 'Carlsen, M.',
    blackName: 'Gukesh, D.',
    whiteElo: '2831',
    blackElo: '2783',
    opening: { eco: 'C40', name: "King's Knight Opening" },
    userArrows: [{ from: 'f8', to: 'c5', color: '#D4A253', opacity: 0.82, width: 15 }] as BoardArrow[],
    userHighlights: ['d4'],
    playSession: null,
    liveClocks: { white: '01:14:20', black: '00:42:05', activeTurn: 'b' as const },
    onPlayMove: vi.fn(),
    onUpdateUserShapes: vi.fn(),
    onStepStart: vi.fn(),
    onStepBack: vi.fn(),
    onStepForward: vi.fn(),
    onStepEnd: vi.fn(),
    onToggleAutoPlay: vi.fn(),
    onToggleXRay: vi.fn(),
    onToggleBlindCalc: vi.fn(),
    onFlipBoard: vi.fn(),
    onToggleThreat: vi.fn(),
    onToggleAnalysis: vi.fn(),
    onChangePieceSet: vi.fn(),
    onChangeBoardTheme: vi.fn(),
    onChangeUiTheme: vi.fn(),
    onToggleEngineArrows: vi.fn(),
  };
}

describe('refutationArrows (M4)', () => {
  it('buildRefutationOverlayArrows caps at max 4 ply, produces dashed numbered arrows, and computes SAN moves', () => {
    const line6Ply = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'];
    const defaultBuilt = buildRefutationOverlayArrows(INITIAL_FEN, line6Ply);

    expect(defaultBuilt.sanMoves).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(defaultBuilt.arrows).toHaveLength(4);
    expect(defaultBuilt.arrows.map((a) => a.label)).toEqual(['1', '2', '3', '4']);
    expect(defaultBuilt.arrows.map((a) => a.displayLabel)).toEqual(['1.', '1…', '2.', '2…']);
    expect(defaultBuilt.arrows.map((a) => a.isOpponentReply)).toEqual([false, true, false, true]);
    expect(defaultBuilt.arrows.every((a) => a.dashed === true)).toBe(true);
    expect(defaultBuilt.arrows.map((a) => `${a.from}${a.to}`)).toEqual([
      'e2e4',
      'e7e5',
      'g1f3',
      'b8c6',
    ]);

    // Caps >4 down to 4 and clamps <1 up to 1
    const cappedHigh = buildRefutationOverlayArrows(INITIAL_FEN, line6Ply, {
      maxMoves: 9,
      color: '#E06C75',
    });
    expect(cappedHigh.arrows).toHaveLength(4);
    expect(cappedHigh.arrows.every((a) => a.color === '#E06C75' && a.dashed === true)).toBe(true);

    const capped3 = buildRefutationOverlayArrows(INITIAL_FEN, line6Ply, { maxMoves: 3 });
    expect(capped3.arrows).toHaveLength(3);
    expect(capped3.sanMoves).toEqual(['e4', 'e5', 'Nf3']);

    const clampedMin = buildRefutationOverlayArrows(INITIAL_FEN, line6Ply, { maxMoves: 0 });
    expect(clampedMin.arrows).toHaveLength(1);
    expect(clampedMin.arrows[0].label).toBe('1');
    expect(clampedMin.arrows[0].dashed).toBe(true);
  });

  it('buildRefutationOverlayArrows and deriveRefutationSanMoves handle empty, invalid FEN, and illegal UCI cleanly', () => {
    expect(buildRefutationOverlayArrows(INITIAL_FEN, [])).toEqual({ sanMoves: [], arrows: [] });
    expect(buildRefutationOverlayArrows('invalid-fen', ['e2e4'])).toEqual({
      sanMoves: [],
      arrows: [],
    });
    expect(buildRefutationOverlayArrows(INITIAL_FEN, ['z9z9', 'e2e4'])).toEqual({
      sanMoves: [],
      arrows: [],
    });

    // Stops cleanly at first illegal move in the line without throwing
    const partial = buildRefutationOverlayArrows(INITIAL_FEN, ['e2e4', 'e7e5', 'e1e8', 'b8c6']);
    expect(partial.sanMoves).toEqual(['e4', 'e5']);
    expect(partial.arrows).toHaveLength(2);
    expect(partial.arrows.map((a) => a.label)).toEqual(['1', '2']);

    expect(deriveRefutationSanMoves(INITIAL_FEN, partial.arrows)).toEqual(['e4', 'e5']);
    expect(deriveRefutationSanMoves('', partial.arrows)).toEqual([]);
    expect(deriveRefutationSanMoves(INITIAL_FEN, [])).toEqual([]);
  });

  it('renders refutation arrows in an exclusive SVG layer, dims engineArrows <= 0.15, leaves userArrows untouched, and displays SAN preview', () => {
    const baseProps = makeBaseBoardProps();
    const built = buildRefutationOverlayArrows(baseProps.fen, ['d7d5', 'e4d5', 'd8d5', 'b1c3']);
    const onClearRefutationArrows = vi.fn();

    const htmlWithRefutation = renderToStaticMarkup(
      React.createElement(ChessBoardPanel, {
        ...baseProps,
        refutationArrows: built.arrows,
        refutationSanMoves: built.sanMoves,
        onClearRefutationArrows,
      })
    );

    const standardLayer = extractSvgBlock(htmlWithRefutation, 'board-arrows-layer');
    const refutationLayer = extractSvgBlock(htmlWithRefutation, 'refutation-arrows-layer');

    expect(standardLayer).not.toBeNull();
    expect(refutationLayer).not.toBeNull();

    // Refutation SVG layer splits shafts below badges (reverse order so ply 1 stays on top) and uses move-pair pill labels
    expect(refutationLayer).toContain('stroke-dasharray="18 12"');
    const shaftsIdx = refutationLayer!.indexOf('data-layer="shafts"');
    const badgesIdx = refutationLayer!.indexOf('data-layer="badges"');
    expect(shaftsIdx).toBeGreaterThan(-1);
    expect(badgesIdx).toBeGreaterThan(shaftsIdx);
    expect(refutationLayer).toContain('<rect ');
    expect(refutationLayer).toContain('>1.</text>');
    expect(refutationLayer).toContain('>1…</text>');
    expect(refutationLayer).toContain('>2.</text>');
    expect(refutationLayer).toContain('>2…</text>');
    // Ply 1. badge is rendered after ply 2… badge so it stays visually on top in SVG paint order
    expect(refutationLayer!.indexOf('>1.</text>')).toBeGreaterThan(
      refutationLayer!.indexOf('>2…</text>')
    );

    // Standard SVG layer does NOT contain refutation badges, and userArrows remain untouched at 0.82
    expect(standardLayer).not.toContain('>1.</text>');
    expect(standardLayer).toContain('data-arrow-kind="user"');
    expect(standardLayer).toContain('opacity="0.82"');

    // Every engine arrow is dimmed to opacity <= 0.15 when refutation arrows are active
    const engineGroupMatches = Array.from(
      standardLayer!.matchAll(/<g[^>]*opacity="([^"]+)"[^>]*data-arrow-kind="engine"/g)
    );
    expect(engineGroupMatches).toHaveLength(2);
    for (const match of engineGroupMatches) {
      expect(Number(match[1])).toBeLessThanOrEqual(0.15);
    }

    // Clear pill shows refutation SAN preview with matching move-pair numbering and never mutates userArrows
    expect(htmlWithRefutation).toContain('data-testid="clear-refutation-arrows"');
    expect(htmlWithRefutation).toContain('data-testid="refutation-san-preview"');
    expect(htmlWithRefutation).toContain('1. d5 1… exd5 2. Qxd5 2… Nc3');
    expect(baseProps.onUpdateUserShapes).not.toHaveBeenCalled();

    // Without refutationArrows, refutation layer disappears and engineArrows return to full opacity
    const htmlWithoutRefutation = renderToStaticMarkup(
      React.createElement(ChessBoardPanel, {
        ...baseProps,
        refutationArrows: [],
        onClearRefutationArrows,
      })
    );
    expect(extractSvgBlock(htmlWithoutRefutation, 'refutation-arrows-layer')).toBeNull();
    expect(htmlWithoutRefutation).not.toContain('data-testid="clear-refutation-arrows"');
    const restoredStandardLayer = extractSvgBlock(htmlWithoutRefutation, 'board-arrows-layer')!;
    expect(restoredStandardLayer).toContain('opacity="0.85"');
    expect(restoredStandardLayer).toContain('opacity="0.72"');
    expect(restoredStandardLayer).toContain('opacity="0.82"');
  });

  it('supports Broadcast Presentation Mode with prominent clocks/Elos, EvalBar visible, and hidden auxiliary controls', () => {
    const baseProps = makeBaseBoardProps();

    const broadcastHtml = renderToStaticMarkup(
      React.createElement(ChessBoardPanel, {
        ...baseProps,
        broadcastPresentationActive: true,
      })
    );

    expect(broadcastHtml).toContain('data-broadcast-presentation="true"');
    expect(broadcastHtml).toContain('data-testid="broadcast-player-strip-w"');
    expect(broadcastHtml).toContain('data-testid="broadcast-player-strip-b"');
    expect(broadcastHtml).toContain('data-testid="broadcast-elo-w"');
    expect(broadcastHtml).toContain('data-testid="broadcast-elo-b"');
    expect(broadcastHtml).toContain('Carlsen, M.');
    expect(broadcastHtml).toContain('Gukesh, D.');
    expect(broadcastHtml).toContain('2831');
    expect(broadcastHtml).toContain('2783');

    // High-contrast tabular-nums clocks and vertical EvalBar stay visible
    expect(broadcastHtml).toContain('data-testid="live-clock-w"');
    expect(broadcastHtml).toContain('data-testid="live-clock-b"');
    expect(broadcastHtml).toContain('tabular-nums');
    expect(broadcastHtml).toContain('01:14:20');
    expect(broadcastHtml).toContain('00:42:05');
    expect(broadcastHtml).toContain('data-eval-bar="true"');

    // Noisy auxiliary transport & study controls are hidden
    expect(broadcastHtml).not.toContain('Go to start (Home)');
    expect(broadcastHtml).not.toContain('Start / pause engine analysis (Space)');
    expect(broadcastHtml).not.toContain('Threat analysis / Null-move (T)');
    expect(broadcastHtml).not.toContain('Position X-Ray: square control &amp; hanging pieces (X)');
    expect(broadcastHtml).not.toContain('Flip board (F)');
    expect(broadcastHtml).not.toContain('Choose piece set &amp; board theme');

    // Backward-compatible default (false) preserves auxiliary controls
    const defaultHtml = renderToStaticMarkup(React.createElement(ChessBoardPanel, baseProps));
    expect(defaultHtml).not.toContain('data-testid="broadcast-player-strip-w"');
    expect(defaultHtml).toContain('Go to start (Home)');
    expect(defaultHtml).toContain('Flip board (F)');
  });
});
