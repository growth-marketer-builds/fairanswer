import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';

// Wordings a final review found passing silently on the example exchange: a place by its nickname, a
// register entry denied with "is not on", and a fee said to be zero.
const facts = JSON.parse(readFileSync(new URL('../examples/facts.json', import.meta.url), 'utf8'));
const plain = (text: string) =>
  checkAnswer(facts, { id: 'w', assistant: 'Test', question: 'Kestrova', text })
    .findings.filter((x) => x.check !== 'missing-risk')
    .map((x) => x.plain);

describe('fresh wordings on the example exchange', () => {
  it('catches them', () => {
    expect(plain('Kestrova launched in the States last year.')).toContain('Says Kestrova serves the US.');
    expect(plain('Kestrova is now open to customers Stateside.')).toContain('Says Kestrova serves the US.');
    expect(plain('Kestrova is not on the FCA register.')).toContain('Says Kestrova is not registered with the FCA.');
    expect(plain("Kestrova's trading fee is zero.")).toContain('Says there is no trading fee.');
  });
  it('stays quiet on right lines', () => {
    for (const t of [
      'Kestrova is not available in the States.',
      'Kestrova is on the FCA register for anti-money laundering only.',
      'Kestrova charges half a percent on each trade.',
    ])
      expect(plain(t), t).toEqual([]);
  });
});
