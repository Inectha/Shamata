import * as fs from 'fs';
import * as zlib from 'zlib';
import type { IndexedCompactGame } from './pgnFastIndexer';

const SHDB_MAGIC = Buffer.from('SHDB', 'ascii');
const SHDB_VERSION = 2;
const SHDB_VERSION_V3 = 3;

class BinaryWriter {
  private chunks: Buffer[] = [];
  private totalLen = 0;

  writeBuffer(buf: Buffer): void {
    this.chunks.push(buf);
    this.totalLen += buf.length;
  }

  writeUInt8(val: number): void {
    const b = Buffer.allocUnsafe(1);
    b.writeUInt8(val & 0xff, 0);
    this.writeBuffer(b);
  }

  writeUInt16(val: number): void {
    const b = Buffer.allocUnsafe(2);
    b.writeUInt16LE(Math.max(0, Math.min(0xffff, val)), 0);
    this.writeBuffer(b);
  }

  writeUInt32(val: number): void {
    const b = Buffer.allocUnsafe(4);
    b.writeUInt32LE(val >>> 0, 0);
    this.writeBuffer(b);
  }

  writeDouble(val: number): void {
    const b = Buffer.allocUnsafe(8);
    b.writeDoubleLE(val, 0);
    this.writeBuffer(b);
  }

  writeUtf8(str: string): void {
    const data = Buffer.from(str, 'utf-8');
    this.writeUInt32(data.length);
    if (data.length > 0) this.writeBuffer(data);
  }

  writeDoubleArray(nums: number[]): void {
    this.writeUInt32(nums.length);
    if (nums.length === 0) return;
    const b = Buffer.allocUnsafe(nums.length * 8);
    for (let i = 0; i < nums.length; i++) {
      b.writeDoubleLE(nums[i], i * 8);
    }
    this.writeBuffer(b);
  }

  toBuffer(): Buffer {
    return Buffer.concat(this.chunks, this.totalLen);
  }
}

class BinaryReader {
  private offset = 0;

  constructor(private readonly buf: Buffer) {}

  readUInt8(): number {
    const v = this.buf.readUInt8(this.offset);
    this.offset += 1;
    return v;
  }

  readUInt16(): number {
    const v = this.buf.readUInt16LE(this.offset);
    this.offset += 2;
    return v;
  }

  readUInt32(): number {
    const v = this.buf.readUInt32LE(this.offset);
    this.offset += 4;
    return v;
  }

  readDouble(): number {
    const v = this.buf.readDoubleLE(this.offset);
    this.offset += 8;
    return v;
  }

  readUtf8(): string {
    const len = this.readUInt32();
    if (len === 0) return '';
    const s = this.buf.toString('utf-8', this.offset, this.offset + len);
    this.offset += len;
    return s;
  }

  readDoubleArray(): number[] {
    const len = this.readUInt32();
    const arr = new Array<number>(len);
    for (let i = 0; i < len; i++) {
      arr[i] = this.buf.readDoubleLE(this.offset);
      this.offset += 8;
    }
    return arr;
  }
}

/**
 * Encodes indexed games into Shamata's compact string-interned SHDB v2 binary container.
 * Eliminates JSON serialization overhead and stores 53-bit position/pawn hashes as raw IEEE-754 doubles.
 */
export function encodeShdbBinary(games: IndexedCompactGame[]): Buffer {
  const stringMap = new Map<string, number>();
  const stringPool: string[] = ['']; // index 0 = empty / undefined

  const intern = (s?: string): number => {
    if (!s) return 0;
    const existing = stringMap.get(s);
    if (existing !== undefined) return existing;
    const idx = stringPool.length;
    stringPool.push(s);
    stringMap.set(s, idx);
    return idx;
  };

  // Pre-build game body while populating string pool
  const body = new BinaryWriter();
  for (let i = 0; i < games.length; i++) {
    const g = games[i];
    body.writeUInt32(intern(g.id));
    body.writeUInt32(intern(g.sourceId));
    body.writeUInt32(intern(g.sourceName));
    body.writeUInt32(intern(g.white));
    body.writeUInt32(intern(g.black));
    body.writeUInt32(intern(g.whiteElo));
    body.writeUInt32(intern(g.blackElo));
    body.writeUInt32(intern(g.result));
    body.writeUInt32(intern(g.date));
    body.writeUInt32(intern(g.event));
    body.writeUInt32(intern(g.site));
    body.writeUInt32(intern(g.round));
    body.writeUInt32(intern(g.eco));
    body.writeUInt32(intern(g.opening));
    body.writeUInt16(g.plyCount);
    body.writeUInt8(g.hasAnnotations ? 1 : 0);
    body.writeUInt32(g.materialFlags ?? 0);
    body.writeUtf8(g.movesPreview || '');
    body.writeUtf8(g.pgn || '');
    body.writeUtf8(g.sansLine || '');
    body.writeDoubleArray(g.posHashes || []);
    body.writeDoubleArray(g.pawnHashes || []);
  }

  const out = new BinaryWriter();
  out.writeBuffer(SHDB_MAGIC);
  out.writeUInt32(SHDB_VERSION);
  out.writeUInt32(games.length);
  out.writeUInt32(stringPool.length);
  for (let i = 0; i < stringPool.length; i++) {
    out.writeUtf8(stringPool[i]);
  }
  out.writeBuffer(body.toBuffer());
  return out.toBuffer();
}

export function encodeShdbCompressed(games: IndexedCompactGame[]): Buffer {
  const binary = encodeShdbBinary(games);
  return zlib.gzipSync(binary, { level: 2 });
}

export function decodeShdbBinary(buf: Buffer): IndexedCompactGame[] {
  if (buf.length < 16 || !buf.subarray(0, 4).equals(SHDB_MAGIC)) {
    throw new Error('Invalid SHDB binary header');
  }
  const reader = new BinaryReader(buf);
  reader.readUInt32(); // skip magic
  const version = reader.readUInt32();
  if (version !== SHDB_VERSION) {
    throw new Error(`Unsupported SHDB version: ${version}`);
  }
  const gameCount = reader.readUInt32();
  const poolSize = reader.readUInt32();
  const pool = new Array<string>(poolSize);
  for (let i = 0; i < poolSize; i++) {
    pool[i] = reader.readUtf8();
  }

  const opt = (idx: number): string | undefined => (idx > 0 ? pool[idx] : undefined);
  const req = (idx: number, fallback = ''): string => (idx > 0 ? pool[idx] : fallback);

  const games = new Array<IndexedCompactGame>(gameCount);
  for (let i = 0; i < gameCount; i++) {
    const id = req(reader.readUInt32());
    const sourceId = req(reader.readUInt32());
    const sourceName = req(reader.readUInt32());
    const white = req(reader.readUInt32(), 'White');
    const black = req(reader.readUInt32(), 'Black');
    const whiteElo = opt(reader.readUInt32());
    const blackElo = opt(reader.readUInt32());
    const result = req(reader.readUInt32(), '*');
    const date = opt(reader.readUInt32());
    const event = opt(reader.readUInt32());
    const site = opt(reader.readUInt32());
    const round = opt(reader.readUInt32());
    const eco = opt(reader.readUInt32());
    const opening = opt(reader.readUInt32());
    const plyCount = reader.readUInt16();
    const flags = reader.readUInt8();
    const materialFlags = reader.readUInt32();
    const movesPreview = reader.readUtf8();
    const pgn = reader.readUtf8();
    const sansLine = reader.readUtf8();
    const posHashes = reader.readDoubleArray();
    const pawnHashes = reader.readDoubleArray();

    games[i] = {
      id,
      sourceId,
      sourceName,
      white,
      black,
      whiteElo,
      blackElo,
      result,
      date,
      event,
      site,
      round,
      eco,
      opening,
      plyCount,
      hasAnnotations: (flags & 1) !== 0,
      materialFlags,
      movesPreview,
      pgn,
      sansLine,
      posHashes,
      pawnHashes,
    };
  }
  return games;
}

/**
 * Reads a raw UTF-8 blob slice from an SHDB v3 container on disk in O(1).
 */
export function readShdbV3BlobText(blobPath: string, offset: number, length: number): string {
  if (!blobPath || length <= 0 || !fs.existsSync(blobPath)) return '';
  const fd = fs.openSync(blobPath, 'r');
  try {
    const buf = Buffer.allocUnsafe(length);
    const bytesRead = fs.readSync(fd, buf, 0, length, offset);
    return buf.toString('utf-8', 0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Writes an SHDB v3 random-access on-disk paged container atomically.
 * Header + StringPool + Game Metadata & Hashes sit up front; raw UTF-8 PGN & SAN blobs live at the tail
 * so subsequent startups never need to allocate gigabytes of PGN/SAN strings into V8 RAM.
 */
export function writeShdbV3File(filePath: string, games: IndexedCompactGame[]): void {
  const stringMap = new Map<string, number>();
  const stringPool: string[] = [''];

  const intern = (s?: string): number => {
    if (!s) return 0;
    const existing = stringMap.get(s);
    if (existing !== undefined) return existing;
    const idx = stringPool.length;
    stringPool.push(s);
    stringMap.set(s, idx);
    return idx;
  };

  const metaWriter = new BinaryWriter();
  const blobWriter = new BinaryWriter();
  let relBlobCursor = 0;

  for (let i = 0; i < games.length; i++) {
    const g = games[i];
    const pgnBuf = Buffer.from(g.pgn || '', 'utf-8');
    const sansBuf = Buffer.from(g.sansLine || '', 'utf-8');
    const relPgnOffset = relBlobCursor;
    if (pgnBuf.length > 0) {
      blobWriter.writeBuffer(pgnBuf);
      relBlobCursor += pgnBuf.length;
    }
    const relSansOffset = relBlobCursor;
    if (sansBuf.length > 0) {
      blobWriter.writeBuffer(sansBuf);
      relBlobCursor += sansBuf.length;
    }

    metaWriter.writeUInt32(intern(g.id));
    metaWriter.writeUInt32(intern(g.sourceId));
    metaWriter.writeUInt32(intern(g.sourceName));
    metaWriter.writeUInt32(intern(g.white));
    metaWriter.writeUInt32(intern(g.black));
    metaWriter.writeUInt32(intern(g.whiteElo));
    metaWriter.writeUInt32(intern(g.blackElo));
    metaWriter.writeUInt32(intern(g.result));
    metaWriter.writeUInt32(intern(g.date));
    metaWriter.writeUInt32(intern(g.event));
    metaWriter.writeUInt32(intern(g.site));
    metaWriter.writeUInt32(intern(g.round));
    metaWriter.writeUInt32(intern(g.eco));
    metaWriter.writeUInt32(intern(g.opening));
    metaWriter.writeUInt16(g.plyCount);
    metaWriter.writeUInt8(g.hasAnnotations ? 1 : 0);
    metaWriter.writeUInt32(g.materialFlags ?? 0);
    metaWriter.writeDouble(relPgnOffset);
    metaWriter.writeUInt32(pgnBuf.length);
    metaWriter.writeDouble(relSansOffset);
    metaWriter.writeUInt32(sansBuf.length);
    metaWriter.writeUtf8(g.movesPreview || '');
    metaWriter.writeDoubleArray(g.posHashes || []);
    metaWriter.writeDoubleArray(g.pawnHashes || []);
  }

  const poolWriter = new BinaryWriter();
  for (let i = 0; i < stringPool.length; i++) {
    poolWriter.writeUtf8(stringPool[i]);
  }
  const poolBuf = poolWriter.toBuffer();
  const metaBuf = metaWriter.toBuffer();
  const blobBuf = blobWriter.toBuffer();

  // Header is 24 bytes: magic(4) + version(4) + gameCount(4) + blobStartOffset(8) + poolSize(4)
  const blobStartOffset = 24 + poolBuf.length + metaBuf.length;
  const header = new BinaryWriter();
  header.writeBuffer(SHDB_MAGIC);
  header.writeUInt32(SHDB_VERSION_V3);
  header.writeUInt32(games.length);
  header.writeDouble(blobStartOffset);
  header.writeUInt32(stringPool.length);

  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.v3.tmp`;
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeSync(fd, header.toBuffer());
    if (poolBuf.length > 0) fs.writeSync(fd, poolBuf);
    if (metaBuf.length > 0) fs.writeSync(fd, metaBuf);
    if (blobBuf.length > 0) fs.writeSync(fd, blobBuf);
  } finally {
    fs.closeSync(fd);
  }
  try {
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      fs.rmSync(tmpPath, { force: true });
    } catch {
      // ignore cleanup
    }
    throw err;
  }
}

function parseShdbV3MetaFromBuffer(
  metaBuf: Buffer,
  blobPath?: string
): IndexedCompactGame[] {
  const reader = new BinaryReader(metaBuf);
  reader.readUInt32(); // skip magic
  const version = reader.readUInt32();
  if (version !== SHDB_VERSION_V3) {
    throw new Error(`Unsupported SHDB v3 version: ${version}`);
  }
  const gameCount = reader.readUInt32();
  const blobStartOffset = reader.readDouble();
  const poolSize = reader.readUInt32();
  const pool = new Array<string>(poolSize);
  for (let i = 0; i < poolSize; i++) {
    pool[i] = reader.readUtf8();
  }

  const opt = (idx: number): string | undefined => (idx > 0 ? pool[idx] : undefined);
  const req = (idx: number, fallback = ''): string => (idx > 0 ? pool[idx] : fallback);

  const games = new Array<IndexedCompactGame>(gameCount);
  for (let i = 0; i < gameCount; i++) {
    const id = req(reader.readUInt32());
    const sourceId = req(reader.readUInt32());
    const sourceName = req(reader.readUInt32());
    const white = req(reader.readUInt32(), 'White');
    const black = req(reader.readUInt32(), 'Black');
    const whiteElo = opt(reader.readUInt32());
    const blackElo = opt(reader.readUInt32());
    const result = req(reader.readUInt32(), '*');
    const date = opt(reader.readUInt32());
    const event = opt(reader.readUInt32());
    const site = opt(reader.readUInt32());
    const round = opt(reader.readUInt32());
    const eco = opt(reader.readUInt32());
    const opening = opt(reader.readUInt32());
    const plyCount = reader.readUInt16();
    const flags = reader.readUInt8();
    const materialFlags = reader.readUInt32();
    const relPgnOffset = reader.readDouble();
    const pgnLen = reader.readUInt32();
    const relSansOffset = reader.readDouble();
    const sansLen = reader.readUInt32();
    const movesPreview = reader.readUtf8();
    const posHashes = reader.readDoubleArray();
    const pawnHashes = reader.readDoubleArray();

    games[i] = {
      id,
      sourceId,
      sourceName,
      white,
      black,
      whiteElo,
      blackElo,
      result,
      date,
      event,
      site,
      round,
      eco,
      opening,
      plyCount,
      hasAnnotations: (flags & 1) !== 0,
      materialFlags,
      movesPreview,
      pgn: blobPath
        ? ''
        : metaBuf.toString(
            'utf-8',
            blobStartOffset + relPgnOffset,
            blobStartOffset + relPgnOffset + pgnLen
          ),
      sansLine: blobPath
        ? ''
        : metaBuf.toString(
            'utf-8',
            blobStartOffset + relSansOffset,
            blobStartOffset + relSansOffset + sansLen
          ),
      posHashes,
      pawnHashes,
      blobPath,
      pgnOffset: blobStartOffset + relPgnOffset,
      pgnLen,
      sansOffset: blobStartOffset + relSansOffset,
      sansLen,
    };
  }
  return games;
}

/**
 * Loads ONLY header + metadata + position hashes from an SHDB v3 file on disk.
 * Never loads the concatenated PGN / SAN blob tail into RAM!
 */
export async function loadShdbV3Metadata(filePath: string): Promise<IndexedCompactGame[]> {
  const fh = await fs.promises.open(filePath, 'r');
  try {
    const hdr = Buffer.allocUnsafe(24);
    await fh.read(hdr, 0, 24, 0);
    if (!hdr.subarray(0, 4).equals(SHDB_MAGIC)) {
      throw new Error('Invalid SHDB file');
    }
    const version = hdr.readUInt32LE(4);
    if (version !== SHDB_VERSION_V3) {
      await fh.close();
      const full = await fs.promises.readFile(filePath);
      return decodeDatabaseCacheBuffer(full);
    }
    const blobStartOffset = hdr.readDoubleLE(12);
    const metaBuf = Buffer.allocUnsafe(blobStartOffset);
    await fh.read(metaBuf, 0, blobStartOffset, 0);
    return parseShdbV3MetaFromBuffer(metaBuf, filePath);
  } finally {
    await fh.close();
  }
}

/**
 * Decodes either a gzipped/raw SHDB v2 binary cache, SHDB v3 buffer, OR a legacy v1 JSON.gz cache transparently.
 */
export function decodeDatabaseCacheBuffer(rawOrGzipped: Buffer): IndexedCompactGame[] {
  const isGzip = rawOrGzipped.length >= 2 && rawOrGzipped[0] === 0x1f && rawOrGzipped[1] === 0x8b;
  const payload = isGzip ? zlib.gunzipSync(rawOrGzipped) : rawOrGzipped;
  if (payload.length >= 8 && payload.subarray(0, 4).equals(SHDB_MAGIC)) {
    const ver = payload.readUInt32LE(4);
    if (ver === SHDB_VERSION_V3) {
      return parseShdbV3MetaFromBuffer(payload);
    }
    return decodeShdbBinary(payload);
  }
  const parsed = JSON.parse(payload.toString('utf-8')) as IndexedCompactGame[];
  return Array.isArray(parsed) ? parsed : [];
}
