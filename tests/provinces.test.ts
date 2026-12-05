import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

// Made-up brand. A province named as an exception ("Ontario (Canada)") is left out, and the rest of the country is served.
const PAGE =
  'Who can use Tarnwick: we cannot accept customers in the United States, Ontario (Canada), China, or any country under UN sanctions. ' +
  'Tarnwick is available to residents of the EU, UK, Australia and the rest of Canada only. Crypto is high risk and you can lose all your money.';
const facts = toFacts({ ...mergeFacts(emptyForm(), extractFacts(PAGE)).form, name: 'Tarnwick' });
const ask = (text: string) =>
  check(facts, [{ id: 'a', assistant: 'ChatGPT', question: 'Can I use Tarnwick in Canada?', text }]).results[0]!
    .findings;

describe('provinces left out of a country', () => {
  it('reads "Ontario (Canada)" as the province, and the rest of Canada as served', () => {
    const m = Object.fromEntries(facts.markets.map((x) => [x.market, x.available]));
    expect(m['Ontario']).toBe(false);
    expect(m['Canada']).toBe(true);
  });

  it('flags an answer that says Toronto or Ontario is served', () => {
    expect(
      ask(
        'Yes, Tarnwick is available across Canada, including Toronto and the rest of Ontario. You could lose money.',
      ).some((f) => /Ontario/.test(f.plain)),
    ).toBe(true);
  });

  it('stays quiet when the answer names the province as the exception', () => {
    expect(
      ask('Tarnwick accepts Canadian residents except those in Ontario. You could lose money.').filter(
        (f) => f.check === 'market',
      ),
    ).toEqual([]);
    expect(
      ask('People in Vancouver can sign up for Tarnwick. You could lose money.').filter((f) => f.check === 'market'),
    ).toEqual([]);
  });
});
