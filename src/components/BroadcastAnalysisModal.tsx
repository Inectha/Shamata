import {
  Activity,
  AlertTriangle,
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
} from '../core/broadcastAnalysis';
import type { EngineConfig, LanguageId } from '../types/chess';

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
  onClose: () => void;
}

const PRESET_MS: Record<Exclude<BroadcastPresetId, 'custom'>, number> = {
  fast: 200,
  standard: 600,
  deep: 1500,
};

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
        className="flex w-full max-w-[540px] flex-col overflow-hidden rounded-[6px] border border-[#3B352F] bg-[#1B1A18] text-[#ECE7DF] shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2E2B28] bg-[#161514] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#C99A5B]/50 bg-[#262018]">
              <Sparkles className="h-4 w-4 text-[#C99A5B]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F4EFE6]">
                {isNl ? 'Shamata Broadcast Analyse' : 'Shamata Broadcast Analysis'}
              </h2>
              <p className="text-[11px] text-[#8E877E]">
                {isNl
                  ? 'Rijke partij-annotatie met nauwkeurigheid, keerpunten en commentaar'
                  : 'Rich game annotation with accuracy, turning points & commentary'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={isNl ? 'Sluiten' : 'Close'}
            className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-4">
          {isRunning ? (
            <div className="space-y-4 py-4">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-[#F4EFE6]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#C99A5B]" />
                  {isNl ? 'Partij wordt geanalyseerd...' : 'Analyzing game...'}
                </span>
                <span className="font-mono text-[#E8BF84]">
                  {progress?.completed ?? 0} / {progress?.total ?? totalMoves} ({pct}%)
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[#2A2621]">
                <div
                  className="h-full bg-[#C99A5B] transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#9A938A]">
                <span>
                  {config.movetimeMs} ms / {isNl ? 'zet' : 'move'}
                </span>
                <span>
                  {estRemainingSec > 0
                    ? isNl
                      ? `± ${estRemainingSec}s resterend`
                      : `± ${estRemainingSec}s remaining`
                    : ''}
                </span>
              </div>

              <button
                onClick={onCancel}
                className="flex w-full items-center justify-center gap-2 rounded-[4px] border border-[#743832] bg-[#2E1A19] py-2 text-xs font-semibold text-[#F4B0AA] hover:bg-[#3A201E]"
              >
                <Square className="h-3.5 w-3.5" />
                <span>{isNl ? 'Analyse annuleren' : 'Cancel Analysis'}</span>
              </button>
            </div>
          ) : showingReport && report ? (
            <div className="space-y-4">
              {/* Accuracy & ACPL Strip */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[4px] border border-[#2E2B28] bg-[#161514] p-3">
                  <div className="text-[10.5px] font-semibold tracking-wider text-[#9A938A] uppercase">
                    {isNl ? 'Wit' : 'White'}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-bold text-[#F4EFE6]">
                      {report.whiteAccuracy}%
                    </span>
                    <span className="font-mono text-[11px] text-[#9A938A]">
                      {report.whiteAcpl} ACPL
                    </span>
                  </div>
                </div>
                <div className="rounded-[4px] border border-[#2E2B28] bg-[#161514] p-3">
                  <div className="text-[10.5px] font-semibold tracking-wider text-[#9A938A] uppercase">
                    {isNl ? 'Zwart' : 'Black'}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-bold text-[#F4EFE6]">
                      {report.blackAccuracy}%
                    </span>
                    <span className="font-mono text-[11px] text-[#9A938A]">
                      {report.blackAcpl} ACPL
                    </span>
                  </div>
                </div>
              </div>

              {/* Classification Counts */}
              <div className="grid grid-cols-5 gap-1.5 text-center">
                {[
                  { label: isNl ? 'Beste' : 'Best', val: report.counts.best, cls: 'text-[#7BD39A]' },
                  { label: isNl ? 'Goed' : 'Good', val: report.counts.good, cls: 'text-[#D5CEC3]' },
                  {
                    label: isNl ? 'Onnauw.' : 'Inacc.',
                    val: report.counts.inaccuracy,
                    cls: 'text-[#E8BF84]',
                  },
                  {
                    label: isNl ? 'Fout' : 'Mistake',
                    val: report.counts.mistake,
                    cls: 'text-[#E8A070]',
                  },
                  {
                    label: isNl ? 'Blunder' : 'Blunder',
                    val: report.counts.blunder,
                    cls: 'text-[#EA8D87]',
                  },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="rounded-[4px] border border-[#2C2824] bg-[#161514] py-2"
                  >
                    <div className={`font-mono text-sm font-bold ${c.cls}`}>{c.val}</div>
                    <div className="text-[9.5px] text-[#8E877E]">{c.label}</div>
                  </div>
                ))}
              </div>

              {/* Narrative Summary */}
              <div className="rounded-[4px] border border-[#2E2B28] bg-[#161514] px-3 py-2.5 text-xs leading-relaxed text-[#CFC8BC]">
                <span className="mr-1.5 inline-flex items-center gap-1 font-semibold text-[#C99A5B]">
                  <Activity className="h-3.5 w-3.5" />
                  Broadcast:
                </span>
                {report.summaryText}
              </div>

              {/* Top 3 Clickable Turning Points */}
              {report.turningPoints.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-semibold tracking-wider text-[#9A938A] uppercase">
                    {isNl ? 'Top keerpunten (klik om te springen)' : 'Top Turning Points (click to jump)'}
                  </div>
                  {report.turningPoints.map((tp) => (
                    <button
                      key={tp.nodeId}
                      onClick={() => {
                        onJumpToNode(tp.nodeId);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-[4px] border border-[#2E2B28] bg-[#161514] px-3 py-2 text-left text-xs transition hover:border-[#C99A5B]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <AlertTriangle
                          className={`h-3.5 w-3.5 shrink-0 ${
                            tp.classification === 'blunder' ? 'text-[#EA8D87]' : 'text-[#E8BF84]'
                          }`}
                        />
                        <span className="truncate text-[#ECE7DF]">{tp.headline}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px] text-[#8E877E]">
                        -{tp.lossCp} cp
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setShowConfigOverride(true)}
                  className="flex items-center gap-1.5 rounded-[4px] border border-[#35302B] bg-[#211E1B] px-3 py-1.5 text-xs text-[#CFC8BC] hover:border-[#C99A5B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isNl ? 'Opnieuw instellen' : 'Reconfigure'}</span>
                </button>
                <button
                  onClick={onClose}
                  className="rounded-[4px] bg-[#C99A5B] px-4 py-1.5 text-xs font-semibold text-[#161514] hover:opacity-90"
                >
                  {isNl ? 'Gereed' : 'Done'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Depth / Speed Presets */}
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-semibold tracking-wider text-[#9A938A] uppercase">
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
                          ? 'border-[#C99A5B] bg-[#29231B] text-[#F4EFE6]'
                          : 'border-[#2E2B28] bg-[#161514] text-[#B5AEA4] hover:border-[#423B34]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{p.label}</div>
                      <div className="font-mono text-[9.5px] opacity-75">{p.sub}</div>
                    </button>
                  ))}
                </div>
                {config.preset === 'custom' && (
                  <label className="mt-2 block space-y-1">
                    <div className="flex justify-between text-[11px] text-[#B5AEA4]">
                      <span>{isNl ? 'Tijd per zet' : 'Time per move'}</span>
                      <span className="font-mono text-[#E8BF84]">{config.movetimeMs} ms</span>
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
                      className="w-full accent-[#C99A5B]"
                    />
                  </label>
                )}
              </div>

              {/* Engine & Scope */}
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="block text-[10.5px] font-semibold tracking-wider text-[#9A938A] uppercase">
                    {isNl ? 'Primaire Engine' : 'Primary Engine'}
                  </span>
                  <select
                    value={config.engineId ?? enabledEngines[0]?.id ?? ''}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, engineId: e.target.value }))
                    }
                    className="w-full rounded-[4px] border border-[#2E2B28] bg-[#161514] px-2.5 py-1.5 text-xs text-[#ECE7DF] outline-none focus:border-[#C99A5B]"
                  >
                    {enabledEngines.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="block text-[10.5px] font-semibold tracking-wider text-[#9A938A] uppercase">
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
                    className="w-full rounded-[4px] border border-[#2E2B28] bg-[#161514] px-2.5 py-1.5 text-xs text-[#ECE7DF] outline-none focus:border-[#C99A5B]"
                  >
                    <option value="both">{isNl ? 'Beide kleuren' : 'Both sides'}</option>
                    <option value="w">{isNl ? 'Alleen Wit' : 'White only'}</option>
                    <option value="b">{isNl ? 'Alleen Zwart' : 'Black only'}</option>
                  </select>
                </label>
              </div>

              {/* Annotation Toggles */}
              <div className="space-y-2 rounded-[4px] border border-[#2E2B28] bg-[#161514] p-3 text-xs">
                <div className="text-[10.5px] font-semibold tracking-wider text-[#9A938A] uppercase">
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
                  <label key={opt.key} className="flex cursor-pointer items-center gap-2 text-[#D5CEC3]">
                    <input
                      type="checkbox"
                      checked={Boolean(config[opt.key])}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, [opt.key]: e.target.checked }))
                      }
                      className="accent-[#C99A5B]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              {/* Transparency: Exact Analysis Pipeline & Active Engine Role */}
              <div className="rounded-[4px] border border-[#2E2B28] bg-[#161514] px-3 py-2 text-[10.5px] leading-relaxed text-[#9A938A]">
                <div className="font-semibold text-[#D5CEC3]">
                  {isNl ? 'Wat deze analyse exact uitvoert:' : 'What this analysis executes:'}
                </div>
                <div>
                  {isNl
                    ? '1) Engine-evaluatie per zet → 2) Foutclassificatie & NAG’s → 3) Shamata Broadcast-commentaar → 4) Nauwkeurigheid, ACPL & Top 3 keerpunten.'
                    : '1) Per-move engine evaluation → 2) Classification & NAGs → 3) Shamata Broadcast commentary → 4) Accuracy, ACPL & Top 3 turning points.'}
                </div>
                {enabledEngines.length > 0 && (
                  <div className="mt-1 font-mono text-[10px] text-[#C99A5B]">
                    {isNl ? 'Actieve rol:' : 'Active role:'}{' '}
                    {(
                      enabledEngines.find((e) => e.id === config.engineId) ?? enabledEngines[0]
                    ).name}{' '}
                    ({config.movetimeMs} ms/zet)
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[#8E877E]">
                  {isNl
                    ? `${totalMoves} zetten · Ctrl+Z om alles terug te draaien`
                    : `${totalMoves} plies · Ctrl+Z to undo anytime`}
                </span>
                <button
                  disabled={enabledEngines.length === 0 || totalMoves <= 1}
                  onClick={() => {
                    setShowConfigOverride(false);
                    onStart(config);
                  }}
                  className="flex items-center gap-1.5 rounded-[4px] bg-[#C99A5B] px-4 py-2 text-xs font-semibold text-[#161514] transition hover:opacity-90 disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{isNl ? 'Start Analyse' : 'Start Analysis'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
