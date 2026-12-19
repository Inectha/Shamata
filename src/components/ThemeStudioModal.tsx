import { Palette, RotateCcw, Sparkles, X } from 'lucide-react';
import React from 'react';
import type {
  BoardTextureId,
  BoardThemeId,
  CustomThemeConfig,
  LanguageId,
  PieceSetId,
  UiThemeId,
} from '../types/chess';
import {
  BOARD_TEXTURES,
  BOARD_THEMES,
  ChessPieceSvg,
  DEFAULT_CUSTOM_THEME,
  getSquareSurfaceStyle,
  PIECE_SETS,
} from './ChessPieces';

interface ThemeStudioModalProps {
  lang: LanguageId;
  uiTheme: UiThemeId;
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  customTheme: CustomThemeConfig;
  onChangeUiTheme: (t: UiThemeId) => void;
  onChangeBoardTheme: (b: BoardThemeId) => void;
  onChangePieceSet: (p: PieceSetId) => void;
  onChangeCustomTheme: (cfg: CustomThemeConfig) => void;
  onClose: () => void;
}

const PREVIEW_ROWS: Array<Array<{ piece?: { c: 'w' | 'b'; r: 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn' } }>> = [
  [{ piece: { c: 'b', r: 'rook' } }, { piece: { c: 'b', r: 'knight' } }, { piece: { c: 'b', r: 'bishop' } }, { piece: { c: 'b', r: 'queen' } }],
  [{ piece: { c: 'b', r: 'pawn' } }, {}, { piece: { c: 'b', r: 'pawn' } }, {}],
  [{}, { piece: { c: 'w', r: 'knight' } }, {}, { piece: { c: 'w', r: 'pawn' } }],
  [{ piece: { c: 'w', r: 'rook' } }, { piece: { c: 'w', r: 'queen' } }, { piece: { c: 'w', r: 'king' } }, { piece: { c: 'w', r: 'bishop' } }],
];

export const ThemeStudioModal: React.FC<ThemeStudioModalProps> = ({
  lang,
  uiTheme,
  boardTheme,
  pieceSet,
  customTheme,
  onChangeUiTheme,
  onChangeBoardTheme,
  onChangePieceSet,
  onChangeCustomTheme,
  onClose,
}) => {
  const isNl = lang === 'nl';
  const activeBoardMeta = BOARD_THEMES[boardTheme];

  const updateField = (key: keyof CustomThemeConfig, value: string) => {
    onChangeCustomTheme({ ...customTheme, [key]: value });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-[920px] flex-col overflow-hidden rounded-xl border border-[#3B352F] bg-[#1B1A18] text-[#ECE7DF] shadow-[0_24px_75px_rgba(0,0,0,0.78)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2E2B28] bg-[#161514] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C99A5B]/45 bg-[#262018]">
              <Palette className="h-4.5 w-4.5 text-[#C99A5B]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-[#F4EFE6]">
                {isNl ? 'Thema & Kleuren Studio' : 'Theme & Style Studio'}
              </h2>
              <p className="text-[11px] text-[#8E877E]">
                {isNl
                  ? 'Kies uit toernooithema’s of stel je eigen bord-, stukken- en accentkleuren samen.'
                  : 'Choose from tournament themes or customize your own board, piece, and accent colors.'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-[1fr_280px] overflow-y-auto">
          <div className="space-y-5 p-5">
            {/* Interface Light/Dark */}
            <div>
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                {isNl ? 'Werkbank-omgeving' : 'Studio Environment'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'dark' as const, label: isNl ? 'Donker Studio (Warm)' : 'Dark Studio (Warm)' },
                    { id: 'dark_cool' as const, label: isNl ? 'Donker Studio (Koel)' : 'Dark Studio (Cool)' },
                    { id: 'light' as const, label: isNl ? 'Licht Studio (Perkament)' : 'Light Studio (Parchment)' },
                    { id: 'light_cool' as const, label: isNl ? 'Licht Studio (Koel)' : 'Light Studio (Cool)' },
                  ] as const
                ).map((tOpt) => (
                  <button
                    key={tOpt.id}
                    onClick={() => onChangeUiTheme(tOpt.id)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      uiTheme === tOpt.id
                        ? 'border-[#C99A5B] bg-[#29231B] text-[#F4EFE6]'
                        : 'border-[#2E2B28] bg-[#161514] text-[#9A938A] hover:text-[#ECE7DF]'
                    }`}
                  >
                    {tOpt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Curated Board Themes */}
            <div>
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                {isNl ? 'Bordthema’s (10 opties incl. Eigen Thema)' : 'Board Themes (10 presets incl. Custom)'}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {Object.values(BOARD_THEMES).map((bt) => (
                  <button
                    key={bt.id}
                    onClick={() => onChangeBoardTheme(bt.id)}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                      boardTheme === bt.id
                        ? 'border-[#C99A5B] bg-[#29231B] font-semibold text-[#F4EFE6]'
                        : 'border-[#2E2B28] bg-[#161514] text-[#B5AEA4] hover:border-[#423B34]'
                    }`}
                  >
                    <span className="grid h-5 w-5 shrink-0 grid-cols-2 overflow-hidden rounded-[3px] border border-black/40">
                      <span style={{ backgroundColor: bt.light }} />
                      <span style={{ backgroundColor: bt.dark }} />
                      <span style={{ backgroundColor: bt.dark }} />
                      <span style={{ backgroundColor: bt.light }} />
                    </span>
                    <span className="truncate">{isNl ? bt.nameNl : bt.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Piece Sets */}
            <div>
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                {isNl ? 'Stukken-sets (5 stijlen incl. Eigen Kleuren)' : 'Piece Sets (5 styles incl. Custom)'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PIECE_SETS.map((ps) => (
                  <button
                    key={ps.id}
                    onClick={() => onChangePieceSet(ps.id)}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition ${
                      pieceSet === ps.id
                        ? 'border-[#C99A5B] bg-[#29231B]'
                        : 'border-[#2E2B28] bg-[#161514] hover:border-[#423B34]'
                    }`}
                  >
                    <div className="flex shrink-0 items-center">
                      <ChessPieceSvg color="w" role="knight" set={ps.id} className="h-6 w-6" />
                      <ChessPieceSvg color="b" role="queen" set={ps.id} className="-ml-1.5 h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#ECE7DF]">
                        {isNl ? ps.nameNl : ps.name}
                      </div>
                      <div className="truncate text-[10px] text-[#8E877E]">
                        {isNl ? ps.subtitleNl : ps.subtitle}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Color Pickers */}
            <div className="rounded-xl border border-[#2F2B27] bg-[#171614] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#E8BF84]">
                  <Sparkles className="h-3.5 w-3.5 text-[#C99A5B]" />
                  <span>{isNl ? 'Eigen Kleurenpalet Samenstellen' : 'Custom Color Palette'}</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    {
                      label: 'DGT Rosewood',
                      board: 'mahogany' as BoardThemeId,
                      cfg: {
                        ...DEFAULT_CUSTOM_THEME,
                        lightSquare: '#EAD8BE',
                        darkSquare: '#7C3E31',
                        borderColor: '#3A1C16',
                        highlightColor: '#D49A4E',
                        texture: 'wood' as BoardTextureId,
                      },
                    },
                    {
                      label: 'Sapphire',
                      board: 'custom' as BoardThemeId,
                      cfg: DEFAULT_CUSTOM_THEME,
                    },
                    {
                      label: 'Emerald',
                      board: 'custom' as BoardThemeId,
                      cfg: {
                        lightSquare: '#EDF2E6',
                        darkSquare: '#5F8456',
                        borderColor: '#253622',
                        highlightColor: '#D9C85F',
                        whitePieceTop: '#FFFDF5',
                        whitePieceBottom: '#E0E8D4',
                        blackPieceTop: '#2E4C34',
                        blackPieceBottom: '#152519',
                        accentColor: '#78A989',
                        texture: 'none' as BoardTextureId,
                      },
                    },
                    {
                      label: 'Crimson',
                      board: 'custom' as BoardThemeId,
                      cfg: {
                        lightSquare: '#F4E8E6',
                        darkSquare: '#8C4441',
                        borderColor: '#3A1C1B',
                        highlightColor: '#E5A95B',
                        whitePieceTop: '#FFF9F7',
                        whitePieceBottom: '#E8D2CE',
                        blackPieceTop: '#562928',
                        blackPieceBottom: '#261111',
                        accentColor: '#D47B6A',
                        texture: 'none' as BoardTextureId,
                      },
                    },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      onClick={() => {
                        onChangeBoardTheme(preset.board);
                        if (preset.board === 'custom') onChangePieceSet('custom_tint');
                        onChangeCustomTheme(preset.cfg);
                      }}
                      className="rounded border border-[#35302B] bg-[#211E1B] px-2 py-0.5 text-[10.5px] text-[#E8BF84] hover:border-[#C99A5B]"
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    onClick={() => onChangeCustomTheme(DEFAULT_CUSTOM_THEME)}
                    className="flex items-center gap-1 rounded border border-[#35302B] bg-[#211E1B] px-2 py-0.5 text-[10.5px] text-[#CFC8BC] hover:border-[#C99A5B]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                {(
                  [
                    { key: 'lightSquare', label: isNl ? 'Licht veld' : 'Light Square', activate: () => onChangeBoardTheme('custom') },
                    { key: 'darkSquare', label: isNl ? 'Donker veld' : 'Dark Square', activate: () => onChangeBoardTheme('custom') },
                    { key: 'highlightColor', label: isNl ? 'Laatste zet' : 'Move Highlight', activate: () => onChangeBoardTheme('custom') },
                    { key: 'borderColor', label: isNl ? 'Bordrand' : 'Board Border', activate: () => onChangeBoardTheme('custom') },
                    { key: 'whitePieceTop', label: isNl ? 'Witte stukken (licht)' : 'White Pieces (Top)', activate: () => onChangePieceSet('custom_tint') },
                    { key: 'whitePieceBottom', label: isNl ? 'Witte stukken (schaduw)' : 'White Pieces (Shade)', activate: () => onChangePieceSet('custom_tint') },
                    { key: 'blackPieceTop', label: isNl ? 'Zwarte stukken (licht)' : 'Black Pieces (Top)', activate: () => onChangePieceSet('custom_tint') },
                    { key: 'blackPieceBottom', label: isNl ? 'Zwarte stukken (schaduw)' : 'Black Pieces (Shade)', activate: () => onChangePieceSet('custom_tint') },
                    { key: 'accentColor', label: isNl ? 'Accentkleur' : 'Accent Color', activate: () => {} },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded border border-[#2C2824] bg-[#1D1B19] px-2.5 py-1.5"
                  >
                    <span className="truncate text-[11px] text-[#D5CEC3]">{item.label}</span>
                    <input
                      type="color"
                      value={customTheme[item.key]}
                      onChange={(e) => {
                        item.activate();
                        updateField(item.key, e.target.value);
                      }}
                      className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                  </label>
                ))}
              </div>

              {/* Board Texture & Relief Overlay */}
              <div className="mt-3 border-t border-[#282420] pt-3">
                <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                  {isNl ? 'Veldtextuur & Reliëf (Hout / Marmer / Krant)' : 'Square Texture & Relief'}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {BOARD_TEXTURES.map((tex) => {
                    const active = (customTheme.texture ?? 'none') === tex.id;
                    return (
                      <button
                        key={tex.id}
                        onClick={() => onChangeCustomTheme({ ...customTheme, texture: tex.id })}
                        className={`rounded border px-2 py-1.5 text-[11px] font-medium transition ${
                          active
                            ? 'border-[#C99A5B] bg-[#2A2218] text-[#F2DFC2]'
                            : 'border-[#2E2B28] bg-[#161514] text-[#B5AEA4] hover:border-[#423B34] hover:text-[#ECE7DF]'
                        }`}
                      >
                        {isNl ? tex.nameNl : tex.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Preview */}
          <div className="flex flex-col items-center justify-between border-l border-[#2C2824] bg-[#161514] p-5">
            <div className="w-full space-y-3">
              <div className="text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                {isNl ? 'Live Voorbeeld' : 'Live Preview'}
              </div>
              <div
                className="grid grid-cols-4 grid-rows-4 overflow-hidden rounded-md shadow-xl"
                style={{
                  width: 236,
                  height: 236,
                  border: `3px solid ${activeBoardMeta.border}`,
                }}
              >
                {PREVIEW_ROWS.map((row, rIdx) =>
                  row.map((cell, cIdx) => {
                    const isLight = (rIdx + cIdx) % 2 === 0;
                    const isHighlight = (rIdx === 1 && cIdx === 1) || (rIdx === 2 && cIdx === 1);
                    return (
                      <div
                        key={`${rIdx}-${cIdx}`}
                        className="relative flex items-center justify-center"
                        style={getSquareSurfaceStyle(
                          activeBoardMeta,
                          isLight,
                          customTheme.texture ?? 'none'
                        )}
                      >
                        {isHighlight && (
                          <div
                            className="absolute inset-0"
                            style={{
                              backgroundColor: isLight
                                ? activeBoardMeta.lastMoveLight
                                : activeBoardMeta.lastMoveDark,
                            }}
                          />
                        )}
                        {cell.piece && (
                          <ChessPieceSvg
                            color={cell.piece.c}
                            role={cell.piece.r}
                            set={pieceSet}
                            className="relative z-10 h-11 w-11"
                          />
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-full rounded-md bg-[#C99A5B] py-2 text-xs font-semibold text-[#161514] hover:bg-[#D7AA6B]"
            >
              {isNl ? 'Gereed' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
