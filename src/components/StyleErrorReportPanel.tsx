import { FileDown, Target } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { t } from '../core/i18n';
import {
  findWeakestDiagnosticDimension,
  type DiagnosticDimensionId,
  type DiagnosticDimensionMetric,
  type ShdbStyleErrorReport,
} from '../core/playerDiagnosticReport';
import type { LanguageId } from '../types/chess';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

export interface StyleErrorReportPanelProps {
  lang: LanguageId;
  report: ShdbStyleErrorReport;
  comparisonReport?: ShdbStyleErrorReport | null;
  onSelectExampleGame?: (gameId: string) => void;
  onGenerate360Drill?: (weakestAxis: DiagnosticDimensionMetric | null) => void;
  onExportScoutingPdf?: () => void;
  exportingPdf?: boolean;
  onImportMoreGames?: () => void;
  onOpenBroadcastAnalysis?: () => void;
}

const DIM_LABEL_KEY: Record<DiagnosticDimensionId, Parameters<typeof t>[1]> = {
  opening: 'diagDimOpening',
  tactics: 'diagDimTactics',
  endgame: 'diagDimEndgame',
  conversion: 'diagDimConversion',
  resourcefulness: 'diagDimResourcefulness',
  time_management: 'diagDimTimeManagement',
};

/**
 * Offline SHDB v3 Style & Error Report dataviz (Stephen Few Horizontal Bullet Charts,
 * Wilson 95% whiskers, Empirical Bayes shrinkage, 3-tier sample dimming, Okabe-Ito comparison,
 * 2x2 Practical Risk Signature strips, and 3x2 Phase x Clock monochrome heatmap).
 * Engineered to fit comfortably inside `1280x720` with zero overflow.
 */
export const StyleErrorReportPanel: React.FC<StyleErrorReportPanelProps> = ({
  lang,
  report,
  comparisonReport,
  onSelectExampleGame,
  onGenerate360Drill,
  onExportScoutingPdf,
  exportingPdf = false,
  onImportMoreGames,
  onOpenBroadcastAnalysis,
}) => {
  const [expandedDimId, setExpandedDimId] = useState<DiagnosticDimensionId | null>(null);
  const [compareMode, setCompareMode] = useState<boolean>(false);

  const canCompare = Boolean(comparisonReport && comparisonReport.totalGames > 0);
  const showCompare = canCompare && compareMode;
  const weakestAxis = useMemo(() => findWeakestDiagnosticDimension(report), [report]);
  const hasInsufficientDims = useMemo(
    () => report.dimensions.some((d) => d.confidenceTier === 'insufficient'),
    [report.dimensions]
  );

  const compareById = useMemo(() => {
    const map = new Map<DiagnosticDimensionId, DiagnosticDimensionMetric>();
    if (comparisonReport) {
      for (const d of comparisonReport.dimensions) {
        map.set(d.id, d);
      }
    }
    return map;
  }, [comparisonReport]);

  const riskMetrics: Array<{
    key: string;
    label: string;
    value: number | null;
  }> = [
    {
      key: 'riskAppetite',
      label: t(lang, 'diagRiskAppetite'),
      value: report.riskSignature.riskAppetite,
    },
    {
      key: 'practicalAlignment',
      label: t(lang, 'diagRiskPractical'),
      value: report.riskSignature.practicalAlignment,
    },
    {
      key: 'pressureInflicted',
      label: t(lang, 'diagRiskPressure'),
      value: report.riskSignature.pressureInflicted,
    },
    {
      key: 'clockFragility',
      label: t(lang, 'diagRiskClockFragility'),
      value: report.riskSignature.clockFragility,
    },
  ];

  const renderBulletSvg = (dim: DiagnosticDimensionMetric, oppDim?: DiagnosticDimensionMetric) => {
    const clampPct = (pct: number) => Math.max(0, Math.min(100, pct));
    const val = clampPct(dim.shrunkValue ?? 0);
    const peerX = clampPct(dim.peerBenchmark);
    const barColor = showCompare ? '#E69F00' : 'var(--sh-accent-text)';
    const oppVal =
      showCompare && oppDim && oppDim.confidenceTier !== 'insufficient' && oppDim.shrunkValue !== null
        ? clampPct(oppDim.shrunkValue)
        : null;
    const hasCi = dim.ciLower !== null && dim.ciUpper !== null;
    const ciL = hasCi ? clampPct(dim.ciLower!) : 0;
    const ciU = hasCi ? clampPct(dim.ciUpper!) : 0;

    return (
      <div className="relative flex h-[20px] w-full min-w-0 items-center" aria-hidden="true">
        {/* 3 monochrome Stephen Few qualitative bands */}
        <div className="flex h-[14px] w-full overflow-hidden rounded-[2px]">
          <div className="h-full w-[45%] bg-[var(--sh-border-subtle)] opacity-55" />
          <div className="h-full w-[30%] bg-[var(--sh-bg-elevated)] opacity-85" />
          <div className="h-full w-[25%] bg-[var(--sh-bg-subtle)] opacity-95" />
        </div>

        {/* Main value bar (full solid bar = primary/You) */}
        <div
          className="pointer-events-none absolute top-1/2 left-0 h-[7px] -translate-y-1/2 rounded-[1.5px]"
          style={{ width: `${val}%`, backgroundColor: barColor }}
        />

        {/* Wilson 95% confidence whisker (or IQR) — crisp pixel caps, zero SVG distortion */}
        {hasCi && (
          <div
            className="pointer-events-none absolute top-1/2 h-[8px] -translate-y-1/2"
            style={{ left: `${ciL}%`, width: `${Math.max(0.5, ciU - ciL)}%` }}
          >
            <div className="absolute top-1/2 right-0 left-0 h-[1.5px] -translate-y-1/2 bg-[var(--sh-text-secondary)]" />
            <div className="absolute top-0 bottom-0 left-0 w-[1.5px] bg-[var(--sh-text-secondary)]" />
            <div className="absolute top-0 right-0 bottom-0 w-[1.5px] bg-[var(--sh-text-secondary)]" />
          </div>
        )}

        {/* 2px peer benchmark tick */}
        <div
          className="pointer-events-none absolute top-[1px] bottom-[1px] w-[2px] -translate-x-1/2 bg-[var(--sh-text-primary)]"
          style={{ left: `${peerX}%` }}
        />

        {/* Okabe-Ito redundant shape marker (non-stretched 11x11 open diamond = Opponent) */}
        {oppVal !== null && (
          <svg
            width="11"
            height="11"
            viewBox="0 0 11 11"
            className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${oppVal}%` }}
            aria-hidden="true"
          >
            <polygon
              points="5.5,1 10,5.5 5.5,10 1,5.5"
              fill="var(--sh-bg-panel)"
              stroke="#0072B2"
              strokeWidth="1.8"
            />
          </svg>
        )}
      </div>
    );
  };

  const getHeatmapIntensityStyle = (accuracy: number | null): React.CSSProperties => {
    if (accuracy === null) {
      return { backgroundColor: 'var(--sh-bg-subtle)' };
    }
    // Sequential monochrome intensity preserving >= 4.5:1 text contrast on --sh-text-primary
    if (accuracy >= 85) {
      return { backgroundColor: 'var(--sh-bg-elevated)', borderColor: 'var(--sh-border-strong)' };
    }
    if (accuracy >= 70) {
      return { backgroundColor: 'var(--sh-bg-surface)', borderColor: 'var(--sh-border-subtle)' };
    }
    return { backgroundColor: 'var(--sh-bg-subtle)', borderColor: 'var(--sh-border-strong)' };
  };

  return (
    <div
      data-testid="style-error-report-panel"
      className="flex min-w-0 flex-col gap-2 bg-[var(--sh-bg-panel)] p-2 text-xs text-[var(--sh-text-primary)]"
    >
      {/* Header & Sample Strip (compact) */}
      <div className="flex min-h-[26px] flex-wrap items-center justify-between gap-2 border-b border-[var(--sh-border-subtle)] pb-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-xs font-semibold text-[var(--sh-text-primary)]">
            {report.playerName}
          </span>
          <Badge variant="neutral" size="xs" mono>
            N={report.totalGames} · {report.totalMoves} {t(lang, 'diagMovesWord')}
          </Badge>
          {report.peerElo !== null && (
            <Badge variant="subtle" size="xs" mono>
              Peer ~{report.peerElo}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          {canCompare && (
            <button
              type="button"
              data-testid="diagnostic-compare-toggle"
              aria-pressed={showCompare}
              onClick={() => setCompareMode((v) => !v)}
              className={`rounded-[var(--sh-radius-btn,3px)] border px-2 py-0.5 text-[10.5px] font-medium transition ${
                showCompare
                  ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                  : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
              }`}
            >
              {t(lang, 'diagCompareToggle')}
            </button>
          )}
          {showCompare && (
            <div className="flex items-center gap-2 text-[10px] text-[var(--sh-text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <svg width="10" height="8" viewBox="0 0 10 8" aria-hidden="true">
                  <rect x="0" y="1" width="10" height="6" rx="1" fill="#E69F00" />
                </svg>
                {t(lang, 'diagLegendYou')}
              </span>
              <span className="inline-flex items-center gap-1">
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <polygon points="5,1 9,5 5,9 1,5" fill="none" stroke="#0072B2" strokeWidth="1.6" />
                </svg>
                {t(lang, 'diagLegendOpp')}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Section 1 — 6-Axis Stephen Few Horizontal Bullet Matrix */}
      <div className="space-y-1">
        {report.dimensions.map((dim) => {
          const isInsufficient = dim.confidenceTier === 'insufficient';
          const isIndicative = dim.confidenceTier === 'indicative';
          const isExpanded = expandedDimId === dim.id;
          const oppDim = compareById.get(dim.id);

          return (
            <div
              key={dim.id}
              data-testid={`diagnostic-dim-${dim.id}`}
              data-confidence-tier={dim.confidenceTier}
              className={`rounded-[var(--sh-radius-btn,3px)] border ${
                isInsufficient
                  ? 'border-dashed border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)]'
                  : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]'
              }`}
            >
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() =>
                  setExpandedDimId((cur) => (cur === dim.id ? null : dim.id))
                }
                className="flex h-[28px] w-full min-w-0 items-center gap-2 px-2.5 text-left transition hover:bg-[var(--sh-bg-elevated)]"
              >
                <span
                  className={`w-[106px] shrink-0 truncate text-[11px] font-medium ${
                    isInsufficient ? 'text-[var(--sh-text-secondary)]' : 'text-[var(--sh-text-primary)]'
                  }`}
                >
                  {t(lang, DIM_LABEL_KEY[dim.id])}
                </span>

                {isInsufficient ? (
                  <div className="flex min-w-0 flex-1 items-center justify-end pr-0.5">
                    <span className="truncate font-mono text-[10px] tabular-nums text-[var(--sh-text-secondary)]">
                      {t(lang, 'diagInsufficientPrefix')} (n={dim.sampleSize}/{dim.minSampleSize})
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex min-w-0 flex-1 items-center">
                      {renderBulletSvg(dim, oppDim)}
                    </div>

                    <div
                      title={
                        isIndicative
                          ? `${t(lang, 'diagIndicativePrefix')} (n=${dim.sampleSize})`
                          : `n=${dim.sampleSize}`
                      }
                      className="flex w-[86px] shrink-0 items-center justify-end gap-1 whitespace-nowrap font-mono text-[10.5px] tabular-nums text-[var(--sh-text-primary)]"
                    >
                      <span className="font-semibold">
                        {Math.round(dim.shrunkValue ?? 0)}%
                      </span>
                      <span className="text-[10px] text-[var(--sh-text-muted)]">
                        · n={dim.sampleSize}
                        {isIndicative ? '*' : ''}
                      </span>
                    </div>
                  </>
                )}
              </button>

              {isExpanded && dim.exampleGameIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 text-[10.5px]">
                  <span className="text-[var(--sh-text-muted)]">
                    {lang === 'nl' ? 'Voorbeeldpartijen:' : 'Example games:'}
                  </span>
                  {dim.exampleGameIds.map((gid, idx) => (
                    <Button
                      key={gid}
                      variant="ghost"
                      size="xs"
                      onClick={() => onSelectExampleGame?.(gid)}
                      className="font-mono tabular-nums"
                    >
                      #{idx + 1}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Compact empty/insufficient sample recovery CTA */}
      {hasInsufficientDims && (onImportMoreGames || onOpenBroadcastAnalysis) && (
        <div
          data-testid="diagnostic-recovery-strip"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--sh-radius-btn,3px)] border border-dashed border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2.5 py-1 text-[10.5px] text-[var(--sh-text-secondary)]"
        >
          <span className="min-w-0 truncate">
            {lang === 'nl'
              ? 'Meer geanalyseerde partijen nodig om alle 6 assen te vullen.'
              : 'Import or analyze more games to unlock all 6 axes.'}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {onImportMoreGames && (
              <Button variant="secondary" size="xs" onClick={onImportMoreGames}>
                <span>+ PGN DB</span>
              </Button>
            )}
            {onOpenBroadcastAnalysis && (
              <Button variant="secondary" size="xs" onClick={onOpenBroadcastAnalysis}>
                <span>{lang === 'nl' ? 'Analyseer' : 'Analyze'}</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Section 2 — 2x2 Practical Risk Signature Strip Meters */}
      <div className="rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-secondary)] uppercase">
            {t(lang, 'diagRiskSectionTitle')}
          </span>
          <Badge variant="subtle" size="xs" mono>
            {report.riskSignature.analyzedGames}/15 {t(lang, 'diagGamesNeeded')}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {riskMetrics.map((m) => (
            <div key={m.key} className="min-w-0">
              <div className="flex items-center justify-between gap-1 text-[10.5px]">
                <span className="truncate text-[var(--sh-text-secondary)]">{m.label}</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--sh-text-primary)]">
                  {m.value !== null ? `${m.value}` : '—'}
                </span>
              </div>
              <div className="mt-1 h-[6px] w-full overflow-hidden rounded-full bg-[var(--sh-bg-elevated)]">
                {m.value !== null && (
                  <div
                    className="h-full rounded-full bg-[var(--sh-accent-text)] transition-all"
                    style={{ width: `${Math.max(4, Math.min(100, m.value))}%` }}
                  />
                )}
              </div>
            </div>
          ))}
        </div>

        {report.riskSignature.scoutingBullets.length > 0 && (
          <ul className="mt-2 space-y-0.5 border-t border-[var(--sh-border-subtle)] pt-1.5 text-[10.5px] text-[var(--sh-text-secondary)]">
            {report.riskSignature.scoutingBullets.map((b, i) => (
              <li key={i} className="truncate">
                • {b}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Section 3 — 3x2 Phase x Clock Monochrome Heatmap */}
      <div className="rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2">
        <div className="mb-1 text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-secondary)] uppercase">
          {t(lang, 'diagHeatmapTitle')}
        </div>
        <div className="grid grid-cols-[90px_1fr_1fr] gap-1 text-[10.5px]">
          <div />
          <div className="text-center font-medium text-[var(--sh-text-secondary)]">
            {t(lang, 'diagClockNormal')}
          </div>
          <div className="text-center font-medium text-[var(--sh-text-secondary)]">
            {t(lang, 'diagClockTrouble')}
          </div>

          {(['opening', 'middlegame', 'endgame'] as const).map((phase) => {
            const normal = report.phaseClockGrid.find(
              (c) => c.phase === phase && c.clockBucket === 'normal'
            );
            const trouble = report.phaseClockGrid.find(
              (c) => c.phase === phase && c.clockBucket === 'trouble'
            );
            const phaseLabel =
              phase === 'opening'
                ? t(lang, 'diagPhaseOpening')
                : phase === 'middlegame'
                  ? t(lang, 'diagPhaseMiddlegame')
                  : t(lang, 'diagPhaseEndgame');

            return (
              <React.Fragment key={phase}>
                <div className="flex items-center font-medium text-[var(--sh-text-primary)]">
                  {phaseLabel}
                </div>
                {[normal, trouble].map((cell, ci) => (
                  <div
                    key={`${phase}-${ci}`}
                    data-testid={`diagnostic-heatmap-${phase}-${ci === 0 ? 'normal' : 'trouble'}`}
                    style={getHeatmapIntensityStyle(cell?.accuracy ?? null)}
                    className="flex h-[24px] items-center justify-center rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-subtle)] font-mono text-[10.5px] font-semibold tabular-nums text-[var(--sh-text-primary)]"
                  >
                    {cell && cell.accuracy !== null
                      ? `${Math.round(cell.accuracy)}%`
                      : '—'}
                  </div>
                ))}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Footer Action Bar (40px) */}
      <div className="flex min-h-[36px] flex-wrap items-center justify-between gap-2 border-t border-[var(--sh-border-subtle)] pt-2">
        <Button
          variant="primary"
          size="xs"
          data-testid="diagnostic-generate-360-btn"
          onClick={() => onGenerate360Drill?.(weakestAxis)}
        >
          <Target className="h-3.5 w-3.5" />
          <span>{t(lang, 'diagGenerate360Btn')}</span>
        </Button>

        {onExportScoutingPdf && (
          <Button
            variant="secondary"
            size="xs"
            data-testid="diagnostic-export-pdf-btn"
            disabled={exportingPdf}
            onClick={onExportScoutingPdf}
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{t(lang, 'diagExportPdfBtn')}</span>
          </Button>
        )}
      </div>
    </div>
  );
};
