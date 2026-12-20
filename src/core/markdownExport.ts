import type {
  LanguageId,
  OpponentEcoStat,
  OpponentProfileResponse,
  UserPlayerProfile,
} from '../types/chess';

export interface OpponentMarkdownExportContext {
  userProfile?: UserPlayerProfile | null;
  colorFilter?: 'all' | 'w' | 'b';
  generatedAt?: string;
}

const RAW_PGN_TAG_RE = /\[%(?:eval|clk|cal|csl|emt|mct|ct)(?:\s+[^\]]*)?\]/gi;

function stripRawPgnTags(text: string): string {
  return text.replace(RAW_PGN_TAG_RE, '').replace(/\s{2,}/g, ' ');
}

function cleanText(value: unknown, fallback = '—'): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : fallback;
  }
  const str = stripRawPgnTags(String(value))
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return str || fallback;
}

function escapeMdCell(value: unknown, fallback = '—'): string {
  return cleanText(value, fallback).replace(/\|/g, '\\|');
}

function escapeMdCodeSpan(value: unknown, fallback = '—'): string {
  const cleaned = escapeMdCell(value, fallback).replace(/`+/g, '').trim();
  return cleaned || fallback;
}

function safeNum(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function safeOptInt(value: unknown): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? String(Math.round(value))
    : '—';
}

interface ColorSummary {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  scorePct: number | null;
  isPartial: boolean;
}

function computeColorSummary(
  color: 'w' | 'b',
  colorGames: number,
  totalGames: number,
  otherColorGames: number,
  overallWins: number,
  overallDraws: number,
  overallLosses: number,
  ecoStats: OpponentEcoStat[]
): ColorSummary {
  if (colorGames <= 0) {
    return { games: 0, wins: 0, draws: 0, losses: 0, scorePct: null, isPartial: false };
  }

  if (colorGames === totalGames && otherColorGames === 0) {
    const decided = overallWins + overallDraws + overallLosses;
    const scorePct =
      decided > 0 ? Math.round(((overallWins + overallDraws * 0.5) / decided) * 100) : null;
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
      decided > 0 ? Math.round(((wins + draws * 0.5) / decided) * 100) : null;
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

function formatColorRecordCell(summary: ColorSummary, isNl: boolean): string {
  const unit = isNl ? 'partijen' : 'games';
  if (summary.games <= 0) {
    return `0 ${unit} (—)`;
  }
  if (summary.scorePct === null) {
    return `${summary.games} ${unit} (—)`;
  }
  const wdl = `+${summary.wins} =${summary.draws} -${summary.losses}, ${summary.scorePct}%`;
  if (summary.isPartial) {
    return `${summary.games} ${unit} (top ECO: ${wdl})`;
  }
  return `${summary.games} ${unit} (${wdl})`;
}

function formatPreparedBy(userProfile?: UserPlayerProfile | null): string {
  if (!userProfile || !userProfile.playerName?.trim()) return '';
  const namePart = [
    cleanText(userProfile.title, ''),
    cleanText(userProfile.playerName, ''),
  ]
    .filter(Boolean)
    .join(' ');
  if (!namePart) return '';
  const elo = cleanText(userProfile.elo, '');
  const club = cleanText(userProfile.club, '');
  return [namePart, elo ? `(${elo} Elo)` : '', club ? `· ${club}` : '']
    .filter(Boolean)
    .join(' ');
}

export function buildOpponentScoutingMarkdown(
  profile: OpponentProfileResponse,
  currentFen: string,
  lang: LanguageId,
  ctx?: OpponentMarkdownExportContext
): string {
  const isNl = lang === 'nl';
  const playerName = cleanText(
    profile?.playerName,
    isNl ? 'Onbekende speler' : 'Unknown Player'
  );
  const generatedDate = cleanText(ctx?.generatedAt, new Date().toISOString().slice(0, 10));
  const preparedBy = formatPreparedBy(ctx?.userProfile);
  const colorFilter = ctx?.colorFilter ?? 'all';
  const colorFilterLabel =
    colorFilter === 'w'
      ? isNl
        ? 'Als Wit'
        : 'As White'
      : colorFilter === 'b'
        ? isNl
          ? 'Als Zwart'
          : 'As Black'
        : isNl
          ? 'Beide kleuren (Wit & Zwart)'
          : 'Both Colors (White & Black)';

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
    decided > 0 ? Math.round(((wins + draws * 0.5) / decided) * 100) : 0;

  const avgPlayer = safeOptInt(profile?.avgPlayerElo);
  const avgOpp = safeOptInt(profile?.avgOpponentElo);

  const ecoStats = Array.isArray(profile?.ecoStats) ? profile.ecoStats : [];
  const positionMoves = Array.isArray(profile?.positionMoves) ? profile.positionMoves : [];
  const recentGames = Array.isArray(profile?.recentGames)
    ? profile.recentGames.slice(0, 12)
    : [];

  const whiteSummary = computeColorSummary(
    'w',
    asWhiteGames,
    totalGames,
    asBlackGames,
    wins,
    draws,
    losses,
    ecoStats
  );
  const blackSummary = computeColorSummary(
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

  const lines: string[] = [];

  // Title & Metadata
  lines.push(
    isNl
      ? `# Tegenstander Scouting Dossier: ${playerName}`
      : `# Opponent Scouting Dossier: ${playerName}`
  );
  lines.push('');
  lines.push(
    isNl
      ? `- **Gegenereerd:** ${generatedDate}`
      : `- **Generated:** ${generatedDate}`
  );
  if (preparedBy) {
    lines.push(
      isNl
        ? `- **Opgesteld door:** ${preparedBy}`
        : `- **Prepared By:** ${preparedBy}`
    );
  }
  lines.push(
    isNl
      ? `- **Kleurfilter:** ${colorFilterLabel}`
      : `- **Color Filter:** ${colorFilterLabel}`
  );
  lines.push(
    isNl
      ? `- **Ratingprofiel:** ${avgPlayer} (Gem. tegenstander: ${avgOpp})`
      : `- **Rating Snapshot:** ${avgPlayer} (Avg Opponent: ${avgOpp})`
  );
  lines.push('');

  // Executive Scouting Brief
  lines.push(
    isNl ? '## Samenvatting Voorbereiding' : '## Executive Scouting Brief'
  );
  lines.push('');
  if (totalGames === 0) {
    lines.push(
      isNl
        ? `Er zijn geen databasepartijen gevonden voor **${playerName}** met het gekozen filter (${colorFilterLabel}). Pas het kleurfilter aan of indexeer extra PGN-collecties.`
        : `No database games matched **${playerName}** for the selected filter (${colorFilterLabel}). Try switching the color filter or indexing additional PGN collections.`
    );
  } else {
    const whiteBrief =
      whiteSummary.games > 0
        ? whiteSummary.scorePct !== null
          ? isNl
            ? `${whiteSummary.games} als Wit (${whiteSummary.scorePct}%)`
            : `${whiteSummary.games} as White (${whiteSummary.scorePct}%)`
          : isNl
            ? `${whiteSummary.games} als Wit`
            : `${whiteSummary.games} as White`
        : isNl
          ? '0 als Wit'
          : '0 as White';

    const blackBrief =
      blackSummary.games > 0
        ? blackSummary.scorePct !== null
          ? isNl
            ? `${blackSummary.games} als Zwart (${blackSummary.scorePct}%)`
            : `${blackSummary.games} as Black (${blackSummary.scorePct}%)`
          : isNl
            ? `${blackSummary.games} als Zwart`
            : `${blackSummary.games} as Black`
        : isNl
          ? '0 als Zwart'
          : '0 as Black';

    const topOpeningsClause =
      topOpenings.length > 0
        ? isNl
          ? ` Belangrijkste openingslijnen zijn ${topOpenings
              .map(
                (o) =>
                  `${cleanText(o.eco)} ${cleanText(o.opening)} (${o.color === 'w' ? 'Wit' : 'Zwart'}, ${safeNum(o.games)}p, ${safeNum(o.scorePct)}%)`
              )
              .join('; ')}.`
          : ` Primary repertoire lines include ${topOpenings
              .map(
                (o) =>
                  `${cleanText(o.eco)} ${cleanText(o.opening)} (${o.color === 'w' ? 'White' : 'Black'}, ${safeNum(o.games)}g, ${safeNum(o.scorePct)}%)`
              )
              .join('; ')}.`
        : '';

    lines.push(
      isNl
        ? `De databasesteekproef omvat **${totalGames} partijen** van **${playerName}** (${whiteBrief}; ${blackBrief}), met een totaalscore van **+${wins} =${draws} -${losses}** (**${overallScorePct}%**).${topOpeningsClause}`
        : `Database sample covers **${totalGames} games** for **${playerName}** (${whiteBrief}; ${blackBrief}), with an overall record of **+${wins} =${draws} -${losses}** (**${overallScorePct}%**).${topOpeningsClause}`
    );
  }
  lines.push('');
  lines.push(
    isNl
      ? '**Doelwit-openingen (<= 42%, >= 2 partijen):**'
      : '**Target Vulnerabilities (<= 42%, >= 2 games):**'
  );
  if (vulnerabilities.length > 0) {
    for (const v of vulnerabilities) {
      const sideLabel =
        v.color === 'w' ? (isNl ? 'Wit' : 'White') : isNl ? 'Zwart' : 'Black';
      const unit = isNl ? 'partijen' : 'games';
      lines.push(
        `- **[${sideLabel}] ${cleanText(v.eco)} ${cleanText(v.opening)}** — ${safeNum(v.games)} ${unit} (+${safeNum(v.wins)} =${safeNum(v.draws)} -${safeNum(v.losses)}, **${safeNum(v.scorePct)}%**)`
      );
    }
  } else {
    lines.push(
      isNl
        ? '- Geen structurele openingszwaktes (<= 42% bij >= 2 partijen) gevonden in deze steekproef.'
        : '- No recurring opening vulnerabilities (<= 42% across >= 2 games) detected in this sample.'
    );
  }
  lines.push('');

  // Summary Statistics
  lines.push(isNl ? '## Overzicht' : '## Summary Statistics');
  lines.push('');
  lines.push(isNl ? '| Statistiek | Waarde |' : '| Metric | Value |');
  lines.push('| :--- | :--- |');
  const overallCell =
    totalGames === 0
      ? isNl
        ? '0 partijen (+0 =0 -0, —)'
        : '0 games (+0 =0 -0, —)'
      : isNl
        ? `${totalGames} partijen (+${wins} =${draws} -${losses}, ${overallScorePct}% · ${winPct}% W / ${drawPct}% R / ${lossPct}% V)`
        : `${totalGames} games (+${wins} =${draws} -${losses}, ${overallScorePct}% · ${winPct}% W / ${drawPct}% D / ${lossPct}% L)`;
  lines.push(
    `| ${isNl ? 'Totale Score' : 'Overall Record'} | ${overallCell} |`
  );
  lines.push(
    `| ${isNl ? 'Als Wit' : 'As White'} | ${escapeMdCell(formatColorRecordCell(whiteSummary, isNl))} |`
  );
  lines.push(
    `| ${isNl ? 'Als Zwart' : 'As Black'} | ${escapeMdCell(formatColorRecordCell(blackSummary, isNl))} |`
  );
  lines.push(
    `| ${isNl ? 'Gem. Elo vs Gem. Tegenstander' : 'Avg Elo vs Avg Opp Elo'} | ${avgPlayer} vs ${avgOpp} |`
  );
  lines.push(
    `| ${isNl ? 'Doelwit-openingen (<= 42%)' : 'Target Vulnerabilities (<= 42%)'} | ${vulnerabilities.length} |`
  );
  lines.push('');

  // Current Position Choices
  lines.push(
    isNl ? '## Zetten in Huidige Stelling' : '## Current Position Choices'
  );
  lines.push('');
  const cleanFen = cleanText(currentFen, '—').replace(/`+/g, '');
  lines.push('```fen');
  lines.push(cleanFen);
  lines.push('```');
  lines.push('');
  if (positionMoves.length > 0) {
    lines.push(
      isNl
        ? '| Zet | Partijen | W / R / V | Score % |'
        : '| Move | Games | W / D / L | Score % |'
    );
    lines.push('| :--- | ---: | :--- | ---: |');
    for (const pm of positionMoves) {
      const san = escapeMdCodeSpan(pm.san);
      lines.push(
        `| \`${san}\` | ${safeNum(pm.games)} | +${safeNum(pm.wins)} =${safeNum(pm.draws)} -${safeNum(pm.losses)} | ${safeNum(pm.scorePct)}% |`
      );
    }
  } else {
    lines.push(
      isNl
        ? `*Geen zetten geregistreerd voor ${playerName} vanuit deze exacte stelling in de geladen database.*`
        : `*No moves recorded for ${playerName} from this exact position in the loaded database.*`
    );
  }
  lines.push('');

  // Opening Repertoire Breakdown (ECO)
  lines.push(
    isNl
      ? '## Openingsrepertoire (ECO)'
      : '## Opening Repertoire Breakdown (ECO)'
  );
  lines.push('');
  if (ecoStats.length > 0) {
    lines.push(
      isNl
        ? '| Kleur | ECO | Opening | Partijen | W / R / V | Score % | Status |'
        : '| Color | ECO | Opening | Games | W / D / L | Score % | Status |'
    );
    lines.push('| :--- | :--- | :--- | ---: | :--- | ---: | :--- |');
    for (const e of ecoStats) {
      const colorLabel =
        e.color === 'w' ? (isNl ? 'Wit' : 'White') : isNl ? 'Zwart' : 'Black';
      const statusLabel = e.isVulnerability
        ? isNl
          ? '**DOELWIT**'
          : '**TARGET**'
        : '—';
      lines.push(
        `| ${colorLabel} | \`${escapeMdCodeSpan(e.eco)}\` | ${escapeMdCell(e.opening)} | ${safeNum(e.games)} | +${safeNum(e.wins)} =${safeNum(e.draws)} -${safeNum(e.losses)} | ${safeNum(e.scorePct)}% | ${statusLabel} |`
      );
    }
  } else {
    lines.push(
      isNl
        ? '*Geen ECO-openingsstatistieken beschikbaar voor dit filter.*'
        : '*No ECO opening statistics available for this filter.*'
    );
  }
  lines.push('');

  // Recent Reference Games
  lines.push(
    isNl ? '## Recente Referentiepartijen' : '## Recent Reference Games'
  );
  lines.push('');
  if (recentGames.length > 0) {
    lines.push(
      isNl
        ? '| # | Wit | Zwart | Uitslag | ECO | Toernooi | Datum |'
        : '| # | White | Black | Result | ECO | Event | Date |'
    );
    lines.push('| ---: | :--- | :--- | :---: | :--- | :--- | :--- |');
    recentGames.forEach((g, idx) => {
      const whiteDisplay = g.whiteElo
        ? `${cleanText(g.white)} (${cleanText(g.whiteElo)})`
        : cleanText(g.white);
      const blackDisplay = g.blackElo
        ? `${cleanText(g.black)} (${cleanText(g.blackElo)})`
        : cleanText(g.black);
      lines.push(
        `| ${idx + 1} | ${escapeMdCell(whiteDisplay)} | ${escapeMdCell(blackDisplay)} | ${escapeMdCell(g.result, '*')} | ${escapeMdCell(g.eco)} | ${escapeMdCell(g.event)} | ${escapeMdCell(g.date)} |`
      );
    });
  } else {
    lines.push(
      isNl
        ? '*Geen recente referentiepartijen beschikbaar in de database voor deze speler.*'
        : '*No recent reference games available in the database for this player.*'
    );
  }

  return lines.join('\n');
}
