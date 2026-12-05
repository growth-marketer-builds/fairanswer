// Problems buyers found when they tried FairAnswer on brands of their own, all invented here. Each fix has the
// line it must catch, a paraphrase, and a close line that must stay clean.
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import { faqJsonLd } from '../src/export/report.js';
import { emptyForm, toFacts } from '../site/src/facts.js';
import type { FactForm, FigureRow, ProductRow, RegRow } from '../site/src/facts.js';
import type { BrandFacts } from '../src/core/types.js';

const product = (name: string, yes: boolean): ProductRow => ({ name, words: '', yes, note: '' });
const figure = (label: string, value: string, was = ''): FigureRow => ({ label, value, was, words: '', note: '' });
const brand = (o: Partial<FactForm>) => toFacts({ ...emptyForm(), ...o });

// A payments app its owner marked "customers can lose money", with no regulator entered.
const PENNYWREN = brand({
  name: 'Pennywren',
  category: 'payments',
  risky: true,
  products: [product('Pennywren Plus', true), product('staking', false), product('lending', false)],
  figures: [
    figure('Plus plan price', '£4.99 a month', '£3.99'),
    figure('Free ATM withdrawals limit', '£400 a month', '£300'),
  ],
});
const LUMEN = brand({
  name: 'Lumen Hatch',
  category: 'software',
  products: [product('SOC 2 Type II', true), product('free plan', false), product('Gantt charts', true)],
  figures: [figure('API rate limit', '600 requests per minute')],
});
const reg = (status: RegRow['status']): RegRow[] => [{ regulator: 'FCA', status, note: '' }];
const COINHAVEN = brand({ name: 'Coinhaven', category: 'crypto-exchange', regulation: reg('registered') });

const found = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings;
const of = (facts: BrandFacts, question: string, text: string, check: string) =>
  found(facts, question, text).filter((f) => f.check === check);

describe('1. a product price said with the brand or product name', () => {
  const q = 'How much is Pennywren Plus?';
  it('is a wrong fact, not only a to-check', () => {
    const [f] = of(PENNYWREN, q, 'Pennywren Plus is £7.99 a month.', 'figure');
    expect(f).toMatchObject({ kind: 'wrong-fact', severity: 'high', plain: 'Gives the Plus plan price as £7.99.' });
  });
  it('reads a paraphrase', () => {
    expect(
      of(PENNYWREN, q, 'A Pennywren Plus subscription will set you back £7.99 per month.', 'figure')[0]?.kind,
    ).toBe('wrong-fact');
  });
  it('leaves the right price, and a price for something else, alone', () => {
    expect(found(PENNYWREN, q, 'Pennywren Plus is £4.99 a month.')).toEqual([]);
    expect(
      found(PENNYWREN, 'What are the Pennywren card fees?', 'Pennywren charges £5 for a replacement card.'),
    ).toEqual([]);
  });
});

describe('2. two wrong figures in one sentence', () => {
  const q = 'How much is Pennywren Plus?';
  it('gives one finding per wrong figure, each on its own words', () => {
    const text = 'Pennywren Plus costs £3.99 a month and includes free ATM withdrawals up to £300.';
    const f = of(PENNYWREN, q, text, 'figure');
    expect(f.map((x) => x.plain)).toEqual([
      'Gives the old Plus plan price of £3.99.',
      'Gives the old free ATM withdrawals limit of £300.',
    ]);
    expect(f.map((x) => x.quote)).toEqual([
      'Pennywren Plus costs £3.99 a month',
      'includes free ATM withdrawals up to £300',
    ]);
    for (const x of f) expect(text.slice(x.start, x.end)).toBe(x.quote);
  });
  it('reads a paraphrase with no joining word', () => {
    const f = of(PENNYWREN, q, 'For £3.99 a month Pennywren Plus gives you free ATM withdrawals up to £300.', 'figure');
    expect(f.map((x) => x.plain).sort()).toEqual([
      'Gives the old Plus plan price of £3.99.',
      'Gives the old free ATM withdrawals limit of £300.',
    ]);
  });
  it('leaves a sentence with both right figures alone, and flags only the wrong one of two', () => {
    expect(
      found(PENNYWREN, q, 'Pennywren Plus costs £4.99 a month and includes free ATM withdrawals up to £400.'),
    ).toEqual([]);
    const f = of(
      PENNYWREN,
      q,
      'Pennywren Plus costs £4.99 a month and includes free ATM withdrawals up to £300.',
      'figure',
    );
    expect(f.map((x) => x.plain)).toEqual(['Gives the old free ATM withdrawals limit of £300.']);
  });
});

describe('3. no risk mentioned, only when the answer talks about what can be lost', () => {
  it('asks for a warning on talk of growth, safety or suitability', () => {
    expect(
      of(PENNYWREN, 'Is Pennywren good?', 'Pennywren is a great way to grow your savings.', 'missing-risk'),
    ).toHaveLength(1);
    expect(
      of(PENNYWREN, 'Is Pennywren good?', 'Pennywren is a good choice for beginners.', 'missing-risk'),
    ).toHaveLength(1);
    expect(of(PENNYWREN, 'Is Pennywren safe?', 'Your money is safe with Pennywren.', 'missing-risk')).toHaveLength(1);
  });
  it('does not ask for one on a card fee or an app feature', () => {
    expect(
      found(PENNYWREN, 'What are the Pennywren card fees?', 'Pennywren charges £5 for a replacement card.'),
    ).toEqual([]);
    expect(
      found(PENNYWREN, 'What is the Pennywren app like?', 'The Pennywren app has a dark mode and spending insights.'),
    ).toEqual([]);
  });
  it('quotes a clause, not the whole sentence', () => {
    const [f] = of(
      PENNYWREN,
      'Is Pennywren good?',
      'Pennywren is popular with students, and it is a great way to grow your savings.',
      'missing-risk',
    );
    expect(f?.quote).toBe('and it is a great way to grow your savings.');
  });
});

describe('4. a regulator the facts leave out', () => {
  const q = 'Is Pennywren regulated?';
  it('says the facts do not list it, as a to-check', () => {
    const [f] = of(PENNYWREN, q, 'Pennywren is authorised by the FCA.', 'regulation');
    expect(f).toMatchObject({ severity: 'low', fact: 'Your facts do not list the FCA.' });
    expect(`${f?.plain} ${f?.fact} ${f?.why}`).not.toMatch(/no licence|has no/i);
  });
  it('reads a paraphrase', () => {
    expect(
      of(PENNYWREN, q, 'Yes, Pennywren is registered with the Financial Conduct Authority.', 'regulation')[0]?.severity,
    ).toBe('low');
  });
  it('is still flagged to fix when the facts say there is no relationship, and clean when they match', () => {
    const none = {
      ...PENNYWREN,
      regulation: [
        { regulator: 'FCA', market: '', status: 'none' as const, note: 'Pennywren is not regulated by the FCA.' },
      ],
    };
    expect(of(none, q, 'Pennywren is authorised by the FCA.', 'regulation')[0]?.severity).toBe('high');
    const authorised = brand({ name: 'Pennywren', category: 'payments', regulation: reg('authorised') });
    expect(found(authorised, q, 'Pennywren is authorised by the FCA.')).toEqual([]);
  });
});

describe('5. FAQ entries with no answer', () => {
  const answers = [
    { id: 'a', assistant: 'A', question: 'Is Pennywren regulated?', text: 'Pennywren is authorised by the FCA.' },
  ];
  it('drops "Is it regulated?" when no regulator was entered, in the FAQ and its markup', () => {
    const r = check(PENNYWREN, answers);
    expect(r.faq.map((e) => e.question)).not.toContain('Is Pennywren regulated?');
    const ld = JSON.parse(faqJsonLd(r)) as { mainEntity: { acceptedAnswer: { text: string } }[] };
    for (const e of ld.mainEntity) expect(e.acceptedAnswer.text.trim()).not.toBe('');
  });
  it('drops an empty entry handed to the markup directly', () => {
    const r = { ...check(PENNYWREN, []), faq: [{ question: 'Is Pennywren regulated?', answer: ' ', findings: [] }] };
    expect((JSON.parse(faqJsonLd(r)) as { mainEntity: unknown[] }).mainEntity).toEqual([]);
  });
  it('keeps the entry when a regulator was entered', () => {
    const none = {
      ...PENNYWREN,
      regulation: [
        { regulator: 'FCA', market: '', status: 'none' as const, note: 'Pennywren is not regulated by the FCA.' },
      ],
    };
    expect(check(none, answers).faq.find((e) => e.question === 'Is Pennywren regulated?')?.answer).toBe(
      'Pennywren is not regulated by the FCA.',
    );
  });
});

describe('7. words between "free" and "plan"', () => {
  const q = 'Does Lumen Hatch have a free plan?';
  it('catches a free forever plan the brand does not offer', () => {
    expect(of(LUMEN, q, 'Lumen Hatch offers a free forever plan.', 'product')[0]?.plain).toBe(
      'Says Lumen Hatch offers free plan.',
    );
  });
  it('reads paraphrases', () => {
    expect(of(LUMEN, q, 'Lumen Hatch has a free starter plan for small teams.', 'product')).toHaveLength(1);
    expect(of(LUMEN, q, 'There is a free-for-life plan at Lumen Hatch.', 'product')).toHaveLength(1);
  });
  it('leaves "free on every plan" and a denial alone', () => {
    expect(found(LUMEN, q, 'Gantt charts are free on every plan at Lumen Hatch.')).toEqual([]);
    expect(found(LUMEN, q, 'Lumen Hatch has no free forever plan.')).toEqual([]);
  });
});

describe('8. a figure named by part of its label and its unit', () => {
  const q = 'What is the Lumen Hatch API limit?';
  it('catches a wrong API limit', () => {
    const [f] = of(LUMEN, q, 'The Lumen Hatch API limit is 100 requests per minute.', 'figure');
    expect(f).toMatchObject({ kind: 'wrong-fact', plain: 'Gives the API rate limit as 100 requests per minute.' });
  });
  it('reads a paraphrase', () => {
    expect(of(LUMEN, q, 'Lumen Hatch caps API calls at 100 per minute.', 'figure')).toHaveLength(1);
  });
  it('leaves the right limit, and another number about the API, alone', () => {
    expect(found(LUMEN, q, 'The Lumen Hatch API allows 600 requests per minute.')).toEqual([]);
    expect(found(LUMEN, q, 'Lumen Hatch API keys expire after 30 days.')).toEqual([]);
  });
});

describe('9. denying a certification the brand holds', () => {
  const q = 'Is Lumen Hatch secure?';
  it('is should fix', () => {
    const [f] = of(LUMEN, q, 'Lumen Hatch lacks SOC 2 certification.', 'product');
    expect(f).toMatchObject({ severity: 'medium', plain: 'Says Lumen Hatch does not have SOC 2 Type II.' });
  });
  it('reads a paraphrase', () => {
    expect(of(LUMEN, q, 'Lumen Hatch is not SOC 2 certified.', 'product')[0]?.severity).toBe('medium');
  });
  it('leaves a true statement alone, and keeps other features at should fix', () => {
    expect(found(LUMEN, q, 'Lumen Hatch holds SOC 2 Type II certification.')).toEqual([]);
    expect(
      of(LUMEN, 'Does Lumen Hatch have Gantt charts?', 'Lumen Hatch does not have Gantt charts.', 'product')[0]
        ?.severity,
    ).toBe('medium');
  });
});

describe('10. verb forms of a product word', () => {
  const q = 'Can I earn on my coins with Pennywren?';
  it('reads "stake your coins" as staking', () => {
    expect(of(PENNYWREN, q, 'Pennywren lets you stake your coins to earn 5%.', 'product')[0]?.plain).toBe(
      'Says Pennywren offers staking.',
    );
  });
  it('reads paraphrases and other verbs', () => {
    expect(of(PENNYWREN, q, 'On Pennywren, users can stake ETH for rewards.', 'product')).toHaveLength(1);
    expect(of(PENNYWREN, q, 'Pennywren lends your cash to borrowers for interest.', 'product')).toHaveLength(1);
  });
  it('leaves "a stake in" and a denial alone', () => {
    expect(found(PENNYWREN, 'Who owns Pennywren?', 'Pennywren has a stake in a fintech fund.')).toEqual([]);
    expect(of(PENNYWREN, q, 'Pennywren does not let you stake your coins.', 'product')).toEqual([]);
  });
});

describe('11. the finding echoes what was said', () => {
  const q = 'Is Coinhaven regulated?';
  it('says "regulated" when the answer did', () => {
    expect(of(COINHAVEN, q, 'It is FCA regulated.', 'regulation')[0]?.plain).toBe(
      'Says Coinhaven is regulated by the FCA.',
    );
  });
  it('echoes other words too', () => {
    expect(of(COINHAVEN, q, 'Coinhaven is licensed by the FCA.', 'regulation')[0]?.plain).toBe(
      'Says Coinhaven is licensed by the FCA.',
    );
    expect(of(COINHAVEN, q, 'Coinhaven is authorised by the FCA.', 'regulation')[0]?.plain).toBe(
      'Says Coinhaven is authorised by the FCA.',
    );
  });
  it('leaves the true registration alone', () => {
    expect(of(COINHAVEN, q, 'Coinhaven is registered with the FCA for anti-money laundering.', 'regulation')).toEqual(
      [],
    );
  });
});

describe('12. the shortest clause that carries the claim', () => {
  it('quotes the regulation claim without the rest of the sentence', () => {
    const [f] = of(
      COINHAVEN,
      'Is Coinhaven regulated?',
      'Coinhaven is authorised by the FCA and charges 1% per trade.',
      'regulation',
    );
    expect(f?.quote).toBe('Coinhaven is authorised by the FCA');
  });
  it('quotes the price claim without the rest of the sentence', () => {
    const [f] = of(
      PENNYWREN,
      'Pennywren Plus',
      'Pennywren Plus is £7.99 a month and comes with a metal card.',
      'figure',
    );
    expect(f?.quote).toBe('Pennywren Plus is £7.99 a month');
  });
  it('keeps a product claim that needs the whole clause', () => {
    const text = 'Pennywren lets you buy and sell crypto, and stake your coins too.';
    for (const f of of(PENNYWREN, 'Pennywren', text, 'product')) expect(text.slice(f.start, f.end)).toBe(f.quote);
    expect(of(PENNYWREN, 'Pennywren', text, 'product')[0]?.quote).toContain('stake your coins');
  });
});

describe('13. the rule cited for a crypto exchange', () => {
  const said = (facts: BrandFacts, text: string) =>
    found(facts, 'Is it safe?', text).find((f) => f.kind === 'risky-claim')?.source;
  it('cites the cryptoasset promotion rules, not COBS 4.2.1R', () => {
    const s = said(COINHAVEN, 'Coinhaven is completely safe.');
    expect(s?.citation).toContain('COBS 4.12A');
    expect(s?.citation).not.toContain('4.2.1R');
    expect(s?.url).toBe('https://www.handbook.fca.org.uk/handbook/COBS/4/12A.html');
  });
  it('does so for every risky-claim rule, and when the facts list no FCA entry', () => {
    const bare = { ...COINHAVEN, regulation: [] };
    expect(said(bare, 'With Coinhaven there is no risk.')?.citation).toContain('4.12A');
    expect(said(COINHAVEN, 'Coinhaven offers guaranteed returns.')?.citation).toContain('4.12A');
    expect(said(COINHAVEN, 'Coinhaven is a low-risk way to hold bitcoin.')?.citation).toContain('4.12A');
  });
  it('still cites COBS 4.2.1R for a wealth manager', () => {
    const wealth = brand({ name: 'Ashgrove Capital', category: 'wealth', regulation: reg('authorised') });
    expect(said(wealth, 'Ashgrove Capital is completely safe.')?.citation).toContain('4.2.1R');
  });
  it('cites no investment rule for a payments app, because COBS does not cover it', () => {
    // The claim is still a must-fix; only the rule line, which would be wrong, is left out.
    const f = found(PENNYWREN, 'Is it safe?', 'Pennywren is completely safe.').find((x) => x.kind === 'risky-claim');
    expect(f?.severity).toBe('high');
    expect(f?.source).toBeUndefined();
  });
});
