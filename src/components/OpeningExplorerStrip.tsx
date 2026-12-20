import { ChevronDown, ChevronRight, Compass } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { getTurnFromFen } from '../core/chessRules';
import { t } from '../core/i18n';
import type { LanguageId, PieceColor, PositionMoveStat } from '../types/chess';

export interface OpeningExplorerSourceOption {
  id: string;
  name: string;
}

export interface OpeningExplorerStripProps {
  lang: LanguageId;
  fen: string;
  moveStats: PositionMoveStat[];
  sources: OpeningExplorerSourceOption[];
  selectedSource: string;
  minElo: number;
  onChangeSource: (source: string) => void;
  onChangeMinElo: (minElo: number) => void;
  onPlayMoveSan: (san: string) => void;
  loading?: boolean;
}

const STANDARD_ELO_THRESHOLDS = [0, 2000, 2200, 2400] as const;

export function computePerformanceElo(
  stat: Pick<PositionMoveStat, 'games' | 'whiteWins' | 'draws' | 'blackWins' | 'avgElo'>,
  sideToMove: PieceColor = 'w'
): number | null {
  if (!stat.avgElo || !Number.isFinite(stat.avgElo) || stat.avgElo <= 0) {
    return null;
  }
  const decided = stat.whiteWins + stat.draws + stat.blackWins;
  if (decided <= 0) return null;

  const winsForSide = sideToMove === 'b' ? stat.blackWins : stat.whiteWins;
  const score = (winsForSide + 0.5 * stat.draws) / decided;

  let dp: number;
  if (score >= 1) {
    dp = 800;
  } else if (score <= 0) {
    dp = -800;
  } else {
    dp = Math.max(-800, Math.min(800, 400 * Math.log10(score / (1 - score))));
  }

  return Math.round(stat.avgElo + dp);
}

export const OpeningExplorerStrip: React.FC<OpeningExplorerStripProps> = ({
  lang,
  fen,
  moveStats,
  sources,
  selectedSource,
  minElo,
  onChangeSource,
  onChangeMinElo,
  onPlayMoveSan,
  loading = false,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const sideToMove = useMemo(() => getTurnFromFen(fen), [fen]);

  const activeSourceObj = useMemo(
    () => sources.find((s) => s.id === selectedSource || s.name === selectedSource),
    [sources, selectedSource]
  );

  const activeSourceLabel =
    !selectedSource || selectedSource === 'all'
      ? t(lang, 'openingExplorerAllSources')
      : activeSourceObj?.name ?? selectedSource;

  const eloChipLabel =
    minElo > 0 ? `Elo >= ${minElo}` : t(lang, 'openingExplorerAllElo');

  const filterChipText = `${activeSourceLabel} | ${eloChipLabel}`;

  const eloOptions = useMemo(() => {
    const base: number[] = [...STANDARD_ELO_THRESHOLDS];
    if (minElo > 0 && !base.includes(minElo)) {
      base.push(minElo);
      base.sort((a, b) => a - b);
    }
    return base;
  }, [minElo]);

  const locale = lang === 'nl' ? 'nl-NL' : 'en-US';

  return (
    <section
      data-testid="opening-explorer-strip"
      aria-label={t(lang, 'openingExplorerTitle')}
      className="shrink-0 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-2 text-[11px]"
    >
      {/* Header & Active Filter Chip */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          className="flex items-center gap-1 text-[11px] font-semibold text-[var(--sh-text-primary)] hover:text-[var(--sh-accent,#C99A5B)]"
        >
          {collapsed ? (
            <ChevronRight className="h-3.5 w-3.5 text-[var(--sh-text-muted)]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[var(--sh-text-muted)]" />
          )}
          <Compass className="h-3.5 w-3.5 text-[var(--sh-accent,#C99A5B)]" />
          <span>{t(lang, 'openingExplorerTitle')}</span>
        </button>

        <span
          data-testid="opening-explorer-filter-chip"
          className="inline-flex items-center rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sh-accent-text,#E8BF84)]"
        >
          {filterChipText}
        </span>
      </div>

      {!collapsed && (
        <div className="mt-1.5 space-y-1.5">
          {/* Source + Min Elo Selectors */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              data-testid="opening-explorer-source-select"
              aria-label={t(lang, 'openingExplorerAllSources')}
              value={selectedSource === 'all' || !selectedSource ? 'all' : activeSourceObj?.id ?? selectedSource}
              onChange={(e) => onChangeSource(e.target.value)}
              className="min-w-[110px] flex-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-1 text-[10.5px] text-[var(--sh-text-primary)] focus:border-[var(--sh-accent,#C99A5B)] focus:outline-none"
            >
              <option value="all">{t(lang, 'openingExplorerAllSources')}</option>
              {sources.map((src) => (
                <option key={src.id} value={src.id}>
                  {src.name}
                </option>
              ))}
            </select>

            <select
              data-testid="opening-explorer-elo-select"
              aria-label={t(lang, 'openingExplorerAllElo')}
              value={minElo}
              onChange={(e) => onChangeMinElo(Number(e.target.value))}
              className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-1 font-mono text-[10.5px] text-[var(--sh-text-primary)] focus:border-[var(--sh-accent,#C99A5B)] focus:outline-none"
            >
              {eloOptions.map((elo) => (
                <option key={elo} value={elo}>
                  {elo === 0 ? t(lang, 'openingExplorerAllElo') : `${elo}+`}
                </option>
              ))}
            </select>
          </div>

          {/* Tabular Explorer Rows */}
          {moveStats.length === 0 ? (
            <div className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-2.5 py-2 text-[11px] text-[var(--sh-text-muted)]">
              {loading ? '...' : t(lang, 'openingExplorerEmpty')}
            </div>
          ) : (
            <div className="max-h-[190px] overflow-x-auto overflow-y-auto rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)]">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 z-10 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[10px] text-[var(--sh-text-muted)]">
                  <tr>
                    <th className="px-2 py-1">{t(lang, 'colMove')}</th>
                    <th className="px-1.5 py-1 text-right font-mono">N</th>
                    <th className="min-w-[68px] px-2 py-1">W/D/L%</th>
                    <th className="px-1.5 py-1 text-right">{t(lang, 'openingExplorerPerf')}</th>
                    <th className="px-1.5 py-1 text-right">{t(lang, 'openingExplorerAvgElo')}</th>
                    <th className="px-2 py-1 text-right">{t(lang, 'openingExplorerLastYear')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sh-border-subtle)] font-mono tabular-nums">
                  {moveStats.map((st) => {
                    const total = Math.max(1, st.games);
                    const wPct = Math.round((st.whiteWins / total) * 100);
                    const dPct = Math.round((st.draws / total) * 100);
                    const bPct = Math.max(0, 100 - wPct - dPct);
                    const isLowSample = st.games < 10;
                    const perf = computePerformanceElo(st, sideToMove);

                    return (
                      <tr
                        key={st.san}
                        tabIndex={0}
                        data-testid={`opening-explorer-row-${st.san}`}
                        data-low-sample={isLowSample ? 'true' : 'false'}
                        title={
                          isLowSample
                            ? `${t(lang, 'openingExplorerLowSample')} · W ${wPct}% / D ${dPct}% / L ${bPct}%`
                            : `W ${wPct}% / D ${dPct}% / L ${bPct}%`
                        }
                        onClick={() => onPlayMoveSan(st.san)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onPlayMoveSan(st.san);
                          }
                        }}
                        className={`cursor-pointer transition hover:bg-[var(--sh-bg-elevated)] focus:bg-[var(--sh-bg-elevated)] focus:outline-none ${
                          isLowSample ? 'opacity-50' : ''
                        }`}
                      >
                        <td className="px-2 py-1 font-semibold text-[var(--sh-text-primary)]">
                          {st.san}
                        </td>
                        <td className="px-1.5 py-1 text-right text-[var(--sh-text-secondary)]">
                          {st.games.toLocaleString(locale)}
                          {isLowSample && (
                            <span
                              data-testid={`opening-explorer-low-sample-${st.san}`}
                              title={t(lang, 'openingExplorerLowSample')}
                              className="ml-0.5 text-[9px] text-[var(--sh-status-warning,#E5B879)]"
                            >
                              *
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-1">
                          <div
                            className="flex h-2.5 w-full overflow-hidden rounded-sm border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)]"
                            aria-label={`W ${wPct}% D ${dPct}% L ${bPct}%`}
                          >
                            {wPct > 0 && (
                              <div
                                style={{ width: `${wPct}%` }}
                                className="bg-[#EAE2D6]"
                                title={`${t(lang, 'white')}: ${wPct}%`}
                              />
                            )}
                            {dPct > 0 && (
                              <div
                                style={{ width: `${dPct}%` }}
                                className="bg-[#7D766D]"
                                title={`${t(lang, 'draw')}: ${dPct}%`}
                              />
                            )}
                            {bPct > 0 && (
                              <div
                                style={{ width: `${bPct}%` }}
                                className="bg-[#272420]"
                                title={`${t(lang, 'black')}: ${bPct}%`}
                              />
                            )}
                          </div>
                        </td>
                        <td className="px-1.5 py-1 text-right text-[var(--sh-accent-text,#E8BF84)]">
                          {perf ?? '—'}
                        </td>
                        <td className="px-1.5 py-1 text-right text-[var(--sh-text-muted)]">
                          {st.avgElo ?? '—'}
                        </td>
                        <td className="px-2 py-1 text-right text-[var(--sh-text-muted)]">
                          {st.lastYear ?? '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
