import { makeSquare, squareFile, squareRank } from 'chessops';
import type { LanguageId, PieceColor } from '../types/chess';
import { getPositionFromFen } from './chessRules';

export interface SquareControlInfo {
  square: string;
  whiteAttackers: number;
  blackAttackers: number;
  /** Positive = White dominates, Negative = Black dominates, 0 = contested/neutral */
  balance: number;
  isHanging: boolean;
  isUnderAttack: boolean;
}

export interface StrategicTelemetry {
  squares: Record<string, SquareControlInfo>;
  hangingSquares: string[];
  centerControl: { white: number; black: number };
  spaceAdvantage: { white: number; black: number };
  bishopPair: { white: boolean; black: boolean };
  openFiles: string[];
  halfOpenWhiteFiles: string[];
  halfOpenBlackFiles: string[];
  pawns: {
    whitePassed: string[];
    blackPassed: string[];
    whiteIsolated: string[];
    blackIsolated: string[];
    whiteDoubledFiles: string[];
    blackDoubledFiles: string[];
  };
  insights: string[];
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);

export function analyzePositionTelemetry(
  fen: string,
  lang: LanguageId = 'en'
): StrategicTelemetry | null {
  const isNl = lang === 'nl';
  const pos = getPositionFromFen(fen);
  if (!pos) return null;

  const occupied = pos.board.occupied;
  const squares: Record<string, SquareControlInfo> = {};
  const hangingSquares: string[] = [];

  let centerWhite = 0;
  let centerBlack = 0;
  let spaceWhite = 0;
  let spaceBlack = 0;

  const whitePawnsByFile: number[][] = Array.from({ length: 8 }, () => []);
  const blackPawnsByFile: number[][] = Array.from({ length: 8 }, () => []);
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let sq = 0; sq < 64; sq++) {
    const sqName = makeSquare(sq);
    const file = squareFile(sq);
    const rank = squareRank(sq);

    const wAtt = pos.kingAttackers(sq, 'white', occupied).size();
    const bAtt = pos.kingAttackers(sq, 'black', occupied).size();
    const balance = wAtt - bAtt;

    const piece = pos.board.get(sq);
    let isHanging = false;
    let isUnderAttack = false;

    if (piece) {
      if (piece.role === 'pawn') {
        if (piece.color === 'white') whitePawnsByFile[file].push(rank);
        else blackPawnsByFile[file].push(rank);
      } else if (piece.role === 'bishop') {
        if (piece.color === 'white') whiteBishops += 1;
        else blackBishops += 1;
      }

      if (piece.role !== 'king') {
        const enemyAtt = piece.color === 'white' ? bAtt : wAtt;
        const friendlyDef = piece.color === 'white' ? wAtt : bAtt;
        if (enemyAtt > 0) {
          isUnderAttack = true;
          if (friendlyDef === 0 || enemyAtt > friendlyDef) {
            isHanging = true;
            hangingSquares.push(sqName);
          }
        }
      }
    }

    if (CENTER_SQUARES.has(sqName)) {
      centerWhite += wAtt;
      centerBlack += bAtt;
    }
    if (rank >= 4 && wAtt > bAtt) spaceWhite += 1;
    if (rank <= 3 && bAtt > wAtt) spaceBlack += 1;

    squares[sqName] = {
      square: sqName,
      whiteAttackers: wAtt,
      blackAttackers: bAtt,
      balance,
      isHanging,
      isUnderAttack,
    };
  }

  const openFiles: string[] = [];
  const halfOpenWhiteFiles: string[] = [];
  const halfOpenBlackFiles: string[] = [];
  const whitePassed: string[] = [];
  const blackPassed: string[] = [];
  const whiteIsolated: string[] = [];
  const blackIsolated: string[] = [];
  const whiteDoubledFiles: string[] = [];
  const blackDoubledFiles: string[] = [];

  for (let f = 0; f < 8; f++) {
    const wp = whitePawnsByFile[f];
    const bp = blackPawnsByFile[f];

    if (wp.length === 0 && bp.length === 0) openFiles.push(FILES[f]);
    else if (wp.length === 0 && bp.length > 0) halfOpenWhiteFiles.push(FILES[f]);
    else if (bp.length === 0 && wp.length > 0) halfOpenBlackFiles.push(FILES[f]);

    if (wp.length >= 2) whiteDoubledFiles.push(FILES[f]);
    if (bp.length >= 2) blackDoubledFiles.push(FILES[f]);

    // Isolated & Passed white pawns
    for (const r of wp) {
      const hasLeft = f > 0 && whitePawnsByFile[f - 1].length > 0;
      const hasRight = f < 7 && whitePawnsByFile[f + 1].length > 0;
      if (!hasLeft && !hasRight) whiteIsolated.push(`${FILES[f]}${r + 1}`);

      let blockedByBlack = false;
      for (let df = Math.max(0, f - 1); df <= Math.min(7, f + 1); df++) {
        if (blackPawnsByFile[df].some((br) => br > r)) {
          blockedByBlack = true;
          break;
        }
      }
      if (!blockedByBlack) whitePassed.push(`${FILES[f]}${r + 1}`);
    }

    // Isolated & Passed black pawns
    for (const r of bp) {
      const hasLeft = f > 0 && blackPawnsByFile[f - 1].length > 0;
      const hasRight = f < 7 && blackPawnsByFile[f + 1].length > 0;
      if (!hasLeft && !hasRight) blackIsolated.push(`${FILES[f]}${r + 1}`);

      let blockedByWhite = false;
      for (let df = Math.max(0, f - 1); df <= Math.min(7, f + 1); df++) {
        if (whitePawnsByFile[df].some((wr) => wr < r)) {
          blockedByWhite = true;
          break;
        }
      }
      if (!blockedByWhite) blackPassed.push(`${FILES[f]}${r + 1}`);
    }
  }

  // Synthesize crisp GM-style strategic bullets
  const insights: string[] = [];
  if (hangingSquares.length > 0) {
    insights.push(
      isNl
        ? `Tactisch aandachtspunt: ongedekte/overbelaste stukken op ${hangingSquares.join(', ')}.`
        : `Tactical alert: undefended/overloaded pieces on ${hangingSquares.join(', ')}.`
    );
  }
  if (whitePassed.length > 0) {
    insights.push(
      isNl
        ? `Witte vrijpion(nen): ${whitePassed.join(', ')}.`
        : `White passed pawn(s): ${whitePassed.join(', ')}.`
    );
  }
  if (blackPassed.length > 0) {
    insights.push(
      isNl
        ? `Zwarte vrijpion(nen): ${blackPassed.join(', ')}.`
        : `Black passed pawn(s): ${blackPassed.join(', ')}.`
    );
  }
  if (whiteBishops >= 2 && blackBishops < 2) {
    insights.push(isNl ? 'Wit bezit het loperpaar.' : 'White holds the bishop pair.');
  } else if (blackBishops >= 2 && whiteBishops < 2) {
    insights.push(isNl ? 'Zwart bezit het loperpaar.' : 'Black holds the bishop pair.');
  }
  if (whiteIsolated.length > 0) {
    insights.push(
      isNl
        ? `Geïsoleerde witte pion(nen): ${whiteIsolated.join(', ')}.`
        : `Isolated White pawn(s): ${whiteIsolated.join(', ')}.`
    );
  }
  if (blackIsolated.length > 0) {
    insights.push(
      isNl
        ? `Geïsoleerde zwarte pion(nen): ${blackIsolated.join(', ')}.`
        : `Isolated Black pawn(s): ${blackIsolated.join(', ')}.`
    );
  }
  if (openFiles.length > 0) {
    insights.push(
      isNl
        ? `Open lijnen: ${openFiles.map((f) => `${f}-lijn`).join(', ')}.`
        : `Open files: ${openFiles.map((f) => `${f}-file`).join(', ')}.`
    );
  }
  if (Math.abs(spaceWhite - spaceBlack) >= 4) {
    const leader: PieceColor = spaceWhite > spaceBlack ? 'w' : 'b';
    insights.push(
      isNl
        ? `Ruimtevoordeel voor ${leader === 'w' ? 'Wit' : 'Zwart'} (${spaceWhite} vs ${spaceBlack} velden).`
        : `Space advantage for ${leader === 'w' ? 'White' : 'Black'} (${spaceWhite} vs ${spaceBlack} squares).`
    );
  }

  return {
    squares,
    hangingSquares,
    centerControl: { white: centerWhite, black: centerBlack },
    spaceAdvantage: { white: spaceWhite, black: spaceBlack },
    bishopPair: { white: whiteBishops >= 2, black: blackBishops >= 2 },
    openFiles,
    halfOpenWhiteFiles,
    halfOpenBlackFiles,
    pawns: {
      whitePassed,
      blackPassed,
      whiteIsolated,
      blackIsolated,
      whiteDoubledFiles,
      blackDoubledFiles,
    },
    insights,
  };
}
