import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

// Kinds found in a second set of real assistant answers, checked against real firms' own pages on 5 December 2026.
// Assistants put prices and plan features in tables. The real names and answers stay private; these are fresh
// wordings with made-up brands, of the same kinds. They prove these lines, not every way of saying them.

const fig = (label: string, value: string, words = '', note = '') => ({ label, value, was: '', words, note });
const prod = (name: string, words: string) => ({ name, words, yes: true, every: true, note: '' });
const facts = (name: string, category: string, risky: boolean, more: object) =>
  toFacts({ ...emptyForm(), name, category: category as never, risky, ...more } as never);

const BROKER = facts('Tessaly', 'wealth', true, {
  figures: [
    fig('Core price billed monthly', '£6.99 a month'),
    fig('Core price billed yearly', '£5.49 a month'),
    fig('Prime price billed monthly', '£12.99 a month'),
    fig('Prime price billed yearly', '£10.49 a month'),
    fig('Starter FX fee', '0.95%', 'fx fee'),
    fig('Core FX fee', '0.55%', 'fx fee'),
    fig('Prime FX fee', '0.35%', 'fx fee'),
    fig('Starter interest on uninvested cash', '1.5% AER', 'uninvested cash, interest'),
    fig('Core interest on uninvested cash', '2.75% AER', 'uninvested cash, interest'),
    fig('Prime interest on uninvested cash', '3.75% AER', 'uninvested cash, interest'),
  ],
  products: [prod('Stocks and shares ISA', 'isa, stocks & shares isa'), prod('Pension (SIPP)', 'sipp, pension')],
  regulation: [{ regulator: 'FCA', status: 'authorised', note: '' }],
});
const CHAT = facts('Mellory', 'software', false, {
  figures: [
    fig('Team price billed monthly', '£8 per user/month'),
    fig('Team price billed yearly', '£6.50 per user/month'),
    fig('Scale+ price billed monthly', '£15 per user/month'),
    fig('Scale+ price billed yearly', '£12.50 per user/month'),
  ],
});
const BANK = facts('Orrinford', 'bank', false, {
  figures: [fig('Fixed Saver 3 year rate', '4.9% AER', 'fixed saver, fixed rate')],
  regulation: [{ regulator: 'PRA', status: 'authorised', note: '' }],
  protection: [{ scheme: 'FSCS', covers: true, note: '' }],
});
const run = (f: ReturnType<typeof facts>, text: string) =>
  checkAnswer(f, { id: 'tables', assistant: 'Test', question: f.name, text }).findings.filter(
    (x) => x.check !== 'missing-risk' && x.check !== 'missed-brand',
  );

describe('tables and plan rows in real assistant answers', () => {
  it('stays quiet on right lines', () => {
    const quiet: [ReturnType<typeof facts>, string][] = [
      [
        BROKER,
        'Tessaly plans\nStarter\n0.95% FX fee on foreign trades\nCore\nLower 0.55% FX fee\nPrime\nLowest 0.35% FX fee',
      ],
      [
        BROKER,
        'Tessaly plans:\nFeature | Starter | Core | Prime\nFX fee | 0.95% | 0.55% | 0.35%\nInterest on cash | 1.5% | 2.75% | 3.75%',
      ],
      [
        BROKER,
        'Tessaly plans:\nFeature | Starter | Core | Prime\nMonthly price (annual billing) | £0 | £5.49 | £10.49',
      ],
      [BROKER, 'Buying £1,000 of US shares at Tessaly:\nPlan | FX fee\nStarter | £9.50\nCore | £5.50\nPrime | £3.50'],
      [BROKER, 'Tessaly Prime saves £6 compared with Starter on that trade.'],
      [BROKER, 'Tessaly Prime includes everything in Core plus the lowest FX fee at 0.35%.'],
      [CHAT, 'Mellory pricing:\nPlan | Billed yearly | Billed monthly\nTeam | £6.50 | £8\nScale+ | £12.50 | £15'],
      [CHAT, 'Mellory for a team:\nTeam size | Team | Scale+\n10 users | £65 | £125'],
      [BANK, 'Orrinford fixed savers:\nTerm | Rate\nFixed Saver (1 Year) | 4.2% AER\nFixed Saver (3 Years) | 4.9% AER'],
      [
        BANK,
        'Money in partner pots in the Orrinford app is protected under the partner bank’s own FSCS licence rather than Orrinford’s.',
      ],
    ];
    for (const [f, text] of quiet)
      expect(
        run(f, text).map((x) => x.plain),
        text,
      ).toEqual([]);
  });

  it('catches the wrong lines', () => {
    const wrong: [ReturnType<typeof facts>, string, string][] = [
      [
        BROKER,
        'Tessaly plans:\nFeature | Starter | Core | Prime\nInterest on uninvested cash | 1.5% AER | 3% AER | 4.5% AER',
        'Gives the Core interest on uninvested cash as 3%.',
      ],
      [
        BROKER,
        'Tessaly plans:\nFeature | Starter | Core | Prime\nStocks & Shares ISA | Not included | Included | Included',
        'Says Stocks and shares ISA is not on the Starter plan. It comes with every plan.',
      ],
      [
        BROKER,
        'Tessaly plans:\nFeature | Starter | Core | Prime\nPension (SIPP) | Not included | Not included | Included',
        'Says Pension (SIPP) is not on the Starter plan. It comes with every plan.',
      ],
      [
        CHAT,
        'Mellory pricing:\nPlan | Billed yearly | Billed monthly\nScale+ | £11.80 | £15',
        'Gives the Scale+ price billed yearly as £11.80.',
      ],
    ];
    for (const [f, text, plain] of wrong)
      expect(
        run(f, text).map((x) => x.plain),
        text,
      ).toContain(plain);
  });

  it('quotes the row as written', () => {
    const f = run(
      BROKER,
      'Tessaly plans:\nFeature | Starter | Core | Prime\nInterest on uninvested cash | 1.5% AER | 3% AER | 4.5% AER',
    );
    expect(f[0]!.quote).toBe('Interest on uninvested cash | 1.5% AER | 3% AER | 4.5% AER');
  });
});
