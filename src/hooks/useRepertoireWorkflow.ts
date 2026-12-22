import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getSoundKindForSan, getTurnFromFen, playSanOnFen } from '../core/chessRules';
import {
  addMoveAtNode,
  addMoveToTree,
  createEmptyGameTree,
  exportTreeToPgn,
  getMainlineNodes,
  importPgnToTree,
  navigateToNode,
  setNodeComment,
} from '../core/gameTree';
import { buildRepertoirePdfHtml } from '../core/pdfExport';
import { t } from '../core/i18n';
import {
  accumulateActiveThinkInterval,
  ensureFsrsCardStateSafe,
  type FsrsOverrideBanner,
} from './useRepertoireFsrsHelpers';
import {
  buildLineDrillQueue,
  buildPrefixTreeToNode,
  buildSrsDrillQueue,
  buildTranspositionSrsKey,
  computeChapterSrsSummary,
  ensureFsrsCardState,
  extractNoveltyScanPositionsWithMeta,
  extractPromotionFromUci,
  makeSrsCardKey,
  mergePgnIntoTree,
  migrateSrsStoreToFsrs6,
  recordFsrsSrsReview,
  resetChapterSrsProgress,
  resolveSrsCardProgress,
  type RepertoireDecisionNode,
  type SrsCardProgress,
  type SrsProgressStore,
} from '../core/repertoireSrs';
import {
  evaluateChessAutoGrade,
  FSRS_DEFAULT_RETENTION,
  sanitizeTargetRetention,
  type FsrsRating,
} from '../core/repertoireFsrs';
import { DEFAULT_REPERTOIRE_CHAPTERS } from '../core/sampleGames';
import { playChessSound } from '../core/soundEffects';
import {
  STORAGE_KEYS,
  sanitizePgnFilenamePart,
  type TransitionStudioModeFn,
} from '../core/storageKeys';
import type {
  GameTree,
  LanguageId,
  OpeningInfo,
  PieceColor,
  PieceRole,
  RepertoireChapter,
  RepertoireNoveltyScanResponse,
  UserPlayerProfile,
} from '../types/chess';

export interface ActiveDrillState {
  chapterId: string;
  chapterTitle?: string;
  targetRetention?: number;
  mode?: 'line' | 'srs' | 'random';
  drillTree: GameTree;
  cursorNodeId: string;
  queue?: RepertoireDecisionNode[];
  queueIndex?: number;
  currentPathSan?: string;
  side: PieceColor;
  solvedMoves: number;
  totalPlayerMoves: number;
  feedback: 'waiting' | 'correct' | 'wrong' | 'completed' | 'good_alternative';
  expectedHintSan?: string;
  hintLevel?: 0 | 1 | 2;
  wrongAttempts?: number;
  usedFreeAltRetry?: boolean;
  cardFailed?: boolean;
  lastFsrsOverride?: FsrsOverrideBanner | null;
}

export interface UseRepertoireWorkflowDeps {
  lang: LanguageId;
  tree: GameTree;
  setTree: React.Dispatch<React.SetStateAction<GameTree>>;
  opening: OpeningInfo | null;
  userProfile: UserPlayerProfile;
  soundEnabled: boolean;
  setFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
  transitionStudioModeRef: React.MutableRefObject<TransitionStudioModeFn>;
  eboardActive?: boolean;
  eboardSynced?: boolean;
  eboardFirstPieceLiftMs?: number | null;
  onEBoardQueueOpponentMove?: (uci: string, nextFen: string) => void;
}

export interface UseRepertoireWorkflowResult {
  repertoire: RepertoireChapter[];
  srsStore: SrsProgressStore;
  activeDrill: ActiveDrillState | null;
  setActiveDrill: React.Dispatch<React.SetStateAction<ActiveDrillState | null>>;
  fsrsOverrideDurationMs: number;
  setFsrsOverridePaused: (reason: 'hover' | 'focus', paused: boolean) => void;
  dismissFsrsOverride: () => void;
  handleSaveCurrentTreeToRepertoire: (title: string, side: PieceColor, notes: string) => void;
  handleQuickAddCurrentLineToRepertoire: () => string | null;
  handleSavePgnToRepertoire: (title: string, side: PieceColor, pgn: string, notes?: string) => void;
  handleExportRepertoireChapterPgn: (chapter: RepertoireChapter) => Promise<void>;
  handleExportRepertoireChapterPdf: (chapter: RepertoireChapter) => Promise<void>;
  handleUpdateRepertoireChapterMeta: (
    id: string,
    patch: Partial<Pick<RepertoireChapter, 'title' | 'side' | 'eco' | 'notes' | 'targetRetention'>>
  ) => void;
  handleUpdateChapterFromCurrentTree: (chapterId: string) => void;
  handleImportPgnToRepertoire: () => Promise<void>;
  handleResetChapterSrs: (chapter: RepertoireChapter) => void;
  handleMergePgnIntoChapter: (
    chapterId: string,
    pgnText: string
  ) => { ok: boolean; addedMoves: number; error?: string };
  handleDeleteRepertoireChapter: (id: string) => void;
  handleAddDeviationToRepertoireChapter: (
    chapterId: string,
    nodeId: string,
    dbMoveSan: string,
    samplePlayers: string,
    latestDate: string
  ) => boolean;
  handleLoadRepertoireChapter: (chapter: RepertoireChapter) => void;
  handleOpenChapterTreeAtNode: (chapter: RepertoireChapter, nodeId?: string) => void;
  handleStartRepertoireDrill: (
    chapter: RepertoireChapter,
    mode?: 'line' | 'srs' | 'random'
  ) => void;
  handleStartRepertoireLineDrill: (chapter: RepertoireChapter, leafNodeId: string) => void;
  handleScanRepertoireNovelties: (
    chapter: RepertoireChapter,
    opts?: { minGames?: number; minElo?: number; minYear?: number }
  ) => Promise<RepertoireNoveltyScanResponse | null>;
  handleStopRepertoireDrill: () => void;
  handleDrillBoardMove: (from: string, to: string, promotion?: PieceRole) => boolean;
  handleRequestDrillHint: (level?: 1 | 2) => void;
  handleOverrideLastFsrsRating: (rating: FsrsRating) => void;
}

export function useRepertoireWorkflow(
  deps: UseRepertoireWorkflowDeps
): UseRepertoireWorkflowResult {
  const {
    lang,
    tree,
    setTree,
    opening,
    userProfile,
    soundEnabled,
    setFlipped,
    showToast,
    transitionStudioModeRef,
    eboardActive = false,
    eboardSynced = true,
    eboardFirstPieceLiftMs = null,
    onEBoardQueueOpponentMove,
  } = deps;

  const eboardActiveRef = useRef(eboardActive);
  eboardActiveRef.current = eboardActive;
  const eboardSyncedRef = useRef(eboardSynced);
  eboardSyncedRef.current = eboardSynced;

  const [repertoire, setRepertoire] = useState<RepertoireChapter[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.REPERTOIRE);
      return saved ? (JSON.parse(saved) as RepertoireChapter[]) : DEFAULT_REPERTOIRE_CHAPTERS;
    } catch {
      return DEFAULT_REPERTOIRE_CHAPTERS;
    }
  });
  const [srsStore, setSrsStore] = useState<SrsProgressStore>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.REPERTOIRE_SRS);
      const parsed = saved ? (JSON.parse(saved) as SrsProgressStore) : {};
      return migrateSrsStoreToFsrs6(parsed).store;
    } catch {
      return {};
    }
  });
  const repertoireHydratedRef = useRef(false);
  const thinkTrackerRef = useRef<{
    activeMs: number;
    wasAfk: boolean;
    lastTickAt: number;
    paused: boolean;
  }>({ activeMs: 0, wasAfk: false, lastTickAt: Date.now(), paused: false });
  const overrideTimerRef = useRef<number | null>(null);
  const overrideMetaRef = useRef<{
    cardKey: string;
    remainingMs: number;
    startedAt: number | null;
    scheduledAtMs: number;
    hovered: boolean;
    focused: boolean;
  } | null>(null);
  const prevFirstPieceLiftMsRef = useRef<number | null>(eboardFirstPieceLiftMs);

  const resetCardThinkTimer = useCallback(() => {
    thinkTrackerRef.current = {
      activeMs: 0,
      wasAfk: false,
      lastTickAt: Date.now(),
      paused: Boolean(eboardActiveRef.current && !eboardSyncedRef.current),
    };
  }, []);

  // Hydrate or migrate Repertoire & SRS from localStorage (~5MB cap) into userData file storage
  useEffect(() => {
    let cancelled = false;
    if (!window.shamata?.repertoireLoadState) {
      repertoireHydratedRef.current = true;
      return;
    }
    void window.shamata
      .repertoireLoadState()
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.found) {
          if (Array.isArray(res.repertoire)) {
            setRepertoire(res.repertoire);
          }
          if (res.srsStore && typeof res.srsStore === 'object') {
            const migrated = migrateSrsStoreToFsrs6(res.srsStore as SrsProgressStore);
            setSrsStore(migrated.store);
          }
        } else if (res.ok && !res.found) {
          // One-time safe migration of existing localStorage state into userData
          void window.shamata?.repertoireSaveState?.({
            repertoire,
            srsStore: srsStore as unknown as Record<string, unknown>,
          });
        }
      })
      .finally(() => {
        if (!cancelled) repertoireHydratedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!repertoireHydratedRef.current || !window.shamata?.repertoireSaveState) return;
    void window.shamata.repertoireSaveState({
      repertoire,
      srsStore: srsStore as unknown as Record<string, unknown>,
    });
  }, [repertoire, srsStore]);

  const [activeDrill, setActiveDrill] = useState<ActiveDrillState | null>(null);

  const handleSaveCurrentTreeToRepertoire = useCallback(
    (title: string, side: PieceColor, notes: string) => {
      const pgn = exportTreeToPgn(tree);
      const nextChapter: RepertoireChapter = {
        id: `rep_${Date.now().toString(36)}`,
        title,
        side,
        eco: opening?.eco,
        pgn,
        notes,
        updatedAt: Date.now(),
      };
      setRepertoire((prev) => {
        const updated = [nextChapter, ...prev];
        try {
          localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(updated));
        } catch {
          // persisted in userData via IPC
        }
        return updated;
      });
      showToast(
        lang === 'nl'
          ? `Repertoire-hoofdstuk "${title}" bewaard.`
          : `Repertoire chapter "${title}" saved.`,
        'success'
      );
    },
    [tree, opening, lang, showToast]
  );

  const handleQuickAddCurrentLineToRepertoire = useCallback((): string | null => {
    const pgn = exportTreeToPgn(tree);
    const curNode = tree.nodes[tree.currentNodeId];
    const side: PieceColor =
      curNode?.turnBefore ??
      getTurnFromFen(curNode?.fen ?? tree.nodes[tree.rootId]?.fen ?? '');
    const defaultTitle = opening
      ? `${opening.eco} ${opening.name}`
      : tree.headers.White &&
          tree.headers.Black &&
          tree.headers.White !== 'White' &&
          tree.headers.Black !== 'Black'
        ? `${tree.headers.White} – ${tree.headers.Black}`
        : lang === 'nl'
          ? 'Studio Analyse Lijn'
          : 'Studio Analysis Line';

    const existing =
      (opening?.eco
        ? repertoire.find((c) => c.eco === opening.eco && c.side === side)
        : undefined) ?? repertoire.find((c) => c.title === defaultTitle && c.side === side);

    if (existing) {
      const baseTree = importPgnToTree(existing.pgn) ?? createEmptyGameTree();
      const merged = mergePgnIntoTree(baseTree, pgn);
      const nextPgn = merged.ok ? exportTreeToPgn(merged.tree) : pgn;
      setRepertoire((prev) => {
        const updated = prev.map((c) =>
          c.id === existing.id
            ? { ...c, pgn: nextPgn, eco: existing.eco ?? opening?.eco, updatedAt: Date.now() }
            : c
        );
        try {
          localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(updated));
        } catch {
          // persisted in userData via IPC
        }
        return updated;
      });
      showToast(t(lang, 'nextStepAddedToRepertoireToast'), 'success');
      return existing.id;
    }

    const newId = `rep_${Date.now().toString(36)}`;
    const notesParts = [
      opening ? `${opening.eco} · ${opening.name}` : '',
      tree.headers.TimeControl ? `TimeControl: ${tree.headers.TimeControl}` : '',
    ].filter(Boolean);
    const nextChapter: RepertoireChapter = {
      id: newId,
      title: defaultTitle,
      side,
      eco: opening?.eco ?? tree.headers.ECO,
      pgn,
      notes: notesParts.join(' · '),
      updatedAt: Date.now(),
    };
    setRepertoire((prev) => {
      const updated = [nextChapter, ...prev];
      try {
        localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(updated));
      } catch {
        // persisted in userData via IPC
      }
      return updated;
    });
    showToast(t(lang, 'nextStepAddedToRepertoireToast'), 'success');
    return newId;
  }, [tree, opening, lang, repertoire, showToast]);

  const handleSavePgnToRepertoire = useCallback(
    (title: string, side: PieceColor, pgn: string, notes = '') => {
      const trimmedTitle =
        title.trim() || (lang === 'nl' ? 'Live Broadcast Lijn' : 'Live Broadcast Line');
      const parsedTree = importPgnToTree(pgn);
      if (!parsedTree) {
        showToast(
          lang === 'nl' ? 'Ongeldige PGN voor repertoire.' : 'Invalid PGN for repertoire.',
          'error'
        );
        return;
      }
      const nextChapter: RepertoireChapter = {
        id: `rep_${Date.now().toString(36)}`,
        title: trimmedTitle,
        side,
        eco: parsedTree.headers.ECO || undefined,
        pgn: exportTreeToPgn(parsedTree),
        notes,
        updatedAt: Date.now(),
      };
      setRepertoire((prev) => {
        const updated = [nextChapter, ...prev];
        try {
          localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(updated));
        } catch {
          // persisted in userData via IPC
        }
        return updated;
      });
      showToast(
        lang === 'nl'
          ? `Repertoire-hoofdstuk "${trimmedTitle}" bewaard.`
          : `Repertoire chapter "${trimmedTitle}" saved.`,
        'success'
      );
    },
    [lang, showToast]
  );

  const handleExportRepertoireChapterPgn = useCallback(
    async (chapter: RepertoireChapter) => {
      if (!window.shamata) return;
      const safeTitle = sanitizePgnFilenamePart(chapter.title, 'repertoire');
      const res = await window.shamata.savePgnFile({
        defaultName: `${safeTitle}.pgn`,
        content: chapter.pgn,
      });
      if (res.saved) {
        showToast(
          lang === 'nl'
            ? `Repertoire-hoofdstuk "${chapter.title}" geëxporteerd.`
            : `Repertoire chapter "${chapter.title}" exported.`,
          'success'
        );
      } else if (!res.canceled && res.error) {
        showToast(
          lang === 'nl' ? `Opslaan mislukt: ${res.error}` : `Save failed: ${res.error}`,
          'error'
        );
      }
    },
    [lang, showToast]
  );

  const handleExportRepertoireChapterPdf = useCallback(
    async (chapter: RepertoireChapter) => {
      if (!window.shamata?.exportPdf) return;
      const repTree = importPgnToTree(chapter.pgn);
      const srsSummary = repTree
        ? computeChapterSrsSummary(chapter, repTree, srsStore)
        : null;
      const htmlContent = buildRepertoirePdfHtml(chapter, lang, srsSummary, { userProfile });
      const safeTitle = sanitizePgnFilenamePart(chapter.title, 'repertoire-workbook');
      const res = await window.shamata.exportPdf({
        defaultName: `${safeTitle}.pdf`,
        htmlContent,
        lang,
      });
      if (res.saved) {
        showToast(
          lang === 'nl'
            ? 'Repertoire-werkboek geëxporteerd als PDF.'
            : 'Repertoire workbook exported as PDF.',
          'success'
        );
      } else if (!res.canceled && res.error) {
        showToast(
          lang === 'nl' ? `PDF-export mislukt: ${res.error}` : `PDF export failed: ${res.error}`,
          'error'
        );
      }
    },
    [srsStore, userProfile, lang, showToast]
  );

  const handleUpdateRepertoireChapterMeta = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<RepertoireChapter, 'title' | 'side' | 'eco' | 'notes' | 'targetRetention'>
      >
    ) => {
      let cleanPatch = patch;
      if (patch.targetRetention !== undefined) {
        const checked = sanitizeTargetRetention(patch.targetRetention);
        cleanPatch = { ...patch, targetRetention: checked.retention };
        if (checked.blockedAboveCap) {
          showToast(t(lang, 'fsrsRetentionCapWarning'), 'info');
        }
      }
      setRepertoire((prev) => {
        const updated = prev.map((c) =>
          c.id === id ? { ...c, ...cleanPatch, updatedAt: Date.now() } : c
        );
        try {
          localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(updated));
        } catch {
          // persisted in userData via IPC
        }
        return updated;
      });
    },
    [lang, showToast]
  );

  const handleUpdateChapterFromCurrentTree = useCallback(
    (chapterId: string) => {
      const pgn = exportTreeToPgn(tree);
      setRepertoire((prev) => {
        const updated = prev.map((c) =>
          c.id === chapterId
            ? { ...c, pgn, eco: opening?.eco ?? c.eco, updatedAt: Date.now() }
            : c
        );
        try {
          localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(updated));
        } catch {
          // persisted in userData via IPC
        }
        return updated;
      });
      showToast(
        lang === 'nl'
          ? 'Repertoire-hoofdstuk bijgewerkt vanuit huidige analyseboom.'
          : 'Repertoire chapter updated from current analysis tree.',
        'success'
      );
    },
    [tree, opening, lang, showToast]
  );

  const handleImportPgnToRepertoire = useCallback(async () => {
    if (!window.shamata?.openPgnFile) return;
    const file = await window.shamata.openPgnFile();
    if (!file || file.tooLarge || !file.content) return;
    const parsedTree = importPgnToTree(file.content);
    if (!parsedTree) {
      showToast(
        lang === 'nl' ? 'Ongeldig PGN-bestand voor repertoire.' : 'Invalid PGN file for repertoire.',
        'error'
      );
      return;
    }
    const baseTitle =
      parsedTree.headers.Event && parsedTree.headers.Event !== '?'
        ? parsedTree.headers.Event
        : file.fileName.replace(/\.pgn$/i, '');
    const nextChapter: RepertoireChapter = {
      id: `rep_${Date.now().toString(36)}`,
      title: baseTitle,
      side: parsedTree.headers.Black?.toLowerCase().includes('black') ? 'b' : 'w',
      eco: parsedTree.headers.ECO,
      pgn: exportTreeToPgn(parsedTree),
      notes: '',
      updatedAt: Date.now(),
    };
    setRepertoire((prev) => {
      const updated = [nextChapter, ...prev];
      try {
        localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(updated));
      } catch {
        // persisted in userData via IPC
      }
      return updated;
    });
    showToast(
      lang === 'nl'
        ? `PGN geïmporteerd in Repertoire: "${baseTitle}"`
        : `Imported PGN into Repertoire: "${baseTitle}"`,
      'success'
    );
  }, [lang, showToast]);

  const handleResetChapterSrs = useCallback(
    (chapter: RepertoireChapter) => {
      const parsed = importPgnToTree(chapter.pgn) ?? undefined;
      setSrsStore((prev) => {
        const next = resetChapterSrsProgress(chapter, prev, parsed);
        try {
          localStorage.setItem(STORAGE_KEYS.REPERTOIRE_SRS, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      showToast(
        lang === 'nl'
          ? `SRS-voortgang gereset voor "${chapter.title}".`
          : `SRS progress reset for "${chapter.title}".`,
        'info'
      );
    },
    [lang, showToast]
  );

  const handleMergePgnIntoChapter = useCallback(
    (chapterId: string, pgnText: string): { ok: boolean; addedMoves: number; error?: string } => {
      const target = repertoire.find((c) => c.id === chapterId);
      if (!target) {
        return {
          ok: false,
          addedMoves: 0,
          error: lang === 'nl' ? 'Hoofdstuk niet gevonden.' : 'Chapter not found.',
        };
      }
      const baseTree = importPgnToTree(target.pgn) ?? createEmptyGameTree();
      const res = mergePgnIntoTree(baseTree, pgnText);
      if (!res.ok) {
        return { ok: false, addedMoves: 0, error: res.error };
      }
      const nextPgn = exportTreeToPgn(res.tree);
      setRepertoire((prev) => {
        const updated = prev.map((c) =>
          c.id === chapterId ? { ...c, pgn: nextPgn } : c
        );
        try {
          localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(updated));
        } catch {
          // persisted in userData via IPC
        }
        return updated;
      });
      showToast(
        lang === 'nl'
          ? `${res.addedMoves} nieuwe zetten samengevoegd in "${target.title}".`
          : `Merged ${res.addedMoves} new moves into "${target.title}".`,
        'success'
      );
      return { ok: true, addedMoves: res.addedMoves };
    },
    [lang, repertoire, showToast]
  );

  const handleDeleteRepertoireChapter = useCallback((id: string) => {
    setRepertoire((prev) => {
      const updated = prev.filter((c) => c.id !== id);
      try {
        localStorage.setItem(STORAGE_KEYS.REPERTOIRE, JSON.stringify(updated));
      } catch {
        // persisted in userData via IPC
      }
      return updated;
    });
  }, []);

  const handleAddDeviationToRepertoireChapter = useCallback(
    (
      chapterId: string,
      nodeId: string,
      dbMoveSan: string,
      samplePlayers: string,
      latestDate: string
    ): boolean => {
      const chap = repertoire.find((c) => c.id === chapterId);
      if (!chap) return false;
      const repTree = importPgnToTree(chap.pgn);
      if (!repTree) return false;
      const parentNode = repTree.nodes[nodeId];
      if (!parentNode) return false;
      const played = playSanOnFen(parentNode.fen, dbMoveSan);
      if (!played) return false;
      let nextTree = addMoveAtNode(
        repTree,
        nodeId,
        played.from,
        played.to,
        extractPromotionFromUci(played.uci)
      );
      if (!nextTree) return false;
      const yearStr = latestDate ? latestDate.slice(0, 4) : '';
      const note = samplePlayers
        ? `${samplePlayers}${yearStr ? ` (${yearStr})` : ''}`
        : '';
      if (note && !nextTree.nodes[nextTree.currentNodeId]?.comment?.trim()) {
        nextTree = setNodeComment(nextTree, nextTree.currentNodeId, note);
      }
      const nextPgn = exportTreeToPgn(nextTree);
      setRepertoire((prev) =>
        prev.map((c) => (c.id === chapterId ? { ...c, pgn: nextPgn, updatedAt: Date.now() } : c))
      );
      if (tree.nodes[nodeId]?.fen === parentNode.fen) {
        const synced = addMoveAtNode(
          tree,
          nodeId,
          played.from,
          played.to,
          extractPromotionFromUci(played.uci)
        );
        if (synced) {
          setTree(
            note && !synced.nodes[synced.currentNodeId]?.comment?.trim()
              ? setNodeComment(synced, synced.currentNodeId, note)
              : synced
          );
        }
      }
      showToast(
        lang === 'nl'
          ? `Afwijking ${dbMoveSan} toegevoegd aan "${chap.title}".`
          : `Added deviation ${dbMoveSan} to "${chap.title}".`,
        'success'
      );
      return true;
    },
    [lang, repertoire, showToast, tree, setTree]
  );

  const handleLoadRepertoireChapter = useCallback(
    (chap: RepertoireChapter) => {
      const loaded = importPgnToTree(chap.pgn);
      if (!loaded) return;
      transitionStudioModeRef.current('load_game', () => {
        setFlipped(chap.side === 'b');
        setTree(loaded);
      });
    },
    [setFlipped, setTree, transitionStudioModeRef]
  );

  const handleOpenChapterTreeAtNode = useCallback(
    (chap: RepertoireChapter, nodeId?: string) => {
      const loaded = importPgnToTree(chap.pgn);
      if (!loaded) return;
      transitionStudioModeRef.current('load_game', () => {
        setFlipped(chap.side === 'b');
        setTree(nodeId ? navigateToNode(loaded, nodeId) : loaded);
      });
    },
    [setFlipped, setTree, transitionStudioModeRef]
  );

  const handleStartRepertoireDrill = useCallback(
    (chapter: RepertoireChapter, mode: 'line' | 'srs' | 'random' = 'srs') => {
      const drillTree = importPgnToTree(chapter.pgn);
      if (!drillTree) return;

      transitionStudioModeRef.current('drill', () => {
        setFlipped(chapter.side === 'b');

        if (mode === 'srs') {
          const queue = buildSrsDrillQueue(chapter, drillTree, srsStore, 'srs');
          if (queue.length > 0) {
            const first = queue[0];
            resetCardThinkTimer();
            setTree(
              buildPrefixTreeToNode(drillTree, first.nodeId, `SRS Drill: ${chapter.title}`)
            );
            setActiveDrill({
              chapterId: chapter.id,
              chapterTitle: chapter.title,
              targetRetention: chapter.targetRetention ?? FSRS_DEFAULT_RETENTION,
              mode: 'srs',
              drillTree,
              cursorNodeId: first.nodeId,
              queue,
              queueIndex: 0,
              currentPathSan: first.pathSan,
              side: chapter.side,
              solvedMoves: 0,
              totalPlayerMoves: queue.length,
              feedback: 'waiting',
              hintLevel: 0,
              wrongAttempts: 0,
              usedFreeAltRetry: false,
              expectedHintSan: first.expectedSans.join(' / '),
              lastFsrsOverride: null,
            });
            return;
          }
        }

        const mainline = getMainlineNodes(drillTree);
        const totalPlayerMoves = mainline.filter(
          (n) => n.id !== drillTree.rootId && n.turnBefore === chapter.side
        ).length;

        const startFen = drillTree.nodes[drillTree.rootId].fen;
        let boardTree = createEmptyGameTree(startFen, {
          Event: `${mode === 'random' ? 'Branch Drill' : 'Drill'}: ${chapter.title}`,
          White:
            chapter.side === 'w'
              ? lang === 'nl'
                ? 'Jij (Wit)'
                : 'You (White)'
              : 'Repertoire',
          Black:
            chapter.side === 'b'
              ? lang === 'nl'
                ? 'Jij (Zwart)'
                : 'You (Black)'
              : 'Repertoire',
        });

        let cursorId = drillTree.rootId;
        const rootDrill = drillTree.nodes[cursorId];
        const startTurn = getTurnFromFen(startFen);

        if (startTurn !== chapter.side && rootDrill.children.length > 0) {
          const oppIdx =
            mode === 'random' && rootDrill.children.length > 1
              ? Math.floor(Math.random() * rootDrill.children.length)
              : 0;
          const firstOpp = drillTree.nodes[rootDrill.children[oppIdx]];
          if (firstOpp && firstOpp.from && firstOpp.to) {
            boardTree =
              addMoveToTree(
                boardTree,
                firstOpp.from,
                firstOpp.to,
                extractPromotionFromUci(firstOpp.uci)
              ) ?? boardTree;
            cursorId = firstOpp.id;
          }
        }

        const curDrillNode = drillTree.nodes[cursorId];
        const hintSan = curDrillNode?.children[0]
          ? drillTree.nodes[curDrillNode.children[0]]?.san
          : undefined;

        setTree(boardTree);
        setActiveDrill({
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          mode: mode === 'random' ? 'random' : 'line',
          drillTree,
          cursorNodeId: cursorId,
          side: chapter.side,
          solvedMoves: 0,
          totalPlayerMoves: Math.max(1, totalPlayerMoves),
          feedback: 'waiting',
          expectedHintSan: hintSan,
        });
      });
    },
    [lang, srsStore, setFlipped, setTree, transitionStudioModeRef]
  );

  const handleStartRepertoireLineDrill = useCallback(
    (chap: RepertoireChapter, leafNodeId: string) => {
      const drillTree = importPgnToTree(chap.pgn);
      if (!drillTree) return;
      const queue = buildLineDrillQueue(chap, drillTree, leafNodeId);
      if (queue.length === 0) return;
      transitionStudioModeRef.current('drill', () => {
        setFlipped(chap.side === 'b');
        const first = queue[0];
        setTree(buildPrefixTreeToNode(drillTree, first.nodeId, `Line Drill: ${chap.title}`));
        setActiveDrill({
          chapterId: chap.id,
          chapterTitle: chap.title,
          mode: 'line',
          drillTree,
          cursorNodeId: first.nodeId,
          queue,
          queueIndex: 0,
          currentPathSan: first.pathSan,
          side: chap.side,
          solvedMoves: 0,
          totalPlayerMoves: queue.length,
          feedback: 'waiting',
          cardFailed: false,
          expectedHintSan: first.expectedSans.join(' / '),
        });
      });
    },
    [setFlipped, setTree, transitionStudioModeRef]
  );

  const handleScanRepertoireNovelties = useCallback(
    async (
      chapter: RepertoireChapter,
      opts?: { minGames?: number; minElo?: number; minYear?: number }
    ): Promise<RepertoireNoveltyScanResponse | null> => {
      if (!window.shamata?.dbScanRepertoireNovelties) return null;
      const repTree = importPgnToTree(chapter.pgn);
      if (!repTree) return null;
      const { positions, truncated, totalUniquePositions } = extractNoveltyScanPositionsWithMeta(
        repTree,
        chapter.side,
        250
      );
      const res = await window.shamata.dbScanRepertoireNovelties({
        positions,
        minGames: opts?.minGames,
        minElo: opts?.minElo,
        minYear: opts?.minYear,
      });
      const truncNoteNl = truncated
        ? ` (eerste ${positions.length} van ${totalUniquePositions} stellingen)`
        : '';
      const truncNoteEn = truncated
        ? ` (first ${positions.length} of ${totalUniquePositions} positions)`
        : '';
      showToast(
        lang === 'nl'
          ? `Nieuwtjes-scan klaar: ${res.novelties.length} nieuwtjes, ${res.uncoveredDeviations.length} DB-afwijkingen${truncNoteNl}.`
          : `Novelty scan complete: ${res.novelties.length} novelties, ${res.uncoveredDeviations.length} DB deviations${truncNoteEn}.`,
        'info'
      );
      return res;
    },
    [lang, showToast]
  );

  const handleStopRepertoireDrill = useCallback(() => {
    if (overrideTimerRef.current !== null) {
      window.clearTimeout(overrideTimerRef.current);
      overrideTimerRef.current = null;
    }
    overrideMetaRef.current = null;
    setActiveDrill(null);
  }, []);

  // Sync-gate thinkTrackerRef: pause while E-Board is active and desynced / awaiting physical sync
  useEffect(() => {
    if (!activeDrill || activeDrill.feedback === 'completed') return;
    const tracker = thinkTrackerRef.current;
    const shouldPauseForEboard = Boolean(eboardActive && !eboardSynced);
    if (shouldPauseForEboard && !tracker.paused) {
      const now = Date.now();
      const acc = accumulateActiveThinkInterval(
        tracker.activeMs,
        tracker.wasAfk,
        now - tracker.lastTickAt,
        true
      );
      tracker.activeMs = acc.activeThinkMs;
      tracker.wasAfk = acc.wasAfk;
      tracker.lastTickAt = now;
      tracker.paused = true;
    } else if (!shouldPauseForEboard && tracker.paused) {
      tracker.lastTickAt = Date.now();
      tracker.paused = false;
    }
  }, [activeDrill, eboardActive, eboardSynced]);

  // Active think-time & AFK visibility/focus tracker while a drill is waiting for the player's move
  useEffect(() => {
    if (!activeDrill || activeDrill.feedback === 'completed') return;
    const flushElapsed = () => {
      const tracker = thinkTrackerRef.current;
      if (tracker.paused) {
        tracker.lastTickAt = Date.now();
        return;
      }
      const now = Date.now();
      const delta = now - tracker.lastTickAt;
      tracker.lastTickAt = now;
      // Active E-Board = focus override (user looks at physical board even when window is unfocused)
      const isVisibleAndFocused = eboardActiveRef.current
        ? true
        : typeof document !== 'undefined'
          ? document.visibilityState === 'visible' &&
            (typeof document.hasFocus === 'function' ? document.hasFocus() : true)
          : true;
      const next = accumulateActiveThinkInterval(
        tracker.activeMs,
        tracker.wasAfk,
        delta,
        isVisibleAndFocused
      );
      tracker.activeMs = next.activeThinkMs;
      tracker.wasAfk = next.wasAfk;
    };

    const onVisibilityOrBlur = () => flushElapsed();
    window.addEventListener('blur', onVisibilityOrBlur);
    window.addEventListener('focus', onVisibilityOrBlur);
    document.addEventListener('visibilitychange', onVisibilityOrBlur);
    return () => {
      window.removeEventListener('blur', onVisibilityOrBlur);
      window.removeEventListener('focus', onVisibilityOrBlur);
      document.removeEventListener('visibilitychange', onVisibilityOrBlur);
    };
  }, [activeDrill, eboardActive]);

  const handleRequestDrillHint = useCallback((level?: 1 | 2) => {
    setActiveDrill((prev) => {
      if (!prev) return null;
      const nextLevel: 1 | 2 = level ?? ((prev.hintLevel ?? 0) >= 1 ? 2 : 1);
      return {
        ...prev,
        hintLevel: nextLevel,
      };
    });
  }, []);

  const reconcileOverrideTimer = useCallback(() => {
    if (overrideTimerRef.current !== null) {
      window.clearTimeout(overrideTimerRef.current);
      overrideTimerRef.current = null;
    }
    const meta = overrideMetaRef.current;
    if (!meta) return;

    const desynced = Boolean(eboardActiveRef.current && !eboardSyncedRef.current);
    const shouldPause = meta.hovered || meta.focused || desynced;

    if (shouldPause) {
      if (meta.startedAt !== null) {
        meta.remainingMs = Math.max(0, meta.remainingMs - (Date.now() - meta.startedAt));
        meta.startedAt = null;
      }
      return;
    }

    meta.startedAt = Date.now();
    const delayMs = Math.max(0, meta.remainingMs);
    const targetCardKey = meta.cardKey;
    overrideTimerRef.current = window.setTimeout(() => {
      overrideTimerRef.current = null;
      overrideMetaRef.current = null;
      setActiveDrill((prev) =>
        prev && prev.lastFsrsOverride?.cardKey === targetCardKey
          ? { ...prev, lastFsrsOverride: null }
          : prev
      );
    }, delayMs);
  }, []);

  const dismissFsrsOverride = useCallback(() => {
    if (overrideTimerRef.current !== null) {
      window.clearTimeout(overrideTimerRef.current);
      overrideTimerRef.current = null;
    }
    overrideMetaRef.current = null;
    setActiveDrill((prev) =>
      prev && prev.lastFsrsOverride ? { ...prev, lastFsrsOverride: null } : prev
    );
  }, []);

  const setFsrsOverridePaused = useCallback(
    (reason: 'hover' | 'focus', paused: boolean) => {
      const meta = overrideMetaRef.current;
      if (!meta) return;
      if (reason === 'hover') {
        meta.hovered = paused;
      } else {
        meta.focused = paused;
      }
      reconcileOverrideTimer();
    },
    [reconcileOverrideTimer]
  );

  const scheduleOverrideBanner = useCallback(
    (banner: FsrsOverrideBanner) => {
      const durationMs = eboardActiveRef.current ? 5500 : 2500;
      overrideMetaRef.current = {
        cardKey: banner.cardKey,
        remainingMs: durationMs,
        startedAt: null,
        scheduledAtMs: Date.now(),
        hovered: false,
        focused: false,
      };
      reconcileOverrideTimer();
    },
    [reconcileOverrideTimer]
  );

  // Re-reconcile override countdown when E-Board sync or active status changes
  useEffect(() => {
    if (overrideMetaRef.current) {
      reconcileOverrideTimer();
    }
  }, [eboardActive, eboardSynced, reconcileOverrideTimer]);

  // Close FsrsOverrideBar immediately when the user lifts the next piece physically (firstPieceLiftMs)
  useEffect(() => {
    const prevLift = prevFirstPieceLiftMsRef.current;
    prevFirstPieceLiftMsRef.current = eboardFirstPieceLiftMs;
    if (
      eboardFirstPieceLiftMs !== null &&
      eboardFirstPieceLiftMs !== prevLift &&
      overrideMetaRef.current &&
      eboardFirstPieceLiftMs >= overrideMetaRef.current.scheduledAtMs
    ) {
      dismissFsrsOverride();
    }
  }, [eboardFirstPieceLiftMs, dismissFsrsOverride]);

  const handleOverrideLastFsrsRating = useCallback((rating: FsrsRating) => {
    setActiveDrill((prev) => {
      if (!prev || !prev.lastFsrsOverride) return prev;
      const banner = prev.lastFsrsOverride;
      setSrsStore((prevStore) => {
        const updated = recordFsrsSrsReview(prevStore, banner.cardKey, rating, {
          requestRetention: prev.targetRetention ?? FSRS_DEFAULT_RETENTION,
          previousEntrySnapshot: banner.previousEntrySnapshot,
        });
        try {
          localStorage.setItem(STORAGE_KEYS.REPERTOIRE_SRS, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      return {
        ...prev,
        lastFsrsOverride: { ...banner, autoRating: rating, overridden: true },
      };
    });
  }, []);

  // Keyboard 1..4 override shortcut while the 2.5s FSRS rating pill bar is active
  useEffect(() => {
    if (!activeDrill?.lastFsrsOverride) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        e.preventDefault();
        handleOverrideLastFsrsRating(Number(e.key) as FsrsRating);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDrill?.lastFsrsOverride, handleOverrideLastFsrsRating]);

  const handleDrillBoardMove = useCallback(
    (from: string, to: string, promotion?: PieceRole): boolean => {
      if (!activeDrill) return false;

      // Flush latest active think interval before grading
      const tracker = thinkTrackerRef.current;
      const now = Date.now();
      if (!tracker.paused) {
        const isVisibleAndFocused = eboardActiveRef.current
          ? true
          : typeof document !== 'undefined'
            ? document.visibilityState === 'visible' &&
              (typeof document.hasFocus === 'function' ? document.hasFocus() : true)
            : true;
        const acc = accumulateActiveThinkInterval(
          tracker.activeMs,
          tracker.wasAfk,
          now - tracker.lastTickAt,
          isVisibleAndFocused
        );
        tracker.activeMs = acc.activeThinkMs;
        tracker.wasAfk = acc.wasAfk;
      }
      tracker.lastTickAt = now;

      const retention = activeDrill.targetRetention ?? FSRS_DEFAULT_RETENTION;

      // Full-Tree SRS / Line Queue Drill Mode
      if (activeDrill.queue && activeDrill.queue.length > 0) {
        const qIdx = activeDrill.queueIndex ?? 0;
        const card = activeDrill.queue[qIdx];
        if (!card) return true;

        const attemptedTree = addMoveToTree(tree, from, to, promotion);
        if (!attemptedTree) return true;
        const attemptedNode = attemptedTree.nodes[attemptedTree.currentNodeId];
        const matched = card.expectedSans.includes(attemptedNode.san);

        if (!matched) {
          // Check if the played move is a sound alternative present in another chapter/tree child without negative NAGs
          const drillParent = activeDrill.drillTree.nodes[card.nodeId];
          const altChild = drillParent?.children
            .map((cid) => activeDrill.drillTree.nodes[cid])
            .find((c) => c && c.san === attemptedNode.san && !(c.nags ?? []).some((n) => n === 2 || n === 4 || n === 6));
          const prevEntry = resolveSrsCardProgress(
            srsStore,
            activeDrill.chapterId,
            activeDrill.side,
            card.fen
          );
          const fsrsCard = ensureFsrsCardStateSafe(ensureFsrsCardState, card.cardKey, prevEntry, now);

          if (altChild && !activeDrill.usedFreeAltRetry) {
            const altDecision = evaluateChessAutoGrade({
              card: fsrsCard,
              wrongAttempts: activeDrill.wrongAttempts ?? 0,
              hintLevel: activeDrill.hintLevel ?? 0,
              answerRevealed: (activeDrill.hintLevel ?? 0) >= 2,
              activeThinkMs: tracker.activeMs,
              wasAfk: tracker.wasAfk,
              sharpness: 35,
              ply: attemptedNode.ply,
              playedAlternativeDeltaWinPct: 1.5,
              oppGapCp: 40,
              alreadyUsedFreeAlternativeRetry: false,
            });
            if (altDecision.action === 'retry_good_alternative') {
              tracker.paused = false;
              tracker.lastTickAt = Date.now();
              setActiveDrill((prev) =>
                prev
                  ? {
                      ...prev,
                      feedback: 'good_alternative',
                      usedFreeAltRetry: true,
                    }
                  : null
              );
              return true;
            }
          }

          const nextWrongAttempts = (activeDrill.wrongAttempts ?? 0) + 1;
          if (!activeDrill.cardFailed) {
            setSrsStore((prevStore) => {
              const updated = recordFsrsSrsReview(prevStore, card.cardKey, 1, {
                requestRetention: retention,
                nowMs: now,
              });
              try {
                localStorage.setItem(STORAGE_KEYS.REPERTOIRE_SRS, JSON.stringify(updated));
              } catch {
                // ignore storage quota
              }
              return updated;
            });
          }
          playChessSound('illegal', soundEnabled);
          setActiveDrill((prev) =>
            prev
              ? {
                  ...prev,
                  feedback: 'wrong',
                  cardFailed: true,
                  wrongAttempts: nextWrongAttempts,
                  expectedHintSan: card.expectedSans.join(' / '),
                }
              : null
          );
          return true;
        }

        // Compute deterministic FSRS-6 rating (Again / Hard / Good / Easy)
        const prevSnapshot: SrsCardProgress | undefined = resolveSrsCardProgress(
          srsStore,
          activeDrill.chapterId,
          activeDrill.side,
          card.fen
        );
        const fsrsCard = ensureFsrsCardStateSafe(ensureFsrsCardState, card.cardKey, prevSnapshot, now);
        const decision = evaluateChessAutoGrade({
          card: fsrsCard,
          wrongAttempts: activeDrill.wrongAttempts ?? (activeDrill.cardFailed ? 1 : 0),
          hintLevel: activeDrill.hintLevel ?? 0,
          answerRevealed: (activeDrill.hintLevel ?? 0) >= 2,
          activeThinkMs: tracker.activeMs,
          wasAfk: tracker.wasAfk,
          sharpness: 35,
          ply: attemptedNode.ply,
        });
        const autoRating: FsrsRating = decision.rating ?? 3;

        if (!activeDrill.cardFailed) {
          setSrsStore((prevStore) => {
            const updated = recordFsrsSrsReview(prevStore, card.cardKey, autoRating, {
              requestRetention: retention,
              nowMs: now,
              previousEntrySnapshot: prevSnapshot,
            });
            try {
              localStorage.setItem(STORAGE_KEYS.REPERTOIRE_SRS, JSON.stringify(updated));
            } catch {
              // ignore storage quota
            }
            return updated;
          });
        }

        const overrideBanner: FsrsOverrideBanner = {
          cardKey: card.cardKey,
          autoRating: activeDrill.cardFailed ? 1 : autoRating,
          reasonCode: decision.reasonCode,
          previousEntrySnapshot: prevSnapshot,
        };
        scheduleOverrideBanner(overrideBanner);
        resetCardThinkTimer();

        playChessSound(getSoundKindForSan(attemptedNode.san), soundEnabled);
        const nextIdx = qIdx + 1;
        const isDone = nextIdx >= activeDrill.queue.length;
        if (isDone) {
          setTree(attemptedTree);
          playChessSound('gameEnd', soundEnabled);
          setActiveDrill((prev) =>
            prev
              ? {
                  ...prev,
                  solvedMoves: prev.solvedMoves + 1,
                  feedback: 'completed',
                  cardFailed: false,
                  hintLevel: 0,
                  wrongAttempts: 0,
                  usedFreeAltRetry: false,
                  expectedHintSan: undefined,
                  lastFsrsOverride: overrideBanner,
                }
              : null
          );
          return true;
        }

        const nextCard = activeDrill.queue[nextIdx];
        setTree(
          buildPrefixTreeToNode(
            activeDrill.drillTree,
            nextCard.nodeId,
            `SRS Drill: ${activeDrill.chapterTitle ?? ''}`
          )
        );
        setActiveDrill((prev) =>
          prev
            ? {
                ...prev,
                queueIndex: nextIdx,
                cursorNodeId: nextCard.nodeId,
                currentPathSan: nextCard.pathSan,
                solvedMoves: prev.solvedMoves + 1,
                feedback: 'correct',
                cardFailed: false,
                hintLevel: 0,
                wrongAttempts: 0,
                usedFreeAltRetry: false,
                expectedHintSan: nextCard.expectedSans.join(' / '),
                lastFsrsOverride: overrideBanner,
              }
            : null
        );
        return true;
      }

      const drillNode = activeDrill.drillTree.nodes[activeDrill.cursorNodeId];
      if (!drillNode || drillNode.children.length === 0) return true;

      const attemptedTree = addMoveToTree(tree, from, to, promotion);
      if (!attemptedTree) return true;
      const attemptedNode = attemptedTree.nodes[attemptedTree.currentNodeId];

      const matchingDrillChildId = drillNode.children.find(
        (cid) => activeDrill.drillTree.nodes[cid]?.san === attemptedNode.san
      );

      if (!matchingDrillChildId) {
        playChessSound('illegal', soundEnabled);
        const expectedFirst = activeDrill.drillTree.nodes[drillNode.children[0]];
        setActiveDrill((prev) =>
          prev
            ? {
                ...prev,
                feedback: 'wrong',
                wrongAttempts: (prev.wrongAttempts ?? 0) + 1,
                expectedHintSan: expectedFirst?.san,
              }
            : null
        );
        return true;
      }

      playChessSound(getSoundKindForSan(attemptedNode.san), soundEnabled);

      const branchCardKey = buildTranspositionSrsKey(drillNode.fen, activeDrill.side);
      const prevBranchSnap =
        resolveSrsCardProgress(srsStore, activeDrill.chapterId, activeDrill.side, drillNode.fen) ??
        srsStore[makeSrsCardKey(activeDrill.chapterId, drillNode.fen)];
      const branchFsrs = ensureFsrsCardStateSafe(
        ensureFsrsCardState,
        branchCardKey,
        prevBranchSnap,
        now
      );
      const branchDecision = evaluateChessAutoGrade({
        card: branchFsrs,
        wrongAttempts: activeDrill.wrongAttempts ?? 0,
        hintLevel: activeDrill.hintLevel ?? 0,
        answerRevealed: (activeDrill.hintLevel ?? 0) >= 2,
        activeThinkMs: tracker.activeMs,
        wasAfk: tracker.wasAfk,
        sharpness: 35,
        ply: attemptedNode.ply,
      });
      const branchRating: FsrsRating = branchDecision.rating ?? 3;

      setSrsStore((prevStore) => {
        const updated = recordFsrsSrsReview(prevStore, branchCardKey, branchRating, {
          requestRetention: retention,
          nowMs: now,
          previousEntrySnapshot: prevBranchSnap,
        });
        try {
          localStorage.setItem(STORAGE_KEYS.REPERTOIRE_SRS, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });

      const branchBanner: FsrsOverrideBanner = {
        cardKey: branchCardKey,
        autoRating: branchRating,
        reasonCode: branchDecision.reasonCode,
        previousEntrySnapshot: prevBranchSnap,
      };
      scheduleOverrideBanner(branchBanner);
      resetCardThinkTimer();

      let nextVisualTree = attemptedTree;
      let nextDrillCursor = matchingDrillChildId;
      const afterPlayerDrillNode = activeDrill.drillTree.nodes[nextDrillCursor];

      if (afterPlayerDrillNode && afterPlayerDrillNode.children.length > 0) {
        const replyChoices = afterPlayerDrillNode.children;
        const oppIdx =
          activeDrill.mode === 'random' && replyChoices.length > 1
            ? Math.floor(Math.random() * replyChoices.length)
            : 0;
        const oppChild = activeDrill.drillTree.nodes[replyChoices[oppIdx]];
        if (oppChild && oppChild.from && oppChild.to) {
          const withOpp = addMoveToTree(
            nextVisualTree,
            oppChild.from,
            oppChild.to,
            extractPromotionFromUci(oppChild.uci)
          );
          if (withOpp) {
            nextVisualTree = withOpp;
            nextDrillCursor = oppChild.id;
            const movedOpp = withOpp.nodes[withOpp.currentNodeId];
            if (movedOpp && oppChild.uci) {
              onEBoardQueueOpponentMove?.(oppChild.uci, movedOpp.fen);
            }
          }
        }
      }

      setTree(nextVisualTree);
      const finalDrillNode = activeDrill.drillTree.nodes[nextDrillCursor];
      const isDone = !finalDrillNode || finalDrillNode.children.length === 0;
      const nextExpected = !isDone
        ? activeDrill.drillTree.nodes[finalDrillNode.children[0]]?.san
        : undefined;

      if (isDone) playChessSound('gameEnd', soundEnabled);

      setActiveDrill((prev) =>
        prev
          ? {
              ...prev,
              cursorNodeId: nextDrillCursor,
              solvedMoves: prev.solvedMoves + 1,
              feedback: isDone ? 'completed' : 'correct',
              hintLevel: 0,
              wrongAttempts: 0,
              expectedHintSan: nextExpected,
              lastFsrsOverride: branchBanner,
            }
          : null
      );
      return true;
    },
    [
      activeDrill,
      tree,
      setTree,
      soundEnabled,
      srsStore,
      scheduleOverrideBanner,
      resetCardThinkTimer,
      onEBoardQueueOpponentMove,
    ]
  );

  return {
    repertoire,
    srsStore,
    activeDrill,
    setActiveDrill,
    fsrsOverrideDurationMs: eboardActive ? 5500 : 2500,
    setFsrsOverridePaused,
    dismissFsrsOverride,
    handleSaveCurrentTreeToRepertoire,
    handleQuickAddCurrentLineToRepertoire,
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
    handleRequestDrillHint,
    handleOverrideLastFsrsRating,
  };
}
