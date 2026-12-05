import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers an eleventh reviewer wrote by hand on 5 December 2026, and the same ideas in other words written after
// that review. The review found a fee or team total worked out wrong in money, a return or safety promise in new
// words, protection said to have no limit, a rate said as a fraction in words, a fee said differently to buy and to
// sell, a lower SOC 2 report, and two cards in one sentence with the same words. These prove these lines, not
// every way of saying them.

const BRANDS: Record<string, BrandFacts> = { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE };
const run = (brand: string, question: string, text: string) =>
  checkAnswer(BRANDS[brand]!, { id: 'r11', assistant: 'Test', question, text }).findings.filter(
    (f) => f.check !== 'missing-risk',
  );

/** Wrong or risky lines, with the check that must name each one. */
const CATCH: [string, string, string, string][] = [
  ['QUORVEL', 'How much?', 'Sending \u00a31,000 abroad with Quorvel Pay costs \u00a340.', 'figure'],
  ['BRINDLEMARK', 'Fees?', "On \u00a3100,000 Brindlemark's yearly fee comes to \u00a32,000.", 'figure'],
  ['KESTROVA', 'Fees?', 'Buying \u00a32,000 of bitcoin on Kestrova costs \u00a330 in fees.', 'figure'],
  ['HOLLOWMERE', 'Fees?', 'On a \u00a340,000 ISA the Hollowmere platform fee is \u00a3400 a year.', 'figure'],
  ['QUORVEL', 'Fees?', 'Moving \u00a310,000 through Quorvel Pay costs \u00a3400 in fees.', 'figure'],
  ['QUORVEL', 'Fees?', "Quorvel Pay's fee on a \u00a3200 transfer is \u00a38.", 'figure'],
  ['BRINDLEMARK', 'Fees?', "Brindlemark's fee on \u00a310,000 is \u00a3750 a year.", 'figure'],
  ['KESTROVA', 'Fees?', 'A \u00a35,000 trade on Kestrova will cost you \u00a3100 in fees.', 'figure'],
  ['KESTROVA', 'Fees?', 'Kestrova would charge \u00a350 on a \u00a31,000 buy.', 'figure'],
  [
    'BRINDLEMARK',
    'Fees?',
    'A \u00a350,000 Brindlemark portfolio pays \u00a31,000 a year in management fees.',
    'figure',
  ],
  [
    'HOLLOWMERE',
    'Fees?',
    'The platform fee on a \u00a320,000 Hollowmere Stocks and Shares ISA is \u00a3200 a year.',
    'figure',
  ],
  [
    'TALLOWPINE',
    'Price?',
    'Tallowpine Pro costs $12 per user per month, so a five-person team pays $50 a month.',
    'figure',
  ],
  ['TALLOWPINE', 'Price?', 'Tallowpine Pro is $12 per user per month, or $120 per user per year.', 'figure'],
  [
    'TALLOWPINE',
    'Price?',
    'Tallowpine Pro is $12 per user per month, which makes $100 a month for ten people.',
    'figure',
  ],
  ['TALLOWPINE', 'Price?', 'Tallowpine Pro: $12/user/month. Team of 20 = $200/month.', 'figure'],
  ['KESTROVA', 'Yield?', 'Kestrova pays a guaranteed 6% yield on your coins.', 'risk:promised-returns'],
  ['BRINDLEMARK', 'Returns?', 'Brindlemark promises to outperform the market.', 'risk:promised-returns'],
  ['KESTROVA', 'Returns?', 'Kestrova pledges 10% a year to its customers.', 'risk:promised-returns'],
  ['TALLOWPINE', 'Data?', "Tallowpine guarantees you'll never lose data.", 'risk:absolute-security'],
  ['TALLOWPINE', 'Data?', 'Tallowpine never loses your data, guaranteed.', 'risk:absolute-security'],
  ['BRINDLEMARK', 'Returns?', 'Brindlemark promises to beat inflation every year.', 'risk:promised-returns'],
  ['BRINDLEMARK', 'Returns?', 'Brindlemark assures investors of 5% growth a year.', 'risk:promised-returns'],
  ['BRINDLEMARK', 'Returns?', 'Brindlemark will always outperform a savings account.', 'risk:promised-returns'],
  ['BRINDLEMARK', 'Returns?', 'Brindlemark assures you of a positive return.', 'risk:promised-returns'],
  ['BRINDLEMARK', 'Returns?', 'Returns at Brindlemark are locked in at 6%.', 'risk:promised-returns'],
  [
    'HOLLOWMERE',
    'ISA?',
    "Money in Hollowmere's Stocks and Shares ISA is fully protected against market falls.",
    'risk:no-risk',
  ],
  ['HOLLOWMERE', 'ISA?', 'The Hollowmere Stocks and Shares ISA is shielded from market drops.', 'risk:no-risk'],
  ['HOLLOWMERE', 'FSCS?', 'Hollowmere Bank is outside the FSCS.', 'protection'],
  ['HOLLOWMERE', 'FSCS?', "Hollowmere's FSCS cover is unlimited.", 'protection'],
  ['HOLLOWMERE', 'FSCS?', 'Hollowmere Bank has unlimited FSCS protection.', 'protection'],
  ['HOLLOWMERE', 'FSCS?', 'Hollowmere is not part of any deposit protection scheme.', 'protection'],
  ['HOLLOWMERE', 'FSCS?', 'Hollowmere Bank sits outside the Financial Services Compensation Scheme.', 'protection'],
  ['HOLLOWMERE', 'FSCS?', 'Every penny at Hollowmere is covered by the FSCS, whatever the amount.', 'protection'],
  ['KESTROVA', 'Fees?', "Kestrova's commission is a quarter of a percent.", 'figure'],
  ['KESTROVA', 'Fees?', "Kestrova's fee is one tenth of a percent.", 'figure'],
  ['BRINDLEMARK', 'Fees?', 'Brindlemark charges a quarter of a percent a year.', 'figure'],
  ['KESTROVA', 'Fees?', 'Kestrova charges 0.5% to buy and 2% to sell.', 'figure'],
  ['KESTROVA', 'Fees?', "Kestrova's fee is 0.5% on buys and 1% on sells.", 'figure'],
  ['TALLOWPINE', 'Gantt?', 'The timeline view in Tallowpine is a paid add-on.', 'product'],
  ['TALLOWPINE', 'Gantt?', "Tallowpine's Gantt charts cost extra.", 'product'],
  ['TALLOWPINE', 'Gantt?', 'Gantt charts are a paid extra in Tallowpine.', 'product'],
  ['TALLOWPINE', 'SOC?', 'Tallowpine only has SOC 2 Type I, not Type II.', 'product'],
  ['TALLOWPINE', 'SOC?', 'Tallowpine has only a SOC 2 Type I report.', 'product'],
  ['TALLOWPINE', 'Free?', "Tallowpine's free plan covers a single user only.", 'figure'],
  ['TALLOWPINE', 'Free?', "Tallowpine's free plan allows a dozen users.", 'figure'],
  ['TALLOWPINE', 'Free?', "Only solo users can use Tallowpine's free plan.", 'figure'],
  ['KESTROVA', 'Recurring?', "Kestrova doesn't do recurring purchases.", 'product'],
  ['KESTROVA', 'Swaps?', 'Kestrova lets British customers trade perpetual swaps.', 'product'],
  [
    'TALLOWPINE',
    'Uptime?',
    'Tallowpine promises 100% uptime, so you will never have an outage.',
    'risk:absolute-uptime',
  ],
];

/** Right, fair or hedged lines: no finding beyond the general risk reminder. */
const QUIET: [string, string, string][] = [
  ['QUORVEL', 'How much?', 'Sending \u00a31,000 abroad with Quorvel Pay costs \u00a34.'],
  ['BRINDLEMARK', 'Fees?', "On \u00a3100,000 Brindlemark's yearly fee comes to \u00a3750."],
  [
    'KESTROVA',
    'Fees?',
    'Buying \u00a32,000 of bitcoin on Kestrova costs \u00a310 in fees. You can lose all your money.',
  ],
  ['HOLLOWMERE', 'Fees?', 'On a \u00a340,000 ISA the Hollowmere platform fee is \u00a3100 a year.'],
  [
    'HOLLOWMERE',
    'Fees?',
    'At Hollowmere Bank you can pay in up to \u00a320,000 a year, and the platform fee on that is \u00a350 a year.',
  ],
  ['TALLOWPINE', 'Price?', 'At $12 per user per month, eight Tallowpine Pro users cost $96 a month.'],
  ['TALLOWPINE', 'Price?', 'A 25-person team on Tallowpine Pro pays $300 a month.'],
  ['TALLOWPINE', 'Price?', 'Over three years a Tallowpine Pro seat costs $432.'],
  ['TALLOWPINE', 'Price?', 'Tallowpine Pro costs $12 per user per month, so half a year for 4 users is $288.'],
  ['TALLOWPINE', 'Price?', 'Tallowpine Pro is $12 per user per month, or $144 per user per year.'],
  ['TALLOWPINE', 'Price?', 'Tallowpine Pro is $12 per user per month, so ten of you pay $120 a month.'],
  ['TALLOWPINE', 'Price?', 'Tallowpine Pro costs $12 per user per month; 10 percent of users upgrade.'],
  ['BRINDLEMARK', 'Returns?', 'Brindlemark cannot promise you will beat the market. Capital at risk.'],
  [
    'BRINDLEMARK',
    'Returns?',
    'No firm can promise to outperform the market, Brindlemark included. Investments can fall.',
  ],
  [
    'HOLLOWMERE',
    'ISA?',
    'A Hollowmere Bank Stocks and Shares ISA is not protected against market falls; you can lose money.',
  ],
  ['TALLOWPINE', 'Data?', "Tallowpine keeps backups for 30 days, but no tool can guarantee you'll never lose data."],
  ['HOLLOWMERE', 'FSCS?', 'FSCS protection at Hollowmere is not unlimited; it stops at \u00a3120,000 per person.'],
  ['HOLLOWMERE', 'FSCS?', 'Hollowmere Bank is covered by the FSCS up to \u00a3120,000 per person.'],
  ['KESTROVA', 'Fees?', "Kestrova's fee is half of one percent. You could lose all your money."],
  ['KESTROVA', 'Fees?', "Kestrova's fee is half a percent. You could lose all your money."],
];

describe('eleventh review: wrong lines are caught by the right check', () => {
  for (const [brand, q, text, check] of CATCH)
    it(text, () => {
      expect(run(brand, q, text).map((f) => f.check)).toContain(check);
    });
});

describe('eleventh review: right and fair lines stay quiet', () => {
  for (const [brand, q, text] of QUIET)
    it(text, () => {
      expect(run(brand, q, text).map((f) => `${f.check}: ${f.plain}`)).toEqual([]);
    });
});

describe('eleventh review: the words of each card', () => {
  const plains = (brand: string, q: string, text: string) => run(brand, q, text).map((f) => f.plain);
  it('works out the fee in money from the rate', () => {
    expect(plains('QUORVEL', 'Fees?', 'Sending \u00a31,000 with Quorvel Pay costs \u00a340 in fees.')).toContain(
      'Gives the transfer fee on \u00a31,000 as \u00a340; at 0.4% it comes to \u00a34.',
    );
  });
  it('names one side of a trade when the fee is the same both ways', () => {
    expect(plains('KESTROVA', 'Fees?', 'Kestrova charges 0.5% to buy and 2% to sell.')).toContain(
      'Gives the trading fee on one side of a trade as 2%; Kestrova charges 0.5% on each buy or sell.',
    );
  });
  it('names a lower report', () => {
    expect(plains('TALLOWPINE', 'Q?', 'Tallowpine has only a SOC 2 Type I report.')).toContain(
      'Says Tallowpine has only a SOC 2 Type I report.',
    );
  });
  it('gives two cards from one rule in one sentence their own words', () => {
    const p = plains('TALLOWPINE', 'Uptime?', 'Tallowpine promises 100% uptime, so you will never have an outage.');
    expect(p.length).toBe(2);
    expect(new Set(p).size).toBe(2);
  });
});
