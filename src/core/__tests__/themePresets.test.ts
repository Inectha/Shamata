import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CUSTOM_THEME,
  exportThemeProfileJson,
  getContrastCoordColor,
  getUiThemeMeta,
  hexToRgba,
  normalizeHex,
  parseImportedThemeProfile,
  sanitizeCustomTheme,
  STUDIO_BUNDLES,
  UI_THEMES,
  VALID_BOARD_THEMES,
  VALID_PIECE_SETS,
  VALID_UI_THEMES,
} from '../themePresets';

describe('themePresets', () => {
  it('normalizes 3-digit and 6-digit hex colors safely', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('#1f2e3d')).toBe('#1F2E3D');
    expect(normalizeHex('invalid', '#C99A5B')).toBe('#C99A5B');
    expect(normalizeHex(undefined, '#112233')).toBe('#112233');
  });

  it('converts hex to rgba with clamped alpha', () => {
    expect(hexToRgba('#FFFFFF', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
    expect(hexToRgba('#000', 2)).toBe('rgba(0, 0, 0, 1)');
    expect(hexToRgba('bad', -1)).toBe('rgba(201, 154, 91, 0)');
  });

  it('computes high-contrast coordinate colors from square luminance', () => {
    expect(getContrastCoordColor('#F5F2EB')).toBe('#26211C');
    expect(getContrastCoordColor('#1E1B18')).toBe('#F3EDE2');
    expect(getContrastCoordColor('#769656')).toBe('#F3EDE2');
  });

  it('sanitizes custom theme config and clamps numeric ranges', () => {
    const cleaned = sanitizeCustomTheme({
      lightSquare: '#fff',
      pieceScale: 200,
      textureIntensity: -10,
      frameStyle: 'gold',
      coordsPlacement: 'outside',
    });
    expect(cleaned.lightSquare).toBe('#FFFFFF');
    expect(cleaned.pieceScale).toBe(98);
    expect(cleaned.textureIntensity).toBe(0);
    expect(cleaned.frameStyle).toBe('gold');
    expect(cleaned.coordsPlacement).toBe('outside');
  });

  it('round-trips exported theme profiles and rejects invalid JSON', () => {
    const json = exportThemeProfileJson({
      name: 'My Grandmaster Setup',
      uiTheme: 'dark_forest',
      boardTheme: 'emerald',
      pieceSet: 'obsidian_gold',
      customTheme: {
        ...DEFAULT_CUSTOM_THEME,
        accentColor: '#70B289',
        useCustomAccent: true,
        frameStyle: 'gold',
      },
    });
    const parsed = parseImportedThemeProfile(json);
    expect(parsed).not.toBeNull();
    expect(parsed?.name).toBe('My Grandmaster Setup');
    expect(parsed?.uiTheme).toBe('dark_forest');
    expect(parsed?.pieceSet).toBe('obsidian_gold');
    expect(parsed?.customTheme.useCustomAccent).toBe(true);
    expect(parsed?.customTheme.frameStyle).toBe('gold');

    expect(parseImportedThemeProfile('not json')).toBeNull();
    expect(
      parseImportedThemeProfile(
        JSON.stringify({ uiTheme: 'unknown', boardTheme: 'walnut', pieceSet: 'atelier' })
      )
    ).toBeNull();
  });

  it('keeps all UI themes and studio bundles valid', () => {
    expect(UI_THEMES.length).toBeGreaterThanOrEqual(8);
    for (const ut of UI_THEMES) {
      expect(getUiThemeMeta(ut.id).id).toBe(ut.id);
    }
    for (const b of STUDIO_BUNDLES) {
      expect(VALID_UI_THEMES.has(b.uiTheme)).toBe(true);
      expect(VALID_BOARD_THEMES.has(b.boardTheme)).toBe(true);
      expect(VALID_PIECE_SETS.has(b.pieceSet)).toBe(true);
    }
  });
});
