import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PanelId } from '../components/StudioTopBar';
import { INITIAL_FEN, getPositionFromFen, getTurnFromFen, normalizeEpd, playMoveOnFen } from '../core/chessRules';
import {
  DgtLiveChessAdapter,
  validateDgtLoopbackEndpoint,
  type DgtLiveChessBridgeTransport,
} from '../core/eboard';
import type {
  EBoardAdapterEvent,
  EBoardClockState,
  EBoardConnectionState,
  EBoardLiveChessTableInfo,
} from '../core/eboard/types';
import {
  addMoveAtNode,
  createEmptyGameTree,
  exportTreeToPgn,
  importPgnToTree,
  navigateToNode,
  setNodeComment,
  stepToEnd,
  updateGameHeaders,
} from '../core/gameTree';
import { makeSquare, squareFile, squareRank } from 'chessops';
import {
  computeBroadcastAlerts,
  extractBroadcastGameLastFen,
  extractLatestBroadcastClocks,
  fetchActiveBroadcasts,
  fetchBroadcastRoundGames,
  fetchCustomLivePgn,
  mergeBroadcastGamesSnapshot,
  mergeLiveBroadcastPgnIntoTree,
  searchBroadcasts,
  splitBroadcastRoundPgn,
  streamBroadcastRound,
  validateLivePgnUrl,
  type BroadcastAlert,
  type BroadcastBoardGame,
  type BroadcastTournamentStatus,
  type BroadcastTournamentSummary,
} from '../core/liveBroadcasts';
import { STORAGE_KEYS, type TransitionStudioModeFn } from '../core/storageKeys';
import type {
  BroadcastSourceKind,
  DatabaseSourceInfo,
  GameTree,
  LanguageId,
  PieceColor,
} from '../types/chess';

export interface LiveClocksState {
  white?: string;
  black?: string;
  activeTurn?: PieceColor;
  whiteMs?: number;
  blackMs?: number;
  flagFallen?: 'w' | 'b' | null;
}

export function formatClockHms(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface LiveShadowSyncStatus {
  liveTipNodeId: string;
  moveLabel: string;
  pliesBehind: number;
}

export function computeLiveShadowSyncStatus(
  tree: GameTree,
  liveTipNodeId: string | null,
  activeGameId: string | null
): LiveShadowSyncStatus | null {
  if (!activeGameId || !liveTipNodeId) return null;
  if (tree.currentNodeId === liveTipNodeId) return null;
  const tipNode = tree.nodes[liveTipNodeId];
  if (!tipNode || !tipNode.san) return null;
  const curNode = tree.nodes[tree.currentNodeId];
  const mNum = tipNode.moveNumber ?? Math.ceil(tipNode.ply / 2);
  const moveLabel = tipNode.turnBefore === 'w' ? `${mNum}.${tipNode.san}` : `${mNum}...${tipNode.san}`;
  const pliesBehind = Math.max(0, tipNode.ply - (curNode?.ply ?? 0));
  return {
    liveTipNodeId,
    moveLabel,
    pliesBehind,
  };
}

export type BroadcastStreamMode =
  | 'idle'
  | 'ndjson'
  | 'pgn-stream'
  | 'pgn-fallback'
  | 'custom-url'
  | 'dgt-file'
  | 'dgt-ws';

export type BroadcastStripEdge = 'top' | 'right' | 'bottom' | 'left';

export function normalizeBroadcastStripEdge(raw: unknown): BroadcastStripEdge {
  if (raw === 'right' || raw === 'bottom' || raw === 'left' || raw === 'top') {
    return raw;
  }
  return 'top';
}

export interface CustomUrlMeta {
  etag?: string;
  lastModified?: string;
  contentHash?: string;
}

export function buildBroadcastRepertoireChapter(
  game: BroadcastBoardGame,
  side: PieceColor = 'w'
): { title: string; side: PieceColor; pgn: string; notes: string } {
  const matchTitle = `${game.white} – ${game.black}`;
  const title = game.eco ? `${matchTitle} (${game.eco})` : matchTitle;
  const openingLabel =
    game.eco && game.opening && game.opening !== game.eco
      ? `${game.eco} · ${game.opening}`
      : (game.opening ?? game.eco ?? '');
  const notesParts = [
    openingLabel,
    `Result: ${game.result || '*'}`,
    game.site && game.site !== '?' ? `Source: ${game.site}` : '',
  ].filter(Boolean);

  const pgn =
    game.pgn && game.pgn.trim().length > 0
      ? game.pgn
      : `[Event "Live Broadcast"]\n[Site "${game.site || '?'}"]\n[White "${game.white}"]\n[Black "${game.black}"]\n[Result "${game.result || '*'}"]\n\n${game.result || '*'}`;

  return {
    title,
    side,
    pgn,
    notes: notesParts.join(' · '),
  };
}

export interface UseLiveBroadcastDeps {
  lang: LanguageId;
  tree: GameTree;
  setTree: React.Dispatch<React.SetStateAction<GameTree>>;
  currentFen: string;
  isActivelyPlayingGame: boolean;
  activeDrillActive: boolean;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
  transitionStudioModeRef: React.MutableRefObject<TransitionStudioModeFn>;
  onResetAnalysisOverlays: () => void;
  onSavePgnToRepertoire: (title: string, side: PieceColor, pgn: string, notes: string) => void;
  onOpenPanel: (panelId: PanelId) => void;
  onAnalyzeInStudio?: () => void;
  onSendFenToHorizon: (fen: string, pgnToLoad?: string) => void;
  onDatabaseUpdated: (sources: DatabaseSourceInfo[], totalAll: number) => void;
  onFallbackSaveToLibrary: (pgn: string, game: BroadcastBoardGame) => void;
}

export interface UseLiveBroadcastResult {
  sourceKind: BroadcastSourceKind;
  setSourceKind: React.Dispatch<React.SetStateAction<BroadcastSourceKind>>;
  tournaments: BroadcastTournamentSummary[];
  remoteTours: BroadcastTournamentSummary[] | null;
  loadingList: boolean;
  searchingRemote: boolean;
  selectedTourId: string | null;
  selectedRoundId: string | null;
  tourQuery: string;
  tourStatus: 'all' | BroadcastTournamentStatus;
  handleLoadTournaments: () => Promise<void>;
  handleRemoteSearch: (e?: React.FormEvent) => Promise<void>;
  handleSelectTournament: (tour: BroadcastTournamentSummary) => void;
  setSelectedRoundId: React.Dispatch<React.SetStateAction<string | null>>;
  setTourQuery: React.Dispatch<React.SetStateAction<string>>;
  setTourStatus: React.Dispatch<React.SetStateAction<'all' | BroadcastTournamentStatus>>;
  clearRemoteSearch: () => void;
  customPgnUrl: string;
  setCustomPgnUrl: React.Dispatch<React.SetStateAction<string>>;
  connectCustomUrl: (url: string) => Promise<boolean>;
  customUrlMeta: CustomUrlMeta;
  watchedFilePath: string | null;
  selectAndWatchDgtFile: () => Promise<boolean>;
  startWatchingDgtFile: (filePath: string) => Promise<boolean>;
  stopWatchingDgtFile: () => Promise<void>;
  dgtWsEndpoint?: string;
  setDgtWsEndpoint?: React.Dispatch<React.SetStateAction<string>>;
  dgtWsStatus?: EBoardConnectionState;
  dgtWsTables?: EBoardLiveChessTableInfo[];
  connectDgtWs?: (endpoint?: string) => Promise<boolean>;
  disconnectDgtWs?: () => Promise<void>;
  liveClocksByGameId?: Record<string, LiveClocksState>;
  games: BroadcastBoardGame[];
  activeGameId: string | null;
  followLive: boolean;
  setFollowLive: React.Dispatch<React.SetStateAction<boolean>>;
  autoSyncMainBoard: boolean;
  setAutoSyncMainBoard: React.Dispatch<React.SetStateAction<boolean>>;
  streamMode: BroadcastStreamMode;
  lastUpdatedAt: number | null;
  loadingGames: boolean;
  error: string | null;
  liveClocks: LiveClocksState | null;
  alerts: BroadcastAlert[];
  activeTournamentName: string | null;
  activeRoundName: string | null;
  refreshActiveRound: () => Promise<void>;
  selectBroadcastGame: (game: BroadcastBoardGame) => void;
  analyzeGameInStudio?: (game: BroadcastBoardGame) => void;
  sendGameToRepertoire: (game: BroadcastBoardGame, side?: PieceColor) => void;
  sendGameToHorizon: (game: BroadcastBoardGame, useCurrentBoardPosition?: boolean) => void;
  saveGameToDatabase: (game: BroadcastBoardGame) => Promise<void>;
  stopBroadcastSession: () => Promise<void>;
  stripEdge?: BroadcastStripEdge;
  setStripEdge?: (edge: BroadcastStripEdge) => void;
  shadowSyncStatus?: LiveShadowSyncStatus | null;
  jumpToLiveTip?: () => void;
}

export function useLiveBroadcast(deps: UseLiveBroadcastDeps): UseLiveBroadcastResult {
  const {
    lang,
    tree,
    setTree,
    currentFen,
    isActivelyPlayingGame,
    activeDrillActive,
    showToast,
    transitionStudioModeRef,
    onResetAnalysisOverlays,
    onSavePgnToRepertoire,
    onOpenPanel,
    onAnalyzeInStudio,
    onSendFenToHorizon,
    onDatabaseUpdated,
    onFallbackSaveToLibrary,
  } = deps;

  const isNl = lang === 'nl';

  const [sourceKind, setSourceKind] = useState<BroadcastSourceKind>('lichess');
  const [stripEdge, setStripEdgeState] = useState<BroadcastStripEdge>(() => {
    try {
      return typeof localStorage !== 'undefined'
        ? normalizeBroadcastStripEdge(localStorage.getItem(STORAGE_KEYS.BROADCAST_STRIP_EDGE))
        : 'top';
    } catch {
      return 'top';
    }
  });
  const setStripEdge = useCallback((next: BroadcastStripEdge) => {
    const valid = normalizeBroadcastStripEdge(next);
    setStripEdgeState(valid);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.BROADCAST_STRIP_EDGE, valid);
      }
    } catch {
      // ignore storage write errors
    }
  }, []);
  const sourceKindRef = useRef<BroadcastSourceKind>(sourceKind);
  sourceKindRef.current = sourceKind;
  const prevSourceKindRef = useRef<BroadcastSourceKind>(sourceKind);

  // Lichess discovery & round state
  const [tournaments, setTournaments] = useState<BroadcastTournamentSummary[]>([]);
  const [remoteTours, setRemoteTours] = useState<BroadcastTournamentSummary[] | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [selectedTourId, setSelectedTourId] = useState<string | null>(null);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);
  const [tourQuery, setTourQuery] = useState('');
  const [tourStatus, setTourStatus] = useState<'all' | BroadcastTournamentStatus>('all');

  // Custom URL state
  const [customPgnUrl, setCustomPgnUrl] = useState('');
  const [customUrlMeta, setCustomUrlMeta] = useState<CustomUrlMeta>({});
  const customUrlMetaRef = useRef<CustomUrlMeta>({});
  customUrlMetaRef.current = customUrlMeta;
  const justConnectedUrlRef = useRef<string | null>(null);
  const customUrlRequestIdRef = useRef(0);

  // DGT LiveChess file watcher state
  const [watchedFilePath, setWatchedFilePath] = useState<string | null>(null);
  const watchedFilePathRef = useRef<string | null>(null);
  watchedFilePathRef.current = watchedFilePath;
  const dgtRequestIdRef = useRef(0);

  // DGT LiveChess WebSocket ('dgt-ws') state
  const [dgtWsEndpoint, setDgtWsEndpoint] = useState('ws://127.0.0.1:1982');
  const [dgtWsStatus, setDgtWsStatus] = useState<EBoardConnectionState>('DISCONNECTED');
  const [dgtWsTables, setDgtWsTables] = useState<EBoardLiveChessTableInfo[]>([]);
  const [liveClocksByGameId, setLiveClocksByGameId] = useState<Record<string, LiveClocksState>>({});
  const liveClocksByGameIdRef = useRef<Record<string, LiveClocksState>>({});
  liveClocksByGameIdRef.current = liveClocksByGameId;
  const dgtWsAdapterRef = useRef<DgtLiveChessAdapter | null>(null);
  const dgtWsUnsubRef = useRef<(() => void) | null>(null);
  const dgtWsTablesRef = useRef<EBoardLiveChessTableInfo[]>([]);
  const dgtWsTableTreesRef = useRef<
    Map<
      string,
      {
        tree: GameTree;
        lastPlacement: string;
        lastPgnSource?: string;
        white: string;
        black: string;
      }
    >
  >(new Map());

  // Active round state
  const [games, setGames] = useState<BroadcastBoardGame[]>([]);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const activeGameIdRef = useRef<string | null>(null);
  activeGameIdRef.current = activeGameId;
  const [followLive, setFollowLive] = useState(true);
  const [autoSyncMainBoard, setAutoSyncMainBoard] = useState(true);
  const [streamMode, setStreamMode] = useState<BroadcastStreamMode>('idle');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [loadingGames, setLoadingGames] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveClocks, setLiveClocks] = useState<LiveClocksState | null>(null);
  const [liveTipNodeId, setLiveTipNodeId] = useState<string | null>(null);

  const treeRef = useRef<GameTree>(tree);
  treeRef.current = tree;
  const lastBroadcastTipNodeIdRef = useRef<string | null>(null);
  const updateLiveTipNodeId = useCallback((nextId: string | null) => {
    lastBroadcastTipNodeIdRef.current = nextId;
    setLiveTipNodeId(nextId);
  }, []);
  const selectedTourIdRef = useRef<string | null>(null);
  selectedTourIdRef.current = selectedTourId;
  const selectedRoundIdRef = useRef<string | null>(null);
  selectedRoundIdRef.current = selectedRoundId;
  const prevRoundKeyRef = useRef<string>(`${selectedTourId ?? ''}:${selectedRoundId ?? ''}`);

  const roundRequestIdRef = useRef(0);
  const roundAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const customUrlAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      roundAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      customUrlAbortRef.current?.abort();
      dgtWsUnsubRef.current?.();
      void dgtWsAdapterRef.current?.disconnect().catch(() => {});
    };
  }, []);

  const baseAlerts = useMemo(() => computeBroadcastAlerts(games, undefined, lang), [games, lang]);
  const alerts = useMemo(() => {
    const flagAlerts: BroadcastAlert[] = [];
    for (const [gameId, clk] of Object.entries(liveClocksByGameId)) {
      if (clk.flagFallen !== 'w' && clk.flagFallen !== 'b') continue;
      const g = games.find((item) => item.id === gameId);
      const white = g?.white ?? 'White';
      const black = g?.black ?? 'Black';
      const sideName =
        clk.flagFallen === 'w'
          ? isNl
            ? 'Wit'
            : 'White'
          : isNl
            ? 'Zwart'
            : 'Black';
      flagAlerts.push({
        id: `${gameId}:flag:${clk.flagFallen}`,
        gameId,
        white,
        black,
        kind: 'time-trouble',
        severity: 'critical',
        headline: 'FLAG · D100',
        detail: isNl
          ? `${sideName} door de vlag (${white} – ${black})`
          : `${sideName} flag fallen (${white} – ${black})`,
        side: clk.flagFallen,
        clockSeconds: 0,
        dramaScore: 100,
      });
    }
    if (flagAlerts.length === 0) return baseAlerts;
    return [...flagAlerts, ...baseAlerts];
  }, [baseAlerts, liveClocksByGameId, games, isNl]);

  const activeTour = useMemo(() => {
    const pool = remoteTours ?? tournaments;
    return (
      pool.find((t) => t.id === selectedTourId) ??
      tournaments.find((t) => t.id === selectedTourId) ??
      null
    );
  }, [remoteTours, tournaments, selectedTourId]);

  const activeTournamentName = activeTour?.name ?? null;
  const activeRoundName = useMemo(() => {
    if (!activeTour || !selectedRoundId) return null;
    return activeTour.rounds.find((r) => r.id === selectedRoundId)?.name ?? null;
  }, [activeTour, selectedRoundId]);

  const handleLoadTournaments = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    const res = await fetchActiveBroadcasts({ count: 100 });
    setLoadingList(false);
    if (!res.ok) {
      setError(res.error ?? (isNl ? 'Kon toernooien niet laden.' : 'Could not load tournaments.'));
      return;
    }
    setTournaments(res.tournaments);
    if (res.tournaments.length > 0) {
      const currentId = selectedTourIdRef.current;
      const hasCurrent = currentId ? res.tournaments.some((t) => t.id === currentId) : false;
      if (!hasCurrent) {
        const firstTour = res.tournaments[0];
        setSelectedTourId((prev) =>
          prev && res.tournaments.some((t) => t.id === prev) ? prev : firstTour.id
        );
        const ongoing = firstTour.rounds.find((r) => r.ongoing) ?? firstTour.rounds[0];
        setSelectedRoundId(ongoing?.id ?? null);
      }
    }
  }, [isNl]);

  // Abort stale streams/requests & clear games whenever sourceKind changes via UI tabs or external setter
  useEffect(() => {
    if (prevSourceKindRef.current === sourceKind) return;
    prevSourceKindRef.current = sourceKind;
    roundRequestIdRef.current += 1;
    roundAbortRef.current?.abort();
    customUrlRequestIdRef.current += 1;
    dgtRequestIdRef.current += 1;
    if (sourceKind !== 'custom-url') {
      customUrlAbortRef.current?.abort();
    }
    if (sourceKind !== 'lichess') {
      prevRoundKeyRef.current = '';
    }
    if (sourceKind !== 'dgt-ws') {
      dgtWsUnsubRef.current?.();
      dgtWsUnsubRef.current = null;
      void dgtWsAdapterRef.current?.disconnect().catch(() => {});
      setDgtWsStatus('DISCONNECTED');
      setDgtWsTables([]);
      dgtWsTableTreesRef.current.clear();
    }
    setGames([]);
    setLiveClocks(null);
    setLiveClocksByGameId({});
    setActiveGameId(null);
    lastBroadcastTipNodeIdRef.current = null;
    setError(null);
    setLoadingGames(false);
    setStreamMode('idle');
  }, [sourceKind]);

  const handleRemoteSearch = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const trimmed = tourQuery.trim();
      if (!trimmed) {
        setRemoteTours(null);
        return;
      }
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearchingRemote(true);
      setError(null);
      const res = await searchBroadcasts({ query: trimmed, signal: controller.signal });
      if (controller.signal.aborted) return;
      setSearchingRemote(false);
      if (!res.ok) {
        setError(res.error ?? (isNl ? 'Zoeken mislukt.' : 'Broadcast search failed.'));
        return;
      }
      setRemoteTours(res.tournaments);
      if (
        res.tournaments.length > 0 &&
        !res.tournaments.some((t) => t.id === selectedTourIdRef.current)
      ) {
        const first = res.tournaments[0];
        setSelectedTourId(first.id);
        const ongoing = first.rounds.find((r) => r.ongoing) ?? first.rounds[0];
        setSelectedRoundId(ongoing?.id ?? null);
        if (!ongoing) {
          setGames([]);
          setLiveClocks(null);
          setActiveGameId(null);
          lastBroadcastTipNodeIdRef.current = null;
        }
      }
    },
    [isNl, tourQuery]
  );

  const clearRemoteSearch = useCallback(() => {
    setRemoteTours(null);
    setTourQuery('');
  }, []);

  const handleSelectTournament = useCallback((tour: BroadcastTournamentSummary) => {
    const nextRound = tour.rounds.find((x) => x.ongoing) ?? tour.rounds[0];
    const nextRoundId = nextRound?.id ?? null;
    const switchingSource = sourceKindRef.current !== 'lichess';
    const switchingTourOrRound =
      tour.id !== selectedTourIdRef.current || nextRoundId !== selectedRoundIdRef.current;

    if (switchingSource) {
      customUrlRequestIdRef.current += 1;
      customUrlAbortRef.current?.abort();
      dgtRequestIdRef.current += 1;
      sourceKindRef.current = 'lichess';
      prevSourceKindRef.current = 'lichess';
      setSourceKind('lichess');
    }

    if (switchingSource || switchingTourOrRound || !nextRound) {
      roundRequestIdRef.current += 1;
      roundAbortRef.current?.abort();
      setGames([]);
      setLiveClocks(null);
      setActiveGameId(null);
      lastBroadcastTipNodeIdRef.current = null;
      setStreamMode('idle');
    }

    setSelectedTourId(tour.id);
    setSelectedRoundId(nextRoundId);
  }, []);

  // Lichess round initial snapshot + continuous streaming + 10s fallback polling
  useEffect(() => {
    if (sourceKind !== 'lichess') return;

    const roundKey = `${selectedTourId ?? ''}:${selectedRoundId ?? ''}`;
    const roundChanged = roundKey !== prevRoundKeyRef.current;
    if (roundChanged) {
      prevRoundKeyRef.current = roundKey;
      setGames([]);
      setLiveClocks(null);
      setActiveGameId(null);
      lastBroadcastTipNodeIdRef.current = null;
      setStreamMode('idle');
    }

    if (!selectedRoundId) {
      setLoadingGames(false);
      return;
    }

    const reqId = ++roundRequestIdRef.current;
    roundAbortRef.current?.abort();
    const controller = new AbortController();
    roundAbortRef.current = controller;

    let disposed = false;
    let initialSnapshotOk = false;
    let streamFinishedOrFallback = false;
    let replaceOnNextEmit = roundChanged;

    const applyGamesUpdate = (incomingGames: BroadcastBoardGame[]) => {
      if (replaceOnNextEmit) {
        replaceOnNextEmit = false;
        setGames(incomingGames);
      } else {
        setGames((prev) =>
          prev.length > 0 ? mergeBroadcastGamesSnapshot(prev, incomingGames) : incomingGames
        );
      }
    };

    const fetchRoundSnapshot = async (showSpinner: boolean) => {
      if (
        disposed ||
        controller.signal.aborted ||
        sourceKindRef.current !== 'lichess' ||
        reqId !== roundRequestIdRef.current
      ) {
        return;
      }
      if (showSpinner) setLoadingGames(true);
      const res = await fetchBroadcastRoundGames(selectedRoundId, { signal: controller.signal });
      if (
        disposed ||
        controller.signal.aborted ||
        sourceKindRef.current !== 'lichess' ||
        reqId !== roundRequestIdRef.current
      ) {
        return;
      }
      if (showSpinner) setLoadingGames(false);
      if (!res.ok) {
        if (!initialSnapshotOk) {
          setError(res.error ?? (isNl ? 'Kon ronde-PGN niet laden.' : 'Could not load round PGN.'));
        }
        return;
      }
      initialSnapshotOk = true;
      setError(null);
      applyGamesUpdate(res.games);
      setLastUpdatedAt(Date.now());
      setStreamMode((prev) => (prev === 'idle' ? 'pgn-fallback' : prev));
    };

    setError(null);
    void fetchRoundSnapshot(true);

    if (!followLive) {
      return () => {
        disposed = true;
        controller.abort();
      };
    }

    void streamBroadcastRound(selectedRoundId, {
      streamFormat: 'pgn-stream',
      signal: controller.signal,
      onGames: (incomingGames, mode) => {
        if (
          disposed ||
          controller.signal.aborted ||
          sourceKindRef.current !== 'lichess' ||
          reqId !== roundRequestIdRef.current
        ) {
          return;
        }
        initialSnapshotOk = true;
        setLoadingGames(false);
        setError(null);
        setStreamMode(mode);
        applyGamesUpdate(incomingGames);
        setLastUpdatedAt(Date.now());
        if (mode === 'pgn-fallback') {
          streamFinishedOrFallback = true;
        }
      },
      onError: (errMsg) => {
        if (
          disposed ||
          controller.signal.aborted ||
          sourceKindRef.current !== 'lichess' ||
          reqId !== roundRequestIdRef.current
        ) {
          return;
        }
        streamFinishedOrFallback = true;
        if (!initialSnapshotOk) {
          setError(errMsg);
        }
      },
    }).finally(() => {
      streamFinishedOrFallback = true;
    });

    const fallbackInterval = window.setInterval(() => {
      if (
        disposed ||
        controller.signal.aborted ||
        sourceKindRef.current !== 'lichess' ||
        reqId !== roundRequestIdRef.current
      ) {
        return;
      }
      if (streamFinishedOrFallback) {
        void fetchRoundSnapshot(false);
      }
    }, 10000);

    return () => {
      disposed = true;
      window.clearInterval(fallbackInterval);
      controller.abort();
    };
  }, [sourceKind, selectedTourId, selectedRoundId, followLive, isNl]);

  const pollCustomUrlOnce = useCallback(
    async (
      url: string,
      options?: { showSpinner?: boolean; resetMeta?: boolean; signal?: AbortSignal; reqId?: number }
    ): Promise<boolean> => {
      const valid = validateLivePgnUrl(url);
      if (!valid.ok || !valid.normalizedUrl) {
        if (sourceKindRef.current === 'custom-url') {
          setError(
            valid.error ?? (isNl ? 'Ongeldige PGN-URL.' : 'Invalid live PGN URL.')
          );
        }
        return false;
      }

      const expectedReqId = options?.reqId ?? customUrlRequestIdRef.current;
      if (options?.showSpinner) setLoadingGames(true);
      setError(null);

      try {
        const meta = options?.resetMeta ? {} : customUrlMetaRef.current;
        const res = await fetchCustomLivePgn(valid.normalizedUrl, {
          etag: meta.etag,
          lastModified: meta.lastModified,
          prevHash: meta.contentHash,
          signal: options?.signal,
          electronFetch: window.shamata?.broadcastFetchPgnUrl,
        });

        if (
          options?.signal?.aborted ||
          sourceKindRef.current !== 'custom-url' ||
          expectedReqId !== customUrlRequestIdRef.current
        ) {
          return false;
        }

        if (!res.ok) {
          setError(
            res.error ?? (isNl ? 'Kon live PGN-URL niet ophalen.' : 'Failed to fetch live PGN URL.')
          );
          return false;
        }

        const nextMeta: CustomUrlMeta = {
          etag: res.etag ?? meta.etag,
          lastModified: res.lastModified ?? meta.lastModified,
          contentHash: res.contentHash ?? meta.contentHash,
        };
        customUrlMetaRef.current = nextMeta;
        setCustomUrlMeta(nextMeta);
        setStreamMode('custom-url');
        setLastUpdatedAt(Date.now());

        if (!res.notModified) {
          setGames((prev) =>
            options?.resetMeta || prev.length === 0
              ? res.games
              : mergeBroadcastGamesSnapshot(prev, res.games)
          );
        }
        return true;
      } finally {
        if (options?.showSpinner && expectedReqId === customUrlRequestIdRef.current) {
          setLoadingGames(false);
        }
      }
    },
    [isNl]
  );

  const connectCustomUrl = useCallback(
    async (rawUrl: string): Promise<boolean> => {
      const valid = validateLivePgnUrl(rawUrl);
      if (!valid.ok || !valid.normalizedUrl) {
        setError(
          valid.error ?? (isNl ? 'Ongeldige PGN-URL.' : 'Invalid live PGN URL.')
        );
        return false;
      }
      const nextUrl = valid.normalizedUrl;
      const switchingSource = sourceKindRef.current !== 'custom-url';
      const urlChanged = nextUrl !== customPgnUrl;

      roundRequestIdRef.current += 1;
      roundAbortRef.current?.abort();
      dgtRequestIdRef.current += 1;
      customUrlAbortRef.current?.abort();
      const controller = new AbortController();
      customUrlAbortRef.current = controller;
      const reqId = ++customUrlRequestIdRef.current;

      if (switchingSource || urlChanged) {
        customUrlMetaRef.current = {};
        setCustomUrlMeta({});
        setGames([]);
        setLiveClocks(null);
        setActiveGameId(null);
        lastBroadcastTipNodeIdRef.current = null;
        setStreamMode('idle');
      }

      if (switchingSource) {
        prevRoundKeyRef.current = '';
        sourceKindRef.current = 'custom-url';
        prevSourceKindRef.current = 'custom-url';
        setSourceKind('custom-url');
      }

      justConnectedUrlRef.current = nextUrl;
      setCustomPgnUrl(nextUrl);
      return await pollCustomUrlOnce(nextUrl, {
        showSpinner: true,
        resetMeta: switchingSource || urlChanged,
        signal: controller.signal,
        reqId,
      });
    },
    [customPgnUrl, isNl, pollCustomUrlOnce]
  );

  // Continuous 10s polling when Custom URL is active and followLive is true
  useEffect(() => {
    if (sourceKind !== 'custom-url' || !customPgnUrl || !followLive) return;

    const controller = new AbortController();
    let reqId = customUrlRequestIdRef.current;
    if (justConnectedUrlRef.current === customPgnUrl) {
      justConnectedUrlRef.current = null;
    } else {
      customUrlAbortRef.current?.abort();
      customUrlAbortRef.current = controller;
      reqId = ++customUrlRequestIdRef.current;
      void pollCustomUrlOnce(customPgnUrl, {
        showSpinner: false,
        signal: controller.signal,
        reqId,
      });
    }

    const timer = window.setInterval(() => {
      if (
        controller.signal.aborted ||
        sourceKindRef.current !== 'custom-url' ||
        reqId !== customUrlRequestIdRef.current
      ) {
        return;
      }
      void pollCustomUrlOnce(customPgnUrl, {
        showSpinner: false,
        signal: controller.signal,
        reqId,
      });
    }, 10000);

    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [sourceKind, customPgnUrl, followLive, pollCustomUrlOnce]);

  // DGT LiveChess games.pgn watcher subscription
  useEffect(() => {
    const unsub = window.shamata?.onBroadcastWatchedPgnUpdate?.((payload) => {
      if (sourceKindRef.current !== 'dgt-file') return;
      if (payload.error) {
        setError(payload.error);
        return;
      }
      setError(null);
      const sameFile = watchedFilePathRef.current === payload.filePath;
      setWatchedFilePath(payload.filePath);
      const parsedGames = splitBroadcastRoundPgn(payload.pgnText);
      setGames((prev) =>
        prev.length > 0 && sameFile
          ? mergeBroadcastGamesSnapshot(prev, parsedGames)
          : parsedGames
      );
      if (!sameFile) {
        setLiveClocks(null);
        setActiveGameId(null);
        lastBroadcastTipNodeIdRef.current = null;
      }
      setStreamMode('dgt-file');
      setLastUpdatedAt(payload.updatedAt || Date.now());
    });
    return () => {
      unsub?.();
    };
  }, []);

  const startWatchingDgtFile = useCallback(
    async (filePath: string): Promise<boolean> => {
      const trimmed = filePath.trim();
      if (!trimmed) return false;
      if (!window.shamata?.broadcastStartFileWatch) {
        setError(
          isNl
            ? 'Bestandsbewaking vereist de desktop-app (Electron).'
            : 'File watching requires the Electron desktop app.'
        );
        return false;
      }

      const switchingSource = sourceKindRef.current !== 'dgt-file';
      const switchingFile = trimmed !== watchedFilePathRef.current;

      roundRequestIdRef.current += 1;
      roundAbortRef.current?.abort();
      customUrlRequestIdRef.current += 1;
      customUrlAbortRef.current?.abort();
      const reqId = ++dgtRequestIdRef.current;

      if (switchingSource || switchingFile) {
        setGames([]);
        setLiveClocks(null);
        setActiveGameId(null);
        lastBroadcastTipNodeIdRef.current = null;
        setStreamMode('idle');
      }

      if (switchingSource) {
        prevRoundKeyRef.current = '';
        sourceKindRef.current = 'dgt-file';
        prevSourceKindRef.current = 'dgt-file';
        setSourceKind('dgt-file');
      }

      setLoadingGames(true);
      setError(null);
      const res = await window.shamata.broadcastStartFileWatch(trimmed);
      if (sourceKindRef.current !== 'dgt-file' || reqId !== dgtRequestIdRef.current) {
        return false;
      }
      setLoadingGames(false);
      if (!res.ok) {
        setError(
          res.error ??
            (isNl ? 'Kon PGN-bestand niet bewaken.' : 'Could not watch selected PGN file.')
        );
        return false;
      }
      const resolvedPath = res.filePath ?? trimmed;
      setWatchedFilePath(resolvedPath);
      setStreamMode('dgt-file');
      setLastUpdatedAt(Date.now());
      if (typeof res.pgnText === 'string') {
        setGames(splitBroadcastRoundPgn(res.pgnText));
      }
      return true;
    },
    [isNl]
  );

  const selectAndWatchDgtFile = useCallback(async (): Promise<boolean> => {
    if (!window.shamata?.broadcastSelectPgnWatchFile) {
      setError(
        isNl
          ? 'Bestandskeuze vereist de desktop-app (Electron).'
          : 'File selection requires the Electron desktop app.'
      );
      return false;
    }
    const chosen = await window.shamata.broadcastSelectPgnWatchFile();
    if (!chosen) return false;
    return await startWatchingDgtFile(chosen);
  }, [isNl, startWatchingDgtFile]);

  const stopWatchingDgtFile = useCallback(async () => {
    dgtRequestIdRef.current += 1;
    await window.shamata?.broadcastStopFileWatch?.();
    setWatchedFilePath(null);
    if (sourceKindRef.current === 'dgt-file') {
      setGames([]);
      setLiveClocks(null);
      setActiveGameId(null);
      lastBroadcastTipNodeIdRef.current = null;
      setStreamMode('idle');
    }
  }, []);

  const updateDgtClockEntry = useCallback(
    (gameId: string, clocks: EBoardClockState) => {
      const entry: LiveClocksState = {
        white: formatClockHms(clocks.whiteMs),
        black: formatClockHms(clocks.blackMs),
        activeTurn: clocks.activeSide ?? undefined,
        whiteMs: clocks.whiteMs,
        blackMs: clocks.blackMs,
        flagFallen: clocks.flagFallen ?? null,
      };
      setLiveClocksByGameId((prev) => ({
        ...prev,
        [gameId]: entry,
      }));
      if (activeGameIdRef.current === gameId) {
        setLiveClocks(entry);
      }
    },
    []
  );

  const findLegalMoveForPlacement = useCallback(
    (
      fromFen: string,
      targetPlacement: string
    ): { from: string; to: string; promotion?: 'queen' | 'rook' | 'bishop' | 'knight' } | null => {
      const pos = getPositionFromFen(fromFen);
      if (!pos) return null;
      for (let fromSq = 0; fromSq < 64; fromSq++) {
        const piece = pos.board.get(fromSq);
        if (!piece || piece.color !== pos.turn) continue;
        const fromStr = makeSquare(fromSq);
        const dests = pos.dests(fromSq);
        for (const toSq of dests) {
          let toStr: string = makeSquare(toSq);
          const destPiece = pos.board.get(toSq);
          if (
            piece.role === 'king' &&
            destPiece &&
            destPiece.color === piece.color &&
            destPiece.role === 'rook'
          ) {
            const rankChar = fromStr[1];
            toStr = squareFile(toSq) > squareFile(fromSq) ? `g${rankChar}` : `c${rankChar}`;
          }
          const rankIdx = squareRank(toSq);
          const isPromo =
            piece.role === 'pawn' &&
            ((piece.color === 'white' && rankIdx === 7) ||
              (piece.color === 'black' && rankIdx === 0));
          const promos: Array<'queen' | 'rook' | 'bishop' | 'knight' | undefined> = isPromo
            ? ['queen', 'rook', 'bishop', 'knight']
            : [undefined];
          for (const promo of promos) {
            const played = playMoveOnFen(fromFen, fromStr, toStr, promo);
            if (played && played.fen.split(' ')[0] === targetPlacement) {
              return { from: played.from, to: played.to, promotion: promo };
            }
          }
        }
      }
      return null;
    },
    []
  );

  const handleDgtWsAdapterEvent = useCallback(
    (ev: EBoardAdapterEvent) => {
      if (sourceKindRef.current !== 'dgt-ws') return;

      switch (ev.type) {
        case 'connection': {
          setDgtWsStatus(ev.state);
          if (ev.error && ev.error.severity !== 'info') {
            setError(ev.error.message);
          } else if (ev.state === 'CONNECTED') {
            setError(null);
            setStreamMode('dgt-ws');
          }
          break;
        }
        case 'error': {
          if (ev.error.severity !== 'info') {
            setError(ev.error.message);
          }
          break;
        }
        case 'clock': {
          const tableId =
            ev.tableSerial ??
            activeGameIdRef.current ??
            dgtWsTablesRef.current[0]?.serialnr ??
            'dgt-board-1';
          updateDgtClockEntry(tableId, ev.clocks);
          break;
        }
        case 'tables': {
          dgtWsTablesRef.current = ev.tables;
          setDgtWsTables(ev.tables);
          const updatedGames: BroadcastBoardGame[] = [];

          for (const tbl of ev.tables) {
            const id = tbl.serialnr;
            if (
              tbl.whiteClockMs !== undefined ||
              tbl.blackClockMs !== undefined ||
              tbl.flagFallen
            ) {
              updateDgtClockEntry(id, {
                whiteMs: tbl.whiteClockMs ?? liveClocksByGameIdRef.current[id]?.whiteMs ?? 0,
                blackMs: tbl.blackClockMs ?? liveClocksByGameIdRef.current[id]?.blackMs ?? 0,
                activeSide: tbl.activeSide ?? null,
                flagFallen: tbl.flagFallen ?? null,
                source: 'livechess',
              });
            }

            const prevEntry = dgtWsTableTreesRef.current.get(id);
            const white = tbl.white || prevEntry?.white || tbl.name || `DGT ${id}`;
            const black = tbl.black || prevEntry?.black || 'Opponent';

            let nextTree = prevEntry?.tree;
            let pgnChanged = false;
            if (tbl.pgn && tbl.pgn !== prevEntry?.lastPgnSource) {
              const parsed = importPgnToTree(tbl.pgn);
              if (parsed) {
                nextTree = stepToEnd(parsed);
                const tip = nextTree.nodes[nextTree.currentNodeId];
                if (tip && tip.id !== nextTree.rootId && !tip.comment?.includes('[%clk')) {
                  const moverClockMs =
                    tip.turnBefore === 'b' ? tbl.blackClockMs : tbl.whiteClockMs;
                  if (typeof moverClockMs === 'number' && Number.isFinite(moverClockMs)) {
                    const clkTag = `[%clk ${formatClockHms(moverClockMs)}]`;
                    nextTree = setNodeComment(
                      nextTree,
                      tip.id,
                      tip.comment?.trim() ? `${tip.comment.trim()} ${clkTag}` : clkTag
                    );
                  }
                }
                pgnChanged = true;
              }
            } else if (!nextTree) {
              nextTree = createEmptyGameTree(tbl.fen || INITIAL_FEN, {
                Event: 'DGT LiveChess Broadcast',
                Site: `LiveChess · ${id}`,
                White: white,
                Black: black,
              });
              pgnChanged = true;
            }

            if (nextTree) {
              const curNode = nextTree.nodes[nextTree.currentNodeId] ?? nextTree.nodes[nextTree.rootId];
              dgtWsTableTreesRef.current.set(id, {
                tree: nextTree,
                lastPlacement: (curNode?.fen ?? INITIAL_FEN).split(' ')[0],
                lastPgnSource: tbl.pgn ?? prevEntry?.lastPgnSource,
                white,
                black,
              });
              if (pgnChanged || !prevEntry) {
                updatedGames.push({
                  id,
                  white,
                  black,
                  result: nextTree.headers.Result || '*',
                  site: `LiveChess · ${id}`,
                  pgn: exportTreeToPgn(nextTree),
                });
              }
            }
          }

          if (updatedGames.length > 0) {
            setGames((prev) =>
              prev.length > 0 ? mergeBroadcastGamesSnapshot(prev, updatedGames) : updatedGames
            );
            setLastUpdatedAt(Date.now());
          }
          break;
        }
        case 'snapshot': {
          const snap = ev.snapshot;
          const tableId =
            snap.tableSerial ??
            activeGameIdRef.current ??
            dgtWsTablesRef.current[0]?.serialnr ??
            'dgt-board-1';

          if (snap.clocks) {
            updateDgtClockEntry(tableId, snap.clocks);
          }

          const targetPlacement = snap.fen.split(' ')[0];
          const existing = dgtWsTableTreesRef.current.get(tableId);
          const tblMeta = dgtWsTablesRef.current.find((t) => t.serialnr === tableId);
          const white = existing?.white ?? tblMeta?.white ?? tblMeta?.name ?? `DGT ${tableId}`;
          const black = existing?.black ?? tblMeta?.black ?? 'Opponent';

          if (!existing) {
            const initTree = createEmptyGameTree(snap.fen, {
              Event: 'DGT LiveChess Broadcast',
              Site: `LiveChess · ${tableId}`,
              White: white,
              Black: black,
            });
            dgtWsTableTreesRef.current.set(tableId, {
              tree: initTree,
              lastPlacement: targetPlacement,
              white,
              black,
            });
            setGames((prev) =>
              mergeBroadcastGamesSnapshot(prev, [
                {
                  id: tableId,
                  white,
                  black,
                  result: '*',
                  site: `LiveChess · ${tableId}`,
                  pgn: exportTreeToPgn(initTree),
                },
              ])
            );
            setLastUpdatedAt(Date.now());
            break;
          }

          if (existing.lastPlacement === targetPlacement) {
            // Position unchanged — zero PGN reparse
            break;
          }

          const tipNode =
            existing.tree.nodes[existing.tree.currentNodeId] ??
            existing.tree.nodes[existing.tree.rootId];
          const legalMove = tipNode
            ? findLegalMoveForPlacement(tipNode.fen, targetPlacement)
            : null;

          if (legalMove) {
            let committedTree = addMoveAtNode(
              existing.tree,
              tipNode.id,
              legalMove.from,
              legalMove.to,
              legalMove.promotion
            );
            if (committedTree) {
              const movedNode = committedTree.nodes[committedTree.currentNodeId];
              const clkState = snap.clocks ?? liveClocksByGameIdRef.current[tableId];
              const moverMs =
                movedNode?.turnBefore === 'b'
                  ? (clkState && 'blackMs' in clkState ? clkState.blackMs : undefined)
                  : (clkState && 'whiteMs' in clkState ? clkState.whiteMs : undefined);
              if (
                movedNode &&
                typeof moverMs === 'number' &&
                Number.isFinite(moverMs) &&
                !movedNode.comment?.includes('[%clk')
              ) {
                const clkTag = `[%clk ${formatClockHms(moverMs)}]`;
                committedTree = setNodeComment(
                  committedTree,
                  movedNode.id,
                  movedNode.comment?.trim() ? `${movedNode.comment.trim()} ${clkTag}` : clkTag
                );
              }
              dgtWsTableTreesRef.current.set(tableId, {
                ...existing,
                tree: committedTree,
                lastPlacement: targetPlacement,
              });
              setGames((prev) =>
                mergeBroadcastGamesSnapshot(prev, [
                  {
                    id: tableId,
                    white,
                    black,
                    result: committedTree!.headers.Result || '*',
                    site: `LiveChess · ${tableId}`,
                    pgn: exportTreeToPgn(committedTree!),
                  },
                ])
              );
              setLastUpdatedAt(Date.now());
            }
          } else if (normalizeEpd(snap.fen) === normalizeEpd(INITIAL_FEN)) {
            const resetTree = createEmptyGameTree(INITIAL_FEN, {
              Event: 'DGT LiveChess Broadcast',
              Site: `LiveChess · ${tableId}`,
              White: white,
              Black: black,
            });
            dgtWsTableTreesRef.current.set(tableId, {
              ...existing,
              tree: resetTree,
              lastPlacement: targetPlacement,
            });
            setGames((prev) =>
              mergeBroadcastGamesSnapshot(prev, [
                {
                  id: tableId,
                  white,
                  black,
                  result: '*',
                  site: `LiveChess · ${tableId}`,
                  pgn: exportTreeToPgn(resetTree),
                },
              ])
            );
            setLastUpdatedAt(Date.now());
          }
          break;
        }
      }
    },
    [findLegalMoveForPlacement, updateDgtClockEntry]
  );

  const connectDgtWs = useCallback(
    async (endpointOverride?: string): Promise<boolean> => {
      const targetEndpoint = (endpointOverride ?? dgtWsEndpoint).trim() || 'ws://127.0.0.1:1982';
      const check = validateDgtLoopbackEndpoint(targetEndpoint);
      if (!check.ok || !check.normalizedUrl) {
        setError(
          isNl
            ? 'Alleen lokale LiveChess loopback-adressen (ws://127.0.0.1 / localhost) zijn toegestaan.'
            : 'Only local LiveChess loopback addresses (ws://127.0.0.1 / localhost) are permitted.'
        );
        return false;
      }

      roundRequestIdRef.current += 1;
      roundAbortRef.current?.abort();
      customUrlRequestIdRef.current += 1;
      customUrlAbortRef.current?.abort();
      dgtRequestIdRef.current += 1;

      if (sourceKindRef.current !== 'dgt-ws') {
        prevRoundKeyRef.current = '';
        sourceKindRef.current = 'dgt-ws';
        prevSourceKindRef.current = 'dgt-ws';
        setSourceKind('dgt-ws');
      }

      setDgtWsEndpoint(check.normalizedUrl);
      setGames([]);
      setLiveClocks(null);
      setLiveClocksByGameId({});
      setActiveGameId(null);
      lastBroadcastTipNodeIdRef.current = null;
      dgtWsTableTreesRef.current.clear();
      setLoadingGames(true);
      setError(null);

      if (!dgtWsAdapterRef.current) {
        const transport: DgtLiveChessBridgeTransport = {
          probe: async (ep?: string) =>
            window.shamata?.eboardProbeLiveChess
              ? window.shamata.eboardProbeLiveChess({ endpoint: ep })
              : {
                  ok: false,
                  endpoint: ep ?? targetEndpoint,
                  tables: [],
                  errorCode: 'UNSUPPORTED_IN_RUNTIME',
                  error: 'Electron bridge unavailable.',
                },
          connect: async (
            ep?: string,
            serial?: string,
            role?: 'desk-input' | 'broadcast-source'
          ) =>
            window.shamata?.eboardConnectLiveChess
              ? window.shamata.eboardConnectLiveChess({
                  endpoint: ep,
                  tableSerial: serial,
                  role,
                })
              : { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME', error: 'Electron bridge unavailable.' },
          disconnect: async () => {
            await window.shamata?.eboardDisconnectLiveChess?.();
          },
          subscribeTable: async (serial: string | null) =>
            window.shamata?.eboardSubscribeLiveChessTable
              ? window.shamata.eboardSubscribeLiveChessTable({ tableSerial: serial })
              : { ok: false, error: 'Electron bridge unavailable.' },
          sendCommand: async (command: string, args?: Record<string, unknown>) =>
            window.shamata?.eboardSendLiveChessCommand
              ? window.shamata.eboardSendLiveChessCommand({ command, args })
              : { ok: false, error: 'Electron bridge unavailable.' },
          onBridgeEvent: (cb) =>
            window.shamata?.onEboardBridgeEvent ? window.shamata.onEboardBridgeEvent(cb) : () => {},
        };
        dgtWsAdapterRef.current = new DgtLiveChessAdapter(transport);
      }

      dgtWsUnsubRef.current?.();
      dgtWsUnsubRef.current = dgtWsAdapterRef.current.subscribe(handleDgtWsAdapterEvent);

      try {
        await dgtWsAdapterRef.current.connect({
          endpoint: check.normalizedUrl,
          role: 'broadcast-source',
        });
        const connected = dgtWsAdapterRef.current.getConnectionState() === 'CONNECTED';
        setDgtWsStatus(dgtWsAdapterRef.current.getConnectionState());
        setLoadingGames(false);
        if (connected) {
          setStreamMode('dgt-ws');
          setLastUpdatedAt(Date.now());
        }
        return connected;
      } catch (err) {
        setLoadingGames(false);
        setDgtWsStatus('ERROR');
        setError(
          err instanceof Error
            ? err.message
            : isNl
              ? 'Verbinding met DGT LiveChess WebSocket mislukt.'
              : 'Failed to connect to DGT LiveChess WebSocket.'
        );
        return false;
      }
    },
    [dgtWsEndpoint, handleDgtWsAdapterEvent, isNl]
  );

  const disconnectDgtWs = useCallback(async () => {
    dgtWsUnsubRef.current?.();
    dgtWsUnsubRef.current = null;
    await dgtWsAdapterRef.current?.disconnect().catch(() => {});
    setDgtWsStatus('DISCONNECTED');
    setDgtWsTables([]);
    dgtWsTableTreesRef.current.clear();
    if (sourceKindRef.current === 'dgt-ws') {
      setGames([]);
      setLiveClocks(null);
      setLiveClocksByGameId({});
      setActiveGameId(null);
      lastBroadcastTipNodeIdRef.current = null;
      setStreamMode('idle');
    }
  }, []);

  const refreshActiveRound = useCallback(async () => {
    const activeSource = sourceKindRef.current;
    if (activeSource === 'lichess') {
      const roundId = selectedRoundIdRef.current;
      if (!roundId) {
        await handleLoadTournaments();
        return;
      }
      const reqId = ++roundRequestIdRef.current;
      setLoadingGames(true);
      setError(null);
      const res = await fetchBroadcastRoundGames(roundId);
      if (
        sourceKindRef.current !== 'lichess' ||
        selectedRoundIdRef.current !== roundId ||
        reqId !== roundRequestIdRef.current
      ) {
        return;
      }
      setLoadingGames(false);
      if (!res.ok) {
        setError(res.error ?? (isNl ? 'Kon ronde-PGN niet laden.' : 'Could not load round PGN.'));
        return;
      }
      setGames((prev) =>
        prev.length > 0 ? mergeBroadcastGamesSnapshot(prev, res.games) : res.games
      );
      setLastUpdatedAt(Date.now());
      return;
    }
    if (activeSource === 'custom-url' && customPgnUrl) {
      const reqId = ++customUrlRequestIdRef.current;
      await pollCustomUrlOnce(customPgnUrl, { showSpinner: true, reqId });
      return;
    }
    if (activeSource === 'dgt-file' && watchedFilePath) {
      await startWatchingDgtFile(watchedFilePath);
      return;
    }
    if (activeSource === 'dgt-ws') {
      await connectDgtWs(dgtWsEndpoint);
    }
  }, [
    connectDgtWs,
    customPgnUrl,
    dgtWsEndpoint,
    handleLoadTournaments,
    isNl,
    pollCustomUrlOnce,
    startWatchingDgtFile,
    watchedFilePath,
  ]);

  // Non-destructive Main-Board Auto-Sync Effect
  useEffect(() => {
    if (!autoSyncMainBoard || !activeGameId || isActivelyPlayingGame || activeDrillActive) {
      return;
    }
    const activeGame = games.find((g) => g.id === activeGameId);
    if (!activeGame) return;

    const res = mergeLiveBroadcastPgnIntoTree(treeRef.current, activeGame.pgn, {
      allowReplaceDifferentGame: false,
      lastBroadcastTipNodeId: lastBroadcastTipNodeIdRef.current,
    });

    if (res.gameMismatch) {
      setAutoSyncMainBoard(false);
      return;
    }

    if (res.ok) {
      updateLiveTipNodeId(res.liveTipNodeId);
      const liveTableClock =
        sourceKindRef.current === 'dgt-ws' ? liveClocksByGameIdRef.current[activeGameId] : undefined;
      if (liveTableClock) {
        setLiveClocks(liveTableClock);
      } else {
        const clocks = extractLatestBroadcastClocks(res.tree);
        setLiveClocks(
          clocks.whiteClock || clocks.blackClock
            ? {
                white: clocks.whiteClock,
                black: clocks.blackClock,
                activeTurn: clocks.activeTurn,
              }
            : null
        );
      }
      if (res.tree !== treeRef.current) {
        setTree(res.tree);
      }
    }
  }, [
    games,
    activeGameId,
    autoSyncMainBoard,
    isActivelyPlayingGame,
    activeDrillActive,
    setTree,
  ]);

  const loadBroadcastGameIntoTree = useCallback(
    (game: BroadcastBoardGame) => {
      setActiveGameId(game.id);
      setAutoSyncMainBoard(true);
      onResetAnalysisOverlays();
      const tcMatch = game.pgn?.match(/\[TimeControl\s+"([^"]+)"\]/i);
      const tcHeader = tcMatch?.[1]?.trim();

      const res = mergeLiveBroadcastPgnIntoTree(treeRef.current, game.pgn, {
        allowReplaceDifferentGame: true,
      });
      if (res.ok) {
        updateLiveTipNodeId(res.liveTipNodeId);
        const nextTree =
          tcHeader && !res.tree.headers.TimeControl
            ? updateGameHeaders(res.tree, { TimeControl: tcHeader })
            : res.tree;
        const clocks = extractLatestBroadcastClocks(nextTree);
        setLiveClocks(
          clocks.whiteClock || clocks.blackClock
            ? {
                white: clocks.whiteClock,
                black: clocks.blackClock,
                activeTurn: clocks.activeTurn,
              }
            : null
        );
        setTree(nextTree);
      } else {
        const parsed = importPgnToTree(game.pgn);
        if (parsed) {
          let tipped = stepToEnd(parsed);
          if (tcHeader && !tipped.headers.TimeControl) {
            tipped = updateGameHeaders(tipped, { TimeControl: tcHeader });
          }
          updateLiveTipNodeId(tipped.currentNodeId);
          const clocks = extractLatestBroadcastClocks(tipped);
          setLiveClocks(
            clocks.whiteClock || clocks.blackClock
              ? {
                  white: clocks.whiteClock,
                  black: clocks.blackClock,
                  activeTurn: clocks.activeTurn,
                }
              : null
          );
          setTree(tipped);
        }
      }
    },
    [onResetAnalysisOverlays, setTree]
  );

  const selectBroadcastGame = useCallback(
    (game: BroadcastBoardGame) => {
      transitionStudioModeRef.current('load_game', () => {
        loadBroadcastGameIntoTree(game);
        showToast(
          isNl
            ? `Live partij geladen: ${game.white} – ${game.black}`
            : `Live game loaded: ${game.white} – ${game.black}`,
          'success'
        );
      });
    },
    [isNl, loadBroadcastGameIntoTree, showToast, transitionStudioModeRef]
  );

  const analyzeGameInStudio = useCallback(
    (game: BroadcastBoardGame) => {
      transitionStudioModeRef.current('load_game', () => {
        loadBroadcastGameIntoTree(game);
        onAnalyzeInStudio?.();
        showToast(
          isNl
            ? `Analyse in Studio gestart: ${game.white} – ${game.black}`
            : `Analyzing in Studio: ${game.white} – ${game.black}`,
          'success'
        );
      });
    },
    [isNl, loadBroadcastGameIntoTree, onAnalyzeInStudio, showToast, transitionStudioModeRef]
  );

  const sendGameToRepertoire = useCallback(
    (game: BroadcastBoardGame, side?: PieceColor) => {
      const chapter = buildBroadcastRepertoireChapter(game, side);
      onSavePgnToRepertoire(chapter.title, chapter.side, chapter.pgn, chapter.notes);
      onOpenPanel('repertoire');
      showToast(
        isNl
          ? `Opgeslagen in Repertoire: ${chapter.title}`
          : `Saved to Repertoire: ${chapter.title}`,
        'success'
      );
    },
    [isNl, onOpenPanel, onSavePgnToRepertoire, showToast]
  );

  const sendGameToHorizon = useCallback(
    (game: BroadcastBoardGame, useCurrentBoardPosition?: boolean) => {
      const fen =
        useCurrentBoardPosition && game.id === activeGameId
          ? currentFen
          : (extractBroadcastGameLastFen(game.pgn) ?? currentFen);
      onSendFenToHorizon(fen, game.id === activeGameId ? undefined : game.pgn);
      showToast(
        isNl
          ? `Verzonden naar Horizon Minimax: ${game.white} – ${game.black}`
          : `Sent to Horizon Minimax: ${game.white} – ${game.black}`,
        'info'
      );
    },
    [activeGameId, currentFen, isNl, onSendFenToHorizon, showToast]
  );

  const saveGameToDatabase = useCallback(
    async (game: BroadcastBoardGame) => {
      if (window.shamata?.dbAddGamePgn) {
        const res = await window.shamata.dbAddGamePgn({
          pgn: game.pgn,
          sourceName: 'Broadcast Captures',
        });
        if (res.ok && res.sources) {
          const total =
            res.totalAll ?? res.sources.reduce((acc, s) => acc + s.gameCount, 0);
          onDatabaseUpdated(res.sources, total);
          showToast(
            isNl
              ? `Partij opgeslagen in Database: ${game.white} – ${game.black}`
              : `Saved game to Database: ${game.white} – ${game.black}`,
            'success'
          );
          return;
        }
        if (!res.ok && res.error) {
          showToast(res.error, 'error');
          return;
        }
      }
      onFallbackSaveToLibrary(game.pgn, game);
      showToast(
        isNl
          ? `Partij bewaard in Mijn Partijen: ${game.white} – ${game.black}`
          : `Saved game to My Games: ${game.white} – ${game.black}`,
        'success'
      );
    },
    [isNl, onDatabaseUpdated, onFallbackSaveToLibrary, showToast]
  );

  const stopBroadcastSession = useCallback(async () => {
    roundRequestIdRef.current += 1;
    customUrlRequestIdRef.current += 1;
    dgtRequestIdRef.current += 1;
    roundAbortRef.current?.abort();
    customUrlAbortRef.current?.abort();
    if (watchedFilePathRef.current) {
      await window.shamata?.broadcastStopFileWatch?.();
      setWatchedFilePath(null);
    }
    dgtWsUnsubRef.current?.();
    dgtWsUnsubRef.current = null;
    await dgtWsAdapterRef.current?.disconnect().catch(() => {});
    setDgtWsStatus('DISCONNECTED');
    setDgtWsTables([]);
    dgtWsTableTreesRef.current.clear();
    prevRoundKeyRef.current = '';
    updateLiveTipNodeId(null);
    customUrlMetaRef.current = {};
    sourceKindRef.current = 'lichess';
    prevSourceKindRef.current = 'lichess';
    setGames([]);
    setActiveGameId(null);
    setLiveClocks(null);
    setLiveClocksByGameId({});
    setCustomPgnUrl('');
    setCustomUrlMeta({});
    setSelectedRoundId(null);
    setError(null);
    setLoadingGames(false);
    setStreamMode('idle');
    setSourceKind('lichess');
  }, []);

  const shadowSyncStatus = useMemo(
    () => computeLiveShadowSyncStatus(tree, liveTipNodeId, activeGameId),
    [tree, liveTipNodeId, activeGameId]
  );

  const jumpToLiveTip = useCallback(() => {
    const targetId = lastBroadcastTipNodeIdRef.current;
    if (!targetId) return;
    setTree((prev) => (prev.nodes[targetId] ? navigateToNode(prev, targetId) : prev));
  }, [setTree]);

  return {
    sourceKind,
    setSourceKind,
    tournaments,
    remoteTours,
    loadingList,
    searchingRemote,
    selectedTourId,
    selectedRoundId,
    tourQuery,
    tourStatus,
    handleLoadTournaments,
    handleRemoteSearch,
    handleSelectTournament,
    setSelectedRoundId,
    setTourQuery,
    setTourStatus,
    clearRemoteSearch,
    customPgnUrl,
    setCustomPgnUrl,
    connectCustomUrl,
    customUrlMeta,
    watchedFilePath,
    selectAndWatchDgtFile,
    startWatchingDgtFile,
    stopWatchingDgtFile,
    dgtWsEndpoint,
    setDgtWsEndpoint,
    dgtWsStatus,
    dgtWsTables,
    connectDgtWs,
    disconnectDgtWs,
    liveClocksByGameId,
    games,
    activeGameId,
    followLive,
    setFollowLive,
    autoSyncMainBoard,
    setAutoSyncMainBoard,
    streamMode,
    lastUpdatedAt,
    loadingGames,
    error,
    liveClocks,
    alerts,
    activeTournamentName,
    activeRoundName,
    refreshActiveRound,
    selectBroadcastGame,
    analyzeGameInStudio,
    sendGameToRepertoire,
    sendGameToHorizon,
    saveGameToDatabase,
    stopBroadcastSession,
    stripEdge,
    setStripEdge,
    shadowSyncStatus,
    jumpToLiveTip,
  };
}
