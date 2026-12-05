// Shared patterns for reading a pasted page: sums, percents, units and tidy labels.

export const RISK_WARNING = new RegExp(
  String.raw`\b(?:you\s+(?:could|can|may|might)\s+(?:lose|get\s+back\s+less)|capital\s+(?:is\s+)?at\s+risk` +
    String.raw`|your\s+capital\s+is\s+at\s+risk|prepared\s+to\s+lose` +
    String.raw`|(?:could|can|may)\s+lose\s+(?:some\s+or\s+)?all\s+(?:of\s+)?(?:the|your)\s+money` +
    String.raw`|value\s+of\s+(?:your\s+)?investments?\s+can\s+(?:go\s+down|fall)|high[- ]risk\s+investment)\b`,
  'i',
);

// Commas only inside a number, so "Free: $0, up to 3 agents" reads $0, not "$0,".
// "24.8p per kWh" and "5c a minute" are prices in pence and cents.
export const MONEY = new RegExp(
  String.raw`(?:(?:(?<![A-Za-z])(?:CA|C|AU|A|NZ|SG|S|HK|US|MX|R)\$|[£$€¥₹])\s?\d+(?:,\d{3})*(?:\.\d+)?` +
    String.raw`(?:\s?(?:k|m|bn)\b)?|\d+(?:,\d{3})*(?:\.\d+)?\s?` +
    String.raw`(?:GBP|USD|EUR|AED|SAR|SGD|HKD|CAD|AUD|NZD|CHF|JPY|INR|ZAR|QAR)\b` +
    String.raw`|\b(?:AED|SAR|SGD|HKD|CAD|AUD|NZD|CHF|JPY|INR|ZAR|QAR)\s?\d+(?:,\d{3})*(?:\.\d+)?` +
    String.raw`|(?<![\w.£$€])\d{1,3}(?:\.\d+)?p\b(?=\s*(?:per|a|an|each|\/|for|to)\b|\s*$))`,
  'i',
);
export const PERCENT = /\d+(?:\.\d+)?\s?%/;
export const PRICE_FOR = new RegExp(
  `(${MONEY.source})\\s+(?:a|an|per)\\s+(month|year|week|day)\\s+for\\s+([a-z][a-z\\s-]{2,50}?)(?=\\s*(?:,|\\band\\b|\\bbased\\b|\\bon\\b|[.;]|$))`,
  'gi',
);
export const CHANGE_ANY = new RegExp(
  `\\b(?:rose|went(?:\\s+up|\\s+down)?|increased|fell|dropped|changed|moved|jumped|climbed|(?:was|were)\\s+(?:raised|cut|reduced|lowered|increased))\\s+from\\s+(${MONEY.source}|${PERCENT.source})\\s+to\\s+(${MONEY.source}|${PERCENT.source})`,
  'gi',
);
// What a price is counted by: "per agent per month", "a seat", "each per month". After "per", any noun counts
// ("per practitioner", "per stylist"); after "a", "an" or "each" only these words do, so "$9 a great deal" keeps no unit.
const UNIT =
  '(?:user|seat|member|person|agent|editor|employee|practitioner|clinician|provider|therapist' +
  '|stylist|teacher|student|driver|vehicle|site|store|shop|location|branch|venue|room' +
  '|licen[cs]e|host|device|contact|admin|account|month|mo|year|yr|annum|week|day|trade' +
  '|transaction|transfer|withdrawal|payment|order|message|text|reminder|sms|booking' +
  '|appointment|invoice|call|minute|hour|session|project|workspace|team)s?';
const COUNT_STOP = '(?!(?:cent|centum|the|a|an|and|or|which|with|for|of|in|on|to|plan|tier)\\b)';
const PER = new RegExp(
  `^\\s*(?:(?:(?:per\\s+(?:extra\\s+|additional\\s+)?\\d[\\d,]*\\s+(?:extra\\s+|additional\\s+)?[a-z]{3,}|per\\s+(?:cubic|square|insured|eligible|qualifying)\\s+[a-z]{3,}|per\\s+(?:active\\s+|additional\\s+|extra\\s+)?(?:${UNIT}|${COUNT_STOP}[a-z]{3,}(?<!ly))|(?:a|an|each)\\s+${UNIT})\\b\\s*|each\\b\\s*)+|(?:monthly|annually|yearly)\\b|AER\\b|APR\\b|gross\\b|p\\.a\\.)`,
  'i',
);
// "plus" joins two amounts, but "Plus costs £4.99" names the Plus plan, so only the small word is dropped.
export const FILLER = new RegExp(
  String.raw`^(?:[Ff]rom|[Jj]ust|[Oo]nly|[Ss]tarting at|[Ss]tarts at|[Nn]ow|[Ww]as|[Tt]hen|[Bb]illed|[Pp]ay` +
    String.raw`|[Ss]ave|[Gg]et|[Ff]or|[Aa]nd|[Oo]r|plus|[Ww]ith|[Ii]s|[Aa]re|[Cc]osts?|[Aa]t|[Oo]ur|[Tt]he` +
    String.raw`|[Yy]our)\b\s*`,
);
// Verbs and joining words at the end of the words before a number: "Pennywren Plus costs" is "Pennywren Plus".
export const TRAILING = new RegExp(
  String.raw`\s+(?:costs?|is|are|was|will\s+cost|at|from|for|only|just|now|of|to|starts?\s+at|starting\s+at` +
    String.raw`|priced\s+at|set\s+at|charged\s+at|comes?\s+in\s+at|pays?|earns?|gets?|get|offers?|gives?)\s*$`,
  'i',
);
// Words that make the number a limit: "Free ATM withdrawals up to £400".
export const LIMIT_WORDS =
  /\s+(?:up\s+to|upto|max(?:imum)?(?:\s+of)?|limit(?:ed)?\s+(?:of|to|at)|capped\s+at|no\s+more\s+than)\s*$/i;
// Words that make the number an earlier value of the one before it: "(was £3.99)", "previously £300".
export const LAUNCH_AT =
  /\b(?:launched|introduced|started|debuted|went\s+live|came\s+out|first\s+(?:sold|offered))\b[^.!?]{0,40}?\bat\s*$/i;
export const LATER_CHANGE = new RegExp(
  String.raw`\b(?:rose|went\s+up|increased|has\s+(?:since\s+)?` +
    String.raw`(?:risen|gone\s+up|increased|changed|dropped|fallen)|changed` +
    String.raw`|was\s+(?:raised|cut|lowered|increased)|dropped|fell|came\s+down)\b`,
  'i',
);
export const PREVIOUS = new RegExp(
  String.raw`(?:\bwas|\bwere|\bused\s+to\s+(?:be|charge|cost)|\bpreviously|\bformerly|\boriginally` +
    String.raw`|\b(?:up|down|reduced|increased|raised|lowered|dropped|changed|rising|falling|cut)\s+` +
    String.raw`(?:it\s+|them\s+)?from)\s*:?\s*$`,
  'i',
);
// "$9 until August 2026", "4.4% AER before 2 September 2026": a value with the date it stopped applying.
export const UNTIL_DATE = new RegExp(
  String.raw`^\s*(?:[\w%/.]+\s+){0,4}?(?:before|until|till|prior\s+to)\s+` +
    String.raw`(?:(?:the\s+)?\d{1,2}(?:st|nd|rd|th)?\s+)?` +
    String.raw`(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4}\b|last\s+(?:year|month))`,
  'i',
);
// A plan named as the subject of its sentence, before its price: "Classic serves two people ... for £38".
export const SUBJECT_PLAN = new RegExp(
  String.raw`^\s*(?:The\s+)?([A-Z][a-z][\w-]*)` +
    String.raw`(?:\s+(?:plan|box|tier|account|subscription|bundle|package))?\s+` +
    String.raw`(?:serves|costs?|is|comes|feeds|covers|includes|gives|gets|starts|runs|sets)\b[^.;:]*$`,
);
const UNIT_WORDS: Record<string, string> = { mo: 'month', yr: 'year', annum: 'year' };

// Dashes and stray punctuation around a label are layout, not part of the name: "Solo \u2014 $12" is the Solo price.
export const tidy = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\s+[-\u2012-\u2015]+\s+/g, ' ')
    .replace(/[\s:\-\u2012-\u2015|•*#>.,;!?(\[]+$/, '')
    .replace(/^[\s:\-\u2012-\u2015|•*#>.,;!?)\]]+/, '')
    .trim();
export const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** "£15 / user / mo" reads as "£15 per user per month". */
export function withUnit(given: string, after: string): string {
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
