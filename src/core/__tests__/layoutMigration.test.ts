import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CUSTOM_LAYOUT_SCHEMA_VERSION,
  MAX_CUSTOM_PRESETS,
  createNamedCustomPreset,
  deleteNamedCustomPreset,
  isValidDockviewLayout,
  migrateLayoutV3ToV4,
  normalizeLegacyPresetId,
  renameNamedCustomPreset,
  stripCoreTabFromLayout,
  stripPanelFromDockviewLayout,
  upsertNamedCustomPreset,
} from '../layoutMigration';

function makeValidDockLayout(panelIds: string[] = ['board', 'tree']) {
  const panels: Record<string, { id: string }> = {};
  for (const id of panelIds) {
    panels[id] = { id };
  }
  return {
    grid: {
      root: {
        type: 'branch',
        data: [
          {
            type: 'leaf',
            data: {
              id: 'group-1',
              views: panelIds,
              activeView: panelIds[0],
            },
          },
        ],
      },
      width: 1280,
      height: 720,
      orientation: 0,
    },
    panels,
    activeGroup: 'group-1',
  };
}

describe('Layout V3 -> V4 Migration, Session Normalization & Named Presets', () => {
  it('enforces CUSTOM_LAYOUT_SCHEMA_VERSION = 4 and normalizes all legacy preset IDs', () => {
    expect(CUSTOM_LAYOUT_SCHEMA_VERSION).toBe(4);

    expect(normalizeLegacyPresetId('studio')).toEqual({ pillar: 'analysis', focusActive: false });
    expect(normalizeLegacyPresetId('analysis')).toEqual({ pillar: 'analysis', focusActive: false });
    expect(normalizeLegacyPresetId('preparation')).toEqual({ pillar: 'prep', focusActive: false });
    expect(normalizeLegacyPresetId('prep')).toEqual({ pillar: 'prep', focusActive: false });
    expect(normalizeLegacyPresetId('play')).toEqual({ pillar: 'arena', focusActive: false });
    expect(normalizeLegacyPresetId('arena')).toEqual({ pillar: 'arena', focusActive: false });
    expect(normalizeLegacyPresetId('lichess-bot')).toEqual({ pillar: 'live', focusActive: false });
    expect(normalizeLegacyPresetId('live')).toEqual({ pillar: 'live', focusActive: false });
    expect(normalizeLegacyPresetId('focus')).toEqual({ pillar: 'analysis', focusActive: true });

    expect(normalizeLegacyPresetId(null)).toEqual({ pillar: 'analysis', focusActive: false });
    expect(normalizeLegacyPresetId(undefined)).toEqual({ pillar: 'analysis', focusActive: false });
    expect(normalizeLegacyPresetId('unknown-preset')).toEqual({
      pillar: 'analysis',
      focusActive: false,
    });
  });

  it('migrates V3 { version: 3, layout } payloads cleanly into V4 store', () => {
    const v3Layout = makeValidDockLayout(['board', 'studio', 'tree']);
    const rawV3 = JSON.stringify({
      version: 3,
      layout: v3Layout,
    });

    const result = migrateLayoutV3ToV4(rawV3);
    expect(result.migrated).toBe(true);
    expect(result.fallbackUsed).toBe(false);
    expect(result.store.schemaVersion).toBe(4);
    expect(result.store.activePillar).toBe('analysis');
    expect(result.store.focusActive).toBe(false);
    expect(result.store.layouts.analysis).toEqual(v3Layout);
    expect(result.store.customPresets).toEqual([]);
  });

  it('strips engineMatch out of live layouts and moves it into arena when arena exists', () => {
    const liveWithMatch = makeValidDockLayout(['board', 'lichessBot', 'engineMatch', 'tree']);
    const arenaWithoutMatch = makeValidDockLayout(['board', 'play', 'tree']);

    const v4Input = {
      schemaVersion: 4,
      activePillar: 'live',
      focusActive: false,
      layouts: {
        live: liveWithMatch,
        arena: arenaWithoutMatch,
      },
      customPresets: [],
    };

    const result = migrateLayoutV3ToV4(JSON.stringify(v4Input));
    expect(result.migrated).toBe(false);
    expect(result.fallbackUsed).toBe(false);

    const migratedLive = result.store.layouts.live as ReturnType<typeof makeValidDockLayout>;
    expect(migratedLive.panels.engineMatch).toBeUndefined();
    expect(migratedLive.grid.root.data[0].data.views).not.toContain('engineMatch');

    const migratedArena = result.store.layouts.arena as ReturnType<typeof makeValidDockLayout>;
    expect(migratedArena.panels.engineMatch).toBeDefined();
    expect(migratedArena.grid.root.data[0].data.views).toContain('engineMatch');
  });

  it('never throws on null, corrupt JSON, v1/v2, or grid-less payloads and returns safe empty V4 store', () => {
    const badInputs: unknown[] = [
      null,
      undefined,
      '',
      '{not-valid-json',
      '[]',
      '123',
      true,
      { version: 1, layout: makeValidDockLayout() },
      { version: 2, layout: makeValidDockLayout() },
      { version: 3, layout: null },
      { version: 3, layout: { panels: {} } },
      { schemaVersion: 99, layouts: {} },
    ];

    for (const input of badInputs) {
      const res = migrateLayoutV3ToV4(input);
      expect(res.migrated).toBe(false);
      expect(res.fallbackUsed).toBe(true);
      expect(res.store).toEqual({
        schemaVersion: 4,
        activePillar: 'analysis',
        focusActive: false,
        layouts: {},
        customPresets: [],
      });
    }
  });

  it('supports pure named custom preset CRUD, persistence round-trip, and cap enforcement', () => {
    let store = migrateLayoutV3ToV4(null).store;
    const validLayout = makeValidDockLayout(['board', 'preparation', 'tree']);

    // Rejects blank name or invalid layout
    expect(
      createNamedCustomPreset({
        name: '   ',
        basePillar: 'prep',
        focusActive: false,
        layout: validLayout,
      })
    ).toBeNull();
    expect(
      createNamedCustomPreset({
        name: 'Bad',
        basePillar: 'prep',
        focusActive: false,
        layout: { panels: {} },
      })
    ).toBeNull();

    const p1 = createNamedCustomPreset({
      id: 'prep_desk',
      name: '  Prep   Desk  ',
      basePillar: 'prep',
      focusActive: false,
      layout: validLayout,
      now: 1000,
    })!;
    expect(p1).not.toBeNull();
    expect(p1.name).toBe('Prep Desk');

    store = upsertNamedCustomPreset(store, p1);
    expect(store.customPresets).toHaveLength(1);

    // Rename
    store = renameNamedCustomPreset(store, 'prep_desk', 'Tournament Prep', 2000);
    expect(store.customPresets[0].name).toBe('Tournament Prep');
    expect(store.customPresets[0].updatedAt).toBe(2000);

    // Blank rename is a no-op
    store = renameNamedCustomPreset(store, 'prep_desk', '   ', 3000);
    expect(store.customPresets[0].name).toBe('Tournament Prep');

    // Persistence round-trip via V4 JSON
    const reloaded = migrateLayoutV3ToV4(JSON.stringify(store));
    expect(reloaded.migrated).toBe(false);
    expect(reloaded.fallbackUsed).toBe(false);
    expect(reloaded.store.customPresets).toHaveLength(1);
    expect(reloaded.store.customPresets[0].name).toBe('Tournament Prep');

    // Cap enforcement at MAX_CUSTOM_PRESETS
    let cappedStore = reloaded.store;
    for (let i = 0; i < MAX_CUSTOM_PRESETS + 5; i++) {
      const extra = createNamedCustomPreset({
        id: `extra_${i}`,
        name: `Preset ${i}`,
        basePillar: 'analysis',
        focusActive: false,
        layout: validLayout,
        now: 4000 + i,
      })!;
      cappedStore = upsertNamedCustomPreset(cappedStore, extra);
    }
    expect(cappedStore.customPresets).toHaveLength(MAX_CUSTOM_PRESETS);

    // Delete
    store = deleteNamedCustomPreset(store, 'prep_desk');
    expect(store.customPresets).toHaveLength(0);
  });

  it('wires named custom preset fallback safely inside useDockviewWorkspace.ts', () => {
    const hookSrc = fs.readFileSync(
      path.resolve(__dirname, '..', '..', 'hooks', 'useDockviewWorkspace.ts'),
      'utf8'
    );
    expect(hookSrc).toContain('applyNamedCustomPreset');
    expect(hookSrc).toContain('applyWorkspacePreset(preset.basePillar)');
    expect(hookSrc).toContain("t(langRef.current, 'namedPresetFallbackToast')");
  });

  it('strips __proto__/constructor/prototype keys and clears grid when strippedRoot is null', () => {
    const maliciousJson =
      '{"schemaVersion":4,"activePillar":"analysis","focusActive":false,' +
      '"layouts":{"__proto__":{"grid":{"root":{"type":"leaf","data":{"id":"g1","views":["board"]}}}},"constructor":{"grid":{}},' +
      '"analysis":{"grid":{"root":{"type":"leaf","data":{"id":"g1","views":["board","tree"],"activeView":"board"}}},"panels":{"board":{"id":"board"},"tree":{"id":"tree"}},"__proto__":{"polluted":true}}},' +
      '"customPresets":[' +
      '{"id":"__proto__","name":"Evil1","basePillar":"analysis","focusActive":false,"layout":{"grid":{"root":{}}}},' +
      '{"id":"constructor","name":"Evil2","basePillar":"analysis","focusActive":false,"layout":{"grid":{"root":{}}}},' +
      '{"id":"prototype","name":"Evil3","basePillar":"analysis","focusActive":false,"layout":{"grid":{"root":{}}}},' +
      '{"id":"safe_1","name":"Safe Preset","basePillar":"prep","focusActive":false,"layout":{"grid":{"root":{}},"constructor":{"bad":1}}}' +
      ']}';

    const res = migrateLayoutV3ToV4(maliciousJson);
    expect(res.fallbackUsed).toBe(false);
    expect((({} as unknown) as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(res.store.layouts, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(res.store.layouts, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(res.store.layouts.analysis as object, '__proto__')).toBe(false);
    expect(res.store.customPresets.map((p) => p.id)).toEqual(['safe_1']);
    expect(Object.prototype.hasOwnProperty.call(res.store.customPresets[0].layout as object, 'constructor')).toBe(false);

    // Stripping the only panel in a layout clears grid cleanly
    const onlyEngineMatch = makeValidDockLayout(['engineMatch']);
    const stripped = stripPanelFromDockviewLayout(onlyEngineMatch, 'engineMatch');
    expect(stripped.removedPanelEntry).toEqual({ id: 'engineMatch' });
    expect(isValidDockviewLayout(stripped.layout)).toBe(false);
    expect((stripped.layout as Record<string, unknown>).grid).toBeUndefined();
  });

  it('stripCoreTabFromLayout removes tabComponent: coreTab across V3 migration, V4 layouts, and named custom presets', () => {
    const legacyLayout = makeValidDockLayout(['board', 'tree', 'studio']);
    (legacyLayout.panels.board as Record<string, unknown>).tabComponent = 'coreTab';
    (legacyLayout.panels.tree as Record<string, unknown>).tabComponent = 'coreTab';
    (legacyLayout.panels.studio as Record<string, unknown>).tabComponent = 'closableTab';

    // Direct helper strips coreTab while preserving closableTab
    const directCleaned = stripCoreTabFromLayout(legacyLayout) as {
      panels: Record<string, Record<string, unknown>>;
    };
    expect(directCleaned.panels.board.tabComponent).toBeUndefined();
    expect(directCleaned.panels.tree.tabComponent).toBeUndefined();
    expect(directCleaned.panels.studio.tabComponent).toBe('closableTab');

    // Migrated V3 payload
    const v3Migrated = migrateLayoutV3ToV4(
      JSON.stringify({ version: 3, activePreset: 'analysis', layout: legacyLayout })
    );
    const v3Panels = (
      v3Migrated.store.layouts.analysis as { panels: Record<string, Record<string, unknown>> }
    ).panels;
    expect(v3Panels.board.tabComponent).toBeUndefined();
    expect(v3Panels.tree.tabComponent).toBeUndefined();
    expect(v3Panels.studio.tabComponent).toBe('closableTab');

    // V4 store layouts + customPresets (both via createNamedCustomPreset and migrateLayoutV3ToV4)
    const createdPreset = createNamedCustomPreset({
      id: 'legacy_desk',
      name: 'Legacy Desk',
      basePillar: 'analysis',
      focusActive: false,
      layout: legacyLayout,
      now: 5000,
    })!;
    const createdPanels = (
      createdPreset.layout as { panels: Record<string, Record<string, unknown>> }
    ).panels;
    expect(createdPanels.board.tabComponent).toBeUndefined();
    expect(createdPanels.tree.tabComponent).toBeUndefined();

    const v4Loaded = migrateLayoutV3ToV4(
      JSON.stringify({
        schemaVersion: 4,
        activePillar: 'analysis',
        focusActive: false,
        layouts: { analysis: legacyLayout, live: legacyLayout },
        customPresets: [
          {
            id: 'saved_v4_preset',
            name: 'Saved Preset',
            basePillar: 'prep',
            focusActive: false,
            layout: legacyLayout,
            updatedAt: 6000,
          },
        ],
      })
    );
    for (const pillar of ['analysis', 'live'] as const) {
      const pMap = (
        v4Loaded.store.layouts[pillar] as { panels: Record<string, Record<string, unknown>> }
      ).panels;
      expect(pMap.board.tabComponent).toBeUndefined();
      expect(pMap.tree.tabComponent).toBeUndefined();
    }
    const presetPanels = (
      v4Loaded.store.customPresets[0].layout as { panels: Record<string, Record<string, unknown>> }
    ).panels;
    expect(presetPanels.board.tabComponent).toBeUndefined();
    expect(presetPanels.tree.tabComponent).toBeUndefined();
  });
});
