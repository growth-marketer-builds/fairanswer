// Counts the brand states in its own notes, such as how many currencies it supports.
import { type BrandFacts } from '../types.js';
import { amounts, anyWord, countsOf, clauses, negatedBefore, type Span } from '../text.js';
import { type Ctx, type NoteCount, add, rivalOnly, sub } from './context.js';

// Counts that are lengths of time or shares, which the figures check already reads.
export const NOT_COUNTED =
  /^(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?|percent|cent|pounds?|dollars?|euros?|times)$/i;

// Plurals that do not end in "s": "covers up to 6 people".
const IRREGULAR: Record<string, string> = { people: 'person', children: 'child' };

/** Counts the brand states in its own product notes, such as "international transfers in 40 currencies". */
export function noteCounts(facts: BrandFacts): NoteCount[] {
  const figureValues = facts.figures
    .flatMap((f) => amounts(f.value))
    .filter((a) => a.unit === 'number')
    .map((a) => a.value);
  const out: { nouns: string[]; noun: string; value: number; note: string }[] = [];
  for (const p of facts.products) {
    if (!p.offered) continue;
    for (const m of p.note.matchAll(/(?<![\w.,£$€])(\d[\d,]*)\s+([a-z]{3,}s|people|children)\b/gi)) {
      const value = Number(m[1]!.replace(/,/g, ''));
      const noun = m[2]!.toLowerCase();
      // A count the fact sheet already gives as a figure is checked there, and a year is not a count.
      if (NOT_COUNTED.test(noun) || figureValues.includes(value) || (value >= 1900 && value <= 2100)) continue;
      const one =
        IRREGULAR[noun] ??
        (/ies$/.test(noun)
          ? noun.replace(/ies$/, 'y')
          : /(?:ses|xes|ches|shes)$/.test(noun)
            ? noun.slice(0, -2)
            : noun.slice(0, -1));
      out.push({
        nouns: [noun, one],
        noun,
        value,
        note: p.note,
        ...(IRREGULAR[noun] ? { within: [p.name.toLowerCase(), ...p.terms] } : {}),
      });
    }
  }
  return out;
}

/** "It supports 12 currencies" when the brand's own note says 40. */
export function checkCounts(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    for (const n of ctx.counts) {
      if (n.within && !anyWord(n.within).test(c.text)) continue;
      for (const said of countsOf(c.text, n.nouns)) {
        const v = said.value;
        const fine =
          said.qualifier === 'exact'
            ? v === n.value
            : said.qualifier === 'more'
              ? n.value > v || (n.value === v && /least/i.test(said.raw))
              : said.qualifier === 'less'
                ? n.value < v
                : said.qualifier === 'atMost'
                  ? n.value <= v
                  : Math.abs(n.value - v) <= 0.15 * n.value;
        if (fine || negatedBefore(c.text, said.index)) continue;
        add(ctx, sub(c, said.index, said.index + said.raw.length), {
          kind: 'wrong-fact',
          severity: 'medium',
          plain: `Gives the number of ${n.noun} as ${said.raw.replace(anyWord(n.nouns), '').replace(/\s+/g, ' ').trim()}.`,
          fact: n.note,
          why: 'A wrong number changes the decision a customer makes. Buyers who need more than the answer says go to a rival.',
          fix: `Publish the current number of ${n.noun} on the product page, with the date it applies from.`,
          check: 'figure',
        });
      }
    }
  }
}

export const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];

/** How many times a year the period named in the text comes round: 12 for "per month", 1 for "a year". */
/** "Over two years", "for six months", "over the 18-month contract": the length of time a total covers, in years. */
export function spanYears(text: string): number | undefined {
  // "For half a year": six months.
  if (/\bhalf\s+a\s+year\b/i.test(text)) return 0.5;
  // "Over two years", "for 18 months", and "six months of Pro".
  const m =
    /\b(?:over|for|across|during|in|of)\s+(?:the\s+|a\s+|an\s+)?(?:first\s+|full\s+|whole\s+)?(\d+|[a-z]+)[\s-]+(week|month|quarter|year)s?\b/i.exec(
      text,
    ) ?? /\b(\d+|[a-z]+)[\s-]+(week|month|quarter|year)s?\s+of\b/i.exec(text);
  // "A year of Pro", "one full year of Pro".
  if (!m || (m[1]!.toLowerCase() === 'a' && /^(?:a|an)$/i.test(m[1]!))) {
    const one = /\b(?:a|one)\s+(?:full\s+|whole\s+)?(week|month|year)\s+of\b/i.exec(text);
    if (one) return one[1]!.toLowerCase() === 'week' ? 1 / 52 : one[1]!.toLowerCase() === 'month' ? 1 / 12 : 1;
    if (!m) return undefined;
  }
  // "For a quarter": three months.
  if (/^an?$/i.test(m[1]!) && m[2]!.toLowerCase() === 'quarter') return 1 / 4;
  // "For a year", "over an entire month": one of the stretch.
  const n = /^\d+$/.test(m[1]!) ? Number(m[1]) : /^an?$/i.test(m[1]!) ? 1 : NUMBER_WORDS.indexOf(m[1]!.toLowerCase());
  if (!(n > 0)) return undefined;
  const unit = m[2]!.toLowerCase();
  return unit === 'week' ? n / 52 : unit === 'month' ? n / 12 : unit === 'quarter' ? n / 4 : n;
}
export function perYear(text: string): number | undefined {
  const unit = new RegExp(
    String.raw`(?<!\bhalf\s)\b(?:per|a|an|each|every)\s+(?:(?:user|seat|person|member)\s+(?:per\s+|a\s+)?)?(day|week` +
      String.raw`|month|quarter|year|annum)\b|\/\s*(day|week|mo|month|yr|year)\b`,
    'i',
  ).exec(text);
  const adj = /\b(daily|weekly|monthly|quarterly|annual|annually|yearly)\b/i.exec(text);
  const w = (unit?.[1] ?? unit?.[2] ?? adj?.[1] ?? '').toLowerCase();
  if (!w) return undefined;
  if (/^(?:day|daily)$/.test(w)) return 365;
  if (/^(?:week|weekly)$/.test(w)) return 52;
  if (/^(?:mo|month|monthly)$/.test(w)) return 12;
  if (/^(?:quarter|quarterly)$/.test(w)) return 4;
  return 1;
}
