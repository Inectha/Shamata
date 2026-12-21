import { parseSquare, squareFile } from 'chessops';
import type {
  LanguageId,
  PvLine,
  ShamataStudioCandidate,
  ShamataStudioReport,
} from '../types/chess';
import { getPositionFromFen, playUciOnFen, uciPvToSan } from './chessRules';
import { analyzePositionTelemetry } from './positionTelemetry';

export interface TranslatedCandidateStory {
  moveSan: string;
  moveUci: string;
  riskLevel: 'low' | 'medium' | 'high';
  riskScore: number;
  computerMove: boolean;
  summary: string;
}

export interface ShamataMoveStory {
  headline: string;
  practicalSummary: string;
  choiceSummary: string;
  candidateStories: TranslatedCandidateStory[];
}

const FILE_LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const CENTER_SQ_NAMES = ['d4', 'e4', 'd5', 'e5'] as const;
const KINGSIDE_WEAK_WHITE = new Set(['c5', 'b4', 'h4', 'g3', 'f2']);
const KINGSIDE_WEAK_BLACK = new Set(['c4', 'b5', 'h5', 'g6', 'f7']);

function toSan(fen: string, uci: string): string {
  if (!uci) return '—';
  return playUciOnFen(fen, uci)?.san ?? uci;
}

/**
 * Inspects the actual board transition of a candidate move so each candidate receives
 * a concrete, non-repetitive grandmaster-style strategic or tactical characterization.
 */
function describeBoardMotif(
  fen: string,
  uci: string,
  moveSan: string,
  candidateIndex: number,
  isNl: boolean
): string | null {
  const beforePos = getPositionFromFen(fen);
  const played = playUciOnFen(fen, uci);
  if (!beforePos || !played) return null;
  const afterPos = getPositionFromFen(played.fen);
  if (!afterPos) return null;

  const fromSq = parseSquare(played.from);
  const toSq = parseSquare(played.to);
  if (fromSq === undefined || toSq === undefined) return null;

  const movedPiece = beforePos.board.get(fromSq);
  const capturedPiece = beforePos.board.get(toSq);
  if (!movedPiece) return null;

  const isWhite = movedPiece.color === 'white';
  const enemyColor = isWhite ? 'black' : 'white';

  // 1. Castling
  if (moveSan === 'O-O' || moveSan === 'O-O-O') {
    const longSide = moveSan === 'O-O-O';
    return isNl
      ? longSide
        ? 'brengt de koning naar de damevleugel en zet direct een toren op de centrale lijn'
        : 'brengt de koning in veiligheid en verbindt de zware stukken'
      : longSide
        ? 'tucks the king queenside while activating a rook on the central file'
        : 'secures king safety and brings the kingside rook into play';
  }

  // 2. Direct check
  if (moveSan.includes('#') || moveSan.includes('+')) {
    return isNl
      ? `geeft direct schaak vanaf ${played.to} en dwingt de vijandelijke koning tot concessies`
      : `delivers an immediate check from ${played.to}, forcing a concession from the enemy king`;
  }

  // 3. Captures
  if (capturedPiece || moveSan.includes('x')) {
    const roleLabel =
      capturedPiece?.role === 'pawn'
        ? isNl
          ? 'de pion'
          : 'the pawn'
        : capturedPiece?.role === 'knight'
          ? isNl
            ? 'het paard'
            : 'the knight'
          : capturedPiece?.role === 'bishop'
            ? isNl
              ? 'de loper'
              : 'the bishop'
            : capturedPiece?.role === 'rook'
              ? isNl
                ? 'de toren'
                : 'the rook'
              : capturedPiece?.role === 'queen'
                ? isNl
                  ? 'de dame'
                  : 'the queen'
                : isNl
                  ? 'materiaal'
                  : 'material';
    return isNl
      ? `slaat ${roleLabel} op ${played.to} om de structuur in eigen voordeel te verhelderen`
      : `captures ${roleLabel} on ${played.to} to clarify the tension on favorable terms`;
  }

  // 4. Exploiting a weakened enemy f2/f7 king diagonal (e.g. 1. e4 e5 2. f3 -> ...Bc5 / ...Qh4+)
  const enemyKingSq = beforePos.board.kingOf(enemyColor);
  const enemyFStartSq = isWhite ? parseSquare('f7') : parseSquare('f2');
  const enemyFPawnMissing =
    enemyFStartSq !== undefined && beforePos.board.get(enemyFStartSq)?.role !== 'pawn';
  const enemyUncastled = isWhite ? enemyKingSq === 60 : enemyKingSq === 4;
  if (
    (movedPiece.role === 'bishop' || movedPiece.role === 'queen') &&
    enemyFPawnMissing &&
    enemyUncastled &&
    (isWhite ? KINGSIDE_WEAK_BLACK.has(played.to) : KINGSIDE_WEAK_WHITE.has(played.to))
  ) {
    const diagLabel = isWhite ? 'a2–g8' : 'a7–g1';
    return isNl
      ? `bezet direct de verzwakte ${diagLabel}-diagonaal richting de kwetsbare koningsvleugel`
      : `seizes the weakened ${diagLabel} diagonal targeting the exposed enemy kingside`;
  }

  // 5. Developing minor pieces & contesting specific central squares / pawns
  if (movedPiece.role === 'knight' || movedPiece.role === 'bishop') {
    const attackedCenterPawns: string[] = [];
    const defendedCenterPawns: string[] = [];
    const controlledCenterSquares: string[] = [];

    for (const cName of CENTER_SQ_NAMES) {
      const cSq = parseSquare(cName);
      if (cSq === undefined) continue;
      const beforeAtt = beforePos
        .kingAttackers(cSq, movedPiece.color, beforePos.board.occupied)
        .size();
      const afterAtt = afterPos
        .kingAttackers(cSq, movedPiece.color, afterPos.board.occupied)
        .size();
      if (afterAtt > beforeAtt) {
        const occ = afterPos.board.get(cSq);
        if (occ && occ.color === enemyColor && occ.role === 'pawn') {
          attackedCenterPawns.push(cName);
        } else if (occ && occ.color === movedPiece.color && occ.role === 'pawn') {
          defendedCenterPawns.push(cName);
        } else {
          controlledCenterSquares.push(cName);
        }
      }
    }

    if (movedPiece.role === 'knight') {
      if (attackedCenterPawns.length > 0) {
        const target = attackedCenterPawns[0];
        return isNl
          ? `ontwikkelt actief naar ${played.to} met directe druk op de centrumpion op ${target}`
          : `develops actively to ${played.to} with immediate pressure against the ${target} pawn`;
      }
      if (defendedCenterPawns.length > 0 && controlledCenterSquares.length > 0) {
        return isNl
          ? `versterkt ${defendedCenterPawns[0]} en neemt het sleutelveld ${controlledCenterSquares[0]} onder controle`
          : `reinforces ${defendedCenterPawns[0]} while asserting control over the central ${controlledCenterSquares[0]} square`;
      }
      if (controlledCenterSquares.length > 0) {
        return isNl
          ? `ontwikkelt het paard naar ${played.to} voor extra greep op ${controlledCenterSquares.join(' en ')}`
          : `brings the knight to ${played.to} to contest ${controlledCenterSquares.join(' and ')}`;
      }
    }

    if (movedPiece.role === 'bishop') {
      if (attackedCenterPawns.length > 0 || controlledCenterSquares.length > 0) {
        const focusSq = attackedCenterPawns[0] ?? controlledCenterSquares[0];
        return isNl
          ? `activeert de loper via ${played.to} met zicht op het centrale veld ${focusSq}`
          : `activates the bishop along ${played.to} bearing down on the central ${focusSq} square`;
      }
    }
  }

  // 6. Central or passed pawn advance
  if (movedPiece.role === 'pawn') {
    if (CENTER_SQ_NAMES.includes(played.to as (typeof CENTER_SQ_NAMES)[number])) {
      return isNl
        ? `daagt het centrum direct uit met een actieve pionopmars naar ${played.to}`
        : `challenges the center directly with a thematic pawn strike on ${played.to}`;
    }
    const afterTel = analyzePositionTelemetry(played.fen, isNl ? 'nl' : 'en');
    const ownPassed = isWhite ? afterTel?.pawns.whitePassed : afterTel?.pawns.blackPassed;
    if (ownPassed?.includes(played.to)) {
      return isNl
        ? `zet de vrijpion door naar ${played.to} om vijandelijke stukken te binden`
        : `pushes the passed pawn to ${played.to} to tie down enemy defenders`;
    }
  }

  // 7. Rook claiming an open or half-open file
  if (movedPiece.role === 'rook') {
    const beforeTel = analyzePositionTelemetry(fen, isNl ? 'nl' : 'en');
    const destFile = FILE_LETTERS[squareFile(toSq)];
    if (beforeTel?.openFiles.includes(destFile)) {
      return isNl
        ? `bezet de open ${destFile}-lijn met de toren`
        : `claims the open ${destFile}-file with the rook`;
    }
    const halfOpen = isWhite ? beforeTel?.halfOpenWhiteFiles : beforeTel?.halfOpenBlackFiles;
    if (halfOpen?.includes(destFile)) {
      return isNl
        ? `zet druk langs de halfopen ${destFile}-lijn`
        : `aligns the rook along the half-open ${destFile}-file`;
    }
  }

  // 8. Varied GM-secondant positional fallback indexed by candidate slot (never repeats across 1..3)
  const fallbackPool = isNl
    ? [
        `verbetert de stukkencoördinatie vanuit ${played.to} zonder zwaktes te maken`,
        `houdt de structuur flexibel en bereidt verdere mobilisatie voor via ${played.to}`,
        `consolideert de eigen stelling met een geduldige opbouwzet naar ${played.to}`,
      ]
    : [
        `improves piece coordination via ${played.to} without conceding structural targets`,
        `keeps the structure flexible while preparing clean mobilization through ${played.to}`,
        `consolidates the position with a patient prophylactic regrouping to ${played.to}`,
      ];
  return fallbackPool[candidateIndex % fallbackPool.length];
}

function translateEngineReason(
  reason: string | undefined,
  boardMotif: string | null,
  candidateIndex: number,
  isNl: boolean
): string {
  const r = (reason ?? '').toLowerCase();
  if (r.includes('deep tactical')) {
    return boardMotif
      ? isNl
        ? `${boardMotif}, ondersteund door een diepe tactische pointe`
        : `${boardMotif}, backed by a deep tactical point`
      : isNl
        ? 'berust op diepe tactische rekenvarianten'
        : 'relies on deep tactical calculation';
  }
  if (r.includes('only-move')) {
    return isNl
      ? 'dwingt de tegenstander tot een smalle enige verdediging'
      : 'forces the opponent onto a narrow only-move defense';
  }
  if (r.includes('tightrope')) {
    return isNl
      ? 'vraagt uiterste precisie op een smal tactisch koord'
      : 'walks a narrow tactical tightrope requiring exact follow-ups';
  }
  if (r.includes('material') || r.includes('exchange')) {
    return (
      boardMotif ??
      (isNl
        ? 'draait om concreet materiaalvoordeel of een gunstige afruil'
        : 'centers on concrete material gain or a favorable exchange')
    );
  }
  if (r.includes('sharp')) {
    return boardMotif
      ? isNl
        ? `${boardMotif} en opent scherpe verwikkelingen`
        : `${boardMotif} while inviting sharp complications`
      : isNl
        ? 'opent scherpe, concrete verwikkelingen'
        : 'opens sharp, concrete complications';
  }
  if (r.includes('king attack') || r.includes('check')) {
    return (
      boardMotif ??
      (isNl
        ? 'richt zich op een directe aanval tegen de vijandelijke koning'
        : 'targets a direct initiative against the enemy king')
    );
  }
  if (boardMotif) {
    return boardMotif;
  }
  const solidFallbacks = isNl
    ? [
        'behoudt gezonde harmonie tussen de stukken',
        'bouwt het initiatief gecontroleerd en zonder onnodig risico uit',
        'biedt een solide, overzichtelijke stellingvoering',
      ]
    : [
        'maintains healthy harmony across all pieces',
        'builds the initiative smoothly without structural risk',
        'offers a clean, well-controlled strategic continuation',
      ];
  return solidFallbacks[candidateIndex % solidFallbacks.length];
}

function describeCandidate(
  cand: ShamataStudioCandidate,
  candidateIndex: number,
  fen: string,
  isNl: boolean,
  reportDepth?: number,
  pvLine?: PvLine
): TranslatedCandidateStory {
  const moveSan = toSan(fen, cand.move);
  const riskLevel: 'low' | 'medium' | 'high' =
    cand.risk >= 65 ? 'high' : cand.risk >= 35 ? 'medium' : 'low';
  const boardMotif = describeBoardMotif(fen, cand.move, moveSan, candidateIndex, isNl);
  const reasonText = translateEngineReason(cand.reason, boardMotif, candidateIndex, isNl);

  const extras: string[] = [];
  if (cand.computer_move) {
    extras.push(
      isNl
        ? 'typische computerzet die aan het bord lastig zuiver te berekenen is'
        : 'typical engine resource that is demanding to calculate over the board'
    );
  }
  if (cand.depth_jump >= 40) {
    const d = pvLine?.depth ?? reportDepth;
    const depthLabel = d
      ? isNl
        ? `diepte ${d}`
        : `depth ${d}`
      : isNl
        ? 'grotere rekendiepte'
        : 'deeper search';
    extras.push(
      isNl
        ? `toont zijn volle kracht pas rond ${depthLabel}`
        : `reveals its full strength only around ${depthLabel}`
    );
  }
  if (cand.opp_gap >= 80) {
    extras.push(
      isNl
        ? 'stelt de tegenstander voor lastige praktische keuzes'
        : 'poses awkward practical decisions for the opponent'
    );
  }
  if (typeof cand.fragility === 'number' && cand.fragility >= 55) {
    extras.push(
      isNl
        ? 'vereist nauwkeurige vervolgzetten zonder foutmarge'
        : 'demands accurate follow-up moves with little margin for error'
    );
  }

  // Optional short concrete continuation preview (2-3 plies) when available
  const rawPv = pvLine?.uciMoves?.length ? pvLine.uciMoves : cand.pv;
  const pvSans =
    rawPv && rawPv.length >= 2 ? uciPvToSan(fen, rawPv.slice(0, 3)).sanMoves : [];
  const pvHint =
    pvSans.length >= 2
      ? isNl
        ? ` (bijv. ${pvSans.join(' ')})`
        : ` (e.g. ${pvSans.join(' ')})`
      : '';

  const riskText =
    riskLevel === 'high'
      ? isNl
        ? 'Hoog risico'
        : 'High risk'
      : riskLevel === 'medium'
        ? isNl
          ? 'Beheersbaar risico'
          : 'Manageable risk'
        : isNl
          ? 'Laag risico'
          : 'Low risk';

  const summary =
    extras.length > 0
      ? `${moveSan} ${reasonText}${pvHint}; ${extras.join(', ')}. ${riskText}.`
      : `${moveSan} ${reasonText}${pvHint}. ${riskText}.`;

  return {
    moveSan,
    moveUci: cand.move,
    riskLevel,
    riskScore: cand.risk,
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
      ? 'Kritieke stelling op het scherp van de snede — één onnauwkeurigheid kan direct beslissend zijn.'
      : 'Critical knife-edge position — a single inaccuracy can decide the game immediately.';
  } else if (s >= 55) {
    headline = isNl
      ? 'Scherpe, tactische strijd — concrete rekenvarianten wegen zwaarder dan algemene principes.'
      : 'Sharp tactical struggle — concrete calculation outweighs general positional rules.';
  } else if (s >= 30) {
    headline = isNl
      ? 'Dynamisch evenwicht — strategische planvorming gaat hand in hand met tactische alertheid.'
      : 'Dynamic balance — strategic planning goes hand in hand with tactical alertness.';
  } else {
    headline = isNl
      ? 'Beheerste, positionele stelling — gezonde structuur zonder onmiddellijke tactische dreigingen.'
      : 'Controlled positional phase — sound structure without immediate tactical danger.';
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
      ? `Objectief ligt de verwachting op ${objW}% winst (${objD}% remise, ${objL}% verlies), maar aan het bord verschuift dit in praktisch spel naar ${humW}% winst (${humD}% remise, ${humL}% verlies).`
      : `Objectively the expectation stands at ${objW}% win (${objD}% draw, ${objL}% loss), yet over the board practical chances shift to ${humW}% win (${humD}% draw, ${humL}% loss).`;
  } else {
    practicalSummary = isNl
      ? `De objectieve evaluatie en de praktische menselijke kansen aan het bord lopen vrijwel gelijk op (${humW}% winst, ${humD}% remise, ${humL}% verlies).`
      : `Objective evaluation and practical over-the-board chances closely align (${humW}% win, ${humD}% draw, ${humL}% loss).`;
  }

  const engSan = toSan(fen, report.engine_move);
  const humSan = toSan(fen, report.human_move);
  const choiceSummary =
    report.engine_move && report.human_move && report.engine_move !== report.human_move
      ? isNl
        ? `Objectief kiest de engine ${engSan}, maar voor praktisch partijspel verdient ${humSan} de voorkeur als stabielere menselijke voortzetting.`
        : `Objectively the engine prefers ${engSan}, whereas ${humSan} offers the cleaner and more reliable practical choice over the board.`
      : isNl
        ? `De objectieve hoofdvariant met ${engSan} is tegelijk ook de meest natuurlijke en betrouwbare praktische zet.`
        : `The objective top choice ${engSan} also stands out as the cleanest practical continuation.`;

  return {
    headline,
    practicalSummary,
    choiceSummary,
    candidateStories: report.candidates.slice(0, 3).map((c, idx) => {
      const line = pvLines?.find((l) => l.uciMoves[0] === c.move);
      return describeCandidate(c, idx, fen, isNl, report.depth, line);
    }),
  };
}
