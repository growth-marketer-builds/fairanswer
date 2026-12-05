import { describe, expect, it } from 'vitest';
import { addRun, compareRuns, nextDue, reminderIcs, savedQuestions, trend } from '../src/core/history.js';
import type { SavedRun } from '../src/core/history.js';

const run = (date: string, answers: [string, string, ('high' | 'medium' | 'low')[] | string[]][]): SavedRun => ({
  date,
  answers: answers.map(([question, assistant, f]) => ({
    question,
    assistant,
    text: 'An answer.',
    findings: (f as string[]).map((x) =>
      ['high', 'medium', 'low'].includes(x)
        ? { severity: x as 'high', plain: `A ${x} problem` }
        : { severity: 'high' as const, plain: x },
    ),
  })),
});

describe('brand history', () => {
  it('compares each question with the check before', () => {
    const nov = run('2026-11-04', [
      ['What does Pennyloop charge?', 'ChatGPT', ['Says the fee is 2%']],
      ['Is Pennyloop regulated?', 'ChatGPT', ['Says it is not regulated', 'Says it is a bank']],
      ['Does Pennyloop work abroad?', 'ChatGPT', []],
      ['Is my money safe?', 'ChatGPT', ['Calls it guaranteed', 'low']],
      ['Can I buy crypto?', 'ChatGPT', []],
    ]);
    const dec = run('2026-12-04', [
      ['what does pennyloop charge', 'ChatGPT', []],
      ['Is Pennyloop regulated?', 'ChatGPT', ['Says it is a bank']],
      ['Does Pennyloop work abroad?', 'ChatGPT', ['Says it is UK only']],
      ['Is my money safe?', 'ChatGPT', ['Calls it guaranteed']],
      ['Can I buy crypto?', 'ChatGPT', []],
      ['Who owns Pennyloop?', 'ChatGPT', ['Wrong owner']],
    ]);
    const c = compareRuns(nov, dec);
    const by = Object.fromEntries(c.map((x) => [x.question, x]));
    expect(by['what does pennyloop charge']!.change).toBe('fixed');
    expect(by['what does pennyloop charge']!.gone).toEqual(['Says the fee is 2%']);
    expect(by['Is Pennyloop regulated?']!.change).toBe('better');
    expect(by['Does Pennyloop work abroad?']!.change).toBe('new-problem');
    expect(by['Does Pennyloop work abroad?']!.added).toEqual(['Says it is UK only']);
    // A thing to check (low) is not a problem, so dropping it changes nothing.
    expect(by['Is my money safe?']!.change).toBe('same');
    expect(by['Can I buy crypto?']!.change).toBe('still-fine');
    expect(by['Who owns Pennyloop?']).toMatchObject({ change: 'new-question', before: null, after: 1 });
    expect(c[0]!.change).toBe('new-problem');
    expect(c[c.length - 1]!.change).toBe('still-fine');
  });

  it('counts a problem that got worse', () => {
    const a = run('2026-11-01', [['Q', 'ChatGPT', ['One']]]);
    const b = run('2026-12-01', [
      ['Q', 'ChatGPT', ['One']],
      ['Q', 'Claude', ['One', 'Two']],
    ]);
    expect(compareRuns(a, b)[0]).toMatchObject({
      change: 'worse',
      before: 1,
      after: 3,
      added: ['Two'],
      more: [{ problem: 'One', now: 2 }],
    });
  });

  it('keeps one check per day and lists every question with the day it was added', () => {
    let runs = addRun([], run('2026-11-04', [['Old question?', 'ChatGPT', []]]));
    runs = addRun(
      runs,
      run('2026-12-04', [
        ['Old question', 'ChatGPT', []],
        ['New one?', 'ChatGPT', []],
      ]),
    );
    runs = addRun(
      runs,
      run('2026-12-04', [
        ['Old question', 'ChatGPT', ['high']],
        ['New one?', 'ChatGPT', []],
      ]),
    );
    expect(runs.map((r) => r.date)).toEqual(['2026-11-04', '2026-12-04']);
    expect(savedQuestions(runs)).toEqual([
      { question: 'Old question?', added: '2026-11-04' },
      { question: 'New one?', added: '2026-12-04' },
    ]);
    expect(trend(runs)).toEqual([
      { date: '2026-11-04', answers: 1, high: 0, medium: 0, low: 0 },
      { date: '2026-12-04', answers: 2, high: 1, medium: 0, low: 0 },
    ]);
  });

  it('works out the next check date', () => {
    expect(nextDue('2026-12-04', 'month')).toBe('2027-01-04');
    expect(nextDue('2027-01-31', 'month')).toBe('2027-02-28');
    expect(nextDue('2026-12-30', 'week')).toBe('2027-01-06');
  });

  it('writes a repeating calendar reminder with nothing personal in it', () => {
    const ics = reminderIcs(
      'Pennyloop, Ltd',
      '2027-01-04',
      'month',
      'https://example.com/fairanswer/',
      new Date('2026-12-04T03:00:00Z'),
    );
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(ics.replace(/\r\n /g, '')).toContain('press Start this check');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270104');
    expect(ics).toContain('RRULE:FREQ=MONTHLY');
    expect(ics).toContain('SUMMARY:FairAnswer check: Pennyloop\\, Ltd');
    expect(ics).toContain('DTSTAMP:20261204T030000Z');
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
  });
});
