import {
  ArrowRight,
  Check,
  FolderOpen,
  GitBranch,
  Layers,
  Loader2,
  Network,
  Play,
  Plus,
  Save,
  Square,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { formatEval } from '../core/gmMetrics';
import type {
  HorizonBranchResult,
  HorizonBranchTag,
  HorizonConfig,
  HorizonConsensusMode,
} from '../core/horizonExplorer';
import type {
  BoardThemeId,
  EngineConfig,
  LanguageId,
  PieceSetId,
} from '../types/chess';
import { MiniPreviewBoard } from './MiniPreviewBoard';

interface HorizonMinimaxModalProps {
  lang: LanguageId;
  currentFen: string;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  engines: EngineConfig[];
  config: HorizonConfig;
  running: boolean;
  status: string | null;
  progressStep: number;
  progressTotal: number;
  nodesEvaluated: number;
  branches: HorizonBranchResult[];
  onChangeConfig: (next: HorizonConfig) => void;
  onStartExplore: (mergeExisting?: boolean) => void;
  onStopExplore: () => void;
  onJumpToBranch: (uciMoves: string[]) => void;
  onInsertBranchToTree: (uciMoves: string[], label: string) => void;
  onUpdateBranchMeta: (candidateUci: string, patch: { tag?: HorizonBranchTag; note?: string }) => void;
  onSaveProject: () => void;
  onOpenProject: () => void;
  onClose: () => void;
}

export const HorizonMinimaxModal: React.FC<HorizonMinimaxModalProps> = ({
  lang,
  currentFen,
  pieceSet,
  boardTheme,
  engines,
  config,
  running,
  status,
  progressStep,
  progressTotal,
  nodesEvaluated,
  branches,
  onChangeConfig,
  onStartExplore,
  onStopExplore,
  onJumpToBranch,
  onInsertBranchToTree,
  onUpdateBranchMeta,
  onSaveProject,
  onOpenProject,
  onClose,
}) => {
  const [selectedUci, setSelectedUci] = useState<string>('');
  const [previewMode, setPreviewMode] = useState<'end' | 'root'>('end');

  const selectedBranch = useMemo(
    () => branches.find((b) => b.candidateUci === selectedUci) ?? branches[0] ?? null,
    [branches, selectedUci]
  );

  const selectedEngineIds = useMemo(() => {
    const valid = config.engineIds.filter((id) => engines.some((e) => e.id === id));
    if (valid.length > 0) return valid;
    const firstEnabled = engines.find((e) => e.enabled) ?? engines[0];
    return firstEnabled ? [firstEnabled.id] : [];
  }, [config.engineIds, engines]);

  const toggleEngine = (id: string) => {
    const exists = selectedEngineIds.includes(id);
    if (exists && selectedEngineIds.length <= 1) return; // Always keep at least 1 engine
    const nextIds = exists
      ? selectedEngineIds.filter((x) => x !== id)
      : [...selectedEngineIds, id];
    onChangeConfig({ ...config, engineIds: nextIds });
  };

  const applyPreset = (preset: 'fast' | 'standard' | 'deep') => {
    if (preset === 'fast') {
      onChangeConfig({
        ...config,
        topCandidates: 3,
        repliesPerCandidate: 2,
        treeDepth: 2,
        movetimeMs: 200,
      });
    } else if (preset === 'standard') {
      onChangeConfig({
        ...config,
        topCandidates: 3,
        repliesPerCandidate: 2,
        treeDepth: 3,
        movetimeMs: 280,
      });
    } else {
      onChangeConfig({
        ...config,
        topCandidates: 4,
        repliesPerCandidate: 3,
        treeDepth: 4,
        movetimeMs: 450,
      });
    }
  };

  const progressPct =
    progressTotal > 0 ? Math.min(100, Math.round((progressStep / progressTotal) * 100)) : 8;

  const isNl = lang === 'nl';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex h-[84vh] w-full max-w-[1060px] flex-col overflow-hidden rounded-xl border border-[#3B352F] bg-[#1B1A18] text-[#ECE7DF] shadow-[0_24px_75px_rgba(0,0,0,0.78)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2B28] bg-[#161514] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C99A5B]/45 bg-[#262018]">
              <Network className="h-4.5 w-4.5 text-[#C99A5B]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-[#F4EFE6]">
                Horizon Minimax Studio
              </h2>
              <p className="text-[11px] text-[#8E877E]">
                {isNl
                  ? 'Recursieve N-ply minimax boomverkenning met multi-engine consensus & valkuildetectie.'
                  : 'Recursive N-ply minimax tree explorer with multi-engine consensus & tactical reversal detection.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Persistent Project Controls */}
            <button
              onClick={onOpenProject}
              disabled={running}
              title={isNl ? 'Open / Hervat opgeslagen Horizon-project (.json)' : 'Open / Resume saved Horizon project (.json)'}
              className="flex items-center gap-1 rounded border border-[#35302B] bg-[#211E1B] px-2 py-1 text-[11px] text-[#DCD5CA] transition hover:border-[#C99A5B] disabled:opacity-40"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#C99A5B]" />
              <span>{isNl ? 'Openen' : 'Open'}</span>
            </button>
            <button
              onClick={onSaveProject}
              disabled={running || branches.length === 0}
              title={isNl ? 'Bewaar deze analyseboom & labels als project (.json)' : 'Save this analysis tree & tags as project (.json)'}
              className="flex items-center gap-1 rounded border border-[#35302B] bg-[#211E1B] px-2 py-1 text-[11px] text-[#DCD5CA] transition hover:border-[#C99A5B] disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5 text-[#C99A5B]" />
              <span>{isNl ? 'Bewaar' : 'Save'}</span>
            </button>

            {/* Quick Depth Presets */}
            <div className="flex rounded-md border border-[#2F2B27] bg-[#1E1D1B] p-0.5 text-[11px]">
              <button
                onClick={() => applyPreset('fast')}
                disabled={running}
                className={`rounded px-2 py-1 transition ${
                  config.treeDepth === 2 && config.topCandidates === 3
                    ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                    : 'text-[#A39C92] hover:text-[#ECE7DF]'
                }`}
              >
                {isNl ? 'Snel (2 ply)' : 'Fast (2 ply)'}
              </button>
              <button
                onClick={() => applyPreset('standard')}
                disabled={running}
                className={`rounded px-2 py-1 transition ${
                  config.treeDepth === 3 && config.topCandidates === 3
                    ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                    : 'text-[#A39C92] hover:text-[#ECE7DF]'
                }`}
              >
                {isNl ? 'GM Standaard (3 ply)' : 'GM Standard (3 ply)'}
              </button>
              <button
                onClick={() => applyPreset('deep')}
                disabled={running}
                className={`rounded px-2 py-1 transition ${
                  config.treeDepth === 4
                    ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                    : 'text-[#A39C92] hover:text-[#ECE7DF]'
                }`}
              >
                {isNl ? 'Diep (4 ply)' : 'Deep (4 ply)'}
              </button>
            </div>

            <button
              onClick={onClose}
              className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Engine Selection + Tuning Controls Bar */}
        <div className="space-y-2.5 border-b border-[#2C2824] bg-[#181715] px-5 py-3 text-xs">
          {/* Row 1: Engine Multi-Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                {isNl ? 'Engines:' : 'Engines:'}
              </span>
              {engines.length === 0 ? (
                <span className="text-[11px] text-[#E59790]">
                  {isNl
                    ? 'Geen UCI-engines geconfigureerd (open Engine Beheer).'
                    : 'No UCI engines configured (open Engine Manager).'}
                </span>
              ) : (
                engines.map((eng) => {
                  const active = selectedEngineIds.includes(eng.id);
                  return (
                    <button
                      key={eng.id}
                      disabled={running}
                      onClick={() => toggleEngine(eng.id)}
                      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition ${
                        active
                          ? 'border-[#C99A5B] bg-[#2A231A] text-[#F4EFE6]'
                          : 'border-[#2E2B27] bg-[#1E1D1B] text-[#8E877E] hover:text-[#DCD5CA]'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: eng.color }}
                      />
                      <span>{eng.name}</span>
                      {active && <Check className="h-3 w-3 text-[#C99A5B]" />}
                    </button>
                  );
                })
              )}
              {selectedEngineIds.length >= 2 && (
                <span className="rounded bg-[#262018] px-2 py-0.5 text-[10.5px] font-medium text-[#E8BF84] ring-1 ring-[#C99A5B]/35">
                  {isNl ? 'Dual-Engine Consensus' : 'Dual-Engine Consensus'}
                </span>
              )}
            </div>

            {/* Start / Stop Primary Action */}
            {running ? (
              <button
                onClick={onStopExplore}
                className="flex items-center gap-1.5 rounded-md border border-[#743832] bg-[#361D1B] px-3.5 py-1.5 text-xs font-semibold text-[#F4A79F] transition hover:bg-[#492522]"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>{isNl ? 'Stop Verkenning' : 'Stop Exploration'}</span>
              </button>
            ) : (
              <button
                onClick={() => onStartExplore(false)}
                disabled={selectedEngineIds.length === 0}
                className="flex items-center gap-1.5 rounded-md bg-[#C99A5B] px-4 py-1.5 text-xs font-semibold text-[#161514] transition hover:bg-[#D7AA6B] disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{isNl ? 'Start Horizon Minimax' : 'Start Horizon Minimax'}</span>
              </button>
            )}
          </div>

          {/* Row 2: Fine-Grained Parameters */}
          <div className="flex flex-wrap items-center gap-3 text-[11.5px]">
            <label className="flex items-center gap-1.5 text-[#B5AEA4]">
              <span>{isNl ? 'Kandidaten:' : 'Candidates:'}</span>
              <select
                disabled={running}
                value={config.topCandidates}
                onChange={(e) =>
                  onChangeConfig({ ...config, topCandidates: Number(e.target.value) })
                }
                className="rounded border border-[#34302B] bg-[#141312] px-2 py-1 text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
              >
                {[2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    Top {n}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-[#B5AEA4]">
              <span>{isNl ? 'Tegenzetten:' : 'Replies:'}</span>
              <select
                disabled={running}
                value={config.repliesPerCandidate}
                onChange={(e) =>
                  onChangeConfig({ ...config, repliesPerCandidate: Number(e.target.value) })
                }
                className="rounded border border-[#34302B] bg-[#141312] px-2 py-1 text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
              >
                {[2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} / {isNl ? 'tak' : 'branch'}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-[#B5AEA4]">
              <span>{isNl ? 'Boomdiepte:' : 'Tree depth:'}</span>
              <select
                disabled={running}
                value={config.treeDepth}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    treeDepth: Number(e.target.value) as 2 | 3 | 4,
                  })
                }
                className="rounded border border-[#34302B] bg-[#141312] px-2 py-1 text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
              >
                <option value={2}>2 ply</option>
                <option value={3}>3 ply</option>
                <option value={4}>4 ply</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-[#B5AEA4]">
              <span>{isNl ? 'Denktijd:' : 'Time / node:'}</span>
              <select
                disabled={running}
                value={config.movetimeMs}
                onChange={(e) =>
                  onChangeConfig({ ...config, movetimeMs: Number(e.target.value) })
                }
                className="rounded border border-[#34302B] bg-[#141312] px-2 py-1 text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
              >
                <option value={150}>150 ms</option>
                <option value={280}>280 ms</option>
                <option value={500}>500 ms</option>
                <option value={1000}>1000 ms</option>
              </select>
            </label>

            {selectedEngineIds.length >= 2 && (
              <label className="flex items-center gap-1.5 text-[#B5AEA4]">
                <span>{isNl ? 'Consensus:' : 'Consensus:'}</span>
                <select
                  disabled={running}
                  value={config.consensusMode}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      consensusMode: e.target.value as HorizonConsensusMode,
                    })
                  }
                  className="rounded border border-[#34302B] bg-[#141312] px-2 py-1 text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
                >
                  <option value="average">{isNl ? 'Gemiddeld' : 'Average'}</option>
                  <option value="conservative">{isNl ? 'Voorzichtig (Minimax)' : 'Conservative'}</option>
                  <option value="primary">{isNl ? 'Eerste engine leidend' : 'Primary leads'}</option>
                </select>
              </label>
            )}

            <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[#CFC8BC]">
              <input
                type="checkbox"
                checked={config.autoInsertToTree}
                disabled={running}
                onChange={(e) =>
                  onChangeConfig({ ...config, autoInsertToTree: e.target.checked })
                }
                className="accent-[#C99A5B]"
              />
              <span>
                {isNl ? 'Direct invoegen in partijboom' : 'Auto-insert into Move Tree'}
              </span>
            </label>
          </div>

          {/* Live Progress Bar */}
          {running && (
            <div className="rounded-md border border-[#C99A5B]/40 bg-[#231D15] px-3 py-2">
              <div className="mb-1 flex items-center justify-between text-[11px] text-[#F2DFC2]">
                <span className="flex items-center gap-2 font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C99A5B]" />
                  <span>{status || (isNl ? 'Boomverkenning bezig...' : 'Exploring tree...')}</span>
                </span>
                <span className="font-mono text-[#E6BC82]">
                  {nodesEvaluated} {isNl ? 'stellingen' : 'positions'} · {progressPct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#161514]">
                <div
                  className="h-full bg-[#C99A5B] transition-all duration-150"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Main 2-Column Body: Ranked Minimax Candidates (Left) + Visual Preview Board (Right) */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Left: Candidates & Minimax Breakdown */}
          <div className="min-h-0 space-y-2 overflow-y-auto border-b border-[#2C2824] p-4 lg:border-r lg:border-b-0">
            {branches.length === 0 ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#342F29] p-6 text-center text-xs text-[#8E877E]">
                <GitBranch className="h-7 w-7 text-[#C99A5B]/70" />
                <p className="font-medium text-[#DCD5CA]">
                  {isNl
                    ? 'Kies hierboven je engine(s) en diepte, en klik op Start Horizon Minimax.'
                    : 'Choose your engine(s) and depth above, then click Start Horizon Minimax.'}
                </p>
                <p className="max-w-md text-[11px] text-[#8E877E]">
                  {isNl
                    ? 'Horizon berekent per kandidaatzet de sterkste tegenzetten over meerdere lagen en rekent via Minimax terug of een ogenschijnlijk sterke zet ook echt standhoudt.'
                    : 'Horizon calculates the strongest opponent defenses across multiple plies and back-propagates true Minimax evaluations to expose traps and hidden resources.'}
                </p>
              </div>
            ) : (
              branches.map((br, idx) => {
                const isSelected = selectedBranch?.candidateUci === br.candidateUci;
                const directStr = formatEval(br.directCp, br.directMate);
                const minimaxStr = formatEval(br.minimaxCp, br.minimaxMate);
                const hasSignificantSwing = Math.abs(br.swingCp) >= 35;

                return (
                  <div
                    key={br.candidateUci}
                    onClick={() => setSelectedUci(br.candidateUci)}
                    className={`cursor-pointer rounded-lg border p-3 transition ${
                      isSelected
                        ? 'border-[#C99A5B] bg-[#241F18]'
                        : 'border-[#2D2925] bg-[#181715] hover:border-[#494137]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded font-mono text-[11px] font-bold ${
                            idx === 0
                              ? 'bg-[#C99A5B] text-[#161514]'
                              : 'bg-[#28241F] text-[#B5AEA4]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#F4EFE6]">
                          {br.candidateSan}
                        </span>
                        {br.bestReplySan && (
                          <span className="font-mono text-[11px] text-[#9A938A]">
                            {isNl ? 'tegen' : 'vs'} {br.bestReplySan}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {hasSignificantSwing && (
                          <span
                            title={
                              isNl
                                ? 'Evaluatieverschil tussen 1-ply directe engine-score en diepere Minimax-boom'
                                : 'Evaluation swing between shallow 1-ply score and deeper Minimax tree'
                            }
                            className={`flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10.5px] ${
                              br.swingCp > 0
                                ? 'bg-[#1D2D22] text-[#7BD39A]'
                                : 'bg-[#311D1B] text-[#F09A94]'
                            }`}
                          >
                            {br.swingCp > 0 ? (
                              <TrendingUp className="h-3 w-3" />
                            ) : (
                              <TrendingDown className="h-3 w-3" />
                            )}
                            <span>
                              {directStr} → {minimaxStr}
                            </span>
                          </span>
                        )}
                        <span className="rounded bg-[#2A241C] px-2 py-0.5 font-mono text-xs font-bold text-[#E8BF84] ring-1 ring-[#C99A5B]/35">
                          {minimaxStr}
                        </span>
                      </div>
                    </div>

                    {/* Principal Minimax Line */}
                    <div className="mt-2 rounded bg-[#141312] px-2.5 py-1.5 font-mono text-[11px] text-[#D8D1C7]">
                      {br.principalLineSan.join(' ')}
                    </div>

                    {/* Footer: Per-engine breakdown + Quick Actions */}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[#9A938A]">
                        {br.engineScores &&
                          br.engineScores.map((es) => (
                            <span key={es.engineName} className="flex items-center gap-1">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: es.color }}
                              />
                              <span>{es.engineName}:</span>
                              <span className="font-mono text-[#CFC8BC]">
                                {formatEval(es.scoreCp, es.scoreMate)}
                              </span>
                            </span>
                          ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {/* Manual Secondant Branch Tagging */}
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          {(
                            [
                              { id: 'forced' as const, label: isNl ? 'Forcerend' : 'Must-Play', cls: 'border-[#5F9E75] bg-[#1E3326] text-[#9EE2B2]' },
                              { id: 'interesting' as const, label: isNl ? 'Idee' : 'Idea', cls: 'border-[#4A6B8C] bg-[#18222E] text-[#93C5FD]' },
                              { id: 'forbidden' as const, label: isNl ? 'Verboden' : 'Avoid', cls: 'border-[#7D3A36] bg-[#2E1918] text-[#F2A19B]' },
                            ] as const
                          ).map((tagOpt) => {
                            const active = br.tag === tagOpt.id;
                            return (
                              <button
                                key={tagOpt.id}
                                onClick={() =>
                                  onUpdateBranchMeta(br.candidateUci, {
                                    tag: active ? 'none' : tagOpt.id,
                                  })
                                }
                                className={`rounded border px-1.5 py-0.5 text-[9.5px] font-medium transition ${
                                  active
                                    ? tagOpt.cls
                                    : 'border-[#2E2B28] bg-[#181715] text-[#7E776E] hover:text-[#CFC8BC]'
                                }`}
                              >
                                {tagOpt.label}
                              </button>
                            );
                          })}
                        </div>

                        {!config.autoInsertToTree && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onInsertBranchToTree(
                                br.principalLineUci,
                                `Horizon Minimax: ${minimaxStr}`
                              );
                            }}
                            className="flex items-center gap-1 rounded border border-[#38332D] bg-[#211E1B] px-2 py-1 text-[10.5px] text-[#DCD5CA] hover:border-[#C99A5B]"
                          >
                            <Plus className="h-3 w-3 text-[#C99A5B]" />
                            <span>{isNl ? 'Invoegen' : 'Insert'}</span>
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onJumpToBranch(br.principalLineUci);
                            onClose();
                          }}
                          className="flex items-center gap-1 rounded border border-[#C99A5B]/55 bg-[#2A231A] px-2 py-1 text-[10.5px] font-medium text-[#E8BF84] hover:bg-[#362C20]"
                        >
                          <span>{isNl ? 'Open op Bord' : 'Jump to Board'}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right: Visual End-Position Inspector */}
          <div className="flex flex-col items-center justify-between bg-[#1A1917] p-4">
            <div className="w-full space-y-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold tracking-wider text-[#9A938A] uppercase">
                  {isNl ? 'Stelling-voorbeeld' : 'Position Preview'}
                </span>
                {selectedBranch && (
                  <div className="flex rounded border border-[#2E2B27] bg-[#161514] p-0.5 text-[10px]">
                    <button
                      onClick={() => setPreviewMode('root')}
                      className={`rounded px-1.5 py-0.5 ${
                        previewMode === 'root'
                          ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                          : 'text-[#9A938A]'
                      }`}
                    >
                      Start
                    </button>
                    <button
                      onClick={() => setPreviewMode('end')}
                      className={`rounded px-1.5 py-0.5 ${
                        previewMode === 'end'
                          ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                          : 'text-[#9A938A]'
                      }`}
                    >
                      {isNl ? 'Eindblad' : 'Minimax Leaf'}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-center">
                <MiniPreviewBoard
                  fen={
                    previewMode === 'end' && selectedBranch?.endFen
                      ? selectedBranch.endFen
                      : currentFen
                  }
                  pieceSet={pieceSet}
                  boardTheme={boardTheme}
                  size={252}
                  caption={
                    selectedBranch && previewMode === 'end'
                      ? `${selectedBranch.principalLineSan.join(' ')} (${formatEval(
                          selectedBranch.minimaxCp,
                          selectedBranch.minimaxMate
                        )})`
                      : isNl
                        ? 'Uitgangsstelling'
                        : 'Root position'
                  }
                />
              </div>
            </div>

            {branches.length > 0 && (
              <div className="mt-3 w-full space-y-2">
                {selectedBranch && (
                  <textarea
                    rows={4}
                    value={selectedBranch.note ?? ''}
                    onChange={(e) =>
                      onUpdateBranchMeta(selectedBranch.candidateUci, { note: e.target.value })
                    }
                    placeholder={
                      isNl
                        ? `Secondant-notitie bij ${selectedBranch.candidateSan}...`
                        : `Secondant note for ${selectedBranch.candidateSan}...`
                    }
                    className="min-h-[76px] max-h-[160px] w-full resize-y overflow-y-auto rounded border border-[#34302B] bg-[#141312] px-2.5 py-1.5 text-[11px] leading-relaxed text-[#ECE7DF] placeholder-[#6E675F] focus:border-[#C99A5B] focus:outline-none"
                  />
                )}
                <button
                  onClick={() => onStartExplore(true)}
                  disabled={running}
                  className="flex w-full items-center justify-center gap-1.5 rounded border border-[#C99A5B]/55 bg-[#2A231A] px-2.5 py-1.5 text-[11px] font-medium text-[#E8BF84] transition hover:bg-[#362C20] disabled:opacity-40"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>
                    {isNl
                      ? 'Verder Uitdiepen (behoud labels & boom)'
                      : 'Deepen Further (keep tags & tree)'}
                  </span>
                </button>
                <div className="rounded border border-[#2C2824] bg-[#161514] p-2.5 text-[11px] text-[#9A938A]">
                  <div className="flex justify-between">
                    <span>{isNl ? 'Beste Minimax-zet:' : 'Best Minimax Move:'}</span>
                    <span className="font-mono font-semibold text-[#E8BF84]">
                      {branches[0].candidateSan} (
                      {formatEval(branches[0].minimaxCp, branches[0].minimaxMate)})
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span>{isNl ? 'Boomdiepte / Stellingen:' : 'Depth / Positions:'}</span>
                    <span className="font-mono text-[#CFC8BC]">
                      {config.treeDepth} ply · {nodesEvaluated}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
