import { makePgn, parsePgn } from 'chessops/pgn';
import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import type { MultiPgnEntry } from '../components/MoveTreePanel';
import { INITIAL_FEN, isValidFen } from '../core/chessRules';
import {
  createEmptyGameTree,
  exportTreeToPgn,
  getMainlineNodes,
  importPgnToTree,
  navigateToNode,
} from '../core/gameTree';
import { t } from '../core/i18n';
import { detectOpeningForFenSequence } from '../core/openings';
import { buildGameAnalysisPdfHtml } from '../core/pdfExport';
import {
  STORAGE_KEYS,
  formatTodayPgnDate,
  sanitizePgnFilenamePart,
  type TransitionStudioModeFn,
} from '../core/storageKeys';
import type {
  GameTree,
  LanguageId,
  SavedLibraryGame,
  UserPlayerProfile,
} from '../types/chess';

export interface UsePgnFileLifecycleDeps {
  lang: LanguageId;
  tree: GameTree;
  setTree: React.Dispatch<React.SetStateAction<GameTree>>;
  currentFen: string;
  userProfile: UserPlayerProfile;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
  transitionStudioModeRef: React.MutableRefObject<TransitionStudioModeFn>;
  onResetAnalysisOverlaysForLoad: () => void;
  onOpenLargeFileInDatabaseBrowser: () => void;
}

export interface UsePgnFileLifecycleResult {
  multiPgnList: MultiPgnEntry[];
  setMultiPgnList: React.Dispatch<React.SetStateAction<MultiPgnEntry[]>>;
  activeMultiPgnIndex: number;
  setActiveMultiPgnIndex: React.Dispatch<React.SetStateAction<number>>;
  savedGames: SavedLibraryGame[];
  setSavedGames: React.Dispatch<React.SetStateAction<SavedLibraryGame[]>>;
  isDragOverPgn: boolean;
  loadSinglePgnIntoTree: (pgnText: string) => boolean;
  handleImportPgnOrFenText: (text: string) => boolean;
  handleSelectMultiPgnIndex: (index: number) => void;
  handleOpenPgnFile: () => Promise<void>;
  handleOpenPgnFromPath: (filePath: string) => Promise<void>;
  handleSetDefaultPgnApp: () => Promise<void>;
  handleRootDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  handleRootDragLeave: (e: React.DragEvent<HTMLDivElement>) => void;
  handleRootDrop: (e: React.DragEvent<HTMLDivElement>) => Promise<void>;
  handleSavePgnFile: () => Promise<void>;
  handleExportGamePdf: () => Promise<void>;
  handleSaveCurrentToLibrary: (silent?: boolean, overrideTree?: GameTree) => void;
  handleDeleteLibraryGame: (id: string) => void;
  handleExportLibraryGamePgn: (game: SavedLibraryGame) => Promise<void>;
  handleNewGame: () => void;
  handleCopyPgn: () => void;
  handleCopyFen: () => void;
  handleLoadDbGameAtPly: (pgnText: string, plyIndex: number) => void;
}

export function usePgnFileLifecycle(
  deps: UsePgnFileLifecycleDeps
): UsePgnFileLifecycleResult {
  const {
    lang,
    tree,
    setTree,
    currentFen,
    userProfile,
    showToast,
    transitionStudioModeRef,
    onResetAnalysisOverlaysForLoad,
    onOpenLargeFileInDatabaseBrowser,
  } = deps;

  const [isDragOverPgn, setIsDragOverPgn] = useState(false);

  const [multiPgnList, setMultiPgnList] = useState<MultiPgnEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LAST_SESSION);
      if (saved) {
        const parsed = JSON.parse(saved) as { multiPgnList?: MultiPgnEntry[] };
        if (Array.isArray(parsed.multiPgnList)) {
          return parsed.multiPgnList.slice(0, 30);
        }
      }
    } catch {
      // ignore corrupted session storage
    }
    return [];
  });

  const [activeMultiPgnIndex, setActiveMultiPgnIndex] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LAST_SESSION);
      if (saved) {
        const parsed = JSON.parse(saved) as { activeMultiPgnIndex?: number };
        if (typeof parsed.activeMultiPgnIndex === 'number' && parsed.activeMultiPgnIndex >= 0) {
          return parsed.activeMultiPgnIndex;
        }
      }
    } catch {
      // ignore
    }
    return 0;
  });

  const [savedGames, setSavedGames] = useState<SavedLibraryGame[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SAVED_GAMES);
      return saved ? (JSON.parse(saved) as SavedLibraryGame[]) : [];
    } catch {
      return [];
    }
  });

  const loadSinglePgnIntoTree = useCallback(
    (pgnText: string): boolean => {
      const imported = importPgnToTree(pgnText);
      if (!imported) return false;
      transitionStudioModeRef.current('load_game', () => {
        onResetAnalysisOverlaysForLoad();
        setTree(imported);
      });
      return true;
    },
    [onResetAnalysisOverlaysForLoad, setTree, transitionStudioModeRef]
  );

  const handleImportPgnOrFenText = useCallback(
    (text: string): boolean => {
      const trimmed = text.replace(/^\uFEFF/, '').trim();
      if (!trimmed) return false;

      // Direct FEN paste check before multi-game PGN parsing
      if (!trimmed.includes('[') && trimmed.split(/\s+/).length >= 4 && isValidFen(trimmed)) {
        setMultiPgnList([]);
        setActiveMultiPgnIndex(0);
        const okFen = loadSinglePgnIntoTree(trimmed);
        if (okFen) {
          showToast(
            lang === 'nl' ? 'Stelling (FEN) geladen.' : 'Position (FEN) loaded.',
            'success'
          );
        }
        return okFen;
      }

      // Support Multi-Game PGN collections seamlessly!
      const parsedAll = parsePgn(trimmed);
      if (parsedAll.length > 1) {
        const entries: MultiPgnEntry[] = parsedAll.slice(0, 250).map((g, idx) => {
          const w = g.headers.get('White') || t(lang, 'white');
          const b = g.headers.get('Black') || t(lang, 'black');
          const res = g.headers.get('Result') || '*';
          return {
            index: idx,
            label: `${idx + 1}. ${w} – ${b} (${res})`,
            pgn: makePgn(g),
          };
        });
        setMultiPgnList(entries);
        setActiveMultiPgnIndex(0);
        const ok = loadSinglePgnIntoTree(entries[0].pgn);
        if (ok) {
          const cappedNote =
            parsedAll.length > 250
              ? lang === 'nl'
                ? ` (${parsedAll.length} gevonden — eerste 250 geladen; gebruik + PGN DB voor grote bestanden.)`
                : ` (${parsedAll.length} found — first 250 loaded; use + PGN DB for large files.)`
              : '';
          showToast(
            (lang === 'nl'
              ? `${entries.length} partijen geladen — kies partij in de lijst.`
              : `${entries.length} games loaded — select a game from the dropdown.`) + cappedNote,
            parsedAll.length > 250 ? 'info' : 'success'
          );
        }
        return ok;
      }

      setMultiPgnList([]);
      setActiveMultiPgnIndex(0);
      const ok = loadSinglePgnIntoTree(trimmed);
      if (ok) {
        showToast(
          lang === 'nl' ? 'Partij / stelling geladen.' : 'Game / position loaded.',
          'success'
        );
      }
      return ok;
    },
    [loadSinglePgnIntoTree, lang, showToast]
  );

  const handleSelectMultiPgnIndex = useCallback(
    (index: number) => {
      const entry = multiPgnList[index];
      if (!entry) return;
      setActiveMultiPgnIndex(index);
      loadSinglePgnIntoTree(entry.pgn);
    },
    [multiPgnList, loadSinglePgnIntoTree]
  );

  const handleOpenPgnFile = useCallback(async () => {
    const file = await window.shamata?.openPgnFile();
    if (!file) return;
    if (file.tooLarge) {
      showToast(
        lang === 'nl'
          ? `${file.fileName} is groter dan 25 MB. Gebruik Database Browser (+ PGN DB) voor grote databases.`
          : `${file.fileName} exceeds 25 MB. Use Database Browser (+ PGN DB) for large collections.`,
        'info'
      );
      onOpenLargeFileInDatabaseBrowser();
      return;
    }
    const ok = handleImportPgnOrFenText(file.content);
    if (!ok) {
      showToast(
        lang === 'nl'
          ? `Kon ${file.fileName} niet parsen als geldige PGN.`
          : `Could not parse ${file.fileName} as valid PGN.`,
        'error'
      );
    }
  }, [handleImportPgnOrFenText, lang, onOpenLargeFileInDatabaseBrowser, showToast]);

  const handleOpenPgnFromPath = useCallback(
    async (filePath: string) => {
      if (!filePath || !window.shamata?.readPgnByPath) return;
      const file = await window.shamata.readPgnByPath(filePath);
      if (!file) return;
      if (file.error) {
        showToast(file.error, 'error');
        return;
      }
      if (file.tooLarge) {
        showToast(
          lang === 'nl'
            ? `${file.fileName} is groter dan 25 MB. Gebruik Database Browser (+ PGN DB) voor grote databases.`
            : `${file.fileName} exceeds 25 MB. Use Database Browser (+ PGN DB) for large collections.`,
          'info'
        );
        onOpenLargeFileInDatabaseBrowser();
        return;
      }
      const ok = handleImportPgnOrFenText(file.content);
      if (!ok) {
        showToast(
          lang === 'nl'
            ? `Kon ${file.fileName} niet parsen als geldige PGN.`
            : `Could not parse ${file.fileName} as valid PGN.`,
          'error'
        );
      } else {
        showToast(
          lang === 'nl' ? `PGN geopend: ${file.fileName}` : `Opened PGN: ${file.fileName}`,
          'success'
        );
      }
    },
    [handleImportPgnOrFenText, lang, onOpenLargeFileInDatabaseBrowser, showToast]
  );

  const handleSetDefaultPgnApp = useCallback(async () => {
    if (window.shamata?.openDefaultAppsSettings) {
      const opened = await window.shamata.openDefaultAppsSettings();
      if (opened) {
        showToast(
          lang === 'nl'
            ? 'Kies "Shamata" bij .pgn in Windows Standaard-apps (beschikbaar na installatie met Shamata Setup).'
            : 'Select "Shamata" for .pgn in Windows Default Apps (available after installing with Shamata Setup).',
          'info'
        );
        return;
      }
    }
    showToast(
      lang === 'nl'
        ? 'Open Windows Instellingen > Apps > Standaard-apps en kies Shamata voor .pgn.'
        : 'Open Windows Settings > Apps > Default apps and choose Shamata for .pgn.',
      'info'
    );
  }, [lang, showToast]);

  useEffect(() => {
    if (!window.shamata) return;
    window.shamata.consumePendingPgn?.().then((pendingPath) => {
      if (pendingPath) {
        void handleOpenPgnFromPath(pendingPath);
      }
    });
    const unsubscribe = window.shamata.onOpenPgnPath?.((filePath) => {
      if (filePath) {
        void handleOpenPgnFromPath(filePath);
      }
    });
    return () => {
      unsubscribe?.();
    };
  }, [handleOpenPgnFromPath]);

  const handleRootDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setIsDragOverPgn(true);
  }, []);

  const handleRootDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragOverPgn(false);
  }, []);

  const handleRootDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragOverPgn(false);
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      const lowerName = (file.name || '').toLowerCase();
      if (!lowerName.endsWith('.pgn') && !lowerName.endsWith('.txt')) {
        showToast(
          lang === 'nl'
            ? 'Sleep een geldig .pgn- of .txt-bestand naar Shamata.'
            : 'Drop a valid .pgn or .txt file onto Shamata.',
          'error'
        );
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        showToast(
          lang === 'nl'
            ? `${file.name} is groter dan 25 MB. Gebruik Database Browser (+ PGN DB) voor grote databases.`
            : `${file.name} exceeds 25 MB. Use Database Browser (+ PGN DB) for large collections.`,
          'info'
        );
        onOpenLargeFileInDatabaseBrowser();
        return;
      }
      try {
        const text = await file.text();
        const ok = handleImportPgnOrFenText(text);
        if (!ok) {
          showToast(
            lang === 'nl'
              ? `Kon ${file.name} niet parsen als geldige PGN.`
              : `Could not parse ${file.name} as valid PGN.`,
            'error'
          );
        } else {
          showToast(
            lang === 'nl' ? `PGN geladen: ${file.name}` : `Loaded PGN: ${file.name}`,
            'success'
          );
        }
      } catch {
        showToast(
          lang === 'nl'
            ? `Kon ${file.name} niet lezen.`
            : `Could not read ${file.name}.`,
          'error'
        );
      }
    },
    [handleImportPgnOrFenText, lang, onOpenLargeFileInDatabaseBrowser, showToast]
  );

  const handleSavePgnFile = useCallback(async () => {
    const mergedHeaders = { ...tree.headers };
    if (userProfile.autoApplyToPgn) {
      if (userProfile.defaultSite && (!mergedHeaders.Site || mergedHeaders.Site === '?')) {
        mergedHeaders.Site = userProfile.defaultSite;
      }
      if (!mergedHeaders.Date || mergedHeaders.Date === '????.??.??') {
        mergedHeaders.Date = formatTodayPgnDate();
      }
    }
    const pgn = exportTreeToPgn({ ...tree, headers: mergedHeaders });
    const whitePart = sanitizePgnFilenamePart(mergedHeaders.White, 'white');
    const blackPart = sanitizePgnFilenamePart(mergedHeaders.Black, 'black');
    const defaultName =
      whitePart === 'white' && blackPart === 'black'
        ? 'shamata-partij.pgn'
        : `${whitePart}-${blackPart}.pgn`;

    if (window.shamata) {
      const res = await window.shamata.savePgnFile({ defaultName, content: pgn });
      if (res.saved) {
        const shortName = res.filePath?.split(/[\\/]/).pop() ?? defaultName;
        showToast(
          lang === 'nl' ? `Opgeslagen als ${shortName}` : `Saved as ${shortName}`,
          'success'
        );
      } else if (!res.canceled && res.error) {
        showToast(
          lang === 'nl' ? `Opslaan mislukt: ${res.error}` : `Save failed: ${res.error}`,
          'error'
        );
      }
    } else {
      const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = defaultName;
      a.click();
      URL.revokeObjectURL(url);
      showToast(
        lang === 'nl' ? `Gedownload als ${defaultName}` : `Downloaded as ${defaultName}`,
        'success'
      );
    }
  }, [tree, userProfile, lang, showToast]);

  const handleExportGamePdf = useCallback(async () => {
    if (!window.shamata?.exportPdf) return;
    const htmlContent = buildGameAnalysisPdfHtml(tree, currentFen, lang, {
      userProfile,
      layout: 'editorial',
    });
    const whiteSlug = sanitizePgnFilenamePart(tree.headers.White, 'white');
    const blackSlug = sanitizePgnFilenamePart(tree.headers.Black, 'black');
    const res = await window.shamata.exportPdf({
      defaultName: `${whiteSlug}-${blackSlug}.pdf`,
      htmlContent,
      lang,
    });
    if (res.saved) {
      showToast(
        lang === 'nl'
          ? 'Analyse geëxporteerd als PDF-dossier.'
          : 'Analysis exported as PDF dossier.',
        'success'
      );
    } else if (!res.canceled && res.error) {
      showToast(
        lang === 'nl' ? `PDF-export mislukt: ${res.error}` : `PDF export failed: ${res.error}`,
        'error'
      );
    }
  }, [tree, currentFen, userProfile, lang, showToast]);

  /* Save Game to Personal Local Library */
  const handleSaveCurrentToLibrary = useCallback(
    (silent = false, overrideTree?: GameTree) => {
      const targetTree = overrideTree ?? tree;
      const mainline = getMainlineNodes(targetTree);
      const pathFens = mainline.map((n) => n.fen);
      const detOpening = detectOpeningForFenSequence(pathFens);
      const pgn = exportTreeToPgn(targetTree);

      const entry: SavedLibraryGame = {
        id: `lib_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title:
          targetTree.headers.Event || (lang === 'nl' ? 'Shamata Partij' : 'Shamata Game'),
        white: targetTree.headers.White || t(lang, 'white'),
        black: targetTree.headers.Black || t(lang, 'black'),
        result: targetTree.headers.Result || '*',
        date: targetTree.headers.Date || new Date().toISOString().slice(0, 10),
        eco: detOpening?.eco ?? targetTree.headers.ECO,
        opening: detOpening?.name ?? targetTree.headers.Opening,
        moveCount: Math.ceil(Math.max(0, mainline.length - 1) / 2),
        pgn,
        savedAt: Date.now(),
      };

      setSavedGames((prev) => {
        const updated = [entry, ...prev].slice(0, 200);
        localStorage.setItem(STORAGE_KEYS.SAVED_GAMES, JSON.stringify(updated));
        return updated;
      });

      if (!silent) {
        showToast(
          lang === 'nl'
            ? 'Partij bewaard in "Mijn Partijen".'
            : 'Game saved to "My Games".',
          'success'
        );
      }
    },
    [tree, lang, showToast]
  );

  const handleDeleteLibraryGame = useCallback((id: string) => {
    setSavedGames((prev) => {
      const updated = prev.filter((g) => g.id !== id);
      localStorage.setItem(STORAGE_KEYS.SAVED_GAMES, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const handleExportLibraryGamePgn = useCallback(
    async (game: SavedLibraryGame) => {
      if (!window.shamata) return;
      const defaultName = `${game.white}-${game.black}.pgn`;
      const res = await window.shamata.savePgnFile({ defaultName, content: game.pgn });
      if (res.saved) {
        showToast(
          lang === 'nl' ? 'Partij geëxporteerd als .PGN.' : 'Game exported as .PGN.',
          'success'
        );
      }
    },
    [lang, showToast]
  );

  const handleNewGame = useCallback(() => {
    transitionStudioModeRef.current('load_game', () => {
      onResetAnalysisOverlaysForLoad();
      setMultiPgnList([]);
      const useProfile = userProfile.autoApplyToPgn;
      setTree(
        createEmptyGameTree(
          INITIAL_FEN,
          useProfile
            ? {
                Site: userProfile.defaultSite || '?',
                Date: formatTodayPgnDate(),
                ...(userProfile.playerName ? { White: userProfile.playerName } : {}),
                ...(userProfile.elo ? { WhiteElo: userProfile.elo } : {}),
                ...(userProfile.title ? { WhiteTitle: userProfile.title } : {}),
              }
            : undefined
        )
      );
      showToast(
        lang === 'nl' ? 'Nieuw leeg bord geopend.' : 'New empty board opened.',
        'info'
      );
    });
  }, [lang, onResetAnalysisOverlaysForLoad, setTree, showToast, transitionStudioModeRef, userProfile]);

  const writeClipboardWithFallback = useCallback(async (text: string): Promise<boolean> => {
    if (window.shamata?.copyText) {
      const ok = await window.shamata.copyText(text);
      if (ok) return true;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Unfocused renderer or sandboxed clipboard
    }
    return false;
  }, []);

  const handleCopyPgn = useCallback(() => {
    const mergedHeaders = { ...tree.headers };
    if (userProfile.autoApplyToPgn) {
      if (userProfile.defaultSite && (!mergedHeaders.Site || mergedHeaders.Site === '?')) {
        mergedHeaders.Site = userProfile.defaultSite;
      }
      if (!mergedHeaders.Date || mergedHeaders.Date === '????.??.??') {
        mergedHeaders.Date = formatTodayPgnDate();
      }
    }
    void writeClipboardWithFallback(exportTreeToPgn({ ...tree, headers: mergedHeaders })).then(
      (ok) => {
        if (ok) {
          showToast(
            lang === 'nl' ? 'PGN gekopieerd naar klembord.' : 'PGN copied to clipboard.',
            'success'
          );
        } else {
          showToast(
            lang === 'nl' ? 'Kon PGN niet kopiëren.' : 'Could not copy PGN to clipboard.',
            'error'
          );
        }
      }
    );
  }, [tree, userProfile, lang, showToast, writeClipboardWithFallback]);

  const handleCopyFen = useCallback(() => {
    void writeClipboardWithFallback(currentFen).then((ok) => {
      if (ok) {
        showToast(
          lang === 'nl' ? 'FEN gekopieerd naar klembord.' : 'FEN copied to clipboard.',
          'success'
        );
      } else {
        showToast(
          lang === 'nl' ? 'Kon FEN niet kopiëren.' : 'Could not copy FEN to clipboard.',
          'error'
        );
      }
    });
  }, [currentFen, lang, showToast, writeClipboardWithFallback]);

  const handleLoadDbGameAtPly = useCallback(
    (pgnText: string, plyIndex: number) => {
      const imported = importPgnToTree(pgnText);
      if (!imported) return;
      const mainline = getMainlineNodes(imported);
      const targetNode = mainline[Math.max(0, Math.min(plyIndex, mainline.length - 1))];
      const positioned = targetNode ? navigateToNode(imported, targetNode.id) : imported;

      transitionStudioModeRef.current('load_game', () => {
        onResetAnalysisOverlaysForLoad();
        setMultiPgnList([]);
        setTree(positioned);
      });
    },
    [onResetAnalysisOverlaysForLoad, setTree, transitionStudioModeRef]
  );

  return {
    multiPgnList,
    setMultiPgnList,
    activeMultiPgnIndex,
    setActiveMultiPgnIndex,
    savedGames,
    setSavedGames,
    isDragOverPgn,
    loadSinglePgnIntoTree,
    handleImportPgnOrFenText,
    handleSelectMultiPgnIndex,
    handleOpenPgnFile,
    handleOpenPgnFromPath,
    handleSetDefaultPgnApp,
    handleRootDragOver,
    handleRootDragLeave,
    handleRootDrop,
    handleSavePgnFile,
    handleExportGamePdf,
    handleSaveCurrentToLibrary,
    handleDeleteLibraryGame,
    handleExportLibraryGamePgn,
    handleNewGame,
    handleCopyPgn,
    handleCopyFen,
    handleLoadDbGameAtPly,
  };
}
