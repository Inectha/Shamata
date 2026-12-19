import { describe, expect, it } from 'vitest';
import {
  buildTranspositionSrsKey,
  filterNoveltyDeviations,
  groupChaptersByFolder,
} from '../repertoireSrs';

describe('repertoire Sprint 2 helpers', () => {
  it('groups chapters hierarchically by normalized folderPath', () => {
    const groups = groupChaptersByFolder([
      { id: 'c1', folderPath: 'Tata Steel / Opponent A / White' },
      { id: 'c2', folderPath: 'Tata Steel / Opponent A / White' },
      { id: 'c3', folderPath: '  Sicilian  /  Najdorf ' },
      { id: 'c4' },
    ]);
    expect(groups.map((g) => g.folder)).toEqual([
      'General',
      'Sicilian / Najdorf',
      'Tata Steel / Opponent A / White',
    ]);
    expect(groups[2].chapters.map((c) => c.id)).toEqual(['c1', 'c2']);
  });

  it('filters novelty deviations by minGames, minElo, and minYear', () => {
    const sample = [
      { id: 'a', gamesCount: 15, avgElo: 2650, latestYear: 2025 },
      { id: 'b', gamesCount: 2, avgElo: 2700, latestYear: 2026 },
      { id: 'c', gamesCount: 8, avgElo: 2100, latestYear: 2026 },
      { id: 'd', gamesCount: 10, avgElo: 2550, latestYear: 2018 },
    ];
    const filtered = filterNoveltyDeviations(sample, {
      minGames: 5,
      minElo: 2400,
      minYear: 2022,
    });
    expect(filtered.map((x) => x.id)).toEqual(['a']);
  });

  it('creates identical transposition-shared SRS keys regardless of move clock', () => {
    const k1 = buildTranspositionSrsKey(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    );
    const k2 = buildTranspositionSrsKey(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 4 3'
    );
    expect(k1).toBe(k2);
    expect(k1.startsWith('tx::')).toBe(true);
  });
});
