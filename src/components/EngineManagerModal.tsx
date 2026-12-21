import {
  CheckCircle2,
  Cloud,
  Cpu,
  FileSearch,
  FolderOpen,
  FolderSearch,
  Gauge,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { queryCloudEngine } from '../core/cloudEngine';
import { DEFAULT_CLOUD_ENGINES } from '../core/cloudEngine';
import { INITIAL_FEN } from '../core/chessRules';
import { computeEngineAutotune, fetchHardwareProfile } from '../core/engineAutotune';
import { t } from '../core/i18n';
import {
  applyShamataProfile,
  isShamataEngineConfig,
  SHAMATA_PROFILES,
} from '../core/shamataProfiles';
import type {
  CloudEngineConfig,
  DiscoveredEngine,
  EngineConfig,
  LanguageId,
  UciOptionDescriptor,
} from '../types/chess';

interface EngineManagerModalProps {
  lang: LanguageId;
  engines: EngineConfig[];
  cloudEngines: CloudEngineConfig[];
  discoveredEngines: DiscoveredEngine[];
  onClose: () => void;
  onUpdateEngines: (engines: EngineConfig[]) => void;
  onUpdateCloudEngines: (cloudEngines: CloudEngineConfig[]) => void;
  onAddEngineExe: () => Promise<EngineConfig | null>;
  onScanEngineDir: () => Promise<void>;
  onAddDiscoveredEngine: (disc: DiscoveredEngine) => Promise<EngineConfig | null>;
  onProbeEngine: (engineId: string) => Promise<void>;
  onSelectSyzygyDir: (engineId: string) => Promise<void>;
}

const ARROW_SWATCHES = ['#C99A5B', '#6FA3B8', '#88AE78', '#B884A6', '#D47B6A', '#A89F91'];

const CORE_OPTION_NAMES = new Set([
  'threads',
  'hash',
  'multipv',
  'syzygypath',
  'uci_showwdl',
]);

const DEFAULT_SHAMATA_NET_PILL = 'gen11_c768.nnue';

function isBundledShamataEngine(eng: EngineConfig): boolean {
  if (!isShamataEngineConfig(eng)) return false;
  return (
    eng.id === 'eng_shamata_native' ||
    /[\\/](?:resources[\\/])?engines[\\/]shamata(?:\.exe)?$/i.test(eng.path) ||
    /[\\/]Shamata-[^\\/]+[\\/]/i.test(eng.path)
  );
}

function getShamataNetPillLabel(eng: EngineConfig): string {
  const customEvalFile =
    typeof eng.customOptions?.EvalFile === 'string' ? eng.customOptions.EvalFile.trim() : '';
  const probedEvalOpt = eng.probedOptions?.find(
    (o) => o.name.toLowerCase() === 'evalfile'
  )?.defaultValue;
  const raw = customEvalFile || (typeof probedEvalOpt === 'string' ? probedEvalOpt.trim() : '');
  const base = raw.split(/[\\/]/).pop()?.trim() ?? '';
  if (base && /\.nnue$/i.test(base) && !/bootstrap/i.test(base)) {
    return base;
  }
  return DEFAULT_SHAMATA_NET_PILL;
}

export const EngineManagerModal: React.FC<EngineManagerModalProps> = ({
  lang,
  engines,
  cloudEngines,
  discoveredEngines,
  onClose,
  onUpdateEngines,
  onUpdateCloudEngines,
  onAddEngineExe,
  onScanEngineDir,
  onAddDiscoveredEngine,
  onProbeEngine,
  onSelectSyzygyDir,
}) => {
  const [activeTab, setActiveTab] = useState<'local' | 'cloud'>('local');
  const [selectedId, setSelectedId] = useState<string>(engines[0]?.id ?? '');
  const [probingId, setProbingId] = useState<string | null>(null);
  const [optionQuery, setOptionQuery] = useState('');
  const [testingCloudId, setTestingCloudId] = useState<string | null>(null);
  const [cloudTestResult, setCloudTestResult] = useState<Record<string, string>>({});
  const [newCloudName, setNewCloudName] = useState('');
  const [newCloudUrl, setNewCloudUrl] = useState('');
  const [newCloudKey, setNewCloudKey] = useState('');

  const selected = useMemo(
    () => engines.find((e) => e.id === selectedId) ?? engines[0] ?? null,
    [engines, selectedId]
  );

  // Auto-probe selected engine once if it has no cached UCI option descriptors yet
  useEffect(() => {
    if (!selected) return;
    if (selected.probedOptions && selected.probedOptions.length > 0) return;
    if (probingId === selected.id) return;
    let active = true;
    setProbingId(selected.id);
    onProbeEngine(selected.id).finally(() => {
      if (active) setProbingId(null);
    });
    return () => {
      active = false;
    };
  }, [selected?.id]);

  const updateSelected = (patch: Partial<EngineConfig>) => {
    if (!selected) return;
    onUpdateEngines(engines.map((e) => (e.id === selected.id ? { ...e, ...patch } : e)));
  };

  const setCustomOption = (optName: string, val: string | number | boolean, defaultVal?: string | number | boolean) => {
    if (!selected) return;
    const nextCustom = { ...(selected.customOptions ?? {}) };
    if (defaultVal !== undefined && String(val) === String(defaultVal)) {
      delete nextCustom[optName];
    } else {
      nextCustom[optName] = val;
    }
    updateSelected({ customOptions: nextCustom });
  };

  const handleResetDefaults = () => {
    if (!selected) return;
    updateSelected({
      threads: 2,
      hash: 256,
      multiPv: 3,
      syzygyPath: '',
      customOptions: {},
    });
  };

  const handleRemoveSelected = () => {
    if (!selected) return;
    const remaining = engines.filter((e) => e.id !== selected.id);
    onUpdateEngines(remaining);
    setSelectedId(remaining[0]?.id ?? '');
  };

  const handleBrowseOptionPath = async (opt: UciOptionDescriptor) => {
    if (!window.shamata) return;
    const lower = opt.name.toLowerCase();
    const chosen =
      lower.includes('path') || lower.includes('dir') || lower.includes('folder')
        ? await window.shamata.selectSyzygyDirectory()
        : await window.shamata.selectAnyFile(opt.name);
    if (chosen) {
      setCustomOption(opt.name, chosen, opt.defaultValue);
    }
  };

  const filteredAdvancedOptions = useMemo(() => {
    const list = (selected?.probedOptions ?? []).filter(
      (opt) => opt.type !== 'button' && !CORE_OPTION_NAMES.has(opt.name.toLowerCase())
    );
    const q = optionQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((opt) => opt.name.toLowerCase().includes(q));
  }, [selected?.probedOptions, optionQuery]);

  const unaddedDiscovered = useMemo(
    () =>
      discoveredEngines.filter(
        (d) => !engines.some((e) => e.path.toLowerCase() === d.path.toLowerCase())
      ),
    [discoveredEngines, engines]
  );

  const [autotuning, setAutotuning] = useState(false);
  const [autotuneNote, setAutotuneNote] = useState<string | null>(null);

  const handleAutoTuneSelected = async () => {
    if (!selected) return;
    setAutotuning(true);
    setAutotuneNote(null);
    try {
      const hw = await fetchHardwareProfile();
      const activeCount = Math.max(1, engines.filter((e) => e.enabled).length);
      const tuned = computeEngineAutotune({
        hardware: hw,
        engineName: selected.name,
        enginePath: selected.path,
        mode: 'analysis',
        concurrentSlots: activeCount,
      });
      updateSelected({
        threads: tuned.threads,
        hash: tuned.hashMb,
      });
      setAutotuneNote(lang === 'nl' ? tuned.explanationNl : tuned.explanationEn);
    } finally {
      setAutotuning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex h-[84vh] w-full max-w-[980px] flex-col overflow-hidden rounded-xl border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-5 py-3">
          <div className="flex items-center gap-2.5">
            {activeTab === 'cloud' ? (
              <Cloud className="h-5 w-5 text-[var(--sh-accent-text)]" />
            ) : (
              <Cpu className="h-5 w-5 text-sh-accent-text" />
            )}
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-[var(--sh-text-primary)]">
                {t(lang, 'engineMgrTitle')}
              </h2>
              <p className="text-[11px] text-[var(--sh-text-muted)]">{t(lang, 'engineMgrSubtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-md border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-0.5 text-[11px]">
              <button
                onClick={() => setActiveTab('local')}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1 transition ${
                  activeTab === 'local'
                    ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                    : 'text-[var(--sh-text-secondary)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                <Cpu className="h-3.5 w-3.5" />
                <span>{lang === 'nl' ? `Lokale UCI (${engines.length})` : `Local UCI (${engines.length})`}</span>
              </button>
              <button
                onClick={() => setActiveTab('cloud')}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1 transition ${
                  activeTab === 'cloud'
                    ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                    : 'text-[var(--sh-text-secondary)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                <Cloud className="h-3.5 w-3.5" />
                <span>
                  {lang === 'nl'
                    ? `Cloud Engines (${cloudEngines.filter((c) => c.enabled).length})`
                    : `Cloud Engines (${cloudEngines.filter((c) => c.enabled).length})`}
                </span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {activeTab === 'cloud' ? (
          <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
            <div className="rounded-lg border border-sh-border-strong bg-sh-surface p-3.5 text-[11.5px] text-sh-secondary">
              {lang === 'nl'
                ? 'Combineer lokale Stockfish/Lc0 met gratis Cloud Engines (Lichess Cloud & ChessDB) of koppel je eigen Secondant Cloud-server via HTTP/HTTPS.'
                : 'Combine local Stockfish/Lc0 with free Cloud Engines (Lichess Cloud & ChessDB) or connect your private Secondant Cloud Engine server over HTTP/HTTPS.'}
            </div>

            <div className="space-y-2.5">
              {cloudEngines.map((ce) => (
                <div
                  key={ce.id}
                  className="rounded-lg border border-sh-border-subtle bg-[#171615] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={ce.enabled}
                        onChange={(e) =>
                          onUpdateCloudEngines(
                            cloudEngines.map((item) =>
                              item.id === ce.id ? { ...item, enabled: e.target.checked } : item
                            )
                          )
                        }
                        className="accent-[#C99A5B]"
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: ce.color }}
                      />
                      <span className="font-semibold text-sh-primary">{ce.name}</span>
                      <span className="rounded bg-[#25221E] px-1.5 py-0.5 font-mono text-[10px] text-sh-muted uppercase">
                        {ce.provider}
                      </span>
                    </label>

                    <div className="flex items-center gap-2">
                      <select
                        value={ce.multiPv}
                        onChange={(e) =>
                          onUpdateCloudEngines(
                            cloudEngines.map((item) =>
                              item.id === ce.id
                                ? { ...item, multiPv: Number(e.target.value) }
                                : item
                            )
                          )
                        }
                        className="rounded border border-sh-border-strong bg-sh-app px-2 py-1 text-[11px] text-sh-primary"
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            MultiPV {n}
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={async () => {
                          setTestingCloudId(ce.id);
                          const st = await queryCloudEngine(ce, INITIAL_FEN);
                          setTestingCloudId(null);
                          setCloudTestResult((prev) => ({
                            ...prev,
                            [ce.id]:
                              st.status === 'error'
                                ? `Fout: ${st.error}`
                                : `OK · d${st.depth} · ${st.lines.length} PV`,
                          }));
                        }}
                        disabled={testingCloudId === ce.id}
                        className="flex items-center gap-1 rounded border border-[#38332D] bg-[#24211E] px-2.5 py-1 text-[11px] text-sh-accent-text hover:border-sh-accent"
                      >
                        {testingCloudId === ce.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        <span>{lang === 'nl' ? 'Test' : 'Test'}</span>
                      </button>

                      <button
                        onClick={() =>
                          onUpdateCloudEngines(cloudEngines.filter((x) => x.id !== ce.id))
                        }
                        title={lang === 'nl' ? 'Cloud engine verwijderen' : 'Remove cloud engine'}
                        className="rounded border border-[#462926] bg-[#241817] p-1 text-[#E59790] hover:border-[#E59790]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {ce.endpointUrl && (
                    <div className="mt-1.5 font-mono text-[10.5px] text-sh-muted">
                      {ce.endpointUrl}
                    </div>
                  )}
                  {cloudTestResult[ce.id] && (
                    <div className="mt-1.5 font-mono text-[10.5px] text-[#9CCBA8]">
                      {cloudTestResult[ce.id]}
                    </div>
                  )}
                </div>
              ))}
              {cloudEngines.length < DEFAULT_CLOUD_ENGINES.length && (
                <div className="flex justify-end">
                  <button
                    onClick={() => {
                      const existingIds = new Set(cloudEngines.map((c) => c.id));
                      const restored = [
                        ...cloudEngines,
                        ...DEFAULT_CLOUD_ENGINES.filter((d) => !existingIds.has(d.id)),
                      ];
                      onUpdateCloudEngines(restored);
                    }}
                    className="flex items-center gap-1.5 rounded border border-sh-border-strong bg-[#22201E] px-2.5 py-1 text-[11px] text-[#D8D1C7] hover:border-sh-accent"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>
                      {lang === 'nl'
                        ? 'Standaard Cloud Engines herstellen'
                        : 'Restore Default Cloud Engines'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Add Custom Remote / Secondant Cloud Engine */}
            <div className="rounded-lg border border-[#3B342B] bg-sh-subtle p-4">
              <div className="mb-2.5 font-semibold text-sh-accent-text">
                {lang === 'nl'
                  ? '+ Koppel Eigen Cloud Engine / Secondant Server'
                  : '+ Connect Custom Cloud / Secondant Engine'}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={newCloudName}
                  onChange={(e) => setNewCloudName(e.target.value)}
                  placeholder={lang === 'nl' ? 'Naam (bijv. Secondant 128-Core)' : 'Name (e.g. Secondant Server)'}
                  className="rounded border border-sh-border-strong bg-sh-panel px-2.5 py-1.5 text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
                />
                <input
                  type="text"
                  value={newCloudUrl}
                  onChange={(e) => setNewCloudUrl(e.target.value)}
                  placeholder="https://server.example.com/uci-eval"
                  className="rounded border border-sh-border-strong bg-sh-panel px-2.5 py-1.5 font-mono text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
                />
                <input
                  type="password"
                  value={newCloudKey}
                  onChange={(e) => setNewCloudKey(e.target.value)}
                  placeholder={lang === 'nl' ? 'Optioneel Bearer API-token' : 'Optional Bearer API Key'}
                  className="rounded border border-sh-border-strong bg-sh-panel px-2.5 py-1.5 font-mono text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[10.5px] text-[#7E776E]">
                  {lang === 'nl'
                    ? 'Ondersteunt POST JSON ({ fen, multiPv, movetimeMs }) → { lines } of ruwe UCI info-tekst.'
                    : 'Supports POST JSON ({ fen, multiPv, movetimeMs }) → { lines } or raw UCI info lines.'}
                </span>
                <button
                  disabled={!newCloudUrl.trim()}
                  onClick={() => {
                    const cleanUrl = newCloudUrl.trim();
                    if (!cleanUrl) return;
                    const created: CloudEngineConfig = {
                      id: `cloud_custom_${Date.now().toString(36)}`,
                      name: newCloudName.trim() || cleanUrl,
                      provider: 'custom',
                      enabled: true,
                      color: '#D8B4FE',
                      multiPv: 3,
                      endpointUrl: cleanUrl,
                      apiKey: newCloudKey.trim() || undefined,
                    };
                    onUpdateCloudEngines([...cloudEngines, created]);
                    setNewCloudName('');
                    setNewCloudUrl('');
                    setNewCloudKey('');
                  }}
                  className="flex items-center gap-1 rounded bg-[#C99A5B] px-3 py-1.5 text-xs font-semibold text-[#161514] hover:bg-[#D7AA6B] disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{lang === 'nl' ? 'Toevoegen' : 'Add Cloud Engine'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
        /* Main 2-column layout */
        <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 md:grid-cols-[270px_minmax(0,1fr)]">
          {/* Left Sidebar: Installed & Discovered Engines */}
          <div className="flex min-h-0 min-w-0 flex-col border-b border-sh-border-subtle bg-[#171615] md:border-r md:border-b-0">
            <div className="flex gap-1.5 border-b border-[#292622] p-2.5">
              <button
                onClick={async () => {
                  const created = await onAddEngineExe();
                  if (created) setSelectedId(created.id);
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded bg-[#C99A5B] px-2.5 py-1.5 text-xs font-semibold text-[#161514] transition hover:bg-[#D7AA6B]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t(lang, 'addEngineExe')}</span>
              </button>
              <button
                onClick={onScanEngineDir}
                title={t(lang, 'scanFolder')}
                className="flex items-center gap-1 rounded border border-sh-border-strong bg-[#24211E] px-2.5 py-1.5 text-xs text-[#DDD6CA] transition hover:border-sh-accent"
              >
                <FolderSearch className="h-3.5 w-3.5 text-sh-accent-text" />
                <span>{t(lang, 'scanFolder')}</span>
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-2.5">
              {/* Configured List */}
              <div>
                <div className="mb-1.5 px-1 text-[10px] font-semibold tracking-wider text-sh-muted uppercase">
                  {t(lang, 'configuredEngines')} ({engines.length})
                </div>
                <div className="space-y-1">
                  {engines.map((eng) => {
                    const isSel = selected?.id === eng.id;
                    const modCount = Object.keys(eng.customOptions ?? {}).length;
                    const isShamata = isShamataEngineConfig(eng);
                    const isBundled = isBundledShamataEngine(eng);
                    const netPill = isShamata ? getShamataNetPillLabel(eng) : '';
                    return (
                      <div
                        key={eng.id}
                        onClick={() => setSelectedId(eng.id)}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-2 transition ${
                          isSel
                            ? 'border-[#C99A5B]/65 bg-[#28231C]'
                            : 'border-[#272420] bg-[#1D1C1A] hover:border-[#3A352F]'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={eng.enabled}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              onUpdateEngines(
                                engines.map((x) =>
                                  x.id === eng.id ? { ...x, enabled: e.target.checked } : x
                                )
                              )
                            }
                            className="accent-[#C99A5B]"
                          />
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: eng.color }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-medium text-sh-primary">
                                {eng.name}
                              </span>
                              {isShamata && (
                                <span
                                  data-testid={isBundled ? 'bundled-shamata-badge' : 'shamata-nnue-badge'}
                                  className="inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wide whitespace-nowrap"
                                  style={{
                                    color: 'var(--shamata-accent, #C99A5B)',
                                    backgroundColor:
                                      'color-mix(in srgb, var(--shamata-accent, #C99A5B) 14%, transparent)',
                                    borderColor:
                                      'color-mix(in srgb, var(--shamata-accent, #C99A5B) 42%, transparent)',
                                  }}
                                >
                                  {isBundled
                                    ? lang === 'nl'
                                      ? 'Shamata-NNUE · Ingebouwd'
                                      : 'Shamata-NNUE · Bundled'
                                    : 'Shamata-NNUE'}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#857E75]">
                              <span className="truncate">
                                {eng.threads}T · {eng.hash}MB · PV{eng.multiPv}
                                {modCount > 0 ? ` · +${modCount}` : ''}
                              </span>
                              {isShamata && (
                                <span
                                  data-testid="shamata-nnue-net-pill"
                                  className="inline-flex shrink-0 items-center rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.2 text-[9.5px] font-medium whitespace-nowrap text-[var(--sh-text-secondary)]"
                                >
                                  {netPill}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Discovered Engines on PC */}
              {unaddedDiscovered.length > 0 && (
                <div>
                  <div className="mb-1.5 px-1 text-[10px] font-semibold tracking-wider text-sh-muted uppercase">
                    {t(lang, 'discoveredOnPc')}
                  </div>
                  <div className="space-y-1">
                    {unaddedDiscovered.map((d) => (
                      <button
                        key={d.path}
                        onClick={async () => {
                          const added = await onAddDiscoveredEngine(d);
                          if (added) setSelectedId(added.id);
                        }}
                        className="flex w-full items-center gap-2 rounded-md border border-dashed border-sh-border-strong bg-[#1A1917] px-2.5 py-1.5 text-left text-xs text-sh-secondary transition hover:border-sh-accent hover:text-[#F5EFE6]"
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0 text-sh-accent-text" />
                        <span className="truncate">{d.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Selected Engine Core & Full Dynamic UCI Options */}
          <div className="flex min-h-0 min-w-0 flex-col bg-sh-panel">
            {!selected ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-xs text-sh-muted">
                <Cpu className="mb-2 h-8 w-8 text-[#6E6860]" />
                <p>{t(lang, 'selectEnginePrompt')}</p>
              </div>
            ) : (
              <div className="flex-1 space-y-4 overflow-x-hidden overflow-y-auto p-4 text-xs">
                {/* Identity & Action Bar */}
                <div className="rounded-lg border border-[#2E2B27] bg-sh-surface p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-[220px]">
                      <label className="mb-1 block text-[10.5px] text-sh-muted">
                        {t(lang, 'displayName')}
                      </label>
                      <input
                        type="text"
                        value={selected.name}
                        onChange={(e) => updateSelected({ name: e.target.value })}
                        className="w-full min-w-0 rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 text-sm font-semibold text-sh-primary focus:border-sh-accent focus:outline-none"
                      />
                      <div
                        className="mt-1 truncate font-mono text-[10.5px] text-[#7E776E]"
                        title={selected.path}
                      >
                        {selected.path}
                        {selected.detectedAuthor ? ` · ${selected.detectedAuthor}` : ''}
                      </div>
                      {isShamataEngineConfig(selected) && (
                        <div className="mt-2 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10px] font-semibold tracking-wide whitespace-nowrap text-[var(--sh-accent-text,#9A6C2B)]">
                              {isBundledShamataEngine(selected)
                                ? lang === 'nl'
                                  ? 'Shamata-NNUE · Ingebouwde Engine'
                                  : 'Shamata-NNUE · Bundled Engine'
                                : 'Shamata-NNUE'}
                            </span>
                            <span className="inline-flex items-center rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2 py-0.5 font-mono text-[10px] font-medium whitespace-nowrap text-[var(--sh-text-secondary)]">
                              {getShamataNetPillLabel(selected)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10.5px] font-medium text-sh-muted">
                              {lang === 'nl' ? 'Shamata Profiel:' : 'Shamata Profile:'}
                            </span>
                            {SHAMATA_PROFILES.map((prof) => (
                              <button
                                key={prof.id}
                                type="button"
                                onClick={() => updateSelected(applyShamataProfile(selected, prof.id))}
                                title={lang === 'nl' ? prof.descriptionNl : prof.descriptionEn}
                                className="rounded border border-[#C99A5B]/50 bg-sh-elevated px-2 py-0.5 text-[10.5px] font-medium text-[#EBC288] transition hover:border-sh-accent hover:bg-[#31281D]"
                              >
                                {lang === 'nl' ? prof.labelNl : prof.labelEn}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        onClick={async () => {
                          setProbingId(selected.id);
                          try {
                            await onProbeEngine(selected.id);
                          } finally {
                            setProbingId(null);
                          }
                        }}
                        disabled={probingId === selected.id}
                        className="flex items-center gap-1.5 rounded border border-[#3C352E] bg-[#24211D] px-2.5 py-1.5 text-[11.5px] text-sh-accent-text hover:border-sh-accent disabled:opacity-50"
                      >
                        {probingId === selected.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {probingId === selected.id
                            ? t(lang, 'probingOptions')
                            : t(lang, 'probeOptionsBtn')}
                        </span>
                      </button>

                      <button
                        onClick={handleResetDefaults}
                        className="flex items-center gap-1 rounded border border-sh-border-strong bg-sh-elevated px-2.5 py-1.5 text-[11.5px] text-sh-secondary hover:border-sh-accent"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t(lang, 'resetDefaultsBtn')}</span>
                      </button>

                      <button
                        onClick={handleRemoveSelected}
                        className="flex items-center gap-1 rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-[11.5px] text-[var(--sh-text-secondary)] transition hover:border-[#8B4B46]/50 hover:bg-[#8B4B46]/10 hover:text-[#9E4640]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'removeEngineBtn')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Active Toggle + Arrow Color Picker */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#272420] pt-3">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#E5DDD0]">
                      <input
                        type="checkbox"
                        checked={selected.enabled}
                        onChange={(e) => updateSelected({ enabled: e.target.checked })}
                        className="accent-[#C99A5B]"
                      />
                      <span>{t(lang, 'activeInAnalysis')}</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-sh-muted">{t(lang, 'arrowColor')}:</span>
                      <div className="flex items-center gap-1.5">
                        {ARROW_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            onClick={() => updateSelected({ color: hex })}
                            className={`h-5 w-5 rounded-full border-2 transition ${
                              selected.color === hex
                                ? 'scale-110 border-[#F4EFE6]'
                                : 'border-transparent opacity-70 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Core Performance Settings */}
                <div className="rounded-lg border border-[#2E2B27] bg-sh-surface p-3.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[10.5px] font-semibold tracking-wider text-sh-accent-text uppercase">
                      {t(lang, 'generalSettings')}
                    </div>
                    <button
                      type="button"
                      disabled={autotuning}
                      onClick={() => void handleAutoTuneSelected()}
                      title={
                        lang === 'nl'
                          ? 'Stel CPU Threads en Hash automatisch af op de architectuur van deze computer'
                          : 'Automatically tune CPU Threads and Hash for this computer’s architecture'
                      }
                      className="flex items-center gap-1.5 rounded border border-[#8A6A3E] bg-[#2A2218] px-2.5 py-1 text-[10.5px] font-semibold text-sh-accent-text transition hover:border-sh-accent disabled:opacity-45"
                    >
                      {autotuning ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Gauge className="h-3 w-3" />
                      )}
                      <span>
                        {lang === 'nl'
                          ? 'Auto-Tune (Deze PC)'
                          : 'Auto-Tune (This PC)'}
                      </span>
                    </button>
                  </div>
                  {autotuneNote && (
                    <div className="mb-2.5 rounded border border-[var(--sh-accent-text)]/50 bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--sh-accent-text)]">
                      {autotuneNote}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-sh-muted">CPU Threads</label>
                      <input
                        type="number"
                        min={1}
                        max={64}
                        value={selected.threads}
                        onChange={(e) =>
                          updateSelected({
                            threads: Math.max(1, Math.min(64, Number(e.target.value) || 1)),
                          })
                        }
                        className="mt-1 w-full rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 font-mono text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-sh-muted">Hash Table (MB)</label>
                      <input
                        type="number"
                        min={16}
                        max={8192}
                        step={64}
                        value={selected.hash}
                        onChange={(e) =>
                          updateSelected({
                            hash: Math.max(16, Math.min(8192, Number(e.target.value) || 128)),
                          })
                        }
                        className="mt-1 w-full rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 font-mono text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-sh-muted">MultiPV Lines</label>
                      <select
                        value={selected.multiPv}
                        onChange={(e) => updateSelected({ multiPv: Number(e.target.value) })}
                        className="mt-1 w-full rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 font-mono text-xs text-sh-primary focus:border-sh-accent focus:outline-none"
                      >
                        {[1, 2, 3, 4, 5].map((pv) => (
                          <option key={pv} value={pv}>
                            Top {pv}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Syzygy Path */}
                  <div className="mt-3">
                    <label className="block text-[11px] text-sh-muted">
                      {t(lang, 'syzygyTablebases')}
                    </label>
                    <div className="mt-1 flex min-w-0 gap-2">
                      <input
                        type="text"
                        value={selected.syzygyPath ?? ''}
                        onChange={(e) => updateSelected({ syzygyPath: e.target.value })}
                        placeholder="C:\Syzygy\3-4-5-6"
                        className="min-w-0 flex-1 rounded border border-sh-border-strong bg-sh-app px-2.5 py-1.5 font-mono text-[11.5px] text-sh-primary placeholder-[#5F5A53] focus:border-sh-accent focus:outline-none"
                      />
                      <button
                        onClick={() => onSelectSyzygyDir(selected.id)}
                        className="flex shrink-0 items-center gap-1.5 rounded border border-sh-border-strong bg-[#24211E] px-3 py-1.5 text-xs text-[#E5DDD0] hover:border-sh-accent"
                      >
                        <FolderOpen className="h-3.5 w-3.5 text-sh-accent-text" />
                        <span>{t(lang, 'chooseFolder')}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* All Probed Dynamic UCI Options */}
                <div className="rounded-lg border border-[#2E2B27] bg-sh-surface p-3.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold tracking-wider text-sh-accent-text uppercase">
                      {t(lang, 'advancedUciOptions')} ({filteredAdvancedOptions.length})
                    </span>
                    <div className="relative w-full min-w-0 sm:w-64">
                      <Search className="pointer-events-none absolute top-1.5 left-2.5 h-3.5 w-3.5 text-[#7E776E]" />
                      <input
                        type="text"
                        value={optionQuery}
                        onChange={(e) => setOptionQuery(e.target.value)}
                        placeholder={t(lang, 'filterOptionsPlaceholder')}
                        className="w-full min-w-0 rounded border border-sh-border-subtle bg-sh-app py-1 pr-2.5 pl-8 text-[11px] text-sh-primary placeholder-[#6A645C] focus:border-sh-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  {(!selected.probedOptions || selected.probedOptions.length === 0) ? (
                    <div className="rounded border border-dashed border-[#332E29] p-4 text-center text-xs text-sh-muted">
                      {probingId === selected.id
                        ? t(lang, 'probingOptions')
                        : t(lang, 'noOptionsProbedYet')}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#25221E]">
                      {filteredAdvancedOptions.map((opt) => {
                        const hasCustom =
                          selected.customOptions !== undefined &&
                          Object.prototype.hasOwnProperty.call(selected.customOptions, opt.name);
                        const currentValue = hasCustom
                          ? selected.customOptions![opt.name]
                          : opt.defaultValue;
                        const looksLikePath = /file|path|book|weights|syzygy|dir/i.test(opt.name);

                        return (
                          <div
                            key={opt.name}
                            className="flex flex-wrap items-center justify-between gap-3 py-2"
                          >
                            <div className="min-w-0 flex-1 basis-[180px]">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-mono text-[11.5px] font-medium text-[#EAE3D9]">
                                  {opt.name}
                                </span>
                                {hasCustom && (
                                  <span className="shrink-0 rounded bg-[#2E261B] px-1.5 py-0.5 text-[9.5px] font-semibold text-sh-accent-text">
                                    {t(lang, 'modifiedBadge')}
                                  </span>
                                )}
                              </div>
                              <div className="truncate font-mono text-[10px] text-[#787168]">
                                type: {opt.type}
                                {opt.min !== undefined && opt.max !== undefined
                                  ? ` · range ${opt.min}..${opt.max}`
                                  : ''}
                                {opt.defaultValue !== undefined && opt.defaultValue !== ''
                                  ? ` · default: ${String(opt.defaultValue)}`
                                  : ''}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {opt.type === 'check' && (
                                <input
                                  type="checkbox"
                                  checked={Boolean(currentValue)}
                                  onChange={(e) =>
                                    setCustomOption(opt.name, e.target.checked, opt.defaultValue)
                                  }
                                  className="h-4 w-4 accent-[#C99A5B]"
                                />
                              )}

                              {opt.type === 'spin' && (
                                <input
                                  type="number"
                                  min={opt.min}
                                  max={opt.max}
                                  value={Number(currentValue ?? 0)}
                                  onChange={(e) =>
                                    setCustomOption(
                                      opt.name,
                                      Number(e.target.value),
                                      opt.defaultValue
                                    )
                                  }
                                  className="w-24 rounded border border-sh-border-strong bg-sh-app px-2 py-1 text-right font-mono text-[11.5px] text-sh-primary focus:border-sh-accent focus:outline-none"
                                />
                              )}

                              {opt.type === 'combo' && (
                                <select
                                  value={String(currentValue ?? '')}
                                  onChange={(e) =>
                                    setCustomOption(opt.name, e.target.value, opt.defaultValue)
                                  }
                                  className="w-40 rounded border border-sh-border-strong bg-sh-app px-2 py-1 font-mono text-[11.5px] text-sh-primary focus:border-sh-accent focus:outline-none"
                                >
                                  {(opt.vars ?? []).map((v) => (
                                    <option key={v} value={v}>
                                      {v}
                                    </option>
                                  ))}
                                </select>
                              )}

                              {opt.type === 'string' && (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={String(currentValue ?? '')}
                                    onChange={(e) =>
                                      setCustomOption(opt.name, e.target.value, opt.defaultValue)
                                    }
                                    className="w-40 rounded border border-sh-border-strong bg-sh-app px-2 py-1 font-mono text-[11px] text-sh-primary focus:border-sh-accent focus:outline-none"
                                  />
                                  {looksLikePath && (
                                    <button
                                      onClick={() => handleBrowseOptionPath(opt)}
                                      title={t(lang, 'chooseFile')}
                                      className="rounded border border-sh-border-strong bg-[#23211E] p-1 text-sh-accent-text hover:border-sh-accent"
                                    >
                                      <FileSearch className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-sh-border-subtle bg-sh-subtle px-5 py-2.5">
          <button
            onClick={onClose}
            className="rounded-md bg-[#C99A5B] px-4 py-1.5 text-xs font-semibold text-[#161514] hover:bg-[#D8AA6B]"
          >
            {t(lang, 'doneBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
