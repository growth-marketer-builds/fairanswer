// How a check was done, in numbers anyone can repeat: when, against which facts, how many answers from
// which assistants, and how many questions named the brand. Questions that name the brand always get it
// mentioned, so they say nothing about whether an assistant would recommend it unprompted. Those are
// counted apart, and the same question asked more than once shows its spread instead of one number.
import { escapeRe, shortName } from './text.js';
import type { Report } from './types.js';
import { longDate } from './dates.js';

export interface QuestionSpread {
  question: string;
  answers: number;
  mentioned: number;
}

export interface Method {
  factsAsOf: string;
  answers: number;
  questions: number;
  assistants: string[];
  /** Questions that name the brand, such as "Is Kestrel safe?". */
  named: { answers: number; problems: number };
  /** Questions that do not name it, such as "Best savings app in the UK?". The honest test of being recommended. */
  open: { answers: number; mentioned: number };
  /** Questions asked more than once, with how often the brand came up. */
  spread: QuestionSpread[];
}

const key = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Whether a question names the brand, by any of its names or by its own first word: "Is Bramblecote any good?"
 * names Bramblecote Broadband. The first name given is the brand's own; rivals' first words never count.
 */
export function namesBrand(question: string, names: string[], rivals: string[] = []): boolean {
  const short = names[0] ? shortName(names[0], names, rivals) : undefined;
  // The short name keeps its capital, so "bramble" in a question about hedges is not the brand.
  if (short && new RegExp(`(?<![A-Za-z0-9])${escapeRe(short)}(?![A-Za-z0-9])`).test(question)) return true;
  return names.some(
    (n) => n.trim() && new RegExp(`(?<![a-z0-9])${escapeRe(n.trim())}(?![a-z0-9])`, 'i').test(question),
  );
}

export function methodOf(r: Report): Method {
  const names = [r.brand.name, ...r.brand.aliases];
  const named = r.results.filter((x) => namesBrand(x.answer.question, names, r.brand.competitors));
  const open = r.results.filter((x) => !named.includes(x));
  const groups = new Map<string, { question: string; answers: number; mentioned: number }>();
  for (const x of r.results) {
    const k = key(x.answer.question);
    const g = groups.get(k) ?? { question: x.answer.question, answers: 0, mentioned: 0 };
    g.answers++;
    if (x.mentioned) g.mentioned++;
    groups.set(k, g);
  }
  return {
    factsAsOf: r.brand.asOf,
    answers: r.results.length,
    questions: groups.size,
    assistants: [...new Set(r.results.map((x) => x.answer.assistant))],
    named: {
      answers: named.length,
      problems: named.reduce((s, x) => s + x.findings.filter((f) => f.severity !== 'low').length, 0),
    },
    open: { answers: open.length, mentioned: open.filter((x) => x.mentioned).length },
    spread: [...groups.values()].filter((g) => g.answers > 1),
  };
}

const listAnd = (xs: string[]) =>
  xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? '');
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

/** The method as plain sentences, the same on the page, in the Word report and in the spreadsheet. */
export function methodLines(m: Method, brand: string, example?: string): string[] {
  const lines = [
    `Checked ${n(m.answers, 'answer', 'answers')} to ${n(m.questions, 'question', 'questions')} from ${listAnd(m.assistants.filter(Boolean)) || 'no assistant'}. Facts as of ${longDate(m.factsAsOf)}.`,
  ];
  if (m.open.answers)
    lines.push(
      `Questions that do not name ${brand}: named in ${m.open.mentioned} of ${n(m.open.answers, 'answer', 'answers')}. This is the fair test of whether assistants recommend you.`,
    );
  else
    lines.push(
      `Every question named ${brand}, so this check shows what assistants say about you, not whether they recommend you. Add a question that does not name you, ${example ? `such as "${example}"` : 'the way a new customer would ask it'}, to test that.`,
    );
  if (m.named.answers)
    lines.push(
      `Questions that name ${brand}: ${n(m.named.answers, 'answer', 'answers')}, with ${n(m.named.problems, 'problem', 'problems')} to fix.`,
    );
  for (const s of m.spread)
    lines.push(`"${s.question}" was asked ${s.answers} times and named ${brand} in ${s.mentioned} of them.`);
  lines.push(
    'Assistants can give a different answer each time, so each answer is one sample. Ask the same question two or three times to see the spread.',
  );
  return lines;
}
