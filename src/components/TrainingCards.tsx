import { BookmarkPlus, Check, ChevronRight, Lock, ShieldAlert, Target, X } from 'lucide-react';
import React, { useMemo } from 'react';
import { getTurnFromFen, playUciOnFen } from '../core/chessRules';
import type { Drill360Item, FirstYourPlanItem, ThinkingSkipTag } from '../core/drill360';
import { t } from '../core/i18n';
import {
  buildPositionFactBundle,
  classifyShamataArchetype,
  computeStructuralDeltas,
  detectTacticalMotifs,
  getArchetypePresentation,
  getMotifBadgeLabel,
  type ShamataArchetypeId,
  type TacticalMotifId,
} from '../core/motifTagger';
import type { FsrsRating } from '../core/repertoireFsrs';
import { computeMoverWinPercent } from '../core/secondantCommentary';
import type { FsrsOverrideBanner } from '../hooks/useRepertoireFsrsHelpers';
import type { Drill360SessionState } from '../hooks/useTrainingSession';
import type { LanguageId, PvLine, ShamataStudioReport } from '../types/chess';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

const DOT_COLOR_BY_KIND: Record<'accent' | 'warning' | 'danger' | 'info', string> = {
  accent: 'var(--sh-accent-text)',
  warning: 'var(--sh-status-warning)',
  danger: 'var(--sh-status-danger)',
  info: 'var(--sh-status-info)',
};

export interface FirstYourPlanBarProps {
  lang: LanguageId;
  item: FirstYourPlanItem;
  index: number;
  total: number;
  width?: number;
  onSelectTag: (tag: ThinkingSkipTag) => void;
  onReveal: () => void;
  onNext: () => void;
  onClose: () => void;
}

export const FirstYourPlanBar: React.FC<FirstYourPlanBarProps> = ({
  lang,
  item,
  index,
  total,
  width,
  onSelectTag,
  onReveal,
  onNext,
  onClose,
}) => {
  const isNl = lang === 'nl';
  const moveLabel = `${isNl ? 'Zet' : 'Move'} ${item.moveNumber}${item.color === 'b' ? '...' : ''}`;
  const shortMoveRef = `${item.moveNumber}${item.color === 'b' ? '...' : '.'} ${item.playedSan}?`;
  const tags: Array<{ id: ThinkingSkipTag; label: string; shortLabel: string }> = [
    {
      id: 'missed_threat',
      label: t(lang, 'firstPlanTagMissedThreat'),
      shortLabel: isNl ? 'Dreiging' : 'Threat',
    },
    {
      id: 'wrong_plan',
      label: t(lang, 'firstPlanTagWrongPlan'),
      shortLabel: 'Plan',
    },
    {
      id: 'calculation',
      label: t(lang, 'firstPlanTagCalculation'),
      shortLabel: isNl ? 'Tactiek' : 'Tactics',
    },
    {
      id: 'time_trouble',
      label: t(lang, 'firstPlanTagTimeTrouble'),
      shortLabel: isNl ? 'Tijd' : 'Clock',
    },
  ];

  return (
    <div
      data-testid="first-your-plan-bar"
      style={width ? { width } : undefined}
      className="flex h-[40px] max-w-full min-w-0 items-center justify-between gap-2 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-2.5 text-[11px] text-[var(--sh-text-primary)]"
    >
      {/* Left prompt: move reference is shrink-0 with overflow-hidden so it never overlaps tags */}
      <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
        <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--sh-accent-text)]">
          {index + 1}/{total}
        </span>
        <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--sh-text-primary)]">
          {shortMoveRef}
        </span>
        {typeof width === 'number' && width >= 540 && (
          <span className="truncate text-[var(--sh-text-secondary)]">
            <span className="sr-only">{moveLabel}</span>
            {'· '}
            <span>{t(lang, 'firstPlanPromptAction')}</span>
          </span>
        )}
      </div>

      {/* Middle optional 1-click thinking tags (zero typing, compact ~178px width) */}
      <div className="flex shrink-0 items-center gap-1">
        {tags.map((tg) => {
          const active = item.skipTag === tg.id;
          return (
            <button
              key={tg.id}
              type="button"
              title={tg.label}
              data-testid={`first-plan-tag-${tg.id}`}
              aria-pressed={active}
              onClick={() => onSelectTag(tg.id)}
              className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-medium transition ${
                active
                  ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                  : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:border-[var(--sh-border-strong)] hover:text-[var(--sh-text-primary)]'
              }`}
            >
              {tg.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Right reveal / next controls */}
      <div className="flex shrink-0 items-center gap-1">
        {item.evalSpoilerLocked ? (
          <Button
            variant="secondary"
            size="xs"
            title={t(lang, 'firstPlanRevealBtn')}
            data-testid="first-plan-reveal-btn"
            onClick={onReveal}
          >
            <span>{isNl ? 'Toon →' : 'Reveal →'}</span>
          </Button>
        ) : (
          <Button
            variant="primary"
            size="xs"
            data-testid="first-plan-next-btn"
            onClick={onNext}
          >
            <span>
              {index + 1 < total ? t(lang, 'firstPlanNextBtn') : t(lang, 'firstPlanFinishBtn')}
            </span>
          </Button>
        )}
        <button
          type="button"
          data-testid="first-plan-close-btn"
          aria-label={t(lang, 'close')}
          onClick={onClose}
          className="inline-flex h-6 w-6 items-center justify-center rounded-[2px] text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export interface FsrsOverrideBarProps {
  lang: LanguageId;
  banner: FsrsOverrideBanner;
  width?: number;
  onOverride: (rating: FsrsRating) => void;
  onPauseChange?: (reason: 'hover' | 'focus', paused: boolean) => void;
}

export const FsrsOverrideBar: React.FC<FsrsOverrideBarProps> = ({
  lang,
  banner,
  width,
  onOverride,
  onPauseChange,
}) => {
  const pills: Array<{ rating: FsrsRating; label: string }> = [
    { rating: 1, label: t(lang, 'fsrsOverrideAgain') },
    { rating: 2, label: t(lang, 'fsrsOverrideHard') },
    { rating: 3, label: t(lang, 'fsrsOverrideGood') },
    { rating: 4, label: t(lang, 'fsrsOverrideEasy') },
  ];

  return (
    <div
      data-testid="fsrs-override-bar"
      style={width ? { width } : undefined}
      onMouseEnter={() => onPauseChange?.('hover', true)}
      onMouseLeave={() => onPauseChange?.('hover', false)}
      onFocus={() => onPauseChange?.('focus', true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          onPauseChange?.('focus', false);
        }
      }}
      className="flex h-[32px] max-w-full min-w-0 items-center justify-between gap-2 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-2.5 text-[10.5px]"
    >
      <span className="truncate font-mono text-[10px] text-[var(--sh-text-muted)]">
        FSRS-6
      </span>
      <div className="flex items-center gap-1">
        {pills.map((p) => {
          const selected = banner.autoRating === p.rating;
          return (
            <button
              key={p.rating}
              type="button"
              data-testid={`fsrs-override-btn-${p.rating}`}
              aria-pressed={selected}
              onClick={() => onOverride(p.rating)}
              className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums transition ${
                selected
                  ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                  : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)] hover:text-[var(--sh-text-primary)]'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export interface FirstYourPlanComparisonCardProps {
  lang: LanguageId;
  item: FirstYourPlanItem;
  index: number;
  total: number;
  onAdd360: () => void;
  onNext: () => void;
}

export const FirstYourPlanComparisonCard: React.FC<FirstYourPlanComparisonCardProps> = ({
  lang,
  item,
  index,
  total,
  onAdd360,
  onNext,
}) => {
  const isNl = lang === 'nl';
  if (item.evalSpoilerLocked) {
    return (
      <div
        data-testid="first-plan-spoiler-card"
        className="flex items-center justify-between gap-2 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-2 text-[11px] text-[var(--sh-text-secondary)]"
      >
        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--sh-text-primary)]">
          <Lock className="h-3.5 w-3.5 text-[var(--sh-accent-text)]" />
          <span>
            {t(lang, 'firstPlanSpoilerBadge')} · {index + 1}/{total}
          </span>
        </span>
        <span className="truncate text-[var(--sh-text-muted)]">
          {t(lang, 'firstPlanPromptAction')}
        </span>
      </div>
    );
  }

  const matchedBest =
    item.userHypothesisUci &&
    item.userHypothesisUci.toLowerCase() === item.bestUci.toLowerCase();
  const archetypeMeta = item.archetype
    ? getArchetypePresentation(item.archetype, lang)
    : null;
  const primaryMotif = item.primaryMotifs?.[0]?.id;

  return (
    <div
      data-testid="first-plan-comparison-card"
      className="space-y-2 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-2.5 text-[11px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          {archetypeMeta && (
            <Badge variant="elevated" size="sm" statusDot={archetypeMeta.dotKind}>
              <span>{archetypeMeta.badgeLabel}</span>
            </Badge>
          )}
          {primaryMotif && (
            <Badge variant="subtle" size="sm">
              {getMotifBadgeLabel(primaryMotif, lang)}
            </Badge>
          )}
        </div>
        <span className="font-mono text-[10px] tabular-nums text-[var(--sh-text-muted)]">
          {index + 1}/{total}
        </span>
      </div>

      {/* 3 compact comparison columns: Played | Your plan | Best line */}
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2 py-1.5">
          <div className="text-[9.5px] tracking-wide text-[var(--sh-text-muted)] uppercase">
            {t(lang, 'firstPlanColPlayed')}
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono text-xs font-semibold tabular-nums text-[var(--sh-text-secondary)]">
            <span>{item.playedSan}?</span>
            <span className="text-[10px] text-[var(--sh-status-danger)]">
              -{Math.round(item.winLossPct)}%
            </span>
          </div>
        </div>

        <div className="rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-1.5">
          <div className="text-[9.5px] tracking-wide text-[var(--sh-text-muted)] uppercase">
            {t(lang, 'firstPlanColYours')}
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono text-xs font-bold tabular-nums text-[var(--sh-text-primary)]">
            <span>{item.userHypothesisSan ?? (isNl ? 'Onthuld' : 'Revealed')}</span>
            {matchedBest && <Check className="h-3 w-3 text-[var(--sh-status-success)]" />}
          </div>
        </div>

        <div className="rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2 py-1.5">
          <div className="text-[9.5px] tracking-wide text-[var(--sh-text-muted)] uppercase">
            {t(lang, 'firstPlanColBest')}
          </div>
          <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[var(--sh-accent-text)]">
            {item.bestSan}!
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
        <Button
          variant="secondary"
          size="xs"
          data-testid="first-plan-add-360-btn"
          onClick={onAdd360}
        >
          <BookmarkPlus className="h-3 w-3" />
          <span>{t(lang, 'firstPlanAdd360Btn')}</span>
        </Button>
        <Button variant="primary" size="xs" onClick={onNext}>
          <span>
            {index + 1 < total ? t(lang, 'firstPlanNextBtn') : t(lang, 'firstPlanFinishBtn')}
          </span>
          <ChevronRight className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
};

export interface Drill360CardProps {
  lang: LanguageId;
  session: Drill360SessionState;
  onSubmitChoice: (moveUciOrQuietAction: string) => void;
  onNext: () => void;
  onStop: () => void;
}

export const Drill360Card: React.FC<Drill360CardProps> = ({
  lang,
  session,
  onSubmitChoice,
  onNext,
  onStop,
}) => {
  const isNl = lang === 'nl';
  const item: Drill360Item | undefined = session.items[session.index];
  if (!item) return null;

  const posMoveNum = Number(item.fen.trim().split(/\s+/)[5] ?? 1) || 1;
  const side = getTurnFromFen(item.fen);
  const prefix = side === 'w' ? `${posMoveNum}.` : `${posMoveNum}...`;

  const formatChoiceLabel = (uci: string): string => {
    const san = playUciOnFen(item.fen, uci)?.san ?? uci;
    return `${prefix} ${san}`;
  };

  return (
    <div
      data-testid="drill-360-card"
      className="space-y-2.5 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-3 text-xs text-[var(--sh-text-primary)]"
    >
      {/* Uniform neutral header — never leaks "Tactics" or "Quiet position"! */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--sh-border-subtle)] pb-2">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--sh-text-primary)]">
          <Target className="h-3.5 w-3.5 text-[var(--sh-accent-text)]" />
          <span data-testid="drill-360-header">
            {t(lang, 'drill360HeaderTitle')} · {t(lang, 'drill360PositionWord')}{' '}
            {session.index + 1}/{session.items.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10.5px] tabular-nums text-[var(--sh-text-muted)]">
            {session.solvedCount}/{session.items.length}
          </span>
          <button
            type="button"
            data-testid="drill-360-stop-btn"
            aria-label={t(lang, 'drill360StopBtn')}
            onClick={onStop}
            className="rounded-[2px] p-0.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Choice cards (Blunder Preventer) vs Free 360 mode */}
      {item.choices ? (
        <div className="space-y-2">
          <p className="text-[11px] text-[var(--sh-text-secondary)]">
            {t(lang, 'drill360PromptChoice')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {item.choices.map((choiceUci, idx) => {
              const letter = idx === 0 ? 'A' : 'B';
              const isSafe = item.acceptedMovesUci.some(
                (u) => u.toLowerCase() === choiceUci.toLowerCase()
              );
              return (
                <button
                  key={`${item.id}-${letter}`}
                  type="button"
                  disabled={session.revealed}
                  data-testid={`drill-360-choice-${letter.toLowerCase()}`}
                  onClick={() => onSubmitChoice(choiceUci)}
                  className={`flex items-center justify-between rounded-[var(--sh-radius-btn,3px)] border px-2.5 py-2 text-left font-mono text-xs font-semibold tabular-nums transition ${
                    session.revealed
                      ? isSafe
                        ? 'border-[var(--sh-status-success-border)] bg-[var(--sh-status-success-bg)] text-[var(--sh-text-primary)]'
                        : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)]'
                      : 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] hover:border-[var(--sh-accent-text)]'
                  }`}
                >
                  <span>
                    {letter}: {formatChoiceLabel(choiceUci)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[11px] text-[var(--sh-text-secondary)]">
            {t(lang, 'drill360PromptFree')}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={session.revealed}
            data-testid="drill-360-quiet-pass-btn"
            onClick={() => onSubmitChoice('quiet_solid')}
            className="w-full justify-center"
          >
            <span>{t(lang, 'drill360QuietPassBtn')}</span>
          </Button>
        </div>
      )}

      {/* Verdict & explanation after user commitment */}
      {session.revealed && session.lastAttempt && (
        <div
          data-testid="drill-360-feedback"
          role="status"
          aria-live="polite"
          className="space-y-2 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2.5 text-[11px]"
        >
          <div className="flex items-center justify-between gap-2 font-semibold">
            <span className="inline-flex items-center gap-1.5 text-[var(--sh-text-primary)]">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: session.lastAttempt.correct
                    ? 'var(--sh-status-success)'
                    : 'var(--sh-status-danger)',
                }}
              />
              <span>
                {session.lastAttempt.correct
                  ? t(lang, 'drill360SolvedCorrect')
                  : session.lastAttempt.pickedBlunderTrap
                    ? t(lang, 'drill360SolvedTrap')
                    : t(lang, 'drill360SolvedOther')}
              </span>
            </span>
            <span className="font-mono text-[10.5px] text-[var(--sh-accent-text)]">
              {session.lastAttempt.recommendedSan}
            </span>
          </div>
          {(isNl ? item.explanationNl : item.explanationEn) && (
            <p className="leading-relaxed text-[var(--sh-text-secondary)]">
              {isNl ? item.explanationNl : item.explanationEn}
            </p>
          )}
          <div className="flex justify-end">
            <Button
              variant="primary"
              size="xs"
              data-testid="drill-360-next-btn"
              onClick={onNext}
            >
              <span>
                {session.index + 1 < session.items.length
                  ? t(lang, 'drill360NextBtn')
                  : t(lang, 'firstPlanFinishBtn')}
              </span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export interface ShamataArchetypeStripProps {
  lang: LanguageId;
  fen: string;
  report: ShamataStudioReport | null;
  primaryLine: PvLine | null;
  secondLine?: PvLine | null;
  previousFen?: string | null;
  lastPlayedUci?: string | null;
  prevEvalCpWhite?: number | null;
}

/**
 * Compact 3-row UnifiedInsightPanel Archetype + Motif + Telemetry strip (Spec §2.2):
 *  - Row 1 (24px): 1 neutral archetype badge + max 1 primary motif tag
 *  - Row 2–3: max 2 sentences prose (zero inline `(X/100)` numbers)
 *  - Footer (20px, JetBrains Mono tabular-nums): `Sharpness 64 · Risk 28 · Counter-pressure +145cp`
 */
export const ShamataArchetypeStrip: React.FC<ShamataArchetypeStripProps> = ({
  lang,
  fen,
  report,
  primaryLine,
  secondLine,
  previousFen,
  lastPlayedUci,
  prevEvalCpWhite,
}) => {
  const derived = useMemo<{
    archetype: ShamataArchetypeId | null;
    motif: TacticalMotifId | null;
    sharpness: number | null;
    risk: number | null;
    oppGap: number | null;
  }>(() => {
    const isWhiteTurn = getTurnFromFen(fen) === 'w';

    // 1. Live SHAMATA_JSON report available on current FEN
    if (report && report.candidates.length > 0) {
      const chosenUci = report.human_move || report.engine_move || report.candidates[0].move;
      const chosenCand =
        report.candidates.find((c) => c.move === chosenUci) ?? report.candidates[0];
      const engineCand =
        report.candidates.find((c) => c.move === report.engine_move) ?? report.candidates[0];
      const secondCand = report.candidates.length >= 2 ? report.candidates[1] : null;

      const pvUci = chosenCand.pv ?? primaryLine?.uciMoves ?? [];
      const motifs = pvUci.length > 0 ? detectTacticalMotifs(fen, pvUci) : [];
      const sd = computeStructuralDeltas(fen, chosenUci);

      const pv1Win = computeMoverWinPercent(
        isWhiteTurn ? engineCand.obj_cp : -engineCand.obj_cp,
        null,
        isWhiteTurn
      );
      const pv2Win = secondCand
        ? computeMoverWinPercent(
            isWhiteTurn ? secondCand.obj_cp : -secondCand.obj_cp,
            null,
            isWhiteTurn
          )
        : undefined;
      const moveWin = computeMoverWinPercent(
        isWhiteTurn ? chosenCand.obj_cp : -chosenCand.obj_cp,
        null,
        isWhiteTurn
      );

      const archetype = classifyShamataArchetype({
        moveUci: chosenUci,
        sharpness: report.sharpness,
        fragility: chosenCand.fragility,
        positionWinPct: pv1Win,
        pv1WinPct: pv1Win,
        pv2WinPct: pv2Win,
        moveWinPct: moveWin,
        engineMoveUci: report.engine_move,
        humanMoveUci: report.human_move,
        engineMoveWinPct: pv1Win,
        engineMoveRisk: engineCand.risk,
        candidate: chosenCand,
        motifsCount: motifs.length,
        structuralDeltas: sd,
      });

      return {
        archetype,
        motif: motifs[0]?.id ?? null,
        sharpness: report.sharpness,
        risk: chosenCand.risk,
        oppGap: chosenCand.opp_gap,
      };
    }

    // 2. Fallback from live Multi-PV / last played move structural fact bundle
    const pvMotifs =
      primaryLine && primaryLine.uciMoves.length > 0
        ? detectTacticalMotifs(fen, primaryLine.uciMoves)
        : [];
    if (
      previousFen &&
      lastPlayedUci &&
      typeof prevEvalCpWhite === 'number' &&
      primaryLine &&
      typeof primaryLine.scoreCp === 'number'
    ) {
      const bundle = buildPositionFactBundle({
        beforeFen: previousFen,
        moveUci: lastPlayedUci,
        beforeCpWhite: prevEvalCpWhite,
        afterCpWhite: primaryLine.scoreCp,
        pvUciAfterMove: primaryLine.uciMoves,
        sharpness: 22,
      });
      return {
        archetype: bundle.archetype,
        motif: pvMotifs[0]?.id ?? bundle.primaryMotifs[0]?.id ?? null,
        sharpness: null,
        risk: null,
        oppGap:
          secondLine && typeof secondLine.scoreCp === 'number'
            ? Math.abs(primaryLine.scoreCp - secondLine.scoreCp)
            : null,
      };
    }

    return {
      archetype: null,
      motif: pvMotifs[0]?.id ?? null,
      sharpness: null,
      risk: null,
      oppGap: null,
    };
  }, [fen, report, primaryLine, secondLine, previousFen, lastPlayedUci, prevEvalCpWhite]);

  if (!derived.archetype && !derived.motif && derived.sharpness === null) {
    return null;
  }

  const meta = derived.archetype ? getArchetypePresentation(derived.archetype, lang) : null;

  return (
    <div
      data-testid="shamata-archetype-strip"
      className="space-y-1.5 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-2"
    >
      {/* Row 1 (24px): 1 neutral archetype badge + max 1 primary motif tag */}
      <div className="flex min-h-[24px] flex-wrap items-center gap-1.5">
        {meta && (
          <span
            data-testid="shamata-archetype-badge"
            className="inline-flex h-[24px] items-center gap-1.5 rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-2 text-[10.5px] font-semibold text-[var(--sh-text-primary)]"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: DOT_COLOR_BY_KIND[meta.dotKind] }}
            />
            <span>{meta.badgeLabel}</span>
          </span>
        )}
        {derived.motif && (
          <span
            data-testid="shamata-motif-badge"
            className="inline-flex h-[24px] items-center gap-1 rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2 text-[10.5px] font-medium text-[var(--sh-text-secondary)]"
          >
            <ShieldAlert className="h-3 w-3 text-[var(--sh-accent-text)]" />
            <span>{getMotifBadgeLabel(derived.motif, lang)}</span>
          </span>
        )}
      </div>

      {/* Row 2–3: max 2 sentences prose without inline (X/100) numbers */}
      {meta && (
        <p className="text-[11.5px] leading-snug text-[var(--sh-text-secondary)]">
          {meta.leadSentence}
        </p>
      )}

      {/* Footer (20px, JetBrains Mono tabular-nums) */}
      {derived.sharpness !== null && (
        <div
          data-testid="shamata-archetype-telemetry"
          className="flex h-[20px] items-center truncate border-t border-[var(--sh-border-subtle)] pt-1 font-mono text-[10px] tabular-nums text-[var(--sh-text-muted)]"
        >
          <span>
            {t(lang, 'archetypeTelemetrySharpness')} {Math.round(derived.sharpness)}
            {derived.risk !== null
              ? ` · ${t(lang, 'archetypeTelemetryRisk')} ${Math.round(derived.risk)}`
              : ''}
            {derived.oppGap !== null
              ? ` · ${t(lang, 'archetypeTelemetryPressure')} ${derived.oppGap >= 0 ? `+${Math.round(derived.oppGap)}` : Math.round(derived.oppGap)}cp`
              : ''}
          </span>
        </div>
      )}
    </div>
  );
};
