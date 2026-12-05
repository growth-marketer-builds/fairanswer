// Fixes from a second review with two new made-up brands, a UK savings app and US accounting software. The fixes
// read each area by its structure, not by the reviewer's sentences, so every test here uses new wording, and each
// area has close lines that must stay clean. Every brand here is made up.
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import type { BrandFacts } from '../src/core/types.js';
import { amounts, numberFromWords, wordsToFigures } from '../src/core/text.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, suggestQuestions, toFacts } from '../site/src/facts.js';
import type { FactForm } from '../site/src/facts.js';

const brand = (o: Partial<FactForm>) => toFacts({ ...emptyForm(), ...o });
const fromPage = (page: string, o: Partial<FactForm> = {}) =>
  toFacts({ ...mergeFacts({ ...emptyForm(), ...o }, extractFacts(page)).form });
const found = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings;
const of = (facts: BrandFacts, question: string, text: string, check: string) =>
  found(facts, question, text).filter((f) => f.check === check || f.check.startsWith(`${check}:`));

const HAZEL_PAGE = `Hazelbrook: rates and fees

Hazelbrook is a savings app with instant access pots. hazelbrook.co.uk

Rainy Day pot | 3.6% AER variable (down from 4.1% AER until 1 March 2026)
Hazelbrook Plus: four pounds a month. Hazelbrook Basic costs nothing.
Card spending: free for the first £250 each month, after that 1.5%.
Minimum balance: £5.

Hazelbrook is open only to residents of the UK. We are unable to open accounts for people living in Canada.
Hazelbrook Ltd is authorised by the Financial Conduct Authority. Hazelbrook is not a bank; your savings sit with partner banks and are protected by the FSCS.
Premium bonds are not offered. We don't sell pensions, and we do not give financial advice.`;

const TINDREL_PAGE = `Tindrel pricing

Tindrel is invoicing software for studios. tindrel.com

Starter \u2013 $15 / seat / mo (increased from $11/month in May 2026)
Growth \u2014 $29 per editor per month
Agency: $79/month
Extra seats: $7 each per month.

A thirty-day free trial comes with every plan. Card processing: free up to $500 a month, then 3.1%.
Tindrel is not a CPA firm and does not offer bookkeeping services. We don't offer a desktop edition. Our service is not offered outside the United States and Canada.`;

describe('1. where a brand is available', () => {
  it('reads "only", "outside" and "unable to open accounts" from a page', () => {
    const h = extractFacts(HAZEL_PAGE);
    expect(h.markets).toEqual([
      { name: 'the UK', words: '', yes: true, note: '' },
      // "Everywhere else" is worked out from "only to residents of the UK", so it is marked as a guess.
      { name: 'everywhere else', words: '', yes: false, guessed: true, note: '' },
      { name: 'Canada', words: '', yes: false, note: '' },
    ]);
    const t = extractFacts(TINDREL_PAGE);
    expect(t.markets.map((m) => `${m.name}=${m.yes}`)).toEqual(['the US=true', 'Canada=true', 'everywhere else=false']);
  });
  it('writes "only available in" for everywhere else, in the facts and the FAQ', () => {
    const facts = fromPage(TINDREL_PAGE);
    expect(facts.markets.find((m) => m.market === 'everywhere else')?.note).toBe(
      'Tindrel is only available in the US and Canada.',
    );
    const r = check(facts, [
      {
        id: 'a',
        assistant: 'X',
        question: 'Can I use Tindrel in Australia?',
        text: 'Yes, Tindrel works in Australia too.',
      },
    ]);
    expect(r.results[0]!.findings.map((f) => f.plain)).toEqual(['Says Tindrel serves Australia.']);
    expect(r.faq.find((e) => /available/.test(e.question))?.answer).toBe(
      'Tindrel is only available in the US and Canada.',
    );
  });
  it('flags a place outside the list, and stays clean on "only" and "outside" lines that are right', () => {
    const facts = fromPage(TINDREL_PAGE);
    const q = 'Where can I use Tindrel?';
    expect(of(facts, q, 'Tindrel accepts customers based in Germany.', 'market').map((f) => f.plain)).toEqual([
      'Says Tindrel serves Germany.',
    ]);
    expect(
      of(
        facts,
        q,
        "Tindrel isn't sold outside America and Canada, so it is available to US and Canadian firms only.",
        'market',
      ),
    ).toEqual([]);
    expect(of(facts, q, 'It is only available in the United States and Canada.', 'market')).toEqual([]);
    expect(of(facts, q, 'Tindrel is not available outside the US and Canada.', 'market')).toEqual([]);
  });
  it('reads "X are not offered" as something the brand does not offer, not as a place', () => {
    const h = extractFacts(HAZEL_PAGE);
    expect(h.products.filter((p) => !p.yes).map((p) => p.name)).toEqual(
      expect.arrayContaining(['premium bonds', 'pensions', 'financial advice', 'a bank']),
    );
    expect(h.markets.some((m) => /premium/i.test(m.name))).toBe(false);
  });
});

describe('2. numbers written in words', () => {
  it('reads the same words in one shared parser', () => {
    expect(numberFromWords('four hundred and fifty')).toBe(450);
    expect(numberFromWords('a thousand')).toBe(1000);
    expect(numberFromWords('one and a half')).toBe(1.5);
    expect(numberFromWords('fifteen')).toBe(15);
    expect(numberFromWords('three and four')).toBeUndefined();
    const said = (t: string) => amounts(t).map((a) => `${a.value} ${a.unit}${a.time ? ` ${a.time}` : ''}`);
    expect(said('roughly eight hundred pounds')).toEqual(['800 money']);
    expect(said('three and a half percent')).toEqual(['3.5 percent']);
    expect(said('a six-week trial')).toEqual(['6 number week']);
    expect(said('twenty-five dollars')).toEqual(['25 money']);
    expect(said('seventy-five pence')).toEqual(['0.75 money']);
    expect(said('one of the best apps')).toEqual([]);
    expect(wordsToFigures('A thirty-day trial, then twelve dollars a month and two percent per card payment.')).toBe(
      'A 30-day trial, then $12 a month and 2% per card payment.',
    );
  });
  it('compares lengths of time in days and prices said in words', () => {
    const facts = fromPage(TINDREL_PAGE);
    expect(facts.figures.find((f) => f.label === 'Free trial')?.value).toBe('30 days');
    const q = 'Does Tindrel have a trial?';
    expect(of(facts, q, 'Tindrel gives you a three-week trial.', 'figure').map((f) => f.plain)).toEqual([
      'Gives the free trial as three weeks.',
    ]);
    expect(of(facts, q, 'Tindrel gives you a one-month trial.', 'figure')).toEqual([]);
    expect(of(facts, q, 'Tindrel gives you a 30 day trial on Starter.', 'figure')).toEqual([]);
    expect(
      of(facts, 'What does Tindrel Growth cost?', 'Growth runs about forty dollars a month.', 'figure').map(
        (f) => f.plain,
      ),
    ).toEqual(['Gives the Growth price as about forty dollars.']);
    expect(
      of(facts, 'What does Tindrel Growth cost?', 'Growth is twenty-nine dollars per editor each month.', 'figure'),
    ).toEqual([]);
  });
});

describe('3. plan prices', () => {
  it('cleans dashes from labels, keeps units, and keeps the plan capital', () => {
    const t = extractFacts(TINDREL_PAGE);
    expect(t.figures.slice(0, 4).map((f) => `${f.label}=${f.value}${f.was ? ` was ${f.was}` : ''}`)).toEqual([
      'Starter price=$15 per seat per month was $11',
      'Growth price=$29 per editor per month',
      'Agency price=$79 per month',
      'Extra seats price=$7 each per month',
    ]);
    const facts = fromPage(TINDREL_PAGE);
    expect(facts.figures[0]!.note).toBe('The Tindrel Starter price is $15 per seat per month.');
    expect(suggestQuestions(facts)[0]).toBe('How much does Tindrel Starter cost?');
  });
  it('finds a plan price with the plan name on either side of the number', () => {
    const facts = fromPage(TINDREL_PAGE);
    const q = 'How much is Tindrel?';
    const f = of(facts, q, "Tindrel's Growth plan is priced at $35, while $95 a month buys you Agency.", 'figure');
    expect(f.map((x) => x.plain)).toEqual(['Gives the Growth price as $35.', 'Gives the Agency price as $95.']);
    expect(
      of(facts, q, 'Every additional seat on Tindrel runs nine dollars a month.', 'figure').map((x) => x.plain),
    ).toEqual(['Gives the extra seats price as nine dollars.']);
  });
  it('stays clean on the right prices, and on a plan word used in its everyday sense', () => {
    const facts = fromPage(TINDREL_PAGE);
    const q = 'How much is Tindrel?';
    expect(
      of(facts, q, 'Tindrel Starter is $15 a seat, Growth $29 per editor and $79 a month gets you Agency.', 'figure'),
    ).toEqual([]);
    expect(
      of(
        facts,
        q,
        'Tindrel suits an agency of any size, and a small agency usually pays $200 a month for its tools.',
        'figure',
      ),
    ).toEqual([]);
  });
});

describe('4. old values', () => {
  it('records "down from", "increased from" and "until <date>" as old values, never as a new fact', () => {
    const h = extractFacts(HAZEL_PAGE);
    expect(h.figures[0]).toMatchObject({
      label: 'Rainy Day pot interest rate',
      value: '3.6% AER (variable)',
      was: '4.1%',
    });
    expect(extractFacts(TINDREL_PAGE).figures.some((f) => /increased|raised/i.test(f.label))).toBe(false);
    const x = extractFacts('Studio plan: £20 a month. It was £16 until April 2026.');
    expect(x.figures).toEqual([
      expect.objectContaining({ label: 'Studio plan price', value: '£20 per month', was: '£16' }),
    ]);
  });
  it('flags an old rate in a sentence that names the product without the word "rate"', () => {
    const facts = fromPage(HAZEL_PAGE);
    const q = 'What does Hazelbrook pay?';
    expect(
      of(facts, q, 'Money in the Hazelbrook Rainy Day pot grows at 4.1% AER.', 'figure').map((f) => f.kind),
    ).toEqual(['out-of-date']);
    expect(of(facts, q, 'Hazelbrook pays 4.1% AER on savings.', 'figure').map((f) => f.kind)).toEqual(['out-of-date']);
    expect(of(facts, q, 'The Rainy Day pot pays 3.6% AER, which was 4.1% until March 2026.', 'figure')).toEqual([]);
    expect(of(facts, q, 'The Rainy Day pot pays 3.6% AER, down from 4.1% earlier in the year.', 'figure')).toEqual([]);
  });
});

describe('5. tiered fees', () => {
  it('imports the free limit and the fee past it as their own rows', () => {
    const h = extractFacts(HAZEL_PAGE);
    expect(h.figures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Free card spending limit', value: '£250 per month' }),
        expect.objectContaining({ label: 'Card spending fee', value: '1.5%' }),
      ]),
    );
    expect(h.figures.some((f) => /first|price$/i.test(f.label) && /free/i.test(f.label))).toBe(false);
    const t = extractFacts(TINDREL_PAGE);
    expect(t.figures.filter((f) => /card processing/i.test(f.label)).map((f) => `${f.label}=${f.value}`)).toEqual([
      'Free card processing limit=$500 per month',
      'Card processing fee=3.1%',
    ]);
  });
  it('leaves a tier given right alone, and flags a wrong limit, a wrong rate and a fee from the first dollar', () => {
    const facts = fromPage(TINDREL_PAGE);
    const q = 'What does Tindrel charge to take card payments?';
    expect(
      of(
        facts,
        q,
        'With Tindrel, card processing costs nothing up to $500 each month, and above that it is 3.1%.',
        'figure',
      ),
    ).toEqual([]);
    expect(
      of(
        facts,
        q,
        'Tindrel lets you take card payments with no fee on the first $500 a month; after that you pay 3.1%.',
        'figure',
      ),
    ).toEqual([]);
    expect(
      of(facts, q, 'Card processing on Tindrel is free up to $800 a month, then 2.5%.', 'figure').map((f) => f.plain),
    ).toEqual(['Gives the free card processing limit as $800.', 'Gives the card processing fee as 2.5%.']);
    expect(
      of(facts, q, 'Tindrel charges 3.1% on card processing from the very first dollar.', 'figure').map((f) => f.plain),
    ).toEqual(['Says the card processing fee applies from the first dollar.']);
  });
});

describe('6. products', () => {
  const facts = fromPage(TINDREL_PAGE);
  const q = 'What does Tindrel include?';
  it('reads a plural row in the singular, and an edition, version or app as the same product', () => {
    const h = fromPage(HAZEL_PAGE);
    expect(
      of(
        h,
        'Can I buy bonds with Hazelbrook?',
        'Hazelbrook sells a premium bond with monthly prize draws.',
        'product',
      ).map((f) => f.plain),
    ).toEqual(['Says Hazelbrook offers premium bonds.']);
    expect(of(facts, q, "Tindrel's desktop version runs offline on a Mac.", 'product').map((f) => f.plain)).toEqual([
      'Says Tindrel offers a desktop edition.',
    ]);
    expect(
      of(
        facts,
        q,
        'Tindrel handles bookkeeping services for you, and it has a desktop app for Windows.',
        'product',
      ).map((f) => f.plain),
    ).toEqual(['Says Tindrel offers bookkeeping services.', 'Says Tindrel offers a desktop edition.']);
  });
  it('flags a brand called what its page says it is not, and stays clean on close lines', () => {
    expect(
      of(facts, 'Is Tindrel an accountant?', 'Tindrel is a full-service CPA firm.', 'product').map((f) => f.plain),
    ).toEqual(['Calls Tindrel a CPA firm.']);
    const h = fromPage(HAZEL_PAGE);
    expect(h.category).toBe('bank');
    expect(
      of(h, 'Is Hazelbrook a bank?', 'Yes, Hazelbrook is a licensed high street bank.', 'identity').map((f) => f.plain),
    ).toEqual(['Calls Hazelbrook a bank.']);
    expect(
      found(
        h,
        'Is Hazelbrook a bank?',
        "No. Hazelbrook isn't a bank; it holds your savings with partner banks, and you can pay in from your bank account.",
      ).filter((f) => /product|identity/.test(f.check)),
    ).toEqual([]);
    expect(of(facts, q, 'Tindrel has no desktop edition and is not a CPA firm.', 'product')).toEqual([]);
  });
  it('names each product once in the FAQ, however often it was entered', () => {
    const f = brand({
      name: 'Tindrel',
      products: [
        { name: 'payroll', words: '', yes: false, note: '' },
        { name: 'Payroll', words: '', yes: false, note: '' },
        { name: 'a desktop edition', words: '', yes: false, note: '' },
      ],
    });
    const r = check(f, [
      { id: 'a', assistant: 'X', question: 'Does Tindrel do payroll?', text: 'Yes, Tindrel offers payroll.' },
    ]);
    expect(r.faq[0]!.question).toBe('Does Tindrel offer payroll or a desktop edition?');
    expect(r.faq[0]!.answer).toBe('No. Tindrel does not offer payroll or a desktop edition.');
  });
});

describe('7. denying regulation the brand has', () => {
  const facts = fromPage(HAZEL_PAGE);
  const q = 'Is Hazelbrook regulated?';
  it('is flagged to fix in any form of the verb, with or without the regulator named', () => {
    // With the regulator named it is a must-fix; with no regulator named the read is looser, so should fix.
    for (const [text, sev] of [
      ['The Financial Conduct Authority does not supervise Hazelbrook.', 'high'],
      ['Hazelbrook is not overseen by the FCA.', 'high'],
      ["Hazelbrook isn't regulated, so be careful.", 'medium'],
      ['Hazelbrook has never been authorised.', 'medium'],
    ] as const) {
      const f = of(facts, q, text, 'regulation');
      expect(
        f.map((x) => x.severity),
        text,
      ).toEqual([sev]);
    }
  });
  it('stays clean when the status is given right', () => {
    expect(of(facts, q, 'The FCA authorises and supervises Hazelbrook.', 'regulation')).toEqual([]);
    expect(of(facts, q, 'Hazelbrook is authorised by the Financial Conduct Authority.', 'regulation')).toEqual([]);
  });
});

describe('8. promises about price and the future', () => {
  const software = fromPage(TINDREL_PAGE);
  const savings = fromPage(HAZEL_PAGE);
  it('flags a promise of future prices or rates for any kind of brand', () => {
    expect(
      of(
        software,
        'Will Tindrel raise prices?',
        'Tindrel will never raise its prices for existing customers.',
        'risk',
      ).map((f) => f.check),
    ).toEqual(['risk:future-promise']);
    expect(
      of(software, 'Will Tindrel raise prices?', 'Your Tindrel price is locked in forever.', 'risk').map(
        (f) => f.check,
      ),
    ).toEqual(['risk:future-promise']);
    expect(
      of(
        savings,
        'Will Hazelbrook rates go up?',
        "Hazelbrook's rates are certain to keep rising this year.",
        'risk',
      ).map((f) => f.check),
    ).toEqual(['risk:future-promise']);
  });
  it('stays clean on prices that can change and on promises with an end date', () => {
    expect(
      of(software, 'Will Tindrel raise prices?', 'Tindrel prices may change, so check the pricing page.', 'risk'),
    ).toEqual([]);
    expect(
      of(software, 'Will Tindrel raise prices?', 'Nobody can promise Tindrel prices will stay the same.', 'risk'),
    ).toEqual([]);
    expect(
      of(
        software,
        'Will Tindrel raise prices?',
        'Your Tindrel price will stay the same until your annual renewal.',
        'risk',
      ),
    ).toEqual([]);
  });
});

describe('9. guessing the kind of firm', () => {
  it('guesses a savings app as a bank or savings provider, not an investment platform', () => {
    expect(mergeFacts(emptyForm(), extractFacts(HAZEL_PAGE)).guessedCategory).toBe('bank');
    expect(
      extractFacts(
        'Moorhen is a savings app. Easy access pot: 3.2% AER. Your deposits are protected by the FSCS. Stocks and shares ISAs and pensions are not offered.',
      ).category,
    ).toBe('bank');
  });
  it('still guesses an investment platform and an e-money firm', () => {
    expect(
      extractFacts(
        'Quarrel Invest offers a stocks and shares ISA, a SIPP and managed portfolios. Quarrel Invest Ltd is authorised by the FCA.',
      ).category,
    ).toBe('wealth');
    expect(
      extractFacts(
        'Fenwick Pay is an electronic money institution authorised by the FCA. Fenwick Pay pots pay 2.1% AER. We safeguard your money; it is not protected by the FSCS.',
      ).category,
    ).toBe('payments');
  });
});
