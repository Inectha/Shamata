import React, { useMemo } from 'react';
import stauntyRaw from '../../node_modules/cm-chessboard/assets/pieces/staunty.svg?raw';
import standardRaw from '../../node_modules/cm-chessboard/assets/pieces/standard.svg?raw';
import type {
  BoardTextureId,
  BoardThemeId,
  CustomThemeConfig,
  PieceColor,
  PieceRole,
  PieceSetId,
} from '../types/chess';

export const DEFAULT_CUSTOM_THEME: CustomThemeConfig = {
  lightSquare: '#E6ECF2',
  darkSquare: '#4D6A88',
  borderColor: '#253545',
  highlightColor: '#5EC2B7',
  whitePieceTop: '#FFFFFF',
  whitePieceBottom: '#D6E2EE',
  blackPieceTop: '#335375',
  blackPieceBottom: '#16283C',
  accentColor: '#C99A5B',
  texture: 'none',
};

export const BOARD_TEXTURES: Array<{ id: BoardTextureId; name: string; nameNl: string }> = [
  { id: 'none', name: 'Smooth Satin', nameNl: 'Glad Satijn' },
  { id: 'wood', name: 'Woodgrain & Relief', nameNl: 'Houtnerf & Reliëf' },
  { id: 'marble', name: 'Polished Marble', nameNl: 'Gepolijst Marmer' },
  { id: 'newspaper', name: 'Newspaper Hatching', nameNl: 'Krant (Schuine Strepen)' },
];

export function applyCustomThemeCssVars(cfg: CustomThemeConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--shamata-custom-light', cfg.lightSquare);
  root.style.setProperty('--shamata-custom-dark', cfg.darkSquare);
  root.style.setProperty('--shamata-custom-border', cfg.borderColor);
  root.style.setProperty('--shamata-custom-last', `${cfg.highlightColor}6e`);
  root.style.setProperty('--shamata-accent', cfg.accentColor);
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
    subtitle: 'Warm ivory & polished ebony with subtle 3D shading',
    subtitleNl: 'Warm ivoor & gepolijst ebbenhout met 3D-reliëf',
  },
  {
    id: 'staunty',
    name: 'Staunty Studio',
    nameNl: 'Staunty Studio',
    subtitle: 'Sculpted Staunton silhouette in cool porcelain & slate',
    subtitleNl: 'Verfijnde Staunton-sculptuur in koel porselein & leisteen',
  },
  {
    id: 'tournament',
    name: 'Classic Parchment',
    nameNl: 'Klassiek Perkament',
    subtitle: 'Crisp tournament linework in warm archival tones',
    subtitleNl: 'Heldere toernooilijnvoering in warme boekkleuren',
  },
  {
    id: 'royal_wood',
    name: 'Boxwood & Rosewood',
    nameNl: 'Beuken & Palissander',
    subtitle: 'Handcrafted golden boxwood & deep reddish rosewood',
    subtitleNl: 'Klassiek gouden beuken & rijk roodbruin palissander',
  },
  {
    id: 'custom_tint',
    name: 'Custom Colors',
    nameNl: 'Eigen Kleuren',
    subtitle: 'Your personalized piece fill & finish from Theme Studio',
    subtitleNl: 'Jouw eigen gekozen stukkenkleuren uit Thema Studio',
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

export function getSquareSurfaceStyle(
  theme: BoardThemeMeta,
  isLight: boolean,
  texture: BoardTextureId = 'none'
): React.CSSProperties {
  const effectiveTexture = theme.defaultTexture ?? texture;
  const baseGradient = isLight
    ? `linear-gradient(135deg, ${theme.lightAccent} 0%, ${theme.light} 100%)`
    : `linear-gradient(135deg, ${theme.dark} 0%, ${theme.darkAccent} 100%)`;

  if (effectiveTexture === 'newspaper') {
    if (isLight) {
      return {
        background: `repeating-linear-gradient(0deg, rgba(0,0,0,0.022) 0px, rgba(0,0,0,0.022) 1px, transparent 1px, transparent 4px), ${baseGradient}`,
      };
    }
    return {
      background: `repeating-linear-gradient(-45deg, rgba(18,18,18,0.58) 0px, rgba(18,18,18,0.58) 1.5px, transparent 1.5px, transparent 5px), ${baseGradient}`,
    };
  }

  if (effectiveTexture === 'wood') {
    const grain = isLight
      ? 'repeating-linear-gradient(8deg, rgba(95,62,32,0.055) 0px, rgba(95,62,32,0.055) 2px, transparent 2px, transparent 7px, rgba(95,62,32,0.03) 7px, rgba(95,62,32,0.03) 11px, transparent 11px, transparent 17px)'
      : 'repeating-linear-gradient(8deg, rgba(22,12,4,0.14) 0px, rgba(22,12,4,0.14) 2px, transparent 2px, transparent 7px, rgba(255,235,205,0.045) 7px, rgba(255,235,205,0.045) 10px, transparent 10px, transparent 16px)';
    return {
      background: `${grain}, ${baseGradient}`,
      boxShadow:
        'inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -1px 0 rgba(0,0,0,0.18)',
    };
  }

  if (effectiveTexture === 'marble') {
    const veins = isLight
      ? 'linear-gradient(118deg, transparent 12%, rgba(90,95,105,0.09) 18%, transparent 21%, rgba(255,255,255,0.32) 44%, transparent 48%, rgba(80,85,95,0.07) 68%, transparent 72%)'
      : 'linear-gradient(118deg, transparent 14%, rgba(255,255,255,0.14) 19%, transparent 23%, rgba(0,0,0,0.14) 46%, transparent 50%, rgba(255,255,255,0.10) 74%, transparent 78%)';
    return {
      background: `${veins}, ${baseGradient}`,
      boxShadow:
        'inset 0 1px 1px rgba(255,255,255,0.18), inset 0 -1px 1px rgba(0,0,0,0.16)',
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
    coordOnLight: '#4A4036',
    coordOnDark: '#EFE8DC',
    lastMoveLight: 'var(--shamata-custom-last, rgba(201, 154, 91, 0.42))',
    lastMoveDark: 'var(--shamata-custom-last, rgba(201, 154, 91, 0.48))',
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
        // Clone and strip duplicate element IDs inside so multiple pieces on screen never collide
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
  blackGradId: string
): string {
  if (color === 'w') {
    return groupMarkup
      .replace(/#f0f0f0/gi, `url(#${whiteGradId})`)
      .replace(/#1e1e1e/gi, '#27211C')
      .replace(/#ffffff/gi, '#FFFDF7');
  }
  return groupMarkup
    .replace(/#5f5955/gi, `url(#${blackGradId})`)
    .replace(/#010101/gi, '#120F0D');
}

function applyAtelierFinish(groupMarkup: string, color: PieceColor): string {
  return applyFinishWithIds(groupMarkup, color, 'shamata-ivory-grad', 'shamata-ebony-grad');
}

function applyTournamentWarmFinish(groupMarkup: string, color: PieceColor): string {
  if (color === 'w') {
    return groupMarkup
      .replace(/#FFFFFF/gi, 'url(#shamata-parchment-grad)')
      .replace(/#000000/gi, '#25201C');
  }
  return groupMarkup
    .replace(/fill="#000000"/gi, 'fill="url(#shamata-darkwood-grad)"')
    .replace(/stroke="#000000"/gi, 'stroke="#151210"')
    .replace(/#FFFFFF/gi, '#D5CAB8');
}

let cachedSets: Record<PieceSetId, ExtractedGroups> | null = null;

function getPieceMarkupTable(): Record<PieceSetId, ExtractedGroups> {
  if (cachedSets) return cachedSets;

  const stauntyGroups = extractPieceGroups(stauntyRaw);
  const standardGroups = extractPieceGroups(standardRaw);

  const atelierGroups: ExtractedGroups = {};
  const tournamentGroups: ExtractedGroups = {};
  const royalWoodGroups: ExtractedGroups = {};
  const customTintGroups: ExtractedGroups = {};

  for (const [key, html] of Object.entries(stauntyGroups)) {
    const color: PieceColor = key.startsWith('w') ? 'w' : 'b';
    atelierGroups[key] = applyAtelierFinish(html, color);
    royalWoodGroups[key] = applyFinishWithIds(
      html,
      color,
      'shamata-royal-w-grad',
      'shamata-royal-b-grad'
    );
    customTintGroups[key] = applyFinishWithIds(
      html,
      color,
      'shamata-custom-w-grad',
      'shamata-custom-b-grad'
    );
  }

  for (const [key, html] of Object.entries(standardGroups)) {
    const color: PieceColor = key.startsWith('w') ? 'w' : 'b';
    tournamentGroups[key] = applyTournamentWarmFinish(html, color);
  }

  cachedSets = {
    atelier: atelierGroups,
    staunty: stauntyGroups,
    tournament: tournamentGroups,
    royal_wood: royalWoodGroups,
    custom_tint: customTintGroups,
  };
  return cachedSets;
}

/**
 * Shared SVG gradient definitions mounted once in the app root so all piece instances reference warm ivory, ebony, wood, & custom materials.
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
}

export const ChessPieceSvg: React.FC<ChessPieceSvgProps> = React.memo(
  ({ color, role, set, className = '', elevated = false }) => {
    const key = `${color}${ROLE_CHAR_MAP[role]}`;
    const markup = useMemo(() => {
      const table = getPieceMarkupTable();
      return table[set]?.[key] ?? table.atelier[key] ?? '';
    }, [set, key]);

    return (
      <svg
        viewBox="0 0 40 40"
        className={`select-none pointer-events-none ${className}`}
        style={{
          filter: elevated
            ? 'drop-shadow(0 10px 12px rgba(10, 8, 6, 0.58))'
            : 'drop-shadow(0 2.5px 2.5px rgba(14, 11, 8, 0.38))',
        }}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    );
  }
);
