import {
  DockviewDefaultTab,
  DockviewReact,
  type DockviewApi,
  type DockviewReadyEvent,
  type DockviewTheme,
  type IDockviewPanelHeaderProps,
} from 'dockview';
import { CheckCircle2, Info } from 'lucide-react';
import { computeBoardInteractionState } from './core/studioModeGuards';
import React, {
  Suspense,
  createContext,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
const BoardSetupModal = lazy(() =>
  import('./components/BoardSetupModal').then((m) => ({ default: m.BoardSetupModal }))
);
import { ChessBoardPanel } from './components/ChessBoardPanel';
import { EngineMatchPanel } from './components/EngineMatchPanel';
import {
  applyCustomThemeCssVars,
  BOARD_THEMES,
  DEFAULT_CUSTOM_THEME,
  PieceMaterialDefs,
} from './components/ChessPieces';
import {
  CommandPaletteModal,
  type StudioCommand,
} from './components/CommandPaletteModal';
const DatabaseBrowserModal = lazy(() =>
  import('./components/DatabaseBrowserModal').then((m) => ({ default: m.DatabaseBrowserModal }))
);
const DownloadHubModal = lazy(() =>
  import('./components/DownloadHubModal').then((m) => ({ default: m.DownloadHubModal }))
);
const EngineManagerModal = lazy(() =>
  import('./components/EngineManagerModal').then((m) => ({ default: m.EngineManagerModal }))
);
import { EvalGraphPanel } from './components/EvalGraphPanel';
const HelpManualModal = lazy(() =>
  import('./components/HelpManualModal').then((m) => ({ default: m.HelpManualModal }))
);
import { UpdateModal, type UpdateInfo } from './components/UpdateModal';
import { WelcomeModal } from './components/WelcomeModal';
const HorizonMinimaxModal = lazy(() =>
  import('./components/HorizonMinimaxModal').then((m) => ({ default: m.HorizonMinimaxModal }))
);
import { LiveBroadcastStrip } from './components/LiveBroadcastStrip';
import {
  LichessBotPanel,
  type LichessBotSectionId,
} from './components/LichessBotPanel';
import {
  MoveTreePanel,
  type MultiPgnEntry,
  type VariationPickerState,
} from './components/MoveTreePanel';
import { MultiEnginePanel } from './components/MultiEnginePanel';
const OpponentPrepModal = lazy(() =>
  import('./components/OpponentPrepModal').then((m) => ({ default: m.OpponentPrepModal }))
);
const PlayerRatingModal = lazy(() =>
  import('./components/PlayerRatingModal').then((m) => ({ default: m.PlayerRatingModal }))
);
import { PlaySparPanel } from './components/PlaySparPanel';
import { PreparationPanel } from './components/PreparationPanel';
const RepertoireStudioModal = lazy(() =>
  import('./components/RepertoireStudioModal').then((m) => ({ default: m.RepertoireStudioModal }))
);
import { ShamataStoryPanel } from './components/ShamataStoryPanel';
import { ShamataStudioPanel } from './components/ShamataStudioPanel';
import { StudioTopBar, type PanelId } from './components/StudioTopBar';
const BroadcastAnalysisModal = lazy(() =>
  import('./components/BroadcastAnalysisModal').then((m) => ({ default: m.BroadcastAnalysisModal }))
);
const LiveBroadcastsModal = lazy(() =>
  import('./components/LiveBroadcastsModal').then((m) => ({ default: m.LiveBroadcastsModal }))
);
const ThemeStudioModal = lazy(() =>
  import('./components/ThemeStudioModal').then((m) => ({ default: m.ThemeStudioModal }))
);
import {
  INITIAL_FEN,
  evaluateGameEnd,
  getSoundKindForSan,
  getTurnFromFen,
  playSanOnFen,
  playUciOnFen,
} from './core/chessRules';
import {
  addMoveAtNode,
  addMoveToTree,
  appendUciLineToTree,
  createEmptyGameTree,
  deleteSubtree,
  exportTreeToPgn,
  getActiveLineageInfo,
  getMainlineNodes,
  getPathNodes,
  importPgnToTree,
  navigateToNode,
  promoteVariation,
  promoteVariationToMainline,
  setNodeComment,
  stepBackward,
  stepForward,
  stepToEnd,
  stepToStart,
  switchSiblingVariation,
  toggleNodeNag,
  updateGameHeaders,
  updateNodeEvaluation,
  updateNodeUserShapes,
  type GameReviewSummary,
} from './core/gameTree';
import {
  queryCloudEngine,
  resolveCloudSparringMove,
} from './core/cloudEngine';
import { computeHumanThinkTimeMs } from './core/humanThinkTime';
import {
  MIN_RATED_PLIES,
  computeAdaptiveTargetElo,
  createInitialRatingLedger,
  detectBlunderCoachDrop,
  normalizedScoreToWhiteCp,
  parseRatingLedger,
  recordRatedGameResult,
} from './core/eloRating';
import {
  checkMatchAdjudication,
  exportEngineMatchPgn,
  formatContenderDisplayLabel,
  samplePairedBookOpening,
  computeSprtStatus,
  type EngineMatchConfig,
  type EngineMatchGameRecord,
  type EngineMatchState,
} from './core/engineMatch';
import type { HorizonBranchResult } from './core/horizonExplorer';
import { t } from './core/i18n';
import type { BroadcastBoardGame } from './core/liveBroadcasts';
import { createDefaultLichessBotConfig } from './core/lichessBotConfig';
import {
  computeLichessBotSoundAction,
  type LichessSoundTrackerState,
} from './core/lichessBotSound';
import { detectOpeningForFenSequence } from './core/openings';
import { parseMultiGamePgnDatabase } from './core/pgnDatabase';
import {
  analyzePositionTelemetry,
  type StrategicTelemetry,
} from './core/positionTelemetry';
import { buildEngineMatchPdfHtml } from './core/pdfExport';
import type { SrsProgressStore } from './core/repertoireSrs';
import {
  BUILTIN_GM_DATABASE_PGN,
  FEATURED_STUDY_PGN,
} from './core/sampleGames';
import { playChessSound } from './core/soundEffects';
import {
  getUiThemeMeta,
  sanitizeCustomTheme,
  VALID_UI_THEMES,
} from './core/themePresets';
import {
  createTreeHistory,
  recordTreeChange,
  redoTreeHistory,
  undoTreeHistory,
} from './core/gameTreeHistory';
import {
  applyShamataProfile,
  isShamataEngineConfig,
} from './core/shamataProfiles';
import {
  STORAGE_KEYS,
  formatTodayPgnDate,
  sanitizePgnFilenamePart,
  type StudioTargetMode,
  type TransitionStudioModeFn,
} from './core/storageKeys';
import { useEngineOrchestrator } from './hooks/useEngineOrchestrator';
import { useLiveBroadcast, type LiveClocksState } from './hooks/useLiveBroadcast';
import { usePgnFileLifecycle } from './hooks/usePgnFileLifecycle';
import { useRepertoireWorkflow, type ActiveDrillState } from './hooks/useRepertoireWorkflow';
import type {
  BoardArrow,
  BoardFrameStyleId,
  BoardTextureId,
  BoardThemeId,
  CloudEngineConfig,
  CoordsPlacementId,
  CustomThemeConfig,
  DatabaseGameRecord,
  DatabaseImportProgress,
  DatabaseSourceInfo,
  EngineConfig,
  EngineLiveState,
  EnginePaceId,
  GameHeaders,
  GameTree,
  LegalMoveStyleId,
  PieceShadowId,
  LanguageId,
  LichessBotConfig,
  LichessBotSnapshot,
  LichessCompletedGameRecord,
  LichessLiveGameState,
  OpeningInfo,
  PieceColor,
  PieceRole,
  PieceSetId,
  PlayConfig,
  PlayerRatingLedger,
  PlaySession,
  PolyglotBookInfo,
  RepertoireChapter,
  RepertoireNoveltyScanResponse,
  SavedLibraryGame,
  UiThemeId,
  UserPlayerProfile,
  WorkspacePresetId,
} from './types/chess';

const SHAMATA_DOCK_THEME: DockviewTheme = {
  name: 'shamata-warm',
  className: 'dockview-theme-shamata',
  gap: 3,
};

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

function computeEngineMovetimeMs(
  pace: EnginePaceId,
  engineRemainingMs: number | null
): number {
  switch (pace) {
    case 'fast':
      return 700;
    case 'normal':
      return 1500;
    case 'deep':
      return 3400;
    case 'clock':
      if (engineRemainingMs === null) return 1500;
      return Math.max(400, Math.min(4800, Math.round(engineRemainingMs * 0.035)));
  }
}

interface StudioContextValue {
  lang: LanguageId;
  tree: GameTree;
  currentFen: string;
  analysisFen: string;
  flipped: boolean;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  boardTexture: BoardTextureId;
  boardTextureIntensity: number;
  boardFrameStyle: BoardFrameStyleId;
  coordsPlacement: CoordsPlacementId;
  pieceScale: number;
  pieceShadow: PieceShadowId;
  legalMoveStyle: LegalMoveStyleId;
  selectedColor: string;
  checkColor: string;
  uiTheme: UiThemeId;
  showEngineArrows: boolean;
  showXRay: boolean;
  blindCalcMode: boolean;
  telemetry: StrategicTelemetry | null;
  horizonRunning: boolean;
  horizonStatus: string | null;
  horizonBranches: HorizonBranchResult[];
  horizonAutoInserted: boolean;
  variationPicker: VariationPickerState | null;
  multiPgnList: MultiPgnEntry[];
  activeMultiPgnIndex: number;
  isAnalyzing: boolean;
  isThreatMode: boolean;
  isAutoPlaying: boolean;
  engineConfigs: EngineConfig[];
  engineStates: EngineLiveState[];
  cloudEngineConfigs: CloudEngineConfig[];
  cloudEngineStates: EngineLiveState[];
  polyglotBooks: PolyglotBookInfo[];
  engineArrows: BoardArrow[];
  threatArrow: BoardArrow | null;
  hintArrow: BoardArrow | null;
  hintLoading: boolean;
  primaryEvalCp: number | null;
  primaryEvalMate: number | null;
  primaryWdl?: [number, number, number];
  opening: OpeningInfo | null;
  databaseGames: DatabaseGameRecord[];
  dbSources: DatabaseSourceInfo[];
  dbTotalGames: number;
  dbImportProgress: DatabaseImportProgress | null;
  lastImportedDb: { sourceName: string; seq: number } | null;
  savedGames: SavedLibraryGame[];
  repertoire: RepertoireChapter[];
  srsStore: SrsProgressStore;
  activeDrill: ActiveDrillState | null;
  playSession: PlaySession | null;
  liveClocks: LiveClocksState | null;
  refutationArrows: BoardArrow[];
  onClearRefutationArrows: () => void;
  ratingLedger: PlayerRatingLedger;
  engineMatch: EngineMatchState | null;
  lichessBotSnapshot: LichessBotSnapshot;
  selectedLichessLiveGameId: string | null;
  isReviewRunning: boolean;
  reviewProgress: { completed: number; total: number } | null;
  reviewSummary: Omit<GameReviewSummary, 'tree'> | null;
  handleBoardMove: (from: string, to: string, promotion?: PieceRole) => void;
  handleUpdateUserShapes: (arrows: BoardArrow[], highlights: string[]) => void;
  handleSelectNode: (nodeId: string) => void;
  handleSelectMultiPgnIndex: (index: number) => void;
  handleStepStart: () => void;
  handleStepBack: () => void;
  handleStepForward: () => void;
  handleStepEnd: () => void;
  handleToggleAutoPlay: () => void;
  handleToggleXRay: () => void;
  handleToggleBlindCalc: () => void;
  handleFlipBoard: () => void;
  handleToggleThreat: () => void;
  handleToggleAnalysis: () => void;
  handleToggleEngineEnabled: (engineId: string, isCloud: boolean) => void;
  handleUpdateEngineConfig: (updated: EngineConfig) => void;
  handlePlayUciMoveFromStudio: (uci: string) => void;
  handleSparFromCurrentPosition: () => void;
  handleRunHorizonExplore: () => void;
  handleChangePieceSet: (set: PieceSetId) => void;
  handleChangeBoardTheme: (theme: BoardThemeId) => void;
  handleChangeUiTheme: (theme: UiThemeId) => void;
  handleToggleEngineArrows: () => void;
  handleOpenThemeStudio: () => void;
  handleOpenEngineManager: () => void;
  handleInsertPvLine: (uciMoves: string[], engineName: string, evalStr: string) => void;
  handleVariationPickerSelect: (childNodeId: string) => void;
  handleVariationPickerHover: (index: number) => void;
  handleVariationPickerClose: () => void;
  handlePromoteVariation: (nodeId: string) => void;
  handlePromoteToMainline: (nodeId: string) => void;
  handleExploreHorizonFromNode: (nodeId: string) => void;
  handleSparFromNode: (nodeId: string) => void;
  handleDeleteSubtree: (nodeId: string) => void;
  handleToggleNag: (nodeId: string, nag: number) => void;
  handleUpdateComment: (nodeId: string, comment: string) => void;
  handleUpdateHeaders: (patch: Partial<GameHeaders>) => void;
  handleNewGame: () => void;
  handleOpenPgnFile: () => void;
  handleSavePgnFile: () => void;
  handleExportGamePdf: () => void;
  handleSaveCurrentToLibrary: (silent?: boolean, overrideTree?: GameTree) => void;
  handleDeleteLibraryGame: (id: string) => void;
  handleExportLibraryGamePgn: (game: SavedLibraryGame) => void;
  handleImportPgnOrFenText: (text: string) => boolean;
  handleCopyPgn: () => void;
  handleCopyFen: () => void;
  handleRunBatchReview: (movetimeMs: number) => void;
  handleCancelBatchReview: () => void;
  handlePlaySanMoveFromBook: (san: string) => void;
  handleLoadDatabaseGame: (pgn: string) => void;
  handleLoadDatabaseGameById: (gameId: string) => void;
  handleOpenDatabaseBrowser: (initialScope?: 'all' | 'position' | 'pawns') => void;
  handleOpenOpponentPrep: () => void;
  handleImportDatabasePgnFile: () => void;
  handleCancelDatabaseImport: () => void;
  handleRemoveDatabaseSource: (sourceId: string) => void;
  handleAddPolyglotBook: () => void;
  handleRemovePolyglotBook: (bookId: string) => void;
  handleLoadRepertoireChapter: (chapter: RepertoireChapter) => void;
  handleSaveCurrentTreeToRepertoire: (title: string, side: PieceColor, notes: string) => void;
  handleDeleteRepertoireChapter: (id: string) => void;
  handleExportRepertoireChapterPgn: (chapter: RepertoireChapter) => void;
  handleExportRepertoireChapterPdf: (chapter: RepertoireChapter) => void;
  handleUpdateChapterFromCurrentTree: (chapterId: string) => void;
  handleImportPgnToRepertoire: () => void;
  handleOpenRepertoireStudio: () => void;
  handleStartRepertoireDrill: (chapter: RepertoireChapter, mode?: 'line' | 'srs' | 'random') => void;
  handleScanRepertoireNovelties: (
    chapter: RepertoireChapter,
    opts?: { minGames?: number; minElo?: number; minYear?: number }
  ) => Promise<RepertoireNoveltyScanResponse | null>;
  handleAddDeviationToRepertoireChapter: (
    chapterId: string,
    nodeId: string,
    dbMoveSan: string,
    samplePlayers: string,
    latestDate: string
  ) => boolean;
  handleStopRepertoireDrill: () => void;
  handleStartPlaySession: (config: PlayConfig) => void;
  handleRematch: (swapColors: boolean) => void;
  handleExitPlayToSetup: () => void;
  handleResignPlaySession: () => void;
  handleOfferDraw: () => void;
  handleTakebackPlayMove: () => void;
  handleForceEngineMoveNow: () => void;
  handleRequestHint: () => void;
  handleCoachTakeback: () => void;
  handleCoachPlayAnyway: () => void;
  handleOpenRatingModal: () => void;
  handleSwitchToPostMortem: () => void;
  handleStartEngineMatch: (config: EngineMatchConfig) => void;
  handleTogglePauseMatchAfterGame: () => void;
  handleStopEngineMatch: () => void;
  handleExitEngineMatchToSetup: () => void;
  handleSelectMatchGame: (game: EngineMatchGameRecord) => void;
  handleExportMatchPgn: () => void;
  handleExportMatchPdf: () => void;
  handleSelectLichessLiveGame: (game: LichessLiveGameState) => void;
  handleOpenLichessCompletedInAnalysis: (game: LichessCompletedGameRecord) => void;
  handleExportLichessCompletedPgn: (game: LichessCompletedGameRecord) => void;
  handleLichessSaveToken: (token: string) => Promise<{ ok: boolean; error?: string }>;
  handleLichessClearToken: () => Promise<void>;
  handleLichessRefreshAccount: () => Promise<void>;
  handleLichessUpgradeAccount: () => Promise<{ ok: boolean; error?: string }>;
  handleLichessUpdateConfig: (patch: Partial<LichessBotConfig>) => Promise<void>;
  handleLichessConnect: () => Promise<{ ok: boolean; error?: string }>;
  handleLichessDisconnect: () => Promise<void>;
  handleLichessTogglePauseChallenges: (paused: boolean) => Promise<void>;
  handleLichessRespondChallenge: (challengeId: string, accept: boolean) => Promise<void>;
  handleLichessCreateChallenge: (payload: {
    username: string;
    rated: boolean;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<{ ok: boolean; error?: string }>;
  handleLichessChallengeAi: (payload: {
    level: number;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<{ ok: boolean; error?: string }>;
  handleLichessAbortOrResign: (gameId: string) => Promise<void>;
  handleLichessSendChat: (gameId: string, text: string) => Promise<void>;
  handleLichessClearLogs: () => Promise<void>;
}

const StudioContext = createContext<StudioContextValue | null>(null);
interface EmbeddedDockRenderers {
  renderHorizon: () => React.ReactNode;
  renderDatabase: () => React.ReactNode;
  renderOpponentPrep: () => React.ReactNode;
  renderRepertoire: () => React.ReactNode;
}
const EmbeddedDockContext = createContext<EmbeddedDockRenderers | null>(null);

function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('StudioContext missing');
  return ctx;
}

/* Stable Dockview Panel Wrappers */
const DockBoardPanel: React.FC = () => {
  const s = useStudio();
  const curNode = s.tree.nodes[s.tree.currentNodeId];
  const turn = getTurnFromFen(s.currentFen);
  const isMatchRunning = s.engineMatch?.status === 'running';
  const activeBotGame =
    s.lichessBotSnapshot.activeGames.find(
      (g) => g.gameId === (s.selectedLichessLiveGameId ?? s.lichessBotSnapshot.activeGames[0]?.gameId)
    ) ?? null;
  const isAtLatestPlayNode =
    !s.playSession?.active ||
    s.playSession.status !== 'playing' ||
    (curNode?.children.length ?? 0) === 0;
  const { isBotLiveOnBoard, isActivelyPlaying, canMove } = computeBoardInteractionState({
    isMatchRunning,
    activeBotGameId: activeBotGame?.gameId ?? null,
    siteHeader: s.tree.headers.Site,
    isReviewRunning: s.isReviewRunning,
    playSessionActive: Boolean(s.playSession?.active),
    playSessionStatus: s.playSession?.status,
    playSessionEngineThinking: s.playSession?.engineThinking,
    playSessionPendingCoachAlert: Boolean(s.playSession?.pendingCoachAlert),
    playSessionPlayerColor: s.playSession?.playerColor,
    isAtLatestPlayNode,
    turn,
  });

  let boardLockReason: string | null = null;
  if (!canMove) {
    if (isMatchRunning) {
      boardLockReason = s.lang === 'nl' ? 'Engine Match actief' : 'Engine Match running';
    } else if (isBotLiveOnBoard) {
      boardLockReason = s.lang === 'nl' ? 'Lichess Bot live' : 'Lichess Bot live';
    } else if (s.isReviewRunning) {
      boardLockReason = s.lang === 'nl' ? 'Partij-analyse bezig...' : 'Game review running...';
    } else if (s.playSession?.active && s.playSession.status === 'playing') {
      if (!isAtLatestPlayNode) {
        boardLockReason =
          s.lang === 'nl' ? 'Historie — klik ›| om te spelen' : 'History — click ›| to play';
      } else if (s.playSession.engineThinking) {
        boardLockReason = s.lang === 'nl' ? 'Engine denkt...' : 'Engine thinking...';
      } else if (s.playSession.pendingCoachAlert) {
        boardLockReason = s.lang === 'nl' ? 'Coach-melding open' : 'Coach alert open';
      } else {
        boardLockReason =
          s.lang === 'nl' ? 'Wachten op tegenstander...' : 'Waiting for opponent...';
      }
    }
  }

  return (
    <ChessBoardPanel
      lang={s.lang}
      fen={s.currentFen}
      flipped={s.flipped}
      pieceSet={s.pieceSet}
      boardTheme={s.boardTheme}
      boardTexture={s.boardTexture}
      boardTextureIntensity={s.boardTextureIntensity}
      boardFrameStyle={s.boardFrameStyle}
      coordsPlacement={s.coordsPlacement}
      pieceScale={s.pieceScale}
      pieceShadow={s.pieceShadow}
      legalMoveStyle={s.legalMoveStyle}
      selectedColor={s.selectedColor}
      checkColor={s.checkColor}
      uiTheme={s.uiTheme}
      showEngineArrows={s.showEngineArrows}
      showXRay={s.showXRay && !isActivelyPlaying}
      blindCalcMode={s.blindCalcMode && !isActivelyPlaying}
      telemetry={s.telemetry}
      showEvalBar={!isActivelyPlaying}
      lastMove={{ from: curNode?.from, to: curNode?.to }}
      engineArrows={isActivelyPlaying ? [] : s.engineArrows}
      threatArrow={isActivelyPlaying ? null : s.threatArrow}
      hintArrow={s.hintArrow}
      isThreatMode={s.isThreatMode}
      isAnalyzing={s.isAnalyzing && !isActivelyPlaying}
      isAutoPlaying={s.isAutoPlaying}
      evalCp={s.primaryEvalCp}
      evalMate={s.primaryEvalMate}
      wdl={s.primaryWdl}
      whiteName={s.tree.headers.White || t(s.lang, 'white')}
      blackName={s.tree.headers.Black || t(s.lang, 'black')}
      whiteElo={s.tree.headers.WhiteElo}
      blackElo={s.tree.headers.BlackElo}
      opening={s.opening}
      userArrows={curNode?.userArrows ?? []}
      userHighlights={curNode?.userHighlights ?? []}
      userHighlightColors={curNode?.userHighlightColors}
      playSession={s.playSession}
      liveClocks={isActivelyPlaying ? null : s.liveClocks}
      refutationArrows={isActivelyPlaying ? [] : s.refutationArrows}
      onClearRefutationArrows={s.onClearRefutationArrows}
      canInteractMove={canMove}
      boardLockReason={boardLockReason}
      onPlayMove={s.handleBoardMove}
      onUpdateUserShapes={s.handleUpdateUserShapes}
      onStepStart={s.handleStepStart}
      onStepBack={s.handleStepBack}
      onStepForward={s.handleStepForward}
      onStepEnd={s.handleStepEnd}
      onToggleAutoPlay={s.handleToggleAutoPlay}
      onToggleXRay={s.handleToggleXRay}
      onToggleBlindCalc={s.handleToggleBlindCalc}
      onFlipBoard={s.handleFlipBoard}
      onToggleThreat={s.handleToggleThreat}
      onToggleAnalysis={s.handleToggleAnalysis}
      onChangePieceSet={s.handleChangePieceSet}
      onChangeBoardTheme={s.handleChangeBoardTheme}
      onChangeUiTheme={s.handleChangeUiTheme}
      onToggleEngineArrows={s.handleToggleEngineArrows}
      onSparFromCurrentPosition={s.handleSparFromCurrentPosition}
      onOpenThemeStudio={s.handleOpenThemeStudio}
    />
  );
};

const DockEnginesPanel: React.FC = () => {
  const s = useStudio();
  const isActivelyPlaying = Boolean(
    (s.playSession?.active && s.playSession.status === 'playing') ||
      s.engineMatch?.status === 'running'
  );
  return (
    <MultiEnginePanel
      lang={s.lang}
      fen={s.currentFen}
      analysisFen={s.analysisFen}
      isThreatMode={s.isThreatMode}
      isAnalyzing={s.isAnalyzing && !isActivelyPlaying}
      blindCalcMode={s.blindCalcMode && !isActivelyPlaying}
      showXRay={s.showXRay && !isActivelyPlaying}
      telemetry={s.telemetry}
      horizonRunning={s.horizonRunning}
      horizonStatus={s.horizonStatus}
      horizonBranches={s.horizonBranches}
      horizonAutoInserted={s.horizonAutoInserted}
      flipped={s.flipped}
      pieceSet={s.pieceSet}
      boardTheme={s.boardTheme}
      engineConfigs={s.engineConfigs}
      engineStates={s.engineStates}
      cloudEngineConfigs={s.cloudEngineConfigs}
      cloudEngineStates={s.cloudEngineStates}
      onToggleAnalysis={s.handleToggleAnalysis}
      onToggleBlindCalc={s.handleToggleBlindCalc}
      onToggleEngineEnabled={s.handleToggleEngineEnabled}
      onRunHorizonExplore={s.handleRunHorizonExplore}
      onOpenEngineManager={s.handleOpenEngineManager}
      onInsertPvLine={s.handleInsertPvLine}
    />
  );
};

const DockTreePanel: React.FC = () => {
  const s = useStudio();
  return (
    <MoveTreePanel
      lang={s.lang}
      tree={s.tree}
      multiPgnList={s.multiPgnList}
      activeMultiPgnIndex={s.activeMultiPgnIndex}
      variationPicker={s.variationPicker}
      onVariationPickerSelect={s.handleVariationPickerSelect}
      onVariationPickerHover={s.handleVariationPickerHover}
      onVariationPickerClose={s.handleVariationPickerClose}
      onSelectMultiPgnIndex={s.handleSelectMultiPgnIndex}
      onSelectNode={s.handleSelectNode}
      onPromoteVariation={s.handlePromoteVariation}
      onPromoteToMainline={s.handlePromoteToMainline}
      onExploreHorizonFromNode={s.handleExploreHorizonFromNode}
      onSparFromNode={s.handleSparFromNode}
      onDeleteSubtree={s.handleDeleteSubtree}
      onToggleNag={s.handleToggleNag}
      onUpdateComment={s.handleUpdateComment}
      onUpdateHeaders={s.handleUpdateHeaders}
      onNewGame={s.handleNewGame}
      onOpenPgnFile={s.handleOpenPgnFile}
      onSavePgnFile={s.handleSavePgnFile}
      onExportPdf={s.handleExportGamePdf}
      onSaveToLibrary={() => s.handleSaveCurrentToLibrary(false)}
      onImportPgnOrFenText={s.handleImportPgnOrFenText}
      onCopyPgn={s.handleCopyPgn}
      onCopyFen={s.handleCopyFen}
    />
  );
};

const DockGraphPanel: React.FC = () => {
  const s = useStudio();
  return (
    <EvalGraphPanel
      lang={s.lang}
      tree={s.tree}
      isReviewRunning={s.isReviewRunning}
      reviewProgress={s.reviewProgress}
      reviewSummary={s.reviewSummary}
      hasActiveEngine={s.engineConfigs.length > 0}
      onSelectNode={s.handleSelectNode}
      onRunBatchReview={s.handleRunBatchReview}
      onCancelBatchReview={s.handleCancelBatchReview}
    />
  );
};

const DockPreparationPanel: React.FC = () => {
  const s = useStudio();
  return (
    <PreparationPanel
      lang={s.lang}
      fen={s.currentFen}
      databaseGames={s.databaseGames}
      dbSources={s.dbSources}
      dbTotalGames={s.dbTotalGames}
      dbImportProgress={s.dbImportProgress}
      lastImportedDb={s.lastImportedDb}
      polyglotBooks={s.polyglotBooks}
      savedGames={s.savedGames}
      repertoire={s.repertoire}
      srsStore={s.srsStore}
      engines={s.engineConfigs}
      activeDrill={s.activeDrill}
      onPlaySanMoveFromBook={s.handlePlaySanMoveFromBook}
      onLoadDatabaseGame={s.handleLoadDatabaseGame}
      onLoadDatabaseGameById={s.handleLoadDatabaseGameById}
      onOpenDatabaseBrowser={s.handleOpenDatabaseBrowser}
      onOpenOpponentPrep={s.handleOpenOpponentPrep}
      onImportDatabasePgnFile={s.handleImportDatabasePgnFile}
      onCancelDatabaseImport={s.handleCancelDatabaseImport}
      onRemoveDatabaseSource={s.handleRemoveDatabaseSource}
      onAddPolyglotBook={s.handleAddPolyglotBook}
      onRemovePolyglotBook={s.handleRemovePolyglotBook}
      onSaveCurrentToLibrary={() => s.handleSaveCurrentToLibrary(false)}
      onDeleteLibraryGame={s.handleDeleteLibraryGame}
      onExportLibraryGamePgn={s.handleExportLibraryGamePgn}
      onLoadRepertoireChapter={s.handleLoadRepertoireChapter}
      onSaveCurrentTreeToRepertoire={s.handleSaveCurrentTreeToRepertoire}
      onDeleteRepertoireChapter={s.handleDeleteRepertoireChapter}
      onExportRepertoireChapterPgn={s.handleExportRepertoireChapterPgn}
      onExportRepertoireChapterPdf={s.handleExportRepertoireChapterPdf}
      onUpdateChapterFromCurrentTree={s.handleUpdateChapterFromCurrentTree}
      onImportPgnToRepertoire={s.handleImportPgnToRepertoire}
      onOpenRepertoireStudio={s.handleOpenRepertoireStudio}
      onStartRepertoireDrill={s.handleStartRepertoireDrill}
      onScanRepertoireNovelties={s.handleScanRepertoireNovelties}
      onStopRepertoireDrill={s.handleStopRepertoireDrill}
    />
  );
};

const DockPlayPanel: React.FC = () => {
  const s = useStudio();
  return (
    <PlaySparPanel
      mode="sparring"
      lang={s.lang}
      currentFen={s.currentFen}
      engines={s.engineConfigs}
      cloudEngines={s.cloudEngineConfigs}
      playSession={s.playSession}
      hintLoading={s.hintLoading}
      ratingLedger={s.ratingLedger}
      engineMatch={s.engineMatch}
      hasOpeningBooks={s.polyglotBooks.length > 0}
      onOpenRatingModal={s.handleOpenRatingModal}
      onStartPlaySession={s.handleStartPlaySession}
      onRematch={s.handleRematch}
      onExitToSetup={s.handleExitPlayToSetup}
      onResignPlaySession={s.handleResignPlaySession}
      onOfferDraw={s.handleOfferDraw}
      onTakebackPlayMove={s.handleTakebackPlayMove}
      onForceEngineMoveNow={s.handleForceEngineMoveNow}
      onRequestHint={s.handleRequestHint}
      onCoachTakeback={s.handleCoachTakeback}
      onCoachPlayAnyway={s.handleCoachPlayAnyway}
      onSaveGamePgn={s.handleSavePgnFile}
      onSaveGameToLibrary={() => s.handleSaveCurrentToLibrary(false)}
      onSwitchToPostMortem={s.handleSwitchToPostMortem}
      onStartEngineMatch={s.handleStartEngineMatch}
      onTogglePauseMatchAfterGame={s.handleTogglePauseMatchAfterGame}
      onStopEngineMatch={s.handleStopEngineMatch}
      onExitEngineMatchToSetup={s.handleExitEngineMatchToSetup}
      onSelectMatchGame={s.handleSelectMatchGame}
      onExportMatchPgn={s.handleExportMatchPgn}
      onExportMatchPdf={s.handleExportMatchPdf}
    />
  );
};

const DockEngineMatchPanel: React.FC = () => {
  const s = useStudio();
  return (
    <EngineMatchPanel
      lang={s.lang}
      currentFen={s.currentFen}
      engines={s.engineConfigs}
      cloudEngines={s.cloudEngineConfigs}
      playSession={s.playSession}
      hintLoading={s.hintLoading}
      ratingLedger={s.ratingLedger}
      engineMatch={s.engineMatch}
      hasOpeningBooks={s.polyglotBooks.length > 0}
      onOpenRatingModal={s.handleOpenRatingModal}
      onStartPlaySession={s.handleStartPlaySession}
      onRematch={s.handleRematch}
      onExitToSetup={s.handleExitPlayToSetup}
      onResignPlaySession={s.handleResignPlaySession}
      onOfferDraw={s.handleOfferDraw}
      onTakebackPlayMove={s.handleTakebackPlayMove}
      onForceEngineMoveNow={s.handleForceEngineMoveNow}
      onRequestHint={s.handleRequestHint}
      onCoachTakeback={s.handleCoachTakeback}
      onCoachPlayAnyway={s.handleCoachPlayAnyway}
      onSaveGamePgn={s.handleSavePgnFile}
      onSaveGameToLibrary={() => s.handleSaveCurrentToLibrary(false)}
      onSwitchToPostMortem={s.handleSwitchToPostMortem}
      onStartEngineMatch={s.handleStartEngineMatch}
      onTogglePauseMatchAfterGame={s.handleTogglePauseMatchAfterGame}
      onStopEngineMatch={s.handleStopEngineMatch}
      onExitEngineMatchToSetup={s.handleExitEngineMatchToSetup}
      onSelectMatchGame={s.handleSelectMatchGame}
      onExportMatchPgn={s.handleExportMatchPgn}
      onExportMatchPdf={s.handleExportMatchPdf}
    />
  );
};

const DockHorizonPanel: React.FC = () => {
  const emb = useContext(EmbeddedDockContext);
  return <>{emb?.renderHorizon()}</>;
};
const DockDatabasePanel: React.FC = () => {
  const emb = useContext(EmbeddedDockContext);
  return <>{emb?.renderDatabase()}</>;
};
const DockOpponentPrepPanel: React.FC = () => {
  const emb = useContext(EmbeddedDockContext);
  return <>{emb?.renderOpponentPrep()}</>;
};
const DockRepertoirePanel: React.FC = () => {
  const emb = useContext(EmbeddedDockContext);
  return <>{emb?.renderRepertoire()}</>;
};

const DockStudioPanel: React.FC = () => {
  const s = useStudio();
  return (
    <ShamataStudioPanel
      lang={s.lang}
      fen={s.currentFen}
      engineConfigs={s.engineConfigs}
      engineStates={s.engineStates}
      isAnalyzing={s.isAnalyzing}
      onToggleAnalysis={s.handleToggleAnalysis}
      onUpdateEngineConfig={s.handleUpdateEngineConfig}
      onPlayUciMove={s.handlePlayUciMoveFromStudio}
    />
  );
};

const DockStoryPanel: React.FC = () => {
  const s = useStudio();
  return (
    <ShamataStoryPanel
      lang={s.lang}
      fen={s.currentFen}
      engineConfigs={s.engineConfigs}
      engineStates={s.engineStates}
      onPlayUciMove={s.handlePlayUciMoveFromStudio}
    />
  );
};

function makeLichessDockComponent(section: LichessBotSectionId): React.FC {
  const Comp: React.FC = () => {
    const s = useStudio();
    return (
      <LichessBotPanel
        lang={s.lang}
        section={section}
        snapshot={s.lichessBotSnapshot}
        engines={s.engineConfigs}
        hasOpeningBooks={s.polyglotBooks.length > 0}
        selectedLiveGameId={s.selectedLichessLiveGameId}
        onSelectLiveGame={s.handleSelectLichessLiveGame}
        onOpenCompletedInAnalysis={s.handleOpenLichessCompletedInAnalysis}
        onExportCompletedPgn={s.handleExportLichessCompletedPgn}
        onSaveToken={s.handleLichessSaveToken}
        onClearToken={s.handleLichessClearToken}
        onRefreshAccount={s.handleLichessRefreshAccount}
        onUpgradeAccount={s.handleLichessUpgradeAccount}
        onUpdateConfig={s.handleLichessUpdateConfig}
        onConnect={s.handleLichessConnect}
        onDisconnect={s.handleLichessDisconnect}
        onTogglePauseChallenges={s.handleLichessTogglePauseChallenges}
        onRespondChallenge={s.handleLichessRespondChallenge}
        onCreateChallenge={s.handleLichessCreateChallenge}
        onChallengeAi={s.handleLichessChallengeAi}
        onAbortOrResignGame={s.handleLichessAbortOrResign}
        onSendGameChat={s.handleLichessSendChat}
        onClearLogs={s.handleLichessClearLogs}
      />
    );
  };
  return Comp;
}

const DockLichessBotAll = makeLichessDockComponent('all');
const DockLichessBotCockpit = makeLichessDockComponent('cockpit');
const DockLichessBotAccount = makeLichessDockComponent('account');
const DockLichessBotSettings = makeLichessDockComponent('settings');
const DockLichessBotLogs = makeLichessDockComponent('logs');

const CoreDockTab: React.FC<IDockviewPanelHeaderProps> = (props) => (
  <DockviewDefaultTab {...props} hideClose />
);

const DOCK_TAB_COMPONENTS = {
  coreTab: CoreDockTab,
};

const DOCK_COMPONENTS = {
  board: DockBoardPanel,
  engines: DockEnginesPanel,
  studio: DockStudioPanel,
  story: DockStoryPanel,
  tree: DockTreePanel,
  graph: DockGraphPanel,
  preparation: DockPreparationPanel,
  play: DockPlayPanel,
  engineMatch: DockEngineMatchPanel,
  horizon: DockHorizonPanel,
  database: DockDatabasePanel,
  opponentPrep: DockOpponentPrepPanel,
  repertoire: DockRepertoirePanel,
  lichessBot: DockLichessBotAll,
  lichessBotCockpit: DockLichessBotCockpit,
  lichessBotAccount: DockLichessBotAccount,
  lichessBotSettings: DockLichessBotSettings,
  lichessBotLogs: DockLichessBotLogs,
};

function getPanelTitle(lang: LanguageId, id: PanelId): string {
  switch (id) {
    case 'board':
      return t(lang, 'panelBoard');
    case 'engines':
      return 'Engines';
    case 'studio':
      return lang === 'nl' ? 'Studio' : 'Shamata Studio';
    case 'story':
      return lang === 'nl' ? 'Verhaal' : 'Story';
    case 'tree':
      return t(lang, 'panelTree');
    case 'graph':
      return t(lang, 'panelGraph');
    case 'preparation':
      return 'DB & Repertoire';
    case 'play':
      return t(lang, 'panelPlay');
    case 'engineMatch':
      return 'Engine Match';
    case 'horizon':
      return 'Horizon';
    case 'database':
      return 'Database Browser';
    case 'opponentPrep':
      return lang === 'nl' ? 'Scout' : 'Opponent Scout';
    case 'repertoire':
      return 'Repertoire';
    case 'lichessBot':
      return 'Bot Cockpit';
  }
}

export const App: React.FC = () => {
  const dockApiRef = useRef<DockviewApi | null>(null);
  const activePlaySessionIdRef = useRef<string | null>(null);
  const inFlightPlayKeyRef = useRef<string | null>(null);
  const cloudPlayAbortRef = useRef<AbortController | null>(null);
  const forceCloudFallbackRef = useRef<boolean>(false);
  const pendingThinkCommitRef = useRef<{
    timerId: ReturnType<typeof setTimeout>;
    flush: () => void;
  } | null>(null);
  const isFirstMoveOfSessionRef = useRef<boolean>(false);
  const autoSavedSessionIdsRef = useRef<Set<string>>(new Set());

  const cancelAllPlayRequests = useCallback(() => {
    if (pendingThinkCommitRef.current) {
      clearTimeout(pendingThinkCommitRef.current.timerId);
      pendingThinkCommitRef.current = null;
    }
    forceCloudFallbackRef.current = false;
    cloudPlayAbortRef.current?.abort();
    cloudPlayAbortRef.current = null;
    window.shamata?.cancelPlayMove();
    inFlightPlayKeyRef.current = null;
  }, []);

  const [lang, setLang] = useState<LanguageId>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.LANG);
    return saved === 'nl' || saved === 'en' ? saved : 'en';
  });
  const langRef = useRef<LanguageId>(lang);
  useEffect(() => {
    langRef.current = lang;
    window.shamata?.lichessBotSetLanguage?.(lang)?.catch?.(() => {});
  }, [lang]);

  const [activePreset, setActivePreset] = useState<WorkspacePresetId>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LAST_SESSION);
      if (raw) {
        const parsed = JSON.parse(raw) as { activePreset?: WorkspacePresetId };
        if (parsed?.activePreset) return parsed.activePreset;
      }
    } catch {
      // ignore
    }
    return 'studio';
  });
  const [hasCustomSavedLayout, setHasCustomSavedLayout] = useState<boolean>(() =>
    Boolean(localStorage.getItem(STORAGE_KEYS.CUSTOM_LAYOUT))
  );
  const [showBoardSetupModal, setShowBoardSetupModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showEngineManagerModal, setShowEngineManagerModal] = useState(false);
  const [showHelpManualModal, setShowHelpManualModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [appVersion, setAppVersion] = useState('1.2.0');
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

  const [pieceSet, setPieceSet] = useState<PieceSetId>(
    () => (localStorage.getItem(STORAGE_KEYS.PIECE_SET) as PieceSetId) || 'atelier'
  );
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>(
    () => (localStorage.getItem(STORAGE_KEYS.BOARD_THEME) as BoardThemeId) || 'walnut'
  );
  const [customTheme, setCustomTheme] = useState<CustomThemeConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CUSTOM_THEME);
      return saved ? sanitizeCustomTheme(JSON.parse(saved) as Partial<CustomThemeConfig>) : DEFAULT_CUSTOM_THEME;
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

  // Resume last active study/game automatically on restart; only preload Kasparov-Topalov on first launch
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
  const treeHistoryRef = useRef(createTreeHistory(60));
  const prevTreeRef = useRef<GameTree>(tree);
  const skipNextHistoryRef = useRef(false);
  useEffect(() => {
    if (skipNextHistoryRef.current) {
      skipNextHistoryRef.current = false;
      prevTreeRef.current = tree;
      return;
    }
    treeHistoryRef.current = recordTreeChange(
      treeHistoryRef.current,
      prevTreeRef.current,
      tree
    );
    prevTreeRef.current = tree;
  }, [tree]);
  const [polyglotBooks, setPolyglotBooks] = useState<PolyglotBookInfo[]>([]);

  // MoveTree Variation Picker & Opponent Prep handoff
  const [variationPicker, setVariationPicker] = useState<VariationPickerState | null>(null);
  const [opponentPrepInitialPlayer, setOpponentPrepInitialPlayer] = useState<string | undefined>(
    undefined
  );

  // Player Rating Ledger, Engine Match & Mode Transition Confirmation
  const [ratingLedger, setRatingLedger] = useState<PlayerRatingLedger>(() => {
    const fallbackElo = Number(userProfile.elo) || 1500;
    return parseRatingLedger(localStorage.getItem(STORAGE_KEYS.RATING_LEDGER), fallbackElo);
  });
  const ratingLedgerRef = useRef<PlayerRatingLedger>(ratingLedger);
  useEffect(() => {
    ratingLedgerRef.current = ratingLedger;
  }, [ratingLedger]);
  const ratedRecordedSessionIdsRef = useRef<Set<string>>(new Set());
  const [showPlayerRatingModal, setShowPlayerRatingModal] = useState(false);

  const [engineMatch, setEngineMatch] = useState<EngineMatchState | null>(null);
  const engineMatchRef = useRef<EngineMatchState | null>(null);
  useEffect(() => {
    engineMatchRef.current = engineMatch;
  }, [engineMatch]);
  const engineMatchRunIdRef = useRef(0);

  const [lichessBotSnapshot, setLichessBotSnapshot] = useState<LichessBotSnapshot>(() => ({
    hasSavedToken: false,
    encryptionAvailable: true,
    connectionStatus: 'disconnected',
    pauseNewChallenges: false,
    lastError: null,
    account: null,
    config: createDefaultLichessBotConfig(),
    activeGames: [],
    pendingChallenges: [],
    recentGames: [],
    logs: [],
  }));
  const [selectedLichessLiveGameId, setSelectedLichessLiveGameId] = useState<string | null>(null);
  const lastSyncedLichessMovesKeyRef = useRef<string>('');
  const lichessSoundTrackerRef = useRef<LichessSoundTrackerState | null>(null);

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

  // Play & Sparring state
  const [playSession, setPlaySession] = useState<PlaySession | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LAST_SESSION);
      if (saved) {
        const parsed = JSON.parse(saved) as { playSession?: PlaySession | null };
        if (parsed.playSession && parsed.playSession.active && parsed.playSession.status === 'playing') {
          return {
            ...parsed.playSession,
            engineThinking: false,
            pendingCoachAlert: null,
          };
        }
      }
    } catch {
      // ignore corrupted session storage
    }
    return null;
  });
  const [hintArrow, setHintArrow] = useState<BoardArrow | null>(null);
  const [hintLoading, setHintLoading] = useState(false);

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

  const isActivelyPlayingGame = Boolean(
    (playSession?.active && playSession.status === 'playing') ||
      engineMatch?.status === 'running' ||
      (activePreset === 'lichess-bot' && lichessBotSnapshot.activeGames.length > 0)
  );

  const transitionStudioModeRef = useRef<TransitionStudioModeFn>(() => {});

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

  const engineOrchestrator = useEngineOrchestrator({
    lang,
    langRef,
    tree,
    setTree,
    currentFen,
    opening,
    userProfile,
    isActivelyPlayingGame,
    activeDrillActive: Boolean(activeDrill),
    activePreset,
    lichessBotActiveGames: lichessBotSnapshot.activeGames,
    selectedLichessLiveGameId,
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

  const handleOpenLargeFileInDatabaseBrowser = useCallback(() => {
    setDbBrowserScope('all');
    setShowDatabaseBrowser(true);
  }, []);

  const resetAllAnalysisOverlays = useCallback(() => {
    resetAnalysisOverlays();
    setRefutationOverlay(null);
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

  const handleOpenPanel = useCallback((panelId: PanelId) => {
    const api = dockApiRef.current;
    if (!api) return;
    const existing = api.getPanel(panelId);
    if (existing) {
      existing.api.setActive();
      return;
    }
    const treePanel = api.getPanel('tree');
    const centerCandidates = [
      api.getPanel('preparation'),
      api.getPanel('studio'),
      api.getPanel('engines'),
      api.getPanel('play'),
      api.getPanel('lichessBot'),
    ];
    const anchor =
      centerCandidates.find((p) => p && (!treePanel || p.group !== treePanel.group)) ??
      api.getPanel('preparation') ??
      api.getPanel('studio') ??
      api.getPanel('engines') ??
      api.getPanel('play') ??
      api.getPanel('lichessBot') ??
      treePanel ??
      api.panels[0];
    const isOnDemandClosable =
      panelId === 'horizon' ||
      panelId === 'database' ||
      panelId === 'opponentPrep' ||
      panelId === 'repertoire' ||
      panelId === 'engineMatch';
    api.addPanel({
      id: panelId,
      component: panelId,
      title: getPanelTitle(langRef.current, panelId),
      ...(isOnDemandClosable ? {} : { tabComponent: 'coreTab' }),
      position: anchor ? { referencePanel: anchor, direction: 'within' } : undefined,
    });
  }, []);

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
      if (dockApiRef.current) {
        handleOpenPanel('horizon');
      } else {
        setShowHorizonModal(true);
      }
    },
    [
      handleOpenPanel,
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

  // Reset transient per-position overlays when FEN / currentNodeId changes
  useEffect(() => {
    setHintArrow(null);
  }, [currentFen]);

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

  // Subscribe to DB, Polyglot Books, Lichess Bot, and Updater IPC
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
    window.shamata.lichessBotGetSnapshot?.().then((snap) => {
      if (snap) setLichessBotSnapshot(snap);
    }).catch(() => {});
    const unsubLichess = window.shamata.onLichessBotUpdate
      ? window.shamata.onLichessBotUpdate((snap) => {
          setLichessBotSnapshot(snap);
        })
      : () => {};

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
      unsubLichess();
    };
  }, []);

  // Auto-follow selected live Lichess Bot game on the main board when inside Lichess Bot Studio
  useEffect(() => {
    const soundAction = computeLichessBotSoundAction({
      activePreset,
      activeGames: lichessBotSnapshot.activeGames,
      recentGames: lichessBotSnapshot.recentGames,
      selectedLiveGameId: selectedLichessLiveGameId,
      prev: lichessSoundTrackerRef.current,
    });
    lichessSoundTrackerRef.current = soundAction.nextState;
    if (soundAction.sound) {
      playChessSound(soundAction.sound, soundEnabled);
    }

    if (activePreset !== 'lichess-bot' || lichessBotSnapshot.activeGames.length === 0) {
      return;
    }
    const targetGame =
      lichessBotSnapshot.activeGames.find((g) => g.gameId === selectedLichessLiveGameId) ??
      lichessBotSnapshot.activeGames[0];
    if (!targetGame) return;
    if (selectedLichessLiveGameId !== targetGame.gameId) {
      setSelectedLichessLiveGameId(targetGame.gameId);
    }
    const syncKey = `${targetGame.gameId}:${targetGame.uciMoves.join(' ')}`;
    if (lastSyncedLichessMovesKeyRef.current === syncKey) {
      if (targetGame.lastEvalWhiteCp !== null) {
        const botEvalCp = targetGame.lastEvalWhiteCp;
        setTree((prev) => {
          const node = prev.nodes[prev.currentNodeId];
          if (!node || node.fen !== targetGame.currentFen || node.evalCp === botEvalCp) {
            return prev;
          }
          return updateNodeEvaluation(prev, node.id, botEvalCp, null);
        });
      }
      return;
    }
    lastSyncedLichessMovesKeyRef.current = syncKey;

    const myName =
      lichessBotSnapshot.account?.username ||
      lichessBotSnapshot.config.engineName ||
      'ShamataBot';
    const startFen =
      !targetGame.initialFen || targetGame.initialFen === 'startpos'
        ? INITIAL_FEN
        : targetGame.initialFen;
    let liveTree = createEmptyGameTree(startFen, {
      Event: `Lichess ${targetGame.rated ? 'Rated' : 'Casual'} ${targetGame.speed}`,
      Site: `https://lichess.org/${targetGame.gameId}`,
      Date: formatTodayPgnDate(),
      White: targetGame.botColor === 'w' ? myName : targetGame.opponentName,
      Black: targetGame.botColor === 'b' ? myName : targetGame.opponentName,
      ...(targetGame.opponentRating
        ? targetGame.botColor === 'w'
          ? { BlackElo: String(targetGame.opponentRating) }
          : { WhiteElo: String(targetGame.opponentRating) }
        : {}),
    });
    if (targetGame.uciMoves.length > 0) {
      liveTree = appendUciLineToTree(liveTree, liveTree.rootId, targetGame.uciMoves);
      liveTree = stepToEnd(liveTree);
    }
    if (targetGame.lastEvalWhiteCp !== null) {
      liveTree = updateNodeEvaluation(
        liveTree,
        liveTree.currentNodeId,
        targetGame.lastEvalWhiteCp,
        null
      );
    }
    setFlipped(targetGame.botColor === 'b');
    setTree(liveTree);
  }, [
    activePreset,
    lichessBotSnapshot.activeGames,
    lichessBotSnapshot.recentGames,
    lichessBotSnapshot.account?.username,
    lichessBotSnapshot.config.engineName,
    selectedLichessLiveGameId,
    soundEnabled,
  ]);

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
          ...(includeMultiPgn
            ? { multiPgnList: cappedMultiPgn, activeMultiPgnIndex }
            : {}),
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

  // Live-update Dockview panel titles when language changes
  useEffect(() => {
    const api = dockApiRef.current;
    if (!api) return;
    const allIds: PanelId[] = [
      'board',
      'engines',
      'studio',
      'story',
      'tree',
      'graph',
      'preparation',
      'play',
      'engineMatch',
      'horizon',
      'database',
      'opponentPrep',
      'repertoire',
      'lichessBot',
    ];
    for (const id of allIds) {
      const panel = api.getPanel(id);
      if (panel) {
        panel.api.setTitle(getPanelTitle(lang, id));
      }
    }
    const botAccountPanel = api.getPanel('lichessBotAccount');
    if (botAccountPanel) {
      botAccountPanel.api.setTitle('Account');
    }
    const botSettingsPanel = api.getPanel('lichessBotSettings');
    if (botSettingsPanel) {
      botSettingsPanel.api.setTitle(lang === 'nl' ? 'Bot-Instellingen' : 'Bot Settings');
    }
    const botLogsPanel = api.getPanel('lichessBotLogs');
    if (botLogsPanel) {
      botLogsPanel.api.setTitle(lang === 'nl' ? 'Logboek' : 'Logs');
    }
  }, [lang]);

  /* Dockview Preset Builder */
  const applyWorkspacePreset = useCallback((preset: WorkspacePresetId) => {
    const api = dockApiRef.current;
    if (!api) return;
    const curLang = langRef.current;
    setActivePreset(preset);
    api.clear();

    const vw = Math.max(1080, window.innerWidth - 12);
    const vh = Math.max(660, window.innerHeight - 48);
    const dockInnerW = Math.max(1062, window.innerWidth - 18);
    const graphHeight = Math.max(138, Math.min(176, Math.round(vh * 0.21)));

    if (preset === 'analysis') {
      const boardP = api.addPanel({
        id: 'board',
        component: 'board',
        title: getPanelTitle(curLang, 'board'),
        tabComponent: 'coreTab',
      });
      const enginesP = api.addPanel({
        id: 'engines',
        component: 'engines',
        title: getPanelTitle(curLang, 'engines'),
        tabComponent: 'coreTab',
        position: { referencePanel: boardP, direction: 'right' },
      });
      api.addPanel({
        id: 'studio',
        component: 'studio',
        title: getPanelTitle(curLang, 'studio'),
        tabComponent: 'coreTab',
        position: { referencePanel: enginesP, direction: 'within' },
      });
      enginesP.api.setActive();
      const treeP = api.addPanel({
        id: 'tree',
        component: 'tree',
        title: getPanelTitle(curLang, 'tree'),
        tabComponent: 'coreTab',
        position: { referencePanel: enginesP, direction: 'right' },
      });
      api.addPanel({
        id: 'preparation',
        component: 'preparation',
        title: getPanelTitle(curLang, 'preparation'),
        tabComponent: 'coreTab',
        position: { referencePanel: treeP, direction: 'within' },
      });
      treeP.api.setActive();
      const graphP = api.addPanel({
        id: 'graph',
        component: 'graph',
        title: getPanelTitle(curLang, 'graph'),
        tabComponent: 'coreTab',
        position: { referencePanel: enginesP, direction: 'below' },
      });
      const treeW = Math.max(312, Math.round(vw * 0.27));
      const boardW = Math.min(Math.round(vw * 0.4), dockInnerW - treeW - 240);
      boardP.group.api.setSize({ width: boardW });
      treeP.group.api.setSize({ width: treeW });
      graphP.group.api.setSize({ height: graphHeight });
    } else if (preset === 'studio') {
      setEngineConfigs((prev) =>
        prev.map((c) => {
          if (!isShamataEngineConfig(c)) return c;
          const patched =
            c.customOptions?.HumanMode && c.customOptions?.BroadcastJson
              ? {
                  ...c,
                  customOptions: {
                    ...c.customOptions,
                    Style: c.customOptions?.Style ?? 'Practical',
                  },
                }
              : applyShamataProfile(c, 'studio');
          return { ...patched, enabled: true };
        })
      );
      const boardP = api.addPanel({
        id: 'board',
        component: 'board',
        title: getPanelTitle(curLang, 'board'),
        tabComponent: 'coreTab',
      });
      const studioP = api.addPanel({
        id: 'studio',
        component: 'studio',
        title: getPanelTitle(curLang, 'studio'),
        tabComponent: 'coreTab',
        position: { referencePanel: boardP, direction: 'right' },
      });
      api.addPanel({
        id: 'story',
        component: 'story',
        title: getPanelTitle(curLang, 'story'),
        tabComponent: 'coreTab',
        position: { referencePanel: studioP, direction: 'within' },
      });
      api.addPanel({
        id: 'engines',
        component: 'engines',
        title: getPanelTitle(curLang, 'engines'),
        tabComponent: 'coreTab',
        position: { referencePanel: studioP, direction: 'within' },
      });
      studioP.api.setActive();
      const treeP = api.addPanel({
        id: 'tree',
        component: 'tree',
        title: getPanelTitle(curLang, 'tree'),
        tabComponent: 'coreTab',
        position: { referencePanel: studioP, direction: 'right' },
      });
      api.addPanel({
        id: 'preparation',
        component: 'preparation',
        title: getPanelTitle(curLang, 'preparation'),
        tabComponent: 'coreTab',
        position: { referencePanel: treeP, direction: 'within' },
      });
      treeP.api.setActive();
      const graphP = api.addPanel({
        id: 'graph',
        component: 'graph',
        title: getPanelTitle(curLang, 'graph'),
        tabComponent: 'coreTab',
        position: { referencePanel: studioP, direction: 'below' },
      });
      const treeW = Math.max(312, Math.round(vw * 0.27));
      const boardW = Math.min(Math.round(vw * 0.4), dockInnerW - treeW - 260);
      boardP.group.api.setSize({ width: boardW });
      treeP.group.api.setSize({ width: treeW });
      graphP.group.api.setSize({ height: graphHeight });
    } else if (preset === 'focus') {
      const boardP = api.addPanel({
        id: 'board',
        component: 'board',
        title: getPanelTitle(curLang, 'board'),
        tabComponent: 'coreTab',
      });
      const treeP = api.addPanel({
        id: 'tree',
        component: 'tree',
        title: getPanelTitle(curLang, 'tree'),
        tabComponent: 'coreTab',
        position: { referencePanel: boardP, direction: 'right' },
      });
      api.addPanel({
        id: 'engines',
        component: 'engines',
        title: getPanelTitle(curLang, 'engines'),
        tabComponent: 'coreTab',
        position: { referencePanel: treeP, direction: 'within' },
      });
      treeP.api.setActive();
      const treeW = Math.max(360, Math.round(vw * 0.34));
      const boardW = Math.max(480, Math.min(Math.round(vw * 0.66), Math.max(1065, window.innerWidth - 15) - treeW));
      boardP.group.api.setSize({ width: boardW });
      treeP.group.api.setSize({ width: treeW });
    } else if (preset === 'preparation') {
      const boardP = api.addPanel({
        id: 'board',
        component: 'board',
        title: getPanelTitle(curLang, 'board'),
        tabComponent: 'coreTab',
      });
      const prepP = api.addPanel({
        id: 'preparation',
        component: 'preparation',
        title: getPanelTitle(curLang, 'preparation'),
        tabComponent: 'coreTab',
        position: { referencePanel: boardP, direction: 'right' },
      });
      api.addPanel({
        id: 'database',
        component: 'database',
        title: getPanelTitle(curLang, 'database'),
        tabComponent: 'coreTab',
        position: { referencePanel: prepP, direction: 'within' },
      });
      api.addPanel({
        id: 'repertoire',
        component: 'repertoire',
        title: getPanelTitle(curLang, 'repertoire'),
        tabComponent: 'coreTab',
        position: { referencePanel: prepP, direction: 'within' },
      });
      prepP.api.setActive();
      const treeP = api.addPanel({
        id: 'tree',
        component: 'tree',
        title: getPanelTitle(curLang, 'tree'),
        tabComponent: 'coreTab',
        position: { referencePanel: prepP, direction: 'right' },
      });
      api.addPanel({
        id: 'engines',
        component: 'engines',
        title: getPanelTitle(curLang, 'engines'),
        tabComponent: 'coreTab',
        position: { referencePanel: treeP, direction: 'within' },
      });
      treeP.api.setActive();
      const treeW = Math.max(312, Math.round(vw * 0.26));
      const boardW = Math.min(Math.round(vw * 0.39), dockInnerW - treeW - 340);
      boardP.group.api.setSize({ width: boardW });
      treeP.group.api.setSize({ width: treeW });
    } else if (preset === 'play') {
      const boardP = api.addPanel({
        id: 'board',
        component: 'board',
        title: getPanelTitle(curLang, 'board'),
        tabComponent: 'coreTab',
      });
      const playP = api.addPanel({
        id: 'play',
        component: 'play',
        title: getPanelTitle(curLang, 'play'),
        tabComponent: 'coreTab',
        position: { referencePanel: boardP, direction: 'right' },
      });
      const treeP = api.addPanel({
        id: 'tree',
        component: 'tree',
        title: getPanelTitle(curLang, 'tree'),
        tabComponent: 'coreTab',
        position: { referencePanel: playP, direction: 'right' },
      });
      const treeW = Math.max(312, Math.round(vw * 0.25));
      const boardW = Math.min(Math.round(vw * 0.46), dockInnerW - treeW - 260);
      boardP.group.api.setSize({ width: boardW });
      treeP.group.api.setSize({ width: treeW });
    } else if (preset === 'lichess-bot') {
      const boardP = api.addPanel({
        id: 'board',
        component: 'board',
        title: getPanelTitle(curLang, 'board'),
        tabComponent: 'coreTab',
      });
      const cockpitP = api.addPanel({
        id: 'lichessBot',
        component: 'lichessBotCockpit',
        title: getPanelTitle(curLang, 'lichessBot'),
        tabComponent: 'coreTab',
        position: { referencePanel: boardP, direction: 'right' },
      });
      api.addPanel({
        id: 'lichessBotAccount',
        component: 'lichessBotAccount',
        title: 'Account',
        tabComponent: 'coreTab',
        position: { referencePanel: cockpitP, direction: 'within' },
      });
      api.addPanel({
        id: 'lichessBotSettings',
        component: 'lichessBotSettings',
        title: curLang === 'nl' ? 'Bot-Instellingen' : 'Bot Settings',
        tabComponent: 'coreTab',
        position: { referencePanel: cockpitP, direction: 'within' },
      });
      api.addPanel({
        id: 'lichessBotLogs',
        component: 'lichessBotLogs',
        title: curLang === 'nl' ? 'Logboek' : 'Logs',
        tabComponent: 'coreTab',
        position: { referencePanel: cockpitP, direction: 'within' },
      });
      cockpitP.api.setActive();
      const treeP = api.addPanel({
        id: 'tree',
        component: 'tree',
        title: getPanelTitle(curLang, 'tree'),
        tabComponent: 'coreTab',
        position: { referencePanel: cockpitP, direction: 'right' },
      });
      const treeW = Math.max(312, Math.round(vw * 0.25));
      const boardW = Math.min(Math.round(vw * 0.4), dockInnerW - treeW - 364);
      boardP.group.api.setSize({ width: boardW });
      treeP.group.api.setSize({ width: treeW });
    }
  }, []);

  const CUSTOM_LAYOUT_SCHEMA_VERSION = 3;

  const restoreCustomLayoutOnApi = useCallback(
    (api: DockviewApi, silent = false): boolean => {
      const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_LAYOUT);
      if (!raw) return false;
      try {
        const parsed = JSON.parse(raw) as { version?: unknown; layout?: unknown } | null;
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          !('version' in parsed) ||
          parsed.version !== CUSTOM_LAYOUT_SCHEMA_VERSION ||
          !parsed.layout ||
          typeof parsed.layout !== 'object' ||
          !('grid' in parsed.layout)
        ) {
          return false;
        }
        api.fromJSON(parsed.layout as Parameters<DockviewApi['fromJSON']>[0]);
        // Validate critical board and move tree panels survived restore
        if (!api.getPanel('board') || !api.getPanel('tree')) {
          return false;
        }
        const allIds: PanelId[] = [
          'board',
          'engines',
          'studio',
          'story',
          'tree',
          'graph',
          'preparation',
          'play',
          'engineMatch',
          'horizon',
          'database',
          'opponentPrep',
          'repertoire',
          'lichessBot',
        ];
        for (const id of allIds) {
          api.getPanel(id)?.api.setTitle(getPanelTitle(langRef.current, id));
        }
        api.getPanel('lichessBotAccount')?.api.setTitle('Account');
        api
          .getPanel('lichessBotSettings')
          ?.api.setTitle(langRef.current === 'nl' ? 'Bot-Instellingen' : 'Bot Settings');
        api
          .getPanel('lichessBotLogs')
          ?.api.setTitle(langRef.current === 'nl' ? 'Logboek' : 'Logs');
        if (!silent) {
          showToast(
            lang === 'nl' ? 'Bewaarde indeling hersteld.' : 'Saved workspace layout restored.',
            'info'
          );
        }
        return true;
      } catch {
        return false;
      }
    },
    [lang, showToast]
  );

  const handleDockReady = useCallback(
    (event: DockviewReadyEvent) => {
      dockApiRef.current = event.api;
      if (localStorage.getItem(STORAGE_KEYS.CUSTOM_LAYOUT)) {
        const restored = restoreCustomLayoutOnApi(event.api, true);
        if (restored) return;
      }
      applyWorkspacePreset(activePreset);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applyWorkspacePreset, restoreCustomLayoutOnApi]
  );

  const handleSaveCustomLayout = useCallback(() => {
    const api = dockApiRef.current;
    if (!api) return;
    localStorage.setItem(
      STORAGE_KEYS.CUSTOM_LAYOUT,
      JSON.stringify({ version: CUSTOM_LAYOUT_SCHEMA_VERSION, layout: api.toJSON() })
    );
    setHasCustomSavedLayout(true);
    showToast(
      lang === 'nl' ? 'Werkbank-indeling bewaard.' : 'Workspace layout saved.',
      'success'
    );
  }, [lang, showToast]);

  const handleRestoreCustomLayout = useCallback(() => {
    const api = dockApiRef.current;
    if (!api) return;
    if (!restoreCustomLayoutOnApi(api, false)) {
      applyWorkspacePreset(activePreset);
    }
  }, [activePreset, applyWorkspacePreset, restoreCustomLayoutOnApi]);

  /* Central Mode & Process Coordinator (Fase C) */
  const stopActiveEngineMatchNow = useCallback(() => {
    engineMatchRunIdRef.current += 1;
    window.shamata?.cancelPlayMove('match_a');
    window.shamata?.cancelPlayMove('match_b');
    window.shamata?.disposePlayEngine('match_a');
    window.shamata?.disposePlayEngine('match_b');
    setEngineMatch((prev) =>
      prev && prev.status === 'running' ? { ...prev, status: 'stopped' } : prev
    );
  }, []);

  const transitionStudioMode = useCallback(
    (
      targetMode: StudioTargetMode,
      onProceed: () => void,
      skipConfirm = false
    ) => {
      const hasRunningSparring =
        targetMode !== 'sparring' &&
        Boolean(playSession?.active && playSession.status === 'playing');
      const hasRunningMatch =
        targetMode !== 'engine_match' && engineMatchRef.current?.status === 'running';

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

      if (
        (targetMode !== 'sparring' && playSession?.active) ||
        (targetMode === 'sparring' && playSession?.active && playSession.status !== 'playing')
      ) {
        cancelAllPlayRequests();
        activePlaySessionIdRef.current = null;
        setHintArrow(null);
        setPlaySession(null);
      }

      if (targetMode !== 'engine_match' && engineMatchRef.current?.status === 'running') {
        stopActiveEngineMatchNow();
      }
      if (
        (targetMode === 'load_game' || targetMode === 'sparring' || targetMode === 'drill') &&
        engineMatchRef.current
      ) {
        setEngineMatch(null);
      }

      if (targetMode !== 'drill' && activeDrill) {
        setActiveDrill(null);
      }

      onProceed();
    },
    [
      playSession?.active,
      playSession?.status,
      activeDrill,
      setActiveDrill,
      cancelAllPlayRequests,
      stopActiveEngineMatchNow,
      stopTasksForModeTransition,
    ]
  );
  transitionStudioModeRef.current = transitionStudioMode;

  /* Finalize Play/Sparring Game (with Player Elo calculation) */
  const finalizePlayGame = useCallback(
    (
      status: PlaySession['status'],
      winner: PieceColor | 'draw',
      reason: string,
      resultPgn: string
    ) => {
      cancelAllPlayRequests();
      playChessSound('gameEnd', soundEnabled);

      let finalizedTree: GameTree | null = null;
      setTree((prev) => {
        finalizedTree = updateGameHeaders(prev, { Result: resultPgn });
        return finalizedTree;
      });

      setPlaySession((prev) => {
        if (!prev) return null;
        const plies = finalizedTree ? Math.max(0, getMainlineNodes(finalizedTree).length - 1) : 0;

        if (
          finalizedTree &&
          !autoSavedSessionIdsRef.current.has(prev.sessionId) &&
          plies >= 1
        ) {
          autoSavedSessionIdsRef.current.add(prev.sessionId);
          setTimeout(() => handleSaveCurrentToLibrary(true, finalizedTree!), 0);
        }

        let ratingChange = prev.ratingChange;
        let finalRated = prev.rated;
        let finalUnratedReason = prev.unratedReason;

        if (prev.rated && !ratedRecordedSessionIdsRef.current.has(prev.sessionId)) {
          if (plies < MIN_RATED_PLIES) {
            finalRated = false;
            finalUnratedReason =
              langRef.current === 'nl'
                ? `Te kort voor Elo-berekening (${plies}/${MIN_RATED_PLIES} plies)`
                : `Too short for Elo calculation (${plies}/${MIN_RATED_PLIES} plies)`;
          } else {
            ratedRecordedSessionIdsRef.current.add(prev.sessionId);
            const playerOutcome: 'win' | 'draw' | 'loss' =
              winner === 'draw'
                ? 'draw'
                : winner === prev.playerColor
                  ? 'win'
                  : 'loss';
            const oppElo =
              prev.appliedOpponentElo ??
              prev.eloLimit ??
              ratingLedgerRef.current.currentElo;
            const { updatedLedger, change } = recordRatedGameResult(ratingLedgerRef.current, {
              opponentName: prev.engineName,
              opponentElo: oppElo,
              playerColor: prev.playerColor,
              result: playerOutcome,
              plies,
            });
            ratingChange = change;
            ratingLedgerRef.current = updatedLedger;
            setRatingLedger(updatedLedger);
            try {
              localStorage.setItem(STORAGE_KEYS.RATING_LEDGER, JSON.stringify(updatedLedger));
            } catch {
              // ignore quota
            }
            setUserProfile((curProf) => {
              if (curProf.syncSparringElo === false) return curProf;
              const synced = { ...curProf, elo: String(updatedLedger.currentElo) };
              try {
                localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(synced));
              } catch {
                // ignore
              }
              return synced;
            });
          }
        }

        return {
          ...prev,
          rated: finalRated,
          unratedReason: finalUnratedReason,
          ratingChange,
          pendingCoachAlert: null,
          status,
          winner,
          reason,
          engineThinking: false,
          thinkingStartedAt: undefined,
        };
      });
    },
    [soundEnabled, handleSaveCurrentToLibrary, cancelAllPlayRequests]
  );

  /* Play Mode Clock Ticker */
  useEffect(() => {
    if (
      !playSession ||
      !playSession.active ||
      playSession.status !== 'playing' ||
      !playSession.timeControl
    ) {
      return;
    }

    const mainline = getMainlineNodes(tree);
    const latestNode = mainline[mainline.length - 1];
    const turn = getTurnFromFen(latestNode?.fen ?? currentFen);

    const interval = setInterval(() => {
      setPlaySession((prev) => {
        if (!prev || !prev.active || prev.status !== 'playing') return prev;
        if (turn === 'w') {
          const nextW = prev.whiteTimeMs - 100;
          if (nextW <= 0) {
            setTimeout(
              () =>
                finalizePlayGame(
                  'timeout',
                  'b',
                  langRef.current === 'nl'
                    ? 'Tijd verstreken voor Wit (0-1).'
                    : 'White flagged on time (0-1).',
                  '0-1'
                ),
              0
            );
            return { ...prev, whiteTimeMs: 0, engineThinking: false };
          }
          return { ...prev, whiteTimeMs: nextW };
        } else {
          const nextB = prev.blackTimeMs - 100;
          if (nextB <= 0) {
            setTimeout(
              () =>
                finalizePlayGame(
                  'timeout',
                  'w',
                  langRef.current === 'nl'
                    ? 'Tijd verstreken voor Zwart (1-0).'
                    : 'Black flagged on time (1-0).',
                  '1-0'
                ),
              0
            );
            return { ...prev, blackTimeMs: 0, engineThinking: false };
          }
          return { ...prev, blackTimeMs: nextB };
        }
      });
    }, 100);

    return () => clearInterval(interval);
  }, [
    playSession?.active,
    playSession?.status,
    playSession?.timeControl,
    tree,
    currentFen,
    finalizePlayGame,
  ]);

  /* Persistent Sparring Engine Response Trigger */
  useEffect(() => {
    if (!playSession || !playSession.active || playSession.status !== 'playing') {
      return;
    }

    const mainline = getMainlineNodes(tree);
    const latestNode = mainline[mainline.length - 1];
    if (!latestNode) return;

    const fenHistory = mainline.map((n) => n.fen);
    const endEval = evaluateGameEnd(fenHistory, lang);
    if (endEval.isOver && endEval.winner && endEval.reason && endEval.resultPgn) {
      finalizePlayGame(endEval.status, endEval.winner, endEval.reason, endEval.resultPgn);
      return;
    }

    const latestFen = latestNode.fen;
    const turn = getTurnFromFen(latestFen);
    if (turn === playSession.playerColor) return;
    if (playSession.pendingCoachAlert) return;

    const requestKey = `${playSession.sessionId}:${latestNode.id}`;
    if (inFlightPlayKeyRef.current === requestKey) return;

    const localEng = engineConfigs.find((e) => e.id === playSession.engineId);
    const cloudEng = !localEng
      ? cloudEngines.find((c) => c.id === playSession.engineId)
      : undefined;
    if (!localEng && !cloudEng) return;
    if (localEng && !window.shamata) return;

    inFlightPlayKeyRef.current = requestKey;
    const currentSessionId = playSession.sessionId;
    const targetNodeId = latestNode.id;
    const uciMoves = mainline.slice(1).map((n) => n.uci);
    const engineClockMs = playSession.timeControl
      ? turn === 'w'
        ? playSession.whiteTimeMs
        : playSession.blackTimeMs
      : null;
    const movetimeMs = computeEngineMovetimeMs(playSession.enginePace, engineClockMs);
    const isNewGame = isFirstMoveOfSessionRef.current;
    isFirstMoveOfSessionRef.current = false;
    const requestStartedAt = Date.now();

    setPlaySession((prev) =>
      prev && prev.sessionId === currentSessionId
        ? {
            ...prev,
            engineThinking: true,
            thinkingStartedAt: requestStartedAt,
            engineError: undefined,
          }
        : prev
    );

    const incMs = (playSession.timeControl?.incrementSec ?? 0) * 1000;

    const failPlayMove = (errorMessage: string) => {
      if (inFlightPlayKeyRef.current === requestKey) {
        inFlightPlayKeyRef.current = null;
      }
      setPlaySession((prev) =>
        prev && prev.sessionId === currentSessionId
          ? {
              ...prev,
              engineThinking: false,
              thinkingStartedAt: undefined,
              engineError: errorMessage,
            }
          : prev
      );
    };

    const commitEnginePlayMove = (bestMove: string, cloudSourceNote?: string) => {
      const played = playUciOnFen(latestFen, bestMove);
      if (!played) {
        failPlayMove(
          langRef.current === 'nl'
            ? `Onverwachte engine-zet (${bestMove}) voor deze stelling.`
            : `Unexpected engine move (${bestMove}) for this position.`
        );
        return;
      }

      const promoRole =
        bestMove.length === 5
          ? (({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const)[
              bestMove[4] as 'q' | 'r' | 'b' | 'n'
            ])
          : undefined;

      playChessSound(getSoundKindForSan(played.san), soundEnabled);

      setTree((prevTree) => {
        const updated = addMoveAtNode(
          prevTree,
          targetNodeId,
          played.from,
          played.to,
          promoRole
        );
        return updated ?? prevTree;
      });

      inFlightPlayKeyRef.current = null;
      setPlaySession((prev) => {
        if (!prev || prev.sessionId !== currentSessionId) return prev;
        return {
          ...prev,
          engineThinking: false,
          thinkingStartedAt: undefined,
          engineError: undefined,
          cloudSourceNote,
          whiteTimeMs:
            turn === 'w' && prev.timeControl ? prev.whiteTimeMs + incMs : prev.whiteTimeMs,
          blackTimeMs:
            turn === 'b' && prev.timeControl ? prev.blackTimeMs + incMs : prev.blackTimeMs,
        };
      });
    };

    const scheduleCommitEnginePlayMove = (bestMove: string, cloudSourceNote?: string) => {
      const elapsedMs = Math.max(0, Date.now() - requestStartedAt);
      const { extraDelayMs } = computeHumanThinkTimeMs({
        fen: latestFen,
        plyCount: uciMoves.length,
        enginePace: playSession.enginePace,
        engineRemainingMs: engineClockMs,
        incrementMs: incMs,
        elapsedMs,
        enabled: playSession.humanThinkTime !== false,
      });

      if (extraDelayMs <= 0) {
        commitEnginePlayMove(bestMove, cloudSourceNote);
        return;
      }

      if (pendingThinkCommitRef.current) {
        clearTimeout(pendingThinkCommitRef.current.timerId);
        pendingThinkCommitRef.current = null;
      }

      const flush = () => {
        if (pendingThinkCommitRef.current) {
          clearTimeout(pendingThinkCommitRef.current.timerId);
          pendingThinkCommitRef.current = null;
        }
        if (
          activePlaySessionIdRef.current !== currentSessionId ||
          inFlightPlayKeyRef.current !== requestKey
        ) {
          return;
        }
        commitEnginePlayMove(bestMove, cloudSourceNote);
      };

      const timerId = setTimeout(flush, extraDelayMs);
      pendingThinkCommitRef.current = { timerId, flush };
    };

    if (cloudEng) {
      cloudPlayAbortRef.current?.abort();
      forceCloudFallbackRef.current = false;
      const abortController = new AbortController();
      cloudPlayAbortRef.current = abortController;
      const fallbackCloud =
        cloudEng.provider === 'lichess'
          ? cloudEngines.find((c) => c.provider === 'chessdb')
          : cloudEng.provider === 'chessdb'
            ? cloudEngines.find((c) => c.provider === 'lichess')
            : undefined;

      resolveCloudSparringMove(cloudEng, latestFen, {
        eloLimit: playSession.eloLimit,
        movetimeMs,
        fallbackCloud,
        signal: abortController.signal,
      })
        .then(async (cloudRes) => {
          const forcedFallback = forceCloudFallbackRef.current;
          forceCloudFallbackRef.current = false;
          if (activePlaySessionIdRef.current !== currentSessionId) {
            if (inFlightPlayKeyRef.current === requestKey) {
              inFlightPlayKeyRef.current = null;
            }
            return;
          }
          if (cloudRes.canceled && !forcedFallback) {
            if (inFlightPlayKeyRef.current === requestKey) {
              inFlightPlayKeyRef.current = null;
            }
            return;
          }

          if (!forcedFallback && cloudRes.bestMove) {
            const viaNote =
              cloudRes.usedCloudName && cloudRes.usedCloudName !== cloudEng.name
                ? `${langRef.current === 'nl' ? 'Cloud-aanvulling' : 'Cloud relay'}: ${cloudRes.usedCloudName}`
                : undefined;
            scheduleCommitEnginePlayMove(cloudRes.bestMove, viaNote);
            return;
          }

          // Fallback to local UCI engine when free cloud cache misses
          const fallbackLocal = engineConfigs.find((e) => e.enabled) ?? engineConfigs[0];
          if (fallbackLocal && window.shamata) {
            const localRes = await window.shamata.playEngineMove({
              sessionId: currentSessionId,
              engineId: fallbackLocal.id,
              enginePath: fallbackLocal.path,
              startFen: playSession.startFen,
              uciMoves,
              fen: latestFen,
              movetimeMs,
              eloLimit: playSession.eloLimit,
              isNewGame: true,
              customOptions: fallbackLocal.customOptions,
            });
            if (activePlaySessionIdRef.current !== currentSessionId || localRes.canceled) {
              if (inFlightPlayKeyRef.current === requestKey) {
                inFlightPlayKeyRef.current = null;
              }
              return;
            }
            if (localRes.bestMove) {
              scheduleCommitEnginePlayMove(
                localRes.bestMove,
                langRef.current === 'nl'
                  ? `Buiten cloud-cache — ${fallbackLocal.name} neemt over`
                  : `Out of cloud cache — ${fallbackLocal.name} took over`
              );
              return;
            }
          }

          failPlayMove(
            cloudRes.error ||
              (langRef.current === 'nl'
                ? 'Positie niet in cloud-cache en geen lokale fallback-engine beschikbaar.'
                : 'Position not in cloud cache and no local fallback engine is available.')
          );
        })
        .catch((err) => {
          if (activePlaySessionIdRef.current !== currentSessionId) return;
          failPlayMove(
            err instanceof Error
              ? err.message
              : langRef.current === 'nl'
                ? 'Communicatiefout met de Cloud Engine.'
                : 'Cloud Engine communication error.'
          );
        });
      return;
    }

    window.shamata!
      .playEngineMove({
        sessionId: currentSessionId,
        engineId: localEng!.id,
        enginePath: localEng!.path,
        startFen: playSession.startFen,
        uciMoves,
        fen: latestFen,
        movetimeMs,
        eloLimit: playSession.eloLimit,
        isNewGame,
        customOptions: localEng!.customOptions,
      })
      .then((res) => {
        if (activePlaySessionIdRef.current !== currentSessionId || res.canceled) {
          if (inFlightPlayKeyRef.current === requestKey) {
            inFlightPlayKeyRef.current = null;
          }
          return;
        }

        if (!res.bestMove) {
          failPlayMove(
            res.error ||
              (langRef.current === 'nl'
                ? 'De engine gaf geen geldige zet terug. Probeer "Nieuwe Partij" of kies Stockfish.'
                : 'The engine did not return a valid move. Try "New Game" or switch to Stockfish.')
          );
          return;
        }

        const evalAfterWhiteCp = normalizedScoreToWhiteCp(res.scoreCp, res.scoreMate);

        // Check Blunder Coach (zero extra spawns: uses reply score vs previous position score)
        if (
          !playSession.rated &&
          playSession.coachSensitivity &&
          playSession.coachSensitivity !== 'off' &&
          latestNode.id !== tree.rootId &&
          latestNode.turnBefore === playSession.playerColor
        ) {
          const drop = detectBlunderCoachDrop({
            evalBeforeWhiteCp: playSession.lastEvalWhiteCp ?? 0,
            evalAfterWhiteCp,
            playerColor: playSession.playerColor,
            sensitivity: playSession.coachSensitivity,
          });
          if (drop.triggered) {
            inFlightPlayKeyRef.current = null;
            setPlaySession((prev) =>
              prev && prev.sessionId === currentSessionId
                ? {
                    ...prev,
                    appliedOpponentElo: res.appliedElo ?? prev.appliedOpponentElo ?? prev.eloLimit,
                    engineThinking: false,
                    thinkingStartedAt: undefined,
                    pendingCoachAlert: {
                      playerMoveSan: latestNode.san,
                      evalBeforeCp: drop.playerEvalBeforeCp,
                      evalAfterCp: drop.playerEvalAfterCp,
                      dropCp: drop.dropCp,
                      engineReplyMoveUci: res.bestMove!,
                    },
                  }
                : prev
            );
            return;
          }
        }

        setPlaySession((prev) =>
          prev && prev.sessionId === currentSessionId
            ? {
                ...prev,
                appliedOpponentElo: res.appliedElo ?? prev.appliedOpponentElo ?? prev.eloLimit,
                lastEvalWhiteCp: evalAfterWhiteCp ?? prev.lastEvalWhiteCp,
              }
            : prev
        );
        scheduleCommitEnginePlayMove(res.bestMove);
      })
      .catch((err) => {
        failPlayMove(
          err instanceof Error
            ? err.message
            : langRef.current === 'nl'
              ? 'Communicatiefout met de UCI-engine.'
              : 'UCI engine communication error.'
        );
      });
  }, [
    playSession?.sessionId,
    playSession?.active,
    playSession?.status,
    playSession?.playerColor,
    playSession?.engineId,
    playSession?.enginePace,
    playSession?.eloLimit,
    playSession?.startFen,
    playSession?.pendingCoachAlert,
    playSession?.rated,
    playSession?.coachSensitivity,
    playSession?.lastEvalWhiteCp,
    tree,
    engineConfigs,
    cloudEngines,
    soundEnabled,
    lang,
    finalizePlayGame,
  ]);

  /* Board Move Handler */
  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: PieceRole) => {
      setIsAutoPlaying(false);
      setHintArrow(null);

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

      if (playSession?.active && playSession.status === 'playing' && playSession.timeControl) {
        const incMs = playSession.timeControl.incrementSec * 1000;
        setPlaySession((prev) => {
          if (!prev) return null;
          return prev.playerColor === 'w'
            ? { ...prev, whiteTimeMs: prev.whiteTimeMs + incMs }
            : { ...prev, blackTimeMs: prev.blackTimeMs + incMs };
        });
      }
    },
    [handleDrillBoardMove, tree, playSession, soundEnabled]
  );

  /* Global Keyboard-First Shortcuts */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'F1') {
        e.preventDefault();
        setShowHelpManualModal((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (pendingModeTransition) {
          setPendingModeTransition(null);
          return;
        }
        if (showPlayerRatingModal) {
          setShowPlayerRatingModal(false);
          return;
        }
        if (variationPicker) {
          setVariationPicker(null);
          return;
        }
        if (showWelcomeModal) {
          if (!userProfile.completedOnboarding) {
            const nextProfile: UserPlayerProfile = {
              ...userProfile,
              completedOnboarding: true,
              lastSeenVersion: appVersion,
            };
            setUserProfile(nextProfile);
            try {
              localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(nextProfile));
            } catch {
              // ignore storage errors
            }
          }
          setShowWelcomeModal(false);
          return;
        }
        if (showUpdateModal) {
          setShowUpdateModal(false);
          return;
        }
        if (showThemeStudioModal) {
          setShowThemeStudioModal(false);
          return;
        }
        if (showLiveBroadcastsModal) {
          setShowLiveBroadcastsModal(false);
          return;
        }
        if (showBroadcastModal) {
          if (!isReviewRunning) {
            setShowBroadcastModal(false);
          }
          return;
        }
        if (showDownloadHubModal) {
          if (!downloadHubBusy) {
            setShowDownloadHubModal(false);
          }
          return;
        }
        if (showOpponentPrepModal) {
          setShowOpponentPrepModal(false);
          return;
        }
        if (showRepertoireStudioModal) {
          setShowRepertoireStudioModal(false);
          return;
        }
        if (showHorizonModal) {
          setShowHorizonModal(false);
          return;
        }
        if (showHelpManualModal) {
          setShowHelpManualModal(false);
          return;
        }
        if (showDatabaseBrowser) {
          setShowDatabaseBrowser(false);
          return;
        }
        if (showEngineManagerModal) {
          setShowEngineManagerModal(false);
          return;
        }
        if (showBoardSetupModal) {
          setShowBoardSetupModal(false);
          return;
        }
        if (showCommandPalette) {
          setShowCommandPalette(false);
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDbBrowserScope('all');
        setShowDatabaseBrowser((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSavePgnFile();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenPgnFile();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) {
          const res = redoTreeHistory(treeHistoryRef.current, prevTreeRef.current);
          treeHistoryRef.current = res.history;
          if (res.tree) {
            skipNextHistoryRef.current = true;
            setTree(res.tree);
            showToast(lang === 'nl' ? 'Opnieuw uitgevoerd' : 'Redone', 'info');
          }
        } else {
          const res = undoTreeHistory(treeHistoryRef.current, prevTreeRef.current);
          treeHistoryRef.current = res.history;
          if (res.tree) {
            skipNextHistoryRef.current = true;
            setTree(res.tree);
            showToast(lang === 'nl' ? 'Ongedaan gemaakt' : 'Undone', 'info');
          }
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inInput) {
        e.preventDefault();
        const res = redoTreeHistory(treeHistoryRef.current, prevTreeRef.current);
        treeHistoryRef.current = res.history;
        if (res.tree) {
          skipNextHistoryRef.current = true;
          setTree(res.tree);
          showToast(lang === 'nl' ? 'Opnieuw uitgevoerd' : 'Redone', 'info');
        }
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !inInput) {
        const nagByKey: Record<string, number> = {
          '1': 1, // !
          '2': 2, // ?
          '3': 5, // !?
          '4': 6, // ?!
          '5': 3, // !!
          '6': 4, // ??
        };
        const nagCode = nagByKey[e.key];
        if (nagCode) {
          e.preventDefault();
          setTree((t) =>
            t.currentNodeId === t.rootId ? t : toggleNodeNag(t, t.currentNodeId, nagCode)
          );
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && !inInput) {
        if (
          showWelcomeModal ||
          showUpdateModal ||
          showThemeStudioModal ||
          showLiveBroadcastsModal ||
          showBroadcastModal ||
          showDownloadHubModal ||
          showOpponentPrepModal ||
          showRepertoireStudioModal ||
          showHorizonModal ||
          showEngineManagerModal ||
          showHelpManualModal ||
          showBoardSetupModal ||
          showDatabaseBrowser
        ) {
          return;
        }
        navigator.clipboard
          .readText()
          .then((clip) => {
            if (clip && clip.trim()) handleImportPgnOrFenText(clip);
          })
          .catch(() => {});
        return;
      }

      if (
        inInput ||
        pendingModeTransition ||
        showPlayerRatingModal ||
        showWelcomeModal ||
        showUpdateModal ||
        showThemeStudioModal ||
        showLiveBroadcastsModal ||
        showBroadcastModal ||
        showDownloadHubModal ||
        showOpponentPrepModal ||
        showRepertoireStudioModal ||
        showHorizonModal ||
        showBoardSetupModal ||
        showCommandPalette ||
        showEngineManagerModal ||
        showHelpManualModal ||
        showDatabaseBrowser
      ) {
        return;
      }

      const lockArrows = Boolean(
        (playSession?.active && playSession.status === 'playing') ||
          engineMatch?.status === 'running'
      );

      // Inline Variation Picker keyboard navigation
      if (variationPicker && !lockArrows) {
        const parent = tree.nodes[variationPicker.parentNodeId];
        const childrenIds = parent?.children ?? [];
        if (childrenIds.length <= 1) {
          setVariationPicker(null);
        } else {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            setVariationPicker((prev) =>
              prev
                ? {
                    ...prev,
                    selectedIndex:
                      (prev.selectedIndex - 1 + childrenIds.length) % childrenIds.length,
                  }
                : null
            );
            return;
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setVariationPicker((prev) =>
              prev
                ? {
                    ...prev,
                    selectedIndex: (prev.selectedIndex + 1) % childrenIds.length,
                  }
                : null
            );
            return;
          }
          if (e.key === 'Enter' || e.key === 'ArrowRight') {
            e.preventDefault();
            const chosenId = childrenIds[variationPicker.selectedIndex] ?? childrenIds[0];
            setVariationPicker(null);
            if (chosenId) {
              setTree((t) => {
                const next = navigateToNode(t, chosenId);
                const n = next.nodes[chosenId];
                if (n) playChessSound(getSoundKindForSan(n.san), soundEnabled);
                return next;
              });
            }
            return;
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setVariationPicker(null);
            return;
          }
          if (/^[1-9]$/.test(e.key)) {
            const idx = Number(e.key) - 1;
            if (idx < childrenIds.length) {
              e.preventDefault();
              const chosenId = childrenIds[idx];
              setVariationPicker(null);
              setTree((t) => {
                const next = navigateToNode(t, chosenId);
                const n = next.nodes[chosenId];
                if (n) playChessSound(getSoundKindForSan(n.san), soundEnabled);
                return next;
              });
              return;
            }
          }
        }
      }

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          setIsAutoPlaying(false);
          if (!lockArrows) {
            setTree((t) => {
              const next = stepBackward(t);
              if (next.currentNodeId !== t.currentNodeId) {
                const n = next.nodes[next.currentNodeId];
                playChessSound(n?.san ? getSoundKindForSan(n.san) : 'move', soundEnabled);
              }
              return next;
            });
          }
          break;
        case 'ArrowRight':
          e.preventDefault();
          setIsAutoPlaying(false);
          if (!lockArrows) {
            const cur = tree.nodes[tree.currentNodeId];
            if (cur && cur.children.length > 1) {
              setVariationPicker({ parentNodeId: cur.id, selectedIndex: 0 });
            } else {
              setTree((t) => {
                const next = stepForward(t, 0);
                const n = next.nodes[next.currentNodeId];
                if (n && n.id !== t.currentNodeId) {
                  playChessSound(getSoundKindForSan(n.san), soundEnabled);
                }
                return next;
              });
            }
          }
          break;
        case 'Backspace':
          if (!lockArrows) {
            const info = getActiveLineageInfo(tree);
            if (info.lastSplitReturnId) {
              e.preventDefault();
              setTree((t) => {
                const next = navigateToNode(t, info.lastSplitReturnId!);
                const n = next.nodes[next.currentNodeId];
                playChessSound(n?.san ? getSoundKindForSan(n.san) : 'move', soundEnabled);
                return next;
              });
            }
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (!lockArrows) {
            setTree((t) => {
              const next = switchSiblingVariation(t, -1);
              const n = next.nodes[next.currentNodeId];
              if (n && n.id !== t.currentNodeId) {
                playChessSound(getSoundKindForSan(n.san), soundEnabled);
              }
              return next;
            });
          }
          break;
        case 'ArrowDown':
          e.preventDefault();
          if (!lockArrows) {
            setTree((t) => {
              const next = switchSiblingVariation(t, 1);
              const n = next.nodes[next.currentNodeId];
              if (n && n.id !== t.currentNodeId) {
                playChessSound(getSoundKindForSan(n.san), soundEnabled);
              }
              return next;
            });
          }
          break;
        case 'Home':
          e.preventDefault();
          setIsAutoPlaying(false);
          if (!lockArrows) {
            setTree((t) => {
              const next = stepToStart(t);
              if (next.currentNodeId !== t.currentNodeId) {
                playChessSound('move', soundEnabled);
              }
              return next;
            });
          }
          break;
        case 'End':
          e.preventDefault();
          setIsAutoPlaying(false);
          if (!lockArrows) {
            setTree((t) => {
              const next = stepToEnd(t);
              if (next.currentNodeId !== t.currentNodeId) {
                const n = next.nodes[next.currentNodeId];
                playChessSound(n?.san ? getSoundKindForSan(n.san) : 'move', soundEnabled);
              }
              return next;
            });
          }
          break;
        case ' ':
          e.preventDefault();
          setIsAnalyzing((v) => !v);
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          setFlipped((v) => !v);
          break;
        case 't':
        case 'T':
          e.preventDefault();
          setIsThreatMode((v) => !v);
          if (!isAnalyzing) setIsAnalyzing(true);
          break;
        case 'x':
        case 'X':
          e.preventDefault();
          setShowXRay((v) => !v);
          break;
        case 'b':
        case 'B':
          e.preventDefault();
          setBlindCalcMode((v) => !v);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    playSession?.active,
    playSession?.status,
    engineMatch?.status,
    variationPicker,
    pendingModeTransition,
    showPlayerRatingModal,
    tree,
    handleImportPgnOrFenText,
    handleSavePgnFile,
    handleOpenPgnFile,
    isAnalyzing,
    showWelcomeModal,
    userProfile,
    appVersion,
    showUpdateModal,
    showThemeStudioModal,
    showLiveBroadcastsModal,
    showBroadcastModal,
    isReviewRunning,
    showDownloadHubModal,
    downloadHubBusy,
    showOpponentPrepModal,
    showRepertoireStudioModal,
    showHorizonModal,
    showBoardSetupModal,
    showCommandPalette,
    showEngineManagerModal,
    showHelpManualModal,
    showDatabaseBrowser,
    soundEnabled,
  ]);

  /* Language, Appearance & Engine Config Handlers */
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
    setPieceSet(set);
    localStorage.setItem(STORAGE_KEYS.PIECE_SET, set);
  }, []);

  const handleChangeBoardTheme = useCallback((theme: BoardThemeId) => {
    setBoardTheme(theme);
    localStorage.setItem(STORAGE_KEYS.BOARD_THEME, theme);
    const meta = BOARD_THEMES[theme];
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
      handleLoadDbGameAtPly(pgn, plyIndex);
      applyWorkspacePreset('play');
      showToast(
        lang === 'nl'
          ? 'Stelling geladen in Play & Spar — klik op Start om vanaf hier te spelen.'
          : 'Position loaded into Play & Spar — click Start to play from here.',
        'info'
      );
    },
    [resolveGamePgnById, handleLoadDbGameAtPly, applyWorkspacePreset, lang, showToast]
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

  /* Sparring / Play Mode Lifecycle Handlers */
  const startPlayWithExplicitFen = useCallback(
    (cfg: PlayConfig, explicitStartFen: string) => {
      const localEng = engineConfigs.find((e) => e.id === cfg.engineId);
      const cloudEng = !localEng
        ? cloudEngines.find((c) => c.id === cfg.engineId)
        : undefined;
      const chosenLocal = localEng ?? (!cloudEng ? engineConfigs[0] : undefined);
      const chosenCloud = cloudEng ?? (!chosenLocal ? cloudEngines[0] : undefined);
      const chosen = chosenLocal ?? chosenCloud;
      const resolvedKind: 'local' | 'cloud' = chosenLocal ? 'local' : 'cloud';

      if (!chosen) {
        showToast(
          lang === 'nl'
            ? 'Selecteer eerst een UCI-engine of Cloud Engine.'
            : 'Please add or select a UCI or Cloud engine first.',
          'error'
        );
        return;
      }

      if (resolvedKind === 'cloud' && chosenCloud?.provider === 'custom' && !chosenCloud.endpointUrl) {
        showToast(
          lang === 'nl'
            ? 'Vul eerst een Endpoint URL in voor deze Cloud Engine in Engine Beheer.'
            : 'Configure an Endpoint URL for this Cloud Engine in Engine Manager first.',
          'error'
        );
        return;
      }

      cancelAllPlayRequests();
      const sessionId = `play_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      activePlaySessionIdRef.current = sessionId;
      isFirstMoveOfSessionRef.current = true;

      const defaultPlayerLabel = lang === 'nl' ? 'Speler' : 'Player';
      const useProfile = userProfile.autoApplyToPgn;
      const playerLabel =
        useProfile && userProfile.playerName ? userProfile.playerName : defaultPlayerLabel;
      const playerElo =
        useProfile && userProfile.elo ? userProfile.elo : undefined;
      const playerTitle =
        useProfile && userProfile.title ? userProfile.title : undefined;
      const newTree = createEmptyGameTree(explicitStartFen, {
        Event: resolvedKind === 'cloud' ? 'Shamata Cloud Sparring' : 'Shamata Sparring',
        Site: useProfile && userProfile.defaultSite ? userProfile.defaultSite : '?',
        Date: formatTodayPgnDate(),
        White: cfg.playerColor === 'w' ? playerLabel : chosen.name,
        Black: cfg.playerColor === 'b' ? playerLabel : chosen.name,
        WhiteElo:
          cfg.playerColor === 'w'
            ? playerElo
            : cfg.eloLimit
              ? String(cfg.eloLimit)
              : undefined,
        BlackElo:
          cfg.playerColor === 'b'
            ? playerElo
            : cfg.eloLimit
              ? String(cfg.eloLimit)
              : undefined,
        ...(cfg.playerColor === 'w' && playerTitle ? { WhiteTitle: playerTitle } : {}),
        ...(cfg.playerColor === 'b' && playerTitle ? { BlackTitle: playerTitle } : {}),
      });

      const initTimeMs = cfg.timeControl ? cfg.timeControl.initialSec * 1000 : 0;

      setActiveDrill(null);
      setReviewSummary(null);
      setMultiPgnList([]);
      setIsThreatMode(false);
      setIsAutoPlaying(false);
      setHintArrow(null);
      if (engineMatchRef.current?.status === 'running') {
        stopActiveEngineMatchNow();
      }
      setEngineMatch(null);
      window.shamata?.stopAnalysis();
      setFlipped(cfg.playerColor === 'b');
      setTree(newTree);
      setPlaySession({
        sessionId,
        active: true,
        engineId: chosen.id,
        engineKind: resolvedKind,
        engineName: chosen.name,
        playerColor: cfg.playerColor,
        startFen: explicitStartFen,
        timeControl: cfg.timeControl,
        whiteTimeMs: initTimeMs,
        blackTimeMs: initTimeMs,
        eloLimit: cfg.eloLimit,
        appliedOpponentElo: cfg.eloLimit,
        eloMode: cfg.eloMode,
        adaptiveOffset: cfg.adaptiveOffset,
        rated: Boolean(cfg.rated && resolvedKind === 'local' && explicitStartFen === INITIAL_FEN),
        unratedReason: cfg.unratedReason,
        coachSensitivity: cfg.rated ? 'off' : (cfg.coachSensitivity ?? 'off'),
        lastEvalWhiteCp: 0,
        pendingCoachAlert: null,
        enginePace: cfg.enginePace,
        humanThinkTime: cfg.humanThinkTime !== false,
        status: 'playing',
        engineThinking: false,
      });
    },
    [
      engineConfigs,
      cloudEngines,
      userProfile,
      lang,
      showToast,
      cancelAllPlayRequests,
      stopActiveEngineMatchNow,
    ]
  );

  const handleStartPlaySession = useCallback(
    (cfg: PlayConfig) => {
      const startFen = cfg.startFromCurrentPosition ? currentFen : INITIAL_FEN;
      startPlayWithExplicitFen(cfg, startFen);
    },
    [currentFen, startPlayWithExplicitFen]
  );

  const handleRematch = useCallback(
    (swapColors: boolean) => {
      if (!playSession) return;
      const nextColor: PieceColor = swapColors
        ? playSession.playerColor === 'w'
          ? 'b'
          : 'w'
        : playSession.playerColor;

      const nextEloLimit =
        playSession.eloMode === 'adaptive'
          ? computeAdaptiveTargetElo(
              ratingLedgerRef.current.currentElo,
              playSession.adaptiveOffset ?? 0
            )
          : playSession.eloLimit;

      startPlayWithExplicitFen(
        {
          engineId: playSession.engineId,
          engineKind: playSession.engineKind,
          playerColor: nextColor,
          startFromCurrentPosition: playSession.startFen !== INITIAL_FEN,
          timeControl: playSession.timeControl,
          eloLimit: nextEloLimit,
          eloMode: playSession.eloMode,
          adaptiveOffset: playSession.adaptiveOffset,
          rated:
            playSession.startFen === INITIAL_FEN &&
            playSession.engineKind !== 'cloud' &&
            playSession.eloMode !== 'full',
          coachSensitivity: playSession.coachSensitivity,
          enginePace: playSession.enginePace,
          humanThinkTime: playSession.humanThinkTime !== false,
        },
        playSession.startFen
      );
    },
    [playSession, startPlayWithExplicitFen]
  );

  const handleExitPlayToSetup = useCallback(() => {
    cancelAllPlayRequests();
    activePlaySessionIdRef.current = null;
    setHintArrow(null);
    setPlaySession(null);
  }, [cancelAllPlayRequests]);

  const handleTakebackPlayMove = useCallback(() => {
    if (!playSession || playSession.status !== 'playing') return;
    cancelAllPlayRequests();
    setHintArrow(null);

    if (playSession.rated) {
      showToast(
        lang === 'nl'
          ? 'Terugname gebruikt — partij is omgezet naar Unrated.'
          : 'Takeback used — game converted to Unrated.',
        'info'
      );
    }

    setTree((prev) => {
      const mainline = getMainlineNodes(prev);
      const latest = mainline[mainline.length - 1];
      if (!latest || latest.id === prev.rootId) return prev;
      const parent = latest.parentId ? prev.nodes[latest.parentId] : null;
      const turnAtLatest = getTurnFromFen(latest.fen);
      if (turnAtLatest === playSession.playerColor && parent && parent.id !== prev.rootId) {
        return deleteSubtree(prev, parent.id);
      }
      return deleteSubtree(prev, latest.id);
    });

    setPlaySession((prev) =>
      prev
        ? {
            ...prev,
            rated: false,
            unratedReason:
              lang === 'nl' ? 'Terugname gebruikt (Unrated)' : 'Takeback used (Unrated)',
            pendingCoachAlert: null,
            engineThinking: false,
            thinkingStartedAt: undefined,
            engineError: undefined,
          }
        : null
    );
  }, [playSession, lang, showToast, cancelAllPlayRequests]);

  const handleCoachTakeback = useCallback(() => {
    if (!playSession || !playSession.pendingCoachAlert) return;
    cancelAllPlayRequests();
    setHintArrow(null);
    setTree((prev) => {
      const mainline = getMainlineNodes(prev);
      const latest = mainline[mainline.length - 1];
      if (!latest || latest.id === prev.rootId) return prev;
      return deleteSubtree(prev, latest.id);
    });
    setPlaySession((prev) =>
      prev
        ? {
            ...prev,
            rated: false,
            pendingCoachAlert: null,
            engineThinking: false,
            thinkingStartedAt: undefined,
          }
        : null
    );
  }, [playSession, cancelAllPlayRequests]);

  const handleCoachPlayAnyway = useCallback(() => {
    if (!playSession || !playSession.pendingCoachAlert) return;
    const replyUci = playSession.pendingCoachAlert.engineReplyMoveUci;
    const evalAfterCp =
      playSession.pendingCoachAlert.evalAfterCp *
      (playSession.playerColor === 'w' ? 1 : -1);
    const mainline = getMainlineNodes(tree);
    const latest = mainline[mainline.length - 1];
    if (!latest) return;

    const played = playUciOnFen(latest.fen, replyUci);
    if (!played) {
      setPlaySession((prev) => (prev ? { ...prev, pendingCoachAlert: null } : null));
      return;
    }

    const promoRole =
      replyUci.length === 5
        ? (({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const)[
            replyUci[4] as 'q' | 'r' | 'b' | 'n'
          ])
        : undefined;

    playChessSound(getSoundKindForSan(played.san), soundEnabled);
    setTree((prevTree) => {
      const updated = addMoveAtNode(prevTree, latest.id, played.from, played.to, promoRole);
      return updated ?? prevTree;
    });

    const incMs = (playSession.timeControl?.incrementSec ?? 0) * 1000;
    const replySide = getTurnFromFen(latest.fen);
    setPlaySession((prev) =>
      prev
        ? {
            ...prev,
            pendingCoachAlert: null,
            lastEvalWhiteCp: evalAfterCp,
            whiteTimeMs:
              replySide === 'w' && prev.timeControl ? prev.whiteTimeMs + incMs : prev.whiteTimeMs,
            blackTimeMs:
              replySide === 'b' && prev.timeControl ? prev.blackTimeMs + incMs : prev.blackTimeMs,
          }
        : null
    );
  }, [playSession, tree, soundEnabled]);

  const handleForceEngineMoveNow = useCallback(() => {
    if (pendingThinkCommitRef.current) {
      pendingThinkCommitRef.current.flush();
      return;
    }
    if (playSession?.engineKind === 'cloud' && playSession.engineThinking && cloudPlayAbortRef.current) {
      forceCloudFallbackRef.current = true;
      cloudPlayAbortRef.current.abort();
      return;
    }
    window.shamata?.forcePlayMoveNow();
  }, [playSession?.engineKind, playSession?.engineThinking]);

  const handleSparFromCurrentPosition = useCallback(() => {
    transitionStudioMode('sparring', () => {
      setIsAnalyzing(false);
      applyWorkspacePreset('play');
      showToast(
        lang === 'nl'
          ? 'Huidige stelling klaargezet in Play & Spar — kies kleur/engine en start direct.'
          : 'Current position ready in Play & Spar — pick color/engine and start playing.',
        'info'
      );
    });
  }, [transitionStudioMode, applyWorkspacePreset, lang, showToast]);

  const handleRequestHint = useCallback(async () => {
    if (hintLoading) return;
    if (playSession?.active && playSession.status === 'playing' && playSession.rated) {
      setPlaySession((prev) =>
        prev
          ? {
              ...prev,
              rated: false,
              unratedReason:
                lang === 'nl' ? 'Hint gebruikt (Unrated)' : 'Hint requested (Unrated)',
            }
          : null
      );
      showToast(
        lang === 'nl'
          ? 'Hint opgevraagd — partij is omgezet naar Unrated.'
          : 'Hint requested — game converted to Unrated.',
        'info'
      );
    }
    const localEng =
      engineConfigs.find((e) => e.id === playSession?.engineId) ??
      engineConfigs.find((e) => e.enabled) ??
      engineConfigs[0];
    const cloudEng =
      cloudEngines.find((c) => c.id === playSession?.engineId) ??
      cloudEngines.find((c) => c.enabled) ??
      cloudEngines[0];

    setHintLoading(true);
    try {
      let bestMove: string | null = null;
      if (playSession?.engineKind === 'cloud' && cloudEng) {
        const res = await queryCloudEngine(cloudEng, currentFen);
        bestMove = res.lines[0]?.uciMoves[0] ?? null;
      }
      if (!bestMove && localEng && window.shamata) {
        const res = await window.shamata.requestHintMove({
          enginePath: localEng.path,
          fen: currentFen,
          movetimeMs: 550,
        });
        bestMove = res.bestMove;
      } else if (!bestMove && cloudEng) {
        const res = await queryCloudEngine(cloudEng, currentFen);
        bestMove = res.lines[0]?.uciMoves[0] ?? null;
      }

      if (bestMove && bestMove.length >= 4) {
        setHintArrow({
          from: bestMove.slice(0, 2),
          to: bestMove.slice(2, 4),
          color: '#5EC2B7',
          opacity: 0.9,
          width: 15,
        });
      }
    } finally {
      setHintLoading(false);
    }
  }, [
    engineConfigs,
    cloudEngines,
    playSession?.active,
    playSession?.status,
    playSession?.rated,
    playSession?.engineId,
    playSession?.engineKind,
    currentFen,
    hintLoading,
    lang,
    showToast,
  ]);

  const handleSwitchToPostMortem = useCallback(() => {
    cancelAllPlayRequests();
    activePlaySessionIdRef.current = null;
    setHintArrow(null);
    setPlaySession(null);
    if (engineMatchRef.current?.status === 'running') {
      stopActiveEngineMatchNow();
    }
    setIsAnalyzing(true);
    applyWorkspacePreset('studio');
  }, [applyWorkspacePreset, cancelAllPlayRequests, stopActiveEngineMatchNow]);

  /* Player Rating Modal Handlers */
  const handleCalibrateStartingElo = useCallback(
    (newInitialElo: number) => {
      const reset = createInitialRatingLedger(newInitialElo);
      ratingLedgerRef.current = reset;
      setRatingLedger(reset);
      try {
        localStorage.setItem(STORAGE_KEYS.RATING_LEDGER, JSON.stringify(reset));
      } catch {
        // ignore
      }
      if (userProfile.syncSparringElo !== false) {
        const nextProf = { ...userProfile, elo: String(reset.currentElo) };
        setUserProfile(nextProf);
        localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(nextProf));
      }
      showToast(
        lang === 'nl'
          ? `Start-Elo ingesteld op ${reset.currentElo}.`
          : `Starting Elo calibrated to ${reset.currentElo}.`,
        'success'
      );
    },
    [userProfile, lang, showToast]
  );

  const handleResetRatingHistory = useCallback(
    (startingElo: number) => {
      const reset = createInitialRatingLedger(startingElo);
      ratingLedgerRef.current = reset;
      setRatingLedger(reset);
      try {
        localStorage.setItem(STORAGE_KEYS.RATING_LEDGER, JSON.stringify(reset));
      } catch {
        // ignore
      }
      if (userProfile.syncSparringElo !== false) {
        const nextProf = { ...userProfile, elo: String(reset.currentElo) };
        setUserProfile(nextProf);
        localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(nextProf));
      }
      showToast(
        lang === 'nl'
          ? `Ratinggeschiedenis gereset naar ${reset.currentElo} Elo.`
          : `Rating history reset to ${reset.currentElo} Elo.`,
        'info'
      );
    },
    [userProfile, lang, showToast]
  );

  const handleToggleSyncProfileElo = useCallback((enabled: boolean) => {
    setUserProfile((prev) => {
      const next = {
        ...prev,
        syncSparringElo: enabled,
        ...(enabled ? { elo: String(ratingLedgerRef.current.currentElo) } : {}),
      };
      try {
        localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  /* Engine Match Studio Runner */
  const handleStartEngineMatch = useCallback(
    (config: EngineMatchConfig) => {
      if (!window.shamata) return;
      const engA = engineConfigsRef.current.find((e) => e.id === config.contenderA.engineId);
      const engB = engineConfigsRef.current.find((e) => e.id === config.contenderB.engineId);
      if (!engA || !engB) {
        showToast(
          lang === 'nl'
            ? 'Selecteer geldige lokale UCI-engines voor Contender A en B.'
            : 'Select valid local UCI engines for Contender A and B.',
          'error'
        );
        return;
      }

      transitionStudioMode(
        'engine_match',
        () => {
          const runId = ++engineMatchRunIdRef.current;
          const matchId = `match_${Date.now().toString(36)}`;
          const initClockMs = Math.max(5000, Math.round(config.clockInitialSec * 1000));
          const incMs = Math.max(0, Math.round(config.clockIncrementSec * 1000));

          const initialMatchState: EngineMatchState = {
            matchId,
            status: 'running',
            pauseAfterCurrentGame: false,
            config,
            currentGameNumber: 1,
            currentWhiteContender: 'A',
            pairedOpeningFen: INITIAL_FEN,
            pairedOpeningMovesUci: [],
            pairedOpeningMovesSan: [],
            games: [],
            telemetry: {
              thinkingContender: 'A',
              depth: 0,
              nps: 0,
              evalWhiteCp: null,
              lastMoveSan: '',
              whiteTimeMs: initClockMs,
              blackTimeMs: initClockMs,
            },
            startedAt: Date.now(),
          };
          engineMatchRef.current = initialMatchState;
          setEngineMatch(initialMatchState);

          void (async () => {
            let pairedOpening = {
              finalFen:
                config.openingMode === 'current' && config.customStartFen
                  ? config.customStartFen
                  : INITIAL_FEN,
              uciMoves: [] as string[],
              sanMoves: [] as string[],
            };

            try {
              for (let gameNum = 1; gameNum <= config.totalGames; gameNum++) {
                if (engineMatchRunIdRef.current !== runId) break;

                const whiteContender: 'A' | 'B' =
                  config.swapColors && gameNum % 2 === 0 ? 'B' : 'A';
                const whiteSpec =
                  whiteContender === 'A' ? config.contenderA : config.contenderB;
                const blackSpec =
                  whiteContender === 'A' ? config.contenderB : config.contenderA;
                const whiteLabel = formatContenderDisplayLabel(whiteSpec);
                const blackLabel = formatContenderDisplayLabel(blackSpec);

                // Sample new paired opening on game 1 or odd games (or every game if colors don't swap)
                if (gameNum === 1 || !config.swapColors || gameNum % 2 === 1) {
                  if (config.openingMode === 'book' && window.shamata?.bookQueryPosition) {
                    pairedOpening = await samplePairedBookOpening(
                      INITIAL_FEN,
                      config.bookDepthPlies,
                      (f) => window.shamata!.bookQueryPosition(f)
                    );
                  } else if (config.openingMode === 'current' && config.customStartFen) {
                    pairedOpening = {
                      finalFen: config.customStartFen,
                      uciMoves: [],
                      sanMoves: [],
                    };
                  } else {
                    pairedOpening = {
                      finalFen: INITIAL_FEN,
                      uciMoves: [],
                      sanMoves: [],
                    };
                  }
                }

                if (engineMatchRunIdRef.current !== runId) break;

                const baseFen =
                  config.openingMode === 'current' && config.customStartFen
                    ? config.customStartFen
                    : INITIAL_FEN;

                let gameTree = createEmptyGameTree(baseFen, {
                  Event: 'Shamata Engine Match',
                  Site: userProfile.defaultSite || 'Local Studio',
                  Date: formatTodayPgnDate(),
                  Round: String(gameNum),
                  White: whiteLabel,
                  Black: blackLabel,
                  ...(whiteSpec.eloLimit ? { WhiteElo: String(whiteSpec.eloLimit) } : {}),
                  ...(blackSpec.eloLimit ? { BlackElo: String(blackSpec.eloLimit) } : {}),
                  Result: '*',
                });

                if (pairedOpening.uciMoves.length > 0) {
                  gameTree = appendUciLineToTree(
                    gameTree,
                    gameTree.rootId,
                    pairedOpening.uciMoves,
                    'Paired Polyglot Book'
                  );
                  gameTree = stepToEnd(gameTree);
                }

                setTree(gameTree);

                let whiteTimeMs = initClockMs;
                let blackTimeMs = initClockMs;
                const gameStartedAt = Date.now();
                const evalHistoryWhiteCp: Array<number | null> = [];
                let resultPgn: '1-0' | '0-1' | '1/2-1/2' = '1/2-1/2';
                let winnerContender: 'A' | 'B' | 'draw' = 'draw';
                let terminationReason = 'Draw';
                let firstMoveA = true;
                let firstMoveB = true;

                setEngineMatch((prev) =>
                  prev && prev.matchId === matchId
                    ? {
                        ...prev,
                        currentGameNumber: gameNum,
                        currentWhiteContender: whiteContender,
                        pairedOpeningFen: pairedOpening.finalFen,
                        pairedOpeningMovesUci: pairedOpening.uciMoves,
                        pairedOpeningMovesSan: pairedOpening.sanMoves,
                        telemetry: {
                          thinkingContender:
                            getTurnFromFen(pairedOpening.finalFen) === 'w'
                              ? whiteContender
                              : whiteContender === 'A'
                                ? 'B'
                                : 'A',
                          depth: 0,
                          nps: 0,
                          evalWhiteCp: null,
                          lastMoveSan:
                            pairedOpening.sanMoves[pairedOpening.sanMoves.length - 1] || '',
                          whiteTimeMs,
                          blackTimeMs,
                        },
                      }
                    : prev
                );

                // Game Move Loop
                for (let safetyPly = 0; safetyPly < 420; safetyPly++) {
                  if (engineMatchRunIdRef.current !== runId) break;

                  const mainline = getMainlineNodes(gameTree);
                  const latestNode = mainline[mainline.length - 1];
                  const fenHistory = mainline.map((n) => n.fen);
                  const endEval = evaluateGameEnd(fenHistory, langRef.current);
                  if (endEval.isOver && endEval.resultPgn && endEval.reason) {
                    resultPgn = endEval.resultPgn as '1-0' | '0-1' | '1/2-1/2';
                    terminationReason = endEval.reason;
                    winnerContender =
                      resultPgn === '1-0'
                        ? whiteContender
                        : resultPgn === '0-1'
                          ? whiteContender === 'A'
                            ? 'B'
                            : 'A'
                          : 'draw';
                    break;
                  }

                  const adj = checkMatchAdjudication(
                    evalHistoryWhiteCp,
                    mainline.length - 1,
                    {
                      adjudicateDraw: config.adjudicateDraw,
                      adjudicateResign: config.adjudicateResign,
                    }
                  );
                  if (adj.adjudicated && adj.result && adj.reason) {
                    resultPgn = adj.result;
                    terminationReason = adj.reason;
                    winnerContender =
                      resultPgn === '1-0'
                        ? whiteContender
                        : resultPgn === '0-1'
                          ? whiteContender === 'A'
                            ? 'B'
                            : 'A'
                          : 'draw';
                    break;
                  }

                  const turn = getTurnFromFen(latestNode.fen);
                  const activeContender: 'A' | 'B' =
                    turn === 'w' ? whiteContender : whiteContender === 'A' ? 'B' : 'A';
                  const activeSpec =
                    activeContender === 'A' ? config.contenderA : config.contenderB;
                  const activeEng = activeContender === 'A' ? engA : engB;
                  const workerSlot = activeContender === 'A' ? 'match_a' : 'match_b';
                  const isNewForWorker =
                    activeContender === 'A' ? firstMoveA : firstMoveB;
                  if (activeContender === 'A') firstMoveA = false;
                  else firstMoveB = false;

                  setEngineMatch((prev) =>
                    prev && prev.matchId === matchId
                      ? {
                          ...prev,
                          telemetry: {
                            ...prev.telemetry,
                            thinkingContender: activeContender,
                            whiteTimeMs,
                            blackTimeMs,
                          },
                        }
                      : prev
                  );

                  const customOpts: Record<string, string | number | boolean> = {
                    ...(activeEng.customOptions || {}),
                  };
                  if (activeSpec.stylePreset) {
                    customOpts.Style = activeSpec.stylePreset;
                  }

                  const uciMoves = mainline.slice(1).map((n) => n.uci);
                  const res = await window.shamata!.playEngineMove({
                    workerSlot,
                    sessionId: `${matchId}_g${gameNum}_${activeContender}`,
                    engineId: activeEng.id,
                    enginePath: activeEng.path,
                    startFen: baseFen,
                    uciMoves,
                    fen: latestNode.fen,
                    movetimeMs: config.movetimeMs,
                    clock:
                      config.timeMode === 'clock'
                        ? {
                            wtimeMs: whiteTimeMs,
                            btimeMs: blackTimeMs,
                            wincMs: incMs,
                            bincMs: incMs,
                          }
                        : null,
                    threads: config.equalizeHardware ? config.sharedThreads : activeEng.threads,
                    hash: config.equalizeHardware ? config.sharedHashMb : activeEng.hash,
                    syzygyPath: activeEng.syzygyPath,
                    eloLimit: activeSpec.eloLimit,
                    customOptions: customOpts,
                    isNewGame: isNewForWorker,
                  });

                  if (engineMatchRunIdRef.current !== runId || res.canceled) break;

                  const spentMs = Math.max(10, res.elapsedMs ?? 200);
                  if (config.timeMode === 'clock') {
                    if (turn === 'w') {
                      whiteTimeMs -= spentMs;
                      if (whiteTimeMs <= 0) {
                        whiteTimeMs = 0;
                        resultPgn = '0-1';
                        winnerContender = whiteContender === 'A' ? 'B' : 'A';
                        terminationReason = 'Wit door de vlag (0-1)';
                        break;
                      }
                      whiteTimeMs += incMs;
                    } else {
                      blackTimeMs -= spentMs;
                      if (blackTimeMs <= 0) {
                        blackTimeMs = 0;
                        resultPgn = '1-0';
                        winnerContender = whiteContender;
                        terminationReason = 'Zwart door de vlag (1-0)';
                        break;
                      }
                      blackTimeMs += incMs;
                    }
                  }

                  if (!res.bestMove) {
                    resultPgn = turn === 'w' ? '0-1' : '1-0';
                    winnerContender =
                      resultPgn === '1-0'
                        ? whiteContender
                        : whiteContender === 'A'
                          ? 'B'
                          : 'A';
                    terminationReason = res.error || 'Engine gaf geen zet terug';
                    break;
                  }

                  const played = playUciOnFen(latestNode.fen, res.bestMove);
                  if (!played) {
                    resultPgn = turn === 'w' ? '0-1' : '1-0';
                    winnerContender =
                      resultPgn === '1-0'
                        ? whiteContender
                        : whiteContender === 'A'
                          ? 'B'
                          : 'A';
                    terminationReason = `Illegale zet (${res.bestMove})`;
                    break;
                  }

                  const promoRole =
                    res.bestMove.length === 5
                      ? (({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const)[
                          res.bestMove[4] as 'q' | 'r' | 'b' | 'n'
                        ])
                      : undefined;

                  const evalWhiteCp = normalizedScoreToWhiteCp(res.scoreCp, res.scoreMate);
                  evalHistoryWhiteCp.push(evalWhiteCp);

                  const added = addMoveAtNode(
                    gameTree,
                    latestNode.id,
                    played.from,
                    played.to,
                    promoRole
                  );
                  if (!added) break;
                  gameTree = added;
                  const newNodeId = gameTree.currentNodeId;
                  gameTree = updateNodeEvaluation(
                    gameTree,
                    newNodeId,
                    res.scoreCp,
                    res.scoreMate
                  );
                  const evalComment = [
                    evalWhiteCp !== null ? `${(evalWhiteCp / 100).toFixed(2)}` : null,
                    res.depth ? `d${res.depth}` : null,
                    `${(spentMs / 1000).toFixed(1)}s`,
                  ]
                    .filter(Boolean)
                    .join('/');
                  gameTree = setNodeComment(gameTree, newNodeId, evalComment);

                  playChessSound(getSoundKindForSan(played.san), soundEnabled);
                  setTree(gameTree);

                  setEngineMatch((prev) =>
                    prev && prev.matchId === matchId
                      ? {
                          ...prev,
                          telemetry: {
                            thinkingContender: activeContender === 'A' ? 'B' : 'A',
                            depth: res.depth ?? 0,
                            nps: res.nps ?? 0,
                            evalWhiteCp,
                            lastMoveSan: played.san,
                            whiteTimeMs,
                            blackTimeMs,
                          },
                        }
                      : prev
                  );
                }

                if (engineMatchRunIdRef.current !== runId) break;

                gameTree = updateGameHeaders(gameTree, { Result: resultPgn });
                setTree(gameTree);
                playChessSound('gameEnd', soundEnabled);

                const finalMainline = getMainlineNodes(gameTree);
                const detOp = detectOpeningForFenSequence(finalMainline.map((n) => n.fen));
                if (detOp) {
                  gameTree = updateGameHeaders(gameTree, {
                    ECO: detOp.eco,
                    Opening: detOp.name,
                  });
                  setTree(gameTree);
                }

                const gameRecord: EngineMatchGameRecord = {
                  gameNumber: gameNum,
                  whiteContender,
                  whiteName: whiteLabel,
                  blackName: blackLabel,
                  result: resultPgn,
                  winnerContender,
                  terminationReason,
                  openingSummary: detOp ? `${detOp.eco} ${detOp.name}` : config.openingMode,
                  plies: Math.max(0, finalMainline.length - 1),
                  durationMs: Date.now() - gameStartedAt,
                  pgn: exportTreeToPgn(gameTree),
                };

                let shouldStopAfterThis = false;
                setEngineMatch((prev) => {
                  if (!prev || prev.matchId !== matchId) return prev;
                  shouldStopAfterThis = prev.pauseAfterCurrentGame;
                  const nextState: EngineMatchState = {
                    ...prev,
                    games: [...prev.games, gameRecord],
                  };
                  engineMatchRef.current = nextState;
                  return nextState;
                });

                if (shouldStopAfterThis || engineMatchRef.current?.pauseAfterCurrentGame) {
                  break;
                }
                if (config.sprt?.enabled && engineMatchRef.current) {
                  const sprt = computeSprtStatus(
                    engineMatchRef.current.games,
                    config.sprt,
                    config.swapColors
                  );
                  if (sprt.status !== 'running') {
                    break;
                  }
                }
              }
            } finally {
              window.shamata?.disposePlayEngine('match_a');
              window.shamata?.disposePlayEngine('match_b');
              if (engineMatchRunIdRef.current === runId) {
                setEngineMatch((prev) => {
                  if (!prev || prev.matchId !== matchId) return prev;
                  const sprtDone =
                    Boolean(prev.config.sprt?.enabled) &&
                    computeSprtStatus(prev.games, prev.config.sprt!, prev.config.swapColors).status !==
                      'running';
                  const isComplete = prev.games.length >= prev.config.totalGames || sprtDone;
                  const next: EngineMatchState = {
                    ...prev,
                    status: isComplete ? 'finished' : 'stopped',
                    telemetry: { ...prev.telemetry, thinkingContender: null },
                  };
                  engineMatchRef.current = next;
                  return next;
                });
                showToast(
                  langRef.current === 'nl'
                    ? 'Engine Match afgerond — bekijk scorebord of exporteer PGN/PDF.'
                    : 'Engine Match completed — review scoreboard or export PGN/PDF.',
                  'success'
                );
              }
            }
          })();
        }
      );
    },
    [userProfile.defaultSite, soundEnabled, lang, showToast, transitionStudioMode]
  );

  const handleTogglePauseMatchAfterGame = useCallback(() => {
    setEngineMatch((prev) => {
      if (!prev) return null;
      const next = { ...prev, pauseAfterCurrentGame: !prev.pauseAfterCurrentGame };
      engineMatchRef.current = next;
      return next;
    });
  }, []);

  const handleStopEngineMatch = useCallback(() => {
    stopActiveEngineMatchNow();
    showToast(
      lang === 'nl' ? 'Engine Match afgebroken.' : 'Engine Match aborted.',
      'info'
    );
  }, [stopActiveEngineMatchNow, lang, showToast]);

  const handleExitEngineMatchToSetup = useCallback(() => {
    stopActiveEngineMatchNow();
    setEngineMatch(null);
  }, [stopActiveEngineMatchNow]);

  const handleSelectMatchGame = useCallback(
    (game: EngineMatchGameRecord) => {
      const imported = importPgnToTree(game.pgn);
      if (imported) {
        setTree(stepToEnd(imported));
      }
    },
    []
  );

  const handleExportMatchPgn = useCallback(async () => {
    if (!engineMatch || engineMatch.games.length === 0 || !window.shamata) return;
    const pgn = exportEngineMatchPgn(engineMatch);
    const slugA = sanitizePgnFilenamePart(engineMatch.config.contenderA.name, 'engineA');
    const slugB = sanitizePgnFilenamePart(engineMatch.config.contenderB.name, 'engineB');
    const res = await window.shamata.savePgnFile({
      defaultName: `match-${slugA}-vs-${slugB}.pgn`,
      content: pgn,
    });
    if (res.saved) {
      showToast(
        lang === 'nl'
          ? `${engineMatch.games.length} matchpartijen opgeslagen als .PGN.`
          : `Exported ${engineMatch.games.length} match games as .PGN.`,
        'success'
      );
    } else if (!res.canceled && res.error) {
      showToast(
        lang === 'nl' ? `Opslaan mislukt: ${res.error}` : `Save failed: ${res.error}`,
        'error'
      );
    }
  }, [engineMatch, lang, showToast]);

  const handleExportMatchPdf = useCallback(async () => {
    if (!engineMatch || engineMatch.games.length === 0 || !window.shamata?.exportPdf) return;
    const htmlContent = buildEngineMatchPdfHtml(engineMatch, lang, { userProfile });
    const slugA = sanitizePgnFilenamePart(engineMatch.config.contenderA.name, 'engineA');
    const slugB = sanitizePgnFilenamePart(engineMatch.config.contenderB.name, 'engineB');
    const res = await window.shamata.exportPdf({
      defaultName: `match-report-${slugA}-vs-${slugB}.pdf`,
      htmlContent,
    });
    if (res.saved) {
      showToast(
        lang === 'nl'
          ? 'Engine Match PDF-rapport geëxporteerd.'
          : 'Engine Match PDF report exported.',
        'success'
      );
    } else if (!res.canceled && res.error) {
      showToast(
        lang === 'nl' ? `PDF-export mislukt: ${res.error}` : `PDF export failed: ${res.error}`,
        'error'
      );
    }
  }, [engineMatch, userProfile, lang, showToast]);

  /* Lichess Bot Studio Frontend Handlers */
  const handleSelectLichessLiveGame = useCallback((game: LichessLiveGameState) => {
    setSelectedLichessLiveGameId(game.gameId);
    lastSyncedLichessMovesKeyRef.current = '';
  }, []);

  const handleOpenLichessCompletedInAnalysis = useCallback(
    (game: LichessCompletedGameRecord) => {
      transitionStudioMode('analysis', () => {
        const imported = importPgnToTree(game.pgn);
        if (imported) {
          setFlipped(game.botColor === 'b');
          setTree(stepToEnd(imported));
          setIsAnalyzing(true);
          applyWorkspacePreset('analysis');
          showToast(
            lang === 'nl'
              ? `Lichess Bot-partij tegen @${game.opponentName} geopend in Analyse.`
              : `Opened Lichess Bot game vs @${game.opponentName} in Analysis.`,
            'success'
          );
        }
      });
    },
    [transitionStudioMode, applyWorkspacePreset, lang, showToast]
  );

  const handleExportLichessCompletedPgn = useCallback(
    async (game: LichessCompletedGameRecord) => {
      if (!window.shamata) return;
      const oppSlug = sanitizePgnFilenamePart(game.opponentName, 'opponent');
      const res = await window.shamata.savePgnFile({
        defaultName: `lichess-bot-vs-${oppSlug}-${game.gameId}.pgn`,
        content: game.pgn,
      });
      if (res.saved) {
        showToast(
          lang === 'nl' ? 'Bot-partij opgeslagen als .PGN.' : 'Bot game saved as .PGN.',
          'success'
        );
      } else if (!res.canceled && res.error) {
        showToast(res.error, 'error');
      }
    },
    [lang, showToast]
  );

  const handleLichessSaveToken = useCallback(async (token: string) => {
    if (!window.shamata?.lichessBotSaveToken) {
      return {
        ok: false,
        error: langRef.current === 'nl' ? 'Electron IPC niet beschikbaar.' : 'Electron IPC unavailable.',
      };
    }
    const res = await window.shamata.lichessBotSaveToken(token);
    const snap = await window.shamata.lichessBotGetSnapshot();
    if (snap) setLichessBotSnapshot(snap);
    return { ok: res.ok, error: res.error };
  }, []);

  const handleLichessClearToken = useCallback(async () => {
    const snap = await window.shamata?.lichessBotClearToken();
    if (snap) setLichessBotSnapshot(snap);
  }, []);

  const handleLichessRefreshAccount = useCallback(async () => {
    await window.shamata?.lichessBotVerifyAccount();
    const snap = await window.shamata?.lichessBotGetSnapshot();
    if (snap) setLichessBotSnapshot(snap);
  }, []);

  const handleLichessUpgradeAccount = useCallback(async () => {
    if (!window.shamata?.lichessBotUpgradeAccount) {
      return {
        ok: false,
        error: langRef.current === 'nl' ? 'Electron IPC niet beschikbaar.' : 'Electron IPC unavailable.',
      };
    }
    const res = await window.shamata.lichessBotUpgradeAccount();
    const snap = await window.shamata.lichessBotGetSnapshot();
    if (snap) setLichessBotSnapshot(snap);
    return { ok: res.ok, error: res.error };
  }, []);

  const handleLichessUpdateConfig = useCallback(async (patch: Partial<LichessBotConfig>) => {
    const snap = await window.shamata?.lichessBotUpdateConfig(patch);
    if (snap) setLichessBotSnapshot(snap);
  }, []);

  const handleLichessConnect = useCallback(async () => {
    if (!window.shamata?.lichessBotConnect) {
      return {
        ok: false,
        error: langRef.current === 'nl' ? 'Electron IPC niet beschikbaar.' : 'Electron IPC unavailable.',
      };
    }
    return window.shamata.lichessBotConnect();
  }, []);

  const handleLichessDisconnect = useCallback(async () => {
    const snap = await window.shamata?.lichessBotDisconnect();
    if (snap) setLichessBotSnapshot(snap);
  }, []);

  const handleLichessTogglePauseChallenges = useCallback(async (paused: boolean) => {
    const snap = await window.shamata?.lichessBotSetPauseChallenges(paused);
    if (snap) setLichessBotSnapshot(snap);
  }, []);

  const handleLichessRespondChallenge = useCallback(
    async (challengeId: string, accept: boolean) => {
      await window.shamata?.lichessBotRespondChallenge({ challengeId, accept });
    },
    []
  );

  const handleLichessCreateChallenge = useCallback(
    async (payload: {
      username: string;
      rated: boolean;
      clockLimitSec: number;
      clockIncrementSec: number;
      color: 'random' | 'white' | 'black';
    }) => {
      if (!window.shamata?.lichessBotCreateChallenge) {
        return {
          ok: false,
          error: langRef.current === 'nl' ? 'Electron IPC niet beschikbaar.' : 'Electron IPC unavailable.',
        };
      }
      return window.shamata.lichessBotCreateChallenge(payload);
    },
    []
  );

  const handleLichessChallengeAi = useCallback(
    async (payload: {
      level: number;
      clockLimitSec: number;
      clockIncrementSec: number;
      color: 'random' | 'white' | 'black';
    }) => {
      if (!window.shamata?.lichessBotChallengeAi) {
        return {
          ok: false,
          error: langRef.current === 'nl' ? 'Electron IPC niet beschikbaar.' : 'Electron IPC unavailable.',
        };
      }
      return window.shamata.lichessBotChallengeAi(payload);
    },
    []
  );

  const handleLichessAbortOrResign = useCallback(async (gameId: string) => {
    await window.shamata?.lichessBotAbortOrResign(gameId);
  }, []);

  const handleLichessSendChat = useCallback(async (gameId: string, text: string) => {
    await window.shamata?.lichessBotSendChat({ gameId, text });
  }, []);

  const handleLichessClearLogs = useCallback(async () => {
    const snap = await window.shamata?.lichessBotClearLogs();
    if (snap) setLichessBotSnapshot(snap);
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
        lang === 'nl'
          ? 'Spelersprofiel opgeslagen.'
          : 'Player profile saved.',
        'success'
      );
    },
    [lang, showToast]
  );

  /* Command Palette Registry (Ctrl+K) */
  const studioCommands: StudioCommand[] = useMemo(() => {
    const isNl = lang === 'nl';
    const catWorkspace = isNl ? 'Werkbank' : 'Workspace';
    const catAnalysis = isNl ? 'Analyse' : 'Analysis';
    const catBoard = isNl ? 'Bord' : 'Board';
    const catFile = isNl ? 'Bestand' : 'File';
    const catStyle = isNl ? 'Stijl' : 'Appearance';
    const catHelp = isNl ? 'Help & Taal' : 'Help & Language';

    return [
      {
        id: 'opponent_prep',
        label: isNl ? 'Tegenstander Scouting Dossier openen...' : 'Open Opponent Scouting Dossier...',
        category: catAnalysis,
        keywords: 'opponent scouting prep profile tegenstander toernooi',
        action: () => setShowOpponentPrepModal(true),
      },
      {
        id: 'open_db_browser',
        label: isNl ? 'Database Browser openen (Filter, Sorteer & Preview)' : 'Open Database Browser (Filter, Sort & Preview)',
        category: catFile,
        shortcut: 'Ctrl+D',
        keywords: 'database db browser search filter games pgn',
        action: () => {
          setDbBrowserScope('all');
          setShowDatabaseBrowser(true);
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
        label: isNl ? 'Werkbank: Diepe Analyse' : 'Workspace: Deep Analysis',
        category: catWorkspace,
        keywords: 'analyse analysis multi engine stockfish leela',
        action: () => transitionStudioMode('analysis', () => applyWorkspacePreset('analysis')),
      },
      {
        id: 'preset_studio',
        label: t(lang, 'presetStudio'),
        category: catWorkspace,
        keywords: 'shamata studio broadcast commentaar story sharpness',
        action: () => transitionStudioMode('analysis', () => applyWorkspacePreset('studio')),
      },
      {
        id: 'preset_focus',
        label: isNl
          ? 'Werkbank: Focus Studio (Groot Bord)'
          : 'Workspace: Focus Studio (Large Board)',
        category: catWorkspace,
        keywords: 'focus minimal board bord',
        action: () => transitionStudioMode('analysis', () => applyWorkspacePreset('focus')),
      },
      {
        id: 'preset_prep',
        label: isNl
          ? 'Werkbank: Openingen, Database & Repertoire'
          : 'Workspace: Openings, Database & Repertoire',
        category: catWorkspace,
        keywords: 'openingen openings db masters repertoire',
        action: () => transitionStudioMode('analysis', () => applyWorkspacePreset('preparation')),
      },
      {
        id: 'preset_play',
        label: isNl
          ? 'Werkbank: Spelen, Adaptief Sparren & Engine Match'
          : 'Workspace: Play, Adaptive Sparring & Engine Match',
        category: catWorkspace,
        keywords: 'spelen sparren play spar clock klok game engine match',
        action: () => transitionStudioMode('sparring', () => applyWorkspacePreset('play')),
      },
      {
        id: 'preset_lichess_bot',
        label: isNl
          ? 'Werkbank: Lichess Bot Studio (Online Bot Cockpit)'
          : 'Workspace: Lichess Bot Studio (Online Bot Cockpit)',
        category: catWorkspace,
        keywords: 'lichess bot online challenge stream api cockpit',
        action: () => transitionStudioMode('lichess_bot', () => applyWorkspacePreset('lichess-bot')),
      },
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
        label: isNl ? 'Interface-thema: Lichte Studio (Perkament)' : 'Interface Theme: Light Studio (Warm Parchment)',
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
        label: isNl ? 'Interface-thema: Donkere Studio (Leisteen)' : 'Interface Theme: Dark Studio (Warm Slate)',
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
        action: () => setShowRepertoireStudioModal(true),
      },
      {
        id: 'open_database_browser',
        label: isNl ? 'Open Database Browser' : 'Open Database Browser',
        category: catAnalysis,
        shortcut: 'Ctrl+D',
        keywords: 'database pgn games search',
        action: () => setShowDatabaseBrowser(true),
      },
      {
        id: 'open_download_hub',
        label: isNl ? 'Open Download Hub (PGN, Boeken, Engines)' : 'Open Download Hub (PGN, Books, Engines)',
        category: catFile,
        keywords: 'download hub polyglot engine pgn twic',
        action: () => setShowDownloadHubModal(true),
      },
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
        action: () => setShowOpponentPrepModal(true),
      },
      {
        id: 'open_horizon_modal',
        label: isNl ? 'Open Horizon Minimax Verkenner' : 'Open Horizon Minimax Explorer',
        category: catAnalysis,
        keywords: 'horizon minimax tree search',
        action: () => setShowHorizonModal(true),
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
    ];
  }, [
    lang,
    handleChangeLanguage,
    applyWorkspacePreset,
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
  ]);

  const contextValue: StudioContextValue = {
    lang,
    tree,
    currentFen,
    analysisFen,
    flipped,
    pieceSet,
    boardTheme,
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
      const promoMap: Record<string, PieceRole> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
      handleBoardMove(from, to, promoMap[uci[4]?.toLowerCase() ?? '']);
    },
    handleSparFromCurrentPosition,
    handleRunHorizonExplore,
    handleChangePieceSet,
    handleChangeBoardTheme,
    boardTexture: customTheme.texture ?? 'none',
    boardTextureIntensity: customTheme.textureIntensity ?? 65,
    boardFrameStyle: customTheme.frameStyle ?? 'classic',
    coordsPlacement: customTheme.coordsPlacement ?? 'inside',
    pieceScale: customTheme.pieceScale ?? 88,
    pieceShadow: customTheme.pieceShadow ?? 'soft',
    legalMoveStyle: customTheme.legalMoveStyle ?? 'dots',
    selectedColor: customTheme.selectedColor ?? '#C99A5B',
    checkColor: customTheme.checkColor ?? '#D2443C',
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
    handleSparFromNode: (nodeId) => {
      transitionStudioMode('sparring', () => {
        setTree((t) => navigateToNode(t, nodeId));
        applyWorkspacePreset('play');
        showToast(
          lang === 'nl'
            ? 'Stelling geladen in Play & Spar — start direct vanaf deze zet.'
            : 'Position loaded in Play & Spar — start directly from this move.',
          'info'
        );
      });
    },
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
    handleResignPlaySession: () => {
      if (!playSession) return;
      const winner: PieceColor = playSession.playerColor === 'w' ? 'b' : 'w';
      finalizePlayGame(
        'resigned',
        winner,
        lang === 'nl'
          ? `Opgegeven. ${playSession.engineName} wint (${winner === 'w' ? '1-0' : '0-1'}).`
          : `Resigned. ${playSession.engineName} wins (${winner === 'w' ? '1-0' : '0-1'}).`,
        winner === 'w' ? '1-0' : '0-1'
      );
    },
    handleOfferDraw: () => {
      if (!playSession) return;
      finalizePlayGame(
        'draw',
        'draw',
        lang === 'nl' ? 'Remise overeengekomen (½-½).' : 'Draw agreed (½-½).',
        '1/2-1/2'
      );
    },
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
    if (!dockApiRef.current) return;
    if (showDatabaseBrowser) {
      setShowDatabaseBrowser(false);
      handleOpenPanel('database');
    }
  }, [showDatabaseBrowser, handleOpenPanel]);

  useEffect(() => {
    if (!dockApiRef.current) return;
    if (showHorizonModal) {
      setShowHorizonModal(false);
      handleOpenPanel('horizon');
    }
  }, [showHorizonModal, handleOpenPanel]);

  useEffect(() => {
    if (!dockApiRef.current) return;
    if (showOpponentPrepModal) {
      setShowOpponentPrepModal(false);
      handleOpenPanel('opponentPrep');
    }
  }, [showOpponentPrepModal, handleOpenPanel]);

  useEffect(() => {
    if (!dockApiRef.current) return;
    if (showRepertoireStudioModal) {
      setShowRepertoireStudioModal(false);
      handleOpenPanel('repertoire');
    }
  }, [showRepertoireStudioModal, handleOpenPanel]);

  return (
    <StudioContext.Provider value={contextValue}>
      <EmbeddedDockContext.Provider
        value={{
          renderHorizon: () => (
            <Suspense fallback={null}>
            <HorizonMinimaxModal
              embedded
              lang={lang}
              currentFen={horizonRootFen ?? currentFen}
              hasActiveGameContent={Object.keys(tree.nodes).length > 1}
              pieceSet={pieceSet}
              boardTheme={boardTheme}
              engines={engineConfigs}
              config={horizonConfig}
              running={horizonRunning}
              status={horizonStatus}
              progressStep={horizonProgress.step}
              progressTotal={horizonProgress.total}
              nodesEvaluated={horizonNodesEvaluated}
              branches={horizonBranches}
              onChangeConfig={handleChangeHorizonConfig}
              onStartExplore={(mergeExisting, boostDepth) =>
                void handleStartHorizonExplore(Boolean(mergeExisting), Boolean(boostDepth))
              }
              onStopExplore={handleStopHorizonExplore}
              onJumpToBranch={handleJumpToHorizonBranch}
              onInsertBranchToTree={handleInsertHorizonBranch}
              onUpdateBranchMeta={handleUpdateHorizonBranchMeta}
              onSaveProject={() => void handleSaveHorizonProject()}
              onExportPdf={() => void handleExportHorizonPdf()}
              onOpenProject={() => void handleOpenHorizonProject()}
              onClose={() => {}}
            />
            </Suspense>
          ),
          renderDatabase: () => (
            <Suspense fallback={null}>
            <DatabaseBrowserModal
              embedded
              lang={lang}
              currentBoardFen={currentFen}
              databaseGames={databaseGames}
              dbSources={dbSources}
              dbTotalGames={dbTotalGames}
              dbImportProgress={dbImportProgress}
              lastImportedDb={lastImportedDb}
              pieceSet={pieceSet}
              boardTheme={boardTheme}
              initialScope={dbBrowserScope}
              onClose={() => {}}
              onImportDatabasePgnFile={handleImportDatabasePgnFile}
              onCancelDatabaseImport={handleCancelDatabaseImport}
              onRemoveDatabaseSource={handleRemoveDatabaseSource}
              onLoadGameByIdAtPly={handleLoadDbGameByIdAtPly}
              onSparFromGameByIdAtPly={handleSparFromDbGameByIdAtPly}
              onScoutPlayer={(playerName) => {
                setOpponentPrepInitialPlayer(playerName);
                handleOpenPanel('opponentPrep');
              }}
            />
            </Suspense>
          ),
          renderOpponentPrep: () => (
            <Suspense fallback={null}>
            <OpponentPrepModal
              embedded
              lang={lang}
              currentFen={currentFen}
              initialPlayerName={opponentPrepInitialPlayer}
              userProfile={userProfile}
              onNotifyToast={showToast}
              onClose={() => setOpponentPrepInitialPlayer(undefined)}
              onLoadGameById={(gid) => void handleLoadDbGameByIdAtPly(gid, 0)}
              onSparGameById={(gid) => void handleSparFromDbGameByIdAtPly(gid, 0)}
              onPlaySanFromPosition={(san) => {
                const played = playSanOnFen(currentFen, san);
                if (played) {
                  playChessSound(getSoundKindForSan(played.san), soundEnabled);
                  setTree((t) => addMoveToTree(t, played.from, played.to) ?? t);
                }
              }}
              onOpenHorizonCounterPrep={() => handleOpenPanel('horizon')}
            />
            </Suspense>
          ),
          renderRepertoire: () => (
            <Suspense fallback={null}>
            <RepertoireStudioModal
              embedded
              lang={lang}
              repertoire={repertoire}
              srsStore={srsStore}
              currentTree={tree}
              onClose={() => {}}
              onSaveCurrentTreeAsChapter={handleSaveCurrentTreeToRepertoire}
              onImportPgnChapter={() => void handleImportPgnToRepertoire()}
              onUpdateChapterMeta={handleUpdateRepertoireChapterMeta}
              onUpdateChapterFromCurrentTree={handleUpdateChapterFromCurrentTree}
              onMergePgnIntoChapter={handleMergePgnIntoChapter}
              onDeleteChapter={handleDeleteRepertoireChapter}
              onOpenChapterTreeAtNode={handleOpenChapterTreeAtNode}
              onStartDrill={(chap, mode) => handleStartRepertoireDrill(chap, mode)}
              onStartLineDrill={handleStartRepertoireLineDrill}
              onResetChapterSrs={handleResetChapterSrs}
              onScanNovelties={handleScanRepertoireNovelties}
              onAddDeviationToChapter={handleAddDeviationToRepertoireChapter}
              onLoadDatabaseGameById={(gid) => void handleLoadDbGameByIdAtPly(gid, 0)}
              onExportPgn={(chap) => void handleExportRepertoireChapterPgn(chap)}
              onExportPdf={(chap) => void handleExportRepertoireChapterPdf(chap)}
            />
            </Suspense>
          ),
        }}
      >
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

        {/* Keyboard-First Command Palette (Ctrl+K) */}
        {showCommandPalette && (
          <CommandPaletteModal
            lang={lang}
            commands={studioCommands}
            onClose={() => setShowCommandPalette(false)}
          />
        )}

        {/* Horizon Minimax Studio Modal */}
        {showHorizonModal && (
          <Suspense fallback={null}>
          <HorizonMinimaxModal
            lang={lang}
            currentFen={horizonRootFen ?? currentFen}
            hasActiveGameContent={Object.keys(tree.nodes).length > 1}
            pieceSet={pieceSet}
            boardTheme={boardTheme}
            engines={engineConfigs}
            config={horizonConfig}
            running={horizonRunning}
            status={horizonStatus}
            progressStep={horizonProgress.step}
            progressTotal={horizonProgress.total}
            nodesEvaluated={horizonNodesEvaluated}
            branches={horizonBranches}
            onChangeConfig={handleChangeHorizonConfig}
            onStartExplore={(mergeExisting, boostDepth) =>
              void handleStartHorizonExplore(Boolean(mergeExisting), Boolean(boostDepth))
            }
            onStopExplore={handleStopHorizonExplore}
            onJumpToBranch={handleJumpToHorizonBranch}
            onInsertBranchToTree={handleInsertHorizonBranch}
            onUpdateBranchMeta={handleUpdateHorizonBranchMeta}
            onSaveProject={() => void handleSaveHorizonProject()}
            onExportPdf={() => void handleExportHorizonPdf()}
            onOpenProject={() => void handleOpenHorizonProject()}
            onClose={() => setShowHorizonModal(false)}
          />
          </Suspense>
        )}

        {/* Opponent Scouting & Tournament Prep Modal */}
        {showOpponentPrepModal && (
          <Suspense fallback={null}>
          <OpponentPrepModal
            lang={lang}
            currentFen={currentFen}
            initialPlayerName={opponentPrepInitialPlayer}
            userProfile={userProfile}
            onNotifyToast={showToast}
            onClose={() => {
              setShowOpponentPrepModal(false);
              setOpponentPrepInitialPlayer(undefined);
            }}
            onLoadGameById={(gid) => void handleLoadDbGameByIdAtPly(gid, 0)}
            onSparGameById={(gid) => void handleSparFromDbGameByIdAtPly(gid, 0)}
            onPlaySanFromPosition={(san) => {
              const played = playSanOnFen(currentFen, san);
              if (played) {
                playChessSound(getSoundKindForSan(played.san), soundEnabled);
                setTree((t) => addMoveToTree(t, played.from, played.to) ?? t);
              }
            }}
            onOpenHorizonCounterPrep={() => setShowHorizonModal(true)}
          />
          </Suspense>
        )}

        {/* Grandmaster Repertoire Studio Modal */}
        {showRepertoireStudioModal && (
          <Suspense fallback={null}>
          <RepertoireStudioModal
            lang={lang}
            repertoire={repertoire}
            srsStore={srsStore}
            currentTree={tree}
            onClose={() => setShowRepertoireStudioModal(false)}
            onSaveCurrentTreeAsChapter={handleSaveCurrentTreeToRepertoire}
            onImportPgnChapter={() => void handleImportPgnToRepertoire()}
            onUpdateChapterMeta={handleUpdateRepertoireChapterMeta}
            onUpdateChapterFromCurrentTree={handleUpdateChapterFromCurrentTree}
            onMergePgnIntoChapter={handleMergePgnIntoChapter}
            onDeleteChapter={handleDeleteRepertoireChapter}
            onOpenChapterTreeAtNode={handleOpenChapterTreeAtNode}
            onStartDrill={(chap, mode) => handleStartRepertoireDrill(chap, mode)}
            onStartLineDrill={handleStartRepertoireLineDrill}
            onResetChapterSrs={handleResetChapterSrs}
            onScanNovelties={handleScanRepertoireNovelties}
            onAddDeviationToChapter={handleAddDeviationToRepertoireChapter}
            onLoadDatabaseGameById={(gid) => void handleLoadDbGameByIdAtPly(gid, 0)}
            onExportPgn={(chap) => void handleExportRepertoireChapterPgn(chap)}
            onExportPdf={(chap) => void handleExportRepertoireChapterPdf(chap)}
          />
          </Suspense>
        )}

        {/* Dedicated UCI Engine Manager & Options Modal */}
        {showEngineManagerModal && (
          <Suspense fallback={null}>
          <EngineManagerModal
            lang={lang}
            engines={engineConfigs}
            cloudEngines={cloudEngines}
            discoveredEngines={discoveredEngines}
            onClose={() => setShowEngineManagerModal(false)}
            onUpdateEngines={setEngineConfigs}
            onUpdateCloudEngines={setCloudEngines}
            onAddEngineExe={handleAddEngineExe}
            onScanEngineDir={handleScanEngineDir}
            onAddDiscoveredEngine={handleAddDiscoveredEngine}
            onProbeEngine={handleProbeEngine}
            onSelectSyzygyDir={handleSelectSyzygyDir}
          />
          </Suspense>
        )}

        {/* Exhaustive Searchable User Guide & Help Manual (F1) */}
        {showHelpManualModal && (
          <Suspense fallback={null}>
          <HelpManualModal
            lang={lang}
            onChangeLanguage={handleChangeLanguage}
            onClose={() => setShowHelpManualModal(false)}
          />
          </Suspense>
        )}

        <WelcomeModal
          open={showWelcomeModal}
          lang={lang}
          uiTheme={uiTheme}
          appVersion={appVersion}
          profile={userProfile}
          onChangeLanguage={handleChangeLanguage}
          onChangeUiTheme={handleChangeUiTheme}
          onSaveProfile={handleSaveUserProfile}
          onClose={() => {
            if (!userProfile.completedOnboarding) {
              handleSaveUserProfile({
                ...userProfile,
                completedOnboarding: true,
                lastSeenVersion: appVersion,
              });
            } else {
              setShowWelcomeModal(false);
            }
          }}
        />

        <UpdateModal
          open={showUpdateModal}
          lang={lang}
          initialInfo={updateInfo}
          onClose={() => setShowUpdateModal(false)}
          onUpdateInfoChange={(next) => setUpdateInfo(next)}
        />

        {/* ChessBase-style Full Database Browser Modal (Ctrl+D) */}
        {showDatabaseBrowser && (
          <Suspense fallback={null}>
          <DatabaseBrowserModal
            lang={lang}
            currentBoardFen={currentFen}
            databaseGames={databaseGames}
            dbSources={dbSources}
            dbTotalGames={dbTotalGames}
            dbImportProgress={dbImportProgress}
            lastImportedDb={lastImportedDb}
            pieceSet={pieceSet}
            boardTheme={boardTheme}
            initialScope={dbBrowserScope}
            onClose={() => setShowDatabaseBrowser(false)}
            onImportDatabasePgnFile={handleImportDatabasePgnFile}
            onCancelDatabaseImport={handleCancelDatabaseImport}
            onRemoveDatabaseSource={handleRemoveDatabaseSource}
            onLoadGameByIdAtPly={handleLoadDbGameByIdAtPly}
            onSparFromGameByIdAtPly={handleSparFromDbGameByIdAtPly}
            onScoutPlayer={(playerName) => {
              setOpponentPrepInitialPlayer(playerName);
              setShowOpponentPrepModal(true);
            }}
          />
          </Suspense>
        )}

        {/* Player Elo & Rating Dossier Modal */}
        {showPlayerRatingModal && (
          <Suspense fallback={null}>
          <PlayerRatingModal
            lang={lang}
            ledger={ratingLedger}
            syncProfileElo={userProfile.syncSparringElo !== false}
            onToggleSyncProfileElo={handleToggleSyncProfileElo}
            onCalibrateStartingElo={handleCalibrateStartingElo}
            onResetRatingHistory={handleResetRatingHistory}
            onClose={() => setShowPlayerRatingModal(false)}
          />
          </Suspense>
        )}

        {/* Mode Transition Confirmation Dialog (Fase C) */}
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

        {/* Interactive Board Setup / Position Editor Modal */}
        {showBoardSetupModal && (
          <Suspense fallback={null}>
          <BoardSetupModal
            lang={lang}
            initialFen={currentFen}
            pieceSet={pieceSet}
            boardTheme={boardTheme}
            onClose={() => setShowBoardSetupModal(false)}
            onApplyToAnalysis={(customFen) => {
              transitionStudioMode('load_game', () => {
                resetAllAnalysisOverlays();
                setReviewSummary(null);
                setMultiPgnList([]);
                setHorizonBranches([]);
                setHorizonRootFen(null);
                setTree(
                  createEmptyGameTree(customFen, {
                    Event: lang === 'nl' ? 'Eigen Stelling' : 'Custom Position',
                  })
                );
                setIsAnalyzing(true);
                applyWorkspacePreset('analysis');
                showToast(
                  lang === 'nl'
                    ? 'Eigen stelling geopend in Analyse-studio.'
                    : 'Custom position opened in Analysis Studio.',
                  'success'
                );
              });
            }}
            onApplyToSparring={(customFen) => {
              transitionStudioMode('sparring', () => {
                const defaultEng = engineConfigs[0] ?? cloudEngines[0];
                const turnColor = getTurnFromFen(customFen);
                applyWorkspacePreset('play');
                if (defaultEng) {
                  startPlayWithExplicitFen(
                    {
                      engineId: defaultEng.id,
                      engineKind: engineConfigs[0] ? 'local' : 'cloud',
                      playerColor: turnColor,
                      startFromCurrentPosition: true,
                      timeControl: { label: '10+5', initialSec: 600, incrementSec: 5 },
                      eloLimit: 1900,
                      enginePace: 'normal',
                    },
                    customFen
                  );
                  showToast(
                    lang === 'nl'
                      ? 'Thematisch sparren gestart vanaf jouw stelling.'
                      : 'Thematic sparring started from your custom position.',
                    'success'
                  );
                } else {
                  setTree(
                    createEmptyGameTree(customFen, {
                      Event: lang === 'nl' ? 'Eigen Stelling' : 'Custom Position',
                    })
                  );
                }
              });
            }}
          />
          </Suspense>
        )}

        {/* Open-Source & Free Chess Resource Download Hub */}
        {showDownloadHubModal && (
          <Suspense fallback={null}>
          <DownloadHubModal
            lang={lang}
            dbSources={dbSources}
            polyglotBooks={polyglotBooks}
            engines={engineConfigs}
            onClose={() => setShowDownloadHubModal(false)}
            onBusyChange={setDownloadHubBusy}
            onLinkSyzygyPath={(syzygyDir) => {
              let linked = 0;
              setEngineConfigs((prev) =>
                prev.map((cfg) => {
                  const supportsSyzygy =
                    !cfg.probedOptions ||
                    cfg.probedOptions.length === 0 ||
                    cfg.probedOptions.some((o) => o.name.toLowerCase() === 'syzygypath');
                  if (!supportsSyzygy) return cfg;
                  linked += 1;
                  return { ...cfg, syzygyPath: syzygyDir };
                })
              );
              if (linked > 0) {
                showToast(
                  lang === 'nl'
                    ? `SyzygyPath gekoppeld aan ${linked} engine(s).`
                    : `Linked SyzygyPath to ${linked} engine(s).`,
                  'success'
                );
              }
              return linked;
            }}
            onOpenDatabaseBrowser={() => {
              setDbBrowserScope('all');
              setShowDatabaseBrowser(true);
            }}
            onActivateBook={() => {
              applyWorkspacePreset('analysis');
              setShowDatabaseBrowser(false);
              showToast(
                lang === 'nl'
                  ? 'Openingsboek beschikbaar in het Analyse-/Boekpaneel.'
                  : 'Opening book is active in the Analysis / Book panel.',
                'info'
              );
            }}
            onUseEngine={(eng) => {
              handleAddDiscoveredEngine(eng);
              applyWorkspacePreset('analysis');
            }}
            onDatabaseImported={(sources, totalAll, title) => {
              setDbSources(sources);
              setDbTotalGames(totalAll);
              setLastImportedDb((prev) => ({
                sourceName: sources[0]?.fileName ?? title,
                seq: (prev?.seq ?? 0) + 1,
              }));
              showToast(
                lang === 'nl'
                  ? `Database "${title}" gedownload en geïmporteerd!`
                  : `Database "${title}" downloaded and imported!`,
                'success'
              );
            }}
            onBooksUpdated={(books, bookName) => {
              setPolyglotBooks(books);
              showToast(
                lang === 'nl'
                  ? `Openingsboek "${bookName}" gekoppeld!`
                  : `Opening book "${bookName}" installed!`,
                'success'
              );
            }}
            onEngineInstalled={(eng) => {
              handleAddDiscoveredEngine(eng);
              showToast(
                lang === 'nl'
                  ? `Engine "${eng.name}" gedownload en geconfigureerd!`
                  : `Engine "${eng.name}" downloaded and configured!`,
                'success'
              );
            }}
          />
          </Suspense>
        )}

        {/* Custom Theme & Piece Color Studio */}
        {showLiveBroadcastsModal && (
          <Suspense fallback={null}>
          <LiveBroadcastsModal
            lang={lang}
            liveBroadcast={liveBroadcast}
            onClose={() => setShowLiveBroadcastsModal(false)}
          />
          </Suspense>
        )}

        {showBroadcastModal && (
          <Suspense fallback={null}>
          <BroadcastAnalysisModal
            lang={lang}
            engines={engineConfigs}
            totalMoves={getMainlineNodes(tree).length}
            isRunning={isReviewRunning}
            progress={reviewProgress}
            report={broadcastReport}
            onStart={handleRunBroadcastAnalysis}
            onCancel={handleCancelBatchReview}
            onJumpToNode={(nodeId) => setTree((t) => navigateToNode(t, nodeId))}
            onShowRefutationArrows={(payload) => {
              setTree((t) => navigateToNode(t, payload.nodeId));
              setRefutationOverlay({ fen: payload.fen, arrows: payload.arrows });
            }}
            onClose={() => setShowBroadcastModal(false)}
          />
          </Suspense>
        )}

        {showThemeStudioModal && (
          <Suspense fallback={null}>
          <ThemeStudioModal
            lang={lang}
            uiTheme={uiTheme}
            boardTheme={boardTheme}
            pieceSet={pieceSet}
            customTheme={customTheme}
            onChangeUiTheme={handleChangeUiTheme}
            onChangeBoardTheme={handleChangeBoardTheme}
            onChangePieceSet={handleChangePieceSet}
            onChangeCustomTheme={setCustomTheme}
            onClose={() => setShowThemeStudioModal(false)}
          />
          </Suspense>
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
