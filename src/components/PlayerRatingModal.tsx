import {
  Award,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  clampPlayerElo,
  computeKFactor,
  isProvisionalRating,
} from '../core/eloRating';
import type { LanguageId, PlayerRatingLedger } from '../types/chess';

interface PlayerRatingModalProps {
  lang: LanguageId;
  ledger: PlayerRatingLedger;
  syncProfileElo: boolean;
  onToggleSyncProfileElo: (enabled: boolean) => void;
  onCalibrateStartingElo: (newInitialElo: number) => void;
  onResetRatingHistory: (startingElo: number) => void;
  onClose: () => void;
}

export const PlayerRatingModal: React.FC<PlayerRatingModalProps> = ({
  lang,
  ledger,
  syncProfileElo,
  onToggleSyncProfileElo,
  onCalibrateStartingElo,
  onResetRatingHistory,
  onClose,
}) => {
  const isNl = lang === 'nl';
  const [calibrateInput, setCalibrateInput] = useState(String(ledger.currentElo));
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setCalibrateInput(String(ledger.currentElo));
  }, [ledger.currentElo]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        if (confirmReset) {
          setConfirmReset(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmReset, onClose]);

  const provisional = isProvisionalRating(ledger.ratedGamesCount);
  const currentK = computeKFactor(ledger.ratedGamesCount, ledger.currentElo);
  const scorePoints = ledger.wins + ledger.draws * 0.5;
  const winRatePct =
    ledger.ratedGamesCount > 0
      ? Math.round((scorePoints / ledger.ratedGamesCount) * 1000) / 10
      : 0;

  const chartPoints = useMemo(() => {
    if (ledger.history.length === 0) {
      return [
        { label: isNl ? 'Start' : 'Start', elo: ledger.currentElo },
      ];
    }
    const pts = [
      {
        label: isNl ? 'Start' : 'Start',
        elo: ledger.history[0].eloBefore,
      },
      ...ledger.history.map((h, idx) => ({
        label: `#${idx + 1}`,
        elo: h.eloAfter,
      })),
    ];
    return pts;
  }, [isNl, ledger.currentElo, ledger.history]);

  const svgChart = useMemo(() => {
    const width = 560;
    const height = 165;
    const padLeft = 44;
    const padRight = 18;
    const padTop = 16;
    const padBottom = 24;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const elos = chartPoints.map((p) => p.elo);
    const minVal = Math.min(...elos);
    const maxVal = Math.max(...elos);
    const spread = Math.max(80, maxVal - minVal);
    const yMin = Math.floor((minVal - spread * 0.2) / 25) * 25;
    const yMax = Math.ceil((maxVal + spread * 0.2) / 25) * 25;
    const ySpan = Math.max(50, yMax - yMin);

    const coords = chartPoints.map((pt, idx) => {
      const x =
        chartPoints.length === 1
          ? padLeft + innerW / 2
          : padLeft + (idx / (chartPoints.length - 1)) * innerW;
      const y = padTop + (1 - (pt.elo - yMin) / ySpan) * innerH;
      return { x, y, elo: pt.elo, label: pt.label };
    });

    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const yTicks = [yMin, Math.round((yMin + yMax) / 2), yMax];

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      yMin,
      ySpan,
      innerH,
      coords,
      polyline,
      yTicks,
    };
  }, [chartPoints]);

  const recentGames = useMemo(
    () => [...ledger.history].reverse().slice(0, 30),
    [ledger.history]
  );

  const handleApplyCalibration = () => {
    const parsed = clampPlayerElo(Number(calibrateInput), ledger.currentElo);
    setCalibrateInput(String(parsed));
    if (ledger.ratedGamesCount === 0) {
      onCalibrateStartingElo(parsed);
    } else {
      setConfirmReset(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-primary)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#4A3B28] bg-[#241E17]">
              <Trophy className="h-4 w-4 text-sh-accent-text" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--sh-text-primary)]">
                {isNl ? 'Spelers-Elo & Ratingdossier' : 'Player Elo & Rating Dossier'}
              </h2>
              <p className="text-[11px] text-[var(--sh-text-muted)]">
                {isNl
                  ? 'Officiële FIDE-verwachtingsscore (400-pt cap) met dynamische K-factor'
                  : 'Official FIDE expected score (400-pt cap) with dynamic K-factor'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-1.5 text-[var(--sh-text-muted)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
            title={isNl ? 'Sluiten (Esc)' : 'Close (Esc)'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] p-3">
              <div className="flex items-center justify-between text-[10.5px] text-[var(--sh-text-muted)]">
                <span>{isNl ? 'Huidige Elo' : 'Current Elo'}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                    provisional
                      ? 'border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
                      : 'border border-[var(--sh-accent-text)]/50 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
                  }`}
                >
                  {provisional
                    ? isNl
                      ? 'Voorlopig'
                      : 'Provisional'
                    : isNl
                      ? 'Gevestigd'
                      : 'Established'}
                </span>
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-sh-accent-text">
                {ledger.currentElo}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--sh-text-muted)]">
                K = {currentK} · {ledger.ratedGamesCount}/10 {isNl ? 'ijkpartijen' : 'calibration'}
              </div>
            </div>

            <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3">
              <div className="flex items-center gap-1 text-[10.5px] text-[var(--sh-text-muted)]">
                <Award className="h-3 w-3 text-sh-accent-text" />
                <span>{isNl ? 'Piek-Elo' : 'Peak Elo'}</span>
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[var(--sh-text-primary)]">
                {ledger.peakElo}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--sh-text-muted)]">
                {ledger.streak > 0
                  ? `${isNl ? 'Reeks' : 'Streak'}: +${ledger.streak}W`
                  : ledger.streak < 0
                    ? `${isNl ? 'Reeks' : 'Streak'}: ${ledger.streak}L`
                    : isNl
                      ? 'Geen actieve reeks'
                      : 'Neutral streak'}
              </div>
            </div>

            <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3">
              <div className="text-[10.5px] text-[var(--sh-text-muted)]">
                {isNl ? 'Rated Partijen' : 'Rated Games'}
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[var(--sh-text-primary)]">
                {ledger.ratedGamesCount}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--sh-text-muted)]">
                +{ledger.wins} ={ledger.draws} −{ledger.losses}
              </div>
            </div>

            <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3">
              <div className="flex items-center gap-1 text-[10.5px] text-[var(--sh-text-muted)]">
                <TrendingUp className="h-3 w-3 text-sh-accent-text" />
                <span>{isNl ? 'Scorepercentage' : 'Score Percentage'}</span>
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[var(--sh-text-primary)]">
                {winRatePct.toFixed(1)}%
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--sh-text-muted)]">
                {isNl ? 'Wit' : 'W'}: +{ledger.whiteWins}/={ledger.whiteDraws}/−{ledger.whiteLosses} ·{' '}
                {isNl ? 'Zwart' : 'B'}: +{ledger.blackWins}/={ledger.blackDraws}/−{ledger.blackLosses}
              </div>
            </div>
          </div>

          {/* Elo Progression SVG Chart */}
          <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--sh-text-primary)]">
                {isNl ? 'Elo-verloop over Rated Sparringpartijen' : 'Elo Progression Across Rated Sparring Games'}
              </span>
              <span className="text-[10.5px] text-[var(--sh-text-muted)]">
                {ledger.history.length === 0
                  ? isNl
                    ? 'Speel een Rated partij (≥ 8 plies, zonder Hint/Terugname) om je curve te starten'
                    : 'Finish a Rated game (≥ 8 plies, no Hint/Takeback) to start your curve'
                  : `${ledger.history.length} ${isNl ? 'geregistreerde resultaten' : 'recorded results'}`}
              </span>
            </div>

            <svg
              viewBox={`0 0 ${svgChart.width} ${svgChart.height}`}
              className="h-40 w-full select-none overflow-visible"
              role="img"
              aria-label="Player Elo Rating Chart"
            >
              {svgChart.yTicks.map((tickVal) => {
                const y =
                  svgChart.padTop +
                  (1 - (tickVal - svgChart.yMin) / svgChart.ySpan) * svgChart.innerH;
                return (
                  <g key={tickVal}>
                    <line
                      x1={svgChart.padLeft}
                      y1={y}
                      x2={svgChart.width - svgChart.padRight}
                      y2={y}
                      stroke="var(--dv-separator-border, #5C554C)"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={svgChart.padLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="var(--dv-activegroup-hiddenpanel-tab-color, #8E877E)"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {tickVal}
                    </text>
                  </g>
                );
              })}

              {svgChart.coords.length > 1 && (
                <polyline
                  fill="none"
                  stroke="var(--shamata-accent, #C99A5B)"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={svgChart.polyline}
                />
              )}

              {svgChart.coords.map((c, idx) => (
                <g key={idx}>
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={idx === svgChart.coords.length - 1 ? 4.2 : 2.8}
                    fill={
                      idx === svgChart.coords.length - 1
                        ? 'var(--dv-activegroup-visiblepanel-tab-color, #C99A5B)'
                        : 'var(--shamata-accent, #C99A5B)'
                    }
                    stroke="var(--dv-group-view-background-color, #141312)"
                    strokeWidth="1.2"
                  >
                    <title>{`${c.label}: ${c.elo} Elo`}</title>
                  </circle>
                </g>
              ))}
            </svg>
          </div>

          {/* Profile Sync & Calibration Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3">
              <div>
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--sh-text-primary)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-sh-accent-text" />
                  <span>
                    {isNl
                      ? 'Synchroniseer met Spelersprofiel (PGN)'
                      : 'Sync with Player Profile (PGN)'}
                  </span>
                </div>
                <p className="mt-0.5 text-[10.5px] text-[var(--sh-text-muted)]">
                  {isNl
                    ? 'Werkt automatisch jouw WhiteElo/BlackElo bij in nieuwe PGN-partijen.'
                    : 'Automatically updates your WhiteElo/BlackElo in newly saved PGN games.'}
                </p>
              </div>
              <input
                type="checkbox"
                checked={syncProfileElo}
                onChange={(e) => onToggleSyncProfileElo(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-[#C99A5B]"
              />
            </label>

            <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-[var(--sh-text-primary)]">
                  {ledger.ratedGamesCount === 0
                    ? isNl
                      ? 'Start-Elo kalibreren'
                      : 'Calibrate Starting Elo'
                    : isNl
                      ? 'Ratinggeschiedenis herstarten'
                      : 'Reset Rating History'}
                </span>
                <span className="text-[10px] text-[var(--sh-text-muted)]">400 – 3500</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={400}
                  max={3500}
                  step={25}
                  value={calibrateInput}
                  onChange={(e) => setCalibrateInput(e.target.value)}
                  className="w-24 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2.5 py-1 font-mono text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                />
                {!confirmReset ? (
                  <button
                    onClick={handleApplyCalibration}
                    className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--sh-text-primary)] transition hover:border-sh-accent"
                  >
                    <RotateCcw className="h-3 w-3 text-sh-accent-text" />
                    <span>
                      {ledger.ratedGamesCount === 0
                        ? isNl
                          ? 'Stel Start-Elo in'
                          : 'Set Starting Elo'
                        : isNl
                          ? 'Reset naar deze Elo...'
                          : 'Reset to this Elo...'}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        const parsed = clampPlayerElo(Number(calibrateInput), 1500);
                        onResetRatingHistory(parsed);
                        setConfirmReset(false);
                      }}
                      className="rounded border border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sh-status-danger)] transition hover:brightness-110"
                    >
                      {isNl ? 'Bevestig Reset' : 'Confirm Reset'}
                    </button>
                    <button
                      onClick={() => setConfirmReset(false)}
                      className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)]"
                    >
                      {isNl ? 'Annuleer' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Rated Games Table */}
          <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)]">
            <div className="border-b border-[var(--sh-border-subtle)] px-3.5 py-2 text-[11px] font-semibold text-[var(--sh-text-primary)]">
              {isNl ? 'Recente Rated Partijen' : 'Recent Rated Games'}
            </div>
            {recentGames.length === 0 ? (
              <div className="px-3.5 py-6 text-center text-[11px] text-[var(--sh-text-muted)]">
                {isNl
                  ? 'Nog geen voltooide Rated partijen. Zet in "Speel & Spar" de optie "Rated Partij" aan.'
                  : 'No completed Rated games yet. Enable "Rated Game" in the "Play & Spar" panel.'}
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-[var(--sh-bg-surface)] text-[10px] uppercase text-[var(--sh-text-muted)]">
                    <tr>
                      <th className="px-3 py-1.5">{isNl ? 'Datum' : 'Date'}</th>
                      <th className="px-3 py-1.5">{isNl ? 'Tegenstander' : 'Opponent'}</th>
                      <th className="px-3 py-1.5">{isNl ? 'Kleur' : 'Color'}</th>
                      <th className="px-3 py-1.5">{isNl ? 'Uitslag' : 'Result'}</th>
                      <th className="px-3 py-1.5 text-right">Elo</th>
                      <th className="px-3 py-1.5 text-right">Δ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sh-border-subtle)]">
                    {recentGames.map((g) => {
                      const dateStr = new Date(g.timestamp).toLocaleDateString(
                        isNl ? 'nl-NL' : 'en-GB',
                        { day: '2-digit', month: 'short' }
                      );
                      const resBadge =
                        g.result === 'win'
                          ? {
                              label: isNl ? 'Winst' : 'Win',
                              cls: 'border-[var(--sh-accent-text)]/50 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]',
                            }
                          : g.result === 'loss'
                            ? {
                                label: isNl ? 'Verlies' : 'Loss',
                                cls: 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)]',
                              }
                            : {
                                label: isNl ? 'Remise' : 'Draw',
                                cls: 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]',
                              };
                      return (
                        <tr key={g.id} className="hover:bg-[var(--sh-bg-elevated)]">
                          <td className="px-3 py-1.5 text-[var(--sh-text-muted)]">{dateStr}</td>
                          <td className="px-3 py-1.5 font-medium text-[var(--sh-text-primary)]">
                            {g.opponentName}{' '}
                            <span className="font-mono text-[10px] text-[var(--sh-text-muted)]">
                              ({g.opponentElo})
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-[var(--sh-text-secondary)]">
                            {g.playerColor === 'w'
                              ? isNl
                                ? 'Wit'
                                : 'White'
                              : isNl
                                ? 'Zwart'
                                : 'Black'}
                          </td>
                          <td className="px-3 py-1.5">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium ${resBadge.cls}`}
                            >
                              {resBadge.label}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono text-[var(--sh-text-primary)]">
                            {g.eloAfter}
                          </td>
                          <td
                            className={`px-3 py-1.5 text-right font-mono font-semibold ${
                              g.delta > 0
                                ? 'text-[var(--sh-accent-text)]'
                                : g.delta < 0
                                  ? 'text-[var(--sh-text-muted)]'
                                  : 'text-[var(--sh-text-muted)]'
                            }`}
                          >
                            {g.delta > 0 ? `+${g.delta}` : g.delta}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-5 py-3 text-[11px] text-[var(--sh-text-muted)]">
          <span>
            {isNl
              ? 'Integriteitsregel: Hint of Terugname zet een partij automatisch om naar Unrated.'
              : 'Integrity rule: Using Hint or Takeback automatically converts a game to Unrated.'}
          </span>
          <button
            onClick={onClose}
            className="rounded-md bg-[#C99A5B] px-3.5 py-1.5 text-xs font-semibold text-[#161514] transition hover:bg-[#D8AA6B]"
          >
            {isNl ? 'Sluiten' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
