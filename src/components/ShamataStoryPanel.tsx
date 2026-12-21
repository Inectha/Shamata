import { AlertTriangle, BookOpenText, CheckCircle2, Cpu, Sparkles } from 'lucide-react';
import React, { useMemo } from 'react';
import { computeEngineDisagreement } from '../core/gmMetrics';
import { isShamataEngineConfig } from '../core/shamataProfiles';
import { buildShamataMoveStory } from '../core/shamataStory';
import type { EngineConfig, EngineLiveState, LanguageId } from '../types/chess';

export interface ShamataStoryPanelProps {
  lang: LanguageId;
  fen: string;
  engineConfigs: EngineConfig[];
  engineStates: EngineLiveState[];
  onPlayUciMove?: (uci: string) => void;
}

export const ShamataStoryPanel: React.FC<ShamataStoryPanelProps> = ({
  lang,
  fen,
  engineConfigs,
  engineStates,
  onPlayUciMove,
}) => {
  const isNl = lang === 'nl';

  const shamataState = useMemo(() => {
    const cfg = engineConfigs.find((c) => isShamataEngineConfig(c));
    if (!cfg) return null;
    return engineStates.find((s) => s.engineId === cfg.id) ?? null;
  }, [engineConfigs, engineStates]);

  const disagreement = useMemo(() => {
    const enabledIds = new Set(engineConfigs.filter((c) => c.enabled).map((c) => c.id));
    return computeEngineDisagreement(
      engineStates.filter((s) => enabledIds.has(s.engineId) && s.fen === fen),
      lang
    );
  }, [engineConfigs, engineStates, fen, lang]);

  const report = shamataState?.studioReport ?? null;
  const story = useMemo(
    () => (report ? buildShamataMoveStory(report, fen, lang, shamataState?.lines) : null),
    [report, fen, lang, shamataState?.lines]
  );

  if (!story) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-[var(--sh-bg-panel)] p-6 text-center text-xs text-[var(--sh-text-muted)]">
        <BookOpenText className="mb-2 h-6 w-6 text-[var(--sh-accent-text)]" />
        <p className="font-medium text-[var(--sh-text-primary)]">
          {isNl ? 'Verhaal achter de Zet' : 'The Story Behind the Move'}
        </p>
        <p className="mt-1 max-w-sm text-[11px]">
          {isNl
            ? 'Start de analyse in de Shamata Studio-werkruimte om hier een heldere, menselijke uitleg van de stelling en kandidaat-zetten te zien.'
            : 'Start analysis in the Shamata Studio workspace to read a clear human-language explanation of the position and candidate moves.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--sh-bg-panel)] p-3 text-[var(--sh-text-primary)]">
      <div className="space-y-2.5">
        {/* Multi-Engine Disagreement Insight (when 2+ engines disagree) */}
        {disagreement.hasDisagreement && (
          <div className="rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] p-2.5 text-[11.5px]">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--sh-accent-text)]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{isNl ? 'Engines zijn het oneens' : 'Engines Disagree'}</span>
            </div>
            <p className="mt-1 text-[var(--sh-text-primary)]">{disagreement.summary}</p>
            {disagreement.reasoning && (
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--sh-text-secondary)]">
                {disagreement.reasoning}
              </p>
            )}
          </div>
        )}

        {/* Main Position Narrative */}
        <div className="rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider text-[var(--sh-accent-text)] uppercase">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>
              {isNl ? 'Stellingsbeeld & Praktisch Advies' : 'Position Story & Practical Advice'}
            </span>
          </div>
          <p className="text-xs leading-relaxed font-medium text-[var(--sh-text-primary)]">
            {story.headline}
          </p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--sh-text-secondary)]">
            {story.practicalSummary}
          </p>
          <div className="mt-2 flex items-start gap-1.5 rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2.5 py-2 text-[11.5px] text-[var(--sh-text-primary)]">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sh-accent-text)]" />
            <span>{story.choiceSummary}</span>
          </div>
        </div>

        {/* Readable Candidate Stories */}
        {story.candidateStories.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-semibold tracking-wider text-[var(--sh-text-muted)] uppercase">
              {isNl ? 'Waarom deze zetten werken' : 'Why These Moves Matter'}
            </div>
            {story.candidateStories.map((cs, idx) => (
              <button
                key={`${cs.moveUci}-${idx}`}
                type="button"
                onClick={() => cs.moveUci && onPlayUciMove?.(cs.moveUci)}
                className="flex w-full items-start gap-2 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-2 text-left transition hover:border-[var(--sh-border-strong)] hover:bg-[var(--sh-bg-elevated)]"
              >
                <span className="mt-0.5 shrink-0 font-mono text-xs font-bold tabular-nums text-[var(--sh-accent-text)]">
                  {idx + 1}.
                </span>
                <div className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-[var(--sh-text-secondary)]">
                  {cs.summary}
                </div>
                {cs.computerMove && (
                  <span title={isNl ? 'Typische computerzet' : 'Computer Move'}>
                    <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sh-accent-text)]" />
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
