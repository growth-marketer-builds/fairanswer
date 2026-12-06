/** A stretch of the answer with its position, so findings can point at the exact words. */
export interface Span {
  text: string;
  start: number;
  end: number;
  /** For a table cell read as a sentence: the row as written, shown as the quote, and positions kept as they are. */
  quote?: string;
  /** For a table cell: its row and column names, which say what the cell is. */
  col?: string;
  /** For a table cell: the name in the row's first cell. */
  row?: string;
}

/** A line of a table, as an assistant writes one: cells split by tabs or pipes. */
const ROW = /\t|(?:^|\s)\|(?:\s|$)/;
const RULE = /^\s*\|?\s*:?-{2,}/;

interface Cell {
  text: string;
  start: number;
  end: number;
}

/** A table cell that says a row is not part of a plan: "No", "None", "Not included", "Pay-per-visit". */
export const NO_CELL =
  /^(?:no|none|not\s+(?:included|available|offered)|n\/a|x|\u2717|\u2718|\u00d7|pay[\s-]+as[\s-]+you[\s-]+go|pay[\s-]+per[\s-]+(?:visit|use)|paid|available\s+(?:for\s+purchase|to\s+buy))\b/i;

/** What a table cell says, from a span read out of a table, or undefined for any other span. */
export function cellValue(s: { text: string; col?: string }): string | undefined {
  return s.col ? s.text.slice(s.col.length).replace(/^\s*is\s+/, '') : undefined;
}

function cells(line: string, at: number): Cell[] {
  const out: Cell[] = [];
  const re = /\t|\|/g;
  let from = 0;
  const push = (to: number) => {
    const raw = line.slice(from, to);
    const lead = raw.length - raw.trimStart().length;
    const t = raw.trim();
    out.push({ text: t, start: at + from + lead, end: at + from + lead + t.length });
  };
  for (let m = re.exec(line); m; m = re.exec(line)) {
    push(m.index);
    from = m.index + 1;
  }
  push(line.length);
  // "| a | b |": the empty cells outside the first and last pipe are not cells.
  if (out.length && !out[0]!.text && /^\s*\|/.test(line)) out.shift();
  if (out.length && !out[out.length - 1]!.text && /\|\s*$/.test(line)) out.pop();
  return out;
}

/**
 * "Interest on cash | 1% | 2.5% | 3.5%" under "Feature | Basic | Standard | Plus": each cell is read with its row and
 * column names, as "Standard Interest on cash is 2.5%", because a row read whole gives one plan's number to another.
 */
function tableSpans(text: string): Map<number, { end: number; spans: Span[] }> {
  const lines: { text: string; start: number }[] = [];
  let at = 0;
  for (const l of text.split('\n')) {
    lines.push({ text: l, start: at });
    at += l.length + 1;
  }
  const out = new Map<number, { end: number; spans: Span[] }>();
  for (let i = 0; i < lines.length; ) {
    if (!ROW.test(lines[i]!.text) || RULE.test(lines[i]!.text)) {
      i++;
      continue;
    }
    let j = i;
    const block: { text: string; start: number }[] = [];
    while (j < lines.length && (ROW.test(lines[j]!.text) || RULE.test(lines[j]!.text))) {
      if (!RULE.test(lines[j]!.text)) block.push(lines[j]!);
      j++;
    }
    if (block.length >= 2) {
      const head = cells(block[0]!.text, block[0]!.start).map((c) => c.text);
      out.set(block[0]!.start, { end: block[0]!.start + block[0]!.text.length, spans: [] });
      for (const row of block.slice(1)) {
        const cs = cells(row.text, row.start);
        // "1.5% | £15" or "5 users | £28.75" names its row by a number: a worked example, read as written.
        if (/^[£$€]?\s?\d/.test(cs[0]?.text ?? '')) continue;
        const spans: Span[] = [];
        const name = (cs[0]?.text ?? '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
        for (const [k, c] of cs.entries()) {
          if (k === 0 || !/[A-Za-z0-9]/.test(c.text)) continue;
          const col = (head[k] ?? '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
          spans.push({
            text: `${[col, name].filter(Boolean).join(' ')} is ${c.text}`,
            start: c.start,
            end: c.end,
            quote: row.text.trim(),
            col: [col, name].filter(Boolean).join(' '),
            row: name,
          });
        }
        out.set(row.start, { end: row.start + row.text.length, spans });
      }
    }
    i = j;
  }
  return out;
}

/**
 * Splits an answer into sentences. List items and headings count as sentences, because AI answers
 * are often written as bullet points.
 */
export function sentences(text: string): Span[] {
  const out: Span[] = [];
  const table = tableSpans(text);
  let start = 0;
  const push = (end: number) => {
    const raw = text.slice(start, end);
    const lead = raw.length - raw.trimStart().length;
    const t = raw.trim();
    if (/[A-Za-z0-9]/.test(t)) out.push({ text: t, start: start + lead, end: start + lead + t.length });
    start = end;
  };
  for (let i = 0; i < text.length; i++) {
    const row = (i === 0 || text[i - 1] === '\n') && table.get(i);
    if (row) {
      out.push(...row.spans);
      i = row.end;
      start = row.end + 1;
      continue;
    }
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
      // "Three quarters of a percent... no, it is 1%": an ellipsis before a small letter is a pause, not an end.
      if (/\.{2,}$/.test(before) && /^[ \t]+[a-z]/.test(text.slice(i + 1))) continue;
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
  // A table cell's words were put together here, so its parts keep the cell's own positions and quote.
  if (s.quote !== undefined)
    return clauses({ text: s.text, start: 0, end: s.text.length }).map((c) => ({ ...s, text: c.text }));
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

const NEG = new RegExp(
  String.raw`\b(?:not|never|no|none|nothing|neither|nor|without|isn['’]t|aren['’]t|wasn['’]t|doesn['’]t` +
    String.raw`|don['’]t|didn['’]t|cannot|can['’]t|won['’]t|unregulated|unlicensed|unavailable|lacks?` +
    String.raw`|no\s+longer|rather\s+than|instead\s+of)\b`,
  'i',
);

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

const wordCache = new Map<string, RegExp>();

/** A whole-word match for any of the words: any case, except short capitalised words. */
export function anyWord(words: string[]): RegExp {
  // The same lists are matched many times per answer, so each pattern is built once. It has no "g" flag, so it
  // keeps no state between uses.
  const key = words.join('\u0001');
  const hit = wordCache.get(key);
  if (hit) return hit;
  const re = buildAnyWord(words);
  if (wordCache.size > 5000) wordCache.clear();
  wordCache.set(key, re);
  return re;
}

function buildAnyWord(words: string[]): RegExp {
  const parts = words.filter(Boolean).map((w) => {
    if (ACRONYM.test(w)) return escapeRe(w);
    return [...w]
      .map((ch) =>
        /\s/.test(ch)
          ? '\\s+'
          : ch.toLowerCase() !== ch.toUpperCase()
            ? `[${ch.toLowerCase()}${ch.toUpperCase()}]`
            : escapeRe(ch),
      )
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
  /** A length of time, as in "a two-week trial" or "30 days": compared with other lengths in days. */
  time?: 'day' | 'week' | 'month' | 'year';
  /** A bare number said as a rate, as in "39 a month" or "fifteen per user": it can stand for a price. */
  rate?: boolean;
}

const ONES: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const SCALES: Record<string, number> = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };
const DIGIT_WORD = `(?:${[...Object.keys(TENS), ...Object.keys(ONES)].join('|')})`;
const NUM_WORD = `(?:${DIGIT_WORD}|hundred|thousand|million|billion)`;
/**
 * A number written in words: "fifteen", "four hundred", "two thousand five hundred", "a thousand",
 * "one and a half", "half a". Exported so the checks and the pricing-page import read words the same way.
 */
export const NUMBER_WORDS_RE = `(?:(?:a|an)[\\s-]+(?:hundred|thousand|million|billion)|half[\\s-]+(?:a|an)|${DIGIT_WORD})(?:(?:[\\s-]+(?:and[\\s-]+)?)(?:${NUM_WORD}|a[\\s-]+(?:half|quarter)))*`;

/** The value of a number written in words, or nothing when the words are not a number. */
export function numberFromWords(words: string): number | undefined {
  const toks = words
    .toLowerCase()
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);
  if (!toks.length) return undefined;
  let total = 0;
  let part = 0;
  let any = false;
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i]!;
    const next = toks[i + 1];
    // "and" joins parts of one number ("four hundred and fifty", "one and a half"), never two numbers ("two and three").
    if (w === 'and') {
      if (next === 'a' || /^(?:hundred|thousand|million|billion)$/.test(toks[i - 1] ?? '')) continue;
      return undefined;
    }
    if (w === 'half' && (next === 'a' || next === 'an') && i === 0) {
      part += 0.5;
      any = true;
      i++;
      continue;
    }
    if (w === 'a' || w === 'an') {
      if (next === 'half' || next === 'quarter') {
        part += next === 'half' ? 0.5 : 0.25;
        any = true;
        i++;
        continue;
      }
      if (next && next in SCALES) {
        part = part || 1;
        any = true;
        continue;
      }
      return undefined;
    }
    if (w in ONES) part += ONES[w]!;
    else if (w in TENS) part += TENS[w]!;
    else if (w === 'hundred') part = (part || 1) * 100;
    else if (w in SCALES) {
      total += (part || 1) * SCALES[w]!;
      part = 0;
    } else return undefined;
    any = true;
  }
  return any ? total + part : undefined;
}

const MONEY_WORD = '(?:pounds?|quid|dollars?|bucks|euros?|pence|cents?)';
const TIME_WORD = '(?:days?|weeks?|fortnights?|months?|years?)';
const COUNT_WORD =
  '(?:users?|seats?|agents?|members?|people|persons?|teammates?|team\\s+members?|colleagues?' +
  '|employees?|staff|collaborators?|editors?|transfers?|withdrawals?|trades?|transactions?)';
const RATE_AFTER =
  '(?=\\s*(?:(?:a|an|per|each|every)\\s+(?:month|year|week|user|seat|agent|member|person)\\b|monthly\\b|annually\\b|yearly\\b|\\/\\s*(?:mo|month|yr|year)\\b))';
// A number in words counts when a unit follows ("two percent", "nine dollars", "a two-week trial") or it is said
// as a rate ("fifteen a month"), so "one of the best" is never read as 1.
const WORD_AMOUNT = new RegExp(
  `(?<![A-Za-z])(${NUMBER_WORDS_RE})(?:[\\s-]+(per\\s?cent|percent|${MONEY_WORD}|${TIME_WORD}|${COUNT_WORD})\\b|${RATE_AFTER})`,
  'gi',
);

const unitOfWord = (w: string): { unit: Amount['unit']; scale: number; time?: Amount['time'] } => {
  const x = w.toLowerCase();
  if (/cent$/.test(x) && /per\s?cent|percent/.test(x)) return { unit: 'percent', scale: 1 };
  if (/^(?:pence|cents?)$/.test(x)) return { unit: 'money', scale: 0.01 };
  if (/^(?:pounds?|quid|dollars?|bucks|euros?)$/.test(x)) return { unit: 'money', scale: 1 };
  if (/^fortnights?$/.test(x)) return { unit: 'number', scale: 2, time: 'week' };
  const t = /^(day|week|month|year)s?$/.exec(x);
  if (t) return { unit: 'number', scale: 1, time: t[1] as Amount['time'] };
  return { unit: 'number', scale: 1 };
};

/** The currency sign a money word stands for, so "ten pounds" can be written "£10". */
export function signOfMoneyWord(w: string): string {
  const x = w.toLowerCase();
  return /^(?:pounds?|quid|pence)$/.test(x) ? '£' : /^euros?$/.test(x) ? '€' : '$';
}

/** Finds money amounts, percentages and plain numbers in a piece of text, in figures or in words. */
export function amounts(text: string): Amount[] {
  const out: Amount[] = [];
  const re = new RegExp(
    `((?<![A-Za-z])(?:CA|C|AU|A|NZ|SG|S|HK|US|MX|R)\\$|[£$€¥₹])\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k|m|bn|million|billion|thousand)?(?:\\b|(?=ish\\b))|(\\d[\\d,]*(?:\\.\\d+)?)\\s*(%|per\\s?cent|percent)|(?<![\\w.])(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${MONEY_WORD})\\b|(?<![\\w.])(\\d[\\d,]*(?:\\.\\d+)?)(?:(?=[KMGT]B\\b)|(?![\\w%]))`,
    'gi',
  );
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const scale = (s?: string) => {
      const k = (s ?? '').toLowerCase();
      return k === 'k' || k === 'thousand'
        ? 1e3
        : k === 'm' || k === 'million'
          ? 1e6
          : k === 'bn' || k === 'billion'
            ? 1e9
            : 1;
    };
    // "0,5 %" and "€9,99": a comma before one or two digits is a decimal comma, never a thousands mark.
    const num = (s: string) => Number(/^\d+,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, ''));
    if (m[2]) out.push({ value: num(m[2]) * scale(m[3]), unit: 'money', raw: m[0].trim(), index: m.index });
    else if (m[4]) out.push({ value: num(m[4]), unit: 'percent', raw: m[0].trim(), index: m.index });
    else if (m[6])
      out.push({ value: num(m[6]) * unitOfWord(m[7]!).scale, unit: 'money', raw: m[0].trim(), index: m.index });
    else if (m[8]) {
      const after = text.slice(m.index + m[0].length);
      // "Fixed 12 tariff", "Pay in 3", "Pro 2 plan": a number that is part of a name is not an amount.
      const prevWord = /(?:^|[^.!?:;]\s)([A-Z][A-Za-z-]+)\s$/.exec(text.slice(Math.max(0, m.index - 30), m.index));
      if (
        /^\s+(?:tariff|plan|package|bundle|edition|version|series|fix|deal|account|card|saver|bond)s?\b/i.test(after) ||
        (prevWord &&
          !/^(?:The|A|An|It|Its|This|That|And|But|Or|For|From|Up|To|Only|Just|About|Around|Over|Under|With)$/.test(
            prevWord[1]!,
          ))
      )
        continue;
      // "5 million events", "1.2 billion": a scale word after a number is part of it.
      const big = /^\s+(million|billion|thousand)\b/i.exec(after);
      const rest = big ? after.slice(big[0].length) : after;
      const time = /^[\s-]*(day|week|month|year)s?\b/i.exec(rest)?.[1]?.toLowerCase() as Amount['time'] | undefined;
      const rate = new RegExp(`^${RATE_AFTER}`, 'i').test(rest);
      out.push({
        value: num(m[8]) * scale(big?.[1]),
        unit: 'number',
        raw: big ? `${m[0]}${big[0]}`.trim() : m[0].trim(),
        index: m.index,
        ...(time ? { time } : {}),
        ...(rate ? { rate } : {}),
      });
    }
  }
  // Currency codes ("AED 45", "45 SGD") and pence ("45p a day", "24.1p per kWh") are money too. A plain number read
  // inside one of them is dropped, so "24.1p" is never also the number 24.
  const extra: Amount[] = [];
  const CODE = '(?:AED|SAR|SGD|HKD|CAD|AUD|NZD|USD|GBP|EUR|CHF|JPY|INR|ZAR|QAR|KWD|BHD|OMR)';
  for (const c of text.matchAll(
    new RegExp(
      `\\b${CODE}\\s?(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\b|(?<![\\w.$£€])(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s?${CODE}\\b`,
      'g',
    ),
  ))
    extra.push({ value: Number((c[1] ?? c[2])!.replace(/,/g, '')), unit: 'money', raw: c[0].trim(), index: c.index! });
  for (const c of text.matchAll(/(?<![\w.£$€])(\d{1,4}(?:\.\d+)?)p\b(?![\w-])/g))
    extra.push({ value: Math.round(Number(c[1]) * 100) / 10000, unit: 'money', raw: c[0], index: c.index! });
  // "A quarter of a percent", "one tenth of a percent", "half of one percent", "three quarters of a per cent".
  const PART: Record<string, number> = {
    half: 0.5,
    third: 1 / 3,
    quarter: 0.25,
    fifth: 0.2,
    tenth: 0.1,
    quarters: 0.75,
  };
  for (const c of text.matchAll(
    /\b(?:(?:a|one)\s+(half|third|quarter|fifth|tenth)|three\s+(quarters)|(half))\s+of\s+(?:a|one|1)\s+(?:per\s?cent|percent)\b/gi,
  ))
    extra.push({
      value: Math.round(PART[(c[1] ?? c[2] ?? c[3])!.toLowerCase()]! * 1000) / 1000,
      unit: 'percent',
      raw: c[0],
      index: c.index!,
    });
  // "A dozen users", "half a dozen seats", "a single user", "solo users": counts of people said in words.
  for (const c of text.matchAll(
    /\b(?:(half\s+a\s+dozen)|(a\s+dozen)|(?:a\s+)?(single|solo|lone|one\s+single))\s+(?:users?|people|persons?|seats?|members?|accounts?)\b/gi,
  ))
    extra.push({ value: c[1] ? 6 : c[2] ? 12 : 1, unit: 'number', raw: c[0], index: c.index! });
  const inside = (a: Amount) => extra.some((e) => a.index >= e.index && a.index < e.index + e.raw.length);
  const kept = out.filter((a) => !inside(a));
  kept.push(...extra, ...wordAmounts(text).filter((a) => !inside(a)));
  return kept.sort((a, b) => a.index - b.index);
}

// "Half off", "half price", "a quarter off": a share said in words, which is a percentage.
const SHARE_OFF = /\b(?:(half)|(?:a\s+)?(third|quarter))(?:[\s-]+(?:off|price)\b)/gi;
// "One dollar fifty", "two pounds and twenty pence", "three euros 50": money said in words with its smaller part.
const MONEY_AND_CENTS = new RegExp(
  `(?<![A-Za-z])(${NUMBER_WORDS_RE}|\\d+)[\\s-]+(dollars?|bucks|pounds?|quid|euros?)[\\s-]+(?:and[\\s-]+)?(${NUMBER_WORDS_RE}|\\d{1,2})(?:[\\s-]+(?:cents?|pence|p))?\\b`,
  'gi',
);

/** Money said in words with its smaller part, such as "one dollar fifty", as a value. */
export function moneyAndCents(text: string): { value: number; raw: string; index: number; unit: string }[] {
  const out: { value: number; raw: string; index: number; unit: string }[] = [];
  for (const m of text.matchAll(MONEY_AND_CENTS)) {
    const whole = /^\d/.test(m[1]!) ? Number(m[1]) : numberFromWords(m[1]!);
    const part = /^\d/.test(m[3]!) ? Number(m[3]) : numberFromWords(m[3]!);
    if (whole === undefined || part === undefined || part >= 100 || !Number.isInteger(part)) continue;
    out.push({ value: whole + part / 100, raw: m[0].trim(), index: m.index!, unit: m[2]! });
  }
  return out;
}

/** Amounts written in words, such as "a thirty-day trial", "two percent", "a thousand pounds" or "fifteen a month". */
function wordAmounts(text: string): Amount[] {
  const out: Amount[] = [];
  for (const m of text.matchAll(SHARE_OFF))
    out.push({
      value: m[1] ? 50 : m[2]!.toLowerCase() === 'third' ? 33.33 : 25,
      unit: 'percent',
      raw: m[0].trim(),
      index: m.index!,
    });
  const cents = moneyAndCents(text);
  for (const c of cents) out.push({ value: c.value, unit: 'money', raw: c.raw, index: c.index });
  const inCents = (i: number) => cents.some((c) => i >= c.index && i < c.index + c.raw.length);
  for (const m of text.matchAll(WORD_AMOUNT)) {
    const value = numberFromWords(m[1]!);
    if (value === undefined || inCents(m.index!)) continue;
    if (!m[2]) {
      out.push({ value, unit: 'number', raw: m[0].trim(), index: m.index!, rate: true });
      continue;
    }
    const u = unitOfWord(m[2]);
    out.push({
      value: value * u.scale,
      unit: u.unit,
      raw: m[0].trim(),
      index: m.index!,
      ...(u.time ? { time: u.time } : {}),
    });
  }
  return out;
}

/**
 * The text with every number written in words turned into figures, for reading a pricing page: "a thousand pounds"
 * becomes "£1,000", "two percent" becomes "2%" and "a thirty-day trial" becomes "a 30-day trial".
 */
export function wordsToFigures(text: string): string {
  // "one dollar fifty" is "$1.50", and "half off" is "50% off", "a quarter off" is "25% off".
  for (const c of moneyAndCents(text).reverse())
    text = `${text.slice(0, c.index)}${signOfMoneyWord(c.unit)}${c.value.toFixed(2)}${text.slice(c.index + c.raw.length)}`;
  text = text
    .replace(/\bhalf[\s-]+off\b/gi, '50% off')
    .replace(/\ba\s+quarter[\s-]+off\b/gi, '25% off')
    .replace(/\ba\s+third[\s-]+off\b/gi, '33% off');
  const digits = text.replace(
    new RegExp(`(?<![\\w.£$€])(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${MONEY_WORD})\\b`, 'gi'),
    (all: string, n: string, unit: string) => {
      const u = unitOfWord(unit);
      const v = Number(n.replace(/,/g, '')) * u.scale;
      return `${signOfMoneyWord(unit)}${v.toLocaleString('en-GB', { minimumFractionDigits: u.scale < 1 || !Number.isInteger(v) ? 2 : 0, maximumFractionDigits: 2 })}`;
    },
  );
  return digits.replace(WORD_AMOUNT, (all: string, words: string, unit?: string) => {
    const value = numberFromWords(words);
    if (value === undefined) return all;
    const n = value.toLocaleString('en-GB', { maximumFractionDigits: 2 });
    if (!unit) return n;
    const u = unitOfWord(unit);
    if (u.unit === 'percent') return `${n}%`;
    if (u.unit === 'money') {
      const v = (value * u.scale).toLocaleString('en-GB', {
        minimumFractionDigits: u.scale < 1 ? 2 : 0,
        maximumFractionDigits: 2,
      });
      return `${signOfMoneyWord(unit)}${v}`;
    }
    const sep = /-/.test(all.slice(words.length, all.length - unit.length)) ? '-' : ' ';
    return `${n}${sep}${unit}`;
  });
}

/** A length of time in days, so "two weeks" and "14 days" are the same length. */
export function inDays(value: number, time: NonNullable<Amount['time']>): number {
  return value * (time === 'day' ? 1 : time === 'week' ? 7 : time === 'month' ? 30 : 365);
}

export interface Count {
  value: number;
  /** How the count is hedged: "over 30" is more, "under 30" is less, "up to 30" is at most, "about 30" is about. */
  qualifier: 'exact' | 'more' | 'less' | 'atMost' | 'about';
  raw: string;
  index: number;
}

// "A hundred and forty currencies" and "one hundred and twenty" are counts too (added after the thirteenth review).
const COUNT_NUMBER = `(\\d[\\d,]*|(?:half\\s+)?a\\s+dozen|(?:(?:a|an)[\\s-]+(?:hundred|thousand)|${Object.keys(TENS).join('|')}|${Object.keys(ONES).join('|')})(?:[\\s-]+(?:and[\\s-]+)?${NUM_WORD})*)`;
const COUNT_HEDGE =
  '(more\\s+than|over|at\\s+least|upwards\\s+of|fewer\\s+than|less\\s+than|under|up\\s+to' +
  '|as\\s+many\\s+as|around|about|roughly|nearly|almost|approximately|some)';

/** Counts of a thing, in figures or words: "12 currencies", "over forty currencies", "about 1,000 supported currencies". */
export function countsOf(text: string, nouns: string[]): Count[] {
  if (!nouns.length) return [];
  const noun = anyWord(nouns).source;
  const re = new RegExp(
    `(?:\\b${COUNT_HEDGE}\\s+)?(?<![\\w.,])${COUNT_NUMBER}\\s+(?:(?:different|supported|major|main|other|global|world|foreign|local)\\s+){0,2}${noun}`,
    'gi',
  );
  const out: Count[] = [];
  for (const m of text.matchAll(re)) {
    const value = /^\d/.test(m[2]!)
      ? Number(m[2]!.replace(/,/g, ''))
      : /dozen$/i.test(m[2]!)
        ? /^half/i.test(m[2]!)
          ? 6
          : 12
        : numberFromWords(m[2]!);
    if (value === undefined || !Number.isFinite(value)) continue;
    const h = (m[1] ?? '').toLowerCase().replace(/\s+/g, ' ');
    const qualifier = !h
      ? 'exact'
      : /^(?:more than|over|at least|upwards of)$/.test(h)
        ? 'more'
        : /^(?:fewer than|less than|under)$/.test(h)
          ? 'less'
          : /^(?:up to|as many as)$/.test(h)
            ? 'atMost'
            : 'about';
    out.push({ value, qualifier, raw: m[0].trim(), index: m.index! });
  }
  return out;
}

const URL_RE = new RegExp(
  String.raw`\bhttps?:\/\/[^\s)\]>"']+|\b(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.` +
    String.raw`(?:com|co\.uk|org|io|net|gov\.uk|gov|uk|eu|ai|app|finance)(?:\/[^\s)\]>"']*)?`,
  'gi',
);

/** Web addresses in the answer, without trailing punctuation. */
// Words that make a bare "name.com" a source the answer points to: "according to fernwick.com", "(source: x.io)".
const CITE_BEFORE = /(?:according\s+to|sources?\s*:?|see|visit|via|check|read|from|per|\(|\[)\s*(?:the\s+)?$/i;

/**
 * The links and sources in an answer. A full link, a "www." address or one with a path always counts. A bare
 * "monday.com" is often just a product's name, so it counts only where the answer points to it as a source.
 */
export function urls(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(URL_RE)) {
    const u = m[0].replace(/[.,;:!?]+$/, '');
    const bare = !/^(?:https?:\/\/|www\.)/i.test(u) && !u.includes('/');
    if (bare && !CITE_BEFORE.test(text.slice(Math.max(0, m.index! - 30), m.index!))) continue;
    out.push(u);
  }
  return [...new Set(out)];
}

export function hostOf(u: string): string {
  return u
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split(/[/?#]/)[0]!
    .toLowerCase();
}

// Plan names that read as names, and places, keep their capital mid-sentence: "the Pro plan price".
const KEEP_CAPITAL = new RegExp(
  String.raw`^(?:pro|plus|max|ultra|metal|lite|gold|silver|platinum|elite|prime|europe|european|america` +
    String.raw`|american|britain|british|england|scotland|wales|ireland|irish)$`,
  'i',
);

/** A label that is one capitalised plan name and its price, such as "Studio price" or "Team plan cost". */
export const PLAN_PRICE = new RegExp(
  String.raw`^[A-Z][a-z][\w-]*(?:\s+[A-Z0-9][\w-]*){0,2}(?:\s+(?:plan|tier))?\s+` +
    String.raw`(?:price|pricing|cost|subscription)(?:\s+in\s+(?:the\s+)?[A-Z][\w ]*)?$`,
);

/** The brand name or alias a label starts with, as the brand writes it, or nothing. */
export function nameAtStart(label: string, names: string[]): string | undefined {
  const t = label.trim();
  return names
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .find((n) => new RegExp(`^${escapeRe(n.trim()).replace(/\s+/g, '\\s+')}(?![A-Za-z0-9])`, 'i').test(t));
}

/**
 * A label as it reads inside a sentence. "Sending money abroad fee" becomes "sending money abroad fee", but a label
 * that starts with the brand, an abbreviation such as FSCS, a plan name such as Pro, or two capitalised words such
 * as "Visa Debit fee" keeps its capitals.
 */
export function labelMidSentence(label: string, names: string[] = []): string {
  const t = label.trim();
  const name = nameAtStart(t, names);
  if (name)
    return `${name.trim()}${t.slice(t.match(new RegExp(`^${escapeRe(name.trim()).replace(/\s+/g, '\\s+')}`, 'i'))![0].length)}`;
  const first = /^[A-Za-z][\w'’-]*/.exec(t)?.[0];
  if (!first || /[A-Z]/.test(first.slice(1)) || /\d/.test(first) || KEEP_CAPITAL.test(first)) return t;
  // A plan's price is named by the plan, and the brand writes the plan with a capital: "the Team price", "the Solo plan price".
  if (PLAN_PRICE.test(t)) return t;
  const second = t.slice(first.length).trim().split(/\s+/)[0] ?? '';
  if (/^[A-Z][a-z]/.test(first) && /^[A-Z][a-z]/.test(second)) return t;
  // "Fibre 100 speed", "Plan 2 fee": a capitalised word with a number after it is a product name.
  if (
    /^[A-Z][a-z]/.test(first) &&
    /^\d/.test(second) &&
    !/^(?:fixed|variable|standard|basic|annual|monthly|weekly|first|next|last|top|minimum|maximum|over|under|up|all|any|each|every)$/i.test(
      first,
    )
  )
    return t;
  return first.charAt(0).toLowerCase() + t.slice(1);
}

/** "the Pennywick Plus price" for a label that already names the brand, "the Pennywick sending money abroad fee" for one that does not. */
export function brandLabel(brand: string, label: string, aliases: string[] = []): string {
  const names = [brand, ...aliases];
  return nameAtStart(label, names) ? labelMidSentence(label, names) : `${brand} ${labelMidSentence(label, names)}`;
}

// Short words that turn up in almost any English text, and in few other languages.
const ENGLISH_WORDS = new Set(
  'the and is are to of a in for you your it with on can per this that be not or as at by from have has we our they their will what which how there no yes'.split(
    ' ',
  ),
);

/**
 * Whether a text looks like English, which is the only language the checks read. A short text, or one that is mostly
 * numbers, is given the benefit of the doubt. Text that is mostly in another alphabet, or has almost none of the
 * small English words, is not.
 */
export function looksEnglish(text: string): boolean {
  // Scripts written without spaces, such as Japanese, are told by their letters, not their words.
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length >= 20 && letters.filter((c) => /\p{Script=Latin}/u.test(c)).length < letters.length * 0.6)
    return false;
  const all = text.match(/\p{L}+/gu) ?? [];
  if (all.length < 12) return true;
  const latin = all.filter((w) => /^[\p{Script=Latin}]+$/u.test(w));
  if (latin.length < all.length * 0.6) return false;
  const common = latin.filter((w) => ENGLISH_WORDS.has(w.toLowerCase())).length;
  return common >= latin.length * 0.08;
}

// First words too common to stand for a brand on their own: "Royal" in "Royal Mint", "First" in "First Direct".
const COMMON_FIRST = new RegExp(
  String.raw`^(?:The|First|New|Royal|Global|United|National|General|American|British|English|European` +
    String.raw`|International|Open|Smart|Green|Blue|Red|Black|White|Gold|Silver|Bank|Money|Pay|Cash|Card` +
    String.raw`|Capital|Trust|Direct|Digital|Simple|Easy|Fast|Instant|Secure|Safe|Best|Good|Great|Little|Big` +
    String.raw`|Home|Family|Health|Food|Fresh|Kitchen|Coin|Crypto|Wealth|Invest|Save|Plus|Pro|Premium)$`,
);

/**
 * The first word of a brand's name when that word is its own, so "Bramblecote" stands for "Bramblecote Broadband"
 * and "Hollowmere" for "Hollowmere Money". A common first word such as "Royal" or "First", a word that is already
 * one of the names, and a word a rival's name starts with never stand for the brand.
 */
export function shortName(name: string, names: string[], rivals: string[] = []): string | undefined {
  const first = /^([A-Z][a-z][\w-]{2,})\s+\S/.exec(name.trim())?.[1];
  if (!first || COMMON_FIRST.test(first)) return undefined;
  if (names.some((n) => n.trim().toLowerCase() === first.toLowerCase())) return undefined;
  if (rivals.some((c) => c.trim().split(/\s+/)[0] === first)) return undefined;
  return first;
}
