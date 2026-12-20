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
      <div className="flex h-full flex-col items-center justify-center bg-[#1E1D1B] p-6 text-center text-xs text-[#9A938A]">
        <BookOpenText className="mb-2 h-6 w-6 text-[#C99A5B]" />
        <p className="font-medium text-[#ECE7DF]">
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
    <div className="flex h-full flex-col overflow-y-auto bg-[#1E1D1B] p-3.5 text-[#ECE7DF]">
      <div className="space-y-3">
        {/* Multi-Engine Disagreement Insight (when 2+ engines disagree) */}
        {disagreement.hasDisagreement && (
          <div className="rounded-lg border border-[#C99A5B]/45 bg-[#262018] p-2.5 text-[11.5px]">
            <div className="flex items-center gap-1.5 font-semibold text-[#EBC288]">
              <AlertTriangle className="h-3.5 w-3.5 text-[#C99A5B]" />
              <span>{isNl ? 'Engines zijn het oneens' : 'Engines Disagree'}</span>
            </div>
            <p className="mt-1 text-[#F4EFE6]">{disagreement.summary}</p>
            {disagreement.reasoning && (
              <p className="mt-1 text-[11px] leading-relaxed text-[#CFC6B8]">
                {disagreement.reasoning}
              </p>
            )}
          </div>
        )}
        {/* Main Position Narrative */}
        <div className="rounded-lg border border-[#C99A5B]/35 bg-[#181715] p-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider text-[#C99A5B] uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isNl ? 'Stellingsbeeld & Praktisch Advies' : 'Position Story & Practical Advice'}</span>
          </div>
          <p className="text-xs leading-relaxed font-medium text-[#F4EFE6]">{story.headline}</p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#CFC8BC]">
            {story.practicalSummary}
          </p>
          <div className="mt-2 flex items-start gap-1.5 rounded border border-[#2C2824] bg-[#161514] px-2.5 py-2 text-[11.5px] text-[#EBC288]">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C99A5B]" />
            <span>{story.choiceSummary}</span>
          </div>
        </div>

        {/* Readable Candidate Stories */}
        {story.candidateStories.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-semibold tracking-wider text-[#9A938A] uppercase">
              {isNl ? 'Waarom deze zetten werken' : 'Why These Moves Matter'}
            </div>
            {story.candidateStories.map((cs, idx) => (
              <button
                key={`${cs.moveUci}-${idx}`}
                type="button"
                onClick={() => cs.moveUci && onPlayUciMove?.(cs.moveUci)}
                className="flex w-full items-start gap-2 rounded-lg border border-[#2C2824] bg-[#181715] px-3 py-2 text-left transition hover:border-[#C99A5B]/55"
              >
                <span className="mt-0.5 shrink-0 font-mono text-xs font-bold tabular-nums text-[#C99A5B]">
                  {idx + 1}.
                </span>
                <div className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-[#D8D1C7]">
                  {cs.summary}
                </div>
                {cs.computerMove && (
                  <span title={isNl ? 'Typische computerzet' : 'Computer Move'}>
                    <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EBC288]" />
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
