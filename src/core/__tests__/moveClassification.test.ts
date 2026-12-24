import { describe, expect, it } from 'vitest';
import {
  CLASSIFICATION_META,
  getClassificationColor,
  getClassificationLabel,
  resolveMoveClassificationFromNode,
  type MoveClassificationId,
} from '../moveClassification';
import { getWcagContrastRatio } from '../themePresets';

describe('CLASSIFICATION_META shared tokens & Light-theme WCAG contrast', () => {
  const expectedIds: MoveClassificationId[] = [
    'book',
    'best',
    'good',
    'inaccuracy',
    'mistake',
    'blunder',
    'brilliant',
  ];

  it('defines complete metadata for all classification ids with distinct glyphs', () => {
    expect(Object.keys(CLASSIFICATION_META).sort()).toEqual([...expectedIds].sort());
    const glyphs = expectedIds.map((id) => CLASSIFICATION_META[id].glyph);
    expect(new Set(glyphs).size).toBe(expectedIds.length);
  });

  it('guarantees >= 4.5:1 WCAG contrast on both #FFFFFF and #ECEAE6 for lightColor tokens', () => {
    for (const id of expectedIds) {
      const meta = CLASSIFICATION_META[id];
      expect(meta.darkColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(meta.lightColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(
        getWcagContrastRatio(meta.lightColor, '#FFFFFF'),
        `${id} lightColor ${meta.lightColor} vs #FFFFFF`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        getWcagContrastRatio(meta.lightColor, '#ECEAE6'),
        `${id} lightColor ${meta.lightColor} vs #ECEAE6`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('uses distinct colorblind-safe shapes for mistake/inaccuracy/blunder/brilliant', () => {
    const coreIds: MoveClassificationId[] = ['inaccuracy', 'mistake', 'blunder', 'brilliant'];
    const shapes = coreIds.map((id) => CLASSIFICATION_META[id].shape);
    expect(new Set(shapes).size).toBe(coreIds.length);
  });

  it('returns localized labels and theme-aware colors via helpers', () => {
    expect(getClassificationColor('inaccuracy', false)).toBe('#D4A253');
    expect(getClassificationColor('inaccuracy', true)).toBe('#7A5008');
    expect(getClassificationColor('unknown')).toBeUndefined();
    expect(getClassificationLabel('inaccuracy', 'en')).toBe('Inaccuracy');
    expect(getClassificationLabel('inaccuracy', 'nl')).toBe('Onnauwkeurigheid');
    expect(getClassificationLabel('mistake', 'nl')).toBe('Fout');
  });

  it('resolves classification with NAG fallback in priority order', () => {
    expect(resolveMoveClassificationFromNode('mistake', [4])).toBe('mistake');
    expect(resolveMoveClassificationFromNode(undefined, [4])).toBe('blunder');
    expect(resolveMoveClassificationFromNode(undefined, [2])).toBe('mistake');
    expect(resolveMoveClassificationFromNode(undefined, [6])).toBe('inaccuracy');
    expect(resolveMoveClassificationFromNode(undefined, [3])).toBe('brilliant');
    expect(resolveMoveClassificationFromNode(undefined, [1])).toBe('best');
    expect(resolveMoveClassificationFromNode(undefined, [1, 4])).toBe('blunder');
    expect(resolveMoveClassificationFromNode(undefined, [])).toBeUndefined();
    expect(resolveMoveClassificationFromNode(undefined, [14])).toBeUndefined();
  });
});
