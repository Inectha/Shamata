import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as zlib from 'zlib';
import type { PersistentDatabaseEngine } from './databaseEngine';
import type { PolyglotBookManager } from './polyglotBook';
import { prettifyEngineName, probeUciEngine, type DiscoveredEngine } from './uciManager';

export interface HubCatalog {
  twicIssues: Array<{ issue: number; title: string; dateHint: string; url: string }>;
  broadcasts: Array<{ id: string; name: string; slug: string; url: string }>;
  classicCollections: Array<{
    id: string;
    title: string;
    description: string;
    sizeLabel: string;
    url: string;
  }>;
  books: Array<{ id: string; name: string; description: string; sizeLabel: string; url: string }>;
  engines: Array<{
    id: string;
    name: string;
    description: string;
    repo: string;
    homepage: string;
    assetKeyword: string;
  }>;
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

async function fetchBufferWithTimeout(url: string, timeoutMs = 45000): Promise<Buffer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': HUB_USER_AGENT },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} (${url})`);
    }
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  } finally {
    clearTimeout(timer);
  }
}

export function getHubStorageRoot(): string {
  const dir = path.join(os.homedir(), '.shamata-downloads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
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
];

export const CURATED_FREE_BOOKS: HubCatalog['books'] = [
  {
    id: 'book_gm2001',
    name: 'GM2001 Polyglot Book (2530+ Elo)',
    description: 'High-quality 2530+ GM repertoire book (~30,400 positions) by Oliver Deville.',
    sizeLabel: '0.5 MB (.bin)',
    url: 'https://raw.githubusercontent.com/michaeldv/donna_opening_books/master/gm2001.bin',
  },
  {
    id: 'book_performance',
    name: 'Performance.bin (CodeKiddy Collection)',
    description: 'Popular tournament polyglot book (~93,000 entries) ideal for analysis & engine matches.',
    sizeLabel: '0.9 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/Performance.zip',
  },
  {
    id: 'book_komodo',
    name: 'Komodo Master Book (komodo.bin)',
    description: 'Deep 9.2 MB tournament Polyglot opening book for serious preparation & engine sparring.',
    sizeLabel: '9.2 MB (.bin)',
    url: 'https://raw.githubusercontent.com/michaeldv/donna_opening_books/master/komodo.bin',
  },
  {
    id: 'book_rodent',
    name: 'Rodent Positional Book (rodent.bin)',
    description: 'Balanced 2.8 MB Polyglot repertoire with rich practical lines for human & engine play.',
    sizeLabel: '2.8 MB (.bin)',
    url: 'https://raw.githubusercontent.com/michaeldv/donna_opening_books/master/rodent.bin',
  },
  {
    id: 'book_gm2600',
    name: 'GM2600 Super-Elite Book (gm2600.bin)',
    description: 'Compact 2600+ super-grandmaster opening theory book from the Polyglot collection.',
    sizeLabel: '0.2 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/gm2600.zip',
  },
  {
    id: 'book_codekiddy',
    name: 'CodeKiddy Master Book (codekiddy.bin)',
    description: 'Large ~9.8 MB master tournament opening book covering sharp modern mainlines.',
    sizeLabel: '9.8 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/codekiddy.zip',
  },
  {
    id: 'book_elo2400',
    name: 'Elo 2400+ Practical Book (Elo2400.bin)',
    description: 'Broad club-to-master repertoire covering wide opening sidelines and gambits.',
    sizeLabel: '1.4 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/Elo2400.zip',
  },
  {
    id: 'book_baron30',
    name: 'Baron 3.0 Tournament Book (baron30.bin)',
    description: 'Classic Dutch computer-chess tournament opening book by Richard Pijl.',
    sizeLabel: '1.8 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/baron30.zip',
  },
  {
    id: 'book_komodo_variety',
    name: 'Komodo Variety Book (KomodoVariety.bin)',
    description: 'High-diversity Polyglot book designed to explore varied opening structures.',
    sizeLabel: '2.4 MB (ZIP)',
    url: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/KomodoVariety.zip',
  },
];

export const CURATED_FREE_ENGINES: HubCatalog['engines'] = [
  {
    id: 'eng_stockfish',
    name: 'Stockfish (Latest Open-Source)',
    description: 'World #1 classical NNUE chess engine (official GitHub Release).',
    repo: 'official-stockfish/Stockfish',
    homepage: 'https://stockfishchess.org',
    assetKeyword: 'windows-x86-64',
  },
  {
    id: 'eng_lc0',
    name: 'Leela Chess Zero (Lc0)',
    description: 'Deep neural-network engine inspired by AlphaZero for positional mastery.',
    repo: 'LeelaChessZero/lc0',
    homepage: 'https://lczero.org',
    assetKeyword: 'windows',
  },
  {
    id: 'eng_obsidian',
    name: 'Obsidian (NNUE)',
    description: 'Ultra-strong open-source C++ NNUE engine with sharp tactical vision.',
    repo: 'gab8192/Obsidian',
    homepage: 'https://github.com/gab8192/Obsidian',
    assetKeyword: 'avx2',
  },
  {
    id: 'eng_berserk',
    name: 'Berserk (NNUE)',
    description: 'Fast, clean open-source grandmaster-strength engine.',
    repo: 'jhonnold/berserk',
    homepage: 'https://github.com/jhonnold/berserk',
    assetKeyword: 'avx2',
  },
  {
    id: 'eng_rubichess',
    name: 'RubiChess (NNUE)',
    description: 'Veteran CCRL top-tier open-source NNUE engine by Andreas Matthies.',
    repo: 'Matthies/RubiChess',
    homepage: 'https://github.com/Matthies/RubiChess',
    assetKeyword: 'rubichess',
  },
  {
    id: 'eng_alexandria',
    name: 'Alexandria (NNUE)',
    description: 'Modern high-Elo bitboard NNUE engine with aggressive dynamic evaluation.',
    repo: 'PGG106/Alexandria',
    homepage: 'https://github.com/PGG106/Alexandria',
    assetKeyword: 'avx2',
  },
  {
    id: 'eng_clover',
    name: 'Clover (NNUE)',
    description: 'Strong open-source C++ NNUE engine with clean search & endgame accuracy.',
    repo: 'lucametehau/CloverEngine',
    homepage: 'https://github.com/lucametehau/CloverEngine',
    assetKeyword: 'avx2',
  },
  {
    id: 'eng_stormphrax',
    name: 'Stormphrax (NNUE)',
    description: 'High-strength UCI engine with NNUE trained from scratch.',
    repo: 'Ciekce/Stormphrax',
    homepage: 'https://github.com/Ciekce/Stormphrax',
    assetKeyword: 'avx2',
  },
  {
    id: 'eng_weiss',
    name: 'Weiss (UCI)',
    description: 'Lightweight, fast open-source UCI engine with Syzygy tablebase support.',
    repo: 'TerjeKir/weiss',
    homepage: 'https://github.com/TerjeKir/weiss',
    assetKeyword: 'windows',
  },
];

export async function fetchOpenSourceCatalog(): Promise<HubCatalog> {
  const twicIssues: HubCatalog['twicIssues'] = [];
  const broadcasts: HubCatalog['broadcasts'] = [];

  // 1. Discover latest TWIC issues dynamically (non-blocking fallback if unreachable)
  try {
    const htmlBuf = await fetchBufferWithTimeout('https://theweekinchess.com/twic', 7000);
    const html = htmlBuf.toString('utf-8');
    const matches = Array.from(html.matchAll(/zips\/twic(\d{3,5})g\.zip/gi)).map((m) =>
      Number(m[1])
    );
    const uniqueNums = Array.from(new Set(matches)).sort((a, b) => b - a).slice(0, 6);
    for (const num of uniqueNums) {
      twicIssues.push({
        issue: num,
        title: `This Week in Chess #${num} (PGN)`,
        dateHint: 'Weekly GM/Master Games',
        url: `https://theweekinchess.com/zips/twic${num}g.zip`,
      });
    }
  } catch {
    // Fallback list if TWIC HTML check fails
    for (const num of [1585, 1584, 1583, 1582]) {
      twicIssues.push({
        issue: num,
        title: `This Week in Chess #${num} (PGN)`,
        dateHint: 'Weekly GM/Master Archive',
        url: `https://theweekinchess.com/zips/twic${num}g.zip`,
      });
    }
  }

  // 2. Discover recent official Lichess Elite Broadcast tournaments
  try {
    const bBuf = await fetchBufferWithTimeout('https://lichess.org/api/broadcast?nb=8', 7000);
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

  return {
    twicIssues,
    broadcasts,
    classicCollections: CURATED_CLASSIC_COLLECTIONS,
    books: CURATED_FREE_BOOKS,
    engines: CURATED_FREE_ENGINES,
  };
}

export async function downloadAndInstallPgn(params: {
  url: string;
  title: string;
  dbEngine: PersistentDatabaseEngine;
  onProgress?: (percent: number, status: string) => void;
}) {
  const { url, title, dbEngine, onProgress } = params;
  const pgnDir = path.join(getHubStorageRoot(), 'pgn');
  fs.mkdirSync(pgnDir, { recursive: true });

  onProgress?.(15, `Downloading ${title}...`);
  const data = await fetchBufferWithTimeout(url, 60000);

  let pgnFilePath: string;
  const safeBase = title.replace(/[^a-z0-9._-]+/gi, '_').slice(0, 60) || 'downloaded';

  if (url.toLowerCase().endsWith('.zip') || (data.length >= 2 && data[0] === 0x50 && data[1] === 0x4b)) {
    onProgress?.(50, 'Extracting PGN archive...');
    const entries = extractZipEntries(data);
    const pgnEntry = entries.find((e) => e.fileName.toLowerCase().endsWith('.pgn'));
    if (!pgnEntry) {
      return { ok: false, error: 'No .pgn file found inside downloaded ZIP archive.' };
    }
    pgnFilePath = path.join(pgnDir, `${safeBase}.pgn`);
    fs.writeFileSync(pgnFilePath, pgnEntry.data);
  } else {
    pgnFilePath = path.join(pgnDir, `${safeBase}.pgn`);
    fs.writeFileSync(pgnFilePath, data);
  }

  onProgress?.(75, 'Indexing games into SHDB v3 library...');
  const imported = await dbEngine.importPgnFile(pgnFilePath);
  onProgress?.(100, 'Done');
  return imported;
}

export async function downloadAndInstallBook(params: {
  url: string;
  name: string;
  bookManager: PolyglotBookManager;
  onProgress?: (percent: number, status: string) => void;
}) {
  const { url, name, bookManager, onProgress } = params;
  const bookDir = path.join(getHubStorageRoot(), 'books');
  fs.mkdirSync(bookDir, { recursive: true });

  onProgress?.(20, `Downloading ${name}...`);
  const data = await fetchBufferWithTimeout(url, 60000);

  let binPath: string;
  const safeBase = name.replace(/[^a-z0-9._-]+/gi, '_').slice(0, 60) || 'book';

  if (url.toLowerCase().endsWith('.zip') || (data.length >= 2 && data[0] === 0x50 && data[1] === 0x4b)) {
    onProgress?.(60, 'Extracting .bin book...');
    const entries = extractZipEntries(data);
    const binEntry = entries.find((e) => e.fileName.toLowerCase().endsWith('.bin'));
    if (!binEntry) {
      return { ok: false, error: 'No .bin file found inside downloaded ZIP archive.' };
    }
    binPath = path.join(bookDir, `${safeBase}.bin`);
    fs.writeFileSync(binPath, binEntry.data);
  } else {
    binPath = path.join(bookDir, `${safeBase}.bin`);
    fs.writeFileSync(binPath, data);
  }

  onProgress?.(85, 'Registering Polyglot book...');
  const added = bookManager.addBook(binPath);
  onProgress?.(100, 'Done');
  return {
    ...added,
    books: bookManager.listBooks(),
  };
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
  onProgress?: (percent: number, status: string) => void;
}): Promise<{ ok: boolean; error?: string; engine?: DiscoveredEngine; versionTag?: string }> {
  const { id, name, repo, assetKeyword, onProgress } = params;
  onProgress?.(10, `Checking latest release for ${name}...`);

  const releaseBuf = await fetchBufferWithTimeout(
    `https://api.github.com/repos/${repo}/releases/latest`,
    15000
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
      error: `No compatible Windows binary asset found in ${repo} (${release.tag_name ?? 'latest'}).`,
    };
  }

  const engDir = path.join(getHubStorageRoot(), 'engines', id.replace(/[^a-z0-9_-]/gi, '_'));
  fs.rmSync(engDir, { recursive: true, force: true });
  fs.mkdirSync(engDir, { recursive: true });

  onProgress?.(35, `Downloading ${preferred.name}...`);
  const assetData = await fetchBufferWithTimeout(preferred.browser_download_url, 120000);

  let exePath = '';
  if (preferred.name.toLowerCase().endsWith('.zip')) {
    onProgress?.(70, `Extracting ${preferred.name}...`);
    const entries = extractZipEntries(assetData);
    for (const entry of entries) {
      const cleanRel = entry.fileName.replace(/^[/\\]+/, '');
      const destPath = path.join(engDir, cleanRel);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, entry.data);
      if (destPath.toLowerCase().endsWith('.exe') && !exePath) {
        exePath = destPath;
      }
    }
  } else if (preferred.name.toLowerCase().endsWith('.exe')) {
    exePath = path.join(engDir, path.basename(preferred.name));
    fs.writeFileSync(exePath, assetData);
  }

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
  onProgress?.(100, 'Ready');

  return {
    ok: true,
    engine: {
      name: prettyName,
      path: exePath,
    },
    versionTag: release.tag_name,
  };
}
