import type { EngineLiveState, LanguageId, PvLine } from '../types/chess';

export function formatEval(
  scoreCp: number | null | undefined,
  scoreMate: number | null | undefined
): string {
  if (scoreMate !== null && scoreMate !== undefined) {
    return scoreMate > 0 ? `+M${scoreMate}` : `-M${Math.abs(scoreMate)}`;
  }
  if (scoreCp === null || scoreCp === undefined) {
    return '—';
  }
  const pawns = scoreCp / 100;
  if (Math.abs(pawns) < 0.005) return '0.00';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

export function evalToWhiteBarPercent(
  scoreCp: number | null | undefined,
  scoreMate: number | null | undefined
): number {
  if (scoreMate !== null && scoreMate !== undefined) {
    return scoreMate > 0 ? 98 : 2;
  }
  if (scoreCp === null || scoreCp === undefined) return 50;
  const clamped = Math.max(-1200, Math.min(1200, scoreCp));
  const winProb = 50 + 50 * (2 / (1 + Math.exp(-0.0038 * clamped)) - 1);
  return Math.max(4, Math.min(96, Math.round(winProb * 10) / 10));
}

export interface SharpnessMetrics {
  score: number;
  label: string;
  isOnlyMove: boolean;
  secondBestGapCp: number | null;
  summary: string;
}

export function computePositionSharpness(
  lines: PvLine[],
  lang: LanguageId = 'en'
): SharpnessMetrics {
  const isNl = lang === 'nl';
  if (!lines || lines.length === 0) {
    return {
      score: 0,
      label: isNl ? 'Rustig' : 'Calm',
      isOnlyMove: false,
      secondBestGapCp: null,
      summary: isNl ? 'Wacht op engine-analyse...' : 'Waiting for engine analysis...',
    };
  }

  const best = lines[0];
  const second = lines.length > 1 ? lines[1] : null;

  let wdlTension = 25;
  if (best.wdl) {
    const [w, d, l] = best.wdl;
    const decisiveRatio = (w + l) / 1000;
    const balance = 1 - Math.abs(w - l) / 1000;
    const drawRate = d / 1000;
    wdlTension = Math.round(
      Math.min(100, (decisiveRatio * 55 + (1 - drawRate) * 35) * (0.45 + 0.55 * balance) * 1.35)
    );
  }

  let secondBestGapCp: number | null = null;
  let isOnlyMove = false;

  if (best && second) {
    const cp1 =
      best.scoreMate !== null ? (best.scoreMate > 0 ? 1500 : -1500) : (best.scoreCp ?? 0);
    const cp2 =
      second.scoreMate !== null ? (second.scoreMate > 0 ? 1500 : -1500) : (second.scoreCp ?? 0);
    secondBestGapCp = Math.abs(cp1 - cp2);
    if (secondBestGapCp >= 115 && Math.abs(cp1) < 900) {
      isOnlyMove = true;
    }
  }

  const gapBoost = secondBestGapCp !== null ? Math.min(45, Math.round(secondBestGapCp / 5)) : 0;
  const score = Math.max(5, Math.min(100, Math.round(wdlTension * 0.65 + gapBoost)));

  let label = isNl ? 'Gebalanceerd' : 'Balanced';
  if (isOnlyMove && score >= 55) label = isNl ? 'Smal pad' : 'Narrow Path';
  else if (score >= 72) label = isNl ? 'Mes-scherp' : 'Razor-Sharp';
  else if (score >= 45) label = isNl ? 'Dynamisch' : 'Dynamic';
  else if (score < 22) label = isNl ? 'Rustig' : 'Calm';

  let summary = isNl
    ? 'Meerdere gelijkwaardige voortzettingen speelbaar.'
    : 'Multiple comparable continuations are playable.';

  if (isOnlyMove && secondBestGapCp !== null) {
    summary = isNl
      ? `Enige zet! Alternatieven kosten ${(secondBestGapCp / 100).toFixed(1)} pion.`
      : `Only move! Alternatives lose ${(secondBestGapCp / 100).toFixed(1)} pawns.`;
  } else if (score >= 72) {
    summary = isNl
      ? 'Hoge praktische foutkans en wederzijdse winstkansen.'
      : 'High practical error rate with mutual winning chances.';
  } else if (score >= 45) {
    summary = isNl
      ? 'Rijke strategische of tactische spanning in de stelling.'
      : 'Rich strategic or tactical tension in the position.';
  } else if (score < 22) {
    summary = isNl
      ? 'Stabiele stelling met hoge remisetendens.'
      : 'Stable position with a high draw tendency.';
  }

  return {
    score,
    label,
    isOnlyMove,
    secondBestGapCp,
    summary,
  };
}

export interface EngineDisagreement {
  hasDisagreement: boolean;
  severity: 'none' | 'move' | 'eval' | 'strong';
  bestMoveDiffers: boolean;
  evalDeltaCp: number;
  summary: string;
  reasoning?: string;
}

export function computeEngineDisagreement(
  activeStates: EngineLiveState[],
  lang: LanguageId = 'en'
): EngineDisagreement {
  const isNl = lang === 'nl';
  const ready = activeStates.filter((s) => s.lines.length > 0 && s.lines[0].uciMoves.length > 0);
  if (ready.length < 2) {
    return {
      hasDisagreement: false,
      severity: 'none',
      bestMoveDiffers: false,
      evalDeltaCp: 0,
      summary: '',
    };
  }

  const e1 = ready[0];
  const e2 = ready[1];
  const l1 = e1.lines[0];
  const l2 = e2.lines[0];

  const move1 = l1.uciMoves[0];
  const move2 = l2.uciMoves[0];
  const san1 = l1.sanMoves?.[0] ?? move1;
  const san2 = l2.sanMoves?.[0] ?? move2;
  const bestMoveDiffers = move1 !== move2;

  const cp1 = l1.scoreMate !== null ? (l1.scoreMate > 0 ? 1200 : -1200) : (l1.scoreCp ?? 0);
  const cp2 = l2.scoreMate !== null ? (l2.scoreMate > 0 ? 1200 : -1200) : (l2.scoreCp ?? 0);
  const evalDeltaCp = Math.abs(cp1 - cp2);

  if (!bestMoveDiffers && evalDeltaCp < 40) {
    return {
      hasDisagreement: false,
      severity: 'none',
      bestMoveDiffers: false,
      evalDeltaCp,
      summary: isNl
        ? `${e1.name} & ${e2.name} zijn het eens over ${san1}.`
        : `${e1.name} & ${e2.name} agree on ${san1}.`,
    };
  }

  let severity: EngineDisagreement['severity'] = 'move';
  if (bestMoveDiffers && evalDeltaCp >= 50) severity = 'strong';
  else if (!bestMoveDiffers && evalDeltaCp >= 40) severity = 'eval';

  const deltaStr = `${(evalDeltaCp / 100).toFixed(2)}`;
  const summary = bestMoveDiffers
    ? isNl
      ? `${e1.name} kiest ${san1} (${formatEval(l1.scoreCp, l1.scoreMate)}), maar ${e2.name} verkiest ${san2} (${formatEval(l2.scoreCp, l2.scoreMate)}).`
      : `${e1.name} prefers ${san1} (${formatEval(l1.scoreCp, l1.scoreMate)}), while ${e2.name} chooses ${san2} (${formatEval(l2.scoreCp, l2.scoreMate)}).`
    : isNl
      ? `Zelfde topzet (${san1}), maar ${deltaStr} verschil in waardering.`
      : `Same top move (${san1}), but ${deltaStr} evaluation gap.`;

  let reasoning: string;
  const e1Lower = e1.name.toLowerCase();
  const e2Lower = e2.name.toLowerCase();
  const involvesLc0 = e1Lower.includes('leela') || e1Lower.includes('lc0') || e2Lower.includes('leela') || e2Lower.includes('lc0');
  const depthDiff = Math.abs(l1.depth - l2.depth);
  const studioReport = e1.studioReport ?? e2.studioReport;

  if (bestMoveDiffers && evalDeltaCp < 40) {
    reasoning = isNl
      ? `Beide zetten (${san1} en ${san2}) worden nagenoeg gelijk gewaardeerd (verschil ${deltaStr}): het zijn gelijkwaardige alternatieven met een ander stellingstype.`
      : `Both moves (${san1} and ${san2}) are rated almost equally (${deltaStr} gap): they represent comparable plans with different pawn/piece dynamics.`;
  } else if (involvesLc0) {
    reasoning = isNl
      ? `Klassieke reken-engine vs. neuraal netwerk (Lc0): het verschil van ${deltaStr} duidt op een spanning tussen directe tactische varianten (${san1}) en langetermijn-compensatie of koningsveiligheid (${san2}).`
      : `Classical search vs. neural network (Lc0): the ${deltaStr} gap points to tension between concrete tactical lines (${san1}) and long-term positional compensation (${san2}).`;
  } else if (studioReport && studioReport.sharpness >= 55) {
    reasoning = isNl
      ? `In deze scherpe stelling (Sharpness ${studioReport.sharpness}/100) ziet één engine waarschijnlijk een diepe tactische rechtvaardiging of weerlegging op een andere rekendiepte.`
      : `In this sharp position (Sharpness ${studioReport.sharpness}/100), one engine likely spots a deep tactical justification or refutation at a different search horizon.`;
  } else if (depthDiff >= 6) {
    reasoning = isNl
      ? `Het diepteverschil (d${l1.depth} vs. d${l2.depth}) verklaart het meningsverschil: één engine heeft een tactische wending verder doorgerekend.`
      : `The search depth difference (d${l1.depth} vs. d${l2.depth}) explains the divergence: one engine has calculated a forcing sequence deeper.`;
  } else {
    reasoning = isNl
      ? `Het waarderingsverschil van ${deltaStr} wijst op een strategisch keerpunt: laat beide engines iets dieper rekenen of start Horizon Minimax om de doorslaggevende variant te vinden.`
      : `The ${deltaStr} evaluation gap marks a critical turning point: let both engines search deeper or run Horizon Minimax to resolve the key line.`;
  }

  return {
    hasDisagreement: true,
    severity,
    bestMoveDiffers,
    evalDeltaCp,
    summary,
    reasoning,
  };
}
