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

// Organic SVG procedural material textures (woodgrain, marble veining, cleft slate, linen & newsprint)
// Large-tile (320px–360px) inline data-URIs using feTurbulence + feDisplacementMap + multi-layered Bezier paths
// so they render 100% offline with zero asset bloat and zero harsh gradient stripes.
const TEXTURE_URI_CACHE = new Map<string, string>();

function encodeSvgDataUri(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function getWoodTextureUri(isLight: boolean, factor: number): string {
  const opacity = Math.max(0.05, Math.min(1, factor)).toFixed(2);
  const key = `wood-${isLight ? 'L' : 'D'}-${opacity}`;
  const cached = TEXTURE_URI_CACHE.get(key);
  if (cached) return cached;

  const poreMatrix = isLight
    ? '0 0 0 0 0.36  0 0 0 0 0.22  0 0 0 0 0.10  0 0 0 0.14 0'
    : '0 0 0 0 0.11  0 0 0 0 0.05  0 0 0 0 0.02  0 0 0 0.24 0';
  const grainDark = isLight ? 'rgba(92,54,24,0.16)' : 'rgba(20,10,4,0.28)';
  const grainMid = isLight ? 'rgba(116,74,38,0.11)' : 'rgba(32,16,7,0.20)';
  const grainHighlight = isLight ? 'rgba(255,248,236,0.16)' : 'rgba(235,202,162,0.10)';

  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='360' viewBox='0 0 360 360'>` +
    `<defs>` +
    `<filter id='wp' x='0' y='0' width='360' height='360' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.012 0.14' numOctaves='4' seed='7'/>` +
    `<feColorMatrix type='matrix' values='${poreMatrix}'/>` +
    `</filter>` +
    `<filter id='wg' x='-20' y='-20' width='400' height='400' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.011 0.042' numOctaves='3' seed='13' result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='20' xChannelSelector='R' yChannelSelector='G'/>` +
    `</filter>` +
    `</defs>` +
    `<g opacity='${opacity}'>` +
    `<rect width='360' height='360' filter='url(#wp)'/>` +
    `<g filter='url(#wg)' fill='none' stroke-linecap='round'>` +
    `<path d='M-20 18 C80 11, 205 26, 380 16' stroke='${grainMid}' stroke-width='1.1'/>` +
    `<path d='M-20 38 C95 45, 220 31, 380 41' stroke='${grainDark}' stroke-width='1.4'/>` +
    `<path d='M-20 62 C110 54, 240 69, 380 58' stroke='${grainHighlight}' stroke-width='1.0'/>` +
    `<path d='M-20 84 C70 76, 195 94, 380 82' stroke='${grainMid}' stroke-width='1.3'/>` +
    `<path d='M-20 148 C68 82, 212 74, 380 142' stroke='${grainDark}' stroke-width='1.8'/>` +
    `<path d='M4 166 C92 98, 228 94, 368 160' stroke='${grainMid}' stroke-width='1.3'/>` +
    `<path d='M36 184 C118 122, 236 118, 336 178' stroke='${grainHighlight}' stroke-width='1.1'/>` +
    `<path d='M74 196 C142 146, 228 144, 298 192' stroke='${grainDark}' stroke-width='1.2'/>` +
    `<path d='M-20 218 C90 206, 230 228, 380 214' stroke='${grainMid}' stroke-width='1.5'/>` +
    `<path d='M-20 242 C105 250, 245 232, 380 245' stroke='${grainHighlight}' stroke-width='1.0'/>` +
    `<path d='M-20 272 C85 248, 220 242, 380 274' stroke='${grainDark}' stroke-width='1.6'/>` +
    `<path d='M18 298 C110 264, 242 260, 354 296' stroke='${grainMid}' stroke-width='1.2'/>` +
    `<path d='M-20 326 C95 334, 235 316, 380 328' stroke='${grainDark}' stroke-width='1.3'/>` +
    `<path d='M-20 348 C100 342, 240 356, 380 345' stroke='${grainHighlight}' stroke-width='0.9'/>` +
    `</g>` +
    `</g>` +
    `</svg>`;

  const uri = encodeSvgDataUri(svg);
  TEXTURE_URI_CACHE.set(key, uri);
  return uri;
}

function getMarbleTextureUri(isLight: boolean, factor: number): string {
  const opacity = Math.max(0.05, Math.min(1, factor)).toFixed(2);
  const key = `marble-${isLight ? 'L' : 'D'}-${opacity}`;
  const cached = TEXTURE_URI_CACHE.get(key);
  if (cached) return cached;

  const cloudMatrix = isLight
    ? '0 0 0 0 0.42  0 0 0 0 0.41  0 0 0 0 0.39  0 0 0 0.14 0'
    : '0 0 0 0 0.86  0 0 0 0 0.85  0 0 0 0 0.82  0 0 0 0.12 0';
  const halo = isLight ? 'rgba(110,106,100,0.09)' : 'rgba(255,252,245,0.07)';
  const primary = isLight ? 'rgba(82,78,74,0.22)' : 'rgba(248,244,236,0.22)';
  const hairline = isLight ? 'rgba(98,94,90,0.14)' : 'rgba(235,230,222,0.14)';
  const calciteHighlight = isLight ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.14)';

  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='360' viewBox='0 0 360 360'>` +
    `<defs>` +
    `<filter id='mc' x='0' y='0' width='360' height='360' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.016' numOctaves='5' seed='4'/>` +
    `<feColorMatrix type='matrix' values='${cloudMatrix}'/>` +
    `</filter>` +
    `<filter id='mv' x='-25' y='-25' width='410' height='410' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='turbulence' baseFrequency='0.014 0.022' numOctaves='4' seed='21' result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='28' xChannelSelector='R' yChannelSelector='G'/>` +
    `</filter>` +
    `</defs>` +
    `<g opacity='${opacity}'>` +
    `<rect width='360' height='360' filter='url(#mc)'/>` +
    `<g filter='url(#mv)' fill='none' stroke-linecap='round'>` +
    `<path d='M-20 68 C75 96, 148 148, 218 198 C275 238, 326 268, 386 312' stroke='${halo}' stroke-width='7'/>` +
    `<path d='M-20 66 C75 94, 148 146, 218 196 C275 236, 326 266, 386 310' stroke='${primary}' stroke-width='1.8'/>` +
    `<path d='M-20 63 C75 91, 148 143, 218 193 C275 233, 326 263, 386 307' stroke='${calciteHighlight}' stroke-width='1.1'/>` +
    `<path d='M94 -20 C128 64, 178 112, 242 164 C302 212, 344 242, 382 264' stroke='${primary}' stroke-width='1.4'/>` +
    `<path d='M138 142 C164 186, 152 246, 118 320 C102 346, 94 362, 86 380' stroke='${hairline}' stroke-width='0.9'/>` +
    `<path d='M-18 228 C64 218, 126 236, 198 282 C252 318, 298 340, 344 378' stroke='${hairline}' stroke-width='1.0'/>` +
    `<path d='M224 -16 C256 48, 298 86, 376 118' stroke='${calciteHighlight}' stroke-width='0.9'/>` +
    `<path d='M242 164 C282 146, 326 154, 378 176' stroke='${hairline}' stroke-width='0.75'/>` +
    `</g>` +
    `</g>` +
    `</svg>`;

  const uri = encodeSvgDataUri(svg);
  TEXTURE_URI_CACHE.set(key, uri);
  return uri;
}

function getSlateTextureUri(isLight: boolean, factor: number): string {
  const opacity = Math.max(0.05, Math.min(1, factor)).toFixed(2);
  const key = `slate-${isLight ? 'L' : 'D'}-${opacity}`;
  const cached = TEXTURE_URI_CACHE.get(key);
  if (cached) return cached;

  const strataMatrix = isLight
    ? '0 0 0 0 0.24  0 0 0 0 0.23  0 0 0 0 0.21  0 0 0 0.12 0'
    : '0 0 0 0 0.08  0 0 0 0 0.08  0 0 0 0 0.07  0 0 0 0.20 0';
  const cleftShadow = isLight ? 'rgba(42,40,37,0.11)' : 'rgba(10,10,9,0.22)';
  const mineralSheen = isLight ? 'rgba(255,255,255,0.16)' : 'rgba(220,218,212,0.09)';

  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='340' height='340' viewBox='0 0 340 340'>` +
    `<defs>` +
    `<filter id='sc' x='0' y='0' width='340' height='340' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.018 0.032' numOctaves='4' seed='11'/>` +
    `<feColorMatrix type='matrix' values='${strataMatrix}'/>` +
    `</filter>` +
    `<filter id='sd' x='-20' y='-20' width='380' height='380' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.015 0.026' numOctaves='3' seed='31' result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='18' xChannelSelector='R' yChannelSelector='G'/>` +
    `</filter>` +
    `</defs>` +
    `<g opacity='${opacity}'>` +
    `<rect width='340' height='340' filter='url(#sc)'/>` +
    `<g filter='url(#sd)' fill='none' stroke-linecap='round'>` +
    `<path d='M-20 52 C74 38, 186 72, 360 44' stroke='${cleftShadow}' stroke-width='3.2'/>` +
    `<path d='M-20 55 C74 41, 186 75, 360 47' stroke='${mineralSheen}' stroke-width='1.4'/>` +
    `<path d='M-20 144 C98 164, 214 128, 360 156' stroke='${cleftShadow}' stroke-width='2.6'/>` +
    `<path d='M-20 228 C82 210, 224 248, 360 220' stroke='${mineralSheen}' stroke-width='1.8'/>` +
    `<path d='M-20 232 C82 214, 224 252, 360 224' stroke='${cleftShadow}' stroke-width='2.4'/>` +
    `<path d='M-20 302 C108 318, 232 288, 360 308' stroke='${cleftShadow}' stroke-width='2.8'/>` +
    `</g>` +
    `</g>` +
    `</svg>`;

  const uri = encodeSvgDataUri(svg);
  TEXTURE_URI_CACHE.set(key, uri);
  return uri;
}

function getLinenTextureUri(isLight: boolean, factor: number): string {
  const opacity = Math.max(0.05, Math.min(1, factor)).toFixed(2);
  const key = `linen-${isLight ? 'L' : 'D'}-${opacity}`;
  const cached = TEXTURE_URI_CACHE.get(key);
  if (cached) return cached;

  const warpShadow = isLight ? 'rgba(54,44,32,0.085)' : 'rgba(12,10,8,0.16)';
  const weftHighlight = isLight ? 'rgba(255,252,246,0.14)' : 'rgba(245,238,226,0.085)';
  const slubMatrix = isLight
    ? '0 0 0 0 0.32  0 0 0 0 0.27  0 0 0 0 0.20  0 0 0 0.08 0'
    : '0 0 0 0 0.14  0 0 0 0 0.12  0 0 0 0 0.10  0 0 0 0.12 0';

  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320' viewBox='0 0 320 320'>` +
    `<defs>` +
    `<pattern id='lnp' width='24' height='24' patternUnits='userSpaceOnUse'>` +
    `<path d='M0 4 Q6 3 12 4 T24 4 M0 12 Q6 13 12 12 T24 12 M0 20 Q6 19 12 20 T24 20' fill='none' stroke='${warpShadow}' stroke-width='1.05'/>` +
    `<path d='M4 0 Q3 6 4 12 T4 24 M12 0 Q13 6 12 12 T12 24 M20 0 Q19 6 20 12 T20 24' fill='none' stroke='${weftHighlight}' stroke-width='1.0'/>` +
    `</pattern>` +
    `<filter id='lnw' x='-10' y='-10' width='340' height='340' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.024' numOctaves='2' seed='9' result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='4' xChannelSelector='R' yChannelSelector='G'/>` +
    `</filter>` +
    `<filter id='lns' x='0' y='0' width='320' height='320' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.02 0.08' numOctaves='3' seed='15'/>` +
    `<feColorMatrix type='matrix' values='${slubMatrix}'/>` +
    `</filter>` +
    `</defs>` +
    `<g opacity='${opacity}'>` +
    `<rect width='320' height='320' fill='url(#lnp)' filter='url(#lnw)'/>` +
    `<rect width='320' height='320' filter='url(#lns)'/>` +
    `</g>` +
    `</svg>`;

  const uri = encodeSvgDataUri(svg);
  TEXTURE_URI_CACHE.set(key, uri);
  return uri;
}

function getNewspaperTextureUri(isLight: boolean, factor: number): string {
  const opacity = Math.max(0.05, Math.min(1, factor)).toFixed(2);
  const key = `newspaper-${isLight ? 'L' : 'D'}-${opacity}`;
  const cached = TEXTURE_URI_CACHE.get(key);
  if (cached) return cached;

  const pulpMatrix = isLight
    ? '0 0 0 0 0.28  0 0 0 0 0.24  0 0 0 0 0.18  0 0 0 0.085 0'
    : '0 0 0 0 0.16  0 0 0 0 0.14  0 0 0 0 0.11  0 0 0 0.14 0';
  const fiberInk = isLight ? 'rgba(42,36,28,0.11)' : 'rgba(30,26,22,0.18)';
  const stippleDot = isLight ? 'rgba(36,32,26,0.08)' : 'rgba(26,22,18,0.15)';

  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='340' height='340' viewBox='0 0 340 340'>` +
    `<defs>` +
    `<pattern id='npi' width='18' height='18' patternUnits='userSpaceOnUse'>` +
    `<circle cx='4' cy='5' r='0.75' fill='${stippleDot}'/>` +
    `<circle cx='13' cy='12' r='0.65' fill='${stippleDot}'/>` +
    `</pattern>` +
    `<filter id='np' x='0' y='0' width='340' height='340' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.036' numOctaves='4' seed='5'/>` +
    `<feColorMatrix type='matrix' values='${pulpMatrix}'/>` +
    `</filter>` +
    `<filter id='nf' x='-10' y='-10' width='360' height='360' filterUnits='userSpaceOnUse'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.028' numOctaves='2' seed='17' result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='5' xChannelSelector='R' yChannelSelector='G'/>` +
    `</filter>` +
    `</defs>` +
    `<g opacity='${opacity}'>` +
    `<rect width='340' height='340' filter='url(#np)'/>` +
    `<rect width='340' height='340' fill='url(#npi)' filter='url(#nf)'/>` +
    `<g filter='url(#nf)' fill='none' stroke='${fiberInk}' stroke-width='0.75' stroke-linecap='round'>` +
    `<path d='M24 34 Q42 28 58 38'/>` +
    `<path d='M162 56 Q178 66 196 60'/>` +
    `<path d='M254 108 Q274 98 292 112'/>` +
    `<path d='M74 148 Q92 158 112 146'/>` +
    `<path d='M188 194 Q212 186 226 198'/>` +
    `<path d='M42 246 Q62 238 80 250'/>` +
    `<path d='M248 272 Q266 284 288 274'/>` +
    `<path d='M124 304 Q146 294 168 308'/>` +
    `</g>` +
    `</g>` +
    `</svg>`;

  const uri = encodeSvgDataUri(svg);
  TEXTURE_URI_CACHE.set(key, uri);
  return uri;
}

export function getSquareSurfaceStyle(
  theme: BoardThemeMeta,
  isLight: boolean,
  texture: BoardTextureId = 'none',
  intensity = 65,
  squareSeed = 0
): React.CSSProperties {
  const factor = Math.max(0, Math.min(100, intensity)) / 100;
  const baseGradient = isLight
    ? `linear-gradient(135deg, ${theme.lightAccent} 0%, ${theme.light} 100%)`
    : `linear-gradient(135deg, ${theme.dark} 0%, ${theme.darkAccent} 100%)`;

  if (texture === 'none' || factor === 0) {
    return { backgroundImage: baseGradient };
  }

  const seed = Number.isFinite(squareSeed) ? Math.abs(Math.trunc(squareSeed)) : 0;

  if (texture === 'wood') {
    const tileSize = 360;
    const offX = (seed * 73) % tileSize;
    const offY = (seed * 137) % tileSize;
    const woodUri = getWoodTextureUri(isLight, factor);
    const sheen = isLight
      ? `linear-gradient(155deg, rgba(255,248,236,${(0.08 * factor).toFixed(3)}) 0%, transparent 48%, rgba(40,22,8,${(0.08 * factor).toFixed(3)}) 100%)`
      : `linear-gradient(155deg, rgba(255,236,210,${(0.05 * factor).toFixed(3)}) 0%, transparent 46%, rgba(12,6,2,${(0.14 * factor).toFixed(3)}) 100%)`;
    return {
      backgroundImage: `${woodUri}, ${sheen}, ${baseGradient}`,
      backgroundSize: `${tileSize}px ${tileSize}px, 100% 100%, 100% 100%`,
      backgroundPosition: `${offX}px ${offY}px, 0px 0px, 0px 0px`,
      backgroundRepeat: 'repeat, no-repeat, no-repeat',
      boxShadow: `inset 0 1px 0 rgba(255,255,255,${(0.12 * factor).toFixed(3)}), inset 0 -1px 0 rgba(0,0,0,${(0.16 * factor).toFixed(3)})`,
    };
  }

  if (texture === 'marble') {
    const tileSize = 360;
    const offX = (seed * 73) % tileSize;
    const offY = (seed * 137) % tileSize;
    const marbleUri = getMarbleTextureUri(isLight, factor);
    const polish = isLight
      ? `linear-gradient(148deg, rgba(255,255,255,${(0.18 * factor).toFixed(3)}) 0%, transparent 46%, rgba(70,66,62,${(0.06 * factor).toFixed(3)}) 100%)`
      : `linear-gradient(148deg, rgba(255,255,255,${(0.09 * factor).toFixed(3)}) 0%, transparent 44%, rgba(0,0,0,${(0.14 * factor).toFixed(3)}) 100%)`;
    return {
      backgroundImage: `${marbleUri}, ${polish}, ${baseGradient}`,
      backgroundSize: `${tileSize}px ${tileSize}px, 100% 100%, 100% 100%`,
      backgroundPosition: `${offX}px ${offY}px, 0px 0px, 0px 0px`,
      backgroundRepeat: 'repeat, no-repeat, no-repeat',
      boxShadow: `inset 0 1px 1px rgba(255,255,255,${(0.18 * factor).toFixed(3)}), inset 0 -1px 1px rgba(0,0,0,${(0.14 * factor).toFixed(3)})`,
    };
  }

  if (texture === 'slate') {
    const tileSize = 340;
    const offX = (seed * 73) % tileSize;
    const offY = (seed * 137) % tileSize;
    const slateUri = getSlateTextureUri(isLight, factor);
    const sheen = isLight
      ? `linear-gradient(160deg, rgba(255,255,255,${(0.14 * factor).toFixed(3)}) 0%, transparent 46%, rgba(0,0,0,${(0.06 * factor).toFixed(3)}) 100%)`
      : `linear-gradient(160deg, rgba(255,255,255,${(0.07 * factor).toFixed(3)}) 0%, transparent 42%, rgba(0,0,0,${(0.14 * factor).toFixed(3)}) 100%)`;
    return {
      backgroundImage: `${slateUri}, ${sheen}, ${baseGradient}`,
      backgroundSize: `${tileSize}px ${tileSize}px, 100% 100%, 100% 100%`,
      backgroundPosition: `${offX}px ${offY}px, 0px 0px, 0px 0px`,
      backgroundRepeat: 'repeat, no-repeat, no-repeat',
      boxShadow: `inset 0 1px 0 rgba(255,255,255,${(0.08 * factor).toFixed(3)}), inset 0 -1px 0 rgba(0,0,0,${(0.14 * factor).toFixed(3)})`,
    };
  }

  if (texture === 'linen') {
    const tileSize = 320;
    const offX = (seed * 73) % tileSize;
    const offY = (seed * 137) % tileSize;
    const linenUri = getLinenTextureUri(isLight, factor);
    return {
      backgroundImage: `${linenUri}, ${baseGradient}`,
      backgroundSize: `${tileSize}px ${tileSize}px, 100% 100%`,
      backgroundPosition: `${offX}px ${offY}px, 0px 0px`,
      backgroundRepeat: 'repeat, no-repeat',
    };
  }

  if (texture === 'newspaper') {
    const tileSize = 340;
    const offX = (seed * 73) % tileSize;
    const offY = (seed * 137) % tileSize;
    const paperUri = getNewspaperTextureUri(isLight, factor);
    if (isLight) {
      return {
        backgroundImage: `${paperUri}, ${baseGradient}`,
        backgroundSize: `${tileSize}px ${tileSize}px, 100% 100%`,
        backgroundPosition: `${offX}px ${offY}px, 0px 0px`,
        backgroundRepeat: 'repeat, no-repeat',
      };
    }
    const hatch = `repeating-linear-gradient(-45deg, rgba(16,16,16,${(0.68 * factor).toFixed(3)}) 0px, rgba(16,16,16,${(0.68 * factor).toFixed(3)}) 1.5px, transparent 1.5px, transparent 5px)`;
    return {
      backgroundImage: `${paperUri}, ${hatch}, ${baseGradient}`,
      backgroundSize: `${tileSize}px ${tileSize}px, auto, 100% 100%`,
      backgroundPosition: `${offX}px ${offY}px, 0px 0px, 0px 0px`,
      backgroundRepeat: 'repeat, repeat, no-repeat',
    };
  }

  return { backgroundImage: baseGradient };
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
