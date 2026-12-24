import type React from 'react';
import { useMemo } from 'react';
import type { StudioCommand } from '../components/CommandPaletteModal';
import type { PanelId } from '../components/StudioTopBar';
import { t } from '../core/i18n';
import type { NamedCustomPresetV4 } from '../core/layoutMigration';
import type { TransitionStudioModeFn } from '../core/storageKeys';
import type { UseEBoardControllerResult } from './useEBoardController';
import type {
  BoardBarModeId,
  BoardThemeId,
  LanguageId,
  PieceSetId,
  UiThemeId,
  WorkspacePresetId,
} from '../types/chess';

export interface UseStudioCommandsDeps {
  lang: LanguageId;
  showXRay: boolean;
  blindCalcMode: boolean;
  soundEnabled: boolean;
  transitionStudioModeRef: React.MutableRefObject<TransitionStudioModeFn>;
  applyWorkspacePreset: (preset: WorkspacePresetId) => void;
  onResetActiveWorkspace?: () => void;
  handleOpenPanel: (panelId: PanelId) => void;
  onToggleFocus?: () => void;
  onToggleBroadcastPresentation?: () => void;
  onChangeBoardBarMode?: (mode: BoardBarModeId) => void;
  onTriggerSaveNamedPreset?: () => void;
  customPresets?: NamedCustomPresetV4[];
  onApplyNamedPreset?: (id: string) => void;
  handleChangeLanguage: (nextLang: LanguageId) => void;
  handleRunHorizonExplore: () => void;
  handleRunBatchReview: (movetimeMs: number) => void;
  handleSavePgnFile: () => void;
  handleOpenPgnFile: () => void;
  handleSaveCurrentToLibrary: (silent?: boolean) => void;
  handleNewGame: () => void;
  handleToggleSound: () => void;
  handleChangeUiTheme: (theme: UiThemeId) => void;
  handleChangeBoardTheme: (theme: BoardThemeId) => void;
  handleChangePieceSet: (set: PieceSetId) => void;
  handleExportGamePdf: () => void | Promise<void>;
  setDbBrowserScope: React.Dispatch<React.SetStateAction<'all' | 'position' | 'pawns'>>;
  setShowEngineManagerModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowHelpManualModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowPlayerRatingModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowXRay: React.Dispatch<React.SetStateAction<boolean>>;
  setBlindCalcMode: React.Dispatch<React.SetStateAction<boolean>>;
  setIsThreatMode: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAnalyzing: React.Dispatch<React.SetStateAction<boolean>>;
  setShowBoardSetupModal: React.Dispatch<React.SetStateAction<boolean>>;
  setFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  setShowDownloadHubModal: React.Dispatch<React.SetStateAction<boolean>>;
  setDownloadHubInitialTab: React.Dispatch<
    React.SetStateAction<'pgn' | 'online' | 'books' | 'engines' | 'syzygy'>
  >;
  setShowLiveBroadcastsModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowBroadcastModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowThemeStudioModal: React.Dispatch<React.SetStateAction<boolean>>;
  showBoardMoveBadge?: boolean;
  onToggleBoardMoveBadge?: () => void;
  eboard?: UseEBoardControllerResult;
}

export function useStudioCommands(deps: UseStudioCommandsDeps): StudioCommand[] {
  const {
    lang,
    showXRay,
    blindCalcMode,
    soundEnabled,
    transitionStudioModeRef,
    applyWorkspacePreset,
    onResetActiveWorkspace,
    handleOpenPanel,
    onToggleFocus,
    onToggleBroadcastPresentation,
    onChangeBoardBarMode,
    onTriggerSaveNamedPreset,
    customPresets,
    onApplyNamedPreset,
    handleChangeLanguage,
    handleRunHorizonExplore,
    handleRunBatchReview,
    handleSavePgnFile,
    handleOpenPgnFile,
    handleSaveCurrentToLibrary,
    handleNewGame,
    handleToggleSound,
    handleChangeUiTheme,
    handleChangeBoardTheme,
    handleChangePieceSet,
    handleExportGamePdf,
    setDbBrowserScope,
    setShowEngineManagerModal,
    setShowHelpManualModal,
    setShowPlayerRatingModal,
    setShowXRay,
    setBlindCalcMode,
    setIsThreatMode,
    setIsAnalyzing,
    setShowBoardSetupModal,
    setFlipped,
    setShowDownloadHubModal,
    setDownloadHubInitialTab,
    setShowLiveBroadcastsModal,
    setShowBroadcastModal,
    setShowThemeStudioModal,
    showBoardMoveBadge,
    onToggleBoardMoveBadge,
    eboard,
  } = deps;

  return useMemo(() => {
    const isNl = lang === 'nl';
    const catWorkspace = isNl ? 'Werkbank' : 'Workspace';
    const catAnalysis = isNl ? 'Analyse' : 'Analysis';
    const catBoard = isNl ? 'Bord' : 'Board';
    const catFile = isNl ? 'Bestand' : 'File';
    const catStyle = isNl ? 'Stijl' : 'Appearance';
    const catHelp = isNl ? 'Help & Taal' : 'Help & Language';

    const namedPresetCommands: StudioCommand[] = (customPresets ?? []).map((preset) => ({
      id: `named_preset_${preset.id}`,
      label: `${isNl ? 'Eigen Preset' : 'Custom Preset'}: ${preset.name}`,
      category: catWorkspace,
      keywords: `custom preset layout workspace ${preset.name} ${preset.basePillar}`,
      action: () => onApplyNamedPreset?.(preset.id),
    }));

    return [
      {
        id: 'opponent_prep',
        label: isNl
          ? 'Tegenstander Scouting Dossier openen...'
          : 'Open Opponent Scouting Dossier...',
        category: catAnalysis,
        keywords: 'opponent scouting prep profile tegenstander toernooi',
        action: () => handleOpenPanel('opponentPrep'),
      },
      {
        id: 'open_db_browser',
        label: isNl
          ? 'Database Browser openen (Filter, Sorteer & Preview)'
          : 'Open Database Browser (Filter, Sort & Preview)',
        category: catFile,
        shortcut: 'Ctrl+D',
        keywords: 'database db browser search filter games pgn',
        action: () => {
          setDbBrowserScope('all');
          handleOpenPanel('database');
        },
      },
      {
        id: 'manage_engines',
        label: t(lang, 'manageEnginesMenu'),
        category: catAnalysis,
        keywords: 'engine uci stockfish leela lc0 rybka options threads hash syzygy add remove',
        action: () => setShowEngineManagerModal(true),
      },
      {
        id: 'help_manual',
        label: t(lang, 'openUserGuide'),
        category: catHelp,
        shortcut: 'F1',
        keywords: 'help manual guide docs handleiding uitleg shortcuts',
        action: () => setShowHelpManualModal(true),
      },
      {
        id: 'lang_en',
        label: 'Language: English (International)',
        category: catHelp,
        keywords: 'english taal language international',
        action: () => handleChangeLanguage('en'),
      },
      {
        id: 'lang_nl',
        label: 'Taal: Nederlands (Dutch)',
        category: catHelp,
        keywords: 'dutch nederlands taal language',
        action: () => handleChangeLanguage('nl'),
      },
      {
        id: 'preset_analysis',
        label: isNl
          ? 'Werkbank: Analyse (Studio, Multi-Engine & Verhaal)'
          : 'Workspace: Analysis (Studio, Multi-Engine & Story)',
        category: catWorkspace,
        shortcut: 'Alt+1',
        keywords: 'analyse analysis studio broadcast story multi engine stockfish leela',
        action: () =>
          transitionStudioModeRef.current('analysis', () => applyWorkspacePreset('analysis')),
      },
      {
        id: 'preset_prep',
        label: isNl
          ? 'Werkbank: Prep (Openingen, Database & Repertoire)'
          : 'Workspace: Prep (Openings, Database & Repertoire)',
        category: catWorkspace,
        shortcut: 'Alt+2',
        keywords: 'prep preparation openingen openings db masters repertoire scout',
        action: () =>
          transitionStudioModeRef.current('analysis', () => applyWorkspacePreset('prep')),
      },
      {
        id: 'preset_arena',
        label: isNl
          ? 'Werkbank: Arena (Sparren & Engine Match)'
          : 'Workspace: Arena (Sparring & Engine Match)',
        category: catWorkspace,
        shortcut: 'Alt+3',
        keywords: 'arena spelen sparren play spar clock klok game engine match',
        action: () =>
          transitionStudioModeRef.current('sparring', () => applyWorkspacePreset('arena')),
      },
      {
        id: 'preset_live',
        label: isNl
          ? 'Werkbank: Live & Bot (Lichess Bot & Broadcasts)'
          : 'Workspace: Live & Bot (Lichess Bot & Broadcasts)',
        category: catWorkspace,
        shortcut: 'Alt+4',
        keywords: 'live lichess bot online challenge stream api cockpit broadcast',
        action: () =>
          transitionStudioModeRef.current('lichess_bot', () => applyWorkspacePreset('live')),
      },
      {
        id: 'toggle_focus',
        label: isNl
          ? 'Focusmodus wisselen (Groot Bord)'
          : 'Toggle Focus Mode (Large Board)',
        category: catWorkspace,
        shortcut: 'F11',
        keywords: 'focus zen minimal board bord fullscreen',
        action: () => onToggleFocus?.(),
      },
      {
        id: 'toggle_broadcast_presentation',
        label: isNl
          ? 'Uitzendmodus wisselen (Klokken & Elo)'
          : 'Toggle Broadcast Presentation Mode (Clocks & Elos)',
        category: catWorkspace,
        keywords: 'broadcast presentation mode clocks elo commentary',
        action: () => onToggleBroadcastPresentation?.(),
      },
      {
        id: 'save_named_preset',
        label: t(lang, 'saveNamedPresetCommand'),
        category: catWorkspace,
        keywords: 'save named custom preset layout workspace',
        action: () => onTriggerSaveNamedPreset?.(),
      },
      {
        id: 'reset_active_workspace',
        label: t(lang, 'emptyWorkspaceRestorePreset'),
        category: catWorkspace,
        keywords: `reset restore active workspace preset ${t(lang, 'resetActiveWorkspace')} herstel actieve werkbank`,
        action: () => onResetActiveWorkspace?.(),
      },
      {
        id: 'open_board',
        label: t(lang, 'emptyWorkspaceOpenBoard'),
        category: catWorkspace,
        keywords: `open reopen show board chessboard ${t(lang, 'panelBoard')} schaakbord bord`,
        action: () => handleOpenPanel('board'),
      },
      {
        id: 'open_tree',
        label: isNl
          ? `${t(lang, 'emptyWorkspaceOpenTree')} (${t(lang, 'panelTree')})`
          : `${t(lang, 'emptyWorkspaceOpenTree')} (${t(lang, 'panelTree')})`,
        category: catWorkspace,
        keywords: `open reopen show move tree notation zettenboom notatie`,
        action: () => handleOpenPanel('tree'),
      },
      {
        id: 'open_studio',
        label: isNl ? 'Open Shamata Studio' : 'Open Shamata Studio',
        category: catWorkspace,
        keywords: 'open panel studio shamata insight',
        action: () => handleOpenPanel('studio'),
      },
      {
        id: 'open_story',
        label: isNl ? 'Open Verhaal (Move Story)' : 'Open Move Story',
        category: catWorkspace,
        keywords: 'open panel story verhaal narrative',
        action: () => handleOpenPanel('story'),
      },
      {
        id: 'open_engines_panel',
        label: isNl ? 'Open Multi-Engine UCI' : 'Open Multi-Engine UCI',
        category: catWorkspace,
        keywords: 'open panel engines multi-engine uci',
        action: () => handleOpenPanel('engines'),
      },
      {
        id: 'open_graph_panel',
        label: isNl ? 'Open Evaluatiegrafiek' : 'Open Evaluation Graph',
        category: catWorkspace,
        keywords: 'open panel evaluation graph eval curve grafiek',
        action: () => handleOpenPanel('graph'),
      },
      {
        id: 'open_preparation_panel',
        label: isNl ? 'Open Database & Repertoire' : 'Open Database & Repertoire',
        category: catWorkspace,
        keywords: 'open panel preparation db repertoire',
        action: () => handleOpenPanel('preparation'),
      },
      {
        id: 'open_play_panel',
        label: isNl ? 'Open Spelen & Sparren' : 'Open Play & Spar',
        category: catWorkspace,
        keywords: 'open panel play spar arena sparring',
        action: () => handleOpenPanel('play'),
      },
      {
        id: 'open_engine_match_panel',
        label: isNl ? 'Open Engine Match' : 'Open Engine Match',
        category: catWorkspace,
        keywords: 'open panel engine match arena tournament',
        action: () => handleOpenPanel('engineMatch'),
      },
      {
        id: 'open_lichess_bot_panel',
        label: isNl ? 'Open Lichess Bot' : 'Open Lichess Bot',
        category: catWorkspace,
        keywords: 'open panel lichess bot live cockpit',
        action: () => handleOpenPanel('lichessBot'),
      },
      ...namedPresetCommands,
      {
        id: 'player_rating_dossier',
        label: isNl
          ? 'Spelers-Elo & Ratingdossier openen...'
          : 'Open Player Elo & Rating Dossier...',
        category: catAnalysis,
        keywords: 'elo rating adaptive fide graph dossier history',
        action: () => setShowPlayerRatingModal(true),
      },
      {
        id: 'horizon',
        label: isNl
          ? 'Horizon Minimax (Boomverkenner)'
          : 'Horizon Minimax (Auto-Tree Explorer)',
        category: catAnalysis,
        keywords: 'horizon tree boom explore minimax candidate moves',
        action: handleRunHorizonExplore,
      },
      {
        id: 'xray',
        label: isNl
          ? showXRay
            ? 'Stelling-Röntgen uitschakelen'
            : 'Stelling-Röntgen inschakelen (Veldcontrole & Hangend)'
          : showXRay
            ? 'Disable Position X-Ray'
            : 'Enable Position X-Ray (Control & Hanging Pieces)',
        category: catBoard,
        shortcut: 'X',
        keywords: 'xray rontgen heatmap weaknesses hanging',
        action: () => setShowXRay((v) => !v),
      },
      {
        id: 'blind',
        label: isNl
          ? blindCalcMode
            ? 'Rekenmodus uitschakelen (Onthul evaluaties)'
            : 'Rekenmodus inschakelen (Geen spoilers)'
          : blindCalcMode
            ? 'Disable Blind Calculation (Reveal Evaluations)'
            : 'Enable Blind Calculation Mode (No Spoilers)',
        category: catAnalysis,
        shortcut: 'B',
        keywords: 'blind calculate rekenen hide evaluation spoiler',
        action: () => setBlindCalcMode((v) => !v),
      },
      {
        id: 'threat',
        label: isNl
          ? 'Dreigingsanalyse (Null-move) aan/uit'
          : 'Toggle Threat Analysis (Null-Move)',
        category: catAnalysis,
        shortcut: 'T',
        keywords: 'threat dreiging null move',
        action: () => {
          setIsThreatMode((v) => !v);
          setIsAnalyzing(true);
        },
      },
      {
        id: 'review_fast',
        label: isNl
          ? 'Start Snelle Partij-Review (Nauwkeurigheid & Blunders)'
          : 'Run Quick Game Review (Accuracy & Blunders)',
        category: catAnalysis,
        keywords: 'review blunder accuracy nauwkeurigheid graph',
        action: () => handleRunBatchReview(160),
      },
      {
        id: 'setup',
        label: t(lang, 'boardSetupMenu'),
        category: catBoard,
        keywords: 'fen setup editor endgame study stelling',
        action: () => setShowBoardSetupModal(true),
      },
      {
        id: 'save_pgn',
        label: t(lang, 'saveAsPgn'),
        category: catFile,
        shortcut: 'Ctrl+S',
        keywords: 'save export pgn opslaan',
        action: handleSavePgnFile,
      },
      {
        id: 'open_pgn',
        label: t(lang, 'openPgnFile'),
        category: catFile,
        shortcut: 'Ctrl+O',
        keywords: 'open load pgn laden',
        action: handleOpenPgnFile,
      },
      {
        id: 'save_lib',
        label: t(lang, 'saveToMyGames'),
        category: catFile,
        keywords: 'library archive bibliotheek bewaren',
        action: () => handleSaveCurrentToLibrary(false),
      },
      {
        id: 'new_game',
        label: t(lang, 'newGameEmpty'),
        category: catFile,
        keywords: 'new reset empty nieuw leeg',
        action: handleNewGame,
      },
      {
        id: 'flip',
        label: t(lang, 'flipBoard'),
        category: catBoard,
        shortcut: 'F',
        action: () => setFlipped((v) => !v),
      },
      {
        id: 'board_bar_auto',
        label: `${t(lang, 'boardBarsSection')}: ${t(lang, 'boardBarAuto')}`,
        category: catBoard,
        keywords: `board bar bars controls auto side rail stacked top bottom ${t(lang, 'boardBarAutoTooltip')} bordbalk balken zijbalk`,
        action: () => onChangeBoardBarMode?.('auto'),
      },
      {
        id: 'board_bar_stacked',
        label: `${t(lang, 'boardBarsSection')}: ${t(lang, 'boardBarStacked')}`,
        category: catBoard,
        keywords: `board bar bars controls stacked top bottom ${t(lang, 'boardBarStackedTooltip')} bordbalk balken boven onder`,
        action: () => onChangeBoardBarMode?.('stacked'),
      },
      {
        id: 'board_bar_side_rail',
        label: `${t(lang, 'boardBarsSection')}: ${t(lang, 'boardBarSideRail')}`,
        category: catBoard,
        keywords: `board bar bars controls side rail ${t(lang, 'boardBarSideRailTooltip')} bordbalk balken zijbalk`,
        action: () => onChangeBoardBarMode?.('side_rail'),
      },
      {
        id: 'board_bar_hidden',
        label: `${t(lang, 'boardBarsSection')}: ${t(lang, 'boardBarHidden')}`,
        category: catBoard,
        keywords: `board bar bars controls hidden hide show ${t(lang, 'boardBarHiddenTooltip')} bordbalk balken verborgen verbergen`,
        action: () => onChangeBoardBarMode?.('hidden'),
      },
      {
        id: 'sound',
        label: isNl
          ? soundEnabled
            ? 'Studio-geluid uitschakelen'
            : 'Studio-geluid inschakelen'
          : soundEnabled
            ? 'Mute Studio Sound'
            : 'Enable Studio Sound',
        category: catBoard,
        action: handleToggleSound,
      },
      {
        id: 'ui_theme_light',
        label: isNl
          ? 'Interface-thema: Lichte Studio (Perkament)'
          : 'Interface Theme: Light Studio (Warm Parchment)',
        category: catStyle,
        keywords: 'light licht theme thema wit helder parchment',
        action: () => handleChangeUiTheme('light'),
      },
      {
        id: 'ui_theme_light_cool',
        label: isNl ? 'Interface-thema: Koel Daglicht' : 'Interface Theme: Cool Daylight',
        category: catStyle,
        keywords: 'light cool theme thema daglicht',
        action: () => handleChangeUiTheme('light_cool'),
      },
      {
        id: 'ui_theme_light_sage',
        label: isNl ? 'Interface-thema: Saliegroen Licht' : 'Interface Theme: Sage Light',
        category: catStyle,
        keywords: 'light sage salie theme thema groen',
        action: () => handleChangeUiTheme('light_sage'),
      },
      {
        id: 'ui_theme_dark',
        label: isNl
          ? 'Interface-thema: Donkere Studio (Leisteen)'
          : 'Interface Theme: Dark Studio (Warm Slate)',
        category: catStyle,
        keywords: 'dark donker theme thema slate',
        action: () => handleChangeUiTheme('dark'),
      },
      {
        id: 'ui_theme_dark_cool',
        label: isNl ? 'Interface-thema: Nachtblauw Studio' : 'Interface Theme: Cool Midnight',
        category: catStyle,
        keywords: 'dark cool midnight nachtblauw theme thema',
        action: () => handleChangeUiTheme('dark_cool'),
      },
      {
        id: 'ui_theme_dark_forest',
        label: isNl ? 'Interface-thema: Donker Bos' : 'Interface Theme: Forest Night',
        category: catStyle,
        keywords: 'dark forest bos groen theme thema',
        action: () => handleChangeUiTheme('dark_forest'),
      },
      {
        id: 'ui_theme_dark_burgundy',
        label: isNl ? 'Interface-thema: Bordeaux Studio' : 'Interface Theme: Burgundy Velvet',
        category: catStyle,
        keywords: 'dark burgundy bordeaux rood theme thema',
        action: () => handleChangeUiTheme('dark_burgundy'),
      },
      {
        id: 'ui_theme_dark_oled',
        label: isNl ? 'Interface-thema: Puur Zwart (OLED)' : 'Interface Theme: Pure Black (OLED)',
        category: catStyle,
        keywords: 'dark oled zwart black theme thema',
        action: () => handleChangeUiTheme('dark_oled'),
      },
      {
        id: 'open_repertoire_studio',
        label: isNl ? 'Open Openingsrepertoire Studio' : 'Open Repertoire Studio',
        category: catAnalysis,
        keywords: 'repertoire opening srs drill',
        action: () => handleOpenPanel('repertoire'),
      },
      {
        id: 'open_database_browser',
        label: isNl ? 'Open Database Browser' : 'Open Database Browser',
        category: catAnalysis,
        shortcut: 'Ctrl+D',
        keywords: 'database pgn games search',
        action: () => {
          setDbBrowserScope('all');
          handleOpenPanel('database');
        },
      },
      {
        id: 'open_download_hub',
        label: isNl
          ? 'Open Download Hub (PGN, Boeken, Engines)'
          : 'Open Download Hub (PGN, Books, Engines)',
        category: catFile,
        keywords: 'download hub polyglot engine pgn twic',
        action: () => {
          setDownloadHubInitialTab('pgn');
          setShowDownloadHubModal(true);
        },
      },
      {
        id: 'import_online_games',
        label: isNl
          ? 'Importeer online partijen (Lichess / Chess.com)'
          : 'Import Online Games (Lichess / Chess.com)',
        category: catFile,
        keywords: 'online games lichess chess.com chesscom account import pgn',
        action: () => {
          setDownloadHubInitialTab('online');
          setShowDownloadHubModal(true);
        },
      },
      ...(onToggleBoardMoveBadge
        ? [
            {
              id: 'toggle_board_move_badge',
              label: showBoardMoveBadge
                ? isNl
                  ? 'Verberg zetbadge op bord'
                  : 'Hide Move Badge on Board'
                : isNl
                  ? 'Toon zetbadge op bord'
                  : 'Show Move Badge on Board',
              category: catBoard,
              keywords: 'board badge classification blunder mistake inaccuracy icon move',
              action: onToggleBoardMoveBadge,
            },
          ]
        : []),
      {
        id: 'open_live_broadcasts',
        label: isNl ? 'Open Live Toernooien (Broadcasts)' : 'Open Live Broadcasts',
        category: catAnalysis,
        keywords: 'live broadcast tournament toernooi lichess',
        action: () => setShowLiveBroadcastsModal(true),
      },
      {
        id: 'open_opponent_prep',
        label: isNl ? 'Open Tegenstander-voorbereiding' : 'Open Opponent Prep',
        category: catAnalysis,
        keywords: 'opponent prep tegenstander',
        action: () => handleOpenPanel('opponentPrep'),
      },
      {
        id: 'open_horizon_modal',
        label: isNl ? 'Open Horizon Minimax Verkenner' : 'Open Horizon Minimax Explorer',
        category: catAnalysis,
        keywords: 'horizon minimax tree search',
        action: () => handleOpenPanel('horizon'),
      },
      {
        id: 'open_broadcast_analysis',
        label: isNl ? 'Open Shamata Broadcast Analyse' : 'Open Shamata Broadcast Analysis',
        category: catAnalysis,
        keywords: 'broadcast analysis review acpl blunder',
        action: () => setShowBroadcastModal(true),
      },
      {
        id: 'open_engine_manager',
        label: isNl ? 'Open Engine Manager' : 'Open Engine Manager',
        category: catAnalysis,
        keywords: 'engine uci shamata stockfish syzygy',
        action: () => setShowEngineManagerModal(true),
      },
      {
        id: 'open_theme_studio',
        label: isNl ? 'Open Thema Studio' : 'Open Theme Studio',
        category: catStyle,
        keywords: 'theme studio custom accent colors bord',
        action: () => setShowThemeStudioModal(true),
      },
      {
        id: 'export_game_pdf',
        label: isNl ? 'Exporteer Partij naar PDF' : 'Export Game to PDF',
        category: catFile,
        keywords: 'pdf export print diagram',
        action: () => void handleExportGamePdf(),
      },
      {
        id: 'open_help_manual',
        label: isNl ? 'Open Handleiding (Help)' : 'Open Help Manual',
        category: catFile,
        shortcut: 'F1',
        keywords: 'help manual handleiding shortcuts',
        action: () => setShowHelpManualModal(true),
      },
      {
        id: 'theme_walnut',
        label: isNl ? 'Bordthema: Warm Walnoot' : 'Board Theme: Warm Walnut',
        category: catStyle,
        action: () => handleChangeBoardTheme('walnut'),
      },
      {
        id: 'theme_slate',
        label: isNl ? 'Bordthema: Warm Leisteen' : 'Board Theme: Warm Slate',
        category: catStyle,
        action: () => handleChangeBoardTheme('slate'),
      },
      {
        id: 'theme_olive',
        label: isNl ? 'Bordthema: Klassiek Olijf' : 'Board Theme: Classic Olive',
        category: catStyle,
        action: () => handleChangeBoardTheme('olive'),
      },
      {
        id: 'theme_obsidian',
        label: isNl ? 'Bordthema: Obsidian Nacht' : 'Board Theme: Obsidian Night',
        category: catStyle,
        action: () => handleChangeBoardTheme('obsidian'),
      },
      {
        id: 'pieces_atelier',
        label: isNl
          ? 'Stukkenstijl: Staunty Atelier (Ivoor & Ebbenhout)'
          : 'Piece Set: Staunty Atelier (Ivory & Ebony)',
        category: catStyle,
        action: () => handleChangePieceSet('atelier'),
      },
      {
        id: 'pieces_staunty',
        label: isNl ? 'Stukkenstijl: Staunty Studio' : 'Piece Set: Staunty Studio',
        category: catStyle,
        action: () => handleChangePieceSet('staunty'),
      },
      {
        id: 'pieces_tournament',
        label: isNl ? 'Stukkenstijl: Klassiek Perkament' : 'Piece Set: Classic Parchment',
        category: catStyle,
        action: () => handleChangePieceSet('tournament'),
      },
      {
        id: 'open_eboard_panel',
        label: t(lang, 'eboardOpenPanelCmd'),
        category: catWorkspace,
        keywords: 'eboard virtual simulator dgt chessnut board',
        action: () => handleOpenPanel('eboard'),
      },
      ...(eboard
        ? [
            {
              id: 'open_eboard_setup',
              label: t(lang, 'eboardOpenSetupCmd'),
              category: catBoard,
              keywords: 'eboard setup dgt livechess chessnut webhid connect',
              action: () => eboard.openSetupModal(),
            },
            {
              id: 'eboard_mark_problem',
              label: t(lang, 'eboardMarkProblem'),
              category: catBoard,
              keywords: 'eboard debug trace mark problem bug',
              action: () => eboard.markProblemMoment(),
            },
            {
              id: 'eboard_export_trace',
              label: t(lang, 'eboardExportTrace'),
              category: catBoard,
              keywords: 'eboard debug trace export json report',
              action: () => void eboard.exportDebugTrace(),
            },
            ...(eboard.isActive
              ? [
                  {
                    id: 'eboard_quick_sync',
                    label: t(lang, 'eboardQuickSyncCmd'),
                    category: catBoard,
                    keywords: 'eboard sync board gui',
                    action: () => eboard.forceSyncBoardToGui(),
                  },
                  {
                    id: 'eboard_toggle_calm_leds',
                    label: t(lang, 'eboardToggleCalmLedsCmd'),
                    category: catBoard,
                    keywords: 'eboard calm leds reduced motion',
                    action: () => eboard.setCalmLeds(!eboard.calmLeds),
                  },
                  {
                    id: 'eboard_disconnect',
                    label: t(lang, 'eboardDisconnectCmd'),
                    category: catBoard,
                    keywords: 'eboard disconnect unplug',
                    action: () => void eboard.disconnectAdapter(),
                  },
                ]
              : []),
          ]
        : []),
    ];
  }, [
    lang,
    transitionStudioModeRef,
    handleChangeLanguage,
    applyWorkspacePreset,
    onResetActiveWorkspace,
    handleOpenPanel,
    onToggleFocus,
    onToggleBroadcastPresentation,
    onChangeBoardBarMode,
    onTriggerSaveNamedPreset,
    customPresets,
    onApplyNamedPreset,
    handleRunHorizonExplore,
    showXRay,
    blindCalcMode,
    handleRunBatchReview,
    handleSavePgnFile,
    handleOpenPgnFile,
    handleSaveCurrentToLibrary,
    handleNewGame,
    soundEnabled,
    handleToggleSound,
    handleChangeBoardTheme,
    handleChangeUiTheme,
    handleChangePieceSet,
    handleExportGamePdf,
    setDbBrowserScope,
    setShowEngineManagerModal,
    setShowHelpManualModal,
    setShowPlayerRatingModal,
    setShowXRay,
    setBlindCalcMode,
    setIsThreatMode,
    setIsAnalyzing,
    setShowBoardSetupModal,
    setFlipped,
    setShowDownloadHubModal,
    setDownloadHubInitialTab,
    setShowLiveBroadcastsModal,
    setShowBroadcastModal,
    setShowThemeStudioModal,
    showBoardMoveBadge,
    onToggleBoardMoveBadge,
    eboard,
  ]);
}
