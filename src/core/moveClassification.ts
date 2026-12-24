import type { LanguageId } from '../types/chess';

export type MoveClassificationId =
  | 'book'
  | 'best'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'brilliant';

export type ClassificationShape =
  | 'circle'
  | 'rounded-square'
  | 'triangle'
  | 'octagon'
  | 'diamond';

export interface MoveClassificationMeta {
  id: MoveClassificationId;
  glyph: string;
  shape: ClassificationShape;
  darkColor: string;
  lightColor: string;
  darkGlyphOnLight: boolean;
  labelEn: string;
  labelNl: string;
}

export const CLASSIFICATION_META: Record<MoveClassificationId, MoveClassificationMeta> = {
  blunder: {
    id: 'blunder',
    glyph: '??',
    shape: 'octagon',
    darkColor: '#C85A53',
    lightColor: '#9C2D26',
    darkGlyphOnLight: false,
    labelEn: 'Blunder',
    labelNl: 'Blunder',
  },
  mistake: {
    id: 'mistake',
    glyph: '?',
    shape: 'triangle',
    darkColor: '#D27D56',
    lightColor: '#9A4319',
    darkGlyphOnLight: false,
    labelEn: 'Mistake',
    labelNl: 'Fout',
  },
  inaccuracy: {
    id: 'inaccuracy',
    glyph: '?!',
    shape: 'rounded-square',
    darkColor: '#D4A253',
    lightColor: '#7A5008',
    darkGlyphOnLight: true,
    labelEn: 'Inaccuracy',
    labelNl: 'Onnauwkeurigheid',
  },
  book: {
    id: 'book',
    glyph: 'B',
    shape: 'circle',
    darkColor: '#8B9A8B',
    lightColor: '#3F523F',
    darkGlyphOnLight: false,
    labelEn: 'Book',
    labelNl: 'Boek',
  },
  best: {
    id: 'best',
    glyph: '★',
    shape: 'circle',
    darkColor: '#78A989',
    lightColor: '#245E3B',
    darkGlyphOnLight: false,
    labelEn: 'Best',
    labelNl: 'Beste',
  },
  good: {
    id: 'good',
    glyph: '✓',
    shape: 'circle',
    darkColor: '#9A938A',
    lightColor: '#4E4841',
    darkGlyphOnLight: false,
    labelEn: 'Good',
    labelNl: 'Goed',
  },
  brilliant: {
    id: 'brilliant',
    glyph: '!!',
    shape: 'diamond',
    darkColor: '#5EC2B7',
    lightColor: '#156159',
    darkGlyphOnLight: true,
    labelEn: 'Brilliant',
    labelNl: 'Briljant',
  },
};

export function getClassificationMeta(cls: string): MoveClassificationMeta | undefined {
  return (CLASSIFICATION_META as Partial<Record<string, MoveClassificationMeta>>)[cls];
}

export function getClassificationColor(cls: string, isLight = false): string | undefined {
  const meta = getClassificationMeta(cls);
  if (!meta) return undefined;
  return isLight ? meta.lightColor : meta.darkColor;
}

export function getClassificationLabel(cls: string, lang: LanguageId): string {
  const meta = getClassificationMeta(cls);
  if (!meta) return cls;
  return lang === 'nl' ? meta.labelNl : meta.labelEn;
}

export function resolveMoveClassificationFromNode(
  classification?: string,
  nags?: number[]
): MoveClassificationId | undefined {
  if (classification && getClassificationMeta(classification)) {
    return classification as MoveClassificationId;
  }
  if (!nags || nags.length === 0) return undefined;
  if (nags.includes(4)) return 'blunder';
  if (nags.includes(2)) return 'mistake';
  if (nags.includes(6)) return 'inaccuracy';
  if (nags.includes(3)) return 'brilliant';
  if (nags.includes(1)) return 'best';
  return undefined;
}
