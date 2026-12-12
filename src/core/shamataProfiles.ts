import type { EngineConfig, ShamataProfileId } from '../types/chess';

export const SHAMATA_DEFAULT_EXE = '';
export const SHAMATA_DEFAULT_BOOK = '';
export const SHAMATA_DEFAULT_SYZYGY = '';

export const SHAMATA_STYLE_OPTIONS = ['Balanced', 'Attack', 'Defense', 'Practical'] as const;
export const SHAMATA_SPARRING_FOCUS_OPTIONS = [
  'Normal',
  'TestDefense',
  'TestEndgame',
  'TestTactics',
] as const;

export interface ShamataProfileDef {
  id: ShamataProfileId;
  labelEn: string;
  labelNl: string;
  descriptionEn: string;
  descriptionNl: string;
  patch: Partial<EngineConfig> & {
    customOptions: Record<string, string | number | boolean>;
  };
}

export const SHAMATA_PROFILES: ShamataProfileDef[] = [
  {
    id: 'tournament',
    labelEn: 'Tournament',
    labelNl: 'Toernooi',
    descriptionEn: 'Full strength, OwnBook + Syzygy, objective search',
    descriptionNl: 'Volle speelsterkte, OwnBook + Syzygy, objectieve berekening',
    patch: {
      threads: 4,
      hash: 256,
      multiPv: 1,
      syzygyPath: SHAMATA_DEFAULT_SYZYGY,
      customOptions: {
        OwnBook: true,
        BookFile: SHAMATA_DEFAULT_BOOK,
        UCI_LimitStrength: false,
        UCI_Elo: 2800,
        HumanMode: false,
        BroadcastJson: false,
        UCI_ShowWDL: true,
        Style: 'Balanced',
        SparringFocus: 'Normal',
        TimePressure: 0,
      },
    },
  },
  {
    id: 'sparring',
    labelEn: 'Sparring',
    labelNl: 'Sparring',
    descriptionEn: 'HumanMode + Elo limit + practical sparring focus',
    descriptionNl: 'HumanMode + Elo-limiet + praktische sparring-focus',
    patch: {
      threads: 2,
      hash: 128,
      multiPv: 3,
      syzygyPath: SHAMATA_DEFAULT_SYZYGY,
      customOptions: {
        OwnBook: true,
        BookFile: SHAMATA_DEFAULT_BOOK,
        UCI_LimitStrength: true,
        UCI_Elo: 2000,
        HumanMode: true,
        BroadcastJson: true,
        UCI_ShowWDL: true,
        Style: 'Practical',
        SparringFocus: 'TestTactics',
        TimePressure: 25,
      },
    },
  },
  {
    id: 'studio',
    labelEn: 'Studio Analysis',
    labelNl: 'Studio Analyse',
    descriptionEn: 'HumanMode + BroadcastJson live commentary, MultiPV 3',
    descriptionNl: 'HumanMode + BroadcastJson live commentaar, MultiPV 3',
    patch: {
      threads: 4,
      hash: 256,
      multiPv: 3,
      syzygyPath: SHAMATA_DEFAULT_SYZYGY,
      customOptions: {
        OwnBook: false,
        BookFile: SHAMATA_DEFAULT_BOOK,
        UCI_LimitStrength: false,
        UCI_Elo: 2400,
        HumanMode: true,
        BroadcastJson: true,
        UCI_ShowWDL: true,
        Style: 'Practical',
        SparringFocus: 'Normal',
        TimePressure: 0,
      },
    },
  },
];

export function isShamataEngineConfig(cfg: Pick<EngineConfig, 'name' | 'path'>): boolean {
  const n = `${cfg.name} ${cfg.path}`.toLowerCase();
  return n.includes('shamata');
}

export function buildDefaultShamataEngineConfig(
  exePath: string = SHAMATA_DEFAULT_EXE,
  name = 'Shamata 0.15.0'
): EngineConfig {
  const studio = SHAMATA_PROFILES.find((p) => p.id === 'studio')!;
  const sep = exePath.includes('\\') ? '\\' : '/';
  const dir = exePath.slice(0, Math.max(0, exePath.lastIndexOf(sep)));
  const siblingBook = dir ? `${dir}${sep}books${sep}gm2001.bin` : SHAMATA_DEFAULT_BOOK;
  return {
    id: 'eng_shamata_native',
    name,
    path: exePath,
    enabled: true,
    color: '#C99A5B',
    threads: studio.patch.threads ?? 4,
    hash: studio.patch.hash ?? 256,
    multiPv: studio.patch.multiPv ?? 3,
    syzygyPath: '',
    customOptions: {
      ...studio.patch.customOptions,
      BookFile: siblingBook,
    },
  };
}

export function applyShamataProfile(
  cfg: EngineConfig,
  profileId: ShamataProfileId
): EngineConfig {
  const profile = SHAMATA_PROFILES.find((p) => p.id === profileId);
  if (!profile) return cfg;
  const existingBook =
    typeof cfg.customOptions?.BookFile === 'string' ? cfg.customOptions.BookFile : '';
  const sep = cfg.path.includes('\\') ? '\\' : '/';
  const dir = cfg.path.slice(0, Math.max(0, cfg.path.lastIndexOf(sep)));
  const siblingBook = dir ? `${dir}${sep}books${sep}gm2001.bin` : '';
  return {
    ...cfg,
    threads: profile.patch.threads ?? cfg.threads,
    hash: profile.patch.hash ?? cfg.hash,
    multiPv: profile.patch.multiPv ?? cfg.multiPv,
    syzygyPath: cfg.syzygyPath?.trim() ? cfg.syzygyPath : '',
    customOptions: {
      ...(cfg.customOptions ?? {}),
      ...profile.patch.customOptions,
      BookFile: existingBook || siblingBook,
    },
  };
}
