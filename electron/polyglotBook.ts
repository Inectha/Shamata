import * as fs from 'fs';
import * as path from 'path';
import { getChessopsRuntime } from './pgnFastIndexer';
import { POLYGLOT_RANDOM_ARRAY } from './polyglotRandom';

export interface PolyglotBookInfo {
  id: string;
  name: string;
  filePath: string;
  entryCount: number;
  sizeBytes: number;
  addedAt: number;
}

export interface PolyglotBookMove {
  uci: string;
  san: string;
  weight: number;
  percent: number;
  learn: number;
  bookName: string;
}

const PIECE_KIND: Record<string, number> = {
  p: 0,
  P: 1,
  n: 2,
  N: 3,
  b: 4,
  B: 5,
  r: 6,
  R: 7,
  q: 8,
  Q: 9,
  k: 10,
  K: 11,
};

const FILES = 'abcdefgh';
const PROMOS = ['', 'n', 'b', 'r', 'q'];

/**
 * Computes the canonical 64-bit Polyglot Zobrist key from any standard FEN string.
 */
export function computePolyglotZobrist(fen: string): bigint {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] ?? '';
  const turn = parts[1] ?? 'w';
  const castling = parts[2] ?? '-';
  const ep = parts[3] ?? '-';

  let hash = 0n;
  const rows = placement.split('/');
  const boardMap = new Map<string, string>();

  for (let r = 0; r < 8 && r < rows.length; r++) {
    const rank0 = 7 - r; // FEN starts at rank 8 (index 7) down to rank 1 (index 0)
    let file0 = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        file0 += Number(ch);
      } else {
        const kind = PIECE_KIND[ch];
        if (kind !== undefined && file0 < 8) {
          hash ^= POLYGLOT_RANDOM_ARRAY[64 * kind + 8 * rank0 + file0];
          boardMap.set(`${rank0}_${file0}`, ch);
        }
        file0 += 1;
      }
    }
  }

  if (castling.includes('K')) hash ^= POLYGLOT_RANDOM_ARRAY[768];
  if (castling.includes('Q')) hash ^= POLYGLOT_RANDOM_ARRAY[769];
  if (castling.includes('k')) hash ^= POLYGLOT_RANDOM_ARRAY[770];
  if (castling.includes('q')) hash ^= POLYGLOT_RANDOM_ARRAY[771];

  // Polyglot spec: en-passant key is XORed only when a capture by an enemy pawn is possible
  if (ep !== '-' && ep.length >= 2) {
    const epFile = FILES.indexOf(ep[0]);
    if (epFile >= 0) {
      const targetPawnRank = turn === 'w' ? 4 : 3; // 0-indexed rank (5th for white capture, 4th for black)
      const capturingPawnChar = turn === 'w' ? 'P' : 'p';
      const hasLeft = epFile > 0 && boardMap.get(`${targetPawnRank}_${epFile - 1}`) === capturingPawnChar;
      const hasRight = epFile < 7 && boardMap.get(`${targetPawnRank}_${epFile + 1}`) === capturingPawnChar;
      if (hasLeft || hasRight) {
        hash ^= POLYGLOT_RANDOM_ARRAY[772 + epFile];
      }
    }
  }

  if (turn === 'w') {
    hash ^= POLYGLOT_RANDOM_ARRAY[780];
  }

  return hash;
}

function decodePolyglotMove(rawMove: number, boardPlacement: string, turn: string): string {
  const toFile = rawMove & 0x7;
  const toRank = (rawMove >> 3) & 0x7;
  const fromFile = (rawMove >> 6) & 0x7;
  const fromRank = (rawMove >> 9) & 0x7;
  const promoIdx = (rawMove >> 12) & 0x7;

  let uci = `${FILES[fromFile]}${fromRank + 1}${FILES[toFile]}${toRank + 1}`;

  // Convert Polyglot king-captures-rook castling notation to standard UCI castling
  if (turn === 'w' && fromRank === 0 && fromFile === 4) {
    const firstRankRow = boardPlacement.split('/')[7] ?? '';
    if (firstRankRow.includes('K')) {
      if (toRank === 0 && toFile === 7) uci = 'e1g1';
      else if (toRank === 0 && toFile === 0) uci = 'e1c1';
    }
  } else if (turn === 'b' && fromRank === 7 && fromFile === 4) {
    const eighthRankRow = boardPlacement.split('/')[0] ?? '';
    if (eighthRankRow.includes('k')) {
      if (toRank === 7 && toFile === 7) uci = 'e8g8';
      else if (toRank === 7 && toFile === 0) uci = 'e8c8';
    }
  }

  if (promoIdx > 0 && promoIdx < PROMOS.length) {
    uci += PROMOS[promoIdx];
  }
  return uci;
}

export function encodePolyglotKeyMove(uci: string): number {
  const fromFile = FILES.indexOf(uci[0]);
  const fromRank = Number(uci[1]) - 1;
  let toFile = FILES.indexOf(uci[2]);
  const toRank = Number(uci[3]) - 1;
  const promoChar = uci[4] ?? '';
  const promoIdx = Math.max(0, PROMOS.indexOf(promoChar));

  // Polyglot encodes castling as e1h1 / e1a1 / e8h8 / e8a8 if needed for writing test books
  if (uci === 'e1g1') toFile = 7;
  else if (uci === 'e1c1') toFile = 0;
  else if (uci === 'e8g8') toFile = 7;
  else if (uci === 'e8c8') toFile = 0;

  return (promoIdx << 12) | (fromRank << 9) | (fromFile << 6) | (toRank << 3) | toFile;
}

/**
 * Queries a local Polyglot `.bin` file in O(log N) disk reads without loading the file into RAM.
 */
export function queryPolyglotBinRaw(
  filePath: string,
  fen: string
): Array<{ uci: string; weight: number; learn: number }> {
  if (!fs.existsSync(filePath)) return [];
  const stat = fs.statSync(filePath);
  const entryCount = Math.floor(stat.size / 16);
  if (entryCount <= 0) return [];

  const targetKey = computePolyglotZobrist(fen);
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] ?? '';
  const turn = parts[1] ?? 'w';

  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.allocUnsafe(16);

  try {
    let low = 0;
    let high = entryCount - 1;
    let firstMatch = -1;

    while (low <= high) {
      const mid = (low + high) >> 1;
      fs.readSync(fd, buf, 0, 16, mid * 16);
      const midKey = buf.readBigUInt64BE(0);
      if (midKey < targetKey) {
        low = mid + 1;
      } else if (midKey > targetKey) {
        high = mid - 1;
      } else {
        firstMatch = mid;
        high = mid - 1; // Keep searching left for first occurrence of matching key
      }
    }

    if (firstMatch < 0) return [];

    const results: Array<{ uci: string; weight: number; learn: number }> = [];
    for (let idx = firstMatch; idx < entryCount && results.length < 40; idx++) {
      fs.readSync(fd, buf, 0, 16, idx * 16);
      const key = buf.readBigUInt64BE(0);
      if (key !== targetKey) break;

      const rawMove = buf.readUInt16BE(8);
      const weight = buf.readUInt16BE(10);
      const learn = buf.readUInt32BE(12);
      const uci = decodePolyglotMove(rawMove, placement, turn);
      results.push({ uci, weight, learn });
    }

    return results.sort((a, b) => b.weight - a.weight);
  } finally {
    fs.closeSync(fd);
  }
}

async function resolveAggregatedBookMoves(
  fen: string,
  aggregated: Map<string, { weight: number; learn: number; bookName: string }>
): Promise<PolyglotBookMove[]> {
  if (aggregated.size === 0) return [];
  const totalWeight = Array.from(aggregated.values()).reduce((sum, v) => sum + v.weight, 0);
  if (totalWeight <= 0) return [];

  const rt = await getChessopsRuntime();
  const setupRes = rt.parseFen(fen.trim());
  if (setupRes.isErr) return [];
  const posRes = rt.Chess.fromSetup(setupRes.unwrap());
  if (posRes.isErr) return [];
  const basePos = posRes.unwrap();

  const out: PolyglotBookMove[] = [];
  for (const [uci, info] of aggregated.entries()) {
    // Resolve legal move to canonical SAN using chessops without mutating basePos
    const testPos = (basePos as unknown as { clone: () => typeof basePos }).clone();
    const fromSq = FILES.indexOf(uci[0]) + (Number(uci[1]) - 1) * 8;
    const toSq = FILES.indexOf(uci[2]) + (Number(uci[3]) - 1) * 8;
    const promoMap: Record<string, string> = {
      n: 'knight',
      b: 'bishop',
      r: 'rook',
      q: 'queen',
    };
    const moveObj: Record<string, unknown> = { from: fromSq, to: toSq };
    if (uci[4] && promoMap[uci[4]]) moveObj.promotion = promoMap[uci[4]];
    let san = uci;
    try {
      san = rt.makeSanAndPlay(testPos, moveObj);
    } catch {
      continue;
    }
    out.push({
      uci,
      san,
      weight: info.weight,
      percent: Math.round((info.weight / totalWeight) * 1000) / 10,
      learn: info.learn,
      bookName: info.bookName,
    });
  }

  return out.sort((a, b) => b.weight - a.weight);
}

/**
 * Queries a specific Polyglot `.bin` file for a FEN position and resolves legal SAN moves
 * without mutating the global `books.json` list.
 */
export async function queryPolyglotFile(
  filePath: string,
  fen: string
): Promise<PolyglotBookMove[]> {
  const trimmed = (filePath || '').trim();
  if (!trimmed || !fs.existsSync(trimmed)) return [];
  let stat: fs.Stats;
  try {
    stat = fs.statSync(trimmed);
  } catch {
    return [];
  }
  if (!stat.isFile() || stat.size < 16 || stat.size % 16 !== 0) return [];

  const hits = queryPolyglotBinRaw(trimmed, fen);
  if (hits.length === 0) return [];

  const bookName = path.basename(trimmed);
  const aggregated = new Map<string, { weight: number; learn: number; bookName: string }>();
  for (const h of hits) {
    const cur = aggregated.get(h.uci);
    if (!cur || h.weight > cur.weight) {
      aggregated.set(h.uci, {
        weight: (cur?.weight ?? 0) + h.weight,
        learn: h.learn,
        bookName,
      });
    }
  }

  return resolveAggregatedBookMoves(fen, aggregated);
}

export class PolyglotBookManager {
  private readonly configPath: string;
  private books: PolyglotBookInfo[] = [];

  constructor(storageDir: string) {
    fs.mkdirSync(storageDir, { recursive: true });
    this.configPath = path.join(storageDir, 'books.json');
    this.loadBooks();
  }

  private loadBooks(): void {
    if (!fs.existsSync(this.configPath)) {
      this.books = [];
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf-8')) as PolyglotBookInfo[];
      this.books = Array.isArray(parsed)
        ? parsed.filter((b) => Boolean(b.filePath && fs.existsSync(b.filePath)))
        : [];
    } catch {
      this.books = [];
    }
  }

  private saveBooks(): void {
    const tmp = `${this.configPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.books, null, 2), 'utf-8');
    fs.renameSync(tmp, this.configPath);
  }

  listBooks(): PolyglotBookInfo[] {
    return this.books;
  }

  addBook(filePath: string): { ok: boolean; book?: PolyglotBookInfo; error?: string } {
    if (!fs.existsSync(filePath)) {
      return { ok: false, error: 'Book file not found.' };
    }
    const existing = this.books.find((b) => b.filePath.toLowerCase() === filePath.toLowerCase());
    if (existing) {
      return { ok: true, book: existing };
    }

    const stat = fs.statSync(filePath);
    const entryCount = Math.floor(stat.size / 16);
    if (entryCount === 0 || stat.size % 16 !== 0) {
      return { ok: false, error: 'Invalid Polyglot .bin book format (size must be a multiple of 16 bytes).' };
    }

    const book: PolyglotBookInfo = {
      id: `book_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: path.basename(filePath),
      filePath,
      entryCount,
      sizeBytes: stat.size,
      addedAt: Date.now(),
    };
    this.books.push(book);
    this.saveBooks();
    return { ok: true, book };
  }

  removeBook(bookId: string): PolyglotBookInfo[] {
    this.books = this.books.filter((b) => b.id !== bookId);
    this.saveBooks();
    return this.books;
  }

  async queryFile(filePath: string, fen: string): Promise<PolyglotBookMove[]> {
    return queryPolyglotFile(filePath, fen);
  }

  async queryPosition(fen: string): Promise<PolyglotBookMove[]> {
    if (this.books.length === 0) return [];

    const aggregated = new Map<string, { weight: number; learn: number; bookName: string }>();

    for (const book of this.books) {
      const hits = queryPolyglotBinRaw(book.filePath, fen);
      for (const h of hits) {
        const cur = aggregated.get(h.uci);
        if (!cur || h.weight > cur.weight) {
          aggregated.set(h.uci, {
            weight: (cur?.weight ?? 0) + h.weight,
            learn: h.learn,
            bookName: book.name,
          });
        }
      }
    }

    return resolveAggregatedBookMoves(fen, aggregated);
  }
}
