// "Paste your pricing page": pulls the facts a pricing, about or legal page states plainly (prices, trial
// lengths, rates, regulators, protection schemes, where it is available) into the facts form. It only
// suggests: every row it adds is shown for the person to check before anything is compared with it.
import { RISKY_CATEGORIES } from '../../src/core/types.js';
import type { Category } from '../../src/core/types.js';
import { CONDITION, ENTITY, PROTECTION_NAMES, REGULATOR_NAMES, regulatorsIn } from '../../src/core/engine.js';
import { anyWord, wordsToFigures } from '../../src/core/text.js';
import { placeLabel, placeMentions, placeVariants } from '../../src/core/variants.js';
import { junkLabel, REGULATORS, SCHEMES } from './facts.js';

export { junkLabel };
import type { FactForm, FigureRow, MarketRow, ProductRow, ProtRow, RegRow } from './facts.js';

export interface Extracted {
  figures: FigureRow[];
  products: ProductRow[];
  markets: MarketRow[];
  regulation: RegRow[];
  protection: ProtRow[];
  /**
   * The kind of firm the text suggests, from words it uses about itself, never from what it says it does not do.
   * Only a guess: show it to the person to confirm.
   */
  category?: Category;
  domain?: string;
  /** The brand's name, when the text names it clearly. */
  name?: string;
  /** What the brand says it is, after "is": "invoicing software for freelancers and small agencies". */
  about?: string;
  /** The page warns that customers can lose money, or the firm is a kind where they can: tick "Customers can lose money". */
  risky?: boolean;
  /** The page's own risk warning, for the risk sentence. */
  riskNote?: string;
  /** Other companies the page names, such as a lookalike it says not to confuse with the brand. */
  rivals?: string[];
}

// A risk warning on the page: "you could lose", "capital at risk", "prepared to lose all the money you invest".
const RISK_WARNING = /\b(?:you\s+(?:could|can|may|might)\s+(?:lose|get\s+back\s+less)|capital\s+(?:is\s+)?at\s+risk|your\s+capital\s+is\s+at\s+risk|prepared\s+to\s+lose|(?:could|can|may)\s+lose\s+(?:some\s+or\s+)?all\s+(?:of\s+)?(?:the|your)\s+money|value\s+of\s+(?:your\s+)?investments?\s+can\s+(?:go\s+down|fall)|high[- ]risk\s+investment)\b/i;

// Commas only inside a number, so "Free: $0, up to 3 agents" reads $0, not "$0,".
// "24.8p per kWh" and "5c a minute" are prices in pence and cents.
const MONEY = /(?:(?:(?<![A-Za-z])(?:CA|C|AU|A|NZ|SG|S|HK|US|MX|R)\$|[£$€¥₹])\s?\d+(?:,\d{3})*(?:\.\d+)?(?:\s?(?:k|m|bn)\b)?|\d+(?:,\d{3})*(?:\.\d+)?\s?(?:GBP|USD|EUR|AED|SAR|SGD|HKD|CAD|AUD|NZD|CHF|JPY|INR|ZAR|QAR)\b|\b(?:AED|SAR|SGD|HKD|CAD|AUD|NZD|CHF|JPY|INR|ZAR|QAR)\s?\d+(?:,\d{3})*(?:\.\d+)?|(?<![\w.£$€])\d{1,3}(?:\.\d+)?p\b(?=\s*(?:per|a|an|each|\/|for|to)\b|\s*$))/i;
const PERCENT = /\d+(?:\.\d+)?\s?%/;
const PRICE_FOR = new RegExp(`(${MONEY.source})\\s+(?:a|an|per)\\s+(month|year|week|day)\\s+for\\s+([a-z][a-z\\s-]{2,50}?)(?=\\s*(?:,|\\band\\b|\\bbased\\b|\\bon\\b|[.;]|$))`, 'gi');
const CHANGE_ANY = new RegExp(`\\b(?:rose|went(?:\\s+up|\\s+down)?|increased|fell|dropped|changed|moved|jumped|climbed|(?:was|were)\\s+(?:raised|cut|reduced|lowered|increased))\\s+from\\s+(${MONEY.source}|${PERCENT.source})\\s+to\\s+(${MONEY.source}|${PERCENT.source})`, 'gi');
// What a price is counted by: "per agent per month", "a seat", "each per month". After "per", any noun counts
// ("per practitioner", "per stylist"); after "a", "an" or "each" only these words do, so "$9 a great deal" keeps no unit.
const UNIT = '(?:user|seat|member|person|agent|editor|employee|practitioner|clinician|provider|therapist|stylist|teacher|student|driver|vehicle|site|store|shop|location|branch|venue|room|licen[cs]e|host|device|contact|admin|account|month|mo|year|yr|annum|week|day|trade|transaction|transfer|withdrawal|payment|order|message|text|reminder|sms|booking|appointment|invoice|call|minute|hour|session|project|workspace|team)s?';
const COUNT_STOP = '(?!(?:cent|centum|the|a|an|and|or|which|with|for|of|in|on|to|plan|tier)\\b)';
const PER = new RegExp(
  `^\\s*(?:(?:(?:per\\s+(?:extra\\s+|additional\\s+)?\\d[\\d,]*\\s+(?:extra\\s+|additional\\s+)?[a-z]{3,}|per\\s+(?:cubic|square|insured|eligible|qualifying)\\s+[a-z]{3,}|per\\s+(?:active\\s+|additional\\s+|extra\\s+)?(?:${UNIT}|${COUNT_STOP}[a-z]{3,}(?<!ly))|(?:a|an|each)\\s+${UNIT})\\b\\s*|each\\b\\s*)+|(?:monthly|annually|yearly)\\b|AER\\b|APR\\b|gross\\b|p\\.a\\.)`,
  'i',
);
// "plus" joins two amounts, but "Plus costs £4.99" names the Plus plan, so only the small word is dropped.
const FILLER = /^(?:[Ff]rom|[Jj]ust|[Oo]nly|[Ss]tarting at|[Ss]tarts at|[Nn]ow|[Ww]as|[Tt]hen|[Bb]illed|[Pp]ay|[Ss]ave|[Gg]et|[Ff]or|[Aa]nd|[Oo]r|plus|[Ww]ith|[Ii]s|[Aa]re|[Cc]osts?|[Aa]t|[Oo]ur|[Tt]he|[Yy]our)\b\s*/;
// Verbs and joining words at the end of the words before a number: "Pennywren Plus costs" is "Pennywren Plus".
const TRAILING = /\s+(?:costs?|is|are|was|will\s+cost|at|from|for|only|just|now|of|to|starts?\s+at|starting\s+at|priced\s+at|set\s+at|charged\s+at|comes?\s+in\s+at|pays?|earns?|gets?|get|offers?|gives?)\s*$/i;
// Words that make the number a limit: "Free ATM withdrawals up to £400".
const LIMIT_WORDS = /\s+(?:up\s+to|upto|max(?:imum)?(?:\s+of)?|limit(?:ed)?\s+(?:of|to|at)|capped\s+at|no\s+more\s+than)\s*$/i;
// Words that make the number an earlier value of the one before it: "(was £3.99)", "previously £300".
const LAUNCH_AT = /\b(?:launched|introduced|started|debuted|went\s+live|came\s+out|first\s+(?:sold|offered))\b[^.!?]{0,40}?\bat\s*$/i;
const LATER_CHANGE = /\b(?:rose|went\s+up|increased|has\s+(?:since\s+)?(?:risen|gone\s+up|increased|changed|dropped|fallen)|changed|was\s+(?:raised|cut|lowered|increased)|dropped|fell|came\s+down)\b/i;
const PREVIOUS = /(?:\bwas|\bwere|\bused\s+to\s+(?:be|charge|cost)|\bpreviously|\bformerly|\boriginally|\b(?:up|down|reduced|increased|raised|lowered|dropped|changed|rising|falling|cut)\s+(?:it\s+|them\s+)?from)\s*:?\s*$/i;
// "$9 until August 2026", "4.4% AER before 2 September 2026": a value with the date it stopped applying.
const UNTIL_DATE = /^\s*(?:[\w%/.]+\s+){0,4}?(?:before|until|till|prior\s+to)\s+(?:(?:the\s+)?\d{1,2}(?:st|nd|rd|th)?\s+)?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4}\b|last\s+(?:year|month))/i;
// A plan named as the subject of its sentence, before its price: "Classic serves two people ... for £38".
const SUBJECT_PLAN = /^\s*(?:The\s+)?([A-Z][a-z][\w-]*)(?:\s+(?:plan|box|tier|account|subscription|bundle|package))?\s+(?:serves|costs?|is|comes|feeds|covers|includes|gives|gets|starts|runs|sets)\b[^.;:]*$/;
const UNIT_WORDS: Record<string, string> = { mo: 'month', yr: 'year', annum: 'year' };

// Dashes and stray punctuation around a label are layout, not part of the name: "Solo \u2014 $12" is the Solo price.
const tidy = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\s+[-\u2012-\u2015]+\s+/g, ' ')
    .replace(/[\s:\-\u2012-\u2015|•*#>.,;!?(\[]+$/, '')
    .replace(/^[\s:\-\u2012-\u2015|•*#>.,;!?)\]]+/, '')
    .trim();
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** "£15 / user / mo" reads as "£15 per user per month". */
function withUnit(given: string, after: string): string {
  const amount = given.trim().replace(/[,.;:]+$/, '');
  // "$12/user/month" is per user per month, but "0.15% / Taker 0.25%" is two cells of a row.
  const m = PER.exec(after.replace(/\s*\/\s*(?=[a-z])/g, ' per ').replace(/\s*\/.*$/s, ''));
  // "3.8% (variable)": a rate the brand can change is kept as variable, so "guaranteed to pay 3.8%" can be found.
  if (!m) return /^\s*\(?\s*variable\b/i.test(after) ? `${amount} (variable)` : amount;
  const unit = m[0]
    .trim()
    // "a month" is "per month", but "each per month" keeps its "each".
    .replace(/\b(?:a|an|each)\s+(?!per\b)/gi, 'per ')
    .replace(/\b(mo|yr|annum)\b/gi, (w) => UNIT_WORDS[w.toLowerCase()] ?? w)
    .replace(/\s+/g, ' ');
  const variable = /^\s*(?:[A-Za-z]+\s+){0,2}\(?\s*variable\b/i.test(after.slice(m[0].length)) ? ' (variable)' : '';
  return `${amount} ${unit}${variable}`;
}

/** The cells of a table row written with pipes or tabs, or undefined when the line is not a row. */
function cells(line: string): string[] | undefined {
  if (!/\|/.test(line)) return undefined;
  const parts = line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.replace(/[*_`]+/g, '').trim());
  return parts.length >= 2 ? parts : undefined;
}
const RULE_ROW = /^[\s|:-]+$/;
// A column of prices paid every month, and one of prices billed for the year.
const MONTHLY_COL = /\b(?:monthly|per\s+month|a\s+month|\/\s*mo(?:nth)?|price|cost|fee)\b/i;
const ANNUAL_COL = /\b(?:annual(?:ly)?|yearly|per\s+year|billed\s+(?:annually|yearly))\b/i;

interface TableRow {
  name: string;
  cells: { header: string; text: string }[];
}

/**
 * A table pasted from a page, as markdown pipes, tabs or HTML cells: a header row, then rows that each start with
 * a name. Read by column header, so "Growth | $49 / month | 500,000 / month" is the Growth price and the Growth
 * events, and never one long label that runs across the cells.
 */
function readTable(lines: string[], at: number): { end: number; head: string[]; rows: TableRow[] } | undefined {
  const head = cells(lines[at] ?? '');
  if (!head || head.length < 2 || RULE_ROW.test(lines[at]!)) return undefined;
  // " | UK | Ireland | US" with no outer pipes leaves the name column's header blank: keep it, so columns line up.
  const first = cells(lines[at + 1] ?? '') ?? cells(lines[at + 2] ?? '');
  if (first && first.length === head.length + 1 && /^\s*\|/.test(lines[at]!) && !/\|\s*$/.test(lines[at]!)) head.unshift('');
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
const COMPASS = /^(?:(?:North|South|East|West)(?:[\s-]+(?:North|South|East|West))?|(?:East|West)\s+Midlands|Midlands)$/i;
// A name that may be a city or region the place list does not know: "Manchester", "Yorkshire and the Humber".
const CAPITAL_NAME = /^[A-Z][\w'’-]*(?:\s+(?:[A-Z][\w'’-]*|and|the|of|&)){0,4}$/;

/** How a place in a header or row is written in a sentence: "the UK", "the North West", "Leeds". */
function placeWord(text: string, loose = true): string | undefined {
  const h = text.replace(/[*_`]+/g, '').replace(/\s*\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!h) return undefined;
  if (COMPASS.test(h)) return `the ${h}`;
  return columnPlace(h) ?? (loose && CAPITAL_NAME.test(h) ? h : undefined);
}

/** A table whose columns, after the name column, are places: "Plan | UK | Ireland | US", "Package | Manchester | Greater London". */
function placeColumns(t: { head: string[] }): boolean {
  const cols = t.head.slice(1).filter((h) => h.trim());
  const known = cols.filter((h) => placeWord(h, false)).length;
  if (cols.length < 2) return false;
  if (known >= Math.max(2, cols.length - 1)) return true;
  // Cities and regions the list does not know count when at least half the columns are known places.
  return known >= 2 && known * 2 >= cols.length && cols.every((h) => placeWord(h));
}

// The header over the place column of a table of prices by place: "Region | Free | Plus monthly".
const PLACE_HEAD = /^(?:regions?|countr(?:y|ies)|markets?|locations?|territor(?:y|ies)|areas?|cit(?:y|ies)|towns?|destinations?|zones?|states?|provinces?|branch(?:es)?)$/i;

/** A table whose rows are places: the header over its name column names places, or every row starts with one. */
function placeTable(t: { head: string[]; rows: TableRow[] }): boolean {
  if (PLACE_HEAD.test(t.head[0]?.replace(/[*_`]+/g, '').trim() ?? '')) return true;
  return t.rows.length >= 2 && t.rows.every((r) => placeMentions(r.name).length > 0);
}

/**
 * A name made only of a place and a price word, such as "Euro countries price" or "The UK price", which names no
 * plan or product: a price is never named after a place alone.
 */
function placeOnly(label: string): boolean {
  const rest = label.replace(/\([^()]*\)/g, ' ').replace(/\b(?:the|in|for|prices?|pricing|fees?|costs?|charges?)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!rest) return false;
  const ms = placeMentions(rest);
  if (!ms.length) return false;
  let left = rest;
  for (const m of [...ms].reverse()) left = left.slice(0, m.at) + left.slice(m.end);
  return !/[a-z]/i.test(left);
}

// "The old US monthly price of $14.99", "a former Plus price of £9": an old value, with words that say which row.
const OLD_LEAD = /\b(?:old|older|former|previous|earlier|original|retired|legacy)\s+((?:[\w-]+\s+){0,4}?)(?:prices?|fees?|rates?|costs?|charges?)\s*(?:of|was|were|is|:)?\s*$/i;
// "$14.99 has been retired", "£9 is no longer offered": the same, said after the number.
const OLD_AFTER = /^\s*(?:[\w-]+\s+){0,3}?(?:(?:has|have|had)\s+been\s+(?:retired|withdrawn|discontinued|replaced|dropped|phased\s+out)|(?:is|are)\s+no\s+longer\s+(?:offered|available|charged|current))\b/i;

/** A short heading line, such as a plan name above its price. */
// A bullet, a line with brackets such as "SSO/SAML (Enterprise only)" and a question are never headings for a number.
const isHeading = (s: string) => !!s && (words(s) <= 4 || (/^#{1,6}\s/.test(s) && words(s) <= 8)) && !MONEY.test(s) && !PERCENT.test(s) && /[a-z]/i.test(s) && !/[.!?]$/.test(s) && !/^\s*[-*\u2022]\s/.test(s) && !/[()?]/.test(s) && !/\|/.test(s);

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
  l = l.replace(/^(?:so|then|next|also|plus|otherwise|instead|now|after\s+(?:that|this|which)|after\s+(?:\d+|a|one|two|three)\s+(?:days?|weeks?|months?|years?))\s*,?\s+(?=(?:a|an|the|every|each|any|our|your)\s)/i, '');
  l = l.replace(/^(?:a|an|the|every|each|any|our|your)\s+/i, '');
  l = l.replace(/\s+(?:runs|costs?|is|are|applies|starts)(?=\s+(?:price|fee)$|$)/i, '');
  if (/^(?:it|its|about|on|when|have|has|had|so|which|that|this|there|they|we|then|second|third|fourth|both|also|per)\b/i.test(l)) return '';
  if (junkLabel(l)) return '';
  return l.replace(/^\w/, (c) => c.toUpperCase());
}

// Things a free allowance counts: "Free ATM withdrawals", "Free transfers".
const FREE_COUNT = /^free\s+(?:[\w-]+\s+){0,3}?(?:withdrawals?|transfers?|payments?|transactions?|swaps?|exchanges?|trades?|deliveries|returns|top-?ups?|ATM|cash|spending)\b/i;

function label(before: string, heading: string, what: string): string {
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
  const scheme = /\b(?:(?:protected|covered|insured)\s+(?:by|under)\s+(?:the\s+)?|(?=(?:FSCS|FDIC|SIPC|NCUA|CDIC)[\s-]+(?:insured|protected|covered|protects|covers|insures)\b))(FSCS|FDIC|SIPC|NCUA|CDIC|Financial\s+Services\s+Compensation\s+Scheme|Federal\s+Deposit\s+Insurance\s+Corporation|Securities\s+Investor\s+Protection\s+Corporation|National\s+Credit\s+Union\s+Administration|Canada\s+Deposit\s+Insurance\s+Corporation)\b/i.exec(b);
  const SCHEME_SHORT: Record<string, string> = { financial: 'FSCS', federal: 'FDIC', securities: 'SIPC', national: 'NCUA', canada: 'CDIC' };
  if (scheme && what === 'limit') return `${(SCHEME_SHORT[scheme[1]!.split(/\s+/)[0]!.toLowerCase()] ?? scheme[1]!).toUpperCase()} ${/\binvest/i.test(b) ? 'investment ' : /\b(?:deposit|saving)/i.test(b) ? 'deposit ' : ''}limit`;
  // "Billing monthly adds $3 per seat" is the extra for paying monthly.
  const billing = /^(?:billing|paying|paid|billed)\s+(monthly|annually|yearly)\s+(?:adds|costs|is)\b/i.exec(b);
  if (billing) return `${billing[1]!.charAt(0).toUpperCase()}${billing[1]!.slice(1).toLowerCase()} billing extra`;
  // "Withdrawals are free up to $500" is the free withdrawals limit.
  const free = /^(.+?)\s+(?:is|are)\s+free$/i.exec(b);
  if (free && what === 'limit') b = `Free ${free[1]!.charAt(0).toLowerCase()}${free[1]!.slice(1)}`;
  // "0.4% over £20,000": a lone "over" or "from" is not the name of anything.
  if (/^(?:over|above|under|below|beyond|from|to|after|until|past)$/i.test(b)) b = '';
  // "Minimum deposit" and "Free withdrawals limit" already say what the number is.
  const named = /\b(?:price|fee|cost|rate|interest|limit|charge|minimum|maximum|allowance|deposit|balance|cap|threshold|excess|deductible|payout|discount|bonus|cashback|rebate|reward|commission|spread|markup|APR|AER|APY)\b/i;
  // "Add a landline: £8" is the landline price.
  b = b.replace(/^(?:add|get|choose|pick|buy|upgrade\s+to|switch\s+to)\s+(?:an?\s+|the\s+)?(?=[a-z])/i, '');
  // "Free ATM withdrawals: £200 a month" is a free allowance, a limit, never a price.
  if (what === 'price' && FREE_COUNT.test(b)) return `${b} limit`;
  if (b && words(b) <= 6 && /[a-z]/i.test(b)) return named.test(b) ? b : `${b} ${what}`;
  // "If you miss a payment we charge a late fee of £6": a long lead-in still ends in the name of the charge.
  const tail = /(?:^|\s)((?:(?!we\b|you\b|they\b|it\b|charge\b|charges\b|pay\b|is\b|are\b|a\b|an\b|the\b)[\w-]+\s+){0,2}(?:fee|charge|price|rate|cost|limit|deposit|excess|premium|APR|AER|APY))\s*$/i.exec(b);
  if (b && tail) return tail[1]!.trim();
  if (heading) return /\b(?:price|fee|cost|rate|interest|limit|charge)\b/i.test(heading) ? heading : `${heading} ${what}`;
  return '';
}

// Parts of the UK and islands near it come last: a page often names them as exceptions ("not Northern Ireland").
const COUNTRIES = ['the UK', 'the US', 'the EU', 'the EEA', 'Ireland', 'France', 'Germany', 'Spain', 'Italy', 'the Netherlands', 'Canada', 'Australia', 'New Zealand', 'Singapore', 'Hong Kong', 'Japan', 'India', 'the UAE', 'Switzerland', 'England', 'Scotland', 'Wales', 'Northern Ireland', 'the Channel Islands', 'the Isle of Man', 'the Scottish Islands', 'Poland', 'the Philippines', 'Russia', 'Belarus', 'Iran', 'North Korea', 'China', 'Alaska', 'Hawaii', 'Puerto Rico', 'Quebec', 'Ontario', 'British Columbia', 'Alberta', 'Europe'];
const COUNTRY_WORDS: Record<string, RegExp> = {
  'the UK': /\b(?:the\s+)?(?:UK|United Kingdom|Great Britain)\b/i,
  'the US': /\b(?:the\s+)?(?:US|USA|United States)\b/,
  'the EU': /\b(?:the\s+)?(?:EU|European Union)\b/,
  'the EEA': /\b(?:the\s+)?(?:EEA|European Economic Area)\b/,
  'the Netherlands': /\b(?:the\s+)?Netherlands\b/i,
  'the UAE': /\b(?:the\s+)?(?:UAE|United Arab Emirates)\b/,
  // "Northern Ireland" is not Ireland, and "the Republic of Ireland" is.
  Ireland: /(?<!Northern\s)\b(?:the\s+Republic\s+of\s+)?Ireland\b/i,
  'Northern Ireland': /\bNorthern\s+Ireland\b/i,
  'the Scottish Islands': /\b(?:the\s+)?Scottish\s+(?:Islands|Isles)\b/i,
  // "New Jersey" is a US state, not one of the Channel Islands.
  'the Channel Islands': /\b(?:the\s+)?(?:Channel\s+Islands|(?<!New\s)Jersey|Guernsey|Alderney|Sark)\b/,
  Quebec: /\bQu[eé]bec\b/i,
  'the Isle of Man': /\b(?:the\s+)?Isle\s+of\s+Man\b/i,
  'the Philippines': /\b(?:the\s+)?Philippines\b/i,
};
const countryRe = (c: string) => COUNTRY_WORDS[c] ?? new RegExp(`\\b${c.replace(/^the\s+/, '')}\\b`, 'i');
const AVAIL = /\b(?:available|offered|open\s+to|open\s+accounts?\s+(?:for|to)|accepts?|sign\s+up|serves?|operates?\s+in|customers\s+(?:in|from)|people\s+(?:in|from|living\s+in)|living\s+in|(?:people|customers|anyone|residents|those)\s+(?:living\s+|based\s+)?outside|living\s+outside|live\s+in|based\s+in|residents?|(?:homes?|homeowners|households|businesses|firms|companies|employers|members|shoppers|drivers|travell?ers|users|clients|staff|employees)\s+(?:in|across|throughout)|suppl(?:y|ies|ied)|coverage|covers?|lending|lends?|flies\s+to|flights?\s+to|citizens|deliver(?:s|y|ies|ed)?|ships?\s+(?:to|outside|beyond)|sold|sells?|send\s+(?:money\s+)?from)\b/i;
// "Only for UK residents", "only available in the US and Canada": these places, and nowhere else.
const ONLY = /\bonly\b|\bexclusively\b|\bsolely\b/i;
// "Not available outside the US and Canada": the places after "outside" are where it is available.
const OUTSIDE = /\b(?:outside(?:\s+of)?|beyond)\b/i;
/** The market row that stands for every place the facts do not name. */
const EVERYWHERE_ELSE = 'everywhere else';
const CONTRAST = /\b(?:but|except|however|whereas|although)\b|;/i;
// A heading over a list of the places the brand serves: "Where", "Where we lend", "Availability", "Who can apply".
const WHERE_HEADING = /^(?:#+\s*)?(?:where(?:\s+(?:we|you)\s+(?:work|operate|lend|are|can\s+use\s+(?:us|it)))?|availability|coverage\s+area|countries|regions|who\s+can\s+(?:join|apply|sign\s+up|use\s+(?:us|it)))\s*[:?]?\s*$/i;
const DENIED = /\b(?:not|no\s+longer|unavailable|never|unable|cannot)\b|n['’]t\b|\bthere\s+(?:is|are)\s+no\b|\bno\s+(?:service|coverage|flights?|routes?|access|supply|delivery|shipping|lending|support)\b/i;
// "available in England, Scotland and Wales only, not Northern Ireland", "supports the UK, and does not support Ireland":
// a denial after a comma or "and" is its own part, so the places before it keep their yes.
const DENIAL_START = /,\s*(?=(?:and\s+|but\s+)?(?:not|never)\b)|,?\s+and\s+(?=(?:it\s+|we\s+)?(?:(?:does|do|is|are|has|have|can)\s+not|(?:does|do|is|are|has|have|ca)n['’]t|cannot|never)\b)/i;

/** Each place named in a text, keeping the longer name where two overlap: [start, end, place]. */
function placeSpans(text: string): [number, number, string][] {
  const all: [number, number, string][] = [];
  for (const c of COUNTRIES) {
    const re = countryRe(c);
    for (const m of text.matchAll(new RegExp(re.source, re.flags.replace('g', '') + 'g'))) all.push([m.index!, m.index! + m[0].length, c]);
  }
  all.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out: [number, number, string][] = [];
  for (const s of all) if (!out.length || s[0] >= out[out.length - 1]![1]) out.push(s);
  return out;
}

/** The places in a run like "the UK and US", "France, Spain or Italy": groups of spans joined only by list words. */
function placeRuns(text: string): { start: number; end: number; places: string[] }[] {
  const runs: { start: number; end: number; places: string[] }[] = [];
  for (const [a, b, c] of placeSpans(text)) {
    const last = runs[runs.length - 1];
    if (last && /^(?:\s*,\s*(?:(?:and|or)\s+)?|\s+(?:and|or|&)\s+|\s*\/\s*)(?:the\s+)?$/i.test(text.slice(last.end, a))) {
      last.end = b;
      last.places.push(c);
    } else runs.push({ start: a, end: b, places: [c] });
  }
  return runs;
}

// "Canadian residents", "US citizens", "British nationals": a people word after a demonym names the place.
const DEMONYMS: [RegExp, string][] = [
  [/\bNorthern\s+Irish\b/g, 'Northern Ireland'],
  [/\bCanadians?\b/g, 'Canada'],
  [/\bAustralians?\b/g, 'Australia'],
  [/\bAmericans?\b/g, 'US'],
  [/\bBritish\b/g, 'UK'],
  [/\bIrish\b/g, 'Ireland'],
  [/\bFrench\b/g, 'France'],
  [/\bGermans?\b/g, 'Germany'],
  [/\bSpanish\b/g, 'Spain'],
  [/\bItalians?\b/g, 'Italy'],
  [/\bDutch\b/g, 'Netherlands'],
  [/\bSwiss\b/g, 'Switzerland'],
  [/\bJapanese\b/g, 'Japan'],
  [/\bIndians?\b/g, 'India'],
  [/\bChinese\b/g, 'China'],
  [/\bRussians?\b/g, 'Russia'],
  [/\bIranians?\b/g, 'Iran'],
  [/\bPolish\b/g, 'Poland'],
  [/\bSingaporeans?\b/g, 'Singapore'],
  [/\bManx\b/g, 'Isle of Man'],
  [/\bAlaskans?\b/g, 'Alaska'],
  [/\bHawaiians?\b/g, 'Hawaii'],
  [/\bPuerto\s+Ricans?\b/g, 'Puerto Rico'],
];
// "Canadian residents", "American, Canadian or EU citizens": the people word may end a list of places.
const PEOPLE_AFTER = /^(?:\s*(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)(?:the\s+)?[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?)*\s+(?:residents?|citizens?|nationals?|customers?|users?|people|taxpayers?|clients?|consumers?|individuals?|households?|applicants?|businesses|companies)\b/;

// Things a place names when it is an adjective, not where customers live: "UK and US companies", "US shares",
// "EU stocks", "US dollars", "US-listed funds".
const THING_AFTER = /^(?:[\s-]+(?:listed|traded|domiciled|dollar|pound|euro|denominated)\b)?\s*(?:(?:tech|large|small|blue[\s-]chip|growth|dividend|government|corporate|listed)\s+)?(?:shares?|stocks?|equities|ETFs?|funds?|bonds?|gilts|treasuries|indices|index|indexes|stock\s+markets?|markets?|exchanges?|dollars?|pounds?|euros?|currenc(?:y|ies)|cash|property|properties|real\s+estate|bank\s+holidays?|time|phone\s+numbers?|numbers?|sizes?|plugs?|tax(?:es)?|law|listings?|tickers?|securities|options|futures|holidays?|postcodes?|zip\s+codes?)\b/i;
// "UK and US companies" on a page about buying shares are companies to invest in.
const COMPANY_AFTER = /^\s*(?:(?:tech|large|small|blue[\s-]chip|growth|listed)\s+)?(?:companies|firms|businesses|brands)\b/i;
const INVESTING = /\b(?:shares?|stocks?|invest\w*|trade|trading|equities|ETFs?|portfolios?|funds?|buy\s+and\s+sell)\b/i;
// Where data, offices or the company sit: "data residency in the US", "servers in the EU", "registered in England".
const THING_BEFORE = /\b(?:data\s+residency|residency|(?:stored|hosted|held|kept|processed|located)|servers?|data\s*cent(?:re|er)s?|regions?|offices?|headquartered|headquarters|HQ|incorporated|registered(?:\s+(?:office|address))?|listed)\s+(?:(?:is|are|only|also)\s+)?(?:in|on)\s+(?:the\s+)?$/i;

/**
 * A sentence with its place words read for markets: demonyms before people become the place ("Canadian residents"
 * is "Canada residents"), and places used as adjectives for things are blanked ("UK and US companies").
 */
function marketText(sentence: string): string {
  let s = sentence;
  for (const [re, place] of DEMONYMS) s = s.replace(re, (w, i: number, all: string) => (PEOPLE_AFTER.test(all.slice(i + w.length)) ? place : w));
  for (const run of placeRuns(s).reverse()) {
    const after = s.slice(run.end);
    if (THING_AFTER.test(after) || (COMPANY_AFTER.test(after) && INVESTING.test(s)) || THING_BEFORE.test(s.slice(0, run.start))) s = s.slice(0, run.start) + ' '.repeat(run.end - run.start) + s.slice(run.end);
  }
  return s;
}

// "excluding the Channel Islands", "except Alaska and Hawaii", "other than Russia", "but not Northern Ireland": the
// places after it are left out of what the sentence says. "Except that we have no network in Alaska" names no place.
const EXCLUDE = /(?:\(\s*)?\b(?:excluding|exclusive\s+of|except(?:\s+for)?|other\s+than|but\s+not|apart\s+from|aside\s+from|save\s+for|with\s+the\s+exception\s+of|not\s+including|minus)\s+(?:(?:in|to|for|from)\s+)?(?:(?:customers|residents|people|those|anyone|users|clients|applicants)\s+(?:(?:who\s+(?:live|are\s+based)\s+)?in|from|of|living\s+in|based\s+in|resident\s+in)\s+)?/gi;
// "except Alaska, where a partner network covers you": the place is served another way.
const PARTLY = /\b(?:partners?|partner['’]s|roaming|via|through\s+(?:a|our)|third[\s-]party)\b/i;

/** The places a sentence leaves out with "excluding" or "except", whether each is served, and the sentence without them. */
function exclusions(sentence: string): { left: { places: string[]; yes: boolean }[]; rest: string } {
  const left: { places: string[]; yes: boolean }[] = [];
  let rest = sentence;
  for (const m of sentence.matchAll(EXCLUDE)) {
    const from = m.index! + m[0].length;
    const run = placeRuns(sentence.slice(from))[0];
    if (!run || run.start > 4) continue;
    const end = from + run.end;
    if (PARTLY.test(sentence.slice(end).split(/[.;]/)[0] ?? '')) continue;
    // "Not available outside the UK, except Ireland": a place left out of a denial is served.
    const before = sentence.slice(0, m.index).split(/;|\b(?:and|but)\b/i).pop() ?? '';
    left.push({ places: run.places, yes: !/\bbut\s+not\b/i.test(m[0]) && DENIED.test(before) });
    rest = rest.slice(0, m.index) + ' '.repeat(end - m.index!) + rest.slice(end);
  }
  return { left, rest };
}

// "Staking is not available to US customers": a product kept from some places, not the brand as a whole.
const PRODUCT_NOT_IN = /^(?:The\s+)?([A-Z][\w-]*(?:\s+[a-z][\w-]*){0,3})\s+(?:is|are)(?:\s+not|n['’]t)\s+(?:currently\s+|yet\s+)?(?:available|offered|possible|supported)\b/;

// What a page says the firm does not offer: "We do not offer loans, overdrafts or crypto", "Pennywick doesn't pay
// interest on balances", "There is no on-premise version", "We offer no free plan".
const DENIAL = /\b(?:[Ww]e|[Ii]t|[Tt]hey|(?!(?:You|Customers?|Users?|People|If|When|Who|Some|Most|Many|Members|Please|Banks?|Firms?|Others?|I)\b)[A-Z][\w-]*(?:\s+[A-Z][\w-]*)?|and|but|nor)\s+(?:do(?:es)?\s+not|do(?:es)?n['’]t|can(?:not|['’]t))\s+(?:currently\s+|yet\s+)?(?:offer|provide|pay|have|support|sell|issue|run|give|make|stock|carry|prescribe|supply|arrange)\s+(?:any\s+)?([^.;:!?]+)|\b[Tt]here\s+(is|are)\s+no\s+([^.;:!?]+)|\b[Tt]here['’]s\s+no\s+([^.;:!?]+)|\b(?:[Ww]e|[Ii]t)\s+(?:offer|provide|ha(?:s|ve))\s+no\s+([^.;:!?]+)/g;
// Charges, conditions and promises are not products: "No fee to send money", "There is no minimum balance".
const NOT_A_PRODUCT = /\b(?:fees?|charges?|costs?|interest|commission|minimums?|minimum\s+balance|limits?|contracts?|commitments?|lock-?in|credit\s+card|card\s+required|setup|paperwork|catch|hidden|surprises?|need|way|time|reason|guarantee|risk|data|information|details)\b|^(?:your|our|this|that|these|those|it|them|one|anything|everything)\b/i;

/** "an on-premise version" and "on-premise version" are the same product. */
// A hedge at the end of a product name: "(coming soon)", ", on our roadmap", "yet".
const HEDGE_TAIL = /\s*(?:\((?:[^)]*\b(?:coming|soon|roadmap|planned|later|future|beta|waitlist|not\s+yet)\b[^)]*)\)|[,;:]?\s*\b(?:coming\s+soon|on\s+(?:our|the)\s+roadmap|planned(?:\s+for\s+later)?|not\s+yet|yet|for\s+now|at\s+the\s+moment|right\s+now|today)\b)\s*[.!]?\s*$/i;
const bareName = (s: string) => s.trim().toLowerCase().replace(/^(?:a|an|the|any)\s+/, '');

// "Stocks and shares ISAs aren't available", "Crypto is not offered": a product named before the denial.
const NOT_AVAILABLE = /(?:^|[.;:!?]\s+|,\s*)([A-Za-z][\w\s&'’-]{1,60}?)\s+(?:is|are)(?:\s+not|n['’]t)\s+(?:currently\s+|yet\s+)?(?:available|offered|supported)\b(?!\s+(?:in|outside|to|for|beyond|anywhere|everywhere|on\s+the\s+free))/g;
// "Elmsworth is not a bank", "we are not a CPA firm": what the firm is not.
const NOT_A = /\b(?:[A-Z][\w-]*|[Ii]t|[Ww]e)\s+(?:is|are)(?:\s+not|n['’]t)\s+(a|an)\s+([^.;:!?,()]+?)(?=\s*(?:[.;:!?,()]|$)|\s+(?:and|but|so|because|which|while|or|nor)\b)/g;

// Labels for a limit or an allowance, which belong to the product or plan the heading names.
const LIMITISH = /\b(?:minimum|maximum|limit|balance|deposit|allowance|included|retention|cap|users?\s+limit)\b/i;
// Headings that name a section of the page, not a product or plan.
const SECTION_WORDS = /\b(?:fees?|pricing|prices?|limits?|availability|rates?|charges?|overview|plans?|features?|included|add-ons?|overage|faq|frequently|legal|terms|refunds?|protection|regulation|trading|about|contact|support|what|why|how|savings|accounts?|products?|services?|options?|details|summary|key|important)\b/i;

/** Whether a heading names a product or plan, such as "Easy Saver" or "Starter", and not a section such as "Fees". */
function productHeading(h: string): boolean {
  return /^[A-Z0-9]/.test(h) && words(h) <= 4 && !SECTION_WORDS.test(h) && !/[:?]/.test(h);
}

/** The ways an answer names a product from its heading: "One-Year Fixed Bond" is also "Fixed Bond" and "one-year bond". */
function scopeNames(heading: string, raw = heading): string {
  const out = new Set<string>([heading, raw]);
  for (const h of [heading, raw]) {
    const ws = h.split(/\s+/);
    if (ws.length >= 3) out.add(ws.slice(1).join(' '));
    if (ws.length >= 3) out.add(`${ws[0]} ${ws[ws.length - 1]}`);
  }
  return [...out].join(', ');
}

/** The names of a plan, for a number that belongs to it. "Free" alone opens too many sentences, so it is "free plan". */
function planScope(plan: string): string {
  return /^free$/i.test(plan) ? 'free plan, free tier, free version' : plan;
}

// Names with "and" inside them, which are one thing and are never split: "stocks and shares ISAs".
const COMPOUNDS = /\b(?:stocks\s+and\s+shares|buy\s+and\s+sell|click\s+and\s+collect|terms\s+and\s+conditions|health\s+and\s+safety|research\s+and\s+development|profit\s+and\s+loss|mergers\s+and\s+acquisitions|bed\s+and\s+breakfast|fish\s+and\s+chips|pick\s+and\s+mix|buildings\s+and\s+contents|fixtures\s+and\s+fittings|life\s+and\s+critical\s+illness|savings\s+and\s+loans?|bricks\s+and\s+mortar|black\s+and\s+white|hot\s+and\s+cold)\b/gi;
const JOINED = '\u0001';
const protect = (s: string) => s.replace(COMPOUNDS, (m) => m.replace(/\s+and\s+/i, JOINED));
const unprotect = (s: string) => s.replace(new RegExp(JOINED, 'g'), ' and ');
// A rule for a while, not a product: "No withdrawals during the term", "No transfers before the end of the year".
const TIME_RULE = /\b(?:during|before|until|within|after)\s+(?:the|its|your|a|an|each|every)\b|\bat\s+any\s+time\b/i;
// A word that describes and needs a noun after it: "self-hosted", "native", "on-premise". Never a product on its own.
const DESCRIBER = /^(?:(?:a|an|the)\s+)?(?:[\w]+-)?(?:[a-z]+(?:ed|ive|al|ic|ible|able|ful|less|ous)|native|mobile|desktop|online|on-?premises?|on-?prem|cloud|web|local|offline|dedicated|standalone)$/i;

/**
 * The items of a list, with the noun the last one names given to any before it that only describe: "a self-hosted or
 * on-premise version" is "a self-hosted version" and "on-premise version", and "data residency in Australia or India"
 * is "data residency in Australia" and "data residency in India". A describing word with no noun to take is dropped.
 */
function withNouns(items: string[]): string[] {
  const last = items[items.length - 1]?.trim() ?? '';
  const head = last.split(/\s+/).length >= 2 ? last.split(/\s+/).pop()! : '';
  const placeHead = /^(.+?\s+in)\s+(?:the\s+)?[A-Z][\w]*(?:\s+[A-Z][\w]*)?$/.exec(items[0]?.trim() ?? '');
  return items.flatMap((raw) => {
    const item = raw.trim();
    // "a self-hosted or on-premise version": the second item takes the article too, "an on-premise version".
    const article = /^(?:a|an)\s/i.test(items[0]?.trim() ?? '') && !/^(?:a|an|the)\s/i.test(item) ? (/^[aeiou]/i.test(item) ? 'an ' : 'a ') : '';
    // "home, car, life or contents insurance": each item before the last takes its noun, "home insurance".
    if (head && raw !== items[items.length - 1] && /^(?:insurance|cover|loans?|mortgages?|accounts?|cards?|bonds?|policies|plans?|finance)$/i.test(head) && /^[a-z][a-z-]*$/i.test(item)) return [`${item} ${head}`];
    if (DESCRIBER.test(item) && !/^(?:cash|crypto|savings|loans?)$/i.test(item)) return head && !DESCRIBER.test(head) ? [`${article}${item} ${head}`] : [];
    if (placeHead && raw !== items[0] && COUNTRIES.some((c) => (countryRe(c).exec(item)?.[0].length ?? 0) >= item.replace(/^the\s+/i, '').length - 1)) return [`${placeHead[1]} ${item}`];
    return [raw !== items[0] && article && !/s$/i.test(item) && !/\bin\s/.test(item) ? `${article}${item}` : item];
  });
}

/** The products a line says the firm does not offer, each as the page names it. */
// A company the page says is not the brand, and what that company does: "Not to be confused with Swiftloop Pay, a
// different company that sells card terminals to shops", "We are not connected to Bexmoor Ltd, which offers loans".
const LOOKALIKE = /\b(?:[Nn]ot\s+to\s+be\s+confused\s+with|(?:[Ww]e\s+are|[Ww]e['’]re|[Ww]e\s+have|[Ww]e['’]ve)\s+(?:not|no)\s+(?:connected|affiliated|related|linked|connection)\s+(?:to|with)|[Nn]ot\s+(?:connected|affiliated|related|linked)\s+(?:to|with)|[Nn]ot\s+the\s+same\s+(?:company\s+)?as)\s+((?:[A-Z][\w&'’-]*\s?){1,4}?),?\s+(?:(?:a|an|which\s+is\s+a|which\s+is\s+an)\s+(?:different|separate|unrelated|other)\s+(?:company|firm|business|brand)\s+)?(?:that|which|who)\s+(?:also\s+)?(sells|offers|provides|makes|runs|supplies|rents|issues)\s+([a-z][a-z -]{2,40}?)(?=\s+(?:to|for|in|across|from)\b|[.,;)]|$)/g;

function denied(line: string): string[] {
  const out: string[] = [];
  const push = (name: string) => {
    name = unprotect(name);
    if (!out.some((x) => bareName(x) === bareName(name))) out.push(name);
  };
  line = protect(line);
  for (const m of line.matchAll(NOT_AVAILABLE)) {
    const subject = m[1]!.trim().replace(/^(?:and|but|also|sadly|currently|unfortunately)\s+/i, '');
    const n = subject.split(/\s+/).length;
    if (n > 6 || NOT_A_PRODUCT.test(subject) || /^(?:it|this|that|they|we|you|[A-Z][\w-]*)$/.test(subject) || /\b(?:customers?|people|users|residents|accounts?)\b/i.test(subject)) continue;
    if (COUNTRIES.some((c) => countryRe(c).test(subject))) continue;
    // "Stocks and shares ISAs" starts a sentence, so its first capital goes; "Premium Bonds" is a name and keeps both.
    push(/^[A-Z][a-z]+(?:\s+[a-z]|$)/.test(subject) ? subject.charAt(0).toLowerCase() + subject.slice(1) : subject);
  }
  for (const m of line.matchAll(NOT_A)) if (ENTITY.test(m[2]!.trim())) push(`${m[1]!.toLowerCase()} ${m[2]!.trim()}`);
  // "No phone support." on its own: a short line or sentence that starts with "No".
  for (const m of line.matchAll(/(?:^|[.;!?]\s+|[•·|]\s*)No\s+([a-z][a-z\s-]{2,40}?)\s*(?=[.;!?]|$)/g)) {
    // "No free trial beyond that": the words after the thing only say when.
    const item = m[1]!.trim().replace(/\s+(?:beyond|after|other\s+than|besides)\s+(?:that|this|it|them)$|\s+(?:at\s+all|either|for\s+now|yet|today)$/i, '');
    // "No minimum term" is a term of the deal an answer can get wrong: "a minimum term".
    if (CONDITION.test(item) && item.split(/\s+/).length <= 3) {
      push(`a ${item}`);
      continue;
    }
    if (TIME_RULE.test(item)) continue;
    if (item.split(/\s+/).length <= 4 && !NOT_A_PRODUCT.test(item) && !/\b(?:required|needed|problem|worries|questions|surprises|strings)\b/i.test(item)) push(item);
  }
  // "No futures, no options and no margin trading": a list where each item has its own "no".
  for (const m of line.matchAll(/(?:^|[.;!?]\s+|[•·|]\s*)No\s+([a-z][^.;!?]{2,140}?)\s*(?=[.;!?]|$)/g)) {
    const pieces = m[1]!.split(/\s*,\s*(?:and\s+|or\s+|nor\s+)?|\s+(?:and|or|nor)\s+/);
    if (pieces.length < 2 || !pieces.slice(1).every((x) => /^no\s+[a-z]/i.test(x))) continue;
    for (const raw of pieces) {
      const item = raw.replace(/^no\s+/i, '').trim();
      if (item && item.split(/\s+/).length <= 4 && !NOT_A_PRODUCT.test(item) && !COUNTRIES.some((c) => countryRe(c).test(item))) push(item);
    }
  }
  // "What we do not offer: cryptocurrencies, options, futures, margin lending or CFDs": a denial that leads a list.
  for (const m of line.matchAll(/\b(?:do(?:es)?\s+not|do(?:es)?n['’]t|never|not)\s+(?:offer|sell|provide|support|do|include|have)\s*(?:\*\*)?\s*:\s*(?:\*\*)?\s*([^.;!?]{3,200})/gi)) {
    for (const raw of m[1]!.split(/\s*,\s*(?:and\s+|or\s+|nor\s+)?|\s+(?:and|or|nor)\s+/)) {
      const item = raw.trim().replace(/^(?:and|or|nor)\s+/i, '').replace(/^(?:no|not|any|a|an)\s+/i, '');
      if (item && item.split(/\s+/).length <= 4 && /[a-z]/i.test(item) && !NOT_A_PRODUCT.test(item) && !COUNTRIES.some((c) => countryRe(c).test(item))) push(item);
    }
  }
  // "A pension (SIPP) is coming soon but is not available today": not offered yet, by either name.
  for (const m of line.matchAll(/(?:^|[.;:!?]\s+)(?:(?:[Aa]n?|[Tt]he|[Oo]ur)\s+)?([A-Za-z][\w&'’ -]{1,40}?)(?:\s+\(([A-Z][\w&-]{1,12})\))?\s+(?:is|are)\s+(?:coming\s+soon|launching\s+(?:soon|later|next\s+\w+|in\s+\w+)|on\s+(?:the|its)\s+way|not\s+(?:yet\s+)?(?:live|launched)|in\s+development)\b/g)) {
    const item = m[1]!.trim();
    if (item.split(/\s+/).length > 5 || NOT_A_PRODUCT.test(item) || /^(?:it|this|that|they|we)$/i.test(item) || COUNTRIES.some((c) => countryRe(c).test(item))) continue;
    push(/^[A-Z][a-z]+(?:\s+[a-z]|$)/.test(item) ? item.charAt(0).toLowerCase() + item.slice(1) : item);
    if (m[2]) push(`${/^[AEIOU]/.test(m[2]) ? 'an' : 'a'} ${m[2]}`);
  }
  // "We do not pay interest on balances": paying interest is a product, though "interest" alone is a charge.
  for (const m of line.matchAll(/\b(?:do(?:es)?\s+not|do(?:es)?n['’]t|never)\s+(?:pay|offer|give|earn)\s+(?:any\s+)?(interest\s+on\s+[a-z][a-z\s]{2,30}?)(?=\s*(?:[.;,!?]|$|\s+(?:and|or|but)\b))/gi)) push(m[1]!.trim());
  // Each claim on its own: "We do not pay interest and we do not offer loans" is two.
  const claims = line.split(/[.;:!?](?:\s|$)|,?\s+(?:and|but|while)\s+(?=(?:we|it|they|there)\s|there['’]s\s)/i);
  for (const m of claims.flatMap((c) => [...c.matchAll(DENIAL)])) {
    const singular = m[2]?.toLowerCase() === 'is' || !!m[4];
    // "loans, overdrafts or crypto" is three products; a new claim after "and we" or a reason after "so" is not one.
    const object = (m[1] ?? m[3] ?? m[4] ?? m[5] ?? '').split(/\s+(?:and|but|so|as|because|since|which|while)\s+(?:we|it|they|you|this|that|is|are|there)\b|,\s*(?:so|because|as|since|which|but)\b|,?\s+(?:such\s+as|like|including)\s|\s+(?:yet|either|at\s+all|any\s*more|anymore|today|right\s+now|for\s+now)\b/i)[0]!;
    for (const raw of withNouns(object.split(/,\s*(?:and\s+|or\s+|nor\s+)?|\s+(?:and|or|nor)\s+/))) {
      // "does not sell handsets, does not offer phone finance": the verb repeated inside the list is not the product.
      const item = raw.trim().replace(/^(?:it\s+|we\s+|they\s+)?(?:(?:does|do)\s+not|(?:does|do)n['’]t)\s+(?:currently\s+)?(?:offer|provide|sell|have|support|run|give|make|issue|stock|carry)\s+/i, '').replace(/^(?:any|a\s+single)\s+/i, '');
      const n = item.split(/\s+/).filter(Boolean).length;
      // "An EU data region" is a product; "no data limits" is a condition.
      const dataThing = /\bdata\s+(?:regions?|cent(?:re|er)s?|residency|hosting)\b/i.test(item);
      if (!n || n > 6 || !/[a-z]/i.test(item) || (NOT_A_PRODUCT.test(item) && !dataThing)) continue;
      // "There is no service in Jersey" or "no flights to Canada" is about a place, which the market rows hold.
      const bare = item.replace(/^(?:a|an|the)\s+/i, '').replace(/^Republic\s+of\s+/i, '');
      if (COUNTRIES.some((c) => countryRe(c).test(item)) && (/^(?:(?:a|an)\s+)?(?:service|coverage|flights?|routes?|delivery|shipping|access|supply|support)\b/i.test(item) || COUNTRIES.some((c) => (countryRe(c).exec(bare)?.[0].length ?? 0) >= bare.length - 1))) continue;
      // "There is no mobile app" names one thing: "a mobile app".
      const name = singular && !/^(?:a|an|the)\s/i.test(item) && !/s$/i.test(item.split(/\s+/)[0]!) ? `${/^[aeiou]/i.test(item) ? 'an' : 'a'} ${item}` : item;
      push(name);
    }
  }
  return out;
}

// Words that say what kind of firm it is, and how strongly. Read only where the page is not denying something,
// so "we do not offer loans, overdrafts or crypto" and "Pennywick is not a bank" point nowhere.
const KIND_SIGNS: [Category, RegExp, number][] = [
  ['crypto-exchange', /\bcrypto\s*(?:exchange|assets?|currenc\w*|trading|platform)\b|\bcryptoassets?\b|\bbuy\s+(?:and\s+sell\s+)?(?:bitcoin|crypto)\b/gi, 3],
  ['crypto-exchange', /\b(?:crypto|bitcoin|ethereum|ether|stablecoins?|tokens?|blockchain|staking)\b/gi, 1],
  ['wealth', /\b(?:stocks\s+and\s+shares|isas?|sipps?|pensions?|wealth\s+manage\w*|managed\s+portfolios?|financial\s+advi[cs]\w*|investment\s+platform)\b/gi, 2],
  ['wealth', /\b(?:invest(?:ing|ments?|ors?)?|portfolios?)\b/gi, 1],
  ['wealth', /\b(?:stock\s?brokers?|broker[- ]dealers?|brokerage|securities\s+(?:firm|account|broker)s?|robo[- ]advis\w*|SIPC)\b/gi, 3],
  ['bank', /\b(?:credit\s+unions?|NCUA|CDIC|building\s+society)\b/gi, 3],
  ['bank', /\b(?:banking\s+licen[cs]e|savings\s+accounts?|current\s+accounts?|mortgages?|(?:is|are)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,3}bank)\b/gi, 3],
  ['bank', /\b(?:bank|savings|deposits?|overdrafts?|loans?)\b/gi, 1],
  // A savings app leads with savings, easy access, AER and the FSCS: the closest kind is a bank or savings provider.
  ['bank', /\b(?:savings\s+(?:apps?|pots?|goals?|providers?)|easy[- ]access|instant[- ]access|fixed[- ]term\s+(?:savings|bonds?|accounts?)|AER|put\s+money\s+aside)\b/gi, 3],
  ['bank', /\b(?:FSCS|Financial\s+Services\s+Compensation\s+Scheme|interest\s+rates?|savers?)\b/gi, 1],
  // How the firm is licensed outweighs what it says about savings: an e-money firm that pays AER is still not a bank.
  ['payments', /\b(?:e-money|electronic\s+money|payment\s+(?:institution|services)|safeguard\w*|payments?\s+(?:app|firm|company|provider))\b/gi, 4],
  ['payments', /\b(?:payments?|cards?|transfers?|send(?:ing)?\s+money|money\s+abroad|exchange\s+rates?|top[- ]?ups?|split(?:ting)?\s+bills?)\b/gi, 1],
  // A subscription box, meal kit or shop: what it sends and how it is delivered.
  ['consumer', /\b(?:meal\s+kits?|recipe\s+box(?:es)?|subscription\s+box(?:es)?|(?:weekly|monthly)\s+(?:box|boxes|deliver\w*)|(?:online\s+)?(?:shop|store|retailer)|groceries|skincare|clothing|coffee\s+(?:subscription|beans)|pet\s+food)\b/gi, 3],
  ['consumer', /\b(?:deliver\w*|recipes?|boxes|orders?|shipping|meals?|products?|ingredients|allerg\w+)\b/gi, 1],
  // Software sold to teams: plans per user or seat, invoicing, integrations.
  ['software', /\b(?:software|saas|invoicing|per\s+(?:user|seat|editor|agent)|integrations?|workspaces?|time\s+tracking|client\s+portals?)\b/gi, 2],
  // Lenders sit with banks: loans, credit cards and an APR.
  ['bank', /\b(?:personal\s+loans?|unsecured\s+loans?|representative\s+APR|APR|credit\s+cards?|lenders?|lending|borrow(?:ing)?)\b/gi, 2],
  // Broadband, energy and phone providers say what they supply plainly: speeds, routers, tariffs, SIMs. They are
  // never software, whatever their app or account pages say.
  ['other', /\b(?:broadband|full[- ]fibre|fibre\s+(?:broadband|optic|to\s+the)|internet\s+(?:service|provider|plans?|connection)|ISP|Mbps|Gbps|routers?|line\s+rental|landlines?|Wi-?Fi|energy\s+(?:supplier|provider|tariffs?|bills?)|electricity|dual\s+fuel|smart\s+meters?|gas\s+(?:and\s+electricity|supply|supplier)|SIM(?:[- ]only)?|SIMs|eSIM|[45]G|handsets?|unlimited\s+(?:data|minutes|texts|calls)|minutes\s+and\s+texts|mobile\s+(?:phone|plans?|contracts?|network|provider)|phone\s+(?:plans?|contracts?|provider|network)|mid-contract)\b/gi, 3],
  // Insurers, energy suppliers, phone networks, airlines and gyms are none of the kinds above: "other".
  ['other', /\b(?:insurance|insurers?|underwrit\w*|premiums?|policyholders?|tariffs?|kWh|standing\s+charges?|unit\s+rates?|SIM(?:-only)?|mobile\s+network|data\s+allowance|roaming|airlines?|fares?|flights?|checked\s+bags?|gyms?|memberships?)\b/gi, 2],
];

/**
 * The text with every denial taken out, from the start of the phrase that holds "not", "no" or "never", so
 * "Stocks and shares ISAs aren't available" says nothing about ISAs, "Elmsworth is not a bank; savings are held
 * with partner banks" keeps what follows the semicolon, and "an e-money firm, not a bank" keeps the e-money firm.
 */
function withoutDenials(text: string): string {
  const NEG = /\b(?:not|no|never|nor|neither|without|cannot|(?:do|does|did|is|are|was|were|can|will|have|has)n['’]t|won['’]t)\b/i;
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .flatMap((x) => x.split(/;|\b(?=(?:but|however|whereas|although)\b)/i))
    .map((x) => {
      const n = NEG.exec(x);
      return n ? x.slice(0, Math.max(0, x.lastIndexOf(',', n.index))) : x;
    })
    .join(' ');
}

// Crypto named as the subject of a rule or a warning: "Cryptoassets are not protected", "crypto is high risk".
const CRYPTO_SUBJECT = /\b(?:crypto(?:assets?|currenc(?:y|ies))?|bitcoin|tokens?|digital\s+assets?)\s+(?:is|are|isn['’]t|aren['’]t)\s+(?:not\s+)?(?:protected|covered|regulated|high[- ]risk|volatile|risky|unregulated)\b/gi;

/** The kind of firm the page describes, or nothing when it does not say clearly. */
export function guessCategory(text: string, financial: boolean): Category | undefined {
  const said = withoutDenials(text);
  const score = new Map<Category, number>();
  for (const [kind, re, weight] of KIND_SIGNS) score.set(kind, (score.get(kind) ?? 0) + (said.match(re)?.length ?? 0) * weight);
  // "Cryptoassets are not protected by the FSCS" denies the protection, not the crypto: the page is about crypto.
  score.set('crypto-exchange', (score.get('crypto-exchange') ?? 0) + (text.match(CRYPTO_SUBJECT)?.length ?? 0) * 3);
  let [best, points] = [...score.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
  // Crypto words outrank bank words: an exchange talks about deposits and protection too, and a bank that sells
  // crypto says it plainly ("a bank").
  const crypto = score.get('crypto-exchange') ?? 0;
  if (best === 'bank' && crypto > 0 && !/\b(?:is|are)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,3}bank\b|\bbanking\s+licen[cs]e\b/i.test(said)) [best, points] = ['crypto-exchange', Math.max(crypto, points ?? 0)];
  // A page that names no regulator or scheme is only given a financial kind when it says so plainly.
  if (!best || !points || (!financial && points < 3)) return undefined;
  return best;
}

// A tiered fee is read by its parts, in any order: words that say a sum costs nothing ("free", "no fee", "costs
// nothing"), the sum itself after "up to", "the first" or "below", and the charge past it after or before "then",
// "after that", "beyond that" or "over that". So "free up to $500 a month, then 3.1%", "no fee on the first £200
// each month, 2% after that" and "first £400 free, 1.75% above that" are each a free limit and a fee.
const FREE_SAID = /\b(?:free(?![- ](?:trial|plan|tier|version|account|forever))|fee[- ]free|no\s+(?:extra\s+|[A-Z][\w-]*\s+)?(?:fees?|charges?|cost)|nothing|without\s+(?:a\s+|any\s+)?(?:fee|charge)|at\s+no\s+(?:extra\s+)?(?:cost|charge))\b/i;
const LIMIT_LEAD = /\b(?:up\s+to|upto|(?:the\s+)?first|below|under|less\s+than)\s+$/i;
const AFTER_BEFORE =
  /(?:\bthen|\bthereafter|\bafter\s+(?:that|which|this)|\b(?:above|beyond|over|past)\s+(?:that|this|which|it)|\bon\s+(?:anything|everything|amounts?)\s+(?:above|beyond|over)(?:\s+(?:that|this|it))?)\s*,?\s*(?:(?:we|you|it|they)\s+(?:charge|pay)s?\s+|(?:the\s+)?(?:fee|charge|cost)\s+(?:is|becomes)\s+|(?:it|there)\s+is\s+|it\s+costs\s+|costs?\s+|(?:a|an)\s+)?(?:just\s+|only\s+)?$/i;
const AFTER_AFTER = /^\s*(?:(?:fee|charge)\s+)?(?:applies\s+)?(?:after\s+(?:that|this)|thereafter|(?:above|beyond|over|past)\s+(?:that|this|it)|on\s+(?:anything|everything|amounts?|the\s+rest)\b(?:\s+(?:above|beyond|over)\b(?:\s+(?:that|this|it)\b)?)?)/i;
const PERIOD = /\b(?:per|a|an|each|every)\s+(day|week|month|year)\b|\b(daily|weekly|monthly|yearly|annually)\b/i;
const PERIOD_WORD: Record<string, string> = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year', annually: 'year' };

/** "Withdrawals" reads "withdrawal" before "fee". */
const singular = (s: string) => (/[a-z]{3}$/i.test(s) ? s.replace(/(?<![sui])s$/i, '') : s);

interface Tier {
  limitLabel: string;
  limit: string;
  feeLabel: string;
  fee: string;
  /** Where the two numbers sit in the line, so they are not read again as prices. */
  at: number[];
}

/** The free limit and the fee past it, from each tiered sentence in a line. */
function tiers(line: string, heading: string): Tier[] {
  const out: Tier[] = [];
  const sums = new RegExp(`${MONEY.source}|${PERCENT.source}`, 'gi');
  let from = 0;
  const said = line.split(/(?<=[.!?])\s+/);
  for (let i = 0; i < said.length; i++) {
    const base = line.indexOf(said[i]!, from);
    from = base + said[i]!.length;
    // "Free up to $500 a month. Over that, we charge 2%." reads the charge from the next sentence.
    const next = said[i + 1];
    const sentence = next && /^(?:over|above|beyond|after|past|then|thereafter)\b/i.test(next) ? line.slice(base, line.indexOf(next, from) + next.length) : said[i]!;
    const free = FREE_SAID.exec(sentence);
    if (!free) continue;
    const all = [...sentence.matchAll(sums)].map((m) => ({ text: m[0], at: m.index!, end: m.index! + m[0].length, money: MONEY.test(m[0]) && !PERCENT.test(m[0]) }));
    // The free sum: money after "up to", "the first" or "below", with "free" or "no fee" in the same part of the sentence.
    const limit = all.find((x) => {
      if (!x.money || !LIMIT_LEAD.test(sentence.slice(0, x.at))) return false;
      const part = sentence.slice(0, x.at).split(/[,;]/).pop()! + sentence.slice(x.at).split(/[,;]/)[0]!;
      return FREE_SAID.test(part);
    });
    if (!limit) continue;
    // The charge past it: a sum with "then" or "after that" before it, or "after that" or "beyond that" after it.
    const fee = all.find((x) => x !== limit && (AFTER_BEFORE.test(sentence.slice(Math.max(limit.end, x.at - 60), x.at)) || AFTER_AFTER.test(sentence.slice(x.end))));
    if (!fee) continue;
    // What is free: the words before the first of the free words, the limit and the fee, such as "Cash withdrawals:".
    // Only the part of the sentence that holds the limit counts: in "Spending abroad has no fees, and cash
    // withdrawals abroad are free up to £200", the limit is on cash withdrawals.
    const cut = [...sentence.slice(0, limit.at).matchAll(/[,;]/g)].pop();
    let partStart = cut ? cut.index! + 1 : 0;
    const freeHere = new RegExp(FREE_SAID.source, 'i').exec(sentence.slice(partStart, limit.at));
    if (partStart && !freeHere) partStart = 0;
    const freeAt = freeHere ? partStart + freeHere.index : free.index;
    const leadAt = sentence.slice(0, limit.at).search(/\b(?:up\s+to|upto|(?:for|on|of)\s+(?:the\s+)?first|the\s+first|first|below|under|less\s+than)\s+$/i);
    const lead = Math.min(freeAt, leadAt < 0 ? Infinity : leadAt, fee.at);
    const whatOf = (from: number) =>
      tidy(
        tidy(sentence.slice(from, Math.max(from, lead)))
          .replace(/\s+(?:is|are|costs?|comes?|come|carry|carries|have|has|incurs?|attracts?|gets?)$/i, '')
          .replace(/\s+(?:with|at|from|on|through|via|using)\s+[A-Z][\w-]*(?:\s+[A-Z][\w-]*)?$/, '')
          .replace(/\s+(?:collected|made|taken|sent|processed|paid|received)$/i, '')
          .replace(FILLER, ''),
      );
    let what = whatOf(partStart);
    if (partStart && (!what || /^(?:it|it['’]s|this|that|they|there)$/i.test(what))) what = whatOf(0);
    // "Free ATM withdrawals up to £400 a month": what is free comes after the word "free".
    if (!what && freeAt === lead && /^free$/i.test((freeHere ?? free)[0]) && leadAt > freeAt) {
      const after = tidy(sentence.slice(freeAt + (freeHere ?? free)[0].length, leadAt)).replace(/\s+(?:are|is|of)$/i, '');
      if (after && words(after) <= 4 && /^[A-Za-z]/.test(after)) what = after;
    }
    what = what || heading;
    if (!what || words(what) > 5) continue;
    const thing = what.charAt(0).toLowerCase() + what.slice(1);
    // "each month" can sit before or after the word "free": "first £400 free each month".
    const seg = sentence.slice(limit.end, fee.at > limit.end ? fee.at : undefined).split(/[,;]/)[0]!;
    const per = PERIOD.exec(seg);
    const period = per ? (per[1] ?? PERIOD_WORD[per[2]!.toLowerCase()])!.toLowerCase() : '';
    out.push({
      limitLabel: `Free ${/^[A-Z]{2,}/.test(what) ? what : thing} limit`,
      limit: `${limit.text.trim()}${period ? ` per ${period}` : ''}`,
      feeLabel: `${singular(what)} fee`,
      fee: withUnit(fee.text, sentence.slice(fee.end)),
      at: [base + limit.at, base + fee.at],
    });
  }
  return out;
}

/**
 * A fee tiered by volume, as one row: "Trading fees depend on 30 day volume: 0.50% up to £10,000, 0.25% from
 * £10,000 to £100,000, and 0.10% above £100,000" is a trading fee of 0.50%, 0.25% or 0.10%, by amount.
 */
function volumeTiers(line: string): { label: string; value: string; at: number[]; words: string }[] {
  const out: { label: string; value: string; at: number[]; words: string }[] = [];
  let base = 0;
  for (const sentence of line.split(/(?<=[.!?])\s+/)) {
    const at0 = line.indexOf(sentence, base);
    base = at0 + sentence.length;
    const rates = [...sentence.matchAll(new RegExp(PERCENT.source, 'g'))];
    if (rates.length < 2) continue;
    const banded = rates.every((r) =>
      /^\s*(?:(?:a|per)\s+(?:year|month|annum)\s+)?(?:(?:for|on)\s+(?:the\s+)?(?:(?:amounts?|volumes?|trades?|part|portion|anything|everything|balances?|rest)\s+)?)?(?:(?:the\s+)?first|up\s+to|to|from|above|over|below|under|between|beyond)\s+(?:[£$€]?\s?\d|that\b|this\b)/i.test(sentence.slice(r.index! + r[0].length)),
    );
    if (!banded) continue;
    const before0 = sentence.slice(0, rates[0]!.index!);
    // "Lumivo Pay charges a tiered fee per transfer: 0.60% on the first £1,000" is the transfer fee, and
    // "Quillmere charges a custody fee of 0.40% a year on the first £50,000" the custody fee.
    const charged = /\b(?:charges?|has|uses|takes|applies)\s+(?:a\s+|an\s+)?(?:tiered\s+|banded\s+)?((?:[a-z-]+\s+)?(?:fee|commission|charge|rate|spread)s?)(?:\s+(?:per|on|for)\s+(?:each\s+|every\s+)?([a-z]{3,}))?(?:\s+of)?\s*:?\s*$/i.exec(before0.split(/,\s*/).pop()!);
    const lead = charged
      ? `${charged[2] ? `${singular(charged[2])} ` : ''}${charged[1]!.replace(/^(?:tiered|banded|flat)\s+/i, '')}`
      : tidy(before0.split(':')[0]!.replace(/\s+(?:depends?|var(?:y|ies)|are|is|based|tiered|set|ranges?|go(?:es)?|starts?|falls?|drops?)\b.*$/i, ''));
    if (!lead || words(lead) > 4 || !/\b(?:fees?|commission|charges?|rates?|spreads?)$/i.test(lead)) continue;
    const label = lead.replace(/^\w/, (c) => c.toUpperCase()).replace(/\b(fee|charge|rate|spread)s$/i, '$1');
    // A worked example after the bands ("so £60,000 costs £220 a year") is not part of the fee.
    const body = sentence.slice(rates[0]!.index!).split(/,?\s+(?:so|which\s+(?:is|means|comes\s+to))\b/i)[0]!;
    const value = body.replace(/[.;!?]+$/, '').replace(/,?\s+and\s+(?=\d)/g, ', ').trim();
    const all = [...sentence.slice(rates[0]!.index!).matchAll(new RegExp(`${MONEY.source}|${PERCENT.source}`, 'gi'))].map((m) => at0 + rates[0]!.index! + m.index!);
    // "Transfer fee" is also said "a fee on transfers" or "a fee per transfer".
    const thing = /^(\w+)\s+(fee|charge|commission)$/i.exec(label);
    const also = thing && charged?.[2] ? [`${thing[2]} on ${thing[1]!.toLowerCase()}s`, `${thing[2]} per ${thing[1]!.toLowerCase()}`, `${thing[2]} on each ${thing[1]!.toLowerCase()}`, `${thing[2]} for each ${thing[1]!.toLowerCase()}`].join(', ') : '';
    out.push({ label, value, at: all, words: also });
  }
  return out;
}

// "Delivery is included in the price", "Standard is free": a thing said to cost nothing, as a row of its own.
const FREE_ROW = /^(?:(?:The|Our|Your)\s+)?([A-Za-z][\w-]*(?:\s+[a-z][\w-]*){0,3})\s+(?:is|are)\s+(?:always\s+|also\s+)?(?:included(?:\s+(?:in\s+(?:the|every|each|your)\s+(?:price|box|plan|subscription|order)|at\s+no\s+(?:extra\s+)?cost|for\s+free))?|free(?:\s+of\s+charge)?)\s*[.!]?$/;
// Things a page calls included or free that are services, not plan names, so they are found in lower case too.
// How long a free trial lasts, said any of the usual ways. The number and its unit are captured in pairs.
const CONTRACT_LENGTH = /\b(?:contract\s+(?:length|term|period)|minimum\s+(?:contract\s+)?(?:term|period|contract(?:\s+length)?)|(?:contract|term)\s+lasts)\s*(?:is|of|:|-)?\s*(\d{1,2})[\s-]*(months?|years?)\b|\b(\d{1,2})[\s-]*(months?|years?)\s+(?:minimum\s+)?(?:contract|minimum\s+term|fixed\s+term|term\s+contract)\b/i;
const TRIAL_LENGTH =
  /\b(\d{1,3})[- ](day|week|month)s?\s+(?:free\s+)?trial\b|\b(?:free\s+)?trial(?:\s+period)?(?:\s+length)?\s*(?::|=|\bis\b|\blasts\b|\bof\b|\bfor\b|\s-\s)\s*(?:a\s+full\s+|just\s+|only\s+)?(\d{1,3})\s+(days?|weeks?|months?)\b|\bfree\s+(?:for\s+)?(?:the\s+first\s+)?(\d{1,3})\s+(days?|weeks?|months?)\b|\b(\d{1,3})\s+(days?|weeks?|months?)\s+free\b(?!\s+(?:delivery|shipping|returns?|cancellation))/i;
// A zero price is a free plan only when it is the price of a plan or of the service itself.
const PLAN_PRICE = /\b(?:plans?|tiers?|subscriptions?|memberships?|versions?|editions?|packages?|bundles?|price|pricing|monthly|per\s+month|a\s+month)\b/i;
// Never a fee, a charge, a deposit or a delivery line: "Setup fee: £0" is a free setup, not a free plan.
const NOT_A_PLAN_PRICE = /\b(?:fees?|charges?|deposits?|delivery|deliveries|shipping|postage|setup|set-up|installation|activation|connection|cancellation|exit|early\s+termination|termination|admin|administration|withdrawals?|transfers?|top-?ups?|card|replacement|late|penalty|excess|overage|commission|minimum|balance|interest)\b/i;
const SERVICE_THING = /^(?:delivery|shipping|postage|returns|setup|set-up|installation|onboarding|support|cancellation)$/i;

/** The money sign a page uses most, for a row of its own that costs nothing. */
const mainSign = (text: string) => (['£', '$', '€'].map((c) => [c, text.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![1] > 1 ? ['£', '$', '€'].map((c) => [c, text.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0] : '');

// "Staking is only available to UK customers": a product limited to some places, not where the brand as a whole is.
const ONLY_PLACE = /^([A-Z][\w-]*(?:\s+[a-z][\w-]*){0,3})\s+(?:is|are)\s+only\s+(?:available|offered|open|possible)\s+(?:to|in|for|from)\s+(.+?)[.!]?$/;
// Subjects that are the service itself, whose places are where the brand is: "Delivery is only available in the UK".
const SERVICE_SUBJECT = /^(?:it|we|this|delivery|shipping|the\s+service|service|the\s+app|app|accounts?|membership|sign-?ups?|registration|the\s+card|card)$/i;

// "Our boxes are not suitable for people with severe nut allergies": who the product is not for.
const NOT_SUITABLE = /\b([A-Za-z][\w-]*(?:\s+[\w-]+){0,3})\s+(?:is|are)\s+not\s+(?:suitable|safe|recommended)\s+for\s+([^.;,]+?)(?=\s+(?:because|as|since|due)\b|[.;,]|$)/;

/** Other ways answers name a product the page denies: "cat food" is also "a cat range", "cash pickup" is "collect cash". */
function alsoCalled(item: string): string {
  const food = /^([a-z]+)\s+food$/i.exec(item.trim());
  if (food) return [`${food[1]} range`, `${food[1]} recipes`, `food for ${food[1]}s`].join(', ');
  if (/^cash\s+pick-?up$/i.test(item.trim())) return 'cash collection, collect cash, collect the money as cash, collect it as cash, pickup points, pick-up points, pick up cash';
  return '';
}

/**
 * Page source pasted by mistake ("<table><tr><td>Pro</td>...") is turned back into the text a visitor reads, and
 * a decimal comma ("€9,99") reads as a decimal point.
 */
export function plainText(text: string): string {
  let t = text;
  if ((t.match(/<\/?[a-z][a-z0-9]*\b[^>]*>/gi)?.length ?? 0) >= 3) {
    t = t
      .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<\/(?:td|th)>/gi, ' | ')
      .replace(/<(?:br|hr)\b[^>]*>|<\/(?:p|div|li|tr|h[1-6]|section|article|header|footer|ul|ol|table|dt|dd)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&pound;/g, '£').replace(/&euro;/g, '€').replace(/&#36;|&dollar;/g, '$').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
  }
  return t.replace(/([£$€]\s?\d{1,3}),(\d{2})(?!\d)|(\d{1,3}),(\d{2})(\s?[€£$])/g, (_m, a, b, c, d, e) => (a ? `${a}.${b}` : `${c}.${d}${e}`));
}

// "Over $35", "orders of $25", "when you spend $50", "a minimum order of $20": the amount after is a threshold.
const THRESHOLD_LEAD = /\b(?:over|above|under|below|more\s+than|less\s+than|orders?\s+(?:of|over|above|from|worth|totall?ing)|spend(?:s|ing)?(?:\s+(?:over|above|of|at\s+least|more\s+than))?|when\s+you\s+spend|minimum\s+(?:order|spend|basket|purchase)(?:\s+(?:value\s+)?(?:of|is))?|at\s+least|for\s+orders(?:\s+(?:of|over|above|from))?|thresholds?(?:\s+(?:of|is|at))?|baskets?\s+(?:of|over|above))\s*:?\s*$/i;

// A region a price is given for: a country, a group of countries ("euro countries", "the eurozone") or a part of the world.
const REGION = String.raw`(?:the\s+)?(?:US|USA|UK|EU|EEA|United\s+States|United\s+Kingdom|euro\s*(?:zone|area)|eurozone|(?:other\s+)?(?:euro|EU|EEA|European|Nordic|Asian|other)\s+(?:countries|markets|regions)|rest\s+of\s+(?:the\s+)?(?:world|Europe)|Europe|Asia|Latin\s+America|Nordics|Canada|Australia|New\s+Zealand|Ireland|France|Germany|Spain|Italy|Netherlands|Belgium|Portugal|Austria|Sweden|Norway|Denmark|Finland|Poland|Switzerland|Japan|India|Singapore|Hong\s+Kong|Mexico|Brazil|South\s+Africa|UAE)`;
const REGION_ITEMS = [
  new RegExp(String.raw`^(${MONEY.source})((?:\s*(?:\/\s*|(?:a|an|per)\s+)(?:month|year|mo|yr|week))?)\s+in\s+(${REGION})$`, 'i'),
  new RegExp(String.raw`^in\s+(${REGION})\s*:?\s*(?:it\s+is\s+|it['’]s\s+)?(${MONEY.source})((?:\s*(?:\/\s*|(?:a|an|per)\s+)(?:month|year|mo|yr|week))?)$`, 'i'),
  new RegExp(String.raw`^(${MONEY.source})((?:\s*(?:\/\s*|(?:a|an|per)\s+)(?:month|year|mo|yr|week))?)\s*\(\s*(${REGION})\s*\)$`, 'i'),
];

/** Prices given region by region in one sentence, as one row per plan: "$119.99 in the US, or £99.99 in the UK". */
function regionalPrices(line: string, heading: string): { label: string; value: string; at: number[] }[] {
  const out: { label: string; value: string; at: number[] }[] = [];
  let from = 0;
  for (const sentence of line.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    const base = line.indexOf(sentence, from);
    from = base + sentence.length;
    // "Family plan (up to six learners): ..." is the Family plan: the words in brackets are a note on it.
    const named = /^\s*(?:[-*•]\s*)?([A-Z][\w'’ -]{0,40}?)\s*(?:\([^()]{1,80}\)\s*)?:\s*/.exec(sentence);
    const name = named ? named[1]!.trim() : heading;
    if (!name || words(name) > 5) continue;
    const restAt = named ? named[0].length : 0;
    const rest = sentence.slice(restAt).replace(/[.!?]+\s*$/, '');
    const items = rest.split(/\s*[,;]\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+(?=in\s|[£$€])/).map((x) => x.trim()).filter(Boolean);
    if (items.length < 2) continue;
    const read = items.map((item) => {
      for (const [k, re] of REGION_ITEMS.entries()) {
        const m = re.exec(item);
        if (!m) continue;
        const [money, unit, region] = k === 1 ? [m[2]!, m[3] ?? '', m[1]!] : [m[1]!, m[2] ?? '', m[3]!];
        return { money: money.trim(), unit, region: region.trim() };
      }
      return undefined;
    });
    if (read.some((x) => !x)) continue;
    const at: number[] = [];
    let look = base + restAt;
    for (const x of read) {
      const i = line.indexOf(x!.money, look);
      if (i < 0) break;
      at.push(i);
      look = i + x!.money.length;
    }
    if (at.length !== read.length) continue;
    const label = /\b(?:price|fee|cost|charge|rate|pricing)\b/i.test(name) ? name : `${name} price`;
    // "$119.99 a year in the US, £89.99 in the UK": the period said once holds for the places after it.
    let unit = '';
    const value = read
      .map((x) => {
        if (x!.unit.trim()) unit = x!.unit;
        return `${withUnit(x!.money, x!.unit.trim() ? x!.unit : unit)} in ${x!.region.replace(/^(?:US|USA|UK|EU|EEA)$/, 'the $&')}`;
      })
      .join(', or ');
    out.push({ label, value, at });
  }
  return out;
}

// The line under a plan's name on a stacked plan card: its price, or a word that stands for one.
const CARD_PRICE = /^\s*(?:(?:CA|C|AU|A|US)?[£$€]\s?\d|\d+(?:[.,]\d+)?\s?(?:GBP|USD|EUR)\b|Free\b|Contact\s+(?:sales|us)\b|Custom(?:\s+pricing)?\b|Talk\s+to\s+(?:sales|us)\b|Let's\s+talk\b|Get\s+a\s+quote\b|Request\s+a\s+quote\b)/i;
// An FAQ question about whether the brand has something: "Do you offer a self-hosted version?", "Is there a mobile app?".
const FAQ_THING = /^(?:(?:do|does)\s+(?:you|we|it|[A-Z][\w-]*)\s+(?:offer|have|provide|support|sell|include)|(?:is|are)\s+there|can\s+I\s+(?:get|use|buy))\s+((?:a|an|any|some)\s+)?([a-z][\w\s-]{2,40}?)\?$/i;

// "No. Fernwick is cloud only." keeps the sentence after the Yes or No, so a note reads on its own.
const faqNote = (answer: string) => {
  const rest = answer.replace(/^(?:yes|no)\b[.,!:;]?\s*/i, '');
  return (rest.split(/\s+/).length >= 4 ? rest : answer).replace(/^\w/, (c) => c.toUpperCase());
};

export function extractFacts(text: string): Extracted {
  text = plainText(text);
  const out: Extracted = { figures: [], products: [], markets: [], regulation: [], protection: [] };
  // Numbers in words are read as figures: "free up to a thousand pounds" is "free up to £1,000".
  // A row copied from a table keeps its cells apart: tabs become pipes before spaces are tidied.
  const rawLines = text.split(/\r?\n/).map((l) => (/\S\t+\S/.test(l) ? l.trim().replace(/\t+/g, ' | ') : l).replace(/\s+/g, ' ').trim());
  const lines = rawLines.map((l) => wordsToFigures(l));
  // Plan names the page prices, such as "Growth" and "Scale", so "99.99% on Enterprise" is read as one plan's number.
  const plans = new Set<string>();
  const seen = new Set<string>();
  const rawSeen = new Set<string>();
  const addFigure = (lab: string, value: string, note = '', alsoSaid = '', scope = '', merge = false, guessed = false) => {
    // "Brightwick Fixed 12 tariff price" is the Fixed 12 tariff price: the brand's own name adds nothing.
    for (const b of early ? [early, early.split(/\s+/)[0]!] : []) if (b.length >= 4 && lab.toLowerCase().startsWith(`${b.toLowerCase()} `) && words(lab) >= words(b) + 3) { lab = lab.slice(b.length).trim(); break; }
    const raw = lab.trim().toLowerCase();
    const firstRaw = !rawSeen.has(raw);
    rawSeen.add(raw);
    lab = tidyLabel(lab);
    // A plan name set in capitals on the page ("PRO", "BUSINESS") reads as "Pro"; real initials stay as they are.
    let l = tidy(lab)
      .replace(/\b([A-Z]{3,12})\b/g, (w) => (/^(?:FSCS|FDIC|SIPC|NCUA|CDIC|ISA|ISAS|SSO|API|VAT|ATM|APR|AER|APY|SEPA|ACH|SWIFT|USD|GBP|EUR|SLA|SMS|CRM|SEO|ETF|ETFS|IBAN|BACS|CHAPS|NFT|NFTS|AWS|SAML|SCIM|GDPR|HIPAA|SOC|USDC|USDT|BTC|ETH|UAE|USA|KSA|EEA|GCC|APAC|EMEA|LATAM)$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
      .replace(/^\w/, (c) => c.toUpperCase());
    // "United Kingdom: 99p per transfer" reads as "United Kingdom price": it is the price in the UK.
    const led = /^(.+?)\s+(price|fee|charge)$/i.exec(l);
    const ledPlace = led ? placeWord(led[1]!, false) : undefined;
    if (led && ledPlace && words(led[1]!) <= 4) l = `${led[2]!.charAt(0).toUpperCase()}${led[2]!.slice(1).toLowerCase()} in ${ledPlace}`;
    const k = l.toLowerCase();
    // The same name given twice ("Representative APR is 11.9% on larger loans", "smaller loans have a representative
    // APR of 24.9%") keeps both values in one row, so an answer quoting either is not marked wrong.
    const same = seen.has(k) ? out.figures.find((f) => f.label.toLowerCase() === k) : undefined;
    // The same price in another currency ("Growth €45/month" after "Growth $49 / month") or billed another way
    // ("$10 per user per month when billed annually") is kept in the same row, so an answer quoting it is right.
    const sign = (v: string) => /^[£$€]/.exec(v.trim())?.[0] ?? '';
    const otherCurrency = !!same && !!sign(value) && !same.value.includes(sign(value));
    if (same && (firstRaw || merge || otherCurrency) && value && !same.value.includes(value.split(' ')[0]!)) same.value = `${same.value}, or ${value}`;
    // A label that names a place may run longer: "Fibre 150 price in Yorkshire and the Humber".
    if (!l || seen.has(k) || words(l) > (/\sin\s/.test(l) ? 10 : 7) || junkLabel(l)) return;
    seen.add(k);
    const plan = /^([A-Z][\w-]*)(?:\s+plan)?\s+price$/.exec(l);
    if (plan && !/^(?:Free|Monthly|Annual|Yearly|Minimum|Maximum|Total|Overage|Extra)$/.test(plan[1]!)) plans.add(plan[1]!);
    // A protection scheme's limit is named by the scheme: "protected by the FSCS up to £85,000".
    const scheme = /^(FSCS|FDIC|SIPC|NCUA|CDIC)\b.*\blimit$/.exec(l);
    const schemeWords = scheme ? [scheme[1]!, ...(scheme[1] === 'FSCS' ? ['Financial Services Compensation Scheme'] : [])].join(', ') : '';
    out.figures.push({ label: l, value, was: '', words: [alsoSaid, schemeWords].filter(Boolean).join(', '), note, ...(scope ? { scope } : {}), ...(guessed ? { guessed: true } : {}) });
  };

  // One row of a table: "Growth | $49 / month | $39 / month billed annually | 500,000 / month".
  const tableRow = (row: TableRow): string | undefined => {
    const name = tidy(row.name);
    if (!/^[A-Z0-9]/.test(name) || words(name) > 4 || MONEY.test(name)) return undefined;
    const money = (t: string) => new RegExp(MONEY.source, 'i').exec(t);
    const monthly = row.cells.find((c) => money(c.text) && MONTHLY_COL.test(c.header) && !ANNUAL_COL.test(c.header)) ?? row.cells.find((c) => money(c.text) && !ANNUAL_COL.test(c.header) && !ANNUAL_COL.test(c.text));
    const annual = row.cells.find((c) => c !== monthly && money(c.text) && (ANNUAL_COL.test(c.header) || ANNUAL_COL.test(c.text)));
    // A price cell with no period takes the one its header names: "Monthly | $49" is $49 a month.
    const period = (c: { header: string; text: string }) => (/\b(?:month|mo|year|yr|annum|week|day)\b/i.test(c.text) ? '' : /\bmonth/i.test(c.header) ? ' per month' : ANNUAL_COL.test(c.header) ? ' per year' : '');
    const main = monthly ?? annual;
    let said: string | undefined;
    if (main) {
      const m = money(main.text)!;
      const cell = `${main.text.slice(0, m.index + m[0].length)}${period(main)}${main.text.slice(m.index + m[0].length)}`;
      // "Yearly | $90" next to "Monthly | $9" is $90 for the year, never $90 a month: a yearly cell is a price per year
      // when it says so, or when it is far more than the monthly price.
      const num = (t: string) => Number(money(t)![0].replace(/[^\d.]/g, ''));
      const perYear = !!monthly && !!annual && !/\bmonth|\/\s*mo\b/i.test(annual.text) && (/\b(?:year|yr|annum)\b/i.test(annual.text) || num(annual.text) >= 2 * num(monthly.text));
      const alt = monthly && annual ? ` (${money(annual.text)![0].trim()} ${perYear ? 'per year' : 'billed annually'})` : '';
      said = `${name}: ${cell}${alt}`;
    }
    // Every row of a plan table names a plan, even one priced "Talk to us", so "99.99% on Enterprise" is read as Enterprise's.
    if (!/^free$/i.test(name) && words(name) === 1 && /^[A-Z][a-z]/.test(name)) plans.add(name);
    const scope = planScope(name);
    for (const c of row.cells) {
      if (c === monthly || c === annual || !c.header || !/\d/.test(c.text)) continue;
      const header = tidy(c.header);
      // "Events included" is the Growth event allowance; "Setup fee" is the Growth setup fee.
      const noun = header.replace(/\b(?:included|includes|per\s+month|a\s+month|monthly|limit|allowance|max(?:imum)?)\b/gi, '').replace(/\s+/g, ' ').trim();
      const allowance = noun !== header;
      const label = allowance && noun ? `${name} ${singular(noun.split(/\s+/).pop()!).toLowerCase()} allowance` : `${name} ${header.toLowerCase()}`;
      const amount = new RegExp(`${MONEY.source}|${PERCENT.source}`, 'i').exec(c.text);
      let value: string;
      if (amount) value = withUnit(amount[0], c.text.slice(amount.index + amount[0].length));
      else {
        const n = /\d[\d,]*(?:\.\d+)?(?:\s+(?:million|billion|thousand))?/i.exec(c.text);
        if (!n) continue;
        const rest = c.text.slice(n.index + n[0].length).replace(/^\s*\/\s*/, ' per ').trim();
        const hasNoun = /^[a-z]/i.test(rest) && !/^per\b/i.test(rest);
        value = `${n[0]}${!hasNoun && noun ? ` ${noun.toLowerCase()}` : ''}${rest ? ` ${rest}` : ''}`.replace(/\s+/g, ' ').trim();
      }
      // A column headed by a place ("UK | Ireland | US") holds that place's price: "Max 100GB price in the US".
      const place = amount && MONEY.test(amount[0]) ? placeLabel(header) : undefined;
      addFigure(place ? `${name} price in ${place}` : label, value, '', '', scope);
    }
    return said;
  };

  // One row of a table whose columns are places: "Max 100GB | £20 | €24 | $27" under "Plan | UK | Ireland | US" is the
  // Max 100GB price in the UK, in Ireland and in the US. A fee or rate row keeps its own name: "the monthly fee in the UAE".
  const placeColumnRow = (row: TableRow, kind = '') => {
    const name = tidy(row.name);
    if (!name || MONEY.test(name)) return;
    if (!/^free$/i.test(name) && words(name) === 1 && /^[A-Z][a-z]/.test(name)) plans.add(name);
    const scope = planScope(name);
    const charge = /\b(?:fees?|charges?|rates?|prices?|costs?|tariffs?|commissions?|limits?|allowances?)\b/i.test(name);
    for (const c of row.cells) {
      const h = c.header.replace(/[*_`]+/g, '').trim();
      const where = placeWord(h);
      if (!where || !/\d/.test(c.text)) continue;
      const amount = new RegExp(`${MONEY.source}|${PERCENT.source}`, 'i').exec(c.text);
      const value = amount && MONEY.test(amount[0]) && amount.index === 0 ? withUnit(amount[0], c.text.slice(amount.index + amount[0].length)) : tidy(c.text);
      // A row under a "Fee" or "Charge" header is that kind of charge: "Card replacement fee in France".
      const noun = /^(?:fees?|charges?)$/i.test(kind.trim()) ? ` ${kind.trim().toLowerCase().replace(/s$/, '')}` : ' price';
      addFigure(`${name}${charge ? '' : noun} in ${where}`, value, '', '', scope);
    }
  };

  // One row of a table of prices by place: "United Kingdom | £0 | £9.99 | £69.99" under "Region | Free | Plus monthly
  // | Plus yearly" is the Plus monthly price in the UK and the Plus yearly price in the UK. The place is how answers
  // name it ("EU (euro countries)" is the EU), and the words in brackets are a note, never part of a name.
  const placeRow = (row: TableRow) => {
    const where = placeWord(row.name) ?? placeLabel(row.name) ?? tidy(row.name.replace(/\s*\([^()]*\)/g, ' '));
    if (!where || MONEY.test(where)) return;
    for (const c of row.cells) {
      // "Starter per month" is the Starter monthly price, and "Pro per year" the Pro yearly price.
      const header = tidy(c.header.replace(/\s*\([^()]*\)/g, ' '))
        .replace(/\s*(?:\bper|\ba|\/)\s*(?:month|mo)\b/gi, ' monthly')
        .replace(/\s*(?:\bper|\ba|\/)\s*(?:year|yr|annum)\b/gi, ' yearly')
        .replace(/\s+/g, ' ')
        .trim();
      if (!header || !/\d/.test(c.text)) continue;
      const money = new RegExp(MONEY.source, 'i').exec(c.text) ?? /^\s*(\d+(?:\.\d+)?\s?(?:p|¢))(?![\w])/.exec(c.text);
      const zero = !!money && /^[£$€]?\s?0(?:\.0+)?(?:\s?(?:GBP|USD|EUR))?$/i.test(money[0].trim());
      // A free plan priced at nothing in every place is a free plan that is offered, not a price.
      if (zero && /^free\b/i.test(header)) {
        if (!out.products.some((p) => p.name === 'a free plan')) out.products.push({ name: 'a free plan', words: 'free tier, free version', yes: true, note: '' });
        continue;
      }
      // "Plus monthly" belongs to the Plus plan, so an answer naming Plus is read against it.
      // "Small parcel" or "Standing charge" names a thing, not a plan: only a lone name or one with a period is a plan.
      const plan = /^([A-Z][\w-]*)(?:\s+(?:monthly|yearly|annual|annually|weekly|daily|price|pricing|plan|tier))?$/.exec(header)?.[1];
      const planName = plan && !/^(?:Monthly|Yearly|Annual|Annually|Weekly|Daily|Price|Prices|Pricing|Cost|Costs|Fee|Fees|Per|Billed|Total|Standard|Free)$/i.test(plan) ? plan : '';
      if (planName) plans.add(planName);
      const scope = planName ? planScope(planName) : '';
      if (!money) {
        addFigure(`${header} in ${where}`, c.text.trim(), '', '', scope);
        continue;
      }
      const rest = c.text.slice(money.index + money[0].length);
      // A cell with no period takes the one its header names: "Plus yearly | $89.99" is $89.99 a year.
      const per = /\b(?:month|mo|year|yr|annum|week|day)\b/i.test(rest) ? '' : /\bmonth/i.test(header) ? ' per month' : ANNUAL_COL.test(header) ? ' per year' : /\bweek/i.test(header) ? ' per week' : '';
      const value = `${withUnit(money[0], rest)}${per}`;
      // "Per hour" is the price per hour; "Daily pass" is the daily pass price.
      const label = /^per\s/i.test(header) ? `Price ${header.toLowerCase()}` : /\b(?:price|pricing|fee|cost|charge|rate|tariff)s?\b/i.test(header) ? header : `${header} price`;
      addFigure(`${label} in ${where}`, value, '', '', scope);
    }
  };

  // The brand, worked out up front so "Ferrowyn is only available to customers in the UK" is read as where the brand
  // is, not as a product called Ferrowyn limited to some places.
  const siteAll = /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co\.uk|io|ai|app|co|net|org|uk|eu))\b/i.exec(text);
  const early = brandName(text, siteAll?.[1]?.toLowerCase());
  const isBrand = (s: string) => !!early && anyWord([early, early.split(/\s+/)[0]!]).test(s);

  let heading = '';
  // The heading as the page wrote it, before numbers in words became figures: "One-Year Fixed Bond".
  let headingRaw = '';
  // The section a line sits under, kept across bullet lines until the next heading.
  let section = '';
  // A line such as "We cannot accept customers living in:" that the places on the lines below finish.
  let placeLead: { yes: boolean; only: boolean } | undefined;
  // Places only a product was said to be kept from, which a line about the brand itself overrules.
  const softPlaces = new Set<string>();
  // The period of the last plan price, for a sibling plan that leaves it out: "Classic ... a week for £38. Family
  // ... for £62" is £62 a week.
  let planPeriod = '';
  // The plan card a line sits on: "Enterprise" over "Contact sales", "SSO and SCIM", "99.9% uptime SLA". A card
  // ends at the next blank line or the next card.
  let card = '';
  // What a plan card lists: "Slack and Jira integrations", "SSO and SCIM", "Priority email support".
  const cardFeature = (line: string, plan: string) => {
    const l = line.trim().replace(/^[-*\u2022]\s*/, '');
    if (words(l) > 6 || /[.!?]$/.test(l) || /\d/.test(l)) return;
    const add = (name: string, also = '') => {
      if (!out.products.some((p) => bareName(p.name) === bareName(name))) out.products.push({ name, words: also, yes: true, note: `Listed on the ${plan} plan.`, scope: planScope(plan) });
    };
    const tools = /^((?:[A-Z][\w.]*)(?:(?:\s*,\s*|\s+and\s+|\s*,\s*and\s+)[A-Z][\w.]*)*)\s+integrations?$/.exec(l);
    if (tools) {
      for (const t of tools[1]!.split(/\s*,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean)) add(`${t} integration`, `integrates with ${t}, connects to ${t}, ${t} integration`);
      return;
    }
    const kit = l.split(/\s*,\s*(?:and\s+)?|\s+and\s+/);
    const known: Record<string, string> = { SSO: 'single sign-on, SAML', SCIM: 'user provisioning', SAML: 'single sign-on, SSO', 'audit logs': 'audit log', 'API access': 'API', 'single sign-on': 'SSO' };
    if (kit.every((k) => Object.keys(known).some((n) => n.toLowerCase() === k.toLowerCase()))) {
      for (const k of kit) add(k, known[Object.keys(known).find((n) => n.toLowerCase() === k.toLowerCase())!]!);
      return;
    }
    if (/^(?:(?:priority|dedicated|24\/7|phone|email|chat|live\s+chat|community|premium)\s+)+(?:[a-z]+\s+)?(?:support|success\s+manager|account\s+manager)$/i.test(l)) add(l.charAt(0).toLowerCase() + l.slice(1));
  };
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li]!;
    if (!line.trim()) {
      card = '';
      continue;
    }
    const cardName = /^\s*([A-Z][a-z][\w-]*(?:\s+[A-Z][a-z][\w-]*)?)\s*$/.exec(line)?.[1];
    if (cardName && !HEADING_PHRASE.test(cardName) && !/^(?:Free|Pricing|Plans?|Features?|Monthly|Annual|Yearly)$/i.test(cardName) && CARD_PRICE.test(lines[li + 1] ?? '')) {
      card = cardName;
      plans.add(cardName);
    }
    else if (card) cardFeature(line, card);
    // "Is there a mobile app?" answered "Yes, ..." or "No. ..." on the next line: the page says whether it offers it.
    const asked = FAQ_THING.exec(line.trim());
    const answer = (lines[li + 1] ?? '').trim();
    const yesNo = /^(yes|no)\b/i.exec(answer);
    if (asked && yesNo && !/\b(?:discounts?|prices?|pricing|costs?|fees?|refunds?|trials?|charges?|free)\b/i.test(asked[2]!) && words(asked[2]!) <= 5) {
      const name = `${asked[1] && /^an?\s/i.test(asked[1]) ? asked[1].toLowerCase() : ''}${asked[2]!.trim()}`;
      if (!out.products.some((p) => bareName(p.name) === bareName(name))) out.products.push({ name, words: alsoCalled(name), yes: /^yes$/i.test(yesNo[1]!), note: faqNote(answer) });
    }
    // A table is read by its column headers, row by row, and its lines are not read again as text.
    const table = readTable(lines, li);
    const placeRows = !!table && placeTable(table) && !(placeColumns(table) && !table.rows.every((r) => placeWord(r.name, false)));
    if (table && placeRows) {
      // "Region | Free | Plus monthly | Plus yearly": each price is named by its column and its place.
      for (const row of table.rows) placeRow(row);
      lines.splice(li, table.end - li);
      rawLines.splice(li, table.end - li);
      li--;
      continue;
    }
    if (table && placeColumns(table)) {
      // "Plan | UK | Ireland | US": every cell is a price in the place its column names, the leftmost place column too.
      for (const row of table.rows) placeColumnRow(row, table.head[0] ?? '');
      lines.splice(li, table.end - li);
      rawLines.splice(li, table.end - li);
      li--;
      continue;
    }
    if (table) {
      // Prices become a line of their own, "Growth: $49 / month ($39 billed annually)", read like any other price line.
      const said = table.rows.map((row) => tableRow(row)).filter((x): x is string => !!x);
      lines.splice(li, table.end - li, ...said);
      rawLines.splice(li, table.end - li, ...said);
      li--;
      continue;
    }
    // "Withdrawals: free up to £500 a month, then 1%" is two rows: the free limit, and the fee past it.
    const taken = new Set<number>();
    // "From 1 September 2026 Growth rose from $25 to $29": the old value of a plan, kept with it once it is found.
    const changes = [...line.matchAll(new RegExp(`\\b([A-Z][\\w-]*(?:\\s+[A-Z][\\w-]*)?)\\s+(?:rose|went(?:\\s+up|\\s+down)?|increased|fell|dropped|changed|moved|jumped|climbed)\\s+from\\s+(${MONEY.source})\\s+to\\s+(${MONEY.source})`, 'g'))];
    // "Growth went from $39 to $49 a month and Scale from $149 to $199": the second change leaves out its verb.
    if (changes.length) changes.push(...line.matchAll(new RegExp(`\\b(?:and|while)\\s+([A-Z][\\w-]*(?:\\s+[A-Z][\\w-]*)?)\\s+from\\s+(${MONEY.source})\\s+to\\s+(${MONEY.source})`, 'g')));
    for (const m of changes) {
      taken.add(m.index! + m[0].indexOf(m[2]!, m[1]!.length));
      taken.add(m.index! + m[0].lastIndexOf(m[3]!));
    }
    for (const m of line.matchAll(CHANGE_ANY)) {
      taken.add(m.index! + m[0].indexOf(m[1]!));
      taken.add(m.index! + m[0].lastIndexOf(m[2]!));
    }
    // "£14.50 a month for contents only, £21 a month for buildings only": the price comes first and what it buys after.
    // "A standing charge of 52p a day for electricity and 29p a day for gas": each is that thing's standing charge.
    let namedCharge: { end: number; name: string } | undefined;
    for (const m of line.matchAll(PRICE_FOR)) {
      const at = m.index!;
      if (taken.has(at)) continue;
      const thing = m[3]!.trim().replace(/\s+only$/i, '').replace(/^(?:the|a|an)\s+/i, '');
      if (!thing || words(thing) > 5 || /\b(?:each|every|per|first|up\s+to|over|under|example)\b/i.test(thing) || NOT_A_PRODUCT.test(thing.replace(/\b(?:cover|plan)\b/gi, ''))) continue;
      const pre = line.slice(Math.max(0, at - 40), at);
      const own = /\b((?:standing|daily|monthly|annual|exit|late|service|delivery|booking|admin|set-?up|membership|subscription)\s+(?:charge|fee)|deposit|excess)\s+(?:of\s+|is\s+|at\s+)?$/i.exec(pre);
      const carried = !own && namedCharge && /^\s*(?:,\s*)?(?:and|or|,)\s*$/.test(line.slice(namedCharge.end, at)) ? namedCharge.name : undefined;
      const charge = own?.[1]?.toLowerCase() ?? carried;
      namedCharge = charge ? { end: at + m[0].length, name: charge } : undefined;
      addFigure(charge ? `${thing} ${charge}` : `${thing} price`, `${m[1]!.trim()}${m[2] ? ` per ${m[2].toLowerCase()}` : ''}`, '', `${thing} only`);
      taken.add(at);
    }
    for (const v of volumeTiers(line)) {
      addFigure(v.label, v.value, '', v.words);
      for (const at of v.at) taken.add(at);
    }
    for (const t of tiers(line, heading)) {
      addFigure(t.limitLabel, t.limit);
      addFigure(t.feeLabel, t.fee);
      for (const at of t.at) taken.add(at);
    }
    // "Family plan: $119.99 in the US, £99.99 in the UK, in euro countries €99.99": one price per region, kept in one
    // row for the plan, so a place is never read as a product of its own ("euro countries price").
    for (const r of regionalPrices(line, heading)) {
      addFigure(r.label, r.value);
      for (const at of r.at) taken.add(at);
    }
    // Prices and percentages, each with the words in front of it, or the heading above it, as its name.
    const amounts = [...line.matchAll(new RegExp(`${MONEY.source}|${PERCENT.source}`, 'gi'))];
    // A worked example only adds up the prices already given: "Worked example: 3,000 kWh costs £744 ...", "so two
    // bikes cost £5 a month", "£6 plus seven times £2, which is £20". Its sums are not prices of their own.
    {
      let at = 0;
      for (const sentence of line.split(/(?<=[.!?])\s+/)) {
        const start = line.indexOf(sentence, at);
        at = start + sentence.length;
        const whole = /^(?:a\s+)?(?:worked\s+)?examples?\b|^for\s+(?:example|instance)\b|^e\.g\./i.test(sentence);
        const sum = /,?\s+(?:so\s+(?!far\b)|which\s+(?:is|comes\s+to|makes)\b|that['’]s\b|making\b|for\s+a\s+total\b|in\s+total\b)/i.exec(sentence);
        const from = whole ? 0 : sum && /\d/.test(sentence.slice(0, sum.index)) ? sum.index : -1;
        if (from < 0) continue;
        for (const a of amounts) if ((a.index ?? 0) >= start + from && (a.index ?? 0) < at) taken.add(a.index ?? 0);
      }
    }
    let from = 0;
    let forBase: { at: number; label: string } | undefined;
    let lastSentAt = -1;
    for (const a of amounts) {
      const at = a.index ?? 0;
      if (taken.has(at)) {
        from = at + a[0].length;
        continue;
      }
      // "(was £3.99)", "previously £300", "raised from $9" or "$9 until August 2026" is the earlier value of the
      // number just before it.
      const last = out.figures[out.figures.length - 1];
      const untilDate = UNTIL_DATE.test(line.slice(at + a[0].length)) && !!last && (amounts.indexOf(a) > 0 || /^\s*\(?\s*(?:it\s+)?was\b/i.test(line));
      // "Previously the Everyday Saver paid 2.50%", "Price update: Team was $12 before March": an old value said in a
      // sentence of its own.
      const sentStart = Math.max(0, ...[...line.slice(0, at).matchAll(/[.!?](?:\s+|$)/g)].map((m) => m.index! + m[0].length));
      const sentLead = line.slice(sentStart, at);
      const pastSentence = /^\s*(?:[\w ]{0,20}:\s*)?(?:previously|formerly|originally|until|before|up\s+until|last\s+year)\b/i.test(sentLead) && /\b(?:was|were|paid|cost|charged|used\s+to\s+(?:be|cost|pay))\s*:?\s*$/i.test(sentLead);
      // "The old US monthly price of $14.99 has been retired": an old value, of the row its words name.
      const oldLead = OLD_LEAD.exec(sentLead);
      const oldAfter = OLD_AFTER.test(line.slice(at + a[0].length));
      // "It launched in January 2026 at $2.99 but the price rose in September": a launch price the sentence says has
      // since changed is an old value.
      const sentRest = line.slice(at + a[0].length).split(/[.!?](?:\s|$)/)[0] ?? '';
      const launchOld = LAUNCH_AT.test(sentLead) && LATER_CHANGE.test(sentRest) && out.figures.length > 0;
      if (PREVIOUS.test(line.slice(Math.max(0, at - 30), at).replace(/[([]\s*$/, '')) || untilDate || pastSentence || launchOld || ((oldLead || oldAfter) && out.figures.length > 0)) {
        const was = a[0].trim();
        // "US monthly": every word must be in the row's name, and a place must be the row's place.
        const quals = (oldLead?.[1] ?? '').trim().split(/\s+/).filter((w) => w.length >= 2 && !/^(?:the|a|an|our|its|their|your|plan)$/i.test(w));
        const placesOf = (t: string) => placeMentions(t).map((p) => p.index);
        const qualRow = quals.length
          ? out.figures.find(
              (f) =>
                !f.was &&
                (/^[£$€]/.exec(f.value.trim())?.[0] ?? '') === (/^[£$€]/.exec(was)?.[0] ?? '') &&
                quals.every((w) => (placesOf(w).length ? placesOf(f.label).some((i) => placesOf(w).includes(i)) : new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(f.label))),
            )
          : undefined;
        // The row the sentence names ("Team was $12") wins over the row said just before it.
        const stem = (l: string) => l.replace(/\s+(?:price|fee|interest\s+rate|rate|limit|charge|cost)$/i, '').toLowerCase();
        const named = out.figures
          .filter((f) => stem(f.label).length >= 3 && new RegExp(`\\b${stem(f.label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(sentLead))
          .sort((x, y) => stem(y.label).length - stem(x.label).length)[0];
        const firstWord = (l: string) => stem(l).split(/\s+/)[0]!;
        const byFirst = named ? [] : out.figures.filter((f) => firstWord(f.label).length >= 4 && new RegExp(`\\b${firstWord(f.label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(sentLead));
        // "It was 27.4p per kWh until March" with no name: the recent row in the same unit whose value is closest.
        const num = (v: string) => Number((/\d[\d,]*(?:\.\d+)?/.exec(v)?.[0] ?? 'NaN').replace(/,/g, ''));
        const unitOf = (v: string) => `${/^[£$€]/.exec(v)?.[0] ?? ''}${/^\S*?(p|%)(?=\s|$)/.exec(v)?.[1] ?? ''}|${line.slice(at + a[0].length).match(/^\s*(per\s+\w+)/i)?.[1]?.toLowerCase() ?? ''}`;
        const wasNum = num(was);
        const near = out.figures
          .slice(-4)
          .filter((f) => !f.was && (f.value.split(' ')[0]!.replace(/[\d.,]/g, '') === was.replace(/[\d.,]/g, '')) && (!/per\s+\w+/i.test(unitOf(was).split('|')[1]!) || f.value.toLowerCase().includes(unitOf(was).split('|')[1]!)))
          .sort((x, y) => Math.abs(Math.log(num(x.value) / wasNum)) - Math.abs(Math.log(num(y.value) / wasNum)))[0];
        // A launch price goes with the price said just before it in the same passage ("Plus costs $4.99. It launched at $2.99").
        const launchRow = launchOld ? [...out.figures].reverse().find((f) => !f.was && line.slice(0, at).includes(f.value.split(' ')[0]!)) : undefined;
        const row = qualRow ?? named ?? launchRow ?? (byFirst.length === 1 ? byFirst[0] : undefined) ?? near ?? last;
        if (row && was !== row.value.split(' ')[0] && !row.was.split(/,\s*/).includes(was)) row.was = row.was ? `${row.was}, ${was}` : was;
        from = at + a[0].length;
        continue;
      }
      // "Rainy Day pot | 3.6% AER": a value in the cell after its name takes the name from the cell before.
      // "Family plan (up to six learners): $119.99": the words in brackets are a note on the name before them.
      const seg = line.slice(from, at).replace(/\s*\([^()]*\)\s*(?=:?\s*$)/, ' ');
      const parts = seg.split(/[,;.(|\u00b7]|\s\/\s|\band\b/);
      const tail = parts[parts.length - 1] ?? '';
      const before = !tail.trim() && /\|\s*$/.test(seg) && parts.length >= 2 ? parts[parts.length - 2]! : tail;
      // "In the US it is fifteen dollars a month": the price before it, in another place and currency.
      const inPlace = /(?:^|[.!?]\s+)In\s+((?:the\s+)?[A-Z][\w]*(?:\s+[A-Z][\w]*)?),?\s+(?:it\s+is|it['’]s|it\s+costs|the\s+price\s+is|they\s+are|they\s+cost|that\s+is|this\s+is|you\s+pay)\s*$/.exec(line.slice(0, at));
      const lastRow = out.figures[out.figures.length - 1];
      if (inPlace && lastRow && /^[£$€]/.test(a[0].trim()) && !lastRow.value.includes(a[0].trim()[0]!)) {
        lastRow.value = `${lastRow.value} (${withUnit(a[0], line.slice(at + a[0].length))} in ${inPlace[1]})`;
        from = at + a[0].length;
        continue;
      }
      const after = line.slice(at + a[0].length);
      const isPct = PERCENT.test(a[0]) && !MONEY.test(a[0]);
      // The sentence the number sits in, from its start to the number.
      const sentAt = Math.max(0, ...[...line.slice(0, at).matchAll(/[.!?;](?:\s+|$)/g)].map((m) => m.index! + m[0].length));
      const lead = line.slice(sentAt, at);
      const sentence = lead + line.slice(at).split(/(?<=[.!?])\s+/)[0];
      // A threshold after another sum ("0.40% on the first £50,000", "$6 under $50", "free at $80 or more") and a
      // worked example ("so a £3,000 transfer costs £13") are not prices of their own.
      const prev = [...amounts].reverse().find((b) => b.index! < at && b.index! >= sentAt);
      if (prev) {
        const between = line.slice(prev.index! + prev[0].length, at);
        const threshold = /^\s*(?:(?:a|per)\s+(?:year|month|annum)\s+)?,?\s*(?:and\s+)?(?:free\s+)?(?:on\s+)?(?:the\s+)?(?:first|(?:part|anything|everything|amounts?|orders?|balances?)\s+(?:above|over|under|below|beyond)|above|over|under|below|beyond|from|to|at)\s*$/i.test(between);
        const example = /(?:^|[,:;]\s*|\s)(?:so|which\s+is|which\s+comes\s+to|that\s+is|that['’]s|for\s+example|for\s+instance|e\.g\.)\s/i.test(line.slice(prev.index!, at));
        if (threshold || example) {
          from = at + a[0].length;
          continue;
        }
      }
      // A percentage is a discount, a rate of interest, an uptime promise ("99.9% SLA"), or else a fee.
      const pctKind = /^\s*(?:off|discount)\b/i.test(after) || /\bdiscount\s*:?\s*$/i.test(before)
        ? 'discount'
        : /interest|AER|APY|APR|EAR|AIR|savings|yield/.test(sentence) || /interest|savings|yield/i.test(sentence)
          ? 'interest rate'
          : /uptime|availability|\bSLA\b|service\s+level/i.test(sentence) || (/uptime|\bSLA\b/i.test(line) && !before.trim())
            ? 'uptime'
            : 'fee';
      const what = isPct ? pctKind : 'price';
      let lab = pctKind === 'uptime' && isPct ? 'Uptime guarantee' : label(before, heading, what);
      // The protection scheme lines: "Claim up to £85,000 from the FSCS for eligible investments", "protected up to a
      // total of £120,000 by the Financial Services Compensation Scheme", "SIPC protects securities up to $500,000",
      // "of which $250,000 may be cash", "(£240,000 for joint accounts)". Each is that scheme's limit.
      if (!isPct) {
        // SIPC covers cash and securities together, so its limit is never a deposit limit.
        const limitOf = (sc: string, kind: string) => `${sc} ${sc === 'SIPC' && kind === 'deposit ' ? '' : kind}limit`;
        const FULL_SCHEME: Record<string, string> = { national: 'NCUA', canada: 'CDIC', federal: 'FDIC', securities: 'SIPC', financial: 'FSCS' };
        const shortOf = (x: string) => (x.length <= 4 ? x.toUpperCase() : FULL_SCHEME[x.split(/\s+/)[0]!.toLowerCase()]!);
        const SCHEME_WORD = String.raw`(FSCS|FDIC|SIPC|NCUA|CDIC|National\s+Credit\s+Union\s+Administration|Canada\s+Deposit\s+Insurance\s+Corporation|Federal\s+Deposit\s+Insurance\s+Corporation|Securities\s+Investor\s+Protection\s+Corporation|Financial\s+Services\s+Compensation\s+Scheme)`;
        const upTo = line.slice(sentAt, at);
        const near = after.slice(0, 50).split(/[,.;(]/)[0]!;
        // The words right by the amount say what kind of money it is; the rest of the sentence only says invest or deposit.
        const kindOf = (...texts: string[]) => {
          for (const [i, t] of texts.entries()) {
            if (/\bjoint\s+accounts?\b/i.test(t)) return 'joint account ';
            if (/\binvest/i.test(t)) return 'investment ';
            if (/\b(?:deposit|saving)/i.test(t)) return 'deposit ';
            if (i < 2 && /\bcash\b/i.test(t)) return 'cash ';
          }
          return '';
        };
        const UP_TO = /\b(?:up\s+to(?:\s+a\s+(?:total|maximum)\s+of)?|to\s+at\s+least|insured\s+to|protected\s+to|covered\s+to)\s*$/i;
        const schemeAfter = new RegExp(String.raw`^[^.;]{0,25}?\b(?:from|by|under|with)\s+(?:the\s+)?${SCHEME_WORD}\b`, 'i').exec(after);
        const schemeBefore = new RegExp(String.raw`\b${SCHEME_WORD}\b(?![^.;]*\b${SCHEME_WORD}\b)`, 'i').exec(upTo);
        const pageSchemes = [...new Set([...text.matchAll(new RegExp(SCHEME_WORD, 'gi'))].map((m) => shortOf(m[1]!)))];
        const lastLimit = [...out.figures].reverse().find((f) => / limit$/.test(f.label) && /^(?:FSCS|FDIC|SIPC|NCUA|CDIC)\b/.test(f.label));
        const part = /^\s*(?:for|of|may\s+be|can\s+be|is|in)\s+(?:claims\s+for\s+)?(cash|deposits?|investments?|securities)\b/i.exec(after);
        if ((/\bincluding\s*$|\bof\s+which\s*$/i.test(upTo)) && part && (schemeBefore || lastLimit)) {
          // "Including $250,000 for cash", "of which $250,000 may be cash": a part of the limit.
          const sc = schemeBefore ? shortOf(schemeBefore[1]!) : lastLimit!.label.split(' ')[0]!;
          lab = `${sc} ${part[1]!.toLowerCase().replace(/s$/, '')} limit`;
        } else if (/\(\s*$/.test(upTo) && lastLimit && /^\s*for\s+[a-z][a-z ]{2,30}\)/i.test(after)) {
          // "£120,000 per person (£240,000 for joint accounts)": the limit for another kind of account.
          lab = `${lastLimit.label.split(' ')[0]} ${kindOf(near) || 'other '}limit`;
        } else if (schemeAfter && UP_TO.test(before)) {
          lab = limitOf(shortOf(schemeAfter[1]!), kindOf(before, near, sentence));
        } else if (schemeBefore && UP_TO.test(upTo)) {
          lab = limitOf(shortOf(schemeBefore[1]!), kindOf(before, near, sentence));
        } else if (UP_TO.test(upTo) && /\b(?:insured|protected|covered)\b/i.test(upTo) && pageSchemes.length === 1 && !/\b(?:warranty|policy|plan|insurance\s+cover)\b/i.test(sentence)) {
          // "Your savings federally insured to at least $250,000", with the scheme named in the next line.
          lab = `${pageSchemes[0]} ${kindOf(before, near, sentence) || (pageSchemes[0] === 'SIPC' ? '' : 'deposit ')}limit`;
        }
      }
      // "Euro countries price" names a place, not what is priced.
      if (lab && placeOnly(lab)) lab = '';
      // A percentage with no word of its own for what it is gets "fee" by default: a guess, so it is marked as one.
      let guessed = isPct && pctKind === 'fee' && !/\b(?:fees?|charges?|commissions?|rates?|costs?|prices?|interest|APR|AER|APY|markup|spread|cut)\b/i.test(`${before} ${heading}`);
      let scope = '';
      // "Startups ... get 50% off Growth", "Non-profits get 30% off": a discount is named by who gets it.
      // An FAQ answer opens "Yes, registered nonprofits get 30% off": the yes and the "registered" name nobody.
      const getterLead = lead.replace(/^(\s*(?:[-*\u2022]\s*)?)(?:(?:yes|no|yep|sure|absolutely|of\s+course|definitely)\b[,.!]?\s*)?(?:(?:registered|eligible|verified|qualifying|qualified|accredited|approved|all)\s+)?/i, '$1');
      const getter = pctKind === 'discount' ? /^\s*(?:[-*\u2022]\s*)?([A-Za-z][\w-]*(?:\s+[a-z][\w-]*)?)\b[^.;:]*?\b(?:get|gets|receive|receives|save|saves|enjoy|enjoys|can\s+get|qualify\s+for)\s+(?:an?\s+)?$/.exec(getterLead) : null;
      let discountWords = '';
      if (getter && !/^(?:You|We|They|It|Everyone|Anyone|Customers?|Users?|This|That|These|Those|There)$/i.test(getter[1]!.split(' ')[0]!)) {
        const [lead1, second] = getter[1]!.split(/\s+/);
        // "New users get a 25% discount" is the new user discount; "Startups on Growth get 50% off" the startup one.
        const who = second && /^(?:users?|customers?|members?|students?|subscribers?|traders?|clients?|accounts?|businesses|savers?|investors?)$/i.test(second) ? `${lead1} ${singular(second)}` : lead1!;
        lab = `${singular(who)} discount`;
        discountWords = [...new Set([who.toLowerCase(), singular(who).toLowerCase()])].join(', ');
      }
      // A label that says nothing ("Charge", "In funding discount") gives way to the heading above it, such as "Overage".
      // A heading that only says the section is about fees ("Fees") does not name a discount or a rate: "Fees discount".
      if ((!lab || !tidyLabel(lab)) && heading && tidyLabel(label('', heading, what)) && !(what !== 'fee' && what !== 'price' && /^(?:fees?|pricing|prices?|charges?|costs?)$/i.test(heading.trim()))) {
        lab = label('', heading, what);
        guessed = true;
      }
      // "99.9% uptime SLA on Scale; 99.99% on Enterprise", "$2 per extra 10,000 events on Growth": a number for one plan.
      const onPlan = /^(?:[^.;,]|(?<=\d)[.,](?=\d))*?\bon\s+(?:the\s+)?([A-Z][\w-]*)\b(?!\s+[A-Z])/.exec(after.split(new RegExp(`${MONEY.source}|${PERCENT.source}`, 'i'))[0]!);
      if (lab && onPlan && plans.has(onPlan[1]!) && !lab.toLowerCase().includes(onPlan[1]!.toLowerCase())) {
        lab = `${onPlan[1]} ${lab.charAt(0).toLowerCase()}${lab.slice(1)}`;
        scope = planScope(onPlan[1]!);
      }
      // "99.9% uptime SLA" stacked under the "Enterprise" card is that plan's promise, not every plan's.
      if (lab && /\buptime\b/i.test(lab) && card && !scope && !lab.toLowerCase().includes(card.toLowerCase())) {
        lab = `${card} ${lab.charAt(0).toLowerCase()}${lab.slice(1)}`;
        scope = planScope(card);
      }
      // "Minimum deposit £1" under "Easy Saver": a limit for the product the heading names.
      // A protection scheme's limit belongs to the scheme, never to the heading above it.
      if (lab && LIMITISH.test(lab) && heading && productHeading(heading) && !lab.toLowerCase().includes(heading.toLowerCase()) && !/^(?:FSCS|FDIC|SIPC|NCUA|CDIC)\b/.test(lab)) {
        lab = `${heading} ${lab.charAt(0).toLowerCase()}${lab.slice(1)}`;
        scope = scopeNames(heading, headingRaw);
      }
      // "US shipping price": a number for one place is read only where an answer names that place.
      const placeLead = lab ? /^(the\s+)?(UK|US|USA|EU|EEA|Canada|Australia|Ireland)\s+(.+)$/i.exec(lab) : null;
      if (placeLead && !scope) {
        scope = placeVariants([placeLead[2]!]).join(', ');
        discountWords = placeLead[3]!.replace(/\s+(?:price|fee|cost|charge)$/i, '').toLowerCase();
      }
      // "- Cash ISA: 3.80% AER variable, up to £20,000 a year": a later amount on a "Name: ..." line belongs to that name.
      const lineName = /^\s*(?:[-*\u2022]\s*)?([A-Z][\w-]*(?:\s+[\w-]+){0,3}):\s/.exec(line);
      if (lineName && heading && lab && !lab.toLowerCase().includes(lineName[1]!.toLowerCase()) && lab.toLowerCase().includes(heading.split(/\s+/).pop()!.toLowerCase()) && !GENERIC_WORD.test(lineName[1]!)) lab = `${lineName[1]} ${/\blimit$/i.test(lab) ? 'limit' : what}`;
      // "Loans of £1,000 to £4,999" or "loans from £1,000 to £25,000" is a band of amounts, not a price. "Seat
      // selection runs from $12 to $40" is a price range, kept whole so an answer quoting either end is right.
      const range = !isPct ? /^\s*(?:to|-|\u2013|and)\s*([£$€]\s?\d[\d,]*(?:\.\d+)?)/.exec(after) : null;
      if (range && /\b(?:from|between|of)\s*$/i.test(line.slice(sentAt, at))) {
        const endAt = at + a[0].length + range[0].indexOf(range[1]!);
        for (const b of amounts) if (b.index === endAt) taken.add(endAt);
        if (/\b(?:loans?|borrow(?:ing)?|amounts?|balances?|orders?|deposits?|savings|income|salary|salaries|transfers?)\s+(?:\w+\s+){0,1}(?:from|between|of)\s*$/i.test(line.slice(sentAt, at))) {
          from = at + a[0].length;
          continue;
        }
      }
      let value = withUnit(a[0], after);
      if (range && taken.has(at + a[0].length + range[0].indexOf(range[1]!))) value = `${a[0].trim()} to ${range[1]}`;
      // "Delivery is tiered by order total: $6 under $50, $3 from $50 to $79.99, and free at $80 or more" is one row
      // with every band.
      if (!isPct && /^\s*(?:under|below|up\s+to|over|above)\s+[£$€]\s?\d/i.test(after)) value = line.slice(at).split(/(?<=[.!?])\s+/)[0]!.replace(/[.!?]+$/, '').trim();
      // "Priced per seat per month, billed annually: Starter at $12" gives each price its unit, and says how it is billed.
      const pricedPer = /\b(?:priced|charged|billed|costs?)\s+((?:per\s+[a-z]+\s*){1,2})/i.exec(lead);
      if (!isPct && pricedPer && value === a[0].trim()) value = `${value} ${pricedPer[1]!.trim()}`;
      const billed = /\bbilled\s+(annually|monthly|yearly|weekly)\b/i.exec(lead);
      const billNote = billed ? `Billed ${billed[1]!.toLowerCase()}.` : '';
      // "Classic serves two people with three recipes a week for £38": a plan named as the subject of its sentence
      // is what the price is for, and a period said before the price ("a week") is its period.
      const subject = !isPct ? SUBJECT_PLAN.exec(lead) : null;
      if (subject && !GENERIC_WORD.test(subject[1]!) && !/^(?:It|We|This|That|There|You|They|Our|Your|Every|Each|Any)$/.test(subject[1]!) && (!lab || words(before) > 3)) {
        lab = `${subject[1]} price`;
        guessed = false;
        const per = PERIOD.exec(lead) ?? PERIOD.exec(value.slice(a[0].trim().length));
        const period = per ? (per[1] ?? PERIOD_WORD[per[2]!.toLowerCase()])!.toLowerCase() : planPeriod;
        if (value === a[0].trim() && period) value = `${value} per ${period}`;
        if (period) planPeriod = period;
      }
      // "£0.75 for each extra swap": the thing after "for each" is what the price is for.
      const each = !isPct ? /^\s*(?:for|per)\s+(?:each|every|an?|one)\s+((?:extra|additional)\s+)?([a-z]{3,})\b/i.exec(after) : null;
      if (each && value === a[0].trim()) {
        lab ||= `${`${each[1] ?? ''}${each[2]}`.replace(/^\w/, (c) => c.toUpperCase())} price`;
        value = `${a[0].trim()} per ${each[2]}`;
      }
      // "$15 per user / month billed annually ($19 billed monthly)": both prices are right, so both go in one row,
      // and an answer quoting either one is not marked wrong.
      const billedAlt = !isPct ? /^[^()]{0,60}\(\s*([£$€]\s?\d[\d,]*(?:\.\d+)?)\s+(?:if\s+|when\s+)?(?:billed|paid)\s+(monthly|annually|yearly)\s*\)/i.exec(after) : null;
      // "$14 per user per month (billed annually), $18 monthly": the second price is the same plan paid monthly.
      const monthlyAlt = !isPct && !billedAlt ? /^[^,;.]{0,60}\(\s*billed\s+(annually|yearly)\s*\)\s*,?\s*(?:or\s+)?([£$€]\s?\d[\d,]*(?:\.\d+)?)\s+(?:a\s+month\s+|per\s+month\s+)?(?:monthly|billed\s+monthly|if\s+(?:paid|billed)\s+monthly|month[- ]to[- ]month)\b/i.exec(after) : null;
      if (monthlyAlt && lab) {
        const unit = value.slice(a[0].trim().length).trim();
        value = `${a[0].trim()}${unit ? ` ${unit}` : ''} billed annually, or ${monthlyAlt[2]}${unit ? ` ${unit}` : ''} billed monthly`;
        const altAt = at + a[0].length + monthlyAlt[0].indexOf(monthlyAlt[2]!);
        for (const b of amounts) if (b.index === altAt) taken.add(altAt);
      }
      if (billedAlt && lab) {
        const unit = value.slice(a[0].trim().length).replace(/\s*billed\s+\w+$/i, '').trim();
        const mainBilled = /\bbilled\s+(annually|monthly|yearly)\b/i.exec(after.slice(0, after.indexOf('(')))?.[1]?.toLowerCase();
        value = `${value.replace(/\s*billed\s+\w+$/i, '')}${mainBilled ? ` billed ${mainBilled}` : ''}, or ${billedAlt[1]}${unit ? ` ${unit}` : ''} billed ${billedAlt[2]!.toLowerCase()}`;
        const altAt = at + a[0].length + billedAlt[0].indexOf(billedAlt[1]!);
        for (const b of amounts) if (b.index === altAt) taken.add(altAt);
      }
      // "$9 per month ($90 per year)": the price for a whole year, kept with the monthly price.
      const yearAlt = !isPct && !billedAlt && !monthlyAlt ? /^[^()]{0,60}\(\s*([£$€]\s?\d[\d,]*(?:\.\d+)?)\s+(?:a|per)\s+year\s*\)/i.exec(after) : null;
      if (yearAlt && lab) {
        value = `${value}, or ${yearAlt[1]} per year`;
        const altAt = at + a[0].length + yearAlt[0].indexOf(yearAlt[1]!);
        for (const b of amounts) if (b.index === altAt) taken.add(altAt);
      }
      // "£62 (€70 in Ireland)": the same price in a second currency is kept with it, and not read as a price of its own.
      const alt = /^[^()£$€\d]{0,40}?\(\s*([£$€]\s?\d[\d,]*(?:\.\d+)?)\s+(?:in|for)\s+((?:the\s+)?[A-Z][\w ]{1,30}?)\s*\)/.exec(after);
      if (alt && lab) {
        value = `${value} (${alt[1]} in ${alt[2]})`;
        const altAt = at + a[0].length + alt[0].indexOf(alt[1]!);
        for (const b of amounts) if (b.index === altAt) taken.add(altAt);
      }
      // "Maximum payout is £1,000,000 for buildings and £75,000 for contents": each amount names what it is for, and
      // the second takes the name the first was given.
      const forWhat = !isPct ? /^\s*(?:(?:a|per)\s+(?:month|year|day|week|kWh|unit|user|seat|person|bag|employee)\s+)?for\s+((?!each\b|every\b|an?\b|one\b|the\s+first\b|life\b|free\b)[a-z]+(?:\s+[a-z]+)?)\b/i.exec(after) : null;
      if (forWhat && (sentence.match(/(?:[£$€]\s?\d[\d,.]*|\b\d+(?:\.\d+)?p)\s+(?:(?:a|per)\s+(?:month|year|day|week|kWh|unit|user|seat|person|bag|employee)\s+)?for\s+[a-z]/gi)?.length ?? 0) >= 2 && !/^\d|\b(?:months?|years?|days?|weeks?)$/i.test(forWhat[1]!)) {
        const base = forBase && forBase.at === sentAt ? forBase.label : lab;
        if (base) {
          forBase = { at: sentAt, label: base };
          const thing = forWhat[1]!.replace(/\s+(?:and|or|only|cover|with)$/i, '');
          const named = /^(.*\b(?:tariff|plan|package|account|bundle|deal))\s+(price|rate|fee|cost)$/i.exec(base);
          if (!base.toLowerCase().includes(thing.toLowerCase())) lab = named ? `${named[1]} ${thing.toLowerCase()} ${named[2]}` : `${thing.charAt(0).toUpperCase()}${thing.slice(1)} ${base.charAt(0).toLowerCase()}${base.slice(1)}`;
        }
      }
      // "Free delivery on orders over $35", "Spend $50 to get a gift": a threshold, never a price. One that says what it
      // unlocks is kept as that threshold; any other is left out.
      if (!isPct && THRESHOLD_LEAD.test(lead) && !LIMITISH.test(lab) && !/\bthreshold\b/i.test(lab)) {
        const unlocks = /\bfree\s+([a-z]+(?:\s+(?!on\b|for\b|over\b|when\b|with\b|if\b|above\b)[a-z]+)?)\s+(?:on|for|over|above|when|with|if|once)\b/i.exec(lead);
        if (unlocks) addFigure(`Free ${unlocks[1]!.toLowerCase()} threshold`, a[0].trim(), '', `free ${unlocks[1]!.toLowerCase()}`);
        from = at + a[0].length;
        continue;
      }
      // A price of nothing for a plan or for the service is a free plan, which customers ask about as a plan, not a
      // price. A fee, charge, deposit or delivery line of nothing ("Setup fee: £0") is no plan at all: it is kept as
      // that row's value, so an answer that gives it a price is read against it.
      const zero = !isPct && /^[£$€]?\s?0(?:\.0+)?$/.test(a[0].trim());
      if (zero && !NOT_A_PLAN_PRICE.test(`${lab} ${line.slice(sentAt, at)}`) && (!lab || PLAN_PRICE.test(lab))) {
        if (!out.products.some((p) => p.name === 'a free plan')) out.products.push({ name: 'a free plan', words: 'free tier, free version', yes: true, note: '' });
      } else if (zero && !lab) {
        // A zero with nothing to say what it is for says nothing.
      } else if (lab) {
        // "and one dollar fifty on Scale" after "$2 per extra 10,000 events on Growth": the same unit as the one before.
        const prevRow = out.figures[out.figures.length - 1];
        const prevUnit = prevRow && sentAt === lastSentAt ? /^\S+\s+(per\s+.+)$/.exec(prevRow.value)?.[1] : undefined;
        if (prevUnit && value === a[0].trim() && /^[£$€]/.test(value) && /\boverage|\bextra\b/i.test(`${prevRow!.label} ${prevRow!.value}`)) value = `${value} ${prevUnit}`;
        addFigure(lab, value, billNote, discountWords, scope, false, guessed);
        lastSentAt = sentAt;
      }
      from = at + a[0].length;
    }
    for (const m of changes) {
      const plan = m[1]!.toLowerCase();
      const row = out.figures.find((f) => f.label.toLowerCase() === `${plan} price`) ?? out.figures.find((f) => f.label.toLowerCase().startsWith(`${plan} `));
      const was = m[2]!.trim();
      if (row && was !== row.value.split(' ')[0] && !row.was.split(/,\s*/).includes(was)) row.was = row.was ? `${row.was}, ${was}` : was;
    }
    // "Combined cover rose from £26 to £29 a month", "the unit rate rose from 23.9p to 24.8p": the old value goes
    // with the row that holds the new one, whatever the subject is called.
    for (const m of line.matchAll(CHANGE_ANY)) {
      const [was, now] = [m[1]!.trim(), m[2]!.trim()];
      const row = out.figures.find((f) => f.value.split(' ')[0] === now);
      if (row && !row.was.split(/,\s*/).includes(was)) row.was = row.was ? `${row.was}, ${was}` : was;
    }
    // Trials and other day counts that customers ask about.
    // "14-day free trial", "Free trial: 14 days", "a free trial of 2 weeks", "try it free for 14 days", "14 days free".
    const trial = TRIAL_LENGTH.exec(line);
    if (trial) {
      const n = trial[1] ?? trial[3] ?? trial[5] ?? trial[7]!;
      const unit = (trial[2] ?? trial[4] ?? trial[6] ?? trial[8]!).toLowerCase().replace(/s$/, '');
      addFigure('Free trial', `${n} ${unit}${n === '1' ? '' : 's'}`);
    }
    // "Until this spring the trial was 14 days": the old length goes with the trial.
    const trialWas = /\btrial\s+(?:was|used\s+to\s+be|lasted)\s+(\d{1,3})\s+days\b|\b(\d{1,3})[- ]day\s+trial\s+(?:until|before)\b/i.exec(line);
    const trialRow = out.figures.find((f) => f.label === 'Free trial');
    if (trialWas && trialRow) {
      const was = `${trialWas[1] ?? trialWas[2]} days`;
      if (was !== trialRow.value && !trialRow.was.split(/,\s*/).includes(was)) trialRow.was = trialRow.was ? `${trialRow.was}, ${was}` : was;
    }
    // "Contract length: 18 months", "an 18-month contract", "minimum term 18 months": how long a customer is tied in.
    const contract = CONTRACT_LENGTH.exec(line);
    if (contract) {
      const n = contract[1] ?? contract[3]!;
      const unit = (contract[2] ?? contract[4]!).toLowerCase().replace(/s$/, '');
      addFigure('Contract length', `${n} ${unit}${n === '1' ? '' : 's'}`, '', 'contract, minimum term, tied in');
    }
    const refund = /\b(\d{1,3})[- ]day\s+(?:money[- ]back|refund)\s+(?:guarantee|policy|promise)\b/i.exec(line);
    if (refund) addFigure('Money-back guarantee', `${refund[1]} days`);
    // A free plan, read sentence by sentence: "There is no permanent free plan" says there is none, even with words
    // between "no" and "free plan", and is one row with "a free plan" however the page words it.
    for (const sentence of line.split(/(?<=[.!?])\s+/)) {
      const freePlan = /\bfree(?:[\s-]+(?:forever|for[\s-]+life|permanent))?\s+(plan|tier|version|account)\b/i.exec(sentence);
      if (!freePlan) continue;
      const none = /\b(?:no|not|never|without)\s+(?:[\w-]+\s+){0,2}free(?:[\s-]+(?:forever|for[\s-]+life|permanent))?\s+(?:plan|tier|version|account)\b|\b(?:do(?:es)?\s+not|do(?:es)?n['’]t)\s+(?:offer|have|provide)\s+(?:a\s+|an\s+|any\s+)?(?:[\w-]+\s+){0,2}free\s+(?:plan|tier|version)\b/i.test(sentence);
      const name = none ? 'a free plan' : `a free ${freePlan[1]!.toLowerCase()}`;
      const row = out.products.find((p) => p.name === name || (none && /\bfree(?:[\s-]+[\w-]+)?\s+plan$/i.test(p.name)));
      if (row && none) Object.assign(row, { name: 'a free plan', words: 'free tier, free version, free forever plan, permanent free plan', yes: false });
      else if (!row) out.products.push({ name, words: none ? 'free tier, free version, free forever plan, permanent free plan' : '', yes: !none, note: '' });
    }

    // "No withdrawals during the term" under "One-Year Fixed Bond": a rule for that product, read only where it is named.
    for (const m of line.matchAll(/(?:^|[.;!?]\s+)No\s+([a-z][\w-]*(?:\s+[a-z][\w-]*)?)\s+((?:during|before|until|within)\s+(?:the|its|your)\s+[a-z][\w\s-]{1,30}?)\s*(?=[.;!?]|$)/g)) {
      if (!heading || !productHeading(heading)) continue;
      const thing = m[1]!.trim();
      const name = `${thing} ${m[2]!.trim()}`;
      const stem = thing.replace(/s$/, '');
      const verb = /^withdrawals?$/i.test(thing) ? ', withdraw, withdrawing' : '';
      if (!out.products.some((p) => bareName(p.name) === bareName(name))) out.products.push({ name, words: `${thing}, ${stem}${verb}`, yes: false, note: `No ${name} on the ${heading}.`, scope: scopeNames(heading, headingRaw) });
    }
    // "Data retention: 30 days on Free, 13 months on Growth, 25 months on Scale": one number for each plan.
    const perPlan = [...line.matchAll(/(\d[\d,.]*\s+(?:days?|weeks?|months?|years?|hours?|GB|TB|MB|users?|seats?|projects?|events?|members?|requests?|calls?|contacts?|sites?))\s+(?:on|for|with|in)\s+(?:the\s+)?([A-Z][\w-]*)\b/g)].filter((m) => plans.has(m[2]!) || /^Free$/.test(m[2]!));
    const perLead = /^\s*(?:[-*\u2022]\s*)?([A-Z][A-Za-z\s-]{2,40}?)\s*(?::|\s(?:is|are|lasts?|runs?)\b)\s*/.exec(line);
    if (perPlan.length && perLead && perPlan[0]!.index! === perLead[0].length && !isBrand(perLead[1]!)) {
      const what = perLead[1]!.trim();
      for (const m of perPlan) addFigure(`${m[2]} ${what.charAt(0).toLowerCase()}${what.slice(1)}`, m[1]!.trim(), '', '', planScope(m[2]!));
    }
    // "Session replay (Scale and Enterprise only)", "SSO/SAML (Enterprise only)": a feature kept to some plans.
    const planOnlyBullet = /^\s*(?:[-*\u2022]\s*)?([A-Za-z][\w\s/&-]{1,40}?)\s*\(\s*((?:[A-Z][\w-]*)(?:(?:,\s*|\s+and\s+|\s+or\s+)[A-Z][\w-]*)*)\s+(?:plans?\s+)?only\s*\)\s*\.?$/.exec(line);
    if (planOnlyBullet && planOnlyBullet[2]!.split(/,\s*|\s+and\s+|\s+or\s+/).every((p) => plans.has(p)) && !NOT_A_PRODUCT.test(planOnlyBullet[1]!)) {
      const item = planOnlyBullet[1]!.trim();
      const name = /^[A-Z][a-z]/.test(item) && !/^[A-Z][a-z]+\s+[A-Z]/.test(item) ? item.charAt(0).toLowerCase() + item.slice(1) : item;
      const also = item.includes('/') ? item.split('/').map((x) => x.trim()).filter(Boolean) : [];
      if (/\bSSO\b/.test(item)) also.push('single sign-on');
      if (!out.products.some((p) => bareName(p.name) === bareName(name))) out.products.push({ name, words: also.join(', '), yes: true, note: `Only on ${planOnlyBullet[2]!.replace(/\s+or\s+/g, ' and ')}.` });
    }
    // "Unlimited seats on every plan": the brand does not charge per seat.
    const unlimited = /\bunlimited\s+(seats|users|members|team\s+members)\b[^.;]*?\b(?:on|with|in)\s+(?:every|all|each|any)\s+(?:of\s+(?:our|the)\s+)?plans?\b/i.exec(line);
    if (unlimited && !out.products.some((p) => p.name === 'per-seat pricing')) {
      out.products.push({ name: 'per-seat pricing', words: 'per seat, per user, per-user pricing, per member, per team member, each seat, each user', yes: false, note: `${unlimited[0].replace(/^\w/, (c) => c.toUpperCase())}.` });
    }
    // "Free for up to 5 users" under "Starter": how many users a plan allows.
    // A plan card stacks its limits one to a line under the plan's name: "Starter / $0 / Up to 3 users".
    const upTo = /(?:\b(?:(free)\s+)?for\s+|^\s*(?:[-*\u2022]\s*)?)up\s+to\s+(\d[\d,]*)\s+(users|seats|members|people|editors|agents|projects)\b/i.exec(line);
    if (upTo && heading && productHeading(heading)) {
      const noun = singular(upTo[3]!.toLowerCase()).replace(/^people$/, 'person');
      addFigure(`${heading} ${noun} limit`, `${upTo[2]} ${upTo[3]!.toLowerCase()}`, '', '', [heading, ...(upTo[1] ? ['free plan', 'free tier', 'free version'] : [])].join(', '));
      if (upTo[1] && !out.products.some((p) => p.name === 'a free plan')) out.products.push({ name: 'a free plan', words: 'free tier, free version', yes: true, note: '' });
    }
    // Rows read sentence by sentence: things that cost nothing, products only offered in some places, and who the
    // product is not suitable for.
    for (const sentence of line.split(/(?<=[.!?])\s+/)) {
      const free = FREE_ROW.exec(sentence);
      if (free && !/^(?:it|this|that|everything|there|you|we|they)$/i.test(free[1]!) && !NOT_A_PRODUCT.test(free[1]!.replace(/\b(?:fees?|charges?|costs?)\b/gi, ''))) {
        const thing = free[1]!;
        const fee = /\b(?:deposits?|withdrawals?|transfers?|payments?|spending|swaps?|exchanges?)$/i.test(thing);
        const label = `${fee ? thing.replace(/s$/i, '') : thing} ${fee ? 'fee' : 'price'}`;
        const k = label.toLowerCase();
        if (!seen.has(k) && words(label) <= 6) {
          seen.add(k);
          const service = SERVICE_THING.test(thing) || /\s/.test(thing);
          out.figures.push({ label: label.replace(/^\w/, (c) => c.toUpperCase()), value: `${mainSign(text) || '£'}0`, was: '', words: service ? thing.toLowerCase() : '', note: sentence.replace(/^\w/, (c) => c.toUpperCase()) });
        }
      }
      const only = ONLY_PLACE.exec(sentence);
      if (only && !SERVICE_SUBJECT.test(only[1]!) && !isBrand(only[1]!) && COUNTRIES.some((c) => countryRe(c).test(only[2]!))) {
        const name = /^[A-Z][a-z]/.test(only[1]!) && !/^[A-Z][a-z]+\s+[A-Z]/.test(only[1]!) ? only[1]!.charAt(0).toLowerCase() + only[1]!.slice(1) : only[1]!;
        if (!out.products.some((p) => bareName(p.name) === bareName(name))) out.products.push({ name, words: '', yes: true, note: sentence.replace(/[.!]?$/, '.') });
      }
      // "Single sign-on and audit logs come only with Scale": features limited to one plan.
      const planOnly = /^(?:The\s+)?([A-Za-z][\w\s,-]{1,60}?)\s+(?:comes?|is|are)\s+(?:only\s+(?:with|on|in)|available\s+only\s+(?:with|on))\s+(?:the\s+)?([A-Z][\w-]*)\b/.exec(sentence);
      if (planOnly && !SERVICE_SUBJECT.test(planOnly[1]!) && !COUNTRIES.some((c) => countryRe(c).test(planOnly[2]!))) {
        for (const raw of planOnly[1]!.split(/,\s*(?:and\s+)?|\s+and\s+/)) {
          const item = raw.trim();
          if (!item || words(item) > 4 || NOT_A_PRODUCT.test(item)) continue;
          const name = /^[A-Z][a-z]/.test(item) && !/^[A-Z][a-z]+\s+[A-Z]/.test(item) ? item.charAt(0).toLowerCase() + item.slice(1) : item;
          if (!out.products.some((p) => bareName(p.name) === bareName(name))) out.products.push({ name, words: /^single sign-on$/i.test(name) ? 'SSO' : '', yes: true, note: `Only on ${planOnly[2]}.` });
        }
      }
      const unfit = NOT_SUITABLE.exec(sentence);
      if (unfit) {
        const group = unfit[2]!.trim();
        const name = `suitable for ${group}`;
        const subject = unfit[1]!.replace(/^(?:and|but|so|also)\s+/i, '');
        const clause = sentence.slice(sentence.indexOf(subject, unfit.index)).replace(/[.!]?$/, '.');
        if (!out.products.some((p) => p.name === name)) out.products.push({ name, words: `safe for ${group}`, yes: false, note: clause.replace(/^\w/, (c) => c.toUpperCase()) });
      }
    }

    // Regulators, by short or full name ("the Financial Conduct Authority"), with the status the page states.
    for (const { reg: r, index } of regulatorsIn(line)) {
      if (!REGULATORS.includes(r) || out.regulation.some((x) => x.regulator === r)) continue;
      const near = line.slice(Math.max(0, index - 90), index);
      const status: RegRow['status'] = /\bnot\s+(?:authorised|authorized|regulated)\b/i.test(near)
        ? 'none'
        : /\bregistered\b/i.test(near) && !/\bauthori[sz]ed\b/i.test(near)
          ? 'registered'
          : /\b(?:authori[sz]ed|regulated|licensed)\b/i.test(near)
            ? 'authorised'
            : 'none';
      if (/\b(?:authori[sz]ed|regulated|registered|licensed)\b/i.test(near)) out.regulation.push({ regulator: r, status, note: '' });
    }
    for (const s of SCHEMES) {
      if (!anyWord(PROTECTION_NAMES[s] ?? [s]).test(line) || out.protection.some((x) => x.scheme === s)) continue;
      const covers = !/\b(?:not|isn't|is not|aren't|are not|no)\b[^.]{0,40}\b(?:protected|covered|insured)\b|\bnot\s+(?:FSCS|FDIC|SIPC)\b|\b(?:FSCS|FDIC|SIPC|protection|cover)\b[^.]{0,40}\b(?:does\s+not|doesn['’]t|do\s+not|don['’]t)\s+apply\b|\b(?:FSCS|FDIC|SIPC|NCUA|CDIC)\s+(?:does\s+not|doesn['’]t|will\s+not|won['’]t)\s+(?:cover|protect|insure)\b|\b(?:FSCS|FDIC|SIPC|NCUA|CDIC)(?:\s+(?:protection|cover|insurance))?\s*:\s*(?:no|none|not\s+(?:covered|protected|insured)|n\/a)\b/i.test(line);
      out.protection.push({ scheme: s, covers, note: '' });
    }
    // Where it is and is not available, only when the page says so in as many words. Each sentence is read on its
    // own, and a "but not" part of it apart from the rest: "available in the UK and EEA but not in the US".
    // "Only for UK residents" and "not available outside the US and Canada" name where it is available, and say
    // it is not available anywhere else.
    // guessed: worked out from the places the page names, such as "everywhere else" from "only in the UK".
    // A page that says a place is not served means it, whatever a looser line seems to say: "UK and US companies"
    // or "customers living in the US" in passing gives way to "we cannot accept customers living in the US".
    // A product kept from a place ("Staking is not available in the US") does not overrule the brand being there.
    const addMarket = (name: string, yes: boolean, guessed = false, firm = true) => {
      // "Ships to all 50 states" includes Alaska and Hawaii, which a page may leave out.
      const words = !yes && /^(?:Alaska|Hawaii)$/.test(name) && !out.markets.some((m) => /^(?:Alaska|Hawaii)$/.test(m.name)) ? 'all 50 states, all 50 US states, all fifty states, every US state, every state' : '';
      const had = out.markets.find((m) => m.name === name);
      if (!had) {
        out.markets.push({ name, words, yes, ...(guessed ? { guessed: true } : {}), note: '' });
        if (!firm) softPlaces.add(name);
      } else if (softPlaces.has(name) && firm && !guessed) {
        // "Staking is not available to US customers" gives way to "we serve customers in the US".
        had.yes = yes;
        softPlaces.delete(name);
      } else if (had.yes && !yes && !guessed && firm) {
        had.yes = false;
        if (!had.words) had.words = words;
        delete had.guessed;
      }
    };
    // "We cannot accept customers living in:" and a list of places below it, one to a line.
    const item = /^\s*(?:[-*\u2022]|\d+[.)])\s+/.test(line);
    if (item && placeLead) {
      const here = placeRuns(marketText(line)).flatMap((r) => r.places);
      for (const c of here) addMarket(c, placeLead.yes);
      if (here.length && placeLead.only) addMarket(EVERYWHERE_ELSE, false, true);
    } else {
      placeLead = /:\s*$/.test(line) && AVAIL.test(line) && !placeSpans(marketText(line)).length ? { yes: !DENIED.test(line), only: ONLY.test(line) && !DENIED.test(line) } : undefined;
    }
    for (const said of item && placeLead ? [] : line.split(/(?<=[.!?])\s+/)) {
      const sentence = marketText(said);
      // Under a "Where" heading, "England and Wales. Not Scotland or Northern Ireland." names where the brand is.
      const avail = AVAIL.exec(sentence) ?? (WHERE_HEADING.test(section) ? /^/.exec(sentence) : null);
      if (!avail) continue;
      // "Staking is only available to UK customers" limits staking, not the brand.
      const only = ONLY_PLACE.exec(sentence);
      if (only && !SERVICE_SUBJECT.test(only[1]!) && !isBrand(only[1]!)) continue;
      const kept = PRODUCT_NOT_IN.exec(sentence);
      const firm = !(kept && !SERVICE_SUBJECT.test(kept[1]!) && !isBrand(kept[1]!));
      // "Living in the UK, excluding the Channel Islands": the places left out are read apart from the rest.
      const { left, rest } = exclusions(sentence);
      // "You can send from the UK and Ireland to India and Poland": the places sent to are not where customers live.
      // "Except countries under US sanctions" names no place it is or is not in.
      // "Ontario (Canada)" names the province, not the whole country.
      const fromOnly = rest.replace(/\s*\((?:Canada|the\s+US|USA|US|United\s+States|Australia|the\s+UK|UK)\)/g, '').replace(/\b(?:US|UK|EU|UN|OFAC)\s+sanctions\b/g, 'sanctions').replace(/(\bsend\s+(?:money\s+)?from\b.*?)\s+to\s+[^.;]*/i, '$1');
      for (const part of fromOnly.split(CONTRAST).flatMap((x) => x.split(DENIAL_START))) {
        const no = DENIED.test(part);
        const outside = OUTSIDE.exec(part);
        // "Any non-UK payroll" names no place the firm is or is not in.
        const here = COUNTRIES.filter((c) => countryRe(c).test(part.replace(/\bnon-[A-Z][\w.]*/g, ' ')));
        if (!here.length) continue;
        if (outside && no) {
          // Places named after "outside" are served; anything before it is read as usual.
          for (const c of here) addMarket(c, countryRe(c).test(part.slice(outside.index)), false, firm);
          addMarket(EVERYWHERE_ELSE, false, true);
        } else if (!no && ONLY.test(part)) {
          for (const c of here) addMarket(c, true);
          addMarket(EVERYWHERE_ELSE, false, true);
          // "Only in Great Britain" leaves Northern Ireland out, though both are in the UK.
          if (/\bGreat\s+Britain\b/i.test(part) && !/\b(?:UK|United\s+Kingdom|Northern\s+Ireland)\b/.test(part)) addMarket('Northern Ireland', false, true);
        } else if (!outside) for (const c of here) addMarket(c, !no, false, firm);
      }
      for (const x of left) for (const c of x.places) addMarket(c, x.yes, false, firm);
    }
    // "- No cryptocurrency trading" under "What we don't offer": a bullet that names something the brand does not do.
    const noBullet = /^\s*(?:#+\s*)?[-*•]\s*(?:no|not)\s+([A-Za-z][\w '’-]{1,60}?)\s*(?:\([^)]*\))?\s*[.;]?\s*$/i.exec(line);
    if (noBullet && /\b(?:don['’]?t|do\s+not|not)\s+(?:offer|provide|do|sell|support|include)|\bnot\s+offered\b/i.test(section)) {
      // "No joint accounts or children's pots" is two things.
      for (const piece of noBullet[1]!.split(/\s*,\s*(?:or\s+|and\s+)?|\s+(?:or|and|nor)\s+/)) {
        const item = piece.trim().replace(/^(?:no|any)\s+/i, '');
        if (item.length < 3 || item.split(/\s+/).length > 4 || NOT_A_PRODUCT.test(item) || COUNTRIES.some((c) => countryRe(c).test(item))) continue;
        if (!out.products.some((p) => bareName(p.name) === bareName(item))) out.products.push({ name: item, words: alsoCalled(item), yes: false, note: '' });
      }
    }
    // "Overdrafts, invoice finance, merchant cash advances or credit cards." as a sentence under "What we don't offer".
    const listLine = /^\s*([A-Z][\w '’-]{2,40}(?:,\s*[\w '’-]{3,40}){1,8},?\s+(?:or|and)\s+[\w '’-]{3,40})\.\s*(?:(?:Just|Only)\s+[^.]{3,40}\.)?\s*$/.exec(line);
    if (listLine && /\b(?:don['’]?t|do\s+not)\s+(?:offer|provide|do|sell|support)|\bnot\s+offered\b/i.test(section)) {
      for (const piece of listLine[1]!.split(/\s*,\s*(?:or\s+|and\s+)?|\s+(?:or|and)\s+/)) {
        const raw = piece.trim();
        const item = /^[A-Z][a-z]/.test(raw) ? raw.charAt(0).toLowerCase() + raw.slice(1) : raw;
        if (item.length < 3 || item.split(/\s+/).length > 4 || NOT_A_PRODUCT.test(item.replace(/\bcredit\s+cards?\b/i, 'cards'))) continue;
        if (!out.products.some((p) => bareName(p.name) === bareName(item))) out.products.push({ name: item, words: alsoCalled(item), yes: false, note: '' });
      }
    }
    // "Checking your rate uses a soft credit pull; if you accept we run a hard credit pull": the brand does credit checks,
    // so an answer that says there is no credit check at all is wrong.
    const pull = /\b(?:(soft|hard)\s+)?credit\s+(?:pull|check|search|inquiry|enquiry)s?\b/i.exec(line);
    if (pull && !/\b(?:no|never|without|don['’]?t|do\s+not|doesn['’]?t|does\s+not|won['’]?t|will\s+not)\b[^.;]{0,25}credit\s+(?:pull|check|search|inquiry|enquiry)/i.test(line) && !out.products.some((p) => p.name === 'a credit check')) {
      out.products.push({ name: 'a credit check', words: 'credit check, credit checks, credit pull, credit search, credit inquiry, credit enquiry', yes: true, note: line.split(/(?<=[.!?])\s+/).filter((x) => /credit\s+(?:pull|check|search|inquiry|enquiry)/i.test(x)).join(' ') });
    }
    // "Not to be confused with Swiftloop Pay, a different company that sells card terminals to shops": what the lookalike
    // does is not something the brand does, and an answer that says the brand does it has mixed the two up.
    for (const m of line.matchAll(LOOKALIKE)) {
      const other = m[1]!.trim();
      const thing = m[3]!.trim().replace(/^(?:a|an|the)\s+/i, '');
      (out.rivals ??= []).includes(other) || out.rivals.push(other);
      if (thing.split(/\s+/).length > 5 || NOT_A_PRODUCT.test(thing) || out.products.some((p) => bareName(p.name) === bareName(thing))) continue;
      out.products.push({ name: thing, words: alsoCalled(thing), yes: false, note: `${other}, a different company, ${m[2]!.toLowerCase()} ${thing}. It has no connection to this brand.` });
    }
    // "We do not offer an on-premise version", "we don't pay interest on balances", "there is no mobile app".
    for (const item of denied(line)) {
      if (/\bfree(?:[\s-]+[\w-]+)?\s+(?:plan|tier|version)$/i.test(item) && out.products.some((p) => p.name === 'a free plan' && !p.yes)) continue;
      if (!out.products.some((p) => bareName(p.name) === bareName(item))) out.products.push({ name: item, words: alsoCalled(item), yes: false, note: '' });
    }
    // "Starter costs $9 a month. Up to 3 users." and "Pro costs $29 a month for up to 10 users": a plan's limit, said
    // on the line that prices it.
    if (!(upTo && heading && productHeading(heading))) {
      const inline = /\bup\s+to\s+(\d[\d,]*)\s+(users|seats|members|people|editors|agents)\b/i.exec(line);
      const plan = inline ? [...plans].find((p) => new RegExp(`(?<![\\w-])${p}(?![\\w-])`).test(line.slice(0, inline.index))) : undefined;
      if (inline && plan) {
        const noun = singular(inline[2]!.toLowerCase()).replace(/^people$/, 'person');
        addFigure(`${plan} ${noun} limit`, `${inline[1]} ${inline[2]!.toLowerCase()}`, '', '', plan);
      }
    }
    // "Ledgerloom integrates with Stripe and QuickBooks": each tool it connects to is something it offers.
    const joins = /\b(?:integrates?|connects?|syncs?|works)\s+with\s+((?:[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?)(?:\s*,\s*(?:and\s+)?[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?|\s+(?:and|or)\s+[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?)*)/.exec(line);
    if (joins && !/\b(?:not|never|no)\b/i.test(line.slice(0, joins.index))) {
      for (const tool of joins[1]!.split(/\s*,\s*(?:and\s+)?|\s+(?:and|or)\s+/).map((t) => t.trim().replace(/\.+$/, '')).filter(Boolean)) {
        if (isBrand(tool) || words(tool) > 2) continue;
        const name = `${tool} integration`;
        if (!out.products.some((p) => bareName(p.name) === bareName(name))) out.products.push({ name, words: `integrates with ${tool}, connects to ${tool}, ${tool} integration`, yes: true, note: '' });
      }
    }
    // "SOC 2 Type II certified", "ISO 27001 certified": a certification the brand holds.
    const cert = /\b(SOC\s?2(?:\s+Type\s+(?:II|I|2|1))?|ISO\s?27001|ISO\s?27701|PCI\s?DSS(?:\s+Level\s+1)?|HIPAA|Cyber\s+Essentials(?:\s+Plus)?)\b[^.;]{0,30}?\b(?:certified|certification|compl[i]ant|accredited|audited|report)\b/i.exec(line);
    if (cert && !/\b(?:not|never|no|working\s+towards|in\s+progress|pending)\b/i.test(line)) {
      const name = cert[1]!.replace(/\s+/g, ' ');
      if (!out.products.some((p) => bareName(p.name) === bareName(name))) out.products.push({ name, words: '', yes: true, note: line.replace(/^\w/, (c) => c.toUpperCase()) });
    }
    const site = /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co\.uk|io|ai|app|co|net|org|uk|eu))\b/i.exec(line);
    if (site && !out.domain && !/@/.test(line)) out.domain = site[1]!.toLowerCase();
    if (isHeading(line)) {
      heading = tidy(line);
      headingRaw = tidy(rawLines[li] ?? line);
      if (!/^\s*[-*\u2022]\s/.test(line)) section = heading;
    }
    else if (!amounts.length) heading = '';
  }

  // "England, Wales and Scotland" but not Northern Ireland: an answer that says "the whole UK" is wrong.
  const ni = out.markets.find((m) => m.name === 'Northern Ireland' && !m.yes);
  if (ni && !ni.words && out.markets.some((m) => /^(?:England|Scotland|Wales)$/.test(m.name) && m.yes)) ni.words = 'the whole UK, the whole of the UK, all of the UK, anywhere in the UK, everywhere in the UK, across the UK, UK-wide, nationwide, all four nations';
  // Some EU countries but not others: "open across the whole EU" is wrong, said once for the first place left out.
  const EU_PLACES = /^(?:Ireland|France|Germany|Spain|Italy|the Netherlands|Poland)$/;
  const euNo = out.markets.find((m) => EU_PLACES.test(m.name) && !m.yes);
  if (euNo && !euNo.words && !out.markets.some((m) => /^the (?:EU|EEA)$/.test(m.name) && m.yes)) euNo.words = 'the whole EU, the whole of the EU, all of the EU, anywhere in the EU, across the EU, every EU country, all EU countries, EU-wide, the whole of Europe, all of Europe, anywhere in Europe, across Europe';
  const name = brandName(text, out.domain);
  if (name) out.name = name;
  // "Ledgerloom is invoicing software for freelancers and small agencies." says what the brand is, in its words.
  if (name) {
    const said = new RegExp(`(?:^|[.!?]\\s+|\\n)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+is\\s+((?:a|an|the)?\\s*[a-z][^.!?\\n]{8,100}?)[.!?\\n]`).exec(`\n${text}`);
    // Only a phrase that names a kind of thing: "Fernwick is cloud only and hosted on AWS" says how, not what.
    const kindPhrase = said && (/^(?:a|an|the)\s/i.test(said[1]!) || /\b(?:software|app|apps|application|platform|tool|tools|service|services|bank|exchange|marketplace|provider|lender|broker|insurer|company|business|firm|network|wallet|card|account|system|suite|api|crm|engine|studio|agency|retailer|store|shop|brand)\b/i.test(said[1]!.split(/\s+(?:for|that|which|with|who)\b/i)[0]!));
    if (said && kindPhrase && !/\b(?:not|regulated|authori[sz]ed|registered|licensed|licenced|covered|protected|available|free|certified|compliant|SOC|ISO)\b/i.test(said[1]!)) out.about = said[1]!.trim();
  }
  // "No payroll (coming soon)", "no ISA, on our roadmap": the hedge is not part of the product's name, and left in it
  // would stop an answer that says "offers payroll" from matching.
  for (const p of out.products) {
    const clean = p.name.replace(HEDGE_TAIL, '').trim();
    if (clean && clean !== p.name) p.name = clean;
  }

  const kind = guessCategory(text, out.regulation.length > 0 || out.protection.length > 0);
  // "Quendle Pay is not a bank" on a payments, crypto or investment page: the checks already know such a firm is not
  // a bank, so the row would only be a product nobody offers.
  if (kind && ['payments', 'crypto-exchange', 'wealth'].includes(kind)) out.products = out.products.filter((p) => !(/^(?:an?\s+)?bank$/i.test(p.name.trim()) && !p.yes));
  // A page that warns customers they can lose money, or a crypto or investment firm, puts customers' money at risk.
  const warning = RISK_WARNING.exec(text);
  if (warning || kind === 'crypto-exchange' || kind === 'wealth') {
    out.risky = true;
    const said = warning ? text.slice(0, warning.index).split(/(?<=[.!?])\s+|\n/).pop()! + text.slice(warning.index).split(/(?<=[.!?])\s|\n/)[0]! : '';
    if (said.trim() && words(said) <= 40) out.riskNote = said.trim();
  }
  if (kind) out.category = kind;
  return out;
}

// Capitalised words that start sentences or name plans, places and rules, never a brand on their own.
const NOT_A_NAME = new Set(
  `the our we you your it its this that these those there here a an and or but if when with for from to at by on in of up only just now new all no yes not
  free plus pro premium basic standard business team enterprise personal starter growth max ultra metal gold silver lite essential family student
  get start save join try sign pay earn send spend buy sell trade visit learn see read find open add use make discover meet welcome about why how what who
  pricing price prices plans plan fees fee rates rate monthly annual yearly weekly daily easy simple fast instant secure safe
  card cards app apps account accounts savings interest cashback transfers payments money crypto bitcoin ethereum stocks shares isa
  terms conditions important note notes capital risk risks investments investing tax faq help support contact home
  january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday
  uk us eu usa america britain england europe ireland london`.split(/\s+/),
);
// Plan and product words after a brand: "Pennywren Plus" is Pennywren.
const PLAN_WORD = /^(?:Free|Plus|Pro|Premium|Basic|Standard|Business|Team|Enterprise|Personal|Starter|Growth|Max|Ultra|Metal|Gold|Silver|Lite|Essential|Family|Student|Card|Cards|App|Account|Accounts|Pay)$/;
const KIND_OF_FIRM = /^\s+(?:is|are)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,6}?(?:app|bank|company|platform|service|tool|exchange|provider|card|firm|wallet|broker|lender|business|software|product|startup|fintech|subscription|brand|marketplace|shop|store|retailer|kit|box)\b/;
// "Fennick Invoice is invoicing and payments software", "Tidewick operates", "Pennywren lets you": the text says
// what the name is or does, which a plan or a place never does.
const IS_WHAT = /^\s+(?:is\s+(?:a|an|the|invoicing|payments?|accounting|banking|online|mobile|cloud|software|only\s+available|available|authori[sz]ed|regulated|registered|licensed)\b|offers|lets|helps|provides|operates|runs|delivers|supplies|sells|makes|builds|insures|lends)\b/;
// Words that open sentences and name things, never a brand on their own, and words built like common nouns.
const GENERIC_WORD = /^(?:Delivery|Deliveries|Shipping|Returns?|Customers?|Members?|Subscribers?|Subscriptions?|Orders?|Boxes|Recipes?|Meals?|Staking|Trading|Deposits?|Withdrawals?|Transfers?|Spending|Eligible|Every|Each|Annual|Skip|Cancel|Swap|Our|Their|Any|Some|Most|Many|All|New|Existing|Users?|Accounts?|Plans?|Fees?|Trial|Trials|Unlimited|Fibre|Fiber|Broadband|Data|Mobile|Energy|Travel)$|^[A-Z][a-z]+(?:ery|tion|ment|ness|ity|ance|ence|ship|ings)$/;
const LEGAL_END = /^\s+(?:Ltd|Limited|plc|PLC|Inc\.?|LLC|LLP|GmbH)\b/;
// Regulators, schemes, ombudsmen and public bodies a page names about itself, never the brand: "authorised by the
// Financial Conduct Authority", "not covered by the Financial Services Compensation Scheme", "regulated by Ofgem".
const OFFICIAL_BODIES = [
  ...Object.values(REGULATOR_NAMES).flat(),
  ...Object.values(PROTECTION_NAMES).flat(),
  'Ofcom', 'Ofgem', 'Ofwat', 'Ofsted', 'ORR', 'FDIC', 'FINRA', 'SIPC', 'NCUA', 'CDIC', 'HMRC', 'Companies House', 'Bank of England',
  'Federal Reserve', 'European Central Bank', 'Central Bank of Ireland', 'Financial Ombudsman Service', 'Pensions Regulator',
  'Payment Systems Regulator', "Information Commissioner's Office", 'Information Commissioner’s Office', 'Consumer Financial Protection Bureau',
  'Federal Trade Commission', 'Federal Communications Commission', 'Competition and Markets Authority', 'Advertising Standards Authority',
];
const OFFICIAL_RE = new RegExp(
  `${anyWord(OFFICIAL_BODIES).source}|(?:\\b[A-Z][\\w'’-]*\\s+(?:(?:of|and|for|the|on)\\s+)?){0,6}(?:Authority|Commission|Scheme|Ombudsman|Regulator|Commissioner)\\b`,
  'g',
);
/** The text with every official body's name blanked out, keeping each position, so none is read as the brand. */
export const withoutOfficial = (text: string) => text.replace(OFFICIAL_RE, (m) => ' '.repeat(m.length));
// Countries, regions and big cities a page names in a title or a list, never the brand: "Hong Kong fees", "United States pricing".
const PLACE_START = new RegExp(
  String.raw`^(?:United\s+(?:States|Kingdom|Arab\s+Emirates)|Great\s+Britain|Northern\s+Ireland|New\s+(?:Zealand|York|South\s+Wales)|Hong\s+Kong|South\s+(?:Africa|Korea|Wales)|North\s+(?:America|Korea)|Saudi\s+Arabia|Latin\s+America|Middle\s+East|Puerto\s+Rico|Isle\s+of\s+Man|Channel\s+Islands|Sri\s+Lanka|Costa\s+Rica|Czech\s+Republic|` +
    String.raw`America|Britain|England|Scotland|Wales|Ireland|Europe|Asia|Africa|Oceania|Canada|Australia|Singapore|Japan|China|India|Korea|Germany|France|Spain|Italy|Portugal|Netherlands|Belgium|Switzerland|Austria|Sweden|Norway|Denmark|Finland|Poland|Greece|Turkey|Israel|Qatar|Kuwait|Bahrain|Oman|Dubai|Egypt|Nigeria|Kenya|Ghana|Mexico|Brazil|Argentina|Chile|Colombia|Peru|Indonesia|Malaysia|Thailand|Vietnam|Philippines|Taiwan|Pakistan|Bangladesh|Quebec|Ontario|Alberta|California|Texas|Florida|London|Paris|Berlin|Tokyo|Sydney|Melbourne|Toronto|Vancouver|Dublin|Manchester|Edinburgh)\b`,
);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The brand's name, only when the text names it clearly: a name that matches the web address, a company name
 * such as "Pennywren Ltd", "Pennywren is a payments app", or a name used twice in a way that describes the firm
 * ("Pennywren Plus", "Pennywren lets you"). Plan names, regulators and common words are never taken.
 */
// Page headings that are never a brand: "Frequently Asked Questions", "Black Friday Sale", "Contact us".
const HEADING_PHRASE = /^(?:frequently\s+asked\s+questions|faqs?|help(?:\s+cent(?:re|er))?|(?:black\s+friday|cyber\s+monday|boxing\s+day|summer|winter|spring|autumn|january|flash|holiday|christmas|end\s+of\s+season|clearance)(?:\s+(?:sale|deals?|offers?))?|sale|offers?|deals?|terms(?:\s+(?:and|&)\s+conditions)?|contact\s+us|about\s+us|our\s+(?:plans|prices)|pricing|prices|plans)$/i;
// "Toronto, Vancouver and Montreal": a heading that only lists names is not a brand.
const NAME_LIST = /^[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*)?(?:,\s*[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*)?)+,?\s+(?:and|&|or)\s+[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*)?\s*$/;

export function brandName(given: string, domain?: string): string | undefined {
  // A heading that is not the brand is passed over, and the name is read from the rest of the page.
  const lines = given.split('\n');
  const top = lines.findIndex((l) => l.trim());
  if (top >= 0 && (NAME_LIST.test(lines[top]!.trim()) || HEADING_PHRASE.test(lines[top]!.trim()))) return brandName(lines.slice(top + 1).join('\n'), domain);
  const found = brandNameOf(given, domain);
  return found && (HEADING_PHRASE.test(found) || NAME_LIST.test(found)) ? undefined : found;
}

function brandNameOf(given: string, domain?: string): string | undefined {
  const text = withoutOfficial(given);
  const trim = (n: string) => {
    // "Pennywren Plus" is the brand with a plan word after it, and "Tidewick Digital Ltd" a company name.
    const ws = n.split(/\s+/);
    // "Lumbrook Pricing" as a page title is the brand with the page's subject after it.
    const cut = ws.findIndex((w, i) => i > 0 && (PLAN_WORD.test(w) || (PLACE_START.test(ws.slice(i).join(' ')) || /^(?:United|Hong|Saudi|Sri|Costa|Puerto|Great|Northern)$/.test(w)) || /^(?:Ltd|Limited|Inc|LLC|LLP|GmbH|Plc|PLC|Pricing|Prices|Plans|Fees|Rates|FAQs?|Help|Support)$/.test(w)));
    return (cut > 0 ? ws.slice(0, cut) : ws).join(' ');
  };
  // Where each sentence starts, so a common word that only ever opens a sentence ("Delivery is included") is not a name.
  const starts = new Set([0, ...[...text.matchAll(/[.!?;:]\s+|\n\s*/g)].map((m) => m.index! + m[0].length)]);
  const cands = [...text.matchAll(/(?<![\w@./-])([A-Z][a-z][\w-]*(?:[ \t]+[A-Z][a-z][\w-]*){0,2})/g)]
    .map((m) => ({ name: trim(m[1]!), raw: m[1]!, index: m.index! }))
    .filter((x) => !NOT_A_NAME.has(x.name.split(/\s+/)[0]!.toLowerCase()) && !REGULATORS.includes(x.name) && !SCHEMES.includes(x.name))
    // "United States" or "New Zealand" is a place the page names, never the brand.
    .filter((x) => !PLACE_START.test(text.slice(x.index)))
    .filter((x) => !COUNTRIES.some((c) => new RegExp(`^(?:${countryRe(c).source.replace(/^\\b|\\b$/g, '')})$`, 'i').test(x.raw.trim())));
  // "About Harrowgate Pay" as a heading names the brand, whole: an about page is about the company.
  const about = /^\s*About\s+([A-Z][a-z][\w-]*(?:\s+[A-Z][a-z][\w-]*){0,2})\s*(?:\n|$)/.exec(text);
  if (about && !PLACE_START.test(text.trimStart().replace(/^About\s+/, '')) && !NOT_A_NAME.has(about[1]!.split(/\s+/)[0]!.toLowerCase()) && !GENERIC_WORD.test(about[1]!.split(/\s+/)[0]!)) {
    const ws = about[1]!.split(/\s+/);
    const cut = ws.findIndex((w, i) => i > 0 && /^(?:Ltd|Limited|Inc|LLC|LLP|GmbH|Plc|PLC)$/.test(w));
    return (cut > 0 ? ws.slice(0, cut) : ws).join(' ');
  }
  // "Tindrel pricing" or "Loomwell plans" as the first line names the brand.
  // "Osterley Mobile SIM plans" and "Pennywren Audio speaker plans" name what the plans are for in between.
  const head = /^\s*([A-Z][a-z][\w-]*(?:[ \t]+[A-Z][a-z][\w-]*)?)[ \t]+(?:[\w-]+[ \t]+){0,2}?(?:pricing|plans?|prices|fees|rates|plans[ \t]+and[ \t]+pricing)[ \t]*(?:\n|$)/.exec(text) ??
    /^\s*([A-Z][a-z][\w-]*(?:\s+[A-Z][a-z][\w-]*)?)\s+(?:pricing|plans?|prices|fees|rates|plans\s+and\s+pricing)\b/.exec(text);
  if (head && !PLACE_START.test(text.trimStart()) && !NOT_A_NAME.has(head[1]!.split(/\s+/)[0]!.toLowerCase()) && !GENERIC_WORD.test(head[1]!.split(/\s+/)[0]!)) return trim(head[1]!);
  // A first line that is only a name ("Hollowfield Bank") is the brand.
  const only = /^\s*([A-Z][a-z][\w-]*(?:[ \t]+[A-Z][a-z][\w-]*){0,2})[ \t]*(?:\n|$)/.exec(text);
  if (only && !PLACE_START.test(text.trimStart()) && !NOT_A_NAME.has(only[1]!.split(/\s+/)[0]!.toLowerCase()) && !GENERIC_WORD.test(only[1]!.split(/\s+/)[0]!) && !/^(?:Pricing|Plans|Fees|Rates|Home|About|Features|Overview)\b/.test(only[1]!)) return trim(only[1]!);
  const stem = domain?.split('.')[0]?.toLowerCase();
  if (stem) {
    const flat = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
    const hit = cands.find((x) => flat(x.name) === stem) ?? cands.find((x) => flat(x.name.split(/\s+/).slice(0, 2).join('')) === stem) ?? cands.find((x) => flat(x.name.split(/\s+/)[0]!) === stem);
    if (hit) {
      const ws = hit.name.split(/\s+/);
      for (let n = ws.length; n > 0; n--) if (flat(ws.slice(0, n).join('')) === stem) return ws.slice(0, n).join(' ');
    }
  }
  // Each first word is scored by how the text uses it: how often, whether the text opens with it, whether it is
  // said to be a kind of firm or a company ("Tidewick is a crypto exchange", "Hollowmere Money Ltd"), and whether
  // it is used mid-sentence ("at Pennywren", "no Fennick fee"). A word seen only at the start of sentences, and
  // never said to be a firm, is a common word such as "Delivery".
  const byFirst = new Map<string, { score: number; firm: boolean; mid: boolean; forms: Map<string, number>; lead?: string }>();
  for (const x of cands) {
    const first = x.name.split(/\s+/)[0]!;
    if (GENERIC_WORD.test(first)) continue;
    const e = byFirst.get(first) ?? { score: 0, firm: false, mid: false, forms: new Map<string, number>() };
    const after = text.slice(x.index + x.name.length);
    // "Harrowgate Pay is an electronic money institution" says what the whole name is, plan word and all.
    const afterAll = text.slice(x.index + x.raw.length);
    const firm = LEGAL_END.test(after) || KIND_OF_FIRM.test(after) || IS_WHAT.test(after) || KIND_OF_FIRM.test(afterAll) || IS_WHAT.test(afterAll);
    e.score += 1 + (x.index === 0 ? 3 : 0) + (firm ? 2 : 0) + (/\b(?:at|with|from|by|use|using|join|choose|chose|via|through)\s+$/i.test(text.slice(Math.max(0, x.index - 12), x.index)) ? 1 : 0);
    e.firm ||= firm;
    e.mid ||= !starts.has(x.index);
    e.forms.set(x.name, (e.forms.get(x.name) ?? 0) + 1);
    if (x.index === 0 || (firm && !e.lead && !LEGAL_END.test(after))) e.lead = x.name;
    byFirst.set(first, e);
  }
  const best = [...byFirst.entries()]
    // A name the page opens with and uses again is the brand even when every use starts a sentence.
    .filter(([, e]) => (e.firm || e.mid || (e.lead !== undefined && [...e.forms.values()].reduce((a, b) => a + b, 0) >= 2)) && (e.firm || e.score >= 2) && [...e.forms.values()].reduce((a, b) => a + b, 0) >= (e.firm ? 1 : 2))
    .sort((a, b) => b[1].score - a[1].score)[0];
  if (!best) return undefined;
  const [, e] = best;
  // The form the text opens with or describes as the firm, such as "Fennick Invoice is invoicing software", wins over
  // a company name ("Fennick Software Inc.") or a product name ("Fennick Pay") said once.
  if (e.lead) return e.lead;
  return [...e.forms.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]![0];
}

/**
 * Adds what was found to the form, keeping everything already typed and skipping anything already there.
 * guessedCategory is the kind of firm set from the text, so the page can say "Guessed: Payments app, please
 * confirm". It is empty when nothing was guessed or the person had already chosen a kind. A guessed risky kind of
 * firm, or a risk warning on the page, ticks "Customers can lose money" the same as clicking that card does; the
 * person can untick it.
 */
export function mergeFacts(form: FactForm, x: Extracted): { form: FactForm; added: number; guessedCategory?: Category } {
  const blank = <T extends object>(rows: T[], key: keyof T) => rows.filter((r) => String(r[key] ?? '').trim());
  const has = (rows: { [k: string]: unknown }[], key: string, v: string) => rows.some((r) => String(r[key] ?? '').trim().toLowerCase() === v.toLowerCase());
  const figures = blank(form.figures, 'label');
  const products = blank(form.products, 'name');
  const markets = blank(form.markets, 'name');
  const regulation = blank(form.regulation, 'regulator');
  const protection = blank(form.protection, 'scheme');
  let added = 0;
  const take = <T>(into: T[], rows: T[], key: string) => {
    for (const r of rows) if (!has(into as { [k: string]: unknown }[], key, String((r as { [k: string]: unknown })[key]))) {
      into.push(r);
      added++;
    }
  };
  take(figures, x.figures, 'label');
  take(products, x.products, 'name');
  take(markets, x.markets, 'name');
  take(regulation, x.regulation, 'regulator');
  take(protection, x.protection, 'scheme');
  const next: FactForm = {
    ...form,
    // The brand's name is filled only when the person has not typed one.
    name: form.name.trim() || x.name || form.name,
    domain: form.domain.trim() || x.domain || '',
    about: form.about?.trim() || x.about || '',
    rivals: x.rivals?.length ? [...new Set([...form.rivals.split(',').map((r) => r.trim()).filter(Boolean), ...x.rivals])].join(', ') : form.rivals,
    figures: figures.length ? figures : form.figures,
    products: products.length ? products : form.products,
    markets,
    regulation,
    protection,
  };
  // The kind of company is only guessed when the person has not changed it from the first choice.
  const guessed = x.category && form.category === 'software' && x.category !== 'software' ? x.category : undefined;
  if (guessed) next.category = guessed;
  // A risky kind of firm, or a page that warns customers they can lose money, ticks "Customers can lose money", the
  // same as choosing the crypto or investment card does.
  if (x.risky || (guessed && RISKY_CATEGORIES.includes(guessed))) {
    next.risky = true;
    if (!next.riskNote.trim() && x.riskNote) next.riskNote = x.riskNote;
  }
  return guessed ? { form: next, added, guessedCategory: guessed } : { form: next, added };
}

/**
 * Sentences on the page that state something concrete (a number, where data is held, what it works with) but gave
 * no row, so the person can add them by hand: "Customer data is hosted in the US".
 */
export function unusedLines(text: string, x: Extracted, max = 3): string[] {
  const nums = (t: string) => (t.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]+$/, ''));
  const usedNums = new Set(x.figures.flatMap((f) => nums(`${f.value} ${f.label} ${f.was}`)));
  // An FAQ answer read as a yes or a no ("No. Fernwick is cloud only ...") has been used, all of it: its sentence is
  // a product's whole note.
  const bare = (t: string) => t.toLowerCase().replace(/[.!?]+$/, '').trim();
  const notes = new Set(x.products.map((p) => bare(p.note)));
  const names = [...x.products.map((p) => p.name.replace(/\s+integration$/, '')), ...x.markets.map((m) => m.name), ...x.regulation.map((r) => r.regulator), ...x.protection.map((p) => p.scheme)]
    .map((n) => n.toLowerCase().replace(/^(?:a|an|the)\s+/, ''))
    .filter((n) => n.length > 2);
  const concrete = /\d|\b(?:hosted|stored|data\s+(?:is|are|lives|stays)|certified|integrates?|available\s+in|supports?|only\s+(?:on|in|for))\b/i;
  const out: string[] = [];
  for (const raw of plainText(text).split(/(?<=[.!?])\s+|\n+/)) {
    const s = raw.trim();
    if (s.length < 12 || s.length > 200 || !concrete.test(s) || /^(?:©|\(c\)|copyright)/i.test(s)) continue;
    if (notes.has(bare(s))) continue;
    // A year says when, not what: "until March 2026" is used once its price is.
    const all = nums(s);
    const ns = all.some((n) => !/^(?:19|20)\d\d$/.test(n)) ? all.filter((n) => !/^(?:19|20)\d\d$/.test(n)) : all;
    const usedNum = ns.length > 0 && ns.every((n) => usedNums.has(n));
    const usedName = names.some((n) => s.toLowerCase().includes(n));
    if (usedNum || usedName) continue;
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}
