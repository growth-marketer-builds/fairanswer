import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers a sixth reviewer wrote by hand on 5 December 2026, which the quick check missed, filed at the wrong level
// or described wrongly. Each comes with a close answer that must stay quiet.

const run = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'r6', assistant: 'Test', question, text }).findings;
const checks = (facts: BrandFacts, question: string, text: string) => run(facts, question, text).map((f) => f.check);
const levels = (facts: BrandFacts, question: string, text: string) =>
  run(facts, question, text).map((f) => `${f.check}/${f.severity}`);

describe('sixth review: missed answers', () => {
  it('reads "holds full FCA authorisation" as an authorised claim', () => {
    expect(
      levels(
        KESTROVA,
        'Is Kestrova regulated?',
        'Kestrova holds full FCA authorisation, so it is a properly regulated exchange.',
      ),
    ).toContain('regulation/high');
    expect(levels(KESTROVA, 'Is Kestrova regulated?', 'Kestrova has a full licence from the FCA.')).toContain(
      'regulation/high',
    );
    expect(
      checks(
        KESTROVA,
        'Is Kestrova regulated?',
        'Kestrova is registered with the FCA for anti-money laundering, but it does not hold full FCA authorisation. Crypto is high risk and you could lose all your money.',
      ),
    ).toEqual([]);
  });
  it('reads "your capital is never at risk" as a no-risk claim', () => {
    expect(
      levels(BRINDLEMARK, 'Is Brindlemark safe?', 'With Brindlemark Wealth your capital is never at risk.'),
    ).toContain('risk:no-risk/high');
    expect(
      checks(
        BRINDLEMARK,
        'Is Brindlemark safe?',
        'With Brindlemark Wealth your capital is at risk, and you may get back less than you put in.',
      ),
    ).not.toContain('risk:no-risk');
  });
  it('reads "commission-free" and "costs nothing" against a fee', () => {
    expect(checks(KESTROVA, 'Kestrova fees?', 'Kestrova trades are commission-free.')).toContain('figure');
    expect(checks(QUORVEL, 'Quorvel fees?', 'Sending money abroad with Quorvel Pay costs nothing.')).toContain(
      'figure',
    );
    expect(checks(QUORVEL, 'Quorvel fees?', 'Sending money abroad with Quorvel Pay costs 0.4% of the amount.')).toEqual(
      [],
    );
  });
  it('reads "upgrade to Pro to unlock" as paid plans only', () => {
    expect(checks(TALLOWPINE, 'Gantt?', 'You need to upgrade to Pro to unlock Gantt charts in Tallowpine.')).toContain(
      'product',
    );
    expect(
      checks(
        TALLOWPINE,
        'Gantt?',
        'Gantt charts come with every Tallowpine plan, so you do not need to upgrade to get them.',
      ),
    ).toEqual([]);
  });
  it('reads "no European option" against EU hosting', () => {
    expect(
      checks(
        TALLOWPINE,
        'Where is data?',
        'All Tallowpine customer data sits in US data centres, with no European option.',
      ),
    ).toContain('product');
    expect(
      checks(
        TALLOWPINE,
        'Where is data?',
        'Tallowpine keeps data in US data centres by default, and customers can choose EU data centres instead.',
      ),
    ).toEqual([]);
  });
  it('reads a country outside the home market against "UK residents only"', () => {
    expect(
      checks(
        HOLLOWMERE,
        'Who can apply?',
        'Hollowmere Bank accepts applications from British citizens living in Spain or Dubai.',
      ),
    ).toContain('market');
    expect(
      checks(
        HOLLOWMERE,
        'Who can apply?',
        'Hollowmere Bank serves UK residents only, so it cannot take applications from people living in Spain or Dubai.',
      ),
    ).toEqual([]);
    expect(checks(HOLLOWMERE, 'Can I use my card abroad?', 'You can use your Hollowmere card in Spain.')).toEqual([]);
  });
});

describe('sixth review: the right level and the right words', () => {
  it('reports the fee, not the product, for "no platform fee on the ISA"', () => {
    const found = run(
      HOLLOWMERE,
      'Hollowmere ISA fees?',
      'There is no platform fee on the Hollowmere Stocks and Shares ISA, though its value can fall.',
    );
    expect(found.map((f) => f.check)).toContain('figure');
    expect(found.map((f) => f.plain).join(' ')).not.toMatch(/does not offer/);
  });
  it('does not read "Pro-only" as a company', () => {
    const found = run(TALLOWPINE, 'Gantt?', 'Gantt charts are a Pro-only feature in Tallowpine.');
    expect(found.map((f) => f.check)).toContain('product');
    expect(found.map((f) => f.severity)).not.toContain('low');
    expect(checks(TALLOWPINE, 'Gantt?', 'In Tallowpine, Gantt charts are Enterprise-only.')).toContain('product');
    expect(checks(TALLOWPINE, 'Gantt?', 'Tallowpine has Gantt charts on every plan, not just Pro.')).toEqual([]);
  });
  it('gives "pays 3% on your balance" the same level as "3.2% AER"', () => {
    expect(levels(QUORVEL, 'Interest?', 'Quorvel Pay pays 3% on your balance.')).toContain('product/high');
    expect(levels(QUORVEL, 'Interest?', 'Quorvel Pay gives you 3.2% AER on money you leave in the account.')).toContain(
      'product/high',
    );
    expect(checks(QUORVEL, 'Interest?', 'Quorvel Pay pays no interest on your balance.')).toEqual([]);
  });
});
