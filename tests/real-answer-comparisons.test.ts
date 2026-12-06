import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

// Kinds found in a fourth set of real assistant answers, checked against real firms' own pages on 6 December 2026.
// Assistants compared platforms in tables, gave yearly sums beside monthly fees, and worked out costs on a balance.
// The real names and answers stay private; these are fresh wordings with made-up brands, of the same kinds. They
// prove these lines, not every way of saying them.

const fig = (label: string, value: string, words = '', note = '') => ({ label, value, was: '', words, note });
const facts = (name: string, category: string, risky: boolean, rivals: string, more: object) =>
  toFacts({ ...emptyForm(), name, category: category as never, risky, rivals, ...more } as never);

const FUNDS = facts('Brackenvale', 'wealth', true, 'Corrigan, Loxley Invest', {
  figures: [
    fig(
      'Account charge for funds up to £250,000',
      '0.35% a year',
      'account charge, platform fee, annual charge, funds',
    ),
    fig(
      'Account charge for shares',
      '0.35% a year',
      'account charge, platform fee, annual charge, shares, etfs',
      'Capped at £12.50 a month.',
    ),
    fig('Account charge cap for shares', '£12.50 a month', 'cap, capped'),
    fig(
      'One-off fund dealing charge',
      '£1.95',
      'fund trade, fund deal, funds online, dealing charge',
      'Per online trade.',
    ),
    fig('Share dealing charge', '£6.95', 'share trade, share deal, shares online, dealing charge', 'Per online deal.'),
    fig('ISA allowance', '£20,000 each tax year', 'isa allowance, allowance'),
  ],
  regulation: [{ regulator: 'FCA', status: 'authorised', note: '' }],
});
const INDEX = facts('Corrigan', 'wealth', true, 'Brackenvale, Loxley Invest', {
  figures: [
    fig(
      'Account fee under £32,000',
      '£4 a month',
      'account fee, platform fee',
      '£48 a year. From £32,000 it is 0.15% a year.',
    ),
    fig('Account fee from £32,000', '0.15% a year', 'account fee, platform fee', 'At most £375 a year.'),
    fig('Account fee cap', '£375 a year', 'max, cap, capped'),
    fig('Quote and deal service', '£7.50 per trade', 'quote and deal, live'),
  ],
});
const DESIGN = facts('Pallowe', 'software', false, 'Draftly, Inkmark', {
  figures: [
    fig('Pro price billed monthly', '£13 a month', 'pro', 'For one person.'),
    fig('Pro price billed yearly', '£100 a year', 'pro', 'For one person.'),
    fig('Business price billed monthly', '£18 a month', 'business', 'Per person.'),
    fig('Business price billed yearly', '£180 a year', 'business', 'Per person.'),
    fig('Free Brand Kits', '1', 'brand kit'),
    fig('Pro Brand Kits', '5', 'brand kit'),
    fig('Business Brand Kits', '100', 'brand kit'),
  ],
});
type F = ReturnType<typeof facts>;
const run = (f: F, text: string) =>
  checkAnswer(f, { id: 'compare', assistant: 'Test', question: f.name, text })
    .findings.filter((x) => x.check !== 'missing-risk' && x.check !== 'missed-brand')
    .map((x) => x.plain);

describe('comparison tables and worked costs in real assistant answers', () => {
  it('stays quiet on right lines', () => {
    const quiet: [F, string][] = [
      // A rival's row in a comparison table is about the rival, not the brand.
      [
        INDEX,
        'How Corrigan compares:\n| Platform | Account fee | Dealing fees |\n|---|---|---|\n| Corrigan | £4 a month under £32,000 | £0 for funds |\n| Loxley Invest | 0.25% (max £3.50 a month) | £5 per trade |',
      ],
      // A monthly fee with its yearly sum, and a balance that is not a fee.
      [INDEX, 'On a £20,000 Corrigan ISA you pay the £4 a month account fee (£48 a year).'],
      [INDEX, 'Corrigan account fee on £20,000: £4 per month, so about £48 per year in total.'],
      // A rate with the sum it comes to, in brackets.
      [INDEX, 'At £40,000 the Corrigan account fee is 0.15% a year (£60).'],
      // A numbered plan heading, a Free column and a range around the right price.
      [DESIGN, '1. Pallowe Pro \u2013 £13/month\nIncludes: 5 Brand Kits and premium templates.'],
      [DESIGN, '| Feature | Free | Pro | Business |\n|---|---|---|---|\n| Brand Kits | 1 | 5 | 100 |'],
      [DESIGN, 'Pallowe Business costs roughly £160\u2013£200 per person per year.'],
      [DESIGN, 'For three people, Pallowe Business comes to £54 a month (3 × £18).'],
      // Totals that add two fees, a threshold and a ratio in a cell are not the price itself.
      [
        FUNDS,
        '| Brackenvale cost | Amount |\n|---|---|\n| Account charge (0.35%) | £105 |\n| Total platform and dealing fees | £125 |',
      ],
      [FUNDS, '| Plan | Share dealing |\n|---|---|\n| Brackenvale | £6.95 (for < £10k a month) |'],
    ];
    for (const [f, text] of quiet) expect(run(f, text), text).toEqual([]);
  });

  it("catches the brand's old charges in another firm's comparison table", () => {
    const text =
      '| Platform | Annual Platform Fee | Dealing Fees |\n|---|---|---|\n| Corrigan | £48 (£4/month) | Free |\n| Brackenvale | £90 (0.45% on funds) | Free (funds) / £11.95 (shares/ETFs) |';
    const said = run(FUNDS, text).join(' ');
    expect(said).toMatch(/0\.45%/);
    expect(said).toContain('Gives the share dealing charge as £11.95.');
  });

  it('reads a fee and a charge as the same thing', () => {
    expect(run(FUNDS, 'Brackenvale charges a one-off fund dealing fee of £4.95.').join(' ')).toMatch(/£4\.95/);
  });
});
