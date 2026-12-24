import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  ChevronDown,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Database,
  FolderOpen,
  Loader2,
  Microscope,
  Search,
  Swords,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getMainlineNodes, importPgnToTree } from '../core/gameTree';
import { t } from '../core/i18n';
import {
  filterAndSortDatabaseGames,
  type DatabaseScopeMode,
  type DatabaseSortColumn,
} from '../core/pgnDatabase';
import type {
  BoardThemeId,
  DatabaseGameRecord,
  DatabaseGameSummary,
  DatabaseImportProgress,
  DatabaseSourceInfo,
  LanguageId,
  MaterialPatternKey,
  PieceSetId,
} from '../types/chess';
import { MiniPreviewBoard } from './MiniPreviewBoard';

interface DatabaseBrowserModalProps {
  embedded?: boolean;
  lang: LanguageId;
  currentBoardFen: string;
  databaseGames: DatabaseGameRecord[];
  dbSources: DatabaseSourceInfo[];
  dbTotalGames: number;
  dbImportProgress: DatabaseImportProgress | null;
  lastImportedDb?: { sourceName: string; seq: number } | null;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  initialScope?: DatabaseScopeMode;
  onClose: () => void;
  onImportDatabasePgnFile: () => void;
  onCancelDatabaseImport: () => void;
  onRemoveDatabaseSource: (sourceId: string) => void;
  onLoadGameByIdAtPly: (gameId: string, plyIndex: number) => void;
  onSparFromGameByIdAtPly: (gameId: string, plyIndex: number) => void;
  onScoutPlayer?: (playerName: string) => void;
  onOpenOnlineGames?: () => void;
}

const ROW_HEIGHT = 34;
const CHUNK_SIZE = 200;
const OVERSCAN = 10;
const MAX_SCROLL_PX = 12_000_000;

const DB_GRID_COLS_FULL =
  'grid grid-cols-[56px_minmax(0,1.25fr)_minmax(0,1.25fr)_58px_58px_58px_56px_minmax(0,1fr)_56px] items-center';
const DB_GRID_COLS_COMPACT =
  'grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_56px_56px_56px] items-center';

export const DatabaseBrowserModal: React.FC<DatabaseBrowserModalProps> = ({
  embedded = false,
  lang,
  currentBoardFen,
  databaseGames,
  dbSources,
  dbTotalGames,
  dbImportProgress,
  lastImportedDb,
  pieceSet,
  boardTheme,
  initialScope = 'all',
  onClose,
  onImportDatabasePgnFile,
  onCancelDatabaseImport,
  onRemoveDatabaseSource,
  onLoadGameByIdAtPly,
  onSparFromGameByIdAtPly,
  onScoutPlayer,
  onOpenOnlineGames,
}) => {
  const hasElectronDb = Boolean(window.shamata?.dbQueryGames);

  const [scope, setScope] = useState<DatabaseScopeMode>(initialScope);
  const [sourceName, setSourceName] = useState<string>(
    lastImportedDb?.sourceName && initialScope === 'all' ? lastImportedDb.sourceName : 'all'
  );
  const [query, setQuery] = useState('');
  const [resultFilter, setResultFilter] = useState<string>('all');
  const [minElo, setMinElo] = useState<number>(0);
  const [ecoFilter, setEcoFilter] = useState('');
  const [materialPattern, setMaterialPattern] = useState<MaterialPatternKey>('all');
  const [sortBy, setSortBy] = useState<DatabaseSortColumn>('index');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const panelRef = useRef<HTMLDivElement | null>(null);
  const [panelWidth, setPanelWidth] = useState<number>(embedded ? 640 : 1100);
  const [stackedPreviewCollapsed, setStackedPreviewCollapsed] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(440);

  const rowsCacheRef = useRef<Map<number, DatabaseGameSummary>>(new Map());
  const inflightChunksRef = useRef<Set<number>>(new Set());
  const activeQueryGenRef = useRef<number>(1);
  const [cacheRev, setCacheRev] = useState(0);

  const [backendTotalMatching, setBackendTotalMatching] = useState(0);
  const [backendTotalAll, setBackendTotalAll] = useState(dbTotalGames);
  const [queryLoading, setQueryLoading] = useState(false);

  const [selectedGame, setSelectedGame] = useState<DatabaseGameSummary | null>(null);
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(0);
  const [selectedPgn, setSelectedPgn] = useState<string | null>(null);
  const [previewPly, setPreviewPly] = useState<number>(0);

  const selectedSourceObj = useMemo(
    () => dbSources.find((s) => s.fileName === sourceName) ?? null,
    [dbSources, sourceName]
  );

  const isPositionIndexing = useMemo(
    () =>
      sourceName === 'all'
        ? dbSources.some((s) => Boolean(s.needsPositionIndex))
        : Boolean(selectedSourceObj?.needsPositionIndex),
    [dbSources, sourceName, selectedSourceObj]
  );

  const hasActiveFilters =
    scope !== 'all' ||
    query.trim() !== '' ||
    resultFilter !== 'all' ||
    minElo > 0 ||
    ecoFilter.trim() !== '' ||
    materialPattern !== 'all' ||
    sourceName !== 'all';

  const handleResetFilters = () => {
    setSourceName('all');
    setScope('all');
    setQuery('');
    setResultFilter('all');
    setMinElo(0);
    setEcoFilter('');
    setMaterialPattern('all');
  };

  // Immediately show newly imported PGN database in "All Games" even if the user was mid-game
  useEffect(() => {
    if (!lastImportedDb) return;
    setScope('all');
    setSourceName(lastImportedDb.sourceName);
    setQuery('');
    setResultFilter('all');
    setMinElo(0);
    setEcoFilter('');
    setMaterialPattern('all');
    setSelectedGame(null);
    setSelectedRowIdx(0);
  }, [lastImportedDb?.seq]);

  // Measure root panel width to switch responsively between side-by-side and stacked/compact modes
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const updatePanelWidth = () => {
      if (el.clientWidth > 0) {
        setPanelWidth((prev) => (prev === el.clientWidth ? prev : el.clientWidth));
      }
    };
    updatePanelWidth();
    const ro = new ResizeObserver(updatePanelWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Measure virtual scroll viewport height cleanly
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateHeight = () => {
      if (el.clientHeight > 0) setViewportHeight(el.clientHeight);
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset cache & scroll to top and load initial chunk whenever query criteria change
  useEffect(() => {
    if (!hasElectronDb || !window.shamata) return;
    const gen = activeQueryGenRef.current + 1;
    activeQueryGenRef.current = gen;
    rowsCacheRef.current.clear();
    inflightChunksRef.current.clear();
    setCacheRev((v) => v + 1);
    setScrollTop(0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    let active = true;
    const timer = setTimeout(() => {
      setQueryLoading(true);
      inflightChunksRef.current.add(0);
      window.shamata!
        .dbQueryGames({
          scope,
          fen: currentBoardFen,
          query,
          result: resultFilter,
          minElo,
          ecoFilter,
          materialPattern,
          sourceName,
          sortBy,
          sortDir,
          offset: 0,
          limit: CHUNK_SIZE,
        })
        .then((res) => {
          if (!active || activeQueryGenRef.current !== gen) return;
          for (let i = 0; i < res.items.length; i++) {
            rowsCacheRef.current.set(i, res.items[i]);
          }
          setBackendTotalMatching(res.totalMatching);
          setBackendTotalAll(res.totalAll);
          setCacheRev((v) => v + 1);
          setSelectedGame((prev) => {
            if (prev && res.items.some((it) => it.id === prev.id)) return prev;
            setSelectedRowIdx(0);
            return res.items[0] ?? null;
          });
        })
        .finally(() => {
          inflightChunksRef.current.delete(0);
          if (active && activeQueryGenRef.current === gen) {
            setQueryLoading(false);
          }
        });
    }, 35);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    hasElectronDb,
    scope,
    currentBoardFen,
    query,
    resultFilter,
    minElo,
    ecoFilter,
    materialPattern,
    sourceName,
    sortBy,
    sortDir,
    dbTotalGames,
    lastImportedDb?.seq,
  ]);

  // Fallback client-side filtering when running outside Electron
  const fallbackFiltered = useMemo(() => {
    if (hasElectronDb) return [];
    return filterAndSortDatabaseGames(databaseGames, {
      scope,
      fen: currentBoardFen,
      query,
      result: resultFilter,
      minElo,
      ecoFilter,
      sourceName,
      sortBy,
      sortDir,
    });
  }, [
    hasElectronDb,
    databaseGames,
    scope,
    currentBoardFen,
    query,
    resultFilter,
    minElo,
    ecoFilter,
    sourceName,
    sortBy,
    sortDir,
  ]);

  useEffect(() => {
    if (hasElectronDb) return;
    if (fallbackFiltered.length === 0) {
      setSelectedGame(null);
      setSelectedRowIdx(0);
      return;
    }
    const first = fallbackFiltered[0];
    setSelectedGame({
      id: first.id,
      sourceId: first.sourceName ?? 'default',
      sourceName: first.sourceName ?? 'GM Classics',
      white: first.white,
      black: first.black,
      whiteElo: first.whiteElo,
      blackElo: first.blackElo,
      result: first.result,
      date: first.date,
      event: first.event,
      eco: first.eco,
      opening: first.opening,
      plyCount: first.plyCount,
      hasAnnotations: Boolean(first.hasAnnotations),
      movesPreview: first.movesPreview ?? '',
    });
    setSelectedRowIdx(0);
  }, [hasElectronDb, fallbackFiltered]);

  const totalMatching = hasElectronDb ? backendTotalMatching : fallbackFiltered.length;
  const totalAll = hasElectronDb ? backendTotalAll : databaseGames.length;

  // Virtualized scroll geometry supporting 1,000,000+ rows smoothly inside Chromium max height limits
  const totalVirtualHeight = totalMatching * ROW_HEIGHT;
  const scrollScale = totalVirtualHeight > MAX_SCROLL_PX ? MAX_SCROLL_PX / totalVirtualHeight : 1;
  const spacerHeight = Math.max(0, Math.round(totalVirtualHeight * scrollScale));
  const maxPhysicalScroll = Math.max(0, spacerHeight - viewportHeight);
  const maxVirtualTop = Math.max(0, totalVirtualHeight - viewportHeight);
  const effectiveTopPx =
    maxPhysicalScroll > 0 ? (scrollTop / maxPhysicalScroll) * maxVirtualTop : 0;
  const effectiveTopRow = effectiveTopPx / ROW_HEIGHT;

  const visibleStart = Math.max(0, Math.floor(effectiveTopRow) - OVERSCAN);
  const visibleCount = Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2;
  const visibleEnd = Math.min(totalMatching, visibleStart + visibleCount);

  // Lazy chunk fetching whenever user scrolls into an uncached slice
  useEffect(() => {
    if (!hasElectronDb || !window.shamata || totalMatching === 0) return;
    const firstChunk = Math.floor(visibleStart / CHUNK_SIZE);
    const lastChunk = Math.floor(Math.max(0, visibleEnd - 1) / CHUNK_SIZE);
    const gen = activeQueryGenRef.current;

    for (let chunkIdx = firstChunk; chunkIdx <= lastChunk; chunkIdx++) {
      const startOffset = chunkIdx * CHUNK_SIZE;
      if (startOffset >= totalMatching) continue;
      if (rowsCacheRef.current.has(startOffset) || inflightChunksRef.current.has(chunkIdx)) {
        continue;
      }

      inflightChunksRef.current.add(chunkIdx);
      window.shamata
        .dbQueryGames({
          scope,
          fen: currentBoardFen,
          query,
          result: resultFilter,
          minElo,
          ecoFilter,
          materialPattern,
          sourceName,
          sortBy,
          sortDir,
          offset: startOffset,
          limit: CHUNK_SIZE,
        })
        .then((res) => {
          if (activeQueryGenRef.current !== gen) return;
          for (let i = 0; i < res.items.length; i++) {
            rowsCacheRef.current.set(startOffset + i, res.items[i]);
          }
          setCacheRev((v) => v + 1);
        })
        .finally(() => {
          inflightChunksRef.current.delete(chunkIdx);
        });
    }
  }, [
    hasElectronDb,
    visibleStart,
    visibleEnd,
    totalMatching,
    scope,
    currentBoardFen,
    query,
    resultFilter,
    minElo,
    ecoFilter,
    materialPattern,
    sourceName,
    sortBy,
    sortDir,
    cacheRev,
  ]);

  const getRowAt = useCallback(
    (idx: number): DatabaseGameSummary | null => {
      if (hasElectronDb) {
        return rowsCacheRef.current.get(idx) ?? null;
      }
      const g = fallbackFiltered[idx];
      if (!g) return null;
      return {
        id: g.id,
        sourceId: g.sourceName ?? 'default',
        sourceName: g.sourceName ?? 'GM Classics',
        white: g.white,
        black: g.black,
        whiteElo: g.whiteElo,
        blackElo: g.blackElo,
        result: g.result,
        date: g.date,
        event: g.event,
        eco: g.eco,
        opening: g.opening,
        plyCount: g.plyCount,
        hasAnnotations: Boolean(g.hasAnnotations),
        movesPreview: g.movesPreview ?? '',
      };
    },
    [hasElectronDb, fallbackFiltered, cacheRev]
  );

  // Compute human-readable visible range for footer indicator
  const displayFirstRow =
    totalMatching === 0 ? 0 : Math.min(totalMatching, Math.floor(effectiveTopRow) + 1);
  const displayLastRow =
    totalMatching === 0
      ? 0
      : Math.min(totalMatching, Math.ceil(effectiveTopRow + viewportHeight / ROW_HEIGHT));

  // Fetch PGN on-demand only for the 1 currently selected game
  useEffect(() => {
    if (!selectedGame) {
      setSelectedPgn(null);
      return;
    }
    if (hasElectronDb && window.shamata) {
      let active = true;
      window.shamata.dbGetGamePgn(selectedGame.id).then((pgn) => {
        if (active) setSelectedPgn(pgn);
      });
      return () => {
        active = false;
      };
    }
    const found = databaseGames.find((g) => g.id === selectedGame.id);
    setSelectedPgn(found?.pgn ?? null);
  }, [hasElectronDb, selectedGame?.id, databaseGames]);

  const previewNodes = useMemo(() => {
    if (!selectedPgn) return [];
    const tree = importPgnToTree(selectedPgn);
    if (!tree) return [];
    return getMainlineNodes(tree);
  }, [selectedPgn]);

  // Always reset preview to the starting position (before move 1) when selecting a different game
  useEffect(() => {
    setPreviewPly(0);
  }, [selectedGame?.id]);

  const activePreviewNode =
    previewNodes[Math.max(0, Math.min(previewPly, Math.max(0, previewNodes.length - 1)))];

  const handleSortClick = (col: DatabaseSortColumn) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'elo' || col === 'moves' || col === 'date' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (col: DatabaseSortColumn) => {
    if (sortBy !== col) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="ml-0.5 inline h-3 w-3 shrink-0 text-sh-accent-text" />
    ) : (
      <ArrowDown className="ml-0.5 inline h-3 w-3 shrink-0 text-sh-accent-text" />
    );
  };

  const isSideBySide = panelWidth >= 880;
  const tableWidth = isSideBySide ? panelWidth - 350 : panelWidth;
  const showSecondaryCols = panelWidth >= 680 && tableWidth >= 600;
  const gridColsClass = showSecondaryCols ? DB_GRID_COLS_FULL : DB_GRID_COLS_COMPACT;

  const scrollRowIntoView = useCallback(
    (idx: number) => {
      const el = scrollContainerRef.current;
      if (!el || totalMatching === 0) return;
      if (maxPhysicalScroll <= 0) return;
      const targetVirtualTop = idx * ROW_HEIGHT;
      const currentStartRow = Math.floor(effectiveTopRow);
      const currentEndRow = Math.floor(effectiveTopRow + viewportHeight / ROW_HEIGHT) - 1;
      if (idx < currentStartRow || idx > currentEndRow) {
        const desiredVirtualTop =
          idx < currentStartRow
            ? targetVirtualTop
            : Math.max(0, targetVirtualTop - viewportHeight + ROW_HEIGHT);
        const newScrollTop =
          maxVirtualTop > 0
            ? Math.round((desiredVirtualTop / maxVirtualTop) * maxPhysicalScroll)
            : 0;
        el.scrollTop = newScrollTop;
        setScrollTop(newScrollTop);
      }
    },
    [totalMatching, maxPhysicalScroll, effectiveTopRow, viewportHeight, maxVirtualTop]
  );

  const handleTableKeyDown = (e: React.KeyboardEvent) => {
    if (!selectedGame || totalMatching === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const nextIdx =
        e.key === 'ArrowDown'
          ? Math.min(totalMatching - 1, selectedRowIdx + 1)
          : Math.max(0, selectedRowIdx - 1);
      if (nextIdx !== selectedRowIdx) {
        const row = getRowAt(nextIdx);
        setSelectedRowIdx(nextIdx);
        if (row) setSelectedGame(row);
        scrollRowIntoView(nextIdx);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onLoadGameByIdAtPly(selectedGame.id, previewPly);
      onClose();
    }
  };

  const innerPanel = (
      <div
        ref={panelRef}
        className={
          embedded
            ? 'flex h-full w-full flex-col overflow-hidden bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)]'
            : 'flex h-[88vh] w-full max-w-[1240px] flex-col overflow-hidden rounded-xl border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-[0_24px_75px_rgba(0,0,0,0.78)]'
        }
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] ${
            panelWidth < 760 ? 'px-3.5 py-2' : 'px-5 py-3'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-sh-accent-text" />
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-[var(--sh-text-primary)]">
                {t(lang, 'dbBrowserTitle')}
              </h2>
              <p className="text-[11px] text-[var(--sh-text-muted)]">{t(lang, 'dbBrowserSubtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-2.5 py-1 font-mono text-[11px] text-sh-accent-text">
              {queryLoading && <Loader2 className="h-3 w-3 animate-spin" />}
              <span>
                {totalMatching.toLocaleString()} / {totalAll.toLocaleString()}{' '}
                {t(lang, 'gamesTotalLabel')}
              </span>
            </span>
            <button
              onClick={onImportDatabasePgnFile}
              disabled={Boolean(dbImportProgress)}
              className="flex items-center gap-1.5 rounded bg-[#C99A5B] px-3 py-1.5 text-xs font-semibold text-[#161514] transition hover:bg-[#D7AA6B] disabled:opacity-65"
            >
              {dbImportProgress ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FolderOpen className="h-3.5 w-3.5" />
              )}
              <span>
                {dbImportProgress
                  ? lang === 'nl'
                    ? 'Moment geduld...'
                    : 'Loading...'
                  : '+ PGN DB'}
              </span>
            </button>
            {!embedded && (
              <button
                onClick={onClose}
                className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Live Background Import Progress Banner */}
        {dbImportProgress && (
          <div className="border-b border-[#C99A5B]/45 bg-[#231E17] px-5 py-2.5 text-xs">
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-medium text-[#F2DFC2]">
                <Loader2 className="h-4 w-4 animate-spin text-sh-accent-text" />
                <span>
                  {dbImportProgress.phase === 'saving'
                    ? t(lang, 'dbSavingCache')
                    : dbImportProgress.phase === 'loading'
                      ? `${t(lang, 'dbPleaseWaitLoading')} (${dbImportProgress.sourceName})`
                      : `${t(lang, 'importingDbTitle')} (${dbImportProgress.sourceName})`}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] text-sh-accent-text">
                  {dbImportProgress.gamesParsed > 0
                    ? `${dbImportProgress.gamesParsed.toLocaleString()} ${t(lang, 'gamesTotalLabel')}`
                    : ''}
                  {dbImportProgress.gamesPerSec > 0
                    ? ` · ${dbImportProgress.gamesPerSec.toLocaleString()} ${t(lang, 'gamesPerSecLabel')}`
                    : ''}
                  {` · ${dbImportProgress.percent}%`}
                </span>
                <button
                  onClick={onCancelDatabaseImport}
                  className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--sh-text-secondary)] transition hover:border-[#8B4B46]/50 hover:bg-[#8B4B46]/10 hover:text-[#9E4640]"
                >
                  {t(lang, 'cancel')}
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-sh-subtle">
              <div
                className="h-full bg-[#C99A5B] transition-all duration-150"
                style={{ width: `${Math.max(4, dbImportProgress.percent)}%` }}
              />
            </div>
          </div>
        )}

        {/* Rich Multi-Field Filter Bar with Clean Database Dropdown */}
        <div
          className={`flex flex-wrap items-center border-b border-sh-border-subtle bg-sh-surface text-xs ${
            panelWidth < 760 ? 'gap-1.5 px-3 py-1.5' : 'gap-2 px-4 py-2'
          }`}
        >
          {dbSources.length > 0 && (
            <div className="flex items-center gap-1">
              <select
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                aria-label={t(lang, 'selectDbSourceLabel')}
                className="max-w-[230px] rounded border border-[#C99A5B]/45 bg-sh-app px-2.5 py-1.5 text-xs font-medium text-sh-accent-text focus:border-sh-accent focus:outline-none"
              >
                <option value="all">
                  {t(lang, 'filterSourceAll')} ({totalAll.toLocaleString()})
                </option>
                {dbSources.map((src) => (
                  <option key={src.id} value={src.fileName}>
                    {src.name} ({src.gameCount.toLocaleString()})
                  </option>
                ))}
              </select>
              {selectedSourceObj && !selectedSourceObj.isBuiltIn && (
                <button
                  onClick={() => {
                    setSourceName('all');
                    onRemoveDatabaseSource(selectedSourceObj.id);
                  }}
                  title={t(lang, 'removeDbTooltip')}
                  className="rounded border border-[#462926] bg-[#241817] p-1.5 text-[#E59790] transition hover:border-[#E59790]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as DatabaseScopeMode)}
            className="rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
          >
            <option value="all">{t(lang, 'filterScopeAll')}</option>
            <option value="position">{t(lang, 'filterScopePosition')}</option>
            <option value="pawns">{t(lang, 'filterScopePawns')}</option>
            <option value="annotated">{t(lang, 'filterScopeAnnotated')}</option>
          </select>

          <select
            value={materialPattern}
            onChange={(e) => setMaterialPattern(e.target.value as MaterialPatternKey)}
            className="rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
            title={lang === 'nl' ? 'Filter op materiaal- of eindspelpatroon' : 'Filter by material or endgame pattern'}
          >
            <option value="all">{lang === 'nl' ? 'Alle patronen' : 'All Patterns'}</option>
            <option value="rook_endgame">{lang === 'nl' ? 'Toreneindspel' : 'Rook Endgame'}</option>
            <option value="opposite_bishops">{lang === 'nl' ? 'Ongelijke Lopers' : 'Opposite Bishops'}</option>
            <option value="queen_vs_two_rooks">{lang === 'nl' ? 'Dame vs 2 Torens' : 'Queen vs 2 Rooks'}</option>
            <option value="exchange_imbalance">{lang === 'nl' ? 'Kwaliteitsoffer (R vs L/P)' : 'Exchange Imbalance'}</option>
            <option value="iqp_structure">{lang === 'nl' ? 'Geïsoleerde d-pion (IQP)' : 'Isolated d-Pawn (IQP)'}</option>
            <option value="bishop_pair">{lang === 'nl' ? 'Loperpaar' : 'Bishop Pair'}</option>
            <option value="minor_endgame">{lang === 'nl' ? 'Lichte-stukkeneindspel' : 'Minor Piece Endgame'}</option>
            <option value="queen_endgame">{lang === 'nl' ? 'Dame-eindspel' : 'Queen Endgame'}</option>
          </select>

          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#7E776E]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'nl'
                  ? 'Zoek speler, toernooi, opening of zetten (bijv. Carlsen, Najdorf, Rxd4)...'
                  : 'Search player, event, opening, or moves (e.g. Carlsen, Najdorf, Rxd4)...'
              }
              className="w-full rounded border border-sh-border-strong bg-sh-app py-1.5 pr-3 pl-8 text-xs text-sh-primary placeholder-[#6A645C] focus:border-sh-accent focus:outline-none"
            />
          </div>

          <select
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value)}
            className="rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
          >
            <option value="all">{t(lang, 'filterResultAll')}</option>
            <option value="1-0">1-0</option>
            <option value="1/2-1/2">1/2-1/2</option>
            <option value="0-1">0-1</option>
          </select>

          <select
            value={minElo}
            onChange={(e) => setMinElo(Number(e.target.value))}
            className="rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
          >
            <option value={0}>{t(lang, 'filterMinEloAll')}</option>
            <option value={2000}>2000+ Elo</option>
            <option value={2200}>2200+ Elo</option>
            <option value={2400}>2400+ Elo</option>
            <option value={2600}>2600+ Elo</option>
            <option value={2700}>2700+ Elo</option>
          </select>

          <input
            type="text"
            value={ecoFilter}
            onChange={(e) => setEcoFilter(e.target.value)}
            placeholder={t(lang, 'filterEcoPlaceholder')}
            className="w-[144px] shrink-0 rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 font-mono text-xs text-sh-primary placeholder-[#6A645C] focus:border-sh-accent focus:outline-none"
          />
        </div>

        {/* Main Split View: Sortable Table (Left) + Live Board & Moves Preview (Right / Stacked) */}
        <div
          className={
            isSideBySide
              ? 'grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_350px]'
              : 'flex min-h-0 min-w-0 flex-1 flex-col'
          }
          tabIndex={0}
          onKeyDown={handleTableKeyDown}
        >
          {/* Left: Virtualized Infinite-Scroll Game List (handles 1,000,000+ rows without page buttons) */}
          <div
            className={`flex min-w-0 flex-1 flex-col ${
              isSideBySide
                ? 'min-h-0 border-r border-sh-border-subtle'
                : 'min-h-[160px] border-b border-sh-border-subtle'
            }`}
          >
            {/* Fixed Sortable Header */}
            <div
              className={`${gridColsClass} shrink-0 border-b border-[#2E2B27] bg-[#1A1917] text-[10.5px] font-semibold tracking-wide text-sh-muted uppercase select-none`}
            >
              {showSecondaryCols && (
                <button
                  type="button"
                  onClick={() => handleSortClick('index')}
                  className="flex min-w-0 w-full items-center justify-start overflow-hidden px-2 py-2 text-left hover:text-sh-primary"
                >
                  <span className="min-w-0 truncate">#</span>
                  {renderSortIcon('index')}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSortClick('white')}
                className="flex min-w-0 w-full items-center justify-start overflow-hidden px-2.5 py-2 text-left hover:text-sh-primary"
              >
                <span className="min-w-0 truncate">{t(lang, 'colWhite')}</span>
                {renderSortIcon('white')}
              </button>
              <button
                type="button"
                onClick={() => handleSortClick('black')}
                className="flex min-w-0 w-full items-center justify-start overflow-hidden px-2.5 py-2 text-left hover:text-sh-primary"
              >
                <span className="min-w-0 truncate">{t(lang, 'colBlack')}</span>
                {renderSortIcon('black')}
              </button>
              <button
                type="button"
                onClick={() => handleSortClick('elo')}
                className="flex min-w-0 w-full items-center justify-end overflow-hidden px-2 py-2 text-right hover:text-sh-primary"
              >
                <span className="min-w-0 truncate">Elo</span>
                {renderSortIcon('elo')}
              </button>
              <button
                type="button"
                onClick={() => handleSortClick('result')}
                className="flex min-w-0 w-full items-center justify-center overflow-hidden px-1.5 py-2 text-center hover:text-sh-primary"
              >
                <span className="min-w-0 truncate">{t(lang, 'colResultShort')}</span>
                {renderSortIcon('result')}
              </button>
              {showSecondaryCols && (
                <button
                  type="button"
                  onClick={() => handleSortClick('moves')}
                  className="flex min-w-0 w-full items-center justify-end overflow-hidden px-1.5 py-2 text-right hover:text-sh-primary"
                >
                  <span className="min-w-0 truncate">{t(lang, 'colMovesShort')}</span>
                  {renderSortIcon('moves')}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSortClick('eco')}
                className="flex min-w-0 w-full items-center justify-start overflow-hidden px-2 py-2 text-left hover:text-sh-primary"
              >
                <span className="min-w-0 truncate">{t(lang, 'colEco')}</span>
                {renderSortIcon('eco')}
              </button>
              {showSecondaryCols && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSortClick('event')}
                    className="flex min-w-0 w-full items-center justify-start overflow-hidden px-2.5 py-2 text-left hover:text-sh-primary"
                  >
                    <span className="min-w-0 truncate">{t(lang, 'colEvent')}</span>
                    {renderSortIcon('event')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSortClick('date')}
                    className="flex min-w-0 w-full items-center justify-end overflow-hidden px-2 py-2 text-right hover:text-sh-primary"
                  >
                    <span className="min-w-0 truncate">{t(lang, 'colDate')}</span>
                    {renderSortIcon('date')}
                  </button>
                </>
              )}
            </div>

            {/* Virtualized Scroll Viewport */}
            <div
              ref={scrollContainerRef}
              onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
              className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
            >
              {totalMatching === 0 ? (
                <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2.5 px-6 text-center text-xs text-sh-muted">
                  {dbImportProgress || queryLoading || (isPositionIndexing && (scope === 'position' || scope === 'pawns')) ? (
                    <>
                      <Loader2 className="h-6 w-6 animate-spin text-sh-accent-text" />
                      <div className="font-medium text-sh-accent-text">
                        {dbImportProgress
                          ? t(lang, 'dbPleaseWaitLoading')
                          : isPositionIndexing && (scope === 'position' || scope === 'pawns')
                            ? lang === 'nl'
                              ? 'Positie-index wordt op de achtergrond opgebouwd...'
                              : 'Building position index in background...'
                            : t(lang, 'dbLoadingCache')}
                      </div>
                      {dbImportProgress && dbImportProgress.gamesParsed > 0 && (
                        <div className="font-mono text-[11px] text-sh-muted">
                          {dbImportProgress.gamesParsed.toLocaleString()}{' '}
                          {t(lang, 'gamesTotalLabel')} · {dbImportProgress.percent}%
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <span>{t(lang, 'noMatchingGames')}</span>
                      {totalAll > 0 && hasActiveFilters && (
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="mt-1 rounded bg-[#C99A5B] px-3 py-1.5 text-xs font-semibold text-[#161514] transition hover:bg-[#D7AA6B]"
                        >
                          {lang === 'nl'
                            ? `Toon alle ${totalAll.toLocaleString()} partijen`
                            : `Show all ${totalAll.toLocaleString()} games`}
                        </button>
                      )}
                      {onOpenOnlineGames && (
                        <button
                          type="button"
                          onClick={onOpenOnlineGames}
                          className="mt-1 rounded border border-sh-border-subtle bg-sh-panel px-3 py-1.5 text-xs font-medium text-sh-secondary transition hover:border-sh-accent hover:text-sh-primary"
                        >
                          {t(lang, 'onlineImportCta')}
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="relative w-full" style={{ height: `${spacerHeight}px` }}>
                  {Array.from({ length: Math.max(0, visibleEnd - visibleStart) }, (_, i) => {
                    const idx = visibleStart + i;
                    const g = getRowAt(idx);
                    const topPx = Math.round(scrollTop + (idx - effectiveTopRow) * ROW_HEIGHT);

                    if (!g) {
                      return (
                        <div
                          key={`skel_${idx}`}
                          style={{ top: `${topPx}px`, height: `${ROW_HEIGHT}px` }}
                          className={`${gridColsClass} absolute inset-x-0 border-b border-[#24211E] px-2.5 text-[11px] text-[#5F5952]`}
                        >
                          {showSecondaryCols && (
                            <span className="min-w-0 truncate font-mono text-[10.5px]">
                              {(idx + 1).toLocaleString()}
                            </span>
                          )}
                          <span
                            className={`${
                              showSecondaryCols ? 'col-span-8' : 'col-span-full'
                            } min-w-0 animate-pulse truncate opacity-50`}
                          >
                            ···
                          </span>
                        </div>
                      );
                    }

                    const isSel = selectedGame?.id === g.id;
                    const wEloNum = Number(g.whiteElo);
                    const bEloNum = Number(g.blackElo);
                    const avgElo =
                      wEloNum > 0 && bEloNum > 0
                        ? Math.round((wEloNum + bEloNum) / 2)
                        : wEloNum || bEloNum || null;
                    const moveCount = Math.ceil(g.plyCount / 2);

                    return (
                      <div
                        key={g.id}
                        style={{ top: `${topPx}px`, height: `${ROW_HEIGHT}px` }}
                        onClick={() => {
                          setSelectedGame(g);
                          setSelectedRowIdx(idx);
                        }}
                        onDoubleClick={() => {
                          onLoadGameByIdAtPly(g.id, previewPly);
                          onClose();
                        }}
                        className={`${gridColsClass} absolute inset-x-0 cursor-pointer border-b border-[#24211E] text-xs transition-colors ${
                          isSel
                            ? 'bg-sh-elevated text-sh-primary'
                            : 'text-[#D8D1C7] hover:bg-[#23211E]'
                        }`}
                      >
                        {showSecondaryCols && (
                          <div className="flex min-w-0 items-center overflow-hidden px-2 font-mono text-[10.5px] text-[#7E776E]">
                            <span className="min-w-0 truncate">{(idx + 1).toLocaleString()}</span>
                          </div>
                        )}
                        <div className="flex min-w-0 items-center overflow-hidden px-2.5 font-medium">
                          <span className="min-w-0 truncate">{g.white}</span>
                          {g.whiteElo && (
                            <span className="ml-1 shrink-0 font-mono text-[10px] text-sh-muted">
                              {g.whiteElo}
                            </span>
                          )}
                        </div>
                        <div className="flex min-w-0 items-center overflow-hidden px-2.5 font-medium">
                          <span className="min-w-0 truncate">{g.black}</span>
                          {g.blackElo && (
                            <span className="ml-1 shrink-0 font-mono text-[10px] text-sh-muted">
                              {g.blackElo}
                            </span>
                          )}
                        </div>
                        <div className="flex min-w-0 items-center justify-end overflow-hidden px-2 text-right font-mono text-[11px] text-sh-muted">
                          <span className="min-w-0 truncate">{avgElo ?? '—'}</span>
                        </div>
                        <div className="flex min-w-0 items-center justify-center overflow-hidden px-1.5 text-center font-mono text-[11px] font-semibold text-sh-accent-text">
                          <span className="min-w-0 truncate">
                            {g.result === '1/2-1/2' ? '½-½' : g.result}
                          </span>
                        </div>
                        {showSecondaryCols && (
                          <div className="flex min-w-0 items-center justify-end overflow-hidden px-1.5 text-right font-mono text-[11px] text-sh-muted">
                            <span className="min-w-0 truncate">{moveCount}</span>
                          </div>
                        )}
                        <div className="flex min-w-0 items-center overflow-hidden px-2 font-mono text-[11px] text-sh-accent-text">
                          <span className="min-w-0 truncate">{g.eco ?? '—'}</span>
                        </div>
                        {showSecondaryCols && (
                          <>
                            <div className="flex min-w-0 items-center overflow-hidden px-2.5 text-[11px] text-sh-muted">
                              <span className="min-w-0 truncate">
                                {g.event || g.opening || '—'}
                              </span>
                            </div>
                            <div className="flex min-w-0 items-center justify-end overflow-hidden px-2 text-right font-mono text-[10.5px] text-[#7E776E]">
                              <span className="min-w-0 truncate">
                                {g.date ? g.date.slice(0, 4) : '—'}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Continuous Scroll Status Strip (replaces page-by-page buttons) */}
            <div className="flex shrink-0 items-center justify-between border-t border-sh-border-subtle bg-[#171615] px-4 py-1.5 text-[11px] text-sh-muted">
              <span className="min-w-0 truncate font-mono">
                {t(lang, 'showingRowsLabel')} {displayFirstRow.toLocaleString()} –{' '}
                {displayLastRow.toLocaleString()} {t(lang, 'ofLabel')}{' '}
                {totalMatching.toLocaleString()} {t(lang, 'gamesTotalLabel')}
              </span>
              {scrollTop > 120 && (
                <button
                  onClick={() => {
                    if (scrollContainerRef.current) {
                      scrollContainerRef.current.scrollTop = 0;
                    }
                    setScrollTop(0);
                  }}
                  className="flex shrink-0 items-center gap-1 rounded border border-sh-border-strong bg-sh-elevated px-2 py-0.5 text-[10.5px] text-sh-accent-text hover:border-sh-accent"
                >
                  <ArrowUpToLine className="h-3 w-3" />
                  <span>{t(lang, 'toTopLabel')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Right / Bottom Stacked: Live Game Inspector & Direct Jump Buttons */}
          {isSideBySide ? (
            <div className="flex min-h-0 min-w-0 flex-col bg-[#1A1917]">
              {!selectedGame ? (
                <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-sh-muted">
                  {t(lang, 'selectGameToPreview')}
                </div>
              ) : (
                <>
                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
                    <div>
                      <div className="text-xs font-semibold text-sh-primary">
                        {selectedGame.white}{' '}
                        {selectedGame.whiteElo ? `(${selectedGame.whiteElo})` : ''} –{' '}
                        {selectedGame.black}{' '}
                        {selectedGame.blackElo ? `(${selectedGame.blackElo})` : ''}
                      </div>
                      <div className="mt-0.5 text-[11px] text-sh-muted">
                        {selectedGame.eco ? `${selectedGame.eco} · ` : ''}
                        {selectedGame.opening || selectedGame.event || ''}
                        {selectedGame.date ? ` · ${selectedGame.date}` : ''}
                      </div>
                    </div>

                    {/* Interactive Preview Board */}
                    {activePreviewNode && (
                      <div className="flex flex-col items-center gap-2">
                        <MiniPreviewBoard
                          fen={activePreviewNode.fen}
                          pieceSet={pieceSet}
                          boardTheme={boardTheme}
                          size={224}
                          caption={
                            previewPly === 0
                              ? t(lang, 'startingPositionLabel')
                              : `${activePreviewNode.moveNumber}${
                                  activePreviewNode.turnBefore === 'w' ? '.' : '...'
                                }${activePreviewNode.san}`
                          }
                        />

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setPreviewPly(0)}
                            className="rounded border border-sh-border-strong bg-sh-elevated p-1.5 text-sh-secondary hover:border-sh-accent"
                          >
                            <ChevronFirst className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setPreviewPly((p) => Math.max(0, p - 1))}
                            className="rounded border border-sh-border-strong bg-sh-elevated p-1.5 text-sh-secondary hover:border-sh-accent"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-2 font-mono text-[11px] text-sh-muted">
                            {previewPly} / {Math.max(0, previewNodes.length - 1)}
                          </span>
                          <button
                            onClick={() =>
                              setPreviewPly((p) => Math.min(previewNodes.length - 1, p + 1))
                            }
                            className="rounded border border-sh-border-strong bg-sh-elevated p-1.5 text-sh-secondary hover:border-sh-accent"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setPreviewPly(Math.max(0, previewNodes.length - 1))}
                            className="rounded border border-sh-border-strong bg-sh-elevated p-1.5 text-sh-secondary hover:border-sh-accent"
                          >
                            <ChevronLast className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Clickable Game Moves Notation */}
                    {previewNodes.length > 1 && (
                      <div className="flex flex-wrap gap-x-1 gap-y-1 rounded-lg border border-sh-border-subtle bg-sh-subtle p-2.5 font-mono text-[11px] leading-relaxed">
                        {previewNodes.slice(1).map((node, i) => {
                          const plyIdx = i + 1;
                          const isCur = plyIdx === previewPly;
                          return (
                            <button
                              key={node.id}
                              onClick={() => setPreviewPly(plyIdx)}
                              className={`rounded px-1 py-0.5 transition ${
                                isCur
                                  ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                                  : 'text-[#D8D1C7] hover:bg-sh-elevated'
                              }`}
                            >
                              {node.turnBefore === 'w' ? `${node.moveNumber}.` : ''}
                              {node.san}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Direct Action Buttons */}
                  <div className="shrink-0 space-y-2 border-t border-sh-border-subtle bg-sh-subtle p-3">
                    <button
                      onClick={() => {
                        onLoadGameByIdAtPly(selectedGame.id, previewPly);
                        onClose();
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-md bg-[#C99A5B] py-2 text-xs font-semibold text-[#161514] transition hover:bg-[#D7AA6B]"
                    >
                      <Microscope className="h-3.5 w-3.5" />
                      <span>{t(lang, 'loadGameToAnalysis')}</span>
                    </button>
                    <button
                      onClick={() => {
                        onSparFromGameByIdAtPly(selectedGame.id, previewPly);
                        onClose();
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-md border border-[#C99A5B]/55 bg-sh-elevated py-2 text-xs font-semibold text-sh-accent-text transition hover:bg-[#352C20]"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      <span>{t(lang, 'sparFromPositionBtn')}</span>
                    </button>
                    {onScoutPlayer && (
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onScoutPlayer(selectedGame.white);
                          }}
                          className="flex items-center justify-center gap-1 rounded border border-[#38322B] bg-sh-elevated px-2 py-1.5 text-[11px] text-sh-secondary transition hover:border-sh-accent"
                          title={`Scout ${selectedGame.white} in Opponent Prep`}
                        >
                          <Target className="h-3 w-3 shrink-0 text-sh-accent-text" />
                          <span className="truncate">
                            {lang === 'nl' ? 'Scout Wit' : 'Scout White'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onScoutPlayer(selectedGame.black);
                          }}
                          className="flex items-center justify-center gap-1 rounded border border-[#38322B] bg-sh-elevated px-2 py-1.5 text-[11px] text-sh-secondary transition hover:border-sh-accent"
                          title={`Scout ${selectedGame.black} in Opponent Prep`}
                        >
                          <Target className="h-3 w-3 shrink-0 text-sh-accent-text" />
                          <span className="truncate">
                            {lang === 'nl' ? 'Scout Zwart' : 'Scout Black'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div
              className={`flex min-h-0 min-w-0 flex-col bg-[#1A1917] ${
                stackedPreviewCollapsed ? 'shrink-0' : 'max-h-[165px] overflow-hidden'
              }`}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#262320] bg-sh-subtle px-3 py-1">
                <span className="min-w-0 truncate text-[11px] font-semibold text-sh-primary">
                  {selectedGame
                    ? `${selectedGame.white}${
                        selectedGame.whiteElo ? ` (${selectedGame.whiteElo})` : ''
                      } – ${selectedGame.black}${
                        selectedGame.blackElo ? ` (${selectedGame.blackElo})` : ''
                      }`
                    : t(lang, 'selectGameToPreview')}
                </span>
                {selectedGame && (
                  <button
                    type="button"
                    onClick={() => setStackedPreviewCollapsed((v) => !v)}
                    aria-expanded={!stackedPreviewCollapsed}
                    title={
                      stackedPreviewCollapsed
                        ? lang === 'nl'
                          ? 'Toon partijvoorvertoning'
                          : 'Show game preview'
                        : lang === 'nl'
                          ? 'Verberg partijvoorvertoning'
                          : 'Hide game preview'
                    }
                    className="flex shrink-0 items-center gap-1 rounded border border-sh-border-strong bg-sh-elevated px-1.5 py-0.5 text-[10.5px] text-sh-secondary hover:border-sh-accent"
                  >
                    {stackedPreviewCollapsed ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                )}
              </div>

              {selectedGame && !stackedPreviewCollapsed && (
                <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
                  <div
                    className={`flex gap-3 ${
                      panelWidth >= 460 ? 'flex-row items-start' : 'flex-col'
                    }`}
                  >
                    {activePreviewNode && (
                      <div className="shrink-0">
                        <MiniPreviewBoard
                          fen={activePreviewNode.fen}
                          pieceSet={pieceSet}
                          boardTheme={boardTheme}
                          size={96}
                          caption={
                            previewPly === 0
                              ? t(lang, 'startingPositionLabel')
                              : `${activePreviewNode.moveNumber}${
                                  activePreviewNode.turnBefore === 'w' ? '.' : '...'
                                }${activePreviewNode.san}`
                          }
                        />
                      </div>
                    )}

                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="truncate text-[11px] text-sh-muted">
                        {selectedGame.eco ? `${selectedGame.eco} · ` : ''}
                        {selectedGame.opening || selectedGame.event || '—'}
                        {selectedGame.date ? ` · ${selectedGame.date}` : ''}
                      </div>

                      {activePreviewNode && (
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            onClick={() => setPreviewPly(0)}
                            className="rounded border border-sh-border-strong bg-sh-elevated p-1 text-sh-secondary hover:border-sh-accent"
                          >
                            <ChevronFirst className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setPreviewPly((p) => Math.max(0, p - 1))}
                            className="rounded border border-sh-border-strong bg-sh-elevated p-1 text-sh-secondary hover:border-sh-accent"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-1.5 font-mono text-[10.5px] text-sh-muted">
                            {previewPly} / {Math.max(0, previewNodes.length - 1)}
                          </span>
                          <button
                            onClick={() =>
                              setPreviewPly((p) => Math.min(previewNodes.length - 1, p + 1))
                            }
                            className="rounded border border-sh-border-strong bg-sh-elevated p-1 text-sh-secondary hover:border-sh-accent"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setPreviewPly(Math.max(0, previewNodes.length - 1))}
                            className="rounded border border-sh-border-strong bg-sh-elevated p-1 text-sh-secondary hover:border-sh-accent"
                          >
                            <ChevronLast className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => {
                            onLoadGameByIdAtPly(selectedGame.id, previewPly);
                            onClose();
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-md bg-[#C99A5B] px-2.5 py-1.5 text-[11px] font-semibold text-[#161514] transition hover:bg-[#D7AA6B]"
                        >
                          <Microscope className="h-3.5 w-3.5 shrink-0" />
                          <span>{t(lang, 'loadGameToAnalysis')}</span>
                        </button>
                        <button
                          onClick={() => {
                            onSparFromGameByIdAtPly(selectedGame.id, previewPly);
                            onClose();
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-md border border-[#C99A5B]/55 bg-sh-elevated px-2.5 py-1.5 text-[11px] font-semibold text-sh-accent-text transition hover:bg-[#352C20]"
                        >
                          <Swords className="h-3.5 w-3.5 shrink-0" />
                          <span>{t(lang, 'sparFromPositionBtn')}</span>
                        </button>
                        {onScoutPlayer && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onScoutPlayer(selectedGame.white);
                              }}
                              className="flex items-center justify-center gap-1 rounded border border-[#38322B] bg-sh-elevated px-2 py-1.5 text-[11px] text-sh-secondary transition hover:border-sh-accent"
                              title={`Scout ${selectedGame.white} in Opponent Prep`}
                            >
                              <Target className="h-3 w-3 shrink-0 text-sh-accent-text" />
                              <span>{lang === 'nl' ? 'Scout Wit' : 'Scout White'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onScoutPlayer(selectedGame.black);
                              }}
                              className="flex items-center justify-center gap-1 rounded border border-[#38322B] bg-sh-elevated px-2 py-1.5 text-[11px] text-sh-secondary transition hover:border-sh-accent"
                              title={`Scout ${selectedGame.black} in Opponent Prep`}
                            >
                              <Target className="h-3 w-3 shrink-0 text-sh-accent-text" />
                              <span>{lang === 'nl' ? 'Scout Zwart' : 'Scout Black'}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
  );

  if (embedded) return innerPanel;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/74 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      {innerPanel}
    </div>
  );
};
