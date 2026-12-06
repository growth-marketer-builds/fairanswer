// Reading a number in an answer: whose it is, what unit it is in, and whether it matches.
import { type Figure } from '../types.js';
import { labelWords, placesIn } from '../variants.js';
import {
  amounts,
  anyWord,
  escapeRe,
  inDays,
  NUMBER_WORDS_RE,
  numberFromWords,
  type Amount,
  type Span,
} from '../text.js';
import { type Ctx } from './context.js';
import { figurePeriod, periodStem } from './figure-places.js';

// Words that only say what kind of number a figure is, or that open a sentence, so a label made of them names no
// particular figure: "Price", "Monthly price", "Discount", "Otherwise price".
export const VAGUE_WORDS = new RegExp(
  String.raw`^(?:prices?|pricing|fees?|costs?|charges?|rates?|discounts?|amounts?|totals?|plans?|monthly` +
    String.raw`|annual|annually|yearly|month|year|weekly|daily|extra|additional|overage|standard|base|regular` +
    String.raw`|usual|normal|full|list|current|new|old|starting|from|per|a|an|the|our|your|its|their|this|that` +
    String.raw`|it|is|are|otherwise|however|then|also|else|instead|meanwhile|additionally|after|before|just` +
    String.raw`|only|now|each|every|any|all|so|and|or|but|if|when|while|of|for|on|in|at|to|with|by|up)$`,
  'i',
);
export const VAGUE_FIRST = new RegExp(
  String.raw`^(?:otherwise|however|then|also|else|instead|meanwhile|additionally|after|before|from|just|only` +
    String.raw`|now|each|every|our|your|its|their|this|that|it|if|when|while|so|and|or|but|per|of|for|on|in|at` +
    String.raw`|to|with|by)$`,
  'i',
);

/** A label that names no particular figure, such as "Price", "Discount" or "Otherwise price". */
export function vagueLabel(label: string): boolean {
  const words = label
    .trim()
    .split(/[^A-Za-z0-9£$€%-]+/)
    .filter(Boolean);
  return !words.length || VAGUE_FIRST.test(words[0]!) || words.every((w) => VAGUE_WORDS.test(w));
}

/** Why a finding about a figure rests on a loose read of the facts, or nothing. */
export function figureShaky(fig: Figure, exactOld = false): string | undefined {
  if (fig.guessed)
    return 'This figure was named from the layout of your page, not its words, so the number may be about something else.';
  if (!exactOld && vagueLabel(fig.label))
    return `"${fig.label}" names no particular figure, so the number may be about something else.`;
  return undefined;
}

/**
 * Where a figure's own words sit in a text, leaving out a plan named only to say who has something: in "an
 * overdraft of up to £500 on Plus and Premium accounts", Premium says which accounts have the overdraft, and the
 * £500 is not the Premium price.
 */
/**
 * Whether a table row or column names this fee by what it is for, and not only by "fee" or by a plan's name: "Fee-Free
 * FX Metal" is about exchange, never about the Metal transfer fee.
 */
export function namesFee(fig: Figure, col: string): boolean {
  const own = [...(fig.scope ?? []), ...(fig.plans ?? [])].map((w) => w.toLowerCase());
  return ownHits(fig, col).some(
    (x) => !/^(?:fees?|charges?|commissions?)$/i.test(x[0]) && !own.includes(x[0].toLowerCase()),
  );
}

export function ownHits(fig: Figure, text: string): RegExpExecArray[] {
  return [...text.matchAll(new RegExp(ownRe(fig).source, 'g'))].filter(
    (m) => !(fig.plans?.includes(m[0]) && planQualifier(text, m.index!, m[0].length)),
  );
}

// "on Plus and Premium accounts", "with the Pro and Team plans", "for Plus customers": plans named as the holders of something.
export const PLAN_HOLDERS = new RegExp(
  String.raw`^(?:\s*(?:,|and|or|&)\s*(?:the\s+)?[A-Z][\w-]*)*\s+` +
    String.raw`(?:plans|accounts?|tiers|subscriptions|members|customers|users|subscribers|cardholders` +
    String.raw`|holders)\b`,
);
export function planQualifier(text: string, at: number, len: number): boolean {
  const before = text.slice(0, at);
  const after = text.slice(at + len);
  const lead =
    /\b(?:on|with|in|across|to|for|of)\s+(?:the\s+|both\s+|all\s+|its\s+|their\s+|your\s+)?(?:[A-Z][\w-]*\s*(?:,|and|or|&)\s*)*$/.test(
      before,
    );
  if (!lead || !PLAN_HOLDERS.test(after)) return false;
  // "$12 per month for the Solo plan" prices the plan: one plan, after "for", with no other plan named.
  return (
    !/\bfor\s+(?:the\s+)?$/.test(before) ||
    /^\s*(?:,|and|or|&)/.test(after) ||
    /^\s+(?:members|customers|users|subscribers|holders|cardholders)\b/.test(after)
  );
}

/** The currency of an amount as written, or nothing for a bare number. */
export function currencyOf(raw: string): string {
  // C$, A$, NZ$, S$ and HK$ are their own currencies, never the US dollar.
  const local = /(?<![A-Za-z])(CA|C|AU|A|NZ|SG|S|HK|MX|R)\$/.exec(raw);
  const SAME: Record<string, string> = { CA: 'C', AU: 'A', SG: 'S' };
  if (local) return `${SAME[local[1]!] ?? local[1]}$`;
  if (/¥/.test(raw)) return '¥';
  if (/₹/.test(raw)) return '₹';
  return /£|\bpounds?\b|\bquid\b|\bpence\b/i.test(raw)
    ? '£'
    : /€|\beuros?\b/i.test(raw)
      ? '€'
      : /\$|\bdollars?\b|\bbucks\b|\bcents?\b/i.test(raw)
        ? '$'
        : '';
}

// The thing an amount is said to be: "an overdraft of up to £500", "a £500 overdraft". Common price words name no
// thing of their own.
export const OWNER_BEFORE = new RegExp(
  String.raw`\b(?:an?|the|your|its|their)\s+(?:[a-z-]+\s+){0,2}?([a-z][a-z-]{2,})\s+` +
    String.raw`(?:(?:of|worth)\s+(?:up\s+to\s+|over\s+|under\s+|about\s+|around\s+|roughly\s+|at\s+least\s+` +
    String.raw`|as\s+much\s+as\s+)?|up\s+to\s+|limit\s+of\s+|capped\s+at\s+)$`,
  'i',
);
export const OWNER_AFTER = new RegExp(
  String.raw`^\s+(overdrafts?|loans?|credit|bonus(?:es)?|cashback|rewards?|refunds?|deposits?|withdrawals?` +
    String.raw`|purchases?|orders?|transfers?|invoices?|balances?)\b`,
  'i',
);
export const GENERIC_OWNER = new RegExp(
  String.raw`^(?:prices?|pricing|costs?|fees?|charges?|rates?|interest|aer|apy|apr|yields?|returns?|amounts?` +
    String.raw`|totals?|sums?|subscriptions?|plans?|tiers?|cut|commission|figure|value|maximum|minimum|average` +
    String.raw`|discount|savings?|price-tag|tag|one|that|this|it|each|every|any|all|those|these|just|only|first` +
    String.raw`|then|and|or|covers?|allows?|includes?|supports?|has|have|gives?|offers?|lets?|holds?|takes?` +
    String.raw`|goes|runs|works|is|are)$`,
  'i',
);

// "A flat 1% on every trade", "regardless of how much you trade", "the fee does not drop with volume".
export const FLAT_CLAIM = new RegExp(
  String.raw`\b(?:(?:stays?|remains?|is|are)\s+the\s+same\s+` +
    String.raw`(?:however|no\s+matter|whatever|regardless|at\s+any|for\s+(?:every|all|any))` +
    String.raw`|however\s+much\s+you\s+(?:trade|spend|buy|sell)` +
    String.raw`|no\s+matter\s+how\s+much\s+you\s+(?:trade|spend|buy|sell)|a\s+flat|flat[- ]rate` +
    String.raw`|fixed\s+(?:fee|rate|percentage)` +
    String.raw`|regardless\s+of\s+(?:how\s+much|volume|size|the\s+(?:amount|size))` +
    String.raw`|whatever\s+(?:you\s+trade|the\s+amount|your\s+volume)` +
    String.raw`|(?:does|do|will)\s*(?:not|n['’]t)\s+` +
    String.raw`(?:drop|fall|change|go\s+down|decrease|reduce|get\s+(?:cheaper|lower)|vary)\s+` +
    String.raw`(?:with|as|by|for)\s+(?:volume|you\s+trade|bigger|larger|higher)` +
    String.raw`|no\s+(?:volume\s+)?discounts?\s+for\s+(?:volume|bigger|larger|active|higher)` +
    String.raw`|same\s+(?:fee|rate|percentage)\s+(?:for|on)\s+(?:every|all|any)|same\s+at\s+any\s+volume)\b`,
  'i',
);

/** A fee the brand gives in bands by amount: two or more rates in its value, with the sums they apply to. */
export function tieredByVolume(fig: Figure): boolean {
  const xs = amounts(fig.value);
  return xs.filter((x) => x.unit === 'percent').length >= 2 && xs.some((x) => x.unit === 'money');
}

// A rate said to be fixed: "guaranteed to pay 3.8%", "a fixed 3.8%", "locked in", "won't change".
export const FIXED_CLAIM = new RegExp(
  String.raw`\bguaranteed\b|\bfixed\b(?![\s-]+term)|\blocked(?:\s+in)?\b|\bset\s+in\s+stone\b` +
    String.raw`|(?:\bwon['’]t|\bwill\s+not|\bcannot|\bcan['’]t)\s+(?:change|drop|fall|go\s+down)\b`,
  'i',
);

// "Plans start at", "from just", "as little as", "the cheapest plan": the lowest price the brand charges.
export const START_PRICE = new RegExp(
  String.raw`\b(?:start(?:s|ing)?\s+(?:at|from)` +
    String.raw`|from\s+(?:just\s+|only\s+)?(?:around\s+|about\s+)?(?=[£$€\d]|[a-z]+\s+(?:pounds|dollars|euros))` +
    String.raw`|as\s+little\s+as|cheapest|lowest|entry[- ]level|least\s+expensive)\b`,
  'i',
);

/** The brand's lowest plan price above nothing, the one a starting price is compared with. */
export function lowestPlanPrice(ctx: Ctx): Figure | undefined {
  return [...planPrices(ctx)].sort((a, b) => amounts(a.value)[0]!.value - amounts(b.value)[0]!.value)[0];
}

/** The brand's prices above nothing, such as plan prices: not fees, limits or rates. */
export function planPrices(ctx: Ctx): Figure[] {
  return ctx.facts.figures.filter(
    (g) =>
      !g.needs?.length &&
      /\b(?:price|pricing|cost|subscription)$/i.test(g.label) &&
      amounts(g.value)[0]?.unit === 'money' &&
      amounts(g.value)[0]!.value > 0 &&
      !LIMIT_LABEL.test(g.label),
  );
}

// Who pays or gets an amount, when it is a group of its own: "makers pay 0.10%", "startups get 20% off". Words for
// customers in general name no group.
export const ROLE_BEFORE = new RegExp(
  String.raw`(?<![\w'’])([A-Za-z][a-z-]{2,}?)s\s+(?:pay|get|receive|earn|save|are\s+charged|are\s+billed)\s+` +
    String.raw`(?:(?:a|an|just|only|about|around|roughly|up\s+to|a\s+flat|flat)\s+)*$`,
);
// The same verb left out for a second group: "makers pay 0.10% and takers 0.20%".
export const ROLE_LIST = new RegExp(
  String.raw`(?:\band|\bwhile|\bwhereas|\bbut|,|;)\s+(?:the\s+)?([A-Za-z][a-z-]{2,}?)s\s+` +
    String.raw`(?:(?:a|an|just|only|about|around|roughly|a\s+flat|flat)\s+)*$`,
);
export const ROLE_SAID =
  /(?<![\w'’])([A-Za-z][a-z-]{2,}?)s\s+(?:pay|get|receive|earn|save|are\s+charged|are\s+billed)\b/g;
export const ANYONE = new RegExp(
  String.raw`^(?:you|we|they|i|customer|user|client|people|everyone|anyone|member|subscriber|buyer|trader` +
    String.raw`|merchant|seller|business|businesse|compan|companie|team|individual|account|holder|who|which` +
    String.raw`|that|also|still|now|then|will|would|can|could|only|just|typically|usually|generally|normally)$`,
  'i',
);
// Words that name a charge or a period, never a group: "fees 0.20%", "plans $12".
export const NOT_A_ROLE = new RegExp(
  String.raw`^(?:fee|cost|charge|price|rate|plan|tier|month|year|week|day|user|seat|order|transfer|trade` +
    String.raw`|payment|withdrawal|deposit|saving|account|card|unit|item|it|thi|that|value|figure|amount|total` +
    String.raw`|limit|share|stock|fund|bond|ETF|loan|return|interest|yield)$`,
  'i',
);
// What an amount is, said right after it: "0.5% fee", "20% off", "a 3% cashback".
export const NOUN_AFTER = new RegExp(
  String.raw`^\s*(?:[a-z-]+\s+)?(fee|discount|off|rate|commission|interest|cashback|charge|markup|spread|apr` +
    String.raw`|aer|apy|yield|return|bonus|rebate|surcharge)s?\b(?![\s-]+(?:year|allowance|band|free|relief))`,
  'i',
);
// What an amount is, said right before it: "a discount of 25%", "the bonus is 20%", "cashback: 3%".
export const NOUN_BEFORE = new RegExp(
  String.raw`\b(fee|discount|rate|commission|cashback|charge|markup|spread|apr|aer|apy|yield|return|bonus` +
    String.raw`|rebate|surcharge)s?\s*(?:of|is|are|was|were|:|at|=)\s*` +
    String.raw`(?:just\s+|only\s+|about\s+|around\s+|roughly\s+|up\s+to\s+)?$`,
  'i',
);
// A figure whose label says it is a price or a charge.
export const CHARGE_LABEL = /\b(?:price|pricing|cost|fee|charge|commission|subscription|rate)s?\b/i;
// "Over $35", "orders of $25", "when you spend $50", "a minimum order of $20": a threshold, not a price.
export const THRESHOLD_BEFORE = new RegExp(
  String.raw`\b(?:over|above|under|below|more\s+than|less\s+than` +
    String.raw`|orders?\s+(?:of|over|above|from|worth|totall?ing)` +
    String.raw`|spend(?:s|ing)?(?:\s+(?:over|above|of|at\s+least|more\s+than))?|when\s+you\s+spend` +
    String.raw`|minimum\s+(?:order|spend|basket|purchase)(?:\s+(?:value\s+)?(?:of|is))?|up\s+to|at\s+least` +
    String.raw`|for\s+orders(?:\s+(?:of|over|above|from))?|thresholds?(?:\s+(?:of|is|at))?` +
    String.raw`|baskets?\s+(?:of|over|above)|purchases?\s+(?:of|over|above))\s*:?\s*(?:just\s+|only\s+)?$`,
  'i',
);
// "Plus costs under $10": a price said with a bound is still a price.
export const PRICE_GOVERNS = new RegExp(
  String.raw`\b(?:costs?|costing|priced\s+at|is|are|was|were|pay|pays|charges?|runs?|sets?\s+you\s+back)\s+` +
    String.raw`(?:you\s+)?(?:just\s+|slightly\s+|a\s+(?:little|bit|touch)\s+|well\s+|a\s+lot\s+)?` +
    String.raw`(?:over|above|under|below|more\s+than|less\s+than|up\s+to|at\s+least)\s*$`,
  'i',
);
// A label for a number that is itself a bound or an amount, which a threshold may be compared with.
export const THRESHOLD_OK = new RegExp(
  String.raw`\b(?:limit|allowance|cap|max(?:imum)?|min(?:imum)?|threshold|balance|deposit|amount|loans?` +
    String.raw`|borrow\w*|overdraft|cover|payout|orders?|spend|basket|excess|range|withdrawals?)\b`,
  'i',
);

/** The group an amount is for, in its clause or, when the verb is left out ("and takers 0.20%"), in its sentence. */
export function roleOf(text: string, a: Amount, sentence?: string, at?: number): string | undefined {
  const here = ROLE_BEFORE.exec(text.slice(0, a.index))?.[1];
  if (here || sentence === undefined || at === undefined) return here;
  const lead = sentence.slice(0, at);
  const full = ROLE_BEFORE.exec(lead)?.[1];
  if (full) return full;
  const listed = ROLE_LIST.exec(lead);
  if (!listed || NOT_A_ROLE.test(listed[1]!)) return undefined;
  // Only when a group was named with its verb earlier in the sentence: "makers pay 0.10% and takers 0.20%".
  const said = [...lead.slice(0, listed.index).matchAll(ROLE_SAID)].some((m) => !ANYONE.test(m[1]!));
  return said ? listed[1] : undefined;
}

/**
 * Whether an amount belongs to another kind of figure than this one: the group that pays it ("makers pay 0.10%") or
 * the noun next to it ("a 20% discount", "a discount of 20%") is not in the figure's label or words. Labels must
 * share the head noun with the words next to the number.
 */
export function otherOwner(fig: Figure, text: string, a: Amount, sentence?: string, at?: number): boolean {
  const own = new Set(
    `${fig.label} ${fig.terms.join(' ')}`
      .toLowerCase()
      .split(/[^a-z-]+/)
      .filter(Boolean)
      .flatMap((w) => [w, w.replace(/(?:es|s)$/, '')]),
  );
  const role = roleOf(text, a, sentence, at)?.toLowerCase();
  if (role && !ANYONE.test(role) && !own.has(role) && !own.has(role.replace(/(?:es|s)$/, ''))) return true;
  const noun = (NOUN_AFTER.exec(text.slice(a.index + a.raw.length)) ??
    NOUN_BEFORE.exec(text.slice(0, a.index)))?.[1]?.toLowerCase();
  if (!noun) return false;
  const head = noun === 'off' ? 'discount' : noun;
  // A "rate" and "interest" are one thing, as are a "fee" and a "charge".
  const kin: Record<string, string[]> = {
    rate: ['interest', 'aer', 'apy', 'apr', 'yield'],
    interest: ['rate', 'aer', 'apy'],
    fee: ['charge', 'commission', 'cost', 'price', 'surcharge', 'markup', 'spread'],
    markup: ['fee', 'spread'],
    spread: ['fee', 'markup'],
    charge: ['fee', 'cost', 'price'],
    commission: ['fee'],
    discount: ['off', 'saving', 'savings'],
    aer: ['rate', 'interest'],
    apy: ['rate', 'interest'],
    apr: ['rate', 'interest'],
    return: ['yield', 'growth'],
    yield: ['rate', 'return', 'aer', 'apy'],
    cashback: ['reward', 'rewards'],
    bonus: ['reward', 'rewards'],
    rebate: ['refund', 'cashback'],
    surcharge: ['fee', 'charge'],
  };
  return !own.has(head) && !(kin[head] ?? []).some((k) => own.has(k));
}

/** Whether an amount is said to be some other thing than this figure, as the £500 in "an overdraft of up to £500". */
export function ownedElsewhere(fig: Figure, text: string, a: Amount): boolean {
  const before = OWNER_BEFORE.exec(text.slice(0, a.index));
  const owner = (before?.[1] ?? OWNER_AFTER.exec(text.slice(a.index + a.raw.length))?.[1] ?? '').toLowerCase();
  if (!owner || GENERIC_OWNER.test(owner)) return false;
  const stem = (w: string) => w.toLowerCase().replace(/(?:es|s)$/, '');
  const mine = new Set(
    `${fig.label} ${fig.terms.join(' ')}`
      .toLowerCase()
      .split(/[^a-z-]+/)
      .filter((w) => w.length >= 3)
      .map(stem),
  );
  return !mine.has(stem(owner));
}

// A sum worked through for the customer: "taking out £300 in one month would mean a £2 charge", "so on £1,000 you
// would pay £5". The amounts are the customer's, not the brand's published figures.
export const WORKED_WORDS =
  /\b(?:would|for\s+example|for\s+instance|e\.g\.|say\s+you|so\s+if|imagine|suppose|that\s+means|which\s+means|works?\s+out)\b/i;
export const CUSTOMER_SUM = new RegExp(
  String.raw`(?:\b(?:tak(?:e|es|ing)\s+out|withdraw(?:s|ing)?|spend(?:s|ing)?|send(?:s|ing)?` +
    String.raw`|deposit(?:s|ing)?|transfer(?:s|ring)?|pay(?:s|ing)?\s+in|invest(?:s|ing)?` +
    String.raw`|top(?:s|ping)?\s+up(?:\s+with)?|put(?:s|ting)?\s+in|mov(?:e|es|ing)|on)\s+` +
    String.raw`(?:the\s+|a\s+|an\s+)?)$`,
  'i',
);
export function worked(sentence: string): boolean {
  return (
    WORKED_WORDS.test(sentence) &&
    amounts(sentence).some((x) => x.unit === 'money' && CUSTOMER_SUM.test(sentence.slice(0, x.index)))
  );
}

export const ownCache = new WeakMap<Figure, RegExp>();
/** A figure's own words, and its plan names with their capital: "Studio comes in at $39" names the Studio price. */
export function ownRe(fig: Figure): RegExp {
  let re = ownCache.get(fig);
  if (!re) {
    // A plan or product the number belongs to names it ("Data retention on Growth"); a place does not ("In the US").
    const named = (fig.scope ?? []).filter((w) => !placesIn(w).length);
    // An uptime promise is named by its head noun, whatever percentage comes with it: "a 99.5% uptime SLA".
    const head = /\buptime\b/i.test(fig.label) ? [anyWord(['uptime', 'SLA', 'service level agreement']).source] : [];
    // "£4 fixed + 0.33%": the first word of a fee's name, right after an amount, names that fee.
    const lead = /^([A-Za-z]{4,})\s+(?:[a-z]+\s+)?(?:fee|charge|commission)$/i.exec(fig.label.trim())?.[1];
    if (lead && !/^(?:annual|monthly|yearly|total|standard)$/i.test(lead))
      head.push(String.raw`(?<=\d%?\s?)${lead.toLowerCase()}(?![A-Za-z])`);
    re = new RegExp(
      [
        // "Custom orders" names the "custom order" fee: a fact's words match their plural too.
        anyWord(fig.terms.flatMap((t) => (/[a-rt-z]$/i.test(t) && /\s/.test(t) ? [t, `${t}s`] : [t]))).source,
        ...head,
        ...(fig.plans?.length ? [planSource(fig.plans)] : []),
        ...(named.length ? [scopeSource(named)] : []),
      ].join('|'),
    );
    ownCache.set(fig, re);
  }
  return re;
}

/** The names a scoped figure belongs to: a one-word plan name keeps its capital, a longer name is matched in any case. */
export function scopeSource(scope: string[]): string {
  const one = scope.filter((w) => /^[A-Z][a-z]+\+?$/.test(w.trim()));
  const many = scope.filter((w) => w.trim() && !one.includes(w));
  return [...(one.length ? [planSource(one)] : []), ...(many.length ? [anyWord(many).source] : [])].join('|');
}
/** The plan names a figure belongs to, which keep their capital mid-sentence: "the Team user limit". */
export function planWords(fig: Figure): string[] {
  return [...(fig.plans ?? []), ...(fig.scope ?? [])].filter((w) => /^[A-Z][a-z][\w-]*\+?$/.test(w.trim()));
}

// "On every plan", "all tiers": a claim for every plan is a claim for each one, the scoped plan included.
export const EVERY_PLAN = new RegExp(
  String.raw`\b(?:on|for|with|in|across)\s+(?:every|all|each|any)\s+(?:of\s+(?:our|the|its|their)\s+)?` +
    String.raw`(?:plans?|tiers?|packages?)\b|\b(?:every|all)\s+(?:paid\s+)?(?:plans?|tiers?)\s+` +
    String.raw`(?:get|gets|include|includes|come|comes|have|has)\b`,
  'i',
);
export function scopeRe(fig: Figure): RegExp {
  const src = scopeSource(fig.scope ?? []);
  return new RegExp(
    fig.plans?.length || (fig.scope ?? []).some((w) => /^[A-Z][a-z]+\+?$/.test(w.trim()))
      ? `${src}|${EVERY_PLAN.source}`
      : src,
  );
}

/**
 * Whether an amount at a position in a sentence belongs to a scoped figure: the plan, product or place named
 * nearest before it (or, when none is named before it, nearest after it) is one of the figure's own.
 */
export function inScope(ctx: Ctx, fig: Figure, sentence: string, at: number, from?: number): boolean {
  if (!fig.scope?.length) return true;
  const any = new RegExp(
    ctx.facts.figures
      .filter((g) => g.scope?.length)
      .map((g) => scopeSource(g.scope!))
      .join('|'),
    'g',
  );
  // "It includes everything in Standard plus ... the lowest FX fee at 0.39%": a plan named as the starting point of
  // another is not the one the number belongs to.
  const hits = [...sentence.matchAll(any)].filter(
    (m) =>
      !/\b(?:everything|all|anything)\s+(?:in|on|from|of)\s+(?:the\s+)?$|\b(?:than|versus|vs\.?|compared\s+(?:with|to))\s+(?:the\s+)?$/i.test(
        sentence.slice(0, m.index!),
      ),
  );
  if (!hits.length && EVERY_PLAN.test(sentence) && fig.scope.some((w) => /^[A-Z][a-z]+\+?$/.test(w.trim())))
    return true;
  const near = hits.filter((m) => m.index! < at).pop() ?? hits.find((m) => m.index! >= at);
  if (!near && from !== undefined) {
    const head = sectionPlan(ctx.answer.text, from, any);
    return !!head && fig.scope.some((w) => w.toLowerCase() === head.toLowerCase());
  }
  return !!near && fig.scope.some((w) => w.toLowerCase() === near[0].toLowerCase());
}

/**
 * "Metal \u2013 £16.99/month" on a line of its own, then "5GB monthly global eSIM data" below it: a short line that starts
 * with a plan's name heads the lines under it, until another heading. A numbered or question heading ends the section.
 */
export function headedBy(ctx: Ctx, fig: Figure, from: number): boolean {
  if (!fig.scope?.length) return false;
  const any = new RegExp(
    ctx.facts.figures
      .filter((g) => g.scope?.length)
      .map((g) => scopeSource(g.scope!))
      .join('|'),
  );
  const head = sectionPlan(ctx.answer.text, from, any);
  return !!head && fig.scope.some((w) => w.toLowerCase() === head.toLowerCase());
}

function sectionPlan(text: string, from: number, plans: RegExp): string | undefined {
  const lines = text.slice(0, from).split('\n');
  lines.pop();
  for (let i = lines.length - 1, seen = 0; i >= 0 && seen < 15; i--, seen++) {
    const line = lines[i]!.replace(/^[\s#*>-]+|\*+/g, '').trim();
    if (!line) continue;
    const short = line.split(/\s+/).length <= 8;
    // "1. Pallowe Pro \u2013 £13/month": a numbered heading may put the brand's name before the plan.
    const bare = line.replace(/^\d+[.)]\s+/, '');
    const m = new RegExp(plans.source).exec(bare);
    if (short && m && (m.index === 0 || (bare !== line && /^[A-Z][\w-]*\s+$/.test(bare.slice(0, m.index)))))
      return m[0];
    // "Includes everything in Pro, plus:" opens a list inside the plan's section; it is not a new heading.
    if (
      short &&
      (/^\d+[.)]\s/.test(line) || (/[?:]$/.test(line) && !/^(?:includes?|everything|all\s+of)\b/i.test(line)))
    )
      return undefined;
  }
  return undefined;
}

/** Plan names with their capital, not followed by a comma or colon, as a pattern source. */
export function planSource(plans: string[]): string {
  // "Plus, there is a fee" and "Plus: see below" are not the Plus price, but "**Clinic:** $45" is.
  // "For Group, it is $150" names the plan before its comma.
  const names = plans.map(escapeRe).join('|');
  return `(?<=\\b(?:[Ff]or|[Oo]n|[Ww]ith|[Uu]nder|[Ii]n)\\s+(?:the\\s+)?)(?:${names})(?![A-Za-z0-9+])|(?<![A-Za-z0-9])(?:${names})(?![A-Za-z0-9+])(?!\\s*,)(?!\\s*:(?!\\**\\s*[£$€\\d]))`;
}

/** The earliest match of any of the patterns. */
export function firstOf(res: RegExp[], text: string): RegExpExecArray | null {
  return (
    res
      .map((r) => r.exec(text))
      .filter((m): m is RegExpExecArray => !!m)
      .sort((a, b) => a.index - b.index)[0] ?? null
  );
}

/** Whether an amount in an answer is the same kind of number as the brand's: a price said as "39 a month" is money. */
export function sameKind(a: Amount, want: Amount, all: Amount[]): boolean {
  if (want.time) return !!a.time;
  // "6 months" is a length of time, never a count such as "500,000 events".
  if (a.time && want.unit === 'number') return false;
  if (a.unit === want.unit) return true;
  return want.unit === 'money' && a.unit === 'number' && !!a.rate && !all.some((x) => x.unit === 'money');
}

/** Two amounts are the same after lengths of time are put in days: "two weeks" is "14 days", not "30 days". */
export function same(a: Amount, b: Amount): boolean {
  // A sum of money is never the same as a count or a share with the same digits: "$5" is not "5 people".
  if (a.unit !== b.unit && (a.unit === 'money' || b.unit === 'money')) return false;
  const v = (x: Amount) => (x.time && a.time && b.time ? inDays(x.value, x.time) : x.value);
  return Math.abs(v(a) - v(b)) < 1e-9;
}

// How answers hedge a price: "around $40", "roughly", "ballpark", "$40 or so", "a little under $40", "over $30".
// Each kind of hedge says how far the published figure may sit from the number said.
export const ABOUT_BEFORE = new RegExp(
  String.raw`(?:\b(?:about|around|roughly|approximately|approx\.?|circa|ca\.|some` +
    String.raw`|somewhere\s+(?:around|near|about)` +
    String.raw`|(?:somewhere\s+)?in\s+the\s+(?:region|ballpark|neighbou?rhood|vicinity|range)\s+of` +
    String.raw`|(?:a\s+)?ballpark(?:\s+(?:of|figure\s+of))?|something\s+like|close\s+to|give\s+or\s+take` +
    String.raw`|an\s+estimated|estimated\s+at|on\s+the\s+order\s+of|more\s+or\s+less)|~)\s*$`,
  'i',
);
export const ABOUT_AFTER =
  /^(?:-?ish\b|\s*(?:or\s+so|or\s+thereabouts|give\s+or\s+take|ballpark|roughly|approx(?:imately)?)\b)/i;
export const JUST_UNDER = new RegExp(
  String.raw`\b(?:(?:a\s+)?(?:little|bit|touch|tad|hair)\s+(?:under|below|less\s+than|short\s+of)` +
    String.raw`|just\s+(?:under|below|shy\s+of|short\s+of|less\s+than)|slightly\s+(?:under|below|less\s+than)` +
    String.raw`|not\s+quite|nearly|almost|shy\s+of)\s*$`,
  'i',
);
export const JUST_OVER = new RegExp(
  String.raw`\b(?:(?:a\s+)?(?:little|bit|touch|tad|hair)\s+(?:over|above|more\s+than)` +
    String.raw`|just\s+(?:over|above|north\s+of|more\s+than)|slightly\s+(?:over|above|more\s+than))\s*$`,
  'i',
);
export const UNDER = /\b(?:under|below|less\s+than|no\s+more\s+than|at\s+most|not\s+more\s+than)\s*$/i;
export const OVER = /\b(?:over|above|more\s+than|at\s+least|upwards\s+of|north\s+of)\s*$/i;
// Labels for limits and thresholds, where "up to" or "under" is the figure itself, not a hedge.
export const LIMIT_LABEL = /\b(?:limit|allowance|cap|max(?:imum)?|min(?:imum)?|threshold|balance|deposit)\b/i;

/** The words that hedge a number in an answer, such as "around" or "a little under", or nothing. */
export function hedgeOf(text: string, a: Amount): string {
  const before = text.slice(0, a.index);
  const after = text.slice(a.index + a.raw.length);
  for (const re of [JUST_UNDER, JUST_OVER, ABOUT_BEFORE, UNDER, OVER]) {
    const m = re.exec(before);
    if (m) return m[0].trim();
  }
  return ABOUT_AFTER.exec(after) ? 'about' : '';
}

/** The other end of a range such as "$29 to $49", "$35-$45" or "between $29 and $49", or nothing. */
export function rangeEnd(text: string, a: Amount, all: Amount[]): Amount | undefined {
  const i = all.indexOf(a);
  const joined = (x: Amount, y: Amount) => {
    const gap = text.slice(x.index + x.raw.length, y.index);
    if (/^\s*(?:-|\u2013|\u2014|to)\s*$/i.test(gap)) return true;
    return /^\s+and\s+$/i.test(gap) && /\bbetween\s+$/i.test(text.slice(0, x.index));
  };
  const next = all[i + 1];
  if (next && joined(a, next) && next.value > a.value) return next;
  const prev = all[i - 1];
  if (prev && joined(prev, a) && prev.value < a.value) return prev;
  return undefined;
}

/** Whether a hedged number or a range in an answer fits the brand's figure: "around $40" fits $39, "around $60" does not. */
export function roughly(text: string, a: Amount, want: Amount, fig: Figure, all: Amount[]): boolean {
  if (LIMIT_LABEL.test(fig.label)) return false;
  const v = (x: Amount) => (x.time && want.time ? inDays(x.value, x.time) : x.value);
  const w = v(want);
  const end = rangeEnd(text, a, all);
  if (end) {
    const [lo, hi] = [Math.min(v(a), v(end)), Math.max(v(a), v(end))];
    return w >= lo - 1e-9 && w <= hi + 1e-9;
  }
  const said = v(a);
  const hedge = hedgeOf(text, a);
  // An old figure is still old when hedged: "around 4.1%" is the rate that ended.
  if (!hedge || (fig.previous ?? []).some((p) => amounts(p)[0] && same(a, amounts(p)[0]!))) return false;
  if (JUST_UNDER.test(hedge)) return w <= said && w >= said * 0.85;
  if (JUST_OVER.test(hedge)) return w >= said && w <= said * 1.15;
  if (UNDER.test(hedge)) return w <= said;
  if (OVER.test(hedge)) return w >= said;
  // A rate is quoted closely ("around 3.5%" for 3.6%), a price or a length of time more loosely ("around $40" for $39).
  return Math.abs(w - said) <= (want.unit === 'percent' ? 0.06 : want.time ? 0.15 : 0.12) * w;
}

/** What a price is counted by, such as "seat" in "$25 per seat" or "practitioner" in "$45/practitioner", or nothing. */
export function countUnit(after: string): string {
  const m = new RegExp(
    String.raw`^\s*(?:\/\s*|(?:per|a|an|each|every|for\s+(?:each|every))\s+)(?:active\s+|additional\s+` +
      String.raw`|extra\s+)?(?:\d[\d,]*\s+)?(?:active\s+|additional\s+|extra\s+)?([a-z]{3,})\b`,
    'i',
  ).exec(after);
  const w = m?.[1]?.toLowerCase() ?? '';
  if (!w || /^(?:month|year|week|day|annum|quarter|mo|yr|time|piece|go|one|the|and|with)s?$/.test(w)) return '';
  return w.replace(/(?:ies)$/, 'y').replace(/s$/, '');
}

// Words that give a number as an earlier value: "it was $9", "down from 4.4%", "previously £300", "Pro used to cost
// $7.99", "the former price of $7.99", "an older price of twenty-nine pounds".
export const WAS_WORDS = new RegExp(
  String.raw`(?:\bwas|\bwere|\bused\s+to\s+(?:be|cost|charge|pay|have|give|get|offer|cover|protect|allow|take)(?:\s+(?:you|customers|users|savers|up\s+to))?` +
    String.raw`|\b(?:previously|formerly|originally)` +
    String.raw`(?:\s+(?:cost|costs|charged|priced\s+at|was|were|been|at|set\s+at))?` +
    String.raw`|\bonce\s+(?:cost|costs|charged|priced\s+at|was|were)` +
    String.raw`|\bno\s+longer\s+(?:costs?|charges?|charged(?:\s+at)?|is|are|priced\s+at|sold\s+at|at)` +
    String.raw`|\b(?:up|down|raised|increased|reduced|cut|rising|falling|dropped|lowered|rose|fell|went\s+up` +
    String.raw`|went\s+down|jumped|climbed|changed|moved)\s+(?:it\s+|them\s+)?from)\s*:?\s*` +
    String.raw`(?:just\s+|only\s+|around\s+|about\s+)?$`,
  'i',
);
// "An older price of $7.99", "the former price, $7.99", "its previous fee was 1%": a value named as an old one.
export const OLD_NAMED = new RegExp(
  String.raw`\b(?:old(?:er)?|former|previous|earlier|original|past|legacy|outdated|out-of-date|pre-rise` +
    String.raw`|pre-increase)\s+(?:(?:monthly|annual|yearly|list|standard|plan|subscription|headline` +
    String.raw`|introductory)\s+)?(?:prices?|pricing|fees?|rates?|costs?|charges?|figures?|amounts?|tariffs?` +
    String.raw`|subscriptions?)\s*(?:of|was|were|is|at|:|,|\()?\s*(?:just\s+|only\s+|around\s+|about\s+)?$`,
  'i',
);
// Said after the number: "$7.99 is no longer current", "$7.99 which the company calls old", "£29 is the old price".
export const OLD_AFTER = new RegExp(
  String.raw`^[\s,)]*(?:(?:[\w%/.'’-]+\s+){0,4}?` +
    String.raw`(?:(?:is|was|are|were)\s+(?:now\s+)?no\s+longer` +
    String.raw`|no\s+longer\s+(?:applies|apply|charged|current|valid|offered|available|in\s+use|the\s+price)` +
    String.raw`|(?:is|was|are|were)\s+(?:the|an?|its|their)\s+` +
    String.raw`(?:old(?:er)?|former|previous|earlier|original|past)\b` +
    String.raw`|(?:is|was|are|were)\s+(?:now\s+)?` +
    String.raw`(?:out\s+of\s+date|outdated|out-of-date|old|superseded|discontinued)\b` +
    String.raw`|(?:has|have)\s+(?:since\s+)?(?:gone\s+up|risen|increased|changed|ended` +
    String.raw`|been\s+(?:replaced|raised|increased|dropped|withdrawn))` +
    String.raw`|before\s+the\s+(?:recent\s+)?(?:price\s+)?(?:rise|increase|change|hike|update))` +
    String.raw`|[^.;]*?\b(?:calls?|called|describes?|described|lists?|listed|marks?|marked|labels?|labelled` +
    String.raw`|labeled|treats?|refers\s+to)\s+(?:it\s+|this\s+|that\s+)?(?:as\s+)?(?:an?\s+|the\s+)?` +
    String.raw`(?:old(?:er)?|outdated|out\s+of\s+date|previous|former|no\s+longer\s+current)\b)`,
  'i',
);
// "$9 until August 2026", "4.4% before 2 September": a value with the date it stopped.
export const UNTIL_DATE = new RegExp(
  String.raw`^\s*(?:[\w%/.]+\s+){0,3}?(?:before|until|till|prior\s+to)\s+` +
    String.raw`(?:(?:late|early|mid|the\s+(?:end|start|middle)\s+of)[\s-]+)?` +
    String.raw`(?:(?:the\s+)?\d{1,2}(?:st|nd|rd|th)?\s+)?` +
    String.raw`(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4}\b|last\s+(?:year|month)` +
    String.raw`|earlier\s+this\s+year)`,
  'i',
);
/**
 * Whether the answer itself gives an amount as an old value, before or after the number in the same sentence: "it
 * was $9", "an older price of $7.99", "$7.99 is no longer current", "$7.99, which the company calls old". Only the
 * words between this amount and the amounts next to it count, so another number's marker is never borrowed.
 */
export function historical(text: string, a: Amount, all: Amount[] = amounts(text)): boolean {
  const lead = text.slice(0, a.index);
  const tail = text.slice(a.index + a.raw.length);
  // "and Scale from $149 to $199": in a change from one value to another, the earlier value is the old one.
  const fromTo =
    /\bfrom\s*$/i.test(lead) && /^\s*(?:a\s+month\s+|per\s+month\s+)?(?:to|up\s+to)\s+[£$€]?\s?\d/i.test(tail);
  if (fromTo || WAS_WORDS.test(lead) || UNTIL_DATE.test(tail)) return true;
  // "Pro was priced at $7.99 until June": "was ... until" gives the old value, though "was priced at" alone may not.
  if (
    /\b(?:was|were)\s+(?:priced|charged|set|listed|billed|sold|available)\s+(?:at|for)\s*(?:just\s+|only\s+)?$/i.test(
      lead,
    ) &&
    /^\s*(?:[\w%/.,]+\s+){0,5}?(?:until|till|before\s+(?:the\s+)?(?:price|rise|increase|change))\b/i.test(tail)
  )
    return true;
  const prev = all.filter((b) => b.index + b.raw.length <= a.index).pop();
  const next = all.find((b) => b.index >= a.index + a.raw.length);
  const before = text.slice(prev ? prev.index + prev.raw.length : 0, a.index);
  const after = text.slice(a.index + a.raw.length, next ? next.index : text.length);
  // "The old 85,000 limit rose to 120,000": a value called old, or one that rose or fell to the next, is the earlier one.
  return (
    OLD_NAMED.test(before) ||
    OLD_AFTER.test(after) ||
    /\b(?:old|former|previous|earlier|original)\s*$/i.test(lead) ||
    (!!next &&
      /\b(?:rose|went\s+up|increased|was\s+raised|climbed|jumped|fell|dropped|went\s+down|was\s+cut|changed|moved)\s+(?:up\s+)?to\s*(?:[£$€]\s?)?$/i.test(
        after,
      ))
  );
}

// Words that say a price is the one paid by the year: "if you pay annually", "billed yearly", "on annual billing".
export const ANNUAL_WORDS = /\b(?:annual(?:ly)?|yearly|per\s+(?:year|annum)|a\s+year|upfront|up\s+front)\b/i;

/** Whether the brand gives this amount only as a price billed annually: "$49 a month, or $39 a month billed annually". */
export function annualOnly(value: string, a: Amount): boolean {
  const xs = amounts(value);
  return xs.some(
    (x, i) =>
      same(x, a) &&
      ANNUAL_WORDS.test(value.slice(x.index + x.raw.length, xs[i + 1]?.index ?? value.length).split(/,|\bor\b/)[0]!),
  );
}

// "A team of 10", "ten users", "a 12-person team", "for 25 seats": how many people a total price is for.
export const TEAM_SIZE = new RegExp(
  `\\b(?:team\\s+of|group\\s+of)\\s+(\\d+|${NUMBER_WORDS_RE})\\b|\\b(\\d+|${NUMBER_WORDS_RE})\\s+of\\s+(?:you|us|them)\\b|\\b(\\d+|${NUMBER_WORDS_RE})(?:[\\s-]+(?:(?!(?:of|percent|per|in|for|than|more|less|out|to|and|or|a|an|the|our|your|their|is|are|was|were|at|on|by|with|from|times)\\b)[A-Za-z][\\w-]*\\s+){0,3}(?:people|persons?|person|users?|seats?|members?|employees|staff|agents?|editors?|licen[cs]es?|teammates?|colleagues?)|-(?:person|people|seat|user|strong|member))\\b`,
  'gi',
);
export function teamSizes(sentence: string): number[] {
  const out: number[] = [];
  for (const m of sentence.matchAll(TEAM_SIZE)) {
    const raw = m[1] ?? m[2] ?? m[3] ?? '';
    const n = /^\d/.test(raw) ? Number(raw) : numberFromWords(raw);
    if (n && n > 1 && n < 100000) out.push(n);
  }
  // "A dozen Pro seats", "half a dozen users", "a couple of Tallowpine Pro seats": counts said as a dozen or a pair.
  for (const m of sentence.matchAll(TEAM_IN_DOZENS)) out.push(m[1] ? 6 : m[2] ? 12 : 2);
  return out;
}
const TEAM_IN_DOZENS =
  /\b(?:(half\s+a\s+dozen)|(a\s+dozen)|a\s+(?:couple|pair)\s+of)\s+(?:[A-Z][\w'’]*\s+){0,3}(?:users?|people|persons?|seats?|members?|licen[cs]es?)\b/gi;

// Where the charge past a free limit starts: "then 1%", "beyond that, 2%", "after which 2.9%".
export const TIER_START = new RegExp(
  String.raw`\b(?:after\s+(?:which|that|this)|then|thereafter|above(?:\s+(?:that|this|which))?` +
    String.raw`|beyond(?:\s+(?:that|this|which))?|(?:over|past)\s+(?:that|this|it)` +
    String.raw`|once\s+you\s+(?:go|get)\s+(?:over|past|above))\b`,
  'i',
);
// A fee said to apply to every amount: "from the first dollar", "on every payment".
export const FROM_FIRST = new RegExp(
  String.raw`\bfrom\s+the\s+(?:very\s+)?first\s+` +
    String.raw`(?:dollar|pound|euro|penny|cent|payment|transaction|withdrawal)\b` +
    String.raw`|\bon\s+(?:every|all|each)\s+(?:[a-z]+\s+)?(?:payments?|transactions?|withdrawals?|transfers?)\b` +
    String.raw`|\bno\s+free\s+(?:allowance|tier|limit|amount)\b`,
  'i',
);

export const stemOfWord = (w: string) => w.toLowerCase().replace(/(?:ies|es|s)$/, '');

/** The free limit a percentage fee follows: one whose label shares a word with the fee's, as "Free withdrawals limit" and "Withdrawal fee". */
export function tieredLimit(ctx: Ctx, fig: Figure, sharedOnly = false): Figure | undefined {
  if (amounts(fig.value)[0]?.unit !== 'percent' || /\b(?:limit|allowance|cap)\b/i.test(fig.label)) return undefined;
  const limits = ctx.facts.figures.filter(
    (g) =>
      g !== fig &&
      !g.needs?.length &&
      /\bfree\b/i.test(g.label) &&
      /\b(?:limit|allowance|cap)\b/i.test(g.label) &&
      amounts(g.value)[0]?.unit === 'money',
  );
  const mine = labelWords(fig.label).map(stemOfWord);
  const shared = limits.filter((g) => labelWords(g.label).some((w) => mine.includes(stemOfWord(w))));
  if (shared.length === 1) return shared[0];
  if (sharedOnly) return undefined;
  const percents = ctx.facts.figures.filter((g) => !g.needs?.length && amounts(g.value)[0]?.unit === 'percent');
  return limits.length === 1 && percents.length === 1 ? limits[0] : undefined;
}

/** "Then 2%" in a sentence that has just named the free limit this fee follows. */
export function tierMatch(ctx: Ctx, fig: Figure, s: Span, c: Span, sharedOnly = false): RegExpExecArray | undefined {
  const limit = tieredLimit(ctx, fig, sharedOnly);
  if (!limit) return undefined;
  const t = TIER_START.exec(c.text);
  if (!t) return undefined;
  const upTo = s.text.slice(0, c.start - s.start + t.index);
  return ownRe(limit).test(upTo) ? t : undefined;
}

// A cap or limit on a fee is only read where the answer names the cap, so "£48 account fee" is not read as the cap.
export function priceWords(fig: Figure): string[] {
  return /\b(?:fee|price|cost|charge)/i.test(fig.label) &&
    !/\b(?:cap|limit|max(?:imum)?|min(?:imum)?)\b/i.test(fig.label)
    ? [
        'fee',
        'fees',
        'charge',
        'charges',
        'charged',
        'charging',
        'cost',
        'costs',
        'price',
        'priced at',
        'you pay',
        'you will pay',
        "you'll pay",
        'you’ll pay',
        'you would pay',
        'customers pay',
        'users pay',
        'traders pay',
        'pay a flat',
        'a cut of',
        // How assistants put a price: "will set you back", "runs you", "you're looking at", "starts at".
        'set you back',
        'sets you back',
        'run you',
        'runs you',
        "you're looking at",
        'you’re looking at',
        'expect to pay',
        'pricing',
        'priced',
        'starts at',
        'starting at',
        'starts from',
        'starting from',
        'start at',
        'start from',
        'costing',
        // A fee is also what the brand "takes": "Kestrova takes 1% per trade".
        ...(/\b(?:fee|commission|charge)\b/i.test(fig.label)
          ? ['takes', 'take', 'taking', 'per trade', 'per transaction', 'on each trade', 'on every trade']
          : []),
      ]
    : [];
}

// Words that start the charge past a limit or a first tier: "after which 2%", "then 2%", "above that, 1%".
export const TIER_BEFORE = new RegExp(
  String.raw`\b(?:after\s+(?:which|that|this|the\s+first)|then|thereafter|above(?:\s+(?:that|this|which))?` +
    String.raw`|beyond(?:\s+(?:that|this|which))?|(?:over|past)\s+(?:that|this|it)` +
    String.raw`|once\s+you(?:['’]ve|\s+have)?\s+(?:used|gone|reached|go|get))\b[^.;]*$`,
  'i',
);

/** Where a figure's own words sit in a text, as [start, end] pairs. Common price words such as "costs" do not count. */
export function ownSpots(g: Figure, text: string): (readonly [number, number])[] {
  return ownHits(g, text).map((x) => [x.index!, x.index! + x[0].length] as const);
}

export const gapTo = (a: { index: number; raw: string }, at: readonly [number, number]) =>
  a.index >= at[1] ? a.index - at[1] : Math.max(0, at[0] - (a.index + a.raw.length));

/** The figure whose own words end last before a position in the sentence: a number belongs to its nearest label. */
export function boundTo(ctx: Ctx, text: string, at: number): Figure | undefined {
  let best: { fig: Figure; end: number } | undefined;
  for (const g of ctx.facts.figures) {
    if (g.needs?.length) continue;
    for (const [, end] of ownSpots(g, text)) if (end <= at && (!best || end > best.end)) best = { fig: g, end };
  }
  return best?.fig;
}

/**
 * The amounts in a clause that belong to this figure: nearer its own words than any other figure's own words.
 * A figure named by its own words comes before one matched only by a common word such as "costs", so in
 * "the Team plan costs $15 and the Business plan is $59", $15 is the Team price and $59 the Business price.
 */
// A fee named only by a common phrase, such as "trading fee" or "commission".
export const GENERIC_FEE =
  /^(?:(?:trading|transaction|trade|platform|account|service|standard)\s+)?(?:fees?|charges?|commissions?|costs?)$/i;

// "Billed annually", "when paying monthly", "annual billing": how often the customer pays, said once in a sentence.
const BILLED = new RegExp(
  String.raw`\b(?:billed|paid|paying|pay|charged)\s+(annually|yearly|monthly)\b|\b(annual|yearly|monthly)\s+(?:billing|commitments?)\b`,
  'gi',
);
export function billingSaid(text: string): 'month' | 'year' | undefined {
  const said = new Set([...text.matchAll(BILLED)].map((m) => (/month/i.test(m[1] ?? m[2]!) ? 'month' : 'year')));
  return said.size === 1 ? [...said][0] : undefined;
}
export function nearest<T extends { index: number; raw: string }>(
  ctx: Ctx,
  fig: Figure,
  text: string,
  found: T[],
): T[] {
  const spots = (g: Figure): { tier: number; at: (readonly [number, number])[] } => {
    const own = ownSpots(g, text);
    // "Custom orders carry a 2.5% trading fee": a fact named by its own thing ("custom orders") outranks one named only
    // by a common fee phrase ("trading fee") that several facts could share.
    const common = (x: readonly [number, number]) => GENERIC_FEE.test(text.slice(x[0], x[1]));
    const own1 = own.filter((x) => !common(x));
    if (own1.length) return { tier: 0, at: own1 };
    if (own.length) return { tier: 0.5, at: own };
    const words = priceWords(g);
    return {
      tier: 1,
      at: words.length
        ? [...text.matchAll(new RegExp(anyWord(words).source, 'g'))].map(
            (x) => [x.index!, x.index! + x[0].length] as const,
          )
        : [],
    };
  };
  const score = (g: Figure, a: T): [number, number] => {
    const { tier, at } = spots(g);
    return [at.length ? tier : 2, Math.min(Infinity, ...at.map((x) => gapTo(a, x)))];
  };
  const le = (x: [number, number], y: [number, number]) => x[0] < y[0] || (x[0] === y[0] && x[1] <= y[1]);
  // "Business+ billed annually is £12": the price billed the other way is not a rival for the number.
  const billed = billingSaid(text);
  const others = ctx.facts.figures.filter(
    (g) =>
      g !== fig &&
      !g.needs?.length &&
      g.value &&
      amounts(g.value)[0]?.unit === amounts(fig.value)[0]?.unit &&
      !(
        billed &&
        figurePeriod(fig) === billed &&
        figurePeriod(g) &&
        figurePeriod(g) !== billed &&
        periodStem(g) === periodStem(fig)
      ),
  );
  return found.filter((a) => others.every((g) => le(score(fig, a), score(g, a))));
}

export const TIME_UNITS = /^(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|yrs?)$/i;

/**
 * A number named by part of its label and its unit, such as "API limit is 100 requests per minute" for an
 * "API rate limit" of "600 per minute". The unit has to be a thing counted ("requests", "users") or a rate
 * ("per minute"), so a length of time such as "30 days" is never matched this way.
 */
export function unitMatch(
  fig: Figure,
  text: string,
): { m: RegExpExecArray; amounts: ReturnType<typeof amounts> } | undefined {
  const want = amounts(fig.value)[0];
  if (!want || want.unit !== 'number') return undefined;
  const after = fig.value.slice(want.index + want.raw.length).toLowerCase();
  const rate = /\b(?:per|a|an|each|every)\s+([a-z]+)/.exec(after)?.[1];
  const nouns = (after.split(/\s+(?:per|a|an|each|every)\s+/)[0] ?? '')
    .split(/[\s/]+/)
    .filter((w) => /^[a-z]{2,}$/.test(w) && !TIME_UNITS.test(w));
  if (!nouns.length && !(rate && TIME_UNITS.test(rate))) return undefined;
  const words = labelWords(fig.label);
  if (!words.length) return undefined;
  const m = anyWord(words.flatMap((w) => [w, `${w}s`])).exec(text);
  if (!m) return undefined;
  const stem = (w: string) => w.replace(/s$/, '');
  const unitRe = new RegExp(
    `^\\s*(?:[a-z-]+\\s+){0,2}?(?:${[
      ...nouns.map((n) => `${stem(n)}s?\\b`),
      ...(rate ? [`(?:per|a|an|each|every)\\s+${stem(rate)}s?\\b`, `\\/\\s*${stem(rate).slice(0, 3)}`] : []),
    ].join('|')})`,
    'i',
  );
  const found = amounts(text).filter(
    (a) => a.unit === 'number' && unitRe.test(text.slice(a.index + a.raw.length, a.index + a.raw.length + 40)),
  );
  return found.length ? { m, amounts: found } : undefined;
}
