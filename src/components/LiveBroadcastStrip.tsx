import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  ExternalLink,
  Microscope,
  Pause,
  Play,
  Radio,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { t } from '../core/i18n';
import {
  extractBroadcastGameSnapshot,
  type BroadcastAlert,
  type BroadcastBoardGame,
} from '../core/liveBroadcasts';
import type { UseLiveBroadcastResult } from '../hooks/useLiveBroadcast';
import type { BoardThemeId, LanguageId, PieceSetId } from '../types/chess';
import { MiniPreviewBoard } from './MiniPreviewBoard';

export type LiveBroadcastGame = BroadcastBoardGame;

export interface LiveBroadcastStripProps {
  lang: LanguageId;
  liveBroadcast: UseLiveBroadcastResult;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenModal: () => void;
  onAnalyzeInStudio?: (game: LiveBroadcastGame) => void;
  onAddToRepertoire?: (game: LiveBroadcastGame) => void;
}

function getSourceBadgeText(
  sourceKind: UseLiveBroadcastResult['sourceKind'],
  streamMode: UseLiveBroadcastResult['streamMode']
): string {
  if (sourceKind === 'custom-url') return 'URL';
  if (sourceKind === 'dgt-file') return 'DGT';
  if (streamMode === 'ndjson') return 'LIVE NDJSON';
  return 'LIVE';
}

export const LiveBroadcastStrip: React.FC<LiveBroadcastStripProps> = ({
  lang,
  liveBroadcast,
  pieceSet,
  boardTheme,
  isCollapsed,
  onToggleCollapsed,
  onOpenModal,
  onAnalyzeInStudio,
  onAddToRepertoire,
}) => {
  const isNl = lang === 'nl';
  const [alertsOnly, setAlertsOnly] = useState(false);

  const {
    sourceKind,
    streamMode,
    games,
    activeGameId,
    followLive,
    setFollowLive,
    alerts,
    watchedFilePath,
    customPgnUrl,
    activeTournamentName,
    activeRoundName,
    selectBroadcastGame,
    sendGameToRepertoire,
    sendGameToHorizon,
    saveGameToDatabase,
    stopBroadcastSession,
  } = liveBroadcast;

  const isVisible =
    games.length > 0 ||
    sourceKind !== 'lichess' ||
    Boolean(watchedFilePath) ||
    Boolean(customPgnUrl);

  const alertsByGameId = useMemo(() => {
    const map = new Map<string, BroadcastAlert[]>();
    for (const alert of alerts) {
      const existing = map.get(alert.gameId);
      if (existing) existing.push(alert);
      else map.set(alert.gameId, [alert]);
    }
    return map;
  }, [alerts]);

  const displayedGames = useMemo(() => {
    if (!alertsOnly) return games;
    return games.filter((g) => alertsByGameId.has(g.id));
  }, [alertsByGameId, alertsOnly, games]);

  const gameById = useMemo(() => {
    const map = new Map<string, BroadcastBoardGame>();
    for (const g of games) map.set(g.id, g);
    return map;
  }, [games]);

  if (!isVisible) return null;

  const sourceBadge = getSourceBadgeText(sourceKind, streamMode);
  const sourceLabel =
    sourceKind === 'dgt-file'
      ? (watchedFilePath?.split(/[\\/]/).pop() ?? 'games.pgn')
      : sourceKind === 'custom-url'
        ? customPgnUrl.replace(/^https?:\/\//i, '')
        : [activeTournamentName, activeRoundName].filter(Boolean).join(' · ') ||
          (isNl ? 'Live Broadcast' : 'Live Broadcast');

  const hasCriticalAlert = alerts.some((a) => a.severity === 'critical');
  const primaryAnalyzeGameId = displayedGames.some((g) => g.id === activeGameId)
    ? activeGameId
    : displayedGames[0]?.id ?? null;

  if (isCollapsed) {
    return (
      <section
        aria-label={isNl ? 'Live Broadcast Strook' : 'Live Broadcast Strip'}
        data-testid="live-broadcast-strip"
        className="broadcast-strip flex h-[32px] w-full min-w-0 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-[#2E2B28] bg-[#161514] px-2.5 text-[11px] text-[#ECE7DF]"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide ${
              sourceKind === 'lichess'
                ? 'border-[#5F9E75] bg-[#1D2D22] text-[#7BD39A]'
                : 'border-[#8A6A3E] bg-[#262018] text-[#C99A5B]'
            }`}
          >
            <Radio className="h-2.5 w-2.5" />
            {sourceBadge}
          </span>
          <span className="truncate font-medium text-[#ECE7DF]">{sourceLabel}</span>
          <span className="shrink-0 font-mono text-[10px] text-[#9A938A]">
            ({games.length})
          </span>
          {alerts.length > 0 && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[9.5px] font-semibold ${
                hasCriticalAlert
                  ? 'broadcast-alert-critical border-[#743832] bg-[#2E1A19] text-[#F4B0AA]'
                  : 'broadcast-alert-warning border-[#8C6B34] bg-[#2B2316] text-[#F0C886]'
              }`}
            >
              <AlertTriangle className="h-2.5 w-2.5" />
              {isNl ? `Meldingen (${alerts.length})` : `Alerts (${alerts.length})`}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenModal}
            aria-label={isNl ? 'Open Broadcast-browser' : 'Open Browser'}
            className="inline-flex items-center gap-1 rounded-[3px] border border-[#2E2B28] bg-[#1B1A18] px-2 py-0.5 text-[10.5px] font-medium text-[#ECE7DF] transition hover:bg-[#24211E] hover:text-[#F4EFE6]"
          >
            <ExternalLink className="h-2.5 w-2.5 text-[#C99A5B]" />
            <span>{isNl ? 'Browser' : 'Open Browser'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-expanded={false}
            aria-label={isNl ? 'Broadcast-strook uitklappen' : 'Expand broadcast strip'}
            className="rounded-[3px] p-1 text-[#9A938A] transition hover:bg-[#2A2724] hover:text-[#F4EFE6]"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={isNl ? 'Live Broadcast Strook' : 'Live Broadcast Strip'}
      data-testid="live-broadcast-strip"
      className="broadcast-strip flex h-[90px] max-h-[96px] w-full min-w-0 shrink-0 items-center gap-2 overflow-hidden border-b border-[#2E2B28] bg-[#161514] px-2 py-1 text-[#ECE7DF]"
    >
      {/* Left: Source Badge, Controls & Alert Filter Pills */}
      <div className="flex h-full w-[250px] shrink-0 flex-col justify-between overflow-hidden border-r border-[#2E2B28] pr-2">
        <div className="flex min-w-0 items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide ${
                sourceKind === 'lichess'
                  ? 'border-[#5F9E75] bg-[#1D2D22] text-[#7BD39A]'
                  : 'border-[#8A6A3E] bg-[#262018] text-[#C99A5B]'
              }`}
            >
              <Radio className="h-2.5 w-2.5" />
              {sourceBadge}
            </span>
            <span
              title={sourceLabel}
              className="truncate text-[11px] font-semibold text-[#F4EFE6]"
            >
              {sourceLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => setFollowLive((v) => !v)}
              aria-pressed={followLive}
              aria-label={
                followLive
                  ? isNl
                    ? 'Pauzeer live volgen'
                    : 'Pause live following'
                  : isNl
                    ? 'Hervat live volgen'
                    : 'Resume live following'
              }
              title={
                followLive
                  ? isNl
                    ? 'Volgt live (klik om te pauzeren)'
                    : 'Following live (click to pause)'
                  : isNl
                    ? 'Gepauzeerd (klik om te volgen)'
                    : 'Paused (click to follow)'
              }
              className={`inline-flex h-5 items-center gap-1 rounded-[3px] border px-1.5 text-[9.5px] font-medium transition ${
                followLive
                  ? 'border-[#5F9E75] bg-[#1D2D22] text-[#9EE2B2]'
                  : 'border-[#35302B] bg-[#211E1B] text-[#B5AEA4]'
              }`}
            >
              {followLive ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
              <span>{followLive ? (isNl ? 'Live' : 'Live') : isNl ? 'Pauze' : 'Paused'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenModal}
              aria-label={isNl ? 'Open Broadcast-browser' : 'Open Browser'}
              title={isNl ? 'Open Broadcast-browser' : 'Open Browser'}
              className="inline-flex h-5 items-center gap-1 rounded-[3px] border border-[#2E2B28] bg-[#1B1A18] px-1.5 text-[9.5px] font-medium text-[#ECE7DF] transition hover:bg-[#24211E] hover:text-[#F4EFE6]"
            >
              <ExternalLink className="h-2.5 w-2.5 text-[#C99A5B]" />
              <span className="hidden sm:inline">{isNl ? 'Browser' : 'Browser'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-expanded={true}
              aria-label={isNl ? 'Broadcast-strook inklappen' : 'Collapse broadcast strip'}
              title={isNl ? 'Inklappen' : 'Collapse'}
              className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] text-[#9A938A] transition hover:bg-[#2A2724] hover:text-[#F4EFE6]"
            >
              <ChevronUp className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={() => void stopBroadcastSession()}
              aria-label={isNl ? 'Stop live broadcast-sessie' : 'Stop live broadcast session'}
              title={isNl ? 'Stop broadcast' : 'Stop broadcast'}
              className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] text-[#9A938A] transition hover:bg-[#2A2724] hover:text-[#EA8D87]"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Bottom row: Alerts filter chip + clickable alert jump pills */}
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setAlertsOnly((v) => !v)}
            aria-pressed={alertsOnly}
            aria-label={
              isNl
                ? `Filter op partijen met meldingen (${alerts.length})`
                : `Filter games with alerts (${alerts.length})`
            }
            className={`inline-flex shrink-0 items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[9.5px] font-semibold transition ${
              alertsOnly
                ? hasCriticalAlert
                  ? 'broadcast-alert-critical border-[#743832] bg-[#2E1A19] text-[#F4B0AA]'
                  : 'broadcast-alert-warning border-[#8C6B34] bg-[#2B2316] text-[#F0C886]'
                : alerts.length > 0
                  ? 'border-[#8C6B34] bg-[#262018] text-[#E8BF84] hover:bg-[#2B2316]'
                  : 'border-[#2E2B28] bg-[#1B1A18] text-[#9A938A]'
            }`}
          >
            <AlertTriangle className="h-2.5 w-2.5" />
            <span>
              {isNl ? `Meldingen (${alerts.length})` : `Alerts (${alerts.length})`}
            </span>
          </button>

          {alerts.slice(0, 4).map((alert) => {
            const targetGame = gameById.get(alert.gameId);
            const isCritical = alert.severity === 'critical';
            const shortKind =
              alert.kind === 'eval-swing'
                ? isNl
                  ? 'Eval'
                  : 'Eval Swing'
                : isNl
                  ? 'Tijdnood'
                  : 'Time Trouble';
            const lastName = alert.white.split(',')[0].split(' ')[0];
            return (
              <button
                type="button"
                key={alert.id}
                onClick={() => {
                  if (targetGame) selectBroadcastGame(targetGame);
                }}
                title={`${alert.headline} — ${alert.detail}`}
                aria-label={`${shortKind}: ${alert.white} vs ${alert.black}`}
                className={`inline-flex shrink-0 items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[9px] font-medium transition hover:brightness-110 ${
                  isCritical
                    ? 'broadcast-alert-critical border-[#743832] bg-[#2E1A19] text-[#F4B0AA]'
                    : 'broadcast-alert-warning border-[#8C6B34] bg-[#2B2316] text-[#F0C886]'
                }`}
              >
                <span className="truncate max-w-[92px]">
                  {shortKind} · {lastName}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Horizontally scrollable mini-board cards */}
      <div className="flex h-full min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overflow-y-hidden">
        {displayedGames.length === 0 ? (
          <div className="px-2 text-[11px] text-[#9A938A]">
            {alertsOnly
              ? isNl
                ? 'Geen actieve partijen met meldingen.'
                : 'No games currently match active alerts.'
              : isNl
                ? 'Wachten op partijen van deze bron...'
                : 'Waiting for games from this broadcast source...'}
          </div>
        ) : (
          displayedGames.map((game) => {
            const snap = extractBroadcastGameSnapshot(game);
            const isSelected = game.id === activeGameId;
            const gameAlerts = alertsByGameId.get(game.id) ?? [];
            const topAlert = gameAlerts[0];

            return (
              <div
                key={game.id}
                className={`flex h-[78px] shrink-0 items-center gap-1 rounded-[5px] border bg-[#1B1A18] p-1 transition ${
                  isSelected
                    ? 'border-[#C99A5B] bg-[#29231B]'
                    : 'border-[#2E2B28] hover:border-[#8A6A3E]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectBroadcastGame(game)}
                  aria-pressed={isSelected}
                  aria-label={
                    isNl
                      ? `Volg ${game.white} tegen ${game.black} (${game.result})`
                      : `Watch ${game.white} vs ${game.black} (${game.result})`
                  }
                  className="flex h-full min-w-0 items-center gap-1.5 overflow-hidden rounded-[3px] text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C99A5B]"
                >
                  <div className="shrink-0 scale-95 origin-left">
                    <MiniPreviewBoard
                      fen={snap.fen}
                      pieceSet={pieceSet}
                      boardTheme={boardTheme}
                      size={52}
                    />
                  </div>

                  <div className="flex h-full w-[142px] min-w-0 flex-col justify-between py-0.5 pr-1">
                    {/* White player row */}
                    <div className="flex min-w-0 items-center justify-between gap-1 text-[10.5px]">
                      <span className="truncate font-semibold text-[#F4EFE6]">
                        {game.white}
                        {game.whiteElo ? (
                          <span className="ml-1 font-mono text-[9px] font-normal text-[#9A938A]">
                            {game.whiteElo}
                          </span>
                        ) : null}
                      </span>
                      {snap.whiteClock && (
                        <span className="shrink-0 font-mono text-[9.5px] text-[#E8BF84]">
                          {snap.whiteClock}
                        </span>
                      )}
                    </div>

                    {/* Black player row */}
                    <div className="flex min-w-0 items-center justify-between gap-1 text-[10.5px]">
                      <span className="truncate font-semibold text-[#D5CEC3]">
                        {game.black}
                        {game.blackElo ? (
                          <span className="ml-1 font-mono text-[9px] font-normal text-[#9A938A]">
                            {game.blackElo}
                          </span>
                        ) : null}
                      </span>
                      {snap.blackClock && (
                        <span className="shrink-0 font-mono text-[9.5px] text-[#E8BF84]">
                          {snap.blackClock}
                        </span>
                      )}
                    </div>

                    {/* Bottom status row: ply/eval + alert + result */}
                    <div className="flex min-w-0 items-center justify-between gap-1 text-[9.5px]">
                      <div className="flex min-w-0 items-center gap-1">
                        {topAlert ? (
                          <span
                            title={topAlert.headline}
                            className={`inline-flex items-center gap-0.5 rounded-[2px] border px-1 py-0 text-[8.5px] font-semibold ${
                              topAlert.severity === 'critical'
                                ? 'broadcast-alert-critical border-[#743832] bg-[#2E1A19] text-[#F4B0AA]'
                                : 'broadcast-alert-warning border-[#8C6B34] bg-[#2B2316] text-[#F0C886]'
                            }`}
                          >
                            <AlertTriangle className="h-2 w-2" />
                            {topAlert.kind === 'eval-swing' ? 'Eval' : 'Clk'}
                          </span>
                        ) : (
                          <span className="truncate font-mono text-[#9A938A]">
                            {Math.ceil(snap.plyCount / 2)}m
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 font-mono font-bold text-[#C99A5B]">
                        {game.result || '*'}
                      </span>
                    </div>
                  </div>
                </button>

                {/* Sibling 1-click cross-pillar CTA & icon buttons */}
                <div className="flex h-full shrink-0 flex-col justify-between border-l border-[#2E2B28] pl-1.5">
                  <button
                    type="button"
                    data-testid={
                      game.id === primaryAnalyzeGameId
                        ? 'broadcast-next-step-analyze'
                        : `broadcast-next-step-analyze-${game.id}`
                    }
                    onClick={() =>
                      onAnalyzeInStudio ? onAnalyzeInStudio(game) : selectBroadcastGame(game)
                    }
                    aria-label={`${t(lang, 'nextStepAnalyzeStory')}: ${game.white} – ${game.black}`}
                    title={t(lang, 'nextStepAnalyzeStory')}
                    className="inline-flex h-[24px] items-center justify-center gap-1 rounded-[3px] border border-[#8A6A3E] bg-[#262018] px-1.5 text-[9.5px] font-semibold whitespace-nowrap text-[#E8BF84] transition hover:border-[#C99A5B] hover:bg-[#31281D] hover:text-[#F6D7A4]"
                  >
                    <Microscope className="h-2.5 w-2.5 shrink-0" />
                    <span>{t(lang, 'nextStepAnalyzeStory')}</span>
                  </button>
                  <div className="flex items-center justify-between gap-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onAddToRepertoire ? onAddToRepertoire(game) : sendGameToRepertoire(game)
                      }
                      aria-label={
                        isNl
                          ? `Opslaan in Repertoire: ${game.white} – ${game.black}`
                          : `Save to Repertoire: ${game.white} – ${game.black}`
                      }
                      title={isNl ? 'Opslaan in Repertoire' : 'Save to Repertoire'}
                      className="flex h-[22px] w-[24px] items-center justify-center rounded-[3px] text-[#9A938A] transition hover:bg-[#24211E] hover:text-[#7BD39A]"
                    >
                      <BookOpen className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => sendGameToHorizon(game, true)}
                      aria-label={
                        isNl
                          ? `Open in Horizon Minimax: ${game.white} – ${game.black}`
                          : `Open in Horizon Minimax: ${game.white} – ${game.black}`
                      }
                      title={isNl ? 'Open in Horizon Minimax' : 'Open in Horizon Minimax'}
                      className="flex h-[22px] w-[24px] items-center justify-center rounded-[3px] text-[#9A938A] transition hover:bg-[#24211E] hover:text-[#C99A5B]"
                    >
                      <Compass className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void saveGameToDatabase(game)}
                      aria-label={
                        isNl
                          ? `Opslaan in Database: ${game.white} – ${game.black}`
                          : `Save to Database: ${game.white} – ${game.black}`
                      }
                      title={isNl ? 'Opslaan in Database' : 'Save to Database'}
                      className="flex h-[22px] w-[24px] items-center justify-center rounded-[3px] text-[#9A938A] transition hover:bg-[#24211E] hover:text-[#ECE7DF]"
                    >
                      <Database className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
