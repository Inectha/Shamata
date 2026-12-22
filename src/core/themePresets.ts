import type {
  BoardFrameStyleId,
  BoardTextureId,
  BoardThemeId,
  CoordsPlacementId,
  CustomThemeConfig,
  LegalMoveStyleId,
  PieceSetId,
  PieceShadowId,
  SavedThemeProfile,
  UiThemeId,
} from '../types/chess';

export const DEFAULT_CUSTOM_THEME: CustomThemeConfig = {
  lightSquare: '#E6ECF2',
  darkSquare: '#4D6A88',
  borderColor: '#253545',
  highlightColor: '#5EC2B7',
  selectedColor: '#C99A5B',
  checkColor: '#D2443C',
  whitePieceTop: '#FFFFFF',
  whitePieceBottom: '#D6E2EE',
  whitePieceStroke: '#231F1C',
  blackPieceTop: '#335375',
  blackPieceBottom: '#16283C',
  blackPieceStroke: '#120F0D',
  accentColor: '#C99A5B',
  useCustomAccent: false,
  texture: 'none',
  textureIntensity: 65,
  pieceScale: 88,
  pieceShadow: 'soft',
  frameStyle: 'classic',
  coordsPlacement: 'inside',
  legalMoveStyle: 'dots',
};

export const VALID_UI_THEMES: ReadonlySet<UiThemeId> = new Set([
  'dark',
  'dark_cool',
  'dark_forest',
  'dark_burgundy',
  'dark_oled',
  'light',
  'light_cool',
  'light_sage',
]);

export const VALID_PIECE_SETS: ReadonlySet<PieceSetId> = new Set([
  'atelier',
  'staunty',
  'tournament',
  'royal_wood',
  'obsidian_gold',
  'nordic_frost',
  'ink_print',
  'custom_tint',
]);

export const VALID_BOARD_THEMES: ReadonlySet<BoardThemeId> = new Set([
  'walnut',
  'slate',
  'olive',
  'obsidian',
  'emerald',
  'mahogany',
  'nordic',
  'amber',
  'newspaper',
  'custom',
]);

export const VALID_TEXTURES: ReadonlySet<BoardTextureId> = new Set([
  'none',
  'wood',
  'marble',
  'newspaper',
  'linen',
  'slate',
]);

export const VALID_FRAME_STYLES: ReadonlySet<BoardFrameStyleId> = new Set([
  'none',
  'slim',
  'classic',
  'beveled',
  'gold',
]);

export const VALID_COORDS_PLACEMENTS: ReadonlySet<CoordsPlacementId> = new Set([
  'inside',
  'outside',
  'hidden',
]);

export const VALID_PIECE_SHADOWS: ReadonlySet<PieceShadowId> = new Set([
  'none',
  'soft',
  'deep',
]);

export const VALID_LEGAL_STYLES: ReadonlySet<LegalMoveStyleId> = new Set([
  'dots',
  'ring',
  'subtle',
]);

export interface UiThemeMeta {
  id: UiThemeId;
  name: string;
  nameNl: string;
  isLight: boolean;
  toneAttr: string;
  defaultAccent: string;
  swatches: [string, string, string]; // [bg, panel, accent]
}

export const UI_THEMES: UiThemeMeta[] = [
  {
    id: 'dark',
    name: 'Warm Studio',
    nameNl: 'Warm Studio',
    isLight: false,
    toneAttr: 'warm',
    defaultAccent: '#C99A5B',
    swatches: ['#141312', '#1E1D1B', '#C99A5B'],
  },
  {
    id: 'dark_cool',
    name: 'Cool Midnight',
    nameNl: 'Koel Middernacht',
    isLight: false,
    toneAttr: 'cool',
    defaultAccent: '#5E9ED6',
    swatches: ['#0E131A', '#151C26', '#5E9ED6'],
  },
  {
    id: 'dark_forest',
    name: 'Forest Study',
    nameNl: 'Bosstudie',
    isLight: false,
    toneAttr: 'forest',
    defaultAccent: '#70B289',
    swatches: ['#101613', '#161F1B', '#70B289'],
  },
  {
    id: 'dark_burgundy',
    name: 'Burgundy Salon',
    nameNl: 'Bourgogne Salon',
    isLight: false,
    toneAttr: 'burgundy',
    defaultAccent: '#D98E79',
    swatches: ['#181213', '#22191B', '#D98E79'],
  },
  {
    id: 'dark_oled',
    name: 'Obsidian Pure',
    nameNl: 'Obsidian Puur',
    isLight: false,
    toneAttr: 'oled',
    defaultAccent: '#D4A259',
    swatches: ['#080808', '#121212', '#D4A259'],
  },
  {
    id: 'light',
    name: 'Warm Parchment',
    nameNl: 'Warm Perkament',
    isLight: true,
    toneAttr: 'warm',
    defaultAccent: '#A67638',
    swatches: ['#EDE6DA', '#FAF7F1', '#A67638'],
  },
  {
    id: 'light_cool',
    name: 'Cool Porcelain',
    nameNl: 'Koel Porselein',
    isLight: true,
    toneAttr: 'cool',
    defaultAccent: '#3D7AB5',
    swatches: ['#E6ECF4', '#F4F7FB', '#3D7AB5'],
  },
  {
    id: 'light_sage',
    name: 'Botanical Linen',
    nameNl: 'Botanisch Linnen',
    isLight: true,
    toneAttr: 'sage',
    defaultAccent: '#3F7D59',
    swatches: ['#E6ECE5', '#F4F7F3', '#3F7D59'],
  },
];

export function getUiThemeMeta(id: UiThemeId): UiThemeMeta {
  return UI_THEMES.find((t) => t.id === id) ?? UI_THEMES[0];
}

export const ACCENT_SWATCHES: Array<{ label: string; color: string }> = [
  { label: 'Antique Gold', color: '#C99A5B' },
  { label: 'Sapphire', color: '#5E9ED6' },
  { label: 'Emerald', color: '#64B284' },
  { label: 'Rosewood', color: '#D48272' },
  { label: 'Amethyst', color: '#A584D4' },
  { label: 'Amber', color: '#DDA14F' },
  { label: 'Teal', color: '#4FB3B0' },
  { label: 'Crimson', color: '#CF6B68' },
];

export interface StudioBundlePreset {
  id: string;
  name: string;
  nameNl: string;
  subtitle: string;
  subtitleNl: string;
  uiTheme: UiThemeId;
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  customTheme: Partial<CustomThemeConfig>;
  swatches: [string, string, string]; // [light, dark, accent]
}

export const STUDIO_BUNDLES: StudioBundlePreset[] = [
  {
    id: 'grandmaster_salon',
    name: 'Grandmaster Salon',
    nameNl: 'Grootmeester Salon',
    subtitle: 'Walnut grain, ivory ebony & gold',
    subtitleNl: 'Walnootnerf, ivoor & ebbenhout',
    uiTheme: 'dark',
    boardTheme: 'walnut',
    pieceSet: 'atelier',
    customTheme: {
      texture: 'wood',
      textureIntensity: 70,
      frameStyle: 'beveled',
      coordsPlacement: 'inside',
      pieceScale: 88,
      pieceShadow: 'soft',
      accentColor: '#C99A5B',
      useCustomAccent: true,
    },
    swatches: ['#DFD3C3', '#8C735B', '#C99A5B'],
  },
  {
    id: 'grandmaster_salon_light',
    name: 'Grandmaster Salon (Light)',
    nameNl: 'Grootmeester Salon (Licht)',
    subtitle: 'Warm parchment, walnut grain & burnished gold',
    subtitleNl: 'Warm perkament, walnootnerf & bronsgoud',
    uiTheme: 'light',
    boardTheme: 'walnut',
    pieceSet: 'atelier',
    customTheme: {
      texture: 'wood',
      textureIntensity: 60,
      frameStyle: 'beveled',
      coordsPlacement: 'inside',
      pieceScale: 88,
      pieceShadow: 'soft',
      accentColor: '#9A6C2B',
      useCustomAccent: true,
    },
    swatches: ['#DFD3C3', '#8C735B', '#9A6C2B'],
  },
  {
    id: 'midnight_analysis',
    name: 'Midnight Analysis',
    nameNl: 'Middernacht Analyse',
    subtitle: 'Nordic slate, cool porcelain & blue',
    subtitleNl: 'Noords leisteen & saffierblauw',
    uiTheme: 'dark_cool',
    boardTheme: 'nordic',
    pieceSet: 'nordic_frost',
    customTheme: {
      texture: 'slate',
      textureIntensity: 55,
      frameStyle: 'slim',
      coordsPlacement: 'inside',
      pieceScale: 88,
      pieceShadow: 'soft',
      accentColor: '#5E9ED6',
      useCustomAccent: true,
    },
    swatches: ['#DEE3E6', '#7D97B0', '#5E9ED6'],
  },
  {
    id: 'forest_study',
    name: 'Forest Tournament',
    nameNl: 'Bos Toernooi',
    subtitle: 'Classic green, boxwood & emerald',
    subtitleNl: 'Klassiek groen & smaragd',
    uiTheme: 'dark_forest',
    boardTheme: 'emerald',
    pieceSet: 'atelier',
    customTheme: {
      texture: 'none',
      textureIntensity: 50,
      frameStyle: 'classic',
      coordsPlacement: 'inside',
      pieceScale: 89,
      pieceShadow: 'soft',
      accentColor: '#70B289',
      useCustomAccent: true,
    },
    swatches: ['#EEEED2', '#769656', '#70B289'],
  },
  {
    id: 'burgundy_dgt',
    name: 'Royal Rosewood',
    nameNl: 'Koninklijk Palissander',
    subtitle: 'Mahogany board, boxwood & brass',
    subtitleNl: 'Mahonie bord & goudinleg',
    uiTheme: 'dark_burgundy',
    boardTheme: 'mahogany',
    pieceSet: 'royal_wood',
    customTheme: {
      texture: 'wood',
      textureIntensity: 80,
      frameStyle: 'gold',
      coordsPlacement: 'outside',
      pieceScale: 88,
      pieceShadow: 'deep',
      accentColor: '#D98E79',
      useCustomAccent: true,
    },
    swatches: ['#EDD6B0', '#9E563B', '#D98E79'],
  },
  {
    id: 'obsidian_luxury',
    name: 'Obsidian & Gold',
    nameNl: 'Obsidian & Goud',
    subtitle: 'Pure OLED dark, marble & champagne',
    subtitleNl: 'Puur zwart marmer & goud',
    uiTheme: 'dark_oled',
    boardTheme: 'obsidian',
    pieceSet: 'obsidian_gold',
    customTheme: {
      texture: 'marble',
      textureIntensity: 60,
      frameStyle: 'gold',
      coordsPlacement: 'inside',
      pieceScale: 90,
      pieceShadow: 'deep',
      accentColor: '#D4A259',
      useCustomAccent: true,
    },
    swatches: ['#47423D', '#2A2724', '#D4A259'],
  },
  {
    id: 'archival_print',
    name: 'Archival Book Print',
    nameNl: 'Archief Boekdruk',
    subtitle: 'Warm parchment & engraved ink',
    subtitleNl: 'Perkament & krantendruk',
    uiTheme: 'light',
    boardTheme: 'newspaper',
    pieceSet: 'ink_print',
    customTheme: {
      texture: 'newspaper',
      textureIntensity: 75,
      frameStyle: 'classic',
      coordsPlacement: 'outside',
      pieceScale: 87,
      pieceShadow: 'none',
      accentColor: '#8A5D1F',
      useCustomAccent: true,
    },
    swatches: ['#F4F1EA', '#EAE5DA', '#2B2620'],
  },
  {
    id: 'porcelain_daylight',
    name: 'Porcelain Daylight',
    nameNl: 'Porselein Daglicht',
    subtitle: 'Airy light linen & cobalt accent',
    subtitleNl: 'Luchtig linnen & kobalt',
    uiTheme: 'light_cool',
    boardTheme: 'nordic',
    pieceSet: 'staunty',
    customTheme: {
      texture: 'marble',
      textureIntensity: 45,
      frameStyle: 'slim',
      coordsPlacement: 'inside',
      pieceScale: 88,
      pieceShadow: 'soft',
      accentColor: '#3D7AB5',
      useCustomAccent: true,
    },
    swatches: ['#E7ECEF', '#7D97B0', '#3D7AB5'],
  },
  {
    id: 'botanical_sage',
    name: 'Botanical Study',
    nameNl: 'Botanische Studie',
    subtitle: 'Soft olive linen & tournament lines',
    subtitleNl: 'Zacht olijf & klassieke lijnen',
    uiTheme: 'light_sage',
    boardTheme: 'olive',
    pieceSet: 'tournament',
    customTheme: {
      texture: 'linen',
      textureIntensity: 60,
      frameStyle: 'beveled',
      coordsPlacement: 'outside',
      pieceScale: 87,
      pieceShadow: 'soft',
      accentColor: '#3F7D59',
      useCustomAccent: true,
    },
    swatches: ['#E3DFCB', '#758264', '#3F7D59'],
  },
];

export function normalizeHex(input: string | undefined, fallback = '#C99A5B'): string {
  if (!input || typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHex(hex, '#C99A5B');
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function getRelativeLuminance(hex: string): number {
  const safe = normalizeHex(hex, '#888888');
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = toLinear(parseInt(safe.slice(1, 3), 16));
  const g = toLinear(parseInt(safe.slice(3, 5), 16));
  const b = toLinear(parseInt(safe.slice(5, 7), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getWcagContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Exact APCA-W3 0.0.98G-4g perceptual lightness contrast (`Lc`).
 * Returns signed `Lc` (positive = dark text on light bg, negative = light text on dark bg).
 * Use `Math.abs(getApcaContrastLc(fg, bg))` against thresholds: `>= 75` body/notation, `>= 60` UI/status.
 */
export function getApcaContrastLc(textHex: string, bgHex: string): number {
  const parseRgb = (hex: string): [number, number, number] => {
    const safe = normalizeHex(hex, '#888888');
    return [
      parseInt(safe.slice(1, 3), 16),
      parseInt(safe.slice(3, 5), 16),
      parseInt(safe.slice(5, 7), 16),
    ];
  };
  const [tr, tg, tb] = parseRgb(textHex);
  const [br, bg, bb] = parseRgb(bgHex);

  const sRco = 0.2126729;
  const sGco = 0.7151522;
  const sBco = 0.072175;
  const mainTRC = 2.4;

  const yFromRgb = (r: number, g: number, b: number) =>
    sRco * Math.pow(r / 255, mainTRC) +
    sGco * Math.pow(g / 255, mainTRC) +
    sBco * Math.pow(b / 255, mainTRC);

  let txtY = yFromRgb(tr, tg, tb);
  let bgY = yFromRgb(br, bg, bb);

  // Soft clamp black levels
  const blkThrs = 0.022;
  const blkClmp = 1.414;
  if (txtY < blkThrs) txtY += Math.pow(blkThrs - txtY, blkClmp);
  if (bgY < blkThrs) bgY += Math.pow(blkThrs - bgY, blkClmp);

  const deltaYmin = 0.0005;
  if (Math.abs(bgY - txtY) < deltaYmin) return 0;

  const normBG = 0.56;
  const normTXT = 0.57;
  const revTXT = 0.62;
  const revBG = 0.65;
  const scaleBoW = 1.14;
  const scaleWoB = 1.14;
  const loBoWoffset = 0.027;
  const loWoBoffset = 0.027;
  const loClip = 0.1;

  let outputContrast = 0;
  if (bgY > txtY) {
    // Dark text on light background (BoW)
    const sapc = (Math.pow(bgY, normBG) - Math.pow(txtY, normTXT)) * scaleBoW;
    outputContrast = sapc < loClip ? 0 : sapc - loBoWoffset;
  } else {
    // Light text on dark background (WoB)
    const sapc = (Math.pow(bgY, revBG) - Math.pow(txtY, revTXT)) * scaleWoB;
    outputContrast = sapc > -loClip ? 0 : sapc + loWoBoffset;
  }

  return Math.round(outputContrast * 1000) / 10;
}

export function isLightTheme(uiTheme: UiThemeId): boolean {
  return getUiThemeMeta(uiTheme).isLight;
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const a = normalizeHex(hexA, '#888888');
  const b = normalizeHex(hexB, '#888888');
  const clamped = Math.max(0, Math.min(1, t));
  const r1 = parseInt(a.slice(1, 3), 16);
  const g1 = parseInt(a.slice(3, 5), 16);
  const b1 = parseInt(a.slice(5, 7), 16);
  const r2 = parseInt(b.slice(1, 3), 16);
  const g2 = parseInt(b.slice(3, 5), 16);
  const b2 = parseInt(b.slice(5, 7), 16);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const bl = Math.round(b1 + (b2 - b1) * clamped);
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

function clampHexToward(
  rawHex: string,
  targetHex: string,
  surfaces: string[],
  minRatio = 4.55,
  minApcaLc = 62
): string {
  const passesContrast = (candidate: string) =>
    surfaces.every(
      (s) =>
        getWcagContrastRatio(candidate, s) >= minRatio &&
        Math.abs(getApcaContrastLc(candidate, s)) >= minApcaLc
    );
  if (passesContrast(rawHex)) return rawHex;

  let lo = 0;
  let hi = 1;
  let best = targetHex;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const candidate = mixHex(rawHex, targetHex, mid);
    if (passesContrast(candidate)) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return passesContrast(best) ? best : targetHex;
}

export interface AccentContrastValidation {
  safeTextHex: string;
  safeFillHex: string;
  contrastOnPanel: number;
  contrastOnFill: number;
  isLowContrast: boolean;
  clamped: boolean;
}

export function validateAndClampAccent(
  accentHex: string,
  uiTheme: UiThemeId
): AccentContrastValidation {
  const meta = getUiThemeMeta(uiTheme);
  const normalized = normalizeHex(accentHex, meta.defaultAccent);
  const light = meta.isLight;
  const panelRef = light ? '#F7F3EC' : '#181715';
  const themePanelRef = meta.swatches[1];

  const contrastOnPanel = getWcagContrastRatio(normalized, panelRef);
  const contrastOnThemePanel = getWcagContrastRatio(normalized, themePanelRef);
  const apcaOnPanel = Math.abs(getApcaContrastLc(normalized, panelRef));
  const apcaOnThemePanel = Math.abs(getApcaContrastLc(normalized, themePanelRef));
  const isLowContrast =
    contrastOnPanel < 4.55 ||
    contrastOnThemePanel < 4.55 ||
    apcaOnPanel < 62 ||
    apcaOnThemePanel < 62;

  const textTarget = light ? '#181410' : '#F7F3EC';
  const safeTextHex = isLowContrast
    ? clampHexToward(normalized, textTarget, [panelRef, themePanelRef], 4.55, 62)
    : normalized;

  const darkInk = '#161514';
  const lightInk = '#FAF7F1';
  const fillBgRef = light ? lightInk : darkInk;
  const rawFillBest = Math.max(
    getWcagContrastRatio(normalized, darkInk),
    getWcagContrastRatio(normalized, lightInk)
  );
  const rawFillWcagOnBg = getWcagContrastRatio(normalized, fillBgRef);
  const rawFillApcaOnBg = Math.abs(getApcaContrastLc(normalized, fillBgRef));
  let safeFillHex = normalized;
  if (rawFillBest < 4.55 || rawFillWcagOnBg < 4.55 || rawFillApcaOnBg < 62) {
    const fillTarget = light ? '#2B241C' : '#E8DFD1';
    safeFillHex = clampHexToward(
      normalized,
      fillTarget,
      [fillBgRef],
      4.55,
      62
    );
  }
  const contrastOnFill = Math.max(
    getWcagContrastRatio(safeFillHex, darkInk),
    getWcagContrastRatio(safeFillHex, lightInk)
  );

  return {
    safeTextHex,
    safeFillHex,
    contrastOnPanel,
    contrastOnFill,
    isLowContrast,
    clamped: safeTextHex !== normalized || safeFillHex !== normalized,
  };
}

export function applyCustomThemeCssVars(
  cfg: CustomThemeConfig,
  uiTheme: UiThemeId = 'dark'
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const lightHex = normalizeHex(cfg.lightSquare, DEFAULT_CUSTOM_THEME.lightSquare);
  const darkHex = normalizeHex(cfg.darkSquare, DEFAULT_CUSTOM_THEME.darkSquare);
  const borderHex = normalizeHex(cfg.borderColor, DEFAULT_CUSTOM_THEME.borderColor);
  const highlightHex = normalizeHex(cfg.highlightColor, DEFAULT_CUSTOM_THEME.highlightColor);
  const accentHex = normalizeHex(cfg.accentColor, DEFAULT_CUSTOM_THEME.accentColor);

  root.style.setProperty('--shamata-custom-light', lightHex);
  root.style.setProperty('--shamata-custom-dark', darkHex);
  root.style.setProperty('--shamata-custom-border', borderHex);
  root.style.setProperty('--shamata-custom-last-light', hexToRgba(highlightHex, 0.42));
  root.style.setProperty('--shamata-custom-last-dark', hexToRgba(highlightHex, 0.48));
  root.style.setProperty('--shamata-custom-coord-light', getContrastCoordColor(lightHex));
  root.style.setProperty('--shamata-custom-coord-dark', getContrastCoordColor(darkHex));
  root.style.setProperty('--shamata-custom-w-stroke', normalizeHex(cfg.whitePieceStroke, '#231F1C'));
  root.style.setProperty('--shamata-custom-b-stroke', normalizeHex(cfg.blackPieceStroke, '#120F0D'));

  if (cfg.useCustomAccent) {
    const validation = validateAndClampAccent(accentHex, uiTheme);
    root.style.setProperty('--shamata-accent', accentHex);
    root.style.setProperty('--sh-accent-text', validation.safeTextHex);
    root.setAttribute('data-custom-accent', 'true');
  } else {
    root.style.removeProperty('--shamata-accent');
    root.style.removeProperty('--sh-accent-text');
    root.removeAttribute('data-custom-accent');
  }
}

export function getContrastCoordColor(squareHex: string): string {
  const lum = getRelativeLuminance(squareHex);
  return lum > 0.36 ? '#26211C' : '#F3EDE2';
}

export function sanitizeCustomTheme(raw: Partial<CustomThemeConfig> | null | undefined): CustomThemeConfig {
  const src = raw ?? {};
  const clamp = (n: unknown, min: number, max: number, def: number) => {
    if (typeof n !== 'number' || !Number.isFinite(n)) return def;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  return {
    lightSquare: normalizeHex(src.lightSquare, DEFAULT_CUSTOM_THEME.lightSquare),
    darkSquare: normalizeHex(src.darkSquare, DEFAULT_CUSTOM_THEME.darkSquare),
    borderColor: normalizeHex(src.borderColor, DEFAULT_CUSTOM_THEME.borderColor),
    highlightColor: normalizeHex(src.highlightColor, DEFAULT_CUSTOM_THEME.highlightColor),
    selectedColor: normalizeHex(src.selectedColor, DEFAULT_CUSTOM_THEME.selectedColor!),
    checkColor: normalizeHex(src.checkColor, DEFAULT_CUSTOM_THEME.checkColor!),
    whitePieceTop: normalizeHex(src.whitePieceTop, DEFAULT_CUSTOM_THEME.whitePieceTop),
    whitePieceBottom: normalizeHex(src.whitePieceBottom, DEFAULT_CUSTOM_THEME.whitePieceBottom),
    whitePieceStroke: normalizeHex(src.whitePieceStroke, DEFAULT_CUSTOM_THEME.whitePieceStroke!),
    blackPieceTop: normalizeHex(src.blackPieceTop, DEFAULT_CUSTOM_THEME.blackPieceTop),
    blackPieceBottom: normalizeHex(src.blackPieceBottom, DEFAULT_CUSTOM_THEME.blackPieceBottom),
    blackPieceStroke: normalizeHex(src.blackPieceStroke, DEFAULT_CUSTOM_THEME.blackPieceStroke!),
    accentColor: normalizeHex(src.accentColor, DEFAULT_CUSTOM_THEME.accentColor),
    useCustomAccent: typeof src.useCustomAccent === 'boolean' ? src.useCustomAccent : false,
    texture: src.texture && VALID_TEXTURES.has(src.texture) ? src.texture : 'none',
    textureIntensity: clamp(src.textureIntensity, 0, 100, 65),
    pieceScale: clamp(src.pieceScale, 74, 98, 88),
    pieceShadow: src.pieceShadow && VALID_PIECE_SHADOWS.has(src.pieceShadow) ? src.pieceShadow : 'soft',
    frameStyle: src.frameStyle && VALID_FRAME_STYLES.has(src.frameStyle) ? src.frameStyle : 'classic',
    coordsPlacement:
      src.coordsPlacement && VALID_COORDS_PLACEMENTS.has(src.coordsPlacement)
        ? src.coordsPlacement
        : 'inside',
    legalMoveStyle:
      src.legalMoveStyle && VALID_LEGAL_STYLES.has(src.legalMoveStyle) ? src.legalMoveStyle : 'dots',
  };
}

export function exportThemeProfileJson(profile: {
  name: string;
  uiTheme: UiThemeId;
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  customTheme: CustomThemeConfig;
}): string {
  return JSON.stringify(
    {
      format: 'shamata-theme',
      version: 1,
      name: profile.name.trim() || 'Shamata Custom Theme',
      uiTheme: profile.uiTheme,
      boardTheme: profile.boardTheme,
      pieceSet: profile.pieceSet,
      customTheme: sanitizeCustomTheme(profile.customTheme),
    },
    null,
    2
  );
}

export function parseImportedThemeProfile(jsonText: string): SavedThemeProfile | null {
  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const uiTheme = parsed.uiTheme as UiThemeId;
    const boardTheme = parsed.boardTheme as BoardThemeId;
    const pieceSet = parsed.pieceSet as PieceSetId;

    if (!VALID_UI_THEMES.has(uiTheme)) return null;
    if (!VALID_BOARD_THEMES.has(boardTheme)) return null;
    if (!VALID_PIECE_SETS.has(pieceSet)) return null;

    const name =
      typeof parsed.name === 'string' && parsed.name.trim().length > 0
        ? parsed.name.trim().slice(0, 48)
        : 'Imported Theme';

    return {
      id: `theme-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      createdAt: Date.now(),
      uiTheme,
      boardTheme,
      pieceSet,
      customTheme: sanitizeCustomTheme(parsed.customTheme as Partial<CustomThemeConfig>),
    };
  } catch {
    return null;
  }
}

export const SAVED_THEMES_STORAGE_KEY = 'shamata.savedThemes.v1';

export function loadSavedThemes(): SavedThemeProfile[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAVED_THEMES_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((item): item is SavedThemeProfile => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string'))
      .map((item) => ({
        id: item.id,
        name: item.name.slice(0, 48),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        uiTheme: VALID_UI_THEMES.has(item.uiTheme) ? item.uiTheme : 'dark',
        boardTheme: VALID_BOARD_THEMES.has(item.boardTheme) ? item.boardTheme : 'walnut',
        pieceSet: VALID_PIECE_SETS.has(item.pieceSet) ? item.pieceSet : 'atelier',
        customTheme: sanitizeCustomTheme(item.customTheme),
      }));
  } catch {
    return [];
  }
}

export function saveSavedThemes(list: SavedThemeProfile[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SAVED_THEMES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}
