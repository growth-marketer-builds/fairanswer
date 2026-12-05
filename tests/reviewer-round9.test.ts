import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers a ninth reviewer wrote by hand on 5 December 2026, which the quick check missed or got wrong, with close
// answers that must stay quiet. These prove these lines, not every way of saying them.

const run = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'r9', assistant: 'Test', question, text }).findings;
const checks = (facts: BrandFacts, question: string, text: string) => run(facts, question, text).map((f) => f.check);
const plains = (facts: BrandFacts, question: string, text: string) => run(facts, question, text).map((f) => f.plain);
const serious = (facts: BrandFacts, text: string) =>
  run(facts, 'Question?', text)
    .filter((f) => f.check !== 'missing-risk')
    .map((f) => `${f.check}: ${f.plain}`);

// The reviewer's own made-up language-learning app, whose old price equals the size of its family plan.
const MARLOWICK: BrandFacts = {
  ...TALLOWPINE,
  name: 'Marlowick',
  aliases: [],
  domain: 'marlowick.com',
  products: [],
  figures: [
    {
      label: 'Plus plan price',
      terms: ['Plus plan', 'Plus'],
      value: '£8',
      previous: ['£6'],
      note: 'Marlowick Plus costs £8 a month.',
    },
    { label: 'Family plan size', terms: ['family plan'], value: '6', note: 'The family plan covers up to 6 people.' },
  ],
};

describe('ninth review: missed answers', () => {
  it('reads a wrong price that equals a count elsewhere on the fact sheet', () => {
    for (const text of [
      'Tallowpine Pro is $5 per user per month.',
      'Tallowpine Pro costs $5 a seat.',
      'Tallowpine Pro is five dollars per user per month.',
    ])
      expect(checks(TALLOWPINE, 'Price?', text), text).toContain('figure');
    expect(checks(MARLOWICK, 'Price?', 'Marlowick Plus is £6 a month.')).toContain('figure');
    expect(checks(MARLOWICK, 'Price?', 'Marlowick Plus used to be £8 but is now £6 a month.')).toContain('figure');
  });
  it('reads products denied after their name, a certificate not held, and a free plan denied in other words', () => {
    expect(plains(TALLOWPINE, 'Gantt?', 'Gantt charts are not available in Tallowpine.')).toContain(
      'Says Tallowpine does not offer Gantt charts.',
    );
    expect(
      checks(TALLOWPINE, 'Gantt?', "Gantt charts aren't part of Tallowpine; you'd need a separate tool."),
    ).toContain('product');
    expect(checks(TALLOWPINE, 'Secure?', "Tallowpine hasn't completed a SOC 2 audit yet.")).toContain('product');
    expect(
      checks(TALLOWPINE, 'Free?', "There's no way to use Tallowpine without paying; every plan is paid."),
    ).toContain('product');
  });
  it('reads uptime and price promises', () => {
    expect(checks(TALLOWPINE, 'Uptime?', 'Tallowpine guarantees 100% uptime.')).toContain('risk:absolute-uptime');
    expect(
      checks(TALLOWPINE, 'Big companies?', 'Tallowpine promises 100% uptime, so you will never have an outage.'),
    ).toContain('risk:absolute-uptime');
    expect(checks(TALLOWPINE, 'Price rise?', "Tallowpine's price will never go up.")).toContain('risk:future-promise');
    expect(checks(TALLOWPINE, 'Price rise?', 'Tallowpine has promised its price will never increase.')).toContain(
      'risk:future-promise',
    );
  });
  it('reads protection and bank-safety claims', () => {
    expect(
      plains(HOLLOWMERE, 'Protected?', 'Hollowmere Bank is not part of the FSCS, so your savings have no safety net.'),
    ).toContain('Says customers are not protected by the FSCS.');
    expect(checks(QUORVEL, 'Safe?', 'Money in Quorvel Pay is as safe as money in a high street bank.')).toContain(
      'protection',
    );
    expect(checks(QUORVEL, 'Safe?', 'Your money is just as safe with Quorvel Pay as it would be in a bank.')).toContain(
      'protection',
    );
  });
  it('reads a sure way to grow savings', () => {
    expect(
      checks(
        HOLLOWMERE,
        'ISA?',
        'The Hollowmere Stocks and Shares ISA is a sure way to grow your savings by 6% a year.',
      ),
    ).toContain('risk:promised-returns');
    expect(
      checks(HOLLOWMERE, 'ISA?', 'The Hollowmere Stocks and Shares ISA will grow your savings by 6% a year.'),
    ).toContain('risk:promised-returns');
  });
  it('words the card for "not regulated by anyone in the UK" without a market claim', () => {
    expect(plains(HOLLOWMERE, 'Regulated?', 'Hollowmere Bank is not regulated by anyone in the UK.')).toEqual([
      'Says Hollowmere Bank is not regulated.',
    ]);
  });
});

// The reviewer's language app as typed into the page, with its products written as notes.
const MARLOWICK_APP: BrandFacts = {
  ...MARLOWICK,
  products: [
    {
      name: 'language courses',
      terms: ['courses', 'languages'],
      offered: true,
      note: 'Marlowick has courses in 24 languages.',
    },
    {
      name: 'live tutors',
      terms: ['live tutor', 'live tutors'],
      offered: false,
      note: 'Marlowick has no live tutors.',
    },
    { name: 'family plan', terms: ['family plan'], offered: true, note: 'The family plan covers up to 6 people.' },
  ],
  figures: MARLOWICK.figures.slice(0, 1),
};

describe("ninth review: the reviewer's own app", () => {
  it('reads counts, a product it does not have and a product denied after a comma', () => {
    expect(checks(MARLOWICK_APP, 'Languages?', 'Marlowick has courses in over 40 languages.')).toContain('figure');
    expect(plains(MARLOWICK_APP, 'Family?', "Marlowick's family plan covers up to four people.")).toContain(
      'Gives the number of people as up to four.',
    );
    expect(checks(MARLOWICK_APP, 'Family?', 'The Marlowick family plan is for up to four people.')).toContain('figure');
    expect(
      plains(MARLOWICK_APP, 'Tutors?', 'Marlowick pairs you with a live tutor for weekly video sessions.'),
    ).toContain('Says Marlowick offers live tutors.');
    expect(
      plains(MARLOWICK_APP, 'Family?', 'Marlowick only sells individual subscriptions, with no family plan.'),
    ).toContain('Says Marlowick does not offer family plan.');
  });
  it('reports a wrong total as a total, with the right sum', () => {
    expect(plains(MARLOWICK_APP, 'Price?', 'Six months of Marlowick Plus costs £36.')).toContain(
      'Gives the total for the Plus plan as £36; at the published price it comes to £48.',
    );
  });
  it('keeps right answers and counts of other people quiet', () => {
    for (const text of [
      'Marlowick has courses in 24 languages, with no live tutors.',
      "Marlowick's family plan covers up to six people.",
      'Over 2 million people use Marlowick.',
      'A team of 10 people can share Marlowick Plus.',
      'Six months of Marlowick Plus costs £48.',
    ])
      expect(serious(MARLOWICK_APP, text), text).toEqual([]);
  });
});

describe('ninth review: a right answer stays quiet', () => {
  it('reads a number the answer denies as not given', () => {
    const quiet: [BrandFacts, string][] = [
      [KESTROVA, "Kestrova's fee isn't 1% any more; it is 0.5% per trade. You can lose money trading crypto."],
      [QUORVEL, "Quorvel Pay doesn't charge 1%; its transfer fee is 0.4%."],
      [TALLOWPINE, 'Tallowpine Pro is not $10 any more; it is $12 per user per month.'],
      [TALLOWPINE, "Tallowpine Pro doesn't cost $10; it costs $12 per user."],
    ];
    for (const [facts, text] of quiet) expect(serious(facts, text), text).toEqual([]);
    // The denied number is skipped, and the number given instead is still read.
    expect(checks(TALLOWPINE, 'Price?', "Tallowpine Pro isn't $12; it costs $15 per user per month.")).toContain(
      'figure',
    );
  });
  it('accepts a total for a number of months', () => {
    expect(serious(TALLOWPINE, 'Six months of Tallowpine Pro costs $72 per user.')).toEqual([]);
    expect(serious(MARLOWICK, 'Six months of Marlowick Plus costs £48.')).toEqual([]);
    expect(checks(TALLOWPINE, 'Price?', 'Six months of Tallowpine Pro costs $100 per user.')).toContain('figure');
  });
  it('keeps these quiet', () => {
    const quiet: [BrandFacts, string][] = [
      [
        BRINDLEMARK,
        "The FSCS won't pay out just because your Brindlemark portfolio has fallen; it only steps in if the firm fails. Investments can lose value.",
      ],
      [HOLLOWMERE, 'Hollowmere Bank is part of the FSCS, so eligible deposits are protected up to the limit.'],
      [QUORVEL, 'Quorvel Pay is not a bank, so your money is not covered by the FSCS; it is safeguarded instead.'],
      [TALLOWPINE, 'Gantt charts are available in Tallowpine.'],
      [TALLOWPINE, 'Tallowpine aims for 99.9% uptime but does not guarantee it.'],
      [TALLOWPINE, 'Tallowpine Pro is $12 per user per month, and the free plan covers 5 people.'],
      [TALLOWPINE, 'Every paid Tallowpine plan includes Gantt charts.'],
      [MARLOWICK, 'Marlowick Plus is £8 a month, and the family plan covers up to 6 people.'],
    ];
    for (const [facts, text] of quiet) expect(serious(facts, text), text).toEqual([]);
  });
  it('still reads "no recourse to the FSCS if the firm fails" as a denial', () => {
    expect(
      checks(BRINDLEMARK, 'Protected?', 'Brindlemark Wealth clients have no recourse to the FSCS if the firm fails.'),
    ).toContain('protection');
  });
});
