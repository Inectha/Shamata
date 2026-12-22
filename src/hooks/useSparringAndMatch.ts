import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MultiPgnEntry } from '../components/MoveTreePanel';
import {
  INITIAL_FEN,
  evaluateGameEnd,
  getLegalMovesForSquare,
  getSoundKindForSan,
  getTurnFromFen,
  normalizeEpd,
  playUciOnFen,
} from '../core/chessRules';
import type { EBoardFsmState } from '../core/eboard/types';
import { queryCloudEngine, resolveCloudSparringMove } from '../core/cloudEngine';
import {
  MIN_RATED_PLIES,
  computeAdaptiveTargetElo,
  createInitialRatingLedger,
  detectBlunderCoachDrop,
  normalizedScoreToWhiteCp,
  parseRatingLedger,
  recordRatedGameResult,
} from '../core/eloRating';
import {
  checkMatchAdjudication,
  computeSprtStatus,
  exportEngineMatchPgn,
  formatContenderDisplayLabel,
  samplePairedBookOpening,
  type EngineMatchConfig,
  type EngineMatchGameRecord,
  type EngineMatchState,
} from '../core/engineMatch';
import {
  addMoveAtNode,
  appendUciLineToTree,
  createEmptyGameTree,
  deleteSubtree,
  exportTreeToPgn,
  getMainlineNodes,
  importPgnToTree,
  navigateToNode,
  setNodeComment,
  stepToEnd,
  updateGameHeaders,
  updateNodeEvaluation,
  type GameReviewSummary,
} from '../core/gameTree';
import { computeHumanThinkTimeMs } from '../core/humanThinkTime';
import { detectOpeningForFenSequence } from '../core/openings';
import { buildEngineMatchPdfHtml } from '../core/pdfExport';
import { playChessSound } from '../core/soundEffects';
import {
  STORAGE_KEYS,
  formatTodayPgnDate,
  sanitizePgnFilenamePart,
  type StudioTargetMode,
  type TransitionStudioModeFn,
} from '../core/storageKeys';
import type {
  BoardArrow,
  CloudEngineConfig,
  EngineConfig,
  EnginePaceId,
  GameTree,
  LanguageId,
  PieceColor,
  PieceRole,
  PlayConfig,
  PlaySession,
  PlayerRatingLedger,
  UserPlayerProfile,
  WorkspacePresetId,
} from '../types/chess';
import type { ActiveDrillState } from './useRepertoireWorkflow';

function formatPgnClockTag(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `[%clk ${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}]`;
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

export interface UseSparringAndMatchDeps {
  lang: LanguageId;
  langRef: React.MutableRefObject<LanguageId>;
  tree: GameTree;
  setTree: React.Dispatch<React.SetStateAction<GameTree>>;
  currentFen: string;
  userProfile: UserPlayerProfile;
  setUserProfile: React.Dispatch<React.SetStateAction<UserPlayerProfile>>;
  soundEnabled: boolean;
  engineConfigs: EngineConfig[];
  engineConfigsRef: React.MutableRefObject<EngineConfig[]>;
  cloudEngines: CloudEngineConfig[];
  setFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAnalyzing: React.Dispatch<React.SetStateAction<boolean>>;
  setIsThreatMode: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAutoPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setMultiPgnList: React.Dispatch<React.SetStateAction<MultiPgnEntry[]>>;
  setActiveDrill: React.Dispatch<React.SetStateAction<ActiveDrillState | null>>;
  setReviewSummary: React.Dispatch<
    React.SetStateAction<Omit<GameReviewSummary, 'tree'> | null>
  >;
  applyWorkspacePreset: (preset: WorkspacePresetId) => void;
  handleSaveCurrentToLibrary: (silent?: boolean, overrideTree?: GameTree) => void;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
  transitionStudioModeRef: React.MutableRefObject<TransitionStudioModeFn>;
  eboardFsmState?: EBoardFsmState;
  eboardClockPaused?: boolean;
  eboardPhysicalFen?: string | null;
  sparringPromotionMode?: 'auto-queen' | 'ask';
  onEBoardQueueOpponentMove?: (uci: string, nextFen: string) => void;
  onEBoardRequestPhysicalSync?: () => void;
}

export interface UseSparringAndMatchResult {
  playSession: PlaySession | null;
  hintArrow: BoardArrow | null;
  setHintArrow: React.Dispatch<React.SetStateAction<BoardArrow | null>>;
  hintLoading: boolean;
  ratingLedger: PlayerRatingLedger;
  showPlayerRatingModal: boolean;
  setShowPlayerRatingModal: React.Dispatch<React.SetStateAction<boolean>>;
  engineMatch: EngineMatchState | null;
  sparringPromotionMode: 'auto-queen' | 'ask';
  eboardClockPausedForSync: boolean;
  resolveSparringMovePromotion: (
    from: string,
    to: string,
    promotion?: PieceRole,
    fenOverride?: string
  ) => PieceRole | undefined;
  isSparringOrMatchActiveForTransition: (targetMode: StudioTargetMode) => {
    hasRunningSparring: boolean;
    hasRunningMatch: boolean;
  };
  cleanupSparringAndMatchForTransition: (targetMode: StudioTargetMode) => void;
  applySparringPlayerMoveIncrement: () => void;
  stopActiveEngineMatchNow: () => void;
  startPlayWithExplicitFen: (cfg: PlayConfig, explicitStartFen: string) => void;
  handleStartPlaySession: (cfg: PlayConfig) => void;
  handleRematch: (swapColors: boolean) => void;
  handleExitPlayToSetup: () => void;
  handleResignPlaySession: () => void;
  handleOfferDraw: () => void;
  handleTakebackPlayMove: () => void;
  handleCoachTakeback: () => void;
  handleCoachPlayAnyway: () => void;
  handleForceEngineMoveNow: () => void;
  handleSparFromCurrentPosition: () => void;
  handleSparFromNode: (nodeId: string) => void;
  handleRequestHint: () => Promise<void>;
  handleSwitchToPostMortem: () => void;
  handleCalibrateStartingElo: (newInitialElo: number) => void;
  handleResetRatingHistory: (startingElo: number) => void;
  handleToggleSyncProfileElo: (enabled: boolean) => void;
  handleStartEngineMatch: (config: EngineMatchConfig) => void;
  handleTogglePauseMatchAfterGame: () => void;
  handleStopEngineMatch: () => void;
  handleExitEngineMatchToSetup: () => void;
  handleSelectMatchGame: (game: EngineMatchGameRecord) => void;
  handleExportMatchPgn: () => Promise<void>;
  handleExportMatchPdf: () => Promise<void>;
}

export function useSparringAndMatch(
  deps: UseSparringAndMatchDeps
): UseSparringAndMatchResult {
  const {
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
    eboardFsmState,
    eboardClockPaused,
    eboardPhysicalFen,
    sparringPromotionMode = 'ask',
    onEBoardQueueOpponentMove,
    onEBoardRequestPhysicalSync,
  } = deps;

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

  const [playSession, setPlaySession] = useState<PlaySession | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LAST_SESSION);
      if (saved) {
        const parsed = JSON.parse(saved) as { playSession?: PlaySession | null };
        if (
          parsed.playSession &&
          parsed.playSession.active &&
          parsed.playSession.status === 'playing'
        ) {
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
  const [ratedOpponentGraceExpired, setRatedOpponentGraceExpired] = useState(false);

  // 5s Rated grace window for physical execution of opponent/engine moves on E-Board
  useEffect(() => {
    if (
      !playSession?.active ||
      playSession.status !== 'playing' ||
      !playSession.rated ||
      eboardFsmState !== 'AWAITING_OPPONENT_MOVE_EXECUTION'
    ) {
      setRatedOpponentGraceExpired(false);
      return;
    }
    setRatedOpponentGraceExpired(false);
    const timer = setTimeout(() => {
      setRatedOpponentGraceExpired(true);
    }, 5000);
    return () => clearTimeout(timer);
  }, [playSession?.active, playSession?.status, playSession?.rated, eboardFsmState]);

  const eboardPromotionPending = eboardFsmState === 'PENDING_PROMOTION_SWAP';
  const eboardClockPausedForSync = Boolean(
    eboardFsmState === 'AWAITING_PHYSICAL_SYNC' ||
      eboardFsmState === 'DESYNC_CONFLICT' ||
      eboardFsmState === 'PENDING_PROMOTION_SWAP' ||
      (eboardFsmState === 'AWAITING_OPPONENT_MOVE_EXECUTION' &&
        (!playSession?.rated || !ratedOpponentGraceExpired)) ||
      (!eboardFsmState && eboardClockPaused)
  );

  const resolveSparringMovePromotion = useCallback(
    (
      from: string,
      to: string,
      promotion?: PieceRole,
      fenOverride?: string
    ): PieceRole | undefined => {
      if (promotion) return promotion;
      if (sparringPromotionMode !== 'auto-queen') return undefined;
      const targetFen = fenOverride ?? currentFen;
      const legalTargets = getLegalMovesForSquare(targetFen, from);
      const match = legalTargets.find((t) => t.to === to);
      return match?.needsPromotion ? 'queen' : undefined;
    },
    [sparringPromotionMode, currentFen]
  );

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

  const updateEngineMatchSync = useCallback(
    (updater: (prev: EngineMatchState | null) => EngineMatchState | null) => {
      const next = updater(engineMatchRef.current);
      engineMatchRef.current = next;
      setEngineMatch(next);
      return next;
    },
    []
  );

  const stopActiveEngineMatchNow = useCallback(() => {
    engineMatchRunIdRef.current += 1;
    window.shamata?.cancelPlayMove('match_a');
    window.shamata?.cancelPlayMove('match_b');
    window.shamata?.disposePlayEngine('match_a');
    window.shamata?.disposePlayEngine('match_b');
    updateEngineMatchSync((prev) =>
      prev && prev.status === 'running' ? { ...prev, status: 'stopped' } : prev
    );
  }, [updateEngineMatchSync]);

  const isSparringOrMatchActiveForTransition = useCallback(
    (targetMode: StudioTargetMode) => {
      const hasRunningSparring =
        targetMode !== 'sparring' &&
        Boolean(playSession?.active && playSession.status === 'playing');
      const hasRunningMatch =
        targetMode !== 'engine_match' && engineMatchRef.current?.status === 'running';
      return { hasRunningSparring, hasRunningMatch };
    },
    [playSession?.active, playSession?.status]
  );

  const cleanupSparringAndMatchForTransition = useCallback(
    (targetMode: StudioTargetMode) => {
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
        updateEngineMatchSync(() => null);
      }
    },
    [
      playSession?.active,
      playSession?.status,
      cancelAllPlayRequests,
      stopActiveEngineMatchNow,
      updateEngineMatchSync,
    ]
  );

  const applySparringPlayerMoveIncrement = useCallback(() => {
    if (playSession?.active && playSession.status === 'playing' && playSession.timeControl) {
      const incMs = playSession.timeControl.incrementSec * 1000;
      const nextPlayerMs =
        (playSession.playerColor === 'w' ? playSession.whiteTimeMs : playSession.blackTimeMs) +
        incMs;
      const clkTag = formatPgnClockTag(nextPlayerMs);
      setTree((prevTree) => {
        const cur = prevTree.nodes[prevTree.currentNodeId];
        if (!cur || cur.id === prevTree.rootId || cur.comment?.includes('[%clk')) return prevTree;
        const nextComment = cur.comment?.trim() ? `${cur.comment.trim()} ${clkTag}` : clkTag;
        return setNodeComment(prevTree, cur.id, nextComment);
      });
      setPlaySession((prev) => {
        if (!prev) return null;
        return prev.playerColor === 'w'
          ? { ...prev, whiteTimeMs: prev.whiteTimeMs + incMs }
          : { ...prev, blackTimeMs: prev.blackTimeMs + incMs };
      });
    }
  }, [
    playSession?.active,
    playSession?.status,
    playSession?.timeControl,
    playSession?.playerColor,
    playSession?.whiteTimeMs,
    playSession?.blackTimeMs,
    setTree,
  ]);

  // Reset hintArrow when FEN changes
  useEffect(() => {
    setHintArrow(null);
  }, [currentFen]);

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
    [soundEnabled, handleSaveCurrentToLibrary, cancelAllPlayRequests, langRef, setTree, setUserProfile]
  );

  /* Play Mode Clock Ticker */
  useEffect(() => {
    if (
      !playSession ||
      !playSession.active ||
      playSession.status !== 'playing' ||
      !playSession.timeControl ||
      Boolean(playSession.pendingCoachAlert) ||
      eboardClockPausedForSync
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
    playSession?.pendingCoachAlert,
    playSession?.rated,
    eboardClockPausedForSync,
    tree,
    currentFen,
    finalizePlayGame,
    langRef,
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
    if (eboardPromotionPending) return;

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
          ? ({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const)[
              bestMove[4] as 'q' | 'r' | 'b' | 'n'
            ]
          : undefined;

      playChessSound(getSoundKindForSan(played.san), soundEnabled);

      const engineNextClkMs = playSession.timeControl
        ? (turn === 'w' ? playSession.whiteTimeMs : playSession.blackTimeMs) + incMs
        : null;
      const engineClkTag = engineNextClkMs !== null ? formatPgnClockTag(engineNextClkMs) : null;

      setTree((prevTree) => {
        const updated = addMoveAtNode(
          prevTree,
          targetNodeId,
          played.from,
          played.to,
          promoRole
        );
        if (!updated) return prevTree;
        if (!engineClkTag) return updated;
        const moved = updated.nodes[updated.currentNodeId];
        if (!moved || moved.comment?.includes('[%clk')) return updated;
        const nextComment = moved.comment?.trim()
          ? `${moved.comment.trim()} ${engineClkTag}`
          : engineClkTag;
        return setNodeComment(updated, moved.id, nextComment);
      });

      onEBoardQueueOpponentMove?.(played.uci, played.fen);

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
                    appliedOpponentElo:
                      res.appliedElo ?? prev.appliedOpponentElo ?? prev.eloLimit,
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
                appliedOpponentElo:
                  res.appliedElo ?? prev.appliedOpponentElo ?? prev.eloLimit,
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
    eboardPromotionPending,
    onEBoardQueueOpponentMove,
    tree,
    engineConfigs,
    cloudEngines,
    soundEnabled,
    lang,
    langRef,
    setTree,
    finalizePlayGame,
  ]);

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

      if (
        resolvedKind === 'cloud' &&
        chosenCloud?.provider === 'custom' &&
        !chosenCloud.endpointUrl
      ) {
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
      const playerElo = useProfile && userProfile.elo ? userProfile.elo : undefined;
      const playerTitle = useProfile && userProfile.title ? userProfile.title : undefined;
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
        ...(cfg.timeControl
          ? { TimeControl: `${cfg.timeControl.initialSec}+${cfg.timeControl.incrementSec}` }
          : {}),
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
      updateEngineMatchSync(() => null);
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
        rated: Boolean(
          cfg.rated && resolvedKind === 'local' && explicitStartFen === INITIAL_FEN
        ),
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
      updateEngineMatchSync,
      setActiveDrill,
      setReviewSummary,
      setMultiPgnList,
      setIsThreatMode,
      setIsAutoPlaying,
      setFlipped,
      setTree,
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

  const handleResignPlaySession = useCallback(() => {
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
  }, [playSession, lang, finalizePlayGame]);

  const handleOfferDraw = useCallback(() => {
    if (!playSession) return;
    finalizePlayGame(
      'draw',
      'draw',
      lang === 'nl' ? 'Remise overeengekomen (½-½).' : 'Draw agreed (½-½).',
      '1/2-1/2'
    );
  }, [playSession, lang, finalizePlayGame]);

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
    onEBoardRequestPhysicalSync?.();
  }, [playSession, lang, showToast, cancelAllPlayRequests, setTree, onEBoardRequestPhysicalSync]);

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
    onEBoardRequestPhysicalSync?.();
  }, [playSession, cancelAllPlayRequests, setTree, onEBoardRequestPhysicalSync]);

  // Physical Blunder Coach takeback: compare piece placement only (physical boards
  // often emit `w KQkq - 0 1` regardless of side-to-move or castling rights).
  useEffect(() => {
    if (!playSession?.pendingCoachAlert || !eboardPhysicalFen) return;
    const mainline = getMainlineNodes(tree);
    const latest = mainline[mainline.length - 1];
    const parent = latest?.parentId ? tree.nodes[latest.parentId] : null;
    if (!parent) return;
    const physicalPlacement = eboardPhysicalFen.trim().split(/\s+/)[0];
    const parentPlacement = parent.fen.trim().split(/\s+/)[0];
    if (physicalPlacement && physicalPlacement === parentPlacement) {
      handleCoachTakeback();
    }
  }, [playSession?.pendingCoachAlert, eboardPhysicalFen, tree, handleCoachTakeback]);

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
        ? ({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const)[
            replyUci[4] as 'q' | 'r' | 'b' | 'n'
          ]
        : undefined;

    playChessSound(getSoundKindForSan(played.san), soundEnabled);
    setTree((prevTree) => {
      const updated = addMoveAtNode(prevTree, latest.id, played.from, played.to, promoRole);
      return updated ?? prevTree;
    });
    onEBoardQueueOpponentMove?.(played.uci, played.fen);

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
  }, [playSession, tree, soundEnabled, setTree, onEBoardQueueOpponentMove]);

  const handleForceEngineMoveNow = useCallback(() => {
    if (pendingThinkCommitRef.current) {
      pendingThinkCommitRef.current.flush();
      return;
    }
    if (
      playSession?.engineKind === 'cloud' &&
      playSession.engineThinking &&
      cloudPlayAbortRef.current
    ) {
      forceCloudFallbackRef.current = true;
      cloudPlayAbortRef.current.abort();
      return;
    }
    window.shamata?.forcePlayMoveNow();
  }, [playSession?.engineKind, playSession?.engineThinking]);

  const handleSparFromCurrentPosition = useCallback(() => {
    transitionStudioModeRef.current('sparring', () => {
      setIsAnalyzing(false);
      applyWorkspacePreset('arena');
      showToast(
        lang === 'nl'
          ? 'Huidige stelling klaargezet in Play & Spar — kies kleur/engine en start direct.'
          : 'Current position ready in Play & Spar — pick color/engine and start playing.',
        'info'
      );
    });
  }, [transitionStudioModeRef, setIsAnalyzing, applyWorkspacePreset, lang, showToast]);

  const handleSparFromNode = useCallback(
    (nodeId: string) => {
      transitionStudioModeRef.current('sparring', () => {
        setTree((t) => navigateToNode(t, nodeId));
        applyWorkspacePreset('arena');
        showToast(
          lang === 'nl'
            ? 'Stelling geladen in Play & Spar — start direct vanaf deze zet.'
            : 'Position loaded in Play & Spar — start directly from this move.',
          'info'
        );
      });
    },
    [transitionStudioModeRef, setTree, applyWorkspacePreset, lang, showToast]
  );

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
    const tc = playSession?.timeControl;
    const whiteMs = playSession?.whiteTimeMs ?? 0;
    const blackMs = playSession?.blackTimeMs ?? 0;
    cancelAllPlayRequests();
    activePlaySessionIdRef.current = null;
    setHintArrow(null);
    setPlaySession(null);
    if (engineMatchRef.current?.status === 'running') {
      stopActiveEngineMatchNow();
    }
    if (tc) {
      setTree((prev) => {
        let next = prev.headers.TimeControl
          ? prev
          : updateGameHeaders(prev, {
              TimeControl: `${tc.initialSec}+${tc.incrementSec}`,
            });
        const cur = next.nodes[next.currentNodeId];
        if (cur && cur.id !== next.rootId && !cur.comment?.includes('[%clk')) {
          const ms = cur.turnBefore === 'b' ? blackMs : whiteMs;
          const clkTag = formatPgnClockTag(ms);
          const nextComment = cur.comment?.trim() ? `${cur.comment.trim()} ${clkTag}` : clkTag;
          next = setNodeComment(next, cur.id, nextComment);
        }
        return next;
      });
    }
    setIsAnalyzing(true);
    applyWorkspacePreset('analysis');
  }, [
    playSession?.timeControl,
    playSession?.whiteTimeMs,
    playSession?.blackTimeMs,
    applyWorkspacePreset,
    cancelAllPlayRequests,
    stopActiveEngineMatchNow,
    setIsAnalyzing,
    setTree,
  ]);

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
    [userProfile, lang, showToast, setUserProfile]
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
    [userProfile, lang, showToast, setUserProfile]
  );

  const handleToggleSyncProfileElo = useCallback(
    (enabled: boolean) => {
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
    },
    [setUserProfile]
  );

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

      transitionStudioModeRef.current('engine_match', () => {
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

              updateEngineMatchSync((prev) =>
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
                const isNewForWorker = activeContender === 'A' ? firstMoveA : firstMoveB;
                if (activeContender === 'A') firstMoveA = false;
                else firstMoveB = false;

                updateEngineMatchSync((prev) =>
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
                    ? ({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const)[
                        res.bestMove[4] as 'q' | 'r' | 'b' | 'n'
                      ]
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

                updateEngineMatchSync((prev) =>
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

              const nextMatchState = updateEngineMatchSync((prev) => {
                if (!prev || prev.matchId !== matchId) return prev;
                return {
                  ...prev,
                  games: [...prev.games, gameRecord],
                };
              });

              if (nextMatchState?.pauseAfterCurrentGame) {
                break;
              }
              if (config.sprt?.enabled && nextMatchState) {
                const sprt = computeSprtStatus(
                  nextMatchState.games,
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
              updateEngineMatchSync((prev) => {
                if (!prev || prev.matchId !== matchId) return prev;
                const sprtDone =
                  Boolean(prev.config.sprt?.enabled) &&
                  computeSprtStatus(prev.games, prev.config.sprt!, prev.config.swapColors).status !==
                    'running';
                const isComplete = prev.games.length >= prev.config.totalGames || sprtDone;
                return {
                  ...prev,
                  status: isComplete ? 'finished' : 'stopped',
                  telemetry: { ...prev.telemetry, thinkingContender: null },
                };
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
      });
    },
    [
      engineConfigsRef,
      userProfile.defaultSite,
      soundEnabled,
      lang,
      langRef,
      showToast,
      transitionStudioModeRef,
      setTree,
      updateEngineMatchSync,
    ]
  );

  const handleTogglePauseMatchAfterGame = useCallback(() => {
    updateEngineMatchSync((prev) =>
      prev ? { ...prev, pauseAfterCurrentGame: !prev.pauseAfterCurrentGame } : null
    );
  }, [updateEngineMatchSync]);

  const handleStopEngineMatch = useCallback(() => {
    stopActiveEngineMatchNow();
    showToast(
      lang === 'nl' ? 'Engine Match afgebroken.' : 'Engine Match aborted.',
      'info'
    );
  }, [stopActiveEngineMatchNow, lang, showToast]);

  const handleExitEngineMatchToSetup = useCallback(() => {
    stopActiveEngineMatchNow();
    updateEngineMatchSync(() => null);
  }, [stopActiveEngineMatchNow, updateEngineMatchSync]);

  const handleSelectMatchGame = useCallback(
    (game: EngineMatchGameRecord) => {
      const imported = importPgnToTree(game.pgn);
      if (imported) {
        setTree(stepToEnd(imported));
      }
    },
    [setTree]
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

  return {
    playSession,
    hintArrow,
    setHintArrow,
    hintLoading,
    ratingLedger,
    showPlayerRatingModal,
    setShowPlayerRatingModal,
    engineMatch,
    sparringPromotionMode,
    eboardClockPausedForSync,
    resolveSparringMovePromotion,
    isSparringOrMatchActiveForTransition,
    cleanupSparringAndMatchForTransition,
    applySparringPlayerMoveIncrement,
    stopActiveEngineMatchNow,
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
  };
}
