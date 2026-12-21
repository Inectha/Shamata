import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Crown,
  Database,
  FolderOpen,
  Globe2,
  GraduationCap,
  HelpCircle,
  Layers,
  ListFilter,
  Loader2,
  Maximize2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shuffle,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { importPgnToTree } from '../core/gameTree';
import { t } from '../core/i18n';
import {
  filterAndSortDatabaseGames,
  queryDatabaseByPosition,
} from '../core/pgnDatabase';
import {
  computeChapterSrsSummary,
  type SrsProgressStore,
} from '../core/repertoireSrs';
import {
  countPiecesInFen,
  isTablebaseEligible,
  querySyzygyTablebase,
  type TablebaseQueryResult,
} from '../core/tablebase';
import type {
  DatabaseGameRecord,
  DatabaseGameSummary,
  DatabaseImportProgress,
  DatabaseSourceInfo,
  EngineConfig,
  LanguageId,
  PieceColor,
  PolyglotBookInfo,
  PolyglotBookMove,
  PositionMoveStat,
  RepertoireChapter,
  RepertoireNoveltyScanResponse,
  SavedLibraryGame,
} from '../types/chess';
import type { FsrsRating } from '../core/repertoireFsrs';
import type { FsrsOverrideBanner } from '../hooks/useRepertoireFsrsHelpers';
import type { Drill360SessionState } from '../hooks/useTrainingSession';
import {
  OpeningExplorerStrip,
  type OpeningExplorerSourceOption,
} from './OpeningExplorerStrip';
import { Drill360Card, FsrsOverrideBar } from './TrainingCards';

interface PreparationPanelProps {
  lang: LanguageId;
  fen: string;
  databaseGames: DatabaseGameRecord[];
  dbSources: DatabaseSourceInfo[];
  dbTotalGames: number;
  dbImportProgress: DatabaseImportProgress | null;
  lastImportedDb?: { sourceName: string; seq: number } | null;
  polyglotBooks: PolyglotBookInfo[];
  savedGames: SavedLibraryGame[];
  repertoire: RepertoireChapter[];
  srsStore: SrsProgressStore;
  engines: EngineConfig[];
  activeDrill: {
    chapterId: string;
    side: PieceColor;
    mode?: 'line' | 'srs' | 'random';
    solvedMoves: number;
    totalPlayerMoves: number;
    feedback: 'waiting' | 'correct' | 'wrong' | 'completed' | 'good_alternative';
    expectedHintSan?: string;
    hintLevel?: 0 | 1 | 2;
    currentPathSan?: string;
    lastFsrsOverride?: FsrsOverrideBanner | null;
  } | null;
  onRequestDrillHint?: (level?: 1 | 2) => void;
  onOverrideLastFsrsRating?: (rating: FsrsRating) => void;
  drill360Session?: Drill360SessionState | null;
  onStart360Drill?: () => void;
  onSubmit360Choice?: (moveUciOrQuietAction: string) => void;
  onNext360Card?: () => void;
  onStop360Drill?: () => void;
  onPlaySanMoveFromBook: (san: string) => void;
  onLoadDatabaseGame: (pgn: string) => void;
  onLoadDatabaseGameById: (gameId: string) => void;
  onOpenDatabaseBrowser: (initialScope?: 'all' | 'position' | 'pawns') => void;
  onOpenOpponentPrep: () => void;
  onImportDatabasePgnFile: () => void;
  onCancelDatabaseImport: () => void;
  onRemoveDatabaseSource: (sourceId: string) => void;
  onAddPolyglotBook: () => void;
  onRemovePolyglotBook: (bookId: string) => void;
  onSaveCurrentToLibrary: () => void;
  onDeleteLibraryGame: (id: string) => void;
  onExportLibraryGamePgn: (game: SavedLibraryGame) => void;
  onLoadRepertoireChapter: (chapter: RepertoireChapter) => void;
  onSaveCurrentTreeToRepertoire: (title: string, side: PieceColor, notes: string) => void;
  onDeleteRepertoireChapter: (id: string) => void;
  onExportRepertoireChapterPgn: (chapter: RepertoireChapter) => void;
  onExportRepertoireChapterPdf: (chapter: RepertoireChapter) => void;
  onUpdateChapterFromCurrentTree: (chapterId: string) => void;
  onImportPgnToRepertoire: () => void;
  onOpenRepertoireStudio: () => void;
  onStartRepertoireDrill: (chapter: RepertoireChapter, mode?: 'line' | 'srs' | 'random') => void;
  onScanRepertoireNovelties: (
    chapter: RepertoireChapter
  ) => Promise<RepertoireNoveltyScanResponse | null>;
  onStopRepertoireDrill: () => void;
}

interface MastersApiMove {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  averageRating?: number;
}

interface MastersApiTopGame {
  id: string;
  winner?: 'white' | 'black' | null;
  white: { name: string; rating: number };
  black: { name: string; rating: number };
  year: number;
}

interface MastersApiResponse {
  white: number;
  draws: number;
  black: number;
  moves: MastersApiMove[];
  topGames?: MastersApiTopGame[];
  opening?: { eco: string; name: string } | null;
}

export const PreparationPanel: React.FC<PreparationPanelProps> = ({
  lang,
  fen,
  databaseGames,
  dbSources,
  dbTotalGames,
  dbImportProgress,
  lastImportedDb,
  polyglotBooks,
  savedGames,
  repertoire,
  srsStore,
  engines,
  activeDrill,
  onPlaySanMoveFromBook,
  onLoadDatabaseGame,
  onLoadDatabaseGameById,
  onOpenDatabaseBrowser,
  onOpenOpponentPrep,
  onImportDatabasePgnFile,
  onCancelDatabaseImport,
  onRemoveDatabaseSource,
  onAddPolyglotBook,
  onRemovePolyglotBook,
  onSaveCurrentToLibrary,
  onDeleteLibraryGame,
  onExportLibraryGamePgn,
  onLoadRepertoireChapter,
  onSaveCurrentTreeToRepertoire,
  onDeleteRepertoireChapter,
  onExportRepertoireChapterPgn,
  onExportRepertoireChapterPdf,
  onUpdateChapterFromCurrentTree,
  onImportPgnToRepertoire,
  onOpenRepertoireStudio,
  onStartRepertoireDrill,
  onScanRepertoireNovelties,
  onStopRepertoireDrill,
  onRequestDrillHint,
  onOverrideLastFsrsRating,
  drill360Session = null,
  onStart360Drill,
  onSubmit360Choice,
  onNext360Card,
  onStop360Drill,
}) => {
  const [activeTab, setActiveTab] = useState<'database' | 'library' | 'repertoire'>('database');
  const [searchMode, setSearchMode] = useState<
    'all' | 'position' | 'pawns' | 'book' | 'tablebase' | 'masters'
  >('position');
  const [bookMoves, setBookMoves] = useState<PolyglotBookMove[]>([]);
  const [tbData, setTbData] = useState<TablebaseQueryResult | null>(null);
  const [tbLoading, setTbLoading] = useState(false);
  const [noveltyScanningId, setNoveltyScanningId] = useState<string | null>(null);
  const [noveltyScanResult, setNoveltyScanResult] = useState<{
    chapterTitle: string;
    data: RepertoireNoveltyScanResponse;
  } | null>(null);
  const [dbSourceFilter, setDbSourceFilter] = useState<string>('all');
  const [dbFilterQuery, setDbFilterQuery] = useState('');
  const [dbResultFilter, setDbResultFilter] = useState('all');
  const [dbMinElo, setDbMinElo] = useState(0);

  const pieceCount = useMemo(() => countPiecesInFen(fen), [fen]);
  const tbEligible = useMemo(() => isTablebaseEligible(fen), [fen]);

  // Query 7-man Syzygy Tablebase when <= 7 pieces are on the board (with automatic offline local UCI fallback)
  useEffect(() => {
    if (!tbEligible) {
      setTbData(null);
      setTbLoading(false);
      return;
    }
    const controller = new AbortController();
    setTbLoading(true);
    const primaryLocal = engines.find((e) => e.enabled) ?? engines[0];
    const syzOpt = primaryLocal?.customOptions?.SyzygyPath;
    const offlineFallback =
      primaryLocal && window.shamata?.evaluatePositionTopLines
        ? {
            enginePath: primaryLocal.path,
            syzygyPath: typeof syzOpt === 'string' && syzOpt.trim() ? syzOpt.trim() : undefined,
            evalLines: (req: {
              enginePath: string;
              fen: string;
              multiPv: number;
              movetimeMs: number;
            }) => window.shamata!.evaluatePositionTopLines(req),
          }
        : undefined;

    querySyzygyTablebase(fen, controller.signal, offlineFallback)
      .then((res) => {
        if (!controller.signal.aborted) setTbData(res);
      })
      .finally(() => {
        if (!controller.signal.aborted) setTbLoading(false);
      });
    return () => controller.abort();
  }, [fen, tbEligible, engines]);

  const chapterSrsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeChapterSrsSummary>>();
    for (const chap of repertoire) {
      const parsed = importPgnToTree(chap.pgn);
      if (parsed) {
        map.set(chap.id, computeChapterSrsSummary(chap, parsed, srsStore));
      }
    }
    return map;
  }, [repertoire, srsStore]);

  const hasElectronDb = typeof window !== 'undefined' && Boolean(window.shamata?.dbQueryGames);

  const sourceNames = useMemo(() => {
    if (hasElectronDb && dbSources.length > 0) {
      return dbSources.map((s) => s.name);
    }
    const set = new Set<string>();
    for (const g of databaseGames) {
      if (g.sourceName) set.add(g.sourceName);
    }
    return Array.from(set);
  }, [hasElectronDb, dbSources, databaseGames]);

  const explorerSources = useMemo<OpeningExplorerSourceOption[]>(() => {
    if (hasElectronDb && dbSources.length > 0) {
      return dbSources.map((s) => ({ id: s.id, name: s.name }));
    }
    return sourceNames.map((name) => ({ id: name, name }));
  }, [hasElectronDb, dbSources, sourceNames]);

  const selectedExplorerSourceId = useMemo(() => {
    if (dbSourceFilter === 'all') return 'all';
    const matched = explorerSources.find(
      (s) => s.id === dbSourceFilter || s.name === dbSourceFilter
    );
    return matched?.id ?? dbSourceFilter;
  }, [dbSourceFilter, explorerSources]);

  const handleExplorerSourceChange = (val: string) => {
    if (!val || val === 'all') {
      setDbSourceFilter('all');
      return;
    }
    const matched = explorerSources.find((s) => s.id === val || s.name === val);
    setDbSourceFilter(matched?.name ?? val);
  };

  // Reset source filter if selected source was removed
  useEffect(() => {
    if (dbSourceFilter !== 'all' && !sourceNames.includes(dbSourceFilter)) {
      setDbSourceFilter('all');
    }
  }, [dbSourceFilter, sourceNames]);

  // Automatically switch to "All Games" & highlight the newly imported database when user imports a PGN DB
  useEffect(() => {
    if (!lastImportedDb) return;
    setActiveTab('database');
    setSearchMode('all');
    setDbSourceFilter(lastImportedDb.sourceName);
    setDbFilterQuery('');
    setDbResultFilter('all');
    setDbMinElo(0);
  }, [lastImportedDb?.seq]);
  const [showNewChapterForm, setShowNewChapterForm] = useState(false);
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterSide, setChapterSide] = useState<PieceColor>('w');
  const [chapterNotes, setChapterNotes] = useState('');
  const [showHint, setShowHint] = useState(false);

  // Automatically hide hint whenever advancing to the next drill card / position
  useEffect(() => {
    setShowHint(false);
  }, [activeDrill?.chapterId, activeDrill?.solvedMoves, activeDrill?.currentPathSan]);

  // Live FIDE Masters Explorer state (cached by FEN)
  const [mastersData, setMastersData] = useState<MastersApiResponse | null>(null);
  const [mastersLoading, setMastersLoading] = useState(false);
  const [mastersError, setMastersError] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab !== 'database' || searchMode !== 'masters') return;
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(async () => {
      setMastersLoading(true);
      setMastersError(null);
      const reqTimeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 8000);
      try {
        const res = await fetch(
          `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error(`Status ${res.status}`);
        const json = (await res.json()) as MastersApiResponse;
        setMastersData(json);
      } catch (err) {
        if ((err as Error).name !== 'AbortError' || timedOut) {
          setMastersError(t(lang, 'mastersOfflineError'));
        }
      } finally {
        clearTimeout(reqTimeout);
        setMastersLoading(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeTab, searchMode, fen]);

  const [backendMoveStats, setBackendMoveStats] = useState<PositionMoveStat[]>([]);
  const [backendGames, setBackendGames] = useState<DatabaseGameSummary[]>([]);
  const [backendTotalMatching, setBackendTotalMatching] = useState(0);

  useEffect(() => {
    if (searchMode !== 'book' || !window.shamata?.bookQueryPosition) return;
    let active = true;
    window.shamata.bookQueryPosition(fen).then((moves) => {
      if (active) setBookMoves(moves);
    });
    return () => {
      active = false;
    };
  }, [searchMode, fen, polyglotBooks.length]);

  useEffect(() => {
    if (!hasElectronDb || !window.shamata?.dbQueryPosition) return;
    let cancelled = false;

    const timer = setTimeout(() => {
      const options =
        dbMinElo > 0 || dbSourceFilter !== 'all'
          ? {
              ...(dbMinElo > 0 ? { minElo: dbMinElo } : {}),
              ...(dbSourceFilter !== 'all' ? { sourceId: selectedExplorerSourceId } : {}),
            }
          : undefined;
      window.shamata
        ?.dbQueryPosition(fen, options)
        .then((res) => {
          if (!cancelled && res) setBackendMoveStats(res.moveStats);
        })
        .catch(() => {});
    }, 35);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    hasElectronDb,
    fen,
    dbMinElo,
    dbSourceFilter,
    selectedExplorerSourceId,
    dbTotalGames,
    dbSources.length,
  ]);

  useEffect(() => {
    if (!hasElectronDb || activeTab !== 'database' || searchMode === 'masters' || searchMode === 'book') return;
    let cancelled = false;
    const scope = searchMode === 'all' ? 'all' : searchMode === 'pawns' ? 'pawns' : 'position';

    const timer = setTimeout(() => {
      window.shamata
        ?.dbQueryGames({
          scope,
          fen,
          query: dbFilterQuery,
          result: dbResultFilter,
          minElo: dbMinElo,
          ecoFilter: '',
          sourceName: dbSourceFilter,
          sortBy: 'index',
          sortDir: 'asc',
          offset: 0,
          limit: 60,
        })
        .then((res) => {
          if (!cancelled && res) {
            setBackendGames(res.items);
            setBackendTotalMatching(res.totalMatching);
          }
        })
        .catch(() => {});
    }, 35);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    hasElectronDb,
    activeTab,
    searchMode,
    fen,
    dbFilterQuery,
    dbResultFilter,
    dbMinElo,
    dbSourceFilter,
    dbTotalGames,
    dbSources.length,
  ]);

  const fallbackPosQuery = useMemo(
    () =>
      hasElectronDb
        ? { moveStats: [] }
        : queryDatabaseByPosition(databaseGames, fen, {
            minElo: dbMinElo > 0 ? dbMinElo : undefined,
            sourceName: dbSourceFilter !== 'all' ? dbSourceFilter : undefined,
          }),
    [hasElectronDb, databaseGames, fen, dbMinElo, dbSourceFilter]
  );

  const fallbackDisplayedGames = useMemo(() => {
    if (hasElectronDb || searchMode === 'masters') return [];
    const scope = searchMode === 'all' ? 'all' : searchMode === 'pawns' ? 'pawns' : 'position';
    return filterAndSortDatabaseGames(databaseGames, {
      scope,
      fen,
      query: dbFilterQuery,
      result: dbResultFilter,
      minElo: dbMinElo,
      ecoFilter: '',
      sourceName: dbSourceFilter,
      sortBy: 'index',
      sortDir: 'asc',
    });
  }, [
    hasElectronDb,
    databaseGames,
    searchMode,
    fen,
    dbFilterQuery,
    dbResultFilter,
    dbMinElo,
    dbSourceFilter,
  ]);

  const moveStats = hasElectronDb ? backendMoveStats : fallbackPosQuery.moveStats;
  const displayedGames: Array<DatabaseGameSummary | DatabaseGameRecord> = hasElectronDb
    ? backendGames
    : fallbackDisplayedGames;
  const totalMatchingCount = hasElectronDb
    ? backendTotalMatching
    : fallbackDisplayedGames.length;
  const totalDbBadgeCount = hasElectronDb ? dbTotalGames : databaseGames.length;

  const mastersMoveStats: PositionMoveStat[] = useMemo(() => {
    if (!mastersData) return [];
    return mastersData.moves.map((m) => ({
      san: m.san,
      uci: m.uci,
      games: m.white + m.draws + m.black,
      whiteWins: m.white,
      draws: m.draws,
      blackWins: m.black,
      avgElo: m.averageRating,
    }));
  }, [mastersData]);

  const renderMoveStatsTable = (stats: PositionMoveStat[], emptyText: string) => {
    if (stats.length === 0) {
      return (
        <div className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-2.5 text-xs text-[var(--sh-text-muted)]">
          {emptyText}
        </div>
      );
    }

    return (
      <div className="overflow-hidden rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[10.5px] text-[var(--sh-text-muted)]">
            <tr>
              <th className="px-2.5 py-1.5">{t(lang, 'colMove')}</th>
              <th className="px-2 py-1.5 text-right">{t(lang, 'colGames')}</th>
              <th className="px-2.5 py-1.5">{t(lang, 'colResult')}</th>
              <th className="px-2 py-1.5 text-right">{t(lang, 'colElo')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--sh-border-subtle)]">
            {stats.map((st) => {
              const total = Math.max(1, st.games);
              const wPct = Math.round((st.whiteWins / total) * 100);
              const dPct = Math.round((st.draws / total) * 100);
              const bPct = Math.max(0, 100 - wPct - dPct);

              return (
                <tr
                  key={st.san}
                  onClick={() => onPlaySanMoveFromBook(st.san)}
                  className="cursor-pointer transition hover:bg-[var(--sh-bg-elevated)]"
                >
                  <td className="px-2.5 py-1.5 font-mono font-semibold text-[var(--sh-text-primary)]">
                    {st.san}
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono text-[var(--sh-text-secondary)]">
                    {st.games.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-US')}
                  </td>
                  <td className="px-2.5 py-1.5">
                    <div className="flex h-2.5 w-full overflow-hidden rounded-sm bg-[var(--sh-bg-elevated)]">
                      {wPct > 0 && (
                        <div
                          style={{ width: `${wPct}%` }}
                          className="bg-[#E5DDD0]"
                          title={`${t(lang, 'white')}: ${wPct}%`}
                        />
                      )}
                      {dPct > 0 && (
                        <div
                          style={{ width: `${dPct}%` }}
                          className="bg-[#736D65]"
                          title={`${t(lang, 'draw')}: ${dPct}%`}
                        />
                      )}
                      {bPct > 0 && (
                        <div
                          style={{ width: `${bPct}%` }}
                          className="bg-[#2C2824]"
                          title={`${t(lang, 'black')}: ${bPct}%`}
                        />
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono text-[11px] text-[var(--sh-text-muted)]">
                    {st.avgElo ?? '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="flex h-full w-full flex-col bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)]">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTab('database')}
            className={`flex items-center gap-1 rounded px-2 py-1 text-[11.5px] font-medium transition ${
              activeTab === 'database'
                ? 'bg-[var(--sh-bg-elevated)] text-sh-accent-text ring-1 ring-[#C99A5B]/45'
                : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>
              {t(lang, 'dbTab')} ({totalDbBadgeCount.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-US')})
            </span>
          </button>
          <button
            onClick={() => setActiveTab('library')}
            className={`flex items-center gap-1 rounded px-2 py-1 text-[11.5px] font-medium transition ${
              activeTab === 'library'
                ? 'bg-[var(--sh-bg-elevated)] text-sh-accent-text ring-1 ring-[#C99A5B]/45'
                : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>
              {t(lang, 'myGamesTab')} ({savedGames.length})
            </span>
          </button>
          <button
            onClick={() => setActiveTab('repertoire')}
            className={`flex items-center gap-1 rounded px-2 py-1 text-[11.5px] font-medium transition ${
              activeTab === 'repertoire'
                ? 'bg-[var(--sh-bg-elevated)] text-sh-accent-text ring-1 ring-[#C99A5B]/45'
                : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{t(lang, 'repertoireTab')}</span>
          </button>
        </div>

        {activeTab === 'database' && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              onClick={onOpenOpponentPrep}
              title={lang === 'nl' ? 'Tegenstander Scouting Dossier' : 'Opponent Scouting Dossier'}
              className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] font-medium text-sh-accent-text hover:border-sh-accent"
            >
              <Target className="h-3 w-3 text-sh-accent-text" />
              <span>Scout</span>
            </button>
            <button
              onClick={() =>
                onOpenDatabaseBrowser(searchMode === 'pawns' ? 'pawns' : searchMode === 'position' ? 'position' : 'all')
              }
              className="flex items-center gap-1 rounded border border-[#C99A5B]/55 bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] font-medium text-sh-accent-text hover:bg-[var(--sh-bg-elevated)]"
            >
              <Maximize2 className="h-3 w-3" />
              <span>{t(lang, 'openDbBrowserBtn')}</span>
            </button>
            <button
              onClick={onImportDatabasePgnFile}
              disabled={Boolean(dbImportProgress)}
              className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] hover:border-sh-accent disabled:opacity-65"
            >
              {dbImportProgress ? (
                <Loader2 className="h-3 w-3 animate-spin text-sh-accent-text" />
              ) : (
                <FolderOpen className="h-3 w-3 text-sh-accent-text" />
              )}
              <span>{dbImportProgress ? (lang === 'nl' ? 'Laden...' : 'Loading...') : '+ PGN DB'}</span>
            </button>
          </div>
        )}
        {activeTab === 'library' && (
          <button
            onClick={onSaveCurrentToLibrary}
            className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] hover:border-sh-accent"
          >
            <Plus className="h-3 w-3 text-sh-accent-text" />
            <span>{t(lang, 'saveCurrentBtn')}</span>
          </button>
        )}
        {activeTab === 'repertoire' && (
          <div className="flex flex-wrap items-center gap-1">
            {onStart360Drill && (
              <button
                type="button"
                data-testid="prep-start-360-drill-btn"
                onClick={onStart360Drill}
                className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--sh-text-primary)] hover:border-[var(--sh-accent-text)]"
              >
                <Target className="h-3 w-3 text-[var(--sh-accent-text)]" />
                <span>{t(lang, 'drill360StartBtn')}</span>
              </button>
            )}
            <button
              onClick={onOpenRepertoireStudio}
              className="flex items-center gap-1 rounded border border-[#C99A5B]/55 bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] font-medium text-sh-accent-text hover:bg-[var(--sh-bg-elevated)]"
            >
              <Maximize2 className="h-3 w-3" />
              <span>Studio</span>
            </button>
            <button
              onClick={onImportPgnToRepertoire}
              className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] hover:border-sh-accent"
            >
              <FolderOpen className="h-3 w-3 text-sh-accent-text" />
              <span>.PGN</span>
            </button>
            <button
              onClick={() => setShowNewChapterForm((v) => !v)}
              className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] hover:border-sh-accent"
            >
              <Plus className="h-3 w-3 text-sh-accent-text" />
              <span>{t(lang, 'saveTreeBtn')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Active 360 Decision Drill / Blunder Preventer Card */}
      {drill360Session && onSubmit360Choice && onNext360Card && onStop360Drill && (
        <div className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2.5">
          <Drill360Card
            lang={lang}
            session={drill360Session}
            onSubmitChoice={onSubmit360Choice}
            onNext={onNext360Card}
            onStop={onStop360Drill}
          />
        </div>
      )}

      {/* Compact Opening Explorer Strip (Always accessible inside Prep) */}
      <OpeningExplorerStrip
        lang={lang}
        fen={fen}
        moveStats={moveStats}
        sources={explorerSources}
        selectedSource={selectedExplorerSourceId}
        minElo={dbMinElo}
        onChangeSource={handleExplorerSourceChange}
        onChangeMinElo={setDbMinElo}
        onPlayMoveSan={onPlaySanMoveFromBook}
      />

      {activeTab === 'database' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex flex-col gap-1.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-2 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-0.5">
                <button
                  onClick={() => setSearchMode('position')}
                  className={`rounded px-2 py-0.5 transition ${
                    searchMode === 'position'
                      ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                      : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  {t(lang, 'localMode')}
                </button>
                <button
                  onClick={() => setSearchMode('all')}
                  className={`flex items-center gap-1 rounded px-2 py-0.5 transition ${
                    searchMode === 'all'
                      ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                      : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  <ListFilter className="h-3 w-3" />
                  <span>{t(lang, 'allGamesMode')}</span>
                </button>
                <button
                  onClick={() => setSearchMode('pawns')}
                  className={`flex items-center gap-1 rounded px-2 py-0.5 transition ${
                    searchMode === 'pawns'
                      ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                      : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  <span>{t(lang, 'pawnsMode')}</span>
                </button>
                <button
                  onClick={() => setSearchMode('book')}
                  className={`flex items-center gap-1 rounded px-2 py-0.5 transition ${
                    searchMode === 'book'
                      ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                      : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  <BookOpen className="h-3 w-3" />
                  <span>.BIN Book</span>
                </button>
                <button
                  onClick={() => setSearchMode('tablebase')}
                  className={`flex items-center gap-1 rounded px-2 py-0.5 transition ${
                    searchMode === 'tablebase'
                      ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                      : tbEligible
                        ? 'text-[var(--sh-accent-text)] hover:text-[var(--sh-text-primary)]'
                        : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  <Crown className="h-3 w-3" />
                  <span>Syzygy 7</span>
                  {tbEligible && searchMode !== 'tablebase' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--sh-accent-text)]" />
                  )}
                </button>
                <button
                  onClick={() => setSearchMode('masters')}
                  className={`flex items-center gap-1 rounded px-2 py-0.5 transition ${
                    searchMode === 'masters'
                      ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                      : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  <Globe2 className="h-3 w-3" />
                  <span>{t(lang, 'mastersMode')}</span>
                </button>
              </div>
            </div>

            {searchMode !== 'masters' && searchMode !== 'book' && searchMode !== 'tablebase' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative min-w-[120px] flex-1">
                  <Search className="pointer-events-none absolute top-1.5 left-2 h-3 w-3 text-[var(--sh-text-muted)]" />
                  <input
                    type="text"
                    value={dbFilterQuery}
                    onChange={(e) => setDbFilterQuery(e.target.value)}
                    placeholder={t(lang, 'searchPlayerEco')}
                    className="w-full rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] py-1 pr-2 pl-6 text-[11px] text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-sh-accent focus:outline-none"
                  />
                </div>
                <select
                  value={dbResultFilter}
                  onChange={(e) => setDbResultFilter(e.target.value)}
                  className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-1 text-[10.5px] text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                >
                  <option value="all">{t(lang, 'colResultShort')}: All</option>
                  <option value="1-0">1-0</option>
                  <option value="1/2-1/2">½-½</option>
                  <option value="0-1">0-1</option>
                </select>
                <select
                  value={dbMinElo}
                  onChange={(e) => setDbMinElo(Number(e.target.value))}
                  className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-1 text-[10.5px] text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                >
                  <option value={0}>Elo: All</option>
                  <option value={2000}>2000+</option>
                  <option value={2200}>2200+</option>
                  <option value={2400}>2400+</option>
                  <option value={2600}>2600+</option>
                  <option value={2700}>2700+</option>
                </select>
                {sourceNames.length > 1 && (
                  <div className="flex items-center gap-1">
                    <select
                      value={dbSourceFilter}
                      onChange={(e) => setDbSourceFilter(e.target.value)}
                      className="max-w-[140px] rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-1 text-[10.5px] text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                    >
                      <option value="all">{t(lang, 'filterSourceAll')}</option>
                      {sourceNames.map((src) => (
                        <option key={src} value={src}>
                          {src}
                        </option>
                      ))}
                    </select>
                    {dbSourceFilter !== 'all' &&
                      dbSources.some((s) => s.name === dbSourceFilter && !s.isBuiltIn) && (
                        <button
                          onClick={() => {
                            const target = dbSources.find((s) => s.name === dbSourceFilter);
                            if (target) onRemoveDatabaseSource(target.id);
                          }}
                          title={t(lang, 'removeDbTooltip')}
                          className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] p-1 text-[var(--sh-text-muted)] hover:border-[var(--sh-status-danger-border)] hover:text-[var(--sh-status-danger)]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                  </div>
                )}
              </div>
            )}

            {dbImportProgress && (
              <div className="mt-1 rounded border border-[#C99A5B]/45 bg-[var(--sh-bg-elevated)] px-2 py-1.5 text-[10.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5 truncate font-medium text-sh-accent-text">
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin text-sh-accent-text" />
                    <span className="truncate">
                      {dbImportProgress.phase === 'loading'
                        ? t(lang, 'dbPleaseWaitLoading')
                        : dbImportProgress.phase === 'saving'
                          ? t(lang, 'dbSavingCache')
                          : t(lang, 'importingDbTitle')}{' '}
                      ({dbImportProgress.sourceName} · {dbImportProgress.percent}%)
                    </span>
                  </span>
                  <button
                    onClick={onCancelDatabaseImport}
                    className="shrink-0 rounded bg-[#342824] px-1.5 py-0.5 text-[10px] text-[#E6A099] hover:bg-[#49322C]"
                  >
                    {t(lang, 'cancel')}
                  </button>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--sh-bg-elevated)]">
                  <div
                    className="h-full bg-[#C99A5B] transition-all duration-150"
                    style={{ width: `${Math.min(100, Math.max(4, dbImportProgress.percent))}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-2.5">
            {searchMode === 'tablebase' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                    <Crown className="h-3.5 w-3.5 text-sh-accent-text" />
                    <span>7-Man Syzygy Endgame Tablebase</span>
                  </span>
                  <span className="rounded bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sh-text-secondary)]">
                    {pieceCount} {lang === 'nl' ? 'stukken' : 'pieces'}
                  </span>
                </div>

                {!tbEligible ? (
                  <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3 text-[11.5px] text-[var(--sh-text-muted)]">
                    {lang === 'nl'
                      ? `Syzygy 7-mans eindspeltablebases activeren automatisch zodra er 7 of minder stukken op het bord staan (nu: ${pieceCount}).`
                      : `Syzygy 7-man endgame tablebases activate automatically when 7 or fewer pieces remain on the board (currently: ${pieceCount}).`}
                  </div>
                ) : tbLoading ? (
                  <div className="flex items-center gap-2 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3 text-xs text-sh-accent-text">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sh-accent-text" />
                    <span>
                      {lang === 'nl' ? 'Syzygy 7-mans WDL/DTZ opvragen...' : 'Querying Syzygy 7-man WDL/DTZ...'}
                    </span>
                  </div>
                ) : !tbData ? (
                  <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3 text-xs text-[var(--sh-text-muted)]">
                    {lang === 'nl'
                      ? 'Geen Syzygy-verbinding beschikbaar (controleer internetverbinding).'
                      : 'Syzygy tablebase unavailable (check internet connection).'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--sh-text-primary)]">
                          {tbData.category === 'win' || tbData.category === 'maybe-win'
                            ? lang === 'nl'
                              ? 'Gewonnen stelling'
                              : 'Winning Position'
                            : tbData.category === 'draw'
                              ? lang === 'nl'
                                ? 'Theoretisch Remise'
                                : 'Theoretical Draw'
                              : tbData.category === 'loss' || tbData.category === 'maybe-loss'
                                ? lang === 'nl'
                                  ? 'Verloren stelling'
                                  : 'Lost Position'
                                : tbData.category}
                        </span>
                        {tbData.source === 'local-engine' && (
                          <span className="rounded bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[9.5px] text-sh-accent-text">
                            Offline UCI
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-sh-accent-text">
                        {tbData.dtm !== null
                          ? `DTM ${tbData.dtm}`
                          : tbData.dtz !== null
                            ? `DTZ ${tbData.dtz}`
                            : 'WDL'}
                      </span>
                    </div>

                    <div className="overflow-hidden rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]">
                      {tbData.moves.map((mv) => {
                        const isWin = mv.category === 'win' || mv.category === 'maybe-win' || mv.category === 'cursed-win';
                        const isDraw = mv.category === 'draw';
                        const badgeCls = isWin
                          ? 'bg-[#1D3124] text-[#86C397] border-[#3E6B4C]'
                          : isDraw
                            ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)] border-[var(--sh-border-strong)]'
                            : 'bg-[#2F1B1A] text-[#F09A94] border-[#5E302C]';
                        return (
                          <button
                            key={mv.uci}
                            onClick={() => onPlaySanMoveFromBook(mv.san)}
                            className="flex w-full items-center justify-between border-b border-[var(--sh-border-subtle)] px-2.5 py-1.5 text-left text-xs transition last:border-b-0 hover:bg-[var(--sh-bg-elevated)]"
                          >
                            <span className="font-mono font-semibold text-[var(--sh-text-primary)]">{mv.san}</span>
                            <div className="flex items-center gap-2">
                              {mv.dtm !== null && (
                                <span className="font-mono text-[10.5px] text-[var(--sh-text-muted)]">
                                  DTM {mv.dtm}
                                </span>
                              )}
                              {mv.dtz !== null && (
                                <span className="font-mono text-[10.5px] text-[var(--sh-text-secondary)]">
                                  DTZ {mv.dtz}
                                </span>
                              )}
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${badgeCls}`}
                              >
                                {isWin
                                  ? lang === 'nl'
                                    ? 'Winst'
                                    : 'Win'
                                  : isDraw
                                    ? lang === 'nl'
                                      ? 'Remise'
                                      : 'Draw'
                                    : lang === 'nl'
                                      ? 'Verlies'
                                      : 'Loss'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : searchMode === 'book' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                    Polyglot Opening Books (.bin)
                  </span>
                  <button
                    onClick={onAddPolyglotBook}
                    className="flex items-center gap-1 rounded border border-[#C99A5B]/55 bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] font-medium text-sh-accent-text hover:bg-[var(--sh-bg-elevated)]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>+ .BIN Book</span>
                  </button>
                </div>

                {polyglotBooks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {polyglotBooks.map((bk) => (
                      <div
                        key={bk.id}
                        className="flex items-center gap-1.5 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[10.5px] text-[var(--sh-text-secondary)]"
                      >
                        <span>{bk.name}</span>
                        <span className="font-mono text-[10px] text-[var(--sh-text-muted)]">
                          ({bk.entryCount.toLocaleString()})
                        </span>
                        <button
                          onClick={() => onRemovePolyglotBook(bk.id)}
                          className="text-[var(--sh-text-muted)] hover:text-[#E59790]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {polyglotBooks.length === 0 ? (
                  <div className="rounded border border-dashed border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-4 text-center text-xs text-[var(--sh-text-muted)]">
                    {lang === 'nl'
                      ? 'Laad een lokaal Polyglot .bin openingsboek (zoals Cerebellum of Perfect2023) voor directe boekgewichten en nieuwtjesdetectie.'
                      : 'Load any local Polyglot .bin opening book (such as Cerebellum or Perfect2023) for instant weighted book moves.'}
                  </div>
                ) : bookMoves.length === 0 ? (
                  <div className="rounded border border-[#C99A5B]/40 bg-[var(--sh-bg-elevated)] px-3 py-2.5 text-xs text-sh-accent-text">
                    {lang === 'nl'
                      ? 'Nieuwtje / Buiten boek: geen zetten gevonden voor deze stelling in de geladen .bin boeken.'
                      : 'Novelty / Out of Book: no moves found for this position in your loaded .bin books.'}
                  </div>
                ) : (
                  <div className="overflow-hidden rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[10.5px] text-[var(--sh-text-muted)]">
                        <tr>
                          <th className="px-2.5 py-1.5">{t(lang, 'colMove')}</th>
                          <th className="px-2 py-1.5 text-right">%</th>
                          <th className="px-2.5 py-1.5">{lang === 'nl' ? 'Gewicht' : 'Weight'}</th>
                          <th className="px-2 py-1.5 text-right">{lang === 'nl' ? 'Boek' : 'Book'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--sh-border-subtle)]">
                        {bookMoves.map((bm) => (
                          <tr
                            key={bm.uci}
                            onClick={() => onPlaySanMoveFromBook(bm.san)}
                            className="cursor-pointer transition hover:bg-[var(--sh-bg-elevated)]"
                          >
                            <td className="px-2.5 py-1.5 font-mono font-semibold text-[var(--sh-text-primary)]">
                              {bm.san}
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono text-sh-accent-text">
                              {bm.percent}%
                            </td>
                            <td className="px-2.5 py-1.5">
                              <div className="h-2 w-24 overflow-hidden rounded-full bg-[var(--sh-bg-elevated)]">
                                <div
                                  className="h-full bg-[#C99A5B]"
                                  style={{ width: `${Math.min(100, Math.max(4, bm.percent))}%` }}
                                />
                              </div>
                            </td>
                            <td className="truncate px-2 py-1.5 text-right text-[10.5px] text-[var(--sh-text-muted)]">
                              {bm.bookName}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : searchMode === 'masters' ? (
              <>
                <div className="flex items-center justify-between text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                  <span>{t(lang, 'moveStatsMasters')}</span>
                  {mastersLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-sh-accent-text" />}
                </div>
                {mastersError ? (
                  <div className="rounded border border-[#54322E] bg-[#261918] px-3 py-2 text-xs text-[#F0A49F]">
                    {mastersError}
                  </div>
                ) : (
                  <>
                    {renderMoveStatsTable(
                      mastersMoveStats,
                      mastersLoading ? t(lang, 'loadingMasters') : t(lang, 'noMovesMasters')
                    )}

                    {mastersData?.topGames && mastersData.topGames.length > 0 && (
                      <div>
                        <div className="mb-1.5 text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                          {t(lang, 'topGamesFide')}
                        </div>
                        <div className="space-y-1">
                          {mastersData.topGames.slice(0, 6).map((tg) => (
                            <div
                              key={tg.id}
                              className="flex items-center justify-between rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5 text-xs"
                            >
                              <span className="truncate text-[var(--sh-text-secondary)]">
                                {tg.white.name} ({tg.white.rating}) – {tg.black.name} (
                                {tg.black.rating}) · {tg.year}
                              </span>
                              <span className="ml-2 shrink-0 font-mono text-[11px] text-sh-accent-text">
                                {tg.winner === 'white'
                                  ? '1-0'
                                  : tg.winner === 'black'
                                    ? '0-1'
                                    : '½-½'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                    <span>
                      {searchMode === 'all'
                        ? `${t(lang, 'allGamesMode')} (${totalMatchingCount.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-US')})`
                        : searchMode === 'position'
                          ? `${t(lang, 'refGamesLocal')} (${totalMatchingCount.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-US')})`
                          : `${t(lang, 'samePawnStruct')} (${totalMatchingCount.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-US')})`}
                    </span>
                    {totalMatchingCount > 50 && (
                      <button
                        onClick={() =>
                          onOpenDatabaseBrowser(searchMode === 'pawns' ? 'pawns' : searchMode === 'position' ? 'position' : 'all')
                        }
                        className="text-[10px] font-medium text-sh-accent-text normal-case hover:underline"
                      >
                        {t(lang, 'openDbBrowserBtn')} →
                      </button>
                    )}
                  </div>

                  {displayedGames.length === 0 ? (
                    <div className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-3 text-xs text-[var(--sh-text-muted)]">
                      {t(lang, 'noMatchingGames')}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {displayedGames.slice(0, 60).map((g) => (
                        <button
                          key={g.id}
                          onClick={() => onLoadDatabaseGameById(g.id)}
                          className="flex w-full items-center justify-between rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-2 text-left transition hover:border-[#C99A5B]/55 hover:bg-[var(--sh-bg-elevated)]"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate text-xs font-medium text-[var(--sh-text-primary)]">
                              {g.white} {g.whiteElo ? `(${g.whiteElo})` : ''} – {g.black}{' '}
                              {g.blackElo ? `(${g.blackElo})` : ''}
                            </div>
                            <div className="mt-0.5 truncate text-[10.5px] text-[var(--sh-text-muted)]">
                              {g.eco ? `${g.eco} · ` : ''}
                              {g.event || 'Game'} {g.date ? `(${g.date.slice(0, 4)})` : ''}
                              {g.movesPreview ? ` · ${g.movesPreview.slice(0, 32)}…` : ''}
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] text-sh-accent-text">
                            {g.result}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Personal Saved Games Library Tab */}
      {activeTab === 'library' && (
        <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
          {savedGames.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center rounded-lg border border-dashed border-[var(--sh-border-subtle)] p-5 text-center text-xs text-[var(--sh-text-muted)]">
              <Bookmark className="mb-2 h-6 w-6 text-[var(--sh-text-muted)]" />
              <p className="font-medium text-[var(--sh-text-secondary)]">{t(lang, 'noSavedGamesTitle')}</p>
              <p className="mt-1 max-w-xs text-[11px]">{t(lang, 'noSavedGamesDesc')}</p>
            </div>
          ) : (
            savedGames.map((sg) => (
              <div
                key={sg.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-2 transition hover:border-[var(--sh-border-strong)]"
              >
                <button
                  onClick={() => onLoadDatabaseGame(sg.pgn)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-xs font-medium text-[var(--sh-text-primary)]">
                    {sg.white} – {sg.black}
                  </div>
                  <div className="mt-0.5 truncate text-[10.5px] text-[var(--sh-text-muted)]">
                    {sg.eco ? `${sg.eco} · ` : ''}
                    {sg.opening || sg.title} · {sg.moveCount} {t(lang, 'movesWord')} · {sg.date}
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="rounded bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] text-sh-accent-text">
                    {sg.result}
                  </span>
                  <button
                    onClick={() => onExportLibraryGamePgn(sg)}
                    title="Exporteer als .PGN bestand"
                    className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
                  >
                    <Save className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => onDeleteLibraryGame(sg.id)}
                    title="Verwijder uit Mijn Partijen"
                    className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[#2F1E1D] hover:text-[#EA8D87]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Repertoire & Interactive Drill Tab */}
      {activeTab === 'repertoire' && (
        <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5">
          {showNewChapterForm && (
            <div className="rounded-lg border border-[#C99A5B]/45 bg-[var(--sh-bg-surface)] p-3 text-xs">
              <div className="mb-2 font-semibold text-[#E5B879]">
                {t(lang, 'saveChapterTitle')}
              </div>
              <input
                type="text"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder={t(lang, 'chapterTitlePlaceholder')}
                className="mb-2 w-full rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              />
              <div className="mb-2 flex items-center gap-2">
                <span className="text-[var(--sh-text-muted)]">{t(lang, 'repertoireFor')}</span>
                <button
                  onClick={() => setChapterSide('w')}
                  className={`rounded px-2.5 py-1 text-xs ${
                    chapterSide === 'w'
                      ? 'bg-[#E5DDD0] font-semibold text-[#181614]'
                      : 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-muted)]'
                  }`}
                >
                  {t(lang, 'white')}
                </button>
                <button
                  onClick={() => setChapterSide('b')}
                  className={`rounded px-2.5 py-1 text-xs ${
                    chapterSide === 'b'
                      ? 'bg-[#C99A5B] font-semibold text-[#181614]'
                      : 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-muted)]'
                  }`}
                >
                  {t(lang, 'black')}
                </button>
              </div>
              <input
                type="text"
                value={chapterNotes}
                onChange={(e) => setChapterNotes(e.target.value)}
                placeholder={t(lang, 'chapterNotesPlaceholder')}
                className="mb-2 w-full rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowNewChapterForm(false)}
                  className="px-2 py-1 text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  onClick={() => {
                    if (!chapterTitle.trim()) return;
                    onSaveCurrentTreeToRepertoire(
                      chapterTitle.trim(),
                      chapterSide,
                      chapterNotes.trim()
                    );
                    setChapterTitle('');
                    setChapterNotes('');
                    setShowNewChapterForm(false);
                  }}
                  className="rounded bg-[#C99A5B] px-3 py-1 font-semibold text-[#161514]"
                >
                  {t(lang, 'saveBtn')}
                </button>
              </div>
            </div>
          )}

          {activeDrill && (
            <div className="rounded-lg border border-[#C99A5B]/60 bg-[var(--sh-bg-elevated)] p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E8C088]">
                  <GraduationCap className="h-4 w-4" />
                  <span>{t(lang, 'drillActive')}</span>
                </div>
                <button
                  onClick={() => {
                    setShowHint(false);
                    onStopRepertoireDrill();
                  }}
                  className="flex items-center gap-1 rounded bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--sh-text-secondary)] hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t(lang, 'stopDrill')}</span>
                </button>
              </div>

              <p className="mt-1.5 text-xs text-[var(--sh-text-secondary)]">
                {activeDrill.feedback === 'completed' ? (
                  <span className="flex items-center gap-1.5 font-medium text-[var(--sh-accent-text)]">
                    <CheckCircle2 className="h-4 w-4" />
                    {t(lang, 'drillCompleted')}
                  </span>
                ) : activeDrill.feedback === 'wrong' ? (
                  <span className="text-[var(--sh-status-danger)]">{t(lang, 'drillWrong')}</span>
                ) : activeDrill.feedback === 'good_alternative' ? (
                  <span
                    data-testid="fsrs-good-alt-notice"
                    className="font-medium text-[var(--sh-accent-text)]"
                  >
                    {t(lang, 'fsrsGoodAltRetryNotice')}
                  </span>
                ) : (
                  <span>
                    {t(lang, 'drillPromptPrefix')}{' '}
                    <strong>
                      {activeDrill.side === 'w' ? t(lang, 'white') : t(lang, 'black')}
                    </strong>{' '}
                    ({activeDrill.solvedMoves}/{activeDrill.totalPlayerMoves}).
                  </span>
                )}
              </p>

              {activeDrill.currentPathSan && (
                <div className="mt-1 break-words font-mono text-[10.5px] leading-snug text-[var(--sh-text-muted)]">
                  {activeDrill.currentPathSan}
                </div>
              )}

              {activeDrill.feedback !== 'completed' && activeDrill.expectedHintSan && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="drill-hint-piece-btn"
                    onClick={() => {
                      onRequestDrillHint?.(1);
                    }}
                    className="flex items-center gap-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2 py-0.5 text-[10.5px] text-[var(--sh-text-secondary)] hover:border-[var(--sh-accent-text)] hover:text-[var(--sh-text-primary)]"
                  >
                    <HelpCircle className="h-3 w-3 text-[var(--sh-accent-text)]" />
                    <span>{t(lang, 'fsrsHintPieceBtn')}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="drill-hint-reveal-btn"
                    onClick={() => {
                      setShowHint((v) => !v);
                      if (!showHint) onRequestDrillHint?.(2);
                    }}
                    className="flex items-center gap-1 text-[11px] text-sh-accent-text hover:underline"
                  >
                    <span>{showHint ? t(lang, 'hideHint') : t(lang, 'fsrsHintRevealBtn')}</span>
                  </button>
                  {(activeDrill.hintLevel === 1 && !showHint) && (
                    <span className="rounded bg-[var(--sh-bg-surface)] px-2 py-0.5 font-mono text-xs text-[var(--sh-text-secondary)]">
                      {activeDrill.expectedHintSan[0]}…
                    </span>
                  )}
                  {showHint && (
                    <span className="rounded bg-[var(--sh-bg-surface)] px-2 py-0.5 font-mono text-xs text-[var(--sh-text-primary)]">
                      {activeDrill.expectedHintSan}
                    </span>
                  )}
                </div>
              )}

              {activeDrill.lastFsrsOverride && onOverrideLastFsrsRating && (
                <div className="mt-2">
                  <FsrsOverrideBar
                    lang={lang}
                    banner={activeDrill.lastFsrsOverride}
                    onOverride={onOverrideLastFsrsRating}
                  />
                </div>
              )}
            </div>
          )}

          {noveltyScanResult && (
            <div className="rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-sh-accent-text">
                  <Sparkles className="h-3.5 w-3.5 text-sh-accent-text" />
                  <span>
                    {lang === 'nl' ? 'Nieuwtjes- & Theorie-scan' : 'Novelty & Theory Scan'}:{' '}
                    {noveltyScanResult.chapterTitle}
                  </span>
                </div>
                <button
                  onClick={() => setNoveltyScanResult(null)}
                  className="text-[11px] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]"
                >
                  ✕
                </button>
              </div>
              <div className="mt-1 text-[10.5px] text-[var(--sh-text-muted)]">
                {noveltyScanResult.data.scannedPositions}{' '}
                {lang === 'nl' ? 'stellingen gescand tegen' : 'positions scanned against'}{' '}
                {noveltyScanResult.data.totalDbGames.toLocaleString()}{' '}
                {lang === 'nl' ? 'databasepartijen' : 'database games'}.
              </div>

              {noveltyScanResult.data.novelties.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="text-[10px] font-semibold tracking-wider text-[var(--sh-accent-text)] uppercase">
                    {lang === 'nl' ? 'Jouw Nieuwtjes (0 DB-partijen)' : 'Your Novelties (0 DB games)'}
                  </div>
                  {noveltyScanResult.data.novelties.slice(0, 5).map((nov, i) => (
                    <div
                      key={`${nov.nodeId}_${nov.repertoireMoveSan}_${i}`}
                      className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] text-[var(--sh-text-primary)]"
                    >
                      <span className="font-mono font-semibold text-[var(--sh-accent-text)]">
                        {nov.repertoireMoveSan}
                      </span>{' '}
                      <span className="text-[var(--sh-text-muted)]">
                        ({nov.pathSan || 'start'} · {nov.parentDbGames} DB)
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {noveltyScanResult.data.uncoveredDeviations.length > 0 ? (
                <div className="mt-2 space-y-1">
                  <div className="text-[10px] font-semibold tracking-wider text-sh-accent-text uppercase">
                    {lang === 'nl'
                      ? 'Niet-gedekte tegenstanderzetten in DB'
                      : 'Uncovered Opponent Deviations in DB'}
                  </div>
                  {noveltyScanResult.data.uncoveredDeviations.slice(0, 6).map((dev, i) => (
                    <button
                      key={`${dev.nodeId}_${dev.dbMoveSan}_${i}`}
                      onClick={() => onLoadDatabaseGameById(dev.sampleGameId)}
                      className="flex w-full items-center justify-between rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2 py-1 text-left text-[11px] transition hover:border-sh-accent"
                    >
                      <span className="truncate">
                        <strong className="font-mono text-sh-accent-text">{dev.dbMoveSan}</strong>{' '}
                        <span className="text-[var(--sh-text-muted)]">{dev.samplePlayers}</span>
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-[10px] text-[var(--sh-text-secondary)]">
                        {dev.games}× {dev.latestDate ? `· ${dev.latestDate.slice(0, 4)}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-2 text-[11px] text-[var(--sh-text-secondary)]">
                  {lang === 'nl'
                    ? 'Alle recente database-afwijkingen op deze knopen zijn al gedekt!'
                    : 'All recent database deviations at these nodes are already covered!'}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            {repertoire.map((chap) => {
              const srsInfo = chapterSrsMap.get(chap.id);
              return (
              <div
                key={chap.id}
                className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3 transition hover:border-[var(--sh-border-strong)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
                          chap.side === 'w'
                            ? 'bg-[#F2ECE1]'
                            : 'border border-[#8C847A] bg-[var(--sh-bg-elevated)]'
                        }`}
                      />
                      <span className="truncate text-[12.5px] font-semibold text-[var(--sh-text-primary)]">
                        {chap.title}
                      </span>
                      {chap.eco && (
                        <span className="rounded bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-sh-accent-text">
                          {chap.eco}
                        </span>
                      )}
                      {srsInfo && srsInfo.totalCards > 0 && (
                        <span className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--sh-text-secondary)]">
                          {srsInfo.dueCount > 0
                            ? `${srsInfo.dueCount} ${lang === 'nl' ? 'te oefenen' : 'due'}`
                            : lang === 'nl'
                              ? 'Beheerst'
                              : 'Mastered'}{' '}
                          · {srsInfo.masteredCount}/{srsInfo.totalCards}
                        </span>
                      )}
                    </div>
                    {chap.notes && (
                      <p className="mt-1 text-[11.5px] text-[var(--sh-text-muted)]">{chap.notes}</p>
                    )}
                    {srsInfo && srsInfo.totalCards > 0 && (
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-[1px] bg-[var(--sh-bg-elevated)]">
                        <div
                          className="h-full bg-[var(--sh-accent-text,#9A6C2B)] transition-all"
                          style={{
                            width: `${Math.round((srsInfo.masteredCount / srsInfo.totalCards) * 100)}%`,
                          }}
                        />
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => onDeleteRepertoireChapter(chap.id)}
                    className="rounded p-1 text-[var(--sh-text-muted)] hover:bg-[#2D1D1C] hover:text-[#EA8D87]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => onLoadRepertoireChapter(chap)}
                    className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
                  >
                    {t(lang, 'openInTree')}
                  </button>
                  <button
                    onClick={() => onUpdateChapterFromCurrentTree(chap.id)}
                    title={lang === 'nl' ? 'Overschrijf dit hoofdstuk met de huidige analyseboom' : 'Update this chapter from current analysis tree'}
                    className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[11px] text-sh-accent-text transition hover:border-sh-accent"
                  >
                    {lang === 'nl' ? 'Bijwerken' : 'Update'}
                  </button>
                  <button
                    onClick={() => {
                      setShowHint(false);
                      onStartRepertoireDrill(chap, 'srs');
                    }}
                    title={
                      lang === 'nl'
                        ? 'Spaced Repetition (SRS): traint alle zijvarianten en zwakke plekken eerst'
                        : 'Spaced Repetition (SRS): drills all sidelines prioritizing due & missed moves'
                    }
                    className="flex items-center gap-1 rounded bg-[#C99A5B]/20 px-2 py-1 text-[11px] font-medium text-[#E8C088] ring-1 ring-[#C99A5B]/40 transition hover:bg-[#C99A5B] hover:text-[#161514]"
                  >
                    <GraduationCap className="h-3.5 w-3.5" />
                    <span>SRS Drill</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowHint(false);
                      onStartRepertoireDrill(chap, 'random');
                    }}
                    title={
                      lang === 'nl'
                        ? 'Train vanuit beginpositie door een willekeurige tak van het repertoire'
                        : 'Play from the start through randomized repertoire branches'
                    }
                    className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
                  >
                    <Shuffle className="h-3 w-3 text-sh-accent-text" />
                    <span>{lang === 'nl' ? 'Zijlijnen' : 'Branches'}</span>
                  </button>
                  <button
                    disabled={noveltyScanningId === chap.id}
                    onClick={async () => {
                      setNoveltyScanningId(chap.id);
                      try {
                        const res = await onScanRepertoireNovelties(chap);
                        if (res) {
                          setNoveltyScanResult({ chapterTitle: chap.title, data: res });
                        }
                      } finally {
                        setNoveltyScanningId(null);
                      }
                    }}
                    title={
                      lang === 'nl'
                        ? 'Scan nieuwtjes & nieuwe database-afwijkingen tegen je hele database'
                        : 'Scan novelties & uncovered database deviations against your library'
                    }
                    className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)] disabled:opacity-50"
                  >
                    {noveltyScanningId === chap.id ? (
                      <Loader2 className="h-3 w-3 animate-spin text-sh-accent-text" />
                    ) : (
                      <Sparkles className="h-3 w-3 text-sh-accent-text" />
                    )}
                    <span>{lang === 'nl' ? 'Nieuwtjes' : 'Novelties'}</span>
                  </button>
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      onClick={() => onExportRepertoireChapterPgn(chap)}
                      title={lang === 'nl' ? 'Exporteer repertoire-hoofdstuk als .PGN' : 'Export repertoire chapter as .PGN'}
                      className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
                    >
                      <Save className="h-3 w-3 text-sh-accent-text" />
                      <span>.PGN</span>
                    </button>
                    <button
                      onClick={() => onExportRepertoireChapterPdf(chap)}
                      title={lang === 'nl' ? 'Exporteer repertoirekaart als .PDF' : 'Export repertoire sheet as .PDF'}
                      className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
                    >
                      <span>.PDF</span>
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
