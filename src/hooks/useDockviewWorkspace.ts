import type { DockviewApi, DockviewReadyEvent } from 'dockview';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PanelId } from '../components/StudioTopBar';
import { t } from '../core/i18n';
import { applyShamataProfile, isShamataEngineConfig } from '../core/shamataProfiles';
import { STORAGE_KEYS } from '../core/storageKeys';
import type { EngineConfig, LanguageId, WorkspacePresetId } from '../types/chess';

export const CUSTOM_LAYOUT_SCHEMA_VERSION = 3;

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
      return 'Bot Cockpit';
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
  api.getPanel('lichessBotLogs')?.api.setTitle(lang === 'nl' ? 'Logboek' : 'Logs');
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
  hasCustomSavedLayout: boolean;
  handleOpenPanel: (panelId: PanelId) => void;
  openPanelIfDockReady: (panelId: PanelId) => boolean;
  applyWorkspacePreset: (preset: WorkspacePresetId) => void;
  restoreCustomLayoutOnApi: (api: DockviewApi, silent?: boolean) => boolean;
  handleDockReady: (event: DockviewReadyEvent) => void;
  handleSaveCustomLayout: () => void;
  handleRestoreCustomLayout: () => void;
}

export function useDockviewWorkspace(
  deps: UseDockviewWorkspaceDeps
): UseDockviewWorkspaceResult {
  const { lang, langRef, setEngineConfigs, showToast } = deps;

  const dockApiRef = useRef<DockviewApi | null>(null);
  const [dockReady, setDockReady] = useState(false);

  const [activePreset, setActivePreset] = useState<WorkspacePresetId>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LAST_SESSION);
      if (raw) {
        const parsed = JSON.parse(raw) as { activePreset?: WorkspacePresetId };
        if (parsed?.activePreset) return parsed.activePreset;
      }
    } catch {
      // ignore
    }
    return 'studio';
  });

  const [hasCustomSavedLayout, setHasCustomSavedLayout] = useState<boolean>(() =>
    Boolean(localStorage.getItem(STORAGE_KEYS.CUSTOM_LAYOUT))
  );

  // Live-update Dockview panel titles when language changes
  useEffect(() => {
    const api = dockApiRef.current;
    if (!api) return;
    syncDockPanelTitles(api, lang);
  }, [lang]);

  const handleOpenPanel = useCallback((panelId: PanelId) => {
    const api = dockApiRef.current;
    if (!api) return;
    const existing = api.getPanel(panelId);
    if (existing) {
      existing.api.setActive();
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
    const isOnDemandClosable =
      panelId === 'horizon' ||
      panelId === 'database' ||
      panelId === 'opponentPrep' ||
      panelId === 'repertoire' ||
      panelId === 'engineMatch';
    api.addPanel({
      id: panelId,
      component: panelId,
      title: getPanelTitle(langRef.current, panelId),
      ...(isOnDemandClosable ? {} : { tabComponent: 'coreTab' }),
      position: anchor ? { referencePanel: anchor, direction: 'within' } : undefined,
    });
  }, []);

  const openPanelIfDockReady = useCallback(
    (panelId: PanelId): boolean => {
      if (!dockApiRef.current) return false;
      handleOpenPanel(panelId);
      return true;
    },
    [handleOpenPanel]
  );

  const applyWorkspacePreset = useCallback(
    (preset: WorkspacePresetId) => {
      const api = dockApiRef.current;
      if (!api) return;
      const curLang = langRef.current;
      setActivePreset(preset);
      api.clear();

      const vw = Math.max(1080, window.innerWidth - 12);
      const vh = Math.max(660, window.innerHeight - 48);
      const dockInnerW = Math.max(1062, window.innerWidth - 18);
      const graphHeight = Math.max(138, Math.min(176, Math.round(vh * 0.21)));

      if (preset === 'analysis') {
        const boardP = api.addPanel({
          id: 'board',
          component: 'board',
          title: getPanelTitle(curLang, 'board'),
          tabComponent: 'coreTab',
        });
        const enginesP = api.addPanel({
          id: 'engines',
          component: 'engines',
          title: getPanelTitle(curLang, 'engines'),
          tabComponent: 'coreTab',
          position: { referencePanel: boardP, direction: 'right' },
        });
        api.addPanel({
          id: 'studio',
          component: 'studio',
          title: getPanelTitle(curLang, 'studio'),
          tabComponent: 'coreTab',
          position: { referencePanel: enginesP, direction: 'within' },
        });
        enginesP.api.setActive();
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          tabComponent: 'coreTab',
          position: { referencePanel: enginesP, direction: 'right' },
        });
        api.addPanel({
          id: 'preparation',
          component: 'preparation',
          title: getPanelTitle(curLang, 'preparation'),
          tabComponent: 'coreTab',
          position: { referencePanel: treeP, direction: 'within' },
        });
        treeP.api.setActive();
        const graphP = api.addPanel({
          id: 'graph',
          component: 'graph',
          title: getPanelTitle(curLang, 'graph'),
          tabComponent: 'coreTab',
          position: { referencePanel: enginesP, direction: 'below' },
        });
        const treeW = Math.max(312, Math.round(vw * 0.27));
        const boardW = Math.min(Math.round(vw * 0.4), dockInnerW - treeW - 240);
        boardP.group.api.setSize({ width: boardW });
        treeP.group.api.setSize({ width: treeW });
        graphP.group.api.setSize({ height: graphHeight });
      } else if (preset === 'studio') {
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
          tabComponent: 'coreTab',
        });
        const studioP = api.addPanel({
          id: 'studio',
          component: 'studio',
          title: getPanelTitle(curLang, 'studio'),
          tabComponent: 'coreTab',
          position: { referencePanel: boardP, direction: 'right' },
        });
        api.addPanel({
          id: 'story',
          component: 'story',
          title: getPanelTitle(curLang, 'story'),
          tabComponent: 'coreTab',
          position: { referencePanel: studioP, direction: 'within' },
        });
        api.addPanel({
          id: 'engines',
          component: 'engines',
          title: getPanelTitle(curLang, 'engines'),
          tabComponent: 'coreTab',
          position: { referencePanel: studioP, direction: 'within' },
        });
        studioP.api.setActive();
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          tabComponent: 'coreTab',
          position: { referencePanel: studioP, direction: 'right' },
        });
        api.addPanel({
          id: 'preparation',
          component: 'preparation',
          title: getPanelTitle(curLang, 'preparation'),
          tabComponent: 'coreTab',
          position: { referencePanel: treeP, direction: 'within' },
        });
        treeP.api.setActive();
        const graphP = api.addPanel({
          id: 'graph',
          component: 'graph',
          title: getPanelTitle(curLang, 'graph'),
          tabComponent: 'coreTab',
          position: { referencePanel: studioP, direction: 'below' },
        });
        const treeW = Math.max(312, Math.round(vw * 0.27));
        const boardW = Math.min(Math.round(vw * 0.4), dockInnerW - treeW - 260);
        boardP.group.api.setSize({ width: boardW });
        treeP.group.api.setSize({ width: treeW });
        graphP.group.api.setSize({ height: graphHeight });
      } else if (preset === 'focus') {
        const boardP = api.addPanel({
          id: 'board',
          component: 'board',
          title: getPanelTitle(curLang, 'board'),
          tabComponent: 'coreTab',
        });
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          tabComponent: 'coreTab',
          position: { referencePanel: boardP, direction: 'right' },
        });
        api.addPanel({
          id: 'engines',
          component: 'engines',
          title: getPanelTitle(curLang, 'engines'),
          tabComponent: 'coreTab',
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
      } else if (preset === 'preparation') {
        const boardP = api.addPanel({
          id: 'board',
          component: 'board',
          title: getPanelTitle(curLang, 'board'),
          tabComponent: 'coreTab',
        });
        const prepP = api.addPanel({
          id: 'preparation',
          component: 'preparation',
          title: getPanelTitle(curLang, 'preparation'),
          tabComponent: 'coreTab',
          position: { referencePanel: boardP, direction: 'right' },
        });
        api.addPanel({
          id: 'database',
          component: 'database',
          title: getPanelTitle(curLang, 'database'),
          tabComponent: 'coreTab',
          position: { referencePanel: prepP, direction: 'within' },
        });
        api.addPanel({
          id: 'repertoire',
          component: 'repertoire',
          title: getPanelTitle(curLang, 'repertoire'),
          tabComponent: 'coreTab',
          position: { referencePanel: prepP, direction: 'within' },
        });
        prepP.api.setActive();
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          tabComponent: 'coreTab',
          position: { referencePanel: prepP, direction: 'right' },
        });
        api.addPanel({
          id: 'engines',
          component: 'engines',
          title: getPanelTitle(curLang, 'engines'),
          tabComponent: 'coreTab',
          position: { referencePanel: treeP, direction: 'within' },
        });
        treeP.api.setActive();
        const treeW = Math.max(312, Math.round(vw * 0.26));
        const boardW = Math.min(Math.round(vw * 0.39), dockInnerW - treeW - 340);
        boardP.group.api.setSize({ width: boardW });
        treeP.group.api.setSize({ width: treeW });
      } else if (preset === 'play') {
        const boardP = api.addPanel({
          id: 'board',
          component: 'board',
          title: getPanelTitle(curLang, 'board'),
          tabComponent: 'coreTab',
        });
        const playP = api.addPanel({
          id: 'play',
          component: 'play',
          title: getPanelTitle(curLang, 'play'),
          tabComponent: 'coreTab',
          position: { referencePanel: boardP, direction: 'right' },
        });
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          tabComponent: 'coreTab',
          position: { referencePanel: playP, direction: 'right' },
        });
        const treeW = Math.max(312, Math.round(vw * 0.25));
        const boardW = Math.min(Math.round(vw * 0.46), dockInnerW - treeW - 260);
        boardP.group.api.setSize({ width: boardW });
        treeP.group.api.setSize({ width: treeW });
      } else if (preset === 'lichess-bot') {
        const boardP = api.addPanel({
          id: 'board',
          component: 'board',
          title: getPanelTitle(curLang, 'board'),
          tabComponent: 'coreTab',
        });
        const cockpitP = api.addPanel({
          id: 'lichessBot',
          component: 'lichessBotCockpit',
          title: getPanelTitle(curLang, 'lichessBot'),
          tabComponent: 'coreTab',
          position: { referencePanel: boardP, direction: 'right' },
        });
        api.addPanel({
          id: 'lichessBotAccount',
          component: 'lichessBotAccount',
          title: 'Account',
          tabComponent: 'coreTab',
          position: { referencePanel: cockpitP, direction: 'within' },
        });
        api.addPanel({
          id: 'lichessBotSettings',
          component: 'lichessBotSettings',
          title: curLang === 'nl' ? 'Bot-Instellingen' : 'Bot Settings',
          tabComponent: 'coreTab',
          position: { referencePanel: cockpitP, direction: 'within' },
        });
        api.addPanel({
          id: 'lichessBotLogs',
          component: 'lichessBotLogs',
          title: curLang === 'nl' ? 'Logboek' : 'Logs',
          tabComponent: 'coreTab',
          position: { referencePanel: cockpitP, direction: 'within' },
        });
        cockpitP.api.setActive();
        const treeP = api.addPanel({
          id: 'tree',
          component: 'tree',
          title: getPanelTitle(curLang, 'tree'),
          tabComponent: 'coreTab',
          position: { referencePanel: cockpitP, direction: 'right' },
        });
        const treeW = Math.max(312, Math.round(vw * 0.25));
        const boardW = Math.min(Math.round(vw * 0.4), dockInnerW - treeW - 364);
        boardP.group.api.setSize({ width: boardW });
        treeP.group.api.setSize({ width: treeW });
      }
    },
    [langRef, setEngineConfigs]
  );

  const restoreCustomLayoutOnApi = useCallback(
    (api: DockviewApi, silent = false): boolean => {
      const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_LAYOUT);
      if (!raw) return false;
      try {
        const parsed = JSON.parse(raw) as { version?: unknown; layout?: unknown } | null;
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          !('version' in parsed) ||
          parsed.version !== CUSTOM_LAYOUT_SCHEMA_VERSION ||
          !parsed.layout ||
          typeof parsed.layout !== 'object' ||
          !('grid' in parsed.layout)
        ) {
          return false;
        }
        api.fromJSON(parsed.layout as Parameters<DockviewApi['fromJSON']>[0]);
        // Validate critical board and move tree panels survived restore
        if (!api.getPanel('board') || !api.getPanel('tree')) {
          return false;
        }
        syncDockPanelTitles(api, langRef.current);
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
    [lang, langRef, showToast]
  );

  const handleDockReady = useCallback(
    (event: DockviewReadyEvent) => {
      dockApiRef.current = event.api;
      setDockReady(true);
      if (localStorage.getItem(STORAGE_KEYS.CUSTOM_LAYOUT)) {
        const restored = restoreCustomLayoutOnApi(event.api, true);
        if (restored) return;
      }
      applyWorkspacePreset(activePreset);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applyWorkspacePreset, restoreCustomLayoutOnApi]
  );

  const handleSaveCustomLayout = useCallback(() => {
    const api = dockApiRef.current;
    if (!api) return;
    localStorage.setItem(
      STORAGE_KEYS.CUSTOM_LAYOUT,
      JSON.stringify({ version: CUSTOM_LAYOUT_SCHEMA_VERSION, layout: api.toJSON() })
    );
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
      applyWorkspacePreset(activePreset);
    }
  }, [activePreset, applyWorkspacePreset, restoreCustomLayoutOnApi]);

  return {
    dockReady,
    activePreset,
    hasCustomSavedLayout,
    handleOpenPanel,
    openPanelIfDockReady,
    applyWorkspacePreset,
    restoreCustomLayoutOnApi,
    handleDockReady,
    handleSaveCustomLayout,
    handleRestoreCustomLayout,
  };
}
