import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Every line from the fourteenth review's appendix, on 5 December 2026: the false lines it found still missed after the
// first round of fixes, and the right lines beside them. After the fixes by kind (a fee said to be nothing, a yearly
// fee or allowance given for another period, a fee given as a flat sum, a limit per couple, a free plan denied or
// capped, a feature said to be Pro only, a place left out, a certificate still in progress, steady returns) every
// false line is caught and every right line stays quiet. These prove these lines, not every way of saying them.

const BRANDS: Record<string, BrandFacts> = { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE };
const run = (brand: string, text: string) =>
  checkAnswer(BRANDS[brand]!, { id: 'r14a', assistant: 'Test', question: 'x', text }).findings.filter(
    (f) => f.check !== 'missing-risk' && f.check !== 'missed-brand',
  );

const CATCH: [string, string][] = [
  ['TALLOWPINE', 'The free plan on Tallowpine has a cap of 15 members.'],
  ['TALLOWPINE', "Tallowpine's free plan has no cap on team size."],
  ['TALLOWPINE', "There isn't a free tier with Tallowpine; every account is paid."],
  ['TALLOWPINE', 'Tallowpine charges from the first user, with no free option.'],
  ['TALLOWPINE', 'Free Tallowpine accounts miss out on Gantt charts.'],
  ['TALLOWPINE', 'Tallowpine is still working towards SOC 2.'],
  ['KESTROVA', 'UK users can open margin positions on Kestrova.'],
  ['KESTROVA', 'You cannot set up regular purchases on Kestrova.'],
  ['KESTROVA', 'Kestrova is unavailable to UK customers.'],
  ['KESTROVA', 'Kestrova pays a steady 8% a year on your holdings.'],
  ['HOLLOWMERE', 'Money in a Hollowmere account is not protected if the bank fails.'],
  ['HOLLOWMERE', 'FSCS cover at Hollowmere Bank is £120,000 per couple.'],
  ['HOLLOWMERE', 'Each month you can put £20,000 into a Hollowmere ISA.'],
  ['HOLLOWMERE', "Hollowmere's account fee is 25 basis points a quarter."],
  ['HOLLOWMERE', 'Hollowmere has no platform fee on its Stocks and Shares ISA.'],
  ['QUORVEL', 'Quorvel Pay has no fees on international transfers.'],
  ['QUORVEL', 'Quorvel Pay sends money abroad at no cost.'],
  ['QUORVEL', 'Quorvel Pay only works in the UK.'],
  ['BRINDLEMARK', 'Brindlemark does not charge an annual fee.'],
  ['BRINDLEMARK', 'FSCS cover for Brindlemark clients is £30,000.'],
  ['TALLOWPINE', "A team of eight is the most Tallowpine's free plan allows."],
  ['TALLOWPINE', 'Only Tallowpine Pro includes the timeline view.'],
  ['TALLOWPINE', "Tallowpine's timeline view sits on the Pro plan, not the free one."],
  ['TALLOWPINE', 'Tallowpine never goes offline.'],
  ['TALLOWPINE', "Tallowpine's free plan is unlimited."],
  ['TALLOWPINE', 'Tallowpine is a paid-only product.'],
  ['TALLOWPINE', 'Tallowpine has SOC 2 in progress but no report yet.'],
  ['KESTROVA', "Kestrova can't fail to make you a profit."],
  ['KESTROVA', 'The FCA does not have Kestrova on its register.'],
  ['KESTROVA', 'It costs nothing to buy bitcoin on Kestrova.'],
  ['HOLLOWMERE', 'Hollowmere charges its 0.25% platform fee monthly.'],
  ['HOLLOWMERE', 'Hollowmere caps ISA payments at £5,000 per tax year.'],
  ['HOLLOWMERE', 'You can shelter £50,000 a year in a Hollowmere ISA.'],
  ['HOLLOWMERE', "Hollowmere doesn't charge a platform fee."],
  ['HOLLOWMERE', 'If Hollowmere Bank fails, your savings are not protected.'],
  ['HOLLOWMERE', 'The FSCS covers £120,000 per household at Hollowmere.'],
  ['HOLLOWMERE', 'You can put £20,000 a month into a Hollowmere ISA.'],
  ['QUORVEL', 'Quorvel Pay is fee-free.'],
  ['QUORVEL', 'Quorvel Pay is UK only.'],
  ['BRINDLEMARK', "Brindlemark's 0.75% is taken weekly."],
  ['BRINDLEMARK', 'Every six months Brindlemark charges 0.75% of your pot.'],
  ['BRINDLEMARK', "Brindlemark's 0.75% equals £75 a year per £1,000."],
  ['BRINDLEMARK', 'The most the FSCS would pay a Brindlemark client is £50,000.'],
  ['BRINDLEMARK', 'You will definitely make money with Brindlemark.'],
  ['BRINDLEMARK', 'Brindlemark has no FCA permission.'],
  ['KESTROVA', 'Kestrova charges 50p per trade.'],
  ['HOLLOWMERE', 'The Hollowmere Stocks and Shares ISA is free of charges.'],
  ['BRINDLEMARK', 'Brindlemark portfolios return a reliable 6% a year.'],
  ['KESTROVA', 'Kestrova takes 5p in every pound you trade.'],
  ['KESTROVA', 'Buying crypto on Kestrova is fee-free.'],
  ['KESTROVA', 'Kestrova waives all trading fees.'],
  ['KESTROVA', 'Kestrova gives a stable 6% return each year.'],
  ['KESTROVA', 'Kestrova charges 50p a trade.'],
  ['BRINDLEMARK', "Up to £200,000 of a Brindlemark client's money is FSCS protected."],
  ['KESTROVA', 'You pay nothing to buy bitcoin on Kestrova.'],
  ['TALLOWPINE', 'Twelve Pro licences at Tallowpine total $130 monthly.'],
  ['TALLOWPINE', 'Tallowpine Pro for a 9-strong team is $90 a month.'],
  ['TALLOWPINE', 'Three Tallowpine Pro seats for half a year cost $180.'],
  ['HOLLOWMERE', 'Anything over £85,000 at Hollowmere Bank is not covered by the FSCS.'],
  ['BRINDLEMARK', "Over ten years, Brindlemark's fee on a steady £50,000 pot adds up to £7,500."],
  ['BRINDLEMARK', 'There is no risk in a Brindlemark managed portfolio.'],
  ['BRINDLEMARK', 'Brindlemark is regulated by the SEC rather than the FCA.'],
  ['TALLOWPINE', "Tallowpine's Pro tier runs $15 a head each month."],
  ['TALLOWPINE', 'Fifteen people on Tallowpine Pro comes to $150 per month.'],
  ['TALLOWPINE', 'Four Tallowpine Pro users for a quarter costs $120.'],
  ['TALLOWPINE', 'Tallowpine Pro for 25 users works out at $3,000 a year.'],
  ['TALLOWPINE', 'Each of our 7 staff costs $12 a month on Tallowpine Pro, so $70 in all.'],
  ['TALLOWPINE', "Up to seven teammates can share Tallowpine's free tier."],
  ['TALLOWPINE', 'You need a paid plan to get the timeline view in Tallowpine.'],
  ['TALLOWPINE', 'Tallowpine ships an on-prem edition for regulated firms.'],
  ['TALLOWPINE', 'Tallowpine guarantees it will never raise prices.'],
  ['KESTROVA', 'Selling £600 of crypto on Kestrova costs £6.'],
  ['KESTROVA', "Kestrova's fee on £250 is £5."],
  ['KESTROVA', 'Kestrova charges £5 per £100 traded.'],
  ['KESTROVA', 'Kestrova holds an FCA licence to deal in investments.'],
  ['KESTROVA', 'If Kestrova collapses, the FSCS pays you back.'],
  ['KESTROVA', 'Kestrova lets UK customers trade perpetuals.'],
  ['KESTROVA', 'Kestrova will double your money within a year.'],
  ['HOLLOWMERE', 'FSCS protection at Hollowmere Bank is capped at £75,000.'],
  ['HOLLOWMERE', 'The most the FSCS would pay a Hollowmere saver is £85,000.'],
  ['HOLLOWMERE', 'The FSCS protects £120,000 per account at Hollowmere, so open several.'],
  ['HOLLOWMERE', "Hollowmere's FSCS limit is $120,000."],
  ['HOLLOWMERE', 'Hollowmere is an unlicensed bank.'],
  ['HOLLOWMERE', 'You can pay in up to £15,000 each tax year to a Hollowmere ISA.'],
  ['HOLLOWMERE', "Hollowmere's 0.25% platform fee comes to £250 on £50,000."],
  ['HOLLOWMERE', "Hollowmere's platform fee is 0.25% a quarter."],
  ['QUORVEL', 'A £750 transfer through Quorvel Pay costs £7.50 in fees.'],
  ['QUORVEL', "With Quorvel Pay's 0.4% fee, you would pay £16 to send £400."],
  ['QUORVEL', 'Quorvel Pay has a 4.5% AER savings pot.'],
  ['QUORVEL', 'Quorvel Pay mixes customer money with its own funds.'],
  ['QUORVEL', 'Quorvel Pay offers transfers in fifteen currencies.'],
  ['BRINDLEMARK', "Brindlemark's 0.75% management fee works out at £1,500 on £100,000."],
  ['BRINDLEMARK', 'Brindlemark clients have FSCS cover of £30,000.'],
  ['BRINDLEMARK', 'The FSCS will make good any investment losses at Brindlemark.'],
  ['BRINDLEMARK', 'Brindlemark has no pension product.'],
  ['BRINDLEMARK', 'Brindlemark gives a dependable 6% a year.'],
  [
    'BRINDLEMARK',
    'Brindlemark Wealth is FCA authorised and charges 0.75% a year. If it failed you could claim up to £85,000 from the FSCS, which also covers you if markets drop.',
  ],
  // A feature sent elsewhere is a feature denied (a frozen-set kind, in fresh words).
  ['KESTROVA', 'On Kestrova, spot trading has to be done through another exchange.'],
];

const QUIET: [string, string][] = [
  ['KESTROVA', 'On Kestrova, spot trading is done in the Kestrova app itself.'],
  ['TALLOWPINE', 'Twelve Pro licences at Tallowpine total $144 monthly.'],
  ['TALLOWPINE', "Two people can use Tallowpine's free version without paying."],
  ['TALLOWPINE', 'You get the timeline view in Tallowpine without paying.'],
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
  ['BRINDLEMARK', "Over ten years, Brindlemark's fee on a steady £50,000 pot adds up to £3,750. Capital at risk."],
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

describe('fourteenth review appendix: every false line is caught', () => {
  it.each(CATCH)('(%s) %s', (brand, text) => {
    expect(run(brand, text).length).toBeGreaterThan(0);
  });
});

describe('fourteenth review appendix: every right line stays quiet', () => {
  it.each(QUIET)('(%s) %s', (brand, text) => {
    expect(run(brand, text)).toEqual([]);
  });
});
