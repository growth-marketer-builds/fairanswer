import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { brandName, extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

// Made-up brands. A table priced by place, a title that names what the plans are for, and a scheme line for an
// investment firm, from the last review before launch.
const TABLE = `| Plan | UK | Ireland | US |
|---|---|---|---|
| Lite 10GB | £8 a month | €10 a month | $11 a month |
| Max 100GB | £18 a month | €21 a month | $24 a month |
All plans are on a 24-month contract.
We do not offer home broadband.`;

describe('the brand name from a page title', () => {
  it('reads the name before what the plans are for', () => {
    expect(
      brandName(`Osterley Mobile SIM plans\n${TABLE}\nAvailable in the United Kingdom, Ireland and the United States.`),
    ).toBe('Osterley Mobile');
    expect(
      brandName(
        'Pennywren Audio speaker plans\nSolo: $9.99 a month\nAvailable in the United States, the United Kingdom and the European Union.',
      ),
    ).toBe('Pennywren Audio');
  });
  it('never takes a place as the brand', () => {
    expect(brandName('Plans\nLite: £8 a month. Available in the United Kingdom and the United States.')).not.toBe(
      'United States',
    );
    expect(brandName('Plans\nLite: £8 a month. Available in the United Kingdom and the United States.')).not.toBe(
      'United Kingdom',
    );
  });
});

describe('a table of prices by place', () => {
  const facts = toFacts({
    ...mergeFacts(emptyForm(), extractFacts(`Osterley Mobile SIM plans\n${TABLE}`)).form,
    name: 'Osterley Mobile',
  });
  it('names each column as the price in that place', () => {
    const labels = facts.figures.map((f) => f.label);
    expect(labels).toContain('Max 100GB price in the US');
    expect(labels).toContain('Lite 10GB price in Ireland');
    expect(labels.some((l) => /\b(?:us|uk|ireland)$/.test(l))).toBe(false);
  });
  it('says the place in plain words when an answer gets it wrong', () => {
    const r = check(facts, [
      {
        id: 'a',
        assistant: 'Copilot',
        question: 'How much is Osterley Mobile Max in the US?',
        text: "Osterley Mobile's Max 100GB plan costs $18 a month in the US.",
      },
    ]);
    const f = r.results[0]!.findings.find((x) => x.check === 'figure');
    expect(f?.plain).toBe('Gives the Max 100GB price in the US as $18.');
    expect(f?.fact).toBe('The Osterley Mobile Max 100GB price in the US is $24 per month.');
  });
});

describe('a scheme line for an investment firm', () => {
  it('says eligible investments when the page does', () => {
    const page =
      'Tidewell Invest is an investment platform. Platform fee: 0.45% per year. Eligible investments are protected by the FSCS up to £85,000 if Tidewell Invest fails. Capital at risk.';
    const facts = toFacts({ ...mergeFacts(emptyForm(), extractFacts(page)).form, name: 'Tidewell Invest' });
    const r = check(facts, [
      {
        id: 'a',
        assistant: 'ChatGPT',
        question: 'Is my money protected with Tidewell Invest?',
        text: 'If your investments fall in value, the FSCS will cover your losses up to £85,000.',
      },
    ]);
    const f = r.results[0]!.findings.find((x) => x.plain === 'Says the FSCS covers investment losses.');
    expect(f?.fact).toBe(
      'The FSCS protects eligible investments held with Tidewell Invest if the firm fails, up to £85,000, but it does not cover investment losses.',
    );
  });
});
