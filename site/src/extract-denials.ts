// Products the page says it does not offer, and the kind of firm it sounds like.
import { type Category } from '../../src/core/types.js';
import { CONDITION, ENTITY } from '../../src/core/engine.js';
import { words } from './extract-text.js';
import { COUNTRIES, countryRe } from './extract-places.js';

// "Staking is not available to US customers": a product kept from some places, not the brand as a whole.
export const PRODUCT_NOT_IN = new RegExp(
  String.raw`^(?:The\s+)?([A-Z][\w-]*(?:\s+[a-z][\w-]*){0,3})\s+(?:is|are)(?:\s+not|n['’]t)\s+` +
    String.raw`(?:currently\s+|yet\s+)?(?:available|offered|possible|supported)\b`,
);

// What a page says the firm does not offer: "We do not offer loans, overdrafts or crypto", "Pennywick doesn't pay
// interest on balances", "There is no on-premise version", "We offer no free plan".
const DENIAL = new RegExp(
  String.raw`\b(?:[Ww]e|[Ii]t|[Tt]hey|(?!(?:You|Customers?|Users?|People|If|When|Who|Some|Most|Many|Members` +
    String.raw`|Please|Banks?|Firms?|Others?|I)\b)[A-Z][\w-]*(?:\s+[A-Z][\w-]*)?|and|but|nor)\s+` +
    String.raw`(?:do(?:es)?\s+not|do(?:es)?n['’]t|can(?:not|['’]t))\s+(?:currently\s+|yet\s+)?` +
    String.raw`(?:offer|provide|pay|have|support|sell|issue|run|give|make|stock|carry|prescribe|supply` +
    String.raw`|arrange)\s+(?:any\s+)?([^.;:!?]+)|\b[Tt]here\s+(is|are)\s+no\s+([^.;:!?]+)` +
    String.raw`|\b[Tt]here['’]s\s+no\s+([^.;:!?]+)` +
    String.raw`|\b(?:[Ww]e|[Ii]t)\s+(?:offer|provide|ha(?:s|ve))\s+no\s+([^.;:!?]+)`,
  'g',
);
// Charges, conditions and promises are not products: "No fee to send money", "There is no minimum balance".
export const NOT_A_PRODUCT = new RegExp(
  String.raw`\b(?:fees?|charges?|costs?|interest|commission|minimums?|minimum\s+balance|limits?|contracts?` +
    String.raw`|commitments?|lock-?in|credit\s+card|card\s+required|setup|paperwork|catch|hidden|surprises?` +
    String.raw`|need|way|time|reason|guarantee|risk|data|information|details)\b` +
    String.raw`|^(?:your|our|this|that|these|those|it|them|one|anything|everything)\b`,
  'i',
);

/** "an on-premise version" and "on-premise version" are the same product. */
// A hedge at the end of a product name: "(coming soon)", ", on our roadmap", "yet".
export const HEDGE_TAIL = new RegExp(
  String.raw`\s*(?:\((?:[^)]*\b(?:coming|soon|roadmap|planned|later|future|beta|waitlist|not\s+yet)\b[^)]*)\)` +
    String.raw`|[,;:]?\s*\b(?:coming\s+soon|on\s+(?:our|the)\s+roadmap|planned(?:\s+for\s+later)?|not\s+yet|yet` +
    String.raw`|for\s+now|at\s+the\s+moment|right\s+now|today)\b)\s*[.!]?\s*$`,
  'i',
);
export const bareName = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/^(?:a|an|the|any)\s+/, '');

// "Stocks and shares ISAs aren't available", "Crypto is not offered": a product named before the denial.
const NOT_AVAILABLE = new RegExp(
  String.raw`(?:^|[.;:!?]\s+|,\s*)([A-Za-z][\w\s&'’-]{1,60}?)\s+(?:is|are)(?:\s+not|n['’]t)\s+` +
    String.raw`(?:currently\s+|yet\s+)?(?:available|offered|supported)\b` +
    String.raw`(?!\s+(?:in|outside|to|for|beyond|anywhere|everywhere|on\s+the\s+free))`,
  'g',
);
// "Elmsworth is not a bank", "we are not a CPA firm": what the firm is not.
const NOT_A = new RegExp(
  String.raw`\b(?:[A-Z][\w-]*|[Ii]t|[Ww]e)\s+(?:is|are)(?:\s+not|n['’]t)\s+(a|an)\s+([^.;:!?,()]+?)` +
    String.raw`(?=\s*(?:[.;:!?,()]|$)|\s+(?:and|but|so|because|which|while|or|nor)\b)`,
  'g',
);

// Labels for a limit or an allowance, which belong to the product or plan the heading names.
export const LIMITISH =
  /\b(?:minimum|maximum|limit|balance|deposit|allowance|included|retention|cap|users?\s+limit)\b/i;
// Headings that name a section of the page, not a product or plan.
const SECTION_WORDS = new RegExp(
  String.raw`\b(?:fees?|pricing|prices?|limits?|availability|rates?|charges?|overview|plans?|features?` +
    String.raw`|included|add-ons?|overage|faq|frequently|legal|terms|refunds?|protection|regulation|trading` +
    String.raw`|about|contact|support|what|why|how|savings|accounts?|products?|services?|options?|details` +
    String.raw`|summary|key|important)\b`,
  'i',
);

/** Whether a heading names a product or plan, such as "Easy Saver" or "Starter", and not a section such as "Fees". */
export function productHeading(h: string): boolean {
  return /^[A-Z0-9]/.test(h) && words(h) <= 4 && !SECTION_WORDS.test(h) && !/[:?]/.test(h);
}

/** The ways an answer names a product from its heading: "One-Year Fixed Bond" is also "Fixed Bond" and "one-year bond". */
export function scopeNames(heading: string, raw = heading): string {
  const out = new Set<string>([heading, raw]);
  for (const h of [heading, raw]) {
    const ws = h.split(/\s+/);
    if (ws.length >= 3) out.add(ws.slice(1).join(' '));
    if (ws.length >= 3) out.add(`${ws[0]} ${ws[ws.length - 1]}`);
  }
  return [...out].join(', ');
}

/** The names of a plan, for a number that belongs to it. "Free" alone opens too many sentences, so it is "free plan". */
export function planScope(plan: string): string {
  return /^free$/i.test(plan) ? 'free plan, free tier, free version' : plan;
}

// Names with "and" inside them, which are one thing and are never split: "stocks and shares ISAs".
const COMPOUNDS = new RegExp(
  String.raw`\b(?:stocks\s+and\s+shares|buy\s+and\s+sell|click\s+and\s+collect|terms\s+and\s+conditions` +
    String.raw`|health\s+and\s+safety|research\s+and\s+development|profit\s+and\s+loss` +
    String.raw`|mergers\s+and\s+acquisitions|bed\s+and\s+breakfast|fish\s+and\s+chips|pick\s+and\s+mix` +
    String.raw`|buildings\s+and\s+contents|fixtures\s+and\s+fittings|life\s+and\s+critical\s+illness` +
    String.raw`|savings\s+and\s+loans?|bricks\s+and\s+mortar|black\s+and\s+white|hot\s+and\s+cold)\b`,
  'gi',
);
const JOINED = '\u0001';
export const protect = (s: string) => s.replace(COMPOUNDS, (m) => m.replace(/\s+and\s+/i, JOINED));
const unprotect = (s: string) => s.replace(new RegExp(JOINED, 'g'), ' and ');
// A rule for a while, not a product: "No withdrawals during the term", "No transfers before the end of the year".
const TIME_RULE = /\b(?:during|before|until|within|after)\s+(?:the|its|your|a|an|each|every)\b|\bat\s+any\s+time\b/i;
// A word that describes and needs a noun after it: "self-hosted", "native", "on-premise". Never a product on its own.
const DESCRIBER = new RegExp(
  String.raw`^(?:(?:a|an|the)\s+)?(?:[\w]+-)?` +
    String.raw`(?:[a-z]+(?:ed|ive|al|ic|ible|able|ful|less|ous)|native|mobile|desktop|online|on-?premises?` +
    String.raw`|on-?prem|cloud|web|local|offline|dedicated|standalone)$`,
  'i',
);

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
    const article =
      /^(?:a|an)\s/i.test(items[0]?.trim() ?? '') && !/^(?:a|an|the)\s/i.test(item)
        ? /^[aeiou]/i.test(item)
          ? 'an '
          : 'a '
        : '';
    // "home, car, life or contents insurance": each item before the last takes its noun, "home insurance".
    if (
      head &&
      raw !== items[items.length - 1] &&
      /^(?:insurance|cover|loans?|mortgages?|accounts?|cards?|bonds?|policies|plans?|finance)$/i.test(head) &&
      /^[a-z][a-z-]*$/i.test(item)
    )
      return [`${item} ${head}`];
    if (DESCRIBER.test(item) && !/^(?:cash|crypto|savings|loans?)$/i.test(item))
      return head && !DESCRIBER.test(head) ? [`${article}${item} ${head}`] : [];
    if (
      placeHead &&
      raw !== items[0] &&
      COUNTRIES.some((c) => (countryRe(c).exec(item)?.[0].length ?? 0) >= item.replace(/^the\s+/i, '').length - 1)
    )
      return [`${placeHead[1]} ${item}`];
    return [raw !== items[0] && article && !/s$/i.test(item) && !/\bin\s/.test(item) ? `${article}${item}` : item];
  });
}

/** The products a line says the firm does not offer, each as the page names it. */
// A company the page says is not the brand, and what that company does: "Not to be confused with Swiftloop Pay, a
// different company that sells card terminals to shops", "We are not connected to Bexmoor Ltd, which offers loans".
export const LOOKALIKE = new RegExp(
  String.raw`\b(?:[Nn]ot\s+to\s+be\s+confused\s+with` +
    String.raw`|(?:[Ww]e\s+are|[Ww]e['’]re|[Ww]e\s+have|[Ww]e['’]ve)\s+(?:not|no)\s+` +
    String.raw`(?:connected|affiliated|related|linked|connection)\s+(?:to|with)` +
    String.raw`|[Nn]ot\s+(?:connected|affiliated|related|linked)\s+(?:to|with)` +
    String.raw`|[Nn]ot\s+the\s+same\s+(?:company\s+)?as)\s+((?:[A-Z][\w&'’-]*\s?){1,4}?),?\s+` +
    String.raw`(?:(?:a|an|which\s+is\s+a|which\s+is\s+an)\s+(?:different|separate|unrelated|other)\s+` +
    String.raw`(?:company|firm|business|brand)\s+)?(?:that|which|who)\s+(?:also\s+)?` +
    String.raw`(sells|offers|provides|makes|runs|supplies|rents|issues)\s+([a-z][a-z -]{2,40}?)` +
    String.raw`(?=\s+(?:to|for|in|across|from)\b|[.,;)]|$)`,
  'g',
);

export function denied(line: string): string[] {
  const out: string[] = [];
  const push = (name: string) => {
    name = unprotect(name);
    if (!out.some((x) => bareName(x) === bareName(name))) out.push(name);
  };
  line = protect(line);
  for (const m of line.matchAll(NOT_AVAILABLE)) {
    const subject = m[1]!.trim().replace(/^(?:and|but|also|sadly|currently|unfortunately)\s+/i, '');
    const n = subject.split(/\s+/).length;
    if (
      n > 6 ||
      NOT_A_PRODUCT.test(subject) ||
      /^(?:it|this|that|they|we|you|[A-Z][\w-]*)$/.test(subject) ||
      /\b(?:customers?|people|users|residents|accounts?)\b/i.test(subject)
    )
      continue;
    if (COUNTRIES.some((c) => countryRe(c).test(subject))) continue;
    // "Stocks and shares ISAs" starts a sentence, so its first capital goes; "Premium Bonds" is a name and keeps both.
    push(/^[A-Z][a-z]+(?:\s+[a-z]|$)/.test(subject) ? subject.charAt(0).toLowerCase() + subject.slice(1) : subject);
  }
  for (const m of line.matchAll(NOT_A)) if (ENTITY.test(m[2]!.trim())) push(`${m[1]!.toLowerCase()} ${m[2]!.trim()}`);
  // "No phone support." on its own: a short line or sentence that starts with "No".
  for (const m of line.matchAll(/(?:^|[.;!?]\s+|[•·|]\s*)No\s+([a-z][a-z\s-]{2,40}?)\s*(?=[.;!?]|$)/g)) {
    // "No free trial beyond that": the words after the thing only say when.
    const item = m[1]!
      .trim()
      .replace(
        /\s+(?:beyond|after|other\s+than|besides)\s+(?:that|this|it|them)$|\s+(?:at\s+all|either|for\s+now|yet|today)$/i,
        '',
      );
    // "No minimum term" is a term of the deal an answer can get wrong: "a minimum term".
    if (CONDITION.test(item) && item.split(/\s+/).length <= 3) {
      push(`a ${item}`);
      continue;
    }
    if (TIME_RULE.test(item)) continue;
    if (
      item.split(/\s+/).length <= 4 &&
      !NOT_A_PRODUCT.test(item) &&
      !/\b(?:required|needed|problem|worries|questions|surprises|strings)\b/i.test(item)
    )
      push(item);
  }
  // "No futures, no options and no margin trading": a list where each item has its own "no".
  for (const m of line.matchAll(/(?:^|[.;!?]\s+|[•·|]\s*)No\s+([a-z][^.;!?]{2,140}?)\s*(?=[.;!?]|$)/g)) {
    const pieces = m[1]!.split(/\s*,\s*(?:and\s+|or\s+|nor\s+)?|\s+(?:and|or|nor)\s+/);
    if (pieces.length < 2 || !pieces.slice(1).every((x) => /^no\s+[a-z]/i.test(x))) continue;
    for (const raw of pieces) {
      const item = raw.replace(/^no\s+/i, '').trim();
      if (
        item &&
        item.split(/\s+/).length <= 4 &&
        !NOT_A_PRODUCT.test(item) &&
        !COUNTRIES.some((c) => countryRe(c).test(item))
      )
        push(item);
    }
  }
  // "What we do not offer: cryptocurrencies, options, futures, margin lending or CFDs": a denial that leads a list.
  for (const m of line.matchAll(
    /\b(?:do(?:es)?\s+not|do(?:es)?n['’]t|never|not)\s+(?:offer|sell|provide|support|do|include|have)\s*(?:\*\*)?\s*:\s*(?:\*\*)?\s*([^.;!?]{3,200})/gi,
  )) {
    for (const raw of m[1]!.split(/\s*,\s*(?:and\s+|or\s+|nor\s+)?|\s+(?:and|or|nor)\s+/)) {
      const item = raw
        .trim()
        .replace(/^(?:and|or|nor)\s+/i, '')
        .replace(/^(?:no|not|any|a|an)\s+/i, '');
      if (
        item &&
        item.split(/\s+/).length <= 4 &&
        /[a-z]/i.test(item) &&
        !NOT_A_PRODUCT.test(item) &&
        !COUNTRIES.some((c) => countryRe(c).test(item))
      )
        push(item);
    }
  }
  // "A pension (SIPP) is coming soon but is not available today": not offered yet, by either name.
  for (const m of line.matchAll(
    new RegExp(
      String.raw`(?:^|[.;:!?]\s+)(?:(?:[Aa]n?|[Tt]he` +
        String.raw`|[Oo]ur)\s+)?([A-Za-z][\w&'’ -]{1,40}?)(?:\s+\(([A-Z][\w&-]{1,12})\))?\s+(?:is` +
        String.raw`|are)\s+(?:coming\s+soon|launching\s+(?:soon|later|next\s+\w+|in\s+\w+)|on\s+(?:the` +
        String.raw`|its)\s+way|not\s+(?:yet\s+)?(?:live|launched)|in\s+development)\b`,
      'g',
    ),
  )) {
    const item = m[1]!.trim();
    if (
      item.split(/\s+/).length > 5 ||
      NOT_A_PRODUCT.test(item) ||
      /^(?:it|this|that|they|we)$/i.test(item) ||
      COUNTRIES.some((c) => countryRe(c).test(item))
    )
      continue;
    push(/^[A-Z][a-z]+(?:\s+[a-z]|$)/.test(item) ? item.charAt(0).toLowerCase() + item.slice(1) : item);
    if (m[2]) push(`${/^[AEIOU]/.test(m[2]) ? 'an' : 'a'} ${m[2]}`);
  }
  // "We do not pay interest on balances": paying interest is a product, though "interest" alone is a charge.
  for (const m of line.matchAll(
    new RegExp(
      String.raw`\b(?:do(?:es)?\s+not|do(?:es)?n['’]t|never)\s+(?:pay|offer|give` +
        String.raw`|earn)\s+(?:any\s+)?(interest\s+on\s+[a-z][a-z\s]{2,30}?)(?=\s*(?:[.;,!?]|$|\s+(?:and|or` +
        String.raw`|but)\b))`,
      'gi',
    ),
  ))
    push(m[1]!.trim());
  // Each claim on its own: "We do not pay interest and we do not offer loans" is two.
  const claims = line.split(/[.;:!?](?:\s|$)|,?\s+(?:and|but|while)\s+(?=(?:we|it|they|there)\s|there['’]s\s)/i);
  for (const m of claims.flatMap((c) => [...c.matchAll(DENIAL)])) {
    const singular = m[2]?.toLowerCase() === 'is' || !!m[4];
    // "loans, overdrafts or crypto" is three products; a new claim after "and we" or a reason after "so" is not one.
    const object = (m[1] ?? m[3] ?? m[4] ?? m[5] ?? '').split(
      new RegExp(
        String.raw`\s+(?:and|but|so|as|because|since|which|while)\s+(?:we|it|they|you|this|that|is|are|there)\b` +
          String.raw`|,\s*(?:so|because|as|since|which|but)\b|,?\s+(?:such\s+as|like|including)\s|\s+(?:yet` +
          String.raw`|either|at\s+all|any\s*more|anymore|today|right\s+now|for\s+now)\b`,
        'i',
      ),
    )[0]!;
    for (const raw of withNouns(object.split(/,\s*(?:and\s+|or\s+|nor\s+)?|\s+(?:and|or|nor)\s+/))) {
      // "does not sell handsets, does not offer phone finance": the verb repeated inside the list is not the product.
      const item = raw
        .trim()
        .replace(
          new RegExp(
            String.raw`^(?:it\s+|we\s+|they\s+)?(?:(?:does|do)\s+not|(?:does` +
              String.raw`|do)n['’]t)\s+(?:currently\s+)?(?:offer|provide|sell|have|support|run|give|make|issue` +
              String.raw`|stock|carry)\s+`,
            'i',
          ),
          '',
        )
        .replace(/^(?:any|a\s+single)\s+/i, '');
      const n = item.split(/\s+/).filter(Boolean).length;
      // "An EU data region" is a product; "no data limits" is a condition.
      const dataThing = /\bdata\s+(?:regions?|cent(?:re|er)s?|residency|hosting)\b/i.test(item);
      if (!n || n > 6 || !/[a-z]/i.test(item) || (NOT_A_PRODUCT.test(item) && !dataThing)) continue;
      // "There is no service in Jersey" or "no flights to Canada" is about a place, which the market rows hold.
      const bare = item.replace(/^(?:a|an|the)\s+/i, '').replace(/^Republic\s+of\s+/i, '');
      if (
        COUNTRIES.some((c) => countryRe(c).test(item)) &&
        (/^(?:(?:a|an)\s+)?(?:service|coverage|flights?|routes?|delivery|shipping|access|supply|support)\b/i.test(
          item,
        ) ||
          COUNTRIES.some((c) => (countryRe(c).exec(bare)?.[0].length ?? 0) >= bare.length - 1))
      )
        continue;
      // "There is no mobile app" names one thing: "a mobile app".
      const name =
        singular && !/^(?:a|an|the)\s/i.test(item) && !/s$/i.test(item.split(/\s+/)[0]!)
          ? `${/^[aeiou]/i.test(item) ? 'an' : 'a'} ${item}`
          : item;
      push(name);
    }
  }
  return out;
}

// Words that say what kind of firm it is, and how strongly. Read only where the page is not denying something,
// so "we do not offer loans, overdrafts or crypto" and "Pennywick is not a bank" point nowhere.
const KIND_SIGNS: [Category, RegExp, number][] = [
  [
    'crypto-exchange',
    /\bcrypto\s*(?:exchange|assets?|currenc\w*|trading|platform)\b|\bcryptoassets?\b|\bbuy\s+(?:and\s+sell\s+)?(?:bitcoin|crypto)\b/gi,
    3,
  ],
  ['crypto-exchange', /\b(?:crypto|bitcoin|ethereum|ether|stablecoins?|tokens?|blockchain|staking)\b/gi, 1],
  [
    'wealth',
    /\b(?:stocks\s+and\s+shares|isas?|sipps?|pensions?|wealth\s+manage\w*|managed\s+portfolios?|financial\s+advi[cs]\w*|investment\s+platform)\b/gi,
    2,
  ],
  ['wealth', /\b(?:invest(?:ing|ments?|ors?)?|portfolios?)\b/gi, 1],
  [
    'wealth',
    /\b(?:stock\s?brokers?|broker[- ]dealers?|brokerage|securities\s+(?:firm|account|broker)s?|robo[- ]advis\w*|SIPC)\b/gi,
    3,
  ],
  ['bank', /\b(?:credit\s+unions?|NCUA|CDIC|building\s+society)\b/gi, 3],
  [
    'bank',
    /\b(?:banking\s+licen[cs]e|savings\s+accounts?|current\s+accounts?|mortgages?|(?:is|are)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,3}bank)\b/gi,
    3,
  ],
  ['bank', /\b(?:bank|savings|deposits?|overdrafts?|loans?)\b/gi, 1],
  // A savings app leads with savings, easy access, AER and the FSCS: the closest kind is a bank or savings provider.
  [
    'bank',
    new RegExp(
      String.raw`\b(?:savings\s+(?:apps?|pots?|goals?|providers?)|easy[- ]access|instant[- ]access` +
        String.raw`|fixed[- ]term\s+(?:savings|bonds?|accounts?)|AER|put\s+money\s+aside)\b`,
      'gi',
    ),
    3,
  ],
  ['bank', /\b(?:FSCS|Financial\s+Services\s+Compensation\s+Scheme|interest\s+rates?|savers?)\b/gi, 1],
  // How the firm is licensed outweighs what it says about savings: an e-money firm that pays AER is still not a bank.
  [
    'payments',
    /\b(?:e-money|electronic\s+money|payment\s+(?:institution|services)|safeguard\w*|payments?\s+(?:app|firm|company|provider))\b/gi,
    4,
  ],
  [
    'payments',
    /\b(?:payments?|cards?|transfers?|send(?:ing)?\s+money|money\s+abroad|exchange\s+rates?|top[- ]?ups?|split(?:ting)?\s+bills?)\b/gi,
    1,
  ],
  // A subscription box, meal kit or shop: what it sends and how it is delivered.
  [
    'consumer',
    new RegExp(
      String.raw`\b(?:meal\s+kits?|recipe\s+box(?:es)?|subscription\s+box(?:es)?|(?:weekly` +
        String.raw`|monthly)\s+(?:box|boxes|deliver\w*)|(?:online\s+)?(?:shop|store|retailer)|groceries` +
        String.raw`|skincare|clothing|coffee\s+(?:subscription|beans)|pet\s+food)\b`,
      'gi',
    ),
    3,
  ],
  ['consumer', /\b(?:deliver\w*|recipes?|boxes|orders?|shipping|meals?|products?|ingredients|allerg\w+)\b/gi, 1],
  // Software sold to teams: plans per user or seat, invoicing, integrations.
  [
    'software',
    /\b(?:software|saas|invoicing|per\s+(?:user|seat|editor|agent)|integrations?|workspaces?|time\s+tracking|client\s+portals?)\b/gi,
    2,
  ],
  // Lenders sit with banks: loans, credit cards and an APR.
  [
    'bank',
    /\b(?:personal\s+loans?|unsecured\s+loans?|representative\s+APR|APR|credit\s+cards?|lenders?|lending|borrow(?:ing)?)\b/gi,
    2,
  ],
  // Broadband, energy and phone providers say what they supply plainly: speeds, routers, tariffs, SIMs. They are
  // never software, whatever their app or account pages say.
  [
    'other',
    new RegExp(
      String.raw`\b(?:broadband|full[- ]fibre|fibre\s+(?:broadband|optic|to\s+the)|internet\s+(?:service` +
        String.raw`|provider|plans?|connection)|ISP|Mbps|Gbps|routers?|line\s+rental|landlines?|Wi-?Fi` +
        String.raw`|energy\s+(?:supplier|provider|tariffs?|bills?)|electricity|dual\s+fuel|smart\s+meters?` +
        String.raw`|gas\s+(?:and\s+electricity|supply|supplier)|SIM(?:[- ]only)?|SIMs|eSIM|[45]G|handsets?` +
        String.raw`|unlimited\s+(?:data|minutes|texts|calls)|minutes\s+and\s+texts|mobile\s+(?:phone|plans?` +
        String.raw`|contracts?|network|provider)|phone\s+(?:plans?|contracts?|provider|network)|mid-contract)\b`,
      'gi',
    ),
    3,
  ],
  // Insurers, energy suppliers, phone networks, airlines and gyms are none of the kinds above: "other".
  [
    'other',
    new RegExp(
      String.raw`\b(?:insurance|insurers?|underwrit\w*|premiums?|policyholders?|tariffs?|kWh` +
        String.raw`|standing\s+charges?|unit\s+rates?|SIM(?:-only)?|mobile\s+network|data\s+allowance|roaming` +
        String.raw`|airlines?|fares?|flights?|checked\s+bags?|gyms?|memberships?)\b`,
      'gi',
    ),
    2,
  ],
];

/**
 * The text with every denial taken out, from the start of the phrase that holds "not", "no" or "never", so
 * "Stocks and shares ISAs aren't available" says nothing about ISAs, "Elmsworth is not a bank; savings are held
 * with partner banks" keeps what follows the semicolon, and "an e-money firm, not a bank" keeps the e-money firm.
 */
function withoutDenials(text: string): string {
  const NEG =
    /\b(?:not|no|never|nor|neither|without|cannot|(?:do|does|did|is|are|was|were|can|will|have|has)n['’]t|won['’]t)\b/i;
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
const CRYPTO_SUBJECT = new RegExp(
  String.raw`\b(?:crypto(?:assets?|currenc(?:y|ies))?|bitcoin|tokens?|digital\s+assets?)\s+` +
    String.raw`(?:is|are|isn['’]t|aren['’]t)\s+(?:not\s+)?` +
    String.raw`(?:protected|covered|regulated|high[- ]risk|volatile|risky|unregulated)\b`,
  'gi',
);

/** The kind of firm the page describes, or nothing when it does not say clearly. */
export function guessCategory(text: string, financial: boolean): Category | undefined {
  const said = withoutDenials(text);
  const score = new Map<Category, number>();
  for (const [kind, re, weight] of KIND_SIGNS)
    score.set(kind, (score.get(kind) ?? 0) + (said.match(re)?.length ?? 0) * weight);
  // "Cryptoassets are not protected by the FSCS" denies the protection, not the crypto: the page is about crypto.
  score.set('crypto-exchange', (score.get('crypto-exchange') ?? 0) + (text.match(CRYPTO_SUBJECT)?.length ?? 0) * 3);
  let [best, points] = [...score.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
  // Crypto words outrank bank words: an exchange talks about deposits and protection too, and a bank that sells
  // crypto says it plainly ("a bank").
  const crypto = score.get('crypto-exchange') ?? 0;
  if (
    best === 'bank' &&
    crypto > 0 &&
    !/\b(?:is|are)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,3}bank\b|\bbanking\s+licen[cs]e\b/i.test(said)
  )
    [best, points] = ['crypto-exchange', Math.max(crypto, points ?? 0)];
  // A page that names no regulator or scheme is only given a financial kind when it says so plainly.
  if (!best || !points || (!financial && points < 3)) return undefined;
  return best;
}
