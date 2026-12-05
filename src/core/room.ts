// The room: five readers push back on what the assistants said, before anyone acts on the report. Every point
// has to be tied to something in the report: a finding in an answer, a rival named where the brand was not, or a
// count of answers with the same problem. A point that quotes words or numbers the report does not have is
// dropped and listed. With no key the points are built from the report alone; with the visitor's own key an AI
// writes them and can answer back, and the same checks apply to every line.
import { KIND_LABELS } from './types.js';
import type { AnswerResult, Finding, Kind, Report } from './types.js';

export type RoomPersona = 'comms' | 'compliance' | 'customer' | 'growth' | 'sceptic';

export const ROOM: { id: RoomPersona; name: string; short: string; cares: string }[] = [
  { id: 'comms', name: 'Your head of comms', short: 'CM', cares: 'what people now believe about the brand' },
  {
    id: 'compliance',
    name: 'Your compliance lead',
    short: 'CR',
    cares: 'what the answers say about regulation, protection and risk',
  },
  {
    id: 'customer',
    name: 'A customer who asked',
    short: 'CU',
    cares: 'what they will expect after reading the answer',
  },
  { id: 'growth', name: 'Your head of growth', short: 'GR', cares: 'whether the brand gets recommended at all' },
  { id: 'sceptic', name: 'A sceptical board member', short: 'SB', cares: 'whether this is a pattern or a one-off' },
];

export type Evidence =
  | { kind: 'finding'; quote: string }
  | { kind: 'rival'; name: string }
  | { kind: 'pattern'; problem: Kind; count: number }
  | { kind: 'quote'; quote: string };

export interface Challenge {
  persona: RoomPersona;
  says: string;
  ask: string;
  evidence?: Evidence;
}

export type RoomStatus = 'checked' | 'opinion' | 'dropped';

export interface Checked extends Challenge {
  status: RoomStatus;
  why: string;
  finding?: Finding;
  answerId?: string;
}

const squash = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
const numKey = (n: string) => n.replace(/,/g, '').replace(/\.0+$/, '');
// Numbers written as words count as numbers, so "we lost three deals" cannot slip past the digit check.
const WORD_NUMBERS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  thirteen: '13',
  fourteen: '14',
  fifteen: '15',
  sixteen: '16',
  seventeen: '17',
  eighteen: '18',
  nineteen: '19',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  sixty: '60',
  seventy: '70',
  eighty: '80',
  ninety: '90',
  hundred: '100',
  thousand: '1000',
  million: '1000000',
  billion: '1000000000',
  half: '0.5',
  twice: '2',
  double: '2',
  triple: '3',
  dozen: '12',
  dozens: '12',
  hundreds: '100',
  thousands: '1000',
  millions: '1000000',
};
const NUMBER_RE = new RegExp(`\\d+(?:[.,]\\d+)*|\\b(?:${Object.keys(WORD_NUMBERS).join('|')})\\b`, 'gi');
/** Each number in a text with the words after it, so a count can be told apart from a claim. */
const numberSpots = (s: string) =>
  [...s.matchAll(NUMBER_RE)].map((m) => ({
    n: WORD_NUMBERS[m[0].toLowerCase()] ?? numKey(m[0]),
    after: s.slice(m.index! + m[0].length, m.index! + m[0].length + 24),
  }));
const numbersIn = (s: string) => numberSpots(s).map((x) => x.n);
// "2 of 3 answers", "in 2 answers": a count of the report's own answers.
// "two or three more times": how often to ask again, not a claim.
const COUNT_AFTER =
  /^\s*(?:of\s+(?:\d+|[a-z]+)\b|out\s+of\b|(?:or\s+[a-z]+\s+)?(?:more\s+)?(?:answers?|assistants?|questions?|times?)\b)/i;
/** A quote has to be real words from an answer: at least two words or six letters, so "is" or "coins" proves nothing. */
const realQuote = (q: string) => q.trim().split(/\s+/).length >= 2 || q.trim().replace(/\W/g, '').length >= 6;
/** Each kind of problem as it reads after "answers have". */
const HAVE: Record<Kind, string> = {
  'wrong-fact': 'a wrong fact',
  'risky-claim': 'a risky claim',
  'missing-risk': 'no risk warning',
  'out-of-date': 'an old figure',
  'dated-answer': 'a note that it may be out of date',
  'not-in-facts': 'a claim your facts do not cover',
  'missed-brand': 'no mention of the brand',
};
/** A quote without its closing full stop or comma, so it sits inside a sentence. */
const clip = (q: string) => q.trim().replace(/[.,;:]+$/, '');

/** Answers with at least one finding of this kind. */
export const answersWith = (r: Report, k: Kind) => r.results.filter((x) => x.findings.some((f) => f.kind === k)).length;

/** Rivals named in answers that did not name the brand, most often first. */
export function rivalsInstead(r: Report): { name: string; count: number }[] {
  const n = new Map<string, number>();
  for (const x of r.results)
    if (!x.mentioned) for (const c of new Set(x.competitorsNamed)) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function allowedNumbers(r: Report): Set<string> {
  const ok = new Set<string>();
  for (const x of r.results) for (const n of numbersIn(`${x.answer.text} ${x.answer.question}`)) ok.add(n);
  for (const f of r.results.flatMap((x) => x.findings))
    for (const n of numbersIn(`${f.fact ?? ''} ${f.plain} ${f.fix} ${f.source?.citation ?? ''}`)) ok.add(n);
  for (const n of numbersIn(JSON.stringify(r.brand.figures))) ok.add(n);
  return ok;
}

/** Numbers in a point that nothing in the report has. A small number counts only as a count of the answers. */
function madeUp(text: string, r: Report): string[] {
  const ok = allowedNumbers(r);
  const counts = new Set([
    ...Array.from({ length: Math.max(r.results.length, 1) + 1 }, (_, i) => String(i)),
    ...Object.values(r.totals)
      .filter((v): v is number => typeof v === 'number')
      .map(String),
  ]);
  return numberSpots(text)
    .filter((x) => !ok.has(x.n) && !(counts.has(x.n) && COUNT_AFTER.test(x.after)))
    .map((x) => x.n);
}

export function verifyChallenge(c: Challenge, r: Report): Checked {
  const drop = (why: string): Checked => ({ ...c, status: 'dropped', why });
  if (!ROOM.some((p) => p.id === c.persona)) return drop('It came from a reader who is not in the room.');
  if (!c.says.trim()) return drop('It was empty.');
  const made = [...new Set([...madeUp(c.says, r), ...madeUp(c.ask, r)])];
  if (made.length)
    return drop(
      `It quotes ${made.length === 1 ? 'a number' : 'numbers'} the answers and your facts do not have (${made.join(', ')}).`,
    );
  const e = c.evidence;
  if (!e)
    return { ...c, status: 'opinion', why: 'It does not point at anything in the report, so it is one reader’s view.' };
  const inAnswer = (q: string): AnswerResult | undefined =>
    realQuote(q) ? r.results.find((x) => squash(x.answer.text).includes(squash(q))) : undefined;
  switch (e.kind) {
    case 'finding': {
      const res = inAnswer(e.quote);
      if (!res)
        return drop(
          realQuote(e.quote)
            ? `It quotes words no answer has ("${e.quote}").`
            : `Its quote ("${e.quote}") is too short to point at anything.`,
        );
      const q = squash(e.quote);
      // Several findings can sit on the same words. The one whose quote is the reader's own words wins, then the
      // closest in length, then the most serious, so "is a safe and regulated exchange" points at the safety finding.
      const sev = { high: 0, medium: 1, low: 2 } as const;
      const order = [res, ...r.results.filter((x) => x !== res)];
      for (const x of order) {
        const hits = x.findings.filter((y) => squash(y.quote).includes(q) || q.includes(squash(y.quote)));
        const f = hits.sort(
          (a, b) =>
            Number(squash(b.quote) === q) - Number(squash(a.quote) === q) ||
            Math.abs(squash(a.quote).length - q.length) - Math.abs(squash(b.quote).length - q.length) ||
            sev[a.severity] - sev[b.severity],
        )[0];
        if (f)
          return {
            ...c,
            status: 'checked',
            why: `Matches a finding in ${x.answer.assistant}'s answer: ${f.plain}`,
            finding: f,
            answerId: x.answer.id,
          };
      }
      return {
        ...c,
        status: 'opinion',
        why: 'The words are in an answer, but the checks do not flag them.',
        answerId: res.answer.id,
      };
    }
    case 'rival': {
      const hit = rivalsInstead(r).find((x) => squash(x.name) === squash(e.name));
      return hit
        ? {
            ...c,
            status: 'checked',
            why: `${hit.name} is named instead of ${r.brand.name} in ${hit.count} of ${r.results.length} answers.`,
          }
        : drop(`It says ${e.name} was named instead of ${r.brand.name}, but no answer shows that.`);
    }
    case 'pattern': {
      const n = answersWith(r, e.problem);
      return n === e.count && n > 0
        ? {
            ...c,
            status: 'checked',
            why: `${n} of ${r.results.length} ${n === 1 ? 'answers has' : 'answers have'} ${HAVE[e.problem]}.`,
          }
        : drop(
            `It gives the wrong count: ${n} of ${r.results.length} ${n === 1 ? 'answers has' : 'answers have'} this, not ${e.count}.`,
          );
    }
    case 'quote': {
      const res = inAnswer(e.quote);
      return res
        ? {
            ...c,
            status: 'opinion',
            why: 'The words are in an answer. No check covers this point, so it is one reader’s view.',
            answerId: res.answer.id,
          }
        : drop(
            realQuote(e.quote)
              ? `It quotes words no answer has ("${e.quote}").`
              : `Its quote ("${e.quote}") is too short to point at anything.`,
          );
    }
  }
}

const rank = (f: Finding) => (f.severity === 'high' ? 0 : f.severity === 'medium' ? 1 : 2);

/**
 * Points built from the report alone, so the room works with no key. Each one restates a finding, a rival or a count in
 * one reader's words, so they agree with the report by construction and are shown as built from the checks, not as checked.
 */
export function fixedChallenges(r: Report): Challenge[] {
  const all = r.results.flatMap((x) => x.findings.map((f) => ({ f, x }))).sort((a, b) => rank(a.f) - rank(b.f));
  // Each reader takes different words where there are any, so the room does not repeat itself.
  const used = new Set<string>();
  const pick = (test: (f: Finding) => boolean) => {
    const hit =
      all.find((a) => test(a.f) && !used.has(squash(clip(a.f.quote))) && a.f.quote.trim()) ??
      all.find((a) => test(a.f) && a.f.quote.trim());
    if (hit) used.add(squash(clip(hit.f.quote)));
    return hit;
  };
  const out: Challenge[] = [];
  const wrong = (f: Finding) => f.kind === 'wrong-fact' || f.kind === 'out-of-date';
  const risk = (f: Finding) =>
    f.kind === 'risky-claim' || f.kind === 'missing-risk' || /regulat|protect|scheme/i.test(f.check);

  const c = pick((f) => risk(f));
  if (c)
    out.push({
      persona: 'compliance',
      says: `${c.x.answer.assistant} says "${clip(c.f.quote)}" about us. If a customer acts on that and it goes wrong, we are the ones who get asked about it.`,
      ask: c.f.fix,
      evidence: { kind: 'finding', quote: clip(c.f.quote) },
    });

  const m = pick((f) => wrong(f) && f.severity === 'high') ?? pick(wrong);
  if (m)
    out.push({
      persona: 'comms',
      says: `${m.x.answer.assistant} told someone "${clip(m.f.quote)}".${m.f.fact ? ` Our facts say: ${m.f.fact}` : ''} That is what people repeat.`,
      ask: m.f.fix,
      evidence: { kind: 'finding', quote: clip(m.f.quote) },
    });

  const u = pick(wrong) ?? pick(() => true);
  if (u)
    out.push({
      persona: 'customer',
      says: `I asked ${u.x.answer.assistant} "${u.x.answer.question.replace(/\?*$/, '?')}" and part of the answer was "${clip(u.f.quote)}". That is what I will expect.`,
      ask: u.f.fix,
      evidence: { kind: 'finding', quote: clip(u.f.quote) },
    });

  const rival = rivalsInstead(r)[0];
  if (rival)
    out.push({
      persona: 'growth',
      says: `${rival.count} of ${r.results.length} ${rival.count === 1 ? 'answers names' : 'answers name'} ${rival.name} and not us. Someone asked about our space and never heard our name.`,
      ask: 'Put the words people ask with on the pages assistants read, and say who we are for.',
      evidence: { kind: 'rival', name: rival.name },
    });

  const kinds = (Object.keys(KIND_LABELS) as Kind[])
    .map((k) => ({ k, n: answersWith(r, k) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  const top = kinds[0];
  if (top) {
    const all = r.results.length;
    // Below five answers a repeat can still be chance, so the sceptic asks for more before calling it a pattern.
    out.push(
      top.n === 1
        ? {
            persona: 'sceptic',
            says: `Only 1 of ${all} answers has ${HAVE[top.k]}. Is it a pattern or a one-off?`,
            ask: 'Ask the same question two or three more times before you rewrite anything.',
            evidence: { kind: 'pattern', problem: top.k, count: 1 },
          }
        : all < 5
          ? {
              persona: 'sceptic',
              says: `${top.n} of ${all} answers have ${HAVE[top.k]}. That is worth fixing, but ${all} answers is a small sample to call it a pattern.`,
              ask: 'Ask the same questions two or three more times, then fix the page if it keeps happening.',
              evidence: { kind: 'pattern', problem: top.k, count: top.n },
            }
          : (() => {
              // Four different mistakes are four facts to fix, not a pattern; the same mistake in several answers is one.
              const seen = new Map<string, number>();
              for (const x of r.results)
                for (const key of new Set(
                  x.findings.filter((f) => f.kind === top.k).map((f) => `${f.check}|${f.fact ?? f.plain}`),
                ))
                  seen.set(key, (seen.get(key) ?? 0) + 1);
              const most = Math.max(0, ...seen.values());
              return most > 1
                ? {
                    persona: 'sceptic' as const,
                    says: `${top.n} of ${all} answers have ${HAVE[top.k]}, and the same one comes up in ${most} of them. That is a pattern, not a slip.`,
                    ask: 'Fix the page the assistants read, then ask the same questions again next week.',
                    evidence: { kind: 'pattern' as const, problem: top.k, count: top.n },
                  }
                : {
                    persona: 'sceptic' as const,
                    says: `${top.n} of ${all} answers have ${HAVE[top.k]}, but each is a different one. That is several facts to fix, not a pattern.`,
                    ask: 'Take them one at a time, starting with the must-fix ones.',
                    evidence: { kind: 'pattern' as const, problem: top.k, count: top.n },
                  };
            })(),
    );
  }
  return out;
}

export const ROOM_SCHEMA = {
  type: 'object',
  properties: {
    challenges: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          persona: { type: 'string', enum: ROOM.map((p) => p.id) },
          says: { type: 'string' },
          ask: { type: 'string' },
          kind: { type: 'string', enum: ['finding', 'rival', 'pattern', 'quote', 'none'] },
          quote: { type: 'string' },
          name: { type: 'string' },
          problem: { type: 'string', enum: [...Object.keys(KIND_LABELS), ''] },
          count: { type: 'integer' },
        },
        required: ['persona', 'says', 'ask', 'kind', 'quote', 'name', 'problem', 'count'],
        additionalProperties: false,
      },
    },
  },
  required: ['challenges'],
  additionalProperties: false,
} as const;

function evidenceBrief(r: Report): string {
  const f = r.results.flatMap((x) =>
    x.findings.map(
      (y) =>
        `- finding in ${x.answer.assistant}'s answer to "${x.answer.question}": "${y.quote}" (${y.kind}). ${y.plain}${y.fact ? ` The facts say: ${y.fact}` : ''}`,
    ),
  );
  const rv = rivalsInstead(r).map((x) => `- rival ${x.name}: named in ${x.count} answers that do not name the brand`);
  const p = (Object.keys(KIND_LABELS) as Kind[])
    .map((k) => ({ k, n: answersWith(r, k) }))
    .filter((x) => x.n)
    .map((x) => `- pattern ${x.k}: ${x.n} of ${r.results.length} answers`);
  return [...f, ...rv, ...p].join('\n') || '- nothing flagged';
}

export function roomPrompt(r: Report): { system: string; user: string } {
  const people = ROOM.map((p) => `- ${p.id}: ${p.name}, who cares about ${p.cares}`).join('\n');
  const system =
    `You play five readers at ${r.brand.name} who push back on a report of what AI assistants told customers about the brand. ` +
    'Each reader gives one or two short, specific points in their own voice, and says in one line what would settle it. ' +
    'Every point must be tied to one item from the evidence list: kind finding (quote the flagged words exactly), rival (give the name), ' +
    'pattern (give the problem kind and the exact count), or quote (words copied exactly from an answer, for a point no check covers). ' +
    'Use kind none only for a pure opinion. Fill unused fields with an empty string or 0. ' +
    'Never quote a number that is not in the answers, the facts or the evidence list. Write plain, everyday sentences.';
  const answers = r.results
    .map((x) => `${x.answer.assistant}, asked "${x.answer.question}":\n${x.answer.text}`)
    .join('\n\n');
  const user =
    `The readers:\n${people}\n\nThe answers:\n${answers}\n\nThe evidence list:\n${evidenceBrief(r)}\n\n` +
    'Return JSON: {"challenges":[{"persona":"...","says":"...","ask":"...","kind":"...","quote":"","name":"","problem":"","count":0}]}';
  return { system, user };
}

export function replyPrompt(r: Report, c: Challenge, answer: string): { system: string; user: string } {
  const p = ROOM.find((x) => x.id === c.persona)!;
  const system =
    `You are ${p.name} at ${r.brand.name}, who cares about ${p.cares}. The person has answered your point. ` +
    'Reply in two or three plain sentences: say whether the answer settles it and, if not, exactly what is still missing. ' +
    'Tie the reply to one item from the evidence list the same way as before. Never quote a number that is not in the answers, the facts or the evidence list.';
  const user =
    `The evidence list:\n${evidenceBrief(r)}\n\nYour point: ${c.says}\nTheir answer: ${answer}\n\n` +
    `Return JSON: {"challenges":[{"persona":"${c.persona}","says":"...","ask":"...","kind":"...","quote":"","name":"","problem":"","count":0}]}`;
  return { system, user };
}

export function parseRoom(raw: string): Challenge[] {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The AI reply could not be read');
  let data: { challenges?: unknown };
  try {
    data = JSON.parse(raw.slice(start, end + 1)) as { challenges?: unknown };
  } catch {
    throw new Error('The AI reply could not be read');
  }
  if (!Array.isArray(data.challenges)) throw new Error('The AI reply could not be read');
  return data.challenges.flatMap((x) => {
    const o = x as Record<string, unknown>;
    if (typeof o.persona !== 'string' || typeof o.says !== 'string') return [];
    const str = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim() : '');
    const kind = str('kind');
    const problem = str('problem') as Kind;
    const evidence: Evidence | undefined =
      kind === 'finding'
        ? { kind, quote: str('quote') }
        : kind === 'rival'
          ? { kind, name: str('name') }
          : kind === 'pattern' && problem in KIND_LABELS
            ? { kind, problem, count: typeof o.count === 'number' ? o.count : -1 }
            : kind === 'quote'
              ? { kind, quote: str('quote') }
              : undefined;
    return [{ persona: o.persona as RoomPersona, says: o.says.trim(), ask: str('ask'), evidence }];
  });
}
