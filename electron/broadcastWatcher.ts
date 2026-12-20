import * as fs from 'fs';
import * as path from 'path';

export interface BroadcastPgnUpdatePayload {
  filePath: string;
  pgnText: string;
  updatedAt: number;
  error?: string;
}

function computeContentHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function readStablePgnFile(
  filePath: string,
  retries = 2
): Promise<{ ok: boolean; pgnText: string; error?: string }> {
  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) {
      return { ok: false, pgnText: '', error: 'Watched path is not a file.' };
    }
    if (stat.size === 0 && retries > 0) {
      await sleep(60);
      return readStablePgnFile(filePath, retries - 1);
    }

    const raw = (await fs.promises.readFile(filePath, 'utf-8')).replace(/^\uFEFF/, '');
    const statAfter = await fs.promises.stat(filePath);
    if ((statAfter.size !== stat.size || (statAfter.size > 0 && !raw.trim())) && retries > 0) {
      await sleep(60);
      return readStablePgnFile(filePath, retries - 1);
    }

    return { ok: true, pgnText: raw };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (retries > 0 && (code === 'ENOENT' || code === 'EBUSY' || code === 'EPERM')) {
      await sleep(60);
      return readStablePgnFile(filePath, retries - 1);
    }
    return {
      ok: false,
      pgnText: '',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export class BroadcastPgnFileWatcher {
  private watcher: fs.FSWatcher | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private watchedPath: string | null = null;
  private lastHash = '';
  private lastMtimeMs = 0;
  private lastSize = -1;
  private onUpdateCb: ((payload: BroadcastPgnUpdatePayload) => void) | null = null;
  private stopped = true;
  private reading = false;
  private pendingReload = false;
  private watchGeneration = 0;

  getWatchedFilePath(): string | null {
    return this.watchedPath;
  }

  async start(
    filePath: string,
    onUpdate: (payload: BroadcastPgnUpdatePayload) => void
  ): Promise<{ ok: boolean; filePath?: string; pgnText?: string; error?: string }> {
    this.stop();

    const trimmed = (filePath ?? '').trim();
    if (!trimmed) {
      return { ok: false, error: 'No file path provided.' };
    }

    const resolved = path.resolve(trimmed);
    const ext = path.extname(resolved).toLowerCase();
    if (ext !== '.pgn' && ext !== '.txt') {
      return { ok: false, error: 'Only .pgn or .txt files are supported.' };
    }

    if (!fs.existsSync(resolved)) {
      return { ok: false, error: 'PGN watch file not found.' };
    }

    const gen = ++this.watchGeneration;
    this.stopped = false;

    const initial = await readStablePgnFile(resolved);
    if (this.stopped || this.watchGeneration !== gen) {
      return { ok: false, error: 'Watcher stopped.' };
    }
    if (!initial.ok) {
      this.stopped = true;
      return { ok: false, error: initial.error ?? 'Unable to read PGN file.' };
    }

    this.watchedPath = resolved;
    this.onUpdateCb = onUpdate;
    this.lastHash = computeContentHash(initial.pgnText);

    try {
      const stat = fs.statSync(resolved);
      this.lastMtimeMs = stat.mtimeMs;
      this.lastSize = stat.size;
    } catch {
      this.lastMtimeMs = 0;
      this.lastSize = initial.pgnText.length;
    }

    onUpdate({
      filePath: resolved,
      pgnText: initial.pgnText,
      updatedAt: Date.now(),
    });

    if (this.stopped || this.watchGeneration !== gen) {
      return { ok: false, error: 'Watcher stopped.' };
    }

    this.armFsWatch(resolved);
    this.pollTimer = setInterval(() => {
      void this.checkStatFallback();
    }, 2000);
    if (typeof this.pollTimer.unref === 'function') {
      this.pollTimer.unref();
    }

    return {
      ok: true,
      filePath: resolved,
      pgnText: initial.pgnText,
    };
  }

  private armFsWatch(targetPath: string): void {
    if (this.stopped || this.watchedPath !== targetPath) return;
    if (this.watcher) {
      try {
        this.watcher.close();
      } catch {
        // ignore
      }
      this.watcher = null;
    }
    try {
      const w = fs.watch(targetPath, { persistent: false }, () => {
        this.scheduleReload();
      });
      w.on('error', () => {
        if (this.watcher === w) {
          try {
            w.close();
          } catch {
            // ignore
          }
          this.watcher = null;
        }
      });
      this.watcher = w;
    } catch {
      this.watcher = null;
    }
  }

  private scheduleReload(): void {
    if (this.stopped) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.reloadAndEmitIfChanged();
    }, 250);
  }

  private async checkStatFallback(): Promise<void> {
    if (this.stopped || !this.watchedPath) return;
    try {
      const stat = await fs.promises.stat(this.watchedPath);
      if (!this.watcher) {
        this.armFsWatch(this.watchedPath);
      }
      if (stat.mtimeMs !== this.lastMtimeMs || stat.size !== this.lastSize) {
        this.lastMtimeMs = stat.mtimeMs;
        this.lastSize = stat.size;
        await this.reloadAndEmitIfChanged();
      }
    } catch {
      // Transient ENOENT during Windows atomic file replace; next tick will re-arm
    }
  }

  private async reloadAndEmitIfChanged(): Promise<void> {
    if (this.stopped || !this.watchedPath || !this.onUpdateCb) return;
    if (this.reading) {
      this.pendingReload = true;
      return;
    }
    this.reading = true;
    const targetPath = this.watchedPath;
    try {
      const res = await readStablePgnFile(targetPath);
      if (this.stopped || this.watchedPath !== targetPath || !this.onUpdateCb) return;
      if (!res.ok) return;

      try {
        const stat = await fs.promises.stat(targetPath);
        this.lastMtimeMs = stat.mtimeMs;
        this.lastSize = stat.size;
      } catch {
        // ignore stat errors
      }

      const nextHash = computeContentHash(res.pgnText);
      if (nextHash !== this.lastHash) {
        this.lastHash = nextHash;
        this.onUpdateCb({
          filePath: targetPath,
          pgnText: res.pgnText,
          updatedAt: Date.now(),
        });
      }
    } finally {
      this.reading = false;
      if (this.pendingReload && !this.stopped && this.watchedPath === targetPath) {
        this.pendingReload = false;
        void this.reloadAndEmitIfChanged();
      } else {
        this.pendingReload = false;
      }
    }
  }

  stop(): void {
    this.watchGeneration += 1;
    this.stopped = true;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.watcher) {
      try {
        this.watcher.close();
      } catch {
        // ignore
      }
      this.watcher = null;
    }
    this.watchedPath = null;
    this.onUpdateCb = null;
    this.lastHash = '';
    this.lastMtimeMs = 0;
    this.lastSize = -1;
    this.reading = false;
    this.pendingReload = false;
  }
}
