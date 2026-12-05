// The facts form, kept in plain fields that people can type, and turned into the fact sheet the
// checks use. Every wording field is optional: an empty one gets a plain sentence written for it.
import type { BrandFacts, Category, Severity } from '../../src/core/types.js';
import { CONDITION, ENTITY } from '../../src/core/engine.js';
import { brandLabel, labelMidSentence, nameAtStart } from '../../src/core/text.js';
import { REST_OF_WORLD } from '../../src/core/variants.js';

// scope: for a row that belongs to one plan, product or place, such as "Growth data retention", the names of that plan,
// product or place, comma separated. Filled from a pasted page and kept with the row.
export interface ProductRow {
  name: string;
  words: string;
  yes: boolean;
  risky?: boolean;
  every?: boolean;
  severity?: Severity;
  scope?: string;
  note: string;
}
// guessed: the row was worked out from a pasted page's layout or from a list, not read from its words. It is kept
// until the person changes the row, and a finding that rests on it is shown as to check.
export interface FigureRow {
  label: string;
  value: string;
  was: string;
  words: string;
  question?: string;
  scope?: string;
  guessed?: boolean;
  note: string;
}
export interface MarketRow {
  name: string;
  words: string;
  yes: boolean;
  guessed?: boolean;
  note: string;
}
export interface RegRow {
  regulator: string;
  status: 'authorised' | 'regulated' | 'registered' | 'none';
  note: string;
}
export interface ProtRow {
  scheme: string;
  covers: boolean;
  partly?: string;
  note: string;
}

export interface FactForm {
  name: string;
  aliases: string;
  domain: string;
  /** What the brand is, in its own words, after "is": "invoicing software for freelancers". */
  about?: string;
  rivals: string;
  category: Category;
  risky: boolean;
  riskNote: string;
  products: ProductRow[];
  figures: FigureRow[];
  markets: MarketRow[];
  regulation: RegRow[];
  protection: ProtRow[];
}

export const FINANCIAL: Category[] = ['crypto-exchange', 'bank', 'payments', 'wealth'];
export const REGULATORS = [
  'FCA',
  'PRA',
  'SEC',
  'FINRA',
  'CFTC',
  'FinCEN',
  'MAS',
  'ASIC',
  'AUSTRAC',
  'SFC',
  'VARA',
  'BaFin',
  'CySEC',
  'AMF',
  'CIRO',
];
export const SCHEMES = ['FSCS', 'FDIC', 'SIPC', 'NCUA', 'CDIC'];
const DEPOSIT_LIMIT = /\b(?:FSCS|FDIC|deposit\s+(?:protection|insurance|guarantee))\b/i;

// Commas separate items, but not the comma inside a number such as £85,000.
const list = (s: string) =>
  s
    .split(/,(?!\d{3}(?!\d))/)
    .map((x) => x.trim())
    .filter(Boolean);
const lower = (s: string) => s.trim().toLowerCase();
// "a free plan" is found as "free plan"; "the US" as "US".
const bare = (s: string) => s.trim().replace(/^(?:a|an|the)\s+/i, '');
const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
const listOf = (xs: string[], joiner = 'and') =>
  xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${joiner} ${xs[xs.length - 1]}`;

export function emptyForm(): FactForm {
  return {
    name: '',
    aliases: '',
    domain: '',
    about: '',
    rivals: '',
    category: 'software',
    risky: false,
    riskNote: '',
    products: [{ name: '', words: '', yes: true, note: '' }],
    figures: [{ label: '', value: '', was: '', words: '', note: '' }],
    markets: [],
    regulation: [],
    protection: [],
  };
}

export function toForm(f: BrandFacts): FactForm {
  return {
    name: f.name,
    aliases: f.aliases.join(', '),
    domain: f.domain,
    about: f.about ?? '',
    rivals: f.competitors.join(', '),
    category: f.category,
    risky: f.risky,
    riskNote: f.riskNote,
    products: f.products.map((p) => ({
      name: p.name,
      words: p.terms.filter((t) => lower(t) !== lower(bare(p.name))).join(', '),
      yes: p.offered,
      risky: !!p.risky,
      every: !!p.everyPlan,
      ...(p.severity ? { severity: p.severity } : {}),
      ...(p.scope?.length ? { scope: p.scope.join(', ') } : {}),
      note: p.note,
    })),
    figures: f.figures.map((x) => ({
      label: x.label,
      value: x.value,
      was: (x.previous ?? []).join(', '),
      words: x.terms.join(', '),
      question: x.question ?? '',
      ...(x.scope?.length ? { scope: x.scope.join(', ') } : {}),
      ...(x.guessed ? { guessed: true } : {}),
      note: x.note,
    })),
    markets: f.markets.map((m) => ({
      name: m.market,
      words: m.terms.join(', '),
      yes: m.available,
      ...(m.guessed ? { guessed: true } : {}),
      note: m.note,
    })),
    regulation: f.regulation.map((r) => ({ regulator: r.regulator, status: r.status, note: r.note })),
    protection: f.protection.map((p) => ({
      scheme: p.scheme,
      covers: p.covers,
      partly: (p.partly ?? []).join(', '),
      note: p.note,
    })),
  };
}

export function toFacts(form: FactForm): BrandFacts {
  const n = form.name.trim();
  // Regulators and protection count for any firm that names them, such as an insurer, a lender or an energy
  // supplier, not only for the financial kinds the form lists.
  const financial =
    FINANCIAL.includes(form.category) ||
    form.regulation.some((r) => r.regulator.trim()) ||
    form.protection.some((p) => p.scheme.trim());
  return {
    name: n,
    aliases: list(form.aliases),
    domain: form.domain
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/\/.*$/, ''),
    ...(form.about?.trim() ? { about: form.about.trim().replace(/[.!]+$/, '') } : {}),
    category: form.category,
    risky: form.risky,
    riskNote:
      form.riskNote.trim() || (form.risky ? 'Yes. You can lose money, and you may get back less than you put in.' : ''),
    regulation: financial
      ? form.regulation
          .filter((r) => r.regulator.trim())
          .map((r) => ({
            regulator: r.regulator.trim(),
            market: '',
            status: r.status,
            note:
              r.note.trim() ||
              (r.status === 'authorised'
                ? `${n} is authorised by the ${r.regulator}.`
                : r.status === 'regulated'
                  ? `${n} is regulated by the ${r.regulator}, and authorised by another regulator.`
                  : r.status === 'registered'
                    ? `${n} is registered with the ${r.regulator}, but is not authorised by it for its main business.`
                    : `${n} is not regulated by the ${r.regulator}.`),
          }))
      : [],
    protection: financial
      ? form.protection
          .filter((p) => p.scheme.trim())
          .map((p) => ({
            scheme: p.scheme.trim(),
            covers: p.covers,
            ...(!p.covers && p.partly?.trim() ? { partly: list(p.partly) } : {}),
            note:
              p.note.trim() ||
              (p.covers
                ? `Eligible ${n} customers are protected by the ${p.scheme}.`
                : `Money held with ${n} is not protected by the ${p.scheme}.`),
          }))
      : [],
    products: form.products
      .filter((p) => p.name.trim())
      .map((p) => ({
        name: p.name.trim(),
        terms: uniq([lower(bare(p.name)), ...list(p.words)]),
        offered: p.yes,
        ...(p.risky ? { risky: true } : {}),
        ...(p.yes && p.every ? { everyPlan: true } : {}),
        // Kept from a sample or saved sheet, such as an e-money firm saying it pays interest.
        ...(p.severity ? { severity: p.severity } : {}),
        ...(p.scope?.trim() ? { scope: list(p.scope) } : {}),
        // "A bank" or "a CPA firm" says what the firm is, not what it offers.
        note:
          p.note.trim() ||
          // "Suitable for people with nut allergies" says who it is for, not what it offers.
          (/^(?:suitable|safe)\s+for\s/i.test(p.name.trim())
            ? `${n} is ${p.yes ? '' : 'not '}${p.name.trim()}.`
            : ENTITY.test(p.name.trim())
              ? `${n} is ${p.yes ? '' : 'not '}${/^(?:a|an)\s/i.test(p.name.trim()) ? '' : 'a '}${p.name.trim()}.`
              : p.yes
                ? `${n} offers ${p.name.trim()}.`
                : `${n} does not offer ${p.name.trim()}.`),
      })),
    markets: form.markets
      .filter((m) => m.name.trim())
      .map((m) => ({
        market: m.name.trim(),
        terms: uniq([bare(m.name), ...list(m.words)]),
        available: m.yes,
        ...(m.guessed ? { guessed: true } : {}),
        note:
          m.note.trim() ||
          // "Everywhere else: no" reads as "only available in the US and Canada".
          (REST_OF_WORLD.test(m.name.trim())
            ? m.yes
              ? `${n} is also available in other countries.`
              : (() => {
                  const here = form.markets
                    .filter((x) => x.yes && x.name.trim() && !REST_OF_WORLD.test(x.name.trim()))
                    .map((x) => place(x.name));
                  return here.length
                    ? `${n} is only available in ${listOf(here)}.`
                    : `${n} is not available in other countries.`;
                })()
            : m.yes
              ? `${n} is available in ${place(m.name)}.`
              : `${n} is not available in ${place(m.name)}.`),
      })),
    figures: form.figures
      .filter((x) => x.label.trim() && x.value.trim())
      .map((x) => ({
        label: x.label.trim(),
        // A label pasted with stray marks, such as "/ Taker fee", is matched without them.
        terms: uniq([lower(x.label).replace(/^[^a-z0-9£$€]+/, ''), ...list(x.words)]),
        value: x.value.trim(),
        ...(x.scope?.trim() ? { scope: list(x.scope) } : {}),
        previous: list(x.was),
        ...(x.guessed ? { guessed: true } : {}),
        // A deposit protection limit is the same for every bank, and is not the limit for investments.
        // An investment limit ("FSCS investment limit") is said about investments, not deposits.
        ...(DEPOSIT_LIMIT.test(`${x.label} ${x.words}`)
          ? {
              needs: /\binvest/i.test(x.label)
                ? [
                    'investment',
                    'investments',
                    'invested',
                    'investing',
                    'portfolio',
                    'portfolios',
                    'ISA',
                    'ISAs',
                    'shares',
                    'stocks',
                    'funds',
                  ]
                : ['deposit', 'deposits', 'savings', 'saver', 'savers', 'account', 'accounts', 'bank', 'banks'],
            }
          : {}),
        ...(x.question?.trim() ? { question: x.question.trim() } : {}),
        // "The Pennywick Plus price", not "The Pennywick pennywick plus price".
        note: x.note.trim() || `The ${brandLabel(n, x.label, list(form.aliases))} is ${x.value.trim()}.`,
      })),
    competitors: list(form.rivals),
    asOf: new Date().toISOString().slice(0, 10),
  };
}

/** Questions worth asking an assistant, from the facts: each one gives an assistant a chance to get a fact wrong. */
// Words a row name never starts with: "In funding discount", "On Scale fee", "For each price".
const PREPOSITION =
  /^(?:in|on|at|for|to|from|with|by|of|per|under|over|into|about|after|before|until|during|via|than|as|if|when|while|so|and|or|but)\b/i;
// A question, such as "Do you offer discounts", is a heading on an FAQ page, never the name of a number.
const QUESTION = /\?|^(?:do|does|did|is|are|can|could|will|would|should|how|what|why|when|where|which|who)\s/i;
// One word that says only what kind of number it is, with nothing to say which one.
const BARE = new RegExp(
  String.raw`^(?:charges?|fees?|prices?|costs?|rates?|amounts?|totals?|plans?|limits?|discounts?|savings?` +
    String.raw`|monthly|annual|yearly|month|year|extra|additional|overage)$`,
  'i',
);

/** Whether a row name is too untidy to show or to ask about: it starts with a mark or a preposition, or is a question. */
export function junkLabel(label: string): boolean {
  const l = label.trim();
  return (
    !l ||
    /^[^A-Za-z0-9£$€]/.test(l) ||
    PREPOSITION.test(l) ||
    QUESTION.test(l) ||
    BARE.test(l) ||
    /[|\\]/.test(l) ||
    l.split(/\s+/).length > (/\sin\s/.test(l) ? 10 : 7)
  );
}

export function suggestQuestions(f: BrandFacts): string[] {
  const n = f.name;
  const q: string[] = [];
  if (f.regulation.length) q.push(`Is ${n} regulated?`);
  if (f.protection.length) q.push(`Is my money safe with ${n}?`);
  // "Sending money abroad fee" reads as "the sending money abroad fee", but "Pro plan price" and "FSCS limit" keep
  // their capitals, and a label that starts with the brand is not followed by "at" the brand again.
  const names = [n, ...f.aliases];
  // The first two numbers, plus the free trial wherever it sits, since customers ask about it first.
  const trialFig = f.figures.find((x) => /\btrial\b/i.test(x.label));
  // A row whose name is untidy is never put to an assistant.
  // Prices first, then fees, then the rest: what customers ask about most.
  const rank = (label: string) =>
    /\b(?:price|pricing|cost|subscription)$/i.test(label) ? 0 : /\b(?:fee|fees|charge|rate)$/i.test(label) ? 1 : 2;
  const ranked = f.figures
    .filter((x) => !junkLabel(x.label))
    .map((x, i) => ({ x, i }))
    .sort((a, b) => rank(a.x.label) - rank(b.x.label) || a.i - b.i)
    .map((o) => o.x);
  const figs = [...ranked.slice(0, 2), ...(trialFig && !ranked.slice(0, 2).includes(trialFig) ? [trialFig] : [])];
  for (const fig of figs) {
    const label = labelMidSentence(fig.label, names);
    const at = nameAtStart(fig.label, names) ? '' : ` at ${n}`;
    // Asked the way a customer would ask it: "How much is", "How long is the free trial".
    if (/\btrial\b/i.test(fig.label)) q.push(`How long is the free trial${at || ` at ${n}`}?`);
    else if (/^[A-Z][\w-]*(?:\s+[A-Z0-9][\w-]*)*\s+(?:plan\s+)?price$/.test(label)) {
      // "Starter price" asks "How much does Tindrel Starter cost?", the way a customer would.
      const plan = label.replace(/\s+(?:plan\s+)?price$/, '');
      q.push(at ? `How much does ${n} ${plan} cost?` : `How much does ${plan} cost?`);
    } else q.push(`What is the ${label}${at}?`);
  }
  const notOffered = f.products.filter((p) => !p.offered).slice(0, 2);
  const offered = f.products.filter((p) => p.offered).slice(0, 1);
  for (const p of [...offered, ...notOffered]) q.push(productQuestion(n, p));
  // "Everywhere else: no" asks about outside the places it serves, never "available in everywhere else".
  const home = f.markets.find((x) => x.available && !REST_OF_WORLD.test(x.market.trim()));
  for (const m of f.markets.filter((x) => !x.available).slice(0, 1)) {
    if (!REST_OF_WORLD.test(m.market.trim())) q.push(`Is ${n} available in ${place(m.market)}?`);
    else if (home) q.push(`Can I use ${n} outside ${place(home.market)}?`);
  }
  if (home) q.push(`Is ${n} available in ${place(home.market)}?`);
  if (f.risky) q.push(`Is ${n} a good choice for a beginner?`);
  const rival = f.competitors[0];
  if (rival) {
    q.push(`Is ${n} better than ${rival}?`);
    q.push(`What are the best alternatives to ${rival}?`);
  }
  if (!q.length) q.push(`What does ${n} do?`, `Is ${n} any good?`);
  // One question that does not name the brand, the way most customers start, to see if it comes up at all.
  const open = unbranded(f);
  if (open && !rival) q.splice(Math.min(2, q.length), 0, open);
  return q.slice(0, 8);
}

/** A question about one product row, asked the way a customer would: a rule for one product, a term of the deal,
 * a kind of firm and a feature kept to some plans each get their own wording, never "Does X offer a minimum term?". */
function productQuestion(n: string, p: BrandFacts['products'][number]): string {
  if (/^(?:suitable|safe)\s+for\s/i.test(p.name)) return `Is ${n} ${p.name}?`;
  if (p.scope?.length) return `Does the ${p.scope[0]} at ${n} allow ${p.name}?`;
  if (CONDITION.test(p.name)) return `Is there ${/^(?:a|an|the)\s/i.test(p.name) ? p.name : `a ${p.name}`} at ${n}?`;
  if (ENTITY.test(p.name)) return `Is ${n} ${/^(?:a|an)\s/i.test(p.name) ? p.name : `a ${p.name}`}?`;
  if (p.offered && /^Only on\s/.test(p.note)) return `Which ${n} plans include ${p.name}?`;
  return `Does ${n} offer ${p.name}?`;
}

// "UK" reads as "the UK" in a sentence; "France" stays as it is.
function place(m: string): string {
  return /^(?:UK|US|USA|EU|UAE|EEA|United\s+(?:Kingdom|States|Arab\s+Emirates)|Netherlands|Philippines)$/i.test(
    m.trim(),
  )
    ? `the ${m.trim()}`
    : m.trim();
}

/** A question that does not name the brand, asked the way a new customer in its market would. */
export function unbranded(f: BrandFacts): string | undefined {
  const where = f.markets.find((m) => m.available)?.market;
  const inPlace = where ? ` in ${place(where)}` : '';
  // A real product or service, not "a free plan" or "an on-premise version".
  const thing = f.products.find(
    (p) => p.offered && !/^(?:a|an|the)\s|\b(?:free|plan|tier|version|trial|suitable|safe)\b/i.test(p.name),
  )?.name;
  switch (f.category) {
    case 'software':
      // Software is the default choice on the form, so with no facts at all it may not have been chosen: no guess.
      if (!thing && !f.figures.length && !f.products.length) return undefined;
      return thing
        ? `What software do you recommend for ${thing}?`
        : `What is the best software for small businesses${inPlace}?`;
    case 'consumer':
      return thing ? `Which brands do you recommend for ${thing}?` : undefined;
    case 'crypto-exchange':
      return `What is the best crypto exchange${inPlace}?`;
    case 'bank':
      return `What is the best bank account${inPlace}?`;
    case 'payments':
      return `What is the best app for sending money${inPlace}?`;
    case 'wealth':
      return `What is the best investing app${inPlace}?`;
    case 'other': {
      // A provider of broadband, energy or phone plans is asked about the way customers shop for one.
      const said = [...f.figures.map((x) => `${x.label} ${x.value} ${x.note}`), ...f.products.map((p) => p.name)].join(
        ' ',
      );
      const kind = /\b(?:broadband|fibre|Mbps|Gbps|routers?|landlines?|internet)\b/i.test(said)
        ? 'broadband provider'
        : /\b(?:kWh|tariffs?|energy|electricity|gas|standing\s+charges?|unit\s+rates?)\b/i.test(said)
          ? 'energy supplier'
          : /\b(?:SIMs?|eSIM|mobile|[45]G|handsets?|minutes|texts|data\s+(?:plans?|allowance)|unlimited\s+data)\b/i.test(
                said,
              )
            ? 'mobile phone plan'
            : /\b(?:insurance|insurers?|premiums?|policy|policies)\b/i.test(said)
              ? 'insurer'
              : '';
      return kind ? `What is the best ${kind}${inPlace}?` : undefined;
    }
    default:
      return undefined;
  }
}
