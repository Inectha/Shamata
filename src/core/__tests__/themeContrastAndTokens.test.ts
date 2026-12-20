import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getInlineFallbackLogoSvg, WARM_ATELIER_PRINT_CSS } from '../pdfPrintTheme';
import {
  applyCustomThemeCssVars,
  DEFAULT_CUSTOM_THEME,
  getWcagContrastRatio,
  UI_THEMES,
  validateAndClampAccent,
} from '../themePresets';

const ROOT_SRC = path.resolve(__dirname, '..', '..');

const EIGHT_THEME_SELECTORS = [
  ':root {',
  'html[data-theme="light"] {',
  'html[data-theme="dark"][data-tone="cool"] {',
  'html[data-theme="light"][data-tone="cool"] {',
  'html[data-theme="dark"][data-tone="forest"] {',
  'html[data-theme="dark"][data-tone="burgundy"] {',
  'html[data-theme="dark"][data-tone="oled"] {',
  'html[data-theme="light"][data-tone="sage"] {',
] as const;

const STATUS_KINDS = ['info', 'success', 'warning', 'danger'] as const;

function extractCssVarHex(block: string, varName: string): string {
  const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = block.match(new RegExp(`${escaped}:\\s*(#[0-9a-fA-F]{3,6})\\s*;`));
  expect(m, `Expected ${varName} hex in CSS block`).not.toBeNull();
  return m![1];
}

describe('P0/P1 Design Tokens, WCAG Contrast, Reduced Motion & Brand Polish', () => {
  it('defines all 12 --sh-status-* tokens across all 8 theme blocks with >= 4.5:1 WCAG AA contrast and zero --shamata-accent inside those blocks', () => {
    const indexCss = fs.readFileSync(path.join(ROOT_SRC, 'index.css'), 'utf8');

    for (const selector of EIGHT_THEME_SELECTORS) {
      const start = indexCss.indexOf(selector);
      expect(start, `Missing theme selector ${selector}`).toBeGreaterThan(-1);
      const end = indexCss.indexOf('}', start);
      const block = indexCss.slice(start, end + 1);

      expect(block).not.toContain('--shamata-accent');

      const panelHex = extractCssVarHex(block, '--sh-bg-panel');
      const elevatedHex = extractCssVarHex(block, '--sh-bg-elevated');
      const accentTextHex = extractCssVarHex(block, '--sh-accent-text');

      expect(
        getWcagContrastRatio(accentTextHex, panelHex),
        `${selector} --sh-accent-text on --sh-bg-panel`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        getWcagContrastRatio(accentTextHex, elevatedHex),
        `${selector} --sh-accent-text on --sh-bg-elevated`
      ).toBeGreaterThanOrEqual(4.5);

      for (const kind of STATUS_KINDS) {
        const fgHex = extractCssVarHex(block, `--sh-status-${kind}`);
        const bgHex = extractCssVarHex(block, `--sh-status-${kind}-bg`);
        const borderHex = extractCssVarHex(block, `--sh-status-${kind}-border`);

        expect(borderHex).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(
          getWcagContrastRatio(fgHex, bgHex),
          `${selector} --sh-status-${kind} on --sh-status-${kind}-bg`
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          getWcagContrastRatio(fgHex, panelHex),
          `${selector} --sh-status-${kind} on --sh-bg-panel`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('defines global prefers-reduced-motion: reduce and migrates base chrome/scrollbars/.dockview-theme-shamata off raw hexes', () => {
    const indexCss = fs.readFileSync(path.join(ROOT_SRC, 'index.css'), 'utf8');

    // Reduced motion rule
    const rmStart = indexCss.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(rmStart).toBeGreaterThan(-1);
    const rmBlock = indexCss.slice(rmStart);
    expect(rmBlock).toContain('transition-duration: 0.01ms !important');
    expect(rmBlock).toContain('animation-duration: 0.01ms !important');
    expect(rmBlock).toContain('animation-iteration-count: 1 !important');
    expect(rmBlock).toContain('.animate-pulse');
    expect(rmBlock).toContain('.animate-bounce');

    // Base chrome html/body/#root + scrollbars + base .dockview-theme-shamata (before Light Studio theme section)
    const lightSectionStart = indexCss.indexOf('Light Studio Theme');
    expect(lightSectionStart).toBeGreaterThan(0);
    const baseChromeSection = indexCss.slice(0, lightSectionStart);

    // Strip the :root token definition block itself when checking base chrome rules
    const rootStart = baseChromeSection.indexOf(':root {');
    const rootEnd = baseChromeSection.indexOf('}', rootStart);
    const baseRulesAfterRoot = baseChromeSection.slice(rootEnd + 1);

    for (const rawHex of ['#141312', '#181715', '#1E1D1B', '#332F2B', '#ECE7DF']) {
      expect(baseRulesAfterRoot).not.toContain(rawHex);
    }
    expect(baseRulesAfterRoot).toContain('background-color: var(--sh-bg-app)');
    expect(baseRulesAfterRoot).toContain('color: var(--sh-text-primary)');
    expect(baseRulesAfterRoot).toContain('background: var(--sh-bg-surface)');
    expect(baseRulesAfterRoot).toContain('background: var(--sh-border-strong)');
    expect(baseRulesAfterRoot).toContain('--dv-background-color: var(--sh-bg-app)');
    expect(baseRulesAfterRoot).toContain('--dv-group-view-background-color: var(--sh-bg-panel)');

    // Custom accent CSS variable cascade rule
    expect(indexCss).toContain('html[data-theme][data-tone][data-custom-accent="true"]');
    expect(indexCss).toContain('--sh-accent-text:');
  });

  it('computes WCAG contrast ratios and clamps low-contrast custom accents to >= 4.5:1 across all 8 UI themes', () => {
    expect(getWcagContrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 1);
    expect(getWcagContrastRatio('#181715', '#181715')).toBeCloseTo(1, 5);

    // Antique gold on Light theme is low contrast (~2.3:1) and must clamp darker to >= 4.5:1
    const goldOnLight = validateAndClampAccent('#C99A5B', 'light');
    expect(goldOnLight.isLowContrast).toBe(true);
    expect(goldOnLight.clamped).toBe(true);
    expect(goldOnLight.contrastOnPanel).toBeLessThan(4.5);
    expect(getWcagContrastRatio(goldOnLight.safeTextHex, '#F7F3EC')).toBeGreaterThanOrEqual(4.5);
    expect(getWcagContrastRatio(goldOnLight.safeTextHex, '#FAF7F1')).toBeGreaterThanOrEqual(4.5);

    // Very dark color on Dark theme must clamp lighter to >= 4.5:1
    const darkOnDark = validateAndClampAccent('#231F1C', 'dark');
    expect(darkOnDark.isLowContrast).toBe(true);
    expect(darkOnDark.clamped).toBe(true);
    expect(getWcagContrastRatio(darkOnDark.safeTextHex, '#181715')).toBeGreaterThanOrEqual(4.5);
    expect(getWcagContrastRatio(darkOnDark.safeTextHex, '#1E1D1B')).toBeGreaterThanOrEqual(4.5);

    // High-contrast gold on dark stays unclamped
    const goldOnDark = validateAndClampAccent('#C99A5B', 'dark');
    expect(goldOnDark.isLowContrast).toBe(false);
    expect(goldOnDark.clamped).toBe(false);
    expect(goldOnDark.safeTextHex).toBe('#C99A5B');

    // Every extreme edge color clamps safely across all 8 themes
    for (const meta of UI_THEMES) {
      for (const edgeHex of ['#000000', '#FFFFFF', '#808080', '#C99A5B', '#777777']) {
        const res = validateAndClampAccent(edgeHex, meta.id);
        const refPanel = meta.isLight ? '#F7F3EC' : '#181715';
        expect(getWcagContrastRatio(res.safeTextHex, refPanel)).toBeGreaterThanOrEqual(4.5);
        expect(getWcagContrastRatio(res.safeTextHex, meta.swatches[1])).toBeGreaterThanOrEqual(4.5);
        expect(res.contrastOnFill).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('sets --sh-accent-text via applyCustomThemeCssVars when custom accent is active and clears it when disabled', () => {
    const props = new Map<string, string>();
    const attrs = new Map<string, string>();
    const prevDoc = (globalThis as { document?: unknown }).document;
    (globalThis as { document: unknown }).document = {
      documentElement: {
        style: {
          setProperty: (k: string, v: string) => props.set(k, v),
          removeProperty: (k: string) => props.delete(k),
        },
        setAttribute: (k: string, v: string) => attrs.set(k, v),
        removeAttribute: (k: string) => attrs.delete(k),
      },
    };
    try {
      applyCustomThemeCssVars(
        { ...DEFAULT_CUSTOM_THEME, accentColor: '#C99A5B', useCustomAccent: true },
        'light'
      );
      expect(attrs.get('data-custom-accent')).toBe('true');
      expect(props.get('--shamata-accent')).toBe('#C99A5B');
      const safeText = props.get('--sh-accent-text');
      expect(safeText).toBeDefined();
      expect(getWcagContrastRatio(safeText!, '#F7F3EC')).toBeGreaterThanOrEqual(4.5);

      applyCustomThemeCssVars(
        { ...DEFAULT_CUSTOM_THEME, useCustomAccent: false },
        'light'
      );
      expect(attrs.has('data-custom-accent')).toBe(false);
      expect(props.has('--shamata-accent')).toBe(false);
      expect(props.has('--sh-accent-text')).toBe(false);
    } finally {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  });

  it('renders unified rx="12" squircle in pdfPrintTheme, contrast warning in ThemeStudioModal, and Shamata-NNUE badge in EngineManagerModal', () => {
    const svg = getInlineFallbackLogoSvg(44);
    expect(svg).toContain('rx="12"');
    expect(svg).not.toContain('rx="8"');
    expect(WARM_ATELIER_PRINT_CSS).toContain('border-radius: 12px;');

    const themeStudioSrc = fs.readFileSync(
      path.join(ROOT_SRC, 'components', 'ThemeStudioModal.tsx'),
      'utf8'
    );
    expect(themeStudioSrc).toContain('validateAndClampAccent');
    expect(themeStudioSrc).toContain('custom-accent-contrast-warning');
    expect(themeStudioSrc).toContain('--sh-status-warning');

    const engineMgrSrc = fs.readFileSync(
      path.join(ROOT_SRC, 'components', 'EngineManagerModal.tsx'),
      'utf8'
    );
    expect(engineMgrSrc).toContain('bundled-shamata-badge');
    expect(engineMgrSrc).toContain('shamata-nnue-net-pill');
    expect(engineMgrSrc).toContain('Shamata-NNUE');
    expect(engineMgrSrc).toContain('gen11_c768.nnue');
  });

  it('harmonizes all legacy warm-gold/amber accent classes across non-warm themes and custom accents without dead data-tone="light" selectors', () => {
    const indexCss = fs.readFileSync(path.join(ROOT_SRC, 'index.css'), 'utf8');
    const lightCss = fs.readFileSync(path.join(ROOT_SRC, 'lightTheme.css'), 'utf8');

    expect(indexCss).toContain('--sh-accent:');
    expect(indexCss).not.toContain('data-tone="light"');

    const harmonizedSelectors = [
      '.text-\\[\\#E6BC82\\]',
      '.text-\\[\\#E8BE82\\]',
      '.text-\\[\\#E8BC81\\]',
      '.text-\\[\\#EBC48D\\]',
      '.text-\\[\\#EED8B8\\]',
      '.ring-\\[\\#C99A5B\\]\\/35',
      '.ring-\\[\\#C99A5B\\]\\/45',
      '.ring-\\[\\#C99A5B\\]\\/50',
      '.ring-\\[\\#C99A5B\\]\\/60',
      '.bg-\\[\\#C99A5B\\]\\/20',
      '.bg-\\[\\#C99A5B\\]\\/50',
      '.border-\\[\\#C99A5B\\]\\/45',
      '.focus\\:border-\\[\\#C99A5B\\]:focus',
      '.hover\\:border-\\[\\#C99A5B\\]:hover',
    ];

    for (const sel of harmonizedSelectors) {
      expect(
        indexCss,
        `Missing non-warm accent harmonization for ${sel}`
      ).toContain(`html[data-theme][data-tone]:not([data-tone="warm"]) ${sel}`);
      expect(
        indexCss,
        `Missing custom-accent harmonization for ${sel}`
      ).toContain(`html[data-theme][data-tone][data-custom-accent="true"] ${sel}`);
    }

    // Semantic warning text (#F0C886) must never be hijacked by theme accent overrides
    expect(indexCss).not.toContain('.text-\\[\\#F0C886\\]');

    // Warm Light text & ring parity
    expect(lightCss).toContain('html[data-theme="light"] .text-\\[\\#E8BE82\\]');
  });
});
