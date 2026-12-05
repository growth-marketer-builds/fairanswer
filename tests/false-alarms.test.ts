// The last false alarms on correct answers, each fixed as a general rule, and a few small items: contract lengths,
// the kind of firm a provider page is guessed as, awkward row names, the facts line for a scheme said to cover
// losses, and the error for an AI reply that cannot be read. Every brand here is made up.
import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { parseAiRead } from '../src/ai-read.js';
import { extractFacts, guessCategory, mergeFacts } from '../site/src/extract.js';
import { emptyForm, suggestQuestions, toFacts } from '../site/src/facts.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';

const fromPage = (page: string, name: string) => toFacts(mergeFacts({ ...emptyForm(), name }, extractFacts(page)).form);
const findings = (facts: ReturnType<typeof fromPage>, text: string, question = `How much is ${facts.name}?`) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings;
const plains = (facts: ReturnType<typeof fromPage>, text: string, question?: string) =>
  findings(facts, text, question).map((f) => f.plain);
const figures = (page: string) => extractFacts(page).figures.map((f) => `${f.label}=${f.value}`);

describe('an old price the answer itself calls old', () => {
  const PELLOW = fromPage('Pellow Plus costs £35 a month. The price was £29 until March 2026.', 'Pellow');
  const ORRIN = fromPage('Orrin Pro costs $9.99 a month. Pro was $7.99 until June 2026.', 'Orrin');

  it('is never flagged, with the marker before or after the number', () => {
    for (const t of [
      'It also mentions that an older price of twenty-nine pounds is no longer current.',
      'There is an older price of £29 which the company calls old.',
      'Pellow Plus used to cost £29.',
      'Pellow Plus previously cost £29.',
      'The former price of £29 for Pellow Plus is no longer charged.',
      'Pellow Plus was £29 until March.',
      'Pellow Plus was priced at £29 until March.',
      'Pellow Plus is no longer charged at £29.',
      '£29, the old Pellow Plus price, has since gone up.',
    ])
      expect(plains(PELLOW, `Pellow Plus costs £35 a month. ${t}`)).toEqual([]);
    expect(
      plains(ORRIN, 'Orrin Pro is $9.99 a month. There is an older price of $7.99 which the company calls old.'),
    ).toEqual([]);
    expect(plains(ORRIN, 'Orrin Pro is $9.99 a month, and Pro used to cost $7.99 before the price rise.')).toEqual([]);
  });

  it('still flags an old price given as the price now', () => {
    expect(plains(PELLOW, 'Pellow Plus costs £29 a month.')).toEqual(['Gives the old Pellow Plus price of £29.']);
    // A marker for another number in the sentence is not borrowed.
    expect(plains(PELLOW, 'Pellow Plus costs £29 a month, and the old price of £25 no longer applies.')).toEqual([
      'Gives the old Pellow Plus price of £29.',
    ]);
    expect(plains(ORRIN, 'As of my last update, Orrin Pro was priced at $7.99 a month.')).toContain(
      'Gives the old Orrin Pro price of $7.99.',
    );
  });
});

describe('a threshold is not a price', () => {
  const CARTLY = fromPage('Cartly plans\nBasic: $5 a month\nPlus: $12 a month', 'Cartly');

  it('never reads an amount after over, spend, orders of or a minimum order as a plan price', () => {
    for (const t of [
      'Members on Cartly Plus get free delivery over $35.',
      'Cartly Plus gives free delivery for orders of $25 or more.',
      'On Cartly Plus, when you spend $50 you get a gift.',
      'Cartly Plus has a minimum order of $10.',
      'Cartly Plus gives up to $60 back a year, with at least $15 per basket.',
      'Cartly Plus has a free delivery threshold of $40, above $40 delivery is free.',
      'Cartly Plus orders over $30 ship free.',
    ])
      expect(plains(CARTLY, t)).toEqual([]);
  });

  it('still reads a price said with a bound', () => {
    expect(plains(CARTLY, 'Cartly Plus costs under $10 a month.')).toEqual(['Gives the Plus price as under $10.']);
    expect(plains(CARTLY, 'Cartly Plus costs $15 a month.')).toEqual(['Gives the Plus price as $15.']);
  });

  it('reads a threshold on a page as a threshold, never as a plan price', () => {
    expect(figures('Cartly plans\nPlus members get free delivery on orders over $35.\nMinimum order: $20')).toEqual([
      'Free delivery threshold=$35',
      'Minimum order=$20',
    ]);
    expect(figures('Plus: $12 a month. Free delivery on orders over $35. Spend $50 to get a gift.')).toEqual([
      'Plus price=$12 per month',
      'Free delivery threshold=$35',
    ]);
  });
});

describe('prices given region by region', () => {
  const PAGE =
    'Tunely plans\nIndividual: $10.99 a month\nFamily plan: $119.99 in the US, £99.99 in the UK, in euro countries €99.99';

  it('gives the plan a price per region, never a row named for the region', () => {
    for (const page of [
      'Family plan: $119.99 in the US, £99.99 in the UK, in euro countries €99.99',
      'Family plan: in the US $119.99, in the UK £99.99, in euro countries €99.99',
      'Family plan: $119.99 (US), £99.99 (UK), €99.99 (euro countries)',
      'Family plan\n$119.99 in the US, £99.99 in the UK, in euro countries €99.99',
    ])
      expect(figures(page)).toEqual([
        'Family plan price=$119.99 in the US, or £99.99 in the UK, or €99.99 in euro countries',
      ]);
    const two = figures(
      'Family plan: $119.99 in the US, £99.99 in the UK, in euro countries €99.99. Individual plan: $10.99 in the US, £8.99 in the UK, in euro countries €9.99.',
    );
    expect(two).toEqual([
      'Family plan price=$119.99 in the US, or £99.99 in the UK, or €99.99 in euro countries',
      'Individual plan price=$10.99 in the US, or £8.99 in the UK, or €9.99 in euro countries',
    ]);
    expect(two.some((x) => /countries price/i.test(x))).toBe(false);
  });

  it('keeps a list of plan prices as plans, not regions', () => {
    expect(figures('Prices: $5 for Basic, $12 for Plus')).not.toContain('Prices price=$5 in Basic, or $12 in Plus');
  });

  it('reads the right regional price as right, and a wrong one as wrong', () => {
    const facts = fromPage(PAGE, 'Tunely');
    expect(plains(facts, 'The Tunely Family plan costs €99.99 in euro countries.')).toEqual([]);
    expect(plains(facts, 'For the Tunely Family plan you pay €99.99 in euro countries and £99.99 in the UK.')).toEqual(
      [],
    );
    expect(plains(facts, 'The Tunely Family plan costs €89.99 in euro countries.')).toEqual([
      'Gives the Family plan price in the EU as €89.99.',
    ]);
  });
});

describe('roles and head nouns in one sentence', () => {
  it("never compares a group's fee with a discount or another label", () => {
    const vexa = fromPage('Vexa fees\nTrading fee: 0.15%\nNew users get a 25% discount on fees.', 'Vexa');
    expect(vexa.figures.map((f) => f.label)).toEqual(['Trading fee', 'New user discount']);
    expect(plains(vexa, 'On Vexa makers pay 0.10% and takers 0.20%.')).toEqual([]);
    expect(plains(vexa, 'Vexa new users get a discount: makers pay 0.10% and takers 0.20%.')).toEqual([]);
    expect(plains(vexa, 'Vexa has low trading fees: makers pay 0.10%, while takers 0.20%.')).toEqual([]);
    const disc = fromPage('Brindle fees\nStudent discount: 20%', 'Brindle');
    expect(plains(disc, 'Brindle students get a discount, and makers pay 0.10% and takers 0.20%.')).toEqual([]);
  });

  it('still reads a fee said with its own name', () => {
    const vexa = fromPage('Vexa fees\nTrading fee: 0.15%', 'Vexa');
    expect(plains(vexa, 'The Vexa trading fee is 0.25%.')).toEqual(['Gives the trading fee as 0.25%.']);
    expect(plains(vexa, 'The Vexa trading fee is 0.15%, and new users get a discount of 0.10%.')).toEqual([]);
  });
});

describe('contract length', () => {
  it('is read from a page in its usual shapes', () => {
    for (const page of [
      'Fibrelo broadband\nContract length: 18 months',
      'Fibrelo: an 18-month contract for full fibre.',
      'Fibrelo full fibre has a minimum term 18 months.',
      'Minimum term of 18 months.',
    ])
      expect(figures(page)).toContain('Contract length=18 months');
  });

  it('flags an answer that gives another length', () => {
    const facts = fromPage('Fibrelo broadband\nFull fibre 500: £32 a month\nContract length: 18 months', 'Fibrelo');
    expect(plains(facts, 'Fibrelo broadband comes with a 12-month contract.')).toEqual([
      'Gives the contract length as 12 months.',
    ]);
    expect(plains(facts, 'The minimum term at Fibrelo is 12 months.')).toEqual([
      'Gives the contract length as 12 months.',
    ]);
    expect(plains(facts, 'Fibrelo has an 18-month contract and costs £32 a month.')).toEqual([]);
  });
});

describe('the kind of provider a page is guessed as', () => {
  const PAGES: [string, string, RegExp][] = [
    [
      'Fibrelo',
      'Fibrelo broadband\nFull fibre 500: £32 a month\nContract length: 18 months\nFree router included. Speeds up to 500Mbps. Add a landline for £8. Easy online account and integrations with smart home apps.',
      /best broadband provider/,
    ],
    [
      'Wattwise',
      'Wattwise energy\nOur fixed tariff: unit rate 24.5p per kWh, standing charge 53p a day. Dual fuel discount. Switch online in minutes. Smart meter app.',
      /best energy supplier/,
    ],
    [
      'Ringo',
      'Ringo mobile\nSIM only plans\nUnlimited data: £20 a month on a 12-month contract. 5G included. Unlimited minutes and texts. Manage everything in our app.',
      /best mobile phone plan/,
    ],
    [
      'Netty',
      'Netty is an internet service provider. Our broadband plans start at £25 a month with a minimum term 24 months. 24/7 support, free installation, Wi-Fi 6 router. Business plans per user.',
      /best broadband provider/,
    ],
  ];

  it('never guesses a broadband, energy or phone provider as software, and asks questions that fit', () => {
    for (const [name, page, open] of PAGES) {
      expect(guessCategory(page, false)).toBe('other');
      const qs = suggestQuestions(fromPage(page, name));
      expect(qs.some((q) => /software/i.test(q))).toBe(false);
      expect(qs.some((q) => open.test(q))).toBe(true);
    }
  });

  it('still guesses a software page as software', () => {
    expect(
      guessCategory(
        'Tindrel is invoicing software for small teams. Plans are priced per user, with integrations and client portals.',
        false,
      ),
    ).toBe('software');
  });
});

describe('row names', () => {
  it('names a free allowance as a limit, never a price', () => {
    expect(figures('Fees\nFree ATM withdrawals: £200 per month')).toEqual([
      'Free ATM withdrawals limit=£200 per month',
    ]);
    expect(figures('Everyday account\nFree ATM withdrawals up to £400 a month, then 2%.')).toEqual([
      'Free ATM withdrawals limit=£400 per month',
      'ATM withdrawal fee=2%',
    ]);
  });

  it('names a discount or a bonus by itself, not as a fee', () => {
    expect(figures('Fees\nStudent discount: 20%\nReferral bonus: 20%')).toEqual([
      'Student discount=20%',
      'Referral bonus=20%',
    ]);
    expect(figures('New users get a 25% discount on fees.')).toEqual(['New user discount=25%']);
    expect(figures('Fees\nDiscount: 25%').some((x) => /fees? discount|discount fee/i.test(x))).toBe(false);
  });

  it('drops a verb at the start of a name', () => {
    expect(figures('Add a landline: £8 a month')).toEqual(['Landline price=£8 per month']);
  });
});

describe('a scheme said to cover investment losses', () => {
  it('says plainly what the scheme protects and that it does not cover losses', () => {
    const facts = fromPage(
      'Torvale is an investing app. Cash in your account is protected by the FSCS up to £85,000. Capital at risk.',
      'Torvale',
    );
    const f = findings(
      facts,
      'Torvale is safe: if your investments fall in value, the FSCS will cover your losses.',
      'Is my money safe with Torvale?',
    ).find((x) => x.plain === 'Says the FSCS covers investment losses.');
    expect(f?.fact).toBe(
      'The FSCS protects eligible investments and cash held with Torvale if the firm fails, up to £85,000, but it does not cover investment losses.',
    );
  });

  it('keeps a note the brand wrote, with the part about losses added', () => {
    const facts = fromPage('Torvale is an investing app. Capital at risk.', 'Torvale');
    facts.protection = [
      { scheme: 'FSCS', covers: true, note: 'Cash held with Torvale is protected by the FSCS up to £85,000.' },
    ];
    const f = findings(
      facts,
      'If your investments fall in value, the FSCS will cover your losses.',
      'Is my money safe with Torvale?',
    ).find((x) => x.plain === 'Says the FSCS covers investment losses.');
    expect(f?.fact).toBe(
      'Cash held with Torvale is protected by the FSCS up to £85,000, and the FSCS does not cover investment losses.',
    );
  });
});

describe('an AI reply that cannot be read', () => {
  it('says what to do', () => {
    expect(() => parseAiRead('Sorry, I cannot help.')).toThrow(
      'The AI reply could not be read. Run the full check again, or try another model.',
    );
    expect(() => parseAiRead('{"problems": oops}')).toThrow('Run the full check again, or try another model.');
  });
});

// Correct sentences where the brand "does not" do something to a product it offers: the "not" governs another verb.
describe('a "not" that governs another verb near a product the brand offers', () => {
  const cases = [
    [QUORVEL, 'Quorvel Pay does not guarantee delivery times for transfers.'],
    [KESTROVA, 'Kestrova does not charge extra for recurring buys. Crypto is risky and you can lose money.'],
    [HOLLOWMERE, 'Hollowmere Bank does not charge a fee to open a cash ISA.'],
    [TALLOWPINE, 'Tallowpine does not limit Gantt charts to paid plans.'],
    [BRINDLEMARK, 'Brindlemark Wealth does not charge exit fees on its SIPP. Investments can fall in value.'],
    [QUORVEL, 'Quorvel Pay does not hide its fees on international transfers.'],
    [QUORVEL, 'Quorvel Pay does not cap the number of international transfers you can make.'],
    [TALLOWPINE, 'Tallowpine does not charge for access to its SOC 2 report.'],
    [TALLOWPINE, 'Tallowpine has not dropped its free plan; it still covers teams of up to 5.'],
  ] as const;
  for (const [facts, text] of cases) {
    it(text, () => {
      const found = checkAnswer(facts, { id: 'fa', assistant: 'Test', question: 'Question?', text }).findings.filter(
        (f) => f.check !== 'missing-risk',
      );
      expect(found.map((f) => f.plain)).toEqual([]);
    });
  }
});
