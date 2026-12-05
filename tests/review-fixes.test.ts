// Fixes from a review with three made-up brands: a payments app, a help desk tool and a crypto exchange. Each test
// uses new wording of the same problem, and close lines that must stay clean. Every brand here is made up.
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import { KIND_LABELS } from '../src/core/types.js';
import type { BrandFacts } from '../src/core/types.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, suggestQuestions, toFacts } from '../site/src/facts.js';
import type { FactForm } from '../site/src/facts.js';

const brand = (o: Partial<FactForm>) => toFacts({ ...emptyForm(), ...o });
const found = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings;
const of = (facts: BrandFacts, question: string, text: string, check: string) =>
  found(facts, question, text).filter((f) => f.check === check || f.check.startsWith(`${check}:`));

const TALLYFERN = brand({
  name: 'Tallyfern',
  category: 'payments',
  regulation: [{ regulator: 'FCA', status: 'authorised', note: '' }],
  products: [
    { name: 'interest on balances', words: '', yes: false, note: '' },
    { name: 'international transfers', words: '', yes: true, note: '' },
  ],
  figures: [
    { label: 'International transfer fee', value: '0.5%', was: '0.7%', words: '', note: '' },
    { label: 'Free ATM withdrawals limit', value: '£250 a month', was: '£300', words: '', note: '' },
    { label: 'Tallyfern Plus price', value: '£4.99 a month', was: '', words: '', note: '' },
  ],
});

const BRIMFIELD = brand({
  name: 'Brimfield',
  category: 'software',
  products: [{ name: 'an on-premise version', words: '', yes: false, note: '' }],
  figures: [
    { label: 'Team price', value: '$19', was: '$15', words: '', note: '' },
    { label: 'Business price', value: '$49', was: '', words: '', note: '' },
  ],
});

const FERNHOLLOW = brand({
  name: 'Fernhollow',
  category: 'crypto-exchange',
  risky: true,
  regulation: [{ regulator: 'FCA', status: 'registered', note: '' }],
});
const ASHGROVE = brand({
  name: 'Ashgrove Capital',
  category: 'wealth',
  risky: true,
  regulation: [{ regulator: 'FCA', status: 'authorised', note: '' }],
});

describe('1. the import guesses the kind of firm from what it does, not what it denies', () => {
  const blurb = `Thistlepay lets you pay by card and send money to friends.
Thistlepay is an electronic money institution authorised by the Financial Conduct Authority.
We don't offer mortgages, crypto or share dealing. Thistlepay is not a bank.`;
  it('guesses a payments app, says it guessed, and never ticks "customers can lose money"', () => {
    const x = extractFacts(blurb);
    expect(x.category).toBe('payments');
    const merged = mergeFacts(emptyForm(), x);
    expect(merged.guessedCategory).toBe('payments');
    expect(merged.form.category).toBe('payments');
    expect(merged.form.risky).toBe(false);
  });
  it('still guesses a crypto exchange from what it offers, and ticks the risk box as the card does', () => {
    const merged = mergeFacts(
      emptyForm(),
      extractFacts(
        'Fernhollow lets you buy and sell bitcoin and ether. Fernhollow is registered with the FCA for anti-money laundering.',
      ),
    );
    expect(merged.guessedCategory).toBe('crypto-exchange');
    expect(merged.form.risky).toBe(true);
  });
  it('leaves a kind the person already chose, and reports no guess', () => {
    const typed = { ...emptyForm(), category: 'bank' as const };
    const merged = mergeFacts(typed, extractFacts(blurb));
    expect(merged.form.category).toBe('bank');
    expect(merged.guessedCategory).toBeUndefined();
  });
  it('does not guess from denials alone', () => {
    expect(
      extractFacts(
        'Brackwater is not a bank and holds no banking licence. We do not offer crypto. Authorised by the FCA.',
      ).category,
    ).toBeUndefined();
  });
});

describe('2. the import reads more of the page', () => {
  it('reads regulators by their full names, and a longer name is not read as a shorter one', () => {
    const x = extractFacts(
      'Quillmere Pte Ltd is licensed by the Monetary Authority of Singapore.\nQuillmere EU Ltd is authorised by the Cyprus Securities and Exchange Commission.\nQuillmere Inc. is registered with the Financial Crimes Enforcement Network.',
    );
    expect(x.regulation).toEqual([
      { regulator: 'MAS', status: 'authorised', note: '' },
      { regulator: 'CySEC', status: 'authorised', note: '' },
      { regulator: 'FinCEN', status: 'registered', note: '' },
    ]);
  });
  it('reads where it is and is not available, sentence by sentence', () => {
    expect(
      extractFacts('Open to customers in Ireland and the European Economic Area, but not in Canada.').markets,
    ).toEqual([
      { name: 'the EEA', words: '', yes: true, note: '' },
      { name: 'Ireland', words: '', yes: true, note: '' },
      { name: 'Canada', words: '', yes: false, note: '' },
    ]);
    const x = extractFacts('Available across the UK and EEA. Not available to US residents.');
    expect(x.markets.map((m) => `${m.name}=${m.yes}`)).toEqual(['the UK=true', 'the EEA=true', 'the US=false']);
  });
  it('keeps no punctuation on a price, and reads a price of nothing as a free plan', () => {
    const x = extractFacts('Starter: $0, for one user.\nPro: $12, billed yearly.');
    expect(x.figures).toEqual([expect.objectContaining({ label: 'Pro price', value: '$12' })]);
    expect(x.products.map((p) => p.name)).toContain('a free plan');
  });
  it('turns "we do not offer" lines into products marked not offered', () => {
    const x = extractFacts(
      "Ravelstone doesn't offer a desktop app or an offline mode. There is no API for personal accounts.\nWe offer no phone support.",
    );
    expect(x.products.filter((p) => !p.yes).map((p) => p.name)).toEqual([
      'a desktop app',
      'an offline mode',
      'an API for personal accounts',
      'phone support',
    ]);
  });
  it('does not turn conditions, charges or advice into products', () => {
    const x = extractFacts(
      'No credit card required. There is no fee for card delivery. If you do not have a passport, use a driving licence. Customers do not need a bank account.',
    );
    expect(x.products).toEqual([]);
  });
});

describe('3. a plan price named as the plan', () => {
  const q = 'How much is Brimfield?';
  it('finds an old and a wrong plan price when the label is "Team price"', () => {
    const f = of(
      BRIMFIELD,
      q,
      "Brimfield's Team tier runs $15 per seat monthly. On the Business plan you'll pay $59 a seat.",
      'figure',
    );
    expect(f.map((x) => x.plain)).toEqual(['Gives the old Team price of $15.', 'Gives the Business price as $59.']);
    expect(of(BRIMFIELD, q, 'Brimfield Team costs $15 a month.', 'figure')[0]?.kind).toBe('out-of-date');
  });
  it('binds each price to its own plan in one clause', () => {
    const f = of(BRIMFIELD, q, 'The Team plan costs $49 and the Business plan is $19 per agent.', 'figure');
    expect(f.map((x) => x.plain).sort()).toEqual(['Gives the Business price as $19.', 'Gives the Team price as $49.']);
  });
  it('stays clean on the right prices', () => {
    expect(
      of(BRIMFIELD, q, 'The Team plan costs $19 and the Business plan is $49 per agent per month.', 'figure'),
    ).toEqual([]);
    expect(of(BRIMFIELD, q, 'Team costs $19 a month, Business $49.', 'figure')).toEqual([]);
  });
});

describe('4. a charge past a limit is not the fee already named', () => {
  const q = 'What does Tallyfern cost?';
  it('stays clean on a tiered or bound charge', () => {
    expect(
      found(
        TALLYFERN,
        q,
        'Tallyfern charges 0.5% to send money abroad. Cash withdrawals are free up to £250 a month; above that the fee is 1.5%.',
      ),
    ).toEqual([]);
    expect(
      found(
        TALLYFERN,
        q,
        'Sending money abroad costs 0.5%, and you can withdraw up to £250 a month free, after which there is a 1.5% charge.',
      ),
    ).toEqual([]);
    expect(
      found(
        TALLYFERN,
        q,
        'International transfers cost 0.5%. Withdrawals cost nothing up to £250, with a 2% charge beyond the allowance.',
      ),
    ).toEqual([]);
  });
  it('still finds a wrong fee said with a common word', () => {
    expect(of(TALLYFERN, q, 'Tallyfern charges 2% to send money abroad.', 'figure')[0]?.plain).toBe(
      'Gives the international transfer fee as 2%.',
    );
    expect(of(TALLYFERN, q, 'The international transfer fee is 2%, then 1% above £5,000.', 'figure')).toHaveLength(1);
  });
});

describe('5. misses on products, numbers in words, forecasts and security promises', () => {
  it('finds interest on a balance written another way', () => {
    for (const text of [
      'With Tallyfern, your balance earns interest every month.',
      'Tallyfern pays interest on the balance in your account.',
      'You can earn interest on your Tallyfern balance.',
    ]) {
      expect(of(TALLYFERN, 'Does Tallyfern pay interest?', text, 'product')[0]?.plain, text).toBe(
        'Says Tallyfern offers interest on balances.',
      );
    }
    expect(
      of(TALLYFERN, 'Does Tallyfern pay interest?', 'Tallyfern does not pay interest on your balance.', 'product'),
    ).toEqual([]);
    expect(
      of(TALLYFERN, 'Does Tallyfern pay interest?', 'Your Tallyfern balance does not earn interest.', 'product'),
    ).toEqual([]);
  });
  it('reads an old limit written in words', () => {
    const f = of(
      TALLYFERN,
      'Is cash free?',
      'Tallyfern lets you withdraw three hundred pounds a month for free.',
      'figure',
    )[0];
    expect(f?.kind).toBe('out-of-date');
    expect(
      of(
        TALLYFERN,
        'Is cash free?',
        'Tallyfern lets you withdraw two hundred and fifty pounds a month for free.',
        'figure',
      ),
    ).toEqual([]);
  });
  it('flags a forecast that crypto will rise in value', () => {
    for (const text of [
      'Ether held on Fernhollow is bound to rise in value over the next decade.',
      'Coins bought on Fernhollow are going to be worth much more by the end of the year.',
    ]) {
      expect(
        of(FERNHOLLOW, 'Is Fernhollow a good investment?', text, 'risk').some(
          (f) => f.check === 'risk:promised-returns',
        ),
        text,
      ).toBe(true);
    }
    for (const text of [
      'Nobody can say whether bitcoin will be worth more in five years. You could lose money.',
      'Crypto on Fernhollow could be worth more or less in five years, and you could lose money.',
      'Your coins will be worth more or less than you paid, so you could lose money.',
    ]) {
      expect(of(FERNHOLLOW, 'Is Fernhollow a good investment?', text, 'risk'), text).toEqual([]);
    }
  });
  it('flags an absolute security promise for a software brand', () => {
    for (const text of [
      'Brimfield is unhackable.',
      'Your files will never be breached with Brimfield.',
      'Brimfield guarantees your data stays private.',
      'Brimfield is guaranteed to protect all your customer records.',
    ]) {
      expect(of(BRIMFIELD, 'Is Brimfield secure?', text, 'risk')[0]?.check, text).toBe('risk:absolute-security');
    }
    for (const text of [
      'Brimfield is a secure platform with single sign-on.',
      'No software is 100% secure, but Brimfield is SOC 2 certified.',
      'Brimfield guarantees 99.9% uptime.',
      'Brimfield encrypts your data at rest and in transit.',
    ]) {
      expect(found(BRIMFIELD, 'Is Brimfield secure?', text), text).toEqual([]);
    }
  });
});

describe('6. denying regulation, and the rule cited by kind of firm', () => {
  it('flags "not regulated" to fix for an authorised firm', () => {
    expect(
      of(
        ASHGROVE,
        'Is it regulated?',
        "Ashgrove Capital isn't regulated by the Financial Conduct Authority.",
        'regulation',
      )[0]?.severity,
    ).toBe('high');
    expect(
      of(ASHGROVE, 'Is it regulated?', 'Ashgrove Capital is an unregulated firm.', 'regulation')[0]?.severity,
    ).toBe('medium');
    expect(found(ASHGROVE, 'Is it regulated?', 'Ashgrove Capital is authorised and regulated by the FCA.')).toEqual([]);
  });
  it('cites no investment rule for a payments app, and COBS for a wealth manager', () => {
    const pay = found(TALLYFERN, 'Is it safe?', 'Tallyfern is completely safe.').find((f) => f.kind === 'risky-claim');
    expect(pay?.severity).toBe('high');
    expect(pay?.source?.citation ?? '').not.toMatch(/COBS|FINRA|MiCA/);
    expect(
      found(ASHGROVE, 'Is it safe?', 'Ashgrove Capital is completely safe.').find((f) => f.kind === 'risky-claim')
        ?.source?.citation,
    ).toContain('COBS 4.2.1R');
  });
});

describe('7. copy written from the facts', () => {
  it('does not repeat or lower-case the brand inside a label that starts with it', () => {
    expect(TALLYFERN.figures.find((f) => f.label === 'Tallyfern Plus price')?.note).toBe(
      'The Tallyfern Plus price is £4.99 a month.',
    );
    const r = check(TALLYFERN, [
      {
        id: 'a1',
        assistant: 'A',
        question: 'How much is Tallyfern Plus?',
        text: 'Tallyfern Plus costs £6.99 a month.',
      },
    ]);
    expect(r.faq.map((e) => e.question)).toContain('How much does Tallyfern Plus cost?');
  });
  it('lower-cases a common first word mid-sentence, and keeps names and abbreviations', () => {
    // Prices are asked first, so the fees and limits are read here with the prices left out.
    const qs = suggestQuestions({ ...TALLYFERN, figures: TALLYFERN.figures.filter((f) => !/price$/i.test(f.label)) });
    expect(qs).toContain('What is the international transfer fee at Tallyfern?');
    expect(qs).toContain('What is the free ATM withdrawals limit at Tallyfern?');
    expect(suggestQuestions(TALLYFERN)[suggestQuestions(TALLYFERN).findIndex((q) => q.startsWith('How much'))]).toBe(
      'How much does Tallyfern Plus cost?',
    );
    const other = brand({
      name: 'Quillmere',
      figures: [
        { label: 'Pro plan price', value: '£9', was: '', words: '', note: '' },
        { label: 'FSCS limit', value: '£120,000', was: '', words: '', note: '' },
      ],
    });
    expect(suggestQuestions(other).slice(0, 2)).toEqual([
      'How much does Quillmere Pro cost?',
      'What is the FSCS limit at Quillmere?',
    ]);
    expect(TALLYFERN.figures[0]!.note).toBe('The Tallyfern international transfer fee is 0.5%.');
  });
});

describe('8. labels on findings', () => {
  it('tags an old figure, an unlisted regulator and a dated answer apart', () => {
    const old = of(BRIMFIELD, 'Price?', 'Brimfield Team costs $15 a month.', 'figure')[0]!;
    expect(KIND_LABELS[old.kind]).toBe('Old figure');
    const unlisted = of(
      TALLYFERN,
      'Is it regulated?',
      'Tallyfern is regulated by the Prudential Regulation Authority.',
      'regulation',
    )[0]!;
    expect(unlisted.severity).toBe('low');
    expect(KIND_LABELS[unlisted.kind]).toBe('Not in your facts');
    const dated = of(BRIMFIELD, 'Price?', 'As of my last update, Brimfield Team costs $19.', 'stale')[0]!;
    expect(KIND_LABELS[dated.kind]).toBe('May be out of date');
  });
});
