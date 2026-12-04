/** A stretch of the answer with its position, so findings can point at the exact words. */
export interface Span {
  text: string;
  start: number;
  end: number;
}

/**
 * Splits an answer into sentences. List items and headings count as sentences, because AI answers
 * are often written as bullet points.
 */
export function sentences(text: string): Span[] {
  const out: Span[] = [];
  let start = 0;
  const push = (end: number) => {
    const raw = text.slice(start, end);
    const lead = raw.length - raw.trimStart().length;
    const t = raw.trim();
    if (/[A-Za-z0-9]/.test(t)) out.push({ text: t, start: start + lead, end: start + lead + t.length });
    start = end;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '\n') {
      push(i);
      continue;
    }
    if (c === '.' || c === '!' || c === '?') {
      const next = text[i + 1];
      if (next !== undefined && !/\s/.test(next)) continue; // 0.5%, kestrova.com, e.g.x
      const before = text.slice(start, i + 1);
      if (/\b(?:e\.g|i\.e|etc|vs|approx|inc|ltd|mr|ms|dr|st)\.$/i.test(before)) continue;
      // "No. 5" is a number; "No. Kestrova is..." is an answer followed by a new sentence.
      if (/\bno\.$/i.test(before) && /^\s*\d/.test(text.slice(i + 1))) continue;
      push(i + 1);
    }
  }
  push(text.length);
  return out;
}

/**
 * Splits a sentence into clauses at commas, semicolons and contrast words, so "it is regulated in
 * the UK, but not in the US" is read as two separate claims.
 */
export function clauses(s: Span): Span[] {
  const out: Span[] = [];
  let from = 0;
  const t = s.text;
  const push = (to: number, next: number) => {
    const raw = t.slice(from, to);
    const lead = raw.length - raw.trimStart().length;
    const piece = raw.trim();
    if (piece) out.push({ text: piece, start: s.start + from + lead, end: s.start + from + lead + piece.length });
    from = next;
  };
  const contrast = /^\s+(?:but|however|although|though|whereas|while|except)\b/i;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    // A comma inside a number, as in "£120,000", does not end a clause.
    if (c === ',' && /\d/.test(t[i - 1] ?? '') && /\d/.test(t[i + 1] ?? '')) continue;
    if (c === ',' || c === ';' || c === ':' || c === '(' || c === ')') {
      push(i, i + 1);
      continue;
    }
    if (c === ' ' && contrast.test(t.slice(i))) push(i, i + 1);
  }
  push(t.length, t.length);
  return out.length ? out : [s];
}

const NEG = /\b(?:not|never|no|none|neither|nor|without|isn['’]t|aren['’]t|wasn['’]t|doesn['’]t|don['’]t|didn['’]t|cannot|can['’]t|won['’]t|unregulated|unlicensed|unavailable|lacks?|no\s+longer|rather\s+than|instead\s+of)\b/i;

/** True when the words before the term in this clause negate it. */
export function negatedBefore(clause: string, termIndex: number): boolean {
  const before = clause.slice(0, termIndex);
  return NEG.test(before);
}

/** True when the clause negates anything at all. */
export function hasNegation(clause: string): boolean {
  return NEG.test(clause);
}

export function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Short capitalised words such as US, ISA or FCA match only in capitals, so "tell us" is not the US.
const ACRONYM = /^[A-Z][A-Z0-9]{1,4}$/;

/** A whole-word match for any of the words: any case, except short capitalised words. */
export function anyWord(words: string[]): RegExp {
  const parts = words.filter(Boolean).map((w) => {
    if (ACRONYM.test(w)) return escapeRe(w);
    return [...w]
      .map((ch) => (/\s/.test(ch) ? '\\s+' : ch.toLowerCase() !== ch.toUpperCase() ? `[${ch.toLowerCase()}${ch.toUpperCase()}]` : escapeRe(ch)))
      .join('')
      .replace(/(?:\\s\+)+/g, '\\s+');
  });
  return new RegExp(`(?<![A-Za-z0-9])(?:${parts.join('|')})(?![A-Za-z0-9])`);
}

export interface Amount {
  value: number;
  unit: 'percent' | 'money' | 'number';
  raw: string;
  index: number;
}

/** Finds money amounts, percentages and plain numbers in a piece of text. */
export function amounts(text: string): Amount[] {
  const out: Amount[] = [];
  const re = /([£$€])\s?(\d[\d,]*(?:\.\d+)?)\s*(k|m|bn|million|billion|thousand)?\b|(\d[\d,]*(?:\.\d+)?)\s*(%|per\s?cent|percent)|(?<![\w.])(\d[\d,]*(?:\.\d+)?)(?![\w%])/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const scale = (s?: string) => {
      const k = (s ?? '').toLowerCase();
      return k === 'k' || k === 'thousand' ? 1e3 : k === 'm' || k === 'million' ? 1e6 : k === 'bn' || k === 'billion' ? 1e9 : 1;
    };
    if (m[2]) out.push({ value: Number(m[2].replace(/,/g, '')) * scale(m[3]), unit: 'money', raw: m[0].trim(), index: m.index });
    else if (m[4]) out.push({ value: Number(m[4].replace(/,/g, '')), unit: 'percent', raw: m[0].trim(), index: m.index });
    else if (m[6]) out.push({ value: Number(m[6].replace(/,/g, '')), unit: 'number', raw: m[0].trim(), index: m.index });
  }
  out.push(...wordAmounts(text));
  return out.sort((a, b) => a.index - b.index);
}

const ONES: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const NUM_WORD = `(?:${[...Object.keys(TENS), ...Object.keys(ONES)].join('|')}|hundred|thousand|million|and)`;
// A number in words only counts when a unit follows, so "one of the best" is not read as 1.
const WORD_AMOUNT = new RegExp(
  `\\b((?:${Object.keys(TENS).join('|')}|${Object.keys(ONES).join('|')})(?:[\\s-]+${NUM_WORD})*)[\\s-]+(per\\s?cent|percent|pounds?|dollars?|euros?|quid|days?|weeks?|months?|years?|users?|seats?|people)\\b`,
  'gi',
);

function wordsToNumber(words: string): number | undefined {
  let total = 0;
  let part = 0;
  for (const w of words.toLowerCase().split(/[\s-]+/)) {
    if (w === 'and') continue;
    if (w in ONES) part += ONES[w]!;
    else if (w in TENS) part += TENS[w]!;
    else if (w === 'hundred') part = (part || 1) * 100;
    else if (w === 'thousand' || w === 'million') {
      total += (part || 1) * (w === 'thousand' ? 1e3 : 1e6);
      part = 0;
    } else return undefined;
  }
  return total + part;
}

/** Amounts written in words, such as "a thirty-day trial", "five percent" or "two hundred and fifty pounds". */
function wordAmounts(text: string): Amount[] {
  const out: Amount[] = [];
  for (const m of text.matchAll(WORD_AMOUNT)) {
    const value = wordsToNumber(m[1]!);
    if (value === undefined) continue;
    const unit = /cent/i.test(m[2]!) ? 'percent' : /pound|dollar|euro|quid/i.test(m[2]!) ? 'money' : 'number';
    out.push({ value, unit, raw: m[0].trim(), index: m.index! });
  }
  return out;
}

export interface Count {
  value: number;
  /** How the count is hedged: "over 30" is more, "under 30" is less, "up to 30" is at most, "about 30" is about. */
  qualifier: 'exact' | 'more' | 'less' | 'atMost' | 'about';
  raw: string;
  index: number;
}

const COUNT_NUMBER = `(\\d[\\d,]*|(?:${Object.keys(TENS).join('|')}|${Object.keys(ONES).join('|')})(?:[\\s-]+${NUM_WORD})*)`;
const COUNT_HEDGE = '(more\\s+than|over|at\\s+least|upwards\\s+of|fewer\\s+than|less\\s+than|under|up\\s+to|as\\s+many\\s+as|around|about|roughly|nearly|almost|approximately|some)';

/** Counts of a thing, in figures or words: "12 currencies", "over forty currencies", "about 1,000 supported currencies". */
export function countsOf(text: string, nouns: string[]): Count[] {
  if (!nouns.length) return [];
  const noun = anyWord(nouns).source;
  const re = new RegExp(`(?:\\b${COUNT_HEDGE}\\s+)?(?<![\\w.,])${COUNT_NUMBER}\\s+(?:(?:different|supported|major|main|other|global|world|foreign|local)\\s+){0,2}${noun}`, 'gi');
  const out: Count[] = [];
  for (const m of text.matchAll(re)) {
    const value = /^\d/.test(m[2]!) ? Number(m[2]!.replace(/,/g, '')) : wordsToNumber(m[2]!);
    if (value === undefined || !Number.isFinite(value)) continue;
    const h = (m[1] ?? '').toLowerCase().replace(/\s+/g, ' ');
    const qualifier =
      !h ? 'exact' : /^(?:more than|over|at least|upwards of)$/.test(h) ? 'more' : /^(?:fewer than|less than|under)$/.test(h) ? 'less' : /^(?:up to|as many as)$/.test(h) ? 'atMost' : 'about';
    out.push({ value, qualifier, raw: m[0].trim(), index: m.index! });
  }
  return out;
}

const URL_RE = /\bhttps?:\/\/[^\s)\]>"']+|\b(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co\.uk|org|io|net|gov\.uk|gov|uk|eu|ai|app|finance)(?:\/[^\s)\]>"']*)?/gi;

/** Web addresses in the answer, without trailing punctuation. */
export function urls(text: string): string[] {
  return [...new Set((text.match(URL_RE) ?? []).map((u) => u.replace(/[.,;:!?]+$/, '')))];
}

export function hostOf(u: string): string {
  return u.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0]!.toLowerCase();
}

// Plan names that read as names, and places, keep their capital mid-sentence: "the Pro plan price".
const KEEP_CAPITAL = /^(?:pro|plus|max|ultra|metal|lite|gold|silver|platinum|elite|prime|europe|european|america|american|britain|british|england|scotland|wales|ireland|irish)$/i;

/** The brand name or alias a label starts with, as the brand writes it, or nothing. */
export function nameAtStart(label: string, names: string[]): string | undefined {
  const t = label.trim();
  return names.filter(Boolean).sort((a, b) => b.length - a.length).find((n) => new RegExp(`^${escapeRe(n.trim()).replace(/\s+/g, '\\s+')}(?![A-Za-z0-9])`, 'i').test(t));
}

/**
 * A label as it reads inside a sentence. "Sending money abroad fee" becomes "sending money abroad fee", but a label
 * that starts with the brand, an abbreviation such as FSCS, a plan name such as Pro, or two capitalised words such
 * as "Visa Debit fee" keeps its capitals.
 */
export function labelMidSentence(label: string, names: string[] = []): string {
  const t = label.trim();
  const name = nameAtStart(t, names);
  if (name) return `${name.trim()}${t.slice(t.match(new RegExp(`^${escapeRe(name.trim()).replace(/\s+/g, '\\s+')}`, 'i'))![0].length)}`;
  const first = /^[A-Za-z][\w'’-]*/.exec(t)?.[0];
  if (!first || /[A-Z]/.test(first.slice(1)) || /\d/.test(first) || KEEP_CAPITAL.test(first)) return t;
  const second = t.slice(first.length).trim().split(/\s+/)[0] ?? '';
  if (/^[A-Z][a-z]/.test(first) && /^[A-Z][a-z]/.test(second)) return t;
  return first.charAt(0).toLowerCase() + t.slice(1);
}

/** "the Pennywick Plus price" for a label that already names the brand, "the Pennywick sending money abroad fee" for one that does not. */
export function brandLabel(brand: string, label: string, aliases: string[] = []): string {
  const names = [brand, ...aliases];
  return nameAtStart(label, names) ? labelMidSentence(label, names) : `${brand} ${labelMidSentence(label, names)}`;
}
