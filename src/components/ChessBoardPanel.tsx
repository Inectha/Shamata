import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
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
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { deriveRefutationSanMoves } from '../core/refutationArrows';
import type {
  BoardArrow,
  BoardFrameStyleId,
  BoardTextureId,
  BoardThemeId,
  CoordsPlacementId,
  LanguageId,
  LegalMoveStyleId,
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
  liveClocks?: { white?: string; black?: string; activeTurn?: PieceColor } | null;
  refutationArrows?: BoardArrow[];
  refutationSanMoves?: string[];
  onClearRefutationArrows?: () => void;
  broadcastPresentationActive?: boolean;
  canInteractMove?: boolean;
  boardLockReason?: string | null;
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
  canInteractMove = true,
  boardLockReason = null,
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
  const [boardSize, setBoardSize] = useState(520);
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

  const theme = BOARD_THEMES[boardTheme] ?? BOARD_THEMES.walnut;
  const turn = getTurnFromFen(fen);
  const pieces = useMemo(() => getBoardPieces(fen), [fen]);
  const pieceBySquare = useMemo(() => new Map(pieces.map((p) => [p.square, p])), [pieces]);
  const checkedKingSquare = useMemo(() => getCheckedKingSquare(fen), [fen]);
  const material = useMemo(() => getMaterialSummary(fen), [fen]);

  const effectiveShowEvalBar = showEvalBar && !blindCalcMode;
  const effectiveShowEngineArrows = showEngineArrows && !blindCalcMode;

  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
    setDragging(null);
  }, [fen]);

  useEffect(() => {
    if (!pendingPromotion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPendingPromotion(null);
        return;
      }
      const key = e.key.toLowerCase();
      const roleMap: Record<string, PieceRole> = {
        q: 'queen',
        r: 'rook',
        n: 'knight',
        b: 'bishop',
      };
      if (roleMap[key]) {
        e.preventDefault();
        onPlayMove(pendingPromotion.from, pendingPromotion.to, roleMap[key]);
        setPendingPromotion(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingPromotion, onPlayMove]);

  // Measure panel space to keep board perfectly square & centered
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const evalBarW = effectiveShowEvalBar ? 36 : 0;
    const extraW = evalBarW + (coordsPlacement === 'outside' ? 14 : 0);
    const extraCoordsH = coordsPlacement === 'outside' ? 12 : 0;
    const verticalReserve = broadcastPresentationActive ? 116 : 130;
    const narrowVerticalReserve = broadcastPresentationActive ? 124 : 160;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        const availW = Math.max(248, width - 28 - extraW);
        const singleRowAvailH = Math.max(248, height - verticalReserve - extraCoordsH);
        const tentativeSize = Math.max(
          248,
          Math.floor(Math.min(availW, singleRowAvailH) / 8) * 8
        );
        const isNarrowFooter = tentativeSize + evalBarW < 500;
        const availH = isNarrowFooter
          ? Math.max(248, height - narrowVerticalReserve - extraCoordsH)
          : singleRowAvailH;
        const size = Math.floor(Math.min(availW, availH) / 8) * 8;
        setBoardSize(Math.max(248, size));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [effectiveShowEvalBar, coordsPlacement, broadcastPresentationActive]);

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
    !blindCalcMode && Array.isArray(refutationArrows) && refutationArrows.length > 0;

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

    if (threatArrow && !blindCalcMode) {
      list.push({ ...threatArrow, offsetPx: 0, kind: 'threat' });
    }

    if (hintArrow) {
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
    blindCalcMode,
    hintArrow,
    userArrows,
    rightDragFrom,
    rightDragCurrent,
  ]);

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
    return sans.join(' ');
  }, [hasActiveRefutation, refutationSanMoves, fen, refutationArrows]);

  const renderSvgArrow = (
    arrow: BoardArrow & { offsetPx?: number; kind?: string },
    key: string,
    forceDashed = false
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
    const headLen = strokeW * 2.35;
    const headWidth = strokeW * 2.0;
    const startInset = 20;
    const endInset = 14;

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
        {arrow.label && (
          <g>
            <circle
              cx={sx + ux * 18}
              cy={sy + uy * 18}
              r={12}
              fill="var(--sh-bg-panel)"
              stroke={arrow.color}
              strokeWidth={2}
            />
            <text
              x={sx + ux * 18}
              y={sy + uy * 18 + 4.5}
              textAnchor="middle"
              fill="var(--sh-text-primary)"
              fontSize={14}
              fontWeight={700}
              fontFamily="JetBrains Mono, Consolas, monospace"
            >
              {arrow.label}
            </text>
          </g>
        )}
      </g>
    );
  };

  const whiteBarPct = evalToWhiteBarPercent(evalCp, evalMate);
  const evalText = formatEval(evalCp, evalMate);
  const topColor: PieceColor = flipped ? 'w' : 'b';
  const bottomColor: PieceColor = flipped ? 'b' : 'w';
  const stripWidth = effectiveShowEvalBar ? boardSize + 36 : boardSize;
  const isNarrowFooter = stripWidth < 500;
  const footerIconBtnPad = isNarrowFooter ? 'p-1' : 'p-1.5';

  const renderPlayerStrip = (side: PieceColor) => {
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
    const liveClockText =
      !playSession?.timeControl && liveClocks
        ? isWhite
          ? liveClocks.white
          : liveClocks.black
        : undefined;
    const isLiveClockActive = Boolean(liveClockText && liveClocks?.activeTurn === side);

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
                ? 'border-[#C99A5B]/60 bg-[#F2ECE1]'
                : 'border-[#787067] bg-[#282320]'
            } ${isTurn ? 'ring-2 ring-[#C99A5B]/60' : 'opacity-70'}`}
          />
          <span
            className={
              broadcastPresentationActive
                ? 'min-w-0 truncate text-[15px] sm:text-[16px] font-semibold tracking-tight text-[var(--sh-text-primary)]'
                : 'min-w-0 truncate text-[13px] font-medium tracking-tight text-[#ECE7DF]'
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
                  : 'shrink-0 rounded bg-[#262421] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#9A938A]'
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
              <span className="ml-1 shrink-0 font-mono text-[11px] font-medium tabular-nums text-[#C99A5B]">
                +{adv}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {playSession && playSession.timeControl && clockMs !== null ? (
            <div
              className={
                broadcastPresentationActive
                  ? `rounded-md border px-3 py-1 font-mono text-[15px] font-bold tracking-wider tabular-nums transition-colors ${
                      isTurn && playSession.status === 'playing'
                        ? 'border-[#E8BE82] bg-[#F5EFE6] text-[#161514] shadow-sm'
                        : 'border-[#453F38] bg-[#181715] text-[#ECE7DF]'
                    }`
                  : `rounded border px-2.5 py-0.5 font-mono text-[13px] font-semibold tracking-wider tabular-nums transition-colors ${
                      isTurn && playSession.status === 'playing'
                        ? 'border-[#C99A5B]/70 bg-[#2A231B] text-[#F5EFE6]'
                        : 'border-[#2E2B28] bg-[#1A1917] text-[#8E877E]'
                    }`
              }
            >
              {formatClockMs(clockMs)}
            </div>
          ) : (
            liveClockText && (
              <div
                data-testid={`live-clock-${side}`}
                className={
                  broadcastPresentationActive
                    ? `rounded-md border px-3 py-1 font-mono text-[15px] font-bold tracking-wider tabular-nums transition-colors ${
                        isLiveClockActive
                          ? 'border-[#E8BE82] bg-[#F5EFE6] text-[#161514] shadow-sm'
                          : 'border-[#453F38] bg-[#181715] text-[#ECE7DF]'
                      }`
                    : `rounded border px-2.5 py-0.5 font-mono text-[13px] font-semibold tracking-wider tabular-nums transition-colors ${
                        isLiveClockActive
                          ? 'border-[#C99A5B]/70 bg-[#2A231B] text-[#F5EFE6]'
                          : 'border-[#2E2B28] bg-[#1A1917] text-[#8E877E]'
                      }`
                }
              >
                {liveClockText}
              </div>
            )
          )}
        </div>
      </div>
    );
  };

  const squarePx = boardSize / 8;
  const draggedPiecePx = Math.round(squarePx * 0.94);

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      data-broadcast-presentation={broadcastPresentationActive ? 'true' : undefined}
      className={`relative flex h-full w-full flex-col items-center justify-between bg-[#161514] px-3 ${
        broadcastPresentationActive ? 'py-1.5' : 'py-2'
      } select-none`}
    >
      {/* Top Player Strip */}
      <div className="flex w-full flex-col items-center">{renderPlayerStrip(topColor)}</div>

      {/* Center Stage: Eval Bar + Board */}
      <div className="flex items-center gap-2.5">
        {effectiveShowEvalBar && (
          <div
            data-eval-bar="true"
            className="relative flex w-[26px] flex-col overflow-hidden rounded-[4px] border border-[#2E2B28] bg-[#23201D] shadow-inner"
            style={{ height: boardSize }}
            title={`Evaluatie: ${evalText}${
              wdl
                ? ` | W ${(wdl[0] / 10).toFixed(0)}% · D ${(wdl[1] / 10).toFixed(0)}% · L ${(wdl[2] / 10).toFixed(0)}%`
                : ''
            }`}
          >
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
            <div className="pointer-events-none absolute top-1/2 left-0 right-0 h-[1px] bg-[#C99A5B]/50" />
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
                        className="pointer-events-none absolute inset-0 z-10"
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

                    {/* Piece SVG */}
                    {piece && !isHiddenDuringDrag && (
                      <div
                        className={
                          canInteractMove && piece.color === turn
                            ? 'cursor-grab active:cursor-grabbing'
                            : 'cursor-default'
                        }
                        style={{ width: `${pieceScale}%`, height: `${pieceScale}%` }}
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

          {/* Exclusive "Why not X?" Refutation Overlay Layer */}
          {hasActiveRefutation && (
            <svg
              data-testid="refutation-arrows-layer"
              viewBox="0 0 800 800"
              className="pointer-events-none absolute inset-0 z-10 h-full w-full"
            >
              {refutationArrowsToRender.map((arrow, idx) =>
                renderSvgArrow(arrow, `ref-${arrow.from}-${arrow.to}-${idx}`, true)
              )}
            </svg>
          )}

          {/* Promotion Chooser Overlay */}
          {pendingPromotion && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'nl' ? 'Kies promotiestuk' : 'Choose promotion piece'}
              onClick={() => setPendingPromotion(null)}
            >
              <div
                className="flex items-center gap-2 rounded-lg border border-[#C99A5B]/60 bg-[var(--sh-bg-surface)] p-2.5 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                {(['queen', 'rook', 'knight', 'bishop'] as PieceRole[]).map((role) => {
                  const roleLabel =
                    lang === 'nl'
                      ? { queen: 'Dame', rook: 'Toren', knight: 'Paard', bishop: 'Loper', king: 'Koning', pawn: 'Pion' }[role]
                      : { queen: 'Queen', rook: 'Rook', knight: 'Knight', bishop: 'Bishop', king: 'King', pawn: 'Pawn' }[role];
                  return (
                    <button
                      key={role}
                      type="button"
                      aria-label={roleLabel}
                      title={roleLabel}
                      onClick={() => {
                        onPlayMove(pendingPromotion.from, pendingPromotion.to, role);
                        setPendingPromotion(null);
                      }}
                      className="flex h-14 w-14 items-center justify-center rounded-md border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] transition hover:border-[#C99A5B] hover:bg-[var(--sh-bg-panel)]"
                    >
                      <ChessPieceSvg
                        color={pendingPromotion.color}
                        role={role}
                        set={pieceSet}
                        className="h-11 w-11"
                      />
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
                className="pointer-events-none absolute top-0 bottom-0 -left-3.5 flex flex-col justify-around font-mono text-[9.5px] font-semibold text-[#8E877E]"
                style={{ height: boardSize }}
              >
                {[0, 1, 2, 3, 4, 5, 6, 7].map((visualRow) => (
                  <span key={visualRow} className="leading-none">
                    {flipped ? visualRow + 1 : 8 - visualRow}
                  </span>
                ))}
              </div>
              <div
                className="pointer-events-none mt-0.5 flex justify-around font-mono text-[9.5px] font-semibold text-[#8E877E]"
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

      {/* Bottom Player Strip + Compact Studio Transport Bar */}
      <div className="flex w-full flex-col items-center gap-1">
        {renderPlayerStrip(bottomColor)}

        {(() => {
          const clearRefutationPill =
            hasActiveRefutation && onClearRefutationArrows ? (
              <button
                type="button"
                data-testid="clear-refutation-arrows"
                onClick={onClearRefutationArrows}
                title={t(lang, 'broadcastClearRefutation')}
                aria-label={t(lang, 'broadcastClearRefutation')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#743832] bg-[#2E1A19] px-2 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-[#F4B0AA] transition hover:bg-[#3A201E] broadcast-alert-critical"
              >
                <X className="h-3 w-3 shrink-0" />
                <span className="hidden sm:inline">{t(lang, 'broadcastRefutationLabel')}</span>
                {refutationSanPreview && (
                  <span
                    data-testid="refutation-san-preview"
                    className="max-w-[140px] truncate font-mono text-[10px] tabular-nums text-[#FCE0DC]"
                  >
                    {refutationSanPreview}
                  </span>
                )}
              </button>
            ) : null;

          if (broadcastPresentationActive) {
            return clearRefutationPill ? (
              <div className="flex items-center justify-center pt-0.5" style={{ width: stripWidth }}>
                {clearRefutationPill}
              </div>
            ) : null;
          }

          const footerStatusContent = (
            <div
              className={`flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden ${
                isNarrowFooter ? '' : 'pr-2'
              }`}
            >
              {clearRefutationPill}
              {boardLockReason ? (
                <span
                  data-testid="board-lock-pill"
                  aria-live="polite"
                  title={boardLockReason}
                  className="inline-flex min-w-0 max-w-full items-center gap-1.5 truncate rounded-full border border-[#C99A5B]/45 bg-[#2A231B] px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-[#E8BE82]"
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C99A5B]" />
                  <span className="min-w-0 truncate whitespace-nowrap">{boardLockReason}</span>
                </span>
              ) : opening ? (
                <>
                  <span className="shrink-0 whitespace-nowrap rounded bg-[#2B2620] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#C99A5B]">
                    {opening.eco}
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate whitespace-nowrap text-[11.5px] text-[#B5AEA4]"
                    title={opening.name}
                  >
                    {opening.name}
                  </span>
                </>
              ) : (
                <span
                  className="min-w-0 flex-1 truncate whitespace-nowrap text-[11.5px] text-[#7A746C]"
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
                onClick={onStepStart}
                title={lang === 'nl' ? 'Naar begin (Home)' : 'Go to start (Home)'}
                className={`rounded ${footerIconBtnPad} text-[#B5AEA4] transition hover:bg-[#2A2724] hover:text-[#F2ECE1]`}
              >
                <ChevronFirst className="h-4 w-4" />
              </button>
              <button
                onClick={onStepBack}
                title={lang === 'nl' ? 'Vorige zet (←)' : 'Previous move (←)'}
                className={`rounded ${footerIconBtnPad} text-[#B5AEA4] transition hover:bg-[#2A2724] hover:text-[#F2ECE1]`}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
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
                    ? 'bg-[#C99A5B]/20 text-[#E8BC81]'
                    : 'text-[#B5AEA4] hover:bg-[#2A2724] hover:text-[#F2ECE1]'
                }`}
              >
                {isAutoPlaying ? (
                  <StopCircle className="h-4 w-4" />
                ) : (
                  <PlayCircle className="h-4 w-4" />
                )}
              </button>
              <button
                onClick={onStepForward}
                title={lang === 'nl' ? 'Volgende zet (→)' : 'Next move (→)'}
                className={`rounded ${footerIconBtnPad} text-[#B5AEA4] transition hover:bg-[#2A2724] hover:text-[#F2ECE1]`}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                onClick={onStepEnd}
                title={lang === 'nl' ? 'Naar einde (End)' : 'Go to end (End)'}
                className={`rounded ${footerIconBtnPad} text-[#B5AEA4] transition hover:bg-[#2A2724] hover:text-[#F2ECE1]`}
              >
                <ChevronLast className="h-4 w-4" />
              </button>
            </div>
          );

          const footerStudyTools = (
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-0.5 sm:gap-1">
              <button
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
                    ? 'bg-[#C99A5B]/20 text-[#E5B879] ring-1 ring-[#C99A5B]/45'
                    : 'text-[#9A938A] hover:bg-[#2A2724] hover:text-[#ECE7DF]'
                }`}
              >
                {isAnalyzing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>

              <button
                onClick={onToggleThreat}
                title={lang === 'nl' ? 'Dreigingsanalyse / Null-move (T)' : 'Threat analysis / Null-move (T)'}
                className={`rounded ${footerIconBtnPad} transition ${
                  isThreatMode
                    ? 'bg-[#C85A53]/25 text-[#F09A94] ring-1 ring-[#C85A53]/50'
                    : 'text-[#9A938A] hover:bg-[#2A2724] hover:text-[#ECE7DF]'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={onToggleXRay}
                title={
                  lang === 'nl'
                    ? 'Stelling-Röntgen: veldcontrole & hangende stukken (X)'
                    : 'Position X-Ray: square control & hanging pieces (X)'
                }
                className={`rounded ${footerIconBtnPad} transition ${
                  showXRay
                    ? 'bg-[#6FA3B8]/25 text-[#9FD0E4] ring-1 ring-[#6FA3B8]/50'
                    : 'text-[#9A938A] hover:bg-[#2A2724] hover:text-[#ECE7DF]'
                }`}
              >
                <Radar className="h-3.5 w-3.5" />
              </button>

              <button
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
                    ? 'bg-[#C99A5B]/25 text-[#ECC48B] ring-1 ring-[#C99A5B]/50'
                    : 'text-[#9A938A] hover:bg-[#2A2724] hover:text-[#ECE7DF]'
                }`}
              >
                {blindCalcMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>

              <button
                onClick={onFlipBoard}
                title={lang === 'nl' ? 'Bord draaien (F)' : 'Flip board (F)'}
                className={`rounded ${footerIconBtnPad} text-[#9A938A] transition hover:bg-[#2A2724] hover:text-[#ECE7DF]`}
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>

              {onSparFromCurrentPosition && !playSession?.active && (
                <button
                  onClick={onSparFromCurrentPosition}
                  title={
                    lang === 'nl'
                      ? 'Speel & Spar vanaf deze bordstelling'
                      : 'Play & Spar from this board position'
                  }
                  className={`flex items-center gap-1 rounded border border-[#C99A5B]/45 bg-[#252019] ${
                    isNarrowFooter ? 'px-1.5 py-0.5' : 'px-2 py-1'
                  } text-[11px] font-medium whitespace-nowrap text-[#E8BF84] transition hover:border-[#C99A5B] hover:bg-[#31281E]`}
                >
                  <Swords className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'nl' ? 'Spar' : 'Spar'}</span>
                </button>
              )}

              <div className="relative">
                <button
                  onClick={() => setShowAppearanceMenu((v) => !v)}
                  title={
                    lang === 'nl'
                      ? 'Stukkenstijl & Bordthema kiezen'
                      : 'Choose piece set & board theme'
                  }
                  className={`rounded ${footerIconBtnPad} transition ${
                    showAppearanceMenu
                      ? 'bg-[#2E2A25] text-[#C99A5B]'
                      : 'text-[#9A938A] hover:bg-[#2A2724] hover:text-[#ECE7DF]'
                  }`}
                >
                  <Palette className="h-3.5 w-3.5" />
                </button>

                {showAppearanceMenu && (
                  <div className="absolute right-0 bottom-9 z-40 w-72 rounded-lg border border-[#38332E] bg-[#1E1D1B] p-3 shadow-2xl">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold tracking-wider text-[#C99A5B] uppercase">
                        {t(lang, 'studioAppearance')}
                      </span>
                      <button
                        onClick={() => setShowAppearanceMenu(false)}
                        className="text-xs text-[#8A837A] hover:text-[#ECE7DF]"
                      >
                        {t(lang, 'close')}
                      </button>
                    </div>

                    <div className="mb-2.5">
                      <div className="mb-1.5 text-[11px] font-medium text-[#9A938A]">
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
                            onClick={() => onChangeUiTheme(opt.id)}
                            className={`rounded border px-2 py-1 text-[11.5px] font-medium transition ${
                              uiTheme === opt.id
                                ? 'border-[#C99A5B]/65 bg-[#2A251F] text-[#F2ECE1]'
                                : 'border-[#2B2825] bg-[#181715] text-[#B5AEA4] hover:border-[#3A3530]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mb-2.5">
                      <div className="mb-1.5 text-[11px] font-medium text-[#9A938A]">
                        {t(lang, 'chessPieces')}
                      </div>
                      <div className="space-y-1">
                        {PIECE_SETS.map((ps) => (
                          <button
                            key={ps.id}
                            onClick={() => {
                              onChangePieceSet(ps.id);
                              if (ps.id === 'custom_tint' && onOpenThemeStudio) {
                                setShowAppearanceMenu(false);
                                onOpenThemeStudio();
                              }
                            }}
                            className={`flex w-full items-center gap-2.5 rounded-md border px-2 py-1.5 text-left transition ${
                              pieceSet === ps.id
                                ? 'border-[#C99A5B]/60 bg-[#2A251F]'
                                : 'border-[#2B2825] bg-[#181715] hover:border-[#3A3530]'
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
                              <div className="text-[12px] font-medium text-[#ECE7DF]">
                                {lang === 'nl' ? ps.nameNl : ps.name}
                              </div>
                              <div className="truncate text-[10px] text-[#8E877E]">
                                {lang === 'nl' ? ps.subtitleNl : ps.subtitle}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mb-2.5">
                      <div className="mb-1.5 text-[11px] font-medium text-[#9A938A]">
                        {t(lang, 'boardTheme')}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {Object.values(BOARD_THEMES).map((bt) => (
                          <button
                            key={bt.id}
                            onClick={() => {
                              onChangeBoardTheme(bt.id);
                              if (bt.id === 'custom' && onOpenThemeStudio) {
                                setShowAppearanceMenu(false);
                                onOpenThemeStudio();
                              }
                            }}
                            className={`flex items-center gap-2 rounded border px-2 py-1.5 text-left text-[11.5px] transition ${
                              boardTheme === bt.id
                                ? 'border-[#C99A5B]/65 bg-[#2A251F] text-[#F2ECE1]'
                                : 'border-[#2B2825] bg-[#181715] text-[#B5AEA4] hover:border-[#3A3530]'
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

                    <label className="flex cursor-pointer items-center justify-between border-t border-[#2B2825] pt-2 text-[11.5px] text-[#C8C1B6]">
                      <span>{t(lang, 'showArrowsOnBoard')}</span>
                      <input
                        type="checkbox"
                        checked={showEngineArrows}
                        onChange={onToggleEngineArrows}
                        className="accent-[#C99A5B]"
                      />
                    </label>
                    {onOpenThemeStudio && (
                      <button
                        onClick={() => {
                          setShowAppearanceMenu(false);
                          onOpenThemeStudio();
                        }}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded border border-[#C99A5B]/55 bg-[#2A231A] py-1.5 text-[11px] font-medium text-[#E8BF84] hover:bg-[#352C20]"
                      >
                        <Palette className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'nl'
                            ? 'Eigen Thema & Kleuren Studio...'
                            : 'Custom Theme & Color Studio...'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );

          if (isNarrowFooter) {
            return (
              <div
                className="relative flex min-w-0 max-w-full flex-col gap-1 rounded-md border border-[#2A2724] bg-[#1C1B19] px-2 py-1"
                style={{ width: stripWidth }}
              >
                <div className="flex w-full min-w-0 items-center border-b border-[#2A2724]/80 pb-1">
                  {footerStatusContent}
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-between gap-x-1 gap-y-1">
                  {footerTransportControls}
                  {footerStudyTools}
                </div>
              </div>
            );
          }

          return (
            <div
              className="relative flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border border-[#2A2724] bg-[#1C1B19] px-2.5 py-1"
              style={{ width: stripWidth }}
            >
              {footerStatusContent}
              {footerTransportControls}
              {footerStudyTools}
            </div>
          );
        })()}
      </div>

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
