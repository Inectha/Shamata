import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchActiveBroadcasts,
  fetchBroadcastRoundGames,
  filterAndSortBroadcastGames,
  filterBroadcastTournaments,
  getTournamentStatus,
  searchBroadcasts,
  type BroadcastBoardGame,
  type BroadcastGameResultFilter,
  type BroadcastGameSortBy,
  type BroadcastTournamentStatus,
  type BroadcastTournamentSummary,
} from '../core/liveBroadcasts';
import type { LanguageId } from '../types/chess';

interface LiveBroadcastsModalProps {
  lang: LanguageId;
  onLoadPgn: (pgn: string, title?: string) => void;
  onClose: () => void;
}

export const LiveBroadcastsModal: React.FC<LiveBroadcastsModalProps> = ({
  lang,
  onLoadPgn,
  onClose,
}) => {
  const isNl = lang === 'nl';
  const [tournaments, setTournaments] = useState<BroadcastTournamentSummary[]>([]);
  const [remoteTours, setRemoteTours] = useState<BroadcastTournamentSummary[] | null>(null);
  const [searchingRemote, setSearchingRemote] = useState(false);

  const [selectedTourId, setSelectedTourId] = useState<string | null>(null);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);
  const [games, setGames] = useState<BroadcastBoardGame[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [followLive, setFollowLive] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Left column filters
  const [tourQuery, setTourQuery] = useState('');
  const [tourStatus, setTourStatus] = useState<'all' | BroadcastTournamentStatus>('all');

  // Right column game filters & sort
  const [gameQuery, setGameQuery] = useState('');
  const [gameResultFilter, setGameResultFilter] = useState<BroadcastGameResultFilter>('all');
  const [gameSortBy, setGameSortBy] = useState<BroadcastGameSortBy>('default');

  const selectedTourIdRef = useRef<string | null>(null);
  selectedTourIdRef.current = selectedTourId;

  const roundRequestIdRef = useRef(0);
  const roundAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      roundAbortRef.current?.abort();
      searchAbortRef.current?.abort();
    };
  }, []);

  const loadTournaments = useCallback(async () => {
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

  const loadRound = useCallback(
    async (roundId: string) => {
      const reqId = ++roundRequestIdRef.current;
      roundAbortRef.current?.abort();
      const controller = new AbortController();
      roundAbortRef.current = controller;

      setLoadingGames(true);
      setError(null);
      const res = await fetchBroadcastRoundGames(roundId, { signal: controller.signal });
      if (reqId !== roundRequestIdRef.current || controller.signal.aborted) {
        return;
      }
      setLoadingGames(false);
      if (!res.ok) {
        setError(res.error ?? (isNl ? 'Kon ronde-PGN niet laden.' : 'Could not load round PGN.'));
        return;
      }
      setGames(res.games);
    },
    [isNl]
  );

  useEffect(() => {
    void loadTournaments();
  }, [loadTournaments]);

  useEffect(() => {
    if (!selectedRoundId) return;
    void loadRound(selectedRoundId);
  }, [selectedRoundId, loadRound]);

  // Auto-refresh active round every 10s when Follow Live is enabled
  useEffect(() => {
    if (!followLive || !selectedRoundId) return;
    const timer = window.setInterval(() => {
      void loadRound(selectedRoundId);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [followLive, selectedRoundId, loadRound]);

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
      if (res.tournaments.length > 0 && !res.tournaments.some((t) => t.id === selectedTourIdRef.current)) {
        const first = res.tournaments[0];
        setSelectedTourId(first.id);
        const ongoing = first.rounds.find((r) => r.ongoing) ?? first.rounds[0];
        setSelectedRoundId(ongoing?.id ?? null);
        if (!ongoing) setGames([]);
      }
    },
    [isNl, tourQuery]
  );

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

  const filteredGames = useMemo(
    () =>
      filterAndSortBroadcastGames(games, {
        query: gameQuery,
        resultFilter: gameResultFilter,
        sortBy: gameSortBy,
      }),
    [games, gameQuery, gameResultFilter, gameSortBy]
  );

  const handleSelectTournament = (tour: BroadcastTournamentSummary) => {
    setSelectedTourId(tour.id);
    const nextRound = tour.rounds.find((x) => x.ongoing) ?? tour.rounds[0];
    setSelectedRoundId(nextRound?.id ?? null);
    if (!nextRound) {
      roundRequestIdRef.current += 1;
      roundAbortRef.current?.abort();
      setGames([]);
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
        className="flex h-[84vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[6px] border border-[#3B352F] bg-[#1B1A18] text-[#ECE7DF] shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#2E2B28] bg-[#161514] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-[#8A6A3E] bg-[#262018]">
              <Radio className="h-4 w-4 text-[#C99A5B]" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[#F4EFE6]">
                {isNl ? 'Live Toernooien (Broadcasts)' : 'Live Tournaments (Broadcasts)'}
              </h2>
              <p className="truncate text-[11px] text-[#8E877E]">
                {isNl
                  ? 'Volg Lichess Broadcasts live en analyseer direct met Shamata-NNUE'
                  : 'Follow Lichess Broadcasts live and analyze directly with Shamata-NNUE'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setFollowLive((v) => !v)}
              className={`flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition ${
                followLive
                  ? 'border-[#5F9E75] bg-[#1D2D22] text-[#9EE2B2]'
                  : 'border-[#35302B] bg-[#211E1B] text-[#B5AEA4]'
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
              onClick={() => {
                if (selectedRoundId) void loadRound(selectedRoundId);
                else void loadTournaments();
              }}
              aria-label={isNl ? 'Vernieuwen' : 'Refresh'}
              className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6]"
            >
              <RefreshCw
                className={`h-4 w-4 ${loadingList || loadingGames ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isNl ? 'Sluiten' : 'Close'}
              className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[290px_1fr]">
          {/* Left: Tournament discovery, filters & list */}
          <div className="flex min-h-0 min-w-0 flex-col border-r border-[#2E2B28] bg-[#161514]">
            <div className="shrink-0 space-y-1.5 border-b border-[#2E2B28] p-2">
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
                        setRemoteTours(null);
                      }
                    }}
                    placeholder={
                      isNl ? 'Zoek toernooi (Enter = Lichess)...' : 'Search tournament (Enter = Lichess)...'
                    }
                    className="w-full rounded-[4px] border border-[#2E2B28] bg-[#141312] px-2.5 py-1.5 text-[11px] text-[#ECE7DF] placeholder-[#756E65] focus:border-[#C99A5B] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  data-testid="broadcast-tour-remote-search"
                  disabled={searchingRemote || !tourQuery.trim()}
                  title={isNl ? 'Zoek online op Lichess' : 'Search online on Lichess'}
                  aria-label={isNl ? 'Zoek online op Lichess' : 'Search online on Lichess'}
                  className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[4px] border border-[#2E2B28] bg-[#1E1D1B] text-[#CFC8BC] transition hover:border-[#C99A5B] hover:text-[#F4EFE6] disabled:opacity-45"
                >
                  {searchingRemote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C99A5B]" />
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
                  className="min-w-0 flex-1 rounded-[4px] border border-[#2E2B28] bg-[#141312] px-2 py-1 text-[11px] text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
                >
                  <option value="all">{isNl ? 'Alle statussen' : 'All statuses'}</option>
                  <option value="live">{isNl ? 'Nu live' : 'Live now'}</option>
                  <option value="upcoming">{isNl ? 'Aankomend' : 'Upcoming'}</option>
                  <option value="finished">{isNl ? 'Afgelopen' : 'Finished'}</option>
                </select>
                <span className="shrink-0 font-mono text-[10px] text-[#8E877E]">
                  {filteredTournaments.length}
                </span>
              </div>

              {remoteTours !== null && (
                <div className="flex items-center justify-between rounded-[4px] border border-[#2E2B28] bg-[#1B1A18] px-2 py-1 text-[10px] text-[#B5AEA4]">
                  <span className="truncate">
                    {isNl
                      ? `Lichess zoekresultaten (${remoteTours.length})`
                      : `Lichess search results (${remoteTours.length})`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRemoteTours(null);
                      setTourQuery('');
                    }}
                    className="shrink-0 font-medium text-[#C99A5B] hover:text-[#F4EFE6]"
                  >
                    {isNl ? 'Wis' : 'Clear'}
                  </button>
                </div>
              )}
            </div>

            <div className="min-h-0 min-w-0 flex-1 space-y-1 overflow-y-auto p-2">
              {loadingList && tournaments.length === 0 ? (
                <div className="flex items-center gap-2 p-3 text-xs text-[#8E877E]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C99A5B]" />
                  <span>{isNl ? 'Toernooien laden...' : 'Loading tournaments...'}</span>
                </div>
              ) : filteredTournaments.length === 0 ? (
                <div className="p-3 text-xs text-[#8E877E]">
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
                          ? 'border-[#C99A5B] bg-[#29231B] text-[#F4EFE6]'
                          : 'border-transparent bg-transparent text-[#B5AEA4] hover:bg-[#24211E] hover:text-[#ECE7DF]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold">{tour.name}</span>
                        {status === 'live' && (
                          <span className="shrink-0 rounded bg-[#1D2D22] px-1.5 py-0.5 text-[9px] font-bold text-[#7BD39A]">
                            LIVE
                          </span>
                        )}
                        {status === 'upcoming' && (
                          <span className="shrink-0 rounded bg-[#262018] px-1.5 py-0.5 text-[9px] font-semibold text-[#C99A5B]">
                            {isNl ? 'BINNENKORT' : 'UPCOMING'}
                          </span>
                        )}
                        {status === 'finished' && (
                          <span className="shrink-0 rounded bg-[#211E1B] px-1.5 py-0.5 text-[9px] font-medium text-[#8E877E]">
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

          {/* Right: Rounds & Boards */}
          <div className="flex min-h-0 min-w-0 flex-col">
            {activeTour && activeTour.rounds.length > 0 && (
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#2E2B28] bg-[#161514] px-3 py-2">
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
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border border-[#2E2B28] bg-[#1C1B19] text-[#B5AEA4] transition hover:border-[#C99A5B] hover:text-[#ECE7DF] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>

                  <select
                    data-testid="broadcast-round-select"
                    value={selectedRoundId ?? ''}
                    onChange={(e) => setSelectedRoundId(e.target.value || null)}
                    aria-label={isNl ? 'Selecteer ronde' : 'Select round'}
                    className="min-w-[160px] max-w-[280px] rounded-[4px] border border-[#2E2B28] bg-[#141312] px-2.5 py-1 text-[11.5px] font-medium text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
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
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border border-[#2E2B28] bg-[#1C1B19] text-[#B5AEA4] transition hover:border-[#C99A5B] hover:text-[#ECE7DF] disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex min-w-0 items-center gap-2 text-[11px] text-[#8E877E]">
                  <span className="hidden truncate sm:inline">{activeTour.name}</span>
                  <span className="shrink-0 font-mono text-[10px]">
                    {Math.max(1, currentRoundIndex + 1)}/{activeTour.rounds.length}
                  </span>
                </div>
              </div>
            )}

            {/* Games Filter & Sort Bar */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#2E2B28] bg-[#181715] px-3 py-2">
              <input
                type="text"
                data-testid="broadcast-game-search"
                value={gameQuery}
                onChange={(e) => setGameQuery(e.target.value)}
                placeholder={
                  isNl ? 'Filter speler, opening, ECO...' : 'Filter player, opening, ECO...'
                }
                className="min-w-[150px] flex-1 rounded-[4px] border border-[#2E2B28] bg-[#141312] px-2.5 py-1 text-[11px] text-[#ECE7DF] placeholder-[#756E65] focus:border-[#C99A5B] focus:outline-none"
              />
              <select
                data-testid="broadcast-game-result"
                value={gameResultFilter}
                onChange={(e) =>
                  setGameResultFilter(e.target.value as BroadcastGameResultFilter)
                }
                aria-label={isNl ? 'Filter uitslag' : 'Filter result'}
                className="rounded-[4px] border border-[#2E2B28] bg-[#141312] px-2 py-1 text-[11px] text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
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
                className="rounded-[4px] border border-[#2E2B28] bg-[#141312] px-2 py-1 text-[11px] text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
              >
                <option value="default">{isNl ? 'Bordvolgorde' : 'Board order'}</option>
                <option value="elo-desc">{isNl ? 'Hoogste gem. Elo' : 'Highest Avg Elo'}</option>
                <option value="ongoing-first">{isNl ? 'Bezig eerst' : 'Ongoing first'}</option>
              </select>
              <span className="shrink-0 font-mono text-[10px] text-[#8E877E]">
                {filteredGames.length}/{games.length}
              </span>
            </div>

            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-3">
              {error && (
                <div className="mb-3 rounded-[4px] border border-[#743832] bg-[#2E1A19] px-3 py-2 text-xs text-[#F4B0AA]">
                  {error}
                </div>
              )}

              {loadingGames && games.length === 0 ? (
                <div className="flex items-center gap-2 p-4 text-xs text-[#8E877E]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#C99A5B]" />
                  <span>{isNl ? 'Partijen ophalen...' : 'Fetching games...'}</span>
                </div>
              ) : games.length === 0 ? (
                <div className="p-4 text-xs text-[#8E877E]">
                  {isNl
                    ? 'Geen partijen beschikbaar in deze ronde.'
                    : 'No games available in this round yet.'}
                </div>
              ) : filteredGames.length === 0 ? (
                <div className="p-4 text-xs text-[#8E877E]">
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
                    return (
                      <button
                        type="button"
                        key={g.id}
                        onClick={() => {
                          onLoadPgn(g.pgn, `${g.white} – ${g.black}`);
                          onClose();
                        }}
                        className="flex min-w-0 flex-col gap-1 overflow-hidden rounded-[4px] border border-[#2E2B28] bg-[#161514] p-3 text-left transition hover:border-[#C99A5B]"
                      >
                        <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-[#F4EFE6]">{g.white}</span>
                          <span className="shrink-0 font-mono text-[10.5px] text-[#9A938A]">
                            {g.whiteElo ?? ''}
                          </span>
                        </div>
                        <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-[#D5CEC3]">{g.black}</span>
                          <span className="shrink-0 font-mono text-[10.5px] text-[#9A938A]">
                            {g.blackElo ?? ''}
                          </span>
                        </div>
                        <div className="mt-1 flex min-w-0 items-center justify-between gap-2 text-[10.5px]">
                          <span className="truncate text-[#7D766D]">{openingLabel}</span>
                          <span className="shrink-0 font-mono font-semibold text-[#C99A5B]">
                            {g.result}
                          </span>
                        </div>
                      </button>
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
