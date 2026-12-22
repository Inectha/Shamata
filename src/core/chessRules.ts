import {
  Chess,
  makeSquare,
  makeUci,
  parseSquare,
  parseUci,
  roleToChar,
  squareFile,
  squareRank,
  type Color,
  type Move,
  type NormalMove,
  type Role,
} from 'chessops';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { makeSan, makeSanAndPlay, parseSan } from 'chessops/san';
import type { LanguageId, PieceColor, PieceRole } from '../types/chess';

export { INITIAL_FEN };

export interface BoardSquarePiece {
  square: string;
  file: number; // 0..7 (a..h)
  rank: number; // 0..7 (1..8)
  color: PieceColor;
  role: PieceRole;
}

export interface LegalMoveTarget {
  to: string;
  isCapture: boolean;
  needsPromotion: boolean;
}

export interface PlayedMoveInfo {
  fen: string;
  san: string;
  uci: string;
  from: string;
  to: string;
  turnBefore: PieceColor;
  moveNumber: number;
  isCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
}

function toPieceColor(c: Color): PieceColor {
  return c === 'white' ? 'w' : 'b';
}

export function getPositionFromFen(fen: string): Chess | null {
  const setupRes = parseFen(fen);
  if (setupRes.isErr) return null;
  const posRes = Chess.fromSetup(setupRes.unwrap());
  if (posRes.isErr) return null;
  return posRes.unwrap();
}

export function isValidFen(fen: string): boolean {
  return getPositionFromFen(fen.trim()) !== null;
}

export function getTurnFromFen(fen: string): PieceColor {
  const parts = fen.trim().split(/\s+/);
  return parts[1] === 'b' ? 'b' : 'w';
}

export function getBoardPieces(fen: string): BoardSquarePiece[] {
  const setupRes = parseFen(fen);
  if (setupRes.isErr) return [];
  const setup = setupRes.unwrap();
  const pieces: BoardSquarePiece[] = [];

  for (let sq = 0; sq < 64; sq++) {
    const piece = setup.board.get(sq);
    if (!piece) continue;
    pieces.push({
      square: makeSquare(sq),
      file: squareFile(sq),
      rank: squareRank(sq),
      color: toPieceColor(piece.color),
      role: piece.role as PieceRole,
    });
  }
  return pieces;
}

export function getLegalMovesForSquare(fen: string, fromSquare: string): LegalMoveTarget[] {
  const pos = getPositionFromFen(fen);
  if (!pos) return [];
  const from = parseSquare(fromSquare);
  if (from === undefined) return [];

  const piece = pos.board.get(from);
  if (!piece || piece.color !== pos.turn) return [];

  const dests = pos.dests(from);
  const targets: LegalMoveTarget[] = [];

  for (const to of dests) {
    const targetPiece = pos.board.get(to);
    const isEnPassant =
      piece.role === 'pawn' && pos.epSquare === to && targetPiece === undefined;
    const isCapture = targetPiece !== undefined || isEnPassant;
    const rank = squareRank(to);
    const needsPromotion =
      piece.role === 'pawn' &&
      ((piece.color === 'white' && rank === 7) || (piece.color === 'black' && rank === 0));

    targets.push({
      to: makeSquare(to),
      isCapture,
      needsPromotion,
    });
  }

  return targets;
}

export function playMoveOnFen(
  fen: string,
  fromSquare: string,
  toSquare: string,
  promotion?: PieceRole
): PlayedMoveInfo | null {
  const pos = getPositionFromFen(fen);
  if (!pos) return null;

  const from = parseSquare(fromSquare);
  const to = parseSquare(toSquare);
  if (from === undefined || to === undefined) return null;

  const piece = pos.board.get(from);
  if (!piece || piece.color !== pos.turn) return null;

  // Handle standard king-captures-own-rook castling vs standard e1g1/e1c1
  let actualTo = to;
  if (piece.role === 'king' && Math.abs(squareFile(from) - squareFile(to)) === 2) {
    // Chessops internally represents castling as king-to-rook square in Chess960/standard!
    // Wait: let's check parseUci(`${fromSquare}${toSquare}`) or kingCastles!
  }

  // Using parseUci or checking dests handles standard castling cleanly via parseSan/uci!
  // Let's check how chessops handles standard castling in parseUci vs NormalMove:
  // In chessops, pos.dests(e1) includes rook squares OR g1/c1; compatibility helper or checking both ensures 100% reliability!
  let candidateMove: NormalMove = {
    from,
    to: actualTo,
    promotion: promotion as Role | undefined,
  };

  if (!pos.isLegal(candidateMove)) {
    // In chessops, castling move in `pos.play` can be represented as king -> rook square!
    if (piece.role === 'king' && squareRank(from) === squareRank(to)) {
      const rankChar = fromSquare[1];
      if (toSquare === `g${rankChar}`) {
        const hSq = parseSquare(`h${rankChar}`);
        if (hSq !== undefined && pos.isLegal({ from, to: hSq })) {
          candidateMove = { from, to: hSq };
        }
      } else if (toSquare === `c${rankChar}`) {
        const aSq = parseSquare(`a${rankChar}`);
        if (aSq !== undefined && pos.isLegal({ from, to: aSq })) {
          candidateMove = { from, to: aSq };
        }
      }
    }
  }

  if (!pos.isLegal(candidateMove)) return null;

  const turnBefore = toPieceColor(pos.turn);
  const moveNumber = pos.fullmoves;

  // Compute standard UCI string (e1g1 instead of e1h1 for standard chess!)
  let standardToSquare: string = makeSquare(candidateMove.to);
  if (piece.role === 'king') {
    const targetAtDest = pos.board.get(candidateMove.to);
    if (targetAtDest && targetAtDest.color === piece.color && targetAtDest.role === 'rook') {
      const rankChar = fromSquare[1];
      standardToSquare =
        squareFile(candidateMove.to) > squareFile(from) ? `g${rankChar}` : `c${rankChar}`;
    }
  }

  const promoSuffix = candidateMove.promotion
    ? roleToChar(candidateMove.promotion).toLowerCase()
    : '';
  const uci = `${fromSquare}${standardToSquare}${promoSuffix}`;
  const san = makeSanAndPlay(pos, candidateMove);
  const nextFen = makeFen(pos.toSetup());

  return {
    fen: nextFen,
    san,
    uci,
    from: fromSquare,
    to: standardToSquare,
    turnBefore,
    moveNumber,
    isCheck: pos.isCheck(),
    isCheckmate: pos.isCheckmate(),
    isStalemate: pos.isStalemate(),
  };
}

/**
 * Resolves a standard UCI string (e.g. "e1g1", "e7e8q", "g1f3") against a chessops Position.
 */
export function resolveUciMove(pos: Chess, uciStr: string): Move | null {
  const parsed = parseUci(uciStr.trim());
  if (!parsed) return null;
  if (pos.isLegal(parsed)) return parsed;

  // Standard UCI castling: e1g1 -> e1h1 in chessops
  if ('from' in parsed) {
    const piece = pos.board.get(parsed.from);
    if (piece && piece.role === 'king') {
      const fromSq = makeSquare(parsed.from);
      const toSq = makeSquare(parsed.to);
      const rankChar = fromSq[1];
      if (fromSq === `e${rankChar}` && toSq === `g${rankChar}`) {
        const rookSq = parseSquare(`h${rankChar}`);
        if (rookSq !== undefined) {
          const castleMove: NormalMove = { from: parsed.from, to: rookSq };
          if (pos.isLegal(castleMove)) return castleMove;
        }
      } else if (fromSq === `e${rankChar}` && toSq === `c${rankChar}`) {
        const rookSq = parseSquare(`a${rankChar}`);
        if (rookSq !== undefined) {
          const castleMove: NormalMove = { from: parsed.from, to: rookSq };
          if (pos.isLegal(castleMove)) return castleMove;
        }
      }
    }
  }
  return null;
}

export function playUciOnFen(fen: string, uciStr: string): PlayedMoveInfo | null {
  const pos = getPositionFromFen(fen);
  if (!pos) return null;
  const move = resolveUciMove(pos, uciStr);
  if (!move || !('from' in move)) return null;

  const fromSquare = makeSquare(move.from);
  let toSquare: string = makeSquare(move.to);
  const piece = pos.board.get(move.from);
  if (piece && piece.role === 'king') {
    const target = pos.board.get(move.to);
    if (target && target.color === piece.color && target.role === 'rook') {
      const rankChar = fromSquare[1];
      toSquare = squareFile(move.to) > squareFile(move.from) ? `g${rankChar}` : `c${rankChar}`;
    }
  }

  return playMoveOnFen(
    fen,
    fromSquare,
    toSquare,
    move.promotion as PieceRole | undefined
  );
}

export function playSanOnFen(fen: string, sanStr: string): PlayedMoveInfo | null {
  const pos = getPositionFromFen(fen);
  if (!pos) return null;
  const move = parseSan(pos, sanStr);
  if (!move || !('from' in move)) return null;

  const fromSquare = makeSquare(move.from);
  let toSquare: string = makeSquare(move.to);
  const piece = pos.board.get(move.from);
  if (piece && piece.role === 'king') {
    const target = pos.board.get(move.to);
    if (target && target.color === piece.color && target.role === 'rook') {
      const rankChar = fromSquare[1];
      toSquare = squareFile(move.to) > squareFile(move.from) ? `g${rankChar}` : `c${rankChar}`;
    }
  }

  return playMoveOnFen(
    fen,
    fromSquare,
    toSquare,
    move.promotion as PieceRole | undefined
  );
}

export function uciPvToSan(
  fen: string,
  uciMoves: string[],
  maxPlies = 16
): { sanMoves: string[]; previewFens: string[]; formattedTokens: string[] } {
  const pos = getPositionFromFen(fen);
  if (!pos) return { sanMoves: [], previewFens: [], formattedTokens: [] };

  const sanMoves: string[] = [];
  const previewFens: string[] = [];
  const formattedTokens: string[] = [];

  for (let i = 0; i < Math.min(uciMoves.length, maxPlies); i++) {
    const move = resolveUciMove(pos, uciMoves[i]);
    if (!move) break;

    const turn = pos.turn;
    const moveNum = pos.fullmoves;
    const san = makeSanAndPlay(pos, move);
    const nextFen = makeFen(pos.toSetup());

    sanMoves.push(san);
    previewFens.push(nextFen);

    if (turn === 'white') {
      formattedTokens.push(`${moveNum}.${san}`);
    } else if (i === 0) {
      formattedTokens.push(`${moveNum}...${san}`);
    } else {
      formattedTokens.push(san);
    }
  }

  return { sanMoves, previewFens, formattedTokens };
}

/**
 * Creates a null-move FEN (passes the turn to the opponent) to discover threats.
 * Returns null if the side to move is currently in check (illegal null-move position).
 */
export function createNullMoveFen(fen: string): string | null {
  const pos = getPositionFromFen(fen);
  if (!pos || pos.isCheck()) return null;

  const setup = pos.toSetup();
  setup.turn = setup.turn === 'white' ? 'black' : 'white';
  setup.epSquare = undefined;
  if (setup.turn === 'white') {
    setup.fullmoves += 1;
  }

  const checkValid = Chess.fromSetup(setup);
  if (checkValid.isErr) return null;
  return makeFen(setup);
}

/**
 * Returns the square name (e.g. "e1") of the king currently in check, or null.
 */
export function getCheckedKingSquare(fen: string): string | null {
  const pos = getPositionFromFen(fen);
  if (!pos || !pos.isCheck()) return null;
  const kingSq = pos.board.kingOf(pos.turn);
  return kingSq !== undefined ? makeSquare(kingSq) : null;
}

/**
 * Returns all destination squares standardized for UI board rendering (including g1/c1 for castling).
 */
export function getStandardLegalTargets(fen: string, fromSquare: string): LegalMoveTarget[] {
  const pos = getPositionFromFen(fen);
  if (!pos) return [];
  const from = parseSquare(fromSquare);
  if (from === undefined) return [];
  const piece = pos.board.get(from);
  if (!piece || piece.color !== pos.turn) return [];

  const dests = pos.dests(from);
  const seen = new Set<string>();
  const targets: LegalMoveTarget[] = [];

  for (const to of dests) {
    const destPiece = pos.board.get(to);
    let toName: string = makeSquare(to);
    let isCastling = false;

    if (
      piece.role === 'king' &&
      destPiece &&
      destPiece.color === piece.color &&
      destPiece.role === 'rook'
    ) {
      isCastling = true;
      const rankChar = fromSquare[1];
      toName = squareFile(to) > squareFile(from) ? `g${rankChar}` : `c${rankChar}`;
    }

    if (seen.has(toName)) continue;
    seen.add(toName);

    const isEnPassant =
      piece.role === 'pawn' && pos.epSquare === to && destPiece === undefined;
    const isCapture = !isCastling && (destPiece !== undefined || isEnPassant);
    const rank = squareRank(to);
    const needsPromotion =
      piece.role === 'pawn' &&
      ((piece.color === 'white' && rank === 7) || (piece.color === 'black' && rank === 0));

    targets.push({
      to: toName,
      isCapture,
      needsPromotion,
    });
  }

  return targets;
}

/**
 * First 4 fields of FEN (piece placement, turn, castling, ep) for transposition-aware lookups.
 */
export function normalizeEpd(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

/**
 * Extracts a pure pawn-structure signature from a FEN (ignoring all non-pawn pieces).
 * Allows grandmaster-style searches for identical pawn structures across games.
 */
export function extractPawnStructureKey(fen: string): string {
  const setupRes = parseFen(fen);
  if (setupRes.isErr) return '';
  const board = setupRes.unwrap().board;
  const whitePawns: string[] = [];
  const blackPawns: string[] = [];

  for (let sq = 0; sq < 64; sq++) {
    const p = board.get(sq);
    if (!p || p.role !== 'pawn') continue;
    if (p.color === 'white') whitePawns.push(makeSquare(sq));
    else blackPawns.push(makeSquare(sq));
  }
  return `W:${whitePawns.join(',')}|B:${blackPawns.join(',')}`;
}

export interface MaterialSummary {
  whiteDiff: number;
  capturedByWhite: PieceRole[];
  capturedByBlack: PieceRole[];
}

const PIECE_VALUES: Record<PieceRole, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
};

const STARTING_COUNTS: Record<Exclude<PieceRole, 'king'>, number> = {
  queen: 1,
  rook: 2,
  bishop: 2,
  knight: 2,
  pawn: 8,
};

export function getMaterialSummary(fen: string): MaterialSummary {
  const pieces = getBoardPieces(fen);
  const count = {
    w: { queen: 0, rook: 0, bishop: 0, knight: 0, pawn: 0 },
    b: { queen: 0, rook: 0, bishop: 0, knight: 0, pawn: 0 },
  };
  let wScore = 0;
  let bScore = 0;

  for (const p of pieces) {
    if (p.role === 'king') continue;
    count[p.color][p.role] += 1;
    if (p.color === 'w') wScore += PIECE_VALUES[p.role];
    else bScore += PIECE_VALUES[p.role];
  }

  const capturedByWhite: PieceRole[] = [];
  const capturedByBlack: PieceRole[] = [];
  const roles: Exclude<PieceRole, 'king'>[] = ['queen', 'rook', 'bishop', 'knight', 'pawn'];

  for (const role of roles) {
    const missingBlack = Math.max(0, STARTING_COUNTS[role] - count.b[role]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(role);

    const missingWhite = Math.max(0, STARTING_COUNTS[role] - count.w[role]);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(role);
  }

  return {
    whiteDiff: wScore - bScore,
    capturedByWhite,
    capturedByBlack,
  };
}

export interface GameEndEvaluation {
  isOver: boolean;
  status: 'playing' | 'checkmate' | 'stalemate' | 'draw';
  winner?: PieceColor | 'draw';
  reason?: string;
  resultPgn?: string;
  claimableDraw?: 'threefold' | 'fifty-move';
  claimableReason?: string;
}

export function evaluateGameEnd(
  fenHistory: string[],
  lang: LanguageId = 'en',
  options?: { mode?: 'standard' | 'otb-fide' }
): GameEndEvaluation {
  if (fenHistory.length === 0) return { isOver: false, status: 'playing' };
  const mode = options?.mode ?? 'standard';
  const currentFen = fenHistory[fenHistory.length - 1];
  const pos = getPositionFromFen(currentFen);
  if (!pos) return { isOver: false, status: 'playing' };

  if (pos.isCheckmate()) {
    const winner: PieceColor = pos.turn === 'white' ? 'b' : 'w';
    const winnerLabel =
      lang === 'nl' ? (winner === 'w' ? 'Wit' : 'Zwart') : winner === 'w' ? 'White' : 'Black';
    return {
      isOver: true,
      status: 'checkmate',
      winner,
      reason:
        lang === 'nl'
          ? `Schaakmat! ${winnerLabel} wint.`
          : `Checkmate! ${winnerLabel} wins.`,
      resultPgn: winner === 'w' ? '1-0' : '0-1',
    };
  }

  if (pos.isStalemate()) {
    return {
      isOver: true,
      status: 'stalemate',
      winner: 'draw',
      reason: lang === 'nl' ? 'Remise door pat (½-½).' : 'Draw by stalemate (½-½).',
      resultPgn: '1/2-1/2',
    };
  }

  if (pos.isInsufficientMaterial()) {
    return {
      isOver: true,
      status: 'draw',
      winner: 'draw',
      reason:
        lang === 'nl'
          ? 'Remise door onvoldoende matmateriaal (½-½).'
          : 'Draw by insufficient mating material (½-½).',
      resultPgn: '1/2-1/2',
    };
  }

  const currentEpd = normalizeEpd(currentFen);
  let repetitions = 0;
  for (const f of fenHistory) {
    if (normalizeEpd(f) === currentEpd) repetitions += 1;
  }

  if (mode === 'otb-fide') {
    // FIDE 5-fold repetition (automatic draw without claim)
    if (repetitions >= 5) {
      return {
        isOver: true,
        status: 'draw',
        winner: 'draw',
        reason:
          lang === 'nl'
            ? 'Automatisch remise door vijfvoudige stellingherhaling (½-½).'
            : 'Automatic draw by fivefold repetition (½-½).',
        resultPgn: '1/2-1/2',
      };
    }

    // FIDE 75-move rule (150 halfmoves, automatic draw without claim)
    if (pos.halfmoves >= 150) {
      return {
        isOver: true,
        status: 'draw',
        winner: 'draw',
        reason:
          lang === 'nl'
            ? 'Automatisch remise door de 75-zettenregel (½-½).'
            : 'Automatic draw by the 75-move rule (½-½).',
        resultPgn: '1/2-1/2',
      };
    }

    // FIDE 3-fold repetition (claimable without locking the board)
    if (repetitions >= 3) {
      return {
        isOver: false,
        status: 'playing',
        claimableDraw: 'threefold',
        claimableReason:
          lang === 'nl'
            ? 'Remise claimbaar: drievoudige stellingherhaling.'
            : 'Draw claimable: threefold repetition.',
      };
    }

    // FIDE 50-move rule (100 halfmoves, claimable without locking the board)
    if (pos.halfmoves >= 100) {
      return {
        isOver: false,
        status: 'playing',
        claimableDraw: 'fifty-move',
        claimableReason:
          lang === 'nl'
            ? 'Remise claimbaar: 50-zettenregel.'
            : 'Draw claimable: 50-move rule.',
      };
    }

    return { isOver: false, status: 'playing' };
  }

  // Standard mode: Threefold repetition check
  if (repetitions >= 3) {
    return {
      isOver: true,
      status: 'draw',
      winner: 'draw',
      reason:
        lang === 'nl'
          ? 'Remise door drievoudige stellingherhaling (½-½).'
          : 'Draw by threefold repetition (½-½).',
      resultPgn: '1/2-1/2',
    };
  }

  // Standard mode: 50-move rule check
  if (pos.halfmoves >= 100) {
    return {
      isOver: true,
      status: 'draw',
      winner: 'draw',
      reason:
        lang === 'nl'
          ? 'Remise door de 50-zettenregel (½-½).'
          : 'Draw by the 50-move rule (½-½).',
      resultPgn: '1/2-1/2',
    };
  }

  return { isOver: false, status: 'playing' };
}

const ROLE_TO_FEN_CHAR: Record<PieceRole, string> = {
  king: 'k',
  queen: 'q',
  rook: 'r',
  bishop: 'b',
  knight: 'n',
  pawn: 'p',
};

export function buildFenFromBoardMap(
  pieceMap: Record<string, { color: PieceColor; role: PieceRole }>,
  turn: PieceColor,
  castling: { K: boolean; Q: boolean; k: boolean; q: boolean }
): string {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks: string[] = [];

  for (let r = 8; r >= 1; r--) {
    let empty = 0;
    let rowStr = '';
    for (let f = 0; f < 8; f++) {
      const sq = `${files[f]}${r}`;
      const p = pieceMap[sq];
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        const ch = ROLE_TO_FEN_CHAR[p.role];
        rowStr += p.color === 'w' ? ch.toUpperCase() : ch;
      }
    }
    if (empty > 0) rowStr += String(empty);
    ranks.push(rowStr);
  }

  let castleStr = '';
  if (castling.K) castleStr += 'K';
  if (castling.Q) castleStr += 'Q';
  if (castling.k) castleStr += 'k';
  if (castling.q) castleStr += 'q';
  if (!castleStr) castleStr = '-';

  return `${ranks.join('/')} ${turn} ${castleStr} - 0 1`;
}

export function validateCustomFenDetailed(
  fen: string,
  lang: LanguageId = 'en'
): { valid: boolean; error?: string } {
  const setupRes = parseFen(fen.trim());
  if (setupRes.isErr) {
    return {
      valid: false,
      error: lang === 'nl' ? 'Ongeldige FEN-notatie.' : 'Invalid FEN syntax.',
    };
  }
  const setup = setupRes.unwrap();
  const whiteKings = setup.board.kingOf('white');
  const blackKings = setup.board.kingOf('black');
  if (whiteKings === undefined || blackKings === undefined) {
    return {
      valid: false,
      error:
        lang === 'nl'
          ? 'Zowel Wit als Zwart moet exact één koning op het bord hebben.'
          : 'Both White and Black must have exactly one king on the board.',
    };
  }
  const posRes = Chess.fromSetup(setup);
  if (posRes.isErr) {
    return {
      valid: false,
      error:
        lang === 'nl'
          ? 'Onmogelijke schaakstelling (bijv. koningen naast elkaar, pion op rij 1/8, of niet-spelende koning staat schaak).'
          : 'Illegal chess position (e.g. adjacent kings, pawn on rank 1/8, or non-moving king in check).',
    };
  }
  return { valid: true };
}

export function getSoundKindForSan(
  san: string
): 'check' | 'castle' | 'promote' | 'capture' | 'move' {
  if (san.includes('+') || san.includes('#')) return 'check';
  if (san.startsWith('O-O')) return 'castle';
  if (san.includes('=')) return 'promote';
  if (san.includes('x')) return 'capture';
  return 'move';
}

export { makeUci };
