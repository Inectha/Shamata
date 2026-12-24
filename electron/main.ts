import { app, BrowserWindow, clipboard, dialog, ipcMain, session, shell } from 'electron';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  getE2eHarnessConfig,
  getE2eWindowDisplayMode,
  isE2eHarnessActive,
  shouldSkipWelcomeModalInE2e,
} from './e2eHarness';
import {
  PersistentDatabaseEngine,
  type DatabaseBackendQueryRequest,
} from './databaseEngine';
import { BroadcastPgnFileWatcher } from './broadcastWatcher';
import { createEBoardBridge, type EBoardBridgeInstance } from './eboardBridge';
import {
  cancelHubDownload,
  downloadAndInstallBook,
  downloadAndInstallEngine,
  downloadAndInstallPgn,
  downloadAndInstallSyzygy,
  fetchOpenSourceCatalog,
  getHubStorageRoot,
  getHubStorageStatus,
  getSyzygyHubStatus,
  removeHubItem,
  setHubStorageRootOverride,
} from './downloadHub';
import {
  cancelOnlineGamesImport,
  importOnlinePlayerGames,
  ONLINE_GAMES_ITEM_ID,
  type OnlineColorFilter,
  type OnlinePlatformId,
  type OnlineTimeControlId,
} from './onlineGamesImport';
import { checkForUpdates, downloadAndInstallUpdate } from './updater';
import { buildShamataA4PdfOptions } from './pdfOptions';
import { createWindowRevealCoordinator, revealMainWindowOnSecondInstance } from './windowVisibility';
import {
  LichessBotService,
  type LichessBotConfig,
  type LichessDeclineReason,
} from './lichessBot';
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
  type PlayClockSpec,
  type PlayWorkerSlot,
} from './uciManager';

let mainWindow: BrowserWindow | null = null;
let uciManager: UciMultiEngineManager | null = null;
let dbEngine: PersistentDatabaseEngine | null = null;
let bookManager: PolyglotBookManager | null = null;
let lichessBotService: LichessBotService | null = null;
let broadcastWatcher: BroadcastPgnFileWatcher | null = null;
let eboardBridge: EBoardBridgeInstance | null = null;
let cleanupEboardWebContentsPicker: (() => void) | null = null;
let eboardSessionRegistered = false;
let forceQuitConfirmed = false;
function getSafeDocumentsDir(): string {
  try {
    return app.getPath('documents');
  } catch {
    try {
      return app.getPath('home');
    } catch {
      return os.tmpdir();
    }
  }
}

let pendingOpenPgnPath: string | null = null;

async function openDialogWithHarness(
  channelKey: string,
  win: BrowserWindow,
  options: Electron.OpenDialogOptions
): Promise<Electron.OpenDialogReturnValue> {
  const harness = getE2eHarnessConfig();
  if (harness?.dialogs && Object.prototype.hasOwnProperty.call(harness.dialogs, channelKey)) {
    const mapped = harness.dialogs[channelKey];
    if (mapped === null) return { canceled: true, filePaths: [] };
    const filePaths = Array.isArray(mapped) ? mapped : [mapped];
    return { canceled: false, filePaths };
  }
  return dialog.showOpenDialog(win, options);
}

async function saveDialogWithHarness(
  channelKey: string,
  win: BrowserWindow,
  options: Electron.SaveDialogOptions
): Promise<Electron.SaveDialogReturnValue> {
  const harness = getE2eHarnessConfig();
  if (harness?.dialogs && Object.prototype.hasOwnProperty.call(harness.dialogs, channelKey)) {
    const mapped = harness.dialogs[channelKey];
    if (mapped === null) return { canceled: true, filePath: '' };
    const filePath = Array.isArray(mapped) ? (mapped[0] || '') : mapped;
    return { canceled: !filePath, filePath };
  }
  return dialog.showSaveDialog(win, options);
}

function extractPgnPathFromArgv(argv: string[], baseDir?: string): string | null {
  for (const raw of argv) {
    if (!raw || raw.startsWith('-')) continue;
    const cleaned = raw.replace(/^"+|"+$/g, '').trim();
    if (!cleaned || !cleaned.toLowerCase().endsWith('.pgn')) continue;
    try {
      const resolved = baseDir ? path.resolve(baseDir, cleaned) : path.resolve(cleaned);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
      }
    } catch {
      // ignore invalid path
    }
  }
  return null;
}

function readPgnFileWithLimit(filePath: string): {
  fileName: string;
  content: string;
  tooLarge?: boolean;
  error?: string;
} | null {
  try {
    const resolved = path.resolve(filePath);
    const ext = path.extname(resolved).toLowerCase();
    if (ext !== '.pgn' && ext !== '.txt') {
      return {
        fileName: path.basename(resolved),
        content: '',
        error: 'Alleen .pgn of .txt bestanden worden ondersteund.',
      };
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return {
        fileName: path.basename(resolved),
        content: '',
        error: 'Bestand niet gevonden.',
      };
    }
    const stat = fs.statSync(resolved);
    const MAX_SINGLE_OPEN_BYTES = 25 * 1024 * 1024;
    if (stat.size > MAX_SINGLE_OPEN_BYTES) {
      return {
        fileName: path.basename(resolved),
        content: '',
        tooLarge: true,
      };
    }
    const content = fs.readFileSync(resolved, 'utf-8').replace(/^\uFEFF/, '');
    return {
      fileName: path.basename(resolved),
      content,
    };
  } catch (err) {
    return {
      fileName: path.basename(filePath || 'file.pgn'),
      content: '',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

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

const SHAMATA_DEFAULT_ENGINE =
  [
    path.join(process.resourcesPath || '', 'resources', 'engines', 'shamata.exe'),
    path.join(process.resourcesPath || '', 'engines', 'shamata.exe'),
    path.join(app.getAppPath(), 'resources', 'engines', 'shamata.exe'),
    path.join(process.cwd(), 'resources', 'engines', 'shamata.exe'),
  ].find((p) => fs.existsSync(p)) ?? '';

let cachedLogoDataUri: string | null = null;
function getShamataLogoDataUri(): string {
  if (cachedLogoDataUri !== null) return cachedLogoDataUri;
  const candidate = [
    path.join(app.getAppPath(), 'dist', 'shamata-logo.png'),
    path.join(process.cwd(), 'public', 'shamata-logo.png'),
    path.join(process.resourcesPath || '', 'resources', 'icon.png'),
    path.join(process.resourcesPath || '', 'icon.png'),
    path.join(app.getAppPath(), 'resources', 'icon.png'),
    path.join(process.cwd(), 'resources', 'icon.png'),
  ].find((p) => fs.existsSync(p));
  if (!candidate) {
    cachedLogoDataUri = '';
    return '';
  }
  try {
    cachedLogoDataUri = `data:image/png;base64,${fs.readFileSync(candidate).toString('base64')}`;
  } catch {
    cachedLogoDataUri = '';
  }
  return cachedLogoDataUri;
}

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
  const isWin = process.platform === 'win32';
  mainWindow = new BrowserWindow({
    width: 1520,
    height: 940,
    minWidth: 1080,
    minHeight: 700,
    frame: false,
    backgroundColor: '#efedeb',
    title: isE2eHarnessActive() ? '[BUG HUNTER] Shamata' : 'Shamata',
    icon: SHAMATA_APP_ICON,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const revealCoordinator = createWindowRevealCoordinator(mainWindow, getE2eWindowDisplayMode());
  mainWindow.once('ready-to-show', () => {
    revealCoordinator.onReadyToShow();
  });
  mainWindow.webContents.once('did-finish-load', () => {
    revealCoordinator.onDidFinishLoad();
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

  mainWindow.on('close', (e) => {
    if (!forceQuitConfirmed && lichessBotService?.hasActiveLiveGames() && mainWindow) {
      const choice = dialog.showMessageBoxSync(mainWindow, {
        type: 'warning',
        buttons: ['Blijf spelen', 'Toch afsluiten'],
        defaultId: 0,
        cancelId: 0,
        title: 'Lichess Bot heeft actieve partij(en)',
        message:
          'Er lopen nog live Lichess Bot-partijen. Als je Shamata nu afsluit, gaan deze partijen op tijd verloren. Wil je toch afsluiten?',
      });
      if (choice === 0) {
        e.preventDefault();
        return;
      }
      forceQuitConfirmed = true;
    }
  });

  cleanupEboardWebContentsPicker = getOrCreateEBoardBridge().registerWebContentsBluetoothPicker(
    mainWindow.webContents
  );

  mainWindow.on('closed', () => {
    cleanupEboardWebContentsPicker?.();
    cleanupEboardWebContentsPicker = null;
    eboardBridge?.cancelPendingPickers();
    revealCoordinator.onClosed();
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

function getDbStorageDir(): string {
  if (isE2eHarnessActive()) {
    return path.join(app.getPath('userData'), 'shamata-databases');
  }
  return path.join(os.homedir(), '.shamata-databases');
}

function getOrCreateDbEngine(): PersistentDatabaseEngine {
  if (!dbEngine) {
    dbEngine = new PersistentDatabaseEngine(getDbStorageDir());
  }
  return dbEngine;
}

function getOrCreateBroadcastWatcher(): BroadcastPgnFileWatcher {
  if (!broadcastWatcher) {
    broadcastWatcher = new BroadcastPgnFileWatcher();
  }
  return broadcastWatcher;
}

function getOrCreateEBoardBridge(): EBoardBridgeInstance {
  if (!eboardBridge) {
    eboardBridge = createEBoardBridge({
      onEvent: (event) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('eboard:bridgeEvent', event);
        }
      },
      onDevicePickerRequest: (request) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('eboard:devicePickerRequest', request);
        } else {
          eboardBridge?.resolveDevicePicker(request.requestId, '');
        }
      },
    });
  }
  return eboardBridge;
}

function getOrCreateBookManager(): PolyglotBookManager {
  if (!bookManager) {
    bookManager = new PolyglotBookManager(getDbStorageDir());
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

function getOrCreateLichessBotService(): LichessBotService {
  if (!lichessBotService) {
    lichessBotService = new LichessBotService({
      defaultEnginePath: SHAMATA_DEFAULT_ENGINE,
      getUciManager: () => getOrCreateManager(),
      getBookManager: () => getOrCreateBookManager(),
      onUpdate: (snapshot) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('lichessBot:update', snapshot);
        }
      },
    });
  }
  return lichessBotService;
}

function registerIpcHandlers(): void {
  if (isE2eHarnessActive()) {
    setHubStorageRootOverride(path.join(app.getPath('userData'), 'shamata-downloads'));
  }

  ipcMain.on('e2e:shouldSkipWelcomeModal', (evt) => {
    evt.returnValue = shouldSkipWelcomeModalInE2e();
  });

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

    const res = await openDialogWithHarness('uci:selectExe', mainWindow, {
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

    const res = await openDialogWithHarness('uci:selectDir', mainWindow, {
      title: 'Scan Map op UCI Schaakengines',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return [];
    return scanDirectoryForUciEngines(res.filePaths[0]);
  });

  ipcMain.handle('uci:selectSyzygyDir', async (): Promise<string | null> => {
    if (!mainWindow) return null;
    const res = await openDialogWithHarness('uci:selectSyzygyDir', mainWindow, {
      title: 'Select Syzygy Endgame Tablebase Folder',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('files:selectAnyFile', async (_evt, title?: string): Promise<string | null> => {
    if (!mainWindow) return null;
    const res = await openDialogWithHarness('files:selectAnyFile', mainWindow, {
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
        workerSlot?: PlayWorkerSlot;
        sessionId?: string;
        engineId: string;
        enginePath: string;
        startFen?: string;
        uciMoves?: string[];
        fen: string;
        movetimeMs?: number;
        clock?: PlayClockSpec | null;
        threads?: number;
        hash?: number;
        syzygyPath?: string;
        eloLimit?: number | null;
        customOptions?: Record<string, string | number | boolean>;
        isNewGame?: boolean;
      }
    ) => {
      return getOrCreateManager().playSingleMove(payload);
    }
  );

  ipcMain.handle('uci:forcePlayMoveNow', (_evt, slot?: PlayWorkerSlot) => {
    getOrCreateManager().forcePlayMoveNow(slot);
  });

  ipcMain.handle('uci:cancelPlayMove', (_evt, slot?: PlayWorkerSlot) => {
    getOrCreateManager().cancelPlayMove(slot);
  });

  ipcMain.handle('uci:disposePlayEngine', (_evt, slot?: PlayWorkerSlot) => {
    getOrCreateManager().disposePlayEngine(slot);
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
      payload: {
        engineId?: string;
        enginePath: string;
        fen: string;
        multiPv: number;
        movetimeMs: number;
        threads?: number;
        hash?: number;
        syzygyPath?: string;
        customOptions?: Record<string, string | number | boolean>;
      }
    ) => {
      return getOrCreateManager().evaluatePositionTopLines(payload);
    }
  );

  ipcMain.handle('uci:cancelHorizon', () => {
    getOrCreateManager().cancelHorizonEvaluation();
    return { ok: true };
  });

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
      const res = await openDialogWithHarness('files:openPgn', mainWindow, {
        title: 'Open PGN-bestand of Database',
        properties: ['openFile'],
        filters: [
          { name: 'PGN Schaakpartijen', extensions: ['pgn', 'txt'] },
          { name: 'Alle bestanden', extensions: ['*'] },
        ],
      });
      if (res.canceled || res.filePaths.length === 0) return null;
      const filePath = res.filePaths[0];
      return readPgnFileWithLimit(filePath);
    } catch {
      return null;
    }
  });

  ipcMain.handle('files:readPgnByPath', async (_evt, filePath: string) => {
    if (!filePath || typeof filePath !== 'string') return null;
    return readPgnFileWithLimit(filePath);
  });

  ipcMain.handle('files:consumePendingPgn', () => {
    const next = pendingOpenPgnPath;
    pendingOpenPgnPath = null;
    return next;
  });

  ipcMain.handle('system:openDefaultAppsSettings', async () => {
    if (process.platform === 'win32') {
      try {
        await shell.openExternal('ms-settings:defaultapps');
        return true;
      } catch {
        return false;
      }
    }
    return false;
  });

  ipcMain.handle('system:getHardwareProfile', () => {
    const cpus = os.cpus();
    const logicalCores = Math.max(1, cpus?.length || 1);
    const cpuModel = (cpus?.[0]?.model || 'Unknown CPU').replace(/\s+/g, ' ').trim();
    const totalRamMb = Math.max(512, Math.round(os.totalmem() / (1024 * 1024)));
    const freeRamMb = Math.max(256, Math.round(os.freemem() / (1024 * 1024)));
    return {
      platform: process.platform,
      arch: process.arch,
      cpuModel,
      logicalCores,
      totalRamMb,
      freeRamMb,
    };
  });

  ipcMain.handle('files:copyText', (_evt, text: string) => {
    try {
      clipboard.writeText(String(text ?? ''));
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle(
    'files:savePgn',
    async (_evt, payload: { defaultName: string; content: string }) => {
      if (!mainWindow) return { saved: false, error: 'Venster niet beschikbaar.' };
      try {
        const rawName = (payload.defaultName || 'shamata-partij.pgn')
          .replace(/[<>:"/\\|?*]+/g, '_')
          .replace(/\s+/g, '_')
          .replace(/[. ]+$/, '');
        const safeName = rawName.toLowerCase().endsWith('.pgn') ? rawName : `${rawName}.pgn`;
        const defaultDir = getSafeDocumentsDir();

        const res = await saveDialogWithHarness('files:savePgn', mainWindow, {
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
    async (_evt, payload: { defaultName: string; htmlContent: string; lang?: 'en' | 'nl' }) => {
      if (!mainWindow) return { saved: false, error: 'Window unavailable.' };
      let pdfWin: BrowserWindow | null = null;
      let tmpHtmlPath = '';
      try {
        const rawHtml = String(payload.htmlContent || '');
        const lang: 'en' | 'nl' =
          payload.lang ?? (/<html[^>]*\blang=["']nl["']/i.test(rawHtml) ? 'nl' : 'en');
        const rawName = (payload.defaultName || 'shamata-dossier.pdf')
          .replace(/[<>:"/\\|?*]+/g, '_')
          .replace(/\s+/g, '_')
          .replace(/[. ]+$/, '');
        const safeName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
        const res = await saveDialogWithHarness('files:exportPdf', mainWindow, {
          title: lang === 'nl' ? 'Exporteer Grandmaster PDF Dossier' : 'Export Grandmaster PDF Dossier',
          defaultPath: path.join(getSafeDocumentsDir(), safeName),
          filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
        });
        if (res.canceled || !res.filePath) {
          return { saved: false, canceled: true };
        }

        const appVersion = app.getVersion();
        const fallbackLogoSvg =
          '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><rect width="44" height="44" rx="12" fill="#F5F0E6" stroke="#B69973" stroke-width="1.5"/><rect x="3.5" y="3.5" width="37" height="37" rx="9" fill="none" stroke="#7A5218" stroke-width="1.35"/><path d="M13 27.5L10.5 17.5L17.2 21.5L22 13.5L26.8 21.5L33.5 17.5L31 27.5H13Z" fill="none" stroke="#6B4718" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/><line x1="14" y1="31" x2="30" y2="31" stroke="#6B4718" stroke-width="2.3" stroke-linecap="round"/></svg>';
        const logoUri =
          getShamataLogoDataUri() ||
          `data:image/svg+xml;utf8,${encodeURIComponent(fallbackLogoSvg)}`;
        const hydratedHtml = rawHtml
          .split('__SHAMATA_LOGO_DATA_URI__')
          .join(logoUri)
          .split('__SHAMATA_APP_VERSION__')
          .join(appVersion);

        tmpHtmlPath = path.join(
          os.tmpdir(),
          `shamata-pdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.html`
        );
        fs.writeFileSync(tmpHtmlPath, hydratedHtml, 'utf-8');

        pdfWin = new BrowserWindow({
          show: false,
          width: 900,
          height: 1200,
          webPreferences: {
            sandbox: true,
            javascript: false,
          },
        });
        await pdfWin.loadFile(tmpHtmlPath);
        const pdfBuffer = await pdfWin.webContents.printToPDF(
          buildShamataA4PdfOptions(appVersion, lang)
        );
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
        if (tmpHtmlPath) {
          try {
            if (fs.existsSync(tmpHtmlPath)) fs.unlinkSync(tmpHtmlPath);
          } catch {
            // ignore cleanup errors
          }
        }
      }
    }
  );

  ipcMain.handle(
    'files:saveMarkdown',
    async (_evt, payload: { defaultName: string; markdownContent: string }): Promise<boolean> => {
      if (!mainWindow) return false;
      try {
        const rawName = (payload.defaultName || 'shamata-dossier.md')
          .replace(/[<>:"/\\|?*]+/g, '_')
          .replace(/\s+/g, '_')
          .replace(/[. ]+$/, '');
        const safeName = rawName.toLowerCase().endsWith('.md') ? rawName : `${rawName}.md`;
        const res = await saveDialogWithHarness('files:saveMarkdown', mainWindow, {
          title: 'Save Markdown Dossier',
          defaultPath: path.join(getSafeDocumentsDir(), safeName),
          filters: [{ name: 'Markdown Document', extensions: ['md'] }],
        });
        if (res.canceled || !res.filePath) {
          return false;
        }
        fs.writeFileSync(res.filePath, String(payload.markdownContent ?? ''), 'utf-8');
        return true;
      } catch {
        return false;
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

  ipcMain.handle(
    'win:setTitleBarOverlay',
    (_evt, payload: { color: string; symbolColor: string }) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (process.platform === 'win32' && typeof mainWindow.setTitleBarOverlay === 'function') {
        try {
          mainWindow.setTitleBarOverlay({
            color: payload.color,
            symbolColor: payload.symbolColor,
            height: 38,
          });
        } catch {
          // ignore on unsupported OS builds
        }
      }
    }
  );

  ipcMain.handle('theme:importPieceSetFolder', async () => {
    if (!mainWindow) return { canceled: true };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Piece Set Folder (wK, wQ, wR, wB, wN, wP, bK... SVG/PNG)',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true };
    }
    const dir = result.filePaths[0];
    const allowedExt: Record<string, string> = {
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };
    const keys = ['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'bk', 'bq', 'br', 'bb', 'bn', 'bp'];
    const entries = fs.readdirSync(dir);
    const images: Record<string, string> = {};
    for (const file of entries) {
      const ext = path.extname(file).toLowerCase();
      const mime = allowedExt[ext];
      if (!mime) continue;
      const base = path.basename(file, path.extname(file)).toLowerCase().replace(/[^a-z]/g, '');
      if (keys.includes(base)) {
        const buf = fs.readFileSync(path.join(dir, file));
        images[base] = `data:${mime};base64,${buf.toString('base64')}`;
      }
    }
    if (Object.keys(images).length === 0) {
      return {
        canceled: false,
        error: 'No valid piece files found (expected wK.svg/png ... bP.svg/png).',
      };
    }
    return {
      canceled: false,
      name: path.basename(dir),
      images,
      count: Object.keys(images).length,
    };
  });

  ipcMain.handle('theme:importBoardImage', async () => {
    if (!mainWindow) return { canceled: true };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Custom Board Image (PNG/JPG/WEBP)',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true };
    }
    const filePath = result.filePaths[0];
    const stat = fs.statSync(filePath);
    if (stat.size > 12 * 1024 * 1024) {
      return { canceled: false, error: 'Image is too large (max 12 MB).' };
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    const buf = fs.readFileSync(filePath);
    return {
      canceled: false,
      name: path.basename(filePath),
      dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
    };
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
      const res = await openDialogWithHarness('db:importPgnDialog', mainWindow, {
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

  ipcMain.handle(
    'db:queryPosition',
    async (_evt, fen: string, options?: { minElo?: number; sourceId?: string }) => {
      return getOrCreateDbEngine().queryPosition(fen, options);
    }
  );

  ipcMain.handle('db:getGamePgn', (_evt, gameId: string) => {
    return getOrCreateDbEngine().getGamePgn(gameId);
  });

  ipcMain.handle(
    'db:importPgnText',
    async (
      _evt,
      payload: {
        pgnText: string;
        sourceName: string;
        sourceId?: string;
        replaceExisting?: boolean;
      }
    ) => {
      try {
        const eng = getOrCreateDbEngine();
        const res = await eng.importPgnText({
          pgnText: String(payload?.pgnText ?? ''),
          sourceName: String(payload?.sourceName ?? 'Imported PGN'),
          sourceId: payload?.sourceId,
          replaceExisting: Boolean(payload?.replaceExisting),
        });
        return {
          ...res,
          sources: eng.listSources(),
          totalAll: eng.getTotalGamesCount(),
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  );

  ipcMain.handle(
    'db:addGamePgn',
    async (_evt, payload: { pgn: string; sourceName?: string }) => {
      try {
        const eng = getOrCreateDbEngine();
        const res = await eng.addGamePgn(
          String(payload?.pgn ?? ''),
          payload?.sourceName || 'Broadcast Captures'
        );
        return {
          ...res,
          sources: eng.listSources(),
          totalAll: eng.getTotalGamesCount(),
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  );

  ipcMain.handle(
    'broadcast:fetchPgnUrl',
    async (_evt, payload: { url: string; etag?: string; lastModified?: string }) => {
      try {
        const parsedUrl = new URL(String(payload?.url ?? '').trim());
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          return { ok: false, error: 'Only http:// or https:// URLs are allowed.' };
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
          const headers: Record<string, string> = {
            Accept: 'application/x-chess-pgn, text/plain, */*',
          };
          if (payload?.etag) headers['If-None-Match'] = payload.etag;
          if (payload?.lastModified) headers['If-Modified-Since'] = payload.lastModified;

          const response = await fetch(parsedUrl.toString(), {
            method: 'GET',
            headers,
            signal: controller.signal,
          });

          if (response.status === 304) {
            return {
              ok: true,
              notModified: true,
              status: 304,
              etag: response.headers.get('etag') ?? payload?.etag,
              lastModified: response.headers.get('last-modified') ?? payload?.lastModified,
            };
          }

          if (!response.ok) {
            return {
              ok: false,
              status: response.status,
              error: `HTTP ${response.status}`,
            };
          }

          const MAX_BYTES = 25 * 1024 * 1024;
          const contentLengthHeader = Number(response.headers.get('content-length') ?? 0);
          if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_BYTES) {
            return {
              ok: false,
              status: response.status,
              error: 'Remote PGN exceeds 25 MB limit.',
            };
          }

          let pgnText = '';
          if (response.body) {
            const reader = response.body.getReader();
            const chunks: Uint8Array[] = [];
            let totalBytes = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                totalBytes += value.byteLength;
                if (totalBytes > MAX_BYTES) {
                  await reader.cancel().catch(() => undefined);
                  return {
                    ok: false,
                    status: response.status,
                    error: 'Remote PGN exceeds 25 MB limit.',
                  };
                }
                chunks.push(value);
              }
            }
            pgnText = Buffer.concat(chunks, totalBytes).toString('utf-8').replace(/^\uFEFF/, '');
          } else {
            const raw = await response.text();
            if (Buffer.byteLength(raw, 'utf-8') > MAX_BYTES) {
              return {
                ok: false,
                status: response.status,
                error: 'Remote PGN exceeds 25 MB limit.',
              };
            }
            pgnText = raw.replace(/^\uFEFF/, '');
          }

          return {
            ok: true,
            notModified: false,
            status: response.status,
            pgnText,
            etag: response.headers.get('etag') ?? undefined,
            lastModified: response.headers.get('last-modified') ?? undefined,
          };
        } finally {
          clearTimeout(timer);
        }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  );

  ipcMain.handle('broadcast:selectPgnWatchFile', async () => {
    if (!mainWindow) return null;
    try {
      const res = await openDialogWithHarness('broadcast:selectPgnWatchFile', mainWindow, {
        title: 'Select Live PGN File (e.g. DGT LiveChess games.pgn)',
        properties: ['openFile'],
        filters: [
          { name: 'PGN Chess Files', extensions: ['pgn', 'txt'] },
          { name: 'All files', extensions: ['*'] },
        ],
      });
      if (res.canceled || res.filePaths.length === 0) return null;
      return res.filePaths[0];
    } catch {
      return null;
    }
  });

  ipcMain.handle('broadcast:startFileWatch', async (_evt, filePath: string) => {
    const watcher = getOrCreateBroadcastWatcher();
    return watcher.start(String(filePath ?? ''), (payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('broadcast:watchedPgnUpdate', payload);
      }
    });
  });

  ipcMain.handle('broadcast:stopFileWatch', () => {
    broadcastWatcher?.stop();
    return { ok: true };
  });

  ipcMain.handle(
    'db:profileOpponent',
    async (_evt, req: { playerName: string; color: 'all' | 'w' | 'b'; currentFen?: string }) => {
      return getOrCreateDbEngine().profileOpponent(req);
    }
  );

  ipcMain.handle(
    'db:getPlayerDiagnosticGames',
    (_evt, req: { playerName: string; color: 'all' | 'w' | 'b'; limit?: number }) => {
      return getOrCreateDbEngine().getPlayerDiagnosticGames(req);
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
        minGames?: number;
        minElo?: number;
        minYear?: number;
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
        const res = await saveDialogWithHarness('horizon:saveProject', mainWindow, {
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
        try {
          fs.renameSync(tmpPath, res.filePath);
        } catch {
          fs.writeFileSync(res.filePath, payload.content, 'utf-8');
          try {
            fs.unlinkSync(tmpPath);
          } catch {
            // ignore cleanup error
          }
        }
        return { saved: true, filePath: res.filePath };
      } catch (err) {
        return { saved: false, error: err instanceof Error ? err.message : String(err) };
      }
    }
  );

  ipcMain.handle('horizon:openProject', async () => {
    if (!mainWindow) return null;
    try {
      const res = await openDialogWithHarness('horizon:openProject', mainWindow, {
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
      const res = await openDialogWithHarness('book:addBinDialog', mainWindow, {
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

  ipcMain.handle('hub:cancel', (_evt, itemId?: string) => {
    const onlineCanceled =
      !itemId || itemId === ONLINE_GAMES_ITEM_ID ? cancelOnlineGamesImport() : false;
    return { ok: cancelHubDownload(itemId) || onlineCanceled };
  });

  ipcMain.handle(
    'hub:importOnlineGames',
    async (
      _evt,
      payload: {
        platform: OnlinePlatformId;
        username: string;
        maxGames: number;
        timeControl: OnlineTimeControlId;
        color?: OnlineColorFilter;
      }
    ) => {
      try {
        const eng = getOrCreateDbEngine();
        const res = await importOnlinePlayerGames({
          platform: payload.platform,
          username: payload.username,
          maxGames: payload.maxGames,
          timeControl: payload.timeControl,
          color: payload.color,
          dbEngine: eng,
          onProgress: (percent, status) => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('hub:progress', {
                itemId: ONLINE_GAMES_ITEM_ID,
                label: payload.username,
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
        return {
          ok: false,
          platform: payload.platform,
          username: payload.username,
          sourceName: '',
          gameCount: 0,
          skippedCount: 0,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  );

  ipcMain.handle('hub:getStatus', () => {
    return getHubStorageStatus();
  });

  ipcMain.handle('hub:openFolder', async () => {
    const dir = getHubStorageRoot();
    const err = await shell.openPath(dir);
    return { ok: !err, path: dir, error: err || undefined };
  });

  ipcMain.handle('hub:removeItem', (_evt, id: string) => {
    return removeHubItem(id);
  });

  ipcMain.handle('hub:getSyzygyStatus', (_evt, customDir?: string) => {
    return getSyzygyHubStatus(customDir);
  });

  ipcMain.handle(
    'hub:downloadSyzygy',
    async (_evt, payload: { tier: '3-4' | '3-4-5'; targetDir?: string }) => {
      try {
        const itemId = `syzygy-${payload.tier}`;
        return await downloadAndInstallSyzygy({
          tier: payload.tier,
          targetDir: payload.targetDir,
          onProgress: (percent, status) => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('hub:progress', {
                itemId,
                label:
                  payload.tier === '3-4-5' ? 'Syzygy 3-4-5 Tablebases' : 'Syzygy 3-4 Tablebases',
                percent,
                status,
              });
            }
          },
        });
      } catch (err) {
        return {
          ok: false,
          targetDir: '',
          downloadedFiles: 0,
          skippedFiles: 0,
          totalFiles: 0,
          status: getSyzygyHubStatus(payload.targetDir),
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  );

  // Repertoire & SRS persistent userData storage (avoids localStorage ~5MB limit)
  const getRepertoireStatePath = () => {
    try {
      return path.join(app.getPath('userData'), 'repertoire-state.json');
    } catch {
      return path.join(os.tmpdir(), 'shamata-repertoire-state.json');
    }
  };

  const getSm2BackupPath = () => {
    return path.join(path.dirname(getRepertoireStatePath()), 'repertoire_srs_sm2_backup_v1.json');
  };

  const writeSm2BackupIfLegacyPresent = (srsStore: Record<string, unknown> | undefined) => {
    if (!srsStore || typeof srsStore !== 'object') return;
    const entries = Object.values(srsStore);
    if (entries.length === 0) return;
    const hasLegacySm2 = entries.some((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      const fsrs = (entry as { fsrs?: { schemaVersion?: unknown } }).fsrs;
      return !fsrs || fsrs.schemaVersion !== 2;
    });
    if (!hasLegacySm2) return;
    try {
      const backupPath = getSm2BackupPath();
      if (!fs.existsSync(backupPath)) {
        fs.mkdirSync(path.dirname(backupPath), { recursive: true });
        fs.writeFileSync(
          backupPath,
          JSON.stringify({ backupVersion: 1, backedUpAt: Date.now(), srsStore }, null, 2),
          'utf-8'
        );
      }
    } catch {
      // non-fatal best-effort backup guard
    }
  };

  ipcMain.handle('repertoire:loadState', () => {
    const p = getRepertoireStatePath();
    try {
      if (!fs.existsSync(p)) return { ok: true, found: false };
      const parsed = JSON.parse(fs.readFileSync(p, 'utf-8')) as {
        repertoire?: unknown[];
        srsStore?: Record<string, unknown>;
      };
      const rawSrs =
        parsed.srsStore && typeof parsed.srsStore === 'object' ? parsed.srsStore : undefined;
      writeSm2BackupIfLegacyPresent(rawSrs);
      return {
        ok: true,
        found: true,
        repertoire: Array.isArray(parsed.repertoire) ? parsed.repertoire : undefined,
        srsStore: rawSrs,
      };
    } catch (err) {
      // Preserve corrupt file as a timestamped backup so UI never silently overwrites it
      try {
        if (fs.existsSync(p)) {
          fs.copyFileSync(p, `${p}.corrupt-${Date.now()}.bak`);
        }
      } catch {
        // ignore backup error
      }
      return { ok: false, found: true, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(
    'repertoire:saveState',
    (_evt, payload: { repertoire?: unknown[]; srsStore?: Record<string, unknown> }) => {
      try {
        const p = getRepertoireStatePath();
        fs.mkdirSync(path.dirname(p), { recursive: true });
        let existing: { repertoire?: unknown[]; srsStore?: Record<string, unknown> } = {};
        if (fs.existsSync(p)) {
          try {
            existing = JSON.parse(fs.readFileSync(p, 'utf-8')) as typeof existing;
            writeSm2BackupIfLegacyPresent(existing.srsStore);
          } catch {
            existing = {};
          }
        }
        const next = {
          repertoire: Array.isArray(payload.repertoire) ? payload.repertoire : existing.repertoire,
          srsStore:
            payload.srsStore && typeof payload.srsStore === 'object'
              ? payload.srsStore
              : existing.srsStore,
          updatedAt: Date.now(),
        };
        const tmpPath = `${p}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf-8');
        let lastErr: unknown = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          try {
            fs.renameSync(tmpPath, p);
            lastErr = null;
            break;
          } catch (renameErr: unknown) {
            lastErr = renameErr;
            const code = (renameErr as NodeJS.ErrnoException)?.code;
            if (code !== 'EPERM' && code !== 'EBUSY') break;
            const waitUntil = Date.now() + 25 * (attempt + 1);
            while (Date.now() < waitUntil) {
              // brief sync backoff for Windows Defender / OneDrive file locks
            }
          }
        }
        if (lastErr) throw lastErr;
        return { ok: true };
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
    if (
      typeof url === 'string' &&
      /^https:\/\/github\.com\/Inectha\/Shamata(?:-GUI)?(?:\/|$)/.test(url)
    ) {
      await shell.openExternal(url);
      return true;
    }
    return false;
  });

  // Lichess Bot Studio IPC
  ipcMain.handle('lichessBot:getSnapshot', () => {
    return getOrCreateLichessBotService().getSnapshot();
  });

  ipcMain.handle('lichessBot:saveToken', async (_evt, token: string) => {
    return getOrCreateLichessBotService().saveToken(String(token || ''));
  });

  ipcMain.handle('lichessBot:clearToken', () => {
    return getOrCreateLichessBotService().clearToken();
  });

  ipcMain.handle('lichessBot:verifyAccount', async () => {
    return getOrCreateLichessBotService().verifyAccount();
  });

  ipcMain.handle('lichessBot:upgradeAccount', async () => {
    return getOrCreateLichessBotService().upgradeToBotAccount();
  });

  ipcMain.handle('lichessBot:updateConfig', (_evt, patch: Partial<LichessBotConfig>) => {
    return getOrCreateLichessBotService().updateConfig(patch || {});
  });

  ipcMain.handle('lichessBot:connect', async () => {
    return getOrCreateLichessBotService().connect();
  });

  ipcMain.handle('lichessBot:disconnect', async () => {
    return getOrCreateLichessBotService().disconnect();
  });

  ipcMain.handle('lichessBot:setPauseChallenges', (_evt, paused: boolean) => {
    return getOrCreateLichessBotService().setPauseChallenges(Boolean(paused));
  });

  ipcMain.handle(
    'lichessBot:respondChallenge',
    async (
      _evt,
      payload: { challengeId: string; accept: boolean; reason?: LichessDeclineReason }
    ) => {
      return getOrCreateLichessBotService().respondToChallenge(
        String(payload.challengeId || ''),
        Boolean(payload.accept),
        payload.reason || 'generic'
      );
    }
  );

  ipcMain.handle(
    'lichessBot:createChallenge',
    async (
      _evt,
      payload: {
        username: string;
        rated: boolean;
        clockLimitSec: number;
        clockIncrementSec: number;
        color: 'random' | 'white' | 'black';
      }
    ) => {
      return getOrCreateLichessBotService().createOutgoingChallenge(payload);
    }
  );

  ipcMain.handle(
    'lichessBot:challengeAi',
    async (
      _evt,
      payload: {
        level: number;
        clockLimitSec: number;
        clockIncrementSec: number;
        color: 'random' | 'white' | 'black';
      }
    ) => {
      return getOrCreateLichessBotService().challengeLichessAi(payload);
    }
  );

  ipcMain.handle('lichessBot:abortOrResign', async (_evt, gameId: string) => {
    return getOrCreateLichessBotService().abortOrResignGame(String(gameId || ''));
  });

  ipcMain.handle(
    'lichessBot:sendChat',
    async (
      _evt,
      payload: { gameId: string; text: string; room?: 'player' | 'spectator' }
    ) => {
      return getOrCreateLichessBotService().sendGameChat(
        String(payload.gameId || ''),
        String(payload.text || ''),
        payload.room === 'spectator' ? 'spectator' : 'player'
      );
    }
  );

  ipcMain.handle('lichessBot:clearLogs', () => {
    return getOrCreateLichessBotService().clearLogs();
  });

  ipcMain.handle('lichessBot:setLanguage', (_evt, lang: string) => {
    return getOrCreateLichessBotService().setLanguage(lang === 'nl' ? 'nl' : 'en');
  });

  ipcMain.handle('lichessBot:selectBookBin', async (): Promise<string | null> => {
    if (!mainWindow) return null;
    const res = await openDialogWithHarness('lichessBot:selectBookBin', mainWindow, {
      title: 'Select Polyglot Opening Book (.bin)',
      properties: ['openFile'],
      filters: [
        { name: 'Polyglot Opening Book', extensions: ['bin'] },
        { name: 'All files', extensions: ['*'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  // E-Board Bridge & Device Picker IPC
  ipcMain.handle(
    'eboard:probeLiveChess',
    async (_evt, payload?: { endpoint?: string; timeoutMs?: number }) => {
      return getOrCreateEBoardBridge().probeLiveChess(payload);
    }
  );

  ipcMain.handle(
    'eboard:connectLiveChess',
    async (
      _evt,
      payload?: {
        endpoint?: string;
        tableSerial?: string;
        role?: 'desk-input' | 'broadcast-source';
      }
    ) => {
      return getOrCreateEBoardBridge().connectLiveChess(payload);
    }
  );

  ipcMain.handle('eboard:disconnectLiveChess', async () => {
    return getOrCreateEBoardBridge().disconnectLiveChess();
  });

  ipcMain.handle(
    'eboard:subscribeLiveChessTable',
    async (_evt, payload: { tableSerial: string | null }) => {
      return getOrCreateEBoardBridge().subscribeLiveChessTable({
        tableSerial: payload?.tableSerial ?? null,
      });
    }
  );

  ipcMain.handle(
    'eboard:sendLiveChessCommand',
    async (_evt, payload: { command: string; args?: Record<string, unknown> }) => {
      return getOrCreateEBoardBridge().sendLiveChessCommand(payload);
    }
  );

  ipcMain.handle(
    'eboard:resolveDevicePicker',
    (_evt, requestId: string, selectedDeviceId: string) => {
      return getOrCreateEBoardBridge().resolveDevicePicker(
        String(requestId || ''),
        typeof selectedDeviceId === 'string' ? selectedDeviceId : ''
      );
    }
  );

  ipcMain.handle(
    'eboard:exportDebugTrace',
    async (_evt, payload: { jsonText: string; defaultFilename?: string }) => {
      if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
      try {
        const rawName = (payload?.defaultFilename || `shamata-eboard-trace-${Date.now()}.json`)
          .replace(/[<>:"/\\|?*]+/g, '_')
          .replace(/\s+/g, '_')
          .replace(/[. ]+$/, '');
        const safeName = rawName.toLowerCase().endsWith('.json') ? rawName : `${rawName}.json`;
        const res = await saveDialogWithHarness('eboard:exportDebugTrace', mainWindow, {
          title: 'Export E-Board Debug Trace',
          defaultPath: path.join(getSafeDocumentsDir(), safeName),
          filters: [{ name: 'E-Board Debug Trace (JSON)', extensions: ['json'] }],
        });
        if (res.canceled || !res.filePath) {
          return { ok: false, canceled: true };
        }
        fs.writeFileSync(res.filePath, String(payload?.jsonText || ''), 'utf-8');
        return { ok: true, savedPath: res.filePath };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  );

  ipcMain.handle('eboard:openDebugTrace', async () => {
    if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
    try {
      const res = await openDialogWithHarness('eboard:openDebugTrace', mainWindow, {
        title: 'Open E-Board Debug Trace',
        properties: ['openFile'],
        filters: [{ name: 'E-Board Debug Trace (JSON)', extensions: ['json'] }],
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { ok: false, canceled: true };
      }
      const filePath = res.filePaths[0];
      const stat = fs.statSync(filePath);
      if (stat.size > 10 * 1024 * 1024) {
        return { ok: false, error: 'Debug trace file exceeds 10 MB limit.' };
      }
      const jsonText = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
      return { ok: true, jsonText, filePath };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

  ipcMain.handle(
    'eboard:triggerMockDevicePicker',
    (
      _evt,
      payload?: {
        transport?: 'webhid' | 'webserial' | 'ble';
        devices?: Array<{
          deviceId: string;
          displayName: string;
          vendorId?: number;
          productId?: number;
        }>;
      }
    ) => {
      if (!isE2eHarnessActive()) {
        return { ok: false, errorCode: 'UNSUPPORTED_IN_RUNTIME' };
      }
      const triggered = getOrCreateEBoardBridge().triggerMockDevicePicker({
        transport: payload?.transport,
        devices: payload?.devices,
      });
      return {
        ok: triggered.ok,
        requestId: triggered.requestId,
        errorCode: triggered.errorCode,
      };
    }
  );
}

const initialPgnArg = extractPgnPathFromArgv(process.argv.slice(app.isPackaged ? 1 : 2));
if (initialPgnArg) {
  pendingOpenPgnPath = initialPgnArg;
}

const isVerificationRun =
  process.argv.some((a) => a.startsWith('--verify-screenshot=')) ||
  getE2eHarnessConfig()?.bypassSingleInstanceLock === true;
const gotSingleInstanceLock = isVerificationRun ? true : app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine, workingDirectory) => {
    const incomingPgn = extractPgnPathFromArgv(commandLine.slice(1), workingDirectory);
    if (incomingPgn) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('files:openPgnPath', incomingPgn);
      } else {
        pendingOpenPgnPath = incomingPgn;
      }
    }
    revealMainWindowOnSecondInstance(mainWindow, getE2eWindowDisplayMode());
  });

  app.whenReady().then(() => {
    registerIpcHandlers();
    if (!eboardSessionRegistered && session.defaultSession) {
      eboardSessionRegistered = true;
      getOrCreateEBoardBridge().registerEBoardSessionHandlers(session.defaultSession);
    }
    createMainWindow();
    void getOrCreateLichessBotService().initAutoConnectIfEnabled();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });
}

app.on('before-quit', () => {
  eboardBridge?.dispose();
  void lichessBotService?.disconnect();
  broadcastWatcher?.stop();
  uciManager?.disposeAll();
  dbEngine?.cancelImport();
});

app.on('window-all-closed', () => {
  eboardBridge?.dispose();
  broadcastWatcher?.stop();
  uciManager?.disposeAll();
  dbEngine?.cancelImport();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
