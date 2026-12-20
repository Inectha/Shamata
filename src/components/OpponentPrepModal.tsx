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
import React, { useEffect, useState } from 'react';
import { buildOpponentScoutingMarkdown } from '../core/markdownExport';
import { buildOpponentScoutingPdfHtml } from '../core/pdfExport';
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
}) => {
  const isNl = lang === 'nl';
  const [playerQuery, setPlayerQuery] = useState(initialPlayerName || '');
  const [selectedColor, setSelectedColor] = useState<'all' | 'w' | 'b'>('all');
  const [suggestions, setSuggestions] = useState<
    Array<{ name: string; games: number; maxElo: number }>
  >([]);
  const [profile, setProfile] = useState<OpponentProfileResponse | null>(null);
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
    } finally {
      setLoading(false);
    }
  };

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
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C99A5B]/45 bg-[#262018]">
              <Target className="h-4.5 w-4.5 text-[#C99A5B]" />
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

          <div className="flex flex-wrap items-center gap-2">
            {profile && profile.totalGames > 0 && (
              <>
                <button
                  onClick={() => void handleExportDossier()}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] hover:border-[#C99A5B]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#C99A5B]" />
                  <span>
                    {copiedDossier
                      ? isNl
                        ? 'Dossier gekopieerd!'
                        : 'Dossier copied!'
                      : isNl
                        ? 'Kopieer Dossier'
                        : 'Copy Dossier'}
                  </span>
                </button>
                <button
                  onClick={() => void handleSaveMarkdownDossier()}
                  disabled={savingMd}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] hover:border-[#C99A5B] disabled:opacity-50"
                >
                  {savingMd ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C99A5B]" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-[#C99A5B]" />
                  )}
                  <span>{isNl ? 'Opslaan als .MD' : 'Save .MD'}</span>
                </button>
                {window.shamata?.exportPdf && (
                  <button
                    onClick={() => void handleExportPdfDossier()}
                    disabled={exportingPdf}
                    className="flex items-center gap-1.5 whitespace-nowrap rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] hover:border-[#C99A5B] disabled:opacity-50"
                  >
                    {exportingPdf ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C99A5B]" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5 text-[#C99A5B]" />
                    )}
                    <span>PDF</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    onClose();
                    onOpenHorizonCounterPrep();
                  }}
                  className="flex items-center gap-1.5 rounded bg-[#C99A5B] px-3 py-1.5 text-xs font-semibold text-[#161514] hover:bg-[#D7AA6B]"
                >
                  <Network className="h-3.5 w-3.5" />
                  <span>{isNl ? 'Counter-Prep in Horizon' : 'Counter-Prep in Horizon'}</span>
                </button>
              </>
            )}
            {!embedded && (
              <button
                onClick={onClose}
                className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Search & Color Controls */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-5 py-2.5 text-xs">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#C99A5B]" />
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
                  ? 'Typ achternaam tegenstander (bijv. Carlsen, Topalov, Giri)...'
                  : 'Type opponent surname (e.g. Carlsen, Topalov, Giri)...'
              }
              className="w-full rounded border border-[#34302B] bg-[#141312] py-1.5 pr-3 pl-8 text-xs text-[#ECE7DF] placeholder-[#6A645C] focus:border-[#C99A5B] focus:outline-none"
            />
          </div>

          <div className="flex rounded border border-[#2F2B27] bg-[#141312] p-0.5 text-[11px]">
            {(['all', 'w', 'b'] as const).map((c) => (
              <button
                key={c}
                onClick={() => setSelectedColor(c)}
                className={`rounded px-2.5 py-1 transition ${
                  selectedColor === c
                    ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                    : 'text-[#9A938A] hover:text-[#ECE7DF]'
                }`}
              >
                {c === 'all'
                  ? isNl
                    ? 'Wit & Zwart'
                    : 'Both Colors'
                  : c === 'w'
                    ? isNl
                      ? 'Als Wit'
                      : 'As White'
                    : isNl
                      ? 'Als Zwart'
                      : 'As Black'}
              </button>
            ))}
          </div>

          <button
            onClick={() => void runProfile(playerQuery || suggestions[0]?.name || '', selectedColor)}
            disabled={loading || (!playerQuery.trim() && suggestions.length === 0)}
            className="flex items-center gap-1.5 rounded bg-[#C99A5B] px-3.5 py-1.5 text-xs font-semibold text-[#161514] hover:bg-[#D7AA6B] disabled:opacity-45"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}
            <span>{isNl ? 'Maak Dossier' : 'Build Dossier'}</span>
          </button>
        </div>

        {/* Quick Player Chips from Database */}
        {suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#25221F] bg-[#191816] px-5 py-2 text-[11px]">
            <span className="mr-1 text-[#8E877E]">
              {isNl ? 'Spelers in DB:' : 'Players in DB:'}
            </span>
            {suggestions.slice(0, 10).map((s) => (
              <button
                key={s.name}
                onClick={() => {
                  setPlayerQuery(s.name);
                  void runProfile(s.name, selectedColor);
                }}
                className={`rounded border px-2 py-0.5 transition ${
                  profile?.playerName.toLowerCase() === s.name.toLowerCase()
                    ? 'border-[#C99A5B] bg-[#2A231A] text-[#E8BF84]'
                    : 'border-[#2E2B27] bg-[#1E1D1B] text-[#CFC8BC] hover:border-[#C99A5B]/55'
                }`}
              >
                {s.name}{' '}
                <span className="font-mono text-[10px] opacity-75">
                  ({s.games}g{s.maxElo > 1000 ? ` · ${s.maxElo}` : ''})
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {!profile ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#342F29] p-6 text-center text-xs text-[#8E877E]">
              <Database className="h-7 w-7 text-[#C99A5B]/75" />
              <p className="font-medium text-[#DCD5CA]">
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
            <div className="rounded-lg border border-[#342F29] bg-[#171615] p-8 text-center text-xs text-[#9A938A]">
              {isNl
                ? `Geen partijen gevonden voor "${profile.playerName}" met dit kleurfilter.`
                : `No games found matching "${profile.playerName}" for this color filter.`}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top KPI Summary Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#2F2B27] bg-[#181715] p-3">
                  <div className="text-[10.5px] text-[#8E877E] uppercase">
                    {isNl ? 'Partijen Geanalyseerd' : 'Games Scouted'}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#F4EFE6]">
                    {profile.totalGames.toLocaleString()}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#9A938A]">
                    {isNl ? 'Wit' : 'W'}: {profile.asWhiteGames} · {isNl ? 'Zwart' : 'B'}:{' '}
                    {profile.asBlackGames}
                  </div>
                </div>

                <div className="rounded-lg border border-[#2F2B27] bg-[#181715] p-3">
                  <div className="text-[10.5px] text-[#8E877E] uppercase">
                    {isNl ? 'Resultaat Verdeling' : 'Score Breakdown'}
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[#E8BF84]">
                    +{profile.wins} ={profile.draws} -{profile.losses}
                  </div>
                  <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-[#2A2724]">
                    <div style={{ width: `${profile.winPct}%` }} className="bg-[#7BD39A]" />
                    <div style={{ width: `${profile.drawPct}%` }} className="bg-[#8A8278]" />
                    <div style={{ width: `${profile.lossPct}%` }} className="bg-[#D97870]" />
                  </div>
                </div>

                <div className="rounded-lg border border-[#2F2B27] bg-[#181715] p-3">
                  <div className="text-[10.5px] text-[#8E877E] uppercase">
                    {isNl ? 'Gemiddelde Rating' : 'Average Elo'}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#ECE7DF]">
                    {profile.avgPlayerElo ?? '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#9A938A]">
                    {isNl ? 'Tegen gem.' : 'vs Avg.'} {profile.avgOpponentElo ?? '—'}
                  </div>
                </div>

                <div className="rounded-lg border border-[#2F2B27] bg-[#181715] p-3">
                  <div className="text-[10.5px] text-[#8E877E] uppercase">
                    {isNl ? 'Zwakke Openingen (<=42%)' : 'Target Weaknesses (<=42%)'}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#F09A94]">
                    {profile.ecoStats.filter((e) => e.isVulnerability).length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#9A938A]">
                    {isNl ? 'Lijnen met >=2 partijen' : 'Lines with >=2 games'}
                  </div>
                </div>
              </div>

              {/* 2-Column Details: Left = ECO Repertoire + Position Choices, Right = Reference Games */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
                <div className="space-y-4">
                  {/* Position-Specific Moves by Opponent */}
                  <div className="rounded-lg border border-[#2E2B27] bg-[#181715] p-3.5">
                    <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#C99A5B] uppercase">
                      {isNl
                        ? `Zetten van ${profile.playerName} in de huidige stelling`
                        : `${profile.playerName}'s choices in the current position`}
                    </div>
                    {profile.positionMoves.length === 0 ? (
                      <p className="text-[11px] text-[#8E877E]">
                        {isNl
                          ? 'Deze speler was hier niet aan zet of bereikte deze exacte stelling niet in de database.'
                          : 'This player did not reach this position on the move in your loaded database.'}
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {profile.positionMoves.map((pm) => (
                          <button
                            key={pm.san}
                            onClick={() => {
                              onPlaySanFromPosition(pm.san);
                              onClose();
                            }}
                            className="flex w-full items-center justify-between rounded border border-[#292622] bg-[#141312] px-3 py-1.5 text-left text-xs hover:border-[#C99A5B]"
                          >
                            <span className="font-mono font-bold text-[#F4EFE6]">{pm.san}</span>
                            <span className="font-mono text-[11px] text-[#B5AEA4]">
                              {pm.games}g · +{pm.wins}={pm.draws}-{pm.losses} ({pm.scorePct}%)
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Opening Repertoire Breakdown */}
                  <div className="rounded-lg border border-[#2E2B27] bg-[#181715] p-3.5">
                    <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                      {isNl ? 'Openingsrepertoire (ECO)' : 'Opening Repertoire (ECO)'}
                    </div>
                    <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
                      {profile.ecoStats.map((e) => (
                        <div
                          key={`${e.color}_${e.eco}`}
                          className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs ${
                            e.isVulnerability
                              ? 'border-[#5E2E2B] bg-[#241615]'
                              : 'border-[#272420] bg-[#141312]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                e.color === 'w' ? 'bg-[#F2ECE1]' : 'border border-[#8E877E] bg-[#262320]'
                              }`}
                            />
                            <span className="font-mono text-[11px] font-semibold text-[#C99A5B]">
                              {e.eco}
                            </span>
                            <span className="truncate text-[#DDD6CA]">{e.opening}</span>
                            {e.isVulnerability && (
                              <span
                                title={isNl ? 'Zwakkere score (doelwit!)' : 'Target vulnerability'}
                                className="flex items-center gap-0.5 rounded bg-[#42201E] px-1 py-0.5 text-[9.5px] font-semibold text-[#F4A79F]"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                <span>{e.scorePct}%</span>
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-[#9A938A]">
                            {e.games}g · {e.scorePct}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right: Recent Reference Games */}
                <div className="rounded-lg border border-[#2E2B27] bg-[#181715] p-3.5">
                  <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#9A938A] uppercase">
                    {isNl ? 'Recente Referentiepartijen' : 'Recent Reference Games'}
                  </div>
                  <div className="max-h-[410px] space-y-1.5 overflow-y-auto pr-1">
                    {profile.recentGames.map((g) => (
                      <div
                        key={g.id}
                        className="rounded border border-[#292622] bg-[#141312] p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-[#ECE7DF]">
                            {g.white} {g.whiteElo ? `(${g.whiteElo})` : ''} – {g.black}{' '}
                            {g.blackElo ? `(${g.blackElo})` : ''}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-[#C99A5B]">
                            {g.result}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[10.5px] text-[#8E877E]">
                          {g.eco ? `${g.eco} · ` : ''}
                          {g.event || 'Tournament'} {g.date ? `(${g.date})` : ''}
                        </div>
                        <div className="mt-2 flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              onLoadGameById(g.id);
                              onClose();
                            }}
                            className="flex items-center gap-1 rounded border border-[#38332D] bg-[#211E1B] px-2 py-0.5 text-[10.5px] text-[#ECE7DF] hover:border-[#C99A5B]"
                          >
                            <Microscope className="h-3 w-3 text-[#C99A5B]" />
                            <span>{isNl ? 'Analyseer' : 'Analyze'}</span>
                          </button>
                          <button
                            onClick={() => {
                              onSparGameById(g.id);
                              onClose();
                            }}
                            className="flex items-center gap-1 rounded border border-[#C99A5B]/45 bg-[#2A231A] px-2 py-0.5 text-[10.5px] text-[#E8BF84] hover:bg-[#352C20]"
                          >
                            <Swords className="h-3 w-3" />
                            <span>{isNl ? 'Speel & Spar' : 'Spar'}</span>
                          </button>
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
