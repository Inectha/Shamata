import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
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
import React, { useEffect, useMemo, useState } from 'react';
import { playUciOnFen } from '../core/chessRules';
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
  embedded?: boolean;
  lang: LanguageId;
  currentFen: string;
  hasActiveGameContent?: boolean;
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
  onStartExplore: (mergeExisting?: boolean, boostDepth?: boolean) => void;
  onStopExplore: () => void;
  onJumpToBranch: (uciMoves: string[]) => void;
  onInsertBranchToTree: (uciMoves: string[], label: string) => void;
  onUpdateBranchMeta: (candidateUci: string, patch: { tag?: HorizonBranchTag; note?: string }) => void;
  onSaveProject: () => void;
  onExportPdf?: () => void;
  onOpenProject: () => void;
  onClose: () => void;
}

export const HorizonMinimaxModal: React.FC<HorizonMinimaxModalProps> = ({
  embedded = false,
  lang,
  currentFen,
  hasActiveGameContent = false,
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
  onExportPdf,
  onOpenProject,
  onClose,
}) => {
  const isNl = lang === 'nl';
  const [selectedUci, setSelectedUci] = useState<string>('');
  const [previewPly, setPreviewPly] = useState<number>(-1); // -1 means leaf (end), 0 means root, 1..N means ply along principalLineUci
  const [confirmAction, setConfirmAction] = useState<'restart' | 'openProject' | 'closeRunning' | null>(null);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.candidateUci === selectedUci) ?? branches[0] ?? null,
    [branches, selectedUci]
  );

  const hasTaggedOrNotedBranches = useMemo(
    () =>
      branches.some(
        (b) => (b.tag && b.tag !== 'none') || Boolean(b.note && b.note.trim().length > 0)
      ),
    [branches]
  );

  const bestRecommendedBranch = useMemo(
    () => branches.find((b) => b.tag !== 'forbidden') ?? branches[0] ?? null,
    [branches]
  );

  // Build exact ply-by-ply FEN progression for the selected branch so every move is clickable & steppable!
  const branchPositions = useMemo(() => {
    const fens: Array<{ ply: number; fen: string; label: string }> = [
      { ply: 0, fen: currentFen, label: isNl ? 'Uitgangsstelling' : 'Root position' },
    ];
    if (!selectedBranch) return fens;
    let cursorFen = currentFen;
    const walkedSans: string[] = [];
    for (let i = 0; i < selectedBranch.principalLineUci.length; i++) {
      const uci = selectedBranch.principalLineUci[i];
      const played = playUciOnFen(cursorFen, uci);
      if (!played) break;
      cursorFen = played.fen;
      walkedSans.push(played.san);
      fens.push({
        ply: i + 1,
        fen: cursorFen,
        label: walkedSans.join(' '),
      });
    }
    return fens;
  }, [currentFen, selectedBranch, isNl]);

  const maxBranchPly = Math.max(0, branchPositions.length - 1);
  const resolvedPly =
    previewPly < 0 || previewPly > maxBranchPly ? maxBranchPly : previewPly;
  const activePreviewEntry = branchPositions[resolvedPly] ?? branchPositions[0];

  useEffect(() => {
    setPreviewPly(-1);
  }, [selectedBranch?.candidateUci]);

  const handleRequestClose = () => {
    if (running) {
      setConfirmAction('closeRunning');
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (embedded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (confirmAction) {
          setConfirmAction(null);
        } else if (running) {
          setConfirmAction('closeRunning');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [embedded, confirmAction, running, onClose]);

  const selectedEngineIds = useMemo(() => {
    const valid = config.engineIds.filter((id) => engines.some((e) => e.id === id));
    if (valid.length > 0) return valid;
    const firstEnabled = engines.find((e) => e.enabled) ?? engines[0];
    return firstEnabled ? [firstEnabled.id] : [];
  }, [config.engineIds, engines]);

  const toggleEngine = (id: string) => {
    const exists = selectedEngineIds.includes(id);
    if (exists && selectedEngineIds.length <= 1) return;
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

  const innerPanel = (
      <div
        className={
          embedded
            ? 'flex h-full w-full flex-col overflow-hidden bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)]'
            : 'flex h-[86vh] w-full max-w-[1080px] flex-col overflow-hidden rounded-xl border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-[0_24px_75px_rgba(0,0,0,0.78)]'
        }
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C99A5B]/45 bg-sh-elevated">
              <Network className="h-4.5 w-4.5 text-sh-accent-text" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-[var(--sh-text-primary)]">
                Horizon Minimax Studio
              </h2>
              <p className="text-[11px] text-[var(--sh-text-muted)]">
                {isNl
                  ? 'Recursieve N-ply minimax boomverkenning met warme NNUE-workers, consensus & valkuildetectie.'
                  : 'Recursive N-ply minimax tree explorer with warm NNUE workers, consensus & trap detection.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {confirmAction === 'openProject' ? (
              <div className="flex items-center gap-1 rounded border border-[#C99A5B]/55 bg-[#2A2218] px-2 py-1 text-[11px]">
                <span className="text-[#F2DFC2]">
                  {isNl ? 'Huidige partij vervangen?' : 'Replace current game?'}
                </span>
                <button
                  onClick={() => {
                    setConfirmAction(null);
                    onOpenProject();
                  }}
                  className="rounded bg-[#C99A5B] px-2 py-0.5 font-semibold text-[#161514]"
                >
                  {isNl ? 'Ja, open' : 'Yes, open'}
                </button>
                <button
                  onClick={() => setConfirmAction(null)}
                  className="rounded px-1.5 py-0.5 text-sh-secondary hover:text-white"
                >
                  ✕
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  if (hasActiveGameContent || hasTaggedOrNotedBranches) {
                    setConfirmAction('openProject');
                  } else {
                    onOpenProject();
                  }
                }}
                disabled={running}
                title={
                  isNl
                    ? 'Open / Hervat opgeslagen Horizon-project (.json)'
                    : 'Open / Resume saved Horizon project (.json)'
                }
                className="flex items-center gap-1 rounded border border-sh-border-strong bg-sh-elevated px-2 py-1 text-[11px] text-sh-secondary transition hover:border-sh-accent disabled:opacity-40"
              >
                <FolderOpen className="h-3.5 w-3.5 text-sh-accent-text" />
                <span>{isNl ? 'Openen' : 'Open'}</span>
              </button>
            )}

            <button
              onClick={onSaveProject}
              disabled={running || branches.length === 0}
              title={
                isNl
                  ? 'Bewaar deze analyseboom & labels als project (.json)'
                  : 'Save this analysis tree & tags as project (.json)'
              }
              className="flex items-center gap-1 rounded border border-sh-border-strong bg-sh-elevated px-2 py-1 text-[11px] text-sh-secondary transition hover:border-sh-accent disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5 text-sh-accent-text" />
              <span>{isNl ? 'Bewaar' : 'Save'}</span>
            </button>

            {onExportPdf && (
              <button
                onClick={onExportPdf}
                disabled={running || branches.length === 0}
                title={
                  isNl
                    ? 'Exporteer Horizon Minimax Analyse-Dossier als .PDF'
                    : 'Export Horizon Minimax Analytical Dossier as .PDF'
                }
                className="flex items-center gap-1 rounded border border-sh-border-strong bg-sh-elevated px-2 py-1 text-[11px] text-sh-secondary transition hover:border-sh-accent disabled:opacity-40"
              >
                <FileText className="h-3.5 w-3.5 text-sh-accent-text" />
                <span>PDF</span>
              </button>
            )}

            <div className="flex rounded-md border border-sh-border-subtle bg-sh-panel p-0.5 text-[11px]">
              <button
                onClick={() => applyPreset('fast')}
                disabled={running}
                className={`rounded px-2 py-1 transition ${
                  config.treeDepth === 2 && config.topCandidates === 3
                    ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                    : 'text-[#A39C92] hover:text-sh-primary'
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
                    : 'text-[#A39C92] hover:text-sh-primary'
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
                    : 'text-[#A39C92] hover:text-sh-primary'
                }`}
              >
                {isNl ? 'Diep (4 ply)' : 'Deep (4 ply)'}
              </button>
            </div>

            {!embedded &&
              (confirmAction === 'closeRunning' ? (
                <div className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px]">
                  <span className="text-[var(--sh-text-primary)]">
                    {isNl ? 'Verkenning afbreken?' : 'Abort exploration?'}
                  </span>
                  <button
                    onClick={() => {
                      setConfirmAction(null);
                      onStopExplore();
                      onClose();
                    }}
                    className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-2 py-0.5 font-semibold text-[var(--sh-text-primary)] hover:border-[var(--sh-status-danger-border)] hover:text-[var(--sh-status-danger)]"
                  >
                    {isNl ? 'Stop & Sluit' : 'Stop & Close'}
                  </button>
                  <button
                    onClick={() => setConfirmAction(null)}
                    className="px-1 text-[var(--sh-text-secondary)]"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleRequestClose}
                  className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              ))}
          </div>
        </div>

        {/* Engine Selection + Tuning Controls Bar */}
        <div className="space-y-2.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-5 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                Engines:
              </span>
              {engines.length === 0 ? (
                <span className="text-[11px] text-[var(--sh-status-danger)]">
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
                          ? 'border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] text-[var(--sh-text-primary)]'
                          : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: eng.color }}
                      />
                      <span>{eng.name}</span>
                      {active && <Check className="h-3 w-3 text-[var(--sh-accent-text)]" />}
                    </button>
                  );
                })
              )}
              {selectedEngineIds.length >= 2 && (
                <span className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--sh-accent-text)]">
                  Dual-Engine Consensus
                </span>
              )}
            </div>

            {running ? (
              <button
                onClick={onStopExplore}
                className="flex items-center gap-1.5 rounded-md border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--sh-text-primary)] transition hover:border-[var(--sh-status-danger-border)] hover:text-[var(--sh-status-danger)]"
              >
                <Square className="h-3 w-3 text-[var(--sh-text-muted)]" />
                <span>{isNl ? 'Stop Verkenning' : 'Stop Exploration'}</span>
              </button>
            ) : confirmAction === 'restart' ? (
              <div className="flex items-center gap-1.5 rounded-md border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px]">
                <span className="text-[var(--sh-text-primary)]">
                  {isNl ? 'Labels/notities wissen?' : 'Clear tags & notes?'}
                </span>
                <button
                  onClick={() => {
                    setConfirmAction(null);
                    onStartExplore(false);
                  }}
                  className="rounded border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-2 py-0.5 font-semibold text-[var(--sh-text-primary)]"
                >
                  {isNl ? 'Nieuw starten' : 'Start fresh'}
                </button>
                <button
                  onClick={() => {
                    setConfirmAction(null);
                    onStartExplore(true);
                  }}
                  className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-2 py-0.5 text-[var(--sh-text-secondary)]"
                >
                  {isNl ? 'Behoud labels' : 'Keep tags'}
                </button>
                <button
                  onClick={() => setConfirmAction(null)}
                  className="px-1 text-[var(--sh-text-muted)]"
                >
                  ✕
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  if (hasTaggedOrNotedBranches) {
                    setConfirmAction('restart');
                  } else {
                    onStartExplore(false);
                  }
                }}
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
            <label className="flex items-center gap-1.5 text-sh-secondary">
              <span>{isNl ? 'Kandidaten:' : 'Candidates:'}</span>
              <select
                disabled={running}
                value={config.topCandidates}
                onChange={(e) =>
                  onChangeConfig({ ...config, topCandidates: Number(e.target.value) })
                }
                className="rounded border border-sh-border-strong bg-sh-app px-2 py-1 text-sh-primary focus:border-sh-accent focus:outline-none"
              >
                {[2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    Top {n}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-sh-secondary">
              <span>{isNl ? 'Tegenzetten:' : 'Replies:'}</span>
              <select
                disabled={running}
                value={config.repliesPerCandidate}
                onChange={(e) =>
                  onChangeConfig({ ...config, repliesPerCandidate: Number(e.target.value) })
                }
                className="rounded border border-sh-border-strong bg-sh-app px-2 py-1 text-sh-primary focus:border-sh-accent focus:outline-none"
              >
                {[2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} / {isNl ? 'tak' : 'branch'}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-sh-secondary">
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
                className="rounded border border-sh-border-strong bg-sh-app px-2 py-1 text-sh-primary focus:border-sh-accent focus:outline-none"
              >
                <option value={2}>2 ply</option>
                <option value={3}>3 ply</option>
                <option value={4}>4 ply</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-sh-secondary">
              <span>{isNl ? 'Denktijd:' : 'Time / node:'}</span>
              <select
                disabled={running}
                value={config.movetimeMs}
                onChange={(e) =>
                  onChangeConfig({ ...config, movetimeMs: Number(e.target.value) })
                }
                className="rounded border border-sh-border-strong bg-sh-app px-2 py-1 text-sh-primary focus:border-sh-accent focus:outline-none"
              >
                <option value={150}>150 ms</option>
                <option value={280}>280 ms</option>
                <option value={500}>500 ms</option>
                <option value={1000}>1000 ms</option>
              </select>
            </label>

            {selectedEngineIds.length >= 2 && (
              <label className="flex items-center gap-1.5 text-sh-secondary">
                <span>Consensus:</span>
                <select
                  disabled={running}
                  value={config.consensusMode}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      consensusMode: e.target.value as HorizonConsensusMode,
                    })
                  }
                  className="rounded border border-sh-border-strong bg-sh-app px-2 py-1 text-sh-primary focus:border-sh-accent focus:outline-none"
                >
                  <option value="average">{isNl ? 'Gemiddeld' : 'Average'}</option>
                  <option value="conservative">{isNl ? 'Voorzichtig (Minimax)' : 'Conservative'}</option>
                  <option value="primary">{isNl ? 'Eerste engine leidend' : 'Primary leads'}</option>
                </select>
              </label>
            )}

            <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-sh-secondary">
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

          {running && (
            <div className="rounded-md border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-3 py-2">
              <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--sh-text-primary)]">
                <span className="flex items-center gap-2 font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--sh-accent-text)]" />
                  <span>{status || (isNl ? 'Boomverkenning bezig...' : 'Exploring tree...')}</span>
                </span>
                <span className="font-mono text-[var(--sh-accent-text)]">
                  {nodesEvaluated} {isNl ? 'stellingen' : 'positions'} · {progressPct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--sh-bg-subtle)]">
                <div
                  className="h-full bg-[var(--shamata-accent,#C99A5B)] transition-all duration-150"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Main 2-Column Body: Ranked Minimax Candidates (Left) + Visual Preview Board (Right) */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px]">
          {/* Left: Candidates & Minimax Breakdown */}
          <div className="min-h-0 space-y-2 overflow-y-auto border-b border-[var(--sh-border-subtle)] p-4 lg:border-r lg:border-b-0">
            {branches.length === 0 ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--sh-border-strong)] p-6 text-center text-xs text-[var(--sh-text-muted)]">
                <GitBranch className="h-7 w-7 text-[var(--sh-accent-text)] opacity-75" />
                <p className="font-medium text-[var(--sh-text-primary)]">
                  {isNl
                    ? 'Kies hierboven je engine(s) en diepte, en klik op Start Horizon Minimax.'
                    : 'Choose your engine(s) and depth above, then click Start Horizon Minimax.'}
                </p>
                <p className="max-w-md text-[11px] text-[var(--sh-text-muted)]">
                  {isNl
                    ? 'Horizon berekent per kandidaatzet de sterkste tegenzetten over meerdere lagen en rekent via Minimax terug of een ogenschijnlijk sterke zet ook echt standhoudt.'
                    : 'Horizon calculates the strongest opponent defenses across multiple plies and back-propagates true Minimax evaluations to expose traps and hidden resources.'}
                </p>
              </div>
            ) : (
              branches.map((br, idx) => {
                const isSelected = selectedBranch?.candidateUci === br.candidateUci;
                const isForbidden = br.tag === 'forbidden';
                const directStr = formatEval(br.directCp, br.directMate);
                const minimaxStr = formatEval(br.minimaxCp, br.minimaxMate);
                const hasSignificantSwing = Math.abs(br.swingCp) >= 35;

                return (
                  <div
                    key={br.candidateUci}
                    onClick={() => setSelectedUci(br.candidateUci)}
                    className={`cursor-pointer rounded-lg border p-3 transition ${
                      isSelected
                        ? 'border-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))] bg-[var(--sh-bg-elevated)]'
                        : isForbidden
                          ? 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] opacity-75 hover:opacity-95'
                          : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] hover:border-[var(--sh-border-strong)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded font-mono text-[11px] font-bold ${
                            bestRecommendedBranch?.candidateUci === br.candidateUci && !isForbidden
                              ? 'border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] text-[var(--sh-text-primary)]'
                              : 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span
                          className={`font-mono text-sm font-bold ${
                            isForbidden
                              ? 'text-[var(--sh-text-muted)] line-through'
                              : 'text-[var(--sh-text-primary)]'
                          }`}
                        >
                          {br.candidateSan}
                        </span>
                        {br.bestReplySan && (
                          <span className="font-mono text-[11px] text-[var(--sh-text-muted)]">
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
                            className="flex items-center gap-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--sh-text-secondary)]"
                          >
                            {br.swingCp > 0 ? (
                              <TrendingUp className="h-3 w-3 text-[var(--sh-accent-text)]" />
                            ) : (
                              <TrendingDown className="h-3 w-3 text-[var(--sh-status-danger)]" />
                            )}
                            <span>
                              {directStr} → {minimaxStr}
                            </span>
                          </span>
                        )}
                        <span className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--sh-accent-text)]">
                          {minimaxStr}
                        </span>
                      </div>
                    </div>

                    {/* Interactive Clickable Principal Minimax Line */}
                    <div className="mt-2 flex flex-wrap items-center gap-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--sh-text-secondary)]">
                      {br.principalLineSan.map((san, plyIdx) => {
                        const targetPly = plyIdx + 1;
                        const activeMove = isSelected && resolvedPly === targetPly;
                        return (
                          <button
                            key={`${br.candidateUci}_ply_${targetPly}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedUci(br.candidateUci);
                              setPreviewPly(targetPly);
                            }}
                            className={`rounded px-1.5 py-0.5 transition ${
                              activeMove
                                ? 'bg-[var(--sh-primary-bg)] font-bold text-[var(--sh-text-primary)] ring-1 ring-[var(--sh-primary-border)]'
                                : 'text-[var(--sh-text-secondary)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
                            }`}
                          >
                            {san}
                          </button>
                        );
                      })}
                    </div>

                    {/* Footer: Per-engine candidate score breakdown + Quick Actions */}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--sh-text-muted)]">
                        {br.engineScores &&
                          br.engineScores.map((es, esIdx) => (
                            <span
                              key={`${es.engineId || es.engineName}_${esIdx}`}
                              className="flex items-center gap-1"
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: es.color }}
                              />
                              <span>{es.engineName}:</span>
                              <span className="font-mono text-[var(--sh-text-secondary)]">
                                {formatEval(es.scoreCp, es.scoreMate)}
                              </span>
                            </span>
                          ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          {(
                            [
                              {
                                id: 'forced' as const,
                                label: isNl ? 'Forcerend' : 'Must-Play',
                                cls: 'border-[var(--sh-accent-text)]/55 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]',
                              },
                              {
                                id: 'interesting' as const,
                                label: isNl ? 'Idee' : 'Idea',
                                cls: 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]',
                              },
                              {
                                id: 'forbidden' as const,
                                label: isNl ? 'Verboden' : 'Avoid',
                                cls: 'border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] text-[var(--sh-status-danger)]',
                              },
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
                                    : 'border-sh-border-subtle bg-sh-surface text-[#7E776E] hover:text-sh-secondary'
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
                            className="flex items-center gap-1 rounded border border-[#38332D] bg-sh-elevated px-2 py-1 text-[10.5px] text-sh-secondary hover:border-sh-accent"
                          >
                            <Plus className="h-3 w-3 text-sh-accent-text" />
                            <span>{isNl ? 'Invoegen' : 'Insert'}</span>
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onJumpToBranch(br.principalLineUci.slice(0, Math.max(1, resolvedPly)));
                            onClose();
                          }}
                          className="flex items-center gap-1 rounded border border-[#C99A5B]/55 bg-sh-elevated px-2 py-1 text-[10.5px] font-medium text-sh-accent-text hover:bg-[#362C20]"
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

          {/* Right: Interactive Ply-by-Ply Position Inspector */}
          <div className="flex flex-col items-center justify-between bg-[#1A1917] p-4">
            <div className="w-full space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold tracking-wider text-sh-muted uppercase">
                  {isNl ? 'Stelling-voorbeeld' : 'Position Preview'}
                </span>
                {selectedBranch && maxBranchPly > 0 && (
                  <div className="flex items-center gap-1 rounded border border-[#2E2B27] bg-sh-subtle p-0.5 text-[10px]">
                    <button
                      onClick={() => setPreviewPly(0)}
                      className={`rounded px-1.5 py-0.5 ${
                        resolvedPly === 0
                          ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                          : 'text-sh-muted hover:text-sh-primary'
                      }`}
                    >
                      Start
                    </button>
                    <button
                      onClick={() => setPreviewPly(Math.max(0, resolvedPly - 1))}
                      disabled={resolvedPly <= 0}
                      className="rounded p-0.5 text-sh-secondary hover:text-white disabled:opacity-35"
                      title={isNl ? 'Vorige ply' : 'Previous ply'}
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                    <span className="px-1 font-mono text-sh-secondary">
                      {resolvedPly}/{maxBranchPly}
                    </span>
                    <button
                      onClick={() => setPreviewPly(Math.min(maxBranchPly, resolvedPly + 1))}
                      disabled={resolvedPly >= maxBranchPly}
                      className="rounded p-0.5 text-sh-secondary hover:text-white disabled:opacity-35"
                      title={isNl ? 'Volgende ply' : 'Next ply'}
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => setPreviewPly(maxBranchPly)}
                      className={`rounded px-1.5 py-0.5 ${
                        resolvedPly === maxBranchPly
                          ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                          : 'text-sh-muted hover:text-sh-primary'
                      }`}
                    >
                      {isNl ? 'Blad' : 'Leaf'}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-center">
                <MiniPreviewBoard
                  fen={activePreviewEntry?.fen ?? currentFen}
                  pieceSet={pieceSet}
                  boardTheme={boardTheme}
                  size={248}
                  caption={
                    selectedBranch && resolvedPly > 0
                      ? `${activePreviewEntry.label} (${formatEval(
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
                    rows={3}
                    value={selectedBranch.note ?? ''}
                    onChange={(e) =>
                      onUpdateBranchMeta(selectedBranch.candidateUci, { note: e.target.value })
                    }
                    placeholder={
                      isNl
                        ? `Secondant-notitie bij ${selectedBranch.candidateSan}...`
                        : `Secondant note for ${selectedBranch.candidateSan}...`
                    }
                    className="min-h-[68px] max-h-[140px] w-full resize-y overflow-y-auto rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 text-[11px] leading-relaxed text-sh-primary placeholder-[#6E675F] focus:border-sh-accent focus:outline-none"
                  />
                )}
                <button
                  onClick={() => onStartExplore(true, true)}
                  disabled={running}
                  className="flex w-full items-center justify-center gap-1.5 rounded border border-[#C99A5B]/55 bg-sh-elevated px-2.5 py-1.5 text-[11px] font-medium text-sh-accent-text transition hover:bg-[#362C20] disabled:opacity-40"
                  title={
                    isNl
                      ? 'Verdiept alle niet-verboden takken (+1 ply of 1.5x denktijd) met behoud van labels & notities'
                      : 'Deepens all non-avoided branches (+1 ply or 1.5x time) while preserving tags & notes'
                  }
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>
                    {isNl
                      ? 'Verder Uitdiepen (sla Verboden over)'
                      : 'Deepen Further (skip Avoided)'}
                  </span>
                </button>
                <div className="rounded border border-sh-border-subtle bg-sh-subtle p-2.5 text-[11px] text-sh-muted">
                  <div className="flex justify-between">
                    <span>{isNl ? 'Beste Minimax-zet:' : 'Best Minimax Move:'}</span>
                    <span className="font-mono font-semibold text-sh-accent-text">
                      {bestRecommendedBranch
                        ? `${bestRecommendedBranch.candidateSan} (${formatEval(
                            bestRecommendedBranch.minimaxCp,
                            bestRecommendedBranch.minimaxMate
                          )})`
                        : '—'}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span>{isNl ? 'Boomdiepte / Stellingen:' : 'Depth / Positions:'}</span>
                    <span className="font-mono text-sh-secondary">
                      {config.treeDepth} ply · {nodesEvaluated}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
  );

  if (embedded) return innerPanel;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-[2px]"
      onClick={handleRequestClose}
    >
      {innerPanel}
    </div>
  );
};
