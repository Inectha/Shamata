import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n';
import { STORAGE_KEYS } from '../storageKeys';

const SRC_ROOT = path.resolve(__dirname, '..', '..');

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(SRC_ROOT, relPath), 'utf8');
}

/**
 * Mirrors the structural validation gate in App.tsx `restoreCustomLayoutOnApi`.
 */
function validateCustomLayoutEnvelope(
  raw: string | null,
  expectedVersion = 3
): { ok: true; layout: Record<string, unknown> } | { ok: false; reason: string } {
  if (!raw) return { ok: false, reason: 'empty' };
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; layout?: unknown } | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !('version' in parsed) ||
      parsed.version !== expectedVersion ||
      !parsed.layout ||
      typeof parsed.layout !== 'object' ||
      !('grid' in parsed.layout)
    ) {
      return { ok: false, reason: 'schema-mismatch' };
    }
    return { ok: true, layout: parsed.layout as Record<string, unknown> };
  } catch {
    return { ok: false, reason: 'json-parse-error' };
  }
}

describe('Workspace Tabs, Menus & MoveTree Ergonomics Contracts', () => {
  it('enforces CUSTOM_LAYOUT_SCHEMA_VERSION = 3 and rejects v1, v2, corrupt, and grid-less payloads', () => {
    const appSrc = readSrc('App.tsx');
    expect(appSrc).toContain('const CUSTOM_LAYOUT_SCHEMA_VERSION = 3;');
    expect(appSrc).toContain("if (!api.getPanel('board') || !api.getPanel('tree'))");
    expect(appSrc).toContain('role="dialog"');
    expect(STORAGE_KEYS.CUSTOM_LAYOUT).toBe('shamata.customLayout.v1');

    expect(validateCustomLayoutEnvelope(null).ok).toBe(false);
    expect(validateCustomLayoutEnvelope('{bad json').ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 1, layout: { grid: {} } })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 2, layout: { broken: true } })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 2, layout: { grid: {}, panels: {} } })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 3, layout: null })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 3, layout: { panels: {} } })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 3, layout: { grid: {}, panels: {} } })).ok).toBe(true);
  });

  it('registers coreTab with hideClose, concise panel titles, and non-MoveTree-blocking handleOpenPanel anchors in App.tsx', () => {
    const appSrc = readSrc('App.tsx');

    // coreTab hides close button on permanent preset panels
    expect(appSrc).toContain('<DockviewDefaultTab {...props} hideClose />');
    expect(appSrc).toContain('tabComponents={DOCK_TAB_COMPONENTS}');

    // On-demand panels stay closable (no coreTab) while core panels use coreTab
    expect(appSrc).toContain("panelId === 'horizon'");
    expect(appSrc).toContain("panelId === 'database'");
    expect(appSrc).toContain("panelId === 'opponentPrep'");
    expect(appSrc).toContain("panelId === 'repertoire'");
    expect(appSrc).toContain("panelId === 'engineMatch'");
    expect(appSrc).toContain("...(isOnDemandClosable ? {} : { tabComponent: 'coreTab' })");

    // handleOpenPanel prefers center workbench candidates over MoveTree
    const openPanelBlock = appSrc.match(/const handleOpenPanel = useCallback\([\s\S]*?\}, \[\]\);/)?.[0];
    expect(openPanelBlock).toBeDefined();
    expect(openPanelBlock).toContain("api.getPanel('preparation')");
    expect(openPanelBlock).toContain("api.getPanel('studio')");
    expect(openPanelBlock).toContain("api.getPanel('lichessBot')");
    expect(openPanelBlock).toContain('!treePanel || p.group !== treePanel.group');

    // Pinned Dockview tab titles preserved across getPanelTitle, lang effect, preset, and restore
    expect(appSrc.replace(/\r\n/g, '\n')).toContain("case 'database':\n      return 'Database Browser';");
  });

  it('keeps all 6 workspace presets and responsive <1340px breakpoints in StudioTopBar.tsx', () => {
    const topBarSrc = readSrc('components/StudioTopBar.tsx');

    // All 6 presets in center switcher
    for (const id of ["'studio'", "'analysis'", "'preparation'", "'play'", "'lichess-bot'", "'focus'"]) {
      expect(topBarSrc).toContain(`id: ${id}`);
    }
    // Distinguishes Studio vs Analysis active state
    expect(topBarSrc).toContain("active: activePreset === 'studio'");
    expect(topBarSrc).toContain("active: activePreset === 'analysis'");

    // Responsive <1340px compact breakpoints & Electron caption spacer
    expect(topBarSrc).toContain('hidden text-[17px] font-semibold tracking-wider text-[#F4EFE6] min-[1340px]:inline');
    expect(topBarSrc).toContain('hidden min-[1340px]:inline">Ctrl+K');
    expect(topBarSrc).toContain('hidden min-[1340px]:inline">Update v{availableUpdateVersion}');
    expect(topBarSrc).toContain('min-[1340px]:hidden">v{availableUpdateVersion}');
    expect(topBarSrc).toContain('w-[138px] shrink-0');

    // 2-column grids and scroll-bounded dropdown popovers (< 600px vertical headroom)
    expect(topBarSrc).toContain('w-[430px]');
    expect(topBarSrc).toContain('w-[420px]');
    expect(topBarSrc).toContain('grid-cols-2 gap-x-1 gap-y-0.5');
    expect(topBarSrc).toContain('max-h-[calc(100vh-3.25rem)] max-w-[calc(100vw-1rem)] overflow-y-auto');
  });

  it('enforces MoveTreePanel bounded overlays, isolated scroll, portaled contextMenu, and Light theme CSS parity', () => {
    const moveTreeSrc = readSrc('components/MoveTreePanel.tsx');
    const lightCss = readSrc('lightTheme.css');

    // Bounded overlays inside relative flex-1 min-h-0 wrapper + capture-phase Escape isolation
    expect(moveTreeSrc).toContain('const isCompactToolbar = panelWidth < 410;');
    expect(moveTreeSrc).toContain("window.addEventListener('keydown', onKeyDown, true);");
    expect(moveTreeSrc).toContain('ev.stopImmediatePropagation();');
    expect(moveTreeSrc).toContain('overflow-x-auto whitespace-nowrap');
    expect(moveTreeSrc).toContain('relative flex min-h-0 flex-1 flex-col');
    expect(moveTreeSrc).toContain('absolute inset-x-2 top-2 z-30 max-h-[calc(100%-16px)] overflow-y-auto');

    // Container-isolated synchronous scroll (no ancestor-bubbling scrollIntoView)
    expect(moveTreeSrc).not.toContain('scrollIntoView(');
    expect(moveTreeSrc).toContain('scrollContainerRef.current');

    // Portaled context menu with containment guard and 400px vertical clamp
    expect(moveTreeSrc).toContain('createPortal(');
    expect(moveTreeSrc).toContain('contextMenuRef.current.contains(ev.target as Node)');
    expect(moveTreeSrc).toContain('Math.min(window.innerWidth - 256, Math.max(8, e.clientX))');
    expect(moveTreeSrc).toContain('Math.min(window.innerHeight - 400, Math.max(8, e.clientY))');

    // Variation picker keeps border-b and capped scroll list
    expect(moveTreeSrc).toContain('border-b border-[#8A6A3E] bg-[#161514] p-2.5 shadow-lg');
    expect(moveTreeSrc).toContain('max-h-[180px] space-y-1 overflow-y-auto');

    // Every dark surface/border/text class used in MoveTree overlays/context menu is mapped in lightTheme.css
    const mappedClasses = new Set<string>();
    const selectorRe = /\.((?:\\.|[a-zA-Z0-9_-])+)/g;
    let m: RegExpExecArray | null;
    while ((m = selectorRe.exec(lightCss)) !== null) {
      mappedClasses.add(m[1].replace(/\\/g, ''));
    }

    for (const cls of [
      'bg-[#171615]',
      'border-[#38332D]',
      'bg-[#151413]',
      'border-[#332E29]',
      'bg-[#1E1D1B]',
      'border-[#35312C]',
      'text-[#ECC48B]',
      'text-[#E07A73]',
      'border-[#473D31]',
      'border-[#6E3430]',
      'bg-[#291716]',
      'text-[#F4B4AF]',
      'border-[#4A3A38]',
      'bg-[#1E1A19]',
    ]) {
      expect(moveTreeSrc).toContain(cls);
      expect(mappedClasses.has(cls)).toBe(true);
    }

    // RepertoireStudioModal embedded ResizeObserver stacking contract
    const repSrc = readSrc('components/RepertoireStudioModal.tsx');
    expect(repSrc).toContain('const isStacked = embedded && panelWidth < 680;');
    expect(repSrc).toContain("panelWidth < 900");
    expect(repSrc).toContain("grid-cols-[240px_1fr]");

    // EN/NL parity check for MoveTree compact labels
    expect(TRANSLATIONS.en.newBtn).toBe('New');
    expect(TRANSLATIONS.nl.newBtn).toBe('Nieuw');
  });
});
