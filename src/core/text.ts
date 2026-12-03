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
