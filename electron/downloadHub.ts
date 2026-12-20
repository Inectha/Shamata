import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import * as zlib from 'zlib';
import type { PersistentDatabaseEngine } from './databaseEngine';
import type { PolyglotBookManager } from './polyglotBook';
import { prettifyEngineName, probeUciEngine, type DiscoveredEngine } from './uciManager';

export interface PgnMentorEntry {
  id: string;
  title: string;
  description: string;
  sizeLabel: string;
  url: string;
  section: 'players' | 'openings' | 'tournaments';
}

export interface HubCatalog {
  twicIssues: Array<{
    issue: number;
    title: string;
    dateHint: string;
    url: string;
    isFallback?: boolean;
  }>;
  broadcasts: Array<{ id: string; name: string; slug: string; url: string }>;
  classicCollections: Array<{
    id: string;
    title: string;
    description: string;
    sizeLabel: string;
    url: string;
  }>;
  pgnMentorPlayers?: PgnMentorEntry[];
  pgnMentorOpenings?: PgnMentorEntry[];
  pgnMentorTournaments?: PgnMentorEntry[];
  pgnMentorIsFallback?: boolean;
  booksSource?: 'github' | 'fallback';
  books: Array<{
    id: string;
    name: string;
    description: string;
    sizeLabel: string;
    url: string;
    fileName: string;
    category: 'gm-theory' | 'tournament' | 'club' | 'variety';
  }>;
  engines: Array<{
    id: string;
    name: string;
    description: string;
    repo: string;
    homepage: string;
    assetKeyword: string;
    cpuHint?: string;
    style?: 'nnue' | 'gpu-neural' | 'classical';
    cpuArch?: 'avx2' | 'x86-64' | 'gpu';
    requiresWeights?: boolean;
    aliases?: string[];
  }>;
}

export interface HubManifestEntry {
  id: string;
  kind: 'pgn' | 'book' | 'engine' | 'syzygy';
  title: string;
  url?: string;
  filePath?: string;
  versionTag?: string;
  sizeBytes?: number;
  installedAt: number;
}

export interface HubStorageStatus {
  rootDir: string;
  totalBytes: number;
  entries: HubManifestEntry[];
}

export interface ZipExtractedFile {
  fileName: string;
  data: Buffer;
}

/**
 * Pure-Node ZIP extractor reading Central Directory headers so GitHub Release & TWIC archives
 * unpack reliably with zero external tools or native dependencies.
 */
export function extractZipEntries(zipBuf: Buffer): ZipExtractedFile[] {
  const EOCD_SIG = 0x06054b50;
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBuf.length - 65557);
  for (let i = zipBuf.length - 22; i >= minOffset; i--) {
    if (zipBuf.readUInt32LE(i) === EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP archive (EOCD signature not found)');
  }

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);
  const entries: ZipExtractedFile[] = [];

  let cursor = cdOffset;
  const CD_SIG = 0x02014b50;
  const LFH_SIG = 0x04034b50;

  for (let idx = 0; idx < totalEntries && cursor + 46 <= zipBuf.length; idx++) {
    if (zipBuf.readUInt32LE(cursor) !== CD_SIG) break;

    const method = zipBuf.readUInt16LE(cursor + 10);
    const compSize = zipBuf.readUInt32LE(cursor + 20);
    const nameLen = zipBuf.readUInt16LE(cursor + 28);
    const extraLen = zipBuf.readUInt16LE(cursor + 30);
    const commentLen = zipBuf.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(cursor + 42);

    const fileName = zipBuf.toString('utf-8', cursor + 46, cursor + 46 + nameLen);
    cursor += 46 + nameLen + extraLen + commentLen;

    if (fileName.endsWith('/')) continue;
    if (localHeaderOffset + 30 > zipBuf.length) continue;
    if (zipBuf.readUInt32LE(localHeaderOffset) !== LFH_SIG) continue;

    const lfhNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const lfhExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const compData = zipBuf.subarray(dataStart, dataStart + compSize);

    let rawData: Buffer;
    if (method === 0) {
      rawData = Buffer.from(compData);
    } else if (method === 8) {
      rawData = zlib.inflateRawSync(compData);
    } else {
      continue;
    }

    entries.push({ fileName, data: rawData });
  }

  return entries;
}

const HUB_USER_AGENT = 'Shamata-Chess-Studio/1.0 (+https://github.com)';

const activeHubControllers = new Map<string, AbortController>();

export function registerHubController(itemId: string): AbortController {
  const existing = activeHubControllers.get(itemId);
  if (existing) {
    existing.abort();
  }
  const controller = new AbortController();
  activeHubControllers.set(itemId, controller);
  return controller;
}

export function clearHubController(itemId: string, controller: AbortController): void {
  if (activeHubControllers.get(itemId) === controller) {
    activeHubControllers.delete(itemId);
  }
}

export function cancelHubDownload(itemId?: string): boolean {
  if (itemId) {
    const ctrl = activeHubControllers.get(itemId);
    if (!ctrl) return false;
    ctrl.abort();
    activeHubControllers.delete(itemId);
    return true;
  }
  if (activeHubControllers.size === 0) return false;
  for (const ctrl of activeHubControllers.values()) {
    ctrl.abort();
  }
  activeHubControllers.clear();
  return true;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function resolveSafeZipPath(baseDir: string, entryFileName: string): string | null {
  const normalizedInput = entryFileName.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalizedInput) return null;
  if (/^[a-zA-Z]:/.test(normalizedInput)) return null;
  const parts = normalizedInput.split('/');
  if (parts.some((p) => p === '..')) return null;

  const resolvedBase = path.resolve(baseDir);
  const resolvedDest = path.resolve(resolvedBase, ...parts);
  if (!resolvedDest.startsWith(resolvedBase + path.sep)) return null;
  return resolvedDest;
}

export function selectEngineExecutable(
  exePaths: string[],
  engineName: string,
  assetKeyword: string,
  aliases: string[] = []
): string | undefined {
  if (exePaths.length === 0) return undefined;
  const helperRe = /(unins|setup|install|update|crash|helper|vcredist|bench)/i;
  const candidates = exePaths.filter((p) => !helperRe.test(path.basename(p)));
  const pool = candidates.length > 0 ? candidates : exePaths;

  const tokens = [
    ...aliases,
    assetKeyword,
    ...engineName
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3 && t !== 'latest' && t !== 'open' && t !== 'source' && t !== 'nnue' && t !== 'uci' && t !== 'chess'),
  ]
    .map((t) => t.toLowerCase().trim())
    .filter(Boolean);

  for (const tok of tokens) {
    const match = pool.find((p) => path.basename(p).toLowerCase().includes(tok));
    if (match) return match;
  }

  return pool[0];
}

export async function fetchBufferWithTimeout(
  url: string,
  timeoutMs = 45000,
  options?: {
    signal?: AbortSignal;
    onBytes?: (received: number, total: number | null) => void;
    fetchImpl?: typeof fetch;
  }
): Promise<Buffer> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (options?.signal) {
    if (options.signal.aborted) {
      clearTimeout(timer);
      const err = new Error('Download cancelled');
      err.name = 'AbortError';
      throw err;
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const res = await fetchFn(url, {
      headers: { 'User-Agent': HUB_USER_AGENT },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} (${url})`);
    }

    const totalHeader = res.headers?.get?.('content-length');
    const totalBytes = totalHeader && /^\d+$/.test(totalHeader) ? Number(totalHeader) : null;

    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      let lastReported = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          if (options?.onBytes && (received - lastReported >= 64 * 1024 || (totalBytes && received >= totalBytes))) {
            lastReported = received;
            options.onBytes(received, totalBytes);
          }
        }
      }
      if (options?.onBytes && received !== lastReported) {
        options.onBytes(received, totalBytes);
      }
      return Buffer.concat(chunks.map((c) => Buffer.from(c)));
    }

    const arr = await res.arrayBuffer();
    const buf = Buffer.from(arr);
    options?.onBytes?.(buf.length, totalBytes ?? buf.length);
    return buf;
  } catch (err) {
    if (controller.signal.aborted) {
      const abortErr = new Error(timedOut ? `Download timed out (${url})` : 'Download cancelled');
      abortErr.name = timedOut ? 'TimeoutError' : 'AbortError';
      throw abortErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

let hubStorageRootOverride: string | null = null;

export function setHubStorageRootOverride(dir: string | null): void {
  hubStorageRootOverride = dir ? path.resolve(dir) : null;
}

export function getHubStorageRoot(): string {
  const dir = hubStorageRootOverride ?? path.join(os.homedir(), '.shamata-downloads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getHubManifestPath(): string {
  return path.join(getHubStorageRoot(), 'hub-manifest.json');
}

export function loadHubManifest(): HubManifestEntry[] {
  try {
    const p = getHubManifestPath();
    if (!fs.existsSync(p)) return [];
    const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as HubManifestEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveHubManifest(entries: HubManifestEntry[]): void {
  try {
    fs.writeFileSync(getHubManifestPath(), JSON.stringify(entries, null, 2), 'utf-8');
  } catch {
    // non-fatal
  }
}

export function upsertHubManifestEntry(entry: HubManifestEntry): HubManifestEntry[] {
  const current = loadHubManifest().filter((e) => e.id !== entry.id);
  const next = [entry, ...current];
  saveHubManifest(next);
  return next;
}

function getPathSizeBytes(targetPath: string): number {
  try {
    const stat = fs.statSync(targetPath);
    if (stat.isFile()) return stat.size;
    if (stat.isDirectory()) {
      let total = 0;
      for (const name of fs.readdirSync(targetPath)) {
        total += getPathSizeBytes(path.join(targetPath, name));
      }
      return total;
    }
  } catch {
    // ignore missing
  }
  return 0;
}

export function getHubStorageStatus(): HubStorageStatus {
  const rootDir = getHubStorageRoot();
  const entries = loadHubManifest();
  const totalBytes = getPathSizeBytes(rootDir);
  return { rootDir, totalBytes, entries };
}

export function removeHubItem(id: string): { ok: boolean; status: HubStorageStatus; error?: string } {
  const rootDir = path.resolve(getHubStorageRoot());
  const entries = loadHubManifest();
  const target = entries.find((e) => e.id === id);
  if (target?.filePath) {
    const resolved = path.resolve(target.filePath);
    if (resolved.startsWith(rootDir + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.rmSync(resolved, { recursive: true, force: true });
      } catch (err) {
        return {
          ok: false,
          status: getHubStorageStatus(),
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  }
  saveHubManifest(entries.filter((e) => e.id !== id));
  return { ok: true, status: getHubStorageStatus() };
}

export function computeFallbackTwicIssues(
  now: Date = new Date(),
  count = 6
): HubCatalog['twicIssues'] {
  const anchorIssue = 1585;
  const anchorMs = Date.UTC(2025, 2, 24); // 2025-03-24
  const weeksDiff = Math.max(0, Math.floor((now.getTime() - anchorMs) / (7 * 86400 * 1000)));
  const latestEst = anchorIssue + weeksDiff;
  const issues: HubCatalog['twicIssues'] = [];
  for (let i = 0; i < count; i++) {
    const num = latestEst - i;
    issues.push({
      issue: num,
      title: `This Week in Chess #${num} (PGN)`,
      dateHint: 'Offline fallback estimate',
      url: `https://theweekinchess.com/zips/twic${num}g.zip`,
      isFallback: true,
    });
  }
  return issues;
}

export const CURATED_CLASSIC_COLLECTIONS: HubCatalog['classicCollections'] = [
  {
    id: 'pgn_carlsen',
    title: 'Magnus Carlsen — Complete Games',
    description: 'Comprehensive historical PGN archive of Magnus Carlsen via PGN Mentor.',
    sizeLabel: '1.8 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Carlsen.zip',
  },
  {
    id: 'pgn_kasparov',
    title: 'Garry Kasparov — Complete Games',
    description: 'Classic grandmaster games of the 13th World Champion via PGN Mentor.',
    sizeLabel: '0.4 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Kasparov.zip',
  },
  {
    id: 'pgn_fischer',
    title: 'Bobby Fischer — Complete Games',
    description: 'Complete tournament & match games of Bobby Fischer via PGN Mentor.',
    sizeLabel: '0.2 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Fischer.zip',
  },
  {
    id: 'pgn_tal',
    title: 'Mikhail Tal — Complete Games',
    description: 'Classic attacking masterpieces of the Magician from Riga via PGN Mentor.',
    sizeLabel: '0.4 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Tal.zip',
  },
  {
    id: 'pgn_anand',
    title: 'Viswanathan Anand — Complete Games',
    description: 'Complete tournament & World Championship archive of the 15th World Champion.',
    sizeLabel: '0.9 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Anand.zip',
  },
  {
    id: 'pgn_nakamura',
    title: 'Hikaru Nakamura — Complete Games',
    description: 'Rich modern repertoire & sharp practical games from Hikaru Nakamura.',
    sizeLabel: '2.5 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Nakamura.zip',
  },
  {
    id: 'pgn_caruana',
    title: 'Fabiano Caruana — Complete Games',
    description: 'Deep theoretical preparation and elite classical games of Fabiano Caruana.',
    sizeLabel: '1.6 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Caruana.zip',
  },
  {
    id: 'pgn_ding',
    title: 'Ding Liren — Complete Games',
    description: 'Classical & World Championship games of the 17th World Champion.',
    sizeLabel: '0.5 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Ding.zip',
  },
  {
    id: 'pgn_firouzja',
    title: 'Alireza Firouzja — Complete Games',
    description: 'Dynamic modern attacking games from Alireza Firouzja via PGN Mentor.',
    sizeLabel: '1.2 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Firouzja.zip',
  },
  {
    id: 'pgn_karpov',
    title: 'Anatoly Karpov — Complete Games',
    description: 'Positional prophylaxis & endgame masterclasses of the 12th World Champion.',
    sizeLabel: '0.7 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Karpov.zip',
  },
  {
    id: 'pgn_polgar',
    title: 'Judit Polgar — Complete Games',
    description: 'Aggressive tactical games by the strongest female player in history.',
    sizeLabel: '0.4 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/PolgarJ.zip',
  },
  {
    id: 'pgn_botvinnik',
    title: 'Mikhail Botvinnik — Complete Games',
    description: 'Strategic deep-preparation games of the Patriarch of the Soviet Chess School.',
    sizeLabel: '0.2 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Botvinnik.zip',
  },
  {
    id: 'pgn_alekhine',
    title: 'Alexander Alekhine — Complete Games',
    description: 'Iconic combinational attacks of the 4th World Chess Champion.',
    sizeLabel: '0.3 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Alekhine.zip',
  },
  {
    id: 'pgn_capablanca',
    title: 'Jose Raul Capablanca — Complete Games',
    description: 'Crystal-clear positional play and endgames by the 3rd World Champion.',
    sizeLabel: '0.1 MB (ZIP)',
    url: 'https://www.pgnmentor.com/players/Capablanca.zip',
  },
];

export const CURATED_FREE_BOOKS: HubCatalog['books'] = [
  {
    id: 'book_gm2001',
    name: 'GM2001 Polyglot Book (2530+ Elo)',
    description: 'High-quality 2530+ GM repertoire book (~30,400 positions) by Oliver Deville.',
    sizeLabel: '0.5 MB (.bin)',
    url: 'https://raw.githubusercontent.com/michaeldv/donna_opening_books/master/gm2001.bin',
    fileName: 'gm2001.bin',
    category: 'gm-theory',
  },
  {
    id: 'book_performance',
    name: 'Performance.bin (CodeKiddy Collection)',
    description: 'Popular tournament polyglot book (~93,000 entries) ideal for analysis & engine matches.',
    sizeLabel: '0.9 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/Performance.zip',
    fileName: 'Performance.bin',
    category: 'tournament',
  },
  {
    id: 'book_komodo',
    name: 'Komodo Master Book (komodo.bin)',
    description: 'Deep 9.2 MB tournament Polyglot opening book for serious preparation & engine sparring.',
    sizeLabel: '9.2 MB (.bin)',
    url: 'https://raw.githubusercontent.com/michaeldv/donna_opening_books/master/komodo.bin',
    fileName: 'komodo.bin',
    category: 'tournament',
  },
  {
    id: 'book_rodent',
    name: 'Rodent Positional Book (rodent.bin)',
    description: 'Balanced 2.8 MB Polyglot repertoire with rich practical lines for human & engine play.',
    sizeLabel: '2.8 MB (.bin)',
    url: 'https://raw.githubusercontent.com/michaeldv/donna_opening_books/master/rodent.bin',
    fileName: 'rodent.bin',
    category: 'club',
  },
  {
    id: 'book_gm2600',
    name: 'GM2600 Super-Elite Book (gm2600.bin)',
    description: 'Compact 2600+ super-grandmaster opening theory book from the Polyglot collection.',
    sizeLabel: '0.2 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/gm2600.zip',
    fileName: 'gm2600.bin',
    category: 'gm-theory',
  },
  {
    id: 'book_codekiddy',
    name: 'CodeKiddy Master Book (codekiddy.bin)',
    description: 'Large ~9.8 MB master tournament opening book covering sharp modern mainlines.',
    sizeLabel: '9.8 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/codekiddy.zip',
    fileName: 'codekiddy.bin',
    category: 'tournament',
  },
  {
    id: 'book_elo2400',
    name: 'Elo 2400+ Practical Book (Elo2400.bin)',
    description: 'Broad club-to-master repertoire covering wide opening sidelines and gambits.',
    sizeLabel: '1.4 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/Elo2400.zip',
    fileName: 'Elo2400.bin',
    category: 'club',
  },
  {
    id: 'book_baron30',
    name: 'Baron 3.0 Tournament Book (baron30.bin)',
    description: 'Classic Dutch computer-chess tournament opening book by Richard Pijl.',
    sizeLabel: '1.8 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/baron30.zip',
    fileName: 'baron30.bin',
    category: 'tournament',
  },
  {
    id: 'book_komodo_variety',
    name: 'Komodo Variety Book (KomodoVariety.bin)',
    description: 'High-diversity Polyglot book designed to explore varied opening structures.',
    sizeLabel: '2.4 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/KomodoVariety.zip',
    fileName: 'KomodoVariety.bin',
    category: 'variety',
  },
  {
    id: 'book_uho_pohl',
    name: 'UHO Stefan Pohl Match Suite (uho-pohl.bin)',
    description: 'Unbiased Human Openings (UHO) suite widely used for engine testing & matches.',
    sizeLabel: 'ZIP (.bin)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/uho-pohl.zip',
    fileName: 'uho-pohl.bin',
    category: 'tournament',
  },
  {
    id: 'book_daring',
    name: 'Daring Gambit Book (Daring.bin)',
    description: 'Sharp, aggressive gambit lines and tactical imbalances for sparring & fun matches.',
    sizeLabel: 'ZIP (.bin)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/Daring.zip',
    fileName: 'Daring.bin',
    category: 'variety',
  },
  {
    id: 'book_maverick',
    name: 'Maverick Creative Book (Maverick.bin)',
    description: 'Offbeat and creative opening lines to avoid repetitive mainstream theory.',
    sizeLabel: 'ZIP (.bin)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/Maverick.zip',
    fileName: 'Maverick.bin',
    category: 'variety',
  },
  {
    id: 'book_rebel',
    name: 'Rebel Classic Book (Rebel.bin)',
    description: 'Classic tournament Polyglot book from Ed Schröder’s Rebel computer-chess project.',
    sizeLabel: 'ZIP (.bin)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/Rebel.zip',
    fileName: 'Rebel.bin',
    category: 'tournament',
  },
  {
    id: 'book_fruit',
    name: 'Fruit Tournament Book (fruit.bin)',
    description: 'Classic balanced Polyglot repertoire from Fabien Letouzey’s Fruit engine.',
    sizeLabel: 'ZIP (.bin)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/fruit.zip',
    fileName: 'fruit.bin',
    category: 'club',
  },
  {
    id: 'book_gavibook',
    name: 'GaviBook Master Repertoire (gavibook.bin)',
    description: 'Clean, solid tournament Polyglot book for classical and rapid preparation.',
    sizeLabel: 'ZIP (.bin)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/gavibook.zip',
    fileName: 'gavibook.bin',
    category: 'gm-theory',
  },
  {
    id: 'book_varied',
    name: 'Varied Polyglot Book (varied.bin)',
    description: 'Wide-spectrum opening book sampling diverse ECO codes for engine matches.',
    sizeLabel: 'ZIP (.bin)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/varied.zip',
    fileName: 'varied.bin',
    category: 'variety',
  },
];

export const CURATED_FREE_ENGINES: HubCatalog['engines'] = [
  {
    id: 'eng_stockfish',
    name: 'Stockfish (Latest Open-Source)',
    description: 'World #1 classical NNUE chess engine (official GitHub Release · CCRL ~3630+).',
    repo: 'official-stockfish/Stockfish',
    homepage: 'https://stockfishchess.org',
    assetKeyword: 'windows-x86-64',
    cpuHint: 'x86-64 / AVX2',
    style: 'nnue',
    cpuArch: 'avx2',
    aliases: ['stockfish'],
  },
  {
    id: 'eng_lc0',
    name: 'Leela Chess Zero (Lc0)',
    description: 'Deep neural-network engine inspired by AlphaZero (CCRL ~3580+ w/ GPU). Requires a separate .pb.gz weights file from lczero.org.',
    repo: 'LeelaChessZero/lc0',
    homepage: 'https://lczero.org',
    assetKeyword: 'windows',
    cpuHint: 'GPU / CPU',
    style: 'gpu-neural',
    cpuArch: 'gpu',
    requiresWeights: true,
    aliases: ['lc0', 'leela'],
  },
  {
    id: 'eng_obsidian',
    name: 'Obsidian (NNUE)',
    description: 'Ultra-strong open-source C++ NNUE engine with sharp tactical vision (CCRL ~3600+).',
    repo: 'gab8192/Obsidian',
    homepage: 'https://github.com/gab8192/Obsidian',
    assetKeyword: 'avx2',
    cpuHint: 'AVX2',
    style: 'nnue',
    cpuArch: 'avx2',
    aliases: ['obsidian'],
  },
  {
    id: 'eng_berserk',
    name: 'Berserk (NNUE)',
    description: 'Fast, clean open-source grandmaster-strength engine (CCRL ~3580+).',
    repo: 'jhonnold/berserk',
    homepage: 'https://github.com/jhonnold/berserk',
    assetKeyword: 'avx2',
    cpuHint: 'AVX2',
    style: 'nnue',
    cpuArch: 'avx2',
    aliases: ['berserk'],
  },
  {
    id: 'eng_rubichess',
    name: 'RubiChess (NNUE)',
    description: 'Veteran CCRL top-tier open-source NNUE engine by Andreas Matthies (CCRL ~3520+).',
    repo: 'Matthies/RubiChess',
    homepage: 'https://github.com/Matthies/RubiChess',
    assetKeyword: 'rubichess',
    cpuHint: 'x86-64',
    style: 'nnue',
    cpuArch: 'x86-64',
    aliases: ['rubichess'],
  },
  {
    id: 'eng_alexandria',
    name: 'Alexandria (NNUE)',
    description: 'Modern high-Elo bitboard NNUE engine with aggressive dynamic evaluation (CCRL ~3570+).',
    repo: 'PGG106/Alexandria',
    homepage: 'https://github.com/PGG106/Alexandria',
    assetKeyword: 'avx2',
    cpuHint: 'AVX2',
    style: 'nnue',
    cpuArch: 'avx2',
    aliases: ['alexandria'],
  },
  {
    id: 'eng_clover',
    name: 'Clover (NNUE)',
    description: 'Strong open-source C++ NNUE engine with clean search & endgame accuracy (CCRL ~3560+).',
    repo: 'lucametehau/CloverEngine',
    homepage: 'https://github.com/lucametehau/CloverEngine',
    assetKeyword: 'avx2',
    cpuHint: 'AVX2',
    style: 'nnue',
    cpuArch: 'avx2',
    aliases: ['clover'],
  },
  {
    id: 'eng_stormphrax',
    name: 'Stormphrax (NNUE)',
    description: 'High-strength UCI engine with NNUE trained from scratch (CCRL ~3570+).',
    repo: 'Ciekce/Stormphrax',
    homepage: 'https://github.com/Ciekce/Stormphrax',
    assetKeyword: 'avx2',
    cpuHint: 'AVX2',
    style: 'nnue',
    cpuArch: 'avx2',
    aliases: ['stormphrax'],
  },
  {
    id: 'eng_weiss',
    name: 'Weiss (UCI)',
    description: 'Lightweight, fast open-source UCI engine with Syzygy tablebase support (CCRL ~3420+).',
    repo: 'TerjeKir/weiss',
    homepage: 'https://github.com/TerjeKir/weiss',
    assetKeyword: 'windows',
    cpuHint: 'x86-64',
    style: 'classical',
    cpuArch: 'x86-64',
    aliases: ['weiss'],
  },
  {
    id: 'eng_viridithas',
    name: 'Viridithas (Rust NNUE)',
    description: 'Top-tier Rust NNUE chess engine with aggressive search & high CCRL rating (~3590+).',
    repo: 'cosmobobak/viridithas',
    homepage: 'https://github.com/cosmobobak/viridithas',
    assetKeyword: 'win-x86-64-v3',
    cpuHint: 'x86-64 AVX2',
    style: 'nnue',
    cpuArch: 'avx2',
    aliases: ['viridithas'],
  },
  {
    id: 'eng_seer',
    name: 'Seer (NNUE)',
    description: 'Original C++ NNUE engine with distinctive positional understanding (CCRL ~3530+).',
    repo: 'connormcmonigle/seer-nnue',
    homepage: 'https://github.com/connormcmonigle/seer-nnue',
    assetKeyword: 'avx2_popcnt',
    cpuHint: 'x86-64 AVX2',
    style: 'nnue',
    cpuArch: 'avx2',
    aliases: ['seer'],
  },
  {
    id: 'eng_akimbo',
    name: 'Akimbo (Rust NNUE)',
    description: 'Fast, clean open-source Rust NNUE engine (CCRL ~3450+).',
    repo: 'jw1912/akimbo',
    homepage: 'https://github.com/jw1912/akimbo',
    assetKeyword: 'avx2.exe',
    cpuHint: 'x86-64 AVX2',
    style: 'nnue',
    cpuArch: 'avx2',
    aliases: ['akimbo'],
  },
];

export function validateCustomGithubRepo(
  raw: string
): { ok: true; repo: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'GitHub repository cannot be empty (expected owner/repo).' };
  }
  const cleaned = trimmed
    .replace(/^https?:\/\/(?:www\.)?github\.com\//i, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '');

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Invalid GitHub repository format. Use owner/repo (e.g. official-stockfish/Stockfish).',
    };
  }
  const [owner, repo] = cleaned.split('/');
  if (
    !owner ||
    !repo ||
    owner === '.' ||
    repo === '.' ||
    owner === '..' ||
    repo === '..' ||
    owner.includes('..') ||
    repo.includes('..')
  ) {
    return {
      ok: false,
      error: 'Invalid GitHub repository path segments.',
    };
  }
  return { ok: true, repo: `${owner}/${repo}` };
}

export function validateCustomPgnUrl(
  raw: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a PGN or ZIP URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL. Enter a valid http:// or https:// URL.' };
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
  }
  return { ok: true, url: parsed.toString() };
}

export function deriveCustomPgnTitleFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./i, '') || 'custom';
    const rawSeg = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() || '')
      .replace(/\.(?:pgn|zip)$/i, '')
      .trim();
    const queryHint = parsed.search
      ? `_${parsed.search.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 16)}`
      : '';
    const stem = rawSeg || 'archive';
    return `${host}_${stem}${queryHint}`.replace(/^_+|_+$/g, '') || 'custom_pgn';
  } catch {
    return 'custom_pgn';
  }
}

function safeCodePoint(code: number): string {
  return Number.isFinite(code) && code >= 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
    ? String.fromCodePoint(code)
    : '';
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => safeCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => safeCodePoint(Number.parseInt(hex, 16)));
}

function formatPgnMentorStem(stem: string): string {
  return stem
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parsePgnMentorHtml(html: string): {
  players: PgnMentorEntry[];
  openings: PgnMentorEntry[];
  tournaments: PgnMentorEntry[];
} {
  const players: PgnMentorEntry[] = [];
  const openings: PgnMentorEntry[] = [];
  const tournaments: PgnMentorEntry[] = [];
  const seenUrls = new Set<string>();
  const seenIds = new Set<string>();

  const anchorRe = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>((?:(?!<a\b)[\s\S])*?)<\/a>/gi;
  let match: RegExpExecArray | null;

  while ((match = anchorRe.exec(html)) !== null) {
    const rawHref = (match[1] ?? '').trim();
    if (!rawHref) continue;

    let resolved: URL;
    try {
      resolved = new URL(rawHref, 'https://www.pgnmentor.com/');
    } catch {
      continue;
    }

    if (
      resolved.protocol !== 'https:' &&
      resolved.protocol !== 'http:'
    ) {
      continue;
    }
    if (!/(?:^|\.)pgnmentor\.com$/i.test(resolved.hostname)) {
      continue;
    }

    const pathMatch = resolved.pathname.match(
      /\/(players|openings|events|tournaments)\/([^/]+\.(zip|pgn))$/i
    );
    if (!pathMatch) continue;

    const rawSection = pathMatch[1].toLowerCase();
    let fileName = pathMatch[2];
    try {
      fileName = decodeURIComponent(pathMatch[2]);
    } catch {
      fileName = pathMatch[2];
    }
    const ext = pathMatch[3].toUpperCase();
    const section: PgnMentorEntry['section'] =
      rawSection === 'players'
        ? 'players'
        : rawSection === 'openings'
          ? 'openings'
          : 'tournaments';

    const resolvedUrl = resolved.toString();
    const urlKey = resolvedUrl.toLowerCase();
    if (seenUrls.has(urlKey)) continue;
    seenUrls.add(urlKey);

    const rawLinkText = decodeHtmlEntities((match[2] ?? '').replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();

    const fileStem = fileName.replace(/\.(?:zip|pgn)$/i, '');
    const isGenericText =
      !rawLinkText || /^(?:download|pgn|zip|file|games?)$/i.test(rawLinkText);
    const title = isGenericText ? formatPgnMentorStem(fileStem) || fileStem : rawLinkText;

    // Look ahead slightly for nearby size/game count hints
    const afterStart = match.index + match[0].length;
    const afterChunk = html.slice(afterStart, afterStart + 180);
    const boundedChunk = afterChunk.split(/<(?:a\b|\/tr\b|\/li\b|\/p\b|\/div\b)/i)[0] ?? '';
    const cleanAfter = decodeHtmlEntities(boundedChunk.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    const hintMatch = cleanAfter.match(
      /(\d[\d,]*\s+games?|\d+(?:\.\d+)?\s*(?:KB|MB|GB))/i
    );
    const sizeLabel = hintMatch ? `${hintMatch[1]} (${ext})` : ext;

    const sectionLabel =
      section === 'players'
        ? 'Player'
        : section === 'openings'
          ? 'Opening'
          : 'Tournament';

    const baseId = `pgnmentor_${section}_${fileStem.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    let entryId = baseId;
    let suffix = 2;
    while (seenIds.has(entryId)) {
      entryId = `${baseId}_${suffix++}`;
    }
    seenIds.add(entryId);

    const entry: PgnMentorEntry = {
      id: entryId,
      title,
      description: `PGN Mentor ${sectionLabel} archive (${fileName})`,
      sizeLabel,
      url: resolvedUrl,
      section,
    };

    if (section === 'players') players.push(entry);
    else if (section === 'openings') openings.push(entry);
    else tournaments.push(entry);
  }

  return { players, openings, tournaments };
}

export function inferPolyglotBookCategory(
  name: string
): 'gm-theory' | 'tournament' | 'club' | 'variety' {
  const lower = name.toLowerCase();
  if (/(?:gm\s*2\d{3}|gm2\d{3}|super|elite|gavibook|theory|2600|2700|2530)/.test(lower)) {
    return 'gm-theory';
  }
  if (/(?:variet|daring|gambit|maverick|offbeat|creative|sparring|fun|weird)/.test(lower)) {
    return 'variety';
  }
  if (/(?:club|2400|elo2400|rodent|fruit|starter|basic|human|practical)/.test(lower)) {
    return 'club';
  }
  return 'tournament';
}

export function parseDonnaBooksTree(json: unknown): HubCatalog['books'] {
  if (!json || typeof json !== 'object') return [];
  const tree = (json as { tree?: unknown }).tree;
  if (!Array.isArray(tree)) return [];

  const books: HubCatalog['books'] = [];
  for (const item of tree) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as { path?: unknown; type?: unknown; size?: unknown };
    if (typeof entry.path !== 'string') continue;
    if (typeof entry.type === 'string' && entry.type !== 'blob') continue;
    if (!/\.bin$/i.test(entry.path)) continue;

    const fileName = path.posix.basename(entry.path);
    const stem = fileName.replace(/\.bin$/i, '');
    const encodedPath = entry.path
      .split('/')
      .filter(Boolean)
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const sizeLabel =
      typeof entry.size === 'number' && entry.size > 0
        ? `${formatBytesCompact(entry.size)} (.bin)`
        : '.bin';

    books.push({
      id: `book_donna_${fileName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name: `${stem} (${fileName})`,
      description: `Polyglot opening book from michaeldv/donna_opening_books (${fileName}).`,
      sizeLabel,
      url: `https://raw.githubusercontent.com/michaeldv/donna_opening_books/master/${encodedPath}`,
      fileName,
      category: inferPolyglotBookCategory(fileName),
    });
  }
  return books;
}

export function parsePolyglotReleaseAssets(json: unknown): HubCatalog['books'] {
  if (!json || typeof json !== 'object') return [];
  const releases = Array.isArray(json) ? json : [json];
  const books: HubCatalog['books'] = [];
  const seenFiles = new Set<string>();

  for (const rel of releases) {
    if (!rel || typeof rel !== 'object') continue;
    const assets = (rel as { assets?: unknown }).assets;
    if (!Array.isArray(assets)) continue;

    for (const rawAsset of assets) {
      if (!rawAsset || typeof rawAsset !== 'object') continue;
      const asset = rawAsset as {
        name?: unknown;
        browser_download_url?: unknown;
        size?: unknown;
      };
      if (typeof asset.name !== 'string' || typeof asset.browser_download_url !== 'string') {
        continue;
      }
      if (!/\.(?:zip|bin)$/i.test(asset.name)) continue;

      const isZip = /\.zip$/i.test(asset.name);
      const fileName = asset.name.replace(/\.zip$/i, '.bin');
      const key = fileName.toLowerCase();
      if (seenFiles.has(key)) continue;
      seenFiles.add(key);

      const stem = fileName.replace(/\.bin$/i, '');
      const sizeLabel =
        typeof asset.size === 'number' && asset.size > 0
          ? `${formatBytesCompact(asset.size)} (${isZip ? 'ZIP' : '.bin'})`
          : isZip
            ? 'ZIP (.bin)'
            : '.bin';

      books.push({
        id: `book_cw_${fileName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${stem} (${fileName})`,
        description: `Polyglot opening book from ChrisWhittington/polyglot-books (${asset.name}).`,
        sizeLabel,
        url: asset.browser_download_url,
        fileName,
        category: inferPolyglotBookCategory(fileName),
      });
    }
  }
  return books;
}

export function mergeDynamicPolyglotBooks(
  curated: HubCatalog['books'],
  discovered: HubCatalog['books']
): HubCatalog['books'] {
  const result: HubCatalog['books'] = [];
  const seen = new Set<string>();

  for (const book of curated) {
    const key = book.fileName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(book);
  }
  for (const book of discovered) {
    const key = book.fileName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(book);
  }
  return result;
}

export async function fetchOpenSourceCatalog(): Promise<HubCatalog> {
  const twicIssues: HubCatalog['twicIssues'] = [];
  const broadcasts: HubCatalog['broadcasts'] = [];
  let pgnMentorPlayers: PgnMentorEntry[] = [];
  let pgnMentorOpenings: PgnMentorEntry[] = [];
  let pgnMentorTournaments: PgnMentorEntry[] = [];
  let pgnMentorIsFallback = false;

  // 1. Discover latest TWIC issues dynamically (non-blocking fallback if unreachable)
  try {
    const htmlBuf = await fetchBufferWithTimeout('https://theweekinchess.com/twic', 7000);
    const html = htmlBuf.toString('utf-8');
    const matches = Array.from(html.matchAll(/zips\/twic(\d{3,5})g\.zip/gi)).map((m) =>
      Number(m[1])
    );
    const uniqueNums = Array.from(new Set(matches)).sort((a, b) => b - a).slice(0, 8);
    for (const num of uniqueNums) {
      twicIssues.push({
        issue: num,
        title: `This Week in Chess #${num} (PGN)`,
        dateHint: 'Weekly GM/Master Games',
        url: `https://theweekinchess.com/zips/twic${num}g.zip`,
      });
    }
    if (twicIssues.length === 0) {
      twicIssues.push(...computeFallbackTwicIssues(new Date(), 6));
    }
  } catch {
    twicIssues.push(...computeFallbackTwicIssues(new Date(), 6));
  }

  // 2. Discover recent official Lichess Elite Broadcast tournaments
  try {
    const bBuf = await fetchBufferWithTimeout('https://lichess.org/api/broadcast?nb=25', 7000);
    const lines = bBuf
      .toString('utf-8')
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    for (const line of lines) {
      try {
        const obj = JSON.parse(line) as { tour?: { id?: string; name?: string; slug?: string } };
        if (obj.tour?.id && obj.tour?.name) {
          broadcasts.push({
            id: obj.tour.id,
            name: obj.tour.name,
            slug: obj.tour.slug || obj.tour.id,
            url: `https://lichess.org/api/broadcast/${obj.tour.id}.pgn`,
          });
        }
      } catch {
        // skip malformed line
      }
    }
  } catch {
    // ignore offline broadcast fetch
  }

  // 3. Dynamically parse PGN Mentor exhaustive catalog + GitHub Polyglot book repos in parallel
  const [pgnMentorRes, donnaRes, cwRes] = await Promise.allSettled([
    fetchBufferWithTimeout('https://www.pgnmentor.com/files.html', 9000),
    fetchBufferWithTimeout(
      'https://api.github.com/repos/michaeldv/donna_opening_books/git/trees/master?recursive=1',
      6000
    ),
    fetchBufferWithTimeout(
      'https://api.github.com/repos/ChrisWhittington/polyglot-books/releases/latest',
      6000
    ),
  ]);

  if (pgnMentorRes.status === 'fulfilled') {
    try {
      const parsed = parsePgnMentorHtml(pgnMentorRes.value.toString('utf-8'));
      if (parsed.players.length + parsed.openings.length + parsed.tournaments.length > 0) {
        pgnMentorPlayers = parsed.players;
        pgnMentorOpenings = parsed.openings;
        pgnMentorTournaments = parsed.tournaments;
      } else {
        pgnMentorIsFallback = true;
      }
    } catch {
      pgnMentorIsFallback = true;
    }
  } else {
    pgnMentorIsFallback = true;
  }

  if (pgnMentorIsFallback) {
    pgnMentorPlayers = CURATED_CLASSIC_COLLECTIONS.map((col) => ({
      ...col,
      section: 'players' as const,
    }));
  }

  const discoveredBooks: HubCatalog['books'] = [];
  if (donnaRes.status === 'fulfilled') {
    try {
      const json = JSON.parse(donnaRes.value.toString('utf-8'));
      discoveredBooks.push(...parseDonnaBooksTree(json));
    } catch {
      // ignore malformed JSON
    }
  }
  if (cwRes.status === 'fulfilled') {
    try {
      const json = JSON.parse(cwRes.value.toString('utf-8'));
      discoveredBooks.push(...parsePolyglotReleaseAssets(json));
    } catch {
      // ignore malformed JSON
    }
  }

  const books =
    discoveredBooks.length > 0
      ? mergeDynamicPolyglotBooks(CURATED_FREE_BOOKS, discoveredBooks)
      : CURATED_FREE_BOOKS;
  const booksSource: 'github' | 'fallback' = discoveredBooks.length > 0 ? 'github' : 'fallback';

  return {
    twicIssues,
    broadcasts,
    classicCollections: CURATED_CLASSIC_COLLECTIONS,
    pgnMentorPlayers,
    pgnMentorOpenings,
    pgnMentorTournaments,
    pgnMentorIsFallback,
    booksSource,
    books,
    engines: CURATED_FREE_ENGINES,
  };
}

export async function downloadAndInstallPgn(params: {
  url: string;
  title: string;
  dbEngine: PersistentDatabaseEngine;
  signal?: AbortSignal;
  onProgress?: (percent: number, status: string) => void;
}) {
  const { url, title, dbEngine, signal, onProgress } = params;
  const urlValidation = validateCustomPgnUrl(url);
  if (!urlValidation.ok) {
    return { ok: false, error: urlValidation.error };
  }
  const validatedUrl = urlValidation.url;
  const effectiveTitle = title.trim() || deriveCustomPgnTitleFromUrl(validatedUrl);

  const pgnDir = path.join(getHubStorageRoot(), 'pgn');
  fs.mkdirSync(pgnDir, { recursive: true });

  let safeBase = effectiveTitle.replace(/[^a-z0-9._-]+/gi, '_').slice(0, 60) || 'downloaded';
  let pgnFilePath = path.join(pgnDir, `${safeBase}.pgn`);
  const existingOwner = loadHubManifest().find(
    (m) => m.kind === 'pgn' && m.filePath && path.resolve(m.filePath) === path.resolve(pgnFilePath)
  );
  if (
    (existingOwner && existingOwner.id !== validatedUrl) ||
    (!existingOwner && fs.existsSync(pgnFilePath))
  ) {
    const urlHash = crypto.createHash('sha1').update(validatedUrl).digest('hex').slice(0, 6);
    safeBase = `${safeBase.slice(0, 53)}_${urlHash}`;
    pgnFilePath = path.join(pgnDir, `${safeBase}.pgn`);
  }

  const ownController = signal ? null : registerHubController(validatedUrl);
  const activeSignal = signal ?? ownController!.signal;

  try {
    onProgress?.(5, `Downloading ${effectiveTitle}...`);
    const data = await fetchBufferWithTimeout(validatedUrl, 60000, {
      signal: activeSignal,
      onBytes: (received, total) => {
        const pct = total
          ? 5 + Math.min(45, Math.round((received / total) * 45))
          : Math.min(48, 5 + Math.round(received / (256 * 1024)));
        const label = total
          ? `Downloading ${effectiveTitle}... (${formatBytesCompact(received)} / ${formatBytesCompact(total)})`
          : `Downloading ${effectiveTitle}... (${formatBytesCompact(received)})`;
        onProgress?.(pct, label);
      },
    });

    if (activeSignal.aborted) {
      return { ok: false, canceled: true, error: 'Download cancelled.' };
    }

    if (validatedUrl.toLowerCase().endsWith('.zip') || (data.length >= 2 && data[0] === 0x50 && data[1] === 0x4b)) {
      onProgress?.(55, 'Extracting PGN archive...');
      const entries = extractZipEntries(data);
      const pgnEntry = entries.find((e) => e.fileName.toLowerCase().endsWith('.pgn'));
      if (!pgnEntry) {
        return { ok: false, error: 'No .pgn file found inside downloaded ZIP archive.' };
      }
      fs.writeFileSync(pgnFilePath, pgnEntry.data);
    } else {
      fs.writeFileSync(pgnFilePath, data);
    }

    onProgress?.(75, 'Indexing games into SHDB v3 library...');
    const imported = await dbEngine.importPgnFile(pgnFilePath);
    if (imported.ok) {
      upsertHubManifestEntry({
        id: validatedUrl,
        kind: 'pgn',
        title: effectiveTitle,
        url: validatedUrl,
        filePath: pgnFilePath,
        sizeBytes: getPathSizeBytes(pgnFilePath),
        installedAt: Date.now(),
      });
    }
    onProgress?.(100, 'Done');
    return imported;
  } catch (err) {
    if (fs.existsSync(pgnFilePath) && (activeSignal.aborted || (err instanceof Error && err.name === 'AbortError'))) {
      try {
        fs.rmSync(pgnFilePath, { force: true });
      } catch {
        // ignore cleanup error
      }
    }
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, canceled: true, error: 'Download cancelled.' };
    }
    throw err;
  } finally {
    if (ownController) clearHubController(validatedUrl, ownController);
  }
}

export async function downloadAndInstallBook(params: {
  url: string;
  name: string;
  bookManager: PolyglotBookManager;
  signal?: AbortSignal;
  onProgress?: (percent: number, status: string) => void;
}) {
  const { url, name, bookManager, signal, onProgress } = params;
  const bookDir = path.join(getHubStorageRoot(), 'books');
  fs.mkdirSync(bookDir, { recursive: true });

  const safeBase = name.replace(/[^a-z0-9._-]+/gi, '_').slice(0, 60) || 'book';
  const binPath = path.join(bookDir, `${safeBase}.bin`);

  const ownController = signal ? null : registerHubController(url);
  const activeSignal = signal ?? ownController!.signal;

  try {
    onProgress?.(5, `Downloading ${name}...`);
    const data = await fetchBufferWithTimeout(url, 60000, {
      signal: activeSignal,
      onBytes: (received, total) => {
        const pct = total
          ? 5 + Math.min(55, Math.round((received / total) * 55))
          : Math.min(58, 5 + Math.round(received / (256 * 1024)));
        const label = total
          ? `Downloading ${name}... (${formatBytesCompact(received)} / ${formatBytesCompact(total)})`
          : `Downloading ${name}... (${formatBytesCompact(received)})`;
        onProgress?.(pct, label);
      },
    });

    if (activeSignal.aborted) {
      return { ok: false, canceled: true, error: 'Download cancelled.' };
    }

    if (url.toLowerCase().endsWith('.zip') || (data.length >= 2 && data[0] === 0x50 && data[1] === 0x4b)) {
      onProgress?.(65, 'Extracting .bin book...');
      const entries = extractZipEntries(data);
      const binEntry = entries.find((e) => e.fileName.toLowerCase().endsWith('.bin'));
      if (!binEntry) {
        return { ok: false, error: 'No .bin file found inside downloaded ZIP archive.' };
      }
      fs.writeFileSync(binPath, binEntry.data);
    } else {
      fs.writeFileSync(binPath, data);
    }

    onProgress?.(85, 'Registering Polyglot book...');
    const added = bookManager.addBook(binPath);
    if (added.ok) {
      upsertHubManifestEntry({
        id: url,
        kind: 'book',
        title: name,
        url,
        filePath: binPath,
        sizeBytes: getPathSizeBytes(binPath),
        installedAt: Date.now(),
      });
    }
    onProgress?.(100, 'Done');
    return {
      ...added,
      books: bookManager.listBooks(),
    };
  } catch (err) {
    if (fs.existsSync(binPath) && (activeSignal.aborted || (err instanceof Error && err.name === 'AbortError'))) {
      try {
        fs.rmSync(binPath, { force: true });
      } catch {
        // ignore cleanup error
      }
    }
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, canceled: true, error: 'Download cancelled.' };
    }
    throw err;
  } finally {
    if (ownController) clearHubController(url, ownController);
  }
}

export function selectWindowsEngineAsset<T extends { name: string }>(
  assets: T[],
  assetKeyword: string,
  arch: string = process.arch
): T | undefined {
  const isArm64 = arch === 'arm64';
  const isCompatibleArchiveOrExe = (lowerName: string) =>
    lowerName.endsWith('.zip') || lowerName.endsWith('.exe');
  const isNotOtherOs = (lowerName: string) =>
    !lowerName.includes('src') &&
    !lowerName.includes('source') &&
    !lowerName.includes('linux') &&
    !lowerName.includes('mac') &&
    !lowerName.includes('darwin') &&
    !lowerName.includes('android');
  const isCompatibleArch = (lowerName: string) => {
    const looksArm =
      lowerName.includes('arm64') ||
      lowerName.includes('aarch64') ||
      /(?:^|[-_])arm(?:v[78])?(?:[-_.]|$)/.test(lowerName);
    return isArm64 ? looksArm : !looksArm;
  };

  const winAssets = assets.filter((a) => {
    const n = a.name.toLowerCase();
    return (
      (n.includes('win') || n.endsWith('.exe')) &&
      isCompatibleArchiveOrExe(n) &&
      isNotOtherOs(n) &&
      isCompatibleArch(n)
    );
  });

  const zipFallbackAssets =
    winAssets.length > 0
      ? winAssets
      : assets.filter((a) => {
          const n = a.name.toLowerCase();
          return n.endsWith('.zip') && isNotOtherOs(n) && isCompatibleArch(n);
        });

  if (zipFallbackAssets.length === 0) return undefined;

  const kw = assetKeyword.toLowerCase();
  const archMatch = (lowerName: string) =>
    isArm64
      ? lowerName.includes('arm64') || lowerName.includes('aarch64')
      : lowerName.includes('x86-64') ||
        lowerName.includes('x86_64') ||
        lowerName.includes('x64') ||
        lowerName.includes('amd64') ||
        lowerName.includes('win64');

  return (
    zipFallbackAssets.find((a) => a.name.toLowerCase().includes(kw)) ??
    zipFallbackAssets.find((a) => archMatch(a.name.toLowerCase())) ??
    zipFallbackAssets[0]
  );
}

export async function downloadAndInstallEngine(params: {
  id: string;
  name: string;
  repo: string;
  assetKeyword: string;
  signal?: AbortSignal;
  onProgress?: (percent: number, status: string) => void;
}): Promise<{
  ok: boolean;
  canceled?: boolean;
  error?: string;
  warning?: string;
  engine?: DiscoveredEngine;
  versionTag?: string;
}> {
  const { id, name, repo, assetKeyword, signal, onProgress } = params;
  const repoValidation = validateCustomGithubRepo(repo);
  if (!repoValidation.ok) {
    return { ok: false, error: repoValidation.error };
  }
  const validatedRepo = repoValidation.repo;

  const engDir = path.join(getHubStorageRoot(), 'engines', id.replace(/[^a-z0-9_-]/gi, '_'));
  const ownController = signal ? null : registerHubController(id);
  const activeSignal = signal ?? ownController!.signal;

  try {
    onProgress?.(5, `Checking latest release for ${name}...`);

    const releaseBuf = await fetchBufferWithTimeout(
      `https://api.github.com/repos/${validatedRepo}/releases/latest`,
      15000,
      { signal: activeSignal }
    );
    const release = JSON.parse(releaseBuf.toString('utf-8')) as {
      tag_name?: string;
      assets?: Array<{ name: string; browser_download_url: string; size: number }>;
    };

    const assets = release.assets ?? [];
    const preferred = selectWindowsEngineAsset(assets, assetKeyword);

    if (!preferred) {
      return {
        ok: false,
        error: `No compatible Windows binary asset found in ${validatedRepo} (${release.tag_name ?? 'latest'}).`,
      };
    }

    fs.rmSync(engDir, { recursive: true, force: true });
    fs.mkdirSync(engDir, { recursive: true });

    onProgress?.(12, `Downloading ${preferred.name}...`);
    const assetData = await fetchBufferWithTimeout(preferred.browser_download_url, 120000, {
      signal: activeSignal,
      onBytes: (received, total) => {
        const pct = total
          ? 12 + Math.min(56, Math.round((received / total) * 56))
          : Math.min(66, 12 + Math.round(received / (512 * 1024)));
        const label = total
          ? `Downloading ${preferred.name}... (${formatBytesCompact(received)} / ${formatBytesCompact(total)})`
          : `Downloading ${preferred.name}... (${formatBytesCompact(received)})`;
        onProgress?.(pct, label);
      },
    });

    if (activeSignal.aborted) {
      fs.rmSync(engDir, { recursive: true, force: true });
      return { ok: false, canceled: true, error: 'Download cancelled.' };
    }

    const foundExePaths: string[] = [];
    let hasWeightsFile = false;

    if (preferred.name.toLowerCase().endsWith('.zip')) {
      onProgress?.(72, `Extracting ${preferred.name}...`);
      const entries = extractZipEntries(assetData);
      for (const entry of entries) {
        const destPath = resolveSafeZipPath(engDir, entry.fileName);
        if (!destPath) {
          fs.rmSync(engDir, { recursive: true, force: true });
          return {
            ok: false,
            error: `Unsafe path inside ZIP archive blocked: ${entry.fileName}`,
          };
        }
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.writeFileSync(destPath, entry.data);
        const lower = destPath.toLowerCase();
        if (lower.endsWith('.exe')) {
          foundExePaths.push(destPath);
        }
        if (lower.endsWith('.pb.gz')) {
          hasWeightsFile = true;
        }
      }
    } else if (preferred.name.toLowerCase().endsWith('.exe')) {
      const destExe = path.join(engDir, path.basename(preferred.name));
      fs.writeFileSync(destExe, assetData);
      foundExePaths.push(destExe);
    }

    const meta = CURATED_FREE_ENGINES.find((e) => e.id === id);
    const exePath = selectEngineExecutable(foundExePaths, name, assetKeyword, meta?.aliases);

    if (!exePath || !fs.existsSync(exePath)) {
      return { ok: false, error: 'Downloaded archive did not contain a Windows .exe engine.' };
    }

    onProgress?.(90, 'Verifying UCI handshake...');
    const probed = await probeUciEngine(exePath);
    if (!probed.ok) {
      return {
        ok: false,
        error: probed.error
          ? `Downloaded engine failed UCI verification: ${probed.error}`
          : 'Downloaded engine failed UCI verification.',
      };
    }

    const prettyName = probed.detectedName || prettifyEngineName(path.basename(exePath)) || name;
    const warning =
      meta?.requiresWeights && !hasWeightsFile
        ? `${prettyName} requires a neural network weights file (.pb.gz) from lczero.org before it can analyze.`
        : undefined;

    upsertHubManifestEntry({
      id,
      kind: 'engine',
      title: prettyName,
      filePath: engDir,
      versionTag: release.tag_name,
      sizeBytes: getPathSizeBytes(engDir),
      installedAt: Date.now(),
    });

    onProgress?.(100, 'Ready');

    return {
      ok: true,
      warning,
      engine: {
        name: prettyName,
        path: exePath,
      },
      versionTag: release.tag_name,
    };
  } catch (err) {
    if (fs.existsSync(engDir) && (activeSignal.aborted || (err instanceof Error && err.name === 'AbortError'))) {
      try {
        fs.rmSync(engDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    }
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, canceled: true, error: 'Download cancelled.' };
    }
    throw err;
  } finally {
    if (ownController) clearHubController(id, ownController);
  }
}

export interface SyzygyHubStatus {
  targetDir: string;
  freeBytes: number;
  installedBytes: number;
  rtbwCount: number;
  rtbzCount: number;
  has34Complete: boolean;
  has345Complete: boolean;
}

const SYZYGY_BASE_URL = 'https://tablebase.lichess.ovh/tables/standard/';

function getFreeBytesForPath(targetPath: string): number {
  let probe = path.resolve(targetPath);
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  try {
    const stats = fs.statfsSync(probe);
    return Number(stats.bavail) * Number(stats.bsize);
  } catch {
    return 0;
  }
}

export function getSyzygyHubStatus(customDir?: string): SyzygyHubStatus {
  const targetDir = customDir?.trim()
    ? path.resolve(customDir.trim())
    : path.join(getHubStorageRoot(), 'syzygy');
  const freeBytes = getFreeBytesForPath(targetDir);
  let installedBytes = 0;
  let rtbwCount = 0;
  let rtbzCount = 0;

  if (fs.existsSync(targetDir)) {
    try {
      for (const name of fs.readdirSync(targetDir)) {
        const lower = name.toLowerCase();
        if (!lower.endsWith('.rtbw') && !lower.endsWith('.rtbz')) continue;
        const full = path.join(targetDir, name);
        try {
          const st = fs.statSync(full);
          if (!st.isFile() || st.size <= 0) continue;
          installedBytes += st.size;
          if (lower.endsWith('.rtbw')) rtbwCount += 1;
          else rtbzCount += 1;
        } catch {
          // ignore unreadable entry
        }
      }
    } catch {
      // ignore unreadable directory
    }
  }

  return {
    targetDir,
    freeBytes,
    installedBytes,
    rtbwCount,
    rtbzCount,
    has34Complete: rtbwCount >= 35 && rtbzCount >= 35,
    has345Complete: rtbwCount >= 145 && rtbzCount >= 145,
  };
}

export function parseSyzygyIndexFiles(html: string, maxPieces: 4 | 5): string[] {
  const files = new Set<string>();
  const re = /href=["']?([KQRNBP]+v[KQRNBP]+\.rtb[wz])["'\s>]/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const file = m[1];
    const stem = file.replace(/\.rtb[wz]$/i, '');
    const [lhs, rhs] = stem.split('v');
    if (!lhs || !rhs) continue;
    const totalPieces = lhs.length + rhs.length;
    if (totalPieces >= 3 && totalPieces <= maxPieces) {
      files.add(file);
    }
  }
  return Array.from(files).sort();
}

export async function downloadAndInstallSyzygy(params: {
  tier: '3-4' | '3-4-5';
  targetDir?: string;
  onProgress?: (percent: number, status: string) => void;
  signal?: AbortSignal;
}): Promise<{
  ok: boolean;
  canceled?: boolean;
  targetDir: string;
  downloadedFiles: number;
  skippedFiles: number;
  totalFiles: number;
  status: SyzygyHubStatus;
  error?: string;
}> {
  const tier = params.tier;
  const itemId = `syzygy-${tier}`;
  const targetDir = params.targetDir?.trim()
    ? path.resolve(params.targetDir.trim())
    : path.join(getHubStorageRoot(), 'syzygy');
  const requiredFreeBytes = tier === '3-4-5' ? 1_300_000_000 : 25_000_000;
  const freeBytes = getFreeBytesForPath(targetDir);
  if (freeBytes > 0 && freeBytes < requiredFreeBytes) {
    return {
      ok: false,
      targetDir,
      downloadedFiles: 0,
      skippedFiles: 0,
      totalFiles: 0,
      status: getSyzygyHubStatus(targetDir),
      error: `Insufficient disk space (${formatBytesCompact(freeBytes)} free, need ${formatBytesCompact(requiredFreeBytes)}).`,
    };
  }

  const ownController = params.signal ? null : registerHubController(itemId);
  const activeSignal = params.signal ?? ownController!.signal;

  try {
    fs.mkdirSync(targetDir, { recursive: true });
    params.onProgress?.(2, 'Fetching Syzygy table list...');
    const idxBuf = await fetchBufferWithTimeout(SYZYGY_BASE_URL, 30000, { signal: activeSignal });
    const maxPieces = tier === '3-4-5' ? 5 : 4;
    const files = parseSyzygyIndexFiles(idxBuf.toString('utf-8'), maxPieces);
    if (files.length === 0) {
      return {
        ok: false,
        targetDir,
        downloadedFiles: 0,
        skippedFiles: 0,
        totalFiles: 0,
        status: getSyzygyHubStatus(targetDir),
        error: 'Could not parse Syzygy table list from server.',
      };
    }

    let completed = 0;
    let downloadedFiles = 0;
    let skippedFiles = 0;
    const queue = [...files];
    const concurrency = 3;

    const worker = async () => {
      while (queue.length > 0) {
        if (activeSignal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        const fileName = queue.shift();
        if (!fileName) break;
        const dest = path.join(targetDir, fileName);
        if (fs.existsSync(dest)) {
          try {
            if (fs.statSync(dest).size > 0) {
              skippedFiles += 1;
              completed += 1;
              const pct = Math.min(99, Math.round((completed / files.length) * 100));
              params.onProgress?.(pct, `${completed}/${files.length} (${fileName})`);
              continue;
            }
          } catch {
            // re-download
          }
        }

        const partPath = `${dest}.part`;
        try {
          const res = await fetch(`${SYZYGY_BASE_URL}${fileName}`, {
            headers: { 'User-Agent': HUB_USER_AGENT },
            signal: activeSignal,
          });
          if (!res.ok || !res.body) {
            throw new Error(`HTTP ${res.status} downloading ${fileName}`);
          }
          const nodeStream = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
          const ws = fs.createWriteStream(partPath);
          await pipeline(nodeStream, ws, { signal: activeSignal });
          fs.renameSync(partPath, dest);
          downloadedFiles += 1;
        } catch (err) {
          if (fs.existsSync(partPath)) {
            try {
              fs.rmSync(partPath, { force: true });
            } catch {
              // ignore cleanup error
            }
          }
          throw err;
        }

        completed += 1;
        const pct = Math.min(99, Math.round((completed / files.length) * 100));
        params.onProgress?.(pct, `${completed}/${files.length} (${fileName})`);
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    const finalStatus = getSyzygyHubStatus(targetDir);
    upsertHubManifestEntry({
      id: itemId,
      kind: 'syzygy',
      title: tier === '3-4-5' ? 'Syzygy 3-4-5 Tablebases' : 'Syzygy 3-4 Tablebases',
      filePath: targetDir,
      sizeBytes: finalStatus.installedBytes,
      installedAt: Date.now(),
    });
    params.onProgress?.(100, 'Ready');
    return {
      ok: true,
      targetDir,
      downloadedFiles,
      skippedFiles,
      totalFiles: files.length,
      status: finalStatus,
    };
  } catch (err) {
    if (
      activeSignal.aborted ||
      (err instanceof Error && err.name === 'AbortError')
    ) {
      return {
        ok: false,
        canceled: true,
        targetDir,
        downloadedFiles: 0,
        skippedFiles: 0,
        totalFiles: 0,
        status: getSyzygyHubStatus(targetDir),
        error: 'Download cancelled.',
      };
    }
    return {
      ok: false,
      targetDir,
      downloadedFiles: 0,
      skippedFiles: 0,
      totalFiles: 0,
      status: getSyzygyHubStatus(targetDir),
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (ownController) clearHubController(itemId, ownController);
  }
}
