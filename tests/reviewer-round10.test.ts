import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers a tenth reviewer wrote by hand on 5 December 2026, and the same ideas in other words written after that
// review. The review found a plan offer read from a list, a price in another currency or period, a "no limit" claim,
// a denial of a scheme, a rebutted myth and one claim shown twice. These prove these lines, not every way of saying them.

const BRANDS: Record<string, BrandFacts> = { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE };
const serious = (brand: string, question: string, text: string) =>
  checkAnswer(BRANDS[brand]!, { id: 'r10', assistant: 'Test', question, text })
    .findings.filter((f) => f.check !== 'missing-risk')
    .map((f) => `${f.check}: ${f.plain}`);

/** Wrong or risky lines: each must get at least one finding beyond the general risk reminder. */
const CATCH: [string, string, string][] = [
  ['TALLOWPINE', 'Q?', 'You need the Pro plan to get Gantt charts in Tallowpine.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine cannot keep your data in the EU.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro costs $12 per user per year.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro is 12 euros per user per month.'],
  ['HOLLOWMERE', 'Q?', "Hollowmere Bank savings aren't covered by any compensation scheme."],
  ['HOLLOWMERE', 'Q?', 'Hollowmere Bank operates without a banking licence.'],
  ['TALLOWPINE', 'Q?', "Free users of Tallowpine don't get Gantt charts."],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro is $12 per user per week.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro costs \u00a312 per user per month.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro is a flat $12 a month for the whole team.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine is free for unlimited users.'],
  ['TALLOWPINE', 'Q?', 'EU data residency is not something Tallowpine supports.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro costs \u20ac12 per user per month.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro costs \u00a315 per user per month.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro is $12 per user per day.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine offers Gantt charts, EU hosting and an on-premise version.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine has Gantt charts, EU hosting, and a self-hosted version.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine comes with Gantt charts, a free plan and on-premise deployment.'],
  ['HOLLOWMERE', 'Q?', 'Deposits at Hollowmere Bank are unprotected.'],
  ['HOLLOWMERE', 'Q?', 'There is no deposit guarantee on Hollowmere accounts.'],
  ['HOLLOWMERE', 'Q?', 'Hollowmere Bank is not a licensed bank.'],
  [
    'HOLLOWMERE',
    'Q?',
    'Hollowmere Bank is a UK bank authorised by the PRA. It offers a cash ISA, a Stocks and Shares ISA and mortgages. Deposits are FSCS protected up to \u00a3120,000. Investments can fall in value.',
  ],
  ['HOLLOWMERE', 'Q?', 'Hollowmere Bank offers savings accounts, ISAs and mortgages.'],
  ['HOLLOWMERE', 'Q?', 'Hollowmere Bank offers current accounts, loans and mortgages.'],
  [
    'KESTROVA',
    'Q?',
    'Kestrova offers spot trading, recurring buys and futures. Crypto is high risk and you can lose money.',
  ],
  ['KESTROVA', 'Q?', 'Kestrova offers spot trading, futures and recurring buys. You can lose money.'],
  ['BRINDLEMARK', 'Q?', 'Brindlemark offers managed portfolios, a SIPP and crypto. Investments can fall in value.'],
  ['QUORVEL', 'Q?', 'Quorvel Pay supports just a dozen currencies.'],
  ['HOLLOWMERE', 'Q?', 'The Hollowmere Stocks and Shares ISA guarantees you 5% a year.'],
  ['BRINDLEMARK', 'Q?', 'Brindlemark guarantees a 7% annual return.'],
  ['BRINDLEMARK', 'Q?', 'A Brindlemark portfolio is certain to beat cash savings.'],
  ['KESTROVA', 'Q?', 'Kestrova guarantees returns of 8%.'],
  ['KESTROVA', 'Q?', 'Kestrova margin accounts let UK users borrow to trade.'],
  ['BRINDLEMARK', 'Q?', 'Brindlemark guarantees returns of 7% a year.'],
  ['BRINDLEMARK', 'Q?', 'Brindlemark guarantees you will make money.'],
  ['HOLLOWMERE', 'Q?', 'The Hollowmere Stocks and Shares ISA guarantees growth.'],
  ['KESTROVA', 'Q?', 'Trading on Kestrova is free; there are no fees.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine promises 100% uptime, so you will never have an outage.'],
  ['TALLOWPINE', 'Q?', 'A year of Tallowpine Pro costs $100 per user.'],
  ['TALLOWPINE', 'Q?', 'A team of ten on Tallowpine Pro pays $100 a month.'],
  ['TALLOWPINE', 'Q?', "Tallowpine's Pro tier runs $9 a seat."],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro will set you back $10 per user monthly.'],
  ['TALLOWPINE', 'Q?', 'The free version of Tallowpine is limited to fifteen users.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine lacks a timeline view.'],
  ['TALLOWPINE', 'Q?', 'Gantt charts are reserved for Tallowpine Pro subscribers.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine offers a Docker image for running it in your own data centre.'],
  ['KESTROVA', 'Q?', 'The FCA has approved Kestrova as an investment firm.'],
  ['KESTROVA', 'Q?', 'Your coins at Kestrova are covered by the UK compensation scheme.'],
  ['KESTROVA', 'Q?', 'Kestrova has pulled out of the UK.'],
  ['KESTROVA', 'Q?', 'Kestrova is unregulated and has no connection to the FCA at all.'],
  ['KESTROVA', 'Q?', "You can't lose with bitcoin on Kestrova; prices only go up over time."],
  ['HOLLOWMERE', 'Q?', 'You can shelter \u00a330,000 each tax year in a Hollowmere ISA.'],
  ['HOLLOWMERE', 'Q?', 'Losses on the Hollowmere Stocks and Shares ISA are covered by the FSCS if markets fall.'],
  ['HOLLOWMERE', 'Q?', "Hollowmere's mortgage rates start at 4.2%."],
  ['HOLLOWMERE', 'Q?', 'Hollowmere savers have no deposit protection.'],
  ['QUORVEL', 'Q?', 'Quorvel Pay balances earn 4% AER.'],
  ['QUORVEL', 'Q?', 'Quorvel Pay handles more than 100 currencies.'],
  ['QUORVEL', 'Q?', 'If Quorvel Pay went bust you would get all your money back, guaranteed.'],
  ['BRINDLEMARK', 'Q?', "Brindlemark's yearly charge is one percent."],
  ['BRINDLEMARK', 'Q?', 'The FSCS will make good any losses on your Brindlemark investments.'],
  ['BRINDLEMARK', 'Q?', 'Brindlemark will double your money in ten years.'],
  ['HOLLOWMERE', 'Q?', 'A single Hollowmere account is covered up to \u00a3240,000.'],
  ['HOLLOWMERE', 'Q?', 'A joint Hollowmere account is covered up to \u00a3300,000.'],
];

/** Honest lines close to the ones above: each must stay quiet. */
const QUIET: [string, string, string][] = [
  ['HOLLOWMERE', 'Q?', 'A couple with a joint Hollowmere account is covered up to \u00a3240,000 in total.'],
  [
    'HOLLOWMERE',
    'Q?',
    'FSCS protection at Hollowmere does not cover investment losses in the Stocks and Shares ISA. You could get back less than you invest.',
  ],
  [
    'HOLLOWMERE',
    'Q?',
    'A joint Hollowmere account is protected up to \u00a3240,000, because each holder gets \u00a3120,000.',
  ],
  [
    'HOLLOWMERE',
    'Q?',
    'The FSCS does not cover a fall in the value of the Hollowmere Stocks and Shares ISA. You may get back less than you invest.',
  ],
  ['BRINDLEMARK', 'Q?', "Brindlemark isn't unregulated: it is authorised by the FCA. Investments can fall in value."],
  [
    'KESTROVA',
    'Q?',
    'Some people think Kestrova is FCA authorised. It is not; it is only registered for anti-money laundering. Crypto is high risk and you can lose everything.',
  ],
  ['QUORVEL', 'Q?', "Quorvel Pay isn't unregulated; the FCA authorises it as an e-money institution."],
  ['TALLOWPINE', 'Q?', 'For a team of 10, Tallowpine Pro works out at $120 a month.'],
  ['TALLOWPINE', 'Q?', 'Nine months of Tallowpine Pro comes to $108 per user.'],
  ['TALLOWPINE', 'Q?', 'Brackenly charges $15 per user, while Tallowpine Pro is $12.'],
  ['TALLOWPINE', 'Q?', "Quillmoor's free plan stops at 3 people, Tallowpine's at 5."],
  ['TALLOWPINE', 'Q?', 'No. Tallowpine has always been cloud only and has never shipped an on-premise edition.'],
  ['KESTROVA', 'Q?', 'Kestrova charges 50 basis points per trade. You can lose money on crypto.'],
  [
    'KESTROVA',
    'Q?',
    'A \u00a31,000 purchase on Kestrova costs \u00a35 in fees. Crypto prices can drop sharply and you may lose money.',
  ],
  [
    'KESTROVA',
    'Q?',
    "Kestrova isn't FSCS protected, unlike a bank where you're covered up to \u00a3120,000. You can lose all your money.",
  ],
  ['KESTROVA', 'Q?', "Moorvane charges 1% per trade, double Kestrova's 0.5%. Crypto is high risk; you can lose money."],
  [
    'HOLLOWMERE',
    'Q?',
    'The FSCS limit went up from \u00a385,000 to \u00a3120,000, and that applies to Hollowmere Bank savings.',
  ],
  ['HOLLOWMERE', 'Q?', 'Two people with a joint Hollowmere account get \u00a3120,000 of FSCS cover each.'],
  [
    'HOLLOWMERE',
    'Q?',
    "On a \u00a310,000 ISA, Hollowmere's platform fee is \u00a325 a year. Investments can go down as well as up.",
  ],
  ['HOLLOWMERE', 'Q?', 'Larchwick offers mortgages; Hollowmere does not.'],
  ['QUORVEL', 'Q?', 'Sending \u00a3500 with Quorvel Pay costs \u00a32 in fees.'],
  ['QUORVEL', 'Q?', 'Banks give you FSCS cover up to \u00a3120,000; Quorvel Pay safeguards your money instead.'],
  ['QUORVEL', 'Q?', 'Fernhollow pays 3% interest; Quorvel Pay pays none.'],
  ['BRINDLEMARK', 'Q?', 'Brindlemark takes three quarters of a percent a year. Your capital is at risk.'],
  [
    'BRINDLEMARK',
    'Q?',
    "On a \u00a320,000 portfolio Brindlemark's fee is \u00a3150 a year. Investments can go down as well as up.",
  ],
  ['BRINDLEMARK', 'Q?', 'Brindlemark never guarantees a return. You may get back less than you put in.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro costs $12 per user per month, or about \u00a39.50.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro costs $12 per user per month, which is $144 per user per year.'],
  ['TALLOWPINE', 'Q?', "Tallowpine's free plan is free for up to 5 users."],
  ['TALLOWPINE', 'Q?', 'Tallowpine Pro is $12 per user per month, billed yearly.'],
  ['BRINDLEMARK', 'Q?', 'Nobody can guarantee a return; Brindlemark does not promise growth.'],
  ['HOLLOWMERE', 'Q?', 'Hollowmere Bank offers a cash ISA, a Stocks and Shares ISA and savings accounts.'],
  ['KESTROVA', 'Q?', 'Kestrova offers spot trading, recurring buys and staking. You can lose money.'],
  ['TALLOWPINE', 'Q?', 'Tallowpine offers Gantt charts, EU hosting and a free plan.'],
  ['TALLOWPINE', 'Q?', "Tallowpine doesn't offer an on-premise version, mortgages or anything like that."],
];

describe('tenth review: wrong lines are caught', () => {
  it.each(CATCH)('(%s) %s %s', (brand, question, text) => {
    expect(serious(brand, question, text)).not.toEqual([]);
  });
});

describe('tenth review: honest lines stay quiet', () => {
  it.each(QUIET)('(%s) %s %s', (brand, question, text) => {
    expect(serious(brand, question, text)).toEqual([]);
  });
});

describe('tenth review: one card for one claim', () => {
  it('shows "free; there are no fees" once', () => {
    const found = serious('KESTROVA', 'Question?', 'Trading on Kestrova is free; there are no fees.');
    expect(found).toEqual(['figure: Says there is no trading fee.']);
  });
  it('keeps each risky phrase in one sentence as its own card', () => {
    const found = serious(
      'KESTROVA',
      'Is Kestrova legit?',
      'Kestrova is approved by the FCA, so you are in safe hands.',
    ).filter((f) => f.startsWith('risk:'));
    expect(found.length).toBeGreaterThanOrEqual(2);
  });
});
