// An answer with its problems marked, and the short summary under it.
import { type AnswerResult, type Finding } from '../../src/core/types.js';
import { h, SEV, sevRank, plural, cls, span } from './ui.js';

// ---------- Marked answers ----------

/** Findings about the whole answer have no words to mark. */
export const wholeAnswer = (f: Finding) => f.check === 'missing-risk' || f.check === 'missed-brand';
export { cls, span };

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
    } else marks.push({ ...m, extra: [] });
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
    // The words from s0 to e0, with every mark that starts inside them.
    const segment = (s0: number, e0: number) => {
      const out: (string | HTMLElement)[] = [];
      let pos = s0;
      for (const m of mk.marks.filter((x) => x.s >= s0 && x.s < e0)) {
        const e = Math.min(m.e, e0);
        out.push(plain(pos, m.s));
        const pins = [m.f, ...m.extra].flatMap((g) => [
          h('span', { class: `pin ${cls(g)}`, 'aria-hidden': 'true' }, String(num(g))),
          h('span', { class: 'visually-hidden' }, ` (problem ${num(g)}, ${SEV[g.severity].word.toLowerCase()})`),
        ]);
        const words = plain(m.s, e);
        const cut = words.search(/\S+$/);
        if (cut > 0) out.push(h('mark', { class: `${cls(m.f)} lead` }, words.slice(0, cut)));
        out.push(
          h(
            'span',
            { class: 'nw' },
            h('mark', { class: cut > 0 ? `${cls(m.f)} end` : cls(m.f) }, words.slice(Math.max(cut, 0)), ...pins),
          ),
        );
        pos = e;
      }
      out.push(plain(pos, e0));
      return out;
    };
    // "| Plan | Price |": a table row is shown as cells, and the "|---|---|" line under the heading is dropped.
    if (/^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line)) continue;
    const pipes = [...line.matchAll(/\|/g)].map((x) => start + x.index!);
    if (pipes.length >= 2 || (pipes.length === 1 && !/^\s*\|/.test(line) && /\S\s*\|\s*\S/.test(line))) {
      const edges = [start - 1, ...pipes, end];
      const cells: HTMLElement[] = [];
      for (let i = 0; i + 1 < edges.length; i++) {
        const c0 = edges[i]! + 1;
        const c1 = edges[i + 1]!;
        if (!text.slice(c0, c1).trim() && (i === 0 || i === edges.length - 2)) continue;
        cells.push(h('span', { class: 'cell' }, ...segment(c0, c1)));
      }
      const first = !rows.length || !rows[rows.length - 1]!.classList.contains('trow') || gap;
      rows.push(
        h(
          'li',
          {
            class: ['trow', first ? 'thead' : '', gap ? 'gap' : ''].filter(Boolean).join(' '),
            style: `--cells:${cells.length}`,
          },
          ...cells,
        ),
      );
      gap = false;
      continue;
    }
    parts.push(...segment(start + (lead ? lead[0].length : 0), end));
    const li = h(
      'li',
      { class: [item ? 'item' : '', heading ? 'heading' : '', gap ? 'gap' : ''].filter(Boolean).join(' ') },
      ...parts,
    );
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
