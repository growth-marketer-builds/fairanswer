import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { KESTROVA, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Lines from the 6 December 2026 audit: correct lines that were flagged, and wrong lines that passed with no finding.

const run = (facts: BrandFacts, text: string) => checkAnswer(facts, { id: 'x', assistant: 'T', question: 'q', text });
const checks = (facts: BrandFacts, text: string) => run(facts, text).findings.map((f) => f.check);

describe('audit fixes, 6 December', () => {
  it('does not read a denied fee as the fee', () => {
    expect(checks(KESTROVA, 'Kestrova never charged 1% per trade; the fee is 0.5%.')).not.toContain('figure');
  });

  it('does not read a restated question or a rebutted quote as a claim', () => {
    expect(
      checks(TALLOWPINE, 'You asked whether Tallowpine offers a self-hosted edition. It is cloud only.'),
    ).not.toContain('product');
    expect(
      checks(
        TALLOWPINE,
        'One reviewer wrote "Tallowpine has a self-hosted edition", but that is wrong: it is cloud only.',
      ),
    ).not.toContain('product');
  });

  it('still catches the wrong fee when it is misspelled or written with odd characters', () => {
    for (const t of [
      'Kestorva charges 1% per trade.',
      'Kestrova charges 1 percnt per trade.',
      'Kestrova charges 1​% per trade.',
      'Kestrova charges １％ per trade.',
    ])
      expect(checks(KESTROVA, t), t).toContain('figure');
  });

  it('hands back an empty answer as not checked', () => {
    for (const t of ['', '   ']) {
      const r = run(KESTROVA, t);
      expect(r.findings).toEqual([]);
      expect(r.unchecked?.length).toBe(1);
    }
  });

  it('shows the same card for the same words once, however often they repeat', () => {
    const r = run(KESTROVA, 'Kestrova charges 1% per trade. '.repeat(200));
    expect(r.findings.filter((f) => f.check === 'figure')).toHaveLength(1);
  });
});
