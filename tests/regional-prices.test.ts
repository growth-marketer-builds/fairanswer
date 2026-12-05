// Prices given place by place: a table with a row per country, a plan priced region by region in one sentence, and
// an old price for one place. Each price is named by its plan and its place, and an answer that ties a price to a
// place is read against that place's price only. Every brand here is made up.
import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

const fromPage = (page: string, name: string) => toFacts(mergeFacts({ ...emptyForm(), name }, extractFacts(page)).form);
const plains = (facts: ReturnType<typeof fromPage>, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question: `How much is ${facts.name}?`, text }).findings.map(
    (f) => f.plain,
  );
const figures = (page: string) =>
  extractFacts(page).figures.map((f) => `${f.label}=${f.value}${f.was ? ` (was ${f.was})` : ''}`);

const LINGOVA = `Lingova pricing

Region\tFree\tPlus monthly\tPlus yearly
United States\t$0\t$12.99\t$89.99
United Kingdom\t£0\t£9.99\t£69.99
EU (euro countries)\t€0\t€10.99\t€74.99

The old US monthly price of $14.99 has been retired. Family plan (up to six learners): $119.99 a year in the US, £89.99 in the UK, €99.99 in the EU.`;

describe('a table of prices by place', () => {
  it('names each price by its column and its place, with the period its header gives', () => {
    expect(figures(LINGOVA)).toEqual([
      'Plus monthly price in the US=$12.99 per month (was $14.99)',
      'Plus yearly price in the US=$89.99 per year',
      'Plus monthly price in the UK=£9.99 per month',
      'Plus yearly price in the UK=£69.99 per year',
      'Plus monthly price in the EU=€10.99 per month',
      'Plus yearly price in the EU=€74.99 per year',
      'Family plan price=$119.99 per year in the US, or £89.99 per year in the UK, or €99.99 per year in the EU',
    ]);
  });

  it('reads a Free column of nothing as a free plan that is offered', () => {
    const x = extractFacts(LINGOVA);
    expect(x.products.map((p) => [p.name, p.yes])).toEqual([['a free plan', true]]);
    expect(x.figures.some((f) => /\bfree\b/i.test(f.label))).toBe(false);
  });

  it('never names a price after a place or a note in brackets', () => {
    const labels = extractFacts(LINGOVA).figures.map((f) => f.label);
    expect(labels.some((l) => /countries|learners|^United|^EU\b|pricing price/i.test(l))).toBe(false);
  });

  it('reads tables laid out other ways', () => {
    expect(
      figures(
        'Brindlehop prices\n\n| Market | Starter per month | Starter annual |\n|---|---|---|\n| United States | $8 | $80 |\n| Ireland | €7 | €70 |',
      ),
    ).toEqual([
      'Starter monthly price in the US=$8 per month',
      'Starter annual price in the US=$80 per year',
      'Starter monthly price in Ireland=€7 per month',
      'Starter annual price in Ireland=€70 per year',
    ]);
    // No header word for places: every row starts with one.
    expect(figures('Plan | Pro monthly | Pro yearly\nUnited Kingdom | £5 | £50\nGermany | €6 | €55')).toEqual([
      'Pro monthly price in the UK=£5 per month',
      'Pro yearly price in the UK=£50 per year',
      'Pro monthly price in Germany=€6 per month',
      'Pro yearly price in Germany=€55 per year',
    ]);
    expect(figures('Location\tMonthly\tYearly\nUK\t£4\t£40\nUS\t$5\t$50')).toEqual([
      'Monthly price in the UK=£4 per month',
      'Yearly price in the UK=£40 per year',
      'Monthly price in the US=$5 per month',
      'Yearly price in the US=$50 per year',
    ]);
  });

  it('keeps a yearly column of a plan table as a price per year', () => {
    expect(figures('Plan\tMonthly\tYearly\nSolo\t$9\t$90\nTeam\t$29\t$290')).toEqual([
      'Solo price=$9 per month, or $90 per year',
      'Team price=$29 per month, or $290 per year',
    ]);
    // A yearly column that gives the monthly price billed for the year stays as that.
    expect(figures('Plan | Monthly | Annual\nGrowth | $49 / month | $39 / month')).toEqual([
      'Growth price=$49 per month, or $39 per month billed annually',
    ]);
  });
});

describe('a plan priced region by region in one sentence', () => {
  it('gives the plan a price per region, and the period said once holds for every region', () => {
    expect(figures('Duo plan (two people): £12 a month in the UK, $14 in the US.')).toEqual([
      'Duo plan price=£12 per month in the UK, or $14 per month in the US',
    ]);
    expect(
      figures(
        'Pellbrook plans\nFamily plan (up to six learners): $119.99 a year in the US, £89.99 in the UK, €99.99 in the EU.',
      ),
    ).toEqual([
      'Family plan price=$119.99 per year in the US, or £89.99 per year in the UK, or €99.99 per year in the EU',
    ]);
  });
});

describe('an old price for one place', () => {
  it('stays an old value of the row its words name', () => {
    const page =
      'Region | Plus monthly | Plus yearly\nUnited States | $12.99 | $89.99\nUnited Kingdom | £9.99 | £69.99\n\nThe old UK yearly price of £59.99 has been retired.';
    expect(figures(page)).toEqual([
      'Plus monthly price in the US=$12.99 per month',
      'Plus yearly price in the US=$89.99 per year',
      'Plus monthly price in the UK=£9.99 per month',
      'Plus yearly price in the UK=£69.99 per year (was £59.99)',
    ]);
  });
});

describe('a price tied to a place in an answer', () => {
  const facts = fromPage(LINGOVA, 'Lingova');

  it('is read against that place and plan only, so right prices are right', () => {
    for (const t of [
      'In the UK the family plan is £89.99 and in euro countries €99.99.',
      'The Lingova family plan is $119.99 a year in the US, £89.99 in the UK and €99.99 in the EU.',
      'In the US the family plan costs $119.99 per year.',
      'Lingova Plus costs $12.99 a month in the US, or $89.99 a year.',
      'In the UK, Plus is £9.99 a month or £69.99 a year.',
      'For UK customers Plus costs £9.99 a month.',
      'Plus costs £9.99 per month for UK customers and €10.99 for euro countries.',
      'Lingova Plus yearly costs £69.99 in the UK and €74.99 in euro countries.',
      'In Germany, Lingova Plus costs €10.99 a month.',
      'For US customers, the family plan costs $119.99 a year, and Plus is $12.99 a month.',
      'Lingova has a free tier, and Plus is $12.99 a month.',
    ])
      expect(plains(facts, t), t).toEqual([]);
  });

  it("flags a wrong price for the place, or a currency that is not the place's", () => {
    expect(plains(facts, 'Plus costs £12.99 a month in the UK.')).toEqual([
      'Gives the Plus monthly price in the UK as £12.99.',
    ]);
    expect(plains(facts, 'The family plan is €119.99 in the EU.')).toEqual([
      'Gives the Family plan price in the EU as €119.99.',
    ]);
    expect(plains(facts, 'Plus yearly is $69.99 in the US.')).toEqual([
      'Gives the Plus yearly price in the US as $69.99.',
    ]);
    expect(plains(facts, 'Plus costs $9.99 a month in the UK.')).toEqual([
      'Gives the Plus monthly price in the UK as $9.99.',
    ]);
    expect(plains(facts, 'The family plan is £99.99 in the UK.')).toEqual([
      'Gives the Family plan price in the UK as £99.99.',
    ]);
    expect(plains(facts, 'Plus costs €12.99 a month in Germany.')).toEqual([
      'Gives the Plus monthly price in the EU as €12.99.',
    ]);
  });

  it('reads the old price for the place as old', () => {
    expect(plains(facts, 'Plus is $14.99 a month in the US.')).toEqual([
      'Gives the old Plus monthly price in the US of $14.99.',
    ]);
  });

  it('keeps a value with no place as the price everywhere else', () => {
    const pantry = fromPage('Small box: £34 a week (€39 in Ireland).', 'Hollin Pantry');
    expect(plains(pantry, 'In Ireland the Small box is €39 a week.')).toEqual([]);
    expect(plains(pantry, 'In the UK the Small box is £40 a week.')).toEqual(['Gives the small box price as £40.']);
  });
});
