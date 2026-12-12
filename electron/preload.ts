import { contextBridge, ipcRenderer } from 'electron';

const api = {
  discoverEngines: (customDir?: string) => ipcRenderer.invoke('uci:discover', customDir),
  selectEngineExecutable: () => ipcRenderer.invoke('uci:selectExe'),
  selectEngineDirectory: () => ipcRenderer.invoke('uci:selectDir'),
  selectSyzygyDirectory: () => ipcRenderer.invoke('uci:selectSyzygyDir'),
  selectAnyFile: (title?: string) => ipcRenderer.invoke('files:selectAnyFile', title),
  probeUciEngine: (exePath: string) => ipcRenderer.invoke('uci:probeEngine', exePath),
  configureEngines: (configs: unknown) => ipcRenderer.invoke('uci:configure', configs),
  startAnalysis: (payload: { fen: string; isThreatSearch?: boolean; maxDepth?: number }) =>
    ipcRenderer.invoke('uci:startAnalysis', payload),
  stopAnalysis: () => ipcRenderer.invoke('uci:stopAnalysis'),
  playEngineMove: (payload: unknown) => ipcRenderer.invoke('uci:playMove', payload),
  forcePlayMoveNow: () => ipcRenderer.invoke('uci:forcePlayMoveNow'),
  cancelPlayMove: () => ipcRenderer.invoke('uci:cancelPlayMove'),
  disposePlayEngine: () => ipcRenderer.invoke('uci:disposePlayEngine'),
  requestHintMove: (payload: unknown) => ipcRenderer.invoke('uci:requestHintMove', payload),
  evaluatePositionTopLines: (payload: unknown) => ipcRenderer.invoke('uci:evalTopLines', payload),
  runBatchGameReview: (payload: unknown) => ipcRenderer.invoke('uci:batchReview', payload),
  cancelBatchGameReview: () => ipcRenderer.invoke('uci:cancelBatch'),
  onEngineUpdate: (callback: (states: unknown[]) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, states: unknown[]) => callback(states);
    ipcRenderer.on('uci:update', handler);
    return () => ipcRenderer.removeListener('uci:update', handler);
  },
  onBatchProgress: (callback: (progress: { completed: number; total: number }) => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      progress: { completed: number; total: number }
    ) => callback(progress);
    ipcRenderer.on('uci:batchProgress', handler);
    return () => ipcRenderer.removeListener('uci:batchProgress', handler);
  },
  openPgnFile: () => ipcRenderer.invoke('files:openPgn'),
  savePgnFile: (payload: { defaultName: string; content: string }) =>
    ipcRenderer.invoke('files:savePgn', payload),
  exportPdf: (payload: { defaultName: string; htmlContent: string }) =>
    ipcRenderer.invoke('files:exportPdf', payload),
  dbInit: (builtInPgnText?: string) => ipcRenderer.invoke('db:init', builtInPgnText),
  dbListSources: () => ipcRenderer.invoke('db:listSources'),
  dbImportPgnDialog: () => ipcRenderer.invoke('db:importPgnDialog'),
  dbCancelImport: () => ipcRenderer.invoke('db:cancelImport'),
  dbRemoveSource: (sourceId: string) => ipcRenderer.invoke('db:removeSource', sourceId),
  dbQueryGames: (req: unknown) => ipcRenderer.invoke('db:queryGames', req),
  dbQueryPosition: (fen: string) => ipcRenderer.invoke('db:queryPosition', fen),
  dbGetGamePgn: (gameId: string) => ipcRenderer.invoke('db:getGamePgn', gameId),
  onDbImportProgress: (callback: (progress: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: unknown) => callback(progress);
    ipcRenderer.on('db:importProgress', handler);
    return () => ipcRenderer.removeListener('db:importProgress', handler);
  },
  dbProfileOpponent: (req: unknown) => ipcRenderer.invoke('db:profileOpponent', req),
  dbListPlayers: (query: string) => ipcRenderer.invoke('db:listPlayers', query),
  dbScanRepertoireNovelties: (req: unknown) => ipcRenderer.invoke('db:scanRepertoireNovelties', req),
  horizonSaveProject: (payload: { defaultName: string; content: string }) =>
    ipcRenderer.invoke('horizon:saveProject', payload),
  horizonOpenProject: () => ipcRenderer.invoke('horizon:openProject'),
  bookList: () => ipcRenderer.invoke('book:list'),
  bookAddBinDialog: () => ipcRenderer.invoke('book:addBinDialog'),
  bookRemove: (bookId: string) => ipcRenderer.invoke('book:remove', bookId),
  bookQueryPosition: (fen: string) => ipcRenderer.invoke('book:queryPosition', fen),
  cloudQueryCustom: (req: unknown) => ipcRenderer.invoke('cloud:queryCustom', req),
  hubFetchCatalog: () => ipcRenderer.invoke('hub:fetchCatalog'),
  hubDownloadPgn: (payload: { url: string; title: string }) =>
    ipcRenderer.invoke('hub:downloadPgn', payload),
  hubDownloadBook: (payload: { url: string; name: string }) =>
    ipcRenderer.invoke('hub:downloadBook', payload),
  hubDownloadEngine: (payload: {
    id: string;
    name: string;
    repo: string;
    assetKeyword: string;
  }) => ipcRenderer.invoke('hub:downloadEngine', payload),
  onHubDownloadProgress: (
    callback: (prog: { itemId: string; label: string; percent: number; status: string }) => void
  ) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      prog: { itemId: string; label: string; percent: number; status: string }
    ) => callback(prog);
    ipcRenderer.on('hub:progress', handler);
    return () => ipcRenderer.removeListener('hub:progress', handler);
  },
  windowMinimize: () => ipcRenderer.invoke('win:minimize'),
  windowMaximizeToggle: () => ipcRenderer.invoke('win:maximizeToggle'),
  windowClose: () => ipcRenderer.invoke('win:close'),
  updaterGetVersion: () => ipcRenderer.invoke('updater:getVersion'),
  updaterCheck: () => ipcRenderer.invoke('updater:check'),
  updaterInstall: (payload: { downloadUrl: string; assetName: string }) =>
    ipcRenderer.invoke('updater:install', payload),
  updaterOpenReleasePage: (url: string) => ipcRenderer.invoke('updater:openReleasePage', url),
  onUpdaterProgress: (
    callback: (prog: { status: string; percent: number; message: string }) => void
  ) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      prog: { status: string; percent: number; message: string }
    ) => callback(prog);
    ipcRenderer.on('updater:progress', handler);
    return () => ipcRenderer.removeListener('updater:progress', handler);
  },
};

contextBridge.exposeInMainWorld('shamata', api);
