import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Globe,
  Lightbulb,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  HELP_MANUAL_CHAPTERS,
  type HelpAudience,
  type HelpChapter,
  type HelpChapterGroup,
} from '../core/helpContent';
import { t } from '../core/i18n';
import type { LanguageId } from '../types/chess';
import { HelpDiagram } from './HelpDiagrams';

interface HelpManualModalProps {
  lang: LanguageId;
  onChangeLanguage: (lang: LanguageId) => void;
  onClose: () => void;
}

const GROUP_ORDER: HelpChapterGroup[] = [
  'start',
  'workbench',
  'analysis',
  'prep',
  'play',
  'system',
];

const GROUP_LABELS: Record<LanguageId, Record<HelpChapterGroup, string>> = {
  en: {
    start: 'Getting Started',
    workbench: 'Workbench & Board',
    analysis: 'Analysis & Engines',
    prep: 'Prep & Training',
    play: 'Play & Live',
    system: 'System & Reference',
  },
  nl: {
    start: 'Aan de slag',
    workbench: 'Werkbank & Bord',
    analysis: 'Analyse & Engines',
    prep: 'Prep & Training',
    play: 'Spelen & Live',
    system: 'Systeem & Referentie',
  },
};

const AUDIENCE_LABELS: Record<LanguageId, Record<HelpAudience, string>> = {
  en: {
    all: 'All Levels',
    beginner: 'Basics',
    advanced: 'Advanced',
    technical: 'Technical',
  },
  nl: {
    all: 'Alle Niveaus',
    beginner: 'Basis',
    advanced: 'Gevorderd',
    technical: 'Technisch',
  },
};

function matchesQuery(ch: HelpChapter, q: string): boolean {
  if (!q) return true;
  if (ch.title.toLowerCase().includes(q) || ch.subtitle.toLowerCase().includes(q)) return true;
  return ch.blocks.some((b) => {
    if (b.heading.toLowerCase().includes(q)) return true;
    if (b.paragraphs?.some((p) => p.toLowerCase().includes(q))) return true;
    if (b.bullets?.some((item) => item.lead.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q))) {
      return true;
    }
    if (
      b.controls?.some(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          (c.shortcut?.toLowerCase().includes(q) ?? false) ||
          (c.defaultRange?.toLowerCase().includes(q) ?? false) ||
          (c.bestPractice?.toLowerCase().includes(q) ?? false)
      )
    ) {
      return true;
    }
    if (b.steps?.some((s) => s.title.toLowerCase().includes(q) || s.detail.toLowerCase().includes(q))) {
      return true;
    }
    if (b.code?.title.toLowerCase().includes(q) || b.code?.snippet.toLowerCase().includes(q)) {
      return true;
    }
    if (b.tip?.toLowerCase().includes(q)) return true;
    if (b.warning?.toLowerCase().includes(q)) return true;
    if (b.technicalNote?.toLowerCase().includes(q)) return true;
    if (b.table?.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(q)))) return true;
    return false;
  });
}

export const HelpManualModal: React.FC<HelpManualModalProps> = ({
  lang,
  onChangeLanguage,
  onClose,
}) => {
  const isNl = lang === 'nl';
  const chapters = HELP_MANUAL_CHAPTERS[lang];
  const [selectedId, setSelectedId] = useState<string>(chapters[0].id);
  const [query, setQuery] = useState('');
  const [audience, setAudience] = useState<HelpAudience>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    articleRef.current?.scrollTo({ top: 0 });
  }, [selectedId, lang]);

  const totalControls = useMemo(
    () =>
      chapters.reduce(
        (sum, ch) => sum + ch.blocks.reduce((bSum, b) => bSum + (b.controls?.length ?? 0), 0),
        0
      ),
    [chapters]
  );

  const filteredChapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chapters.filter((ch) => {
      const hasAudienceMatch =
        audience === 'all' ||
        ch.blocks.some((b) => (b.audience ?? 'beginner') === audience);
      return hasAudienceMatch && matchesQuery(ch, q);
    });
  }, [chapters, query, audience]);

  const activeChapter =
    filteredChapters.find((c) => c.id === selectedId) ?? filteredChapters[0] ?? null;

  const visibleBlocks = useMemo(() => {
    if (!activeChapter) return [];
    if (audience === 'all') return activeChapter.blocks;
    const filtered = activeChapter.blocks.filter((b) => (b.audience ?? 'beginner') === audience);
    return filtered.length > 0 ? filtered : activeChapter.blocks;
  }, [activeChapter, audience]);

  const handleCopySnippet = async (key: string, snippet: string) => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const scrollToSection = (sectionId: string) => {
    const el = articleRef.current?.querySelector(`[data-help-section="${sectionId}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'helpTitle')}
        data-testid="help-manual-modal"
        className="flex h-[89vh] w-full max-w-[1260px] flex-col overflow-hidden rounded-[6px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-[0_24px_72px_rgba(0,0,0,0.78)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-sh-accent-text" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold tracking-wide text-[var(--sh-text-primary)]">
                  {t(lang, 'helpTitle')}
                </h2>
                <span className="rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-sh-accent-text">
                  {chapters.length} {isNl ? 'hoofdstukken' : 'chapters'} · {totalControls}+ {isNl ? 'velden/knoppen' : 'controls'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--sh-text-muted)]">{t(lang, 'helpSubtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Inline Language Switcher */}
            <div className="flex items-center gap-0.5 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-0.5 text-[11px]">
              <Globe className="mr-0.5 ml-1.5 h-3.5 w-3.5 text-[var(--sh-text-muted)]" />
              <button
                type="button"
                data-testid="help-lang-en"
                onClick={() => onChangeLanguage('en')}
                className={`rounded-[2px] border px-2 py-0.5 font-medium transition ${
                  lang === 'en'
                    ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] shadow-sm'
                    : 'border-transparent text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                data-testid="help-lang-nl"
                onClick={() => onChangeLanguage('nl')}
                className={`rounded-[2px] border px-2 py-0.5 font-medium transition ${
                  lang === 'nl'
                    ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] shadow-sm'
                    : 'border-transparent text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                Nederlands
              </button>
            </div>

            <button
              type="button"
              aria-label={t(lang, 'close')}
              onClick={onClose}
              className="rounded p-1.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search + Audience Level Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-5 py-2.5">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-2 left-3 h-3.5 w-3.5 text-sh-accent-text" />
            <input
              type="text"
              data-testid="help-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'searchHelpPlaceholder')}
              className="w-full rounded-[4px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-input)] py-1.5 pr-3 pl-9 text-xs text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-[var(--sh-accent-text)] focus:outline-none"
            />
          </div>

          <div
            role="tablist"
            aria-label={isNl ? 'Niveaufilter' : 'Audience level filter'}
            className="flex shrink-0 items-center gap-0.5 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-0.5 text-[11px]"
          >
            {(['all', 'beginner', 'advanced', 'technical'] as const).map((lvl) => {
              const active = audience === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`help-audience-${lvl}`}
                  onClick={() => setAudience(lvl)}
                  className={`rounded-[2px] border px-2.5 py-1 font-medium transition ${
                    active
                      ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                      : 'border-transparent text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                  }`}
                >
                  {AUDIENCE_LABELS[lang][lvl]}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3-Column Technical Manual Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[276px_1fr] xl:grid-cols-[276px_1fr_205px]">
          {/* Left Chapter Sidebar (Grouped) */}
          <aside className="overflow-y-auto border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2.5 md:border-r md:border-b-0">
            <div className="space-y-3">
              {GROUP_ORDER.map((groupKey) => {
                const groupChapters = filteredChapters.filter((c) => c.group === groupKey);
                if (groupChapters.length === 0) return null;
                return (
                  <div key={groupKey} className="space-y-1">
                    <div className="px-2.5 text-[9.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
                      {GROUP_LABELS[lang][groupKey]}
                    </div>
                    {groupChapters.map((ch) => {
                      const active = activeChapter?.id === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setSelectedId(ch.id)}
                          className={`flex w-full items-start justify-between gap-1.5 rounded-[4px] border px-2.5 py-1.5 text-left text-[11px] leading-snug transition ${
                            active
                              ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] font-semibold text-sh-accent-text'
                              : 'border-transparent text-[var(--sh-text-secondary)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
                          }`}
                        >
                          <span className="min-w-0 flex-1 break-words">{ch.title}</span>
                          {ch.badge && (
                            <span className="mt-0.5 shrink-0 rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-1 py-0.2 font-mono text-[8.5px] text-[var(--sh-text-muted)]">
                              {ch.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Center Chapter Reader */}
          <article ref={articleRef} className="min-w-0 overflow-y-auto bg-[var(--sh-bg-panel)] p-5 md:p-6">
            {!activeChapter ? (
              <div className="py-12 text-center text-xs text-[var(--sh-text-muted)]">
                {t(lang, 'noCommandsFound')}
              </div>
            ) : (
              <div className="mx-auto max-w-[780px] space-y-7">
                <div className="border-b border-[var(--sh-border-subtle)] pb-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wider text-sh-accent-text uppercase">
                      {GROUP_LABELS[lang][activeChapter.group]}
                    </span>
                    {activeChapter.badge && (
                      <span className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--sh-text-secondary)]">
                        {activeChapter.badge}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 font-display text-2xl font-semibold tracking-wide text-[var(--sh-text-primary)]">
                    {activeChapter.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--sh-text-muted)]">
                    {activeChapter.subtitle}
                  </p>
                </div>

                {visibleBlocks.map((block, idx) => {
                  const sectionKey = `${activeChapter.id}-${idx}`;
                  const blockAudience = block.audience ?? 'beginner';
                  return (
                    <section key={sectionKey} data-help-section={sectionKey} className="space-y-3 scroll-mt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sh-border-subtle)]/60 pb-1.5">
                        <h4 className="text-[11.5px] font-semibold tracking-wider text-sh-accent-text uppercase">
                          {block.heading}
                        </h4>
                        <span className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--sh-text-muted)] uppercase">
                          {AUDIENCE_LABELS[lang][blockAudience]}
                        </span>
                      </div>

                      {block.paragraphs?.map((para, pIdx) => (
                        <p key={pIdx} className="text-[13px] leading-relaxed text-[var(--sh-text-secondary)]">
                          {para}
                        </p>
                      ))}

                      {/* Theme-Aware Vector Diagram */}
                      {block.diagram && (
                        <figure className="overflow-hidden rounded-[6px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3">
                          <HelpDiagram id={block.diagram.id} lang={lang} />
                          <figcaption className="mt-2 border-t border-[var(--sh-border-subtle)] pt-1.5 text-[10.5px] text-[var(--sh-text-muted)]">
                            {block.diagram.caption}
                          </figcaption>
                        </figure>
                      )}

                      {/* Exhaustive Button & Field Reference Table */}
                      {block.controls && block.controls.length > 0 && (
                        <div className="overflow-x-auto rounded-[6px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]">
                          <table className="w-full text-left text-[11.5px]">
                            <thead className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[10px] tracking-wide text-sh-accent-text uppercase">
                              <tr>
                                <th className="w-[26%] px-3 py-2 font-semibold">
                                  {isNl ? 'Knop / Veld' : 'Control / Field'}
                                </th>
                                <th className="w-[18%] px-3 py-2 font-semibold">
                                  {isNl ? 'Toets / Bereik' : 'Key / Range'}
                                </th>
                                <th className="px-3 py-2 font-semibold">
                                  {isNl ? 'Werking & Beste Gebruik' : 'Behavior & Best Practice'}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--sh-border-subtle)]">
                              {block.controls.map((ctrl, cIdx) => (
                                <tr key={cIdx} className="align-top hover:bg-[var(--sh-bg-elevated)]/60">
                                  <td className="px-3 py-2 font-semibold text-[var(--sh-text-primary)]">
                                    {ctrl.name}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[10.5px] text-[var(--sh-text-muted)]">
                                    {ctrl.shortcut && (
                                      <div className="mb-0.5 inline-block rounded-[2px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--sh-text-primary)]">
                                        {ctrl.shortcut}
                                      </div>
                                    )}
                                    {ctrl.defaultRange && <div>{ctrl.defaultRange}</div>}
                                    {!ctrl.shortcut && !ctrl.defaultRange && <span>—</span>}
                                  </td>
                                  <td className="space-y-1 px-3 py-2 leading-relaxed text-[var(--sh-text-secondary)]">
                                    <div>{ctrl.description}</div>
                                    {ctrl.bestPractice && (
                                      <div className="text-[10.5px] text-sh-accent-text">
                                        <strong>{isNl ? 'Advies: ' : 'Best practice: '}</strong>
                                        {ctrl.bestPractice}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* Numbered Workflow Steps */}
                      {block.steps && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {block.steps.map((st, sIdx) => (
                            <div
                              key={sIdx}
                              className="rounded-[5px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-2.5 text-[11.5px]"
                            >
                              <div className="flex items-center justify-between gap-2 font-semibold text-[var(--sh-text-primary)]">
                                <span>{st.title}</span>
                                {st.shortcut && (
                                  <kbd className="rounded-[2px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-1.5 py-0.5 font-mono text-[9.5px] text-sh-accent-text">
                                    {st.shortcut}
                                  </kbd>
                                )}
                              </div>
                              <p className="mt-1 leading-relaxed text-[var(--sh-text-secondary)]">
                                {st.detail}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {block.bullets && (
                        <ul className="space-y-2 pt-0.5">
                          {block.bullets.map((b, bIdx) => (
                            <li
                              key={bIdx}
                              className="rounded-[5px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[var(--sh-text-secondary)]"
                            >
                              <strong className="font-semibold text-[var(--sh-text-primary)]">{b.lead}: </strong>
                              <span>{b.detail}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {block.table && (
                        <div className="overflow-x-auto rounded-[6px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[10.5px] text-sh-accent-text uppercase">
                              <tr>
                                {block.table.headers.map((h, hIdx) => (
                                  <th key={hIdx} className="px-3.5 py-2 font-semibold">
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--sh-border-subtle)]">
                              {block.table.rows.map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-[var(--sh-bg-elevated)]/60">
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className={`px-3.5 py-2 ${
                                        cIdx === 0
                                          ? 'w-52 font-mono text-[11px] font-semibold text-[var(--sh-text-primary)]'
                                          : 'text-[var(--sh-text-secondary)]'
                                      }`}
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* Code / PGN / JSON Snippet */}
                      {block.code && (
                        <div className="overflow-hidden rounded-[6px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]">
                          <div className="flex items-center justify-between border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-3 py-1.5 text-[10.5px]">
                            <span className="font-medium text-[var(--sh-text-primary)]">
                              {block.code.title}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySnippet(sectionKey, block.code!.snippet)}
                              className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-2 py-0.5 text-[10px] text-[var(--sh-text-secondary)] hover:text-[var(--sh-text-primary)]"
                            >
                              {copiedKey === sectionKey ? (
                                <>
                                  <Check className="h-3 w-3 text-sh-accent-text" />
                                  <span>{isNl ? 'Gekopieerd' : 'Copied'}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>{isNl ? 'Kopieer' : 'Copy'}</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-[var(--sh-text-secondary)]">
                            {block.code.snippet}
                          </pre>
                        </div>
                      )}

                      {block.tip && (
                        <div className="flex items-start gap-2.5 rounded-[5px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--sh-text-primary)]">
                          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-sh-accent-text" />
                          <span>{block.tip}</span>
                        </div>
                      )}

                      {block.warning && (
                        <div className="flex items-start gap-2.5 rounded-[5px] border border-[var(--sh-status-warning-border)] bg-[var(--sh-status-warning-bg)] px-3.5 py-2.5 text-xs text-[var(--sh-status-warning)]">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{block.warning}</span>
                        </div>
                      )}

                      {block.technicalNote && (
                        <div className="flex items-start gap-2.5 rounded-[5px] border border-[var(--sh-status-info-border)] bg-[var(--sh-status-info-bg)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[var(--sh-status-info)]">
                          <Terminal className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            <strong>{isNl ? 'Technisch: ' : 'Technical: '}</strong>
                            {block.technicalNote}
                          </span>
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </article>

          {/* Right Sticky "On This Page" Mini-TOC */}
          <aside className="hidden overflow-y-auto border-l border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3 xl:flex xl:flex-col">
            <div className="mb-2 text-[9.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
              {isNl ? 'Op deze pagina' : 'On this page'}
            </div>
            <div className="space-y-1">
              {visibleBlocks.map((block, idx) => {
                const sectionKey = `${activeChapter?.id}-${idx}`;
                return (
                  <button
                    key={sectionKey}
                    type="button"
                    onClick={() => scrollToSection(sectionKey)}
                    className="w-full rounded-[3px] px-2 py-1 text-left text-[11px] leading-snug text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-sh-accent-text"
                  >
                    {block.heading}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
