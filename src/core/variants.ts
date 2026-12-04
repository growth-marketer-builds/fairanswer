// People rarely type every way a product, place or number can be written, and assistants rarely use the
// brand's own wording. These variants are added at check time, so "on-premise version" also finds
// "deployed on-premises", "the US" also finds "the United States" and "Plus plan price" also finds
// "Plus costs". Nothing here is shown to the user or written back to the facts.
import type { BrandFacts } from './types.js';
import { anyWord } from './text.js';

/** Places people name in many ways. A market whose name or words hit one group gets the whole group. */
const PLACES: string[][] = [
  ['US', 'USA', 'U.S.', 'U.S.A.', 'United States', 'United States of America', 'America', 'American', 'Americans', 'US residents', 'US customers'],
  ['UK', 'U.K.', 'United Kingdom', 'Britain', 'Great Britain', 'British', 'England', 'Scotland', 'Wales', 'Northern Ireland'],
  ['EU', 'European Union', 'EEA', 'European Economic Area', 'Europe', 'European'],
  ['Canada', 'Canadian', 'Canadians'],
  ['Australia', 'Australian', 'Australians'],
  ['Ireland', 'Irish', 'Republic of Ireland'],
  ['Germany', 'German'],
  ['France', 'French'],
  ['Spain', 'Spanish'],
  ['Italy', 'Italian'],
  ['Netherlands', 'Dutch', 'Holland'],
  ['Singapore', 'Singaporean'],
  ['Hong Kong'],
  ['UAE', 'United Arab Emirates', 'Dubai', 'Abu Dhabi', 'Emirati'],
  ['India', 'Indian'],
  ['Japan', 'Japanese'],
  ['New Zealand', 'NZ'],
  ['South Africa', 'South African'],
];

/** Words that mean the same thing in product and number names. Each group is tried in place of the others. */
const SAME: string[][] = [
  ['on-premise', 'on-premises', 'on premise', 'on premises', 'on-prem', 'on prem', 'self-hosted', 'self hosted'],
  ['soc 2', 'soc2', 'soc ii'],
  ['crypto', 'cryptocurrency', 'cryptocurrencies', 'bitcoin', 'ethereum', 'crypto-assets', 'cryptoassets'],
  ['trading', 'trade', 'buy and sell', 'buying and selling', 'buy'],
  ['advice', 'adviser', 'advisers', 'advisor', 'advisors', 'advisory'],
  ['withdrawals', 'withdrawal', 'atm withdrawals', 'cash machine withdrawals'],
  ['cash', 'atm'],
  ['abroad', 'overseas', 'outside the uk', 'in other countries'],
  ['spending', 'card payments', 'purchases'],
  ['investments', 'investing', 'investment'],
  ['plan', 'tier', 'subscription', 'package'],
  ['card', 'cards'],
  ['account', 'accounts'],
  ['loan', 'loans', 'lending'],
  ['sso', 'single sign-on', 'single sign on'],
  ['api', 'apis'],
  ['app', 'apps', 'mobile app'],
];

/** Trailing words that add nothing to what a product is: "on-premise version" is found as "on-premise". */
const FILLER_END = /\s+(?:version|versions|option|options|feature|features|service|services|product|products|offering|support|certification|certificate|compliance|report)$/i;
/** A cut-down name must still say something: never a lone word such as "free" or "growth". */
const TOO_VAGUE = /^(?:free|basic|pro|plus|premium|business|standard|growth|starter|team|enterprise|personal|instant|easy|fast|new|full)$/i;
/** Words in a number's label that answers often leave out: "Growth plan price" is often just "Growth plan is $39". */
const FIGURE_FILLER = /\b(?:price|cost|fee|amount|value|limit|rate|figure|free|abroad|overseas|a\s+month|per\s+month|monthly|each\s+month)\b/gi;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function plurals(t: string): string[] {
  if (/[^s]s$/i.test(t) && !/(?:ss|us|is)$/i.test(t)) return [t, t.slice(0, -1)];
  if (/(?:s|x|ch|sh)$/i.test(t)) return [t, `${t}es`];
  return [t, `${t}s`];
}

/** Every way of writing a product or feature that should count as the same thing. */
export function productVariants(term: string): string[] {
  const base = clean(term.toLowerCase());
  const out = new Set<string>([base]);
  const short = base.replace(FILLER_END, '').replace(/\s+type\s+(?:1|2|i|ii)$/i, '');
  if (short && short !== base && short.length > 3 && !TOO_VAGUE.test(short)) out.add(short);
  // "savings interest" is often written "interest on savings" or "savings with interest".
  for (const t of [...out]) {
    const two = /^(\S+)\s+(interest|cashback|rewards|insurance|fees)$/.exec(t);
    if (two) out.add(`${two[2]} on ${two[1]}`).add(`${two[1]} with ${two[2]}`);
  }
  // Swap each known word for the others in its group, once.
  for (const t of [...out]) {
    for (const group of SAME) {
      for (const w of group) {
        const re = new RegExp(`(?<![a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`, 'i');
        if (!re.test(t)) continue;
        for (const other of group) if (other !== w) out.add(clean(t.replace(re, other)));
      }
    }
  }
  // "crypto trading" also reads as "trade crypto" or "buy and sell crypto".
  for (const t of [...out]) {
    const verbNoun = /^(\S+)\s+(trading|trade)$/.exec(t);
    if (verbNoun) for (const v of ['trade', 'buy', 'buy and sell', 'sell']) out.add(`${v} ${verbNoun[1]}`);
  }
  for (const t of [...out]) for (const p of plurals(t)) out.add(p);
  return [...out].filter((t) => t.length > 1);
}

/** The places named in a piece of text, one entry per group of names, so "the US" and "America" are one place. */
export function placesIn(text: string): number[] {
  return PLACES.flatMap((g, i) => (anyWord(g).test(text) ? [i] : []));
}

/** Every way of naming a place. Unknown places keep only what the brand wrote. */
export function placeVariants(terms: string[]): string[] {
  const out = new Set(terms.map(clean).filter(Boolean));
  for (const t of terms) {
    const bare = clean(t).replace(/^the\s+/i, '');
    const group = PLACES.find((g) => g.some((x) => x.toLowerCase() === bare.toLowerCase()));
    if (group) for (const x of group) out.add(x);
  }
  return [...out];
}

/** Ways an answer might name a published number, from the label the brand gave it. */
export function figureVariants(terms: string[]): string[] {
  const out = new Set(terms.map((t) => clean(t.toLowerCase())).filter(Boolean));
  for (const t of [...out]) {
    const core = clean(t.replace(FIGURE_FILLER, ' ').replace(/\bfor\b\s*$/i, '').replace(/^\s*(?:the|for|of)\s+/i, ''));
    // A label cut down to one word, such as "fee" or "spending", would match far too much.
    if (core && core !== t && core.includes(' ')) out.add(core);
  }
  for (const t of [...out]) for (const v of productVariants(t)) out.add(v);
  return [...out];
}

/** The facts with every variant added. Used only inside the checks. */
export function withVariants(facts: BrandFacts): BrandFacts {
  return {
    ...facts,
    products: facts.products.map((p) => ({ ...p, terms: [...new Set(p.terms.flatMap(productVariants))] })),
    markets: facts.markets.map((m) => ({ ...m, terms: placeVariants(m.terms) })),
    figures: facts.figures.map((f) => ({ ...f, terms: f.needs?.length ? f.terms : figureVariants(f.terms) })),
  };
}
