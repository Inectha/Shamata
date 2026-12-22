import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PanelId } from '../components/StudioTopBar';
import type { BroadcastAnalysisReport } from '../core/broadcastAnalysis';
import { getSoundKindForSan, getTurnFromFen, playMoveOnFen, playUciOnFen } from '../core/chessRules';
import {
  build360DrillSession,
  convertPlanItemTo360DrillItem,
  evaluateDrill360Attempt,
  extractDrill360CandidatesFromTree,
  extractFirstYourPlanItems,
  type Drill360Item,
  type FirstYourPlanItem,
  type ThinkingSkipTag,
} from '../core/drill360';
import { createEmptyGameTree, importPgnToTree, navigateToNode } from '../core/gameTree';
import { t } from '../core/i18n';
import { playChessSound } from '../core/soundEffects';
import type { TransitionStudioModeFn } from '../core/storageKeys';
import { computeSpoilerLockState, type SpoilerLockState } from '../core/studioModeGuards';
import type {
  GameTree,
  LanguageId,
  PieceRole,
  SavedLibraryGame,
} from '../types/chess';
import type { DiagnosticDimensionId } from '../core/playerDiagnosticReport';

const DRILL_360_STORAGE_KEY = 'shamata.drill360Queue.v1';

export interface FirstYourPlanSession {
  items: FirstYourPlanItem[];
  index: number;
  baseTree: GameTree;
}

export interface Drill360SessionState {
  items: Drill360Item[];
  index: number;
  solvedCount: number;
  revealed: boolean;
  lastAttempt: {
    correct: boolean;
    pickedBlunderTrap: boolean;
    chosenLabel: string;
    recommendedSan: string;
  } | null;
}

export interface UseTrainingSessionDeps {
  lang: LanguageId;
  tree: GameTree;
  setTree: React.Dispatch<React.SetStateAction<GameTree>>;
  broadcastReport: BroadcastAnalysisReport | null;
  savedGames: SavedLibraryGame[];
  soundEnabled: boolean;
  setFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
  onOpenPanel: (panelId: PanelId) => void;
  transitionStudioModeRef: React.MutableRefObject<TransitionStudioModeFn>;
  onTrainingRevealChange?: (revealed: boolean) => void;
}

export interface UseTrainingSessionResult {
  firstPlanSession: FirstYourPlanSession | null;
  activeFirstPlanItem: FirstYourPlanItem | null;
  canStartFirstYourPlan: boolean;
  drill360Session: Drill360SessionState | null;
  activeDrill360Item: Drill360Item | null;
  custom360QueueCount: number;
  isTrainingRevealed: boolean;
  trainingSpoilerLock: SpoilerLockState;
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
  handleTrainingBoardMove: (from: string, to: string, promotion?: PieceRole) => boolean;
}

export function useTrainingSession(deps: UseTrainingSessionDeps): UseTrainingSessionResult {
  const {
    lang,
    tree,
    setTree,
    broadcastReport,
    savedGames,
    soundEnabled,
    setFlipped,
    showToast,
    onOpenPanel,
    transitionStudioModeRef,
    onTrainingRevealChange,
  } = deps;

  const [firstPlanSession, setFirstPlanSession] = useState<FirstYourPlanSession | null>(null);
  const [drill360Session, setDrill360Session] = useState<Drill360SessionState | null>(null);
  const [custom360Queue, setCustom360Queue] = useState<Drill360Item[]>(() => {
    try {
      const raw = localStorage.getItem(DRILL_360_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Drill360Item[]) : [];
    } catch {
      return [];
    }
  });

  const availablePlanItems = extractFirstYourPlanItems(
    broadcastReport?.tree ?? tree,
    broadcastReport?.turningPoints
  );
  const canStartFirstYourPlan = availablePlanItems.length > 0;

  const activeFirstPlanItem = firstPlanSession
    ? firstPlanSession.items[firstPlanSession.index] ?? null
    : null;
  const activeDrill360Item = drill360Session
    ? drill360Session.items[drill360Session.index] ?? null
    : null;

  const isTrainingRevealed = Boolean(
    (activeFirstPlanItem && !activeFirstPlanItem.evalSpoilerLocked) ||
      (drill360Session && drill360Session.revealed)
  );

  const trainingSpoilerLock = computeSpoilerLockState({
    firstPlanEvalSpoilerLocked: Boolean(activeFirstPlanItem?.evalSpoilerLocked),
    drill360Active: Boolean(drill360Session),
    drill360Revealed: Boolean(drill360Session?.revealed),
  });

  const onTrainingRevealChangeRef = useRef(onTrainingRevealChange);
  onTrainingRevealChangeRef.current = onTrainingRevealChange;
  useEffect(() => {
    onTrainingRevealChangeRef.current?.(isTrainingRevealed);
  }, [isTrainingRevealed]);

  const syncBoardToFirstPlanItem = useCallback(
    (baseTree: GameTree, item: FirstYourPlanItem) => {
      setFlipped(item.color === 'b');
      if (item.beforeNodeId && baseTree.nodes[item.beforeNodeId]) {
        setTree(navigateToNode(baseTree, item.beforeNodeId));
      } else {
        setTree(
          createEmptyGameTree(item.fen, {
            ...baseTree.headers,
            Event: t(lang, 'firstPlanSpoilerBadge'),
          })
        );
      }
    },
    [lang, setFlipped, setTree]
  );

  const handleStartFirstYourPlan = useCallback(
    (sourceReport?: BroadcastAnalysisReport | null) => {
      const effReport = sourceReport !== undefined ? sourceReport : broadcastReport;
      const baseTree = effReport?.tree ?? tree;
      const items = extractFirstYourPlanItems(baseTree, effReport?.turningPoints);
      if (items.length === 0) return;

      transitionStudioModeRef.current('analysis', () => {
        setDrill360Session(null);
        setFirstPlanSession({ items, index: 0, baseTree });
        syncBoardToFirstPlanItem(baseTree, items[0]);
        onOpenPanel('studio');
      });
    },
    [broadcastReport, tree, transitionStudioModeRef, syncBoardToFirstPlanItem, onOpenPanel]
  );

  const handleFirstPlanSelectTag = useCallback((tag: ThinkingSkipTag) => {
    setFirstPlanSession((prev) => {
      if (!prev) return null;
      const nextItems = prev.items.map((it, idx) =>
        idx === prev.index
          ? { ...it, skipTag: it.skipTag === tag ? undefined : tag }
          : it
      );
      return { ...prev, items: nextItems };
    });
  }, []);

  const handleFirstPlanReveal = useCallback(() => {
    setFirstPlanSession((prev) => {
      if (!prev) return null;
      const nextItems = prev.items.map((it, idx) =>
        idx === prev.index ? { ...it, evalSpoilerLocked: false } : it
      );
      return { ...prev, items: nextItems };
    });
  }, []);

  const handleStopFirstYourPlan = useCallback(() => {
    setFirstPlanSession(null);
  }, []);

  const handleFirstPlanNext = useCallback(() => {
    setFirstPlanSession((prev) => {
      if (!prev) return null;
      const nextIdx = prev.index + 1;
      if (nextIdx >= prev.items.length) {
        return null;
      }
      const nextItem = prev.items[nextIdx];
      syncBoardToFirstPlanItem(prev.baseTree, nextItem);
      return { ...prev, index: nextIdx };
    });
  }, [syncBoardToFirstPlanItem]);

  const handleAddActivePlanTo360 = useCallback(() => {
    if (!activeFirstPlanItem) return;
    const card = convertPlanItemTo360DrillItem(activeFirstPlanItem);
    setCustom360Queue((prev) => {
      const deduped = [card, ...prev.filter((x) => x.id !== card.id)].slice(0, 120);
      try {
        localStorage.setItem(DRILL_360_STORAGE_KEY, JSON.stringify(deduped));
      } catch {
        // ignore storage quota
      }
      return deduped;
    });
    showToast(t(lang, 'firstPlanAdded360Toast'), 'success');
  }, [activeFirstPlanItem, lang, showToast]);

  const loadDrill360CardOnBoard = useCallback(
    (card: Drill360Item, idx: number, total: number) => {
      const side = getTurnFromFen(card.fen);
      setFlipped(side === 'b');
      setTree(
        createEmptyGameTree(card.fen, {
          Event: `${t(lang, 'drill360HeaderTitle')} · ${idx + 1}/${total}`,
          White: side === 'w' ? (lang === 'nl' ? 'Aan zet' : 'To Move') : 'Shamata 360',
          Black: side === 'b' ? (lang === 'nl' ? 'Aan zet' : 'To Move') : 'Shamata 360',
        })
      );
    },
    [lang, setFlipped, setTree]
  );

  const handleStart360Drill = useCallback(
    (count = 10, focusDimension: DiagnosticDimensionId | null = null) => {
      // Gather user's own analyzed game & saved games candidates alongside custom queue
      const localPool: Drill360Item[] = [
        ...custom360Queue,
        ...extractDrill360CandidatesFromTree(tree, 'active'),
      ];
      for (const sg of savedGames.slice(0, 12)) {
        const parsed = importPgnToTree(sg.pgn);
        if (parsed) {
          localPool.push(...extractDrill360CandidatesFromTree(parsed, sg.id));
        }
      }

      if (focusDimension) {
        const preferTactical =
          focusDimension === 'tactics' ||
          focusDimension === 'conversion' ||
          focusDimension === 'resourcefulness';
        localPool.sort((a, b) => {
          const score = (it: Drill360Item): number => {
            if (preferTactical) {
              return it.kind === 'blunder_preventer' || it.kind === 'missed_tactic' ? 0 : 1;
            }
            return it.kind === 'quiet_control' ? 0 : 1;
          };
          return score(a) - score(b);
        });
      }

      const items = build360DrillSession(localPool, count);
      if (items.length === 0) return;

      transitionStudioModeRef.current('drill', () => {
        setFirstPlanSession(null);
        setDrill360Session({
          items,
          index: 0,
          solvedCount: 0,
          revealed: false,
          lastAttempt: null,
        });
        loadDrill360CardOnBoard(items[0], 0, items.length);
        onOpenPanel('preparation');
        if (focusDimension) {
          const label = focusDimension.replace('_', ' ');
          showToast(
            lang === 'nl'
              ? `360-drill gestart met focus op ${label}.`
              : `Started 360 drill focused on ${label}.`,
            'info'
          );
        }
      });
    },
    [custom360Queue, tree, savedGames, transitionStudioModeRef, loadDrill360CardOnBoard, onOpenPanel, showToast, lang]
  );

  const handleSubmit360Attempt = useCallback(
    (moveUciOrQuietAction: string) => {
      setDrill360Session((prev) => {
        if (!prev || prev.revealed) return prev;
        const item = prev.items[prev.index];
        if (!item) return prev;

        const res = evaluateDrill360Attempt(item, moveUciOrQuietAction);
        const isQuietPass = moveUciOrQuietAction === 'quiet_solid';
        const playedAttempt = isQuietPass ? null : playUciOnFen(item.fen, moveUciOrQuietAction);
        const chosenLabel = isQuietPass
          ? t(lang, 'drill360QuietPassBtn')
          : (playedAttempt?.san ?? moveUciOrQuietAction);
        const recUci = item.acceptedMovesUci[0] ?? '';
        const recommendedSan = playUciOnFen(item.fen, recUci)?.san ?? recUci;

        if (res.correct) {
          playChessSound(playedAttempt ? getSoundKindForSan(playedAttempt.san) : 'move', soundEnabled);
        } else {
          playChessSound('illegal', soundEnabled);
        }

        return {
          ...prev,
          solvedCount: prev.solvedCount + (res.correct ? 1 : 0),
          revealed: true,
          lastAttempt: {
            correct: res.correct,
            pickedBlunderTrap: res.pickedBlunderTrap,
            chosenLabel,
            recommendedSan,
          },
        };
      });
    },
    [lang, soundEnabled]
  );

  const handleNext360Card = useCallback(() => {
    setDrill360Session((prev) => {
      if (!prev) return null;
      const nextIdx = prev.index + 1;
      if (nextIdx >= prev.items.length) {
        playChessSound('gameEnd', soundEnabled);
        return null;
      }
      const nextCard = prev.items[nextIdx];
      loadDrill360CardOnBoard(nextCard, nextIdx, prev.items.length);
      return {
        ...prev,
        index: nextIdx,
        revealed: false,
        lastAttempt: null,
      };
    });
  }, [loadDrill360CardOnBoard, soundEnabled]);

  const handleStop360Drill = useCallback(() => {
    setDrill360Session(null);
  }, []);

  const handleTrainingBoardMove = useCallback(
    (from: string, to: string, promotion?: PieceRole): boolean => {
      // 1. Intercept board move during spoiler-locked "Eerst Jouw Plan"
      if (firstPlanSession) {
        const curItem = firstPlanSession.items[firstPlanSession.index];
        if (curItem && curItem.evalSpoilerLocked) {
          const played = playMoveOnFen(curItem.fen, from, to, promotion);
          if (!played) return true;
          playChessSound(getSoundKindForSan(played.san), soundEnabled);
          setFirstPlanSession((prev) => {
            if (!prev) return null;
            const nextItems = prev.items.map((it, idx) =>
              idx === prev.index
                ? {
                    ...it,
                    userHypothesisUci: played.uci,
                    userHypothesisSan: played.san,
                    evalSpoilerLocked: false,
                  }
                : it
            );
            return { ...prev, items: nextItems };
          });
          return true;
        }
      }

      // 2. Intercept board move during active 360 Decision Drill / Blunder Preventer
      if (drill360Session && !drill360Session.revealed) {
        const curCard = drill360Session.items[drill360Session.index];
        if (!curCard) return true;
        const played = playMoveOnFen(curCard.fen, from, to, promotion);
        if (!played) return true;
        handleSubmit360Attempt(played.uci);
        return true;
      }

      return false;
    },
    [firstPlanSession, drill360Session, soundEnabled, handleSubmit360Attempt]
  );

  return {
    firstPlanSession,
    activeFirstPlanItem,
    canStartFirstYourPlan,
    drill360Session,
    activeDrill360Item,
    custom360QueueCount: custom360Queue.length,
    isTrainingRevealed,
    trainingSpoilerLock,
    handleStartFirstYourPlan,
    handleFirstPlanSelectTag,
    handleFirstPlanReveal,
    handleFirstPlanNext,
    handleStopFirstYourPlan,
    handleAddActivePlanTo360,
    handleStart360Drill,
    handleSubmit360Attempt,
    handleNext360Card,
    handleStop360Drill,
    handleTrainingBoardMove,
  };
}
