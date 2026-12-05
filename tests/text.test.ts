import { describe, expect, it } from 'vitest';
import { amounts, clauses, countsOf, hasNegation, sentences, urls } from '../src/core/text.js';

describe('sentences', () => {
  it('splits on full stops and new lines and keeps offsets', () => {
    const text = 'First one. Second one!\n- A list item';
    const s = sentences(text);
    expect(s.map((x) => x.text)).toEqual(['First one.', 'Second one!', '- A list item']);
    for (const x of s) expect(text.slice(x.start, x.end)).toBe(x.text);
  });

  it('does not split inside a number', () => {
    expect(sentences('Fees are 0.5% a trade.').length).toBe(1);
  });
});

describe('clauses', () => {
  it('splits at contrast words but not inside £85,000', () => {
    const [s] = sentences('Cover is £85,000 per person, but Quorvel is not covered.');
    const c = clauses(s!).map((x) => x.text.trim());
    expect(c.some((x) => x.includes('£85,000'))).toBe(true);
    expect(c.length).toBeGreaterThan(1);
  });
});

describe('amounts', () => {
  it('reads money and percentages', () => {
    const a = amounts('£120,000 and 0.45% and $12');
    expect(a.map((x) => [x.value, x.unit])).toEqual([
      [120000, 'money'],
      [0.45, 'percent'],
      [12, 'money'],
    ]);
  });

  it('reads k suffixes', () => {
    expect(amounts('up to £85k')[0]?.value).toBe(85000);
  });
});

describe('negation and links', () => {
  it('spots negation', () => {
    expect(hasNegation('it is not covered')).toBe(true);
    expect(hasNegation('it is covered')).toBe(false);
  });

  it('finds links', () => {
    expect(urls('See tallowpine.com/features or https://example.org/a.')).toContain('https://example.org/a');
  });
});

describe('countsOf', () => {
  it('reads counts in figures and words, with their hedges', () => {
    const c = countsOf('It supports 12 currencies, over forty-five currencies and about 1,000 supported currencies.', [
      'currencies',
      'currency',
    ]);
    expect(c.map((x) => [x.value, x.qualifier])).toEqual([
      [12, 'exact'],
      [45, 'more'],
      [1000, 'about'],
    ]);
  });

  it('ignores numbers that do not count the thing', () => {
    expect(countsOf('Fees are 0.4% and transfers take 2 days in most currencies.', ['currencies', 'currency'])).toEqual(
      [],
    );
  });
});
