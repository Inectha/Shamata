import { contextBridge, ipcRenderer } from 'electron';

const api = {
  e2eSkipWelcomeModal:
    process.env.SHAMATA_E2E_MODE === '1'
      ? Boolean(ipcRenderer.sendSync('e2e:shouldSkipWelcomeModal'))
      : false,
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
  forcePlayMoveNow: (slot?: string) => ipcRenderer.invoke('uci:forcePlayMoveNow', slot),
  cancelPlayMove: (slot?: string) => ipcRenderer.invoke('uci:cancelPlayMove', slot),
  disposePlayEngine: (slot?: string) => ipcRenderer.invoke('uci:disposePlayEngine', slot),
  requestHintMove: (payload: unknown) => ipcRenderer.invoke('uci:requestHintMove', payload),
  evaluatePositionTopLines: (payload: unknown) => ipcRenderer.invoke('uci:evalTopLines', payload),
  cancelHorizonEvaluation: () => ipcRenderer.invoke('uci:cancelHorizon'),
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
  readPgnByPath: (filePath: string) => ipcRenderer.invoke('files:readPgnByPath', filePath),
  consumePendingPgn: () => ipcRenderer.invoke('files:consumePendingPgn'),
  onOpenPgnPath: (callback: (filePath: string) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, filePath: string) => callback(filePath);
    ipcRenderer.on('files:openPgnPath', handler);
    return () => ipcRenderer.removeListener('files:openPgnPath', handler);
  },
  openDefaultAppsSettings: () => ipcRenderer.invoke('system:openDefaultAppsSettings'),
  getHardwareProfile: () => ipcRenderer.invoke('system:getHardwareProfile'),
  savePgnFile: (payload: { defaultName: string; content: string }) =>
    ipcRenderer.invoke('files:savePgn', payload),
  exportPdf: (payload: { defaultName: string; htmlContent: string; lang?: 'en' | 'nl' }) =>
    ipcRenderer.invoke('files:exportPdf', payload),
  saveMarkdownFile: (payload: { defaultName: string; markdownContent: string }) =>
    ipcRenderer.invoke('files:saveMarkdown', payload),
  copyText: (text: string) => ipcRenderer.invoke('files:copyText', text),
  dbInit: (builtInPgnText?: string) => ipcRenderer.invoke('db:init', builtInPgnText),
  dbListSources: () => ipcRenderer.invoke('db:listSources'),
  dbImportPgnDialog: () => ipcRenderer.invoke('db:importPgnDialog'),
  dbCancelImport: () => ipcRenderer.invoke('db:cancelImport'),
  dbRemoveSource: (sourceId: string) => ipcRenderer.invoke('db:removeSource', sourceId),
  dbQueryGames: (req: unknown) => ipcRenderer.invoke('db:queryGames', req),
  dbQueryPosition: (fen: string, options?: { minElo?: number; sourceId?: string }) =>
    ipcRenderer.invoke('db:queryPosition', fen, options),
  dbGetGamePgn: (gameId: string) => ipcRenderer.invoke('db:getGamePgn', gameId),
  dbImportPgnText: (payload: {
    pgnText: string;
    sourceName: string;
    sourceId?: string;
    replaceExisting?: boolean;
  }) => ipcRenderer.invoke('db:importPgnText', payload),
  dbAddGamePgn: (payload: { pgn: string; sourceName?: string }) =>
    ipcRenderer.invoke('db:addGamePgn', payload),
  broadcastFetchPgnUrl: (payload: { url: string; etag?: string; lastModified?: string }) =>
    ipcRenderer.invoke('broadcast:fetchPgnUrl', payload),
  broadcastSelectPgnWatchFile: () => ipcRenderer.invoke('broadcast:selectPgnWatchFile'),
  broadcastStartFileWatch: (filePath: string) =>
    ipcRenderer.invoke('broadcast:startFileWatch', filePath),
  broadcastStopFileWatch: () => ipcRenderer.invoke('broadcast:stopFileWatch'),
  onBroadcastWatchedPgnUpdate: (callback: (payload: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on('broadcast:watchedPgnUpdate', handler);
    return () => ipcRenderer.removeListener('broadcast:watchedPgnUpdate', handler);
  },
  onDbImportProgress: (callback: (progress: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: unknown) => callback(progress);
    ipcRenderer.on('db:importProgress', handler);
    return () => ipcRenderer.removeListener('db:importProgress', handler);
  },
  dbProfileOpponent: (req: unknown) => ipcRenderer.invoke('db:profileOpponent', req),
  dbGetPlayerDiagnosticGames: (req: { playerName: string; color: 'all' | 'w' | 'b'; limit?: number }) =>
    ipcRenderer.invoke('db:getPlayerDiagnosticGames', req),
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
  hubCancelDownload: (itemId?: string) => ipcRenderer.invoke('hub:cancel', itemId),
  hubGetStatus: () => ipcRenderer.invoke('hub:getStatus'),
  hubOpenFolder: () => ipcRenderer.invoke('hub:openFolder'),
  hubRemoveItem: (id: string) => ipcRenderer.invoke('hub:removeItem', id),
  hubGetSyzygyStatus: (customDir?: string) => ipcRenderer.invoke('hub:getSyzygyStatus', customDir),
  hubDownloadSyzygy: (payload: { tier: '3-4' | '3-4-5'; targetDir?: string }) =>
    ipcRenderer.invoke('hub:downloadSyzygy', payload),
  hubImportOnlineGames: (payload: {
    platform: 'lichess' | 'chesscom';
    username: string;
    maxGames: number;
    timeControl: 'all' | 'bullet' | 'blitz' | 'rapid' | 'classical';
    color?: 'both' | 'white' | 'black';
  }) => ipcRenderer.invoke('hub:importOnlineGames', payload),
  repertoireLoadState: () => ipcRenderer.invoke('repertoire:loadState'),
  repertoireSaveState: (payload: { repertoire?: unknown[]; srsStore?: Record<string, unknown> }) =>
    ipcRenderer.invoke('repertoire:saveState', payload),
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
  setTitleBarOverlay: (payload: { color: string; symbolColor: string }) =>
    ipcRenderer.invoke('win:setTitleBarOverlay', payload),
  importPieceSetFolder: () => ipcRenderer.invoke('theme:importPieceSetFolder'),
  importBoardImage: () => ipcRenderer.invoke('theme:importBoardImage'),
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
  lichessBotGetSnapshot: () => ipcRenderer.invoke('lichessBot:getSnapshot'),
  lichessBotSaveToken: (token: string) => ipcRenderer.invoke('lichessBot:saveToken', token),
  lichessBotClearToken: () => ipcRenderer.invoke('lichessBot:clearToken'),
  lichessBotVerifyAccount: () => ipcRenderer.invoke('lichessBot:verifyAccount'),
  lichessBotUpgradeAccount: () => ipcRenderer.invoke('lichessBot:upgradeAccount'),
  lichessBotUpdateConfig: (patch: unknown) => ipcRenderer.invoke('lichessBot:updateConfig', patch),
  lichessBotConnect: () => ipcRenderer.invoke('lichessBot:connect'),
  lichessBotDisconnect: () => ipcRenderer.invoke('lichessBot:disconnect'),
  lichessBotSetPauseChallenges: (paused: boolean) =>
    ipcRenderer.invoke('lichessBot:setPauseChallenges', paused),
  lichessBotRespondChallenge: (payload: unknown) =>
    ipcRenderer.invoke('lichessBot:respondChallenge', payload),
  lichessBotCreateChallenge: (payload: unknown) =>
    ipcRenderer.invoke('lichessBot:createChallenge', payload),
  lichessBotChallengeAi: (payload: unknown) =>
    ipcRenderer.invoke('lichessBot:challengeAi', payload),
  lichessBotAbortOrResign: (gameId: string) =>
    ipcRenderer.invoke('lichessBot:abortOrResign', gameId),
  lichessBotSendChat: (payload: unknown) => ipcRenderer.invoke('lichessBot:sendChat', payload),
  lichessBotClearLogs: () => ipcRenderer.invoke('lichessBot:clearLogs'),
  lichessBotSetLanguage: (lang: string) => ipcRenderer.invoke('lichessBot:setLanguage', lang),
  selectBotBookBinFile: () => ipcRenderer.invoke('lichessBot:selectBookBin'),
  onLichessBotUpdate: (callback: (snapshot: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: unknown) => callback(snapshot);
    ipcRenderer.on('lichessBot:update', handler);
    return () => ipcRenderer.removeListener('lichessBot:update', handler);
  },
  eboardProbeLiveChess: (payload?: { endpoint?: string; timeoutMs?: number }) =>
    ipcRenderer.invoke('eboard:probeLiveChess', payload),
  eboardConnectLiveChess: (payload?: {
    endpoint?: string;
    tableSerial?: string;
    role?: 'desk-input' | 'broadcast-source';
  }) => ipcRenderer.invoke('eboard:connectLiveChess', payload),
  eboardDisconnectLiveChess: () => ipcRenderer.invoke('eboard:disconnectLiveChess'),
  eboardSubscribeLiveChessTable: (payload: { tableSerial: string | null }) =>
    ipcRenderer.invoke('eboard:subscribeLiveChessTable', payload),
  eboardSendLiveChessCommand: (payload: {
    command: string;
    args?: Record<string, unknown>;
  }) => ipcRenderer.invoke('eboard:sendLiveChessCommand', payload),
  eboardResolveDevicePicker: (requestId: string, selectedDeviceId: string) =>
    ipcRenderer.invoke('eboard:resolveDevicePicker', requestId, selectedDeviceId),
  eboardExportDebugTrace: (payload: { jsonText: string; defaultFilename?: string }) =>
    ipcRenderer.invoke('eboard:exportDebugTrace', payload),
  eboardOpenDebugTrace: () => ipcRenderer.invoke('eboard:openDebugTrace'),
  onEboardBridgeEvent: (callback: (event: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, evt: unknown) => callback(evt);
    ipcRenderer.on('eboard:bridgeEvent', handler);
    return () => ipcRenderer.removeListener('eboard:bridgeEvent', handler);
  },
  onEboardDevicePickerRequest: (callback: (request: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, req: unknown) => callback(req);
    ipcRenderer.on('eboard:devicePickerRequest', handler);
    return () => ipcRenderer.removeListener('eboard:devicePickerRequest', handler);
  },
};

contextBridge.exposeInMainWorld('shamata', api);
