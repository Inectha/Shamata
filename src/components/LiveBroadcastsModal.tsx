import {
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import {
  fetchActiveBroadcasts,
  fetchBroadcastRoundGames,
  type BroadcastBoardGame,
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
  const [selectedTourId, setSelectedTourId] = useState<string | null>(null);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);
  const [games, setGames] = useState<BroadcastBoardGame[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [followLive, setFollowLive] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTournaments = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    const res = await fetchActiveBroadcasts({ count: 14 });
    setLoadingList(false);
    if (!res.ok) {
      setError(res.error ?? (isNl ? 'Kon toernooien niet laden.' : 'Could not load tournaments.'));
      return;
    }
    setTournaments(res.tournaments);
    if (res.tournaments.length > 0 && !selectedTourId) {
      const firstTour = res.tournaments[0];
      setSelectedTourId(firstTour.id);
      const ongoing = firstTour.rounds.find((r) => r.ongoing) ?? firstTour.rounds[0];
      if (ongoing) setSelectedRoundId(ongoing.id);
    }
  }, [isNl, selectedTourId]);

  const loadRound = useCallback(
    async (roundId: string) => {
      setLoadingGames(true);
      setError(null);
      const res = await fetchBroadcastRoundGames(roundId);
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

  const activeTour = tournaments.find((t) => t.id === selectedTourId) ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={isNl ? 'Live Toernooien (Broadcasts)' : 'Live Tournaments (Broadcasts)'}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[82vh] w-full max-w-[920px] flex-col overflow-hidden rounded-[6px] border border-[#3B352F] bg-[#1B1A18] text-[#ECE7DF] shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2E2B28] bg-[#161514] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#C99A5B]/50 bg-[#262018]">
              <Radio className="h-4 w-4 text-[#C99A5B]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F4EFE6]">
                {isNl ? 'Live Toernooien (Broadcasts)' : 'Live Tournaments (Broadcasts)'}
              </h2>
              <p className="text-[11px] text-[#8E877E]">
                {isNl
                  ? 'Volg Lichess Broadcasts live en analyseer direct met Shamata-NNUE'
                  : 'Follow Lichess Broadcasts live and analyze directly with Shamata-NNUE'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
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
              onClick={() => {
                if (selectedRoundId) void loadRound(selectedRoundId);
                else void loadTournaments();
              }}
              aria-label={isNl ? 'Vernieuwen' : 'Refresh'}
              className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6]"
            >
              <RefreshCw className={`h-4 w-4 ${loadingList || loadingGames ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              aria-label={isNl ? 'Sluiten' : 'Close'}
              className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[280px_1fr]">
          {/* Left: Tournament list */}
          <div className="min-h-0 overflow-y-auto border-r border-[#2E2B28] bg-[#161514] p-2 space-y-1">
            {loadingList && tournaments.length === 0 ? (
              <div className="flex items-center gap-2 p-3 text-xs text-[#8E877E]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C99A5B]" />
                <span>{isNl ? 'Toernooien laden...' : 'Loading tournaments...'}</span>
              </div>
            ) : (
              tournaments.map((tour) => {
                const active = tour.id === selectedTourId;
                const hasLive = tour.rounds.some((r) => r.ongoing);
                return (
                  <button
                    key={tour.id}
                    onClick={() => {
                      setSelectedTourId(tour.id);
                      const r = tour.rounds.find((x) => x.ongoing) ?? tour.rounds[0];
                      setSelectedRoundId(r?.id ?? null);
                    }}
                    className={`w-full rounded-[4px] border px-2.5 py-2 text-left transition ${
                      active
                        ? 'border-[#C99A5B] bg-[#29231B] text-[#F4EFE6]'
                        : 'border-transparent bg-transparent text-[#B5AEA4] hover:bg-[#1E1D1B] hover:text-[#ECE7DF]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{tour.name}</span>
                      {hasLive && (
                        <span className="shrink-0 rounded bg-[#1D2D22] px-1.5 py-0.5 text-[9px] font-bold text-[#7BD39A]">
                          LIVE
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

          {/* Right: Rounds & Boards */}
          <div className="flex min-h-0 flex-col">
            {activeTour && activeTour.rounds.length > 0 && (
              <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-[#2E2B28] bg-[#161514] px-3 py-2">
                {activeTour.rounds.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setSelectedRoundId(r.id)}
                    className={`shrink-0 rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition ${
                      selectedRoundId === r.id
                        ? 'border-[#C99A5B] bg-[#29231B] text-[#F4EFE6]'
                        : 'border-[#2E2B28] bg-[#1C1B19] text-[#B5AEA4] hover:text-[#ECE7DF]'
                    }`}
                  >
                    {r.name}
                    {r.ongoing ? ' ●' : ''}
                  </button>
                ))}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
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
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {games.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => {
                        onLoadPgn(g.pgn, `${g.white} – ${g.black}`);
                        onClose();
                      }}
                      className="flex flex-col gap-1 rounded-[4px] border border-[#2E2B28] bg-[#161514] p-3 text-left transition hover:border-[#C99A5B]"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#F4EFE6]">{g.white}</span>
                        <span className="shrink-0 font-mono text-[10.5px] text-[#9A938A]">
                          {g.whiteElo ?? ''}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#D5CEC3]">{g.black}</span>
                        <span className="shrink-0 font-mono text-[10.5px] text-[#9A938A]">
                          {g.blackElo ?? ''}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10.5px]">
                        <span className="truncate text-[#7D766D]">{g.opening ?? ''}</span>
                        <span className="shrink-0 font-mono font-semibold text-[#C99A5B]">
                          {g.result}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
