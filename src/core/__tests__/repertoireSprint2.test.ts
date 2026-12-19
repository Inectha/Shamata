import { describe, expect, it } from 'vitest';
import { addMoveAtNode, createEmptyGameTree, setNodeComment } from '../gameTree';
import {
  buildTranspositionSrsKey,
  extractRepertoireDecisionNodes,
  filterNoveltyDeviations,
  groupChaptersByFolder,
  mergePgnIntoTree,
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

  it('filters negative NAG moves (?, ??, ?!) from expectedSans and formats Black custom-FEN start as N...san', () => {
    const t0 = createEmptyGameTree();
    const t1 = addMoveAtNode(t0, t0.rootId, 'e2', 'e4')!;
    const t2 = addMoveAtNode(t1, t0.rootId, 'f2', 'f3')!;
    const f3Id = t2.currentNodeId;
    const withNag = {
      ...t2,
      nodes: {
        ...t2.nodes,
        [f3Id]: { ...t2.nodes[f3Id], nags: [2] }, // 1. f3?
      },
    };
    const cards = extractRepertoireDecisionNodes({ id: 'ch1', side: 'w' }, withNag);
    expect(cards[0].expectedSans).toEqual(['e4']);

    const blackFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 15';
    const tb0 = createEmptyGameTree(blackFen);
    const tb1 = addMoveAtNode(tb0, tb0.rootId, 'c7', 'c5')!;
    const tb2 = addMoveAtNode(tb1, tb1.currentNodeId, 'g1', 'f3')!;
    const tb3 = addMoveAtNode(tb2, tb2.currentNodeId, 'd7', 'd6')!;
    const blackCards = extractRepertoireDecisionNodes({ id: 'ch2', side: 'b' }, tb3);
    expect(blackCards[1].pathSan).toBe('15...c5 16.Nf3');
  });

  it('preserves NAGs and comments when mergePgnIntoTree inserts new moves or fills empty comments', () => {
    const t0 = createEmptyGameTree();
    const t1 = addMoveAtNode(t0, t0.rootId, 'e2', 'e4')!;
    const e4Id = t1.currentNodeId;
    const t2 = addMoveAtNode(t1, e4Id, 'e7', 'e5')!;
    const e5Id = t2.currentNodeId;
    const base = setNodeComment(t2, e4Id, 'Keep existing e4 comment');

    const extraPgn = '1. e4 {Incoming e4 comment} e5 {Fill e5 comment} $1 (1... c5 $1 {Sicilian sideline})';
    const result = mergePgnIntoTree(base, extraPgn);

    expect(result.ok).toBe(true);
    expect(result.addedMoves).toBe(1);

    // Existing non-empty comment is preserved
    expect(result.tree.nodes[e4Id].comment).toBe('Keep existing e4 comment');
    // Existing empty comment is filled from incoming PGN
    expect(result.tree.nodes[e5Id].comment).toBe('Fill e5 comment');
    expect(result.tree.nodes[e5Id].nags).toEqual([1]);

    // Newly inserted sideline move keeps both NAGs and comment
    const e4Children = result.tree.nodes[e4Id].children.map((id) => result.tree.nodes[id]);
    const c5Node = e4Children.find((n) => n.san === 'c5');
    expect(c5Node).toBeDefined();
    expect(c5Node?.comment).toBe('Sicilian sideline');
    expect(c5Node?.nags).toEqual([1]);
  });
});
