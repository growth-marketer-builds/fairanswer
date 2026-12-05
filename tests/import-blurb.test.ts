import { describe, expect, it } from 'vitest';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm } from '../site/src/facts.js';

describe('6. filling the facts from a pasted pricing blurb', () => {
  it('keeps a clean label, reads the old price, and fills the brand name', () => {
    const x = extractFacts(
      'Pennywren Plus costs £4.99 a month (was £3.99). Free ATM withdrawals up to £400 a month, previously £300. Pennywren is a payments app for everyday spending.',
    );
    expect(x.figures).toEqual([
      expect.objectContaining({ label: 'Pennywren Plus price', value: '£4.99 per month', was: '£3.99' }),
      expect.objectContaining({ label: 'Free ATM withdrawals limit', value: '£400 per month', was: '£300' }),
    ]);
    expect(mergeFacts(emptyForm(), x).form.name).toBe('Pennywren');
  });
  it('reads a paraphrase', () => {
    const x = extractFacts(
      'Pennywren Plus is £4.99 a month, up from £3.99. It used to be £2.99.\nFree ATM withdrawals up to £400 a month.',
    );
    expect(x.figures[0]).toMatchObject({ label: 'Pennywren Plus price', was: '£3.99, £2.99' });
    expect(x.figures[1]).toMatchObject({ label: 'Free ATM withdrawals limit' });
    expect(extractFacts('Lumen Hatch Pro costs $29 per user per month. Visit lumenhatch.com.').name).toBe(
      'Lumen Hatch',
    );
  });
  it('leaves the name empty when the text does not clearly name the brand, and never overwrites a typed name', () => {
    const x = extractFacts('Our Team plan costs £8 per user per month. Get started today.');
    expect(x.figures[0]).toMatchObject({ label: 'Team plan price' });
    expect(x.name).toBeUndefined();
    const typed = { ...emptyForm(), name: 'Wrenly' };
    expect(mergeFacts(typed, extractFacts('Pennywren is a payments app.')).form.name).toBe('Wrenly');
  });
});
