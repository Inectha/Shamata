import type React from 'react';
import { useEffect, useRef } from 'react';
import type { VariationPickerState } from '../components/MoveTreePanel';
import type { PanelId } from '../components/StudioTopBar';
import { getSoundKindForSan } from '../core/chessRules';
import {
  getActiveLineageInfo,
  navigateToNode,
  stepBackward,
  stepForward,
  stepToEnd,
  stepToStart,
  switchSiblingVariation,
  toggleNodeNag,
} from '../core/gameTree';
import {
  createTreeHistory,
  recordTreeChange,
  redoTreeHistory,
  undoTreeHistory,
} from '../core/gameTreeHistory';
import { playChessSound } from '../core/soundEffects';
import { STORAGE_KEYS } from '../core/storageKeys';
import type {
  EBoardDevicePickerRequest,
  GameTree,
  LanguageId,
  UserPlayerProfile,
  WorkspacePresetId,
} from '../types/chess';

export interface UseStudioKeyboardShortcutsDeps {
  lang: LanguageId;
  tree: GameTree;
  setTree: React.Dispatch<React.SetStateAction<GameTree>>;
  soundEnabled: boolean;
  isAnalyzing: boolean;
  isReviewRunning: boolean;
  downloadHubBusy: boolean;
  playSessionActive: boolean;
  playSessionStatus?: string;
  engineMatchStatus?: string;
  variationPicker: VariationPickerState | null;
  setVariationPicker: React.Dispatch<React.SetStateAction<VariationPickerState | null>>;
  pendingModeTransition: { title: string; message: string; onConfirm: () => void } | null;
  setPendingModeTransition: React.Dispatch<
    React.SetStateAction<{ title: string; message: string; onConfirm: () => void } | null>
  >;
  userProfile: UserPlayerProfile;
  setUserProfile: React.Dispatch<React.SetStateAction<UserPlayerProfile>>;
  appVersion: string;
  showPlayerRatingModal: boolean;
  setShowPlayerRatingModal: React.Dispatch<React.SetStateAction<boolean>>;
  showWelcomeModal: boolean;
  setShowWelcomeModal: React.Dispatch<React.SetStateAction<boolean>>;
  showUpdateModal: boolean;
  setShowUpdateModal: React.Dispatch<React.SetStateAction<boolean>>;
  showThemeStudioModal: boolean;
  setShowThemeStudioModal: React.Dispatch<React.SetStateAction<boolean>>;
  showLiveBroadcastsModal: boolean;
  setShowLiveBroadcastsModal: React.Dispatch<React.SetStateAction<boolean>>;
  showBroadcastModal: boolean;
  setShowBroadcastModal: React.Dispatch<React.SetStateAction<boolean>>;
  showDownloadHubModal: boolean;
  setShowDownloadHubModal: React.Dispatch<React.SetStateAction<boolean>>;
  showHelpManualModal: boolean;
  setShowHelpManualModal: React.Dispatch<React.SetStateAction<boolean>>;
  setDbBrowserScope: React.Dispatch<React.SetStateAction<'all' | 'position' | 'pawns'>>;
  showEngineManagerModal: boolean;
  setShowEngineManagerModal: React.Dispatch<React.SetStateAction<boolean>>;
  showBoardSetupModal: boolean;
  setShowBoardSetupModal: React.Dispatch<React.SetStateAction<boolean>>;
  showCommandPalette: boolean;
  setShowCommandPalette: React.Dispatch<React.SetStateAction<boolean>>;
  isEBoardSetupModalOpen?: boolean;
  onCloseEBoardSetupModal?: () => void;
  pendingDevicePickerRequest?: EBoardDevicePickerRequest | null;
  onResolveDevicePicker?: (requestId: string, selectedDeviceId: string) => void;
  focusActive?: boolean;
  onToggleFocus?: (force?: boolean) => void;
  broadcastPresentationActive?: boolean;
  onExitBroadcastPresentation?: () => void;
  hasRefutationOverlay?: boolean;
  onClearRefutationOverlay?: () => void;
  onToggleRefutationShortcut?: () => void;
  onJumpToLiveTip?: () => void;
  onOpenPanel?: (panelId: PanelId) => void;
  onSwitchPillar?: (pillar: WorkspacePresetId) => void;
  setIsAutoPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAnalyzing: React.Dispatch<React.SetStateAction<boolean>>;
  setFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  setIsThreatMode: React.Dispatch<React.SetStateAction<boolean>>;
  setShowXRay: React.Dispatch<React.SetStateAction<boolean>>;
  setBlindCalcMode: React.Dispatch<React.SetStateAction<boolean>>;
  handleSavePgnFile: () => void | Promise<void>;
  handleOpenPgnFile: () => void | Promise<void>;
  handleImportPgnOrFenText: (text: string) => boolean;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
}

export function useStudioKeyboardShortcuts(deps: UseStudioKeyboardShortcutsDeps): void {
  const {
    lang,
    tree,
    setTree,
    soundEnabled,
    isAnalyzing,
    isReviewRunning,
    downloadHubBusy,
    playSessionActive,
    playSessionStatus,
    engineMatchStatus,
    variationPicker,
    setVariationPicker,
    pendingModeTransition,
    setPendingModeTransition,
    userProfile,
    setUserProfile,
    appVersion,
    showPlayerRatingModal,
    setShowPlayerRatingModal,
    showWelcomeModal,
    setShowWelcomeModal,
    showUpdateModal,
    setShowUpdateModal,
    showThemeStudioModal,
    setShowThemeStudioModal,
    showLiveBroadcastsModal,
    setShowLiveBroadcastsModal,
    showBroadcastModal,
    setShowBroadcastModal,
    showDownloadHubModal,
    setShowDownloadHubModal,
    showHelpManualModal,
    setShowHelpManualModal,
    setDbBrowserScope,
    showEngineManagerModal,
    setShowEngineManagerModal,
    showBoardSetupModal,
    setShowBoardSetupModal,
    showCommandPalette,
    setShowCommandPalette,
    isEBoardSetupModalOpen,
    onCloseEBoardSetupModal,
    pendingDevicePickerRequest,
    onResolveDevicePicker,
    focusActive,
    onToggleFocus,
    broadcastPresentationActive,
    onExitBroadcastPresentation,
    hasRefutationOverlay,
    onClearRefutationOverlay,
    onToggleRefutationShortcut,
    onJumpToLiveTip,
    onOpenPanel,
    onSwitchPillar,
    setIsAutoPlaying,
    setIsAnalyzing,
    setFlipped,
    setIsThreatMode,
    setShowXRay,
    setBlindCalcMode,
    handleSavePgnFile,
    handleOpenPgnFile,
    handleImportPgnOrFenText,
    showToast,
  } = deps;

  const treeHistoryRef = useRef(createTreeHistory(60));
  const prevTreeRef = useRef<GameTree>(tree);
  const skipNextHistoryRef = useRef(false);

  useEffect(() => {
    if (skipNextHistoryRef.current) {
      skipNextHistoryRef.current = false;
      prevTreeRef.current = tree;
      return;
    }
    treeHistoryRef.current = recordTreeChange(
      treeHistoryRef.current,
      prevTreeRef.current,
      tree
    );
    prevTreeRef.current = tree;
  }, [tree]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const anyModalOpen = Boolean(
        pendingModeTransition ||
          pendingDevicePickerRequest ||
          isEBoardSetupModalOpen ||
          showPlayerRatingModal ||
          showWelcomeModal ||
          showUpdateModal ||
          showThemeStudioModal ||
          showLiveBroadcastsModal ||
          showBroadcastModal ||
          showDownloadHubModal ||
          showBoardSetupModal ||
          showCommandPalette ||
          showEngineManagerModal ||
          showHelpManualModal
      );

      if (e.key === 'F1') {
        e.preventDefault();
        setShowHelpManualModal((v) => !v);
        return;
      }

      if (e.key === 'F11') {
        if (!inInput && !anyModalOpen) {
          e.preventDefault();
          onToggleFocus?.();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (pendingDevicePickerRequest && onResolveDevicePicker) {
          onResolveDevicePicker(pendingDevicePickerRequest.requestId, '');
          return;
        }
        if (isEBoardSetupModalOpen && onCloseEBoardSetupModal) {
          onCloseEBoardSetupModal();
          return;
        }
        if (pendingModeTransition) {
          setPendingModeTransition(null);
          return;
        }
        if (showPlayerRatingModal) {
          setShowPlayerRatingModal(false);
          return;
        }
        if (variationPicker) {
          setVariationPicker(null);
          return;
        }
        if (showWelcomeModal) {
          if (!userProfile.completedOnboarding) {
            const nextProfile: UserPlayerProfile = {
              ...userProfile,
              completedOnboarding: true,
              lastSeenVersion: appVersion,
            };
            setUserProfile(nextProfile);
            try {
              localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(nextProfile));
            } catch {
              // ignore storage errors
            }
          }
          setShowWelcomeModal(false);
          return;
        }
        if (showUpdateModal) {
          setShowUpdateModal(false);
          return;
        }
        if (showThemeStudioModal) {
          setShowThemeStudioModal(false);
          return;
        }
        if (showLiveBroadcastsModal) {
          setShowLiveBroadcastsModal(false);
          return;
        }
        if (showBroadcastModal) {
          if (!isReviewRunning) {
            setShowBroadcastModal(false);
          }
          return;
        }
        if (showDownloadHubModal) {
          if (!downloadHubBusy) {
            setShowDownloadHubModal(false);
          }
          return;
        }
        if (showHelpManualModal) {
          setShowHelpManualModal(false);
          return;
        }
        if (showEngineManagerModal) {
          setShowEngineManagerModal(false);
          return;
        }
        if (showBoardSetupModal) {
          setShowBoardSetupModal(false);
          return;
        }
        if (showCommandPalette) {
          setShowCommandPalette(false);
          return;
        }
        if (hasRefutationOverlay && onClearRefutationOverlay) {
          onClearRefutationOverlay();
          return;
        }
        if (!inInput && !e.defaultPrevented) {
          if (broadcastPresentationActive && onExitBroadcastPresentation) {
            onExitBroadcastPresentation();
            return;
          }
          if (focusActive && onToggleFocus) {
            onToggleFocus(false);
            return;
          }
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDbBrowserScope('all');
        onOpenPanel?.('database');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSavePgnFile();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenPgnFile();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) {
          const res = redoTreeHistory(treeHistoryRef.current, prevTreeRef.current);
          treeHistoryRef.current = res.history;
          if (res.tree) {
            skipNextHistoryRef.current = true;
            setTree(res.tree);
            showToast(lang === 'nl' ? 'Opnieuw uitgevoerd' : 'Redone', 'info');
          }
        } else {
          const res = undoTreeHistory(treeHistoryRef.current, prevTreeRef.current);
          treeHistoryRef.current = res.history;
          if (res.tree) {
            skipNextHistoryRef.current = true;
            setTree(res.tree);
            showToast(lang === 'nl' ? 'Ongedaan gemaakt' : 'Undone', 'info');
          }
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inInput) {
        e.preventDefault();
        const res = redoTreeHistory(treeHistoryRef.current, prevTreeRef.current);
        treeHistoryRef.current = res.history;
        if (res.tree) {
          skipNextHistoryRef.current = true;
          setTree(res.tree);
          showToast(lang === 'nl' ? 'Opnieuw uitgevoerd' : 'Redone', 'info');
        }
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !inInput && !anyModalOpen) {
        const pillarByKey: Record<string, WorkspacePresetId> = {
          '1': 'analysis',
          '2': 'prep',
          '3': 'arena',
          '4': 'live',
        };
        const targetPillar = pillarByKey[e.key];
        if (targetPillar && onSwitchPillar) {
          e.preventDefault();
          onSwitchPillar(targetPillar);
          return;
        }
        const nagByKey: Record<string, number> = {
          '5': 3,
          '6': 4,
        };
        const nagCode = nagByKey[e.key];
        if (nagCode) {
          e.preventDefault();
          setTree((t) =>
            t.currentNodeId === t.rootId ? t : toggleNodeNag(t, t.currentNodeId, nagCode)
          );
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && !inInput) {
        if (anyModalOpen) {
          return;
        }
        navigator.clipboard
          .readText()
          .then((clip) => {
            if (clip && clip.trim()) handleImportPgnOrFenText(clip);
          })
          .catch(() => {});
        return;
      }

      if (e.defaultPrevented || inInput || anyModalOpen) {
        return;
      }

      const lockArrows = Boolean(
        (playSessionActive && playSessionStatus === 'playing') ||
          engineMatchStatus === 'running'
      );

      if (variationPicker && !lockArrows) {
        const parent = tree.nodes[variationPicker.parentNodeId];
        const childrenIds = parent?.children ?? [];
        if (childrenIds.length <= 1) {
          setVariationPicker(null);
        } else {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            setVariationPicker((prev) =>
              prev
                ? {
                    ...prev,
                    selectedIndex:
                      (prev.selectedIndex - 1 + childrenIds.length) % childrenIds.length,
                  }
                : null
            );
            return;
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setVariationPicker((prev) =>
              prev
                ? {
                    ...prev,
                    selectedIndex: (prev.selectedIndex + 1) % childrenIds.length,
                  }
                : null
            );
            return;
          }
          if (e.key === 'Enter' || e.key === 'ArrowRight') {
            e.preventDefault();
            const chosenId = childrenIds[variationPicker.selectedIndex] ?? childrenIds[0];
            setVariationPicker(null);
            if (chosenId) {
              setTree((t) => {
                const next = navigateToNode(t, chosenId);
                const n = next.nodes[chosenId];
                if (n) playChessSound(getSoundKindForSan(n.san), soundEnabled);
                return next;
              });
            }
            return;
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setVariationPicker(null);
            return;
          }
          if (/^[1-9]$/.test(e.key)) {
            const idx = Number(e.key) - 1;
            if (idx < childrenIds.length) {
              e.preventDefault();
              const chosenId = childrenIds[idx];
              setVariationPicker(null);
              setTree((t) => {
                const next = navigateToNode(t, chosenId);
                const n = next.nodes[chosenId];
                if (n) playChessSound(getSoundKindForSan(n.san), soundEnabled);
                return next;
              });
              return;
            }
          }
        }
      }

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          setIsAutoPlaying(false);
          if (!lockArrows) {
            setTree((t) => {
              const next = stepBackward(t);
              if (next.currentNodeId !== t.currentNodeId) {
                const n = next.nodes[next.currentNodeId];
                playChessSound(n?.san ? getSoundKindForSan(n.san) : 'move', soundEnabled);
              }
              return next;
            });
          }
          break;
        case 'ArrowRight':
          e.preventDefault();
          setIsAutoPlaying(false);
          if (!lockArrows) {
            const cur = tree.nodes[tree.currentNodeId];
            if (cur && cur.children.length > 1) {
              setVariationPicker({ parentNodeId: cur.id, selectedIndex: 0 });
            } else {
              setTree((t) => {
                const next = stepForward(t, 0);
                const n = next.nodes[next.currentNodeId];
                if (n && n.id !== t.currentNodeId) {
                  playChessSound(getSoundKindForSan(n.san), soundEnabled);
                }
                return next;
              });
            }
          }
          break;
        case 'Backspace':
          if (!lockArrows) {
            const info = getActiveLineageInfo(tree);
            if (info.lastSplitReturnId) {
              e.preventDefault();
              setTree((t) => {
                const next = navigateToNode(t, info.lastSplitReturnId!);
                const n = next.nodes[next.currentNodeId];
                playChessSound(n?.san ? getSoundKindForSan(n.san) : 'move', soundEnabled);
                return next;
              });
            }
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (!lockArrows) {
            setTree((t) => {
              const next = switchSiblingVariation(t, -1);
              const n = next.nodes[next.currentNodeId];
              if (n && n.id !== t.currentNodeId) {
                playChessSound(getSoundKindForSan(n.san), soundEnabled);
              }
              return next;
            });
          }
          break;
        case 'ArrowDown':
          e.preventDefault();
          if (!lockArrows) {
            setTree((t) => {
              const next = switchSiblingVariation(t, 1);
              const n = next.nodes[next.currentNodeId];
              if (n && n.id !== t.currentNodeId) {
                playChessSound(getSoundKindForSan(n.san), soundEnabled);
              }
              return next;
            });
          }
          break;
        case 'Home':
          e.preventDefault();
          setIsAutoPlaying(false);
          if (!lockArrows) {
            setTree((t) => {
              const next = stepToStart(t);
              if (next.currentNodeId !== t.currentNodeId) {
                playChessSound('move', soundEnabled);
              }
              return next;
            });
          }
          break;
        case 'End':
          e.preventDefault();
          setIsAutoPlaying(false);
          if (!lockArrows) {
            setTree((t) => {
              const next = stepToEnd(t);
              if (next.currentNodeId !== t.currentNodeId) {
                const n = next.nodes[next.currentNodeId];
                playChessSound(n?.san ? getSoundKindForSan(n.san) : 'move', soundEnabled);
              }
              return next;
            });
          }
          break;
        case ' ':
          e.preventDefault();
          setIsAnalyzing((v) => !v);
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          setFlipped((v) => !v);
          break;
        case 't':
        case 'T':
          e.preventDefault();
          setIsThreatMode((v) => !v);
          if (!isAnalyzing) setIsAnalyzing(true);
          break;
        case 'x':
        case 'X':
          e.preventDefault();
          setShowXRay((v) => !v);
          break;
        case 'b':
        case 'B':
          e.preventDefault();
          setBlindCalcMode((v) => !v);
          break;
        case 'w':
        case 'W':
          if (!e.ctrlKey && !e.metaKey && !e.altKey && onToggleRefutationShortcut) {
            e.preventDefault();
            onToggleRefutationShortcut();
          }
          break;
        case 'g':
        case 'G':
          if (!e.ctrlKey && !e.metaKey && !e.altKey && onJumpToLiveTip) {
            e.preventDefault();
            onJumpToLiveTip();
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    playSessionActive,
    playSessionStatus,
    engineMatchStatus,
    variationPicker,
    pendingModeTransition,
    showPlayerRatingModal,
    tree,
    handleImportPgnOrFenText,
    handleSavePgnFile,
    handleOpenPgnFile,
    isAnalyzing,
    showWelcomeModal,
    userProfile,
    appVersion,
    showUpdateModal,
    showThemeStudioModal,
    showLiveBroadcastsModal,
    showBroadcastModal,
    isReviewRunning,
    showDownloadHubModal,
    downloadHubBusy,
    showBoardSetupModal,
    showCommandPalette,
    isEBoardSetupModalOpen,
    onCloseEBoardSetupModal,
    pendingDevicePickerRequest,
    onResolveDevicePicker,
    showEngineManagerModal,
    showHelpManualModal,
    focusActive,
    onToggleFocus,
    broadcastPresentationActive,
    onExitBroadcastPresentation,
    hasRefutationOverlay,
    onClearRefutationOverlay,
    onToggleRefutationShortcut,
    onJumpToLiveTip,
    onOpenPanel,
    onSwitchPillar,
    soundEnabled,
    lang,
    setTree,
    setVariationPicker,
    setPendingModeTransition,
    setShowPlayerRatingModal,
    setUserProfile,
    setShowWelcomeModal,
    setShowUpdateModal,
    setShowThemeStudioModal,
    setShowLiveBroadcastsModal,
    setShowBroadcastModal,
    setShowDownloadHubModal,
    setShowHelpManualModal,
    setDbBrowserScope,
    setShowEngineManagerModal,
    setShowBoardSetupModal,
    setShowCommandPalette,
    setIsAutoPlaying,
    setIsAnalyzing,
    setFlipped,
    setIsThreatMode,
    setShowXRay,
    setBlindCalcMode,
    showToast,
  ]);
}
