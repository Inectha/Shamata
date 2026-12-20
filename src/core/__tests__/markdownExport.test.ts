import { describe, expect, it } from 'vitest';
import { buildOpponentScoutingMarkdown } from '../markdownExport';
import type {
  DatabaseGameSummary,
  OpponentProfileResponse,
  UserPlayerProfile,
} from '../../types/chess';

const SAMPLE_FEN =
  'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 5';

function makeRecentGames(count: number): DatabaseGameSummary[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `g_${i + 1}`,
    sourceId: 'src_twic',
    sourceName: 'TWIC',
    white: i % 2 === 0 ? 'Carlsen, Magnus' : `Opponent | #${i + 1}`,
    black: i % 2 === 0 ? `Challenger | #${i + 1}` : 'Carlsen, Magnus',
    whiteElo: '2830',
    blackElo: '2715',
    result: i % 3 === 0 ? '1-0' : i % 3 === 1 ? '1/2-1/2' : '0-1',
    date: `2025.0${(i % 9) + 1}.15`,
    event: `Tata Steel | Round ${i + 1}`,
    eco: i % 2 === 0 ? 'B90' : 'C65',
    opening: 'Sicilian Najdorf',
    plyCount: 74,
    hasAnnotations: false,
    movesPreview: '1. e4 c5 2. Nf3 d6',
  }));
}

const FULL_PROFILE: OpponentProfileResponse = {
  playerName: 'Carlsen, Magnus',
  totalGames: 20,
  asWhiteGames: 12,
  asBlackGames: 8,
  wins: 11,
  draws: 6,
  losses: 3,
  winPct: 55,
  drawPct: 30,
  lossPct: 15,
  avgPlayerElo: 2832,
  avgOpponentElo: 2724,
  ecoStats: [
    {
      eco: 'C65',
      opening: 'Ruy Lopez: Berlin Defense',
      color: 'w',
      games: 8,
      wins: 6,
      draws: 2,
      losses: 0,
      scorePct: 88,
      latestDate: '2025.08.15',
      isVulnerability: false,
    },
    {
      eco: 'D37',
      opening: 'Queen’s Gambit Declined',
      color: 'w',
      games: 4,
      wins: 2,
      draws: 1,
      losses: 1,
      scorePct: 63,
      latestDate: '2025.06.10',
      isVulnerability: false,
    },
    {
      eco: 'B90',
      opening: 'Sicilian Najdorf: English Attack',
      color: 'b',
      games: 5,
      wins: 1,
      draws: 2,
      losses: 2,
      scorePct: 40,
      latestDate: '2025.09.01',
      isVulnerability: true,
    },
    {
      eco: 'E60',
      opening: 'King’s Indian Defense',
      color: 'b',
      games: 3,
      wins: 2,
      draws: 1,
      losses: 0,
      scorePct: 83,
      latestDate: '2025.05.20',
      isVulnerability: false,
    },
  ],
  positionMoves: [
    {
      san: 'Be3',
      games: 6,
      wins: 4,
      draws: 2,
      losses: 0,
      scorePct: 83,
    },
    {
      san: 'Bg5',
      games: 3,
      wins: 1,
      draws: 1,
      losses: 1,
      scorePct: 50,
    },
  ],
  recentGames: makeRecentGames(15),
};

const USER_PROFILE: UserPlayerProfile = {
  playerName: 'Anish Giri',
  elo: '2748',
  title: 'GM',
  defaultSite: 'Wijk aan Zee',
  club: 'S.O. Rotterdam',
  autoApplyToPgn: true,
  completedOnboarding: true,
  lastSeenVersion: '1.5.0',
};

describe('buildOpponentScoutingMarkdown', () => {
  it('renders a complete English dossier with brief, tables, FEN fence, targets, and 12-game cap', () => {
    const md = buildOpponentScoutingMarkdown(FULL_PROFILE, SAMPLE_FEN, 'en', {
      userProfile: USER_PROFILE,
      colorFilter: 'all',
      generatedAt: '2026-12-20',
    });

    expect(md).toContain('# Opponent Scouting Dossier: Carlsen, Magnus');
    expect(md).toContain('- **Generated:** 2026-12-20');
    expect(md).toContain('- **Prepared By:** GM Anish Giri (2748 Elo) · S.O. Rotterdam');
    expect(md).toContain('- **Color Filter:** Both Colors (White & Black)');
    expect(md).toContain('- **Rating Snapshot:** 2832 (Avg Opponent: 2724)');

    expect(md).toContain('## Executive Scouting Brief');
    expect(md).toContain('**20 games**');
    expect(md).toContain('12 as White (79%)');
    expect(md).toContain('8 as Black (56%)');
    expect(md).toContain('**[Black] B90 Sicilian Najdorf: English Attack**');
    expect(md).toContain('**40%**');

    expect(md).toContain('## Summary Statistics');
    expect(md).toContain('| Metric | Value |');
    expect(md).toContain('| Overall Record | 20 games (+11 =6 -3, 70% · 55% W / 30% D / 15% L) |');
    expect(md).toContain('| As White | 12 games (+8 =3 -1, 79%) |');
    expect(md).toContain('| As Black | 8 games (+3 =3 -2, 56%) |');
    expect(md).toContain('| Avg Elo vs Avg Opp Elo | 2832 vs 2724 |');

    expect(md).toContain('## Current Position Choices');
    expect(md).toContain(`\`\`\`fen\n${SAMPLE_FEN}\n\`\`\``);
    expect(md).toContain('| Move | Games | W / D / L | Score % |');
    expect(md).toContain('| `Be3` | 6 | +4 =2 -0 | 83% |');

    expect(md).toContain('## Opening Repertoire Breakdown (ECO)');
    expect(md).toContain('| Color | ECO | Opening | Games | W / D / L | Score % | Status |');
    expect(md).toContain('**TARGET**');

    expect(md).toContain('## Recent Reference Games');
    expect(md).toContain('| # | White | Black | Result | ECO | Event | Date |');
    // Cap at 12 rows (12 data rows + header + separator)
    const recentSection = md.split('## Recent Reference Games')[1];
    const rowLines = recentSection
      .split('\n')
      .filter((line) => /^\|\s*\d+\s*\|/.test(line));
    expect(rowLines).toHaveLength(12);
    expect(recentSection).not.toContain('| 13 |');

    // No invalid values or Dutch leaks
    expect(md).not.toMatch(/\b(undefined|NaN|\[object Object\])\b/);
    for (const nlLeak of [
      'Tegenstander Scouting Dossier',
      'Samenvatting Voorbereiding',
      'Overzicht',
      'Zetten in Huidige Stelling',
      'Openingsrepertoire',
      'Recente Referentiepartijen',
      'DOELWIT',
      'Opgesteld door',
      'Kleurfilter',
      'partijen',
      'Als Wit',
      'Als Zwart',
    ]) {
      expect(md).not.toContain(nlLeak);
    }
  });

  it('renders a complete Dutch dossier with strict bilingual separation', () => {
    const md = buildOpponentScoutingMarkdown(FULL_PROFILE, SAMPLE_FEN, 'nl', {
      userProfile: USER_PROFILE,
      colorFilter: 'b',
      generatedAt: '2026-12-20',
    });

    expect(md).toContain('# Tegenstander Scouting Dossier: Carlsen, Magnus');
    expect(md).toContain('- **Gegenereerd:** 2026-12-20');
    expect(md).toContain('- **Opgesteld door:** GM Anish Giri (2748 Elo) · S.O. Rotterdam');
    expect(md).toContain('- **Kleurfilter:** Als Zwart');
    expect(md).toContain('- **Ratingprofiel:** 2832 (Gem. tegenstander: 2724)');

    expect(md).toContain('## Samenvatting Voorbereiding');
    expect(md).toContain('**[Zwart] B90 Sicilian Najdorf: English Attack**');

    expect(md).toContain('## Overzicht');
    expect(md).toContain('| Statistiek | Waarde |');
    expect(md).toContain('| Totale Score | 20 partijen (+11 =6 -3, 70% · 55% W / 30% R / 15% V) |');

    expect(md).toContain('## Zetten in Huidige Stelling');
    expect(md).toContain('| Zet | Partijen | W / R / V | Score % |');

    expect(md).toContain('## Openingsrepertoire (ECO)');
    expect(md).toContain('| Kleur | ECO | Opening | Partijen | W / R / V | Score % | Status |');
    expect(md).toContain('**DOELWIT**');

    expect(md).toContain('## Recente Referentiepartijen');
    expect(md).toContain('| # | Wit | Zwart | Uitslag | ECO | Toernooi | Datum |');

    expect(md).not.toMatch(/\b(undefined|NaN|\[object Object\])\b/);
    for (const enLeak of [
      'Opponent Scouting Dossier',
      'Executive Scouting Brief',
      'Summary Statistics',
      'Current Position Choices',
      'Opening Repertoire Breakdown',
      'Recent Reference Games',
      'TARGET',
      'Prepared By',
      'Color Filter',
      'Rating Snapshot',
      'As White',
      'As Black',
      'games',
      'White',
      'Black',
    ]) {
      expect(md).not.toContain(enLeak);
    }
  });

  it('supports colorFilter "w" and "b" metadata labels and clean empty/minimal profiles', () => {
    const emptyProfile: OpponentProfileResponse = {
      playerName: 'Unknown GM',
      totalGames: 0,
      asWhiteGames: 0,
      asBlackGames: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      winPct: 0,
      drawPct: 0,
      lossPct: 0,
      avgPlayerElo: null,
      avgOpponentElo: null,
      ecoStats: [],
      positionMoves: [],
      recentGames: [],
    };

    const mdEn = buildOpponentScoutingMarkdown(emptyProfile, SAMPLE_FEN, 'en', {
      colorFilter: 'w',
      generatedAt: '2026-12-20',
    });
    expect(mdEn).toContain('- **Color Filter:** As White');
    expect(mdEn).not.toContain('Prepared By');
    expect(mdEn).toContain('No database games matched **Unknown GM**');
    expect(mdEn).toContain('No recurring opening vulnerabilities');
    expect(mdEn).toContain('No moves recorded for Unknown GM');
    expect(mdEn).toContain('No ECO opening statistics available');
    expect(mdEn).toContain('No recent reference games available');
    expect(mdEn).not.toMatch(/\b(undefined|NaN|\[object Object\])\b/);

    const mdNl = buildOpponentScoutingMarkdown(emptyProfile, SAMPLE_FEN, 'nl', {
      colorFilter: 'all',
      generatedAt: '2026-12-20',
    });
    expect(mdNl).toContain('- **Kleurfilter:** Beide kleuren (Wit & Zwart)');
    expect(mdNl).not.toContain('Opgesteld door');
    expect(mdNl).toContain('Er zijn geen databasepartijen gevonden voor **Unknown GM**');
    expect(mdNl).toContain('Geen structurele openingszwaktes');
    expect(mdNl).toContain('Geen zetten geregistreerd voor Unknown GM');
    expect(mdNl).toContain('Geen ECO-openingsstatistieken beschikbaar');
    expect(mdNl).toContain('Geen recente referentiepartijen beschikbaar');
    expect(mdNl).not.toMatch(/\b(undefined|NaN|\[object Object\])\b/);
  });

  it('escapes Markdown pipe characters and strips raw PGN tags without breaking tables', () => {
    const dirtyProfile: OpponentProfileResponse = {
      playerName: 'Player | One [%eval 0.35]',
      totalGames: 2,
      asWhiteGames: 2,
      asBlackGames: 0,
      wins: 1,
      draws: 1,
      losses: 0,
      winPct: 50,
      drawPct: 50,
      lossPct: 0,
      avgPlayerElo: 2450,
      avgOpponentElo: 2410,
      ecoStats: [
        {
          eco: 'B01|`x`',
          opening: 'Scandinavian | Mainline [%clk 0:04:12]',
          color: 'w',
          games: 2,
          wins: 1,
          draws: 1,
          losses: 0,
          scorePct: 75,
          latestDate: '2025.04.01',
          isVulnerability: false,
        },
      ],
      positionMoves: [
        {
          san: 'e4|`y`',
          games: 2,
          wins: 1,
          draws: 1,
          losses: 0,
          scorePct: 75,
        },
      ],
      recentGames: [
        {
          id: 'g_dirty',
          sourceId: 's1',
          sourceName: 'Local',
          white: 'Player | One [%cal Ge2e4]',
          black: 'Rival | Two [%csl Rd4]',
          whiteElo: '2450',
          blackElo: '2410',
          result: '1/2-1/2',
          date: '2025.04.01',
          event: 'Club | Rapid [%eval -0.10]',
          eco: 'B01',
          opening: 'Scandinavian | Mainline',
          plyCount: 40,
          hasAnnotations: false,
          movesPreview: '1. e4 d5',
        },
      ],
    };

    const md = buildOpponentScoutingMarkdown(dirtyProfile, SAMPLE_FEN, 'en', {
      generatedAt: '2026-12-20',
    });

    expect(md).not.toContain('[%eval');
    expect(md).not.toContain('[%clk');
    expect(md).not.toContain('[%cal');
    expect(md).not.toContain('[%csl');

    // Escaped pipes inside table cells
    expect(md).toContain('Scandinavian \\| Mainline');
    expect(md).toContain('Player \\| One (2450)');
    expect(md).toContain('Rival \\| Two (2410)');
    expect(md).toContain('Club \\| Rapid');

    // Verify ECO row keeps exact unescaped column count (7 columns => 8 unescaped pipes) and clean inline code span
    const ecoRow = md
      .split('\n')
      .find((line) => line.includes('Scandinavian \\| Mainline'))!;
    expect(ecoRow).toBeDefined();
    const unescapedPipes = ecoRow.replace(/\\\|/g, '').match(/\|/g) ?? [];
    expect(unescapedPipes).toHaveLength(8);
    expect(ecoRow).toContain('| `B01\\|x` |');

    const posRow = md.split('\n').find((line) => line.includes('e4\\|y'))!;
    expect(posRow).toBeDefined();
    expect(posRow).toContain('| `e4\\|y` |');

    // Verify recent games row keeps exact unescaped column count (7 columns => 8 unescaped pipes)
    const recentRow = md
      .split('\n')
      .find((line) => line.includes('Club \\| Rapid'))!;
    expect(recentRow).toBeDefined();
    const recentUnescapedPipes = recentRow.replace(/\\\|/g, '').match(/\|/g) ?? [];
    expect(recentUnescapedPipes).toHaveLength(8);
  });
});
