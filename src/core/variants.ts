// People rarely type every way a product, place or number can be written, and assistants rarely use the
// brand's own wording. These variants are added at check time, so "on-premise version" also finds
// "deployed on-premises", "the US" also finds "the United States" and "Plus plan price" also finds
// "Plus costs". Nothing here is shown to the user or written back to the facts.
import type { BrandFacts } from './types.js';
import { amounts, anyWord, nameAtStart } from './text.js';

/** Places people name in many ways. A market whose name or words hit one group gets the whole group. */
const PLACES: string[][] = [
  [
    'US',
    'USA',
    'U.S.',
    'U.S.A.',
    'United States',
    'United States of America',
    'America',
    'American',
    'Americans',
    'US residents',
    'US customers',
    'the States',
    'Stateside',
  ],
  ['UK', 'U.K.', 'United Kingdom', 'Britain', 'Great Britain', 'British'],
  [
    'EU',
    'European Union',
    'EEA',
    'European Economic Area',
    'Europe',
    'European',
    'euro countries',
    'eurozone',
    'euro zone',
    'euro area',
    'euro-area countries',
    'euro area countries',
  ],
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
  // Parts of the UK, and islands near it, are their own places: a brand can serve Great Britain but not Northern
  // Ireland. When the facts do not name one, it takes the UK's answer.
  ['England'],
  ['Scotland'],
  ['Wales'],
  ['Northern Ireland'],
  ['Scottish Islands', 'Scottish Isles', 'Scottish islands'],
  ['Channel Islands', 'Jersey', 'Guernsey', 'Alderney', 'Sark'],
  ['Isle of Man', 'Manx'],
  // More EU members. When the facts do not name one, it takes the EU's answer.
  ['Belgium', 'Belgian'],
  ['Austria', 'Austrian'],
  ['Portugal', 'Portuguese'],
  ['Poland', 'Polish'],
  ['Sweden', 'Swedish'],
  ['Denmark', 'Danish'],
  ['Finland', 'Finnish'],
  ['Greece', 'Greek'],
  // Places inside a bigger one that a brand may leave out. They take the bigger place's answer only when it is not
  // served: "not available in Canada" covers Quebec, but "available in the US" says nothing about Puerto Rico.
  ['Alaska'],
  ['Hawaii'],
  ['South Korea', 'Korea', 'Korean'],
  ['Saudi Arabia', 'Saudi', 'KSA'],
  ['Switzerland', 'Swiss'],
  ['Norway', 'Norwegian'],
  ['Mexico', 'Mexican'],
  ['Brazil', 'Brazilian'],
  ['Qatar', 'Qatari'],
  ['Puerto Rico'],
  ['Quebec', 'Québec', 'Montreal', 'Montréal', 'Quebec City'],
  // Canadian provinces a brand often leaves out (crypto firms and Ontario), with their biggest cities.
  ['Ontario', 'Toronto', 'Ottawa'],
  ['British Columbia', 'Vancouver'],
  ['Alberta', 'Calgary', 'Edmonton'],
  // Named so "New Jersey" is never read as Jersey in the Channel Islands.
  ['New Jersey'],
  // The biggest US states, so "residents of New York and California" is read as the US. Named so "New Mexico" is
  // never read as Mexico.
  ['California', 'Californian', 'Californians', 'Los Angeles', 'San Francisco'],
  ['New York', 'New Yorkers', 'NYC'],
  ['Texas', 'Texan', 'Texans', 'Houston', 'Dallas', 'Austin'],
  ['Florida', 'Floridians', 'Miami'],
  ['Illinois', 'Chicago'],
  ['Massachusetts', 'Boston'],
  ['Pennsylvania', 'Philadelphia'],
  ['Ohio'],
  ['Michigan', 'Detroit'],
  ['Arizona', 'Phoenix'],
  ['Colorado', 'Denver'],
  ['Nevada', 'Las Vegas'],
  ['New Mexico'],
];
/** Places inside a bigger one, which take its answer only when the bigger place is not served. */
const INSIDE_UNSERVED: Record<string, string> = {
  Alaska: 'US',
  Hawaii: 'US',
  'Puerto Rico': 'US',
  'New Jersey': 'US',
  California: 'US',
  'New York': 'US',
  Texas: 'US',
  Florida: 'US',
  Illinois: 'US',
  Massachusetts: 'US',
  Pennsylvania: 'US',
  Ohio: 'US',
  Michigan: 'US',
  Arizona: 'US',
  Colorado: 'US',
  Nevada: 'US',
  'New Mexico': 'US',
  Quebec: 'Canada',
  Ontario: 'Canada',
  'British Columbia': 'Canada',
  Alberta: 'Canada',
};
/** Places in INSIDE_UNSERVED that are states of the US, not territories. */
const US_STATES = new Set([
  'Alaska',
  'Hawaii',
  'New Jersey',
  'California',
  'New York',
  'Texas',
  'Florida',
  'Illinois',
  'Massachusetts',
  'Pennsylvania',
  'Ohio',
  'Michigan',
  'Arizona',
  'Colorado',
  'Nevada',
  'New Mexico',
]);
/** The place a part belongs to when the facts leave it out: England and Northern Ireland take the UK's answer. */
const PART_OF: Record<string, string> = {
  England: 'UK',
  Scotland: 'UK',
  Wales: 'UK',
  'Northern Ireland': 'UK',
  'Scottish Islands': 'UK',
  'Channel Islands': 'UK',
  'Isle of Man': 'UK',
};
/** EU members, which take the EU's answer when the facts do not name them. */
const EU_MEMBERS = [
  'Ireland',
  'Germany',
  'France',
  'Spain',
  'Italy',
  'Netherlands',
  'Belgium',
  'Austria',
  'Portugal',
  'Poland',
  'Sweden',
  'Denmark',
  'Finland',
  'Greece',
];
const ALL_PLACE_NAMES = PLACES.flat();

const globalCache = new Map<string, RegExp>();
/** A whole-word pattern for the words with the "g" flag, built once. matchAll copies it, so it keeps no state. */
function globalOf(words: string[]): RegExp {
  const key = words.join('\u0001');
  let re = globalCache.get(key);
  if (!re) {
    re = new RegExp(anyWord(words).source, 'g');
    if (globalCache.size > 2000) globalCache.clear();
    globalCache.set(key, re);
  }
  // "test" on a "g" pattern moves lastIndex, so it is reset before each use.
  re.lastIndex = 0;
  return re;
}

/**
 * Where a place is named in a text, leaving out a name inside a longer place name: "Ireland" in "Northern
 * Ireland" is not Ireland. Returns the match, or null.
 */
export function placeMatch(text: string, terms: string[], others: string[] = ALL_PLACE_NAMES): RegExpExecArray | null {
  if (!terms.length) return null;
  if (!anyWord(terms).test(text)) return null;
  const longer = [...text.matchAll(globalOf(others))];
  for (const m of text.matchAll(globalOf(terms))) {
    const inside = longer.some(
      (l) =>
        l[0].length > m[0].length &&
        l.index! <= m.index! &&
        m.index! + m[0].length <= l.index! + l[0].length &&
        !terms.some((t) => t.toLowerCase() === l[0].toLowerCase()),
    );
    if (!inside) return Object.assign(m, { input: text }) as RegExpExecArray;
  }
  return null;
}

/** Words that mean the same thing in product and number names. Each group is tried in place of the others. */
const SAME: string[][] = [
  [
    'on-premise',
    'on-premises',
    'on premise',
    'on premises',
    'on-prem',
    'on prem',
    'self-hosted',
    'self hosted',
    'self-host',
    'self host',
    'self-hosting',
    'host it yourself',
    'self-managed',
    'your own servers',
    'your own server',
    'your own infrastructure',
    'your own hardware',
    'your own data centre',
    'your own data center',
    'their own servers',
    'their own infrastructure',
    'run it yourself',
    'behind your firewall',
    'behind your own firewall',
    'behind the firewall',
    'on your own network',
    'air-gapped',
  ],
  ['soc 2', 'soc2', 'soc ii'],
  ['crypto', 'cryptocurrency', 'cryptocurrencies', 'bitcoin', 'ethereum', 'crypto-assets', 'cryptoassets'],
  ['trading', 'trade', 'buy and sell', 'buying and selling', 'buy'],
  ['advice', 'adviser', 'advisers', 'advisor', 'advisors', 'advisory'],
  ['withdrawals', 'withdrawal', 'atm withdrawals', 'cash machine withdrawals'],
  ['cash', 'atm'],
  ['abroad', 'overseas', 'outside the uk', 'in other countries'],
  ['spending', 'card payments', 'purchases'],
  ['investments', 'investing', 'investment'],
  ['plan', 'tier', 'subscription', 'package', 'bundle', 'deal'],
  // "TV packages" is also sold as "a TV bundle" or "TV deals", and "mobile plans" as "SIM-only mobile deals".
  ['plans', 'tiers', 'subscriptions', 'packages', 'bundles', 'deals'],
  ['card', 'cards'],
  ['account', 'accounts'],
  ['loan', 'loans', 'lending'],
  ['sso', 'single sign-on', 'single sign on'],
  ['api', 'apis'],
  ['app', 'apps', 'mobile app'],
  ['version', 'edition'],
  ['additional', 'extra'],
  ['text', 'sms', 'text message', 'texts'],
  // The same product in the words people use for it.
  [
    'mortgage',
    'home loan',
    'borrow against your home',
    'borrowing against your home',
    'loan secured on your home',
    'remortgage',
    'lend you money to buy a house',
    'to buy a house',
    'to buy a home',
    'lends to first-time buyers',
    'lend to first-time buyers',
    'times your salary',
    'times your income',
  ],
  [
    'mortgages',
    'home loans',
    'borrow against your home',
    'borrowing against your home',
    'loans secured on your home',
    'remortgages',
    'to buy a house',
    'to buy a home',
    'lends to first-time buyers',
    'lend to first-time buyers',
    'times your salary',
    'times your income',
  ],
  // Added after the fourteenth review: the same product in other everyday words.
  ['recurring', 'regular', 'scheduled', 'automatic', 'repeat'],
  ['buys', 'purchases'],
  [
    'margin trading',
    'margin positions',
    'margin position',
    'trade on margin',
    'trading on margin',
    'leveraged positions',
    'leveraged trades',
  ],
  ['stocks and shares isa', 'investment isa', 'investing isa', 's&s isa', 'stocks & shares isa'],
  [
    'free plan',
    'free option',
    'free account',
    'free version',
    'free tier',
    'free level',
    'free edition',
    'free forever plan',
  ],
  [
    'savings rate',
    'competitive rate',
    'rate on your balance',
    'rate on balances',
    'rate on your money',
    'interest rate',
  ],
  [
    'sending money abroad',
    'send money abroad',
    'international transfers',
    'international transfer',
    'international payments',
    'overseas transfers',
    'transfers abroad',
  ],
];

/**
 * Apps for a platform, named the ways answers name them: "an Android app" is also "an app for Android", "the
 * Android version" and "on Android"; a desktop app is also a Mac or Windows app. Each platform covers only the
 * narrower names under it, so a missing Android app is never read as a missing mobile app.
 */
const PLATFORMS: Record<string, string[]> = {
  android: ['android'],
  ios: ['ios', 'iphone', 'ipad'],
  iphone: ['iphone', 'ios'],
  ipad: ['ipad'],
  tablet: ['tablet', 'ipad'],
  mobile: ['mobile', 'android', 'ios', 'iphone', 'ipad', 'smartphone'],
  desktop: ['desktop', 'mac', 'macos', 'windows', 'pc', 'linux'],
  mac: ['mac', 'macos', 'macbook'],
  windows: ['windows', 'pc'],
  linux: ['linux'],
  browser: ['browser', 'chrome', 'firefox', 'edge', 'safari'],
  chrome: ['chrome'],
};
const SIBLINGS = ['android', 'ios', 'iphone', 'mac', 'windows', 'linux', 'web'];
const PLATFORM_THING = new RegExp(
  String.raw`^(?:(?:an?|the)\s+)?(android|ios|iphone|ipad|tablet|mobile|desktop|mac|windows|linux|browser` +
    String.raw`|chrome)\s+(apps?|applications?|versions?|editions?|clients?|extensions?|plug-?ins?|add-?ons?)$`,
  'i',
);

function platformVariants(term: string): string[] {
  const m = PLATFORM_THING.exec(term.trim());
  if (!m) return [];
  const kind = m[2]!.toLowerCase().replace(/s$/, '');
  const things = /^(?:extension|plug-?in|add-?on)$/.test(kind)
    ? ['extension', 'plugin', 'plug-in', 'add-on']
    : ['app', 'application', 'version', 'edition', 'client'];
  const platform = m[1]!.toLowerCase();
  const stores =
    things[0] !== 'app'
      ? []
      : /^(?:android|mobile)$/.test(platform)
        ? ['google play', 'play store']
        : /^(?:ios|iphone|ipad)$/.test(platform)
          ? ['app store']
          : [];
  const out = stores.flatMap((x) => [`on ${x}`, `on the ${x}`, `in the ${x}`, `from the ${x}`]);
  for (const p of PLATFORMS[platform] ?? []) {
    for (const t of things) out.push(`${p} ${t}`, `${t} for ${p}`, `${t} on ${p}`);
    if (!/^(?:mobile|desktop|browser|phone|pc)$/.test(p) || things[0] === 'app')
      out.push(`on ${p}`, `for ${p} phones`, `for ${p} devices`);
    // "Apps for iOS and Android" names each platform.
    if (things[0] === 'app' && SIBLINGS.includes(p)) {
      for (const o of SIBLINGS.filter((x) => x !== p))
        out.push(
          `for ${o} and ${p}`,
          `for ${p} and ${o}`,
          `for ${o} or ${p}`,
          `for ${p} or ${o}`,
          `${o} and ${p} apps`,
          `${p} and ${o} apps`,
          `on ${o} and ${p}`,
          `on ${p} and ${o}`,
        );
    }
  }
  return out;
}

/** Trailing words that add nothing to what a product is: "on-premise version" is found as "on-premise". */
const FILLER_END = new RegExp(
  String.raw`\s+(?:version|versions|edition|editions|option|options|feature|features|service|services|product` +
    String.raw`|products|offering|support|certification|certificate|compliance|report)$`,
  'i',
);
/** A cut-down name must still say something: never a lone word such as "free" or "growth". */
const TOO_VAGUE =
  /^(?:free|basic|pro|plus|premium|business|standard|growth|starter|team|enterprise|personal|instant|easy|fast|new|full)$/i;
/** Words in a number's label that answers often leave out: "Growth plan price" is often just "Growth plan is $39". */
const FIGURE_FILLER =
  /\b(?:price|cost|fee|amount|value|limit|rate|figure|free|abroad|overseas|a\s+month|per\s+month|monthly|each\s+month)\b/gi;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function plurals(t: string): string[] {
  // "boxes" is "box" and "watches" is "watch", not "boxe" and "watche".
  if (/(?:x|ch|sh|ss|zz)es$/i.test(t)) return [t, t.slice(0, -2)];
  // "annuities" is "annuity" and "policy" is "policies"; "days" and "keys" keep their "y".
  if (/[^aeiou]ies$/i.test(t)) return [t, `${t.slice(0, -3)}y`];
  if (/[^aeiou]y$/i.test(t)) return [t, `${t.slice(0, -1)}ies`];
  if (/[^s]s$/i.test(t) && !/(?:ss|us|is)$/i.test(t)) return [t, t.slice(0, -1)];
  if (/(?:s|x|ch|sh)$/i.test(t)) return [t, `${t}es`];
  return [t, `${t}s`];
}

/** The plain verb behind a word such as "staking", "lending" or "trading", or nothing. */
function verbOf(word: string): string[] {
  const m = /^([a-z]{3,})ing$/.exec(word);
  if (!m) return [];
  const stem = m[1]!;
  // "betting" is "bet"; "staking" and "trading" drop an "e"; "lending" and "investing" keep the stem.
  if (/([^aeiouy])\1$/.test(stem)) return [stem.slice(0, -1)];
  return /[^aeiouy][aeiouy][^aeiouywx]$/.test(stem) ? [`${stem}e`, stem] : [stem];
}

/**
 * Verb forms of a product named by an "-ing" word, so "staking" also finds "lets you stake your coins" and
 * "lending" finds "lends your money out". A bare verb such as "stake" is only used with an object or after
 * "to" or "can", so "a stake in the firm" is not read as staking.
 */
function verbForms(term: string): string[] {
  const words = term.split(' ');
  const last = words[words.length - 1]!;
  const out: string[] = [];
  for (const base of verbOf(last)) {
    const third = /(?:s|x|ch|sh)$/.test(base) ? `${base}es` : `${base}s`;
    const past = base.endsWith('e') ? `${base}d` : `${base}ed`;
    const head = words.slice(0, -1).join(' ');
    if (head) {
      // "crypto staking" reads as "stake crypto" or "stake your crypto".
      for (const v of [base, third]) out.push(`${v} ${head}`, `${v} your ${head}`);
      out.push(`${head} ${past}`);
      continue;
    }
    out.push(past);
    for (const obj of [
      'your',
      'their',
      'my',
      'it',
      'them',
      'crypto',
      'coins',
      'tokens',
      'money',
      'funds',
      'cash',
      'savings',
      'assets',
    ])
      out.push(`${base} ${obj}`, `${third} ${obj}`);
    for (const lead of ['to', 'can', 'you', 'users', 'customers', 'and', 'or']) out.push(`${lead} ${base}`);
  }
  return out;
}

/** Every way of writing a product or feature that should count as the same thing. */
export function productVariants(term: string): string[] {
  const base = clean(term.toLowerCase());
  const out = new Set<string>([base]);
  const short = base.replace(FILLER_END, '').replace(/\s+type\s+(?:1|2|i|ii)$/i, '');
  if (short && short !== base && short.length > 3 && !TOO_VAGUE.test(short)) out.add(short);
  // "A native desktop app" is also just "a desktop app", and "a dedicated mobile app" "a mobile app".
  for (const t of [...out]) {
    const plain =
      /^(?:(?:an?|the)\s+)?(?:native|dedicated|standalone|stand-alone|official|separate|proper|full)\s+(.{3,})$/.exec(
        t,
      );
    if (plain && !TOO_VAGUE.test(plain[1]!)) out.add(plain[1]!);
  }
  // "savings interest" is often written "interest on savings" or "savings with interest".
  for (const t of [...out]) {
    const two = /^(\S+)\s+(interest|cashback|rewards|insurance|fees)$/.exec(t);
    if (two) out.add(`${two[2]} on ${two[1]}`).add(`${two[1]} with ${two[2]}`);
  }
  // "interest on balances" is often written "interest on your balance": a word such as "your" or "the" may sit
  // before what the product applies to.
  for (const t of [...out]) {
    const linked = /^(\S+(?:\s+\S+)?)\s+(on|for|in|with|of|from)\s+(\S+(?:\s+\S+)?)$/.exec(t);
    if (!linked || /^(?:your|the|their|my|its|our|a|an)\b/.test(linked[3]!)) continue;
    for (const d of ['your', 'the', 'their', 'my']) out.add(`${linked[1]} ${linked[2]} ${d} ${linked[3]}`);
    // "Savings pots with interest" is said as "savings pots pay 3% interest" or "savings pots that earn interest".
    if (linked[2] === 'with' && /^(?:interest|cashback|rewards?)$/.test(linked[3]!)) {
      for (const v of ['pay', 'pays', 'paying', 'that pay', 'earn', 'earns', 'earning', 'that earn'])
        out.add(`${linked[1]} ${v}`);
      out.add(`${linked[3]} on ${linked[1]}`).add(`${linked[3]} on your ${linked[1]}`);
    }
    // "Your balance earns interest" says the same as "interest on balances".
    if (linked[2] === 'on' && /^(?:interest|cashback|rewards?)$/.test(linked[1]!)) {
      for (const what of new Set([linked[3]!, linked[3]!.replace(/(?<!s)s$/, '')]))
        for (const v of ['earns', 'earn', 'earning', 'pays', 'gets']) out.add(`${what} ${v} ${linked[1]}`);
    }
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
  // "In-flight Wi-Fi" is also just "Wi-Fi", and "solar installation" is "installs solar" or "solar panels".
  for (const t of [...out]) {
    const lead = /^(?:in-?flight|on-?board|built-?in|rooftop|home|onsite|on-site)\s+(.{3,})$/.exec(t);
    // "Home insurance" is not just "insurance": the word says what is insured.
    if (
      lead &&
      !TOO_VAGUE.test(lead[1]!) &&
      !/^home\s+(?:insurance|cover|loans?|mortgages?|equity|improvement|emergency|contents)/.test(t)
    )
      out.add(lead[1]!);
    const job = /^(.{3,}?)\s+(installation|installs|fitting)$/.exec(t);
    if (job)
      for (const v of [
        job[1]!,
        `install ${job[1]}`,
        `installs ${job[1]}`,
        `installing ${job[1]}`,
        `${job[1]} panels`,
        `${job[1]} installs`,
      ])
        out.add(v);
    if (/\bwi-?fi\b/.test(t)) out.add(t.replace(/\bwi-?fi\b/, 'wifi')).add(t.replace(/\bwi-?fi\b/, 'wi-fi'));
    // "self-hosting" is also "self-hosted".
    const ing = /^(.*\b[a-z-]{3,}?)ing$/.exec(t);
    if (ing && /-/.test(t)) out.add(`${ing[1]}ed`);
  }
  // "crypto trading" also reads as "trade crypto" or "buy and sell crypto".
  for (const t of [...out]) {
    const verbNoun = /^(\S+)\s+(trading|trade)$/.exec(t);
    if (verbNoun) for (const v of ['trade', 'buy', 'buy and sell', 'sell']) out.add(`${v} ${verbNoun[1]}`);
  }
  // "A prepaid card" is also "a prepaid Mastercard" or "a prepaid Visa debit card".
  for (const t of [...out]) {
    const card = /^((?:an?\s+)?(?:prepaid|virtual|metal|travel|multi-currency|debit))\s+cards?$/.exec(t);
    if (card)
      for (const v of ['mastercard', 'visa', 'visa card', 'debit card', 'debit mastercard', 'visa debit card'])
        out.add(`${card[1]} ${v}`);
  }
  // "A free trial" is also said as "the trial runs 30 days" or "try it free".
  for (const t of [...out]) {
    if (!/^(?:an?\s+)?free\s+trial$/.test(t)) continue;
    for (const v of [
      'trial runs',
      'trial lasts',
      'trial period',
      'try it free',
      'try it for free',
      'try for free',
      'free to try',
      'trial is free',
    ])
      out.add(v);
  }
  // "An Android app" is also "an app for Android" or "on Android".
  for (const t of [...out]) for (const v of platformVariants(t)) out.add(v);
  // "staking" is also said as "stake your coins", "stakes your crypto" or "staked"; "lending" as "lend your".
  for (const t of [...out]) for (const v of verbForms(t)) out.add(v);
  for (const t of [...out]) for (const p of plurals(t)) out.add(p);
  return [...out].filter((t) => t.length > 1);
}

/** The places named in a piece of text, one entry per group of names, so "the US" and "America" are one place. */
/** Each place named in a text, with where it sits, its name as a finding says it, and the place it is part of. */
export function namedPlaces(
  text: string,
): { index: number; at: number; text: string; name: string; partOf?: number }[] {
  return PLACES.flatMap((g, i) => {
    const m = placeMatch(text, g);
    if (!m) return [];
    const whole = PART_OF[g[0]!] ?? (EU_MEMBERS.includes(g[0]!) ? 'EU' : undefined);
    const partOf = whole ? PLACES.findIndex((x) => x[0] === whole) : undefined;
    return [{ index: i, at: m.index, text: m[0], name: placeName(g), ...(partOf !== undefined ? { partOf } : {}) }];
  });
}

/**
 * Every place named in a text, each time it is named, in order: "$119.99 in the US, £89.99 in the UK" names the US
 * and then the UK. Each has its group, and the group of the bigger place it is part of, as the EU for Germany.
 */
export function placeMentions(text: string): { at: number; end: number; index: number; partOf?: number }[] {
  const out: { at: number; end: number; index: number; partOf?: number }[] = [];
  const longer = [...text.matchAll(globalOf(ALL_PLACE_NAMES))];
  PLACES.forEach((g, i) => {
    if (!anyWord(g).test(text)) return;
    const whole = PART_OF[g[0]!] ?? (EU_MEMBERS.includes(g[0]!) ? 'EU' : undefined);
    const partOf = whole ? PLACES.findIndex((x) => x[0] === whole) : undefined;
    for (const m of text.matchAll(globalOf(g))) {
      // "Ireland" in "Northern Ireland" is not Ireland.
      const inside = longer.some(
        (l) =>
          l[0].length > m[0].length &&
          l.index! <= m.index! &&
          m.index! + m[0].length <= l.index! + l[0].length &&
          !g.some((t) => t.toLowerCase() === l[0].toLowerCase()),
      );
      if (!inside)
        out.push({ at: m.index!, end: m.index! + m[0].length, index: i, ...(partOf !== undefined ? { partOf } : {}) });
    }
  });
  return out.sort((a, b) => a.at - b.at);
}

/** How the place with this index from placeMentions is written in a sentence: "the UK". */
export function placeTitle(index: number): string {
  return placeName(PLACES[index]!);
}

/** How a place named in a text is written in a sentence, such as "the US" for "United States", or nothing. */
export function placeLabel(text: string): string | undefined {
  const lead = placeMentions(text)[0];
  return lead ? placeName(PLACES[lead.index]!) : undefined;
}

export function placesIn(text: string): number[] {
  return PLACES.flatMap((g, i) => (placeMatch(text, g) ? [i] : []));
}

/** Every way of naming a place. Unknown places keep only what the brand wrote. */
/** Big cities stand for their nation when the facts name the nation: "you can get it in Glasgow" says it serves Scotland. */
const CITIES: Record<string, string[]> = {
  england: [
    'London',
    'Manchester',
    'Birmingham',
    'Leeds',
    'Liverpool',
    'Bristol',
    'Sheffield',
    'Newcastle',
    'Nottingham',
  ],
  scotland: ['Glasgow', 'Edinburgh', 'Aberdeen', 'Dundee', 'Inverness'],
  wales: ['Cardiff', 'Swansea'],
  'northern ireland': ['Belfast', 'Derry', 'Londonderry'],
};

export function placeVariants(terms: string[]): string[] {
  const out = new Set(terms.map(clean).filter(Boolean));
  for (const t of terms) {
    const bare = clean(t).replace(/^the\s+/i, '');
    const group = PLACES.find((g) => g.some((x) => x.toLowerCase() === bare.toLowerCase()));
    if (group) for (const x of group) out.add(x);
    for (const c of CITIES[bare.toLowerCase()] ?? []) out.add(c);
  }
  return [...out];
}

/** Ways an answer might name a published number, from the label the brand gave it. Names are the brand's own
 * names: a plan word such as "Plus" on its own is too vague, but "Pennywren Plus" says which price is meant. */
export function figureVariants(terms: string[], names: string[] = []): string[] {
  // A label pasted with stray marks, such as "/ Taker fee", is read without them.
  const out = new Set(
    terms
      .map((t) =>
        clean(
          t
            .toLowerCase()
            .replace(/^[^a-z0-9£$€]+/, '')
            .replace(/[^a-z0-9%)]+$/, ''),
        ),
      )
      .filter(Boolean),
  );
  // A long or untidy label is also named by its nearest noun: "Withdrawal fee for GBP" is the "withdrawal fee".
  for (const t of [...out]) {
    if (t.split(' ').length < 3) continue;
    const head =
      /(?:^|\s)([a-z][\w-]{3,})\s+(fee|price|rate|charge|cost|deposit|balance|limit|discount|allowance|retention)\b/.exec(
        t,
      );
    if (
      head &&
      !TOO_VAGUE.test(head[1]!) &&
      !/^(?:monthly|annual|yearly|weekly|daily|total|minimum|maximum|extra|additional|standard|current|interest|that|this|with|from)$/.test(
        head[1]!,
      )
    )
      out.add(`${head[1]} ${head[2]}`);
  }
  // "Dealing charge" is said as "dealing fees", and "account fee" as "account charge": the two words name one thing.
  for (const t of [...out]) {
    const fc = /^(.+?)\s+(fee|charge)s?$/.exec(t);
    if (fc && !TOO_VAGUE.test(fc[1]!) && /[a-z]{3}/.test(fc[1]!))
      out.add(`${fc[1]} ${fc[2] === 'fee' ? 'charge' : 'fee'}`);
  }
  for (const t of [...out]) {
    const core = clean(
      t
        .replace(FIGURE_FILLER, ' ')
        .replace(/\bfor\b\s*$/i, '')
        .replace(/^\s*(?:the|for|of)\s+/i, ''),
    );
    // A label cut down to one word, such as "fee" or "spending", would match far too much.
    if (core && core !== t && core.includes(' ')) out.add(core);
    // "Sending money abroad fee" is said as "sending money abroad" or, by its other names, "international transfers".
    const thing = clean(t.replace(/\s+(?:fees?|prices?|costs?|charges?)$/i, ''));
    if (thing !== t && thing.includes(' ') && !TOO_VAGUE.test(thing)) out.add(thing);
    // "Easy Saver pot interest rate" is said as "the Easy Saver pot pays 3.85%": the product named without "interest".
    const product = clean(core.replace(RATE_WORDS, ' '));
    if (product && product !== core && product.includes(' ')) out.add(product);
    // "Plus plan price" is said as "Pennywren Plus is £7.99 a month", and "Team price" as "Larkfield Team costs".
    const plan = clean(core.replace(PLAN_WORDS, ' '));
    if (plan && !plan.includes(' ') && TOO_VAGUE.test(plan))
      for (const n of names) if (n.trim()) out.add(clean(`${n.toLowerCase()} ${plan}`));
    // "Team price", "Team plan" and "the Team plan costs" name the same price: a plan's price is named by its plan.
    const priced = /^(.+?)\s+(?:price|pricing|cost|subscription\s+price)$/.exec(t);
    if (priced && !ONE_PLAN_WORD.test(priced[1]!) && priced[1]!.split(' ').length <= 2) out.add(`${priced[1]} plan`);
    // "Free cash withdrawals limit" is said as "withdraw £400 a month for free".
    for (const [noun, verb] of NOUN_VERB) {
      if (!new RegExp(`(?:^|\\s)${noun}$`).test(core)) continue;
      // "take out" is "takes out" and "taking out": the verb changes, not the word after it.
      const [head, ...tail] = verb.split(' ');
      const rest = tail.length ? ` ${tail.join(' ')}` : '';
      out
        .add(verb)
        .add(`${head}s${rest}`)
        .add(`${head!.replace(/e$/, '')}ing${rest}`);
    }
  }
  // "Late fee" is said as "late payments cost £8" or "£8 per missed payment": a fee named by what triggers it.
  for (const t of [...out]) for (const [re, said] of SAID_AS) if (re.test(t)) for (const w of said) out.add(w);
  for (const t of [...out]) for (const v of productVariants(t)) out.add(v);
  return [...out];
}

const SAID_AS: [RegExp, string[]][] = [
  [
    /^late(?:\s+payment)?\s+(?:fees?|charges?)$/,
    [
      'late payment',
      'late payments',
      'missed payment',
      'missed payments',
      'paying late',
      'pay late',
      'payment is late',
    ],
  ],
  [
    /^(?:exit|early\s+(?:exit|termination|repayment|cancellation))\s+(?:fees?|charges?)$/,
    [
      'leave early',
      'leaving early',
      'early exit',
      'exit early',
      'end the contract early',
      'break the contract',
      'early termination',
      'switch away early',
    ],
  ],
  [/^cancell?ation\s+(?:fees?|charges?)$/, ['cancel', 'cancelling', 'canceling', 'cancellation']],
  [/^overdraft\s+(?:fees?|charges?)$/, ['overdrawn', 'go overdrawn', 'overdraw']],
  // "A 30-day money-back guarantee" is said as "30 days to get your money back" or "a refund within 30 days".
  [
    /^(?:money[- ]back\s+guarantee|refund\s+(?:period|window)|cooling[- ]off(?:\s+period)?)$/,
    [
      'money back',
      'your money back',
      'full refund',
      'refund window',
      'refund period',
      'cooling-off period',
      'cooling off period',
      'change your mind',
    ],
  ],
];

const RATE_WORDS = /\b(?:interest|aer|apr|apy|yield|return)\b/gi;
const PLAN_WORDS = /\b(?:plan|tier|subscription|package|membership)\b/gi;
const ONE_PLAN_WORD = /\b(?:plan|tier|subscription|package|membership)\b/i;
/** Things customers do, named as nouns in a label and as verbs in answers. Only words specific enough to stand alone. */
const NOUN_VERB: [string, string][] = [
  ['withdrawals', 'withdraw'],
  ['withdrawal', 'withdraw'],
  ['withdrawals', 'take out'],
  ['withdrawal', 'take out'],
  ['top-ups', 'top up'],
  ['top ups', 'top up'],
];

/** The words of a number's label that say which number it is, such as "api" in "API rate limit". */
export function labelWords(label: string): string[] {
  return clean(
    label
      .toLowerCase()
      .replace(FIGURE_FILLER, ' ')
      .replace(PLAN_WORDS, ' ')
      .replace(/\b(?:the|for|of|on|per|and|a|an|to|in|with|max(?:imum)?|min(?:imum)?|cap|total|number)\b/g, ' '),
  )
    .split(' ')
    .filter((w) => w.length >= 2 && !TOO_VAGUE.test(w) && /[a-z]/.test(w));
}

/** A whole-word pattern for product words, used like a RegExp. "free plan" also finds "free forever plan",
 * "free starter plan" and "free-for-life plan", with up to two words between, but not "free on every plan". */
export function productRe(terms: string[]): {
  exec(text: string): RegExpExecArray | null;
  test(text: string): boolean;
} {
  const res = [anyWord(terms)];
  const gapped = [
    ...new Set(
      terms
        .map((t) =>
          /^free\s+(plans?|tiers?|versions?|accounts?|subscriptions?|packages?|options?)$/i
            .exec(t.trim())?.[1]
            ?.toLowerCase(),
        )
        .filter((x): x is string => !!x),
    ),
  ];
  if (gapped.length) {
    const stop =
      '(?:on|in|with|at|to|of|for|the|a|an|every|any|all|each|your|their|its|our|this|that|paid|and|or|but|is|are|was|trial)';
    const word = `(?!${stop}\\b)[a-z]+(?:-[a-z]+)*`;
    res.push(
      new RegExp(
        `(?<![a-z0-9])free(?:-[a-z]+){0,3}(?:\\s+${word}){0,2}[\\s-]+(?:${gapped.join('|')})(?![a-z0-9])`,
        'i',
      ),
    );
  }
  // "5x margin", "trade on margin": margin trading said without the word "trading".
  if (terms.some((t) => /^(?:margin\s+(?:trading|accounts?)|leverage(?:d\s+trading)?)$/i.test(t.trim())))
    res.push(
      /\b(?:\d+(?:\.\d+)?\s*x\s+(?:margin|leverage)|(?:trade|trading|buy|buying|sell|selling|invest|investing)\s+on\s+margin)\b/i,
    );
  // "Pays 3% on your balance" is interest, said without the word.
  if (terms.some((t) => /^interest$/i.test(t.trim())))
    res.push(
      new RegExp(
        String.raw`\b(?:pays?|paying|paid|earns?|earning|gives?|giving|offers?|offering|gets?` +
          String.raw`|getting)\s+(?:you\s+)?(?:up\s+to\s+|about\s+|around\s+` +
          String.raw`|roughly\s+)?\d+(?:\.\d+)?\s?%\s+(?:a\s+year\s+|p\.?a\.?\s+|annually\s+` +
          String.raw`|a\s+month\s+)?on\s+(?:your\s+|the\s+|any\s+|all\s+|its\s+)?(?:\w+\s+)?(?:balances?` +
          String.raw`|savings|money|deposits?|cash|funds)\b`,
        'i',
      ),
    );
  const exec = (text: string) =>
    res
      .map((r) => r.exec(text))
      .filter((m): m is RegExpExecArray => !!m)
      .sort((a, b) => a.index - b.index)[0] ?? null;
  return { exec, test: (text: string) => !!exec(text) };
}

/**
 * Plan names in a price's label, as the brand writes them: "Studio" in "Studio price", "Firm" in "Firm plan price".
 * They are matched only with their capital, so "Firm comes in at $99" names the Firm price but "a CPA firm" does not.
 * A plan word such as "Plus" or "Team" also needs the capital, and must not be followed by a comma or colon, so
 * "Plus, there is a fee" is not the Plus price.
 */
export function planNames(label: string, names: string[] = []): string[] {
  const t = label.trim();
  const name = nameAtStart(t, names);
  const rest = name ? t.slice(name.length).trim() : t;
  const m =
    /^([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?)(?:\s+(?:plan|tier))?\s+(?:price|pricing|cost|subscription(?:\s+price)?)$/.exec(
      rest,
    );
  if (!m || /^(?:Free|Monthly|Annual|Yearly|Minimum|Maximum|Total|Average|Base|Starting|Entry)$/.test(m[1]!)) return [];
  return [m[1]!];
}

/**
 * "Basic FX fee", "Standard FX fee", "Plus FX fee": rows that differ only in a capitalised first word are one number
 * for each plan, so each is read only where its plan is named, and "Lower 0.59% FX fee" under no plan name is left alone.
 */
export function siblingPlans(labels: string[]): Map<string, string> {
  const groups = new Map<string, { label: string; plan: string }[]>();
  for (const label of labels) {
    // "Maker fee" and "Taker fee" are two kinds of fee, not two plans: the shared name has to be two words or more.
    const m = /^([A-Z][a-z]+\+?)\s+(\S.*)$/.exec(label.trim());
    if (!m || /^(?:Monthly|Annual|Yearly|Minimum|Maximum|Total|Average|Base|Starting|Entry|Fee|Price|The)$/.test(m[1]!))
      continue;
    const key = m[2]!.toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), { label, plan: m[1]! }]);
  }
  // "Buildings maximum payout" and "Contents maximum payout" are two things, not two plans. A row is a plan's only when
  // some name in its group is a plan the facts price: "Standard price billed monthly", "Plus plan price".
  const priced = new Set(
    labels.flatMap(
      (l) => /^([A-Z][a-z]+\+?)\s+(?:plan\s+|tier\s+)?(?:price|pricing|subscription)\b/.exec(l.trim())?.[1] ?? [],
    ),
  );
  // A one-word shared name, such as "Pro participants" and "Business participants", is a plan's only when two of the
  // names are priced plans.
  const out = new Map<string, string>();
  for (const [key, g] of groups.entries()) {
    const plans = new Set(g.map((x) => x.plan));
    const pricedHere = [...plans].filter((x) => priced.has(x)).length;
    if (plans.size >= 2 && (/\s/.test(key) ? pricedHere >= 1 : pricedHere >= 2))
      // "Free Brand Kits" beside "Pro Brand Kits" and "Business Brand Kits" is the free plan's, but "Free ATM
      // withdrawals" is a free allowance unless two priced plans sit in the same group.
      for (const x of g) if (x.plan !== 'Free' || pricedHere >= 2) out.set(x.label, x.plan);
  }
  // Once a word is known to name a plan, every row that starts with it is that plan's: "Basic meeting length" when
  // "Basic participants" sits beside "Pro participants".
  const known = new Set([...out.values()]);
  for (const g of groups.values())
    for (const x of g) if (known.has(x.plan) && x.plan !== 'Free' && !out.has(x.label)) out.set(x.label, x.plan);
  // "Fully managed management fee", "Fully managed fund costs" beside "Fixed allocation management fee" and "Fixed
  // allocation fund costs": a name of up to three words that heads rows of two or more kinds, each kind given for two or
  // more such names, is a plan or a style, though it is not one capitalised word. "Share dealing charge" beside "Fund
  // dealing charge" is one kind only, so "Share" and "Fund" stay kinds of deal.
  const bySuffix = new Map<string, Set<string>>();
  const split = (label: string, k: number) => {
    const w = label.trim().split(/\s+/);
    return w.length > k && /^[A-Z]/.test(w[0]!)
      ? { head: w.slice(0, k).join(' '), rest: w.slice(k).join(' ').toLowerCase() }
      : undefined;
  };
  for (const label of labels)
    for (let k = 1; k <= 3; k++) {
      const p = split(label, k);
      if (p) bySuffix.set(p.rest, (bySuffix.get(p.rest) ?? new Set()).add(p.head));
    }
  const kinds = new Map<string, number>();
  for (const heads of bySuffix.values())
    if (heads.size >= 2) for (const h of heads) kinds.set(h, (kinds.get(h) ?? 0) + 1);
  for (const label of labels) {
    if (out.has(label)) continue;
    for (let k = 3; k >= 1; k--) {
      const p = split(label, k);
      if (
        p &&
        (kinds.get(p.head) ?? 0) >= 2 &&
        (bySuffix.get(p.rest)?.size ?? 0) >= 2 &&
        !/^(?:Monthly|Annual|Yearly|Minimum|Maximum|Total|Average|Base|Starting|Entry|Fee|Price|The|Free)$/.test(p.head)
      ) {
        out.set(label, p.head);
        break;
      }
    }
  }
  return out;
}

// A market row for every other place: "everywhere else", "all other countries", "the rest of the world".
export const REST_OF_WORLD =
  /^(?:everywhere|anywhere)\s+else$|^(?:all\s+)?other\s+(?:countries|places|markets|regions)$|^the\s+rest\s+of\s+the\s+world$/i;

// A market row for everywhere but the home market: "customers outside the UK", "overseas customers", "non-UK residents".
export const OUTSIDE_ROW = new RegExp(
  String.raw`^(?:(?:customers|people|residents|clients|users|anyone|everyone)\s+)?` +
    String.raw`(?:outside(?:\s+of)?\s+(?:the\s+)?[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?` +
    String.raw`|(?:living\s+)?(?:overseas|abroad))$` +
    String.raw`|^(?:overseas|non-[A-Z]{2,3})\s+(?:customers|residents|clients|users)$`,
  'i',
);

/** How a group of place names is written in a sentence: "the US", "Canada". */
function placeName(group: string[]): string {
  const first = group[0]!;
  return /^(?:US|UK|EU|UAE|Netherlands|Scottish Islands|Channel Islands|Isle of Man)$/.test(first)
    ? `the ${first}`
    : first;
}

// Words for a limit on something free, when the brand has only one such limit: "at no charge", "for free".
const FREE_WORDS = [
  'for free',
  'free of charge',
  'at no charge',
  'at no cost',
  'without charge',
  'with no charge',
  'no charge',
  'no fee',
  'fee-free',
  'free up to',
  'cost nothing',
  'costs nothing',
  'for nothing',
  'without paying',
  'without a fee',
  'without any fee',
  'without being charged',
  'pay nothing',
  "don't pay",
  'don’t pay',
  "won't pay",
  'won’t pay',
  "doesn't charge",
  'doesn’t charge',
  'does not charge',
  "won't charge",
  'won’t charge',
  'no fees',
];
const FREE_LIMIT = /\bfree\b/i;
const LIMIT_LABEL = /\b(?:limit|allowance|cap)\b/i;
// A rate's own name for its unit: "3.85% AER" is the only AER rate a brand gives, so "pays 4.4% AER" names it.
const RATE_NAME = /\b(AER|APR|APY)\b/;

/** The facts with every variant added. Used only inside the checks. */
export function withVariants(facts: BrandFacts): BrandFacts {
  const names = [facts.name, ...facts.aliases];
  const freeLimits = facts.figures.filter(
    (f) => FREE_LIMIT.test(f.label) && LIMIT_LABEL.test(f.label) && amounts(f.value)[0]?.unit === 'money',
  );
  const rateNames = facts.figures.map((f) => RATE_NAME.exec(f.value)?.[1]).filter((x): x is string => !!x);
  // "Everywhere else: no" stands for every place the facts do not name, so "available in the United Kingdom" is
  // checked against it when the brand is only available in the US and Canada.
  const markets = facts.markets.map((m) => ({ ...m, terms: placeVariants(m.terms) }));
  // "Customers outside the UK: no" also stands for every place the facts do not name, but keeps its own words
  // ("expats", "non-UK residents") as a row of its own.
  const rest =
    markets.find((m) => REST_OF_WORLD.test(m.market.trim())) ??
    markets.find((m) => !m.available && OUTSIDE_ROW.test(m.market.trim()));
  const named = new Set(markets.filter((m) => m !== rest).flatMap((m) => placesIn(m.terms.join(' | '))));
  // A part of the UK, or an EU member, that the facts leave out takes the answer of the whole it belongs to.
  const rowFor = (place: string) =>
    markets.find((m) => m !== rest && placesIn(m.terms.join(' | ')).includes(PLACES.findIndex((g) => g[0] === place)));
  const parts: typeof markets = [];
  PLACES.forEach((g, i) => {
    if (named.has(i)) return;
    const whole = PART_OF[g[0]!] ? rowFor(PART_OF[g[0]!]!) : EU_MEMBERS.includes(g[0]!) ? rowFor('EU') : undefined;
    if (!whole) return;
    parts.push({ market: placeName(g), terms: g, available: whole.available, note: whole.note, guessed: true });
    named.add(i);
  });
  // "Not available in the US" covers Alaska and Puerto Rico; "only in the UK" leaves out Quebec as part of Canada.
  for (const [inner, whole] of Object.entries(INSIDE_UNSERVED)) {
    const i = PLACES.findIndex((g) => g[0] === inner);
    if (named.has(i)) continue;
    named.add(i);
    const w = PLACES.findIndex((g) => g[0] === whole);
    const row = rowFor(whole) ?? (rest && !named.has(w) ? rest : undefined);
    // A US state is part of the US for certain, so it is a sure read; a territory or a province is only a guess.
    if (row && !row.available)
      parts.push({
        market: placeName(PLACES[i]!),
        terms: PLACES[i]!,
        available: false,
        note: row.note,
        guessed: !US_STATES.has(inner),
      });
  }
  const others = rest
    ? PLACES.flatMap((g, i) =>
        named.has(i)
          ? []
          : [
              {
                market: placeName(g),
                terms: g,
                available: rest.available,
                note: rest.note,
                guessed: !OUTSIDE_ROW.test(rest.market.trim()),
              },
            ],
      )
    : [];
  const sibling = siblingPlans(facts.figures.map((f) => f.label));
  return {
    ...facts,
    products: facts.products.map((p) => ({ ...p, terms: [...new Set(p.terms.flatMap(productVariants))] })),
    markets: [...markets.filter((m) => m !== rest || !REST_OF_WORLD.test(m.market.trim())), ...parts, ...others],
    figures: facts.figures.map((f) => {
      if (f.needs?.length) return f;
      const extra = [
        ...(freeLimits.length === 1 && freeLimits[0] === f ? FREE_WORDS : []),
        ...(RATE_NAME.exec(f.value) && rateNames.filter((r) => r === RATE_NAME.exec(f.value)![1]).length === 1
          ? [RATE_NAME.exec(f.value)![1]!]
          : []),
      ];
      // "Free trial: 30 days" is said as "a two-week trial": a length of time is named by its one word.
      const word = labelWords(f.label);
      if (word.length === 1 && word[0]!.length >= 4 && amounts(f.value)[0]?.time) extra.push(word[0]!);
      // "Try it free for 30 days" names the free trial without the word "trial".
      if (/\btrial\b/i.test(f.label) && amounts(f.value)[0]?.time)
        extra.push('try it free', 'try it for free', 'try free', 'try for free', 'test it free', 'free for');
      // "Skims 1% off each transfer", "takes a 1% cut": a fee named by what it does, when the value is a share.
      if (
        /\b(?:fee|charge|commission)s?\b/i.test(f.label) &&
        amounts(f.value)[0]?.unit === 'percent' &&
        f.terms.some((t) => /^(?:fees?|charges?|commission)$/i.test(t))
      ) {
        extra.push(
          'skims',
          'skim',
          'takes a cut of',
          'takes a cut',
          'a cut of',
          'deducts',
          'knocks off',
          'shaves off',
          'keeps',
          'pockets',
        );
      }
      const plans = planNames(f.label, names);
      const own = !f.scope?.length && !plans.length ? sibling.get(f.label) : undefined;
      // "Fully managed" typed as a word of "Fully managed fund costs" says whose cost it is, not what it is: a plan's
      // name read as the figure's own word would make every number in that plan's column this one.
      const whose = [...(f.scope ?? []), ...(own ? [own] : []), ...plans].map((w) => w.toLowerCase());
      // "Shipping price" has no kind past its name, so there the name is the thing and stays a word of it.
      const kindLeft = whose.some((w) =>
        /\w/.test(
          f.label
            .toLowerCase()
            .replace(w, '')
            .replace(/\b(?:price|fee|cost|costs|charge)\b/g, ''),
        ),
      );
      const kindTerms = kindLeft ? f.terms.filter((t, i) => i === 0 || !whose.includes(t.toLowerCase())) : f.terms;
      return {
        ...f,
        terms: [...figureVariants(kindTerms, names), ...extra],
        ...(plans.length ? { plans } : {}),
        ...(own ? { scope: [own] } : {}),
      };
    }),
  };
}
