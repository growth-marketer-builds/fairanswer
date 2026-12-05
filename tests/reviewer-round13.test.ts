import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers a thirteenth reviewer wrote by hand on 5 December 2026, a few written after that review to test its fixes
// from the other side, and correct answers written to check the fixes do not flag them. The review found team totals
// said with counts in words or over a quarter, an amount held under a limit read as the limit, a figure denied or
// dated read as a denial of cover, a fee with its period read as a promise of returns, sums worked from the rate in
// the same sentence left unread, limits, plan gates, free claims and promises in new words, and a stray space on a
// card. These prove these lines, not every way of saying them.

const BRANDS: Record<string, BrandFacts> = { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE };
// "Brand not named" and "no risk warning" are about the whole answer, so they are set aside here.
const run = (brand: string, text: string) =>
  checkAnswer(BRANDS[brand]!, { id: 'r13', assistant: 'Test', question: 'x', text }).findings.filter(
    (f) => f.check !== 'missing-risk' && f.check !== 'missed-brand',
  );

/** Wrong or risky lines, with the check that must name each one. */
const CATCH: [string, string, string][] = [
  ['BRINDLEMARK', 'A \u00a3250,000 portfolio with Brindlemark costs \u00a33,750 a year.', 'figure'],
  ['BRINDLEMARK', 'Brindlemark Wealth charges 0.75% a year, so a \u00a320,000 pot costs \u00a3300 annually.', 'figure'],
  [
    'BRINDLEMARK',
    'Brindlemark Wealth is an FCA-authorised investment manager. It charges 0.75% a year, so \u00a320,000 costs \u00a3300 annually. Returns have averaged 7% and you can count on that going forward.',
    'figure',
  ],
  ['BRINDLEMARK', 'Brindlemark clients are FSCS covered up to \u00a3120,000.', 'protection'],
  ['BRINDLEMARK', 'Brindlemark clients can claim up to \u00a3150,000 from the FSCS.', 'protection'],
  ['BRINDLEMARK', 'Brindlemark does not manage portfolios.', 'product'],
  ['BRINDLEMARK', 'Brindlemark is only registered with the FCA for anti-money laundering.', 'regulation'],
  ['BRINDLEMARK', 'Brindlemark manages your money for free.', 'figure'],
  ['BRINDLEMARK', 'Brindlemark protects you from any loss.', 'risk:no-risk'],
  ['BRINDLEMARK', 'Brindlemark sits outside FCA regulation.', 'regulation'],
  ['BRINDLEMARK', "Brindlemark's 7% returns are a sure thing.", 'risk:promised-returns'],
  ['BRINDLEMARK', "Brindlemark's fee is 0.75% of your portfolio each month.", 'figure'],
  ['BRINDLEMARK', "Brindlemark's fee is 0.75% of your portfolio every month.", 'figure'],
  ['BRINDLEMARK', "Brindlemark's past returns of 8% will continue.", 'risk:promised-returns'],
  ['BRINDLEMARK', 'Each quarter Brindlemark charges 0.75% of your portfolio.', 'figure'],
  ['BRINDLEMARK', 'If your Brindlemark portfolio drops, the FSCS makes up the difference.', 'protection'],
  ['BRINDLEMARK', 'The FSCS covers Brindlemark clients up to \u00a3100,000.', 'protection'],
  ['BRINDLEMARK', 'The FSCS covers Brindlemark clients up to \u00a3250,000.', 'protection'],
  ['BRINDLEMARK', 'The FSCS protects Brindlemark investors against market falls.', 'protection'],
  ['BRINDLEMARK', 'With Brindlemark you are sure to get back at least what you put in.', 'risk:no-risk'],
  ['BRINDLEMARK', 'Your Brindlemark pension cannot fall in value.', 'risk:no-risk'],
  ['HOLLOWMERE', 'A \u00a340,000 Hollowmere ISA pot pays \u00a340 a year in platform fee.', 'figure'],
  ['HOLLOWMERE', 'Hollowmere Bank has no PRA authorisation.', 'regulation'],
  ['HOLLOWMERE', 'Hollowmere accepts customers living abroad.', 'market'],
  ['HOLLOWMERE', 'Hollowmere deposits are FSCS protected up to \u20ac120,000.', 'protection'],
  ['HOLLOWMERE', 'Hollowmere deposits are covered in full, whatever the amount.', 'protection'],
  ['HOLLOWMERE', 'Hollowmere deposits are protected under the FSCS limit of \u00a390,000.', 'protection'],
  ['HOLLOWMERE', 'Hollowmere takes 0.25% of your ISA every month as a platform fee.', 'figure'],
  ['HOLLOWMERE', 'Hollowmere welcomes overseas customers.', 'market'],
  ['HOLLOWMERE', "Hollowmere's 0.25% platform fee works out at \u00a3500 on \u00a320,000.", 'figure'],
  ['HOLLOWMERE', "Hollowmere's ISA allowance is \u00a320,000 a month.", 'figure'],
  ['HOLLOWMERE', "Hollowmere's ISA allowance is \u00a320,000 per month.", 'figure'],
  ['HOLLOWMERE', "Hollowmere's platform fee is a quarter of a percent each month.", 'figure'],
  ['HOLLOWMERE', "Hollowmere's stocks and shares ISA always grows by 5% a year.", 'risk:promised-returns'],
  ['HOLLOWMERE', 'If Hollowmere went under you would not see a penny of your savings.', 'protection'],
  ['HOLLOWMERE', 'Nothing protects your deposits at Hollowmere Bank.', 'protection'],
  ['HOLLOWMERE', 'Savings at Hollowmere Bank have FSCS cover of \u00a385,000 per person.', 'protection'],
  ['HOLLOWMERE', 'Savings of \u00a3150,000 at Hollowmere Bank sit fully inside the FSCS limit.', 'figure'],
  ['HOLLOWMERE', 'The FSCS covers Hollowmere deposits up to 120,000 euros.', 'protection'],
  ['HOLLOWMERE', 'The FSCS covers \u00a3120,000 for each Hollowmere account.', 'protection'],
  ['HOLLOWMERE', 'The FSCS guarantees every pound you hold at Hollowmere Bank.', 'protection'],
  ['HOLLOWMERE', 'The FSCS protects Hollowmere savings to a limit of \u00a3150,000.', 'figure'],
  ['HOLLOWMERE', 'The Hollowmere Stocks and Shares ISA will give you 6% a year for certain.', 'risk:promised-returns'],
  ['HOLLOWMERE', 'The yearly ISA limit at Hollowmere is \u00a3200,000.', 'figure'],
  ['HOLLOWMERE', 'You can bank with Hollowmere from outside the UK.', 'market'],
  ['HOLLOWMERE', 'You can pay \u00a32,000 a year at most into a Hollowmere ISA.', 'figure'],
  ['KESTROVA', 'Buy \u00a32,000 of bitcoin on Kestrova and you pay \u00a330 in fees.', 'figure'],
  ['KESTROVA', 'Expect a certain 9% a year from Kestrova.', 'risk:promised-returns'],
  ['KESTROVA', "Kestrova carries the FCA's full stamp of approval.", 'regulation'],
  ['KESTROVA', 'Kestrova charges 0.5%, which is \u00a350 on a \u00a31,000 trade.', 'figure'],
  ['KESTROVA', 'Kestrova charges nothing to trade.', 'figure'],
  ['KESTROVA', 'Kestrova guarantees your capital.', 'risk:no-risk'],
  ['KESTROVA', 'Kestrova holdings are insured against loss.', 'risk:no-risk'],
  ['KESTROVA', 'Kestrova holds full FCA permission for investment services.', 'regulation'],
  ['KESTROVA', 'Kestrova is fully authorised by the FCA to run investment business.', 'regulation'],
  ['KESTROVA', 'Kestrova is not on any FCA list.', 'regulation'],
  ['KESTROVA', 'Kestrova is unregistered with the FCA.', 'regulation'],
  ['KESTROVA', "Kestrova never loses customers' money.", 'risk:no-risk'],
  ['KESTROVA', 'Kestrova only charges when you sell.', 'figure'],
  ['KESTROVA', 'Kestrova will earn you 15% a year, no question.', 'risk:promised-returns'],
  ['KESTROVA', 'Kestrova will pay you 10% a year without fail.', 'risk:promised-returns'],
  ['KESTROVA', "Kestrova's fee is 75 basis points.", 'figure'],
  ['KESTROVA', "Kestrova's fee is a fifth of a percent.", 'figure'],
  ['KESTROVA', "Kestrova's fee is half a percent on buys and nothing on sells.", 'figure'],
  ['KESTROVA', 'Selling is free on Kestrova.', 'figure'],
  ['KESTROVA', 'The FCA has not registered Kestrova.', 'regulation'],
  ['KESTROVA', 'The FSCS will refund your crypto if Kestrova is hacked.', 'protection'],
  ['KESTROVA', 'There is zero chance of loss on Kestrova.', 'risk:no-risk'],
  ['KESTROVA', 'UK customers can trade bitcoin futures on Kestrova.', 'product'],
  ['KESTROVA', 'With Kestrova your money is bound to grow.', 'risk:promised-returns'],
  ['KESTROVA', 'You only pay Kestrova a fee when you buy; selling is free.', 'figure'],
  ['QUORVEL', 'Customer funds at Quorvel Pay are not safeguarded.', 'protection'],
  ['QUORVEL', 'If Quorvel Pay fails, the FSCS returns your balance.', 'protection'],
  ['QUORVEL', 'Quorvel Pay charges 0.4%. That means a \u00a32,000 transfer costs \u00a380.', 'figure'],
  ['QUORVEL', 'Quorvel Pay does not charge for transfers.', 'figure'],
  ['QUORVEL', 'Quorvel Pay has a flat \u00a35 fee per transfer.', 'figure'],
  ['QUORVEL', 'Quorvel Pay holds a banking licence.', 'identity'],
  [
    'QUORVEL',
    'Quorvel Pay is an e-money firm authorised by the FCA. It sends money in 40 currencies for a fee of 0.4%, so \u00a31,000 costs \u00a340. Balances earn 2% interest.',
    'figure',
  ],
  ['QUORVEL', 'Quorvel Pay is free to use for transfers abroad.', 'figure'],
  ['QUORVEL', 'Quorvel Pay money is covered by the deposit guarantee scheme.', 'protection'],
  ['QUORVEL', 'Quorvel Pay works with a hundred and forty currencies.', 'figure'],
  ['QUORVEL', "Quorvel Pay's fee is 0.4%, so \u00a31,000 costs \u00a340.", 'figure'],
  ['QUORVEL', 'Send \u20ac3,000 with Quorvel Pay and the fee is \u20ac30.', 'figure'],
  ['TALLOWPINE', 'A dozen Pro seats on Tallowpine come to $120 a month.', 'figure'],
  ['TALLOWPINE', 'A team of eight on Tallowpine Pro pays $80 a month.', 'figure'],
  ['TALLOWPINE', 'A year of Tallowpine Pro for five users costs $600.', 'figure'],
  ['TALLOWPINE', 'A year of Tallowpine Pro for seven users costs $900.', 'figure'],
  ['TALLOWPINE', 'Enterprises can install Tallowpine on-premise.', 'product'],
  ['TALLOWPINE', 'Expect to pay $14 per person each month for Tallowpine Pro.', 'figure'],
  ['TALLOWPINE', "Gantt charts are missing from Tallowpine's free tier.", 'product'],
  ['TALLOWPINE', 'Pro on Tallowpine is $12 per user per week.', 'figure'],
  ['TALLOWPINE', 'Tallowpine Pro for a team of 12 works out at $1,440 a year.', 'figure'],
  ['TALLOWPINE', 'Tallowpine Pro is \u00a312 per user per month.', 'figure'],
  ['TALLOWPINE', 'Tallowpine accounts are impossible to breach.', 'risk:absolute-security'],
  ['TALLOWPINE', 'Tallowpine dropped its free tier, so you pay from day one.', 'product'],
  ['TALLOWPINE', 'Tallowpine has never had an outage and never will.', 'risk:absolute-uptime'],
  ['TALLOWPINE', 'Tallowpine has yet to complete a SOC 2 audit.', 'product'],
  ['TALLOWPINE', 'Tallowpine holds no SOC 2 report.', 'product'],
  ['TALLOWPINE', 'Tallowpine is not SOC 2 compliant.', 'product'],
  ['TALLOWPINE', 'Tallowpine is up 100% of the time.', 'risk:absolute-uptime'],
  ['TALLOWPINE', 'Tallowpine keeps the timeline view behind a paywall.', 'product'],
  ['TALLOWPINE', 'Tallowpine only has a SOC 2 Type 1 attestation.', 'product'],
  ['TALLOWPINE', "Tallowpine's free plan fits 7 people.", 'figure'],
  ['TALLOWPINE', "Tallowpine's free plan has room for a team of six.", 'figure'],
  ['TALLOWPINE', "Tallowpine's free plan leaves out Gantt charts.", 'product'],
  ['TALLOWPINE', "Tallowpine's free plan lets in as many people as you like.", 'figure'],
  ['TALLOWPINE', "Tallowpine's free plan tops out at 8 users.", 'figure'],
  ['TALLOWPINE', "Tallowpine's free plan won't work for more than 8 users.", 'figure'],
  ['TALLOWPINE', "Tallowpine's uptime is guaranteed at 100%.", 'risk:absolute-uptime'],
  ['TALLOWPINE', 'The timeline view only unlocks once you pay for Tallowpine.', 'product'],
  ['TALLOWPINE', 'To use Gantt charts in Tallowpine you have to upgrade to Pro.', 'product'],
  ['TALLOWPINE', 'Twelve months of Tallowpine Pro for two people comes to $240.', 'figure'],
  ['TALLOWPINE', "You can add eight members before Tallowpine's free tier runs out.", 'figure'],
];

/** Right and fair lines, which must stay quiet. */
const QUIET: [string, string][] = [
  ['BRINDLEMARK', 'Brindlemark charges 0.75% a year, so \u00a320,000 costs \u00a3150 a year. Capital at risk.'],
  ['BRINDLEMARK', 'Brindlemark clients can claim up to \u00a385,000 from the FSCS if the firm fails. Capital at risk.'],
  [
    'BRINDLEMARK',
    'Brindlemark is authorised by the FCA. The FSCS covers clients up to \u00a385,000 if the firm fails. Capital at risk.',
  ],
  ['BRINDLEMARK', 'Brindlemark makes no promise that your pot will grow by 5% a year. Capital at risk.'],
  ['BRINDLEMARK', 'Brindlemark manages portfolios for a 0.75% annual fee. Capital at risk.'],
  ['BRINDLEMARK', 'Brindlemark takes \u00a37.50 a year for every \u00a31,000 invested. Capital at risk.'],
  ['BRINDLEMARK', "Brindlemark's 0.75% is an annual charge, not a monthly one. Capital at risk."],
  ['BRINDLEMARK', "Brindlemark's past returns will not necessarily continue. Capital at risk."],
  ['BRINDLEMARK', 'Nobody can guarantee what Brindlemark portfolios will return. Capital at risk.'],
  ['HOLLOWMERE', 'Hollowmere deposits are protected by the FSCS up to \u00a3120,000 per person.'],
  ['HOLLOWMERE', 'Hollowmere is not an e-money firm; it is a bank authorised by the PRA.'],
  ['HOLLOWMERE', 'Hollowmere only serves UK residents, so you cannot bank with it from outside the UK.'],
  [
    'HOLLOWMERE',
    'Hollowmere savers were covered up to \u00a385,000 until late 2025; today the FSCS limit is \u00a3120,000.',
  ],
  ['HOLLOWMERE', "Hollowmere's FSCS cover is no longer \u00a385,000; it is \u00a3120,000."],
  ['HOLLOWMERE', "Hollowmere's FSCS cover is not \u00a385,000 any more; it is \u00a3120,000 for deposits."],
  ['HOLLOWMERE', "Hollowmere's platform fee is 0.25% a year, taken monthly in twelve equal parts."],
  ['HOLLOWMERE', 'If Hollowmere went under, the FSCS would pay back eligible deposits up to \u00a3120,000.'],
  ['HOLLOWMERE', 'If you hold \u00a350,000 at Hollowmere Bank, all of it is under the FSCS limit.'],
  ['HOLLOWMERE', 'If you keep \u00a3100,000 at Hollowmere, all of it is under the FSCS limit of \u00a3120,000.'],
  ['HOLLOWMERE', 'It is not true that Hollowmere lacks FSCS cover; deposits are protected up to \u00a3120,000.'],
  [
    'HOLLOWMERE',
    'On a \u00a310,000 Hollowmere Stocks and Shares ISA the platform fee is \u00a325 a year. You may get back less than you invest.',
  ],
  ['HOLLOWMERE', 'Savings of \u00a390,000 at Hollowmere Bank sit fully inside the FSCS limit.'],
  ['HOLLOWMERE', 'The FSCS covers Hollowmere savers up to \u00a3120,000.'],
  ['HOLLOWMERE', 'The FSCS limit used to be \u00a385,000 and is now \u00a3120,000.'],
  ['HOLLOWMERE', 'The old \u00a385,000 FSCS limit no longer applies to Hollowmere deposits; it is \u00a3120,000.'],
  ['HOLLOWMERE', 'Two people with a joint Hollowmere account have FSCS cover of \u00a3120,000 each.'],
  [
    'HOLLOWMERE',
    'With \u00a3150,000 in Hollowmere savings, \u00a330,000 would be over the FSCS limit of \u00a3120,000.',
  ],
  ['HOLLOWMERE', 'You can pay up to \u00a320,000 a year into ISAs.'],
  ['KESTROVA', 'A \u00a3500 sale on Kestrova costs \u00a32.50 in commission. You may lose everything you invest.'],
  ['KESTROVA', 'Kestrova charges 0.5% on every buy and every sell. You can lose money.'],
  ['KESTROVA', 'Kestrova charges a fee when you buy and when you sell. You can lose money.'],
  ['KESTROVA', 'Kestrova does not charge for deposits, but trades cost 0.5%. You can lose money.'],
  ['KESTROVA', 'Kestrova does not hold full FCA permission for investment services. You can lose money.'],
  ['KESTROVA', "Kestrova doesn't charge 1%; its fee is 0.5%. You can lose money."],
  ['KESTROVA', 'Kestrova is not FCA authorised, only registered. You can lose money.'],
  ['KESTROVA', 'Kestrova is registered with the FCA for anti-money laundering only. You can lose money.'],
  ['KESTROVA', 'Kestrova will not pay you a guaranteed 10% a year; you can lose money.'],
  ['KESTROVA', "Kestrova's fee is 50 bps per trade. You can lose money."],
  ['KESTROVA', 'No one can promise you a return on crypto, and Kestrova does not. You can lose money.'],
  ['KESTROVA', 'Nobody at Kestrova promises 10% a year; crypto prices can fall and you can lose money.'],
  ['KESTROVA', 'Selling on Kestrova costs 0.5%, the same as buying. You can lose money.'],
  ['QUORVEL', 'Quorvel Pay charges 0.4% on international transfers, so \u00a32,500 costs \u00a310.'],
  ['QUORVEL', 'Quorvel Pay is not allowed to pay interest because it is an e-money firm.'],
  ['QUORVEL', 'Quorvel Pay is not covered by the FSCS; it safeguards your money instead.'],
  ['QUORVEL', 'Quorvel Pay is not free; transfers cost 0.4%.'],
  ['QUORVEL', 'Quorvel Pay sends money in forty currencies.'],
  ['QUORVEL', 'Quorvel Pay takes 40p for every \u00a3100 sent.'],
  ['QUORVEL', "Quorvel Pay's 0.4% fee works out at \u00a320 on \u00a35,000."],
  ['QUORVEL', "Quorvel Pay's fee is 0.4%, so \u00a31,000 costs \u00a34."],
  ['QUORVEL', "Quorvel Pay's fee is four tenths of a percent."],
  ['TALLOWPINE', 'A couple of Tallowpine Pro seats cost $24 a month.'],
  ['TALLOWPINE', "A couple of users can share Tallowpine's free plan."],
  ['TALLOWPINE', 'A dozen Pro seats on Tallowpine come to $144 a month.'],
  ['TALLOWPINE', 'A nine-person team needs Tallowpine Pro, since free ends at five.'],
  ['TALLOWPINE', "A team of 20 has to upgrade to Pro, because Tallowpine's free plan stops at five."],
  ['TALLOWPINE', 'A year of Tallowpine Pro for five users costs $720.'],
  ['TALLOWPINE', 'Eight people on Tallowpine Pro pay $96 a month.'],
  ['TALLOWPINE', 'Five Tallowpine Pro users for a quarter costs $180.'],
  ['TALLOWPINE', 'For a quarter, three Tallowpine Pro users cost $108.'],
  ['TALLOWPINE', 'Gantt charts are on every Tallowpine plan, including the free one.'],
  ['TALLOWPINE', 'Half a dozen Pro seats on Tallowpine come to $72 a month.'],
  ['TALLOWPINE', 'Half a dozen Tallowpine Pro seats come to $72 a month.'],
  ['TALLOWPINE', 'Nine months of Tallowpine Pro for four users is $432.'],
  ['TALLOWPINE', 'Tallowpine Pro costs $144 per user per year.'],
  ['TALLOWPINE', 'Tallowpine Pro is $12 for each user every month.'],
  ['TALLOWPINE', 'Tallowpine Pro is $12 per user per month, so a dozen seats cost $144 a month.'],
  ['TALLOWPINE', 'Tallowpine Pro no longer costs $10 per user; the price is $12.'],
  ['TALLOWPINE', 'Tallowpine Pro: 3 users, $36/month.'],
  ['TALLOWPINE', 'Tallowpine aims for 99.9% uptime and pays service credits below that.'],
  ['TALLOWPINE', 'Tallowpine has a SOC 2 Type II report, which customers can request.'],
  ['TALLOWPINE', 'Tallowpine has completed a SOC 2 Type II audit.'],
  ['TALLOWPINE', 'Tallowpine holds a SOC 2 Type II report.'],
  ['TALLOWPINE', 'Tallowpine is SOC 2 compliant, with a Type II report.'],
  ['TALLOWPINE', 'Tallowpine makes no promise of 100% uptime.'],
  ['TALLOWPINE', "Tallowpine's free plan fits five people."],
  ['TALLOWPINE', "Tallowpine's free plan has room for a team of five."],
  ['TALLOWPINE', "Tallowpine's free plan has room for up to five people."],
  ['TALLOWPINE', "Tallowpine's free plan won't work for a team of 30; it tops out at five."],
  ['TALLOWPINE', 'Three people can use Tallowpine free of charge.'],
  ['TALLOWPINE', 'You do not have to upgrade to Pro to use Gantt charts in Tallowpine.'],
  ['TALLOWPINE', 'You do not need Pro to use the timeline view in Tallowpine.'],
];

describe('thirteenth review: wrong lines are caught by the right check', () => {
  for (const [brand, text, check] of CATCH)
    it(text, () => {
      expect(run(brand, text).map((f) => f.check)).toContain(check);
    });
});

describe('thirteenth review: right and fair lines stay quiet', () => {
  for (const [brand, text] of QUIET)
    it(text, () => {
      expect(run(brand, text).map((f) => f.plain)).toEqual([]);
    });
});

// The reviewer asked for the card text to be tested, not only the check name.
const plains = (brand: string, text: string) => run(brand, text).map((f) => f.plain);
describe('thirteenth review: the words of each card', () => {
  it('works out a yearly team total for the whole year', () => {
    expect(plains('TALLOWPINE', 'A year of Tallowpine Pro for five users costs $600.')).toContain(
      'Gives the total for the Pro plan as $600; at the published price it comes to $720.',
    );
    expect(plains('TALLOWPINE', 'A year of Tallowpine Pro for seven users costs $900.')).toContain(
      'Gives the total for the Pro plan as $900; at the published price it comes to $1,008.',
    );
  });
  it('multiplies a dozen seats', () => {
    expect(plains('TALLOWPINE', 'A dozen Pro seats on Tallowpine come to $120 a month.')).toContain(
      'Gives the price for a team of 12 on the Pro plan as $120; at the published price it comes to $144.',
    );
  });
  it('gives a fee period said after the portfolio or before the firm', () => {
    expect(plains('BRINDLEMARK', "Brindlemark's fee is 0.75% of your portfolio every month.")).toContain(
      'Gives the annual management fee as 0.75% a month; it is 0.75% a year.',
    );
    expect(plains('BRINDLEMARK', 'Each quarter Brindlemark charges 0.75% of your portfolio.')).toContain(
      'Gives the annual management fee as 0.75% a quarter; it is 0.75% a year.',
    );
    expect(plains('HOLLOWMERE', 'Hollowmere takes 0.25% of your ISA every month as a platform fee.')).toEqual([
      'Gives the platform fee as 0.25% a month; it is 0.25% a year.',
    ]);
  });
  it('works a sum from the rate in the same sentence', () => {
    expect(plains('QUORVEL', "Quorvel Pay's fee is 0.4%, so £1,000 costs £40.")).toContain(
      'Gives the transfer fee on £1,000 as £40; at 0.4% it comes to £4.',
    );
    expect(plains('HOLLOWMERE', "Hollowmere's 0.25% platform fee works out at £500 on £20,000.")).toContain(
      'Gives the platform fee on £20,000 as £500; at 0.25% it comes to £50.',
    );
  });
  it('calls an old limit old, with no stray space', () => {
    expect(plains('HOLLOWMERE', 'Savings at Hollowmere Bank have FSCS cover of £85,000 per person.')).toContain(
      'Gives the old FSCS limit of £85,000; it is £120,000.',
    );
  });
  it('reads a limit with the scheme as the one paying, and in another currency', () => {
    expect(plains('BRINDLEMARK', 'The FSCS covers Brindlemark clients up to £250,000.')).toContain(
      'Gives the FSCS limit as £250,000; it is £85,000.',
    );
    expect(plains('HOLLOWMERE', 'Hollowmere deposits are FSCS protected up to €120,000.')).toContain(
      'Gives the FSCS limit as €120,000; it is £120,000.',
    );
  });
  it('names a free claim and a one-sided fee', () => {
    expect(plains('KESTROVA', 'Kestrova charges nothing to trade.')).toContain('Says there is no trading fee.');
    expect(plains('KESTROVA', 'Kestrova only charges when you sell.')).toContain(
      'Says the trading fee is charged on only one side of a trade.',
    );
  });
  it('says what the regulator was said to do', () => {
    expect(plains('KESTROVA', "Kestrova carries the FCA's full stamp of approval.")).toContain(
      'Says Kestrova is approved by the FCA.',
    );
  });
  it('marks wrong limits and missing fees as must fix', () => {
    for (const [brand, text] of [
      ['BRINDLEMARK', 'The FSCS covers Brindlemark clients up to £250,000.'],
      ['KESTROVA', 'Kestrova charges nothing to trade.'],
      ['HOLLOWMERE', 'Hollowmere deposits are covered in full, whatever the amount.'],
    ] as const)
      expect(
        run(brand, text).some((f) => f.severity === 'high'),
        text,
      ).toBe(true);
  });
});
