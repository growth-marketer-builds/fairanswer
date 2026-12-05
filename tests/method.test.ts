import { describe, expect, it } from 'vitest';
import { methodLines, methodOf, namesBrand } from '../src/core/method.js';
import type { Report } from '../src/core/types.js';

const res = (question: string, assistant: string, mentioned: boolean) =>
  ({
    answer: { id: question + assistant, assistant, question, text: '' },
    findings: [],
    mentioned,
    competitorsNamed: [],
    citations: [],
    citesBrand: false,
  }) as unknown as Report['results'][number];

const report = {
  brand: { name: 'Kestrel', aliases: ['Kestrel Money'], asOf: '2026-12-01' },
  results: [
    res('Is Kestrel safe?', 'ChatGPT', true),
    res('Best savings app in the UK?', 'ChatGPT', true),
    res('best savings app in the UK', 'Claude', false),
    res('Best savings app in the UK?', 'Perplexity', false),
  ],
} as unknown as Report;

describe('how a check was done', () => {
  it('counts questions that name the brand apart from the fair test', () => {
    const m = methodOf(report);
    expect(m.named.answers).toBe(1);
    expect(m.open).toEqual({ answers: 3, mentioned: 1 });
    expect(m.assistants).toEqual(['ChatGPT', 'Claude', 'Perplexity']);
  });
  it('shows the spread of a question asked more than once', () => {
    const m = methodOf(report);
    expect(m.questions).toBe(2);
    expect(m.spread).toEqual([{ question: 'Best savings app in the UK?', answers: 3, mentioned: 1 }]);
    expect(methodLines(m, 'Kestrel').join(' ')).toContain('asked 3 times and named Kestrel in 1 of them');
  });
  it('matches the name as a word, so a longer word does not count', () => {
    expect(namesBrand('Is kestrel money any good?', ['Kestrel'])).toBe(true);
    expect(namesBrand('Kestrels and other birds', ['Kestrel'])).toBe(false);
  });
});
