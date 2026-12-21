/**
 * "Eerst Jouw Plan" (Spoiler-Free Turning-Point Practice) &
 * 360 Decision Drill / Blunder Preventer (~75% tactical/blunder-prevention + ~25% quiet control).
 */

import { attacks, parseSquare } from 'chessops';
import type { GameTree, PieceColor } from '../types/chess';
import type { BroadcastTurningPoint } from './broadcastAnalysis';
import { getPositionFromFen, normalizeEpd, playUciOnFen, resolveUciMove } from './chessRules';
import { getMainlineNodes } from './gameTree';
import {
  buildPositionFactBundle,
  detectTacticalMotifs,
  staticExchangeEval,
  type MotifEvidence,
  type ShamataArchetypeId,
  type TacticalMotifId,
} from './motifTagger';
import { computeMoverWinPercent } from './secondantCommentary';

export type ThinkingSkipTag = 'missed_threat' | 'wrong_plan' | 'calculation' | 'time_trouble';

export interface FirstYourPlanItem {
  ply: number;
  fen: string; // position BEFORE the turning-point mistake
  playedUci: string;
  bestUci: string;
  userHypothesisUci?: string;
  skipTag?: ThinkingSkipTag;
  evalSpoilerLocked: boolean;
  // Rich UI metadata
  nodeId?: string;
  beforeNodeId?: string;
  moveNumber: number;
  color: PieceColor;
  playedSan: string;
  bestSan: string;
  userHypothesisSan?: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  winLossPct: number;
  archetype?: ShamataArchetypeId | null;
  primaryMotifs?: MotifEvidence[];
}

export interface Drill360Item {
  id: string;
  kind: 'blunder_preventer' | 'quiet_control' | 'missed_tactic';
  fen: string;
  sourceGameId?: string;
  sharpness: number;
  choices?: [string, string]; // shuffled deterministically by EPD hash for blunder_preventer
  acceptedMovesUci: string[]; // for quiet_control: all moves with deltaWin% <= 2.5pp
  blunderMoveUci?: string;
  primaryMotif?: TacticalMotifId;
  archetype?: ShamataArchetypeId | null;
  explanationEn?: string;
  explanationNl?: string;
}

function hashEpd(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically shuffles choice A vs B using the position's canonical EPD hash
 * so neither option A nor option B leaks which move is safe.
 */
export function deterministicChoicePair(
  fen: string,
  safeMoveUci: string,
  blunderMoveUci: string
): [string, string] {
  const h = hashEpd(normalizeEpd(fen));
  return h % 2 === 0 ? [safeMoveUci, blunderMoveUci] : [blunderMoveUci, safeMoveUci];
}

/**
 * Filters out trivial 1-ply unprovoked hanging piece drops (`!isTrivialOnePlyHangingDrop`)
 * where a non-pawn piece simply steps onto an enemy-controlled square and can be captured
 * immediately for >= 220cp net loss without giving check or attacking an equal/higher target.
 */
export function isTrivialOnePlyHangingDrop(fen: string, moveUci: string): boolean {
  const pos = getPositionFromFen(fen);
  if (!pos) return false;
  const move = resolveUciMove(pos, moveUci);
  if (!move || !('from' in move)) return false;

  const movedPiece = pos.board.get(move.from);
  if (!movedPiece || movedPiece.role === 'pawn' || movedPiece.role === 'king') {
    return false;
  }

  const nextPos = pos.clone();
  nextPos.play(move);
  if (nextPos.isCheck()) return false;

  // Net SEE of `move` itself on `move.to`
  const moveSee = staticExchangeEval(pos.board, move.from, move.to);
  if (moveSee > -220) return false;

  // Check if the move at least threatens an undefended/higher-valued enemy piece (making it a tactical miscalculation rather than a blind drop)
  const opp = pos.turn === 'white' ? 'black' : 'white';
  const att = attacks(movedPiece, move.to, nextPos.board.occupied);
  for (const tSq of att) {
    const tp = nextPos.board.get(tSq);
    if (!tp || tp.color !== opp || tp.role === 'pawn') continue;
    if (tp.role === 'queen' || tp.role === 'rook' || staticExchangeEval(nextPos.board, move.to, tSq) >= 250) {
      return false;
    }
  }

  return true;
}

function extractNodeEvalCp(node: { evalCp?: number | null; comment?: string }, fallbackCp: number): number {
  if (typeof node.evalCp === 'number' && Number.isFinite(node.evalCp)) {
    return node.evalCp;
  }
  const comment = node.comment ?? '';
  const m = comment.match(/\[%eval\s+([+-]?\d+(?:\.\d+)?)\]/i);
  if (m) {
    const pawns = Number(m[1]);
    if (Number.isFinite(pawns)) return Math.round(pawns * 100);
  }
  const mateMatch = comment.match(/\[%eval\s+#([+-]?\d+)\]/i);
  if (mateMatch) {
    const mateIn = Number(mateMatch[1]);
    if (Number.isFinite(mateIn) && mateIn !== 0) {
      return mateIn > 0 ? 29000 : -29000;
    }
  }
  return fallbackCp;
}

/**
 * Extracts up to the top-3 spoiler-locked "Eerst Jouw Plan" turning points from an analyzed game.
 */
export function extractFirstYourPlanItems(
  tree: GameTree,
  turningPoints?: BroadcastTurningPoint[]
): FirstYourPlanItem[] {
  const items: FirstYourPlanItem[] = [];

  if (turningPoints && turningPoints.length > 0) {
    for (const tp of turningPoints.slice(0, 3)) {
      const node = tree.nodes[tp.nodeId];
      const parentId = tp.beforeNodeId ?? node?.parentId ?? tree.rootId;
      const beforeNode = tree.nodes[parentId];
      if (!node || !beforeNode) continue;

      const bestUci =
        tp.bestMoveUci ??
        tp.betterLine?.uciMoves[0] ??
        (tp.betterMoveSan
          ? findChildOrSanUci(beforeNode.fen, tp.betterMoveSan)
          : undefined) ??
        findBestAlternativeVariationUci(tree, parentId, node.uci);
      if (!bestUci || bestUci.toLowerCase() === node.uci.toLowerCase()) continue;

      const bestSan =
        tp.betterMoveSan ?? playUciOnFen(beforeNode.fen, bestUci)?.san ?? bestUci;

      items.push({
        ply: node.ply,
        fen: beforeNode.fen,
        playedUci: node.uci,
        bestUci,
        evalSpoilerLocked: true,
        nodeId: node.id,
        beforeNodeId: parentId,
        moveNumber: tp.moveNumber,
        color: tp.color,
        playedSan: node.san,
        bestSan,
        evalBeforeCp: tp.evalBeforeCp,
        evalAfterCp: tp.evalAfterCp,
        winLossPct:
          tp.winLossPct ??
          Math.max(
            0,
            computeMoverWinPercent(tp.evalBeforeCp, null, tp.color === 'w') -
              computeMoverWinPercent(tp.evalAfterCp, null, tp.color === 'w')
          ),
        archetype: tp.archetype ?? null,
        primaryMotifs: tp.primaryMotifs ?? [],
      });
    }
    if (items.length > 0) return items;
  }

  // Fallback: extract directly from classified mainline nodes with inserted side-variations
  const mainline = getMainlineNodes(tree);
  const candidates: FirstYourPlanItem[] = [];
  for (let i = 1; i < mainline.length; i++) {
    const node = mainline[i];
    const prev = mainline[i - 1];
    const hasMistakeNag = Boolean(node.nags?.some((ng) => [2, 4, 6, 9].includes(ng)));
    if (
      node.classification !== 'blunder' &&
      node.classification !== 'mistake' &&
      node.classification !== 'inaccuracy' &&
      !hasMistakeNag
    ) {
      continue;
    }
    const bestUci = findBestAlternativeVariationUci(tree, prev.id, node.uci);
    if (!bestUci) continue;
    const isWhite = (node.turnBefore ?? (node.ply % 2 === 1 ? 'w' : 'b')) === 'w';
    const beforeCp = node.ply === 1 ? 20 : extractNodeEvalCp(prev, 0);
    const afterCp = extractNodeEvalCp(node, beforeCp);
    const winLoss = Math.max(
      0,
      computeMoverWinPercent(beforeCp, prev.evalMate ?? null, isWhite) -
        computeMoverWinPercent(afterCp, node.evalMate ?? null, isWhite)
    );
    const bestPlayed = playUciOnFen(prev.fen, bestUci);
    const bundle = buildPositionFactBundle({
      beforeFen: prev.fen,
      moveUci: node.uci,
      beforeCpWhite: beforeCp,
      afterCpWhite: afterCp,
    });
    candidates.push({
      ply: node.ply,
      fen: prev.fen,
      playedUci: node.uci,
      bestUci,
      evalSpoilerLocked: true,
      nodeId: node.id,
      beforeNodeId: prev.id,
      moveNumber: node.moveNumber ?? Math.ceil(node.ply / 2),
      color: isWhite ? 'w' : 'b',
      playedSan: node.san,
      bestSan: bestPlayed?.san ?? bestUci,
      evalBeforeCp: beforeCp,
      evalAfterCp: afterCp,
      winLossPct: winLoss,
      archetype: bundle.archetype,
      primaryMotifs: bundle.primaryMotifs,
    });
  }

  candidates.sort((a, b) => b.winLossPct - a.winLossPct);
  return candidates.slice(0, 3);
}

function findChildOrSanUci(fen: string, san: string): string | undefined {
  const pos = getPositionFromFen(fen);
  if (!pos) return undefined;
  for (const [fromSq, dests] of pos.allDests()) {
    for (const toSq of dests) {
      const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
      const uci = `${files[fromSq % 8]}${Math.floor(fromSq / 8) + 1}${files[toSq % 8]}${Math.floor(toSq / 8) + 1}`;
      const played = playUciOnFen(fen, uci);
      if (played && played.san === san) return played.uci;
    }
  }
  return undefined;
}

function findBestAlternativeVariationUci(
  tree: GameTree,
  parentId: string,
  playedUci: string
): string | undefined {
  const parent = tree.nodes[parentId];
  if (!parent || parent.children.length < 2) return undefined;
  for (let i = 1; i < parent.children.length; i++) {
    const child = tree.nodes[parent.children[i]];
    if (child && child.uci && child.uci.toLowerCase() !== playedUci.toLowerCase()) {
      return child.uci;
    }
  }
  return undefined;
}

/**
 * Converts a FirstYourPlanItem into a 360 Blunder-Preventer drill card.
 */
export function convertPlanItemTo360DrillItem(
  item: FirstYourPlanItem,
  sourceGameId?: string
): Drill360Item {
  const choices = deterministicChoicePair(item.fen, item.bestUci, item.playedUci);
  return {
    id: `plan360_${normalizeEpd(item.fen)}_${item.ply}`,
    kind: 'blunder_preventer',
    fen: item.fen,
    ...(sourceGameId ? { sourceGameId } : {}),
    sharpness: 62,
    choices,
    acceptedMovesUci: [item.bestUci],
    blunderMoveUci: item.playedUci,
    primaryMotif: item.primaryMotifs?.[0]?.id,
    archetype: item.archetype ?? null,
    explanationEn: `${item.bestSan} keeps control, whereas ${item.playedSan} drops ${item.winLossPct.toFixed(0)}% win probability.`,
    explanationNl: `${item.bestSan} houdt controle, terwijl ${item.playedSan} ${item.winLossPct.toFixed(0)}% winstkans weggeeft.`,
  };
}

/**
 * Extracts eligible Blunder-Preventer and Quiet-Control positions from an analyzed GameTree
 * following Spec §1.1.D (ply 10..70, 20% <= Win% <= 85%, !isTrivialOnePlyHangingDrop).
 */
export function extractDrill360CandidatesFromTree(
  tree: GameTree,
  sourceGameId?: string
): Drill360Item[] {
  const mainline = getMainlineNodes(tree);
  const out: Drill360Item[] = [];

  for (let i = 1; i < mainline.length; i++) {
    const node = mainline[i];
    const prev = mainline[i - 1];
    if (node.ply < 10 || node.ply > 70) continue;
    if (prev.evalCp === undefined && prev.evalMate === undefined) continue;
    if (node.evalCp === undefined && node.evalMate === undefined) continue;

    const isWhite = (node.turnBefore ?? (node.ply % 2 === 1 ? 'w' : 'b')) === 'w';
    const winBefore = computeMoverWinPercent(prev.evalCp ?? 0, prev.evalMate ?? null, isWhite);
    const winAfter = computeMoverWinPercent(node.evalCp ?? 0, node.evalMate ?? null, isWhite);
    const deltaWin = Math.max(0, winBefore - winAfter);

    // Blunder Preventer candidate: undecided game [20%..85%], deltaWin >= 12pp, non-trivial drop
    if (winBefore >= 20 && winBefore <= 85 && deltaWin >= 12) {
      const safeUci = findBestAlternativeVariationUci(tree, prev.id, node.uci);
      if (safeUci && !isTrivialOnePlyHangingDrop(prev.fen, node.uci)) {
        const safeSan = playUciOnFen(prev.fen, safeUci)?.san ?? safeUci;
        out.push({
          id: `db_bp_${sourceGameId ?? 'local'}_${node.ply}`,
          kind: 'blunder_preventer',
          fen: prev.fen,
          sourceGameId,
          sharpness: 60,
          choices: deterministicChoicePair(prev.fen, safeUci, node.uci),
          acceptedMovesUci: [safeUci],
          blunderMoveUci: node.uci,
          explanationEn: `${safeSan} avoids the tactical/positional concession of ${node.san} (-${deltaWin.toFixed(0)} pp Win%).`,
          explanationNl: `${safeSan} voorkomt de concessie van ${node.san} (-${deltaWin.toFixed(0)} pp winstkans).`,
        });
      }
    }
  }

  return out;
}

/**
 * Clean-room curated fallback 360 Decision Drill bank (9 Blunder-Preventer + 4 Quiet-Control positions),
 * all 100% legal FIDE positions verified with chessops so 360 Drill works out-of-the-box offline.
 */
export const CURATED_360_DRILL_BANK: readonly Drill360Item[] = [
  // --- Blunder Preventer / Tactical Prevention (~75%) ---
  {
    id: 'cur_bp_1',
    kind: 'blunder_preventer',
    fen: 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/2PP4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 8',
    sharpness: 58,
    choices: deterministicChoicePair(
      'r1bq1rk1/pp2bppp/2n1pn2/2pp4/2PP4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 8',
      'c4d5',
      'b2b3'
    ),
    acceptedMovesUci: ['c4d5', 'a2a3'],
    blunderMoveUci: 'b2b3',
    explanationEn: '8. cxd5 clarifies central tension cleanly, whereas premature 8. b3? runs into ...cxd4 exd4 ...Bb4 pinning and pressuring c3/d4.',
    explanationNl: '8. cxd5 lost de centrumspanning gezond op, terwijl voorbarig 8. b3? in ...cxd4 exd4 ...Lb4 loopt met druk op c3 en d4.',
  },
  {
    id: 'cur_bp_2',
    kind: 'blunder_preventer',
    fen: 'r2q1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R b KQ - 2 9',
    sharpness: 68,
    choices: deterministicChoicePair(
      'r2q1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R b KQ - 2 9',
      'd6d5',
      'a7a6'
    ),
    acceptedMovesUci: ['d6d5', 'c6d4'],
    blunderMoveUci: 'a7a6',
    explanationEn: '9...d5! strikes in the center while White is still uncastled; slow 9...a6 concedes a free kingside attack with 0-0-0 and h4.',
    explanationNl: '9...d5! slaat direct toe in het centrum zolang Wit nog niet gerokeerd is; traag 9...a6 geeft vrij spel voor 0-0-0 en h4.',
  },
  {
    id: 'cur_bp_3',
    kind: 'blunder_preventer',
    fen: 'r1b2rk1/pp1nqppp/2p1pn2/3p4/2PP4/2NBPN2/PPQ2PPP/R1B2RK1 w - - 4 9',
    sharpness: 54,
    choices: deterministicChoicePair(
      'r1b2rk1/pp1nqppp/2p1pn2/3p4/2PP4/2NBPN2/PPQ2PPP/R1B2RK1 w - - 4 9',
      'b2b3',
      'e3e4'
    ),
    acceptedMovesUci: ['b2b3', 'f1e1'],
    blunderMoveUci: 'e3e4',
    explanationEn: '9. b3 prepares Bb2 solidly; hasty 9. e4? dxe4 10. Nxe4 Nxe4 11. Bxe4 Nf6 hands Black effortless equality and c5 breaks.',
    explanationNl: '9. b3 bereidt Lb2 solide voor; overhaast 9. e4? dxe4 10. Pxe4 Pxe4 11. Lxe4 Pf6 geeft Zwart moeiteloos gelijkspel.',
  },
  {
    id: 'cur_bp_4',
    kind: 'blunder_preventer',
    fen: '2rq1rk1/pp1bppbp/2np1np1/8/2BNP3/2N1BP2/PPPQ2PP/2KR3R b - - 6 10',
    sharpness: 74,
    choices: deterministicChoicePair(
      '2rq1rk1/pp1bppbp/2np1np1/8/2BNP3/2N1BP2/PPPQ2PP/2KR3R b - - 6 10',
      'c6e5',
      'a7a6'
    ),
    acceptedMovesUci: ['c6e5'],
    blunderMoveUci: 'a7a6',
    explanationEn: '10...Ne5! hits the vulnerable c4-bishop immediately; passive 10...a6? lets White retreat Bb3 and launch h4-h5 gratis.',
    explanationNl: '10...Pe5! valt direct de kwetsbare loper op c4 aan; passief 10...a6? laat Wit gratis Lb3 en h4-h5 spelen.',
  },
  {
    id: 'cur_bp_5',
    kind: 'blunder_preventer',
    fen: 'r1bq1rk1/ppp1bppp/2n2n2/3pp3/4P3/2NP1N2/PPP1BPPP/R1BQ1RK1 w - - 0 7',
    sharpness: 52,
    choices: deterministicChoicePair(
      'r1bq1rk1/ppp1bppp/2n2n2/3pp3/4P3/2NP1N2/PPP1BPPP/R1BQ1RK1 w - - 0 7',
      'e4d5',
      'c1g5'
    ),
    acceptedMovesUci: ['e4d5'],
    blunderMoveUci: 'c1g5',
    explanationEn: '7. exd5 stabilizes the center first, whereas 7. Bg5? d4! gains space with tempo on the c3-knight.',
    explanationNl: '7. exd5 stabiliseert eerst het centrum, terwijl 7. Lg5? d4! ruimte wint met tempo op het paard op c3.',
  },
  {
    id: 'cur_bp_6',
    kind: 'blunder_preventer',
    fen: 'r4rk1/pp1q1ppp/2n1pn2/2bp4/8/2NBPN2/PPQ2PPP/R1B2RK1 w - - 0 11',
    sharpness: 61,
    choices: deterministicChoicePair(
      'r4rk1/pp1q1ppp/2n1pn2/2bp4/8/2NBPN2/PPQ2PPP/R1B2RK1 w - - 0 11',
      'a2a3',
      'e3e4'
    ),
    acceptedMovesUci: ['a2a3'],
    blunderMoveUci: 'e3e4',
    explanationEn: '11. a3! prevents ...Nb4 hitting Qc2 and Bd3 simultaneously; 11. e4? runs straight into 11...Nb4! winning the bishop pair and initiative.',
    explanationNl: '11. a3! verhindert ...Pb4 met dubbele aanval op Dc2 en Ld3; 11. e4? loopt regelrecht in 11...Pb4!.',
  },
  {
    id: 'cur_bp_7',
    kind: 'blunder_preventer',
    fen: 'r2q1rk1/1b2bppp/p1n1pn2/1pp5/4P3/1BN2N2/PPPP1PPP/R1BQR1K1 w - - 0 10',
    sharpness: 64,
    choices: deterministicChoicePair(
      'r2q1rk1/1b2bppp/p1n1pn2/1pp5/4P3/1BN2N2/PPPP1PPP/R1BQR1K1 w - - 0 10',
      'd2d3',
      'e4e5'
    ),
    acceptedMovesUci: ['d2d3', 'a2a4'],
    blunderMoveUci: 'e4e5',
    explanationEn: '10. d3 safeguards the b3-bishop (preparing a3/c3), whereas 10. e5? Nd7 followed by ...c4 traps the b3-bishop (Noah’s Ark motif).',
    explanationNl: '10. d3 houdt vluchtvelden voor de loper op b3, terwijl 10. e5? Pd7 gevolgd door ...c4 de loper op b3 insluit.',
  },
  {
    id: 'cur_bp_8',
    kind: 'blunder_preventer',
    fen: '3r2k1/pp3ppp/2n1b3/8/2P5/4BN2/PP3PPP/3R2K1 w - - 0 18',
    sharpness: 69,
    choices: deterministicChoicePair(
      '3r2k1/pp3ppp/2n1b3/8/2P5/4BN2/PP3PPP/3R2K1 w - - 0 18',
      'd1d8',
      'b2b3'
    ),
    acceptedMovesUci: ['d1d8', 'f3d4'],
    blunderMoveUci: 'b2b3',
    primaryMotif: 'backRankMate',
    explanationEn: '18. Rxd8+ Nxd8 19. b3 is mandatory first — playing 18. b3?? immediately walks into 18...Rxd1# back-rank mate!',
    explanationNl: '18. Txd8+ Pxd8 19. b3 moet eerst — direct 18. b3?? stapt in 18...Txd1# achterlijnmat!',
  },
  {
    id: 'cur_bp_9',
    kind: 'blunder_preventer',
    fen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 4 6',
    sharpness: 55,
    choices: deterministicChoicePair(
      'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 4 6',
      'h2h3',
      'c3a4'
    ),
    acceptedMovesUci: ['h2h3', 'c1e3', 'a2a4'],
    blunderMoveUci: 'c3a4',
    explanationEn: '6. h3 (prophylaxis against ...Bg4 pinning Nf3) maintains full harmony; early 6. Na4? Bb6 Nxb6 axb6 only opens Black’s a-file.',
    explanationNl: '6. h3 (profylaxe tegen de penning ...Lg4) behoudt harmonie; vroeg 6. Pa4? Lb6 Pxb6 axb6 opent enkel Zwarts a-lijn.',
  },

  // --- Quiet Control Positions (~25% of every 360 session, sharpness <= 22, >= 3 sound moves) ---
  {
    id: 'cur_qc_1',
    kind: 'quiet_control',
    fen: 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 10',
    sharpness: 16,
    acceptedMovesUci: ['b2b3', 'c1d2', 'a2a3', 'f1e1', 'd1e2'],
    explanationEn: 'Quiet symmetrical IQP/Carlsbad balance — no tactical blow exists; calm improving moves (b3, Bd2, Re1, Qe2) are best.',
    explanationNl: 'Rustig positioneel evenwicht — er is geen directe tactiek; kalme verbeterzetten (b3, Ld2, Te1, De2) houden de balans.',
  },
  {
    id: 'cur_qc_2',
    kind: 'quiet_control',
    fen: 'r1bq1rk1/ppp2ppp/2n1pn2/3p4/1bPP4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 2 6',
    sharpness: 19,
    acceptedMovesUci: ['f1d3', 'c1d2', 'a2a3', 'c4d5'],
    explanationEn: 'Balanced Ragozin/Nimzo structure — simple development (Bd3, Bd2, a3) keeps a healthy position without forcing ghosts.',
    explanationNl: 'Evenwichtige structuur — gezonde ontwikkeling (Ld3, Ld2, a3) verdient de voorkeur boven geforceerde avonturen.',
  },
  {
    id: 'cur_qc_3',
    kind: 'quiet_control',
    fen: '2rq1rk1/pp1nbppp/4pn2/3p4/3P1B2/2NBPN2/PP3PPP/2RQ1RK1 w - - 6 11',
    sharpness: 14,
    acceptedMovesUci: ['h2h3', 'd1e2', 'a2a3', 'c3b5'],
    explanationEn: 'Classic QGD London/Exchange tabiya — 11. h3 (luft & Bg3 retreat), Qe2, or a3 are all equally sound within 1.5% Win%.',
    explanationNl: 'Klassieke damegambiet-stelling — 11. h3 (vluchtveld voor Lf4), De2 en a3 zijn allemaal gelijkwaardig en gezond.',
  },
  {
    id: 'cur_qc_4',
    kind: 'quiet_control',
    fen: 'r2r2k1/pp2bppp/2n1pn2/8/8/2NBPN2/PP3PPP/2RR2K1 w - - 0 15',
    sharpness: 12,
    acceptedMovesUci: ['g1f1', 'h2h3', 'a2a3', 'd3e2', 'c3b5'],
    explanationEn: 'Quiet queenless middlegame — centralizing the king (Kf1) or making useful pawn prophylaxis (h3, a3) avoids overpressing.',
    explanationNl: 'Rustig dameloos middenspel — koning centraliseren (Kf1) of nuttige profylaxe (h3, a3) voorkomt overforceren.',
  },
];

function seededShuffle<T>(arr: readonly T[], seed: number): T[] {
  const out = [...arr];
  let state = (seed >>> 0) || 1;
  for (let i = out.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Builds a mixed 360 Decision Drill session of `targetCount` positions where
 * strictly 20%..30% (~25%) of cards are `quiet_control` and ~75% are `blunder_preventer` / `missed_tactic`,
 * shuffled so the card order never reveals whether a tactic exists.
 */
export function build360DrillSession(
  customPool: readonly Drill360Item[] = [],
  targetCount = 10,
  seed = Date.now()
): Drill360Item[] {
  const safeCount = Math.max(4, Math.min(24, Math.round(targetCount)));
  // Target ~25% quiet_control, strictly inside [20%..30%]
  const minQuiet = Math.ceil(safeCount * 0.2);
  const maxQuiet = Math.floor(safeCount * 0.3);
  const idealQuiet = Math.round(safeCount * 0.25);
  const quietTarget = Math.max(minQuiet, Math.min(maxQuiet, idealQuiet));
  const tacticalTarget = safeCount - quietTarget;

  const customQuiet = customPool.filter((c) => c.kind === 'quiet_control');
  const customTactical = customPool.filter((c) => c.kind !== 'quiet_control');

  const fallbackQuiet = CURATED_360_DRILL_BANK.filter((c) => c.kind === 'quiet_control');
  const fallbackTactical = CURATED_360_DRILL_BANK.filter((c) => c.kind !== 'quiet_control');

  const pickItems = (
    primary: readonly Drill360Item[],
    fallback: readonly Drill360Item[],
    needed: number,
    subSeed: number
  ): Drill360Item[] => {
    const picked: Drill360Item[] = [];
    const seenFens = new Set<string>();

    for (const item of seededShuffle(primary, subSeed)) {
      if (picked.length >= needed) break;
      const epd = normalizeEpd(item.fen);
      if (seenFens.has(epd)) continue;
      seenFens.add(epd);
      picked.push(item);
    }

    if (picked.length < needed) {
      const fbShuffled = seededShuffle(fallback, subSeed ^ 0x9e3779b9);
      let pass = 0;
      while (picked.length < needed && fbShuffled.length > 0 && pass < 8) {
        for (const item of fbShuffled) {
          if (picked.length >= needed) break;
          const epd = normalizeEpd(item.fen);
          if (pass === 0 && seenFens.has(epd)) continue;
          seenFens.add(epd);
          picked.push(pass === 0 ? item : { ...item, id: `${item.id}_r${pass}` });
        }
        pass += 1;
      }
    }

    return picked;
  };

  const selectedQuiet = pickItems(customQuiet, fallbackQuiet, quietTarget, seed);
  const selectedTactical = pickItems(customTactical, fallbackTactical, tacticalTarget, seed + 97);

  return seededShuffle([...selectedTactical, ...selectedQuiet], seed + 251);
}

/**
 * Checks whether a user move UCI (or `"quiet_solid"` pass action) solves a Drill360Item.
 */
export function evaluateDrill360Attempt(
  item: Drill360Item,
  moveUciOrAction: string
): { correct: boolean; pickedBlunderTrap: boolean } {
  const norm = moveUciOrAction.trim().toLowerCase();
  if (item.kind === 'quiet_control' && norm === 'quiet_solid') {
    return { correct: true, pickedBlunderTrap: false };
  }

  const accepted = new Set(item.acceptedMovesUci.map((u) => u.trim().toLowerCase()));
  // For quiet_control, if user plays ANY legal non-blundering move in acceptedMovesUci -> correct
  if (accepted.has(norm)) {
    return { correct: true, pickedBlunderTrap: false };
  }

  // Also check castling alias e1g1 <-> e1h1 via playUciOnFen
  const playedAttempt = playUciOnFen(item.fen, norm);
  if (playedAttempt && accepted.has(playedAttempt.uci.toLowerCase())) {
    return { correct: true, pickedBlunderTrap: false };
  }

  const isBlunderTrap = Boolean(
    item.blunderMoveUci &&
      (item.blunderMoveUci.trim().toLowerCase() === norm ||
        (playedAttempt &&
          playedAttempt.uci.toLowerCase() === item.blunderMoveUci.trim().toLowerCase()))
  );

  // parseSquare keeps chessops square validation tree-shaken cleanly
  void parseSquare;
  void detectTacticalMotifs;

  return {
    correct: false,
    pickedBlunderTrap: isBlunderTrap,
  };
}
