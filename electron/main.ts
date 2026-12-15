import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  PersistentDatabaseEngine,
  type DatabaseBackendQueryRequest,
} from './databaseEngine';
import {
  downloadAndInstallBook,
  downloadAndInstallEngine,
  downloadAndInstallPgn,
  fetchOpenSourceCatalog,
} from './downloadHub';
import { checkForUpdates, downloadAndInstallUpdate } from './updater';
import { PolyglotBookManager } from './polyglotBook';
import {
  parseUciInfoLine,
  prettifyEngineName,
  probeUciEngine,
  scanDirectoryForUciEngines,
  UciMultiEngineManager,
  type BatchEvalRequestItem,
  type DiscoveredEngine,
  type EngineConfig,
} from './uciManager';

let mainWindow: BrowserWindow | null = null;
let uciManager: UciMultiEngineManager | null = null;
let dbEngine: PersistentDatabaseEngine | null = null;
let bookManager: PolyglotBookManager | null = null;

const DEFAULT_ENGINE_DIRS = [
  path.join(process.resourcesPath || '', 'resources', 'engines'),
  path.join(process.resourcesPath || '', 'engines'),
  path.join(app.getAppPath(), 'resources', 'engines'),
  path.join(process.cwd(), 'resources', 'engines'),
  path.join(process.cwd(), 'engines'),
];

const SHAMATA_DEFAULT_BOOK =
  [
    path.join(process.resourcesPath || '', 'resources', 'engines', 'books', 'gm2001.bin'),
    path.join(process.resourcesPath || '', 'engines', 'books', 'gm2001.bin'),
    path.join(app.getAppPath(), 'resources', 'engines', 'books', 'gm2001.bin'),
    path.join(process.cwd(), 'resources', 'engines', 'books', 'gm2001.bin'),
  ].find((p) => fs.existsSync(p)) ?? '';

const SHAMATA_APP_ICON =
  [
    path.join(process.resourcesPath || '', 'resources', 'icon.ico'),
    path.join(process.resourcesPath || '', 'icon.ico'),
    path.join(app.getAppPath(), 'resources', 'icon.ico'),
    path.join(process.cwd(), 'resources', 'icon.ico'),
    path.join(process.resourcesPath || '', 'resources', 'icon.png'),
    path.join(app.getAppPath(), 'resources', 'icon.png'),
    path.join(process.cwd(), 'resources', 'icon.png'),
  ].find((p) => fs.existsSync(p)) || undefined;

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1520,
    height: 940,
    minWidth: 1080,
    minHeight: 700,
    frame: false,
    backgroundColor: '#161514',
    title: 'Shamata',
    icon: SHAMATA_APP_ICON,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Enterprise hardening: block arbitrary popups and external window navigations
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedDev = Boolean(process.env.VITE_DEV_SERVER_URL) &&
      targetUrl.startsWith(process.env.VITE_DEV_SERVER_URL as string);
    if (!targetUrl.startsWith('file://') && !allowedDev) {
      event.preventDefault();
    }
  });

  const screenshotArg = process.argv.find((a) => a.startsWith('--verify-screenshot='));
  const verifyLight = process.argv.includes('--verify-light');
  const verifyActionArg = process.argv.find((a) => a.startsWith('--verify-action='));
  const verifyAction = verifyActionArg ? verifyActionArg.slice('--verify-action='.length) : '';
  if (screenshotArg) {
    const targetPath = screenshotArg.slice('--verify-screenshot='.length);
    mainWindow.webContents.once('did-finish-load', () => {
      if (verifyLight) {
        void mainWindow?.webContents.executeJavaScript(
          `if (localStorage.getItem('shamata.uiTheme.v1') !== 'light') { localStorage.setItem('shamata.uiTheme.v1', 'light'); location.reload(); }`
        );
      } else if (verifyAction === 'analysis') {
        setTimeout(() => {
          void mainWindow?.webContents.executeJavaScript(
            `(() => {
              const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Start');
              if (btn) btn.click();
            })()`
          );
        }, 1400);
      } else if (verifyAction === 'database') {
        setTimeout(() => {
          void mainWindow?.webContents.executeJavaScript(
            `(() => {
              const tabs = Array.from(document.querySelectorAll('.dv-tab'));
              const tab = tabs.find((el) => el.textContent?.includes('Database & Repertoire'));
              if (tab) {
                tab.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
                tab.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0 }));
                tab.click();
              }
              setTimeout(() => {
                const btn = Array.from(document.querySelectorAll('button')).find((b) =>
                  b.textContent?.includes('DB Browser')
                );
                if (btn) btn.click();
              }, 600);
            })()`
          );
        }, 1500);
      }
      setTimeout(async () => {
        try {
          if (mainWindow && !mainWindow.isDestroyed()) {
            const image = await mainWindow.webContents.capturePage();
            fs.writeFileSync(targetPath, image.toPNG());
          }
        } finally {
          uciManager?.disposeAll();
          app.quit();
        }
      }, verifyLight || verifyAction ? 5200 : 3200);
    });
  }

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function getOrCreateManager(): UciMultiEngineManager {
  if (!uciManager) {
    uciManager = new UciMultiEngineManager((states) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('uci:update', states);
      }
    });
  }
  return uciManager;
}

function getOrCreateDbEngine(): PersistentDatabaseEngine {
  if (!dbEngine) {
    const dbDir = path.join(os.homedir(), '.shamata-databases');
    dbEngine = new PersistentDatabaseEngine(dbDir);
  }
  return dbEngine;
}

function getOrCreateBookManager(): PolyglotBookManager {
  if (!bookManager) {
    const dbDir = path.join(os.homedir(), '.shamata-databases');
    bookManager = new PolyglotBookManager(dbDir);
    if (
      fs.existsSync(SHAMATA_DEFAULT_BOOK) &&
      !bookManager
        .listBooks()
        .some((b) => b.filePath.toLowerCase() === SHAMATA_DEFAULT_BOOK.toLowerCase())
    ) {
      try {
        bookManager.addBook(SHAMATA_DEFAULT_BOOK);
      } catch {
        // ignore invalid book
      }
    }
  }
  return bookManager;
}

function registerIpcHandlers(): void {
  ipcMain.handle('uci:discover', (_evt, customDir?: string): DiscoveredEngine[] => {
    const dirs = customDir ? [customDir, ...DEFAULT_ENGINE_DIRS] : DEFAULT_ENGINE_DIRS;
    const seenPaths = new Set<string>();
    const results: DiscoveredEngine[] = [];

    for (const dir of dirs) {
      for (const item of scanDirectoryForUciEngines(dir)) {
        const key = item.path.toLowerCase();
        if (!seenPaths.has(key)) {
          seenPaths.add(key);
          results.push(item);
        }
      }
    }
    return results;
  });

  ipcMain.handle('uci:selectExe', async (): Promise<DiscoveredEngine | null> => {
    if (!mainWindow) return null;

    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecteer UCI Schaakengine (.exe)',
      properties: ['openFile'],
      filters: [
        { name: 'UCI Executable', extensions: ['exe'] },
        { name: 'Alle bestanden', extensions: ['*'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const exePath = res.filePaths[0];
    return {
      name: prettifyEngineName(path.basename(exePath)),
      path: exePath,
    };
  });

  ipcMain.handle('uci:selectDir', async (): Promise<DiscoveredEngine[]> => {
    if (!mainWindow) return [];

    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Scan Map op UCI Schaakengines',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return [];
    return scanDirectoryForUciEngines(res.filePaths[0]);
  });

  ipcMain.handle('uci:selectSyzygyDir', async (): Promise<string | null> => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Syzygy Endgame Tablebase Folder',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('files:selectAnyFile', async (_evt, title?: string): Promise<string | null> => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: title || 'Select File',
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('uci:probeEngine', async (_evt, exePath: string) => {
    if (!exePath || typeof exePath !== 'string' || !path.isAbsolute(exePath)) {
      return { ok: false, path: String(exePath ?? ''), options: [], error: 'Invalid engine path.' };
    }
    try {
      if (!fs.statSync(exePath).isFile()) {
        return { ok: false, path: exePath, options: [], error: 'Engine path is not a file.' };
      }
    } catch {
      return { ok: false, path: exePath, options: [], error: 'Engine executable not found.' };
    }
    return probeUciEngine(exePath);
  });

  ipcMain.handle('uci:configure', (_evt, configs: EngineConfig[]) => {
    getOrCreateManager().configureEngines(configs);
  });

  ipcMain.handle(
    'uci:startAnalysis',
    (_evt, payload: { fen: string; isThreatSearch?: boolean; maxDepth?: number }) => {
      const clampedDepth = Math.max(1, Math.min(99, Number(payload.maxDepth ?? 38) || 38));
      getOrCreateManager().startAnalysis(
        String(payload.fen ?? ''),
        Boolean(payload.isThreatSearch),
        clampedDepth
      );
    }
  );

  ipcMain.handle('uci:stopAnalysis', () => {
    getOrCreateManager().stopAnalysis();
  });

  ipcMain.handle(
    'uci:playMove',
    async (
      _evt,
      payload: {
        sessionId?: string;
        engineId: string;
        enginePath: string;
        startFen?: string;
        uciMoves?: string[];
        fen: string;
        movetimeMs?: number;
        eloLimit?: number | null;
        customOptions?: Record<string, string | number | boolean>;
        isNewGame?: boolean;
      }
    ) => {
      return getOrCreateManager().playSingleMove(payload);
    }
  );

  ipcMain.handle('uci:forcePlayMoveNow', () => {
    getOrCreateManager().forcePlayMoveNow();
  });

  ipcMain.handle('uci:cancelPlayMove', () => {
    getOrCreateManager().cancelPlayMove();
  });

  ipcMain.handle('uci:disposePlayEngine', () => {
    getOrCreateManager().disposePlayEngine();
  });

  ipcMain.handle(
    'uci:requestHintMove',
    async (_evt, payload: { enginePath: string; fen: string; movetimeMs?: number }) => {
      return getOrCreateManager().requestHintMove(payload);
    }
  );

  ipcMain.handle(
    'uci:evalTopLines',
    async (
      _evt,
      payload: { enginePath: string; fen: string; multiPv: number; movetimeMs: number }
    ) => {
      return getOrCreateManager().evaluatePositionTopLines(payload);
    }
  );

  ipcMain.handle(
    'uci:batchReview',
    async (
      _evt,
      payload: {
        enginePath: string;
        items: BatchEvalRequestItem[];
        movetimeMs: number;
      }
    ) => {
      return getOrCreateManager().runBatchGameReview(
        payload.enginePath,
        payload.items,
        payload.movetimeMs,
        (completed, total) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('uci:batchProgress', { completed, total });
          }
        }
      );
    }
  );

  ipcMain.handle('uci:cancelBatch', () => {
    getOrCreateManager().cancelBatchReview();
  });

  ipcMain.handle('files:openPgn', async () => {
    if (!mainWindow) return null;
    try {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: 'Open PGN-bestand of Database',
        properties: ['openFile'],
        filters: [
          { name: 'PGN Schaakpartijen', extensions: ['pgn', 'txt'] },
          { name: 'Alle bestanden', extensions: ['*'] },
        ],
      });
      if (res.canceled || res.filePaths.length === 0) return null;
      const filePath = res.filePaths[0];
      const stat = fs.statSync(filePath);
      const MAX_SINGLE_OPEN_BYTES = 25 * 1024 * 1024;
      if (stat.size > MAX_SINGLE_OPEN_BYTES) {
        return {
          fileName: path.basename(filePath),
          content: '',
          tooLarge: true,
        };
      }
      const content = fs.readFileSync(filePath, 'utf-8');
      return {
        fileName: path.basename(filePath),
        content,
      };
    } catch {
      return null;
    }
  });

  ipcMain.handle(
    'files:savePgn',
    async (_evt, payload: { defaultName: string; content: string }) => {
      if (!mainWindow) return { saved: false, error: 'Venster niet beschikbaar.' };
      try {
        const rawName = (payload.defaultName || 'shamata-partij.pgn')
          .replace(/[<>:"/\\|?*]+/g, '_')
          .replace(/\s+/g, '_');
        const safeName = rawName.toLowerCase().endsWith('.pgn') ? rawName : `${rawName}.pgn`;
        const defaultDir = app.getPath('documents');

        const res = await dialog.showSaveDialog(mainWindow, {
          title: 'Partij / Analyse Opslaan als PGN',
          defaultPath: path.join(defaultDir, safeName),
          filters: [{ name: 'PGN Schaakbestand', extensions: ['pgn'] }],
        });
        if (res.canceled || !res.filePath) {
          return { saved: false, canceled: true };
        }
        fs.writeFileSync(res.filePath, payload.content, 'utf-8');
        return { saved: true, filePath: res.filePath };
      } catch (err) {
        return {
          saved: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  );

  ipcMain.handle(
    'files:exportPdf',
    async (_evt, payload: { defaultName: string; htmlContent: string }) => {
      if (!mainWindow) return { saved: false, error: 'Window unavailable.' };
      let pdfWin: BrowserWindow | null = null;
      try {
        const rawName = (payload.defaultName || 'shamata-dossier.pdf')
          .replace(/[<>:"/\\|?*]+/g, '_')
          .replace(/\s+/g, '_');
        const safeName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
        const res = await dialog.showSaveDialog(mainWindow, {
          title: 'Export Grandmaster PDF Dossier',
          defaultPath: path.join(app.getPath('documents'), safeName),
          filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
        });
        if (res.canceled || !res.filePath) {
          return { saved: false, canceled: true };
        }

        pdfWin = new BrowserWindow({
          show: false,
          width: 900,
          height: 1200,
          webPreferences: {
            sandbox: true,
            javascript: false,
          },
        });
        await pdfWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(payload.htmlContent)}`);
        const pdfBuffer = await pdfWin.webContents.printToPDF({
          printBackground: true,
          pageSize: 'A4',
        });
        fs.writeFileSync(res.filePath, pdfBuffer);
        return { saved: true, filePath: res.filePath };
      } catch (err) {
        return {
          saved: false,
          error: err instanceof Error ? err.message : String(err),
        };
      } finally {
        if (pdfWin && !pdfWin.isDestroyed()) {
          pdfWin.close();
        }
      }
    }
  );

  ipcMain.handle('win:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('win:maximizeToggle', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });

  ipcMain.handle('win:close', () => {
    mainWindow?.close();
  });

  // High-speed Background Worker + Persistent PGN Database IPC
  ipcMain.handle('db:init', async (_evt, builtInPgnText?: string) => {
    const eng = getOrCreateDbEngine();
    await eng.init(builtInPgnText);
    return {
      sources: eng.listSources(),
      totalAll: eng.getTotalGamesCount(),
    };
  });

  ipcMain.handle('db:listSources', () => {
    return getOrCreateDbEngine().listSources();
  });

  ipcMain.handle('db:importPgnDialog', async () => {
    if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
    try {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: 'Import PGN Database(s) (TWIC / Mega / ChessBase Export)',
        properties: ['openFile', 'multiSelections'],
        filters: [
          { name: 'PGN Chess Databases', extensions: ['pgn', 'txt'] },
          { name: 'All files', extensions: ['*'] },
        ],
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { ok: false, canceled: true };
      }

      const eng = getOrCreateDbEngine();
      let lastResult: Awaited<ReturnType<typeof eng.importPgnFile>> = { ok: false };
      for (const filePath of res.filePaths) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('db:importProgress', {
            phase: 'loading',
            sourceId: 'pending',
            sourceName: path.basename(filePath),
            gamesParsed: 0,
            percent: 3,
            gamesPerSec: 0,
          });
        }
        lastResult = await eng.importPgnFile(filePath, (progress) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('db:importProgress', progress);
          }
        });
        if (lastResult.canceled) break;
      }
      return {
        ...lastResult,
        sources: eng.listSources(),
        totalAll: eng.getTotalGamesCount(),
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

  ipcMain.handle('db:cancelImport', () => {
    getOrCreateDbEngine().cancelImport();
  });

  ipcMain.handle('db:removeSource', (_evt, sourceId: string) => {
    const eng = getOrCreateDbEngine();
    const res = eng.removeSource(sourceId);
    return {
      ...res,
      totalAll: eng.getTotalGamesCount(),
    };
  });

  ipcMain.handle('db:queryGames', async (_evt, req: DatabaseBackendQueryRequest) => {
    return getOrCreateDbEngine().queryGames(req);
  });

  ipcMain.handle('db:queryPosition', async (_evt, fen: string) => {
    return getOrCreateDbEngine().queryPosition(fen);
  });

  ipcMain.handle('db:getGamePgn', (_evt, gameId: string) => {
    return getOrCreateDbEngine().getGamePgn(gameId);
  });

  ipcMain.handle(
    'db:profileOpponent',
    async (_evt, req: { playerName: string; color: 'all' | 'w' | 'b'; currentFen?: string }) => {
      return getOrCreateDbEngine().profileOpponent(req);
    }
  );

  ipcMain.handle('db:listPlayers', (_evt, query: string) => {
    return getOrCreateDbEngine().listPlayers(query);
  });

  ipcMain.handle(
    'db:scanRepertoireNovelties',
    async (
      _evt,
      req: {
        positions: Array<{
          nodeId: string;
          fen: string;
          pathSan: string;
          repertoireChildSans: string[];
          isOpponentTurn: boolean;
        }>;
      }
    ) => {
      return getOrCreateDbEngine().scanRepertoireNovelties(req);
    }
  );

  ipcMain.handle(
    'horizon:saveProject',
    async (_evt, payload: { defaultName: string; content: string }) => {
      if (!mainWindow) return { saved: false, error: 'Window unavailable.' };
      try {
        const res = await dialog.showSaveDialog(mainWindow, {
          title: 'Save Horizon Minimax Project',
          defaultPath: payload.defaultName || 'horizon-prep.shamata-horizon.json',
          filters: [
            { name: 'Shamata Horizon Project', extensions: ['json'] },
            { name: 'All files', extensions: ['*'] },
          ],
        });
        if (res.canceled || !res.filePath) {
          return { saved: false, canceled: true };
        }
        const tmpPath = `${res.filePath}.tmp`;
        fs.writeFileSync(tmpPath, payload.content, 'utf-8');
        fs.renameSync(tmpPath, res.filePath);
        return { saved: true, filePath: res.filePath };
      } catch (err) {
        return { saved: false, error: err instanceof Error ? err.message : String(err) };
      }
    }
  );

  ipcMain.handle('horizon:openProject', async () => {
    if (!mainWindow) return null;
    try {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: 'Open Horizon Minimax Project',
        properties: ['openFile'],
        filters: [
          { name: 'Shamata Horizon Project', extensions: ['json'] },
          { name: 'All files', extensions: ['*'] },
        ],
      });
      if (res.canceled || res.filePaths.length === 0) return null;
      const fp = res.filePaths[0];
      const content = fs.readFileSync(fp, 'utf-8');
      return { fileName: path.basename(fp), content };
    } catch {
      return null;
    }
  });

  // Polyglot .BIN Opening Book IPC
  ipcMain.handle('book:list', () => {
    return getOrCreateBookManager().listBooks();
  });

  ipcMain.handle('book:addBinDialog', async () => {
    if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
    try {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: 'Import Polyglot Opening Book (.bin)',
        properties: ['openFile'],
        filters: [
          { name: 'Polyglot Opening Book', extensions: ['bin'] },
          { name: 'All files', extensions: ['*'] },
        ],
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { ok: false, canceled: true };
      }
      const mgr = getOrCreateBookManager();
      const added = mgr.addBook(res.filePaths[0]);
      return {
        ...added,
        books: mgr.listBooks(),
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('book:remove', (_evt, bookId: string) => {
    return getOrCreateBookManager().removeBook(bookId);
  });

  ipcMain.handle('book:queryPosition', async (_evt, fen: string) => {
    return getOrCreateBookManager().queryPosition(fen);
  });

  // Custom Remote / Secondant Cloud Engine Proxy (keeps Renderer CSP strict)
  ipcMain.handle(
    'cloud:queryCustom',
    async (
      _evt,
      req: {
        endpointUrl: string;
        apiKey?: string;
        fen: string;
        multiPv: number;
        movetimeMs?: number;
      }
    ) => {
      try {
        const parsedUrl = new URL(req.endpointUrl);
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          return { ok: false, error: 'Only http:// or https:// endpoints are allowed.', lines: [] };
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (req.apiKey && req.apiKey.trim()) {
            headers.Authorization = `Bearer ${req.apiKey.trim()}`;
          }

          const response = await fetch(parsedUrl.toString(), {
            method: 'POST',
            headers,
            body: JSON.stringify({
              fen: req.fen,
              multiPv: Math.max(1, Math.min(5, req.multiPv || 3)),
              movetimeMs: Math.max(150, Math.min(10000, req.movetimeMs || 1200)),
            }),
            signal: controller.signal,
          });

          if (!response.ok) {
            return { ok: false, error: `HTTP ${response.status}`, lines: [] };
          }

          const rawText = await response.text();
          try {
            const json = JSON.parse(rawText) as {
              depth?: number;
              knodes?: number;
              lines?: Array<{ scoreCp?: number | null; scoreMate?: number | null; pvUci?: string[] }>;
              pvs?: Array<{ cp?: number; mate?: number; moves?: string }>;
            };
            const rawLines = Array.isArray(json.lines)
              ? json.lines.map((l) => ({
                  scoreCp: l.scoreCp ?? null,
                  scoreMate: l.scoreMate ?? null,
                  pvUci: Array.isArray(l.pvUci) ? l.pvUci : [],
                }))
              : Array.isArray(json.pvs)
                ? json.pvs.map((p) => ({
                    scoreCp: typeof p.cp === 'number' ? p.cp : null,
                    scoreMate: typeof p.mate === 'number' ? p.mate : null,
                    pvUci: (p.moves ?? '').trim().split(/\s+/).filter(Boolean),
                  }))
                : [];
            return { ok: true, depth: json.depth ?? 24, knodes: json.knodes ?? 0, lines: rawLines };
          } catch {
            // Fallback: parse raw UCI info text lines returned by simple remote UCI bridges
            const turn = req.fen.trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
            const lineMap = new Map<
              number,
              { depth: number; scoreCp: number | null; scoreMate: number | null; pvUci: string[] }
            >();
            for (const row of rawText.split(/\r?\n/)) {
              const info = parseUciInfoLine(row.trim(), turn);
              if (info && info.uciMoves && info.uciMoves.length > 0 && !info.isBound) {
                lineMap.set(info.multipv ?? 1, {
                  depth: info.depth ?? 20,
                  scoreCp: info.scoreCp ?? null,
                  scoreMate: info.scoreMate ?? null,
                  pvUci: info.uciMoves,
                });
              }
            }
            const sorted = Array.from(lineMap.entries())
              .sort((a, b) => a[0] - b[0])
              .map(([, v]) => v);
            return { ok: true, depth: sorted[0]?.depth ?? 20, knodes: 0, lines: sorted };
          }
        } finally {
          clearTimeout(timer);
        }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
          lines: [],
        };
      }
    }
  );

  // Open-Source & Free Download Hub IPC
  ipcMain.handle('hub:fetchCatalog', async () => {
    return fetchOpenSourceCatalog();
  });

  ipcMain.handle('hub:downloadPgn', async (_evt, payload: { url: string; title: string }) => {
    try {
      const eng = getOrCreateDbEngine();
      const res = await downloadAndInstallPgn({
        url: payload.url,
        title: payload.title,
        dbEngine: eng,
        onProgress: (percent, status) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('hub:progress', {
              itemId: payload.url,
              label: payload.title,
              percent,
              status,
            });
          }
        },
      });
      return {
        ...res,
        sources: eng.listSources(),
        totalAll: eng.getTotalGamesCount(),
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('hub:downloadBook', async (_evt, payload: { url: string; name: string }) => {
    try {
      const mgr = getOrCreateBookManager();
      return await downloadAndInstallBook({
        url: payload.url,
        name: payload.name,
        bookManager: mgr,
        onProgress: (percent, status) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('hub:progress', {
              itemId: payload.url,
              label: payload.name,
              percent,
              status,
            });
          }
        },
      });
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(
    'hub:downloadEngine',
    async (_evt, payload: { id: string; name: string; repo: string; assetKeyword: string }) => {
      try {
        return await downloadAndInstallEngine({
          ...payload,
          onProgress: (percent, status) => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('hub:progress', {
                itemId: payload.id,
                label: payload.name,
                percent,
                status,
              });
            }
          },
        });
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    }
  );

  ipcMain.handle('updater:getVersion', () => app.getVersion());

  ipcMain.handle('updater:check', async () => {
    return checkForUpdates();
  });

  ipcMain.handle(
    'updater:install',
    async (_evt, payload: { downloadUrl: string; assetName: string }) => {
      return downloadAndInstallUpdate(payload.downloadUrl, payload.assetName, (prog) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('updater:progress', prog);
        }
      });
    }
  );

  ipcMain.handle('updater:openReleasePage', async (_evt, url: string) => {
    if (typeof url === 'string' && url.startsWith('https://github.com/Inectha/Shamata')) {
      await shell.openExternal(url);
      return true;
    }
    return false;
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('before-quit', () => {
  uciManager?.disposeAll();
  dbEngine?.cancelImport();
});

app.on('window-all-closed', () => {
  uciManager?.disposeAll();
  dbEngine?.cancelImport();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
