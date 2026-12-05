// Tables, column places, headings and the label each figure gets.
import { placeLabel, placeMentions } from '../../src/core/variants.js';
import { junkLabel } from './facts.js';
import { MONEY, PERCENT, FILLER, TRAILING, LIMIT_WORDS, tidy, words } from './extract-text.js';
import { PLACE_START } from './extract-brand.js';

/** The cells of a table row written with pipes or tabs, or undefined when the line is not a row. */
function cells(line: string): string[] | undefined {
  if (!/\|/.test(line)) return undefined;
  const parts = line
    .replace(/^\s*\|/, '')
    .replace(/\|\s*$/, '')
    .split('|')
    .map((c) => c.replace(/[*_`]+/g, '').trim());
  return parts.length >= 2 ? parts : undefined;
}
const RULE_ROW = /^[\s|:-]+$/;
// A column of prices paid every month, and one of prices billed for the year.
export const MONTHLY_COL = /\b(?:monthly|per\s+month|a\s+month|\/\s*mo(?:nth)?|price|cost|fee)\b/i;
export const ANNUAL_COL = /\b(?:annual(?:ly)?|yearly|per\s+year|billed\s+(?:annually|yearly))\b/i;

export interface TableRow {
  name: string;
  cells: { header: string; text: string }[];
}

/**
 * A table pasted from a page, as markdown pipes, tabs or HTML cells: a header row, then rows that each start with
 * a name. Read by column header, so "Growth | $49 / month | 500,000 / month" is the Growth price and the Growth
 * events, and never one long label that runs across the cells.
 */
export function readTable(lines: string[], at: number): { end: number; head: string[]; rows: TableRow[] } | undefined {
  const head = cells(lines[at] ?? '');
  if (!head || head.length < 2 || RULE_ROW.test(lines[at]!)) return undefined;
  // " | UK | Ireland | US" with no outer pipes leaves the name column's header blank: keep it, so columns line up.
  const first = cells(lines[at + 1] ?? '') ?? cells(lines[at + 2] ?? '');
  if (first && first.length === head.length + 1 && /^\s*\|/.test(lines[at]!) && !/\|\s*$/.test(lines[at]!))
    head.unshift('');
  const rows: TableRow[] = [];
  let end = at + 1;
  for (; end < lines.length; end++) {
    const l = lines[end]!;
    if (RULE_ROW.test(l) && /-/.test(l)) continue;
    const c = cells(l);
    if (!c || Math.abs(c.length - head.length) > 1) break;
    if (c[0]) rows.push({ name: c[0], cells: c.slice(1).map((text, i) => ({ header: head[i + 1] ?? '', text })) });
  }
  return rows.length ? { end, head, rows } : undefined;
}

/** The place a column header names, written as a sentence would ("the US", "South Korea"), or nothing. */
function columnPlace(header: string): string | undefined {
  const h = header.replace(/[*_`]+/g, '').trim();
  if (!h || /\d/.test(h)) return undefined;
  // "Europe" is wider than the EU, so a column headed Europe keeps its own word.
  if (/^europe$/i.test(h)) return 'Europe';
  const known = placeLabel(h);
  // "South Wales" or "North West" names a region: keep the header whole rather than the country inside it.
  const m = placeMentions(h)[0];
  if (known && m && (m.at > 0 || m.end < h.length) && !/^the\s/i.test(h)) return h;
  if (known && h.split(/\s+/).length <= 3) return known;
  if (/^rest\s+of\s+(?:the\s+)?world$/i.test(h)) return 'the rest of the world';
  return PLACE_START.test(h) && h.split(/\s+/).length <= 3 ? h : undefined;
}
// Parts of a country named by direction, which a sentence writes with "the": "the North West", "the East Midlands".
const COMPASS =
  /^(?:(?:North|South|East|West)(?:[\s-]+(?:North|South|East|West))?|(?:East|West)\s+Midlands|Midlands)$/i;
// A name that may be a city or region the place list does not know: "Manchester", "Yorkshire and the Humber".
const CAPITAL_NAME = /^[A-Z][\w'’-]*(?:\s+(?:[A-Z][\w'’-]*|and|the|of|&)){0,4}$/;

/** How a place in a header or row is written in a sentence: "the UK", "the North West", "Leeds". */
export function placeWord(text: string, loose = true): string | undefined {
  const h = text
    .replace(/[*_`]+/g, '')
    .replace(/\s*\([^()]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!h) return undefined;
  if (COMPASS.test(h)) return `the ${h}`;
  return columnPlace(h) ?? (loose && CAPITAL_NAME.test(h) ? h : undefined);
}

/** A table whose columns, after the name column, are places: "Plan | UK | Ireland | US", "Package | Manchester | Greater London". */
export function placeColumns(t: { head: string[] }): boolean {
  const cols = t.head.slice(1).filter((h) => h.trim());
  const known = cols.filter((h) => placeWord(h, false)).length;
  if (cols.length < 2) return false;
  if (known >= Math.max(2, cols.length - 1)) return true;
  // Cities and regions the list does not know count when at least half the columns are known places.
  return known >= 2 && known * 2 >= cols.length && cols.every((h) => placeWord(h));
}

// The header over the place column of a table of prices by place: "Region | Free | Plus monthly".
const PLACE_HEAD = new RegExp(
  String.raw`^(?:regions?|countr(?:y|ies)|markets?|locations?|territor(?:y|ies)|areas?|cit(?:y|ies)|towns?` +
    String.raw`|destinations?|zones?|states?|provinces?|branch(?:es)?)$`,
  'i',
);

/** A table whose rows are places: the header over its name column names places, or every row starts with one. */
export function placeTable(t: { head: string[]; rows: TableRow[] }): boolean {
  if (PLACE_HEAD.test(t.head[0]?.replace(/[*_`]+/g, '').trim() ?? '')) return true;
  return t.rows.length >= 2 && t.rows.every((r) => placeMentions(r.name).length > 0);
}

/**
 * A name made only of a place and a price word, such as "Euro countries price" or "The UK price", which names no
 * plan or product: a price is never named after a place alone.
 */
export function placeOnly(label: string): boolean {
  const rest = label
    .replace(/\([^()]*\)/g, ' ')
    .replace(/\b(?:the|in|for|prices?|pricing|fees?|costs?|charges?)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!rest) return false;
  const ms = placeMentions(rest);
  if (!ms.length) return false;
  let left = rest;
  for (const m of [...ms].reverse()) left = left.slice(0, m.at) + left.slice(m.end);
  return !/[a-z]/i.test(left);
}

// "The old US monthly price of $14.99", "a former Plus price of £9": an old value, with words that say which row.
export const OLD_LEAD = new RegExp(
  String.raw`\b(?:old|older|former|previous|earlier|original|retired|legacy)\s+((?:[\w-]+\s+){0,4}?)` +
    String.raw`(?:prices?|fees?|rates?|costs?|charges?)\s*(?:of|was|were|is|:)?\s*$`,
  'i',
);
// "$14.99 has been retired", "£9 is no longer offered": the same, said after the number.
export const OLD_AFTER = new RegExp(
  String.raw`^\s*(?:[\w-]+\s+){0,3}?(?:(?:has|have|had)\s+been\s+` +
    String.raw`(?:retired|withdrawn|discontinued|replaced|dropped|phased\s+out)` +
    String.raw`|(?:is|are)\s+no\s+longer\s+(?:offered|available|charged|current))\b`,
  'i',
);

/** A short heading line, such as a plan name above its price. */
// A bullet, a line with brackets such as "SSO/SAML (Enterprise only)" and a question are never headings for a number.
export const isHeading = (s: string) =>
  !!s &&
  (words(s) <= 4 || (/^#{1,6}\s/.test(s) && words(s) <= 8)) &&
  !MONEY.test(s) &&
  !PERCENT.test(s) &&
  /[a-z]/i.test(s) &&
  !/[.!?]$/.test(s) &&
  !/^\s*[-*\u2022]\s/.test(s) &&
  !/[()?]/.test(s) &&
  !/\|/.test(s);

/**
 * Tidies a name taken from the words before a number: "A carry-on bag price" is "Carry-on bag price", "Per kWh with
 * a standing charge" is "Standing charge", "Income of at least" is "Minimum income". A name that starts with a word
 * no price is named by ("It fee", "About fee", "When both prices rose by price") is not a name, so the row is left out.
 */
export function tidyLabel(lab: string): string {
  let l = lab.trim();
  if ((l.match(/\(/g)?.length ?? 0) !== (l.match(/\)/g)?.length ?? 0)) l = l.replace(/[()]/g, ' ');
  l = l.replace(/\s+/g, ' ').trim();
  const withA = /\b(?:with|has|have|had)\s+(?:a|an)\s+(.+)$/i.exec(l);
  if (withA) l = withA[1]!;
  const offers = /^[A-Z][\w-]*(?:\s+[A-Z][\w-]*){0,2}\s+(?:offers|sells|provides)\s+(.+)$/.exec(l);
  if (offers) l = offers[1]!;
  const least = /^(.+?)\s+of\s+at\s+least(?:\s+(?:price|fee))?$/i.exec(l);
  if (least) l = `Minimum ${least[1]!.toLowerCase()}`;
  // "After that a late fee", "So the monthly price": a linking word before the thing priced is not part of its name.
  l = l.replace(
    new RegExp(
      String.raw`^(?:so|then|next|also|plus|otherwise|instead|now|after\s+(?:that|this|which)` +
        String.raw`|after\s+(?:\d+|a|one|two|three)\s+(?:days?|weeks?|months?|years?))\s*,?\s+(?=(?:a|an|the` +
        String.raw`|every|each|any|our|your)\s)`,
      'i',
    ),
    '',
  );
  l = l.replace(/^(?:a|an|the|every|each|any|our|your)\s+/i, '');
  l = l.replace(/\s+(?:runs|costs?|is|are|applies|starts)(?=\s+(?:price|fee)$|$)/i, '');
  if (
    /^(?:it|its|about|on|when|have|has|had|so|which|that|this|there|they|we|then|second|third|fourth|both|also|per)\b/i.test(
      l,
    )
  )
    return '';
  if (junkLabel(l)) return '';
  return l.replace(/^\w/, (c) => c.toUpperCase());
}

// Things a free allowance counts: "Free ATM withdrawals", "Free transfers".
const FREE_COUNT = new RegExp(
  String.raw`^free\s+(?:[\w-]+\s+){0,3}?(?:withdrawals?|transfers?|payments?|transactions?|swaps?|exchanges?` +
    String.raw`|trades?|deliveries|returns|top-?ups?|ATM|cash|spending)\b`,
  'i',
);

export function label(before: string, heading: string, what: string): string {
  let b = tidy(before);
  while (FILLER.test(b)) b = b.replace(FILLER, '');
  // Strip verbs and limit words from the end, so the label is the thing being priced or limited.
  for (let changed = true; changed; ) {
    changed = false;
    const lim = LIMIT_WORDS.exec(` ${b}`);
    if (lim) {
      b = ` ${b}`.slice(0, lim.index).trim();
      if (what === 'price') what = 'limit';
      changed = true;
    }
    const t = TRAILING.exec(` ${b}`);
    if (t) {
      b = ` ${b}`.slice(0, t.index).trim();
      changed = true;
    }
  }
  b = tidy(b);
  // "Accidental damage is an optional add-on at £4" is the accidental damage price.
  b = b.replace(/\s+(?:is|are)\s+(?:an?\s+)?(?:optional\s+)?(?:add-?ons?|extras?|upgrades?)(?:\s+at)?$/i, '');
  // "£2.50 a month for each bike valued up to £1,500": words that start with the period are not a name.
  if (/^(?:a|per|each)\s+(?:month|year|week|day)\b/i.test(b)) return '';
  // "Billed annually: Starter at $12": the words before the colon say how it is billed, not what is priced.
  const colon = b.lastIndexOf(':');
  if (colon >= 0 && /[a-z]/i.test(b.slice(colon + 1))) b = tidy(b.slice(colon + 1));
  // "The first 50 seats cost $29 each" is a band of a price named elsewhere.
  if (/^(?:the\s+)?first\b/i.test(b)) return '';
  // "Delivery is tiered by order total: $6" is the delivery price.
  b = b.replace(/\s+(?:is|are)\s+(?:tiered|banded|priced|charged|set)\b.*$/i, '');
  // "Your investments are protected by the FSCS up to £85,000" is the FSCS limit for investments.
  const scheme = new RegExp(
    String.raw`\b(?:(?:protected|covered|insured)\s+(?:by|under)\s+(?:the\s+)?|(?=(?:FSCS|FDIC|SIPC|NCUA` +
      String.raw`|CDIC)[\s-]+(?:insured|protected|covered|protects|covers|insures)\b))(FSCS|FDIC|SIPC|NCUA` +
      String.raw`|CDIC|Financial\s+Services\s+Compensation\s+Scheme` +
      String.raw`|Federal\s+Deposit\s+Insurance\s+Corporation` +
      String.raw`|Securities\s+Investor\s+Protection\s+Corporation` +
      String.raw`|National\s+Credit\s+Union\s+Administration|Canada\s+Deposit\s+Insurance\s+Corporation)\b`,
    'i',
  ).exec(b);
  const SCHEME_SHORT: Record<string, string> = {
    financial: 'FSCS',
    federal: 'FDIC',
    securities: 'SIPC',
    national: 'NCUA',
    canada: 'CDIC',
  };
  if (scheme && what === 'limit')
    return `${(SCHEME_SHORT[scheme[1]!.split(/\s+/)[0]!.toLowerCase()] ?? scheme[1]!).toUpperCase()} ${/\binvest/i.test(b) ? 'investment ' : /\b(?:deposit|saving)/i.test(b) ? 'deposit ' : ''}limit`;
  // "Billing monthly adds $3 per seat" is the extra for paying monthly.
  const billing = /^(?:billing|paying|paid|billed)\s+(monthly|annually|yearly)\s+(?:adds|costs|is)\b/i.exec(b);
  if (billing) return `${billing[1]!.charAt(0).toUpperCase()}${billing[1]!.slice(1).toLowerCase()} billing extra`;
  // "Withdrawals are free up to $500" is the free withdrawals limit.
  const free = /^(.+?)\s+(?:is|are)\s+free$/i.exec(b);
  if (free && what === 'limit') b = `Free ${free[1]!.charAt(0).toLowerCase()}${free[1]!.slice(1)}`;
  // "0.4% over £20,000": a lone "over" or "from" is not the name of anything.
  if (/^(?:over|above|under|below|beyond|from|to|after|until|past)$/i.test(b)) b = '';
  // "Minimum deposit" and "Free withdrawals limit" already say what the number is.
  const named = new RegExp(
    String.raw`\b(?:price|fee|cost|rate|interest|limit|charge|minimum|maximum|allowance|deposit|balance|cap` +
      String.raw`|threshold|excess|deductible|payout|discount|bonus|cashback|rebate|reward|commission|spread` +
      String.raw`|markup|APR|AER|APY)\b`,
    'i',
  );
  // "Add a landline: £8" is the landline price.
  b = b.replace(/^(?:add|get|choose|pick|buy|upgrade\s+to|switch\s+to)\s+(?:an?\s+|the\s+)?(?=[a-z])/i, '');
  // "Free ATM withdrawals: £200 a month" is a free allowance, a limit, never a price.
  if (what === 'price' && FREE_COUNT.test(b)) return `${b} limit`;
  if (b && words(b) <= 6 && /[a-z]/i.test(b)) return named.test(b) ? b : `${b} ${what}`;
  // "If you miss a payment we charge a late fee of £6": a long lead-in still ends in the name of the charge.
  const tail = new RegExp(
    String.raw`(?:^|\s)((?:(?!we\b|you\b|they\b|it\b|charge\b|charges\b|pay\b|is\b|are\b|a\b|an\b` +
      String.raw`|the\b)[\w-]+\s+){0,2}(?:fee|charge|price|rate|cost|limit|deposit|excess|premium|APR|AER` +
      String.raw`|APY))\s*$`,
    'i',
  ).exec(b);
  if (b && tail) return tail[1]!.trim();
  if (heading)
    return /\b(?:price|fee|cost|rate|interest|limit|charge)\b/i.test(heading) ? heading : `${heading} ${what}`;
  return '';
}
