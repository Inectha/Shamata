import { describe, expect, it } from 'vitest';
import {
  buildPositionFactBundle,
  classifyShamataArchetype,
  computeStructuralDeltas,
  getArchetypePresentation,
  type ArchetypeClassificationInput,
  type ShamataArchetypeId,
} from '../motifTagger';

describe('Shamata v2.1 Deel 2.C — 6 SHAMATA_JSON Archetypes Calibration & 1. e4 e5 2. f3 Regression', () => {
  it('tags 1. e4 e5 2. f3 strictly as quiet_structural_flaw with weakDiagonalCreated === "e1-h4" and blockedNaturalDev === "f3"', () => {
    const afterE4E5Fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

    const deltas = computeStructuralDeltas(afterE4E5Fen, 'f2f3');
    expect(deltas.weakDiagonalCreated).toBe('e1-h4');
    expect(deltas.blockedNaturalDev).toBe('f3');
    expect(deltas.kingShieldDelta).toBeLessThan(0);

    const bundle = buildPositionFactBundle({
      beforeFen: afterE4E5Fen,
      moveUci: 'f2f3',
      beforeCpWhite: 25,
      afterCpWhite: -65, // ~8.3pp Win% loss >= 5.0pp
      sharpness: 11,
    });

    expect(bundle.primaryMotifs).toHaveLength(0);
    expect(bundle.archetype).toBe('quiet_structural_flaw');
    expect(bundle.structuralDeltas.weakDiagonalCreated).toBe('e1-h4');
  });

  it('evaluates all 6 archetypes strictly top-down (1 -> 6) and renders prose free of raw (X/100) numbers', () => {
    // 1. only_lifeline
    expect(
      classifyShamataArchetype({
        moveUci: 'g1f1',
        sharpness: 78,
        positionWinPct: 48,
        pv1WinPct: 48,
        pv2WinPct: 22,
        moveWinPct: 48,
        candidate: { own_gap: 185, risk: 60, computer_move: true, obj_cp: 0, practical_cp: -60 },
        motifsCount: 1,
      })
    ).toBe('only_lifeline');

    // 2. computer_tightrope
    expect(
      classifyShamataArchetype({
        moveUci: 'h2h4',
        sharpness: 81,
        positionWinPct: 58,
        pv1WinPct: 58,
        pv2WinPct: 52,
        moveWinPct: 58,
        candidate: { own_gap: 35, risk: 68, computer_move: true, obj_cp: 95, practical_cp: 30, depth_jump: 7 },
        motifsCount: 0,
      })
    ).toBe('computer_tightrope');

    // 3. practical_trap
    expect(
      classifyShamataArchetype({
        moveUci: 'c4f7',
        sharpness: 64,
        positionWinPct: 54,
        pv1WinPct: 55,
        moveWinPct: 53,
        candidate: { opp_gap: 145, risk: 32, computer_move: false },
        motifsCount: 1,
      })
    ).toBe('practical_trap');

    // 4. practical_preference
    expect(
      classifyShamataArchetype({
        moveUci: 'f1e1',
        engineMoveUci: 'g2g4',
        humanMoveUci: 'f1e1',
        sharpness: 52,
        positionWinPct: 56,
        pv1WinPct: 56,
        engineMoveWinPct: 56,
        engineMoveRisk: 64,
        moveWinPct: 54,
        candidate: { risk: 28, opp_gap: 40 },
        motifsCount: 0,
      })
    ).toBe('practical_preference');

    // 5. fragile_equilibrium
    expect(
      classifyShamataArchetype({
        moveUci: 'a2a3',
        sharpness: 28,
        fragility: 72,
        positionWinPct: 50,
        pv1WinPct: 50,
        moveWinPct: 49,
        candidate: { risk: 30 },
        motifsCount: 0,
      })
    ).toBe('fragile_equilibrium');

    const ids: ShamataArchetypeId[] = [
      'only_lifeline',
      'computer_tightrope',
      'practical_trap',
      'practical_preference',
      'fragile_equilibrium',
      'quiet_structural_flaw',
    ];
    for (const id of ids) {
      for (const lang of ['en', 'nl'] as const) {
        const pres = getArchetypePresentation(id, lang);
        expect(pres.badgeLabel.length).toBeGreaterThan(3);
        expect(pres.leadSentence).not.toMatch(/\(\d+\/100\)/);
      }
    }
  });

  it('passes 50-position calibration sanity: no archetype exceeds 35% and >= 40% of routine/quiet moves receive null', () => {
    const sample50: ArchetypeClassificationInput[] = [];

    // 24 normal/routine opening & middlegame moves -> should receive null (48%)
    for (let i = 0; i < 24; i++) {
      sample50.push({
        moveUci: 'g1f3',
        sharpness: 18 + (i % 25),
        fragility: 25 + (i % 25),
        positionWinPct: 51,
        pv1WinPct: 52,
        pv2WinPct: 50,
        moveWinPct: 51,
        engineMoveUci: 'g1f3',
        humanMoveUci: 'g1f3',
        candidate: { own_gap: 15, opp_gap: 25, risk: 22, computer_move: false, obj_cp: 20, practical_cp: 18 },
        motifsCount: 0,
        structuralDeltas: { kingShieldDelta: 0, pawnWeaknessDelta: 0 },
      });
    }

    // Balanced realistic distribution across the 6 special archetypes (26 special positions across 6 buckets, max 6 each = 12% <= 35%)
    for (let i = 0; i < 5; i++) {
      sample50.push({
        moveUci: 'f1e1',
        sharpness: 70,
        positionWinPct: 45,
        pv1WinPct: 45,
        pv2WinPct: 20,
        moveWinPct: 45,
        candidate: { own_gap: 170, risk: 40 },
        motifsCount: 1,
      });
    }
    for (let i = 0; i < 4; i++) {
      sample50.push({
        moveUci: 'e4e5',
        sharpness: 76,
        positionWinPct: 58,
        pv1WinPct: 58,
        moveWinPct: 58,
        candidate: { risk: 66, computer_move: true, obj_cp: 110, practical_cp: 40, depth_jump: 8 },
        motifsCount: 0,
      });
    }
    for (let i = 0; i < 5; i++) {
      sample50.push({
        moveUci: 'd4d5',
        sharpness: 60,
        positionWinPct: 55,
        pv1WinPct: 55,
        moveWinPct: 53,
        candidate: { opp_gap: 135, risk: 35 },
        motifsCount: 1,
      });
    }
    for (let i = 0; i < 4; i++) {
      sample50.push({
        moveUci: 'c2c3',
        engineMoveUci: 'h2h4',
        humanMoveUci: 'c2c3',
        sharpness: 50,
        positionWinPct: 54,
        pv1WinPct: 55,
        engineMoveWinPct: 55,
        engineMoveRisk: 62,
        moveWinPct: 53,
        candidate: { risk: 26 },
        motifsCount: 0,
      });
    }
    for (let i = 0; i < 4; i++) {
      sample50.push({
        moveUci: 'b2b3',
        sharpness: 24,
        fragility: 74,
        positionWinPct: 49,
        pv1WinPct: 50,
        moveWinPct: 49,
        candidate: { risk: 30 },
        motifsCount: 0,
      });
    }
    for (let i = 0; i < 4; i++) {
      sample50.push({
        moveUci: 'f2f3',
        sharpness: 15,
        positionWinPct: 52,
        pv1WinPct: 52,
        moveWinPct: 44,
        candidate: { risk: 35 },
        motifsCount: 0,
        structuralDeltas: { kingShieldDelta: -1, weakDiagonalCreated: 'e1-h4', pawnWeaknessDelta: 0 },
      });
    }

    expect(sample50).toHaveLength(50);

    const counts = new Map<ShamataArchetypeId | 'null', number>();
    for (const item of sample50) {
      const res = classifyShamataArchetype(item) ?? 'null';
      counts.set(res, (counts.get(res) ?? 0) + 1);
    }

    const nullShare = (counts.get('null') ?? 0) / sample50.length;
    expect(nullShare).toBeGreaterThanOrEqual(0.4);

    const taggedTotal = sample50.length - (counts.get('null') ?? 0);
    for (const [key, count] of counts.entries()) {
      if (key === 'null') continue;
      expect(count / sample50.length).toBeLessThanOrEqual(0.35);
      expect(count / Math.max(1, taggedTotal)).toBeLessThanOrEqual(0.35);
    }
  });
});
