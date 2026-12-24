import * as fs from 'fs';
import * as path from 'path';
import { Worker } from 'worker_threads';
import {
  decodeDatabaseCacheBuffer,
  encodeShdbCompressed,
  loadShdbV3Metadata,
  readShdbV3BlobText,
  writeShdbV3File,
} from './binaryDbCodec';
import {
  getChessopsRuntime,
  hashPositionAndPawnsFromFen,
  indexPgnFileStreaming,
  indexPgnStringFast,
  MATERIAL_PATTERN_KEY_TO_FLAG,
  quickScanPgnFileHeaders,
  type IndexedCompactGame,
  type MaterialPatternKey,
} from './pgnFastIndexer';

export interface DatabaseSourceInfo {
  id: string;
  name: string;
  fileName: string;
  gameCount: number;
  addedAt: number;
  isBuiltIn?: boolean;
  cacheFile: string;
  sourceFilePath?: string;
  needsPositionIndex?: boolean;
}

export interface DatabaseImportProgress {
  phase: 'indexing' | 'saving' | 'loading';
  sourceId: string;
  sourceName: string;
  gamesParsed: number;
  percent: number;
  gamesPerSec: number;
}

export interface DatabaseGameSummary {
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
  eco?: string;
  opening?: string;
  plyCount: number;
  hasAnnotations: boolean;
  movesPreview: string;
}

export interface DatabaseBackendQueryRequest {
  scope: 'all' | 'position' | 'pawns' | 'annotated';
  fen: string;
  query: string;
  result: string;
  minElo: number;
  ecoFilter: string;
  materialPattern?: MaterialPatternKey;
  sourceName: string; // 'all' or specific sourceName
  sortBy: 'index' | 'white' | 'black' | 'elo' | 'result' | 'eco' | 'moves' | 'event' | 'date';
  sortDir: 'asc' | 'desc';
  offset: number;
  limit: number;
}

export interface DatabaseBackendQueryResponse {
  items: DatabaseGameSummary[];
  totalMatching: number;
  totalAll: number;
}

export interface BackendPositionMoveStat {
  san: string;
  uci: string;
  games: number;
  whiteWins: number;
  draws: number;
  blackWins: number;
  avgElo?: number;
  lastYear?: number;
}

interface ManifestFile {
  version: number;
  sources: DatabaseSourceInfo[];
}

function getGameAvgElo(g: IndexedCompactGame): number {
  const w = Number(g.whiteElo);
  const b = Number(g.blackElo);
  const hasW = Number.isFinite(w) && w > 0;
  const hasB = Number.isFinite(b) && b > 0;
  if (hasW && hasB) return (w + b) / 2;
  if (hasW) return w;
  if (hasB) return b;
  return 0;
}

function extractYearFromDate(dateStr?: string): number | undefined {
  if (!dateStr) return undefined;
  const match = /^(\d{4})/.exec(dateStr.trim());
  if (!match) return undefined;
  const yr = parseInt(match[1], 10);
  return Number.isFinite(yr) && yr >= 1000 && yr <= 2999 ? yr : undefined;
}

function toSummary(g: IndexedCompactGame): DatabaseGameSummary {
  return {
    id: g.id,
    sourceId: g.sourceId,
    sourceName: g.sourceName,
    white: g.white,
    black: g.black,
    whiteElo: g.whiteElo,
    blackElo: g.blackElo,
    result: g.result,
    date: g.date,
    event: g.event,
    eco: g.eco,
    opening: g.opening,
    plyCount: g.plyCount,
    hasAnnotations: g.hasAnnotations,
    movesPreview: g.movesPreview,
  };
}

export class PersistentDatabaseEngine {
  private readonly storageDir: string;
  private readonly manifestPath: string;

  private sources: DatabaseSourceInfo[] = [];
  private games: IndexedCompactGame[] = [];
  private gameById = new Map<string, IndexedCompactGame>();
  /** Maps 53-bit EPD hash -> array of packed (gameIndex * 8192 + plyIndex) */
  private posLookup = new Map<number, number[]>();
  /** Maps 53-bit pawn hash -> set of unique gameIndex values */
  private pawnLookup = new Map<number, Set<number>>();

  private activeWorker: Worker | null = null;
  private activeImportCanceled = false;
  private initPromise: Promise<void> | null = null;
  private addGameQueue: Promise<unknown> = Promise.resolve();
  private addGameSeq = 0;

  constructor(storageDir: string) {
    this.storageDir = storageDir;
    this.manifestPath = path.join(storageDir, 'manifest.json');
    fs.mkdirSync(this.storageDir, { recursive: true });
  }

  private logDb(msg: string): void {
    try {
      fs.appendFileSync(
        path.join(this.storageDir, 'db.log'),
        `[${new Date().toISOString()}] ${msg}\n`,
        'utf-8'
      );
    } catch {
      // ignore logging error
    }
  }

  async init(builtInPgnText?: string): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.runInit(builtInPgnText);
    return this.initPromise;
  }

  private async runInit(builtInPgnText?: string): Promise<void> {
    this.loadManifest();
    this.logDb(
      `runInit start: dir=${this.storageDir} manifestSources=${this.sources.map((s) => s.name).join(',') || 'none'}`
    );

    const validSources: DatabaseSourceInfo[] = [];
    for (const src of this.sources) {
      const cachePath = path.join(this.storageDir, src.cacheFile);
      let loadedGames: IndexedCompactGame[] | null = null;

      if (fs.existsSync(cachePath)) {
        try {
          if (src.cacheFile.endsWith('.shdb')) {
            loadedGames = await loadShdbV3Metadata(cachePath);
          } else {
            const compressed = await fs.promises.readFile(cachePath);
            loadedGames = decodeDatabaseCacheBuffer(compressed);
          }
        } catch (err) {
          this.logDb(`Failed loading cache ${src.cacheFile}: ${String(err)}`);
        }
      }

      // Auto-recover from original PGN file on disk if cache was missing/interrupted
      if (!loadedGames && src.sourceFilePath && fs.existsSync(src.sourceFilePath)) {
        try {
          const quick = await quickScanPgnFileHeaders({
            filePath: src.sourceFilePath,
            sourceId: src.id,
            sourceName: src.name,
          });
          if (quick.games.length > 0) {
            loadedGames = quick.games;
            src.needsPositionIndex = true;
            const stage1Compressed = encodeShdbCompressed(quick.games);
            const tmp = `${cachePath}.recover.tmp`;
            fs.writeFileSync(tmp, stage1Compressed);
            fs.renameSync(tmp, cachePath);
          }
        } catch (err) {
          this.logDb(`Failed recovering ${src.sourceFilePath}: ${String(err)}`);
        }
      }

      if (loadedGames) {
        src.gameCount = loadedGames.length;
        validSources.push(src);
        this.appendGamesToMemory(loadedGames);
      }
    }

    this.sources = validSources;

    // Seed built-in GM Classics once if not present in manifest
    const hasBuiltIn = this.sources.some((s) => s.id === 'builtin_gm_classics');
    if (!hasBuiltIn && builtInPgnText) {
      const builtGames = await indexPgnStringFast({
        pgnText: builtInPgnText,
        sourceId: 'builtin_gm_classics',
        sourceName: 'GM Classics',
      });
      if (builtGames.length > 0) {
        const cacheFile = 'builtin_gm_classics.shdb';
        writeShdbV3File(path.join(this.storageDir, cacheFile), builtGames);
        const pagedGames = await loadShdbV3Metadata(path.join(this.storageDir, cacheFile));

        const info: DatabaseSourceInfo = {
          id: 'builtin_gm_classics',
          name: 'GM Classics',
          fileName: 'GM Classics',
          gameCount: pagedGames.length,
          addedAt: Date.now(),
          isBuiltIn: true,
          cacheFile,
        };
        this.sources.push(info);
        this.appendGamesToMemory(pagedGames);
      }
    }

    this.saveManifest();
    this.logDb(
      `runInit done: sources=${this.sources.map((s) => `${s.name}(${s.gameCount})`).join(',')}`
    );
  }

  private loadManifest(): void {
    if (!fs.existsSync(this.manifestPath)) {
      this.sources = [];
      return;
    }
    try {
      const raw = fs.readFileSync(this.manifestPath, 'utf-8');
      const parsed = JSON.parse(raw) as ManifestFile;
      this.sources = Array.isArray(parsed.sources) ? parsed.sources : [];
    } catch {
      this.sources = [];
    }
  }

  private saveManifest(): void {
    const manifest: ManifestFile = { version: 1, sources: this.sources };
    const tmpPath = `${this.manifestPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(manifest, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.manifestPath);
  }

  private appendGamesToMemory(newGames: IndexedCompactGame[], prepend = false): void {
    if (prepend) {
      this.games = [...newGames, ...this.games];
      this.rebuildIndexes();
      return;
    }

    for (const g of newGames) {
      const gameIdx = this.games.length;
      this.games.push(g);
      this.gameById.set(g.id, g);
      this.indexSingleGame(g, gameIdx);
    }
  }

  private indexSingleGame(g: IndexedCompactGame, gameIdx: number): void {
    const hashes = g.posHashes;
    for (let ply = 0; ply < hashes.length && ply < 8192; ply++) {
      const h = hashes[ply];
      let arr = this.posLookup.get(h);
      if (!arr) {
        arr = [];
        this.posLookup.set(h, arr);
      }
      arr.push(gameIdx * 8192 + ply);
    }

    for (const ph of g.pawnHashes) {
      let set = this.pawnLookup.get(ph);
      if (!set) {
        set = new Set<number>();
        this.pawnLookup.set(ph, set);
      }
      set.add(gameIdx);
    }
  }

  private rebuildIndexes(): void {
    this.gameById.clear();
    this.posLookup.clear();
    this.pawnLookup.clear();
    for (let i = 0; i < this.games.length; i++) {
      const g = this.games[i];
      this.gameById.set(g.id, g);
      this.indexSingleGame(g, i);
    }
  }

  listSources(): DatabaseSourceInfo[] {
    return this.sources;
  }

  getTotalGamesCount(): number {
    return this.games.length;
  }

  private resolveGamePgn(g: IndexedCompactGame): string | null {
    if (g.pgn) return g.pgn;
    if (g.blobPath && typeof g.pgnOffset === 'number' && typeof g.pgnLen === 'number') {
      return readShdbV3BlobText(g.blobPath, g.pgnOffset, g.pgnLen);
    }
    return null;
  }

  private resolveGameSans(g: IndexedCompactGame): string {
    if (g.sansLine) return g.sansLine;
    if (g.blobPath && typeof g.sansOffset === 'number' && typeof g.sansLen === 'number') {
      return readShdbV3BlobText(g.blobPath, g.sansOffset, g.sansLen);
    }
    return '';
  }

  getGamePgn(gameId: string): string | null {
    const g = this.gameById.get(gameId);
    if (!g) return null;
    return this.resolveGamePgn(g);
  }

  removeSource(sourceId: string): { ok: boolean; sources: DatabaseSourceInfo[] } {
    const idx = this.sources.findIndex((s) => s.id === sourceId);
    if (idx < 0) return { ok: false, sources: this.sources };

    const [removed] = this.sources.splice(idx, 1);
    const cachePath = path.join(this.storageDir, removed.cacheFile);
    if (fs.existsSync(cachePath)) {
      try {
        fs.unlinkSync(cachePath);
      } catch {
        // Ignore unlink errors
      }
    }

    this.games = this.games.filter((g) => g.sourceId !== sourceId);
    this.rebuildIndexes();
    this.saveManifest();
    return { ok: true, sources: this.sources };
  }

  cancelImport(): void {
    this.activeImportCanceled = true;
    if (this.activeWorker) {
      this.activeWorker.postMessage({ type: 'cancel' });
    }
  }

  async addGamePgn(
    pgnText: string,
    sourceName = 'Broadcast Captures'
  ): Promise<{ ok: boolean; gameId?: string; source?: DatabaseSourceInfo; error?: string }> {
    const task = this.addGameQueue.then(() => this.runAddGamePgn(pgnText, sourceName));
    this.addGameQueue = task.catch(() => undefined);
    return task;
  }

  private async runAddGamePgn(
    pgnText: string,
    sourceName = 'Broadcast Captures'
  ): Promise<{ ok: boolean; gameId?: string; source?: DatabaseSourceInfo; error?: string }> {
    if (this.initPromise) {
      await this.initPromise;
    } else if (fs.existsSync(this.manifestPath)) {
      await this.init();
    }

    const cleanedPgn = (pgnText ?? '').replace(/^\uFEFF/, '').trim();
    if (!cleanedPgn) {
      return { ok: false, error: 'Invalid or empty PGN.' };
    }

    const sourceId = 'broadcast_captures';
    const cacheFile = 'broadcast_captures.shdb';
    const cachePath = path.join(this.storageDir, cacheFile);

    const indexed = await indexPgnStringFast({
      pgnText: cleanedPgn,
      sourceId,
      sourceName,
    });
    if (indexed.length === 0) {
      return { ok: false, error: 'Invalid or empty PGN.' };
    }

    const stampedNewGames = indexed.map((g) => ({
      ...g,
      id: `broadcast_captures_${Date.now()}_${++this.addGameSeq}`,
    }));

    const existingHydrated = this.games
      .filter((g) => g.sourceId === sourceId)
      .map((g) => ({
        ...g,
        pgn: this.resolveGamePgn(g) ?? '',
        sansLine: this.resolveGameSans(g),
      }));

    const combinedGames = [...stampedNewGames, ...existingHydrated];
    writeShdbV3File(cachePath, combinedGames);
    const pagedGames = await loadShdbV3Metadata(cachePath);

    const existingSrcIdx = this.sources.findIndex((s) => s.id === sourceId);
    const sourceInfo: DatabaseSourceInfo = {
      id: sourceId,
      name: sourceName,
      fileName: sourceName,
      gameCount: pagedGames.length,
      addedAt: existingSrcIdx >= 0 ? this.sources[existingSrcIdx].addedAt : Date.now(),
      isBuiltIn: false,
      cacheFile,
      needsPositionIndex: false,
    };
    if (existingSrcIdx >= 0) {
      this.sources[existingSrcIdx] = sourceInfo;
    } else {
      this.sources = [sourceInfo, ...this.sources];
    }

    this.replaceSourceGamesInMemory(sourceId, pagedGames);
    this.saveManifest();

    return {
      ok: true,
      gameId: stampedNewGames[0].id,
      source: sourceInfo,
    };
  }

  async importPgnText(params: {
    pgnText: string;
    sourceName: string;
    sourceId?: string;
    replaceExisting?: boolean;
  }): Promise<{
    ok: boolean;
    source?: DatabaseSourceInfo;
    gameCount?: number;
    error?: string;
  }> {
    const task = this.addGameQueue.then(() => this.runImportPgnText(params));
    this.addGameQueue = task.catch(() => undefined);
    return task;
  }

  private async runImportPgnText(params: {
    pgnText: string;
    sourceName: string;
    sourceId?: string;
    replaceExisting?: boolean;
  }): Promise<{
    ok: boolean;
    source?: DatabaseSourceInfo;
    gameCount?: number;
    error?: string;
  }> {
    if (this.initPromise) {
      await this.initPromise;
    } else if (fs.existsSync(this.manifestPath)) {
      await this.init();
    }

    const cleanedPgn = (params.pgnText ?? '').replace(/^\uFEFF/, '').trim();
    if (!cleanedPgn) {
      return { ok: false, error: 'Invalid or empty PGN.' };
    }

    const sanitizedId = params.sourceId
      ? params.sourceId
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, '_')
          .replace(/^_+|_+$/g, '')
      : '';
    const effectiveSourceId =
      sanitizedId || `db_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const sourceName = params.sourceName.trim() || 'Imported PGN';
    const cacheFile = `${effectiveSourceId}.shdb`;
    const cachePath = path.join(this.storageDir, cacheFile);

    const indexed = await indexPgnStringFast({
      pgnText: cleanedPgn,
      sourceId: effectiveSourceId,
      sourceName,
    });
    if (indexed.length === 0) {
      return { ok: false, error: 'No valid chess games found.' };
    }

    const stampedGames = indexed.map((g, idx) => ({
      ...g,
      id: `${effectiveSourceId}_${idx + 1}`,
      sourceId: effectiveSourceId,
      sourceName,
    }));

    writeShdbV3File(cachePath, stampedGames);
    const pagedGames = await loadShdbV3Metadata(cachePath);

    if (params.replaceExisting) {
      const legacyDuplicates = this.sources.filter(
        (s) => s.fileName === sourceName && s.id !== effectiveSourceId
      );
      if (legacyDuplicates.length > 0) {
        const dupIds = new Set(legacyDuplicates.map((s) => s.id));
        for (const dup of legacyDuplicates) {
          const dupCachePath = path.join(this.storageDir, dup.cacheFile);
          if (fs.existsSync(dupCachePath)) {
            try {
              fs.unlinkSync(dupCachePath);
            } catch {
              // ignore unlink error
            }
          }
        }
        this.sources = this.sources.filter((s) => !dupIds.has(s.id));
        this.games = this.games.filter((g) => !dupIds.has(g.sourceId));
      }
    }

    const sourceInfo: DatabaseSourceInfo = {
      id: effectiveSourceId,
      name: sourceName,
      fileName: sourceName,
      gameCount: pagedGames.length,
      addedAt: Date.now(),
      isBuiltIn: false,
      cacheFile,
      needsPositionIndex: false,
    };

    const existingIdx = this.sources.findIndex((s) => s.id === effectiveSourceId);
    if (existingIdx >= 0) {
      this.sources[existingIdx] = sourceInfo;
    } else {
      this.sources = [sourceInfo, ...this.sources];
    }

    this.replaceSourceGamesInMemory(effectiveSourceId, pagedGames);
    this.saveManifest();

    return {
      ok: true,
      source: sourceInfo,
      gameCount: pagedGames.length,
    };
  }

  async importPgnFile(
    filePath: string,
    onProgress?: (prog: DatabaseImportProgress) => void
  ): Promise<{
    ok: boolean;
    canceled?: boolean;
    error?: string;
    source?: DatabaseSourceInfo;
    durationMs?: number;
  }> {
    this.cancelImport();
    this.activeImportCanceled = false;

    const baseName = path.basename(filePath);
    const sourceId = `db_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const cacheFile = `${sourceId}.shdb`;
    const outputCachePath = path.join(this.storageDir, cacheFile);
    const workerJsPath = path.join(__dirname, 'databaseWorker.js');

    // Stage 1 (Instant): Quickly split headers & moves asynchronously with live progress ticks
    const fileSizeBytes = fs.existsSync(filePath) ? fs.statSync(filePath).size : 0;
    if (fileSizeBytes > 0 && fileSizeBytes <= 128 * 1024 * 1024) {
      const quick = await quickScanPgnFileHeaders({
        filePath,
        sourceId,
        sourceName: baseName,
        isCanceled: () => this.activeImportCanceled,
        onProgress: (gamesParsed, percent, gamesPerSec) => {
          onProgress?.({
            phase: 'loading',
            sourceId,
            sourceName: baseName,
            gamesParsed,
            percent,
            gamesPerSec,
          });
        },
      });
      if (quick.canceled) {
        return { ok: false, canceled: true };
      }
      if (quick.games.length === 0) {
        return { ok: false, error: 'No valid chess games found in file.' };
      }

      const quickSource: DatabaseSourceInfo = {
        id: sourceId,
        name: baseName,
        fileName: baseName,
        gameCount: quick.games.length,
        addedAt: Date.now(),
        isBuiltIn: false,
        cacheFile,
        sourceFilePath: filePath,
        needsPositionIndex: true,
      };
      // Immediately persist Stage 1 cache on disk so closing Shamata right after import NEVER loses the database!
      try {
        const stage1Compressed = encodeShdbCompressed(quick.games);
        const stage1Tmp = `${outputCachePath}.${process.pid}.${Date.now()}.stage1.tmp`;
        fs.writeFileSync(stage1Tmp, stage1Compressed);
        fs.renameSync(stage1Tmp, outputCachePath);
      } catch (err) {
        this.logDb(`Stage 1 cache write failed for ${baseName}: ${String(err)}`);
      }

      this.sources = [quickSource, ...this.sources];
      this.appendGamesToMemory(quick.games, true);
      this.saveManifest();
      this.logDb(
        `importPgnFile stage1 saved: ${baseName} games=${quick.games.length} cache=${cacheFile}`
      );

      // Stage 2 (Background Worker): Build full 53-bit bitboard position & pawn hashes and save gzip cache
      if (fs.existsSync(workerJsPath)) {
        void this.runBackgroundPositionWorker(
          workerJsPath,
          filePath,
          sourceId,
          baseName,
          outputCachePath,
          onProgress
        );
      } else {
        // Test / dev fallback
        const res = await indexPgnFileStreaming({
          filePath,
          sourceId,
          sourceName: baseName,
        });
        if (!res.canceled && res.games.length > 0) {
          writeShdbV3File(outputCachePath, res.games);
          const pagedGames = await loadShdbV3Metadata(outputCachePath);
          quickSource.needsPositionIndex = false;
          this.replaceSourceGamesInMemory(sourceId, pagedGames);
          this.saveManifest();
        }
      }

      return {
        ok: true,
        source: quickSource,
        durationMs: quick.durationMs,
      };
    }

    // Streaming Worker path for gigantic files (>128 MB)
    const workerOk = await this.runBackgroundPositionWorker(
      workerJsPath,
      filePath,
      sourceId,
      baseName,
      outputCachePath,
      onProgress,
      true
    );
    if (!workerOk.ok) {
      return {
        ok: false,
        canceled: workerOk.canceled,
        error: workerOk.error,
      };
    }

    const src = this.sources.find((s) => s.id === sourceId);
    return {
      ok: true,
      source: src,
      durationMs: workerOk.durationMs,
    };
  }

  private replaceSourceGamesInMemory(sourceId: string, fullGames: IndexedCompactGame[]): void {
    const others = this.games.filter((g) => g.sourceId !== sourceId);
    this.games = [...fullGames, ...others];
    this.rebuildIndexes();
  }

  private async runBackgroundPositionWorker(
    workerJsPath: string,
    filePath: string,
    sourceId: string,
    baseName: string,
    outputCachePath: string,
    onProgress?: (prog: DatabaseImportProgress) => void,
    isHugeCreate = false
  ): Promise<{ ok: boolean; canceled?: boolean; error?: string; durationMs?: number }> {
    const res = await new Promise<{
      ok: boolean;
      canceled?: boolean;
      error?: string;
      gamesCount: number;
      durationMs: number;
    }>((resolve) => {
      const worker = new Worker(workerJsPath, {
        workerData: {
          filePath,
          sourceId,
          sourceName: baseName,
          outputCachePath,
        },
      });
      this.activeWorker = worker;

      worker.on(
        'message',
        (msg: {
          type: string;
          phase?: DatabaseImportProgress['phase'];
          gamesParsed?: number;
          percent?: number;
          gamesPerSec?: number;
          gamesCount?: number;
          durationMs?: number;
          error?: string;
        }) => {
          if (msg.type === 'progress') {
            onProgress?.({
              phase: msg.phase ?? 'indexing',
              sourceId,
              sourceName: baseName,
              gamesParsed: msg.gamesParsed ?? 0,
              percent: msg.percent ?? 0,
              gamesPerSec: msg.gamesPerSec ?? 0,
            });
          } else if (msg.type === 'done') {
            resolve({
              ok: true,
              gamesCount: msg.gamesCount ?? 0,
              durationMs: msg.durationMs ?? 0,
            });
          } else if (msg.type === 'canceled') {
            resolve({ ok: false, canceled: true, gamesCount: 0, durationMs: 0 });
          } else if (msg.type === 'error') {
            resolve({ ok: false, error: msg.error, gamesCount: 0, durationMs: 0 });
          }
        }
      );

      worker.on('error', (err) => {
        resolve({ ok: false, error: err.message, gamesCount: 0, durationMs: 0 });
      });

      worker.on('exit', (code) => {
        if (this.activeWorker === worker) this.activeWorker = null;
        if (code !== 0) {
          resolve({ ok: false, error: `Worker exited with code ${code}`, gamesCount: 0, durationMs: 0 });
        }
      });
    });

    this.activeWorker = null;
    if (!res.ok) {
      // Only delete cache if this was a brand-new huge file (>128MB) with no Stage-1 cache
      if (isHugeCreate && fs.existsSync(outputCachePath)) {
        fs.unlinkSync(outputCachePath);
      }
      return { ok: false, canceled: res.canceled, error: res.error };
    }

    if (fs.existsSync(outputCachePath)) {
      const loadedGames = await loadShdbV3Metadata(outputCachePath);

      if (isHugeCreate) {
        const sourceInfo: DatabaseSourceInfo = {
          id: sourceId,
          name: baseName,
          fileName: baseName,
          gameCount: loadedGames.length,
          addedAt: Date.now(),
          isBuiltIn: false,
          cacheFile: path.basename(outputCachePath),
          sourceFilePath: filePath,
          needsPositionIndex: false,
        };
        this.sources = [sourceInfo, ...this.sources];
      } else {
        const existingSrc = this.sources.find((s) => s.id === sourceId);
        if (existingSrc) {
          existingSrc.gameCount = loadedGames.length;
          existingSrc.needsPositionIndex = false;
        }
      }

      this.replaceSourceGamesInMemory(sourceId, loadedGames);
      this.saveManifest();
    }

    onProgress?.({
      phase: 'loading',
      sourceId,
      sourceName: baseName,
      gamesParsed: res.gamesCount,
      percent: 100,
      gamesPerSec: 0,
    });

    return { ok: true, durationMs: res.durationMs };
  }

  async queryPosition(
    fen: string,
    options?: { minElo?: number; sourceId?: string }
  ): Promise<{
    moveStats: BackendPositionMoveStat[];
    matchingCount: number;
  }> {
    const rt = await getChessopsRuntime();
    const hashes = hashPositionAndPawnsFromFen(rt, fen);
    if (!hashes) return { moveStats: [], matchingCount: 0 };

    const hits = this.posLookup.get(hashes.posHash);
    if (!hits || hits.length === 0) return { moveStats: [], matchingCount: 0 };

    const minElo = typeof options?.minElo === 'number' && options.minElo > 0 ? options.minElo : 0;
    const rawSource = options?.sourceId?.trim();
    const hasSourceFilter = Boolean(rawSource && rawSource !== 'all');
    const matchesId = hasSourceFilter && this.sources.some((s) => s.id === rawSource);
    const matchesName =
      !matchesId && hasSourceFilter && this.sources.some((s) => s.name === rawSource);

    let matchingCount = 0;
    const seenGames = new Set<number>();
    const statMap = new Map<
      string,
      {
        san: string;
        games: number;
        whiteWins: number;
        draws: number;
        blackWins: number;
        eloSum: number;
        eloCount: number;
        lastYear?: number;
      }
    >();

    for (let i = 0; i < hits.length; i++) {
      const packed = hits[i];
      const gameIdx = Math.floor(packed / 8192);
      if (seenGames.has(gameIdx)) continue;
      seenGames.add(gameIdx);

      const plyIdx = packed % 8192;
      const g = this.games[gameIdx];
      if (!g) continue;

      if (hasSourceFilter) {
        if (matchesId) {
          if (g.sourceId !== rawSource) continue;
        } else if (matchesName) {
          if (g.sourceName !== rawSource) continue;
        } else if (g.sourceId !== rawSource && g.sourceName !== rawSource) {
          continue;
        }
      }

      if (minElo > 0 && getGameAvgElo(g) < minElo) continue;

      matchingCount += 1;

      // Extract the move played at plyIdx cleanly from sansLine (or on-disk SHDB v3 blob)
      const sansLine = plyIdx < g.plyCount ? this.resolveGameSans(g) : '';
      const san = sansLine ? sansLine.split(' ')[plyIdx] : '';
      if (!san) continue;

      let entry = statMap.get(san);
      if (!entry) {
        entry = {
          san,
          games: 0,
          whiteWins: 0,
          draws: 0,
          blackWins: 0,
          eloSum: 0,
          eloCount: 0,
        };
        statMap.set(san, entry);
      }

      entry.games += 1;
      if (g.result === '1-0') entry.whiteWins += 1;
      else if (g.result === '0-1') entry.blackWins += 1;
      else if (g.result === '1/2-1/2') entry.draws += 1;

      const avg = getGameAvgElo(g);
      if (avg > 1000) {
        entry.eloSum += avg;
        entry.eloCount += 1;
      }

      const yr = extractYearFromDate(g.date);
      if (yr !== undefined && (entry.lastYear === undefined || yr > entry.lastYear)) {
        entry.lastYear = yr;
      }
    }

    const moveStats: BackendPositionMoveStat[] = Array.from(statMap.values())
      .sort((a, b) => b.games - a.games)
      .slice(0, 40)
      .map((e) => ({
        san: e.san,
        uci: '',
        games: e.games,
        whiteWins: e.whiteWins,
        draws: e.draws,
        blackWins: e.blackWins,
        avgElo: e.eloCount > 0 ? Math.round(e.eloSum / e.eloCount) : undefined,
        lastYear: e.lastYear,
      }));

    return {
      moveStats,
      matchingCount,
    };
  }

  async queryGames(req: DatabaseBackendQueryRequest): Promise<DatabaseBackendQueryResponse> {
    let candidateIndices: number[] | null = null;

    if (req.scope === 'position' || req.scope === 'pawns') {
      const rt = await getChessopsRuntime();
      const hashes = hashPositionAndPawnsFromFen(rt, req.fen);
      if (!hashes) {
        return { items: [], totalMatching: 0, totalAll: this.games.length };
      }
      if (req.scope === 'position') {
        const hits = this.posLookup.get(hashes.posHash);
        if (!hits || hits.length === 0) {
          return { items: [], totalMatching: 0, totalAll: this.games.length };
        }
        const unique = new Set<number>();
        for (let i = 0; i < hits.length; i++) {
          unique.add(Math.floor(hits[i] / 8192));
        }
        candidateIndices = Array.from(unique);
      } else {
        const set = this.pawnLookup.get(hashes.pawnHash);
        if (!set || set.size === 0) {
          return { items: [], totalMatching: 0, totalAll: this.games.length };
        }
        candidateIndices = Array.from(set);
      }
    }

    const q = req.query.trim().toLowerCase();
    const ecoQ = req.ecoFilter.trim().toLowerCase();
    const requiredMatFlag =
      req.materialPattern && req.materialPattern !== 'all'
        ? MATERIAL_PATTERN_KEY_TO_FLAG[req.materialPattern]
        : 0;
    const matched: IndexedCompactGame[] = [];

    const checkAndPush = (g: IndexedCompactGame) => {
      if (req.scope === 'annotated' && !g.hasAnnotations) return;
      if (requiredMatFlag && ((g.materialFlags ?? 0) & requiredMatFlag) === 0) return;
      if (req.sourceName && req.sourceName !== 'all' && g.sourceName !== req.sourceName) return;
      if (req.result && req.result !== 'all' && g.result !== req.result) return;
      if (req.minElo > 0 && getGameAvgElo(g) < req.minElo) return;
      if (ecoQ && !(g.eco ?? '').toLowerCase().startsWith(ecoQ)) return;
      if (q) {
        const hay =
          `${g.white} ${g.black} ${g.event ?? ''} ${g.eco ?? ''} ${g.opening ?? ''} ${g.movesPreview}`.toLowerCase();
        if (!hay.includes(q)) return;
      }
      matched.push(g);
    };

    if (candidateIndices) {
      for (let i = 0; i < candidateIndices.length; i++) {
        const g = this.games[candidateIndices[i]];
        if (g) checkAndPush(g);
      }
    } else {
      for (let i = 0; i < this.games.length; i++) {
        checkAndPush(this.games[i]);
      }
    }

    if (req.sortBy === 'index') {
      if (req.sortDir === 'desc') matched.reverse();
    } else {
      const dir = req.sortDir === 'asc' ? 1 : -1;
      matched.sort((a, b) => {
        switch (req.sortBy) {
          case 'white':
            return a.white.localeCompare(b.white) * dir;
          case 'black':
            return a.black.localeCompare(b.black) * dir;
          case 'elo':
            return (getGameAvgElo(a) - getGameAvgElo(b)) * dir;
          case 'result':
            return a.result.localeCompare(b.result) * dir;
          case 'eco':
            return (a.eco ?? '').localeCompare(b.eco ?? '') * dir;
          case 'moves':
            return (a.plyCount - b.plyCount) * dir;
          case 'event':
            return (a.event ?? '').localeCompare(b.event ?? '') * dir;
          case 'date':
            return (a.date ?? '').localeCompare(b.date ?? '') * dir;
          default:
            return 0;
        }
      });
    }

    const totalMatching = matched.length;
    const slice = matched.slice(req.offset, req.offset + req.limit);
    return {
      items: slice.map(toSummary),
      totalMatching,
      totalAll: this.games.length,
    };
  }

  listPlayers(query: string, limit = 30): Array<{ name: string; games: number; maxElo: number }> {
    const q = query.trim().toLowerCase();
    const counts = new Map<string, { games: number; maxElo: number }>();

    for (let i = 0; i < this.games.length; i++) {
      const g = this.games[i];
      if (!q || g.white.toLowerCase().includes(q)) {
        const cur = counts.get(g.white) ?? { games: 0, maxElo: 0 };
        cur.games += 1;
        cur.maxElo = Math.max(cur.maxElo, Number(g.whiteElo) || 0);
        counts.set(g.white, cur);
      }
      if (!q || g.black.toLowerCase().includes(q)) {
        const cur = counts.get(g.black) ?? { games: 0, maxElo: 0 };
        cur.games += 1;
        cur.maxElo = Math.max(cur.maxElo, Number(g.blackElo) || 0);
        counts.set(g.black, cur);
      }
    }

    return Array.from(counts.entries())
      .map(([name, info]) => ({ name, games: info.games, maxElo: info.maxElo }))
      .sort((a, b) => b.games - a.games || b.maxElo - a.maxElo)
      .slice(0, limit);
  }

  async profileOpponent(req: {
    playerName: string;
    color: 'all' | 'w' | 'b';
    currentFen?: string;
  }) {
    const target = req.playerName.trim().toLowerCase();
    if (!target) {
      return {
        playerName: '',
        totalGames: 0,
        asWhiteGames: 0,
        asBlackGames: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        winPct: 0,
        drawPct: 0,
        lossPct: 0,
        avgPlayerElo: null,
        avgOpponentElo: null,
        ecoStats: [],
        positionMoves: [],
        recentGames: [],
      };
    }

    const posHitMap = new Map<number, string>();
    if (req.currentFen) {
      const rt = await getChessopsRuntime();
      const hashes = hashPositionAndPawnsFromFen(rt, req.currentFen);
      if (hashes) {
        const hits = this.posLookup.get(hashes.posHash);
        if (hits) {
          for (let i = 0; i < hits.length; i++) {
            const gameIdx = Math.floor(hits[i] / 8192);
            const ply = hits[i] % 8192;
            if (!posHitMap.has(gameIdx)) {
              const g = this.games[gameIdx];
              const sansLine = g ? this.resolveGameSans(g) : '';
              const san = sansLine ? sansLine.split(' ')[ply] ?? '' : '';
              if (san) posHitMap.set(gameIdx, san);
            }
          }
        }
      }
    }

    let totalGames = 0;
    let asWhiteGames = 0;
    let asBlackGames = 0;
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let pEloSum = 0;
    let pEloCnt = 0;
    let oEloSum = 0;
    let oEloCnt = 0;

    const ecoMap = new Map<
      string,
      {
        eco: string;
        opening: string;
        color: 'w' | 'b';
        games: number;
        wins: number;
        draws: number;
        losses: number;
        latestDate: string;
      }
    >();
    const posMoveMap = new Map<
      string,
      { san: string; games: number; wins: number; draws: number; losses: number }
    >();
    const matchedGames: IndexedCompactGame[] = [];

    for (let i = 0; i < this.games.length; i++) {
      const g = this.games[i];
      const matchesWhite = g.white.toLowerCase().includes(target);
      const matchesBlack = g.black.toLowerCase().includes(target);
      if (!matchesWhite && !matchesBlack) continue;

      const playedColor: 'w' | 'b' | null =
        req.color === 'w'
          ? matchesWhite
            ? 'w'
            : null
          : req.color === 'b'
            ? matchesBlack
              ? 'b'
              : null
            : matchesWhite
              ? 'w'
              : 'b';
      if (!playedColor) continue;

      totalGames += 1;
      matchedGames.push(g);
      if (playedColor === 'w') asWhiteGames += 1;
      else asBlackGames += 1;

      const pElo = Number(playedColor === 'w' ? g.whiteElo : g.blackElo);
      const oElo = Number(playedColor === 'w' ? g.blackElo : g.whiteElo);
      if (pElo > 1000) {
        pEloSum += pElo;
        pEloCnt += 1;
      }
      if (oElo > 1000) {
        oEloSum += oElo;
        oEloCnt += 1;
      }

      const isWin =
        (playedColor === 'w' && g.result === '1-0') ||
        (playedColor === 'b' && g.result === '0-1');
      const isDraw = g.result === '1/2-1/2';
      const isLoss =
        (playedColor === 'w' && g.result === '0-1') ||
        (playedColor === 'b' && g.result === '1-0');

      if (isWin) wins += 1;
      else if (isDraw) draws += 1;
      else if (isLoss) losses += 1;

      const ecoCode = g.eco || '—';
      const ecoKey = `${playedColor}_${ecoCode}`;
      let ecoEntry = ecoMap.get(ecoKey);
      if (!ecoEntry) {
        ecoEntry = {
          eco: ecoCode,
          opening: g.opening || ecoCode,
          color: playedColor,
          games: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          latestDate: g.date || '',
        };
        ecoMap.set(ecoKey, ecoEntry);
      }
      if (!ecoEntry.opening || ecoEntry.opening === ecoCode) {
        if (g.opening) ecoEntry.opening = g.opening;
      }
      ecoEntry.games += 1;
      if (isWin) ecoEntry.wins += 1;
      else if (isDraw) ecoEntry.draws += 1;
      else if (isLoss) ecoEntry.losses += 1;
      if (g.date && g.date > ecoEntry.latestDate) ecoEntry.latestDate = g.date;

      // Check move played by THIS opponent at currentFen
      const moveSan = posHitMap.get(i);
      const turnAtFen = req.currentFen?.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
      if (moveSan && playedColor === turnAtFen) {
        let pm = posMoveMap.get(moveSan);
        if (!pm) {
          pm = { san: moveSan, games: 0, wins: 0, draws: 0, losses: 0 };
          posMoveMap.set(moveSan, pm);
        }
        pm.games += 1;
        if (isWin) pm.wins += 1;
        else if (isDraw) pm.draws += 1;
        else if (isLoss) pm.losses += 1;
      }
    }

    const decided = Math.max(1, wins + draws + losses);
    const ecoStats = Array.from(ecoMap.values())
      .map((e) => {
        const dec = Math.max(1, e.wins + e.draws + e.losses);
        const scorePct = Math.round(((e.wins + e.draws * 0.5) / dec) * 100);
        return {
          ...e,
          scorePct,
          isVulnerability: e.games >= 2 && scorePct <= 42,
        };
      })
      .sort((a, b) => b.games - a.games)
      .slice(0, 20);

    const positionMoves = Array.from(posMoveMap.values())
      .map((m) => {
        const dec = Math.max(1, m.wins + m.draws + m.losses);
        return {
          ...m,
          scorePct: Math.round(((m.wins + m.draws * 0.5) / dec) * 100),
        };
      })
      .sort((a, b) => b.games - a.games)
      .slice(0, 15);

    const recentGames = matchedGames
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
      .slice(0, 35)
      .map(toSummary);

    return {
      playerName: req.playerName.trim(),
      totalGames,
      asWhiteGames,
      asBlackGames,
      wins,
      draws,
      losses,
      winPct: Math.round((wins / decided) * 100),
      drawPct: Math.round((draws / decided) * 100),
      lossPct: Math.round((losses / decided) * 100),
      avgPlayerElo: pEloCnt > 0 ? Math.round(pEloSum / pEloCnt) : null,
      avgOpponentElo: oEloCnt > 0 ? Math.round(oEloSum / oEloCnt) : null,
      ecoStats,
      positionMoves,
      recentGames,
    };
  }

  /**
   * Loads up to `limit` most recent games (with full PGN text from disk) for a player
   * to feed the offline SHDB v3 Style & Error Report.
   */
  getPlayerDiagnosticGames(req: {
    playerName: string;
    color: 'all' | 'w' | 'b';
    limit?: number;
  }): Array<{
    id: string;
    white: string;
    black: string;
    whiteElo?: string;
    blackElo?: string;
    result: string;
    date?: string;
    eco?: string;
    pgn: string;
  }> {
    const target = (req.playerName || '').trim().toLowerCase();
    const limit = Math.max(1, Math.min(300, req.limit ?? 150));
    const matches: IndexedCompactGame[] = [];

    for (let i = 0; i < this.games.length; i++) {
      const g = this.games[i];
      const matchesWhite = !target || g.white.toLowerCase().includes(target);
      const matchesBlack = !target || g.black.toLowerCase().includes(target);
      if (!matchesWhite && !matchesBlack) continue;
      if (req.color === 'w' && !matchesWhite) continue;
      if (req.color === 'b' && !matchesBlack) continue;
      matches.push(g);
    }

    matches.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
    const out: Array<{
      id: string;
      white: string;
      black: string;
      whiteElo?: string;
      blackElo?: string;
      result: string;
      date?: string;
      eco?: string;
      pgn: string;
    }> = [];

    for (const g of matches) {
      if (out.length >= limit) break;
      const pgn = this.getGamePgn(g.id);
      if (!pgn) continue;
      out.push({
        id: g.id,
        white: g.white,
        black: g.black,
        whiteElo: g.whiteElo ? String(g.whiteElo) : undefined,
        blackElo: g.blackElo ? String(g.blackElo) : undefined,
        result: g.result,
        date: g.date || undefined,
        eco: g.eco || undefined,
        pgn,
      });
    }

    return out;
  }

  /**
   * Scans a repertoire chapter's nodes against the entire persistent database library
   * to detect (1) Novelty points (first repertoire move with 0 DB games) and
   * (2) Fresh uncovered opponent deviations played in the database.
   */
  async scanRepertoireNovelties(req: {
    positions: Array<{
      nodeId: string;
      fen: string;
      pathSan: string;
      repertoireChildSans: string[];
      isOpponentTurn: boolean;
    }>;
    minGames?: number;
    minElo?: number;
    minYear?: number;
  }): Promise<{
    scannedPositions: number;
    totalDbGames: number;
    novelties: Array<{
      nodeId: string;
      fen: string;
      pathSan: string;
      repertoireMoveSan: string;
      parentDbGames: number;
    }>;
    uncoveredDeviations: Array<{
      nodeId: string;
      fen: string;
      pathSan: string;
      dbMoveSan: string;
      games: number;
      latestDate: string;
      maxElo: number;
      sampleGameId: string;
      samplePlayers: string;
    }>;
  }> {
    const rt = await getChessopsRuntime();
    const novelties: Array<{
      nodeId: string;
      fen: string;
      pathSan: string;
      repertoireMoveSan: string;
      parentDbGames: number;
    }> = [];
    const uncoveredDeviations: Array<{
      nodeId: string;
      fen: string;
      pathSan: string;
      dbMoveSan: string;
      games: number;
      latestDate: string;
      maxElo: number;
      sampleGameId: string;
      samplePlayers: string;
    }> = [];

    for (const item of req.positions) {
      const hashes = hashPositionAndPawnsFromFen(rt, item.fen);
      if (!hashes) continue;
      const hits = this.posLookup.get(hashes.posHash);
      if (!hits || hits.length === 0) continue;

      const seenGames = new Set<number>();
      const dbMoves = new Map<
        string,
        {
          games: number;
          latestDate: string;
          maxElo: number;
          sampleGameId: string;
          samplePlayers: string;
        }
      >();

      for (let i = 0; i < hits.length; i++) {
        const packed = hits[i];
        const gameIdx = Math.floor(packed / 8192);
        if (seenGames.has(gameIdx)) continue;
        seenGames.add(gameIdx);

        const ply = packed % 8192;
        const g = this.games[gameIdx];
        if (!g || ply >= g.plyCount) continue;
        const san = this.resolveGameSans(g).split(' ')[ply];
        if (!san) continue;

        const elo = Math.round(getGameAvgElo(g));
        const date = g.date ?? '';
        let entry = dbMoves.get(san);
        if (!entry) {
          entry = {
            games: 0,
            latestDate: date,
            maxElo: elo,
            sampleGameId: g.id,
            samplePlayers: `${g.white} – ${g.black}`,
          };
          dbMoves.set(san, entry);
        }
        entry.games += 1;
        if (date > entry.latestDate || (date === entry.latestDate && elo > entry.maxElo)) {
          entry.latestDate = date;
          entry.maxElo = Math.max(entry.maxElo, elo);
          entry.sampleGameId = g.id;
          entry.samplePlayers = `${g.white} – ${g.black}`;
        }
      }

      const repSet = new Set(item.repertoireChildSans);

      // 1. Check for Novelty moves in our repertoire (parent reached in DB, our move has 0 DB games)
      for (const repSan of item.repertoireChildSans) {
        if (!dbMoves.has(repSan)) {
          novelties.push({
            nodeId: item.nodeId,
            fen: item.fen,
            pathSan: item.pathSan,
            repertoireMoveSan: repSan,
            parentDbGames: seenGames.size,
          });
        }
      }

      // 2. Check for Uncovered DB deviations (especially on opponent's turn!)
      if (item.isOpponentTurn) {
        for (const [dbSan, info] of dbMoves.entries()) {
          if (!repSet.has(dbSan)) {
            uncoveredDeviations.push({
              nodeId: item.nodeId,
              fen: item.fen,
              pathSan: item.pathSan,
              dbMoveSan: dbSan,
              games: info.games,
              latestDate: info.latestDate,
              maxElo: info.maxElo,
              sampleGameId: info.sampleGameId,
              samplePlayers: info.samplePlayers,
            });
          }
        }
      }
    }

    const minGames = Math.max(0, req.minGames ?? 0);
    const minElo = Math.max(0, req.minElo ?? 0);
    const minYear = Math.max(0, req.minYear ?? 0);
    const filteredDeviations = uncoveredDeviations.filter((item) => {
      if (item.games < minGames) return false;
      if (minElo > 0 && item.maxElo < minElo) return false;
      if (minYear > 0) {
        const yr = parseInt(item.latestDate.slice(0, 4), 10);
        if (!Number.isFinite(yr) || yr < minYear) return false;
      }
      return true;
    });

    filteredDeviations.sort(
      (a, b) =>
        b.latestDate.localeCompare(a.latestDate) || b.games - a.games || b.maxElo - a.maxElo
    );

    return {
      scannedPositions: req.positions.length,
      totalDbGames: this.games.length,
      novelties: novelties.slice(0, 25),
      uncoveredDeviations: filteredDeviations.slice(0, 30),
    };
  }
}
