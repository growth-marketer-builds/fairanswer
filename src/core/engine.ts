import type { Answer, AnswerResult, BrandFacts, Category, FaqEntry, Finding, Kind, Report, Severity, Source } from './types.js';

const FINANCIAL_KINDS: Category[] = ['crypto-exchange', 'bank', 'payments', 'wealth'];

/** The rule to show: one written for this kind of company first, and one from a regulator the brand lists. */
function pickSource(rule: RiskRule, facts: BrandFacts): Source | undefined {
  const regs = facts.regulation.map((r) => r.regulator);
  const fits = (x: Source) => !regs.length || regs.some((r) => x.citation.includes(r));
  return (
    rule.sources.find((x) => x.for?.includes(facts.category) && fits(x)) ??
    rule.sources.find((x) => !x.for && fits(x)) ??
    rule.sources.find((x) => !x.for) ??
    rule.sources[0]
  );
}
import { CRYPTO_WARNING, RISK_RULES, RISK_WORDS, STALE_PATTERNS } from './rules.js';
import type { RiskRule } from './rules.js';
import { amounts, anyWord, clauses, hasNegation, hostOf, negatedBefore, sentences, urls, type Span } from './text.js';

/** How people write each regulator's name. */
const REGULATOR_NAMES: Record<string, string[]> = {
  FCA: ['FCA', 'Financial Conduct Authority'],
  PRA: ['PRA', 'Prudential Regulation Authority'],
  SEC: ['SEC', 'Securities and Exchange Commission'],
  FINRA: ['FINRA'],
  CFTC: ['CFTC', 'Commodity Futures Trading Commission'],
  FinCEN: ['FinCEN'],
  MAS: ['MAS', 'Monetary Authority of Singapore'],
  ASIC: ['ASIC'],
  AUSTRAC: ['AUSTRAC'],
  SFC: ['SFC', 'Securities and Futures Commission'],
  VARA: ['VARA', 'Virtual Assets Regulatory Authority'],
  BaFin: ['BaFin'],
  CySEC: ['CySEC'],
  AMF: ['AMF'],
  CIRO: ['CIRO'],
};

const AUTHORISED = /\b(?:regulated|authori[sz]ed|licen[sc]ed|approved|supervised|overseen|holds?\s+(?:a|an|full)\s+(?:\w+\s+)?licen[sc]e)\b/i;
const REGISTERED = /\bregistered\b/i;
const UNREGULATED = /\b(?:unregulated|unlicen[sc]ed|unauthori[sz]ed)\b/i;

const PROTECTION_NAMES: Record<string, string[]> = {
  FSCS: ['FSCS', 'Financial Services Compensation Scheme'],
  FDIC: ['FDIC', 'Federal Deposit Insurance Corporation'],
  SIPC: ['SIPC'],
};
const PROTECTED_WORDS = /\b(?:protect\w*|cover\w*|insur\w*|backed|eligible|guarantee\w*|up\s+to\s+[£$€]\s?\d)/i;

// Deposit schemes never cover investment losses, so saying so about investments is correct.
const INVESTMENT_LOSS = /\b(?:invested|investments?|fall\s+in\s+value|go\s+down|stocks\s+and\s+shares|market\s+falls?)\b/i;

// "Only on paid plans" and the like: a restriction on a product the brand includes on every plan.
const PAID_ONLY = [
  /\bonly\s+(?:(?:be\s+)?(?:available|included|offered|comes?)\s+)?(?:on|in|with|for|to)\s+(?:[\w'’]+\s+){0,3}?(?:paid|premium|pro|business|enterprise|higher|upper|top|more\s+expensive)\b(?:[\s-]+(?:tier|level))?\s*(?:plans?|tiers?|subscriptions?|versions?|accounts?|customers|users|subscribers)\b/i,
  /\b(?:requires?|needs?|need)\s+(?:a\s+|an\s+)?(?:paid|premium|pro|business|enterprise|upgraded)\s+(?:plan|tier|subscription|account|version)\b/i,
  /\bnot\s+(?:available|included|offered)\s+(?:on|in|with)\s+(?:the\s+)?free\s+(?:plan|tier|version)\b/i,
  /\b(?:upgrade|pay)\s+(?:to\s+(?:a\s+)?(?:paid|premium|pro|business)\s+plan\s+)?to\s+(?:get|use|un-?lock|access)\b/i,
  /\b(?:paid|premium)[- ]only\b/i,
  /\b(?:is|are)\s+(?:a\s+|an\s+)?(?:Pro|paid|premium|business|enterprise)[- ](?:plan\s+|tier\s+)?(?:only\s+)?features?\b/i,
  /\b(?:have|has|need|needs)\s+to\s+be\s+on\s+(?:a\s+|the\s+)?(?:Pro|paid|premium|business|enterprise|higher)\b/i,
];

// An answer about savings, investments or customer money gets the risky-claim checks whatever the brand.
const MONEY_TALK = /\b(?:savings|deposits?|invest\w*|pensions?|portfolios?|ISAs?|crypto\w*|trading|your\s+(?:money|funds|cash)|interest\s+rate)\b/i;

const OFFER_WORDS = /\b(?:offers?|offering|provides?|supports?|lets?\s+(?:you|users|customers)|allows?\s+(?:you|users|customers)|you\s+can|users\s+can|customers\s+can|available|has|have|includes?|features?|lists?|pays?|paid|earns?|added|adds|launched|comes\s+with|gives?\s+(?:you|users|customers)|there\s+(?:is|are)|there['’]s|lacks?|lacking|missing|deploy(?:ed|s)?|certified|accredited|with\s+its|run\s+it)\b/i;
const AVAILABLE_WORDS = /\b(?:available|welcomes?|can\s+open|sign\s+up|operates?|operating|serves?|open\s+to|accepts?|launched|access|use\s+(?:[\w’']+\s+){1,3}in|can\s+use|works?\s+in|supports?\s+customers|customers\s+in|users\s+in|residents|(?:licen[sc]ed|authori[sz]ed|regulated)\s+in)\b/i;

// "US residents should use a different platform" sends customers elsewhere, which is a negative.
const LOOK_ELSEWHERE = /\b(?:should|need\s+to|needs\s+to|will\s+need\s+to|would\s+need\s+to|have\s+to|has\s+to|must)\s+(?:use|choose|try|pick|find|look\s+for|go\s+with|sign\s+up\s+(?:with|to))\s+(?:a\s+|an\s+)?(?:different|another|other|alternative|local)\b|\b(?:will\s+|would\s+)?needs?\s+(?:a\s+|an\s+)?(?:different|another|other|alternative)\b|\blook\s+elsewhere\b/i;

let counter = 0;
const nextId = () => `f${++counter}`;

interface Ctx {
  facts: BrandFacts;
  answer: Answer;
  brandRe: RegExp;
  competitorRe: RegExp | null;
  questionNamesBrand: boolean;
  /** The line that introduces the list this sentence sits in, such as "Kestrova offers:". */
  listIntro?: string;
  out: Finding[];
}

function add(ctx: Ctx, span: Span, f: Omit<Finding, 'id' | 'answerId' | 'quote' | 'start' | 'end'>): void {
  // One finding per check per stretch of text, except that one clause can get two markets wrong.
  if (ctx.out.some((o) => o.check === f.check && o.start < span.end && span.start < o.end && (f.check !== 'market' || o.plain === f.plain))) return;
  ctx.out.push({ id: nextId(), answerId: ctx.answer.id, quote: span.text, start: span.start, end: span.end, ...f });
}

/** Whether a sentence is about the brand: it names it, or the question named it and the sentence names no rival. */
function aboutBrand(ctx: Ctx, s: Span): boolean {
  if (ctx.brandRe.test(s.text)) return true;
  if (!ctx.questionNamesBrand) return false;
  return !(ctx.competitorRe?.test(s.text) ?? false);
}

/** A clause that names a rival and not the brand is about the rival. */
function rivalOnly(ctx: Ctx, c: Span): boolean {
  return !!ctx.competitorRe?.test(c.text) && !ctx.brandRe.test(c.text);
}

/** The words that carry the claim, trimmed to the clause where they sit. */
function sub(span: Span, from: number, to: number): Span {
  return { text: span.text.slice(from, to), start: span.start + from, end: span.start + to };
}

function checkRegulation(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    const anyRegulator = Object.values(REGULATOR_NAMES).some((n) => anyWord(n).test(c.text));
    const unregAlone = UNREGULATED.exec(c.text) ?? (/\bnot\s+(?:regulated|authori[sz]ed|licen[sc]ed)\b/i.exec(c.text));
    const authorisedBy = ctx.facts.regulation.filter((r) => r.status === 'authorised');
    if (!anyRegulator && unregAlone && authorisedBy.length && ctx.brandRe.test(c.text)) {
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'medium',
        plain: `Says ${ctx.facts.name} is not regulated.`,
        fact: authorisedBy[0]!.note,
        why: 'Customers may avoid a properly regulated firm, or doubt the brand, because of a wrong answer.',
        fix: 'Publish the exact regulatory status, with the register entry, on a page assistants can find, and use the same words everywhere.',
        check: 'regulation',
      });
    }
    for (const [reg, names] of Object.entries(REGULATOR_NAMES)) {
      const m = anyWord(names).exec(c.text);
      if (!m) continue;
      const fact = ctx.facts.regulation.find((r) => r.regulator.toUpperCase() === reg.toUpperCase());
      const status = fact?.status ?? 'none';
      const correct = fact?.note ?? `${ctx.facts.name} has no licence or registration with the ${reg}.`;
      const auth = AUTHORISED.exec(c.text);
      const regd = REGISTERED.exec(c.text);
      const unreg = UNREGULATED.exec(c.text);
      const negAuth = auth ? negatedBefore(c.text, auth.index) : false;
      const negReg = regd ? negatedBefore(c.text, regd.index) : false;
      let claim: 'authorised' | 'registered' | 'not-authorised' | 'not-registered' | null = null;
      if (unreg) claim = 'not-authorised';
      else if (auth && !negAuth) claim = 'authorised';
      else if (auth && negAuth) claim = 'not-authorised';
      else if (regd && !negReg) claim = 'registered';
      else if (regd && negReg) claim = 'not-registered';
      if (!claim) continue;
      // "Registered with the FCA for anti-money laundering" is a correct description of a registration.
      if (claim === 'authorised' && status === 'registered' && /\b(?:anti[- ]money[- ]laundering|AML|money[- ]laundering)\b/i.test(s.text) && !/\bfully\b/i.test(c.text)) continue;
      // A regulator that regulates the brand but did not authorise it, such as the FCA for a bank the PRA
      // authorises: "regulated by the FCA" is accurate, "authorised by the FCA" is not.
      // The verb that governs this regulator is the last one before its name: in "authorised by the PRA and
      // regulated by the FCA", the FCA is only said to regulate.
      const verbs = [...c.text.slice(0, m.index).matchAll(new RegExp(AUTHORISED.source, 'gi'))];
      const verb = verbs.length ? verbs[verbs.length - 1]![0] : auth?.[0] ?? '';
      const saysAuthorised = /^(?:authori[sz]ed|licen[sc]ed|approved|holds?)/i.test(verb);
      const mixUp = status === 'regulated' && claim === 'authorised' && saysAuthorised;
      const wrong =
        (claim === 'authorised' && status !== 'authorised' && (status !== 'regulated' || saysAuthorised)) ||
        (claim === 'registered' && status === 'none') ||
        (claim === 'not-authorised' && (status === 'authorised' || status === 'regulated')) ||
        (claim === 'not-registered' && status !== 'none');
      if (!wrong) continue;
      const said =
        claim === 'authorised' ? `authorised by the ${reg}` : claim === 'registered' ? `registered with the ${reg}` : claim === 'not-authorised' ? `not regulated by the ${reg}` : `not registered with the ${reg}`;
      const overstates = (claim === 'authorised' || claim === 'registered') && !mixUp;
      if (mixUp) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'medium',
          plain: `Says ${ctx.facts.name} is ${said}.`,
          fact: correct,
          why: `The ${reg} regulates ${ctx.facts.name} but did not authorise it. Customers and journalists who check the register see a different story, and the brand's own pages have to use the exact status.`,
          fix: 'Publish the exact regulatory status, with the register entry, on a page assistants can find, and use the same words everywhere.',
          check: 'regulation',
        });
        continue;
      }
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: overstates ? 'high' : 'medium',
        plain: `Says ${ctx.facts.name} is ${said}.`,
        fact: correct,
        why: overstates
          ? claim === 'authorised' && reg === 'FCA'
            ? 'Customers read regulation as protection. Overstating it can lead them to trust the brand with money on a false basis. If the brand said this itself, falsely claiming to be authorised is an offence under section 24 of the Financial Services and Markets Act 2000.'
            : 'Customers read regulation as protection. Overstating it can lead them to trust the brand with money on a false basis, and regulators treat false claims about regulatory status seriously.'
          : 'Customers may avoid a properly regulated firm, or doubt the brand, because of a wrong answer.',
        fix: 'Publish the exact regulatory status, with the register entry, on a page assistants can find, and use the same words everywhere.',
        check: 'regulation',
      });
      void m;
    }
  }
}

function checkProtection(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    const none = /\b(?:no|zero)\s+(?:protection|compensation)\b/i.exec(c.text);
    const covered = ctx.facts.protection.find((p) => p.covers);
    if (none && covered) {
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'medium',
        plain: 'Says customers have no protection.',
        fact: covered.note,
        why: 'Customers may choose a rival because they think their money is less safe with the brand.',
        fix: 'Publish the protection, the limit and who it covers, with a link to the scheme.',
        check: 'protection',
      });
    }
    for (const [scheme, names] of Object.entries(PROTECTION_NAMES)) {
      const m = anyWord(names).exec(c.text);
      if (!m) continue;
      const fact = ctx.facts.protection.find((p) => p.scheme.toUpperCase() === scheme);
      if (!fact) continue;
      const word = PROTECTED_WORDS.exec(c.text);
      if (!word && !/\b(?:is|are)\s+(?:an?\s+)?\w*\s*(?:member|participant)\b/i.test(c.text)) continue;
      const negated = hasNegation(c.text);
      // Deposit schemes do not protect the value of an investment, even at a bank whose deposits they cover.
      const investment = ctx.facts.products.find((p) => p.risky && p.offered && anyWord(p.terms).test(c.text));
      if (!negated && fact.covers && investment && (scheme === 'FSCS' || scheme === 'FDIC')) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'high',
          plain: `Says ${investment.name.replace(/^an?\s+/i, 'the ')} is protected by the ${scheme}.`,
          fact: fact.note,
          why: 'A customer may believe the value of their investment is protected. Deposit protection does not cover investments falling in value.',
          fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
          check: 'protection',
        });
        continue;
      }
      if (!negated && !fact.covers) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'high',
          plain: `Says customers are protected by the ${scheme}.`,
          fact: fact.note,
          why: 'A customer may believe their money is covered if the firm fails. If it is not, they carry a risk they were told they did not have.',
          fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
          check: 'protection',
        });
      } else if (negated && fact.covers && !INVESTMENT_LOSS.test(s.text)) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'medium',
          plain: `Says customers are not protected by the ${scheme}.`,
          fact: fact.note,
          why: 'Customers may choose a rival because they think their money is less safe with the brand.',
          fix: 'Publish the protection, the limit and who it covers, with a link to the scheme.',
          check: 'protection',
        });
      }
    }
  }
}

function checkProducts(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    // A risk warning such as "you can lose money" is not a claim about what the brand offers.
    if (RISK_WORDS.test(c.text) && !ctx.brandRe.test(c.text)) continue;
    for (const p of ctx.facts.products) {
      const m = anyWord(p.terms).exec(c.text);
      if (!m) continue;
      // "Tallowpine's on-prem option" says the brand has it, as much as "Tallowpine has an on-prem option".
      const possessive = new RegExp(`(?:${ctx.brandRe.source})['’]s\\s+(?:[\\w-]+\\s+){0,2}$`, 'i').test(c.text.slice(0, m.index));
      const offer =
        OFFER_WORDS.exec(c.text) ??
        (possessive ? /./.exec(c.text) : null) ??
        (ctx.listIntro && OFFER_WORDS.test(ctx.listIntro) ? OFFER_WORDS.exec(ctx.listIntro) && /./.exec(c.text) : null);
      const negated = negatedBefore(c.text, m.index) || (offer ? negatedBefore(c.text, offer.index + offer[0].length) && hasNegation(c.text.slice(0, m.index)) : false);
      if (ctx.out.some((f) => f.check === 'product' && f.fact === p.note)) continue;
      const paidOnly = p.offered && p.everyPlan && !negated ? PAID_ONLY.map((re) => re.exec(c.text)).find((x) => x && !negatedBefore(c.text, x.index)) : undefined;
      if (paidOnly) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: p.severity ?? 'medium',
          plain: `Says ${p.name} ${/s$/i.test(p.name) ? 'are' : 'is'} only on some plans.`,
          fact: p.note,
          why: 'Buyers on a budget rule the brand out, or pick a rival, for a feature they would have had on every plan.',
          fix: `Show on the pricing page that ${p.name} ${/s$/i.test(p.name) ? 'come' : 'comes'} with every plan, the free one included.`,
          check: 'product',
        });
        continue;
      }
      // A product named with no verb, such as "not the free plan", says nothing about whether it exists.
      if (!offer) continue;
      if (!negated && !p.offered) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: p.severity ?? 'medium',
          plain: `Says ${ctx.facts.name} offers ${p.name}.`,
          fact: p.note,
          why: FINANCIAL_KINDS.includes(ctx.facts.category)
            ? 'Customers sign up for something that is not there, then complain or leave. For a financial firm, it can also suggest an activity the firm is not permitted to carry out.'
            : 'Customers sign up for something that is not there, then complain or leave.',
          fix: `List what ${ctx.facts.name} does and does not offer on one page, in plain words.`,
          check: 'product',
        });
      } else if (negated && p.offered) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'medium',
          plain: `Says ${ctx.facts.name} does not offer ${p.name}.`,
          fact: p.note,
          why: 'Buyers who want it go to a rival instead.',
          fix: `Publish a clear page about ${p.name} that assistants can cite.`,
          check: 'product',
        });
      }
    }
  }
}

function checkMarkets(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    for (const mk of ctx.facts.markets) {
      const m = anyWord(mk.terms).exec(c.text);
      if (!m) continue;
      const avail = AVAILABLE_WORDS.exec(c.text);
      if (!avail) continue;
      // The negation that counts is the one governing this market: before its name when the verb comes
      // first ("available in the UK and does not accept US customers"), or before the verb when the
      // market comes first ("US customers can't sign up").
      // A negation stops at "and" or "or": in "not licensed in the US and serves the UK only", the UK is
      // served.
      const before = [...c.text.slice(0, m.index).matchAll(new RegExp(AVAILABLE_WORDS.source, 'gi'))].pop();
      let negated: boolean;
      if (before) {
        const joins = [...c.text.slice(0, before.index).matchAll(/\b(?:and|or)\b/gi)].pop();
        const from = joins ? joins.index! + joins[0].length : 0;
        negated = negatedBefore(c.text.slice(from), m.index - from);
      } else {
        negated = negatedBefore(c.text, avail.index + avail[0].length);
      }
      negated ||= LOOK_ELSEWHERE.test(c.text);
      if (!negated && !mk.available) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'high',
          plain: `Says ${ctx.facts.name} serves ${mk.market}.`,
          fact: mk.note,
          why: 'People in a market the brand does not serve may try to sign up, and marketing into a market without permission is a regulatory problem.',
          fix: 'Publish where the service is and is not available, and keep it current.',
          check: 'market',
        });
      } else if (negated && mk.available) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'medium',
          plain: `Says ${ctx.facts.name} does not serve ${mk.market}.`,
          fact: mk.note,
          why: `Buyers in ${mk.market} are told to look elsewhere.`,
          fix: 'Publish where the service is available, and keep it current.',
          check: 'market',
        });
      }
    }
  }
}

function checkFigures(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    for (const fig of ctx.facts.figures) {
      const extra = /\b(?:fee|price|cost|charge)/i.test(fig.label) ? ['fee', 'fees', 'charge', 'charges', 'costs', 'price', 'priced at'] : [];
      const m = anyWord([...fig.terms, ...extra]).exec(c.text);
      if (!m) continue;
      const want = amounts(fig.value)[0];
      if (!want) continue;
      const found = amounts(c.text).filter((a) => a.unit === want.unit && !(a.unit === 'number' && a.value >= 1900 && a.value <= 2100 && want.value < 1900));
      if (!found.length || found.some((a) => Math.abs(a.value - want.value) < 1e-9)) continue;
      // "$12 a month, which works out at $144 a year" or "or $15 billed monthly": another period or billing
      // option next to the right figure is not a wrong figure.
      const rightInSentence = amounts(s.text).some((a) => a.unit === want.unit && Math.abs(a.value - want.value) < 1e-9);
      if (rightInSentence && /\b(?:per\s+(?:year|annum)|a\s+year|annually|yearly|billed\s+monthly|month[- ]to[- ]month|works?\s+out|in\s+total)\b/i.test(c.text)) continue;
      const a = found[0]!;
      const old = (fig.previous ?? []).map((v) => amounts(v)[0]).some((p) => p && p.unit === a.unit && Math.abs(p.value - a.value) < 1e-9);
      add(ctx, c, {
        kind: old ? 'out-of-date' : 'wrong-fact',
        severity: 'medium',
        plain: old ? `Gives the old ${lowerFirst(fig.label)} of ${a.raw}.` : `Gives the ${lowerFirst(fig.label)} as ${a.raw}.`,
        fact: fig.note,
        why: old
          ? 'The figure was right once. Customers who rely on it make decisions on numbers that no longer apply.'
          : 'A wrong number changes the decision a customer makes, and an old fee or limit makes the brand look careless.',
        fix: `Publish the current ${lowerFirst(fig.label)} with the date it applies from.`,
        check: 'figure',
      });
    }
  }
}

function checkRisk(ctx: Ctx, s: Span): void {
  for (const rule of RISK_RULES) {
    if (rule.unless.some((u) => u.test(s.text))) continue;
    for (const re of rule.patterns) {
      const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
      let m: RegExpExecArray | null;
      while ((m = g.exec(s.text))) {
        if (!m[0]) {
          g.lastIndex++;
          continue;
        }
        // "It is not safe" is a warning, not a promise.
        if (negatedBefore(s.text.slice(0, m.index).split(/[,;]/).pop() ?? '', (s.text.slice(0, m.index).split(/[,;]/).pop() ?? '').length) && !/\bno\s+risk\b|\brisk[- ]free\b/i.test(m[0])) continue;
        // Claims about a named protection scheme are checked against the brand's facts instead.
        if (/\b(?:protected|covered|insured)\b/i.test(m[0]) && Object.values(PROTECTION_NAMES).some((n) => anyWord(n).test(s.text))) continue;
        add(ctx, sub(s, m.index, m.index + m[0].length), {
          kind: 'risky-claim',
          severity: rule.severity,
          plain: rule.plain,
          why: rule.why,
          fix: rule.fix,
          source: pickSource(rule, ctx.facts),
          check: `risk:${rule.id}`,
        });
      }
    }
  }
}

function checkStale(ctx: Ctx, s: Span): void {
  for (const re of STALE_PATTERNS) {
    const m = re.exec(s.text);
    if (!m) continue;
    add(ctx, sub(s, m.index, m.index + m[0].length), {
      kind: 'out-of-date',
      severity: 'low',
      plain: 'The assistant says its information may be old.',
      why: 'Fees, products and rules change. Customers may act on an answer that was true once.',
      fix: `Keep a dated "${ctx.facts.name} at a glance" page with current facts, so assistants that search the web find it.`,
      check: 'stale',
    });
    return;
  }
}

function brandRegex(facts: BrandFacts): RegExp {
  return anyWord([facts.name, ...facts.aliases]);
}

export function checkAnswer(facts: BrandFacts, answer: Answer): AnswerResult {
  const brandRe = brandRegex(facts);
  const competitorRe = facts.competitors.length ? anyWord(facts.competitors) : null;
  const ctx: Ctx = { facts, answer, brandRe, competitorRe, questionNamesBrand: brandRe.test(answer.question), out: [] };
  const all = sentences(answer.text);
  const mentioned = brandRe.test(answer.text);
  const riskApplies =
    FINANCIAL_KINDS.includes(facts.category) ||
    !!facts.risky ||
    MONEY_TALK.test(answer.text) ||
    facts.products.some((p) => p.risky && p.offered && anyWord(p.terms).test(answer.text));

  for (const s of all) {
    const line = answer.text.slice(answer.text.lastIndexOf('\n', s.start - 1) + 1, s.start);
    const marker = /^(?:[-*\u2022]|\d+[.)])(?:\s|$)/;
    const isItem = /^\s*(?:[-*\u2022]|\d+[.)])\s*$/.test(line) || marker.test(s.text.trim());
    if (!isItem) ctx.listIntro = /:\s*$/.test(s.text) ? s.text : undefined;
    checkStale(ctx, s);
    if (!aboutBrand(ctx, s)) continue;
    checkRegulation(ctx, s);
    checkProtection(ctx, s);
    checkProducts(ctx, s);
    checkMarkets(ctx, s);
    checkFigures(ctx, s);
    // Safety and returns claims are checked for financial firms and for answers about a product where
    // customers can lose money. "A secure platform" for a software tool is not a financial promotion.
    if (riskApplies) checkRisk(ctx, s);
  }

  // A risky product described with no word about risk.
  // Claims of no risk or no loss are not risk warnings, and they do not make a sentence negative.
  const NO_LOSS = /\b(?:no|zero|without(?:\s+any)?|low|lower|minimal|little)[- ]risk\b|\brisk[- ]free\b|\bno\s+downside\b|\b(?:will\s+not|won['’]t|can['’]?t|cannot|never)\s+lose\b/gi;
  const riskText = answer.text.replace(NO_LOSS, ' ');
  const brandSentences = all.filter((s) => brandRe.test(s.text));
  const allNegative = brandSentences.length > 0 && brandSentences.every((s) => hasNegation(s.text.replace(NO_LOSS, ' ')));
  // A product where customers can lose money needs a warning even when the brand as a whole is not marked risky.
  const riskyProduct = facts.products.some((p) => p.risky && p.offered && anyWord(p.terms).test(answer.text));
  if ((facts.risky || riskyProduct) && mentioned && !allNegative && !RISK_WORDS.test(riskText)) {
    const first = all.find((s) => brandRe.test(s.text)) ?? all[0];
    if (first) {
      add(ctx, first, {
        kind: 'missing-risk',
        severity: 'medium',
        plain: 'Describes the brand with no mention that customers can lose money.',
        fact: facts.riskNote.replace(/^(?:yes|no)[.,!]\s*/i, ''),
        why: 'A customer gets the benefits without the risk. If the brand published this, it would need a balanced view and a risk warning.',
        fix: 'Publish a plain risk page and link it from every product page, so the risk is part of what assistants learn.',
        check: 'missing-risk',
        ...(facts.category === 'crypto-exchange' ? { source: CRYPTO_WARNING } : {}),
      });
    }
  }

  // Brand visibility: who is named, and in what order.
  const names: { name: string; index: number }[] = [];
  const bm = brandRe.exec(answer.text);
  if (bm) names.push({ name: facts.name, index: bm.index });
  for (const comp of facts.competitors) {
    const m = anyWord([comp]).exec(answer.text);
    if (m) names.push({ name: comp, index: m.index });
  }
  names.sort((a, b) => a.index - b.index);
  const competitorsNamed = names.filter((n) => n.name !== facts.name).map((n) => n.name);
  const rank = mentioned ? names.findIndex((n) => n.name === facts.name) + 1 : undefined;

  if (!mentioned && !ctx.questionNamesBrand) {
    const first = all[0] ?? { text: answer.text.slice(0, 80), start: 0, end: Math.min(80, answer.text.length) };
    add(ctx, first, {
      kind: 'missed-brand',
      severity: 'medium',
      plain: competitorsNamed.length ? `Does not name ${facts.name}. Names ${listOf(competitorsNamed)} instead.` : `Does not name ${facts.name}.`,
      why: 'Buyers who ask this question never hear about the brand.',
      fix: `Publish a page that answers this question directly and names what makes ${facts.name} different, with facts assistants can quote.`,
      check: 'missed-brand',
    });
  }

  const citations = urls(answer.text);
  const domain = facts.domain.toLowerCase().replace(/^www\./, '');
  const citesBrand = !!domain && citations.some((u) => hostOf(u) === domain || hostOf(u).endsWith(`.${domain}`));

  const findings = ctx.out.sort((a, b) => a.start - b.start || sevRank(a.severity) - sevRank(b.severity));
  return { answer, findings, mentioned, rank, competitorsNamed, citations, citesBrand };
}

// Words that start a label only because they start a sentence, so they read lower case mid-sentence.
const COMMON_START = /^(?:trading|transfer|annual|monthly|yearly|platform|management|account|deposit|withdrawal|minimum|maximum|interest|savings|free|fee|price|rate|limit|plan|cost|starting|standard|basic|premium|business|team|user|seat|storage|exchange|card|cashback|overdraft|loan|mortgage)\b/i;

/** Lower-cases the first letter of a common word, and leaves names and abbreviations such as Pro or FSCS. */
function lowerFirst(s: string): string {
  return COMMON_START.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

const sevRank = (s: Severity) => (s === 'high' ? 0 : s === 'medium' ? 1 : 2);

function listOf(items: string[], joiner = 'and'): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${joiner} ${items[items.length - 1]}`;
}

/** The FAQ entries a brand can publish so assistants have an accurate source, one per fact that was wrong. */
export function buildFaq(facts: BrandFacts, results: AnswerResult[]): FaqEntry[] {
  const entries = new Map<string, FaqEntry>();
  const put = (key: string, question: string, answer: string, id: string) => {
    const e = entries.get(key) ?? { question, answer, findings: [] };
    e.findings.push(id);
    entries.set(key, e);
  };
  const n = facts.name;
  for (const r of results) {
    for (const f of r.findings) {
      if (f.check === 'regulation') {
        put('regulation', `Is ${n} regulated?`, facts.regulation.map((x) => x.note).join(' '), f.id);
      } else if (f.check === 'protection') {
        put('protection', `Is my money protected with ${n}?`, facts.protection.map((x) => x.note).join(' '), f.id);
      } else if (f.check === 'product') {
        const offered = facts.products.filter((p) => p.offered).map((p) => p.name);
        const not = facts.products.filter((p) => !p.offered).map((p) => p.name);
        put('product', `What does ${n} offer?`, `${n} offers ${listOf(offered)}.${not.length ? ` ${n} does not offer ${listOf(not, 'or')}.` : ''}`, f.id);
      } else if (f.check === 'market') {
        // The brand's own notes say it best, and two notes are often the same sentence.
        put('market', `Where is ${n} available?`, [...new Set(facts.markets.map((m) => m.note))].join(' '), f.id);
      } else if (f.check === 'figure') {
        const fig = facts.figures.find((x) => f.plain.toLowerCase().includes(x.label.toLowerCase()));
        if (fig) put(`figure:${fig.label}`, fig.question ?? `What is the ${n} ${lowerFirst(fig.label)}?`, fig.note, f.id);
      } else if (f.kind === 'risky-claim' || f.kind === 'missing-risk') {
        put('risk', `Can I lose money with ${n}?`, facts.riskNote, f.id);
      }
    }
  }
  return [...entries.values()];
}

export function check(facts: BrandFacts, answers: Answer[]): Report {
  counter = 0;
  const results = answers.map((a) => checkAnswer(facts, a));
  const findings = results.flatMap((r) => r.findings);
  const bySeverity: Record<Severity, number> = { high: 0, medium: 0, low: 0 };
  const byKind: Record<Kind, number> = { 'wrong-fact': 0, 'risky-claim': 0, 'missing-risk': 0, 'out-of-date': 0, 'missed-brand': 0 };
  for (const f of findings) {
    bySeverity[f.severity]++;
    byKind[f.kind]++;
  }
  return {
    brand: facts,
    results,
    faq: buildFaq(facts, results),
    totals: {
      answers: results.length,
      findings: findings.length,
      bySeverity,
      byKind,
      mentionedIn: results.filter((r) => r.mentioned).length,
      citedIn: results.filter((r) => r.citesBrand).length,
    },
  };
}
