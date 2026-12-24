import {
  DockviewDefaultTab,
  type DockviewTheme,
  type IDockviewPanelHeaderProps,
  type IWatermarkPanelProps,
} from 'dockview';
import { Crown, X } from 'lucide-react';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  computeBatchPositionSharpness,
  type BroadcastAnalysisReport,
  type TimeTroubleRiskInput,
} from '../core/broadcastAnalysis';
import { getPositionFromFen, getTurnFromFen } from '../core/chessRules';
import type { EngineMatchConfig, EngineMatchGameRecord, EngineMatchState } from '../core/engineMatch';
import { extractPgnCommentMeta, getPathNodes, type GameReviewSummary } from '../core/gameTree';
import type { HorizonBranchResult } from '../core/horizonExplorer';
import { t } from '../core/i18n';
import { parseClockToSeconds } from '../core/liveBroadcasts';
import { resolveMoveClassificationFromNode } from '../core/moveClassification';
import type { StrategicTelemetry } from '../core/positionTelemetry';
import type { SrsProgressStore } from '../core/repertoireSrs';
import { isShamataEngineConfig } from '../core/shamataProfiles';
import { computeBoardInteractionState, computeSpoilerLockState, isSrsDrillSpoilerRevealed } from '../core/studioModeGuards';
import type { FirstYourPlanItem, ThinkingSkipTag } from '../core/drill360';
import type { FsrsRating } from '../core/repertoireFsrs';
import type { DiagnosticDimensionId } from '../core/playerDiagnosticReport';
import type { UseEBoardControllerResult } from '../hooks/useEBoardController';
import type { LiveClocksState, LiveShadowSyncStatus } from '../hooks/useLiveBroadcast';
import type { ActiveDrillState } from '../hooks/useRepertoireWorkflow';
import type {
  Drill360SessionState,
  FirstYourPlanSession,
} from '../hooks/useTrainingSession';
import { EBoardActionBar, shouldShowEBoardActionBar } from './eboard/EBoardActionBar';
import { EBoardDockPanel } from './eboard/EBoardDockPanel';
import { EBoardLiveAnnouncer } from './eboard/EBoardLiveAnnouncer';
import { FirstYourPlanBar, FsrsOverrideBar } from './TrainingCards';
import type {
  BoardArrow,
  BoardBarModeId,
  BoardFrameStyleId,
  BoardTextureId,
  BoardThemeId,
  CloudEngineConfig,
  CoordsPlacementId,
  DatabaseGameRecord,
  DatabaseImportProgress,
  DatabaseSourceInfo,
  EngineConfig,
  EngineLiveState,
  GameHeaders,
  GameTree,
  LanguageId,
  LegalMoveStyleId,
  LichessBotConfig,
  LichessBotSnapshot,
  LichessCompletedGameRecord,
  LichessLiveGameState,
  OpeningInfo,
  PieceColor,
  PieceRole,
  PieceSetId,
  PieceShadowId,
  PlayConfig,
  PlaySession,
  PlayerRatingLedger,
  PolyglotBookInfo,
  RepertoireChapter,
  RepertoireNoveltyScanResponse,
  SavedLibraryGame,
  UiThemeId,
} from '../types/chess';
import { ChessBoardPanel } from './ChessBoardPanel';
import { EngineMatchPanel } from './EngineMatchPanel';
import { EvalGraphPanel } from './EvalGraphPanel';
import { LichessBotPanel, type LichessBotSectionId } from './LichessBotPanel';
import {
  MoveTreePanel,
  type MultiPgnEntry,
  type VariationPickerState,
} from './MoveTreePanel';
import { PlaySparPanel } from './PlaySparPanel';
import { PreparationPanel } from './PreparationPanel';
import type { PanelId } from './StudioTopBar';
import {
  UnifiedInsightPanel,
  type UnifiedInsightRouteAlias,
} from './UnifiedInsightPanel';

export const SHAMATA_DOCK_THEME: DockviewTheme = {
  name: 'shamata-warm',
  className: 'dockview-theme-shamata',
  gap: 3,
};

export interface StudioContextValue {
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
  showBoardMoveBadge: boolean;
  handleToggleBoardMoveBadge: () => void;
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
  openPanelIds: ReadonlySet<string>;
  onOpenPanel: (id: PanelId) => void;
  onResetActiveWorkspace: () => void;
  liveClocks: LiveClocksState | null;
  liveShadowSync?: LiveShadowSyncStatus | null;
  onJumpToLiveTip?: () => void;
  focusActive: boolean;
  onExitFocus: () => void;
  boardBarMode: BoardBarModeId;
  handleChangeBoardBarMode: (mode: BoardBarModeId) => void;
  showBoardPlayerStrips: boolean;
  handleToggleBoardPlayerStrips: () => void;
  showBoardTransportBar: boolean;
  handleToggleBoardTransportBar: () => void;
  broadcastPresentationActive: boolean;
  refutationArrows: BoardArrow[];
  refutationSanMoves: string[];
  onClearRefutationArrows: () => void;
  onToggleRefutation: () => void;
  onAddCurrentToRepertoire: () => void;
  bookFens?: Set<string>;
  broadcastReport: BroadcastAnalysisReport | null;
  bestSecondBestGapCp: number | null;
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
  handleRequestDrillHint: (level?: 1 | 2) => void;
  handleOverrideLastFsrsRating: (rating: FsrsRating) => void;
  setFsrsOverridePaused?: (reason: 'hover' | 'focus', paused: boolean) => void;
  eboard: UseEBoardControllerResult;
  firstPlanSession: FirstYourPlanSession | null;
  activeFirstPlanItem: FirstYourPlanItem | null;
  canStartFirstYourPlan: boolean;
  drill360Session: Drill360SessionState | null;
  handleStartFirstYourPlan: (sourceReport?: BroadcastAnalysisReport | null) => void;
  handleFirstPlanSelectTag: (tag: ThinkingSkipTag) => void;
  handleFirstPlanReveal: () => void;
  handleFirstPlanNext: () => void;
  handleStopFirstYourPlan: () => void;
  handleAddActivePlanTo360: () => void;
  handleStart360Drill: (
    count?: number,
    focusDimension?: DiagnosticDimensionId | null
  ) => void;
  handleSubmit360Attempt: (moveUciOrQuietAction: string) => void;
  handleNext360Card: () => void;
  handleStop360Drill: () => void;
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

export const StudioContext = createContext<StudioContextValue | null>(null);

export interface EmbeddedDockRenderers {
  renderHorizon: () => React.ReactNode;
  renderDatabase: () => React.ReactNode;
  renderOpponentPrep: () => React.ReactNode;
  renderRepertoire: () => React.ReactNode;
  renderEBoard?: () => React.ReactNode;
}

export const EmbeddedDockContext = createContext<EmbeddedDockRenderers | null>(null);

function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('StudioContext missing');
  return ctx;
}

const DockBoardPanel: React.FC = () => {
  const s = useStudio();
  const curNode = s.tree.nodes[s.tree.currentNodeId];
  const turn = getTurnFromFen(s.currentFen);
  const isMatchRunning = s.engineMatch?.status === 'running';
  const activeBotGame =
    s.lichessBotSnapshot.activeGames.find(
      (g) =>
        g.gameId === (s.selectedLichessLiveGameId ?? s.lichessBotSnapshot.activeGames[0]?.gameId)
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

  const activeRefutationArrows = useMemo(
    () => (isActivelyPlaying ? [] : s.refutationArrows),
    [isActivelyPlaying, s.refutationArrows]
  );
  const refutationSanMoves = useMemo(
    () => (isActivelyPlaying ? [] : s.refutationSanMoves),
    [isActivelyPlaying, s.refutationSanMoves]
  );
  const effectiveLiveClocks = useMemo<LiveClocksState | null>(() => {
    if (isActivelyPlaying) return null;
    if (s.liveClocks) return s.liveClocks;
    const path = getPathNodes(s.tree, s.tree.currentNodeId);
    let white: string | undefined;
    let black: string | undefined;
    for (const node of path) {
      if (node.id === s.tree.rootId) continue;
      const clk = extractPgnCommentMeta(node.comment).clockText;
      if (!clk) continue;
      if (node.turnBefore === 'w') white = clk;
      else if (node.turnBefore === 'b') black = clk;
    }
    if (!white && !black) return null;
    return { white, black, activeTurn: turn };
  }, [isActivelyPlaying, s.liveClocks, s.tree, turn]);

  const spoilerLock = computeSpoilerLockState({
    blindCalcMode: s.blindCalcMode,
    firstPlanEvalSpoilerLocked: Boolean(s.activeFirstPlanItem?.evalSpoilerLocked),
    drill360Active: Boolean(s.drill360Session),
    drill360Revealed: Boolean(s.drill360Session?.revealed),
    srsDrillActive: Boolean(s.activeDrill && s.activeDrill.feedback !== 'completed'),
    srsDrillRevealed: isSrsDrillSpoilerRevealed(s.activeDrill),
  });
  const isSpoilerLocked = spoilerLock.evalSpoilerLocked;
  const spoilerBadgeText =
    Boolean(s.activeFirstPlanItem?.evalSpoilerLocked) && s.firstPlanSession
      ? `${t(s.lang, 'firstPlanSpoilerBadge')} · ${s.firstPlanSession.index + 1}/${s.firstPlanSession.items.length}`
      : null;

  const hasBlockingEBoardState = Boolean(
    s.eboard.isDesynced ||
      s.eboard.promptMinorRookConfirm ||
      s.eboard.fsmState === 'PENDING_PROMOTION_SWAP'
  );
  const showEBoardBar = Boolean(
    !s.broadcastPresentationActive &&
      shouldShowEBoardActionBar(s.eboard) &&
      (!(s.firstPlanSession && s.activeFirstPlanItem) || hasBlockingEBoardState)
  );
  const extraBottomBar = showEBoardBar ? (
    <EBoardActionBar lang={s.lang} eboard={s.eboard} />
  ) : s.firstPlanSession && s.activeFirstPlanItem ? (
    <FirstYourPlanBar
      lang={s.lang}
      item={s.activeFirstPlanItem}
      index={s.firstPlanSession.index}
      total={s.firstPlanSession.items.length}
      onSelectTag={s.handleFirstPlanSelectTag}
      onReveal={s.handleFirstPlanReveal}
      onNext={s.handleFirstPlanNext}
      onClose={s.handleStopFirstYourPlan}
    />
  ) : s.activeDrill?.lastFsrsOverride ? (
    <FsrsOverrideBar
      lang={s.lang}
      banner={s.activeDrill.lastFsrsOverride}
      onOverride={s.handleOverrideLastFsrsRating}
      onPauseChange={s.setFsrsOverridePaused}
    />
  ) : null;
  const extraBottomBarHeight = showEBoardBar
    ? 38
    : s.firstPlanSession
      ? 44
      : s.activeDrill?.lastFsrsOverride
        ? 36
        : 0;

  const pendingOppUci = s.eboard.fsmContext.pendingOpponentUci;
  const eboardEngineMove =
    s.eboard.isActive &&
    pendingOppUci &&
    pendingOppUci.length >= 4 &&
    s.eboard.fsmState === 'AWAITING_OPPONENT_MOVE_EXECUTION'
      ? { from: pendingOppUci.slice(0, 2), to: pendingOppUci.slice(2, 4) }
      : null;

  return (
    <>
      <EBoardLiveAnnouncer
        announcement={s.eboard.lastAnnouncement}
        lastSpokenMoveId={s.eboard.lastSpokenMoveId}
      />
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
        currentMoveClassification={resolveMoveClassificationFromNode(
          curNode?.classification,
          curNode?.nags
        )}
        showMoveBadge={s.showBoardMoveBadge}
        onToggleMoveBadge={s.handleToggleBoardMoveBadge}
        showXRay={s.showXRay && !isActivelyPlaying && !isSpoilerLocked}
        blindCalcMode={s.blindCalcMode && !isActivelyPlaying}
        telemetry={s.telemetry}
        showEvalBar={!isActivelyPlaying}
        evalSpoilerLocked={isSpoilerLocked}
        evalSpoilerBadgeText={spoilerBadgeText}
        extraBottomBar={extraBottomBar}
        extraBottomBarHeight={extraBottomBarHeight}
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
        liveClocks={effectiveLiveClocks}
        refutationArrows={activeRefutationArrows}
        refutationSanMoves={refutationSanMoves}
        onClearRefutationArrows={s.onClearRefutationArrows}
        focusActive={s.focusActive}
        onExitFocus={s.onExitFocus}
        boardBarMode={s.boardBarMode}
        onChangeBoardBarMode={s.handleChangeBoardBarMode}
        showBoardPlayerStrips={s.showBoardPlayerStrips}
        onToggleBoardPlayerStrips={s.handleToggleBoardPlayerStrips}
        showBoardTransportBar={s.showBoardTransportBar}
        onToggleBoardTransportBar={s.handleToggleBoardTransportBar}
        broadcastPresentationActive={s.broadcastPresentationActive}
        canInteractMove={canMove}
        boardLockReason={boardLockReason}
        eboardOverlayDiffs={s.eboard.isActive ? s.eboard.diffs : undefined}
        eboardEngineMove={eboardEngineMove}
        eboardPrefersReducedMotion={s.eboard.prefersReducedMotion}
        onEBoardCancelPendingPromotion={
          s.eboard.isActive ? s.eboard.cancelPromotion : undefined
        }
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
    </>
  );
};

function makeUnifiedInsightDock(initialRouteAlias: UnifiedInsightRouteAlias): React.FC {
  const Comp: React.FC = () => {
    const s = useStudio();
    const isActivelyPlaying = Boolean(
      (s.playSession?.active && s.playSession.status === 'playing') ||
        s.engineMatch?.status === 'running'
    );
    const curNode = s.tree.nodes[s.tree.currentNodeId];
    const shamataCfg = s.engineConfigs.find((c) => isShamataEngineConfig(c));
    const shamataState = shamataCfg
      ? s.engineStates.find((st) => st.engineId === shamataCfg.id && st.fen === s.currentFen)
      : undefined;

    const timeTroubleInput = useMemo<TimeTroubleRiskInput | null>(() => {
      const timeControlRaw = s.tree.headers.TimeControl;
      if (!curNode || curNode.id === s.tree.rootId || !timeControlRaw) return null;
      const curMeta = extractPgnCommentMeta(curNode.comment);
      const clockSeconds = parseClockToSeconds(curMeta.clockText) ?? undefined;
      if (clockSeconds === undefined) return null;

      const path = getPathNodes(s.tree, s.tree.currentNodeId);
      const oppSide: PieceColor = curNode.turnBefore === 'w' ? 'b' : 'w';
      let opponentClockSeconds: number | null = null;
      for (let i = path.length - 2; i >= 1; i--) {
        const prev = path[i];
        if (prev.turnBefore === oppSide) {
          const oppClk = parseClockToSeconds(extractPgnCommentMeta(prev.comment).clockText);
          if (oppClk !== null) {
            opponentClockSeconds = oppClk;
            break;
          }
        }
      }

      const sharpnessScore =
        shamataState?.studioReport?.sharpness ??
        (s.primaryEvalCp !== null || s.primaryEvalMate !== null
          ? computeBatchPositionSharpness({
              fen: s.currentFen,
              wdl: s.primaryWdl,
              currCp: s.primaryEvalCp,
              currMate: s.primaryEvalMate,
              san: curNode.san,
            })
          : null);

      const pos = getPositionFromFen(s.currentFen);
      let legalMoveCount: number | null = null;
      if (pos) {
        let count = 0;
        for (const dests of pos.allDests().values()) count += dests.size();
        legalMoveCount = count;
      }

      return {
        clockSeconds,
        timeControlRaw,
        opponentClockSeconds,
        sharpnessScore,
        bestSecondBestGapCp: s.bestSecondBestGapCp,
        legalMoveCount,
      };
    }, [
      curNode,
      s.tree,
      s.currentFen,
      s.primaryEvalCp,
      s.primaryEvalMate,
      s.primaryWdl,
      s.bestSecondBestGapCp,
      shamataState?.studioReport?.sharpness,
    ]);

    const matchingTp = s.broadcastReport?.turningPoints.find(
      (tp) => tp.nodeId === s.tree.currentNodeId || tp.beforeNodeId === s.tree.currentNodeId
    );
    const hasLivePv = s.engineStates.some(
      (st) => st.fen === s.currentFen && !st.isThreatSearch && st.lines.length > 0
    );
    const canToggleRefutation =
      !isActivelyPlaying &&
      (s.refutationArrows.length > 0 || Boolean(matchingTp) || hasLivePv);

    const parentNode = curNode?.parentId ? s.tree.nodes[curNode.parentId] : undefined;

    return (
      <UnifiedInsightPanel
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
        initialRouteAlias={initialRouteAlias}
        timeTroubleInput={timeTroubleInput}
        isRefutationActive={!isActivelyPlaying && s.refutationArrows.length > 0}
        refutationMoveLabel={matchingTp?.san ?? (curNode?.san || null)}
        onToggleRefutation={canToggleRefutation ? s.onToggleRefutation : undefined}
        onAddToRepertoire={s.onAddCurrentToRepertoire}
        onToggleAnalysis={s.handleToggleAnalysis}
        onToggleBlindCalc={s.handleToggleBlindCalc}
        onToggleEngineEnabled={s.handleToggleEngineEnabled}
        onUpdateEngineConfig={s.handleUpdateEngineConfig}
        onPlayUciMove={s.handlePlayUciMoveFromStudio}
        onRunHorizonExplore={s.handleRunHorizonExplore}
        onOpenEngineManager={s.handleOpenEngineManager}
        onInsertPvLine={s.handleInsertPvLine}
        previousFen={parentNode?.fen ?? null}
        lastPlayedUci={curNode?.uci ?? null}
        prevEvalCpWhite={parentNode?.evalCp ?? null}
        firstPlanSession={s.firstPlanSession}
        activeFirstPlanItem={s.activeFirstPlanItem}
        onFirstPlanAdd360={s.handleAddActivePlanTo360}
        onFirstPlanNext={s.handleFirstPlanNext}
        drill360Session={s.drill360Session}
        onSubmit360Choice={s.handleSubmit360Attempt}
        onNext360Card={s.handleNext360Card}
        onStop360Drill={s.handleStop360Drill}
        srsDrillActive={Boolean(s.activeDrill && s.activeDrill.feedback !== 'completed')}
        srsDrillRevealed={isSrsDrillSpoilerRevealed(s.activeDrill)}
      />
    );
  };
  return Comp;
}

const DockUnifiedInsightPanel = makeUnifiedInsightDock('unifiedInsight');
const DockEnginesPanel = makeUnifiedInsightDock('engines');
const DockStudioPanel = makeUnifiedInsightDock('studio');
const DockStoryPanel = makeUnifiedInsightDock('story');

const DockTreePanel: React.FC = () => {
  const s = useStudio();
  return (
    <MoveTreePanel
      lang={s.lang}
      uiTheme={s.uiTheme}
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
      liveShadowSync={s.liveShadowSync}
      onJumpToLiveTip={s.onJumpToLiveTip}
    />
  );
};

const DockGraphPanel: React.FC = () => {
  const s = useStudio();
  const graphSpoilerLock = computeSpoilerLockState({
    blindCalcMode: s.blindCalcMode,
    firstPlanEvalSpoilerLocked: Boolean(s.activeFirstPlanItem?.evalSpoilerLocked),
    drill360Active: Boolean(s.drill360Session),
    drill360Revealed: Boolean(s.drill360Session?.revealed),
    srsDrillActive: Boolean(s.activeDrill && s.activeDrill.feedback !== 'completed'),
    srsDrillRevealed: isSrsDrillSpoilerRevealed(s.activeDrill),
  });
  return (
    <EvalGraphPanel
      lang={s.lang}
      tree={s.tree}
      isReviewRunning={s.isReviewRunning}
      reviewProgress={s.reviewProgress}
      reviewSummary={s.reviewSummary}
      hasActiveEngine={s.engineConfigs.length > 0}
      bookFens={s.bookFens}
      onSelectNode={s.handleSelectNode}
      onRunBatchReview={s.handleRunBatchReview}
      onCancelBatchReview={s.handleCancelBatchReview}
      canStartFirstYourPlan={s.canStartFirstYourPlan}
      onStartFirstYourPlan={() => s.handleStartFirstYourPlan()}
      evalSpoilerLocked={graphSpoilerLock.evalSpoilerLocked}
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
      onRequestDrillHint={s.handleRequestDrillHint}
      onOverrideLastFsrsRating={s.handleOverrideLastFsrsRating}
      drill360Session={s.drill360Session}
      onStart360Drill={() => s.handleStart360Drill()}
      onSubmit360Choice={s.handleSubmit360Attempt}
      onNext360Card={s.handleNext360Card}
      onStop360Drill={s.handleStop360Drill}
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
      onAnalyzeInStudio={s.handleSwitchToPostMortem}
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
      onAnalyzeInStudio={s.handleSwitchToPostMortem}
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
const DockEBoardPanel: React.FC = () => {
  const emb = useContext(EmbeddedDockContext);
  const s = useStudio();
  if (emb?.renderEBoard) {
    return <>{emb.renderEBoard()}</>;
  }
  return (
    <EBoardDockPanel
      lang={s.lang}
      currentFen={s.currentFen}
      flipped={s.flipped}
      pieceSet={s.pieceSet}
      boardTheme={s.boardTheme}
      eboard={s.eboard}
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

export const EmptyWorkspaceWatermark: React.FC<IWatermarkPanelProps> = () => {
  const s = useContext(StudioContext);
  const lang = s?.lang ?? 'en';
  const showEmptyFocusExit = Boolean(s?.focusActive && s.openPanelIds.size === 0);

  return (
    <div
      data-testid="empty-workspace-watermark"
      className="flex h-full w-full items-center justify-center overflow-y-auto bg-[var(--sh-bg-subtle)] p-4"
    >
      <div className="flex w-full max-w-md flex-col items-center rounded-xl border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-6 py-6 text-center shadow-lg">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)]">
          <Crown className="h-5 w-5 text-[var(--sh-accent-text,#EBC288)]" />
        </div>
        <h2 className="text-sm font-semibold text-[var(--sh-text-primary)]">
          {t(lang, 'emptyWorkspaceTitle')}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--sh-text-secondary)]">
          {t(lang, 'emptyWorkspaceDesc')}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            data-testid="empty-workspace-restore-btn"
            onClick={() => s?.onResetActiveWorkspace()}
            className="rounded-md border border-[var(--sh-accent-text,#C99A5B)]/60 bg-[var(--sh-bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--sh-accent-text,#EBC288)] transition hover:border-[var(--sh-accent-text,#C99A5B)]"
          >
            {t(lang, 'emptyWorkspaceRestorePreset')}
          </button>
          <button
            type="button"
            data-testid="empty-workspace-open-board-btn"
            onClick={() => s?.onOpenPanel('board')}
            className="rounded-md border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--sh-text-primary)] transition hover:bg-[var(--sh-bg-elevated)]"
          >
            {t(lang, 'emptyWorkspaceOpenBoard')}
          </button>
          <button
            type="button"
            data-testid="empty-workspace-open-tree-btn"
            onClick={() => s?.onOpenPanel('tree')}
            className="rounded-md border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--sh-text-primary)] transition hover:bg-[var(--sh-bg-elevated)]"
          >
            {t(lang, 'emptyWorkspaceOpenTree')}
          </button>
          {showEmptyFocusExit && (
            <button
              type="button"
              data-testid="exit-focus-pill"
              aria-label={t(lang, 'exitFocusAriaLabel')}
              title={t(lang, 'exitFocusTooltip')}
              onClick={() => s?.onExitFocus()}
              className="rounded-md border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              {t(lang, 'emptyWorkspaceExitFocus')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const FocusExitFallbackPill: React.FC = () => {
  const s = useContext(StudioContext);
  const visible = Boolean(
    s && s.focusActive && !s.openPanelIds.has('board') && s.openPanelIds.size > 0
  );
  const [faded, setFaded] = useState(false);

  useEffect(() => {
    if (!visible) {
      setFaded(false);
      return;
    }
    setFaded(false);
    const timer = window.setTimeout(() => setFaded(true), 2200);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!s || !visible) {
    return null;
  }
  return (
    <button
      type="button"
      data-testid="exit-focus-pill"
      onClick={s.onExitFocus}
      aria-label={t(s.lang, 'exitFocusAriaLabel')}
      title={t(s.lang, 'exitFocusTooltip')}
      className={`absolute right-3 bottom-3 z-40 inline-flex items-center gap-1.5 rounded-full border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-[var(--sh-text-secondary)] shadow-sm transition-[opacity,background-color,color] duration-500 motion-reduce:transition-none hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${
        faded ? 'opacity-0 hover:opacity-100 focus-visible:opacity-100' : 'opacity-100'
      }`}
    >
      <X className="h-3 w-3 shrink-0" />
      <span>{t(s.lang, 'exitFocusPill')}</span>
    </button>
  );
};

export const ClosableDockTab: React.FC<IDockviewPanelHeaderProps> = (props) => {
  const s = useContext(StudioContext);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!menuPos) return;
    const closeMenu = () => setMenuPos(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setMenuPos(null);
      }
    };
    window.addEventListener('mousedown', closeMenu);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', closeMenu);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [menuPos]);

  return (
    <>
      <DockviewDefaultTab
        {...props}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenuPos({ x: e.clientX, y: e.clientY });
        }}
      />
      {menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{ left: menuPos.x, top: menuPos.y }}
            className="fixed z-[999] min-w-[130px] rounded-md border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] p-1 shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setMenuPos(null);
                props.api.close();
              }}
              className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs text-[var(--sh-text-primary)] transition hover:bg-[var(--sh-bg-elevated)]"
            >
              <span>{s?.lang === 'nl' ? 'Sluiten' : 'Close'}</span>
            </button>
          </div>,
          document.body
        )}
    </>
  );
};

export const DOCK_TAB_COMPONENTS = {
  coreTab: ClosableDockTab,
  closableTab: ClosableDockTab,
};

export const DOCK_COMPONENTS = {
  board: DockBoardPanel,
  unifiedInsight: DockUnifiedInsightPanel,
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
  eboard: DockEBoardPanel,
};
