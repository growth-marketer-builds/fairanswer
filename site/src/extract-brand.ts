// The brand's own name, read from the page and its web address.
import { PROTECTION_NAMES, REGULATOR_NAMES } from '../../src/core/engine.js';
import { anyWord } from '../../src/core/text.js';
import { REGULATORS, SCHEMES } from './facts.js';
import { COUNTRIES, countryRe } from './extract-places.js';

// Capitalised words that start sentences or name plans, places and rules, never a brand on their own.
const NOT_A_NAME = new Set(
  `the our we you your it its this that these those there here a an and or but if when with for from to at by on in of up only just now new all no yes not
  free plus pro premium basic standard business team enterprise personal starter growth max ultra metal gold silver lite essential family student
  get start save join try sign pay earn send spend buy sell trade visit learn see read find open add use make discover meet welcome about why how what who
  pricing price prices plans plan fees fee rates rate monthly annual yearly weekly daily easy simple fast instant secure safe
  card cards app apps account accounts savings interest cashback transfers payments money crypto bitcoin ethereum stocks shares isa
  terms conditions important note notes capital risk risks investments investing tax faq help support contact home
  january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday
  uk us eu usa america britain england europe ireland london`.split(/\s+/),
);
// Plan and product words after a brand: "Pennywren Plus" is Pennywren.
const PLAN_WORD = new RegExp(
  String.raw`^(?:Free|Plus|Pro|Premium|Basic|Standard|Business|Team|Enterprise|Personal|Starter|Growth|Max` +
    String.raw`|Ultra|Metal|Gold|Silver|Lite|Essential|Family|Student|Card|Cards|App|Account|Accounts|Pay)$`,
);
const KIND_OF_FIRM = new RegExp(
  String.raw`^\s+(?:is|are)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,6}?` +
    String.raw`(?:app|bank|company|platform|service|tool|exchange|provider|card|firm|wallet|broker|lender` +
    String.raw`|business|software|product|startup|fintech|subscription|brand|marketplace|shop|store|retailer` +
    String.raw`|kit|box)\b`,
);
// "Fennick Invoice is invoicing and payments software", "Tidewick operates", "Pennywren lets you": the text says
// what the name is or does, which a plan or a place never does.
const IS_WHAT = new RegExp(
  String.raw`^\s+(?:is\s+(?:a|an|the|invoicing|payments?|accounting|banking|online|mobile|cloud|software` +
    String.raw`|only\s+available|available|authori[sz]ed|regulated|registered|licensed)\b|offers|lets|helps` +
    String.raw`|provides|operates|runs|delivers|supplies|sells|makes|builds|insures|lends)\b`,
);
// Words that open sentences and name things, never a brand on their own, and words built like common nouns.
export const GENERIC_WORD = new RegExp(
  String.raw`^(?:Delivery|Deliveries|Shipping|Returns?|Customers?|Members?|Subscribers?|Subscriptions?` +
    String.raw`|Orders?|Boxes|Recipes?|Meals?|Staking|Trading|Deposits?|Withdrawals?|Transfers?|Spending` +
    String.raw`|Eligible|Every|Each|Annual|Skip|Cancel|Swap|Our|Their|Any|Some|Most|Many|All|New|Existing` +
    String.raw`|Users?|Accounts?|Plans?|Fees?|Trial|Trials|Unlimited|Fibre|Fiber|Broadband|Data|Mobile|Energy` +
    String.raw`|Travel)$|^[A-Z][a-z]+(?:ery|tion|ment|ness|ity|ance|ence|ship|ings)$`,
);
const LEGAL_END = /^\s+(?:Ltd|Limited|plc|PLC|Inc\.?|LLC|LLP|GmbH)\b/;
// Regulators, schemes, ombudsmen and public bodies a page names about itself, never the brand: "authorised by the
// Financial Conduct Authority", "not covered by the Financial Services Compensation Scheme", "regulated by Ofgem".
const OFFICIAL_BODIES = [
  ...Object.values(REGULATOR_NAMES).flat(),
  ...Object.values(PROTECTION_NAMES).flat(),
  'Ofcom',
  'Ofgem',
  'Ofwat',
  'Ofsted',
  'ORR',
  'FDIC',
  'FINRA',
  'SIPC',
  'NCUA',
  'CDIC',
  'HMRC',
  'Companies House',
  'Bank of England',
  'Federal Reserve',
  'European Central Bank',
  'Central Bank of Ireland',
  'Financial Ombudsman Service',
  'Pensions Regulator',
  'Payment Systems Regulator',
  "Information Commissioner's Office",
  'Information Commissioner’s Office',
  'Consumer Financial Protection Bureau',
  'Federal Trade Commission',
  'Federal Communications Commission',
  'Competition and Markets Authority',
  'Advertising Standards Authority',
];
const OFFICIAL_RE = new RegExp(
  `${anyWord(OFFICIAL_BODIES).source}|(?:\\b[A-Z][\\w'’-]*\\s+(?:(?:of|and|for|the|on)\\s+)?){0,6}(?:Authority|Commission|Scheme|Ombudsman|Regulator|Commissioner)\\b`,
  'g',
);
/** The text with every official body's name blanked out, keeping each position, so none is read as the brand. */
export const withoutOfficial = (text: string) => text.replace(OFFICIAL_RE, (m) => ' '.repeat(m.length));
// Countries, regions and big cities a page names in a title or a list, never the brand: "Hong Kong fees", "United States pricing".
export const PLACE_START = new RegExp(
  String.raw`^(?:United\s+(?:States|Kingdom|Arab\s+Emirates)|Great\s+Britain|Northern\s+Ireland` +
    String.raw`|New\s+(?:Zealand|York|South\s+Wales)|Hong\s+Kong|South\s+(?:Africa|Korea|Wales)` +
    String.raw`|North\s+(?:America|Korea)|Saudi\s+Arabia|Latin\s+America|Middle\s+East|Puerto\s+Rico` +
    String.raw`|Isle\s+of\s+Man|Channel\s+Islands|Sri\s+Lanka|Costa\s+Rica|Czech\s+Republic|` +
    String.raw`America|Britain|England|Scotland|Wales|Ireland|Europe|Asia|Africa|Oceania|Canada|Australia` +
    String.raw`|Singapore|Japan|China|India|Korea|Germany|France|Spain|Italy|Portugal|Netherlands|Belgium` +
    String.raw`|Switzerland|Austria|Sweden|Norway|Denmark|Finland|Poland|Greece|Turkey|Israel|Qatar` +
    String.raw`|Kuwait|Bahrain|Oman|Dubai|Egypt|Nigeria|Kenya|Ghana|Mexico|Brazil|Argentina|Chile` +
    String.raw`|Colombia|Peru|Indonesia|Malaysia|Thailand|Vietnam|Philippines|Taiwan|Pakistan|Bangladesh` +
    String.raw`|Quebec|Ontario|Alberta|California|Texas|Florida|London|Paris|Berlin|Tokyo|Sydney` +
    String.raw`|Melbourne|Toronto|Vancouver|Dublin|Manchester|Edinburgh)\b`,
);

/**
 * The brand's name, only when the text names it clearly: a name that matches the web address, a company name
 * such as "Pennywren Ltd", "Pennywren is a payments app", or a name used twice in a way that describes the firm
 * ("Pennywren Plus", "Pennywren lets you"). Plan names, regulators and common words are never taken.
 */
// Page headings that are never a brand: "Frequently Asked Questions", "Black Friday Sale", "Contact us".
export const HEADING_PHRASE = new RegExp(
  String.raw`^(?:frequently\s+asked\s+questions|faqs?|help(?:\s+cent(?:re|er))?` +
    String.raw`|(?:black\s+friday|cyber\s+monday|boxing\s+day|summer|winter|spring|autumn|january|flash|holiday` +
    String.raw`|christmas|end\s+of\s+season|clearance)(?:\s+(?:sale|deals?|offers?))?|sale|offers?|deals?` +
    String.raw`|terms(?:\s+(?:and|&)\s+conditions)?|contact\s+us|about\s+us|our\s+(?:plans|prices)|pricing` +
    String.raw`|prices|plans)$`,
  'i',
);
// "Toronto, Vancouver and Montreal": a heading that only lists names is not a brand.
const NAME_LIST =
  /^[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*)?(?:,\s*[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*)?)+,?\s+(?:and|&|or)\s+[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*)?\s*$/;

export function brandName(given: string, domain?: string): string | undefined {
  // A heading that is not the brand is passed over, and the name is read from the rest of the page.
  const lines = given.split('\n');
  const top = lines.findIndex((l) => l.trim());
  if (top >= 0 && (NAME_LIST.test(lines[top]!.trim()) || HEADING_PHRASE.test(lines[top]!.trim())))
    return brandName(lines.slice(top + 1).join('\n'), domain);
  const found = brandNameOf(given, domain);
  return found && (HEADING_PHRASE.test(found) || NAME_LIST.test(found)) ? undefined : found;
}

function brandNameOf(given: string, domain?: string): string | undefined {
  const text = withoutOfficial(given);
  const trim = (n: string) => {
    // "Pennywren Plus" is the brand with a plan word after it, and "Tidewick Digital Ltd" a company name.
    const ws = n.split(/\s+/);
    // "Lumbrook Pricing" as a page title is the brand with the page's subject after it.
    const cut = ws.findIndex(
      (w, i) =>
        i > 0 &&
        (PLAN_WORD.test(w) ||
          PLACE_START.test(ws.slice(i).join(' ')) ||
          /^(?:United|Hong|Saudi|Sri|Costa|Puerto|Great|Northern)$/.test(w) ||
          /^(?:Ltd|Limited|Inc|LLC|LLP|GmbH|Plc|PLC|Pricing|Prices|Plans|Fees|Rates|FAQs?|Help|Support)$/.test(w)),
    );
    return (cut > 0 ? ws.slice(0, cut) : ws).join(' ');
  };
  // Where each sentence starts, so a common word that only ever opens a sentence ("Delivery is included") is not a name.
  const starts = new Set([0, ...[...text.matchAll(/[.!?;:]\s+|\n\s*/g)].map((m) => m.index! + m[0].length)]);
  const cands = [...text.matchAll(/(?<![\w@./-])([A-Z][a-z][\w-]*(?:[ \t]+[A-Z][a-z][\w-]*){0,2})/g)]
    .map((m) => ({ name: trim(m[1]!), raw: m[1]!, index: m.index! }))
    .filter(
      (x) =>
        !NOT_A_NAME.has(x.name.split(/\s+/)[0]!.toLowerCase()) &&
        !REGULATORS.includes(x.name) &&
        !SCHEMES.includes(x.name),
    )
    // "United States" or "New Zealand" is a place the page names, never the brand.
    .filter((x) => !PLACE_START.test(text.slice(x.index)))
    .filter(
      (x) =>
        !COUNTRIES.some((c) =>
          new RegExp(`^(?:${countryRe(c).source.replace(/^\\b|\\b$/g, '')})$`, 'i').test(x.raw.trim()),
        ),
    );
  // "About Harrowgate Pay" as a heading names the brand, whole: an about page is about the company.
  const about = /^\s*About\s+([A-Z][a-z][\w-]*(?:\s+[A-Z][a-z][\w-]*){0,2})\s*(?:\n|$)/.exec(text);
  if (
    about &&
    !PLACE_START.test(text.trimStart().replace(/^About\s+/, '')) &&
    !NOT_A_NAME.has(about[1]!.split(/\s+/)[0]!.toLowerCase()) &&
    !GENERIC_WORD.test(about[1]!.split(/\s+/)[0]!)
  ) {
    const ws = about[1]!.split(/\s+/);
    const cut = ws.findIndex((w, i) => i > 0 && /^(?:Ltd|Limited|Inc|LLC|LLP|GmbH|Plc|PLC)$/.test(w));
    return (cut > 0 ? ws.slice(0, cut) : ws).join(' ');
  }
  // "Tindrel pricing" or "Loomwell plans" as the first line names the brand.
  // "Osterley Mobile SIM plans" and "Pennywren Audio speaker plans" name what the plans are for in between.
  const head =
    new RegExp(
      String.raw`^\s*([A-Z][a-z][\w-]*(?:[ \t]+[A-Z][a-z][\w-]*)?)[ \t]+(?:[\w-]+[ \t]+){0,2}?(?:pricing` +
        String.raw`|plans?|prices|fees|rates|plans[ \t]+and[ \t]+pricing)[ \t]*(?:\n|$)`,
      '',
    ).exec(text) ??
    /^\s*([A-Z][a-z][\w-]*(?:\s+[A-Z][a-z][\w-]*)?)\s+(?:pricing|plans?|prices|fees|rates|plans\s+and\s+pricing)\b/.exec(
      text,
    );
  if (
    head &&
    !PLACE_START.test(text.trimStart()) &&
    !NOT_A_NAME.has(head[1]!.split(/\s+/)[0]!.toLowerCase()) &&
    !GENERIC_WORD.test(head[1]!.split(/\s+/)[0]!)
  )
    return trim(head[1]!);
  // A first line that is only a name ("Hollowfield Bank") is the brand.
  const only = /^\s*([A-Z][a-z][\w-]*(?:[ \t]+[A-Z][a-z][\w-]*){0,2})[ \t]*(?:\n|$)/.exec(text);
  if (
    only &&
    !PLACE_START.test(text.trimStart()) &&
    !NOT_A_NAME.has(only[1]!.split(/\s+/)[0]!.toLowerCase()) &&
    !GENERIC_WORD.test(only[1]!.split(/\s+/)[0]!) &&
    !/^(?:Pricing|Plans|Fees|Rates|Home|About|Features|Overview)\b/.test(only[1]!)
  )
    return trim(only[1]!);
  const stem = domain?.split('.')[0]?.toLowerCase();
  if (stem) {
    const flat = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
    const hit =
      cands.find((x) => flat(x.name) === stem) ??
      cands.find((x) => flat(x.name.split(/\s+/).slice(0, 2).join('')) === stem) ??
      cands.find((x) => flat(x.name.split(/\s+/)[0]!) === stem);
    if (hit) {
      const ws = hit.name.split(/\s+/);
      for (let n = ws.length; n > 0; n--) if (flat(ws.slice(0, n).join('')) === stem) return ws.slice(0, n).join(' ');
    }
  }
  // Each first word is scored by how the text uses it: how often, whether the text opens with it, whether it is
  // said to be a kind of firm or a company ("Tidewick is a crypto exchange", "Hollowmere Money Ltd"), and whether
  // it is used mid-sentence ("at Pennywren", "no Fennick fee"). A word seen only at the start of sentences, and
  // never said to be a firm, is a common word such as "Delivery".
  const byFirst = new Map<
    string,
    { score: number; firm: boolean; mid: boolean; forms: Map<string, number>; lead?: string }
  >();
  for (const x of cands) {
    const first = x.name.split(/\s+/)[0]!;
    if (GENERIC_WORD.test(first)) continue;
    const e = byFirst.get(first) ?? { score: 0, firm: false, mid: false, forms: new Map<string, number>() };
    const after = text.slice(x.index + x.name.length);
    // "Harrowgate Pay is an electronic money institution" says what the whole name is, plan word and all.
    const afterAll = text.slice(x.index + x.raw.length);
    const firm =
      LEGAL_END.test(after) ||
      KIND_OF_FIRM.test(after) ||
      IS_WHAT.test(after) ||
      KIND_OF_FIRM.test(afterAll) ||
      IS_WHAT.test(afterAll);
    e.score +=
      1 +
      (x.index === 0 ? 3 : 0) +
      (firm ? 2 : 0) +
      (/\b(?:at|with|from|by|use|using|join|choose|chose|via|through)\s+$/i.test(
        text.slice(Math.max(0, x.index - 12), x.index),
      )
        ? 1
        : 0);
    e.firm ||= firm;
    e.mid ||= !starts.has(x.index);
    e.forms.set(x.name, (e.forms.get(x.name) ?? 0) + 1);
    if (x.index === 0 || (firm && !e.lead && !LEGAL_END.test(after))) e.lead = x.name;
    byFirst.set(first, e);
  }
  const best = [...byFirst.entries()]
    // A name the page opens with and uses again is the brand even when every use starts a sentence.
    .filter(
      ([, e]) =>
        (e.firm || e.mid || (e.lead !== undefined && [...e.forms.values()].reduce((a, b) => a + b, 0) >= 2)) &&
        (e.firm || e.score >= 2) &&
        [...e.forms.values()].reduce((a, b) => a + b, 0) >= (e.firm ? 1 : 2),
    )
    .sort((a, b) => b[1].score - a[1].score)[0];
  if (!best) return undefined;
  const [, e] = best;
  // The form the text opens with or describes as the firm, such as "Fennick Invoice is invoicing software", wins over
  // a company name ("Fennick Software Inc.") or a product name ("Fennick Pay") said once.
  if (e.lead) return e.lead;
  return [...e.forms.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]![0];
}
