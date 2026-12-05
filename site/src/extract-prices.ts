// Tiered fees, regional prices, plan cards and FAQ answers.
import { MONEY, PERCENT, FILLER, tidy, words, withUnit } from './extract-text.js';

// A tiered fee is read by its parts, in any order: words that say a sum costs nothing ("free", "no fee", "costs
// nothing"), the sum itself after "up to", "the first" or "below", and the charge past it after or before "then",
// "after that", "beyond that" or "over that". So "free up to $500 a month, then 3.1%", "no fee on the first £200
// each month, 2% after that" and "first £400 free, 1.75% above that" are each a free limit and a fee.
const FREE_SAID = new RegExp(
  String.raw`\b(?:free(?![- ](?:trial|plan|tier|version|account|forever))|fee[- ]free` +
    String.raw`|no\s+(?:extra\s+|[A-Z][\w-]*\s+)?(?:fees?|charges?|cost)|nothing` +
    String.raw`|without\s+(?:a\s+|any\s+)?(?:fee|charge)|at\s+no\s+(?:extra\s+)?(?:cost|charge))\b`,
  'i',
);
const LIMIT_LEAD = /\b(?:up\s+to|upto|(?:the\s+)?first|below|under|less\s+than)\s+$/i;
const AFTER_BEFORE = new RegExp(
  String.raw`(?:\bthen|\bthereafter|\bafter\s+(?:that|which|this)|\b(?:above|beyond|over` +
    String.raw`|past)\s+(?:that|this|which|it)|\bon\s+(?:anything|everything|amounts?)\s+(?:above|beyond` +
    String.raw`|over)(?:\s+(?:that|this|it))?)\s*,?\s*(?:(?:we|you|it|they)\s+(?:charge|pay)s?\s+` +
    String.raw`|(?:the\s+)?(?:fee|charge|cost)\s+(?:is|becomes)\s+|(?:it|there)\s+is\s+|it\s+costs\s+` +
    String.raw`|costs?\s+|(?:a|an)\s+)?(?:just\s+|only\s+)?$`,
  'i',
);
const AFTER_AFTER = new RegExp(
  String.raw`^\s*(?:(?:fee|charge)\s+)?(?:applies\s+)?` +
    String.raw`(?:after\s+(?:that|this)|thereafter|(?:above|beyond|over|past)\s+(?:that|this|it)` +
    String.raw`|on\s+(?:anything|everything|amounts?|the\s+rest)\b` +
    String.raw`(?:\s+(?:above|beyond|over)\b(?:\s+(?:that|this|it)\b)?)?)`,
  'i',
);
export const PERIOD = /\b(?:per|a|an|each|every)\s+(day|week|month|year)\b|\b(daily|weekly|monthly|yearly|annually)\b/i;
export const PERIOD_WORD: Record<string, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  yearly: 'year',
  annually: 'year',
};

/** "Withdrawals" reads "withdrawal" before "fee". */
export const singular = (s: string) => (/[a-z]{3}$/i.test(s) ? s.replace(/(?<![sui])s$/i, '') : s);

interface Tier {
  limitLabel: string;
  limit: string;
  feeLabel: string;
  fee: string;
  /** Where the two numbers sit in the line, so they are not read again as prices. */
  at: number[];
}

/** The free limit and the fee past it, from each tiered sentence in a line. */
export function tiers(line: string, heading: string): Tier[] {
  const out: Tier[] = [];
  const sums = new RegExp(`${MONEY.source}|${PERCENT.source}`, 'gi');
  let from = 0;
  const said = line.split(/(?<=[.!?])\s+/);
  for (let i = 0; i < said.length; i++) {
    const base = line.indexOf(said[i]!, from);
    from = base + said[i]!.length;
    // "Free up to $500 a month. Over that, we charge 2%." reads the charge from the next sentence.
    const next = said[i + 1];
    const sentence =
      next && /^(?:over|above|beyond|after|past|then|thereafter)\b/i.test(next)
        ? line.slice(base, line.indexOf(next, from) + next.length)
        : said[i]!;
    const free = FREE_SAID.exec(sentence);
    if (!free) continue;
    const all = [...sentence.matchAll(sums)].map((m) => ({
      text: m[0],
      at: m.index!,
      end: m.index! + m[0].length,
      money: MONEY.test(m[0]) && !PERCENT.test(m[0]),
    }));
    // The free sum: money after "up to", "the first" or "below", with "free" or "no fee" in the same part of the sentence.
    const limit = all.find((x) => {
      if (!x.money || !LIMIT_LEAD.test(sentence.slice(0, x.at))) return false;
      const part = sentence.slice(0, x.at).split(/[,;]/).pop()! + sentence.slice(x.at).split(/[,;]/)[0]!;
      return FREE_SAID.test(part);
    });
    if (!limit) continue;
    // The charge past it: a sum with "then" or "after that" before it, or "after that" or "beyond that" after it.
    const fee = all.find(
      (x) =>
        x !== limit &&
        (AFTER_BEFORE.test(sentence.slice(Math.max(limit.end, x.at - 60), x.at)) ||
          AFTER_AFTER.test(sentence.slice(x.end))),
    );
    if (!fee) continue;
    // What is free: the words before the first of the free words, the limit and the fee, such as "Cash withdrawals:".
    // Only the part of the sentence that holds the limit counts: in "Spending abroad has no fees, and cash
    // withdrawals abroad are free up to £200", the limit is on cash withdrawals.
    const cut = [...sentence.slice(0, limit.at).matchAll(/[,;]/g)].pop();
    let partStart = cut ? cut.index! + 1 : 0;
    const freeHere = new RegExp(FREE_SAID.source, 'i').exec(sentence.slice(partStart, limit.at));
    if (partStart && !freeHere) partStart = 0;
    const freeAt = freeHere ? partStart + freeHere.index : free.index;
    const leadAt = sentence
      .slice(0, limit.at)
      .search(/\b(?:up\s+to|upto|(?:for|on|of)\s+(?:the\s+)?first|the\s+first|first|below|under|less\s+than)\s+$/i);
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
      const after = tidy(sentence.slice(freeAt + (freeHere ?? free)[0].length, leadAt)).replace(
        /\s+(?:are|is|of)$/i,
        '',
      );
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
export function volumeTiers(line: string): { label: string; value: string; at: number[]; words: string }[] {
  const out: { label: string; value: string; at: number[]; words: string }[] = [];
  let base = 0;
  for (const sentence of line.split(/(?<=[.!?])\s+/)) {
    const at0 = line.indexOf(sentence, base);
    base = at0 + sentence.length;
    const rates = [...sentence.matchAll(new RegExp(PERCENT.source, 'g'))];
    if (rates.length < 2) continue;
    const banded = rates.every((r) =>
      new RegExp(
        String.raw`^\s*(?:(?:a|per)\s+(?:year|month|annum)\s+)?(?:(?:for|on)\s+(?:the\s+)?(?:(?:amounts?` +
          String.raw`|volumes?|trades?|part|portion|anything|everything|balances?` +
          String.raw`|rest)\s+)?)?(?:(?:the\s+)?first|up\s+to|to|from|above|over|below|under|between` +
          String.raw`|beyond)\s+(?:[£$€]?\s?\d|that\b|this\b)`,
        'i',
      ).test(sentence.slice(r.index! + r[0].length)),
    );
    if (!banded) continue;
    const before0 = sentence.slice(0, rates[0]!.index!);
    // "Lumivo Pay charges a tiered fee per transfer: 0.60% on the first £1,000" is the transfer fee, and
    // "Quillmere charges a custody fee of 0.40% a year on the first £50,000" the custody fee.
    const charged = new RegExp(
      String.raw`\b(?:charges?|has|uses|takes|applies)\s+(?:a\s+|an\s+)?(?:tiered\s+` +
        String.raw`|banded\s+)?((?:[a-z-]+\s+)?(?:fee|commission|charge|rate|spread)s?)(?:\s+(?:per|on` +
        String.raw`|for)\s+(?:each\s+|every\s+)?([a-z]{3,}))?(?:\s+of)?\s*:?\s*$`,
      'i',
    ).exec(before0.split(/,\s*/).pop()!);
    const lead = charged
      ? `${charged[2] ? `${singular(charged[2])} ` : ''}${charged[1]!.replace(/^(?:tiered|banded|flat)\s+/i, '')}`
      : tidy(
          before0
            .split(':')[0]!
            .replace(
              /\s+(?:depends?|var(?:y|ies)|are|is|based|tiered|set|ranges?|go(?:es)?|starts?|falls?|drops?)\b.*$/i,
              '',
            ),
        );
    if (!lead || words(lead) > 4 || !/\b(?:fees?|commission|charges?|rates?|spreads?)$/i.test(lead)) continue;
    const label = lead.replace(/^\w/, (c) => c.toUpperCase()).replace(/\b(fee|charge|rate|spread)s$/i, '$1');
    // A worked example after the bands ("so £60,000 costs £220 a year") is not part of the fee.
    const body = sentence.slice(rates[0]!.index!).split(/,?\s+(?:so|which\s+(?:is|means|comes\s+to))\b/i)[0]!;
    const value = body
      .replace(/[.;!?]+$/, '')
      .replace(/,?\s+and\s+(?=\d)/g, ', ')
      .trim();
    const all = [
      ...sentence.slice(rates[0]!.index!).matchAll(new RegExp(`${MONEY.source}|${PERCENT.source}`, 'gi')),
    ].map((m) => at0 + rates[0]!.index! + m.index!);
    // "Transfer fee" is also said "a fee on transfers" or "a fee per transfer".
    const thing = /^(\w+)\s+(fee|charge|commission)$/i.exec(label);
    const also =
      thing && charged?.[2]
        ? [
            `${thing[2]} on ${thing[1]!.toLowerCase()}s`,
            `${thing[2]} per ${thing[1]!.toLowerCase()}`,
            `${thing[2]} on each ${thing[1]!.toLowerCase()}`,
            `${thing[2]} for each ${thing[1]!.toLowerCase()}`,
          ].join(', ')
        : '';
    out.push({ label, value, at: all, words: also });
  }
  return out;
}

// "Delivery is included in the price", "Standard is free": a thing said to cost nothing, as a row of its own.
export const FREE_ROW = new RegExp(
  String.raw`^(?:(?:The|Our|Your)\s+)?([A-Za-z][\w-]*(?:\s+[a-z][\w-]*){0,3})\s+(?:is|are)\s+` +
    String.raw`(?:always\s+|also\s+)?(?:included` +
    String.raw`(?:\s+(?:in\s+(?:the|every|each|your)\s+(?:price|box|plan|subscription|order)` +
    String.raw`|at\s+no\s+(?:extra\s+)?cost|for\s+free))?|free(?:\s+of\s+charge)?)\s*[.!]?$`,
);
// Things a page calls included or free that are services, not plan names, so they are found in lower case too.
// How long a free trial lasts, said any of the usual ways. The number and its unit are captured in pairs.
export const CONTRACT_LENGTH = new RegExp(
  String.raw`\b(?:contract\s+(?:length|term|period)` +
    String.raw`|minimum\s+(?:contract\s+)?(?:term|period|contract(?:\s+length)?)|(?:contract|term)\s+lasts)\s*` +
    String.raw`(?:is|of|:|-)?\s*(\d{1,2})[\s-]*(months?|years?)\b` +
    String.raw`|\b(\d{1,2})[\s-]*(months?|years?)\s+(?:minimum\s+)?` +
    String.raw`(?:contract|minimum\s+term|fixed\s+term|term\s+contract)\b`,
  'i',
);
export const TRIAL_LENGTH = new RegExp(
  String.raw`\b(\d{1,3})[- ](day|week|month)s?\s+(?:free\s+)?trial\b` +
    String.raw`|\b(?:free\s+)?trial(?:\s+period)?(?:\s+length)?\s*(?::|=|\bis\b|\blasts\b|\bof\b|\bfor\b` +
    String.raw`|\s-\s)\s*(?:a\s+full\s+|just\s+|only\s+)?(\d{1,3})\s+(days?|weeks?|months?)\b` +
    String.raw`|\bfree\s+(?:for\s+)?(?:the\s+first\s+)?(\d{1,3})\s+(days?|weeks?|months?)\b` +
    String.raw`|\b(\d{1,3})\s+(days?|weeks?|months?)\s+free\b(?!\s+(?:delivery|shipping|returns?` +
    String.raw`|cancellation))`,
  'i',
);
// A zero price is a free plan only when it is the price of a plan or of the service itself.
export const PLAN_PRICE = new RegExp(
  String.raw`\b(?:plans?|tiers?|subscriptions?|memberships?|versions?|editions?|packages?|bundles?|price` +
    String.raw`|pricing|monthly|per\s+month|a\s+month)\b`,
  'i',
);
// Never a fee, a charge, a deposit or a delivery line: "Setup fee: £0" is a free setup, not a free plan.
export const NOT_A_PLAN_PRICE = new RegExp(
  String.raw`\b(?:fees?|charges?|deposits?|delivery|deliveries|shipping|postage|setup|set-up|installation` +
    String.raw`|activation|connection|cancellation|exit|early\s+termination|termination|admin|administration` +
    String.raw`|withdrawals?|transfers?|top-?ups?|card|replacement|late|penalty|excess|overage|commission` +
    String.raw`|minimum|balance|interest)\b`,
  'i',
);
export const SERVICE_THING =
  /^(?:delivery|shipping|postage|returns|setup|set-up|installation|onboarding|support|cancellation)$/i;

/** The money sign a page uses most, for a row of its own that costs nothing. */
export const mainSign = (text: string) =>
  ['£', '$', '€'].map((c) => [c, text.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![1] > 1
    ? ['£', '$', '€'].map((c) => [c, text.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0]
    : '';

// "Staking is only available to UK customers": a product limited to some places, not where the brand as a whole is.
export const ONLY_PLACE =
  /^([A-Z][\w-]*(?:\s+[a-z][\w-]*){0,3})\s+(?:is|are)\s+only\s+(?:available|offered|open|possible)\s+(?:to|in|for|from)\s+(.+?)[.!]?$/;
// Subjects that are the service itself, whose places are where the brand is: "Delivery is only available in the UK".
export const SERVICE_SUBJECT = new RegExp(
  String.raw`^(?:it|we|this|delivery|shipping|the\s+service|service|the\s+app|app|accounts?|membership` +
    String.raw`|sign-?ups?|registration|the\s+card|card)$`,
  'i',
);

// "Our boxes are not suitable for people with severe nut allergies": who the product is not for.
export const NOT_SUITABLE = new RegExp(
  String.raw`\b([A-Za-z][\w-]*(?:\s+[\w-]+){0,3})\s+(?:is|are)\s+not\s+(?:suitable|safe|recommended)\s+for\s+` +
    String.raw`([^.;,]+?)(?=\s+(?:because|as|since|due)\b|[.;,]|$)`,
);

/** Other ways answers name a product the page denies: "cat food" is also "a cat range", "cash pickup" is "collect cash". */
export function alsoCalled(item: string): string {
  const food = /^([a-z]+)\s+food$/i.exec(item.trim());
  if (food) return [`${food[1]} range`, `${food[1]} recipes`, `food for ${food[1]}s`].join(', ');
  if (/^cash\s+pick-?up$/i.test(item.trim()))
    return 'cash collection, collect cash, collect the money as cash, collect it as cash, pickup points, pick-up points, pick up cash';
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
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&pound;/g, '£')
      .replace(/&euro;/g, '€')
      .replace(/&#36;|&dollar;/g, '$')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'");
  }
  return t.replace(/([£$€]\s?\d{1,3}),(\d{2})(?!\d)|(\d{1,3}),(\d{2})(\s?[€£$])/g, (_m, a, b, c, d, e) =>
    a ? `${a}.${b}` : `${c}.${d}${e}`,
  );
}

// "Over $35", "orders of $25", "when you spend $50", "a minimum order of $20": the amount after is a threshold.
export const THRESHOLD_LEAD = new RegExp(
  String.raw`\b(?:over|above|under|below|more\s+than|less\s+than` +
    String.raw`|orders?\s+(?:of|over|above|from|worth|totall?ing)` +
    String.raw`|spend(?:s|ing)?(?:\s+(?:over|above|of|at\s+least|more\s+than))?|when\s+you\s+spend` +
    String.raw`|minimum\s+(?:order|spend|basket|purchase)(?:\s+(?:value\s+)?(?:of|is))?|at\s+least` +
    String.raw`|for\s+orders(?:\s+(?:of|over|above|from))?|thresholds?(?:\s+(?:of|is|at))?` +
    String.raw`|baskets?\s+(?:of|over|above))\s*:?\s*$`,
  'i',
);

// A region a price is given for: a country, a group of countries ("euro countries", "the eurozone") or a part of the world.
const REGION =
  String.raw`(?:the\s+)?(?:US|USA|UK|EU|EEA|United\s+States|United\s+Kingdom|euro\s*(?:zone|area)` +
  String.raw`|eurozone|(?:other\s+)?(?:euro|EU|EEA|European|Nordic|Asian|other)\s+(?:countries|markets` +
  String.raw`|regions)|rest\s+of\s+(?:the\s+)?(?:world|Europe)|Europe|Asia|Latin\s+America|Nordics` +
  String.raw`|Canada|Australia|New\s+Zealand|Ireland|France|Germany|Spain|Italy|Netherlands|Belgium` +
  String.raw`|Portugal|Austria|Sweden|Norway|Denmark|Finland|Poland|Switzerland|Japan|India|Singapore` +
  String.raw`|Hong\s+Kong|Mexico|Brazil|South\s+Africa|UAE)`;
const REGION_ITEMS = [
  new RegExp(
    String.raw`^(${MONEY.source})((?:\s*(?:\/\s*|(?:a|an|per)\s+)(?:month|year|mo|yr|week))?)\s+in\s+(${REGION})$`,
    'i',
  ),
  new RegExp(
    String.raw`^in\s+(${REGION})\s*:?\s*(?:it\s+is\s+|it['’]s\s+)?(${MONEY.source})((?:\s*(?:\/\s*|(?:a|an|per)\s+)(?:month|year|mo|yr|week))?)$`,
    'i',
  ),
  new RegExp(
    String.raw`^(${MONEY.source})((?:\s*(?:\/\s*|(?:a|an|per)\s+)(?:month|year|mo|yr|week))?)\s*\(\s*(${REGION})\s*\)$`,
    'i',
  ),
];

/** Prices given region by region in one sentence, as one row per plan: "$119.99 in the US, or £99.99 in the UK". */
export function regionalPrices(line: string, heading: string): { label: string; value: string; at: number[] }[] {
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
    const items = rest
      .split(/\s*[,;]\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+(?=in\s|[£$€])/)
      .map((x) => x.trim())
      .filter(Boolean);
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
export const CARD_PRICE = new RegExp(
  String.raw`^\s*(?:(?:CA|C|AU|A|US)?[£$€]\s?\d|\d+(?:[.,]\d+)?\s?(?:GBP|USD|EUR)\b|Free\b` +
    String.raw`|Contact\s+(?:sales|us)\b|Custom(?:\s+pricing)?\b|Talk\s+to\s+(?:sales|us)\b|Let's\s+talk\b` +
    String.raw`|Get\s+a\s+quote\b|Request\s+a\s+quote\b)`,
  'i',
);
// An FAQ question about whether the brand has something: "Do you offer a self-hosted version?", "Is there a mobile app?".
export const FAQ_THING = new RegExp(
  String.raw`^(?:(?:do|does)\s+(?:you|we|it|[A-Z][\w-]*)\s+(?:offer|have|provide|support|sell|include)` +
    String.raw`|(?:is|are)\s+there|can\s+I\s+(?:get|use|buy))\s+((?:a|an|any|some)\s+)?([a-z][\w\s-]{2,40}?)\?$`,
  'i',
);

// "No. Fernwick is cloud only." keeps the sentence after the Yes or No, so a note reads on its own.
export const faqNote = (answer: string) => {
  const rest = answer.replace(/^(?:yes|no)\b[.,!:;]?\s*/i, '');
  return (rest.split(/\s+/).length >= 4 ? rest : answer).replace(/^\w/, (c) => c.toUpperCase());
};
