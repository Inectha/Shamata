import React from 'react';
import { getBoardPieces } from '../core/chessRules';
import type { BoardThemeId, PieceSetId } from '../types/chess';
import { BOARD_THEMES, ChessPieceSvg } from './ChessPieces';

interface MiniPreviewBoardProps {
  fen: string;
  flipped?: boolean;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  caption?: string;
  size?: number;
}

export const MiniPreviewBoard: React.FC<MiniPreviewBoardProps> = ({
  fen,
  flipped = false,
  pieceSet,
  boardTheme,
  caption,
  size = 176,
}) => {
  const theme = BOARD_THEMES[boardTheme] ?? BOARD_THEMES.walnut;
  const pieces = getBoardPieces(fen);
  const pieceMap = new Map(pieces.map((p) => [`${p.file},${p.rank}`, p]));

  const rows = [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <div
      className="rounded-lg border border-[#3A3530] bg-[#1A1917] p-2 shadow-2xl"
      style={{ width: size + 16 }}
    >
      <div
        className="grid grid-cols-8 grid-rows-8 overflow-hidden rounded border border-[#2E2B28]"
        style={{ width: size, height: size }}
      >
        {rows.map((visualRow) =>
          cols.map((visualCol) => {
            const file = flipped ? 7 - visualCol : visualCol;
            const rank = flipped ? visualRow : 7 - visualRow;
            const isLight = (file + rank) % 2 === 1;
            const p = pieceMap.get(`${file},${rank}`);
            return (
              <div
                key={`${file}-${rank}`}
                className="relative flex items-center justify-center"
                style={{ backgroundColor: isLight ? theme.light : theme.dark }}
              >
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
      {caption && (
        <div className="mt-1.5 truncate text-center font-mono text-[11px] text-[#D8D1C7]">
          {caption}
        </div>
      )}
    </div>
  );
};
