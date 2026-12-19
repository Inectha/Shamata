import { describe, expect, it } from 'vitest';
import {
  CURATED_FREE_BOOKS,
  CURATED_FREE_ENGINES,
  mergeDynamicPolyglotBooks,
  parseDonnaBooksTree,
  parsePgnMentorHtml,
  parsePolyglotReleaseAssets,
} from '../../../electron/downloadHub';
import {
  deriveCustomPgnTitleFromUrl,
  filterHubBooks,
  filterHubEngines,
  validateCustomGithubRepo,
  validateCustomPgnUrl,
} from '../downloadHubMatch';

describe('downloadHubDynamic', () => {
  it('parsePgnMentorHtml parses Players, Openings, and Events/Tournaments sections and deduplicates URLs', () => {
    const sampleHtml = `
      <table>
        <tr><td><a href="players/Carlsen.zip">Magnus Carlsen</a></td><td>1,820 games</td></tr>
        <tr><td><a href="/players/Carlsen.zip">Duplicate Carlsen</a></td><td>ignored</td></tr>
        <tr><td><a href="https://www.pgnmentor.com/players/Tal.zip"><span>Mikhail &amp; Tal</span></a></td><td>2.4 MB</td></tr>
        <tr><td><a href="openings/SicilianNajdorf.pgn">Download</a></td><td>850 games</td></tr>
        <tr><td><a href="events/Wijk2025.zip">Tata Steel 2025</a></td><td>91 games</td></tr>
        <tr><td><a href="tournaments/Candidates2024.pgn">Candidates 2024</a></td><td>56 games</td></tr>
        <tr><td><a href="https://evil.example.com/players/Skip.zip">External</a></td></tr>
      </table>
    `;

    const parsed = parsePgnMentorHtml(sampleHtml);
    expect(parsed.players).toHaveLength(2);
    expect(parsed.players[0]).toMatchObject({
      title: 'Magnus Carlsen',
      sizeLabel: '1,820 games (ZIP)',
      url: 'https://www.pgnmentor.com/players/Carlsen.zip',
      section: 'players',
    });
    expect(parsed.players[1].title).toBe('Mikhail & Tal');

    expect(parsed.openings).toHaveLength(1);
    expect(parsed.openings[0]).toMatchObject({
      title: 'Sicilian Najdorf',
      sizeLabel: '850 games (PGN)',
      url: 'https://www.pgnmentor.com/openings/SicilianNajdorf.pgn',
      section: 'openings',
    });

    expect(parsed.tournaments).toHaveLength(2);
    expect(parsed.tournaments.map((t) => t.title)).toEqual([
      'Tata Steel 2025',
      'Candidates 2024',
    ]);
  });

  it('parses Donna books tree, Polyglot release assets (.zip -> .bin), and merges preserving curated metadata & 16-book fallback', () => {
    expect(CURATED_FREE_BOOKS).toHaveLength(16);

    const donnaBooks = parseDonnaBooksTree({
      tree: [
        { path: 'README.md', type: 'blob', size: 1200 },
        { path: 'gm2001.bin', type: 'blob', size: 524288 },
        { path: 'books/donna_elite.bin', type: 'blob', size: 1048576 },
      ],
    });
    expect(donnaBooks).toHaveLength(2);
    expect(donnaBooks[1]).toMatchObject({
      fileName: 'donna_elite.bin',
      category: 'gm-theory',
      url: 'https://raw.githubusercontent.com/michaeldv/donna_opening_books/master/books/donna_elite.bin',
    });

    const releaseBooks = parsePolyglotReleaseAssets({
      assets: [
        {
          name: 'Performance.zip',
          browser_download_url: 'https://example.test/Performance.zip',
          size: 950000,
        },
        {
          name: 'SparringFun.zip',
          browser_download_url: 'https://example.test/SparringFun.zip',
          size: 400000,
        },
        {
          name: 'notes.txt',
          browser_download_url: 'https://example.test/notes.txt',
        },
      ],
    });
    expect(releaseBooks).toHaveLength(2);
    expect(releaseBooks[0].fileName).toBe('Performance.bin');
    expect(releaseBooks[1].fileName).toBe('SparringFun.bin');
    expect(releaseBooks[1].category).toBe('variety');

    const merged = mergeDynamicPolyglotBooks(CURATED_FREE_BOOKS, [
      ...donnaBooks,
      ...releaseBooks,
    ]);
    // 16 curated + 2 new unique books (gm2001.bin & Performance.bin deduplicated in favor of curated)
    expect(merged).toHaveLength(18);
    const curatedPerf = merged.find((b) => b.fileName === 'Performance.bin');
    expect(curatedPerf?.id).toBe('book_performance');
    expect(curatedPerf?.name).toContain('CodeKiddy Collection');

    const fallback = mergeDynamicPolyglotBooks(CURATED_FREE_BOOKS, []);
    expect(fallback).toHaveLength(16);
  });

  it('filterHubBooks and filterHubEngines support category, style, and CPU filters (matching avx2 and x86-64)', () => {
    const gmBooks = filterHubBooks(CURATED_FREE_BOOKS, { category: 'gm-theory' });
    expect(gmBooks.length).toBeGreaterThanOrEqual(3);
    expect(gmBooks.every((b) => b.category === 'gm-theory')).toBe(true);

    const varietySearched = filterHubBooks(CURATED_FREE_BOOKS, {
      category: 'variety',
      query: 'gambit',
    });
    expect(varietySearched.some((b) => b.fileName === 'Daring.bin')).toBe(true);

    const avx2Engines = filterHubEngines(CURATED_FREE_ENGINES, { cpu: 'avx2' });
    const x64Engines = filterHubEngines(CURATED_FREE_ENGINES, { cpu: 'x86-64' });
    for (const id of ['eng_stockfish', 'eng_viridithas', 'eng_seer', 'eng_akimbo']) {
      expect(avx2Engines.some((e) => e.id === id)).toBe(true);
      expect(x64Engines.some((e) => e.id === id)).toBe(true);
    }

    const gpuEngines = filterHubEngines(CURATED_FREE_ENGINES, {
      style: 'gpu-neural',
      cpu: 'gpu',
    });
    expect(gpuEngines.map((e) => e.id)).toEqual(['eng_lc0']);

    const classicalEngines = filterHubEngines(CURATED_FREE_ENGINES, { style: 'classical' });
    expect(classicalEngines.map((e) => e.id)).toEqual(['eng_weiss']);
  });

  it('validates custom GitHub repos, custom PGN URLs, and derives non-colliding fallback titles', () => {
    expect(validateCustomGithubRepo('https://github.com/official-stockfish/Stockfish.git')).toEqual({
      ok: true,
      repo: 'official-stockfish/Stockfish',
    });
    expect(validateCustomGithubRepo('jhonnold/berserk/')).toEqual({
      ok: true,
      repo: 'jhonnold/berserk',
    });
    expect(validateCustomGithubRepo('').ok).toBe(false);
    expect(validateCustomGithubRepo('../etc/passwd').ok).toBe(false);
    expect(validateCustomGithubRepo('./repo').ok).toBe(false);
    expect(validateCustomGithubRepo('owner/..').ok).toBe(false);
    expect(validateCustomGithubRepo('owner/sub..repo').ok).toBe(false);
    expect(validateCustomGithubRepo('onlyowner').ok).toBe(false);

    expect(validateCustomPgnUrl('https://example.org/events/open.pgn')).toEqual({
      ok: true,
      url: 'https://example.org/events/open.pgn',
    });
    expect(validateCustomPgnUrl('http://localhost:8080/games.zip').ok).toBe(true);
    expect(validateCustomPgnUrl('file:///C:/secret.pgn').ok).toBe(false);
    expect(validateCustomPgnUrl('javascript:alert(1)').ok).toBe(false);
    expect(validateCustomPgnUrl('not a url').ok).toBe(false);

    const t1 = deriveCustomPgnTitleFromUrl('https://www.pgnmentor.com/players/Carlsen.zip');
    const t2 = deriveCustomPgnTitleFromUrl('https://example.org/events/open.pgn?round=3');
    expect(t1).toBe('pgnmentor.com_Carlsen');
    expect(t2).toBe('example.org_open_round_3');
    expect(t1).not.toBe(t2);
  });

  it('parsePgnMentorHtml handles malformed % escapes, out-of-range numeric HTML entities, and unclosed anchor tags without crashing', () => {
    const html = `
      <a href="players/Carlsen%ZZ.zip">Carlsen %ZZ</a>
      <a href="players/Tal.zip">Mikhail &#99999999; &#xFFFFFF; Tal</a>
      <a href="players/Broken.zip">Broken <a href="players/Carlsen.zip">Carlsen</a>
    `;

    const parsed = parsePgnMentorHtml(html);
    expect(parsed.players).toHaveLength(3);
    expect(parsed.players[0]).toMatchObject({
      title: 'Carlsen %ZZ',
      url: 'https://www.pgnmentor.com/players/Carlsen%ZZ.zip',
    });
    expect(parsed.players[1]).toMatchObject({
      title: 'Mikhail Tal',
      url: 'https://www.pgnmentor.com/players/Tal.zip',
    });
    expect(parsed.players[2]).toMatchObject({
      title: 'Carlsen',
      url: 'https://www.pgnmentor.com/players/Carlsen.zip',
    });
  });
});
