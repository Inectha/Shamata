import {
  Check,
  Command,
  Cpu,
  Crown,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Pencil,
  RefreshCw,
  Square,
  Sun,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { t } from '../core/i18n';
import type { NamedCustomPresetV4 } from '../core/layoutMigration';
import { getUiThemeMeta, UI_THEMES } from '../core/themePresets';
import type { UseEBoardControllerResult } from '../hooks/useEBoardController';
import type {
  BoardBarModeId,
  BoardThemeId,
  LanguageId,
  PieceSetId,
  UiThemeId,
  WorkspacePresetId,
} from '../types/chess';
import { BOARD_THEMES, PIECE_SETS } from './ChessPieces';
import {
  EBoardStatusPopover,
  getFsmStatusLabel,
  getStatusDotTone,
} from './eboard/EBoardStatusPopover';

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
  | 'lichessBot'
  | 'eboard';

interface StudioTopBarProps {
  lang: LanguageId;
  hidden?: boolean;
  activePreset: WorkspacePresetId;
  focusActive: boolean;
  broadcastPresentationActive: boolean;
  boardBarMode: BoardBarModeId;
  showBoardPlayerStrips: boolean;
  showBoardTransportBar: boolean;
  openPanelIds: ReadonlySet<string>;
  hasCustomSavedLayout: boolean;
  customPresets: NamedCustomPresetV4[];
  openWorkspacePresetInputSignal?: number;
  soundEnabled: boolean;
  showXRay: boolean;
  blindCalcMode: boolean;
  isAnalyzing: boolean;
  isThreatMode: boolean;
  showEngineArrows: boolean;
  showBoardMoveBadge?: boolean;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  uiTheme: UiThemeId;
  onChangeLanguage: (lang: LanguageId) => void;
  onChangeUiTheme: (theme: UiThemeId) => void;
  onApplyPreset: (preset: WorkspacePresetId) => void;
  onToggleFocus: () => void;
  onToggleBroadcastPresentation: () => void;
  onChangeBoardBarMode: (mode: BoardBarModeId) => void;
  onToggleBoardPlayerStrips: () => void;
  onToggleBoardTransportBar: () => void;
  onSaveCustomLayout: () => void;
  onRestoreCustomLayout: () => void;
  onSaveNamedPreset: (name: string) => void;
  onApplyNamedPreset: (id: string) => void;
  onRenameNamedPreset: (id: string, newName: string) => void;
  onOverwriteNamedPreset: (id: string) => void;
  onDeleteNamedPreset: (id: string) => void;
  onOpenPanel: (panelId: PanelId) => void;
  onTogglePanel: (panelId: PanelId) => void;
  onOpenCommandPalette: () => void;
  onOpenBoardSetup: () => void;
  onOpenDatabaseBrowser: () => void;
  onOpenDownloadHub: () => void;
  onOpenLiveBroadcasts?: () => void;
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
  onToggleBoardMoveBadge?: () => void;
  onRunHorizonExplore: () => void;
  onRunBatchReview: (movetimeMs: number) => void;
  onChangePieceSet: (set: PieceSetId) => void;
  onChangeBoardTheme: (theme: BoardThemeId) => void;
  eboard?: UseEBoardControllerResult;
}

type MenuKey = 'file' | 'board' | 'analysis' | 'workspace' | 'help' | null;

const MenuItem: React.FC<{
  label: string;
  shortcut?: string;
  checked?: boolean;
  accent?: boolean;
  compact?: boolean;
  onSelect: () => void;
}> = ({ label, shortcut, checked, accent, compact, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    title={label}
    className={`flex w-full min-w-0 items-center justify-between gap-2 rounded px-2 ${compact ? 'py-[2px]' : 'py-[3px]'} text-left text-[12px] leading-4 text-[var(--sh-text-primary)] transition hover:bg-[var(--sh-bg-elevated)]`}
  >
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        {checked && <Check className="h-3.5 w-3.5 text-[var(--sh-accent-text,#C99A5B)]" />}
      </span>
      <span
        title={label}
        className={`min-w-0 truncate ${accent ? 'font-medium text-[var(--sh-accent-text,#EBC288)]' : ''}`}
      >
        {label}
      </span>
    </span>
    {shortcut && (
      <span className="shrink-0 font-mono text-[10.5px] text-[var(--sh-text-muted)]">
        {shortcut}
      </span>
    )}
  </button>
);

const MenuDivider: React.FC = () => (
  <div className="my-0.5 border-t border-[var(--sh-border-subtle)]" />
);

const MenuSectionLabel: React.FC<{ text: string }> = ({ text }) => (
  <div className="px-2 py-0.5 text-[10px] leading-none font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
    {text}
  </div>
);

export const StudioTopBar: React.FC<StudioTopBarProps> = React.memo(({
  lang,
  hidden = false,
  activePreset,
  focusActive,
  broadcastPresentationActive,
  boardBarMode,
  showBoardPlayerStrips,
  showBoardTransportBar,
  openPanelIds,
  hasCustomSavedLayout,
  customPresets,
  openWorkspacePresetInputSignal,
  soundEnabled,
  showXRay,
  blindCalcMode,
  isAnalyzing,
  isThreatMode,
  showEngineArrows,
  showBoardMoveBadge = true,
  pieceSet,
  boardTheme,
  uiTheme,
  onChangeLanguage,
  onChangeUiTheme,
  onApplyPreset,
  onToggleFocus,
  onToggleBroadcastPresentation,
  onChangeBoardBarMode,
  onToggleBoardPlayerStrips,
  onToggleBoardTransportBar,
  onSaveCustomLayout,
  onRestoreCustomLayout,
  onSaveNamedPreset,
  onApplyNamedPreset,
  onRenameNamedPreset,
  onOverwriteNamedPreset,
  onDeleteNamedPreset,
  onOpenPanel,
  onTogglePanel,
  onOpenCommandPalette,
  onOpenBoardSetup,
  onOpenDatabaseBrowser,
  onOpenDownloadHub,
  onOpenLiveBroadcasts,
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
  onToggleBoardMoveBadge,
  onRunHorizonExplore,
  onRunBatchReview,
  onChangePieceSet,
  onChangeBoardTheme,
  eboard,
}) => {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [newPresetName, setNewPresetName] = useState('');
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editingPresetName, setEditingPresetName] = useState('');
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const presetInputRef = useRef<HTMLInputElement>(null);
  const eboardPillRef = useRef<HTMLButtonElement>(null);
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const isElectron = typeof window !== 'undefined' && Boolean(window.shamata);

  useEffect(() => {
    if (hidden) setOpenMenu(null);
  }, [hidden]);

  useEffect(() => {
    if (!openWorkspacePresetInputSignal || hiddenRef.current) return;
    setOpenMenu('workspace');
    setTimeout(() => presetInputRef.current?.focus(), 0);
  }, [openWorkspacePresetInputSignal]);

  const pillarLabels: Record<WorkspacePresetId, string> = {
    analysis: t(lang, 'pillarAnalysis'),
    prep: t(lang, 'pillarPrep'),
    arena: t(lang, 'pillarArena'),
    live: t(lang, 'pillarLive'),
  };

  const allPanelsCatalog: Array<{ id: PanelId; label: string }> = [
    { id: 'board', label: t(lang, 'panelBoard') },
    { id: 'tree', label: t(lang, 'panelTree') },
    { id: 'graph', label: t(lang, 'panelGraph') },
    { id: 'studio', label: t(lang, 'panelStudio') },
    { id: 'engines', label: t(lang, 'panelEngines') },
    { id: 'preparation', label: t(lang, 'panelPreparation') },
    { id: 'play', label: t(lang, 'panelPlay') },
    { id: 'engineMatch', label: 'Engine Match Arena' },
    { id: 'horizon', label: 'Horizon Minimax' },
    { id: 'database', label: 'Database Browser' },
    { id: 'opponentPrep', label: lang === 'nl' ? 'Tegenstander Scout' : 'Opponent Scout' },
    { id: 'repertoire', label: 'Repertoire Studio' },
    { id: 'lichessBot', label: 'Lichess Bot Studio' },
    { id: 'eboard', label: t(lang, 'eboardVirtualMenu') },
  ];

  const broadcastEligible = activePreset === 'analysis' || activePreset === 'live';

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

  const handleCreateNamedPreset = () => {
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    onSaveNamedPreset(trimmed);
    setNewPresetName('');
  };

  const handleCommitRename = (id: string) => {
    const trimmed = editingPresetName.trim();
    if (trimmed) {
      onRenameNamedPreset(id, trimmed);
    }
    setEditingPresetId(null);
    setEditingPresetName('');
  };

  return (
    <header
      aria-hidden={hidden || undefined}
      className={`app-drag-region relative z-40 h-9 w-full min-w-0 shrink-0 items-center justify-between gap-1.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2.5 select-none ${
        hidden ? 'hidden' : 'flex'
      }`}
    >
      {/* Left: Brand + Clean 5-Menu Desktop Menubar */}
      <div ref={menuContainerRef} className="flex min-w-0 shrink items-center gap-1.5 min-[1340px]:gap-3">
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--sh-accent-text,#C99A5B)]/45 bg-[var(--sh-bg-elevated)]">
            <Crown className="h-3 w-3 text-[var(--sh-accent-text,#C99A5B)]" />
          </div>
          <span className="font-display hidden text-[17px] font-semibold tracking-wider text-[var(--sh-text-primary)] min-[1340px]:inline">
            SHAMATA
          </span>
        </div>

        <nav className="app-no-drag flex min-w-0 shrink items-center gap-0.5">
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
            const menuWidthClass =
              item.key === 'board'
                ? 'w-[430px]'
                : item.key === 'workspace'
                  ? 'w-[420px]'
                  : 'w-72';
            return (
              <div key={item.key} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(isOpen ? null : item.key)}
                  onMouseEnter={() => {
                    if (openMenu && openMenu !== item.key) setOpenMenu(item.key);
                  }}
                  className={`whitespace-nowrap rounded px-1.5 py-1 text-[12px] transition min-[1340px]:px-2.5 ${
                    isOpen
                      ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                      : 'text-[var(--sh-text-secondary)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  {item.label}
                </button>

                {isOpen && (
                  <div
                    className={`absolute top-8 left-0 z-50 max-h-[calc(100vh-3.25rem)] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] p-1 shadow-[0_16px_42px_rgba(0,0,0,0.65)] ${menuWidthClass}`}
                  >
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
                        {onOpenLiveBroadcasts && (
                          <MenuItem
                            label={
                              lang === 'nl'
                                ? 'Live Toernooien (Broadcasts)...'
                                : 'Live Tournaments (Broadcasts)...'
                            }
                            onSelect={() => runAction(onOpenLiveBroadcasts)}
                          />
                        )}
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
                        <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
                          <MenuItem
                            label={t(lang, 'boardSetupMenu')}
                            accent
                            compact
                            onSelect={() => runAction(onOpenBoardSetup)}
                          />
                          {eboard && (
                            <MenuItem
                              label={t(lang, 'eboardSetupMenu')}
                              compact
                              onSelect={() => runAction(eboard.openSetupModal)}
                            />
                          )}
                          <MenuItem
                            label={t(lang, 'flipBoard')}
                            shortcut="F"
                            compact
                            onSelect={() => runAction(onFlipBoard)}
                          />
                          <MenuItem
                            label={t(lang, 'studioSound')}
                            checked={soundEnabled}
                            compact
                            onSelect={() => runAction(onToggleSound)}
                          />
                          <MenuItem
                            label={t(lang, 'xrayMenu')}
                            shortcut="X"
                            checked={showXRay}
                            compact
                            onSelect={() => runAction(onToggleXRay)}
                          />
                          <MenuItem
                            label={t(lang, 'showEngineArrowsMenu')}
                            checked={showEngineArrows}
                            compact
                            onSelect={() => runAction(onToggleEngineArrows)}
                          />
                          {onToggleBoardMoveBadge && (
                            <MenuItem
                              label={t(lang, 'boardBadgeToggle')}
                              checked={Boolean(showBoardMoveBadge)}
                              compact
                              onSelect={() => runAction(onToggleBoardMoveBadge)}
                            />
                          )}
                        </div>
                        <MenuItem
                          label={
                            lang === 'nl'
                              ? 'Eigen Thema & Kleuren Studio...'
                              : 'Custom Theme & Color Studio...'
                          }
                          accent
                          compact
                          onSelect={() => runAction(onOpenThemeStudio)}
                        />
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'boardBarsSection')} />
                        <div
                          role="group"
                          aria-label={t(lang, 'boardBarsSection')}
                          className="grid grid-cols-4 gap-1 px-1 py-0.5"
                        >
                          {(
                            [
                              {
                                id: 'auto' as const,
                                label: t(lang, 'boardBarAuto'),
                                tooltip: t(lang, 'boardBarAutoTooltip'),
                              },
                              {
                                id: 'stacked' as const,
                                label: t(lang, 'boardBarStacked'),
                                tooltip: t(lang, 'boardBarStackedTooltip'),
                              },
                              {
                                id: 'side_rail' as const,
                                label: t(lang, 'boardBarSideRail'),
                                tooltip: t(lang, 'boardBarSideRailTooltip'),
                              },
                              {
                                id: 'hidden' as const,
                                label: t(lang, 'boardBarHidden'),
                                tooltip: t(lang, 'boardBarHiddenTooltip'),
                              },
                            ]
                          ).map((opt) => {
                            const active = boardBarMode === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid={`board-bar-mode-${opt.id}`}
                                aria-pressed={active}
                                title={`${opt.label} — ${opt.tooltip}`}
                                onClick={() => runAction(() => onChangeBoardBarMode(opt.id))}
                                className={`truncate whitespace-nowrap rounded border px-1.5 py-0.5 text-center text-[11px] leading-4 font-medium transition ${
                                  active
                                    ? 'border-[var(--sh-accent-text,#C99A5B)]/60 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text,#EBC288)]'
                                    : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        <div
                          className={`mt-1 grid grid-cols-2 gap-1 ${
                            boardBarMode === 'hidden' ? 'pointer-events-none opacity-45' : ''
                          }`}
                        >
                          <MenuItem
                            label={t(lang, 'boardShowPlayerStrips')}
                            checked={showBoardPlayerStrips}
                            compact
                            onSelect={() => runAction(onToggleBoardPlayerStrips)}
                          />
                          <MenuItem
                            label={t(lang, 'boardShowTransportBar')}
                            checked={showBoardTransportBar}
                            compact
                            onSelect={() => runAction(onToggleBoardTransportBar)}
                          />
                        </div>
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'interfaceTheme')} />
                        <div className="grid grid-cols-2 gap-x-1">
                          {UI_THEMES.map((ut) => (
                            <MenuItem
                              key={ut.id}
                              label={lang === 'nl' ? ut.nameNl : ut.name}
                              checked={uiTheme === ut.id}
                              compact
                              onSelect={() => runAction(() => onChangeUiTheme(ut.id))}
                            />
                          ))}
                        </div>
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'chessPieces')} />
                        <div className="grid grid-cols-2 gap-x-1">
                          {PIECE_SETS.map((ps) => (
                            <MenuItem
                              key={ps.id}
                              label={lang === 'nl' ? ps.nameNl : ps.name}
                              checked={pieceSet === ps.id}
                              compact
                              onSelect={() =>
                                runAction(() => {
                                  onChangePieceSet(ps.id);
                                  if (ps.id === 'custom_tint') onOpenThemeStudio();
                                })
                              }
                            />
                          ))}
                        </div>
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'boardTheme')} />
                        <div className="grid grid-cols-2 gap-x-1">
                          {Object.values(BOARD_THEMES).map((bt) => (
                            <MenuItem
                              key={bt.id}
                              label={lang === 'nl' ? bt.nameNl : bt.name}
                              checked={boardTheme === bt.id}
                              compact
                              onSelect={() =>
                                runAction(() => {
                                  onChangeBoardTheme(bt.id);
                                  if (bt.id === 'custom') onOpenThemeStudio();
                                })
                              }
                            />
                          ))}
                        </div>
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
                          label={
                            lang === 'nl'
                              ? 'Shamata Broadcast Analyse...'
                              : 'Shamata Broadcast Analysis...'
                          }
                          accent
                          onSelect={() => runAction(() => onRunBatchReview(600))}
                        />
                      </>
                    )}

                    {item.key === 'workspace' && (
                      <>
                        <MenuSectionLabel text={t(lang, 'workspacePresets')} />
                        <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
                          {(['analysis', 'prep', 'arena', 'live'] as WorkspacePresetId[]).map(
                            (pid, idx) => (
                              <MenuItem
                                key={pid}
                                label={pillarLabels[pid]}
                                shortcut={`Alt+${idx + 1}`}
                                checked={activePreset === pid}
                                onSelect={() => runAction(() => onApplyPreset(pid))}
                              />
                            )
                          )}
                        </div>
                        <MenuItem
                          label={t(lang, 'focusActive')}
                          shortcut="F11"
                          checked={focusActive}
                          onSelect={() => runAction(onToggleFocus)}
                        />
                        {broadcastEligible && (
                          <MenuItem
                            label={t(lang, 'broadcastPresentation')}
                            checked={broadcastPresentationActive}
                            onSelect={() => runAction(onToggleBroadcastPresentation)}
                          />
                        )}
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'workspacePanelsSection')} />
                        <div className="grid grid-cols-2 gap-x-1 gap-y-0.5">
                          {allPanelsCatalog.map((p) => (
                            <MenuItem
                              key={p.id}
                              label={p.label}
                              checked={openPanelIds.has(p.id)}
                              onSelect={() => runAction(() => onTogglePanel(p.id))}
                            />
                          ))}
                        </div>
                        <MenuDivider />
                        <MenuSectionLabel text={t(lang, 'namedPresetsSection')} />
                        <div className="px-1.5 py-1">
                          <div className="flex items-center gap-1">
                            <input
                              ref={presetInputRef}
                              type="text"
                              data-testid="named-preset-input"
                              value={newPresetName}
                              onChange={(e) => setNewPresetName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCreateNamedPreset();
                                }
                              }}
                              placeholder={t(lang, 'namedPresetPlaceholder')}
                              className="min-w-0 flex-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 text-[11.5px] text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-[var(--sh-accent-text,#C99A5B)] focus:outline-none"
                            />
                            <button
                              type="button"
                              data-testid="named-preset-save-btn"
                              disabled={!newPresetName.trim()}
                              onClick={handleCreateNamedPreset}
                              className="shrink-0 rounded bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--sh-accent-text,#EBC288)] transition hover:opacity-90 disabled:opacity-40"
                            >
                              {t(lang, 'namedPresetSaveBtn')}
                            </button>
                          </div>

                          {customPresets.length === 0 ? (
                            <p className="mt-1.5 px-0.5 text-[11px] text-[var(--sh-text-muted)]">
                              {t(lang, 'namedPresetEmpty')}
                            </p>
                          ) : (
                            <div className="mt-1.5 max-h-28 space-y-1 overflow-y-auto">
                              {customPresets.map((preset) => (
                                <div
                                  key={preset.id}
                                  data-testid={`named-preset-row-${preset.id}`}
                                  className="flex items-center justify-between gap-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-1.5 py-1"
                                >
                                  {editingPresetId === preset.id ? (
                                    <div className="flex min-w-0 flex-1 items-center gap-1">
                                      <input
                                        type="text"
                                        value={editingPresetName}
                                        autoFocus
                                        onChange={(e) => setEditingPresetName(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleCommitRename(preset.id);
                                          } else if (e.key === 'Escape') {
                                            e.stopPropagation();
                                            setEditingPresetId(null);
                                          }
                                        }}
                                        className="min-w-0 flex-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-1.5 py-0.5 text-[11px] text-[var(--sh-text-primary)] focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        title={t(lang, 'saveBtn')}
                                        onClick={() => handleCommitRename(preset.id)}
                                        className="rounded p-0.5 text-[var(--sh-status-success,#88AE78)] hover:bg-[var(--sh-bg-elevated)]"
                                      >
                                        <Check className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        title={t(lang, 'cancel')}
                                        onClick={() => setEditingPresetId(null)}
                                        className="rounded p-0.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)]"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          runAction(() => onApplyNamedPreset(preset.id))
                                        }
                                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11.5px] text-[var(--sh-text-primary)] hover:text-[var(--sh-accent-text,#EBC288)]"
                                        title={`${t(lang, 'namedPresetApply')}: ${preset.name}`}
                                      >
                                        <span className="truncate font-medium">
                                          {preset.name}
                                        </span>
                                        <span className="shrink-0 rounded bg-[var(--sh-bg-elevated)] px-1 py-0.5 font-mono text-[9.5px] text-[var(--sh-text-muted)] uppercase">
                                          {pillarLabels[preset.basePillar]}
                                        </span>
                                      </button>
                                      <div className="flex shrink-0 items-center gap-0.5">
                                        <button
                                          type="button"
                                          title={t(lang, 'namedPresetRename')}
                                          onClick={() => {
                                            setEditingPresetId(preset.id);
                                            setEditingPresetName(preset.name);
                                          }}
                                          className="rounded p-1 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
                                        >
                                          <Pencil className="h-3 w-3" />
                                        </button>
                                        <button
                                          type="button"
                                          title={t(lang, 'namedPresetUpdate')}
                                          onClick={() => onOverwriteNamedPreset(preset.id)}
                                          className="rounded p-1 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-accent-text,#EBC288)]"
                                        >
                                          <RefreshCw className="h-3 w-3" />
                                        </button>
                                        <button
                                          type="button"
                                          title={t(lang, 'namedPresetDelete')}
                                          onClick={() => onDeleteNamedPreset(preset.id)}
                                          className="rounded p-1 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-status-danger,#E07A73)]"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    </>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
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
                        <MenuItem
                          label={t(lang, 'resetActiveWorkspace')}
                          onSelect={() => runAction(() => onApplyPreset(activePreset))}
                        />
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

      {/* Center: 4-Pillar Workspace Switcher + Orthogonal Focus & Broadcast Presentation */}
      <div className="app-no-drag flex min-w-0 shrink items-center gap-1 min-[1340px]:gap-1.5">
        <div className="flex min-w-0 shrink items-center rounded-md border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-0.5">
          {(
            [
              {
                id: 'analysis' as WorkspacePresetId,
                label: t(lang, 'pillarAnalysis'),
                active: activePreset === 'analysis',
              },
              {
                id: 'prep' as WorkspacePresetId,
                label: t(lang, 'pillarPrep'),
                active: activePreset === 'prep',
              },
              {
                id: 'arena' as WorkspacePresetId,
                label: t(lang, 'pillarArena'),
                active: activePreset === 'arena',
              },
              {
                id: 'live' as WorkspacePresetId,
                label: t(lang, 'pillarLive'),
                active: activePreset === 'live',
              },
            ]
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              data-testid={`pillar-btn-${mode.id}`}
              aria-pressed={mode.active}
              onClick={() => onApplyPreset(mode.id)}
              className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium transition min-[1340px]:px-2.5 ${
                mode.active
                  ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text,#EBC288)] shadow-sm'
                  : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          data-testid="topbar-focus-btn"
          aria-pressed={focusActive}
          title={t(lang, 'focusToggleTooltip')}
          aria-label={t(lang, 'focusToggleTooltip')}
          onClick={onToggleFocus}
          className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-1 text-[11px] font-medium transition ${
            focusActive
              ? 'border-[var(--sh-accent-text,#C99A5B)]/60 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text,#EBC288)]'
              : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
          }`}
        >
          {focusActive ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
          <span className="hidden min-[1340px]:inline">Focus</span>
        </button>

        {broadcastEligible && (
          <button
            type="button"
            data-testid="topbar-broadcast-presentation-btn"
            aria-pressed={broadcastPresentationActive}
            title={t(lang, 'broadcastPresentationTooltip')}
            aria-label={t(lang, 'broadcastPresentationTooltip')}
            onClick={onToggleBroadcastPresentation}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-1 text-[11px] font-medium transition ${
              broadcastPresentationActive
                ? 'border-[var(--sh-accent-text,#C99A5B)]/60 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text,#EBC288)]'
                : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <Tv className="h-3 w-3" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Command Palette (Ctrl+K)"
          aria-label="Command Palette (Ctrl+K)"
          className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-1.5 py-1 font-mono text-[10.5px] text-[var(--sh-text-muted)] transition hover:border-[var(--sh-accent-text,#C99A5B)]/55 hover:text-[var(--sh-text-primary)] min-[1340px]:px-2"
        >
          <Command className="h-3 w-3 shrink-0" />
          <span className="hidden min-[1340px]:inline">Ctrl+K</span>
        </button>
      </div>

      {/* Right: E-Board Active Pill + Update Pill + Quick Light/Dark Toggle + Window Controls */}
      <div className="app-no-drag flex shrink-0 items-center gap-1">
        {eboard?.isActive && (
          <>
            <button
              ref={eboardPillRef}
              type="button"
              data-testid="topbar-eboard-pill"
              aria-expanded={eboard.statusPopoverOpen}
              aria-label={`${eboard.capabilities.displayName} · ${getFsmStatusLabel(lang, eboard)}`}
              title={`${eboard.capabilities.displayName} · ${getFsmStatusLabel(lang, eboard)}`}
              onClick={() => eboard.setStatusPopoverOpen((v) => !v)}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-1 text-[11px] font-medium text-[var(--sh-text-primary)] transition hover:border-[var(--sh-accent-text)] min-[1340px]:px-2"
            >
              <Cpu className="h-3 w-3 shrink-0 text-[var(--sh-text-secondary)]" />
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    getStatusDotTone(eboard) === 'danger'
                      ? 'var(--sh-status-danger)'
                      : getStatusDotTone(eboard) === 'warning'
                        ? 'var(--sh-status-warning)'
                        : getStatusDotTone(eboard) === 'info'
                          ? 'var(--sh-status-info)'
                          : getStatusDotTone(eboard) === 'success'
                            ? 'var(--sh-status-success)'
                            : 'var(--sh-accent-text)',
                }}
              />
              <span className="hidden max-w-[140px] truncate min-[1340px]:inline">
                {getFsmStatusLabel(lang, eboard)}
              </span>
            </button>
            {eboard.statusPopoverOpen && (
              <EBoardStatusPopover
                lang={lang}
                eboard={eboard}
                anchorRef={eboardPillRef}
                onClose={() => eboard.setStatusPopoverOpen(false)}
              />
            )}
          </>
        )}
        {availableUpdateVersion && (
          <button
            type="button"
            onClick={onOpenUpdateModal}
            className="mr-0.5 flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--sh-accent-text,#C99A5B)]/60 bg-[var(--sh-bg-elevated)] px-1.5 py-1 text-[11px] font-semibold text-[var(--sh-accent-text,#EBC288)] transition hover:border-[var(--sh-accent-text,#C99A5B)] min-[1340px]:mr-1 min-[1340px]:px-2"
            title={t(lang, 'checkForUpdates')}
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sh-accent-text,#C99A5B)]" />
            <span className="hidden min-[1340px]:inline">Update v{availableUpdateVersion}</span>
            <span className="min-[1340px]:hidden">v{availableUpdateVersion}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            const order = UI_THEMES.map((u) => u.id);
            const next = order[(order.indexOf(uiTheme) + 1) % order.length];
            onChangeUiTheme(next);
          }}
          title={
            (() => {
              const order = UI_THEMES.map((u) => u.id);
              const nextMeta = getUiThemeMeta(order[(order.indexOf(uiTheme) + 1) % order.length]);
              return lang === 'nl' ? nextMeta.nameNl : nextMeta.name;
            })()
          }
          className="shrink-0 rounded p-1.5 text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-accent-text,#C99A5B)]"
        >
          {!getUiThemeMeta(uiTheme).isLight ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>

        {isElectron && (
          <div className="ml-1 flex shrink-0 items-center gap-1 border-l border-[var(--sh-border-subtle)] pl-1.5">
            <button
              type="button"
              onClick={() => window.shamata?.windowMinimize?.()}
              aria-label={lang === 'nl' ? 'Minimaliseren' : 'Minimize'}
              title={lang === 'nl' ? 'Minimaliseren' : 'Minimize'}
              className="flex h-6 w-7 items-center justify-center rounded-[2px] border border-transparent text-[var(--sh-text-muted)] transition hover:border-[var(--sh-border-subtle)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => window.shamata?.windowMaximizeToggle?.()}
              aria-label={lang === 'nl' ? 'Maximaliseren' : 'Maximize'}
              title={lang === 'nl' ? 'Maximaliseren' : 'Maximize'}
              className="flex h-6 w-7 items-center justify-center rounded-[2px] border border-transparent text-[var(--sh-text-muted)] transition hover:border-[var(--sh-border-subtle)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              <Square className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => window.shamata?.windowClose?.()}
              aria-label={lang === 'nl' ? 'Sluiten' : 'Close'}
              title={lang === 'nl' ? 'Sluiten' : 'Close'}
              className="flex h-6 w-7 items-center justify-center rounded-[2px] border border-transparent text-[var(--sh-text-muted)] transition hover:border-[#8B4B46]/50 hover:bg-[#8B4B46]/15 hover:text-[#9E4640]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
});
