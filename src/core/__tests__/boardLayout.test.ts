import { describe, expect, it } from 'vitest';
import {
  MIN_BOARD_SIZE,
  SIDE_RAIL_ENTER_DIFF_PX,
  SIDE_RAIL_EXIT_DIFF_PX,
  SIDE_RAIL_GAP,
  SIDE_RAIL_WIDTH_MAX,
  SIDE_RAIL_WIDTH_MIN,
  computeBoardLayout,
} from '../boardLayout';

describe('computeBoardLayout & Side-Rail hysteresis', () => {
  it('exports the documented geometry and hysteresis constants', () => {
    expect(MIN_BOARD_SIZE).toBe(248);
    expect(SIDE_RAIL_ENTER_DIFF_PX).toBe(200);
    expect(SIDE_RAIL_EXIT_DIFF_PX).toBe(172);
    expect(SIDE_RAIL_ENTER_DIFF_PX - SIDE_RAIL_EXIT_DIFF_PX).toBe(28);
    expect(SIDE_RAIL_WIDTH_MIN).toBe(188);
    expect(SIDE_RAIL_WIDTH_MAX).toBe(232);
    expect(SIDE_RAIL_GAP).toBe(12);
  });

  it('keeps 1280x720 Focus Mode vertically stacked when availW - availH = 194 (< 200)', () => {
    const result = computeBoardLayout({
      containerWidth: 834,
      containerHeight: 706,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'auto',
      prevSideRailActive: false,
    });

    expect(result.availW).toBe(770);
    expect(result.availH).toBe(576);
    expect(result.availW - result.availH).toBe(194);
    expect(result.effectiveBarLayout).toBe('stacked');
    expect(result.nextSideRailActive).toBe(false);
    expect(result.sideRailWidth).toBe(0);
    expect(result.boardSize).toBe(576);
  });

  it('honors explicit side_rail mode in 1280x720 Studio/Arena Mode when compact side-rail fits', () => {
    const result = computeBoardLayout({
      containerWidth: 507,
      containerHeight: 640,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'side_rail',
      prevSideRailActive: false,
    });

    expect(result.availW).toBe(443);
    expect(result.effectiveBarLayout).toBe('side_rail');
    expect(result.nextSideRailActive).toBe(true);
    expect(result.sideRailWidth).toBe(168);
    expect(result.boardSize).toBe(256);
  });

  it('falls back to stacked when pane is too narrow for even compact side_rail', () => {
    const result = computeBoardLayout({
      containerWidth: 460,
      containerHeight: 640,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'side_rail',
      prevSideRailActive: false,
    });

    expect(result.availW).toBe(396);
    expect(result.effectiveBarLayout).toBe('stacked');
    expect(result.nextSideRailActive).toBe(false);
  });

  it('keeps 1400x900 Focus Mode stacked when diff is below 200', () => {
    const result = computeBoardLayout({
      containerWidth: 913,
      containerHeight: 886,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'auto',
      prevSideRailActive: false,
    });

    expect(result.availW).toBe(849);
    expect(result.availH).toBe(756);
    expect(result.availW - result.availH).toBe(93);
    expect(result.effectiveBarLayout).toBe('stacked');
    expect(result.nextSideRailActive).toBe(false);
    expect(result.boardSize).toBe(752);
  });

  it('enters side_rail in 1920x1080 Focus Mode without shrinking the board', () => {
    const stackedBaseline = computeBoardLayout({
      containerWidth: 1256,
      containerHeight: 1066,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'stacked',
      prevSideRailActive: false,
    });

    const result = computeBoardLayout({
      containerWidth: 1256,
      containerHeight: 1066,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'auto',
      prevSideRailActive: false,
    });

    expect(stackedBaseline.boardSize).toBe(936);
    expect(result.availW).toBe(1192);
    expect(result.availW - stackedBaseline.availH).toBe(256);
    expect(result.effectiveBarLayout).toBe('side_rail');
    expect(result.nextSideRailActive).toBe(true);
    expect(result.sideRailWidth).toBe(232);
    expect(result.boardSize).toBe(944);
    expect(result.boardSize).toBeGreaterThanOrEqual(stackedBaseline.boardSize);
  });

  it('enforces the 28px ResizeObserver hysteresis dead zone (200 enter / 185 hold / 172 exit)', () => {
    // Baseline height: containerHeight = 730 => availH = 730 - 130 = 600
    // availW = containerWidth - 28 - 36 = containerWidth - 64
    // For diff = 200: availW = 800 => containerWidth = 864
    const atEnter = computeBoardLayout({
      containerWidth: 864,
      containerHeight: 730,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'auto',
      prevSideRailActive: false,
    });
    expect(atEnter.availW - 600).toBe(200);
    expect(atEnter.effectiveBarLayout).toBe('side_rail');
    expect(atEnter.nextSideRailActive).toBe(true);

    // Just below enter threshold (diff = 199) when previously stacked => stays stacked
    const belowEnterFromStacked = computeBoardLayout({
      containerWidth: 863,
      containerHeight: 730,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'auto',
      prevSideRailActive: false,
    });
    expect(belowEnterFromStacked.effectiveBarLayout).toBe('stacked');
    expect(belowEnterFromStacked.nextSideRailActive).toBe(false);

    // Inside dead zone (diff = 185) when previously side_rail => holds side_rail
    const holdInDeadZone = computeBoardLayout({
      containerWidth: 849,
      containerHeight: 730,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'auto',
      prevSideRailActive: true,
    });
    expect(holdInDeadZone.availW - 600).toBe(185);
    expect(holdInDeadZone.effectiveBarLayout).toBe('side_rail');
    expect(holdInDeadZone.nextSideRailActive).toBe(true);

    // At exit boundary (diff = 173 > 172) => still holds side_rail
    const justAboveExit = computeBoardLayout({
      containerWidth: 837,
      containerHeight: 730,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'auto',
      prevSideRailActive: true,
    });
    expect(justAboveExit.availW - 600).toBe(173);
    expect(justAboveExit.effectiveBarLayout).toBe('side_rail');
    expect(justAboveExit.nextSideRailActive).toBe(true);

    // At exit threshold (diff = 172 <= 172) => exits to stacked
    const atExit = computeBoardLayout({
      containerWidth: 836,
      containerHeight: 730,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'auto',
      prevSideRailActive: true,
    });
    expect(atExit.availW - atExit.availH).toBe(172);
    expect(atExit.effectiveBarLayout).toBe('stacked');
    expect(atExit.nextSideRailActive).toBe(false);
    expect(atExit.sideRailWidth).toBe(0);
  });

  it('always forces stacked layout when broadcastPresentationActive is true across all modes even at 1920x1080', () => {
    const modes = ['auto', 'stacked', 'side_rail', 'hidden'] as const;
    for (const boardBarMode of modes) {
      const result = computeBoardLayout({
        containerWidth: 1256,
        containerHeight: 1066,
        showEvalBar: true,
        coordsPlacement: 'inside',
        broadcastPresentationActive: true,
        boardBarMode,
        prevSideRailActive: true,
      });

      expect(result.effectiveBarLayout).toBe('stacked');
      expect(result.nextSideRailActive).toBe(false);
      expect(result.sideRailWidth).toBe(0);
    }
  });

  it('returns hidden layout and increases boardSize when container height was constraining', () => {
    const stacked = computeBoardLayout({
      containerWidth: 800,
      containerHeight: 640,
      showEvalBar: true,
      coordsPlacement: 'outside',
      broadcastPresentationActive: false,
      boardBarMode: 'stacked',
      prevSideRailActive: false,
    });

    const hidden = computeBoardLayout({
      containerWidth: 800,
      containerHeight: 640,
      showEvalBar: true,
      coordsPlacement: 'outside',
      broadcastPresentationActive: false,
      boardBarMode: 'hidden',
      prevSideRailActive: true,
    });

    expect(hidden.effectiveBarLayout).toBe('hidden');
    expect(hidden.nextSideRailActive).toBe(false);
    expect(hidden.sideRailWidth).toBe(0);
    expect(hidden.isNarrowFooter).toBe(false);
    expect(hidden.availH).toBe(640 - 16 - 12);
    expect(hidden.boardSize).toBeGreaterThan(stacked.boardSize);
  });

  it('reduces vertical reserve when player strips or transport bar are toggled off independently', () => {
    const bothOn = computeBoardLayout({
      containerWidth: 800,
      containerHeight: 640,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'stacked',
      prevSideRailActive: false,
      showPlayerStrips: true,
      showTransportBar: true,
    });

    const onlyTransport = computeBoardLayout({
      containerWidth: 800,
      containerHeight: 640,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'stacked',
      prevSideRailActive: false,
      showPlayerStrips: false,
      showTransportBar: true,
    });

    const onlyStrips = computeBoardLayout({
      containerWidth: 800,
      containerHeight: 640,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'stacked',
      prevSideRailActive: false,
      showPlayerStrips: true,
      showTransportBar: false,
    });

    const bothOff = computeBoardLayout({
      containerWidth: 800,
      containerHeight: 640,
      showEvalBar: true,
      coordsPlacement: 'inside',
      broadcastPresentationActive: false,
      boardBarMode: 'stacked',
      prevSideRailActive: false,
      showPlayerStrips: false,
      showTransportBar: false,
    });

    expect(onlyStrips.availH).toBe(640 - 84);
    expect(onlyTransport.availH).toBe(640 - 56);
    expect(onlyStrips.boardSize).toBeGreaterThan(bothOn.boardSize);
    expect(onlyTransport.boardSize).toBeGreaterThan(onlyStrips.boardSize);
    expect(bothOff.effectiveBarLayout).toBe('hidden');
    expect(bothOff.availH).toBe(640 - 16);
  });
});
