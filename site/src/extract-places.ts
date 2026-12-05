// Where a page says it is available, and the places it leaves out.

// Parts of the UK and islands near it come last: a page often names them as exceptions ("not Northern Ireland").
export const COUNTRIES = [
  'the UK',
  'the US',
  'the EU',
  'the EEA',
  'Ireland',
  'France',
  'Germany',
  'Spain',
  'Italy',
  'the Netherlands',
  'Canada',
  'Australia',
  'New Zealand',
  'Singapore',
  'Hong Kong',
  'Japan',
  'India',
  'the UAE',
  'Switzerland',
  'England',
  'Scotland',
  'Wales',
  'Northern Ireland',
  'the Channel Islands',
  'the Isle of Man',
  'the Scottish Islands',
  'Poland',
  'the Philippines',
  'Russia',
  'Belarus',
  'Iran',
  'North Korea',
  'China',
  'Alaska',
  'Hawaii',
  'Puerto Rico',
  'Quebec',
  'Ontario',
  'British Columbia',
  'Alberta',
  'Europe',
];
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
  // "New Jersey" is a US state, not one of the Channel Islands.
  'the Channel Islands': /\b(?:the\s+)?(?:Channel\s+Islands|(?<!New\s)Jersey|Guernsey|Alderney|Sark)\b/,
  Quebec: /\bQu[eé]bec\b/i,
  'the Isle of Man': /\b(?:the\s+)?Isle\s+of\s+Man\b/i,
  'the Philippines': /\b(?:the\s+)?Philippines\b/i,
};
export const countryRe = (c: string) => COUNTRY_WORDS[c] ?? new RegExp(`\\b${c.replace(/^the\s+/, '')}\\b`, 'i');
export const AVAIL = new RegExp(
  String.raw`\b(?:available|offered|open\s+to|open\s+accounts?\s+(?:for|to)|accepts?|sign\s+up|serves?` +
    String.raw`|operates?\s+in|customers\s+(?:in|from)|people\s+(?:in|from|living\s+in)|living\s+in` +
    String.raw`|(?:people|customers|anyone|residents|those)\s+(?:living\s+|based\s+)?outside|living\s+outside` +
    String.raw`|live\s+in|based\s+in|residents?` +
    String.raw`|(?:homes?|homeowners|households|businesses|firms|companies|employers|members|shoppers|drivers` +
    String.raw`|travell?ers|users|clients|staff|employees)\s+(?:in|across|throughout)|suppl(?:y|ies|ied)` +
    String.raw`|coverage|covers?|lending|lends?|flies\s+to|flights?\s+to|citizens|deliver(?:s|y|ies|ed)?` +
    String.raw`|ships?\s+(?:to|outside|beyond)|sold|sells?|send\s+(?:money\s+)?from)\b`,
  'i',
);
// "Only for UK residents", "only available in the US and Canada": these places, and nowhere else.
export const ONLY = /\bonly\b|\bexclusively\b|\bsolely\b/i;
// "Not available outside the US and Canada": the places after "outside" are where it is available.
export const OUTSIDE = /\b(?:outside(?:\s+of)?|beyond)\b/i;
/** The market row that stands for every place the facts do not name. */
export const EVERYWHERE_ELSE = 'everywhere else';
export const CONTRAST = /\b(?:but|except|however|whereas|although)\b|;/i;
// A heading over a list of the places the brand serves: "Where", "Where we lend", "Availability", "Who can apply".
export const WHERE_HEADING = new RegExp(
  String.raw`^(?:#+\s*)?(?:where(?:\s+(?:we|you)\s+(?:work|operate|lend|are|can\s+use\s+(?:us|it)))?` +
    String.raw`|availability|coverage\s+area|countries|regions` +
    String.raw`|who\s+can\s+(?:join|apply|sign\s+up|use\s+(?:us|it)))\s*[:?]?\s*$`,
  'i',
);
export const DENIED = new RegExp(
  String.raw`\b(?:not|no\s+longer|unavailable|never|unable|cannot)\b|n['’]t\b|\bthere\s+(?:is|are)\s+no\b` +
    String.raw`|\bno\s+(?:service|coverage|flights?|routes?|access|supply|delivery|shipping|lending|support)\b`,
  'i',
);
// "available in England, Scotland and Wales only, not Northern Ireland", "supports the UK, and does not support Ireland":
// a denial after a comma or "and" is its own part, so the places before it keep their yes.
export const DENIAL_START = new RegExp(
  String.raw`,\s*(?=(?:and\s+|but\s+)?(?:not|never)\b)` +
    String.raw`|,?\s+and\s+(?=(?:it\s+|we\s+)?` +
    String.raw`(?:(?:does|do|is|are|has|have|can)\s+not|(?:does|do|is|are|has|have|ca)n['’]t|cannot|never)\b)`,
  'i',
);

/** Each place named in a text, keeping the longer name where two overlap: [start, end, place]. */
export function placeSpans(text: string): [number, number, string][] {
  const all: [number, number, string][] = [];
  for (const c of COUNTRIES) {
    const re = countryRe(c);
    for (const m of text.matchAll(new RegExp(re.source, re.flags.replace('g', '') + 'g')))
      all.push([m.index!, m.index! + m[0].length, c]);
  }
  all.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out: [number, number, string][] = [];
  for (const s of all) if (!out.length || s[0] >= out[out.length - 1]![1]) out.push(s);
  return out;
}

/** The places in a run like "the UK and US", "France, Spain or Italy": groups of spans joined only by list words. */
export function placeRuns(text: string): { start: number; end: number; places: string[] }[] {
  const runs: { start: number; end: number; places: string[] }[] = [];
  for (const [a, b, c] of placeSpans(text)) {
    const last = runs[runs.length - 1];
    if (
      last &&
      /^(?:\s*,\s*(?:(?:and|or)\s+)?|\s+(?:and|or|&)\s+|\s*\/\s*)(?:the\s+)?$/i.test(text.slice(last.end, a))
    ) {
      last.end = b;
      last.places.push(c);
    } else runs.push({ start: a, end: b, places: [c] });
  }
  return runs;
}

// "Canadian residents", "US citizens", "British nationals": a people word after a demonym names the place.
const DEMONYMS: [RegExp, string][] = [
  [/\bNorthern\s+Irish\b/g, 'Northern Ireland'],
  [/\bCanadians?\b/g, 'Canada'],
  [/\bAustralians?\b/g, 'Australia'],
  [/\bAmericans?\b/g, 'US'],
  [/\bBritish\b/g, 'UK'],
  [/\bIrish\b/g, 'Ireland'],
  [/\bFrench\b/g, 'France'],
  [/\bGermans?\b/g, 'Germany'],
  [/\bSpanish\b/g, 'Spain'],
  [/\bItalians?\b/g, 'Italy'],
  [/\bDutch\b/g, 'Netherlands'],
  [/\bSwiss\b/g, 'Switzerland'],
  [/\bJapanese\b/g, 'Japan'],
  [/\bIndians?\b/g, 'India'],
  [/\bChinese\b/g, 'China'],
  [/\bRussians?\b/g, 'Russia'],
  [/\bIranians?\b/g, 'Iran'],
  [/\bPolish\b/g, 'Poland'],
  [/\bSingaporeans?\b/g, 'Singapore'],
  [/\bManx\b/g, 'Isle of Man'],
  [/\bAlaskans?\b/g, 'Alaska'],
  [/\bHawaiians?\b/g, 'Hawaii'],
  [/\bPuerto\s+Ricans?\b/g, 'Puerto Rico'],
];
// "Canadian residents", "American, Canadian or EU citizens": the people word may end a list of places.
const PEOPLE_AFTER = new RegExp(
  String.raw`^(?:\s*(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)(?:the\s+)?[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?)*\s+` +
    String.raw`(?:residents?|citizens?|nationals?|customers?|users?|people|taxpayers?|clients?|consumers?` +
    String.raw`|individuals?|households?|applicants?|businesses|companies)\b`,
);

// Things a place names when it is an adjective, not where customers live: "UK and US companies", "US shares",
// "EU stocks", "US dollars", "US-listed funds".
const THING_AFTER = new RegExp(
  String.raw`^(?:[\s-]+(?:listed|traded|domiciled|dollar|pound|euro|denominated)\b)?\s*` +
    String.raw`(?:(?:tech|large|small|blue[\s-]chip|growth|dividend|government|corporate|listed)\s+)?` +
    String.raw`(?:shares?|stocks?|equities|ETFs?|funds?|bonds?|gilts|treasuries|indices|index|indexes` +
    String.raw`|stock\s+markets?|markets?|exchanges?|dollars?|pounds?|euros?|currenc(?:y|ies)|cash|property` +
    String.raw`|properties|real\s+estate|bank\s+holidays?|time|phone\s+numbers?|numbers?|sizes?|plugs?` +
    String.raw`|tax(?:es)?|law|listings?|tickers?|securities|options|futures|holidays?|postcodes?` +
    String.raw`|zip\s+codes?)\b`,
  'i',
);
// "UK and US companies" on a page about buying shares are companies to invest in.
const COMPANY_AFTER =
  /^\s*(?:(?:tech|large|small|blue[\s-]chip|growth|listed)\s+)?(?:companies|firms|businesses|brands)\b/i;
const INVESTING = /\b(?:shares?|stocks?|invest\w*|trade|trading|equities|ETFs?|portfolios?|funds?|buy\s+and\s+sell)\b/i;
// Where data, offices or the company sit: "data residency in the US", "servers in the EU", "registered in England".
const THING_BEFORE = new RegExp(
  String.raw`\b(?:data\s+residency|residency|(?:stored|hosted|held|kept|processed|located)|servers?` +
    String.raw`|data\s*cent(?:re|er)s?|regions?|offices?|headquartered|headquarters|HQ|incorporated` +
    String.raw`|registered(?:\s+(?:office|address))?|listed)\s+(?:(?:is|are|only|also)\s+)?(?:in|on)\s+` +
    String.raw`(?:the\s+)?$`,
  'i',
);

/**
 * A sentence with its place words read for markets: demonyms before people become the place ("Canadian residents"
 * is "Canada residents"), and places used as adjectives for things are blanked ("UK and US companies").
 */
export function marketText(sentence: string): string {
  let s = sentence;
  for (const [re, place] of DEMONYMS)
    s = s.replace(re, (w, i: number, all: string) => (PEOPLE_AFTER.test(all.slice(i + w.length)) ? place : w));
  for (const run of placeRuns(s).reverse()) {
    const after = s.slice(run.end);
    if (
      THING_AFTER.test(after) ||
      (COMPANY_AFTER.test(after) && INVESTING.test(s)) ||
      THING_BEFORE.test(s.slice(0, run.start))
    )
      s = s.slice(0, run.start) + ' '.repeat(run.end - run.start) + s.slice(run.end);
  }
  return s;
}

// "excluding the Channel Islands", "except Alaska and Hawaii", "other than Russia", "but not Northern Ireland": the
// places after it are left out of what the sentence says. "Except that we have no network in Alaska" names no place.
const EXCLUDE = new RegExp(
  String.raw`(?:\(\s*)?\b(?:excluding|exclusive\s+of|except(?:\s+for)?|other\s+than|but\s+not|apart\s+from` +
    String.raw`|aside\s+from|save\s+for|with\s+the\s+exception\s+of|not\s+including|minus)\s+` +
    String.raw`(?:(?:in|to|for|from)\s+)?(?:(?:customers|residents|people|those|anyone|users|clients` +
    String.raw`|applicants)\s+(?:(?:who\s+(?:live|are\s+based)\s+)?in|from|of|living\s+in|based\s+in` +
    String.raw`|resident\s+in)\s+)?`,
  'gi',
);
// "except Alaska, where a partner network covers you": the place is served another way.
const PARTLY = /\b(?:partners?|partner['’]s|roaming|via|through\s+(?:a|our)|third[\s-]party)\b/i;

/** The places a sentence leaves out with "excluding" or "except", whether each is served, and the sentence without them. */
export function exclusions(sentence: string): { left: { places: string[]; yes: boolean }[]; rest: string } {
  const left: { places: string[]; yes: boolean }[] = [];
  let rest = sentence;
  for (const m of sentence.matchAll(EXCLUDE)) {
    const from = m.index! + m[0].length;
    const run = placeRuns(sentence.slice(from))[0];
    if (!run || run.start > 4) continue;
    const end = from + run.end;
    if (PARTLY.test(sentence.slice(end).split(/[.;]/)[0] ?? '')) continue;
    // "Not available outside the UK, except Ireland": a place left out of a denial is served.
    const before =
      sentence
        .slice(0, m.index)
        .split(/;|\b(?:and|but)\b/i)
        .pop() ?? '';
    left.push({ places: run.places, yes: !/\bbut\s+not\b/i.test(m[0]) && DENIED.test(before) });
    rest = rest.slice(0, m.index) + ' '.repeat(end - m.index!) + rest.slice(end);
  }
  return { left, rest };
}
