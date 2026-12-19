import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n';

const MOJIBAKE_PATTERNS = ['â€', 'Ã©', 'Ã¨', 'Ã«', 'Ã¶'];

describe('i18n TRANSLATIONS parity & encoding hygiene', () => {
  const enEntries = Object.entries(TRANSLATIONS.en) as Array<[string, string]>;
  const nlEntries = Object.entries(TRANSLATIONS.nl) as Array<[string, string]>;
  const enKeys = new Set(enEntries.map(([k]) => k));
  const nlKeys = new Set(nlEntries.map(([k]) => k));

  it('has 100% matching key sets between EN and NL', () => {
    const missingInNl = [...enKeys].filter((k) => !nlKeys.has(k)).sort();
    const missingInEn = [...nlKeys].filter((k) => !enKeys.has(k)).sort();

    expect(missingInNl).toEqual([]);
    expect(missingInEn).toEqual([]);
  });

  it('contains zero empty or whitespace-only translation values', () => {
    const emptyEn = enEntries.filter(([, v]) => typeof v !== 'string' || v.trim().length === 0).map(([k]) => k);
    const emptyNl = nlEntries.filter(([, v]) => typeof v !== 'string' || v.trim().length === 0).map(([k]) => k);

    expect(emptyEn).toEqual([]);
    expect(emptyNl).toEqual([]);
  });

  it('contains zero UTF-8 mojibake sequences in EN or NL', () => {
    const findMojibake = (entries: Array<[string, string]>) =>
      entries
        .filter(([, v]) => MOJIBAKE_PATTERNS.some((pat) => v.includes(pat)))
        .map(([k, v]) => `${k}: ${v}`);

    expect(findMojibake(enEntries)).toEqual([]);
    expect(findMojibake(nlEntries)).toEqual([]);
  });
});
