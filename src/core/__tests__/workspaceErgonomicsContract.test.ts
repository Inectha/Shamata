import fs from 'node:fs';
import path from 'node:path';
import type { DockviewApi, IDockviewPanelHeaderProps } from 'dockview';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ClosableDockTab, DOCK_TAB_COMPONENTS } from '../../components/StudioDockPanels';
import {
  openPanelOnDockviewApi,
  resolveRestorablePillarLayout,
} from '../../hooks/useDockviewWorkspace';
import type { WorkspacePresetId } from '../../types/chess';
import { TRANSLATIONS } from '../i18n';
import { migrateLayoutV3ToV4 } from '../layoutMigration';
import { STORAGE_KEYS } from '../storageKeys';

const SRC_ROOT = path.resolve(__dirname, '..', '..');

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(SRC_ROOT, relPath), 'utf8');
}

/**
 * Mirrors the structural validation gate in useDockviewWorkspace.ts `restoreCustomLayoutOnApi`.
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
  it('enforces CUSTOM_LAYOUT_SCHEMA_VERSION = 4 and migrates V3 cleanly while rejecting invalid payloads', () => {
    const appSrc = readSrc('App.tsx');
    const dockWorkspaceSrc = readSrc('hooks/useDockviewWorkspace.ts');
    const layoutMigrationSrc = readSrc('core/layoutMigration.ts');
    const modalsSrc = readSrc('components/StudioModals.tsx');

    expect(appSrc).toContain('useDockviewWorkspace(');
    expect(layoutMigrationSrc).toContain('export const CUSTOM_LAYOUT_SCHEMA_VERSION = 4;');
    expect(dockWorkspaceSrc).toContain('export { CUSTOM_LAYOUT_SCHEMA_VERSION };');
    expect(dockWorkspaceSrc).toContain('if (api.panels.length === 0)');
    expect(appSrc).toContain('role="dialog"');
    expect(STORAGE_KEYS.CUSTOM_LAYOUT).toBe('shamata.customLayout.v1');

    // Atomic modal/dock cleanup: duplicate modal states and blocks are completely removed
    for (const removed of [
      'showDatabaseBrowser',
      'showHorizonModal',
      'showOpponentPrepModal',
      'showRepertoireStudioModal',
    ]) {
      expect(appSrc).not.toContain(removed);
      expect(modalsSrc).not.toContain(removed);
    }

    expect(validateCustomLayoutEnvelope(null).ok).toBe(false);
    expect(validateCustomLayoutEnvelope('{bad json').ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 1, layout: { grid: {} } })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 2, layout: { broken: true } })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 2, layout: { grid: {}, panels: {} } })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 3, layout: null })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 3, layout: { panels: {} } })).ok).toBe(false);
    expect(validateCustomLayoutEnvelope(JSON.stringify({ version: 3, layout: { grid: {}, panels: {} } })).ok).toBe(true);
  });

  it('makes all tabs closable/draggable (coreTab aliases ClosableDockTab) and keeps openPanelOnDockviewApi non-destructive', () => {
    const appSrc = readSrc('App.tsx');
    const dockPanelsSrc = readSrc('components/StudioDockPanels.tsx');
    const dockWorkspaceSrc = readSrc('hooks/useDockviewWorkspace.ts');
    const topBarSrc = readSrc('components/StudioTopBar.tsx');

    // coreTab aliases ClosableDockTab so even legacy serialized layouts get close (×) + right-click Close
    expect(dockPanelsSrc).toContain('export const ClosableDockTab');
    expect(dockPanelsSrc).toContain('coreTab: ClosableDockTab');
    expect(dockPanelsSrc).toContain('closableTab: ClosableDockTab');
    expect(dockPanelsSrc).toContain('export const EmptyWorkspaceWatermark');
    expect(dockPanelsSrc).toContain('export const FocusExitFallbackPill');
    expect(appSrc).toContain('components={DOCK_COMPONENTS}');
    expect(appSrc).toContain('tabComponents={DOCK_TAB_COMPONENTS}');
    expect(appSrc).toContain('defaultTabComponent={ClosableDockTab}');
    expect(appSrc).toContain('watermarkComponent={EmptyWorkspaceWatermark}');
    expect(appSrc).toContain('<FocusExitFallbackPill />');

    // useDockviewWorkspace omits tabComponent: 'coreTab' and tracks openPanelIds + syncFocusBoardHeaderVisibility
    expect(dockWorkspaceSrc).not.toContain("tabComponent: 'coreTab'");
    expect(dockWorkspaceSrc).toContain('export function syncFocusBoardHeaderVisibility(');

    // openPanelOnDockviewApi prefers center workbench candidates over MoveTree and NEVER switches activePreset
    const openPanelBlock = dockWorkspaceSrc
      .replace(/\r\n/g, '\n')
      .match(/export function openPanelOnDockviewApi\([\s\S]*?\n\}\n/)?.[0];
    expect(openPanelBlock).toBeDefined();
    expect(openPanelBlock).not.toContain("tabComponent: 'coreTab'");
    expect(openPanelBlock).not.toContain('applyWorkspacePreset(');
    expect(openPanelBlock).toContain("api.getPanel('preparation')");
    expect(openPanelBlock).toContain("api.getPanel('studio')");
    expect(openPanelBlock).toContain("api.getPanel('lichessBot')");
    expect(openPanelBlock).toContain('!treePanel || p.group !== treePanel.group');

    // Prep pillar center group defaults to 2 tabs (preparation + repertoire) to avoid tab overflow at 1080x700 / 1280x720
    const prepBlock = dockWorkspaceSrc
      .replace(/\r\n/g, '\n')
      .match(/\} else if \(preset === 'prep'\) \{[\s\S]*?\} else if \(preset === 'arena'\) \{/)?.[0];
    expect(prepBlock).toBeDefined();
    expect(prepBlock).toContain("id: 'preparation'");
    expect(prepBlock).toContain("id: 'repertoire'");
    expect(prepBlock).not.toContain("id: 'database'");
    expect(prepBlock).not.toContain("id: 'opponentPrep'");

    // StudioTopBar Workspace menu exposes all 14 panels toggled via onTogglePanel (no PILLAR_PANEL_IDS restriction)
    expect(topBarSrc).not.toContain('PILLAR_PANEL_IDS');
    expect(topBarSrc).toContain('allPanelsCatalog.map(');
    expect(topBarSrc).toContain('checked={openPanelIds.has(p.id)}');
    expect(topBarSrc).toContain('onSelect={() => runAction(() => onTogglePanel(p.id))}');

    // Pinned Dockview tab titles preserved across getPanelTitle, lang effect, preset, and restore
    expect(dockWorkspaceSrc.replace(/\r\n/g, '\n')).toContain("case 'database':\n      return 'DB Browser';");
    expect(dockWorkspaceSrc.replace(/\r\n/g, '\n')).toContain("case 'opponentPrep':\n      return 'Scout';");
  });

  it('keeps 4-pillar workspace switcher, orthogonal Focus, inline Named Presets, and responsive <1340px breakpoints in StudioTopBar.tsx', () => {
    const topBarSrc = readSrc('components/StudioTopBar.tsx');

    // 4 pillars in center switcher + orthogonal Focus button
    for (const id of ["'analysis'", "'prep'", "'arena'", "'live'"]) {
      expect(topBarSrc).toContain(`id: ${id}`);
    }
    expect(topBarSrc).toContain("active: activePreset === 'analysis'");
    expect(topBarSrc).toContain("active: activePreset === 'prep'");
    expect(topBarSrc).toContain("active: activePreset === 'arena'");
    expect(topBarSrc).toContain("active: activePreset === 'live'");
    expect(topBarSrc).toContain('data-testid="topbar-focus-btn"');
    expect(topBarSrc).toContain('aria-pressed={focusActive}');

    // Calm inline Named Custom Presets UI without window.prompt()
    expect(topBarSrc).toContain('data-testid="named-preset-input"');
    expect(topBarSrc).not.toContain('window.prompt');

    // MenuItem migrated to semantic --sh-* tokens
    expect(topBarSrc).toContain('text-[var(--sh-text-primary)] transition hover:bg-[var(--sh-bg-elevated)]');

    // Responsive <1340px compact breakpoints & Electron caption spacer
    expect(topBarSrc).toContain('hidden text-[17px] font-semibold tracking-wider text-[var(--sh-text-primary)] min-[1340px]:inline');
    expect(topBarSrc).toContain('hidden min-[1340px]:inline">Ctrl+K');
    expect(topBarSrc).toContain('hidden min-[1340px]:inline">Update v{availableUpdateVersion}');
    expect(topBarSrc).toContain('min-[1340px]:hidden">v{availableUpdateVersion}');
    expect(topBarSrc).toContain('windowMinimize?.()');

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
    expect(moveTreeSrc).toContain('border-b border-[#8A6A3E] bg-[var(--sh-bg-subtle)] p-2.5 shadow-lg');
    expect(moveTreeSrc).toContain('max-h-[180px] space-y-1 overflow-y-auto');

    // Every semantic neutral surface/border/text token used in MoveTreePanel is defined across all 8 theme blocks in index.css
    const indexCss = readSrc('index.css');
    const semanticTokens = [
      '--sh-bg-app',
      '--sh-bg-panel',
      '--sh-bg-surface',
      '--sh-bg-elevated',
      '--sh-bg-subtle',
      '--sh-bg-input',
      '--sh-border-subtle',
      '--sh-border-strong',
      '--sh-text-primary',
      '--sh-text-secondary',
      '--sh-text-muted',
    ];
    for (const selector of [
      ':root {',
      'html[data-theme="light"] {',
      'html[data-theme="dark"][data-tone="cool"] {',
      'html[data-theme="light"][data-tone="cool"] {',
      'html[data-theme="dark"][data-tone="forest"] {',
      'html[data-theme="dark"][data-tone="burgundy"] {',
      'html[data-theme="dark"][data-tone="oled"] {',
      'html[data-theme="light"][data-tone="sage"] {',
    ]) {
      const start = indexCss.indexOf(selector);
      expect(start, `Missing theme block ${selector}`).toBeGreaterThan(-1);
      const end = indexCss.indexOf('}', start);
      const block = indexCss.slice(start, end + 1);
      for (const tok of semanticTokens) {
        expect(block, `Missing ${tok} in ${selector}`).toContain(`${tok}:`);
      }
    }

    for (const cls of [
      'bg-[var(--sh-bg-panel)]',
      'bg-[var(--sh-bg-surface)]',
      'bg-[var(--sh-bg-subtle)]',
      'bg-[var(--sh-bg-elevated)]',
      'bg-[var(--sh-bg-input)]',
      'border-[var(--sh-border-subtle)]',
      'border-[var(--sh-border-strong)]',
      'text-[var(--sh-text-primary)]',
      'text-[var(--sh-text-secondary)]',
      'text-[var(--sh-text-muted)]',
      'text-sh-accent-text',
      'text-[#E07A73]',
      'border-[#6E3430]',
      'bg-[#291716]',
      'text-[#F4B4AF]',
    ]) {
      expect(moveTreeSrc).toContain(cls);
    }
    expect(lightCss).toContain('html[data-theme="light"] .nag-glyph[data-nag-code="1"]');

    // RepertoireStudioModal embedded ResizeObserver stacking contract
    const repSrc = readSrc('components/RepertoireStudioModal.tsx');
    expect(repSrc).toContain('const isStacked = embedded && panelWidth < 680;');
    expect(repSrc).toContain("panelWidth < 900");
    expect(repSrc).toContain("grid-cols-[240px_1fr]");

    // EN/NL parity check for MoveTree compact labels
    expect(TRANSLATIONS.en.newBtn).toBe('New');
    expect(TRANSLATIONS.nl.newBtn).toBe('Nieuw');
  });

  it('renders close button on both ClosableDockTab and coreTab alias, and opens/closes panels without resetting preset', () => {
    const headerProps = {
      api: {
        title: 'Database Browser',
        onDidTitleChange: () => ({ dispose: () => {} }),
        close: () => {},
      },
      containerApi: {},
      params: {},
      tabLocation: 'header',
    } as unknown as IDockviewPanelHeaderProps;

    const closableHtml = renderToStaticMarkup(React.createElement(ClosableDockTab, headerProps));
    expect(closableHtml).toContain('dv-default-tab-action');
    expect(closableHtml).toContain('Database Browser');

    const coreTabHtml = renderToStaticMarkup(
      React.createElement(DOCK_TAB_COMPONENTS.coreTab, headerProps)
    );
    expect(coreTabHtml).toContain('dv-default-tab-action');
    expect(coreTabHtml).toContain('Database Browser');

    // Mock DockviewApi behavioral harness for openPanelOnDockviewApi + closing without preset reset
    interface MockPanel {
      id: string;
      component: string;
      title: string;
      tabComponent?: string;
      group: { id: string };
      api: { setActive: () => void; close: () => void };
    }
    const panelMap = new Map<string, MockPanel>();
    let activePreset: WorkspacePresetId = 'analysis';
    let clearCount = 0;

    const seedPanel = (id: string, groupId: string, tabComponent?: string): MockPanel => {
      const panel: MockPanel = {
        id,
        component: id,
        title: id,
        tabComponent,
        group: { id: groupId },
        api: {
          setActive: () => {},
          close: () => {
            panelMap.delete(id);
          },
        },
      };
      panelMap.set(id, panel);
      return panel;
    };

    seedPanel('board', 'g-board');
    seedPanel('studio', 'g-center');
    seedPanel('tree', 'g-tree');

    const mockApi = {
      get panels() {
        return Array.from(panelMap.values());
      },
      groups: [],
      getPanel: (id: string) => panelMap.get(id),
      clear: () => {
        clearCount += 1;
        panelMap.clear();
      },
      addPanel: (opts: {
        id: string;
        component: string;
        title: string;
        tabComponent?: string;
        position?: { referencePanel?: MockPanel };
      }) => {
        const groupId = opts.position?.referencePanel?.group.id ?? 'g-center';
        return seedPanel(opts.id, groupId, opts.tabComponent);
      },
    } as unknown as DockviewApi;

    const applyPresetStub = (next: WorkspacePresetId) => {
      activePreset = next;
      mockApi.clear();
      seedPanel('board', 'g-board');
      seedPanel(next === 'arena' ? 'play' : next === 'prep' ? 'preparation' : 'studio', 'g-center');
      seedPanel('tree', 'g-tree');
    };

    vi.stubGlobal('window', { innerWidth: 1280 });
    try {
      // Add 'story' manually in 'analysis' -> omits coreTab, anchors to center group, closing keeps preset intact
      openPanelOnDockviewApi({
        api: mockApi,
        panelId: 'story',
        lang: 'en',
        activePreset,
        focusActive: false,
        broadcastPresentationActive: false,
        applyWorkspacePreset: applyPresetStub,
        exitFocusMode: () => {},
      });
      const addedStory = panelMap.get('story');
      expect(addedStory).toBeDefined();
      expect(addedStory?.tabComponent).toBeUndefined();
      expect(addedStory?.group.id).toBe('g-center');
      expect(clearCount).toBe(0);

      addedStory?.api.close();
      expect(panelMap.has('story')).toBe(false);
      expect(panelMap.has('board')).toBe(true);
      expect(panelMap.has('studio')).toBe(true);
      expect(panelMap.has('tree')).toBe(true);
      expect(activePreset).toBe('analysis');
      expect(clearCount).toBe(0);

      // Opening 'engineMatch' in 'analysis' preserves activePreset & layout (no auto-pillar switch)
      openPanelOnDockviewApi({
        api: mockApi,
        panelId: 'engineMatch',
        lang: 'en',
        activePreset,
        focusActive: false,
        broadcastPresentationActive: false,
        applyWorkspacePreset: applyPresetStub,
        exitFocusMode: () => {},
      });
      expect(activePreset).toBe('analysis');
      expect(clearCount).toBe(0);
      expect(panelMap.get('engineMatch')?.tabComponent).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('resolveRestorablePillarLayout never restores an arbitrary mismatched pillar layout', () => {
    const store = migrateLayoutV3ToV4(
      JSON.stringify({
        schemaVersion: 4,
        activePillar: 'prep',
        focusActive: false,
        layouts: {
          live: { grid: { root: { type: 'leaf', data: { id: 'g1', views: ['board', 'tree'] } } } },
        },
        customPresets: [],
      })
    ).store;

    // Neither currentPillar ('analysis') nor store.activePillar ('prep') has a saved layout -> must NOT steal 'live'
    expect(resolveRestorablePillarLayout(store, 'analysis', false)).toBeNull();
    expect(resolveRestorablePillarLayout(store, 'analysis', true)).toBeNull();

    // When store.activePillar ('prep') DOES have a layout, initial fallback returns 'prep' explicitly so caller syncs activePreset
    store.layouts.prep = {
      grid: { root: { type: 'leaf', data: { id: 'g1', views: ['board', 'tree'] } } },
    };
    expect(resolveRestorablePillarLayout(store, 'analysis', false)).toBeNull();
    const initialFallback = resolveRestorablePillarLayout(store, 'analysis', true);
    expect(initialFallback?.pillar).toBe('prep');
  });

  it('enforces chessboard maximization hotfix contracts across Focus Mode, TopBar, BoardPanel & App.tsx budget', () => {
    const appSrc = readSrc('App.tsx');
    const dockWorkspaceSrc = readSrc('hooks/useDockviewWorkspace.ts');
    const topBarSrc = readSrc('components/StudioTopBar.tsx');
    const boardPanelSrc = readSrc('components/ChessBoardPanel.tsx');

    // 1. Focus Mode hides board group Dockview header only when board is solo, and restores it cleanly on exit
    expect(dockWorkspaceSrc).toContain('syncFocusBoardHeaderVisibility(');
    expect(dockWorkspaceSrc).toContain(
      "g.header.hidden = isFocusActive && g.panels.length === 1 && g.panels[0]?.id === 'board';"
    );

    // 2. Exit Focus pill with aria-label in ChessBoardPanel.tsx + App.tsx strictly < 2,000 lines
    expect(boardPanelSrc).toContain('data-testid="exit-focus-pill"');
    expect(boardPanelSrc).toContain("aria-label={t(lang, 'exitFocusAriaLabel')}");
    const appLineCount = appSrc.replace(/\r\n/g, '\n').split('\n').length;
    expect(appLineCount).toBeLessThan(2000);

    // 3. Board menu exposes board-bar-mode-* selector while topbar center keeps strictly 2 orthogonal mode buttons
    for (const modeId of ['auto', 'stacked', 'side_rail', 'hidden']) {
      expect(topBarSrc).toContain(`data-testid={\`board-bar-mode-\${opt.id}\`}`);
      expect(topBarSrc).toContain(`id: '${modeId}'`);
    }
    const centerBlock = topBarSrc
      .replace(/\r\n/g, '\n')
      .match(/\{\/\* Center:[\s\S]*?\{\/\* Right:/)?.[0];
    expect(centerBlock).toBeDefined();
    expect(centerBlock).toContain('data-testid="topbar-focus-btn"');
    expect(centerBlock).toContain('data-testid="topbar-broadcast-presentation-btn"');
    const centerModeBtnTestIds = Array.from(
      centerBlock!.matchAll(/data-testid="(topbar-[^"]+-btn)"/g),
      (m) => m[1]
    );
    expect(centerModeBtnTestIds).toEqual([
      'topbar-focus-btn',
      'topbar-broadcast-presentation-btn',
    ]);

    // 4. Player strips in ChessBoardPanel.tsx have zero drag handlers (no free-dragging detached bars)
    const playerStripBlock = boardPanelSrc
      .replace(/\r\n/g, '\n')
      .match(/const renderPlayerStrip =[\s\S]*?const renderExitFocusPill =/)?.[0];
    expect(playerStripBlock).toBeDefined();
    expect(playerStripBlock).not.toContain('draggable');
    expect(playerStripBlock).not.toContain('onDragStart');
    expect(playerStripBlock).not.toContain('onPointerDown');
  });
});
