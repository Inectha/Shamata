import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  deriveCustomPgnTitleFromUrl,
  filterHubBooks,
  filterHubEngines,
  isHubBookInstalled,
  isHubEngineInstalled,
  isHubPgnInstalled,
  validateCustomGithubRepo,
  validateCustomPgnUrl,
  type HubBookCategoryFilter,
  type HubEngineCpuFilter,
  type HubEngineStyleFilter,
} from '../core/downloadHubMatch';
import { t } from '../core/i18n';
import {
  formatOnlineSourceName,
  importPlayerGamesPgn,
  makeOnlineSourceId,
  sanitizeUsername,
  type ImportPlatformId,
  type ImportTimeControlId,
} from '../core/playerPgnImport';
import { STORAGE_KEYS } from '../core/storageKeys';
import type {
  DatabaseSourceInfo,
  DiscoveredEngine,
  EngineConfig,
  LanguageId,
  PgnMentorEntry,
  PolyglotBookInfo,
} from '../types/chess';

export type DownloadHubTab = 'pgn' | 'online' | 'books' | 'engines' | 'syzygy';

interface OnlineImportPrefs {
  platform: ImportPlatformId;
  username: string;
  maxGames: number;
  timeControl: ImportTimeControlId;
  color: 'both' | 'white' | 'black';
  syncedAtBySource: Record<string, number>;
}

const DEFAULT_ONLINE_PREFS: OnlineImportPrefs = {
  platform: 'lichess',
  username: '',
  maxGames: 50,
  timeControl: 'all',
  color: 'both',
  syncedAtBySource: {},
};

const ONLINE_MAX_GAME_OPTIONS = [20, 50, 100, 200, 500] as const;

function loadOnlineImportPrefs(): OnlineImportPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.ONLINE_IMPORT_PREFS);
    if (!raw) return DEFAULT_ONLINE_PREFS;
    const parsed = JSON.parse(raw) as Partial<OnlineImportPrefs>;
    return {
      platform: parsed.platform === 'chesscom' ? 'chesscom' : 'lichess',
      username: typeof parsed.username === 'string' ? parsed.username : '',
      maxGames:
        typeof parsed.maxGames === 'number' && Number.isFinite(parsed.maxGames)
          ? Math.max(20, Math.min(1000, Math.round(parsed.maxGames)))
          : 50,
      timeControl:
        parsed.timeControl === 'bullet' ||
        parsed.timeControl === 'blitz' ||
        parsed.timeControl === 'rapid' ||
        parsed.timeControl === 'classical'
          ? parsed.timeControl
          : 'all',
      color:
        parsed.color === 'white' || parsed.color === 'black' ? parsed.color : 'both',
      syncedAtBySource:
        parsed.syncedAtBySource && typeof parsed.syncedAtBySource === 'object'
          ? parsed.syncedAtBySource
          : {},
    };
  } catch {
    return DEFAULT_ONLINE_PREFS;
  }
}

function saveOnlineImportPrefs(prefs: OnlineImportPrefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.ONLINE_IMPORT_PREFS, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

function formatSyncDate(ts: number, lang: LanguageId): string {
  try {
    return new Date(ts).toLocaleDateString(lang === 'nl' ? 'nl-NL' : 'en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function isOnlineSource(src: DatabaseSourceInfo): boolean {
  return src.fileName.startsWith('Lichess — ') || src.fileName.startsWith('Chess.com — ');
}

function parseOnlineSourceInfo(
  src: DatabaseSourceInfo
): { platform: ImportPlatformId; username: string } | null {
  if (src.fileName.startsWith('Lichess — ')) {
    return { platform: 'lichess', username: src.fileName.slice('Lichess — '.length) };
  }
  if (src.fileName.startsWith('Chess.com — ')) {
    return { platform: 'chesscom', username: src.fileName.slice('Chess.com — '.length) };
  }
  return null;
}

interface DownloadHubModalProps {
  lang: LanguageId;
  initialTab?: DownloadHubTab;
  dbSources: DatabaseSourceInfo[];
  polyglotBooks: PolyglotBookInfo[];
  engines: EngineConfig[];
  onClose: () => void;
  onBusyChange?: (busy: boolean) => void;
  onDatabaseImported: (sources: DatabaseSourceInfo[], totalAll: number, title: string) => void;
  onBooksUpdated: (books: PolyglotBookInfo[], bookName: string) => void;
  onEngineInstalled: (eng: DiscoveredEngine) => void;
  onOpenDatabaseBrowser?: (sourceNameFilter?: string) => void;
  onActivateBook?: () => void;
  onUseEngine?: (eng: DiscoveredEngine) => void;
  onLinkSyzygyPath?: (syzygyDir: string) => number;
}

type HubTab = DownloadHubTab;
const HUB_TAB_ORDER: readonly HubTab[] = ['pgn', 'online', 'books', 'engines', 'syzygy'];
type PgnSourceFilter =
  | 'all'
  | 'twic'
  | 'pgn-mentor-players'
  | 'pgn-mentor-openings'
  | 'pgn-mentor-tournaments'
  | 'broadcasts';

const PGN_SECTION_PAGE_SIZE = 60;

type HubStatus = Awaited<ReturnType<NonNullable<typeof window.shamata>['hubGetStatus']>>;

function formatMb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const DownloadHubModal: React.FC<DownloadHubModalProps> = ({
  lang,
  initialTab = 'pgn',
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
  onLinkSyzygyPath,
}) => {
  const isNl = lang === 'nl';
  const [tab, setTab] = useState<HubTab>(initialTab);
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
    sourceName?: string;
    engine?: DiscoveredEngine;
  } | null>(null);
  const initialOnlinePrefs = useMemo(() => loadOnlineImportPrefs(), []);
  const [onlinePlatform, setOnlinePlatform] = useState<ImportPlatformId>(
    initialOnlinePrefs.platform
  );
  const [onlineUsername, setOnlineUsername] = useState(initialOnlinePrefs.username);
  const [onlineMaxGames, setOnlineMaxGames] = useState(initialOnlinePrefs.maxGames);
  const [onlineTimeControl, setOnlineTimeControl] = useState<ImportTimeControlId>(
    initialOnlinePrefs.timeControl
  );
  const [onlineColor, setOnlineColor] = useState<'both' | 'white' | 'black'>(
    initialOnlinePrefs.color
  );
  const [onlineFiltersOpen, setOnlineFiltersOpen] = useState(false);
  const [onlineSyncedAt, setOnlineSyncedAt] = useState<Record<string, number>>(
    initialOnlinePrefs.syncedAtBySource
  );
  const [retryCountdownSec, setRetryCountdownSec] = useState(0);
  const onlineAbortRef = useRef<AbortController | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const tabBtnRefs = useRef<Partial<Record<HubTab, HTMLButtonElement | null>>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [manualTwic, setManualTwic] = useState('');
  const [pgnSourceFilter, setPgnSourceFilter] = useState<PgnSourceFilter>('all');
  const [customPgnUrl, setCustomPgnUrl] = useState('');
  const [customPgnTitle, setCustomPgnTitle] = useState('');
  const [mentorLimits, setMentorLimits] = useState<{
    players: number;
    openings: number;
    tournaments: number;
  }>({
    players: PGN_SECTION_PAGE_SIZE,
    openings: PGN_SECTION_PAGE_SIZE,
    tournaments: PGN_SECTION_PAGE_SIZE,
  });
  const [bookCategoryFilter, setBookCategoryFilter] = useState<HubBookCategoryFilter>('all');
  const [engineStyleFilter, setEngineStyleFilter] = useState<HubEngineStyleFilter>('all');
  const [engineCpuFilter, setEngineCpuFilter] = useState<HubEngineCpuFilter>('all');
  const [customEngineRepo, setCustomEngineRepo] = useState('');
  const [customEngineKeyword, setCustomEngineKeyword] = useState('');
  const [syzygyStatus, setSyzygyStatus] = useState<{
    targetDir: string;
    freeBytes: number;
    installedBytes: number;
    rtbwCount: number;
    rtbzCount: number;
    has34Complete: boolean;
    has345Complete: boolean;
  } | null>(null);
  const [syzygyLinkedCount, setSyzygyLinkedCount] = useState<number | null>(null);
  const batchCancelRef = useRef(false);

  const manifestEntries = hubStatus?.entries ?? [];

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    return () => {
      prevFocusRef.current?.focus?.();
    };
  }, []);

  useEffect(() => {
    saveOnlineImportPrefs({
      platform: onlinePlatform,
      username: onlineUsername,
      maxGames: onlineMaxGames,
      timeControl: onlineTimeControl,
      color: onlineColor,
      syncedAtBySource: onlineSyncedAt,
    });
  }, [
    onlinePlatform,
    onlineUsername,
    onlineMaxGames,
    onlineTimeControl,
    onlineColor,
    onlineSyncedAt,
  ]);

  useEffect(() => {
    if (retryCountdownSec <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdownSec]);

  useEffect(() => {
    onBusyChange?.(Boolean(busyId));
  }, [busyId, onBusyChange]);

  useEffect(() => {
    return () => onBusyChange?.(false);
  }, [onBusyChange]);

  useEffect(() => {
    if (!busyId) return;
    const handleEscapeCancel = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (busyId === 'online-games') {
          void handleCancelDownload();
        }
      }
    };
    window.addEventListener('keydown', handleEscapeCancel, true);
    return () => window.removeEventListener('keydown', handleEscapeCancel, true);
  }, [busyId]);

  const refreshStatus = async () => {
    try {
      if (window.shamata?.hubGetStatus) {
        const st = await window.shamata.hubGetStatus();
        setHubStatus(st);
      }
      if (window.shamata?.hubGetSyzygyStatus) {
        const syz = await window.shamata.hubGetSyzygyStatus();
        setSyzygyStatus(syz);
      }
    } catch {
      // non-fatal
    }
  };

  const handleDownloadSyzygy = async (tier: '3-4' | '3-4-5') => {
    if (!window.shamata?.hubDownloadSyzygy || busyId) return;
    const itemId = `syzygy-${tier}`;
    setBusyId(itemId);
    setProgressPct(1);
    setProgressText(
      `${tier === '3-4-5' ? 'Syzygy 3-4-5' : 'Syzygy 3-4'} — ${isNl ? 'Voorbereiden...' : 'Preparing...'}`
    );
    setErrorMsg(null);
    setWarningMsg(null);
    try {
      const res = await window.shamata.hubDownloadSyzygy({ tier });
      setSyzygyStatus(res.status);
      if (res.canceled) {
        setWarningMsg(isNl ? 'Syzygy-download geannuleerd.' : 'Syzygy download cancelled.');
      } else if (res.ok) {
        const linked = onLinkSyzygyPath ? onLinkSyzygyPath(res.targetDir) : 0;
        if (linked > 0) setSyzygyLinkedCount(linked);
        setDoneIds((prev) => new Set(prev).add(itemId));
        setLastInstalledAction({
          kind: 'syzygy',
          label: isNl
            ? `Syzygy ${tier} gereed (${res.status.rtbwCount} WDL + ${res.status.rtbzCount} DTZ)${linked > 0 ? ` — gekoppeld aan ${linked} engine(s)` : ''}`
            : `Syzygy ${tier} ready (${res.status.rtbwCount} WDL + ${res.status.rtbzCount} DTZ)${linked > 0 ? ` — linked to ${linked} engine(s)` : ''}`,
        });
        await refreshStatus();
      } else {
        setErrorMsg(res.error ?? (isNl ? 'Syzygy-download mislukt.' : 'Syzygy download failed.'));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
      setProgressText(null);
      setProgressPct(0);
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
    onlineAbortRef.current?.abort();
    onlineAbortRef.current = null;
    if (window.shamata?.hubCancelDownload) {
      await window.shamata.hubCancelDownload(busyId ?? undefined);
    }
  };

  const sanitizedOnlineUsername = sanitizeUsername(onlineUsername);
  const targetOnlineSourceName = sanitizedOnlineUsername
    ? formatOnlineSourceName(onlinePlatform, sanitizedOnlineUsername)
    : '';
  const targetOnlineSourceExists = Boolean(
    targetOnlineSourceName && dbSources.some((s) => s.fileName === targetOnlineSourceName)
  );
  const syncedOnlineSources = useMemo(() => dbSources.filter(isOnlineSource), [dbSources]);

  const handleImportOnlineGames = async (
    overridePlatform?: ImportPlatformId,
    overrideUsername?: string
  ) => {
    if (busyId || retryCountdownSec > 0) return;
    const platform = overridePlatform ?? onlinePlatform;
    const rawUser = overrideUsername ?? onlineUsername;
    const username = sanitizeUsername(rawUser);
    if (!username) {
      setErrorMsg(
        isNl ? 'Voer een geldige gebruikersnaam in.' : 'Please enter a valid username.'
      );
      return;
    }
    if (overridePlatform) setOnlinePlatform(overridePlatform);
    if (overrideUsername) setOnlineUsername(overrideUsername);

    const sourceName = formatOnlineSourceName(platform, username);
    const sourceId = makeOnlineSourceId(platform, username);
    setBusyId('online-games');
    setProgressPct(5);
    setProgressText(
      isNl
        ? `Partijen van ${username} ophalen...`
        : `Fetching games for ${username}...`
    );
    setErrorMsg(null);
    setWarningMsg(null);

    try {
      if (window.shamata?.hubImportOnlineGames) {
        const res = await window.shamata.hubImportOnlineGames({
          platform,
          username,
          maxGames: onlineMaxGames,
          timeControl: onlineTimeControl,
          color: onlineColor,
        });

        if (res.canceled) {
          setWarningMsg(isNl ? 'Import geannuleerd.' : 'Import canceled.');
          return;
        }
        if (res.rateLimited) {
          const secs = Math.max(5, res.retryAfterSec ?? 60);
          setRetryCountdownSec(secs);
          setErrorMsg(t(lang, 'onlineError429').replace('{seconds}', String(secs)));
          return;
        }
        if (res.statusCode === 404) {
          setErrorMsg(t(lang, 'onlineError404'));
          return;
        }
        if (!res.ok || res.gameCount === 0) {
          setErrorMsg(
            res.error && !res.error.toLowerCase().includes('no games matched')
              ? res.error
              : t(lang, 'onlineErrorEmpty')
          );
          return;
        }

        if (res.skippedCount > 0) {
          setWarningMsg(
            t(lang, 'onlineFilteredSkippedNote').replace('{count}', String(res.skippedCount))
          );
        }
        setOnlineSyncedAt((prev) => ({ ...prev, [sourceName]: Date.now() }));
        if (res.sources) {
          onDatabaseImported(res.sources, res.totalAll ?? res.gameCount, sourceName);
        }
        setLastInstalledAction({
          kind: 'online',
          label: `${sourceName} (${res.gameCount})`,
          sourceName,
        });
      } else {
        const controller = new AbortController();
        onlineAbortRef.current = controller;
        const fetched = await importPlayerGamesPgn({
          platform,
          username,
          maxGames: onlineMaxGames,
          timeControl: onlineTimeControl,
          color: onlineColor,
          signal: controller.signal,
          onProgress: (info) => {
            const pct = info.target > 0 ? Math.min(80, Math.round((info.loaded / info.target) * 75)) : 35;
            setProgressPct(Math.max(10, pct));
            setProgressText(info.status);
          },
        });
        if (fetched.canceled) {
          setWarningMsg(isNl ? 'Import geannuleerd.' : 'Import canceled.');
          return;
        }
        if (fetched.rateLimited) {
          const secs = Math.max(5, fetched.retryAfterSec ?? 60);
          setRetryCountdownSec(secs);
          setErrorMsg(t(lang, 'onlineError429').replace('{seconds}', String(secs)));
          return;
        }
        if (fetched.statusCode === 404) {
          setErrorMsg(t(lang, 'onlineError404'));
          return;
        }
        if (!fetched.ok || fetched.gameCount === 0) {
          setErrorMsg(t(lang, 'onlineErrorEmpty'));
          return;
        }
        if ((fetched.skippedCount ?? 0) > 0) {
          setWarningMsg(
            t(lang, 'onlineFilteredSkippedNote').replace(
              '{count}',
              String(fetched.skippedCount)
            )
          );
        }
        if (window.shamata?.dbImportPgnText) {
          const imported = await window.shamata.dbImportPgnText({
            pgnText: fetched.pgnText,
            sourceName,
            sourceId,
            replaceExisting: true,
          });
          if (!imported.ok) {
            setErrorMsg(imported.error || t(lang, 'onlineErrorEmpty'));
            return;
          }
          if (imported.sources) {
            onDatabaseImported(
              imported.sources,
              imported.totalAll ?? fetched.gameCount,
              sourceName
            );
          }
        }
        setOnlineSyncedAt((prev) => ({ ...prev, [sourceName]: Date.now() }));
        setLastInstalledAction({
          kind: 'online',
          label: `${sourceName} (${fetched.gameCount})`,
          sourceName,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      onlineAbortRef.current = null;
      setBusyId(null);
      setProgressText(null);
      setProgressPct(0);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, currentId: HubTab) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const idx = HUB_TAB_ORDER.indexOf(currentId);
    const nextIdx =
      e.key === 'ArrowRight'
        ? (idx + 1) % HUB_TAB_ORDER.length
        : (idx - 1 + HUB_TAB_ORDER.length) % HUB_TAB_ORDER.length;
    const nextTab = HUB_TAB_ORDER[nextIdx];
    setTab(nextTab);
    tabBtnRefs.current[nextTab]?.focus();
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

  const handleCustomPgnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyId) return;
    const validation = validateCustomPgnUrl(customPgnUrl);
    if (!validation.ok) {
      setErrorMsg(validation.error);
      return;
    }
    const resolvedTitle =
      customPgnTitle.trim() || deriveCustomPgnTitleFromUrl(validation.url);
    const ok = await handleDownloadPgn(validation.url, resolvedTitle);
    if (ok) {
      setCustomPgnUrl('');
      setCustomPgnTitle('');
    }
  };

  const handleCustomEngineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyId) return;
    const validation = validateCustomGithubRepo(customEngineRepo);
    if (!validation.ok) {
      setErrorMsg(validation.error);
      return;
    }
    const slug = validation.repo.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const ok = await handleDownloadEngine({
      id: `custom_${slug}`,
      name: validation.repo,
      repo: validation.repo,
      assetKeyword: customEngineKeyword.trim() || 'windows',
    });
    if (ok) {
      setCustomEngineRepo('');
      setCustomEngineKeyword('');
    }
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
  }): Promise<boolean> => {
    if (!window.shamata?.hubDownloadEngine || busyId) return false;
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
        return false;
      }
      setDoneIds((prev) => new Set(prev).add(item.id));
      if (res.warning) setWarningMsg(res.warning);
      setLastInstalledAction({ kind: 'engines', label: res.engine.name, engine: res.engine });
      onEngineInstalled(res.engine);
      await refreshStatus();
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      return false;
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

  const filterMentorList = useMemo(() => {
    return (items: PgnMentorEntry[]) =>
      items.filter((col) => {
        const installed =
          doneIds.has(col.url) ||
          isHubPgnInstalled({
            url: col.url,
            title: col.title,
            manifest: manifestEntries,
            dbSources,
          });
        if (onlyMissing && installed) return false;
        if (q && !`${col.title} ${col.description} ${col.url}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      });
  }, [doneIds, manifestEntries, dbSources, onlyMissing, q]);

  const filteredMentorPlayers = useMemo(() => {
    if (!catalog) return [];
    const base: PgnMentorEntry[] =
      catalog.pgnMentorPlayers && catalog.pgnMentorPlayers.length > 0
        ? catalog.pgnMentorPlayers
        : (catalog.classicCollections ?? []).map((col) => ({
            ...col,
            section: 'players' as const,
          }));
    return filterMentorList(base);
  }, [catalog, filterMentorList]);

  const filteredMentorOpenings = useMemo(() => {
    if (!catalog) return [];
    return filterMentorList(catalog.pgnMentorOpenings ?? []);
  }, [catalog, filterMentorList]);

  const filteredMentorTournaments = useMemo(() => {
    if (!catalog) return [];
    return filterMentorList(catalog.pgnMentorTournaments ?? []);
  }, [catalog, filterMentorList]);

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
    return filterHubBooks(catalog.books, {
      query: searchQuery,
      category: bookCategoryFilter,
    }).filter((bk) => {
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
      return true;
    });
  }, [catalog, doneIds, manifestEntries, polyglotBooks, onlyMissing, searchQuery, bookCategoryFilter]);

  const filteredEngines = useMemo(() => {
    if (!catalog) return [];
    return filterHubEngines(catalog.engines, {
      query: searchQuery,
      style: engineStyleFilter,
      cpu: engineCpuFilter,
    }).filter((eng) => {
      const { installed } = isHubEngineInstalled({
        id: eng.id,
        aliases: eng.aliases,
        manifest: manifestEntries,
        engines,
      });
      const isInstalled = doneIds.has(eng.id) || installed;
      if (onlyMissing && isInstalled) return false;
      return true;
    });
  }, [
    catalog,
    doneIds,
    manifestEntries,
    engines,
    onlyMissing,
    searchQuery,
    engineStyleFilter,
    engineCpuFilter,
  ]);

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
        className="flex h-[86vh] w-full max-w-[1000px] flex-col overflow-hidden rounded-xl border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-[0_24px_75px_rgba(0,0,0,0.78)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C99A5B]/45 bg-sh-elevated">
              <Download className="h-4.5 w-4.5 text-sh-accent-text" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-[var(--sh-text-primary)]">
                {isNl
                  ? 'Open-Source & Gratis Schaakbibliotheek (Download Hub)'
                  : 'Open-Source & Free Chess Resource Hub'}
              </h2>
              <p className="flex items-center gap-1.5 text-[11px] text-[var(--sh-text-muted)]">
                <Heart className="h-3 w-3 text-sh-accent-text" />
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
                className="flex items-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px] text-[var(--sh-text-secondary)] hover:border-sh-accent"
              >
                <HardDrive className="h-3.5 w-3.5 text-sh-accent-text" />
                <span className="font-mono">{formatMb(hubStatus.totalBytes)}</span>
                <FolderOpen className="h-3.5 w-3.5 text-[var(--sh-text-muted)]" />
              </button>
            )}
            <button
              onClick={() => void loadCatalog()}
              disabled={loadingCatalog || Boolean(busyId)}
              className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-xs text-[var(--sh-text-secondary)] hover:border-sh-accent disabled:opacity-45"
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
              className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] disabled:opacity-35"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs + Search/Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-5 py-2 text-xs">
          <div
            role="tablist"
            aria-label={isNl ? 'Download Hub tabbladen' : 'Download Hub tabs'}
            className="flex flex-wrap items-center gap-2"
          >
            {(
              [
                {
                  id: 'pgn' as const,
                  icon: <Database className="h-3.5 w-3.5" />,
                  label: 'PGN',
                },
                {
                  id: 'online' as const,
                  icon: <Globe2 className="h-3.5 w-3.5" />,
                  label: t(lang, 'onlineGamesTab'),
                },
                {
                  id: 'books' as const,
                  icon: <BookOpen className="h-3.5 w-3.5" />,
                  label: isNl ? 'Boeken (.bin)' : 'Books (.bin)',
                },
                {
                  id: 'engines' as const,
                  icon: <Cpu className="h-3.5 w-3.5" />,
                  label: 'Engines',
                },
                {
                  id: 'syzygy' as const,
                  icon: <HardDrive className="h-3.5 w-3.5" />,
                  label: 'Syzygy 3-4-5',
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                ref={(el) => {
                  tabBtnRefs.current[item.id] = el;
                }}
                id={`hub-tab-${item.id}`}
                data-testid={`hub-tab-${item.id}`}
                role="tab"
                type="button"
                aria-selected={tab === item.id}
                aria-controls={`hub-tabpanel-${item.id}`}
                tabIndex={tab === item.id ? 0 : -1}
                onClick={() => setTab(item.id)}
                onKeyDown={(e) => handleTabKeyDown(e, item.id)}
                className={`flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--shamata-accent)] ${
                  tab === item.id
                    ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] font-semibold text-[var(--sh-text-primary)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.22)]'
                    : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {tab !== 'syzygy' && tab !== 'online' && (
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-sh-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isNl ? 'Zoeken in catalogus...' : 'Search catalog...'}
                  className="w-44 rounded-md border border-sh-border-subtle bg-sh-app py-1 pr-2.5 pl-8 text-xs text-sh-primary placeholder:text-[var(--sh-text-muted)] outline-none focus:border-sh-accent"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-sh-secondary select-none">
                <input
                  type="checkbox"
                  checked={onlyMissing}
                  onChange={(e) => setOnlyMissing(e.target.checked)}
                  className="accent-[var(--shamata-accent)]"
                />
                <span>{isNl ? 'Alleen nieuw' : 'Not installed'}</span>
              </label>
            </div>
          )}
        </div>

        {/* Live Progress / Cancel Banner */}
        {busyId && progressText && (
          <div
            aria-live="polite"
            className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-5 py-2 text-xs"
          >
            <div className="mb-1 flex items-center justify-between gap-2 text-[var(--sh-text-primary)]">
              <span className="flex min-w-0 items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--sh-accent-text)]" />
                <span className="truncate">{progressText}</span>
              </span>
              <div className="flex shrink-0 items-center gap-3">
                <span className="font-mono tabular-nums text-[var(--sh-accent-text)]">
                  {progressPct}%
                </span>
                <button
                  type="button"
                  onClick={() => void handleCancelDownload()}
                  className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--sh-text-secondary)] hover:border-[var(--sh-status-danger-border)] hover:text-[var(--sh-status-danger)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--shamata-accent)]"
                >
                  {isNl ? 'Annuleren' : 'Cancel'}
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--sh-bg-elevated)]">
              <div
                className="h-full bg-[var(--shamata-accent)] transition-all duration-150"
                style={{ width: `${Math.max(5, progressPct)}%` }}
              />
            </div>
          </div>
        )}

        {/* Post-download quick action bar */}
        {lastInstalledAction && !busyId && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-5 py-2 text-xs text-[var(--sh-text-primary)]">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--sh-accent-text)]" />
              <span>
                {isNl
                  ? `"${lastInstalledAction.label}" is klaar voor gebruik.`
                  : `"${lastInstalledAction.label}" is ready to use.`}
              </span>
            </span>
            <div className="flex items-center gap-2">
              {(lastInstalledAction.kind === 'pgn' || lastInstalledAction.kind === 'online') &&
                onOpenDatabaseBrowser && (
                  <button
                    type="button"
                    onClick={() => {
                      const filter = lastInstalledAction.sourceName;
                      onClose();
                      onOpenDatabaseBrowser(filter);
                    }}
                    className="flex items-center gap-1 rounded border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sh-text-primary)] hover:bg-[var(--sh-primary-bg-hover)]"
                  >
                    <span>{t(lang, 'openAnalyseBtn')}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              {lastInstalledAction.kind === 'books' && onActivateBook && (
                <button
                  onClick={() => {
                    onClose();
                    onActivateBook();
                  }}
                  className="flex items-center gap-1 rounded border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sh-text-primary)] hover:bg-[var(--sh-primary-bg-hover)]"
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
                  className="flex items-center gap-1 rounded border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sh-text-primary)] hover:bg-[var(--sh-primary-bg-hover)]"
                >
                  <span>{isNl ? 'Gebruik in Studio' : 'Use in Studio'}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
              <button
                onClick={() => setLastInstalledAction(null)}
                className="rounded p-0.5 text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {warningMsg && (
          <div className="flex items-center gap-2 border-b border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-5 py-2 text-xs text-[var(--sh-text-secondary)]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--sh-accent-text)]" />
            <span>{warningMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="border-b border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] px-5 py-2 text-xs text-[var(--sh-status-danger)]"
          >
            {errorMsg}
          </div>
        )}

        {/* Body */}
        <div
          id={`hub-tabpanel-${tab}`}
          role="tabpanel"
          aria-labelledby={`hub-tab-${tab}`}
          className="min-h-0 flex-1 overflow-y-auto p-5"
        >
          {tab === 'online' ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-sh-border-subtle bg-sh-surface p-4">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-sh-primary">
                      <Globe2 className="h-4 w-4 text-sh-accent-text" />
                      <span>{t(lang, 'onlineGamesTab')}</span>
                    </h3>
                    <p className="mt-0.5 text-xs text-sh-muted">
                      {t(lang, 'onlineGamesSubtitle')}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleImportOnlineGames();
                  }}
                  className="space-y-3"
                >
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-sh-muted">
                        {t(lang, 'onlinePlatformLabel')}
                      </span>
                      <div className="flex items-center gap-1 rounded border border-sh-border-subtle bg-sh-app p-0.5">
                        {(
                          [
                            { id: 'lichess' as const, label: 'Lichess' },
                            { id: 'chesscom' as const, label: 'Chess.com' },
                          ] as const
                        ).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            aria-pressed={onlinePlatform === p.id}
                            onClick={() => setOnlinePlatform(p.id)}
                            className={`rounded-[2px] px-3 py-1 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--shamata-accent)] ${
                              onlinePlatform === p.id
                                ? 'bg-[var(--sh-primary-bg)] font-semibold text-sh-primary ring-1 ring-[var(--sh-primary-border)]'
                                : 'text-sh-muted hover:text-sh-primary'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex min-w-[200px] flex-1 flex-col gap-1">
                      <span className="text-[11px] font-medium text-sh-muted">
                        {t(lang, 'onlineUsernameLabel')}
                      </span>
                      <input
                        data-testid="online-username-input"
                        type="text"
                        value={onlineUsername}
                        onChange={(e) => setOnlineUsername(e.target.value)}
                        placeholder={t(lang, 'onlineUsernamePlaceholder')}
                        className="w-full rounded-md border border-sh-border-subtle bg-sh-app px-3 py-1.5 text-xs text-sh-primary placeholder:text-[var(--sh-text-muted)] outline-none focus:border-sh-accent"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setOnlineFiltersOpen((v) => !v)}
                      aria-expanded={onlineFiltersOpen}
                      className="flex items-center gap-1 rounded border border-sh-border-subtle bg-sh-panel px-3 py-1.5 text-xs font-medium text-sh-secondary hover:border-sh-accent hover:text-sh-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--shamata-accent)]"
                    >
                      <span>{t(lang, 'onlineFiltersToggle')}</span>
                      {onlineFiltersOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      data-testid="online-fetch-btn"
                      type="submit"
                      disabled={
                        Boolean(busyId) || !sanitizedOnlineUsername || retryCountdownSec > 0
                      }
                      className="flex items-center gap-1.5 rounded border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-4 py-1.5 text-xs font-semibold text-sh-primary transition hover:bg-[var(--sh-primary-bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--shamata-accent)] disabled:opacity-45"
                    >
                      {busyId === 'online-games' ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>{t(lang, 'fetchingGamesBtn')}</span>
                        </>
                      ) : retryCountdownSec > 0 ? (
                        <span className="font-mono tabular-nums">
                          {t(lang, 'onlineRetryCountdown').replace(
                            '{seconds}',
                            String(retryCountdownSec)
                          )}
                        </span>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          <span>{t(lang, 'fetchGamesBtn')}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {onlineFiltersOpen && (
                    <div className="flex flex-wrap items-center gap-4 rounded-md border border-sh-border-subtle bg-sh-panel p-3">
                      <label className="flex items-center gap-2 text-xs text-sh-secondary">
                        <span>{t(lang, 'onlineMaxGamesLabel')}</span>
                        <select
                          value={onlineMaxGames}
                          onChange={(e) => setOnlineMaxGames(Number(e.target.value))}
                          className="rounded border border-sh-border-subtle bg-sh-app px-2 py-1 font-mono text-xs text-sh-primary outline-none focus:border-sh-accent"
                        >
                          {ONLINE_MAX_GAME_OPTIONS.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex items-center gap-2 text-xs text-sh-secondary">
                        <span>{t(lang, 'onlineTimeControlLabel')}</span>
                        <select
                          value={onlineTimeControl}
                          onChange={(e) =>
                            setOnlineTimeControl(e.target.value as ImportTimeControlId)
                          }
                          className="rounded border border-sh-border-subtle bg-sh-app px-2 py-1 text-xs text-sh-primary outline-none focus:border-sh-accent"
                        >
                          <option value="all">{t(lang, 'onlineTcAll')}</option>
                          <option value="rapid">{t(lang, 'onlineTcRapid')}</option>
                          <option value="classical">{t(lang, 'onlineTcClassical')}</option>
                          <option value="blitz">{t(lang, 'onlineTcBlitz')}</option>
                          <option value="bullet">{t(lang, 'onlineTcBullet')}</option>
                        </select>
                      </label>

                      <label className="flex items-center gap-2 text-xs text-sh-secondary">
                        <span>{t(lang, 'onlineColorLabel')}</span>
                        <select
                          value={onlineColor}
                          onChange={(e) =>
                            setOnlineColor(e.target.value as 'both' | 'white' | 'black')
                          }
                          className="rounded border border-sh-border-subtle bg-sh-app px-2 py-1 text-xs text-sh-primary outline-none focus:border-sh-accent"
                        >
                          <option value="both">{t(lang, 'onlineColorBoth')}</option>
                          <option value="white">{t(lang, 'onlineColorWhite')}</option>
                          <option value="black">{t(lang, 'onlineColorBlack')}</option>
                        </select>
                      </label>
                    </div>
                  )}

                  {onlineTimeControl === 'bullet' && (
                    <div className="flex items-center gap-2 rounded border border-[var(--sh-status-warning-border)] bg-[var(--sh-status-warning-bg)] px-3 py-1.5 text-[11px] text-[var(--sh-status-warning)]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{t(lang, 'onlineBulletHint')}</span>
                    </div>
                  )}

                  {targetOnlineSourceExists && (
                    <p className="text-[11px] text-sh-muted">
                      {t(lang, 'replaceSourceHint').replace('{source}', targetOnlineSourceName)}
                    </p>
                  )}
                </form>
              </div>

              {syncedOnlineSources.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-semibold tracking-wide text-sh-muted uppercase">
                    {t(lang, 'onlineSyncedSourcesTitle')}
                  </h4>
                  <div className="grid gap-2">
                    {syncedOnlineSources.map((src) => {
                      const parsed = parseOnlineSourceInfo(src);
                      const syncedAt = onlineSyncedAt[src.fileName] ?? src.addedAt;
                      return (
                        <div
                          key={src.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-sh-border-subtle bg-sh-surface px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-sh-primary">
                              {src.fileName}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-sh-muted">
                              <span>
                                {src.gameCount.toLocaleString()}{' '}
                                {isNl ? 'partijen' : 'games'}
                              </span>
                              {syncedAt > 0 && (
                                <span>
                                  ·{' '}
                                  {t(lang, 'onlineLastSyncedLabel').replace(
                                    '{date}',
                                    formatSyncDate(syncedAt, lang)
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {parsed && (
                              <button
                                type="button"
                                disabled={Boolean(busyId) || retryCountdownSec > 0}
                                onClick={() =>
                                  void handleImportOnlineGames(parsed.platform, parsed.username)
                                }
                                className="flex items-center gap-1 rounded border border-sh-border-subtle bg-sh-panel px-2.5 py-1 text-[11px] font-medium text-sh-secondary hover:border-sh-accent hover:text-sh-primary disabled:opacity-45"
                              >
                                <RefreshCw className="h-3 w-3" />
                                <span>{t(lang, 'resyncGamesBtn')}</span>
                              </button>
                            )}
                            {onOpenDatabaseBrowser && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenDatabaseBrowser(src.fileName);
                                }}
                                className="flex items-center gap-1 rounded border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-2.5 py-1 text-[11px] font-semibold text-sh-primary hover:bg-[var(--sh-primary-bg-hover)]"
                              >
                                <span>{t(lang, 'openAnalyseBtn')}</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : loadingCatalog && !catalog ? (
            <div className="flex h-44 items-center justify-center gap-2 text-xs text-sh-accent-text">
              <Loader2 className="h-4 w-4 animate-spin text-sh-accent-text" />
              <span>{isNl ? 'Gratis bronnen ophalen...' : 'Fetching free sources...'}</span>
            </div>
          ) : !catalog ? (
            <div className="rounded-lg border border-sh-border-subtle bg-sh-surface p-4 text-xs text-sh-muted">
              {isNl
                ? 'Download Hub vereist de desktopversie en een internetverbinding.'
                : 'Download Hub requires the desktop app and an internet connection.'}
            </div>
          ) : tab === 'pgn' ? (
            <div className="space-y-5">
              {/* PGN Source Filter + Custom PGN/ZIP URL */}
              <div className="flex flex-col gap-2.5 rounded-lg border border-sh-border-subtle bg-sh-surface p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="hub-pgn-source-select"
                      className="text-[11px] font-medium text-sh-muted"
                    >
                      {isNl ? 'Bron:' : 'Source:'}
                    </label>
                    <select
                      id="hub-pgn-source-select"
                      data-testid="hub-pgn-source-select"
                      value={pgnSourceFilter}
                      onChange={(e) => setPgnSourceFilter(e.target.value as PgnSourceFilter)}
                      className="rounded border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-xs text-sh-primary outline-none focus:border-sh-accent"
                    >
                      <option value="all">{isNl ? 'Alle bronnen' : 'All sources'}</option>
                      <option value="twic">
                        {isNl ? 'TWIC Weekedities' : 'TWIC Weekly'}
                      </option>
                      <option value="pgn-mentor-players">
                        {isNl
                          ? `PGN Mentor — Spelers (${filteredMentorPlayers.length})`
                          : `PGN Mentor — Players (${filteredMentorPlayers.length})`}
                      </option>
                      <option value="pgn-mentor-openings">
                        {isNl
                          ? `PGN Mentor — Openingen (${filteredMentorOpenings.length})`
                          : `PGN Mentor — Openings (${filteredMentorOpenings.length})`}
                      </option>
                      <option value="pgn-mentor-tournaments">
                        {isNl
                          ? `PGN Mentor — Toernooien (${filteredMentorTournaments.length})`
                          : `PGN Mentor — Tournaments (${filteredMentorTournaments.length})`}
                      </option>
                      <option value="broadcasts">
                        {isNl
                          ? `Lichess Broadcasts (${filteredBroadcasts.length})`
                          : `Lichess Broadcasts (${filteredBroadcasts.length})`}
                      </option>
                    </select>
                  </div>
                  <span className="text-[11px] text-sh-muted">
                    {catalog.pgnMentorIsFallback
                      ? isNl
                        ? 'PGN Mentor offline — klassieke selectie actief'
                        : 'PGN Mentor offline — curated fallback active'
                      : isNl
                        ? `${filteredMentorPlayers.length + filteredMentorOpenings.length + filteredMentorTournaments.length} PGN Mentor archieven`
                        : `${filteredMentorPlayers.length + filteredMentorOpenings.length + filteredMentorTournaments.length} PGN Mentor archives`}
                  </span>
                </div>

                <form
                  data-testid="hub-custom-pgn-form"
                  onSubmit={(e) => void handleCustomPgnSubmit(e)}
                  className="flex flex-wrap items-center gap-2 border-t border-sh-border-subtle pt-2.5"
                >
                  <input
                    type="text"
                    value={customPgnUrl}
                    onChange={(e) => setCustomPgnUrl(e.target.value)}
                    aria-label={isNl ? 'Aangepaste PGN/ZIP URL' : 'Custom PGN/ZIP URL'}
                    placeholder={
                      isNl
                        ? 'Aangepaste PGN/ZIP URL (https://.../partijen.pgn)'
                        : 'Custom PGN/ZIP URL (https://.../games.pgn)'
                    }
                    className="min-w-[220px] flex-1 rounded border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-xs text-sh-primary placeholder-[#736D65] outline-none focus:border-sh-accent"
                  />
                  <input
                    type="text"
                    value={customPgnTitle}
                    onChange={(e) => setCustomPgnTitle(e.target.value)}
                    aria-label={isNl ? 'Optionele titel' : 'Optional title'}
                    placeholder={isNl ? 'Titel (optioneel)' : 'Title (optional)'}
                    className="w-40 rounded border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-xs text-sh-primary placeholder-[#736D65] outline-none focus:border-sh-accent"
                  />
                  <button
                    type="submit"
                    disabled={Boolean(busyId) || !customPgnUrl.trim()}
                    className="rounded border border-sh-border-strong bg-[#24211D] px-3 py-1 text-xs font-medium text-sh-primary hover:border-sh-accent disabled:opacity-40"
                  >
                    {isNl ? 'Importeer URL' : 'Import URL'}
                  </button>
                </form>
              </div>

              {/* TWIC section with batch + manual issue */}
              {(pgnSourceFilter === 'all' || pgnSourceFilter === 'twic') && (
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-sh-muted uppercase">
                      <Database className="h-3.5 w-3.5 text-sh-accent-text" />
                      <span>
                        {isNl
                          ? 'This Week in Chess (TWIC — Gratis Weekedities)'
                          : 'This Week in Chess (TWIC — Free Weekly Issues)'}
                      </span>
                      {catalog.twicIssues.some((t) => t.isFallback) && (
                        <span className="rounded bg-[#362819] px-1.5 py-0.5 text-[10px] font-normal normal-case text-sh-accent-text">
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
                          className="w-32 rounded border border-sh-border-subtle bg-sh-app px-2 py-1 text-[11px] text-sh-primary placeholder-[#736D65] outline-none focus:border-sh-accent"
                        />
                        <button
                          type="submit"
                          disabled={Boolean(busyId) || !manualTwic.trim()}
                          className="rounded border border-sh-border-strong bg-[#24211D] px-2 py-1 text-[11px] text-[#E5DEC9] hover:border-sh-accent disabled:opacity-40"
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
                          className="flex items-center justify-between gap-3 rounded-lg border border-sh-border-subtle bg-sh-surface p-3"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-sh-primary">
                              {tw.title}
                            </div>
                            <div className="text-[11px] text-sh-muted">{tw.dateHint}</div>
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
                                  ? 'border border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_40%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_12%,transparent)] text-[var(--shamata-accent,#C99A5B)]'
                                  : 'border border-[#8A6D46]/60 bg-[#C99A5B]/18 font-semibold text-[var(--sh-text-primary)] hover:border-[#8A6D46] hover:bg-[#C99A5B]/28'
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

              {/* PGN Mentor Dynamic Sections */}
              {(
                [
                  {
                    key: 'players' as const,
                    filterKey: 'pgn-mentor-players' as const,
                    items: filteredMentorPlayers,
                    heading: isNl
                      ? 'PGN Mentor — Spelersarchieven'
                      : 'PGN Mentor — Player Archives',
                  },
                  {
                    key: 'openings' as const,
                    filterKey: 'pgn-mentor-openings' as const,
                    items: filteredMentorOpenings,
                    heading: isNl
                      ? 'PGN Mentor — Openingen'
                      : 'PGN Mentor — Opening Archives',
                  },
                  {
                    key: 'tournaments' as const,
                    filterKey: 'pgn-mentor-tournaments' as const,
                    items: filteredMentorTournaments,
                    heading: isNl
                      ? 'PGN Mentor — Toernooien & Events'
                      : 'PGN Mentor — Tournament Archives',
                  },
                ] as const
              ).map((sec) => {
                if (pgnSourceFilter !== 'all' && pgnSourceFilter !== sec.filterKey) return null;
                if (sec.items.length === 0) return null;
                const limit = mentorLimits[sec.key];
                const visibleItems = sec.items.slice(0, limit);
                const remaining = sec.items.length - visibleItems.length;
                return (
                  <div key={sec.key}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-sh-muted uppercase">
                        <BookOpen className="h-3.5 w-3.5 text-sh-accent-text" />
                        <span>
                          {sec.heading} ({sec.items.length})
                        </span>
                        {sec.key === 'players' && catalog.pgnMentorIsFallback && (
                          <span className="rounded bg-[#362819] px-1.5 py-0.5 text-[10px] font-normal normal-case text-sh-accent-text">
                            {isNl ? 'Offline selectie' : 'Curated fallback'}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {visibleItems.map((col) => {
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
                            className="flex items-center justify-between gap-3 rounded-lg border border-sh-border-subtle bg-sh-surface p-3"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-sh-primary">
                                {col.title}
                              </div>
                              <div className="truncate text-[11px] text-sh-muted">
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
                                    ? 'border border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_40%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_12%,transparent)] text-[var(--shamata-accent,#C99A5B)]'
                                    : 'border border-[#8A6D46]/60 bg-[#C99A5B]/18 font-semibold text-[var(--sh-text-primary)] hover:border-[#8A6D46] hover:bg-[#C99A5B]/28'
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
                    {remaining > 0 && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setMentorLimits((prev) => ({
                              ...prev,
                              [sec.key]: prev[sec.key] + PGN_SECTION_PAGE_SIZE,
                            }))
                          }
                          className="rounded border border-sh-border-strong bg-sh-elevated px-3 py-1 text-[11px] font-medium text-sh-secondary hover:border-sh-accent"
                        >
                          {isNl
                            ? `Toon ${Math.min(PGN_SECTION_PAGE_SIZE, remaining)} meer`
                            : `Show ${Math.min(PGN_SECTION_PAGE_SIZE, remaining)} more`}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMentorLimits((prev) => ({
                              ...prev,
                              [sec.key]: sec.items.length,
                            }))
                          }
                          className="rounded border border-sh-border-strong bg-sh-elevated px-3 py-1 text-[11px] font-medium text-sh-accent-text hover:border-sh-accent"
                        >
                          {isNl
                            ? `Toon alles (${sec.items.length})`
                            : `Show all (${sec.items.length})`}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {(pgnSourceFilter === 'all' || pgnSourceFilter === 'broadcasts') &&
                filteredBroadcasts.length > 0 && (
                  <div>
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-sh-muted uppercase">
                      <Globe2 className="h-3.5 w-3.5 text-sh-accent-text" />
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
                            className="flex items-center justify-between gap-3 rounded-lg border border-sh-border-subtle bg-sh-surface p-3"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-sh-primary">
                                {bc.name}
                              </div>
                              <div className="text-[11px] text-sh-muted">Lichess Official PGN</div>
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
                                    ? 'border border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_40%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_12%,transparent)] text-[var(--shamata-accent,#C99A5B)]'
                                    : 'border border-[#8A6D46]/60 bg-[#C99A5B]/18 font-semibold text-[var(--sh-text-primary)] hover:border-[#8A6D46] hover:bg-[#C99A5B]/28'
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

              {((pgnSourceFilter === 'twic' && filteredTwic.length === 0) ||
                (pgnSourceFilter === 'pgn-mentor-players' && filteredMentorPlayers.length === 0) ||
                (pgnSourceFilter === 'pgn-mentor-openings' && filteredMentorOpenings.length === 0) ||
                (pgnSourceFilter === 'pgn-mentor-tournaments' &&
                  filteredMentorTournaments.length === 0) ||
                (pgnSourceFilter === 'broadcasts' && filteredBroadcasts.length === 0) ||
                (pgnSourceFilter === 'all' &&
                  filteredTwic.length === 0 &&
                  filteredMentorPlayers.length === 0 &&
                  filteredMentorOpenings.length === 0 &&
                  filteredMentorTournaments.length === 0 &&
                  filteredBroadcasts.length === 0)) && (
                <div className="rounded-lg border border-sh-border-subtle bg-sh-surface p-6 text-center text-xs text-sh-muted">
                  {isNl
                    ? 'Geen PGN-bronnen gevonden voor dit filter.'
                    : 'No PGN sources match the current filter.'}
                </div>
              )}
            </div>
          ) : tab === 'books' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sh-border-subtle bg-sh-surface p-3">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="hub-book-category-select"
                    className="text-[11px] font-medium text-sh-muted"
                  >
                    {isNl ? 'Categorie:' : 'Category:'}
                  </label>
                  <select
                    id="hub-book-category-select"
                    data-testid="hub-book-category-select"
                    value={bookCategoryFilter}
                    onChange={(e) =>
                      setBookCategoryFilter(e.target.value as HubBookCategoryFilter)
                    }
                    className="rounded border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-xs text-sh-primary outline-none focus:border-sh-accent"
                  >
                    <option value="all">{isNl ? 'Alle categorieën' : 'All categories'}</option>
                    <option value="gm-theory">{isNl ? 'GM Theorie' : 'GM Theory'}</option>
                    <option value="tournament">{isNl ? 'Toernooi' : 'Tournament'}</option>
                    <option value="club">Club &amp; Gambits</option>
                    <option value="variety">{isNl ? 'Sparring / Variatie' : 'Sparring / Variety'}</option>
                  </select>
                </div>
                <span className="text-[11px] text-sh-muted">
                  {catalog.booksSource === 'github'
                    ? isNl
                      ? `${filteredBooks.length} Polyglot-boeken (incl. GitHub)`
                      : `${filteredBooks.length} Polyglot books (incl. GitHub)`
                    : isNl
                      ? `${filteredBooks.length} Polyglot-boeken`
                      : `${filteredBooks.length} Polyglot books`}
                </span>
              </div>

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
                    className="flex items-center justify-between gap-4 rounded-lg border border-sh-border-subtle bg-sh-surface p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-sh-primary">{bk.name}</span>
                        <span className="rounded bg-[#26231F] px-1.5 py-0.5 font-mono text-[10px] text-sh-accent-text">
                          {bk.sizeLabel}
                        </span>
                        <span className="rounded border border-sh-border-strong bg-[#211E1A] px-1.5 py-0.5 text-[10px] text-sh-secondary">
                          {bookCategoryLabel(bk.category)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-sh-muted">{bk.description}</p>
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
                            ? 'border border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_40%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_12%,transparent)] text-[var(--shamata-accent,#C99A5B)]'
                            : 'border border-[#8A6D46]/60 bg-[#C99A5B]/18 font-semibold text-[var(--sh-text-primary)] hover:border-[#8A6D46] hover:bg-[#C99A5B]/28'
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
                <div className="rounded-lg border border-sh-border-subtle bg-sh-surface p-6 text-center text-xs text-sh-muted">
                  {isNl
                    ? 'Geen openingsboeken gevonden voor dit filter.'
                    : 'No opening books match the current filter.'}
                </div>
              )}
            </div>
          ) : tab === 'syzygy' ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg border border-[#2D2A26] bg-sh-surface p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sh-primary">
                      {isNl ? 'Syzygy Eindspel-tablebases (WDL + DTZ)' : 'Syzygy Endgame Tablebases (WDL + DTZ)'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-sh-muted">
                      {isNl
                        ? 'Perfecte eindspelanalyse en exacte 50-zettenregel-afstand (DTZ) voor Shamata-NNUE en andere UCI-engines.'
                        : 'Exact endgame evaluation and 50-move distance (DTZ) for Shamata-NNUE and compatible UCI engines.'}
                    </div>
                  </div>
                  {syzygyStatus && (
                    <div className="rounded border border-sh-border-subtle bg-sh-app px-2.5 py-1 font-mono text-[10.5px] text-sh-secondary">
                      {isNl ? 'Vrij:' : 'Free:'} {(syzygyStatus.freeBytes / (1024 * 1024 * 1024)).toFixed(1)} GB ·{' '}
                      {syzygyStatus.rtbwCount} WDL / {syzygyStatus.rtbzCount} DTZ ({formatMb(syzygyStatus.installedBytes)})
                    </div>
                  )}
                </div>
                {syzygyStatus?.targetDir && (
                  <div className="mt-2 truncate font-mono text-[10.5px] text-sh-muted" title={syzygyStatus.targetDir}>
                    {isNl ? 'Doelmap:' : 'Folder:'} {syzygyStatus.targetDir}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col justify-between rounded-lg border border-[#2D2A26] bg-[#1A1917] p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sh-primary">
                        {isNl ? '3-4 Stukken (Snel)' : '3-4 Pieces (Fast)'}
                      </span>
                      <span className="rounded bg-[#25221E] px-1.5 py-0.5 font-mono text-[10px] text-sh-accent-text">
                        ~7 MB · 70 files
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-sh-muted">
                      {isNl
                        ? 'Alle 3- en 4-stukken eindspelen (incl. K+Q vs K, K+R vs K, K+P vs K). Direct klaar.'
                        : 'All 3- and 4-piece endgames. Quick download and minimal disk footprint.'}
                    </p>
                  </div>
                  <button
                    disabled={Boolean(busyId) || (syzygyStatus !== null && syzygyStatus.freeBytes > 0 && syzygyStatus.freeBytes < 25_000_000)}
                    onClick={() => void handleDownloadSyzygy('3-4')}
                    className={`mt-3 flex items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition ${
                      syzygyStatus?.has34Complete
                        ? 'border border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_40%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_12%,transparent)] text-[var(--shamata-accent,#C99A5B)]'
                        : 'border border-[#8A6D46]/60 bg-[#C99A5B]/18 font-semibold text-[var(--sh-text-primary)] hover:border-[#8A6D46] hover:bg-[#C99A5B]/28'
                    } disabled:opacity-45`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {syzygyStatus?.has34Complete
                        ? isNl
                          ? '3-4 Compleet (verifieer)'
                          : '3-4 Complete (verify)'
                        : isNl
                          ? 'Download 3-4 Stukken'
                          : 'Download 3-4 Pieces'}
                    </span>
                  </button>
                </div>

                <div className="flex flex-col justify-between rounded-lg border border-[#3E352B] bg-[#1A1917] p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sh-primary">
                        {isNl ? '3-4-5 Stukken (Volledig GM)' : '3-4-5 Pieces (Full GM)'}
                      </span>
                      <span className="rounded bg-[#25221E] px-1.5 py-0.5 font-mono text-[10px] text-sh-accent-text">
                        ~940 MB · 290 files
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-sh-muted">
                      {isNl
                        ? 'Volledige 5-stukken eindspeldatabase (WDL+DTZ). Vereist minimaal 1.3 GB vrije schijfruimte.'
                        : 'Complete 5-man WDL+DTZ tables. Requires at least 1.3 GB free disk space.'}
                    </p>
                    {syzygyStatus && syzygyStatus.freeBytes > 0 && syzygyStatus.freeBytes < 1_300_000_000 && (
                      <p className="mt-1 text-[10.5px] text-[#E08A82]">
                        {isNl ? 'Onvoldoende vrije schijfruimte (< 1.3 GB).' : 'Insufficient free disk space (< 1.3 GB).'}
                      </p>
                    )}
                  </div>
                  <button
                    disabled={Boolean(busyId) || (syzygyStatus !== null && syzygyStatus.freeBytes > 0 && syzygyStatus.freeBytes < 1_300_000_000)}
                    onClick={() => void handleDownloadSyzygy('3-4-5')}
                    className={`mt-3 flex items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition ${
                      syzygyStatus?.has345Complete
                        ? 'border border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_40%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_12%,transparent)] text-[var(--shamata-accent,#C99A5B)]'
                        : 'border border-[#8A6D46]/60 bg-[#C99A5B]/18 font-semibold text-[var(--sh-text-primary)] hover:border-[#8A6D46] hover:bg-[#C99A5B]/28'
                    } disabled:opacity-45`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {syzygyStatus?.has345Complete
                        ? isNl
                          ? '3-4-5 Compleet (verifieer)'
                          : '3-4-5 Complete (verify)'
                        : isNl
                          ? 'Download 3-4-5 Stukken'
                          : 'Download 3-4-5 Pieces'}
                    </span>
                  </button>
                </div>
              </div>

              {onLinkSyzygyPath && syzygyStatus && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2D2A26] bg-sh-surface px-3.5 py-2.5">
                  <div className="text-[11px] text-sh-secondary">
                    {engines.length > 0
                      ? isNl
                        ? `${engines.length} geconfigureerde engine(s) beschikbaar voor automatische SyzygyPath-koppeling.`
                        : `${engines.length} configured engine(s) ready for automatic SyzygyPath linking.`
                      : isNl
                        ? 'Nog geen engines geconfigureerd.'
                        : 'No engines configured yet.'}
                    {syzygyLinkedCount !== null && (
                      <span className="ml-2 text-[#86C397]">
                        ({isNl ? `Gekoppeld: ${syzygyLinkedCount}` : `Linked: ${syzygyLinkedCount}`})
                      </span>
                    )}
                  </div>
                  <button
                    disabled={engines.length === 0 || (syzygyStatus.rtbwCount === 0 && syzygyStatus.rtbzCount === 0)}
                    onClick={() => {
                      const count = onLinkSyzygyPath(syzygyStatus.targetDir);
                      setSyzygyLinkedCount(count);
                    }}
                    className="rounded border border-[#C99A5B]/60 bg-[#2A231B] px-3 py-1 text-[11px] font-semibold text-sh-accent-text hover:bg-[#352C22] disabled:opacity-40"
                  >
                    {isNl ? 'Koppel aan alle ondersteunde engines' : 'Link to all supported engines'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col gap-2.5 rounded-lg border border-sh-border-subtle bg-sh-surface p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <label
                        htmlFor="hub-engine-style-select"
                        className="text-[11px] font-medium text-sh-muted"
                      >
                        {isNl ? 'Type:' : 'Style:'}
                      </label>
                      <select
                        id="hub-engine-style-select"
                        data-testid="hub-engine-style-select"
                        value={engineStyleFilter}
                        onChange={(e) =>
                          setEngineStyleFilter(e.target.value as HubEngineStyleFilter)
                        }
                        className="rounded border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-xs text-sh-primary outline-none focus:border-sh-accent"
                      >
                        <option value="all">{isNl ? 'Alle stijlen' : 'All styles'}</option>
                        <option value="nnue">NNUE</option>
                        <option value="gpu-neural">
                          {isNl ? 'GPU / Neuraal' : 'GPU / Neural'}
                        </option>
                        <option value="classical">
                          {isNl ? 'Klassiek' : 'Classical'}
                        </option>
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <label
                        htmlFor="hub-engine-cpu-select"
                        className="text-[11px] font-medium text-sh-muted"
                      >
                        CPU:
                      </label>
                      <select
                        id="hub-engine-cpu-select"
                        data-testid="hub-engine-cpu-select"
                        value={engineCpuFilter}
                        onChange={(e) =>
                          setEngineCpuFilter(e.target.value as HubEngineCpuFilter)
                        }
                        className="rounded border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-xs text-sh-primary outline-none focus:border-sh-accent"
                      >
                        <option value="all">{isNl ? "Alle CPU's" : 'All CPUs'}</option>
                        <option value="avx2">AVX2</option>
                        <option value="x86-64">x86-64</option>
                        <option value="gpu">GPU</option>
                      </select>
                    </div>
                  </div>
                  <span className="text-[11px] text-sh-muted">
                    {filteredEngines.length} {isNl ? 'engines' : 'engines'}
                  </span>
                </div>

                <form
                  data-testid="hub-custom-engine-form"
                  onSubmit={(e) => void handleCustomEngineSubmit(e)}
                  className="flex flex-wrap items-center gap-2 border-t border-sh-border-subtle pt-2.5"
                >
                  <input
                    type="text"
                    value={customEngineRepo}
                    onChange={(e) => setCustomEngineRepo(e.target.value)}
                    aria-label={isNl ? 'GitHub repository (owner/repo)' : 'GitHub repository (owner/repo)'}
                    placeholder={
                      isNl
                        ? 'GitHub repo (bijv. official-stockfish/Stockfish)'
                        : 'GitHub repo (e.g. official-stockfish/Stockfish)'
                    }
                    className="min-w-[220px] flex-1 rounded border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-xs text-sh-primary placeholder-[#736D65] outline-none focus:border-sh-accent"
                  />
                  <input
                    type="text"
                    value={customEngineKeyword}
                    onChange={(e) => setCustomEngineKeyword(e.target.value)}
                    aria-label={isNl ? 'Asset trefwoord (optioneel)' : 'Asset keyword (optional)'}
                    placeholder={
                      isNl ? 'Asset trefwoord (bijv. avx2)' : 'Asset keyword (e.g. avx2)'
                    }
                    className="w-44 rounded border border-sh-border-subtle bg-sh-app px-2.5 py-1 text-xs text-sh-primary placeholder-[#736D65] outline-none focus:border-sh-accent"
                  />
                  <button
                    type="submit"
                    disabled={Boolean(busyId) || !customEngineRepo.trim()}
                    className="rounded border border-sh-border-strong bg-[#24211D] px-3 py-1 text-xs font-medium text-sh-primary hover:border-sh-accent disabled:opacity-40"
                  >
                    {isNl ? 'Installeer Repo' : 'Install Repo'}
                  </button>
                </form>
              </div>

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
                    className="flex items-center justify-between gap-4 rounded-lg border border-sh-border-subtle bg-sh-surface p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-sh-primary">{eng.name}</span>
                        <span className="rounded bg-[#26231F] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]">
                          github.com/{eng.repo}
                        </span>
                        {eng.style && (
                          <span className="rounded border border-sh-border-strong bg-sh-elevated px-1.5 py-0.5 text-[10px] text-sh-accent-text">
                            {eng.style === 'gpu-neural'
                              ? isNl
                                ? 'GPU / Neuraal'
                                : 'GPU / Neural'
                              : eng.style === 'classical'
                                ? isNl
                                  ? 'Klassiek'
                                  : 'Classical'
                                : 'NNUE'}
                          </span>
                        )}
                        {eng.cpuHint && (
                          <span className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sh-text-secondary)]">
                            {eng.cpuHint}
                          </span>
                        )}
                        {status.versionTag && (
                          <span className="rounded border border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_40%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_12%,transparent)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sh-accent-text)]">
                            {status.versionTag}
                          </span>
                        )}
                        {eng.requiresWeights && (
                          <span className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--sh-text-secondary)]">
                            {isNl ? 'Weights (.pb.gz) vereist' : 'Weights (.pb.gz) required'}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--sh-text-muted)]">{eng.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {inManifest && (
                        <button
                          disabled={Boolean(busyId)}
                          onClick={() => void handleRemoveItem(eng.id)}
                          title={isNl ? 'Verwijder download' : 'Remove download'}
                          className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] p-1.5 text-[var(--sh-text-muted)] hover:border-[var(--sh-status-danger-border)] hover:text-[var(--sh-status-danger)] disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        disabled={Boolean(busyId)}
                        onClick={() => void handleDownloadEngine(eng)}
                        className={`flex shrink-0 items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition ${
                          alreadyInstalled
                            ? 'border border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_40%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_12%,transparent)] text-[var(--shamata-accent,#C99A5B)]'
                            : 'border border-[#8A6D46]/60 bg-[#C99A5B]/18 font-semibold text-[var(--sh-text-primary)] hover:border-[#8A6D46] hover:bg-[#C99A5B]/28'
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
                <div className="rounded-lg border border-sh-border-subtle bg-sh-surface p-6 text-center text-xs text-sh-muted">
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
