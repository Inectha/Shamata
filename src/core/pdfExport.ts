import { getBoardPieces, getTurnFromFen } from './chessRules';
import { getMainlineNodes, NAG_BY_CODE } from './gameTree';
import { formatEval } from './gmMetrics';
import type { GameTree, LanguageId, OpponentProfileResponse, RepertoireChapter } from '../types/chess';

function escHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const UNICODE_PIECE: Record<string, string> = {
  w_king: '♔',
  w_queen: '♕',
  w_rook: '♖',
  w_bishop: '♗',
  w_knight: '♘',
  w_pawn: '♙',
  b_king: '♚',
  b_queen: '♛',
  b_rook: '♜',
  b_bishop: '♝',
  b_knight: '♞',
  b_pawn: '♟',
};

export function renderMiniBoardSvgHtml(fen: string, sizePx = 220): string {
  const pieces = getBoardPieces(fen);
  const bySq = new Map(pieces.map((p) => [p.square, `${p.color}_${p.role}`]));
  const sq = sizePx / 8;
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const rects: string[] = [];
  const glyphs: string[] = [];

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const file = col;
      const rank = 7 - row;
      const isLight = (file + rank) % 2 === 1;
      const fill = isLight ? '#EFE8DC' : '#B59B7D';
      const x = col * sq;
      const y = row * sq;
      rects.push(`<rect x="${x}" y="${y}" width="${sq}" height="${sq}" fill="${fill}" />`);
      const key = `${files[file]}${rank + 1}`;
      const pieceKey = bySq.get(key);
      if (pieceKey && UNICODE_PIECE[pieceKey]) {
        const isW = pieceKey.startsWith('w_');
        glyphs.push(
          `<text x="${x + sq / 2}" y="${y + sq * 0.77}" font-size="${sq * 0.76}" text-anchor="middle" fill="${
            isW ? '#FFFFFF' : '#1E1A16'
          }" stroke="${isW ? '#1E1A16' : 'none'}" stroke-width="0.6">${UNICODE_PIECE[pieceKey]}</text>`
        );
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${sizePx} ${sizePx}" style="border:2px solid #8A7356;border-radius:4px;">${rects.join('')}${glyphs.join('')}</svg>`;
}

function wrapDossierDocument(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escHtml(title)}</title>
<style>
  body { font-family: "Segoe UI", Arial, sans-serif; color: #221E1A; background: #FFFDF9; margin: 28px 34px; line-height: 1.5; }
  h1 { font-size: 20px; margin: 0 0 4px 0; color: #1A1612; border-bottom: 2px solid #C99A5B; padding-bottom: 6px; }
  h2 { font-size: 14px; margin: 18px 0 8px 0; color: #6E4F24; text-transform: uppercase; letter-spacing: 0.05em; }
  .meta { font-size: 12px; color: #5C554D; margin-bottom: 14px; }
  .header-grid { display: flex; gap: 22px; align-items: flex-start; margin-bottom: 18px; }
  .stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .stat-card { border: 1px solid #DDD2C3; border-radius: 6px; padding: 8px 10px; background: #FAF6F0; }
  .stat-label { font-size: 10px; color: #756B5E; text-transform: uppercase; }
  .stat-value { font-size: 15px; font-weight: 700; font-family: Consolas, monospace; color: #221E1A; }
  table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-top: 6px; }
  th { text-align: left; border-bottom: 1.5px solid #C99A5B; padding: 6px; color: #5C554D; font-size: 10.5px; text-transform: uppercase; }
  td { border-bottom: 1px solid #ECE4D8; padding: 6px; }
  .vuln { background: #FFF1EF; color: #96261E; font-weight: 600; }
  .moves { font-family: Georgia, serif; font-size: 13px; background: #FAF7F2; border: 1px solid #E5DCCF; border-radius: 6px; padding: 14px 16px; }
  .comment { color: #5B5146; font-style: italic; }
  .eval { font-family: Consolas, monospace; font-size: 10.5px; color: #876331; }
  .footer { margin-top: 22px; font-size: 10px; color: #8A8177; border-top: 1px solid #E6DEC8; padding-top: 8px; }
</style>
</head>
<body>
${bodyHtml}
<div class="footer">Shamata Grandmaster Analysis &amp; Preparation Studio · Generated ${new Date().toISOString().slice(0, 10)}</div>
</body>
</html>`;
}

export function buildGameAnalysisPdfHtml(
  tree: GameTree,
  currentFen: string,
  lang: LanguageId
): string {
  const isNl = lang === 'nl';
  const mainline = getMainlineNodes(tree);
  const title = `${tree.headers.White || 'White'} – ${tree.headers.Black || 'Black'}`;
  const turn = getTurnFromFen(currentFen) === 'w' ? (isNl ? 'Wit aan zet' : 'White to move') : (isNl ? 'Zwart aan zet' : 'Black to move');

  const tokens = mainline.slice(1).map((n) => {
    const num = n.turnBefore === 'w' ? `${n.moveNumber}. ` : '';
    const nags = (n.nags ?? []).map((c) => NAG_BY_CODE[c]?.glyph ?? '').join('');
    const evalStr =
      n.evalCp !== undefined || n.evalMate !== undefined
        ? ` <span class="eval">[${formatEval(n.evalCp ?? null, n.evalMate ?? null)}]</span>`
        : '';
    const comStr = n.comment ? ` <span class="comment">{${escHtml(n.comment)}}</span>` : '';
    return `<strong>${num}${escHtml(n.san)}${escHtml(nags)}</strong>${evalStr}${comStr}`;
  });

  const body = `
    <h1>${escHtml(title)}</h1>
    <div class="meta">${escHtml(tree.headers.Event || 'Study')} · ${escHtml(tree.headers.Date || '')} · ${escHtml(tree.headers.ECO || '')} · ${escHtml(tree.headers.Result || '*')}</div>
    <div class="header-grid">
      <div>${renderMiniBoardSvgHtml(currentFen, 210)}<div style="font-size:10.5px;color:#665D52;margin-top:4px;text-align:center;">${escHtml(turn)}</div></div>
      <div style="flex:1">
        <div class="stat-card" style="margin-bottom:8px;">
          <div class="stat-label">FEN</div>
          <div style="font-family:Consolas,monospace;font-size:10.5px;word-break:break-all;">${escHtml(currentFen)}</div>
        </div>
        ${tree.nodes[tree.rootId]?.comment ? `<div class="comment" style="margin-bottom:8px;">${escHtml(tree.nodes[tree.rootId].comment!)}</div>` : ''}
      </div>
    </div>
    <h2>${isNl ? 'Partijnotatie & Evaluaties' : 'Annotated Game & Evaluations'}</h2>
    <div class="moves">${tokens.join(' ') || (isNl ? 'Geen zetten.' : 'No moves recorded.')}</div>
  `;
  return wrapDossierDocument(title, body);
}

export function buildOpponentScoutingPdfHtml(
  profile: OpponentProfileResponse,
  currentFen: string,
  lang: LanguageId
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
        <td><strong>${e.scorePct}%</strong>${e.isVulnerability ? (isNl ? ' (Kwetsbaar)' : ' (Target)') : ''}</td>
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
    <h1>${escHtml(title)}</h1>
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">${isNl ? 'Partijen' : 'Games'}</div><div class="stat-value">${profile.totalGames}</div></div>
      <div class="stat-card"><div class="stat-label">${isNl ? 'Score' : 'Record'}</div><div class="stat-value">+${profile.wins} =${profile.draws} -${profile.losses}</div></div>
      <div class="stat-card"><div class="stat-label">${isNl ? 'Winst / Verlies' : 'Win / Loss'}</div><div class="stat-value">${profile.winPct}% / ${profile.lossPct}%</div></div>
      <div class="stat-card"><div class="stat-label">Avg Elo</div><div class="stat-value">${profile.avgPlayerElo ?? '—'}</div></div>
    </div>
    <div class="header-grid">
      <div>${renderMiniBoardSvgHtml(currentFen, 190)}</div>
      <div style="flex:1">
        <h2>${isNl ? 'Zetten in Huidige Stelling' : 'Moves Played in Current Position'}</h2>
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
  return wrapDossierDocument(title, body);
}

export function buildRepertoirePdfHtml(chapter: RepertoireChapter, lang: LanguageId): string {
  const isNl = lang === 'nl';
  const body = `
    <h1>${escHtml(chapter.title)}</h1>
    <div class="meta">${isNl ? 'Kleur' : 'Side'}: ${chapter.side === 'w' ? (isNl ? 'Wit' : 'White') : (isNl ? 'Zwart' : 'Black')} · ECO: ${escHtml(chapter.eco || '—')}</div>
    ${chapter.notes ? `<p class="comment">${escHtml(chapter.notes)}</p>` : ''}
    <h2>${isNl ? 'Repertoire-PGN & Zijvarianten' : 'Repertoire PGN & Sidelines'}</h2>
    <div class="moves" style="white-space:pre-wrap;">${escHtml(chapter.pgn)}</div>
  `;
  return wrapDossierDocument(chapter.title, body);
}
