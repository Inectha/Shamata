import {
  AlertTriangle,
  Award,
  BookOpen,
  Bot,
  Check,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Filter,
  FolderOpen,
  Gauge,
  KeyRound,
  Loader2,
  MessageSquare,
  Microscope,
  Pause,
  Play,
  Power,
  Radio,
  RefreshCw,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Square,
  Swords,
  Terminal,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { computeEngineAutotune, fetchHardwareProfile } from '../core/engineAutotune';
import { t } from '../core/i18n';
import {
  ENGLISH_DEFAULT_GOODBYE_CHAT,
  ENGLISH_DEFAULT_GREETING_CHAT,
  exportLichessBotConfigJson,
  getLichessBotPresetPatch,
  parseImportedLichessBotConfigJson,
} from '../core/lichessBotConfig';
import type {
  EngineConfig,
  LanguageId,
  LichessBotConfig,
  LichessBotPresetId,
  LichessBotSnapshot,
  LichessCompletedGameRecord,
  LichessLiveGameState,
  LichessSpeedId,
} from '../types/chess';

export type LichessBotSectionId = 'cockpit' | 'account' | 'settings' | 'logs' | 'all';

interface LichessBotPanelProps {
  lang: LanguageId;
  section?: LichessBotSectionId;
  snapshot: LichessBotSnapshot;
  engines: EngineConfig[];
  hasOpeningBooks: boolean;
  selectedLiveGameId: string | null;
  onSelectLiveGame: (game: LichessLiveGameState) => void;
  onOpenCompletedInAnalysis: (game: LichessCompletedGameRecord) => void;
  onExportCompletedPgn: (game: LichessCompletedGameRecord) => void;
  onSaveToken: (token: string) => Promise<{ ok: boolean; error?: string }>;
  onClearToken: () => Promise<void>;
  onRefreshAccount: () => Promise<void>;
  onUpgradeAccount: () => Promise<{ ok: boolean; error?: string }>;
  onUpdateConfig: (patch: Partial<LichessBotConfig>) => Promise<void>;
  onConnect: () => Promise<{ ok: boolean; error?: string }>;
  onDisconnect: () => Promise<void>;
  onTogglePauseChallenges: (paused: boolean) => Promise<void>;
  onRespondChallenge: (challengeId: string, accept: boolean) => Promise<void>;
  onCreateChallenge: (payload: {
    username: string;
    rated: boolean;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<{ ok: boolean; error?: string }>;
  onChallengeAi: (payload: {
    level: number;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<{ ok: boolean; error?: string }>;
  onAbortOrResignGame: (gameId: string) => Promise<void>;
  onSendGameChat: (gameId: string, text: string) => Promise<void>;
  onClearLogs: () => Promise<void>;
}

function formatBotClockMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const SPEED_LABELS: Array<{ id: LichessSpeedId; label: string }> = [
  { id: 'ultraBullet', label: 'UltraBullet' },
  { id: 'bullet', label: 'Bullet' },
  { id: 'blitz', label: 'Blitz' },
  { id: 'rapid', label: 'Rapid' },
  { id: 'classical', label: 'Classical' },
  { id: 'correspondence', label: 'Corresp.' },
];

export const LichessBotPanel: React.FC<LichessBotPanelProps> = ({
  lang,
  section = 'all',
  snapshot,
  engines,
  hasOpeningBooks,
  selectedLiveGameId,
  onSelectLiveGame,
  onOpenCompletedInAnalysis,
  onExportCompletedPgn,
  onSaveToken,
  onClearToken,
  onRefreshAccount,
  onUpgradeAccount,
  onUpdateConfig,
  onConnect,
  onDisconnect,
  onTogglePauseChallenges,
  onRespondChallenge,
  onCreateChallenge,
  onChallengeAi,
  onAbortOrResignGame,
  onSendGameChat,
  onClearLogs,
}) => {
  const isNl = lang === 'nl';
  const [activeTab, setActiveTab] = useState<'cockpit' | 'account' | 'settings' | 'logs'>(
    section === 'all' ? 'cockpit' : section
  );
  const effectiveTab = section === 'all' ? activeTab : section;

  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [localBanner, setLocalBanner] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  // 2-step irreversible BOT upgrade confirmation
  const [upgradeStep, setUpgradeStep] = useState<0 | 1 | 2>(0);

  // Outgoing challenge / Test vs AI form
  const [challengeTarget, setChallengeTarget] = useState('');
  const [challengeRated, setChallengeRated] = useState(false);
  const [challengeClock, setChallengeClock] = useState('180+2');
  const [challengeColor, setChallengeColor] = useState<'random' | 'white' | 'black'>('random');
  const [aiLevel, setAiLevel] = useState(4);

  // Live chat input
  const [chatDraft, setChatDraft] = useState('');

  // Log category filter
  const [logFilter, setLogFilter] = useState<'all' | 'game' | 'challenge' | 'auth' | 'error'>(
    'all'
  );

  // Settings sub-accordion / section tab
  const [settingsGroup, setSettingsGroup] = useState<
    'account' | 'engine' | 'filters' | 'behavior'
  >('engine');
  const [whitelistText, setWhitelistText] = useState(
    Array.isArray(snapshot.config.whitelist) ? snapshot.config.whitelist.join(', ') : ''
  );
  const [blacklistText, setBlacklistText] = useState(
    Array.isArray(snapshot.config.blacklist) ? snapshot.config.blacklist.join(', ') : ''
  );
  const [syzygyDraft, setSyzygyDraft] = useState(snapshot.config.syzygyPath || '');
  const configFileInputRef = useRef<HTMLInputElement>(null);

  const cfg = snapshot.config;
  useEffect(() => {
    setSyzygyDraft(cfg.syzygyPath || '');
  }, [cfg.syzygyPath]);
  const isOnline =
    snapshot.connectionStatus === 'online' ||
    snapshot.connectionStatus === 'connecting' ||
    snapshot.connectionStatus === 'reconnecting';

  const filteredLogs = useMemo(() => {
    const list = [...snapshot.logs].reverse();
    if (logFilter === 'all') return list;
    if (logFilter === 'error') {
      return list.filter((l) => l.level === 'error' || l.level === 'warn');
    }
    return list.filter((l) => l.category === logFilter);
  }, [logFilter, snapshot.logs]);

  const parseClockPair = (val: string): { limit: number; inc: number } => {
    const [l, i] = val.split('+').map((n) => Number(n));
    return {
      limit: Number.isFinite(l) ? l : 180,
      inc: Number.isFinite(i) ? i : 2,
    };
  };

  const handleSaveTokenClick = async () => {
    if (!tokenInput.trim()) return;
    setBusyAction('token');
    setLocalBanner(null);
    const res = await onSaveToken(tokenInput.trim());
    setBusyAction(null);
    if (res.ok) {
      setTokenInput('');
      setLocalBanner({
        kind: 'ok',
        text: isNl
          ? 'API-token versleuteld opgeslagen en account geverifieerd!'
          : 'API token encrypted & account verified!',
      });
    } else {
      setLocalBanner({
        kind: 'err',
        text: res.error || (isNl ? 'Opslaan mislukt.' : 'Failed to save token.'),
      });
    }
  };

  const handleConnectToggle = async () => {
    setBusyAction('connect');
    setLocalBanner(null);
    if (isOnline) {
      await onDisconnect();
    } else {
      const res = await onConnect();
      if (!res.ok && res.error) {
        setLocalBanner({ kind: 'err', text: res.error });
      }
    }
    setBusyAction(null);
  };

  const handleAutoTuneBot = async () => {
    setBusyAction('autotune');
    setLocalBanner(null);
    try {
      const hw = await fetchHardwareProfile();
      const chosen =
        engines.find((e) => e.id === cfg.engineId) ??
        engines.find((e) => e.path === cfg.enginePath) ??
        engines[0];
      const tuned = computeEngineAutotune({
        hardware: hw,
        engineName: chosen?.name ?? cfg.engineName,
        enginePath: chosen?.path ?? cfg.enginePath,
        mode: 'lichess_bot',
        concurrentSlots: cfg.maxConcurrentGames,
      });
      await onUpdateConfig({
        threads: tuned.threads,
        hashMb: tuned.hashMb,
        moveOverheadMs: tuned.moveOverheadMs,
      });
      setLocalBanner({
        kind: 'ok',
        text: isNl ? tuned.explanationNl : tuned.explanationEn,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePresetApply = async (presetId: LichessBotPresetId) => {
    const patch = getLichessBotPresetPatch(presetId);
    await onUpdateConfig(patch);
    setLocalBanner({
      kind: 'ok',
      text: isNl ? `Preset '${presetId}' toegepast.` : `Applied '${presetId}' preset.`,
    });
  };

  const handleExportConfigJson = () => {
    const json = exportLichessBotConfigJson(cfg);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shamata-lichess-bot-config.json';
    a.click();
    URL.revokeObjectURL(url);
    setLocalBanner({
      kind: 'ok',
      text: t(lang, 'lichessConfigExported'),
    });
  };

  const handleImportConfigFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const imported = parseImportedLichessBotConfigJson(text);
      if (!imported) {
        setLocalBanner({
          kind: 'err',
          text: t(lang, 'lichessConfigImportError'),
        });
        return;
      }
      const {
        engineId: _omitEngineId,
        enginePath: _omitEnginePath,
        engineName: _omitEngineName,
        syzygyPath: _omitSyzygyPath,
        bookPath: _omitBookPath,
        ...portablePatch
      } = imported;
      await onUpdateConfig(portablePatch);
      const nextWhitelist = Array.isArray(portablePatch.whitelist)
        ? portablePatch.whitelist
        : Array.isArray(cfg.whitelist)
          ? cfg.whitelist
          : [];
      const nextBlacklist = Array.isArray(portablePatch.blacklist)
        ? portablePatch.blacklist
        : Array.isArray(cfg.blacklist)
          ? cfg.blacklist
          : [];
      setWhitelistText(nextWhitelist.join(', '));
      setBlacklistText(nextBlacklist.join(', '));
      setLocalBanner({
        kind: 'ok',
        text: t(lang, 'lichessConfigImported'),
      });
    };
    reader.readAsText(file);
  };

  const statusBadge = (() => {
    switch (snapshot.connectionStatus) {
      case 'online':
        return {
          label: snapshot.pauseNewChallenges
            ? isNl
              ? 'ONLINE (UITDAGINGEN GEPAUZEERD)'
              : 'ONLINE (CHALLENGES PAUSED)'
            : 'ONLINE · LIVE STREAM',
          cls: snapshot.pauseNewChallenges
            ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
            : 'border-[var(--sh-accent-text)]/55 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]',
        };
      case 'connecting':
      case 'reconnecting':
        return {
          label:
            snapshot.connectionStatus === 'connecting'
              ? isNl
                ? 'VERBINDEN...'
                : 'CONNECTING...'
              : isNl
                ? 'HERVERBINDEN...'
                : 'RECONNECTING...',
          cls: 'border-[#8A6A3E] bg-[var(--sh-bg-elevated)] text-sh-accent-text',
        };
      case 'error':
        return {
          label: isNl ? 'FOUT' : 'ERROR',
          cls: 'border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] text-[var(--sh-status-danger)]',
        };
      default:
        return {
          label: 'OFFLINE',
          cls: 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-muted)]',
        };
    }
  })();

  const selectedLiveGame =
    snapshot.activeGames.find((g) => g.gameId === selectedLiveGameId) ??
    snapshot.activeGames[0] ??
    null;

  return (
    <div className="flex h-full w-full flex-col bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)]">
      {/* Persistent Top Connection & Control Bar */}
      <div className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-sh-accent-text" />
            <span className="text-xs font-bold text-[var(--sh-text-primary)]">Lichess Bot Studio</span>
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${statusBadge.cls}`}
            >
              {snapshot.connectionStatus === 'online' && (
                <Radio className="h-2.5 w-2.5 animate-pulse" />
              )}
              <span>{statusBadge.label}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {isOnline && (
              <button
                onClick={() => void onTogglePauseChallenges(!snapshot.pauseNewChallenges)}
                title={
                  isNl
                    ? 'Pauzeer nieuwe uitdagingen (lopende partijen spelen door)'
                    : 'Pause new challenges (finish active games)'
                }
                className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition ${
                  snapshot.pauseNewChallenges
                    ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                    : 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)] hover:border-sh-accent'
                }`}
              >
                <Pause className="h-3 w-3" />
                <span>
                  {snapshot.pauseNewChallenges
                    ? isNl
                      ? 'Hervat'
                      : 'Resume'
                    : isNl
                      ? 'Pauzeer'
                      : 'Pause'}
                </span>
              </button>
            )}

            <button
              onClick={() => void handleConnectToggle()}
              disabled={busyAction === 'connect'}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition ${
                isOnline
                  ? 'border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] hover:border-[var(--sh-status-danger-border)] hover:text-[var(--sh-status-danger)]'
                  : 'bg-[#C99A5B] text-[#161514] hover:bg-[#D8AA6B]'
              }`}
            >
              {busyAction === 'connect' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Power className="h-3 w-3" />
              )}
              <span>
                {isOnline
                  ? isNl
                    ? 'Noodstop / Offline'
                    : 'Stop / Go Offline'
                  : isNl
                    ? 'Zet Bot Online'
                    : 'Go Online'}
              </span>
            </button>
          </div>
        </div>

        {/* Sub-navigation when rendered in unified mode */}
        {section === 'all' && (
          <div className="mt-1.5 grid grid-cols-4 gap-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-0.5 text-[10.5px]">
            {(
              [
                { id: 'cockpit' as const, label: 'Cockpit' },
                { id: 'account' as const, label: isNl ? 'Account' : 'Account' },
                { id: 'settings' as const, label: isNl ? 'Instellingen' : 'Settings' },
                { id: 'logs' as const, label: `Log (${snapshot.logs.length})` },
              ] as const
            ).map((tb) => (
              <button
                key={tb.id}
                onClick={() => setActiveTab(tb.id)}
                className={`rounded py-1 font-medium transition ${
                  effectiveTab === tb.id
                    ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] ring-1 ring-[#C99A5B]'
                    : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Scrollable Section Body */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5 text-xs">
        {(snapshot.lastError || localBanner) && (
          <div
            data-testid="lichess-bot-banner"
            className={`flex items-start justify-between gap-2 rounded-[2px] border px-3 py-2 text-[11px] ${
              localBanner?.kind === 'ok' && !snapshot.lastError
                ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                : 'border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] text-[var(--sh-status-danger)]'
            }`}
          >
            <span>{snapshot.lastError || localBanner?.text}</span>
            {localBanner && (
              <button
                onClick={() => setLocalBanner(null)}
                className="shrink-0 text-[var(--sh-text-secondary)] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* ==================== 1. COCKPIT VIEW ==================== */}
        {effectiveTab === 'cockpit' && (
          <div className="space-y-2">
            {/* Quick Token Setup Prompt if no token saved yet */}
            {!snapshot.hasSavedToken && (
              <div className="space-y-1.5 rounded-lg border border-[#8A6A3E] bg-[var(--sh-bg-surface)] p-2">
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-sh-accent-text">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>
                    {isNl
                      ? 'Stap 1: Koppel je Lichess BOT API-token'
                      : 'Step 1: Connect your Lichess BOT API Token'}
                  </span>
                </div>
                <p className="text-[10.5px] leading-snug text-[var(--sh-text-secondary)]">
                  {isNl
                    ? 'Maak op lichess.org/account/oauth/token een token aan ("bot:play", "challenge:write"). Lokaal versleuteld via safeStorage.'
                    : 'Create a token at lichess.org/account/oauth/token ("bot:play", "challenge:write"). Encrypted locally via safeStorage.'}
                </p>
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showToken ? 'text' : 'password'}
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="Paste your token (starts with lip_)"
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 pr-8 font-mono text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((v) => !v)}
                      className="absolute top-1.5 right-2 text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]"
                    >
                      {showToken ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    onClick={() => void handleSaveTokenClick()}
                    disabled={!tokenInput.trim() || busyAction === 'token'}
                    className="rounded bg-[#C99A5B] px-3 py-1.5 text-xs font-semibold text-[#161514] transition hover:bg-[#D8AA6B] disabled:opacity-40"
                  >
                    {isNl ? 'Verifieer & Bewaar' : 'Verify & Save'}
                  </button>
                </div>
              </div>
            )}

            {/* Account Summary Banner */}
            {snapshot.account && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {snapshot.account.isBotAccount ? (
                      <span className="rounded border border-[var(--sh-accent-text)]/55 bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--sh-accent-text)]">
                        BOT
                      </span>
                    ) : (
                      <span className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--sh-text-secondary)]">
                        HUMAN
                      </span>
                    )}
                    <span className="truncate text-xs font-bold text-[var(--sh-text-primary)]">
                      @{snapshot.account.username}
                    </span>
                    <span className="text-[10.5px] text-[var(--sh-text-muted)]">
                      · {cfg.engineName}
                      {cfg.eloLimit ? ` (${cfg.eloLimit} Elo)` : ''}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--sh-text-muted)]">
                    Bullet {snapshot.account.perfs.bullet?.rating ?? '—'} · Blitz{' '}
                    {snapshot.account.perfs.blitz?.rating ?? '—'} · Rapid{' '}
                    {snapshot.account.perfs.rapid?.rating ?? '—'}
                  </div>
                </div>
                <button
                  onClick={() => void onRefreshAccount()}
                  className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] p-1.5 text-[var(--sh-text-secondary)] transition hover:border-sh-accent"
                  title={isNl ? 'Ververs account & ratings' : 'Refresh account & ratings'}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Inline Bot Engine Selector — always visible right in the Cockpit */}
            <div className="rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-2">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--sh-text-primary)]">
                  <Cpu className="h-3.5 w-3.5 text-sh-accent-text" />
                  <span>
                    {isNl
                      ? 'Jouw Bot-Engine (speelt online)'
                      : 'Your Bot Engine (plays online)'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-[var(--sh-text-muted)]">
                    {cfg.threads}T · {cfg.hashMb}MB · +{cfg.moveOverheadMs}ms
                  </span>
                  <button
                    type="button"
                    disabled={busyAction === 'autotune' || engines.length === 0}
                    onClick={() => void handleAutoTuneBot()}
                    title={
                      isNl
                        ? 'Stem Threads, Hash & Move Overhead automatisch af op jouw CPU en RAM'
                        : 'Automatically tune Threads, Hash & Move Overhead for your CPU and RAM'
                    }
                    className="flex items-center gap-1 rounded border border-[#8A6A3E] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10px] font-semibold text-sh-accent-text transition hover:border-sh-accent disabled:opacity-40"
                  >
                    {busyAction === 'autotune' ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Gauge className="h-3 w-3" />
                    )}
                    <span>Auto-Tune</span>
                  </button>
                </div>
              </div>
              {engines.length === 0 ? (
                      <div className="rounded border border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] px-2.5 py-1.5 text-[11px] text-[var(--sh-status-danger)]">
                  {isNl
                    ? 'Geen lokale UCI-engine gevonden. Voeg eerst een engine toe via Analyse → Manage UCI Engines.'
                    : 'No local UCI engine found. Add an engine via Analysis → Manage UCI Engines first.'}
                </div>
              ) : (
                <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-1.5">
                  <select
                    aria-label={isNl ? 'Bot-Engine kiezen' : 'Select Bot Engine'}
                    value={
                      engines.find((e) => e.id === cfg.engineId)?.id ??
                      engines.find((e) => e.path === cfg.enginePath)?.id ??
                      engines[0]?.id ??
                      ''
                    }
                    onChange={(e) => {
                      const chosen = engines.find((x) => x.id === e.target.value);
                      if (chosen) {
                        void onUpdateConfig({
                          engineId: chosen.id,
                          engineName: chosen.name,
                          enginePath: chosen.path,
                          syzygyPath: cfg.syzygyPath?.trim()
                            ? cfg.syzygyPath
                            : (chosen.syzygyPath || ''),
                        });
                      }
                    }}
                    className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11.5px] font-medium text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                  >
                    {engines.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={isNl ? 'Bot Elo-limiet' : 'Bot Elo limit'}
                    value={cfg.eloLimit === null ? 'full' : String(cfg.eloLimit)}
                    onChange={(e) =>
                      void onUpdateConfig({
                        eloLimit: e.target.value === 'full' ? null : Number(e.target.value),
                      })
                    }
                    className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] focus:border-sh-accent focus:outline-none"
                  >
                    <option value="full">{isNl ? 'Volle sterkte' : 'Full strength'}</option>
                    {[1400, 1600, 1800, 2000, 2200, 2400, 2600].map((el) => (
                      <option key={el} value={el}>
                        {el} Elo
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Quick Auto-Accept & Auto-Match Toggles right in Cockpit */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sh-border-subtle)] pt-2 text-[10.5px]">
                <label className="flex cursor-pointer items-center gap-1.5 text-[var(--sh-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={cfg.autoAcceptChallenges}
                    onChange={(e) =>
                      void onUpdateConfig({ autoAcceptChallenges: e.target.checked })
                    }
                    className="accent-[#C99A5B]"
                  />
                  <span>{isNl ? 'Auto-Accepteer' : 'Auto-Accept'}</span>
                </label>

                <label className="flex cursor-pointer items-center gap-1.5 text-[var(--sh-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={Boolean(cfg.autoMatchEnabled)}
                    onChange={(e) =>
                      void onUpdateConfig({ autoMatchEnabled: e.target.checked })
                    }
                    className="accent-[#C99A5B]"
                  />
                  <span>
                    {isNl ? 'Auto-Match (Bots)' : 'Auto-Match (Bots)'}
                    {cfg.autoMatchEnabled
                      ? ` · ${cfg.autoMatchClock || '180+2'}`
                      : ''}
                  </span>
                </label>

                <span className="text-[10px] text-[var(--sh-text-muted)]">
                  {isNl ? 'Meer: tab "Bot Settings"' : 'All: "Bot Settings" tab'}
                </span>
              </div>
            </div>

            {/* Live Active Bot Games Strip */}
            <div className="rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)]">
              <div className="flex items-center justify-between border-b border-[var(--sh-border-subtle)] px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-[var(--sh-text-primary)]">
                  {isNl ? 'Actieve Live Partijen' : 'Active Live Bot Games'} (
                  {snapshot.activeGames.length}/{cfg.maxConcurrentGames})
                </span>
                {selectedLiveGame && (
                  <span className="font-mono text-[10px] text-sh-accent-text">
                    #{selectedLiveGame.gameId}
                  </span>
                )}
              </div>

              {snapshot.activeGames.length === 0 ? (
                <div className="px-2.5 py-3 text-center text-[11px] text-[var(--sh-text-muted)]">
                  {isOnline
                    ? isNl
                      ? 'Bot luistert naar uitdagingen op Lichess. Start hieronder eventueel een testpartij!'
                      : 'Bot is listening for Lichess challenges. You can also launch a test game below!'
                    : isNl
                      ? 'Zet de bot online om uitdagingen te ontvangen of uit te sturen.'
                      : 'Put the bot online to receive or send challenges.'}
                </div>
              ) : (
                <div className="divide-y divide-[var(--sh-border-subtle)]">
                  {snapshot.activeGames.map((g) => {
                    const isSelected = selectedLiveGame?.gameId === g.gameId;
                    return (
                      <div
                        key={g.gameId}
                        onClick={() => onSelectLiveGame(g)}
                        className={`cursor-pointer p-2.5 transition ${
                          isSelected ? 'bg-[var(--sh-bg-elevated)]' : 'hover:bg-[var(--sh-bg-elevated)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="text-xs">
                              {g.botColor === 'w' ? '⬜' : '⬛'}
                            </span>
                            <span className="truncate font-semibold text-[var(--sh-text-primary)]">
                              vs {g.opponentTitle ? `${g.opponentTitle} ` : ''}@{g.opponentName}
                            </span>
                            {g.opponentRating && (
                              <span className="font-mono text-[10.5px] text-[var(--sh-text-muted)]">
                                ({g.opponentRating})
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 font-mono text-[10.5px] text-sh-accent-text">
                              ⬜ {formatBotClockMs(g.wtimeMs)} · ⬛ {formatBotClockMs(g.btimeMs)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onAbortOrResignGame(g.gameId);
                              }}
                              title={
                                g.uciMoves.length < 2
                                  ? isNl
                                    ? 'Partij afbreken (Abort)'
                                    : 'Abort game'
                                  : isNl
                                    ? 'Opgeven (Resign)'
                                    : 'Resign game'
                              }
                              className="rounded border border-[#63322E] bg-[#2D1A18] px-1.5 py-0.5 text-[10px] text-[#F2A49E] hover:bg-[#3D2220]"
                            >
                              {g.uciMoves.length < 2 ? 'Abort' : isNl ? 'Geef op' : 'Resign'}
                            </button>
                          </div>
                        </div>

                        <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[var(--sh-text-muted)]">
                          <span>
                            {g.engineThinking
                              ? isNl
                                ? 'Engine rekent...'
                                : 'Engine thinking...'
                              : g.bookMoveUsed
                                ? isNl
                                  ? 'Polyglot Boek'
                                  : 'Polyglot Book'
                                : `D${g.lastDepth} · ${
                                    g.lastNps > 0
                                      ? `${Math.round(g.lastNps / 1000)} kN/s`
                                      : isNl
                                        ? 'wacht'
                                        : 'waiting'
                                  }`}
                          </span>
                          <span>
                            {g.lastEvalWhiteCp !== null
                              ? `Eval ${(g.lastEvalWhiteCp / 100).toFixed(2)}`
                              : ''}
                            {g.lastMoveSan ? ` · ${g.lastMoveSan}` : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Live In-Game Chat Box for Selected Active Game */}
              {selectedLiveGame && (
                <div className="border-t border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-[var(--sh-text-muted)]">
                    <span className="flex items-center gap-1">
                      <MessageSquare className="h-3 w-3 text-sh-accent-text" />
                      <span>{isNl ? 'Live Partij-Chat' : 'Live Game Chat'}</span>
                    </span>
                    <span className="font-mono">{selectedLiveGame.chatMessages.length}</span>
                  </div>
                  {selectedLiveGame.chatMessages.length > 0 && (
                    <div className="mb-1.5 max-h-28 space-y-0.5 overflow-y-auto text-[10.5px]">
                      {selectedLiveGame.chatMessages.slice(-15).map((m, idx) => (
                        <div key={idx} className="truncate text-[var(--sh-text-secondary)]">
                          <strong className="text-sh-accent-text">{m.sender}:</strong> {m.text}
                        </div>
                      ))}
                    </div>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!chatDraft.trim()) return;
                      void onSendGameChat(selectedLiveGame.gameId, chatDraft.trim());
                      setChatDraft('');
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      placeholder={
                        isNl ? 'Stuur Lichess partij-chat...' : 'Send Lichess game chat...'
                      }
                      className="flex-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[11px] text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-sh-accent-text hover:border-sh-accent"
                    >
                      <Send className="h-3 w-3" />
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Incoming Challenges Queue (when manual review or outgoing pending) */}
            {snapshot.pendingChallenges.length > 0 && (
              <div className="rounded-lg border border-[#8A6A3E] bg-[var(--sh-bg-surface)]">
                <div className="border-b border-[var(--sh-border-subtle)] px-3 py-1.5 text-[11px] font-semibold text-sh-accent-text">
                  {isNl ? 'Uitdagingen-Wachtrij' : 'Challenges Queue'} (
                  {snapshot.pendingChallenges.length})
                </div>
                <div className="divide-y divide-[var(--sh-border-subtle)]">
                  {snapshot.pendingChallenges.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--sh-text-primary)]">
                          {ch.direction === 'out' ? '→ ' : '← '}@{ch.challengerName}{' '}
                          {ch.challengerRating ? `(${ch.challengerRating})` : ''}
                        </div>
                        <div className="text-[10px] text-[var(--sh-text-muted)]">
                          {ch.speed} · {ch.rated ? 'Rated' : 'Casual'} · {ch.variantKey}
                          {ch.filterVerdict ? ` · ${ch.filterVerdict.explanation}` : ''}
                        </div>
                      </div>
                      {ch.direction === 'in' && (
                        <div className="flex shrink-0 gap-1">
                          <button
                            onClick={() => void onRespondChallenge(ch.id, true)}
                            className="rounded bg-[#285936] px-2 py-1 text-[10.5px] font-semibold text-[#B8F2C6] hover:bg-[#336F44]"
                          >
                            {isNl ? 'Accepteer' : 'Accept'}
                          </button>
                          <button
                            onClick={() => void onRespondChallenge(ch.id, false)}
                            className="rounded border border-[#63322E] bg-[#2D1A18] px-2 py-1 text-[10.5px] text-[#F2A49E]"
                          >
                            {isNl ? 'Weiger' : 'Decline'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Outgoing Challenge & Test Game vs Lichess AI */}
            <div className="space-y-1.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--sh-text-primary)]">
                <Swords className="h-3.5 w-3.5 text-sh-accent-text" />
                <span>
                  {isNl
                    ? 'Speler / Bot Uitdagen of Testpartij Starten'
                    : 'Challenge Player / Bot or Start AI Test Game'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={challengeClock}
                  onChange={(e) => setChallengeClock(e.target.value)}
                  className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px] text-[var(--sh-text-primary)]"
                >
                  <option value="60+0">1 + 0 Bullet</option>
                  <option value="60+1">1 + 1 Bullet</option>
                  <option value="180+0">3 + 0 Blitz</option>
                  <option value="180+2">3 + 2 Blitz</option>
                  <option value="300+3">5 + 3 Blitz</option>
                  <option value="600+5">10 + 5 Rapid</option>
                </select>
                <select
                  value={challengeColor}
                  onChange={(e) =>
                    setChallengeColor(e.target.value as 'random' | 'white' | 'black')
                  }
                  className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px] text-[var(--sh-text-primary)]"
                >
                  <option value="random">{isNl ? 'Willekeurig' : 'Random color'}</option>
                  <option value="white">{isNl ? 'Wit' : 'White'}</option>
                  <option value="black">{isNl ? 'Zwart' : 'Black'}</option>
                </select>
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={challengeRated}
                    onChange={(e) => setChallengeRated(e.target.checked)}
                    className="accent-[#C99A5B]"
                  />
                  <span>Rated</span>
                </label>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={challengeTarget}
                  onChange={(e) => setChallengeTarget(e.target.value)}
                  placeholder={isNl ? 'Lichess gebruikersnaam...' : 'Lichess username...'}
                  className="flex-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2.5 py-1 text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                />
                <button
                  disabled={!snapshot.hasSavedToken || !challengeTarget.trim()}
                  onClick={async () => {
                    const { limit, inc } = parseClockPair(challengeClock);
                    const res = await onCreateChallenge({
                      username: challengeTarget.trim(),
                      rated: challengeRated,
                      clockLimitSec: limit,
                      clockIncrementSec: inc,
                      color: challengeColor,
                    });
                    if (res.ok) {
                      setChallengeTarget('');
                      setLocalBanner({
                        kind: 'ok',
                        text: isNl ? 'Uitdaging verstuurd!' : 'Challenge sent!',
                      });
                    } else if (res.error) {
                      setLocalBanner({ kind: 'err', text: res.error });
                    }
                  }}
                  className="rounded border border-[#8A6A3E] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-sh-accent-text transition hover:border-sh-accent disabled:opacity-40"
                >
                  {isNl ? 'Daag uit' : 'Challenge'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--sh-border-subtle)] pt-2">
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--sh-text-secondary)]">
                  <span>{isNl ? 'Tegenstander AI:' : 'Opponent AI:'}</span>
                  <select
                    value={aiLevel}
                    onChange={(e) => setAiLevel(Number(e.target.value))}
                    className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--sh-text-primary)]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => (
                      <option key={lvl} value={lvl}>
                        Stockfish Lv.{lvl}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  disabled={!snapshot.hasSavedToken}
                  onClick={async () => {
                    const { limit, inc } = parseClockPair(challengeClock);
                    const res = await onChallengeAi({
                      level: aiLevel,
                      clockLimitSec: limit,
                      clockIncrementSec: inc,
                      color: challengeColor,
                    });
                    if (!res.ok && res.error) {
                      setLocalBanner({ kind: 'err', text: res.error });
                    }
                  }}
                  className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--sh-text-primary)] transition hover:border-sh-accent disabled:opacity-40"
                >
                  <Play className="h-3 w-3 text-sh-accent-text" />
                  <span>{isNl ? 'Start AI-Testpartij' : 'Start AI Test Game'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 2. ACCOUNT & RATINGS VIEW ==================== */}
        {effectiveTab === 'account' && (
          <div className="space-y-2">
            {!snapshot.account ? (
              <div className="rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-4 text-center text-[var(--sh-text-muted)]">
                {isNl
                  ? 'Nog geen Lichess-account gekoppeld. Sla je API-token op onder Cockpit of Instellingen.'
                  : 'No Lichess account connected yet. Save your API token in Cockpit or Settings.'}
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-sh-accent-text" />
                      <span className="text-sm font-bold text-[var(--sh-text-primary)]">
                        {snapshot.account.title ? `${snapshot.account.title} ` : ''}@
                        {snapshot.account.username}
                      </span>
                    </div>
                    <button
                      onClick={() => void onRefreshAccount()}
                      className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)] hover:border-sh-accent"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>{isNl ? 'Ververs' : 'Refresh'}</span>
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--sh-text-muted)]">
                    <span>
                      {isNl ? 'Partijen' : 'Games'}:{' '}
                      <strong className="text-[var(--sh-text-primary)]">{snapshot.account.totalGames}</strong>
                    </span>
                    <span>
                      W/D/L:{' '}
                      <strong className="text-[var(--sh-accent-text)]">+{snapshot.account.wins}</strong> /{' '}
                      <strong className="text-[var(--sh-text-secondary)]">={snapshot.account.draws}</strong> /{' '}
                      <strong className="text-[var(--sh-text-muted)]">−{snapshot.account.losses}</strong>
                    </span>
                  </div>

                  {/* Per-Time-Control Rating Grid */}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {(
                      [
                        ['bullet', 'Bullet'],
                        ['blitz', 'Blitz'],
                        ['rapid', 'Rapid'],
                        ['classical', 'Classical'],
                        ['correspondence', 'Corresp.'],
                        ['ultraBullet', 'UltraBullet'],
                      ] as const
                    ).map(([key, label]) => {
                      const p = snapshot.account?.perfs[key];
                      return (
                        <div
                          key={key}
                          className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2"
                        >
                          <div className="text-[10px] text-[var(--sh-text-muted)]">{label}</div>
                          <div className="font-mono text-sm font-bold text-sh-accent-text">
                            {p ? p.rating : '—'}
                            {p?.prov ? '?' : ''}
                          </div>
                          <div className="text-[9.5px] text-[var(--sh-text-muted)]">
                            {p ? `${p.games} games` : '0 games'}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 2-Step Irreversible BOT Upgrade Guard */}
                  {!snapshot.account.isBotAccount && (
                    <div className="mt-3 space-y-2 rounded border border-[#8A6A3E] bg-[var(--sh-bg-elevated)] p-2.5">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sh-accent-text" />
                        <div className="text-[11px] text-[#EDE0CE]">
                          <strong>
                            {isNl
                              ? 'Dit account heeft nog geen BOT-status.'
                              : 'This account is not upgraded to BOT yet.'}
                          </strong>{' '}
                          {isNl
                            ? 'Alleen een ongebruikt Lichess-account (0 gespeelde partijen) kan naar BOT worden opgewaardeerd. Let op: dit is bij Lichess definitief en onomkeerbaar!'
                            : 'Only a fresh Lichess account (0 games played) can be upgraded to BOT. Warning: Lichess makes this permanent and irreversible!'}
                        </div>
                      </div>
                      {upgradeStep === 0 && (
                        <button
                          onClick={() => setUpgradeStep(1)}
                          className="rounded border border-[#8A6A3E] bg-[var(--sh-bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-sh-accent-text hover:border-sh-accent"
                        >
                          {isNl ? 'Upgrade Account naar BOT...' : 'Upgrade Account to BOT...'}
                        </button>
                      )}
                      {upgradeStep === 1 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[#F4B4AF]">
                            {isNl
                              ? 'Weet je zeker dat dit GEEN persoonlijk menselijk account is?'
                              : 'Are you sure this is NOT your personal human account?'}
                          </span>
                          <button
                            onClick={() => setUpgradeStep(2)}
                            className="rounded bg-[#8A5A28] px-2 py-0.5 text-[11px] font-semibold text-white"
                          >
                            {isNl ? 'Ja, ga verder' : 'Yes, continue'}
                          </button>
                          <button
                            onClick={() => setUpgradeStep(0)}
                            className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-0.5 text-[11px]"
                          >
                            {isNl ? 'Annuleer' : 'Cancel'}
                          </button>
                        </div>
                      )}
                      {upgradeStep === 2 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={async () => {
                              setUpgradeStep(0);
                              const res = await onUpgradeAccount();
                              setLocalBanner({
                                kind: res.ok ? 'ok' : 'err',
                                text: res.ok
                                  ? isNl
                                    ? 'Account succesvol omgezet naar BOT!'
                                    : 'Account upgraded to BOT!'
                                  : res.error || 'Upgrade failed',
                              });
                            }}
                            className="rounded bg-[#B84A43] px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            {isNl
                              ? 'DEFINITIEF OMZETTEN NAAR BOT (ONOMKEERBAAR)'
                              : 'PERMANENTLY UPGRADE TO BOT'}
                          </button>
                          <button
                            onClick={() => setUpgradeStep(0)}
                            className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px]"
                          >
                            {isNl ? 'Stop' : 'Abort'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Recent Bot Games Archive */}
            <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]">
              <div className="border-b border-[var(--sh-border-subtle)] px-3 py-2 text-[11px] font-semibold text-[var(--sh-text-primary)]">
                {isNl ? 'Recente Bot-Partijen' : 'Recent Bot Games'} ({snapshot.recentGames.length})
              </div>
              {snapshot.recentGames.length === 0 ? (
                <div className="px-3 py-5 text-center text-[11px] text-[var(--sh-text-muted)]">
                  {isNl
                    ? 'Voltooide Lichess Bot-partijen verschijnen automatisch hier met volledige PGN.'
                    : 'Completed Lichess Bot games appear here automatically with full PGN.'}
                </div>
              ) : (
                <div className="max-h-64 divide-y divide-[var(--sh-border-subtle)] overflow-y-auto">
                  {snapshot.recentGames.map((g) => (
                    <div
                      key={g.gameId}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-medium text-[var(--sh-text-primary)]">
                          {g.botColor === 'w' ? '⬜' : '⬛'} vs @{g.opponentName}{' '}
                          {g.opponentRating ? `(${g.opponentRating})` : ''}
                        </div>
                        <div className="text-[10px] text-[var(--sh-text-muted)]">
                          {g.speed} · {g.rated ? 'Rated' : 'Casual'} · {g.plies} plies · {g.status}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            g.botOutcome === 'win'
                              ? 'border-[var(--sh-accent-text)]/50 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
                              : g.botOutcome === 'loss'
                                ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)]'
                                : 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
                          }`}
                        >
                          {g.result}
                        </span>
                        <button
                          onClick={() => onOpenCompletedInAnalysis(g)}
                          title={isNl ? 'Open in Analyseboom' : 'Open in Analysis Tree'}
                          className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] p-1 text-sh-accent-text hover:border-sh-accent"
                        >
                          <Microscope className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onExportCompletedPgn(g)}
                          title={isNl ? 'Exporteer als .PGN' : 'Export as .PGN'}
                          className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] p-1 text-[var(--sh-text-secondary)] hover:border-sh-accent"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== 3. BOT SETTINGS VIEW ==================== */}
        {effectiveTab === 'settings' && (
          <div className="space-y-2">
            {/* Quick Presets & Portable JSON Config Bar */}
            <div className="rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-2.5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[10.5px] font-semibold text-[var(--sh-text-muted)]">
                  {isNl ? 'Snelle Bot-Profielen (Presets)' : 'Quick Bot Profiles (Presets)'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="lichess-config-export-json"
                    onClick={handleExportConfigJson}
                    className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10.5px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
                  >
                    <Download className="h-3 w-3" />
                    <span>{t(lang, 'lichessExportConfigJson')}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="lichess-config-import-json"
                    onClick={() => configFileInputRef.current?.click()}
                    className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10.5px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
                  >
                    <Upload className="h-3 w-3" />
                    <span>{t(lang, 'lichessImportConfigJson')}</span>
                  </button>
                  <input
                    ref={configFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    data-testid="lichess-config-import-input"
                    onChange={handleImportConfigFile}
                    className="hidden"
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'safe' as const, label: isNl ? 'Veilig' : 'Safe' },
                    { id: 'club' as const, label: 'Club' },
                    { id: 'competitive' as const, label: isNl ? 'Competitie' : 'Competitive' },
                    { id: 'bullet_turbo' as const, label: 'Bullet-Turbo' },
                  ] as const
                ).map((pr) => (
                  <button
                    key={pr.id}
                    onClick={() => void handlePresetApply(pr.id)}
                    className={`rounded border py-1 text-[10.5px] font-semibold transition ${
                      cfg.preset === pr.id
                        ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                        : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
                    }`}
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4 Settings Group Switcher */}
            <div className="grid grid-cols-4 gap-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-0.5 text-[10.5px]">
              {(
                [
                  { id: 'account' as const, icon: KeyRound, label: 'Token' },
                  { id: 'engine' as const, icon: Cpu, label: 'Engine' },
                  { id: 'filters' as const, icon: Filter, label: 'Filters' },
                  { id: 'behavior' as const, icon: MessageSquare, label: isNl ? 'Gedrag' : 'Chat' },
                ] as const
              ).map((sg) => (
                <button
                  key={sg.id}
                  onClick={() => setSettingsGroup(sg.id)}
                  className={`flex items-center justify-center gap-1 rounded py-1 font-medium transition ${
                    settingsGroup === sg.id
                      ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] ring-1 ring-[#C99A5B]'
                      : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  <sg.icon className="h-3 w-3 text-sh-accent-text" />
                  <span>{sg.label}</span>
                </button>
              ))}
            </div>

            {/* 3A: Account & Connection Settings */}
            {settingsGroup === 'account' && (
              <div className="space-y-2.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--sh-text-primary)]">
                    Lichess Personal Access Token (`bot:play`)
                  </span>
                  <span
                    className={`rounded-[2px] border px-1.5 py-0.5 text-[9.5px] font-medium ${
                      snapshot.hasSavedToken
                        ? 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
                        : 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)]'
                    }`}
                  >
                    {snapshot.hasSavedToken
                      ? snapshot.encryptionAvailable
                        ? isNl
                          ? 'Versleuteld (safeStorage)'
                          : 'Encrypted (safeStorage)'
                        : 'Session Memory'
                      : isNl
                        ? 'Geen token'
                        : 'Not set'}
                  </span>
                </div>

                <div className="flex gap-1.5">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder={
                      snapshot.hasSavedToken
                        ? isNl
                          ? 'Nieuw token invullen om te vervangen...'
                          : 'Enter new token to replace...'
                        : 'Paste your token (starts with lip_)'
                    }
                    className="flex-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 font-mono text-xs text-[var(--sh-text-primary)]"
                  />
                  <button
                    onClick={() => void handleSaveTokenClick()}
                    disabled={!tokenInput.trim()}
                    className="rounded bg-[#C99A5B] px-2.5 py-1 text-[11px] font-semibold text-[#161514] disabled:opacity-40"
                  >
                    {isNl ? 'Bewaar' : 'Save'}
                  </button>
                  {snapshot.hasSavedToken && (
                    <button
                      onClick={() => void onClearToken()}
                      title={isNl ? 'Verwijder opgeslagen token' : 'Clear saved token'}
                      className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[var(--sh-text-muted)] transition hover:border-[#8B4B46]/50 hover:bg-[#8B4B46]/10 hover:text-[#9E4640]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <label className="flex cursor-pointer items-center justify-between pt-1">
                  <span className="text-[11px] text-[var(--sh-text-secondary)]">
                    {isNl
                      ? 'Automatisch verbinden bij opstarten van Shamata'
                      : 'Auto-connect when Shamata launches'}
                  </span>
                  <input
                    type="checkbox"
                    checked={cfg.autoConnect}
                    onChange={(e) => void onUpdateConfig({ autoConnect: e.target.checked })}
                    className="accent-[#C99A5B]"
                  />
                </label>

                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[var(--sh-text-secondary)]">
                    {isNl ? 'Max. gelijktijdige partijen' : 'Max concurrent games'}
                  </span>
                  <select
                    value={cfg.maxConcurrentGames}
                    onChange={(e) =>
                      void onUpdateConfig({ maxConcurrentGames: Number(e.target.value) })
                    }
                    className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs text-[var(--sh-text-primary)]"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* 3B: Engine, Book & Hardware Settings */}
            {settingsGroup === 'engine' && (
              <div className="space-y-2.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10.5px] font-semibold text-[var(--sh-text-muted)]">
                    {isNl ? 'Lokale UCI Engine voor Bot' : 'Local UCI Engine for Bot'}
                  </label>
                  <button
                    type="button"
                    disabled={busyAction === 'autotune' || engines.length === 0}
                    onClick={() => void handleAutoTuneBot()}
                    title={
                      isNl
                        ? 'Stem Threads, Hash & Move Overhead automatisch af op jouw CPU en RAM'
                        : 'Automatically tune Threads, Hash & Move Overhead for your CPU and RAM'
                    }
                    className="flex items-center gap-1 rounded border border-[#8A6A3E] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10px] font-semibold text-sh-accent-text transition hover:border-sh-accent disabled:opacity-40"
                  >
                    {busyAction === 'autotune' ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Gauge className="h-3 w-3" />
                    )}
                    <span>Auto-Tune</span>
                  </button>
                </div>
                <div>
                  <select
                    value={
                      engines.find((e) => e.id === cfg.engineId)?.id ??
                      engines.find((e) => e.path === cfg.enginePath)?.id ??
                      engines[0]?.id ??
                      ''
                    }
                    onChange={(e) => {
                      const chosen = engines.find((x) => x.id === e.target.value);
                      if (chosen) {
                        void onUpdateConfig({
                          engineId: chosen.id,
                          engineName: chosen.name,
                          enginePath: chosen.path,
                          syzygyPath: cfg.syzygyPath?.trim()
                            ? cfg.syzygyPath
                            : (chosen.syzygyPath || ''),
                        });
                      }
                    }}
                    className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1.5 text-xs text-[var(--sh-text-primary)]"
                  >
                    {engines.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">Threads</label>
                    <select
                      value={cfg.threads}
                      onChange={(e) => void onUpdateConfig({ threads: Number(e.target.value) })}
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                    >
                      {[1, 2, 4, 6, 8].map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">Hash (MB)</label>
                    <select
                      value={cfg.hashMb}
                      onChange={(e) => void onUpdateConfig({ hashMb: Number(e.target.value) })}
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                    >
                      {[32, 64, 128, 256, 512, 1024].map((h) => (
                        <option key={h} value={h}>
                          {h} MB
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">
                      Move Overhead
                    </label>
                    <select
                      value={cfg.moveOverheadMs}
                      onChange={(e) =>
                        void onUpdateConfig({ moveOverheadMs: Number(e.target.value) })
                      }
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                    >
                      {[80, 120, 180, 250, 400, 600].map((ms) => (
                        <option key={ms} value={ms}>
                          {ms} ms
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">
                      {isNl ? 'Elo-Limiet (UCI_Elo)' : 'Elo Limit (UCI_Elo)'}
                    </label>
                    <select
                      value={cfg.eloLimit === null ? 'full' : String(cfg.eloLimit)}
                      onChange={(e) =>
                        void onUpdateConfig({
                          eloLimit: e.target.value === 'full' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                    >
                      <option value="full">{isNl ? 'Volle sterkte' : 'Full strength'}</option>
                      {[1400, 1600, 1800, 2000, 2200, 2400, 2600].map((el) => (
                        <option key={el} value={el}>
                          {el} Elo
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">
                      Shamata Stijl
                    </label>
                    <select
                      value={cfg.shamataStyle}
                      onChange={(e) => void onUpdateConfig({ shamataStyle: e.target.value })}
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                    >
                      <option value="">{isNl ? 'Standaard' : 'Default'}</option>
                      <option value="Solid">Solid</option>
                      <option value="Balanced">Balanced</option>
                      <option value="Aggressive">Aggressive</option>
                      <option value="Tal">Tal</option>
                    </select>
                  </div>
                </div>

                <div className="border-t border-[var(--sh-border-subtle)] pt-2">
                  {(() => {
                    const customBookPath = (cfg.bookPath || '').trim();
                    const customBookName = customBookPath
                      ? customBookPath.split(/[\\/]/).pop() || customBookPath
                      : '';
                    const bookReady = Boolean(customBookPath) || hasOpeningBooks;
                    return (
                      <>
                        <label className="flex cursor-pointer items-center justify-between">
                          <span className="text-[11px] text-[var(--sh-text-secondary)]">
                            {isNl
                              ? `Gebruik Polyglot Openingsboek (${bookReady ? 'actief' : 'geen boek'})`
                              : `Use Polyglot Opening Book (${bookReady ? 'ready' : 'none'})`}
                          </span>
                          <input
                            type="checkbox"
                            checked={cfg.usePolyglotBook}
                            onChange={(e) =>
                              void onUpdateConfig({ usePolyglotBook: e.target.checked })
                            }
                            className="accent-[#C99A5B]"
                          />
                        </label>
                        {cfg.usePolyglotBook && (
                          <div className="mt-1.5 space-y-2">
                            <div className="grid grid-cols-2 gap-1.5">
                              <select
                                value={cfg.bookMaxPlies}
                                onChange={(e) =>
                                  void onUpdateConfig({ bookMaxPlies: Number(e.target.value) })
                                }
                                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px]"
                              >
                                {[8, 12, 16, 24].map((pl) => (
                                  <option key={pl} value={pl}>
                                    Max {pl} plies
                                  </option>
                                ))}
                              </select>
                              <select
                                value={cfg.bookPickMode}
                                onChange={(e) =>
                                  void onUpdateConfig({
                                    bookPickMode: e.target.value as 'best' | 'weighted',
                                  })
                                }
                                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px]"
                              >
                                <option value="weighted">
                                  {isNl ? 'Gewogen variatie' : 'Weighted variety'}
                                </option>
                                <option value="best">{isNl ? 'Beste gewicht' : 'Best weight'}</option>
                              </select>
                            </div>

                            {/* Per-Bot Custom Polyglot .bin Picker */}
                            <div className="space-y-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="flex items-center gap-1 text-[10px] font-semibold text-[var(--sh-text-muted)]">
                                  <BookOpen className="h-3 w-3 text-sh-accent-text" />
                                  <span>{t(lang, 'lichessBotBookLabel')}</span>
                                </span>
                                <span className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--sh-text-secondary)]">
                                  {customBookPath
                                    ? t(lang, 'lichessBotBookCustomActive')
                                    : hasOpeningBooks
                                      ? t(lang, 'lichessBotBookGlobalDefault')
                                      : t(lang, 'lichessBotBookNoGlobal')}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <div
                                  title={customBookPath || t(lang, 'lichessBotBookGlobalDefault')}
                                  className="min-w-0 flex-1 truncate rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 font-mono text-[10.5px] text-[var(--sh-text-primary)]"
                                >
                                  {customBookPath
                                    ? customBookName
                                    : t(lang, 'lichessBotBookGlobalDefault')}
                                </div>
                                <button
                                  type="button"
                                  data-testid="bot-book-path-picker"
                                  onClick={async () => {
                                    const chosen =
                                      (await window.shamata?.selectBotBookBinFile?.()) ??
                                      (await window.shamata?.selectAnyFile?.(
                                        t(lang, 'lichessBotBookPickerTitle')
                                      ));
                                    if (chosen && chosen.trim()) {
                                      await onUpdateConfig({ bookPath: chosen.trim() });
                                    }
                                  }}
                                  className="flex shrink-0 items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[10.5px] font-medium text-[var(--sh-text-primary)] transition hover:border-sh-accent"
                                >
                                  <FolderOpen className="h-3 w-3 text-sh-accent-text" />
                                  <span>{t(lang, 'lichessBotBookChooseBtn')}</span>
                                </button>
                                <button
                                  type="button"
                                  data-testid="bot-book-path-clear"
                                  disabled={!customBookPath}
                                  title={t(lang, 'lichessBotBookClearBtn')}
                                  onClick={() => void onUpdateConfig({ bookPath: '' })}
                                  className="flex shrink-0 items-center gap-0.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-1.5 py-1 text-[10.5px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent disabled:opacity-40"
                                >
                                  <X className="h-3 w-3" />
                                  <span>{t(lang, 'lichessBotBookClearBtn')}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Per-Bot Syzygy Tablebase Folder Picker */}
                <div className="border-t border-[var(--sh-border-subtle)] pt-2">
                  {(() => {
                    const selectedEngine =
                      engines.find((e) => e.id === cfg.engineId) ??
                      engines.find((e) => e.path === cfg.enginePath) ??
                      engines[0];
                    const customSyzygy = (cfg.syzygyPath || '').trim();
                    const engineSyzygy = (selectedEngine?.syzygyPath || '').trim();
                    return (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <label className="text-[10.5px] font-semibold text-[var(--sh-text-muted)]">
                            {t(lang, 'lichessBotSyzygyLabel')}
                          </label>
                          <span className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--sh-text-secondary)]">
                            {customSyzygy
                              ? t(lang, 'lichessBotSyzygyStatusCustom')
                              : engineSyzygy
                                ? t(lang, 'lichessBotSyzygyStatusEngine')
                                : t(lang, 'lichessBotSyzygyStatusNone')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            aria-label={t(lang, 'lichessBotSyzygyLabel')}
                            value={syzygyDraft}
                            placeholder={t(lang, 'lichessBotSyzygyPlaceholder')}
                            onChange={(e) => setSyzygyDraft(e.target.value)}
                            onBlur={() => {
                              const trimmed = syzygyDraft.trim();
                              if (trimmed !== (cfg.syzygyPath || '').trim()) {
                                void onUpdateConfig({ syzygyPath: trimmed });
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              }
                            }}
                            className="min-w-0 flex-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 font-mono text-[10.5px] text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-sh-accent focus:outline-none"
                          />
                          <button
                            type="button"
                            data-testid="bot-syzygy-path-picker"
                            onClick={async () => {
                              const chosenDir = await window.shamata?.selectSyzygyDirectory?.();
                              if (chosenDir && chosenDir.trim()) {
                                const trimmed = chosenDir.trim();
                                setSyzygyDraft(trimmed);
                                await onUpdateConfig({ syzygyPath: trimmed });
                              }
                            }}
                            className="flex shrink-0 items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1 text-[10.5px] font-medium text-[var(--sh-text-primary)] transition hover:border-sh-accent"
                          >
                            <FolderOpen className="h-3 w-3 text-sh-accent-text" />
                            <span>{t(lang, 'lichessBotSyzygyChooseBtn')}</span>
                          </button>
                          <button
                            type="button"
                            data-testid="bot-syzygy-path-clear"
                            disabled={!customSyzygy && !syzygyDraft.trim()}
                            title={t(lang, 'lichessBotSyzygyClearBtn')}
                            onClick={() => {
                              setSyzygyDraft('');
                              void onUpdateConfig({ syzygyPath: '' });
                            }}
                            className="flex shrink-0 items-center gap-0.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-1.5 py-1 text-[10.5px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent disabled:opacity-40"
                          >
                            <X className="h-3 w-3" />
                            <span>{t(lang, 'lichessBotSyzygyClearBtn')}</span>
                          </button>
                        </div>
                        {!customSyzygy && engineSyzygy && (
                          <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--sh-text-muted)]">
                            <span className="min-w-0 truncate font-mono" title={engineSyzygy}>
                              {engineSyzygy}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSyzygyDraft(engineSyzygy);
                                void onUpdateConfig({ syzygyPath: engineSyzygy });
                              }}
                              className="shrink-0 text-sh-accent-text underline-offset-2 hover:underline"
                            >
                              {t(lang, 'lichessBotSyzygyUseEngineBtn')}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* 3C: Challenge Filters */}
            {settingsGroup === 'filters' && (
              <div className="space-y-2.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3">
                <label className="flex cursor-pointer items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--sh-text-primary)]">
                    {isNl
                      ? 'Accepteer geldige uitdagingen automatisch'
                      : 'Auto-accept matching challenges'}
                  </span>
                  <input
                    type="checkbox"
                    checked={cfg.autoAcceptChallenges}
                    onChange={(e) =>
                      void onUpdateConfig({ autoAcceptChallenges: e.target.checked })
                    }
                    className="accent-[#C99A5B]"
                  />
                </label>

                {/* Auto-Match (Online Bot Matchmaking) */}
                <div className="space-y-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] p-2.5">
                  <label className="flex cursor-pointer items-center justify-between">
                    <span className="text-[11px] font-semibold text-sh-accent-text">
                      {isNl
                        ? 'Auto-Match (daag automatisch online bots uit)'
                        : 'Auto-Match (auto-challenge online bots)'}
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(cfg.autoMatchEnabled)}
                      onChange={(e) =>
                        void onUpdateConfig({ autoMatchEnabled: e.target.checked })
                      }
                      className="accent-[#C99A5B]"
                    />
                  </label>
                  {cfg.autoMatchEnabled && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                      <select
                        value={cfg.autoMatchClock || '180+2'}
                        onChange={(e) =>
                          void onUpdateConfig({ autoMatchClock: e.target.value })
                        }
                        className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[var(--sh-text-primary)]"
                      >
                        <option value="60+0">1 + 0 Bullet</option>
                        <option value="60+1">1 + 1 Bullet</option>
                        <option value="180+0">3 + 0 Blitz</option>
                        <option value="180+2">3 + 2 Blitz</option>
                        <option value="300+3">5 + 3 Blitz</option>
                        <option value="600+5">10 + 5 Rapid</option>
                      </select>
                      <select
                        value={String(cfg.autoMatchIntervalSec || 45)}
                        onChange={(e) =>
                          void onUpdateConfig({ autoMatchIntervalSec: Number(e.target.value) })
                        }
                        className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[var(--sh-text-primary)]"
                      >
                        <option value="15">{isNl ? 'Elke 15 sec' : 'Every 15s'}</option>
                        <option value="30">{isNl ? 'Elke 30 sec' : 'Every 30s'}</option>
                        <option value="45">{isNl ? 'Elke 45 sec' : 'Every 45s'}</option>
                        <option value="60">{isNl ? 'Elke 60 sec' : 'Every 60s'}</option>
                        <option value="120">{isNl ? 'Elke 2 min' : 'Every 2 min'}</option>
                      </select>
                      <select
                        value={String(cfg.autoMatchRatingDelta || 250)}
                        onChange={(e) =>
                          void onUpdateConfig({ autoMatchRatingDelta: Number(e.target.value) })
                        }
                        className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[var(--sh-text-primary)]"
                      >
                        <option value="100">±100 Elo</option>
                        <option value="200">±200 Elo</option>
                        <option value="250">±250 Elo</option>
                        <option value="400">±400 Elo</option>
                        <option value="800">±800 Elo</option>
                      </select>
                      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[var(--sh-text-secondary)]">
                        <input
                          type="checkbox"
                          checked={Boolean(cfg.autoMatchRated)}
                          onChange={(e) =>
                            void onUpdateConfig({ autoMatchRated: e.target.checked })
                          }
                          className="accent-[#C99A5B]"
                        />
                        <span>Rated</span>
                      </label>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">Rated / Casual</label>
                    <select
                      value={cfg.ratedMode}
                      onChange={(e) =>
                        void onUpdateConfig({
                          ratedMode: e.target.value as 'both' | 'rated' | 'casual',
                        })
                      }
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                    >
                      <option value="both">{isNl ? 'Beide (Rated & Casual)' : 'Both'}</option>
                      <option value="rated">{isNl ? 'Alleen Rated' : 'Rated Only'}</option>
                      <option value="casual">{isNl ? 'Alleen Casual' : 'Casual Only'}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">
                      Max / speler / uur
                    </label>
                    <select
                      value={cfg.maxGamesPerOpponentPerHour}
                      onChange={(e) =>
                        void onUpdateConfig({
                          maxGamesPerOpponentPerHour: Number(e.target.value),
                        })
                      }
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                    >
                      <option value={0}>{isNl ? 'Onbeperkt' : 'Unlimited'}</option>
                      {[2, 4, 6, 10, 20].map((n) => (
                        <option key={n} value={n}>
                          {n} / {isNl ? 'uur' : 'hour'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Speeds Checkboxes */}
                <div>
                  <div className="mb-1 text-[10px] text-[var(--sh-text-muted)]">
                    {isNl ? 'Toegestane Tijdcontroles' : 'Allowed Time Controls'}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {SPEED_LABELS.map((sp) => {
                      const active = cfg.allowedSpeeds[sp.id];
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() =>
                            void onUpdateConfig({
                              allowedSpeeds: {
                                ...cfg.allowedSpeeds,
                                [sp.id]: !active,
                              },
                            })
                          }
                          className={`rounded border px-1.5 py-1 text-[10.5px] font-medium ${
                            active
                              ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                              : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)]'
                          }`}
                        >
                          {sp.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Humans / Bots / Chess960 */}
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cfg.allowHumans}
                      onChange={(e) => void onUpdateConfig({ allowHumans: e.target.checked })}
                      className="accent-[#C99A5B]"
                    />
                    <span>{isNl ? 'Mensen' : 'Humans'}</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cfg.allowBots}
                      onChange={(e) => void onUpdateConfig({ allowBots: e.target.checked })}
                      className="accent-[#C99A5B]"
                    />
                    <span>Bots</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cfg.allowChess960}
                      onChange={(e) => void onUpdateConfig({ allowChess960: e.target.checked })}
                      className="accent-[#C99A5B]"
                    />
                    <span>Chess960</span>
                  </label>
                </div>

                {/* Rating Range */}
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">Min Rating</label>
                    <input
                      type="number"
                      min={400}
                      max={3500}
                      step={50}
                      value={cfg.minOpponentRating}
                      onChange={(e) =>
                        void onUpdateConfig({ minOpponentRating: Number(e.target.value) || 400 })
                      }
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">Max Rating</label>
                    <input
                      type="number"
                      min={400}
                      max={4000}
                      step={50}
                      value={cfg.maxOpponentRating}
                      onChange={(e) =>
                        void onUpdateConfig({ maxOpponentRating: Number(e.target.value) || 3400 })
                      }
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Whitelist & Blacklist */}
                <div className="space-y-1.5">
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">
                      Whitelist ({isNl ? 'komma-gescheiden' : 'comma-separated'})
                    </label>
                    <input
                      type="text"
                      value={whitelistText}
                      onChange={(e) => setWhitelistText(e.target.value)}
                      onBlur={() =>
                        void onUpdateConfig({
                          whitelist: whitelistText
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="vriend1, trainingspartner2"
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">Blacklist</label>
                    <input
                      type="text"
                      value={blacklistText}
                      onChange={(e) => setBlacklistText(e.target.value)}
                      onBlur={() =>
                        void onUpdateConfig({
                          blacklist: blacklistText
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="spam_account"
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 3D: Chat & Adjudication / Safety */}
            {settingsGroup === 'behavior' && (
              <div className="space-y-2.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3">
                <div>
                  <label className="mb-0.5 block text-[10.5px] text-[var(--sh-text-muted)]">
                    {isNl ? 'Begroeting bij start partij' : 'Greeting message on game start'}
                  </label>
                  <input
                    type="text"
                    value={cfg.greetingChat}
                    onChange={(e) => void onUpdateConfig({ greetingChat: e.target.value })}
                    className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10.5px] text-[var(--sh-text-muted)]">
                    {isNl ? 'Afsluitbericht na partij' : 'Good game message on finish'}
                  </label>
                  <input
                    type="text"
                    value={cfg.goodbyeChat}
                    onChange={(e) => void onUpdateConfig({ goodbyeChat: e.target.value })}
                    className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    data-testid="lichess-chat-reset-english"
                    onClick={() =>
                      void onUpdateConfig({
                        greetingChat: ENGLISH_DEFAULT_GREETING_CHAT,
                        goodbyeChat: ENGLISH_DEFAULT_GOODBYE_CHAT,
                      })
                    }
                    className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10.5px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>
                      {isNl ? 'Herstel Engelse standaard' : 'Reset to English defaults'}
                    </span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">
                      {isNl ? 'Auto-opgave drempel' : 'Auto-resign threshold'}
                    </label>
                    <select
                      value={cfg.autoResignCp === null ? 'off' : String(cfg.autoResignCp)}
                      onChange={(e) =>
                        void onUpdateConfig({
                          autoResignCp:
                            e.target.value === 'off' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                    >
                      <option value="off">{isNl ? 'Nooit opgeven' : 'Never resign'}</option>
                      <option value="850">−8.50 (5 plies)</option>
                      <option value="1100">−11.00 (5 plies)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-[var(--sh-text-muted)]">
                      {isNl ? 'Auto-remise aanbod (zet 40+)' : 'Auto-draw offer (move 40+)'}
                    </label>
                    <select
                      value={cfg.autoDrawOfferCp === null ? 'off' : String(cfg.autoDrawOfferCp)}
                      onChange={(e) =>
                        void onUpdateConfig({
                          autoDrawOfferCp:
                            e.target.value === 'off' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs"
                    >
                      <option value="off">{isNl ? 'Uit' : 'Off'}</option>
                      <option value="10">±0.10 (4 plies)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== 4. LIVE CONSOLE / LOG VIEW ==================== */}
        {effectiveTab === 'logs' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'all' as const, label: isNl ? 'Alles' : 'All' },
                    { id: 'game' as const, label: isNl ? 'Partijen' : 'Games' },
                    { id: 'challenge' as const, label: 'Challenges' },
                    { id: 'auth' as const, label: 'Auth' },
                    { id: 'error' as const, label: isNl ? 'Waarschuwingen' : 'Warnings' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setLogFilter(f.id)}
                    className={`rounded border px-2 py-0.5 text-[10.5px] ${
                      logFilter === f.id
                        ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                        : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => void onClearLogs()}
                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[10.5px] text-[var(--sh-text-muted)] hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
              >
                {isNl ? 'Wis log' : 'Clear'}
              </button>
            </div>

            <div className="max-h-[420px] space-y-1 overflow-y-auto rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2.5 font-mono text-[10.5px]">
              {filteredLogs.length === 0 ? (
                <div className="py-6 text-center font-sans text-[var(--sh-text-muted)]">
                  {isNl ? 'Nog geen logregels.' : 'No log entries yet.'}
                </div>
              ) : (
                filteredLogs.map((entry) => {
                  const timeStr = new Date(entry.timestamp).toLocaleTimeString(
                    isNl ? 'nl-NL' : 'en-GB',
                    { hour12: false }
                  );
                  const colorCls =
                    entry.level === 'error'
                      ? 'text-[var(--sh-status-danger)]'
                      : entry.level === 'warn'
                        ? 'text-[var(--sh-accent-text)]'
                        : entry.level === 'game'
                          ? 'text-[var(--sh-text-primary)]'
                          : 'text-[var(--sh-text-secondary)]';
                  return (
                    <div key={entry.id} className={`leading-relaxed ${colorCls}`}>
                      <span className="text-[var(--sh-text-muted)]">[{timeStr}]</span>{' '}
                      <span className="text-[var(--sh-text-muted)]">[{entry.category}]</span>{' '}
                      <span>{entry.message}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
