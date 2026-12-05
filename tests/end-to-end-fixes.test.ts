// Fixes from an end-to-end run of the page as a first-time user. Every brand here is made up.
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import { compareRuns } from '../src/core/history.js';
import type { SavedRun } from '../src/core/history.js';
import { methodLines, methodOf } from '../src/core/method.js';
import { splitReply } from '../src/core/split.js';
import { extractFacts } from '../site/src/extract.js';
import { emptyForm, suggestQuestions, toFacts } from '../site/src/facts.js';
import type { FactForm } from '../site/src/facts.js';

const brand = (o: Partial<FactForm>) => toFacts({ ...emptyForm(), ...o });

const PAGE = `PRO   $15 per user / month billed annually ($19 billed monthly)   was $12
14-day free trial, no credit card required.
No phone support. Email support 24/7.
30-day money-back guarantee. Uptime 99.9% SLA.`;

describe('page import', () => {
  const x = extractFacts(PAGE);
  const figs = x.figures.map((f) => `${f.label}=${f.value}`);
  it('keeps the monthly-billing price in the same row, and names the plan in normal capitals', () => {
    expect(figs).toContain(
      'Pro price=$15 per user per month billed annually, or $19 per user per month billed monthly',
    );
  });
  it('accepts either price in an answer', () => {
    const facts = toFacts({ ...emptyForm(), name: 'Loomwell', category: 'software', figures: x.figures });
    for (const text of [
      'Loomwell Pro is $19 per user per month when billed monthly.',
      'Loomwell Pro costs $15 per user per month billed annually.',
    ]) {
      expect(
        checkAnswer(facts, {
          id: 'a',
          assistant: 'T',
          question: 'How much does Loomwell Pro cost?',
          text,
        }).findings.filter((f) => f.check === 'figure'),
      ).toEqual([]);
    }
    expect(
      checkAnswer(facts, {
        id: 'a',
        assistant: 'T',
        question: 'How much does Loomwell Pro cost?',
        text: 'Loomwell Pro costs $25 per user per month.',
      }).findings.filter((f) => f.check === 'figure').length,
    ).toBe(1);
  });
  it('reads an uptime promise and a money-back guarantee, and never calls uptime a fee', () => {
    expect(figs).toContain('Uptime guarantee=99.9%');
    expect(figs).toContain('Money-back guarantee=30 days');
    expect(figs.some((f) => /uptime fee/i.test(f))).toBe(false);
  });
  it('reads "No phone support." as something not offered, and not "No credit card required"', () => {
    expect(x.products.filter((p) => !p.yes).map((p) => p.name)).toEqual(['phone support']);
  });
});

describe('split reply', () => {
  it('drops bold markers and the repeated question from each answer', () => {
    const qs = ['Is Loomwell available in the UK?', 'How much does Loomwell Pro cost?'];
    expect(
      splitReply(
        '**1. Is Loomwell available in the UK?** Yes, it is **available** there.\n\n2.\n**How much does Loomwell Pro cost?**\n$15 a month.',
        qs,
      ),
    ).toEqual(['Yes, it is available there.', '$15 a month.']);
  });
});

describe('suggested questions', () => {
  const facts = brand({
    name: 'Loomwell',
    category: 'software',
    products: [{ name: 'project planning', words: '', yes: true, note: '' }],
    figures: [
      { label: 'Pro price', value: '$15 per user per month', was: '', words: '', note: '' },
      { label: 'Free trial', value: '14 days', was: '', words: '', note: '' },
    ],
    markets: [
      { name: 'UK', words: '', yes: true, note: '' },
      { name: 'China', words: '', yes: false, note: '' },
    ],
  });
  const qs = suggestQuestions(facts);
  it('asks the way a customer would', () => {
    expect(qs).toContain('How much does Loomwell Pro cost?');
    expect(qs).toContain('How long is the free trial at Loomwell?');
    expect(qs).toContain('Is Loomwell available in China?');
  });
  it('adds one question that does not name the brand', () => {
    expect(qs).toContain('What software do you recommend for project planning?');
  });
});

describe('results', () => {
  const facts = brand({
    name: 'Kestrova',
    category: 'crypto-exchange',
    markets: [
      { name: 'UK', words: '', yes: true, note: '' },
      { name: 'US', words: '', yes: true, note: '' },
      { name: 'Japan', words: '', yes: false, note: '' },
    ],
  });
  it('flags "a safe, FCA authorised exchange"', () => {
    const f = checkAnswer(facts, {
      id: 'a',
      assistant: 'T',
      question: 'Is Kestrova safe?',
      text: 'Kestrova is a safe, FCA authorised exchange.',
    }).findings;
    expect(f.some((x) => x.check.startsWith('safe-or-guaranteed') || /safe/i.test(x.plain))).toBe(true);
  });
  it('writes one availability sentence each way in the FAQ', () => {
    const r = check(facts, [
      { id: 'a', assistant: 'T', question: 'Where can I use Kestrova?', text: 'Kestrova is available in Japan.' },
    ]);
    const where = r.faq.find((e) => e.question === 'Where is Kestrova available?');
    expect(where?.answer).toBe('Kestrova is available in the UK and the US. Kestrova is not available in Japan.');
  });
  it('says which assistants answered without a stray comma, and the date in words', () => {
    const r = check(facts, [
      { id: 'a', assistant: 'Claude', question: 'Is Kestrova safe?', text: 'Kestrova is an exchange.' },
      { id: 'b', assistant: 'ChatGPT', question: 'Is Kestrova safe?', text: 'Kestrova is an exchange.' },
    ]);
    const line = methodLines(methodOf(r), 'Kestrova')[0]!;
    expect(line).toMatch(/from Claude and ChatGPT\. Facts as of \d{1,2} [A-Z][a-z]+ \d{4}\.$/);
  });
});

describe('compare with last time', () => {
  it('lists a mistake two assistants made once, and says how many answers there were', () => {
    const run = (date: string, problems: string[][]): SavedRun =>
      ({
        date,
        answers: problems.map((p, i) => ({
          assistant: `A${i}`,
          question: 'How much is Loomwell Pro?',
          findings: p.map((plain) => ({ plain, severity: 'high' })),
        })),
      }) as unknown as SavedRun;
    const [c] = compareRuns(
      run('2026-11-04', [
        ['Old price', 'Wrong trial'],
        ['Old price', 'Wrong trial'],
      ]),
      run('2026-12-04', [[], []]),
    );
    expect(c).toMatchObject({ change: 'fixed', before: 4, after: 0, gone: ['Old price', 'Wrong trial'], answers: 2 });
  });
  it('says a mistake fewer answers make is still there, not gone', () => {
    const run = (date: string, problems: string[][]): SavedRun =>
      ({
        date,
        answers: problems.map((p, i) => ({
          assistant: `A${i}`,
          question: 'Can I use Loomwell in China?',
          findings: p.map((plain) => ({ plain, severity: 'high' })),
        })),
      }) as unknown as SavedRun;
    const [c] = compareRuns(
      run('2026-11-04', [['Says Loomwell serves China.'], ['Says Loomwell serves China.']]),
      run('2026-12-04', [['Says Loomwell serves China.'], []]),
    );
    expect(c).toMatchObject({
      change: 'better',
      gone: [],
      fewer: [{ problem: 'Says Loomwell serves China.', now: 1 }],
    });
    const [w] = compareRuns(
      run('2026-11-04', [['Says Loomwell serves China.']]),
      run('2026-12-04', [['Says Loomwell serves China.'], ['Says Loomwell serves China.']]),
    );
    expect(w).toMatchObject({ change: 'worse', added: [], more: [{ problem: 'Says Loomwell serves China.', now: 2 }] });
  });
});

describe('Word report on a second check', () => {
  it('carries what changed since the last check', async () => {
    const { reportDocument } = await import('../src/export/report.js');
    const { Packer } = await import('docx');
    const JSZip = (await import('jszip')).default;
    const facts = brand({ name: 'Loomwell', category: 'software' });
    const r = check(facts, [
      { id: 'a', assistant: 'T', question: 'Does Loomwell offer phone support?', text: 'Loomwell is a planning app.' },
    ]);
    const doc = reportDocument(r, {
      date: '2026-11-04',
      changes: [
        {
          question: 'Does Loomwell offer phone support?',
          change: 'fixed',
          before: 1,
          after: 0,
          added: [],
          gone: ['Says Loomwell offers phone support.'],
          answers: 1,
          fewer: [],
          more: [],
        },
      ],
    });
    const xml = await (await JSZip.loadAsync(await Packer.toBuffer(doc))).file('word/document.xml')!.async('string');
    expect(xml).toContain('Since the last check on 4 November 2026');
    expect(xml).toContain('Gone: Says Loomwell offers phone support.');
    expect(xml).toContain('1 fixed.');
  });
});
