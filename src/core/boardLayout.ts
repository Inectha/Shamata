import type {
  BoardBarModeId,
  CoordsPlacementId,
  EffectiveBoardBarLayout,
} from '../types/chess';

export const MIN_BOARD_SIZE = 248;
export const SIDE_RAIL_ENTER_DIFF_PX = 200;
export const SIDE_RAIL_EXIT_DIFF_PX = 172;
export const SIDE_RAIL_WIDTH_MIN = 188;
export const SIDE_RAIL_COMPACT_WIDTH_MIN = 168;
export const SIDE_RAIL_WIDTH_MAX = 232;
export const SIDE_RAIL_GAP = 12;

export interface ComputeBoardLayoutInput {
  containerWidth: number;
  containerHeight: number;
  showEvalBar: boolean;
  coordsPlacement: CoordsPlacementId;
  broadcastPresentationActive: boolean;
  boardBarMode: BoardBarModeId;
  prevSideRailActive: boolean;
  showPlayerStrips?: boolean;
  showTransportBar?: boolean;
  extraBottomBarHeight?: number;
}

export interface ComputeBoardLayoutResult {
  boardSize: number;
  effectiveBarLayout: EffectiveBoardBarLayout;
  nextSideRailActive: boolean;
  sideRailWidth: number;
  availW: number;
  availH: number;
  isNarrowFooter: boolean;
}

function snapToBoardGrid(size: number): number {
  return Math.max(MIN_BOARD_SIZE, Math.floor(size / 8) * 8);
}

export function computeBoardLayout(
  input: ComputeBoardLayoutInput
): ComputeBoardLayoutResult {
  const {
    containerWidth,
    containerHeight,
    showEvalBar,
    coordsPlacement,
    broadcastPresentationActive,
    boardBarMode,
    prevSideRailActive,
    showPlayerStrips = true,
    showTransportBar = true,
    extraBottomBarHeight = 0,
  } = input;

  // 1. Common Horizontal & Vertical Stack Budget
  const evalBarW = showEvalBar ? 36 : 0;
  const extraW = evalBarW + (coordsPlacement === 'outside' ? 14 : 0);
  const extraCoordsH = (coordsPlacement === 'outside' ? 12 : 0) + Math.max(0, extraBottomBarHeight);
  const availW = Math.max(MIN_BOARD_SIZE, containerWidth - 28 - extraW);

  const effectiveShowStrips = broadcastPresentationActive || showPlayerStrips;
  const effectiveShowTransport = !broadcastPresentationActive && showTransportBar;
  const bothElementsHidden =
    !broadcastPresentationActive && !effectiveShowStrips && !effectiveShowTransport;

  const verticalReserve = broadcastPresentationActive
    ? 116
    : effectiveShowStrips && effectiveShowTransport
      ? 130
      : effectiveShowStrips
        ? 84
        : effectiveShowTransport
          ? 56
          : 16;
  const narrowVerticalReserve = broadcastPresentationActive
    ? 124
    : effectiveShowStrips && effectiveShowTransport
      ? 160
      : effectiveShowStrips
        ? 84
        : effectiveShowTransport
          ? 86
          : 16;
  const singleRowAvailH = Math.max(
    MIN_BOARD_SIZE,
    containerHeight - verticalReserve - extraCoordsH
  );
  const tentativeStackedSize = snapToBoardGrid(Math.min(availW, singleRowAvailH));
  const isNarrowFooter =
    effectiveShowTransport && tentativeStackedSize + evalBarW < 500;
  const availH = isNarrowFooter
    ? Math.max(MIN_BOARD_SIZE, containerHeight - narrowVerticalReserve - extraCoordsH)
    : singleRowAvailH;
  const stackedBoardSize = snapToBoardGrid(Math.min(availW, availH));

  // 2. Broadcast Presentation Override
  if (broadcastPresentationActive) {
    return {
      boardSize: stackedBoardSize,
      effectiveBarLayout: 'stacked',
      nextSideRailActive: false,
      sideRailWidth: 0,
      availW,
      availH,
      isNarrowFooter,
    };
  }

  // 3. Hidden Mode (explicit 'hidden' or both player strips & transport bar toggled off)
  if (boardBarMode === 'hidden' || bothElementsHidden) {
    const hiddenAvailH = Math.max(
      MIN_BOARD_SIZE,
      containerHeight - 16 - extraCoordsH
    );
    const boardSize = snapToBoardGrid(Math.min(availW, hiddenAvailH));
    return {
      boardSize,
      effectiveBarLayout: 'hidden',
      nextSideRailActive: false,
      sideRailWidth: 0,
      availW,
      availH: hiddenAvailH,
      isNarrowFooter: false,
    };
  }

  // 4. Forced Stacked Mode
  if (boardBarMode === 'stacked') {
    return {
      boardSize: stackedBoardSize,
      effectiveBarLayout: 'stacked',
      nextSideRailActive: false,
      sideRailWidth: 0,
      availW,
      availH,
      isNarrowFooter,
    };
  }

  // 5. Side-Rail Eligible Modes ('auto' | 'side_rail')
  const isExplicitSideRail = boardBarMode === 'side_rail';
  const minRailWidth = isExplicitSideRail
    ? SIDE_RAIL_COMPACT_WIDTH_MIN
    : SIDE_RAIL_WIDTH_MIN;
  const canFitSideRail = availW >= MIN_BOARD_SIZE + minRailWidth + SIDE_RAIL_GAP;

  const diff = availW - availH;
  const nextSideRailActive = isExplicitSideRail
    ? canFitSideRail
    : prevSideRailActive
      ? diff > SIDE_RAIL_EXIT_DIFF_PX
      : diff >= SIDE_RAIL_ENTER_DIFF_PX;

  if (nextSideRailActive && canFitSideRail) {
    const sideRailAvailH = Math.max(
      MIN_BOARD_SIZE,
      containerHeight - 16 - extraCoordsH
    );
    const sideRailWidth = Math.min(
      SIDE_RAIL_WIDTH_MAX,
      Math.max(
        minRailWidth,
        Math.floor(availW - stackedBoardSize - SIDE_RAIL_GAP)
      )
    );
    const sideRailAvailW = Math.max(
      MIN_BOARD_SIZE,
      availW - sideRailWidth - SIDE_RAIL_GAP
    );
    const sideRailBoardSize = snapToBoardGrid(
      Math.min(sideRailAvailW, sideRailAvailH)
    );

    if (
      !isExplicitSideRail &&
      !prevSideRailActive &&
      sideRailBoardSize < stackedBoardSize
    ) {
      return {
        boardSize: stackedBoardSize,
        effectiveBarLayout: 'stacked',
        nextSideRailActive: false,
        sideRailWidth: 0,
        availW,
        availH,
        isNarrowFooter,
      };
    }

    return {
      boardSize: sideRailBoardSize,
      effectiveBarLayout: 'side_rail',
      nextSideRailActive: true,
      sideRailWidth,
      availW,
      availH: sideRailAvailH,
      isNarrowFooter: false,
    };
  }

  return {
    boardSize: stackedBoardSize,
    effectiveBarLayout: 'stacked',
    nextSideRailActive: false,
    sideRailWidth: 0,
    availW,
    availH,
    isNarrowFooter,
  };
}
