import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Database,
  FolderOpen,
  Globe,
  HardDrive,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Square,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  extractBroadcastGameSnapshot,
  filterAndSortBroadcastGames,
  filterBroadcastTournaments,
  getTournamentStatus,
  type BroadcastAlert,
  type BroadcastGameResultFilter,
  type BroadcastGameSortBy,
  type BroadcastTournamentStatus,
  type BroadcastTournamentSummary,
} from '../core/liveBroadcasts';
import type { UseLiveBroadcastResult } from '../hooks/useLiveBroadcast';
import type { BroadcastSourceKind, LanguageId } from '../types/chess';

export interface LiveBroadcastsModalProps {
  lang: LanguageId;
  liveBroadcast: UseLiveBroadcastResult;
  onClose: () => void;
}

export const LiveBroadcastsModal: React.FC<LiveBroadcastsModalProps> = ({
  lang,
  liveBroadcast,
  onClose,
}) => {
  const isNl = lang === 'nl';

  const {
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
    customUrlMeta,
    connectCustomUrl,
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
    games,
    activeGameId,
    followLive,
    setFollowLive,
    streamMode,
    lastUpdatedAt,
    loadingGames,
    error,
    alerts,
    refreshActiveRound,
    selectBroadcastGame,
    sendGameToRepertoire,
    sendGameToHorizon,
    saveGameToDatabase,
  } = liveBroadcast;

  // Modal-local filter/input UI state (non-destructive on close)
  const [gameQuery, setGameQuery] = useState('');
  const [gameResultFilter, setGameResultFilter] = useState<BroadcastGameResultFilter>('all');
  const [gameSortBy, setGameSortBy] = useState<BroadcastGameSortBy>('default');
  const [alertsOnly, setAlertsOnly] = useState(false);

  const [urlInput, setUrlInput] = useState(customPgnUrl);
  const [dgtPathInput, setDgtPathInput] = useState(watchedFilePath ?? '');
  const [dgtWsInput, setDgtWsInput] = useState(dgtWsEndpoint ?? 'ws://127.0.0.1:1982');

  useEffect(() => {
    if (dgtWsEndpoint) setDgtWsInput(dgtWsEndpoint);
  }, [dgtWsEndpoint]);

  useEffect(() => {
    if (customPgnUrl) setUrlInput(customPgnUrl);
  }, [customPgnUrl]);

  useEffect(() => {
    if (watchedFilePath) setDgtPathInput(watchedFilePath);
  }, [watchedFilePath]);

  // Trigger initial Lichess catalog load if empty on first open
  useEffect(() => {
    if (sourceKind === 'lichess' && tournaments.length === 0 && !loadingList) {
      void handleLoadTournaments();
    }
  }, [sourceKind, tournaments.length, loadingList, handleLoadTournaments]);

  const catalogPool = useMemo(() => {
    if (remoteTours === null) return tournaments;
    const seen = new Set<string>();
    const combined: BroadcastTournamentSummary[] = [];
    for (const t of remoteTours) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        combined.push(t);
      }
    }
    return combined;
  }, [remoteTours, tournaments]);

  const filteredTournaments = useMemo(
    () =>
      filterBroadcastTournaments(catalogPool, {
        query: remoteTours === null ? tourQuery : '',
        status: tourStatus,
      }),
    [catalogPool, remoteTours, tourQuery, tourStatus]
  );

  const activeTour = useMemo(() => {
    return (
      catalogPool.find((t) => t.id === selectedTourId) ??
      tournaments.find((t) => t.id === selectedTourId) ??
      null
    );
  }, [catalogPool, tournaments, selectedTourId]);

  const currentRoundIndex = useMemo(() => {
    if (!activeTour || !selectedRoundId) return -1;
    return activeTour.rounds.findIndex((r) => r.id === selectedRoundId);
  }, [activeTour, selectedRoundId]);

  const alertsByGameId = useMemo(() => {
    const map = new Map<string, BroadcastAlert[]>();
    for (const alert of alerts) {
      const existing = map.get(alert.gameId);
      if (existing) existing.push(alert);
      else map.set(alert.gameId, [alert]);
    }
    return map;
  }, [alerts]);

  const filteredGames = useMemo(() => {
    const base = filterAndSortBroadcastGames(games, {
      query: gameQuery,
      resultFilter: gameResultFilter,
      sortBy: gameSortBy,
    });
    if (!alertsOnly) return base;
    return base.filter((g) => alertsByGameId.has(g.id));
  }, [alertsByGameId, alertsOnly, gameQuery, gameResultFilter, gameSortBy, games]);

  const hasCriticalAlert = alerts.some((a) => a.severity === 'critical');

  const sourceTabs: Array<{ id: BroadcastSourceKind; label: string; icon: React.ReactNode }> = [
    {
      id: 'lichess',
      label: 'Lichess Broadcasts',
      icon: <Radio className="h-3 w-3" />,
    },
    {
      id: 'custom-url',
      label: isNl ? 'Aangepaste PGN-URL' : 'Custom PGN URL',
      icon: <Globe className="h-3 w-3" />,
    },
    {
      id: 'dgt-file',
      label: 'DGT LiveChess (games.pgn)',
      icon: <HardDrive className="h-3 w-3" />,
    },
    {
      id: 'dgt-ws',
      label: 'DGT LiveChess (Live WS)',
      icon: <Radio className="h-3 w-3" />,
    },
  ];

  const handleConnectUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await connectCustomUrl(urlInput);
  };

  const handleStartDgtPathSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (dgtPathInput.trim()) {
      await startWatchingDgtFile(dgtPathInput.trim());
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={isNl ? 'Live Toernooien (Broadcasts)' : 'Live Tournaments (Broadcasts)'}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[84vh] w-full max-w-[1020px] flex-col overflow-hidden rounded-[6px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-[#8A6A3E] bg-sh-elevated">
              <Radio className="h-4 w-4 text-sh-accent-text" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--sh-text-primary)]">
                {isNl ? 'Live Toernooien (Broadcasts)' : 'Live Tournaments (Broadcasts)'}
              </h2>
              <p className="truncate text-[11px] text-[var(--sh-text-muted)]">
                {isNl
                  ? 'Volg Lichess, Live PGN-URLs of DGT LiveChess en analyseer direct met Shamata-NNUE'
                  : 'Follow Lichess, Custom PGN URLs, or DGT LiveChess and analyze with Shamata-NNUE'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {lastUpdatedAt && (
              <span className="hidden font-mono text-[10px] text-[var(--sh-text-muted)] sm:inline">
                {streamMode !== 'idle' ? `${streamMode.toUpperCase()} · ` : ''}
                {new Date(lastUpdatedAt).toLocaleTimeString()}
              </span>
            )}
            <button
              type="button"
              onClick={() => setFollowLive((v) => !v)}
              aria-pressed={followLive}
              className={`flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition ${
                followLive
                  ? 'border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_45%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_14%,transparent)] text-[var(--shamata-accent,#C99A5B)]'
                  : 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
              }`}
            >
              {followLive ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              <span>
                {followLive
                  ? isNl
                    ? 'Volg live (10s)'
                    : 'Following live (10s)'
                  : isNl
                    ? 'Gepauzeerd'
                    : 'Paused'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void refreshActiveRound()}
              aria-label={isNl ? 'Vernieuwen' : 'Refresh'}
              className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              <RefreshCw
                className={`h-4 w-4 ${loadingList || loadingGames ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isNl ? 'Sluiten' : 'Close'}
              className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Source Mode Switcher Tabs */}
        <div
          role="tablist"
          aria-label={isNl ? 'Broadcast-bron' : 'Broadcast Source'}
          className="flex shrink-0 items-center gap-1.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-4 py-1.5"
        >
          {sourceTabs.map((tab) => {
            const active = sourceKind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSourceKind(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-sh-accent bg-[#29231B] text-sh-primary'
                    : 'border-transparent bg-transparent text-sh-muted hover:bg-[#24211E] hover:text-sh-primary'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[290px_1fr]">
          {/* Left Column: Depends on sourceKind */}
          {sourceKind === 'lichess' && (
            <div className="flex min-h-0 min-w-0 flex-col border-r border-sh-border-subtle bg-sh-subtle">
              <div className="shrink-0 space-y-1.5 border-b border-sh-border-subtle p-2">
                <form onSubmit={handleRemoteSearch} className="flex items-center gap-1">
                  <div className="relative min-w-0 flex-1">
                    <input
                      type="text"
                      data-testid="broadcast-tour-search"
                      value={tourQuery}
                      onChange={(e) => {
                        const next = e.target.value;
                        setTourQuery(next);
                        if (!next.trim() && remoteTours !== null) {
                          clearRemoteSearch();
                        }
                      }}
                      placeholder={
                        isNl
                          ? 'Zoek toernooi (Enter = Lichess)...'
                          : 'Search tournament (Enter = Lichess)...'
                      }
                      className="w-full rounded-[4px] border border-sh-border-subtle bg-sh-app px-2.5 py-1.5 text-[11px] text-sh-primary placeholder-[#756E65] focus:border-sh-accent focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    data-testid="broadcast-tour-remote-search"
                    disabled={searchingRemote || !tourQuery.trim()}
                    title={isNl ? 'Zoek online op Lichess' : 'Search online on Lichess'}
                    aria-label={isNl ? 'Zoek online op Lichess' : 'Search online on Lichess'}
                    className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[4px] border border-sh-border-subtle bg-sh-panel text-sh-secondary transition hover:border-sh-accent hover:text-sh-primary disabled:opacity-45"
                  >
                    {searchingRemote ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-sh-accent-text" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                  </button>
                </form>

                <div className="flex items-center justify-between gap-1.5">
                  <select
                    data-testid="broadcast-tour-status"
                    value={tourStatus}
                    onChange={(e) =>
                      setTourStatus(e.target.value as 'all' | BroadcastTournamentStatus)
                    }
                    aria-label={isNl ? 'Toernooistatus filter' : 'Tournament status filter'}
                    className="min-w-0 flex-1 rounded-[4px] border border-sh-border-subtle bg-sh-app px-2 py-1 text-[11px] text-sh-primary focus:border-sh-accent focus:outline-none"
                  >
                    <option value="all">{isNl ? 'Alle statussen' : 'All statuses'}</option>
                    <option value="live">{isNl ? 'Nu live' : 'Live now'}</option>
                    <option value="upcoming">{isNl ? 'Aankomend' : 'Upcoming'}</option>
                    <option value="finished">{isNl ? 'Afgelopen' : 'Finished'}</option>
                  </select>
                  <span className="shrink-0 font-mono text-[10px] text-sh-muted">
                    {filteredTournaments.length}
                  </span>
                </div>

                {remoteTours !== null && (
                  <div className="flex items-center justify-between rounded-[4px] border border-sh-border-subtle bg-[#1B1A18] px-2 py-1 text-[10px] text-sh-secondary">
                    <span className="truncate">
                      {isNl
                        ? `Lichess zoekresultaten (${remoteTours.length})`
                        : `Lichess search results (${remoteTours.length})`}
                    </span>
                    <button
                      type="button"
                      onClick={clearRemoteSearch}
                      className="shrink-0 font-medium text-sh-accent-text hover:text-sh-primary"
                    >
                      {isNl ? 'Wis' : 'Clear'}
                    </button>
                  </div>
                )}
              </div>

              {/* IMPORTANT: Keep this div.overflow-y-auto as the FIRST .overflow-y-auto inside [role="dialog"] for E2E parity */}
              <div className="min-h-0 min-w-0 flex-1 space-y-1 overflow-y-auto p-2">
                {loadingList && tournaments.length === 0 ? (
                  <div className="flex items-center gap-2 p-3 text-xs text-sh-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sh-accent-text" />
                    <span>{isNl ? 'Toernooien laden...' : 'Loading tournaments...'}</span>
                  </div>
                ) : filteredTournaments.length === 0 ? (
                  <div className="p-3 text-xs text-sh-muted">
                    {isNl
                      ? 'Geen toernooien gevonden voor deze filter.'
                      : 'No tournaments match this filter.'}
                  </div>
                ) : (
                  filteredTournaments.map((tour) => {
                    const active = tour.id === selectedTourId;
                    const status = getTournamentStatus(tour);
                    return (
                      <button
                        type="button"
                        key={tour.id}
                        onClick={() => handleSelectTournament(tour)}
                        className={`w-full rounded-[4px] border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-sh-accent bg-[#29231B] text-sh-primary'
                            : 'border-transparent bg-transparent text-[var(--sh-text-secondary)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold">{tour.name}</span>
                          {status === 'live' && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[var(--sh-accent-text)]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[var(--sh-accent-text)]" />
                              <span>LIVE</span>
                            </span>
                          )}
                          {status === 'upcoming' && (
                            <span className="shrink-0 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--sh-text-secondary)]">
                              {isNl ? 'BINNENKORT' : 'UPCOMING'}
                            </span>
                          )}
                          {status === 'finished' && (
                            <span className="shrink-0 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 text-[9px] font-medium text-[var(--sh-text-muted)]">
                              {isNl ? 'KLAAR' : 'DONE'}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#7D766D]">
                          {tour.rounds.length} {isNl ? 'rondes' : 'rounds'}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {sourceKind === 'custom-url' && (
            <div className="flex min-h-0 min-w-0 flex-col gap-3 border-r border-sh-border-subtle bg-sh-subtle p-3">
              <div>
                <h3 className="text-xs font-semibold text-sh-primary">
                  {isNl ? 'Live PGN-URL Verbinden' : 'Connect Live PGN URL'}
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-sh-muted">
                  {isNl
                    ? 'Voer een directe http(s) URL naar een live round.pgn of games.pgn in. Shamata pollt elke 10s met ETag/hash-deduplicatie.'
                    : 'Enter a direct http(s) URL to a live round.pgn or games.pgn feed. Shamata polls every 10s with ETag & hash deduplication.'}
                </p>
              </div>

              <form onSubmit={handleConnectUrlSubmit} className="space-y-2">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.org/broadcast/round-1.pgn"
                  aria-label={isNl ? 'Live PGN-URL' : 'Live PGN URL'}
                  className="w-full rounded-[4px] border border-sh-border-subtle bg-sh-app px-2.5 py-1.5 text-[11px] text-sh-primary placeholder-[#756E65] focus:border-sh-accent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!urlInput.trim() || loadingGames}
                  className="flex w-full items-center justify-center gap-1.5 rounded-[4px] border border-[#8A6A3E] bg-sh-elevated px-3 py-1.5 text-[11px] font-semibold text-sh-primary transition hover:bg-[#29231B] disabled:opacity-45"
                >
                  {loadingGames ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sh-accent-text" />
                  ) : (
                    <Globe className="h-3.5 w-3.5 text-sh-accent-text" />
                  )}
                  <span>{isNl ? 'Verbinden & Volgen' : 'Connect & Poll'}</span>
                </button>
              </form>

              {customPgnUrl && (
                <div className="space-y-1 rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] p-2.5 text-[10.5px]">
                  <div className="font-semibold text-[var(--sh-accent-text)]">
                    {isNl ? 'Actieve feed' : 'Active feed'}
                  </div>
                  <div className="break-all font-mono text-[10px] text-[var(--sh-text-secondary)]">
                    {customPgnUrl}
                  </div>
                  {customUrlMeta.etag && (
                    <div className="font-mono text-[9.5px] text-[var(--sh-text-muted)]">
                      ETag: {customUrlMeta.etag}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {sourceKind === 'dgt-file' && (
            <div className="flex min-h-0 min-w-0 flex-col gap-3 border-r border-sh-border-subtle bg-sh-subtle p-3">
              <div>
                <h3 className="text-xs font-semibold text-sh-primary">
                  {isNl ? 'DGT LiveChess (games.pgn)' : 'DGT LiveChess (games.pgn)'}
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-sh-muted">
                  {isNl
                    ? 'Selecteer een lokaal games.pgn-bestand van DGT LiveChess of een toernooi-exportmap voor directe live synchronisatie.'
                    : 'Select a local games.pgn file exported by DGT LiveChess or tournament software for instant real-time board sync.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void selectAndWatchDgtFile()}
                className="flex w-full items-center justify-center gap-1.5 rounded-[4px] border border-[#8A6A3E] bg-sh-elevated px-3 py-1.5 text-[11px] font-semibold text-sh-primary transition hover:bg-[#29231B]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-sh-accent-text" />
                <span>{isNl ? 'Kies games.pgn...' : 'Select games.pgn...'}</span>
              </button>

              <form onSubmit={handleStartDgtPathSubmit} className="space-y-1.5">
                <input
                  type="text"
                  value={dgtPathInput}
                  onChange={(e) => setDgtPathInput(e.target.value)}
                  placeholder="C:\LiveChess\games.pgn"
                  aria-label={isNl ? 'Pad naar games.pgn' : 'Path to games.pgn'}
                  className="w-full rounded-[4px] border border-sh-border-subtle bg-sh-app px-2.5 py-1.5 font-mono text-[10.5px] text-sh-primary placeholder-[#756E65] focus:border-sh-accent focus:outline-none"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    disabled={!dgtPathInput.trim()}
                    className="flex flex-1 items-center justify-center gap-1 rounded-[4px] border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sh-text-primary)] transition hover:bg-[var(--sh-primary-bg-hover)] disabled:opacity-45"
                  >
                    <Play className="h-3 w-3" />
                    <span>{isNl ? 'Bewaak bestand' : 'Watch File'}</span>
                  </button>
                  {watchedFilePath && (
                    <button
                      type="button"
                      onClick={() => void stopWatchingDgtFile()}
                      className="flex items-center justify-center gap-1 rounded-[4px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-status-danger-border)] hover:text-[var(--sh-status-danger)]"
                    >
                      <Square className="h-3 w-3" />
                      <span>{isNl ? 'Stop' : 'Stop'}</span>
                    </button>
                  )}
                </div>
              </form>

              {watchedFilePath && (
                <div className="space-y-1 rounded-[4px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] p-2.5 text-[10.5px]">
                  <div className="font-semibold text-[var(--sh-accent-text)]">
                    {isNl ? 'Actieve bestandsbewaking' : 'Watching local file'}
                  </div>
                  <div className="break-all font-mono text-[10px] text-[var(--sh-text-secondary)]">
                    {watchedFilePath}
                  </div>
                </div>
              )}
            </div>
          )}

          {sourceKind === 'dgt-ws' && (
            <div className="flex min-h-0 min-w-0 flex-col gap-3 border-r border-sh-border-subtle bg-sh-subtle p-3">
              <div>
                <h3 className="text-xs font-semibold text-sh-primary">
                  DGT LiveChess (Live WebSocket)
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-sh-muted">
                  {isNl
                    ? 'Verbind rechtstreeks met de lokale DGT LiveChess loopback WebSocket-bridge (127.0.0.1 / localhost) voor live borden en H:MM:SS klokken.'
                    : 'Connect directly to the local DGT LiveChess loopback WebSocket bridge (127.0.0.1 / localhost) for live tables and H:MM:SS clocks.'}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setDgtWsEndpoint?.(dgtWsInput);
                  void connectDgtWs?.(dgtWsInput);
                }}
                className="space-y-1.5"
              >
                <input
                  type="text"
                  data-testid="broadcast-dgt-ws-endpoint"
                  value={dgtWsInput}
                  onChange={(e) => {
                    setDgtWsInput(e.target.value);
                    setDgtWsEndpoint?.(e.target.value);
                  }}
                  placeholder="ws://127.0.0.1:1982"
                  aria-label="DGT LiveChess WebSocket Endpoint"
                  className="w-full rounded-[4px] border border-sh-border-subtle bg-sh-app px-2.5 py-1.5 font-mono text-[10.5px] text-sh-primary placeholder-[#756E65] focus:border-sh-accent focus:outline-none"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    data-testid="broadcast-dgt-ws-connect"
                    disabled={!dgtWsInput.trim() || loadingGames}
                    className="flex flex-1 items-center justify-center gap-1 rounded-[4px] border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sh-text-primary)] transition hover:bg-[var(--sh-primary-bg-hover)] disabled:opacity-45"
                  >
                    <Play className="h-3 w-3" />
                    <span>{isNl ? 'Verbind Live WS' : 'Connect Live WS'}</span>
                  </button>
                  {dgtWsStatus && dgtWsStatus !== 'DISCONNECTED' && (
                    <button
                      type="button"
                      data-testid="broadcast-dgt-ws-disconnect"
                      onClick={() => void disconnectDgtWs?.()}
                      className="flex items-center justify-center gap-1 rounded-[4px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-status-danger-border)] hover:text-[var(--sh-status-danger)]"
                    >
                      <Square className="h-3 w-3" />
                      <span>{isNl ? 'Stop' : 'Stop'}</span>
                    </button>
                  )}
                </div>
              </form>

              {dgtWsTables && dgtWsTables.length > 0 && (
                <div className="space-y-1 overflow-y-auto rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] p-2 text-[10.5px]">
                  <div className="font-semibold text-[var(--sh-accent-text)]">
                    {isNl ? 'LiveChess Tafels' : 'LiveChess Tables'} ({dgtWsTables.length})
                  </div>
                  {dgtWsTables.map((tbl) => (
                    <div
                      key={tbl.serialnr}
                      className="flex items-center justify-between gap-2 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-2 py-1"
                    >
                      <span className="truncate font-medium">
                        {tbl.name || tbl.serialnr}
                      </span>
                      <span className="shrink-0 font-mono text-[9.5px] text-[var(--sh-text-muted)]">
                        {tbl.serialnr}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Right: Rounds & Boards */}
          <div className="flex min-h-0 min-w-0 flex-col">
            {sourceKind === 'lichess' && activeTour && activeTour.rounds.length > 0 && (
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sh-border-subtle bg-sh-subtle px-3 py-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentRoundIndex <= 0}
                    onClick={() => {
                      if (currentRoundIndex > 0) {
                        setSelectedRoundId(activeTour.rounds[currentRoundIndex - 1].id);
                      }
                    }}
                    aria-label={isNl ? 'Vorige ronde' : 'Previous round'}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border border-sh-border-subtle bg-[#1C1B19] text-sh-secondary transition hover:border-sh-accent hover:text-sh-primary disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>

                  <select
                    data-testid="broadcast-round-select"
                    value={selectedRoundId ?? ''}
                    onChange={(e) => setSelectedRoundId(e.target.value || null)}
                    aria-label={isNl ? 'Selecteer ronde' : 'Select round'}
                    className="min-w-[160px] max-w-[280px] rounded-[4px] border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-[11.5px] font-medium text-sh-primary focus:border-sh-accent focus:outline-none"
                  >
                    {activeTour.rounds.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.ongoing ? ' ● LIVE' : r.finished ? ' ✓' : ''}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={
                      currentRoundIndex < 0 || currentRoundIndex >= activeTour.rounds.length - 1
                    }
                    onClick={() => {
                      if (
                        currentRoundIndex >= 0 &&
                        currentRoundIndex < activeTour.rounds.length - 1
                      ) {
                        setSelectedRoundId(activeTour.rounds[currentRoundIndex + 1].id);
                      }
                    }}
                    aria-label={isNl ? 'Volgende ronde' : 'Next round'}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border border-sh-border-subtle bg-[#1C1B19] text-sh-secondary transition hover:border-sh-accent hover:text-sh-primary disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex min-w-0 items-center gap-2 text-[11px] text-sh-muted">
                  <span className="hidden truncate sm:inline">{activeTour.name}</span>
                  <span className="shrink-0 font-mono text-[10px]">
                    {Math.max(1, currentRoundIndex + 1)}/{activeTour.rounds.length}
                  </span>
                </div>
              </div>
            )}

            {/* Games Filter, Alert Chip & Sort Bar */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-sh-border-subtle bg-sh-surface px-3 py-2">
              <input
                type="text"
                data-testid="broadcast-game-search"
                value={gameQuery}
                onChange={(e) => setGameQuery(e.target.value)}
                placeholder={
                  isNl ? 'Filter speler, opening, ECO...' : 'Filter player, opening, ECO...'
                }
                className="min-w-[140px] flex-1 rounded-[4px] border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-[11px] text-sh-primary placeholder-[#756E65] focus:border-sh-accent focus:outline-none"
              />
              <select
                data-testid="broadcast-game-result"
                value={gameResultFilter}
                onChange={(e) =>
                  setGameResultFilter(e.target.value as BroadcastGameResultFilter)
                }
                aria-label={isNl ? 'Filter uitslag' : 'Filter result'}
                className="rounded-[4px] border border-sh-border-subtle bg-sh-app px-2 py-1 text-[11px] text-sh-primary focus:border-sh-accent focus:outline-none"
              >
                <option value="all">{isNl ? 'Alle uitslagen' : 'All results'}</option>
                <option value="ongoing">{isNl ? 'Bezig (*)' : 'Ongoing (*)'}</option>
                <option value="decided">{isNl ? 'Beslist' : 'Decided'}</option>
              </select>
              <select
                data-testid="broadcast-game-sort"
                value={gameSortBy}
                onChange={(e) => setGameSortBy(e.target.value as BroadcastGameSortBy)}
                aria-label={isNl ? 'Sorteer partijen' : 'Sort games'}
                className="rounded-[4px] border border-sh-border-subtle bg-sh-app px-2 py-1 text-[11px] text-sh-primary focus:border-sh-accent focus:outline-none"
              >
                <option value="default">{isNl ? 'Bordvolgorde' : 'Board order'}</option>
                <option value="elo-desc">{isNl ? 'Hoogste gem. Elo' : 'Highest Avg Elo'}</option>
                <option value="ongoing-first">{isNl ? 'Bezig eerst' : 'Ongoing first'}</option>
              </select>
              <button
                type="button"
                onClick={() => setAlertsOnly((v) => !v)}
                aria-pressed={alertsOnly}
                aria-label={
                  isNl
                    ? `Filter partijen met meldingen (${alerts.length})`
                    : `Filter games with alerts (${alerts.length})`
                }
                className={`inline-flex shrink-0 items-center gap-1 rounded-[4px] border px-2 py-1 text-[10.5px] font-semibold transition ${
                  alertsOnly
                    ? 'border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] text-[var(--sh-text-primary)]'
                    : alerts.length > 0
                      ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] hover:border-[var(--sh-accent-text)]'
                      : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)]'
                }`}
              >
                {alerts.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor: hasCriticalAlert
                        ? 'var(--sh-status-danger)'
                        : 'var(--sh-accent-text)',
                    }}
                  />
                )}
                <AlertTriangle className="h-3 w-3 text-[var(--sh-text-secondary)]" />
                <span>{isNl ? `Meldingen (${alerts.length})` : `Alerts (${alerts.length})`}</span>
              </button>
              <span className="shrink-0 font-mono text-[10px] text-[var(--sh-text-muted)]">
                {filteredGames.length}/{games.length}
              </span>
            </div>

            {/* Alert Summary Jump Bar */}
            {alerts.length > 0 && (
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-1.5">
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[var(--sh-text-muted)]">
                  {isNl ? 'Direct springen:' : 'Jump to alert:'}
                </span>
                {alerts.slice(0, 6).map((alert) => {
                  const targetGame = games.find((g) => g.id === alert.gameId);
                  const isCritical = alert.severity === 'critical';
                  return (
                    <button
                      type="button"
                      key={alert.id}
                      onClick={() => {
                        if (targetGame) {
                          selectBroadcastGame(targetGame);
                          onClose();
                        }
                      }}
                      title={alert.detail}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--sh-text-primary)] transition hover:border-[var(--sh-accent-text)]"
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: isCritical
                            ? 'var(--sh-status-danger)'
                            : 'var(--sh-accent-text)',
                        }}
                      />
                      <span>
                        {alert.white.split(',')[0]}: {alert.headline}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-3">
              {error && (
                <div className="mb-3 rounded-[4px] border border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] px-3 py-2 text-xs text-[var(--sh-status-danger)]">
                  {error}
                </div>
              )}

              {loadingGames && games.length === 0 ? (
                <div className="flex items-center gap-2 p-4 text-xs text-sh-muted">
                  <Loader2 className="h-4 w-4 animate-spin text-sh-accent-text" />
                  <span>{isNl ? 'Partijen ophalen...' : 'Fetching games...'}</span>
                </div>
              ) : games.length === 0 ? (
                <div className="p-4 text-xs text-sh-muted">
                  {sourceKind === 'custom-url'
                    ? isNl
                      ? 'Voer links een geldige live PGN-URL in en klik op Verbinden.'
                      : 'Enter a valid live PGN URL on the left and click Connect & Poll.'
                    : sourceKind === 'dgt-file'
                      ? isNl
                        ? 'Selecteer links een DGT LiveChess games.pgn-bestand.'
                        : 'Select a DGT LiveChess games.pgn file on the left.'
                      : sourceKind === 'dgt-ws'
                        ? isNl
                          ? 'Verbind links met een lokale DGT LiveChess WebSocket-bridge.'
                          : 'Connect to a local DGT LiveChess WebSocket bridge on the left.'
                        : isNl
                          ? 'Geen partijen beschikbaar in deze ronde.'
                          : 'No games available in this round yet.'}
                </div>
              ) : filteredGames.length === 0 ? (
                <div className="p-4 text-xs text-sh-muted">
                  {isNl
                    ? 'Geen partijen komen overeen met de actieve filters.'
                    : 'No games match the active filters.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {filteredGames.map((g) => {
                    const openingLabel =
                      g.eco && g.opening && g.opening !== g.eco
                        ? `${g.eco} · ${g.opening}`
                        : (g.opening ?? g.eco ?? '');
                    const snap = extractBroadcastGameSnapshot(g);
                    const gameAlerts = alertsByGameId.get(g.id) ?? [];
                    const topAlert = gameAlerts[0];
                    const isSelected = g.id === activeGameId;

                    return (
                      <div
                        key={g.id}
                        className={`flex min-w-0 flex-col overflow-hidden rounded-[4px] border bg-sh-subtle transition ${
                          isSelected
                            ? 'border-sh-accent bg-[#29231B]'
                            : 'border-sh-border-subtle hover:border-[#8A6A3E]'
                        }`}
                      >
                        {/* Primary card button MUST remain the first <button> inside div.sm:grid-cols-2 card wrapper for E2E compatibility */}
                        <button
                          type="button"
                          onClick={() => {
                            selectBroadcastGame(g);
                            onClose();
                          }}
                          className="flex min-w-0 w-full flex-col gap-1 overflow-hidden p-3 text-left transition hover:bg-sh-panel focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C99A5B]"
                        >
                          <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-sh-primary">{g.white}</span>
                            <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px]">
                              {snap.whiteClock && (
                                <span className="text-sh-accent-text">{snap.whiteClock}</span>
                              )}
                              <span className="text-sh-muted">{g.whiteElo ?? ''}</span>
                            </div>
                          </div>
                          <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-[#D5CEC3]">{g.black}</span>
                            <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px]">
                              {snap.blackClock && (
                                <span className="text-sh-accent-text">{snap.blackClock}</span>
                              )}
                              <span className="text-sh-muted">{g.blackElo ?? ''}</span>
                            </div>
                          </div>
                          <div className="mt-1 flex min-w-0 items-center justify-between gap-2 text-[10.5px]">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {topAlert && (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0 text-[9px] font-semibold text-[var(--sh-text-secondary)]">
                                  <span
                                    aria-hidden="true"
                                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                                    style={{
                                      backgroundColor:
                                        topAlert.severity === 'critical'
                                          ? 'var(--sh-status-danger)'
                                          : 'var(--sh-accent-text)',
                                    }}
                                  />
                                  <span>{topAlert.kind === 'eval-swing' ? 'Eval' : 'Clk'}</span>
                                </span>
                              )}
                              <span className="truncate text-[#7D766D]">{openingLabel}</span>
                            </div>
                            <span className="shrink-0 font-mono font-semibold text-sh-accent-text">
                              {g.result}
                            </span>
                          </div>
                        </button>

                        {/* Sibling footer row for 1-click cross-pillar actions */}
                        <div className="flex min-w-0 items-center justify-between gap-1.5 border-t border-sh-border-subtle bg-sh-surface px-2.5 py-1.5">
                          <span className="truncate font-mono text-[9.5px] text-sh-muted">
                            {Math.ceil(snap.plyCount / 2)} {isNl ? 'zetten' : 'moves'}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => sendGameToRepertoire(g)}
                              aria-label={
                                isNl
                                  ? `Opslaan in Repertoire: ${g.white} – ${g.black}`
                                  : `Save to Repertoire: ${g.white} – ${g.black}`
                              }
                              title={isNl ? 'Opslaan in Repertoire' : 'Save to Repertoire'}
                              className="inline-flex items-center gap-1 rounded-[3px] border border-sh-border-subtle bg-[#1B1A18] px-1.5 py-0.5 text-[10px] font-medium text-sh-secondary transition hover:border-[#5F9E75] hover:bg-[#24211E] hover:text-[#7BD39A]"
                            >
                              <BookOpen className="h-2.5 w-2.5" />
                              <span>{isNl ? 'Repertoire' : 'Repertoire'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                sendGameToHorizon(g, true);
                                onClose();
                              }}
                              aria-label={
                                isNl
                                  ? `Verken in Horizon Minimax: ${g.white} – ${g.black}`
                                  : `Explore in Horizon Minimax: ${g.white} – ${g.black}`
                              }
                              title={isNl ? 'Open in Horizon Minimax' : 'Open in Horizon Minimax'}
                              className="inline-flex items-center gap-1 rounded-[3px] border border-sh-border-subtle bg-[#1B1A18] px-1.5 py-0.5 text-[10px] font-medium text-sh-secondary transition hover:border-[#8A6A3E] hover:bg-[#24211E] hover:text-sh-accent-text"
                            >
                              <Compass className="h-2.5 w-2.5" />
                              <span>Horizon</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void saveGameToDatabase(g)}
                              aria-label={
                                isNl
                                  ? `Opslaan in Database: ${g.white} – ${g.black}`
                                  : `Save to Database: ${g.white} – ${g.black}`
                              }
                              title={isNl ? 'Opslaan in Database' : 'Save to Database'}
                              className="inline-flex items-center gap-1 rounded-[3px] border border-sh-border-subtle bg-[#1B1A18] px-1.5 py-0.5 text-[10px] font-medium text-sh-secondary transition hover:border-sh-accent hover:bg-[#24211E] hover:text-sh-primary"
                            >
                              <Database className="h-2.5 w-2.5" />
                              <span>DB</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
