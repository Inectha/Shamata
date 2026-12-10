import {
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  Globe2,
  Heart,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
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
  onDatabaseImported: (sources: DatabaseSourceInfo[], totalAll: number, title: string) => void;
  onBooksUpdated: (books: PolyglotBookInfo[], bookName: string) => void;
  onEngineInstalled: (eng: DiscoveredEngine) => void;
}

type HubTab = 'pgn' | 'books' | 'engines';

export const DownloadHubModal: React.FC<DownloadHubModalProps> = ({
  lang,
  dbSources,
  polyglotBooks,
  engines,
  onClose,
  onDatabaseImported,
  onBooksUpdated,
  onEngineInstalled,
}) => {
  const isNl = lang === 'nl';
  const [tab, setTab] = useState<HubTab>('pgn');
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalog, setCatalog] = useState<
    Awaited<ReturnType<NonNullable<typeof window.shamata>['hubFetchCatalog']>> | null
  >(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneIds, setDoneIds] = useState<Set<string>>(() => new Set());

  const loadCatalog = async () => {
    if (!window.shamata?.hubFetchCatalog) {
      setLoadingCatalog(false);
      return;
    }
    setLoadingCatalog(true);
    setErrorMsg(null);
    try {
      const cat = await window.shamata.hubFetchCatalog();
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

  const handleDownloadPgn = async (url: string, title: string) => {
    if (!window.shamata?.hubDownloadPgn || busyId) return;
    setBusyId(url);
    setErrorMsg(null);
    setProgressPct(10);
    setProgressText(isNl ? `Downloaden van ${title}...` : `Downloading ${title}...`);
    try {
      const res = await window.shamata.hubDownloadPgn({ url, title });
      if (!res.ok) {
        setErrorMsg(res.error || 'Download failed.');
        return;
      }
      setDoneIds((prev) => new Set(prev).add(url));
      if (res.sources && typeof res.totalAll === 'number') {
        onDatabaseImported(res.sources, res.totalAll, title);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
      setProgressText(null);
    }
  };

  const handleDownloadBook = async (url: string, name: string) => {
    if (!window.shamata?.hubDownloadBook || busyId) return;
    setBusyId(url);
    setErrorMsg(null);
    setProgressPct(15);
    setProgressText(isNl ? `Downloaden van ${name}...` : `Downloading ${name}...`);
    try {
      const res = await window.shamata.hubDownloadBook({ url, name });
      if (!res.ok) {
        setErrorMsg(res.error || 'Download failed.');
        return;
      }
      setDoneIds((prev) => new Set(prev).add(url));
      if (res.books) {
        onBooksUpdated(res.books, name);
      }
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
    setProgressPct(10);
    setProgressText(isNl ? `Zoeken naar nieuwste release voor ${item.name}...` : `Checking latest release for ${item.name}...`);
    try {
      const res = await window.shamata.hubDownloadEngine(item);
      if (!res.ok || !res.engine) {
        setErrorMsg(res.error || 'Engine installation failed.');
        return;
      }
      setDoneIds((prev) => new Set(prev).add(item.id));
      onEngineInstalled(res.engine);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
      setProgressText(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex h-[84vh] w-full max-w-[980px] flex-col overflow-hidden rounded-xl border border-[#3B352F] bg-[#1B1A18] text-[#ECE7DF] shadow-[0_24px_75px_rgba(0,0,0,0.78)]"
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
                    ? 'Haal met één klik gratis PGN-databases, openingsboeken (.bin) en UCI-engines binnen — 100% gratis en open source.'
                    : '1-click download & install for free PGN databases, Polyglot books (.bin), and open-source UCI engines.'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => void loadCatalog()}
              disabled={loadingCatalog || Boolean(busyId)}
              className="flex items-center gap-1 rounded border border-[#35302B] bg-[#211E1B] px-2.5 py-1 text-xs text-[#CFC8BC] hover:border-[#C99A5B] disabled:opacity-45"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingCatalog ? 'animate-spin' : ''}`} />
              <span>{isNl ? 'Vernieuw' : 'Refresh'}</span>
            </button>
            <button
              onClick={onClose}
              className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-[#2C2824] bg-[#181715] px-5 py-2 text-xs">
          {(
            [
              {
                id: 'pgn' as const,
                icon: <Database className="h-3.5 w-3.5" />,
                label: isNl ? 'Gratis PGN Databases (TWIC & Toernooien)' : 'Free PGN Databases (TWIC & Tournaments)',
              },
              {
                id: 'books' as const,
                icon: <BookOpen className="h-3.5 w-3.5" />,
                label: isNl ? 'Gratis Openingsboeken (.bin)' : 'Free Opening Books (.bin)',
              },
              {
                id: 'engines' as const,
                icon: <Cpu className="h-3.5 w-3.5" />,
                label: isNl ? 'Gratis Open-Source Engines' : 'Free Open-Source Engines',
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

        {/* Live Progress / Error Banner */}
        {busyId && progressText && (
          <div className="border-b border-[#C99A5B]/40 bg-[#231E17] px-5 py-2 text-xs">
            <div className="mb-1 flex items-center justify-between text-[#F2DFC2]">
              <span className="flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C99A5B]" />
                <span>{progressText}</span>
              </span>
              <span className="font-mono">{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#161514]">
              <div
                className="h-full bg-[#C99A5B] transition-all duration-150"
                style={{ width: `${Math.max(8, progressPct)}%` }}
              />
            </div>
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
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                  <Database className="h-3.5 w-3.5 text-[#C99A5B]" />
                  <span>
                    {isNl
                      ? 'This Week in Chess (TWIC — Gratis Weekedities)'
                      : 'This Week in Chess (TWIC — Free Weekly Issues)'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {catalog.twicIssues.map((tw) => {
                    const installed =
                      doneIds.has(tw.url) ||
                      dbSources.some((s) => s.name.toLowerCase().includes(`twic #${tw.issue}`));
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
                    );
                  })}
                </div>
              </div>

              {catalog.classicCollections?.length > 0 && (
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
                    {catalog.classicCollections.map((col) => {
                      const installed =
                        doneIds.has(col.url) ||
                        dbSources.some((s) =>
                          s.name.toLowerCase().includes(col.title.split(' ')[1]?.toLowerCase() ?? col.id)
                        );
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
                      );
                    })}
                  </div>
                </div>
              )}

              {catalog.broadcasts.length > 0 && (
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
                    {catalog.broadcasts.map((bc) => {
                      const installed = doneIds.has(bc.url);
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
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : tab === 'books' ? (
            <div className="space-y-2.5">
              {catalog.books.map((bk) => {
                const installed =
                  doneIds.has(bk.url) ||
                  polyglotBooks.some((p) =>
                    p.name.toLowerCase().includes(bk.name.split(' ')[0].toLowerCase())
                  );
                return (
                  <div
                    key={bk.id}
                    className="flex items-center justify-between gap-4 rounded-lg border border-[#2C2925] bg-[#181715] p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#F2ECE1]">{bk.name}</span>
                        <span className="rounded bg-[#26231F] px-1.5 py-0.5 font-mono text-[10px] text-[#E8BF84]">
                          {bk.sizeLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#8E877E]">{bk.description}</p>
                    </div>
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
                );
              })}
            </div>
          ) : (
            <div className="space-y-2.5">
              {catalog.engines.map((eng) => {
                const alreadyInstalled =
                  doneIds.has(eng.id) ||
                  engines.some((e) =>
                    e.name.toLowerCase().includes(eng.name.split(' ')[0].toLowerCase())
                  );
                return (
                  <div
                    key={eng.id}
                    className="flex items-center justify-between gap-4 rounded-lg border border-[#2C2925] bg-[#181715] p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#F2ECE1]">{eng.name}</span>
                        <span className="rounded bg-[#26231F] px-1.5 py-0.5 font-mono text-[10px] text-[#93C5FD]">
                          github.com/{eng.repo}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#8E877E]">{eng.description}</p>
                    </div>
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
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
