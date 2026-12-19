import React, { useMemo } from 'react';
import stauntyRaw from '../../node_modules/cm-chessboard/assets/pieces/staunty.svg?raw';
import standardRaw from '../../node_modules/cm-chessboard/assets/pieces/standard.svg?raw';
import {
  DEFAULT_CUSTOM_THEME,
  getContrastCoordColor,
  hexToRgba,
  normalizeHex,
} from '../core/themePresets';
import type {
  BoardFrameStyleId,
  BoardTextureId,
  BoardThemeId,
  CustomThemeConfig,
  PieceColor,
  PieceRole,
  PieceSetId,
  PieceShadowId,
} from '../types/chess';

export { DEFAULT_CUSTOM_THEME };

export const BOARD_TEXTURES: Array<{ id: BoardTextureId; name: string; nameNl: string }> = [
  { id: 'none', name: 'Smooth Satin', nameNl: 'Glad Satijn' },
  { id: 'wood', name: 'Woodgrain', nameNl: 'Houtnerf' },
  { id: 'marble', name: 'Marble', nameNl: 'Marmer' },
  { id: 'linen', name: 'Linen Weave', nameNl: 'Linnen' },
  { id: 'slate', name: 'Brushed Slate', nameNl: 'Leisteen' },
  { id: 'newspaper', name: 'Print Hatch', nameNl: 'Krantendruk' },
];

export const BOARD_FRAMES: Array<{ id: BoardFrameStyleId; name: string; nameNl: string }> = [
  { id: 'none', name: 'Flush', nameNl: 'Randloos' },
  { id: 'slim', name: 'Slim', nameNl: 'Dun' },
  { id: 'classic', name: 'Classic', nameNl: 'Klassiek' },
  { id: 'beveled', name: 'Beveled', nameNl: 'Afgeschuind' },
  { id: 'gold', name: 'Gold Inlay', nameNl: 'Goudinleg' },
];

export function applyCustomThemeCssVars(cfg: CustomThemeConfig): void {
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
    root.style.setProperty('--shamata-accent', accentHex);
    root.setAttribute('data-custom-accent', 'true');
  } else {
    root.style.removeProperty('--shamata-accent');
    root.removeAttribute('data-custom-accent');
  }
}

export interface PieceSetMeta {
  id: PieceSetId;
  name: string;
  nameNl: string;
  subtitle: string;
  subtitleNl: string;
}

export const PIECE_SETS: PieceSetMeta[] = [
  {
    id: 'atelier',
    name: 'Staunty Atelier',
    nameNl: 'Staunty Atelier',
    subtitle: 'Warm ivory & ebony with 3D shading',
    subtitleNl: 'Warm ivoor & ebbenhout met 3D-reliëf',
  },
  {
    id: 'staunty',
    name: 'Staunty Studio',
    nameNl: 'Staunty Studio',
    subtitle: 'Porcelain & slate sculpted silhouette',
    subtitleNl: 'Porselein & leisteen Staunton-sculptuur',
  },
  {
    id: 'tournament',
    name: 'Classic Parchment',
    nameNl: 'Klassiek Perkament',
    subtitle: 'Crisp tournament linework',
    subtitleNl: 'Heldere toernooilijnvoering',
  },
  {
    id: 'royal_wood',
    name: 'Boxwood & Rosewood',
    nameNl: 'Beuken & Palissander',
    subtitle: 'Golden boxwood & deep rosewood',
    subtitleNl: 'Gouden beuken & rijk palissander',
  },
  {
    id: 'obsidian_gold',
    name: 'Obsidian & Gold',
    nameNl: 'Obsidian & Goud',
    subtitle: 'Champagne ivory & matte onyx gold',
    subtitleNl: 'Champagne-ivoor & mat onyx met goud',
  },
  {
    id: 'nordic_frost',
    name: 'Nordic Frost',
    nameNl: 'Noords Vorst',
    subtitle: 'Ice porcelain & fjord blue-steel',
    subtitleNl: 'IJsporselein & fjord staalblauw',
  },
  {
    id: 'ink_print',
    name: 'Ink Engraving',
    nameNl: 'Inktgravure',
    subtitle: 'High-contrast archival book print',
    subtitleNl: 'Hoog contrast klassieke boekdruk',
  },
  {
    id: 'custom_tint',
    name: 'Custom Colors',
    nameNl: 'Eigen Kleuren',
    subtitle: 'Your own fill & outline palette',
    subtitleNl: 'Jouw eigen kleuren & omlijning',
  },
];

export interface BoardThemeMeta {
  id: BoardThemeId;
  name: string;
  nameNl: string;
  light: string;
  dark: string;
  lightAccent: string;
  darkAccent: string;
  coordOnLight: string;
  coordOnDark: string;
  lastMoveLight: string;
  lastMoveDark: string;
  border: string;
  defaultTexture?: BoardTextureId;
  recommendedAccent?: string;
}

export function getBoardFrameStyle(
  borderHex: string,
  frameStyle: BoardFrameStyleId = 'classic'
): React.CSSProperties {
  if (frameStyle === 'none') {
    return {
      border: 'none',
      borderRadius: '4px',
      boxShadow: '0 14px 38px rgba(0,0,0,0.48)',
    };
  }
  if (frameStyle === 'slim') {
    return {
      border: `1.5px solid ${borderHex}`,
      borderRadius: '4px',
      boxShadow: '0 12px 32px rgba(0,0,0,0.5)',
    };
  }
  if (frameStyle === 'beveled') {
    return {
      border: `6px solid ${borderHex}`,
      borderRadius: '6px',
      boxShadow:
        '0 18px 46px rgba(0,0,0,0.58), inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -1px 0 rgba(0,0,0,0.45)',
    };
  }
  if (frameStyle === 'gold') {
    return {
      border: `5px solid ${borderHex}`,
      borderRadius: '6px',
      boxShadow:
        '0 18px 46px rgba(0,0,0,0.62), 0 0 0 1.5px var(--shamata-accent, #C99A5B), inset 0 0 0 1px rgba(212,175,106,0.45)',
    };
  }
  // classic
  return {
    border: `3px solid ${borderHex}`,
    borderRadius: '5px',
    boxShadow: '0 14px 38px rgba(0,0,0,0.55)',
  };
}

// Organic SVG procedural material textures (real woodgrain, stone veining & linen weave)
// Encoded as lightweight inline data-URIs so they work 100% offline with zero asset bloat.
const WOOD_GRAIN_LIGHT_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='w'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.018 0.19' numOctaves='4' seed='7'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 0.36  0 0 0 0 0.22  0 0 0 0 0.10  0 0 0 0.22 0'/%3E%3C/filter%3E%3Crect width='240' height='240' filter='url(%23w)'/%3E%3C/svg%3E\")";

const WOOD_GRAIN_DARK_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='w'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.016 0.21' numOctaves='4' seed='19'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 0.12  0 0 0 0 0.06  0 0 0 0 0.02  0 0 0 0.38 0'/%3E%3C/filter%3E%3Crect width='240' height='240' filter='url(%23w)'/%3E%3C/svg%3E\")";

const MARBLE_VEIN_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='260'%3E%3Cfilter id='m'%3E%3CfeTurbulence type='turbulence' baseFrequency='0.018 0.032' numOctaves='5' seed='4'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.16 0'/%3E%3C/filter%3E%3Crect width='260' height='260' filter='url(%23m)'/%3E%3C/svg%3E\")";

const SLATE_NOISE_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='s'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' seed='11'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.14 0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23s)'/%3E%3C/svg%3E\")";

export function getSquareSurfaceStyle(
  theme: BoardThemeMeta,
  isLight: boolean,
  texture: BoardTextureId = 'none',
  intensity = 65
): React.CSSProperties {
  const factor = Math.max(0, Math.min(100, intensity)) / 100;
  const baseGradient = isLight
    ? `linear-gradient(135deg, ${theme.lightAccent} 0%, ${theme.light} 100%)`
    : `linear-gradient(135deg, ${theme.dark} 0%, ${theme.darkAccent} 100%)`;

  if (texture === 'none' || factor === 0) {
    return { background: baseGradient };
  }

  if (texture === 'newspaper') {
    if (isLight) {
      return {
        background: `repeating-linear-gradient(0deg, rgba(0,0,0,${(0.032 * factor).toFixed(3)}) 0px, rgba(0,0,0,${(0.032 * factor).toFixed(3)}) 1px, transparent 1px, transparent 4px), ${baseGradient}`,
      };
    }
    return {
      background: `repeating-linear-gradient(-45deg, rgba(16,16,16,${(0.68 * factor).toFixed(3)}) 0px, rgba(16,16,16,${(0.68 * factor).toFixed(3)}) 1.5px, transparent 1.5px, transparent 5px), ${baseGradient}`,
    };
  }

  if (texture === 'wood') {
    const noiseLayer = isLight ? WOOD_GRAIN_LIGHT_URI : WOOD_GRAIN_DARK_URI;
    const fineGrain = isLight
      ? `repeating-linear-gradient(4deg, rgba(95,62,32,${(0.06 * factor).toFixed(3)}) 0px, rgba(95,62,32,${(0.06 * factor).toFixed(3)}) 1.5px, transparent 1.5px, transparent 6px)`
      : `repeating-linear-gradient(4deg, rgba(20,10,3,${(0.16 * factor).toFixed(3)}) 0px, rgba(20,10,3,${(0.16 * factor).toFixed(3)}) 1.5px, transparent 1.5px, transparent 6px, rgba(255,235,205,${(0.05 * factor).toFixed(3)}) 6px, rgba(255,235,205,${(0.05 * factor).toFixed(3)}) 9px, transparent 9px, transparent 15px)`;
    return {
      background: `${noiseLayer}, ${fineGrain}, ${baseGradient}`,
      backgroundSize: '240px 240px, auto, auto',
      boxShadow: `inset 0 1px 0 rgba(255,255,255,${(0.16 * factor).toFixed(3)}), inset 0 -1px 0 rgba(0,0,0,${(0.22 * factor).toFixed(3)})`,
    };
  }

  if (texture === 'marble') {
    const veins = isLight
      ? `linear-gradient(118deg, transparent 12%, rgba(80,86,96,${(0.11 * factor).toFixed(3)}) 17%, transparent 21%, rgba(255,255,255,${(0.38 * factor).toFixed(3)}) 44%, transparent 48%, rgba(70,76,88,${(0.08 * factor).toFixed(3)}) 68%, transparent 73%)`
      : `linear-gradient(118deg, transparent 14%, rgba(255,255,255,${(0.16 * factor).toFixed(3)}) 19%, transparent 23%, rgba(0,0,0,${(0.18 * factor).toFixed(3)}) 46%, transparent 50%, rgba(255,255,255,${(0.12 * factor).toFixed(3)}) 74%, transparent 79%)`;
    return {
      background: `${MARBLE_VEIN_URI}, ${veins}, ${baseGradient}`,
      backgroundSize: '260px 260px, auto, auto',
      boxShadow: `inset 0 1px 1px rgba(255,255,255,${(0.22 * factor).toFixed(3)}), inset 0 -1px 1px rgba(0,0,0,${(0.2 * factor).toFixed(3)})`,
    };
  }

  if (texture === 'linen') {
    const alpha = isLight ? 0.048 * factor : 0.09 * factor;
    const cross = `repeating-linear-gradient(0deg, rgba(0,0,0,${alpha.toFixed(3)}) 0px, rgba(0,0,0,${alpha.toFixed(3)}) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(90deg, rgba(255,255,255,${(alpha * 0.7).toFixed(3)}) 0px, rgba(255,255,255,${(alpha * 0.7).toFixed(3)}) 1px, transparent 1px, transparent 4px)`;
    return {
      background: `${cross}, ${baseGradient}`,
    };
  }

  if (texture === 'slate') {
    const alpha = isLight ? 0.055 * factor : 0.14 * factor;
    const sheen = isLight
      ? `linear-gradient(160deg, rgba(255,255,255,${(0.22 * factor).toFixed(3)}) 0%, transparent 45%, rgba(0,0,0,${alpha.toFixed(3)}) 100%)`
      : `linear-gradient(160deg, rgba(255,255,255,${(0.08 * factor).toFixed(3)}) 0%, transparent 42%, rgba(0,0,0,${alpha.toFixed(3)}) 100%)`;
    return {
      background: `${SLATE_NOISE_URI}, ${sheen}, ${baseGradient}`,
      backgroundSize: '180px 180px, auto, auto',
      boxShadow: `inset 0 1px 0 rgba(255,255,255,${(0.08 * factor).toFixed(3)})`,
    };
  }

  return { background: baseGradient };
}

export const BOARD_THEMES: Record<BoardThemeId, BoardThemeMeta> = {
  walnut: {
    id: 'walnut',
    name: 'Warm Walnut',
    nameNl: 'Warm Walnoot',
    light: '#DFD3C3',
    dark: '#8C735B',
    lightAccent: '#E5DACB',
    darkAccent: '#836A53',
    coordOnLight: '#7A624C',
    coordOnDark: '#DFD3C3',
    lastMoveLight: 'rgba(201, 154, 91, 0.42)',
    lastMoveDark: 'rgba(201, 154, 91, 0.48)',
    border: '#2C2622',
    recommendedAccent: '#C99A5B',
  },
  slate: {
    id: 'slate',
    name: 'Warm Slate',
    nameNl: 'Warm Leisteen',
    light: '#D3CFC7',
    dark: '#67645E',
    lightAccent: '#DAD6CE',
    darkAccent: '#5F5C57',
    coordOnLight: '#5A5752',
    coordOnDark: '#D3CFC7',
    lastMoveLight: 'rgba(201, 154, 91, 0.38)',
    lastMoveDark: 'rgba(201, 154, 91, 0.44)',
    border: '#2B2927',
    recommendedAccent: '#BFA074',
  },
  olive: {
    id: 'olive',
    name: 'Classic Olive',
    nameNl: 'Klassiek Olijf',
    light: '#E3DFCB',
    dark: '#758264',
    lightAccent: '#E9E6D4',
    darkAccent: '#6C795C',
    coordOnLight: '#606C51',
    coordOnDark: '#E3DFCB',
    lastMoveLight: 'rgba(209, 167, 88, 0.40)',
    lastMoveDark: 'rgba(209, 167, 88, 0.45)',
    border: '#2A2B25',
    recommendedAccent: '#7C9B63',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Night',
    nameNl: 'Obsidian Nacht',
    light: '#47423D',
    dark: '#2A2724',
    lightAccent: '#4D4742',
    darkAccent: '#252220',
    coordOnLight: '#9A9186',
    coordOnDark: '#7C746B',
    lastMoveLight: 'rgba(201, 154, 91, 0.32)',
    lastMoveDark: 'rgba(201, 154, 91, 0.36)',
    border: '#24211E',
    recommendedAccent: '#D4A259',
  },
  emerald: {
    id: 'emerald',
    name: 'Tournament Green',
    nameNl: 'Toernooigroen',
    light: '#EEEED2',
    dark: '#769656',
    lightAccent: '#F3F3DC',
    darkAccent: '#6C8B4D',
    coordOnLight: '#5C7640',
    coordOnDark: '#EEEED2',
    lastMoveLight: 'rgba(246, 246, 105, 0.55)',
    lastMoveDark: 'rgba(186, 202, 43, 0.62)',
    border: '#323F26',
    recommendedAccent: '#64B284',
  },
  mahogany: {
    id: 'mahogany',
    name: 'Royal Mahogany',
    nameNl: 'Koninklijk Mahonie',
    light: '#EDD6B0',
    dark: '#9E563B',
    lightAccent: '#F2DEC0',
    darkAccent: '#8F4B32',
    coordOnLight: '#7E412A',
    coordOnDark: '#EDD6B0',
    lastMoveLight: 'rgba(224, 173, 88, 0.45)',
    lastMoveDark: 'rgba(224, 173, 88, 0.5)',
    border: '#3C2017',
    recommendedAccent: '#D98E79',
  },
  nordic: {
    id: 'nordic',
    name: 'Nordic Ice',
    nameNl: 'Noords IJs',
    light: '#DEE3E6',
    dark: '#7D97B0',
    lightAccent: '#E7ECEF',
    darkAccent: '#718BA4',
    coordOnLight: '#5B728A',
    coordOnDark: '#DEE3E6',
    lastMoveLight: 'rgba(94, 194, 183, 0.42)',
    lastMoveDark: 'rgba(94, 194, 183, 0.48)',
    border: '#2D3944',
    recommendedAccent: '#5E9ED6',
  },
  amber: {
    id: 'amber',
    name: 'Golden Amber',
    nameNl: 'Gouden Amber',
    light: '#F3E7D3',
    dark: '#A87948',
    lightAccent: '#F7EDE0',
    darkAccent: '#9A6C3D',
    coordOnLight: '#83592E',
    coordOnDark: '#F3E7D3',
    lastMoveLight: 'rgba(201, 154, 91, 0.48)',
    lastMoveDark: 'rgba(201, 154, 91, 0.52)',
    border: '#3C2B1A',
    recommendedAccent: '#DDA14F',
  },
  newspaper: {
    id: 'newspaper',
    name: 'Newspaper Print',
    nameNl: 'Krantendruk (Z/W)',
    light: '#F4F1EA',
    dark: '#EAE5DA',
    lightAccent: '#FAF8F3',
    darkAccent: '#E0DACD',
    coordOnLight: '#181818',
    coordOnDark: '#181818',
    lastMoveLight: 'rgba(195, 150, 62, 0.34)',
    lastMoveDark: 'rgba(195, 150, 62, 0.42)',
    border: '#1A1A1A',
    defaultTexture: 'newspaper',
    recommendedAccent: '#68788C',
  },
  custom: {
    id: 'custom',
    name: 'Custom Studio',
    nameNl: 'Eigen Thema',
    light: 'var(--shamata-custom-light, #EAE0D0)',
    dark: 'var(--shamata-custom-dark, #7C6552)',
    lightAccent: 'var(--shamata-custom-light, #EAE0D0)',
    darkAccent: 'var(--shamata-custom-dark, #7C6552)',
    coordOnLight: 'var(--shamata-custom-coord-light, #4A4036)',
    coordOnDark: 'var(--shamata-custom-coord-dark, #EFE8DC)',
    lastMoveLight: 'var(--shamata-custom-last-light, rgba(201, 154, 91, 0.42))',
    lastMoveDark: 'var(--shamata-custom-last-dark, rgba(201, 154, 91, 0.48))',
    border: 'var(--shamata-custom-border, #3A312A)',
  },
};

const ROLE_CHAR_MAP: Record<PieceRole, string> = {
  king: 'k',
  queen: 'q',
  bishop: 'b',
  knight: 'n',
  rook: 'r',
  pawn: 'p',
};

type ExtractedGroups = Record<string, string>;

function extractPieceGroups(svgSource: string): ExtractedGroups {
  const groups: ExtractedGroups = {};
  const ids = ['wk', 'wq', 'wb', 'wn', 'wr', 'wp', 'bk', 'bq', 'bb', 'bn', 'br', 'bp'];

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(svgSource, 'image/svg+xml');
    for (const id of ids) {
      const el = doc.getElementById(id);
      if (el) {
        const clone = el.cloneNode(true) as Element;
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach((child) => child.removeAttribute('id'));
        groups[id] = clone.outerHTML;
      }
    }
  }
  return groups;
}

function applyFinishWithIds(
  groupMarkup: string,
  color: PieceColor,
  whiteGradId: string,
  blackGradId: string,
  whiteStroke = '#27211C',
  blackStroke = '#120F0D'
): string {
  if (color === 'w') {
    return groupMarkup
      .replace(/#f0f0f0/gi, `url(#${whiteGradId})`)
      .replace(/#1e1e1e/gi, whiteStroke)
      .replace(/#ffffff/gi, '#FFFDF7');
  }
  return groupMarkup
    .replace(/#5f5955/gi, `url(#${blackGradId})`)
    .replace(/#010101/gi, blackStroke);
}

function applyTournamentFinish(
  groupMarkup: string,
  color: PieceColor,
  whiteGradId: string,
  blackGradId: string,
  whiteStroke = '#25201C',
  blackStroke = '#151210',
  blackHighlight = '#D5CAB8'
): string {
  if (color === 'w') {
    return groupMarkup
      .replace(/#FFFFFF/gi, `url(#${whiteGradId})`)
      .replace(/#000000/gi, whiteStroke);
  }
  return groupMarkup
    .replace(/fill="#000000"/gi, `fill="url(#${blackGradId})"`)
    .replace(/stroke="#000000"/gi, `stroke="${blackStroke}"`)
    .replace(/#FFFFFF/gi, blackHighlight);
}

let cachedSets: Record<PieceSetId, ExtractedGroups> | null = null;

function getPieceMarkupTable(): Record<PieceSetId, ExtractedGroups> {
  if (cachedSets) return cachedSets;

  const stauntyGroups = extractPieceGroups(stauntyRaw);
  const standardGroups = extractPieceGroups(standardRaw);

  const atelierGroups: ExtractedGroups = {};
  const tournamentGroups: ExtractedGroups = {};
  const royalWoodGroups: ExtractedGroups = {};
  const obsidianGoldGroups: ExtractedGroups = {};
  const nordicFrostGroups: ExtractedGroups = {};
  const inkPrintGroups: ExtractedGroups = {};
  const customTintGroups: ExtractedGroups = {};

  for (const [key, html] of Object.entries(stauntyGroups)) {
    const color: PieceColor = key.startsWith('w') ? 'w' : 'b';
    atelierGroups[key] = applyFinishWithIds(html, color, 'shamata-ivory-grad', 'shamata-ebony-grad');
    royalWoodGroups[key] = applyFinishWithIds(
      html,
      color,
      'shamata-royal-w-grad',
      'shamata-royal-b-grad',
      '#3A2315',
      '#1C0D08'
    );
    obsidianGoldGroups[key] = applyFinishWithIds(
      html,
      color,
      'shamata-champagne-grad',
      'shamata-onyx-grad',
      '#4A381D',
      '#C99A5B'
    );
    nordicFrostGroups[key] = applyFinishWithIds(
      html,
      color,
      'shamata-frost-w-grad',
      'shamata-frost-b-grad',
      '#1E2D3D',
      '#0E1721'
    );
    customTintGroups[key] = applyFinishWithIds(
      html,
      color,
      'shamata-custom-w-grad',
      'shamata-custom-b-grad',
      'var(--shamata-custom-w-stroke, #231F1C)',
      'var(--shamata-custom-b-stroke, #120F0D)'
    );
  }

  for (const [key, html] of Object.entries(standardGroups)) {
    const color: PieceColor = key.startsWith('w') ? 'w' : 'b';
    tournamentGroups[key] = applyTournamentFinish(
      html,
      color,
      'shamata-parchment-grad',
      'shamata-darkwood-grad'
    );
    inkPrintGroups[key] = applyTournamentFinish(
      html,
      color,
      'shamata-ink-w-grad',
      'shamata-ink-b-grad',
      '#151515',
      '#111111',
      '#F2EFE9'
    );
  }

  cachedSets = {
    atelier: atelierGroups,
    staunty: stauntyGroups,
    tournament: tournamentGroups,
    royal_wood: royalWoodGroups,
    obsidian_gold: obsidianGoldGroups,
    nordic_frost: nordicFrostGroups,
    ink_print: inkPrintGroups,
    custom_tint: customTintGroups,
  };
  return cachedSets;
}

/**
 * Shared SVG gradient definitions mounted once in the app root.
 */
export const PieceMaterialDefs: React.FC<{ customTheme?: CustomThemeConfig }> = ({
  customTheme = DEFAULT_CUSTOM_THEME,
}) => (
  <svg width="0" height="0" className="absolute pointer-events-none opacity-0" aria-hidden="true">
    <defs>
      <linearGradient id="shamata-ivory-grad" x1="18%" y1="8%" x2="84%" y2="92%">
        <stop offset="0%" stopColor="#FAF5EC" />
        <stop offset="52%" stopColor="#EFE5D4" />
        <stop offset="100%" stopColor="#DECFAF" />
      </linearGradient>
      <linearGradient id="shamata-ebony-grad" x1="16%" y1="6%" x2="85%" y2="94%">
        <stop offset="0%" stopColor="#564B43" />
        <stop offset="48%" stopColor="#38302B" />
        <stop offset="100%" stopColor="#231E1A" />
      </linearGradient>
      <linearGradient id="shamata-parchment-grad" x1="20%" y1="10%" x2="80%" y2="90%">
        <stop offset="0%" stopColor="#F9F3E8" />
        <stop offset="100%" stopColor="#E5D8C3" />
      </linearGradient>
      <linearGradient id="shamata-darkwood-grad" x1="20%" y1="10%" x2="80%" y2="90%">
        <stop offset="0%" stopColor="#433B34" />
        <stop offset="100%" stopColor="#221D1A" />
      </linearGradient>
      <linearGradient id="shamata-royal-w-grad" x1="18%" y1="8%" x2="84%" y2="92%">
        <stop offset="0%" stopColor="#F5DEB3" />
        <stop offset="100%" stopColor="#CFA76B" />
      </linearGradient>
      <linearGradient id="shamata-royal-b-grad" x1="16%" y1="6%" x2="85%" y2="94%">
        <stop offset="0%" stopColor="#7C3C2A" />
        <stop offset="100%" stopColor="#3B1A12" />
      </linearGradient>
      <linearGradient id="shamata-champagne-grad" x1="18%" y1="8%" x2="84%" y2="92%">
        <stop offset="0%" stopColor="#FFF7E2" />
        <stop offset="55%" stopColor="#ECD5A3" />
        <stop offset="100%" stopColor="#C9A25B" />
      </linearGradient>
      <linearGradient id="shamata-onyx-grad" x1="16%" y1="6%" x2="85%" y2="94%">
        <stop offset="0%" stopColor="#3C3934" />
        <stop offset="50%" stopColor="#1E1C19" />
        <stop offset="100%" stopColor="#0E0D0C" />
      </linearGradient>
      <linearGradient id="shamata-frost-w-grad" x1="18%" y1="8%" x2="84%" y2="92%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="55%" stopColor="#E6EEF6" />
        <stop offset="100%" stopColor="#C5D5E6" />
      </linearGradient>
      <linearGradient id="shamata-frost-b-grad" x1="16%" y1="6%" x2="85%" y2="94%">
        <stop offset="0%" stopColor="#4A6B8A" />
        <stop offset="52%" stopColor="#2A445E" />
        <stop offset="100%" stopColor="#16283B" />
      </linearGradient>
      <linearGradient id="shamata-ink-w-grad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FAF8F4" />
        <stop offset="100%" stopColor="#EAE4D9" />
      </linearGradient>
      <linearGradient id="shamata-ink-b-grad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#2A2622" />
        <stop offset="100%" stopColor="#141210" />
      </linearGradient>
      <linearGradient id="shamata-custom-w-grad" x1="18%" y1="8%" x2="84%" y2="92%">
        <stop offset="0%" stopColor={customTheme.whitePieceTop} />
        <stop offset="100%" stopColor={customTheme.whitePieceBottom} />
      </linearGradient>
      <linearGradient id="shamata-custom-b-grad" x1="16%" y1="6%" x2="85%" y2="94%">
        <stop offset="0%" stopColor={customTheme.blackPieceTop} />
        <stop offset="100%" stopColor={customTheme.blackPieceBottom} />
      </linearGradient>
    </defs>
  </svg>
);

interface ChessPieceSvgProps {
  color: PieceColor;
  role: PieceRole;
  set: PieceSetId;
  className?: string;
  elevated?: boolean;
  shadowStyle?: PieceShadowId;
}

export const CUSTOM_PIECE_IMAGES_KEY = 'shamata.customPieceImages.v1';
export const CUSTOM_BOARD_IMAGE_KEY = 'shamata.customBoardImage.v1';

let memoryCustomBoardImage: string | null = null;
const customBoardListeners = new Set<() => void>();

export function getCustomBoardImage(): string | null {
  if (memoryCustomBoardImage !== null) return memoryCustomBoardImage || null;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CUSTOM_BOARD_IMAGE_KEY);
    memoryCustomBoardImage = raw ?? '';
    return raw || null;
  } catch {
    return null;
  }
}

export function setCustomBoardImage(dataUrl: string | null): void {
  memoryCustomBoardImage = dataUrl ?? '';
  if (typeof localStorage !== 'undefined') {
    try {
      if (dataUrl) {
        localStorage.setItem(CUSTOM_BOARD_IMAGE_KEY, dataUrl);
      } else {
        localStorage.removeItem(CUSTOM_BOARD_IMAGE_KEY);
      }
    } catch {
      // ignore quota error
    }
  }
  customBoardListeners.forEach((fn) => fn());
}

export function subscribeCustomBoardImage(listener: () => void): () => void {
  customBoardListeners.add(listener);
  return () => {
    customBoardListeners.delete(listener);
  };
}

let memoryCustomPieceImages: Record<string, string> | null = null;
const customPieceListeners = new Set<() => void>();

export function getCustomPieceImages(): Record<string, string> | null {
  if (memoryCustomPieceImages) return memoryCustomPieceImages;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CUSTOM_PIECE_IMAGES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { images?: Record<string, string> };
    if (parsed?.images && typeof parsed.images === 'object') {
      memoryCustomPieceImages = parsed.images;
      return memoryCustomPieceImages;
    }
  } catch {
    // ignore
  }
  return null;
}

export function setCustomPieceImages(
  name: string | null,
  images: Record<string, string> | null
): void {
  memoryCustomPieceImages = images;
  if (typeof localStorage !== 'undefined') {
    try {
      if (images && Object.keys(images).length > 0) {
        localStorage.setItem(CUSTOM_PIECE_IMAGES_KEY, JSON.stringify({ name, images }));
      } else {
        localStorage.removeItem(CUSTOM_PIECE_IMAGES_KEY);
      }
    } catch {
      // ignore quota error
    }
  }
  customPieceListeners.forEach((fn) => fn());
}

export const ChessPieceSvg: React.FC<ChessPieceSvgProps> = React.memo(
  ({ color, role, set, className = '', elevated = false, shadowStyle = 'soft' }) => {
    const key = `${color}${ROLE_CHAR_MAP[role]}`;
    const [customRev, setCustomRev] = React.useState(0);

    React.useEffect(() => {
      if (set !== 'custom_tint') return;
      const listener = () => setCustomRev((v) => v + 1);
      customPieceListeners.add(listener);
      return () => {
        customPieceListeners.delete(listener);
      };
    }, [set]);

    const customImgUrl = useMemo(() => {
      if (set !== 'custom_tint') return null;
      const map = getCustomPieceImages();
      return map?.[key] ?? null;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [set, key, customRev]);

    const markup = useMemo(() => {
      const table = getPieceMarkupTable();
      return table[set]?.[key] ?? table.atelier[key] ?? '';
    }, [set, key]);

    const filter = elevated
      ? 'drop-shadow(0 12px 14px rgba(10, 8, 6, 0.62))'
      : shadowStyle === 'none'
        ? 'none'
        : shadowStyle === 'deep'
          ? 'drop-shadow(0 4px 5px rgba(10, 8, 6, 0.58))'
          : 'drop-shadow(0 2.5px 2.5px rgba(14, 11, 8, 0.36))';

    if (customImgUrl) {
      return (
        <img
          src={customImgUrl}
          alt={key}
          draggable={false}
          className={`select-none pointer-events-none object-contain ${className}`}
          style={{ filter }}
        />
      );
    }

    return (
      <svg
        viewBox="0 0 40 40"
        className={`select-none pointer-events-none ${className}`}
        style={{ filter }}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    );
  }
);
