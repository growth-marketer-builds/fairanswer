// A pasted price line that names the yearly price, then the monthly one in the next sentence, keeps both.
import { describe, expect, it } from 'vitest';
import { extractFacts } from '../site/src/extract.js';

describe('billed yearly, then billed monthly', () => {
  it('keeps both prices in one row', () => {
    const x = extractFacts(
      'Starter: $12 per user per month, billed yearly. $15 billed monthly.\nPro: $24 per user per month.',
    );
    const starter = x.figures.find((f) => f.label === 'Starter price');
    expect(starter?.value).toBe('$12 per user per month billed annually, or $15 per user per month billed monthly');
    expect(x.figures.find((f) => f.label === 'Pro price')?.value).toBe('$24 per user per month');
  });
});
