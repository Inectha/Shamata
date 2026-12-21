import {
  AlertTriangle,
  Copy,
  Database,
  FileDown,
  FileText,
  Loader2,
  Microscope,
  Network,
  Search,
  Swords,
  Target,
  UserCheck,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { t } from '../core/i18n';
import { buildOpponentScoutingMarkdown } from '../core/markdownExport';
import { buildOpponentScoutingPdfHtml } from '../core/pdfExport';
import {
  buildShdbStyleErrorReport,
  type DiagnosticDimensionId,
  type DiagnosticGameInput,
} from '../core/playerDiagnosticReport';
import { StyleErrorReportPanel } from './StyleErrorReportPanel';
import { Button } from './ui/Button';
import type {
  LanguageId,
  OpponentProfileResponse,
  UserPlayerProfile,
} from '../types/chess';

interface OpponentPrepModalProps {
  embedded?: boolean;
  lang: LanguageId;
  currentFen: string;
  initialPlayerName?: string;
  userProfile?: UserPlayerProfile;
  onNotifyToast?: (text: string, tone: 'success' | 'info' | 'error') => void;
  onClose: () => void;
  onLoadGameById: (gameId: string) => void;
  onSparGameById: (gameId: string) => void;
  onPlaySanFromPosition: (san: string) => void;
  onOpenHorizonCounterPrep: () => void;
  onStart360Drill?: (focusDimension?: DiagnosticDimensionId | null) => void;
  onImportMoreGames?: () => void;
  onOpenBroadcastAnalysis?: () => void;
}

export const OpponentPrepModal: React.FC<OpponentPrepModalProps> = ({
  embedded = false,
  lang,
  currentFen,
  initialPlayerName,
  userProfile,
  onNotifyToast,
  onClose,
  onLoadGameById,
  onSparGameById,
  onPlaySanFromPosition,
  onOpenHorizonCounterPrep,
  onStart360Drill,
  onImportMoreGames,
  onOpenBroadcastAnalysis,
}) => {
  const isNl = lang === 'nl';
  const [activeSubTab, setActiveSubTab] = useState<'scouting' | 'diagnostic'>('scouting');
  const [showChipsDrawer, setShowChipsDrawer] = useState(false);
  const [playerQuery, setPlayerQuery] = useState(initialPlayerName || '');
  const [selectedColor, setSelectedColor] = useState<'all' | 'w' | 'b'>('all');
  const [suggestions, setSuggestions] = useState<
    Array<{ name: string; games: number; maxElo: number }>
  >([]);
  const [profile, setProfile] = useState<OpponentProfileResponse | null>(null);
  const [diagnosticGames, setDiagnosticGames] = useState<DiagnosticGameInput[]>([]);
  const [comparisonGames, setComparisonGames] = useState<DiagnosticGameInput[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedDossier, setCopiedDossier] = useState(false);
  const [savingMd, setSavingMd] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Load top/matching players from database index
  useEffect(() => {
    if (!window.shamata?.dbListPlayers) return;
    let active = true;
    const timer = setTimeout(() => {
      window.shamata!.dbListPlayers(playerQuery).then((list) => {
        if (active) setSuggestions(list);
      });
    }, 60);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [playerQuery]);

  const runProfile = async (name: string, color: 'all' | 'w' | 'b') => {
    if (!window.shamata?.dbProfileOpponent || !name.trim()) return;
    setLoading(true);
    try {
      const res = await window.shamata.dbProfileOpponent({
        playerName: name.trim(),
        color,
        currentFen,
      });
      setProfile(res);
      if (window.shamata?.dbGetPlayerDiagnosticGames) {
        try {
          const games = await window.shamata.dbGetPlayerDiagnosticGames({
            playerName: name.trim(),
            color,
            limit: 150,
          });
          setDiagnosticGames(games);
        } catch {
          setDiagnosticGames([]);
        }
        const myName = userProfile?.playerName?.trim();
        if (myName && myName.toLowerCase() !== name.trim().toLowerCase()) {
          try {
            const mine = await window.shamata.dbGetPlayerDiagnosticGames({
              playerName: myName,
              color: 'all',
              limit: 150,
            });
            setComparisonGames(mine);
          } catch {
            setComparisonGames([]);
          }
        } else {
          setComparisonGames([]);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const diagnosticColorFilter: 'all' | 'white' | 'black' =
    selectedColor === 'w' ? 'white' : selectedColor === 'b' ? 'black' : 'all';

  const diagnosticReport = useMemo(() => {
    if (!profile) return null;
    return buildShdbStyleErrorReport({
      playerName: profile.playerName,
      colorFilter: diagnosticColorFilter,
      games: diagnosticGames,
      peerEloOverride: profile.avgPlayerElo,
      lang,
    });
  }, [profile, diagnosticColorFilter, diagnosticGames, lang]);

  const comparisonReport = useMemo(() => {
    const myName = userProfile?.playerName?.trim();
    if (!myName || comparisonGames.length === 0) return null;
    return buildShdbStyleErrorReport({
      playerName: myName,
      colorFilter: 'all',
      games: comparisonGames,
      peerEloOverride: Number(userProfile?.elo) || null,
      lang,
    });
  }, [userProfile, comparisonGames, lang]);

  useEffect(() => {
    if (initialPlayerName && initialPlayerName.trim()) {
      setPlayerQuery(initialPlayerName.trim());
      void runProfile(initialPlayerName.trim(), selectedColor);
    }
  }, [initialPlayerName]);

  useEffect(() => {
    if (profile?.playerName) {
      void runProfile(profile.playerName, selectedColor);
    }
  }, [selectedColor, currentFen]);

  const getSafeDossierSlug = (playerName: string) =>
    (playerName || 'opponent')
      .trim()
      .replace(/[<>:"/\\|?*]+/g, '_')
      .replace(/\s+/g, '_')
      .replace(/[. ]+$/, '') || 'opponent';

  const handleExportDossier = async () => {
    if (!profile) return;
    const markdown = buildOpponentScoutingMarkdown(profile, currentFen, lang, {
      userProfile,
      colorFilter: selectedColor,
    });
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error(isNl ? 'Klembord niet beschikbaar' : 'Clipboard unavailable');
      }
      await navigator.clipboard.writeText(markdown);
      setCopiedDossier(true);
      setTimeout(() => setCopiedDossier(false), 1800);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      onNotifyToast?.(
        isNl
          ? `Kopiëren naar klembord mislukt: ${detail}`
          : `Failed to copy dossier to clipboard: ${detail}`,
        'error'
      );
    }
  };

  const handleSaveMarkdownDossier = async () => {
    if (!profile) return;
    setSavingMd(true);
    try {
      const markdownContent = buildOpponentScoutingMarkdown(profile, currentFen, lang, {
        userProfile,
        colorFilter: selectedColor,
      });
      const defaultName = `scouting-${getSafeDossierSlug(profile.playerName)}.md`;
      if (window.shamata?.saveMarkdownFile) {
        const saved = await window.shamata.saveMarkdownFile({
          defaultName,
          markdownContent,
        });
        if (saved) {
          onNotifyToast?.(
            isNl
              ? 'Tegenstander Scouting Dossier opgeslagen als .MD.'
              : 'Opponent Scouting Dossier saved as .MD.',
            'success'
          );
        }
      } else {
        const blob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = defaultName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        onNotifyToast?.(
          isNl
            ? 'Tegenstander Scouting Dossier gedownload als .MD.'
            : 'Opponent Scouting Dossier downloaded as .MD.',
          'success'
        );
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      onNotifyToast?.(
        isNl ? `Markdown-export mislukt: ${detail}` : `Markdown export failed: ${detail}`,
        'error'
      );
    } finally {
      setSavingMd(false);
    }
  };

  const handleExportPdfDossier = async () => {
    if (!profile || !window.shamata?.exportPdf) return;
    setExportingPdf(true);
    try {
      const htmlContent = buildOpponentScoutingPdfHtml(profile, currentFen, lang, {
        userProfile,
        diagnosticReport,
      });
      const res = await window.shamata.exportPdf({
        defaultName: `scouting-${getSafeDossierSlug(profile.playerName)}.pdf`,
        htmlContent,
        lang,
      });
      if (res.saved) {
        onNotifyToast?.(
          isNl
            ? 'Tegenstander Scouting Dossier geëxporteerd als PDF.'
            : 'Opponent Scouting Dossier exported as PDF.',
          'success'
        );
      } else if (!res.canceled && res.error) {
        onNotifyToast?.(
          isNl ? `PDF-export mislukt: ${res.error}` : `PDF export failed: ${res.error}`,
          'error'
        );
      }
    } finally {
      setExportingPdf(false);
    }
  };

  const innerPanel = (
      <div
        className={
          embedded
            ? 'flex h-full w-full flex-col overflow-hidden bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)]'
            : 'flex h-[88vh] w-full max-w-[1160px] flex-col overflow-hidden rounded-xl border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-[0_24px_75px_rgba(0,0,0,0.78)]'
        }
        onClick={(e) => e.stopPropagation()}
      >
      {/* Full Header only when rendered as standalone modal (Dockview already provides tab chrome) */}
        {!embedded && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)]">
                <Target className="h-4 w-4 text-[var(--sh-accent-text)]" />
              </div>
              <div>
                <h2 className="text-sm font-semibold tracking-wide text-[var(--sh-text-primary)]">
                  {isNl ? 'Tegenstander-Scouting & Toernooivoorbereiding' : 'Opponent Profiler & Tournament Prep'}
                </h2>
                <p className="text-[11px] text-[var(--sh-text-muted)]">
                  {isNl
                    ? 'Analyseer het repertoire, zwakke plekken en exacte stellingkeuzes van elke tegenstander in je database.'
                    : 'Analyze opening tendencies, weak scores, and exact position choices of any player in your database library.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={isNl ? 'Sluiten' : 'Close'}
              className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Compact Single-Row Search, Color & Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-1.5 text-xs">
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute top-1.5 left-2 h-3.5 w-3.5 text-[var(--sh-accent-text)]" />
            <input
              type="text"
              value={playerQuery}
              onChange={(e) => setPlayerQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && playerQuery.trim()) {
                  void runProfile(playerQuery, selectedColor);
                }
              }}
              placeholder={
                isNl
                  ? 'Zoek achternaam tegenstander...'
                  : 'Type opponent surname...'
              }
              className="h-7 w-full rounded-[var(--sh-radius-input,3px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-app)] pr-2.5 pl-7 text-[11px] text-[var(--sh-text-primary)] placeholder-[var(--sh-text-muted)] focus:border-[var(--sh-accent-text)] focus:outline-none"
            />
          </div>

          <div className="flex rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-app)] p-0.5 text-[10.5px]">
            {(['all', 'w', 'b'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={selectedColor === c}
                onClick={() => setSelectedColor(c)}
                className={`rounded-[2px] px-2 py-0.5 transition ${
                  selectedColor === c
                    ? 'bg-[var(--sh-primary-bg)] font-semibold text-[var(--sh-text-primary)]'
                    : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                {c === 'all'
                  ? isNl
                    ? 'Beide'
                    : 'All'
                  : c === 'w'
                    ? isNl
                      ? 'Wit'
                      : 'W'
                    : isNl
                      ? 'Zwart'
                      : 'B'}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="xs"
            onClick={() => void runProfile(playerQuery || suggestions[0]?.name || '', selectedColor)}
            disabled={loading || (!playerQuery.trim() && suggestions.length === 0)}
          >
            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />}
            <span>{isNl ? 'Bouw' : 'Build'}</span>
          </Button>

          {embedded && profile && profile.totalGames > 0 && suggestions.length > 0 && (
            <Button
              variant="ghost"
              size="xs"
              active={showChipsDrawer}
              aria-expanded={showChipsDrawer}
              onClick={() => setShowChipsDrawer((v) => !v)}
            >
              <Database className="h-3 w-3" />
              <span className="font-mono tabular-nums">DB ({suggestions.length})</span>
            </Button>
          )}
        </div>

        {/* Quick Player Chips (collapsed by default once a profile is active in embedded mode) */}
        {suggestions.length > 0 && (!embedded || !profile || profile.totalGames === 0 || showChipsDrawer) && (
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-1 text-[10.5px]">
            <span className="shrink-0 text-[var(--sh-text-muted)]">
              {isNl ? 'DB:' : 'DB:'}
            </span>
            {suggestions.slice(0, 10).map((s) => (
              <button
                key={s.name}
                type="button"
                onClick={() => {
                  setPlayerQuery(s.name);
                  setShowChipsDrawer(false);
                  void runProfile(s.name, selectedColor);
                }}
                className={`shrink-0 rounded-[var(--sh-radius-btn,3px)] border px-2 py-0.5 transition ${
                  profile?.playerName.toLowerCase() === s.name.toLowerCase()
                    ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
                    : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                {s.name}{' '}
                <span className="font-mono text-[9.5px] opacity-80">
                  ({s.games}g{s.maxElo > 1000 ? ` · ${s.maxElo}` : ''})
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Combined Sub-Tab Strip + Profile Export Actions (single compact row, no duplicate PDF CTA) */}
        {profile && profile.totalGames > 0 && (
          <div className="flex flex-nowrap items-center justify-between gap-1 overflow-x-auto border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1">
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-testid="opponent-tab-scouting"
                aria-selected={activeSubTab === 'scouting'}
                onClick={() => setActiveSubTab('scouting')}
                className={`whitespace-nowrap rounded-[var(--sh-radius-btn,3px)] border px-2 py-0.5 text-[10.5px] font-medium transition ${
                  activeSubTab === 'scouting'
                    ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                    : 'border-transparent text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                {t(lang, 'diagTabScouting')}
              </button>
              <button
                type="button"
                data-testid="opponent-tab-diagnostic"
                aria-selected={activeSubTab === 'diagnostic'}
                onClick={() => setActiveSubTab('diagnostic')}
                className={`whitespace-nowrap rounded-[var(--sh-radius-btn,3px)] border px-2 py-0.5 text-[10.5px] font-medium transition ${
                  activeSubTab === 'diagnostic'
                    ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                    : 'border-transparent text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                {t(lang, 'diagTabStyleReport')}
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <Button variant="ghost" size="xs" onClick={() => void handleExportDossier()} title={isNl ? 'Kopieer Dossier' : 'Copy Dossier'}>
                <Copy className="h-3 w-3 text-[var(--sh-accent-text)]" />
                <span className="sr-only sm:not-sr-only">{copiedDossier ? (isNl ? 'OK' : 'OK') : isNl ? 'Kopie' : 'Copy'}</span>
              </Button>
              <Button
                variant="ghost"
                size="xs"
                disabled={savingMd}
                onClick={() => void handleSaveMarkdownDossier()}
                title={isNl ? 'Opslaan als .MD' : 'Save .MD'}
              >
                {savingMd ? (
                  <Loader2 className="h-3 w-3 animate-spin text-[var(--sh-accent-text)]" />
                ) : (
                  <FileText className="h-3 w-3 text-[var(--sh-accent-text)]" />
                )}
                <span>.MD</span>
              </Button>
              {activeSubTab === 'scouting' && window.shamata?.exportPdf && (
                <Button
                  variant="secondary"
                  size="xs"
                  disabled={exportingPdf}
                  onClick={() => void handleExportPdfDossier()}
                >
                  {exportingPdf ? (
                    <Loader2 className="h-3 w-3 animate-spin text-[var(--sh-accent-text)]" />
                  ) : (
                    <FileDown className="h-3 w-3 text-[var(--sh-accent-text)]" />
                  )}
                  <span>PDF</span>
                </Button>
              )}
              <Button
                variant="secondary"
                size="xs"
                statusDot="accent"
                onClick={() => {
                  onClose();
                  onOpenHorizonCounterPrep();
                }}
              >
                <Network className="h-3 w-3" />
                <span>Horizon</span>
              </Button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
          {profile && profile.totalGames > 0 && activeSubTab === 'diagnostic' && diagnosticReport ? (
            <StyleErrorReportPanel
              lang={lang}
              report={diagnosticReport}
              comparisonReport={comparisonReport}
              onSelectExampleGame={(gid) => onLoadGameById(gid)}
              onGenerate360Drill={(weakest) => {
                onClose();
                onStart360Drill?.(weakest?.id ?? null);
              }}
              onExportScoutingPdf={
                window.shamata?.exportPdf ? () => void handleExportPdfDossier() : undefined
              }
              exportingPdf={exportingPdf}
              onImportMoreGames={onImportMoreGames}
              onOpenBroadcastAnalysis={onOpenBroadcastAnalysis}
            />
          ) : !profile ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--sh-border-strong)] p-6 text-center text-xs text-[var(--sh-text-muted)]">
              <Database className="h-7 w-7 text-[var(--sh-accent-text)] opacity-80" />
              <p className="font-medium text-[var(--sh-text-secondary)]">
                {isNl
                  ? 'Selecteer of zoek een speler om zijn volledige openingsprofiel te bouwen.'
                  : 'Select or search a player above to compile their complete opening scouting profile.'}
              </p>
              <p className="max-w-md text-[11px]">
                {isNl
                  ? 'Laad eerst TWIC of je eigen partijenverzameling via + PGN DB voor diepgaande tegenstanderanalyse.'
                  : 'Load TWIC or any PGN archive via + PGN DB to scout real tournament repertoire habits.'}
              </p>
            </div>
          ) : profile.totalGames === 0 ? (
            <div className="rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-8 text-center text-xs text-[var(--sh-text-muted)]">
              {isNl
                ? `Geen partijen gevonden voor "${profile.playerName}" met dit kleurfilter.`
                : `No games found matching "${profile.playerName}" for this color filter.`}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top KPI Summary Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-sh-border-subtle bg-sh-surface p-3">
                  <div className="text-[10.5px] text-sh-muted uppercase">
                    {isNl ? 'Partijen Geanalyseerd' : 'Games Scouted'}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-sh-primary">
                    {profile.totalGames.toLocaleString()}
                  </div>
                  <div className="mt-0.5 text-[11px] text-sh-muted">
                    {isNl ? 'Wit' : 'W'}: {profile.asWhiteGames} · {isNl ? 'Zwart' : 'B'}:{' '}
                    {profile.asBlackGames}
                  </div>
                </div>

                <div className="rounded-lg border border-sh-border-subtle bg-sh-surface p-3">
                  <div className="text-[10.5px] text-sh-muted uppercase">
                    {isNl ? 'Resultaat Verdeling' : 'Score Breakdown'}
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-sh-accent-text">
                    +{profile.wins} ={profile.draws} -{profile.losses}
                  </div>
                  <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-[var(--sh-bg-elevated)]">
                    <div style={{ width: `${profile.winPct}%` }} className="bg-[var(--sh-status-success)]" />
                    <div style={{ width: `${profile.drawPct}%` }} className="bg-[var(--sh-text-muted)]" />
                    <div style={{ width: `${profile.lossPct}%` }} className="bg-[var(--sh-status-danger)]" />
                  </div>
                </div>

                <div className="rounded-lg border border-sh-border-subtle bg-sh-surface p-3">
                  <div className="text-[10.5px] text-sh-muted uppercase">
                    {isNl ? 'Gemiddelde Rating' : 'Average Elo'}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-sh-primary">
                    {profile.avgPlayerElo ?? '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-sh-muted">
                    {isNl ? 'Tegen gem.' : 'vs Avg.'} {profile.avgOpponentElo ?? '—'}
                  </div>
                </div>

                <div className="rounded-lg border border-sh-border-subtle bg-sh-surface p-3">
                  <div className="text-[10.5px] text-sh-muted uppercase">
                    {isNl ? 'Zwakke Openingen (<=42%)' : 'Target Weaknesses (<=42%)'}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[var(--sh-status-danger)]">
                    {profile.ecoStats.filter((e) => e.isVulnerability).length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-sh-muted">
                    {isNl ? 'Lijnen met >=2 partijen' : 'Lines with >=2 games'}
                  </div>
                </div>
              </div>

              {/* 2-Column Details: Left = ECO Repertoire + Position Choices, Right = Reference Games */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
                <div className="space-y-4">
                  {/* Position-Specific Moves by Opponent */}
                  <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3.5">
                    <div className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--sh-accent-text)] uppercase">
                      {isNl
                        ? `Zetten van ${profile.playerName} in de huidige stelling`
                        : `${profile.playerName}'s choices in the current position`}
                    </div>
                    {profile.positionMoves.length === 0 ? (
                      <p className="text-[11px] text-[var(--sh-text-muted)]">
                        {isNl
                          ? 'Deze speler was hier niet aan zet of bereikte deze exacte stelling niet in de database.'
                          : 'This player did not reach this position on the move in your loaded database.'}
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {profile.positionMoves.map((pm) => (
                          <button
                            key={pm.san}
                            type="button"
                            onClick={() => {
                              onPlaySanFromPosition(pm.san);
                              onClose();
                            }}
                            className="flex w-full items-center justify-between rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-app)] px-3 py-1.5 text-left text-xs hover:border-[var(--sh-accent-text)]"
                          >
                            <span className="font-mono font-bold text-[var(--sh-text-primary)]">{pm.san}</span>
                            <span className="font-mono text-[11px] text-[var(--sh-text-secondary)]">
                              {pm.games}g · +{pm.wins}={pm.draws}-{pm.losses} ({pm.scorePct}%)
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Opening Repertoire Breakdown */}
                  <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3.5">
                    <div className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                      {isNl ? 'Openingsrepertoire (ECO)' : 'Opening Repertoire (ECO)'}
                    </div>
                    <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
                      {profile.ecoStats.map((e) => (
                        <div
                          key={`${e.color}_${e.eco}`}
                          className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs ${
                            e.isVulnerability
                              ? 'border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)]'
                              : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-app)]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                e.color === 'w'
                                  ? 'border border-[var(--sh-border-strong)] bg-[var(--sh-text-primary)]'
                                  : 'border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)]'
                              }`}
                            />
                            <span className="font-mono text-[11px] font-semibold text-[var(--sh-accent-text)]">
                              {e.eco}
                            </span>
                            <span className="truncate text-[var(--sh-text-primary)]">{e.opening}</span>
                            {e.isVulnerability && (
                              <span
                                title={isNl ? 'Zwakkere score (doelwit!)' : 'Target vulnerability'}
                                className="flex items-center gap-0.5 rounded border border-[var(--sh-status-danger-border)] bg-[var(--sh-bg-elevated)] px-1 py-0.5 text-[9.5px] font-semibold text-[var(--sh-status-danger)]"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                <span>{e.scorePct}%</span>
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-[var(--sh-text-muted)]">
                            {e.games}g · {e.scorePct}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right: Recent Reference Games */}
                <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3.5">
                  <div className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                    {isNl ? 'Recente Referentiepartijen' : 'Recent Reference Games'}
                  </div>
                  <div className="max-h-[410px] space-y-1.5 overflow-y-auto pr-1">
                    {profile.recentGames.map((g) => (
                      <div
                        key={g.id}
                        className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-app)] p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-[var(--sh-text-primary)]">
                            {g.white} {g.whiteElo ? `(${g.whiteElo})` : ''} – {g.black}{' '}
                            {g.blackElo ? `(${g.blackElo})` : ''}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-[var(--sh-accent-text)]">
                            {g.result}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[10.5px] text-[var(--sh-text-muted)]">
                          {g.eco ? `${g.eco} · ` : ''}
                          {g.event || 'Tournament'} {g.date ? `(${g.date})` : ''}
                        </div>
                        <div className="mt-2 flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="xs"
                            onClick={() => {
                              onLoadGameById(g.id);
                              onClose();
                            }}
                          >
                            <Microscope className="h-3 w-3 text-[var(--sh-accent-text)]" />
                            <span>{isNl ? 'Analyseer' : 'Analyze'}</span>
                          </Button>
                          <Button
                            variant="secondary"
                            size="xs"
                            statusDot="accent"
                            onClick={() => {
                              onSparGameById(g.id);
                              onClose();
                            }}
                          >
                            <Swords className="h-3 w-3" />
                            <span>{isNl ? 'Speel & Spar' : 'Spar'}</span>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
  );

  if (embedded) return innerPanel;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      {innerPanel}
    </div>
  );
};
