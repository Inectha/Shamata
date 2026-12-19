import { playUciOnFen } from './chessRules';
import type { LanguageId, PvLine, ShamataStudioCandidate, ShamataStudioReport } from '../types/chess';

export interface TranslatedCandidateStory {
  moveSan: string;
  moveUci: string;
  riskLevel: 'low' | 'medium' | 'high';
  computerMove: boolean;
  summary: string;
}

export interface ShamataMoveStory {
  headline: string;
  practicalSummary: string;
  choiceSummary: string;
  candidateStories: TranslatedCandidateStory[];
}

function toSan(fen: string, uci: string): string {
  if (!uci) return '—';
  return playUciOnFen(fen, uci)?.san ?? uci;
}

function translateReason(reason: string | undefined, isNl: boolean): string {
  if (!reason) return isNl ? 'degelijke positionele optie' : 'sound positional option';
  const r = reason.toLowerCase();
  if (r.includes('deep tactical')) {
    return isNl
      ? 'berust op diepe tactische rekenvarianten'
      : 'relies on deep tactical calculation';
  }
  if (r.includes('only-move')) {
    return isNl
      ? 'dwingt de tegenstander tot een enige zet'
      : 'forces the opponent onto an only-move';
  }
  if (r.includes('tightrope')) {
    return isNl
      ? 'is een smalle verdediging op de rand van de afgrond'
      : 'is a narrow tightrope defense';
  }
  if (r.includes('material') || r.includes('exchange')) {
    return isNl
      ? 'draait om materiaalwinst of een tactische afruil'
      : 'centers on material gain or a tactical exchange';
  }
  if (r.includes('sharp')) {
    return isNl
      ? 'opent scherpe tactische complicaties'
      : 'opens sharp tactical complications';
  }
  if (r.includes('king attack') || r.includes('check')) {
    return isNl
      ? 'richt zich op een directe koningsaanval of schaak'
      : 'targets a direct king attack or check';
  }
  if (r.includes('solid positional')) {
    return isNl
      ? 'is een rustige, positioneel gezonde zet'
      : 'is a calm, positionally sound move';
  }
  return reason;
}

function describeCandidate(
  cand: ShamataStudioCandidate,
  fen: string,
  isNl: boolean,
  reportDepth?: number,
  pvLine?: PvLine
): TranslatedCandidateStory {
  const moveSan = toSan(fen, cand.move);
  const riskLevel: 'low' | 'medium' | 'high' =
    cand.risk >= 65 ? 'high' : cand.risk >= 35 ? 'medium' : 'low';
  const reasonText = translateReason(cand.reason, isNl);

  const extras: string[] = [];
  if (cand.computer_move) {
    extras.push(
      isNl
        ? 'typische computerzet die voor mensen lastig zuiver te berekenen is'
        : 'typical computer move that is hard for humans to calculate cleanly'
    );
  }
  if (cand.depth_jump >= 40) {
    const d = pvLine?.depth ?? reportDepth;
    const plyCount = pvLine?.uciMoves.length ?? 0;
    const moveCount = plyCount > 0 ? Math.ceil(plyCount / 2) : 0;
    const depthLabel = d
      ? moveCount >= 2
        ? isNl
          ? `diepte ${d} (~${moveCount} zetten diep)`
          : `depth ${d} (~${moveCount} moves deep)`
        : isNl
          ? `diepte ${d}`
          : `depth ${d}`
      : isNl
        ? 'grotere rekendiepte'
        : 'deeper ply';
    extras.push(
      isNl
        ? `wordt pas op ${depthLabel} duidelijk (+${(cand.depth_jump / 100).toFixed(2)})`
        : `only reveals its strength at ${depthLabel} (+${(cand.depth_jump / 100).toFixed(2)})`
    );
  }
  if (cand.opp_gap >= 80) {
    extras.push(
      isNl
        ? `straft fouten van de tegenstander zwaar af (${(cand.opp_gap / 100).toFixed(2)} verschil)`
        : `punishes opponent inaccuracies heavily (${(cand.opp_gap / 100).toFixed(2)} gap)`
    );
  }
  if (typeof cand.fragility === 'number' && cand.fragility >= 50) {
    extras.push(
      isNl
        ? `hoge kwetsbaarheid bij één foutje (fragility ${cand.fragility}/100)`
        : `fragile under a single slip (fragility ${cand.fragility}/100)`
    );
  }

  const riskText =
    riskLevel === 'high'
      ? isNl
        ? `Hoog risico (${cand.risk}/100)`
        : `High risk (${cand.risk}/100)`
      : riskLevel === 'medium'
        ? isNl
          ? `Beheersbaar risico (${cand.risk}/100)`
          : `Manageable risk (${cand.risk}/100)`
        : isNl
          ? `Laag risico (${cand.risk}/100)`
          : `Low risk (${cand.risk}/100)`;

  const summary =
    extras.length > 0
      ? `${moveSan} ${reasonText}; ${extras.join(', ')}. ${riskText}.`
      : `${moveSan} ${reasonText}. ${riskText}.`;

  return {
    moveSan,
    moveUci: cand.move,
    riskLevel,
    computerMove: cand.computer_move,
    summary,
  };
}

export function buildShamataMoveStory(
  report: ShamataStudioReport,
  fen: string,
  lang: LanguageId,
  pvLines?: PvLine[]
): ShamataMoveStory {
  const isNl = lang === 'nl';
  const s = report.sharpness;

  let headline: string;
  if (s >= 75) {
    headline = isNl
      ? `Kritieke stelling op het scherp van de snede (${s}/100) — elke onnauwkeurigheid kan direct beslissend zijn.`
      : `Critical knife-edge position (${s}/100) — a single inaccuracy can decide the game immediately.`;
  } else if (s >= 55) {
    headline = isNl
      ? `Scherpe, tactische stelling (${s}/100) — rekenvarianten wegen zwaarder dan algemene principes.`
      : `Sharp tactical position (${s}/100) — concrete calculation outweighs general principles.`;
  } else if (s >= 30) {
    headline = isNl
      ? `Gebalanceerde stelling (${s}/100) — gezonde mix van strategische plannen en tactische alertheid.`
      : `Balanced position (${s}/100) — a healthy blend of strategic planning and tactical alertness.`;
  } else {
    headline = isNl
      ? `Rustige, positionele stelling (${s}/100) — stabiele structuur zonder directe tactische dreigingen.`
      : `Calm positional battle (${s}/100) — stable structure without immediate tactical danger.`;
  }

  const objW = Math.round(report.obj_wdl[0] / 10);
  const objD = Math.round(report.obj_wdl[1] / 10);
  const humW = Math.round(report.human_wdl[0] / 10);
  const humD = Math.round(report.human_wdl[1] / 10);
  const objL = Math.round(report.obj_wdl[2] / 10);
  const humL = Math.round(report.human_wdl[2] / 10);
  const winDiff = humW - objW;
  const lossDiff = humL - objL;

  let practicalSummary: string;
  if (Math.abs(winDiff) >= 8 || Math.abs(lossDiff) >= 8) {
    practicalSummary = isNl
      ? `Objectief is de winstkans ${objW}% (${objD}% remise, ${objL}% verlies), maar in praktisch menselijk spel verschuift dit naar ${humW}% winst (${humD}% remise, ${humL}% verlies) door de complexiteit op het bord.`
      : `Objectively the win expectation is ${objW}% (${objD}% draw, ${objL}% loss), yet in practical human play this shifts to ${humW}% win (${humD}% draw, ${humL}% loss) due to board complexity.`;
  } else {
    practicalSummary = isNl
      ? `De objectieve engine-evaluatie (${objW}% winst, ${objD}% remise, ${objL}% verlies) en de praktische menselijke inschatting (${humW}% winst, ${humD}% remise, ${humL}% verlies) liggen dicht bij elkaar.`
      : `Objective engine chances (${objW}% win, ${objD}% draw, ${objL}% loss) and practical human chances (${humW}% win, ${humD}% draw, ${humL}% loss) closely align.`;
  }

  const engSan = toSan(fen, report.engine_move);
  const humSan = toSan(fen, report.human_move);
  const choiceSummary =
    report.engine_move && report.human_move && report.engine_move !== report.human_move
      ? isNl
        ? `De engine geeft objectief de voorkeur aan ${engSan}, maar voor een menselijke speler adviseert Shamata ${humSan} als betrouwbaardere praktische keuze.`
        : `Objectively the engine prefers ${engSan}, but for a human player Shamata recommends ${humSan} as the more practical choice.`
      : isNl
        ? `De objectieve topzet ${engSan} is tegelijk ook de beste en meest solide keuze in praktisch spel.`
        : `The objective top move ${engSan} is also the cleanest practical choice in human play.`;

  return {
    headline,
    practicalSummary,
    choiceSummary,
    candidateStories: report.candidates
      .slice(0, 3)
      .map((c) => {
        const line = pvLines?.find((l) => l.uciMoves[0] === c.move);
        return describeCandidate(c, fen, isNl, report.depth, line);
      }),
  };
}
