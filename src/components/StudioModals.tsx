import React, { Suspense, lazy } from 'react';
import { getTurnFromFen, getSoundKindForSan, playSanOnFen } from '../core/chessRules';
import type { BroadcastAnalysisConfig, BroadcastAnalysisReport } from '../core/broadcastAnalysis';
import type {
  GameReviewSummary,
} from '../core/gameTree';
import {
  addMoveToTree,
  createEmptyGameTree,
  getMainlineNodes,
  navigateToNode,
} from '../core/gameTree';
import type { MultiPgnEntry } from './MoveTreePanel';
import type { HorizonBranchResult, HorizonBranchTag, HorizonConfig } from '../core/horizonExplorer';
import type { SrsProgressStore } from '../core/repertoireSrs';
import { playChessSound } from '../core/soundEffects';
import type { TransitionStudioModeFn } from '../core/storageKeys';
import type { UseLiveBroadcastResult } from '../hooks/useLiveBroadcast';
import type {
  BoardArrow,
  BoardThemeId,
  CloudEngineConfig,
  CustomThemeConfig,
  DatabaseGameRecord,
  DatabaseImportProgress,
  DatabaseSourceInfo,
  DiscoveredEngine,
  EngineConfig,
  GameTree,
  LanguageId,
  PieceColor,
  PieceSetId,
  PlayConfig,
  PlayerRatingLedger,
  PolyglotBookInfo,
  RepertoireChapter,
  RepertoireNoveltyScanResponse,
  UiThemeId,
  UserPlayerProfile,
  WorkspacePresetId,
} from '../types/chess';
import { CommandPaletteModal, type StudioCommand } from './CommandPaletteModal';
import type { EmbeddedDockRenderers } from './StudioDockPanels';
import type { PanelId } from './StudioTopBar';
import { UpdateModal, type UpdateInfo } from './UpdateModal';
import { WelcomeModal } from './WelcomeModal';

const BoardSetupModal = lazy(() =>
  import('./BoardSetupModal').then((m) => ({ default: m.BoardSetupModal }))
);
const DatabaseBrowserModal = lazy(() =>
  import('./DatabaseBrowserModal').then((m) => ({ default: m.DatabaseBrowserModal }))
);
const DownloadHubModal = lazy(() =>
  import('./DownloadHubModal').then((m) => ({ default: m.DownloadHubModal }))
);
const EngineManagerModal = lazy(() =>
  import('./EngineManagerModal').then((m) => ({ default: m.EngineManagerModal }))
);
const HelpManualModal = lazy(() =>
  import('./HelpManualModal').then((m) => ({ default: m.HelpManualModal }))
);
const HorizonMinimaxModal = lazy(() =>
  import('./HorizonMinimaxModal').then((m) => ({ default: m.HorizonMinimaxModal }))
);
const OpponentPrepModal = lazy(() =>
  import('./OpponentPrepModal').then((m) => ({ default: m.OpponentPrepModal }))
);
const PlayerRatingModal = lazy(() =>
  import('./PlayerRatingModal').then((m) => ({ default: m.PlayerRatingModal }))
);
const RepertoireStudioModal = lazy(() =>
  import('./RepertoireStudioModal').then((m) => ({ default: m.RepertoireStudioModal }))
);
const BroadcastAnalysisModal = lazy(() =>
  import('./BroadcastAnalysisModal').then((m) => ({ default: m.BroadcastAnalysisModal }))
);
const LiveBroadcastsModal = lazy(() =>
  import('./LiveBroadcastsModal').then((m) => ({ default: m.LiveBroadcastsModal }))
);
const ThemeStudioModal = lazy(() =>
  import('./ThemeStudioModal').then((m) => ({ default: m.ThemeStudioModal }))
);

export interface StudioModalsProps {
  lang: LanguageId;
  uiTheme: UiThemeId;
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  customTheme: CustomThemeConfig;
  setCustomTheme: React.Dispatch<React.SetStateAction<CustomThemeConfig>>;
  appVersion: string;
  userProfile: UserPlayerProfile;
  soundEnabled: boolean;
  tree: GameTree;
  setTree: React.Dispatch<React.SetStateAction<GameTree>>;
  currentFen: string;
  engineConfigs: EngineConfig[];
  setEngineConfigs: React.Dispatch<React.SetStateAction<EngineConfig[]>>;
  cloudEngines: CloudEngineConfig[];
  setCloudEngines: React.Dispatch<React.SetStateAction<CloudEngineConfig[]>>;
  discoveredEngines: DiscoveredEngine[];
  polyglotBooks: PolyglotBookInfo[];
  setPolyglotBooks: React.Dispatch<React.SetStateAction<PolyglotBookInfo[]>>;
  databaseGames: DatabaseGameRecord[];
  dbSources: DatabaseSourceInfo[];
  setDbSources: React.Dispatch<React.SetStateAction<DatabaseSourceInfo[]>>;
  dbTotalGames: number;
  setDbTotalGames: React.Dispatch<React.SetStateAction<number>>;
  dbImportProgress: DatabaseImportProgress | null;
  lastImportedDb: { sourceName: string; seq: number } | null;
  setLastImportedDb: React.Dispatch<
    React.SetStateAction<{ sourceName: string; seq: number } | null>
  >;
  dbBrowserScope: 'all' | 'position' | 'pawns';
  setDbBrowserScope: React.Dispatch<React.SetStateAction<'all' | 'position' | 'pawns'>>;
  opponentPrepInitialPlayer: string | undefined;
  setOpponentPrepInitialPlayer: React.Dispatch<React.SetStateAction<string | undefined>>;
  horizonRootFen: string | null;
  setHorizonRootFen: React.Dispatch<React.SetStateAction<string | null>>;
  horizonConfig: HorizonConfig;
  horizonRunning: boolean;
  horizonStatus: string | null;
  horizonProgress: { step: number; total: number };
  horizonNodesEvaluated: number;
  horizonBranches: HorizonBranchResult[];
  setHorizonBranches: React.Dispatch<React.SetStateAction<HorizonBranchResult[]>>;
  repertoire: RepertoireChapter[];
  srsStore: SrsProgressStore;
  ratingLedger: PlayerRatingLedger;
  isReviewRunning: boolean;
  reviewProgress: { completed: number; total: number } | null;
  setReviewSummary: React.Dispatch<
    React.SetStateAction<Omit<GameReviewSummary, 'tree'> | null>
  >;
  setMultiPgnList: React.Dispatch<React.SetStateAction<MultiPgnEntry[]>>;
  setIsAnalyzing: React.Dispatch<React.SetStateAction<boolean>>;
  broadcastReport: BroadcastAnalysisReport | null;
  liveBroadcast: UseLiveBroadcastResult;
  updateInfo: UpdateInfo | null;
  setUpdateInfo: React.Dispatch<React.SetStateAction<UpdateInfo | null>>;
  studioCommands: StudioCommand[];
  showCommandPalette: boolean;
  setShowCommandPalette: React.Dispatch<React.SetStateAction<boolean>>;
  showHorizonModal: boolean;
  setShowHorizonModal: React.Dispatch<React.SetStateAction<boolean>>;
  showOpponentPrepModal: boolean;
  setShowOpponentPrepModal: React.Dispatch<React.SetStateAction<boolean>>;
  showRepertoireStudioModal: boolean;
  setShowRepertoireStudioModal: React.Dispatch<React.SetStateAction<boolean>>;
  showEngineManagerModal: boolean;
  setShowEngineManagerModal: React.Dispatch<React.SetStateAction<boolean>>;
  showHelpManualModal: boolean;
  setShowHelpManualModal: React.Dispatch<React.SetStateAction<boolean>>;
  showWelcomeModal: boolean;
  setShowWelcomeModal: React.Dispatch<React.SetStateAction<boolean>>;
  showUpdateModal: boolean;
  setShowUpdateModal: React.Dispatch<React.SetStateAction<boolean>>;
  showDatabaseBrowser: boolean;
  setShowDatabaseBrowser: React.Dispatch<React.SetStateAction<boolean>>;
  showPlayerRatingModal: boolean;
  setShowPlayerRatingModal: React.Dispatch<React.SetStateAction<boolean>>;
  showBoardSetupModal: boolean;
  setShowBoardSetupModal: React.Dispatch<React.SetStateAction<boolean>>;
  showDownloadHubModal: boolean;
  setShowDownloadHubModal: React.Dispatch<React.SetStateAction<boolean>>;
  setDownloadHubBusy: React.Dispatch<React.SetStateAction<boolean>>;
  showLiveBroadcastsModal: boolean;
  setShowLiveBroadcastsModal: React.Dispatch<React.SetStateAction<boolean>>;
  showBroadcastModal: boolean;
  setShowBroadcastModal: React.Dispatch<React.SetStateAction<boolean>>;
  showThemeStudioModal: boolean;
  setShowThemeStudioModal: React.Dispatch<React.SetStateAction<boolean>>;
  setRefutationOverlay: React.Dispatch<
    React.SetStateAction<{ fen: string; arrows: BoardArrow[] } | null>
  >;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
  transitionStudioMode: TransitionStudioModeFn;
  applyWorkspacePreset: (preset: WorkspacePresetId) => void;
  handleOpenPanel: (panelId: PanelId) => void;
  resetAllAnalysisOverlays: () => void;
  startPlayWithExplicitFen: (cfg: PlayConfig, explicitStartFen: string) => void;
  handleChangeLanguage: (nextLang: LanguageId) => void;
  handleChangeUiTheme: (theme: UiThemeId) => void;
  handleChangeBoardTheme: (theme: BoardThemeId) => void;
  handleChangePieceSet: (set: PieceSetId) => void;
  handleSaveUserProfile: (next: UserPlayerProfile) => void;
  handleChangeHorizonConfig: (next: HorizonConfig) => void;
  handleStartHorizonExplore: (mergeExisting?: boolean, boostDepth?: boolean) => Promise<void>;
  handleStopHorizonExplore: () => void;
  handleJumpToHorizonBranch: (uciMoves: string[]) => void;
  handleInsertHorizonBranch: (uciMoves: string[], label: string) => void;
  handleUpdateHorizonBranchMeta: (
    branchId: string,
    patch: { tag?: HorizonBranchTag; note?: string }
  ) => void;
  handleSaveHorizonProject: () => Promise<void>;
  handleExportHorizonPdf: () => Promise<void>;
  handleOpenHorizonProject: () => Promise<void>;
  handleImportDatabasePgnFile: () => Promise<void>;
  handleCancelDatabaseImport: () => void;
  handleRemoveDatabaseSource: (sourceId: string) => Promise<void>;
  handleLoadDbGameByIdAtPly: (gameId: string, plyIndex: number) => Promise<void>;
  handleSparFromDbGameByIdAtPly: (gameId: string, plyIndex: number) => Promise<void>;
  handleSaveCurrentTreeToRepertoire: (title: string, side: PieceColor, notes: string) => void;
  handleImportPgnToRepertoire: () => Promise<void>;
  handleUpdateRepertoireChapterMeta: (
    id: string,
    patch: Partial<Pick<RepertoireChapter, 'title' | 'side' | 'eco' | 'notes'>>
  ) => void;
  handleUpdateChapterFromCurrentTree: (chapterId: string) => void;
  handleMergePgnIntoChapter: (
    chapterId: string,
    pgnText: string
  ) => { ok: boolean; addedMoves: number; error?: string };
  handleDeleteRepertoireChapter: (id: string) => void;
  handleOpenChapterTreeAtNode: (chapter: RepertoireChapter, nodeId?: string) => void;
  handleStartRepertoireDrill: (
    chapter: RepertoireChapter,
    mode?: 'line' | 'srs' | 'random'
  ) => void;
  handleStartRepertoireLineDrill: (chapter: RepertoireChapter, leafNodeId: string) => void;
  handleResetChapterSrs: (chapter: RepertoireChapter) => void;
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
  handleExportRepertoireChapterPgn: (chapter: RepertoireChapter) => Promise<void>;
  handleExportRepertoireChapterPdf: (chapter: RepertoireChapter) => Promise<void>;
  handleAddEngineExe: () => Promise<EngineConfig | null>;
  handleScanEngineDir: () => Promise<void>;
  handleAddDiscoveredEngine: (disc: DiscoveredEngine) => Promise<EngineConfig | null>;
  handleProbeEngine: (engineId: string) => Promise<void>;
  handleSelectSyzygyDir: (engineId: string) => Promise<void>;
  handleToggleSyncProfileElo: (enabled: boolean) => void;
  handleCalibrateStartingElo: (newInitialElo: number) => void;
  handleResetRatingHistory: (startingElo: number) => void;
  handleRunBroadcastAnalysis: (config: BroadcastAnalysisConfig) => void;
  handleCancelBatchReview: () => void;
}

export function buildEmbeddedDockRenderers(
  props: StudioModalsProps
): EmbeddedDockRenderers {
  return {
    renderHorizon: () => (
      <Suspense fallback={null}>
        <HorizonMinimaxModal
          embedded
          lang={props.lang}
          currentFen={props.horizonRootFen ?? props.currentFen}
          hasActiveGameContent={Object.keys(props.tree.nodes).length > 1}
          pieceSet={props.pieceSet}
          boardTheme={props.boardTheme}
          engines={props.engineConfigs}
          config={props.horizonConfig}
          running={props.horizonRunning}
          status={props.horizonStatus}
          progressStep={props.horizonProgress.step}
          progressTotal={props.horizonProgress.total}
          nodesEvaluated={props.horizonNodesEvaluated}
          branches={props.horizonBranches}
          onChangeConfig={props.handleChangeHorizonConfig}
          onStartExplore={(mergeExisting, boostDepth) =>
            void props.handleStartHorizonExplore(Boolean(mergeExisting), Boolean(boostDepth))
          }
          onStopExplore={props.handleStopHorizonExplore}
          onJumpToBranch={props.handleJumpToHorizonBranch}
          onInsertBranchToTree={props.handleInsertHorizonBranch}
          onUpdateBranchMeta={props.handleUpdateHorizonBranchMeta}
          onSaveProject={() => void props.handleSaveHorizonProject()}
          onExportPdf={() => void props.handleExportHorizonPdf()}
          onOpenProject={() => void props.handleOpenHorizonProject()}
          onClose={() => {}}
        />
      </Suspense>
    ),
    renderDatabase: () => (
      <Suspense fallback={null}>
        <DatabaseBrowserModal
          embedded
          lang={props.lang}
          currentBoardFen={props.currentFen}
          databaseGames={props.databaseGames}
          dbSources={props.dbSources}
          dbTotalGames={props.dbTotalGames}
          dbImportProgress={props.dbImportProgress}
          lastImportedDb={props.lastImportedDb}
          pieceSet={props.pieceSet}
          boardTheme={props.boardTheme}
          initialScope={props.dbBrowserScope}
          onClose={() => {}}
          onImportDatabasePgnFile={props.handleImportDatabasePgnFile}
          onCancelDatabaseImport={props.handleCancelDatabaseImport}
          onRemoveDatabaseSource={props.handleRemoveDatabaseSource}
          onLoadGameByIdAtPly={props.handleLoadDbGameByIdAtPly}
          onSparFromGameByIdAtPly={props.handleSparFromDbGameByIdAtPly}
          onScoutPlayer={(playerName) => {
            props.setOpponentPrepInitialPlayer(playerName);
            props.handleOpenPanel('opponentPrep');
          }}
        />
      </Suspense>
    ),
    renderOpponentPrep: () => (
      <Suspense fallback={null}>
        <OpponentPrepModal
          embedded
          lang={props.lang}
          currentFen={props.currentFen}
          initialPlayerName={props.opponentPrepInitialPlayer}
          userProfile={props.userProfile}
          onNotifyToast={props.showToast}
          onClose={() => props.setOpponentPrepInitialPlayer(undefined)}
          onLoadGameById={(gid) => void props.handleLoadDbGameByIdAtPly(gid, 0)}
          onSparGameById={(gid) => void props.handleSparFromDbGameByIdAtPly(gid, 0)}
          onPlaySanFromPosition={(san) => {
            const played = playSanOnFen(props.currentFen, san);
            if (played) {
              playChessSound(getSoundKindForSan(played.san), props.soundEnabled);
              props.setTree((t) => addMoveToTree(t, played.from, played.to) ?? t);
            }
          }}
          onOpenHorizonCounterPrep={() => props.handleOpenPanel('horizon')}
        />
      </Suspense>
    ),
    renderRepertoire: () => (
      <Suspense fallback={null}>
        <RepertoireStudioModal
          embedded
          lang={props.lang}
          repertoire={props.repertoire}
          srsStore={props.srsStore}
          currentTree={props.tree}
          onClose={() => {}}
          onSaveCurrentTreeAsChapter={props.handleSaveCurrentTreeToRepertoire}
          onImportPgnChapter={() => void props.handleImportPgnToRepertoire()}
          onUpdateChapterMeta={props.handleUpdateRepertoireChapterMeta}
          onUpdateChapterFromCurrentTree={props.handleUpdateChapterFromCurrentTree}
          onMergePgnIntoChapter={props.handleMergePgnIntoChapter}
          onDeleteChapter={props.handleDeleteRepertoireChapter}
          onOpenChapterTreeAtNode={props.handleOpenChapterTreeAtNode}
          onStartDrill={(chap, mode) => props.handleStartRepertoireDrill(chap, mode)}
          onStartLineDrill={props.handleStartRepertoireLineDrill}
          onResetChapterSrs={props.handleResetChapterSrs}
          onScanNovelties={props.handleScanRepertoireNovelties}
          onAddDeviationToChapter={props.handleAddDeviationToRepertoireChapter}
          onLoadDatabaseGameById={(gid) => void props.handleLoadDbGameByIdAtPly(gid, 0)}
          onExportPgn={(chap) => void props.handleExportRepertoireChapterPgn(chap)}
          onExportPdf={(chap) => void props.handleExportRepertoireChapterPdf(chap)}
        />
      </Suspense>
    ),
  };
}

export const StudioModals: React.FC<StudioModalsProps> = (props) => {
  const { lang, tree, setTree, currentFen } = props;

  return (
    <>
      {props.showCommandPalette && (
        <CommandPaletteModal
          lang={lang}
          commands={props.studioCommands}
          onClose={() => props.setShowCommandPalette(false)}
        />
      )}

      {props.showHorizonModal && (
        <Suspense fallback={null}>
          <HorizonMinimaxModal
            lang={lang}
            currentFen={props.horizonRootFen ?? currentFen}
            hasActiveGameContent={Object.keys(tree.nodes).length > 1}
            pieceSet={props.pieceSet}
            boardTheme={props.boardTheme}
            engines={props.engineConfigs}
            config={props.horizonConfig}
            running={props.horizonRunning}
            status={props.horizonStatus}
            progressStep={props.horizonProgress.step}
            progressTotal={props.horizonProgress.total}
            nodesEvaluated={props.horizonNodesEvaluated}
            branches={props.horizonBranches}
            onChangeConfig={props.handleChangeHorizonConfig}
            onStartExplore={(mergeExisting, boostDepth) =>
              void props.handleStartHorizonExplore(Boolean(mergeExisting), Boolean(boostDepth))
            }
            onStopExplore={props.handleStopHorizonExplore}
            onJumpToBranch={props.handleJumpToHorizonBranch}
            onInsertBranchToTree={props.handleInsertHorizonBranch}
            onUpdateBranchMeta={props.handleUpdateHorizonBranchMeta}
            onSaveProject={() => void props.handleSaveHorizonProject()}
            onExportPdf={() => void props.handleExportHorizonPdf()}
            onOpenProject={() => void props.handleOpenHorizonProject()}
            onClose={() => props.setShowHorizonModal(false)}
          />
        </Suspense>
      )}

      {props.showOpponentPrepModal && (
        <Suspense fallback={null}>
          <OpponentPrepModal
            lang={lang}
            currentFen={currentFen}
            initialPlayerName={props.opponentPrepInitialPlayer}
            userProfile={props.userProfile}
            onNotifyToast={props.showToast}
            onClose={() => {
              props.setShowOpponentPrepModal(false);
              props.setOpponentPrepInitialPlayer(undefined);
            }}
            onLoadGameById={(gid) => void props.handleLoadDbGameByIdAtPly(gid, 0)}
            onSparGameById={(gid) => void props.handleSparFromDbGameByIdAtPly(gid, 0)}
            onPlaySanFromPosition={(san) => {
              const played = playSanOnFen(currentFen, san);
              if (played) {
                playChessSound(getSoundKindForSan(played.san), props.soundEnabled);
                setTree((t) => addMoveToTree(t, played.from, played.to) ?? t);
              }
            }}
            onOpenHorizonCounterPrep={() => props.setShowHorizonModal(true)}
          />
        </Suspense>
      )}

      {props.showRepertoireStudioModal && (
        <Suspense fallback={null}>
          <RepertoireStudioModal
            lang={lang}
            repertoire={props.repertoire}
            srsStore={props.srsStore}
            currentTree={tree}
            onClose={() => props.setShowRepertoireStudioModal(false)}
            onSaveCurrentTreeAsChapter={props.handleSaveCurrentTreeToRepertoire}
            onImportPgnChapter={() => void props.handleImportPgnToRepertoire()}
            onUpdateChapterMeta={props.handleUpdateRepertoireChapterMeta}
            onUpdateChapterFromCurrentTree={props.handleUpdateChapterFromCurrentTree}
            onMergePgnIntoChapter={props.handleMergePgnIntoChapter}
            onDeleteChapter={props.handleDeleteRepertoireChapter}
            onOpenChapterTreeAtNode={props.handleOpenChapterTreeAtNode}
            onStartDrill={(chap, mode) => props.handleStartRepertoireDrill(chap, mode)}
            onStartLineDrill={props.handleStartRepertoireLineDrill}
            onResetChapterSrs={props.handleResetChapterSrs}
            onScanNovelties={props.handleScanRepertoireNovelties}
            onAddDeviationToChapter={props.handleAddDeviationToRepertoireChapter}
            onLoadDatabaseGameById={(gid) => void props.handleLoadDbGameByIdAtPly(gid, 0)}
            onExportPgn={(chap) => void props.handleExportRepertoireChapterPgn(chap)}
            onExportPdf={(chap) => void props.handleExportRepertoireChapterPdf(chap)}
          />
        </Suspense>
      )}

      {props.showEngineManagerModal && (
        <Suspense fallback={null}>
          <EngineManagerModal
            lang={lang}
            engines={props.engineConfigs}
            cloudEngines={props.cloudEngines}
            discoveredEngines={props.discoveredEngines}
            onClose={() => props.setShowEngineManagerModal(false)}
            onUpdateEngines={props.setEngineConfigs}
            onUpdateCloudEngines={props.setCloudEngines}
            onAddEngineExe={props.handleAddEngineExe}
            onScanEngineDir={props.handleScanEngineDir}
            onAddDiscoveredEngine={props.handleAddDiscoveredEngine}
            onProbeEngine={props.handleProbeEngine}
            onSelectSyzygyDir={props.handleSelectSyzygyDir}
          />
        </Suspense>
      )}

      {props.showHelpManualModal && (
        <Suspense fallback={null}>
          <HelpManualModal
            lang={lang}
            onChangeLanguage={props.handleChangeLanguage}
            onClose={() => props.setShowHelpManualModal(false)}
          />
        </Suspense>
      )}

      <WelcomeModal
        open={props.showWelcomeModal}
        lang={lang}
        uiTheme={props.uiTheme}
        appVersion={props.appVersion}
        profile={props.userProfile}
        onChangeLanguage={props.handleChangeLanguage}
        onChangeUiTheme={props.handleChangeUiTheme}
        onSaveProfile={props.handleSaveUserProfile}
        onClose={() => {
          if (!props.userProfile.completedOnboarding) {
            props.handleSaveUserProfile({
              ...props.userProfile,
              completedOnboarding: true,
              lastSeenVersion: props.appVersion,
            });
          } else {
            props.setShowWelcomeModal(false);
          }
        }}
      />

      <UpdateModal
        open={props.showUpdateModal}
        lang={lang}
        initialInfo={props.updateInfo}
        onClose={() => props.setShowUpdateModal(false)}
        onUpdateInfoChange={(next) => props.setUpdateInfo(next)}
      />

      {props.showDatabaseBrowser && (
        <Suspense fallback={null}>
          <DatabaseBrowserModal
            lang={lang}
            currentBoardFen={currentFen}
            databaseGames={props.databaseGames}
            dbSources={props.dbSources}
            dbTotalGames={props.dbTotalGames}
            dbImportProgress={props.dbImportProgress}
            lastImportedDb={props.lastImportedDb}
            pieceSet={props.pieceSet}
            boardTheme={props.boardTheme}
            initialScope={props.dbBrowserScope}
            onClose={() => props.setShowDatabaseBrowser(false)}
            onImportDatabasePgnFile={props.handleImportDatabasePgnFile}
            onCancelDatabaseImport={props.handleCancelDatabaseImport}
            onRemoveDatabaseSource={props.handleRemoveDatabaseSource}
            onLoadGameByIdAtPly={props.handleLoadDbGameByIdAtPly}
            onSparFromGameByIdAtPly={props.handleSparFromDbGameByIdAtPly}
            onScoutPlayer={(playerName) => {
              props.setOpponentPrepInitialPlayer(playerName);
              props.setShowOpponentPrepModal(true);
            }}
          />
        </Suspense>
      )}

      {props.showPlayerRatingModal && (
        <Suspense fallback={null}>
          <PlayerRatingModal
            lang={lang}
            ledger={props.ratingLedger}
            syncProfileElo={props.userProfile.syncSparringElo !== false}
            onToggleSyncProfileElo={props.handleToggleSyncProfileElo}
            onCalibrateStartingElo={props.handleCalibrateStartingElo}
            onResetRatingHistory={props.handleResetRatingHistory}
            onClose={() => props.setShowPlayerRatingModal(false)}
          />
        </Suspense>
      )}

      {props.showBoardSetupModal && (
        <Suspense fallback={null}>
          <BoardSetupModal
            lang={lang}
            initialFen={currentFen}
            pieceSet={props.pieceSet}
            boardTheme={props.boardTheme}
            onClose={() => props.setShowBoardSetupModal(false)}
            onApplyToAnalysis={(customFen) => {
              props.transitionStudioMode('load_game', () => {
                props.resetAllAnalysisOverlays();
                props.setReviewSummary(null);
                props.setMultiPgnList([]);
                props.setHorizonBranches([]);
                props.setHorizonRootFen(null);
                setTree(
                  createEmptyGameTree(customFen, {
                    Event: lang === 'nl' ? 'Eigen Stelling' : 'Custom Position',
                  })
                );
                props.setIsAnalyzing(true);
                props.applyWorkspacePreset('analysis');
                props.showToast(
                  lang === 'nl'
                    ? 'Eigen stelling geopend in Analyse-studio.'
                    : 'Custom position opened in Analysis Studio.',
                  'success'
                );
              });
            }}
            onApplyToSparring={(customFen) => {
              props.transitionStudioMode('sparring', () => {
                const defaultEng = props.engineConfigs[0] ?? props.cloudEngines[0];
                const turnColor = getTurnFromFen(customFen);
                props.applyWorkspacePreset('play');
                if (defaultEng) {
                  props.startPlayWithExplicitFen(
                    {
                      engineId: defaultEng.id,
                      engineKind: props.engineConfigs[0] ? 'local' : 'cloud',
                      playerColor: turnColor,
                      startFromCurrentPosition: true,
                      timeControl: { label: '10+5', initialSec: 600, incrementSec: 5 },
                      eloLimit: 1900,
                      enginePace: 'normal',
                    },
                    customFen
                  );
                  props.showToast(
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

      {props.showDownloadHubModal && (
        <Suspense fallback={null}>
          <DownloadHubModal
            lang={lang}
            dbSources={props.dbSources}
            polyglotBooks={props.polyglotBooks}
            engines={props.engineConfigs}
            onClose={() => props.setShowDownloadHubModal(false)}
            onBusyChange={props.setDownloadHubBusy}
            onLinkSyzygyPath={(syzygyDir) => {
              let linked = 0;
              props.setEngineConfigs((prev) =>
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
                props.showToast(
                  lang === 'nl'
                    ? `SyzygyPath gekoppeld aan ${linked} engine(s).`
                    : `Linked SyzygyPath to ${linked} engine(s).`,
                  'success'
                );
              }
              return linked;
            }}
            onOpenDatabaseBrowser={() => {
              props.setDbBrowserScope('all');
              props.setShowDatabaseBrowser(true);
            }}
            onActivateBook={() => {
              props.applyWorkspacePreset('analysis');
              props.setShowDatabaseBrowser(false);
              props.showToast(
                lang === 'nl'
                  ? 'Openingsboek beschikbaar in het Analyse-/Boekpaneel.'
                  : 'Opening book is active in the Analysis / Book panel.',
                'info'
              );
            }}
            onUseEngine={(eng) => {
              void props.handleAddDiscoveredEngine(eng);
              props.applyWorkspacePreset('analysis');
            }}
            onDatabaseImported={(sources, totalAll, title) => {
              props.setDbSources(sources);
              props.setDbTotalGames(totalAll);
              props.setLastImportedDb((prev) => ({
                sourceName: sources[0]?.fileName ?? title,
                seq: (prev?.seq ?? 0) + 1,
              }));
              props.showToast(
                lang === 'nl'
                  ? `Database "${title}" gedownload en geïmporteerd!`
                  : `Database "${title}" downloaded and imported!`,
                'success'
              );
            }}
            onBooksUpdated={(books, bookName) => {
              props.setPolyglotBooks(books);
              props.showToast(
                lang === 'nl'
                  ? `Openingsboek "${bookName}" gekoppeld!`
                  : `Opening book "${bookName}" installed!`,
                'success'
              );
            }}
            onEngineInstalled={(eng) => {
              void props.handleAddDiscoveredEngine(eng);
              props.showToast(
                lang === 'nl'
                  ? `Engine "${eng.name}" gedownload en geconfigureerd!`
                  : `Engine "${eng.name}" downloaded and configured!`,
                'success'
              );
            }}
          />
        </Suspense>
      )}

      {props.showLiveBroadcastsModal && (
        <Suspense fallback={null}>
          <LiveBroadcastsModal
            lang={lang}
            liveBroadcast={props.liveBroadcast}
            onClose={() => props.setShowLiveBroadcastsModal(false)}
          />
        </Suspense>
      )}

      {props.showBroadcastModal && (
        <Suspense fallback={null}>
          <BroadcastAnalysisModal
            lang={lang}
            engines={props.engineConfigs}
            totalMoves={getMainlineNodes(tree).length}
            isRunning={props.isReviewRunning}
            progress={props.reviewProgress}
            report={props.broadcastReport}
            onStart={props.handleRunBroadcastAnalysis}
            onCancel={props.handleCancelBatchReview}
            onJumpToNode={(nodeId) => setTree((t) => navigateToNode(t, nodeId))}
            onShowRefutationArrows={(payload) => {
              setTree((t) => navigateToNode(t, payload.nodeId));
              props.setRefutationOverlay({ fen: payload.fen, arrows: payload.arrows });
            }}
            onClose={() => props.setShowBroadcastModal(false)}
          />
        </Suspense>
      )}

      {props.showThemeStudioModal && (
        <Suspense fallback={null}>
          <ThemeStudioModal
            lang={lang}
            uiTheme={props.uiTheme}
            boardTheme={props.boardTheme}
            pieceSet={props.pieceSet}
            customTheme={props.customTheme}
            onChangeUiTheme={props.handleChangeUiTheme}
            onChangeBoardTheme={props.handleChangeBoardTheme}
            onChangePieceSet={props.handleChangePieceSet}
            onChangeCustomTheme={props.setCustomTheme}
            onClose={() => props.setShowThemeStudioModal(false)}
          />
        </Suspense>
      )}
    </>
  );
};
