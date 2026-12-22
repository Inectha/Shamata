import {
  Check,
  Download,
  Flag,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Square,
  Unplug,
  Upload,
  Volume2,
  Zap,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { INITIAL_FEN } from '../../core/chessRules';
import type { EBoardAdapterId, EBoardSquareOccupation } from '../../core/eboard/types';
import { t } from '../../core/i18n';
import type { UseEBoardControllerResult } from '../../hooks/useEBoardController';
import type { BoardThemeId, LanguageId, PieceColor, PieceRole, PieceSetId } from '../../types/chess';
import { BOARD_THEMES, ChessPieceSvg } from '../ChessPieces';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { getFsmStatusLabel, getStatusDotTone, getTierLabel } from './EBoardStatusPopover';

export interface EBoardDockPanelProps {
  lang: LanguageId;
  currentFen: string;
  flipped: boolean;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  eboard: UseEBoardControllerResult;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

const PIECE_CODE_TO_SVG: Record<string, { color: PieceColor; role: PieceRole }> = {
  P: { color: 'w', role: 'pawn' },
  N: { color: 'w', role: 'knight' },
  B: { color: 'w', role: 'bishop' },
  R: { color: 'w', role: 'rook' },
  Q: { color: 'w', role: 'queen' },
  K: { color: 'w', role: 'king' },
  p: { color: 'b', role: 'pawn' },
  n: { color: 'b', role: 'knight' },
  b: { color: 'b', role: 'bishop' },
  r: { color: 'b', role: 'rook' },
  q: { color: 'b', role: 'queen' },
  k: { color: 'b', role: 'king' },
};

export const EBoardDockPanel: React.FC<EBoardDockPanelProps> = ({
  lang,
  currentFen,
  flipped,
  pieceSet,
  boardTheme,
  eboard,
}) => {
  const gridRef = useRef<HTMLDivElement>(null);
  const [focusedSquare, setFocusedSquare] = useState<string>('e2');
  const [heldPiece, setHeldPiece] = useState<{
    fromSquare: string;
    piece: EBoardSquareOccupation;
  } | null>(null);

  const theme = BOARD_THEMES[boardTheme] ?? BOARD_THEMES.walnut;
  const physicalMap = eboard.lastSnapshot?.rawBoardMap ?? eboard.fsmContext.physicalMap;
  const diffBySquare = useMemo(
    () => new Map(eboard.diffs.map((d) => [d.square, d])),
    [eboard.diffs]
  );

  const handleSquareInteract = (sq: string) => {
    setFocusedSquare(sq);
    if (!eboard.isActive) return;

    const occ = physicalMap[sq];
    if (!heldPiece) {
      if (occ) {
        setHeldPiece({ fromSquare: sq, piece: occ });
        eboard.virtualLiftSquare(sq);
      }
      return;
    }

    // Placing held piece on target square (or returning to origin)
    const pieceToPlace = heldPiece.piece;
    setHeldPiece(null);
    eboard.virtualPlaceSquare(sq, pieceToPlace);
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    visualRow: number,
    visualCol: number,
    sq: string
  ) => {
    let nextRow = visualRow;
    let nextCol = visualCol;
    if (e.key === 'ArrowUp') nextRow = Math.max(0, visualRow - 1);
    else if (e.key === 'ArrowDown') nextRow = Math.min(7, visualRow + 1);
    else if (e.key === 'ArrowLeft') nextCol = Math.max(0, visualCol - 1);
    else if (e.key === 'ArrowRight') nextCol = Math.min(7, visualCol + 1);
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      handleSquareInteract(sq);
      return;
    } else {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    const targetFile = flipped ? 7 - nextCol : nextCol;
    const targetRank = flipped ? nextRow : 7 - nextRow;
    const targetSq = `${FILES[targetFile]}${targetRank + 1}`;
    setFocusedSquare(targetSq);
    const targetEl = gridRef.current?.querySelector<HTMLButtonElement>(
      `[data-sim-square="${targetSq}"]`
    );
    targetEl?.focus();
  };

  const handleAdapterSwitch = (nextId: EBoardAdapterId) => {
    eboard.updateSettings({ selectedAdapterId: nextId });
  };

  const dotTone = getStatusDotTone(eboard);

  return (
    <div
      data-testid="eboard-dock-panel"
      className="flex h-full w-full flex-col overflow-y-auto bg-[var(--sh-bg-panel)] p-2.5 text-xs text-[var(--sh-text-primary)]"
    >
      {/* Top Adapter + Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--sh-border-subtle)] pb-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <select
            aria-label={t(lang, 'eboardOpenSetup')}
            data-testid="eboard-sim-adapter-select"
            value={eboard.settings.selectedAdapterId}
            onChange={(e) => handleAdapterSwitch(e.target.value as EBoardAdapterId)}
            className="border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 text-[11px] font-medium text-[var(--sh-text-primary)]"
          >
            <option value="virtual">{t(lang, 'eboardAdapterVirtualName')}</option>
            <option value="dgt-livechess">{t(lang, 'eboardAdapterDgtName')}</option>
            <option value="chessnut-hid">{t(lang, 'eboardAdapterChessnutName')}</option>
          </select>
          <Badge
            variant={eboard.capabilities.tier === 'simulator' ? 'accent' : 'neutral'}
            size="xs"
          >
            <span>{getTierLabel(lang, eboard.capabilities.tier)}</span>
          </Badge>
          <Badge variant="elevated" size="xs" statusDot={dotTone}>
            <span>{getFsmStatusLabel(lang, eboard)}</span>
          </Badge>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {eboard.isActive ? (
            <Button
              variant="danger"
              size="xs"
              data-testid="eboard-sim-disconnect-btn"
              onClick={() => void eboard.disconnectAdapter()}
            >
              <Unplug className="h-3 w-3" />
              <span>{t(lang, 'eboardDisconnect')}</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              size="xs"
              data-testid="eboard-sim-connect-btn"
              onClick={() => void eboard.connectAdapter()}
            >
              <Play className="h-3 w-3" />
              <span>{t(lang, 'eboardConnect')}</span>
            </Button>
          )}
          <Button
            variant="ghost"
            size="xs"
            data-testid="eboard-sim-setup-btn"
            onClick={eboard.openSetupModal}
            title={t(lang, 'eboardOpenSetup')}
          >
            <Settings className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {/* Recognition & Sync Controls */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Button
          variant="secondary"
          size="xs"
          active={eboard.settings.recognitionKind === 'PR'}
          data-testid="eboard-sim-mode-pr"
          onClick={() => eboard.virtualSetRecognitionKind('PR')}
        >
          PR
        </Button>
        <Button
          variant="secondary"
          size="xs"
          active={eboard.settings.recognitionKind === 'SO'}
          data-testid="eboard-sim-mode-so"
          onClick={() => eboard.virtualSetRecognitionKind('SO')}
        >
          SO
        </Button>

        <Button
          variant="secondary"
          size="xs"
          disabled={!eboard.isActive}
          data-testid="eboard-sim-sync-board-to-gui"
          onClick={eboard.forceSyncBoardToGui}
        >
          <Check className="h-3 w-3" />
          <span>{t(lang, 'eboardSyncBoardToGui')}</span>
        </Button>

        <Button
          variant="secondary"
          size="xs"
          disabled={!eboard.canReplaceGuiFromBoard}
          data-testid="eboard-sim-sync-gui-to-board"
          onClick={eboard.forceSyncGuiToBoard}
        >
          <RefreshCw className="h-3 w-3" />
          <span>{t(lang, 'eboardSyncGuiToBoard')}</span>
        </Button>

        <Button
          variant="ghost"
          size="xs"
          disabled={!eboard.isActive}
          data-testid="eboard-sim-match-gui"
          onClick={() => {
            setHeldPiece(null);
            eboard.virtualSetBoardFromFen(currentFen);
          }}
        >
          <span>{t(lang, 'eboardMatchGui')}</span>
        </Button>

        <Button
          variant="ghost"
          size="xs"
          disabled={!eboard.isActive}
          data-testid="eboard-sim-reset-start"
          onClick={() => {
            setHeldPiece(null);
            eboard.virtualSetBoardFromFen(INITIAL_FEN);
          }}
        >
          <RotateCcw className="h-3 w-3" />
          <span>{t(lang, 'eboardStartPos')}</span>
        </Button>
      </div>

      {/* 64-Square Interactive Virtual Simulator Grid (role="grid", roving tabindex, zero MiniPreviewBoard reuse) */}
      <div className="mt-2.5 flex flex-col items-center gap-1.5">
        <div
          ref={gridRef}
          role="grid"
          aria-label={t(lang, 'eboardAdapterVirtualName')}
          data-testid="eboard-sim-grid"
          className="grid aspect-square w-full max-w-[304px] grid-cols-8 grid-rows-8 overflow-hidden rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-strong)]"
        >
          {[0, 1, 2, 3, 4, 5, 6, 7].map((visualRow) => (
            <div key={visualRow} role="row" className="contents">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((visualCol) => {
                const file = flipped ? 7 - visualCol : visualCol;
                const rank = flipped ? visualRow : 7 - visualRow;
                const sq = `${FILES[file]}${rank + 1}`;
                const isLight = (file + rank) % 2 === 1;
                const occ = physicalMap[sq];
                const diff = diffBySquare.get(sq);
                const isLedTarget = Boolean(eboard.activeLeds?.squares.includes(sq));
                const isHeldOrigin = heldPiece?.fromSquare === sq;
                const pieceDef = occ && occ !== '?' ? PIECE_CODE_TO_SVG[occ] : null;
                const isRovingTarget = focusedSquare === sq;
                const occLabelKey =
                  occ === 'P'
                    ? 'eboardPieceWhitePawn'
                    : occ === 'N'
                      ? 'eboardPieceWhiteKnight'
                      : occ === 'B'
                        ? 'eboardPieceWhiteBishop'
                        : occ === 'R'
                          ? 'eboardPieceWhiteRook'
                          : occ === 'Q'
                            ? 'eboardPieceWhiteQueen'
                            : occ === 'K'
                              ? 'eboardPieceWhiteKing'
                              : occ === 'p'
                                ? 'eboardPieceBlackPawn'
                                : occ === 'n'
                                  ? 'eboardPieceBlackKnight'
                                  : occ === 'b'
                                    ? 'eboardPieceBlackBishop'
                                    : occ === 'r'
                                      ? 'eboardPieceBlackRook'
                                      : occ === 'q'
                                        ? 'eboardPieceBlackQueen'
                                        : occ === 'k'
                                          ? 'eboardPieceBlackKing'
                                          : occ === '?'
                                            ? 'eboardSquareOccupied'
                                            : null;

                return (
                  <button
                    key={sq}
                    type="button"
                    role="gridcell"
                    data-board-square="true"
                    data-sim-square={sq}
                    tabIndex={isRovingTarget ? 0 : -1}
                    aria-label={occLabelKey ? `${sq}, ${t(lang, occLabelKey)}` : sq}
                    aria-selected={isHeldOrigin}
                    onFocus={() => setFocusedSquare(sq)}
                    onClick={() => handleSquareInteract(sq)}
                    onKeyDown={(e) => handleCellKeyDown(e, visualRow, visualCol, sq)}
                    style={{
                      backgroundColor: isLight ? theme.light : theme.dark,
                      boxShadow: isHeldOrigin
                        ? 'inset 0 0 0 2px var(--shamata-accent)'
                        : isLedTarget
                          ? 'inset 0 0 0 2px var(--sh-status-info)'
                          : diff
                            ? 'inset 0 0 0 2px var(--sh-status-warning)'
                            : undefined,
                    }}
                    className="relative flex items-center justify-center p-0.5 focus-visible:z-10"
                  >
                    {pieceDef ? (
                      <ChessPieceSvg
                        color={pieceDef.color}
                        role={pieceDef.role}
                        set={pieceSet}
                        className="h-[88%] w-[88%]"
                      />
                    ) : occ === '?' ? (
                      <span className="h-3.5 w-3.5 rounded-full border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] opacity-85" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex w-full max-w-[304px] items-center justify-between text-[10.5px] text-[var(--sh-text-muted)]">
          <span>
            {heldPiece
              ? `${t(lang, 'eboardLiftedLabel')}: ${heldPiece.fromSquare} (${t(
                  lang,
                  heldPiece.piece === 'P'
                    ? 'eboardPieceWhitePawn'
                    : heldPiece.piece === 'N'
                      ? 'eboardPieceWhiteKnight'
                      : heldPiece.piece === 'B'
                        ? 'eboardPieceWhiteBishop'
                        : heldPiece.piece === 'R'
                          ? 'eboardPieceWhiteRook'
                          : heldPiece.piece === 'Q'
                            ? 'eboardPieceWhiteQueen'
                            : heldPiece.piece === 'K'
                              ? 'eboardPieceWhiteKing'
                              : heldPiece.piece === 'p'
                                ? 'eboardPieceBlackPawn'
                                : heldPiece.piece === 'n'
                                  ? 'eboardPieceBlackKnight'
                                  : heldPiece.piece === 'b'
                                    ? 'eboardPieceBlackBishop'
                                    : heldPiece.piece === 'r'
                                      ? 'eboardPieceBlackRook'
                                      : heldPiece.piece === 'q'
                                        ? 'eboardPieceBlackQueen'
                                        : heldPiece.piece === 'k'
                                          ? 'eboardPieceBlackKing'
                                          : 'eboardSquareOccupied'
                )})`
              : t(lang, 'eboardGridHint')}
          </span>
          {heldPiece && (
            <button
              type="button"
              onClick={() => {
                const orig = heldPiece;
                setHeldPiece(null);
                eboard.virtualPlaceSquare(orig.fromSquare, orig.piece);
              }}
              className="font-medium text-[var(--sh-accent-text)] hover:underline"
            >
              {t(lang, 'cancel')}
            </button>
          )}
        </div>
      </div>

      {/* OTB FIDE Mode & Physical Diagnostics */}
      <div className="mt-3 space-y-2 border-t border-[var(--sh-border-subtle)] pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {!eboard.otbSession?.active ? (
            <Button
              variant="secondary"
              size="xs"
              data-testid="eboard-otb-start-btn"
              onClick={() => eboard.startOtbSession()}
            >
              <Flag className="h-3 w-3" />
              <span>{t(lang, 'eboardOtbStart')}</span>
            </Button>
          ) : (
            <>
              <Button
                variant="danger"
                size="xs"
                data-testid="eboard-otb-stop-btn"
                onClick={eboard.stopOtbSession}
              >
                <Square className="h-3 w-3" />
                <span>{t(lang, 'eboardOtbStop')}</span>
              </Button>
              {eboard.otbSession.claimableDraw && (
                <Button
                  variant="primary"
                  size="xs"
                  data-testid="eboard-otb-claim-draw-btn"
                  onClick={eboard.claimOtbDraw}
                >
                  {t(lang, 'eboardClaimDraw')}
                </Button>
              )}
              <Button
                variant="secondary"
                size="xs"
                data-testid="eboard-otb-export-pgn-btn"
                onClick={() => {
                  const pgn = eboard.exportOtbPgn();
                  if (pgn && navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(pgn).catch(() => {});
                  }
                }}
              >
                {t(lang, 'eboardOtbExportPgn')}
              </Button>
              <Badge variant="elevated" size="xs" mono>
                <span>
                  {eboard.otbSession.sanMoves.length}m · {eboard.otbSession.tags.Result}
                </span>
              </Badge>
            </>
          )}
        </div>

        {/* Speech, Calm LEDs & Diagnostics */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="xs"
            active={eboard.calmLeds}
            statusDot={eboard.calmLeds ? 'accent' : undefined}
            data-testid="eboard-sim-calm-leds-btn"
            onClick={() => eboard.setCalmLeds(!eboard.calmLeds)}
          >
            {t(lang, 'eboardCalmLeds')}
          </Button>
          <Button
            variant="secondary"
            size="xs"
            active={eboard.settings.speechEnabled}
            statusDot={eboard.settings.speechEnabled ? 'accent' : undefined}
            data-testid="eboard-sim-speech-btn"
            onClick={() =>
              eboard.updateSettings({ speechEnabled: !eboard.settings.speechEnabled })
            }
          >
            <Volume2 className="h-3 w-3" />
            <span>{t(lang, 'eboardSpeechToggle')}</span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            disabled={!eboard.isActive}
            data-testid="eboard-sim-inject-desync-btn"
            onClick={() => eboard.virtualInjectCorruption('e4', physicalMap['e4'] === 'P' ? 'q' : 'P')}
          >
            <Zap className="h-3 w-3" />
            <span>{t(lang, 'eboardTestDesync')}</span>
          </Button>
        </div>

        {/* Debug Trace Recorder */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="xs"
            data-testid="eboard-mark-problem-btn"
            onClick={() => eboard.markProblemMoment()}
          >
            {t(lang, 'eboardMarkProblem')}
          </Button>
          <Button
            variant="ghost"
            size="xs"
            data-testid="eboard-sim-export-trace-btn"
            onClick={() => void eboard.exportDebugTrace()}
          >
            <Download className="h-3 w-3" />
            <span>{t(lang, 'eboardExportTrace')}</span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            data-testid="eboard-sim-replay-trace-btn"
            onClick={() => void eboard.openAndReplayDebugTrace()}
          >
            <Upload className="h-3 w-3" />
            <span>{t(lang, 'eboardReplayTrace')}</span>
          </Button>
          <span className="ml-auto font-mono text-[10px] tabular-nums text-[var(--sh-text-muted)]">
            {eboard.debugEntries.length}/2000
          </span>
        </div>
      </div>
    </div>
  );
};
