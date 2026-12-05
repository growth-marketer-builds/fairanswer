// A brand's saved checks over time: what each question got, and how that changed since the check before.
// Kept small on purpose, so months of checks fit in the browser and in a brand file.
import type { Report, Severity } from './types.js';

export interface SavedFinding {
  severity: Severity;
  plain: string;
}
export interface SavedAnswer {
  question: string;
  assistant: string;
  text: string;
  findings: SavedFinding[];
}
export interface SavedRun {
  /** The day the check ran, as YYYY-MM-DD. */
  date: string;
  answers: SavedAnswer[];
}

export type Change = 'fixed' | 'better' | 'same' | 'worse' | 'new-problem' | 'still-fine' | 'new-question';

export interface QuestionChange {
  question: string;
  change: Change;
  /** Problems (must fix and should fix) last time, or null for a question not asked then. */
  before: number | null;
  after: number;
  /** Problems this time that were not there last time, by their plain wording. */
  added: string[];
  /** Problems last time that are gone now. */
  gone: string[];
  /** How many answers to this question this check holds, one per assistant asked. */
  answers: number;
  /** Problems still there, but in fewer answers than last time, with how many answers still have them. */
  fewer: { problem: string; now: number }[];
  /** Problems there last time too, but now in more answers. */
  more: { problem: string; now: number }[];
}

export const CHANGE_LABELS: Record<Change, string> = {
  fixed: 'Fixed',
  better: 'Better',
  same: 'Still wrong',
  worse: 'Worse',
  'new-problem': 'New problem',
  'still-fine': 'Still fine',
  'new-question': 'New this time',
};

/** Questions match whatever the spacing, case or end punctuation. */
export const questionKey = (q: string) =>
  q
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[?.!\s]+$/, '');

const serious = (f: SavedFinding) => f.severity !== 'low';

export function toRun(report: Report, date: string): SavedRun {
  return {
    date,
    answers: report.results.map((r) => ({
      question: r.answer.question,
      assistant: r.answer.assistant,
      text: r.answer.text,
      findings: r.findings.map((f) => ({ severity: f.severity, plain: f.plain })),
    })),
  };
}

/** Today's check replaces any earlier one from the same day, so checking twice never doubles the history. */
export function addRun(runs: SavedRun[], run: SavedRun): SavedRun[] {
  return [...runs.filter((r) => r.date !== run.date), run].sort((a, b) => a.date.localeCompare(b.date));
}

/** Every question asked in any check, oldest first, with the day it was first asked. */
export function savedQuestions(runs: SavedRun[]): { question: string; added: string }[] {
  const seen = new Map<string, { question: string; added: string }>();
  for (const run of [...runs].sort((a, b) => a.date.localeCompare(b.date)))
    for (const a of run.answers) {
      const k = questionKey(a.question);
      if (k && !seen.has(k)) seen.set(k, { question: a.question.trim(), added: run.date });
    }
  return [...seen.values()];
}

function byQuestion(run: SavedRun) {
  const m = new Map<string, { question: string; problems: string[]; answers: number }>();
  for (const a of run.answers) {
    const k = questionKey(a.question);
    const e = m.get(k) ?? { question: a.question.trim(), problems: [], answers: 0 };
    e.answers++;
    // The same problem from two assistants counts twice: two answers to fix.
    e.problems.push(...a.findings.filter(serious).map((f) => f.plain));
    m.set(k, e);
  }
  return m;
}

const uniq = (xs: string[]) => [...new Set(xs)];

/** How each question in this check compares with the check before. */
export function compareRuns(prev: SavedRun, cur: SavedRun): QuestionChange[] {
  const before = byQuestion(prev);
  const out: QuestionChange[] = [];
  for (const [k, now] of byQuestion(cur)) {
    const was = before.get(k);
    const after = now.problems.length;
    if (!was) {
      out.push({
        question: now.question,
        change: 'new-question',
        before: null,
        after,
        added: uniq(now.problems),
        gone: [],
        answers: now.answers,
        fewer: [],
        more: [],
      });
      continue;
    }
    const left = [...was.problems];
    const added: string[] = [];
    for (const p of now.problems) {
      const i = left.indexOf(p);
      if (i >= 0) left.splice(i, 1);
      else added.push(p);
    }
    const b = was.problems.length;
    const change: Change =
      !b && !after
        ? 'still-fine'
        : !after
          ? 'fixed'
          : !b
            ? 'new-problem'
            : after < b
              ? 'better'
              : after > b
                ? 'worse'
                : 'same';
    // Two assistants making the same mistake count as two problems, but the mistake is listed once. A mistake
    // fewer answers make is "still there", not gone.
    const times = (xs: string[], p: string) => xs.filter((x) => x === p).length;
    const gone = uniq(left).filter((p) => !now.problems.includes(p));
    const fewer = uniq(left)
      .filter((p) => now.problems.includes(p))
      .map((p) => ({ problem: p, now: times(now.problems, p) }));
    const more = uniq(added)
      .filter((p) => was.problems.includes(p))
      .map((p) => ({ problem: p, now: times(now.problems, p) }));
    out.push({
      question: now.question,
      change,
      before: b,
      after,
      added: uniq(added).filter((p) => !was.problems.includes(p)),
      gone,
      answers: now.answers,
      fewer,
      more,
    });
  }
  // What needs work first: new and worse, then still wrong, then better, then fixed, then fine.
  const order: Change[] = ['new-problem', 'worse', 'same', 'new-question', 'better', 'fixed', 'still-fine'];
  return out.sort((a, b) => order.indexOf(a.change) - order.indexOf(b.change));
}

/** Problems found in each check, for a simple trend. */
export function trend(runs: SavedRun[]) {
  return runs.map((r) => {
    const all = r.answers.flatMap((a) => a.findings);
    return {
      date: r.date,
      answers: r.answers.length,
      high: all.filter((f) => f.severity === 'high').length,
      medium: all.filter((f) => f.severity === 'medium').length,
      low: all.filter((f) => f.severity === 'low').length,
    };
  });
}

/** The day the next check is due, as YYYY-MM-DD. Months keep the same day, or the month's last day. */
export function nextDue(last: string, every: 'month' | 'week'): string {
  const [y, m, d] = last.split('-').map(Number) as [number, number, number];
  if (every === 'week') return new Date(Date.UTC(y, m - 1, d + 7)).toISOString().slice(0, 10);
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, days))).toISOString().slice(0, 10);
}

/** A calendar file with a repeating reminder. It holds the brand name and nothing else about the user. */
export function reminderIcs(
  brand: string,
  start: string,
  every: 'month' | 'week',
  url: string,
  now = new Date(),
): string {
  const day = start.replace(/-/g, '');
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const uid = `${day}-${brand.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@fairanswer`;
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//FairAnswer//Check reminder//EN',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`,
      `RRULE:FREQ=${every === 'week' ? 'WEEKLY' : 'MONTHLY'}`,
      `SUMMARY:${esc(`FairAnswer check: ${brand}`)}`,
      `DESCRIPTION:${esc(`Ask your saved questions again and compare with last time. Open FairAnswer, pick ${brand}, and press Start this check. ${url}`)}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}

/** Calendar lines longer than 75 bytes are folded onto the next line, as the calendar standard (RFC 5545) asks. */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}
