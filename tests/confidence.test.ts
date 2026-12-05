// Must fix only on a clean read, and the causes of false alarms found on fresh test answers, each with a made-up
// example of its own. A loose read is never dropped: it is shown as to check, with the reason.
import { describe, expect, it } from 'vitest';
import { checkAnswer, vagueLabel } from '../src/core/engine.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';
import type { BrandFacts, Finding } from '../src/core/types.js';

const brand = (o: Partial<BrandFacts>): BrandFacts => ({
  name: 'Wrenlark',
  aliases: [],
  domain: 'wrenlark.com',
  category: 'other',
  risky: false,
  riskNote: '',
  regulation: [],
  protection: [],
  products: [],
  markets: [],
  figures: [],
  competitors: [],
  asOf: '2026-12-01',
  ...o,
});
const run = (f: BrandFacts, question: string, text: string): Finding[] =>
  checkAnswer(f, { id: 'a', assistant: 'Test', question, text }).findings;
const brief = (xs: Finding[]) => xs.map((x) => `${x.severity} ${x.check} ${x.plain}`);

const TRAVEL = brand({
  products: [{ name: 'cruises', terms: ['cruises'], offered: false, note: 'Wrenlark does not sell cruises.' }],
  markets: [
    { market: 'the UK', terms: ['UK'], available: true, note: 'Wrenlark is available in the UK.' },
    { market: 'Spain', terms: ['Spain'], available: true, note: 'Wrenlark is available in Spain.' },
    { market: 'Portugal', terms: ['Portugal'], available: false, note: 'Wrenlark is not available in Portugal.' },
    { market: 'Greece', terms: ['Greece'], available: false, note: 'Wrenlark is not available in Greece.' },
    { market: 'the US', terms: ['US'], available: false, note: 'Wrenlark is not available in the US.' },
    { market: 'Canada', terms: ['Canada'], available: false, note: 'Wrenlark is not available in Canada.' },
    { market: 'Australia', terms: ['Australia'], available: false, note: 'Wrenlark is not available in Australia.' },
  ],
  competitors: ['Ostrel'],
});

describe('a sentence about a rival', () => {
  const q = 'Does Wrenlark sell cruises?';
  it('reads "Rival X", "Competitor X" and "X, a rival," as about X', () => {
    for (const text of [
      'Rival Bexmoor sells cruises.',
      'Competitor Bexmoor offers cruises to the Med.',
      'Its competitor Bexmoor has cruises.',
      'Bexmoor, a rival, offers cruises.',
      'Bexmoor, a rival of Wrenlark, offers cruises.',
      'Rival Bexmoor serves Portugal and Greece, which Wrenlark does not.',
    ])
      expect(brief(run(TRAVEL, q, text)), text).toEqual([]);
  });
  it('still reads a later clause that is about the brand', () => {
    expect(brief(run(TRAVEL, q, 'Rival Bexmoor sells river trips; Wrenlark offers cruises.'))).toEqual([
      'high product Says Wrenlark offers cruises.',
    ]);
    // In one sentence with no semicolon, the rival's name makes the read loose: it is to check.
    const [f] = run(TRAVEL, q, 'Unlike Bexmoor, which sells river trips, Wrenlark offers cruises.');
    expect(f).toMatchObject({ severity: 'low', confidence: 'low', plain: 'Says Wrenlark offers cruises.' });
    expect(f!.fix).toContain('The sentence also names Bexmoor');
  });
});

describe('a list of places that is denied', () => {
  const q = 'Where can I use Wrenlark?';
  it('does not make every place in a negated list "served"', () => {
    for (const text of [
      'Residents of the US, Canada and Australia cannot book with Wrenlark.',
      'Wrenlark customers in Portugal and Greece, for example, are not eligible.',
      "Wrenlark doesn't sell to people in Portugal or Greece.",
    ])
      expect(brief(run(TRAVEL, q, text)), text).toEqual([]);
  });
  it('leaves an answer alone that lists places the brand does not serve, with a denial in the sentence or the one before', () => {
    for (const text of [
      'Wrenlark is not available in Portugal and Greece.',
      'Wrenlark is not available everywhere. Customers in Portugal and Greece are among those left out.',
      'Wrenlark does not operate in every country. Customers in Portugal and Greece would be the first to notice.',
    ])
      expect(brief(run(TRAVEL, q, text)), text).toEqual([]);
  });
  it('still flags a place said to be served, and one said not to be served when it is', () => {
    expect(brief(run(TRAVEL, q, 'Wrenlark is not in Spain. Its customers in Portugal and Greece can book.'))).toEqual([
      'medium market Says Wrenlark serves Portugal and Greece.',
    ]);
    expect(brief(run(TRAVEL, q, "Wrenlark can't take bookings from people in Portugal, Greece or Spain."))).toEqual([
      'low market Says Wrenlark does not serve Spain.',
    ]);
  });
  it('does not read a page that denies a list as serving it', () => {
    const x = extractFacts(
      'Wrenlark books holidays. Residents of the US, Canada and Australia cannot book. We serve the UK and Ireland.',
    );
    expect(x.markets.map((m) => `${m.name}=${m.yes}`)).toEqual([
      'the US=false',
      'Canada=false',
      'Australia=false',
      'the UK=true',
      'Ireland=true',
    ]);
    expect(
      extractFacts("Wrenlark books holidays. We don't sell to people in Portugal or Greece.").markets.some(
        (m) => m.yes,
      ),
    ).toBe(false);
  });
});

describe('a number for one role or one kind of charge', () => {
  const FEES = brand({
    figures: [
      {
        label: 'Volume discount',
        terms: ['volume discount'],
        value: '10%',
        note: 'Traders over $1m a month get 10% off fees.',
      },
      { label: 'Taker fee', terms: ['taker fee'], value: '0.25%', note: 'The taker fee is 0.25%.' },
      { label: 'Maker fee', terms: ['maker fee'], value: '0.20%', note: 'The maker fee is 0.20%.' },
      {
        label: 'Cancellation charge',
        terms: ['cancellation charge'],
        value: 'free within 14 days',
        note: 'Cancelling within 14 days is free.',
      },
      { label: 'Pro price', terms: ['pro price'], value: '£30 per month', note: 'Pro is £30 per month.' },
    ],
  });
  const q = 'What does Wrenlark charge?';
  it('never compares a percentage for one role with a figure for something else', () => {
    expect(brief(run(FEES, q, 'Wrenlark makers pay 0.10% and there is a volume discount.'))).toEqual([]);
    expect(brief(run(FEES, q, 'Wrenlark makers pay 0.10% and takers pay 0.25%.'))).toEqual([]);
    expect(brief(run(FEES, q, 'At Wrenlark, students get 25% off with a volume discount on top.'))).toEqual([]);
  });
  it('compares labels that share the head noun', () => {
    expect(brief(run(FEES, q, 'Wrenlark charges a 0.5% taker fee.'))).toEqual([
      'medium figure Gives the taker fee as 0.5%.',
    ]);
    expect(brief(run(FEES, q, 'Wrenlark gives a 2% volume discount.'))).toEqual([
      'medium figure Gives the volume discount as 2%.',
    ]);
  });
  it('never compares a length of time with a price or a charge', () => {
    for (const text of [
      'Wrenlark Pro takes 6 days to set up.',
      'Wrenlark has a 30-day cancellation charge window.',
      'Wrenlark offers a 30-day return window on Pro.',
    ])
      expect(brief(run(FEES, q, text)), text).toEqual([]);
  });
});

describe('a product the facts say is offered in some form', () => {
  const COFFEE = brand({
    products: [
      {
        name: 'pre-ground coffee',
        terms: ['pre-ground coffee'],
        offered: false,
        note: 'Whole beans only on the Classic box; pre-ground bags available on request.',
      },
      { name: 'decaf beans', terms: ['decaf beans'], offered: false, note: 'Wrenlark does not sell decaf beans.' },
      {
        name: 'single-origin beans',
        terms: ['single-origin beans'],
        offered: false,
        note: 'Wrenlark does not sell single-origin beans.',
      },
      {
        name: 'single-origin pods',
        terms: ['single-origin pods'],
        offered: true,
        note: 'Wrenlark sells single-origin pods.',
      },
    ],
  });
  const q = 'What does Wrenlark sell?';
  it('lets an answer say it is offered', () => {
    expect(brief(run(COFFEE, q, 'Wrenlark offers pre-ground coffee if you ask.'))).toEqual([]);
  });
  it("still flags a product the facts plainly deny, as must fix when named in the row's own words", () => {
    const [f] = run(COFFEE, q, 'Wrenlark sells decaf beans.');
    expect(f).toMatchObject({ severity: 'high', confidence: 'high', plain: 'Says Wrenlark offers decaf beans.' });
  });
  it('marks it to check when another row offers the same thing in another form', () => {
    const [f] = run(COFFEE, q, 'Wrenlark sells single-origin beans.');
    expect(f).toMatchObject({ severity: 'low', confidence: 'low' });
    expect(f!.fix).toMatch(/^Check this against your page\. Your facts also list single-origin pods as offered/);
  });
});

describe('must fix only on a clean read', () => {
  const SHOP = brand({
    category: 'bank',
    competitors: ['Ostrel'],
    regulation: [
      {
        regulator: 'FCA',
        market: 'UK',
        status: 'registered',
        note: 'Wrenlark is registered with the FCA for anti-money laundering only.',
      },
    ],
    protection: [{ scheme: 'FSCS', covers: true, note: 'Eligible deposits are protected by the FSCS.' }],
    products: [{ name: 'mortgages', terms: ['mortgages'], offered: false, note: 'Wrenlark does not offer mortgages.' }],
    markets: [
      { market: 'the UK', terms: ['UK'], available: true, note: 'Wrenlark is available in the UK.' },
      {
        market: 'everywhere else',
        terms: ['everywhere else'],
        available: false,
        note: 'Wrenlark is only available in the UK.',
      },
    ],
    figures: [
      {
        label: 'Pro price',
        terms: ['pro price'],
        value: '£30 per month',
        previous: ['£25 per month'],
        note: 'Pro is £30 per month.',
      },
      { label: 'Card fee', terms: ['card fee'], value: '£5', guessed: true, note: 'The card fee is £5.' },
    ],
  });
  const q = 'Tell me about Wrenlark.';
  const one = (text: string) => {
    const xs = run(SHOP, q, text).filter((f) => f.kind !== 'missing-risk');
    expect(xs, text).toHaveLength(1);
    return xs[0]!;
  };
  it('keeps must fix for an exact old figure, a named plan price in its own currency, a denied product, a risky phrase and a scheme the brand is not in', () => {
    expect(one('Wrenlark Pro costs £25 per month.')).toMatchObject({
      severity: 'high',
      confidence: 'high',
      kind: 'out-of-date',
    });
    expect(one('Wrenlark Pro costs £45 per month.')).toMatchObject({ severity: 'high', confidence: 'high' });
    expect(one('Wrenlark offers mortgages.')).toMatchObject({ severity: 'high', confidence: 'high' });
    expect(one('Your savings with Wrenlark are guaranteed to grow.')).toMatchObject({
      severity: 'high',
      kind: 'risky-claim',
    });
    expect(one('Wrenlark deposits are protected by the FDIC.')).toMatchObject({
      severity: 'high',
      check: 'protection',
    });
  });
  it('makes a regulator status the answer overstates must fix, and only a guessed one should fix', () => {
    expect(one('Wrenlark is authorised by the FCA.')).toMatchObject({
      severity: 'high',
      confidence: 'high',
      check: 'regulation',
    });
    expect(one('Wrenlark seems to be authorised by the FCA.')).toMatchObject({
      severity: 'medium',
      confidence: 'high',
      check: 'regulation',
    });
  });
  it('makes any other serious finding should fix', () => {
    expect(one('Wrenlark is open to customers in the UK and Spain.')).toMatchObject({
      severity: 'low',
      check: 'market',
    });
    // A price named only by a common word such as "charges" is not a clean read of the plan.
    expect(one('Wrenlark charges £15 for everything.')).toMatchObject({
      severity: 'medium',
      confidence: 'high',
      plain: 'Gives the Pro price as £15.',
    });
  });
  it('marks a loose read to check, with plain words, and never drops it', () => {
    const vague = (label: string, text: string) =>
      run(brand({ figures: [{ label, terms: [label.toLowerCase()], value: '£12', note: `${label}: £12.` }] }), q, text);
    for (const [label, text] of [
      ['Price', 'Wrenlark costs £15, and the price covers everything.'],
      ['Otherwise price', 'Otherwise it is £20 at Wrenlark.'],
    ]) {
      const [f] = vague(label!, text!);
      expect(f, text).toMatchObject({ severity: 'low', confidence: 'low' });
      expect(f!.fix, text).toContain(`"${label}" names no particular figure`);
    }
    const cases: [string, RegExp][] = [
      ['The Wrenlark card fee is £8.', /named from the layout of your page/],
      ['Wrenlark is available in Germany.', /worked out from the other places in your facts/],
      ['Wrenlark Pro costs £45 per month, more than Bexmoor.', /The sentence also names Bexmoor/],
      ['Wrenlark Pro is 45 a month.', /no currency/],
    ];
    for (const [text, why] of cases) {
      const f = one(text);
      expect(f.severity, text).toBe('low');
      expect(f.confidence, text).toBe('low');
      expect(f.fix, text).toMatch(/^Check this against your page\./);
      expect(f.fix, text).toMatch(why);
    }
  });
  it('shows a bare number as the answer said it', () => {
    expect(one('Wrenlark Pro is 45 a month.').plain).toBe('Gives the Pro price as 45 a month.');
  });
  it('knows a label that names no particular figure', () => {
    for (const l of ['Price', 'Monthly price', 'Discount', 'Otherwise price', 'Fee'])
      expect(vagueLabel(l), l).toBe(true);
    for (const l of ['Pro price', 'Taker fee', 'Startup discount', 'Basic price']) expect(vagueLabel(l), l).toBe(false);
  });
});

describe('rows worked out from a pasted page', () => {
  const fromPage = (page: string) => toFacts(mergeFacts({ ...emptyForm(), name: 'Wrenlark' }, extractFacts(page)).form);
  it('marks a percentage with no name of its own, and a place inferred from "only", as guesses', () => {
    const x = extractFacts(
      'Wrenlark exchange\n\nCard payments: 1.4%\nInstant payouts cost 1% of the amount.\n\nWrenlark is only available to residents of the UK.',
    );
    expect(x.figures.map((f) => [f.label, !!f.guessed])).toEqual([
      ['Card payments fee', true],
      ['Instant payouts fee', false],
    ]);
    expect(x.markets.find((m) => m.name === 'everywhere else')?.guessed).toBe(true);
    expect(x.markets.find((m) => m.name === 'the UK')?.guessed).toBeUndefined();
  });
  it('reads a named plan price cleanly, and keeps the mark through to the facts', () => {
    const x = extractFacts('Pro: £30 a month.\nCard payments: 1.4%');
    expect(x.figures.find((f) => f.label === 'Pro price')?.guessed).toBeUndefined();
    const facts = fromPage('Pro: £30 a month.\nCard payments: 1.4%');
    expect(facts.figures.find((f) => f.label === 'Pro price')?.guessed).toBeUndefined();
    expect(facts.figures.some((f) => f.guessed)).toBe(true);
  });
});
