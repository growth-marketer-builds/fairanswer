// The clauses of a sentence as a price is said in them. A leaf module, shared by the figure and free-price checks.
import { amounts, clauses, type Span } from '../text.js';

/**
 * The clauses of a sentence as a price is said in them. A short lead-in with no number is read with the number
 * after it ("**Clinic:** $45", "For Group, you're looking at $150"), and a plan named in brackets after a number
 * is read with it ("tops out at $150 a month (Group)").
 */
// "Has returned 7% a year and the platform fee is 0.60%": "and" before a new subject starts a clause of its own.
export const AND_NEW_SUBJECT = /\s+and\s+(?=(?:the|its|their|your|our|his|her)\s+[a-z])/gi;

export function priceClauses(s: Span): Span[] {
  const priced = (x: Span) => amounts(x.text).some((a) => a.unit !== 'number' || !!a.time || !!a.rate);
  // Each number belongs to the nearest label in its own clause, so a clause with a number on each side of "and the
  // ..." is read as two clauses.
  const parts = clauses(s).flatMap((x) => {
    const out: Span[] = [];
    let from = 0;
    for (const m of x.text.matchAll(AND_NEW_SUBJECT)) {
      const left = { text: x.text.slice(from, m.index), start: x.start + from, end: x.start + m.index! };
      const rest = x.text.slice(m.index! + m[0].length);
      if (!priced(left) || !priced({ text: rest, start: 0, end: rest.length })) continue;
      out.push(left);
      from = m.index! + m[0].length;
    }
    if (!out.length) return [x];
    out.push({ text: x.text.slice(from), start: x.start + from, end: x.end });
    return out;
  });
  const short = (x: Span, n: number) =>
    x.text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length <= n && !priced(x);
  const out: Span[] = [];
  for (let i = 0; i < parts.length; i++) {
    let c = parts[i]!;
    if (!priced(c)) {
      out.push(c);
      continue;
    }
    const prev = parts[i - 1];
    const sep = s.text.slice(prev ? prev.end - s.start : 0, c.start - s.start).replace(/^\**/, '');
    if (
      prev &&
      short(prev, 5) &&
      (/^\s*:/.test(sep) || (/^\s*,/.test(sep) && /^\W*(?:for|on|with|at|in|under)\s/i.test(prev.text)))
    ) {
      // A list marker or bold before the lead-in is layout: "- **Clinic:** $45" is quoted from "Clinic".
      const from = prev.start + Math.max(0, prev.text.search(/[A-Za-z0-9£$€]/));
      c = { text: s.text.slice(from - s.start, c.end - s.start), start: from, end: c.end };
    }
    const next = parts[i + 1];
    if (next && short(next, 3) && /^\s*\($/.test(s.text.slice(c.end - s.start, next.start - s.start))) {
      const close = s.text.indexOf(')', next.end - s.start);
      const end = close >= 0 ? s.start + close + 1 : next.end;
      c = { text: s.text.slice(c.start - s.start, end - s.start), start: c.start, end };
    }
    // "Plus used to be £8 but is now £6": a clause with no subject of its own that gives the price now is read with
    // the clause before it, which names what is priced.
    const last = out[out.length - 1];
    if (last && prev && last.end === prev.end && priced(last) && NOW_NO_SUBJECT.test(c.text)) {
      out[out.length - 1] = {
        text: s.text.slice(last.start - s.start, c.end - s.start),
        start: last.start,
        end: c.end,
      };
      continue;
    }
    out.push(c);
  }
  return out;
}

const NOW_NO_SUBJECT = /^\s*(?:but|and|yet)\s+(?:(?:is|costs?)\s+now|now\s+(?:is|costs?))\b/i;
