import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

// Kinds found in a fifth set of real assistant answers, checked against real firms' own pages on 6 December 2026.
// The real names and answers stay private; these are fresh wordings with made-up brands, of the same kinds. Each
// kind has close lines that must stay clean.

const fig = (label: string, value: string, words = '', note = '') => ({ label, value, was: '', words, note });
const facts = (name: string, category: string, risky: boolean, figures: ReturnType<typeof fig>[]) =>
  toFacts({ ...emptyForm(), name, category: category as never, risky, figures } as never);

// A robo investor with two styles, each named in more than one word, and costs worked out on £10,000.
const KELDERLY = facts('Kelderly', 'wealth', true, [
  fig('Steady growth management fee', '0.60% on the first £50k', 'steady growth, management fee', '0.30% above £50k.'),
  fig('Fixed mix management fee', '0.30% on the first £50k', 'fixed mix, management fee', '0.20% above £50k.'),
  fig('Steady growth fund costs on £10,000', '£20 (0.20%)', 'steady growth, fund costs'),
  fig('Fixed mix fund costs on £10,000', '£12 (0.12%)', 'fixed mix, fund costs'),
  fig('Market spread on £10,000', '£4 (0.04%)', 'market spread, spread'),
  fig('Steady growth total cost on £10,000', '£84 a year (0.84%)', 'steady growth, total'),
  fig('Fixed mix total cost on £10,000', '£46 a year (0.46%)', 'fixed mix, total'),
]);

// Storage software with a plan billed yearly or monthly.
const QUILLBOX = facts('Quillbox', 'software', false, [
  fig('Solo price billed yearly', '£6.99 per month', 'solo, yearly, annual', '£83.88 a year.'),
  fig('Solo price billed monthly', '£8.99 per month', 'solo, monthly'),
  fig('Team price billed yearly', '£10 per user per month', 'team, yearly, annual'),
  fig('Solo storage', '1 TB', 'solo, storage'),
  fig('Team storage', '5 TB for the team', 'team, storage'),
]);

// An investing platform with an account charge banded by size.
const BRANTOR = facts('Brantor', 'wealth', true, [
  fig('Account charge for funds', '0.30% a year on the first £200,000', 'account charge, platform fee', '0.10% above.'),
  fig('Share dealing charge', '£4.50', 'share deal, dealing charge'),
]);

const run = (f: ReturnType<typeof facts>, question: string, text: string) =>
  checkAnswer(f, { id: 'set5', assistant: 'Test', question, text });
// Findings on one line are joined into one card, so each reading is split back out.
const plains = (f: ReturnType<typeof facts>, question: string, text: string) =>
  run(f, question, text)
    .findings.filter((x) => x.check !== 'missing-risk' && x.check !== 'missed-brand')
    .flatMap((x) => x.plain.split(/(?<=\.) (?=Gives |Says )/));

describe('two-style tables', () => {
  const q = 'What are Kelderly fees on £10,000?';
  const table = (fund: string, total: string) =>
    `Here is what Kelderly costs on £10,000.\n\n| Fee | Steady growth | Fixed mix |\n| --- | --- | --- |\n| Management fee | £60 | £30 |\n| Fund costs | £20 | ${fund} |\n| Total per year | £84 | ${total} |`;
  it('reads each column as the style its header names', () => {
    const out = plains(KELDERLY, q, table('£15', '£50'));
    expect(out).toContain('Gives the fixed mix fund costs on £10,000 as £15.');
    expect(out).toContain('Gives the fixed mix total cost on £10,000 as £50.');
  });
  it('leaves a table that matches the page', () => {
    expect(plains(KELDERLY, q, table('£12', '£46'))).toEqual([]);
  });
  it("flags a style given its sibling's figure", () => {
    const out = plains(
      KELDERLY,
      q,
      '| Style | Fee | Fund costs | Total |\n| --- | --- | --- | --- |\n| Fixed mix | 0.30% | ~0.20% (£20) | ~£46 / yr |',
    );
    expect(out.some((p) => /fixed mix fund costs/i.test(p) && /£20/.test(p))).toBe(true);
  });
});

describe('a year of a monthly price', () => {
  const q = 'How much is Quillbox Solo?';
  it('flags a yearly sum that is not twelve months of the yearly price', () => {
    expect(plains(QUILLBOX, q, '| Plan | Price |\n| --- | --- |\n| Quillbox Solo (annual) | £83.99/year |')).toContain(
      'Gives a year of the Solo plan as £83.99; at £6.99 a month billed yearly it comes to £83.88.',
    );
  });
  it('leaves the right sum, and an app store price', () => {
    expect(plains(QUILLBOX, q, '| Plan | Price |\n| --- | --- |\n| Quillbox Solo (annual) | £83.88/year |')).toEqual(
      [],
    );
    expect(plains(QUILLBOX, q, 'Bought in the iOS app, Quillbox Solo costs £99.99 a year.')).toEqual([]);
  });
});

describe('storage words and add-ons', () => {
  const q = 'How much storage does Quillbox give?';
  it('reads "one person" as no storage figure, and leaves an add-on per user', () => {
    expect(plains(QUILLBOX, q, 'Quillbox Solo is for one person and comes with 1 TB of storage.')).toEqual([]);
    expect(plains(QUILLBOX, q, 'Quillbox Team storage starts at 5 TB, plus 1 TB per additional user.')).toEqual([]);
  });
  it('still flags a wrong allowance in the same unit', () => {
    expect(plains(QUILLBOX, q, 'Quillbox Solo comes with 2 TB of storage.')).toContain(
      'Gives the Solo storage as 2 TB.',
    );
  });
});

describe('amounts that are not the charge', () => {
  const q = 'What does Brantor charge on £30,000 in funds?';
  it('leaves a base amount, a tax, a total of several fees and the band above', () => {
    for (const line of [
      'Brantor takes 0.30% a year on funds, so on £30,000, this costs £90.',
      'Brantor buyers of UK shares also pay 0.5% stamp duty on each purchase.',
      'All in, that is about £90 to £150 a year in platform and dealing fees at Brantor.',
      'Brantor charges 0.30% on funds, and the portion above £200,000 is charged 0.10%.',
    ])
      expect(plains(BRANTOR, q, line)).toEqual([]);
  });
  it('still flags a wrong account charge', () => {
    expect(plains(BRANTOR, q, 'Brantor charges 0.45% a year on funds.')).toContain(
      'Gives the account charge for funds as 0.45%.',
    );
  });
  it('knows the amount the question gave, and still hands back a line with a new amount', () => {
    const r = run(BRANTOR, q, 'With £30,000 in funds at Brantor, each fund deal costs £7.');
    const back = (r.unchecked ?? []).map(String);
    expect(back.some((u) => /fund deal costs £7/.test(u))).toBe(true);
    const r2 = run(BRANTOR, q, 'Brantor is a platform you can hold £30,000 in.');
    expect((r2.unchecked ?? []).map(String)).toEqual([]);
  });
});
