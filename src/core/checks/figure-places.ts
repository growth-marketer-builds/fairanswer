// Where and how often a figure applies: its places, regions and periods.
import { type Figure } from '../types.js';
import { placeMentions } from '../variants.js';
import { amounts, type Amount } from '../text.js';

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
export const COMMON_NAME_WORD =
  /^(?:prices?|pricing|fees?|rates?|charges?|costs?|the|and|per|plan|plans|monthly|yearly|annual|price)$/i;
export function nameWords(fig: Figure): string[] {
  return fig.label
    .replace(/\s(?:in|for)\s+.*$/, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !COMMON_NAME_WORD.test(w));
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
    for (const m of sentence.matchAll(re))
      if (!hits.some((h) => m.index! < h.end && h.at < m.index! + m[0].length))
        hits.push({ at: m.index!, end: m.index! + m[0].length, name });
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
  const tiedAfter = (m: { at: number }) =>
    all.some((b) => b.index + b.raw.length <= m.at && PLACE_AFTER.test(sentence.slice(b.index + b.raw.length, m.at)));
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
export const YEAR_WORDS =
  /\b(?:yearly|annual(?:ly)?|per\s+(?:year|annum)|a\s+year|each\s+year|every\s+year)\b|\/\s*(?:yr|year)\b/i;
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
  const next =
    /^\s*(?:(?:a|an|per|each|every)\s+(month|year|annum)\b|\/\s*(mo|month|yr|year)\b|(?:billed\s+|paid\s+)?(monthly|yearly|annually)\b)/i.exec(
      text.slice(a.index + a.raw.length),
    );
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
