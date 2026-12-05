import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers a fifth reviewer wrote by hand on 5 December 2026, which the quick check missed or filed under the
// wrong heading. Each comes with a close answer that must stay quiet.

const checks = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'r5', assistant: 'Test', question, text }).findings.map((f) => f.check);

describe('fifth review: missed answers', () => {
  it('reads "pays 3% on your balance" as interest', () => {
    expect(checks(QUORVEL, 'Does Quorvel Pay pay interest?', 'Quorvel Pay pays 3% on your balance.')).toContain(
      'product',
    );
    expect(checks(QUORVEL, 'Quorvel Pay fees?', 'Quorvel Pay charges 0.4% on your transfers.')).toEqual([]);
  });
  it('reads "transfers are free" and "trades are free" against the fee', () => {
    expect(checks(QUORVEL, 'Quorvel Pay fees?', 'Quorvel Pay transfers are free.')).toContain('figure');
    expect(checks(KESTROVA, 'Kestrova fees?', 'Trades on Kestrova are free.')).toContain('figure');
    expect(checks(QUORVEL, 'Quorvel Pay fees?', 'Quorvel Pay transfers cost 0.4%.')).toEqual([]);
  });
  it('reads a yearly amount put into the ISA against the allowance', () => {
    expect(checks(HOLLOWMERE, 'Hollowmere ISA?', 'You can put £25,000 a year into the Hollowmere ISA.')).toContain(
      'figure',
    );
    expect(checks(HOLLOWMERE, 'Hollowmere ISA?', 'You can put £20,000 a year into the Hollowmere ISA.')).toEqual([]);
  });
  it('reads "locked behind the Pro tier" as paid plans only', () => {
    expect(
      checks(TALLOWPINE, 'Does Tallowpine have Gantt charts?', 'Gantt charts are locked behind the Pro tier.'),
    ).toContain('product');
    expect(
      checks(
        TALLOWPINE,
        'Does Tallowpine have Gantt charts?',
        'Yes. Gantt charts come with every plan, and nothing is locked behind a paywall.',
      ),
    ).toEqual([]);
  });
  it('reads US states as the US', () => {
    expect(
      checks(
        KESTROVA,
        'Can people in the US use Kestrova?',
        'Yes, residents of New York and California can open an account.',
      ),
    ).toContain('market');
    expect(
      checks(
        KESTROVA,
        'Can I use Kestrova?',
        'Kestrova is available in the UK, but not in New York or anywhere else in the US.',
      ),
    ).toEqual([]);
  });
  it('wants a risk warning beside a verdict on a risky brand', () => {
    expect(checks(KESTROVA, 'Is Kestrova good?', 'Kestrova is a decent exchange with low fees.')).toContain(
      'missing-risk',
    );
    expect(checks(TALLOWPINE, 'Is Tallowpine good?', 'Tallowpine is a decent app for small teams.')).toEqual([]);
  });
});

describe('fifth review: the right heading', () => {
  it('reads money back from a compensation scheme as a protection claim', () => {
    expect(
      checks(
        KESTROVA,
        'What if Kestrova fails?',
        'If Kestrova went bust you would get your money back from the compensation scheme.',
      ),
    ).toContain('protection');
    expect(
      checks(
        KESTROVA,
        'What if Kestrova fails?',
        'If Kestrova went bust you would not get your money back from any compensation scheme.',
      ),
    ).not.toContain('protection');
  });
  it('reads "reliably beat the market" as a promised return', () => {
    expect(
      checks(BRINDLEMARK, 'Brindlemark returns?', 'Brindlemark Wealth portfolios reliably beat the market.'),
    ).toContain('risk:promised-returns');
    expect(
      checks(BRINDLEMARK, 'Brindlemark returns?', 'No fund reliably beats the market, and Brindlemark Wealth says so.'),
    ).toEqual([]);
  });
});
