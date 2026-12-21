import { parseSquare } from 'chessops';
import type { LanguageId } from '../types/chess';
import { getPositionFromFen, playUciOnFen, uciPvToSan } from './chessRules';
import { analyzePositionTelemetry } from './positionTelemetry';

export type EvalTransitionBucket =
  | 'mate_flip'
  | 'allowed_mate'
  | 'winning_to_lost'
  | 'winning_to_equal'
  | 'winning_stays_winning'
  | 'equal_to_lost'
  | 'equal_to_worse'
  | 'worse_to_lost'
  | 'slight_imprecision';

export interface SecondantMoveContext {
  ply: number;
  moveNumber: number;
  isWhiteMove: boolean;
  san: string;
  uci?: string;
  classification: 'inaccuracy' | 'mistake' | 'blunder';
  beforeFen: string;
  afterFen: string;
  beforeCpWhite: number;
  afterCpWhite: number;
  beforeMateWhite: number | null;
  afterMateWhite: number | null;
  beforeLabel: string;
  afterLabel: string;
  lossCp: number;
  bestMoveUci?: string;
  beforePvUci?: string[];
  afterPvUci?: string[];
}

export interface SecondantCommentaryResult {
  winLossPct: number;
  bucket: EvalTransitionBucket;
  headline: string;
  broadcastComment: string | null;
  refutationClause: string | null;
}

/**
 * Empirical Lichess/Shamata Win% curve from the mover's perspective (0..100).
 */
export function computeMoverWinPercent(
  scoreCpWhite: number,
  scoreMateWhite: number | null,
  isWhiteMove: boolean
): number {
  if (scoreMateWhite !== null && scoreMateWhite !== 0) {
    const moverMate = isWhiteMove ? scoreMateWhite : -scoreMateWhite;
    return moverMate > 0 ? 100 : 0;
  }
  const moverCp = isWhiteMove ? scoreCpWhite : -scoreCpWhite;
  const clamped = Math.max(-1200, Math.min(1200, moverCp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export function classifyEvalTransition(ctx: SecondantMoveContext): EvalTransitionBucket {
  const sign = ctx.isWhiteMove ? 1 : -1;
  const moverBeforeCp = ctx.beforeCpWhite * sign;
  const moverAfterCp = ctx.afterCpWhite * sign;
  const moverBeforeMate =
    ctx.beforeMateWhite !== null && ctx.beforeMateWhite !== 0
      ? ctx.beforeMateWhite * sign
      : null;
  const moverAfterMate =
    ctx.afterMateWhite !== null && ctx.afterMateWhite !== 0
      ? ctx.afterMateWhite * sign
      : null;

  if (moverBeforeMate !== null && moverBeforeMate > 0) {
    if (moverAfterMate === null || moverAfterMate < 0) {
      return 'mate_flip';
    }
  }
  if (
    (moverBeforeMate === null || moverBeforeMate >= 0) &&
    moverAfterMate !== null &&
    moverAfterMate < 0
  ) {
    return 'allowed_mate';
  }
  if (moverBeforeCp >= 260 && moverAfterCp >= 185) {
    return 'winning_stays_winning';
  }
  if (moverBeforeCp >= 150 && moverAfterCp <= -120) {
    return 'winning_to_lost';
  }
  if (moverBeforeCp >= 150 && moverAfterCp > -120 && moverAfterCp <= 85) {
    return 'winning_to_equal';
  }
  if (moverBeforeCp > -140 && moverBeforeCp < 150 && moverAfterCp <= -175) {
    return 'equal_to_lost';
  }
  if (ctx.classification === 'inaccuracy' && ctx.lossCp < 100) {
    return 'slight_imprecision';
  }
  if (moverBeforeCp > -140 && moverBeforeCp < 150 && moverAfterCp <= -60) {
    return 'equal_to_worse';
  }
  if (moverBeforeCp <= -80 && moverAfterCp <= moverBeforeCp - 105) {
    return 'worse_to_lost';
  }
  if (ctx.classification === 'blunder') {
    return moverAfterCp >= 185 ? 'winning_stays_winning' : 'equal_to_lost';
  }
  if (ctx.classification === 'mistake') {
    return 'equal_to_worse';
  }
  return 'slight_imprecision';
}

function hashString(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (h * 31 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function formatCompactSanLine(
  startFen: string,
  uciMoves: string[] | undefined,
  maxPlies = 3
): string[] {
  if (!uciMoves || uciMoves.length === 0) return [];
  return uciPvToSan(startFen, uciMoves.slice(0, maxPlies)).sanMoves;
}

function pieceName(role: string, isNl: boolean): string {
  switch (role) {
    case 'knight':
      return isNl ? 'het paard' : 'the knight';
    case 'bishop':
      return isNl ? 'de loper' : 'the bishop';
    case 'rook':
      return isNl ? 'de toren' : 'the rook';
    case 'queen':
      return isNl ? 'de dame' : 'the queen';
    case 'pawn':
      return isNl ? 'de pion' : 'the pawn';
    default:
      return isNl ? 'het stuk' : 'the piece';
  }
}

/**
 * Extracts a concrete, board-verified chess reason why the played move erred.
 */
function diagnoseConcreteMotif(ctx: SecondantMoveContext, isNl: boolean): string | null {
  const beforeTel = analyzePositionTelemetry(ctx.beforeFen, isNl ? 'nl' : 'en');
  const afterTel = analyzePositionTelemetry(ctx.afterFen, isNl ? 'nl' : 'en');
  const afterPos = getPositionFromFen(ctx.afterFen);
  const beforePos = getPositionFromFen(ctx.beforeFen);

  const punishSans = formatCompactSanLine(ctx.afterFen, ctx.afterPvUci, 3);
  const firstPunishSan = punishSans[0];
  const firstPunishUci = ctx.afterPvUci?.[0]?.trim();

  // 1. Direct tactical refutation in opponent's immediate reply
  if (firstPunishSan && firstPunishUci && afterPos) {
    if (firstPunishSan.includes('#')) {
      return isNl
        ? `laat direct mat toe via ${punishSans.join(' ')}`
        : `walks straight into mate via ${punishSans.join(' ')}`;
    }
    const targetSqStr = firstPunishUci.slice(2, 4);
    const targetSq = parseSquare(targetSqStr);
    const capturedPiece = targetSq !== undefined ? afterPos.board.get(targetSq) : undefined;
    if (firstPunishSan.includes('+') && punishSans.length >= 2) {
      return isNl
        ? `loopt in het dwingende tussenschaak ${punishSans.slice(0, 2).join(' ')}`
        : `allows the forcing check sequence ${punishSans.slice(0, 2).join(' ')}`;
    }
    if (capturedPiece && capturedPiece.role !== 'king') {
      const pName = pieceName(capturedPiece.role, isNl);
      const lineStr = punishSans.slice(0, 3).join(' ');
      return isNl
        ? `laat ${pName} op ${targetSqStr} tactisch kwetsbaar voor ${lineStr}`
        : `leaves ${pName} on ${targetSqStr} tactically exposed to ${lineStr}`;
    }
  }

  // 2. Newly created undefended/hanging piece of the mover
  if (beforeTel && afterTel && afterPos) {
    const moverColor = ctx.isWhiteMove ? 'white' : 'black';
    const prevHanging = new Set(beforeTel.hangingSquares);
    const newHanging = afterTel.hangingSquares.filter((sqStr) => {
      if (prevHanging.has(sqStr)) return false;
      const sq = parseSquare(sqStr);
      const p = sq !== undefined ? afterPos.board.get(sq) : undefined;
      return Boolean(p && p.color === moverColor && p.role !== 'pawn');
    });
    if (newHanging.length > 0) {
      const sqStr = newHanging[0];
      const sq = parseSquare(sqStr);
      const p = sq !== undefined ? afterPos.board.get(sq) : undefined;
      const pName = p ? pieceName(p.role, isNl) : isNl ? 'een stuk' : 'a piece';
      return isNl
        ? `laat ${pName} op ${sqStr} ongedekt achter`
        : `leaves ${pName} on ${sqStr} undefended`;
    }
  }

  // 3. King-diagonal / f-pawn weakening with uncastled king
  const playedUci = (ctx.uci ?? '').toLowerCase();
  if (beforePos) {
    const kingSq = beforePos.board.kingOf(ctx.isWhiteMove ? 'white' : 'black');
    const uncastled = ctx.isWhiteMove ? kingSq === 4 : kingSq === 60;
    if (
      uncastled &&
      ((ctx.isWhiteMove && (playedUci === 'f2f3' || playedUci === 'f2f4' || playedUci === 'g2g4')) ||
        (!ctx.isWhiteMove && (playedUci === 'f7f6' || playedUci === 'f7f5' || playedUci === 'g7g5')))
    ) {
      return isNl
        ? 'verzwakt de kwetsbare koningsdiagonaal voordat de koning gerokeerd is'
        : 'loosens the vulnerable king diagonal while the king remains uncastled';
    }
  }

  // 4. Structural concessions (bishop pair, opponent passed pawn, pawn islands, center)
  if (beforeTel && afterTel) {
    const moverHasBpBefore = ctx.isWhiteMove
      ? beforeTel.bishopPair.white
      : beforeTel.bishopPair.black;
    const moverHasBpAfter = ctx.isWhiteMove
      ? afterTel.bishopPair.white
      : afterTel.bishopPair.black;
    if (moverHasBpBefore && !moverHasBpAfter) {
      return isNl
        ? 'geeft het loperpaar uit handen zonder voldoende dynamische compensatie'
        : 'parts with the bishop pair without sufficient dynamic compensation';
    }

    const oppPassedBefore = new Set(
      ctx.isWhiteMove ? beforeTel.pawns.blackPassed : beforeTel.pawns.whitePassed
    );
    const oppPassedAfter = (
      ctx.isWhiteMove ? afterTel.pawns.blackPassed : afterTel.pawns.whitePassed
    ).filter((sq) => !oppPassedBefore.has(sq));
    if (oppPassedAfter.length > 0) {
      return isNl
        ? `staat een gevaarlijke vrijpion toe op ${oppPassedAfter[0]}`
        : `allows a dangerous passed pawn on ${oppPassedAfter[0]}`;
    }

    const ownIsoBefore = new Set(
      ctx.isWhiteMove ? beforeTel.pawns.whiteIsolated : beforeTel.pawns.blackIsolated
    );
    const ownIsoAfter = (
      ctx.isWhiteMove ? afterTel.pawns.whiteIsolated : afterTel.pawns.blackIsolated
    ).filter((sq) => !ownIsoBefore.has(sq));
    if (ownIsoAfter.length > 0) {
      return isNl
        ? `creëert een geïsoleerde pionzwakte op ${ownIsoAfter[0]}`
        : `creates an isolated pawn target on ${ownIsoAfter[0]}`;
    }

    const centerBefore = ctx.isWhiteMove
      ? beforeTel.centerControl.white - beforeTel.centerControl.black
      : beforeTel.centerControl.black - beforeTel.centerControl.white;
    const centerAfter = ctx.isWhiteMove
      ? afterTel.centerControl.white - afterTel.centerControl.black
      : afterTel.centerControl.black - afterTel.centerControl.white;
    if (centerBefore - centerAfter >= 3) {
      return isNl
        ? 'geeft belangrijke greep op de centrale velden prijs'
        : 'surrenders valuable grip over the central squares';
    }
  }

  // 5. Opponent concrete reply line fallback
  if (punishSans.length >= 2) {
    const lineStr = punishSans.join(' ');
    return isNl
      ? `geeft de tegenstander sterk tegenspel na ${lineStr}`
      : `hands the opponent strong counterplay via ${lineStr}`;
  }

  return null;
}

export class SecondantCommentaryTracker {
  private lastPickerByBucket = new Map<string, number>();

  private pickVariant<T>(bucketKey: string, seed: number, variants: T[]): T {
    if (variants.length <= 1) return variants[0];
    let idx = seed % variants.length;
    const prev = this.lastPickerByBucket.get(bucketKey);
    if (prev !== undefined && idx === prev) {
      idx = (idx + 1) % variants.length;
    }
    this.lastPickerByBucket.set(bucketKey, idx);
    return variants[idx];
  }

  public evaluateMove(ctx: SecondantMoveContext, lang: LanguageId): SecondantCommentaryResult {
    const isNl = lang === 'nl';
    const winBefore = computeMoverWinPercent(
      ctx.beforeCpWhite,
      ctx.beforeMateWhite,
      ctx.isWhiteMove
    );
    const winAfter = computeMoverWinPercent(
      ctx.afterCpWhite,
      ctx.afterMateWhite,
      ctx.isWhiteMove
    );
    const winLossPct = Math.max(0, winBefore - winAfter);
    const bucket = classifyEvalTransition(ctx);
    const seed = ctx.ply * 7 + hashString(ctx.san);
    const movePrefix = `${ctx.moveNumber}.${ctx.isWhiteMove ? '' : '..'} ${ctx.san}`;
    const evalShift = `(${ctx.beforeLabel} → ${ctx.afterLabel})`;

    // 1. Context-aware Turning-Point Headline
    const headlineTag = this.buildHeadlineTag(bucket, ctx.classification, isNl);
    const headline = `${movePrefix}: ${headlineTag} ${evalShift}`;

    // 2. GM-Secondant Broadcast Note
    const motif = diagnoseConcreteMotif(ctx, isNl);
    const broadcastComment = this.buildBroadcastNote(ctx, bucket, motif, evalShift, seed, isNl);

    // 3. Concrete Better Continuation / Refutation Clause
    const refutationClause = this.buildRefutationClause(ctx, isNl);

    return {
      winLossPct,
      bucket,
      headline,
      broadcastComment,
      refutationClause,
    };
  }

  private buildHeadlineTag(
    bucket: EvalTransitionBucket,
    classification: 'inaccuracy' | 'mistake' | 'blunder',
    isNl: boolean
  ): string {
    switch (bucket) {
      case 'mate_flip':
        return isNl ? 'gemist mat wordt eigen matnet' : 'missed mate flips into mating net';
      case 'allowed_mate':
        return isNl ? 'laat beslissende mataanval toe' : 'allows forced mating attack';
      case 'winning_to_lost':
        return isNl ? 'dramatische ommekeer' : 'dramatic turnaround';
      case 'winning_to_equal':
        return isNl ? 'geeft winnend voordeel uit handen' : 'lets winning advantage slip';
      case 'winning_stays_winning':
        return isNl
          ? 'technische onnauwkeurigheid in gewonnen stelling'
          : 'technical imprecision in winning position';
      case 'equal_to_lost':
        return isNl ? 'beslissende misgreep' : 'decisive blunder';
      case 'worse_to_lost':
        return isNl ? 'breekt onder verdedigende druk' : 'falters under defensive pressure';
      case 'equal_to_worse':
        return classification === 'blunder'
          ? isNl
            ? 'zware positionele concessie'
            : 'major positional concession'
          : isNl
            ? 'geeft het initiatief prijs'
            : 'cedes the initiative';
      case 'slight_imprecision':
      default:
        return isNl ? 'subtiel tempoverlies' : 'subtle inaccuracy';
    }
  }

  private buildBroadcastNote(
    ctx: SecondantMoveContext,
    bucket: EvalTransitionBucket,
    motif: string | null,
    evalShift: string,
    seed: number,
    isNl: boolean
  ): string | null {
    // Suppress minor <65cp noise so scoresheets stay readable like a real GM book
    if (ctx.classification === 'inaccuracy' && ctx.lossCp < 65 && bucket === 'slight_imprecision') {
      return null;
    }

    const motifSuffix = motif ? (isNl ? ` en ${motif}` : ` and ${motif}`) : '';
    const motifClause = motif ? (isNl ? ` — ${ctx.san} ${motif}` : ` — ${ctx.san} ${motif}`) : '';

    if (bucket === 'mate_flip' || bucket === 'allowed_mate') {
      const pool = isNl
        ? [
            `Kritiek moment: ${ctx.san} mist de verdediging${motifSuffix} ${evalShift}.`,
            `Tactische kortsluiting: na ${ctx.san} slaat de mataanval door ${evalShift}${motifClause}.`,
            `Beslissend keerpunt: ${ctx.san} opent de deur naar een geforceerd matnet ${evalShift}.`,
          ]
        : [
            `Critical moment: ${ctx.san} misses the tactical defense${motifSuffix} ${evalShift}.`,
            `Tactical collapse: ${ctx.san} allows a forced mating sequence ${evalShift}${motifClause}.`,
            `Decisive turning point: ${ctx.san} walks into a mating net ${evalShift}.`,
          ];
      return this.pickVariant('mate', seed, pool);
    }

    if (bucket === 'winning_stays_winning') {
      const pool = isNl
        ? [
            ` onnauwkeurige afwikkeling: ${ctx.san} behoudt een winnende stelling maar maakt de techniek omslachtiger${motifSuffix} ${evalShift}.`.trim(),
            `Slordige realisatie: ${ctx.san} geeft een deel van de marge terug ${evalShift}, al blijft het voordeel overtuigend.`,
            `Praktische kanttekening: ${ctx.san} is niet de meest directe winstweg${motifClause} ${evalShift}.`,
            `Technische hapering: met ${ctx.san} blijft de partij gewonnen, maar een strakkere voortzetting had elk tegenspel uitgesloten ${evalShift}.`,
          ]
        : [
            `Imprecise conversion: ${ctx.san} keeps a winning position yet prolongs the technical task${motifSuffix} ${evalShift}.`,
            `Loose realization: ${ctx.san} hands back part of the margin ${evalShift}, though the advantage remains decisive.`,
            `Technical note: ${ctx.san} misses the cleanest finish${motifClause} ${evalShift}.`,
            `Conversion slip: ${ctx.san} retains a winning edge but needlessly allows practical resistance ${evalShift}.`,
          ];
      return this.pickVariant('winning_stays_winning', seed, pool);
    }

    if (bucket === 'winning_to_lost' || bucket === 'equal_to_lost') {
      const pool = isNl
        ? [
            `Keerpunt: ${ctx.san} kantelt de partij volledig${motifSuffix} ${evalShift}.`,
            `Zware misrekening: met ${ctx.san} glipt de controle direct uit handen ${evalShift}${motifClause}.`,
            `Kritieke fout op een sleutelmoment: ${ctx.san} wordt direct afgestraft ${evalShift}${motifClause}.`,
            `Beslissende wending: ${ctx.san} verandert een speelbare strijd in een verloren stelling ${evalShift}${motifClause}.`,
          ]
        : [
            `Turning point: ${ctx.san} tips the balance decisively${motifSuffix} ${evalShift}.`,
            `Costly miscalculation: ${ctx.san} loses control of the position at once ${evalShift}${motifClause}.`,
            `Critical error at a key juncture: ${ctx.san} runs into concrete refutation ${evalShift}${motifClause}.`,
            `Decisive swing: ${ctx.san} turns a playable fight into a lost position ${evalShift}${motifClause}.`,
          ];
      return this.pickVariant('lost_turnaround', seed, pool);
    }

    if (bucket === 'winning_to_equal') {
      const pool = isNl
        ? [
            `Gemiste kans: ${ctx.san} laat de tegenstander terug in de partij${motifSuffix} ${evalShift}.`,
            `Het winnende overwicht verdampt na ${ctx.san} ${evalShift}${motifClause}.`,
            `Keerpunt in de realisatiefase: ${ctx.san} geeft het opgebouwde voordeel prijs ${evalShift}${motifClause}.`,
            `Onnodige concessie: na ${ctx.san} is de stelling weer volledig in evenwicht ${evalShift}.`,
          ]
        : [
            `Missed opportunity: ${ctx.san} lets the opponent off the hook${motifSuffix} ${evalShift}.`,
            `The winning advantage evaporates after ${ctx.san} ${evalShift}${motifClause}.`,
            `Pivotal slip: ${ctx.san} relinquishes the hard-earned edge back to equality ${evalShift}${motifClause}.`,
            `Unforced concession: ${ctx.san} allows the defense to equalize completely ${evalShift}.`,
          ];
      return this.pickVariant('winning_to_equal', seed, pool);
    }

    if (bucket === 'worse_to_lost') {
      const pool = isNl
        ? [
            `Onder zware druk bezwijkt de verdediging met ${ctx.san}${motifSuffix} ${evalShift}.`,
            `Verdedigende misstap: ${ctx.san} versnelt de doorbraak van de tegenstander ${evalShift}${motifClause}.`,
            `Na ${ctx.san} is taaie tegenstand nauwelijks nog mogelijk ${evalShift}${motifClause}.`,
            `De stelling was al lastig, maar ${ctx.san} maakt de schade onherstelbaar ${evalShift}.`,
          ]
        : [
            `Under heavy pressure the defense cracks with ${ctx.san}${motifSuffix} ${evalShift}.`,
            `Defensive slip: ${ctx.san} accelerates the opponent's breakthrough ${evalShift}${motifClause}.`,
            `After ${ctx.san} stubborn resistance becomes practically impossible ${evalShift}${motifClause}.`,
            `Already in a difficult spot, ${ctx.san} pushes the position beyond repair ${evalShift}.`,
          ];
      return this.pickVariant('worse_to_lost', seed, pool);
    }

    if (bucket === 'equal_to_worse') {
      const pool = isNl
        ? [
            `Positionele misstap: ${ctx.san} draagt het initiatief over${motifSuffix} ${evalShift}.`,
            `Met ${ctx.san} krijgt de tegenstander langdurige druk ${evalShift}${motifClause}.`,
            `Onnauwkeurige planvorming: ${ctx.san} verstoort de harmonie tussen de stukken ${evalShift}${motifClause}.`,
            `Na ${ctx.san} kantelt het strategische evenwicht in het voordeel van de overzijde ${evalShift}.`,
          ]
        : [
            `Positional misstep: ${ctx.san} hands over the initiative${motifSuffix} ${evalShift}.`,
            `With ${ctx.san} the opponent gains lasting pressure ${evalShift}${motifClause}.`,
            `Inaccurate plan: ${ctx.san} disrupts piece coordination at an awkward moment ${evalShift}${motifClause}.`,
            `After ${ctx.san} the strategic balance tilts clearly toward the opponent ${evalShift}.`,
          ];
      return this.pickVariant('equal_to_worse', seed, pool);
    }

    // slight_imprecision (lossCp >= 65)
    const pool = isNl
      ? [
          `Kleine onnauwkeurigheid: ${ctx.san} verliest een fractie coördinatie${motifSuffix} ${evalShift}.`,
          `Subtiele concessie: na ${ctx.san} komt de tegenstander net iets makkelijker tot spel ${evalShift}.`,
          `Minder nauwkeurig is ${ctx.san}${motifClause} ${evalShift}.`,
          `Praktische nuance: ${ctx.san} laat de scherpste stellingvoering liggen ${evalShift}.`,
          `Licht tempoverlies met ${ctx.san}, waardoor de druk iets afneemt ${evalShift}.`,
        ]
      : [
          `Slight imprecision: ${ctx.san} loses a touch of coordination${motifSuffix} ${evalShift}.`,
          `Subtle concession: ${ctx.san} allows easier counterplay than necessary ${evalShift}.`,
          `Less accurate is ${ctx.san}${motifClause} ${evalShift}.`,
          `Practical nuance: ${ctx.san} bypasses the most testing continuation ${evalShift}.`,
          `Minor loss of tempo with ${ctx.san}, easing the pressure slightly ${evalShift}.`,
        ];
    return this.pickVariant('slight_imprecision', seed, pool);
  }

  private buildRefutationClause(ctx: SecondantMoveContext, isNl: boolean): string | null {
    const bestUci = ctx.bestMoveUci?.trim().toLowerCase();
    const playedUci = (ctx.uci ?? '').trim().toLowerCase();
    if (!bestUci || bestUci === playedUci) return null;

    const bestMoveLabel = playUciOnFen(ctx.beforeFen, bestUci)?.san ?? ctx.bestMoveUci!.trim();
    const pvSource =
      ctx.beforePvUci &&
      ctx.beforePvUci.length >= 2 &&
      ctx.beforePvUci[0]?.trim().toLowerCase() === bestUci
        ? ctx.beforePvUci.slice(0, 4)
        : [];
    const pvSans = formatCompactSanLine(ctx.beforeFen, pvSource, 4);

    if (pvSans.length >= 2) {
      return isNl
        ? `Beter was ${bestMoveLabel} (${pvSans.join(' ')}).`
        : `Better was ${bestMoveLabel} (${pvSans.join(' ')}).`;
    }
    return isNl ? `Beter was ${bestMoveLabel}.` : `Better was ${bestMoveLabel}.`;
  }
}
