import { DockviewReact } from 'dockview';
import { CheckCircle2, Info } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyCustomThemeCssVars,
  BOARD_THEMES,
  DEFAULT_CUSTOM_THEME,
  PieceMaterialDefs,
} from './components/ChessPieces';
import { type VariationPickerState } from './components/MoveTreePanel';
import {
  DOCK_COMPONENTS,
  DOCK_TAB_COMPONENTS,
  EmbeddedDockContext,
  SHAMATA_DOCK_THEME,
  StudioContext,
  type StudioContextValue,
} from './components/StudioDockPanels';
import {
  buildEmbeddedDockRenderers,
  StudioModals,
  type StudioModalsProps,
} from './components/StudioModals';
import { StudioTopBar } from './components/StudioTopBar';
import { type UpdateInfo } from './components/UpdateModal';
import { LiveBroadcastStrip } from './components/LiveBroadcastStrip';
import {
  INITIAL_FEN,
  getSoundKindForSan,
  playSanOnFen,
} from './core/chessRules';
import {
  addMoveToTree,
  appendUciLineToTree,
  createEmptyGameTree,
  deleteSubtree,
  exportTreeToPgn,
  getMainlineNodes,
  importPgnToTree,
  getPathNodes,
  navigateToNode,
  promoteVariation,
  promoteVariationToMainline,
  setNodeComment,
  stepBackward,
  stepForward,
  stepToEnd,
  stepToStart,
  toggleNodeNag,
  updateGameHeaders,
  updateNodeUserShapes,
} from './core/gameTree';
import type { BroadcastBoardGame } from './core/liveBroadcasts';
import { detectOpeningForFenSequence } from './core/openings';
import { parseMultiGamePgnDatabase } from './core/pgnDatabase';
import { analyzePositionTelemetry } from './core/positionTelemetry';
import { BUILTIN_GM_DATABASE_PGN, FEATURED_STUDY_PGN } from './core/sampleGames';
import { playChessSound } from './core/soundEffects';
import {
  STORAGE_KEYS,
  type StudioTargetMode,
  type TransitionStudioModeFn,
} from './core/storageKeys';
import {
  getUiThemeMeta,
  sanitizeCustomTheme,
  VALID_BOARD_THEMES,
  VALID_PIECE_SETS,
  VALID_UI_THEMES,
} from './core/themePresets';
import { useDockviewWorkspace } from './hooks/useDockviewWorkspace';
import { useEngineOrchestrator } from './hooks/useEngineOrchestrator';
import { useLichessBotController } from './hooks/useLichessBotController';
import { useLiveBroadcast } from './hooks/useLiveBroadcast';
import { usePgnFileLifecycle } from './hooks/usePgnFileLifecycle';
import { useRepertoireWorkflow } from './hooks/useRepertoireWorkflow';
import { useSparringAndMatch } from './hooks/useSparringAndMatch';
import { useStudioCommands } from './hooks/useStudioCommands';
import { useStudioKeyboardShortcuts } from './hooks/useStudioKeyboardShortcuts';
import type {
  BoardArrow,
  BoardThemeId,
  CustomThemeConfig,
  DatabaseGameRecord,
  DatabaseImportProgress,
  DatabaseSourceInfo,
  GameTree,
  LanguageId,
  PieceRole,
  PieceSetId,
  PolyglotBookInfo,
  UiThemeId,
  UserPlayerProfile,
} from './types/chess';

const DEFAULT_USER_PROFILE: UserPlayerProfile = {
  playerName: '',
  elo: '',
  title: '',
  defaultSite: '',
  club: '',
  autoApplyToPgn: true,
  completedOnboarding: false,
  lastSeenVersion: '',
};

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'info' | 'error';
}

export const App: React.FC = () => {
  const [lang, setLang] = useState<LanguageId>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.LANG);
    return saved === 'nl' || saved === 'en' ? saved : 'en';
  });
  const langRef = useRef<LanguageId>(lang);
  useEffect(() => {
    langRef.current = lang;
    window.shamata?.lichessBotSetLanguage?.(lang)?.catch?.(() => {});
  }, [lang]);

  const [showBoardSetupModal, setShowBoardSetupModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showEngineManagerModal, setShowEngineManagerModal] = useState(false);
  const [showHelpManualModal, setShowHelpManualModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [appVersion, setAppVersion] = useState('1.5.4');
  const [userProfile, setUserProfile] = useState<UserPlayerProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.USER_PROFILE);
      if (saved) {
        return { ...DEFAULT_USER_PROFILE, ...(JSON.parse(saved) as Partial<UserPlayerProfile>) };
      }
    } catch {
      // ignore invalid profile
    }
    return DEFAULT_USER_PROFILE;
  });
  const [showWelcomeModal, setShowWelcomeModal] = useState<boolean>(() => {
    if (window.shamata?.e2eSkipWelcomeModal) return false;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.USER_PROFILE);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<UserPlayerProfile>;
        if (parsed.completedOnboarding) return false;
      }
    } catch {
      // ignore
    }
    return true;
  });
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [showDatabaseBrowser, setShowDatabaseBrowser] = useState(false);
  const [showOpponentPrepModal, setShowOpponentPrepModal] = useState(false);
  const [showRepertoireStudioModal, setShowRepertoireStudioModal] = useState(false);
  const [showDownloadHubModal, setShowDownloadHubModal] = useState(false);
  const [downloadHubBusy, setDownloadHubBusy] = useState(false);
  const [showThemeStudioModal, setShowThemeStudioModal] = useState(false);
  const [showLiveBroadcastsModal, setShowLiveBroadcastsModal] = useState(false);
  const [liveBroadcastStripCollapsed, setLiveBroadcastStripCollapsed] = useState(false);
  const [refutationOverlay, setRefutationOverlay] = useState<{
    fen: string;
    arrows: BoardArrow[];
  } | null>(null);
  const [dbBrowserScope, setDbBrowserScope] = useState<'all' | 'position' | 'pawns'>('all');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Appearance, Sound & GM Study Mode state
  const [uiTheme, setUiTheme] = useState<UiThemeId>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.UI_THEME) as UiThemeId | null;
    return saved && VALID_UI_THEMES.has(saved) ? saved : 'dark';
  });
  useEffect(() => {
    const meta = getUiThemeMeta(uiTheme);
    const titleBarBgByTheme: Record<UiThemeId, string> = {
      dark: '#161514',
      dark_cool: '#10161E',
      dark_forest: '#101714',
      dark_burgundy: '#191214',
      dark_oled: '#050505',
      light: '#efedeb',
      light_cool: '#EBF0F6',
      light_sage: '#EBF0EA',
    };
    document.documentElement.setAttribute('data-theme', meta.isLight ? 'light' : 'dark');
    document.documentElement.setAttribute('data-tone', meta.toneAttr);
    window.shamata?.setTitleBarOverlay?.({
      color: titleBarBgByTheme[uiTheme] ?? meta.swatches[0],
      symbolColor: meta.isLight ? '#241F1A' : '#CFC8BC',
    });
  }, [uiTheme]);

  const [pieceSet, setPieceSet] = useState<PieceSetId>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.PIECE_SET) as PieceSetId | null;
    return saved && VALID_PIECE_SETS.has(saved) ? saved : 'atelier';
  });
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.BOARD_THEME) as BoardThemeId | null;
    return saved && VALID_BOARD_THEMES.has(saved) ? saved : 'walnut';
  });
  const [customTheme, setCustomTheme] = useState<CustomThemeConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CUSTOM_THEME);
      return saved
        ? sanitizeCustomTheme(JSON.parse(saved) as Partial<CustomThemeConfig>)
        : DEFAULT_CUSTOM_THEME;
    } catch {
      return DEFAULT_CUSTOM_THEME;
    }
  });
  useEffect(() => {
    applyCustomThemeCssVars(customTheme);
    try {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_THEME, JSON.stringify(customTheme));
    } catch {
      // ignore
    }
  }, [customTheme]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const raw = localStorage.getItem(STORAGE_KEYS.SOUND_ENABLED);
    return raw === null ? true : raw === 'true';
  });
  const [flipped, setFlipped] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LAST_SESSION);
      if (saved) {
        const parsed = JSON.parse(saved) as { flipped?: boolean };
        if (typeof parsed.flipped === 'boolean') return parsed.flipped;
      }
    } catch {
      // ignore
    }
    return false;
  });
  const [showEngineArrows, setShowEngineArrows] = useState(true);
  const [showXRay, setShowXRay] = useState(false);
  const [blindCalcMode, setBlindCalcMode] = useState(false);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  // Resume last active study/game automatically on restart
  const [tree, setTree] = useState<GameTree>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LAST_SESSION);
      if (saved) {
        const parsed = JSON.parse(saved) as { tree?: GameTree; pgn?: string };
        if (
          parsed.tree &&
          parsed.tree.rootId &&
          parsed.tree.nodes &&
          parsed.tree.nodes[parsed.tree.rootId]
        ) {
          return parsed.tree;
        }
        if (parsed.pgn) {
          const reimported = importPgnToTree(parsed.pgn);
          if (reimported) return reimported;
        }
      }
    } catch {
      // ignore corrupted session storage
    }
    return importPgnToTree(FEATURED_STUDY_PGN) ?? createEmptyGameTree();
  });

  const [polyglotBooks, setPolyglotBooks] = useState<PolyglotBookInfo[]>([]);
  const [variationPicker, setVariationPicker] = useState<VariationPickerState | null>(null);
  const [opponentPrepInitialPlayer, setOpponentPrepInitialPlayer] = useState<string | undefined>(
    undefined
  );
  const [pendingModeTransition, setPendingModeTransition] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  // Database state
  const [databaseGames, setDatabaseGames] = useState<DatabaseGameRecord[]>(() =>
    parseMultiGamePgnDatabase(BUILTIN_GM_DATABASE_PGN)
  );
  const [dbSources, setDbSources] = useState<DatabaseSourceInfo[]>([]);
  const [dbTotalGames, setDbTotalGames] = useState<number>(databaseGames.length);
  const [dbImportProgress, setDbImportProgress] = useState<DatabaseImportProgress | null>(null);
  const [lastImportedDb, setLastImportedDb] = useState<{ sourceName: string; seq: number } | null>(
    null
  );

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now();
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 3200);
  }, []);

  const currentNode = tree.nodes[tree.currentNodeId] ?? tree.nodes[tree.rootId];
  const currentFen = currentNode?.fen ?? INITIAL_FEN;

  const telemetry = useMemo(
    () => (showXRay ? analyzePositionTelemetry(currentFen, lang) : null),
    [showXRay, currentFen, lang]
  );

  const opening = useMemo(() => {
    const pathNodes = getPathNodes(tree, tree.currentNodeId);
    return detectOpeningForFenSequence(pathNodes.map((n) => n.fen));
  }, [tree]);

  const transitionStudioModeRef = useRef<TransitionStudioModeFn>(() => {});
  const isActivelyPlayingRef = useRef(false);

  const repertoireWorkflow = useRepertoireWorkflow({
    lang,
    tree,
    setTree,
    opening,
    userProfile,
    soundEnabled,
    setFlipped,
    showToast,
    transitionStudioModeRef,
  });

  const {
    repertoire,
    srsStore,
    activeDrill,
    setActiveDrill,
    handleSaveCurrentTreeToRepertoire,
    handleSavePgnToRepertoire,
    handleExportRepertoireChapterPgn,
    handleExportRepertoireChapterPdf,
    handleUpdateRepertoireChapterMeta,
    handleUpdateChapterFromCurrentTree,
    handleImportPgnToRepertoire,
    handleResetChapterSrs,
    handleMergePgnIntoChapter,
    handleDeleteRepertoireChapter,
    handleAddDeviationToRepertoireChapter,
    handleLoadRepertoireChapter,
    handleOpenChapterTreeAtNode,
    handleStartRepertoireDrill,
    handleStartRepertoireLineDrill,
    handleScanRepertoireNovelties,
    handleStopRepertoireDrill,
    handleDrillBoardMove,
  } = repertoireWorkflow;

  // Placeholder values populated after dock/lichess hooks initialize via refs/state below
  const [selectedLichessSnapshotForEngine, setSelectedLichessSnapshotForEngine] = useState<{
    activePreset: import('./types/chess').WorkspacePresetId;
    activeGames: import('./types/chess').LichessLiveGameState[];
    selectedGameId: string | null;
  }>({
    activePreset: 'studio',
    activeGames: [],
    selectedGameId: null,
  });

  const engineOrchestrator = useEngineOrchestrator({
    lang,
    langRef,
    tree,
    setTree,
    currentFen,
    opening,
    userProfile,
    isActivelyPlayingGame: isActivelyPlayingRef.current,
    activeDrillActive: Boolean(activeDrill),
    activePreset: selectedLichessSnapshotForEngine.activePreset,
    lichessBotActiveGames: selectedLichessSnapshotForEngine.activeGames,
    selectedLichessLiveGameId: selectedLichessSnapshotForEngine.selectedGameId,
    setBlindCalcMode,
    showToast,
    transitionStudioModeRef,
  });

  const {
    engineConfigs,
    setEngineConfigs,
    engineConfigsRef,
    discoveredEngines,
    engineStates,
    cloudEngines,
    setCloudEngines,
    cloudEngineStates,
    isAnalyzing,
    setIsAnalyzing,
    isThreatMode,
    setIsThreatMode,
    analysisFen,
    engineArrows,
    threatArrow,
    primaryEvalCp,
    primaryEvalMate,
    primaryWdl,
    showHorizonModal,
    setShowHorizonModal,
    horizonConfig,
    horizonRunning,
    horizonStatus,
    horizonProgress,
    horizonNodesEvaluated,
    horizonBranches,
    setHorizonBranches,
    horizonRootFen,
    setHorizonRootFen,
    isReviewRunning,
    reviewProgress,
    reviewSummary,
    setReviewSummary,
    broadcastReport,
    showBroadcastModal,
    setShowBroadcastModal,
    handleProbeEngine,
    handleAddEngineExe,
    handleAddDiscoveredEngine,
    handleScanEngineDir,
    handleSelectSyzygyDir,
    handleToggleEngineEnabled,
    handleUpdateEngineConfig,
    handleRunBroadcastAnalysis,
    handleRunBatchReview,
    handleCancelBatchReview,
    handleChangeHorizonConfig,
    handleStopHorizonExplore,
    handleStartHorizonExplore,
    handleUpdateHorizonBranchMeta,
    handleSaveHorizonProject,
    handleExportHorizonPdf,
    handleOpenHorizonProject,
    handleRunHorizonExplore,
    handleExploreHorizonFromNode,
    handleJumpToHorizonBranch,
    handleInsertHorizonBranch,
    stopTasksForModeTransition,
    resetAnalysisOverlays,
  } = engineOrchestrator;

  const dockWorkspace = useDockviewWorkspace({
    lang,
    langRef,
    setEngineConfigs,
    showToast,
  });

  const {
    dockReady,
    activePreset,
    hasCustomSavedLayout,
    handleOpenPanel,
    openPanelIfDockReady,
    applyWorkspacePreset,
    handleDockReady,
    handleSaveCustomLayout,
    handleRestoreCustomLayout,
  } = dockWorkspace;

  const lichessBot = useLichessBotController({
    lang,
    langRef,
    activePreset,
    soundEnabled,
    setTree,
    setFlipped,
    setIsAnalyzing,
    applyWorkspacePreset,
    showToast,
    transitionStudioModeRef,
  });

  const {
    lichessBotSnapshot,
    selectedLichessLiveGameId,
    handleSelectLichessLiveGame,
    handleOpenLichessCompletedInAnalysis,
    handleExportLichessCompletedPgn,
    handleLichessSaveToken,
    handleLichessClearToken,
    handleLichessRefreshAccount,
    handleLichessUpgradeAccount,
    handleLichessUpdateConfig,
    handleLichessConnect,
    handleLichessDisconnect,
    handleLichessTogglePauseChallenges,
    handleLichessRespondChallenge,
    handleLichessCreateChallenge,
    handleLichessChallengeAi,
    handleLichessAbortOrResign,
    handleLichessSendChat,
    handleLichessClearLogs,
  } = lichessBot;

  useEffect(() => {
    setSelectedLichessSnapshotForEngine({
      activePreset,
      activeGames: lichessBotSnapshot.activeGames,
      selectedGameId: selectedLichessLiveGameId,
    });
  }, [activePreset, lichessBotSnapshot.activeGames, selectedLichessLiveGameId]);

  const handleOpenLargeFileInDatabaseBrowser = useCallback(() => {
    setDbBrowserScope('all');
    setShowDatabaseBrowser(true);
  }, []);

  const resetAllAnalysisOverlays = useCallback(() => {
    resetAnalysisOverlays();
    setRefutationOverlay(null);
    setShowBoardSetupModal(false);
  }, [resetAnalysisOverlays]);

  const pgnLifecycle = usePgnFileLifecycle({
    lang,
    tree,
    setTree,
    currentFen,
    userProfile,
    showToast,
    transitionStudioModeRef,
    onResetAnalysisOverlaysForLoad: resetAllAnalysisOverlays,
    onOpenLargeFileInDatabaseBrowser: handleOpenLargeFileInDatabaseBrowser,
  });

  const {
    multiPgnList,
    setMultiPgnList,
    activeMultiPgnIndex,
    savedGames,
    isDragOverPgn,
    loadSinglePgnIntoTree,
    handleImportPgnOrFenText,
    handleSelectMultiPgnIndex,
    handleOpenPgnFile,
    handleSetDefaultPgnApp,
    handleRootDragOver,
    handleRootDragLeave,
    handleRootDrop,
    handleSavePgnFile,
    handleExportGamePdf,
    handleSaveCurrentToLibrary,
    handleDeleteLibraryGame,
    handleExportLibraryGamePgn,
    handleNewGame,
    handleCopyPgn,
    handleCopyFen,
    handleLoadDbGameAtPly,
  } = pgnLifecycle;

  const sparringAndMatch = useSparringAndMatch({
    lang,
    langRef,
    tree,
    setTree,
    currentFen,
    userProfile,
    setUserProfile,
    soundEnabled,
    engineConfigs,
    engineConfigsRef,
    cloudEngines,
    setFlipped,
    setIsAnalyzing,
    setIsThreatMode,
    setIsAutoPlaying,
    setMultiPgnList,
    setActiveDrill,
    setReviewSummary,
    applyWorkspacePreset,
    handleSaveCurrentToLibrary,
    showToast,
    transitionStudioModeRef,
  });

  const {
    playSession,
    hintArrow,
    hintLoading,
    ratingLedger,
    showPlayerRatingModal,
    setShowPlayerRatingModal,
    engineMatch,
    isSparringOrMatchActiveForTransition,
    cleanupSparringAndMatchForTransition,
    applySparringPlayerMoveIncrement,
    startPlayWithExplicitFen,
    handleStartPlaySession,
    handleRematch,
    handleExitPlayToSetup,
    handleResignPlaySession,
    handleOfferDraw,
    handleTakebackPlayMove,
    handleCoachTakeback,
    handleCoachPlayAnyway,
    handleForceEngineMoveNow,
    handleSparFromCurrentPosition,
    handleSparFromNode,
    handleRequestHint,
    handleSwitchToPostMortem,
    handleCalibrateStartingElo,
    handleResetRatingHistory,
    handleToggleSyncProfileElo,
    handleStartEngineMatch,
    handleTogglePauseMatchAfterGame,
    handleStopEngineMatch,
    handleExitEngineMatchToSetup,
    handleSelectMatchGame,
    handleExportMatchPgn,
    handleExportMatchPdf,
  } = sparringAndMatch;

  const isActivelyPlayingGame = Boolean(
    (playSession?.active && playSession.status === 'playing') ||
      engineMatch?.status === 'running' ||
      (activePreset === 'lichess-bot' && lichessBotSnapshot.activeGames.length > 0)
  );
  isActivelyPlayingRef.current = isActivelyPlayingGame;

  const handleSendBroadcastFenToHorizon = useCallback(
    (fen: string, pgnToLoad?: string) => {
      setHorizonBranches([]);
      if (pgnToLoad) {
        const imported = importPgnToTree(pgnToLoad);
        if (imported) {
          const tipped = stepToEnd(imported);
          transitionStudioModeRef.current('load_game', () => {
            resetAllAnalysisOverlays();
            setMultiPgnList([]);
            setTree(tipped);
          });
        } else {
          loadSinglePgnIntoTree(pgnToLoad);
        }
      }
      setHorizonRootFen(fen);
      if (!openPanelIfDockReady('horizon')) {
        setShowHorizonModal(true);
      }
    },
    [
      openPanelIfDockReady,
      loadSinglePgnIntoTree,
      resetAllAnalysisOverlays,
      setHorizonBranches,
      setHorizonRootFen,
      setMultiPgnList,
      setShowHorizonModal,
    ]
  );

  const handleBroadcastDatabaseUpdated = useCallback(
    (sources: DatabaseSourceInfo[], totalAll: number) => {
      setDbSources(sources);
      setDbTotalGames(totalAll);
    },
    []
  );

  const handleBroadcastFallbackSaveToLibrary = useCallback(
    (pgn: string, game: BroadcastBoardGame) => {
      const imported = importPgnToTree(pgn);
      if (imported) {
        handleSaveCurrentToLibrary(true, imported);
      } else {
        const fallbackTree = createEmptyGameTree(INITIAL_FEN, {
          Event: 'Live Broadcast',
          Site: game.site || '?',
          White: game.white,
          Black: game.black,
          Result: game.result || '*',
          ...(game.whiteElo ? { WhiteElo: game.whiteElo } : {}),
          ...(game.blackElo ? { BlackElo: game.blackElo } : {}),
          ...(game.eco ? { ECO: game.eco } : {}),
          ...(game.opening ? { Opening: game.opening } : {}),
        });
        handleSaveCurrentToLibrary(true, fallbackTree);
      }
      const parsedDb = parseMultiGamePgnDatabase(pgn, 1, 'Broadcast Captures');
      if (parsedDb.length > 0) {
        setDatabaseGames((prev) => [...parsedDb, ...prev]);
        setDbTotalGames((n) => n + parsedDb.length);
      }
    },
    [handleSaveCurrentToLibrary]
  );

  const liveBroadcast = useLiveBroadcast({
    lang,
    tree,
    setTree,
    currentFen,
    isActivelyPlayingGame,
    activeDrillActive: Boolean(activeDrill),
    showToast,
    transitionStudioModeRef,
    onResetAnalysisOverlays: resetAllAnalysisOverlays,
    onSavePgnToRepertoire: handleSavePgnToRepertoire,
    onOpenPanel: handleOpenPanel,
    onSendFenToHorizon: handleSendBroadcastFenToHorizon,
    onDatabaseUpdated: handleBroadcastDatabaseUpdated,
    onFallbackSaveToLibrary: handleBroadcastFallbackSaveToLibrary,
  });

  useEffect(() => {
    setVariationPicker(null);
  }, [tree.currentNodeId]);

  // Auto-play timer
  useEffect(() => {
    if (!isAutoPlaying) return;
    const cur = tree.nodes[tree.currentNodeId];
    if (!cur || cur.children.length === 0) {
      setIsAutoPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setTree((prev) => {
        const next = stepForward(prev, 0);
        const movedNode = next.nodes[next.currentNodeId];
        if (movedNode && movedNode.id !== prev.currentNodeId) {
          playChessSound(getSoundKindForSan(movedNode.san), soundEnabled);
        }
        return next;
      });
    }, 1050);
    return () => clearTimeout(timer);
  }, [isAutoPlaying, tree.currentNodeId, tree.nodes, soundEnabled]);

  // Subscribe to DB, Polyglot Books, and Updater IPC
  useEffect(() => {
    if (!window.shamata) return;

    const unsubDbProgress = window.shamata.onDbImportProgress
      ? window.shamata.onDbImportProgress((prog) => {
          if (prog.percent >= 100) {
            setDbImportProgress(null);
            window.shamata
              ?.dbListSources()
              .then((srcs) => {
                setDbSources(srcs);
                setDbTotalGames(srcs.reduce((acc, s) => acc + s.gameCount, 0));
              })
              .catch(() => {});
          } else {
            setDbImportProgress(prog);
          }
        })
      : () => {};

    window.shamata.updaterGetVersion?.().then((ver) => {
      if (ver) setAppVersion(ver);
    }).catch(() => {});

    window.shamata.dbInit?.(BUILTIN_GM_DATABASE_PGN).then((res) => {
      if (!res) return;
      setDbSources(res.sources);
      setDbTotalGames(res.totalAll);
    });
    window.shamata.bookList?.().then((books) => {
      if (books) setPolyglotBooks(books);
    });

    const updateTimer = window.setTimeout(() => {
      window.shamata?.updaterCheck?.().then((res) => {
        if (!res) return;
        setUpdateInfo(res);
        if (res.error) {
          console.warn('[Shamata Updater] Check failed:', res.error);
        }
      });
    }, 3500);

    return () => {
      window.clearTimeout(updateTimer);
      unsubDbProgress();
    };
  }, []);

  // Persist current study/game tree + current node + board orientation + safe multiPgn/playSession
  useEffect(() => {
    if (activeDrill) return;
    const persistSession = () => {
      try {
        const safePlaySession =
          playSession && playSession.active && playSession.status === 'playing'
            ? { ...playSession, engineThinking: false, pendingCoachAlert: null }
            : null;
        const cappedMultiPgn = multiPgnList.slice(0, 30);
        const multiPgnJson = cappedMultiPgn.length > 0 ? JSON.stringify(cappedMultiPgn) : '';
        const includeMultiPgn = cappedMultiPgn.length > 0 && multiPgnJson.length <= 350_000;

        const payloadObj = {
          tree,
          flipped,
          activePreset,
          ...(includeMultiPgn ? { multiPgnList: cappedMultiPgn, activeMultiPgnIndex } : {}),
          ...(safePlaySession ? { playSession: safePlaySession } : {}),
          savedAt: Date.now(),
        };
        const payload = JSON.stringify(payloadObj);
        if (payload.length <= 1_500_000) {
          localStorage.setItem(STORAGE_KEYS.LAST_SESSION, payload);
        } else {
          const compact = JSON.stringify({
            pgn: exportTreeToPgn(tree),
            flipped,
            activePreset,
            ...(safePlaySession ? { playSession: safePlaySession } : {}),
            savedAt: Date.now(),
          });
          localStorage.setItem(STORAGE_KEYS.LAST_SESSION, compact);
        }
      } catch {
        // ignore storage quota errors
      }
    };
    const timer = setTimeout(persistSession, 200);
    window.addEventListener('beforeunload', persistSession);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeunload', persistSession);
    };
  }, [tree, flipped, activePreset, multiPgnList, activeMultiPgnIndex, playSession, activeDrill]);

  /* Central Mode & Process Coordinator */
  const transitionStudioMode = useCallback(
    (targetMode: StudioTargetMode, onProceed: () => void, skipConfirm = false) => {
      const { hasRunningSparring, hasRunningMatch } =
        isSparringOrMatchActiveForTransition(targetMode);

      if (!skipConfirm && (hasRunningSparring || hasRunningMatch)) {
        const isNl = langRef.current === 'nl';
        setPendingModeTransition({
          title: hasRunningMatch
            ? isNl
              ? 'Actieve Engine Match afbreken?'
              : 'Abort active Engine Match?'
            : isNl
              ? 'Actieve Sparringpartij verlaten?'
              : 'Leave active Sparring game?',
          message: hasRunningMatch
            ? isNl
              ? 'Er draait momenteel een Engine Match. Wil je de match stoppen en doorgaan?'
              : 'An Engine Match is currently running. Stop the match and continue?'
            : isNl
              ? 'Je hebt een lopende Sparringpartij op het bord. Wil je deze beëindigen en wisselen?'
              : 'You have an active Sparring game in progress. End it and switch modes?',
          onConfirm: () => {
            setPendingModeTransition(null);
            transitionStudioMode(targetMode, onProceed, true);
          },
        });
        return;
      }

      setIsAutoPlaying(false);
      setVariationPicker(null);

      stopTasksForModeTransition(targetMode);
      cleanupSparringAndMatchForTransition(targetMode);

      if (targetMode !== 'drill' && activeDrill) {
        setActiveDrill(null);
      }

      onProceed();
    },
    [
      isSparringOrMatchActiveForTransition,
      cleanupSparringAndMatchForTransition,
      stopTasksForModeTransition,
      activeDrill,
      setActiveDrill,
    ]
  );
  transitionStudioModeRef.current = transitionStudioMode;

  /* Board Move Handler */
  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: PieceRole) => {
      setIsAutoPlaying(false);

      if (handleDrillBoardMove(from, to, promotion)) {
        return;
      }

      const nextTree = addMoveToTree(tree, from, to, promotion);
      if (!nextTree) return;
      const movedNode = nextTree.nodes[nextTree.currentNodeId];
      if (movedNode) {
        playChessSound(getSoundKindForSan(movedNode.san), soundEnabled);
      }
      setTree(nextTree);
      applySparringPlayerMoveIncrement();
    },
    [handleDrillBoardMove, tree, soundEnabled, applySparringPlayerMoveIncrement]
  );

  /* Language, Appearance & Database Handlers */
  const handleChangeLanguage = useCallback(
    (nextLang: LanguageId) => {
      setLang(nextLang);
      localStorage.setItem(STORAGE_KEYS.LANG, nextLang);
      showToast(
        nextLang === 'nl'
          ? 'Taal gewijzigd naar Nederlands.'
          : 'Language switched to English (International).',
        'info'
      );
    },
    [showToast]
  );

  const handleChangePieceSet = useCallback((set: PieceSetId) => {
    const safe = VALID_PIECE_SETS.has(set) ? set : 'atelier';
    setPieceSet(safe);
    localStorage.setItem(STORAGE_KEYS.PIECE_SET, safe);
  }, []);

  const handleChangeBoardTheme = useCallback((theme: BoardThemeId) => {
    const safe = VALID_BOARD_THEMES.has(theme) ? theme : 'walnut';
    setBoardTheme(safe);
    localStorage.setItem(STORAGE_KEYS.BOARD_THEME, safe);
    const meta = BOARD_THEMES[safe] ?? BOARD_THEMES.walnut;
    if (meta?.recommendedAccent) {
      setCustomTheme((prev) => ({ ...prev, accentColor: meta.recommendedAccent! }));
    }
  }, []);

  const handleChangeUiTheme = useCallback((theme: UiThemeId) => {
    setUiTheme(theme);
    localStorage.setItem(STORAGE_KEYS.UI_THEME, theme);
    const coolAccent = theme === 'light_cool' ? '#3D7AB5' : '#5E9ED6';
    const warmAccent = '#C99A5B';
    setCustomTheme((prev) => ({
      ...prev,
      accentColor: theme === 'dark_cool' || theme === 'light_cool' ? coolAccent : warmAccent,
    }));
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEYS.SOUND_ENABLED, String(next));
      return next;
    });
  }, []);

  const handleImportDatabasePgnFile = useCallback(async () => {
    if (window.shamata?.dbImportPgnDialog) {
      const res = await window.shamata.dbImportPgnDialog();
      if (res.canceled) {
        setDbImportProgress(null);
        return;
      }
      if (!res.ok || !res.source) {
        setDbImportProgress(null);
        showToast(
          res.error ||
            (lang === 'nl'
              ? 'Geen geldige partijen gevonden in dit bestand.'
              : 'No valid games found in this PGN file.'),
          'error'
        );
        return;
      }
      if (res.sources) setDbSources(res.sources);
      if (typeof res.totalAll === 'number') setDbTotalGames(res.totalAll);
      setLastImportedDb((cur) => ({
        sourceName: res.source!.name,
        seq: (cur?.seq ?? 0) + 1,
      }));
      setDbBrowserScope('all');
      setShowDatabaseBrowser(true);
      showToast(
        lang === 'nl'
          ? `${res.source.gameCount.toLocaleString('nl-NL')} partijen geladen uit ${res.source.name} (${res.durationMs ?? 0} ms).`
          : `Loaded ${res.source.gameCount.toLocaleString('en-US')} games from ${res.source.name} (${res.durationMs ?? 0} ms).`,
        'success'
      );
      return;
    }

    const file = await window.shamata?.openPgnFile();
    if (!file) return;
    const parsed = parseMultiGamePgnDatabase(file.content, 5000, file.fileName);
    if (parsed.length > 0) {
      setDatabaseGames((prev) => [...parsed, ...prev]);
      setDbTotalGames((n) => n + parsed.length);
      setLastImportedDb((cur) => ({ sourceName: file.fileName, seq: (cur?.seq ?? 0) + 1 }));
      setDbBrowserScope('all');
      setShowDatabaseBrowser(true);
      showToast(
        lang === 'nl'
          ? `${parsed.length} partijen geïndexeerd uit ${file.fileName}.`
          : `Indexed ${parsed.length} games from ${file.fileName}.`,
        'success'
      );
    } else {
      showToast(
        lang === 'nl'
          ? 'Geen geldige partijen gevonden in dit bestand.'
          : 'No valid games found in this PGN file.',
        'error'
      );
    }
  }, [lang, showToast]);

  const handleCancelDatabaseImport = useCallback(() => {
    window.shamata?.dbCancelImport();
    setDbImportProgress(null);
    showToast(
      lang === 'nl' ? 'Database-import geannuleerd.' : 'Database import canceled.',
      'info'
    );
  }, [lang, showToast]);

  const handleRemoveDatabaseSource = useCallback(
    async (sourceId: string) => {
      if (!window.shamata?.dbRemoveSource) return;
      const res = await window.shamata.dbRemoveSource(sourceId);
      if (res.ok) {
        setDbSources(res.sources);
        setDbTotalGames(res.totalAll);
        showToast(
          lang === 'nl'
            ? 'Database verwijderd uit bibliotheek.'
            : 'Database removed from library.',
          'info'
        );
      }
    },
    [lang, showToast]
  );

  const resolveGamePgnById = useCallback(
    async (gameId: string): Promise<string | null> => {
      if (window.shamata?.dbGetGamePgn) {
        const pgn = await window.shamata.dbGetGamePgn(gameId);
        if (pgn) return pgn;
      }
      const fallback = databaseGames.find((g) => g.id === gameId);
      return fallback?.pgn ?? null;
    },
    [databaseGames]
  );

  const handleLoadDbGameByIdAtPly = useCallback(
    async (gameId: string, plyIndex: number) => {
      const pgn = await resolveGamePgnById(gameId);
      if (pgn) handleLoadDbGameAtPly(pgn, plyIndex);
    },
    [resolveGamePgnById, handleLoadDbGameAtPly]
  );

  const handleSparFromDbGameByIdAtPly = useCallback(
    async (gameId: string, plyIndex: number) => {
      const pgn = await resolveGamePgnById(gameId);
      if (!pgn) return;
      const imported = importPgnToTree(pgn);
      if (!imported) return;
      const mainline = getMainlineNodes(imported);
      const targetNode = mainline[Math.max(0, Math.min(plyIndex, mainline.length - 1))];
      const positioned = targetNode ? navigateToNode(imported, targetNode.id) : imported;

      transitionStudioMode('load_game', () => {
        resetAllAnalysisOverlays();
        setMultiPgnList([]);
        setTree(positioned);
        applyWorkspacePreset('play');
        showToast(
          lang === 'nl'
            ? 'Stelling geladen in Play & Spar — klik op Start om vanaf hier te spelen.'
            : 'Position loaded into Play & Spar — click Start to play from here.',
          'info'
        );
      });
    },
    [
      resolveGamePgnById,
      transitionStudioMode,
      resetAllAnalysisOverlays,
      setMultiPgnList,
      applyWorkspacePreset,
      lang,
      showToast,
    ]
  );

  const handleAddPolyglotBook = useCallback(async () => {
    if (!window.shamata?.bookAddBinDialog) return;
    const res = await window.shamata.bookAddBinDialog();
    if (res.canceled) return;
    if (!res.ok) {
      showToast(res.error || 'Could not load .bin book.', 'error');
      return;
    }
    if (res.books) setPolyglotBooks(res.books);
    showToast(
      lang === 'nl'
        ? `Polyglot boek geladen: ${res.book?.name}`
        : `Polyglot book loaded: ${res.book?.name}`,
      'success'
    );
  }, [lang, showToast]);

  const handleRemovePolyglotBook = useCallback(async (bookId: string) => {
    if (!window.shamata?.bookRemove) return;
    const next = await window.shamata.bookRemove(bookId);
    setPolyglotBooks(next);
  }, []);

  const handleSaveUserProfile = useCallback(
    (next: UserPlayerProfile) => {
      setUserProfile(next);
      try {
        localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      setShowWelcomeModal(false);
      showToast(
        lang === 'nl' ? 'Spelersprofiel opgeslagen.' : 'Player profile saved.',
        'success'
      );
    },
    [lang, showToast]
  );

  useStudioKeyboardShortcuts({
    lang,
    tree,
    setTree,
    soundEnabled,
    isAnalyzing,
    isReviewRunning,
    downloadHubBusy,
    playSessionActive: Boolean(playSession?.active),
    playSessionStatus: playSession?.status,
    engineMatchStatus: engineMatch?.status,
    variationPicker,
    setVariationPicker,
    pendingModeTransition,
    setPendingModeTransition,
    userProfile,
    setUserProfile,
    appVersion,
    showPlayerRatingModal,
    setShowPlayerRatingModal,
    showWelcomeModal,
    setShowWelcomeModal,
    showUpdateModal,
    setShowUpdateModal,
    showThemeStudioModal,
    setShowThemeStudioModal,
    showLiveBroadcastsModal,
    setShowLiveBroadcastsModal,
    showBroadcastModal,
    setShowBroadcastModal,
    showDownloadHubModal,
    setShowDownloadHubModal,
    showOpponentPrepModal,
    setShowOpponentPrepModal,
    showRepertoireStudioModal,
    setShowRepertoireStudioModal,
    showHorizonModal,
    setShowHorizonModal,
    showHelpManualModal,
    setShowHelpManualModal,
    showDatabaseBrowser,
    setShowDatabaseBrowser,
    setDbBrowserScope,
    showEngineManagerModal,
    setShowEngineManagerModal,
    showBoardSetupModal,
    setShowBoardSetupModal,
    showCommandPalette,
    setShowCommandPalette,
    setIsAutoPlaying,
    setIsAnalyzing,
    setFlipped,
    setIsThreatMode,
    setShowXRay,
    setBlindCalcMode,
    handleSavePgnFile,
    handleOpenPgnFile,
    handleImportPgnOrFenText,
    showToast,
  });

  const studioCommands = useStudioCommands({
    lang,
    showXRay,
    blindCalcMode,
    soundEnabled,
    transitionStudioModeRef,
    applyWorkspacePreset,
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
    setShowOpponentPrepModal,
    setDbBrowserScope,
    setShowDatabaseBrowser,
    setShowEngineManagerModal,
    setShowHelpManualModal,
    setShowPlayerRatingModal,
    setShowXRay,
    setBlindCalcMode,
    setIsThreatMode,
    setIsAnalyzing,
    setShowBoardSetupModal,
    setFlipped,
    setShowRepertoireStudioModal,
    setShowDownloadHubModal,
    setShowLiveBroadcastsModal,
    setShowHorizonModal,
    setShowBroadcastModal,
    setShowThemeStudioModal,
  });

  const contextValue: StudioContextValue = {
    lang,
    tree,
    currentFen,
    analysisFen,
    flipped,
    pieceSet,
    boardTheme,
    boardTexture: customTheme.texture ?? 'none',
    boardTextureIntensity: customTheme.textureIntensity ?? 65,
    boardFrameStyle: customTheme.frameStyle ?? 'classic',
    coordsPlacement: customTheme.coordsPlacement ?? 'inside',
    pieceScale: customTheme.pieceScale ?? 88,
    pieceShadow: customTheme.pieceShadow ?? 'soft',
    legalMoveStyle: customTheme.legalMoveStyle ?? 'dots',
    selectedColor: customTheme.selectedColor ?? '#C99A5B',
    checkColor: customTheme.checkColor ?? '#D2443C',
    uiTheme,
    showEngineArrows,
    showXRay,
    blindCalcMode,
    telemetry,
    horizonRunning,
    horizonStatus,
    horizonBranches,
    horizonAutoInserted: horizonConfig.autoInsertToTree,
    variationPicker,
    multiPgnList,
    activeMultiPgnIndex,
    isAnalyzing,
    isThreatMode,
    isAutoPlaying,
    engineConfigs,
    engineStates,
    cloudEngineConfigs: cloudEngines,
    cloudEngineStates,
    polyglotBooks,
    engineArrows,
    threatArrow,
    hintArrow,
    hintLoading,
    primaryEvalCp,
    primaryEvalMate,
    primaryWdl,
    opening,
    databaseGames,
    dbSources,
    dbTotalGames,
    dbImportProgress,
    lastImportedDb,
    savedGames,
    repertoire,
    srsStore,
    activeDrill,
    playSession,
    liveClocks:
      liveBroadcast.activeGameId && liveBroadcast.autoSyncMainBoard
        ? liveBroadcast.liveClocks
        : null,
    refutationArrows:
      refutationOverlay && refutationOverlay.fen === currentFen ? refutationOverlay.arrows : [],
    onClearRefutationArrows: () => setRefutationOverlay(null),
    ratingLedger,
    engineMatch,
    lichessBotSnapshot,
    selectedLichessLiveGameId,
    isReviewRunning,
    reviewProgress,
    reviewSummary,
    handleBoardMove,
    handleUpdateUserShapes: (arrows, highlights) =>
      setTree((t) => updateNodeUserShapes(t, t.currentNodeId, arrows, highlights)),
    handleSelectNode: (nodeId) => {
      setIsAutoPlaying(false);
      setTree((t) => {
        const next = navigateToNode(t, nodeId);
        if (next.currentNodeId !== t.currentNodeId) {
          const n = next.nodes[next.currentNodeId];
          playChessSound(n?.san ? getSoundKindForSan(n.san) : 'move', soundEnabled);
        }
        return next;
      });
    },
    handleSelectMultiPgnIndex,
    handleStepStart: () => {
      setIsAutoPlaying(false);
      setTree((t) => {
        const next = stepToStart(t);
        if (next.currentNodeId !== t.currentNodeId) {
          playChessSound('move', soundEnabled);
        }
        return next;
      });
    },
    handleStepBack: () => {
      setIsAutoPlaying(false);
      setTree((t) => {
        const next = stepBackward(t);
        if (next.currentNodeId !== t.currentNodeId) {
          const n = next.nodes[next.currentNodeId];
          playChessSound(n?.san ? getSoundKindForSan(n.san) : 'move', soundEnabled);
        }
        return next;
      });
    },
    handleStepForward: () => {
      setIsAutoPlaying(false);
      setTree((t) => {
        const next = stepForward(t, 0);
        const n = next.nodes[next.currentNodeId];
        if (n && n.id !== t.currentNodeId) {
          playChessSound(getSoundKindForSan(n.san), soundEnabled);
        }
        return next;
      });
    },
    handleStepEnd: () => {
      setIsAutoPlaying(false);
      setTree((t) => {
        const next = stepToEnd(t);
        if (next.currentNodeId !== t.currentNodeId) {
          const n = next.nodes[next.currentNodeId];
          playChessSound(n?.san ? getSoundKindForSan(n.san) : 'move', soundEnabled);
        }
        return next;
      });
    },
    handleToggleAutoPlay: () => setIsAutoPlaying((v) => !v),
    handleToggleXRay: () => setShowXRay((v) => !v),
    handleToggleBlindCalc: () => setBlindCalcMode((v) => !v),
    handleFlipBoard: () => setFlipped((v) => !v),
    handleToggleThreat: () => {
      setIsThreatMode((v) => !v);
      setIsAnalyzing(true);
    },
    handleToggleAnalysis: () => setIsAnalyzing((v) => !v),
    handleToggleEngineEnabled,
    handleUpdateEngineConfig,
    handlePlayUciMoveFromStudio: (uci: string) => {
      if (uci.length < 4) return;
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promoMap: Record<string, PieceRole> = {
        q: 'queen',
        r: 'rook',
        b: 'bishop',
        n: 'knight',
      };
      handleBoardMove(from, to, promoMap[uci[4]?.toLowerCase() ?? '']);
    },
    handleSparFromCurrentPosition,
    handleRunHorizonExplore,
    handleChangePieceSet,
    handleChangeBoardTheme,
    handleChangeUiTheme,
    handleToggleEngineArrows: () => setShowEngineArrows((v) => !v),
    handleOpenThemeStudio: () => setShowThemeStudioModal(true),
    handleOpenEngineManager: () => setShowEngineManagerModal(true),
    handleInsertPvLine: (uciMoves, engineName, evalStr) => {
      if (isThreatMode) return;
      setTree((t) =>
        appendUciLineToTree(t, t.currentNodeId, uciMoves, `${engineName}: ${evalStr}`)
      );
    },
    handleVariationPickerSelect: (childNodeId) => {
      setVariationPicker(null);
      setTree((t) => {
        const next = navigateToNode(t, childNodeId);
        const n = next.nodes[childNodeId];
        if (n) playChessSound(getSoundKindForSan(n.san), soundEnabled);
        return next;
      });
    },
    handleVariationPickerHover: (index) => {
      setVariationPicker((prev) => (prev ? { ...prev, selectedIndex: index } : null));
    },
    handleVariationPickerClose: () => setVariationPicker(null),
    handlePromoteVariation: (nodeId) => setTree((t) => promoteVariation(t, nodeId)),
    handlePromoteToMainline: (nodeId) => setTree((t) => promoteVariationToMainline(t, nodeId)),
    handleExploreHorizonFromNode,
    handleSparFromNode,
    handleDeleteSubtree: (nodeId) => setTree((t) => deleteSubtree(t, nodeId)),
    handleToggleNag: (nodeId, nag) => setTree((t) => toggleNodeNag(t, nodeId, nag)),
    handleUpdateComment: (nodeId, comment) => setTree((t) => setNodeComment(t, nodeId, comment)),
    handleUpdateHeaders: (patch) => setTree((t) => updateGameHeaders(t, patch)),
    handleNewGame,
    handleOpenPgnFile,
    handleSavePgnFile,
    handleExportGamePdf,
    handleSaveCurrentToLibrary,
    handleDeleteLibraryGame,
    handleExportLibraryGamePgn,
    handleImportPgnOrFenText,
    handleCopyPgn,
    handleCopyFen,
    handleRunBatchReview,
    handleCancelBatchReview,
    handlePlaySanMoveFromBook: (san) => {
      const played = playSanOnFen(currentFen, san);
      if (played) {
        playChessSound(getSoundKindForSan(played.san), soundEnabled);
        setTree((t) => addMoveToTree(t, played.from, played.to) ?? t);
      }
    },
    handleLoadDatabaseGame: (pgn) => {
      handleImportPgnOrFenText(pgn);
    },
    handleLoadDatabaseGameById: (gameId) => {
      void handleLoadDbGameByIdAtPly(gameId, 0);
    },
    handleOpenDatabaseBrowser: (initialScope = 'all') => {
      setDbBrowserScope(initialScope);
      setShowDatabaseBrowser(true);
    },
    handleOpenOpponentPrep: () => setShowOpponentPrepModal(true),
    handleImportDatabasePgnFile,
    handleCancelDatabaseImport,
    handleRemoveDatabaseSource,
    handleAddPolyglotBook,
    handleRemovePolyglotBook,
    handleLoadRepertoireChapter,
    handleSaveCurrentTreeToRepertoire,
    handleDeleteRepertoireChapter,
    handleExportRepertoireChapterPgn,
    handleExportRepertoireChapterPdf,
    handleUpdateChapterFromCurrentTree,
    handleImportPgnToRepertoire,
    handleOpenRepertoireStudio: () => setShowRepertoireStudioModal(true),
    handleStartRepertoireDrill,
    handleScanRepertoireNovelties,
    handleAddDeviationToRepertoireChapter,
    handleStopRepertoireDrill,
    handleStartPlaySession,
    handleRematch,
    handleExitPlayToSetup,
    handleResignPlaySession,
    handleOfferDraw,
    handleTakebackPlayMove,
    handleForceEngineMoveNow,
    handleRequestHint,
    handleCoachTakeback,
    handleCoachPlayAnyway,
    handleOpenRatingModal: () => setShowPlayerRatingModal(true),
    handleSwitchToPostMortem,
    handleStartEngineMatch,
    handleTogglePauseMatchAfterGame,
    handleStopEngineMatch,
    handleExitEngineMatchToSetup,
    handleSelectMatchGame,
    handleExportMatchPgn: () => void handleExportMatchPgn(),
    handleExportMatchPdf: () => void handleExportMatchPdf(),
    handleSelectLichessLiveGame,
    handleOpenLichessCompletedInAnalysis,
    handleExportLichessCompletedPgn: (g) => void handleExportLichessCompletedPgn(g),
    handleLichessSaveToken,
    handleLichessClearToken,
    handleLichessRefreshAccount,
    handleLichessUpgradeAccount,
    handleLichessUpdateConfig,
    handleLichessConnect,
    handleLichessDisconnect,
    handleLichessTogglePauseChallenges,
    handleLichessRespondChallenge,
    handleLichessCreateChallenge,
    handleLichessChallengeAi,
    handleLichessAbortOrResign,
    handleLichessSendChat,
    handleLichessClearLogs,
  };

  // Route the 4 workbench modals into non-blocking Dockview panels when Dockview is ready
  useEffect(() => {
    if (!dockReady) return;
    if (showDatabaseBrowser) {
      setShowDatabaseBrowser(false);
      handleOpenPanel('database');
    }
  }, [dockReady, showDatabaseBrowser, handleOpenPanel]);

  useEffect(() => {
    if (!dockReady) return;
    if (showHorizonModal) {
      setShowHorizonModal(false);
      handleOpenPanel('horizon');
    }
  }, [dockReady, showHorizonModal, setShowHorizonModal, handleOpenPanel]);

  useEffect(() => {
    if (!dockReady) return;
    if (showOpponentPrepModal) {
      setShowOpponentPrepModal(false);
      handleOpenPanel('opponentPrep');
    }
  }, [dockReady, showOpponentPrepModal, handleOpenPanel]);

  useEffect(() => {
    if (!dockReady) return;
    if (showRepertoireStudioModal) {
      setShowRepertoireStudioModal(false);
      handleOpenPanel('repertoire');
    }
  }, [dockReady, showRepertoireStudioModal, handleOpenPanel]);

  const modalsProps: StudioModalsProps = {
    lang,
    uiTheme,
    boardTheme,
    pieceSet,
    customTheme,
    setCustomTheme,
    appVersion,
    userProfile,
    soundEnabled,
    tree,
    setTree,
    currentFen,
    engineConfigs,
    setEngineConfigs,
    cloudEngines,
    setCloudEngines,
    discoveredEngines,
    polyglotBooks,
    setPolyglotBooks,
    databaseGames,
    dbSources,
    setDbSources,
    dbTotalGames,
    setDbTotalGames,
    dbImportProgress,
    lastImportedDb,
    setLastImportedDb,
    dbBrowserScope,
    setDbBrowserScope,
    opponentPrepInitialPlayer,
    setOpponentPrepInitialPlayer,
    horizonRootFen,
    setHorizonRootFen,
    horizonConfig,
    horizonRunning,
    horizonStatus,
    horizonProgress,
    horizonNodesEvaluated,
    horizonBranches,
    setHorizonBranches,
    repertoire,
    srsStore,
    ratingLedger,
    isReviewRunning,
    reviewProgress,
    setReviewSummary,
    setMultiPgnList,
    setIsAnalyzing,
    broadcastReport,
    liveBroadcast,
    updateInfo,
    setUpdateInfo,
    studioCommands,
    showCommandPalette,
    setShowCommandPalette,
    showHorizonModal,
    setShowHorizonModal,
    showOpponentPrepModal,
    setShowOpponentPrepModal,
    showRepertoireStudioModal,
    setShowRepertoireStudioModal,
    showEngineManagerModal,
    setShowEngineManagerModal,
    showHelpManualModal,
    setShowHelpManualModal,
    showWelcomeModal,
    setShowWelcomeModal,
    showUpdateModal,
    setShowUpdateModal,
    showDatabaseBrowser,
    setShowDatabaseBrowser,
    showPlayerRatingModal,
    setShowPlayerRatingModal,
    showBoardSetupModal,
    setShowBoardSetupModal,
    showDownloadHubModal,
    setShowDownloadHubModal,
    setDownloadHubBusy,
    showLiveBroadcastsModal,
    setShowLiveBroadcastsModal,
    showBroadcastModal,
    setShowBroadcastModal,
    showThemeStudioModal,
    setShowThemeStudioModal,
    setRefutationOverlay,
    showToast,
    transitionStudioMode,
    applyWorkspacePreset,
    handleOpenPanel,
    resetAllAnalysisOverlays,
    startPlayWithExplicitFen,
    handleChangeLanguage,
    handleChangeUiTheme,
    handleChangeBoardTheme,
    handleChangePieceSet,
    handleSaveUserProfile,
    handleChangeHorizonConfig,
    handleStartHorizonExplore,
    handleStopHorizonExplore,
    handleJumpToHorizonBranch,
    handleInsertHorizonBranch,
    handleUpdateHorizonBranchMeta,
    handleSaveHorizonProject,
    handleExportHorizonPdf,
    handleOpenHorizonProject,
    handleImportDatabasePgnFile,
    handleCancelDatabaseImport,
    handleRemoveDatabaseSource,
    handleLoadDbGameByIdAtPly,
    handleSparFromDbGameByIdAtPly,
    handleSaveCurrentTreeToRepertoire,
    handleImportPgnToRepertoire,
    handleUpdateRepertoireChapterMeta,
    handleUpdateChapterFromCurrentTree,
    handleMergePgnIntoChapter,
    handleDeleteRepertoireChapter,
    handleOpenChapterTreeAtNode,
    handleStartRepertoireDrill,
    handleStartRepertoireLineDrill,
    handleResetChapterSrs,
    handleScanRepertoireNovelties,
    handleAddDeviationToRepertoireChapter,
    handleExportRepertoireChapterPgn,
    handleExportRepertoireChapterPdf,
    handleAddEngineExe,
    handleScanEngineDir,
    handleAddDiscoveredEngine,
    handleProbeEngine,
    handleSelectSyzygyDir,
    handleToggleSyncProfileElo,
    handleCalibrateStartingElo,
    handleResetRatingHistory,
    handleRunBroadcastAnalysis,
    handleCancelBatchReview,
  };

  return (
    <StudioContext.Provider value={contextValue}>
      <EmbeddedDockContext.Provider value={buildEmbeddedDockRenderers(modalsProps)}>
        <div
          className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#141312] text-[#ECE7DF]"
          onDragOver={handleRootDragOver}
          onDragLeave={handleRootDragLeave}
          onDrop={handleRootDrop}
        >
          {isDragOverPgn && (
            <div className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm">
              <div className="rounded-2xl border-2 border-dashed border-[#C99A5B] bg-[#1C1A17]/95 px-10 py-8 text-center shadow-2xl">
                <div className="text-lg font-semibold text-[#F4EFE6]">
                  {lang === 'nl' ? 'Laat PGN-bestand los om te openen' : 'Drop PGN file to open'}
                </div>
                <div className="mt-1.5 text-xs text-[#B5AEA4]">
                  {lang === 'nl'
                    ? 'Ondersteunt .pgn en .txt partijen en collecties tot 25 MB'
                    : 'Supports .pgn and .txt games and collections up to 25 MB'}
                </div>
              </div>
            </div>
          )}
          <PieceMaterialDefs customTheme={customTheme} />

          <StudioTopBar
            lang={lang}
            activePreset={activePreset}
            hasCustomSavedLayout={hasCustomSavedLayout}
            soundEnabled={soundEnabled}
            showXRay={showXRay}
            blindCalcMode={blindCalcMode}
            isAnalyzing={isAnalyzing}
            isThreatMode={isThreatMode}
            showEngineArrows={showEngineArrows}
            pieceSet={pieceSet}
            boardTheme={boardTheme}
            uiTheme={uiTheme}
            onChangeLanguage={handleChangeLanguage}
            onChangeUiTheme={handleChangeUiTheme}
            onApplyPreset={(preset) => {
              const targetMode =
                preset === 'lichess-bot'
                  ? 'lichess_bot'
                  : preset === 'play'
                    ? 'sparring'
                    : 'analysis';
              transitionStudioMode(targetMode, () => applyWorkspacePreset(preset));
            }}
            onSaveCustomLayout={handleSaveCustomLayout}
            onRestoreCustomLayout={handleRestoreCustomLayout}
            onOpenPanel={handleOpenPanel}
            onOpenCommandPalette={() => setShowCommandPalette(true)}
            onOpenBoardSetup={() => setShowBoardSetupModal(true)}
            onOpenDatabaseBrowser={() => {
              setDbBrowserScope('all');
              setShowDatabaseBrowser(true);
            }}
            onOpenDownloadHub={() => setShowDownloadHubModal(true)}
            onOpenLiveBroadcasts={() => setShowLiveBroadcastsModal(true)}
            onOpenThemeStudio={() => setShowThemeStudioModal(true)}
            onOpenEngineManager={() => setShowEngineManagerModal(true)}
            onOpenOpponentPrep={() => {
              setOpponentPrepInitialPlayer(undefined);
              setShowOpponentPrepModal(true);
            }}
            onOpenHelpManual={() => setShowHelpManualModal(true)}
            onOpenWelcomeModal={() => setShowWelcomeModal(true)}
            onOpenUpdateModal={() => setShowUpdateModal(true)}
            onExportPdf={handleExportGamePdf}
            onOpenRepertoire={() => setShowRepertoireStudioModal(true)}
            availableUpdateVersion={updateInfo?.updateAvailable ? updateInfo.latestVersion : null}
            onNewGame={handleNewGame}
            onOpenPgnFile={handleOpenPgnFile}
            onSetDefaultPgnApp={handleSetDefaultPgnApp}
            onSavePgnFile={handleSavePgnFile}
            onSaveToLibrary={() => handleSaveCurrentToLibrary(false)}
            onCopyPgn={handleCopyPgn}
            onCopyFen={handleCopyFen}
            onFlipBoard={() => setFlipped((v) => !v)}
            onToggleSound={handleToggleSound}
            onToggleXRay={() => setShowXRay((v) => !v)}
            onToggleBlindCalc={() => setBlindCalcMode((v) => !v)}
            onToggleAnalysis={() => setIsAnalyzing((v) => !v)}
            onToggleThreat={() => {
              setIsThreatMode((v) => !v);
              setIsAnalyzing(true);
            }}
            onToggleEngineArrows={() => setShowEngineArrows((v) => !v)}
            onRunHorizonExplore={handleRunHorizonExplore}
            onRunBatchReview={handleRunBatchReview}
            onChangePieceSet={handleChangePieceSet}
            onChangeBoardTheme={handleChangeBoardTheme}
          />

          <LiveBroadcastStrip
            lang={lang}
            liveBroadcast={liveBroadcast}
            pieceSet={pieceSet}
            boardTheme={boardTheme}
            isCollapsed={liveBroadcastStripCollapsed}
            onToggleCollapsed={() => setLiveBroadcastStripCollapsed((v) => !v)}
            onOpenModal={() => setShowLiveBroadcastsModal(true)}
          />

          <main className="relative flex-1 min-h-0 overflow-hidden p-1.5">
            <DockviewReact
              theme={SHAMATA_DOCK_THEME}
              components={DOCK_COMPONENTS}
              tabComponents={DOCK_TAB_COMPONENTS}
              onReady={handleDockReady}
            />
          </main>

          <StudioModals {...modalsProps} />

          {/* Mode Transition Confirmation Dialog */}
          {pendingModeTransition && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
              <div
                role="dialog"
                aria-modal="true"
                className="w-full max-w-md rounded-xl border border-[#473D31] bg-[#181715] p-5 text-[#F4EFE6] shadow-2xl"
              >
                <h3 className="text-sm font-bold text-[#ECC48B]">{pendingModeTransition.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#CFC8BC]">
                  {pendingModeTransition.message}
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    onClick={() => setPendingModeTransition(null)}
                    className="rounded border border-[#38322B] bg-[#24211E] px-3 py-1.5 text-xs text-[#ECE7DF] hover:border-[#C99A5B]"
                  >
                    {lang === 'nl' ? 'Annuleren' : 'Cancel'}
                  </button>
                  <button
                    onClick={pendingModeTransition.onConfirm}
                    className="rounded bg-[#C99A5B] px-3.5 py-1.5 text-xs font-semibold text-[#161514] hover:bg-[#D8AA6B]"
                  >
                    {lang === 'nl' ? 'Stop sessie & ga door' : 'Stop session & continue'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Warm Studio Toast Notification */}
          {toast && (
            <div
              className={`fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-2xl transition-all ${
                toast.tone === 'success'
                  ? 'border-[#C99A5B]/60 bg-[#221E18] text-[#F3E2C7]'
                  : toast.tone === 'error'
                    ? 'border-[#C85A53]/65 bg-[#2B1918] text-[#F5B0AB]'
                    : 'border-[#3A352F] bg-[#1E1D1B] text-[#E5DDD0]'
              }`}
            >
              {toast.tone === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-[#C99A5B]" />
              ) : (
                <Info className="h-4 w-4 text-[#C99A5B]" />
              )}
              <span>{toast.text}</span>
            </div>
          )}
        </div>
      </EmbeddedDockContext.Provider>
    </StudioContext.Provider>
  );
};

export default App;
