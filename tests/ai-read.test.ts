import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { aiReadPrompt, factLines, parseAiRead, withAiRead } from '../src/ai-read.js';
import type { BrandFacts } from '../src/core/types.js';

const FACTS: BrandFacts = {
  name: 'Tolvane Power',
  aliases: [],
  domain: '',
  category: 'other',
  risky: false,
  riskNote: '',
  regulation: [],
  protection: [],
  products: [{ name: 'heat pump installation', terms: ['heat pump installation'], offered: false, note: 'Tolvane Power does not offer heat pump installation.' }],
  markets: [],
  figures: [{ label: 'Electricity unit rate', value: '24.8p per kWh', terms: ['electricity unit rate'], previous: ['23.9p'], note: 'Electricity is 24.8p per kWh.' }],
  competitors: [],
} as unknown as BrandFacts;

const ANSWER = 'Tolvane Power charges about twenty-four pence a unit at night only, and it will sort your heating out for good.';

describe('the AI read', () => {
  it('lists the facts plainly, with old values marked as old', () => {
    expect(factLines(FACTS).join('\n')).toContain('Electricity unit rate: 24.8p per kWh (old value, no longer current: 23.9p).');
  });

  it('sends the facts, the answers and what the checks already found', () => {
    const r = check(FACTS, [{ id: 'a', assistant: 'ChatGPT', question: 'What does Tolvane Power charge?', text: ANSWER }]);
    const { system, user } = aiReadPrompt(FACTS, r, 'Tolvane Power supplies gas and electricity.');
    expect(system).toContain('Quote the answer exactly');
    expect(user).toContain(ANSWER);
    expect(user).toContain('Tolvane Power supplies gas and electricity.');
  });

  it('reads JSON inside a code fence, and refuses a reply with no list', () => {
    expect(parseAiRead('```json\n{"problems":[{"answer":1,"quote":"x y z","kind":"wrong-fact","severity":"high","problem":"Wrong.","fact":""}]}\n```')).toHaveLength(1);
    expect(() => parseAiRead('Sorry, I cannot help.')).toThrow('could not be read');
  });

  it('keeps only quotes that are really in the answer, marks them, and counts them', () => {
    const r = check(FACTS, [{ id: 'a', assistant: 'ChatGPT', question: 'What does Tolvane Power charge?', text: ANSWER }]);
    const { report, added } = withAiRead(
      r,
      [
        { answer: 1, quote: 'at night only', kind: 'wrong-fact', severity: 'high', problem: 'Gives one rate as a night-only rate.', fact: 'Electricity is 24.8p per kWh.' },
        { answer: 1, quote: 'words that are not there', kind: 'wrong-fact', severity: 'high', problem: 'Invented.', fact: '' },
        { answer: 2, quote: 'at night only', kind: 'wrong-fact', severity: 'high', problem: 'No such answer.', fact: '' },
      ],
      'Anthropic',
    );
    expect(added).toBe(1);
    const f = report.results[0]!.findings.find((x) => x.check === 'ai-read')!;
    expect(ANSWER.slice(f.start, f.end)).toBe('at night only');
    expect(report.totals.findings).toBe(r.totals.findings + 1);
  });

  it('matches a quote with different quote marks and spaces, and never doubles a problem the checks found', () => {
    const text = 'Tolvane Power’s  rate is 23.9p per kWh.';
    const r = check(FACTS, [{ id: 'a', assistant: 'ChatGPT', question: 'What is the Tolvane Power rate?', text }]);
    const found = r.results[0]!.findings.length;
    const { added } = withAiRead(r, [{ answer: 1, quote: "Power's rate is 23.9p", kind: 'out-of-date', severity: 'high', problem: 'Old rate.', fact: '' }], 'OpenAI');
    expect(added).toBe(found ? 0 : 1);
  });
});
