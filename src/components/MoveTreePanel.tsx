import {
  ArrowUpLeft,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Columns2,
  Copy,
  FileDown,
  FilePlus2,
  FolderOpen,
  GitBranch,
  MessageSquare,
  Pencil,
  Save,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getMainlineNodes, NAG_BY_CODE, NAG_DEFINITIONS } from '../core/gameTree';
import { formatEval } from '../core/gmMetrics';
import { t } from '../core/i18n';
import type { GameHeaders, GameTree, LanguageId, MoveNode } from '../types/chess';

export interface MultiPgnEntry {
  index: number;
  label: string;
  pgn: string;
}

interface MoveTreePanelProps {
  lang: LanguageId;
  tree: GameTree;
  multiPgnList: MultiPgnEntry[];
  activeMultiPgnIndex: number;
  onSelectMultiPgnIndex: (index: number) => void;
  onSelectNode: (nodeId: string) => void;
  onPromoteVariation: (nodeId: string) => void;
  onDeleteSubtree: (nodeId: string) => void;
  onToggleNag: (nodeId: string, nagCode: number) => void;
  onUpdateComment: (nodeId: string, comment: string) => void;
  onUpdateHeaders: (patch: Partial<GameHeaders>) => void;
  onNewGame: () => void;
  onOpenPgnFile: () => void;
  onSavePgnFile: () => void;
  onExportPdf?: () => void;
  onSaveToLibrary: () => void;
  onImportPgnOrFenText: (text: string) => boolean;
  onCopyPgn: () => void;
  onCopyFen: () => void;
}

const CLASSIFICATION_DOT: Record<string, string> = {
  blunder: '#C85A53',
  mistake: '#D27D56',
  inaccuracy: '#D4A253',
  brilliant: '#5EC2B7',
};

export const MoveTreePanel: React.FC<MoveTreePanelProps> = ({
  lang,
  tree,
  multiPgnList,
  activeMultiPgnIndex,
  onSelectMultiPgnIndex,
  onSelectNode,
  onPromoteVariation,
  onDeleteSubtree,
  onToggleNag,
  onUpdateComment,
  onUpdateHeaders,
  onNewGame,
  onOpenPgnFile,
  onSavePgnFile,
  onExportPdf,
  onSaveToLibrary,
  onImportPgnOrFenText,
  onCopyPgn,
  onCopyFen,
}) => {
  const [viewMode, setViewMode] = useState<'tree' | 'columns'>('tree');
  const [showAnnotator, setShowAnnotator] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [showHeaderEditor, setShowHeaderEditor] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [pasteError, setPasteError] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  const currentNode = tree.nodes[tree.currentNodeId];
  const rootNode = tree.nodes[tree.rootId];

  useEffect(() => {
    activeMoveRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [tree.currentNodeId, viewMode]);

  const flashCopied = (label: string) => {
    setCopiedLabel(label);
    setTimeout(() => setCopiedLabel(null), 1600);
  };

  // Build 2-column GM notation rows from the mainline
  const columnRows = useMemo(() => {
    const mainline = getMainlineNodes(tree).slice(1);
    const rows: Array<{ moveNumber: number; white?: MoveNode; black?: MoveNode }> = [];

    for (const node of mainline) {
      const mNum = node.moveNumber ?? Math.ceil(node.ply / 2);
      if (node.turnBefore === 'w') {
        rows.push({ moveNumber: mNum, white: node });
      } else {
        const last = rows[rows.length - 1];
        if (last && last.moveNumber === mNum && !last.black) {
          last.black = node;
        } else {
          rows.push({ moveNumber: mNum, black: node });
        }
      }
    }
    return rows;
  }, [tree]);

  const renderNagGlyphs = (nags: number[]) => {
    if (!nags || nags.length === 0) return null;
    return nags.map((code) => {
      const def = NAG_BY_CODE[code];
      if (!def) return null;
      return (
        <span
          key={code}
          className="ml-0.5 font-semibold"
          style={{ color: def.color }}
          title={def.label}
        >
          {def.glyph}
        </span>
      );
    });
  };

  const renderMoveChip = (node: MoveNode, forceMoveNum: boolean) => {
    const isCurrent = node.id === tree.currentNodeId;
    const showNum = node.turnBefore === 'w' || forceMoveNum;
    const numPrefix = showNum
      ? node.turnBefore === 'w'
        ? `${node.moveNumber}.`
        : `${node.moveNumber}...`
      : '';
    const dotColor = node.classification ? CLASSIFICATION_DOT[node.classification] : undefined;

    return (
      <React.Fragment key={node.id}>
        <button
          ref={isCurrent ? activeMoveRef : undefined}
          onClick={() => onSelectNode(node.id)}
          className={`inline-flex items-baseline rounded px-1.5 py-0.5 font-mono text-[12.5px] transition ${
            isCurrent
              ? 'bg-[#C99A5B] font-semibold text-[#161514] shadow-sm'
              : 'text-[#ECE7DF] hover:bg-[#2B2824]'
          }`}
        >
          {numPrefix && (
            <span
              className={`mr-1 text-[11px] ${
                isCurrent ? 'text-[#2B2216]' : 'text-[#8C857B]'
              }`}
            >
              {numPrefix}
            </span>
          )}
          <span>{node.san}</span>
          {!isCurrent && renderNagGlyphs(node.nags)}
          {isCurrent && node.nags.length > 0 && (
            <span className="ml-0.5 font-bold text-[#161514]">
              {node.nags.map((c) => NAG_BY_CODE[c]?.glyph).join('')}
            </span>
          )}
          {!isCurrent && dotColor && node.nags.length === 0 && (
            <span
              className="ml-1 inline-block h-1.5 w-1.5 rounded-full align-middle"
              style={{ backgroundColor: dotColor }}
            />
          )}
        </button>
        {node.comment && (
          <span className="mx-1 inline text-[12px] italic text-[#C5B398]">{node.comment}</span>
        )}
      </React.Fragment>
    );
  };

  const renderBranch = (startNodeId: string, depth: number): React.ReactNode => {
    const elements: React.ReactNode[] = [];
    let cursor: MoveNode | undefined = tree.nodes[startNodeId];
    let forceNumber = true;

    while (cursor) {
      elements.push(renderMoveChip(cursor, forceNumber));
      forceNumber = Boolean(cursor.comment);

      const parentOfCursor: MoveNode | undefined = cursor.parentId
        ? tree.nodes[cursor.parentId]
        : undefined;

      if (
        parentOfCursor &&
        parentOfCursor.children.length > 1 &&
        parentOfCursor.children[0] === cursor.id
      ) {
        const siblings = parentOfCursor.children.slice(1);
        elements.push(
          <div
            key={`vars-${parentOfCursor.id}`}
            className="my-1.5 ml-2.5 space-y-1 border-l-2 border-[#36312B] pl-2.5"
          >
            {siblings.map((sibId) => (
              <div key={sibId} className="text-[12px] leading-relaxed text-[#CFC8BC]">
                {renderBranch(sibId, depth + 1)}
              </div>
            ))}
          </div>
        );
        forceNumber = true;
      }

      const nextMainId: string | undefined = cursor.children[0];
      cursor = nextMainId ? tree.nodes[nextMainId] : undefined;
    }

    return elements;
  };

  const canPromoteCurrent = (() => {
    let cur: MoveNode | undefined = currentNode;
    while (cur && cur.parentId) {
      const p: MoveNode | undefined = tree.nodes[cur.parentId];
      if (p && p.children.indexOf(cur.id) > 0) return true;
      cur = p;
    }
    return false;
  })();

  const firstMoveId = rootNode?.children[0];

  return (
    <div className="flex h-full w-full flex-col bg-[#1E1D1B] text-[#ECE7DF]">
      {/* PGN, View Mode & Tree Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#2E2B28] bg-[#1A1917] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-0.5">
          <button
            onClick={onNewGame}
            title={t(lang, 'newGameEmpty')}
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#CFC8BC] transition hover:bg-[#2A2724] hover:text-[#F5EFE6]"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-[#C99A5B]" />
            <span>{t(lang, 'newBtn')}</span>
          </button>
          <button
            onClick={onOpenPgnFile}
            title={t(lang, 'openPgnFile')}
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#CFC8BC] transition hover:bg-[#2A2724] hover:text-[#F5EFE6]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>{t(lang, 'openBtn')}</span>
          </button>
          <button
            onClick={onSavePgnFile}
            title={t(lang, 'saveAsPgn')}
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#CFC8BC] transition hover:bg-[#2A2724] hover:text-[#F5EFE6]"
          >
            <Save className="h-3.5 w-3.5 text-[#C99A5B]" />
            <span>.PGN</span>
          </button>
          {onExportPdf && (
            <button
              onClick={onExportPdf}
              title={lang === 'nl' ? 'Exporteer partij & evaluaties als .PDF' : 'Export game & annotations as .PDF'}
              className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#CFC8BC] transition hover:bg-[#2A2724] hover:text-[#F5EFE6]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#C99A5B]" />
              <span>.PDF</span>
            </button>
          )}
          <button
            onClick={onSaveToLibrary}
            title={t(lang, 'saveToMyGames')}
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#CFC8BC] transition hover:bg-[#2A2724] hover:text-[#F5EFE6]"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              setPasteError(false);
              setShowPasteModal((v) => !v);
            }}
            title={t(lang, 'pasteBtn')}
            className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#CFC8BC] transition hover:bg-[#2A2724] hover:text-[#F5EFE6]"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Tree vs 2-Column GM Notation Switcher */}
          <div className="flex rounded border border-[#2E2B27] bg-[#151413] p-0.5">
            <button
              onClick={() => setViewMode('tree')}
              title={t(lang, 'treeViewTooltip')}
              className={`rounded px-1.5 py-0.5 text-[10.5px] transition ${
                viewMode === 'tree'
                  ? 'bg-[#2C261F] text-[#E6BC82]'
                  : 'text-[#857E75] hover:text-[#ECE7DF]'
              }`}
            >
              <GitBranch className="h-3 w-3" />
            </button>
            <button
              onClick={() => setViewMode('columns')}
              title={t(lang, 'columnsViewTooltip')}
              className={`rounded px-1.5 py-0.5 text-[10.5px] transition ${
                viewMode === 'columns'
                  ? 'bg-[#2C261F] text-[#E6BC82]'
                  : 'text-[#857E75] hover:text-[#ECE7DF]'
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
            title="Kopieer huidige FEN"
            className="rounded px-1.5 py-1 font-mono text-[10.5px] text-[#9A938A] transition hover:bg-[#2A2724] hover:text-[#ECE7DF]"
          >
            {copiedLabel === 'FEN' ? 'FEN ✓' : 'FEN'}
          </button>
          <button
            onClick={() => {
              onCopyPgn();
              flashCopied('PGN');
            }}
            title="Kopieer volledige PGN met zijlijnen"
            className="flex items-center gap-1 rounded px-1.5 py-1 font-mono text-[10.5px] text-[#9A938A] transition hover:bg-[#2A2724] hover:text-[#ECE7DF]"
          >
            <Copy className="h-3 w-3" />
            <span>{copiedLabel === 'PGN' ? 'PGN ✓' : 'PGN'}</span>
          </button>
        </div>
      </div>

      {/* Multi-Game PGN Browser Strip (shown automatically when opened .pgn contains multiple games!) */}
      {multiPgnList.length > 1 && (
        <div className="flex items-center gap-1.5 border-b border-[#2C2824] bg-[#211E1A] px-2.5 py-1 text-[11px]">
          <span className="shrink-0 font-mono text-[10.5px] text-[#C99A5B]">
            {activeMultiPgnIndex + 1}/{multiPgnList.length}
          </span>
          <select
            value={activeMultiPgnIndex}
            onChange={(e) => onSelectMultiPgnIndex(Number(e.target.value))}
            className="min-w-0 flex-1 truncate rounded border border-[#35302B] bg-[#161514] px-2 py-0.5 text-[11px] text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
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
            className="rounded p-0.5 text-[#B5AEA4] hover:bg-[#2D2823] disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            disabled={activeMultiPgnIndex >= multiPgnList.length - 1}
            onClick={() => onSelectMultiPgnIndex(activeMultiPgnIndex + 1)}
            className="rounded p-0.5 text-[#B5AEA4] hover:bg-[#2D2823] disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Paste PGN / FEN Inline Drawer */}
      {showPasteModal && (
        <div className="border-b border-[#2E2B28] bg-[#171615] p-2.5">
          <textarea
            value={pasteDraft}
            onChange={(e) => setPasteDraft(e.target.value)}
            placeholder={t(lang, 'pastePlaceholder')}
            rows={3}
            className="w-full rounded border border-[#35312C] bg-[#1E1D1B] p-2 font-mono text-xs text-[#ECE7DF] placeholder-[#736D65] focus:border-[#C99A5B] focus:outline-none"
          />
          {pasteError && (
            <p className="mt-1 text-[11px] text-[#E07A73]">{t(lang, 'pasteError')}</p>
          )}
          <div className="mt-1.5 flex justify-end gap-1.5">
            <button
              onClick={() => setShowPasteModal(false)}
              className="rounded px-2.5 py-1 text-xs text-[#9A938A] hover:text-[#ECE7DF]"
            >
              {t(lang, 'cancel')}
            </button>
            <button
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

      {/* Game Header Summary + Inline Metadata Editor */}
      <div className="border-b border-[#272421] bg-[#1B1A18] px-3 py-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#9A938A]">
          <span className="truncate">
            <strong className="font-medium text-[#D8D1C7]">
              {tree.headers.White || t(lang, 'white')}
            </strong>
            {' – '}
            <strong className="font-medium text-[#D8D1C7]">
              {tree.headers.Black || t(lang, 'black')}
            </strong>
            {tree.headers.Event ? ` · ${tree.headers.Event}` : ''}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-[#C99A5B]">{tree.headers.Result || '*'}</span>
            <button
              onClick={() => setShowHeaderEditor((v) => !v)}
              title={t(lang, 'editHeadersTooltip')}
              className={`rounded p-1 transition ${
                showHeaderEditor
                  ? 'bg-[#2E271E] text-[#E6BC82]'
                  : 'text-[#857E75] hover:bg-[#272421] hover:text-[#ECE7DF]'
              }`}
            >
              {showHeaderEditor ? <Check className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
            </button>
          </div>
        </div>

        {showHeaderEditor && (
          <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-[#282522] pt-2 text-[11px]">
            <input
              type="text"
              value={tree.headers.White || ''}
              onChange={(e) => onUpdateHeaders({ White: e.target.value })}
              placeholder={lang === 'nl' ? 'Wit speler' : 'White player'}
              className="rounded border border-[#332E29] bg-[#151413] px-2 py-1 text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
            />
            <input
              type="text"
              value={tree.headers.Black || ''}
              onChange={(e) => onUpdateHeaders({ Black: e.target.value })}
              placeholder={lang === 'nl' ? 'Zwart speler' : 'Black player'}
              className="rounded border border-[#332E29] bg-[#151413] px-2 py-1 text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
            />
            <input
              type="text"
              value={tree.headers.Event || ''}
              onChange={(e) => onUpdateHeaders({ Event: e.target.value })}
              placeholder={lang === 'nl' ? 'Toernooi / Event' : 'Tournament / Event'}
              className="rounded border border-[#332E29] bg-[#151413] px-2 py-1 text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
            />
            <select
              value={tree.headers.Result || '*'}
              onChange={(e) => onUpdateHeaders({ Result: e.target.value })}
              className="rounded border border-[#332E29] bg-[#151413] px-2 py-1 font-mono text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
            >
              <option value="*">{lang === 'nl' ? '* (Lopend / Studie)' : '* (Ongoing / Study)'}</option>
              <option value="1-0">{lang === 'nl' ? '1-0 (Wit wint)' : '1-0 (White wins)'}</option>
              <option value="0-1">{lang === 'nl' ? '0-1 (Zwart wint)' : '0-1 (Black wins)'}</option>
              <option value="1/2-1/2">{lang === 'nl' ? '1/2-1/2 (Remise)' : '1/2-1/2 (Draw)'}</option>
            </select>
          </div>
        )}
      </div>

      {/* Main Move View: Tree OR 2-Column GM Sheet */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5">
        {!firstMoveId ? (
          <div className="flex h-36 flex-col items-center justify-center text-center text-xs text-[#7E776E]">
            <p>{t(lang, 'emptyTreePrompt')}</p>
            <p className="mt-1 text-[11px] text-[#6B655D]">{t(lang, 'emptyTreeShortcuts')}</p>
          </div>
        ) : viewMode === 'tree' ? (
          <div className="leading-7">
            {rootNode?.comment && (
              <div className="mb-2 rounded border-l-2 border-[#C99A5B]/60 bg-[#24211E] px-2.5 py-1.5 text-xs italic text-[#CFC5B5]">
                {rootNode.comment}
              </div>
            )}
            <div className="flex flex-wrap items-baseline gap-y-1">
              {renderBranch(firstMoveId, 0)}
            </div>
          </div>
        ) : (
          /* Classic 2-Column Grandmaster Scoresheet with per-move evaluations */
          <div className="divide-y divide-[#25221F] font-mono text-[12px]">
            {columnRows.map((row) => {
              const renderCell = (node?: MoveNode) => {
                if (!node) return <div className="px-2 py-1 text-[#504B45]">—</div>;
                const isCur = node.id === tree.currentNodeId;
                const hasEval = node.evalCp !== undefined || node.evalMate !== undefined;
                const hasVars = (tree.nodes[node.parentId ?? '']?.children.length ?? 0) > 1;
                return (
                  <button
                    ref={isCur ? activeMoveRef : undefined}
                    onClick={() => onSelectNode(node.id)}
                    className={`flex items-center justify-between rounded px-2 py-1 text-left transition ${
                      isCur
                        ? 'bg-[#C99A5B] font-semibold text-[#161514]'
                        : 'text-[#ECE7DF] hover:bg-[#292622]'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <span>{node.san}</span>
                      {!isCur && renderNagGlyphs(node.nags)}
                      {hasVars && (
                        <span
                          className={`text-[9px] ${isCur ? 'text-[#2B2216]' : 'text-[#C99A5B]'}`}
                          title="Bevat zijlijnen (schakel naar Boomweergave)"
                        >
                          ⎇
                        </span>
                      )}
                    </span>
                    {hasEval && (
                      <span
                        className={`text-[10px] ${
                          isCur ? 'text-[#2B2216]' : 'text-[#8E877E]'
                        }`}
                      >
                        {formatEval(node.evalCp, node.evalMate)}
                      </span>
                    )}
                  </button>
                );
              };

              return (
                <div
                  key={row.moveNumber}
                  className="grid grid-cols-[36px_1fr_1fr] items-center gap-1 py-0.5"
                >
                  <span className="pr-1 text-right text-[11px] text-[#7D766D]">
                    {row.moveNumber}.
                  </span>
                  {renderCell(row.white)}
                  {renderCell(row.black)}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Branch & Annotation Controls */}
      <div className="border-t border-[#2E2B28] bg-[#1A1917] px-2.5 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowAnnotator((v) => !v)}
              className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] transition ${
                showAnnotator ||
                (currentNode && (currentNode.comment || currentNode.nags.length > 0))
                  ? 'bg-[#2C261F] text-[#E5B879] ring-1 ring-[#C99A5B]/40'
                  : 'text-[#9A938A] hover:bg-[#272421] hover:text-[#ECE7DF]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{t(lang, 'annotateMove')}</span>
            </button>

            {canPromoteCurrent && currentNode && (
              <button
                onClick={() => onPromoteVariation(currentNode.id)}
                className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#B5AEA4] transition hover:bg-[#272421] hover:text-[#ECE7DF]"
              >
                <ArrowUpLeft className="h-3.5 w-3.5 text-[#C99A5B]" />
                <span>{t(lang, 'promoteLine')}</span>
              </button>
            )}
          </div>

          {currentNode && currentNode.id !== tree.rootId && (
            <button
              onClick={() => onDeleteSubtree(currentNode.id)}
              className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#8E877E] transition hover:bg-[#2C201F] hover:text-[#E2857E]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t(lang, 'deleteBranch')}</span>
            </button>
          )}
        </div>

        {showAnnotator && currentNode && (
          <div className="mt-2 space-y-2 border-t border-[#292623] pt-2">
            {currentNode.id !== tree.rootId && (
              <div className="flex flex-wrap gap-1">
                {NAG_DEFINITIONS.map((nag) => {
                  const active = currentNode.nags.includes(nag.code);
                  return (
                    <button
                      key={nag.code}
                      onClick={() => onToggleNag(currentNode.id, nag.code)}
                      title={nag.label}
                      className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold transition ${
                        active
                          ? 'border-[#C99A5B] bg-[#30281E] text-[#F5EFE6]'
                          : 'border-[#2E2B28] bg-[#22201E] text-[#B5AEA4] hover:border-[#423D37]'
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
              type="text"
              value={currentNode.comment}
              onChange={(e) => onUpdateComment(currentNode.id, e.target.value)}
              placeholder={t(lang, 'commentPlaceholder')}
              className="w-full rounded border border-[#322E2A] bg-[#161514] px-2.5 py-1.5 text-xs text-[#ECE7DF] placeholder-[#736D65] focus:border-[#C99A5B] focus:outline-none"
            />
          </div>
        )}
      </div>
    </div>
  );
};
