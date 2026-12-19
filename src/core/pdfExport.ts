import { getBoardPieces, getTurnFromFen } from './chessRules';
import {
  computeMatchStats,
  formatContenderDisplayLabel,
  type EngineMatchState,
} from './engineMatch';
import {
  formatDisplayComment,
  formatVariationCode,
  getMainlineNodes,
  importPgnToTree,
  NAG_BY_CODE,
} from './gameTree';
import { formatEval } from './gmMetrics';
import type { HorizonBranchResult, HorizonConfig } from './horizonExplorer';
import type { ChapterSrsSummary } from './repertoireSrs';
import type {
  GameTree,
  LanguageId,
  MoveNode,
  OpponentProfileResponse,
  PieceColor,
  RepertoireChapter,
  UserPlayerProfile,
} from '../types/chess';

export const SHAMATA_LOGO_PLACEHOLDER = '__SHAMATA_LOGO_DATA_URI__';
export const SHAMATA_VERSION_PLACEHOLDER = '__SHAMATA_APP_VERSION__';

function escHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Pure vector SVG chess piece paths drawn inside a 45x45 piece coordinate space.
 * Zero dependency on OS Unicode chess fonts!
 */
function renderPieceVectorSvg(role: string, color: PieceColor): string {
  const isW = color === 'w';
  const fill = isW ? '#FFFDF8' : '#231F1C';
  const stroke = isW ? '#231F1C' : '#12100E';
  const detailStroke = isW ? '#231F1C' : '#E7DEC8';

  switch (role) {
    case 'pawn':
      return `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 22.5,9 C 19.5,9 17,11.4 17,14.4 C 17,16.5 18.2,18.3 20,19.2 C 17.5,20.8 16,23.6 16,27 C 16,29.2 17,31 18.5,32.2 L 14,36.5 L 31,36.5 L 26.5,32.2 C 28,31 29,29.2 29,27 C 29,23.6 27.5,20.8 25,19.2 C 26.8,18.3 28,16.5 28,14.4 C 28,11.4 25.5,9 22.5,9 z"/>
        <line x1="13" y1="38.5" x2="32" y2="38.5" stroke-width="2"/>
      </g>`;
    case 'rook':
      return `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 11,38.5 L 34,38.5 L 33,35 L 12,35 L 11,38.5 z"/>
        <path d="M 14,35 L 14,31.5 L 31,31.5 L 31,35 L 14,35 z"/>
        <path d="M 15.5,31.5 L 17,17.5 L 28,17.5 L 29.5,31.5 L 15.5,31.5 z"/>
        <path d="M 13,17.5 L 13,10.5 L 17,10.5 L 17,13.5 L 20.5,13.5 L 20.5,10.5 L 24.5,10.5 L 24.5,13.5 L 28,13.5 L 28,10.5 L 32,10.5 L 32,17.5 L 13,17.5 z"/>
        <line x1="16.5" y1="20" x2="28.5" y2="20" stroke="${detailStroke}" stroke-width="1.1"/>
      </g>`;
    case 'knight':
      return `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 22,10 C 31.5,11 36.5,18 36,38.5 L 13,38.5 C 13,30 22,26.5 21,19.5 C 18.5,21.5 15.5,24 12,23.5 C 10.5,23.2 9.5,21.5 10.2,19.5 C 11.5,16 15.5,12.5 18,11 L 17.5,8.5 L 21,10.2 L 23.5,8 L 24,10.3 z"/>
        <circle cx="16.5" cy="15.5" r="1.3" fill="${detailStroke}" stroke="none"/>
      </g>`;
    case 'bishop':
      return `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="22.5" cy="8.5" r="2.3"/>
        <path d="M 15,32 C 19,34 26,34 30,32 C 30.5,30 30,29 29,27.5 C 31,24.5 31.5,19.5 22.5,11 C 13.5,19.5 14,24.5 16,27.5 C 15,29 14.5,30 15,32 z"/>
        <path d="M 11.5,38.5 C 15.5,36.5 29.5,36.5 33.5,38.5 L 31,34.5 C 26,35.5 19,35.5 14,34.5 L 11.5,38.5 z"/>
        <line x1="19.5" y1="19.5" x2="25.5" y2="19.5" stroke="${detailStroke}" stroke-width="1.4"/>
        <line x1="22.5" y1="16.5" x2="22.5" y2="22.5" stroke="${detailStroke}" stroke-width="1.4"/>
      </g>`;
    case 'queen':
      return `<g fill="${fill}" stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="8" cy="13" r="2"/>
        <circle cx="15" cy="10" r="2"/>
        <circle cx="22.5" cy="8.5" r="2"/>
        <circle cx="30" cy="10" r="2"/>
        <circle cx="37" cy="13" r="2"/>
        <path d="M 9,15 L 14,28.5 L 16.2,12 L 21,27 L 22.5,10.8 L 24,27 L 28.8,12 L 31,28.5 L 36,15 L 32,33 L 13,33 L 9,15 z"/>
        <path d="M 12,33 C 16,35 29,35 33,33 L 34,38.5 L 11,38.5 L 12,33 z"/>
        <line x1="13.5" y1="35.5" x2="31.5" y2="35.5" stroke="${detailStroke}" stroke-width="1.1"/>
      </g>`;
    case 'king':
    default:
      return `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <line x1="22.5" y1="5.5" x2="22.5" y2="12" stroke-width="2"/>
        <line x1="19.5" y1="8.5" x2="25.5" y2="8.5" stroke-width="2"/>
        <path d="M 22.5,25 C 22.5,25 27,17.5 25.5,14 C 25.5,14 24.5,12 22.5,12 C 20.5,12 19.5,14 19.5,14 C 18,17.5 22.5,25 22.5,25"/>
        <path d="M 12.5,37 C 18,40 27,40 32.5,37 L 32.5,30 C 32.5,30 40.5,25.5 38,19.5 C 34.5,13.5 25.5,16 22.5,23.5 C 19.5,16 10.5,13.5 7,19.5 C 4.5,25.5 12.5,30 12.5,30 L 12.5,37 z"/>
        <line x1="13.5" y1="32.5" x2="31.5" y2="32.5" stroke="${detailStroke}" stroke-width="1.1"/>
        <line x1="13.5" y1="35.5" x2="31.5" y2="35.5" stroke="${detailStroke}" stroke-width="1.1"/>
      </g>`;
  }
}

export interface MiniBoardPdfOptions {
  orientation?: PieceColor;
  highlightSquares?: string[];
  showCoordinates?: boolean;
}

/**
 * Pure vector-SVG chess diagram with coordinates, board orientation, and last-move highlighting.
 */
export function renderMiniBoardSvgHtml(
  fen: string,
  sizePx = 220,
  options?: MiniBoardPdfOptions
): string {
  const orientation: PieceColor = options?.orientation ?? 'w';
  const showCoords = options?.showCoordinates !== false;
  const highlightSet = new Set(
    (options?.highlightSquares ?? []).map((s) => s.toLowerCase())
  );

  const pieces = getBoardPieces(fen);
  const bySq = new Map(pieces.map((p) => [p.square.toLowerCase(), p]));
  const margin = showCoords ? Math.max(12, Math.round(sizePx * 0.065)) : 0;
  const boardPx = sizePx - margin;
  const sq = boardPx / 8;
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  const rects: string[] = [];
  const pieceSvgs: string[] = [];
  const coordSvgs: string[] = [];

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const fileIdx = orientation === 'w' ? col : 7 - col;
      const rankIdx = orientation === 'w' ? 7 - row : row;
      const sqName = `${files[fileIdx]}${rankIdx + 1}`;
      const isLight = (fileIdx + rankIdx) % 2 === 1;
      const isHighlighted = highlightSet.has(sqName);

      const fill = isHighlighted
        ? isLight
          ? '#F2D88F'
          : '#D4AC58'
        : isLight
          ? '#F1EADF'
          : '#B89D7E';

      const x = margin + col * sq;
      const y = row * sq;
      rects.push(
        `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${sq.toFixed(2)}" height="${sq.toFixed(2)}" fill="${fill}" />`
      );

      const piece = bySq.get(sqName);
      if (piece) {
        const scale = sq / 45;
        pieceSvgs.push(
          `<g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})">${renderPieceVectorSvg(piece.role, piece.color)}</g>`
        );
      }
    }
  }

  if (showCoords) {
    const fontSize = Math.max(8, Math.round(margin * 0.65));
    for (let col = 0; col < 8; col++) {
      const fileIdx = orientation === 'w' ? col : 7 - col;
      const cx = margin + col * sq + sq / 2;
      const cy = boardPx + margin * 0.78;
      coordSvgs.push(
        `<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" font-family="Consolas, monospace" font-size="${fontSize}" text-anchor="middle" fill="#6E6356">${files[fileIdx]}</text>`
      );
    }
    for (let row = 0; row < 8; row++) {
      const rankIdx = orientation === 'w' ? 7 - row : row;
      const cx = margin * 0.44;
      const cy = row * sq + sq / 2 + fontSize * 0.35;
      coordSvgs.push(
        `<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" font-family="Consolas, monospace" font-size="${fontSize}" text-anchor="middle" fill="#6E6356">${rankIdx + 1}</text>`
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${sizePx} ${sizePx}" style="background:#FAF6F0;border:1.5px solid #967D5E;border-radius:6px;display:block;">
    ${rects.join('')}
    <rect x="${margin}" y="0" width="${boardPx}" height="${boardPx}" fill="none" stroke="#7A6347" stroke-width="1"/>
    ${pieceSvgs.join('')}
    ${coordSvgs.join('')}
  </svg>`;
}

export interface PdfBrandContext {
  userProfile?: UserPlayerProfile | null;
  subtitle?: string;
}

function renderBrandHeaderHtml(
  docTitle: string,
  lang: LanguageId,
  ctx?: PdfBrandContext
): string {
  const isNl = lang === 'nl';
  const today = new Date().toISOString().slice(0, 10);
  const prof = ctx?.userProfile;
  const playerLine =
    prof && prof.playerName?.trim()
      ? [
          prof.title ? `${prof.title} ${prof.playerName.trim()}` : prof.playerName.trim(),
          prof.elo ? `(${prof.elo} Elo)` : '',
          prof.club ? `· ${prof.club}` : '',
        ]
          .filter(Boolean)
          .join(' ')
      : '';

  return `
    <div class="brand-banner">
      <div class="brand-left">
        <img class="brand-logo" src="${SHAMATA_LOGO_PLACEHOLDER}" alt="Shamata" onerror="this.style.display='none'" />
        <div>
          <div class="brand-suite">SHAMATA CHESS STUDIO · v${SHAMATA_VERSION_PLACEHOLDER}</div>
          <h1 class="doc-title">${escHtml(docTitle)}</h1>
          ${ctx?.subtitle ? `<div class="doc-subtitle">${escHtml(ctx.subtitle)}</div>` : ''}
        </div>
      </div>
      <div class="brand-right">
        <div>${isNl ? 'Datum' : 'Date'}: <strong>${today}</strong></div>
        ${playerLine ? `<div>${escHtml(playerLine)}</div>` : ''}
      </div>
    </div>
  `;
}

function wrapDossierDocument(
  title: string,
  bodyHtml: string,
  lang: LanguageId = 'nl',
  ctx?: PdfBrandContext
): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escHtml(title)}</title>
<style>
  @page { size: A4; margin: 14mm 14mm 16mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #221E1A; background: #FFFDF9; margin: 0; padding: 6px 4px; line-height: 1.48; }
  .brand-banner { display: flex; justify-content: space-between; align-items: center; gap: 16px; border-bottom: 2.5px solid #C99A5B; padding-bottom: 10px; margin-bottom: 16px; }
  .brand-left { display: flex; align-items: center; gap: 12px; }
  .brand-logo { width: 44px; height: 44px; border-radius: 8px; border: 1.5px solid #C99A5B; object-fit: cover; }
  .brand-suite { font-size: 9.5px; font-weight: 700; letter-spacing: 0.09em; color: #8A6530; text-transform: uppercase; }
  .doc-title { font-size: 18px; margin: 2px 0 0 0; color: #1A1612; border: none; padding: 0; }
  .doc-subtitle { font-size: 11.5px; color: #635A4F; margin-top: 2px; }
  .brand-right { text-align: right; font-size: 10.5px; color: #5C554D; line-height: 1.45; }
  h2 { font-size: 12.5px; margin: 16px 0 8px 0; color: #6E4F24; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #E8DFD1; padding-bottom: 3px; }
  .meta { font-size: 11.5px; color: #5C554D; margin-bottom: 12px; }
  .header-grid { display: flex; gap: 18px; align-items: flex-start; margin-bottom: 16px; }
  .stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .stat-card { border: 1px solid #DDD2C3; border-radius: 6px; padding: 7px 10px; background: #FAF6F0; }
  .stat-label { font-size: 9.5px; color: #756B5E; text-transform: uppercase; letter-spacing: 0.03em; }
  .stat-value { font-size: 14px; font-weight: 700; font-family: Consolas, monospace; color: #221E1A; margin-top: 1px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 6px; }
  th { text-align: left; border-bottom: 1.5px solid #C99A5B; padding: 5px 6px; color: #5C554D; font-size: 10px; text-transform: uppercase; }
  td { border-bottom: 1px solid #ECE4D8; padding: 5px 6px; vertical-align: top; }
  .vuln { background: #FFF1EF; color: #96261E; font-weight: 600; }
  .moves { font-family: Georgia, serif; font-size: 12.5px; line-height: 1.75; background: #FAF7F2; border: 1px solid #E5DCCF; border-radius: 6px; padding: 12px 14px; }
  .side-var { margin: 5px 0 6px 14px; padding: 4px 10px; border-left: 2.5px solid #C99A5B; background: #F4EFE6; font-size: 11.5px; border-radius: 0 4px 4px 0; }
  .var-badge { font-family: Consolas, monospace; font-size: 10px; font-weight: 700; color: #7A5826; background: #E9DEC9; padding: 1px 5px; border-radius: 3px; margin-right: 5px; }
  .comment { color: #5B5146; font-style: italic; }
  .move-note { margin: 4px 0 8px 12px; padding: 4px 10px; border-left: 2px solid #D7C7AE; color: #4E453B; font-family: 'Segoe UI', sans-serif; font-size: 11px; line-height: 1.45; }
  .eval { font-family: Consolas, monospace; font-size: 10px; color: #876331; background: #EFE7DA; padding: 0 4px; border-radius: 3px; }
  .diagram-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 8px; }
  .diagram-card { border: 1px solid #E3D9C8; background: #FAF7F2; border-radius: 6px; padding: 8px; text-align: center; break-inside: avoid; }
  .diagram-caption { font-size: 10.5px; color: #4A4239; margin-top: 5px; font-weight: 600; }
  .diagram-sub { font-size: 9.5px; color: #786E62; }
  .footer { margin-top: 20px; font-size: 9.5px; color: #8A8177; border-top: 1px solid #E6DEC8; padding-top: 7px; display: flex; justify-content: space-between; }
</style>
</head>
<body>
${renderBrandHeaderHtml(title, lang, ctx)}
${bodyHtml}
<div class="footer">
  <span>Shamata Grandmaster Analysis &amp; Preparation Studio</span>
  <span>Generated ${new Date().toISOString().slice(0, 10)}</span>
</div>
</body>
</html>`;
}

function nodeEvalToCappedWhitePawns(node: MoveNode): number | null {
  if (typeof node.evalMate === 'number') {
    if (node.evalMate === 0) return 0;
    return node.evalMate > 0 ? 5.5 : -5.5;
  }
  if (typeof node.evalCp === 'number') {
    return Math.max(-5.5, Math.min(5.5, node.evalCp / 100));
  }
  return null;
}

function renderEvalGraphSvg(mainline: MoveNode[]): string {
  const points: Array<{ ply: number; val: number }> = [];
  for (const n of mainline.slice(1)) {
    const val = nodeEvalToCappedWhitePawns(n);
    if (val !== null) {
      points.push({ ply: n.ply, val });
    }
  }
  if (points.length < 2) return '';

  const width = 520;
  const height = 105;
  const padX = 28;
  const padY = 12;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const midY = padY + innerH / 2;

  const coords = points.map((p, idx) => {
    const x = padX + (idx / Math.max(1, points.length - 1)) * innerW;
    const y = midY - (p.val / 5.5) * (innerH / 2);
    return { x, y };
  });

  const linePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPts = `${coords[0].x.toFixed(1)},${midY.toFixed(1)} ${linePts} ${coords[coords.length - 1].x.toFixed(1)},${midY.toFixed(1)}`;

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" style="width:100%;height:105px;background:#FAF6F0;border:1px solid #DFD4C4;border-radius:6px;margin-bottom:10px;">
      <line x1="${padX}" y1="${padY}" x2="${width - padX}" y2="${padY}" stroke="#E6DDD0" stroke-dasharray="2 2"/>
      <line x1="${padX}" y1="${midY}" x2="${width - padX}" y2="${midY}" stroke="#B9AA96" stroke-width="1"/>
      <line x1="${padX}" y1="${height - padY}" x2="${width - padX}" y2="${height - padY}" stroke="#E6DDD0" stroke-dasharray="2 2"/>
      <text x="4" y="${padY + 4}" font-size="8.5" font-family="Consolas,monospace" fill="#786E62">+5</text>
      <text x="6" y="${midY + 3}" font-size="8.5" font-family="Consolas,monospace" fill="#786E62">0</text>
      <text x="4" y="${height - padY + 3}" font-size="8.5" font-family="Consolas,monospace" fill="#786E62">-5</text>
      <polygon points="${areaPts}" fill="#C99A5B" fill-opacity="0.2"/>
      <polyline fill="none" stroke="#9C6F34" stroke-width="2" points="${linePts}"/>
    </svg>
  `;
}

function renderTreeBranchHtml(
  tree: GameTree,
  startNodeId: string,
  depth: number,
  parentCode: string
): string {
  const parts: string[] = [];
  let cursor: MoveNode | undefined = tree.nodes[startNodeId];
  let forceNum = true;

  while (cursor) {
    const mNum = cursor.moveNumber ?? Math.ceil(cursor.ply / 2);
    const showNum = cursor.turnBefore === 'w' || forceNum;
    const prefix = showNum ? (cursor.turnBefore === 'w' ? `${mNum}. ` : `${mNum}... `) : '';
    const nags = (cursor.nags ?? []).map((c) => NAG_BY_CODE[c]?.glyph ?? '').join('');
    const evalStr =
      typeof cursor.evalCp === 'number' || typeof cursor.evalMate === 'number'
        ? ` <span class="eval">${escHtml(formatEval(cursor.evalCp ?? null, cursor.evalMate ?? null))}</span>`
        : '';
    const cleanedStartingComment = formatDisplayComment(cursor.startingComment);
    const startComStr = cleanedStartingComment
      ? `<span class="comment">${escHtml(cleanedStartingComment)}</span> `
      : '';
    const cleanedComment = formatDisplayComment(cursor.comment);
    const comStr = cleanedComment
      ? depth === 0
        ? `<div class="move-note">${escHtml(cleanedComment)}</div>`
        : ` <span class="comment">— ${escHtml(cleanedComment)}</span>`
      : '';

    parts.push(
      `${startComStr}${depth === 0 ? '<strong>' : ''}${escHtml(prefix)}${escHtml(cursor.san)}${escHtml(nags)}${depth === 0 ? '</strong>' : ''}${evalStr}${comStr}`
    );
    forceNum = Boolean(cleanedComment);

    const parent = cursor.parentId ? tree.nodes[cursor.parentId] : undefined;
    if (
      parent &&
      parent.children.length > 1 &&
      parent.children[0] === cursor.id &&
      depth < 3
    ) {
      const siblings = parent.children.slice(1);
      const varBlocks = siblings
        .map((sibId, idx) => {
          const code = formatVariationCode(parentCode, idx + 1);
          return `<div class="side-var"><span class="var-badge">${escHtml(code)}</span>${renderTreeBranchHtml(tree, sibId, depth + 1, code)}</div>`;
        })
        .join('');
      parts.push(varBlocks);
      forceNum = true;
    }

    const nextId: string | undefined = cursor.children[0];
    cursor = nextId ? tree.nodes[nextId] : undefined;
  }

  return parts.join(' ');
}

export function buildGameAnalysisPdfHtml(
  tree: GameTree,
  currentFen: string,
  lang: LanguageId,
  ctx?: PdfBrandContext
): string {
  const isNl = lang === 'nl';
  const mainline = getMainlineNodes(tree);
  const h = tree.headers;
  const whiteLabel = [h.WhiteTitle, h.White || 'White'].filter(Boolean).join(' ');
  const blackLabel = [h.BlackTitle, h.Black || 'Black'].filter(Boolean).join(' ');
  const title = `${whiteLabel} – ${blackLabel}`;
  const subtitleParts = [
    h.Event || 'Analysis Study',
    h.Site && h.Site !== '?' ? h.Site : '',
    h.Date && h.Date !== '????.??.??' ? h.Date : '',
    h.Round && h.Round !== '-' && h.Round !== '?' ? `${isNl ? 'Ronde' : 'Round'} ${h.Round}` : '',
  ].filter(Boolean);

  const curNode = tree.nodes[tree.currentNodeId];
  const curHighlights =
    curNode && curNode.from && curNode.to ? [curNode.from, curNode.to] : [];
  const turn =
    getTurnFromFen(currentFen) === 'w'
      ? isNl
        ? 'Wit aan zet'
        : 'White to move'
      : isNl
        ? 'Zwart aan zet'
        : 'Black to move';

  // Classification / Batch Review accuracy summary
  const classCounts = {
    w: { brilliant: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, total: 0 },
    b: { brilliant: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, total: 0 },
  };
  let hasReviewData = false;

  for (const n of mainline.slice(1)) {
    if (!n.classification) continue;
    hasReviewData = true;
    const side = n.turnBefore === 'b' ? 'b' : 'w';
    classCounts[side].total += 1;
    if (n.classification === 'brilliant' || n.classification === 'great') {
      classCounts[side].brilliant += 1;
    } else if (n.classification === 'inaccuracy') {
      classCounts[side].inaccuracy += 1;
    } else if (n.classification === 'mistake') {
      classCounts[side].mistake += 1;
    } else if (n.classification === 'blunder') {
      classCounts[side].blunder += 1;
    } else {
      classCounts[side].good += 1;
    }
  }

  // Automatic key moment diagrams (blunders, mistakes, brilliancies, or >= 1.50 pawn swings)
  const keyMoments: Array<{ node: MoveNode; badge: string }> = [];
  let prevPawns: number | null = 0;
  for (const n of mainline.slice(1)) {
    if (keyMoments.length >= 6) break;
    const curPawns = nodeEvalToCappedWhitePawns(n);
    const swing =
      curPawns !== null && prevPawns !== null ? Math.abs(curPawns - prevPawns) : 0;
    const hasCriticalNag = (n.nags ?? []).some((c) => [1, 2, 3, 4].includes(c));
    const hasCriticalClass =
      n.classification === 'blunder' ||
      n.classification === 'mistake' ||
      n.classification === 'brilliant';

    if ((hasCriticalNag || hasCriticalClass || swing >= 1.5) && n.id !== tree.currentNodeId) {
      const nags = (n.nags ?? []).map((c) => NAG_BY_CODE[c]?.glyph ?? '').join('');
      const mNum = n.moveNumber ?? Math.ceil(n.ply / 2);
      const moveLabel =
        n.turnBefore === 'w' ? `${mNum}. ${n.san}${nags}` : `${mNum}... ${n.san}${nags}`;
      const evalTxt =
        typeof n.evalCp === 'number' || typeof n.evalMate === 'number'
          ? formatEval(n.evalCp ?? null, n.evalMate ?? null)
          : '';
      keyMoments.push({
        node: n,
        badge: evalTxt ? `${moveLabel} (${evalTxt})` : moveLabel,
      });
    }
    if (curPawns !== null) prevPawns = curPawns;
  }

  const evalGraphHtml = renderEvalGraphSvg(mainline);
  const firstMoveId = tree.nodes[tree.rootId]?.children[0];
  const notationHtml = firstMoveId
    ? renderTreeBranchHtml(tree, firstMoveId, 0, '')
    : isNl
      ? 'Geen zetten geregistreerd.'
      : 'No moves recorded.';

  const reviewTableHtml = hasReviewData
    ? `
      <h2>${isNl ? 'Zetkwaliteit & Partij-Review' : 'Move Quality & Game Review'}</h2>
      <table>
        <thead>
          <tr>
            <th>${isNl ? 'Speler' : 'Player'}</th>
            <th>!! / !</th>
            <th>${isNl ? 'Sterk / Boek' : 'Best / Book'}</th>
            <th>?! (${isNl ? 'Onnauwkeurig' : 'Inaccuracy'})</th>
            <th>? (${isNl ? 'Fout' : 'Mistake'})</th>
            <th>?? (Blunder)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>${escHtml(whiteLabel)}</strong></td>
            <td>${classCounts.w.brilliant}</td>
            <td>${classCounts.w.good}</td>
            <td>${classCounts.w.inaccuracy}</td>
            <td>${classCounts.w.mistake}</td>
            <td><strong>${classCounts.w.blunder}</strong></td>
          </tr>
          <tr>
            <td><strong>${escHtml(blackLabel)}</strong></td>
            <td>${classCounts.b.brilliant}</td>
            <td>${classCounts.b.good}</td>
            <td>${classCounts.b.inaccuracy}</td>
            <td>${classCounts.b.mistake}</td>
            <td><strong>${classCounts.b.blunder}</strong></td>
          </tr>
        </tbody>
      </table>
    `
    : '';

  const keyDiagramsHtml =
    keyMoments.length > 0
      ? `
        <h2>${isNl ? 'Sleutelmomenten & Kritieke Wendingen' : 'Key Moments & Turning Points'}</h2>
        <div class="diagram-grid">
          ${keyMoments
            .map(
              ({ node, badge }) => `
              <div class="diagram-card">
                <div style="display:flex;justify-content:center;">
                  ${renderMiniBoardSvgHtml(node.fen, 152, {
                    highlightSquares:
                      node.from && node.to ? [node.from, node.to] : undefined,
                  })}
                </div>
                <div class="diagram-caption">${escHtml(badge)}</div>
                ${formatDisplayComment(node.comment) ? `<div class="diagram-sub">${escHtml(formatDisplayComment(node.comment).slice(0, 70))}</div>` : ''}
              </div>
            `
            )
            .join('')}
        </div>
      `
      : '';

  const body = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Wit' : 'White'}</div>
        <div class="stat-value" style="font-family:'Segoe UI',sans-serif;font-size:12.5px;">${escHtml(whiteLabel)}${h.WhiteElo ? ` (${escHtml(h.WhiteElo)})` : ''}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Zwart' : 'Black'}</div>
        <div class="stat-value" style="font-family:'Segoe UI',sans-serif;font-size:12.5px;">${escHtml(blackLabel)}${h.BlackElo ? ` (${escHtml(h.BlackElo)})` : ''}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">ECO / Opening</div>
        <div class="stat-value" style="font-size:12px;">${escHtml([h.ECO, h.Opening].filter(Boolean).join(' · ') || '—')}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Uitslag' : 'Result'}</div>
        <div class="stat-value">${escHtml(h.Result || '*')}</div>
      </div>
    </div>

    <div class="header-grid">
      <div>
        ${renderMiniBoardSvgHtml(currentFen, 205, { highlightSquares: curHighlights })}
        <div style="font-size:10px;color:#665D52;margin-top:4px;text-align:center;">${escHtml(turn)}</div>
      </div>
      <div style="flex:1">
        ${evalGraphHtml}
        <div class="stat-card" style="margin-bottom:8px;">
          <div class="stat-label">${isNl ? 'Geselecteerde Stelling (FEN)' : 'Featured Position (FEN)'}</div>
          <div style="font-family:Consolas,monospace;font-size:10px;word-break:break-all;">${escHtml(currentFen)}</div>
        </div>
        ${formatDisplayComment(tree.nodes[tree.rootId]?.comment) ? `<div class="comment">${escHtml(formatDisplayComment(tree.nodes[tree.rootId]?.comment))}</div>` : ''}
      </div>
    </div>

    ${reviewTableHtml}

    <h2>${isNl ? 'Geannoteerde Partij & Zijvarianten' : 'Annotated Game & Side Variations'}</h2>
    <div class="moves">${notationHtml}</div>

    ${keyDiagramsHtml}
  `;

  return wrapDossierDocument(title, body, lang, {
    ...ctx,
    subtitle: subtitleParts.join(' · '),
  });
}

export function buildOpponentScoutingPdfHtml(
  profile: OpponentProfileResponse,
  currentFen: string,
  lang: LanguageId,
  ctx?: PdfBrandContext
): string {
  const isNl = lang === 'nl';
  const title = isNl
    ? `Tegenstander Scouting Dossier: ${profile.playerName}`
    : `Opponent Scouting Dossier: ${profile.playerName}`;

  const ecoRows = profile.ecoStats
    .map(
      (e) => `<tr class="${e.isVulnerability ? 'vuln' : ''}">
        <td>${e.color === 'w' ? (isNl ? 'Wit' : 'White') : (isNl ? 'Zwart' : 'Black')}</td>
        <td style="font-family:Consolas,monospace;">${escHtml(e.eco)}</td>
        <td>${escHtml(e.opening)}</td>
        <td>${e.games}</td>
        <td>+${e.wins} =${e.draws} -${e.losses}</td>
        <td><strong>${e.scorePct}%</strong>${e.isVulnerability ? (isNl ? ' (Doelwit)' : ' (Target)') : ''}</td>
      </tr>`
    )
    .join('');

  const posRows = profile.positionMoves
    .map(
      (m) => `<tr>
        <td style="font-family:Consolas,monospace;font-weight:700;">${escHtml(m.san)}</td>
        <td>${m.games}</td>
        <td>+${m.wins} =${m.draws} -${m.losses}</td>
        <td>${m.scorePct}%</td>
      </tr>`
    )
    .join('');

  const body = `
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">${isNl ? 'Partijen' : 'Games'}</div><div class="stat-value">${profile.totalGames}</div></div>
      <div class="stat-card"><div class="stat-label">${isNl ? 'Score' : 'Record'}</div><div class="stat-value">+${profile.wins} =${profile.draws} -${profile.losses}</div></div>
      <div class="stat-card"><div class="stat-label">${isNl ? 'Winst / Verlies' : 'Win / Loss'}</div><div class="stat-value">${profile.winPct}% / ${profile.lossPct}%</div></div>
      <div class="stat-card"><div class="stat-label">Avg Elo</div><div class="stat-value">${profile.avgPlayerElo ?? '—'}</div></div>
    </div>
    <div class="header-grid">
      <div>${renderMiniBoardSvgHtml(currentFen, 195)}</div>
      <div style="flex:1">
        <h2 style="margin-top:0;">${isNl ? 'Zetten in Huidige Stelling' : 'Moves Played in Current Position'}</h2>
        ${
          posRows
            ? `<table><thead><tr><th>${isNl ? 'Zet' : 'Move'}</th><th>N</th><th>W/D/L</th><th>Score</th></tr></thead><tbody>${posRows}</tbody></table>`
            : `<p class="meta">${isNl ? 'Geen partijen in deze exacte stelling gevonden.' : 'No games found in this exact position.'}</p>`
        }
      </div>
    </div>
    <h2>${isNl ? 'ECO-Openingsrepertoire & Doelwitten' : 'ECO Opening Repertoire & Targets'}</h2>
    <table>
      <thead><tr><th>${isNl ? 'Kleur' : 'Color'}</th><th>ECO</th><th>Opening</th><th>N</th><th>W/D/L</th><th>Score</th></tr></thead>
      <tbody>${ecoRows}</tbody>
    </table>
  `;
  return wrapDossierDocument(title, body, lang, ctx);
}

/**
 * Structured Repertoire Workbook PDF with player-oriented diagrams, SRS mastery stats,
 * hierarchical variations, and key branching tabiya diagrams.
 */
export function buildRepertoirePdfHtml(
  chapter: RepertoireChapter,
  lang: LanguageId,
  srsSummary?: ChapterSrsSummary | null,
  ctx?: PdfBrandContext
): string {
  const isNl = lang === 'nl';
  const parsedTree = importPgnToTree(chapter.pgn);
  const mainline = parsedTree ? getMainlineNodes(parsedTree) : [];
  const featuredNode =
    mainline.length > 1
      ? mainline[Math.min(mainline.length - 1, 8)]
      : parsedTree?.nodes[parsedTree.rootId];
  const featuredFen =
    featuredNode?.fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  // Collect key branching tabiyas (nodes with > 1 child)
  const branchDiagrams: Array<{ fen: string; caption: string; replies: string }> = [];
  if (parsedTree) {
    const queue = [parsedTree.rootId];
    while (queue.length > 0 && branchDiagrams.length < 6) {
      const id = queue.shift()!;
      const node = parsedTree.nodes[id];
      if (!node) continue;
      if (node.children.length > 1) {
        const replySans = node.children
          .map((cid) => parsedTree.nodes[cid]?.san)
          .filter(Boolean)
          .join(' / ');
        const mNum = node.moveNumber ?? Math.ceil(node.ply / 2);
        const cap =
          id === parsedTree.rootId
            ? isNl
              ? 'Startsplitsing'
              : 'Root Fork'
            : node.turnBefore === 'w'
              ? `${isNl ? 'Na' : 'After'} ${mNum}. ${node.san}`
              : `${isNl ? 'Na' : 'After'} ${mNum}... ${node.san}`;
        branchDiagrams.push({
          fen: node.fen,
          caption: cap,
          replies: replySans,
        });
      }
      for (const cid of node.children) queue.push(cid);
    }
  }

  const totalNodes = parsedTree ? Math.max(0, Object.keys(parsedTree.nodes).length - 1) : 0;
  const firstMoveId = parsedTree?.nodes[parsedTree.rootId]?.children[0];
  const structuredMovesHtml =
    parsedTree && firstMoveId
      ? renderTreeBranchHtml(parsedTree, firstMoveId, 0, '')
      : escHtml(chapter.pgn || (isNl ? 'Leeg hoofdstuk.' : 'Empty chapter.'));

  const masteryPct =
    srsSummary && srsSummary.totalCards > 0
      ? Math.round((srsSummary.masteredCount / srsSummary.totalCards) * 100)
      : 0;

  const srsCardsHtml = srsSummary
    ? `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-label">${isNl ? 'Kleur' : 'Side'}</div><div class="stat-value">${chapter.side === 'w' ? (isNl ? 'Wit' : 'White') : (isNl ? 'Zwart' : 'Black')}</div></div>
        <div class="stat-card"><div class="stat-label">${isNl ? 'Stellingen (SRS)' : 'SRS Cards'}</div><div class="stat-value">${srsSummary.totalCards}</div></div>
        <div class="stat-card"><div class="stat-label">${isNl ? 'Beheerst' : 'Mastered'}</div><div class="stat-value">${srsSummary.masteredCount} (${masteryPct}%)</div></div>
        <div class="stat-card"><div class="stat-label">${isNl ? 'Nu Te Herhalen' : 'Due Now'}</div><div class="stat-value">${srsSummary.dueCount}</div></div>
      </div>
    `
    : `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-label">${isNl ? 'Kleur' : 'Side'}</div><div class="stat-value">${chapter.side === 'w' ? (isNl ? 'Wit' : 'White') : (isNl ? 'Zwart' : 'Black')}</div></div>
        <div class="stat-card"><div class="stat-label">ECO</div><div class="stat-value">${escHtml(chapter.eco || '—')}</div></div>
        <div class="stat-card"><div class="stat-label">${isNl ? 'Boomzetten' : 'Tree Plies'}</div><div class="stat-value">${totalNodes}</div></div>
        <div class="stat-card"><div class="stat-label">${isNl ? 'Splitsingen' : 'Branch Forks'}</div><div class="stat-value">${branchDiagrams.length}</div></div>
      </div>
    `;

  const tabiyaGridHtml =
    branchDiagrams.length > 0
      ? `
        <h2>${isNl ? 'Sleutelsplitsingen & Kritieke Tabiya’s' : 'Key Branching Points & Tabiyas'}</h2>
        <div class="diagram-grid">
          ${branchDiagrams
            .map(
              (b) => `
              <div class="diagram-card">
                <div style="display:flex;justify-content:center;">
                  ${renderMiniBoardSvgHtml(b.fen, 152, { orientation: chapter.side })}
                </div>
                <div class="diagram-caption">${escHtml(b.caption)}</div>
                <div class="diagram-sub">${isNl ? 'Keuzes' : 'Choices'}: ${escHtml(b.replies)}</div>
              </div>
            `
            )
            .join('')}
        </div>
      `
      : '';

  const body = `
    ${srsCardsHtml}
    <div class="header-grid">
      <div>
        ${renderMiniBoardSvgHtml(featuredFen, 200, {
          orientation: chapter.side,
          highlightSquares:
            featuredNode?.from && featuredNode?.to
              ? [featuredNode.from, featuredNode.to]
              : undefined,
        })}
        <div style="font-size:10px;color:#665D52;margin-top:4px;text-align:center;">
          ${chapter.side === 'w' ? (isNl ? 'Wit-perspectief' : 'White perspective') : (isNl ? 'Zwart-perspectief' : 'Black perspective')}
        </div>
      </div>
      <div style="flex:1">
        <h2 style="margin-top:0;">${isNl ? 'Strategische Notities & Plan' : 'Strategic Notes & Plan'}</h2>
        <div class="moves" style="font-family:'Segoe UI',sans-serif;font-size:11.5px;">
          ${chapter.notes ? escHtml(chapter.notes) : `<span class="comment">${isNl ? 'Geen hoofdstuknotities ingevuld.' : 'No chapter notes recorded.'}</span>`}
        </div>
      </div>
    </div>

    <h2>${isNl ? 'Gestructureerd Variantenwerkboek' : 'Structured Repertoire Variation Tree'}</h2>
    <div class="moves">${structuredMovesHtml}</div>

    ${tabiyaGridHtml}
  `;

  return wrapDossierDocument(chapter.title, body, lang, {
    ...ctx,
    subtitle: `${isNl ? 'Openingsrepertoire Werkboek' : 'Opening Repertoire Workbook'}${chapter.eco ? ` · ECO ${chapter.eco}` : ''}`,
  });
}

/**
 * Horizon Minimax Analytical PDF Dossier.
 */
export function buildHorizonDossierPdfHtml(params: {
  rootFen: string;
  config: HorizonConfig;
  engineNames: string[];
  branches: HorizonBranchResult[];
  lang: LanguageId;
  ctx?: PdfBrandContext;
}): string {
  const { rootFen, config, engineNames, branches, lang, ctx } = params;
  const isNl = lang === 'nl';
  const title = isNl
    ? 'Horizon Minimax Analyse-Dossier'
    : 'Horizon Minimax Analytical Dossier';
  const turn =
    getTurnFromFen(rootFen) === 'w'
      ? isNl
        ? 'Wit aan zet'
        : 'White to move'
      : isNl
        ? 'Zwart aan zet'
        : 'Black to move';

  const bestBranch = branches.find((b) => b.tag !== 'forbidden') ?? branches[0] ?? null;

  const rowsHtml = branches
    .map((b, idx) => {
      const immediateStr = formatEval(b.directCp, b.directMate);
      const horizonStr = formatEval(b.minimaxCp, b.minimaxMate);
      const swingStr = `${b.swingCp >= 0 ? '+' : ''}${(b.swingCp / 100).toFixed(2)}`;
      const isTrap = b.swingCp <= -110;
      const tagBadge =
        b.tag && b.tag !== 'none'
          ? `[${b.tag.toUpperCase()}] `
          : isTrap
            ? '[TRAP] '
            : '';
      return `<tr class="${isTrap || b.tag === 'forbidden' ? 'vuln' : ''}">
        <td>${idx + 1}</td>
        <td style="font-family:Consolas,monospace;font-weight:700;">${escHtml(b.candidateSan)}</td>
        <td style="font-family:Consolas,monospace;">${escHtml(immediateStr)}</td>
        <td style="font-family:Consolas,monospace;font-weight:700;">${escHtml(horizonStr)}</td>
        <td style="font-family:Consolas,monospace;">${escHtml(swingStr)}</td>
        <td>${escHtml(tagBadge)}${escHtml(b.principalLineSan.join(' '))}${b.note ? `<div class="comment">${escHtml(b.note)}</div>` : ''}</td>
      </tr>`;
    })
    .join('');

  const leafCardsHtml = branches
    .slice(0, 3)
    .map(
      (b) => `
      <div class="diagram-card">
        <div style="display:flex;justify-content:center;">
          ${renderMiniBoardSvgHtml(b.endFen, 152)}
        </div>
        <div class="diagram-caption">${escHtml(b.candidateSan)} → ${escHtml(formatEval(b.minimaxCp, b.minimaxMate))}</div>
        <div class="diagram-sub">${escHtml(b.principalLineSan.join(' '))}</div>
      </div>
    `
    )
    .join('');

  const body = `
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">${isNl ? 'Boomdiepte' : 'Tree Depth'}</div><div class="stat-value">${config.treeDepth} ply</div></div>
      <div class="stat-card"><div class="stat-label">${isNl ? 'Kandidaten' : 'Candidates'}</div><div class="stat-value">${branches.length} (top ${config.topCandidates})</div></div>
      <div class="stat-card"><div class="stat-label">${isNl ? 'Denktijd / knoop' : 'Node Time'}</div><div class="stat-value">${config.movetimeMs} ms</div></div>
      <div class="stat-card"><div class="stat-label">${isNl ? 'Beste Horizon-zet' : 'Best Horizon Move'}</div><div class="stat-value">${bestBranch ? `${escHtml(bestBranch.candidateSan)} (${escHtml(formatEval(bestBranch.minimaxCp, bestBranch.minimaxMate))})` : '—'}</div></div>
    </div>

    <div class="header-grid">
      <div>
        ${renderMiniBoardSvgHtml(rootFen, 195)}
        <div style="font-size:10px;color:#665D52;margin-top:4px;text-align:center;">${escHtml(turn)}</div>
      </div>
      <div style="flex:1">
        <div class="stat-card" style="margin-bottom:8px;">
          <div class="stat-label">${isNl ? 'Wortelstelling (FEN)' : 'Root Position (FEN)'}</div>
          <div style="font-family:Consolas,monospace;font-size:10px;word-break:break-all;">${escHtml(rootFen)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Engines &amp; Consensus</div>
          <div style="font-size:11px;">${escHtml(engineNames.join(', ') || 'Local UCI')} · Mode: <strong>${escHtml(config.consensusMode)}</strong></div>
        </div>
      </div>
    </div>

    <h2>${isNl ? 'Minimax Kandidaatvergelijking' : 'Minimax Candidate Comparison'}</h2>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>${isNl ? 'Zet' : 'Move'}</th>
          <th>1-Ply</th>
          <th>Horizon (${config.treeDepth}p)</th>
          <th>Swing</th>
          <th>Principal Variation &amp; Notities</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    ${
      leafCardsHtml
        ? `<h2>${isNl ? 'Horizon Eindstellingen (Top-3)' : 'Horizon Leaf Positions (Top 3)'}</h2><div class="diagram-grid">${leafCardsHtml}</div>`
        : ''
    }
  `;

  return wrapDossierDocument(title, body, lang, ctx);
}

/**
 * Engine Match Report PDF.
 */
export function buildEngineMatchPdfHtml(
  state: EngineMatchState,
  lang: LanguageId,
  ctx?: PdfBrandContext
): string {
  const isNl = lang === 'nl';
  const stats = computeMatchStats(state.games);
  const labelA = formatContenderDisplayLabel(state.config.contenderA);
  const labelB = formatContenderDisplayLabel(state.config.contenderB);
  const title = `Engine Match: ${labelA} vs ${labelB}`;

  const eloStr =
    stats.eloDiffA !== null
      ? `${stats.eloDiffA >= 0 ? `+${stats.eloDiffA}` : stats.eloDiffA}${stats.eloErrorMargin !== null ? ` ±${stats.eloErrorMargin}` : ''} Elo`
      : '—';

  const rowsHtml = state.games
    .map(
      (g) => `<tr>
        <td>#${g.gameNumber}</td>
        <td><strong>${escHtml(g.whiteName)}</strong></td>
        <td><strong>${escHtml(g.blackName)}</strong></td>
        <td style="font-family:Consolas,monospace;font-weight:700;">${escHtml(g.result)}</td>
        <td>${g.plies}</td>
        <td>${escHtml(g.terminationReason)}</td>
      </tr>`
    )
    .join('');

  const timeDesc =
    state.config.timeMode === 'clock'
      ? `${state.config.clockInitialSec}s + ${state.config.clockIncrementSec}s`
      : `${state.config.movetimeMs} ms/move`;

  const body = `
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">${isNl ? 'Eindstand (A – B)' : 'Final Score (A – B)'}</div><div class="stat-value">${stats.pointsA} – ${stats.pointsB}</div></div>
      <div class="stat-card"><div class="stat-label">W / D / L (A)</div><div class="stat-value">+${stats.winsA} =${stats.draws} -${stats.winsB} (${stats.scorePctA.toFixed(1)}%)</div></div>
      <div class="stat-card"><div class="stat-label">ΔElo (A vs B)</div><div class="stat-value">${escHtml(eloStr)}</div></div>
      <div class="stat-card"><div class="stat-label">LOS % / Tijd</div><div class="stat-value">${stats.losPctA !== null ? `${stats.losPctA.toFixed(1)}%` : '—'} · ${escHtml(timeDesc)}</div></div>
    </div>

    <div class="meta">
      ${isNl ? 'Configuratie' : 'Configuration'}: ${state.games.length}/${state.config.totalGames} ${isNl ? 'partijen' : 'games'} ·
      ${state.config.equalizeHardware ? `${state.config.sharedThreads} Thread(s), ${state.config.sharedHashMb} MB Hash` : 'Engine-eigen hardware'} ·
      Opening: ${escHtml(state.config.openingMode)}
    </div>

    <h2>${isNl ? 'Overzicht Gespeelde Matchpartijen' : 'Completed Match Games Summary'}</h2>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>${isNl ? 'Wit' : 'White'}</th>
          <th>${isNl ? 'Zwart' : 'Black'}</th>
          <th>${isNl ? 'Uitslag' : 'Result'}</th>
          <th>Plies</th>
          <th>${isNl ? 'Beëindiging' : 'Termination'}</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;

  return wrapDossierDocument(title, body, lang, {
    ...ctx,
    subtitle: isNl ? 'Shamata Engine Match Rapport' : 'Shamata Engine Match Report',
  });
}
