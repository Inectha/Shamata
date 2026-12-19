import type {
  LanguageId,
  LichessBotConfig,
  LichessBotPresetId,
  LichessChallengeItem,
  LichessDeclineReason,
  LichessSpeedId,
} from '../types/chess';

const ALL_SPEEDS_DEFAULT: Record<LichessSpeedId, boolean> = {
  ultraBullet: false,
  bullet: true,
  blitz: true,
  rapid: true,
  classical: false,
  correspondence: false,
};

export const ENGLISH_DEFAULT_GREETING_CHAT =
  'Hello! Good luck and have fun — powered by Shamata Chess Studio.';
export const ENGLISH_DEFAULT_GOODBYE_CHAT = 'Thanks for the game!';

const LEGACY_DUTCH_GREETING_RE =
  /^Hallo! Succes en veel plezier\s*(?:—|–|--|-)\s*aangedreven door Shamata Chess Studio\.$/;
const LEGACY_DUTCH_GOODBYE = 'Bedankt voor de partij!';

export function migrateLegacyLichessBotChat(cfg: {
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

export function createDefaultLichessBotConfig(defaultEngine?: {
  id: string;
  name: string;
  path: string;
}): LichessBotConfig {
  return {
    preset: 'club',
    autoConnect: false,
    maxConcurrentGames: 1,
    engineId: defaultEngine?.id ?? '',
    enginePath: defaultEngine?.path ?? '',
    engineName: defaultEngine?.name ?? 'Shamata-NNUE',
    threads: 2,
    hashMb: 128,
    moveOverheadMs: 180,
    ponder: false,
    syzygyPath: '',
    eloLimit: null,
    shamataStyle: '',
    customOptions: {},
    usePolyglotBook: true,
    bookMaxPlies: 12,
    bookPickMode: 'weighted',
    ratedMode: 'both',
    allowedSpeeds: { ...ALL_SPEEDS_DEFAULT },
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

export function getLichessBotPresetPatch(
  preset: LichessBotPresetId
): Partial<LichessBotConfig> {
  switch (preset) {
    case 'safe':
      return {
        preset: 'safe',
        maxConcurrentGames: 1,
        ratedMode: 'casual',
        allowedSpeeds: {
          ultraBullet: false,
          bullet: false,
          blitz: true,
          rapid: true,
          classical: false,
          correspondence: false,
        },
        minInitialSec: 180,
        maxInitialSec: 1200,
        minIncrementSec: 0,
        maxIncrementSec: 20,
        allowHumans: true,
        allowBots: false,
        moveOverheadMs: 250,
        autoAcceptChallenges: false,
      };
    case 'club':
      return {
        preset: 'club',
        maxConcurrentGames: 1,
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
        allowHumans: true,
        allowBots: true,
        moveOverheadMs: 180,
        autoAcceptChallenges: true,
      };
    case 'competitive':
      return {
        preset: 'competitive',
        maxConcurrentGames: 2,
        ratedMode: 'rated',
        allowedSpeeds: {
          ultraBullet: false,
          bullet: true,
          blitz: true,
          rapid: true,
          classical: true,
          correspondence: false,
        },
        minInitialSec: 60,
        maxInitialSec: 3600,
        minIncrementSec: 0,
        maxIncrementSec: 60,
        allowHumans: true,
        allowBots: true,
        eloLimit: null,
        usePolyglotBook: true,
        bookPickMode: 'best',
        moveOverheadMs: 160,
        autoAcceptChallenges: true,
      };
    case 'bullet_turbo':
      return {
        preset: 'bullet_turbo',
        maxConcurrentGames: 2,
        ratedMode: 'both',
        allowedSpeeds: {
          ultraBullet: true,
          bullet: true,
          blitz: true,
          rapid: false,
          classical: false,
          correspondence: false,
        },
        minInitialSec: 15,
        maxInitialSec: 300,
        minIncrementSec: 0,
        maxIncrementSec: 5,
        allowHumans: true,
        allowBots: true,
        usePolyglotBook: true,
        bookMaxPlies: 16,
        bookPickMode: 'best',
        moveOverheadMs: 120,
        autoAcceptChallenges: true,
      };
  }
}

export interface ChallengeFilterContext {
  activeGamesCount: number;
  pauseNewChallenges: boolean;
  recentOpponentCountsLastHour?: Record<string, number>;
}

export interface ChallengeFilterVerdict {
  accept: boolean;
  declineReason?: LichessDeclineReason;
  explanation: string;
}

/**
 * Pure Lichess challenge filter evaluator returning accept/decline and official Lichess API decline reason.
 */
export function evaluateLichessChallenge(
  challenge: Pick<
    LichessChallengeItem,
    | 'challengerName'
    | 'challengerRating'
    | 'isChallengerBot'
    | 'variantKey'
    | 'rated'
    | 'speed'
    | 'initialSec'
    | 'incrementSec'
  >,
  config: LichessBotConfig,
  ctx: ChallengeFilterContext,
  lang: LanguageId = 'en'
): ChallengeFilterVerdict {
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

  if (ctx.pauseNewChallenges) {
    return {
      accept: false,
      declineReason: 'later',
      explanation: isNl
        ? 'Bot accepteert tijdelijk geen nieuwe uitdagingen (gepauzeerd).'
        : 'Bot is temporarily not accepting new challenges (paused).',
    };
  }

  if (ctx.activeGamesCount >= Math.max(1, config.maxConcurrentGames)) {
    return {
      accept: false,
      declineReason: 'later',
      explanation: isNl
        ? `Maximum gelijktijdige partijen bereikt (${ctx.activeGamesCount}/${config.maxConcurrentGames}).`
        : `Maximum concurrent games reached (${ctx.activeGamesCount}/${config.maxConcurrentGames}).`,
    };
  }

  const isWhitelisted = Boolean(challengerLower && whitelistSet.has(challengerLower));

  if (
    !isWhitelisted &&
    config.maxGamesPerOpponentPerHour > 0 &&
    challengerLower &&
    ctx.recentOpponentCountsLastHour
  ) {
    const recentCount = ctx.recentOpponentCountsLastHour[challengerLower] || 0;
    if (recentCount >= config.maxGamesPerOpponentPerHour) {
      return {
        accept: false,
        declineReason: 'later',
        explanation: isNl
          ? `Uurlimiet per tegenstander bereikt (${recentCount}/${config.maxGamesPerOpponentPerHour}).`
          : `Hourly limit per opponent reached (${recentCount}/${config.maxGamesPerOpponentPerHour}).`,
      };
    }
  }

  // Variant check
  const variant = (challenge.variantKey || 'standard').toLowerCase();
  if (variant !== 'standard') {
    if (variant === 'chess960' && config.allowChess960) {
      // allowed
    } else {
      return {
        accept: false,
        declineReason: config.allowChess960 ? 'variant' : 'standard',
        explanation: isNl
          ? `Variant '${challenge.variantKey}' is uitgeschakeld.`
          : `Variant '${challenge.variantKey}' is disabled.`,
      };
    }
  }

  // Bot / Human check
  if (challenge.isChallengerBot && !config.allowBots && !isWhitelisted) {
    return {
      accept: false,
      declineReason: 'noBot',
      explanation: isNl
        ? 'Uitdagingen van andere bots zijn uitgeschakeld.'
        : 'Challenges from other bots are disabled.',
    };
  }
  if (!challenge.isChallengerBot && !config.allowHumans && !isWhitelisted) {
    return {
      accept: false,
      declineReason: 'onlyBot',
      explanation: isNl
        ? 'Alleen bot-tegenstanders zijn momenteel toegestaan.'
        : 'Only bot opponents are currently allowed.',
    };
  }

  // Rated / Casual check
  if (config.ratedMode === 'rated' && !challenge.rated) {
    return {
      accept: false,
      declineReason: 'rated',
      explanation: isNl
        ? 'Bot accepteert momenteel alleen Rated partijen.'
        : 'Bot currently accepts Rated games only.',
    };
  }
  if (config.ratedMode === 'casual' && challenge.rated) {
    return {
      accept: false,
      declineReason: 'casual',
      explanation: isNl
        ? 'Bot accepteert momenteel alleen Vrijblijvende (Casual) partijen.'
        : 'Bot currently accepts Casual games only.',
    };
  }

  if (!isWhitelisted) {
    const speedKey = challenge.speed as LichessSpeedId;
    if (
      speedKey in config.allowedSpeeds &&
      !config.allowedSpeeds[speedKey]
    ) {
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
          ? `Tijdcontrole '${challenge.speed}' staat niet aan.`
          : `Time control '${challenge.speed}' is not enabled.`,
      };
    }

    if (typeof challenge.initialSec === 'number') {
      if (challenge.initialSec < config.minInitialSec) {
        return {
          accept: false,
          declineReason: 'tooFast',
          explanation: isNl
            ? `Starttijd (${challenge.initialSec}s) korter dan minimum (${config.minInitialSec}s).`
            : `Initial time (${challenge.initialSec}s) is shorter than minimum (${config.minInitialSec}s).`,
        };
      }
      if (challenge.initialSec > config.maxInitialSec) {
        return {
          accept: false,
          declineReason: 'tooSlow',
          explanation: isNl
            ? `Starttijd (${challenge.initialSec}s) langer dan maximum (${config.maxInitialSec}s).`
            : `Initial time (${challenge.initialSec}s) is longer than maximum (${config.maxInitialSec}s).`,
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
            ? `Increment (${challenge.incrementSec}s) valt buiten [${config.minIncrementSec}s – ${config.maxIncrementSec}s].`
            : `Increment (${challenge.incrementSec}s) is outside [${config.minIncrementSec}s – ${config.maxIncrementSec}s].`,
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
            ? `Rating (${challenge.challengerRating}) valt buiten [${config.minOpponentRating} – ${config.maxOpponentRating}].`
            : `Rating (${challenge.challengerRating}) is outside [${config.minOpponentRating} – ${config.maxOpponentRating}].`,
        };
      }
    }
  }

  return {
    accept: true,
    explanation: isWhitelisted
      ? isNl
        ? 'Uitdager staat op whitelist (geaccepteerd).'
        : 'Challenger is whitelisted (accepted).'
      : isNl
        ? 'Voldoet aan alle bot-filters.'
        : 'Meets all bot filters.',
  };
}

export function computeBotReconnectDelayMs(attempt: number, isRateLimited = false): number {
  if (isRateLimited) {
    // Lichess 429 cooldown: start at 60s, cap at 5 min
    return Math.min(300_000, Math.round(60_000 * Math.pow(1.5, Math.min(attempt, 4))));
  }
  // Standard stream reconnect exponential backoff: 2s -> 4s -> 8s -> ... max 60s
  return Math.min(60_000, Math.round(2_000 * Math.pow(2, Math.min(attempt, 5))));
}

export function exportLichessBotConfigJson(config: LichessBotConfig): string {
  return JSON.stringify(
    {
      format: 'shamata-lichess-bot-config',
      version: 1,
      config,
    },
    null,
    2
  );
}

export function parseImportedLichessBotConfigJson(
  jsonText: string
): Partial<LichessBotConfig> | null {
  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const raw = (
      parsed.format === 'shamata-lichess-bot-config' &&
      parsed.config &&
      typeof parsed.config === 'object'
        ? parsed.config
        : parsed
    ) as Partial<LichessBotConfig>;

    const base = createDefaultLichessBotConfig();
    const out: Partial<LichessBotConfig> = {
      ...base,
      ...raw,
      threads:
        typeof raw.threads === 'number' && Number.isFinite(raw.threads)
          ? Math.max(1, Math.min(64, Math.round(raw.threads)))
          : base.threads,
      hashMb:
        typeof raw.hashMb === 'number' && Number.isFinite(raw.hashMb)
          ? Math.max(16, Math.min(16384, Math.round(raw.hashMb)))
          : base.hashMb,
      moveOverheadMs:
        typeof raw.moveOverheadMs === 'number' && Number.isFinite(raw.moveOverheadMs)
          ? Math.max(0, Math.min(2000, Math.round(raw.moveOverheadMs)))
          : base.moveOverheadMs,
      maxConcurrentGames:
        typeof raw.maxConcurrentGames === 'number' && Number.isFinite(raw.maxConcurrentGames)
          ? Math.max(1, Math.min(8, Math.round(raw.maxConcurrentGames)))
          : base.maxConcurrentGames,
    };
    const chatMigration = migrateLegacyLichessBotChat(out);
    if (chatMigration.migrated) {
      out.greetingChat = chatMigration.greetingChat;
      out.goodbyeChat = chatMigration.goodbyeChat;
    }
    return out;
  } catch {
    return null;
  }
}
