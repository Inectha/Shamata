import { describe, expect, it } from 'vitest';
import { HELP_MANUAL_CHAPTERS } from '../helpContent';

describe('Technical In-App User Guide — EN/NL Parity & Theme Hygiene', () => {
  it('maintains 100% chapter, group, diagram, and block parity across English and Dutch', () => {
    const en = HELP_MANUAL_CHAPTERS.en;
    const nl = HELP_MANUAL_CHAPTERS.nl;

    expect(en.length).toBe(14);
    expect(nl.length).toBe(en.length);

    for (let i = 0; i < en.length; i++) {
      expect(nl[i].id).toBe(en[i].id);
      expect(nl[i].group).toBe(en[i].group);
      expect(nl[i].blocks.length).toBe(en[i].blocks.length);

      for (let b = 0; b < en[i].blocks.length; b++) {
        const eb = en[i].blocks[b];
        const nb = nl[i].blocks[b];
        expect(nb.audience).toBe(eb.audience);
        expect(nb.diagram?.id).toBe(eb.diagram?.id);
        expect(nb.controls?.length ?? 0).toBe(eb.controls?.length ?? 0);
        expect(nb.steps?.length ?? 0).toBe(eb.steps?.length ?? 0);
        expect(nb.table?.rows.length ?? 0).toBe(eb.table?.rows.length ?? 0);
      }
    }
  });
});
