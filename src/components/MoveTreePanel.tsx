import {
  ArrowUpLeft,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardPaste,
  Clock,
  Columns2,
  Compass,
  Copy,
  CornerUpLeft,
  Crown,
  FileDown,
  FilePlus2,
  FolderOpen,
  GitBranch,
  MessageSquare,
  Pencil,
  Save,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  countSubtreeMoves,
  extractPgnCommentMeta,
  formatDisplayComment,
  formatVariationCode,
  getActiveLineageInfo,
  getMainlineNodes,
  NAG_BY_CODE,
  NAG_DEFINITIONS,
  type ExtractedCommentMeta,
} from '../core/gameTree';
import { formatEval } from '../core/gmMetrics';
import { t } from '../core/i18n';
import { CLASSIFICATION_META, getClassificationLabel } from '../core/moveClassification';
import type { GameHeaders, GameTree, LanguageId, MoveNode, UiThemeId } from '../types/chess';
import type { LiveShadowSyncStatus } from '../hooks/useLiveBroadcast';

export interface MultiPgnEntry {
  index: number;
  label: string;
  pgn: string;
}

export interface VariationPickerState {
  parentNodeId: string;
  selectedIndex: number;
}

interface MoveTreePanelProps {
  lang: LanguageId;
  uiTheme?: UiThemeId;
  tree: GameTree;
  multiPgnList: MultiPgnEntry[];
  activeMultiPgnIndex: number;
  variationPicker?: VariationPickerState | null;
  onVariationPickerSelect?: (childNodeId: string) => void;
  onVariationPickerHover?: (index: number) => void;
  onVariationPickerClose?: () => void;
  onSelectMultiPgnIndex: (index: number) => void;
  onSelectNode: (nodeId: string) => void;
  onPromoteVariation: (nodeId: string) => void;
  onPromoteToMainline?: (nodeId: string) => void;
  onDeleteSubtree: (nodeId: string) => void;
  onToggleNag: (nodeId: string, nagCode: number) => void;
  onUpdateComment: (nodeId: string, comment: string) => void;
  onUpdateHeaders: (patch: Partial<GameHeaders>) => void;
  onExploreHorizonFromNode?: (nodeId: string) => void;
  onSparFromNode?: (nodeId: string) => void;
  onNewGame: () => void;
  onOpenPgnFile: () => void;
  onSavePgnFile: () => void;
  onExportPdf?: () => void;
  onSaveToLibrary: () => void;
  onImportPgnOrFenText: (text: string) => boolean;
  onCopyPgn: () => void;
  onCopyFen: () => void;
  liveShadowSync?: LiveShadowSyncStatus | null;
  onJumpToLiveTip?: () => void;
}

const BADGE_VISIBLE_CLASSES = new Set(['blunder', 'mistake', 'inaccuracy', 'brilliant']);

const DEPTH_BORDER_COLORS = ['#C99A5B', '#6CA6D9', '#78A989', '#B98AD9'];

const HAS_RAW_PGN_TAGS_RE =
  /\[%(?:eval|clk|cal|csl|emt|mct)\s+[^\]]*\]|(?:^|\|)\s*\[(?:[+-]?\d+(?:\.\d+)?|#-?\d+)\]/i;

function getNodeEvalDisplay(node: MoveNode, meta: ExtractedCommentMeta): string | null {
  if (typeof node.evalCp === 'number' || typeof node.evalMate === 'number') {
    return formatEval(node.evalCp, node.evalMate);
  }
  return meta.evalText ?? null;
}

function formatMoveHeaderLabel(node: MoveNode): string {
  const mNum = node.moveNumber ?? Math.ceil(node.ply / 2);
  const prefix = node.turnBefore === 'w' ? `${mNum}.` : `${mNum}...`;
  const nags = node.nags.map((c) => NAG_BY_CODE[c]?.glyph ?? '').join('');
  return `${prefix}${node.san}${nags}`;
}

export const MoveTreePanel: React.FC<MoveTreePanelProps> = ({
  lang,
  uiTheme = 'dark',
  tree,
  multiPgnList,
  activeMultiPgnIndex,
  variationPicker,
  onVariationPickerSelect,
  onVariationPickerHover,
  onVariationPickerClose,
  onSelectMultiPgnIndex,
  onSelectNode,
  onPromoteVariation,
  onPromoteToMainline,
  onDeleteSubtree,
  onToggleNag,
  onUpdateComment,
  onUpdateHeaders,
  onExploreHorizonFromNode,
  onSparFromNode,
  onNewGame,
  onOpenPgnFile,
  onSavePgnFile,
  onExportPdf,
  onSaveToLibrary,
  onImportPgnOrFenText,
  onCopyPgn,
  onCopyFen,
  liveShadowSync,
  onJumpToLiveTip,
}) => {
  const isNl = lang === 'nl';
  const isLightTheme = uiTheme.startsWith('light');
  const [viewMode, setViewMode] = useState<'tree' | 'columns'>('columns');
  const [showEvals, setShowEvals] = useState<boolean>(false);
  const [showComments, setShowComments] = useState<boolean>(true);
  const [showClocks, setShowClocks] = useState<boolean>(false);
  const [showBadges, setShowBadges] = useState<boolean>(true);
  const [showAnnotator, setShowAnnotator] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [showHeaderEditor, setShowHeaderEditor] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [pasteError, setPasteError] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [collapsedBranches, setCollapsedBranches] = useState<Record<string, boolean>>({});
  const [collapsedColRows, setCollapsedColRows] = useState<Record<number, boolean>>({});
  const [pendingToolbarDeleteId, setPendingToolbarDeleteId] = useState<string | null>(null);

  // Right-click context menu state
  const [contextMenu, setContextMenu] = useState<{
    nodeId: string;
    x: number;
    y: number;
    confirmDelete: boolean;
  } | null>(null);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const [panelWidth, setPanelWidth] = useState<number>(440);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);
  const commentInputRef = useRef<HTMLInputElement | null>(null);

  const isCompactToolbar = panelWidth < 410;

  const currentNode = tree.nodes[tree.currentNodeId];
  const rootNode = tree.nodes[tree.rootId];

  const lineage = useMemo(() => getActiveLineageInfo(tree), [tree]);

  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setPanelWidth((prev) => (prev === el.clientWidth ? prev : el.clientWidth));
      }
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setPendingToolbarDeleteId(null);
    const container = scrollContainerRef.current;
    const el = activeMoveRef.current;
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (cRect.height <= 0 || eRect.height <= 0) return;
    if (eRect.top < cRect.top + 8) {
      container.scrollTop -= cRect.top + 8 - eRect.top;
    } else if (eRect.bottom > cRect.bottom - 8) {
      container.scrollTop += eRect.bottom - (cRect.bottom - 8);
    }
  }, [tree.currentNodeId, viewMode]);

  useEffect(() => {
    if (!contextMenu) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (contextMenuRef.current && contextMenuRef.current.contains(ev.target as Node)) {
        return;
      }
      setContextMenu(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [contextMenu]);

  const flashCopied = (label: string) => {
    setCopiedLabel(label);
    setTimeout(() => setCopiedLabel(null), 1600);
  };

  const isNodeInSideVariation = (nodeId: string): boolean => {
    let cur: MoveNode | undefined = tree.nodes[nodeId];
    while (cur && cur.parentId) {
      const p: MoveNode | undefined = tree.nodes[cur.parentId];
      if (p && p.children.indexOf(cur.id) > 0) return true;
      cur = p;
    }
    return false;
  };

  const handleRequestDelete = (nodeId: string) => {
    const moveCount = countSubtreeMoves(tree, nodeId);
    if (moveCount > 3 && pendingToolbarDeleteId !== nodeId) {
      setPendingToolbarDeleteId(nodeId);
      return;
    }
    setPendingToolbarDeleteId(null);
    onDeleteSubtree(nodeId);
  };

  const openContextMenu = (e: React.MouseEvent, nodeId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const clampedX = Math.min(window.innerWidth - 256, Math.max(8, e.clientX));
    const clampedY = Math.min(window.innerHeight - 400, Math.max(8, e.clientY));
    setContextMenu({
      nodeId,
      x: clampedX,
      y: clampedY,
      confirmDelete: false,
    });
  };

  // Build 2-column GM notation rows from the mainline, including attached side variations!
  const columnRows = useMemo(() => {
    const mainline = getMainlineNodes(tree).slice(1);
    const rows: Array<{
      moveNumber: number;
      white?: MoveNode;
      black?: MoveNode;
      whiteVariations: string[];
      blackVariations: string[];
    }> = [];

    for (const node of mainline) {
      const mNum = node.moveNumber ?? Math.ceil(node.ply / 2);
      const parent = node.parentId ? tree.nodes[node.parentId] : undefined;
      const sideVars =
        parent && parent.children[0] === node.id ? parent.children.slice(1) : [];

      if (node.turnBefore === 'w') {
        rows.push({
          moveNumber: mNum,
          white: node,
          whiteVariations: sideVars,
          blackVariations: [],
        });
      } else {
        const last = rows[rows.length - 1];
        if (last && last.moveNumber === mNum && !last.black) {
          last.black = node;
          last.blackVariations = sideVars;
        } else {
          rows.push({
            moveNumber: mNum,
            black: node,
            whiteVariations: [],
            blackVariations: sideVars,
          });
        }
      }
    }
    return rows;
  }, [tree]);

  const allVariationRootIds = useMemo(() => {
    const ids: string[] = [];
    for (const node of Object.values(tree.nodes)) {
      if (node.children.length > 1) {
        ids.push(...node.children.slice(1));
      }
    }
    return ids;
  }, [tree.nodes]);

  const allVariationRowNumbers = useMemo(() => {
    return columnRows
      .filter((row) => row.whiteVariations.length > 0 || row.blackVariations.length > 0)
      .map((row) => row.moveNumber);
  }, [columnRows]);

  const hasAnyVariation = allVariationRootIds.length > 0;
  const areAllVariationsCollapsed =
    hasAnyVariation &&
    allVariationRootIds.every((id) => Boolean(collapsedBranches[id])) &&
    allVariationRowNumbers.every((mNum) => Boolean(collapsedColRows[mNum]));

  const handleToggleAllVariations = () => {
    if (!hasAnyVariation) return;
    if (areAllVariationsCollapsed) {
      setCollapsedBranches({});
      setCollapsedColRows({});
    } else {
      const nextBranches: Record<string, boolean> = {};
      for (const id of allVariationRootIds) nextBranches[id] = true;
      const nextRows: Record<number, boolean> = {};
      for (const mNum of allVariationRowNumbers) nextRows[mNum] = true;
      setCollapsedBranches(nextBranches);
      setCollapsedColRows(nextRows);
    }
  };

  const renderNagGlyphs = (nags: number[]) => {
    if (!nags || nags.length === 0) return null;
    return nags.map((code) => {
      const def = NAG_BY_CODE[code];
      if (!def) return null;
      return (
        <span
          key={code}
          data-nag-code={code}
          className="nag-glyph ml-0.5 font-semibold"
          style={{ color: def.color }}
          title={def.label}
        >
          {def.glyph}
        </span>
      );
    });
  };

  const renderClassificationBadge = (node: MoveNode) => {
    if (
      !showBadges ||
      !node.classification ||
      node.nags.length > 0 ||
      !BADGE_VISIBLE_CLASSES.has(node.classification)
    ) {
      return null;
    }
    const meta =
      CLASSIFICATION_META[node.classification as keyof typeof CLASSIFICATION_META];
    if (!meta) return null;
    const color = isLightTheme ? meta.lightColor : meta.darkColor;
    const label = `${getClassificationLabel(node.classification, lang)} (${meta.glyph})`;
    return (
      <span
        data-testid="move-classification-badge"
        data-classification={node.classification}
        aria-label={label}
        title={label}
        className="ml-0.5 inline-flex shrink-0 items-center font-mono text-[10px] font-bold leading-none"
        style={{ color }}
      >
        {meta.glyph}
      </span>
    );
  };

  const renderMoveChip = (node: MoveNode, forceMoveNum: boolean, compact = false) => {
    const isCurrent = node.id === tree.currentNodeId;
    const isAncestor =
      !isCurrent && lineage.isInSideVariation && lineage.ancestorIds.has(node.id);
    const showNum = node.turnBefore === 'w' || forceMoveNum;
    const mNum = node.moveNumber ?? Math.ceil(node.ply / 2);
    const numPrefix = showNum ? (node.turnBefore === 'w' ? `${mNum}.` : `${mNum}...`) : '';
    const meta = extractPgnCommentMeta(node.comment);
    const startingMeta = node.startingComment ? extractPgnCommentMeta(node.startingComment) : null;
    const evalDisplay = showEvals ? getNodeEvalDisplay(node, meta) : null;
    const clockDisplay = showClocks ? meta.clockText : undefined;
    const startingCommentText = showComments && startingMeta ? startingMeta.cleanText : '';
    const commentText = showComments ? meta.cleanText : '';
    const isLongComment = commentText.length > 50;

    return (
      <React.Fragment key={node.id}>
        {startingCommentText && (
          <span className="mx-1 italic text-[var(--sh-text-secondary)]">{startingCommentText}</span>
        )}
        <button
          ref={isCurrent ? activeMoveRef : undefined}
          data-testid={`move-node-${node.id}`}
          data-active={isCurrent ? 'true' : undefined}
          onClick={() => onSelectNode(node.id)}
          onContextMenu={(e) => openContextMenu(e, node.id)}
          className={`inline-flex items-baseline rounded-[2px] px-1.5 py-0.5 font-mono ${
            compact ? 'text-[11.5px]' : 'text-[12.5px]'
          } transition ${
            isCurrent
              ? 'bg-[var(--sh-bg-elevated)] font-semibold text-[var(--sh-text-primary)] shadow-[inset_2px_0_0_0_var(--sh-accent-text,var(--shamata-accent,#C99A5B))]'
              : isAncestor
                ? 'bg-[var(--sh-bg-subtle)] text-[var(--sh-text-primary)]'
                : 'text-[var(--sh-text-primary)] hover:bg-[var(--sh-bg-elevated)]'
          }`}
        >
          {numPrefix && (
            <span
              className={`mr-1 text-[11px] ${
                isCurrent || isAncestor
                  ? 'text-[var(--sh-accent-text)]'
                  : 'text-[var(--sh-text-muted)]'
              }`}
            >
              {numPrefix}
            </span>
          )}
          <span>{node.san}</span>
          {renderNagGlyphs(node.nags)}
          {renderClassificationBadge(node)}
          {evalDisplay && (
            <span
              className={`ml-1 rounded px-1 py-0 text-[9.5px] font-normal tabular-nums ${
                isCurrent
                  ? 'bg-[var(--sh-bg-subtle)] text-[var(--sh-text-secondary)]'
                  : 'bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)]'
              }`}
            >
              {evalDisplay}
            </span>
          )}
          {clockDisplay && (
            <span
              className={`ml-1 rounded px-1 py-0 text-[9.5px] font-normal tabular-nums ${
                isCurrent
                  ? 'bg-[var(--sh-bg-subtle)] text-[var(--sh-text-secondary)]'
                  : 'bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)]'
              }`}
            >
              {clockDisplay}
            </span>
          )}
        </button>

        {commentText && !isLongComment && (
          <span className="mx-1 inline text-[11.5px] italic text-[var(--sh-text-secondary)] break-words">
            {commentText}
          </span>
        )}

        {commentText && isLongComment && (
          <div className="move-note my-1 w-full basis-full rounded border-l-2 border-[#8A6A3E] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 font-sans text-[11.5px] italic leading-relaxed text-[var(--sh-text-secondary)] break-words">
            {commentText}
          </div>
        )}
      </React.Fragment>
    );
  };

  const renderBranch = (
    startNodeId: string,
    depth: number,
    parentCode: string,
    compact = false
  ): React.ReactNode => {
    const elements: React.ReactNode[] = [];
    let cursor: MoveNode | undefined = tree.nodes[startNodeId];
    let forceNumber = true;

    while (cursor) {
      elements.push(renderMoveChip(cursor, forceNumber, compact));
      forceNumber = Boolean(showComments && formatDisplayComment(cursor.comment));

      const parentOfCursor: MoveNode | undefined = cursor.parentId
        ? tree.nodes[cursor.parentId]
        : undefined;

      if (
        parentOfCursor &&
        parentOfCursor.children.length > 1 &&
        parentOfCursor.children[0] === cursor.id
      ) {
        const siblings = parentOfCursor.children.slice(1);
        const accentColor = DEPTH_BORDER_COLORS[depth % DEPTH_BORDER_COLORS.length];

        elements.push(
          <div
            key={`vars-${parentOfCursor.id}`}
            className="my-1.5 w-full basis-full space-y-1 pl-2.5"
            style={{ borderLeft: `2px solid ${accentColor}` }}
          >
            {siblings.map((sibId, sIdx) => {
              const sibNode = tree.nodes[sibId];
              if (!sibNode) return null;
              const varCode = formatVariationCode(parentCode, sIdx + 1);
              const containsActive = lineage.ancestorIds.has(sibId);
              const isCollapsed = Boolean(collapsedBranches[sibId]) && !containsActive;
              const subMoves = countSubtreeMoves(tree, sibId);
              const mNum = sibNode.moveNumber ?? Math.ceil(sibNode.ply / 2);
              const headMoveText =
                sibNode.turnBefore === 'w'
                  ? `${mNum}.${sibNode.san}`
                  : `${mNum}...${sibNode.san}`;

              return (
                <div
                  key={sibId}
                  className="rounded bg-[var(--sh-bg-surface)] px-2 py-1 text-[12px] leading-relaxed text-[var(--sh-text-secondary)]"
                >
                  <div className="flex flex-wrap items-baseline gap-y-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedBranches((prev) => ({
                          ...prev,
                          [sibId]: !prev[sibId],
                        }))
                      }
                      title={
                        isCollapsed
                          ? isNl
                            ? 'Variant uitklappen'
                            : 'Expand variation'
                          : isNl
                            ? 'Variant inklappen'
                            : 'Collapse variation'
                      }
                      className="mr-1.5 inline-flex items-center gap-0.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-app)] px-1.5 py-0 font-mono text-[10px] font-semibold text-sh-accent-text transition hover:border-sh-accent"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-2.5 w-2.5" />
                      ) : (
                        <ChevronDown className="h-2.5 w-2.5" />
                      )}
                      <span>{varCode}</span>
                    </button>

                    {isCollapsed ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCollapsedBranches((prev) => ({ ...prev, [sibId]: false }));
                          onSelectNode(sibId);
                        }}
                        className="font-mono text-[11.5px] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]"
                      >
                        {headMoveText}{' '}
                        <span className="text-[10.5px] text-[var(--sh-text-muted)]">
                          ({subMoves} {isNl ? 'zetten' : 'plies'})
                        </span>
                      </button>
                    ) : (
                      renderBranch(sibId, depth + 1, varCode, compact)
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );
        forceNumber = true;
      }

      const nextMainId: string | undefined = cursor.children[0];
      cursor = nextMainId ? tree.nodes[nextMainId] : undefined;
    }

    return elements;
  };

  const canPromoteCurrent = currentNode ? isNodeInSideVariation(currentNode.id) : false;
  const firstMoveId = rootNode?.children[0];
  const rootCommentText = formatDisplayComment(rootNode?.comment);

  // MoveTree Variation Picker items
  const pickerParent = variationPicker ? tree.nodes[variationPicker.parentNodeId] : undefined;
  const pickerChildren = useMemo(() => {
    if (!pickerParent || pickerParent.children.length <= 1) return [];
    return pickerParent.children
      .map((cid) => tree.nodes[cid])
      .filter((n): n is MoveNode => Boolean(n));
  }, [pickerParent, tree.nodes]);

  useEffect(() => {
    const hasPicker = Boolean(variationPicker && pickerChildren.length > 1);
    if (!contextMenu && !showPasteModal && !showHeaderEditor && !hasPicker) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"]')) return;
      if (contextMenu) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        setContextMenu(null);
        return;
      }
      if (showPasteModal || showHeaderEditor) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        setShowPasteModal(false);
        setShowHeaderEditor(false);
        return;
      }
      if (hasPicker && onVariationPickerClose) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        onVariationPickerClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    contextMenu,
    showPasteModal,
    showHeaderEditor,
    variationPicker,
    pickerChildren.length,
    onVariationPickerClose,
  ]);

  const contextTargetNode = contextMenu ? tree.nodes[contextMenu.nodeId] : undefined;
  const contextCanPromote = contextTargetNode
    ? isNodeInSideVariation(contextTargetNode.id)
    : false;
  const contextSubtreeCount = contextTargetNode
    ? countSubtreeMoves(tree, contextTargetNode.id)
    : 0;

  return (
    <div
      ref={panelRef}
      data-testid="move-tree-panel"
      className="relative flex h-full w-full min-w-0 flex-col bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)]"
    >
      {/* PGN, View Mode & Tree Toolbar */}
      <div
        className={`flex items-center justify-between gap-0.5 overflow-x-auto whitespace-nowrap border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] py-1 ${
          isCompactToolbar ? 'px-1.5' : 'px-2'
        }`}
      >
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            onClick={onNewGame}
            title={t(lang, 'newGameEmpty')}
            className={`flex shrink-0 items-center rounded py-1 text-[11px] text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${
              isCompactToolbar ? 'gap-0.5 px-1' : 'gap-1 px-1.5'
            }`}
          >
            <FilePlus2 className="h-3.5 w-3.5 text-sh-accent-text" />
            <span>{t(lang, 'newBtn')}</span>
          </button>
          <button
            onClick={onOpenPgnFile}
            title={t(lang, 'openPgnFile')}
            aria-label={t(lang, 'openPgnFile')}
            className={`flex shrink-0 items-center gap-1 rounded py-1 text-[11px] text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${
              isCompactToolbar ? 'px-1' : 'px-1.5'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            {!isCompactToolbar && <span>{t(lang, 'openBtn')}</span>}
          </button>
          <button
            onClick={onSavePgnFile}
            title={t(lang, 'saveAsPgn')}
            aria-label={t(lang, 'saveAsPgn')}
            className={`flex shrink-0 items-center gap-1 rounded py-1 text-[11px] text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${
              isCompactToolbar ? 'px-1' : 'px-1.5'
            }`}
          >
            <Save className="h-3.5 w-3.5 text-sh-accent-text" />
            {!isCompactToolbar && <span>.PGN</span>}
          </button>
          {onExportPdf && (
            <button
              onClick={onExportPdf}
              title={
                isNl
                  ? 'Exporteer professioneel partijrapport als .PDF'
                  : 'Export professional game report as .PDF'
              }
              aria-label={
                isNl
                  ? 'Exporteer professioneel partijrapport als .PDF'
                  : 'Export professional game report as .PDF'
              }
              className={`flex shrink-0 items-center gap-1 rounded py-1 text-[11px] text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${
                isCompactToolbar ? 'px-1' : 'px-1.5'
              }`}
            >
              <FileDown className="h-3.5 w-3.5 text-sh-accent-text" />
              {!isCompactToolbar && <span>.PDF</span>}
            </button>
          )}
          <button
            onClick={onSaveToLibrary}
            title={t(lang, 'saveToMyGames')}
            aria-label={t(lang, 'saveToMyGames')}
            className={`flex shrink-0 items-center gap-1 rounded py-1 text-[11px] text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${
              isCompactToolbar ? 'px-1' : 'px-1.5'
            }`}
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              setPasteError(false);
              setShowHeaderEditor(false);
              setShowPasteModal((v) => !v);
            }}
            title={t(lang, 'pasteBtn')}
            aria-label={t(lang, 'pasteBtn')}
            className={`flex shrink-0 items-center gap-1 rounded py-1 text-[11px] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${
              showPasteModal ? 'bg-[var(--sh-bg-elevated)] text-sh-accent-text' : 'text-[var(--sh-text-secondary)]'
            } ${isCompactToolbar ? 'px-1' : 'px-1.5'}`}
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {liveShadowSync && onJumpToLiveTip && (
            <button
              type="button"
              data-testid="live-shadow-sync-chip"
              onClick={onJumpToLiveTip}
              title={
                isNl
                  ? `Spring terug naar live zet ${liveShadowSync.moveLabel} (G)`
                  : `Jump back to live move ${liveShadowSync.moveLabel} (G)`
              }
              className="inline-flex shrink-0 items-center gap-1.5 border border-sh-border-strong bg-sh-elevated px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-sh-primary transition hover:border-sh-accent"
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sh-status-success)]"
                aria-hidden="true"
              />
              <span>
                Live: {liveShadowSync.moveLabel}
                {liveShadowSync.pliesBehind > 0 ? ` (+${liveShadowSync.pliesBehind})` : ''}
              </span>
              <kbd className="text-[9.5px] text-sh-muted">G</kbd>
            </button>
          )}
          {/* Tree vs 2-Column GM Notation Switcher */}
          <div className="flex shrink-0 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-0.5">
            <button
              onClick={() => setViewMode('tree')}
              title={t(lang, 'treeViewTooltip')}
              aria-label={t(lang, 'treeViewTooltip')}
              className={`rounded py-0.5 text-[10.5px] transition ${
                isCompactToolbar ? 'px-1' : 'px-1.5'
              } ${
                viewMode === 'tree'
                  ? 'bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                  : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
              }`}
            >
              <GitBranch className="h-3 w-3" />
            </button>
            <button
              onClick={() => setViewMode('columns')}
              title={t(lang, 'columnsViewTooltip')}
              aria-label={t(lang, 'columnsViewTooltip')}
              className={`rounded py-0.5 text-[10.5px] transition ${
                isCompactToolbar ? 'px-1' : 'px-1.5'
              } ${
                viewMode === 'columns'
                  ? 'bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                  : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
              }`}
            >
              <Columns2 className="h-3 w-3" />
            </button>
          </div>

          <button
            onClick={() => {
              onCopyFen();
              flashCopied('FEN');
            }}
            title={isNl ? 'Kopieer huidige FEN' : 'Copy current FEN'}
            className={`shrink-0 rounded py-1 font-mono text-[10.5px] text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${
              isCompactToolbar ? 'px-1' : 'px-1.5'
            }`}
          >
            {copiedLabel === 'FEN' ? 'FEN ✓' : 'FEN'}
          </button>
          <button
            onClick={() => {
              onCopyPgn();
              flashCopied('PGN');
            }}
            title={isNl ? 'Kopieer volledige PGN met zijlijnen' : 'Copy full PGN with variations'}
            className={`flex shrink-0 items-center gap-1 rounded py-1 font-mono text-[10.5px] text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] ${
              isCompactToolbar ? 'px-1' : 'px-1.5'
            }`}
          >
            {!isCompactToolbar && <Copy className="h-3 w-3" />}
            <span>{copiedLabel === 'PGN' ? 'PGN ✓' : 'PGN'}</span>
          </button>
        </div>
      </div>

      {/* On-Demand Display Controls Sub-Toolbar */}
      <div
        className={`flex items-center justify-between gap-0.5 overflow-x-auto whitespace-nowrap border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] py-1 ${
          isCompactToolbar ? 'px-1.5' : 'px-2'
        }`}
      >
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            data-testid="movetree-toggle-evals"
            onClick={() => setShowEvals((v) => !v)}
            title={t(lang, 'toggleEvalsTooltip')}
            aria-pressed={showEvals}
            className={`inline-flex shrink-0 items-center gap-1 rounded border py-0.5 font-mono text-[10px] transition ${
              isCompactToolbar ? 'px-1' : 'px-1.5'
            } ${
              showEvals
                ? 'border-[#8A6A3E] bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <span>±0.0</span>
            <span className="font-sans">Eval</span>
          </button>

          <button
            type="button"
            data-testid="movetree-toggle-comments"
            onClick={() => setShowComments((v) => !v)}
            title={t(lang, 'toggleCommentsTooltip')}
            aria-pressed={showComments}
            className={`inline-flex shrink-0 items-center gap-1 rounded border py-0.5 text-[10px] transition ${
              isCompactToolbar ? 'px-1' : 'px-1.5'
            } ${
              showComments
                ? 'border-[#8A6A3E] bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <MessageSquare className="h-3 w-3" />
            <span>{isNl ? 'Notities' : 'Comments'}</span>
          </button>

          <button
            type="button"
            data-testid="movetree-toggle-clocks"
            onClick={() => setShowClocks((v) => !v)}
            title={t(lang, 'toggleClocksTooltip')}
            aria-pressed={showClocks}
            className={`inline-flex shrink-0 items-center gap-1 rounded border py-0.5 text-[10px] transition ${
              isCompactToolbar ? 'px-1' : 'px-1.5'
            } ${
              showClocks
                ? 'border-[#8A6A3E] bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <Clock className="h-3 w-3" />
            <span>{isNl ? 'Klok' : 'Clocks'}</span>
          </button>

          <button
            type="button"
            data-testid="movetree-toggle-badges"
            onClick={() => setShowBadges((v) => !v)}
            title={t(lang, 'moveBadgesToggle')}
            aria-pressed={showBadges}
            className={`inline-flex shrink-0 items-center gap-1 rounded border py-0.5 text-[10px] transition ${
              isCompactToolbar ? 'px-1' : 'px-1.5'
            } ${
              showBadges
                ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
            }`}
          >
            <span className="font-mono text-[9.5px] font-bold">?!</span>
            <span>{t(lang, 'moveBadgesToggle')}</span>
          </button>
        </div>

        <button
          type="button"
          data-testid="movetree-toggle-variations"
          onClick={handleToggleAllVariations}
          disabled={!hasAnyVariation}
          title={
            areAllVariationsCollapsed
              ? t(lang, 'expandAllVariations')
              : t(lang, 'collapseAllVariations')
          }
          aria-label={
            areAllVariationsCollapsed
              ? t(lang, 'expandAllVariations')
              : t(lang, 'collapseAllVariations')
          }
          className={`inline-flex shrink-0 items-center gap-1 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] py-0.5 text-[10px] text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-border-strong)] hover:text-[var(--sh-text-primary)] disabled:cursor-not-allowed disabled:opacity-40 ${
            isCompactToolbar ? 'px-1' : 'px-1.5'
          }`}
        >
          {areAllVariationsCollapsed ? (
            <ChevronsUpDown className="h-3 w-3 text-sh-accent-text" />
          ) : (
            <ChevronsDownUp className="h-3 w-3 text-sh-accent-text" />
          )}
          <span>
            {areAllVariationsCollapsed
              ? isCompactToolbar
                ? isNl
                  ? 'Uitklappen'
                  : 'Expand'
                : t(lang, 'expandAllVariations')
              : isCompactToolbar
                ? isNl
                  ? 'Inklappen'
                  : 'Collapse'
                : t(lang, 'collapseAllVariations')}
          </span>
        </button>
      </div>

      {/* Multi-Game PGN Browser Strip */}
      {multiPgnList.length > 1 && (
        <div className="flex items-center gap-1.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1 text-[11px]">
          <span className="shrink-0 font-mono text-[10.5px] text-sh-accent-text">
            {activeMultiPgnIndex + 1}/{multiPgnList.length}
          </span>
          <select
            value={activeMultiPgnIndex}
            onChange={(e) => onSelectMultiPgnIndex(Number(e.target.value))}
            className="min-w-0 flex-1 truncate rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-0.5 text-[11px] text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
          >
            {multiPgnList.map((g) => (
              <option key={g.index} value={g.index}>
                {g.label}
              </option>
            ))}
          </select>
          <button
            disabled={activeMultiPgnIndex <= 0}
            onClick={() => onSelectMultiPgnIndex(activeMultiPgnIndex - 1)}
            className="rounded p-0.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            disabled={activeMultiPgnIndex >= multiPgnList.length - 1}
            onClick={() => onSelectMultiPgnIndex(activeMultiPgnIndex + 1)}
            className="rounded p-0.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Body Wrapper (bounded overlays never overlap toolbars or multiPgnList) */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {/* Paste PGN / FEN Bounded Overlay Drawer */}
        {showPasteModal && (
          <div
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (contextMenu || document.querySelector('[role="dialog"]')) return;
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                setShowPasteModal(false);
              }
            }}
            className="absolute inset-x-2 top-2 z-30 max-h-[calc(100%-16px)] overflow-y-auto rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-2.5 shadow-2xl"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-sh-accent-text">
                {isNl ? 'Plak PGN of FEN' : 'Paste PGN or FEN'}
              </span>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                aria-label={t(lang, 'close')}
                className="rounded p-0.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <textarea
              value={pasteDraft}
              onChange={(e) => setPasteDraft(e.target.value)}
              placeholder={t(lang, 'pastePlaceholder')}
              rows={3}
              className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] p-2 font-mono text-xs text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-sh-accent focus:outline-none"
            />
            {pasteError && (
              <p className="mt-1 text-[11px] text-[#E07A73]">{t(lang, 'pasteError')}</p>
            )}
            <div className="mt-1.5 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="rounded px-2.5 py-1 text-xs text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const ok = onImportPgnOrFenText(pasteDraft);
                  if (ok) {
                    setPasteDraft('');
                    setShowPasteModal(false);
                  } else {
                    setPasteError(true);
                  }
                }}
                className="rounded bg-[#C99A5B] px-3 py-1 text-xs font-semibold text-[#161514] hover:bg-[#D6A86A]"
              >
                {t(lang, 'loadBtn')}
              </button>
            </div>
          </div>
        )}

        {/* Bounded Overlay PGN Metadata Editor */}
        {showHeaderEditor && (
          <div
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (contextMenu || document.querySelector('[role="dialog"]')) return;
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                setShowHeaderEditor(false);
              }
            }}
            className="absolute inset-x-2 top-2 z-30 max-h-[calc(100%-16px)] overflow-y-auto rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-2.5 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-sh-accent-text">
                {isNl ? 'Partijgegevens bewerken' : 'Edit Game Headers'}
              </span>
              <button
                type="button"
                onClick={() => setShowHeaderEditor(false)}
                aria-label={t(lang, 'close')}
                className="rounded p-0.5 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <input
                type="text"
                value={tree.headers.White || ''}
                onChange={(e) => onUpdateHeaders({ White: e.target.value })}
                placeholder={isNl ? 'Wit speler' : 'White player'}
                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              />
              <input
                type="text"
                value={tree.headers.WhiteElo || ''}
                onChange={(e) => onUpdateHeaders({ WhiteElo: e.target.value })}
                placeholder={isNl ? 'Wit Elo' : 'White Elo'}
                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 font-mono text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              />
              <input
                type="text"
                value={tree.headers.Black || ''}
                onChange={(e) => onUpdateHeaders({ Black: e.target.value })}
                placeholder={isNl ? 'Zwart speler' : 'Black player'}
                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              />
              <input
                type="text"
                value={tree.headers.BlackElo || ''}
                onChange={(e) => onUpdateHeaders({ BlackElo: e.target.value })}
                placeholder={isNl ? 'Zwart Elo' : 'Black Elo'}
                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 font-mono text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              />
              <input
                type="text"
                value={tree.headers.Event || ''}
                onChange={(e) => onUpdateHeaders({ Event: e.target.value })}
                placeholder={isNl ? 'Toernooi / Event' : 'Tournament / Event'}
                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              />
              <input
                type="text"
                value={tree.headers.Site || ''}
                onChange={(e) => onUpdateHeaders({ Site: e.target.value })}
                placeholder={isNl ? 'Locatie / Site' : 'Location / Site'}
                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              />
              <input
                type="text"
                value={tree.headers.Date || ''}
                onChange={(e) => onUpdateHeaders({ Date: e.target.value })}
                placeholder="YYYY.MM.DD"
                className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 font-mono text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={tree.headers.Round || ''}
                  onChange={(e) => onUpdateHeaders({ Round: e.target.value })}
                  placeholder={isNl ? 'Ronde' : 'Round'}
                  className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 font-mono text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                />
                <input
                  type="text"
                  value={tree.headers.ECO || ''}
                  onChange={(e) => onUpdateHeaders({ ECO: e.target.value })}
                  placeholder="ECO"
                  className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 font-mono text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                />
              </div>
              <select
                value={tree.headers.Result || '*'}
                onChange={(e) => onUpdateHeaders({ Result: e.target.value })}
                className="col-span-2 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 font-mono text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
              >
                <option value="*">{isNl ? '* (Lopend / Studie)' : '* (Ongoing / Study)'}</option>
                <option value="1-0">{isNl ? '1-0 (Wit wint)' : '1-0 (White wins)'}</option>
                <option value="0-1">{isNl ? '0-1 (Zwart wint)' : '0-1 (Black wins)'}</option>
                <option value="1/2-1/2">{isNl ? '1/2-1/2 (Remise)' : '1/2-1/2 (Draw)'}</option>
              </select>
            </div>
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowHeaderEditor(false)}
                className="rounded bg-[#C99A5B] px-3 py-1 text-xs font-semibold text-[#161514] hover:bg-[#D6A86A]"
              >
                {t(lang, 'doneBtn')}
              </button>
            </div>
          </div>
        )}

        {/* Game Header Summary */}
        <div className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-3 py-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--sh-text-muted)]">
            <span className="truncate">
              <strong className="font-medium text-[var(--sh-text-primary)]">
                {tree.headers.White || t(lang, 'white')}
              </strong>
              {tree.headers.WhiteElo ? ` (${tree.headers.WhiteElo})` : ''}
              {' – '}
              <strong className="font-medium text-[var(--sh-text-primary)]">
                {tree.headers.Black || t(lang, 'black')}
              </strong>
              {tree.headers.BlackElo ? ` (${tree.headers.BlackElo})` : ''}
              {tree.headers.Event ? ` · ${tree.headers.Event}` : ''}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {tree.headers.ECO && (
                <span className="rounded bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sh-text-secondary)]">
                  {tree.headers.ECO}
                </span>
              )}
              <span className="font-mono text-sh-accent-text">{tree.headers.Result || '*'}</span>
              <button
                onClick={() => {
                  setShowPasteModal(false);
                  setShowHeaderEditor((v) => !v);
                }}
                title={t(lang, 'editHeadersTooltip')}
                aria-label={t(lang, 'editHeadersTooltip')}
                className={`rounded p-1 transition ${
                  showHeaderEditor
                    ? 'bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                    : 'text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                {showHeaderEditor ? <Check className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
              </button>
            </div>
          </div>
        </div>

      {/* Active Path Breadcrumb Bar (visible whenever inside a side variation or branching exists) */}
      {firstMoveId && lineage.isInSideVariation && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2.5 py-1 text-[10.5px]">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (lineage.mainlineSplitReturnId) {
                  onSelectNode(lineage.mainlineSplitReturnId);
                }
              }}
              className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-medium text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
            >
              {isNl ? 'Hoofdlijn' : 'Mainline'}
            </button>

            {lineage.forks.map((fork) => (
              <React.Fragment key={fork.chosenChildId}>
                <span className="text-[var(--sh-text-muted)]">→</span>
                <button
                  type="button"
                  onClick={() => onSelectNode(fork.chosenChildId)}
                  className="inline-flex items-center gap-1 rounded border border-[#5A472B] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-mono text-sh-accent-text transition hover:border-sh-accent"
                >
                  <span className="font-bold">[{fork.code}]</span>
                  <span>{fork.moveLabel}</span>
                </button>
              </React.Fragment>
            ))}
          </div>

          {lineage.lastSplitReturnId && (
            <button
              type="button"
              onClick={() => onSelectNode(lineage.lastSplitReturnId!)}
              title={
                isNl
                  ? 'Keer terug naar het splitsingspunt (Backspace)'
                  : 'Return to variation split point (Backspace)'
              }
              className="flex shrink-0 items-center gap-1 rounded border border-[#5A472B] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-sh-accent-text transition hover:border-sh-accent"
            >
              <CornerUpLeft className="h-2.5 w-2.5" />
              <span>{isNl ? 'Splitsing' : 'Split'}</span>
            </button>
          )}
        </div>
      )}

      {/* Inline Variation Picker (triggered on ArrowRight at a fork) */}
      {pickerChildren.length > 1 && variationPicker && (
        <div className="border-b border-[#8A6A3E] bg-[var(--sh-bg-subtle)] p-2.5 shadow-lg">
          <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
            <span className="font-semibold text-sh-accent-text">
              {isNl
                ? 'Kies voortzetting (↑/↓ + Enter of toets 1–9)'
                : 'Choose continuation (↑/↓ + Enter or keys 1–9)'}
            </span>
            <button
              type="button"
              onClick={() => onVariationPickerClose?.()}
              className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--sh-text-secondary)] hover:border-sh-accent"
            >
              Esc
            </button>
          </div>
          <div className="max-h-[180px] space-y-1 overflow-y-auto">
            {pickerChildren.map((child, idx) => {
              const isSelected = idx === variationPicker.selectedIndex;
              const mNum = child.moveNumber ?? Math.ceil(child.ply / 2);
              const moveTxt =
                child.turnBefore === 'w' ? `${mNum}.${child.san}` : `${mNum}...${child.san}`;
              const hasEval =
                typeof child.evalCp === 'number' || typeof child.evalMate === 'number';
              const cleanChildComment = formatDisplayComment(child.comment);
              return (
                <button
                  key={child.id}
                  type="button"
                  onMouseEnter={() => onVariationPickerHover?.(idx)}
                  onClick={() => onVariationPickerSelect?.(child.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-left text-xs transition ${
                    isSelected
                      ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                      : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono text-[10px] font-bold ${
                        isSelected
                          ? 'bg-[#C99A5B] text-[#161514]'
                          : 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-muted)]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="font-mono font-semibold">{moveTxt}</span>
                    {renderNagGlyphs(child.nags)}
                    <span className="rounded bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[9.5px] text-[var(--sh-text-muted)]">
                      {idx === 0
                        ? isNl
                          ? 'Hoofdlijn'
                          : 'Mainline'
                        : `${isNl ? 'Variant' : 'Var'} ${formatVariationCode('', idx)}`}
                    </span>
                    {cleanChildComment && (
                      <span className="truncate text-[11px] italic text-[var(--sh-text-secondary)]">
                        {cleanChildComment}
                      </span>
                    )}
                  </div>
                  {hasEval && (
                    <span className="shrink-0 font-mono text-[10.5px] text-sh-accent-text">
                      {formatEval(child.evalCp, child.evalMate)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Move View: Hierarchical Tree OR Hybrid 2-Column GM Scoresheet */}
      <div
        ref={scrollContainerRef}
        data-testid="move-tree-scroll"
        className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden px-3 py-2.5"
      >
        {!firstMoveId ? (
          <div className="flex h-36 flex-col items-center justify-center text-center text-xs text-[var(--sh-text-muted)]">
            {showComments && rootCommentText && (
              <div className="move-note mb-2 w-full rounded border-l-2 border-sh-accent bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-left text-xs italic text-[var(--sh-text-secondary)] break-words">
                {rootCommentText}
              </div>
            )}
            <p>{t(lang, 'emptyTreePrompt')}</p>
            <p className="mt-1 text-[11px] text-[var(--sh-text-muted)]">{t(lang, 'emptyTreeShortcuts')}</p>
          </div>
        ) : viewMode === 'tree' ? (
          <div className="min-w-0 leading-7">
            {showComments && rootCommentText && (
              <div className="move-note mb-2 rounded border-l-2 border-sh-accent bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs italic text-[var(--sh-text-secondary)] break-words">
                {rootCommentText}
              </div>
            )}
            <div className="flex min-w-0 flex-wrap items-baseline gap-y-1">
              {renderBranch(firstMoveId, 0, '')}
            </div>
          </div>
        ) : (
          /* Hybrid 2-Column Grandmaster Scoresheet with expandable inline Side Variations */
          <div className="min-w-0">
            {showComments && rootCommentText && (
              <div className="move-note mb-2 rounded border-l-2 border-sh-accent bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs italic text-[var(--sh-text-secondary)] break-words">
                {rootCommentText}
              </div>
            )}
            <div className="divide-y divide-[var(--sh-border-subtle)] font-mono text-[12px]">
              {columnRows.map((row, idx) => {
                const allRowVars = [...row.whiteVariations, ...row.blackVariations];
                const rowContainsActiveVar = allRowVars.some((vid) =>
                  lineage.ancestorIds.has(vid)
                );
                const rowCollapsed =
                  Boolean(collapsedColRows[row.moveNumber]) && !rowContainsActiveVar;

                const whiteMeta = row.white ? extractPgnCommentMeta(row.white.comment) : null;
                const blackMeta = row.black ? extractPgnCommentMeta(row.black.comment) : null;
                const whiteComment = whiteMeta?.cleanText ?? '';
                const blackComment = blackMeta?.cleanText ?? '';

                const renderCell = (
                  node?: MoveNode,
                  meta?: ExtractedCommentMeta | null,
                  varIds: string[] = []
                ) => {
                  if (!node) return <div className="min-w-0 px-2 py-1 text-[var(--sh-text-muted)]">—</div>;
                  const isCur = node.id === tree.currentNodeId;
                  const isAnc =
                    !isCur && lineage.isInSideVariation && lineage.ancestorIds.has(node.id);
                  const resolvedMeta = meta ?? extractPgnCommentMeta(node.comment);
                  const evalDisplay = showEvals ? getNodeEvalDisplay(node, resolvedMeta) : null;
                  const clockDisplay = showClocks ? resolvedMeta.clockText : undefined;
                  const hasVars = varIds.length > 0;

                  return (
                    <button
                      ref={isCur ? activeMoveRef : undefined}
                      data-testid={`move-node-${node.id}`}
                      data-active={isCur ? 'true' : undefined}
                      onClick={() => onSelectNode(node.id)}
                      onContextMenu={(e) => openContextMenu(e, node.id)}
                      className={`flex min-w-0 w-full items-center justify-between gap-1 rounded-[2px] px-2 py-1 text-left transition ${
                        isCur
                          ? 'bg-[var(--sh-bg-elevated)] font-semibold text-[var(--sh-text-primary)] shadow-[inset_2px_0_0_0_var(--sh-accent-text,var(--shamata-accent,#C99A5B))]'
                          : isAnc
                            ? 'bg-[var(--sh-bg-subtle)] text-[var(--sh-text-primary)]'
                            : 'text-[var(--sh-text-primary)] hover:bg-[var(--sh-bg-elevated)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1 overflow-hidden">
                        <span className="truncate">{node.san}</span>
                        {renderNagGlyphs(node.nags)}
                        {renderClassificationBadge(node)}
                        {hasVars && (
                          <span
                            className="shrink-0 rounded bg-[var(--sh-bg-subtle)] px-1 text-[9.5px] text-[var(--sh-accent-text)]"
                            title={
                              isNl
                                ? `${varIds.length} zijvariant(en)`
                                : `${varIds.length} side variation(s)`
                            }
                          >
                            ⎇{varIds.length}
                          </span>
                        )}
                      </span>
                      {(evalDisplay || clockDisplay) && (
                        <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                          {evalDisplay && (
                            <span
                              className={`text-[10px] tabular-nums ${
                                isCur
                                  ? 'text-[var(--sh-text-secondary)]'
                                  : 'text-[var(--sh-text-muted)]'
                              }`}
                            >
                              {evalDisplay}
                            </span>
                          )}
                          {clockDisplay && (
                            <span
                              className={`text-[9.5px] tabular-nums ${
                                isCur
                                  ? 'text-[var(--sh-text-secondary)]'
                                  : 'text-[var(--sh-text-muted)]'
                              }`}
                            >
                              {clockDisplay}
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                  );
                };

                return (
                  <div
                    key={row.moveNumber}
                    className={`min-w-0 py-0.5 ${idx % 2 === 1 ? 'bg-[var(--sh-bg-subtle)]' : ''}`}
                  >
                    <div className="grid grid-cols-[34px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1">
                      <span className="pr-1 text-right text-[11px] tabular-nums text-[var(--sh-text-muted)]">
                        {row.moveNumber}.
                      </span>
                      {renderCell(row.white, whiteMeta, row.whiteVariations)}
                      {renderCell(row.black, blackMeta, row.blackVariations)}
                    </div>

                    {showComments && (whiteComment || blackComment) && (
                      <div className="my-1 ml-2 space-y-1">
                        {row.white && whiteComment && (
                          <div className="move-note rounded border-l-2 border-[#8A6A3E] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 font-sans text-[11.5px] leading-relaxed text-[var(--sh-text-secondary)] break-words">
                            <span className="mr-1.5 font-mono text-[10.5px] font-semibold text-sh-accent-text">
                              {formatMoveHeaderLabel(row.white)}
                            </span>
                            <span className="italic">{whiteComment}</span>
                          </div>
                        )}
                        {row.black && blackComment && (
                          <div className="move-note rounded border-l-2 border-[#8A6A3E] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 font-sans text-[11.5px] leading-relaxed text-[var(--sh-text-secondary)] break-words">
                            <span className="mr-1.5 font-mono text-[10.5px] font-semibold text-sh-accent-text">
                              {formatMoveHeaderLabel(row.black)}
                            </span>
                            <span className="italic">{blackComment}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {allRowVars.length > 0 && (
                      <div className="my-1 ml-7 min-w-0 rounded border-l-2 border-sh-accent bg-[var(--sh-bg-surface)] px-2 py-1 font-sans">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedColRows((prev) => ({
                                ...prev,
                                [row.moveNumber]: !prev[row.moveNumber],
                              }))
                            }
                            className="flex items-center gap-1 text-[10px] font-semibold text-sh-accent-text hover:text-[var(--sh-text-primary)]"
                          >
                            {rowCollapsed ? (
                              <ChevronRight className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                            <span>
                              {allRowVars.length}{' '}
                              {allRowVars.length === 1
                                ? isNl
                                  ? 'zijvariant'
                                  : 'variation'
                                : isNl
                                  ? 'zijvarianten'
                                  : 'variations'}
                            </span>
                          </button>
                        </div>
                        {!rowCollapsed && (
                          <div className="mt-1 min-w-0 space-y-1">
                            {allRowVars.map((vid, vIdx) => (
                              <div
                                key={vid}
                                className="flex min-w-0 flex-wrap items-baseline gap-y-0.5 text-[11.5px]"
                              >
                                <span className="mr-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-app)] px-1 font-mono text-[9.5px] font-semibold text-sh-accent-text">
                                  {formatVariationCode('', vIdx + 1)}
                                </span>
                                {renderBranch(vid, 1, formatVariationCode('', vIdx + 1), true)}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      </div>

      {/* Right-Click Move Context Menu (portaled to document.body to prevent Dockview clipping) */}
      {contextMenu &&
        contextTargetNode &&
        createPortal(
          <div
            ref={contextMenuRef}
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="fixed z-50 max-h-[calc(100vh-16px)] w-60 overflow-y-auto rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] p-1.5 text-xs text-[var(--sh-text-primary)] shadow-2xl"
          >
          <div className="mb-1 flex items-center justify-between border-b border-[var(--sh-border-subtle)] px-2 py-1">
            <span className="font-mono font-semibold text-sh-accent-text">
              {contextTargetNode.turnBefore === 'w'
                ? `${contextTargetNode.moveNumber ?? Math.ceil(contextTargetNode.ply / 2)}.${contextTargetNode.san}`
                : `${contextTargetNode.moveNumber ?? Math.ceil(contextTargetNode.ply / 2)}...${contextTargetNode.san}`}
            </span>
            <span className="text-[10px] text-[var(--sh-text-muted)]">
              {contextSubtreeCount} {isNl ? 'zetten' : 'plies'}
            </span>
          </div>

          {/* Quick NAG Strip */}
          <div className="mb-1 flex items-center justify-between gap-1 px-1 py-0.5">
            {[3, 1, 5, 6, 2, 4].map((code) => {
              const def = NAG_BY_CODE[code];
              if (!def) return null;
              const active = contextTargetNode.nags.includes(code);
              return (
                <button
                  key={code}
                  type="button"
                  data-nag-code={code}
                  title={def.label}
                  onClick={() => {
                    onToggleNag(contextTargetNode.id, code);
                    setContextMenu(null);
                  }}
                  className={`nag-glyph flex-1 rounded border py-0.5 font-mono text-[11px] font-bold transition ${
                    active
                      ? 'border-sh-accent bg-[var(--sh-bg-elevated)]'
                      : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] hover:border-[var(--sh-border-strong)]'
                  }`}
                  style={{ color: def.color }}
                >
                  {def.glyph}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              onSelectNode(contextTargetNode.id);
              setShowAnnotator(true);
              setContextMenu(null);
              setTimeout(() => commentInputRef.current?.focus(), 30);
            }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11.5px] hover:bg-[var(--sh-bg-elevated)]"
          >
            <MessageSquare className="h-3.5 w-3.5 text-sh-accent-text" />
            <span>{isNl ? 'Commentaar toevoegen / bewerken' : 'Add / edit move comment'}</span>
          </button>

          {contextCanPromote && (
            <>
              <button
                type="button"
                onClick={() => {
                  onPromoteVariation(contextTargetNode.id);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11.5px] hover:bg-[var(--sh-bg-elevated)]"
              >
                <ArrowUpLeft className="h-3.5 w-3.5 text-sh-accent-text" />
                <span>{isNl ? 'Promoveer 1 niveau omhoog' : 'Promote 1 level up'}</span>
              </button>

              {onPromoteToMainline && (
                <button
                  type="button"
                  onClick={() => {
                    onPromoteToMainline(contextTargetNode.id);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11.5px] hover:bg-[var(--sh-bg-elevated)]"
                >
                  <Crown className="h-3.5 w-3.5 text-sh-accent-text" />
                  <span>{isNl ? 'Maak nieuwe hoofdlijn' : 'Make new mainline'}</span>
                </button>
              )}
            </>
          )}

          {onExploreHorizonFromNode && (
            <button
              type="button"
              onClick={() => {
                onExploreHorizonFromNode(contextTargetNode.id);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11.5px] hover:bg-[var(--sh-bg-elevated)]"
            >
              <Compass className="h-3.5 w-3.5 text-sh-accent-text" />
              <span>
                {isNl ? 'Verken in Horizon Minimax' : 'Explore in Horizon Minimax'}
              </span>
            </button>
          )}

          {onSparFromNode && (
            <button
              type="button"
              onClick={() => {
                onSparFromNode(contextTargetNode.id);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11.5px] hover:bg-[var(--sh-bg-elevated)]"
            >
              <Swords className="h-3.5 w-3.5 text-sh-accent-text" />
              <span>{isNl ? 'Spar vanaf deze stelling' : 'Spar from this position'}</span>
            </button>
          )}

          <div className="my-1 border-t border-[var(--sh-border-subtle)]" />

          {!contextMenu.confirmDelete ? (
            <button
              type="button"
              onClick={() => {
                if (contextSubtreeCount > 3) {
                  setContextMenu({ ...contextMenu, confirmDelete: true });
                } else {
                  onDeleteSubtree(contextTargetNode.id);
                  setContextMenu(null);
                }
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11.5px] text-[#F09A94] hover:bg-[#2D1B1A]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {isNl ? 'Verwijder variant vanaf hier' : 'Delete variation from here'}
              </span>
            </button>
          ) : (
            <div className="space-y-1.5 rounded border border-[#6E3430] bg-[#291716] p-2">
              <div className="text-[11px] text-[#F4B4AF]">
                {isNl
                  ? `Bevestig verwijderen van ${contextSubtreeCount} zetten?`
                  : `Confirm deleting ${contextSubtreeCount} plies?`}
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteSubtree(contextTargetNode.id);
                    setContextMenu(null);
                  }}
                  className="flex-1 rounded bg-[#B84A43] py-1 text-[11px] font-semibold text-white hover:bg-[#CC5850]"
                >
                  {isNl ? 'Verwijder' : 'Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setContextMenu({ ...contextMenu, confirmDelete: false })}
                  className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)]"
                >
                  {isNl ? 'Nee' : 'No'}
                </button>
              </div>
            </div>
          )}
        </div>,
          document.body
        )}

      {/* Bottom Branch, Handoff & Annotation Controls */}
      <div className="border-t border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2 py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <div className="flex flex-wrap items-center gap-0.5">
            <button
              onClick={() => setShowAnnotator((v) => !v)}
              className={`flex items-center gap-1 rounded px-1.5 py-1 text-[11px] transition ${
                showAnnotator ||
                (currentNode &&
                  (Boolean(formatDisplayComment(currentNode.comment)) ||
                    currentNode.nags.length > 0))
                  ? 'border border-[#8A6A3E] bg-[var(--sh-bg-elevated)] text-[#E5B879]'
                  : 'text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{t(lang, 'annotateMove')}</span>
            </button>

            {canPromoteCurrent && currentNode && (
              <button
                onClick={() => onPromoteVariation(currentNode.id)}
                className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
              >
                <ArrowUpLeft className="h-3.5 w-3.5 text-sh-accent-text" />
                <span>{t(lang, 'promoteLine')}</span>
              </button>
            )}

            {onExploreHorizonFromNode && currentNode && (
              <button
                onClick={() => onExploreHorizonFromNode(currentNode.id)}
                title={
                  isNl
                    ? 'Verken huidige stelling in Horizon Minimax'
                    : 'Explore current position in Horizon Minimax'
                }
                className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
              >
                <Compass className="h-3.5 w-3.5 text-sh-accent-text" />
                <span className="hidden sm:inline">Horizon</span>
              </button>
            )}
          </div>

          {currentNode && currentNode.id !== tree.rootId && (
            <button
              onClick={() => handleRequestDelete(currentNode.id)}
              className={`flex items-center gap-1 rounded px-1.5 py-1 text-[11px] transition ${
                pendingToolbarDeleteId === currentNode.id
                  ? 'border border-[#8C3D38] bg-[#361B19] font-semibold text-[#F6B0AA]'
                  : 'text-[var(--sh-text-muted)] hover:bg-[#2C201F] hover:text-[#E2857E]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {pendingToolbarDeleteId === currentNode.id
                  ? isNl
                    ? `Bevestig (${countSubtreeMoves(tree, currentNode.id)} zetten)`
                    : `Confirm (${countSubtreeMoves(tree, currentNode.id)} plies)`
                  : t(lang, 'deleteBranch')}
              </span>
            </button>
          )}
        </div>

        {showAnnotator && currentNode && (
          <div className="mt-2 space-y-2 border-t border-[var(--sh-border-subtle)] pt-2">
            {currentNode.id !== tree.rootId && (
              <div className="flex flex-wrap gap-1">
                {NAG_DEFINITIONS.map((nag) => {
                  const active = currentNode.nags.includes(nag.code);
                  return (
                    <button
                      key={nag.code}
                      data-nag-code={active ? nag.code : undefined}
                      onClick={() => onToggleNag(currentNode.id, nag.code)}
                      title={nag.label}
                      className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold transition ${
                        active
                          ? 'nag-glyph border-sh-accent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                          : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)]'
                      }`}
                      style={{ color: active ? nag.color : undefined }}
                    >
                      {nag.glyph}
                    </button>
                  );
                })}
              </div>
            )}

            <input
              ref={commentInputRef}
              type="text"
              value={currentNode.comment}
              onChange={(e) => onUpdateComment(currentNode.id, e.target.value)}
              placeholder={t(lang, 'commentPlaceholder')}
              className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] placeholder:text-[var(--sh-text-muted)] focus:border-sh-accent focus:outline-none"
            />
            {HAS_RAW_PGN_TAGS_RE.test(currentNode.comment) && (
              <div className="text-[10px] text-[var(--sh-text-muted)]">
                {t(lang, 'pgnTagsPreserved')}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
