import {
  AlertTriangle,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  Flame,
  GitBranch,
  Pause,
  Play,
  Sparkles,
  User,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  computeTimeTroubleRiskBadge,
  type TimeTroubleRiskInput,
} from '../core/broadcastAnalysis';
import { playUciOnFen } from '../core/chessRules';
import { computeEngineDisagreement, formatEval } from '../core/gmMetrics';
import type { HorizonBranchResult } from '../core/horizonExplorer';
import { t } from '../core/i18n';
import type { StrategicTelemetry } from '../core/positionTelemetry';
import { applyShamataProfile, isShamataEngineConfig } from '../core/shamataProfiles';
import { STORAGE_KEYS } from '../core/storageKeys';
import { computeSpoilerLockState } from '../core/studioModeGuards';
import type {
  BoardThemeId,
  CloudEngineConfig,
  EngineConfig,
  EngineLiveState,
  LanguageId,
  PieceSetId,
  TimeTroubleRiskTier,
  UnifiedInsightView,
} from '../types/chess';
import type { FirstYourPlanItem } from '../core/drill360';
import type { Drill360SessionState, FirstYourPlanSession } from '../hooks/useTrainingSession';
import { MultiEnginePanel } from './MultiEnginePanel';
import { ShamataStoryPanel } from './ShamataStoryPanel';
import {
  Drill360Card,
  FirstYourPlanComparisonCard,
  ShamataArchetypeStrip,
} from './TrainingCards';
import { Button } from './ui/Button';
import { ShamataStudioPanel } from './ShamataStudioPanel';

export type UnifiedInsightRouteAlias = 'unifiedInsight' | 'studio' | 'story' | 'engines';

export interface UnifiedInsightPanelProps {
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
  initialRouteAlias?: UnifiedInsightRouteAlias;
  defaultView?: UnifiedInsightView;
  timeTroubleInput?: TimeTroubleRiskInput | null;
  isRefutationActive?: boolean;
  refutationMoveLabel?: string | null;
  onToggleRefutation?: () => void;
  onAddToRepertoire?: () => void;
  onViewChange?: (view: UnifiedInsightView) => void;
  onToggleAnalysis: () => void;
  onToggleBlindCalc: () => void;
  onToggleEngineEnabled: (engineId: string, isCloud: boolean) => void;
  onUpdateEngineConfig: (updated: EngineConfig) => void;
  onPlayUciMove?: (uci: string) => void;
  onRunHorizonExplore: () => void;
  onOpenEngineManager: () => void;
  onInsertPvLine: (uciMoves: string[], engineName: string, evalStr: string) => void;
  previousFen?: string | null;
  lastPlayedUci?: string | null;
  prevEvalCpWhite?: number | null;
  firstPlanSession?: FirstYourPlanSession | null;
  activeFirstPlanItem?: FirstYourPlanItem | null;
  onFirstPlanAdd360?: () => void;
  onFirstPlanNext?: () => void;
  drill360Session?: Drill360SessionState | null;
  onSubmit360Choice?: (moveUciOrQuietAction: string) => void;
  onNext360Card?: () => void;
  onStop360Drill?: () => void;
  srsDrillActive?: boolean;
  srsDrillRevealed?: boolean;
}

export function resolveInitialUnifiedInsightView(
  routeAlias?: UnifiedInsightRouteAlias,
  fallbackView?: UnifiedInsightView
): UnifiedInsightView {
  if (routeAlias === 'engines') return 'engines';
  if (routeAlias === 'studio' || routeAlias === 'story') return 'insight';

  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEYS.UNIFIED_INSIGHT_VIEW);
      if (saved === 'insight' || saved === 'engines') {
        return saved;
      }
    }
  } catch {
    // ignore storage access errors
  }

  return fallbackView ?? 'insight';
}

export function persistUnifiedInsightView(view: UnifiedInsightView): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.UNIFIED_INSIGHT_VIEW, view);
    }
  } catch {
    // ignore storage access errors
  }
}

const RISK_TIER_DOT: Record<TimeTroubleRiskTier, string> = {
  Low: 'var(--sh-text-muted)',
  High: 'var(--sh-status-warning)',
  Crit: 'var(--sh-status-danger)',
};

function formatWdlSummary(wdl: [number, number, number]): [string, string, string] {
  const total = Math.max(1, wdl[0] + wdl[1] + wdl[2]);
  return [
    ((wdl[0] / total) * 100).toFixed(1),
    ((wdl[1] / total) * 100).toFixed(1),
    ((wdl[2] / total) * 100).toFixed(1),
  ];
}

export const UnifiedInsightPanel: React.FC<UnifiedInsightPanelProps> = ({
  lang,
  fen,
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
  initialRouteAlias = 'unifiedInsight',
  defaultView,
  timeTroubleInput,
  isRefutationActive = false,
  refutationMoveLabel,
  onToggleRefutation,
  onAddToRepertoire,
  onViewChange,
  onToggleAnalysis,
  onToggleBlindCalc,
  onToggleEngineEnabled,
  onUpdateEngineConfig,
  onPlayUciMove,
  onRunHorizonExplore,
  onOpenEngineManager,
  onInsertPvLine,
  previousFen = null,
  lastPlayedUci = null,
  prevEvalCpWhite = null,
  firstPlanSession = null,
  activeFirstPlanItem = null,
  onFirstPlanAdd360,
  onFirstPlanNext,
  drill360Session = null,
  onSubmit360Choice,
  onNext360Card,
  onStop360Drill,
  srsDrillActive = false,
  srsDrillRevealed = false,
}) => {
  const isNl = lang === 'nl';
  const [activeView, setActiveView] = useState<UnifiedInsightView>(() =>
    resolveInitialUnifiedInsightView(initialRouteAlias, defaultView)
  );
  const [isRawTelemetryOpen, setIsRawTelemetryOpen] = useState(false);

  const handleSelectView = (nextView: UnifiedInsightView) => {
    setActiveView(nextView);
    persistUnifiedInsightView(nextView);
    onViewChange?.(nextView);
  };

  const shamataConfig = useMemo(
    () => engineConfigs.find((c) => isShamataEngineConfig(c)) ?? null,
    [engineConfigs]
  );

  const shamataState = useMemo(() => {
    if (!shamataConfig) return null;
    return engineStates.find((s) => s.engineId === shamataConfig.id) ?? null;
  }, [engineStates, shamataConfig]);

  const report = shamataState?.studioReport ?? null;
  const infoStrings = shamataState?.infoStrings ?? [];

  const timeTroubleBadge = useMemo(
    () => (timeTroubleInput ? computeTimeTroubleRiskBadge(timeTroubleInput) : null),
    [timeTroubleInput]
  );

  const liveDisagreement = useMemo(() => {
    const enabledIds = new Set(
      [...engineConfigs, ...cloudEngineConfigs].filter((c) => c.enabled).map((c) => c.id)
    );
    const activeStates = [...engineStates, ...cloudEngineStates].filter(
      (s) => enabledIds.has(s.engineId) && (s.fen === fen || s.fen === analysisFen)
    );
    return computeEngineDisagreement(activeStates, lang);
  }, [engineConfigs, cloudEngineConfigs, engineStates, cloudEngineStates, fen, analysisFen, lang]);

  const primaryLine = useMemo(() => {
    const enabledIds = new Set(engineConfigs.filter((c) => c.enabled).map((c) => c.id));
    const active = engineStates.find((s) => enabledIds.has(s.engineId) && s.lines.length > 0);
    return active?.lines[0] ?? null;
  }, [engineConfigs, engineStates]);

  const secondLine = useMemo(() => {
    const enabledIds = new Set(engineConfigs.filter((c) => c.enabled).map((c) => c.id));
    const active = engineStates.find((s) => enabledIds.has(s.engineId) && s.lines.length > 1);
    return active?.lines[1] ?? null;
  }, [engineConfigs, engineStates]);

  const spoilerLock = useMemo(
    () =>
      computeSpoilerLockState({
        blindCalcMode,
        firstPlanEvalSpoilerLocked: Boolean(activeFirstPlanItem?.evalSpoilerLocked),
        drill360Active: Boolean(drill360Session),
        drill360Revealed: Boolean(drill360Session?.revealed),
        srsDrillActive,
        srsDrillRevealed,
      }),
    [
      blindCalcMode,
      activeFirstPlanItem?.evalSpoilerLocked,
      drill360Session,
      srsDrillActive,
      srsDrillRevealed,
    ]
  );
  const isSpoilerLocked = spoilerLock.evalSpoilerLocked;

  const uciToSan = (uci: string): string => {
    if (!uci) return '—';
    return playUciOnFen(fen, uci)?.san ?? uci;
  };

  const handleStartPause = () => {
    if (shamataConfig && !shamataConfig.enabled && !isAnalyzing) {
      onUpdateEngineConfig({ ...shamataConfig, enabled: true });
    }
    onToggleAnalysis();
  };

  const riskTierLabel = (tier: TimeTroubleRiskTier): string => {
    if (tier === 'Crit') return t(lang, 'timeTroubleRiskCrit');
    if (tier === 'High') return t(lang, 'timeTroubleRiskHigh');
    return t(lang, 'timeTroubleRiskLow');
  };

  const renderRiskIcon = (tier: TimeTroubleRiskTier) => {
    if (tier === 'Crit') return <Flame className="h-3 w-3 shrink-0" />;
    if (tier === 'High') return <AlertTriangle className="h-3 w-3 shrink-0" />;
    return <Clock className="h-3 w-3 shrink-0" />;
  };

  const humanModeOn = Boolean(shamataConfig?.customOptions?.HumanMode);
  const broadcastJsonOn = Boolean(shamataConfig?.customOptions?.BroadcastJson);
  const isDedicatedTab =
    initialRouteAlias === 'studio' ||
    initialRouteAlias === 'story' ||
    initialRouteAlias === 'engines';
  const hasActionStrip = Boolean(
    timeTroubleBadge || onToggleRefutation || onAddToRepertoire || activeView === 'insight'
  );

  return (
    <div
      data-testid="unified-insight-panel"
      className="flex h-full w-full flex-col overflow-hidden bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)]"
    >
      {/* Header Bar: show internal 2-view switcher only for the legacy unified route */}
      {(!isDedicatedTab || hasActionStrip) && (
      <div
        className={`flex flex-wrap items-center gap-2 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5 ${
          isDedicatedTab ? 'justify-end' : 'justify-between'
        }`}
      >
        {!isDedicatedTab && (
        <div
          role="tablist"
          aria-label={t(lang, 'unifiedInsightTitle')}
          data-testid="unified-insight-tabs"
          className="inline-flex items-center rounded-[5px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-0.5"
        >
          <button
            type="button"
            role="tab"
            data-testid="unified-tab-insight"
            aria-selected={activeView === 'insight'}
            onClick={() => handleSelectView('insight')}
            className={`flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-[11px] font-medium transition ${
              activeView === 'insight'
                ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] shadow-sm'
                : 'border-transparent text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <Sparkles
              className={`h-3 w-3 shrink-0 ${
                activeView === 'insight' ? 'text-[var(--sh-accent-text,#C99A5B)]' : 'opacity-70'
              }`}
            />
            <span>{t(lang, 'unifiedInsightTabInsight')}</span>
          </button>
          <button
            type="button"
            role="tab"
            data-testid="unified-tab-engines"
            aria-selected={activeView === 'engines'}
            onClick={() => handleSelectView('engines')}
            className={`flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-[11px] font-medium transition ${
              activeView === 'engines'
                ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] shadow-sm'
                : 'border-transparent text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <Cpu
              className={`h-3 w-3 shrink-0 ${
                activeView === 'engines' ? 'text-[var(--sh-accent-text,#C99A5B)]' : 'opacity-70'
              }`}
            />
            <span>{t(lang, 'unifiedInsightTabEngines')}</span>
          </button>
        </div>
        )}

        {/* Contextual Action Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {timeTroubleBadge && (
            <span
              data-testid="time-trouble-risk-pill"
              title={`${t(lang, 'timeTroubleRiskLabel')}: ${riskTierLabel(timeTroubleBadge.tier)} (${Math.round(timeTroubleBadge.effectiveBufferSec)}s)`}
              className="inline-flex h-6 items-center gap-1 rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 text-[10.5px] font-medium text-[var(--sh-text-secondary)]"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: RISK_TIER_DOT[timeTroubleBadge.tier] }}
              />
              {renderRiskIcon(timeTroubleBadge.tier)}
              <span className="text-[var(--sh-text-primary)]">
                {riskTierLabel(timeTroubleBadge.tier)}
              </span>
              <span className="font-mono text-[10px] tabular-nums text-[var(--sh-text-muted)]">
                {Math.round(timeTroubleBadge.effectiveBufferSec)}s
              </span>
            </span>
          )}

          {!isSpoilerLocked && onToggleRefutation && (
            <Button
              variant="secondary"
              size="xs"
              active={isRefutationActive}
              statusDot={isRefutationActive ? 'accent' : undefined}
              data-testid="unified-why-not-btn"
              aria-pressed={isRefutationActive}
              title={t(lang, 'whyNotXTitle')}
              onClick={onToggleRefutation}
            >
              <GitBranch className="h-3 w-3 shrink-0" />
              <span>
                {refutationMoveLabel
                  ? `${t(lang, 'broadcastWhyNotPrefix')} ${refutationMoveLabel}?`
                  : t(lang, 'whyNotXButton')}
              </span>
            </Button>
          )}

          {onAddToRepertoire && (
            <Button
              variant="secondary"
              size="xs"
              data-testid="unified-add-to-repertoire-btn"
              onClick={onAddToRepertoire}
            >
              <BookmarkPlus className="h-3 w-3 shrink-0" />
              <span>{t(lang, 'unifiedInsightAddToRepertoire')}</span>
            </Button>
          )}

          {activeView === 'insight' && (
            <Button
              variant="secondary"
              size="xs"
              active={isAnalyzing}
              data-testid="unified-toggle-analysis-btn"
              aria-pressed={isAnalyzing}
              onClick={handleStartPause}
            >
              {isAnalyzing ? (
                <Pause className="h-3 w-3 text-[var(--sh-accent-text,#9A6C2B)]" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              <span>{isAnalyzing ? t(lang, 'pause') : t(lang, 'start')}</span>
            </Button>
          )}
        </div>
      </div>
      )}

      {/* Primary View Content */}
      {activeView === 'engines' && !isSpoilerLocked ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <MultiEnginePanel
            lang={lang}
            fen={fen}
            analysisFen={analysisFen}
            isThreatMode={isThreatMode}
            isAnalyzing={isAnalyzing}
            blindCalcMode={blindCalcMode}
            showXRay={showXRay}
            telemetry={telemetry}
            horizonRunning={horizonRunning}
            horizonStatus={horizonStatus}
            horizonBranches={horizonBranches}
            horizonAutoInserted={horizonAutoInserted}
            flipped={flipped}
            pieceSet={pieceSet}
            boardTheme={boardTheme}
            engineConfigs={engineConfigs}
            engineStates={engineStates}
            cloudEngineConfigs={cloudEngineConfigs}
            cloudEngineStates={cloudEngineStates}
            onToggleAnalysis={onToggleAnalysis}
            onToggleBlindCalc={onToggleBlindCalc}
            onToggleEngineEnabled={onToggleEngineEnabled}
            onRunHorizonExplore={onRunHorizonExplore}
            onOpenEngineManager={onOpenEngineManager}
            onInsertPvLine={onInsertPvLine}
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-2.5">
          {/* Active 360 Decision Drill / Blunder Preventer Card */}
          {drill360Session && onSubmit360Choice && onNext360Card && onStop360Drill && (
            <Drill360Card
              lang={lang}
              session={drill360Session}
              onSubmitChoice={onSubmit360Choice}
              onNext={onNext360Card}
              onStop={onStop360Drill}
            />
          )}

          {/* Active "Eerst Jouw Plan" Spoiler-Free / 3-Column Comparison Card */}
          {firstPlanSession && activeFirstPlanItem && onFirstPlanAdd360 && onFirstPlanNext && (
            <FirstYourPlanComparisonCard
              lang={lang}
              item={activeFirstPlanItem}
              index={firstPlanSession.index}
              total={firstPlanSession.items.length}
              onAdd360={onFirstPlanAdd360}
              onNext={onFirstPlanNext}
            />
          )}

          {/* Calibrated 6 SHAMATA_JSON Archetypes + Clean-Room Motif Tag (hidden while spoiler-locked) */}
          {!isSpoilerLocked && (
            <ShamataArchetypeStrip
              lang={lang}
              fen={fen}
              report={report}
              primaryLine={primaryLine}
              secondLine={secondLine}
              previousFen={previousFen}
              lastPlayedUci={lastPlayedUci}
              prevEvalCpWhite={prevEvalCpWhite}
            />
          )}

          {/* Quick prompt when Shamata Studio JSON mode is disabled */}
          {!isSpoilerLocked && shamataConfig && (!humanModeOn || !broadcastJsonOn) && (
            <div className="flex items-center justify-between gap-2 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-3 py-2 text-[11px] text-[var(--sh-text-secondary)]">
              <span>
                {isNl
                  ? 'Zet HumanMode & BroadcastJson aan voor live Shamata-verhaalcommentaar.'
                  : 'Enable HumanMode & BroadcastJson for live Shamata Story commentary.'}
              </span>
              <Button
                variant="primary"
                size="xs"
                onClick={() =>
                  onUpdateEngineConfig({
                    ...applyShamataProfile(shamataConfig, 'studio'),
                    enabled: true,
                  })
                }
              >
                {isNl ? 'Activeren' : 'Enable'}
              </Button>
            </div>
          )}

          {/* Layer 1: Compact Verdict Strip (Sharpness + Engine vs Human Move + WDL) */}
          {!isSpoilerLocked && (report || primaryLine) && (
            <div
              data-testid="unified-layer1-summary"
              className="space-y-2 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  {primaryLine && (
                    <span className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[var(--sh-text-primary)]">
                      {formatEval(primaryLine.scoreCp, primaryLine.scoreMate)}
                    </span>
                  )}
                  {report && (
                    <span className="inline-flex items-center gap-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-[var(--sh-text-secondary)]">
                      <Flame className="h-3 w-3 text-[var(--shamata-accent,#C99A5B)]" />
                      <span>
                        {report.sharpness_label} ({report.sharpness}/100)
                      </span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 font-mono text-[10.5px] tabular-nums text-[var(--sh-text-muted)]">
                  <span>
                    d{report?.depth ?? shamataState?.depth ?? primaryLine?.depth ?? 0}
                  </span>
                  {shamataState?.nps ? (
                    <span>{Math.round(shamataState.nps / 1000)} kN/s</span>
                  ) : null}
                </div>
              </div>

              {report && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => report.engine_move && onPlayUciMove?.(report.engine_move)}
                      className="flex min-w-0 items-center justify-between rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 text-left transition hover:border-[var(--shamata-accent,#C99A5B)]"
                    >
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-[var(--sh-text-muted)] uppercase">
                        <Cpu className="h-3 w-3 shrink-0 text-[var(--shamata-accent,#C99A5B)]" />
                        <span>{isNl ? 'Objectief' : 'Engine'}</span>
                      </span>
                      <span className="font-mono text-xs font-bold tabular-nums text-[var(--sh-text-primary)]">
                        {uciToSan(report.engine_move)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => report.human_move && onPlayUciMove?.(report.human_move)}
                      className={`flex min-w-0 items-center justify-between rounded border px-2.5 py-1.5 text-left transition hover:border-[var(--shamata-accent,#C99A5B)] ${
                        report.human_move !== report.engine_move
                          ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)]'
                          : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)]'
                      }`}
                    >
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-[var(--sh-text-secondary)] uppercase">
                        <User className="h-3 w-3 shrink-0 text-[var(--sh-accent-text)]" />
                        <span>{isNl ? 'Praktisch' : 'Human'}</span>
                      </span>
                      <span className="font-mono text-xs font-bold tabular-nums text-[var(--sh-text-primary)]">
                        {uciToSan(report.human_move)}
                      </span>
                    </button>
                  </div>

                  {(() => {
                    const [ow, od, ol] = formatWdlSummary(report.obj_wdl);
                    const [hw, hd, hl] = formatWdlSummary(report.human_wdl);
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sh-border-subtle)] pt-1.5 text-[10.5px] text-[var(--sh-text-muted)]">
                        <span className="font-mono tabular-nums">
                          Obj WDL {ow}% / {od}% / {ol}%
                        </span>
                        <span className="font-mono tabular-nums text-[var(--sh-text-secondary)]">
                          Human WDL {hw}% / {hd}% / {hl}%
                        </span>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          )}

          {/* Layer 1 Narrative (ShamataStoryPanel) */}
          {!isSpoilerLocked && (
            <div className="overflow-hidden rounded-lg border border-[var(--sh-border-subtle)]">
              <ShamataStoryPanel
                lang={lang}
                fen={fen}
                engineConfigs={engineConfigs}
                engineStates={engineStates}
                onPlayUciMove={onPlayUciMove}
              />
            </div>
          )}

          {!isSpoilerLocked && !report && liveDisagreement.hasDisagreement && (
            <div
              data-testid="engine-disagreement-banner"
              className="rounded-lg border border-[var(--sh-status-warning-border)] bg-[var(--sh-status-warning-bg)] p-2.5 text-[11.5px] text-[var(--sh-status-warning)]"
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{t(lang, 'disagreementLabel')}</span>
              </div>
              <p className="mt-1 text-[var(--sh-text-primary)]">{liveDisagreement.summary}</p>
            </div>
          )}

          {/* Layer 3: Raw Telemetry & JSON (Collapsed by Default; hidden when spoiler-locked) */}
          {!spoilerLock.hideRawTelemetry && (
          <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]">
            <button
              type="button"
              data-testid="unified-layer3-toggle"
              aria-expanded={isRawTelemetryOpen}
              onClick={() => setIsRawTelemetryOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-medium text-[var(--sh-text-secondary)] transition hover:text-[var(--sh-text-primary)]"
            >
              <span className="flex items-center gap-1.5">
                {isRawTelemetryOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--shamata-accent,#C99A5B)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--shamata-accent,#C99A5B)]" />
                )}
                <span>{t(lang, 'unifiedInsightRawTelemetry')}</span>
              </span>
              <span className="font-mono text-[10px] tabular-nums text-[var(--sh-text-muted)]">
                {report ? `${report.candidates.length} cand · ${infoStrings.length} log` : `${infoStrings.length} log`}
              </span>
            </button>

            {isRawTelemetryOpen && (
              <div
                data-testid="unified-layer3-content"
                className="space-y-2.5 border-t border-[var(--sh-border-subtle)] p-2.5"
              >
                {telemetry && (
                  <div className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2 text-[11px]">
                    <div className="mb-1 flex items-center justify-between font-mono tabular-nums text-[var(--sh-text-secondary)]">
                      <span>
                        {t(lang, 'centerLabel')} {telemetry.centerControl.white}:
                        {telemetry.centerControl.black}
                      </span>
                      <span>
                        {t(lang, 'spaceLabel')} {telemetry.spaceAdvantage.white}:
                        {telemetry.spaceAdvantage.black}
                      </span>
                    </div>
                    {telemetry.insights.length > 0 && (
                      <ul className="space-y-0.5 text-[10.5px] text-[var(--sh-text-muted)]">
                        {telemetry.insights.map((ins, i) => (
                          <li key={i}>• {ins}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="overflow-hidden rounded border border-[var(--sh-border-subtle)]">
                  <ShamataStudioPanel
                    lang={lang}
                    fen={fen}
                    engineConfigs={engineConfigs}
                    engineStates={engineStates}
                    isAnalyzing={isAnalyzing}
                    hideRawLog={true}
                    onToggleAnalysis={onToggleAnalysis}
                    onUpdateEngineConfig={onUpdateEngineConfig}
                    onPlayUciMove={onPlayUciMove}
                  />
                </div>

                {(report || infoStrings.length > 0) && (
                  <pre className="max-h-40 overflow-auto rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-app)] p-2 font-mono text-[10px] leading-snug tabular-nums text-[var(--sh-text-muted)]">
                    {report
                      ? JSON.stringify(report, null, 2)
                      : infoStrings.join('\n')}
                  </pre>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      )}
    </div>
  );
};
