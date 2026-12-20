import type { WorkspacePresetId } from '../types/chess';

export const CUSTOM_LAYOUT_SCHEMA_VERSION = 4;
export const MAX_CUSTOM_PRESETS = 20;

export interface NamedCustomPresetV4 {
  id: string;
  name: string;
  basePillar: WorkspacePresetId;
  focusActive: boolean;
  layout: unknown;
  updatedAt: number;
}

export interface CustomLayoutStoreV4 {
  schemaVersion: 4;
  activePillar: WorkspacePresetId;
  focusActive: boolean;
  layouts: Partial<Record<WorkspacePresetId, unknown>>;
  customPresets: NamedCustomPresetV4[];
}

export interface MigrateLayoutResult {
  store: CustomLayoutStoreV4;
  migrated: boolean;
  fallbackUsed: boolean;
}

const VALID_PILLARS: ReadonlySet<WorkspacePresetId> = new Set([
  'analysis',
  'prep',
  'arena',
  'live',
]);

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

export function createEmptyCustomLayoutStoreV4(
  activePillar: WorkspacePresetId = 'analysis',
  focusActive = false
): CustomLayoutStoreV4 {
  return {
    schemaVersion: 4,
    activePillar,
    focusActive,
    layouts: {},
    customPresets: [],
  };
}

export function normalizeLegacyPresetId(raw: unknown): {
  pillar: WorkspacePresetId;
  focusActive: boolean;
} {
  if (typeof raw !== 'string') {
    return { pillar: 'analysis', focusActive: false };
  }
  switch (raw.trim()) {
    case 'studio':
    case 'analysis':
      return { pillar: 'analysis', focusActive: false };
    case 'preparation':
    case 'prep':
      return { pillar: 'prep', focusActive: false };
    case 'play':
    case 'arena':
      return { pillar: 'arena', focusActive: false };
    case 'lichess-bot':
    case 'live':
      return { pillar: 'live', focusActive: false };
    case 'focus':
      return { pillar: 'analysis', focusActive: true };
    default:
      return { pillar: 'analysis', focusActive: false };
  }
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function isValidDockviewLayout(layout: unknown): layout is Record<string, unknown> {
  if (!isPlainRecord(layout)) return false;
  if (!('grid' in layout) || !isPlainRecord(layout.grid)) return false;
  return true;
}

function sanitizeJsonValue(val: unknown): unknown {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map(sanitizeJsonValue);
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    out[k] = sanitizeJsonValue(v);
  }
  return out;
}

function cloneJsonSafe<T>(val: T): T {
  return sanitizeJsonValue(JSON.parse(JSON.stringify(val))) as T;
}

function stripPanelFromGridNode(node: unknown, panelId: string): unknown {
  if (!isPlainRecord(node)) return node;

  if (node.type === 'leaf' && isPlainRecord(node.data)) {
    const views = Array.isArray(node.data.views)
      ? node.data.views.filter((v): v is string => typeof v === 'string' && v !== panelId)
      : undefined;
    if (views && views.length === 0) {
      return null;
    }
    const nextData: Record<string, unknown> = { ...node.data };
    if (views) {
      nextData.views = views;
      if (nextData.activeView === panelId) {
        nextData.activeView = views[0];
      }
    }
    return { ...node, data: nextData };
  }

  if (Array.isArray(node.data)) {
    const nextChildren = node.data
      .map((child) => stripPanelFromGridNode(child, panelId))
      .filter((child) => child !== null);
    if (nextChildren.length === 0) return null;
    return { ...node, data: nextChildren };
  }

  return node;
}

function insertPanelIntoArenaGridNode(node: unknown, panelId: string): { node: unknown; inserted: boolean } {
  if (!isPlainRecord(node)) return { node, inserted: false };

  if (node.type === 'leaf' && isPlainRecord(node.data) && Array.isArray(node.data.views)) {
    const views = node.data.views.filter((v): v is string => typeof v === 'string');
    if (views.includes('play') || !views.includes('board')) {
      if (!views.includes(panelId)) {
        return {
          node: { ...node, data: { ...node.data, views: [...views, panelId] } },
          inserted: true,
        };
      }
      return { node, inserted: true };
    }
    return { node, inserted: false };
  }

  if (Array.isArray(node.data)) {
    let inserted = false;
    const nextChildren = node.data.map((child) => {
      if (inserted) return child;
      const res = insertPanelIntoArenaGridNode(child, panelId);
      if (res.inserted) inserted = true;
      return res.node;
    });
    return { node: { ...node, data: nextChildren }, inserted };
  }

  return { node, inserted: false };
}

export function stripCoreTabFromLayout(layout: unknown): unknown {
  if (!isValidDockviewLayout(layout)) {
    return layout;
  }
  const cloned = cloneJsonSafe(layout);
  if (isPlainRecord(cloned.panels)) {
    for (const panelEntry of Object.values(cloned.panels)) {
      if (isPlainRecord(panelEntry) && panelEntry.tabComponent === 'coreTab') {
        delete panelEntry.tabComponent;
      }
    }
  }
  return cloned;
}

export function stripPanelFromDockviewLayout(
  layout: unknown,
  panelId: string
): { layout: unknown; removedPanelEntry: unknown | null } {
  if (!isValidDockviewLayout(layout)) {
    return { layout, removedPanelEntry: null };
  }

  let removedPanelEntry: unknown | null = null;
  const cloned = cloneJsonSafe(layout);

  if (isPlainRecord(cloned.panels) && panelId in cloned.panels) {
    removedPanelEntry = cloned.panels[panelId];
    delete cloned.panels[panelId];
  }

  if (isPlainRecord(cloned.grid) && 'root' in cloned.grid) {
    const strippedRoot = stripPanelFromGridNode(cloned.grid.root, panelId);
    if (strippedRoot) {
      cloned.grid = { ...cloned.grid, root: strippedRoot };
    } else {
      delete cloned.grid;
    }
  }

  return { layout: cloned, removedPanelEntry };
}

function attachEngineMatchToArenaLayout(
  arenaLayout: unknown,
  panelEntry: unknown
): unknown {
  if (!isValidDockviewLayout(arenaLayout)) return arenaLayout;
  const cloned = cloneJsonSafe(arenaLayout);
  if (isPlainRecord(cloned.panels)) {
    if (!('engineMatch' in cloned.panels)) {
      cloned.panels.engineMatch = panelEntry;
    }
  } else {
    cloned.panels = { engineMatch: panelEntry };
  }
  if (isPlainRecord(cloned.grid) && 'root' in cloned.grid) {
    const { node, inserted } = insertPanelIntoArenaGridNode(cloned.grid.root, 'engineMatch');
    if (inserted) {
      cloned.grid = { ...cloned.grid, root: node };
    }
  }
  return cloned;
}

function sanitizeLayoutsRecord(rawLayouts: unknown): Partial<Record<WorkspacePresetId, unknown>> {
  const result: Partial<Record<WorkspacePresetId, unknown>> = {};
  if (!isPlainRecord(rawLayouts)) return result;

  let extractedEngineMatchFromLive: unknown | null = null;

  for (const [rawKey, rawVal] of Object.entries(rawLayouts)) {
    if (FORBIDDEN_KEYS.has(rawKey)) continue;
    const { pillar } = normalizeLegacyPresetId(rawKey);
    if (!VALID_PILLARS.has(pillar) || !isValidDockviewLayout(rawVal)) continue;

    if (pillar === 'live') {
      const { layout: cleanedLive, removedPanelEntry } = stripPanelFromDockviewLayout(
        rawVal,
        'engineMatch'
      );
      if (removedPanelEntry !== null) {
        extractedEngineMatchFromLive = removedPanelEntry;
      }
      result.live = stripCoreTabFromLayout(cleanedLive);
    } else if (!result[pillar] || rawKey === pillar) {
      result[pillar] = stripCoreTabFromLayout(rawVal);
    }
  }

  if (extractedEngineMatchFromLive !== null && result.arena) {
    result.arena = stripCoreTabFromLayout(
      attachEngineMatchToArenaLayout(result.arena, extractedEngineMatchFromLive)
    );
  }

  return result;
}

export function sanitizePresetName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, 48);
}

export function createNamedCustomPreset(params: {
  name: string;
  basePillar: WorkspacePresetId;
  focusActive: boolean;
  layout: unknown;
  id?: string;
  now?: number;
}): NamedCustomPresetV4 | null {
  const cleanName = sanitizePresetName(params.name);
  if (!cleanName || !isValidDockviewLayout(params.layout)) return null;
  const now = typeof params.now === 'number' && Number.isFinite(params.now) ? params.now : Date.now();
  const basePillar = VALID_PILLARS.has(params.basePillar) ? params.basePillar : 'analysis';
  const cleanedLayout = stripCoreTabFromLayout(
    basePillar === 'live'
      ? stripPanelFromDockviewLayout(params.layout, 'engineMatch').layout
      : params.layout
  );

  const rawId = params.id ? params.id.trim() : '';
  const id =
    rawId && !FORBIDDEN_KEYS.has(rawId)
      ? rawId
      : `preset_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  return {
    id,
    name: cleanName,
    basePillar,
    focusActive: Boolean(params.focusActive),
    layout: cleanedLayout,
    updatedAt: now,
  };
}

export function upsertNamedCustomPreset(
  store: CustomLayoutStoreV4,
  preset: NamedCustomPresetV4
): CustomLayoutStoreV4 {
  const remaining = store.customPresets.filter((p) => p.id !== preset.id);
  const nextPresets = [preset, ...remaining].slice(0, MAX_CUSTOM_PRESETS);
  return {
    ...store,
    customPresets: nextPresets,
  };
}

export function renameNamedCustomPreset(
  store: CustomLayoutStoreV4,
  id: string,
  newName: string,
  now = Date.now()
): CustomLayoutStoreV4 {
  const cleanName = sanitizePresetName(newName);
  if (!cleanName) return store;
  return {
    ...store,
    customPresets: store.customPresets.map((p) =>
      p.id === id ? { ...p, name: cleanName, updatedAt: now } : p
    ),
  };
}

export function deleteNamedCustomPreset(
  store: CustomLayoutStoreV4,
  id: string
): CustomLayoutStoreV4 {
  return {
    ...store,
    customPresets: store.customPresets.filter((p) => p.id !== id),
  };
}

function sanitizeCustomPresetsList(rawList: unknown): NamedCustomPresetV4[] {
  if (!Array.isArray(rawList)) return [];
  const out: NamedCustomPresetV4[] = [];
  const seenIds = new Set<string>();

  for (const item of rawList) {
    if (!isPlainRecord(item)) continue;
    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    if (rawId && FORBIDDEN_KEYS.has(rawId)) continue;
    const rawName = typeof item.name === 'string' ? item.name : '';
    const { pillar, focusActive: normFocus } = normalizeLegacyPresetId(
      item.basePillar ?? item.pillar ?? 'analysis'
    );
    const created = createNamedCustomPreset({
      id: rawId || undefined,
      name: rawName,
      basePillar: pillar,
      focusActive: typeof item.focusActive === 'boolean' ? item.focusActive : normFocus,
      layout: item.layout,
      now: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
    });
    if (!created || seenIds.has(created.id)) continue;
    seenIds.add(created.id);
    out.push(created);
    if (out.length >= MAX_CUSTOM_PRESETS) break;
  }

  return out;
}

export function migrateLayoutV3ToV4(raw: unknown): MigrateLayoutResult {
  if (raw === null || raw === undefined || raw === '') {
    return {
      store: createEmptyCustomLayoutStoreV4(),
      migrated: false,
      fallbackUsed: true,
    };
  }

  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        store: createEmptyCustomLayoutStoreV4(),
        migrated: false,
        fallbackUsed: true,
      };
    }
  }

  if (!isPlainRecord(parsed)) {
    return {
      store: createEmptyCustomLayoutStoreV4(),
      migrated: false,
      fallbackUsed: true,
    };
  }

  // Case 1: Already V4
  if (parsed.schemaVersion === CUSTOM_LAYOUT_SCHEMA_VERSION) {
    const { pillar, focusActive: legacyFocus } = normalizeLegacyPresetId(
      parsed.activePillar ?? parsed.activePreset
    );
    const focusActive =
      typeof parsed.focusActive === 'boolean' ? parsed.focusActive : legacyFocus;
    const layouts = sanitizeLayoutsRecord(parsed.layouts);
    const customPresets = sanitizeCustomPresetsList(parsed.customPresets);

    return {
      store: {
        schemaVersion: 4,
        activePillar: pillar,
        focusActive,
        layouts,
        customPresets,
      },
      migrated: false,
      fallbackUsed: false,
    };
  }

  // Case 2: V3 { version: 3, layout, activePreset? }
  if (parsed.version === 3 && isValidDockviewLayout(parsed.layout)) {
    const { pillar, focusActive } = normalizeLegacyPresetId(
      parsed.activePreset ?? parsed.activePillar
    );
    const cleanedLayout = stripCoreTabFromLayout(
      pillar === 'live'
        ? stripPanelFromDockviewLayout(parsed.layout, 'engineMatch').layout
        : parsed.layout
    );

    return {
      store: {
        schemaVersion: 4,
        activePillar: pillar,
        focusActive,
        layouts: { [pillar]: cleanedLayout },
        customPresets: [],
      },
      migrated: true,
      fallbackUsed: false,
    };
  }

  // Case 3: Raw Dockview layout directly { grid, panels }
  if (!('version' in parsed) && isValidDockviewLayout(parsed)) {
    return {
      store: {
        schemaVersion: 4,
        activePillar: 'analysis',
        focusActive: false,
        layouts: { analysis: stripCoreTabFromLayout(parsed) },
        customPresets: [],
      },
      migrated: true,
      fallbackUsed: false,
    };
  }

  // Case 4: Unknown / V1 / V2 / invalid layout
  return {
    store: createEmptyCustomLayoutStoreV4(),
    migrated: false,
    fallbackUsed: true,
  };
}
