import { makeSquare, parseSquare, squareFile, squareRank, type Role } from 'chessops';
import { INITIAL_FEN, parseFen } from 'chessops/fen';
import { getPositionFromFen, getSoundKindForSan, playMoveOnFen } from '../chessRules';
import type {
  EBoardFsmState,
  EBoardLedCommand,
  EBoardResolvedMove,
  EBoardSnapshot,
  EBoardSquareDiff,
  EBoardSquareMap,
  EBoardSquareOccupation,
} from './types';

export const SILENT_TRANSIENT_WINDOW_MS = 800;
export const AMBIGUOUS_CASTLE_WINDOW_MS = 1500;
export const PENDING_SPECIAL_WATCHDOG_MS = 6000;
export const PROMOTION_SWAP_WINDOW_MS = 1200;

export interface EBoardFsmContext {
  state: EBoardFsmState;
  expectedFen: string;
  physicalMap: EBoardSquareMap;
  recognitionKind: 'PR' | 'SO';
  diffs: EBoardSquareDiff[];
  liftedSquares: string[];
  firstPieceLiftMs: number | null;
  transientSinceMs: number | null;
  ambiguousSinceMs: number | null;
  pendingMoveKind: 'castling' | 'en-passant' | 'promotion' | null;
  pendingPromotionMove: { from: string; to: string; needsConfirmMinorRook?: boolean } | null;
  pendingOpponentUci: string | null;
  flippedOrientation: boolean;
  otbMode: boolean;
  detachedFromHead: boolean;
}

export type EBoardFsmEvent =
  | { type: 'CONNECT_READY'; snapshot: EBoardSnapshot; expectedFen: string }
  | { type: 'DISCONNECT' }
  | { type: 'SNAPSHOT'; snapshot: EBoardSnapshot; timestampMs: number }
  | { type: 'TICK'; timestampMs: number }
  | {
      type: 'GUI_FEN_CHANGED';
      fen: string;
      isHead: boolean;
      mode: 'analysis' | 'sparring' | 'repertoire' | 'training' | 'otb' | 'external';
    }
  | { type: 'OPPONENT_MOVE_QUEUED'; uci: string; nextFen: string }
  | { type: 'PROMOTION_CONFIRMED'; piece: 'q' | 'r' | 'n' | 'b' }
  | { type: 'PROMOTION_CANCELLED' }
  | { type: 'TRAINING_REVEAL_CHANGED'; revealed: boolean }
  | { type: 'SET_FREE_SETUP'; enabled: boolean }
  | { type: 'SET_EXTERNAL_CONTROL'; paused: boolean }
  | { type: 'FORCE_SYNC_BOARD_TO_GUI' }
  | { type: 'FORCE_SYNC_GUI_TO_BOARD'; physicalFen?: string };

export interface EBoardFsmStepResult {
  context: EBoardFsmContext;
  resolvedMoves: EBoardResolvedMove[];
  suppressAudioAndErrorUi: boolean;
  ledCommands: EBoardLedCommand[];
  soundCue?: 'move' | 'capture' | 'castle' | 'check' | 'promote' | 'illegal' | 'sync';
  promptMinorRookConfirm?: boolean;
}

const ALL_SQUARES: string[] = (() => {
  const squares: string[] = [];
  for (let sq = 0; sq < 64; sq++) {
    squares.push(makeSquare(sq));
  }
  return squares;
})();

const PROMOTION_ROLES: ReadonlyArray<'q' | 'r' | 'b' | 'n'> = ['q', 'r', 'b', 'n'];

const CASTLE_ROOK_NORMALIZATION: Record<string, string> = {
  e1h1: 'e1g1',
  e1a1: 'e1c1',
  e8h8: 'e8g8',
  e8a8: 'e8c8',
};

function roleToPieceChar(color: 'white' | 'black', role: Role): EBoardSquareOccupation {
  const ch =
    role === 'pawn'
      ? 'p'
      : role === 'knight'
        ? 'n'
        : role === 'bishop'
          ? 'b'
          : role === 'rook'
            ? 'r'
            : role === 'queen'
              ? 'q'
              : 'k';
  return (color === 'white' ? ch.toUpperCase() : ch) as EBoardSquareOccupation;
}

function flipSquareName(square: string): string {
  const sq = parseSquare(square);
  if (sq === undefined) return square;
  const f = 7 - squareFile(sq);
  const r = 7 - squareRank(sq);
  return makeSquare(r * 8 + f);
}

function flipSquareMap(map: EBoardSquareMap): EBoardSquareMap {
  const flipped: EBoardSquareMap = {};
  for (const [sq, occ] of Object.entries(map)) {
    if (!occ) continue;
    flipped[flipSquareName(sq)] = occ;
  }
  return flipped;
}

function normalizeSquareMapForKind(
  map: EBoardSquareMap,
  recognitionKind: 'PR' | 'SO'
): EBoardSquareMap {
  const out: EBoardSquareMap = {};
  for (const [sq, occ] of Object.entries(map)) {
    if (!occ) continue;
    out[sq] = recognitionKind === 'SO' ? '?' : occ;
  }
  return out;
}

export function squareMapToPlacementFen(map: EBoardSquareMap, fallbackFen: string): string {
  const ranks: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let empty = 0;
    let rowStr = '';
    for (let file = 0; file < 8; file++) {
      const sq = makeSquare(rank * 8 + file);
      const occ = map[sq];
      if (!occ || occ === '?') {
        empty += 1;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += occ;
      }
    }
    if (empty > 0) rowStr += String(empty);
    ranks.push(rowStr);
  }
  const parts = fallbackFen.trim().split(/\s+/);
  const turn = parts[1] === 'b' ? 'b' : 'w';
  const castling = parts[2] || '-';
  const fullmove = parts[5] || '1';
  return `${ranks.join('/')} ${turn} ${castling} - 0 ${fullmove}`;
}

export function createInitialFsmContext(expectedFen: string = INITIAL_FEN): EBoardFsmContext {
  return {
    state: 'DISCONNECTED',
    expectedFen,
    physicalMap: {},
    recognitionKind: 'PR',
    diffs: [],
    liftedSquares: [],
    firstPieceLiftMs: null,
    transientSinceMs: null,
    ambiguousSinceMs: null,
    pendingMoveKind: null,
    pendingPromotionMove: null,
    pendingOpponentUci: null,
    flippedOrientation: false,
    otbMode: false,
    detachedFromHead: false,
  };
}

export function fenToSquareMap(
  fen: string,
  recognitionKind: 'PR' | 'SO' = 'PR'
): EBoardSquareMap {
  const setupRes = parseFen(fen.trim());
  if (setupRes.isErr) return {};
  const board = setupRes.unwrap().board;
  const map: EBoardSquareMap = {};
  for (let sq = 0; sq < 64; sq++) {
    const piece = board.get(sq);
    if (!piece) continue;
    const square = makeSquare(sq);
    map[square] = recognitionKind === 'SO' ? '?' : roleToPieceChar(piece.color, piece.role);
  }
  return map;
}

export function computeBoardDiff(
  physicalMap: EBoardSquareMap,
  targetFen: string,
  recognitionKind: 'PR' | 'SO' = 'PR'
): EBoardSquareDiff[] {
  const expectedMap = fenToSquareMap(targetFen, recognitionKind);
  const diffs: EBoardSquareDiff[] = [];

  for (const sq of ALL_SQUARES) {
    const expected = expectedMap[sq];
    const rawActual = physicalMap[sq];
    const actual = rawActual ? (recognitionKind === 'SO' ? '?' : rawActual) : undefined;

    if (expected && !actual) {
      diffs.push({ square: sq, kind: 'missing', expectedPiece: expected });
    } else if (!expected && actual) {
      diffs.push({ square: sq, kind: 'extra', actualPiece: actual });
    } else if (expected && actual && recognitionKind === 'PR' && expected !== actual) {
      diffs.push({
        square: sq,
        kind: 'wrongPiece',
        expectedPiece: expected,
        actualPiece: actual,
      });
    }
  }

  return diffs;
}

export function normalizeRookCastleUci(uci: string, legalUcis: string[]): string {
  const trimmed = uci.trim().toLowerCase();
  const normalized = CASTLE_ROOK_NORMALIZATION[trimmed];
  if (normalized && legalUcis.includes(normalized)) {
    return normalized;
  }
  return uci;
}

function promoCharToRole(p: 'q' | 'r' | 'n' | 'b'): 'queen' | 'rook' | 'knight' | 'bishop' {
  switch (p) {
    case 'q':
      return 'queen';
    case 'r':
      return 'rook';
    case 'n':
      return 'knight';
    case 'b':
      return 'bishop';
  }
}

function getAllLegalResolvedMoves(fen: string): EBoardResolvedMove[] {
  const pos = getPositionFromFen(fen);
  if (!pos) return [];

  const moves: EBoardResolvedMove[] = [];
  const seenUci = new Set<string>();

  for (let fromSq = 0; fromSq < 64; fromSq++) {
    const piece = pos.board.get(fromSq);
    if (!piece || piece.color !== pos.turn) continue;
    const fromName = makeSquare(fromSq);
    const dests = pos.dests(fromSq);

    for (const toSq of dests) {
      const destPiece = pos.board.get(toSq);
      let toName: string = makeSquare(toSq);
      let isCastle = false;

      if (
        piece.role === 'king' &&
        destPiece &&
        destPiece.color === piece.color &&
        destPiece.role === 'rook'
      ) {
        isCastle = true;
        const rankChar = fromName[1];
        toName = squareFile(toSq) > squareFile(fromSq) ? `g${rankChar}` : `c${rankChar}`;
      }

      const rank = squareRank(toSq);
      const isPromotion =
        piece.role === 'pawn' &&
        ((piece.color === 'white' && rank === 7) || (piece.color === 'black' && rank === 0));

      const promos: Array<'q' | 'r' | 'b' | 'n' | undefined> = isPromotion
        ? [...PROMOTION_ROLES]
        : [undefined];

      for (const promo of promos) {
        const uci = `${fromName}${toName}${promo ?? ''}`;
        if (seenUci.has(uci)) continue;
        seenUci.add(uci);

        const played = playMoveOnFen(
          fen,
          fromName,
          toName,
          promo ? promoCharToRole(promo) : undefined
        );
        if (!played) continue;

        const isEnPassant =
          piece.role === 'pawn' && pos.epSquare === toSq && destPiece === undefined;
        const isCapture = !isCastle && (destPiece !== undefined || isEnPassant);

        moves.push({
          from: fromName,
          to: toName,
          uci: played.uci,
          san: played.san,
          promotion: promo,
          isCapture,
          isCastle,
          isEnPassant,
          nextFen: played.fen,
        });
      }
    }
  }

  return moves;
}

function mapSoundCueForMove(move: EBoardResolvedMove): EBoardFsmStepResult['soundCue'] {
  const kind = getSoundKindForSan(move.san);
  if (kind === 'check') return 'check';
  if (kind === 'castle') return 'castle';
  if (kind === 'promote') return 'promote';
  if (kind === 'capture') return 'capture';
  return 'move';
}

function matchesExpectedMap(
  physicalMap: EBoardSquareMap,
  targetFen: string,
  recognitionKind: 'PR' | 'SO'
): boolean {
  return computeBoardDiff(physicalMap, targetFen, recognitionKind).length === 0;
}

function findMatching1PlyMoves(
  physicalMap: EBoardSquareMap,
  expectedFen: string,
  recognitionKind: 'PR' | 'SO'
): EBoardResolvedMove[] {
  const legal = getAllLegalResolvedMoves(expectedFen);
  return legal.filter((m) => matchesExpectedMap(physicalMap, m.nextFen, recognitionKind));
}

function findMatching2PlyMoves(
  physicalMap: EBoardSquareMap,
  expectedFen: string,
  recognitionKind: 'PR' | 'SO'
): [EBoardResolvedMove, EBoardResolvedMove] | null {
  const firstMoves = getAllLegalResolvedMoves(expectedFen);
  // Deduplicate promotion variants during 2-ply heuristic unless needed
  for (const m1 of firstMoves) {
    if (m1.promotion && m1.promotion !== 'q') continue;
    const secondMoves = getAllLegalResolvedMoves(m1.nextFen);
    for (const m2 of secondMoves) {
      if (m2.promotion && m2.promotion !== 'q') continue;
      if (matchesExpectedMap(physicalMap, m2.nextFen, recognitionKind)) {
        return [m1, m2];
      }
    }
  }
  return null;
}

function getCastlingRookInfo(castleMove: EBoardResolvedMove): {
  kingFrom: string;
  kingTo: string;
  rookFrom: string;
  rookTo: string;
} {
  const rank = castleMove.from[1];
  const kingside = castleMove.to.startsWith('g');
  return {
    kingFrom: castleMove.from,
    kingTo: castleMove.to,
    rookFrom: `${kingside ? 'h' : 'a'}${rank}`,
    rookTo: `${kingside ? 'f' : 'd'}${rank}`,
  };
}

function isHalfCastlingState(
  physicalMap: EBoardSquareMap,
  expectedFen: string,
  recognitionKind: 'PR' | 'SO',
  castleMove: EBoardResolvedMove
): 'king-landed' | 'rook-lifted' | 'both-lifted' | 'king-on-rook' | null {
  const expectedMap = fenToSquareMap(expectedFen, recognitionKind);
  const { kingFrom, kingTo, rookFrom, rookTo } = getCastlingRookInfo(castleMove);

  const normActual = (sq: string): EBoardSquareOccupation | undefined => {
    const occ = physicalMap[sq];
    return occ ? (recognitionKind === 'SO' ? '?' : occ) : undefined;
  };

  // All squares other than kingFrom, kingTo, rookFrom, rookTo must match expectedFen
  const specialSet = new Set([kingFrom, kingTo, rookFrom, rookTo]);
  for (const sq of ALL_SQUARES) {
    if (specialSet.has(sq)) continue;
    if (normActual(sq) !== expectedMap[sq]) return null;
  }

  const kFromOcc = normActual(kingFrom);
  const kToOcc = normActual(kingTo);
  const rFromOcc = normActual(rookFrom);
  const rToOcc = normActual(rookTo);

  const expectedKing = expectedMap[kingFrom];

  // King landed on g1/c1, rook still on h1/a1 or lifted
  if (!kFromOcc && kToOcc === expectedKing && !rToOcc) {
    return 'king-landed';
  }
  // King moved onto rook square (e1->h1 / e1->a1) - only distinguishable on PR boards where K != R
  if (
    recognitionKind === 'PR' &&
    !kFromOcc &&
    !kToOcc &&
    !rToOcc &&
    rFromOcc === expectedKing
  ) {
    return 'king-on-rook';
  }
  // King still on e1, rook lifted from h1/a1 (or already placed on f1/d1)
  if (kFromOcc === expectedKing && !kToOcc && !rFromOcc) {
    return 'rook-lifted';
  }
  // Both king and rook lifted
  if (!kFromOcc && !kToOcc && !rFromOcc && !rToOcc) {
    return 'both-lifted';
  }

  return null;
}

function getPendingEnPassantCandidate(
  physicalMap: EBoardSquareMap,
  expectedFen: string,
  recognitionKind: 'PR' | 'SO',
  legalMoves: EBoardResolvedMove[]
): EBoardResolvedMove | null {
  const epMoves = legalMoves.filter((m) => m.isEnPassant);
  if (epMoves.length === 0) return null;

  const expectedMap = fenToSquareMap(expectedFen, recognitionKind);
  const normActual = (sq: string): EBoardSquareOccupation | undefined => {
    const occ = physicalMap[sq];
    return occ ? (recognitionKind === 'SO' ? '?' : occ) : undefined;
  };

  for (const ep of epMoves) {
    const capturedSq = `${ep.to[0]}${ep.from[1]}`;
    const specialSet = new Set([ep.from, ep.to, capturedSq]);

    let othersMatch = true;
    for (const sq of ALL_SQUARES) {
      if (specialSet.has(sq)) continue;
      if (normActual(sq) !== expectedMap[sq]) {
        othersMatch = false;
        break;
      }
    }
    if (!othersMatch) continue;

    const fromOcc = normActual(ep.from);
    const toOcc = normActual(ep.to);
    const capOcc = normActual(capturedSq);
    const expectedOwnPawn = expectedMap[ep.from];
    const expectedEnemyPawn = expectedMap[capturedSq];

    // Order A: attacker placed on ep.to while captured pawn still sits on capturedSq
    if (!fromOcc && toOcc === expectedOwnPawn && capOcc === expectedEnemyPawn) {
      return ep;
    }
    // Order B: captured pawn removed from capturedSq while own pawn still on ep.from (or lifted)
    if (!capOcc && !toOcc && (fromOcc === expectedOwnPawn || !fromOcc)) {
      return ep;
    }
    // Order C: both lifted before landing on ep.to
    if (!fromOcc && !capOcc && !toOcc) {
      return ep;
    }
  }

  return null;
}

function detectPromotionInProgress(
  physicalMap: EBoardSquareMap,
  expectedFen: string,
  recognitionKind: 'PR' | 'SO',
  legalMoves: EBoardResolvedMove[]
): { from: string; to: string; placedPiece?: EBoardSquareOccupation } | null {
  const promoMoves = legalMoves.filter((m) => m.promotion !== undefined);
  if (promoMoves.length === 0) return null;

  const isWhiteTurn = expectedFen.trim().split(/\s+/)[1] !== 'b';
  const expectedMap = fenToSquareMap(expectedFen, recognitionKind);
  const normActual = (sq: string): EBoardSquareOccupation | undefined => {
    const occ = physicalMap[sq];
    return occ ? (recognitionKind === 'SO' ? '?' : occ) : undefined;
  };

  const seenPairs = new Set<string>();
  for (const pm of promoMoves) {
    const key = `${pm.from}->${pm.to}`;
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);

    const specialSet = new Set([pm.from, pm.to]);
    let othersMatch = true;
    for (const sq of ALL_SQUARES) {
      if (specialSet.has(sq)) continue;
      if (normActual(sq) !== expectedMap[sq]) {
        othersMatch = false;
        break;
      }
    }
    if (!othersMatch) continue;

    const fromOcc = normActual(pm.from);
    if (fromOcc) continue;

    const toOcc = normActual(pm.to);
    const expectedToOcc = expectedMap[pm.to];

    // On PR boards, if an enemy piece on `pm.to` is still untouched, this capture-promotion hasn't occurred.
    // On SO boards both occupied squares read '?', so an empty `pm.from` with occupied `pm.to` IS a candidate capture-promotion.
    if (recognitionKind === 'PR' && expectedToOcc !== undefined && toOcc === expectedToOcc) {
      continue;
    }

    // On PR boards, an opponent-colored piece on `pm.to` is never a promoted piece
    if (recognitionKind === 'PR' && toOcc !== undefined) {
      const isOpponentPiece = isWhiteTurn
        ? toOcc === toOcc.toLowerCase()
        : toOcc === toOcc.toUpperCase();
      if (isOpponentPiece) {
        continue;
      }
    }

    // If `pm.to` is empty and was originally empty, and the lifted pawn also has a capture-promotion
    // alternative (e.g. e7xd8 alongside e7-e8), treat the initial lift as PIECE_LIFTED transient
    if (toOcc === undefined && expectedToOcc === undefined) {
      const hasOtherCapturePromo = promoMoves.some(
        (other) => other.from === pm.from && other.to !== pm.to && other.isCapture
      );
      if (hasOtherCapturePromo) {
        continue;
      }
    }

    // Pawn has left `from`. Check what's on `to`:
    // - empty (inverted rook reading null or mid-swap)
    // - unreplaced pawn ('P'/'p') or SO '?'
    // - minor piece or upright rook ('R','B','N','r','b','n')
    return { from: pm.from, to: pm.to, placedPiece: toOcc };
  }

  return null;
}

function hasAnyMovableOrCapturablePieceMissing(
  diffs: EBoardSquareDiff[],
  expectedFen: string
): boolean {
  const pos = getPositionFromFen(expectedFen);
  if (!pos) return false;
  const legal = getAllLegalResolvedMoves(expectedFen);
  const legalFroms = new Set(legal.map((m) => m.from));
  const legalCaptures = new Set(legal.filter((m) => m.isCapture).map((m) => m.to));

  return diffs.every((d) => {
    if (d.kind !== 'missing') return false;
    return legalFroms.has(d.square) || legalCaptures.has(d.square);
  });
}

function checkSoOrientationFlip(
  rawMap: EBoardSquareMap,
  expectedFen: string,
  alreadyFlipped: boolean
): { map: EBoardSquareMap; flipped: boolean } {
  if (alreadyFlipped) {
    return { map: flipSquareMap(rawMap), flipped: true };
  }

  // Only inspect when expectedFen has white pieces primarily on ranks 1-2 / black on 7-8
  // and unflipped rawMap matches NEITHER expectedFen NOR any 1-ply/2-ply legal move
  const unflippedDiffs = computeBoardDiff(rawMap, expectedFen, 'SO');
  if (unflippedDiffs.length === 0) {
    return { map: rawMap, flipped: false };
  }

  const unflippedMatches1Ply = findMatching1PlyMoves(rawMap, expectedFen, 'SO').length > 0;
  if (unflippedMatches1Ply) {
    return { map: rawMap, flipped: false };
  }

  const flipped = flipSquareMap(rawMap);
  const flippedDiffs = computeBoardDiff(flipped, expectedFen, 'SO');
  if (flippedDiffs.length === 0 && unflippedDiffs.length > 0) {
    return { map: flipped, flipped: true };
  }

  const flippedMatches1Ply = findMatching1PlyMoves(flipped, expectedFen, 'SO').length > 0;
  if (flippedMatches1Ply) {
    // Verify rank 1-2 vs 7-8 occupancy indicates inverted board (e.g. 1. Nf3 from b8->c6)
    return { map: flipped, flipped: true };
  }

  return { map: rawMap, flipped: false };
}

function checkPrOrientationFlip(
  rawMap: EBoardSquareMap,
  expectedFen: string,
  alreadyFlipped: boolean
): { map: EBoardSquareMap; flipped: boolean } {
  if (alreadyFlipped) {
    return { map: flipSquareMap(rawMap), flipped: true };
  }
  const unflippedDiffs = computeBoardDiff(rawMap, expectedFen, 'PR');
  if (unflippedDiffs.length === 0) return { map: rawMap, flipped: false };

  const flipped = flipSquareMap(rawMap);
  const flippedDiffs = computeBoardDiff(flipped, expectedFen, 'PR');
  if (flippedDiffs.length === 0) {
    return { map: flipped, flipped: true };
  }
  return { map: rawMap, flipped: false };
}

function normalizeIncomingSnapshotMap(
  snapshot: EBoardSnapshot,
  expectedFen: string,
  prevFlipped: boolean
): { map: EBoardSquareMap; flipped: boolean } {
  const baseMap = normalizeSquareMapForKind(snapshot.rawBoardMap, snapshot.recognitionKind);

  // If adapter already flagged flippedOrientation, check if rawBoardMap is already unflipped or needs flipping
  if (snapshot.flippedOrientation === true) {
    const unflippedMatches =
      computeBoardDiff(baseMap, expectedFen, snapshot.recognitionKind).length === 0 ||
      findMatching1PlyMoves(baseMap, expectedFen, snapshot.recognitionKind).length > 0;
    if (unflippedMatches) {
      return { map: baseMap, flipped: true };
    }
    const flipped = flipSquareMap(baseMap);
    const flippedMatches =
      computeBoardDiff(flipped, expectedFen, snapshot.recognitionKind).length === 0 ||
      findMatching1PlyMoves(flipped, expectedFen, snapshot.recognitionKind).length > 0;
    if (flippedMatches) {
      return { map: flipped, flipped: true };
    }
  }

  if (snapshot.recognitionKind === 'SO') {
    return checkSoOrientationFlip(baseMap, expectedFen, prevFlipped);
  }
  return checkPrOrientationFlip(baseMap, expectedFen, prevFlipped);
}

function evaluateTransientOrDesync(
  prev: EBoardFsmContext,
  physicalMap: EBoardSquareMap,
  diffs: EBoardSquareDiff[],
  timestampMs: number
): EBoardFsmStepResult {
  const legalMoves = getAllLegalResolvedMoves(prev.expectedFen);

  // 1. Check Ambiguous Rook or Castling (1500ms window)
  const castleMoves = legalMoves.filter((m) => m.isCastle);
  for (const cm of castleMoves) {
    const { rookFrom, rookTo } = getCastlingRookInfo(cm);
    const rookMoveMatches =
      legalMoves.some((m) => m.from === rookFrom && m.to === rookTo && matchesExpectedMap(physicalMap, m.nextFen, prev.recognitionKind));
    const halfState = isHalfCastlingState(physicalMap, prev.expectedFen, prev.recognitionKind, cm);

    if (halfState === 'king-landed') {
      const since =
        prev.pendingMoveKind === 'castling' && prev.transientSinceMs !== null
          ? prev.transientSinceMs
          : timestampMs;
      const elapsed = timestampMs - since;
      if (elapsed >= PENDING_SPECIAL_WATCHDOG_MS) {
        return {
          context: {
            ...prev,
            state: 'DESYNC_CONFLICT',
            physicalMap,
            diffs,
            liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
            transientSinceMs: since,
            ambiguousSinceMs: null,
            pendingMoveKind: null,
            pendingPromotionMove: null,
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: false,
          ledCommands: [
            { intent: 'desync', squares: diffs.map((d) => d.square), pattern: 'pulse', rateHz: 1.5 },
          ],
          soundCue: 'illegal',
        };
      }
      return {
        context: {
          ...prev,
          state: 'PENDING_CASTLING',
          physicalMap,
          diffs,
          liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
          firstPieceLiftMs: prev.firstPieceLiftMs ?? timestampMs,
          transientSinceMs: since,
          ambiguousSinceMs: null,
          pendingMoveKind: 'castling',
          pendingPromotionMove: null,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: true,
        ledCommands: [],
      };
    }

    if (
      rookMoveMatches ||
      halfState === 'rook-lifted' ||
      halfState === 'both-lifted' ||
      halfState === 'king-on-rook'
    ) {
      const ambigSince = prev.ambiguousSinceMs ?? timestampMs;
      const elapsed = timestampMs - ambigSince;

      if (elapsed >= AMBIGUOUS_CASTLE_WINDOW_MS) {
        // Timeout in AMBIGUOUS_ROOK_OR_CASTLE:
        // If king moved onto rook square (king-on-rook), normalize e1h1 -> e1g1 (etc.)
        if (halfState === 'king-on-rook') {
          const legalUcis = legalMoves.map((m) => m.uci);
          const { kingFrom, rookFrom } = getCastlingRookInfo(cm);
          const normalizedUci = normalizeRookCastleUci(`${kingFrom}${rookFrom}`, legalUcis);
          const targetMove = legalMoves.find((m) => m.uci === normalizedUci) ?? cm;
          const postDiffs = computeBoardDiff(physicalMap, targetMove.nextFen, prev.recognitionKind);
          const nextState: EBoardFsmState =
            postDiffs.length === 0 ? 'IDLE_SYNCED' : 'AWAITING_PHYSICAL_SYNC';
          return {
            context: {
              ...prev,
              state: nextState,
              expectedFen: targetMove.nextFen,
              physicalMap,
              diffs: postDiffs,
              liftedSquares: [],
              firstPieceLiftMs: null,
              transientSinceMs: null,
              ambiguousSinceMs: null,
              pendingMoveKind: null,
              pendingPromotionMove: null,
            },
            resolvedMoves: [targetMove],
            suppressAudioAndErrorUi: false,
            ledCommands:
              postDiffs.length > 0
                ? [{ intent: 'sync', squares: postDiffs.map((d) => d.square), pattern: 'solid' }]
                : [],
            soundCue: mapSoundCueForMove(targetMove),
          };
        }

        // If rook settled on rookTo while king stayed on e1/e8, commit the rook move
        if (rookMoveMatches) {
          const rookMove = legalMoves.find(
            (m) =>
              m.from === rookFrom &&
              m.to === rookTo &&
              matchesExpectedMap(physicalMap, m.nextFen, prev.recognitionKind)
          );
          if (rookMove) {
            return {
              context: {
                ...prev,
                state: 'IDLE_SYNCED',
                expectedFen: rookMove.nextFen,
                physicalMap,
                diffs: [],
                liftedSquares: [],
                firstPieceLiftMs: null,
                transientSinceMs: null,
                ambiguousSinceMs: null,
                pendingMoveKind: null,
                pendingPromotionMove: null,
              },
              resolvedMoves: [rookMove],
              suppressAudioAndErrorUi: false,
              ledCommands: [],
              soundCue: mapSoundCueForMove(rookMove),
            };
          }
        }

        // Otherwise escalate to DESYNC_CONFLICT
        return {
          context: {
            ...prev,
            state: 'DESYNC_CONFLICT',
            physicalMap,
            diffs,
            liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
            transientSinceMs: prev.transientSinceMs ?? ambigSince,
            ambiguousSinceMs: null,
            pendingMoveKind: null,
            pendingPromotionMove: null,
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: false,
          ledCommands: [
            { intent: 'desync', squares: diffs.map((d) => d.square), pattern: 'pulse', rateHz: 1.5 },
          ],
          soundCue: 'illegal',
        };
      }

      return {
        context: {
          ...prev,
          state: 'AMBIGUOUS_ROOK_OR_CASTLE',
          physicalMap,
          diffs,
          liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
          firstPieceLiftMs: prev.firstPieceLiftMs ?? timestampMs,
          transientSinceMs: prev.transientSinceMs ?? timestampMs,
          ambiguousSinceMs: ambigSince,
          pendingMoveKind: 'castling',
          pendingPromotionMove: null,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: true,
        ledCommands: [],
      };
    }
  }

  // 2. Check En Passant intermediate states (6000ms watchdog)
  const epCandidate = getPendingEnPassantCandidate(
    physicalMap,
    prev.expectedFen,
    prev.recognitionKind,
    legalMoves
  );
  if (epCandidate) {
    const since =
      prev.pendingMoveKind === 'en-passant' && prev.transientSinceMs !== null
        ? prev.transientSinceMs
        : timestampMs;
    if (timestampMs - since >= PENDING_SPECIAL_WATCHDOG_MS) {
      return {
        context: {
          ...prev,
          state: 'DESYNC_CONFLICT',
          physicalMap,
          diffs,
          liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
          transientSinceMs: since,
          ambiguousSinceMs: null,
          pendingMoveKind: null,
          pendingPromotionMove: null,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands: [
          { intent: 'desync', squares: diffs.map((d) => d.square), pattern: 'pulse', rateHz: 1.5 },
        ],
        soundCue: 'illegal',
      };
    }
    return {
      context: {
        ...prev,
        state: 'PENDING_EN_PASSANT',
        physicalMap,
        diffs,
        liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
        firstPieceLiftMs: prev.firstPieceLiftMs ?? timestampMs,
        transientSinceMs: since,
        ambiguousSinceMs: null,
        pendingMoveKind: 'en-passant',
        pendingPromotionMove: null,
      },
      resolvedMoves: [],
      suppressAudioAndErrorUi: true,
      ledCommands: [],
    };
  }

  // 3. Check Promotion swap in progress (1200ms window + inverted rook null + confirm-minor-rook)
  const promoInProgress = detectPromotionInProgress(
    physicalMap,
    prev.expectedFen,
    prev.recognitionKind,
    legalMoves
  );
  if (promoInProgress) {
    const since =
      prev.pendingMoveKind === 'promotion' && prev.transientSinceMs !== null
        ? prev.transientSinceMs
        : timestampMs;
    const elapsed = timestampMs - since;
    const placed = promoInProgress.placedPiece;
    const isMinorOrRookOnPr =
      prev.recognitionKind === 'PR' &&
      placed !== undefined &&
      ['R', 'B', 'N', 'r', 'b', 'n'].includes(placed);

    // Inverted rook (null/empty on rank 1/8) or minor/rook piece or unreplaced pawn/SO after 1200ms
    const needsPrompt = isMinorOrRookOnPr || elapsed >= PROMOTION_SWAP_WINDOW_MS;

    return {
      context: {
        ...prev,
        state: 'PENDING_PROMOTION_SWAP',
        physicalMap,
        diffs,
        liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
        firstPieceLiftMs: prev.firstPieceLiftMs ?? timestampMs,
        transientSinceMs: since,
        ambiguousSinceMs: null,
        pendingMoveKind: 'promotion',
        pendingPromotionMove: {
          from: promoInProgress.from,
          to: promoInProgress.to,
          needsConfirmMinorRook: needsPrompt,
        },
      },
      resolvedMoves: [],
      suppressAudioAndErrorUi: !needsPrompt,
      ledCommands: needsPrompt
        ? [{ intent: 'promote', squares: [promoInProgress.to], pattern: 'solid' }]
        : [],
      promptMinorRookConfirm: needsPrompt || undefined,
    };
  }

  // 4. General PIECE_LIFTED / Silent Transient Window (0..800ms) vs DESYNC_CONFLICT
  const transientSince = prev.transientSinceMs ?? timestampMs;
  const elapsed = timestampMs - transientSince;
  const liftedSquares = diffs.filter((d) => d.kind === 'missing').map((d) => d.square);
  const onlyLegalOrCapturableMissing =
    diffs.length > 0 && hasAnyMovableOrCapturablePieceMissing(diffs, prev.expectedFen);

  if (elapsed < SILENT_TRANSIENT_WINDOW_MS || onlyLegalOrCapturableMissing) {
    return {
      context: {
        ...prev,
        state: 'PIECE_LIFTED',
        physicalMap,
        diffs,
        liftedSquares,
        firstPieceLiftMs: prev.firstPieceLiftMs ?? (liftedSquares.length > 0 ? timestampMs : null),
        transientSinceMs: transientSince,
        ambiguousSinceMs: null,
        pendingMoveKind: null,
        pendingPromotionMove: null,
      },
      resolvedMoves: [],
      suppressAudioAndErrorUi: elapsed < SILENT_TRANSIENT_WINDOW_MS || onlyLegalOrCapturableMissing,
      ledCommands: [],
    };
  }

  // After 800ms with extra/wrongPiece or non-movable missing pieces -> DESYNC_CONFLICT
  return {
    context: {
      ...prev,
      state: 'DESYNC_CONFLICT',
      physicalMap,
      diffs,
      liftedSquares,
      firstPieceLiftMs: prev.firstPieceLiftMs,
      transientSinceMs: transientSince,
      ambiguousSinceMs: null,
      pendingMoveKind: null,
      pendingPromotionMove: null,
    },
    resolvedMoves: [],
    suppressAudioAndErrorUi: false,
    ledCommands: [
      { intent: 'desync', squares: diffs.map((d) => d.square), pattern: 'pulse', rateHz: 1.5 },
    ],
    soundCue: 'illegal',
  };
}

function resolveSnapshotAgainstExpected(
  prev: EBoardFsmContext,
  rawSnapshot: EBoardSnapshot,
  timestampMs: number
): EBoardFsmStepResult {
  const { map: physicalMap, flipped } = normalizeIncomingSnapshotMap(
    rawSnapshot,
    prev.expectedFen,
    prev.flippedOrientation
  );
  const ctx: EBoardFsmContext = {
    ...prev,
    recognitionKind: rawSnapshot.recognitionKind,
    flippedOrientation: flipped,
  };

  const diffs = computeBoardDiff(physicalMap, ctx.expectedFen, ctx.recognitionKind);

  // Exact sync match!
  if (diffs.length === 0) {
    const recoveredFromSync =
      ctx.state === 'AWAITING_PHYSICAL_SYNC' ||
      ctx.state === 'AWAITING_OPPONENT_MOVE_EXECUTION' ||
      ctx.state === 'DESYNC_CONFLICT';
    return {
      context: {
        ...ctx,
        state: 'IDLE_SYNCED',
        physicalMap,
        diffs: [],
        liftedSquares: [],
        firstPieceLiftMs: null,
        transientSinceMs: null,
        ambiguousSinceMs: null,
        pendingMoveKind: null,
        pendingPromotionMove: null,
        pendingOpponentUci: null,
      },
      resolvedMoves: [],
      suppressAudioAndErrorUi: false,
      ledCommands: [],
      soundCue: recoveredFromSync ? 'sync' : undefined,
    };
  }

  // While waiting for opponent move or physical sync, do not interpret partial placement as player moves
  if (ctx.state === 'AWAITING_OPPONENT_MOVE_EXECUTION') {
    return {
      context: {
        ...ctx,
        physicalMap,
        diffs,
        liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
      },
      resolvedMoves: [],
      suppressAudioAndErrorUi: true,
      ledCommands: ctx.pendingOpponentUci
        ? [
            {
              intent: 'move',
              squares: [ctx.pendingOpponentUci.slice(0, 2), ctx.pendingOpponentUci.slice(2, 4)],
              pattern: 'solid',
            },
          ]
        : [],
    };
  }

  if (ctx.state === 'AWAITING_PHYSICAL_SYNC') {
    return {
      context: {
        ...ctx,
        physicalMap,
        diffs,
        liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
      },
      resolvedMoves: [],
      suppressAudioAndErrorUi: true,
      ledCommands: [{ intent: 'sync', squares: diffs.map((d) => d.square), pattern: 'solid' }],
    };
  }

  // Check 1-ply legal moves
  const matches1Ply = findMatching1PlyMoves(physicalMap, ctx.expectedFen, ctx.recognitionKind);
  if (matches1Ply.length === 1) {
    const move = matches1Ply[0];

    // Check if this is a rook move to f1/d1/f8/d8 while castling is also legal -> AMBIGUOUS_ROOK_OR_CASTLE (1500ms)
    if (!move.isCastle) {
      const legalMoves = getAllLegalResolvedMoves(ctx.expectedFen);
      const couldBeRookFirstCastle = legalMoves.some((cm) => {
        if (!cm.isCastle) return false;
        const { rookFrom, rookTo } = getCastlingRookInfo(cm);
        return move.from === rookFrom && move.to === rookTo;
      });
      if (couldBeRookFirstCastle) {
        const ambigSince = ctx.ambiguousSinceMs ?? timestampMs;
        if (timestampMs - ambigSince < AMBIGUOUS_CASTLE_WINDOW_MS) {
          return {
            context: {
              ...ctx,
              state: 'AMBIGUOUS_ROOK_OR_CASTLE',
              physicalMap,
              diffs,
              liftedSquares: [],
              firstPieceLiftMs: ctx.firstPieceLiftMs ?? timestampMs,
              transientSinceMs: ctx.transientSinceMs ?? timestampMs,
              ambiguousSinceMs: ambigSince,
              pendingMoveKind: 'castling',
              pendingPromotionMove: null,
            },
            resolvedMoves: [],
            suppressAudioAndErrorUi: true,
            ledCommands: [],
          };
        }
      }
    }

    return {
      context: {
        ...ctx,
        state: 'IDLE_SYNCED',
        expectedFen: move.nextFen,
        physicalMap,
        diffs: [],
        liftedSquares: [],
        firstPieceLiftMs: null,
        transientSinceMs: null,
        ambiguousSinceMs: null,
        pendingMoveKind: null,
        pendingPromotionMove: null,
      },
      resolvedMoves: [move],
      suppressAudioAndErrorUi: false,
      ledCommands: [],
      soundCue: mapSoundCueForMove(move),
    };
  }

  // Multiple 1-ply matches (SO promotion: e7->e8 matches q/r/b/n)
  if (matches1Ply.length > 1 && matches1Ply.every((m) => m.promotion !== undefined)) {
    const first = matches1Ply[0];
    const since =
      ctx.pendingMoveKind === 'promotion' && ctx.transientSinceMs !== null
        ? ctx.transientSinceMs
        : timestampMs;
    const elapsed = timestampMs - since;
    const needsPrompt = elapsed >= PROMOTION_SWAP_WINDOW_MS;
    return {
      context: {
        ...ctx,
        state: 'PENDING_PROMOTION_SWAP',
        physicalMap,
        diffs,
        liftedSquares: [],
        firstPieceLiftMs: ctx.firstPieceLiftMs ?? timestampMs,
        transientSinceMs: since,
        ambiguousSinceMs: null,
        pendingMoveKind: 'promotion',
        pendingPromotionMove: {
          from: first.from,
          to: first.to,
          needsConfirmMinorRook: needsPrompt,
        },
      },
      resolvedMoves: [],
      suppressAudioAndErrorUi: !needsPrompt,
      ledCommands: needsPrompt ? [{ intent: 'promote', squares: [first.to], pattern: 'solid' }] : [],
      promptMinorRookConfirm: needsPrompt || undefined,
    };
  }

  // Check 2-ply OTB lookahead before declaring transient/desync (when >= 2 diffs)
  if (diffs.length >= 2 && diffs.length <= 6) {
    const pair = findMatching2PlyMoves(physicalMap, ctx.expectedFen, ctx.recognitionKind);
    if (pair) {
      const [m1, m2] = pair;
      return {
        context: {
          ...ctx,
          state: 'IDLE_SYNCED',
          expectedFen: m2.nextFen,
          physicalMap,
          diffs: [],
          liftedSquares: [],
          firstPieceLiftMs: null,
          transientSinceMs: null,
          ambiguousSinceMs: null,
          pendingMoveKind: null,
          pendingPromotionMove: null,
        },
        resolvedMoves: [m1, m2],
        suppressAudioAndErrorUi: false,
        ledCommands: [],
        soundCue: mapSoundCueForMove(m2),
      };
    }
  }

  // Evaluate special pending states, 0..800ms silent transient, or DESYNC_CONFLICT
  return evaluateTransientOrDesync(ctx, physicalMap, diffs, timestampMs);
}

export function stepEBoardFsm(
  prev: EBoardFsmContext,
  event: EBoardFsmEvent
): EBoardFsmStepResult {
  switch (event.type) {
    case 'DISCONNECT': {
      return {
        context: createInitialFsmContext(prev.expectedFen),
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands: [],
      };
    }

    case 'CONNECT_READY': {
      const { map: physicalMap, flipped } = normalizeIncomingSnapshotMap(
        event.snapshot,
        event.expectedFen,
        false
      );
      const diffs = computeBoardDiff(
        physicalMap,
        event.expectedFen,
        event.snapshot.recognitionKind
      );
      const state: EBoardFsmState = diffs.length === 0 ? 'IDLE_SYNCED' : 'AWAITING_PHYSICAL_SYNC';
      return {
        context: {
          ...prev,
          state,
          expectedFen: event.expectedFen,
          physicalMap,
          recognitionKind: event.snapshot.recognitionKind,
          diffs,
          liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
          firstPieceLiftMs: null,
          transientSinceMs: null,
          ambiguousSinceMs: null,
          pendingMoveKind: null,
          pendingPromotionMove: null,
          pendingOpponentUci: null,
          flippedOrientation: flipped,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands:
          diffs.length > 0
            ? [{ intent: 'sync', squares: diffs.map((d) => d.square), pattern: 'solid' }]
            : [],
        soundCue: diffs.length === 0 ? 'sync' : undefined,
      };
    }

    case 'SET_EXTERNAL_CONTROL': {
      if (event.paused) {
        return {
          context: {
            ...prev,
            state: 'PAUSED_EXTERNAL_CONTROL',
            transientSinceMs: null,
            ambiguousSinceMs: null,
            pendingMoveKind: null,
            pendingPromotionMove: null,
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: true,
          ledCommands: [],
        };
      }
      if (prev.state !== 'PAUSED_EXTERNAL_CONTROL') {
        return {
          context: prev,
          resolvedMoves: [],
          suppressAudioAndErrorUi: false,
          ledCommands: [],
        };
      }
      const diffs = computeBoardDiff(prev.physicalMap, prev.expectedFen, prev.recognitionKind);
      return {
        context: {
          ...prev,
          state: diffs.length === 0 ? 'IDLE_SYNCED' : 'AWAITING_PHYSICAL_SYNC',
          diffs,
          firstPieceLiftMs: null,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands: [],
      };
    }

    case 'SET_FREE_SETUP': {
      if (event.enabled) {
        const diffs = computeBoardDiff(prev.physicalMap, prev.expectedFen, prev.recognitionKind);
        return {
          context: {
            ...prev,
            state: 'FREE_SETUP',
            diffs,
            transientSinceMs: null,
            ambiguousSinceMs: null,
            pendingMoveKind: null,
            pendingPromotionMove: null,
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: true,
          ledCommands: [],
        };
      }
      if (prev.state !== 'FREE_SETUP') {
        return {
          context: prev,
          resolvedMoves: [],
          suppressAudioAndErrorUi: false,
          ledCommands: [],
        };
      }
      const diffs = computeBoardDiff(prev.physicalMap, prev.expectedFen, prev.recognitionKind);
      return {
        context: {
          ...prev,
          state: diffs.length === 0 ? 'IDLE_SYNCED' : 'AWAITING_PHYSICAL_SYNC',
          diffs,
          firstPieceLiftMs: null,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands: [],
      };
    }

    case 'TRAINING_REVEAL_CHANGED': {
      if (prev.state === 'DISCONNECTED' || prev.state === 'PAUSED_EXTERNAL_CONTROL') {
        return { context: prev, resolvedMoves: [], suppressAudioAndErrorUi: true, ledCommands: [] };
      }
      if (event.revealed) {
        return {
          context: {
            ...prev,
            state: 'TRAINING_REVEALED',
            transientSinceMs: null,
            ambiguousSinceMs: null,
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: true,
          ledCommands: [],
        };
      }
      const diffs = computeBoardDiff(prev.physicalMap, prev.expectedFen, prev.recognitionKind);
      return {
        context: {
          ...prev,
          state: diffs.length === 0 ? 'IDLE_SYNCED' : 'AWAITING_PHYSICAL_SYNC',
          diffs,
          firstPieceLiftMs: null,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands: [],
      };
    }

    case 'GUI_FEN_CHANGED': {
      const otbMode = event.mode === 'otb';
      const detachedFromHead = !event.isHead;
      if (
        prev.state === 'DISCONNECTED' ||
        prev.state === 'PAUSED_EXTERNAL_CONTROL' ||
        prev.state === 'FREE_SETUP'
      ) {
        const diffs = computeBoardDiff(prev.physicalMap, event.fen, prev.recognitionKind);
        return {
          context: {
            ...prev,
            expectedFen: event.fen,
            otbMode,
            detachedFromHead,
            diffs,
            firstPieceLiftMs: null,
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: true,
          ledCommands: [],
        };
      }

      if (
        prev.expectedFen === event.fen &&
        (prev.state === 'AWAITING_OPPONENT_MOVE_EXECUTION' ||
          prev.state === 'TRAINING_REVEALED')
      ) {
        const diffs = computeBoardDiff(prev.physicalMap, event.fen, prev.recognitionKind);
        return {
          context: {
            ...prev,
            otbMode,
            detachedFromHead,
            diffs,
            firstPieceLiftMs: null,
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: true,
          ledCommands:
            prev.state === 'AWAITING_OPPONENT_MOVE_EXECUTION' && prev.pendingOpponentUci
              ? [
                  {
                    intent: 'move',
                    squares: [
                      prev.pendingOpponentUci.slice(0, 2),
                      prev.pendingOpponentUci.slice(2, 4),
                    ],
                    pattern: 'solid',
                  },
                ]
              : [],
        };
      }

      const diffs = computeBoardDiff(prev.physicalMap, event.fen, prev.recognitionKind);
      if (!event.isHead) {
        return {
          context: {
            ...prev,
            state: 'DETACHED_BROWSING',
            expectedFen: event.fen,
            otbMode,
            detachedFromHead: true,
            diffs,
            firstPieceLiftMs: null,
            transientSinceMs: null,
            ambiguousSinceMs: null,
            pendingMoveKind: null,
            pendingPromotionMove: null,
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: true,
          ledCommands: [],
        };
      }

      const nextState: EBoardFsmState =
        diffs.length === 0 ? 'IDLE_SYNCED' : 'AWAITING_PHYSICAL_SYNC';
      return {
        context: {
          ...prev,
          state: nextState,
          expectedFen: event.fen,
          otbMode,
          detachedFromHead: false,
          diffs,
          liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
          firstPieceLiftMs: null,
          transientSinceMs: null,
          ambiguousSinceMs: null,
          pendingMoveKind: null,
          pendingPromotionMove: null,
          pendingOpponentUci: null,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands:
          diffs.length > 0
            ? [{ intent: 'sync', squares: diffs.map((d) => d.square), pattern: 'solid' }]
            : [],
      };
    }

    case 'OPPONENT_MOVE_QUEUED': {
      if (prev.state === 'DISCONNECTED' || prev.state === 'PAUSED_EXTERNAL_CONTROL') {
        return { context: prev, resolvedMoves: [], suppressAudioAndErrorUi: true, ledCommands: [] };
      }
      const diffs = computeBoardDiff(prev.physicalMap, event.nextFen, prev.recognitionKind);
      if (diffs.length === 0) {
        return {
          context: {
            ...prev,
            state: 'IDLE_SYNCED',
            expectedFen: event.nextFen,
            diffs: [],
            liftedSquares: [],
            firstPieceLiftMs: null,
            pendingOpponentUci: null,
            transientSinceMs: null,
            ambiguousSinceMs: null,
            pendingMoveKind: null,
            pendingPromotionMove: null,
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: false,
          ledCommands: [],
          soundCue: 'sync',
        };
      }
      return {
        context: {
          ...prev,
          state: 'AWAITING_OPPONENT_MOVE_EXECUTION',
          expectedFen: event.nextFen,
          diffs,
          liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
          firstPieceLiftMs: null,
          pendingOpponentUci: event.uci,
          transientSinceMs: null,
          ambiguousSinceMs: null,
          pendingMoveKind: null,
          pendingPromotionMove: null,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: true,
        ledCommands: [
          {
            intent: 'move',
            squares: [event.uci.slice(0, 2), event.uci.slice(2, 4)],
            pattern: 'solid',
          },
        ],
      };
    }

    case 'PROMOTION_CONFIRMED': {
      if (prev.state === 'DISCONNECTED' || prev.state === 'PAUSED_EXTERNAL_CONTROL') {
        return { context: prev, resolvedMoves: [], suppressAudioAndErrorUi: true, ledCommands: [] };
      }
      if (!prev.pendingPromotionMove) {
        return { context: prev, resolvedMoves: [], suppressAudioAndErrorUi: false, ledCommands: [] };
      }
      const { from, to } = prev.pendingPromotionMove;
      const played = playMoveOnFen(
        prev.expectedFen,
        from,
        to,
        promoCharToRole(event.piece)
      );
      if (!played) {
        return { context: prev, resolvedMoves: [], suppressAudioAndErrorUi: false, ledCommands: [] };
      }
      const posBefore = getPositionFromFen(prev.expectedFen);
      const toSq = parseSquare(to);
      const isCapture = Boolean(posBefore && toSq !== undefined && posBefore.board.get(toSq));
      const resolvedMove: EBoardResolvedMove = {
        from,
        to,
        uci: played.uci,
        san: played.san,
        promotion: event.piece,
        isCapture,
        isCastle: false,
        isEnPassant: false,
        nextFen: played.fen,
      };
      const postDiffs = computeBoardDiff(prev.physicalMap, played.fen, prev.recognitionKind);
      const nextState: EBoardFsmState =
        postDiffs.length === 0 ? 'IDLE_SYNCED' : 'AWAITING_PHYSICAL_SYNC';
      return {
        context: {
          ...prev,
          state: nextState,
          expectedFen: played.fen,
          diffs: postDiffs,
          liftedSquares: [],
          firstPieceLiftMs: null,
          transientSinceMs: null,
          ambiguousSinceMs: null,
          pendingMoveKind: null,
          pendingPromotionMove: null,
        },
        resolvedMoves: [resolvedMove],
        suppressAudioAndErrorUi: false,
        ledCommands: [],
        soundCue: mapSoundCueForMove(resolvedMove),
      };
    }

    case 'PROMOTION_CANCELLED': {
      const diffs = computeBoardDiff(prev.physicalMap, prev.expectedFen, prev.recognitionKind);
      const nextState: EBoardFsmState =
        diffs.length === 0 ? 'IDLE_SYNCED' : 'AWAITING_PHYSICAL_SYNC';
      return {
        context: {
          ...prev,
          state: nextState,
          diffs,
          liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
          firstPieceLiftMs: null,
          transientSinceMs: null,
          ambiguousSinceMs: null,
          pendingMoveKind: null,
          pendingPromotionMove: null,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands:
          diffs.length > 0
            ? [{ intent: 'sync', squares: diffs.map((d) => d.square), pattern: 'solid' }]
            : [],
      };
    }

    case 'FORCE_SYNC_BOARD_TO_GUI': {
      const diffs = computeBoardDiff(prev.physicalMap, prev.expectedFen, prev.recognitionKind);
      return {
        context: {
          ...prev,
          state: diffs.length === 0 ? 'IDLE_SYNCED' : 'AWAITING_PHYSICAL_SYNC',
          diffs,
          liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
          firstPieceLiftMs: null,
          transientSinceMs: null,
          ambiguousSinceMs: null,
          pendingMoveKind: null,
          pendingPromotionMove: null,
          pendingOpponentUci: null,
          detachedFromHead: false,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands:
          diffs.length > 0
            ? [{ intent: 'sync', squares: diffs.map((d) => d.square), pattern: 'solid' }]
            : [],
        soundCue: 'sync',
      };
    }

    case 'FORCE_SYNC_GUI_TO_BOARD': {
      const nextExpectedFen =
        event.physicalFen ??
        (prev.recognitionKind === 'PR' &&
        Object.values(prev.physicalMap).some((v) => v && v !== '?')
          ? squareMapToPlacementFen(prev.physicalMap, prev.expectedFen)
          : prev.expectedFen);
      return {
        context: {
          ...prev,
          state: 'IDLE_SYNCED',
          expectedFen: nextExpectedFen,
          diffs: [],
          liftedSquares: [],
          firstPieceLiftMs: null,
          transientSinceMs: null,
          ambiguousSinceMs: null,
          pendingMoveKind: null,
          pendingPromotionMove: null,
          pendingOpponentUci: null,
          detachedFromHead: false,
        },
        resolvedMoves: [],
        suppressAudioAndErrorUi: false,
        ledCommands: [],
        soundCue: 'sync',
      };
    }

    case 'SNAPSHOT': {
      if (prev.state === 'DISCONNECTED' || prev.state === 'PAUSED_EXTERNAL_CONTROL') {
        return {
          context: prev,
          resolvedMoves: [],
          suppressAudioAndErrorUi: true,
          ledCommands: [],
        };
      }
      if (
        prev.state === 'FREE_SETUP' ||
        prev.state === 'DETACHED_BROWSING' ||
        prev.state === 'TRAINING_REVEALED'
      ) {
        const physicalMap = normalizeSquareMapForKind(
          event.snapshot.rawBoardMap,
          event.snapshot.recognitionKind
        );
        const diffs = computeBoardDiff(
          physicalMap,
          prev.expectedFen,
          event.snapshot.recognitionKind
        );
        return {
          context: {
            ...prev,
            physicalMap,
            recognitionKind: event.snapshot.recognitionKind,
            diffs,
            liftedSquares: diffs.filter((d) => d.kind === 'missing').map((d) => d.square),
          },
          resolvedMoves: [],
          suppressAudioAndErrorUi: true,
          ledCommands: [],
        };
      }

      return resolveSnapshotAgainstExpected(prev, event.snapshot, event.timestampMs);
    }

    case 'TICK': {
      if (
        prev.state !== 'PIECE_LIFTED' &&
        prev.state !== 'AMBIGUOUS_ROOK_OR_CASTLE' &&
        prev.state !== 'PENDING_CASTLING' &&
        prev.state !== 'PENDING_EN_PASSANT' &&
        prev.state !== 'PENDING_PROMOTION_SWAP'
      ) {
        return {
          context: prev,
          resolvedMoves: [],
          suppressAudioAndErrorUi: false,
          ledCommands: [],
        };
      }
      if (prev.diffs.length === 0) {
        return {
          context: prev,
          resolvedMoves: [],
          suppressAudioAndErrorUi: false,
          ledCommands: [],
        };
      }
      return evaluateTransientOrDesync(prev, prev.physicalMap, prev.diffs, event.timestampMs);
    }
  }
}
