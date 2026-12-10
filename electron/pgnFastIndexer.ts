import * as fs from 'fs';
import * as readline from 'readline';

export const MATERIAL_PATTERN_FLAGS = {
  ROOK_ENDGAME: 1 << 0,
  OPPOSITE_BISHOPS: 1 << 1,
  QUEEN_VS_TWO_ROOKS: 1 << 2,
  EXCHANGE_IMBALANCE: 1 << 3,
  IQP_STRUCTURE: 1 << 4,
  BISHOP_PAIR: 1 << 5,
  MINOR_ENDGAME: 1 << 6,
  QUEEN_ENDGAME: 1 << 7,
} as const;

export type MaterialPatternKey =
  | 'all'
  | 'rook_endgame'
  | 'opposite_bishops'
  | 'queen_vs_two_rooks'
  | 'exchange_imbalance'
  | 'iqp_structure'
  | 'bishop_pair'
  | 'minor_endgame'
  | 'queen_endgame';

export const MATERIAL_PATTERN_KEY_TO_FLAG: Record<Exclude<MaterialPatternKey, 'all'>, number> = {
  rook_endgame: MATERIAL_PATTERN_FLAGS.ROOK_ENDGAME,
  opposite_bishops: MATERIAL_PATTERN_FLAGS.OPPOSITE_BISHOPS,
  queen_vs_two_rooks: MATERIAL_PATTERN_FLAGS.QUEEN_VS_TWO_ROOKS,
  exchange_imbalance: MATERIAL_PATTERN_FLAGS.EXCHANGE_IMBALANCE,
  iqp_structure: MATERIAL_PATTERN_FLAGS.IQP_STRUCTURE,
  bishop_pair: MATERIAL_PATTERN_FLAGS.BISHOP_PAIR,
  minor_endgame: MATERIAL_PATTERN_FLAGS.MINOR_ENDGAME,
  queen_endgame: MATERIAL_PATTERN_FLAGS.QUEEN_ENDGAME,
};

function popcnt32(n: number): number {
  let x = n >>> 0;
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function popcntBB(lo: number, hi: number): number {
  return popcnt32(lo) + popcnt32(hi);
}

const LIGHT_SQUARES_MASK = 0x55aa55aa;
const FILE_C_MASK = 0x04040404;
const FILE_D_MASK = 0x08080808;
const FILE_E_MASK = 0x10101010;

export function computePositionMaterialFlags(
  pos: ChessPositionLike,
  ply: number,
  isCustomSetup = false
): number {
  const b = pos.board;
  const wLo = b.white.lo;
  const wHi = b.white.hi;
  const bLo = b.black.lo;
  const bHi = b.black.hi;

  const wQ = popcntBB(wLo & b.queen.lo, wHi & b.queen.hi);
  const bQ = popcntBB(bLo & b.queen.lo, bHi & b.queen.hi);
  const wR = popcntBB(wLo & b.rook.lo, wHi & b.rook.hi);
  const bR = popcntBB(bLo & b.rook.lo, bHi & b.rook.hi);
  const wB = popcntBB(wLo & b.bishop.lo, wHi & b.bishop.hi);
  const bB = popcntBB(bLo & b.bishop.lo, bHi & b.bishop.hi);
  const wN = popcntBB(wLo & b.knight.lo, wHi & b.knight.hi);
  const bN = popcntBB(bLo & b.knight.lo, bHi & b.knight.hi);

  let flags = 0;

  if (wQ === 0 && bQ === 0 && wB === 0 && bB === 0 && wN === 0 && bN === 0 && wR > 0 && bR > 0) {
    flags |= MATERIAL_PATTERN_FLAGS.ROOK_ENDGAME;
  }

  if (wQ === 0 && bQ === 0 && wN === 0 && bN === 0 && wB === 1 && bB === 1) {
    const wBLight = ((wLo & b.bishop.lo & LIGHT_SQUARES_MASK) | (wHi & b.bishop.hi & LIGHT_SQUARES_MASK)) !== 0;
    const bBLight = ((bLo & b.bishop.lo & LIGHT_SQUARES_MASK) | (bHi & b.bishop.hi & LIGHT_SQUARES_MASK)) !== 0;
    if (wBLight !== bBLight) {
      flags |= MATERIAL_PATTERN_FLAGS.OPPOSITE_BISHOPS;
    }
  }

  if ((wQ === 1 && bQ === 0 && bR >= 2 && wR === 0) || (bQ === 1 && wQ === 0 && wR >= 2 && bR === 0)) {
    flags |= MATERIAL_PATTERN_FLAGS.QUEEN_VS_TWO_ROOKS;
  }

  const wMinors = wB + wN;
  const bMinors = bB + bN;
  if (
    (isCustomSetup || ply >= 10) &&
    wQ === bQ &&
    ((wR === bR + 1 && bMinors === wMinors + 1) || (bR === wR + 1 && wMinors === bMinors + 1))
  ) {
    flags |= MATERIAL_PATTERN_FLAGS.EXCHANGE_IMBALANCE;
  }

  if ((isCustomSetup || ply >= 10) && ((wB === 2 && bB < 2) || (bB === 2 && wB < 2))) {
    flags |= MATERIAL_PATTERN_FLAGS.BISHOP_PAIR;
  }

  if (wQ === 0 && bQ === 0 && wR === 0 && bR === 0 && (wMinors > 0 || bMinors > 0)) {
    flags |= MATERIAL_PATTERN_FLAGS.MINOR_ENDGAME;
  }

  if (wQ > 0 && bQ > 0 && wR === 0 && bR === 0 && wB === 0 && bB === 0 && wN === 0 && bN === 0) {
    flags |= MATERIAL_PATTERN_FLAGS.QUEEN_ENDGAME;
  }

  if (isCustomSetup || ply >= 14) {
    const wPLo = wLo & b.pawn.lo;
    const wPHi = wHi & b.pawn.hi;
    const bPLo = bLo & b.pawn.lo;
    const bPHi = bHi & b.pawn.hi;
    const wHasD = ((wPLo & FILE_D_MASK) | (wPHi & FILE_D_MASK)) !== 0;
    const wHasCE = ((wPLo & (FILE_C_MASK | FILE_E_MASK)) | (wPHi & (FILE_C_MASK | FILE_E_MASK))) !== 0;
    const bHasD = ((bPLo & FILE_D_MASK) | (bPHi & FILE_D_MASK)) !== 0;
    const bHasCE = ((bPLo & (FILE_C_MASK | FILE_E_MASK)) | (bPHi & (FILE_C_MASK | FILE_E_MASK))) !== 0;
    if ((wHasD && !wHasCE) || (bHasD && !bHasCE)) {
      flags |= MATERIAL_PATTERN_FLAGS.IQP_STRUCTURE;
    }
  }

  return flags;
}

export interface IndexedCompactGame {
  id: string;
  sourceId: string;
  sourceName: string;
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  result: string;
  date?: string;
  event?: string;
  site?: string;
  round?: string;
  eco?: string;
  opening?: string;
  plyCount: number;
  hasAnnotations: boolean;
  /** Bitmask of MATERIAL_PATTERN_FLAGS reached during the game */
  materialFlags?: number;
  movesPreview: string;
  pgn: string;
  /** Space-separated SAN moves along mainline (used to retrieve move played at any ply) */
  sansLine: string;
  /** 53-bit position hashes for each ply (length = plyCount + 1; index 0 = start position) */
  posHashes: number[];
  /** Unique 53-bit pawn-structure hashes reached in this game */
  pawnHashes: number[];
  /** Optional SHDB v3 on-disk paging pointers (when set, pgn and sansLine stay out of RAM) */
  blobPath?: string;
  pgnOffset?: number;
  pgnLen?: number;
  sansOffset?: number;
  sansLen?: number;
}

export interface ChessBitboardLike {
  lo: number;
  hi: number;
  intersect(other: ChessBitboardLike): ChessBitboardLike;
}

export interface ChessPositionLike {
  turn: 'white' | 'black' | string;
  epSquare?: number;
  castles: {
    castlingRights: ChessBitboardLike;
  };
  board: {
    white: ChessBitboardLike;
    black: ChessBitboardLike;
    pawn: ChessBitboardLike;
    knight: ChessBitboardLike;
    bishop: ChessBitboardLike;
    rook: ChessBitboardLike;
    queen: ChessBitboardLike;
    king: ChessBitboardLike;
  };
}

interface ChessResultLike<T> {
  isErr: boolean;
  unwrap(): T;
}

export interface ChessopsRuntime {
  Chess: {
    fromSetup(setup: unknown): ChessResultLike<ChessPositionLike>;
  };
  parseFen(fen: string): ChessResultLike<unknown>;
  parseSan(pos: ChessPositionLike, san: string): unknown | undefined;
  makeSanAndPlay(pos: ChessPositionLike, move: unknown): string;
  defaultSetup(): unknown;
}

let cachedChessops: ChessopsRuntime | null = null;
const dynamicEsmImport = new Function('modPath', 'return import(modPath)') as (
  modPath: string
) => Promise<Record<string, unknown>>;

async function loadChessopsModule(modPath: string): Promise<Record<string, unknown>> {
  try {
    // Works in Vitest (Vite CJS transform) and Node 22+ / Electron 36+ (require(esm))
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(modPath) as Record<string, unknown>;
  } catch {
    // Fallback for older Node CJS runtimes via native dynamic ESM import
    return dynamicEsmImport(modPath);
  }
}

export async function getChessopsRuntime(): Promise<ChessopsRuntime> {
  if (cachedChessops) return cachedChessops;
  const [core, fenMod, sanMod] = await Promise.all([
    loadChessopsModule('chessops'),
    loadChessopsModule('chessops/fen'),
    loadChessopsModule('chessops/san'),
  ]);
  cachedChessops = {
    Chess: core.Chess as ChessopsRuntime['Chess'],
    parseFen: fenMod.parseFen as ChessopsRuntime['parseFen'],
    parseSan: sanMod.parseSan as ChessopsRuntime['parseSan'],
    makeSanAndPlay: sanMod.makeSanAndPlay as ChessopsRuntime['makeSanAndPlay'],
    defaultSetup: core.defaultSetup as ChessopsRuntime['defaultSetup'],
  };
  return cachedChessops;
}

function fnvStep(h: number, val: number): number {
  return Math.imul(h ^ (val >>> 0), 16777619) >>> 0;
}

function hashNumbers53(values: number[]): number {
  let h1 = 2166136261 >>> 0;
  let h2 = 33554467 >>> 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i] >>> 0;
    h1 = fnvStep(h1, v);
    h2 = Math.imul(h2 ^ (v + i * 2654435761), 2246822519) >>> 0;
  }
  // Combine 32 bits of h1 + 21 bits of h2 into an exact 53-bit JS safe integer
  return h1 * 2097152 + (h2 & 0x1fffff);
}

/**
 * Computes a collision-resistant 53-bit EPD hash directly from chessops bitboards (zero FEN string allocation).
 */
export function hashChessPosition53(pos: ChessPositionLike): number {
  const b = pos.board;
  // Normalize epSquare via toSetup() so double pawn pushes match FEN parsing (which omits non-capturable en-passant squares)
  const maybeToSetup = (pos as { toSetup?: () => { epSquare?: number } }).toSetup;
  const legalEp =
    pos.epSquare !== undefined && typeof maybeToSetup === 'function'
      ? maybeToSetup.call(pos).epSquare
      : pos.epSquare;
  return hashNumbers53([
    pos.turn === 'white' ? 1 : 2,
    pos.castles.castlingRights.lo,
    pos.castles.castlingRights.hi,
    legalEp ?? 255,
    b.white.lo,
    b.white.hi,
    b.black.lo,
    b.black.hi,
    b.pawn.lo,
    b.pawn.hi,
    b.knight.lo,
    b.knight.hi,
    b.bishop.lo,
    b.bishop.hi,
    b.rook.lo,
    b.rook.hi,
    b.queen.lo,
    b.queen.hi,
    b.king.lo,
    b.king.hi,
  ]);
}

/**
 * Computes a 53-bit hash of only the pawn structure (ignoring non-pawn pieces).
 */
export function hashPawnStructure53(pos: ChessPositionLike): number {
  const b = pos.board;
  const wp = b.white.intersect(b.pawn);
  const bp = b.black.intersect(b.pawn);
  return hashNumbers53([wp.lo, wp.hi, bp.lo, bp.hi]);
}

export function hashPositionAndPawnsFromFen(
  rt: ChessopsRuntime,
  fen: string
): { posHash: number; pawnHash: number } | null {
  const setupRes = rt.parseFen(fen.trim());
  if (setupRes.isErr) return null;
  const posRes = rt.Chess.fromSetup(setupRes.unwrap());
  if (posRes.isErr) return null;
  const pos = posRes.unwrap();
  return {
    posHash: hashChessPosition53(pos),
    pawnHash: hashPawnStructure53(pos),
  };
}

/**
 * Ultra-fast tokenizer extracting only mainline SAN tokens from a raw PGN movetext block,
 * skipping {...} comments, (...) nested variations, ; line comments, $NAGs, and result markers.
 */
function extractMainlineSanTokens(moveText: string): {
  tokens: string[];
  hasAnnotations: boolean;
} {
  const tokens: string[] = [];
  let hasAnnotations = false;
  const len = moveText.length;
  let i = 0;

  while (i < len) {
    const ch = moveText.charCodeAt(i);

    // Whitespace
    if (ch <= 32) {
      i += 1;
      continue;
    }

    // Brace comment {...}
    if (ch === 123) {
      hasAnnotations = true;
      const closeIdx = moveText.indexOf('}', i + 1);
      if (closeIdx === -1) break;
      i = closeIdx + 1;
      continue;
    }

    // Parenthesized variation (...) — skip nested depth
    if (ch === 40) {
      hasAnnotations = true;
      let depth = 1;
      i += 1;
      while (i < len && depth > 0) {
        const c = moveText.charCodeAt(i);
        if (c === 123) {
          const closeBrace = moveText.indexOf('}', i + 1);
          i = closeBrace === -1 ? len : closeBrace + 1;
          continue;
        }
        if (c === 40) depth += 1;
        else if (c === 41) depth -= 1;
        i += 1;
      }
      continue;
    }

    // Semicolon line comment
    if (ch === 59) {
      hasAnnotations = true;
      const nl = moveText.indexOf('\n', i + 1);
      i = nl === -1 ? len : nl + 1;
      continue;
    }

    // Read contiguous token
    const start = i;
    while (i < len) {
      const c = moveText.charCodeAt(i);
      if (c <= 32 || c === 123 || c === 40 || c === 41 || c === 59) break;
      i += 1;
    }
    let tok = moveText.slice(start, i);

    // Skip NAGs like $1, $3
    if (tok.startsWith('$')) {
      hasAnnotations = true;
      continue;
    }

    // Strip leading move numbers like "1.e4" or "12...Nf6" or standalone "1." / "..."
    if (tok.includes('.')) {
      const lastDot = tok.lastIndexOf('.');
      tok = tok.slice(lastDot + 1);
      if (!tok) continue;
    }

    // Result tokens terminate movetext
    if (tok === '1-0' || tok === '0-1' || tok === '1/2-1/2' || tok === '*') {
      break;
    }

    // Trim inline annotation glyphs like "e4!!" -> "e4"
    if (tok.endsWith('!') || tok.endsWith('?')) {
      hasAnnotations = true;
      tok = tok.replace(/[!?]+$/, '');
    }

    if (tok) tokens.push(tok);
  }

  return { tokens, hasAnnotations };
}

function parseHeadersMap(headerLines: string[]): Record<string, string> {
  const headers: Record<string, string> = {};
  for (let i = 0; i < headerLines.length; i++) {
    const line = headerLines[i];
    const spaceIdx = line.indexOf(' ');
    const firstQuote = line.indexOf('"');
    const lastQuote = line.lastIndexOf('"');
    if (spaceIdx > 1 && firstQuote > spaceIdx && lastQuote > firstQuote) {
      const key = line.slice(1, spaceIdx).trim();
      const val = line.slice(firstQuote + 1, lastQuote);
      headers[key] = val;
    }
  }
  return headers;
}

export function buildCompactIndexedGame(
  rt: ChessopsRuntime,
  headerLines: string[],
  moveLines: string[],
  rawPgn: string,
  gameSeq: number,
  sourceId: string,
  sourceName: string
): IndexedCompactGame | null {
  if (headerLines.length === 0 && moveLines.length === 0) return null;

  const headers = parseHeadersMap(headerLines);
  const setupFen = headers.FEN;
  let pos: ChessPositionLike;

  if (setupFen) {
    const setupRes = rt.parseFen(setupFen);
    if (setupRes.isErr) return null;
    const posRes = rt.Chess.fromSetup(setupRes.unwrap());
    if (posRes.isErr) return null;
    pos = posRes.unwrap();
  } else {
    const posRes = rt.Chess.fromSetup(rt.defaultSetup());
    if (posRes.isErr) return null;
    pos = posRes.unwrap();
  }

  const moveText = moveLines.join(' ');
  const { tokens, hasAnnotations } = extractMainlineSanTokens(moveText);

  const posHashes: number[] = [hashChessPosition53(pos)];
  const pawnSet = new Set<number>([hashPawnStructure53(pos)]);
  const canonicalSans: string[] = [];
  const previewTokens: string[] = [];
  const isCustomSetup = Boolean(setupFen);
  let materialFlags = isCustomSetup ? computePositionMaterialFlags(pos, 0, true) : 0;

  for (let idx = 0; idx < tokens.length; idx++) {
    const rawSan = tokens[idx];
    const move = rt.parseSan(pos, rawSan);
    if (!move) break;

    const cleanSan = rt.makeSanAndPlay(pos, move);
    canonicalSans.push(cleanSan);
    posHashes.push(hashChessPosition53(pos));
    pawnSet.add(hashPawnStructure53(pos));
    materialFlags |= computePositionMaterialFlags(pos, idx + 1, isCustomSetup);

    if (idx < 16) {
      if (idx % 2 === 0) {
        previewTokens.push(`${Math.floor(idx / 2) + 1}.${cleanSan}`);
      } else {
        previewTokens.push(cleanSan);
      }
    }
  }

  return {
    id: `${sourceId}_${gameSeq}`,
    sourceId,
    sourceName,
    white: headers.White || 'White',
    black: headers.Black || 'Black',
    whiteElo: headers.WhiteElo || undefined,
    blackElo: headers.BlackElo || undefined,
    result: headers.Result || '*',
    date: headers.Date || undefined,
    event: headers.Event || undefined,
    site: headers.Site || undefined,
    round: headers.Round || undefined,
    eco: headers.ECO || undefined,
    opening: headers.Opening || undefined,
    plyCount: canonicalSans.length,
    hasAnnotations,
    materialFlags,
    movesPreview: previewTokens.join(' '),
    pgn: rawPgn.trim(),
    sansLine: canonicalSans.join(' '),
    posHashes,
    pawnHashes: Array.from(pawnSet),
  };
}

export interface IndexStreamProgress {
  gamesParsed: number;
  bytesRead: number;
  totalBytes: number;
  percent: number;
  gamesPerSec: number;
}

function isPgnTagLine(trimmed: string): boolean {
  return (
    trimmed.length >= 6 &&
    trimmed.startsWith('[') &&
    trimmed.endsWith(']') &&
    trimmed.includes('"')
  );
}

/**
 * Ultra-fast Stage 1 scanner: splits a PGN file into games with full headers, raw PGN,
 * ply estimate and 16-move preview WITHOUT running full chessops SAN validation.
 * Processes ~5,000 TWIC games in ~50-120 ms so the UI opens large databases nearly instantaneously.
 */
export async function quickScanPgnFileHeaders(params: {
  filePath: string;
  sourceId: string;
  sourceName: string;
  maxGames?: number;
  isCanceled?: () => boolean;
  onProgress?: (gamesParsed: number, percent: number, gamesPerSec: number) => void;
}): Promise<{ games: IndexedCompactGame[]; canceled: boolean; durationMs: number }> {
  const {
    filePath,
    sourceId,
    sourceName,
    maxGames = 1500000,
    isCanceled,
    onProgress,
  } = params;
  const startTime = Date.now();
  onProgress?.(0, 5, 0);
  const content = await fs.promises.readFile(filePath, 'utf-8');
  const len = content.length;

  const games: IndexedCompactGame[] = [];
  let gameStart = 0;
  let inMoves = false;
  let headers: Record<string, string> = {};
  let moveStartIdx = 0;
  let lastReportAt = Date.now();
  let canceled = false;

  const pushGame = (endIdx: number) => {
    if (games.length >= maxGames) return;
    const rawPgn = content.slice(gameStart, endIdx).trim();
    if (!rawPgn) return;

    const moveText = moveStartIdx > gameStart ? content.slice(moveStartIdx, endIdx) : '';
    const { tokens, hasAnnotations } = extractMainlineSanTokens(moveText);
    const previewTokens: string[] = [];
    const maxPrev = Math.min(16, tokens.length);
    for (let p = 0; p < maxPrev; p++) {
      previewTokens.push(p % 2 === 0 ? `${Math.floor(p / 2) + 1}.${tokens[p]}` : tokens[p]);
    }

    games.push({
      id: `${sourceId}_${games.length + 1}`,
      sourceId,
      sourceName,
      white: headers.White || 'White',
      black: headers.Black || 'Black',
      whiteElo: headers.WhiteElo || undefined,
      blackElo: headers.BlackElo || undefined,
      result: headers.Result || '*',
      date: headers.Date || undefined,
      event: headers.Event || undefined,
      site: headers.Site || undefined,
      round: headers.Round || undefined,
      eco: headers.ECO || undefined,
      opening: headers.Opening || undefined,
      plyCount: tokens.length,
      hasAnnotations,
      movesPreview: previewTokens.join(' '),
      pgn: rawPgn,
      sansLine: tokens.join(' '),
      posHashes: [],
      pawnHashes: [],
    });
  };

  let lineStart = 0;
  while (lineStart < len) {
    if (isCanceled?.()) {
      canceled = true;
      break;
    }

    let lineEnd = content.indexOf('\n', lineStart);
    if (lineEnd === -1) lineEnd = len;

    let rawLine = content.slice(lineStart, lineEnd);
    if (rawLine.endsWith('\r')) rawLine = rawLine.slice(0, -1);
    const trimmed = rawLine.trim();

    if (trimmed.length > 0) {
      if (isPgnTagLine(trimmed)) {
        if (inMoves) {
          pushGame(lineStart);
          if (games.length >= maxGames) {
            return { games, canceled: false, durationMs: Date.now() - startTime };
          }
          if (games.length % 1500 === 0) {
            const now = Date.now();
            if (now - lastReportAt >= 35) {
              lastReportAt = now;
              const elapsedSec = Math.max(0.05, (now - startTime) / 1000);
              const pct = Math.min(95, Math.max(8, Math.round((lineStart / Math.max(1, len)) * 95)));
              onProgress?.(games.length, pct, Math.round(games.length / elapsedSec));
              await new Promise<void>((r) => setImmediate(r));
            }
          }
          gameStart = lineStart;
          headers = {};
          inMoves = false;
        } else if (Object.keys(headers).length === 0) {
          gameStart = lineStart;
        }
        const sp = trimmed.indexOf(' ');
        const q1 = trimmed.indexOf('"');
        const q2 = trimmed.lastIndexOf('"');
        if (sp > 1 && q1 > sp && q2 > q1) {
          headers[trimmed.slice(1, sp).trim()] = trimmed.slice(q1 + 1, q2);
        }
        moveStartIdx = lineEnd + 1;
      } else {
        if (!inMoves) {
          moveStartIdx = lineStart;
          inMoves = true;
        }
      }
    }

    lineStart = lineEnd + 1;
  }

  if (!canceled) {
    pushGame(len);
  }

  return {
    games,
    canceled,
    durationMs: Date.now() - startTime,
  };
}

/**
 * Streams a PGN file from disk line-by-line without loading huge strings all at once,
 * indexing every game at high speed with periodic progress callbacks and cancellation support.
 */
export async function indexPgnFileStreaming(params: {
  filePath: string;
  sourceId: string;
  sourceName: string;
  maxGames?: number;
  isCanceled?: () => boolean;
  onProgress?: (prog: IndexStreamProgress) => void;
}): Promise<{ games: IndexedCompactGame[]; canceled: boolean; durationMs: number }> {
  const {
    filePath,
    sourceId,
    sourceName,
    maxGames = 1500000,
    isCanceled,
    onProgress,
  } = params;

  const rt = await getChessopsRuntime();
  const stat = fs.statSync(filePath);
  const totalBytes = Math.max(1, stat.size);
  const startTime = Date.now();

  const games: IndexedCompactGame[] = [];
  let headerLines: string[] = [];
  let moveLines: string[] = [];
  let rawLines: string[] = [];
  let inMoves = false;
  let bytesRead = 0;
  let lastReportAt = startTime;
  let canceled = false;

  const flushGame = () => {
    if (headerLines.length === 0 && moveLines.length === 0) return;
    if (games.length >= maxGames) {
      headerLines = [];
      moveLines = [];
      rawLines = [];
      inMoves = false;
      return;
    }
    const g = buildCompactIndexedGame(
      rt,
      headerLines,
      moveLines,
      rawLines.join('\n'),
      games.length + 1,
      sourceId,
      sourceName
    );
    if (g) games.push(g);
    headerLines = [];
    moveLines = [];
    rawLines = [];
    inMoves = false;
  };

  const stream = fs.createReadStream(filePath, {
    encoding: 'utf-8',
    highWaterMark: 256 * 1024,
  });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  for await (const rawLine of rl) {
    if (isCanceled?.()) {
      canceled = true;
      rl.close();
      stream.destroy();
      break;
    }

    bytesRead += Buffer.byteLength(rawLine, 'utf8') + 1;
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      if (rawLines.length > 0) rawLines.push('');
      continue;
    }

    if (isPgnTagLine(trimmed)) {
      if (inMoves) {
        flushGame();
        if (games.length >= maxGames) {
          rl.close();
          stream.destroy();
          break;
        }
      }
      headerLines.push(trimmed);
      rawLines.push(trimmed);
    } else {
      inMoves = true;
      moveLines.push(trimmed);
      rawLines.push(trimmed);
    }

    const now = Date.now();
    if (now - lastReportAt >= 90) {
      lastReportAt = now;
      const elapsedSec = Math.max(0.05, (now - startTime) / 1000);
      onProgress?.({
        gamesParsed: games.length,
        bytesRead: Math.min(bytesRead, totalBytes),
        totalBytes,
        percent: Math.min(99, Math.round((bytesRead / totalBytes) * 100)),
        gamesPerSec: Math.round(games.length / elapsedSec),
      });
    }
  }

  if (!canceled) {
    flushGame();
  }

  return {
    games,
    canceled,
    durationMs: Date.now() - startTime,
  };
}

/**
 * Indexes an in-memory PGN string (e.g. built-in GM Classics) cleanly using the same fast indexer.
 */
export async function indexPgnStringFast(params: {
  pgnText: string;
  sourceId: string;
  sourceName: string;
  maxGames?: number;
}): Promise<IndexedCompactGame[]> {
  const { pgnText, sourceId, sourceName, maxGames = 50000 } = params;
  const rt = await getChessopsRuntime();
  const lines = pgnText.split(/\r?\n/);

  const games: IndexedCompactGame[] = [];
  let headerLines: string[] = [];
  let moveLines: string[] = [];
  let rawLines: string[] = [];
  let inMoves = false;

  const flushGame = () => {
    if (headerLines.length === 0 && moveLines.length === 0) return;
    if (games.length >= maxGames) return;
    const g = buildCompactIndexedGame(
      rt,
      headerLines,
      moveLines,
      rawLines.join('\n'),
      games.length + 1,
      sourceId,
      sourceName
    );
    if (g) games.push(g);
    headerLines = [];
    moveLines = [];
    rawLines = [];
    inMoves = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      if (rawLines.length > 0) rawLines.push('');
      continue;
    }
    if (isPgnTagLine(trimmed)) {
      if (inMoves) {
        flushGame();
        if (games.length >= maxGames) break;
      }
      headerLines.push(trimmed);
      rawLines.push(trimmed);
    } else {
      inMoves = true;
      moveLines.push(trimmed);
      rawLines.push(trimmed);
    }
  }
  flushGame();
  return games;
}
