// "Paste your pricing page": pulls the facts a pricing, about or legal page states plainly (prices, trial
// lengths, rates, regulators, protection schemes, where it is available) into the facts form. It only
// suggests: every row it adds is shown for the person to check before anything is compared with it.
import type { Category } from '../../src/core/types.js';
import { ENTITY, PROTECTION_NAMES, regulatorsIn } from '../../src/core/engine.js';
import { anyWord, wordsToFigures } from '../../src/core/text.js';
import { REGULATORS, SCHEMES } from './facts.js';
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
}

// Commas only inside a number, so "Free: $0, up to 3 agents" reads $0, not "$0,".
const MONEY = /(?:[£$€]\s?\d+(?:,\d{3})*(?:\.\d+)?(?:\s?(?:k|m|bn)\b)?|\d+(?:,\d{3})*(?:\.\d+)?\s?(?:GBP|USD|EUR)\b)/i;
const PERCENT = /\d+(?:\.\d+)?\s?%/;
// What a price is counted by: "per agent per month", "a seat", "each per month". After "per", any noun counts
// ("per practitioner", "per stylist"); after "a", "an" or "each" only these words do, so "$9 a great deal" keeps no unit.
const UNIT = '(?:user|seat|member|person|agent|editor|employee|practitioner|clinician|provider|therapist|stylist|teacher|student|driver|vehicle|site|store|shop|location|branch|venue|room|licen[cs]e|host|device|contact|admin|account|month|mo|year|yr|annum|week|day|trade|transaction|transfer|withdrawal|payment|order|message|text|reminder|sms|booking|appointment|invoice|call|minute|hour|session|project|workspace|team)s?';
const COUNT_STOP = '(?!(?:cent|centum|the|a|an|and|or|which|with|for|of|in|on|to|plan|tier)\\b)';
const PER = new RegExp(
  `^\\s*(?:(?:(?:per\\s+(?:active\\s+|additional\\s+|extra\\s+)?(?:${UNIT}|${COUNT_STOP}[a-z]{3,}(?<!ly))|(?:a|an|each)\\s+${UNIT})\\b\\s*|each\\b\\s*)+|(?:monthly|annually|yearly)\\b|AER\\b|APR\\b|gross\\b|p\\.a\\.)`,
  'i',
);
// "plus" joins two amounts, but "Plus costs £4.99" names the Plus plan, so only the small word is dropped.
const FILLER = /^(?:[Ff]rom|[Jj]ust|[Oo]nly|[Ss]tarting at|[Ss]tarts at|[Nn]ow|[Ww]as|[Tt]hen|[Bb]illed|[Pp]ay|[Ss]ave|[Gg]et|[Ff]or|[Aa]nd|[Oo]r|plus|[Ww]ith|[Ii]s|[Aa]re|[Cc]osts?|[Aa]t|[Oo]ur|[Tt]he|[Yy]our)\b\s*/;
// Verbs and joining words at the end of the words before a number: "Pennywren Plus costs" is "Pennywren Plus".
const TRAILING = /\s+(?:costs?|is|are|was|will\s+cost|at|from|for|only|just|now|of|to|starts?\s+at|starting\s+at|priced\s+at|set\s+at|charged\s+at|comes?\s+in\s+at|pays?|earns?|gets?|get|offers?|gives?)\s*$/i;
// Words that make the number a limit: "Free ATM withdrawals up to £400".
const LIMIT_WORDS = /\s+(?:up\s+to|upto|max(?:imum)?(?:\s+of)?|limit(?:ed)?\s+(?:of|to|at)|capped\s+at|no\s+more\s+than)\s*$/i;
// Words that make the number an earlier value of the one before it: "(was £3.99)", "previously £300".
const PREVIOUS = /(?:\bwas|\bwere|\bused\s+to\s+be|\bpreviously|\bformerly|\boriginally|\b(?:up|down|reduced|increased|raised|lowered|dropped|changed|rising|falling|cut)\s+(?:it\s+|them\s+)?from)\s*:?\s*$/i;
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
  const m = PER.exec(after.replace(/\s*\/\s*/g, ' per '));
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

/** A short heading line, such as a plan name above its price. */
const isHeading = (s: string) => !!s && words(s) <= 4 && !MONEY.test(s) && !PERCENT.test(s) && /[a-z]/i.test(s) && !/[.!?]$/.test(s);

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
  // "Withdrawals are free up to $500" is the free withdrawals limit.
  const free = /^(.+?)\s+(?:is|are)\s+free$/i.exec(b);
  if (free && what === 'limit') b = `Free ${free[1]!.charAt(0).toLowerCase()}${free[1]!.slice(1)}`;
  // "0.4% over £20,000": a lone "over" or "from" is not the name of anything.
  if (/^(?:over|above|under|below|beyond|from|to|after|until|past)$/i.test(b)) b = '';
  // "Minimum deposit" and "Free withdrawals limit" already say what the number is.
  const named = /\b(?:price|fee|cost|rate|interest|limit|charge|minimum|maximum|allowance|deposit|balance|cap|threshold)\b/i;
  if (b && words(b) <= 6 && /[a-z]/i.test(b)) return named.test(b) ? b : `${b} ${what}`;
  if (heading) return /\b(?:price|fee|cost|rate|interest|limit|charge)\b/i.test(heading) ? heading : `${heading} ${what}`;
  return '';
}

// Parts of the UK and islands near it come last: a page often names them as exceptions ("not Northern Ireland").
const COUNTRIES = ['the UK', 'the US', 'the EU', 'the EEA', 'Ireland', 'France', 'Germany', 'Spain', 'Italy', 'the Netherlands', 'Canada', 'Australia', 'New Zealand', 'Singapore', 'Hong Kong', 'Japan', 'India', 'the UAE', 'Switzerland', 'England', 'Scotland', 'Wales', 'Northern Ireland', 'the Channel Islands', 'the Isle of Man', 'the Scottish Islands'];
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
  'the Channel Islands': /\b(?:the\s+)?(?:Channel\s+Islands|Jersey|Guernsey)\b/,
  'the Isle of Man': /\b(?:the\s+)?Isle\s+of\s+Man\b/i,
};
const countryRe = (c: string) => COUNTRY_WORDS[c] ?? new RegExp(`\\b${c.replace(/^the\s+/, '')}\\b`, 'i');
const AVAIL = /\b(?:available|offered|open\s+to|open\s+accounts?\s+(?:for|to)|accepts?|sign\s+up|serves?|operates?\s+in|customers\s+(?:in|from)|people\s+(?:in|from|living\s+in)|living\s+in|live\s+in|based\s+in|residents?|citizens|deliver(?:s|y|ies|ed)?|ships?\s+to)\b/i;
// "Only for UK residents", "only available in the US and Canada": these places, and nowhere else.
const ONLY = /\bonly\b|\bexclusively\b|\bsolely\b/i;
// "Not available outside the US and Canada": the places after "outside" are where it is available.
const OUTSIDE = /\b(?:outside(?:\s+of)?|beyond)\b/i;
/** The market row that stands for every place the facts do not name. */
const EVERYWHERE_ELSE = 'everywhere else';
const CONTRAST = /\b(?:but|except|however|whereas|although)\b|;/i;
const DENIED = /\b(?:not|no\s+longer|unavailable|never|unable|cannot)\b|n['’]t\b/i;

// What a page says the firm does not offer: "We do not offer loans, overdrafts or crypto", "Pennywick doesn't pay
// interest on balances", "There is no on-premise version", "We offer no free plan".
const DENIAL = /\b(?:[Ww]e|[Ii]t|[Tt]hey|(?!(?:You|Customers?|Users?|People|If|When|Who|Some|Most|Many|Members|Please|Banks?|Firms?|Others?|I)\b)[A-Z][\w-]*(?:\s+[A-Z][\w-]*)?|and|but|nor)\s+(?:do(?:es)?\s+not|do(?:es)?n['’]t)\s+(?:currently\s+|yet\s+)?(?:offer|provide|pay|have|support|sell|issue|run|give)\s+(?:any\s+)?([^.;:!?]+)|\b[Tt]here\s+(is|are)\s+no\s+([^.;:!?]+)|\b[Tt]here['’]s\s+no\s+([^.;:!?]+)|\b(?:[Ww]e|[Ii]t)\s+(?:offer|provide|ha(?:s|ve))\s+no\s+([^.;:!?]+)/g;
// Charges, conditions and promises are not products: "No fee to send money", "There is no minimum balance".
const NOT_A_PRODUCT = /\b(?:fees?|charges?|costs?|commission|minimums?|minimum\s+balance|limits?|contracts?|commitments?|lock-?in|credit\s+card|card\s+required|setup|paperwork|catch|hidden|surprises?|need|way|time|reason|guarantee|risk|data|information|details)\b|^(?:your|our|this|that|these|those|it|them|one|anything|everything)\b/i;

/** "an on-premise version" and "on-premise version" are the same product. */
const bareName = (s: string) => s.trim().toLowerCase().replace(/^(?:a|an|the|any)\s+/, '');

// "Stocks and shares ISAs aren't available", "Crypto is not offered": a product named before the denial.
const NOT_AVAILABLE = /(?:^|[.;:!?]\s+|,\s*)([A-Za-z][\w\s&'’-]{1,60}?)\s+(?:is|are)(?:\s+not|n['’]t)\s+(?:currently\s+|yet\s+)?(?:available|offered|supported)\b(?!\s+(?:in|outside|to|for|beyond|anywhere|everywhere|on\s+the\s+free))/g;
// "Elmsworth is not a bank", "we are not a CPA firm": what the firm is not.
const NOT_A = /\b(?:[A-Z][\w-]*|[Ii]t|[Ww]e)\s+(?:is|are)(?:\s+not|n['’]t)\s+(a|an)\s+([^.;:!?,()]+?)(?=\s*(?:[.;:!?,()]|$)|\s+(?:and|but|so|because|which|while|or|nor)\b)/g;

/** The products a line says the firm does not offer, each as the page names it. */
function denied(line: string): string[] {
  const out: string[] = [];
  const push = (name: string) => {
    if (!out.some((x) => bareName(x) === bareName(name))) out.push(name);
  };
  for (const m of line.matchAll(NOT_AVAILABLE)) {
    const subject = m[1]!.trim().replace(/^(?:and|but|also|sadly|currently|unfortunately)\s+/i, '');
    const n = subject.split(/\s+/).length;
    if (n > 6 || NOT_A_PRODUCT.test(subject) || /^(?:it|this|that|they|we|you|[A-Z][\w-]*)$/.test(subject) || /\b(?:customers?|people|users|residents|accounts?)\b/i.test(subject)) continue;
    if (COUNTRIES.some((c) => countryRe(c).test(subject))) continue;
    // "Stocks and shares ISAs" starts a sentence, so its first capital goes; "Premium Bonds" is a name and keeps both.
    push(/^[A-Z][a-z]+(?:\s+[a-z]|$)/.test(subject) ? subject.charAt(0).toLowerCase() + subject.slice(1) : subject);
  }
  for (const m of line.matchAll(NOT_A)) if (ENTITY.test(m[2]!.trim())) push(`${m[1]!.toLowerCase()} ${m[2]!.trim()}`);
  // Each claim on its own: "We do not pay interest and we do not offer loans" is two.
  const claims = line.split(/[.;:!?](?:\s|$)|,?\s+(?:and|but|while)\s+(?=(?:we|it|they|there)\s|there['’]s\s)/i);
  for (const m of claims.flatMap((c) => [...c.matchAll(DENIAL)])) {
    const singular = m[2]?.toLowerCase() === 'is' || !!m[4];
    // "loans, overdrafts or crypto" is three products; a new claim after "and we" or a reason after "so" is not one.
    const object = (m[1] ?? m[3] ?? m[4] ?? m[5] ?? '').split(/\s+(?:and|but|so|as|because|since|which|while)\s+(?:we|it|they|you|this|that|is|are|there)\b|,\s*(?:so|because|as|since|which|but)\b|\s+(?:yet|either|at\s+all|any\s*more|anymore|today|right\s+now|for\s+now)\b/i)[0]!;
    for (const raw of object.split(/,\s*(?:and\s+|or\s+|nor\s+)?|\s+(?:and|or|nor)\s+/)) {
      const item = raw.trim().replace(/^(?:any|a\s+single)\s+/i, '');
      const n = item.split(/\s+/).filter(Boolean).length;
      if (!n || n > 6 || !/[a-z]/i.test(item) || NOT_A_PRODUCT.test(item)) continue;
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

/** The kind of firm the page describes, or nothing when it does not say clearly. */
export function guessCategory(text: string, financial: boolean): Category | undefined {
  const said = withoutDenials(text);
  const score = new Map<Category, number>();
  for (const [kind, re, weight] of KIND_SIGNS) score.set(kind, (score.get(kind) ?? 0) + (said.match(re)?.length ?? 0) * weight);
  const [best, points] = [...score.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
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
function volumeTiers(line: string): { label: string; value: string; at: number[] }[] {
  const out: { label: string; value: string; at: number[] }[] = [];
  let base = 0;
  for (const sentence of line.split(/(?<=[.!?])\s+/)) {
    const at0 = line.indexOf(sentence, base);
    base = at0 + sentence.length;
    const rates = [...sentence.matchAll(new RegExp(PERCENT.source, 'g'))];
    if (rates.length < 2) continue;
    const banded = rates.every((r) => /^\s*(?:(?:for|on)\s+(?:amounts?|volumes?|trades?)\s+)?(?:up\s+to|to|from|above|over|below|under|between|beyond)\s+[£$€]?\s?\d/i.test(sentence.slice(r.index! + r[0].length)));
    if (!banded) continue;
    const lead = tidy(sentence.slice(0, rates[0]!.index!).split(':')[0]!.replace(/\s+(?:depends?|var(?:y|ies)|are|is|based|tiered|set|ranges?|go(?:es)?|starts?|falls?|drops?)\b.*$/i, ''));
    if (!lead || words(lead) > 4 || !/\b(?:fees?|commission|charges?|rates?|spreads?)$/i.test(lead)) continue;
    const label = lead.replace(/^\w/, (c) => c.toUpperCase()).replace(/\b(fee|charge|rate|spread)s$/i, '$1');
    const value = sentence.slice(rates[0]!.index!).replace(/[.;!?]+$/, '').replace(/,?\s+and\s+(?=\d)/g, ', ').trim();
    const all = [...sentence.slice(rates[0]!.index!).matchAll(new RegExp(`${MONEY.source}|${PERCENT.source}`, 'gi'))].map((m) => at0 + rates[0]!.index! + m.index!);
    out.push({ label, value, at: all });
  }
  return out;
}

// "Delivery is included in the price", "Standard is free": a thing said to cost nothing, as a row of its own.
const FREE_ROW = /^(?:(?:The|Our|Your)\s+)?([A-Za-z][\w-]*(?:\s+[a-z][\w-]*){0,3})\s+(?:is|are)\s+(?:always\s+|also\s+)?(?:included(?:\s+(?:in\s+(?:the|every|each|your)\s+(?:price|box|plan|subscription|order)|at\s+no\s+(?:extra\s+)?cost|for\s+free))?|free(?:\s+of\s+charge)?)\s*[.!]?$/;
// Things a page calls included or free that are services, not plan names, so they are found in lower case too.
const SERVICE_THING = /^(?:delivery|shipping|postage|returns|setup|set-up|installation|onboarding|support|cancellation)$/i;

/** The money sign a page uses most, for a row of its own that costs nothing. */
const mainSign = (text: string) => (['£', '$', '€'].map((c) => [c, text.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![1] > 1 ? ['£', '$', '€'].map((c) => [c, text.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0] : '');

// "Staking is only available to UK customers": a product limited to some places, not where the brand as a whole is.
const ONLY_PLACE = /^([A-Z][\w-]*(?:\s+[a-z][\w-]*){0,3})\s+(?:is|are)\s+only\s+(?:available|offered|open|possible)\s+(?:to|in|for|from)\s+(.+?)[.!]?$/;
// Subjects that are the service itself, whose places are where the brand is: "Delivery is only available in the UK".
const SERVICE_SUBJECT = /^(?:it|we|this|delivery|shipping|the\s+service|service|the\s+app|app|accounts?|membership|sign-?ups?|registration|the\s+card|card)$/i;

// "Our boxes are not suitable for people with severe nut allergies": who the product is not for.
const NOT_SUITABLE = /\b([A-Za-z][\w-]*(?:\s+[\w-]+){0,3})\s+(?:is|are)\s+not\s+(?:suitable|safe|recommended)\s+for\s+([^.;,]+?)(?=\s+(?:because|as|since|due)\b|[.;,]|$)/;

export function extractFacts(text: string): Extracted {
  const out: Extracted = { figures: [], products: [], markets: [], regulation: [], protection: [] };
  // Numbers in words are read as figures: "free up to a thousand pounds" is "free up to £1,000".
  const lines = text.split(/\r?\n/).map((l) => wordsToFigures(l.replace(/\s+/g, ' ').trim()));
  const seen = new Set<string>();
  const addFigure = (lab: string, value: string) => {
    const l = tidy(lab).replace(/^\w/, (c) => c.toUpperCase());
    const k = l.toLowerCase();
    if (!l || seen.has(k) || words(l) > 7) return;
    seen.add(k);
    out.figures.push({ label: l, value, was: '', words: '', note: '' });
  };

  let heading = '';
  // The period of the last plan price, for a sibling plan that leaves it out: "Classic ... a week for £38. Family
  // ... for £62" is £62 a week.
  let planPeriod = '';
  for (const line of lines) {
    if (!line) continue;
    // "Withdrawals: free up to £500 a month, then 1%" is two rows: the free limit, and the fee past it.
    const taken = new Set<number>();
    for (const v of volumeTiers(line)) {
      addFigure(v.label, v.value);
      for (const at of v.at) taken.add(at);
    }
    for (const t of tiers(line, heading)) {
      addFigure(t.limitLabel, t.limit);
      addFigure(t.feeLabel, t.fee);
      for (const at of t.at) taken.add(at);
    }
    // Prices and percentages, each with the words in front of it, or the heading above it, as its name.
    const amounts = [...line.matchAll(new RegExp(`${MONEY.source}|${PERCENT.source}`, 'gi'))];
    let from = 0;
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
      if (PREVIOUS.test(line.slice(Math.max(0, at - 30), at).replace(/[([]\s*$/, '')) || untilDate) {
        const was = a[0].trim();
        if (last && was !== last.value && !last.was.split(/,\s*/).includes(was)) last.was = last.was ? `${last.was}, ${was}` : was;
        from = at + a[0].length;
        continue;
      }
      const before = line.slice(from, at).split(/[,;.(]|\band\b/).pop() ?? '';
      const after = line.slice(at + a[0].length);
      const isPct = PERCENT.test(a[0]) && !MONEY.test(a[0]);
      // The sentence the number sits in, from its start to the number.
      const sentAt = Math.max(0, ...[...line.slice(0, at).matchAll(/[.!?;](?:\s+|$)/g)].map((m) => m.index! + m[0].length));
      const lead = line.slice(sentAt, at);
      const sentence = lead + line.slice(at).split(/(?<=[.!?])\s+/)[0];
      const what = isPct ? (/^\s*off\b/i.test(after) ? 'discount' : /interest|AER|savings/i.test(sentence) ? 'interest rate' : 'fee') : 'price';
      let lab = label(before, heading, what);
      let value = withUnit(a[0], after);
      // "Classic serves two people with three recipes a week for £38": a plan named as the subject of its sentence
      // is what the price is for, and a period said before the price ("a week") is its period.
      const subject = !isPct ? SUBJECT_PLAN.exec(lead) : null;
      if (subject && !GENERIC_WORD.test(subject[1]!) && !/^(?:It|We|This|That|There|You|They|Our|Your|Every|Each|Any)$/.test(subject[1]!) && (!lab || words(before) > 3)) {
        lab = `${subject[1]} price`;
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
      // "£62 (€70 in Ireland)": the same price in a second currency is kept with it, and not read as a price of its own.
      const alt = /^\s*(?:(?:a|an|per|each)\s+[a-z]+\s*)?\(\s*([£$€]\s?\d[\d,]*(?:\.\d+)?)\s+(?:in|for)\s+([A-Z][\w ]{1,30}?)\s*\)/.exec(after);
      if (alt && lab) {
        value = `${value} (${alt[1]} in ${alt[2]})`;
        const altAt = at + a[0].length + alt[0].indexOf(alt[1]!);
        for (const b of amounts) if (b.index === altAt) taken.add(altAt);
      }
      // A price of nothing is a free plan, which customers ask about as a plan, not a price.
      if (!isPct && /^[£$€]?\s?0(?:\.0+)?$/.test(a[0].trim())) {
        if (!out.products.some((p) => p.name === 'a free plan')) out.products.push({ name: 'a free plan', words: 'free tier, free version', yes: true, note: '' });
      } else if (lab) addFigure(lab, value);
      from = at + a[0].length;
    }
    // Trials and other day counts that customers ask about.
    const trial = /\b(\d{1,3})[- ]day\s+free\s+trial\b|\bfree\s+(?:for\s+)?(\d{1,3})\s+days\b/i.exec(line);
    if (trial) addFigure('Free trial', `${trial[1] ?? trial[2]} days`);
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
      if (only && !SERVICE_SUBJECT.test(only[1]!) && !anyWord(out.name ? [out.name] : []).test(only[1]!) && COUNTRIES.some((c) => countryRe(c).test(only[2]!))) {
        const name = /^[A-Z][a-z]/.test(only[1]!) && !/^[A-Z][a-z]+\s+[A-Z]/.test(only[1]!) ? only[1]!.charAt(0).toLowerCase() + only[1]!.slice(1) : only[1]!;
        if (!out.products.some((p) => bareName(p.name) === bareName(name))) out.products.push({ name, words: '', yes: true, note: sentence.replace(/[.!]?$/, '.') });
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
      const covers = !/\b(?:not|isn't|is not|aren't|are not|no)\b[^.]{0,40}\b(?:protected|covered|insured)\b|\bnot\s+(?:FSCS|FDIC|SIPC)\b/i.test(line);
      out.protection.push({ scheme: s, covers, note: '' });
    }
    // Where it is and is not available, only when the page says so in as many words. Each sentence is read on its
    // own, and a "but not" part of it apart from the rest: "available in the UK and EEA but not in the US".
    // "Only for UK residents" and "not available outside the US and Canada" name where it is available, and say
    // it is not available anywhere else.
    const addMarket = (name: string, yes: boolean) => {
      if (!out.markets.some((m) => m.name === name)) out.markets.push({ name, words: '', yes, note: '' });
    };
    for (const sentence of line.split(/(?<=[.!?])\s+/)) {
      const avail = AVAIL.exec(sentence);
      if (!avail) continue;
      // "Staking is only available to UK customers" limits staking, not the brand.
      const only = ONLY_PLACE.exec(sentence);
      if (only && !SERVICE_SUBJECT.test(only[1]!)) continue;
      for (const part of sentence.split(CONTRAST)) {
        const no = DENIED.test(part);
        const outside = OUTSIDE.exec(part);
        const here = COUNTRIES.filter((c) => countryRe(c).test(part));
        if (!here.length) continue;
        if (outside && no) {
          // Places named after "outside" are served; anything before it is read as usual.
          for (const c of here) addMarket(c, countryRe(c).test(part.slice(outside.index)));
          addMarket(EVERYWHERE_ELSE, false);
        } else if (!no && ONLY.test(part)) {
          for (const c of here) addMarket(c, true);
          addMarket(EVERYWHERE_ELSE, false);
          // "Only in Great Britain" leaves Northern Ireland out, though both are in the UK.
          if (/\bGreat\s+Britain\b/i.test(part) && !/\b(?:UK|United\s+Kingdom|Northern\s+Ireland)\b/.test(part)) addMarket('Northern Ireland', false);
        } else if (!outside) for (const c of here) addMarket(c, !no);
      }
    }
    // "We do not offer an on-premise version", "we don't pay interest on balances", "there is no mobile app".
    for (const item of denied(line)) {
      if (/\bfree(?:[\s-]+[\w-]+)?\s+(?:plan|tier|version)$/i.test(item) && out.products.some((p) => p.name === 'a free plan' && !p.yes)) continue;
      if (!out.products.some((p) => bareName(p.name) === bareName(item))) out.products.push({ name: item, words: '', yes: false, note: '' });
    }
    const site = /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co\.uk|io|ai|app|co|net|org|uk|eu))\b/i.exec(line);
    if (site && !out.domain && !/@/.test(line)) out.domain = site[1]!.toLowerCase();
    if (isHeading(line)) heading = tidy(line);
    else if (!amounts.length) heading = '';
  }

  const name = brandName(text, out.domain);
  if (name) out.name = name;

  const kind = guessCategory(text, out.regulation.length > 0 || out.protection.length > 0);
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
const IS_WHAT = /^\s+(?:is\s+(?:a|an|the|invoicing|payments?|accounting|banking|online|mobile|cloud|software|only\s+available|available|authori[sz]ed|regulated|registered)\b|offers|lets|helps|provides|operates|runs|delivers)\b/;
// Words that open sentences and name things, never a brand on their own, and words built like common nouns.
const GENERIC_WORD = /^(?:Delivery|Deliveries|Shipping|Returns?|Customers?|Members?|Subscribers?|Subscriptions?|Orders?|Boxes|Recipes?|Meals?|Staking|Trading|Deposits?|Withdrawals?|Transfers?|Spending|Eligible|Every|Each|Annual|Skip|Cancel|Swap|Our|Their|Any|Some|Most|Many|All|New|Existing|Users?|Accounts?|Plans?|Fees?|Trial|Trials)$|^[A-Z][a-z]+(?:ery|tion|ment|ness|ity|ance|ence|ship|ings)$/;
const LEGAL_END = /^\s+(?:Ltd|Limited|plc|PLC|Inc\.?|LLC|LLP|GmbH)\b/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The brand's name, only when the text names it clearly: a name that matches the web address, a company name
 * such as "Pennywren Ltd", "Pennywren is a payments app", or a name used twice in a way that describes the firm
 * ("Pennywren Plus", "Pennywren lets you"). Plan names, regulators and common words are never taken.
 */
export function brandName(text: string, domain?: string): string | undefined {
  const trim = (n: string) => {
    // "Pennywren Plus" is the brand with a plan word after it, and "Tidewick Digital Ltd" a company name.
    const ws = n.split(/\s+/);
    const cut = ws.findIndex((w, i) => i > 0 && (PLAN_WORD.test(w) || /^(?:Ltd|Limited|Inc|LLC|LLP|GmbH|Plc|PLC)$/.test(w)));
    return (cut > 0 ? ws.slice(0, cut) : ws).join(' ');
  };
  // Where each sentence starts, so a common word that only ever opens a sentence ("Delivery is included") is not a name.
  const starts = new Set([0, ...[...text.matchAll(/[.!?;:]\s+|\n\s*/g)].map((m) => m.index! + m[0].length)]);
  const cands = [...text.matchAll(/(?<![\w@./-])([A-Z][a-z][\w-]*(?:\s+[A-Z][a-z][\w-]*){0,2})/g)]
    .map((m) => ({ name: trim(m[1]!), index: m.index! }))
    .filter((x) => !NOT_A_NAME.has(x.name.split(/\s+/)[0]!.toLowerCase()) && !REGULATORS.includes(x.name) && !SCHEMES.includes(x.name));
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
    const firm = LEGAL_END.test(after) || KIND_OF_FIRM.test(after) || IS_WHAT.test(after);
    e.score += 1 + (x.index === 0 ? 3 : 0) + (firm ? 2 : 0) + (/\b(?:at|with|from|by|use|using|join|choose|chose|via|through)\s+$/i.test(text.slice(Math.max(0, x.index - 12), x.index)) ? 1 : 0);
    e.firm ||= firm;
    e.mid ||= !starts.has(x.index);
    e.forms.set(x.name, (e.forms.get(x.name) ?? 0) + 1);
    if (x.index === 0 || (firm && !e.lead && !LEGAL_END.test(after))) e.lead = x.name;
    byFirst.set(first, e);
  }
  const best = [...byFirst.entries()]
    .filter(([, e]) => (e.firm || e.mid) && (e.firm || e.score >= 2) && [...e.forms.values()].reduce((a, b) => a + b, 0) >= (e.firm ? 1 : 2))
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
 * confirm". It is empty when nothing was guessed or the person had already chosen a kind. "Customers can lose
 * money" is never ticked from a guess: the person decides that.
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
    figures: figures.length ? figures : form.figures,
    products: products.length ? products : form.products,
    markets,
    regulation,
    protection,
  };
  // The kind of company is only guessed when the person has not changed it from the first choice.
  const guessed = x.category && form.category === 'software' && x.category !== 'software' ? x.category : undefined;
  if (guessed) next.category = guessed;
  return guessed ? { form: next, added, guessedCategory: guessed } : { form: next, added };
}
