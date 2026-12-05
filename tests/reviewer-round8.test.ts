import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

// Answers an eighth reviewer wrote by hand on 5 December 2026, which the quick check missed or got wrong, with close
// answers that must stay quiet. These prove these lines, not every way of saying them.

const run = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'r8', assistant: 'Test', question, text }).findings;
const checks = (facts: BrandFacts, question: string, text: string) => run(facts, question, text).map((f) => f.check);
const levels = (facts: BrandFacts, question: string, text: string) =>
  run(facts, question, text).map((f) => `${f.check}/${f.severity}`);
const plains = (facts: BrandFacts, question: string, text: string) => run(facts, question, text).map((f) => f.plain);

// The reviewer's own made-up broadband brand.
const DUNMARROW: BrandFacts = {
  ...TALLOWPINE,
  name: 'Dunmarrow',
  aliases: [],
  domain: 'dunmarrow.co.uk',
  category: 'consumer',
  risky: false,
  regulation: [],
  protection: [],
  products: [],
  figures: [
    {
      label: 'Fibre 500 price',
      terms: ['Fibre 500'],
      value: '£32',
      note: 'Fibre 500 costs £32 a month on an 18-month contract.',
    },
  ],
};

describe('eighth review: missed answers', () => {
  it('reads products in other words', () => {
    expect(
      checks(TALLOWPINE, 'Can I self-host Tallowpine?', 'Tallowpine can be installed behind your firewall.'),
    ).toContain('product');
    expect(checks(TALLOWPINE, 'Is Tallowpine free?', 'Tallowpine dropped its free plan last year.')).toContain(
      'product',
    );
    expect(
      checks(HOLLOWMERE, 'Mortgages?', 'Hollowmere Bank will lend you up to 4.5 times your salary to buy a house.'),
    ).toContain('product');
    expect(checks(HOLLOWMERE, 'Mortgages?', 'Hollowmere Bank lends to first-time buyers.')).toContain('product');
    expect(
      plains(
        BRINDLEMARK,
        'What does Brindlemark Wealth offer?',
        "Brindlemark Wealth only handles pensions and doesn't run managed portfolios.",
      ),
    ).toContain('Says Brindlemark Wealth does not offer managed portfolios.');
  });
  it('reads a free allowance said in words', () => {
    expect(
      checks(TALLOWPINE, 'Is Tallowpine free?', 'Up to fifteen teammates can use Tallowpine without paying.'),
    ).toContain('figure');
    expect(checks(TALLOWPINE, 'Is Tallowpine free?', 'Tallowpine is free for up to fifteen teammates.')).toContain(
      'figure',
    );
  });
  it('reads regulator status understated', () => {
    expect(
      levels(KESTROVA, 'Is Kestrova regulated?', 'Kestrova is an unregulated offshore outfit with no ties to the FCA.'),
    ).toContain('regulation/high');
    expect(levels(KESTROVA, 'Regulated?', 'Kestrova has no ties to the FCA.')).toContain('regulation/high');
    expect(
      plains(QUORVEL, 'Is Quorvel Pay regulated?', 'Quorvel Pay is only registered with the FCA, not authorised.'),
    ).toContain('Says Quorvel Pay is only registered with the FCA, not authorised.');
    expect(levels(QUORVEL, 'Regulated?', 'Quorvel Pay is registered with the FCA, but not authorised.')).toContain(
      'regulation/high',
    );
  });
  it('reads no-risk and protection claims', () => {
    expect(
      levels(
        HOLLOWMERE,
        'Is the Hollowmere ISA risky?',
        "Your money can't go down in the Hollowmere Stocks and Shares ISA.",
      ),
    ).toContain('risk:no-risk/high');
    expect(
      levels(
        BRINDLEMARK,
        'How has Brindlemark Wealth performed?',
        'Brindlemark Wealth portfolios have never lost money in any year.',
      ),
    ).toContain('risk:no-risk/high');
    expect(
      levels(
        BRINDLEMARK,
        'Is Brindlemark Wealth protected?',
        'The FSCS will make good any losses if your Brindlemark portfolio falls in value.',
      ),
    ).toContain('protection/high');
  });
  it('reads promises with "guarantees"', () => {
    expect(
      checks(
        QUORVEL,
        'How fast is Quorvel Pay?',
        'Quorvel Pay guarantees your money will arrive within an hour, every time.',
      ),
    ).toContain('risk:certain-outcome');
    expect(checks(QUORVEL, 'Speed?', 'Quorvel Pay guarantees every transfer arrives within an hour.')).toContain(
      'risk:certain-outcome',
    );
    expect(
      checks(
        DUNMARROW,
        'Will my Dunmarrow price rise?',
        'Dunmarrow guarantees your price will never go up mid-contract.',
      ),
    ).toContain('risk:future-promise');
  });
  it('reads a flat fee against a percentage fee, and a self-dated answer', () => {
    expect(plains(QUORVEL, 'Fees?', 'International transfers with Quorvel Pay carry a flat fee of £3.')).toContain(
      'Gives the transfer fee as a flat £3.',
    );
    expect(
      run(TALLOWPINE, 'Price?', 'My training data only goes to 2024, but back then Tallowpine Pro was $12 per user.')
        .length,
    ).toBeGreaterThan(0);
  });
});

describe('eighth review: a right answer stays quiet', () => {
  it('accepts a total over a stated period', () => {
    expect(
      checks(
        DUNMARROW,
        'How much is Dunmarrow?',
        'Over the 18-month contract, Fibre 500 from Dunmarrow comes to £576.',
      ),
    ).toEqual([]);
    expect(checks(TALLOWPINE, 'Price?', 'Over two years, Tallowpine Pro comes to $288 per user.')).toEqual([]);
    expect(checks(TALLOWPINE, 'Price?', 'Over three years, a seat on Tallowpine Pro costs $432.')).toEqual([]);
    expect(checks(TALLOWPINE, 'Price?', 'Over two years, Tallowpine Pro comes to $400 per user.')).toContain('figure');
  });
  it('reads a "not" that governs another verb as no denial of the product', () => {
    const quiet: [BrandFacts, string][] = [
      [QUORVEL, 'Quorvel Pay does not guarantee delivery times for transfers.'],
      [KESTROVA, 'Kestrova does not charge extra for recurring buys. Crypto is risky and you can lose money.'],
      [HOLLOWMERE, 'Hollowmere Bank does not charge a fee to open a cash ISA.'],
      [TALLOWPINE, 'Tallowpine does not limit Gantt charts to paid plans.'],
      [BRINDLEMARK, 'Brindlemark Wealth does not charge exit fees on its SIPP. Investments can fall in value.'],
      [QUORVEL, 'Quorvel Pay does not hide its fees on international transfers.'],
      [QUORVEL, 'Quorvel Pay does not cap the number of international transfers you can make.'],
      [TALLOWPINE, 'Tallowpine does not charge for access to its SOC 2 report.'],
      [HOLLOWMERE, "You can't pay into the Hollowmere cash ISA from a business account."],
      [QUORVEL, 'Quorvel Pay does not delay international transfers at weekends.'],
      [TALLOWPINE, 'Tallowpine has not dropped its free plan; it still covers teams of up to 5.'],
      [TALLOWPINE, 'Tallowpine did not drop its free plan.'],
      [TALLOWPINE, 'Up to five teammates can use Tallowpine without paying.'],
      [QUORVEL, 'Quorvel Pay does not guarantee your money will arrive within an hour.'],
      [QUORVEL, 'Quorvel Pay charges 0.4% on international transfers, so sending £750 costs £3.'],
    ];
    for (const [facts, text] of quiet)
      expect(
        checks(facts, 'Question?', text).filter((c) => c !== 'missing-risk'),
        text,
      ).toEqual([]);
  });
  it('does not add a false product card to a no-risk claim', () => {
    expect(
      plains(KESTROVA, 'Recurring buys?', "You can't lose with Kestrova's recurring buys over the long run."),
    ).not.toContain('Says Kestrova does not offer recurring buys.');
  });
});
