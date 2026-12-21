/**
 * Clean-Room Deterministic 4–6 Ply Chess Motif Tagger, Null-Move Prophylaxis
 * & Calibrated 6 SHAMATA_JSON Archetypes.
 *
 * Clean-room notice (MIT license compliance):
 * Derived strictly from FIDE laws of chess, ray geometry, and static exchange evaluation (SEE)
 * on top of `chessops` board/attack primitives — zero code ported from AGPL-3.0 repositories.
 */

import {
  attacks,
  between,
  Chess,
  makeSquare,
  parseSquare,
  ray,
  SquareSet,
  squareFile,
  squareRank,
  type Board,
  type Color,
  type Piece,
  type Role,
  type Square,
} from 'chessops';
import type { LanguageId, ShamataStudioCandidate, ShamataStudioReport } from '../types/chess';
import { createNullMoveFen, getPositionFromFen, normalizeEpd, resolveUciMove } from './chessRules';
import { analyzePositionTelemetry } from './positionTelemetry';
import { classifyEvalTransition, computeMoverWinPercent } from './secondantCommentary';

export type TacticalMotifId =
  | 'backRankMate'
  | 'zugzwang'
  | 'interference'
  | 'attraction'
  | 'deflection'
  | 'capturingDefender'
  | 'trappedPiece'
  | 'fork'
  | 'skewer'
  | 'pin'
  | 'quietMove';

export type AuxiliaryThemeId =
  | 'mate'
  | 'discoveredAttack'
  | 'promotion'
  | 'doubleCheck'
  | 'underPromotion'
  | 'exposedKing'
  | 'hangingPiece';

export interface MotifEvidence {
  id: TacticalMotifId;
  plyIndex: number; // 1-based within the tactical PV (1..6)
  actorSquare?: string;
  targetSquares: string[]; // directly usable for [%cal] board arrows
}

export interface ProphylaxisReport {
  hasConcreteThreat: boolean;
  threatMoveUci?: string;
  threatPvUci?: string[];
  threatDeltaWinPct: number;
  isProphylacticMove: boolean;
  neutralizedDeltaWinPct?: number;
}

export type ShamataArchetypeId =
  | 'only_lifeline'
  | 'computer_tightrope'
  | 'practical_trap'
  | 'practical_preference'
  | 'fragile_equilibrium'
  | 'quiet_structural_flaw';

export interface StructuralDeltas {
  kingShieldDelta: number;
  weakDiagonalCreated?: string;
  blockedNaturalDev?: string;
  pawnWeaknessDelta: number;
}

export interface PositionFactBundle {
  fen: string;
  moveUci: string;
  winPctBefore: number;
  winPctAfter: number;
  transitionBucket: string;
  primaryMotifs: MotifEvidence[]; // max 2, after exclusions & priority ordering
  impliedThemes: AuxiliaryThemeId[];
  prophylaxis: ProphylaxisReport | null;
  archetype: ShamataArchetypeId | null;
  structuralDeltas: StructuralDeltas;
}

export const MOTIF_PRIORITY_ORDER: readonly TacticalMotifId[] = [
  'backRankMate',
  'zugzwang',
  'interference',
  'attraction',
  'deflection',
  'capturingDefender',
  'trappedPiece',
  'fork',
  'skewer',
  'pin',
  'quietMove',
] as const;

export const THEME_EXCLUSIONS: Readonly<
  Record<TacticalMotifId, ReadonlyArray<TacticalMotifId | AuxiliaryThemeId>>
> = {
  backRankMate: ['exposedKing', 'hangingPiece', 'quietMove'],
  zugzwang: ['quietMove'],
  interference: ['hangingPiece'],
  attraction: ['deflection'],
  deflection: ['attraction'],
  capturingDefender: ['hangingPiece'],
  trappedPiece: ['hangingPiece'],
  fork: ['skewer'],
  skewer: ['pin', 'fork'],
  pin: ['skewer'],
  quietMove: ['fork', 'skewer', 'capturingDefender'],
};

export const THEME_IMPLICATIONS: Readonly<
  Partial<Record<TacticalMotifId | AuxiliaryThemeId, ReadonlyArray<AuxiliaryThemeId>>>
> = {
  backRankMate: ['mate'],
  doubleCheck: ['discoveredAttack'],
  underPromotion: ['promotion'],
};

const ROLE_VALUE_CP: Record<Role, number> = {
  pawn: 100,
  knight: 300,
  bishop: 315,
  rook: 500,
  queen: 900,
  king: 10000,
};

const SLIDER_ROLES = new Set<Role>(['bishop', 'rook', 'queen']);
const LEAST_VALUABLE_ROLES: readonly Role[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

function oppositeColor(c: Color): Color {
  return c === 'white' ? 'black' : 'white';
}

function isSliderAligned(role: Role, fromSq: Square, toSq: Square): boolean {
  if (fromSq === toSq) return false;
  const df = Math.abs(squareFile(fromSq) - squareFile(toSq));
  const dr = Math.abs(squareRank(fromSq) - squareRank(toSq));
  if (role === 'rook') return df === 0 || dr === 0;
  if (role === 'bishop') return df === dr;
  if (role === 'queen') return df === 0 || dr === 0 || df === dr;
  return false;
}

function canonicalRayKey(sqA: Square, sqB: Square): string {
  const r = ray(sqA, sqB);
  if (r.isEmpty()) return `${sqA}-${sqB}`;
  const first = r.first();
  const last = r.last();
  return `${first ?? sqA}:${last ?? sqB}`;
}

/**
 * Clean-room Static Exchange Evaluation (SEE) in centipawns from the mover's perspective.
 * Simulates moving the piece on `fromSq` to `toSq` and alternating least-valuable recaptures.
 */
export function staticExchangeEval(
  board: Board,
  fromSq: Square,
  toSq: Square,
  isEnPassant = false
): number {
  const attacker = board.get(fromSq);
  if (!attacker) return 0;

  const target = board.get(toSq);
  const initialGain = target ? ROLE_VALUE_CP[target.role] : isEnPassant ? ROLE_VALUE_CP.pawn : 0;

  // Clone virtual piece map only for squares involved on rays/attacks
  const virtualPieces = new Map<Square, Piece>();
  for (const sq of board.occupied) {
    const p = board.get(sq);
    if (p) virtualPieces.set(sq, p);
  }

  let occ = board.occupied.without(fromSq).with(toSq);
  virtualPieces.delete(fromSq);
  if (isEnPassant) {
    const epCapturedSq = (attacker.color === 'white' ? toSq - 8 : toSq + 8) as Square;
    occ = occ.without(epCapturedSq);
    virtualPieces.delete(epCapturedSq);
  }
  virtualPieces.set(toSq, attacker);

  const gains: number[] = [initialGain];
  let pieceOnTargetVal = ROLE_VALUE_CP[attacker.role];
  let sideToMove: Color = oppositeColor(attacker.color);
  let depth = 0;

  while (depth < 16) {
    // Find least-valuable attacker of `sideToMove` that attacks `toSq` given `occ`
    let chosenSq: Square | undefined;
    let chosenPiece: Piece | undefined;

    for (const role of LEAST_VALUABLE_ROLES) {
      let roleSet: SquareSet;
      if (role === 'pawn') roleSet = board.pawn;
      else if (role === 'knight') roleSet = board.knight;
      else if (role === 'bishop') roleSet = board.bishop;
      else if (role === 'rook') roleSet = board.rook;
      else if (role === 'queen') roleSet = board.queen;
      else roleSet = board.king;

      const candidates = roleSet.intersect(occ);
      for (const sq of candidates) {
        const vp = virtualPieces.get(sq);
        if (!vp || vp.color !== sideToMove || vp.role !== role) continue;
        if (attacks(vp, sq, occ).has(toSq)) {
          chosenSq = sq;
          chosenPiece = vp;
          break;
        }
      }
      if (chosenSq !== undefined) break;
    }

    if (chosenSq === undefined || !chosenPiece) break;

    depth += 1;
    gains[depth] = pieceOnTargetVal - gains[depth - 1];
    pieceOnTargetVal = ROLE_VALUE_CP[chosenPiece.role];

    occ = occ.without(chosenSq);
    virtualPieces.delete(chosenSq);
    virtualPieces.set(toSq, chosenPiece);
    sideToMove = oppositeColor(sideToMove);

    if (chosenPiece.role === 'king') {
      // If king captured onto a square still attacked by the other side, king capture was illegal; drop last step
      let opponentStillAttacks = false;
      for (const sq of occ) {
        const vp = virtualPieces.get(sq);
        if (vp && vp.color === sideToMove && attacks(vp, sq, occ).has(toSq)) {
          opponentStillAttacks = true;
          break;
        }
      }
      if (opponentStillAttacks) {
        gains.pop();
        depth -= 1;
      }
      break;
    }
  }

  while (depth > 0) {
    gains[depth - 1] = -Math.max(-gains[depth - 1], gains[depth]);
    depth -= 1;
  }

  return gains[0];
}

interface PvFrame {
  plyIndex: number; // 1..6
  posBefore: Chess;
  posAfter: Chess;
  mover: Color;
  fromSq: Square;
  toSq: Square;
  uci: string;
  movedPiece: Piece;
  capturedPiece?: Piece;
  capturedSq?: Square;
  isCapture: boolean;
  isCheck: boolean;
  isCheckmate: boolean;
  promotion?: Role;
}

function boardMaterialDiff(board: Board, pov: Color): number {
  let diff = 0;
  for (const sq of board.occupied) {
    const p = board.get(sq);
    if (!p || p.role === 'king') continue;
    diff += (p.color === pov ? 1 : -1) * ROLE_VALUE_CP[p.role];
  }
  return diff;
}

function simulatePvFrames(startFen: string, pvUci: string[], maxPlies = 6): {
  pov: Color;
  rootPos: Chess;
  frames: PvFrame[];
} | null {
  const rootPos = getPositionFromFen(startFen);
  if (!rootPos) return null;
  const pov = rootPos.turn;
  const frames: PvFrame[] = [];
  let cur = rootPos.clone();

  const limit = Math.min(maxPlies, pvUci.length);
  for (let i = 0; i < limit; i++) {
    const rawUci = (pvUci[i] ?? '').trim();
    if (!rawUci) break;
    const move = resolveUciMove(cur, rawUci);
    if (!move || !('from' in move)) break;

    const posBefore = cur.clone();
    const movedPiece = posBefore.board.get(move.from);
    if (!movedPiece) break;

    let actualTo = move.to;
    const destPiece = posBefore.board.get(move.to);
    const isCastling =
      movedPiece.role === 'king' &&
      destPiece !== undefined &&
      destPiece.color === movedPiece.color &&
      destPiece.role === 'rook';
    if (isCastling) {
      const rank = squareRank(move.from);
      const targetFile = squareFile(move.to) > squareFile(move.from) ? 6 : 2;
      actualTo = rank * 8 + targetFile;
    }

    const isEp =
      movedPiece.role === 'pawn' &&
      posBefore.epSquare === move.to &&
      destPiece === undefined;
    const capturedSq: Square | undefined = isCastling
      ? undefined
      : isEp
        ? squareRank(move.from) * 8 + squareFile(move.to)
        : destPiece
          ? move.to
          : undefined;
    const capturedPiece = capturedSq !== undefined ? posBefore.board.get(capturedSq) : undefined;

    cur.play(move);
    const posAfter = cur.clone();

    frames.push({
      plyIndex: i + 1,
      posBefore,
      posAfter,
      mover: movedPiece.color,
      fromSq: move.from,
      toSq: actualTo,
      uci: rawUci,
      movedPiece,
      capturedPiece,
      capturedSq,
      isCapture: Boolean(capturedPiece),
      isCheck: posAfter.isCheck(),
      isCheckmate: posAfter.isCheckmate(),
      promotion: move.promotion,
    });
  }

  return { pov, rootPos, frames };
}

interface RawCandidateMotif extends MotifEvidence {
  rayKey?: string;
  subjectSq?: string;
}

function detectBackRankMate(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  const opp = oppositeColor(pov);
  const backRank = opp === 'white' ? 0 : 7;
  const shieldRank = opp === 'white' ? 1 : 6;

  for (const f of frames) {
    if (f.mover !== pov || !f.isCheckmate) continue;
    const oppKingSq = f.posAfter.board.kingOf(opp);
    if (oppKingSq === undefined || squareRank(oppKingSq) !== backRank) continue;

    // Verify check is delivered along the back rank by a rook or queen
    const checkers = f.posAfter.kingAttackers(oppKingSq, pov, f.posAfter.board.occupied);
    let hasBackRankSliderChecker = false;
    let checkerSq: Square = f.toSq;
    for (const cSq of checkers) {
      const cp = f.posAfter.board.get(cSq);
      if (cp && (cp.role === 'rook' || cp.role === 'queen') && squareRank(cSq) === backRank) {
        hasBackRankSliderChecker = true;
        checkerSq = cSq;
        break;
      }
    }
    if (!hasBackRankSliderChecker) continue;

    // Verify king's forward escape squares on rank 2/7 are blocked by at least 2 friendly blockers (or edge + friendly blockers)
    const kFile = squareFile(oppKingSq);
    let friendlyBlockers = 0;
    let forwardCandidates = 0;
    for (let df = -1; df <= 1; df++) {
      const nf = kFile + df;
      if (nf < 0 || nf > 7) continue;
      forwardCandidates += 1;
      const fSq = shieldRank * 8 + nf;
      const occupant = f.posAfter.board.get(fSq);
      if (occupant && occupant.color === opp) {
        friendlyBlockers += 1;
      }
    }

    if (friendlyBlockers >= Math.min(2, forwardCandidates)) {
      return {
        id: 'backRankMate',
        plyIndex: f.plyIndex,
        actorSquare: makeSquare(checkerSq),
        targetSquares: [makeSquare(oppKingSq)],
      };
    }
  }
  return null;
}

function detectInterference(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  const opp = oppositeColor(pov);

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.mover !== pov || (f.plyIndex !== 1 && f.plyIndex !== 3)) continue;
    const interSq = f.toSq;

    // Find any opponent slider whose line of defense to a square/piece is severed by `interSq`
    const severedTargets: Array<{ sliderSq: Square; defendedSq: Square }> = [];
    for (const sq of f.posBefore.board.occupied) {
      const p = f.posBefore.board.get(sq);
      if (!p || p.color !== opp || !SLIDER_ROLES.has(p.role)) continue;

      const beforeAtt = attacks(p, sq, f.posBefore.board.occupied);
      if (!beforeAtt.has(interSq)) continue;
      const afterAtt = attacks(p, sq, f.posAfter.board.occupied);

      // Squares that `p` previously controlled beyond `interSq` that are now cut off!
      const cutOff = beforeAtt.diff(afterAtt);
      for (const defSq of cutOff) {
        if (between(sq, defSq).has(interSq)) {
          severedTargets.push({ sliderSq: sq, defendedSq: defSq });
        }
      }
    }

    if (severedTargets.length === 0) continue;

    // Confirm concrete tactical follow-up:
    // Case A: Novotny/Grimshaw double-slider intersection (2 distinct enemy sliders severed at `interSq`)
    const distinctSliders = new Set(severedTargets.map((x) => x.sliderSq));
    const nextPov = frames[i + 2];
    const exploitedTarget = severedTargets.find((st) => {
      const targetPiece = f.posAfter.board.get(st.defendedSq);
      if (nextPov && nextPov.mover === pov) {
        if (nextPov.toSq === st.defendedSq && (nextPov.isCapture || nextPov.isCheckmate)) {
          return true;
        }
        if (nextPov.isCheckmate) return true;
      }
      return Boolean(targetPiece && targetPiece.color === opp && distinctSliders.size >= 2);
    });

    if (exploitedTarget || (distinctSliders.size >= 2 && nextPov?.mover === pov)) {
      const chosen = exploitedTarget ?? severedTargets[0];
      return {
        id: 'interference',
        plyIndex: f.plyIndex,
        actorSquare: makeSquare(interSq),
        targetSquares: [makeSquare(chosen.sliderSq), makeSquare(chosen.defendedSq)],
      };
    }
  }
  return null;
}

function detectAttraction(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  const opp = oppositeColor(pov);

  for (let i = 0; i + 2 < frames.length; i++) {
    const f = frames[i];
    const oppReply = frames[i + 1];
    const followUp = frames[i + 2];
    if (f.mover !== pov || (f.plyIndex !== 1 && f.plyIndex !== 3)) continue;
    if (oppReply.mover !== opp || followUp.mover !== pov) continue;

    const attrSq = f.toSq;
    // Opponent king or queen is drawn onto `attrSq`
    if (
      oppReply.toSq !== attrSq ||
      (oppReply.movedPiece.role !== 'king' && oppReply.movedPiece.role !== 'queen')
    ) {
      continue;
    }

    // Must be a sacrifice or forcing lure (moved piece captured on attrSq by king/queen)
    if (!oppReply.isCapture) continue;

    // Follow-up exploits the lured king/queen on `attrSq`: mate, check-fork/fork, skewer, or pin!
    const followPiece = followUp.movedPiece;
    const followAtt = attacks(followPiece, followUp.toSq, followUp.posAfter.board.occupied);
    const hitsLuredPiece = followAtt.has(attrSq);

    // Check discovered slider attack on `attrSq` as well
    let discoveredHitsLured = false;
    for (const sq of followUp.posAfter.board.occupied) {
      const sp = followUp.posAfter.board.get(sq);
      if (sp && sp.color === pov && SLIDER_ROLES.has(sp.role)) {
        if (attacks(sp, sq, followUp.posAfter.board.occupied).has(attrSq)) {
          discoveredHitsLured = true;
          break;
        }
      }
    }

    if (followUp.isCheckmate || hitsLuredPiece || discoveredHitsLured) {
      return {
        id: 'attraction',
        plyIndex: f.plyIndex,
        actorSquare: makeSquare(attrSq),
        targetSquares: [makeSquare(oppReply.fromSq), makeSquare(attrSq)],
        subjectSq: makeSquare(oppReply.fromSq),
      };
    }
  }
  return null;
}

function detectDeflection(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  const opp = oppositeColor(pov);

  for (let i = 0; i + 2 < frames.length; i++) {
    const f = frames[i];
    const oppReply = frames[i + 1];
    const followUp = frames[i + 2];
    if (f.mover !== pov || (f.plyIndex !== 1 && f.plyIndex !== 3)) continue;
    if (oppReply.mover !== opp || followUp.mover !== pov) continue;

    const defFromSq = oppReply.fromSq;
    const defenderPiece = oppReply.movedPiece;
    const dutySq = followUp.toSq;
    if (dutySq === f.toSq || dutySq === defFromSq) continue;

    // Did `defenderPiece` on `defFromSq` defend `dutySq` before being forced/lured away?
    const defendedBefore = attacks(
      defenderPiece,
      defFromSq,
      f.posAfter.board.occupied
    ).has(dutySq);
    if (!defendedBefore) continue;

    // After `oppReply`, `defenderPiece` on `oppReply.toSq` must NO LONGER defend `dutySq` (or was traded/pinned)
    const stillDefends =
      oppReply.posAfter.board.get(oppReply.toSq)?.color === opp &&
      attacks(defenderPiece, oppReply.toSq, oppReply.posAfter.board.occupied).has(dutySq);
    if (stillDefends) continue;

    // And `f` must have directly provoked `oppReply` (captured on `f.toSq`, gave check, or attacked `defenderPiece`)
    const provoked =
      oppReply.toSq === f.toSq ||
      f.isCheck ||
      attacks(f.movedPiece, f.toSq, f.posAfter.board.occupied).has(defFromSq);
    if (!provoked) continue;

    if (followUp.isCapture || followUp.isCheckmate) {
      return {
        id: 'deflection',
        plyIndex: f.plyIndex,
        actorSquare: makeSquare(f.toSq),
        targetSquares: [makeSquare(defFromSq), makeSquare(dutySq)],
        subjectSq: makeSquare(defFromSq),
      };
    }
  }
  return null;
}

function detectCapturingDefender(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  const opp = oppositeColor(pov);

  for (let i = 0; i + 2 < frames.length; i++) {
    const f = frames[i];
    const oppReply = frames[i + 1];
    const followUp = frames[i + 2];
    if (f.mover !== pov || (f.plyIndex !== 1 && f.plyIndex !== 3)) continue;
    if (!f.isCapture || !f.capturedPiece || f.capturedSq === undefined) continue;
    if (oppReply.mover !== opp || followUp.mover !== pov) continue;

    const removedDefender = f.capturedPiece;
    const removedSq = f.capturedSq;
    const targetSq = followUp.toSq;
    if (targetSq === removedSq) continue;

    // Verify `removedDefender` defended `targetSq` in `f.posBefore`
    const defendedTarget = attacks(
      removedDefender,
      removedSq,
      f.posBefore.board.occupied
    ).has(targetSq);
    if (!defendedTarget) continue;

    // Follow-up captures the newly underdefended piece or mates on `targetSq` with net material gain / mate
    const matBefore = boardMaterialDiff(f.posBefore.board, pov);
    const matAfter = boardMaterialDiff(followUp.posAfter.board, pov);
    if (followUp.isCheckmate || (followUp.isCapture && matAfter - matBefore >= 150)) {
      return {
        id: 'capturingDefender',
        plyIndex: f.plyIndex,
        actorSquare: makeSquare(removedSq),
        targetSquares: [makeSquare(removedSq), makeSquare(targetSq)],
      };
    }
  }
  return null;
}

function hasAnySafeSquare(pos: Chess, sq: Square, piece: Piece): boolean {
  const dests = pos.dests(sq);
  if (dests.isEmpty()) return false;
  for (const d of dests) {
    // If moving `piece` from `sq` to `d` does not lose material (`SEE >= -50`), it has a safe escape!
    const see = staticExchangeEval(pos.board, sq, d, false);
    if (see >= -50) {
      // Also check that `d` is valid and doesn't leave `piece` attacked by a strictly lower-valued enemy pawn/minor
      return true;
    }
  }
  return false;
}

function detectTrappedPiece(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  const opp = oppositeColor(pov);

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.mover !== pov || (f.plyIndex !== 1 && f.plyIndex !== 3)) continue;
    if (f.isCheck) continue; // check-forks are forks/mates, not trapped piece motifs

    for (const sq of f.posAfter.board.occupied) {
      const ep = f.posAfter.board.get(sq);
      if (!ep || ep.color !== opp || ep.role === 'king' || ep.role === 'pawn') continue;

      // Must be attacked in `f.posAfter` by a lower-valued `pov` piece (or undefended)
      const attackersAfter = f.posAfter.kingAttackers(sq, pov, f.posAfter.board.occupied);
      if (attackersAfter.isEmpty()) continue;

      let canWinOnSpot = false;
      for (const aSq of attackersAfter) {
        if (staticExchangeEval(f.posAfter.board, aSq, sq) >= 150) {
          canWinOnSpot = true;
          break;
        }
      }
      if (!canWinOnSpot) continue;

      // Verify piece was NOT already freely hanging with 0 safe moves before `f` unless `f` is the attacking/closing move
      const movedAttacksIt = attacks(f.movedPiece, f.toSq, f.posAfter.board.occupied).has(sq);
      const hadEscapeBefore = hasAnySafeSquare(f.posBefore, sq, ep);
      if (!movedAttacksIt && !hadEscapeBefore) continue;

      // Crucial trapped condition: 0 safe escape squares in `f.posAfter`!
      if (hasAnySafeSquare(f.posAfter, sq, ep)) continue;

      // Confirm captured within next 3 plies (never claim trapped on an unproven 1-ply PV)
      let capturedInPv = false;
      const matStart = boardMaterialDiff(f.posBefore.board, pov);
      for (let j = i + 1; j < Math.min(frames.length, i + 4); j++) {
        const jf = frames[j];
        if (
          jf.mover === pov &&
          jf.isCapture &&
          jf.capturedPiece?.role === ep.role &&
          boardMaterialDiff(jf.posAfter.board, pov) - matStart >= 150
        ) {
          capturedInPv = true;
          break;
        }
        if (boardMaterialDiff(jf.posAfter.board, pov) - matStart >= 150) {
          capturedInPv = true;
          break;
        }
      }

      if (capturedInPv) {
        return {
          id: 'trappedPiece',
          plyIndex: f.plyIndex,
          actorSquare: makeSquare(f.toSq),
          targetSquares: [makeSquare(sq)],
        };
      }
    }
  }
  return null;
}

function detectFork(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  const opp = oppositeColor(pov);

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.mover !== pov || (f.plyIndex !== 1 && f.plyIndex !== 3)) continue;

    const forker = f.posAfter.board.get(f.toSq);
    if (!forker || forker.color !== pov || forker.role === 'king') continue;

    // Forking piece must not be profitably capturable for free on `f.toSq` unless it delivers check (forcing king evasion) or wins back more
    const oppAttackersOnForker = f.posAfter.kingAttackers(f.toSq, opp, f.posAfter.board.occupied);
    if (!oppAttackersOnForker.isEmpty()) {
      let bestOppCaptureGain = -99999;
      for (const oaSq of oppAttackersOnForker) {
        const oaPiece = f.posAfter.board.get(oaSq);
        if (!oaPiece) continue;
        // Check if opponent's capture on `f.toSq` is actually legal in `f.posAfter`!
        if (!f.posAfter.dests(oaSq).has(f.toSq)) continue;
        const gainForOpp = staticExchangeEval(f.posAfter.board, oaSq, f.toSq);
        if (gainForOpp > bestOppCaptureGain) bestOppCaptureGain = gainForOpp;
      }
      // Account for any material `f` already just captured on `f.toSq`
      const alreadyWon = f.capturedPiece ? ROLE_VALUE_CP[f.capturedPiece.role] : 0;
      if (bestOppCaptureGain - alreadyWon > 50) {
        continue;
      }
    }

    const att = attacks(forker, f.toSq, f.posAfter.board.occupied);
    const forkTargets: Square[] = [];
    const forkerVal = ROLE_VALUE_CP[forker.role];

    for (const tSq of att) {
      const tp = f.posAfter.board.get(tSq);
      if (!tp || tp.color !== opp) continue;
      if (tp.role === 'king') {
        forkTargets.push(tSq);
        continue;
      }
      const tpVal = ROLE_VALUE_CP[tp.role];
      const seeOnTarget = staticExchangeEval(f.posAfter.board, f.toSq, tSq);
      if (tpVal > forkerVal || (tpVal >= 300 && seeOnTarget >= 150)) {
        forkTargets.push(tSq);
      }
    }

    if (forkTargets.length < 2) continue;

    // Confirm one of the targets falls on `ply + 2` (or PV ends / wins >= 150cp material)
    const followUp = frames[i + 2];
    const winsInPv =
      !followUp ||
      followUp.isCheckmate ||
      forkTargets.includes(followUp.toSq) ||
      boardMaterialDiff(followUp.posAfter.board, pov) - boardMaterialDiff(f.posBefore.board, pov) >=
        150;

    if (winsInPv) {
      return {
        id: 'fork',
        plyIndex: f.plyIndex,
        actorSquare: makeSquare(f.toSq),
        targetSquares: forkTargets.slice(0, 2).map((s) => makeSquare(s)),
      };
    }
  }
  return null;
}

function detectSkewer(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  const opp = oppositeColor(pov);

  for (let i = 0; i + 2 < frames.length; i++) {
    const f = frames[i];
    const oppReply = frames[i + 1];
    const followUp = frames[i + 2];
    if (f.mover !== pov || (f.plyIndex !== 1 && f.plyIndex !== 3)) continue;
    if (oppReply.mover !== opp || followUp.mover !== pov) continue;

    // Check every `pov` slider on `f.posAfter` (covers both direct slider skewers and discovered skewers!)
    for (const sliderSq of f.posAfter.board.occupied) {
      const slider = f.posAfter.board.get(sliderSq);
      if (!slider || slider.color !== pov || !SLIDER_ROLES.has(slider.role)) continue;

      const directAtt = attacks(slider, sliderSq, f.posAfter.board.occupied);
      for (const frontSq of directAtt) {
        const frontPiece = f.posAfter.board.get(frontSq);
        if (!frontPiece || frontPiece.color !== opp) continue;
        if (!isSliderAligned(slider.role, sliderSq, frontSq)) continue;

        // Remove `frontSq` from occupancy to see what lies directly behind `frontSq` along the exact same ray
        const occWithoutFront = f.posAfter.board.occupied.without(frontSq);
        const xrayAtt = attacks(slider, sliderSq, occWithoutFront);
        const lineRay = ray(sliderSq, frontSq);

        for (const backSq of xrayAtt.intersect(lineRay)) {
          if (!between(sliderSq, backSq).has(frontSq)) continue;
          const backPiece = f.posAfter.board.get(backSq);
          if (!backPiece || backPiece.color !== opp || backPiece.role === 'pawn') continue;

          // Skewer condition: front piece is more valuable (or king, or equal major piece forced to evade)
          const frontVal = ROLE_VALUE_CP[frontPiece.role];
          const backVal = ROLE_VALUE_CP[backPiece.role];
          const isValidSkewerHierarchy =
            frontPiece.role === 'king' ||
            frontVal > backVal ||
            (frontVal >= 500 && frontVal === backVal && frontVal > ROLE_VALUE_CP[slider.role]);
          if (!isValidSkewerHierarchy) continue;

          // At `ply + 1` frontPiece moves away, and at `ply + 2` slider captures `backSq`!
          if (
            oppReply.fromSq === frontSq &&
            followUp.fromSq === sliderSq &&
            followUp.toSq === backSq &&
            followUp.isCapture
          ) {
            return {
              id: 'skewer',
              plyIndex: f.plyIndex,
              actorSquare: makeSquare(sliderSq),
              targetSquares: [makeSquare(frontSq), makeSquare(backSq)],
              rayKey: canonicalRayKey(sliderSq, backSq),
            };
          }
        }
      }
    }
  }
  return null;
}

function detectPin(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  const opp = oppositeColor(pov);

  // Inspect pins active either before ply 1 (exploited on ply 1) or created on ply 1/3 (exploited on ply 1..5)
  const candidateStates: Array<{ pos: Chess; plyIndex: number }> = [];
  if (frames.length > 0) {
    candidateStates.push({ pos: frames[0].posBefore, plyIndex: 1 });
  }
  for (const f of frames) {
    if (f.mover === pov && (f.plyIndex === 1 || f.plyIndex === 3)) {
      candidateStates.push({ pos: f.posAfter, plyIndex: f.plyIndex });
    }
  }

  for (const state of candidateStates) {
    const board = state.pos.board;
    for (const sliderSq of board.occupied) {
      const slider = board.get(sliderSq);
      if (!slider || slider.color !== pov || !SLIDER_ROLES.has(slider.role)) continue;

      const directAtt = attacks(slider, sliderSq, board.occupied);
      for (const pinnedSq of directAtt) {
        const pinnedPiece = board.get(pinnedSq);
        if (!pinnedPiece || pinnedPiece.color !== opp || pinnedPiece.role === 'king') continue;
        if (!isSliderAligned(slider.role, sliderSq, pinnedSq)) continue;

        const occWithoutPinned = board.occupied.without(pinnedSq);
        const xrayAtt = attacks(slider, sliderSq, occWithoutPinned);
        const lineRay = ray(sliderSq, pinnedSq);

        for (const behindSq of xrayAtt.intersect(lineRay)) {
          if (!between(sliderSq, behindSq).has(pinnedSq)) continue;
          const behindPiece = board.get(behindSq);
          if (!behindPiece || behindPiece.color !== opp) continue;

          // Pin hierarchy: behindPiece is king (absolute pin) OR strictly higher value than pinnedPiece (relative pin)
          const isAbsolutePin = behindPiece.role === 'king';
          const isRelativePin =
            ROLE_VALUE_CP[behindPiece.role] > ROLE_VALUE_CP[pinnedPiece.role] &&
            ROLE_VALUE_CP[behindPiece.role] >= 500;
          if (!isAbsolutePin && !isRelativePin) continue;

          // Check that the PV exploits this pin!
          for (const f of frames) {
            if (f.mover !== pov || f.plyIndex < state.plyIndex) continue;

            // Exploitation A: `pov` attacks or captures `pinnedSq` with another piece/pawn (or wins `pinnedSq`)
            const newPieceAttacksPinned =
              f.fromSq !== sliderSq &&
              (f.toSq === pinnedSq ||
                attacks(f.movedPiece, f.toSq, f.posAfter.board.occupied).has(pinnedSq));

            // Exploitation B: `pov` captures/mates on a square `f.toSq` that `pinnedPiece` pseudo-defended,
            // because `pinnedPiece` is paralyzed by the pin!
            const pinnedStillOnSq =
              f.posBefore.board.get(pinnedSq)?.color === opp &&
              f.posBefore.board.get(pinnedSq)?.role === pinnedPiece.role &&
              f.posBefore.board.get(sliderSq)?.color === pov &&
              f.posBefore.board.get(behindSq)?.color === opp;
            const paralyzedDefenderExploit =
              pinnedStillOnSq &&
              f.toSq !== pinnedSq &&
              (f.isCapture || f.isCheckmate) &&
              attacks(pinnedPiece, pinnedSq, f.posBefore.board.occupied).has(f.toSq);

            if (newPieceAttacksPinned || paralyzedDefenderExploit) {
              return {
                id: 'pin',
                plyIndex: state.plyIndex,
                actorSquare: makeSquare(sliderSq),
                targetSquares: [makeSquare(pinnedSq), makeSquare(behindSq)],
                rayKey: canonicalRayKey(sliderSq, behindSq),
              };
            }
          }
        }
      }
    }
  }
  return null;
}

function detectQuietMove(pov: Color, frames: PvFrame[]): RawCandidateMotif | null {
  if (frames.length < 3) return null;
  const f1 = frames[0];
  if (f1.mover !== pov || f1.isCheck || f1.isCapture || Boolean(f1.promotion)) {
    return null;
  }

  const opp = oppositeColor(pov);
  // Ensure ply 1 does not trivially attack an undefended enemy piece of >= minor value
  const directAtt = attacks(f1.movedPiece, f1.toSq, f1.posAfter.board.occupied);
  let directHangingThreat = 0;
  for (const tSq of directAtt) {
    const tp = f1.posAfter.board.get(tSq);
    if (!tp || tp.color !== opp || tp.role === 'king' || tp.role === 'pawn') continue;
    if (staticExchangeEval(f1.posAfter.board, f1.toSq, tSq) >= 200) {
      directHangingThreat += 1;
    }
  }
  // Note: attacking TWO pieces at once is a fork (handled & excluded above); attacking ONE undefended piece is a simple threat, not a quiet move
  if (directHangingThreat === 1) return null;

  const matStart = boardMaterialDiff(f1.posBefore.board, pov);
  for (const f of frames) {
    if (f.mover !== pov || f.plyIndex < 3) continue;
    const netGain = boardMaterialDiff(f.posAfter.board, pov) - matStart;
    if (f.isCheckmate || netGain >= 200) {
      return {
        id: 'quietMove',
        plyIndex: 1,
        actorSquare: makeSquare(f1.toSq),
        targetSquares: [makeSquare(f1.fromSq), makeSquare(f1.toSq)],
      };
    }
  }
  return null;
}

export interface DetectMotifsOptions {
  zugzwangConfirmed?: boolean;
  maxMotifs?: number;
}

/**
 * Evaluates all 11 clean-room tactical motifs in priority order (1..11) over a 4–6 ply PV,
 * enforcing `THEME_EXCLUSIONS`, ray/piece conflict rules, and a strict cap of max 2 motifs.
 */
export function detectTacticalMotifs(
  startFen: string,
  pvUci: string[],
  options?: DetectMotifsOptions
): MotifEvidence[] {
  const sim = simulatePvFrames(startFen, pvUci, 6);
  if (!sim || sim.frames.length === 0) {
    if (options?.zugzwangConfirmed) {
      return [{ id: 'zugzwang', plyIndex: 1, targetSquares: [] }];
    }
    return [];
  }

  const { pov, frames } = sim;
  const rawFound: RawCandidateMotif[] = [];

  const backRank = detectBackRankMate(pov, frames);
  if (backRank) rawFound.push(backRank);

  if (options?.zugzwangConfirmed) {
    rawFound.push({
      id: 'zugzwang',
      plyIndex: 1,
      actorSquare: makeSquare(frames[0].toSq),
      targetSquares: [makeSquare(frames[0].toSq)],
    });
  }

  const inter = detectInterference(pov, frames);
  if (inter) rawFound.push(inter);

  const attr = detectAttraction(pov, frames);
  if (attr) rawFound.push(attr);

  const defl = detectDeflection(pov, frames);
  if (defl) rawFound.push(defl);

  const capDef = detectCapturingDefender(pov, frames);
  if (capDef) rawFound.push(capDef);

  const trapped = detectTrappedPiece(pov, frames);
  if (trapped) rawFound.push(trapped);

  const fork = detectFork(pov, frames);
  if (fork) rawFound.push(fork);

  const skewer = detectSkewer(pov, frames);
  if (skewer) rawFound.push(skewer);

  const pin = detectPin(pov, frames);
  if (pin) rawFound.push(pin);

  const quiet = detectQuietMove(pov, frames);
  if (quiet) rawFound.push(quiet);

  // Filter by priority order and pairwise exclusions (ray-aware & piece-aware)
  const accepted: RawCandidateMotif[] = [];
  const maxMotifs = Math.max(1, options?.maxMotifs ?? 2);

  for (const cand of rawFound) {
    let excluded = false;
    for (const prev of accepted) {
      const prevExcludes = THEME_EXCLUSIONS[prev.id];
      if (!prevExcludes.includes(cand.id)) continue;

      if (
        (prev.id === 'fork' && cand.id === 'skewer') ||
        (prev.id === 'skewer' && cand.id === 'fork')
      ) {
        if (prev.plyIndex === cand.plyIndex) {
          excluded = true;
          break;
        }
        continue;
      }

      // quietMove excluded when higher-priority motif occurred on ply 1 (or backRankMate/zugzwang)
      if (cand.id === 'quietMove') {
        if (prev.id === 'backRankMate' || prev.id === 'zugzwang' || prev.plyIndex === 1) {
          excluded = true;
          break;
        }
        continue;
      }

      excluded = true;
      break;
    }

    if (!excluded) {
      accepted.push(cand);
      if (accepted.length >= maxMotifs) break;
    }
  }

  return accepted.map(({ id, plyIndex, actorSquare, targetSquares }) => ({
    id,
    plyIndex,
    ...(actorSquare ? { actorSquare } : {}),
    targetSquares,
  }));
}

export function deriveImpliedThemes(
  motifs: ReadonlyArray<MotifEvidence | TacticalMotifId | AuxiliaryThemeId>
): AuxiliaryThemeId[] {
  const implied = new Set<AuxiliaryThemeId>();
  for (const m of motifs) {
    const id = typeof m === 'string' ? m : m.id;
    const list = THEME_IMPLICATIONS[id];
    if (list) {
      for (const imp of list) implied.add(imp);
    }
  }
  return Array.from(implied);
}

/**
 * Counts non-king, non-pawn pieces on the board for null-move hard-skip guard.
 */
export function countNonPawnNonKingPieces(fen: string): number {
  const pos = getPositionFromFen(fen);
  if (!pos) return 0;
  let count = 0;
  for (const sq of pos.board.occupied) {
    const p = pos.board.get(sq);
    if (p && p.role !== 'king' && p.role !== 'pawn') count += 1;
  }
  return count;
}

/**
 * Hard-skip guard for null-move probes:
 * Skip when (a) side to move is in check, (b) non-king/non-pawn pieces <= 2, or (c) |evalCp| >= 550.
 */
export function shouldSkipNullMoveProbe(fen: string, evalCp?: number | null): boolean {
  if (typeof evalCp === 'number' && Number.isFinite(evalCp) && Math.abs(evalCp) >= 550) {
    return true;
  }
  if (createNullMoveFen(fen) === null) {
    return true;
  }
  if (countNonPawnNonKingPieces(fen) <= 2) {
    return true;
  }
  return false;
}

export interface ProphylaxisEvalInput {
  fen: string;
  candidateMoveUci?: string;
  /** Win% (0..100) for the side to move in P */
  sideWinPctBefore: number;
  /** Best PV1 Win% (0..100) for the side to move in P (defaults to sideWinPctBefore) */
  bestMoveWinPct?: number;
  /** Win% (0..100) for the side to move after playing candidateMoveUci */
  candidateMoveWinPct?: number;
  /** Win% (0..100) for the ORIGINAL side to move when passing the turn (nullMove(P)) */
  sideWinPctAfterNullMove: number;
  /** Opponent's threat move UCI discovered in nullMove(P) */
  threatMoveUci?: string;
  threatPvUci?: string[];
  /** Win% (0..100) for the ORIGINAL side to move if opponent plays threatMoveUci after candidateMoveUci */
  sideWinPctAfterThreatOnCandidate?: number | null;
  evalCpBefore?: number | null;
}

const PROPHYLAXIS_CACHE_MAX = 256;
const prophylaxisCache = new Map<string, ProphylaxisReport>();

export function clearProphylaxisCache(): void {
  prophylaxisCache.clear();
}

/**
 * Evaluates false-positive-resistant Null-Move Threat & Prophylaxis rules (Spec §2.1.B).
 */
export function evaluateProphylaxis(input: ProphylaxisEvalInput): ProphylaxisReport {
  const cacheKey = `${normalizeEpd(input.fen)}|${input.candidateMoveUci ?? ''}|${input.sideWinPctBefore.toFixed(1)}|${input.sideWinPctAfterNullMove.toFixed(1)}|${input.threatMoveUci ?? ''}|${input.sideWinPctAfterThreatOnCandidate ?? 'na'}`;
  const cached = prophylaxisCache.get(cacheKey);
  if (cached) return cached;

  if (shouldSkipNullMoveProbe(input.fen, input.evalCpBefore)) {
    const skipped: ProphylaxisReport = {
      hasConcreteThreat: false,
      threatDeltaWinPct: 0,
      isProphylacticMove: false,
    };
    return skipped;
  }

  const threatDeltaWinPct = Math.max(
    0,
    Number((input.sideWinPctBefore - input.sideWinPctAfterNullMove).toFixed(2))
  );
  const hasConcreteThreat =
    threatDeltaWinPct >= 12 && Boolean(input.threatMoveUci && input.threatMoveUci.trim());

  if (!hasConcreteThreat || !input.candidateMoveUci) {
    const res: ProphylaxisReport = {
      hasConcreteThreat,
      ...(hasConcreteThreat && input.threatMoveUci ? { threatMoveUci: input.threatMoveUci } : {}),
      ...(hasConcreteThreat && input.threatPvUci ? { threatPvUci: input.threatPvUci } : {}),
      threatDeltaWinPct,
      isProphylacticMove: false,
    };
    if (prophylaxisCache.size >= PROPHYLAXIS_CACHE_MAX) {
      const oldest = prophylaxisCache.keys().next().value;
      if (oldest) prophylaxisCache.delete(oldest);
    }
    prophylaxisCache.set(cacheKey, res);
    return res;
  }

  const pos = getPositionFromFen(input.fen);
  const candMove = pos ? resolveUciMove(pos, input.candidateMoveUci) : null;
  const threatMove = input.threatMoveUci!.trim().toLowerCase();

  let isProphylacticMove = false;
  let neutralizedDeltaWinPct: number | undefined;

  if (pos && candMove && 'from' in candMove) {
    const mover = pos.turn;
    const opp = oppositeColor(mover);
    const threatFromSq = parseSquare(threatMove.slice(0, 2));

    const nextPos = pos.clone();
    nextPos.play(candMove);

    const givesCheck = nextPos.isCheck();
    const capturesThreatActor = threatFromSq !== undefined && candMove.to === threatFromSq;

    // Check if candidate move merely creates an immediate ply-1 winning capture counter-threat
    const movedPiece = pos.board.get(candMove.from);
    let createsWinningPly1CaptureThreat = false;
    if (movedPiece) {
      const att = attacks(movedPiece, candMove.to, nextPos.board.occupied);
      for (const tSq of att) {
        const tp = nextPos.board.get(tSq);
        if (tp && tp.color === opp && tp.role !== 'king' && tp.role !== 'pawn') {
          if (staticExchangeEval(nextPos.board, candMove.to, tSq) >= 200) {
            createsWinningPly1CaptureThreat = true;
            break;
          }
        }
      }
    }

    // Soundness gate: deltaWin%(m, PV1) <= 3.5pp
    const bestWin = input.bestMoveWinPct ?? input.sideWinPctBefore;
    const candWin = input.candidateMoveWinPct ?? input.sideWinPctBefore;
    const isSound = bestWin - candWin <= 3.5;

    if (!givesCheck && !capturesThreatActor && !createsWinningPly1CaptureThreat && isSound) {
      // Neutralization check: either threatMove is now illegal in P', OR its sting dropped by >= 10pp!
      const threatStillLegal = resolveUciMove(nextPos, threatMove) !== null;
      if (!threatStillLegal) {
        isProphylacticMove = true;
        neutralizedDeltaWinPct = threatDeltaWinPct;
      } else if (
        typeof input.sideWinPctAfterThreatOnCandidate === 'number' &&
        Number.isFinite(input.sideWinPctAfterThreatOnCandidate)
      ) {
        const improvement =
          input.sideWinPctAfterThreatOnCandidate - input.sideWinPctAfterNullMove;
        if (improvement >= 10) {
          isProphylacticMove = true;
          neutralizedDeltaWinPct = Number(improvement.toFixed(2));
        }
      }
    }
  }

  const report: ProphylaxisReport = {
    hasConcreteThreat: true,
    threatMoveUci: input.threatMoveUci,
    ...(input.threatPvUci ? { threatPvUci: input.threatPvUci } : {}),
    threatDeltaWinPct,
    isProphylacticMove,
    ...(neutralizedDeltaWinPct !== undefined ? { neutralizedDeltaWinPct } : {}),
  };
  if (prophylaxisCache.size >= PROPHYLAXIS_CACHE_MAX) {
    const oldest = prophylaxisCache.keys().next().value;
    if (oldest) prophylaxisCache.delete(oldest);
  }
  prophylaxisCache.set(cacheKey, report);
  return report;
}

/**
 * Evaluates Zugzwang probe condition (Spec §2.1.B.5):
 * Not in check, opponent has <= 15 legal moves, oppWinPct(P') <= 25%,
 * and oppWinPct(nullMove(P')) - oppWinPct(P') >= 15pp.
 */
export function evaluateZugzwangProbe(params: {
  fenAfterMove: string;
  opponentWinPct: number;
  opponentWinPctIfPassTurn: number;
}): boolean {
  const pos = getPositionFromFen(params.fenAfterMove);
  if (!pos || pos.isCheck()) return false;

  let legalMoves = 0;
  for (const dests of pos.allDests().values()) {
    legalMoves += dests.size();
  }
  if (legalMoves === 0 || legalMoves > 15) return false;

  return (
    params.opponentWinPct <= 25 &&
    params.opponentWinPctIfPassTurn - params.opponentWinPct >= 15
  );
}

/**
 * Computes concrete structural and king-safety deltas produced by `moveUci` from `beforeFen`.
 * Covers uncastled king-diagonal loosening (e.g. `1. e4 e5 2. f3` -> `weakDiagonalCreated: 'e1-h4'`),
 * king-shield pawn loss, natural knight/central-bishop blockages, and isolated/doubled pawn creation.
 */
export function computeStructuralDeltas(beforeFen: string, moveUci: string): StructuralDeltas {
  const posBefore = getPositionFromFen(beforeFen);
  if (!posBefore) {
    return { kingShieldDelta: 0, pawnWeaknessDelta: 0 };
  }
  const move = resolveUciMove(posBefore, moveUci);
  if (!move || !('from' in move)) {
    return { kingShieldDelta: 0, pawnWeaknessDelta: 0 };
  }

  const mover = posBefore.turn;
  const posAfter = posBefore.clone();
  posAfter.play(move);

  const isWhite = mover === 'white';
  const movedPiece = posBefore.board.get(move.from);
  const fromStr = makeSquare(move.from);
  const toStr = makeSquare(move.to);

  // 1. King shield count around mover's king
  const countKingShield = (pos: Chess): number => {
    const kSq = pos.board.kingOf(mover);
    if (kSq === undefined) return 0;
    const kf = squareFile(kSq);
    const kr = squareRank(kSq);
    const shieldRanks = isWhite ? [kr + 1, kr + 2] : [kr - 1, kr - 2];
    let shield = 0;
    for (let df = -1; df <= 1; df++) {
      const f = kf + df;
      if (f < 0 || f > 7) continue;
      for (const r of shieldRanks) {
        if (r < 0 || r > 7) continue;
        const p = pos.board.get(r * 8 + f);
        if (p && p.color === mover && p.role === 'pawn') {
          shield += r === shieldRanks[0] ? 2 : 1;
        }
      }
    }
    return shield;
  };
  const kingShieldDelta = countKingShield(posAfter) - countKingShield(posBefore);

  // 2. Weak king diagonal creation (e.g. White king on e1 + f2->f3/f4 opens e1-h4; d2 moved + c2/e2 or f2 opens diagonals)
  let weakDiagonalCreated: string | undefined;
  const kingSq = posAfter.board.kingOf(mover);
  if (kingSq !== undefined && movedPiece?.role === 'pawn') {
    if (isWhite && kingSq === 4 && fromStr === 'f2') {
      weakDiagonalCreated = 'e1-h4';
    } else if (!isWhite && kingSq === 60 && fromStr === 'f7') {
      weakDiagonalCreated = 'e8-h5';
    } else if (isWhite && (kingSq === 6 || kingSq === 4) && (fromStr === 'g2' || fromStr === 'f2')) {
      weakDiagonalCreated = kingSq === 6 ? 'g1-a7' : 'e1-h4';
    } else if (!isWhite && (kingSq === 62 || kingSq === 60) && (fromStr === 'g7' || fromStr === 'f7')) {
      weakDiagonalCreated = kingSq === 62 ? 'g8-a2' : 'e8-h5';
    }
  }

  // 3. Blocked natural minor-piece development
  let blockedNaturalDev: string | undefined;
  if (movedPiece?.role === 'pawn') {
    if (isWhite && toStr === 'f3' && posAfter.board.get(6)?.role === 'knight' && posAfter.board.get(6)?.color === 'white') {
      blockedNaturalDev = 'f3';
    } else if (!isWhite && toStr === 'f6' && posAfter.board.get(62)?.role === 'knight' && posAfter.board.get(62)?.color === 'black') {
      blockedNaturalDev = 'f6';
    } else if (isWhite && toStr === 'c3' && posAfter.board.get(1)?.role === 'knight' && posAfter.board.get(1)?.color === 'white') {
      blockedNaturalDev = 'c3';
    } else if (!isWhite && toStr === 'c6' && posAfter.board.get(57)?.role === 'knight' && posAfter.board.get(57)?.color === 'black') {
      blockedNaturalDev = 'c6';
    } else if (
      isWhite &&
      toStr === 'd3' &&
      posBefore.board.get(12)?.role === 'pawn' &&
      posBefore.board.get(12)?.color === 'white' &&
      posAfter.board.get(5)?.role === 'bishop' &&
      posAfter.board.get(5)?.color === 'white'
    ) {
      blockedNaturalDev = 'f1';
    } else if (
      !isWhite &&
      toStr === 'd6' &&
      posBefore.board.get(52)?.role === 'pawn' &&
      posBefore.board.get(52)?.color === 'black' &&
      posAfter.board.get(61)?.role === 'bishop' &&
      posAfter.board.get(61)?.color === 'black'
    ) {
      blockedNaturalDev = 'f8';
    }
  }

  // 4. Pawn weakness delta (isolated + doubled files)
  const beforeTel = analyzePositionTelemetry(beforeFen, 'en');
  const afterFen = `${beforeFen}`;
  let pawnWeaknessDelta = 0;
  if (beforeTel) {
    // Count isolated + doubled directly on posAfter vs posBefore
    const countPawnWeaknesses = (pos: Chess): number => {
      const filesCount = [0, 0, 0, 0, 0, 0, 0, 0];
      for (const sq of pos.board.pawn) {
        const p = pos.board.get(sq);
        if (p?.color === mover) filesCount[squareFile(sq)] += 1;
      }
      let weaknesses = 0;
      for (let f = 0; f < 8; f++) {
        if (filesCount[f] === 0) continue;
        if (filesCount[f] > 1) weaknesses += filesCount[f] - 1; // doubled
        const left = f > 0 ? filesCount[f - 1] : 0;
        const right = f < 7 ? filesCount[f + 1] : 0;
        if (left === 0 && right === 0) weaknesses += 1; // isolated
      }
      return weaknesses;
    };
    void afterFen;
    pawnWeaknessDelta = countPawnWeaknesses(posAfter) - countPawnWeaknesses(posBefore);
  }

  return {
    kingShieldDelta,
    ...(weakDiagonalCreated ? { weakDiagonalCreated } : {}),
    ...(blockedNaturalDev ? { blockedNaturalDev } : {}),
    pawnWeaknessDelta,
  };
}

export interface ArchetypeClassificationInput {
  moveUci: string;
  sharpness: number; // 0..100
  fragility?: number; // 0..100
  positionWinPct: number; // Win%(P) 0..100 for side to move
  pv1WinPct: number; // Win%(PV1) 0..100
  pv2WinPct?: number; // Win%(PV2) 0..100
  moveWinPct: number; // Win%(m) 0..100
  engineMoveUci?: string;
  humanMoveUci?: string;
  engineMoveWinPct?: number;
  engineMoveRisk?: number;
  candidate?: Partial<ShamataStudioCandidate> | null;
  motifsCount: number;
  structuralDeltas?: StructuralDeltas;
}

/**
 * Calibrated top-down 6 SHAMATA_JSON Archetype classifier (Spec §2.1.C).
 * Evaluates strictly 1 -> 6 and stops at the first match; returns `null` on normal quiet/routine moves.
 */
export function classifyShamataArchetype(
  input: ArchetypeClassificationInput
): ShamataArchetypeId | null {
  const cand = input.candidate ?? {};
  const ownGap = typeof cand.own_gap === 'number' ? cand.own_gap : 0;
  const oppGap = typeof cand.opp_gap === 'number' ? cand.opp_gap : 0;
  const risk = typeof cand.risk === 'number' ? cand.risk : 0;
  const objCp = typeof cand.obj_cp === 'number' ? cand.obj_cp : 0;
  const practicalCp = typeof cand.practical_cp === 'number' ? cand.practical_cp : objCp;
  const depthJump = typeof cand.depth_jump === 'number' ? cand.depth_jump : 0;
  const computerMove = Boolean(cand.computer_move);
  const fragility =
    typeof input.fragility === 'number'
      ? input.fragility
      : typeof cand.fragility === 'number'
        ? cand.fragility
        : 0;

  const moveNorm = input.moveUci.trim().toLowerCase();
  const engineNorm = (input.engineMoveUci ?? '').trim().toLowerCase();
  const humanNorm = (input.humanMoveUci ?? '').trim().toLowerCase();

  const pv1MinusPv2WinPct =
    typeof input.pv2WinPct === 'number' ? input.pv1WinPct - input.pv2WinPct : 0;
  const deltaWinVsPv1 = Math.max(0, input.pv1WinPct - input.moveWinPct);

  // 1. only_lifeline
  if ((ownGap >= 150 || pv1MinusPv2WinPct >= 15) && input.pv1WinPct >= 35) {
    return 'only_lifeline';
  }

  // 2. computer_tightrope
  if (computerMove && risk >= 55 && (objCp - practicalCp >= 45 || depthJump >= 6)) {
    return 'computer_tightrope';
  }

  // 3. practical_trap
  if (oppGap >= 120 && risk <= 45 && deltaWinVsPv1 <= 4.0) {
    return 'practical_trap';
  }

  // 4. practical_preference
  const engineWin = input.engineMoveWinPct ?? input.pv1WinPct;
  const engineRisk = typeof input.engineMoveRisk === 'number' ? input.engineMoveRisk : risk;
  if (
    moveNorm &&
    humanNorm &&
    engineNorm &&
    moveNorm === humanNorm &&
    moveNorm !== engineNorm &&
    Math.max(0, engineWin - input.moveWinPct) <= 3.5 &&
    engineRisk - risk >= 18
  ) {
    return 'practical_preference';
  }

  // 5. fragile_equilibrium
  if (
    input.sharpness <= 35 &&
    fragility >= 65 &&
    input.positionWinPct >= 35 &&
    input.positionWinPct <= 65
  ) {
    return 'fragile_equilibrium';
  }

  // 6. quiet_structural_flaw
  const sd = input.structuralDeltas;
  const hasStructuralConcession = Boolean(
    sd &&
      (sd.kingShieldDelta < 0 ||
        Boolean(sd.weakDiagonalCreated) ||
        sd.pawnWeaknessDelta > 0 ||
        Boolean(sd.blockedNaturalDev))
  );
  if (
    input.sharpness <= 30 &&
    input.motifsCount === 0 &&
    deltaWinVsPv1 >= 5.0 &&
    hasStructuralConcession
  ) {
    return 'quiet_structural_flaw';
  }

  return null;
}

export function getArchetypePresentation(
  id: ShamataArchetypeId,
  lang: LanguageId
): {
  badgeLabel: string;
  leadSentence: string;
  dotKind: 'accent' | 'warning' | 'danger' | 'info';
} {
  const isNl = lang === 'nl';
  switch (id) {
    case 'only_lifeline':
      return {
        badgeLabel: isNl ? 'Enige Reddingslijn' : 'Only Lifeline',
        leadSentence: isNl
          ? 'De enige zet die overeind blijft; elk alternatief geeft direct beslissend spel weg.'
          : 'The only move that holds the position together; every alternative concedes decisive ground at once.',
        dotKind: 'danger',
      };
    case 'computer_tightrope':
      return {
        badgeLabel: isNl ? 'Computer-Koorddans' : 'Computer Tightrope',
        leadSentence: isNl
          ? 'Objectief het sterkst, maar praktisch smal: vraagt precieze vervolgrekening onder druk.'
          : 'Objectively strongest, yet practically narrow: demands exact follow-up calculation under pressure.',
        dotKind: 'warning',
      };
    case 'practical_trap':
      return {
        badgeLabel: isNl ? 'Praktische Proef' : 'Practical Trap',
        leadSentence: isNl
          ? 'Stelt de tegenstander voor een concrete proef; alleen de exacte reactie houdt stand.'
          : 'Poses a concrete practical test to the opponent; only an exact reply keeps equality.',
        dotKind: 'accent',
      };
    case 'practical_preference':
      return {
        badgeLabel: isNl ? 'Praktische Voorkeur' : 'Practical Preference',
        leadSentence: isNl
          ? 'Volwassen praktische keuze: geeft nauwelijks evaluatie op, maar houdt het risico laag.'
          : 'Mature practical choice: concedes negligible objective ground while keeping human risk low.',
        dotKind: 'info',
      };
    case 'fragile_equilibrium':
      return {
        badgeLabel: isNl ? 'Broos Evenwicht' : 'Fragile Equilibrium',
        leadSentence: isNl
          ? 'Oogt rustig, maar het evenwicht is broos en klapt bij één onnauwkeurigheid om.'
          : 'Looks calm on the surface, yet the balance is fragile and tips on a single slip.',
        dotKind: 'warning',
      };
    case 'quiet_structural_flaw':
      return {
        badgeLabel: isNl ? 'Stille Structuurconcessie' : 'Quiet Structural Flaw',
        leadSentence: isNl
          ? 'Geen onmiddellijke tactiek, maar creëert een blijvende structuur- of koningsverzwakking.'
          : 'No immediate tactical blow, yet leaves a lasting structural or king-safety concession.',
        dotKind: 'warning',
      };
  }
}

export function getMotifBadgeLabel(
  id: TacticalMotifId | 'prophylaxis',
  lang: LanguageId
): string {
  const isNl = lang === 'nl';
  switch (id) {
    case 'prophylaxis':
      return isNl ? 'Profylaxe' : 'Prophylaxis';
    case 'backRankMate':
      return isNl ? 'Achterlijnmat' : 'Back-Rank Mate';
    case 'zugzwang':
      return isNl ? 'Zetdwang' : 'Zugzwang';
    case 'interference':
      return isNl ? 'Interferentie' : 'Interference';
    case 'attraction':
      return isNl ? 'Lokzet' : 'Attraction';
    case 'deflection':
      return isNl ? 'Afleiding' : 'Deflection';
    case 'capturingDefender':
      return isNl ? 'Uitschakelen Verdediger' : 'Capturing Defender';
    case 'trappedPiece':
      return isNl ? 'Ingesloten Stuk' : 'Trapped Piece';
    case 'fork':
      return isNl ? 'Vork' : 'Fork';
    case 'skewer':
      return isNl ? 'Spies' : 'Skewer';
    case 'pin':
      return isNl ? 'Penning' : 'Pin';
    case 'quietMove':
      return isNl ? 'Stille Zet' : 'Quiet Move';
  }
}

/**
 * Derives a live `PositionFactBundle` from a position + `SHAMATA_JSON` StudioReport (or turning-point context).
 */
export function buildPositionFactBundle(params: {
  beforeFen: string;
  moveUci: string;
  beforeCpWhite: number;
  afterCpWhite: number;
  beforeMateWhite?: number | null;
  afterMateWhite?: number | null;
  pvUciAfterMove?: string[];
  sharpness?: number;
  studioReport?: ShamataStudioReport | null;
  prophylaxis?: ProphylaxisReport | null;
  zugzwangConfirmed?: boolean;
}): PositionFactBundle {
  const posBefore = getPositionFromFen(params.beforeFen);
  const isWhiteMove = posBefore ? posBefore.turn === 'white' : true;
  const winPctBefore = computeMoverWinPercent(
    params.beforeCpWhite,
    params.beforeMateWhite ?? null,
    isWhiteMove
  );
  const winPctAfter = computeMoverWinPercent(
    params.afterCpWhite,
    params.afterMateWhite ?? null,
    isWhiteMove
  );

  // Simulate position after `moveUci` so `detectTacticalMotifs` evaluates opponent's punishing PV (or if moveUci IS the PV1 best move, evaluates PV from beforeFen!)
  let primaryMotifs: MotifEvidence[] = [];
  if (params.pvUciAfterMove && params.pvUciAfterMove.length > 0) {
    if (
      params.pvUciAfterMove[0]?.trim().toLowerCase() === params.moveUci.trim().toLowerCase()
    ) {
      primaryMotifs = detectTacticalMotifs(params.beforeFen, params.pvUciAfterMove, {
        zugzwangConfirmed: params.zugzwangConfirmed,
      });
    } else if (posBefore) {
      const m = resolveUciMove(posBefore, params.moveUci);
      if (m) {
        const afterPos = posBefore.clone();
        afterPos.play(m);
        // Reconstruct FEN via playUciOnFen-safe path
        const structuralAfter = params.pvUciAfterMove;
        const posFenParts = params.beforeFen.trim().split(/\s+/);
        void posFenParts;
        primaryMotifs = detectTacticalMotifsFromPosition(afterPos, structuralAfter, {
          zugzwangConfirmed: params.zugzwangConfirmed,
        });
      }
    }
  }

  const impliedThemes = deriveImpliedThemes(primaryMotifs);
  const structuralDeltas = computeStructuralDeltas(params.beforeFen, params.moveUci);

  const report = params.studioReport ?? null;
  const moveNorm = params.moveUci.trim().toLowerCase();
  const matchedCand =
    report?.candidates.find((c) => c.move.trim().toLowerCase() === moveNorm) ??
    report?.candidates[0] ??
    null;
  const engineCand = report
    ? report.candidates.find(
        (c) => c.move.trim().toLowerCase() === report.engine_move.trim().toLowerCase()
      ) ?? report.candidates[0]
    : null;
  const secondCand = report && report.candidates.length >= 2 ? report.candidates[1] : null;

  const pv1WinPct = engineCand
    ? computeMoverWinPercent(
        isWhiteMove ? engineCand.obj_cp : -engineCand.obj_cp,
        null,
        isWhiteMove
      )
    : winPctBefore;
  const pv2WinPct = secondCand
    ? computeMoverWinPercent(
        isWhiteMove ? secondCand.obj_cp : -secondCand.obj_cp,
        null,
        isWhiteMove
      )
    : undefined;

  const sharpness = report?.sharpness ?? params.sharpness ?? 25;
  const archetype = classifyShamataArchetype({
    moveUci: params.moveUci,
    sharpness,
    fragility: matchedCand?.fragility,
    positionWinPct: winPctBefore,
    pv1WinPct,
    pv2WinPct,
    moveWinPct: winPctAfter,
    engineMoveUci: report?.engine_move,
    humanMoveUci: report?.human_move,
    engineMoveWinPct: pv1WinPct,
    engineMoveRisk: engineCand?.risk,
    candidate: matchedCand,
    motifsCount: primaryMotifs.length,
    structuralDeltas,
  });

  const lossCp = Math.max(
    0,
    (isWhiteMove ? 1 : -1) * (params.beforeCpWhite - params.afterCpWhite)
  );
  const transitionBucket = classifyEvalTransition({
    ply: 1,
    moveNumber: 1,
    isWhiteMove,
    san: params.moveUci,
    uci: params.moveUci,
    classification: lossCp >= 200 ? 'blunder' : lossCp >= 100 ? 'mistake' : 'inaccuracy',
    beforeFen: params.beforeFen,
    afterFen: params.beforeFen,
    beforeCpWhite: params.beforeCpWhite,
    afterCpWhite: params.afterCpWhite,
    beforeMateWhite: params.beforeMateWhite ?? null,
    afterMateWhite: params.afterMateWhite ?? null,
    beforeLabel: '',
    afterLabel: '',
    lossCp,
  });

  return {
    fen: params.beforeFen,
    moveUci: params.moveUci,
    winPctBefore,
    winPctAfter,
    transitionBucket,
    primaryMotifs,
    impliedThemes,
    prophylaxis: params.prophylaxis ?? null,
    archetype,
    structuralDeltas,
  };
}

function detectTacticalMotifsFromPosition(
  pos: Chess,
  pvUci: string[],
  options?: DetectMotifsOptions
): MotifEvidence[] {
  // Fast inline FEN reconstruction via chessops makeFen
  const setup = pos.toSetup();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let empty = 0;
    let row = '';
    for (let f = 0; f < 8; f++) {
      const p = setup.board.get(r * 8 + f);
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        const ch =
          p.role === 'knight'
            ? 'n'
            : p.role === 'king'
              ? 'k'
              : p.role === 'queen'
                ? 'q'
                : p.role === 'rook'
                  ? 'r'
                  : p.role === 'bishop'
                    ? 'b'
                    : 'p';
        row += p.color === 'white' ? ch.toUpperCase() : ch;
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }
  const turn = setup.turn === 'white' ? 'w' : 'b';
  let castling = '';
  if (setup.castlingRights.has(7)) castling += 'K';
  if (setup.castlingRights.has(0)) castling += 'Q';
  if (setup.castlingRights.has(63)) castling += 'k';
  if (setup.castlingRights.has(56)) castling += 'q';
  if (!castling) castling = '-';
  const ep = setup.epSquare !== undefined ? `${files[squareFile(setup.epSquare)]}${squareRank(setup.epSquare) + 1}` : '-';
  const fen = `${rows.join('/')} ${turn} ${castling} ${ep} ${setup.halfmoves} ${setup.fullmoves}`;
  return detectTacticalMotifs(fen, pvUci, options);
}
