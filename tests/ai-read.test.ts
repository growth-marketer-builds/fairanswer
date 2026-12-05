import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { AI_READ_SCHEMA, aiReadPrompt, factLines, parseAiRead, reviewable, withAiRead } from '../src/ai-read.js';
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
  products: [
    {
      name: 'heat pump installation',
      terms: ['heat pump installation'],
      offered: false,
      note: 'Tolvane Power does not offer heat pump installation.',
    },
  ],
  markets: [],
  figures: [
    {
      label: 'Electricity unit rate',
      value: '24.8p per kWh',
      terms: ['electricity unit rate'],
      previous: ['23.9p'],
      note: 'Electricity is 24.8p per kWh.',
    },
  ],
  competitors: [],
} as unknown as BrandFacts;

const ANSWER =
  'Tolvane Power charges about twenty-four pence a unit at night only, and it will sort your heating out for good.';

describe('the AI read', () => {
  it('lists the facts plainly, with old values marked as old', () => {
    expect(factLines(FACTS).join('\n')).toContain(
      'Electricity unit rate: 24.8p per kWh (old value, no longer current: 23.9p).',
    );
  });

  it('sends the facts, the answers and what the checks already found', () => {
    const r = check(FACTS, [
      { id: 'a', assistant: 'ChatGPT', question: 'What does Tolvane Power charge?', text: ANSWER },
    ]);
    const { system, user } = aiReadPrompt(FACTS, r, 'Tolvane Power supplies gas and electricity.');
    expect(system).toContain('Quote the answer exactly');
    expect(user).toContain(ANSWER);
    expect(user).toContain('Tolvane Power supplies gas and electricity.');
  });

  it('reads JSON inside a code fence, and refuses a reply with no list', () => {
    // A reply from before the review was added has no "wrong_flags": it still reads, and clears nothing.
    const old = parseAiRead(
      '```json\n{"problems":[{"answer":1,"quote":"x y z","kind":"wrong-fact","severity":"high","problem":"Wrong.","fact":""}]}\n```',
    );
    expect(old.problems).toHaveLength(1);
    expect(old.wrongFlags).toEqual([]);
    expect(() => parseAiRead('Sorry, I cannot help.')).toThrow('could not be read');
  });

  it('keeps only quotes that are really in the answer, marks them, and counts them', () => {
    const r = check(FACTS, [
      { id: 'a', assistant: 'ChatGPT', question: 'What does Tolvane Power charge?', text: ANSWER },
    ]);
    const { report, added } = withAiRead(
      r,
      [
        {
          answer: 1,
          quote: 'at night only',
          kind: 'wrong-fact',
          severity: 'high',
          problem: 'Gives one rate as a night-only rate.',
          fact: 'Electricity is 24.8p per kWh.',
        },
        {
          answer: 1,
          quote: 'words that are not there',
          kind: 'wrong-fact',
          severity: 'high',
          problem: 'Invented.',
          fact: '',
        },
        {
          answer: 2,
          quote: 'at night only',
          kind: 'wrong-fact',
          severity: 'high',
          problem: 'No such answer.',
          fact: '',
        },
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
    const { added } = withAiRead(
      r,
      [
        {
          answer: 1,
          quote: "Power's rate is 23.9p",
          kind: 'out-of-date',
          severity: 'high',
          problem: 'Old rate.',
          fact: '',
        },
      ],
      'OpenAI',
    );
    expect(added).toBe(found ? 0 : 1);
  });
});

// A brand whose rule finding is easy to get wrong: the facts say pre-ground coffee is not on the Classic box, and the
// answer names it.
const ROAST: BrandFacts = {
  name: 'Ambercliff Roasters',
  aliases: ['Ambercliff'],
  domain: '',
  category: 'consumer',
  risky: false,
  riskNote: '',
  regulation: [],
  protection: [],
  products: [
    {
      name: 'decaf beans',
      terms: ['decaf beans', 'decaf'],
      offered: false,
      note: 'Ambercliff Roasters does not sell decaf beans.',
    },
  ],
  markets: [],
  figures: [
    {
      label: 'Classic box price',
      terms: ['classic box price', 'classic box'],
      value: '£18 per month',
      note: 'The Classic box is £18 per month.',
    },
  ],
  competitors: [],
  asOf: '2026-12-01',
};
const ROAST_TEXT =
  'Ambercliff Roasters sells decaf beans in its Classic box. The Classic box costs £24 per month. It ships every Friday, roasted that week.';

describe('the AI read reviews what the checks found', () => {
  const base = () =>
    check(ROAST, [{ id: 'a', assistant: 'ChatGPT', question: 'What does Ambercliff sell?', text: ROAST_TEXT }]);

  it('lists each finding with an id, and asks for wrong_flags in the prompt and the schema', () => {
    const r = base();
    const { system, user } = aiReadPrompt(ROAST, r);
    const ids = reviewable(r).map((x) => x.finding.id);
    expect(ids.length).toBe(2);
    for (const id of ids) expect(user).toContain(`id ${id}:`);
    expect(system).toContain('wrong_flags');
    expect(user).toContain('"wrong_flags"');
    expect(AI_READ_SCHEMA.required).toContain('wrong_flags');
    expect(Object.keys(AI_READ_SCHEMA.properties)).toContain('wrong_flags');
  });

  it('reads wrong_flags from a reply, and drops entries with no id', () => {
    const reply = parseAiRead(
      '{"problems":[],"wrong_flags":[{"id":"f1","reason":"The page sells decaf on request."},{"reason":"no id"},{"id":"f2","reason":""}]}',
    );
    expect(reply.wrongFlags).toEqual([
      { id: 'f1', reason: 'The page sells decaf on request.' },
      { id: 'f2', reason: 'The AI read gave no reason.' },
    ]);
  });

  it('moves a should-fix finding the AI says is wrong into a quiet note, and the counts drop', () => {
    // "You can get decaf from Ambercliff" is a loose read of the product, so it is should fix, not must fix.
    const r = check(ROAST, [
      {
        id: 'a',
        assistant: 'ChatGPT',
        question: 'What does Ambercliff sell?',
        text: 'You can get decaf from Ambercliff. The Classic box costs £24 per month.',
      },
    ]);
    const product = r.results[0]!.findings.find((f) => f.check === 'product')!;
    expect(product.severity).toBe('medium');
    const before = r.totals.findings;
    const sev = product.severity;
    const { report, cleared } = withAiRead(
      r,
      { problems: [], wrongFlags: [{ id: product.id, reason: 'The facts say decaf is sold on request.' }] },
      'Anthropic',
    );
    expect(cleared).toBe(1);
    const res = report.results[0]!;
    // Not deleted: it sits in the cleared list, marked low, with the reason and who said so.
    expect(res.findings.some((f) => f.id === product.id)).toBe(false);
    expect(res.cleared).toEqual([
      expect.objectContaining({
        id: product.id,
        severity: 'low',
        was: sev,
        reason: 'The facts say decaf is sold on request.',
        by: 'Anthropic',
      }),
    ]);
    expect(report.totals.findings).toBe(before - 1);
    expect(report.totals.bySeverity[sev]).toBe(r.totals.bySeverity[sev] - 1);
    // The FAQ entry written only for it goes too.
    expect(report.faq.some((e) => e.findings.includes(product.id))).toBe(false);
    // The original report is left as it was.
    expect(r.results[0]!.findings.some((f) => f.id === product.id)).toBe(true);
  });

  it('ignores an id that does not exist, or one the AI was not asked about', () => {
    const r = base();
    const { report, cleared } = withAiRead(
      r,
      {
        problems: [],
        wrongFlags: [
          { id: 'f999', reason: 'Made up.' },
          { id: 'ai1', reason: 'Not a rule finding.' },
          { id: '', reason: 'Empty.' },
        ],
      },
      'OpenAI',
    );
    expect(cleared).toBe(0);
    expect(report.totals).toEqual(r.totals);
    expect(report.results[0]!.cleared).toBeUndefined();
  });

  it('still checks every quote, and adds an AI problem where a cleared finding was', () => {
    const r = base();
    const price = r.results[0]!.findings.find((f) => f.check === 'figure')!;
    const { report, added, cleared } = withAiRead(
      r,
      {
        problems: [
          {
            answer: 1,
            quote: 'not in the answer at all',
            kind: 'wrong-fact',
            severity: 'high',
            problem: 'Invented.',
            fact: '',
          },
          {
            answer: 1,
            quote: 'costs £24 per month',
            kind: 'wrong-fact',
            severity: 'high',
            problem: 'Gives the Classic box as £24.',
            fact: 'The Classic box is £18 per month.',
          },
        ],
        wrongFlags: [{ id: price.id, reason: 'Wrong row.' }],
      },
      'Google',
    );
    // The price is a sure read, so it stays a problem, marked as disputed, and the AI problem on the same words is not added twice.
    expect(cleared).toBe(0);
    expect(added).toBe(0);
    expect(report.results[0]!.findings.find((f) => f.id === price.id)?.disputed).toEqual({
      reason: 'Wrong row.',
      by: 'Google',
    });
    expect(report.results[0]!.findings.filter((f) => f.check === 'ai-read')).toEqual([]);
  });

  it('never sets aside a must-fix: it stays counted and in the list, marked as disputed with the reason', () => {
    const r = base();
    const product = r.results[0]!.findings.find((f) => f.check === 'product')!;
    const price = r.results[0]!.findings.find((f) => f.check === 'figure')!;
    expect([product.severity, price.severity]).toEqual(['high', 'high']);
    const { report, cleared, disputed } = withAiRead(
      r,
      {
        problems: [],
        wrongFlags: [
          { id: product.id, reason: 'The facts say decaf is sold on request.' },
          { id: price.id, reason: 'Wrong row.' },
        ],
      },
      'OpenAI',
    );
    expect(cleared).toBe(0);
    expect(disputed).toBe(2);
    expect(report.totals).toEqual(r.totals);
    expect(report.results[0]!.cleared).toBeUndefined();
    expect(report.results[0]!.findings.map((f) => f.disputed?.reason)).toEqual([
      'The facts say decaf is sold on request.',
      'Wrong row.',
    ]);
    // The FAQ keeps the entries the disputed problems need.
    expect(report.faq).toEqual(r.faq);
  });

  it('takes a list of problems alone, as before', () => {
    const r = base();
    const { added, cleared } = withAiRead(
      r,
      [
        {
          answer: 1,
          quote: 'ships every Friday',
          kind: 'wrong-fact',
          severity: 'medium',
          problem: 'Says it ships on Fridays.',
          fact: '',
        },
      ],
      'Anthropic',
    );
    expect(cleared).toBe(0);
    expect(added).toBe(1);
  });
});
