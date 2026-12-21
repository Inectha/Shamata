import {
  CheckCircle2,
  Eraser,
  Microscope,
  RotateCcw,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  INITIAL_FEN,
  buildFenFromBoardMap,
  getBoardPieces,
  validateCustomFenDetailed,
} from '../core/chessRules';
import { t } from '../core/i18n';
import type { BoardThemeId, LanguageId, PieceColor, PieceRole, PieceSetId } from '../types/chess';
import { BOARD_THEMES, ChessPieceSvg } from './ChessPieces';

interface BoardSetupModalProps {
  lang: LanguageId;
  initialFen: string;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  onClose: () => void;
  onApplyToAnalysis: (fen: string) => void;
  onApplyToSparring: (fen: string) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const ROLES: PieceRole[] = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];

function fenToMap(fen: string): Record<string, { color: PieceColor; role: PieceRole }> {
  const pieces = getBoardPieces(fen);
  const map: Record<string, { color: PieceColor; role: PieceRole }> = {};
  for (const p of pieces) {
    map[p.square] = { color: p.color, role: p.role };
  }
  return map;
}

function parseCastlingFromFen(fen: string): { K: boolean; Q: boolean; k: boolean; q: boolean } {
  const field = fen.trim().split(/\s+/)[2] ?? '';
  return {
    K: field.includes('K'),
    Q: field.includes('Q'),
    k: field.includes('k'),
    q: field.includes('q'),
  };
}

type BrushTool =
  | { kind: 'piece'; color: PieceColor; role: PieceRole }
  | { kind: 'erase' };

export const BoardSetupModal: React.FC<BoardSetupModalProps> = ({
  lang,
  initialFen,
  pieceSet,
  boardTheme,
  onClose,
  onApplyToAnalysis,
  onApplyToSparring,
}) => {
  const [pieceMap, setPieceMap] = useState<Record<string, { color: PieceColor; role: PieceRole }>>(
    () => fenToMap(initialFen)
  );
  const [turn, setTurn] = useState<PieceColor>(() =>
    initialFen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w'
  );
  const [castling, setCastling] = useState(() => parseCastlingFromFen(initialFen));
  const [brush, setBrush] = useState<BrushTool>({ kind: 'piece', color: 'w', role: 'queen' });
  const [fenDraft, setFenDraft] = useState<string | null>(null);

  const theme = BOARD_THEMES[boardTheme] ?? BOARD_THEMES.walnut;

  const computedFen = useMemo(
    () => buildFenFromBoardMap(pieceMap, turn, castling),
    [pieceMap, turn, castling]
  );

  const activeFen = fenDraft !== null ? fenDraft : computedFen;
  const validation = useMemo(() => validateCustomFenDetailed(activeFen, lang), [activeFen, lang]);

  const applySquarePaint = (sq: string, forceErase = false) => {
    setFenDraft(null);
    setPieceMap((prev) => {
      const next = { ...prev };
      if (forceErase || brush.kind === 'erase') {
        delete next[sq];
        return next;
      }

      // Clicking the exact same piece again toggles it off for swift editing
      const existing = next[sq];
      if (existing && existing.color === brush.color && existing.role === brush.role) {
        delete next[sq];
        return next;
      }

      // Ensure at most one king per color
      if (brush.role === 'king') {
        for (const [k, v] of Object.entries(next)) {
          if (v.color === brush.color && v.role === 'king') {
            delete next[k];
          }
        }
      }

      next[sq] = { color: brush.color, role: brush.role };
      return next;
    });
  };

  const handleLoadFenString = (val: string) => {
    setFenDraft(val);
    const check = validateCustomFenDetailed(val);
    if (check.valid) {
      setPieceMap(fenToMap(val));
      setTurn(val.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w');
      setCastling(parseCastlingFromFen(val));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[820px] flex-col overflow-hidden rounded-xl border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Board Setup"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold tracking-wide text-[var(--sh-text-primary)]">
              {t(lang, 'boardSetupTitle')}
            </h2>
            <p className="text-[11px] text-[var(--sh-text-muted)]">{t(lang, 'boardSetupSubtitle')}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 gap-4 overflow-y-auto p-4 md:grid-cols-[400px_1fr]">
          {/* Interactive Setup Board */}
          <div className="flex flex-col items-center">
            <div
              onContextMenu={(e) => e.preventDefault()}
              className="grid h-[384px] w-[384px] grid-cols-8 grid-rows-8 overflow-hidden rounded border-2 shadow-xl select-none"
              style={{ borderColor: theme.border }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7].map((visualRow) =>
                [0, 1, 2, 3, 4, 5, 6, 7].map((visualCol) => {
                  const file = visualCol;
                  const rank = 7 - visualRow;
                  const sq = `${FILES[file]}${rank + 1}`;
                  const isLight = (file + rank) % 2 === 1;
                  const p = pieceMap[sq];

                  return (
                    <div
                      key={sq}
                      onMouseDown={(e) => {
                        if (e.button === 2) {
                          e.preventDefault();
                          applySquarePaint(sq, true);
                        } else if (e.button === 0) {
                          applySquarePaint(sq, false);
                        }
                      }}
                      className="relative flex cursor-pointer items-center justify-center transition-opacity hover:opacity-90"
                      style={{ backgroundColor: isLight ? theme.light : theme.dark }}
                    >
                      {visualCol === 0 && (
                        <span
                          className="pointer-events-none absolute top-0.5 left-1 font-mono text-[9px] font-semibold opacity-70"
                          style={{ color: isLight ? theme.coordOnLight : theme.coordOnDark }}
                        >
                          {rank + 1}
                        </span>
                      )}
                      {visualRow === 7 && (
                        <span
                          className="pointer-events-none absolute right-1 bottom-0.5 font-mono text-[9px] font-semibold opacity-70"
                          style={{ color: isLight ? theme.coordOnLight : theme.coordOnDark }}
                        >
                          {FILES[file]}
                        </span>
                      )}
                      {p && (
                        <ChessPieceSvg
                          color={p.color}
                          role={p.role}
                          set={pieceSet}
                          className="h-[88%] w-[88%]"
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-2.5 flex w-[384px] items-center justify-between gap-2">
              <button
                onClick={() => {
                  setFenDraft(null);
                  setPieceMap(fenToMap(INITIAL_FEN));
                  setTurn('w');
                  setCastling({ K: true, Q: true, k: true, q: true });
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] py-1.5 text-xs text-[var(--sh-text-secondary)] hover:border-sh-accent"
              >
                <RotateCcw className="h-3.5 w-3.5 text-sh-accent-text" />
                <span>{t(lang, 'startPosBtn')}</span>
              </button>
              <button
                onClick={() => {
                  setFenDraft(null);
                  setPieceMap({
                    e1: { color: 'w', role: 'king' },
                    e8: { color: 'b', role: 'king' },
                  });
                  setCastling({ K: false, Q: false, k: false, q: false });
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] py-1.5 text-xs text-[var(--sh-text-secondary)] hover:border-sh-accent"
              >
                <Trash2 className="h-3.5 w-3.5 text-[var(--sh-text-muted)]" />
                <span>{t(lang, 'kingsOnlyBtn')}</span>
              </button>
            </div>
          </div>

          {/* Right Palette & Rules Controls */}
          <div className="flex flex-col justify-between space-y-3 text-xs">
            <div className="space-y-3">
              {/* Piece Picker */}
              <div>
                <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-sh-accent-text uppercase">
                  {t(lang, 'piecePalette')}
                </div>
                {(['w', 'b'] as PieceColor[]).map((color) => (
                  <div key={color} className="mb-1.5 grid grid-cols-6 gap-1.5">
                    {ROLES.map((role) => {
                      const active =
                        brush.kind === 'piece' && brush.color === color && brush.role === role;
                      return (
                        <button
                          key={`${color}-${role}`}
                          onClick={() => setBrush({ kind: 'piece', color, role })}
                          className={`flex h-11 items-center justify-center rounded-md border transition ${
                            active
                              ? 'border-sh-accent bg-[var(--sh-bg-elevated)] ring-1 ring-[#C99A5B]/50'
                              : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] hover:border-[var(--sh-border-strong)]'
                          }`}
                        >
                          <ChessPieceSvg
                            color={color}
                            role={role}
                            set={pieceSet}
                            className="h-8 w-8"
                          />
                        </button>
                      );
                    })}
                  </div>
                ))}

                <button
                  onClick={() => setBrush({ kind: 'erase' })}
                  className={`mt-1 flex w-full items-center justify-center gap-1.5 rounded border py-1.5 text-xs transition ${
                    brush.kind === 'erase'
                      ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                      : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>{t(lang, 'eraserTool')}</span>
                </button>
              </div>

              {/* Side to Move & Castling */}
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2.5">
                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-[var(--sh-text-muted)]">
                    {t(lang, 'sideToMove')}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => {
                        setFenDraft(null);
                        setTurn('w');
                      }}
                      className={`flex-1 rounded py-1 text-xs font-medium ${
                        turn === 'w'
                          ? 'bg-[#E6DDD0] text-[#161514]'
                          : 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-muted)]'
                      }`}
                    >
                      {t(lang, 'white')}
                    </button>
                    <button
                      onClick={() => {
                        setFenDraft(null);
                        setTurn('b');
                      }}
                      className={`flex-1 rounded py-1 text-xs font-medium ${
                        turn === 'b'
                          ? 'bg-[#C99A5B] text-[#161514]'
                          : 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-muted)]'
                      }`}
                    >
                      {t(lang, 'black')}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-[var(--sh-text-muted)]">
                    {t(lang, 'castlingRights')}
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[11px]">
                    {(
                      [
                        ['K', 'W O-O'],
                        ['Q', 'W O-O-O'],
                        ['k', 'B O-O'],
                        ['q', 'B O-O-O'],
                      ] as const
                    ).map(([key, lbl]) => (
                      <label key={key} className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={castling[key]}
                          onChange={(e) => {
                            setFenDraft(null);
                            setCastling((prev) => ({ ...prev, [key]: e.target.checked }));
                          }}
                          className="accent-[#C99A5B]"
                        />
                        <span className="text-[var(--sh-text-secondary)]">{lbl}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Editable FEN Field */}
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--sh-text-muted)]">
                  {t(lang, 'editableFenLabel')}
                </label>
                <input
                  type="text"
                  value={activeFen}
                  onChange={(e) => handleLoadFenString(e.target.value)}
                  className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                />
                {validation.valid ? (
                  <div className="mt-1 flex items-center gap-1 text-[11px] text-[#84BE92]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t(lang, 'validPosition')}</span>
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-[#EB8F89]">{validation.error}</div>
                )}
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="flex flex-col gap-2 border-t border-[var(--sh-border-subtle)] pt-3 sm:flex-row">
              <button
                disabled={!validation.valid}
                onClick={() => {
                  onApplyToAnalysis(activeFen.trim());
                  onClose();
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#C99A5B] px-3 py-2 text-xs font-semibold text-[#161514] transition hover:bg-[#D7A96C] disabled:opacity-40"
              >
                <Microscope className="h-3.5 w-3.5" />
                <span>{t(lang, 'openInAnalysisBtn')}</span>
              </button>
              <button
                disabled={!validation.valid}
                onClick={() => {
                  onApplyToSparring(activeFen.trim());
                  onClose();
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#C99A5B]/60 bg-sh-elevated px-3 py-2 text-xs font-medium text-sh-accent-text transition hover:bg-[#352C20] disabled:opacity-40"
              >
                <Swords className="h-3.5 w-3.5" />
                <span>{t(lang, 'playFromSetupBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
