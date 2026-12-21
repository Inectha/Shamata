import type {
  GameTree,
  LanguageId,
  MoveClassification,
  MoveNode,
  PieceColor,
  RepertoireChapter,
} from '../types/chess';
import { INITIAL_FEN, normalizeEpd } from './chessRules';
import {
  extractPgnCommentMeta,
  formatDisplayComment,
  formatVariationCode,
  getMainlineNodes,
  importPgnToTree,
  NAG_BY_CODE,
} from './gameTree';
import { formatEval } from './gmMetrics';
import { isOpeningBookFen } from './openings';
import {
  renderEvalGraphSvg,
  renderMiniBoardSvgHtml,
  renderSrsMasteryBarHtml,
  type EvalGraphPoint,
  type MiniBoardPdfArrow,
} from './pdfDiagrams';
import { escHtml, formatSanToFanHtml, wrapDossierDocument, type PdfBrandContext } from './pdfPrintTheme';
import { extractChapterLineSummariesWithMeta, type ChapterSrsSummary } from './repertoireSrs';

const MAX_VARIATION_DEPTH = 4;

interface ParsedNodeEval {
  cp: number | null;
  mate: number | null;
  display: string | null;
}

interface EvaluatedMoveStats {
  node: MoveNode;
  moveNumber: number;
  mover: PieceColor;
  classification: MoveClassification;
  evalBefore: ParsedNodeEval | null;
  evalAfter: ParsedNodeEval | null;
  lossCp: number | null;
  swingCp: number;
  accuracy: number | null;
}

interface TurningPointItem {
  node: MoveNode;
  moveNumber: number;
  mover: PieceColor;
  classification: MoveClassification;
  evalBeforeDisplay: string;
  evalAfterDisplay: string;
  lossCp: number;
  swingCp: number;
  hasCommentOrArrows: boolean;
}

const LEADING_NAG_TO_CODE: Record<string, number> = {
  '!!': 3,
  '??': 4,
  '!?': 5,
  '?!': 6,
  '!': 1,
  '?': 2,
  '□': 7,
};

interface ExtractedMoveCommentAndNags {
  proseComment: string;
  effectiveNags: number[];
  clockText?: string;
  evalText?: string;
}

function extractMoveCommentAndNags(node: MoveNode): ExtractedMoveCommentAndNags {
  const meta = extractPgnCommentMeta(node.comment);
  let proseComment = meta.cleanText.trim();
  const mergedNags = [...(node.nags ?? [])];

  const leadingMatch = proseComment.match(/^(!!|\?\?|!\?|\?!|!|\?|□)(?:\s+(.*))?$/s);
  if (leadingMatch) {
    const code = LEADING_NAG_TO_CODE[leadingMatch[1]];
    if (code && !mergedNags.includes(code)) {
      mergedNags.push(code);
    }
    proseComment = (leadingMatch[2] ?? '').trim();
  }

  return {
    proseComment,
    effectiveNags: mergedNags,
    clockText: meta.clockText,
    evalText: meta.evalText,
  };
}

const PGN_SHAPE_COLOR_MAP: Record<string, string> = {
  G: '#1F6E4A',
  R: '#9E2A22',
  Y: '#9C6F34',
  B: '#2563EB',
};

function parseEvalTextToken(rawEvalText: string | undefined): ParsedNodeEval | null {
  if (!rawEvalText) return null;
  const token = rawEvalText.trim();
  if (!token) return null;

  // Mate tokens: #2, #+2, #-3, #M2, #-M2, +M1, -M2
  if (token.startsWith('#') || /^[+-]?M\d+$/i.test(token)) {
    const m = token.match(/^#?([+-])?M?([+-]?\d+)$/i);
    if (m) {
      const sign = m[1] === '-' ? -1 : 1;
      const num = Number.parseInt(m[2], 10);
      if (Number.isFinite(num)) {
        const mate = m[2].startsWith('-') ? num : sign * num;
        return {
          cp: null,
          mate,
          display: formatEval(null, mate),
        };
      }
    }
  }

  if (/^[+-]?\d+(?:\.\d+)?$/.test(token)) {
    const pawns = Number(token);
    if (Number.isFinite(pawns)) {
      const cp = Math.round(pawns * 100);
      return {
        cp,
        mate: null,
        display: formatEval(cp, null),
      };
    }
  }

  return null;
}

function extractNodeEval(node: MoveNode | undefined): ParsedNodeEval {
  if (!node) return { cp: null, mate: null, display: null };
  if (typeof node.evalMate === 'number' && Number.isFinite(node.evalMate)) {
    return {
      cp: null,
      mate: node.evalMate,
      display: formatEval(null, node.evalMate),
    };
  }
  if (typeof node.evalCp === 'number' && Number.isFinite(node.evalCp)) {
    return {
      cp: node.evalCp,
      mate: null,
      display: formatEval(node.evalCp, null),
    };
  }
  const meta = extractPgnCommentMeta(node.comment);
  const parsed = parseEvalTextToken(meta.evalText);
  if (parsed) return parsed;
  return { cp: null, mate: null, display: null };
}

function hasEvalValue(ev: ParsedNodeEval | null | undefined): ev is ParsedNodeEval {
  return Boolean(ev && (ev.cp !== null || ev.mate !== null));
}

function evalToCappedCp(ev: ParsedNodeEval): number {
  if (ev.mate !== null && ev.mate !== 0) {
    return ev.mate > 0 ? 1200 : -1200;
  }
  if (ev.cp !== null && Number.isFinite(ev.cp)) {
    return Math.max(-1200, Math.min(1200, ev.cp));
  }
  return 0;
}

function evalToCappedPawns(ev: ParsedNodeEval): number {
  if (ev.mate !== null) {
    if (ev.mate === 0) return 0;
    return ev.mate > 0 ? 5.5 : -5.5;
  }
  if (ev.cp !== null && Number.isFinite(ev.cp)) {
    return Math.max(-5.5, Math.min(5.5, ev.cp / 100));
  }
  return 0;
}

function evalToWhiteWinPct(ev: ParsedNodeEval): number {
  if (ev.mate !== null) {
    if (ev.mate === 0) return 50;
    return ev.mate > 0 ? 100 : 0;
  }
  const cp = Math.max(-1500, Math.min(1500, ev.cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function truncateAtWordBoundary(text: string, maxLen = 88): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxLen * 0.5) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:\-–—.]+$/g, '').trim()}…`;
}

function extractArrowsForNode(node: MoveNode | undefined): MiniBoardPdfArrow[] {
  if (!node) return [];
  const arrows: MiniBoardPdfArrow[] = [];
  const seen = new Set<string>();
  let refIdx = 0;

  for (const a of node.userArrows ?? []) {
    if (!a.from || !a.to) continue;
    const key = `${a.from.toLowerCase()}-${a.to.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const isRed = /9e2a22|d15b5b|c85a53|e06c75|d2443c|ff0000/i.test(a.color ?? '');
    if (isRed) {
      refIdx += 1;
      arrows.push({
        from: a.from,
        to: a.to,
        color: a.color,
        kind: 'refutation',
        dashed: true,
        badgeNumber: refIdx <= 4 ? refIdx : undefined,
      });
    } else {
      arrows.push({ from: a.from, to: a.to, color: a.color, kind: 'plan' });
    }
  }

  for (const raw of [node.startingComment, node.comment]) {
    if (!raw) continue;
    const matches = raw.matchAll(/\[\s*%cal\s+([^\]]+)\]/gi);
    for (const m of matches) {
      for (const tok of m[1].split(',')) {
        const parsed = tok.trim().match(/^([GRYB])?([a-h][1-8])([a-h][1-8])$/i);
        if (!parsed) continue;
        const from = parsed[2].toLowerCase();
        const to = parsed[3].toLowerCase();
        const key = `${from}-${to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const code = (parsed[1] ?? 'Y').toUpperCase();
        if (code === 'R') {
          refIdx += 1;
          arrows.push({
            from,
            to,
            color: PGN_SHAPE_COLOR_MAP.R,
            kind: 'refutation',
            dashed: true,
            badgeNumber: refIdx <= 4 ? refIdx : undefined,
          });
        } else {
          arrows.push({
            from,
            to,
            color: PGN_SHAPE_COLOR_MAP[code] ?? PGN_SHAPE_COLOR_MAP.Y,
            kind: 'plan',
          });
        }
      }
    }
  }

  return arrows;
}

function getNagBadgeClass(code: number): string {
  switch (code) {
    case 3:
      return 'nag-badge q-badge q-brilliant';
    case 1:
      return 'nag-badge q-badge q-great';
    case 5:
      return 'nag-badge q-badge q-inaccuracy';
    case 6:
      return 'nag-badge q-badge q-inaccuracy';
    case 2:
      return 'nag-badge q-badge q-mistake';
    case 4:
      return 'nag-badge q-badge q-blunder';
    case 7:
      return 'nag-badge q-badge q-best';
    default:
      return 'nag-badge';
  }
}

function renderNagBadgesHtml(nags: number[] | undefined): string {
  if (!nags || nags.length === 0) return '';
  return nags
    .map((code) => {
      const def = NAG_BY_CODE[code];
      const glyph = def?.glyph ?? (code === 7 ? '□' : '');
      const label = def?.label ?? (code === 7 ? 'Only move' : '');
      if (!glyph) return '';
      const cls = getNagBadgeClass(code);
      return `<span class="${cls}" title="${escHtml(label)}">${escHtml(glyph)}</span>`;
    })
    .join('');
}

function getClassificationLabel(
  cls: MoveClassification,
  lang: LanguageId
): { label: string; badgeClass: string; glyph: string } {
  const isNl = lang === 'nl';
  switch (cls) {
    case 'brilliant':
      return { label: isNl ? 'Briljant' : 'Brilliant', badgeClass: 'q-brilliant', glyph: '!!' };
    case 'great':
      return { label: isNl ? 'Sterk' : 'Great', badgeClass: 'q-great', glyph: '!' };
    case 'best':
      return { label: isNl ? 'Beste' : 'Best', badgeClass: 'q-best', glyph: '★' };
    case 'book':
      return { label: isNl ? 'Boek' : 'Book', badgeClass: 'q-book', glyph: 'Book' };
    case 'inaccuracy':
      return {
        label: isNl ? 'Onnauwkeurigheid' : 'Inaccuracy',
        badgeClass: 'q-inaccuracy',
        glyph: '?!',
      };
    case 'mistake':
      return { label: isNl ? 'Fout' : 'Mistake', badgeClass: 'q-mistake', glyph: '?' };
    case 'blunder':
      return { label: 'Blunder', badgeClass: 'q-blunder', glyph: '??' };
    case 'good':
    default:
      return { label: isNl ? 'Goed' : 'Good', badgeClass: 'q-good', glyph: '✓' };
  }
}

function inferClassificationFromEvals(
  node: MoveNode,
  effectiveNags: number[],
  mover: PieceColor,
  evalBefore: ParsedNodeEval | null,
  evalAfter: ParsedNodeEval | null
): MoveClassification {
  if (node.classification) return node.classification;

  let evalCls: MoveClassification | null = null;
  if (hasEvalValue(evalBefore) && hasEvalValue(evalAfter)) {
    const winBeforeWhite = evalToWhiteWinPct(evalBefore);
    const winAfterWhite = evalToWhiteWinPct(evalAfter);
    const moverWinBefore = mover === 'w' ? winBeforeWhite : 100 - winBeforeWhite;
    const moverWinAfter = mover === 'w' ? winAfterWhite : 100 - winAfterWhite;
    const winLoss = Math.max(0, moverWinBefore - moverWinAfter);

    const isBook =
      (node.ply <= 6 || (isOpeningBookFen(node.fen) && moverWinBefore <= 68)) &&
      moverWinAfter >= 42 &&
      winLoss < 14;

    if (winLoss >= 20) evalCls = 'blunder';
    else if (winLoss >= 10 && (node.ply > 6 || moverWinAfter < 42 || winLoss >= 14)) evalCls = 'mistake';
    else if (isBook) evalCls = 'book';
    else if (winLoss >= 6) evalCls = 'inaccuracy';
    else if (winLoss <= 1.5) evalCls = 'best';
    else evalCls = 'good';
  }

  // Honor explicit NAGs when they give a stronger or clearer tactical/error verdict
  if (effectiveNags.includes(4)) return 'blunder';
  if (effectiveNags.includes(3)) return 'brilliant';
  if (effectiveNags.includes(2)) return evalCls === 'blunder' ? 'blunder' : 'mistake';
  if (effectiveNags.includes(6)) {
    return evalCls === 'blunder' || evalCls === 'mistake' ? evalCls : 'inaccuracy';
  }
  if (effectiveNags.includes(1) || effectiveNags.includes(5)) {
    if (evalCls === 'blunder' || evalCls === 'mistake' || evalCls === 'inaccuracy') {
      return evalCls;
    }
    return 'great';
  }

  return evalCls ?? 'good';
}

function analyzeGameMainline(tree: GameTree, mainline: MoveNode[]) {
  const rootNode = mainline[0];
  const rootEvalExplicit = extractNodeEval(rootNode);
  const isStandardStart =
    !rootNode ||
    normalizeEpd(rootNode.fen) === normalizeEpd(INITIAL_FEN) ||
    tree.headers.SetUp !== '1';

  const evalsByIndex: ParsedNodeEval[] = mainline.map((n) => extractNodeEval(n));

  // Count maximum consecutive evaluated plies among mainline moves (excluding root)
  let currentStreak = 0;
  let maxConsecutiveEvaluatedPlies = 0;
  let evaluatedMovesCount = 0;
  for (let i = 1; i < mainline.length; i++) {
    if (hasEvalValue(evalsByIndex[i])) {
      evaluatedMovesCount += 1;
      currentStreak += 1;
      if (currentStreak > maxConsecutiveEvaluatedPlies) {
        maxConsecutiveEvaluatedPlies = currentStreak;
      }
    } else {
      currentStreak = 0;
    }
  }

  // Guard: require >= 2 consecutive evaluated plies before reporting Accuracy % or ACPL
  const hasAccuracyData = maxConsecutiveEvaluatedPlies >= 2 && evaluatedMovesCount >= 2;
  let hasAnyClassification = false;

  const whiteAccSamples: number[] = [];
  const blackAccSamples: number[] = [];
  let whiteLossSum = 0;
  let whiteLossCount = 0;
  let blackLossSum = 0;
  let blackLossCount = 0;

  const counts = {
    w: { brilliant: 0, bestBook: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
    b: { brilliant: 0, bestBook: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
  };

  const moveStats: EvaluatedMoveStats[] = [];
  const turningCandidates: TurningPointItem[] = [];

  for (let i = 1; i < mainline.length; i++) {
    const node = mainline[i];
    const mNum = node.moveNumber ?? Math.ceil(node.ply / 2);
    const mover: PieceColor = node.turnBefore ?? (node.ply % 2 === 1 ? 'w' : 'b');

    const prevRaw = evalsByIndex[i - 1];
    const evalBefore: ParsedNodeEval | null = hasEvalValue(prevRaw)
      ? prevRaw
      : i === 1 && isStandardStart && hasAccuracyData
        ? { cp: 0, mate: null, display: '0.00' }
        : null;
    const evalAfterRaw = evalsByIndex[i];
    const evalAfter = hasEvalValue(evalAfterRaw) ? evalAfterRaw : null;

    const extracted = extractMoveCommentAndNags(node);
    const hasExplicitClassOrNag =
      Boolean(node.classification) ||
      extracted.effectiveNags.some((c) => [1, 2, 3, 4, 5, 6].includes(c));
    const hasPairEval = Boolean(evalBefore && evalAfter);

    const cls = inferClassificationFromEvals(
      node,
      extracted.effectiveNags,
      mover,
      evalBefore,
      evalAfter
    );

    if (node.classification || (hasAccuracyData && hasPairEval) || hasExplicitClassOrNag) {
      hasAnyClassification = true;
      if (cls === 'brilliant' || cls === 'great') counts[mover].brilliant += 1;
      else if (cls === 'inaccuracy') counts[mover].inaccuracy += 1;
      else if (cls === 'mistake') counts[mover].mistake += 1;
      else if (cls === 'blunder') counts[mover].blunder += 1;
      else counts[mover].bestBook += 1;
    }

    let lossCp: number | null = null;
    let swingCp = 0;
    let winLossVal = 0;
    let beforeCpAbsMin = 0;
    let accuracy: number | null = null;

    if (evalBefore && evalAfter) {
      const beforeCp = evalToCappedCp(evalBefore);
      const afterCp = evalToCappedCp(evalAfter);
      lossCp = Math.max(0, mover === 'w' ? beforeCp - afterCp : afterCp - beforeCp);
      swingCp = Math.abs(afterCp - beforeCp);
      beforeCpAbsMin = Math.min(Math.abs(beforeCp), Math.abs(afterCp));

      const winBeforeWhite = evalToWhiteWinPct(evalBefore);
      const winAfterWhite = evalToWhiteWinPct(evalAfter);
      const moverWinBefore = mover === 'w' ? winBeforeWhite : 100 - winBeforeWhite;
      const moverWinAfter = mover === 'w' ? winAfterWhite : 100 - winAfterWhite;
      winLossVal = Math.max(0, moverWinBefore - moverWinAfter);

      if (hasAccuracyData) {
        accuracy = Math.max(
          0,
          Math.min(100, 103.1668 * Math.exp(-0.04354 * winLossVal) - 3.1669)
        );

        if (mover === 'w') {
          whiteAccSamples.push(accuracy);
          whiteLossSum += lossCp;
          whiteLossCount += 1;
        } else {
          blackAccSamples.push(accuracy);
          blackLossSum += lossCp;
          blackLossCount += 1;
        }
      }
    }

    moveStats.push({
      node,
      moveNumber: mNum,
      mover,
      classification: cls,
      evalBefore,
      evalAfter,
      lossCp,
      swingCp,
      accuracy,
    });

    const hasCommentOrArrows =
      extracted.proseComment.length > 0 || extractArrowsForNode(node).length > 0;
    const isGenuineErrorOrBrilliancy =
      cls === 'blunder' || cls === 'mistake' || cls === 'inaccuracy' || cls === 'brilliant';
    const isTacticalHighlight =
      cls === 'great' || extracted.effectiveNags.some((c) => [1, 3, 5].includes(c));
    const isCompetitiveSwing =
      Boolean(evalBefore && evalAfter) &&
      beforeCpAbsMin < 350 &&
      winLossVal >= 4 &&
      ((lossCp !== null && lossCp >= 75) || swingCp >= 150);

    if (isGenuineErrorOrBrilliancy || isTacticalHighlight || isCompetitiveSwing) {
      turningCandidates.push({
        node,
        moveNumber: mNum,
        mover,
        classification: cls,
        evalBeforeDisplay: evalBefore?.display ?? '—',
        evalAfterDisplay: evalAfter?.display ?? '—',
        lossCp: lossCp ?? 0,
        swingCp,
        hasCommentOrArrows,
      });
    }
  }

  // Only expose rootEvalExplicit unused warning guard
  void rootEvalExplicit;

  const avgAcc = (arr: number[]): number | null =>
    arr.length === 0
      ? null
      : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  const whiteAccuracy = hasAccuracyData ? avgAcc(whiteAccSamples) : null;
  const blackAccuracy = hasAccuracyData ? avgAcc(blackAccSamples) : null;
  const whiteAcpl =
    hasAccuracyData && whiteLossCount > 0 ? Math.round(whiteLossSum / whiteLossCount) : null;
  const blackAcpl =
    hasAccuracyData && blackLossCount > 0 ? Math.round(blackLossSum / blackLossCount) : null;

  // Build eval graph points from mainline moves that carry evals
  const evalGraphPoints: EvalGraphPoint[] = [];
  for (const stat of moveStats) {
    if (!stat.evalAfter) continue;
    let marker: EvalGraphPoint['marker'];
    if (stat.classification === 'blunder') marker = 'blunder';
    else if (stat.classification === 'mistake') marker = 'mistake';
    else if (stat.classification === 'inaccuracy') marker = 'inaccuracy';
    else if (stat.classification === 'brilliant') marker = 'brilliant';
    else if (stat.classification === 'great') marker = 'great';

    evalGraphPoints.push({
      ply: stat.node.ply,
      evalPawns: evalToCappedPawns(stat.evalAfter),
      moveNumber: stat.moveNumber,
      turn: stat.mover,
      marker,
      label: `${stat.moveNumber}${stat.mover === 'w' ? '.' : '...'} ${stat.node.san}`,
    });
  }

  // Select top critical turning points for Studio Briefing (by severity, max 5)
  const severityRank = (item: TurningPointItem): number => {
    if (item.classification === 'blunder') return 5;
    if (item.classification === 'brilliant') return 4;
    if (item.classification === 'mistake') return 4;
    if (item.classification === 'great') return item.hasCommentOrArrows ? 3 : 2;
    if (item.classification === 'inaccuracy') return 2;
    return 1;
  };
  const topTurningPoints = [...turningCandidates]
    .sort((a, b) => {
      const rankDiff = severityRank(b) - severityRank(a);
      if (rankDiff !== 0) return rankDiff;
      const lossDiff = b.lossCp - a.lossCp;
      if (lossDiff !== 0) return lossDiff;
      return b.swingCp - a.swingCp;
    })
    .slice(0, 5);

  // Select up to 6 key moments for diagram grid, ordered chronologically
  const keyMoments = [...turningCandidates]
    .sort((a, b) => {
      const rankDiff = severityRank(b) - severityRank(a);
      if (rankDiff !== 0) return rankDiff;
      return Math.max(b.lossCp, b.swingCp) - Math.max(a.lossCp, a.swingCp);
    })
    .slice(0, 6)
    .sort((a, b) => a.node.ply - b.node.ply);

  return {
    hasAccuracyData,
    hasAnyClassification,
    whiteAccuracy,
    blackAccuracy,
    whiteAcpl,
    blackAcpl,
    counts,
    evalGraphPoints,
    topTurningPoints,
    keyMoments,
  };
}

function renderInlineBranchNotationHtml(
  tree: GameTree,
  startNodeId: string,
  depth: number,
  parentCode: string,
  lang: LanguageId
): string {
  const parts: string[] = [];
  let cursor: MoveNode | undefined = tree.nodes[startNodeId];
  let forceNum = true;

  while (cursor) {
    const mNum = cursor.moveNumber ?? Math.ceil(cursor.ply / 2);
    const turn = cursor.turnBefore ?? (cursor.ply % 2 === 1 ? 'w' : 'b');
    const showNum = turn === 'w' || forceNum;
    const prefix = showNum ? (turn === 'w' ? `${mNum}. ` : `${mNum}... `) : '';

    const startMeta = cursor.startingComment
      ? extractPgnCommentMeta(cursor.startingComment)
      : null;
    const extracted = extractMoveCommentAndNags(cursor);
    const evalInfo = extractNodeEval(cursor);

    const startComHtml = startMeta?.cleanText
      ? `<span class="comment">${escHtml(startMeta.cleanText)}</span> `
      : '';
    const nagHtml = renderNagBadgesHtml(extracted.effectiveNags);
    const evalHtml = evalInfo.display
      ? ` <span class="eval">${escHtml(evalInfo.display)}</span>`
      : '';
    const clockHtml = extracted.clockText
      ? ` <span class="clock-pill">${escHtml(extracted.clockText)}</span>`
      : '';
    const comHtml = extracted.proseComment
      ? depth === 0
        ? `<div class="move-note">${escHtml(extracted.proseComment)}</div>`
        : ` <span class="comment">— ${escHtml(extracted.proseComment)}</span>`
      : '';

    const moveToken = `${escHtml(prefix)}${escHtml(cursor.san)}`;
    parts.push(
      `${startComHtml}${depth === 0 ? `<strong>${moveToken}</strong>` : `<span class="mono">${moveToken}</span>`}${nagHtml}${evalHtml}${clockHtml}${comHtml}`
    );
    forceNum = Boolean(extracted.proseComment);

    const parent = cursor.parentId ? tree.nodes[cursor.parentId] : undefined;
    if (parent && parent.children.length > 1 && parent.children[0] === cursor.id) {
      const siblings = parent.children.slice(1);
      if (depth >= MAX_VARIATION_DEPTH) {
        parts.push(
          `<span class="var-badge" title="${escHtml(lang === 'nl' ? 'Diepere subvarianten aanwezig' : 'Deeper sub-variations present')}">[...]</span>`
        );
      } else {
        const nextDepth = depth + 1;
        const depthClass = `side-var-depth-${Math.min(4, nextDepth)}`;
        const varBlocks = siblings
          .map((sibId, idx) => {
            const code = formatVariationCode(parentCode, idx + 1);
            return `<div class="side-var ${depthClass}"><span class="var-badge">${escHtml(code)}</span>${renderInlineBranchNotationHtml(tree, sibId, nextDepth, code, lang)}</div>`;
          })
          .join('');
        parts.push(varBlocks);
      }
      forceNum = true;
    }

    const nextId: string | undefined = cursor.children[0];
    cursor = nextId ? tree.nodes[nextId] : undefined;
  }

  return parts.join(' ');
}

function renderScoresheetMoveCell(
  node: MoveNode,
  extracted = extractMoveCommentAndNags(node)
): string {
  const evalInfo = extractNodeEval(node);
  const nagHtml = renderNagBadgesHtml(extracted.effectiveNags);
  const evalHtml = evalInfo.display
    ? `<span class="eval">${escHtml(evalInfo.display)}</span>`
    : '';
  const clockHtml = extracted.clockText
    ? `<span class="clock-pill">${escHtml(extracted.clockText)}</span>`
    : '';

  return `<span class="mono">${escHtml(node.san)}</span>${nagHtml}${evalHtml}${clockHtml}`;
}

function renderSideVariationsBlockHtml(
  tree: GameTree,
  siblingIds: string[],
  lang: LanguageId
): string {
  if (siblingIds.length === 0) return '';
  return siblingIds
    .map((sibId, idx) => {
      const code = formatVariationCode('', idx + 1);
      return `<div class="side-var side-var-depth-1"><span class="var-badge">${escHtml(code)}</span>${renderInlineBranchNotationHtml(tree, sibId, 1, code, lang)}</div>`;
    })
    .join('');
}

function renderGmScoresheetHtml(tree: GameTree, mainline: MoveNode[], lang: LanguageId): string {
  const isNl = lang === 'nl';
  const moves = mainline.slice(1);
  if (moves.length === 0) {
    return `<div class="empty-state">${isNl ? 'Geen zetten geregistreerd.' : 'No moves recorded.'}</div>`;
  }

  const rowsHtml: string[] = [];

  const emitNoteRow = (text: string) => {
    if (!text) return;
    rowsHtml.push(
      `<tr class="move-note-row"><td colspan="3"><div class="move-note">${escHtml(text)}</div></td></tr>`
    );
  };

  const emitSideVarRow = (siblingIds: string[]) => {
    if (siblingIds.length === 0) return;
    rowsHtml.push(
      `<tr class="side-var-row"><td colspan="3">${renderSideVariationsBlockHtml(tree, siblingIds, lang)}</td></tr>`
    );
  };

  const emitGameRow = (moveNumber: number, whiteCell: string, blackCell: string) => {
    rowsHtml.push(
      `<tr class="gm-row"><td class="move-num">${moveNumber}.</td><td class="move-san">${whiteCell}</td><td class="move-san">${blackCell}</td></tr>`
    );
  };

  let pendingWhite: {
    node: MoveNode;
    moveNumber: number;
    cellHtml: string;
  } | null = null;

  const flushPendingWhite = (blackPlaceholder: '...' | '—') => {
    if (!pendingWhite) return;
    emitGameRow(
      pendingWhite.moveNumber,
      pendingWhite.cellHtml,
      `<span class="move-san-muted">${blackPlaceholder}</span>`
    );
    pendingWhite = null;
  };

  for (let i = 0; i < moves.length; i++) {
    const node = moves[i];
    const mNum = node.moveNumber ?? Math.ceil(node.ply / 2);
    const turn = node.turnBefore ?? (node.ply % 2 === 1 ? 'w' : 'b');
    const parent = node.parentId ? tree.nodes[node.parentId] : undefined;
    const sideVarIds =
      parent && parent.children.length > 1 && parent.children[0] === node.id
        ? parent.children.slice(1)
        : [];

    const startingCommentText = node.startingComment
      ? extractPgnCommentMeta(node.startingComment).cleanText.trim()
      : '';
    const extracted = extractMoveCommentAndNags(node);
    const commentText = extracted.proseComment;
    const cellHtml = renderScoresheetMoveCell(node, extracted);

    if (turn === 'w') {
      if (pendingWhite) {
        flushPendingWhite('—');
      }

      if (startingCommentText) {
        emitNoteRow(startingCommentText);
      }

      const nextNode = moves[i + 1];
      const nextTurn = nextNode
        ? (nextNode.turnBefore ?? (nextNode.ply % 2 === 1 ? 'w' : 'b'))
        : null;
      const nextMoveNum = nextNode
        ? (nextNode.moveNumber ?? Math.ceil(nextNode.ply / 2))
        : null;
      const nextStartingComment = nextNode?.startingComment
        ? extractPgnCommentMeta(nextNode.startingComment).cleanText
        : '';

      const blackFollowsOnSameRow = nextTurn === 'b' && nextMoveNum === mNum;
      const interruptedAfterWhite =
        Boolean(commentText) || sideVarIds.length > 0 || Boolean(nextStartingComment);

      if (interruptedAfterWhite || !blackFollowsOnSameRow) {
        const placeholder: '...' | '—' = blackFollowsOnSameRow ? '...' : '—';
        emitGameRow(mNum, cellHtml, `<span class="move-san-muted">${placeholder}</span>`);
        if (commentText) emitNoteRow(commentText);
        if (sideVarIds.length > 0) emitSideVarRow(sideVarIds);
      } else {
        pendingWhite = {
          node,
          moveNumber: mNum,
          cellHtml,
        };
      }
    } else {
      // Black move
      if (pendingWhite && pendingWhite.moveNumber === mNum && !startingCommentText) {
        emitGameRow(mNum, pendingWhite.cellHtml, cellHtml);
        pendingWhite = null;
      } else {
        if (pendingWhite) {
          const sameNum = pendingWhite.moveNumber === mNum;
          flushPendingWhite(sameNum ? '...' : '—');
        }
        if (startingCommentText) {
          emitNoteRow(startingCommentText);
        }
        // Continuation row for Black after interruption or Black-first custom FEN
        emitGameRow(mNum, '<span class="move-san-muted">...</span>', cellHtml);
      }

      if (commentText) emitNoteRow(commentText);
      if (sideVarIds.length > 0) emitSideVarRow(sideVarIds);
    }
  }

  if (pendingWhite) {
    flushPendingWhite('—');
  }

  return `
    <table class="scoresheet-table">
      <thead>
        <tr>
          <th class="move-num">#</th>
          <th>${isNl ? 'Wit' : 'White'}</th>
          <th>${isNl ? 'Zwart' : 'Black'}</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml.join('')}
      </tbody>
    </table>
  `;
}

function cleanHeaderValue(val: string | undefined): string {
  const trimmed = val?.trim() ?? '';
  if (!trimmed || trimmed === '?' || trimmed === '????.??.??') return '';
  return trimmed;
}

function renderEditorialBranchHtml(
  tree: GameTree,
  startNodeId: string,
  depth: number,
  parentCode: string,
  lang: LanguageId,
  diagramNodes?: Map<string, { caption: string; evalShift: string }>
): string {
  const parts: string[] = [];
  let cursor: MoveNode | undefined = tree.nodes[startNodeId];
  let forceNum = true;
  let lastDiagramPly = -100;

  while (cursor) {
    const mNum = cursor.moveNumber ?? Math.ceil(cursor.ply / 2);
    const turn = cursor.turnBefore ?? (cursor.ply % 2 === 1 ? 'w' : 'b');
    const showNum = turn === 'w' || forceNum;
    const prefix = showNum ? (turn === 'w' ? `${mNum}. ` : `${mNum}... `) : '';

    const startMeta = cursor.startingComment
      ? extractPgnCommentMeta(cursor.startingComment)
      : null;
    const extracted = extractMoveCommentAndNags(cursor);
    const evalInfo = extractNodeEval(cursor);

    const startComHtml = startMeta?.cleanText
      ? `<span class="editorial-comment">${escHtml(startMeta.cleanText)}</span> `
      : '';
    const nagHtml = renderNagBadgesHtml(extracted.effectiveNags);
    const evalHtml =
      evalInfo.display && depth <= 1
        ? ` <span class="eval">${escHtml(evalInfo.display)}</span>`
        : '';
    const moveClass = depth === 0 ? 'move-main' : depth === 1 ? 'move-var1' : 'move-var2';
    const tokenHtml = formatSanToFanHtml(`${prefix}${cursor.san}`);
    const comHtml = extracted.proseComment
      ? ` <span class="editorial-comment">${escHtml(extracted.proseComment)}</span>`
      : '';

    parts.push(
      `${startComHtml}<span class="${moveClass}">${tokenHtml}</span>${nagHtml}${evalHtml}${comHtml}`
    );
    forceNum = Boolean(extracted.proseComment);

    // Inline 78mm turning-point diagram inside the 2-column flow (max 1 per 16 plies)
    const diagMeta = depth === 0 ? diagramNodes?.get(cursor.id) : undefined;
    if (diagMeta && cursor.ply - lastDiagramPly >= 8) {
      lastDiagramPly = cursor.ply;
      const arrows = extractArrowsForNode(cursor);
      const highlights = cursor.from && cursor.to ? [cursor.from, cursor.to] : undefined;
      parts.push(
        `<div class="diagram-block">${renderMiniBoardSvgHtml(cursor.fen, 220, {
          editorialBwPalette: true,
          svgClassName: 'diagram-svg',
          highlightSquares: highlights,
          arrows,
          showTurnIndicator: true,
          lang,
        })}<div class="diagram-caption">${formatSanToFanHtml(diagMeta.caption)}${diagMeta.evalShift ? ` · <span class="mono">${escHtml(diagMeta.evalShift)}</span>` : ''}</div></div>`
      );
      forceNum = true;
    }

    const parent = cursor.parentId ? tree.nodes[cursor.parentId] : undefined;
    if (parent && parent.children.length > 1 && parent.children[0] === cursor.id) {
      const siblings = parent.children.slice(1);
      if (depth >= MAX_VARIATION_DEPTH) {
        parts.push('<span class="var-badge">[...]</span>');
      } else {
        const nextDepth = depth + 1;
        const wrapClass = nextDepth === 1 ? 'editorial-var move-var1' : 'editorial-var-nested move-var2';
        const varBlocks = siblings
          .map((sibId, idx) => {
            const code = formatVariationCode(parentCode, idx + 1);
            const open = nextDepth === 1 ? `<span class="var-badge">${escHtml(code)}</span> ` : '(';
            const close = nextDepth === 1 ? '' : ')';
            return `<span class="${wrapClass}">${open}${renderEditorialBranchHtml(tree, sibId, nextDepth, code, lang)}${close}</span>`;
          })
          .join(' ');
        parts.push(varBlocks);
      }
      forceNum = true;
    }

    const nextId: string | undefined = cursor.children[0];
    cursor = nextId ? tree.nodes[nextId] : undefined;
  }

  return parts.join(' ');
}

/**
 * Editorial 2-column Figurine Algebraic Notation (FAN) A4-PDF generator (*New In Chess* style).
 * Uses inline `<symbol>`/`<use>` SVG chess figurines with hidden `.fan-copy` spans so PDF
 * Ctrl+F and text selection still match plain SAN strings (`Nf3`), plus B&W-safe `[%cal]` arrows
 * and inline `78 mm` turning-point diagrams inside Chromium 136 Route B multi-column pagination.
 */
export function buildEditorialGamePdfHtml(
  tree: GameTree,
  currentFen: string,
  lang: LanguageId,
  ctx?: PdfBrandContext
): string {
  const isNl = lang === 'nl';
  const mainline = getMainlineNodes(tree);
  const h = tree.headers;

  const rawWhite = cleanHeaderValue(h.White) || (isNl ? 'Wit' : 'White');
  const rawBlack = cleanHeaderValue(h.Black) || (isNl ? 'Zwart' : 'Black');
  const whiteLabel = [cleanHeaderValue(h.WhiteTitle), rawWhite].filter(Boolean).join(' ');
  const blackLabel = [cleanHeaderValue(h.BlackTitle), rawBlack].filter(Boolean).join(' ');
  const title = `${whiteLabel} – ${blackLabel}`;

  const whiteElo = cleanHeaderValue(h.WhiteElo);
  const blackElo = cleanHeaderValue(h.BlackElo);
  const eventStr = cleanHeaderValue(h.Event) || (isNl ? 'Partijanalyse' : 'Game Analysis Study');
  const siteStr = cleanHeaderValue(h.Site);
  const dateStr = cleanHeaderValue(h.Date);
  const roundStr = cleanHeaderValue(h.Round) && h.Round !== '-' ? h.Round!.trim() : '';
  const ecoOpening =
    [cleanHeaderValue(h.ECO), cleanHeaderValue(h.Opening)].filter(Boolean).join(' · ') || '—';
  const timeControlStr =
    cleanHeaderValue(h.TimeControl) && h.TimeControl !== '-' ? h.TimeControl!.trim() : '';

  const subtitleParts = [
    eventStr,
    siteStr,
    dateStr,
    roundStr ? `${isNl ? 'Ronde' : 'Round'} ${roundStr}` : '',
    ecoOpening !== '—' ? ecoOpening : '',
    timeControlStr ? `${isNl ? 'Tempo' : 'Time Control'}: ${timeControlStr}` : '',
  ].filter(Boolean);

  const analysis = analyzeGameMainline(tree, mainline);
  const evalGraphSvg = renderEvalGraphSvg(analysis.evalGraphPoints, {
    width: 540,
    height: 108,
    lang,
  });

  // Pick up to 4 chronologically spaced turning-point diagrams (min 8 plies apart)
  const diagramMap = new Map<string, { caption: string; evalShift: string }>();
  const sortedMoments = [...analysis.keyMoments].sort((a, b) => a.node.ply - b.node.ply);
  for (const km of sortedMoments) {
    if (diagramMap.size >= 4) break;
    const prefix = km.mover === 'w' ? `${km.moveNumber}.` : `${km.moveNumber}...`;
    const meta = getClassificationLabel(km.classification, lang);
    const caption = `${prefix} ${km.node.san}${meta.glyph ? ` ${meta.glyph}` : ''}`;
    const evalShift =
      km.evalAfterDisplay !== '—'
        ? km.evalBeforeDisplay !== '—'
          ? `${km.evalBeforeDisplay} → ${km.evalAfterDisplay}`
          : km.evalAfterDisplay
        : '';
    diagramMap.set(km.node.id, { caption, evalShift });
  }

  // Fallback: include at least 1 featured position diagram when game has no engine turning points
  if (diagramMap.size === 0 && mainline.length > 1) {
    const mid = mainline[Math.min(mainline.length - 1, Math.max(1, Math.floor(mainline.length / 2)))];
    const mNum = mid.moveNumber ?? Math.ceil(mid.ply / 2);
    const turn = mid.turnBefore ?? (mid.ply % 2 === 1 ? 'w' : 'b');
    diagramMap.set(mid.id, {
      caption: `${mNum}${turn === 'w' ? '.' : '...'} ${mid.san}`,
      evalShift: '',
    });
  }

  const rootComment = formatDisplayComment(tree.nodes[tree.rootId]?.comment);
  const firstMoveId = tree.nodes[tree.rootId]?.children[0];
  const editorialBodyHtml = firstMoveId
    ? renderEditorialBranchHtml(tree, firstMoveId, 0, '', lang, diagramMap)
    : `<div class="empty-state">${isNl ? 'Geen zetten geregistreerd.' : 'No moves recorded.'}</div>`;

  const totalMainlinePlies = Math.max(0, mainline.length - 1);
  const fmtAcc = (v: number | null) => (v !== null ? `${v.toFixed(1)}%` : '—');
  const fmtAcpl = (v: number | null) => (v !== null ? `${v}` : '—');

  const kpiStrip = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Wit' : 'White'}</div>
        <div class="stat-value-sans">${escHtml(whiteLabel)}${whiteElo ? ` <span class="mono">(${escHtml(whiteElo)})</span>` : ''}</div>
        ${analysis.hasAccuracyData ? `<div class="stat-sub mono">${fmtAcc(analysis.whiteAccuracy)} · ACPL ${fmtAcpl(analysis.whiteAcpl)}</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Zwart' : 'Black'}</div>
        <div class="stat-value-sans">${escHtml(blackLabel)}${blackElo ? ` <span class="mono">(${escHtml(blackElo)})</span>` : ''}</div>
        ${analysis.hasAccuracyData ? `<div class="stat-sub mono">${fmtAcc(analysis.blackAccuracy)} · ACPL ${fmtAcpl(analysis.blackAcpl)}</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">ECO</div>
        <div class="stat-value-sans">${escHtml(ecoOpening)}</div>
        <div class="stat-sub mono">${escHtml(eventStr)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Uitslag' : 'Result'}</div>
        <div class="stat-value">${escHtml(h.Result || '*')}</div>
        <div class="stat-sub mono">${totalMainlinePlies} ${isNl ? (totalMainlinePlies === 1 ? 'halve zet' : 'halve zetten') : totalMainlinePlies === 1 ? 'ply' : 'plies'}</div>
      </div>
    </div>
  `;

  const body = `
    ${kpiStrip}
    ${evalGraphSvg ? `<div class="eval-graph-card" style="margin-bottom:8px;">${evalGraphSvg}</div>` : ''}
    ${rootComment ? `<div class="callout-box" style="margin-bottom:8px;"><div class="callout-editorial">${escHtml(rootComment)}</div></div>` : ''}
    <h2>${isNl ? 'Partijnotatie &amp; Analyse' : 'Editorial Scoresheet &amp; Analysis'}</h2>
    <div class="scoresheet-columns">${editorialBodyHtml}</div>
    ${
      firstMoveId
        ? ''
        : `<div class="diagram-block" style="max-width:82mm;margin-top:8px;">${renderMiniBoardSvgHtml(currentFen, 220, { editorialBwPalette: true, svgClassName: 'diagram-svg', showTurnIndicator: true, lang })}</div>`
    }
  `;

  return wrapDossierDocument({
    lang,
    title,
    subtitle: subtitleParts.join(' · '),
    brand: { ...(ctx ?? {}), layout: 'editorial' },
    bodyHtml: body,
  });
}

export function buildGameAnalysisPdfHtml(
  tree: GameTree,
  currentFen: string,
  lang: LanguageId,
  ctx?: PdfBrandContext
): string {
  if (ctx?.layout === 'editorial') {
    return buildEditorialGamePdfHtml(tree, currentFen, lang, ctx);
  }
  const isNl = lang === 'nl';
  const mainline = getMainlineNodes(tree);
  const h = tree.headers;

  const rawWhite = cleanHeaderValue(h.White) || (isNl ? 'Wit' : 'White');
  const rawBlack = cleanHeaderValue(h.Black) || (isNl ? 'Zwart' : 'Black');
  const whiteLabel = [cleanHeaderValue(h.WhiteTitle), rawWhite].filter(Boolean).join(' ');
  const blackLabel = [cleanHeaderValue(h.BlackTitle), rawBlack].filter(Boolean).join(' ');
  const title = `${whiteLabel} – ${blackLabel}`;

  const whiteElo = cleanHeaderValue(h.WhiteElo);
  const blackElo = cleanHeaderValue(h.BlackElo);
  const whiteEloNum = /^\d+$/.test(whiteElo) ? Number.parseInt(whiteElo, 10) : null;
  const blackEloNum = /^\d+$/.test(blackElo) ? Number.parseInt(blackElo, 10) : null;
  const eloDiffW =
    whiteEloNum !== null && blackEloNum !== null ? whiteEloNum - blackEloNum : null;

  const eventStr = cleanHeaderValue(h.Event) || (isNl ? 'Partijanalyse' : 'Game Analysis Study');
  const siteStr = cleanHeaderValue(h.Site);
  const dateStr = cleanHeaderValue(h.Date);
  const roundStr = cleanHeaderValue(h.Round) && h.Round !== '-' ? h.Round!.trim() : '';
  const timeControlStr =
    cleanHeaderValue(h.TimeControl) && h.TimeControl !== '-' ? h.TimeControl!.trim() : '';

  const subtitleParts = [
    eventStr,
    siteStr,
    dateStr,
    roundStr ? `${isNl ? 'Ronde' : 'Round'} ${roundStr}` : '',
    timeControlStr ? `${isNl ? 'Tempo' : 'Time Control'}: ${timeControlStr}` : '',
  ].filter(Boolean);

  const curNode = tree.nodes[tree.currentNodeId];
  const highlightSet = new Set<string>();
  if (curNode?.from) highlightSet.add(curNode.from);
  if (curNode?.to) highlightSet.add(curNode.to);
  for (const sq of curNode?.userHighlights ?? []) {
    if (/^[a-h][1-8]$/i.test(sq)) highlightSet.add(sq.toLowerCase());
  }
  const curArrows = extractArrowsForNode(curNode);

  const totalMainlinePlies = Math.max(0, mainline.length - 1);
  const ecoOpening =
    [cleanHeaderValue(h.ECO), cleanHeaderValue(h.Opening)].filter(Boolean).join(' · ') || '—';

  const analysis = analyzeGameMainline(tree, mainline);
  const evalGraphSvg = renderEvalGraphSvg(analysis.evalGraphPoints, {
    activePly: curNode && curNode.id !== tree.rootId ? curNode.ply : null,
    lang,
  });

  const rootComment = formatDisplayComment(tree.nodes[tree.rootId]?.comment);

  const fmtAcc = (v: number | null) => (v !== null ? `${v.toFixed(1)}%` : '—');
  const fmtAcpl = (v: number | null) => (v !== null ? `${v}` : '—');

  const reviewSummaryHtml =
    analysis.hasAccuracyData || analysis.hasAnyClassification
      ? `
      <h2>${isNl ? 'Studio-Analyse &amp; Zetkwaliteit' : 'Studio Briefing &amp; Move Quality'}</h2>
      ${
        analysis.hasAccuracyData
          ? `
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">${isNl ? 'Wit Nauwkeurigheid' : 'White Accuracy'}</div>
            <div class="stat-value">${fmtAcc(analysis.whiteAccuracy)}</div>
            <div class="stat-sub">${isNl ? 'Gem. verlies (ACPL)' : 'ACPL'}: <span class="mono">${fmtAcpl(analysis.whiteAcpl)}</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-label">${isNl ? 'Zwart Nauwkeurigheid' : 'Black Accuracy'}</div>
            <div class="stat-value">${fmtAcc(analysis.blackAccuracy)}</div>
            <div class="stat-sub">${isNl ? 'Gem. verlies (ACPL)' : 'ACPL'}: <span class="mono">${fmtAcpl(analysis.blackAcpl)}</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-label">${isNl ? 'Fouten Wit' : 'White Errors'}</div>
            <div class="stat-value">${analysis.counts.w.inaccuracy} / ${analysis.counts.w.mistake} / ${analysis.counts.w.blunder}</div>
            <div class="stat-sub">?! / ? / ??</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">${isNl ? 'Fouten Zwart' : 'Black Errors'}</div>
            <div class="stat-value">${analysis.counts.b.inaccuracy} / ${analysis.counts.b.mistake} / ${analysis.counts.b.blunder}</div>
            <div class="stat-sub">?! / ? / ??</div>
          </div>
        </div>
      `
          : ''
      }
      <table>
        <thead>
          <tr>
            <th>${isNl ? 'Speler' : 'Player'}</th>
            ${analysis.hasAccuracyData ? `<th class="num">${isNl ? 'Nauwkeurigheid' : 'Accuracy'}</th><th class="num">ACPL</th>` : ''}
            <th class="num">!! / !</th>
            <th class="num">${isNl ? 'Beste / Boek' : 'Best / Book'}</th>
            <th class="num">?! (${isNl ? 'Onnauwkeurig' : 'Inaccuracy'})</th>
            <th class="num">? (${isNl ? 'Fout' : 'Mistake'})</th>
            <th class="num">?? (Blunder)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>${escHtml(whiteLabel)}</strong></td>
            ${analysis.hasAccuracyData ? `<td class="num"><strong>${fmtAcc(analysis.whiteAccuracy)}</strong></td><td class="num">${fmtAcpl(analysis.whiteAcpl)}</td>` : ''}
            <td class="num">${analysis.counts.w.brilliant}</td>
            <td class="num">${analysis.counts.w.bestBook}</td>
            <td class="num">${analysis.counts.w.inaccuracy}</td>
            <td class="num">${analysis.counts.w.mistake}</td>
            <td class="num"><strong>${analysis.counts.w.blunder}</strong></td>
          </tr>
          <tr>
            <td><strong>${escHtml(blackLabel)}</strong></td>
            ${analysis.hasAccuracyData ? `<td class="num"><strong>${fmtAcc(analysis.blackAccuracy)}</strong></td><td class="num">${fmtAcpl(analysis.blackAcpl)}</td>` : ''}
            <td class="num">${analysis.counts.b.brilliant}</td>
            <td class="num">${analysis.counts.b.bestBook}</td>
            <td class="num">${analysis.counts.b.inaccuracy}</td>
            <td class="num">${analysis.counts.b.mistake}</td>
            <td class="num"><strong>${analysis.counts.b.blunder}</strong></td>
          </tr>
        </tbody>
      </table>
      ${
        analysis.topTurningPoints.length > 0
          ? `
        <div class="callout-box">
          <div class="callout-title">${isNl ? 'Kritieke Keerpunten' : 'Critical Turning Points'}</div>
          <table>
            <thead>
              <tr>
                <th>${isNl ? 'Zet' : 'Move'}</th>
                <th>${isNl ? 'Kwaliteit' : 'Quality'}</th>
                <th>${isNl ? 'Evaluatieverschuiving' : 'Eval Shift'}</th>
                <th class="num">${isNl ? 'CP-verlies' : 'CP Loss'}</th>
              </tr>
            </thead>
            <tbody>
              ${analysis.topTurningPoints
                .map((tp) => {
                  const meta = getClassificationLabel(tp.classification, lang);
                  const moveLabel =
                    tp.mover === 'w'
                      ? `${tp.moveNumber}. ${tp.node.san}`
                      : `${tp.moveNumber}... ${tp.node.san}`;
                  return `<tr>
                    <td class="mono"><strong>${escHtml(moveLabel)}</strong></td>
                    <td><span class="q-badge ${meta.badgeClass}">${escHtml(meta.glyph)} ${escHtml(meta.label)}</span></td>
                    <td class="mono">${escHtml(tp.evalBeforeDisplay)} → ${escHtml(tp.evalAfterDisplay)}</td>
                    <td class="num mono">${tp.lossCp > 0 ? `${tp.lossCp} cp` : '—'}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `
          : ''
      }
    `
      : '';

  const keyDiagramsHtml =
    analysis.keyMoments.length > 0
      ? `
        <h2>${isNl ? 'Sleutelmomenten &amp; Kritieke Wendingen' : 'Key Moments &amp; Turning Points'}</h2>
        <div class="diagram-grid">
          ${analysis.keyMoments
            .map((km) => {
              const meta = getClassificationLabel(km.classification, lang);
              const moveLabel =
                km.mover === 'w'
                  ? `${km.moveNumber}. ${km.node.san}`
                  : `${km.moveNumber}... ${km.node.san}`;
              const cleanNote = extractMoveCommentAndNags(km.node).proseComment;
              const truncatedNote = cleanNote ? truncateAtWordBoundary(cleanNote, 84) : '';
              const evalShift =
                km.evalAfterDisplay !== '—'
                  ? km.evalBeforeDisplay !== '—'
                    ? `${km.evalBeforeDisplay} → ${km.evalAfterDisplay}`
                    : km.evalAfterDisplay
                  : '';

              return `
              <div class="diagram-card">
                <div style="display:flex;justify-content:center;">
                  ${renderMiniBoardSvgHtml(km.node.fen, 152, {
                    highlightSquares:
                      km.node.from && km.node.to ? [km.node.from, km.node.to] : undefined,
                    arrows: extractArrowsForNode(km.node),
                    showTurnIndicator: true,
                    lang,
                  })}
                </div>
                <div class="diagram-caption">
                  <span class="mono">${escHtml(moveLabel)}</span>
                  <span class="q-badge ${meta.badgeClass}" style="margin-left:4px;">${escHtml(meta.glyph)}</span>
                </div>
                ${evalShift ? `<div class="diagram-sub mono">${escHtml(evalShift)}</div>` : ''}
                ${truncatedNote ? `<div class="diagram-sub">${escHtml(truncatedNote)}</div>` : ''}
              </div>
            `;
            })
            .join('')}
        </div>
      `
      : '';

  const scoresheetHtml = renderGmScoresheetHtml(tree, mainline, lang);

  const body = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Wit' : 'White'}</div>
        <div class="stat-value-sans">${escHtml(whiteLabel)}${whiteElo ? ` <span class="mono">(${escHtml(whiteElo)})</span>` : ''}</div>
        ${eloDiffW !== null ? `<div class="stat-sub mono">${isNl ? 'Elo-verschil' : 'Elo delta'}: ${eloDiffW >= 0 ? `+${eloDiffW}` : `${eloDiffW}`}</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Zwart' : 'Black'}</div>
        <div class="stat-value-sans">${escHtml(blackLabel)}${blackElo ? ` <span class="mono">(${escHtml(blackElo)})</span>` : ''}</div>
        ${eloDiffW !== null ? `<div class="stat-sub mono">${isNl ? 'Elo-verschil' : 'Elo delta'}: ${-eloDiffW >= 0 ? `+${-eloDiffW}` : `${-eloDiffW}`}</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'ECO / Opening' : 'ECO / Opening'}</div>
        <div class="stat-value-sans">${escHtml(ecoOpening)}</div>
        ${timeControlStr ? `<div class="stat-sub mono">${isNl ? 'Speeltempo' : 'Time Control'}: ${escHtml(timeControlStr)}</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Uitslag' : 'Result'}</div>
        <div class="stat-value">${escHtml(h.Result || '*')}</div>
        <div class="stat-sub mono">${totalMainlinePlies} ${isNl ? (totalMainlinePlies === 1 ? 'halve zet' : 'halve zetten') : totalMainlinePlies === 1 ? 'ply' : 'plies'}</div>
      </div>
    </div>

    <div class="header-grid">
      <div>
        ${renderMiniBoardSvgHtml(currentFen, 205, {
          highlightSquares: [...highlightSet],
          arrows: curArrows,
          showTurnIndicator: true,
          lang,
        })}
      </div>
      <div style="flex:1">
        ${evalGraphSvg ? `<div class="eval-graph-card">${evalGraphSvg}</div>` : ''}
        <div class="stat-card" style="margin-bottom:8px;">
          <div class="stat-label">${isNl ? 'Geselecteerde Stelling (FEN)' : 'Featured Position (FEN)'}</div>
          <div class="fen-box">${escHtml(currentFen)}</div>
        </div>
        ${
          rootComment
            ? `<div class="callout-box"><div class="callout-title">${isNl ? 'Partij-inleiding' : 'Game Introduction'}</div><div class="callout-editorial">${escHtml(rootComment)}</div></div>`
            : ''
        }
      </div>
    </div>

    ${reviewSummaryHtml}

    <h2>${isNl ? 'GM-Notatie &amp; Zijvarianten' : 'GM Scoresheet &amp; Side Variations'}</h2>
    ${scoresheetHtml}

    ${keyDiagramsHtml}
  `;

  return wrapDossierDocument({
    lang,
    title,
    subtitle: subtitleParts.join(' · '),
    brand: ctx,
    bodyHtml: body,
  });
}

export function buildRepertoirePdfHtml(
  chapter: RepertoireChapter,
  lang: LanguageId,
  srsSummary?: ChapterSrsSummary | null,
  ctx?: PdfBrandContext
): string {
  const isNl = lang === 'nl';
  const parsedTree = chapter.pgn?.trim() ? importPgnToTree(chapter.pgn) : null;
  const mainline = parsedTree ? getMainlineNodes(parsedTree) : [];
  const featuredNode =
    mainline.length > 1
      ? mainline[Math.min(mainline.length - 1, 8)]
      : parsedTree?.nodes[parsedTree.rootId];
  const featuredFen = featuredNode?.fen || INITIAL_FEN;

  const sidePerspectiveLabel =
    chapter.side === 'w'
      ? isNl
        ? 'Wit-perspectief'
        : 'White perspective'
      : isNl
        ? 'Zwart-perspectief'
        : 'Black perspective';

  const sideDisplay = chapter.side === 'w' ? (isNl ? 'Wit' : 'White') : isNl ? 'Zwart' : 'Black';

  // Collect up to 6 key branching tabiyas (nodes with > 1 child) via BFS
  const branchDiagrams: Array<{
    fen: string;
    caption: string;
    replies: string;
    highlightSquares?: string[];
  }> = [];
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
        const turn = node.turnBefore ?? (node.ply % 2 === 1 ? 'w' : 'b');
        const cap =
          id === parsedTree.rootId
            ? isNl
              ? 'Startsplitsing'
              : 'Root Fork'
            : turn === 'w'
              ? `${isNl ? 'Na' : 'After'} ${mNum}. ${node.san}`
              : `${isNl ? 'Na' : 'After'} ${mNum}... ${node.san}`;
        branchDiagrams.push({
          fen: node.fen,
          caption: cap,
          replies: replySans,
          highlightSquares: node.from && node.to ? [node.from, node.to] : undefined,
        });
      }
      for (const cid of node.children) queue.push(cid);
    }
  }

  const totalNodes = parsedTree ? Math.max(0, Object.keys(parsedTree.nodes).length - 1) : 0;
  const firstMoveId = parsedTree?.nodes[parsedTree.rootId]?.children[0];
  const structuredMovesHtml =
    parsedTree && firstMoveId
      ? renderInlineBranchNotationHtml(parsedTree, firstMoveId, 0, '', lang)
      : chapter.pgn?.trim()
        ? escHtml(chapter.pgn)
        : `<div class="empty-state">${isNl ? 'Leeg hoofdstuk — geen zetten vastgelegd.' : 'Empty chapter — no moves recorded.'}</div>`;

  const lineMeta = parsedTree
    ? extractChapterLineSummariesWithMeta(parsedTree, 50)
    : { lines: [], truncated: false, totalLines: 0 };

  const masteryPct =
    srsSummary && srsSummary.totalCards > 0
      ? Math.round((srsSummary.masteredCount / srsSummary.totalCards) * 100)
      : 0;

  const kpiCardsHtml = srsSummary
    ? `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">${isNl ? 'Kleur' : 'Side'}</div>
          <div class="stat-value-sans">${sideDisplay}</div>
          ${chapter.eco ? `<div class="stat-sub mono">ECO ${escHtml(chapter.eco)}</div>` : ''}
        </div>
        <div class="stat-card">
          <div class="stat-label">${isNl ? 'Stellingen (SRS)' : 'SRS Cards'}</div>
          <div class="stat-value">${srsSummary.totalCards}</div>
          <div class="stat-sub mono">${lineMeta.totalLines} ${isNl ? (lineMeta.totalLines === 1 ? 'lijn' : 'lijnen') : lineMeta.totalLines === 1 ? 'line' : 'lines'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${isNl ? 'Beheerst' : 'Mastered'}</div>
          <div class="stat-value">${srsSummary.masteredCount} (${masteryPct}%)</div>
          <div class="stat-sub mono">${totalNodes} ${isNl ? 'halve zetten' : 'plies'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${isNl ? 'Te Herhalen' : 'Due Now'}</div>
          <div class="stat-value">${srsSummary.dueCount}</div>
          <div class="stat-sub mono">${isNl ? 'Teruggevallen' : 'Lapsed'}: ${srsSummary.lapsedCount}</div>
        </div>
      </div>
      ${renderSrsMasteryBarHtml(
        srsSummary.masteredCount,
        srsSummary.dueCount,
        srsSummary.lapsedCount,
        srsSummary.totalCards,
        lang
      )}
    `
    : `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">${isNl ? 'Kleur' : 'Side'}</div>
          <div class="stat-value-sans">${sideDisplay}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">ECO</div>
          <div class="stat-value">${escHtml(chapter.eco || '—')}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${isNl ? 'Lijnen / Posities' : 'Lines / Plies'}</div>
          <div class="stat-value">${lineMeta.totalLines} / ${totalNodes}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${isNl ? 'Splitsingen' : 'Branch Forks'}</div>
          <div class="stat-value">${branchDiagrams.length}</div>
        </div>
      </div>
    `;

  const lineIndexHtml =
    lineMeta.lines.length > 0
      ? `
        <h2>${isNl ? 'Overzicht Repertoirelijnen' : 'Repertoire Line Index'}</h2>
        <table>
          <thead>
            <tr>
              <th class="num">#</th>
              <th>${isNl ? 'Opening / Variantenpad' : 'Opening / Path'}</th>
              <th class="num">${isNl ? 'Halve zetten' : 'Plies'}</th>
              <th>${isNl ? 'Eindeval / Notitie' : 'Leaf Eval / Note'}</th>
            </tr>
          </thead>
          <tbody>
            ${lineMeta.lines
              .map((line) => {
                const leafNode = parsedTree?.nodes[line.leafNodeId];
                const leafEval = extractNodeEval(leafNode);
                const leafExtracted = leafNode ? extractMoveCommentAndNags(leafNode) : null;
                const leafNags = leafExtracted
                  ? renderNagBadgesHtml(leafExtracted.effectiveNags)
                  : '';
                const leafNoteRaw = leafExtracted ? leafExtracted.proseComment : '';
                const leafNote = leafNoteRaw ? truncateAtWordBoundary(leafNoteRaw, 68) : '';

                const evalPart = leafEval.display
                  ? `<span class="eval">${escHtml(leafEval.display)}</span>`
                  : '';
                const notePart = leafNote
                  ? `<span class="comment">${escHtml(leafNote)}</span>`
                  : '';
                const leafCell =
                  [evalPart, leafNags, notePart].filter(Boolean).join(' ') ||
                  '<span class="move-san-muted">—</span>';

                return `<tr>
                  <td class="num mono">${line.lineNumber}</td>
                  <td class="mono">${escHtml(line.lineText)}</td>
                  <td class="num mono">${line.plyCount}</td>
                  <td>${leafCell}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
        ${
          lineMeta.truncated
            ? `<div class="meta">${
                isNl
                  ? `Toont de eerste ${lineMeta.lines.length} van ${lineMeta.totalLines} repertoirelijnen.`
                  : `Showing the first ${lineMeta.lines.length} of ${lineMeta.totalLines} repertoire lines.`
              }</div>`
            : ''
        }
      `
      : '';

  const tabiyaGridHtml =
    branchDiagrams.length > 0
      ? `
        <h2>${isNl ? 'Sleutelsplitsingen &amp; Kritieke Tabiya’s' : 'Key Branching Points &amp; Tabiyas'}</h2>
        <div class="diagram-grid">
          ${branchDiagrams
            .map(
              (b) => `
              <div class="diagram-card">
                <div style="display:flex;justify-content:center;">
                  ${renderMiniBoardSvgHtml(b.fen, 152, {
                    orientation: chapter.side,
                    highlightSquares: b.highlightSquares,
                    showTurnIndicator: true,
                    lang,
                  })}
                </div>
                <div class="diagram-caption">${escHtml(b.caption)}</div>
                <div class="diagram-sub">${isNl ? 'Keuzes' : 'Choices'}: <span class="mono">${escHtml(b.replies)}</span></div>
              </div>
            `
            )
            .join('')}
        </div>
      `
      : '';

  const rootComment = parsedTree ? formatDisplayComment(parsedTree.nodes[parsedTree.rootId]?.comment) : '';
  const combinedNotes = [chapter.notes?.trim(), rootComment].filter(Boolean).join('\n\n');

  const body = `
    ${kpiCardsHtml}

    <div class="header-grid">
      <div>
        ${renderMiniBoardSvgHtml(featuredFen, 200, {
          orientation: chapter.side,
          highlightSquares:
            featuredNode?.from && featuredNode?.to
              ? [featuredNode.from, featuredNode.to]
              : undefined,
          arrows: extractArrowsForNode(featuredNode),
          showTurnIndicator: true,
          lang,
        })}
        <div style="font-size:10px;color:#574F46;margin-top:4px;text-align:center;">
          ${escHtml(sidePerspectiveLabel)}
        </div>
      </div>
      <div style="flex:1">
        <h2 style="margin-top:0;">${isNl ? 'Strategische Notities &amp; Plan' : 'Strategic Notes &amp; Plan'}</h2>
        <div class="notes-box">${
          combinedNotes
            ? escHtml(combinedNotes)
            : `<span class="comment">${isNl ? 'Geen hoofdstuknotities ingevuld.' : 'No chapter notes recorded.'}</span>`
        }</div>
      </div>
    </div>

    ${lineIndexHtml}

    <h2>${isNl ? 'Gestructureerd Variantenwerkboek' : 'Structured Repertoire Variation Tree'}</h2>
    <div class="moves">${structuredMovesHtml}</div>

    ${tabiyaGridHtml}
  `;

  const subtitleParts = [
    sidePerspectiveLabel,
    chapter.eco ? `ECO ${chapter.eco}` : '',
    chapter.folderPath ? chapter.folderPath : '',
  ].filter(Boolean);

  return wrapDossierDocument({
    lang,
    title: chapter.title || (isNl ? 'Repertoire Hoofdstuk' : 'Repertoire Chapter'),
    subtitle: subtitleParts.join(' · '),
    brand: ctx,
    bodyHtml: body,
  });
}
