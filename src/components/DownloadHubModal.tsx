import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FolderOpen,
  Globe2,
  HardDrive,
  Heart,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  isHubBookInstalled,
  isHubEngineInstalled,
  isHubPgnInstalled,
} from '../core/downloadHubMatch';
import type {
  DatabaseSourceInfo,
  DiscoveredEngine,
  EngineConfig,
  LanguageId,
  PolyglotBookInfo,
} from '../types/chess';

interface DownloadHubModalProps {
  lang: LanguageId;
  dbSources: DatabaseSourceInfo[];
  polyglotBooks: PolyglotBookInfo[];
  engines: EngineConfig[];
  onClose: () => void;
  onBusyChange?: (busy: boolean) => void;
  onDatabaseImported: (sources: DatabaseSourceInfo[], totalAll: number, title: string) => void;
  onBooksUpdated: (books: PolyglotBookInfo[], bookName: string) => void;
  onEngineInstalled: (eng: DiscoveredEngine) => void;
  onOpenDatabaseBrowser?: () => void;
  onActivateBook?: () => void;
  onUseEngine?: (eng: DiscoveredEngine) => void;
}

type HubTab = 'pgn' | 'books' | 'engines';

type HubStatus = Awaited<ReturnType<NonNullable<typeof window.shamata>['hubGetStatus']>>;

function formatMb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const DownloadHubModal: React.FC<DownloadHubModalProps> = ({
  lang,
  dbSources,
  polyglotBooks,
  engines,
  onClose,
  onBusyChange,
  onDatabaseImported,
  onBooksUpdated,
  onEngineInstalled,
  onOpenDatabaseBrowser,
  onActivateBook,
  onUseEngine,
}) => {
  const isNl = lang === 'nl';
  const [tab, setTab] = useState<HubTab>('pgn');
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalog, setCatalog] = useState<
    Awaited<ReturnType<NonNullable<typeof window.shamata>['hubFetchCatalog']>> | null
  >(null);
  const [hubStatus, setHubStatus] = useState<HubStatus | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [doneIds, setDoneIds] = useState<Set<string>>(() => new Set());
  const [lastInstalledAction, setLastInstalledAction] = useState<{
    kind: HubTab;
    label: string;
    engine?: DiscoveredEngine;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [manualTwic, setManualTwic] = useState('');
  const batchCancelRef = useRef(false);

  const manifestEntries = hubStatus?.entries ?? [];

  useEffect(() => {
    onBusyChange?.(Boolean(busyId));
  }, [busyId, onBusyChange]);

  useEffect(() => {
    return () => onBusyChange?.(false);
  }, [onBusyChange]);

  useEffect(() => {
    if (!busyId) return;
    const blockEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', blockEscape, true);
    return () => window.removeEventListener('keydown', blockEscape, true);
  }, [busyId]);

  const refreshStatus = async () => {
    if (!window.shamata?.hubGetStatus) return;
    try {
      const st = await window.shamata.hubGetStatus();
      setHubStatus(st);
    } catch {
      // non-fatal
    }
  };

  const loadCatalog = async () => {
    if (!window.shamata?.hubFetchCatalog) {
      setLoadingCatalog(false);
      return;
    }
    setLoadingCatalog(true);
    setErrorMsg(null);
    try {
      const [cat] = await Promise.all([window.shamata.hubFetchCatalog(), refreshStatus()]);
      setCatalog(cat);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
    if (!window.shamata?.onHubDownloadProgress) return;
    return window.shamata.onHubDownloadProgress((prog) => {
      setProgressPct(prog.percent);
      setProgressText(prog.status);
    });
  }, []);

  const handleCancelDownload = async () => {
    batchCancelRef.current = true;
    if (window.shamata?.hubCancelDownload) {
      await window.shamata.hubCancelDownload(busyId ?? undefined);
    }
  };

  const handleOpenFolder = async () => {
    if (!window.shamata?.hubOpenFolder) return;
    const res = await window.shamata.hubOpenFolder();
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleRemoveItem = async (id: string) => {
    if (!window.shamata?.hubRemoveItem || busyId) return;
    const res = await window.shamata.hubRemoveItem(id);
    if (res.status) setHubStatus(res.status);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
      return;
    }
    setDoneIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handleDownloadPgn = async (url: string, title: string, skipBusyCheck = false) => {
    if (!window.shamata?.hubDownloadPgn || (!skipBusyCheck && busyId)) return false;
    setBusyId(url);
    setErrorMsg(null);
    setWarningMsg(null);
    setProgressPct(5);
    setProgressText(isNl ? `Downloaden van ${title}...` : `Downloading ${title}...`);
    try {
      const res = await window.shamata.hubDownloadPgn({ url, title });
      if (!res.ok) {
        if (!res.canceled) {
          setErrorMsg(res.error || 'Download failed.');
        }
        return false;
      }
      setDoneIds((prev) => new Set(prev).add(url));
      setLastInstalledAction({ kind: 'pgn', label: title });
      if (res.sources && typeof res.totalAll === 'number') {
        onDatabaseImported(res.sources, res.totalAll, title);
      }
      await refreshStatus();
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      if (!skipBusyCheck) {
        setBusyId(null);
        setProgressText(null);
      }
    }
  };

  const handleBatchTwic = async () => {
    if (!catalog || busyId) return;
    const targets = catalog.twicIssues
      .slice(0, 4)
      .filter(
        (tw) =>
          !doneIds.has(tw.url) &&
          !isHubPgnInstalled({
            url: tw.url,
            title: tw.title,
            twicIssue: tw.issue,
            manifest: manifestEntries,
            dbSources,
          })
      );
    if (targets.length === 0) return;

    batchCancelRef.current = false;
    for (let i = 0; i < targets.length; i++) {
      if (batchCancelRef.current) break;
      const tw = targets[i];
      setProgressText(
        isNl
          ? `Batch (${i + 1}/${targets.length}): ${tw.title}...`
          : `Batch (${i + 1}/${targets.length}): ${tw.title}...`
      );
      const ok = await handleDownloadPgn(tw.url, tw.title, true);
      if (!ok && batchCancelRef.current) break;
    }
    setBusyId(null);
    setProgressText(null);
    batchCancelRef.current = false;
  };

  const handleManualTwicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(manualTwic.trim().replace(/^#/, ''));
    if (!Number.isInteger(num) || num < 100 || num > 99999) {
      setErrorMsg(
        isNl
          ? 'Voer een geldig TWIC-nummer in (bijv. 1620).'
          : 'Enter a valid TWIC issue number (e.g. 1620).'
      );
      return;
    }
    const url = `https://theweekinchess.com/zips/twic${num}g.zip`;
    const title = `This Week in Chess #${num} (PGN)`;
    setManualTwic('');
    await handleDownloadPgn(url, title);
  };

  const handleDownloadBook = async (url: string, name: string) => {
    if (!window.shamata?.hubDownloadBook || busyId) return;
    setBusyId(url);
    setErrorMsg(null);
    setWarningMsg(null);
    setProgressPct(5);
    setProgressText(isNl ? `Downloaden van ${name}...` : `Downloading ${name}...`);
    try {
      const res = await window.shamata.hubDownloadBook({ url, name });
      if (!res.ok) {
        if (!res.canceled) {
          setErrorMsg(res.error || 'Download failed.');
        }
        return;
      }
      setDoneIds((prev) => new Set(prev).add(url));
      setLastInstalledAction({ kind: 'books', label: name });
      if (res.books) {
        onBooksUpdated(res.books, name);
      }
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
      setProgressText(null);
    }
  };

  const handleDownloadEngine = async (item: {
    id: string;
    name: string;
    repo: string;
    assetKeyword: string;
  }) => {
    if (!window.shamata?.hubDownloadEngine || busyId) return;
    setBusyId(item.id);
    setErrorMsg(null);
    setWarningMsg(null);
    setProgressPct(5);
    setProgressText(
      isNl
        ? `Zoeken naar nieuwste release voor ${item.name}...`
        : `Checking latest release for ${item.name}...`
    );
    try {
      const res = await window.shamata.hubDownloadEngine(item);
      if (!res.ok || !res.engine) {
        if (!res.canceled) {
          setErrorMsg(res.error || 'Engine installation failed.');
        }
        return;
      }
      setDoneIds((prev) => new Set(prev).add(item.id));
      if (res.warning) setWarningMsg(res.warning);
      setLastInstalledAction({ kind: 'engines', label: res.engine.name, engine: res.engine });
      onEngineInstalled(res.engine);
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
      setProgressText(null);
    }
  };

  const q = searchQuery.trim().toLowerCase();

  const bookCategoryLabel = (cat: 'gm-theory' | 'tournament' | 'club' | 'variety') => {
    switch (cat) {
      case 'gm-theory':
        return isNl ? 'GM Theorie' : 'GM Theory';
      case 'tournament':
        return isNl ? 'Toernooi' : 'Tournament';
      case 'club':
        return isNl ? 'Club & Gambits' : 'Club & Gambits';
      case 'variety':
        return isNl ? 'Sparring / Variatie' : 'Sparring / Variety';
    }
  };

  const filteredTwic = useMemo(() => {
    if (!catalog) return [];
    return catalog.twicIssues.filter((tw) => {
      const installed =
        doneIds.has(tw.url) ||
        isHubPgnInstalled({
          url: tw.url,
          title: tw.title,
          twicIssue: tw.issue,
          manifest: manifestEntries,
          dbSources,
        });
      if (onlyMissing && installed) return false;
      if (q && !`${tw.title} ${tw.issue} twic`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, doneIds, manifestEntries, dbSources, onlyMissing, q]);

  const filteredClassics = useMemo(() => {
    if (!catalog) return [];
    return (catalog.classicCollections ?? []).filter((col) => {
      const installed =
        doneIds.has(col.url) ||
        isHubPgnInstalled({
          url: col.url,
          title: col.title,
          manifest: manifestEntries,
          dbSources,
        });
      if (onlyMissing && installed) return false;
      if (q && !`${col.title} ${col.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, doneIds, manifestEntries, dbSources, onlyMissing, q]);

  const filteredBroadcasts = useMemo(() => {
    if (!catalog) return [];
    return catalog.broadcasts.filter((bc) => {
      const installed =
        doneIds.has(bc.url) ||
        isHubPgnInstalled({
          url: bc.url,
          title: bc.name,
          manifest: manifestEntries,
          dbSources,
        });
      if (onlyMissing && installed) return false;
      if (q && !`${bc.name} lichess broadcast`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, doneIds, manifestEntries, dbSources, onlyMissing, q]);

  const filteredBooks = useMemo(() => {
    if (!catalog) return [];
    return catalog.books.filter((bk) => {
      const installed =
        doneIds.has(bk.url) ||
        isHubBookInstalled({
          url: bk.url,
          name: bk.name,
          fileName: bk.fileName,
          manifest: manifestEntries,
          polyglotBooks,
        });
      if (onlyMissing && installed) return false;
      if (q && !`${bk.name} ${bk.description} ${bk.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, doneIds, manifestEntries, polyglotBooks, onlyMissing, q]);

  const filteredEngines = useMemo(() => {
    if (!catalog) return [];
    return catalog.engines.filter((eng) => {
      const { installed } = isHubEngineInstalled({
        id: eng.id,
        aliases: eng.aliases,
        manifest: manifestEntries,
        engines,
      });
      const isInstalled = doneIds.has(eng.id) || installed;
      if (onlyMissing && isInstalled) return false;
      if (q && !`${eng.name} ${eng.description} ${eng.repo}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, doneIds, manifestEntries, engines, onlyMissing, q]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-[2px]"
      onClick={() => {
        if (!busyId) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isNl ? 'Download Hub' : 'Download Hub'}
        className="flex h-[86vh] w-full max-w-[1000px] flex-col overflow-hidden rounded-xl border border-[#3B352F] bg-[#1B1A18] text-[#ECE7DF] shadow-[0_24px_75px_rgba(0,0,0,0.78)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2B28] bg-[#161514] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C99A5B]/45 bg-[#262018]">
              <Download className="h-4.5 w-4.5 text-[#C99A5B]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-[#F4EFE6]">
                {isNl
                  ? 'Open-Source & Gratis Schaakbibliotheek (Download Hub)'
                  : 'Open-Source & Free Chess Resource Hub'}
              </h2>
              <p className="flex items-center gap-1.5 text-[11px] text-[#8E877E]">
                <Heart className="h-3 w-3 text-[#C99A5B]" />
                <span>
                  {isNl
                    ? 'Haal met één klik gratis PGN-databases, openingsboeken (.bin) en UCI-engines binnen.'
                    : '1-click download & install for free PGN databases, Polyglot books (.bin), and open-source UCI engines.'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hubStatus && (
              <button
                onClick={() => void handleOpenFolder()}
                title={hubStatus.rootDir}
                className="flex items-center gap-1.5 rounded border border-[#35302B] bg-[#211E1B] px-2.5 py-1 text-[11px] text-[#CFC8BC] hover:border-[#C99A5B]"
              >
                <HardDrive className="h-3.5 w-3.5 text-[#C99A5B]" />
                <span className="font-mono">{formatMb(hubStatus.totalBytes)}</span>
                <FolderOpen className="h-3.5 w-3.5 text-[#9A938A]" />
              </button>
            )}
            <button
              onClick={() => void loadCatalog()}
              disabled={loadingCatalog || Boolean(busyId)}
              className="flex items-center gap-1 rounded border border-[#35302B] bg-[#211E1B] px-2.5 py-1 text-xs text-[#CFC8BC] hover:border-[#C99A5B] disabled:opacity-45"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingCatalog ? 'animate-spin' : ''}`} />
              <span>{isNl ? 'Vernieuw' : 'Refresh'}</span>
            </button>
            <button
              onClick={() => {
                if (!busyId) onClose();
              }}
              disabled={Boolean(busyId)}
              title={
                busyId
                  ? isNl
                    ? 'Annuleer eerst de lopende download'
                    : 'Cancel active download first'
                  : isNl
                    ? 'Sluiten'
                    : 'Close'
              }
              className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6] disabled:opacity-35"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs + Search/Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C2824] bg-[#181715] px-5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  id: 'pgn' as const,
                  icon: <Database className="h-3.5 w-3.5" />,
                  label: isNl ? 'PGN Databases' : 'PGN Databases',
                },
                {
                  id: 'books' as const,
                  icon: <BookOpen className="h-3.5 w-3.5" />,
                  label: isNl ? 'Openingsboeken (.bin)' : 'Opening Books (.bin)',
                },
                {
                  id: 'engines' as const,
                  icon: <Cpu className="h-3.5 w-3.5" />,
                  label: isNl ? 'UCI Engines' : 'UCI Engines',
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                  tab === item.id
                    ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                    : 'border border-[#2E2B28] bg-[#1E1D1B] text-[#B5AEA4] hover:text-[#ECE7DF]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E877E]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isNl ? 'Zoeken in catalogus...' : 'Search catalog...'}
                className="w-44 rounded-md border border-[#2E2B28] bg-[#141312] py-1 pr-2.5 pl-8 text-xs text-[#ECE7DF] placeholder-[#736D65] outline-none focus:border-[#C99A5B]"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#B5AEA4] select-none">
              <input
                type="checkbox"
                checked={onlyMissing}
                onChange={(e) => setOnlyMissing(e.target.checked)}
                className="accent-[#C99A5B]"
              />
              <span>{isNl ? 'Alleen nieuw' : 'Not installed'}</span>
            </label>
          </div>
        </div>

        {/* Live Progress / Cancel Banner */}
        {busyId && progressText && (
          <div className="border-b border-[#C99A5B]/40 bg-[#231E17] px-5 py-2 text-xs">
            <div className="mb-1 flex items-center justify-between gap-2 text-[#F2DFC2]">
              <span className="flex min-w-0 items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C99A5B]" />
                <span className="truncate">{progressText}</span>
              </span>
              <div className="flex shrink-0 items-center gap-3">
                <span className="font-mono">{progressPct}%</span>
                <button
                  onClick={() => void handleCancelDownload()}
                  className="rounded border border-[#7A443E] bg-[#361E1C] px-2 py-0.5 text-[11px] font-medium text-[#F4B4AE] hover:bg-[#492724]"
                >
                  {isNl ? 'Annuleren' : 'Cancel'}
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#161514]">
              <div
                className="h-full bg-[#C99A5B] transition-all duration-150"
                style={{ width: `${Math.max(5, progressPct)}%` }}
              />
            </div>
          </div>
        )}

        {/* Post-download quick action bar */}
        {lastInstalledAction && !busyId && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#34543F] bg-[#18261D] px-5 py-2 text-xs text-[#BEEAC9]">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#7AD696]" />
              <span>
                {isNl
                  ? `"${lastInstalledAction.label}" is klaar voor gebruik.`
                  : `"${lastInstalledAction.label}" is ready to use.`}
              </span>
            </span>
            <div className="flex items-center gap-2">
              {lastInstalledAction.kind === 'pgn' && onOpenDatabaseBrowser && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenDatabaseBrowser();
                  }}
                  className="flex items-center gap-1 rounded bg-[#2F593D] px-2.5 py-1 text-[11px] font-semibold text-[#EAF9EE] hover:bg-[#3A6D4B]"
                >
                  <span>{isNl ? 'Open Database' : 'Open Database'}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
              {lastInstalledAction.kind === 'books' && onActivateBook && (
                <button
                  onClick={() => {
                    onClose();
                    onActivateBook();
                  }}
                  className="flex items-center gap-1 rounded bg-[#2F593D] px-2.5 py-1 text-[11px] font-semibold text-[#EAF9EE] hover:bg-[#3A6D4B]"
                >
                  <span>{isNl ? 'Activeer Boek' : 'Open Book'}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
              {lastInstalledAction.kind === 'engines' && lastInstalledAction.engine && onUseEngine && (
                <button
                  onClick={() => {
                    onUseEngine(lastInstalledAction.engine!);
                    onClose();
                  }}
                  className="flex items-center gap-1 rounded bg-[#2F593D] px-2.5 py-1 text-[11px] font-semibold text-[#EAF9EE] hover:bg-[#3A6D4B]"
                >
                  <span>{isNl ? 'Gebruik in Studio' : 'Use in Studio'}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
              <button
                onClick={() => setLastInstalledAction(null)}
                className="rounded p-0.5 text-[#8AB898] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {warningMsg && (
          <div className="flex items-center gap-2 border-b border-[#6E5629] bg-[#2D2314] px-5 py-2 text-xs text-[#F3D291]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{warningMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="border-b border-[#5A302D] bg-[#2E1A19] px-5 py-2 text-xs text-[#F4A6A1]">
            {errorMsg}
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {loadingCatalog && !catalog ? (
            <div className="flex h-44 items-center justify-center gap-2 text-xs text-[#E8BF84]">
              <Loader2 className="h-4 w-4 animate-spin text-[#C99A5B]" />
              <span>{isNl ? 'Gratis bronnen ophalen...' : 'Fetching free sources...'}</span>
            </div>
          ) : !catalog ? (
            <div className="rounded-lg border border-[#2C2925] bg-[#181715] p-4 text-xs text-[#9A938A]">
              {isNl
                ? 'Download Hub vereist de desktopversie en een internetverbinding.'
                : 'Download Hub requires the desktop app and an internet connection.'}
            </div>
          ) : tab === 'pgn' ? (
            <div className="space-y-5">
              {/* TWIC section with batch + manual issue */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                    <Database className="h-3.5 w-3.5 text-[#C99A5B]" />
                    <span>
                      {isNl
                        ? 'This Week in Chess (TWIC — Gratis Weekedities)'
                        : 'This Week in Chess (TWIC — Free Weekly Issues)'}
                    </span>
                    {catalog.twicIssues.some((t) => t.isFallback) && (
                      <span className="rounded bg-[#362819] px-1.5 py-0.5 text-[10px] font-normal normal-case text-[#E8BF84]">
                        {isNl ? 'Offline schatting' : 'Offline estimate'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <form onSubmit={(e) => void handleManualTwicSubmit(e)} className="flex items-center gap-1">
                      <input
                        type="text"
                        value={manualTwic}
                        onChange={(e) => setManualTwic(e.target.value)}
                        placeholder={isNl ? 'TWIC # (bijv. 1620)' : 'TWIC # (e.g. 1620)'}
                        className="w-32 rounded border border-[#2E2B28] bg-[#141312] px-2 py-1 text-[11px] text-[#ECE7DF] placeholder-[#736D65] outline-none focus:border-[#C99A5B]"
                      />
                      <button
                        type="submit"
                        disabled={Boolean(busyId) || !manualTwic.trim()}
                        className="rounded border border-[#3B352F] bg-[#24211D] px-2 py-1 text-[11px] text-[#E5DEC9] hover:border-[#C99A5B] disabled:opacity-40"
                      >
                        {isNl ? 'Haal op' : 'Fetch'}
                      </button>
                    </form>
                    <button
                      disabled={Boolean(busyId)}
                      onClick={() => void handleBatchTwic()}
                      className="rounded border border-[#C99A5B]/50 bg-[#2A2218] px-2.5 py-1 text-[11px] font-medium text-[#EED09D] hover:bg-[#362B1E] disabled:opacity-40"
                    >
                      {isNl ? 'Laatste 4 weken' : 'Latest 4 weeks'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {filteredTwic.map((tw) => {
                    const installed =
                      doneIds.has(tw.url) ||
                      isHubPgnInstalled({
                        url: tw.url,
                        title: tw.title,
                        twicIssue: tw.issue,
                        manifest: manifestEntries,
                        dbSources,
                      });
                    const inManifest = manifestEntries.some((m) => m.id === tw.url);
                    return (
                      <div
                        key={tw.issue}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#2C2925] bg-[#181715] p-3"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[#F2ECE1]">
                            {tw.title}
                          </div>
                          <div className="text-[11px] text-[#8E877E]">{tw.dateHint}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {inManifest && (
                            <button
                              disabled={Boolean(busyId)}
                              onClick={() => void handleRemoveItem(tw.url)}
                              title={isNl ? 'Verwijder download' : 'Remove download'}
                              className="rounded border border-[#3B2B29] bg-[#211918] p-1.5 text-[#D89A94] hover:border-[#8F4B43] disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            disabled={Boolean(busyId)}
                            onClick={() => void handleDownloadPgn(tw.url, tw.title)}
                            className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition ${
                              installed
                                ? 'border border-[#3E6B4C] bg-[#1D3124] text-[#9EE2B2]'
                                : 'bg-[#C99A5B] font-semibold text-[#161514] hover:bg-[#D7AA6B]'
                            } disabled:opacity-45`}
                          >
                            {installed ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>{isNl ? 'Geïmporteerd' : 'Imported'}</span>
                              </>
                            ) : (
                              <>
                                <Download className="h-3.5 w-3.5" />
                                <span>{isNl ? 'Binnenhalen' : 'Download'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {filteredClassics.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                    <BookOpen className="h-3.5 w-3.5 text-[#C99A5B]" />
                    <span>
                      {isNl
                        ? 'Klassieke Grootmeester-Collecties (PGN Mentor)'
                        : 'Classic Grandmaster Collections (PGN Mentor)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {filteredClassics.map((col) => {
                      const installed =
                        doneIds.has(col.url) ||
                        isHubPgnInstalled({
                          url: col.url,
                          title: col.title,
                          manifest: manifestEntries,
                          dbSources,
                        });
                      const inManifest = manifestEntries.some((m) => m.id === col.url);
                      return (
                        <div
                          key={col.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[#2C2925] bg-[#181715] p-3"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[#F2ECE1]">
                              {col.title}
                            </div>
                            <div className="truncate text-[11px] text-[#8E877E]">
                              {col.sizeLabel} · {col.description}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {inManifest && (
                              <button
                                disabled={Boolean(busyId)}
                                onClick={() => void handleRemoveItem(col.url)}
                                title={isNl ? 'Verwijder download' : 'Remove download'}
                                className="rounded border border-[#3B2B29] bg-[#211918] p-1.5 text-[#D89A94] hover:border-[#8F4B43] disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              disabled={Boolean(busyId)}
                              onClick={() => void handleDownloadPgn(col.url, col.title)}
                              className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition ${
                                installed
                                  ? 'border border-[#3E6B4C] bg-[#1D3124] text-[#9EE2B2]'
                                  : 'bg-[#C99A5B] font-semibold text-[#161514] hover:bg-[#D7AA6B]'
                              } disabled:opacity-45`}
                            >
                              {installed ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>{isNl ? 'Geïmporteerd' : 'Imported'}</span>
                                </>
                              ) : (
                                <>
                                  <Download className="h-3.5 w-3.5" />
                                  <span>{isNl ? 'Binnenhalen' : 'Download'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredBroadcasts.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                    <Globe2 className="h-3.5 w-3.5 text-[#C99A5B]" />
                    <span>
                      {isNl
                        ? 'Lichess Top-Toernooien (Gratis Live/Recente GM-Broadcasts)'
                        : 'Lichess Top Tournaments (Free Official Broadcast PGNs)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {filteredBroadcasts.map((bc) => {
                      const installed =
                        doneIds.has(bc.url) ||
                        isHubPgnInstalled({
                          url: bc.url,
                          title: bc.name,
                          manifest: manifestEntries,
                          dbSources,
                        });
                      const inManifest = manifestEntries.some((m) => m.id === bc.url);
                      return (
                        <div
                          key={bc.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[#2C2925] bg-[#181715] p-3"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[#F2ECE1]">
                              {bc.name}
                            </div>
                            <div className="text-[11px] text-[#8E877E]">Lichess Official PGN</div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {inManifest && (
                              <button
                                disabled={Boolean(busyId)}
                                onClick={() => void handleRemoveItem(bc.url)}
                                title={isNl ? 'Verwijder download' : 'Remove download'}
                                className="rounded border border-[#3B2B29] bg-[#211918] p-1.5 text-[#D89A94] hover:border-[#8F4B43] disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              disabled={Boolean(busyId)}
                              onClick={() => void handleDownloadPgn(bc.url, bc.name)}
                              className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition ${
                                installed
                                  ? 'border border-[#3E6B4C] bg-[#1D3124] text-[#9EE2B2]'
                                  : 'bg-[#C99A5B] font-semibold text-[#161514] hover:bg-[#D7AA6B]'
                              } disabled:opacity-45`}
                            >
                              {installed ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>{isNl ? 'Geïmporteerd' : 'Imported'}</span>
                                </>
                              ) : (
                                <>
                                  <Download className="h-3.5 w-3.5" />
                                  <span>{isNl ? 'Binnenhalen' : 'Download'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredTwic.length === 0 &&
                filteredClassics.length === 0 &&
                filteredBroadcasts.length === 0 && (
                  <div className="rounded-lg border border-[#2C2925] bg-[#181715] p-6 text-center text-xs text-[#8E877E]">
                    {isNl
                      ? 'Geen PGN-bronnen gevonden voor dit filter.'
                      : 'No PGN sources match the current filter.'}
                  </div>
                )}
            </div>
          ) : tab === 'books' ? (
            <div className="space-y-2.5">
              {filteredBooks.map((bk) => {
                const installed =
                  doneIds.has(bk.url) ||
                  isHubBookInstalled({
                    url: bk.url,
                    name: bk.name,
                    fileName: bk.fileName,
                    manifest: manifestEntries,
                    polyglotBooks,
                  });
                const inManifest = manifestEntries.some((m) => m.id === bk.url);
                return (
                  <div
                    key={bk.id}
                    className="flex items-center justify-between gap-4 rounded-lg border border-[#2C2925] bg-[#181715] p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#F2ECE1]">{bk.name}</span>
                        <span className="rounded bg-[#26231F] px-1.5 py-0.5 font-mono text-[10px] text-[#E8BF84]">
                          {bk.sizeLabel}
                        </span>
                        <span className="rounded border border-[#3B352F] bg-[#211E1A] px-1.5 py-0.5 text-[10px] text-[#CFC8BC]">
                          {bookCategoryLabel(bk.category)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#8E877E]">{bk.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {inManifest && (
                        <button
                          disabled={Boolean(busyId)}
                          onClick={() => void handleRemoveItem(bk.url)}
                          title={isNl ? 'Verwijder download' : 'Remove download'}
                          className="rounded border border-[#3B2B29] bg-[#211918] p-1.5 text-[#D89A94] hover:border-[#8F4B43] disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        disabled={Boolean(busyId)}
                        onClick={() => void handleDownloadBook(bk.url, bk.name)}
                        className={`flex shrink-0 items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition ${
                          installed
                            ? 'border border-[#3E6B4C] bg-[#1D3124] text-[#9EE2B2]'
                            : 'bg-[#C99A5B] font-semibold text-[#161514] hover:bg-[#D7AA6B]'
                        } disabled:opacity-45`}
                      >
                        {installed ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{isNl ? 'Gekoppeld' : 'Installed'}</span>
                          </>
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            <span>{isNl ? 'Download & Koppel' : 'Download & Install'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
              {filteredBooks.length === 0 && (
                <div className="rounded-lg border border-[#2C2925] bg-[#181715] p-6 text-center text-xs text-[#8E877E]">
                  {isNl
                    ? 'Geen openingsboeken gevonden voor dit filter.'
                    : 'No opening books match the current filter.'}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredEngines.map((eng) => {
                const status = isHubEngineInstalled({
                  id: eng.id,
                  aliases: eng.aliases,
                  manifest: manifestEntries,
                  engines,
                });
                const alreadyInstalled = doneIds.has(eng.id) || status.installed;
                const inManifest = manifestEntries.some((m) => m.id === eng.id);
                return (
                  <div
                    key={eng.id}
                    className="flex items-center justify-between gap-4 rounded-lg border border-[#2C2925] bg-[#181715] p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#F2ECE1]">{eng.name}</span>
                        <span className="rounded bg-[#26231F] px-1.5 py-0.5 font-mono text-[10px] text-[#93C5FD]">
                          github.com/{eng.repo}
                        </span>
                        {eng.cpuHint && (
                          <span className="rounded border border-[#35302B] bg-[#211E1B] px-1.5 py-0.5 font-mono text-[10px] text-[#CFC8BC]">
                            {eng.cpuHint}
                          </span>
                        )}
                        {status.versionTag && (
                          <span className="rounded border border-[#3E6B4C] bg-[#1D3124] px-1.5 py-0.5 font-mono text-[10px] text-[#9EE2B2]">
                            {status.versionTag}
                          </span>
                        )}
                        {eng.requiresWeights && (
                          <span className="rounded border border-[#6E5629] bg-[#2D2314] px-1.5 py-0.5 text-[10px] text-[#F3D291]">
                            {isNl ? 'Weights (.pb.gz) vereist' : 'Weights (.pb.gz) required'}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#8E877E]">{eng.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {inManifest && (
                        <button
                          disabled={Boolean(busyId)}
                          onClick={() => void handleRemoveItem(eng.id)}
                          title={isNl ? 'Verwijder download' : 'Remove download'}
                          className="rounded border border-[#3B2B29] bg-[#211918] p-1.5 text-[#D89A94] hover:border-[#8F4B43] disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        disabled={Boolean(busyId)}
                        onClick={() => void handleDownloadEngine(eng)}
                        className={`flex shrink-0 items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition ${
                          alreadyInstalled
                            ? 'border border-[#3E6B4C] bg-[#1D3124] text-[#9EE2B2]'
                            : 'bg-[#C99A5B] font-semibold text-[#161514] hover:bg-[#D7AA6B]'
                        } disabled:opacity-45`}
                      >
                        {alreadyInstalled ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{isNl ? 'Geïnstalleerd' : 'Installed'}</span>
                          </>
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            <span>{isNl ? 'Download & Installeer' : 'Download & Install'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
              {filteredEngines.length === 0 && (
                <div className="rounded-lg border border-[#2C2925] bg-[#181715] p-6 text-center text-xs text-[#8E877E]">
                  {isNl
                    ? 'Geen engines gevonden voor dit filter.'
                    : 'No engines match the current filter.'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
