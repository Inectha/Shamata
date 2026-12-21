import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Cpu,
  Flame,
  MessageSquareText,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  User,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { playUciOnFen } from '../core/chessRules';
import { formatEval } from '../core/gmMetrics';
import {
  applyShamataProfile,
  isShamataEngineConfig,
  SHAMATA_PROFILES,
  SHAMATA_SPARRING_FOCUS_OPTIONS,
  SHAMATA_STYLE_OPTIONS,
} from '../core/shamataProfiles';
import type {
  EngineConfig,
  EngineLiveState,
  LanguageId,
  ShamataProfileId,
} from '../types/chess';

export interface ShamataStudioPanelProps {
  lang: LanguageId;
  fen: string;
  engineConfigs: EngineConfig[];
  engineStates: EngineLiveState[];
  isAnalyzing: boolean;
  hideRawLog?: boolean;
  onToggleAnalysis: () => void;
  onUpdateEngineConfig: (updated: EngineConfig) => void;
  onPlayUciMove?: (uci: string) => void;
}

function formatStudioCp(cp: number): string {
  if (Math.abs(cp) >= 28000) {
    const mateIn = Math.max(1, 29000 - Math.abs(cp));
    return formatEval(null, cp >= 0 ? mateIn : -mateIn);
  }
  return formatEval(cp, null);
}

function formatWdlPct(wdl: [number, number, number]): [string, string, string] {
  const total = Math.max(1, wdl[0] + wdl[1] + wdl[2]);
  return [
    ((wdl[0] / total) * 100).toFixed(1),
    ((wdl[1] / total) * 100).toFixed(1),
    ((wdl[2] / total) * 100).toFixed(1),
  ];
}

function sharpnessColor(sharpness: number): string {
  if (sharpness >= 75) return 'var(--sh-status-danger)';
  if (sharpness >= 45) return 'var(--sh-accent-text, var(--shamata-accent, #C99A5B))';
  return 'var(--sh-text-muted)';
}

function sharpnessBadgeStyle(sharpness: number): string {
  if (sharpness >= 75) {
    return 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]';
  }
  return 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-secondary)]';
}

function riskBadgeStyle(risk: number): string {
  if (risk >= 65) {
    return 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-status-danger)]';
  }
  if (risk >= 35) {
    return 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]';
  }
  return 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)]';
}

export const ShamataStudioPanel: React.FC<ShamataStudioPanelProps> = ({
  lang,
  fen,
  engineConfigs,
  engineStates,
  isAnalyzing,
  hideRawLog = false,
  onToggleAnalysis,
  onUpdateEngineConfig,
  onPlayUciMove,
}) => {
  const isNl = lang === 'nl';
  const [showOptions, setShowOptions] = useState(false);
  const [showRawLog, setShowRawLog] = useState(false);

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
  const opts = shamataConfig?.customOptions ?? {};

  const uciToSan = (uci: string): string => {
    if (!uci) return '—';
    return playUciOnFen(fen, uci)?.san ?? uci;
  };

  const setOpt = (key: string, value: string | number | boolean) => {
    if (!shamataConfig) return;
    onUpdateEngineConfig({
      ...shamataConfig,
      enabled: true,
      customOptions: {
        ...(shamataConfig.customOptions ?? {}),
        [key]: value,
      },
    });
  };

  const handleProfile = (profileId: ShamataProfileId) => {
    if (!shamataConfig) return;
    onUpdateEngineConfig({
      ...applyShamataProfile(shamataConfig, profileId),
      enabled: true,
    });
  };

  const handleStartPause = () => {
    if (shamataConfig && !shamataConfig.enabled && !isAnalyzing) {
      onUpdateEngineConfig({ ...shamataConfig, enabled: true });
    }
    onToggleAnalysis();
  };

  if (!shamataConfig) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-[var(--sh-bg-panel)] p-6 text-center text-xs text-[var(--sh-text-muted)]">
        <Sparkles className="mb-2 h-6 w-6 text-[var(--sh-accent-text)]" />
        <p className="font-medium text-[var(--sh-text-primary)]">
          {isNl ? 'Shamata Engine niet gevonden' : 'Shamata Engine not found'}
        </p>
        <p className="mt-1 max-w-xs text-[11px]">
          {isNl
            ? 'Voeg shamata.exe toe via Enginebeheer om live Studio-commentaar en HumanMode te gebruiken.'
            : 'Add shamata.exe in Engine Manager to enable live Studio commentary and HumanMode.'}
        </p>
      </div>
    );
  }

  const humanModeOn = Boolean(opts.HumanMode);
  const broadcastJsonOn = Boolean(opts.BroadcastJson);
  const limitStrengthOn = Boolean(opts.UCI_LimitStrength);
  const ownBookOn = Boolean(opts.OwnBook);
  const showWdlOn = opts.UCI_ShowWDL !== false;
  const uciElo = Number(opts.UCI_Elo ?? 2000);
  const styleVal = String(opts.Style ?? 'Practical');
  const sparringFocusVal = String(opts.SparringFocus ?? 'Normal');
  const timePressureVal = Number(opts.TimePressure ?? 0);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5">
        <div className="flex items-center gap-2">
          <button
            onClick={handleStartPause}
            className={`flex items-center gap-1.5 rounded-[var(--sh-radius-btn,3px)] border px-2.5 py-1 text-xs font-medium transition ${
              isAnalyzing
                ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] shadow-[inset_0_0_0_1px_var(--sh-accent-text)]'
                : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            {isAnalyzing ? <Pause className="h-3.5 w-3.5 text-[var(--sh-accent-text)]" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isAnalyzing ? (isNl ? 'Pauze' : 'Pause') : 'Start'}</span>
          </button>

          <span className="text-[11px] font-medium text-[var(--sh-text-muted)]">
            {shamataConfig.name}
          </span>
          {report && (
            <span className="flex items-center gap-1.5 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--sh-text-secondary)]">
              {report.live && (
                <span className="inline-flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1 py-0.2 font-sans text-[9px] font-bold tracking-wider text-[var(--sh-accent-text)] uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--sh-accent-text)]" />
                  LIVE
                </span>
              )}
              <span>
                d{report.depth ?? shamataState?.depth ?? 0} · {report.style ?? styleVal}
                {report.human_mode === false ? (isNl ? ' · Objectief' : ' · Objective') : ''}
              </span>
            </span>
          )}
        </div>

        <button
          onClick={() => setShowOptions((v) => !v)}
          className={`flex items-center gap-1 rounded-[var(--sh-radius-btn,3px)] border px-2 py-1 text-[11px] font-medium transition ${
            showOptions
              ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
              : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
          }`}
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>{isNl ? 'UCI Opties' : 'UCI Options'}</span>
        </button>
      </div>

      {/* Collapsible Shamata UCI Options Drawer */}
      {showOptions && (
        <div className="space-y-2.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-2.5 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sh-border-subtle)] pb-2">
            <span className="text-[10.5px] font-medium text-[var(--sh-text-muted)]">
              {isNl ? 'Snelle UCI-presets:' : 'Quick UCI Presets:'}
            </span>
            <div className="flex items-center gap-1">
              {SHAMATA_PROFILES.map((prof) => (
                <button
                  key={prof.id}
                  onClick={() => handleProfile(prof.id)}
                  title={isNl ? prof.descriptionNl : prof.descriptionEn}
                  className="rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-2 py-0.5 text-[10.5px] text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-border-strong)] hover:text-[var(--sh-text-primary)]"
                >
                  {isNl ? prof.labelNl : prof.labelEn}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="flex flex-col gap-1">
              <span className="text-sh-muted">Threads (1-64)</span>
              <input
                type="number"
                min={1}
                max={64}
                value={shamataConfig.threads}
                onChange={(e) =>
                  onUpdateEngineConfig({
                    ...shamataConfig,
                    threads: Math.max(1, Math.min(64, Number(e.target.value) || 1)),
                  })
                }
                className="rounded border border-sh-border-strong bg-sh-panel px-2 py-1 font-mono text-sh-primary"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sh-muted">Hash (MB)</span>
              <input
                type="number"
                min={1}
                max={2048}
                value={shamataConfig.hash}
                onChange={(e) =>
                  onUpdateEngineConfig({
                    ...shamataConfig,
                    hash: Math.max(1, Math.min(2048, Number(e.target.value) || 64)),
                  })
                }
                className="rounded border border-sh-border-strong bg-sh-panel px-2 py-1 font-mono text-sh-primary"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sh-muted">Style</span>
              <select
                value={styleVal}
                onChange={(e) => setOpt('Style', e.target.value)}
                className="rounded border border-sh-border-strong bg-sh-panel px-2 py-1 text-sh-primary"
              >
                {SHAMATA_STYLE_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sh-muted">SparringFocus</span>
              <select
                value={sparringFocusVal}
                onChange={(e) => setOpt('SparringFocus', e.target.value)}
                className="rounded border border-sh-border-strong bg-sh-panel px-2 py-1 text-sh-primary"
              >
                {SHAMATA_SPARRING_FOCUS_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="flex justify-between text-sh-muted">
                <span>UCI_Elo (800-3000)</span>
                <span className="font-mono text-[#EBC288]">{uciElo}</span>
              </span>
              <input
                type="range"
                min={800}
                max={3000}
                step={25}
                value={uciElo}
                onChange={(e) => setOpt('UCI_Elo', Number(e.target.value))}
                className="accent-[#C99A5B]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="flex justify-between text-sh-muted">
                <span>TimePressure (0-100%)</span>
                <span className="font-mono text-[#EBC288]">{timePressureVal}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={timePressureVal}
                onChange={(e) => setOpt('TimePressure', Number(e.target.value))}
                className="accent-[#C99A5B]"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-sh-muted">SyzygyPath</span>
            <input
              type="text"
              value={shamataConfig.syzygyPath ?? ''}
              placeholder="Path to Syzygy tablebases..."
              onChange={(e) =>
                onUpdateEngineConfig({ ...shamataConfig, syzygyPath: e.target.value })
              }
              className="rounded border border-sh-border-strong bg-sh-panel px-2 py-1 font-mono text-[10.5px] text-sh-primary"
            />
          </label>

          <div className="flex flex-wrap gap-3 pt-0.5">
            {(
              [
                ['HumanMode', humanModeOn],
                ['BroadcastJson', broadcastJsonOn],
                ['UCI_ShowWDL', showWdlOn],
                ['OwnBook', ownBookOn],
                ['UCI_LimitStrength', limitStrengthOn],
              ] as const
            ).map(([label, checked]) => (
              <label key={label} className="flex cursor-pointer items-center gap-1.5 text-[#D8D1C7]">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setOpt(label, e.target.checked)}
                  className="accent-[#C99A5B]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Main Live Studio Body */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
        {!shamataConfig.enabled && (
          <div className="flex items-center justify-between gap-2 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-3 py-2 text-[11px] text-[var(--sh-text-secondary)]">
            <span>
              {isNl
                ? `${shamataConfig.name} staat momenteel uit in Multi-Engine UCI.`
                : `${shamataConfig.name} is currently turned off in Multi-Engine UCI.`}
            </span>
            <button
              onClick={() => onUpdateEngineConfig({ ...shamataConfig, enabled: true })}
              className="shrink-0 rounded-[var(--sh-radius-btn,3px)] bg-[var(--shamata-accent,#C99A5B)] px-2 py-0.5 font-semibold text-[var(--sh-bg-app)]"
            >
              {isNl ? 'Inschakelen' : 'Enable Engine'}
            </button>
          </div>
        )}

        {shamataState?.status === 'error' && shamataState.error && (
          <div className="rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] px-3 py-2 text-[11px] text-[var(--sh-status-danger)]">
            {shamataState.error}
          </div>
        )}

        {(!humanModeOn || !broadcastJsonOn) && (
          <div className="flex items-center justify-between gap-2 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-3 py-2 text-[11px] text-[var(--sh-text-secondary)]">
            <span>
              {isNl
                ? 'Zet HumanMode & BroadcastJson aan (of kies "Studio Analyse") voor live JSON-commentaar.'
                : 'Enable HumanMode & BroadcastJson (or pick "Studio Analysis") for live JSON commentary.'}
            </span>
            <button
              onClick={() => handleProfile('studio')}
              className="shrink-0 rounded-[var(--sh-radius-btn,3px)] bg-[var(--shamata-accent,#C99A5B)] px-2 py-0.5 font-semibold text-[var(--sh-bg-app)]"
            >
              {isNl ? 'Activeren' : 'Enable'}
            </button>
          </div>
        )}

        {!report ? (
          <div className="rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-4 text-center text-xs text-[var(--sh-text-muted)]">
            <Activity className="mx-auto mb-1.5 h-5 w-5 text-sh-accent-text" />
            <p className="text-sh-primary">
              {isAnalyzing
                ? isNl
                  ? 'Wachten op live SHAMATA_JSON-update van Shamata Engine...'
                  : 'Waiting for live SHAMATA_JSON update from Shamata Engine...'
                : isNl
                  ? 'Druk op Start (of Spatie) om live Studio-analyse & commentaar te zien.'
                  : 'Press Start (or Space) to view live Studio analysis & commentary.'}
            </p>
          </div>
        ) : (
          <>
            {/* Sharpness Meter & Engine vs Human Move */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="min-w-0 overflow-hidden rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                  <span className="flex shrink-0 items-center gap-1 font-semibold text-sh-muted uppercase">
                    <Flame className="h-3.5 w-3.5 shrink-0 text-sh-accent-text" />
                    <span>Sharpness</span>
                  </span>
                  <span
                    title={`${report.sharpness_label} (${report.sharpness}/100)`}
                    className={`max-w-full truncate rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${sharpnessBadgeStyle(
                      report.sharpness
                    )}`}
                  >
                    {report.sharpness_label} ({report.sharpness}/100)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-sh-elevated">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${report.sharpness}%`,
                      backgroundColor: sharpnessColor(report.sharpness),
                    }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-sh-muted">
                  <span>
                    Style: <strong className="text-[#D8D1C7]">{report.style ?? styleVal}</strong>
                  </span>
                  {report.eval_net && (
                    <span
                      title={isNl ? 'Actief NNUE-netwerk' : 'Active NNUE network'}
                      className="rounded border border-sh-border-subtle bg-sh-panel px-1.5 py-0.2 font-mono text-[9.5px] text-sh-accent-text"
                    >
                      {report.eval_net}
                    </span>
                  )}
                  <span>
                    Depth: <strong className="font-mono tabular-nums text-[#D8D1C7]">{report.depth ?? shamataState?.depth ?? 0}</strong>
                  </span>
                </div>
              </div>

              {(() => {
                const movesDiverge = Boolean(
                  report.engine_move &&
                    report.human_move &&
                    report.human_move !== report.engine_move
                );
                const engineCand = report.candidates.find((c) => c.move === report.engine_move);
                const humanCand = report.candidates.find((c) => c.move === report.human_move);

                return (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => report.engine_move && onPlayUciMove?.(report.engine_move)}
                        className="flex min-w-0 flex-col justify-between overflow-hidden rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2 text-left transition hover:border-[var(--sh-border-strong)]"
                      >
                        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-1">
                          <span className="flex min-w-0 items-center gap-1 text-[10px] font-semibold text-[var(--sh-text-muted)] uppercase">
                            <Cpu className="h-3 w-3 shrink-0 text-[var(--sh-accent-text)]" />
                            <span className="truncate">{isNl ? 'Objectief' : 'Engine Move'}</span>
                          </span>
                          {engineCand?.computer_move && (
                            <span className="shrink-0 whitespace-nowrap rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1 py-0.5 text-[9px] font-semibold text-[var(--sh-accent-text)]">
                              Computer
                            </span>
                          )}
                        </div>
                        <span className="mt-1 max-w-full truncate font-mono text-base font-bold text-[var(--sh-text-primary)]">
                          {uciToSan(report.engine_move)}
                        </span>
                        <span className="max-w-full truncate font-mono text-[10px] text-[var(--sh-text-muted)]">
                          {report.engine_move}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => report.human_move && onPlayUciMove?.(report.human_move)}
                        className={`flex min-w-0 flex-col justify-between overflow-hidden rounded-[var(--sh-radius-card,4px)] border p-2 text-left transition hover:border-[var(--sh-border-strong)] ${
                          movesDiverge
                            ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]'
                        }`}
                      >
                        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-1">
                          <span className="flex min-w-0 items-center gap-1 text-[10px] font-semibold text-[var(--sh-accent-text)] uppercase">
                            <User className="h-3 w-3 shrink-0" />
                            <span className="truncate">{isNl ? 'Praktisch' : 'Human Move'}</span>
                          </span>
                          {movesDiverge && (
                            <span className="shrink-0 whitespace-nowrap rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[var(--sh-accent-text)] uppercase">
                              {isNl ? 'Afwijkend' : 'Diverges'}
                            </span>
                          )}
                        </div>
                        <span className="mt-1 max-w-full truncate font-mono text-base font-bold text-[var(--sh-text-primary)]">
                          {uciToSan(report.human_move)}
                        </span>
                        <span className="max-w-full truncate font-mono text-[10px] text-[var(--sh-text-muted)]">
                          {report.human_move}
                        </span>
                      </button>
                    </div>

                    {movesDiverge && (
                      <div className="rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-2 text-[11px] text-[var(--sh-text-primary)]">
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--sh-accent-text)]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {isNl
                              ? `Menselijke voorkeur (${uciToSan(report.human_move)}) wijkt af van computerzet (${uciToSan(report.engine_move)})`
                              : `Human preference (${uciToSan(report.human_move)}) diverges from engine move (${uciToSan(report.engine_move)})`}
                          </span>
                          {engineCand?.computer_move && (
                            <span className="ml-auto rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--sh-accent-text)]">
                              Computer Move
                            </span>
                          )}
                        </div>
                        {(humanCand?.reason || engineCand?.reason) && (
                          <div className="mt-1 space-y-0.5 text-[10.5px] text-[var(--sh-text-secondary)]">
                            {humanCand?.reason && (
                              <div>
                                <span className="font-mono font-semibold text-[var(--sh-accent-text)]">
                                  {uciToSan(report.human_move)}:
                                </span>{' '}
                                {humanCand.reason}
                              </div>
                            )}
                            {engineCand?.reason && (
                              <div>
                                <span className="font-mono font-semibold text-[var(--sh-text-muted)]">
                                  {uciToSan(report.engine_move)}:
                                </span>{' '}
                                {engineCand.reason}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* ObjWDL vs HumanWDL */}
            <div className="space-y-1.5 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2">
              {(() => {
                const objPct = formatWdlPct(report.obj_wdl);
                const humPct = formatWdlPct(report.human_wdl);
                const deltaW = +(Number(humPct[0]) - Number(objPct[0])).toFixed(1);
                const deltaD = +(Number(humPct[1]) - Number(objPct[1])).toFixed(1);
                const deltaL = +(Number(humPct[2]) - Number(objPct[2])).toFixed(1);
                const fmtDelta = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
                return (
                  <>
                    {(
                      [
                        { label: isNl ? 'Objectief WDL' : 'Objective WDL', pct: objPct },
                        { label: isNl ? 'Praktisch HumanWDL' : 'Human Practical WDL', pct: humPct },
                      ] as const
                    ).map(({ label, pct: [wPct, dPct, lPct] }) => (
                      <div key={label} className="space-y-1">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="font-medium text-[#D8D1C7]">{label}</span>
                          <span className="font-mono tabular-nums text-sh-muted">
                            W {wPct}% · D {dPct}% · L {lPct}%
                          </span>
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-full border border-[#5C554C]/55 bg-sh-elevated">
                          <div style={{ width: `${wPct}%` }} className="border-r border-[#8E877E]/60 bg-[#F5F2EC]" />
                          <div style={{ width: `${dPct}%` }} className="bg-[#8E877E]" />
                          <div style={{ width: `${lPct}%` }} className="bg-[#2F2B26]" />
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-sh-border-subtle pt-1.5 text-[10px] text-sh-muted">
                      <span>{isNl ? 'Praktische verschuiving (Human − Obj)' : 'Practical shift (Human − Obj)'}</span>
                      <span className="font-mono tabular-nums text-sh-accent-text">
                        ΔW {fmtDelta(deltaW)} · ΔD {fmtDelta(deltaD)} · ΔL {fmtDelta(deltaL)}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Top 3 Candidates */}
            {report.candidates.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-semibold tracking-wider text-sh-muted uppercase">
                  {isNl ? 'Top-3 Kandidaat-zetten' : 'Top 3 Candidate Moves'}
                </div>
                {report.candidates.slice(0, 3).map((cand, idx) => (
                  <div
                    key={`${cand.move}-${idx}`}
                    onClick={() => cand.move && onPlayUciMove?.(cand.move)}
                    className="cursor-pointer rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5 transition hover:border-[var(--sh-border-strong)] hover:bg-[var(--sh-bg-elevated)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold tabular-nums text-[var(--sh-text-primary)]">
                          {idx + 1}. {uciToSan(cand.move)}
                        </span>
                        <span className="font-mono text-[10.5px] tabular-nums text-[var(--sh-text-muted)]">
                          Obj {formatStudioCp(cand.obj_cp)} · Prac {formatStudioCp(cand.practical_cp)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${riskBadgeStyle(
                            cand.risk
                          )}`}
                        >
                          {isNl ? 'Risico' : 'Risk'} {cand.risk}
                        </span>
                        {cand.computer_move && (
                          <span className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--sh-accent-text)]">
                            <AlertTriangle className="h-3 w-3" />
                            <span>{isNl ? 'Computerzet' : 'Computer Move'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-sh-muted">
                      <span className="leading-snug">{cand.reason || '—'}</span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums">
                        ΔDepth {cand.depth_jump >= 0 ? '+' : ''}
                        {cand.depth_jump}cp · OppGap {cand.opp_gap}cp
                        {typeof cand.fragility === 'number' ? ` · Frag ${cand.fragility}` : ''}
                        {typeof cand.volatility_cp === 'number' ? ` · Vol ${cand.volatility_cp}cp` : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Collapsible Raw info string Log (collapsed by default to keep Studio clean) */}
        {!hideRawLog && infoStrings.length > 0 && (
          <div className="rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)]">
            <button
              type="button"
              onClick={() => setShowRawLog((v) => !v)}
              className="flex w-full items-center justify-between px-2.5 py-1.5 text-[10.5px] font-medium text-sh-muted transition hover:text-[#D8D1C7]"
            >
              <span className="flex items-center gap-1.5">
                <MessageSquareText className="h-3 w-3 text-sh-accent-text" />
                <span>
                  {isNl
                    ? `Ruwe engine-log (${infoStrings.length})`
                    : `Raw engine log (${infoStrings.length})`}
                </span>
              </span>
              {showRawLog ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {showRawLog && (
              <div className="max-h-28 space-y-1 overflow-y-auto border-t border-[#262320] px-2.5 py-2 font-mono text-[10px] text-sh-muted">
                {infoStrings.map((line, i) => (
                  <div key={i} className="leading-snug">
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
