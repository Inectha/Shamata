import type { DockviewApi, DockviewReadyEvent } from 'dockview';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PanelId } from '../components/StudioTopBar';
import { t } from '../core/i18n';
import {
  CUSTOM_LAYOUT_SCHEMA_VERSION,
  createNamedCustomPreset,
  deleteNamedCustomPreset,
  isValidDockviewLayout,
  migrateLayoutV3ToV4,
  normalizeLegacyPresetId,
  renameNamedCustomPreset,
  upsertNamedCustomPreset,
  type CustomLayoutStoreV4,
  type NamedCustomPresetV4,
} from '../core/layoutMigration';
import { applyShamataProfile, isShamataEngineConfig } from '../core/shamataProfiles';
import { STORAGE_KEYS } from '../core/storageKeys';
import type { EngineConfig, LanguageId, WorkspacePresetId } from '../types/chess';

export { CUSTOM_LAYOUT_SCHEMA_VERSION };
export type { CustomLayoutStoreV4, NamedCustomPresetV4 };

export function getPanelTitle(lang: LanguageId, id: PanelId): string {
  switch (id) {
    case 'board':
      return t(lang, 'panelBoard');
    case 'engines':
      return 'Engines';
    case 'studio':
      return lang === 'nl' ? 'Studio' : 'Shamata Studio';
    case 'story':
      return lang === 'nl' ? 'Verhaal' : 'Story';
    case 'tree':
      return t(lang, 'panelTree');
    case 'graph':
      return t(lang, 'panelGraph');
    case 'preparation':
      return 'DB & Repertoire';
    case 'play':
      return t(lang, 'panelPlay');
    case 'engineMatch':
      return 'Engine Match';
    case 'horizon':
      return 'Horizon';
    case 'database':
      return 'Database Browser';
    case 'opponentPrep':
      return lang === 'nl' ? 'Scout' : 'Opponent Scout';
    case 'repertoire':
      return 'Repertoire';
    case 'lichessBot':
      return 'Bot';
  }
}

function syncDockPanelTitles(api: DockviewApi, lang: LanguageId): void {
  const allIds: PanelId[] = [
    'board',
    'engines',
    'studio',
    'story',
    'tree',
    'graph',
    'preparation',
    'play',
    'engineMatch',
    'horizon',
    'database',
    'opponentPrep',
    'repertoire',
    'lichessBot',
  ];
  for (const id of allIds) {
    api.getPanel(id)?.api.setTitle(getPanelTitle(lang, id));
  }
  api.getPanel('lichessBotAccount')?.api.setTitle('Account');
  api
    .getPanel('lichessBotSettings')
    ?.api.setTitle(lang === 'nl' ? 'Bot-Instellingen' : 'Bot Settings');
  api.getPanel('lichessBotLogs')?.api.setTitle('Logs');
}

function persistLayoutStore(store: CustomLayoutStoreV4): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CUSTOM_LAYOUT, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function resolveRestorablePillarLayout(
  store: CustomLayoutStoreV4,
  currentPillar: WorkspacePresetId,
  allowInitialPillarFallback: boolean
): { pillar: WorkspacePresetId; layout: unknown } | null {
  const exact = store.layouts[currentPillar];
  if (isValidDockviewLayout(exact)) {
    return { pillar: currentPillar, layout: exact };
  }
  if (allowInitialPillarFallback) {
    const storeFallback = store.layouts[store.activePillar];
    if (isValidDockviewLayout(storeFallback)) {
      return { pillar: store.activePillar, layout: storeFallback };
    }
  }
  return null;
}

export function syncFocusBoardHeaderVisibility(api: DockviewApi, isFocusActive: boolean): void {
  const groups = api.groups ?? [];
  for (const g of groups) {
    if (!g?.header) continue;
    g.header.hidden = isFocusActive && g.panels.length === 1 && g.panels[0]?.id === 'board';
  }
}

export function openPanelOnDockviewApi(params: {
  api: DockviewApi;
  panelId: PanelId;
  lang: LanguageId;
  activePreset: WorkspacePresetId;
  focusActive: boolean;
  broadcastPresentationActive: boolean;
  applyWorkspacePreset?: (preset: WorkspacePresetId) => void;
  exitFocusMode: () => void;
}): void {
  const {
    api,
    panelId,
    lang,
    focusActive,
    broadcastPresentationActive,
    exitFocusMode,
  } = params;

  const shouldExitFocus = broadcastPresentationActive
    ? panelId !== 'board'
    : focusActive && panelId !== 'board' && panelId !== 'tree' && panelId !== 'engines';

  if (shouldExitFocus) {
    exitFocusMode();
  }

  const nextFocusActive = shouldExitFocus ? false : focusActive;

  const existing = api.getPanel(panelId);
  if (existing) {
    existing.api.setActive();
    syncFocusBoardHeaderVisibility(api, nextFocusActive);
    return;
  }

  const vw = Math.max(1080, window.innerWidth - 12);

  if (panelId === 'board') {
    if (api.panels.length > 0) {
      const added = api.addPanel({
        id: 'board',
        component: 'board',
        title: getPanelTitle(lang, 'board'),
        position: { direction: 'left' },
      });
      added.group?.api?.setSize?.({
        width: Math.round(vw * (nextFocusActive && !broadcastPresentationActive ? 0.62 : 0.4)),
      });
    } else {
      api.addPanel({
        id: 'board',
        component: 'board',
        title: getPanelTitle(lang, 'board'),
      });
    }
    syncFocusBoardHeaderVisibility(api, nextFocusActive);
    return;
  }

  if (panelId === 'tree') {
    if (api.panels.length > 0) {
      const added = api.addPanel({
        id: 'tree',
        component: 'tree',
        title: getPanelTitle(lang, 'tree'),
        position: { direction: 'right' },
      });
      added.group?.api?.setSize?.({ width: Math.max(312, Math.round(vw * 0.27)) });
    } else {
      api.addPanel({
        id: 'tree',
        component: 'tree',
        title: getPanelTitle(lang, 'tree'),
      });
    }
    syncFocusBoardHeaderVisibility(api, nextFocusActive);
    return;
  }

  const treePanel = api.getPanel('tree');
  const centerCandidates = [
    api.getPanel('preparation'),
    api.getPanel('studio'),
    api.getPanel('engines'),
    api.getPanel('play'),
    api.getPanel('lichessBot'),
  ];
  const anchor =
    centerCandidates.find((p) => p && (!treePanel || p.group !== treePanel.group)) ??
    api.getPanel('preparation') ??
    api.getPanel('studio') ??
    api.getPanel('engines') ??
    api.getPanel('play') ??
    api.getPanel('lichessBot') ??
    treePanel ??
    api.panels[0];

  // All panels are closable & draggable
  api.addPanel({
    id: panelId,
    component: panelId,
    title: getPanelTitle(lang, panelId),
    position: anchor ? { referencePanel: anchor, direction: 'within' } : undefined,
  });
  syncFocusBoardHeaderVisibility(api, nextFocusActive);
}

export interface UseDockviewWorkspaceDeps {
  lang: LanguageId;
  langRef: React.MutableRefObject<LanguageId>;
  setEngineConfigs: React.Dispatch<React.SetStateAction<EngineConfig[]>>;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

export interface UseDockviewWorkspaceResult {
  dockReady: boolean;
  activePreset: WorkspacePresetId;
  focusActive: boolean;
  broadcastPresentationActive: boolean;
  openPanelIds: ReadonlySet<string>;
  hasCustomSavedLayout: boolean;
  customPresets: NamedCustomPresetV4[];
  handleOpenPanel: (panelId: PanelId) => void;
  togglePanelInWorkspace: (panelId: PanelId) => void;
  openPanelIfDockReady: (panelId: PanelId) => boolean;
  applyWorkspacePreset: (preset: WorkspacePresetId) => void;
  resetActiveWorkspace: () => void;
  toggleFocusMode: (force?: boolean) => void;
  toggleBroadcastPresentation: (force?: boolean) => void;
  restoreCustomLayoutOnApi: (api: DockviewApi, silent?: boolean) => boolean;
  handleDockReady: (event: DockviewReadyEvent) => void;
  handleSaveCustomLayout: () => void;
  handleRestoreCustomLayout: () => void;
  saveNamedCustomPreset: (name: string) => NamedCustomPresetV4 | null;
  applyNamedCustomPreset: (id: string) => boolean;
  renameNamedCustomPreset: (id: string, newName: string) => void;
  overwriteNamedCustomPreset: (id: string) => void;
  deleteNamedCustomPreset: (id: string) => void;
}

export function useDockviewWorkspace(
  deps: UseDockviewWorkspaceDeps
): UseDockviewWorkspaceResult {
  const { lang, langRef, setEngineConfigs, showToast } = deps;

  const dockApiRef = useRef<DockviewApi | null>(null);
  const dockDisposablesRef = useRef<Array<{ dispose: () => void }>>([]);
  const [dockReady, setDockReady] = useState(false);
  const [openPanelIds, setOpenPanelIds] = useState<ReadonlySet<string>>(() => new Set());

  const syncOpenPanelIds = useCallback((api: DockviewApi) => {
    const next = new Set(api.panels.map((p) => p.id));
    setOpenPanelIds((prev) => {
      if (prev.size === next.size) {
        let same = true;
        for (const id of next) {
          if (!prev.has(id)) {
            same = false;
            break;
          }
        }
        if (same) return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      for (const d of dockDisposablesRef.current) {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      }
      dockDisposablesRef.current = [];
    };
  }, []);

  const initialMigrationRef = useRef<ReturnType<typeof migrateLayoutV3ToV4> | null>(null);
  if (initialMigrationRef.current === null) {
    let rawCustomLayout: string | null = null;
    try {
      rawCustomLayout = localStorage.getItem(STORAGE_KEYS.CUSTOM_LAYOUT);
    } catch {
      rawCustomLayout = null;
    }
    const migratedRes = migrateLayoutV3ToV4(rawCustomLayout);
    if (migratedRes.migrated) {
      persistLayoutStore(migratedRes.store);
    }
    initialMigrationRef.current = migratedRes;
  }

  const layoutStoreRef = useRef<CustomLayoutStoreV4>(initialMigrationRef.current.store);
  const pendingMigrationNoticeRef = useRef<boolean>(initialMigrationRef.current.migrated);
  const preFocusLayoutRef = useRef<unknown | null>(null);

  const [initialSessionState] = useState<{
    pillar: WorkspacePresetId;
    focusActive: boolean;
  }>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LAST_SESSION);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          activePreset?: unknown;
          focusActive?: unknown;
        };
        if (parsed?.activePreset !== undefined) {
          const norm = normalizeLegacyPresetId(parsed.activePreset);
          return {
            pillar: norm.pillar,
            focusActive:
              typeof parsed.focusActive === 'boolean' ? parsed.focusActive : norm.focusActive,
          };
        }
      }
    } catch {
      // ignore
    }
    return {
      pillar: initialMigrationRef.current?.store.activePillar ?? 'analysis',
      focusActive: initialMigrationRef.current?.store.focusActive ?? false,
    };
  });

  const [activePreset, setActivePreset] = useState<WorkspacePresetId>(initialSessionState.pillar);
  const activePresetRef = useRef<WorkspacePresetId>(initialSessionState.pillar);
  activePresetRef.current = activePreset;

  const [focusActive, setFocusActive] = useState<boolean>(initialSessionState.focusActive);
  const focusActiveRef = useRef<boolean>(initialSessionState.focusActive);
  focusActiveRef.current = focusActive;

  const [broadcastPresentationActive, setBroadcastPresentationActive] = useState<boolean>(false);
  const broadcastPresentationRef = useRef<boolean>(false);
  broadcastPresentationRef.current = broadcastPresentationActive;

  const [customPresets, setCustomPresets] = useState<NamedCustomPresetV4[]>(
    () => layoutStoreRef.current.customPresets
  );

  const [hasCustomSavedLayout, setHasCustomSavedLayout] = useState<boolean>(() => {
    const st = layoutStoreRef.current;
    return Object.keys(st.layouts).length > 0 || st.customPresets.length > 0;
  });

  // Live-update Dockview panel titles when language changes
  useEffect(() => {
    const api = dockApiRef.current;
    if (!api) return;
    syncDockPanelTitles(api, lang);
  }, [lang]);

  const buildPillarLayoutOnApi = useCallback(
    (api: DockviewApi, preset: WorkspacePresetId, curLang: LanguageId) => {
      api.clear();

      const vw = Math.max(1080, window.innerWidth - 12);
      const vh = Math.max(660, window.innerHeight - 48);
      const dockInnerW = Math.max(1062, window.innerWidth - 18);
      const graphHeight = Math.max(138, Math.min(176, Math.round(vh * 0.21)));

      if (preset === 'analysis') {
        setEngineConfigs((prev) =>
          prev.map((c) => {
            if (!isShamataEngineConfig(c)) return c;
            const patched =
              c.customOptions?.HumanMode && c.customOptions?.BroadcastJson
                ? {
                    ...c,
                    customOptions: {
                      ...c.customOptions,
                      Style: c.customOptions?.Style ?? 'Practical',
                    },
                  }
                : applyShamataProfile(c, 'studio');
            return { ...patched, enabled: true };
          })
        );
        const boardP = api.addPanel({
          id: 'board',
          component: 'board',
          title: getPanelTitle(curLang, 'board'),
        });
        const studioP = api.addPanel({
          id: 'studio',
          component: 'studio',
          title: getPanelTitle(curLang, 'studio'),
          position: { referencePanel: boardP, direction: 'right' },
        });
        api.addPanel({
          id: 'story',
          component: 'story',
          title: getPanelTitle(curLang, 'story'),
          position: { referencePanel: studioP, direction: 'within' },
        });
        api.addPanel({
          id: 'engines',
          component: 'engines',
          title: getPanelTitle(curLang, 'engines'),
          position: { referencePanel: studioP, direction: 'within' },
        });
        studioP.api.setActive();
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          position: { referencePanel: studioP, direction: 'right' },
        });
        treeP.api.setActive();
        const graphP = api.addPanel({
          id: 'graph',
          component: 'graph',
          title: getPanelTitle(curLang, 'graph'),
          position: { referencePanel: studioP, direction: 'below' },
        });
        const treeW = Math.max(312, Math.round(vw * 0.27));
        const boardW = Math.min(Math.round(vw * 0.4), dockInnerW - treeW - 260);
        boardP.group.api.setSize({ width: boardW });
        treeP.group.api.setSize({ width: treeW });
        graphP.group.api.setSize({ height: graphHeight });
      } else if (preset === 'prep') {
        const boardP = api.addPanel({
          id: 'board',
          component: 'board',
          title: getPanelTitle(curLang, 'board'),
        });
        const prepP = api.addPanel({
          id: 'preparation',
          component: 'preparation',
          title: getPanelTitle(curLang, 'preparation'),
          position: { referencePanel: boardP, direction: 'right' },
        });
        api.addPanel({
          id: 'repertoire',
          component: 'repertoire',
          title: getPanelTitle(curLang, 'repertoire'),
          position: { referencePanel: prepP, direction: 'within' },
        });
        prepP.api.setActive();
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          position: { referencePanel: prepP, direction: 'right' },
        });
        api.addPanel({
          id: 'engines',
          component: 'engines',
          title: getPanelTitle(curLang, 'engines'),
          position: { referencePanel: treeP, direction: 'within' },
        });
        treeP.api.setActive();
        const treeW = Math.max(312, Math.round(vw * 0.26));
        const boardW = Math.min(Math.round(vw * 0.39), dockInnerW - treeW - 340);
        boardP.group.api.setSize({ width: boardW });
        treeP.group.api.setSize({ width: treeW });
      } else if (preset === 'arena') {
        const boardP = api.addPanel({
          id: 'board',
          component: 'board',
          title: getPanelTitle(curLang, 'board'),
        });
        const playP = api.addPanel({
          id: 'play',
          component: 'play',
          title: getPanelTitle(curLang, 'play'),
          position: { referencePanel: boardP, direction: 'right' },
        });
        api.addPanel({
          id: 'engineMatch',
          component: 'engineMatch',
          title: getPanelTitle(curLang, 'engineMatch'),
          position: { referencePanel: playP, direction: 'within' },
        });
        playP.api.setActive();
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          position: { referencePanel: playP, direction: 'right' },
        });
        const treeW = Math.max(312, Math.round(vw * 0.25));
        const boardW = Math.min(Math.round(vw * 0.46), dockInnerW - treeW - 260);
        boardP.group.api.setSize({ width: boardW });
        treeP.group.api.setSize({ width: treeW });
      } else if (preset === 'live') {
        const boardP = api.addPanel({
          id: 'board',
          component: 'board',
          title: getPanelTitle(curLang, 'board'),
        });
        const cockpitP = api.addPanel({
          id: 'lichessBot',
          component: 'lichessBotCockpit',
          title: getPanelTitle(curLang, 'lichessBot'),
          position: { referencePanel: boardP, direction: 'right' },
        });
        api.addPanel({
          id: 'lichessBotAccount',
          component: 'lichessBotAccount',
          title: 'Account',
          position: { referencePanel: cockpitP, direction: 'within' },
        });
        api.addPanel({
          id: 'lichessBotSettings',
          component: 'lichessBotSettings',
          title: curLang === 'nl' ? 'Bot-Instellingen' : 'Bot Settings',
          position: { referencePanel: cockpitP, direction: 'within' },
        });
        api.addPanel({
          id: 'lichessBotLogs',
          component: 'lichessBotLogs',
          title: 'Logs',
          position: { referencePanel: cockpitP, direction: 'within' },
        });
        cockpitP.api.setActive();
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          position: { referencePanel: cockpitP, direction: 'right' },
        });
        const treeW = Math.max(312, Math.round(vw * 0.25));
        const boardW = Math.min(Math.round(vw * 0.4), dockInnerW - treeW - 364);
        boardP.group.api.setSize({ width: boardW });
        treeP.group.api.setSize({ width: treeW });
      }
      syncFocusBoardHeaderVisibility(api, false);
      syncOpenPanelIds(api);
    },
    [setEngineConfigs, syncOpenPanelIds]
  );

  const buildFocusLayoutOnApi = useCallback(
    (api: DockviewApi, curLang: LanguageId, isBroadcastPresentation: boolean) => {
      api.clear();
      const vw = Math.max(1080, window.innerWidth - 12);
      const boardP = api.addPanel({
        id: 'board',
        component: 'board',
        title: getPanelTitle(curLang, 'board'),
      });
      boardP.group.header.hidden = true;
      if (isBroadcastPresentation) {
        syncFocusBoardHeaderVisibility(api, true);
        syncOpenPanelIds(api);
        return;
      }
      const treeP = api.addPanel({
        id: 'tree',
        component: 'tree',
        title: getPanelTitle(curLang, 'tree'),
        position: { referencePanel: boardP, direction: 'right' },
      });
      api.addPanel({
        id: 'engines',
        component: 'engines',
        title: getPanelTitle(curLang, 'engines'),
        position: { referencePanel: treeP, direction: 'within' },
      });
      treeP.api.setActive();
      const treeW = Math.max(360, Math.round(vw * 0.34));
      const boardW = Math.max(
        480,
        Math.min(Math.round(vw * 0.66), Math.max(1065, window.innerWidth - 15) - treeW)
      );
      boardP.group.api.setSize({ width: boardW });
      treeP.group.api.setSize({ width: treeW });
      syncFocusBoardHeaderVisibility(api, true);
      syncOpenPanelIds(api);
    },
    [syncOpenPanelIds]
  );

  const applyWorkspacePreset = useCallback(
    (preset: WorkspacePresetId) => {
      const api = dockApiRef.current;
      if (!api) return;
      preFocusLayoutRef.current = null;
      setActivePreset(preset);
      activePresetRef.current = preset;
      setFocusActive(false);
      focusActiveRef.current = false;
      setBroadcastPresentationActive(false);
      broadcastPresentationRef.current = false;
      buildPillarLayoutOnApi(api, preset, langRef.current);
    },
    [buildPillarLayoutOnApi, langRef]
  );

  const resetActiveWorkspace = useCallback(() => {
    applyWorkspacePreset(activePresetRef.current);
  }, [applyWorkspacePreset]);

  const toggleFocusMode = useCallback(
    (force?: boolean) => {
      const api = dockApiRef.current;
      const next = typeof force === 'boolean' ? force : !focusActiveRef.current;
      if (next === focusActiveRef.current) return;

      if (next) {
        if (api && !focusActiveRef.current) {
          try {
            preFocusLayoutRef.current = api.toJSON();
          } catch {
            preFocusLayoutRef.current = null;
          }
        }
        setFocusActive(true);
        focusActiveRef.current = true;
        if (api) {
          buildFocusLayoutOnApi(api, langRef.current, broadcastPresentationRef.current);
        }
      } else {
        setFocusActive(false);
        focusActiveRef.current = false;
        setBroadcastPresentationActive(false);
        broadcastPresentationRef.current = false;
        if (api) {
          const savedPreFocus = preFocusLayoutRef.current;
          preFocusLayoutRef.current = null;
          if (isValidDockviewLayout(savedPreFocus)) {
            try {
              api.fromJSON(savedPreFocus as unknown as Parameters<DockviewApi['fromJSON']>[0]);
              if (api.panels.length > 0) {
                syncFocusBoardHeaderVisibility(api, false);
                syncDockPanelTitles(api, langRef.current);
                syncOpenPanelIds(api);
                return;
              }
            } catch {
              // fall back to active pillar layout
            }
          }
          buildPillarLayoutOnApi(api, activePresetRef.current, langRef.current);
        }
      }
    },
    [buildFocusLayoutOnApi, buildPillarLayoutOnApi, langRef, syncOpenPanelIds]
  );

  const toggleBroadcastPresentation = useCallback(
    (force?: boolean) => {
      const curPillar = activePresetRef.current;
      if (curPillar !== 'analysis' && curPillar !== 'live') {
        if (broadcastPresentationRef.current) {
          setBroadcastPresentationActive(false);
          broadcastPresentationRef.current = false;
        }
        return;
      }
      const next = typeof force === 'boolean' ? force : !broadcastPresentationRef.current;
      const api = dockApiRef.current;
      if (next) {
        if (api && !focusActiveRef.current) {
          try {
            preFocusLayoutRef.current = api.toJSON();
          } catch {
            preFocusLayoutRef.current = null;
          }
        }
        setBroadcastPresentationActive(true);
        broadcastPresentationRef.current = true;
        setFocusActive(true);
        focusActiveRef.current = true;
        if (api) {
          buildFocusLayoutOnApi(api, langRef.current, true);
        }
      } else {
        setBroadcastPresentationActive(false);
        broadcastPresentationRef.current = false;
        setFocusActive(false);
        focusActiveRef.current = false;
        if (api) {
          const savedPreFocus = preFocusLayoutRef.current;
          preFocusLayoutRef.current = null;
          if (isValidDockviewLayout(savedPreFocus)) {
            try {
              api.fromJSON(savedPreFocus as unknown as Parameters<DockviewApi['fromJSON']>[0]);
              if (api.panels.length > 0) {
                syncFocusBoardHeaderVisibility(api, false);
                syncDockPanelTitles(api, langRef.current);
                syncOpenPanelIds(api);
                return;
              }
            } catch {
              // fall back to active pillar layout
            }
          }
          buildPillarLayoutOnApi(api, curPillar, langRef.current);
        }
      }
    },
    [buildFocusLayoutOnApi, buildPillarLayoutOnApi, langRef, syncOpenPanelIds]
  );

  const handleOpenPanel = useCallback(
    (panelId: PanelId) => {
      const api = dockApiRef.current;
      if (!api) return;
      openPanelOnDockviewApi({
        api,
        panelId,
        lang: langRef.current,
        activePreset: activePresetRef.current,
        focusActive: focusActiveRef.current,
        broadcastPresentationActive: broadcastPresentationRef.current,
        applyWorkspacePreset,
        exitFocusMode: () => toggleFocusMode(false),
      });
      syncOpenPanelIds(api);
    },
    [applyWorkspacePreset, langRef, syncOpenPanelIds, toggleFocusMode]
  );

  const togglePanelInWorkspace = useCallback(
    (panelId: PanelId) => {
      const api = dockApiRef.current;
      if (!api) return;
      const existing = api.getPanel(panelId);
      if (existing) {
        existing.api.close();
        syncOpenPanelIds(api);
        syncFocusBoardHeaderVisibility(api, focusActiveRef.current);
        return;
      }
      handleOpenPanel(panelId);
    },
    [handleOpenPanel, syncOpenPanelIds]
  );

  const openPanelIfDockReady = useCallback(
    (panelId: PanelId): boolean => {
      if (!dockApiRef.current) return false;
      handleOpenPanel(panelId);
      return true;
    },
    [handleOpenPanel]
  );

  const restoreCustomLayoutOnApi = useCallback(
    (api: DockviewApi, silent = false): boolean => {
      const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_LAYOUT);
      if (!raw) return false;
      const migratedRes = migrateLayoutV3ToV4(raw);
      if (migratedRes.fallbackUsed) return false;
      layoutStoreRef.current = migratedRes.store;
      if (migratedRes.migrated) {
        persistLayoutStore(migratedRes.store);
      }

      const resolved = resolveRestorablePillarLayout(
        migratedRes.store,
        activePresetRef.current,
        silent
      );
      if (!resolved) {
        return false;
      }

      try {
        api.fromJSON(resolved.layout as unknown as Parameters<DockviewApi['fromJSON']>[0]);
        if (api.panels.length === 0) {
          return false;
        }
        syncFocusBoardHeaderVisibility(api, false);
        if (resolved.pillar !== activePresetRef.current) {
          activePresetRef.current = resolved.pillar;
          setActivePreset(resolved.pillar);
        }
        syncDockPanelTitles(api, langRef.current);
        syncOpenPanelIds(api);
        if (!silent) {
          showToast(
            lang === 'nl' ? 'Bewaarde indeling hersteld.' : 'Saved workspace layout restored.',
            'info'
          );
        }
        return true;
      } catch {
        return false;
      }
    },
    [lang, langRef, showToast, syncOpenPanelIds]
  );

  const handleDockReady = useCallback(
    (event: DockviewReadyEvent) => {
      for (const d of dockDisposablesRef.current) {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      }
      const api = event.api;
      dockApiRef.current = api;
      dockDisposablesRef.current = [
        api.onDidAddPanel(() => {
          syncOpenPanelIds(api);
          syncFocusBoardHeaderVisibility(api, focusActiveRef.current);
        }),
        api.onDidRemovePanel(() => {
          syncOpenPanelIds(api);
          syncFocusBoardHeaderVisibility(api, focusActiveRef.current);
        }),
        api.onDidMovePanel(() => {
          syncFocusBoardHeaderVisibility(api, focusActiveRef.current);
        }),
        api.onDidLayoutFromJSON(() => {
          syncOpenPanelIds(api);
          syncFocusBoardHeaderVisibility(api, focusActiveRef.current);
        }),
      ];
      setDockReady(true);

      if (pendingMigrationNoticeRef.current) {
        pendingMigrationNoticeRef.current = false;
        showToast(t(langRef.current, 'layoutMigratedNotice'), 'info');
      }

      if (focusActiveRef.current) {
        buildFocusLayoutOnApi(api, langRef.current, broadcastPresentationRef.current);
        return;
      }

      if (localStorage.getItem(STORAGE_KEYS.CUSTOM_LAYOUT)) {
        const restored = restoreCustomLayoutOnApi(api, true);
        if (restored) return;
      }
      buildPillarLayoutOnApi(api, activePresetRef.current, langRef.current);
    },
    [
      buildFocusLayoutOnApi,
      buildPillarLayoutOnApi,
      langRef,
      restoreCustomLayoutOnApi,
      showToast,
      syncOpenPanelIds,
    ]
  );

  const handleSaveCustomLayout = useCallback(() => {
    const api = dockApiRef.current;
    if (!api) return;
    const nextStore: CustomLayoutStoreV4 = {
      ...layoutStoreRef.current,
      schemaVersion: CUSTOM_LAYOUT_SCHEMA_VERSION,
      activePillar: activePresetRef.current,
      focusActive: focusActiveRef.current,
      layouts: {
        ...layoutStoreRef.current.layouts,
        [activePresetRef.current]: api.toJSON(),
      },
    };
    layoutStoreRef.current = nextStore;
    persistLayoutStore(nextStore);
    setHasCustomSavedLayout(true);
    showToast(
      lang === 'nl' ? 'Werkbank-indeling bewaard.' : 'Workspace layout saved.',
      'success'
    );
  }, [lang, showToast]);

  const handleRestoreCustomLayout = useCallback(() => {
    const api = dockApiRef.current;
    if (!api) return;
    if (!restoreCustomLayoutOnApi(api, false)) {
      applyWorkspacePreset(activePresetRef.current);
    }
  }, [applyWorkspacePreset, restoreCustomLayoutOnApi]);

  const saveNamedCustomPreset = useCallback(
    (name: string): NamedCustomPresetV4 | null => {
      const api = dockApiRef.current;
      if (!api) return null;
      const preset = createNamedCustomPreset({
        name,
        basePillar: activePresetRef.current,
        focusActive: focusActiveRef.current,
        layout: api.toJSON(),
      });
      if (!preset) return null;
      const nextStore = upsertNamedCustomPreset(layoutStoreRef.current, preset);
      layoutStoreRef.current = nextStore;
      persistLayoutStore(nextStore);
      setCustomPresets(nextStore.customPresets);
      setHasCustomSavedLayout(true);
      showToast(t(langRef.current, 'namedPresetSavedToast'), 'success');
      return preset;
    },
    [langRef, showToast]
  );

  const applyNamedCustomPreset = useCallback(
    (id: string): boolean => {
      const api = dockApiRef.current;
      const preset = layoutStoreRef.current.customPresets.find((p) => p.id === id);
      if (!api || !preset) return false;

      try {
        if (!isValidDockviewLayout(preset.layout)) {
          throw new Error('Invalid custom preset layout');
        }
        setFocusActive(preset.focusActive);
        focusActiveRef.current = preset.focusActive;
        api.fromJSON(preset.layout as unknown as Parameters<DockviewApi['fromJSON']>[0]);
        if (api.panels.length === 0) {
          throw new Error('Empty custom preset layout');
        }
        syncFocusBoardHeaderVisibility(api, preset.focusActive);
        setActivePreset(preset.basePillar);
        activePresetRef.current = preset.basePillar;
        setBroadcastPresentationActive(false);
        broadcastPresentationRef.current = false;
        syncDockPanelTitles(api, langRef.current);
        syncOpenPanelIds(api);
        return true;
      } catch {
        applyWorkspacePreset(preset.basePillar);
        showToast(t(langRef.current, 'namedPresetFallbackToast'), 'info');
        return false;
      }
    },
    [applyWorkspacePreset, langRef, showToast, syncOpenPanelIds]
  );

  const renameNamedCustomPresetHandler = useCallback((id: string, newName: string) => {
    const nextStore = renameNamedCustomPreset(layoutStoreRef.current, id, newName);
    layoutStoreRef.current = nextStore;
    persistLayoutStore(nextStore);
    setCustomPresets(nextStore.customPresets);
  }, []);

  const overwriteNamedCustomPreset = useCallback(
    (id: string) => {
      const api = dockApiRef.current;
      const existing = layoutStoreRef.current.customPresets.find((p) => p.id === id);
      if (!api || !existing) return;
      const updated = createNamedCustomPreset({
        id: existing.id,
        name: existing.name,
        basePillar: activePresetRef.current,
        focusActive: focusActiveRef.current,
        layout: api.toJSON(),
      });
      if (!updated) return;
      const nextStore = upsertNamedCustomPreset(layoutStoreRef.current, updated);
      layoutStoreRef.current = nextStore;
      persistLayoutStore(nextStore);
      setCustomPresets(nextStore.customPresets);
      showToast(t(langRef.current, 'namedPresetSavedToast'), 'success');
    },
    [langRef, showToast]
  );

  const deleteNamedCustomPresetHandler = useCallback((id: string) => {
    const nextStore = deleteNamedCustomPreset(layoutStoreRef.current, id);
    layoutStoreRef.current = nextStore;
    persistLayoutStore(nextStore);
    setCustomPresets(nextStore.customPresets);
    setHasCustomSavedLayout(
      Object.keys(nextStore.layouts).length > 0 || nextStore.customPresets.length > 0
    );
  }, []);

  return {
    dockReady,
    activePreset,
    focusActive,
    broadcastPresentationActive,
    openPanelIds,
    hasCustomSavedLayout,
    customPresets,
    handleOpenPanel,
    togglePanelInWorkspace,
    openPanelIfDockReady,
    applyWorkspacePreset,
    resetActiveWorkspace,
    toggleFocusMode,
    toggleBroadcastPresentation,
    restoreCustomLayoutOnApi,
    handleDockReady,
    handleSaveCustomLayout,
    handleRestoreCustomLayout,
    saveNamedCustomPreset,
    applyNamedCustomPreset,
    renameNamedCustomPreset: renameNamedCustomPresetHandler,
    overwriteNamedCustomPreset,
    deleteNamedCustomPreset: deleteNamedCustomPresetHandler,
  };
}
