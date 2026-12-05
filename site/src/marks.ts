// An answer with its problems marked, and the short summary under it.
import { check } from '../../src/core/engine.js';
import { type AnswerResult, type Finding } from '../../src/core/types.js';
import { h, $, SEV, sevRank, plural } from './ui.js';
import { brand } from './state.js';

// ---------- Marked answers ----------

/** Findings about the whole answer have no words to mark. */
export const wholeAnswer = (f: Finding) => f.check === 'missing-risk' || f.check === 'missed-brand';
export const cls = (f: Finding) => SEV[f.severity].cls;

/** The marked words, trimmed of the spaces and markdown stars around them. */
export function span(text: string, f: Finding) {
  let s = f.start;
  let e = f.end;
  while (s < e && /[\s*]/.test(text[s] ?? '')) s++;
  while (e > s && /[\s*.,;:]/.test(text[e - 1] ?? '')) e--;
  return { s, e };
}

interface Marked {
  order: Finding[];
  marks: { f: Finding; s: number; e: number; extra: Finding[] }[];
  whole: Finding[];
}

/** One mark per stretch of words, numbered top to bottom, with whole-answer notes last. */
export function markUp(res: AnswerResult): Marked {
  const text = res.answer.text;
  const inline = res.findings.filter((f) => !wholeAnswer(f)).map((f) => ({ f, ...span(text, f) }));
  inline.sort((a, b) => a.s - b.s || b.e - a.e || sevRank(b.f.severity) - sevRank(a.f.severity));
  const marks: Marked['marks'] = [];
  for (const m of inline) {
    const host = marks.find((x) => m.s < x.e && m.e > x.s);
    if (host) {
      host.extra.push(m.f);
      host.e = Math.max(host.e, m.e);
    }
    else marks.push({ ...m, extra: [] });
  }
  const whole = res.findings.filter(wholeAnswer);
  const order = [...marks.flatMap((m) => [m.f, ...m.extra]), ...whole];
  return { order, marks, whole };
}

/** The answer as the assistant wrote it: one line per paragraph or list item, with marks and numbered pins. */
export function answerDoc(res: AnswerResult, mk: Marked): HTMLLIElement[] {
  const text = res.answer.text;
  const num = (f: Finding) => mk.order.indexOf(f) + 1;
  const rows: HTMLLIElement[] = [];
  let at = 0;
  let gap = false;
  for (const line of text.split('\n')) {
    const start = at;
    const end = at + line.length;
    at = end + 1;
    if (!line.trim()) {
      gap = true;
      continue;
    }
    const item = /^\s*(?:[-*•]|\d+[.)])\s+/.exec(line);
    const heading = /^\s*#{1,6}\s+/.exec(line);
    const lead = item ?? heading;
    const parts: (string | HTMLElement)[] = [];
    // Markdown stars are dropped from what is shown; the words keep their place.
    const plain = (s: number, e: number) => text.slice(s, e).replace(/\*\*|__/g, '');
    let pos = start + (lead ? lead[0].length : 0);
    for (const m of mk.marks.filter((x) => x.s >= start && x.s < end)) {
      const e = Math.min(m.e, end);
      parts.push(plain(pos, m.s));
      const pins = [m.f, ...m.extra].flatMap((g) => [
        h('span', { class: `pin ${cls(g)}`, 'aria-hidden': 'true' }, String(num(g))),
        h('span', { class: 'visually-hidden' }, ` (problem ${num(g)}, ${SEV[g.severity].word.toLowerCase()})`),
      ]);
      const words = plain(m.s, e);
      const cut = words.search(/\S+$/);
      if (cut > 0) parts.push(h('mark', { class: `${cls(m.f)} lead` }, words.slice(0, cut)));
      parts.push(h('span', { class: 'nw' }, h('mark', { class: cut > 0 ? `${cls(m.f)} end` : cls(m.f) }, words.slice(Math.max(cut, 0)), ...pins)));
      pos = e;
    }
    parts.push(plain(pos, end));
    const li = h('li', { class: [item ? 'item' : '', heading ? 'heading' : '', gap ? 'gap' : ''].filter(Boolean).join(' ') }, ...parts);
    rows.push(li);
    gap = false;
  }
  for (const f of mk.whole) {
    rows.push(
      h(
        'li',
        { class: `missing-line ${cls(f)}` },
        h('span', { class: `pin ${cls(f)} add`, 'aria-hidden': 'true' }, String(num(f))),
        h('span', { class: 'visually-hidden' }, `Problem ${num(f)}, ${SEV[f.severity].word.toLowerCase()}. `),
        h('span', { class: 'missing-label' }, 'Whole answer'),
        h('span', { class: 'missing-text' }, f.plain),
      ),
    );
  }
  return rows;
}

export function summary(findings: Finding[]) {
  const toCheck = findings.filter((f) => f.severity === 'low').length;
  const n = findings.length - toCheck;
  if (!findings.length) return 'Nothing flagged';
  return `${plural(n, 'problem', 'problems')} found${toCheck ? `, and ${plural(toCheck, 'thing', 'things')} to check` : ''}`;
}
