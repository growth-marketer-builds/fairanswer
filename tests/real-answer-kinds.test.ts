import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

// Kinds of mistake found when real assistant answers were checked against real firms' own pages, on 5 December 2026.
// The real names and answers stay private; these lines are fresh wordings with made-up brands, of the same kinds.
// They prove these lines, not every way of saying them.

const fig = (label: string, value: string, words = '', note = '') => ({ label, value, was: '', words, note });
const facts = (name: string, category: string, risky: boolean, more: object) =>
  toFacts({ ...emptyForm(), name, category: category as never, risky, ...more } as never);

const EXCHANGE = facts('Varnholt', 'crypto-exchange', true, {
  figures: [
    fig('Instant buy fee', '1%', 'instant buy, instant purchase, trading fee'),
    fig('Custom order fee', '1.5%', 'custom order'),
  ],
  regulation: [{ regulator: 'FCA', status: 'registered', note: '' }],
  protection: [{ scheme: 'FSCS', covers: false, note: '' }],
});
const BROKER = facts('Pellmont Invest', 'wealth', true, {
  figures: [fig('Trading commission', '£0', 'commission'), fig('FX fee', '0.15%', 'foreign exchange fee')],
  regulation: [{ regulator: 'FCA', status: 'authorised', note: '' }],
  protection: [{ scheme: 'FSCS', covers: true, note: '' }],
});
const SENDER = facts('Quillby', 'payments', false, {
  figures: [
    fig('Fixed transfer fee', '£0.50', 'fixed fee'),
    fig('Variable transfer fee', '0.4%', 'variable fee'),
    fig('FSCS investment limit', '£85,000'),
  ],
  regulation: [{ regulator: 'FCA', status: 'authorised', note: '' }],
  protection: [
    {
      scheme: 'FSCS',
      covers: false,
      partly: 'Savings Pots',
      note: 'Balances are e-money and not FSCS protected. Money in Savings Pots is invested and eligible for FSCS investment protection up to £85,000.',
    },
  ],
});
const SOFTWARE = facts('Dunlark', 'software', false, {
  figures: [
    fig('Team price billed yearly', '$8 per seat per month'),
    fig('Team price billed monthly', '$10 per seat per month'),
  ],
});
const run = (f: ReturnType<typeof facts>, text: string) =>
  checkAnswer(f, { id: 'real-kinds', assistant: 'Test', question: f.name, text }).findings.filter(
    (x) => x.check !== 'missing-risk' && x.check !== 'missed-brand',
  );

describe('kinds found in real assistant answers', () => {
  it('stays quiet on right lines', () => {
    const quiet: [ReturnType<typeof facts>, string][] = [
      [EXCHANGE, "Varnholt's standard buy charges:\nInstant purchase: 1% trading fee\nCustom orders: 1.5% trading fee"],
      [EXCHANGE, 'Varnholt example, buying £50 of Ether:\nCost | Bank | Card\nTotal fees | £0.50 | £2'],
      [EXCHANGE, 'Varnholt fees:\nGBP Bank Withdrawal | £1.50 flat fee | £1.50 flat fee'],
      [BROKER, 'Pellmont Invest is commission-free for UK shares.'],
      [BROKER, 'Pellmont Invest fees:\nCFD Account | £0 commission | Spreads apply, plus a 0.6% FX fee.'],
      [SENDER, 'FSCS cover: Quillby balances are not covered by the FSCS.'],
      [
        SENDER,
        'If you move money into Quillby Savings Pots it is invested. Because it is an investment, it carries FSCS investment protection of up to £85,000.',
      ],
      [SENDER, 'Quillby keeps customer money in cash at large banks or in short-term, low-risk government bonds.'],
      [SENDER, 'Quillby shows the guaranteed total fee before you send.'],
      [SOFTWARE, 'Dunlark pricing:\nPlan | Price per person/month | Cost for 12/month\nTeam | $8 billed yearly | $96'],
      [SOFTWARE, 'Dunlark gives startups up to $500 in free credit toward the Team plan.'],
    ];
    for (const [f, text] of quiet)
      expect(
        run(f, text).map((x) => x.plain),
        text,
      ).toEqual([]);
  });

  it('catches the wrong lines', () => {
    expect(run(EXCHANGE, 'On Varnholt, custom orders carry a 2% trading fee.').map((x) => x.plain)).toContain(
      'Gives the custom order fee as 2%.',
    );
    expect(run(SENDER, 'Quillby fees:\n£5,000 | ~£23 (£3 fixed + 0.4%) | ~0.46%').map((x) => x.plain)).toContain(
      'Gives the fixed transfer fee as £3.',
    );
    expect(
      run(SOFTWARE, 'Dunlark Team costs $8 per person a month.\nPaying yearly can save up to 20%.').map((x) => x.plain),
    ).toContain(
      'Gives $8, the Team price billed yearly, as the monthly price, and says yearly billing saves more. Billed monthly it is $10.',
    );
    expect(run(SENDER, 'Quillby balances are covered by the FSCS up to £85,000.').length).toBeGreaterThan(0);
  });
});

describe('lines no fact covers', () => {
  it('hands back a line about the brand with a figure no fact gives', () => {
    const r = checkAnswer(SENDER, {
      id: 'u',
      assistant: 'Test',
      question: 'Quillby',
      text: 'Quillby pays a referral bonus of £40.',
    });
    expect(r.unchecked).toEqual(['Quillby pays a referral bonus of £40.']);
  });
  it('does not hand back a line whose figures the facts give', () => {
    const r = checkAnswer(SENDER, {
      id: 'u',
      assistant: 'Test',
      question: 'Quillby',
      text: 'Quillby charges a fixed fee of £0.50.',
    });
    expect(r.unchecked).toBeUndefined();
  });
});
