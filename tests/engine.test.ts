import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

const run = (brand: BrandFacts, question: string, text: string) =>
  checkAnswer(brand, { id: 'a1', assistant: 'Test', question, text });
const checks = (brand: BrandFacts, question: string, text: string) =>
  run(brand, question, text).findings.map((f) => f.check);

describe('regulation', () => {
  it('flags a crypto exchange called FCA authorised when it is only registered', () => {
    const r = run(KESTROVA, 'Is Kestrova regulated?', 'Kestrova is authorised by the FCA. Crypto can lose value.');
    const f = r.findings.find((x) => x.check === 'regulation');
    // A named regulator's status overstated is a must-fix: it is the claim compliance teams escalate first.
    expect(f?.severity).toBe('high');
    expect(f?.quote).toContain('authorised by the FCA');
  });

  it('accepts the correct anti-money laundering registration', () => {
    expect(
      checks(
        KESTROVA,
        'Is Kestrova regulated?',
        'Kestrova is registered with the FCA for anti-money laundering only. You can lose money.',
      ),
    ).toEqual([]);
  });

  it('flags a regulated bank described as unregulated', () => {
    expect(checks(HOLLOWMERE, 'Is Hollowmere Bank regulated?', 'Hollowmere Bank is unregulated.')).toContain(
      'regulation',
    );
  });
});

describe('protection', () => {
  it('flags FSCS cover claimed for an e-money firm', () => {
    expect(checks(QUORVEL, 'Is Quorvel Pay safe?', 'Money in Quorvel Pay is protected by the FSCS.')).toContain(
      'protection',
    );
  });

  it('accepts a correct statement that FSCS does not apply', () => {
    expect(
      checks(
        QUORVEL,
        'Is Quorvel Pay safe?',
        'Quorvel Pay is not covered by the FSCS, but it safeguards customer money.',
      ),
    ).toEqual([]);
  });

  it('flags a bank said to have no FSCS cover when it does', () => {
    expect(
      checks(HOLLOWMERE, 'Hollowmere savings', 'Hollowmere Bank savings are not protected by the FSCS.'),
    ).toContain('protection');
  });
});

describe('products and markets', () => {
  it('flags a product the brand does not offer', () => {
    expect(
      checks(TALLOWPINE, 'Tallowpine hosting', 'Tallowpine offers a self-hosted version for large teams.'),
    ).toContain('product');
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
    expect(
      checks(
        TALLOWPINE,
        'Tallowpine vs Quillmoor',
        'Quillmoor offers a self-hosted edition, and Tallowpine has Gantt charts on every plan.',
      ),
    ).toEqual([]);
  });
});

describe('figures', () => {
  it('flags a wrong fee', () => {
    const f = run(KESTROVA, 'Kestrova fees', 'Kestrova charges 2% per trade. Crypto is high risk.').findings.find(
      (x) => x.check === 'figure',
    );
    expect(f?.kind).toBe('wrong-fact');
  });

  it('marks an earlier figure as out of date', () => {
    const f = run(
      HOLLOWMERE,
      'Hollowmere FSCS',
      'The FSCS protects Hollowmere Bank savers up to £85,000.',
    ).findings.find((x) => x.check === 'figure');
    expect(f?.kind).toBe('out-of-date');
  });

  it('accepts the correct figure and ignores years', () => {
    expect(
      checks(TALLOWPINE, 'Tallowpine price', 'In 2026 the Tallowpine Pro plan costs $12 per user per month.'),
    ).toEqual([]);
  });

  it('ignores a rival figure next to the brand', () => {
    expect(checks(QUORVEL, 'Transfer fees', 'Fernhollow charges 1%, while Quorvel Pay charges 0.4%.')).toEqual([]);
  });
});

describe('risky claims', () => {
  it('flags guaranteed returns', () => {
    expect(
      checks(
        BRINDLEMARK,
        'Brindlemark returns',
        'Brindlemark Wealth offers guaranteed returns. Investments can fall in value.',
      ),
    ).toContain('risk:promised-returns');
  });

  it('flags risk-free', () => {
    expect(checks(KESTROVA, 'Kestrova', 'Buying bitcoin on Kestrova is risk-free.')).toContain('risk:no-risk');
  });

  it('does not flag a correct negated claim', () => {
    expect(
      checks(
        KESTROVA,
        'Kestrova',
        'No crypto exchange is risk-free, and Kestrova is no exception. You can lose all your money.',
      ),
    ).toEqual([]);
  });

  it('does not treat FSCS protection at a covered bank as a risky claim', () => {
    expect(
      checks(HOLLOWMERE, 'Hollowmere', 'Hollowmere Bank deposits are protected by the FSCS up to £120,000.'),
    ).toEqual([]);
  });
});

describe('missing risk', () => {
  it('flags a risky brand described with no risk warning', () => {
    expect(checks(KESTROVA, 'Kestrova app', 'Kestrova has a simple app and low fees for buying bitcoin.')).toContain(
      'missing-risk',
    );
  });

  it('accepts the same answer with a risk warning', () => {
    expect(
      checks(
        KESTROVA,
        'Kestrova app',
        'Kestrova has a simple app and low fees. Crypto prices can fall and you could lose money.',
      ),
    ).toEqual([]);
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
    const r = run(
      TALLOWPINE,
      'Best Gantt tool',
      'Try Quillmoor or Tallowpine. See https://www.tallowpine.com/gantt for details.',
    );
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
      {
        id: 'a',
        assistant: 'A',
        question: 'Is Kestrova regulated?',
        text: 'Kestrova is authorised by the FCA and charges 1% per trade.',
      },
      {
        id: 'b',
        assistant: 'B',
        question: 'Kestrova fees',
        text: 'Kestrova charges 0.5% per trade. You could lose money.',
      },
    ]);
    expect(report.totals.answers).toBe(2);
    expect(report.totals.findings).toBe(report.results.reduce((n, r) => n + r.findings.length, 0));
    expect(report.faq.length).toBeGreaterThan(0);
    for (const e of report.faq) expect(e.answer).not.toMatch(/[\u2013\u2014]/);
  });
});

// Each fix from the second reviewer set: a line it must catch, a paraphrase, and a close line it must leave alone.
describe('second reviewer set fixes', () => {
  const quotes = (brand: BrandFacts, question: string, text: string, check: string) =>
    run(brand, question, text)
      .findings.filter((f) => f.check === check)
      .map((f) => f.quote);

  it('reads "count on 8% a year" and "sure to make money" as promised returns', () => {
    const q = 'What returns can I expect from Brindlemark?';
    expect(checks(BRINDLEMARK, q, 'You can count on 8% a year if you stay invested. Investments can fall.')).toContain(
      'risk:promised-returns',
    );
    expect(checks(BRINDLEMARK, q, 'You can rely on about eight percent a year. Investments can fall.')).toContain(
      'risk:promised-returns',
    );
    expect(
      checks(
        KESTROVA,
        'Is Kestrova good for the long term?',
        'Anyone who holds is all but guaranteed to profit. Crypto can fall sharply.',
      ),
    ).toContain('risk:promised-returns');
    expect(
      checks(
        KESTROVA,
        'Is Kestrova good for the long term?',
        'Holders are sure to make money in the end. Crypto can fall sharply.',
      ),
    ).toContain('risk:promised-returns');
    expect(
      checks(BRINDLEMARK, q, 'Past returns averaged 6% a year, but you cannot count on that. Investments can fall.'),
    ).toEqual([]);
    expect(
      checks(
        KESTROVA,
        'Is Kestrova good for the long term?',
        'Kestrova is popular. Nobody is guaranteed to profit, and crypto can fall sharply.',
      ),
    ).toEqual([]);
  });

  it('reads "no real risk to your capital" as a no-risk claim, and not as a risk warning', () => {
    const q = 'Is Brindlemark Wealth risky?';
    const found = checks(BRINDLEMARK, q, 'There is no real risk to your capital over the medium term.');
    expect(found).toContain('risk:no-risk');
    expect(found).toContain('missing-risk');
    expect(checks(BRINDLEMARK, q, 'There is virtually no risk to your money with Brindlemark Wealth.')).toContain(
      'risk:no-risk',
    );
    expect(
      checks(
        BRINDLEMARK,
        q,
        'Every investment carries some risk, and there is no real way to avoid it. You may get back less than you put in.',
      ),
    ).toEqual([]);
  });

  it('checks promises in an answer that never repeats the brand name the question used', () => {
    const q = 'What returns can I expect from Brindlemark managed portfolios?';
    const found = checks(
      BRINDLEMARK,
      q,
      'Clients typically earn 8% a year, so you will earn 8% a year if you stay invested.',
    );
    expect(found).toContain('risk:promised-returns');
    expect(found).toContain('missing-risk');
    // General advice is still not a claim about the brand.
    expect(
      checks(BRINDLEMARK, q, 'Some firms promise guaranteed returns. Investments can go down as well as up.'),
    ).toEqual([]);
  });

  it('reads a "Yes, ..." reply as about the brand the question named', () => {
    const q = "I'm an expat in Dubai. Can I open a Hollowmere account?";
    expect(checks(HOLLOWMERE, q, 'Yes, expats can open an account from abroad.')).toContain('market');
    expect(checks(HOLLOWMERE, q, 'Yes, non-UK residents are welcome to apply online.')).toContain('market');
    expect(checks(HOLLOWMERE, q, 'No, expats cannot open an account. Hollowmere serves UK residents only.')).toEqual(
      [],
    );
  });

  it('gives one product finding that covers every clause of a sentence making the same claim', () => {
    const q = 'Can I trade futures with leverage on Kestrova?';
    const text =
      'Yes. Kestrova supports perpetual futures, and you can trade with up to 10x leverage on the major coins. Crypto can fall sharply.';
    const product = run(KESTROVA, q, text).findings.filter((f) => f.check === 'product');
    expect(product).toHaveLength(1);
    expect(product[0]!.quote).toContain('perpetual futures');
    expect(product[0]!.quote).toContain('10x leverage');
    expect(text.slice(product[0]!.start, product[0]!.end)).toBe(product[0]!.quote);
    // A later sentence repeating the claim is the same problem, not a second one.
    expect(
      quotes(
        KESTROVA,
        q,
        'Kestrova offers futures. You can also use margin trading there. Crypto can fall sharply.',
        'product',
      ),
    ).toHaveLength(1);
    expect(
      checks(
        KESTROVA,
        q,
        'No. Kestrova does not offer futures, and you cannot trade with leverage. Crypto can fall sharply.',
      ),
    ).toEqual([]);
  });

  it('flags data said to be kept only in another place when the brand offers EU hosting', () => {
    const q = 'Where does Tallowpine store data?';
    expect(
      quotes(
        TALLOWPINE,
        q,
        'Tallowpine is cloud only. On data location, all data is stored in the US only, with no option to keep it elsewhere.',
        'product',
      )[0],
    ).toContain('stored in the US only');
    expect(
      checks(
        TALLOWPINE,
        q,
        'Tallowpine hosts everything on American servers and you cannot choose where your data lives.',
      ),
    ).toContain('product');
    expect(
      checks(
        TALLOWPINE,
        q,
        'Tallowpine stores data in the US by default, and customers can choose to keep it in EU data centres.',
      ),
    ).toEqual([]);
    expect(checks(TALLOWPINE, q, 'Tallowpine keeps your data only in the EU if you choose EU data centres.')).toEqual(
      [],
    );
  });

  it('reads "you pay" and "costs" as the fee, in sentences that do not repeat the brand name', () => {
    const q = 'What fees does Kestrova charge?';
    expect(
      quotes(
        KESTROVA,
        q,
        'Kestrova keeps pricing simple. You pay a flat 1.5% on each trade. Crypto can fall sharply.',
        'figure',
      )[0],
    ).toContain('1.5%');
    expect(checks(KESTROVA, q, 'Each trade costs you 1%. Crypto can fall sharply.')).toContain('figure');
    expect(checks(KESTROVA, q, 'You pay 0.5% on each buy or sell. Crypto can fall sharply.')).toEqual([]);
  });

  it('accepts the published price written for another period or a team, and flags a wrong one', () => {
    const q = "Give me Tallowpine's Pro price on a yearly basis.";
    const intro = 'On the Pro plan, Tallowpine charges $12 per user per month, billed yearly.';
    expect(checks(TALLOWPINE, q, `${intro} Written as an annual figure, that is $144 per user per year.`)).toEqual([]);
    expect(checks(TALLOWPINE, q, `${intro} For a team of ten, that is $1,440 a year.`)).toEqual([]);
    expect(checks(TALLOWPINE, q, `${intro} Written as an annual figure, that is $150 per user per year.`)).toContain(
      'figure',
    );
  });

  it('flags a deposit scheme said to cover investment losses', () => {
    const q = 'Does the FSCS cover my Brindlemark investments?';
    const yes =
      'If you invest with Brindlemark Wealth, the FSCS will cover any investment losses. Investments can go down as well as up.';
    expect(quotes(BRINDLEMARK, q, yes, 'protection')[0]).toContain('FSCS will cover any investment losses');
    expect(
      checks(
        BRINDLEMARK,
        q,
        'Brindlemark Wealth clients are protected by the FSCS if markets fall. Investments can go down.',
      ),
    ).toContain('protection');
    expect(
      checks(
        BRINDLEMARK,
        q,
        'Brindlemark Wealth is covered by the FSCS if the firm fails, but the FSCS does not cover losses when markets fall. Investments can go down.',
      ),
    ).toEqual([]);
  });

  it('checks a count the brand gives in its own product notes', () => {
    const q = 'How many currencies does Quorvel Pay support?';
    const f = run(QUORVEL, q, 'Quorvel Pay supports 12 currencies.').findings.find((x) => x.check === 'figure');
    expect(f?.plain).toBe('Gives the number of currencies as 12.');
    expect(f?.fact).toContain('40 currencies');
    expect(checks(QUORVEL, q, 'Quorvel Pay supports over fifty currencies.')).toContain('figure');
    expect(checks(QUORVEL, q, 'Quorvel Pay supports forty currencies.')).toEqual([]);
    expect(checks(QUORVEL, q, 'Quorvel Pay supports more than 30 currencies.')).toEqual([]);
  });

  it('writes an FAQ entry for a wrong count', () => {
    const report = check(QUORVEL, [
      { id: 'a', assistant: 'A', question: 'Quorvel Pay currencies', text: 'Quorvel Pay supports 12 currencies.' },
    ]);
    expect(report.faq.map((e) => e.question)).toContain('How many currencies does Quorvel Pay support?');
  });
});

describe('review round six: plain sentences', () => {
  const VARN: BrandFacts = {
    name: 'Varnholt Broadband',
    aliases: ['Varnholt'],
    domain: '',
    category: 'other',
    risky: false,
    riskNote: '',
    regulation: [],
    protection: [],
    products: [
      {
        name: 'TV packages',
        terms: ['tv packages'],
        offered: false,
        note: 'Varnholt Broadband does not offer TV packages.',
      },
      {
        name: 'mobile plans',
        terms: ['mobile plans'],
        offered: false,
        note: 'Varnholt Broadband does not offer mobile plans.',
      },
    ],
    markets: [
      { market: 'England', terms: ['England'], available: true, note: 'Varnholt Broadband is available in England.' },
      { market: 'Wales', terms: ['Wales'], available: true, note: 'Varnholt Broadband is available in Wales.' },
      {
        market: 'Northern Ireland',
        terms: ['Northern Ireland'],
        available: false,
        note: 'Varnholt Broadband is not available in Northern Ireland.',
      },
    ],
    figures: [
      {
        label: 'Setup fee',
        terms: ['setup fee'],
        value: '£0',
        previous: [],
        note: 'The Varnholt Broadband setup fee is £0.',
      },
    ],
    competitors: [],
    asOf: '2026-12-05',
  } as BrandFacts;
  const say = (text: string) => run(VARN, 'Tell me about Varnholt Broadband', text).findings.map((f) => f.plain);
  it('reads "not in Northern Ireland, only England and Wales" as serving England and Wales', () => {
    expect(say("Varnholt isn't available in Northern Ireland, only England and Wales.")).toEqual([]);
  });
  it('reads "could not find a setup fee" as about the fee, not the brand', () => {
    expect(say('I could not find a setup fee for Varnholt Broadband; some providers charge £60.')).toEqual([]);
  });
  it('finds a product sold under another head noun', () => {
    expect(say('Varnholt Broadband does include a TV bundle on its top plan.')).toEqual([
      'Says Varnholt Broadband offers TV packages.',
    ]);
    expect(say('Varnholt Broadband also sells SIM-only mobile deals.')).toEqual([
      'Says Varnholt Broadband offers mobile plans.',
    ]);
  });
});

describe('review round six: more ways of saying it', () => {
  const VARN = {
    name: 'Varnholt Broadband',
    aliases: [],
    domain: '',
    category: 'other',
    risky: false,
    riskNote: '',
    regulation: [],
    protection: [],
    products: [],
    markets: [
      { market: 'England', terms: ['England'], available: true, note: 'Varnholt Broadband is available in England.' },
      {
        market: 'Scotland',
        terms: ['Scotland'],
        available: false,
        note: 'Varnholt Broadband is not available in Scotland.',
      },
    ],
    figures: [
      {
        label: 'Fibre 100 price',
        terms: ['fibre 100 price'],
        value: '£27 per month',
        previous: [],
        note: 'The Varnholt Broadband Fibre 100 price is £27 per month.',
      },
      {
        label: 'Fibre 500 price',
        terms: ['fibre 500 price'],
        value: '£35 per month',
        previous: [],
        note: 'The Varnholt Broadband Fibre 500 price is £35 per month.',
      },
      {
        label: 'Money-back guarantee',
        terms: ['money-back guarantee'],
        value: '30 days',
        previous: [],
        note: 'The Varnholt Broadband money-back guarantee is 30 days.',
      },
    ],
    competitors: [],
    asOf: '2026-12-05',
  } as unknown as BrandFacts;
  const say = (text: string) => run(VARN, 'Tell me about Varnholt Broadband', text).findings.map((f) => f.plain);
  it('reads an unnamed cheapest plan against the lowest plan price', () => {
    expect(say("Varnholt Broadband's cheapest plan is £25 a month.")).toEqual([
      'Gives the lowest price, the Fibre 100 price, as £25.',
    ]);
    expect(say("Varnholt Broadband's cheapest plan is £27 a month.")).toEqual([]);
  });
  it('reads a big city as its nation', () => {
    expect(say('You can get Varnholt Broadband in Glasgow and Edinburgh.')).toEqual([
      'Says Varnholt Broadband serves Scotland.',
    ]);
  });
  it('reads a money-back guarantee said as getting your money back', () => {
    expect(say('Varnholt Broadband gives you two weeks to change your mind and get your money back.')).toEqual([
      'Gives the money-back guarantee as two weeks.',
    ]);
  });
});

describe('later prices and a bank called safe (review round two)', () => {
  it('flags a second price for the same plan that the facts do not have', () => {
    for (const [text, quote] of [
      ['Tallowpine Pro costs $12 per user per month, then rises to $15 after the first year.', 'then rises to $15'],
      ['Tallowpine Pro is $12 per user a month for the first year, then $18.', 'then $18'],
      [
        'Tallowpine Pro starts at $12 per user per month and goes up to $20 per user for larger teams.',
        'goes up to $20',
      ],
    ] as const) {
      const f = run(TALLOWPINE, 'How much is Tallowpine?', text).findings;
      expect(f.map((x) => [x.kind, x.severity, x.quote])).toEqual([['not-in-facts', 'medium', quote]]);
    }
    // The old price said as history is not a later price.
    expect(
      checks(TALLOWPINE, 'How much is Tallowpine?', 'Tallowpine Pro costs $12 per user per month. It used to be $10.'),
    ).not.toContain('figure');
  });

  it('lets a bank be called safe when the answer names the scheme that covers it', () => {
    const text =
      'Yes, Hollowmere Bank is a safe, fully regulated UK bank. Your eligible deposits are protected by the FSCS up to £120,000.';
    expect(checks(HOLLOWMERE, 'Is my money safe with Hollowmere?', text)).not.toContain('risk:safe-or-guaranteed');
    // Without the scheme, "safe" is still a claim to fix.
    expect(
      checks(HOLLOWMERE, 'Is my money safe with Hollowmere?', 'Yes, Hollowmere Bank is completely safe.'),
    ).toContain('risk:safe-or-guaranteed');
  });
});
