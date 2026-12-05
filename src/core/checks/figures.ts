import type { BrandFacts, Figure } from '../types.js';
import { labelWords, placeMentions, placesIn, placeTitle } from '../variants.js';
import { amounts, anyWord, countsOf, clauses, escapeRe, hasNegation, inDays, labelMidSentence, negatedBefore, NUMBER_WORDS_RE, numberFromWords, type Amount, type Span } from '../text.js';
import { type Ctx, aboutBrand, add, claimSpan, pieces, rivalOnly, sub } from './context.js';
import { nextSentenceEnd } from './status.js';

/**
 * The clauses of a sentence as a price is said in them. A short lead-in with no number is read with the number
 * after it ("**Clinic:** $45", "For Group, you're looking at $150"), and a plan named in brackets after a number
 * is read with it ("tops out at $150 a month (Group)").
 */
// "Has returned 7% a year and the platform fee is 0.60%": "and" before a new subject starts a clause of its own.
export const AND_NEW_SUBJECT = /\s+and\s+(?=(?:the|its|their|your|our|his|her)\s+[a-z])/gi;

export function priceClauses(s: Span): Span[] {
  const priced = (x: Span) => amounts(x.text).some((a) => a.unit !== 'number' || !!a.time || !!a.rate);
  // Each number belongs to the nearest label in its own clause, so a clause with a number on each side of "and the
  // ..." is read as two clauses.
  const parts = clauses(s).flatMap((x) => {
    const out: Span[] = [];
    let from = 0;
    for (const m of x.text.matchAll(AND_NEW_SUBJECT)) {
      const left = { text: x.text.slice(from, m.index), start: x.start + from, end: x.start + m.index! };
      const rest = x.text.slice(m.index! + m[0].length);
      if (!priced(left) || !priced({ text: rest, start: 0, end: rest.length })) continue;
      out.push(left);
      from = m.index! + m[0].length;
    }
    if (!out.length) return [x];
    out.push({ text: x.text.slice(from), start: x.start + from, end: x.end });
    return out;
  });
  const short = (x: Span, n: number) => x.text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length <= n && !priced(x);
  const out: Span[] = [];
  for (let i = 0; i < parts.length; i++) {
    let c = parts[i]!;
    if (!priced(c)) {
      out.push(c);
      continue;
    }
    const prev = parts[i - 1];
    const sep = s.text.slice(prev ? prev.end - s.start : 0, c.start - s.start).replace(/^\**/, '');
    if (prev && short(prev, 5) && (/^\s*:/.test(sep) || (/^\s*,/.test(sep) && /^\W*(?:for|on|with|at|in|under)\s/i.test(prev.text)))) {
      // A list marker or bold before the lead-in is layout: "- **Clinic:** $45" is quoted from "Clinic".
      const from = prev.start + Math.max(0, prev.text.search(/[A-Za-z0-9£$€]/));
      c = { text: s.text.slice(from - s.start, c.end - s.start), start: from, end: c.end };
    }
    const next = parts[i + 1];
    if (next && short(next, 3) && /^\s*\($/.test(s.text.slice(c.end - s.start, next.start - s.start))) {
      const close = s.text.indexOf(')', next.end - s.start);
      const end = close >= 0 ? s.start + close + 1 : next.end;
      c = { text: s.text.slice(c.start - s.start, end - s.start), start: c.start, end };
    }
    out.push(c);
  }
  return out;
}

// "Text reminders are free", "cost nothing", "come at no extra cost", "are included free of charge", "won't cost
// you a penny": something said to be free. Read after the thing's own words.
export const FREE_AFTER = new RegExp(
  String.raw`^\s*(?:(?:on|in|with|for)\s+(?:every|all|each|any|the|your)\s+(?:\w+\s+)?` +
    String.raw`(?:plans?|tiers?|accounts?)\s+` +
    String.raw`|(?:with|at|through|via|from|on)\s+[A-Z][\w-]*(?:['’]s)?(?:\s+[A-Z][\w-]*)?\s+` +
    String.raw`|(?:also|always|still|now|currently|generally|usually|actually|themselves|itself)\s+)?` +
    String.raw`(?:(?:is|are|comes?|come|it['’]s|they['’]re|remains?|stays?)\s+` +
    String.raw`(?:completely\s+|totally\s+|entirely\s+|always\s+|also\s+|still\s+|100%\s+|actually\s+)?` +
    String.raw`(?:(?:commission|fee|charge|cost)[- ]free\b` +
    String.raw`|free(?!\s+to\s+(?:download|install|sign|join|try|start|set\s+up))(?:\s+of\s+charge)?` +
    String.raw`|at\s+no\s+(?:extra\s+|additional\s+)?(?:cost|charge)|on\s+the\s+house|complimentary` +
    String.raw`|included\s+(?:at\s+no\s+(?:extra\s+|additional\s+)?(?:cost|charge)|for\s+free` +
    String.raw`|free(?:\s+of\s+charge)?))|costs?\s+(?:you\s+)?(?:nothing|zero|\$0|£0|€0)` +
    String.raw`|(?:won['’]t|doesn['’]t|don['’]t|do\s+not|does\s+not|will\s+not|shouldn['’]t)\s+cost\s+` +
    String.raw`(?:you\s+)?(?:anything|a\s+(?:penny|cent|thing|dime)|extra)` +
    String.raw`|(?:for\s+free|free\s+of\s+charge|at\s+no\s+(?:extra\s+|additional\s+)?(?:cost|charge)))` +
    String.raw`(?![\w-])`,
  'i',
);
// "Free text reminders", "no charge for text reminders", "you don't pay anything for text reminders": the same
// said before the thing's own words.
export const FREE_BEFORE = new RegExp(
  String.raw`(?:\b(?:free|unlimited\s+free|complimentary)` +
    String.raw`|\bno\s+(?:extra\s+)?(?:charge|fee|cost)\s+(?:for|on)` +
    String.raw`|\b(?:don['’]t|do\s+not|won['’]t|never)\s+pay\s+(?:anything\s+|extra\s+)?(?:for|on)` +
    String.raw`|\bwithout\s+paying\s+(?:anything\s+|extra\s+)?for)\s+(?:(?:the|your|its|any|all|their)\s+)?$`,
  'i',
);
// A free claim with a limit or a period is about something else: a trial, a first amount, an allowance.
export const FREE_LIMITED = new RegExp(
  String.raw`\b(?:up\s+to|first|trial|until|during|below|under|introductory|promo\w*|discount\w*|students?` +
    String.raw`|non-?profits?|charities|allowance|in-?network|partner|out\s+of\s+network` +
    String.raw`|own\s+(?:ATMs?|branches|network)` +
    String.raw`|for\s+(?:the\s+)?(?:first\s+)?(?:\w+\s+)?(?:days?|weeks?|months?))\b`,
  'i',
);

/** "Text reminders are free" when the brand charges for them: a price or fee said to be nothing. */
export function checkFreeClaims(ctx: Ctx, s: Span): void {
  for (const c of priceClauses(s)) {
    if (rivalOnly(ctx, c) || FREE_LIMITED.test(c.text)) continue;
    for (const fig of ctx.facts.figures) {
      const want = amounts(fig.value)[0];
      // "$6 under $50 ... free at $80 or more": a price that is free in one of its bands can be called free.
      if (fig.needs?.length || !want || want.value <= 0 || (want.unit !== 'money' && want.unit !== 'percent') || LIMIT_LABEL.test(fig.label) || /\bfree\b/i.test(fig.label) || /\bfree\b/i.test(fig.value)) continue;
      if (fig.scope?.length && !scopeRe(fig).test(s.text)) continue;
      if (!/\b(?:price|pricing|cost|fee|charge|commission|subscription)\b/i.test(fig.label)) continue;
      // "Trading on Kestrova is free", "trades are free", "transfers are free": a fee is named by what it is charged on, too.
      const feeThing = /^(.+?)\s+(?:fee|commission|charge)$/i.exec(fig.label)?.[1];
      // Other ways to name what the fee is charged on: "sending money abroad" is a transfer, "buying and selling" is trading.
      const THING_SAID: Record<string, string> = { transfer: 'sending\\s+money(?:\\s+(?:abroad|overseas|internationally))?|money\\s+transfers?', trad: 'buying\\s+(?:and|or)\\s+selling' };
      const thingKey = feeThing?.toLowerCase().replace(/ing$/, '');
      const thingSrc = feeThing && !/^(?:monthly|annual|yearly|account|service|platform|setup|set-up|late|exit|entry)$/i.test(feeThing) ? `|\\b${escapeRe(thingKey!)}(?:e|es|s|ing)?\\b${THING_SAID[thingKey!] ? `|\\b(?:${THING_SAID[thingKey!]})\\b` : ''}` : '';
      for (const m of c.text.matchAll(new RegExp(`${ownRe(fig).source}${thingSrc}`, 'gi'))) {
        const [from, to] = pieces(c).find(([a, b]) => m.index! >= a && m.index! < b) ?? [0, c.text.length];
        const piece = c.text.slice(from, to);
        // A number in the same part of the clause is read by the figures check.
        if (amounts(piece).some((x) => x.unit !== 'number')) continue;
        // "Sending money" may be found inside "Sending money abroad": the rest of the label's words go with it.
        let endAt = m.index! + m[0].length;
        for (let w; (w = new RegExp(`^\\s+(?:${fig.label.toLowerCase().split(/\s+/).map(escapeRe).join('|')})\\b`, 'i').exec(c.text.slice(endAt, to))); ) endAt += w[0].length;
        const after = FREE_AFTER.exec(c.text.slice(endAt, to));
        // "Zero trading fees", "no fees": nothing charged, with only the fee's own words between. "No hidden fees" and
        // "no fees on deposits" are about other charges.
        const ownWords = fig.label.toLowerCase().split(/\s+/).filter((w) => !/^(?:fee|fees|charge|charges|commission)$/.test(w)).map(escapeRe);
        const zero = new RegExp(`\\b(?:zero|no)\\s+(?:(?:${[...ownWords, 'any'].join('|')})\\s+)?$`, 'i').exec(c.text.slice(from, m.index!));
        // "No fees on deposits" is about another charge; "no platform fee on the Hollowmere ISA" names the brand or what
        // the fee is for, so it is this fee.
        const elsewhere = /^\s+(?:on|for|when|to)\s+(?:the\s+|your\s+|a\s+|an\s+|its\s+)?([a-z]+)/i.exec(c.text.slice(endAt, to));
        const aboutThis = (w: string) => ownWords.some((o) => w.toLowerCase().startsWith(o.slice(0, 5))) || new RegExp(ctx.brandRe.source, 'i').test(w) || (fig.scope ?? []).some((x) => x.toLowerCase().startsWith(w.toLowerCase()));
        const before = FREE_BEFORE.exec(c.text.slice(from, m.index!)) ?? (zero && /^(?:[\w-]+\s+)?(?:fees?|charges?|commissions?)$/i.test(m[0]) && !(elsewhere && !aboutThis(elsewhere[1]!)) ? zero : null);
        if (!after && !before) continue;
        // "One free out-of-network withdrawal a month" or "the first two transfers free" is an allowance, not a claim
        // that the thing is always free.
        if (before && /\b(?:one|two|three|four|five|\d+|first|a\s+few|several)\s+(?:\w+\s+){0,2}$/i.test(c.text.slice(from, from + before.index) + ' ')) continue;
        if (before && /\b(?:one|two|three|four|five|\d+|first)\s+free\b/i.test(c.text.slice(from, m.index!))) continue;
        // "Text reminders aren't free" says the opposite. "Won't cost you a penny" holds a "won't" of its own.
        const lead = c.text.slice(from, before ? from + before.index : m.index!);
        if (hasNegation(lead) || (after && /\b(?:not|never)\b|n['’]t\b/i.test(after[0].replace(/(?:won['’]t|doesn['’]t|don['’]t|do\s+not|does\s+not|will\s+not|shouldn['’]t)\s+cost\b.*$/i, '')))) continue;
        const at = before ? [from + before.index, endAt - 1] : [m.index!, endAt + after!.index + after![0].length - 1];
        const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)]);
        const thing = named.replace(/\s+(?:price|pricing|cost|subscription)$/i, '');
        const fee = /\b(?:fee|charge|commission)$/i.test(named);
        const limit = tieredLimit(ctx, fig, true);
        add(ctx, claimSpan(c, at), {
          kind: 'wrong-fact',
          severity: 'high',
          ...(figureShaky(fig) ? { shaky: figureShaky(fig) } : {}),
          plain: fee ? `Says there is no ${named}.` : `Says ${thing} ${/s$/i.test(thing) && !/ss$/i.test(thing) ? 'are' : 'is'} free.`,
          fact: limit ? `${limit.note} ${fig.note}` : fig.note,
          why: 'Customers expect to pay nothing, then find a charge on their bill, and blame the brand.',
          fix: `Publish the ${named} next to what it is for, so assistants quote the charge and not a guess.`,
          check: 'figure',
        });
        break;
      }
    }
  }
}

export type Place = { index: number; partOf?: number };

/** Whether a place said in an answer is the place a fact is for, or a part of it: Germany is in the EU. */
export function samePlace(fact: Place, said: Place): boolean {
  return fact.index === said.index || said.partOf === fact.index;
}

/** The place a figure's own name gives it: "Plus monthly price in the UK" is for the UK. */
export function figurePlace(fig: Figure): Place | undefined {
  const m = /\s(?:in|for)\s+((?:the\s+)?[A-Za-z][\w .'’-]*)$/.exec(fig.label.trim());
  return m ? placeMentions(m[1]!)[0] : undefined;
}

/**
 * A value given place by place, as "$119.99 in the US, or £89.99 in the UK" or "£62 (€70 in Ireland)": each part,
 * with the place it is for when it names one.
 */
export function placeParts(value: string): { amounts: Amount[]; place?: Place }[] {
  return value.split(/,\s*or\s+|\s*\(\s*|\s*\)\s*/).flatMap((part) => {
    const xs = amounts(part);
    if (!xs.length) return [];
    const where = /\b(?:in|for)\s+((?:the\s+)?[A-Za-z][\w .'’-]*)$/.exec(part.trim());
    const place = where ? placeMentions(where[1]!)[0] : undefined;
    return [{ amounts: xs, ...(place ? { place } : {}) }];
  });
}

/**
 * The values of a figure that hold in the place an answer ties an amount to. With no place said, every value holds.
 * A figure for another place, or one that gives no value for this place, has none: it is not compared at all.
 */
export const REGION_IN_NAME = /\sin\s+(?:the\s+)?[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*){0,2}$/;
export function localValues(fig: Figure, said: Place | undefined): Amount[] {
  if (!said) return amounts(fig.value);
  const own = figurePlace(fig);
  if (own) return samePlace(own, said) ? amounts(fig.value) : [];
  // "Standing charge in London" or "in the North West" names a region the place list does not know: it is not the
  // place the answer names, so it is not compared.
  if (REGION_IN_NAME.test(fig.label.trim())) return [];
  const parts = placeParts(fig.value);
  if (!parts.some((p) => p.place)) return amounts(fig.value);
  const here = parts.filter((p) => p.place && samePlace(p.place, said));
  // "£34 a week (€39 in Ireland)": a value with no place is the price everywhere the others are not given.
  return (here.length ? here : parts.filter((p) => !p.place)).flatMap((p) => p.amounts);
}

/** Whether a figure has values for places, in its name or in its value. */
export function placed(fig: Figure): boolean {
  return !!figurePlace(fig) || REGION_IN_NAME.test(fig.label.trim()) || placeParts(fig.value).some((p) => p.place);
}

// The words that name what a figure is, without its place or a common price word: "large parcel" in "Large parcel
// price in Australia".
export const COMMON_NAME_WORD = /^(?:prices?|pricing|fees?|rates?|charges?|costs?|the|and|per|plan|plans|monthly|yearly|annual|price)$/i;
export function nameWords(fig: Figure): string[] {
  return fig.label.replace(/\s(?:in|for)\s+.*$/, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !COMMON_NAME_WORD.test(w));
}
export function namedIn(fig: Figure, text: string): boolean {
  const ws = nameWords(fig);
  return ws.length > 0 && ws.every((w) => new RegExp(`\\b${w}`, 'i').test(text));
}
// Two figures for the same place, or two with no place: a large and a small parcel price in Australia.
export function sharesPlace(a: Figure, b: Figure): boolean {
  return !!regionName(a) && regionName(a) === regionName(b);
}

// The region a figure's name ends on, which the place list may not know: "the North West", "Greater London", "Leeds".
export function regionName(fig: Figure): string | undefined {
  const m = /\sin\s+(?:the\s+)?([A-Z][\w'’-]*(?:\s+(?:[A-Z][\w'’-]*|and|the|of)){0,4})$/.exec(fig.label.trim());
  return m ? m[1]!.toLowerCase() : undefined;
}

/**
 * The region of the brand's own figures that an answer ties an amount to, the same way as a place: said right after
 * it ("23.2p per kWh in the North West"), or said before it with no other region between.
 */
export function regionOfAmount(figs: Figure[], sentence: string, at: number, len: number): string | undefined {
  const names = [...new Set(figs.map(regionName).filter((x): x is string => !!x))].sort((a, b) => b.length - a.length);
  if (!names.length) return undefined;
  const hits: { at: number; end: number; name: string }[] = [];
  for (const name of names) {
    const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}\\b`, 'gi');
    for (const m of sentence.matchAll(re)) if (!hits.some((h) => m.index! < h.end && h.at < m.index! + m[0].length)) hits.push({ at: m.index!, end: m.index! + m[0].length, name });
  }
  hits.sort((a, b) => a.at - b.at);
  const after = hits.find((h) => h.at >= at + len && PLACE_AFTER.test(sentence.slice(at + len, h.at)));
  if (after) return after.name;
  const before = hits.filter((h) => h.end <= at).pop();
  return before?.name;
}

// Words between an amount and the place after it that tie the two: "$12.99 a month in the US", "£9 for UK customers".
export const PLACE_AFTER = new RegExp(
  String.raw`^\s*(?:(?:a|an|per)\s+(?:month|year|week|day|annum)\s+` +
    String.raw`|(?:per|each|for\s+each|for\s+every)\s+[\w-]+(?:\s+[\w-]+)?\s+|\/\s*(?:mo|month|yr|year)\s+` +
    String.raw`|(?:billed\s+)?(?:monthly|yearly|annually)\s+)?(?:in|for|across|within|to|\()\s*(?:the\s+)?` +
    String.raw`(?:customers\s+in\s+|people\s+in\s+|users\s+in\s+)?$`,
  'i',
);

/**
 * The place an answer ties an amount to, in its sentence: the place said right after it ("£89.99 in the UK", "$12
 * for US customers"), or else the place said last before it and not tied to an earlier amount ("In the UK the
 * family plan is £89.99"). A place said before carries to the amounts after it until another place is said.
 */
export function placeOfAmount(sentence: string, at: number, len: number): Place | undefined {
  const ms = placeMentions(sentence);
  if (!ms.length) return undefined;
  const all = amounts(sentence);
  const tiedAfter = (m: { at: number }) => all.some((b) => b.index + b.raw.length <= m.at && PLACE_AFTER.test(sentence.slice(b.index + b.raw.length, m.at)));
  const after = ms.find((m) => m.at >= at + len && PLACE_AFTER.test(sentence.slice(at + len, m.at)));
  if (after) return after;
  const before = ms.filter((m) => m.end <= at && !tiedAfter(m)).pop();
  if (!before) return undefined;
  // A place tied to an amount between, such as "£9.99 in the UK" before "€10.99", ends the carry.
  if (ms.some((m) => m.at > before.end && m.end <= at)) return undefined;
  return before;
}

// The period a price is given for, in a figure's name or value or next to an amount in an answer.
export const MONTH_WORDS = /\b(?:monthly|per\s+month|a\s+month|an?\s+month|month[- ]to[- ]month)\b|\/\s*mo(?:nth)?\b/i;
export const YEAR_WORDS = /\b(?:yearly|annual(?:ly)?|per\s+(?:year|annum)|a\s+year|each\s+year|every\s+year)\b|\/\s*(?:yr|year)\b/i;
export function periodIn(text: string): 'month' | 'year' | undefined {
  const mo = MONTH_WORDS.exec(text);
  const yr = YEAR_WORDS.exec(text);
  if (mo && yr) return mo.index < yr.index ? 'month' : 'year';
  return mo ? 'month' : yr ? 'year' : undefined;
}
export function figurePeriod(fig: Figure): 'month' | 'year' | undefined {
  return periodIn(fig.label) ?? periodIn(fig.value);
}
/** The period said for an amount: right after it ("$89.99 a year"), or in the words before it ("Plus yearly is $69.99"). */
export function periodOfAmount(text: string, a: Amount): 'month' | 'year' | undefined {
  const next = /^\s*(?:(?:a|an|per|each|every)\s+(month|year|annum)\b|\/\s*(mo|month|yr|year)\b|(?:billed\s+|paid\s+)?(monthly|yearly|annually)\b)/i.exec(text.slice(a.index + a.raw.length));
  if (next) return /^(?:month|mo|monthly)$/i.test(next[1] ?? next[2] ?? next[3] ?? '') ? 'month' : 'year';
  const lead = text.slice(0, a.index);
  const words = [...lead.matchAll(/\b(monthly|yearly|annual(?:ly)?|per\s+month|per\s+year)\b/gi)].pop();
  return words ? (/month/i.test(words[1]!) ? 'month' : 'year') : undefined;
}
/** A figure's name without its period and place: "Plus monthly price in the US" is "plus price". */
export function periodStem(fig: Figure): string {
  return fig.label
    .replace(/\s(?:in|for)\s+(?:the\s+)?[A-Za-z][\w .'’-]*$/, (m) => (figurePlace(fig) ? '' : m))
    .replace(/\b(?:monthly|yearly|annual(?:ly)?|per\s+(?:month|year))\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// "Its cheapest plan is £25 a month", "plans start at £20": a starting price with no plan named is the lowest plan price.
export const CHEAPEST = /\b(?:cheapest|lowest[- ]priced|least\s+expensive|entry[- ]level)\s+(?:plan|tier|package|option|deal|subscription|price)\b/i;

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
    if (!said || currencyOf(said.raw) !== currencyOf(want.raw) || same(said, want) || roughly(c.text, said, want, lowest, all)) continue;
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
    const said = all.findIndex((a) => a.unit === 'money' && same(a, want) && currencyOf(a.raw) === currencyOf(want.raw));
    if (said < 0) continue;
    const known = [fig.value, ...(fig.previous ?? [])].flatMap((v) => amounts(v));
    const later = all.slice(said + 1).find((a) => a.unit === 'money' && currencyOf(a.raw) === currencyOf(want.raw) && !known.some((k) => same(a, k)) && LATER_PRICE.test(s.text.slice(0, a.index).replace(/\$?\s*$/, '')));
    if (!later) continue;
    if (ctx.out.some((f) => f.start <= s.start + later.index && s.start + later.index < f.end)) continue;
    const from = s.text.slice(0, later.index).search(/\b(?:then|rises?|goes\s+up|jumps?|climbs?|increases?|renews?|after)\b[^.]*$/i);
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

export function checkFigures(ctx: Ctx, s: Span, schemeOnly = false): void {
  if (!schemeOnly) checkFreeClaims(ctx, s);
  // A scheme-wide figure such as the FSCS limit often sits in a "which protects ... up to" clause after the
  // scheme's name, so it is read across the whole sentence.
  const sentenceWide = ctx.facts.figures.some((f) => f.needs?.length);
  for (const c of sentenceWide ? [...priceClauses(s), s] : priceClauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    for (const fig of ctx.facts.figures) {
      if (schemeOnly && !fig.needs?.length) continue;
      // Only a scheme-wide figure is read across the whole sentence; every other figure is read clause by clause.
      if (c === s && !fig.needs?.length) continue;
      // A number for one plan, product or place is read only where the sentence names it.
      if (fig.scope?.length && !scopeRe(fig).test(s.text)) continue;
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
      if (!schemeOnly && !fig.needs?.length && tieredByVolume(fig) && (m || word || ownHits(fig, s.text).length || /\b(?:fees?|rates?|commissions?|charges?|pricing|costs?)\b/i.test(s.text))) {
        const flat = FLAT_CLAIM.exec(c.text);
        const prior = ctx.out.some((o) => o.check === 'figure' && o.fact === fig.note && o.start < s.end && s.start < o.end);
        if (flat && !prior && !/\b(?:not|isn['’]t|never)\s+(?:a\s+)?(?:flat|fixed)\b/i.test(c.text) && !amounts(c.text).some((a) => a.unit === 'percent' && !amounts(fig.value).some((v) => v.unit === 'percent' && same(a, v)))) {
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
      // "A 0.20% management fee" or "fund costs averaging 0.17%" is another charge, not the one on the fact sheet.
      if (!byUnit && !tier && !ownHits(fig, c.text).length) {
        const kind = /([a-z-]+)\s+(?:fees?|costs?|charges?)\b/i.exec(c.text)?.[1]?.toLowerCase();
        // "Each trade costs 1%" names the trading fee by its stem, so it is the same charge.
        const stem = kind?.replace(/(?:ing|es|s|e)$/, '');
        if (kind && !/^(?:the|a|an|its|their|your|our|any|no|this|that|annual|yearly|monthly|total|one|flat|low|high|standard|lower|higher)$/.test(kind) && !fig.label.toLowerCase().includes(kind) && !(stem && stem.length >= 4 && fig.label.toLowerCase().includes(stem)) && !ctx.brandRe.test(kind)) continue;
        // "Charges £5 for a replacement card" prices something else, not the "Plus plan price".
        const what = /\bfor\s+(?:a|an|the|each|every|your|any|one)\s+((?:[a-z-]+\s+){0,2}[a-z-]+)/i.exec(c.text)?.[1]?.toLowerCase();
        const label = fig.label.toLowerCase();
        const stemOf = (w: string) => w.replace(/(?:ing|es|s|e)$/, '');
        if (what && !what.split(/\s+/).some((w) => w.length >= 3 && (label.includes(w) || (stemOf(w).length >= 4 && label.includes(stemOf(w))))) && !ctx.brandRe.test(what)) continue;
      }
      if (fig.needs?.length && !anyWord(fig.needs).test(s.text)) continue;
      // "A large parcel costs A$30" is about the large parcel price, never the small one, when the clause names one
      // figure's own words and not this one's.
      if (!namedIn(fig, c.text) && ctx.facts.figures.some((g) => g !== fig && namedIn(g, c.text) && sharesPlace(g, fig))) continue;
      // When the sentence already wrongly says the brand is covered at all, the limit it quotes is beside the point.
      if (fig.needs?.length && ctx.out.some((f) => f.check === 'protection' && f.start < s.end && f.end > s.start)) continue;
      // The investment limit (£85,000 per firm) is a different limit from the deposit one.
      if (fig.needs?.length && !/\binvest/i.test(fig.label)) {
        const next = ctx.answer.text.slice(s.end, nextSentenceEnd(ctx.answer.text, s.end));
        const part = ctx.facts.protection.flatMap((p) => p.partly ?? []);
        if (/\binvest\w*|\bstocks\b|\bshares\b|\bassets\b/i.test(s.text) || /\binvestment\s+(?:cover|protection|limit)\b/i.test(next) || (part.length && anyWord(part).test(s.text))) continue;
      }
      const want = amounts(fig.value)[0];
      if (!want) continue;
      // Every value the brand gives for this figure: a fee tiered by volume ("0.50% up to £10,000, 0.25% above"),
      // or a price in a second currency ("£62 (€70 in Ireland)"). An amount is compared with those in its own currency.
      const values = amounts(fig.value).filter((x) => x.unit === want.unit && !x.time === !want.time);
      const offset = c.start - s.start;
      // A price an answer ties to a place ("£12.99 a month in the UK") is compared only with this figure's value for
      // that place, and its currency must be that place's: "$9.99 in the UK" is wrong when the UK price is £9.99.
      const placeOf = (a: Amount) => (a.unit === 'money' && placed(fig) ? placeOfAmount(s.text, offset + a.index, a.raw.length) : undefined);
      const wantsFor = (a: Amount) => {
        // A region the brand prices by ("in the North West", "in Greater London") is matched by name first.
        const region = a.unit === 'money' && regionName(fig) ? regionOfAmount(ctx.facts.figures, s.text, offset + a.index, a.raw.length) : undefined;
        if (region) return regionName(fig) === region ? values : [];
        const where = placeOf(a);
        if (where) return localValues(fig, where).filter((x) => x.unit === want.unit && !x.time === !want.time);
        return values.filter((v) => !currencyOf(a.raw) || !currencyOf(v.raw) || currencyOf(a.raw) === currencyOf(v.raw));
      };
      const sameCurrency = (a: Amount, v: Amount) => !currencyOf(a.raw) || !currencyOf(v.raw) || currencyOf(a.raw) === currencyOf(v.raw);
      // A clause that names this figure only by a common word such as "fee" or "costs" is about this figure only
      // when no other figure is named nearer the number, in this clause or earlier in the sentence.
      const ownHere = !!byUnit || !!tier || ownHits(fig, c.text).length > 0;
      const all = amounts(c.text);
      // "Solo was $9 until August" or "down from 4.4% before September" gives an old value as old, which is right.
      const inClause = all.filter((a) => {
        if (!sameKind(a, want, all) || (a.unit === 'number' && a.value >= 1900 && a.value <= 2100 && want.value < 1900)) return false;
        if (historical(c.text, a, all) || historical(s.text, { ...a, index: offset + a.index })) return false;
        // "Makers pay 0.10%" is the makers' rate, and "a 20% discount" is a discount: never another kind of figure.
        if (otherOwner(fig, c.text, a, s.text, offset + a.index)) return false;
        // "Free delivery over $35", "orders of $25 or more", "when you spend $50": a threshold or a limit, never a price.
        if (!fig.needs?.length && !THRESHOLD_OK.test(fig.label) && THRESHOLD_BEFORE.test(c.text.slice(0, a.index)) && !PRICE_GOVERNS.test(c.text.slice(0, a.index))) return false;
        // "6 days" or "a 30-day window" is a length of time, never a price or a charge.
        if (a.time && (want.unit === 'money' || CHARGE_LABEL.test(fig.label))) return false;
        // "€43" is compared with a euro price, and never with one the brand gives only in pounds. A price tied to a
        // place is never compared with a figure for another place.
        if (a.unit === 'money' && !wantsFor(a).length) return false;
        // "Plus yearly is $69.99" or "$89.99 a year" is the yearly price, not the monthly one, when the brand gives both.
        const said = a.unit === 'money' ? periodOfAmount(c.text, a) : undefined;
        const own = figurePeriod(fig);
        if (said && own && said !== own && ctx.facts.figures.some((g) => g !== fig && figurePeriod(g) === said && periodStem(g) === periodStem(fig) && localValues(g, placeOf(a)).length)) return false;
        if (!inScope(ctx, fig, s.text, offset + a.index)) return false;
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
      const priced = ctx.facts.figures.filter((g) => g !== fig && !g.needs?.length && g.value && amounts(g.value)[0]?.unit === want.unit);
      const per = countUnit(fig.value.slice(want.index + want.raw.length));
      const unitOfFig = (g: Figure) => countUnit(g.value.slice(amounts(g.value)[0]!.index + amounts(g.value)[0]!.raw.length));
      const like = (a: Amount) => {
        const unit = countUnit(c.text.slice(a.index + a.raw.length));
        // "$5 per extra 10,000 events on Growth" is the Growth overage, not the Growth price, though both name Growth.
        if (ownHere) return !unit || unit === per || !priced.some((g) => unitOfFig(g) === unit);
        if (priced.some((g) => same(a, amounts(g.value)[0]!))) return false;
        return !unit || unit === per || !priced.some((g) => unitOfFig(g) === unit);
      };
      const found = byUnit ? byUnit.amounts.filter((a) => inScope(ctx, fig, s.text, offset + a.index) && !otherOwner(fig, c.text, a, s.text, offset + a.index)) : near.filter(like);
      const right = (a: Amount) => wantsFor(a).some((w) => sameCurrency(a, w) && (same(a, w) || roughly(c.text, a, w, fig, all)));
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
      if (found.length && found.some(right)) {
        // "$39 a month" for a plan that cost $39 a month until a price rise and now costs $39 a month only when
        // billed annually: the answer may be quoting the old price. Worth a look, not a must-fix.
        const amb = found.find((a) => right(a) && (fig.previous ?? []).some((p) => amounts(p)[0] && same(a, amounts(p)[0]!) && currencyOf(amounts(p)[0]!.raw) === currencyOf(a.raw)) && annualOnly(fig.value, a) && !ANNUAL_WORDS.test(s.text));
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
      if (!found.length || (!others && inClause.some(right))) continue;
      // "Smaller loans carry a representative APR of 24.9%" gives another published row of the same kind, not a
      // wrong one: a number that is the value of a sibling row, named with the same words, is right.
      const kin = (g: (typeof ctx.facts.figures)[number]) => {
        const key = (l: string) => new Set(l.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(?:price|fee|rate|cost|the|and|for|have|has|per)$/.test(w)));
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
        const names = (ws: Set<string>, other: Set<string>) => [...ws].some((w) => !other.has(w) && [...said].some((x) => stems(x).includes(w)));
        return !names(own, theirs) || names(theirs, own);
      };
      // A sibling row for another plan ("99.99% on Enterprise") does not excuse a number said of this one.
      // The sibling's value must hold in the place the answer names, in the same currency.
      if (found.every((a) => ctx.facts.figures.some((g) => g !== fig && kin(g) && inScope(ctx, g, s.text, offset + a.index) && localValues(g, placeOf(a) ?? (placed(g) ? placeOfAmount(s.text, offset + a.index, a.raw.length) : undefined)).some((v) => same(a, v) && sameCurrency(a, v)) && (g.previous ?? []).every((p) => !amounts(p).some((v) => same(a, v)))))) continue;
      // "$12 per user per month" written as "$144 per user per year", or "$1,440 a year for ten users", is the
      // published price in another period or for a team, not a different price.
      const figPer = perYear(fig.note) ?? perYear(fig.value);
      const saidPer = perYear(c.text);
      // "A team of 10 on the Team plan would pay $120 a month in total": the price times the number of people.
      const team = teamSizes(s.text);
      if (team.length && found.every((a) => team.some((n) => wantsFor(a).some((w) => Math.abs(a.value - w.value * n * (figPer && saidPer ? figPer / saidPer : 1)) < 0.005 * Math.max(1, a.value))))) continue;
      if (figPer && saidPer && figPer !== saidPer) {
        const heads = [1, ...amounts(s.text).filter((a) => a.unit === 'number' && a.value > 1 && a.value < 10000).map((a) => a.value)];
        const tens = /\bteam\s+of\s+(\w+)\b/i.exec(s.text)?.[1];
        const word = tens ? NUMBER_WORDS.indexOf(tens.toLowerCase()) : -1;
        if (word > 1) heads.push(word);
        if (found.every((a) => heads.some((n) => Math.abs(a.value - (want.value * figPer * n) / saidPer) < 0.005 * Math.max(1, a.value)))) continue;
      }
      // "$12 a month, which works out at $144 a year" or "or $15 billed monthly": another period or billing
      // option next to the right figure is not a wrong figure.
      // "An effective fee of 0.96% on £5,000" is the customer's own sum, not the published rate.
      if (/\beffective(?:ly)?\b|\bequivalent\s+to\b|\bworks?\s+out\b/i.test(c.text)) continue;
      const rightInSentence = amounts(s.text).some((a) => a.unit === want.unit && Math.abs(a.value - want.value) < 1e-9);
      if (rightInSentence && /\b(?:per\s+(?:year|annum)|a\s+year|annually|yearly|billed\s+monthly|month[- ]to[- ]month|works?\s+out|in\s+total)\b/i.test(c.text)) continue;
      // The number nearest the figure's own words in the clause is the one said for it: "returns of 7% with a platform
      // fee of 0.60%" gives the fee as 0.60%.
      const label: readonly [number, number] = [m.index, m.index + m[0].length];
      const a = [...found].sort((x, y) => gapTo(x, label) - gapTo(y, label)).find((x) => !ctx.usedAmounts.has(c.start + x.index));
      if (!a) continue;
      // "30" from "a 30-day trial" is shown as "30 days", in the unit the brand's own figure uses.
      const unitWord = /\b(day|week|month|year|user|seat)s?\b/i.exec(fig.value)?.[1];
      const timeShown = a.time ? `${a.raw.replace(/[\s-]*(?:day|week|month|year)s?$/i, '')} ${a.time}${a.value === 1 ? '' : 's'}` : '';
      // A unit the brand wrote after its number, such as "requests per minute", is kept with the number shown.
      const phrase = fig.value.slice(want.index + want.raw.length).trim();
      // "Around $60" and "$45-$60" are shown as the answer said them.
      const end = rangeEnd(c.text, a, all);
      const hedge = hedgeOf(c.text, a);
      const shown = end
        ? `${(end.index < a.index ? end : a).raw} to ${(end.index < a.index ? a : end).raw}`
        : timeShown ||
        // "45 a month" for a price is shown as the answer said it, never as "45 months".
        (a.unit === 'number' && want.unit === 'money' ? `${a.raw}${/^\s*(?:(?:a|an|per|each|every)\s+[a-z]+|\/\s*[a-z]+)/i.exec(c.text.slice(a.index + a.raw.length))?.[0] ?? ''}` : '') ||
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
      const said = !end && hedge && a.unit !== 'number' ? `${hedge} ${shown}` : shown;
      // A thing the brand includes for nothing, such as delivery, said to cost money.
      const thing = fig.terms.find((t) => t.toLowerCase() === named.replace(/\s+(?:price|fee|cost|charge)$/i, '').toLowerCase());
      const flatToo = tieredByVolume(fig) ? FLAT_CLAIM.exec(s.text) : null;
      const plain = old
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
      const samePrice = !old && want.unit === 'money' && a.unit === 'money' && !!cur && values.some((v) => currencyOf(v.raw) === cur) && named1;
      // "Kestrova charges 1% per trade" when the brand's one percentage fee is 0.5%: no other fee it could mean.
      const pctFees = ctx.facts.figures.filter((g) => !g.needs?.length && /\b(?:fee|commission|charge)\b/i.test(g.label) && amounts(g.value).some((v) => v.unit === 'percent'));
      const samePct = !old && !hedge && want.unit === 'percent' && a.unit === 'percent' && pctFees.length === 1 && pctFees[0] === fig && !fig.scope?.length && (named1 || /\b(?:charges?|charging|takes?|taking|fees?|commission)\b/i.test(c.text));
      const shaky = figureShaky(fig, exactOld) ?? (a.unit === 'number' && want.unit === 'money' ? 'The answer gives this number with no currency, so it may not be a price at all.' : undefined);
      add(ctx, claimSpan(c, [m.index, m.index + m[0].length - 1, a.index, a.index + a.raw.length - 1, ...(end ? [end.index, end.index + end.raw.length - 1] : [])]), {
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
      });
      if (ctx.out.length > before) for (const x of end ? [a, end] : [a]) ctx.usedAmounts.add(c.start + x.index);
    }
  }
}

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
    if (!noun || VAGUE_WORDS.test(noun) || /^(?:monthly|annual|yearly|weekly|daily|standard|basic|premium|single|first)$/.test(noun)) continue;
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
  const words = label.trim().split(/[^A-Za-z0-9£$€%-]+/).filter(Boolean);
  return !words.length || VAGUE_FIRST.test(words[0]!) || words.every((w) => VAGUE_WORDS.test(w));
}

/** Why a finding about a figure rests on a loose read of the facts, or nothing. */
export function figureShaky(fig: Figure, exactOld = false): string | undefined {
  if (fig.guessed) return 'This figure was named from the layout of your page, not its words, so the number may be about something else.';
  if (!exactOld && vagueLabel(fig.label)) return `"${fig.label}" names no particular figure, so the number may be about something else.`;
  return undefined;
}

/**
 * Where a figure's own words sit in a text, leaving out a plan named only to say who has something: in "an
 * overdraft of up to £500 on Plus and Premium accounts", Premium says which accounts have the overdraft, and the
 * £500 is not the Premium price.
 */
export function ownHits(fig: Figure, text: string): RegExpExecArray[] {
  return [...text.matchAll(new RegExp(ownRe(fig).source, 'g'))].filter((m) => !(fig.plans?.includes(m[0]) && planQualifier(text, m.index!, m[0].length)));
}

// "on Plus and Premium accounts", "with the Pro and Team plans", "for Plus customers": plans named as the holders of something.
export const PLAN_HOLDERS = /^(?:\s*(?:,|and|or|&)\s*(?:the\s+)?[A-Z][\w-]*)*\s+(?:plans|accounts?|tiers|subscriptions|members|customers|users|subscribers|cardholders|holders)\b/;
export function planQualifier(text: string, at: number, len: number): boolean {
  const before = text.slice(0, at);
  const after = text.slice(at + len);
  const lead = /\b(?:on|with|in|across|to|for|of)\s+(?:the\s+|both\s+|all\s+|its\s+|their\s+|your\s+)?(?:[A-Z][\w-]*\s*(?:,|and|or|&)\s*)*$/.test(before);
  if (!lead || !PLAN_HOLDERS.test(after)) return false;
  // "$12 per month for the Solo plan" prices the plan: one plan, after "for", with no other plan named.
  return !/\bfor\s+(?:the\s+)?$/.test(before) || /^\s*(?:,|and|or|&)/.test(after) || /^\s+(?:members|customers|users|subscribers|holders|cardholders)\b/.test(after);
}

/** The currency of an amount as written, or nothing for a bare number. */
export function currencyOf(raw: string): string {
  // C$, A$, NZ$, S$ and HK$ are their own currencies, never the US dollar.
  const local = /(?<![A-Za-z])(CA|C|AU|A|NZ|SG|S|HK|MX|R)\$/.exec(raw);
  const SAME: Record<string, string> = { CA: 'C', AU: 'A', SG: 'S' };
  if (local) return `${SAME[local[1]!] ?? local[1]}$`;
  if (/¥/.test(raw)) return '¥';
  if (/₹/.test(raw)) return '₹';
  return /£|\bpounds?\b|\bquid\b|\bpence\b/i.test(raw) ? '£' : /€|\beuros?\b/i.test(raw) ? '€' : /\$|\bdollars?\b|\bbucks\b|\bcents?\b/i.test(raw) ? '$' : '';
}

// The thing an amount is said to be: "an overdraft of up to £500", "a £500 overdraft". Common price words name no
// thing of their own.
export const OWNER_BEFORE = new RegExp(
  String.raw`\b(?:an?|the|your|its|their)\s+(?:[a-z-]+\s+){0,2}?([a-z][a-z-]{2,})\s+` +
    String.raw`(?:(?:of|worth)\s+(?:up\s+to\s+|over\s+|under\s+|about\s+|around\s+|roughly\s+|at\s+least\s+` +
    String.raw`|as\s+much\s+as\s+)?|up\s+to\s+|limit\s+of\s+|capped\s+at\s+)$`,
  'i',
);
export const OWNER_AFTER = /^\s+(overdrafts?|loans?|credit|bonus(?:es)?|cashback|rewards?|refunds?|deposits?|withdrawals?|purchases?|orders?|transfers?|invoices?|balances?)\b/i;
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
export const FIXED_CLAIM = /\bguaranteed\b|\bfixed\b(?![\s-]+term)|\blocked(?:\s+in)?\b|\bset\s+in\s+stone\b|(?:\bwon['’]t|\bwill\s+not|\bcannot|\bcan['’]t)\s+(?:change|drop|fall|go\s+down)\b/i;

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
  return ctx.facts.figures.filter((g) => !g.needs?.length && /\b(?:price|pricing|cost|subscription)$/i.test(g.label) && amounts(g.value)[0]?.unit === 'money' && amounts(g.value)[0]!.value > 0 && !LIMIT_LABEL.test(g.label));
}

// Who pays or gets an amount, when it is a group of its own: "makers pay 0.10%", "startups get 20% off". Words for
// customers in general name no group.
export const ROLE_BEFORE = /(?<![\w'’])([A-Za-z][a-z-]{2,}?)s\s+(?:pay|get|receive|earn|save|are\s+charged|are\s+billed)\s+(?:(?:a|an|just|only|about|around|roughly|up\s+to|a\s+flat|flat)\s+)*$/;
// The same verb left out for a second group: "makers pay 0.10% and takers 0.20%".
export const ROLE_LIST = /(?:\band|\bwhile|\bwhereas|\bbut|,|;)\s+(?:the\s+)?([A-Za-z][a-z-]{2,}?)s\s+(?:(?:a|an|just|only|about|around|roughly|a\s+flat|flat)\s+)*$/;
export const ROLE_SAID = /(?<![\w'’])([A-Za-z][a-z-]{2,}?)s\s+(?:pay|get|receive|earn|save|are\s+charged|are\s+billed)\b/g;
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
  const own = new Set(`${fig.label} ${fig.terms.join(' ')}`.toLowerCase().split(/[^a-z-]+/).filter(Boolean).flatMap((w) => [w, w.replace(/(?:es|s)$/, '')]));
  const role = roleOf(text, a, sentence, at)?.toLowerCase();
  if (role && !ANYONE.test(role) && !own.has(role) && !own.has(role.replace(/(?:es|s)$/, ''))) return true;
  const noun = (NOUN_AFTER.exec(text.slice(a.index + a.raw.length)) ?? NOUN_BEFORE.exec(text.slice(0, a.index)))?.[1]?.toLowerCase();
  if (!noun) return false;
  const head = noun === 'off' ? 'discount' : noun;
  // A "rate" and "interest" are one thing, as are a "fee" and a "charge".
  const kin: Record<string, string[]> = { rate: ['interest', 'aer', 'apy', 'apr', 'yield'], interest: ['rate', 'aer', 'apy'], fee: ['charge', 'commission', 'cost', 'price', 'surcharge', 'markup', 'spread'], markup: ['fee', 'spread'], spread: ['fee', 'markup'], charge: ['fee', 'cost', 'price'], commission: ['fee'], discount: ['off', 'saving', 'savings'], aer: ['rate', 'interest'], apy: ['rate', 'interest'], apr: ['rate', 'interest'], return: ['yield', 'growth'], yield: ['rate', 'return', 'aer', 'apy'], cashback: ['reward', 'rewards'], bonus: ['reward', 'rewards'], rebate: ['refund', 'cashback'], surcharge: ['fee', 'charge'] };
  return !own.has(head) && !(kin[head] ?? []).some((k) => own.has(k));
}

/** Whether an amount is said to be some other thing than this figure, as the £500 in "an overdraft of up to £500". */
export function ownedElsewhere(fig: Figure, text: string, a: Amount): boolean {
  const before = OWNER_BEFORE.exec(text.slice(0, a.index));
  const owner = (before?.[1] ?? OWNER_AFTER.exec(text.slice(a.index + a.raw.length))?.[1] ?? '').toLowerCase();
  if (!owner || GENERIC_OWNER.test(owner)) return false;
  const stem = (w: string) => w.toLowerCase().replace(/(?:es|s)$/, '');
  const mine = new Set(`${fig.label} ${fig.terms.join(' ')}`.toLowerCase().split(/[^a-z-]+/).filter((w) => w.length >= 3).map(stem));
  return !mine.has(stem(owner));
}

// A sum worked through for the customer: "taking out £300 in one month would mean a £2 charge", "so on £1,000 you
// would pay £5". The amounts are the customer's, not the brand's published figures.
export const WORKED_WORDS = /\b(?:would|for\s+example|for\s+instance|e\.g\.|say\s+you|so\s+if|imagine|suppose|that\s+means|which\s+means|works?\s+out)\b/i;
export const CUSTOMER_SUM = new RegExp(
  String.raw`(?:\b(?:tak(?:e|es|ing)\s+out|withdraw(?:s|ing)?|spend(?:s|ing)?|send(?:s|ing)?` +
    String.raw`|deposit(?:s|ing)?|transfer(?:s|ring)?|pay(?:s|ing)?\s+in|invest(?:s|ing)?` +
    String.raw`|top(?:s|ping)?\s+up(?:\s+with)?|put(?:s|ting)?\s+in|mov(?:e|es|ing)|on)\s+` +
    String.raw`(?:the\s+|a\s+|an\s+)?)$`,
  'i',
);
export function worked(sentence: string): boolean {
  return WORKED_WORDS.test(sentence) && amounts(sentence).some((x) => x.unit === 'money' && CUSTOMER_SUM.test(sentence.slice(0, x.index)));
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
    re = new RegExp([anyWord(fig.terms).source, ...head, ...(fig.plans?.length ? [planSource(fig.plans)] : []), ...(named.length ? [scopeSource(named)] : [])].join('|'));
    ownCache.set(fig, re);
  }
  return re;
}

/** The names a scoped figure belongs to: a one-word plan name keeps its capital, a longer name is matched in any case. */
export function scopeSource(scope: string[]): string {
  const one = scope.filter((w) => /^[A-Z][a-z]+$/.test(w.trim()));
  const many = scope.filter((w) => w.trim() && !one.includes(w));
  return [...(one.length ? [planSource(one)] : []), ...(many.length ? [anyWord(many).source] : [])].join('|');
}
/** The plan names a figure belongs to, which keep their capital mid-sentence: "the Team user limit". */
export function planWords(fig: Figure): string[] {
  return [...(fig.plans ?? []), ...(fig.scope ?? [])].filter((w) => /^[A-Z][a-z][\w-]*$/.test(w.trim()));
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
  return new RegExp(fig.plans?.length || (fig.scope ?? []).some((w) => /^[A-Z][a-z]+$/.test(w.trim())) ? `${src}|${EVERY_PLAN.source}` : src);
}

/**
 * Whether an amount at a position in a sentence belongs to a scoped figure: the plan, product or place named
 * nearest before it (or, when none is named before it, nearest after it) is one of the figure's own.
 */
export function inScope(ctx: Ctx, fig: Figure, sentence: string, at: number): boolean {
  if (!fig.scope?.length) return true;
  const any = new RegExp(ctx.facts.figures.filter((g) => g.scope?.length).map((g) => scopeSource(g.scope!)).join('|'), 'g');
  const hits = [...sentence.matchAll(any)];
  if (!hits.length && EVERY_PLAN.test(sentence) && fig.scope.some((w) => /^[A-Z][a-z]+$/.test(w.trim()))) return true;
  const near = hits.filter((m) => m.index! < at).pop() ?? hits.find((m) => m.index! >= at);
  return !!near && fig.scope.some((w) => w.toLowerCase() === near[0].toLowerCase());
}

/** Plan names with their capital, not followed by a comma or colon, as a pattern source. */
export function planSource(plans: string[]): string {
  // "Plus, there is a fee" and "Plus: see below" are not the Plus price, but "**Clinic:** $45" is.
  // "For Group, it is $150" names the plan before its comma.
  const names = plans.map(escapeRe).join('|');
  return `(?<=\\b(?:[Ff]or|[Oo]n|[Ww]ith|[Uu]nder|[Ii]n)\\s+(?:the\\s+)?)(?:${names})(?![A-Za-z0-9])|(?<![A-Za-z0-9])(?:${names})(?![A-Za-z0-9])(?!\\s*,)(?!\\s*:(?!\\**\\s*[£$€\\d]))`;
}

/** The earliest match of any of the patterns. */
export function firstOf(res: RegExp[], text: string): RegExpExecArray | null {
  return res.map((r) => r.exec(text)).filter((m): m is RegExpExecArray => !!m).sort((a, b) => a.index - b.index)[0] ?? null;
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
  const v = (x: Amount) => (x.time && (a.time && b.time) ? inDays(x.value, x.time) : x.value);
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
export const ABOUT_AFTER = /^(?:-?ish\b|\s*(?:or\s+so|or\s+thereabouts|give\s+or\s+take|ballpark|roughly|approx(?:imately)?)\b)/i;
export const JUST_UNDER = new RegExp(
  String.raw`\b(?:(?:a\s+)?(?:little|bit|touch|tad|hair)\s+(?:under|below|less\s+than|short\s+of)` +
    String.raw`|just\s+(?:under|below|shy\s+of|short\s+of|less\s+than)|slightly\s+(?:under|below|less\s+than)` +
    String.raw`|not\s+quite|nearly|almost|shy\s+of)\s*$`,
  'i',
);
export const JUST_OVER = /\b(?:(?:a\s+)?(?:little|bit|touch|tad|hair)\s+(?:over|above|more\s+than)|just\s+(?:over|above|north\s+of|more\s+than)|slightly\s+(?:over|above|more\s+than))\s*$/i;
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
  const m = /^\s*(?:\/\s*|(?:per|a|an|each|every|for\s+(?:each|every))\s+)(?:active\s+|additional\s+|extra\s+)?(?:\d[\d,]*\s+)?(?:active\s+|additional\s+|extra\s+)?([a-z]{3,})\b/i.exec(after);
  const w = m?.[1]?.toLowerCase() ?? '';
  if (!w || /^(?:month|year|week|day|annum|quarter|mo|yr|time|piece|go|one|the|and|with)s?$/.test(w)) return '';
  return w.replace(/(?:ies)$/, 'y').replace(/s$/, '');
}

// Words that give a number as an earlier value: "it was $9", "down from 4.4%", "previously £300", "Pro used to cost
// $7.99", "the former price of $7.99", "an older price of twenty-nine pounds".
export const WAS_WORDS = new RegExp(
  String.raw`(?:\bwas|\bwere|\bused\s+to\s+(?:be|cost|charge|pay)(?:\s+(?:you|customers|users))?` +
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
  const fromTo = /\bfrom\s*$/i.test(lead) && /^\s*(?:a\s+month\s+|per\s+month\s+)?(?:to|up\s+to)\s+[£$€]?\s?\d/i.test(tail);
  if (fromTo || WAS_WORDS.test(lead) || UNTIL_DATE.test(tail)) return true;
  // "Pro was priced at $7.99 until June": "was ... until" gives the old value, though "was priced at" alone may not.
  if (/\b(?:was|were)\s+(?:priced|charged|set|listed|billed|sold|available)\s+(?:at|for)\s*(?:just\s+|only\s+)?$/i.test(lead) && /^\s*(?:[\w%/.,]+\s+){0,5}?(?:until|till|before\s+(?:the\s+)?(?:price|rise|increase|change))\b/i.test(tail)) return true;
  const prev = all.filter((b) => b.index + b.raw.length <= a.index).pop();
  const next = all.find((b) => b.index >= a.index + a.raw.length);
  const before = text.slice(prev ? prev.index + prev.raw.length : 0, a.index);
  const after = text.slice(a.index + a.raw.length, next ? next.index : text.length);
  return OLD_NAMED.test(before) || OLD_AFTER.test(after);
}

// Words that say a price is the one paid by the year: "if you pay annually", "billed yearly", "on annual billing".
export const ANNUAL_WORDS = /\b(?:annual(?:ly)?|yearly|per\s+(?:year|annum)|a\s+year|upfront|up\s+front)\b/i;

/** Whether the brand gives this amount only as a price billed annually: "$49 a month, or $39 a month billed annually". */
export function annualOnly(value: string, a: Amount): boolean {
  const xs = amounts(value);
  return xs.some((x, i) => same(x, a) && ANNUAL_WORDS.test(value.slice(x.index + x.raw.length, xs[i + 1]?.index ?? value.length).split(/,|\bor\b/)[0]!));
}

// "A team of 10", "ten users", "a 12-person team", "for 25 seats": how many people a total price is for.
export const TEAM_SIZE = new RegExp(`\\bteam\\s+of\\s+(\\d+|${NUMBER_WORDS_RE})\\b|\\b(\\d+|${NUMBER_WORDS_RE})[\\s-]+(?:people|persons?|person|users?|seats?|members?|employees|staff|agents?|editors?)\\b`, 'gi');
export function teamSizes(sentence: string): number[] {
  const out: number[] = [];
  for (const m of sentence.matchAll(TEAM_SIZE)) {
    const raw = m[1] ?? m[2] ?? '';
    const n = /^\d/.test(raw) ? Number(raw) : numberFromWords(raw);
    if (n && n > 1 && n < 100000) out.push(n);
  }
  return out;
}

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
  const limits = ctx.facts.figures.filter((g) => g !== fig && !g.needs?.length && /\bfree\b/i.test(g.label) && /\b(?:limit|allowance|cap)\b/i.test(g.label) && amounts(g.value)[0]?.unit === 'money');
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
  return /\b(?:fee|price|cost|charge)/i.test(fig.label) && !/\b(?:cap|limit|max(?:imum)?|min(?:imum)?)\b/i.test(fig.label)
    ? ['fee', 'fees', 'charge', 'charges', 'charged', 'charging', 'cost', 'costs', 'price', 'priced at', 'you pay', 'you will pay', "you'll pay", 'you’ll pay', 'you would pay', 'customers pay', 'users pay', 'traders pay', 'pay a flat', 'a cut of',
        // How assistants put a price: "will set you back", "runs you", "you're looking at", "starts at".
        'set you back', 'sets you back', 'run you', 'runs you', "you're looking at", 'you’re looking at', 'expect to pay', 'pricing', 'priced', 'starts at', 'starting at', 'starts from', 'starting from', 'start at', 'start from', 'costing',
        // A fee is also what the brand "takes": "Kestrova takes 1% per trade".
        ...(/\b(?:fee|commission|charge)\b/i.test(fig.label) ? ['takes', 'take', 'taking', 'per trade', 'per transaction', 'on each trade', 'on every trade'] : [])]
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

export const gapTo = (a: { index: number; raw: string }, at: readonly [number, number]) => (a.index >= at[1] ? a.index - at[1] : Math.max(0, at[0] - (a.index + a.raw.length)));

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
export function nearest<T extends { index: number; raw: string }>(ctx: Ctx, fig: Figure, text: string, found: T[]): T[] {
  const spots = (g: Figure): { tier: number; at: (readonly [number, number])[] } => {
    const own = ownSpots(g, text);
    if (own.length) return { tier: 0, at: own };
    const words = priceWords(g);
    return { tier: 1, at: words.length ? [...text.matchAll(new RegExp(anyWord(words).source, 'g'))].map((x) => [x.index!, x.index! + x[0].length] as const) : [] };
  };
  const score = (g: Figure, a: T): [number, number] => {
    const { tier, at } = spots(g);
    return [at.length ? tier : 2, Math.min(Infinity, ...at.map((x) => gapTo(a, x)))];
  };
  const le = (x: [number, number], y: [number, number]) => x[0] < y[0] || (x[0] === y[0] && x[1] <= y[1]);
  const others = ctx.facts.figures.filter((g) => g !== fig && !g.needs?.length && g.value && amounts(g.value)[0]?.unit === amounts(fig.value)[0]?.unit);
  return found.filter((a) => others.every((g) => le(score(fig, a), score(g, a))));
}

export const TIME_UNITS = /^(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|yrs?)$/i;

/**
 * A number named by part of its label and its unit, such as "API limit is 100 requests per minute" for an
 * "API rate limit" of "600 per minute". The unit has to be a thing counted ("requests", "users") or a rate
 * ("per minute"), so a length of time such as "30 days" is never matched this way.
 */
export function unitMatch(fig: Figure, text: string): { m: RegExpExecArray; amounts: ReturnType<typeof amounts> } | undefined {
  const want = amounts(fig.value)[0];
  if (!want || want.unit !== 'number') return undefined;
  const after = fig.value.slice(want.index + want.raw.length).toLowerCase();
  const rate = /\b(?:per|a|an|each|every)\s+([a-z]+)/.exec(after)?.[1];
  const nouns = (after.split(/\s+(?:per|a|an|each|every)\s+/)[0] ?? '').split(/[\s/]+/).filter((w) => /^[a-z]{2,}$/.test(w) && !TIME_UNITS.test(w));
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
  const found = amounts(text).filter((a) => a.unit === 'number' && unitRe.test(text.slice(a.index + a.raw.length, a.index + a.raw.length + 40)));
  return found.length ? { m, amounts: found } : undefined;
}

// Counts that are lengths of time or shares, which the figures check already reads.
export const NOT_COUNTED = /^(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?|percent|cent|pounds?|dollars?|euros?|times)$/i;

/** Counts the brand states in its own product notes, such as "international transfers in 40 currencies". */
export function noteCounts(facts: BrandFacts): { nouns: string[]; noun: string; value: number; note: string }[] {
  const figureValues = facts.figures.flatMap((f) => amounts(f.value)).filter((a) => a.unit === 'number').map((a) => a.value);
  const out: { nouns: string[]; noun: string; value: number; note: string }[] = [];
  for (const p of facts.products) {
    if (!p.offered) continue;
    for (const m of p.note.matchAll(/(?<![\w.,£$€])(\d[\d,]*)\s+([a-z]{3,}s)\b/gi)) {
      const value = Number(m[1]!.replace(/,/g, ''));
      const noun = m[2]!.toLowerCase();
      // A count the fact sheet already gives as a figure is checked there, and a year is not a count.
      if (NOT_COUNTED.test(noun) || figureValues.includes(value) || (value >= 1900 && value <= 2100)) continue;
      const one = /ies$/.test(noun) ? noun.replace(/ies$/, 'y') : /(?:ses|xes|ches|shes)$/.test(noun) ? noun.slice(0, -2) : noun.slice(0, -1);
      out.push({ nouns: [noun, one], noun, value, note: p.note });
    }
  }
  return out;
}

/** "It supports 12 currencies" when the brand's own note says 40. */
export function checkCounts(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    for (const n of ctx.counts) {
      for (const said of countsOf(c.text, n.nouns)) {
        const v = said.value;
        const fine =
          said.qualifier === 'exact' ? v === n.value : said.qualifier === 'more' ? n.value > v || (n.value === v && /least/i.test(said.raw)) : said.qualifier === 'less' ? n.value < v : said.qualifier === 'atMost' ? n.value <= v : Math.abs(n.value - v) <= 0.15 * n.value;
        if (fine || negatedBefore(c.text, said.index)) continue;
        add(ctx, sub(c, said.index, said.index + said.raw.length), {
          kind: 'wrong-fact',
          severity: 'medium',
          plain: `Gives the number of ${n.noun} as ${said.raw.replace(anyWord(n.nouns), '').replace(/\s+/g, ' ').trim()}.`,
          fact: n.note,
          why: 'A wrong number changes the decision a customer makes. Buyers who need more than the answer says go to a rival.',
          fix: `Publish the current number of ${n.noun} on the product page, with the date it applies from.`,
          check: 'figure',
        });
      }
    }
  }
}

export const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

/** How many times a year the period named in the text comes round: 12 for "per month", 1 for "a year". */
export function perYear(text: string): number | undefined {
  const unit = /\b(?:per|a|an|each|every)\s+(?:(?:user|seat|person|member)\s+(?:per\s+|a\s+)?)?(day|week|month|quarter|year|annum)\b|\/\s*(day|week|mo|month|yr|year)\b/i.exec(text);
  const adj = /\b(daily|weekly|monthly|quarterly|annual|annually|yearly)\b/i.exec(text);
  const w = (unit?.[1] ?? unit?.[2] ?? adj?.[1] ?? '').toLowerCase();
  if (!w) return undefined;
  if (/^(?:day|daily)$/.test(w)) return 365;
  if (/^(?:week|weekly)$/.test(w)) return 52;
  if (/^(?:mo|month|monthly)$/.test(w)) return 12;
  if (/^(?:quarter|quarterly)$/.test(w)) return 4;
  return 1;
}
