import { getTurnFromFen, INITIAL_FEN, isValidFen } from './chessRules';
import {
  computeMatchStats,
  computeSprtStatus,
  formatContenderDisplayLabel,
  type EngineMatchGameRecord,
  type EngineMatchState,
} from './engineMatch';
import { formatEval } from './gmMetrics';
import { evalToCappedCp, type HorizonBranchResult, type HorizonConfig } from './horizonExplorer';
import { renderLosMeterHtml, renderMiniBoardSvgHtml, renderWdlBarHtml } from './pdfDiagrams';
import {
  escHtml,
  formatDisplayComment,
  wrapDossierDocument,
  type PdfBrandContext,
} from './pdfPrintTheme';
import type { ShdbStyleErrorReport } from './playerDiagnosticReport';
import type {
  LanguageId,
  OpponentEcoStat,
  OpponentProfileResponse,
  PieceColor,
} from '../types/chess';

export interface OpponentScoutingPdfContext extends PdfBrandContext {
  diagnosticReport?: ShdbStyleErrorReport | null;
}

function safeNum(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function safeClean(value: unknown, fallback = '—'): string {
  const cleaned = formatDisplayComment(typeof value === 'string' ? value : String(value ?? ''));
  return cleaned.trim() || fallback;
}

function safeFormatEval(
  scoreCp: number | null | undefined,
  scoreMate: number | null | undefined
): string {
  const validMate =
    typeof scoreMate === 'number' && Number.isFinite(scoreMate) && Math.trunc(scoreMate) !== 0
      ? Math.trunc(scoreMate)
      : null;
  const validCp =
    typeof scoreCp === 'number' && Number.isFinite(scoreCp) ? scoreCp : null;
  if (validMate === null && validCp === null) return '—';
  return formatEval(validCp, validMate);
}

function safeEvalToCappedCp(
  scoreCp: number | null | undefined,
  scoreMate: number | null | undefined,
  cap: number,
  sideToMove: PieceColor
): number {
  const validMate =
    typeof scoreMate === 'number' && Number.isFinite(scoreMate) && Math.trunc(scoreMate) !== 0
      ? Math.trunc(scoreMate)
      : null;
  const validCp =
    typeof scoreCp === 'number' && Number.isFinite(scoreCp) ? scoreCp : null;
  if (validMate === null && validCp === null) return 0;
  const res = evalToCappedCp(validCp, validMate, cap, sideToMove);
  return Number.isFinite(res) ? res : 0;
}

function parseFullmoveFromFen(fen: string): number {
  const parts = String(fen || '').trim().split(/\s+/);
  const parsed = Number.parseInt(parts[5] ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

function formatHorizonPvSan(sanMoves: string[], rootFen: string): string {
  const moves = (sanMoves ?? []).filter((m) => typeof m === 'string' && m.trim().length > 0);
  if (moves.length === 0) return '—';

  let moveNum = parseFullmoveFromFen(rootFen);
  let turn: PieceColor = getTurnFromFen(rootFen);
  const tokens: string[] = [];

  for (let i = 0; i < moves.length; i++) {
    const san = moves[i].trim();
    if (turn === 'w') {
      tokens.push(`${moveNum}. ${san}`);
      turn = 'b';
    } else {
      tokens.push(i === 0 ? `${moveNum}... ${san}` : san);
      turn = 'w';
      moveNum += 1;
    }
  }

  return tokens.join(' ');
}

function formatDurationMs(durationMs: number | null | undefined): string {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) {
    return '—';
  }
  if (durationMs < 1000) {
    return `${Math.round(durationMs)} ms`;
  }
  const totalSec = durationMs / 1000;
  if (totalSec < 60) {
    return `${totalSec.toFixed(1)}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const remSec = Math.round(totalSec % 60);
  return `${mins}m ${String(remSec).padStart(2, '0')}s`;
}

interface ColorSplitSummary {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number | null;
  isPartial: boolean;
}

function deriveOpponentColorSummary(
  color: 'w' | 'b',
  colorGames: number,
  totalGames: number,
  otherColorGames: number,
  overallWins: number,
  overallDraws: number,
  overallLosses: number,
  ecoStats: OpponentEcoStat[]
): ColorSplitSummary {
  if (colorGames <= 0) {
    return { games: 0, wins: 0, draws: 0, losses: 0, scorePct: null, isPartial: false };
  }

  if (colorGames === totalGames && otherColorGames === 0) {
    const decided = overallWins + overallDraws + overallLosses;
    const scorePct =
      decided > 0 ? Math.round(((overallWins + overallDraws * 0.5) / decided) * 1000) / 10 : null;
    return {
      games: colorGames,
      wins: overallWins,
      draws: overallDraws,
      losses: overallLosses,
      scorePct,
      isPartial: false,
    };
  }

  let ecoGames = 0;
  let wins = 0;
  let draws = 0;
  let losses = 0;
  for (const e of ecoStats) {
    if (e.color !== color) continue;
    ecoGames += safeNum(e.games);
    wins += safeNum(e.wins);
    draws += safeNum(e.draws);
    losses += safeNum(e.losses);
  }

  if (ecoGames > 0) {
    const decided = wins + draws + losses;
    const scorePct =
      decided > 0 ? Math.round(((wins + draws * 0.5) / decided) * 1000) / 10 : null;
    return {
      games: colorGames,
      wins,
      draws,
      losses,
      scorePct,
      isPartial: ecoGames !== colorGames,
    };
  }

  return {
    games: colorGames,
    wins: 0,
    draws: 0,
    losses: 0,
    scorePct: null,
    isPartial: true,
  };
}

function renderOpponentColorCardHtml(
  label: string,
  summary: ColorSplitSummary,
  isNl: boolean
): string {
  const unit = isNl ? 'partijen' : 'games';
  const hasRecord = summary.games > 0 && summary.scorePct !== null;
  const scoreDisplay = hasRecord ? `${summary.scorePct!.toFixed(1)}%` : '—';
  const recordLine =
    summary.games === 0
      ? `0 ${unit}`
      : hasRecord
        ? `${summary.games} ${unit} · +${summary.wins} =${summary.draws} -${summary.losses}${summary.isPartial ? ' (ECO)' : ''}`
        : `${summary.games} ${unit}`;

  return `
    <div class="stat-card">
      <div class="stat-label">${escHtml(label)}</div>
      <div class="stat-value">${escHtml(scoreDisplay)}</div>
      <div class="stat-sub mono">${escHtml(recordLine)}</div>
    </div>
  `;
}

/**
 * E2 — Opponent Scouting PDF Dossier.
 */
export function buildOpponentScoutingPdfHtml(
  profile: OpponentProfileResponse,
  currentFen: string,
  lang: LanguageId,
  ctx?: OpponentScoutingPdfContext
): string {
  const isNl = lang === 'nl';
  const playerName = safeClean(
    profile?.playerName,
    isNl ? 'Onbekende speler' : 'Unknown Player'
  );
  const title = isNl
    ? `Tegenstander Scouting Dossier: ${playerName}`
    : `Opponent Scouting Dossier: ${playerName}`;
  const subtitle = isNl
    ? 'Database Repertoire & Voorbereidingsrapport'
    : 'Database Repertoire & Preparation Brief';

  const totalGames = safeNum(profile?.totalGames);
  const asWhiteGames = safeNum(profile?.asWhiteGames);
  const asBlackGames = safeNum(profile?.asBlackGames);
  const wins = safeNum(profile?.wins);
  const draws = safeNum(profile?.draws);
  const losses = safeNum(profile?.losses);
  const winPct = safeNum(profile?.winPct);
  const drawPct = safeNum(profile?.drawPct);
  const lossPct = safeNum(profile?.lossPct);
  const decided = wins + draws + losses;
  const overallScorePct =
    decided > 0 ? Math.round(((wins + draws * 0.5) / decided) * 1000) / 10 : 0;

  const avgPlayerElo =
    typeof profile?.avgPlayerElo === 'number' && Number.isFinite(profile.avgPlayerElo)
      ? Math.round(profile.avgPlayerElo)
      : null;
  const avgOppElo =
    typeof profile?.avgOpponentElo === 'number' && Number.isFinite(profile.avgOpponentElo)
      ? Math.round(profile.avgOpponentElo)
      : null;

  const ecoStats = Array.isArray(profile?.ecoStats) ? profile.ecoStats : [];
  const positionMoves = Array.isArray(profile?.positionMoves) ? profile.positionMoves : [];
  const recentGames = Array.isArray(profile?.recentGames)
    ? profile.recentGames.slice(0, 12)
    : [];

  const whiteSummary = deriveOpponentColorSummary(
    'w',
    asWhiteGames,
    totalGames,
    asBlackGames,
    wins,
    draws,
    losses,
    ecoStats
  );
  const blackSummary = deriveOpponentColorSummary(
    'b',
    asBlackGames,
    totalGames,
    asWhiteGames,
    wins,
    draws,
    losses,
    ecoStats
  );

  const vulnerabilities = ecoStats.filter((e) => Boolean(e.isVulnerability));
  const topOpenings = ecoStats.slice(0, 3);
  const sortedPositionMoves = [...positionMoves].sort(
    (a, b) => safeNum(b.games) - safeNum(a.games) || safeNum(b.scorePct) - safeNum(a.scorePct)
  );

  // Executive Scouting Brief
  let briefBodyHtml = '';
  if (totalGames === 0) {
    briefBodyHtml = escHtml(
      isNl
        ? `Er zijn geen databasepartijen gevonden voor ${playerName}. Indexeer extra PGN-partijen of verruim het kleurfilter om een openingsprofiel op te bouwen.`
        : `No database games were found for ${playerName}. Index additional PGN collections or widen the color filter to build an opening profile.`
    );
  } else {
    const whitePhrase =
      whiteSummary.games > 0
        ? whiteSummary.scorePct !== null
          ? isNl
            ? `${whiteSummary.games} als Wit (${whiteSummary.scorePct.toFixed(1)}%)`
            : `${whiteSummary.games} as White (${whiteSummary.scorePct.toFixed(1)}%)`
          : isNl
            ? `${whiteSummary.games} als Wit`
            : `${whiteSummary.games} as White`
        : isNl
          ? '0 als Wit'
          : '0 as White';

    const blackPhrase =
      blackSummary.games > 0
        ? blackSummary.scorePct !== null
          ? isNl
            ? `${blackSummary.games} als Zwart (${blackSummary.scorePct.toFixed(1)}%)`
            : `${blackSummary.games} as Black (${blackSummary.scorePct.toFixed(1)}%)`
          : isNl
            ? `${blackSummary.games} als Zwart`
            : `${blackSummary.games} as Black`
        : isNl
          ? '0 als Zwart'
          : '0 as Black';

    const topOpeningsClause =
      topOpenings.length > 0
        ? isNl
          ? ` Meest gespeelde lijnen: ${topOpenings
              .map(
                (o) =>
                  `${safeClean(o.eco)} ${safeClean(o.opening)} (${o.color === 'w' ? 'Wit' : 'Zwart'}, ${safeNum(o.games)}p, ${safeNum(o.scorePct)}%)`
              )
              .join('; ')}.`
          : ` Most played lines: ${topOpenings
              .map(
                (o) =>
                  `${safeClean(o.eco)} ${safeClean(o.opening)} (${o.color === 'w' ? 'White' : 'Black'}, ${safeNum(o.games)}g, ${safeNum(o.scorePct)}%)`
              )
              .join('; ')}.`
        : '';

    const vulnClause =
      vulnerabilities.length > 0
        ? isNl
          ? ` Primaire doelwitten (<= 42%): ${vulnerabilities
              .slice(0, 3)
              .map(
                (v) =>
                  `${v.color === 'w' ? 'Wit' : 'Zwart'} ${safeClean(v.eco)} ${safeClean(v.opening)} (${safeNum(v.scorePct)}% uit ${safeNum(v.games)}p)`
              )
              .join('; ')}.`
          : ` Primary target vulnerabilities (<= 42%): ${vulnerabilities
              .slice(0, 3)
              .map(
                (v) =>
                  `${v.color === 'w' ? 'White' : 'Black'} ${safeClean(v.eco)} ${safeClean(v.opening)} (${safeNum(v.scorePct)}% in ${safeNum(v.games)}g)`
              )
              .join('; ')}.`
        : isNl
          ? ' Geen structurele openingszwaktes (<= 42% bij >= 2 partijen) gedetecteerd.'
          : ' No recurring opening vulnerabilities (<= 42% across >= 2 games) detected.';

    briefBodyHtml = escHtml(
      isNl
        ? `Steekproef van ${totalGames} partijen voor ${playerName} (${whitePhrase}; ${blackPhrase}), totaalscore +${wins} =${draws} -${losses} (${overallScorePct.toFixed(1)}%).${topOpeningsClause}${vulnClause}`
        : `Sample covers ${totalGames} games for ${playerName} (${whitePhrase}; ${blackPhrase}), overall record +${wins} =${draws} -${losses} (${overallScorePct.toFixed(1)}%).${topOpeningsClause}${vulnClause}`
    );
  }

  const wdlColLabel = isNl ? 'W / R / V' : 'W / D / L';
  const safeFen = isValidFen(currentFen) ? currentFen : INITIAL_FEN;

  const posRowsHtml = sortedPositionMoves
    .map(
      (m) => `<tr>
        <td class="mono" style="font-weight:700;">${escHtml(safeClean(m.san))}</td>
        <td class="num tabular">${safeNum(m.games)}</td>
        <td class="mono">+${safeNum(m.wins)} =${safeNum(m.draws)} -${safeNum(m.losses)}</td>
        <td class="num tabular"><strong>${safeNum(m.scorePct)}%</strong></td>
      </tr>`
    )
    .join('');

  const ecoRowsHtml = ecoStats
    .map(
      (e) => `<tr class="${e.isVulnerability ? 'vuln' : ''}">
        <td>${e.color === 'w' ? (isNl ? 'Wit' : 'White') : isNl ? 'Zwart' : 'Black'}</td>
        <td class="mono">${escHtml(safeClean(e.eco))}</td>
        <td>${escHtml(safeClean(e.opening))}</td>
        <td class="num tabular">${safeNum(e.games)}</td>
        <td class="mono">+${safeNum(e.wins)} =${safeNum(e.draws)} -${safeNum(e.losses)}</td>
        <td class="num tabular"><strong>${safeNum(e.scorePct)}%</strong></td>
        <td>${
          e.isVulnerability
            ? `<span class="pill pill-target">${isNl ? 'DOELWIT' : 'TARGET'}</span>`
            : '<span class="meta">—</span>'
        }</td>
      </tr>`
    )
    .join('');

  const recentRowsHtml = recentGames
    .map((g, idx) => {
      const whiteDisp = g.whiteElo
        ? `${safeClean(g.white)} (${safeClean(g.whiteElo)})`
        : safeClean(g.white);
      const blackDisp = g.blackElo
        ? `${safeClean(g.black)} (${safeClean(g.blackElo)})`
        : safeClean(g.black);
      return `<tr>
        <td class="num tabular">${idx + 1}</td>
        <td><strong>${escHtml(whiteDisp)}</strong></td>
        <td><strong>${escHtml(blackDisp)}</strong></td>
        <td class="mono" style="font-weight:700;">${escHtml(safeClean(g.result, '*'))}</td>
        <td class="mono">${escHtml(safeClean(g.eco))}</td>
        <td>${escHtml(safeClean(g.event))}</td>
        <td class="mono">${escHtml(safeClean(g.date))}</td>
      </tr>`;
    })
    .join('');

    const diagnosticSectionHtml =
      ctx?.diagnosticReport && ctx.diagnosticReport.dimensions.length > 0
        ? `
      <h2>${isNl ? 'Stijl- &amp; Foutenrapport (SHDB v3)' : 'Style &amp; Error Report (SHDB v3)'}</h2>
      <table>
        <thead>
          <tr>
            <th>${isNl ? 'Dimensie' : 'Dimension'}</th>
            <th class="num">${isNl ? 'Waarde' : 'Value'}</th>
            <th class="num">95% CI / IQR</th>
            <th class="num">Peer</th>
            <th class="num">n / min</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${ctx.diagnosticReport.dimensions
            .map((d) => {
              const ciStr =
                d.ciLower !== null && d.ciUpper !== null
                  ? `${Math.round(d.ciLower)}–${Math.round(d.ciUpper)}%`
                  : '—';
              const valStr = d.shrunkValue !== null ? `${Math.round(d.shrunkValue)}%` : '—';
              const tierLabel =
                d.confidenceTier === 'reliable'
                  ? isNl
                    ? 'Betrouwbaar'
                    : 'Reliable'
                  : d.confidenceTier === 'indicative'
                    ? isNl
                      ? 'Indicatief'
                      : 'Indicative'
                    : isNl
                      ? 'Onvoldoende'
                      : 'Insufficient';
              return `<tr>
                <td><strong>${escHtml(d.id)}</strong></td>
                <td class="num mono">${valStr}</td>
                <td class="num mono">${ciStr}</td>
                <td class="num mono">${d.peerBenchmark}%</td>
                <td class="num mono">${d.sampleSize} / ${d.minSampleSize}</td>
                <td>${tierLabel}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>
    `
        : '';

    const body = `
    <style>
      .scouting-compact .callout-box { padding: 6px 10px; margin-bottom: 8px; }
      .scouting-compact .callout-editorial { font-size: 11.2px; line-height: 1.4; }
      .scouting-compact .stats-grid,
      .scouting-compact .split-grid,
      .scouting-compact .proportion-card { margin-bottom: 8px; }
      .scouting-compact .stat-card { padding: 5px 8px; }
      .scouting-compact .proportion-card { padding: 6px 9px; }
      .scouting-compact .header-grid { gap: 12px; margin-bottom: 8px; }
      .scouting-compact h2 { margin: 9px 0 5px 0; }
      .scouting-compact table { margin-top: 2px; margin-bottom: 6px; font-size: 10px; }
      .scouting-compact th { padding: 4px 5px; }
      .scouting-compact td { padding: 3.5px 5px; }
    </style>
    <div class="compact-dossier scouting-compact">
    <div class="callout-box ${vulnerabilities.length > 0 ? 'callout-warn' : ''}">
      <div class="callout-title">${isNl ? 'Samenvatting Voorbereiding' : 'Executive Scouting Brief'}</div>
      <div class="callout-body callout-editorial">${briefBodyHtml}</div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Partijen' : 'Games'}</div>
        <div class="stat-value">${totalGames}</div>
        <div class="stat-sub">${isNl ? `Wit ${asWhiteGames} · Zwart ${asBlackGames}` : `White ${asWhiteGames} · Black ${asBlackGames}`}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Score' : 'Record'}</div>
        <div class="stat-value">+${wins} =${draws} -${losses}</div>
        <div class="stat-sub tabular">${overallScorePct.toFixed(1)}%</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${wdlColLabel}</div>
        <div class="stat-value">${winPct}% / ${drawPct}% / ${lossPct}%</div>
        <div class="stat-sub">${isNl ? 'Winst / Remise / Verlies' : 'Win / Draw / Loss'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Gem. Elo' : 'Avg Elo'}</div>
        <div class="stat-value">${avgPlayerElo ?? '—'}</div>
        <div class="stat-sub">${isNl ? `Gem. tegenst.: ${avgOppElo ?? '—'}` : `Avg opp: ${avgOppElo ?? '—'}`}</div>
      </div>
    </div>

    ${renderWdlBarHtml(winPct, drawPct, lossPct, lang)}

    <div class="split-grid">
      ${renderOpponentColorCardHtml(isNl ? 'Als Wit' : 'As White', whiteSummary, isNl)}
      ${renderOpponentColorCardHtml(isNl ? 'Als Zwart' : 'As Black', blackSummary, isNl)}
    </div>

    <div class="header-grid">
      <div>
        ${renderMiniBoardSvgHtml(safeFen, 172, { showTurnIndicator: true, lang })}
      </div>
      <div style="flex:1">
        <h2 style="margin-top:0;">${isNl ? 'Zetten in Huidige Stelling' : 'Moves Played in Current Position'}</h2>
        <div class="stat-card" style="margin-bottom:8px;">
          <div class="stat-label">FEN</div>
          <div class="fen-box">${escHtml(safeClean(currentFen))}</div>
        </div>
        ${
          posRowsHtml
            ? `<table>
                <thead>
                  <tr>
                    <th>${isNl ? 'Zet' : 'Move'}</th>
                    <th class="num">N</th>
                    <th>${wdlColLabel}</th>
                    <th class="num">Score %</th>
                  </tr>
                </thead>
                <tbody>${posRowsHtml}</tbody>
              </table>`
            : `<div class="empty-state">${escHtml(
                isNl
                  ? 'Geen partijen in deze exacte stelling gevonden.'
                  : 'No games found in this exact position.'
              )}</div>`
        }
      </div>
    </div>

    <h2>${isNl ? 'ECO-Openingsrepertoire & Doelwitten' : 'ECO Opening Repertoire & Targets'}</h2>
    ${
      ecoRowsHtml
        ? `<table>
            <thead>
              <tr>
                <th>${isNl ? 'Kleur' : 'Color'}</th>
                <th>ECO</th>
                <th>Opening</th>
                <th class="num">N</th>
                <th>${wdlColLabel}</th>
                <th class="num">Score %</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${ecoRowsHtml}</tbody>
          </table>`
        : `<div class="empty-state">${escHtml(
            isNl
              ? 'Geen ECO-openingsstatistieken beschikbaar in deze selectie.'
              : 'No ECO opening statistics available for this selection.'
          )}</div>`
    }

    ${diagnosticSectionHtml}
    <h2>${isNl ? 'Recente Referentiepartijen' : 'Recent Reference Games'}</h2>
    ${
      recentRowsHtml
        ? `<table>
            <thead>
              <tr>
                <th class="num">#</th>
                <th>${isNl ? 'Wit (Elo)' : 'White (Elo)'}</th>
                <th>${isNl ? 'Zwart (Elo)' : 'Black (Elo)'}</th>
                <th>${isNl ? 'Uitslag' : 'Result'}</th>
                <th>ECO</th>
                <th>${isNl ? 'Toernooi' : 'Event'}</th>
                <th>${isNl ? 'Datum' : 'Date'}</th>
              </tr>
            </thead>
            <tbody>${recentRowsHtml}</tbody>
          </table>`
        : `<div class="empty-state">${escHtml(
            isNl
              ? 'Geen recente referentiepartijen beschikbaar voor deze speler.'
              : 'No recent reference games available for this player.'
          )}</div>`
    }
    </div>
  `;

  return wrapDossierDocument({
    title,
    bodyHtml: body,
    lang,
    subtitle: ctx?.subtitle ?? subtitle,
    brand: ctx,
  });
}

function formatConsensusModeLabel(
  mode: HorizonConfig['consensusMode'],
  isNl: boolean
): string {
  switch (mode) {
    case 'conservative':
      return isNl ? 'Voorzichtig (Minimax)' : 'Conservative';
    case 'primary':
      return isNl ? 'Primaire engine' : 'Primary Engine';
    case 'average':
    default:
      return isNl ? 'Gemiddeld' : 'Average';
  }
}

function renderHorizonBranchPills(branch: HorizonBranchResult): string {
  const pills: string[] = [];
  if (branch.tag === 'forced') {
    pills.push('<span class="pill pill-forced">FORCED</span>');
  } else if (branch.tag === 'interesting') {
    pills.push('<span class="pill pill-interesting">INTERESTING</span>');
  } else if (branch.tag === 'forbidden') {
    pills.push('<span class="pill pill-forbidden">FORBIDDEN</span>');
  }
  if (safeNum(branch.swingCp) <= -110) {
    pills.push('<span class="pill pill-trap">TRAP</span>');
  }
  return pills.join(' ');
}

function extractLastMoveSquares(uciList: string[] | undefined): string[] | undefined {
  if (!uciList || uciList.length === 0) return undefined;
  const last = uciList[uciList.length - 1];
  if (typeof last !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(last.trim())) {
    return undefined;
  }
  const clean = last.trim().toLowerCase();
  return [clean.slice(0, 2), clean.slice(2, 4)];
}

/**
 * E4 — Horizon Minimax Analytical PDF Dossier.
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
  const safeRootFen = isValidFen(rootFen) ? rootFen : INITIAL_FEN;
  const rootTurn = getTurnFromFen(safeRootFen);

  const title = isNl
    ? 'Horizon Minimax Analyse-Dossier'
    : 'Horizon Minimax Analytical Dossier';
  const subtitle = isNl
    ? 'Wortelstelling & Meer-Ply Minimax-Boom'
    : 'Root Position & Multi-Ply Minimax Tree';

  const turnLabel =
    rootTurn === 'w'
      ? isNl
        ? 'Wit aan zet'
        : 'White to move'
      : isNl
        ? 'Zwart aan zet'
        : 'Black to move';

  const safeBranches = Array.isArray(branches) ? branches : [];
  const treeDepth =
    typeof config?.treeDepth === 'number' && Number.isFinite(config.treeDepth)
      ? Math.max(1, Math.round(config.treeDepth))
      : 3;
  const topCandidates =
    typeof config?.topCandidates === 'number' && Number.isFinite(config.topCandidates)
      ? Math.max(1, Math.round(config.topCandidates))
      : safeBranches.length;
  const movetimeMs =
    typeof config?.movetimeMs === 'number' && Number.isFinite(config.movetimeMs)
      ? Math.max(0, Math.round(config.movetimeMs))
      : 0;
  const bestBranch =
    safeBranches.find((b) => b.tag !== 'forbidden') ?? safeBranches[0] ?? null;

  // 1-Ply vs Best Horizon Delta Callout
  let deltaCalloutHtml = '';
  if (bestBranch) {
    const directStr = safeFormatEval(bestBranch.directCp, bestBranch.directMate);
    const minimaxStr = safeFormatEval(bestBranch.minimaxCp, bestBranch.minimaxMate);
    const directCapped = safeEvalToCappedCp(
      bestBranch.directCp,
      bestBranch.directMate,
      1500,
      rootTurn
    );
    const minimaxCapped = safeEvalToCappedCp(
      bestBranch.minimaxCp,
      bestBranch.minimaxMate,
      1500,
      rootTurn
    );
    const computedSwingCp = Number.isFinite(bestBranch.swingCp)
      ? bestBranch.swingCp
      : rootTurn === 'w'
        ? minimaxCapped - directCapped
        : directCapped - minimaxCapped;
    const safeSwingCp = Number.isFinite(computedSwingCp) ? computedSwingCp : 0;
    const swingStr = `${safeSwingCp >= 0 ? '+' : ''}${(safeSwingCp / 100).toFixed(2)}`;
    const calloutTone =
      safeSwingCp <= -110
        ? 'callout-danger'
        : safeSwingCp >= 75
          ? 'callout-success'
          : '';
    const interpretation =
      safeSwingCp <= -110
        ? isNl
          ? 'Opgepast: diepe horizon-verkenning ontdekt tactische tegenkansen of een valstrik.'
          : 'Caution: deeper horizon search uncovers tactical counterplay or a hidden trap.'
        : safeSwingCp >= 75
          ? isNl
            ? 'Sterkere minimax-bevestiging na diepere variantenberekening.'
            : 'Stronger minimax confirmation after deeper branch verification.'
          : isNl
            ? 'Stabiele evaluatie tussen 1-ply en de minimax-horizon.'
            : 'Stable evaluation between 1-ply search and the minimax horizon.';

    deltaCalloutHtml = `
      <div class="callout-box ${calloutTone}">
        <div class="callout-title">${isNl ? '1-Ply vs. Horizon-verschil' : '1-Ply vs. Horizon Delta'}</div>
        <div class="callout-body">
          <strong>${escHtml(safeClean(bestBranch.candidateSan))}</strong>:
          <span class="mono">1-Ply ${escHtml(directStr)} → Horizon (${treeDepth}p) ${escHtml(minimaxStr)}</span>
          (<span class="mono">Swing: ${escHtml(swingStr)}</span>) — ${escHtml(interpretation)}
        </div>
      </div>
    `;
  }

  const rowsHtml = safeBranches
    .map((b, idx) => {
      const immediateStr = safeFormatEval(b.directCp, b.directMate);
      const horizonStr = safeFormatEval(b.minimaxCp, b.minimaxMate);
      const swingCp = safeNum(b.swingCp);
      const swingStr = `${swingCp >= 0 ? '+' : ''}${(swingCp / 100).toFixed(2)}`;
      const isTrap = swingCp <= -110;
      const pillsHtml = renderHorizonBranchPills(b);
      const pvText = formatHorizonPvSan(b.principalLineSan, safeRootFen);
      const cleanNote = formatDisplayComment(b.note ?? '');

      const engineBreakdownHtml =
        Array.isArray(b.engineScores) && b.engineScores.length >= 2
          ? `<div style="margin-top:4px;display:flex;flex-wrap:wrap;gap:6px;font-size:9px;color:#574F46;">
              ${b.engineScores
                .map((es) => {
                  const swatch = /^#[0-9a-fA-F]{3,8}$/.test(String(es.color ?? '').trim())
                    ? es.color.trim()
                    : '#9C6F34';
                  const scoreStr = safeFormatEval(es.scoreCp, es.scoreMate);
                  return `<span class="legend-item"><span class="legend-swatch" style="background:${swatch};"></span><span>${escHtml(safeClean(es.engineName))}:</span> <strong class="mono">${escHtml(scoreStr)}</strong></span>`;
                })
                .join('')}
            </div>`
          : '';

      return `<tr class="${isTrap || b.tag === 'forbidden' ? 'vuln' : ''}">
        <td class="num tabular">${idx + 1}</td>
        <td class="mono" style="font-weight:700;">${escHtml(safeClean(b.candidateSan))}</td>
        <td class="mono">${escHtml(immediateStr)}</td>
        <td class="mono" style="font-weight:700;">${escHtml(horizonStr)}</td>
        <td class="mono">${escHtml(swingStr)}</td>
        <td>
          ${pillsHtml ? `<div style="margin-bottom:2px;">${pillsHtml}</div>` : ''}
          <div class="mono" style="font-size:10px;">${escHtml(pvText)}</div>
          ${cleanNote ? `<div class="comment" style="margin-top:2px;">${escHtml(cleanNote)}</div>` : ''}
          ${engineBreakdownHtml}
        </td>
      </tr>`;
    })
    .join('');

  const leafCardsHtml = safeBranches
    .slice(0, 3)
    .map((b) => {
      const leafFen = isValidFen(b.endFen) ? b.endFen : safeRootFen;
      const pvText = formatHorizonPvSan(b.principalLineSan, safeRootFen);
      const lastHighlights = extractLastMoveSquares(b.principalLineUci);
      return `
      <div class="diagram-card">
        <div style="display:flex;justify-content:center;">
          ${renderMiniBoardSvgHtml(leafFen, 152, {
            orientation: rootTurn,
            highlightSquares: lastHighlights,
          })}
        </div>
        <div class="diagram-caption">${escHtml(safeClean(b.candidateSan))} → ${escHtml(safeFormatEval(b.minimaxCp, b.minimaxMate))}</div>
        <div class="diagram-sub mono">${escHtml(pvText)}</div>
      </div>
    `;
    })
    .join('');

  const enginesLabel =
    Array.isArray(engineNames) && engineNames.length > 0
      ? engineNames.map((n) => safeClean(n)).join(', ')
      : isNl
        ? 'Lokale UCI'
        : 'Local UCI';

  const body = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Boomdiepte' : 'Tree Depth'}</div>
        <div class="stat-value">${treeDepth} ply</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Kandidaten' : 'Candidates'}</div>
        <div class="stat-value">${safeBranches.length} (top ${topCandidates})</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Denktijd / knoop' : 'Node Time'}</div>
        <div class="stat-value">${movetimeMs} ms</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Beste Horizon-zet' : 'Best Horizon Move'}</div>
        <div class="stat-value">${bestBranch ? `${escHtml(safeClean(bestBranch.candidateSan))} (${escHtml(safeFormatEval(bestBranch.minimaxCp, bestBranch.minimaxMate))})` : '—'}</div>
      </div>
    </div>

    <div class="header-grid">
      <div>
        ${renderMiniBoardSvgHtml(safeRootFen, 195, {
          orientation: rootTurn,
          showTurnIndicator: true,
          lang,
        })}
      </div>
      <div style="flex:1">
        <div class="stat-card" style="margin-bottom:8px;">
          <div class="stat-label">${isNl ? 'Wortelstelling (FEN)' : 'Root Position (FEN)'}</div>
          <div class="fen-box">${escHtml(rootFen)}</div>
          <div class="stat-sub">${escHtml(turnLabel)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${isNl ? 'Engines & Consensus' : 'Engines & Consensus'}</div>
          <div class="stat-value-sans">${escHtml(enginesLabel)}</div>
          <div class="stat-sub">${isNl ? 'Modus' : 'Mode'}: <strong>${escHtml(formatConsensusModeLabel(config.consensusMode, isNl))}</strong></div>
        </div>
      </div>
    </div>

    ${deltaCalloutHtml}

    <h2>${isNl ? 'Minimax Kandidaatvergelijking' : 'Minimax Candidate Comparison'}</h2>
    ${
      rowsHtml
        ? `<table>
            <thead>
              <tr>
                <th class="num">#</th>
                <th>${isNl ? 'Zet' : 'Move'}</th>
                <th>1-Ply</th>
                <th>Horizon (${treeDepth}p)</th>
                <th>Swing</th>
                <th>${isNl ? 'Hoofdvariant &amp; Notities' : 'Principal Variation &amp; Notes'}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>`
        : `<div class="empty-state">${escHtml(
            isNl
              ? 'Geen Horizon-kandidaten berekend voor deze stelling.'
              : 'No Horizon candidate branches evaluated for this position.'
          )}</div>`
    }

    ${
      leafCardsHtml
        ? `<h2>${isNl ? 'Horizon Eindstellingen (Top-3)' : 'Horizon Leaf Positions (Top 3)'}</h2><div class="diagram-grid">${leafCardsHtml}</div>`
        : ''
    }
  `;

  return wrapDossierDocument({
    title,
    bodyHtml: body,
    lang,
    subtitle: ctx?.subtitle ?? subtitle,
    brand: ctx,
  });
}

interface MatchColorStats {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  scorePct: number | null;
}

function computeContenderColorSplit(
  games: EngineMatchGameRecord[],
  contender: 'A' | 'B',
  color: 'w' | 'b'
): MatchColorStats {
  let count = 0;
  let wins = 0;
  let draws = 0;
  let losses = 0;

  for (const g of games) {
    const playedWhite = g.whiteContender === contender;
    if ((color === 'w' && !playedWhite) || (color === 'b' && playedWhite)) {
      continue;
    }
    count += 1;
    if (g.winnerContender === 'draw') {
      draws += 1;
    } else if (g.winnerContender === contender) {
      wins += 1;
    } else {
      losses += 1;
    }
  }

  const points = wins + draws * 0.5;
  const scorePct = count > 0 ? Math.round((points / count) * 1000) / 10 : null;
  return { games: count, wins, draws, losses, points, scorePct };
}

function formatOpeningModeLabel(config: EngineMatchState['config'], isNl: boolean): string {
  const bookPlies =
    typeof config?.bookDepthPlies === 'number' && Number.isFinite(config.bookDepthPlies)
      ? Math.max(0, Math.round(config.bookDepthPlies))
      : 0;
  switch (config.openingMode) {
    case 'book':
      return isNl
        ? `Polyglot-boek (${bookPlies} halve zetten)`
        : `Polyglot Book (${bookPlies} plies)`;
    case 'current':
      return isNl ? 'Huidige stelling' : 'Current position';
    case 'startpos':
    default:
      return isNl ? 'Startstelling' : 'Startpos';
  }
}

/**
 * E5 — Engine Match Report PDF.
 */
export function buildEngineMatchPdfHtml(
  state: EngineMatchState,
  lang: LanguageId,
  ctx?: PdfBrandContext
): string {
  const isNl = lang === 'nl';
  const games = Array.isArray(state.games) ? state.games : [];
  const stats = computeMatchStats(games);
  const labelA = formatContenderDisplayLabel(state.config.contenderA);
  const labelB = formatContenderDisplayLabel(state.config.contenderB);
  const title = `Engine Match: ${labelA} vs ${labelB}`;
  const subtitle = isNl ? 'Shamata Engine-matchrapport' : 'Shamata Engine Match Report';

  const totalGamesDisplay =
    typeof state.config?.totalGames === 'number' && Number.isFinite(state.config.totalGames)
      ? String(Math.max(0, Math.round(state.config.totalGames)))
      : '—';

  const eloDiffValid = typeof stats.eloDiffA === 'number' && Number.isFinite(stats.eloDiffA);
  const eloMarginValid =
    typeof stats.eloErrorMargin === 'number' && Number.isFinite(stats.eloErrorMargin);
  const losValid = typeof stats.losPctA === 'number' && Number.isFinite(stats.losPctA);

  const eloStr = eloDiffValid
    ? `${stats.eloDiffA! >= 0 ? `+${stats.eloDiffA}` : stats.eloDiffA}${eloMarginValid ? ` ±${stats.eloErrorMargin}` : ''} Elo`
    : '—';

  const clockInit =
    typeof state.config.clockInitialSec === 'number' && Number.isFinite(state.config.clockInitialSec)
      ? state.config.clockInitialSec
      : 0;
  const clockInc =
    typeof state.config.clockIncrementSec === 'number' && Number.isFinite(state.config.clockIncrementSec)
      ? state.config.clockIncrementSec
      : 0;
  const moveTime =
    typeof state.config.movetimeMs === 'number' && Number.isFinite(state.config.movetimeMs)
      ? state.config.movetimeMs
      : 0;
  const sharedThreads =
    typeof state.config.sharedThreads === 'number' && Number.isFinite(state.config.sharedThreads)
      ? Math.max(1, Math.round(state.config.sharedThreads))
      : 1;
  const sharedHashMb =
    typeof state.config.sharedHashMb === 'number' && Number.isFinite(state.config.sharedHashMb)
      ? Math.max(1, Math.round(state.config.sharedHashMb))
      : 16;

  const timeDesc =
    state.config.timeMode === 'clock'
      ? `${clockInit}s + ${clockInc}s`
      : `${moveTime} ${isNl ? 'ms/zet' : 'ms/move'}`;

  const hardwareDesc = state.config.equalizeHardware
    ? `${sharedThreads} ${sharedThreads === 1 ? 'Thread' : 'Threads'}, ${sharedHashMb} MB Hash`
    : isNl
      ? 'Engine-eigen hardware'
      : 'Engine-native hardware';

  const openingDesc = formatOpeningModeLabel(state.config, isNl);
  const pairingDesc = state.config.swapColors
    ? isNl
      ? 'Kleurwissel (gepaard)'
      : 'Paired color-swap'
    : isNl
      ? 'Vaste kleuren'
      : 'Fixed colors';

  const wdlColLabel = isNl ? 'W / R / V (A)' : 'W / D / L (A)';
  const winPctA =
    stats.completedGames > 0 ? (stats.winsA / stats.completedGames) * 100 : 0;
  const drawPctA =
    stats.completedGames > 0 ? (stats.draws / stats.completedGames) * 100 : 0;
  const lossPctA =
    stats.completedGames > 0 ? (stats.winsB / stats.completedGames) * 100 : 0;

  // Executive Match Verdict
  let verdictHtml = '';
  if (stats.completedGames === 0) {
    verdictHtml = escHtml(
      isNl
        ? `Match tussen ${labelA} en ${labelB} is ingesteld op ${totalGamesDisplay} partijen (${timeDesc}, ${openingDesc}). Er zijn nog geen voltooide partijen geregistreerd.`
        : `Match between ${labelA} and ${labelB} is configured for ${totalGamesDisplay} games (${timeDesc}, ${openingDesc}). No completed games have been recorded yet.`
    );
  } else {
    const leadSummary =
      stats.pointsA > stats.pointsB
        ? isNl
          ? `${labelA} leidt met ${stats.pointsA}–${stats.pointsB} (${stats.scorePctA.toFixed(1)}%)`
          : `${labelA} leads ${stats.pointsA}–${stats.pointsB} (${stats.scorePctA.toFixed(1)}%)`
        : stats.pointsB > stats.pointsA
          ? isNl
            ? `${labelB} leidt met ${stats.pointsB}–${stats.pointsA}`
            : `${labelB} leads ${stats.pointsB}–${stats.pointsA}`
          : isNl
            ? `Gelijke stand ${stats.pointsA}–${stats.pointsB} (50.0%)`
            : `Tied score ${stats.pointsA}–${stats.pointsB} (50.0%)`;

    const losPhrase = losValid ? ` · LOS ${stats.losPctA!.toFixed(1)}%` : '';
    verdictHtml = escHtml(
      isNl
        ? `${leadSummary} na ${stats.completedGames}/${totalGamesDisplay} partijen (+${stats.winsA} =${stats.draws} -${stats.winsB}, ΔElo ${eloStr}${losPhrase}).`
        : `${leadSummary} after ${stats.completedGames}/${totalGamesDisplay} games (+${stats.winsA} =${stats.draws} -${stats.winsB}, ΔElo ${eloStr}${losPhrase}).`
    );
  }

  // SPRT Section
  let sprtHtml = '';
  if (state.config.sprt?.enabled) {
    const sprtCfg = state.config.sprt;
    const isPaired = Boolean(state.config.swapColors);
    const elo0Valid = typeof sprtCfg.elo0 === 'number' && Number.isFinite(sprtCfg.elo0);
    const elo1Valid = typeof sprtCfg.elo1 === 'number' && Number.isFinite(sprtCfg.elo1);
    const alphaValid =
      typeof sprtCfg.alpha === 'number' &&
      Number.isFinite(sprtCfg.alpha) &&
      sprtCfg.alpha > 0 &&
      sprtCfg.alpha < 1;
    const betaValid =
      typeof sprtCfg.beta === 'number' &&
      Number.isFinite(sprtCfg.beta) &&
      sprtCfg.beta > 0 &&
      sprtCfg.beta < 1;
    const sprtValid =
      elo0Valid && elo1Valid && alphaValid && betaValid && sprtCfg.elo0 < sprtCfg.elo1;

    const sprt = sprtValid
      ? computeSprtStatus(games, sprtCfg, isPaired)
      : {
          llr: Number.NaN,
          lowerBound: Number.NaN,
          upperBound: Number.NaN,
          status: 'running' as const,
          pairsCount: isPaired ? Math.floor(games.length / 2) : 0,
          pentanomialCounts: { ww: 0, wd: 0, wlOrDd: 0, ld: 0, ll: 0 },
        };

    const llrValid = sprtValid && Number.isFinite(sprt.llr);
    const boundsValid =
      sprtValid && Number.isFinite(sprt.lowerBound) && Number.isFinite(sprt.upperBound);
    const llrStr = llrValid ? sprt.llr.toFixed(2) : '—';
    const boundsStr = boundsValid
      ? `[${sprt.lowerBound.toFixed(2)}, ${sprt.upperBound.toFixed(2)}]`
      : '—';
    const eloRangeStr =
      elo0Valid && elo1Valid ? `${sprtCfg.elo0} → ${sprtCfg.elo1}` : '—';
    const alphaStr = alphaValid ? String(sprtCfg.alpha) : '—';
    const betaStr = betaValid ? String(sprtCfg.beta) : '—';

    const statusPill = !sprtValid
      ? `<span class="pill pill-neutral">—</span>`
      : sprt.status === 'H1'
        ? `<span class="pill pill-forced">${isNl ? 'H1 Geaccepteerd' : 'H1 Accepted'}</span>`
        : sprt.status === 'H0'
          ? `<span class="pill pill-forbidden">${isNl ? 'H0 Geaccepteerd' : 'H0 Accepted'}</span>`
          : `<span class="pill pill-interesting">${isNl ? 'Lopend' : 'Running'}</span>`;

    const breakdownHtml = isPaired
      ? `
        <table>
          <thead>
            <tr>
              <th>${isNl ? 'Model' : 'Model'}</th>
              <th class="num">${isNl ? 'Paren' : 'Pairs'}</th>
              <th class="num">WW</th>
              <th class="num">WD</th>
              <th class="num">WL + DD</th>
              <th class="num">LD</th>
              <th class="num">LL</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>${isNl ? 'Pentanomial (gepaard)' : 'Pentanomial (paired)'}</strong></td>
              <td class="num tabular">${sprt.pairsCount}</td>
              <td class="num tabular">${sprt.pentanomialCounts.ww}</td>
              <td class="num tabular">${sprt.pentanomialCounts.wd}</td>
              <td class="num tabular">${sprt.pentanomialCounts.wlOrDd}</td>
              <td class="num tabular">${sprt.pentanomialCounts.ld}</td>
              <td class="num tabular">${sprt.pentanomialCounts.ll}</td>
            </tr>
          </tbody>
        </table>
      `
      : `
        <table>
          <thead>
            <tr>
              <th>${isNl ? 'Model' : 'Model'}</th>
              <th class="num">${isNl ? 'Partijen' : 'Games'}</th>
              <th class="num">W (A)</th>
              <th class="num">${isNl ? 'R' : 'D'}</th>
              <th class="num">${isNl ? 'V (A)' : 'L (A)'}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>${isNl ? 'Trinomial (ongepaard)' : 'Trinomial (unpaired)'}</strong></td>
              <td class="num tabular">${games.length}</td>
              <td class="num tabular">${stats.winsA}</td>
              <td class="num tabular">${stats.draws}</td>
              <td class="num tabular">${stats.winsB}</td>
            </tr>
          </tbody>
        </table>
      `;

    sprtHtml = `
      <h2>${isNl ? 'SPRT Kansverhoudingstoets' : 'SPRT Sequential Probability Ratio Test'}</h2>
      <div class="stats-grid-3">
        <div class="stat-card">
          <div class="stat-label">SPRT Status</div>
          <div style="margin-top:4px;">${statusPill}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">LLR / ${isNl ? 'Grenzen' : 'Bounds'}</div>
          <div class="stat-value">${escHtml(llrStr)}</div>
          <div class="stat-sub mono">${escHtml(boundsStr)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Elo0 → Elo1</div>
          <div class="stat-value">${escHtml(eloRangeStr)}</div>
          <div class="stat-sub mono">α=${escHtml(alphaStr)} · β=${escHtml(betaStr)}</div>
        </div>
      </div>
      ${breakdownHtml}
    `;
  }

  // White vs Black Color Split
  const aWhite = computeContenderColorSplit(games, 'A', 'w');
  const aBlack = computeContenderColorSplit(games, 'A', 'b');
  const bWhite = computeContenderColorSplit(games, 'B', 'w');
  const bBlack = computeContenderColorSplit(games, 'B', 'b');

  const formatColorLine = (s: MatchColorStats) =>
    s.games > 0
      ? `${s.points}/${s.games} (${s.scorePct!.toFixed(1)}%) · +${s.wins} =${s.draws} -${s.losses}`
      : '—';

  const colorSplitHtml = `
    <h2>${isNl ? 'Kleurverdeling (Wit vs Zwart)' : 'Color Split (White vs Black)'}</h2>
    <div class="split-grid">
      <div class="stat-card">
        <div class="stat-label">${escHtml(labelA)}</div>
        <div class="stat-sub" style="margin-top:4px;"><strong>${isNl ? 'Wit' : 'White'}:</strong> <span class="mono">${escHtml(formatColorLine(aWhite))}</span></div>
        <div class="stat-sub"><strong>${isNl ? 'Zwart' : 'Black'}:</strong> <span class="mono">${escHtml(formatColorLine(aBlack))}</span></div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${escHtml(labelB)}</div>
        <div class="stat-sub" style="margin-top:4px;"><strong>${isNl ? 'Wit' : 'White'}:</strong> <span class="mono">${escHtml(formatColorLine(bWhite))}</span></div>
        <div class="stat-sub"><strong>${isNl ? 'Zwart' : 'Black'}:</strong> <span class="mono">${escHtml(formatColorLine(bBlack))}</span></div>
      </div>
    </div>
  `;

  // Completed Games Table (with explicit localized empty-state row)
  const nowrapInline = 'white-space:nowrap;overflow-wrap:normal;word-break:normal;';
  const rowsHtml =
    games.length > 0
      ? games
          .map((g) => {
            const gameNumStr =
              typeof g.gameNumber === 'number' && Number.isFinite(g.gameNumber)
                ? `#${Math.round(g.gameNumber)}`
                : '#—';
            const pliesStr =
              typeof g.plies === 'number' && Number.isFinite(g.plies)
                ? String(Math.max(0, Math.round(g.plies)))
                : '—';
            return `<tr>
              <td class="num tabular nowrap-cell" style="${nowrapInline}">${escHtml(gameNumStr)}</td>
              <td><strong>${escHtml(safeClean(g.whiteName))}</strong></td>
              <td><strong>${escHtml(safeClean(g.blackName))}</strong></td>
              <td class="mono nowrap-cell" style="font-weight:700;${nowrapInline}">${escHtml(safeClean(g.result, '*'))}</td>
              <td class="num tabular">${escHtml(pliesStr)}</td>
              <td>${escHtml(safeClean(g.openingSummary))}</td>
              <td class="num mono nowrap-cell" style="${nowrapInline}">${escHtml(formatDurationMs(g.durationMs))}</td>
              <td>${escHtml(safeClean(g.terminationReason))}</td>
            </tr>`;
          })
          .join('')
      : `<tr>
          <td colspan="8" class="empty-state">${escHtml(
            isNl
              ? 'Nog geen matchpartijen voltooid.'
              : 'No completed match games recorded yet.'
          )}</td>
        </tr>`;

  const body = `
    <div class="callout-box ${losValid && stats.losPctA! >= 95 ? 'callout-success' : ''}">
      <div class="callout-title">${isNl ? 'Match-oordeel' : 'Executive Match Verdict'}</div>
      <div class="callout-body callout-editorial">${verdictHtml}</div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'Eindstand (A – B)' : 'Final Score (A – B)'}</div>
        <div class="stat-value">${stats.pointsA} – ${stats.pointsB}</div>
        <div class="stat-sub">${stats.completedGames}/${escHtml(totalGamesDisplay)} ${isNl ? 'partijen' : 'games'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${wdlColLabel}</div>
        <div class="stat-value">+${stats.winsA} =${stats.draws} -${stats.winsB}</div>
        <div class="stat-sub tabular">${stats.completedGames > 0 ? `${stats.scorePctA.toFixed(1)}%` : '—'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">ΔElo (A vs B)</div>
        <div class="stat-value">${escHtml(eloStr)}</div>
        <div class="stat-sub">${eloMarginValid ? (isNl ? '95% foutmarge' : '95% error bar') : isNl ? 'Min. 4 partijen nodig' : 'Needs >= 4 games'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${isNl ? 'LOS % &amp; Tempo' : 'LOS % &amp; Time'}</div>
        <div class="stat-value">${losValid ? `${stats.losPctA!.toFixed(1)}%` : '—'}</div>
        <div class="stat-sub mono">${escHtml(timeDesc)}</div>
      </div>
    </div>

    <div class="split-grid">
      ${renderWdlBarHtml(winPctA, drawPctA, lossPctA, lang)}
      ${renderLosMeterHtml(losValid ? stats.losPctA : null, lang)}
    </div>

    <div class="meta">
      <strong>${isNl ? 'Configuratie' : 'Configuration'}:</strong>
      ${stats.completedGames}/${escHtml(totalGamesDisplay)} ${isNl ? 'partijen' : 'games'} ·
      ${escHtml(hardwareDesc)} ·
      ${isNl ? 'Opening' : 'Opening'}: ${escHtml(openingDesc)} ·
      ${escHtml(pairingDesc)}
    </div>

    ${sprtHtml}

    ${colorSplitHtml}

    <h2>${isNl ? 'Overzicht Gespeelde Matchpartijen' : 'Completed Match Games Summary'}</h2>
    <table>
      <thead>
        <tr>
          <th class="num nowrap-cell" style="${nowrapInline}">#</th>
          <th>${isNl ? 'Wit' : 'White'}</th>
          <th>${isNl ? 'Zwart' : 'Black'}</th>
          <th class="nowrap-cell" style="${nowrapInline}">${isNl ? 'Uitslag' : 'Result'}</th>
          <th class="num">${isNl ? 'Halve zetten' : 'Plies'}</th>
          <th>Opening</th>
          <th class="num nowrap-cell" style="${nowrapInline}">${isNl ? 'Duur' : 'Duration'}</th>
          <th>${isNl ? 'Beëindiging' : 'Termination'}</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;

  return wrapDossierDocument({
    title,
    bodyHtml: body,
    lang,
    subtitle: ctx?.subtitle ?? subtitle,
    brand: ctx,
  });
}
