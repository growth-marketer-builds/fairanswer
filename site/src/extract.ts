// "Paste your pricing page": pulls the facts a pricing, about or legal page states plainly (prices, trial
// lengths, rates, regulators, protection schemes, where it is available) into the facts form. It only
// suggests: every row it adds is shown for the person to check before anything is compared with it.
import type { Category } from '../../src/core/types.js';
import { REGULATORS, SCHEMES } from './facts.js';
import type { FactForm, FigureRow, MarketRow, ProductRow, ProtRow, RegRow } from './facts.js';

export interface Extracted {
  figures: FigureRow[];
  products: ProductRow[];
  markets: MarketRow[];
  regulation: RegRow[];
  protection: ProtRow[];
  category?: Category;
  domain?: string;
  /** The brand's name, when the text names it clearly. */
  name?: string;
}

const MONEY = /(?:[£$€]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|bn)\b)?|\d[\d,]*(?:\.\d+)?\s?(?:GBP|USD|EUR)\b)/i;
const PERCENT = /\d+(?:\.\d+)?\s?%/;
const UNIT = '(?:user|seat|member|person|month|mo|year|yr|annum|trade|transaction|transfer|withdrawal)';
const PER = new RegExp(`^\\s*(?:(?:(?:per|a|an|each)\\s+${UNIT}\\b\\s*)+|(?:monthly|annually|yearly)\\b|AER\\b|APR\\b|gross\\b|p\\.a\\.)`, 'i');
const FILLER = /^(?:from|just|only|starting at|starts at|now|was|then|billed|pay|save|get|for|and|or|plus|with|is|are|costs?|at|our|the|your)\b\s*/i;
// Verbs and joining words at the end of the words before a number: "Pennywren Plus costs" is "Pennywren Plus".
const TRAILING = /\s+(?:costs?|is|are|was|will\s+cost|at|from|for|only|just|now|of|to|starts?\s+at|starting\s+at|priced\s+at|set\s+at|charged\s+at|comes?\s+in\s+at)\s*$/i;
// Words that make the number a limit: "Free ATM withdrawals up to £400".
const LIMIT_WORDS = /\s+(?:up\s+to|upto|max(?:imum)?(?:\s+of)?|limit(?:ed)?\s+(?:of|to|at)|capped\s+at|no\s+more\s+than)\s*$/i;
// Words that make the number an earlier value of the one before it: "(was £3.99)", "previously £300".
const PREVIOUS = /(?:\bwas|\bused\s+to\s+be|\bpreviously|\bformerly|\bup\s+from|\bdown\s+from|\breduced\s+from|\bincreased\s+from|\brising\s+from|\bcut\s+from)\s*:?\s*$/i;
const UNIT_WORDS: Record<string, string> = { mo: 'month', yr: 'year', annum: 'year' };

const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/[:\-|•*#>]+\s*$/, '').replace(/^[\s:\-|•*#>]+/, '').trim();
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** "£15 / user / mo" reads as "£15 per user per month". */
function withUnit(amount: string, after: string): string {
  const m = PER.exec(after.replace(/\s*\/\s*/g, ' per '));
  if (!m) return amount.trim();
  const unit = m[0]
    .trim()
    .replace(/\b(?:a|an|each)\b/gi, 'per')
    .replace(/\b(mo|yr|annum)\b/gi, (w) => UNIT_WORDS[w.toLowerCase()] ?? w)
    .replace(/\s+/g, ' ');
  return `${amount.trim()} ${unit}`;
}

/** A short heading line, such as a plan name above its price. */
const isHeading = (s: string) => !!s && words(s) <= 4 && !MONEY.test(s) && !PERCENT.test(s) && /[a-z]/i.test(s) && !/[.!?]$/.test(s);

function label(before: string, heading: string, what: string): string {
  let b = tidy(before);
  while (FILLER.test(b)) b = b.replace(FILLER, '');
  // Strip verbs and limit words from the end, so the label is the thing being priced or limited.
  for (let changed = true; changed; ) {
    changed = false;
    const lim = LIMIT_WORDS.exec(` ${b}`);
    if (lim) {
      b = ` ${b}`.slice(0, lim.index).trim();
      if (what === 'price') what = 'limit';
      changed = true;
    }
    const t = TRAILING.exec(` ${b}`);
    if (t) {
      b = ` ${b}`.slice(0, t.index).trim();
      changed = true;
    }
  }
  b = tidy(b);
  if (b && words(b) <= 6 && /[a-z]/i.test(b)) return /\b(?:price|fee|cost|rate|interest|limit|charge)\b/i.test(b) ? b : `${b} ${what}`;
  if (heading) return /\b(?:price|fee|cost|rate|interest|limit|charge)\b/i.test(heading) ? heading : `${heading} ${what}`;
  return '';
}

const COUNTRIES = ['the UK', 'the US', 'the EU', 'Ireland', 'France', 'Germany', 'Spain', 'Italy', 'the Netherlands', 'Canada', 'Australia', 'New Zealand', 'Singapore', 'Hong Kong', 'Japan', 'India', 'the UAE', 'Switzerland'];
const COUNTRY_WORDS: Record<string, RegExp> = {
  'the UK': /\b(?:the\s+)?(?:UK|United Kingdom|Great Britain)\b/i,
  'the US': /\b(?:the\s+)?(?:US|USA|United States)\b/,
  'the EU': /\b(?:the\s+)?(?:EU|European Union|EEA)\b/,
  'the Netherlands': /\b(?:the\s+)?Netherlands\b/i,
  'the UAE': /\b(?:the\s+)?(?:UAE|United Arab Emirates)\b/,
};
const countryRe = (c: string) => COUNTRY_WORDS[c] ?? new RegExp(`\\b${c.replace(/^the\s+/, '')}\\b`, 'i');

export function extractFacts(text: string): Extracted {
  const out: Extracted = { figures: [], products: [], markets: [], regulation: [], protection: [] };
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim());
  const seen = new Set<string>();
  const addFigure = (lab: string, value: string) => {
    const l = tidy(lab).replace(/^\w/, (c) => c.toUpperCase());
    const k = l.toLowerCase();
    if (!l || seen.has(k) || words(l) > 7) return;
    seen.add(k);
    out.figures.push({ label: l, value, was: '', words: '', note: '' });
  };

  let heading = '';
  for (const line of lines) {
    if (!line) continue;
    // Prices and percentages, each with the words in front of it, or the heading above it, as its name.
    const amounts = [...line.matchAll(new RegExp(`${MONEY.source}|${PERCENT.source}`, 'gi'))];
    let from = 0;
    for (const a of amounts) {
      const at = a.index ?? 0;
      // "(was £3.99)" or "previously £300" is the earlier value of the number just before it.
      const last = out.figures[out.figures.length - 1];
      if (PREVIOUS.test(line.slice(Math.max(0, at - 30), at).replace(/[([]\s*$/, ''))) {
        const was = a[0].trim();
        if (last && was !== last.value && !last.was.split(/,\s*/).includes(was)) last.was = last.was ? `${last.was}, ${was}` : was;
        from = at + a[0].length;
        continue;
      }
      const before = line.slice(from, at).split(/[,;.(]|\band\b/).pop() ?? '';
      const after = line.slice(at + a[0].length);
      const isPct = PERCENT.test(a[0]) && !MONEY.test(a[0]);
      const what = isPct ? (/interest|AER|savings/i.test(line) ? 'interest rate' : 'fee') : 'price';
      const lab = label(before, heading, what);
      // A price of nothing is a free plan, which customers ask about as a plan, not a price.
      if (!isPct && /^[£$€]?\s?0(?:\.0+)?$/.test(a[0].trim())) {
        if (!out.products.some((p) => p.name === 'a free plan')) out.products.push({ name: 'a free plan', words: 'free tier, free version', yes: true, note: '' });
      } else if (lab) addFigure(lab, withUnit(a[0], after));
      from = at + a[0].length;
    }
    // Trials and other day counts that customers ask about.
    const trial = /\b(\d{1,3})[- ]day\s+free\s+trial\b|\bfree\s+(?:for\s+)?(\d{1,3})\s+days\b/i.exec(line);
    if (trial) addFigure('Free trial', `${trial[1] ?? trial[2]} days`);
    const freePlan = /\bfree\s+(plan|tier|forever plan|version|account)\b/i.exec(line);
    if (freePlan && !/\bno\s+free\b/i.test(line) && !out.products.some((p) => p.name === `a free ${freePlan[1]!.toLowerCase()}`))
      out.products.push({ name: `a free ${freePlan[1]!.toLowerCase()}`, words: '', yes: true, note: '' });
    if (/\bno\s+free\s+(?:plan|tier|version)\b/i.test(line) && !out.products.some((p) => p.name === 'a free plan'))
      out.products.push({ name: 'a free plan', words: 'free tier, free version', yes: false, note: '' });

    // Regulators, with the status the page states.
    for (const r of REGULATORS) {
      if (!new RegExp(`\\b${r}\\b`).test(line) || out.regulation.some((x) => x.regulator === r)) continue;
      const near = line.slice(Math.max(0, line.search(new RegExp(`\\b${r}\\b`)) - 90), line.search(new RegExp(`\\b${r}\\b`)));
      const status: RegRow['status'] = /\bnot\s+(?:authorised|authorized|regulated)\b/i.test(near)
        ? 'none'
        : /\bregistered\b/i.test(near) && !/\bauthori[sz]ed\b/i.test(near)
          ? 'registered'
          : /\b(?:authori[sz]ed|regulated|licensed)\b/i.test(near)
            ? 'authorised'
            : 'none';
      if (/\b(?:authori[sz]ed|regulated|registered|licensed)\b/i.test(near)) out.regulation.push({ regulator: r, status, note: '' });
    }
    for (const s of SCHEMES) {
      if (!new RegExp(`\\b${s}\\b`).test(line) || out.protection.some((x) => x.scheme === s)) continue;
      const covers = !/\b(?:not|isn't|is not|aren't|are not|no)\b[^.]{0,40}\b(?:protected|covered|insured)\b|\bnot\s+(?:FSCS|FDIC|SIPC)\b/i.test(line);
      out.protection.push({ scheme: s, covers, note: '' });
    }
    // Where it is and is not available, only when the page says so in as many words.
    const avail = /\b(not\s+)?(?:available|offered|open)\s+(?:to\s+\w+\s+)?in\b|\bcustomers\s+in\b|\bwe\s+(?:serve|operate\s+in)\b/i.exec(line);
    if (avail) {
      const tail = line.slice(avail.index ?? 0);
      for (const c of COUNTRIES)
        if (countryRe(c).test(tail) && !out.markets.some((m) => m.name === c)) out.markets.push({ name: c, words: '', yes: !avail[1] && !/\bnot\b/i.test(tail.slice(0, 40)), note: '' });
    }
    const site = /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co\.uk|io|ai|app|co|net|org|uk|eu))\b/i.exec(line);
    if (site && !out.domain && !/@/.test(line)) out.domain = site[1]!.toLowerCase();
    if (isHeading(line)) heading = tidy(line);
    else if (!amounts.length) heading = '';
  }

  const name = brandName(text, out.domain);
  if (name) out.name = name;

  const all = text.toLowerCase();
  if (out.regulation.length || out.protection.length) {
    out.category = /\b(?:crypto\w*|bitcoin|ethereum|tokens?|stablecoins?)\b/.test(all)
      ? 'crypto-exchange'
      : /\b(?:isa|pension|sipp|invest(?:ing|ment)s?|portfolio|funds?)\b/.test(all)
        ? 'wealth'
        : /\b(?:savings|current account|deposits?|bank)\b/.test(all)
          ? 'bank'
          : /\b(?:payments?|cards?|transfers?|e-money)\b/.test(all)
            ? 'payments'
            : undefined;
  }
  return out;
}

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
const KIND_OF_FIRM = /^\s+(?:is|are)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,4}?(?:app|bank|company|platform|service|tool|exchange|provider|card|firm|wallet|broker|lender|business|software|product|startup|fintech)\b/;
const LEGAL_END = /^\s+(?:Ltd|Limited|plc|PLC|Inc\.?|LLC|LLP|GmbH)\b/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The brand's name, only when the text names it clearly: a name that matches the web address, a company name
 * such as "Pennywren Ltd", "Pennywren is a payments app", or a name used twice in a way that describes the firm
 * ("Pennywren Plus", "Pennywren lets you"). Plan names, regulators and common words are never taken.
 */
export function brandName(text: string, domain?: string): string | undefined {
  const trim = (n: string) => {
    // "Pennywren Plus" is the brand with a plan word after it.
    const [first, second] = n.split(/\s+/);
    return second && NOT_A_NAME.has(second.toLowerCase()) ? first! : n;
  };
  const cands = [...text.matchAll(/(?<![\w@./-])([A-Z][a-z][\w-]*(?:\s+[A-Z][a-z][\w-]*)?)/g)]
    .map((m) => ({ name: trim(m[1]!), index: m.index! }))
    .filter((x) => !NOT_A_NAME.has(x.name.split(/\s+/)[0]!.toLowerCase()) && !REGULATORS.includes(x.name) && !SCHEMES.includes(x.name));
  const stem = domain?.split('.')[0]?.toLowerCase();
  if (stem) {
    const flat = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
    const hit = cands.find((x) => flat(x.name) === stem) ?? cands.find((x) => flat(x.name.split(/\s+/)[0]!) === stem);
    if (hit) return flat(hit.name) === stem ? hit.name : hit.name.split(/\s+/)[0];
  }
  for (const x of cands) {
    const after = text.slice(x.index + x.name.length);
    if (LEGAL_END.test(after) || KIND_OF_FIRM.test(after)) return x.name;
  }
  const count = new Map<string, number>();
  for (const x of cands) count.set(x.name, (count.get(x.name) ?? 0) + 1);
  const said = [...count.entries()]
    .filter(([n, c]) => c >= 2 && new RegExp(`\\b${esc(n)}(?:['’]s\\b|\\s+(?:Plus|Pro|Premium|Basic|Standard|Business|Metal|Card|App|Account|offers|lets|has|charges|costs|gives|includes|is))`).test(text))
    .sort((a, b) => b[1] - a[1]);
  return said[0]?.[0];
}

/** Adds what was found to the form, keeping everything already typed and skipping anything already there. */
export function mergeFacts(form: FactForm, x: Extracted): { form: FactForm; added: number } {
  const blank = <T extends object>(rows: T[], key: keyof T) => rows.filter((r) => String(r[key] ?? '').trim());
  const has = (rows: { [k: string]: unknown }[], key: string, v: string) => rows.some((r) => String(r[key] ?? '').trim().toLowerCase() === v.toLowerCase());
  const figures = blank(form.figures, 'label');
  const products = blank(form.products, 'name');
  const markets = blank(form.markets, 'name');
  const regulation = blank(form.regulation, 'regulator');
  const protection = blank(form.protection, 'scheme');
  let added = 0;
  const take = <T>(into: T[], rows: T[], key: string) => {
    for (const r of rows) if (!has(into as { [k: string]: unknown }[], key, String((r as { [k: string]: unknown })[key]))) {
      into.push(r);
      added++;
    }
  };
  take(figures, x.figures, 'label');
  take(products, x.products, 'name');
  take(markets, x.markets, 'name');
  take(regulation, x.regulation, 'regulator');
  take(protection, x.protection, 'scheme');
  const next: FactForm = {
    ...form,
    // The brand's name is filled only when the person has not typed one.
    name: form.name.trim() || x.name || form.name,
    domain: form.domain.trim() || x.domain || '',
    figures: figures.length ? figures : form.figures,
    products: products.length ? products : form.products,
    markets,
    regulation,
    protection,
  };
  // The kind of company is only guessed when the person has not changed it from the first choice.
  if (x.category && form.category === 'software') next.category = x.category;
  if (next.category === 'crypto-exchange' || next.category === 'wealth') next.risky = true;
  return { form: next, added };
}
