import {
  Activity,
  AlertTriangle,
  Clock,
  GitBranch,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import {
  DEFAULT_BROADCAST_ANALYSIS_CONFIG,
  type BroadcastAnalysisConfig,
  type BroadcastAnalysisReport,
  type BroadcastPresetId,
  type TimeTroubleRiskLevel,
} from '../core/broadcastAnalysis';
import { t } from '../core/i18n';
import type { BoardArrow, EngineConfig, LanguageId } from '../types/chess';
import { Button } from './ui/Button';

interface BroadcastAnalysisModalProps {
  lang: LanguageId;
  engines: EngineConfig[];
  totalMoves: number;
  isRunning: boolean;
  progress: { completed: number; total: number } | null;
  report: BroadcastAnalysisReport | null;
  onStart: (config: BroadcastAnalysisConfig) => void;
  onCancel: () => void;
  onJumpToNode: (nodeId: string) => void;
  onShowRefutationArrows?: (payload: {
    nodeId: string;
    fen: string;
    arrows: BoardArrow[];
    kind: 'refutation' | 'better-line';
  }) => void;
  onStartFirstYourPlan?: (report: BroadcastAnalysisReport) => void;
  onClose: () => void;
}

const PRESET_MS: Record<Exclude<BroadcastPresetId, 'custom'>, number> = {
  fast: 200,
  standard: 600,
  deep: 1500,
};

const RISK_DOT_COLOR: Record<TimeTroubleRiskLevel, string> = {
  critical: 'var(--sh-status-danger)',
  high: 'var(--sh-status-warning)',
  moderate: 'var(--sh-accent-text, var(--shamata-accent, #C99A5B))',
  low: 'var(--sh-text-muted)',
};

function getRiskLabel(lang: LanguageId, level: TimeTroubleRiskLevel): string {
  switch (level) {
    case 'critical':
      return t(lang, 'broadcastRiskCritical');
    case 'high':
      return t(lang, 'broadcastRiskHigh');
    case 'moderate':
      return t(lang, 'broadcastRiskModerate');
    default:
      return t(lang, 'broadcastRiskLow');
  }
}

export const BroadcastAnalysisModal: React.FC<BroadcastAnalysisModalProps> = ({
  lang,
  engines,
  totalMoves,
  isRunning,
  progress,
  report,
  onStart,
  onCancel,
  onJumpToNode,
  onShowRefutationArrows,
  onStartFirstYourPlan,
  onClose,
}) => {
  const isNl = lang === 'nl';
  const enabledEngines = engines.filter((e) => e.enabled && e.path);
  const [config, setConfig] = useState<BroadcastAnalysisConfig>({
    ...DEFAULT_BROADCAST_ANALYSIS_CONFIG,
    engineId: enabledEngines[0]?.id,
  });
  const [showConfigOverride, setShowConfigOverride] = useState(false);

  const showingReport = Boolean(report && !isRunning && !showConfigOverride);
  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;
  const estRemainingSec =
    progress && progress.total > progress.completed
      ? Math.max(
          1,
          Math.round(((progress.total - progress.completed) * config.movetimeMs) / 1000)
        )
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={isRunning ? undefined : onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isNl ? 'Shamata Broadcast Analyse' : 'Shamata Broadcast Analysis'}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[540px] flex-col overflow-hidden rounded-[6px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)]">
              <Sparkles className="h-4 w-4 text-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--sh-text-primary)]">
                {isNl ? 'Shamata Broadcast Analyse' : 'Shamata Broadcast Analysis'}
              </h2>
              <p className="text-[11px] text-[var(--sh-text-muted)]">
                {isNl
                  ? 'Rijke partij-annotatie met nauwkeurigheid, keerpunten en commentaar'
                  : 'Rich game annotation with accuracy, turning points & commentary'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={isNl ? 'Sluiten' : 'Close'}
            className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[82vh] space-y-4 overflow-y-auto p-4">
          {isRunning ? (
            <div className="space-y-4 py-3">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-[var(--sh-text-primary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))]" />
                  {isNl ? 'Partij wordt geanalyseerd...' : 'Analyzing game...'}
                </span>
                <span className="font-mono tabular-nums text-[var(--sh-accent-text)]">
                  {progress?.completed ?? 0} / {progress?.total ?? totalMoves} ({pct}%)
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--sh-bg-elevated)]">
                <div
                  className="h-full bg-[var(--shamata-accent,#C99A5B)] transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2 text-[11px] text-[var(--sh-text-muted)]">
                  <span>
                    {config.movetimeMs} ms / {isNl ? 'zet' : 'move'}
                  </span>
                  {estRemainingSec > 0 && (
                    <span>
                      · {isNl ? `± ${estRemainingSec}s resterend` : `± ${estRemainingSec}s remaining`}
                    </span>
                  )}
                </div>
                <Button variant="secondary" size="sm" onClick={onCancel}>
                  <Square className="h-3 w-3 text-[var(--sh-text-muted)]" />
                  <span>{isNl ? 'Analyse annuleren' : 'Cancel Analysis'}</span>
                </Button>
              </div>
            </div>
          ) : showingReport && report ? (
            <div className="space-y-4">
              {/* Accuracy & ACPL Strip */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3">
                  <div className="text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                    {isNl ? 'Wit' : 'White'}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-bold tabular-nums text-[var(--sh-text-primary)]">
                      {report.whiteAccuracy}%
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--sh-text-muted)]">
                      {report.whiteAcpl} ACPL
                    </span>
                  </div>
                </div>
                <div className="rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3">
                  <div className="text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                    {isNl ? 'Zwart' : 'Black'}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-bold tabular-nums text-[var(--sh-text-primary)]">
                      {report.blackAccuracy}%
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--sh-text-muted)]">
                      {report.blackAcpl} ACPL
                    </span>
                  </div>
                </div>
              </div>

              {/* Classification Counts (Calm Typographic Hierarchy) */}
              <div className="grid grid-cols-5 gap-1.5 text-center">
                {[
                  {
                    label: isNl ? 'Beste' : 'Best',
                    val: report.counts.best,
                    cls: 'text-[var(--sh-text-primary)]',
                  },
                  {
                    label: isNl ? 'Goed' : 'Good',
                    val: report.counts.good,
                    cls: 'text-[var(--sh-text-secondary)]',
                  },
                  {
                    label: isNl ? 'Onnauw.' : 'Inacc.',
                    val: report.counts.inaccuracy,
                    cls: 'text-[var(--sh-text-secondary)]',
                  },
                  {
                    label: isNl ? 'Fout' : 'Mistake',
                    val: report.counts.mistake,
                    cls: 'text-[var(--sh-accent-text)]',
                  },
                  {
                    label: isNl ? 'Blunder' : 'Blunder',
                    val: report.counts.blunder,
                    cls:
                      report.counts.blunder > 0
                        ? 'text-[var(--sh-status-danger)]'
                        : 'text-[var(--sh-text-muted)]',
                  },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] py-2"
                  >
                    <div className={`font-mono text-sm font-bold tabular-nums ${c.cls}`}>
                      {c.val}
                    </div>
                    <div className="text-[9.5px] text-[var(--sh-text-muted)]">{c.label}</div>
                  </div>
                ))}
              </div>

              {/* Narrative Summary */}
              <div className="rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-2.5 text-xs leading-relaxed text-[var(--sh-text-secondary)]">
                <span className="mr-1.5 inline-flex items-center gap-1 font-semibold text-[var(--sh-accent-text)]">
                  <Activity className="h-3.5 w-3.5" />
                  Broadcast:
                </span>
                {report.summaryText}
              </div>

              {/* Time-Trouble Risk ([%clk] × Sharpness) */}
              <div
                data-testid="broadcast-time-trouble-section"
                className="space-y-2 rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                    <Clock className="h-3.5 w-3.5 text-[var(--sh-accent-text)]" />
                    <span>{t(lang, 'broadcastTimeTroubleTitle')}</span>
                  </div>
                  {report.hasClockData && report.peakTimeTroubleRisk && (
                    <span
                      data-testid="broadcast-peak-risk-badge"
                      className="inline-flex items-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 font-mono text-[10.5px] font-medium tabular-nums text-[var(--sh-text-secondary)]"
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: RISK_DOT_COLOR[report.peakTimeTroubleRisk.riskLevel],
                        }}
                      />
                      <span className="font-semibold text-[var(--sh-text-primary)]">
                        {getRiskLabel(lang, report.peakTimeTroubleRisk.riskLevel)}
                      </span>
                      <span>·</span>
                      <span>{report.peakTimeTroubleRisk.clockText}</span>
                      <span>·</span>
                      <span>
                        {t(lang, 'broadcastSharpnessLabel')}{' '}
                        {report.peakTimeTroubleRisk.sharpnessScore}/100
                      </span>
                      <span>·</span>
                      <span>
                        {t(lang, 'broadcastRiskLabel')} {report.peakTimeTroubleRisk.riskScore}/100
                      </span>
                    </span>
                  )}
                </div>

                {!report.hasClockData ? (
                  <p className="text-[11px] text-[var(--sh-text-muted)]">
                    {t(lang, 'broadcastNoClockDataNote')}
                  </p>
                ) : report.timeTroubleRisks.length === 0 ? (
                  <p className="text-[11px] text-[var(--sh-text-muted)]">
                    {t(lang, 'broadcastNoHighTimeRiskNote')}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {report.timeTroubleRisks.map((item) => (
                      <button
                        key={`risk-${item.nodeId}`}
                        type="button"
                        onClick={() => {
                          onJumpToNode(item.nodeId);
                          onClose();
                        }}
                        className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5 text-left text-xs transition hover:border-[var(--sh-border-strong)] hover:bg-[var(--sh-bg-elevated)]"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--sh-text-secondary)]">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: RISK_DOT_COLOR[item.riskLevel] }}
                            />
                            <span>{getRiskLabel(lang, item.riskLevel)}</span>
                          </span>
                          <span className="font-mono font-semibold text-[var(--sh-text-primary)]">
                            {item.moveNumber}.{item.color === 'b' ? '..' : ''} {item.san}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-[var(--sh-accent-text)]">
                            {item.clockText}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 font-mono text-[10.5px] tabular-nums text-[var(--sh-text-muted)]">
                          <span>
                            {t(lang, 'broadcastSharpnessLabel')} {item.sharpnessScore}/100
                          </span>
                          <span className="text-[var(--sh-text-primary)]">
                            {t(lang, 'broadcastRiskLabel')} {item.riskScore}/100
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Top 3 Clickable Turning Points + "Why not X?" Refutation Arrows */}
              {report.turningPoints.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                      {isNl ? 'Top keerpunten (klik om te springen)' : 'Top Turning Points (click to jump)'}
                    </div>
                    {onStartFirstYourPlan && (
                      <Button
                        variant="secondary"
                        size="xs"
                        data-testid="broadcast-start-first-plan-btn"
                        onClick={() => {
                          onStartFirstYourPlan(report);
                          onClose();
                        }}
                      >
                        <span>{t(lang, 'firstPlanStartBtn')}</span>
                      </Button>
                    )}
                  </div>
                  {report.turningPoints.map((tp) => {
                    const primaryPreview = tp.refutation?.arrows.length
                      ? tp.refutation
                      : tp.betterLine?.arrows.length
                        ? tp.betterLine
                        : undefined;
                    const showSeparateBestBtn = Boolean(
                      tp.refutation?.arrows.length && tp.betterLine?.arrows.length
                    );

                    const primaryKindLabel = tp.refutation
                      ? t(lang, 'broadcastRefutationLabel')
                      : t(lang, 'broadcastBestLineLabel');

                    return (
                      <div
                        key={tp.nodeId}
                        className="rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] transition hover:border-[var(--sh-border-strong)]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToNode(tp.nodeId);
                            onClose();
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-[var(--sh-bg-elevated)]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <AlertTriangle
                              className={`h-3.5 w-3.5 shrink-0 ${
                                tp.classification === 'blunder'
                                  ? 'text-[var(--sh-status-danger)]'
                                  : 'text-[var(--sh-accent-text)]'
                              }`}
                            />
                            <span className="truncate text-[var(--sh-text-primary)]">
                              {tp.headline}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--sh-text-muted)]">
                            -{tp.lossCp} cp
                          </span>
                        </button>

                        {primaryPreview && (
                          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--sh-border-subtle)] px-3 py-1.5">
                            <Button
                              variant="secondary"
                              size="xs"
                              statusDot={tp.refutation ? 'danger' : 'accent'}
                              data-testid={`why-not-${tp.nodeId}`}
                              onClick={() => {
                                const targetNodeId = tp.refutation
                                  ? tp.nodeId
                                  : (tp.beforeNodeId ?? tp.nodeId);
                                if (onShowRefutationArrows) {
                                  onShowRefutationArrows({
                                    nodeId: targetNodeId,
                                    fen: primaryPreview.fen,
                                    arrows: primaryPreview.arrows,
                                    kind: tp.refutation ? 'refutation' : 'better-line',
                                  });
                                } else {
                                  onJumpToNode(targetNodeId);
                                }
                                onClose();
                              }}
                              title={primaryKindLabel}
                            >
                              <GitBranch className="h-3 w-3 text-[var(--sh-text-secondary)]" />
                              <span>
                                {t(lang, 'broadcastWhyNotPrefix')} {tp.san}?
                              </span>
                              <span className="text-[var(--sh-text-muted)]">
                                ({primaryKindLabel})
                              </span>
                            </Button>

                            {showSeparateBestBtn && tp.betterLine && (
                              <Button
                                variant="secondary"
                                size="xs"
                                statusDot="accent"
                                data-testid={`best-line-${tp.nodeId}`}
                                onClick={() => {
                                  const targetNodeId = tp.beforeNodeId ?? tp.nodeId;
                                  if (onShowRefutationArrows) {
                                    onShowRefutationArrows({
                                      nodeId: targetNodeId,
                                      fen: tp.betterLine!.fen,
                                      arrows: tp.betterLine!.arrows,
                                      kind: 'better-line',
                                    });
                                  } else {
                                    onJumpToNode(targetNodeId);
                                  }
                                  onClose();
                                }}
                              >
                                <span>
                                  {t(lang, 'broadcastBestLineLabel')}:{' '}
                                  {tp.betterMoveSan ?? tp.betterLine.sanMoves[0]}
                                </span>
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowConfigOverride(true)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isNl ? 'Opnieuw instellen' : 'Reconfigure'}</span>
                </Button>
                <Button variant="primary" size="sm" onClick={onClose}>
                  {isNl ? 'Gereed' : 'Done'}
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Depth / Speed Presets */}
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                  {isNl ? 'Analysediepte / Snelheid' : 'Analysis Depth / Speed'}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'fast', label: isNl ? 'Snel' : 'Fast', sub: '200 ms' },
                      { id: 'standard', label: isNl ? 'Standaard' : 'Standard', sub: '600 ms' },
                      { id: 'deep', label: isNl ? 'Diep / GM' : 'Deep / GM', sub: '1500 ms' },
                      { id: 'custom', label: isNl ? 'Aangepast' : 'Custom', sub: `${config.movetimeMs} ms` },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          preset: p.id,
                          movetimeMs: p.id === 'custom' ? prev.movetimeMs : PRESET_MS[p.id],
                        }))
                      }
                      className={`rounded-[4px] border px-2 py-2 text-center transition ${
                        config.preset === p.id
                          ? 'border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] text-[var(--sh-text-primary)]'
                          : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{p.label}</div>
                      <div className="font-mono text-[9.5px] text-[var(--sh-text-muted)]">{p.sub}</div>
                    </button>
                  ))}
                </div>
                {config.preset === 'custom' && (
                  <label className="mt-2 block space-y-1">
                    <div className="flex justify-between text-[11px] text-[var(--sh-text-secondary)]">
                      <span>{isNl ? 'Tijd per zet' : 'Time per move'}</span>
                      <span className="font-mono text-[var(--sh-accent-text)]">{config.movetimeMs} ms</span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={4000}
                      step={50}
                      value={config.movetimeMs}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, movetimeMs: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </label>
                )}
              </div>

              {/* Engine & Scope */}
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="block text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                    {isNl ? 'Primaire Engine' : 'Primary Engine'}
                  </span>
                  <select
                    value={config.engineId ?? enabledEngines[0]?.id ?? ''}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, engineId: e.target.value }))
                    }
                    className="w-full rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-input)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] outline-none focus:border-[var(--sh-accent-text)]"
                  >
                    {enabledEngines.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="block text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                    {isNl ? 'Kleurfilter' : 'Side Filter'}
                  </span>
                  <select
                    value={config.side}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        side: e.target.value as BroadcastAnalysisConfig['side'],
                      }))
                    }
                    className="w-full rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-input)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] outline-none focus:border-[var(--sh-accent-text)]"
                  >
                    <option value="both">{isNl ? 'Beide kleuren' : 'Both sides'}</option>
                    <option value="w">{isNl ? 'Alleen Wit' : 'White only'}</option>
                    <option value="b">{isNl ? 'Alleen Zwart' : 'Black only'}</option>
                  </select>
                </label>
              </div>

              {/* Annotation Toggles */}
              <div className="space-y-2 rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3 text-xs">
                <div className="text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                  {isNl ? 'Annotatie-opties' : 'Annotation Options'}
                </div>
                {(
                  [
                    {
                      key: 'addBroadcastComments',
                      label: isNl
                        ? 'Shamata Broadcast-commentaar (keerpunt / fout-uitleg)'
                        : 'Shamata Broadcast commentary (turning points & explanations)',
                    },
                    {
                      key: 'addEvalTags',
                      label: isNl ? 'Evaluatiewaarden toevoegen ([+1.25])' : 'Include evaluation tags ([+1.25])',
                    },
                    {
                      key: 'preserveExistingComments',
                      label: isNl
                        ? 'Bestaande eigen commentaren behouden'
                        : 'Preserve existing user comments',
                    },
                  ] as const
                ).map((opt) => (
                  <label key={opt.key} className="flex cursor-pointer items-center gap-2 text-[var(--sh-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={Boolean(config[opt.key])}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, [opt.key]: e.target.checked }))
                      }
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              {/* Transparency: Exact Analysis Pipeline & Active Engine Role */}
              <div className="rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-2 text-[10.5px] leading-relaxed text-[var(--sh-text-muted)]">
                <div className="font-semibold text-[var(--sh-text-secondary)]">
                  {isNl ? 'Wat deze analyse exact uitvoert:' : 'What this analysis executes:'}
                </div>
                <div>
                  {isNl
                    ? '1) Engine-evaluatie per zet → 2) Foutclassificatie & NAG’s → 3) Shamata Broadcast-commentaar → 4) Nauwkeurigheid, ACPL & Top 3 keerpunten.'
                    : '1) Per-move engine evaluation → 2) Classification & NAGs → 3) Shamata Broadcast commentary → 4) Accuracy, ACPL & Top 3 turning points.'}
                </div>
                {enabledEngines.length > 0 && (
                  <div className="mt-1 font-mono text-[10px] text-[var(--sh-accent-text)]">
                    {isNl ? 'Actieve rol:' : 'Active role:'}{' '}
                    {(
                      enabledEngines.find((e) => e.id === config.engineId) ?? enabledEngines[0]
                    ).name}{' '}
                    ({config.movetimeMs} {isNl ? 'ms/zet' : 'ms/move'})
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[var(--sh-text-muted)]">
                  {isNl
                    ? `${totalMoves} ${totalMoves === 1 ? 'zet' : 'zetten'} · Ctrl+Z om alles terug te draaien`
                    : `${totalMoves} ${totalMoves === 1 ? 'ply' : 'plies'} · Ctrl+Z to undo anytime`}
                </span>
                <Button
                  variant="primary"
                  size="md"
                  disabled={enabledEngines.length === 0 || totalMoves <= 1}
                  onClick={() => {
                    setShowConfigOverride(false);
                    onStart(config);
                  }}
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{isNl ? 'Start Analyse' : 'Start Analysis'}</span>
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
