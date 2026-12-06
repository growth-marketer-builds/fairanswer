// Figures in an answer checked against the brand's own: prices, fees, rates, limits and old prices. Free claims,
// places and periods, number reading and counts each have their own module beside this one.

import { type Figure } from '../types.js';
import { placeTitle } from '../variants.js';
import {
  amounts,
  anyWord,
  escapeRe,
  labelMidSentence,
  negatedBefore,
  NUMBER_WORDS_RE,
  numberFromWords,
  type Amount,
  type Span,
} from '../text.js';
import { type Ctx, aboutBrand, add, claimSpan, otherFirmRow, rivalOnly, sub } from './context.js';
import { nextSentenceEnd } from './status.js';
import { CORRECTED, checkBrandFree, checkFreeClaims } from './free-claims.js';
import {
  samePlace,
  figurePlace,
  placeParts,
  localValues,
  placed,
  namedIn,
  sharesPlace,
  regionName,
  regionOfAmount,
  placeOfAmount,
  figurePeriod,
  periodIn,
  periodOfAmount,
  periodStem,
} from './figure-places.js';
import {
  figureShaky,
  ownHits,
  GENERIC_FEE,
  currencyOf,
  FLAT_CLAIM,
  tieredByVolume,
  FIXED_CLAIM,
  START_PRICE,
  lowestPlanPrice,
  planPrices,
  CHARGE_LABEL,
  THRESHOLD_BEFORE,
  PRICE_GOVERNS,
  THRESHOLD_OK,
  otherOwner,
  ownedElsewhere,
  worked,
  planWords,
  scopeRe,
  inScope,
  sameKind,
  same,
  hedgeOf,
  rangeEnd,
  headedBy,
  roughly,
  countUnit,
  historical,
  ANNUAL_WORDS,
  billingSaid,
  annualOnly,
  teamSizes,
  FROM_FIRST,
  tieredLimit,
  tierMatch,
  priceWords,
  TIER_BEFORE,
  gapTo,
  boundTo,
  nearest,
  unitMatch,
} from './figure-reading.js';
import { NUMBER_WORDS, perYear, spanYears } from './counts.js';

// Kept here so the engine imports the figure checks from one place.
export { checkCounts, noteCounts } from './counts.js';
export { planSource, same, vagueLabel } from './figure-reading.js';
import { VAGUE_WORDS } from './figure-reading.js';
export { AND_NEW_SUBJECT, priceClauses } from './price-clauses.js';
import { priceClauses } from './price-clauses.js';

// "Its cheapest plan is £25 a month", "plans start at £20": a starting price with no plan named is the lowest plan price.
export const CHEAPEST =
  /\b(?:cheapest|lowest[- ]priced|least\s+expensive|entry[- ]level)\s+(?:plan|tier|package|option|deal|subscription|price)\b/i;

const UNITS: Record<string, { kind: string; size: number }> = {
  second: { kind: 'time', size: 1 / 60 },
  sec: { kind: 'time', size: 1 / 60 },
  minute: { kind: 'time', size: 1 },
  min: { kind: 'time', size: 1 },
  hour: { kind: 'time', size: 60 },
  hr: { kind: 'time', size: 60 },
  kb: { kind: 'data', size: 1 / 1024 },
  mb: { kind: 'data', size: 1 },
  gb: { kind: 'data', size: 1024 },
  tb: { kind: 'data', size: 1024 * 1024 },
};
/** The unit written right after a number, such as "hours" in "30 hours" or "GB" in "5GB", when it is one of a kind. */
function unitAfter(text: string, at: number): { word: string; kind: string; size: number } | undefined {
  const m = /^[\s-]*(seconds?|secs?|minutes?|mins?|hours?|hrs?|kb|mb|gb|tb)\b/i.exec(text.slice(at));
  if (!m) return undefined;
  const key = m[1]!.toLowerCase().replace(/s$/, '');
  const u = UNITS[key];
  return u ? { word: m[1]!, ...u } : undefined;
}

export function checkCheapest(ctx: Ctx, s: Span): void {
  const lowest = lowestPlanPrice(ctx);
  if (!lowest || !aboutBrand(ctx, s)) return;
  const want = amounts(lowest.value)[0]!;
  for (const c of priceClauses(s)) {
    const m = CHEAPEST.exec(c.text);
    if (!m || rivalOnly(ctx, c) || negatedBefore(c.text, m.index)) continue;
    if (ctx.out.some((f) => f.check === 'figure' && f.start < c.end && c.start < f.end)) continue;
    // A plan named in the clause is checked by its own price, so only an unnamed cheapest plan is read here.
    if (ctx.facts.figures.some((g) => namedIn(g, c.text))) continue;
    const all = amounts(c.text);
    const said = all.find((a) => a.unit === 'money' && a.index > m.index);
    if (
      !said ||
      currencyOf(said.raw) !== currencyOf(want.raw) ||
      same(said, want) ||
      roughly(c.text, said, want, lowest, all)
    )
      continue;
    // "Starts at £27, then rises to £45" names the starting price first; only that one is the cheapest plan.
    if (all.some((a) => a.unit === 'money' && a.index > m.index && a.index < said.index)) continue;
    add(ctx, c, {
      kind: 'wrong-fact',
      severity: 'medium',
      plain: `Gives the lowest price, the ${labelMidSentence(lowest.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(lowest)])}, as ${said.raw}.`,
      fact: lowest.note,
      why: 'Buyers shortlist on the entry price, so a wrong one changes who they compare.',
      fix: 'Put the cheapest plan and its price at the top of the pricing page, in plain text.',
      check: 'figure',
    });
  }
}

// "Pro is $12 per user, then rises to $15 after the first year": the right price, followed by a second price for
// the same plan that the facts do not have. Only read where the published price is said first, so a wrong first
// price stays with the figure check.
export const LATER_PRICE = new RegExp(
  String.raw`\b(?:then(?:\s+(?:rises?|goes\s+up|jumps?|climbs?|increases?)\s+to)?` +
    String.raw`|(?:rises?|goes\s+up|jumps?|climbs?|increases?)\s+to|renews?\s+at` +
    String.raw`|after\s+(?:that|the\s+(?:first|initial|intro\w*)\s+\w+),?)\s*$`,
  'i',
);
export function checkLaterPrice(ctx: Ctx, s: Span): void {
  if (!aboutBrand(ctx, s)) return;
  const all = amounts(s.text);
  for (const fig of ctx.facts.figures) {
    if (fig.needs?.length || (fig.scope?.length && !scopeRe(fig).test(s.text))) continue;
    const want = amounts(fig.value).find((a) => a.unit === 'money');
    if (!want || !ownHits(fig, s.text).length) continue;
    const said = all.findIndex(
      (a) => a.unit === 'money' && same(a, want) && currencyOf(a.raw) === currencyOf(want.raw),
    );
    if (said < 0) continue;
    const known = [fig.value, ...(fig.previous ?? [])].flatMap((v) => amounts(v));
    const later = all
      .slice(said + 1)
      .find(
        (a) =>
          a.unit === 'money' &&
          currencyOf(a.raw) === currencyOf(want.raw) &&
          !known.some((k) => same(a, k)) &&
          LATER_PRICE.test(s.text.slice(0, a.index).replace(/\$?\s*$/, '')),
      );
    if (!later) continue;
    if (ctx.out.some((f) => f.start <= s.start + later.index && s.start + later.index < f.end)) continue;
    const from = s.text
      .slice(0, later.index)
      .search(/\b(?:then|rises?|goes\s+up|jumps?|climbs?|increases?|renews?|after)\b[^.]*$/i);
    const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)]);
    add(ctx, sub(s, Math.max(0, from), later.index + later.raw.length), {
      kind: 'not-in-facts',
      severity: 'medium',
      plain: `Says the ${named} later changes to ${later.raw}, which your facts do not have.`,
      fact: fig.note,
      why: 'A buyer who expects the price to rise may pick a rival, and one who signs up on it may feel misled.',
      fix: 'Say on the pricing page whether the price changes after the first period, and what it changes to.',
      check: 'figure',
    });
  }
}

/** "The free plan has room for a team of six", "the free tier fits seven people". Added after the thirteenth review. */
const FREE_LIMIT_ROOM = new RegExp(
  String.raw`\bfree\s+(?:plan|tier|version)\b[^.;!?]{0,20}?\b(?:has\s+(?:room|space|seats?)\s+for|fits|lets\s+in|takes|holds|seats|works\s+for|is\s+(?:built|made)\s+for)\s+(?:a\s+team\s+of\s+|teams\s+of\s+|groups?\s+of\s+)?(?:up\s+to\s+)?(${NUMBER_WORDS_RE}|\d+)\b(?!\s*(?:%|per\s?cent|percent))`,
  'i',
);
function checkFreeLimitWords(ctx: Ctx, s: Span): void {
  const m =
    FREE_LIMIT_WORDS.exec(s.text) ??
    FREE_LIMIT_ROOM.exec(s.text) ??
    FREE_LIMIT_CAP.exec(s.text) ??
    FREE_LIMIT_MOST.exec(s.text);
  if (!m || negatedBefore(s.text, m.index)) return;
  const n = /^\d/.test(m[1]!) ? Number(m[1]) : numberFromWords(m[1]!);
  const fig = ctx.facts.figures.find((f) => /\blimit\b/i.test(f.label) && f.terms.some((t) => /^free\b/i.test(t)));
  const want = fig ? amounts(fig.value).find((a) => a.unit === 'number') : undefined;
  if (!fig || !want || n === undefined || n === want.value) return;
  const at = m.index + m[0].lastIndexOf(m[1]!);
  if (ctx.out.some((f) => f.start <= s.start + at && s.start + at < f.end)) return;
  // "Quillmoor's free plan stops at 3": a rival's free plan.
  if (ctx.competitorRe && new RegExp(ctx.competitorRe.source, 'i').test(s.text.slice(Math.max(0, m.index - 30), at)))
    return;
  add(ctx, sub(s, at, at + m[1]!.length), {
    kind: 'wrong-fact',
    severity: 'medium',
    plain: `Gives the free plan limit as ${m[1]}.`,
    fact: fig.note,
    why: 'A team plans around a free plan it will outgrow, then feels misled when it has to pay.',
    fix: 'Say the free plan limit on the pricing page in one plain line.',
    check: 'figure',
  });
}
/** A team said to be past a limit: "too big for the free plan", "can't use the free plan", "outgrows it". */
const OVER_LIMIT =
  /\btoo\s+(?:big|large|many)\s+(?:for|to\s+(?:use|fit|stay))\b|\b(?:can['’]?t|cannot|can\s+not|couldn['’]?t|won['’]?t\s+be\s+able\s+to)\s+(?:use|stay\s+on|fit\s+(?:on|in|into))\b|\boutgr(?:ow|ows|own|ew)\b|\b(?:over|past|above|beyond)\s+(?:the|its)\s+(?:free\s+)?(?:limit|cap)\b|\bexceeds?\s+(?:the|its)\b|\b(?:won['’]?t|will\s+not|doesn['’]?t|does\s+not|isn['’]?t\s+(?:built|big\s+enough))\s+(?:work|do|fit)?\s*for\b(?!\s+(?:more\s+than|over|above|beyond|upwards\s+of|any\s+team\s+(?:of\s+)?(?:more|over|above)))/i;
/** Words that say a number is the most allowed: "up to", "a cap of", "at most", "the most". */
const AT_MOST =
  /\b(?:most|up\s+to|caps?|capped|limits?|limited|max(?:imum)?|only|no\s+more\s+than|stops?\s+at|tops?\s+out)\b/i;
/** An amount the customer holds, said to sit inside a limit: "savings of £90,000 sit fully inside the FSCS limit". */
const UNDER_LIMIT =
  /\b(?:inside|within|under|below|beneath)\s+(?:the|its|this|that)\s+(?:[A-Z]{2,}\s+|free\s+|protection\s+|compensation\s+|deposit\s+)*(?:limit|cap|ceiling|threshold)\b|\b(?:all|every\s+(?:pound|penny|euro|dollar))\s+of\s+it\s+(?:is|would\s+be|stays?)\s+(?:covered|protected)\b/i;
/** A shorter period right after a rate: "0.75% a month", "0.75% every quarter", "0.25% monthly". */
const RATE_PERIOD_AFTER =
  /^\s*(?:of\s+(?:your|the|its|their|a|each)\s+(?:[\w'’-]+\s+){0,2}?[\w'’-]+\s+)?(?:(?:a|per|each|every)\s+(?<unit>month|quarter|week|day)\b|(?<adj>monthly|quarterly|weekly|daily)\b)/i;
/** The same period said first: "Each quarter Brindlemark charges 0.75%", "every month, 0.25% comes off". */
/** The kinds of number a name speaks of, in order: a price, a fee, a rate or a limit. */
function cellKinds(text: string): string[] {
  const kinds: Record<string, RegExp> = {
    price: /^(?:prices?|pricing|costs?|subscriptions?)$/i,
    fee: /^(?:fees?|charges?|commissions?|spreads?)$/i,
    rate: /^(?:interest|rates?|aer|apy|apr|yields?)$/i,
    limit: /^(?:limits?|caps?|maximum|minimum|allowances?)$/i,
  };
  return text.split(/[^A-Za-z]+/).flatMap((w) =>
    Object.entries(kinds)
      .filter(([, re]) => re.test(w))
      .map(([k]) => k),
  );
}
const RATE_PERIOD_BEFORE = /\b(?:each|every|per)\s+(?<unit>month|quarter|week|day)\b[^.;%]{0,40}$/i;
/** A stretch said for a total, not a billing period: "for a year", "over one month", "across the whole year". */
const STRETCH =
  /\b(?:for|over|across|during)\s+(?:a|an|one|the)\s+(?:full\s+|whole\s+|entire\s+)?(?:year|month|week)\b/gi;
/** "A year of Pro", "one full month of Plus": a stretch named before the plan, not a billing period. */
const STRETCH_OF = /\b(?:a|one)\s+(?:full\s+|whole\s+)?(?:year|month|quarter|week)\s+of\b/gi;
const CURRENCY_NAME: Record<string, string> = {
  $: 'dollars',
  '£': 'pounds',
  '€': 'euros',
  '¥': 'yen',
  '₹': 'rupees',
  '₩': 'won',
  CHF: 'Swiss francs',
};
/** "About £9.50", "roughly €11": a conversion said as one, not a price. */
const CONVERTED =
  /\b(?:about|around|roughly|approximately|approx\.?|circa|or|equivalent\s+to|converts?\s+to|in\s+(?:pounds|euros|dollars))\s*$/i;
/** "A flat $12 for the whole team": a price per user given as one price for everyone. */
const WHOLE_TEAM =
  /\b(?:flat|for\s+the\s+whole\s+(?:team|company|organi[sz]ation)|for\s+everyone|for\s+all\s+(?:your\s+)?users|per\s+(?:team|company|workspace|account))\b/i;

/**
 * A plan's price said in another currency or for another period: "Pro costs £15 per user per month" for a plan priced
 * only in dollars, "$12 per user per week" for $12 a month, or "a flat $12 for the whole team" for $12 per user.
 * The main figure check compares amounts in the figure's own currency and period, so these would pass unread.
 */
const PRODUCT_KIND =
  /\b(?:CFDs?|spread\s+bet(?:ting)?|futures|options\s+trading|margin\s+(?:trading|accounts?)|mortgages?|business\s+accounts?)\b/i;

export function checkPriceUnit(ctx: Ctx, s: Span): void {
  if (!aboutBrand(ctx, s) || otherFirmRow(ctx, s.row)) return;
  const all = amounts(s.text);
  for (const fig of ctx.facts.figures) {
    if (fig.needs?.length || placed(fig) || (fig.scope?.length && !scopeRe(fig).test(s.text))) continue;
    const values = amounts(fig.value).filter((a) => a.unit === 'money');
    const want = values[0];
    if (!want || !ownHits(fig, s.text).length) continue;
    const cur = currencyOf(want.raw);
    if (!cur || values.some((v) => currencyOf(v.raw) !== cur)) continue;
    const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)]);
    const taken = (a: Amount) => ctx.out.some((f) => f.start <= s.start + a.index && s.start + a.index < f.end);
    const right = all.some((a) => a.unit === 'money' && currencyOf(a.raw) === cur && same(a, want));
    const figPer = perYear(fig.value) ?? perYear(fig.note);
    const perHead = /\bper\s+(?:user|seat|person|member)\b/i.test(`${fig.note} ${fig.value}`);
    for (const a of all) {
      if (a.unit !== 'money' || taken(a) || negatedBefore(s.text, a.index)) continue;
      const other = currencyOf(a.raw);
      const tail = s.text.slice(a.index + a.raw.length, a.index + a.raw.length + 40);
      let plain: string | undefined;
      if (other && other !== cur) {
        if (right || CONVERTED.test(s.text.slice(0, a.index))) continue;
        plain = `Gives the ${named} as ${a.raw}, in ${CURRENCY_NAME[other] ?? other}.`;
      } else if (other === cur && same(a, want)) {
        const phrase = `${a.raw}${tail.split(/[,;.]/)[0] ?? ''}`.trim();
        const saidPer = perYear(phrase);
        if (figPer && saidPer && saidPer !== figPer) plain = `Gives the ${named} as ${phrase}.`;
        else if (perHead && WHOLE_TEAM.test(s.text) && !/\bper\s+(?:user|seat|person|member)\b/i.test(s.text))
          plain = `Gives the ${named} as ${a.raw} for the whole team.`;
        else if (perHead) {
          // "$12 for every ten users": the price per user spread over a group.
          const group = new RegExp(
            String.raw`^\s*(?:a\s+month\s+|per\s+month\s+)?(?:for|per)\s+(?:every|each)\s+(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|fifty|hundred|a\s+dozen|dozen)\s+(users|seats|people|members)\b`,
            'i',
          ).exec(tail);
          if (group)
            plain = `Gives the ${named} as ${a.raw} for every ${group[1]!.toLowerCase()} ${group[2]!.toLowerCase()}; it is ${want.raw} for each user.`;
        }
      }
      if (!plain) continue;
      add(ctx, sub(s, a.index, a.index + a.raw.length + (tail.match(/^[^,;.]*/)?.[0].length ?? 0)), {
        kind: 'wrong-fact',
        severity: 'medium',
        plain,
        fact: fig.note,
        why: 'A buyer budgets on the wrong price, then feels misled at checkout.',
        fix: 'Show the price on the pricing page with its currency and period in the same line, such as "$12 per user per month".',
        check: 'figure',
      });
      break;
    }
  }
}

/** "Free for unlimited users", "unlimited seats on the free plan": a limit the brand sets, said to be none. */
const NO_LIMIT = new RegExp(
  String.raw`\bfree\s+(?:for|with)\s+(?:unlimited|any\s+number\s+of|as\s+many)\s+(?:users|people|members|seats|team\s+members)\b` +
    String.raw`|\bunlimited\s+(?:users|people|members|seats)\s+(?:on|in|with)\s+(?:the\s+|its\s+)?free\b` +
    String.raw`|\bfree\s+(?:plan|tier|version)\s+(?:has|have|comes\s+with)\s+no\s+(?:user|seat|member)\s+limit\b` +
    // Added after the twelfth review: "no cap on the number of users", "allows unlimited users", "unlimited users can
    // share the free plan".
    String.raw`|\bfree\s+(?:plan|tier|version)\s+(?:has|have|comes\s+with|puts|sets)\s+no\s+(?:cap|limit|ceiling|maximum)\s+(?:on|to)\s+(?:the\s+)?(?:number\s+of\s+)?(?:users|people|members|seats)\b` +
    String.raw`|\bfree\s+(?:plan|tier|version)\s+(?:allows|takes|supports|lets\s+in|has\s+room\s+for)\s+(?:unlimited|any\s+number\s+of|as\s+many)\s+(?:users|people|members|seats)\b` +
    String.raw`|\b(?:unlimited|any\s+number\s+of)\s+(?:users|people|members|seats)\s+(?:can\s+)?(?:share|use|join|sit\s+on)\s+(?:[A-Z][\w'’]*\s+)?(?:the\s+|its\s+)?free\s+(?:plan|tier|version)\b` +
    // Added after the fourteenth review: "the free plan has no cap on team size", "the free plan is unlimited".
    String.raw`|\bfree\s+(?:plan|tier|version)\s+(?:has|have|comes\s+with|puts|sets)\s+no\s+(?:cap|limit|ceiling|maximum)\s+(?:on|to)\s+(?:the\s+)?(?:team\s+size|size\s+of\s+(?:the|your)\s+team|how\s+many\s+(?:users|people|members)|seats|teammates)\b` +
    String.raw`|\bfree\s+(?:plan|tier|version)\s+(?:is|are)\s+(?:completely\s+|totally\s+|fully\s+)?unlimited\s*(?:[.;!]|$|\s+(?:for|on)\s+(?:team\s+size|users|people|members|seats))`,
  'i',
);
/** The free plan's limit in words, which the figure reader does not read alone: "teams of up to fifteen". */
const FREE_LIMIT_WORDS = new RegExp(
  String.raw`\bfree\s+(?:plan|tier|version)\b[^.;!?]{0,50}?\b(?:up\s+to|as\s+many\s+as|at\s+most|no\s+more\s+than|a\s+maximum\s+of)\s+(${NUMBER_WORDS_RE})\b(?!\s*(?:%|per\s?cent|percent|people|persons?|users?|seats?|members?))`,
  'i',
);
/** "The free plan has a cap of 15 members", "a team of eight is the most the free plan allows". Added after the fourteenth review. */
const FREE_LIMIT_CAP = new RegExp(
  String.raw`\bfree\s+(?:plan|tier|version)\b[^.;!?]{0,40}?\b(?:(?:a|its|the)\s+)?(?:(?:cap|limit|ceiling|maximum)\s+(?:of|is|sits\s+at)|capped\s+at|limited\s+to|tops\s+out\s+at|stops\s+at)\s+(${NUMBER_WORDS_RE}|\d+)\b(?!\s*(?:%|per\s?cent|percent|GB|MB|TB|projects?|boards?|files?|days?|months?))`,
  'i',
);
const FREE_LIMIT_MOST = new RegExp(
  String.raw`\b(?:a\s+team\s+of\s+|teams\s+of\s+|groups?\s+of\s+)?(${NUMBER_WORDS_RE}|\d+)\s+(?:(?:users|people|members|seats|teammates)\s+)?(?:is|are)\s+(?:the\s+)?(?:most|maximum|max|limit|cap)\b[^.;!?]{0,40}?\bfree\s+(?:plan|tier|version)\b`,
  'i',
);
export function checkNoLimit(ctx: Ctx, s: Span): void {
  if (!aboutBrand(ctx, s)) return;
  checkFreeLimitWords(ctx, s);
  const m = NO_LIMIT.exec(s.text);
  if (!m || negatedBefore(s.text, m.index)) return;
  const fig = ctx.facts.figures.find(
    (f) =>
      /\blimit\b/i.test(f.label) &&
      f.terms.some((t) => /^free\b/i.test(t)) &&
      amounts(f.value).some((a) => a.unit === 'number'),
  );
  if (!fig || ctx.out.some((f) => f.start <= s.start + m.index && s.start + m.index < f.end)) return;
  add(ctx, sub(s, m.index, m.index + m[0].length), {
    kind: 'wrong-fact',
    severity: 'medium',
    plain: `Says the free plan has no user limit.`,
    fact: fig.note,
    why: 'A team plans around a free plan it will outgrow, then feels misled when it has to pay.',
    fix: 'Say the free plan limit on the pricing page in one plain line.',
    check: 'figure',
  });
}

// "0.75%... no, it is 1%": a figure taken back in the words that follow is read with the clause it corrects.
const CORRECTION_WORD = String.raw`(?:no|sorry|actually|correction|wait|oops|rather|I\s+mean|make\s+that|scratch\s+that)`;
const CORRECTION_NEXT = new RegExp(String.raw`^\s*(?:\.{2,}|…|,|;|:|-)?\s*${CORRECTION_WORD}\b`, 'i');
const CORRECTION_TAIL = new RegExp(String.raw`(?:\.{2,}|…|,|;|:|-)\s*${CORRECTION_WORD}\s*[,:]?\s*$`, 'i');
const TO_END = /^.*?(?=[.!?;](?:\s|$)|$)/;
function withCorrection(s: Span, c: Span): Span {
  const at = c.end - s.start;
  if (s.text.slice(c.start - s.start, at) !== c.text) return c;
  const rest = s.text.slice(at);
  if (!CORRECTION_NEXT.test(rest) && !CORRECTION_TAIL.test(c.text)) return c;
  const more = TO_END.exec(rest)![0];
  if (!amounts(more).length) return c;
  return { text: c.text + more, start: c.start, end: c.end + more.length };
}

const KIND_FILLER = new Set(
  'annual yearly monthly total cost costs fee fees charge charges price prices pricing estimated approx approximately average underlying first year month rate rates amount typical about each account'.split(
    ' ',
  ),
);
const kindStem = (w: string) => w.replace(/(?:ment|ing|ed|es|s)$/, '');
function kindWords(text: string, plans: string[]): string[] {
  let t = text.toLowerCase();
  for (const p of plans) t = t.split(p.toLowerCase()).join(' ');
  return t
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 4 && !KIND_FILLER.has(w))
    .map(kindStem);
}
/** Whether a table cell's row or column names a kind of charge that this figure is not. */
function cellNamesOtherKind(ctx: Ctx, fig: Figure, s: Span): boolean {
  const plans = [...new Set(ctx.facts.figures.flatMap((g) => [...(g.scope ?? []), ...(g.plans ?? [])]))];
  // A total ("Fully managed total cost") has no kind of its own, so a row that names one kind is never the total.
  // The words the brand gave for the figure count as its own: "platform fee" for an "account charge".
  const own = new Set(kindWords(`${fig.label} ${fig.terms.join(' ')}`, plans));
  const row = s.row ?? '';
  const col = s.col!.slice(0, Math.max(0, s.col!.length - row.length)).trim();
  return [row, col].some((part) => {
    if (!/\b(?:fees?|costs?|charges?)\b/i.test(part)) return false;
    const words = kindWords(part, plans);
    return words.length > 0 && !words.some((w) => own.has(w));
  });
}

/** A table row named for the free plan, or for another plan the facts know, while this figure is a paid plan's. */
function rowNamesOtherPlan(ctx: Ctx, fig: Figure, row: string): boolean {
  const own = [...(fig.plans ?? []), ...(fig.scope ?? [])];
  const name = row.replace(/\s*\(.*$/, '').trim();
  const says = (w: string) => new RegExp(`(?<![A-Za-z0-9])${escapeRe(w)}(?![A-Za-z0-9+])`, 'i').test(name);
  if (own.some(says) || fig.terms.some((t) => t.length > 3 && says(t))) return false;
  if (/^(?:the\s+)?free\b/i.test(name)) return !/\bfree\b/i.test(`${fig.label} ${fig.terms.join(' ')}`);
  if (!own.length) return false;
  const others = ctx.facts.figures
    .flatMap((g) => [...(g.plans ?? []), ...(g.scope ?? [])])
    .filter((w) => !own.includes(w));
  return others.some(says);
}

export function checkFigures(ctx: Ctx, s: Span, schemeOnly = false): void {
  // "Fernhollow | £36" in a comparison table is another company's figure.
  if (otherFirmRow(ctx, s.row)) return;
  if (!schemeOnly) checkFreeClaims(ctx, s);
  if (!schemeOnly) checkBrandFree(ctx, s);
  // A scheme-wide figure such as the FSCS limit often sits in a "which protects ... up to" clause after the
  // scheme's name, so it is read across the whole sentence.
  const sentenceWide = ctx.facts.figures.some((f) => f.needs?.length);
  for (const c of sentenceWide
    ? [...priceClauses(s).map((x) => withCorrection(s, x)), s]
    : priceClauses(s).map((x) => withCorrection(s, x))) {
    if (rivalOnly(ctx, c)) continue;
    // The figure named most fully in the clause is read first: "custom orders carry a 2.5% trading fee" is about the
    // custom order fee, though "trading fee" is also a word of the instant fee.
    const longest = (f: Figure) => Math.max(0, ...ownHits(f, c.text).map((x) => x[0].length));
    for (const fig of [...ctx.facts.figures].sort((x, y) => longest(y) - longest(x))) {
      if (schemeOnly && !fig.needs?.length) continue;
      // Only a scheme-wide figure is read across the whole sentence; every other figure is read clause by clause.
      if (c === s && !fig.needs?.length) continue;
      // A number for one plan, product or place is read only where the sentence names it.
      if (fig.scope?.length && !scopeRe(fig).test(s.text) && (s.col || !headedBy(ctx, fig, s.start))) continue;
      // "Free | $0" in a plan table is the free plan's row, and "Team | $20" another plan's: a table row names whose
      // number it is, so a plan's figure is read only in its own row.
      if (s.col && s.row && rowNamesOtherPlan(ctx, fig, s.row)) continue;
      // "CFD Trading (Separate Account) | ... a 0.5% FX fee": a row or clause about another kind of account prices
      // that account, not the one the brand's figure is for.
      const kindHere = PRODUCT_KIND.exec(s.col ?? (s.text.includes('|') ? s.text.split('|')[0]! : c.text))?.[0];
      if (
        kindHere &&
        !new RegExp(`\\b${kindHere.slice(0, 4)}`, 'i').test(`${fig.label} ${fig.note} ${fig.terms.join(' ')}`)
      )
        continue;
      const pw = priceWords(fig);
      let m: RegExpExecArray | null | undefined = ownHits(fig, c.text)[0] ?? null;
      // "Free up to £500 a month, then 1%": the charge past a free limit is the fee that goes with that limit, even
      // when a common price word such as "charges" sits next to it.
      // A common price word wins over a limit the fee only shares by being the brand's one free limit.
      const word = pw.length ? anyWord(pw).exec(c.text) : null;
      const tier = m || fig.needs?.length ? undefined : tierMatch(ctx, fig, s, c, !!word);
      if (tier) m = tier;
      // "API limit is 100 requests per minute" names the "API rate limit" by part of its label and its unit.
      const byUnit = m || fig.needs?.length ? undefined : unitMatch(fig, c.text);
      if (byUnit) m = byUnit.m;
      const named0 = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)]);
      // "A flat 1% on every trade, regardless of how much you trade", "the fee does not drop with volume": a fee the
      // brand tiers by volume, said to be the same at any volume.
      if (
        !schemeOnly &&
        !fig.needs?.length &&
        tieredByVolume(fig) &&
        (m ||
          word ||
          ownHits(fig, s.text).length ||
          /\b(?:fees?|rates?|commissions?|charges?|pricing|costs?)\b/i.test(s.text))
      ) {
        const flat = FLAT_CLAIM.exec(c.text);
        const prior = ctx.out.some(
          (o) => o.check === 'figure' && o.fact === fig.note && o.start < s.end && s.start < o.end,
        );
        if (
          flat &&
          !prior &&
          !/\b(?:not|isn['’]t|never)\s+(?:a\s+)?(?:flat|fixed)\b/i.test(c.text) &&
          !amounts(c.text).some(
            (a) => a.unit === 'percent' && !amounts(fig.value).some((v) => v.unit === 'percent' && same(a, v)),
          )
        ) {
          add(ctx, claimSpan(c, [flat.index, flat.index + flat[0].length - 1]), {
            kind: 'wrong-fact',
            severity: 'high',
            ...(figureShaky(fig) ? { shaky: figureShaky(fig) } : {}),
            plain: `Says the ${named0} is the same at any volume.`,
            fact: fig.note,
            why: 'Customers who trade more think they pay as much as anyone else, and may choose a rival that looks cheaper.',
            fix: `Publish the ${named0} bands in one table, with the amounts each applies to, so assistants quote them.`,
            check: 'figure',
          });
          continue;
        }
      }
      m ??= word;
      // "Dealing Fees | ... / £11.95": in a table cell split into short clauses, the column names the figure.
      if (!m && s.col && ownHits(fig, s.col).length)
        m = Object.assign([''], { index: 0, input: c.text, groups: undefined }) as RegExpExecArray;
      if (!m) continue;
      // "Guaranteed to pay 3.8%" for a rate the brand says is variable.
      if (/\bvariable\b/i.test(`${fig.value} ${fig.note}`) && ownHits(fig, c.text).length) {
        const fixed = FIXED_CLAIM.exec(c.text);
        if (fixed && !negatedBefore(c.text, fixed.index)) {
          add(ctx, claimSpan(c, [ownHits(fig, c.text)[0]!.index!, fixed.index, fixed.index + fixed[0].length - 1]), {
            kind: 'wrong-fact',
            severity: 'high',
            // "Guaranteed" is a risky phrase in its own right; "fixed" is a wrong fact to fix.
            sure: /^guarantee/i.test(fixed[0]),
            ...(figureShaky(fig) ? { shaky: figureShaky(fig) } : {}),
            plain: `Says the ${named0} is ${/^guarantee/i.test(fixed[0]) ? 'guaranteed' : 'fixed'}.`,
            fact: fig.note,
            why: 'A variable rate can fall. Customers who are told it is fixed plan on a return they may not get.',
            fix: `Say next to the ${named0} that it is variable and can change.`,
            check: 'figure',
          });
          continue;
        }
      }
      // "Paid plans start at around $10": a starting price is the lowest plan price, and no other.
      if (!ownHits(fig, c.text).length && START_PRICE.test(c.text) && planPrices(ctx).includes(fig)) {
        const lowest = lowestPlanPrice(ctx);
        if (lowest && lowest !== fig) continue;
      }
      // "Annual management cost | £150 | £90" under "Fully Managed | Fixed Allocation": the row names the kind of charge
      // and the column only whose it is, so the cell is not the plan's fund costs. A row or column name that names a kind
      // of charge sharing no word with this figure's own name (plan names aside) prices something else.
      if (s.col && cellNamesOtherKind(ctx, fig, s)) continue;
      // "A 0.20% management fee" or "fund costs averaging 0.17%" is another charge, not the one on the fact sheet.
      if (!byUnit && !tier && !ownHits(fig, c.text).length) {
        const kind = /([a-z-]+)\s+(?:fees?|costs?|charges?)\b/i.exec(c.text)?.[1]?.toLowerCase();
        // "Each trade costs 1%" names the trading fee by its stem, so it is the same charge.
        const stem = kind?.replace(/(?:ing|es|s|e)$/, '');
        if (
          kind &&
          !/^(?:the|a|an|its|their|your|our|any|no|this|that|annual|yearly|monthly|total|one|flat|low|high|standard|lower|higher)$/.test(
            kind,
          ) &&
          !fig.label.toLowerCase().includes(kind) &&
          !(stem && stem.length >= 4 && fig.label.toLowerCase().includes(stem)) &&
          !ctx.brandRe.test(kind)
        )
          continue;
        // "GBP Bank Withdrawal | £1.95 flat fee": a clause that names another kind of money movement prices that, not
        // a buy or trading fee.
        const move =
          /\b(withdraw(?:al)?s?|deposits?|transfers?|payouts?|top[- ]?ups?|overdraft|atm|conversions?|staking|lending|borrowing|custody|inactivity)\b/i
            .exec(`${s.col ?? (s.text.includes('|') ? s.text.split('|')[0] : '')} ${c.text}`)?.[1]
            ?.toLowerCase()
            .replace(/(?:als?|s)$/, '');
        if (move && !fig.label.toLowerCase().includes(move) && !fig.terms.some((t) => t.toLowerCase().includes(move)))
          continue;
        // "Charges £5 for a replacement card" prices something else, not the "Plus plan price".
        const what = /\bfor\s+(?:a|an|the|each|every|your|any|one)\s+((?:[a-z-]+\s+){0,2}[a-z-]+)/i
          .exec(c.text)?.[1]
          ?.toLowerCase();
        const label = fig.label.toLowerCase();
        const stemOf = (w: string) => w.replace(/(?:ing|es|s|e)$/, '');
        if (
          what &&
          !what
            .split(/\s+/)
            .some(
              (w) => w.length >= 3 && (label.includes(w) || (stemOf(w).length >= 4 && label.includes(stemOf(w)))),
            ) &&
          !ctx.brandRe.test(what)
        )
          continue;
      }
      if (fig.needs?.length && !anyWord(fig.needs).test(s.text)) continue;
      // "A large parcel costs A$30" is about the large parcel price, never the small one, when the clause names one
      // figure's own words and not this one's.
      if (
        !namedIn(fig, c.text) &&
        ctx.facts.figures.some((g) => g !== fig && namedIn(g, c.text) && sharesPlace(g, fig))
      )
        continue;
      // When the sentence already wrongly says the brand is covered at all, the limit it quotes is beside the point.
      if (fig.needs?.length && ctx.out.some((f) => f.check === 'protection' && f.start < s.end && f.end > s.start))
        continue;
      // "Unlike FSCS deposit insurance, which pays up to £120,000" is the deposit limit, not the investment one.
      if (
        fig.needs?.length &&
        /\binvest/i.test(fig.label) &&
        /\bdeposits?\b/i.test(s.text) &&
        !/\binvest\w*|\bstocks\b|\bshares\b/i.test(s.text)
      )
        continue;
      // The investment limit (£85,000 per firm) is a different limit from the deposit one.
      if (fig.needs?.length && !/\binvest/i.test(fig.label)) {
        const next = ctx.answer.text.slice(s.end, nextSentenceEnd(ctx.answer.text, s.end));
        const part = ctx.facts.protection.flatMap((p) => p.partly ?? []);
        if (
          /\binvest\w*|\bstocks\b|\bshares\b|\bassets\b/i.test(s.text) ||
          /\binvestment\s+(?:cover|protection|limit)\b/i.test(next) ||
          (part.length && anyWord(part).test(s.text))
        )
          continue;
      }
      const want = amounts(fig.value)[0];
      if (!want) continue;
      // Every value the brand gives for this figure: a fee tiered by volume ("0.50% up to £10,000, 0.25% above"),
      // or a price in a second currency ("£62 (€70 in Ireland)"). An amount is compared with those in its own currency.
      const values = amounts(fig.value).filter((x) => x.unit === want.unit && !x.time === !want.time);
      const offset = c.start - s.start;
      // A price an answer ties to a place ("£12.99 a month in the UK") is compared only with this figure's value for
      // that place, and its currency must be that place's: "$9.99 in the UK" is wrong when the UK price is £9.99.
      const placeOf = (a: Amount) =>
        a.unit === 'money' && placed(fig) ? placeOfAmount(s.text, offset + a.index, a.raw.length) : undefined;
      const wantsFor = (a: Amount) => {
        // A region the brand prices by ("in the North West", "in Greater London") is matched by name first.
        const region =
          a.unit === 'money' && regionName(fig)
            ? regionOfAmount(ctx.facts.figures, s.text, offset + a.index, a.raw.length)
            : undefined;
        if (region) return regionName(fig) === region ? values : [];
        const where = placeOf(a);
        if (where) return localValues(fig, where).filter((x) => x.unit === want.unit && !x.time === !want.time);
        return values.filter(
          (v) => !currencyOf(a.raw) || !currencyOf(v.raw) || currencyOf(a.raw) === currencyOf(v.raw),
        );
      };
      const sameCurrency = (a: Amount, v: Amount) =>
        !currencyOf(a.raw) || !currencyOf(v.raw) || currencyOf(a.raw) === currencyOf(v.raw);
      // A clause that names this figure only by a common word such as "fee" or "costs" is about this figure only
      // when no other figure is named nearer the number, in this clause or earlier in the sentence.
      // In a table cell, the column and row names say what the cell is, as the words before a number do in a sentence.
      const ownHere =
        !!byUnit || !!tier || ownHits(fig, c.text).length > 0 || (!!s.col && ownHits(fig, s.col).length > 0);
      const all = amounts(c.text);
      // "A flat fee of £3" when the brand charges a percentage: a different way of charging, so a wrong fee.
      if (
        want.unit === 'percent' &&
        CHARGE_LABEL.test(fig.label) &&
        !amounts(fig.value).some((v) => v.unit === 'money') &&
        (ownHere || /\b(?:fees?|charges?|costs?)\b/i.test(c.text))
      ) {
        const flat = all.find(
          (a) =>
            a.unit === 'money' &&
            !ctx.usedAmounts.has(c.start + a.index) &&
            !historical(c.text, a, all) &&
            (/\b(?:flat|fixed|set)\s+(?:[\w-]+\s+){0,2}$/i.test(c.text.slice(Math.max(0, a.index - 24), a.index)) ||
              /^\s*(?:flat|fixed)\b/i.test(c.text.slice(a.index + a.raw.length))),
        );
        if (flat && !negatedBefore(c.text, flat.index) && inScope(ctx, fig, s.text, offset + flat.index, s.start)) {
          const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)]);
          add(ctx, claimSpan(c, [m.index, m.index + m[0].length - 1, flat.index, flat.index + flat.raw.length - 1]), {
            kind: 'wrong-fact',
            severity: 'high',
            sure: ownHere,
            plain: `Gives the ${named} as a flat ${flat.raw}.`,
            fact: fig.note,
            why: 'A flat fee and a percentage cost customers different amounts. Anyone sending more than a small sum pays more than the answer says.',
            fix: `Publish the ${named} as a percentage, with a worked example, on a page assistants can find.`,
            check: 'figure',
          });
          ctx.usedAmounts.add(c.start + flat.index);
          continue;
        }
      }
      // "Solo was $9 until August" or "down from 4.4% before September" gives an old value as old, which is right.
      const inClause = all.filter((a) => {
        if (!sameKind(a, want, all) || (a.unit === 'number' && a.value >= 1900 && a.value <= 2100 && want.value < 1900))
          return false;
        // In a table cell, only the cell's own numbers are read: "(£20k)" in the column's name is not a value.
        // A cell's clauses all keep the cell's start, so the clause is found in the cell's text to place the number.
        if (s.col && Math.max(0, s.text.indexOf(c.text)) + a.index < s.col.length) return false;
        // "(for < $10k monthly volume)", "under £500": a threshold says who a price applies to, it is not the price.
        if (
          s.col &&
          /(?:<|>|≤|≥|\b(?:under|over|below|above|less than|more than|up to))\s*$/i.test(
            c.text.slice(Math.max(0, a.index - 12), a.index),
          )
        )
          return false;
        // "1:1 & group", "16:9": a ratio is not a count or a length.
        // The clause may be cut at the colon, so the ratio is read in the whole sentence.
        const at = s.text.indexOf(c.text);
        const pre = at >= 0 ? s.text.slice(0, at + a.index) : c.text.slice(0, a.index);
        const post = at >= 0 ? s.text.slice(at + a.index + a.raw.length) : c.text.slice(a.index + a.raw.length);
        if (/\d\s*:\s*$/.test(pre) || /^\s*:\s*\d/.test(post)) return false;
        // "Fees on a £20,000 ISA", "£30k pot": a sum followed by what it is held in is a balance, not a price.
        if (
          a.unit === 'money' &&
          /^\s*(?:[\w-]+\s+){0,2}?(?:ISAs?|pots?|portfolios?|balances?|SIPPs?|pensions?|investments?|deposits?)\b/i.test(
            c.text.slice(a.index + a.raw.length),
          ) &&
          !/^\s*(?:a|an|per|each)\b/i.test(c.text.slice(a.index + a.raw.length))
        )
          return false;
        // "Bought in the iOS app, Solo costs £99.99 a year": the app stores set their own prices, so a price paid there
        // is not the brand's published price, and the line is handed back.
        if (a.unit === 'money' && /\b(?:app\s+store|apple|google\s+play|in-app|ios|android)\b/i.test(s.text))
          return false;
        // "UK shares attract 0.5% Stamp Duty Reserve Tax": a tax or levy the government takes is not the brand's charge.
        if (
          /\b(?:stamp\s+duty|SDRT|taxe?s?|levy|levies|VAT)\b/i.test(c.text) &&
          !/\b(?:stamp\s+duty|SDRT|tax|levy|VAT)\b/i.test(`${fig.label} ${fig.terms.join(' ')}`) &&
          /^\s*(?:\(\w+\)\s*)?(?:stamp\s+duty|SDRT|(?:[\w-]+\s+){0,3}taxe?s?\b|levy)/i.test(
            c.text.slice(a.index + a.raw.length),
          )
        )
          return false;
        // "2 TB of storage": a size is compared only with a number given in the same size unit, so "for one person" is
        // never the storage, and "adds 1 TB per extra user" is an add-on, not the allowance.
        const sizeWant = /\d\s*(KB|MB|GB|TB|PB)\b/i.exec(fig.value)?.[1]?.toUpperCase();
        if (sizeWant && a.unit === 'number') {
          const after = c.text.slice(a.index + a.raw.length);
          const unit = /^\s*(KB|MB|GB|TB|PB)\b/i.exec(after)?.[1]?.toUpperCase();
          if (unit !== sizeWant) return false;
          if (
            /^\s*[KMGTP]B\s+(?:of\s+\w+\s+)?(?:per|for\s+each|for\s+every)\s+(?:additional|extra|added|more|each|new)\b/i.test(
              after,
            ) ||
            /\b(?:adds?|plus|extra|additional|another)\s*$/i.test(c.text.slice(Math.max(0, a.index - 12), a.index))
          )
            return false;
        }
        // "Drops to 0.35% on the portion above £100k", against "0.75% on the first £100k": a rate for the part of a balance
        // past the band this figure is for belongs to the next band.
        if (
          a.unit === 'percent' &&
          /\b(?:first|up\s+to|under|below)\s+[£$€]?\s?\d/i.test(`${fig.label} ${fig.value}`) &&
          // The band is often named once for two rates: "drops to 0.35% on the portion above £100k (or 0.25% for ...)".
          /\b(?:portion|part|amount|balance|money|sums?|assets?)\s+(?:above|over|beyond|past|exceeding)\s+[£$€]?\s?\d/i.test(
            s.text,
          )
        )
          return false;
        // "0.30% a year, so on £30,000 this costs £90": a sum that is a published rate of a balance said in the line or
        // the question is a worked result, which the worked sums check reads, not a fee of its own.
        if (a.unit === 'money') {
          const bases = amounts(`${s.text} ${ctx.answer.question ?? ''}`).filter(
            (b) => b.unit === 'money' && b.value > a.value * 5,
          );
          // Only a bare published rate: "£36 (0.18%)" is itself a worked example, and an answer giving it for another
          // plan is the mistake to catch.
          const rates = ctx.facts.figures.flatMap((g) =>
            /[£$€]\s?\d[\d,.]*\s*\(\s*\d[\d.]*\s*%\s*\)/.test(g.value)
              ? []
              : amounts(g.value).filter((r) => r.unit === 'percent'),
          );
          if (bases.some((b) => rates.some((r) => Math.abs(b.value * (r.value / 100) - a.value) <= a.value * 0.01)))
            return false;
        }
        // "Each fund deal costs £7", against the share dealing charge: a deal of another kind of holding is another fee.
        const DEAL_OF =
          /\b(shares?|funds?|etfs?|bonds?|gilts?|options?|crypto|trusts?)\s+(?:deal|trade|dealing|purchase)/i;
        const ownDeal = DEAL_OF.exec(fig.label)?.[1]?.toLowerCase().replace(/s$/, '');
        const saidDeal = DEAL_OF.exec(c.text.slice(Math.max(0, a.index - 40), a.index))?.[1]
          ?.toLowerCase()
          .replace(/s$/, '');
        if (ownDeal && saidDeal && ownDeal !== saidDeal) return false;
        // "At £40,000 the account fee is 0.15%", against a fee for balances under £32,000: a sum on the scale of the band
        // the figure's name gives is a balance, not the fee.
        const edge =
          /\b(?:under|up\s+to|below|less\s+than|from|over|above|more\s+than)\s+([£$€]\s?\d[\d,]*(?:\.\d+)?\s*(?:k|m|mn|million|bn)?)/i.exec(
            fig.label,
          );
        const edgeValue = edge ? amounts(edge[1]!)[0]?.value : undefined;
        if (a.unit === 'money' && edgeValue && a.value >= edgeValue / 10 && a.value > want.value * 20) return false;
        // "£11.95 (shares/ETFs)": a tag in brackets after the number says which charge it is. When the tag names another
        // of the brand's figures and not this one, the number is that figure's to read.
        const tagAt = s.text.indexOf(c.text);
        const tag = /^\s*\(([^()]{2,30})\)/.exec(
          tagAt >= 0 ? s.text.slice(tagAt + a.index + a.raw.length) : c.text.slice(a.index + a.raw.length),
        )?.[1];
        if (tag) {
          const stems = tag
            .toLowerCase()
            .split(/[\s/,&+]+/)
            .map((w) => w.replace(/(?:es|s)$/, ''))
            .filter((w) => w.length >= 3);
          const names = (g: Figure) => stems.some((w) => new RegExp(`\\b${w}`, 'i').test(g.label));
          if (
            stems.length &&
            !names(fig) &&
            ctx.facts.figures.some((g) => g !== fig && names(g) && amounts(g.value)[0]?.unit === want.unit)
          )
            return false;
        }
        // "At £40,000 the fee is 0.15%", "With £40,000 invested,": a sum that sets the scene for a fee is a balance.
        if (
          a.unit === 'money' &&
          /(?:^|[.;:(|]\s*)(?:at|on|with|for)\s+(?:a|an|your)?\s*$/i.test(c.text.slice(0, a.index)) &&
          /^\s*(?:,|the\b|you\b|your\b|invested\b|in\s+(?:an?\s+)?(?:ISA|SIPP|pension|account)|of\s+(?:investments?|savings|assets))/i.test(
            c.text.slice(a.index + a.raw.length),
          )
        )
          return false;
        // "Account fee on £20,000: £4 a month": the sum a fee is charged on is a balance, not the fee.
        if (
          a.unit === 'money' &&
          /\b(?:fees?|charges?|costs?)\s+on\s+(?:a|an|your|the)?\s*$/i.test(c.text.slice(0, a.index))
        )
          return false;
        if (historical(c.text, a, all) || historical(s.text, { ...a, index: offset + a.index })) return false;
        // "$200/month ($2,400/year) on the Business plan": a sum followed by another plan's name, before any other
        // sum, is that plan's.
        const tail = s.text
          .slice(offset + a.index + a.raw.length)
          .replace(/\([^)]*\)/g, ' ')
          .split(/[£$€]\s?\d|\.\s/)[0]!;
        const planAfter = /\b(?:on|for|with)\s+(?:the\s+)?([A-Z][\w-]+)\s+(?:plan|tier|subscription)\b/.exec(tail)?.[1];
        if (
          planAfter &&
          !new RegExp(`\\b${planAfter}\\b`, 'i').test(
            `${fig.label} ${fig.terms.join(' ')} ${(fig.plans ?? []).join(' ')}`,
          )
        )
          return false;
        // "Dunlark offers $500 of free credit toward the Plus plan": credit or a discount is not the plan's price.
        if (
          a.unit === 'money' &&
          /^(?:\s*(?:to|-|\u2013)\s*[£$€]?\s?[\d,.]+)?\+?\s*(?:in|of|worth\s+of)?\s*(?:free\s+)?(?:credits?|discount|vouchers?)\b/i.test(
            c.text.slice(a.index + a.raw.length),
          )
        )
          return false;
        // "Cost for 10/month": a bare number after "for" is how many people, not a price.
        if (a.unit === 'number' && want.unit === 'money' && /\b(?:for|of)\s+$/i.test(c.text.slice(0, a.index)))
          return false;
        // "Isn't 1% any more", "doesn't charge 1%", "doesn't cost $10": a number the answer denies is not given.
        if (DENIED_AMOUNT.test(c.text.slice(0, a.index))) return false;
        // "Makers pay 0.10%" is the makers' rate, and "a 20% discount" is a discount: never another kind of figure.
        if (otherOwner(fig, c.text, a, s.text, offset + a.index)) return false;
        // "Free delivery over $35", "orders of $25 or more", "when you spend $50": a threshold or a limit, never a price.
        if (
          !fig.needs?.length &&
          !THRESHOLD_OK.test(fig.label) &&
          THRESHOLD_BEFORE.test(c.text.slice(0, a.index)) &&
          !PRICE_GOVERNS.test(c.text.slice(0, a.index))
        )
          return false;
        // "30 hours" is not "30 minutes", and "3 GB" is not "3 MB": a number said in another unit of the same kind is
        // read in the brand's unit, and a number said in a unit of another kind is not this figure.
        if (a.unit === 'number') {
          const mine = unitAfter(fig.value, want.index + want.raw.length);
          const theirs = unitAfter(c.text, a.index + a.raw.length);
          // "10 GB" is never a count of participants or seats.
          if (theirs && !mine && !/[a-z]/i.test(fig.value.slice(want.index + want.raw.length))) return false;
          if (mine && theirs) {
            if (mine.kind !== theirs.kind) return false;
            if (mine.size !== theirs.size && Math.abs(a.value * theirs.size - want.value * mine.size) < 1e-9)
              return false;
          }
        }
        // "3 or more people" is a number of people, never a count of something else the brand gives.
        if (
          a.unit === 'number' &&
          (/^\s*(?:or\s+(?:more|fewer)\s+)?(?:people|persons|users|members|seats|employees|teammates)\b/i.test(
            c.text.slice(a.index + a.raw.length),
          ) ||
            /\b(?:people|persons|users|members|seats|employees|teammates)$/i.test(a.raw)) &&
          !/\b(?:people|persons?|users?|members?|seats?|employees|participants|attendees|teammates|teams?|editors?|collaborators?|size|guests?|accounts?|free)\b/i.test(
            `${fig.label} ${fig.value} ${fig.terms.join(' ')} ${fig.note}`,
          )
        )
          return false;
        // "Estimated total annual cost: £88 to £94", "all-in": a total of several charges, never one of them.
        if (
          a.unit === 'money' &&
          /\btotal\s+(?:[\w-]+\s+)?(?:cost|costs|fees|charges|price|bill|spend)\b|\ball-in\b|\baltogether\b|\bin\s+all\b|\bcombined\b/i.test(
            c.text.slice(0, a.index),
          ) &&
          !/\btotal\b/i.test(fig.label)
        )
          return false;
        // "£115 to £145 a year in platform and dealing fees": two kinds of charge added together.
        if (
          a.unit === 'money' &&
          /^[^.;]{0,40}?\b(?:in|on|for)\s+(?:[\w-]+\s+)?[\w-]+\s+and\s+[\w-]+\s+(?:fees|charges|costs)\b/i.test(
            c.text.slice(a.index + a.raw.length),
          )
        )
          return false;
        // "£100 / year (~£8.33/mo)": the same price spread over the months, or added up over the year.
        if (
          a.unit === 'money' &&
          amounts(s.text).some(
            (b) =>
              b.unit === 'money' &&
              Math.abs(b.value - a.value) > 0.005 &&
              (Math.abs(a.value - b.value / 12) <= 0.01 || Math.abs(a.value - b.value * 12) <= 0.01 * a.value),
          )
        )
          return false;
        // "£13 / month (£12.99)": a near restatement in brackets beside the right price is handed back, not flagged.
        if (
          a.unit === 'money' &&
          /\(\s*~?$/.test(s.text.slice(0, Math.max(0, s.text.indexOf(c.text)) + a.index)) &&
          amounts(s.text).some(
            (b) => b.index < Math.max(0, s.text.indexOf(c.text)) + a.index && values.some((v) => same(b, v)),
          ) &&
          values.some((v) => Math.abs(a.value - v.value) <= 0.02 * v.value)
        )
          return false;
        // "0.15% [£30]", "(0.20%) | £40": a sum worked from the rate beside it, which is read on its own.
        if (
          a.unit === 'money' &&
          (/\d%(?:\s+[\w-]+){0,3}\s*\)?\s*[[(|]\s*~?$/.test(c.text.slice(0, a.index)) ||
            /^\s*[[(]\s*\d+(?:\.\d+)?%/.test(c.text.slice(a.index + a.raw.length)) ||
            (s.col && /\d(?:\.\d+)?%/.test(s.col)))
        )
          return false;
        // "Needed if you want 500 participants" is what a customer might want, not what the plan gives.
        if (
          /\b(?:if|when|should)\s+you\s+(?:want|need|expect|plan|require)\b(?![^,;]*\b(?:is|are|costs?|gives?|includes?)\b)/i.test(
            c.text.slice(0, a.index),
          )
        )
          return false;
        // "Pro \u2013 monthly via Apple App Store | £16.49" or "Pro + Notetaker bundle at £23.19": a price from an app store,
        // or for a bundle with something else, is not the brand's own published price for the plan.
        if (
          a.unit === 'money' &&
          /\b(?:app\s+store|google\s+play|play\s+store|in-app\s+purchases?|bundles?|bundled)\b/i.test(s.quote ?? s.text)
        )
          return false;
        // "6 days" or "a 30-day window" is a length of time, never a price or a charge.
        if (a.time && (want.unit === 'money' || CHARGE_LABEL.test(fig.label))) return false;
        // "€43" is compared with a euro price, and never with one the brand gives only in pounds. A price tied to a
        // place is never compared with a figure for another place.
        if (a.unit === 'money' && !wantsFor(a).length) return false;
        // "Plus yearly is $69.99" or "$89.99 a year" is the yearly price, not the monthly one, when the brand gives both.
        const said = a.unit === 'money' ? periodOfAmount(c.text, a) : undefined;
        const own = figurePeriod(fig);
        if (
          said &&
          own &&
          said !== own &&
          ctx.facts.figures.some(
            (g) =>
              g !== fig &&
              figurePeriod(g) === said &&
              periodStem(g) === periodStem(fig) &&
              localValues(g, placeOf(a)).length,
          )
        )
          return false;
        // "~£13.99 /user/mo inc. 20% VAT" for a price the brand gives before VAT is the same price with the tax added.
        const vat =
          a.unit === 'money'
            ? /\binc(?:l(?:uding|usive|\.)?|\.)?\s+(?:of\s+)?(?:(\d+(?:\.\d+)?)%\s+)?VAT\b/i.exec(s.text)
            : null;
        if (vat) {
          const rate = Number(vat[1] ?? 20) / 100;
          if (Math.abs(a.value - want.value * (1 + rate)) <= Math.max(0.01, want.value * (1 + rate) * 0.01))
            return false;
        }
        // "£165 a year" for a plan priced at £16.99 a month may be the price for paying yearly, which the brand did not
        // give: it is handed back unread. A yearly sum above twelve months, or a monthly one below a twelfth of the
        // year, cannot be a discount for paying ahead, so it is still read.
        const rateOf = periodIn(fig.value) ?? own;
        // Only a period right after the sum ("£165 a year", "£90/yr") says what the sum is for; "billed yearly" before it
        // says how it is paid.
        const per =
          a.unit === 'money'
            ? /^\s*(?:(?:a|an|per|each|every)\s+(month|year|annum)\b|\/\s*(mo|month|yr|year)\b)/i.exec(
                c.text.slice(a.index + a.raw.length),
              )
            : null;
        // In a table, "Annual cost" or "Monthly fee" over the column says what every sum under it is for.
        const colFor =
          s.col && a.unit === 'money'
            ? /\b(?:billed|paid|charged|billing)\s+(?:annually|yearly|monthly)\b/i.test(s.col)
              ? undefined
              : /\b(?:annual|annually|yearly|per\s+year|a\s+year|\/\s*yr)\b/i.test(s.col)
                ? 'year'
                : /\b(?:monthly|per\s+month|a\s+month|\/\s*mo)\b/i.test(s.col)
                  ? 'month'
                  : undefined
            : undefined;
        const sumFor = per ? (/^mo/i.test(per[1] ?? per[2] ?? '') ? 'month' : 'year') : colFor;
        // "Account fee: £48 a year" when the fee named here is £4 a month: another figure named in the clause gives
        // this sum once its period is turned into the one said. With no period said, twelve times a monthly figure
        // ("the £48 account fee") is read the same way.
        if (
          a.unit === 'money' &&
          ctx.facts.figures.some(
            (g) =>
              g !== fig &&
              ownHits(g, c.text).length > 0 &&
              periodIn(g.value) &&
              (sumFor ? periodIn(g.value) !== sumFor : periodIn(g.value) === 'month') &&
              amounts(g.value).some(
                (v) =>
                  v.unit === 'money' &&
                  sameCurrency(a, v) &&
                  Math.abs(a.value - (sumFor === 'month' ? v.value / 12 : v.value * 12)) <= 0.01 * Math.max(1, a.value),
              ),
          )
        )
          return false;
        // "The £48 account fee" for a fee of £4 a month: twelve months of it with no period said, handed back unread.
        if (
          a.unit === 'money' &&
          !sumFor &&
          rateOf &&
          Math.abs(a.value - (rateOf === 'month' ? want.value * 12 : want.value / 12)) <= 0.01 * Math.max(1, a.value)
        )
          return false;
        if (sumFor && rateOf && sumFor !== rateOf) {
          const monthly = sumFor === 'year' ? want.value * 12 : want.value / 12;
          if (sumFor === 'year' ? a.value <= monthly * 1.01 : a.value >= monthly * 0.99) return false;
        }
        // "Business+ | £11.80" under "Billed annually", "£12 when paying annually": the billing period named in the
        // sentence picks the price billed that way, when the brand gives both.
        const billed = billingSaid(s.text);
        if (
          billed &&
          own &&
          billed !== own &&
          ctx.facts.figures.some((g) => g !== fig && figurePeriod(g) === billed && periodStem(g) === periodStem(fig))
        )
          return false;
        if (!inScope(ctx, fig, s.text, offset + a.index, s.col ? undefined : s.start)) return false;
        // A table cell under "FX fee", or in a "Monthly price" row, is that thing, never a limit or a price of another
        // kind, whatever plan names its column. Plan names say whose it is, not what it is, so they are set aside.
        if (s.col) {
          // "Cost for 12/month", "Total for 10 users": a column of sums worked for a team, not a published price.
          // A total the brand itself publishes ("Fully managed total cost") is read in a "Total per year" row.
          if (
            /\b(?:for|of)\s+\d+\b|\b\d+\s+(?:users?|seats?|people|persons|members|employees)\b/i.test(s.col) ||
            (/\btotals?\b/i.test(s.col) && !(/\btotal\b/i.test(fig.label) && fig.scope?.length))
          )
            return false;
          const what = ctx.facts.figures
            .flatMap((g) => g.scope ?? [])
            .reduce((t, w) => t.replace(new RegExp(`(?<![A-Za-z0-9])${escapeRe(w)}(?![A-Za-z0-9+])`, 'g'), ' '), s.col);
          if (!ownHits(fig, what).length && ctx.facts.figures.some((g) => g !== fig && ownHits(g, what).length))
            return false;
          // "Whiteboards | 3 editable boards": a count in a row that does not name what this figure counts is another
          // count. A price may be named in many ways ("Monthly cost"), a count only by what it counts.
          if (a.unit === 'number' && !a.time && !ownHits(fig, what).length) return false;
          // "Monthly price" is a price and "Interest on cash" a rate: a cell is never read as a figure of another kind.
          const kinds = cellKinds(what);
          const own = cellKinds(fig.label).pop();
          if (kinds.length && own && !kinds.includes(own)) return false;
        }
        // "1 Year | 4.70%" is not the 3 year rate: a term said in the sentence picks the figure for that term.
        const terms = (t: string) =>
          [...t.matchAll(/\b(\d+|one|two|three|four|five)[\s-]+(year|yr|month)s?\b/gi)].map(
            (x) =>
              `${{ one: '1', two: '2', three: '3', four: '4', five: '5' }[x[1]!.toLowerCase()] ?? x[1]} ${x[2]!.toLowerCase().replace('yr', 'year')}`,
          );
        const saidTerms = terms(s.text.slice(0, offset + a.index));
        const figTerms = terms(fig.label);
        if (saidTerms.length && figTerms.length && !saidTerms.some((x) => figTerms.includes(x))) return false;
        // "0.25% Maker / 0.40% Taker": a rate named by the side of the trade right after it is that side's rate.
        if (
          /^\s*(?:makers?|takers?)\b/i.test(c.text.slice(a.index + a.raw.length)) &&
          !/\b(?:makers?|takers?)\b/i.test(`${fig.label} ${fig.terms.join(' ')}`)
        )
          return false;
        // "Plus saves £6 compared with Basic": a saving is a difference between two numbers, never a price.
        if (
          /\bsav(?:e|es|ed|ing)\s+(?:you\s+)?(?:of\s+)?(?:up\s+to\s+|about\s+|around\s+|roughly\s+)?$/i.test(
            c.text.slice(0, a.index),
          )
        )
          return false;
        // "You pay per seat at $10 per user" is already flagged as a way of charging the brand does not use; the
        // amount inside it is not blamed again on a plan price.
        const pos = s.start + offset + a.index;
        if (ctx.out.some((o) => o.check === 'product' && o.start <= pos && pos < o.end)) return false;
        if (!fig.needs?.length) {
          // "An overdraft of up to £500" is the overdraft, not a price, whatever plan the clause names.
          if (ownedElsewhere(fig, c.text, a)) return false;
          // "Taking out £300 would mean a £2 charge" works a sum through; neither sum is a published price.
          if (a.unit === 'money' && worked(s.text)) return false;
        }
        if (ownHere) return true;
        // "Free up to £200, after which a 2% fee applies" gives the charge past a limit, not this figure again.
        if (TIER_BEFORE.test(c.text.slice(0, a.index))) return false;
        const bound = boundTo(ctx, s.text, offset + a.index);
        return !bound || bound === fig;
      });
      // Two numbers in one clause, such as a price and a withdrawal limit, each belong to the figure named nearest them.
      const near = nearest(ctx, fig, c.text, inClause);
      // Like with like: a price said only with a common word such as "costs" is the brand's other price when it
      // matches one ("$99 a month" when Salon is $99), and a price "per seat" is a per-seat price, not a flat one.
      const priced = ctx.facts.figures.filter(
        (g) => g !== fig && !g.needs?.length && g.value && amounts(g.value)[0]?.unit === want.unit,
      );
      const per = countUnit(fig.value.slice(want.index + want.raw.length));
      const unitOfFig = (g: Figure) =>
        countUnit(g.value.slice(amounts(g.value)[0]!.index + amounts(g.value)[0]!.raw.length));
      const commonOnly = ownHits(fig, c.text).every((x) => GENERIC_FEE.test(x[0]));
      const like = (a: Amount) => {
        const unit = countUnit(c.text.slice(a.index + a.raw.length));
        // "$5 per extra 10,000 events on Growth" is the Growth overage, not the Growth price, though both name Growth.
        // "Custom orders: 1.5% trading fee" when "trading fee" is also the instant fee's word: the number is the
        // figure whose own words sit here and whose value it matches.
        if (ownHere && commonOnly && priced.some((g) => ownHits(g, c.text).length > 0 && same(a, amounts(g.value)[0]!)))
          return false;
        if (ownHere) return !unit || unit === per || !priced.some((g) => unitOfFig(g) === unit);
        if (priced.some((g) => same(a, amounts(g.value)[0]!))) return false;
        return !unit || unit === per || !priced.some((g) => unitOfFig(g) === unit);
      };
      const listed = byUnit
        ? byUnit.amounts.filter(
            (a) =>
              inScope(ctx, fig, s.text, offset + a.index, s.col ? undefined : s.start) &&
              !otherOwner(fig, c.text, a, s.text, offset + a.index),
          )
        : near.filter(like);
      const right = (a: Amount) =>
        wantsFor(a).some((w) => sameCurrency(a, w) && (same(a, w) || roughly(c.text, a, w, fig, all)));
      // "0.75%... no, it is 1%": a right figure taken back for a wrong one. The answer ends on the wrong one.
      const takenBack = listed.find(
        (a, i) =>
          !right(a) &&
          listed.slice(0, i).some((b) => right(b) && CORRECTED.test(c.text.slice(b.index + b.raw.length, a.index))),
      );
      const found = takenBack ? [takenBack] : listed;
      const others = ctx.facts.figures.some((g) => g !== fig && !g.needs?.length && ownHits(g, c.text).length > 0);
      // "Charged 2.9% from the first dollar" gives the right rate but drops the free allowance before it.
      const limit = tieredLimit(ctx, fig);
      const first = limit && found.some(right) ? FROM_FIRST.exec(c.text) : null;
      if (limit && first) {
        const feeName = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)]);
        add(ctx, claimSpan(c, [m.index, first.index + first[0].length - 1]), {
          kind: 'wrong-fact',
          severity: 'high',
          ...(figureShaky(fig) ? { shaky: figureShaky(fig) } : {}),
          plain: `Says the ${feeName} applies from the first ${/£|pound/i.test(limit.value) ? 'pound' : /€|euro/i.test(limit.value) ? 'euro' : 'dollar'}.`,
          fact: `${limit.note} ${fig.note}`,
          why: 'Customers think they pay on every amount, and may choose a rival that looks cheaper.',
          fix: `Publish the free allowance and the ${feeName} together, in one sentence, so assistants quote both.`,
          check: 'figure',
        });
        continue;
      }
      // "0.75% a month" for a fee charged at 0.75% a year: the right number over the wrong period, twelve times the cost.
      const yearlyRate = want.unit === 'percent' && (perYear(fig.note) ?? perYear(fig.label)) === 1;
      const shortPeriod = yearlyRate
        ? found
            .filter(right)
            .map((a) => ({
              a,
              p:
                RATE_PERIOD_AFTER.exec(c.text.slice(a.index + a.raw.length)) ??
                RATE_PERIOD_BEFORE.exec(c.text.slice(0, a.index)),
            }))
            .find((x) => x.p)
        : undefined;
      if (shortPeriod) {
        const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)]);
        const { a, p } = shortPeriod;
        const unit = (p!.groups!.unit ?? p!.groups!.adj ?? '').toLowerCase().replace(/ly$/, '').replace(/^dai$/, 'day');
        add(
          ctx,
          claimSpan(c, [
            m.index,
            m.index + m[0].length - 1,
            p!.index > 0 ? p!.index : a.index,
            a.index + a.raw.length + (p!.index > 0 ? 0 : p![0].length) - 1,
          ]),
          {
            kind: 'wrong-fact',
            severity: 'high',
            plain: `Gives the ${named} as ${a.raw} a ${unit}; it is ${want.raw} a year.`,
            fact: fig.note,
            why: 'Customers read the fee as many times what it is, and may choose a rival that looks cheaper.',
            fix: `Say the ${named} with its period, "${want.raw} a year", wherever it is published.`,
            check: 'figure',
          },
        );
        continue;
      }
      if (found.length && found.some(right)) {
        // "$39 a month" for a plan that cost $39 a month until a price rise and now costs $39 a month only when
        // billed annually: the answer may be quoting the old price. Worth a look, not a must-fix.
        const amb = found.find(
          (a) =>
            right(a) &&
            (fig.previous ?? []).some(
              (p) => amounts(p)[0] && same(a, amounts(p)[0]!) && currencyOf(amounts(p)[0]!.raw) === currencyOf(a.raw),
            ) &&
            annualOnly(fig.value, a) &&
            !ANNUAL_WORDS.test(s.text),
        );
        if (amb) {
          const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)]);
          add(ctx, claimSpan(c, [m.index, m.index + m[0].length - 1, amb.index, amb.index + amb.raw.length - 1]), {
            kind: 'out-of-date',
            severity: 'low',
            plain: `Gives ${amb.raw} for the ${named}, which was the old price and is now the price billed annually.`,
            fact: fig.note,
            why: 'Customers who pay monthly may expect the old price, then find a higher one at checkout.',
            fix: `Show the monthly and annual ${named} side by side, with the date the price changed.`,
            check: 'figure',
          });
        }
        continue;
      }
      if (!found.length || (!others && !takenBack && inClause.some(right))) continue;
      // "Smaller loans carry a representative APR of 24.9%" gives another published row of the same kind, not a
      // wrong one: a number that is the value of a sibling row, named with the same words, is right.
      const kin = (g: (typeof ctx.facts.figures)[number]) => {
        const key = (l: string) =>
          new Set(
            l
              .toLowerCase()
              .split(/[^a-z0-9]+/)
              .filter((w) => w.length > 2 && !/^(?:price|fee|rate|cost|the|and|for|have|has|per)$/.test(w)),
          );
        const a = key(fig.label);
        if (![...key(g.label)].some((w) => a.has(w))) return false;
        // "Non-profits get 50% off": two rows of one kind ("Startup discount", "Non-profit discount") for different
        // people. A sentence that names this row's people and not the other's is about this row only.
        const head = (l: string) => l.toLowerCase().split(/\s+/).pop();
        if (head(fig.label) !== head(g.label)) return true;
        const said = key(c.text.replace(/-/g, ' '));
        const own = key(fig.label.replace(/-/g, ' '));
        const theirs = key(g.label.replace(/-/g, ' '));
        const stems = (w: string) => [w, w.replace(/s$/, '')];
        const names = (ws: Set<string>, other: Set<string>) =>
          [...ws].some((w) => !other.has(w) && [...said].some((x) => stems(x).includes(w)));
        return !names(own, theirs) || names(theirs, own);
      };
      // A sibling row for another plan ("99.99% on Enterprise") does not excuse a number said of this one.
      // The sibling's value must hold in the place the answer names, in the same currency.
      if (
        found.every((a) =>
          ctx.facts.figures.some(
            (g) =>
              g !== fig &&
              kin(g) &&
              inScope(ctx, g, s.text, offset + a.index, s.col ? undefined : s.start) &&
              localValues(
                g,
                placeOf(a) ?? (placed(g) ? placeOfAmount(s.text, offset + a.index, a.raw.length) : undefined),
              ).some((v) => same(a, v) && sameCurrency(a, v)) &&
              (g.previous ?? []).every((p) => !amounts(p).some((v) => same(a, v))),
          ),
        )
      )
        continue;
      // "$12 per user per month" written as "$144 per user per year", or "$1,440 a year for ten users", is the
      // published price in another period or for a team, not a different price.
      const figPer = perYear(fig.value) ?? perYear(fig.note);
      // "A year of Pro costs $100" names a stretch, not a rate, so the stretch is left out when reading the period.
      const saidPer = perYear(c.text.replace(/\b(?:a|one)\s+(?:full\s+|whole\s+)?(?:year|month)\s+of\b/gi, ' '));
      // "A team of 10 on the Team plan would pay $120 a month in total": the price times the number of people.
      // "Pro is $10 per user, and the free plan covers up to 5 people": a limit in another clause is not a team.
      // "Two people cost £36/month and three cost £54/month": a later count that goes straight to "cost" is a team too.
      const moreTeams = teamSizes(s.text).length
        ? [
            ...s.text.matchAll(
              /\b(\d+|two|three|four|five|six|seven|eight|nine|ten)\s+(?:cost|costs|pay|would\s+cost)\b/gi,
            ),
          ]
            .map((x) => (/^\d/.test(x[1]!) ? Number(x[1]) : numberFromWords(x[1]!)))
            .filter((n): n is number => !!n && n > 1)
        : [];
      const team = [...teamSizes(s.text), ...moreTeams].filter(
        (n) =>
          !new RegExp(String.raw`\bup\s+to\s+(?:${n}|[a-z]+)\s+(?:people|users|members|seats|editors)\b`, 'i').test(
            s.text.replace(c.text, ' '),
          ) || teamSizes(c.text).includes(n),
      );
      if (
        team.length &&
        found.every((a) =>
          team.some((n) =>
            wantsFor(a).some(
              (w) =>
                Math.abs(a.value - w.value * n * (figPer && saidPer ? figPer / saidPer : 1)) <
                0.005 * Math.max(1, a.value),
            ),
          ),
        )
      )
        continue;
      // "A 7-person team is too big for the free plan": a team over the limit, not a limit of seven.
      if (
        /\blimit\b/i.test(fig.label) &&
        OVER_LIMIT.test(s.text) &&
        found.every((a) => a.unit === 'number' && a.value > want.value)
      )
        continue;
      // "Two people can use the free plan" or "Pro licences for eleven people cost $132": a team that fits under the
      // limit, or the team a price is for, is not the limit. Added after the fourteenth review.
      if (
        /\blimit\b/i.test(fig.label) &&
        /\b(?:people|persons?|users?|members?|seats?|teams?)\b/i.test(`${fig.value} ${fig.note}`) &&
        want.unit === 'number' &&
        found.every((a) => a.unit === 'number') &&
        (all.some((a) => a.unit === 'money') ||
          found.every(
            (a) =>
              a.value <= want.value &&
              !AT_MOST.test(c.text.slice(Math.max(0, a.index - 16), a.index)) &&
              !/\b(?:the\s+most|the\s+limit|the\s+cap|the\s+maximum|at\s+most|only)\b/i.test(
                c.text.slice(a.index, a.index + a.raw.length + 40),
              ),
          ))
      )
        continue;
      // "£80,000 above the FSCS limit": an amount past the limit, not the limit itself.
      if (
        /\b(?:limit|protection|cover|compensation|cap)\b/i.test(fig.label) &&
        // "If you hold 130,000 pounds in one deposit, 10,000 sits above the limit": the clause before the comma holds
        // only the sum held. Changed after the fourteenth review.
        (found.some((a) =>
          /^\s*(?:is\s+|would\s+be\s+|sits?\s+)?(?:above|over|beyond|past|in\s+excess\s+of|outside)\s+(?:the|its|this|that)\b/i.test(
            c.text.slice(a.index + a.raw.length),
          ),
        ) ||
          /\b(?:above|over|beyond|past|in\s+excess\s+of|outside)\s+(?:the|its|this|that)\s+(?:[\w£$€,.]+\s+){0,3}?(?:limit|cap)\b/i.test(
            s.text,
          )) &&
        found.every(
          (a) =>
            /^\s*(?:is\s+|would\s+be\s+|sits?\s+)?(?:above|over|beyond|past|in\s+excess\s+of|outside)\s+(?:the|its|this|that)\b/i.test(
              c.text.slice(a.index + a.raw.length),
            ) ||
            /\b(?:with|has|have|holds?|holding|keeps?|keeping|saves?|saving|puts?\s+in)\s+(?:about\s+|around\s+|some\s+)?$/i.test(
              c.text.slice(0, a.index),
            ),
        )
      )
        continue;
      // "Savings of £90,000 sit fully inside the FSCS limit": an amount held below the limit, not the limit itself.
      if (
        /\b(?:limit|protection|cover|compensation|cap)\b/i.test(fig.label) &&
        UNDER_LIMIT.test(s.text) &&
        found.every((a) => a.unit === want.unit && a.value < want.value)
      )
        continue;
      // "A joint account is covered up to £240,000": a protection limit counted once for each holder.
      if (
        /\b(?:limit|protection|cover|compensation|guarantee)\b/i.test(fig.label) &&
        /\b(?:joint|couples?|each\s+(?:holder|person|of\s+you|account\s+holder)|two\s+(?:people|holders|names|of\s+you)|both\s+(?:of\s+you|holders))\b/i.test(
          s.text,
        ) &&
        found.every(
          (a) =>
            Math.abs(a.value - 2 * want.value) < 0.005 * Math.max(1, a.value) || Math.abs(a.value - want.value) < 1e-9,
        )
      )
        continue;
      // "Over two years, Pro comes to $288 per user": the published price for every period in the stretch named.
      // "Six months of Pro for three users is $216": the stretch times the people named, when one team is named.
      const years = figPer ? spanYears(s.text) : undefined;
      const heads = team.length === 1 && /\bper\s+(?:user|seat|person|member)\b/i.test(fig.note) ? team[0]! : 1;
      if (
        figPer &&
        years &&
        figPer * years > 1 &&
        found.every(
          (a) =>
            Math.abs(a.value - want.value * figPer * years * heads) < 0.005 * Math.max(1, a.value) ||
            Math.abs(a.value - want.value * figPer * years) < 0.005 * Math.max(1, a.value),
        )
      )
        continue;
      if (figPer && saidPer && figPer !== saidPer) {
        const heads = [
          1,
          ...amounts(s.text)
            .filter((a) => a.unit === 'number' && a.value > 1 && a.value < 10000)
            .map((a) => a.value),
        ];
        const tens = /\bteam\s+of\s+(\w+)\b/i.exec(s.text)?.[1];
        const word = tens ? NUMBER_WORDS.indexOf(tens.toLowerCase()) : -1;
        if (word > 1) heads.push(word);
        if (
          found.every((a) =>
            heads.some((n) => Math.abs(a.value - (want.value * figPer * n) / saidPer) < 0.005 * Math.max(1, a.value)),
          )
        )
          continue;
      }
      // "$12 a month, which works out at $144 a year" or "or $15 billed monthly": another period or billing
      // option next to the right figure is not a wrong figure.
      // "An effective fee of 0.96% on £5,000" is the customer's own sum, not the published rate.
      if (/\beffective(?:ly)?\b|\bequivalent\s+to\b|\bworks?\s+out\b/i.test(c.text)) continue;
      const rightInSentence = amounts(s.text).some(
        (a) => a.unit === want.unit && Math.abs(a.value - want.value) < 1e-9,
      );
      if (
        rightInSentence &&
        /\b(?:per\s+(?:year|annum)|a\s+year|annually|yearly|billed\s+monthly|month[- ]to[- ]month|works?\s+out|in\s+total)\b/i.test(
          c.text,
        )
      )
        continue;
      // The number nearest the figure's own words in the clause is the one said for it: "returns of 7% with a platform
      // fee of 0.60%" gives the fee as 0.60%.
      const label: readonly [number, number] = [m.index, m.index + m[0].length];
      const a = [...found]
        .sort((x, y) => gapTo(x, label) - gapTo(y, label))
        .find((x) => !ctx.usedAmounts.has(c.start + x.index));
      if (!a) continue;
      // "30" from "a 30-day trial" is shown as "30 days", in the unit the brand's own figure uses.
      const unitWord = /\b(day|week|month|year|user|seat)s?\b/i.exec(fig.value)?.[1];
      const timeShown = a.time
        ? `${a.raw.replace(/[\s-]*(?:day|week|month|year)s?$/i, '')} ${a.time}${a.value === 1 ? '' : 's'}`
        : '';
      // A unit the brand wrote after its number, such as "requests per minute", is kept with the number shown.
      const phrase = fig.value.slice(want.index + want.raw.length).trim();
      // "Around $60" and "$45-$60" are shown as the answer said them.
      const end = rangeEnd(c.text, a, all);
      // "£0 to £1,000,000" where £1,000,000 is another of the brand's figures, such as the most a saver takes, is a range
      // for that figure, not this one.
      if (
        end &&
        [a, end].some((x) => ctx.facts.figures.some((g) => g !== fig && amounts(g.value).some((v) => same(x, v))))
      )
        continue;
      // "Roughly £160 to £200 a year" around a published £180 a year: a loose range that holds a right value is not
      // wrong, so it is handed back unread.
      if (
        end &&
        a.unit === 'money' &&
        ctx.facts.figures.some((g) =>
          amounts(g.value).some(
            (v) =>
              v.unit === 'money' && Math.min(a.value, end.value) <= v.value && v.value <= Math.max(a.value, end.value),
          ),
        )
      )
        continue;
      // "Anything over £85,000" names the amount past a limit: the limit is shown without "over".
      const hedge =
        /\b(?:limit|cover|protection|cap)\b/i.test(fig.label) &&
        /^(?:over|above|more\s+than|beyond)$/i.test(hedgeOf(c.text, a) ?? '')
          ? undefined
          : hedgeOf(c.text, a);
      const ownUnit = a.unit === 'number' ? unitAfter(c.text, a.index + a.raw.length) : undefined;
      const shown = end
        ? `${(end.index < a.index ? end : a).raw} to ${(end.index < a.index ? a : end).raw}`
        : timeShown ||
          // "30 hours" is shown as the answer said it, never in the brand's unit as "30 minutes".
          (ownUnit ? `${a.raw}${/^\s/.test(c.text.slice(a.index + a.raw.length)) ? ' ' : ''}${ownUnit.word}` : '') ||
          // "45 a month" for a price is shown as the answer said it, never as "45 months".
          (a.unit === 'number' && want.unit === 'money'
            ? `${a.raw}${/^\s*(?:(?:a|an|per|each|every)\s+[a-z]+|\/\s*[a-z]+)/i.exec(c.text.slice(a.index + a.raw.length))?.[0] ?? ''}`
            : '') ||
          (a.unit !== 'number' || /[a-z]/i.test(a.raw)
            ? a.raw
            : /^[a-z]/i.test(phrase) && !unitWord
              ? `${a.raw} ${phrase}`
              : unitWord
                ? `${a.raw} ${unitWord}${a.value === 1 ? '' : 's'}`
                : a.raw);
      const old = (fig.previous ?? []).map((v) => amounts(v)[0]).some((p) => p && same(a, p));
      // A wrong or old price, fee, rate or limit is a must-fix: customers act on the number. An old count, such as a
      // trial length, should be fixed.
      const before = ctx.out.length;
      const where = placeOf(a);
      const named = `${labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)])}${where && !figurePlace(fig) && placeParts(fig.value).some((x) => x.place && samePlace(x.place, where)) ? ` in ${placeTitle(where.index)}` : ''}`;
      // "About £50" is shown with its hedge, so the finding says what the answer said.
      // "Three people" at the start of a sentence is shown mid-sentence as "three people".
      const shownMid =
        a.unit === 'number' && /^[A-Z][a-z]+\b/.test(shown) && numberFromWords(shown.split(/\s+/)[0]!.toLowerCase())
          ? shown[0]!.toLowerCase() + shown.slice(1)
          : shown;
      const said = !end && hedge && a.unit !== 'number' ? `${hedge} ${shownMid}` : shownMid;
      // A thing the brand includes for nothing, such as delivery, said to cost money.
      const thing = fig.terms.find(
        (t) => t.toLowerCase() === named.replace(/\s+(?:price|fee|cost|charge)$/i, '').toLowerCase(),
      );
      const flatToo = tieredByVolume(fig) ? FLAT_CLAIM.exec(s.text) : null;
      // "Six months of Plus costs £36": a total over a stretch of time is reported as a total, with the right sum.
      const total =
        figPer &&
        years &&
        figPer * years > 1 &&
        !perYear(c.text.replace(STRETCH, ' ').replace(STRETCH_OF, ' ')) &&
        a.unit === 'money'
          ? want.value * figPer * years * heads
          : 0;
      // "A team of ten on Pro pays $100 a month": the price for a team, with the right sum for that team.
      const teamOf =
        !total && team.length === 1 && a.unit === 'money' && /\bper\s+(?:user|seat|person|member)\b/i.test(fig.note)
          ? team[0]!
          : 0;
      // "About $1,000 a year for a ten-person team" against $12 per user per month: the team's price for that period.
      const otherPeriod = teamOf && figPer && saidPer && saidPer !== figPer ? saidPer : 0;
      const teamSum = want.raw.replace(
        /\d[\d,]*(?:\.\d+)?/,
        ((want.value * teamOf * (otherPeriod ? figPer! / otherPeriod : 1)) as number).toLocaleString('en-GB'),
      );
      const periodSaid = otherPeriod === 1 ? ' a year' : otherPeriod === 12 ? ' a month' : '';
      const sum = want.raw.replace(
        /\d[\d,]*(?:\.\d+)?/,
        Number.isInteger(total) ? total.toLocaleString('en-GB') : total.toFixed(2),
      );
      const plain = total
        ? `Gives the total for the ${named.replace(/\s+(?:price|fee|cost|charge)$/i, '')} as ${said}; at the published price it comes to ${sum}.`
        : teamOf
          ? `Gives the price for a team of ${teamOf} on the ${named.replace(/\s+(?:price|fee|cost|charge)$/i, '')} as ${said}${periodSaid}; at the published price it comes to ${teamSum}${periodSaid}.`
          : old
            ? `Gives the old ${named} of ${said}.`
            : want.value === 0 && want.unit === 'money' && thing
              ? `Says ${thing} costs ${said}.`
              : flatToo
                ? `Gives the ${named} as a flat ${said}, though it falls with volume.`
                : limit && FROM_FIRST.test(s.text)
                  ? `Gives the ${named} as ${said}, with no free allowance.`
                  : !ownHere && START_PRICE.test(c.text) && lowestPlanPrice(ctx) === fig
                    ? `Gives the lowest price, the ${named}, as ${said}.`
                    : `Gives the ${named} as ${said}.`;
      // Must fix only on a clean read: an exact old figure the page marks as old, or a price in the same currency as
      // the brand's own for a plan the clause names in the brand's words.
      const named1 = !byUnit && !tier && ownHits(fig, c.text).length > 0;
      const cur = currencyOf(a.raw);
      const exactOld = old && !hedge && !end && a.unit !== 'number';
      const samePrice =
        !old &&
        want.unit === 'money' &&
        a.unit === 'money' &&
        !!cur &&
        values.some((v) => currencyOf(v.raw) === cur) &&
        named1;
      // "Kestrova charges 1% per trade" when the brand's one percentage fee is 0.5%: no other fee it could mean.
      const pctFees = ctx.facts.figures.filter(
        (g) =>
          !g.needs?.length &&
          /\b(?:fee|commission|charge)\b/i.test(g.label) &&
          amounts(g.value).some((v) => v.unit === 'percent'),
      );
      const samePct =
        !old &&
        !hedge &&
        want.unit === 'percent' &&
        a.unit === 'percent' &&
        pctFees.length === 1 &&
        pctFees[0] === fig &&
        !fig.scope?.length &&
        (named1 || /\b(?:charges?|charging|takes?|taking|fees?|commission)\b/i.test(c.text));
      const shaky =
        figureShaky(fig, exactOld) ??
        (a.unit === 'number' && want.unit === 'money'
          ? 'The answer gives this number with no currency, so it may not be a price at all.'
          : undefined);
      add(
        ctx,
        claimSpan(c, [
          m.index,
          m.index + m[0].length - 1,
          a.index,
          a.index + a.raw.length - 1,
          ...(end ? [end.index, end.index + end.raw.length - 1] : []),
        ]),
        {
          kind: old ? 'out-of-date' : 'wrong-fact',
          severity: !old || a.unit !== 'number' ? 'high' : 'medium',
          sure: exactOld || samePrice || samePct,
          ...(shaky ? { shaky } : {}),
          plain,
          fact: fig.note,
          why: old
            ? 'The figure was right once. Customers who rely on it make decisions on numbers that no longer apply.'
            : 'A wrong number changes the decision a customer makes, and an old fee or limit makes the brand look careless.',
          fix: `Publish the current ${named} with the date it applies from.`,
          check: 'figure',
        },
      );
      if (ctx.out.length > before) for (const x of end ? [a, end] : [a]) ctx.usedAmounts.add(c.start + x.index);
    }
  }
}

/** A denial just before a number: "not $10", "isn't 1%", "doesn't charge 1%", "won't cost you $10". */
const DENIED_AMOUNT =
  /(?:\b(?:not|never|no\s+longer)|n['’]t)\s+(?:(?:charge|cost|take|ask\s+for|be|just|exactly|quite|really)\s+)?(?:you\s+)?(?:only\s+)?$/i;

/**
 * An exact old price said beside the thing it is for, when the answer names the thing in its own words: "Appointments
 * cost £35" for a "Single video GP appointment price" of £29 that was £35. Only an exact old value counts, in the same
 * currency, that is not the current value of this or any other figure, and only when the answer does not call it old.
 */
export function checkOldByNoun(ctx: Ctx, s: Span): void {
  const found = amounts(s.text).filter((a) => a.unit === 'money' && !ctx.usedAmounts.has(s.start + a.index));
  if (!found.length) return;
  const current = ctx.facts.figures.flatMap((g) => amounts(g.value));
  for (const fig of ctx.facts.figures) {
    const olds = (fig.previous ?? []).map((v) => amounts(v)[0]).filter((x): x is Amount => !!x && x.unit === 'money');
    if (!olds.length) continue;
    // The thing priced: a plain lower-case word just before "price", "fee" or "cost" in the label, never a plan name.
    const noun = /(?:^|\s)([a-z][a-z-]{4,})\s+(?:price|fee|cost|charge)s?\b/.exec(fig.label)?.[1];
    if (
      !noun ||
      VAGUE_WORDS.test(noun) ||
      /^(?:monthly|annual|yearly|weekly|daily|standard|basic|premium|single|first)$/.test(noun)
    )
      continue;
    const named = new RegExp(`\\b${escapeRe(noun)}(?:s|es)?\\b`, 'i');
    if (!named.test(s.text)) continue;
    for (const a of found) {
      const old = olds.find((o) => same(a, o) && currencyOf(o.raw) === currencyOf(a.raw));
      if (!old || current.some((v) => same(a, v)) || historical(s.text, a)) continue;
      const before = ctx.out.length;
      add(ctx, claimSpan(s, [a.index, a.index + a.raw.length - 1, named.exec(s.text)!.index]), {
        kind: 'out-of-date',
        severity: 'high',
        sure: true,
        plain: `Gives the old ${labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)])} of ${a.raw}.`,
        fact: fig.note,
        why: 'The figure was right once. Customers who rely on it make decisions on numbers that no longer apply.',
        fix: `Publish the current ${labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)])} with the date it applies from.`,
        check: 'figure',
      });
      if (ctx.out.length > before) ctx.usedAmounts.add(s.start + a.index);
    }
  }
}
