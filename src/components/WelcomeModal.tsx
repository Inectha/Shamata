import {
  Check,
  Database,
  FileText,
  Globe,
  RefreshCw,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { FideTitleId, LanguageId, UiThemeId, UserPlayerProfile } from '../types/chess';

interface WelcomeModalProps {
  open: boolean;
  lang: LanguageId;
  uiTheme: UiThemeId;
  appVersion: string;
  profile: UserPlayerProfile;
  onChangeLanguage: (lang: LanguageId) => void;
  onChangeUiTheme: (theme: UiThemeId) => void;
  onSaveProfile: (next: UserPlayerProfile) => void;
  onClose: () => void;
}

const FIDE_TITLES: FideTitleId[] = ['', 'GM', 'IM', 'FM', 'CM', 'WGM', 'WIM', 'WFM', 'WCM'];

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  open,
  lang,
  uiTheme,
  appVersion,
  profile,
  onChangeLanguage,
  onChangeUiTheme,
  onSaveProfile,
  onClose,
}) => {
  const isNl = lang === 'nl';
  const [draft, setDraft] = useState<UserPlayerProfile>(profile);

  useEffect(() => {
    if (open) {
      setDraft(profile);
    }
  }, [open, profile]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      ...draft,
      playerName: draft.playerName.trim(),
      elo: draft.elo.replace(/[^\d]/g, '').slice(0, 4),
      defaultSite: draft.defaultSite.trim(),
      club: draft.club.trim(),
      completedOnboarding: true,
      lastSeenVersion: appVersion,
    });
  };

  const handleSkip = () => {
    onSaveProfile({
      ...profile,
      completedOnboarding: true,
      lastSeenVersion: appVersion,
    });
  };

  const highlights = isNl
    ? [
        {
          icon: Sparkles,
          title: '4-Pijler Werkbank & Shamata Studio',
          desc: 'Analyse, Voorbereiding, Arena en Live & Bot met gebundelde Shamata NNUE 0.2.1, ObjWDL vs. HumanWDL, "Waarom niet X?"-pijlen en Focus-modus (F11).',
        },
        {
          icon: Database,
          title: 'FSRS-6 Repertoire, 360-Drill & Stijlrapport',
          desc: 'FSRS-6 openingstraining met doelretentie, spoilervrije "Eerst Jouw Plan"-oefeningen, 360 Beslisdrill en offline SHDB v3 Stijl- & Foutenrapport.',
        },
        {
          icon: FileText,
          title: 'Fysieke E-Board Studio & Redactionele FAN-PDF',
          desc: 'E-Board Simulator, DGT LiveChess & Chessnut WebHID met OTB FIDE-opname en stembegeleiding, plus 2-koloms FAN A4-PDF dossiers.',
        },
        {
          icon: RefreshCw,
          title: 'Lichess Bot Studio, Engine Match & Auto-Updater',
          desc: 'Versleutelde Lichess BOT-werkruimte met Auto-Match, Pentanomial SPRT engine-toernooien, Adaptieve Elo en stille Windows-updates.',
        },
      ]
    : [
        {
          icon: Sparkles,
          title: '4-Pillar Workbench & Shamata Studio',
          desc: 'Analysis, Prep, Arena, and Live & Bot powered by bundled Shamata NNUE 0.2.1, Objective vs. Human WDL, "Why not X?" arrows, and Focus mode (F11).',
        },
        {
          icon: Database,
          title: 'FSRS-6 Repertoire, 360 Drill & Style Report',
          desc: '21-parameter FSRS-6 spaced repetition, spoiler-free First Your Plan training, 360 Decision Drills, and offline SHDB v3 Style & Error Reports.',
        },
        {
          icon: FileText,
          title: 'E-Board Studio & Editorial FAN A4-PDF',
          desc: 'Interactive E-Board Simulator, DGT LiveChess & Chessnut WebHID with OTB FIDE mode and EN/NL speech, plus 2-column FAN A4-PDF dossiers.',
        },
        {
          icon: RefreshCw,
          title: 'Lichess Bot Studio, SPRT Arena & Auto-Updater',
          desc: 'Encrypted Lichess Bot Cockpit with Auto-Match, Pentanomial SPRT Engine Matches, Adaptive Player Elo, and silent Windows updates.',
        },
      ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to Shamata"
        className="grid max-h-[92vh] w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-primary)] shadow-[0_24px_64px_rgba(0,0,0,0.65)] md:grid-cols-[1.05fr_1fr]"
      >
        {/* Left Hero Column: Logo + Latest Release Info */}
        <div className="relative flex flex-col justify-between border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-6 md:border-r md:border-b-0">
          <div>
            <div className="flex items-center gap-3.5">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[18px] border border-[#C99A5B]/55 shadow-[0_8px_24px_rgba(201,154,91,0.2)]">
                <img
                  src="./shamata-logo.png"
                  alt="Shamata Logo"
                  className="block h-full w-full scale-[1.06] object-cover"
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-2xl font-bold tracking-wide text-[var(--sh-text-primary)]">
                    SHAMATA
                  </h2>
                  <span className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--sh-text-secondary)]">
                    v{appVersion}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--sh-text-muted)]">
                  {isNl
                    ? 'Grandmaster Schaakanalyse & Voorbereidingsstudio'
                    : 'Grandmaster Chess Analysis & Preparation Studio'}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-2.5 text-[10.5px] font-semibold tracking-wider text-sh-accent-text uppercase">
                {isNl ? `Nieuw in v${appVersion}` : `What’s New in v${appVersion}`}
              </div>
              <div className="space-y-2.5">
                {highlights.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-2.5 rounded-xl border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-2.5"
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-sh-accent-text" />
                      <div>
                        <div className="text-xs font-semibold text-[var(--sh-text-primary)]">{item.title}</div>
                        <div className="mt-0.5 text-[11px] leading-snug text-[var(--sh-text-muted)]">
                          {item.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sh-border-subtle)] pt-3 text-[11px] text-[var(--sh-text-muted)]">
            <div className="flex items-center gap-0.5 rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-0.5">
              <Globe className="ml-1 mr-0.5 h-3.5 w-3.5 text-[var(--sh-text-muted)]" />
              <button
                type="button"
                aria-pressed={lang === 'en'}
                onClick={() => onChangeLanguage('en')}
                className={`rounded-[2px] border px-2 py-0.5 font-medium transition ${
                  lang === 'en'
                    ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.16)]'
                    : 'border-transparent text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                aria-pressed={lang === 'nl'}
                onClick={() => onChangeLanguage('nl')}
                className={`rounded-[2px] border px-2 py-0.5 font-medium transition ${
                  lang === 'nl'
                    ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.16)]'
                    : 'border-transparent text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                NL
              </button>
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'dark' as const, label: isNl ? 'Donker' : 'Dark' },
                  { id: 'dark_cool' as const, label: 'Midnight' },
                  { id: 'light' as const, label: isNl ? 'Licht' : 'Light' },
                  { id: 'light_cool' as const, label: 'Porcelain' },
                ] as const
              ).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => onChangeUiTheme(th.id)}
                  className={`rounded px-1.5 py-0.5 text-[10.5px] transition ${
                    uiTheme === th.id
                      ? 'border border-sh-accent bg-[var(--sh-bg-elevated)] font-semibold text-[#EBC288]'
                      : 'border border-transparent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Player Profile Form */}
        <form onSubmit={handleSubmit} className="flex flex-col justify-between overflow-y-auto p-6">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-sh-accent-text" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--sh-text-primary)]">
                    {isNl ? 'Spelersprofiel & PGN-gegevens' : 'Player Profile & PGN Defaults'}
                  </h3>
                  <p className="text-[11px] text-[var(--sh-text-muted)]">
                    {isNl
                      ? 'Wordt automatisch gebruikt bij het opslaan van partijen en sparren.'
                      : 'Automatically fills your player metadata when saving games & sparring.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={isNl ? 'Sluiten' : 'Close'}
                className="rounded p-1 text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-[var(--sh-text-secondary)]">
                  {isNl ? 'Naam speler (Achternaam, Voornaam)' : 'Player Name (Last, First)'}
                </span>
                <input
                  type="text"
                  value={draft.playerName}
                  onChange={(e) => setDraft({ ...draft, playerName: e.target.value })}
                  placeholder={isNl ? 'bijv. Jansen, Jan' : 'e.g. Smith, Alex'}
                  className="w-full rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-3 py-2 text-xs text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-sh-accent focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-[var(--sh-text-secondary)]">Elo Rating</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={draft.elo}
                    onChange={(e) =>
                      setDraft({ ...draft, elo: e.target.value.replace(/[^\d]/g, '').slice(0, 4) })
                    }
                    placeholder={isNl ? 'bijv. 1950' : 'e.g. 1950'}
                    className="w-full rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-3 py-2 font-mono text-xs text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-sh-accent focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-[var(--sh-text-secondary)]">
                    {isNl ? 'FIDE-titel (optioneel)' : 'FIDE Title (optional)'}
                  </span>
                  <select
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value as FideTitleId })}
                    className="w-full rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-3 py-2 text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                  >
                    {FIDE_TITLES.map((title) => (
                      <option key={title || 'none'} value={title}>
                        {title || (isNl ? 'Geen titel' : 'None')}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-[var(--sh-text-secondary)]">
                  {isNl ? 'Standaard plaats / Site' : 'Default Site / City'}
                </span>
                <input
                  type="text"
                  value={draft.defaultSite}
                  onChange={(e) => setDraft({ ...draft, defaultSite: e.target.value })}
                  placeholder={isNl ? 'bijv. Amsterdam, NL' : 'e.g. Amsterdam, NL'}
                  className="w-full rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-3 py-2 text-xs text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-sh-accent focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-[var(--sh-text-secondary)]">
                  {isNl ? 'Schaakclub / Federatie (optioneel)' : 'Club / Federation (optional)'}
                </span>
                <input
                  type="text"
                  value={draft.club}
                  onChange={(e) => setDraft({ ...draft, club: e.target.value })}
                  placeholder={isNl ? 'bijv. SV Amsterdam / KNSB' : 'e.g. Local Chess Club'}
                  className="w-full rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-3 py-2 text-xs text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-sh-accent focus:outline-none"
                />
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-2.5 text-[11px] text-[var(--sh-text-secondary)]">
                <input
                  type="checkbox"
                  checked={draft.autoApplyToPgn}
                  onChange={(e) => setDraft({ ...draft, autoApplyToPgn: e.target.checked })}
                  className="mt-0.5 accent-[#C99A5B]"
                />
                <span>
                  {isNl
                    ? 'Gebruik deze gegevens automatisch in nieuwe partijen, Spar-sessies en PGN-exports.'
                    : 'Automatically apply these defaults to new games, Spar sessions, and PGN exports.'}
                </span>
              </label>
            </div>
          </div>

          <div className="mt-6 space-y-2.5 border-t border-[var(--sh-border-subtle)] pt-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSkip}
                className="rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
              >
                {profile.completedOnboarding
                  ? isNl
                    ? 'Annuleren'
                    : 'Cancel'
                  : isNl
                    ? 'Later invullen'
                    : 'Skip for now'}
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 rounded-[2px] border border-[#8A6D46]/65 bg-[#C99A5B]/22 px-4 py-2 text-xs font-semibold text-[var(--sh-text-primary)] transition hover:border-[#8A6D46] hover:bg-[#C99A5B]/32"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{isNl ? 'Opslaan & Starten' : 'Save & Start Studio'}</span>
              </button>
            </div>
            <p className="text-center text-[10.5px] text-[var(--sh-text-muted)]">
              {isNl
                ? 'Altijd later te wijzigen via Bestand → Spelersprofiel & Welkomstscherm.'
                : 'Always editable later via File → Player Profile & Welcome...'}
            </p>
          </div>
        </form>
      </div>
    </div>
  );
};
