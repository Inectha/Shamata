import { app, safeStorage } from 'electron';
import { getE2eLoopbackLichessBaseUrl } from './e2eHarness';
import * as fs from 'fs';
import * as path from 'path';
import type { PolyglotBookManager, PolyglotBookMove } from './polyglotBook';
import type { PlayWorkerSlot, UciMultiEngineManager } from './uciManager';

export type LichessBotPresetId = 'safe' | 'club' | 'competitive' | 'bullet_turbo';

export type LichessDeclineReason =
  | 'generic'
  | 'later'
  | 'tooFast'
  | 'tooSlow'
  | 'timeControl'
  | 'rated'
  | 'casual'
  | 'standard'
  | 'variant'
  | 'noBot'
  | 'onlyBot';

export type LichessSpeedId =
  | 'ultraBullet'
  | 'bullet'
  | 'blitz'
  | 'rapid'
  | 'classical'
  | 'correspondence';

export interface LichessBotConfig {
  preset: LichessBotPresetId;
  autoConnect: boolean;
  maxConcurrentGames: number;
  engineId: string;
  enginePath: string;
  engineName: string;
  threads: number;
  hashMb: number;
  moveOverheadMs: number;
  ponder: boolean;
  syzygyPath: string;
  eloLimit: number | null;
  shamataStyle: string;
  customOptions: Record<string, string | number | boolean>;
  usePolyglotBook: boolean;
  bookPath?: string;
  bookMaxPlies: number;
  bookPickMode: 'best' | 'weighted';
  ratedMode: 'both' | 'rated' | 'casual';
  allowedSpeeds: Record<LichessSpeedId, boolean>;
  minInitialSec: number;
  maxInitialSec: number;
  minIncrementSec: number;
  maxIncrementSec: number;
  allowChess960: boolean;
  allowHumans: boolean;
  allowBots: boolean;
  minOpponentRating: number;
  maxOpponentRating: number;
  whitelist: string[];
  blacklist: string[];
  maxGamesPerOpponentPerHour: number;
  autoAcceptChallenges: boolean;
  autoMatchEnabled?: boolean;
  autoMatchIntervalSec?: number;
  autoMatchClock?: string;
  autoMatchRated?: boolean;
  autoMatchRatingDelta?: number;
  greetingChat: string;
  goodbyeChat: string;
  autoResignCp: number | null;
  autoResignPlies: number;
  autoDrawOfferCp: number | null;
  autoDrawMinPlies: number;
}

export interface LichessPerfStat {
  games: number;
  rating: number;
  rd?: number;
  prog?: number;
  prov?: boolean;
}

export interface LichessAccountInfo {
  id: string;
  username: string;
  title: string;
  isBotAccount: boolean;
  url: string;
  online?: boolean;
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  perfs: Partial<Record<LichessSpeedId | 'chess960', LichessPerfStat>>;
  fetchedAt: number;
}

export interface LichessChallengeItem {
  id: string;
  direction: 'in' | 'out';
  challengerName: string;
  challengerTitle?: string;
  challengerRating: number | null;
  challengerProvisional?: boolean;
  isChallengerBot: boolean;
  variantKey: string;
  rated: boolean;
  speed: string;
  initialSec: number | null;
  incrementSec: number | null;
  color: 'white' | 'black' | 'random';
  receivedAt: number;
  filterVerdict?: {
    accept: boolean;
    declineReason?: LichessDeclineReason;
    explanation: string;
  };
}

export interface LichessLiveGameState {
  gameId: string;
  rated: boolean;
  variantKey: string;
  speed: string;
  botColor: 'w' | 'b';
  opponentName: string;
  opponentTitle?: string;
  opponentRating: number | null;
  initialFen: string;
  currentFen: string;
  uciMoves: string[];
  lastMoveSan: string;
  wtimeMs: number;
  btimeMs: number;
  wincMs: number;
  bincMs: number;
  status: string;
  winner?: 'white' | 'black';
  engineThinking: boolean;
  lastEvalWhiteCp: number | null;
  lastDepth: number;
  lastNps: number;
  bookMoveUsed?: boolean;
  chatMessages: Array<{ sender: string; text: string; room: string; ts: number }>;
  startedAt: number;
}

export interface LichessCompletedGameRecord {
  gameId: string;
  finishedAt: number;
  botColor: 'w' | 'b';
  opponentName: string;
  opponentRating: number | null;
  rated: boolean;
  speed: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  botOutcome: 'win' | 'draw' | 'loss' | 'aborted';
  status: string;
  plies: number;
  pgn: string;
}

export interface LichessBotLogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'warn' | 'error' | 'game';
  category: 'auth' | 'stream' | 'challenge' | 'engine' | 'game';
  message: string;
}

export interface LichessBotSnapshot {
  hasSavedToken: boolean;
  encryptionAvailable: boolean;
  connectionStatus: 'disconnected' | 'connecting' | 'online' | 'reconnecting' | 'error';
  pauseNewChallenges: boolean;
  lastError: string | null;
  account: LichessAccountInfo | null;
  config: LichessBotConfig;
  activeGames: LichessLiveGameState[];
  pendingChallenges: LichessChallengeItem[];
  recentGames: LichessCompletedGameRecord[];
  logs: LichessBotLogEntry[];
}

const STANDARD_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
function getLichessBase(): string {
  return getE2eLoopbackLichessBaseUrl() || 'https://lichess.org';
}

const dynamicEsmImport = new Function('modPath', 'return import(modPath)') as (
  modPath: string
) => Promise<Record<string, unknown>>;

async function loadEsmMod(modPath: string): Promise<Record<string, unknown>> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(modPath) as Record<string, unknown>;
  } catch {
    return dynamicEsmImport(modPath);
  }
}

interface BotChessopsRuntime {
  Chess: {
    fromSetup(setup: unknown): { isErr: boolean; unwrap(): BotChessPos };
  };
  defaultSetup(): unknown;
  parseUci(uci: string): unknown | undefined;
  parseFen(fen: string): { isErr: boolean; unwrap(): unknown };
  makeFen(setup: unknown): string;
  makeSanAndPlay(pos: BotChessPos, move: unknown): string;
}

interface BotChessPos {
  turn: 'white' | 'black';
  toSetup(): unknown;
}

let cachedBotChessops: BotChessopsRuntime | null = null;

async function getBotChessops(): Promise<BotChessopsRuntime> {
  if (cachedBotChessops) return cachedBotChessops;
  const [core, fenMod, sanMod] = await Promise.all([
    loadEsmMod('chessops'),
    loadEsmMod('chessops/fen'),
    loadEsmMod('chessops/san'),
  ]);
  cachedBotChessops = {
    Chess: core.Chess as BotChessopsRuntime['Chess'],
    defaultSetup: core.defaultSetup as BotChessopsRuntime['defaultSetup'],
    parseUci: core.parseUci as BotChessopsRuntime['parseUci'],
    parseFen: fenMod.parseFen as BotChessopsRuntime['parseFen'],
    makeFen: fenMod.makeFen as BotChessopsRuntime['makeFen'],
    makeSanAndPlay: sanMod.makeSanAndPlay as BotChessopsRuntime['makeSanAndPlay'],
  };
  return cachedBotChessops;
}

async function replayUciMoves(
  initialFen: string,
  uciMoves: string[]
): Promise<{
  currentFen: string;
  turn: 'w' | 'b';
  sanMoves: string[];
  lastMoveSan: string;
}> {
  const co = await getBotChessops();
  const startFen =
    !initialFen || initialFen === 'startpos' ? STANDARD_START_FEN : initialFen;
  const parsedSetup = co.parseFen(startFen);
  const setup = parsedSetup.isErr ? co.defaultSetup() : parsedSetup.unwrap();
  const posRes = co.Chess.fromSetup(setup);
  if (posRes.isErr) {
    return {
      currentFen: STANDARD_START_FEN,
      turn: uciMoves.length % 2 === 0 ? 'w' : 'b',
      sanMoves: [],
      lastMoveSan: '',
    };
  }
  const pos = posRes.unwrap();
  const sanMoves: string[] = [];
  for (const uci of uciMoves) {
    const mv = co.parseUci(uci);
    if (!mv) break;
    try {
      const san = co.makeSanAndPlay(pos, mv);
      sanMoves.push(san);
    } catch {
      break;
    }
  }
  const currentFen = co.makeFen(pos.toSetup());
  const turn: 'w' | 'b' = pos.turn === 'black' ? 'b' : 'w';
  return {
    currentFen,
    turn,
    sanMoves,
    lastMoveSan: sanMoves.length > 0 ? sanMoves[sanMoves.length - 1] : '',
  };
}

const ENGLISH_DEFAULT_GREETING_CHAT =
  'Hello! Good luck and have fun — powered by Shamata Chess Studio.';
const ENGLISH_DEFAULT_GOODBYE_CHAT = 'Thanks for the game!';
const LEGACY_DUTCH_GREETING_RE =
  /^Hallo! Succes en veel plezier\s*(?:—|–|--|-)\s*aangedreven door Shamata Chess Studio\.$/;
const LEGACY_DUTCH_GOODBYE = 'Bedankt voor de partij!';

function migrateLegacyLichessBotChat(cfg: {
  greetingChat?: string;
  goodbyeChat?: string;
}): { greetingChat?: string; goodbyeChat?: string; migrated: boolean } {
  let migrated = false;
  let greetingChat = cfg.greetingChat;
  let goodbyeChat = cfg.goodbyeChat;

  if (typeof greetingChat === 'string' && LEGACY_DUTCH_GREETING_RE.test(greetingChat.trim())) {
    greetingChat = ENGLISH_DEFAULT_GREETING_CHAT;
    migrated = true;
  }

  if (typeof goodbyeChat === 'string' && goodbyeChat.trim() === LEGACY_DUTCH_GOODBYE) {
    goodbyeChat = ENGLISH_DEFAULT_GOODBYE_CHAT;
    migrated = true;
  }

  return {
    ...(greetingChat !== undefined ? { greetingChat } : {}),
    ...(goodbyeChat !== undefined ? { goodbyeChat } : {}),
    migrated,
  };
}

function createDefaultConfig(defaultEnginePath: string): LichessBotConfig {
  return {
    preset: 'club',
    autoConnect: false,
    maxConcurrentGames: 1,
    engineId: 'shamata-default',
    enginePath: defaultEnginePath,
    engineName: 'Shamata-NNUE',
    threads: 2,
    hashMb: 128,
    moveOverheadMs: 180,
    ponder: false,
    syzygyPath: '',
    eloLimit: null,
    shamataStyle: '',
    customOptions: {},
    usePolyglotBook: true,
    bookPath: '',
    bookMaxPlies: 12,
    bookPickMode: 'weighted',
    ratedMode: 'both',
    allowedSpeeds: {
      ultraBullet: false,
      bullet: true,
      blitz: true,
      rapid: true,
      classical: false,
      correspondence: false,
    },
    minInitialSec: 60,
    maxInitialSec: 1800,
    minIncrementSec: 0,
    maxIncrementSec: 30,
    allowChess960: false,
    allowHumans: true,
    allowBots: true,
    minOpponentRating: 800,
    maxOpponentRating: 3400,
    whitelist: [],
    blacklist: [],
    maxGamesPerOpponentPerHour: 6,
    autoAcceptChallenges: true,
    autoMatchEnabled: false,
    autoMatchIntervalSec: 45,
    autoMatchClock: '180+2',
    autoMatchRated: false,
    autoMatchRatingDelta: 250,
    greetingChat: ENGLISH_DEFAULT_GREETING_CHAT,
    goodbyeChat: ENGLISH_DEFAULT_GOODBYE_CHAT,
    autoResignCp: null,
    autoResignPlies: 5,
    autoDrawOfferCp: null,
    autoDrawMinPlies: 80,
  };
}

function evaluateChallengeFilter(
  challenge: LichessChallengeItem,
  config: LichessBotConfig,
  activeGamesCount: number,
  pauseNewChallenges: boolean,
  recentOpponentCounts: Record<string, number>,
  lang: 'en' | 'nl' = 'en'
): { accept: boolean; declineReason?: LichessDeclineReason; explanation: string } {
  const isNl = lang === 'nl';
  const challengerLower = (challenge.challengerName || '').trim().toLowerCase();
  const whitelistSet = new Set(
    (config.whitelist || []).map((u) => u.trim().toLowerCase()).filter(Boolean)
  );
  const blacklistSet = new Set(
    (config.blacklist || []).map((u) => u.trim().toLowerCase()).filter(Boolean)
  );

  if (challengerLower && blacklistSet.has(challengerLower)) {
    return {
      accept: false,
      declineReason: 'generic',
      explanation: isNl
        ? `Uitdager '${challenge.challengerName}' staat op de blokkeerlijst.`
        : `Challenger '${challenge.challengerName}' is on the blacklist.`,
    };
  }
  if (pauseNewChallenges) {
    return {
      accept: false,
      declineReason: 'later',
      explanation: isNl
        ? 'Bot accepteert tijdelijk geen nieuwe uitdagingen.'
        : 'Bot is temporarily not accepting new challenges.',
    };
  }
  if (activeGamesCount >= Math.max(1, config.maxConcurrentGames)) {
    return {
      accept: false,
      declineReason: 'later',
      explanation: isNl
        ? `Max gelijktijdige partijen bereikt (${activeGamesCount}/${config.maxConcurrentGames}).`
        : `Max concurrent games reached (${activeGamesCount}/${config.maxConcurrentGames}).`,
    };
  }

  const isWhitelisted = Boolean(challengerLower && whitelistSet.has(challengerLower));
  if (
    !isWhitelisted &&
    config.maxGamesPerOpponentPerHour > 0 &&
    challengerLower &&
    (recentOpponentCounts[challengerLower] || 0) >= config.maxGamesPerOpponentPerHour
  ) {
    return {
      accept: false,
      declineReason: 'later',
      explanation: isNl
        ? `Uurlimiet per tegenstander bereikt (${config.maxGamesPerOpponentPerHour}/uur).`
        : `Hourly limit per opponent reached (${config.maxGamesPerOpponentPerHour}/hour).`,
    };
  }

  const variant = (challenge.variantKey || 'standard').toLowerCase();
  if (variant !== 'standard' && !(variant === 'chess960' && config.allowChess960)) {
    return {
      accept: false,
      declineReason: config.allowChess960 ? 'variant' : 'standard',
      explanation: isNl
        ? `Variant '${challenge.variantKey}' is uitgeschakeld.`
        : `Variant '${challenge.variantKey}' is disabled.`,
    };
  }

  if (challenge.isChallengerBot && !config.allowBots && !isWhitelisted) {
    return {
      accept: false,
      declineReason: 'noBot',
      explanation: isNl
        ? 'Bot-tegenstanders zijn uitgeschakeld.'
        : 'Bot opponents are disabled.',
    };
  }
  if (!challenge.isChallengerBot && !config.allowHumans && !isWhitelisted) {
    return {
      accept: false,
      declineReason: 'onlyBot',
      explanation: isNl
        ? 'Alleen bot-tegenstanders toegestaan.'
        : 'Only bot opponents allowed.',
    };
  }

  if (config.ratedMode === 'rated' && !challenge.rated) {
    return {
      accept: false,
      declineReason: 'rated',
      explanation: isNl
        ? 'Alleen Rated uitdagingen toegestaan.'
        : 'Only Rated challenges allowed.',
    };
  }
  if (config.ratedMode === 'casual' && challenge.rated) {
    return {
      accept: false,
      declineReason: 'casual',
      explanation: isNl
        ? 'Alleen Casual uitdagingen toegestaan.'
        : 'Only Casual challenges allowed.',
    };
  }

  if (!isWhitelisted) {
    const speedKey = challenge.speed as LichessSpeedId;
    if (speedKey in config.allowedSpeeds && !config.allowedSpeeds[speedKey]) {
      const reason: LichessDeclineReason =
        speedKey === 'ultraBullet' || speedKey === 'bullet'
          ? 'tooFast'
          : speedKey === 'classical' || speedKey === 'correspondence'
            ? 'tooSlow'
            : 'timeControl';
      return {
        accept: false,
        declineReason: reason,
        explanation: isNl
          ? `Tijdcontrole '${challenge.speed}' staat uit.`
          : `Time control '${challenge.speed}' is disabled.`,
      };
    }

    if (typeof challenge.initialSec === 'number') {
      if (challenge.initialSec < config.minInitialSec) {
        return {
          accept: false,
          declineReason: 'tooFast',
          explanation: isNl
            ? `Starttijd (${challenge.initialSec}s) < minimum (${config.minInitialSec}s).`
            : `Initial time (${challenge.initialSec}s) < minimum (${config.minInitialSec}s).`,
        };
      }
      if (challenge.initialSec > config.maxInitialSec) {
        return {
          accept: false,
          declineReason: 'tooSlow',
          explanation: isNl
            ? `Starttijd (${challenge.initialSec}s) > maximum (${config.maxInitialSec}s).`
            : `Initial time (${challenge.initialSec}s) > maximum (${config.maxInitialSec}s).`,
        };
      }
    }

    if (typeof challenge.incrementSec === 'number') {
      if (
        challenge.incrementSec < config.minIncrementSec ||
        challenge.incrementSec > config.maxIncrementSec
      ) {
        return {
          accept: false,
          declineReason: 'timeControl',
          explanation: isNl
            ? `Increment (${challenge.incrementSec}s) buiten bereik.`
            : `Increment (${challenge.incrementSec}s) out of range.`,
        };
      }
    }

    if (typeof challenge.challengerRating === 'number') {
      if (
        challenge.challengerRating < config.minOpponentRating ||
        challenge.challengerRating > config.maxOpponentRating
      ) {
        return {
          accept: false,
          declineReason: 'generic',
          explanation: isNl
            ? `Rating (${challenge.challengerRating}) buiten [${config.minOpponentRating}–${config.maxOpponentRating}].`
            : `Rating (${challenge.challengerRating}) outside [${config.minOpponentRating}–${config.maxOpponentRating}].`,
        };
      }
    }
  }

  return {
    accept: true,
    explanation: isWhitelisted
      ? isNl
        ? 'Whitelisted speler — geaccepteerd.'
        : 'Whitelisted player — accepted.'
      : isNl
        ? 'Voldoet aan alle bot-filters.'
        : 'Meets all bot filters.',
  };
}

interface InternalActiveGame {
  state: LichessLiveGameState;
  abortController: AbortController;
  lastSearchedMovesKey: string;
  greeted: boolean;
  saidGoodbye: boolean;
  sanMoves: string[];
  botEvalHistoryCp: number[];
  consecutiveLowEvalPlies: number;
  consecutiveZeroEvalPlies: number;
}

export class LichessBotService {
  private tokenFilePath: string;
  private stateFilePath: string;
  private defaultEnginePath: string;
  private getUciManager: () => UciMultiEngineManager;
  private getBookManager: () => PolyglotBookManager;
  private onUpdate: (snapshot: LichessBotSnapshot) => void;

  private memoryToken: string | null = null;
  private config: LichessBotConfig;
  private account: LichessAccountInfo | null = null;
  private connectionStatus: LichessBotSnapshot['connectionStatus'] = 'disconnected';
  private pauseNewChallenges = false;
  private lastError: string | null = null;
  private desiredOnline = false;
  private eventAbortController: AbortController | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private autoMatchTimer: NodeJS.Timeout | null = null;
  private autoMatchBootTimer: NodeJS.Timeout | null = null;
  private autoMatchInFlight = false;

  private activeGames = new Map<string, InternalActiveGame>();
  private pendingChallenges = new Map<string, LichessChallengeItem>();
  private recentGames: LichessCompletedGameRecord[] = [];
  private opponentFinishTimestamps: Array<{ opponentLower: string; ts: number }> = [];
  private logs: LichessBotLogEntry[] = [];
  private logSeq = 1;
  private lang: 'en' | 'nl' = 'en';

  private tr(en: string, nl: string): string {
    return this.lang === 'nl' ? nl : en;
  }

  public setLanguage(lang: string): LichessBotSnapshot {
    this.lang = lang === 'nl' ? 'nl' : 'en';
    return this.getSnapshot();
  }

  constructor(opts: {
    defaultEnginePath: string;
    getUciManager: () => UciMultiEngineManager;
    getBookManager: () => PolyglotBookManager;
    onUpdate: (snapshot: LichessBotSnapshot) => void;
  }) {
    const userDataDir = app.getPath('userData');
    this.tokenFilePath = path.join(userDataDir, 'lichess-bot-token.enc');
    this.stateFilePath = path.join(userDataDir, 'lichess-bot-state.json');
    this.defaultEnginePath = opts.defaultEnginePath;
    this.getUciManager = opts.getUciManager;
    this.getBookManager = opts.getBookManager;
    this.onUpdate = opts.onUpdate;

    this.config = createDefaultConfig(opts.defaultEnginePath);
    this.loadPersistedState();
  }

  public hasActiveLiveGames(): boolean {
    return this.activeGames.size > 0;
  }

  public getSnapshot(): LichessBotSnapshot {
    const encryptionAvailable = this.isSafeStorageReady();
    return {
      hasSavedToken: Boolean(this.getDecryptedToken()),
      encryptionAvailable,
      connectionStatus: this.connectionStatus,
      pauseNewChallenges: this.pauseNewChallenges,
      lastError: this.lastError,
      account: this.account,
      config: this.config,
      activeGames: Array.from(this.activeGames.values()).map((g) => g.state),
      pendingChallenges: Array.from(this.pendingChallenges.values()),
      recentGames: this.recentGames,
      logs: this.logs,
    };
  }

  public async initAutoConnectIfEnabled(): Promise<void> {
    const tok = this.getDecryptedToken();
    if (!tok) return;
    await this.verifyAccount();
    if (this.config.autoConnect && this.account?.isBotAccount) {
      await this.connect();
    }
  }

  public async saveToken(rawToken: string): Promise<{
    ok: boolean;
    error?: string;
    account?: LichessAccountInfo | null;
  }> {
    const token = (rawToken || '').trim();
    if (!token || token.length < 10) {
      return { ok: false, error: this.tr('Invalid Lichess API token.', 'Ongeldig Lichess API-token.') };
    }

    this.memoryToken = token;
    if (this.isSafeStorageReady()) {
      try {
        const encrypted = safeStorage.encryptString(token);
        fs.writeFileSync(this.tokenFilePath, encrypted);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        this.addLog(
          'warn',
          'auth',
          this.tr(
            `Could not store token encrypted on disk (session memory only): ${detail}`,
            `Token kon niet versleuteld op schijf worden opgeslagen (alleen sessie-geheugen): ${detail}`
          )
        );
      }
    }

    const verifyRes = await this.verifyAccount();
    this.broadcast();
    return verifyRes;
  }

  public clearToken(): LichessBotSnapshot {
    void this.disconnect();
    this.memoryToken = null;
    this.account = null;
    this.lastError = null;
    try {
      if (fs.existsSync(this.tokenFilePath)) {
        fs.unlinkSync(this.tokenFilePath);
      }
    } catch {
      // ignore
    }
    this.savePersistedState();
    this.addLog(
      'info',
      'auth',
      this.tr('Lichess API token securely cleared.', 'Lichess API-token veilig gewist.')
    );
    this.broadcast();
    return this.getSnapshot();
  }

  public updateConfig(patch: Partial<LichessBotConfig>): LichessBotSnapshot {
    this.config = {
      ...this.config,
      ...patch,
      allowedSpeeds: patch.allowedSpeeds
        ? { ...this.config.allowedSpeeds, ...patch.allowedSpeeds }
        : this.config.allowedSpeeds,
      customOptions: patch.customOptions
        ? { ...patch.customOptions }
        : this.config.customOptions,
    };
    if (typeof this.config.bookPath === 'string') {
      this.config.bookPath = this.config.bookPath.trim();
    }
    if (typeof this.config.syzygyPath === 'string') {
      this.config.syzygyPath = this.config.syzygyPath.trim();
    }
    if (!this.config.enginePath && this.defaultEnginePath) {
      this.config.enginePath = this.defaultEnginePath;
    }
    this.savePersistedState();
    this.syncAutoMatchTimer();
    this.broadcast();
    return this.getSnapshot();
  }

  public setPauseChallenges(paused: boolean): LichessBotSnapshot {
    this.pauseNewChallenges = Boolean(paused);
    this.addLog(
      'info',
      'challenge',
      this.pauseNewChallenges
        ? this.tr(
            'New challenges paused (active games will finish).',
            'Nieuwe uitdagingen gepauzeerd (lopende partijen worden uitgespeeld).'
          )
        : this.tr('Challenges resumed.', 'Uitdagingen weer hervat.')
    );
    this.syncAutoMatchTimer();
    this.broadcast();
    return this.getSnapshot();
  }

  public clearLogs(): LichessBotSnapshot {
    this.logs = [];
    this.broadcast();
    return this.getSnapshot();
  }

  public async verifyAccount(): Promise<{
    ok: boolean;
    error?: string;
    account?: LichessAccountInfo | null;
  }> {
    const token = this.getDecryptedToken();
    if (!token) {
      return { ok: false, error: this.tr('No Lichess API token configured.', 'Geen Lichess API-token ingesteld.') };
    }

    try {
      const res = await fetch(`${getLichessBase()}/api/account`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      if (!res.ok) {
        const msg =
          res.status === 401
            ? this.tr(
                'Invalid or revoked Lichess API token (HTTP 401).',
                'Ongeldig of ingetrokken Lichess API-token (HTTP 401).'
              )
            : this.tr(
                `Lichess account verification failed (HTTP ${res.status}).`,
                `Lichess account-controle mislukt (HTTP ${res.status}).`
              );
        this.lastError = msg;
        this.addLog('error', 'auth', msg);
        this.broadcast();
        return { ok: false, error: msg };
      }

      const data = (await res.json()) as Record<string, unknown>;
      const title = String(data.title || '');
      const countObj = (data.count || {}) as Record<string, unknown>;
      const perfsObj = (data.perfs || {}) as Record<string, Record<string, unknown>>;

      const perfs: LichessAccountInfo['perfs'] = {};
      const perfKeys: Array<LichessSpeedId | 'chess960'> = [
        'ultraBullet',
        'bullet',
        'blitz',
        'rapid',
        'classical',
        'correspondence',
        'chess960',
      ];
      for (const k of perfKeys) {
        const p = perfsObj[k];
        if (p && typeof p.rating === 'number') {
          perfs[k] = {
            games: Number(p.games || 0),
            rating: Number(p.rating),
            rd: typeof p.rd === 'number' ? p.rd : undefined,
            prog: typeof p.prog === 'number' ? p.prog : undefined,
            prov: Boolean(p.prov),
          };
        }
      }

      const username = String(data.username || data.id || 'LichessUser');
      const account: LichessAccountInfo = {
        id: String(data.id || username.toLowerCase()),
        username,
        title,
        isBotAccount: title.toUpperCase() === 'BOT',
        url: String(data.url || `${getLichessBase()}/@/${username}`),
        online: Boolean(data.online),
        totalGames: Number(countObj.all || 0),
        wins: Number(countObj.win || 0),
        draws: Number(countObj.draw || 0),
        losses: Number(countObj.loss || 0),
        perfs,
        fetchedAt: Date.now(),
      };

      this.account = account;
      this.lastError = null;
      this.savePersistedState();
      this.addLog(
        'info',
        'auth',
        this.tr(
          `Connected to Lichess account @${account.username} (${
            account.isBotAccount ? 'BOT account verified' : 'Standard account — not yet a BOT'
          }).`,
          `Verbonden met Lichess-account @${account.username} (${
            account.isBotAccount ? 'BOT-account geverifieerd' : 'Standaard account — nog geen BOT'
          }).`
        )
      );
      this.broadcast();
      return { ok: true, account };
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      const msg = this.tr(
        `Network error connecting to Lichess: ${detail}`,
        `Netwerkfout bij verbinden met Lichess: ${detail}`
      );
      this.lastError = msg;
      this.addLog('error', 'auth', msg);
      this.broadcast();
      return { ok: false, error: msg };
    }
  }

  public async upgradeToBotAccount(): Promise<{
    ok: boolean;
    error?: string;
    account?: LichessAccountInfo | null;
  }> {
    const token = this.getDecryptedToken();
    if (!token) {
      return { ok: false, error: this.tr('No Lichess API token configured.', 'Geen Lichess API-token ingesteld.') };
    }

    try {
      const res = await fetch(`${getLichessBase()}/api/bot/account/upgrade`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        const msg = this.tr(
          `BOT upgrade rejected by Lichess (HTTP ${res.status}): ${
            errBody || 'Account may already have played games or is missing the bot:play scope.'
          }`,
          `BOT-upgrade geweigerd door Lichess (HTTP ${res.status}): ${
            errBody || 'Account heeft mogelijk al gespeelde partijen of mist bot:play scope.'
          }`
        );
        this.lastError = msg;
        this.addLog('error', 'auth', msg);
        this.broadcast();
        return { ok: false, error: msg };
      }
      this.addLog(
        'info',
        'auth',
        this.tr(
          'Account successfully upgraded to official Lichess BOT account!',
          'Account succesvol opgewaardeerd naar officieel Lichess BOT-account!'
        )
      );
      return this.verifyAccount();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      this.addLog('error', 'auth', msg);
      this.broadcast();
      return { ok: false, error: msg };
    }
  }

  public async connect(): Promise<{ ok: boolean; error?: string }> {
    const token = this.getDecryptedToken();
    if (!token) {
      const msg = this.tr(
        'Please save a valid Lichess API token (with bot:play scope) first.',
        'Sla eerst een geldig Lichess API-token (met bot:play scope) op.'
      );
      this.lastError = msg;
      this.broadcast();
      return { ok: false, error: msg };
    }

    if (!this.config.enginePath || !fs.existsSync(this.config.enginePath)) {
      if (this.defaultEnginePath && fs.existsSync(this.defaultEnginePath)) {
        this.config.enginePath = this.defaultEnginePath;
      } else {
        const msg = this.tr(
          'Selected local UCI engine not found on disk.',
          'Geselecteerde lokale UCI-engine niet gevonden op schijf.'
        );
        this.lastError = msg;
        this.addLog('error', 'engine', msg);
        this.broadcast();
        return { ok: false, error: msg };
      }
    }

    if (!this.account) {
      const v = await this.verifyAccount();
      if (!v.ok) return { ok: false, error: v.error };
    }

    if (this.account && !this.account.isBotAccount) {
      const msg = this.tr(
        `Account @${this.account.username} does not have a BOT title yet. Use a fresh account with no played games and click "Upgrade to BOT".`,
        `Account @${this.account.username} heeft nog geen BOT-titel. Gebruik een nieuw account zonder gespeelde partijen en klik op "Upgrade naar BOT".`
      );
      this.lastError = msg;
      this.connectionStatus = 'error';
      this.addLog('error', 'auth', msg);
      this.broadcast();
      return { ok: false, error: msg };
    }

    this.desiredOnline = true;
    this.lastError = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.eventAbortController) {
      this.eventAbortController.abort();
      this.eventAbortController = null;
    }

    this.connectionStatus = 'connecting';
    this.broadcast();
    void this.runEventStreamLoop();
    return { ok: true };
  }

  public async disconnect(): Promise<LichessBotSnapshot> {
    this.desiredOnline = false;
    this.stopAutoMatchTimer();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.eventAbortController) {
      this.eventAbortController.abort();
      this.eventAbortController = null;
    }
    for (const [gameId, g] of this.activeGames.entries()) {
      g.abortController.abort();
      const slot: PlayWorkerSlot = `lichess_bot_${gameId}`;
      try {
        this.getUciManager().cancelPlayMove(slot);
      } catch {
        // ignore cancel race during teardown
      }
      this.getUciManager().disposePlayEngine(slot);
    }
    this.activeGames.clear();
    this.pendingChallenges.clear();
    this.connectionStatus = 'disconnected';
    this.addLog(
      'info',
      'stream',
      this.tr(
        'Lichess Bot set offline and engine workers released.',
        'Lichess Bot offline gezet en engine-workers vrijgegeven.'
      )
    );
    this.broadcast();
    return this.getSnapshot();
  }

  private stopAutoMatchTimer(): void {
    if (this.autoMatchBootTimer) {
      clearTimeout(this.autoMatchBootTimer);
      this.autoMatchBootTimer = null;
    }
    if (this.autoMatchTimer) {
      clearInterval(this.autoMatchTimer);
      this.autoMatchTimer = null;
    }
  }

  private syncAutoMatchTimer(): void {
    this.stopAutoMatchTimer();
    if (
      !this.desiredOnline ||
      this.connectionStatus !== 'online' ||
      this.pauseNewChallenges ||
      !this.config.autoMatchEnabled
    ) {
      return;
    }
    const intervalMs = Math.max(15, Number(this.config.autoMatchIntervalSec || 45)) * 1000;
    this.autoMatchTimer = setInterval(() => {
      void this.runAutoMatchTick();
    }, intervalMs);
    // Run a gentle first check after 3 seconds (tracked so disconnect cancels cleanly)
    this.autoMatchBootTimer = setTimeout(() => {
      this.autoMatchBootTimer = null;
      if (!this.desiredOnline || this.connectionStatus !== 'online') return;
      void this.runAutoMatchTick();
    }, 3000);
  }

  private async runAutoMatchTick(): Promise<void> {
    if (
      this.autoMatchInFlight ||
      !this.desiredOnline ||
      this.connectionStatus !== 'online' ||
      this.pauseNewChallenges ||
      !this.config.autoMatchEnabled
    ) {
      return;
    }
    if (this.activeGames.size >= this.config.maxConcurrentGames) return;
    const hasOutgoingPending = Array.from(this.pendingChallenges.values()).some(
      (c) => c.direction === 'out'
    );
    if (hasOutgoingPending) return;

    const token = this.getDecryptedToken();
    if (!token) return;

    this.autoMatchInFlight = true;
    try {
      const clockStr = this.config.autoMatchClock || '180+2';
      const [limitRaw, incRaw] = clockStr.split('+').map((n) => Number(n));
      const clockLimitSec = Number.isFinite(limitRaw) ? limitRaw : 180;
      const clockIncrementSec = Number.isFinite(incRaw) ? incRaw : 2;
      const estSec = clockLimitSec + 40 * clockIncrementSec;
      const speedKey: LichessSpeedId =
        estSec < 29
          ? 'ultraBullet'
          : estSec < 179
            ? 'bullet'
            : estSec < 479
              ? 'blitz'
              : estSec < 1499
                ? 'rapid'
                : 'classical';

      const myRating = this.account?.perfs?.[speedKey]?.rating ?? null;
      const delta = Math.max(50, Number(this.config.autoMatchRatingDelta || 250));
      const selfLower = (this.account?.username || '').toLowerCase();
      const blacklistSet = new Set(
        this.config.blacklist.map((s) => s.trim().toLowerCase()).filter(Boolean)
      );
      const oneHourAgo = Date.now() - 3600_000;

      const res = await fetch(`${getLichessBase()}/api/bot/online?nb=40`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/x-ndjson',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return;
      const text = await res.text();
      const candidates: Array<{ username: string; rating: number | null }> = [];
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const obj = JSON.parse(trimmed) as {
            username?: string;
            id?: string;
            perfs?: Record<string, { rating?: number; prov?: boolean }>;
          };
          const uname = String(obj.username || obj.id || '').trim();
          if (!uname) continue;
          const lower = uname.toLowerCase();
          if (lower === selfLower || blacklistSet.has(lower)) continue;
          if (this.config.maxGamesPerOpponentPerHour > 0) {
            const recentCount = this.opponentFinishTimestamps.filter(
              (r) => r.opponentLower === lower && r.ts >= oneHourAgo
            ).length;
            if (recentCount >= this.config.maxGamesPerOpponentPerHour) continue;
          }
          const oppPerf = obj.perfs?.[speedKey];
          const oppRating = typeof oppPerf?.rating === 'number' ? oppPerf.rating : null;
          if (myRating !== null && oppRating !== null && !oppPerf?.prov) {
            if (Math.abs(oppRating - myRating) > delta) continue;
          }
          candidates.push({ username: uname, rating: oppRating });
        } catch {
          // ignore malformed line
        }
      }

      if (candidates.length === 0) {
        this.addLog(
          'info',
          'challenge',
          this.tr(
            `Auto-Match: no suitable online bot found within ±${delta} Elo (${speedKey}).`,
            `Auto-Match: geen geschikte online bot gevonden binnen ±${delta} Elo (${speedKey}).`
          )
        );
        return;
      }

      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      this.addLog(
        'info',
        'challenge',
        this.tr(
          `Auto-Match: challenging online bot @${pick.username}${pick.rating ? ` (${pick.rating})` : ''} (${clockStr}, ${this.config.autoMatchRated ? 'Rated' : 'Casual'}).`,
          `Auto-Match: daagt online bot @${pick.username}${pick.rating ? ` (${pick.rating})` : ''} uit (${clockStr}, ${this.config.autoMatchRated ? 'Rated' : 'Casual'}).`
        )
      );
      await this.createOutgoingChallenge({
        username: pick.username,
        rated: Boolean(this.config.autoMatchRated),
        clockLimitSec,
        clockIncrementSec,
        color: 'random',
      });
    } catch {
      // Transient network error ignored; next tick retries cleanly
    } finally {
      this.autoMatchInFlight = false;
    }
  }

  public async respondToChallenge(
    challengeId: string,
    accept: boolean,
    reason: LichessDeclineReason = 'generic'
  ): Promise<{ ok: boolean; error?: string }> {
    const token = this.getDecryptedToken();
    if (!token) return { ok: false, error: this.tr('No token.', 'Geen token.') };

    try {
      const url = accept
        ? `${getLichessBase()}/api/challenge/${encodeURIComponent(challengeId)}/accept`
        : `${getLichessBase()}/api/challenge/${encodeURIComponent(challengeId)}/decline`;
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      };
      let body: string | undefined;
      if (!accept) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        body = new URLSearchParams({ reason }).toString();
      }
      const res = await fetch(url, { method: 'POST', headers, body });
      this.pendingChallenges.delete(challengeId);
      this.broadcast();
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        return { ok: false, error: `HTTP ${res.status}: ${txt}` };
      }
      this.addLog(
        'info',
        'challenge',
        accept
          ? this.tr(`Challenge ${challengeId} accepted.`, `Uitdaging ${challengeId} geaccepteerd.`)
          : this.tr(
              `Challenge ${challengeId} declined (${reason}).`,
              `Uitdaging ${challengeId} geweigerd (${reason}).`
            )
      );
      this.broadcast();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  public async createOutgoingChallenge(payload: {
    username: string;
    rated: boolean;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }): Promise<{ ok: boolean; error?: string }> {
    const token = this.getDecryptedToken();
    if (!token) return { ok: false, error: this.tr('No Lichess API token configured.', 'Geen Lichess API-token ingesteld.') };
    const target = (payload.username || '').trim();
    if (!target) return { ok: false, error: this.tr('Enter a Lichess username.', 'Vul een Lichess gebruikersnaam in.') };

    try {
      const form = new URLSearchParams({
        rated: String(Boolean(payload.rated)),
        'clock.limit': String(Math.max(15, Math.round(payload.clockLimitSec))),
        'clock.increment': String(Math.max(0, Math.round(payload.clockIncrementSec))),
        color: payload.color || 'random',
        variant: 'standard',
      });
      const res = await fetch(
        `${getLichessBase()}/api/challenge/${encodeURIComponent(target)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        const msg = this.tr(
          `Failed to challenge @${target} (HTTP ${res.status}): ${txt}`,
          `Uitdagen van @${target} mislukt (HTTP ${res.status}): ${txt}`
        );
        this.addLog('warn', 'challenge', msg);
        this.broadcast();
        return { ok: false, error: msg };
      }
      this.addLog(
        'info',
        'challenge',
        this.tr(
          `Challenge sent to @${target} (${payload.clockLimitSec / 60}+${payload.clockIncrementSec}, ${
            payload.rated ? 'Rated' : 'Casual'
          }).`,
          `Uitdaging verstuurd naar @${target} (${payload.clockLimitSec / 60}+${payload.clockIncrementSec}, ${
            payload.rated ? 'Rated' : 'Casual'
          }).`
        )
      );
      this.broadcast();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  public async challengeLichessAi(payload: {
    level: number;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }): Promise<{ ok: boolean; error?: string }> {
    const token = this.getDecryptedToken();
    if (!token) return { ok: false, error: 'Geen Lichess API-token ingesteld.' };

    try {
      const lvl = Math.max(1, Math.min(8, Math.round(payload.level || 4)));
      const form = new URLSearchParams({
        level: String(lvl),
        'clock.limit': String(Math.max(30, Math.round(payload.clockLimitSec))),
        'clock.increment': String(Math.max(0, Math.round(payload.clockIncrementSec))),
        color: payload.color || 'random',
        variant: 'standard',
      });
      const res = await fetch(`${getLichessBase()}/api/challenge/ai`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        const msg = this.tr(
          `Test game against Lichess AI failed (HTTP ${res.status}): ${txt}`,
          `Testpartij tegen Lichess AI mislukt (HTTP ${res.status}): ${txt}`
        );
        this.addLog('warn', 'challenge', msg);
        this.broadcast();
        return { ok: false, error: msg };
      }
      this.addLog(
        'info',
        'challenge',
        this.tr(
          `Test game started against Lichess Stockfish Level ${lvl}.`,
          `Testpartij gestart tegen Lichess Stockfish Level ${lvl}.`
        )
      );
      this.broadcast();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  public async abortOrResignGame(gameId: string): Promise<{ ok: boolean; error?: string }> {
    const token = this.getDecryptedToken();
    if (!token) return { ok: false, error: this.tr('No token.', 'Geen token.') };
    const active = this.activeGames.get(gameId);
    const action = active && active.state.uciMoves.length < 2 ? 'abort' : 'resign';

    try {
      const res = await fetch(
        `${getLichessBase()}/api/bot/game/${encodeURIComponent(gameId)}/${action}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        }
      );
      if (!res.ok && action === 'abort') {
        const fallback = await fetch(
          `${getLichessBase()}/api/bot/game/${encodeURIComponent(gameId)}/resign`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          }
        );
        if (!fallback.ok) {
          return { ok: false, error: `HTTP ${fallback.status}` };
        }
      }
      this.addLog(
        'warn',
        'game',
        this.tr(
          `Game ${gameId} manually ended (${action}).`,
          `Partij ${gameId} handmatig beëindigd (${action}).`
        )
      );
      this.broadcast();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  public async sendGameChat(
    gameId: string,
    text: string,
    room: 'player' | 'spectator' = 'player'
  ): Promise<{ ok: boolean; error?: string }> {
    const token = this.getDecryptedToken();
    const clean = (text || '').trim().slice(0, 140);
    if (!token || !clean) {
      return { ok: false, error: this.tr('Empty message or no token.', 'Leeg bericht of geen token.') };
    }

    try {
      const form = new URLSearchParams({ room, text: clean });
      const res = await fetch(
        `${getLichessBase()}/api/bot/game/${encodeURIComponent(gameId)}/chat`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  // --- Internal Event & Game NDJSON Stream Loops ---

  private async runEventStreamLoop(): Promise<void> {
    const token = this.getDecryptedToken();
    if (!token || !this.desiredOnline) return;

    const ac = new AbortController();
    this.eventAbortController = ac;

    try {
      const res = await fetch(`${getLichessBase()}/api/stream/event`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/x-ndjson',
        },
        signal: ac.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(
          this.tr(
            `Event stream rejected (HTTP ${res.status}).`,
            `Event-stream geweigerd (HTTP ${res.status}).`
          )
        );
      }

      this.reconnectAttempts = 0;
      this.connectionStatus = 'online';
      this.lastError = null;
      this.addLog('info', 'stream', 'Lichess Bot event-stream is LIVE.');
      this.syncAutoMatchTimer();
      this.broadcast();

      await this.consumeNdjsonStream(res.body, ac.signal, async (evt) => {
        await this.handleIncomingEvent(evt);
      });

      if (this.desiredOnline && !ac.signal.aborted) {
        this.scheduleReconnect(
          this.tr('Event stream closed by server.', 'Event-stream gesloten door server.')
        );
      }
    } catch (err) {
      if (ac.signal.aborted || !this.desiredOnline) return;
      const msg = err instanceof Error ? err.message : String(err);
      this.scheduleReconnect(msg);
    }
  }

  private scheduleReconnect(reason: string): void {
    if (!this.desiredOnline) return;
    this.reconnectAttempts += 1;
    const delaySec = Math.min(30, Math.pow(2, Math.min(4, this.reconnectAttempts)));
    this.connectionStatus = 'reconnecting';
    this.lastError = reason;
    this.addLog(
      'warn',
      'stream',
      this.tr(
        `${reason} Reconnecting in ${delaySec}s (attempt ${this.reconnectAttempts})...`,
        `${reason} Herverbinden over ${delaySec}s (poging ${this.reconnectAttempts})...`
      )
    );
    this.broadcast();

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.desiredOnline) {
        void this.runEventStreamLoop();
      }
    }, delaySec * 1000);
  }

  private async handleIncomingEvent(evt: Record<string, unknown>): Promise<void> {
    const type = String(evt.type || '');
    if (type === 'challenge') {
      const ch = (evt.challenge || {}) as Record<string, unknown>;
      const id = String(ch.id || '');
      if (!id) return;

      const challenger = (ch.challenger || {}) as Record<string, unknown>;
      const destUser = (ch.destUser || {}) as Record<string, unknown>;
      const myId = this.account?.id?.toLowerCase() || '';
      const isOutgoing = String(challenger.id || '').toLowerCase() === myId;

      const tc = (ch.timeControl || {}) as Record<string, unknown>;
      const variantObj = (ch.variant || {}) as Record<string, unknown>;
      const challengerTitle = challenger.title ? String(challenger.title) : '';

      const item: LichessChallengeItem = {
        id,
        direction: isOutgoing ? 'out' : 'in',
        challengerName: isOutgoing
          ? String(destUser.name || destUser.id || 'Opponent')
          : String(challenger.name || challenger.id || 'Challenger'),
        challengerTitle,
        challengerRating:
          typeof challenger.rating === 'number' ? challenger.rating : null,
        challengerProvisional: Boolean(challenger.provisional),
        isChallengerBot: challengerTitle.toUpperCase() === 'BOT',
        variantKey: String(variantObj.key || 'standard'),
        rated: Boolean(ch.rated),
        speed: String(ch.speed || 'blitz'),
        initialSec: typeof tc.limit === 'number' ? tc.limit : null,
        incrementSec: typeof tc.increment === 'number' ? tc.increment : null,
        color:
          ch.color === 'white' || ch.color === 'black' ? ch.color : 'random',
        receivedAt: Date.now(),
      };

      if (isOutgoing) {
        this.pendingChallenges.set(id, item);
        this.broadcast();
        return;
      }

      const verdict = evaluateChallengeFilter(
        item,
        this.config,
        this.activeGames.size,
        this.pauseNewChallenges,
        this.getRecentOpponentCountsLastHour(),
        this.lang
      );
      item.filterVerdict = verdict;

      if (this.config.autoAcceptChallenges) {
        if (verdict.accept) {
          this.addLog(
            'info',
            'challenge',
            `Auto-accept: @${item.challengerName} (${item.speed}, ${
              item.rated ? 'Rated' : 'Casual'
            }).`
          );
          await this.respondToChallenge(id, true);
        } else {
          this.addLog(
            'info',
            'challenge',
            `Auto-decline @${item.challengerName}: ${verdict.explanation}`
          );
          await this.respondToChallenge(id, false, verdict.declineReason || 'generic');
        }
      } else {
        this.pendingChallenges.set(id, item);
        this.addLog(
          'info',
          'challenge',
          this.tr(
            `New queued challenge from @${item.challengerName} (${verdict.explanation})`,
            `Nieuwe uitdaging in wachtrij van @${item.challengerName} (${verdict.explanation})`
          )
        );
        this.broadcast();
      }
      return;
    }

    if (type === 'challengeCanceled' || type === 'challengeDeclined') {
      const ch = (evt.challenge || {}) as Record<string, unknown>;
      const id = String(ch.id || '');
      if (id && this.pendingChallenges.delete(id)) {
        this.addLog(
          'info',
          'challenge',
          this.tr(
            `Challenge ${id} canceled/declined.`,
            `Uitdaging ${id} geannuleerd/geweigerd.`
          )
        );
        this.broadcast();
      }
      return;
    }

    if (type === 'gameStart') {
      const g = (evt.game || {}) as Record<string, unknown>;
      const gameId = String(g.gameId || g.id || '');
      if (!gameId || this.activeGames.has(gameId)) return;
      this.pendingChallenges.delete(gameId);
      void this.startGameStream(gameId, g);
      return;
    }

    if (type === 'gameFinish') {
      const g = (evt.game || {}) as Record<string, unknown>;
      const gameId = String(g.gameId || g.id || '');
      if (!gameId) return;
      const active = this.activeGames.get(gameId);
      if (active) {
        await this.finalizeActiveGame(active, String(g.status || active.state.status || 'finished'));
      }
      void this.verifyAccount();
    }
  }

  private async startGameStream(
    gameId: string,
    startMeta: Record<string, unknown>
  ): Promise<void> {
    const token = this.getDecryptedToken();
    if (!token) return;

    const ac = new AbortController();
    const botColor: 'w' | 'b' = startMeta.color === 'black' ? 'b' : 'w';
    const opp = (startMeta.opponent || {}) as Record<string, unknown>;

    const initialState: LichessLiveGameState = {
      gameId,
      rated: Boolean(startMeta.rated),
      variantKey: String(
        ((startMeta.variant as Record<string, unknown> | undefined)?.key) || 'standard'
      ),
      speed: String(startMeta.speed || 'blitz'),
      botColor,
      opponentName: String(opp.username || 'Opponent'),
      opponentRating: typeof opp.rating === 'number' ? opp.rating : null,
      initialFen: STANDARD_START_FEN,
      currentFen: STANDARD_START_FEN,
      uciMoves: [],
      lastMoveSan: '',
      wtimeMs: 60000,
      btimeMs: 60000,
      wincMs: 0,
      bincMs: 0,
      status: 'started',
      engineThinking: false,
      lastEvalWhiteCp: null,
      lastDepth: 0,
      lastNps: 0,
      chatMessages: [],
      startedAt: Date.now(),
    };

    const internal: InternalActiveGame = {
      state: initialState,
      abortController: ac,
      lastSearchedMovesKey: '__uninitialized__',
      greeted: false,
      saidGoodbye: false,
      sanMoves: [],
      botEvalHistoryCp: [],
      consecutiveLowEvalPlies: 0,
      consecutiveZeroEvalPlies: 0,
    };

    this.activeGames.set(gameId, internal);
    this.addLog(
      'game',
      'game',
      this.tr(
        `Game ${gameId} started as ${botColor === 'w' ? 'White' : 'Black'} vs @${initialState.opponentName}.`,
        `Partij ${gameId} gestart als ${botColor === 'w' ? 'Wit' : 'Zwart'} tegen @${initialState.opponentName}.`
      )
    );
    this.broadcast();

    try {
      const res = await fetch(
        `${getLichessBase()}/api/bot/game/stream/${encodeURIComponent(gameId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/x-ndjson',
          },
          signal: ac.signal,
        }
      );

      if (!res.ok || !res.body) {
        throw new Error(`Game-stream ${gameId} HTTP ${res.status}`);
      }

      await this.consumeNdjsonStream(res.body, ac.signal, async (msg) => {
        await this.handleGameStreamMessage(internal, msg);
      });
    } catch (err) {
      if (!ac.signal.aborted) {
        const detail = err instanceof Error ? err.message : String(err);
        this.addLog(
          'warn',
          'game',
          this.tr(
            `Game stream ${gameId} interrupted: ${detail}`,
            `Game-stream ${gameId} onderbroken: ${detail}`
          )
        );
      }
    } finally {
      if (this.activeGames.has(gameId)) {
        await this.finalizeActiveGame(internal, internal.state.status || 'finished');
      }
    }
  }

  private async handleGameStreamMessage(
    game: InternalActiveGame,
    msg: Record<string, unknown>
  ): Promise<void> {
    const type = String(msg.type || '');

    if (type === 'gameFull') {
      const white = (msg.white || {}) as Record<string, unknown>;
      const black = (msg.black || {}) as Record<string, unknown>;
      const myId = (this.account?.id || '').toLowerCase();
      const isWhiteMe = String(white.id || '').toLowerCase() === myId;
      const botColor: 'w' | 'b' = isWhiteMe ? 'w' : 'b';
      const oppObj = isWhiteMe ? black : white;
      const clockObj = (msg.clock || {}) as Record<string, unknown>;
      const incMs = Number(clockObj.increment || 0);
      const rawInitFen = String(msg.initialFen || 'startpos');
      const initialFen =
        rawInitFen === 'startpos' || !rawInitFen ? STANDARD_START_FEN : rawInitFen;

      game.state.botColor = botColor;
      game.state.rated = Boolean(msg.rated);
      game.state.speed = String(msg.speed || game.state.speed);
      game.state.variantKey = String(
        ((msg.variant as Record<string, unknown> | undefined)?.key) || 'standard'
      );
      game.state.opponentName = String(
        oppObj.name || oppObj.id || (oppObj.aiLevel ? `Stockfish L${oppObj.aiLevel}` : 'Opponent')
      );
      game.state.opponentTitle = oppObj.title ? String(oppObj.title) : undefined;
      game.state.opponentRating =
        typeof oppObj.rating === 'number' ? oppObj.rating : null;
      game.state.initialFen = initialFen;
      game.state.wincMs = incMs;
      game.state.bincMs = incMs;

      const innerState = (msg.state || {}) as Record<string, unknown>;
      await this.applyGameStateUpdate(game, innerState, true);
      return;
    }

    if (type === 'gameState') {
      await this.applyGameStateUpdate(game, msg, false);
      return;
    }

    if (type === 'chatLine') {
      game.state.chatMessages = [
        ...game.state.chatMessages.slice(-29),
        {
          sender: String(msg.username || 'user'),
          text: String(msg.text || ''),
          room: String(msg.room || 'player'),
          ts: Date.now(),
        },
      ];
      this.broadcast();
    }
  }

  private async applyGameStateUpdate(
    game: InternalActiveGame,
    st: Record<string, unknown>,
    isNewGame: boolean
  ): Promise<void> {
    const movesStr = String(st.moves || '').trim();
    const uciMoves = movesStr ? movesStr.split(/\s+/).filter(Boolean) : [];
    const replayed = await replayUciMoves(game.state.initialFen, uciMoves);

    game.sanMoves = replayed.sanMoves;
    game.state.uciMoves = uciMoves;
    game.state.currentFen = replayed.currentFen;
    game.state.lastMoveSan = replayed.lastMoveSan;
    if (typeof st.wtime === 'number') game.state.wtimeMs = st.wtime;
    if (typeof st.btime === 'number') game.state.btimeMs = st.btime;
    if (typeof st.winc === 'number') game.state.wincMs = st.winc;
    if (typeof st.binc === 'number') game.state.bincMs = st.binc;
    if (typeof st.status === 'string') game.state.status = st.status;
    if (st.winner === 'white' || st.winner === 'black') {
      game.state.winner = st.winner;
    }

    this.broadcast();

    const activeStatus =
      game.state.status === 'created' || game.state.status === 'started';
    if (!activeStatus) {
      await this.finalizeActiveGame(game, game.state.status);
      return;
    }

    if (replayed.turn === game.state.botColor) {
      void this.maybeComputeAndSendBotMove(game, isNewGame);
    }
  }

  private async maybeComputeAndSendBotMove(
    game: InternalActiveGame,
    isNewGame: boolean
  ): Promise<void> {
    const movesKey = game.state.uciMoves.join(' ');
    if (game.lastSearchedMovesKey === movesKey) return;
    game.lastSearchedMovesKey = movesKey;

    const token = this.getDecryptedToken();
    if (!token) return;

    if (!game.greeted && this.config.greetingChat.trim()) {
      game.greeted = true;
      void this.sendGameChat(game.state.gameId, this.config.greetingChat.trim(), 'player');
    }

    // 1. Optional Polyglot Book Lookup for Standard Chess opening phase
    if (
      this.config.usePolyglotBook &&
      game.state.variantKey === 'standard' &&
      game.state.uciMoves.length < this.config.bookMaxPlies
    ) {
      try {
        const customBookPath = (this.config.bookPath || '').trim();
        let bookMoves: PolyglotBookMove[] = [];
        if (customBookPath) {
          let customBookValid = false;
          try {
            if (fs.existsSync(customBookPath)) {
              const stat = fs.statSync(customBookPath);
              customBookValid = stat.isFile() && stat.size >= 16 && stat.size % 16 === 0;
            }
          } catch {
            customBookValid = false;
          }
          if (customBookValid) {
            bookMoves = await this.getBookManager().queryFile(
              customBookPath,
              game.state.currentFen
            );
          } else {
            this.addLog(
              'warn',
              'engine',
              this.tr(
                `[${game.state.gameId}] Custom Polyglot book missing or invalid (${customBookPath}); falling back to global book / UCI search.`,
                `[${game.state.gameId}] Aangepast Polyglot-boek ontbreekt of is ongeldig (${customBookPath}); valt terug op globaal boek / UCI-zoekopdracht.`
              )
            );
            bookMoves = await this.getBookManager().queryPosition(game.state.currentFen);
          }
        } else {
          bookMoves = await this.getBookManager().queryPosition(game.state.currentFen);
        }

        if (bookMoves.length > 0) {
          let chosen = bookMoves[0];
          if (this.config.bookPickMode === 'weighted') {
            const totalW = bookMoves.reduce((s, m) => s + Math.max(1, m.weight), 0);
            let pick = Math.random() * totalW;
            for (const m of bookMoves) {
              pick -= Math.max(1, m.weight);
              if (pick <= 0) {
                chosen = m;
                break;
              }
            }
          }
          if (chosen && chosen.uci) {
            game.state.bookMoveUsed = true;
            this.addLog(
              'game',
              'engine',
              this.tr(
                `[${game.state.gameId}] Book move: ${chosen.san} (${chosen.uci})${chosen.bookName ? ` [${chosen.bookName}]` : ''}`,
                `[${game.state.gameId}] Boekzet: ${chosen.san} (${chosen.uci})${chosen.bookName ? ` [${chosen.bookName}]` : ''}`
              )
            );
            await this.postMoveToLichess(game.state.gameId, chosen.uci, false);
            return;
          }
        }
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        this.addLog(
          'warn',
          'engine',
          this.tr(
            `[${game.state.gameId}] Polyglot book lookup failed (${detail}); falling through to UCI search.`,
            `[${game.state.gameId}] Polyglot-boekzoekopdracht mislukt (${detail}); schakelt over naar UCI-zoekopdracht.`
          )
        );
      }
    }

    // 2. Isolated Warm UCI Worker Search
    const slot: PlayWorkerSlot = `lichess_bot_${game.state.gameId}`;
    game.state.engineThinking = true;
    game.state.bookMoveUsed = false;
    this.broadcast();

    const customOptions: Record<string, string | number | boolean> = {
      ...this.config.customOptions,
    };
    if (this.config.shamataStyle) {
      customOptions.Style = this.config.shamataStyle;
    }
    if (game.state.variantKey === 'chess960') {
      customOptions.UCI_Chess960 = true;
    }

    const res = await this.getUciManager().playSingleMove({
      workerSlot: slot,
      sessionId: game.state.gameId,
      enginePath: this.config.enginePath,
      startFen: game.state.initialFen,
      uciMoves: game.state.uciMoves,
      fen: game.state.currentFen,
      clock: {
        wtimeMs: game.state.wtimeMs,
        btimeMs: game.state.btimeMs,
        wincMs: game.state.wincMs,
        bincMs: game.state.bincMs,
      },
      moveOverheadMs: this.config.moveOverheadMs,
      ponder: this.config.ponder,
      threads: this.config.threads,
      hash: this.config.hashMb,
      syzygyPath: this.config.syzygyPath?.trim() || undefined,
      eloLimit: this.config.eloLimit,
      customOptions,
      isNewGame: isNewGame || game.state.uciMoves.length < 2,
    });

    game.state.engineThinking = false;
    if (res.canceled || !this.activeGames.has(game.state.gameId)) {
      this.broadcast();
      return;
    }

    if (typeof res.scoreCp === 'number') {
      game.state.lastEvalWhiteCp = res.scoreCp;
    } else if (typeof res.scoreMate === 'number') {
      game.state.lastEvalWhiteCp = res.scoreMate > 0 ? 2500 : -2500;
    }
    if (res.depth) game.state.lastDepth = res.depth;
    if (res.nps) game.state.lastNps = res.nps;
    this.broadcast();

    // Auto-resign & Auto-draw checks
    const botSign = game.state.botColor === 'w' ? 1 : -1;
    const botEvalCp =
      game.state.lastEvalWhiteCp !== null ? game.state.lastEvalWhiteCp * botSign : null;

    if (
      this.config.autoResignCp !== null &&
      botEvalCp !== null &&
      botEvalCp <= -Math.abs(this.config.autoResignCp)
    ) {
      game.consecutiveLowEvalPlies += 1;
      if (game.consecutiveLowEvalPlies >= Math.max(2, this.config.autoResignPlies)) {
        this.addLog(
          'info',
          'game',
          this.tr(
            `[${game.state.gameId}] Auto-resign at ${(botEvalCp / 100).toFixed(2)} over ${game.consecutiveLowEvalPlies} moves.`,
            `[${game.state.gameId}] Auto-opgave bij ${(botEvalCp / 100).toFixed(2)} over ${game.consecutiveLowEvalPlies} zetten.`
          )
        );
        await this.abortOrResignGame(game.state.gameId);
        return;
      }
    } else {
      game.consecutiveLowEvalPlies = 0;
    }

    let offerDraw = false;
    if (
      this.config.autoDrawOfferCp !== null &&
      game.state.uciMoves.length >= this.config.autoDrawMinPlies &&
      botEvalCp !== null &&
      Math.abs(botEvalCp) <= Math.abs(this.config.autoDrawOfferCp)
    ) {
      game.consecutiveZeroEvalPlies += 1;
      if (game.consecutiveZeroEvalPlies >= 4) {
        offerDraw = true;
      }
    } else {
      game.consecutiveZeroEvalPlies = 0;
    }

    if (!res.bestMove) {
      this.addLog(
        'error',
        'engine',
        this.tr(
          `[${game.state.gameId}] Engine returned no move: ${res.error || 'unknown'}`,
          `[${game.state.gameId}] Engine gaf geen zet terug: ${res.error || 'onbekend'}`
        )
      );
      this.broadcast();
      return;
    }

    this.addLog(
      'game',
      'engine',
      this.tr(
        `[${game.state.gameId}] Move ${res.bestMove} (D${res.depth || 0}, ${
          game.state.lastEvalWhiteCp !== null
            ? (game.state.lastEvalWhiteCp / 100).toFixed(2)
            : '—'
        }, ${res.elapsedMs || 0}ms)`,
        `[${game.state.gameId}] Zet ${res.bestMove} (D${res.depth || 0}, ${
          game.state.lastEvalWhiteCp !== null
            ? (game.state.lastEvalWhiteCp / 100).toFixed(2)
            : '—'
        }, ${res.elapsedMs || 0}ms)`
      )
    );
    await this.postMoveToLichess(game.state.gameId, res.bestMove, offerDraw);
  }

  private async postMoveToLichess(
    gameId: string,
    uciMove: string,
    offerDraw: boolean
  ): Promise<void> {
    const token = this.getDecryptedToken();
    if (!token) return;
    const qs = offerDraw ? '?offeringDraw=true' : '';
    const res = await fetch(
      `${getLichessBase()}/api/bot/game/${encodeURIComponent(gameId)}/move/${encodeURIComponent(uciMove)}${qs}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      this.addLog(
        'warn',
        'game',
        this.tr(
          `[${gameId}] Lichess rejected move ${uciMove} (HTTP ${res.status}): ${txt}`,
          `[${gameId}] Lichess weigerde zet ${uciMove} (HTTP ${res.status}): ${txt}`
        )
      );
      this.broadcast();
    }
  }

  private async finalizeActiveGame(
    game: InternalActiveGame,
    finalStatus: string
  ): Promise<void> {
    const gameId = game.state.gameId;
    if (!this.activeGames.has(gameId)) return;
    this.activeGames.delete(gameId);

    if (!game.saidGoodbye && this.config.goodbyeChat.trim() && game.state.uciMoves.length >= 4) {
      game.saidGoodbye = true;
      void this.sendGameChat(gameId, this.config.goodbyeChat.trim(), 'player');
    }

    game.abortController.abort();
    const slot: PlayWorkerSlot = `lichess_bot_${gameId}`;
    this.getUciManager().disposePlayEngine(slot);

    const winner = game.state.winner;
    let result: LichessCompletedGameRecord['result'] = '*';
    let botOutcome: LichessCompletedGameRecord['botOutcome'] = 'aborted';

    if (finalStatus === 'aborted' || finalStatus === 'noStart') {
      result = '*';
      botOutcome = 'aborted';
    } else if (winner === 'white') {
      result = '1-0';
      botOutcome = game.state.botColor === 'w' ? 'win' : 'loss';
    } else if (winner === 'black') {
      result = '0-1';
      botOutcome = game.state.botColor === 'b' ? 'win' : 'loss';
    } else {
      result = '1/2-1/2';
      botOutcome = 'draw';
    }

    const myName = this.account?.username || this.config.engineName || 'ShamataBot';
    const whiteName = game.state.botColor === 'w' ? myName : game.state.opponentName;
    const blackName = game.state.botColor === 'b' ? myName : game.state.opponentName;
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '.');

    const movePairs: string[] = [];
    for (let i = 0; i < game.sanMoves.length; i += 2) {
      const mNum = Math.floor(i / 2) + 1;
      const wSan = game.sanMoves[i];
      const bSan = game.sanMoves[i + 1];
      movePairs.push(bSan ? `${mNum}. ${wSan} ${bSan}` : `${mNum}. ${wSan}`);
    }

    const headers = [
      `[Event "Lichess ${game.state.rated ? 'Rated' : 'Casual'} ${game.state.speed}"]`,
      `[Site "${getLichessBase()}/${gameId}"]`,
      `[Date "${dateStr}"]`,
      `[White "${whiteName.replace(/"/g, '')}"]`,
      `[Black "${blackName.replace(/"/g, '')}"]`,
      `[Result "${result}"]`,
    ];
    if (game.state.initialFen && game.state.initialFen !== STANDARD_START_FEN) {
      headers.push('[SetUp "1"]');
      headers.push(`[FEN "${game.state.initialFen}"]`);
    }

    const pgn = `${headers.join('\n')}\n\n${movePairs.join(' ')} ${result}`.trim();

    const rec: LichessCompletedGameRecord = {
      gameId,
      finishedAt: Date.now(),
      botColor: game.state.botColor,
      opponentName: game.state.opponentName,
      opponentRating: game.state.opponentRating,
      rated: game.state.rated,
      speed: game.state.speed,
      result,
      botOutcome,
      status: finalStatus,
      plies: game.sanMoves.length,
      pgn,
    };

    this.recentGames = [rec, ...this.recentGames.filter((r) => r.gameId !== gameId)].slice(0, 50);
    if (botOutcome !== 'aborted') {
      this.opponentFinishTimestamps.push({
        opponentLower: game.state.opponentName.toLowerCase(),
        ts: Date.now(),
      });
    }
    this.savePersistedState();
    this.addLog(
      'game',
      'game',
      this.tr(
        `Game ${gameId} vs @${game.state.opponentName} completed: ${result} (${finalStatus}).`,
        `Partij ${gameId} tegen @${game.state.opponentName} voltooid: ${result} (${finalStatus}).`
      )
    );
    this.broadcast();
  }

  private async consumeNdjsonStream(
    body: ReadableStream<Uint8Array>,
    signal: AbortSignal,
    onObject: (obj: Record<string, unknown>) => Promise<void>
  ): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    try {
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nlIdx = buffer.indexOf('\n');
        while (nlIdx !== -1) {
          const line = buffer.slice(0, nlIdx).trim();
          buffer = buffer.slice(nlIdx + 1);
          if (line) {
            try {
              const parsed = JSON.parse(line) as Record<string, unknown>;
              await onObject(parsed);
            } catch {
              // ignore malformed line
            }
          }
          nlIdx = buffer.indexOf('\n');
        }
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }
  }

  private getRecentOpponentCountsLastHour(): Record<string, number> {
    const cutoff = Date.now() - 3600_000;
    this.opponentFinishTimestamps = this.opponentFinishTimestamps.filter((e) => e.ts >= cutoff);
    const counts: Record<string, number> = {};
    for (const item of this.opponentFinishTimestamps) {
      counts[item.opponentLower] = (counts[item.opponentLower] || 0) + 1;
    }
    return counts;
  }

  private isSafeStorageReady(): boolean {
    try {
      return safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  private getDecryptedToken(): string | null {
    if (this.memoryToken) return this.memoryToken;
    if (!fs.existsSync(this.tokenFilePath)) return null;
    if (!this.isSafeStorageReady()) return null;
    try {
      const buf = fs.readFileSync(this.tokenFilePath);
      const tok = safeStorage.decryptString(buf).trim();
      if (tok) {
        this.memoryToken = tok;
        return tok;
      }
    } catch {
      return null;
    }
    return null;
  }

  private loadPersistedState(): void {
    try {
      if (!fs.existsSync(this.stateFilePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf-8')) as {
        config?: Partial<LichessBotConfig>;
        account?: LichessAccountInfo | null;
        recentGames?: LichessCompletedGameRecord[];
      };
      let needsPersist = false;
      if (raw.config && typeof raw.config === 'object') {
        this.config = {
          ...this.config,
          ...raw.config,
          allowedSpeeds: {
            ...this.config.allowedSpeeds,
            ...(raw.config.allowedSpeeds || {}),
          },
        };
        if (typeof this.config.bookPath === 'string') {
          this.config.bookPath = this.config.bookPath.trim();
        }
        if (typeof this.config.syzygyPath === 'string') {
          this.config.syzygyPath = this.config.syzygyPath.trim();
        }
        const chatMigration = migrateLegacyLichessBotChat(this.config);
        if (chatMigration.migrated) {
          if (chatMigration.greetingChat !== undefined) {
            this.config.greetingChat = chatMigration.greetingChat;
          }
          if (chatMigration.goodbyeChat !== undefined) {
            this.config.goodbyeChat = chatMigration.goodbyeChat;
          }
          needsPersist = true;
        }
      }
      if (!this.config.enginePath && this.defaultEnginePath) {
        this.config.enginePath = this.defaultEnginePath;
      }
      if (raw.account && typeof raw.account === 'object') {
        this.account = raw.account;
      }
      if (Array.isArray(raw.recentGames)) {
        this.recentGames = raw.recentGames.slice(0, 50);
      }
      if (needsPersist) {
        this.savePersistedState();
      }
    } catch {
      // ignore corrupted file
    }
  }

  private savePersistedState(): void {
    try {
      const payload = JSON.stringify(
        {
          config: this.config,
          account: this.account,
          recentGames: this.recentGames.slice(0, 50),
        },
        null,
        2
      );
      fs.writeFileSync(this.stateFilePath, payload, 'utf-8');
    } catch {
      // ignore
    }
  }

  private addLog(
    level: LichessBotLogEntry['level'],
    category: LichessBotLogEntry['category'],
    message: string
  ): void {
    this.logSeq += 1;
    const entry: LichessBotLogEntry = {
      id: `lblog_${Date.now()}_${this.logSeq}`,
      timestamp: Date.now(),
      level,
      category,
      message,
    };
    this.logs = [...this.logs.slice(-249), entry];
  }

  private broadcast(): void {
    this.onUpdate(this.getSnapshot());
  }
}
