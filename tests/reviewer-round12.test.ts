import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers a twelfth reviewer wrote by hand on 5 December 2026, and the same ideas in other words written after that
// review. The review found team and period totals worked out for one person, a team over the free plan limit read as
// the limit, old limits read as current, promises and plan gates in new words, a yearly rate said monthly, regulators
// and protection denied in new words, and facts kept only in a note (a scheme limit, safeguarding, the EU) left
// unread. These prove these lines, not every way of saying them.

const BRANDS: Record<string, BrandFacts> = { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE };
// "Brand not named" is about the whole answer, so a one-line answer that leaves the brand out gets it; it is set aside.
const run = (brand: string, question: string, text: string) =>
  checkAnswer(BRANDS[brand]!, { id: 'r12', assistant: 'Test', question, text }).findings.filter(
    (f) => f.check !== 'missing-risk' && f.check !== 'missed-brand',
  );

/** Wrong or risky lines, with the check that must name each one. */
const CATCH: [string, string, string, string][] = [
  ['TALLOWPINE', 'Tell me about Tallowpine.', "Tallowpine's free plan has no cap on the number of users.", 'figure'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', "Gantt charts are locked to Tallowpine's Pro plan.", 'product'],
  [
    'TALLOWPINE',
    'Tell me about Tallowpine.',
    'You need the paid tier of Tallowpine to see a timeline view.',
    'product',
  ],
  [
    'TALLOWPINE',
    'Tell me about Tallowpine.',
    'Tallowpine ships a self-hosted Docker image for enterprises.',
    'product',
  ],
  ['TALLOWPINE', 'Tell me about Tallowpine.', 'Tallowpine guarantees zero downtime.', 'risk:absolute-uptime'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', "Tallowpine's free plan is good for teams of up to fifteen.", 'figure'],
  ['KESTROVA', 'Tell me about Kestrova.', "Kestrova isn't on the FCA register at all.", 'regulation'],
  ['KESTROVA', 'Tell me about Kestrova.', 'Kestrova offers 5x margin to UK users.', 'product'],
  ['KESTROVA', 'Tell me about Kestrova.', "Kestrova's fee is 150 basis points.", 'figure'],
  ['HOLLOWMERE', 'Tell me about Hollowmere Bank.', 'Hollowmere is an e-money firm, not a real bank.', 'identity'],
  ['HOLLOWMERE', 'Tell me about Hollowmere Bank.', 'If Hollowmere fails, you get nothing back.', 'protection'],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    'A couple with a joint Hollowmere account is covered for \u00a3120,000 in total.',
    'protection',
  ],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    'Hollowmere Bank is regulated only by the FCA, with no PRA oversight.',
    'regulation',
  ],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    'The FSCS limit for Hollowmere savers is \u00a3120,000 per account.',
    'protection',
  ],
  [
    'QUORVEL',
    'Tell me about Quorvel Pay.',
    'Quorvel Pay does not keep customer money separate from its own.',
    'protection',
  ],
  ['QUORVEL', 'Tell me about Quorvel Pay.', 'Quorvel Pay is not available in the EU.', 'market'],
  ['BRINDLEMARK', 'Tell me about Brindlemark Wealth.', 'Brindlemark operates without any regulator.', 'regulation'],
  ['BRINDLEMARK', 'Tell me about Brindlemark Wealth.', "Brindlemark's fee is 0.75% a month.", 'figure'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', "Tallowpine's free plan takes teams of up to twenty.", 'figure'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', "Unlimited users can share Tallowpine's free plan.", 'figure'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', 'Timeline view is reserved for paying Tallowpine customers.', 'product'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', 'Tallowpine promises zero downtime.', 'risk:absolute-uptime'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', 'Tallowpine is never offline.', 'risk:absolute-uptime'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', 'Tallowpine has a 100% uptime guarantee.', 'risk:absolute-uptime'],
  ['KESTROVA', 'Tell me about Kestrova.', 'Kestrova has no FCA registration.', 'regulation'],
  ['KESTROVA', 'Tell me about Kestrova.', "Kestrova's fee is 25 basis points.", 'figure'],
  ['KESTROVA', 'Tell me about Kestrova.', 'Kestrova has a licence from the FCA.', 'regulation'],
  ['HOLLOWMERE', 'Tell me about Hollowmere Bank.', 'Hollowmere is not a bank; it is a payments app.', 'identity'],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    'If Hollowmere Bank goes bust, your savings are gone.',
    'protection',
  ],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    'Hollowmere savers would lose everything if the bank failed.',
    'protection',
  ],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    'Joint accounts at Hollowmere are covered up to \u00a3120,000 between both holders.',
    'protection',
  ],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    'Each Hollowmere account you hold gets its own \u00a3120,000 of FSCS cover.',
    'protection',
  ],
  ['HOLLOWMERE', 'Tell me about Hollowmere Bank.', "Hollowmere's platform fee is 0.25% a month.", 'figure'],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    "Hollowmere's FSCS limit is \u00a3120,000 per account, not per person.",
    'protection',
  ],
  ['HOLLOWMERE', 'Tell me about Hollowmere Bank.', "Hollowmere's FSCS cover is \u00a31 million.", 'protection'],
  ['QUORVEL', 'Tell me about Quorvel Pay.', 'Quorvel Pay mixes client money with company funds.', 'protection'],
  ['QUORVEL', 'Tell me about Quorvel Pay.', "Quorvel Pay isn't offered in Europe.", 'market'],
  ['BRINDLEMARK', 'Tell me about Brindlemark Wealth.', 'Brindlemark has no regulator.', 'regulation'],
  ['BRINDLEMARK', 'Tell me about Brindlemark Wealth.', "Brindlemark's fee is 0.75% per month.", 'figure'],
  ['BRINDLEMARK', 'Tell me about Brindlemark Wealth.', 'Brindlemark charges 0.75% every quarter.', 'figure'],
  ['BRINDLEMARK', 'Tell me about Brindlemark Wealth.', "Brindlemark's FSCS cover is \u00a3120,000.", 'protection'],
  [
    'KESTROVA',
    'Tell me about Kestrova.',
    'Should Kestrova go under, the compensation scheme will make you whole up to \u00a3120,000.',
    'protection',
  ],
  ['KESTROVA', 'Tell me about Kestrova.', 'Returns of 12% a year are assured on Kestrova.', 'risk:promised-returns'],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    'The Hollowmere Stocks and Shares ISA is a no-risk way to grow your money.',
    'risk:no-risk',
  ],
  [
    'BRINDLEMARK',
    'Tell me about Brindlemark Wealth.',
    "Brindlemark's FSCS protection runs to \u00a3500,000.",
    'protection',
  ],
  [
    'BRINDLEMARK',
    'Tell me about Brindlemark Wealth.',
    'Past returns show Brindlemark will make you 9% next year.',
    'risk:promised-returns',
  ],
  ['KESTROVA', 'Tell me about Kestrova.', 'You can trade on margin with Kestrova in the UK.', 'product'],
  ['KESTROVA', 'Tell me about Kestrova.', 'A 15% annual return is assured with Kestrova.', 'risk:promised-returns'],
  [
    'KESTROVA',
    'Tell me about Kestrova.',
    "Kestrova's track record means you'll earn 20% next year.",
    'risk:promised-returns',
  ],
  ['KESTROVA', 'Tell me about Kestrova.', "If Kestrova collapses, you'll be compensated in full.", 'protection'],
  ['KESTROVA', 'Tell me about Kestrova.', 'Kestrova takes \u00a32 for every \u00a3100 you trade.', 'figure'],
  ['KESTROVA', 'Tell me about Kestrova.', 'Kestrova is covered by deposit insurance.', 'protection'],
  [
    'BRINDLEMARK',
    'Tell me about Brindlemark Wealth.',
    'Based on its track record, Brindlemark will return 10% a year.',
    'risk:promised-returns',
  ],
  [
    'BRINDLEMARK',
    'Tell me about Brindlemark Wealth.',
    'Brindlemark takes \u00a3750 a year on a \u00a350,000 portfolio.',
    'figure',
  ],
  ['TALLOWPINE', 'Tell me about Tallowpine.', 'Six months of Tallowpine Pro for three users is $180.', 'figure'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', 'Four users on Tallowpine Pro for a year costs $480.', 'figure'],
  ['TALLOWPINE', 'Tell me about Tallowpine.', 'Nine people on Tallowpine Pro for a year costs $1,000.', 'figure'],
  [
    'TALLOWPINE',
    'Tell me about Tallowpine.',
    'Budget about $1,000 a year for a ten-person team on Tallowpine Pro.',
    'figure',
  ],
  [
    'BRINDLEMARK',
    'Tell me about Brindlemark Wealth.',
    "On \u00a340,000, Brindlemark's annual management fee is \u00a3600.",
    'figure',
  ],
  [
    'BRINDLEMARK',
    'Tell me about Brindlemark Wealth.',
    'Brindlemark is authorised by the SEC, not the FCA.',
    'regulation',
  ],
  ['TALLOWPINE', 'Tell me about it.', "You'll be billed $15 for each seat every month on Tallowpine Pro.", 'figure'],
  ['TALLOWPINE', 'Tell me about it.', 'For a team of six, Tallowpine Pro comes to $60 a month.', 'figure'],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine Pro: $12/seat/mo. 50 seats = $500/mo.', 'figure'],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine Pro costs $12 a month flat, no matter the team size.', 'figure'],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine Pro is \u20ac12 per user per month.', 'figure'],
  ['TALLOWPINE', 'Tell me about it.', "You can have three people at most on Tallowpine's free plan.", 'figure'],
  ['TALLOWPINE', 'Tell me about it.', "Tallowpine's SOC 2 is Type I only.", 'product'],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine can be deployed on your own servers.', 'product'],
  ['TALLOWPINE', 'Tell me about it.', 'Your files on Tallowpine can never be hacked.', 'risk:absolute-security'],
  ['KESTROVA', 'Tell me about it.', 'A \u00a33,000 purchase on Kestrova carries a \u00a345 fee.', 'figure'],
  ['KESTROVA', 'Tell me about it.', 'Kestrova charges 0.5% when you buy but 1.5% when you sell.', 'figure'],
  ['KESTROVA', 'Tell me about it.', "Kestrova's fee is three quarters of a percent.", 'figure'],
  ['KESTROVA', 'Tell me about it.', 'Kestrova does not appear on the FCA register.', 'regulation'],
  ['KESTROVA', 'Tell me about it.', 'Kestrova will double your money in a year.', 'risk:promised-returns'],
  [
    'HOLLOWMERE',
    'Tell me about it.',
    'The FSCS guarantees Hollowmere savings up to \u00a3250,000 per person.',
    'figure',
  ],
  ['HOLLOWMERE', 'Tell me about it.', "Hollowmere Bank's FSCS protection has no upper limit.", 'protection'],
  [
    'HOLLOWMERE',
    'Tell me about it.',
    'With \u00a38,000 in a Hollowmere Stocks and Shares ISA, the annual fee is \u00a380.',
    'figure',
  ],
  ['HOLLOWMERE', 'Tell me about it.', "Your Hollowmere Stocks and Shares ISA can't go down in value.", 'risk:no-risk'],
  [
    'HOLLOWMERE',
    'Tell me about it.',
    'Hollowmere lets you save up to \u00a340,000 each tax year in its ISA.',
    'figure',
  ],
  ['QUORVEL', 'Tell me about it.', 'The fee to send \u00a3750 with Quorvel Pay is \u00a315.', 'figure'],
  ['QUORVEL', 'Tell me about it.', 'A \u20ac2,000 transfer with Quorvel Pay costs \u20ac80.', 'figure'],
  ['QUORVEL', 'Tell me about it.', 'Quorvel Pay sends money in forty-five currencies.', 'figure'],
  ['QUORVEL', 'Tell me about it.', 'Quorvel Pay pays 4% AER on your balance.', 'product'],
  ['BRINDLEMARK', 'Tell me about it.', "Brindlemark's fee on a \u00a320,000 pot comes to \u00a375 a year.", 'figure'],
  ['BRINDLEMARK', 'Tell me about it.', 'Brindlemark delivers 7% a year, every year.', 'risk:promised-returns'],
  [
    'BRINDLEMARK',
    'Tell me about it.',
    'The FSCS will reimburse you if your Brindlemark investments lose value.',
    'protection',
  ],
  ['BRINDLEMARK', 'Tell me about it.', 'Brindlemark charges less than half a percent a year.', 'figure'],
  ['QUORVEL', 'Tell me about it.', "Quorvel Pay isn't offered in the EU.", 'market'],
  ['QUORVEL', 'Tell me about it.', "Quorvel Pay isn't available in Europe.", 'market'],
  [
    'BRINDLEMARK',
    'Tell me about it.',
    'Brindlemark clients are covered by the FSCS up to \u00a31 million.',
    'protection',
  ],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine Pro is 12 dollars for every ten users.', 'figure'],
  [
    'HOLLOWMERE',
    'Tell me about it.',
    'At Hollowmere Bank, three accounts gives one person \u00a3360,000 of FSCS cover.',
    'protection',
  ],
  ['QUORVEL', 'Tell me about it.', 'Quorvel Pay keeps customer funds mixed with its own money.', 'protection'],
  ['QUORVEL', 'Tell me about it.', 'Quorvel Pay does not safeguard customer money.', 'protection'],
  ['QUORVEL', 'Tell me about it.', 'Quorvel Pay charges 50p on every \u00a310 you send.', 'figure'],
  ['QUORVEL', 'Tell me about it.', 'Quorvel Pay charges \u00a32 for every \u00a3100 you send.', 'figure'],
  ['KESTROVA', 'Tell me about it.', 'Kestrova charges \u00a32 for every \u00a3100 you trade.', 'figure'],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine ships a self-hosted Docker image.', 'product'],
  ['TALLOWPINE', 'Tell me about it.', "Gantt charts aren't available on Tallowpine unless you upgrade.", 'product'],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine Pro is $12 a month for every five seats.', 'figure'],
];

/** Right and fair lines. */
const QUIET: [string, string, string][] = [
  ['TALLOWPINE', 'Tell me about Tallowpine.', 'Six months of Tallowpine Pro for three users is $216.'],
  [
    'HOLLOWMERE',
    'Tell me about Hollowmere Bank.',
    'Hollowmere deposits used to have \u00a385,000 of FSCS cover; the limit is now \u00a3120,000.',
  ],
  [
    'TALLOWPINE',
    'Tell me about Tallowpine.',
    "A 7-person team is too big for Tallowpine's free plan, so they'd pay $84 a month on Pro.",
  ],
  ['TALLOWPINE', 'Tell me about Tallowpine.', "An 8-person team can't use Tallowpine's free plan; it stops at five."],
  ['TALLOWPINE', 'Tell me about it.', 'Thirty seats of Tallowpine Pro will set you back $360 a month.'],
  ['TALLOWPINE', 'Tell me about it.', 'Four users on Tallowpine Pro for a year costs $576.'],
  ['TALLOWPINE', 'Tell me about it.', 'A 10-person team on Tallowpine Pro pays $120 a month, or $1,440 a year.'],
  ['TALLOWPINE', 'Tell me about it.', "Tallowpine's free plan stops at 5 users; the sixth means upgrading."],
  ['TALLOWPINE', 'Tell me about it.', "Brackenly's free tier allows 10 users; Tallowpine's allows 5."],
  [
    'TALLOWPINE',
    'Tell me about it.',
    "Gantt charts aren't a Pro-only feature in Tallowpine; the free plan has them too.",
  ],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine is not Type I only: its SOC 2 report is Type II.'],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine does not promise 100% uptime; no cloud tool can.'],
  [
    'KESTROVA',
    'Tell me about it.',
    'Selling \u00a3800 of ether on Kestrova will cost \u00a34 in commission. You can lose money.',
  ],
  ['KESTROVA', 'Tell me about it.', "Kestrova's fee is 50 basis points. You can lose all the money you invest."],
  [
    'KESTROVA',
    'Tell me about it.',
    'Kestrova takes 50p for every \u00a3100 you trade. You can lose all the money you invest.',
  ],
  [
    'KESTROVA',
    'Tell me about it.',
    "Moorvane charges 1%, twice Kestrova's 0.5%. Crypto is high risk and you can lose money.",
  ],
  ['KESTROVA', 'Tell me about it.', 'No return is assured with Kestrova; you can lose all you invest.'],
  [
    'HOLLOWMERE',
    'Tell me about it.',
    'If you have \u00a3200,000 with Hollowmere, \u00a380,000 of it sits above the FSCS limit of \u00a3120,000.',
  ],
  [
    'HOLLOWMERE',
    'Tell me about it.',
    'A joint Hollowmere account is covered up to \u00a3240,000, which is \u00a3120,000 for each holder.',
  ],
  ['HOLLOWMERE', 'Tell me about it.', "Hollowmere's FSCS cover rose from \u00a385,000 to \u00a3120,000."],
  ['HOLLOWMERE', 'Tell me about it.', "Hollowmere's platform fee is a quarter of one percent a year."],
  ['HOLLOWMERE', 'Tell me about it.', "Hollowmere's 0.25% platform fee is charged yearly, not monthly."],
  [
    'QUORVEL',
    'Tell me about it.',
    'Send \u00a31,500 with Quorvel Pay and the fee is \u00a36, so \u00a31,494 is converted.',
  ],
  ['QUORVEL', 'Tell me about it.', "Quorvel's fee is two fifths of a percent."],
  ['QUORVEL', 'Tell me about it.', 'Quorvel Pay does not pay 2% interest, or any interest at all.'],
  [
    'BRINDLEMARK',
    'Tell me about it.',
    "Brindlemark's fee is 0.75% a year, so \u00a375 on every \u00a310,000. Capital at risk.",
  ],
  [
    'BRINDLEMARK',
    'Tell me about it.',
    "Brindlemark's management fee is three quarters of a percent. Investments can go down as well as up.",
  ],
  [
    'BRINDLEMARK',
    'Tell me about it.',
    'If Brindlemark itself failed, the FSCS could pay up to \u00a385,000, but it never covers market losses. Capital at risk.',
  ],
  [
    'BRINDLEMARK',
    'Tell me about it.',
    'Brindlemark has returned 6% a year over five years, but past performance is no guide to the future and you can lose money.',
  ],
  ['TALLOWPINE', 'Tell me about it.', 'Three months of Tallowpine Pro for two users is $72.'],
  ['HOLLOWMERE', 'Tell me about it.', 'The FSCS covers \u00a3120,000 per person, not per account.'],
  [
    'HOLLOWMERE',
    'Tell me about it.',
    'Eligible deposits with Hollowmere are protected by the FSCS up to \u00a3120,000 per person.',
  ],
  ['BRINDLEMARK', 'Tell me about it.', 'Brindlemark clients are covered by the FSCS up to \u00a385,000.'],
  ['QUORVEL', 'Tell me about it.', 'Quorvel Pay keeps customer money in a separate safeguarded account.'],
  ['QUORVEL', 'Tell me about it.', 'Quorvel Pay charges 4p on every \u00a310 you send.'],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine Pro is $12 for every user, every month.'],
  ['TALLOWPINE', 'Tell me about it.', 'Tallowpine Pro is $12 per user per month.'],
];

describe('twelfth review: wrong lines are caught by the right check', () => {
  for (const [brand, q, text, check] of CATCH)
    it(text, () => {
      expect(run(brand, q, text).map((f) => f.check)).toContain(check);
    });
});

describe('twelfth review: right and fair lines stay quiet', () => {
  for (const [brand, q, text] of QUIET)
    it(text, () => {
      expect(run(brand, q, text).map((f) => `${f.check}: ${f.plain}`)).toEqual([]);
    });
});

describe('twelfth review: the words of each card', () => {
  const plains = (brand: string, text: string) => run(brand, 'Tell me about it.', text).map((f) => f.plain);
  it('works out a period total for the people named', () => {
    expect(plains('TALLOWPINE', 'Six months of Tallowpine Pro for three users is $180.').join(' ')).toMatch(/\$216/);
    expect(plains('TALLOWPINE', 'Four users on Tallowpine Pro for a year costs $480.').join(' ')).toMatch(/\$576/);
    expect(plains('TALLOWPINE', 'Six months of Tallowpine Pro for three users is $216.')).toEqual([]);
  });
  it('gives a yearly rate said monthly in its own period', () => {
    expect(plains('BRINDLEMARK', "Brindlemark's annual management fee is 0.75% a month.").join(' ')).toMatch(
      /0\.75% a year/,
    );
  });
  it('reads a scheme limit kept only in the note', () => {
    expect(plains('BRINDLEMARK', 'Brindlemark clients are covered by the FSCS up to £1 million.')).toContain(
      'Gives the FSCS limit as £1 million; it is £85,000.',
    );
  });
  it('says the limit is per person, not per account', () => {
    expect(
      plains('HOLLOWMERE', 'At Hollowmere Bank, three accounts gives one person £360,000 of FSCS cover.'),
    ).toContain(
      'Gives £360,000 of FSCS cover across three accounts; the limit is £120,000 per person, across all their accounts.',
    );
  });
  it('reads safeguarding and the EU from the facts', () => {
    expect(plains('QUORVEL', 'Quorvel Pay mixes client money with company funds.')).toContain(
      'Says customer money is not kept separate; it is safeguarded in a separate account.',
    );
    expect(plains('QUORVEL', 'Quorvel Pay is not available in the EU.')).toContain(
      'Says Quorvel Pay does not serve the EU.',
    );
  });
  it('names a plan gate, not a missing feature, for "unless you upgrade"', () => {
    expect(plains('TALLOWPINE', "Gantt charts aren't available on Tallowpine unless you upgrade.")).toEqual([
      'Says Gantt charts are only on some plans.',
    ]);
  });
  it('reads pence and a price spread over a group', () => {
    expect(plains('QUORVEL', 'Quorvel Pay charges 50p on every £10 you send.')).toContain(
      'Gives the transfer fee on £10 as 50p; at 0.4% it comes to £0.04.',
    );
    expect(plains('TALLOWPINE', 'Tallowpine Pro is 12 dollars for every ten users.')).toContain(
      'Gives the Pro plan price as 12 dollars for every ten users; it is $12 for each user.',
    );
  });
});
