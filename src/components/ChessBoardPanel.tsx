import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Lock,
  Palette,
  Pause,
  Play,
  PlayCircle,
  Radar,
  RotateCw,
  StopCircle,
  Swords,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { computeBoardLayout } from '../core/boardLayout';
import type { EBoardSquareDiff } from '../core/eboard/types';
import { computeSpoilerLockState } from '../core/studioModeGuards';
import {
  getBoardPieces,
  getCheckedKingSquare,
  getMaterialSummary,
  getStandardLegalTargets,
  getTurnFromFen,
} from '../core/chessRules';
import { evalToWhiteBarPercent, formatEval } from '../core/gmMetrics';
import { t } from '../core/i18n';
import type { StrategicTelemetry } from '../core/positionTelemetry';
import { getClassificationMeta } from '../core/moveClassification';
import {
  deriveRefutationSanMoves,
  formatRefutationPlyLabel,
  formatRefutationSanPreview,
} from '../core/refutationArrows';
import type {
  BoardArrow,
  BoardBarModeId,
  BoardFrameStyleId,
  BoardTextureId,
  BoardThemeId,
  CoordsPlacementId,
  EffectiveBoardBarLayout,
  LanguageId,
  LegalMoveStyleId,
  MoveNode,
  OpeningInfo,
  PieceColor,
  PieceRole,
  PieceSetId,
  PieceShadowId,
  PlaySession,
  UiThemeId,
} from '../types/chess';
import {
  BOARD_THEMES,
  ChessPieceSvg,
  getBoardFrameStyle,
  getCustomBoardImage,
  getSquareSurfaceStyle,
  PIECE_SETS,
  subscribeCustomBoardImage,
} from './ChessPieces';

interface ChessBoardPanelProps {
  lang: LanguageId;
  fen: string;
  flipped: boolean;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  boardTexture?: BoardTextureId;
  boardTextureIntensity?: number;
  boardFrameStyle?: BoardFrameStyleId;
  coordsPlacement?: CoordsPlacementId;
  pieceScale?: number;
  pieceShadow?: PieceShadowId;
  legalMoveStyle?: LegalMoveStyleId;
  selectedColor?: string;
  checkColor?: string;
  uiTheme: UiThemeId;
  showEngineArrows: boolean;
  currentMoveClassification?: MoveNode['classification'];
  showMoveBadge?: boolean;
  onToggleMoveBadge?: () => void;
  showXRay: boolean;
  blindCalcMode: boolean;
  telemetry: StrategicTelemetry | null;
  lastMove?: { from?: string; to?: string };
  engineArrows: BoardArrow[];
  threatArrow: BoardArrow | null;
  hintArrow?: BoardArrow | null;
  isThreatMode: boolean;
  isAnalyzing: boolean;
  isAutoPlaying: boolean;
  showEvalBar?: boolean;
  evalCp: number | null;
  evalMate: number | null;
  wdl?: [number, number, number];
  whiteName: string;
  blackName: string;
  whiteElo?: string;
  blackElo?: string;
  opening: OpeningInfo | null;
  userArrows: BoardArrow[];
  userHighlights: string[];
  userHighlightColors?: Record<string, string>;
  playSession: PlaySession | null;
  liveClocks?: { white?: string; black?: string; activeTurn?: PieceColor; flagFallen?: PieceColor | null } | null;
  refutationArrows?: BoardArrow[];
  refutationSanMoves?: string[];
  onClearRefutationArrows?: () => void;
  broadcastPresentationActive?: boolean;
  boardBarMode?: BoardBarModeId;
  onChangeBoardBarMode?: (mode: BoardBarModeId) => void;
  showBoardPlayerStrips?: boolean;
  onToggleBoardPlayerStrips?: () => void;
  showBoardTransportBar?: boolean;
  onToggleBoardTransportBar?: () => void;
  focusActive?: boolean;
  onExitFocus?: () => void;
  evalSpoilerLocked?: boolean;
  evalSpoilerBadgeText?: string | null;
  extraBottomBar?: React.ReactNode;
  extraBottomBarHeight?: number;
  canInteractMove?: boolean;
  boardLockReason?: string | null;
  eboardOverlayDiffs?: EBoardSquareDiff[];
  eboardEngineMove?: { from: string; to: string } | null;
  eboardPrefersReducedMotion?: boolean;
  onEBoardCancelPendingPromotion?: () => void;
  onPlayMove: (from: string, to: string, promotion?: PieceRole) => void;
  onUpdateUserShapes: (arrows: BoardArrow[], highlights: string[]) => void;
  onStepStart: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onStepEnd: () => void;
  onToggleAutoPlay: () => void;
  onToggleXRay: () => void;
  onToggleBlindCalc: () => void;
  onFlipBoard: () => void;
  onToggleThreat: () => void;
  onToggleAnalysis: () => void;
  onChangePieceSet: (set: PieceSetId) => void;
  onChangeBoardTheme: (theme: BoardThemeId) => void;
  onChangeUiTheme: (theme: UiThemeId) => void;
  onToggleEngineArrows: () => void;
  onSparFromCurrentPosition?: () => void;
  onOpenThemeStudio?: () => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function squareToVisualCoords(square: string, flipped: boolean): { col: number; row: number } | null {
  if (!square || square.length !== 2) return null;
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return {
    col: flipped ? 7 - file : file,
    row: flipped ? rank : 7 - rank,
  };
}

function visualCoordsToSquare(col: number, row: number, flipped: boolean): string | null {
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  const file = flipped ? 7 - col : col;
  const rank = flipped ? row : 7 - row;
  return `${FILES[file]}${rank + 1}`;
}

function formatClockMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0 && clamped < 20000) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:${secs.toString().padStart(2, '0')}.${tenths}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

interface DragState {
  square: string;
  color: PieceColor;
  role: PieceRole;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  hoverSquare: string | null;
  wasAlreadySelected: boolean;
}

export const ChessBoardPanel: React.FC<ChessBoardPanelProps> = ({
  lang,
  fen,
  flipped,
  pieceSet,
  boardTheme,
  boardTexture = 'none',
  boardTextureIntensity = 65,
  boardFrameStyle = 'classic',
  coordsPlacement = 'inside',
  pieceScale = 88,
  pieceShadow = 'soft',
  legalMoveStyle = 'dots',
  selectedColor = '#C99A5B',
  checkColor = '#D2443C',
  uiTheme,
  showEngineArrows,
  currentMoveClassification,
  showMoveBadge = false,
  onToggleMoveBadge,
  showXRay,
  blindCalcMode,
  telemetry,
  lastMove,
  engineArrows,
  threatArrow,
  hintArrow = null,
  isThreatMode,
  isAnalyzing,
  isAutoPlaying,
  showEvalBar = true,
  evalCp,
  evalMate,
  wdl,
  whiteName,
  blackName,
  whiteElo,
  blackElo,
  opening,
  userArrows,
  userHighlights,
  userHighlightColors,
  playSession,
  liveClocks = null,
  refutationArrows = [],
  refutationSanMoves,
  onClearRefutationArrows,
  broadcastPresentationActive = false,
  boardBarMode = 'auto',
  onChangeBoardBarMode,
  showBoardPlayerStrips = true,
  onToggleBoardPlayerStrips,
  showBoardTransportBar = true,
  onToggleBoardTransportBar,
  focusActive = false,
  onExitFocus,
  evalSpoilerLocked = false,
  evalSpoilerBadgeText = null,
  extraBottomBar = null,
  extraBottomBarHeight = 0,
  canInteractMove = true,
  boardLockReason = null,
  eboardOverlayDiffs,
  eboardEngineMove = null,
  eboardPrefersReducedMotion = false,
  onEBoardCancelPendingPromotion,
  onPlayMove,
  onUpdateUserShapes,
  onStepStart,
  onStepBack,
  onStepForward,
  onStepEnd,
  onToggleAutoPlay,
  onToggleXRay,
  onToggleBlindCalc,
  onFlipBoard,
  onToggleThreat,
  onToggleAnalysis,
  onChangePieceSet,
  onChangeBoardTheme,
  onChangeUiTheme,
  onToggleEngineArrows,
  onSparFromCurrentPosition,
  onOpenThemeStudio,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const sideRailActiveRef = useRef(false);
  const settledMountRef = useRef(false);
  const lastMeasuredSizeRef = useRef<{ width: number; height: number } | null>(null);
  const appearanceBtnRef = useRef<HTMLButtonElement>(null);
  const appearanceMenuRef = useRef<HTMLDivElement>(null);
  const promoBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [eboardEngineFadeActive, setEboardEngineFadeActive] = useState(false);
  const [layout, setLayout] = useState<{
    boardSize: number;
    effectiveBarLayout: EffectiveBoardBarLayout;
    sideRailWidth: number;
    isNarrowFooter: boolean;
  }>({
    boardSize: 520,
    effectiveBarLayout: 'stacked',
    sideRailWidth: 0,
    isNarrowFooter: false,
  });
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragging, setDragging] = useState<DragState | null>(null);
  const draggingRef = useRef<DragState | null>(null);
  draggingRef.current = dragging;
  const [customBoardImg, setCustomBoardImg] = useState<string | null>(() => getCustomBoardImage());
  useEffect(() => {
    return subscribeCustomBoardImage(() => setCustomBoardImg(getCustomBoardImage()));
  }, []);
  const [rightDragFrom, setRightDragFrom] = useState<string | null>(null);
  const [rightDragCurrent, setRightDragCurrent] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);
  const [showAppearanceMenu, setShowAppearanceMenu] = useState(false);
  const [appearanceMenuPos, setAppearanceMenuPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  const theme = BOARD_THEMES[boardTheme] ?? BOARD_THEMES.walnut;
  const turn = getTurnFromFen(fen);
  const pieces = useMemo(() => getBoardPieces(fen), [fen]);
  const pieceBySquare = useMemo(() => new Map(pieces.map((p) => [p.square, p])), [pieces]);
  const checkedKingSquare = useMemo(() => getCheckedKingSquare(fen), [fen]);
  const material = useMemo(() => getMaterialSummary(fen), [fen]);

  const spoilerLock = useMemo(
    () =>
      computeSpoilerLockState({
        blindCalcMode,
        firstPlanEvalSpoilerLocked: evalSpoilerLocked,
      }),
    [blindCalcMode, evalSpoilerLocked]
  );
  const effectiveShowEvalBar = showEvalBar && !blindCalcMode;
  const effectiveShowEngineArrows = showEngineArrows && !spoilerLock.hideEngineArrows;

  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
    setDragging(null);
    setRightDragFrom(null);
    setRightDragCurrent(null);
  }, [fen]);

  useEffect(() => {
    if (!eboardEngineMove || eboardPrefersReducedMotion || broadcastPresentationActive) {
      setEboardEngineFadeActive(false);
      return;
    }
    setEboardEngineFadeActive(true);
    const timer = window.setTimeout(() => setEboardEngineFadeActive(false), 220);
    return () => window.clearTimeout(timer);
  }, [eboardEngineMove?.from, eboardEngineMove?.to, eboardPrefersReducedMotion, broadcastPresentationActive]);

  useEffect(() => {
    if (!pendingPromotion) return;
    promoBtnRefs.current[0]?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onEBoardCancelPendingPromotion?.();
        setPendingPromotion(null);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Tab') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const btns = promoBtnRefs.current.filter(Boolean) as HTMLButtonElement[];
        if (btns.length === 0) return;
        const activeIdx = btns.indexOf(document.activeElement as HTMLButtonElement);
        const dir = e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1;
        const nextIdx = activeIdx < 0 ? 0 : (activeIdx + dir + btns.length) % btns.length;
        btns[nextIdx]?.focus();
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const btns = promoBtnRefs.current.filter(Boolean) as HTMLButtonElement[];
        const activeIdx = btns.indexOf(document.activeElement as HTMLButtonElement);
        const order: PieceRole[] = ['queen', 'rook', 'knight', 'bishop'];
        const chosenRole = order[activeIdx >= 0 ? activeIdx : 0] ?? 'queen';
        onPlayMove(pendingPromotion.from, pendingPromotion.to, chosenRole);
        setPendingPromotion(null);
        return;
      }
      const key = e.key.toLowerCase();
      const roleMap: Record<string, PieceRole> = {
        q: 'queen',
        '1': 'queen',
        r: 'rook',
        '2': 'rook',
        n: 'knight',
        '3': 'knight',
        b: 'bishop',
        '4': 'bishop',
      };
      if (roleMap[key]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onPlayMove(pendingPromotion.from, pendingPromotion.to, roleMap[key]);
        setPendingPromotion(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingPromotion, onPlayMove, onEBoardCancelPendingPromotion]);

  const recomputeLayout = useCallback(
    (width: number, height: number, allowLatchSideRail = settledMountRef.current) => {
      if (width <= 0 || height <= 0) return;
      const next = computeBoardLayout({
        containerWidth: width,
        containerHeight: height,
        showEvalBar: effectiveShowEvalBar,
        coordsPlacement,
        broadcastPresentationActive,
        boardBarMode,
        prevSideRailActive: sideRailActiveRef.current,
        showPlayerStrips: showBoardPlayerStrips,
        showTransportBar: showBoardTransportBar,
        extraBottomBarHeight: extraBottomBar ? extraBottomBarHeight : 0,
      });
      sideRailActiveRef.current = allowLatchSideRail ? next.nextSideRailActive : false;
      setLayout((prev) =>
        prev.boardSize === next.boardSize &&
        prev.effectiveBarLayout === next.effectiveBarLayout &&
        prev.sideRailWidth === next.sideRailWidth &&
        prev.isNarrowFooter === next.isNarrowFooter
          ? prev
          : {
              boardSize: next.boardSize,
              effectiveBarLayout: next.effectiveBarLayout,
              sideRailWidth: next.sideRailWidth,
              isNarrowFooter: next.isNarrowFooter,
            }
      );
    },
    [
      effectiveShowEvalBar,
      coordsPlacement,
      broadcastPresentationActive,
      boardBarMode,
      showBoardPlayerStrips,
      showBoardTransportBar,
      extraBottomBar,
      extraBottomBarHeight,
    ]
  );

  const recomputeLayoutRef = useRef(recomputeLayout);
  recomputeLayoutRef.current = recomputeLayout;

  // Reset Side-Rail hysteresis on mode/focus/presentation transitions so transient pre-split frames never latch Side-Rail
  useLayoutEffect(() => {
    sideRailActiveRef.current = false;
  }, [focusActive, broadcastPresentationActive, boardBarMode]);

  useLayoutEffect(() => {
    settledMountRef.current = false;
  }, [focusActive, broadcastPresentationActive]);

  useEffect(() => {
    settledMountRef.current = false;
    const timerId = window.setTimeout(() => {
      settledMountRef.current = true;
      const el = containerRef.current;
      if (el) {
        const w = el.clientWidth - 24;
        const h = el.clientHeight - 16;
        if (w > 0 && h > 0) {
          lastMeasuredSizeRef.current = { width: w, height: h };
          recomputeLayoutRef.current(w, h, true);
          return;
        }
      }
      if (lastMeasuredSizeRef.current) {
        recomputeLayoutRef.current(
          lastMeasuredSizeRef.current.width,
          lastMeasuredSizeRef.current.height,
          true
        );
      }
    }, 150);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [focusActive, broadcastPresentationActive]);

  // Measure panel space with ResizeObserver hysteresis to keep board square & centered
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        lastMeasuredSizeRef.current = { width, height };
        recomputeLayout(width, height, settledMountRef.current);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [recomputeLayout]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!settledMountRef.current && el) {
      const contentWidth = el.clientWidth - 24;
      const contentHeight = el.clientHeight - 16;
      if (contentWidth > 0 && contentHeight > 0) {
        recomputeLayout(contentWidth, contentHeight, false);
        return;
      }
    }
    if (lastMeasuredSizeRef.current) {
      recomputeLayout(
        lastMeasuredSizeRef.current.width,
        lastMeasuredSizeRef.current.height,
        settledMountRef.current
      );
    } else if (el) {
      const contentWidth = el.clientWidth - 24;
      const contentHeight = el.clientHeight - 16;
      if (contentWidth > 0 && contentHeight > 0) {
        recomputeLayout(contentWidth, contentHeight, false);
      }
    }
  }, [recomputeLayout]);

  const updateAppearanceMenuPos = useCallback(() => {
    const btn = appearanceBtnRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const menuW = 288;
    const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.right - menuW));
    const spaceAbove = rect.top - 14;
    const spaceBelow = window.innerHeight - rect.bottom - 14;
    if (spaceAbove >= 260 || spaceAbove >= spaceBelow) {
      setAppearanceMenuPos({
        left,
        bottom: Math.max(8, window.innerHeight - rect.top + 6),
        maxHeight: Math.min(window.innerHeight - 16, Math.max(180, spaceAbove)),
      });
    } else {
      setAppearanceMenuPos({
        left,
        top: Math.max(8, rect.bottom + 6),
        maxHeight: Math.min(window.innerHeight - 16, Math.max(180, spaceBelow)),
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!showAppearanceMenu) {
      setAppearanceMenuPos(null);
      return;
    }
    updateAppearanceMenuPos();
  }, [showAppearanceMenu, updateAppearanceMenuPos, layout]);

  useEffect(() => {
    if (!showAppearanceMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setShowAppearanceMenu(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (appearanceMenuRef.current?.contains(target) ||
          appearanceBtnRef.current?.contains(target))
      ) {
        return;
      }
      setShowAppearanceMenu(false);
    };
    const onResize = () => updateAppearanceMenuPos();
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onResize);
    };
  }, [showAppearanceMenu, updateAppearanceMenuPos]);

  const legalTargets = useMemo(() => {
    const activeSq = dragging?.square ?? selectedSquare;
    if (!activeSq || !canInteractMove) return [];
    return getStandardLegalTargets(fen, activeSq);
  }, [fen, dragging?.square, selectedSquare, canInteractMove]);

  const legalTargetMap = useMemo(
    () => new Map(legalTargets.map((t) => [t.to, t])),
    [legalTargets]
  );

  const getSquareAtClientPoint = (clientX: number, clientY: number): string | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return null;
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return visualCoordsToSquare(col, row, flipped);
  };

  const attemptMove = (from: string, to: string) => {
    if (!canInteractMove || from === to) return false;
    const targets = getStandardLegalTargets(fen, from);
    const match = targets.find((t) => t.to === to);
    if (!match) return false;

    if (match.needsPromotion) {
      const movingPiece = pieceBySquare.get(from);
      setPendingPromotion({
        from,
        to,
        color: movingPiece?.color ?? turn,
      });
      return true;
    }

    onPlayMove(from, to);
    setSelectedSquare(null);
    return true;
  };

  const getSquareRef = useRef(getSquareAtClientPoint);
  getSquareRef.current = getSquareAtClientPoint;
  const attemptMoveRef = useRef(attemptMove);
  attemptMoveRef.current = attemptMove;

  // Smooth global pointer tracking for centered, glitch-free piece dragging
  const isDragging = dragging !== null;
  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e: PointerEvent) => {
      const active = draggingRef.current;
      if (!active) return;
      const dist = Math.hypot(e.clientX - active.startX, e.clientY - active.startY);
      const hoverSq = getSquareRef.current(e.clientX, e.clientY);
      setDragging((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          x: e.clientX,
          y: e.clientY,
          moved: prev.moved || dist >= 4,
          hoverSquare: hoverSq,
        };
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const active = draggingRef.current;
      if (active) {
        const targetSq = getSquareRef.current(e.clientX, e.clientY);
        if (active.moved && targetSq && targetSq !== active.square) {
          attemptMoveRef.current(active.square, targetSq);
        } else if (!active.moved && active.wasAlreadySelected) {
          setSelectedSquare(null);
        }
      }
      setDragging(null);
    };

    const handleBlur = () => {
      setDragging(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [isDragging]);

  // Smooth global pointer tracking for right-click arrows & square highlights
  useEffect(() => {
    if (!rightDragFrom) return;

    const handlePointerMove = (e: PointerEvent) => {
      const hoverSq = getSquareAtClientPoint(e.clientX, e.clientY);
      setRightDragCurrent(hoverSq);
    };

    const finishRightDrag = (e?: PointerEvent) => {
      if (e && e.type === 'pointerup' && e.button !== 2) return;
      const targetSq = e ? getSquareAtClientPoint(e.clientX, e.clientY) : null;
      if (targetSq) {
        if (rightDragFrom === targetSq) {
          const exists = userHighlights.includes(targetSq);
          const nextHighlights = exists
            ? userHighlights.filter((s) => s !== targetSq)
            : [...userHighlights, targetSq];
          onUpdateUserShapes(userArrows, nextHighlights);
        } else {
          const existsIdx = userArrows.findIndex(
            (a) => a.from === rightDragFrom && a.to === targetSq
          );
          const nextArrows =
            existsIdx >= 0
              ? userArrows.filter((_, idx) => idx !== existsIdx)
              : [
                  ...userArrows,
                  {
                    from: rightDragFrom,
                    to: targetSq,
                    color: '#D4A253',
                    opacity: 0.82,
                    width: 15,
                  },
                ];
          onUpdateUserShapes(nextArrows, userHighlights);
        }
      }
      setRightDragFrom(null);
      setRightDragCurrent(null);
    };

    const handleCancel = () => {
      setRightDragFrom(null);
      setRightDragCurrent(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishRightDrag);
    window.addEventListener('pointercancel', handleCancel);
    window.addEventListener('blur', handleCancel);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishRightDrag);
      window.removeEventListener('pointercancel', handleCancel);
      window.removeEventListener('blur', handleCancel);
    };
  }, [rightDragFrom, userArrows, userHighlights, onUpdateUserShapes]);

  const handleSquarePointerDown = (e: React.PointerEvent, square: string) => {
    if (e.button === 2) {
      e.preventDefault();
      setRightDragFrom(square);
      setRightDragCurrent(square);
      return;
    }

    if (e.button !== 0) return;

    // Click-to-move completion
    if (selectedSquare && legalTargetMap.has(square)) {
      attemptMove(selectedSquare, square);
      return;
    }

    const piece = pieceBySquare.get(square);
    if (piece && piece.color === turn && canInteractMove) {
      e.preventDefault();
      // Clicking the already selected square deselects on release if not dragged, or starts a drag
      const wasAlreadySelected = selectedSquare === square;
      setSelectedSquare(square);
      setDragging({
        square,
        color: piece.color,
        role: piece.role,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        moved: false,
        hoverSquare: square,
        wasAlreadySelected,
      });
    } else {
      setSelectedSquare(null);
      if (userArrows.length > 0 || userHighlights.length > 0) {
        onUpdateUserShapes([], []);
      }
    }
  };

  const hasActiveRefutation =
    !spoilerLock.hideRefutationArrows &&
    Array.isArray(refutationArrows) &&
    refutationArrows.length > 0;

  const isLightUiTheme = uiTheme.startsWith('light');
  const activeMoveBadgeMeta = useMemo(() => {
    if (
      !showMoveBadge ||
      blindCalcMode ||
      evalSpoilerLocked ||
      spoilerLock.hideEngineArrows ||
      broadcastPresentationActive ||
      hasActiveRefutation ||
      !lastMove?.to ||
      !currentMoveClassification ||
      currentMoveClassification === 'good'
    ) {
      return null;
    }
    return getClassificationMeta(currentMoveClassification) ?? null;
  }, [
    showMoveBadge,
    blindCalcMode,
    evalSpoilerLocked,
    spoilerLock.hideEngineArrows,
    broadcastPresentationActive,
    hasActiveRefutation,
    lastMove?.to,
    currentMoveClassification,
  ]);

  const allArrowsToRender = useMemo(() => {
    const list: Array<BoardArrow & { offsetPx?: number; kind?: 'engine' | 'threat' | 'hint' | 'user' | 'drag' }> = [];

    if (effectiveShowEngineArrows) {
      const pairCounts = new Map<string, number>();
      for (const a of engineArrows) {
        const key = `${a.from}-${a.to}`;
        const seen = pairCounts.get(key) ?? 0;
        pairCounts.set(key, seen + 1);
        const baseOpacity = a.opacity ?? 0.78;
        list.push({
          ...a,
          opacity: hasActiveRefutation ? Math.min(0.14, baseOpacity) : baseOpacity,
          offsetPx: seen === 0 ? 0 : seen % 2 === 1 ? 7 : -7,
          kind: 'engine',
        });
      }
    }

    if (threatArrow && !spoilerLock.hideThreatArrow) {
      list.push({ ...threatArrow, offsetPx: 0, kind: 'threat' });
    }

    if (hintArrow && !spoilerLock.hideHintArrow) {
      list.push({ ...hintArrow, offsetPx: 0, kind: 'hint' });
    }

    for (const ua of userArrows) {
      list.push({ ...ua, offsetPx: 0, kind: 'user' });
    }

    if (rightDragFrom && rightDragCurrent && rightDragFrom !== rightDragCurrent) {
      list.push({
        from: rightDragFrom,
        to: rightDragCurrent,
        color: '#D4A253',
        opacity: 0.55,
        width: 14,
        kind: 'drag',
      });
    }

    return list;
  }, [
    effectiveShowEngineArrows,
    engineArrows,
    hasActiveRefutation,
    threatArrow,
    spoilerLock.hideThreatArrow,
    spoilerLock.hideHintArrow,
    hintArrow,
    userArrows,
    rightDragFrom,
    rightDragCurrent,
  ]);

  const eboardDiffBySquare = useMemo(() => {
    const map = new Map<string, EBoardSquareDiff>();
    if (broadcastPresentationActive || !eboardOverlayDiffs) return map;
    for (const d of eboardOverlayDiffs) {
      map.set(d.square, d);
    }
    return map;
  }, [broadcastPresentationActive, eboardOverlayDiffs]);

  const refutationArrowsToRender = useMemo(() => {
    if (!hasActiveRefutation) return [];
    const list: Array<BoardArrow & { offsetPx?: number }> = [];
    const pairCounts = new Map<string, number>();
    for (let idx = 0; idx < refutationArrows.length; idx++) {
      const ra = refutationArrows[idx];
      const key = `${ra.from}-${ra.to}`;
      const seen = pairCounts.get(key) ?? 0;
      pairCounts.set(key, seen + 1);
      list.push({
        ...ra,
        dashed: true,
        label: ra.label ?? String(idx + 1),
        displayLabel: ra.displayLabel ?? ra.label ?? formatRefutationPlyLabel(idx),
        isOpponentReply: ra.isOpponentReply ?? idx % 2 === 1,
        offsetPx: seen === 0 ? 0 : seen % 2 === 1 ? 6 : -6,
      });
    }
    return list;
  }, [hasActiveRefutation, refutationArrows]);

  const refutationSanPreview = useMemo(() => {
    if (!hasActiveRefutation) return '';
    const sans =
      refutationSanMoves && refutationSanMoves.length > 0
        ? refutationSanMoves.slice(0, 4)
        : deriveRefutationSanMoves(fen, refutationArrows);
    return formatRefutationSanPreview(sans);
  }, [hasActiveRefutation, refutationSanMoves, fen, refutationArrows]);

  const computeArrowGeometry = (
    arrow: BoardArrow & { offsetPx?: number; kind?: string }
  ) => {
    const fromCoord = squareToVisualCoords(arrow.from, flipped);
    const toCoord = squareToVisualCoords(arrow.to, flipped);
    if (!fromCoord || !toCoord) return null;

    const x1 = fromCoord.col * 100 + 50;
    const y1 = fromCoord.row * 100 + 50;
    const x2 = toCoord.col * 100 + 50;
    const y2 = toCoord.row * 100 + 50;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return null;

    const ux = dx / len;
    const uy = dy / len;
    const px = -uy * (arrow.offsetPx ?? 0);
    const py = ux * (arrow.offsetPx ?? 0);

    const strokeW = arrow.width ?? 14;
    const isShortMove = len <= 115;
    const headLen = strokeW * (isShortMove ? 1.9 : 2.35);
    const headWidth = strokeW * (isShortMove ? 1.85 : 2.0);
    const startInset = isShortMove ? 16 : 20;
    const endInset = isShortMove ? 12 : 14;

    const sx = x1 + ux * startInset + px;
    const sy = y1 + uy * startInset + py;
    const tipX = x2 - ux * endInset + px;
    const tipY = y2 - uy * endInset + py;
    const shaftEndX = tipX - ux * headLen;
    const shaftEndY = tipY - uy * headLen;

    const leftX = shaftEndX - uy * (headWidth / 2);
    const leftY = shaftEndY + ux * (headWidth / 2);
    const rightX = shaftEndX + uy * (headWidth / 2);
    const rightY = shaftEndY - ux * (headWidth / 2);

    return {
      len,
      ux,
      uy,
      strokeW,
      isShortMove,
      sx,
      sy,
      tipX,
      tipY,
      shaftEndX,
      shaftEndY,
      leftX,
      leftY,
      rightX,
      rightY,
    };
  };

  const renderSvgArrow = (
    arrow: BoardArrow & { offsetPx?: number; kind?: string },
    key: string,
    forceDashed = false,
    omitBadge = false
  ) => {
    const geom = computeArrowGeometry(arrow);
    if (!geom) return null;
    const {
      ux,
      uy,
      strokeW,
      isShortMove,
      sx,
      sy,
      tipX,
      tipY,
      shaftEndX,
      shaftEndY,
      leftX,
      leftY,
      rightX,
      rightY,
    } = geom;
    const badgeText = arrow.displayLabel ?? arrow.label;
    const badgeH = isShortMove ? 18 : 22;
    const badgeW = Math.max(badgeH, (badgeText?.length ?? 1) * (isShortMove ? 7.2 : 8.4) + 10);
    const bx = sx + ux * (isShortMove ? 14 : 18);
    const by = sy + uy * (isShortMove ? 14 : 18);

    return (
      <g
        key={key}
        opacity={arrow.opacity ?? 0.68}
        data-arrow-kind={arrow.kind}
      >
        <line
          x1={sx}
          y1={sy}
          x2={shaftEndX}
          y2={shaftEndY}
          stroke={arrow.color}
          strokeWidth={strokeW}
          strokeLinecap="round"
          strokeDasharray={forceDashed || arrow.dashed ? '18 12' : undefined}
        />
        <polygon
          points={`${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`}
          fill={arrow.color}
        />
        {!omitBadge && badgeText && (
          <g>
            <rect
              x={bx - badgeW / 2}
              y={by - badgeH / 2}
              width={badgeW}
              height={badgeH}
              rx={badgeH / 2}
              fill="var(--sh-bg-panel)"
              stroke={arrow.color}
              strokeWidth={arrow.isOpponentReply ? 1.5 : 2}
              strokeDasharray={arrow.isOpponentReply ? '3 2' : undefined}
            />
            <text
              x={bx}
              y={by + (isShortMove ? 3.8 : 4.5)}
              textAnchor="middle"
              fill="var(--sh-text-primary)"
              fontSize={isShortMove ? 11 : 12.5}
              fontWeight={700}
              fontFamily="JetBrains Mono, Consolas, monospace"
            >
              {badgeText}
            </text>
          </g>
        )}
      </g>
    );
  };

  const refutationBadgesToRender = useMemo(() => {
    if (!hasActiveRefutation) return [];
    const placed: Array<{ x: number; y: number }> = [];
    const items: Array<{
      key: string;
      x: number;
      y: number;
      w: number;
      h: number;
      text: string;
      color: string;
      isOpponentReply: boolean;
      isShortMove: boolean;
      opacity: number;
    }> = [];

    for (let idx = 0; idx < refutationArrowsToRender.length; idx++) {
      const arrow = refutationArrowsToRender[idx];
      const geom = computeArrowGeometry(arrow);
      if (!geom) continue;
      const text = arrow.displayLabel ?? arrow.label ?? formatRefutationPlyLabel(idx);
      const isShortMove = geom.isShortMove;
      const h = isShortMove ? 18 : 22;
      const w = Math.max(h, text.length * (isShortMove ? 7.2 : 8.4) + 10);

      const minDist = 12;
      const maxDist = Math.max(
        minDist,
        Math.hypot(geom.shaftEndX - geom.sx, geom.shaftEndY - geom.sy) - h / 2 - 4
      );
      let dist = Math.min(maxDist, isShortMove ? 14 : 18);
      let x = geom.sx + geom.ux * dist;
      let y = geom.sy + geom.uy * dist;

      // Slide forward along own shaft if colliding with an earlier badge
      for (let attempt = 0; attempt < 3; attempt++) {
        const collides = placed.some((p) => Math.hypot(p.x - x, p.y - y) < 24);
        if (!collides || dist >= maxDist) break;
        dist = Math.min(maxDist, dist + 22);
        x = geom.sx + geom.ux * dist;
        y = geom.sy + geom.uy * dist;
      }

      placed.push({ x, y });
      items.push({
        key: `ref-badge-${arrow.from}-${arrow.to}-${idx}`,
        x,
        y,
        w,
        h,
        text,
        color: arrow.color,
        isOpponentReply: Boolean(arrow.isOpponentReply),
        isShortMove,
        opacity: Math.max(0.92, arrow.opacity ?? 0.92),
      });
    }

    return items;
  }, [hasActiveRefutation, refutationArrowsToRender, flipped]);

  const { boardSize, effectiveBarLayout, sideRailWidth, isNarrowFooter } = layout;
  const whiteBarPct = evalToWhiteBarPercent(evalCp, evalMate);
  const evalText = formatEval(evalCp, evalMate);
  const topColor: PieceColor = flipped ? 'w' : 'b';
  const bottomColor: PieceColor = flipped ? 'b' : 'w';
  const stripWidth = effectiveShowEvalBar ? boardSize + 36 : boardSize;
  const footerIconBtnPad = isNarrowFooter ? 'p-1' : 'p-1.5';
  const showExitFocusPill = Boolean(focusActive && onExitFocus);
  const [exitFocusPillFaded, setExitFocusPillFaded] = useState(false);

  useEffect(() => {
    if (!showExitFocusPill) {
      setExitFocusPillFaded(false);
      return;
    }
    setExitFocusPillFaded(false);
    const timer = window.setTimeout(() => {
      setExitFocusPillFaded(true);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [showExitFocusPill]);

  const renderPlayerStrip = (side: PieceColor, inSideRail = false) => {
    const isWhite = side === 'w';
    const name = isWhite ? whiteName : blackName;
    const elo = isWhite ? whiteElo : blackElo;
    const isTurn = turn === side;
    const captured = isWhite ? material.capturedByWhite : material.capturedByBlack;
    const adv = isWhite ? material.whiteDiff : -material.whiteDiff;
    const clockMs = playSession
      ? isWhite
        ? playSession.whiteTimeMs
        : playSession.blackTimeMs
      : null;
    const hasSparringClock = Boolean(playSession?.timeControl && clockMs !== null);
    const liveClockText =
      !playSession?.timeControl && liveClocks
        ? isWhite
          ? liveClocks.white
          : liveClocks.black
        : undefined;
    const isLiveClockActive = Boolean(liveClockText && liveClocks?.activeTurn === side);

    if (inSideRail) {
      const hasSecondRow =
        captured.length > 0 || adv > 0 || hasSparringClock || Boolean(liveClockText);

      return (
        <div
          className="flex w-full min-w-0 flex-col gap-1 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-2 py-1.5"
          style={{ width: '100%' }}
        >
          <div className="flex min-w-0 items-center justify-between gap-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden pl-1 py-0.5">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full border transition-all ${
                  isWhite
                    ? 'border-[var(--sh-border-strong)] bg-[#F2ECE1]'
                    : 'border-[var(--sh-border-strong)] bg-[#282320]'
                } ${isTurn ? 'ring-2 ring-[var(--sh-accent-text)]' : 'opacity-70'}`}
              />
              <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium tracking-tight text-[var(--sh-text-primary)]">
                {name || (isWhite ? t(lang, 'white') : t(lang, 'black'))}
              </span>
            </div>
            {elo && (
              <span className="shrink-0 rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums text-[var(--sh-text-secondary)]">
                {elo}
              </span>
            )}
          </div>

          {hasSecondRow && (
            <div className="flex min-w-0 items-center justify-between gap-1.5">
              <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden opacity-85">
                {captured.slice(0, 8).map((role, idx) => (
                  <div key={`${role}-${idx}`} className="-ml-1 first:ml-0 h-3 w-3 shrink-0">
                    <ChessPieceSvg
                      color={isWhite ? 'b' : 'w'}
                      role={role}
                      set={pieceSet}
                      className="h-full w-full"
                    />
                  </div>
                ))}
                {adv > 0 && (
                  <span className="ml-1 shrink-0 font-mono text-[10.5px] font-medium tabular-nums text-[var(--sh-accent-text)]">
                    +{adv}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center">
                {hasSparringClock && clockMs !== null ? (
                  <div
                    className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[12px] font-semibold tracking-wider tabular-nums transition-colors ${
                      isTurn && playSession?.status === 'playing'
                        ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                        : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)]'
                    }`}
                  >
                    {formatClockMs(clockMs)}
                  </div>
                ) : (
                  liveClockText && (
                    <div
                      data-testid={`live-clock-${side}`}
                      className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-[12px] font-semibold tracking-wider tabular-nums transition-colors ${
                        liveClocks?.flagFallen === side
                          ? 'border-[var(--sh-status-danger)] bg-[var(--sh-status-danger-bg)] text-[var(--sh-status-danger)]'
                          : isLiveClockActive
                            ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)]'
                      }`}
                    >
                      <span>{liveClockText}</span>
                      {liveClocks?.flagFallen === side && (
                        <span data-testid={`live-clock-flag-${side}`} className="text-[9.5px] font-bold">
                          FLAG
                        </span>
                      )}
                    </div>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        data-testid={broadcastPresentationActive ? `broadcast-player-strip-${side}` : undefined}
        data-broadcast-presentation={broadcastPresentationActive ? 'true' : undefined}
        className={
          broadcastPresentationActive
            ? 'flex items-center justify-between gap-3 rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-3 py-2 shadow-sm'
            : 'flex items-center justify-between gap-2 px-1 py-1.5'
        }
        style={{ width: stripWidth }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden pl-1 py-0.5">
          <span
            className={`${broadcastPresentationActive ? 'h-3 w-3' : 'h-2.5 w-2.5'} shrink-0 rounded-full border transition-all ${
              isWhite
                ? 'border-[var(--sh-border-strong)] bg-[#F2ECE1]'
                : 'border-[var(--sh-border-strong)] bg-[#282320]'
            } ${isTurn ? 'ring-2 ring-[var(--sh-accent-text)]' : 'opacity-70'}`}
          />
          <span
            className={
              broadcastPresentationActive
                ? 'min-w-0 truncate text-[15px] sm:text-[16px] font-semibold tracking-tight text-[var(--sh-text-primary)]'
                : 'min-w-0 truncate text-[13px] font-medium tracking-tight text-[var(--sh-text-primary)]'
            }
          >
            {name || (isWhite ? t(lang, 'white') : t(lang, 'black'))}
          </span>
          {elo && (
            <span
              data-testid={broadcastPresentationActive ? `broadcast-elo-${side}` : undefined}
              className={
                broadcastPresentationActive
                  ? 'shrink-0 rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 font-mono text-[12px] font-semibold tabular-nums text-[var(--sh-text-secondary)]'
                  : 'shrink-0 rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--sh-text-muted)]'
              }
            >
              {elo}
            </span>
          )}
          <div className="ml-1 flex min-w-0 items-center gap-0.5 overflow-hidden opacity-80">
            {captured.slice(0, 10).map((role, idx) => (
              <div key={`${role}-${idx}`} className="-ml-1 first:ml-0 h-3.5 w-3.5 shrink-0">
                <ChessPieceSvg
                  color={isWhite ? 'b' : 'w'}
                  role={role}
                  set={pieceSet}
                  className="h-full w-full"
                />
              </div>
            ))}
            {adv > 0 && (
              <span className="ml-1 shrink-0 font-mono text-[11px] font-medium tabular-nums text-[var(--sh-accent-text)]">
                +{adv}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {hasSparringClock && clockMs !== null ? (
            <div
              className={
                broadcastPresentationActive
                  ? `rounded-md border px-3 py-1 font-mono text-[15px] font-bold tracking-wider tabular-nums transition-colors ${
                      isTurn && playSession?.status === 'playing'
                        ? 'border-[#E8BE82] bg-[#F5EFE6] text-[#161514] shadow-sm'
                        : 'border-[#453F38] bg-[#181715] text-[#ECE7DF]'
                    }`
                  : `rounded-[2px] border px-2.5 py-0.5 font-mono text-[13px] font-semibold tracking-wider tabular-nums transition-colors ${
                      isTurn && playSession?.status === 'playing'
                        ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                        : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)]'
                    }`
              }
            >
              {formatClockMs(clockMs)}
            </div>
          ) : (
            liveClockText && (
              <div
                data-testid={`live-clock-${side}`}
                className={`inline-flex items-center gap-1.5 ${
                  broadcastPresentationActive
                    ? `rounded-md border px-3 py-1 font-mono text-[15px] font-bold tracking-wider tabular-nums transition-colors ${
                        liveClocks?.flagFallen === side
                          ? 'border-[var(--sh-status-danger)] bg-[var(--sh-status-danger-bg)] text-[var(--sh-status-danger)] shadow-sm'
                          : isLiveClockActive
                            ? 'border-[#E8BE82] bg-[#F5EFE6] text-[#161514] shadow-sm'
                            : 'border-[#453F38] bg-[#181715] text-[#ECE7DF]'
                      }`
                    : `rounded-[2px] border px-2.5 py-0.5 font-mono text-[13px] font-semibold tracking-wider tabular-nums transition-colors ${
                        liveClocks?.flagFallen === side
                          ? 'border-[var(--sh-status-danger)] bg-[var(--sh-status-danger-bg)] text-[var(--sh-status-danger)]'
                          : isLiveClockActive
                            ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)]'
                      }`
                }`}
              >
                <span>{liveClockText}</span>
                {liveClocks?.flagFallen === side && (
                  <span data-testid={`live-clock-flag-${side}`} className="text-[10px] font-bold">
                    FLAG
                  </span>
                )}
              </div>
            )
          )}
        </div>
      </div>
    );
  };

  const renderExitFocusPill = (extraClass = '') => {
    if (!showExitFocusPill) return null;
    const fadeClass = exitFocusPillFaded
      ? 'opacity-0 hover:opacity-100 focus-visible:opacity-100'
      : 'opacity-100';
    return (
      <button
        type="button"
        data-testid="exit-focus-pill"
        onClick={onExitFocus}
        aria-label={t(lang, 'exitFocusAriaLabel')}
        title={t(lang, 'exitFocusTooltip')}
        className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-[var(--sh-text-secondary)] shadow-sm transition-[opacity,background-color,color] duration-500 motion-reduce:transition-none hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${fadeClass} ${extraClass}`}
      >
        <X className="h-3 w-3 shrink-0" />
        <span>{t(lang, 'exitFocusPill')}</span>
      </button>
    );
  };

  const clearRefutationPill =
    hasActiveRefutation && onClearRefutationArrows ? (
      <button
        type="button"
        data-testid="clear-refutation-arrows"
        onClick={onClearRefutationArrows}
        title={
          refutationSanPreview
            ? `${t(lang, 'whyNotXClear')} — ${refutationSanPreview}`
            : t(lang, 'whyNotXClear')
        }
        aria-label={t(lang, 'broadcastClearRefutation')}
        className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-[var(--sh-text-primary)] transition hover:border-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))]"
      >
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: 'var(--sh-status-danger)' }}
        />
        <span className="hidden shrink-0 text-[var(--sh-text-secondary)] sm:inline">
          {t(lang, 'broadcastRefutationLabel')}
        </span>
        {refutationSanPreview && (
          <span
            data-testid="refutation-san-preview"
            className="min-w-0 max-w-[220px] truncate font-mono text-[10px] tabular-nums text-[var(--sh-text-primary)]"
          >
            {refutationSanPreview}
          </span>
        )}
        <X className="h-3 w-3 shrink-0 text-[var(--sh-text-muted)]" />
      </button>
    ) : null;

  const footerStatusContent = (
    <div
      className={`flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden ${
        effectiveBarLayout === 'stacked' && !isNarrowFooter ? 'pr-2' : ''
      }`}
    >
      {clearRefutationPill ? (
        clearRefutationPill
      ) : boardLockReason ? (
        <span
          data-testid="board-lock-pill"
          aria-live="polite"
          title={boardLockReason}
          className="inline-flex min-w-0 max-w-full items-center gap-1.5 truncate rounded-full border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-[var(--sh-accent-text)]"
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sh-accent-text)]" />
          <span className="min-w-0 truncate whitespace-nowrap">{boardLockReason}</span>
        </span>
      ) : opening ? (
        <>
          <span className="shrink-0 whitespace-nowrap rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--sh-accent-text)]">
            {opening.eco}
          </span>
          <span
            className="min-w-0 flex-1 truncate whitespace-nowrap text-[11.5px] text-[var(--sh-text-secondary)]"
            title={opening.name}
          >
            {opening.name}
          </span>
        </>
      ) : (
        <span
          className="min-w-0 flex-1 truncate whitespace-nowrap text-[11.5px] text-[var(--sh-text-muted)]"
          title={t(lang, 'startPositionStudy')}
        >
          {t(lang, 'startPositionStudy')}
        </span>
      )}
    </div>
  );

  const footerTransportControls = (
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        onClick={onStepStart}
        title={lang === 'nl' ? 'Naar begin (Home)' : 'Go to start (Home)'}
        className={`rounded ${footerIconBtnPad} text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]`}
      >
        <ChevronFirst className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onStepBack}
        title={lang === 'nl' ? 'Vorige zet (←)' : 'Previous move (←)'}
        className={`rounded ${footerIconBtnPad} text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]`}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onToggleAutoPlay}
        title={
          isAutoPlaying
            ? lang === 'nl'
              ? 'Stop automatisch afspelen'
              : 'Stop auto-play'
            : lang === 'nl'
              ? 'Speel partij automatisch af'
              : 'Auto-play game moves'
        }
        className={`rounded ${footerIconBtnPad} transition ${
          isAutoPlaying
            ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
            : 'text-[var(--sh-text-secondary)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
        }`}
      >
        {isAutoPlaying ? (
          <StopCircle className="h-4 w-4" />
        ) : (
          <PlayCircle className="h-4 w-4" />
        )}
      </button>
      <button
        type="button"
        onClick={onStepForward}
        title={lang === 'nl' ? 'Volgende zet (→)' : 'Next move (→)'}
        className={`rounded ${footerIconBtnPad} text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]`}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onStepEnd}
        title={lang === 'nl' ? 'Naar einde (End)' : 'Go to end (End)'}
        className={`rounded ${footerIconBtnPad} text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]`}
      >
        <ChevronLast className="h-4 w-4" />
      </button>
    </div>
  );

  const footerStudyTools = (
    <div
      className={`flex min-w-0 max-w-full flex-wrap items-center gap-0.5 sm:gap-1 ${
        effectiveBarLayout === 'side_rail' ? 'justify-center' : 'justify-end'
      }`}
    >
      <button
        type="button"
        onClick={onToggleAnalysis}
        title={
          lang === 'nl'
            ? 'Engine-analyse starten / pauzeren (Spatie)'
            : 'Start / pause engine analysis (Space)'
        }
        className={`flex items-center gap-1 rounded ${
          isNarrowFooter ? 'px-1.5 py-1' : 'px-2 py-1'
        } text-[11px] font-medium transition ${
          isAnalyzing
            ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)] ring-1 ring-[var(--sh-border-strong)]'
            : 'text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
        }`}
      >
        {isAnalyzing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </button>

      <button
        type="button"
        onClick={onToggleThreat}
        title={lang === 'nl' ? 'Dreigingsanalyse / Null-move (T)' : 'Threat analysis / Null-move (T)'}
        className={`rounded ${footerIconBtnPad} transition ${
          isThreatMode
            ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)] ring-1 ring-[var(--sh-border-strong)]'
            : 'text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
        }`}
      >
        <Crosshair className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={onToggleXRay}
        title={
          lang === 'nl'
            ? 'Stelling-Röntgen: veldcontrole & hangende stukken (X)'
            : 'Position X-Ray: square control & hanging pieces (X)'
        }
        className={`rounded ${footerIconBtnPad} transition ${
          showXRay
            ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)] ring-1 ring-[var(--sh-border-strong)]'
            : 'text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
        }`}
      >
        <Radar className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={onToggleBlindCalc}
        title={
          blindCalcMode
            ? lang === 'nl'
              ? 'Rekenmodus actief (evaluaties verborgen) — klik om te onthullen (B)'
              : 'Calculation mode active (evals hidden) — click to reveal (B)'
            : lang === 'nl'
              ? 'Rekenmodus: verberg engine-spoilers tijdens zelf rekenen (B)'
              : 'Blind calculation mode: hide engine spoilers while calculating (B)'
        }
        className={`rounded ${footerIconBtnPad} transition ${
          blindCalcMode
            ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)] ring-1 ring-[var(--sh-border-strong)]'
            : 'text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
        }`}
      >
        {blindCalcMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>

      <button
        type="button"
        onClick={onFlipBoard}
        title={lang === 'nl' ? 'Bord draaien (F)' : 'Flip board (F)'}
        className={`rounded ${footerIconBtnPad} text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]`}
      >
        <RotateCw className="h-3.5 w-3.5" />
      </button>

      {onSparFromCurrentPosition && !playSession?.active && (
        <button
          type="button"
          onClick={onSparFromCurrentPosition}
          title={
            lang === 'nl'
              ? 'Speel & Spar vanaf deze bordstelling'
              : 'Play & Spar from this board position'
          }
          className={`flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] ${
            isNarrowFooter ? 'px-1.5 py-0.5' : 'px-2 py-1'
          } text-[11px] font-medium whitespace-nowrap text-[var(--sh-accent-text)] transition hover:border-[var(--sh-accent-text)]`}
        >
          <Swords className="h-3.5 w-3.5 shrink-0" />
          <span>{lang === 'nl' ? 'Spar' : 'Spar'}</span>
        </button>
      )}

      <button
        ref={appearanceBtnRef}
        type="button"
        onClick={() => setShowAppearanceMenu((v) => !v)}
        aria-expanded={showAppearanceMenu}
        title={
          lang === 'nl'
            ? 'Stukkenstijl & Bordthema kiezen'
            : 'Choose piece set & board theme'
        }
        className={`rounded ${footerIconBtnPad} transition ${
          showAppearanceMenu
            ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
            : 'text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
        }`}
      >
        <Palette className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  const centerStage = (
    <div className="flex items-center gap-2.5">
      {effectiveShowEvalBar && (
        <div
          data-eval-bar="true"
          data-spoiler-locked={evalSpoilerLocked ? 'true' : undefined}
          aria-hidden={evalSpoilerLocked ? 'true' : undefined}
          className="relative flex w-[26px] flex-col overflow-hidden rounded-[4px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] shadow-inner"
          style={{ height: boardSize }}
          title={
            evalSpoilerLocked
              ? evalSpoilerBadgeText ?? t(lang, 'firstPlanSpoilerBadge')
              : `Evaluatie: ${evalText}${
                  wdl
                    ? ` | W ${(wdl[0] / 10).toFixed(0)}% · D ${(wdl[1] / 10).toFixed(0)}% · L ${(wdl[2] / 10).toFixed(0)}%`
                    : ''
                }`
          }
        >
          {evalSpoilerLocked ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--sh-bg-subtle)] opacity-75">
              <Lock className="h-3.5 w-3.5 text-[var(--sh-accent-text)]" />
              {evalSpoilerBadgeText && (
                <span
                  style={{ writingMode: 'vertical-rl' }}
                  className="rotate-180 font-mono text-[9px] font-medium tracking-wider whitespace-nowrap text-[var(--sh-text-muted)]"
                >
                  {evalSpoilerBadgeText}
                </span>
              )}
            </div>
          ) : (
            <>
              <div
                className="w-full transition-all duration-300 ease-out"
                style={{
                  height: `${flipped ? whiteBarPct : 100 - whiteBarPct}%`,
                  backgroundColor: flipped ? '#E5DDD0' : '#23201D',
                }}
              />
              <div
                className="w-full flex-1 transition-all duration-300 ease-out"
                style={{
                  backgroundColor: flipped ? '#23201D' : '#E5DDD0',
                }}
              />
              <div className="pointer-events-none absolute top-1/2 left-0 right-0 h-[1px] bg-[var(--shamata-accent,#C99A5B)]/50" />
              <div
                className={`pointer-events-none absolute left-0 right-0 text-center font-mono text-[9px] font-semibold tracking-tighter ${
                  (evalCp ?? 0) >= 0 && (evalMate === null || evalMate > 0)
                    ? flipped
                      ? 'top-1 text-[#1E1B18]'
                      : 'bottom-1 text-[#1E1B18]'
                    : flipped
                      ? 'bottom-1 text-[#E5DDD0]'
                      : 'top-1 text-[#E5DDD0]'
                }`}
              >
                {evalText.replace(/^\+/, '')}
              </div>
            </>
          )}
        </div>
      )}

      {/* Main Chessboard Frame */}
      <div
        className={`relative flex flex-col items-center ${
          coordsPlacement === 'outside' ? 'ml-3.5' : ''
        }`}
      >
        <div
          ref={boardRef}
          className="relative overflow-hidden"
          style={{
            width: boardSize,
            height: boardSize,
            ...getBoardFrameStyle(theme.border, boardFrameStyle),
            ...(customBoardImg
              ? {
                  backgroundImage: `url("${customBoardImg}")`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : {}),
          }}
        >
          <div className="grid h-full w-full grid-cols-8 grid-rows-8">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((visualRow) =>
              [0, 1, 2, 3, 4, 5, 6, 7].map((visualCol) => {
                const file = flipped ? 7 - visualCol : visualCol;
                const rank = flipped ? visualRow : 7 - visualRow;
                const sq = `${FILES[file]}${rank + 1}`;
                const isLight = (file + rank) % 2 === 1;
                const piece = pieceBySquare.get(sq);
                const isSelected = selectedSquare === sq;
                const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
                const isCheckedKing = checkedKingSquare === sq;
                const isUserHighlighted = userHighlights.includes(sq);
                const target = legalTargetMap.get(sq);
                const isHiddenDuringDrag =
                  dragging && dragging.moved && dragging.square === sq;
                const isDragHoverTarget =
                  dragging && dragging.moved && dragging.hoverSquare === sq;
                const eboardDiff = eboardDiffBySquare.get(sq);

                // X-Ray square control telemetry
                const sqCtrl = showXRay && telemetry ? telemetry.squares[sq] : null;
                let xRayBg: string | undefined;
                if (sqCtrl && sqCtrl.balance !== 0) {
                  const intensity = Math.min(0.36, 0.14 + Math.abs(sqCtrl.balance) * 0.08);
                  xRayBg =
                    sqCtrl.balance > 0
                      ? `rgba(222, 182, 114, ${intensity})`
                      : `rgba(104, 162, 188, ${intensity})`;
                }

                return (
                  <div
                    key={sq}
                    data-square={sq}
                    onPointerDown={(e) => handleSquarePointerDown(e, sq)}
                    className="relative flex items-center justify-center"
                    style={
                      customBoardImg
                        ? { background: 'transparent' }
                        : getSquareSurfaceStyle(
                            theme,
                            isLight,
                            boardTexture,
                            boardTextureIntensity,
                            visualRow * 8 + visualCol
                          )
                    }
                  >
                    {/* X-Ray Control Heatmap */}
                    {xRayBg && (
                      <div
                        className="pointer-events-none absolute inset-0 transition-colors duration-200"
                        style={{ backgroundColor: xRayBg }}
                      />
                    )}

                    {/* X-Ray Hanging / Overloaded Piece Ring */}
                    {sqCtrl?.isHanging && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          boxShadow: 'inset 0 0 0 2.5px rgba(217, 90, 84, 0.88)',
                          backgroundColor: 'rgba(217, 90, 84, 0.14)',
                        }}
                      />
                    )}

                    {/* Last move highlight */}
                    {isLastMove && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          backgroundColor: isLight ? theme.lastMoveLight : theme.lastMoveDark,
                        }}
                      />
                    )}

                    {/* Selected source square highlight */}
                    {isSelected && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          backgroundColor: `${selectedColor}73`,
                          boxShadow: `inset 0 0 0 2px ${selectedColor}aa`,
                        }}
                      />
                    )}

                    {/* Magnetic Drag Landing Ring (exact placement feedback!) */}
                    {isDragHoverTarget && (
                      <div
                        className="pointer-events-none absolute inset-0 z-[5]"
                        style={{
                          backgroundColor: target
                            ? 'rgba(201, 154, 91, 0.30)'
                            : 'rgba(236, 231, 223, 0.14)',
                          boxShadow: target
                            ? 'inset 0 0 0 3px #E8BE82'
                            : 'inset 0 0 0 2px rgba(236, 231, 223, 0.42)',
                        }}
                      />
                    )}

                    {/* User right-click square highlight */}
                    {isUserHighlighted && (() => {
                      const hlColor = userHighlightColors?.[sq] ?? '#D4A253';
                      return (
                        <div
                          className="pointer-events-none absolute inset-[3px] rounded-full border-2"
                          style={{
                            borderColor: `${hlColor}d9`,
                            backgroundColor: `${hlColor}33`,
                          }}
                        />
                      );
                    })()}

                    {/* Check radial crimson glow */}
                    {isCheckedKing && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background: `radial-gradient(circle, ${checkColor}d1 15%, ${checkColor}40 62%, transparent 80%)`,
                        }}
                      />
                    )}

                    {/* Edge Coordinates */}
                    {coordsPlacement === 'inside' && visualCol === 0 && (
                      <span
                        className="pointer-events-none absolute top-0.5 left-1 font-mono text-[10px] font-semibold opacity-75"
                        style={{ color: isLight ? theme.coordOnLight : theme.coordOnDark }}
                      >
                        {rank + 1}
                      </span>
                    )}
                    {coordsPlacement === 'inside' && visualRow === 7 && (
                      <span
                        className="pointer-events-none absolute right-1 bottom-0.5 font-mono text-[10px] font-semibold opacity-75"
                        style={{ color: isLight ? theme.coordOnLight : theme.coordOnDark }}
                      >
                        {FILES[file]}
                      </span>
                    )}

                    {/* Opt-in Move Classification Studio-Penning (strictly pointer-events-none, top-right, auto-hides on refutation/spoiler) */}
                    {activeMoveBadgeMeta && sq === lastMove?.to && (() => {
                      const badgeColor = isLightUiTheme
                        ? activeMoveBadgeMeta.lightColor
                        : activeMoveBadgeMeta.darkColor;
                      const glyphY = activeMoveBadgeMeta.shape === 'triangle' ? 14 : 12.2;
                      const glyphSize = activeMoveBadgeMeta.glyph.length > 1 ? 9.5 : 12;
                      return (
                        <div
                          data-testid="board-move-badge"
                          data-classification={activeMoveBadgeMeta.id}
                          aria-hidden="true"
                          className="pointer-events-none absolute top-[2%] right-[2%] z-[8] h-[28%] w-[28%] min-h-[14px] min-w-[14px] max-h-[26px] max-w-[26px] motion-reduce:transition-none"
                        >
                          <svg viewBox="0 0 24 24" className="h-full w-full overflow-visible">
                            {activeMoveBadgeMeta.shape === 'octagon' ? (
                              <>
                                <polygon
                                  points="7.5,2.2 16.5,2.2 21.8,7.5 21.8,16.5 16.5,21.8 7.5,21.8 2.2,16.5 2.2,7.5"
                                  fill="none"
                                  stroke="var(--sh-bg-app)"
                                  strokeWidth={3.2}
                                />
                                <polygon
                                  points="7.5,2.2 16.5,2.2 21.8,7.5 21.8,16.5 16.5,21.8 7.5,21.8 2.2,16.5 2.2,7.5"
                                  fill="var(--sh-bg-panel)"
                                  stroke={badgeColor}
                                  strokeWidth={1.9}
                                />
                              </>
                            ) : activeMoveBadgeMeta.shape === 'triangle' ? (
                              <>
                                <polygon
                                  points="12,2.4 21.8,20.2 2.2,20.2"
                                  fill="none"
                                  stroke="var(--sh-bg-app)"
                                  strokeWidth={3.2}
                                  strokeLinejoin="round"
                                />
                                <polygon
                                  points="12,2.4 21.8,20.2 2.2,20.2"
                                  fill="var(--sh-bg-panel)"
                                  stroke={badgeColor}
                                  strokeWidth={1.9}
                                  strokeLinejoin="round"
                                />
                              </>
                            ) : activeMoveBadgeMeta.shape === 'rounded-square' ? (
                              <>
                                <rect
                                  x="2.6"
                                  y="2.6"
                                  width="18.8"
                                  height="18.8"
                                  rx="4.2"
                                  fill="none"
                                  stroke="var(--sh-bg-app)"
                                  strokeWidth={3.2}
                                />
                                <rect
                                  x="2.6"
                                  y="2.6"
                                  width="18.8"
                                  height="18.8"
                                  rx="4.2"
                                  fill="var(--sh-bg-panel)"
                                  stroke={badgeColor}
                                  strokeWidth={1.9}
                                />
                              </>
                            ) : activeMoveBadgeMeta.shape === 'diamond' ? (
                              <>
                                <polygon
                                  points="12,2 22,12 12,22 2,12"
                                  fill="none"
                                  stroke="var(--sh-bg-app)"
                                  strokeWidth={3.2}
                                  strokeLinejoin="round"
                                />
                                <polygon
                                  points="12,2 22,12 12,22 2,12"
                                  fill="var(--sh-bg-panel)"
                                  stroke={badgeColor}
                                  strokeWidth={1.9}
                                  strokeLinejoin="round"
                                />
                              </>
                            ) : (
                              <>
                                <circle
                                  cx="12"
                                  cy="12"
                                  r="9.6"
                                  fill="none"
                                  stroke="var(--sh-bg-app)"
                                  strokeWidth={3.2}
                                />
                                <circle
                                  cx="12"
                                  cy="12"
                                  r="9.6"
                                  fill="var(--sh-bg-panel)"
                                  stroke={badgeColor}
                                  strokeWidth={1.9}
                                />
                              </>
                            )}
                            {activeMoveBadgeMeta.id === 'best' ? (
                              <polygon
                                points="12,6.35 13.56,10.41 17.90,10.63 14.52,13.37 15.64,17.57 12,15.20 8.36,17.57 9.48,13.37 6.10,10.63 10.44,10.41"
                                fill={badgeColor}
                              />
                            ) : activeMoveBadgeMeta.id === 'book' ? (
                              <g
                                fill="none"
                                stroke={badgeColor}
                                strokeWidth={1.7}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M12 8.6c-1.3-.9-3.1-1.1-4.8-.8v7.6c1.7-.3 3.5-.1 4.8.8" />
                                <path d="M12 8.6c1.3-.9 3.1-1.1 4.8-.8v7.6c-1.7-.3-3.5-.1-4.8.8" />
                                <line x1="12" y1="8.6" x2="12" y2="16.2" />
                              </g>
                            ) : (
                              <text
                                x="12"
                                y={glyphY}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill={badgeColor}
                                fontFamily="JetBrains Mono, Consolas, monospace"
                                fontWeight={800}
                                fontSize={glyphSize}
                              >
                                {activeMoveBadgeMeta.glyph}
                              </text>
                            )}
                          </svg>
                        </div>
                      );
                    })()}

                    {/* Piece SVG */}
                    {piece && !isHiddenDuringDrag && (
                      <div
                        className={
                          canInteractMove && piece.color === turn
                            ? 'cursor-grab active:cursor-grabbing'
                            : 'cursor-default'
                        }
                        style={{
                          width: `${pieceScale}%`,
                          height: `${pieceScale}%`,
                          ...(eboardDiff?.kind === 'missing'
                            ? { opacity: 0.42, filter: 'saturate(0.22)' }
                            : eboardDiff?.kind === 'wrongPiece'
                              ? { opacity: 0.5 }
                              : {}),
                        }}
                      >
                        <ChessPieceSvg
                          color={piece.color}
                          role={piece.role}
                          set={pieceSet}
                          shadowStyle={pieceShadow}
                          className="h-full w-full"
                        />
                      </div>
                    )}

                    {/* Legal Move Indicator (luminance-adaptive per square) */}
                    {target && !isDragHoverTarget && (() => {
                      const indicatorColor = isLight ? theme.coordOnLight : theme.coordOnDark;
                      return (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          {target.isCapture ? (
                            <div
                              className={`h-[84%] w-[84%] rounded-full ${
                                legalMoveStyle === 'subtle' ? 'border-[2.5px] opacity-55' : 'border-[3.5px] opacity-60'
                              }`}
                              style={{ borderColor: indicatorColor }}
                            />
                          ) : legalMoveStyle === 'ring' ? (
                            <div
                              className="h-[52%] w-[52%] rounded-full border-[3px] opacity-55"
                              style={{ borderColor: indicatorColor }}
                            />
                          ) : legalMoveStyle === 'subtle' ? (
                            <div
                              className="h-[20%] w-[20%] rounded-full opacity-35"
                              style={{ backgroundColor: indicatorColor }}
                            />
                          ) : (
                            <div
                              className="h-[26%] w-[26%] rounded-full opacity-45"
                              style={{ backgroundColor: indicatorColor }}
                            />
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })
            )}
          </div>

          {/* Standard Vector Arrow Overlay (Engine PV, Threat, Hint, User [%cal]) */}
          <svg
            data-testid="board-arrows-layer"
            viewBox="0 0 800 800"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {allArrowsToRender.map((arrow, idx) =>
              renderSvgArrow(arrow, `${arrow.from}-${arrow.to}-${arrow.color}-${idx}`)
            )}
          </svg>

          {/* Exclusive "Why not X?" Refutation Overlay Layer (shafts below, pill badges above, reverse draw order so ply 1 stays on top) */}
          {hasActiveRefutation && (
            <svg
              data-testid="refutation-arrows-layer"
              viewBox="0 0 800 800"
              className="pointer-events-none absolute inset-0 z-10 h-full w-full"
            >
              <g data-layer="shafts">
                {[...refutationArrowsToRender].reverse().map((arrow, revIdx) => {
                  const origIdx = refutationArrowsToRender.length - 1 - revIdx;
                  return renderSvgArrow(
                    arrow,
                    `ref-${arrow.from}-${arrow.to}-${origIdx}`,
                    true,
                    true
                  );
                })}
              </g>
              <g data-layer="badges">
                {[...refutationBadgesToRender].reverse().map((badge) => (
                  <g
                    key={badge.key}
                    opacity={badge.opacity}
                    data-reply={badge.isOpponentReply ? 'true' : 'false'}
                  >
                    <rect
                      x={badge.x - badge.w / 2}
                      y={badge.y - badge.h / 2}
                      width={badge.w}
                      height={badge.h}
                      rx={badge.h / 2}
                      fill={
                        badge.isOpponentReply
                          ? 'var(--sh-bg-panel)'
                          : `color-mix(in srgb, ${badge.color} 18%, var(--sh-bg-panel))`
                      }
                      stroke={badge.color}
                      strokeWidth={badge.isOpponentReply ? 1.5 : 2}
                      strokeDasharray={badge.isOpponentReply ? '3 2' : undefined}
                    />
                    <text
                      x={badge.x}
                      y={badge.y + (badge.isShortMove ? 3.8 : 4.5)}
                      textAnchor="middle"
                      fill="var(--sh-text-primary)"
                      fontSize={badge.isShortMove ? 11 : 12.5}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, Consolas, monospace"
                    >
                      {badge.text}
                    </text>
                  </g>
                ))}
              </g>
            </svg>
          )}

          {/* Canonical E-Board Okabe-Ito Overlay Layer (hidden in Broadcast Presentation Mode) */}
          {!broadcastPresentationActive &&
            (eboardDiffBySquare.size > 0 || Boolean(eboardEngineMove)) && (
              <svg
                data-testid="eboard-overlay-layer"
                viewBox="0 0 800 800"
                className="pointer-events-none absolute inset-0 z-[18] h-full w-full"
              >
                <defs>
                  <pattern
                    id="eboard-extra-hatch"
                    width="14"
                    height="14"
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="14"
                      stroke="#D55E00"
                      strokeWidth="3"
                      strokeOpacity="0.22"
                    />
                  </pattern>
                </defs>

                {Array.from(eboardDiffBySquare.values()).map((diff) => {
                  const coord = squareToVisualCoords(diff.square, flipped);
                  if (!coord) return null;
                  const x = coord.col * 100;
                  const y = coord.row * 100;
                  const color =
                    diff.kind === 'missing'
                      ? '#E69F00'
                      : diff.kind === 'extra'
                        ? '#D55E00'
                        : '#CC79A7';
                  const glyph =
                    diff.kind === 'missing' ? '+' : diff.kind === 'extra' ? '×' : '⇄';
                  const dashArray =
                    diff.kind === 'missing'
                      ? '10 6'
                      : diff.kind === 'wrongPiece'
                        ? '3 6'
                        : undefined;

                  return (
                    <g key={`eb-${diff.kind}-${diff.square}`} data-eboard-diff={diff.kind}>
                      {diff.kind === 'extra' && (
                        <rect
                          x={x + 6}
                          y={y + 6}
                          width={88}
                          height={88}
                          rx={4}
                          fill="url(#eboard-extra-hatch)"
                        />
                      )}
                      <rect
                        x={x + 6}
                        y={y + 6}
                        width={88}
                        height={88}
                        rx={4}
                        fill="none"
                        stroke="#141312"
                        strokeWidth={6}
                        strokeDasharray={dashArray}
                      />
                      <rect
                        x={x + 6}
                        y={y + 6}
                        width={88}
                        height={88}
                        rx={4}
                        fill="none"
                        stroke={color}
                        strokeWidth={3}
                        strokeDasharray={dashArray}
                      />
                      <g transform={`translate(${x + 83}, ${y + 17})`}>
                        <circle r={11} fill="#141312" stroke={color} strokeWidth={2} />
                        <text
                          x={0}
                          y={4.5}
                          textAnchor="middle"
                          fill={color}
                          fontSize={14}
                          fontWeight={800}
                          fontFamily="JetBrains Mono, Consolas, monospace"
                        >
                          {glyph}
                        </text>
                      </g>
                    </g>
                  );
                })}

                {eboardEngineMove && (() => {
                  const fromCoord = squareToVisualCoords(eboardEngineMove.from, flipped);
                  const toCoord = squareToVisualCoords(eboardEngineMove.to, flipped);
                  if (!fromCoord || !toCoord) return null;
                  const fx = fromCoord.col * 100;
                  const fy = fromCoord.row * 100;
                  const tx = toCoord.col * 100;
                  const ty = toCoord.row * 100;
                  const x1 = fx + 50;
                  const y1 = fy + 50;
                  const x2 = tx + 50;
                  const y2 = ty + 50;
                  const dx = x2 - x1;
                  const dy = y2 - y1;
                  const len = Math.max(1, Math.hypot(dx, dy));
                  const ux = dx / len;
                  const uy = dy / len;
                  const sx = x1 + ux * 18;
                  const sy = y1 + uy * 18;
                  const tipX = x2 - ux * 16;
                  const tipY = y2 - uy * 16;
                  const shaftEndX = tipX - ux * 20;
                  const shaftEndY = tipY - uy * 20;
                  const leftX = shaftEndX - uy * 10;
                  const leftY = shaftEndY + ux * 10;
                  const rightX = shaftEndX + uy * 10;
                  const rightY = shaftEndY - ux * 10;
                  const bracketLen = 18;
                  const fromCorners = [
                    `M${fx + 8},${fy + 8 + bracketLen} L${fx + 8},${fy + 8} L${fx + 8 + bracketLen},${fy + 8}`,
                    `M${fx + 92 - bracketLen},${fy + 8} L${fx + 92},${fy + 8} L${fx + 92},${fy + 8 + bracketLen}`,
                    `M${fx + 8},${fy + 92 - bracketLen} L${fx + 8},${fy + 92} L${fx + 8 + bracketLen},${fy + 92}`,
                    `M${fx + 92 - bracketLen},${fy + 92} L${fx + 92},${fy + 92} L${fx + 92},${fy + 92 - bracketLen}`,
                  ];

                  return (
                    <g
                      key={`${eboardEngineMove.from}-${eboardEngineMove.to}`}
                      data-eboard-engine-move={`${eboardEngineMove.from}${eboardEngineMove.to}`}
                      style={{
                        opacity: eboardEngineFadeActive ? 0.55 : 1,
                        transition: eboardPrefersReducedMotion ? 'none' : 'opacity 220ms ease-out',
                      }}
                    >
                      {fromCorners.map((d, idx) => (
                        <g key={idx}>
                          <path d={d} fill="none" stroke="#141312" strokeWidth={6} strokeLinecap="round" />
                          <path d={d} fill="none" stroke="#56B4E9" strokeWidth={3} strokeLinecap="round" />
                        </g>
                      ))}
                      <circle cx={x2} cy={y2} r={34} fill="none" stroke="#141312" strokeWidth={6.5} />
                      <circle cx={x2} cy={y2} r={34} fill="none" stroke="#0072B2" strokeWidth={3.5} />
                      <circle cx={x2} cy={y2} r={27} fill="none" stroke="#56B4E9" strokeWidth={1.8} />
                      <line
                        x1={sx}
                        y1={sy}
                        x2={shaftEndX}
                        y2={shaftEndY}
                        stroke="#141312"
                        strokeWidth={13}
                        strokeLinecap="round"
                      />
                      <line
                        x1={sx}
                        y1={sy}
                        x2={shaftEndX}
                        y2={shaftEndY}
                        stroke="#0072B2"
                        strokeWidth={8}
                        strokeLinecap="round"
                      />
                      <polygon
                        points={`${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`}
                        fill="#56B4E9"
                        stroke="#141312"
                        strokeWidth={2.5}
                        strokeLinejoin="round"
                      />
                    </g>
                  );
                })()}
              </svg>
            )}

          {/* Promotion Chooser Overlay */}
          {pendingPromotion && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'nl' ? 'Kies promotiestuk' : 'Choose promotion piece'}
              onClick={() => {
                onEBoardCancelPendingPromotion?.();
                setPendingPromotion(null);
              }}
            >
              <div
                className="flex items-center gap-2 rounded-[var(--sh-radius-card,4px)] border border-[color:var(--sh-accent-text,var(--shamata-accent,#C99A5B))] bg-[var(--sh-bg-surface)] p-2.5 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                {(
                  [
                    { role: 'queen' as PieceRole, num: '1', letter: 'Q' },
                    { role: 'rook' as PieceRole, num: '2', letter: 'R' },
                    { role: 'knight' as PieceRole, num: '3', letter: 'N' },
                    { role: 'bishop' as PieceRole, num: '4', letter: 'B' },
                  ]
                ).map(({ role, num, letter }, idx) => {
                  const roleLabel =
                    lang === 'nl'
                      ? { queen: 'Dame', rook: 'Toren', knight: 'Paard', bishop: 'Loper', king: 'Koning', pawn: 'Pion' }[role]
                      : { queen: 'Queen', rook: 'Rook', knight: 'Knight', bishop: 'Bishop', king: 'King', pawn: 'Pawn' }[role];
                  return (
                    <button
                      key={role}
                      ref={(el) => {
                        promoBtnRefs.current[idx] = el;
                      }}
                      type="button"
                      aria-label={`${roleLabel} (${num} / ${letter})`}
                      title={`${roleLabel} (${num} / ${letter})`}
                      onClick={() => {
                        onPlayMove(pendingPromotion.from, pendingPromotion.to, role);
                        setPendingPromotion(null);
                      }}
                      className="relative flex h-14 w-14 flex-col items-center justify-center rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] transition hover:border-sh-accent hover:bg-[var(--sh-bg-panel)]"
                    >
                      <ChessPieceSvg
                        color={pendingPromotion.color}
                        role={role}
                        set={pieceSet}
                        className="h-10 w-10"
                      />
                      <span className="absolute right-0.5 bottom-0.5 rounded bg-[var(--sh-bg-panel)] px-1 font-mono text-[8.5px] font-semibold text-[var(--sh-text-muted)]">
                        {num}/{letter}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        {coordsPlacement === 'outside' && (
          <>
            <div
              className="pointer-events-none absolute top-0 bottom-0 -left-3.5 flex flex-col justify-around font-mono text-[9.5px] font-semibold text-[var(--sh-text-muted)]"
              style={{ height: boardSize }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7].map((visualRow) => (
                <span key={visualRow} className="leading-none">
                  {flipped ? visualRow + 1 : 8 - visualRow}
                </span>
              ))}
            </div>
            <div
              className="pointer-events-none mt-0.5 flex justify-around font-mono text-[9.5px] font-semibold text-[var(--sh-text-muted)]"
              style={{ width: boardSize }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7].map((visualCol) => (
                <span key={visualCol} className="leading-none">
                  {FILES[flipped ? 7 - visualCol : visualCol]}
                </span>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );

  const hasSparringClocks = Boolean(
    playSession?.timeControl &&
      (Number.isFinite(playSession.whiteTimeMs) || Number.isFinite(playSession.blackTimeMs))
  );
  const hasLiveClocks = Boolean(!hasSparringClocks && (liveClocks?.white || liveClocks?.black));
  const hasHiddenClocks = hasSparringClocks || hasLiveClocks;
  const effectiveShowPlayerStrips = broadcastPresentationActive || showBoardPlayerStrips;
  const effectiveShowTransportBar = !broadcastPresentationActive && showBoardTransportBar;
  const showFloatingLeftPills =
    effectiveBarLayout !== 'hidden' &&
    !effectiveShowTransportBar &&
    !broadcastPresentationActive &&
    Boolean(clearRefutationPill || boardLockReason);
  const showFloatingClocks =
    effectiveBarLayout !== 'hidden' && !effectiveShowPlayerStrips && hasHiddenClocks;

  const renderFloatingClocks = () => (
    <>
      {hasSparringClocks &&
        (['w', 'b'] as const).map((side) => {
          const ms = side === 'w' ? playSession!.whiteTimeMs : playSession!.blackTimeMs;
          if (!Number.isFinite(ms)) return null;
          const active = playSession!.status === 'playing' && turn === side;
          return (
            <div
              key={side}
              data-testid={`hidden-clock-${side}`}
              className={`pointer-events-none inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-0.5 font-mono text-[12px] font-semibold tracking-wider tabular-nums shadow-sm transition-colors ${
                active
                  ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                  : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)]'
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full border border-[var(--sh-border-strong)] ${
                  side === 'w' ? 'bg-[#F2ECE1]' : 'bg-[#282320]'
                }`}
              />
              <span>{formatClockMs(ms)}</span>
            </div>
          );
        })}

      {!hasSparringClocks &&
        liveClocks &&
        (['w', 'b'] as const).map((side) => {
          const text = side === 'w' ? liveClocks.white : liveClocks.black;
          if (!text) return null;
          const active = liveClocks.activeTurn === side;
          const isFlagged = liveClocks.flagFallen === side;
          return (
            <div
              key={side}
              data-testid={`live-clock-${side}`}
              className={`pointer-events-none inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-0.5 font-mono text-[12px] font-semibold tracking-wider tabular-nums shadow-sm transition-colors ${
                isFlagged
                  ? 'border-[var(--sh-status-danger)] bg-[var(--sh-status-danger-bg)] text-[var(--sh-status-danger)]'
                  : active
                    ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                    : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)]'
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full border border-[var(--sh-border-strong)] ${
                  side === 'w' ? 'bg-[#F2ECE1]' : 'bg-[#282320]'
                }`}
              />
              <span>{text}</span>
              {isFlagged && (
                <span data-testid={`live-clock-flag-${side}`} className="text-[9.5px] font-bold">
                  FLAG
                </span>
              )}
            </div>
          );
        })}
    </>
  );

  const squarePx = boardSize / 8;
  const draggedPiecePx = Math.round(squarePx * 0.94);

  const outerContainerClass =
    effectiveBarLayout === 'side_rail'
      ? 'relative flex h-full w-full flex-row items-center justify-center gap-3 bg-[var(--sh-bg-subtle)] px-3 py-2 select-none'
      : effectiveBarLayout === 'hidden'
        ? 'relative flex h-full w-full flex-col items-center justify-center bg-[var(--sh-bg-subtle)] px-3 py-2 select-none'
        : `relative flex h-full w-full flex-col items-center justify-between bg-[var(--sh-bg-subtle)] px-3 ${
            broadcastPresentationActive ? 'py-1.5' : 'py-2'
          } select-none`;

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      data-board-bar-layout={effectiveBarLayout}
      data-broadcast-presentation={broadcastPresentationActive ? 'true' : undefined}
      className={outerContainerClass}
    >
      {(effectiveBarLayout !== 'hidden' &&
        (showExitFocusPill || showFloatingLeftPills || showFloatingClocks)) && (
        <div className="pointer-events-none absolute inset-x-2 top-1.5 z-40 flex flex-wrap items-start justify-between gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {showFloatingLeftPills && clearRefutationPill && (
              <div className="pointer-events-auto">{clearRefutationPill}</div>
            )}
            {showFloatingLeftPills && boardLockReason && (
              <span
                data-testid="board-lock-pill"
                aria-live="polite"
                title={boardLockReason}
                className="inline-flex min-w-0 max-w-[260px] items-center gap-1.5 truncate rounded-full border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-[var(--sh-accent-text)] shadow-sm"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sh-accent-text)]" />
                <span className="min-w-0 truncate whitespace-nowrap">{boardLockReason}</span>
              </span>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            {showFloatingClocks && renderFloatingClocks()}
            {showExitFocusPill && (
              <div className="pointer-events-auto">{renderExitFocusPill()}</div>
            )}
          </div>
        </div>
      )}

      {effectiveBarLayout === 'stacked' && (
        <>
          {/* Top Player Strip */}
          {effectiveShowPlayerStrips && (
            <div className="flex w-full flex-col items-center">{renderPlayerStrip(topColor, false)}</div>
          )}

          <div className="my-auto flex items-center justify-center">{centerStage}</div>

          {/* Bottom Player Strip + Optional Inline Action Bar (40px Eerst Jouw Plan / FSRS) + Transport Bar */}
          {(effectiveShowPlayerStrips || effectiveShowTransportBar || extraBottomBar || (broadcastPresentationActive && clearRefutationPill)) && (
            <div className="flex w-full flex-col items-center gap-1">
              {effectiveShowPlayerStrips && renderPlayerStrip(bottomColor, false)}
              {extraBottomBar && (
                <div className="flex w-full justify-center" style={{ maxWidth: stripWidth }}>
                  {extraBottomBar}
                </div>
              )}

              {broadcastPresentationActive ? (
                clearRefutationPill ? (
                  <div className="flex items-center justify-center pt-0.5" style={{ width: stripWidth }}>
                    {clearRefutationPill}
                  </div>
                ) : null
              ) : effectiveShowTransportBar ? (
                isNarrowFooter ? (
                  <div
                    className="relative flex min-w-0 max-w-full flex-col gap-1 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-2 py-1"
                    style={{ width: stripWidth }}
                  >
                    <div className="flex w-full min-w-0 items-center border-b border-[var(--sh-border-subtle)] pb-1">
                      {footerStatusContent}
                    </div>
                    <div className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-between gap-x-1 gap-y-1">
                      {footerTransportControls}
                      {footerStudyTools}
                    </div>
                  </div>
                ) : (
                  <div
                    className="relative flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-2.5 py-1"
                    style={{ width: stripWidth }}
                  >
                    {footerStatusContent}
                    {footerTransportControls}
                    {footerStudyTools}
                  </div>
                )
              ) : null}
            </div>
          )}
        </>
      )}

      {effectiveBarLayout === 'side_rail' && (
        <>
          <div className="my-auto flex flex-col items-center justify-center gap-1.5">
            {centerStage}
            {extraBottomBar && (
              <div className="flex w-full justify-center" style={{ maxWidth: stripWidth }}>
                {extraBottomBar}
              </div>
            )}
          </div>
          <aside
            data-testid="board-side-rail"
            style={{ width: sideRailWidth, maxHeight: boardSize }}
            className="flex min-h-0 shrink-0 flex-col justify-between gap-2 overflow-y-auto"
          >
            {effectiveShowPlayerStrips && renderPlayerStrip(topColor, true)}

            {effectiveShowTransportBar && (
              <div className="flex w-full min-w-0 flex-col gap-1.5 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-2">
                <div className="flex w-full min-w-0 items-center border-b border-[var(--sh-border-subtle)] pb-1.5">
                  {footerStatusContent}
                </div>
                <div className="flex w-full justify-center">{footerTransportControls}</div>
                <div className="flex w-full justify-center">{footerStudyTools}</div>
              </div>
            )}

            {effectiveShowPlayerStrips && renderPlayerStrip(bottomColor, true)}
          </aside>
        </>
      )}

      {effectiveBarLayout === 'hidden' && (
        <>
          {(clearRefutationPill || boardLockReason || hasHiddenClocks || showExitFocusPill) && (
            <div
              data-testid="board-hidden-overlays"
              className="pointer-events-none absolute inset-x-2 top-1.5 z-20 flex flex-wrap items-start justify-between gap-1.5"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                {clearRefutationPill && (
                  <div className="pointer-events-auto">{clearRefutationPill}</div>
                )}
                {boardLockReason && (
                  <span
                    data-testid="board-lock-pill"
                    aria-live="polite"
                    title={boardLockReason}
                    className="inline-flex min-w-0 max-w-[260px] items-center gap-1.5 truncate rounded-full border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-[var(--sh-accent-text)] shadow-sm"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sh-accent-text)]" />
                    <span className="min-w-0 truncate whitespace-nowrap">{boardLockReason}</span>
                  </span>
                )}
              </div>

              {(hasHiddenClocks || showExitFocusPill) && (
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                  {hasSparringClocks &&
                    (['w', 'b'] as const).map((side) => {
                      const ms =
                        side === 'w' ? playSession!.whiteTimeMs : playSession!.blackTimeMs;
                      if (!Number.isFinite(ms)) return null;
                      const active = playSession!.status === 'playing' && turn === side;
                      return (
                        <div
                          key={side}
                          data-testid={`hidden-clock-${side}`}
                          className={`pointer-events-none inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-0.5 font-mono text-[12px] font-semibold tracking-wider tabular-nums shadow-sm transition-colors ${
                            active
                              ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                              : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)]'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full border border-[var(--sh-border-strong)] ${
                              side === 'w' ? 'bg-[#F2ECE1]' : 'bg-[#282320]'
                            }`}
                          />
                          <span>{formatClockMs(ms)}</span>
                        </div>
                      );
                    })}

                  {!hasSparringClocks &&
                    liveClocks &&
                    (['w', 'b'] as const).map((side) => {
                      const text = side === 'w' ? liveClocks.white : liveClocks.black;
                      if (!text) return null;
                      const active = liveClocks.activeTurn === side;
                      const isFlagged = liveClocks.flagFallen === side;
                      return (
                        <div
                          key={side}
                          data-testid={`live-clock-${side}`}
                          className={`pointer-events-none inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-0.5 font-mono text-[12px] font-semibold tracking-wider tabular-nums shadow-sm transition-colors ${
                            isFlagged
                              ? 'border-[var(--sh-status-danger)] bg-[var(--sh-status-danger-bg)] text-[var(--sh-status-danger)]'
                              : active
                                ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                                : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)]'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full border border-[var(--sh-border-strong)] ${
                              side === 'w' ? 'bg-[#F2ECE1]' : 'bg-[#282320]'
                            }`}
                          />
                          <span>{text}</span>
                          {isFlagged && (
                            <span data-testid={`live-clock-flag-${side}`} className="text-[9.5px] font-bold">
                              FLAG
                            </span>
                          )}
                        </div>
                      );
                    })}

                  {showExitFocusPill && (
                    <div className="pointer-events-auto">{renderExitFocusPill()}</div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="my-auto flex flex-col items-center justify-center gap-1.5">
            {centerStage}
            {extraBottomBar && (
              <div className="flex w-full justify-center" style={{ maxWidth: stripWidth }}>
                {extraBottomBar}
              </div>
            )}
          </div>
        </>
      )}

      {/* Portaled Appearance Menu (immune to Dockview overflow:hidden and Side-Rail <aside>) */}
      {showAppearanceMenu &&
        appearanceMenuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={appearanceMenuRef}
            style={{
              left: appearanceMenuPos.left,
              ...(appearanceMenuPos.bottom !== undefined
                ? { bottom: appearanceMenuPos.bottom }
                : { top: appearanceMenuPos.top }),
              maxHeight: appearanceMenuPos.maxHeight,
            }}
            className="fixed z-50 w-72 max-h-[calc(100vh-16px)] overflow-y-auto rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-[var(--sh-accent-text)] uppercase">
                {t(lang, 'studioAppearance')}
              </span>
              <button
                type="button"
                onClick={() => setShowAppearanceMenu(false)}
                className="text-xs text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]"
              >
                {t(lang, 'close')}
              </button>
            </div>

            {onChangeBoardBarMode && (
              <div className="mb-2.5 border-b border-[var(--sh-border-subtle)] pb-2.5">
                <div className="mb-1.5 text-[11px] font-medium text-[var(--sh-text-muted)]">
                  {t(lang, 'boardBarsSection')}
                </div>
                <div
                  role="group"
                  aria-label={t(lang, 'boardBarsSection')}
                  className="grid grid-cols-4 gap-1"
                >
                  {(
                    [
                      {
                        id: 'auto' as const,
                        label: t(lang, 'boardBarAuto'),
                        title: t(lang, 'boardBarAutoTooltip'),
                      },
                      {
                        id: 'stacked' as const,
                        label: t(lang, 'boardBarStacked'),
                        title: t(lang, 'boardBarStackedTooltip'),
                      },
                      {
                        id: 'side_rail' as const,
                        label: t(lang, 'boardBarSideRail'),
                        title: t(lang, 'boardBarSideRailTooltip'),
                      },
                      {
                        id: 'hidden' as const,
                        label: t(lang, 'boardBarHidden'),
                        title: t(lang, 'boardBarHiddenTooltip'),
                      },
                    ] as const
                  ).map((opt) => {
                    const active = boardBarMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`appearance-board-bar-mode-${opt.id}`}
                        aria-pressed={active}
                        title={opt.title}
                        onClick={() => onChangeBoardBarMode(opt.id)}
                        className={`truncate whitespace-nowrap rounded-[2px] border px-1.5 py-1 text-[10.5px] font-medium transition ${
                          active
                            ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)] hover:text-[var(--sh-text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {(onToggleBoardPlayerStrips || onToggleBoardTransportBar) && (
                  <div
                    className={`mt-1.5 grid grid-cols-2 gap-1 ${
                      boardBarMode === 'hidden' ? 'pointer-events-none opacity-45' : ''
                    }`}
                  >
                    {onToggleBoardPlayerStrips && (
                      <button
                        type="button"
                        data-testid="appearance-toggle-player-strips"
                        aria-pressed={showBoardPlayerStrips}
                        onClick={onToggleBoardPlayerStrips}
                        className={`flex items-center justify-between rounded-[2px] border px-2 py-1 text-[10.5px] font-medium transition ${
                          showBoardPlayerStrips
                            ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
                        }`}
                      >
                        <span className="truncate">{t(lang, 'boardShowPlayerStrips')}</span>
                        <span className="ml-1 font-mono text-[10px]">
                          {showBoardPlayerStrips ? '✓' : '—'}
                        </span>
                      </button>
                    )}
                    {onToggleBoardTransportBar && (
                      <button
                        type="button"
                        data-testid="appearance-toggle-transport-bar"
                        aria-pressed={showBoardTransportBar}
                        onClick={onToggleBoardTransportBar}
                        className={`flex items-center justify-between rounded-[2px] border px-2 py-1 text-[10.5px] font-medium transition ${
                          showBoardTransportBar
                            ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
                        }`}
                      >
                        <span className="truncate">{t(lang, 'boardShowTransportBar')}</span>
                        <span className="ml-1 font-mono text-[10px]">
                          {showBoardTransportBar ? '✓' : '—'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="mb-2.5">
              <div className="mb-1.5 text-[11px] font-medium text-[var(--sh-text-muted)]">
                {t(lang, 'interfaceTheme')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'dark' as const, label: lang === 'nl' ? 'Donker Warm' : 'Dark Warm' },
                    { id: 'dark_cool' as const, label: lang === 'nl' ? 'Donker Koel' : 'Dark Cool' },
                    { id: 'light' as const, label: lang === 'nl' ? 'Licht Warm' : 'Light Warm' },
                    { id: 'light_cool' as const, label: lang === 'nl' ? 'Licht Koel' : 'Light Cool' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeUiTheme(opt.id)}
                    className={`rounded border px-2 py-1 text-[11.5px] font-medium transition ${
                      uiTheme === opt.id
                        ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                        : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-2.5">
              <div className="mb-1.5 text-[11px] font-medium text-[var(--sh-text-muted)]">
                {t(lang, 'chessPieces')}
              </div>
              <div className="space-y-1">
                {PIECE_SETS.map((ps) => (
                  <button
                    key={ps.id}
                    type="button"
                    onClick={() => {
                      onChangePieceSet(ps.id);
                      if (ps.id === 'custom_tint' && onOpenThemeStudio) {
                        setShowAppearanceMenu(false);
                        onOpenThemeStudio();
                      }
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-md border px-2 py-1.5 text-left transition ${
                      pieceSet === ps.id
                        ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)]'
                        : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] hover:border-[var(--sh-border-strong)]'
                    }`}
                  >
                    <div className="flex shrink-0 items-center">
                      <ChessPieceSvg
                        color="w"
                        role="knight"
                        set={ps.id}
                        className="h-6 w-6"
                      />
                      <ChessPieceSvg
                        color="b"
                        role="queen"
                        set={ps.id}
                        className="-ml-1.5 h-6 w-6"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[var(--sh-text-primary)]">
                        {lang === 'nl' ? ps.nameNl : ps.name}
                      </div>
                      <div className="truncate text-[10px] text-[var(--sh-text-muted)]">
                        {lang === 'nl' ? ps.subtitleNl : ps.subtitle}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-2.5">
              <div className="mb-1.5 text-[11px] font-medium text-[var(--sh-text-muted)]">
                {t(lang, 'boardTheme')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {Object.values(BOARD_THEMES).map((bt) => (
                  <button
                    key={bt.id}
                    type="button"
                    onClick={() => {
                      onChangeBoardTheme(bt.id);
                      if (bt.id === 'custom' && onOpenThemeStudio) {
                        setShowAppearanceMenu(false);
                        onOpenThemeStudio();
                      }
                    }}
                    className={`flex items-center gap-2 rounded border px-2 py-1.5 text-left text-[11.5px] transition ${
                      boardTheme === bt.id
                        ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                        : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
                    }`}
                  >
                    <span className="grid h-4 w-4 shrink-0 grid-cols-2 overflow-hidden rounded-[2px] border border-black/30">
                      <span style={{ backgroundColor: bt.light }} />
                      <span style={{ backgroundColor: bt.dark }} />
                      <span style={{ backgroundColor: bt.dark }} />
                      <span style={{ backgroundColor: bt.light }} />
                    </span>
                    <span className="truncate">{lang === 'nl' ? bt.nameNl : bt.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between border-t border-[var(--sh-border-subtle)] pt-2 text-[11.5px] text-[var(--sh-text-secondary)]">
              <span>{t(lang, 'showArrowsOnBoard')}</span>
              <input
                type="checkbox"
                checked={showEngineArrows}
                onChange={onToggleEngineArrows}
                className="accent-[var(--shamata-accent)]"
              />
            </label>
            {onToggleMoveBadge && (
              <label className="mt-1.5 flex cursor-pointer items-center justify-between text-[11.5px] text-[var(--sh-text-secondary)]">
                <span>{t(lang, 'boardBadgeToggle')}</span>
                <input
                  data-testid="board-toggle-move-badge"
                  type="checkbox"
                  checked={Boolean(showMoveBadge)}
                  onChange={onToggleMoveBadge}
                  className="accent-[var(--shamata-accent)]"
                />
              </label>
            )}
            {onOpenThemeStudio && (
              <button
                type="button"
                onClick={() => {
                  setShowAppearanceMenu(false);
                  onOpenThemeStudio();
                }}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] py-1.5 text-[11px] font-medium text-[var(--sh-accent-text)] hover:border-[var(--sh-accent-text)]"
              >
                <Palette className="h-3.5 w-3.5" />
                <span>
                  {lang === 'nl'
                    ? 'Eigen Thema & Kleuren Studio...'
                    : 'Custom Theme & Color Studio...'}
                </span>
              </button>
            )}
          </div>,
          document.body
        )}

      {/* Viewport-Portal Dragged Piece: 100% immune to Dockview transform/contain offset! */}
      {dragging &&
        dragging.moved &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pointer-events-none fixed top-0 left-0 z-[9999]"
            style={{
              width: draggedPiecePx,
              height: draggedPiecePx,
              transform: `translate3d(${dragging.x - draggedPiecePx / 2}px, ${dragging.y - draggedPiecePx / 2}px, 0) scale(1.12)`,
              willChange: 'transform',
            }}
          >
            <ChessPieceSvg
              color={dragging.color}
              role={dragging.role}
              set={pieceSet}
              elevated
              className="h-full w-full"
            />
          </div>,
          document.body
        )}
    </div>
  );
};
