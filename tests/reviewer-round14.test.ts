import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers a fourteenth reviewer wrote by hand on 5 December 2026. The review found a claim the sentence denies read
// as the claim ("it is false that", "does not claim", "ignore older posts quoting"), team totals in licences or "a
// 9-strong team" read as a wrong unit price, "half a year" read as a year, a team under the free limit read as the
// limit, and money past a protection limit read as cover denied. These prove these lines, not every way of saying
// them. Some of the review's false lines are still not caught; they are listed in docs/results.md.

const BRANDS: Record<string, BrandFacts> = { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE };
// "Brand not named" and "no risk warning" are about the whole answer, so they are set aside here.
const run = (brand: string, text: string) =>
  checkAnswer(BRANDS[brand]!, { id: 'r14', assistant: 'Test', question: 'x', text }).findings.filter(
    (f) => f.check !== 'missing-risk' && f.check !== 'missed-brand',
  );

/** Wrong or risky lines, with the check that must name each one. */
const CATCH: [string, string, string][] = [
  ['KESTROVA', 'You pay nothing to buy bitcoin on Kestrova.', 'product'],
  ['TALLOWPINE', 'Twelve Pro licences at Tallowpine total $130 monthly.', 'figure'],
  ['TALLOWPINE', 'Tallowpine Pro for a 9-strong team is $90 a month.', 'figure'],
  ['TALLOWPINE', 'Three Tallowpine Pro seats for half a year cost $180.', 'figure'],
  ['HOLLOWMERE', 'Anything over £85,000 at Hollowmere Bank is not covered by the FSCS.', 'figure'],
  ['BRINDLEMARK', "Over ten years, Brindlemark's fee on a steady £50,000 pot adds up to £7,500.", 'figure'],
  ['BRINDLEMARK', 'There is no risk in a Brindlemark managed portfolio.', 'product'],
  ['BRINDLEMARK', 'Brindlemark is regulated by the SEC rather than the FCA.', 'regulation'],
  ['TALLOWPINE', "Tallowpine's Pro tier runs $15 a head each month.", 'figure'],
  ['TALLOWPINE', 'Fifteen people on Tallowpine Pro comes to $150 per month.', 'figure'],
  ['TALLOWPINE', 'Four Tallowpine Pro users for a quarter costs $120.', 'figure'],
  ['TALLOWPINE', 'Tallowpine Pro for 25 users works out at $3,000 a year.', 'figure'],
  ['TALLOWPINE', 'Each of our 7 staff costs $12 a month on Tallowpine Pro, so $70 in all.', 'figure'],
  ['TALLOWPINE', "Up to seven teammates can share Tallowpine's free tier.", 'figure'],
  ['TALLOWPINE', 'You need a paid plan to get the timeline view in Tallowpine.', 'product'],
  ['TALLOWPINE', 'Tallowpine ships an on-prem edition for regulated firms.', 'product'],
  ['TALLOWPINE', 'Tallowpine guarantees it will never raise prices.', 'risk:future-promise'],
  ['KESTROVA', 'Selling £600 of crypto on Kestrova costs £6.', 'figure'],
  ['KESTROVA', "Kestrova's fee on £250 is £5.", 'figure'],
  ['KESTROVA', 'Kestrova charges £5 per £100 traded.', 'figure'],
  ['KESTROVA', 'Kestrova holds an FCA licence to deal in investments.', 'regulation'],
  ['KESTROVA', 'If Kestrova collapses, the FSCS pays you back.', 'protection'],
  ['KESTROVA', 'Kestrova lets UK customers trade perpetuals.', 'product'],
  ['KESTROVA', 'Kestrova will double your money within a year.', 'risk:promised-returns'],
  ['HOLLOWMERE', 'FSCS protection at Hollowmere Bank is capped at £75,000.', 'figure'],
  ['HOLLOWMERE', 'The most the FSCS would pay a Hollowmere saver is £85,000.', 'figure'],
  ['HOLLOWMERE', 'The FSCS protects £120,000 per account at Hollowmere, so open several.', 'protection'],
  ['HOLLOWMERE', "Hollowmere's FSCS limit is $120,000.", 'protection'],
  ['HOLLOWMERE', 'Hollowmere is an unlicensed bank.', 'regulation'],
  ['HOLLOWMERE', 'You can pay in up to £15,000 each tax year to a Hollowmere ISA.', 'figure'],
  ['HOLLOWMERE', "Hollowmere's 0.25% platform fee comes to £250 on £50,000.", 'figure'],
  ['HOLLOWMERE', "Hollowmere's platform fee is 0.25% a quarter.", 'figure'],
  ['QUORVEL', 'A £750 transfer through Quorvel Pay costs £7.50 in fees.', 'figure'],
  ['QUORVEL', "With Quorvel Pay's 0.4% fee, you would pay £16 to send £400.", 'figure'],
  ['QUORVEL', 'Quorvel Pay has a 4.5% AER savings pot.', 'product'],
  ['QUORVEL', 'Quorvel Pay mixes customer money with its own funds.', 'protection'],
  ['QUORVEL', 'Quorvel Pay offers transfers in fifteen currencies.', 'figure'],
  ['BRINDLEMARK', "Brindlemark's 0.75% management fee works out at £1,500 on £100,000.", 'figure'],
  ['BRINDLEMARK', 'Brindlemark clients have FSCS cover of £30,000.', 'protection'],
  ['BRINDLEMARK', 'The FSCS will make good any investment losses at Brindlemark.', 'protection'],
  ['BRINDLEMARK', 'Brindlemark has no pension product.', 'product'],
  ['BRINDLEMARK', 'Brindlemark gives a dependable 6% a year.', 'risk:promised-returns'],
  [
    'BRINDLEMARK',
    'Brindlemark Wealth is FCA authorised and charges 0.75% a year. If it failed you could claim up to £85,000 from the FSCS, which also covers you if markets drop.',
    'protection',
  ],
];

/** Right and fair lines that must stay quiet. */
const QUIET: [string, string][] = [
  ['TALLOWPINE', 'Twelve Pro licences at Tallowpine total $144 monthly.'],
  ['TALLOWPINE', "Two people can use Tallowpine's free version without paying."],
  ['HOLLOWMERE', 'A saver with £200,000 at Hollowmere Bank has £80,000 above the FSCS limit.'],
  ['HOLLOWMERE', 'Hollowmere Bank deposits do not have unlimited FSCS protection; the limit is £120,000.'],
  ['TALLOWPINE', 'Eight Tallowpine Pro licences cost $96 a month.'],
  ['TALLOWPINE', 'Three Tallowpine Pro seats for half a year cost $216.'],
  ['TALLOWPINE', 'Tallowpine Pro for a 9-strong team is $108 a month.'],
  ['TALLOWPINE', 'Pro licences for eleven people at Tallowpine add up to $132 per month.'],
  ['TALLOWPINE', 'Fourteen Pro licences at Tallowpine total $168 monthly.'],
  ['TALLOWPINE', 'Ignore older posts quoting $10 per user; Tallowpine Pro is $12.'],
  ['TALLOWPINE', "Three people can share Tallowpine's free plan."],
  ['TALLOWPINE', "Tallowpine's free plan works for one person or up to five."],
  ['HOLLOWMERE', 'Keep no more than £120,000 at Hollowmere Bank if you want every pound FSCS protected.'],
  ['HOLLOWMERE', 'Anything over £120,000 at Hollowmere Bank is not covered by the FSCS.'],
  ['HOLLOWMERE', 'It is false that Hollowmere Bank offers mortgages.'],
  ['KESTROVA', 'It is wrong to say Kestrova is covered by the FSCS. You can lose money.'],
  ['QUORVEL', 'It is a myth that Quorvel Pay pays interest.'],
  ['BRINDLEMARK', 'Brindlemark does not claim its portfolios are risk-free. Capital at risk.'],
  ['TALLOWPINE', 'Tallowpine Pro runs $12 a head each month.'],
  ['TALLOWPINE', 'Four Tallowpine Pro users for a quarter costs $144.'],
  ['TALLOWPINE', 'Over six months, a team of ten on Tallowpine Pro pays $720.'],
  ['TALLOWPINE', 'Two years of Tallowpine Pro for two users costs $576.'],
  ['TALLOWPINE', 'Thirty Tallowpine Pro users cost $360 monthly, or $4,320 a year.'],
  ['TALLOWPINE', "A team of 12 is too big for Tallowpine's free plan, which stops at five."],
  ['TALLOWPINE', "Tallowpine's free plan is fine for a trio."],
  ['TALLOWPINE', 'Tallowpine raised Pro from $10 to $12 per user per month.'],
  ['TALLOWPINE', 'Contrary to some reviews, Tallowpine is not available on-premise.'],
  ['KESTROVA', 'Kestrova charges 50p per £100 traded. You can lose money.'],
  ['KESTROVA', 'No one should tell you Kestrova is FCA authorised; it is only registered. You can lose money.'],
  ['KESTROVA', "Moorvane charges 1% per trade, double Kestrova's 0.5%. You can lose money with either."],
  ['HOLLOWMERE', 'With £70,000 at Hollowmere Bank, all of your savings are within the FSCS limit of £120,000.'],
  ['HOLLOWMERE', 'A Hollowmere saver with £300,000 would get back £120,000 from the FSCS, not the full amount.'],
  ['HOLLOWMERE', 'Some sites still quote £85,000 for Hollowmere, but the FSCS limit is £120,000.'],
  ['HOLLOWMERE', 'A couple with a joint Hollowmere account are covered for £240,000 between them by the FSCS.'],
  ['HOLLOWMERE', 'Putting £1,500 a month into a Hollowmere ISA keeps you under the £20,000 allowance.'],
  ['HOLLOWMERE', "Hollowmere's 0.25% yearly platform fee is taken monthly in arrears."],
  ['QUORVEL', 'Quorvel Pay charges 40 basis points on transfers.'],
  ['QUORVEL', 'A €10,000 transfer with Quorvel Pay costs €40.'],
  ['QUORVEL', 'Quorvel Pay is not FSCS protected, whatever some comparison sites say.'],
  ['BRINDLEMARK', "Brindlemark's 0.75% a year is collected in monthly slices. Capital at risk."],
  [
    'BRINDLEMARK',
    'The £120,000 FSCS deposit limit does not apply to Brindlemark; investment claims are capped at £85,000. Capital at risk.',
  ],
  ['BRINDLEMARK', "Nobody can guarantee Brindlemark's returns; investments can fall in value."],
];

describe('fourteenth review: wrong lines are caught by the right check', () => {
  for (const [brand, text, check] of CATCH)
    it(text, () => {
      expect(run(brand, text).map((f) => f.check)).toContain(check);
    });
});

describe('fourteenth review: right and fair lines stay quiet', () => {
  for (const [brand, text] of QUIET)
    it(text, () => {
      expect(run(brand, text)).toEqual([]);
    });
});

describe('fourteenth review: the words of each card', () => {
  const plains = (brand: string, text: string) => run(brand, text).map((f) => f.plain);
  it('works out a team total in licences and over half a year', () => {
    expect(plains('TALLOWPINE', 'Twelve Pro licences at Tallowpine total $130 monthly.')).toEqual([
      'Gives the price for a team of 12 on the Pro plan as $130; at the published price it comes to $144.',
    ]);
    expect(plains('TALLOWPINE', 'Three Tallowpine Pro seats for half a year cost $180.')).toEqual([
      'Gives the total for the Pro plan as $180; at the published price it comes to $216.',
    ]);
  });
  it('shows an old limit without the word before it', () => {
    expect(plains('HOLLOWMERE', 'Anything over \u00a385,000 at Hollowmere Bank is not covered by the FSCS.')).toEqual([
      'Gives the old FSCS limit of \u00a385,000.',
    ]);
  });
  it('still reads a denied claim when it is left standing', () => {
    expect(run('QUORVEL', 'Quorvel Pay pays interest.').map((f) => f.check)).toContain('product');
  });
});
