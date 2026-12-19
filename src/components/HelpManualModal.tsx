import { BookOpen, Globe, Lightbulb, Search, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HELP_MANUAL_CHAPTERS } from '../core/helpContent';
import { t } from '../core/i18n';
import type { LanguageId } from '../types/chess';

interface HelpManualModalProps {
  lang: LanguageId;
  onChangeLanguage: (lang: LanguageId) => void;
  onClose: () => void;
}

export const HelpManualModal: React.FC<HelpManualModalProps> = ({
  lang,
  onChangeLanguage,
  onClose,
}) => {
  const chapters = HELP_MANUAL_CHAPTERS[lang];
  const [selectedId, setSelectedId] = useState<string>(chapters[0].id);
  const [query, setQuery] = useState('');
  const articleRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    articleRef.current?.scrollTo({ top: 0 });
  }, [selectedId, lang]);

  const filteredChapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter((ch) => {
      if (ch.title.toLowerCase().includes(q) || ch.subtitle.toLowerCase().includes(q)) return true;
      return ch.blocks.some((b) => {
        if (b.heading.toLowerCase().includes(q)) return true;
        if (b.paragraphs?.some((p) => p.toLowerCase().includes(q))) return true;
        if (
          b.bullets?.some(
            (item) =>
              item.lead.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q)
          )
        ) {
          return true;
        }
        if (b.tip?.toLowerCase().includes(q)) return true;
        if (b.table?.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(q)))) {
          return true;
        }
        return false;
      });
    });
  }, [chapters, query]);

  const activeChapter =
    filteredChapters.find((c) => c.id === selectedId) ?? filteredChapters[0] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex h-[86vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-[6px] border border-[#3B352F] bg-[#1B1A18] text-[#ECE7DF] shadow-[0_24px_72px_rgba(0,0,0,0.78)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2B28] bg-[#161514] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#C99A5B]" />
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-[#F4EFE6]">
                {t(lang, 'helpTitle')}
              </h2>
              <p className="text-[11px] text-[#8E877E]">{t(lang, 'helpSubtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Inline Language Switcher */}
            <div className="flex items-center gap-1 rounded border border-[#322E2A] bg-[#1E1D1B] p-0.5 text-[11px]">
              <Globe className="ml-1.5 h-3.5 w-3.5 text-[#C99A5B]" />
              <button
                onClick={() => onChangeLanguage('en')}
                className={`rounded px-2 py-0.5 font-medium transition ${
                  lang === 'en'
                    ? 'bg-[#C99A5B] text-[#161514]'
                    : 'text-[#9A938A] hover:text-[#ECE7DF]'
                }`}
              >
                English
              </button>
              <button
                onClick={() => onChangeLanguage('nl')}
                className={`rounded px-2 py-0.5 font-medium transition ${
                  lang === 'nl'
                    ? 'bg-[#C99A5B] text-[#161514]'
                    : 'text-[#9A938A] hover:text-[#ECE7DF]'
                }`}
              >
                Nederlands
              </button>
            </div>

            <button
              onClick={onClose}
              className="rounded p-1.5 text-[#9A938A] hover:bg-[#2A2724] hover:text-[#F4EFE6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="border-b border-[#292622] bg-[#181715] px-5 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-3 h-4 w-4 text-[#C99A5B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'searchHelpPlaceholder')}
              className="w-full rounded-md border border-[#322E2A] bg-[#131211] py-1.5 pr-3 pl-9 text-xs text-[#F4EFE6] placeholder-[#756E65] focus:border-[#C99A5B] focus:outline-none"
            />
          </div>
        </div>

        {/* 2-Column Manual Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[270px_1fr]">
          {/* Chapter Sidebar */}
          <aside className="overflow-y-auto border-b border-[#2C2824] bg-[#171615] p-2.5 md:border-r md:border-b-0">
            <div className="space-y-1">
              {filteredChapters.map((ch) => {
                const active = activeChapter?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    onClick={() => setSelectedId(ch.id)}
                    className={`w-full rounded-md px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'bg-[#2A241C] font-semibold text-[#ECC48B] ring-1 ring-[#C99A5B]/45'
                        : 'text-[#B5AEA4] hover:bg-[#22201D] hover:text-[#F2ECE1]'
                    }`}
                  >
                    {ch.title}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Chapter Reader */}
          <article ref={articleRef} className="overflow-y-auto bg-[#1E1D1B] p-6">
            {!activeChapter ? (
              <div className="py-12 text-center text-xs text-[#8E877E]">
                {t(lang, 'noCommandsFound')}
              </div>
            ) : (
              <div className="mx-auto max-w-2xl space-y-6">
                <div className="border-b border-[#2F2B27] pb-3">
                  <h3 className="font-display text-2xl font-semibold tracking-wide text-[#F5EFE6]">
                    {activeChapter.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#9A938A]">{activeChapter.subtitle}</p>
                </div>

                {activeChapter.blocks.map((block, idx) => (
                  <section key={idx} className="space-y-2.5">
                    <h4 className="text-xs font-semibold tracking-wider text-[#C99A5B] uppercase">
                      {block.heading}
                    </h4>

                    {block.paragraphs?.map((para, pIdx) => (
                      <p key={pIdx} className="text-[13px] leading-relaxed text-[#DDD6CA]">
                        {para}
                      </p>
                    ))}

                    {block.bullets && (
                      <ul className="space-y-2 pt-0.5">
                        {block.bullets.map((b, bIdx) => (
                          <li
                            key={bIdx}
                            className="rounded-md border border-[#2A2723] bg-[#181715] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#CFC8BC]"
                          >
                            <strong className="font-semibold text-[#F4EFE6]">{b.lead}: </strong>
                            <span>{b.detail}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {block.table && (
                      <div className="overflow-hidden rounded-lg border border-[#2E2B27] bg-[#171615]">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#2B2824] bg-[#211F1D] text-[11px] text-[#C99A5B]">
                            <tr>
                              {block.table.headers.map((h, hIdx) => (
                                <th key={hIdx} className="px-3.5 py-2 font-semibold">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#25221E]">
                            {block.table.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-[#201E1C]">
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className={`px-3.5 py-2 ${
                                      cIdx === 0
                                        ? 'w-44 font-mono font-semibold text-[#F2ECE1]'
                                        : 'text-[#CFC8BC]'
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

                    {block.tip && (
                      <div className="flex items-start gap-2.5 rounded-lg border border-[#C99A5B]/40 bg-[#252018] px-3.5 py-2.5 text-xs text-[#EED8B8]">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#C99A5B]" />
                        <span>{block.tip}</span>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </article>
        </div>
      </div>
    </div>
  );
};
