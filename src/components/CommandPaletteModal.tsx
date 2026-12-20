import { Search } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../core/i18n';
import type { LanguageId } from '../types/chess';

export interface StudioCommand {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  keywords?: string;
  action: () => void;
}

interface CommandPaletteModalProps {
  lang: LanguageId;
  commands: StudioCommand[];
  onClose: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  lang,
  commands,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.keywords ?? '').toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  const activeIdx = selectedIdx >= 0 && selectedIdx < filtered.length ? selectedIdx : 0;

  useEffect(() => {
    const el = optionRefs.current[activeIdx];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIdx]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) =>
        filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && (filtered[activeIdx] ?? filtered[0])) {
      e.preventDefault();
      const cmd = filtered[activeIdx] ?? filtered[0];
      onClose();
      cmd.action();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-[12vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-[4px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--sh-text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'commandPalettePlaceholder')}
            aria-autocomplete="list"
            aria-controls="command-palette-listbox"
            aria-activedescendant={
              filtered[selectedIdx] ? `cmd-opt-${filtered[selectedIdx].id}` : undefined
            }
            style={{ boxShadow: 'none' }}
            className="w-full border-0 bg-transparent text-sm text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] outline-none focus:outline-none focus:ring-0"
          />
          <kbd className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sh-text-muted)]">
            Esc
          </kbd>
        </div>

        <div
          id="command-palette-listbox"
          role="listbox"
          aria-label="Commands"
          className="max-h-80 overflow-y-auto p-1.5"
        >
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--sh-text-muted)]">
              {t(lang, 'noCommandsFound')}
            </div>
          ) : (
            filtered.map((cmd, idx) => (
              <button
                key={cmd.id}
                id={`cmd-opt-${cmd.id}`}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                role="option"
                aria-selected={idx === selectedIdx}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => {
                  onClose();
                  cmd.action();
                }}
                className={`flex w-full items-center justify-between rounded-[2px] border-l-2 px-3 py-2 text-left text-xs transition ${
                  idx === selectedIdx
                    ? 'border-l-[var(--sh-accent-text,#9A6C2B)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                    : 'border-l-transparent text-[var(--sh-text-secondary)] hover:bg-[var(--sh-bg-elevated)]/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[var(--sh-text-muted)]">
                    {cmd.category}
                  </span>
                  <span>{cmd.label}</span>
                </div>
                {cmd.shortcut && (
                  <kbd className="rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sh-text-muted)]">
                    {cmd.shortcut}
                  </kbd>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
