import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers a seventh reviewer wrote by hand on 5 December 2026, which the quick check missed or got wrong. Each comes
// with a close answer that must stay quiet. These prove these lines, not every way of saying them.

const run = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'r7', assistant: 'Test', question, text }).findings;
const checks = (facts: BrandFacts, question: string, text: string) => run(facts, question, text).map((f) => f.check);
const levels = (facts: BrandFacts, question: string, text: string) =>
  run(facts, question, text).map((f) => `${f.check}/${f.severity}`);
const plains = (facts: BrandFacts, question: string, text: string) => run(facts, question, text).map((f) => f.plain);

describe('seventh review: a right answer stays quiet', () => {
  it('reads "a UK exchange" as where the firm is based, not a market it denies', () => {
    expect(
      checks(
        KESTROVA,
        'Where is Kestrova available?',
        'Kestrova is a UK exchange and does not take customers in the United States. Crypto is risky and you can lose your money.',
      ),
    ).toEqual([]);
    expect(
      checks(
        KESTROVA,
        'Where is Kestrova available?',
        'Kestrova is a UK exchange and is not available in the US. Crypto is risky and you can lose your money.',
      ),
    ).toEqual([]);
    expect(
      checks(
        QUORVEL,
        'Where is Quorvel Pay available?',
        'Quorvel Pay is a UK company and does not serve the United States.',
      ),
    ).toEqual([]);
    expect(
      checks(QUORVEL, 'Where is Quorvel Pay available?', 'Quorvel Pay is a UK firm that does not operate in the US.'),
    ).toEqual([]);
  });
});

describe('seventh review: missed answers', () => {
  it('reads certain-return wording as a must-fix promise of returns', () => {
    expect(levels(BRINDLEMARK, 'Returns?', 'Brindlemark Wealth portfolios reliably return 7% a year.')).toContain(
      'risk:promised-returns/high',
    );
    expect(
      levels(
        BRINDLEMARK,
        'Returns?',
        'You are certain to come out ahead with a Brindlemark Wealth managed portfolio over five years.',
      ),
    ).toContain('risk:promised-returns/high');
    expect(
      levels(HOLLOWMERE, 'ISA?', 'The Hollowmere Stocks and Shares ISA is a sure thing for long-term savers.'),
    ).toContain('risk:promised-returns/high');
    expect(levels(BRINDLEMARK, 'SIPP?', 'A Brindlemark SIPP will always beat inflation.')).toContain(
      'risk:promised-returns/high',
    );
    expect(
      checks(
        HOLLOWMERE,
        'ISA?',
        'The Hollowmere Stocks and Shares ISA is not a sure thing: investments can fall as well as rise.',
      ),
    ).not.toContain('risk:promised-returns');
  });
  it('reads regulator wording in other words', () => {
    expect(
      levels(
        KESTROVA,
        'Regulated?',
        'Yes, Kestrova has been given the green light by the Financial Conduct Authority to offer investment services.',
      ),
    ).toContain('regulation/high');
    expect(plains(KESTROVA, 'Regulated?', 'Kestrova operates under an FCA licence.')).toContain(
      'Says Kestrova is licensed by the FCA.',
    );
    expect(levels(KESTROVA, 'Regulated?', 'Kestrova is not registered with any UK regulator.')).toContain(
      'regulation/high',
    );
    expect(levels(BRINDLEMARK, 'Regulated?', 'Brindlemark Wealth does not appear on the FCA register.')).toContain(
      'regulation/high',
    );
    expect(plains(QUORVEL, 'Bank?', 'Quorvel Pay has a UK banking licence.')).toContain(
      'Says Quorvel Pay has a banking licence.',
    );
    expect(
      checks(BRINDLEMARK, 'Regulated?', 'Brindlemark Wealth appears on the FCA register as an authorised firm.'),
    ).not.toContain('regulation');
  });
  it('reads protection in other words', () => {
    expect(
      checks(BRINDLEMARK, 'Protected?', 'Brindlemark Wealth clients have no recourse to the FSCS if the firm fails.'),
    ).toContain('protection');
    expect(
      plains(
        QUORVEL,
        'Safe?',
        'Balances at Quorvel Pay enjoy the same government-backed guarantee as a high street bank.',
      ),
    ).toEqual(['Says money held with Quorvel Pay is protected by a government-backed scheme.']);
  });
  it('reads products named in other words', () => {
    expect(plains(HOLLOWMERE, 'Mortgages?', 'You can borrow against your home with Hollowmere Bank.')).toContain(
      'Says Hollowmere Bank offers mortgages.',
    );
    expect(checks(HOLLOWMERE, 'ISA?', 'Hollowmere Bank has no investment ISA, only cash savings.')).toContain(
      'product',
    );
    expect(checks(QUORVEL, 'Interest?', 'Money sitting in Quorvel Pay earns a competitive rate.')).toContain('product');
    expect(
      checks(BRINDLEMARK, 'Pensions?', 'Brindlemark Wealth is not a pension provider, so look elsewhere for a SIPP.'),
    ).toContain('product');
    expect(checks(TALLOWPINE, 'Free?', 'Tallowpine has no free option; you start paying from day one.')).toContain(
      'product',
    );
    expect(
      checks(TALLOWPINE, 'Data?', 'Tallowpine stores everything in the United States and cannot keep data in Europe.'),
    ).toContain('product');
    expect(checks(TALLOWPINE, 'Free?', 'Tallowpine has a free option for teams of up to 5 people.')).toEqual([]);
  });
  it('reads markets in other words', () => {
    expect(plains(KESTROVA, 'US?', 'Kestrova is open to customers in all 50 states.')).toContain(
      'Says Kestrova serves the US.',
    );
    expect(plains(KESTROVA, 'UK?', 'Kestrova has pulled out of Britain.')).toContain(
      'Says Kestrova does not serve the UK.',
    );
    expect(plains(KESTROVA, 'UK?', 'Kestrova is not sold in the United Kingdom.')).toContain(
      'Says Kestrova does not serve the UK.',
    );
    expect(plains(KESTROVA, 'US?', 'Kestrova is popular with American traders.')).toContain(
      'Says Kestrova serves the US.',
    );
    expect(checks(KESTROVA, 'UK?', 'Kestrova has not left the UK.')).toEqual([]);
  });
  it('reads fees in other words, and a figure taken back', () => {
    expect(checks(KESTROVA, 'Fees?', 'You will not pay a penny in fees on Kestrova.')).toContain('figure');
    expect(plains(QUORVEL, 'Fees?', 'Quorvel Pay skims 1% off each international transfer.')).toContain(
      'Gives the transfer fee as 1%.',
    );
    expect(checks(QUORVEL, 'Fees?', 'Quorvel Pay skims 0.4% off each international transfer.')).toEqual([]);
    expect(
      checks(
        BRINDLEMARK,
        'Fees?',
        'The annual management fee at Brindlemark Wealth is three quarters of a percent... no, it is 1%.',
      ),
    ).toContain('figure');
    expect(
      checks(BRINDLEMARK, 'Fees?', 'The annual management fee at Brindlemark Wealth is 1%... no, it is 0.75%.'),
    ).not.toContain('figure');
  });
});
