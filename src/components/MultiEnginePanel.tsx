import {
  AlertTriangle,
  Cloud,
  Cpu,
  Eye,
  EyeOff,
  GitBranchPlus,
  Loader2,
  Network,
  Pause,
  Play,
  Radar,
  Settings2,
  Zap,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { uciPvToSan } from '../core/chessRules';
import {
  computeEngineDisagreement,
  computePositionSharpness,
  formatEval,
} from '../core/gmMetrics';
import type { HorizonBranchResult } from '../core/horizonExplorer';
import { t } from '../core/i18n';
import type { StrategicTelemetry } from '../core/positionTelemetry';
import type {
  BoardThemeId,
  CloudEngineConfig,
  EngineConfig,
  EngineLiveState,
  LanguageId,
  PieceSetId,
} from '../types/chess';
import { MiniPreviewBoard } from './MiniPreviewBoard';

export interface MultiEnginePanelProps {
  lang: LanguageId;
  fen: string;
  analysisFen: string;
  isThreatMode: boolean;
  isAnalyzing: boolean;
  blindCalcMode: boolean;
  showXRay: boolean;
  telemetry: StrategicTelemetry | null;
  horizonRunning: boolean;
  horizonStatus: string | null;
  horizonBranches: HorizonBranchResult[];
  horizonAutoInserted?: boolean;
  flipped: boolean;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  engineConfigs: EngineConfig[];
  engineStates: EngineLiveState[];
  cloudEngineConfigs: CloudEngineConfig[];
  cloudEngineStates: EngineLiveState[];
  onToggleAnalysis: () => void;
  onToggleBlindCalc: () => void;
  onToggleEngineEnabled: (engineId: string, isCloud: boolean) => void;
  onRunHorizonExplore: () => void;
  onOpenEngineManager: () => void;
  onInsertPvLine: (uciMoves: string[], engineName: string, evalStr: string) => void;
}

function formatNodesPerSec(nps: number): string {
  if (!nps || nps <= 0) return '0 n/s';
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(2)}M n/s`;
  if (nps >= 1_000) return `${Math.round(nps / 1_000)}k n/s`;
  return `${nps} n/s`;
}

export const MultiEnginePanel: React.FC<MultiEnginePanelProps> = ({
  lang,
  analysisFen,
  isThreatMode,
  isAnalyzing,
  blindCalcMode,
  showXRay,
  telemetry,
  horizonRunning,
  horizonStatus,
  horizonBranches,
  horizonAutoInserted = true,
  flipped,
  pieceSet,
  boardTheme,
  engineConfigs,
  engineStates,
  cloudEngineConfigs,
  cloudEngineStates,
  onToggleAnalysis,
  onToggleBlindCalc,
  onToggleEngineEnabled,
  onRunHorizonExplore,
  onOpenEngineManager,
  onInsertPvLine,
}) => {
  const [hoverPreview, setHoverPreview] = useState<{
    fen: string;
    caption: string;
    x: number;
    y: number;
  } | null>(null);

  const stateById = useMemo(
    () => new Map([...engineStates, ...cloudEngineStates].map((s) => [s.engineId, s])),
    [engineStates, cloudEngineStates]
  );

  const allSources = useMemo(() => {
    const raw = [
      ...engineConfigs.map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        multiPv: c.multiPv,
        enabled: c.enabled,
        isCloud: false,
      })),
      ...cloudEngineConfigs.map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        multiPv: c.multiPv,
        enabled: c.enabled,
        isCloud: true,
      })),
    ];
    return raw.sort((a, b) => Number(b.enabled) - Number(a.enabled));
  }, [engineConfigs, cloudEngineConfigs]);

  const enabledCount = useMemo(
    () => allSources.filter((s) => s.enabled).length,
    [allSources]
  );

  const enrichedStates = useMemo(() => {
    return allSources.map((cfg) => {
      const st = stateById.get(cfg.id);
      if (!st || !cfg.enabled) {
        return {
          config: cfg,
          state: {
            engineId: cfg.id,
            name: cfg.name,
            color: cfg.color,
            status: 'idle' as const,
            fen: analysisFen,
            depth: 0,
            nodes: 0,
            nps: 0,
            lines: [],
          },
          pvDetails: [] as Array<{
            sanMoves: string[];
            previewFens: string[];
            formattedTokens: string[];
          }>,
        };
      }

      const pvDetails = st.lines.map((line) => uciPvToSan(analysisFen, line.uciMoves, 14));
      const enrichedLines = st.lines.map((l, idx) => ({
        ...l,
        sanMoves: pvDetails[idx]?.sanMoves ?? [],
      }));

      return {
        config: cfg,
        state: { ...st, lines: enrichedLines },
        pvDetails,
      };
    });
  }, [allSources, stateById, analysisFen]);

  const primaryLines =
    enrichedStates.find((e) => e.config.enabled && e.state.lines.length > 0)?.state.lines ?? [];
  const sharpness = useMemo(() => computePositionSharpness(primaryLines, lang), [primaryLines, lang]);
  const disagreement = useMemo(
    () =>
      computeEngineDisagreement(
        enrichedStates.filter((e) => e.config.enabled).map((e) => e.state),
        lang
      ),
    [enrichedStates, lang]
  );

  return (
    <div className="relative flex h-full w-full flex-col bg-sh-panel text-sh-primary">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sh-border-subtle bg-[#1A1917] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleAnalysis}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
              isAnalyzing
                ? 'bg-[#C99A5B] text-[#161514] shadow-sm'
                : 'border border-sh-border-strong bg-[#252320] text-[#D8D1C7] hover:border-[#C99A5B]/60'
            }`}
          >
            {isAnalyzing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isAnalyzing ? t(lang, 'pause') : t(lang, 'start')}</span>
          </button>

          <button
            onClick={onRunHorizonExplore}
            disabled={engineConfigs.length === 0}
            className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--sh-text-primary)] transition hover:border-[var(--sh-accent-text)] disabled:opacity-45"
          >
            {horizonRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--sh-accent-text)]" />
            ) : (
              <Network className="h-3.5 w-3.5 text-[var(--sh-accent-text)]" />
            )}
            <span>Horizon Minimax</span>
          </button>

          {isThreatMode && (
            <span className="inline-flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--sh-text-secondary)]">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: 'var(--sh-status-danger)' }}
              />
              <span>{t(lang, 'threatBadge')}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {!blindCalcMode && primaryLines.length > 0 && (
            <div
              title={sharpness.summary}
              className="flex items-center gap-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--sh-text-secondary)]"
            >
              <Zap className="h-3 w-3 text-[var(--sh-accent-text)]" />
              <span>{sharpness.label}</span>
              <span className="font-mono text-[10px] tabular-nums text-[var(--sh-text-muted)]">
                {sharpness.score}
              </span>
            </div>
          )}

          <button
            onClick={onOpenEngineManager}
            className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--sh-text-primary)] transition hover:border-[var(--sh-accent-text)]"
          >
            <Settings2 className="h-3.5 w-3.5 text-[var(--sh-accent-text)]" />
            <span>
              {t(lang, 'manageBtn')} ({enabledCount})
            </span>
          </button>
        </div>
      </div>

      {/* Horizon Progress Banner */}
      {horizonRunning && horizonStatus && (
        <div className="flex items-center gap-2 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-1.5 text-[11.5px] text-[var(--sh-text-secondary)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--sh-accent-text)]" />
          <span>{horizonStatus}</span>
        </div>
      )}

      {/* Multi-Engine Disagreement Banner */}
      {!blindCalcMode && disagreement.hasDisagreement && (
        <div
          data-testid="engine-disagreement-banner"
          className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-2 text-[11.5px] text-[var(--sh-text-primary)]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--sh-accent-text)]" />
            <span className="font-medium text-[var(--sh-accent-text)]">
              {t(lang, 'disagreementLabel')}
            </span>
            <span className="text-[var(--sh-text-secondary)]">{disagreement.summary}</span>
          </div>
          {disagreement.reasoning && (
            <p className="mt-1 pl-5.5 text-[11px] leading-snug text-[var(--sh-text-muted)]">
              {disagreement.reasoning}
            </p>
          )}
        </div>
      )}

      {/* Main Content Area */}
      <div className="relative flex-1 space-y-2.5 overflow-y-auto p-2.5">
        {showXRay && telemetry && (
          <div className="rounded-lg border border-[#6FA3B8]/40 bg-[#181D20] p-2.5 text-xs">
            <div className="mb-1.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-[#9FD0E4]">
                <Radar className="h-3.5 w-3.5" />
                <span>{t(lang, 'xrayTelemetryTitle')}</span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[10.5px] tabular-nums text-[#B5C6CE]">
                <span>
                  {t(lang, 'centerLabel')} {telemetry.centerControl.white}:
                  {telemetry.centerControl.black}
                </span>
                <span>
                  {t(lang, 'spaceLabel')} {telemetry.spaceAdvantage.white}:
                  {telemetry.spaceAdvantage.black}
                </span>
              </div>
            </div>
            {telemetry.insights.length > 0 ? (
              <ul className="space-y-0.5 text-[11px] text-[#D2DCE0]">
                {telemetry.insights.slice(0, 5).map((ins, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#6FA3B8]" />
                    <span>{ins}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-[#9FB3BC]">{t(lang, 'symmetricalPosition')}</p>
            )}
          </div>
        )}

        {!blindCalcMode && horizonBranches.length > 0 && (
          <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2.5 text-xs">
            <div className="mb-1.5 flex items-center justify-between">
              <button
                onClick={onRunHorizonExplore}
                className="flex items-center gap-1.5 font-semibold text-[var(--sh-accent-text)] hover:underline"
              >
                <Network className="h-3.5 w-3.5" />
                <span>{t(lang, 'horizonSummaryTitle')}</span>
              </button>
              {horizonAutoInserted && (
                <span className="text-[10px] text-[var(--sh-text-muted)]">
                  {t(lang, 'addedToTree')}
                </span>
              )}
            </div>
            <div className="space-y-1">
              {horizonBranches.map((br) => (
                <div
                  key={br.candidateUci}
                  onClick={onRunHorizonExplore}
                  className="flex cursor-pointer items-center justify-between rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2 py-1 font-mono text-[11px] tabular-nums transition hover:border-[var(--sh-border-strong)] hover:bg-[var(--sh-bg-elevated)]"
                >
                  <span className="truncate pr-2 text-[var(--sh-text-primary)]">
                    <strong>{br.candidateSan}</strong>
                    {br.bestReplySan && (
                      <span className="ml-1.5 text-[var(--sh-text-muted)]">
                        {t(lang, 'againstReply')} {br.bestReplySan}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-semibold text-[var(--sh-accent-text)]">
                    {formatEval(br.minimaxCp, br.minimaxMate)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {blindCalcMode ? (
          <div className="flex h-52 flex-col items-center justify-center rounded-lg border border-dashed border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] p-6 text-center">
            <EyeOff className="mb-2.5 h-7 w-7 text-[var(--sh-accent-text)]" />
            <div className="text-sm font-semibold text-[var(--sh-text-primary)]">
              {t(lang, 'blindCalcTitle')}
            </div>
            <p className="mt-1 max-w-xs text-xs text-[var(--sh-text-muted)]">
              {t(lang, 'blindCalcDesc')}
            </p>
            <button
              onClick={onToggleBlindCalc}
              className="mt-3.5 flex items-center gap-1.5 rounded-md border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--sh-text-primary)] hover:bg-[var(--sh-primary-bg-hover)]"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{t(lang, 'revealEngineVerdict')}</span>
            </button>
          </div>
        ) : enrichedStates.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-[var(--sh-border-strong)] p-6 text-center">
            <Cpu className="mb-2 h-7 w-7 text-[var(--sh-text-muted)]" />
            <p className="text-sm font-medium text-[var(--sh-text-primary)]">
              {t(lang, 'noActiveEngineTitle')}
            </p>
            <p className="mt-1 max-w-xs text-xs text-[var(--sh-text-muted)]">
              {t(lang, 'noActiveEngineDesc')}
            </p>
            <button
              onClick={onOpenEngineManager}
              className="mt-3 rounded border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--sh-text-primary)] hover:bg-[var(--sh-primary-bg-hover)]"
            >
              {t(lang, 'manageBtn')}
            </button>
          </div>
        ) : (
          enrichedStates.map(({ config, state, pvDetails }) => {
            const topLine = state.lines[0];
            const wdl = topLine?.wdl;

            return (
              <div
                key={config.id}
                className={`overflow-hidden rounded-lg border bg-sh-surface shadow-sm transition ${
                  config.enabled
                    ? 'border-sh-border-subtle'
                    : 'border-[#272421] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between border-b border-[#262320] bg-[#201E1C] px-3 py-1.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: config.enabled ? config.color : '#5C564E',
                      }}
                    />
                    {config.isCloud && <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--sh-text-secondary)]" />}
                    <span className="truncate text-[12.5px] font-semibold text-sh-primary">
                      {!config.isCloud && state.detectedName
                        ? state.detectedName
                        : config.name === 'shamata'
                          ? 'Shamata'
                          : config.name}
                    </span>
                    {config.enabled && state.status === 'analyzing' && (
                      <span
                        title={lang === 'nl' ? 'Live analyse' : 'Live analysis'}
                        className="inline-flex shrink-0 items-center gap-1 rounded bg-[#C99A5B]/15 px-1.5 py-0.5 font-sans text-[9px] font-bold tracking-wider text-[#EBC288] uppercase"
                      >
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#C99A5B]" />
                        LIVE
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] tabular-nums text-sh-muted">
                    {config.enabled ? (
                      <>
                        <span>d{state.depth || 0}</span>
                        <span>
                          {config.isCloud
                            ? state.nodes > 0
                              ? `${Math.round(state.nodes / 1000)}k nodes`
                              : 'Cloud'
                            : formatNodesPerSec(state.nps)}
                        </span>
                      </>
                    ) : null}

                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.enabled}
                      onClick={() => onToggleEngineEnabled(config.id, config.isCloud)}
                      title={
                        config.enabled
                          ? lang === 'nl'
                            ? `Zet ${config.name} uit`
                            : `Turn off ${config.name}`
                          : lang === 'nl'
                            ? `Zet ${config.name} aan`
                            : `Turn on ${config.name}`
                      }
                      className={`inline-flex h-5 shrink-0 cursor-pointer items-center gap-1.5 rounded-[2px] border px-2 font-mono text-[10px] font-semibold tracking-wider uppercase transition ${
                        config.enabled
                          ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                          : 'border-[var(--sh-border-subtle)] bg-transparent text-[var(--sh-text-muted)] hover:border-[var(--sh-border-strong)] hover:text-[var(--sh-text-secondary)]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-[1px] ${
                          config.enabled
                            ? 'bg-[var(--sh-accent-text,#9A6C2B)]'
                            : 'border border-current bg-transparent opacity-55'
                        }`}
                      />
                      <span>{config.enabled ? (lang === 'nl' ? 'Aan' : 'On') : lang === 'nl' ? 'Uit' : 'Off'}</span>
                    </button>
                  </div>
                </div>

                {!config.enabled ? null : (
                  <>
                {state.status === 'error' && state.error && (
                  <div className="bg-[#311B1A] px-3 py-1.5 text-[11px] text-[#F2A29D]">
                    {state.error}
                  </div>
                )}

                {wdl && (
                  <div className="border-b border-[#25221F] px-3 py-1.5">
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px] tabular-nums text-sh-muted">
                      <span>
                        {t(lang, 'white')} {(wdl[0] / 10).toFixed(1)}%
                      </span>
                      <span>
                        {t(lang, 'draw')} {(wdl[1] / 10).toFixed(1)}%
                      </span>
                      <span>
                        {t(lang, 'black')} {(wdl[2] / 10).toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex h-1.5 w-full overflow-hidden rounded-full border border-[#5C554C]/50 bg-[#2A2724]">
                      <div
                        style={{ width: `${wdl[0] / 10}%` }}
                        className="border-r border-[#8E877E]/60 bg-[#F5F2EC] transition-all duration-300"
                      />
                      <div
                        style={{ width: `${wdl[1] / 10}%` }}
                        className="bg-[#7D766D] transition-all duration-300"
                      />
                      <div
                        style={{ width: `${wdl[2] / 10}%` }}
                        className="bg-[#2F2B26] transition-all duration-300"
                      />
                    </div>
                  </div>
                )}

                <div className="divide-y divide-[#23201D]">
                  {state.lines.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-[#7E776E]">
                      {isAnalyzing ? t(lang, 'computingPosition') : t(lang, 'analysisPausedHint')}
                    </div>
                  ) : (
                    state.lines.map((line, lineIdx) => {
                      const detail = pvDetails[lineIdx];
                      const evalLabel = formatEval(line.scoreCp, line.scoreMate);
                      const isPositive =
                        (line.scoreMate !== null && line.scoreMate > 0) ||
                        (line.scoreCp !== null && line.scoreCp >= 20);
                      const isNegative =
                        (line.scoreMate !== null && line.scoreMate < 0) ||
                        (line.scoreCp !== null && line.scoreCp <= -20);

                      return (
                        <div
                          key={line.multipv}
                          className="group flex items-start gap-2 px-2.5 py-1.5 transition hover:bg-[#211F1C]"
                        >
                          <span
                            className={`mt-0.5 inline-block w-[54px] shrink-0 rounded px-1.5 py-0.5 text-center font-mono text-[11.5px] font-semibold tabular-nums ${
                              isPositive
                                ? 'bg-[#E5DDD0] text-[#191715]'
                                : isNegative
                                  ? 'border border-[#3D3731] bg-sh-elevated text-[#E5DDD0]'
                                  : 'bg-[#2C2925] text-sh-secondary'
                            }`}
                          >
                            {evalLabel}
                          </span>

                          <div className="min-w-0 flex-1 font-mono text-[11.5px] leading-relaxed text-[#D8D1C7]">
                            {detail?.formattedTokens.map((tok, tokIdx) => (
                              <button
                                key={`${line.multipv}-${tokIdx}`}
                                onClick={() =>
                                  onInsertPvLine(
                                    line.uciMoves.slice(0, tokIdx + 1),
                                    config.name,
                                    evalLabel
                                  )
                                }
                                onMouseEnter={(e) => {
                                  const pFen = detail.previewFens[tokIdx];
                                  if (pFen) {
                                    setHoverPreview({
                                      fen: pFen,
                                      caption: `${tok} (${evalLabel})`,
                                      x: e.clientX,
                                      y: e.clientY,
                                    });
                                  }
                                }}
                                onMouseLeave={() => setHoverPreview(null)}
                                className={`mr-1.5 inline-block rounded px-0.5 transition hover:bg-[#C99A5B]/25 hover:text-[#F5EFE6] ${
                                  tokIdx === 0
                                    ? 'font-semibold text-sh-primary'
                                    : 'text-sh-secondary'
                                }`}
                              >
                                {tok}
                              </button>
                            ))}
                          </div>

                          <button
                            onClick={() =>
                              onInsertPvLine(line.uciMoves.slice(0, 8), config.name, evalLabel)
                            }
                            title={t(lang, 'insertVariationTooltip')}
                            className="mt-0.5 shrink-0 rounded p-1 text-[#7E776E] opacity-0 transition group-hover:opacity-100 hover:bg-[#2E2A25] hover:text-sh-accent-text"
                          >
                            <GitBranchPlus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
                  </>
                )}
              </div>
            );
          })
        )}

        {!blindCalcMode && primaryLines.length > 0 && (
          <div className="rounded border border-[#282522] bg-[#191816] px-3 py-1.5 text-[11px] text-sh-muted">
            <span className="font-medium text-sh-accent-text">{t(lang, 'practicalAssessment')}</span>
            {sharpness.summary}
          </div>
        )}
      </div>

      {/* Floating Hover Preview Board */}
      {hoverPreview && (
        <div
          className="pointer-events-none fixed z-50"
          style={{
            left: Math.max(16, hoverPreview.x - 210),
            top: Math.max(16, Math.min(window.innerHeight - 235, hoverPreview.y - 95)),
          }}
        >
          <MiniPreviewBoard
            fen={hoverPreview.fen}
            flipped={flipped}
            pieceSet={pieceSet}
            boardTheme={boardTheme}
            caption={hoverPreview.caption}
          />
        </div>
      )}
    </div>
  );
};
