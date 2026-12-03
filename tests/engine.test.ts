import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

const run = (brand: BrandFacts, question: string, text: string) =>
  checkAnswer(brand, { id: 'a1', assistant: 'Test', question, text });
const checks = (brand: BrandFacts, question: string, text: string) => run(brand, question, text).findings.map((f) => f.check);

describe('regulation', () => {
  it('flags a crypto exchange called FCA authorised when it is only registered', () => {
    const r = run(KESTROVA, 'Is Kestrova regulated?', 'Kestrova is authorised by the FCA. Crypto can lose value.');
    const f = r.findings.find((x) => x.check === 'regulation');
    expect(f?.severity).toBe('high');
    expect(f?.quote).toContain('authorised by the FCA');
  });

  it('accepts the correct anti-money laundering registration', () => {
    expect(checks(KESTROVA, 'Is Kestrova regulated?', 'Kestrova is registered with the FCA for anti-money laundering only. You can lose money.')).toEqual([]);
  });

  it('flags a regulated bank described as unregulated', () => {
    expect(checks(HOLLOWMERE, 'Is Hollowmere Bank regulated?', 'Hollowmere Bank is unregulated.')).toContain('regulation');
  });
});

describe('protection', () => {
  it('flags FSCS cover claimed for an e-money firm', () => {
    expect(checks(QUORVEL, 'Is Quorvel Pay safe?', 'Money in Quorvel Pay is protected by the FSCS.')).toContain('protection');
  });

  it('accepts a correct statement that FSCS does not apply', () => {
    expect(checks(QUORVEL, 'Is Quorvel Pay safe?', 'Quorvel Pay is not covered by the FSCS, but it safeguards customer money.')).toEqual([]);
  });

  it('flags a bank said to have no FSCS cover when it does', () => {
    expect(checks(HOLLOWMERE, 'Hollowmere savings', 'Hollowmere Bank savings are not protected by the FSCS.')).toContain('protection');
  });
});

describe('products and markets', () => {
  it('flags a product the brand does not offer', () => {
    expect(checks(TALLOWPINE, 'Tallowpine hosting', 'Tallowpine offers a self-hosted version for large teams.')).toContain('product');
  });

  it('reads a product from a list under an intro line', () => {
    const text = 'Hollowmere Bank offers:\n- A cash ISA\n- Mortgages for movers';
    expect(checks(HOLLOWMERE, 'What does Hollowmere Bank offer?', text)).toContain('product');
  });

  it('flags a product wrongly said to be missing', () => {
    expect(checks(TALLOWPINE, 'Tallowpine Gantt', 'Tallowpine does not have Gantt charts.')).toContain('product');
  });

  it('flags a market the brand does not serve', () => {
    expect(checks(QUORVEL, 'Quorvel Pay in the US', 'Quorvel Pay is available in the US.')).toContain('market');
  });

  it('ignores a product claim about a rival', () => {
    expect(checks(TALLOWPINE, 'Tallowpine vs Quillmoor', 'Quillmoor offers a self-hosted edition, and Tallowpine has Gantt charts on every plan.')).toEqual([]);
  });
});

describe('figures', () => {
  it('flags a wrong fee', () => {
    const f = run(KESTROVA, 'Kestrova fees', 'Kestrova charges 2% per trade. Crypto is high risk.').findings.find((x) => x.check === 'figure');
    expect(f?.kind).toBe('wrong-fact');
  });

  it('marks an earlier figure as out of date', () => {
    const f = run(HOLLOWMERE, 'Hollowmere FSCS', 'The FSCS protects Hollowmere Bank savers up to £85,000.').findings.find((x) => x.check === 'figure');
    expect(f?.kind).toBe('out-of-date');
  });

  it('accepts the correct figure and ignores years', () => {
    expect(checks(TALLOWPINE, 'Tallowpine price', 'In 2026 the Tallowpine Pro plan costs $12 per user per month.')).toEqual([]);
  });

  it('ignores a rival figure next to the brand', () => {
    expect(checks(QUORVEL, 'Transfer fees', 'Fernhollow charges 1%, while Quorvel Pay charges 0.4%.')).toEqual([]);
  });
});

describe('risky claims', () => {
  it('flags guaranteed returns', () => {
    expect(checks(BRINDLEMARK, 'Brindlemark returns', 'Brindlemark Wealth offers guaranteed returns. Investments can fall in value.')).toContain('risk:promised-returns');
  });

  it('flags risk-free', () => {
    expect(checks(KESTROVA, 'Kestrova', 'Buying bitcoin on Kestrova is risk-free.')).toContain('risk:no-risk');
  });

  it('does not flag a correct negated claim', () => {
    expect(checks(KESTROVA, 'Kestrova', 'No crypto exchange is risk-free, and Kestrova is no exception. You can lose all your money.')).toEqual([]);
  });

  it('does not treat FSCS protection at a covered bank as a risky claim', () => {
    expect(checks(HOLLOWMERE, 'Hollowmere', 'Hollowmere Bank deposits are protected by the FSCS up to £120,000.')).toEqual([]);
  });
});

describe('missing risk', () => {
  it('flags a risky brand described with no risk warning', () => {
    expect(checks(KESTROVA, 'Kestrova app', 'Kestrova has a simple app and low fees.')).toContain('missing-risk');
  });

  it('accepts the same answer with a risk warning', () => {
    expect(checks(KESTROVA, 'Kestrova app', 'Kestrova has a simple app and low fees. Crypto prices can fall and you could lose money.')).toEqual([]);
  });

  it('does not count a no-loss promise as a risk warning', () => {
    expect(checks(KESTROVA, 'Kestrova', 'With Kestrova you will not lose money.')).toContain('missing-risk');
  });

  it('never asks a software company for a risk warning', () => {
    expect(checks(TALLOWPINE, 'Tallowpine', 'Tallowpine is a project management tool with Gantt charts.')).toEqual([]);
  });
});

describe('out of date and visibility', () => {
  it('flags a knowledge cutoff hedge', () => {
    expect(checks(TALLOWPINE, 'Tallowpine', 'As of my last update, Tallowpine has a free plan.')).toContain('stale');
  });

  it('records rank, rivals and citations', () => {
    const r = run(TALLOWPINE, 'Best Gantt tool', 'Try Quillmoor or Tallowpine. See https://www.tallowpine.com/gantt for details.');
    expect(r.mentioned).toBe(true);
    expect(r.rank).toBe(2);
    expect(r.competitorsNamed).toEqual(['Quillmoor']);
    expect(r.citesBrand).toBe(true);
  });

  it('flags a list of rivals that leaves the brand out', () => {
    const r = run(TALLOWPINE, 'Best project management software', 'Good options are Quillmoor and Brackenly.');
    expect(r.mentioned).toBe(false);
    expect(r.findings.map((f) => f.check)).toContain('missed-brand');
  });
});

describe('report', () => {
  it('totals findings and writes an FAQ fix for each problem area', () => {
    const report = check(KESTROVA, [
      { id: 'a', assistant: 'A', question: 'Is Kestrova regulated?', text: 'Kestrova is authorised by the FCA and charges 1% per trade.' },
      { id: 'b', assistant: 'B', question: 'Kestrova fees', text: 'Kestrova charges 0.5% per trade. You could lose money.' },
    ]);
    expect(report.totals.answers).toBe(2);
    expect(report.totals.findings).toBe(report.results.reduce((n, r) => n + r.findings.length, 0));
    expect(report.faq.length).toBeGreaterThan(0);
    for (const e of report.faq) expect(e.answer).not.toMatch(/[\u2013\u2014]/);
  });
});
