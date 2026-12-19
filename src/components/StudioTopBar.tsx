import { Check, Command, Crown, Minus, Moon, Square, Sun, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { t } from '../core/i18n';
import type {
  BoardThemeId,
  LanguageId,
  PieceSetId,
  UiThemeId,
  WorkspacePresetId,
} from '../types/chess';
import { BOARD_THEMES, PIECE_SETS } from './ChessPieces';

export type PanelId =
  | 'board'
  | 'engines'
  | 'studio'
  | 'story'
  | 'tree'
  | 'graph'
  | 'preparation'
  | 'play'
  | 'engineMatch'
  | 'horizon'
  | 'database'
  | 'opponentPrep'
  | 'repertoire'
  | 'lichessBot';

interface StudioTopBarProps {
  lang: LanguageId;
  activePreset: WorkspacePresetId;
  hasCustomSavedLayout: boolean;
  soundEnabled: boolean;
  showXRay: boolean;
  blindCalcMode: boolean;
  isAnalyzing: boolean;
  isThreatMode: boolean;
  showEngineArrows: boolean;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  uiTheme: UiThemeId;
  onChangeLanguage: (lang: LanguageId) => void;
  onChangeUiTheme: (theme: UiThemeId) => void;
  onApplyPreset: (preset: WorkspacePresetId) => void;
  onSaveCustomLayout: () => void;
  onRestoreCustomLayout: () => void;
  onOpenPanel: (panelId: PanelId) => void;
  onOpenCommandPalette: () => void;
  onOpenBoardSetup: () => void;
  onOpenDatabaseBrowser: () => void;
  onOpenDownloadHub: () => void;
  onOpenThemeStudio: () => void;
  onOpenEngineManager: () => void;
  onOpenOpponentPrep: () => void;
  onOpenHelpManual: () => void;
  onOpenWelcomeModal?: () => void;
  onOpenUpdateModal: () => void;
  onExportPdf?: () => void;
  onOpenRepertoire?: () => void;
  availableUpdateVersion?: string | null;
  onNewGame: () => void;
  onOpenPgnFile: () => void;
  onSetDefaultPgnApp?: () => void;
  onSavePgnFile: () => void;
  onSaveToLibrary: () => void;
  onCopyPgn: () => void;
  onCopyFen: () => void;
  onFlipBoard: () => void;
  onToggleSound: () => void;
  onToggleXRay: () => void;
  onToggleBlindCalc: () => void;
  onToggleAnalysis: () => void;
  onToggleThreat: () => void;
  onToggleEngineArrows: () => void;
  onRunHorizonExplore: () => void;
  onRunBatchReview: (movetimeMs: number) => void;
  onChangePieceSet: (set: PieceSetId) => void;
  onChangeBoardTheme: (theme: BoardThemeId) => void;
}

type MenuKey = 'file' | 'board' | 'analysis' | 'workspace' | 'help' | null;

const MenuItem: React.FC<{
  label: string;
  shortcut?: string;
  checked?: boolean;
  accent?: boolean;
  onSelect: () => void;
}> = ({ label, shortcut, checked, accent, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    className="flex w-full items-center justify-between gap-4 rounded px-2.5 py-1.5 text-left text-[12px] text-[#E4DDD2] transition hover:bg-[#2A2621]"
  >
    <span className="flex items-center gap-2">
      <span className="inline-flex h-3.5 w-3.5 items-center justify-center">
        {checked && <Check className="h-3.5 w-3.5 text-[#C99A5B]" />}
      </span>
      <span className={accent ? 'font-medium text-[#EBC288]' : ''}>{label}</span>
    </span>
    {shortcut && <span className="font-mono text-[10.5px] text-[#7D766D]">{shortcut}</span>}
  </button>
);

const MenuDivider: React.FC = () => <div className="my-1 border-t border-[#2C2824]" />;

const MenuSectionLabel: React.FC<{ text: string }> = ({ text }) => (
  <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-semibold tracking-wider text-[#857E74] uppercase">
    {text}
  </div>
);

export const StudioTopBar: React.FC<StudioTopBarProps> = React.memo(({
  lang,
  activePreset,
  hasCustomSavedLayout,
  soundEnabled,
  showXRay,
  blindCalcMode,
  isAnalyzing,
  isThreatMode,
  showEngineArrows,
  pieceSet,
  boardTheme,
  uiTheme,
  onChangeLanguage,
  onChangeUiTheme,
  onApplyPreset,
  onSaveCustomLayout,
  onRestoreCustomLayout,
  onOpenPanel,
  onOpenCommandPalette,
  onOpenBoardSetup,
  onOpenDatabaseBrowser,
  onOpenDownloadHub,
  onOpenThemeStudio,
  onOpenEngineManager,
  onOpenOpponentPrep,
  onOpenHelpManual,
  onOpenWelcomeModal,
  onOpenUpdateModal,
  onExportPdf,
  onOpenRepertoire,
  availableUpdateVersion,
  onNewGame,
  onOpenPgnFile,
  onSetDefaultPgnApp,
  onSavePgnFile,
  onSaveToLibrary,
  onCopyPgn,
  onCopyFen,
  onFlipBoard,
  onToggleSound,
  onToggleXRay,
  onToggleBlindCalc,
  onToggleAnalysis,
  onToggleThreat,
  onToggleEngineArrows,
  onRunHorizonExplore,
  onRunBatchReview,
  onChangePieceSet,
  onChangeBoardTheme,
}) => {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const isElectron = typeof window !== 'undefined' && Boolean(window.shamata);

  const presetLabels: Record<WorkspacePresetId, string> = {
    analysis: t(lang, 'presetAnalysis'),
    studio: t(lang, 'presetStudio'),
    focus: t(lang, 'presetFocus'),
    preparation: t(lang, 'presetPreparation'),
    play: t(lang, 'presetPlay'),
    'lichess-bot': lang === 'nl' ? 'Lichess Bot Studio' : 'Lichess Bot Studio',
  };

  const allPanels: Array<{ id: PanelId; label: string }> = [
    { id: 'board', label: t(lang, 'panelBoard') },
    { id: 'engines', label: t(lang, 'panelEngines') },
    { id: 'studio', label: t(lang, 'panelStudio') },
    { id: 'story', label: t(lang, 'panelStory') },
    { id: 'tree', label: t(lang, 'panelTree') },
    { id: 'graph', label: t(lang, 'panelGraph') },
    { id: 'preparation', label: t(lang, 'panelPreparation') },
    { id: 'play', label: t(lang, 'panelPlay') },
    { id: 'engineMatch', label: 'Engine Match Arena' },
    { id: 'horizon', label: 'Horizon Minimax' },
    { id: 'database', label: 'Database Browser' },
    { id: 'opponentPrep', label: lang === 'nl' ? 'Tegenstander Scout' : 'Opponent Scout' },
    { id: 'repertoire', label: 'Repertoire Studio' },
    { id: 'lichessBot', label: 'Lichess Bot Cockpit' },
  ];

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenu]);

  const runAction = (fn: () => void) => {
    setOpenMenu(null);
    fn();
  };

  return (
    <header className="app-drag-region relative z-40 flex h-9 w-full shrink-0 items-center justify-between border-b border-[#292622] bg-[#161514] px-3 select-none">
      {/* Left: Brand + Clean 5-Menu Desktop Menubar */}
      <div ref={menuContainerRef} className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-5 w-5 items-center justify-center rounded border border-[#C99A5B]/45 bg-[#25201A]">
            <Crown className="h-3 w-3 text-[#C99A5B]" />
          </div>
          <span className="font-display text-[17px] font-semibold tracking-wider text-[#F4EFE6]">
            SHAMATA
          </span>
        </div>

        <nav className="app-no-drag flex items-center gap-0.5">
          {(
            [
              { key: 'file' as const, label: t(lang, 'menuFile') },
              { key: 'board' as const, label: t(lang, 'menuBoard') },
              { key: 'analysis' as const, label: t(lang, 'menuAnalysis') },
              { key: 'workspace' as const, label: t(lang, 'menuWorkspace') },
              { key: 'help' as const, label: t(lang, 'menuHelp') },
            ]
          ).map((item) => {
            const isOpen = openMenu === item.key;
            return (
              <div key={item.key} className="relative">
                <button
                  onClick={() => setOpenMenu(isOpen ? null : item.key)}
                  onMouseEnter={() => {
                    if (openMenu && openMenu !== item.key) setOpenMenu(item.key);
                  }}
                  className={`rounded px-2.5 py-1 text-[12px] transition ${
                    isOpen
                      ? 'bg-[#282420] text-[#F2ECE1]'
                      : 'text-[#B5AEA4] hover:bg-[#22201D] hover:text-[#ECE7DF]'
                  }`}
                >
                  {item.label}
                </button>

                {isOpen && (
                  <div className="absolute top-8 left-0 z-50 w-72 rounded-lg border border-[#38332D] bg-[#1D1C1A] p-1.5 shadow-[0_16px_42px_rgba(0,0,0,0.65)]">
                    {item.key === 'file' && (
                      <>
                        <MenuItem label={t(lang, 'newGameEmpty')} onSelect={() => runAction(onNewGame)} />
                        <MenuItem
                          label={t(lang, 'openPgnFile')}
                          shortcut="Ctrl+O"
                          onSelect={() => runAction(onOpenPgnFile)}
                        />
                        {onOpenWelcomeModal && (
                          <MenuItem
                            label={
                              lang === 'nl'
                                ? 'Spelersprofiel & Welkomstscherm...'
                                : 'Player Profile & Welcome...'
                            }
                            onSelect={() => runAction(onOpenWelcomeModal)}
                          />
                        )}
                        {onSetDefaultPgnApp && (
                          <MenuItem
                            label={
                              lang === 'nl'
                                ? 'Standaard .pgn-opener instellen...'
                                : 'Set as Default .pgn Opener...'
                            }
                            onSelect={() => runAction(onSetDefaultPgnApp)}
                          />
                        )}
                        <MenuItem
                          label={
                            lang === 'nl'
                              ? 'Database Browser openen...'
                              : 'Open Database Browser...'
                          }
                          shortcut="Ctrl+D"
                          accent
                          onSelect={() => runAction(onOpenDatabaseBrowser)}
                        />
                        <MenuItem
                          label={
                            lang === 'nl'
                              ? 'Download Hub (TWIC, Boeken, Engines)...'
                              : 'Download Hub (TWIC, Books, Engines)...'
                          }
                          accent
                          onSelect={() => runAction(onOpenDownloadHub)}
                        />
                        <MenuItem
                          label={t(lang, 'saveAsPgn')}
                          shortcut="Ctrl+S"
                          onSelect={() => runAction(onSavePgnFile)}
                        />
                        {onExportPdf && (
                          <MenuItem
                            label={
                              lang === 'nl'
                                ? 'Exporteer Partijrapport als .PDF...'
                                : 'Export Game Report as .PDF...'
                            }
                            onSelect={() => runAction(onExportPdf)}
                          />
                        )}
                        <MenuItem
                          label={t(lang, 'saveToMyGames')}
                          onSelect={() => runAction(onSaveToLibrary)}
                        />
                        <MenuDivider />
                        <MenuItem label={t(lang, 'copyFullPgn')} onSelect={() => runAction(onCopyPgn)} />
                        <MenuItem
                          label={t(lang, 'copyCurrentFen')}
                          onSelect={() => runAction(onCopyFen)}
                        />
                      </>
                    )}

                    {item.key === 'board' && (
                      <>
                        <MenuItem
                          label={t(lang, 'boardSetupMenu')}
                          accent
                          onSelect={() => runAction(onOpenBoardSetup)}
                        />
                        <MenuItem
                          label={t(lang, 'flipBoard')}
                          shortcut="F"
                          onSelect={() => runAction(onFlipBoard)}
                        />
                        <MenuItem
                          label={t(lang, 'xrayMenu')}
                          shortcut="X"
                          checked={showXRay}
                          onSelect={() => runAction(onToggleXRay)}
                        />
                        <MenuItem
                          label={t(lang, 'showEngineArrowsMenu')}
                          checked={showEngineArrows}
                          onSelect={() => runAction(onToggleEngineArrows)}
                        />
                        <MenuItem
                          label={t(lang, 'studioSound')}
                          checked={soundEnabled}
                          onSelect={() => runAction(onToggleSound)}
                        />
                        <MenuItem
                          label={
                            lang === 'nl'
                              ? 'Eigen Thema & Kleuren Studio...'
                              : 'Custom Theme & Color Studio...'
                          }
                          accent
                          onSelect={() => runAction(onOpenThemeStudio)}
                        />
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'interfaceTheme')} />
                        <MenuItem
                          label={t(lang, 'uiThemeDark')}
                          checked={uiTheme === 'dark'}
                          onSelect={() => runAction(() => onChangeUiTheme('dark'))}
                        />
                        <MenuItem
                          label={t(lang, 'uiThemeDarkCool')}
                          checked={uiTheme === 'dark_cool'}
                          onSelect={() => runAction(() => onChangeUiTheme('dark_cool'))}
                        />
                        <MenuItem
                          label={t(lang, 'uiThemeLight')}
                          checked={uiTheme === 'light'}
                          onSelect={() => runAction(() => onChangeUiTheme('light'))}
                        />
                        <MenuItem
                          label={t(lang, 'uiThemeLightCool')}
                          checked={uiTheme === 'light_cool'}
                          onSelect={() => runAction(() => onChangeUiTheme('light_cool'))}
                        />
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'chessPieces')} />
                        {PIECE_SETS.map((ps) => (
                          <MenuItem
                            key={ps.id}
                            label={lang === 'nl' ? ps.nameNl : ps.name}
                            checked={pieceSet === ps.id}
                            onSelect={() =>
                              runAction(() => {
                                onChangePieceSet(ps.id);
                                if (ps.id === 'custom_tint') onOpenThemeStudio();
                              })
                            }
                          />
                        ))}
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'boardTheme')} />
                        {Object.values(BOARD_THEMES).map((bt) => (
                          <MenuItem
                            key={bt.id}
                            label={lang === 'nl' ? bt.nameNl : bt.name}
                            checked={boardTheme === bt.id}
                            onSelect={() =>
                              runAction(() => {
                                onChangeBoardTheme(bt.id);
                                if (bt.id === 'custom') onOpenThemeStudio();
                              })
                            }
                          />
                        ))}
                      </>
                    )}

                    {item.key === 'analysis' && (
                      <>
                        <MenuItem
                          label={t(lang, 'manageEnginesMenu')}
                          accent
                          onSelect={() => runAction(onOpenEngineManager)}
                        />
                        <MenuDivider />
                        <MenuItem
                          label={isAnalyzing ? t(lang, 'pauseEngines') : t(lang, 'startEngines')}
                          shortcut="Space"
                          checked={isAnalyzing}
                          onSelect={() => runAction(onToggleAnalysis)}
                        />
                        <MenuItem
                          label={t(lang, 'threatAnalysis')}
                          shortcut="T"
                          checked={isThreatMode}
                          onSelect={() => runAction(onToggleThreat)}
                        />
                        <MenuItem
                          label={t(lang, 'blindCalcMenu')}
                          shortcut="B"
                          checked={blindCalcMode}
                          onSelect={() => runAction(onToggleBlindCalc)}
                        />
                        <MenuDivider />
                        <MenuItem
                          label={t(lang, 'horizonMenu')}
                          accent
                          onSelect={() => runAction(onRunHorizonExplore)}
                        />
                        <MenuItem
                          label="Engine Match Arena..."
                          onSelect={() => runAction(() => onOpenPanel('engineMatch'))}
                        />
                        <MenuItem
                          label={
                            lang === 'nl'
                              ? 'Tegenstander Scouting Dossier...'
                              : 'Opponent Scouting Dossier...'
                          }
                          accent
                          onSelect={() => runAction(onOpenOpponentPrep)}
                        />
                        <MenuItem
                          label={t(lang, 'quickReview')}
                          onSelect={() => runAction(() => onRunBatchReview(160))}
                        />
                        <MenuItem
                          label={t(lang, 'deepReview')}
                          onSelect={() => runAction(() => onRunBatchReview(450))}
                        />
                      </>
                    )}

                    {item.key === 'workspace' && (
                      <>
                        <MenuSectionLabel text={t(lang, 'workspacePresets')} />
                        {(
                          [
                            'analysis',
                            'studio',
                            'focus',
                            'preparation',
                            'play',
                            'lichess-bot',
                          ] as WorkspacePresetId[]
                        ).map((pid) => (
                          <MenuItem
                            key={pid}
                            label={presetLabels[pid]}
                            checked={activePreset === pid}
                            onSelect={() => runAction(() => onApplyPreset(pid))}
                          />
                        ))}
                        {onOpenRepertoire && (
                          <MenuItem
                            label={
                              lang === 'nl'
                                ? 'Repertoire & SRS Studio...'
                                : 'Repertoire & SRS Studio...'
                            }
                            onSelect={() => runAction(onOpenRepertoire)}
                          />
                        )}
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'openFocusPanel')} />
                        {allPanels.map((p) => (
                          <MenuItem
                            key={p.id}
                            label={p.label}
                            onSelect={() => runAction(() => onOpenPanel(p.id))}
                          />
                        ))}
                        <MenuDivider />
                        <MenuItem
                          label={t(lang, 'saveCurrentLayout')}
                          accent
                          onSelect={() => runAction(onSaveCustomLayout)}
                        />
                        {hasCustomSavedLayout && (
                          <MenuItem
                            label={t(lang, 'restoreSavedLayout')}
                            onSelect={() => runAction(onRestoreCustomLayout)}
                          />
                        )}
                      </>
                    )}

                    {item.key === 'help' && (
                      <>
                        <MenuItem
                          label={t(lang, 'openUserGuide')}
                          shortcut="F1"
                          accent
                          onSelect={() => runAction(onOpenHelpManual)}
                        />
                        <MenuItem
                          label={t(lang, 'openCommandPalette')}
                          shortcut="Ctrl+K"
                          onSelect={() => runAction(onOpenCommandPalette)}
                        />
                        {onOpenWelcomeModal && (
                          <MenuItem
                            label={
                              lang === 'nl'
                                ? 'Welkomstscherm & Nieuw...'
                                : "Welcome & What's New..."
                            }
                            onSelect={() => runAction(onOpenWelcomeModal)}
                          />
                        )}
                        <MenuItem
                          label={t(lang, 'checkForUpdates')}
                          onSelect={() => runAction(onOpenUpdateModal)}
                        />
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'languageSection')} />
                        <MenuItem
                          label={t(lang, 'langEnglish')}
                          checked={lang === 'en'}
                          onSelect={() => runAction(() => onChangeLanguage('en'))}
                        />
                        <MenuItem
                          label={t(lang, 'langDutch')}
                          checked={lang === 'nl'}
                          onSelect={() => runAction(() => onChangeLanguage('nl'))}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Center: 1-Click Mode Switcher + Focus Toggle + Command Palette */}
      <div className="app-no-drag flex items-center gap-1.5">
        <div className="flex items-center rounded-md border border-[#2B2824] bg-[#181715] p-0.5">
          {(
            [
              {
                id: 'studio' as WorkspacePresetId,
                label: lang === 'nl' ? 'Shamata Studio' : 'Shamata Studio',
                active: activePreset === 'studio' || activePreset === 'analysis',
              },
              {
                id: 'preparation' as WorkspacePresetId,
                label: lang === 'nl' ? 'Voorbereiding' : 'Preparation',
                active: activePreset === 'preparation',
              },
              {
                id: 'play' as WorkspacePresetId,
                label: lang === 'nl' ? 'Spelen & Coach' : 'Play & Coach',
                active: activePreset === 'play',
              },
              {
                id: 'lichess-bot' as WorkspacePresetId,
                label: 'Lichess Bot',
                active: activePreset === 'lichess-bot',
              },
            ]
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onApplyPreset(mode.id)}
              className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium transition ${
                mode.active
                  ? 'bg-[#2C251D] text-[#EBC288] shadow-sm'
                  : 'text-[#8E877E] hover:text-[#ECE7DF]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onApplyPreset(activePreset === 'focus' ? 'studio' : 'focus')}
          title={lang === 'nl' ? 'Focus / Zen-modus' : 'Focus / Zen Mode'}
          className={`hidden whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium transition md:inline-flex ${
            activePreset === 'focus'
              ? 'border-[#C99A5B] bg-[#2C251D] text-[#EBC288]'
              : 'border-[#2B2824] bg-[#1C1B19] text-[#9A938A] hover:border-[#C99A5B]/55 hover:text-[#F2ECE1]'
          }`}
        >
          Focus
        </button>
        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Command Palette (Ctrl+K)"
          className="flex items-center gap-1 whitespace-nowrap rounded-md border border-[#2B2824] bg-[#1C1B19] px-2 py-1 font-mono text-[10.5px] text-[#857E75] transition hover:border-[#C99A5B]/55 hover:text-[#F2ECE1]"
        >
          <Command className="h-3 w-3" />
          <span className="hidden sm:inline">Ctrl+K</span>
        </button>
      </div>

      {/* Right: Update Pill + Quick Light/Dark Toggle + Window Controls */}
      <div className="app-no-drag flex items-center gap-1">
        {availableUpdateVersion && (
          <button
            onClick={onOpenUpdateModal}
            className="mr-1 flex items-center gap-1 rounded-md border border-[#C99A5B]/60 bg-[#282016] px-2 py-1 text-[11px] font-semibold text-[#EBC288] transition hover:border-[#C99A5B]"
            title={t(lang, 'checkForUpdates')}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#C99A5B]" />
            <span>Update v{availableUpdateVersion}</span>
          </button>
        )}
        <button
          onClick={() => {
            const order: UiThemeId[] = ['dark', 'dark_cool', 'light', 'light_cool'];
            const next = order[(order.indexOf(uiTheme) + 1) % order.length];
            onChangeUiTheme(next);
          }}
          title={
            uiTheme === 'dark'
              ? t(lang, 'uiThemeDarkCool')
              : uiTheme === 'dark_cool'
                ? t(lang, 'uiThemeLight')
                : uiTheme === 'light'
                  ? t(lang, 'uiThemeLightCool')
                  : t(lang, 'uiThemeDark')
          }
          className="rounded p-1.5 text-[#8E877E] transition hover:bg-[#272421] hover:text-[#C99A5B]"
        >
          {uiTheme === 'dark' || uiTheme === 'dark_cool' ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>

        {isElectron && (
          <>
            <button
              onClick={() => window.shamata?.windowMinimize()}
              className="rounded p-1.5 text-[#8E877E] transition hover:bg-[#272421] hover:text-[#ECE7DF]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => window.shamata?.windowMaximizeToggle()}
              className="rounded p-1.5 text-[#8E877E] transition hover:bg-[#272421] hover:text-[#ECE7DF]"
            >
              <Square className="h-3 w-3" />
            </button>
            <button
              onClick={() => window.shamata?.windowClose()}
              className="rounded p-1.5 text-[#8E877E] transition hover:bg-[#B4443E] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </header>
  );
});
