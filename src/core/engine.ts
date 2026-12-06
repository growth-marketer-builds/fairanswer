import { checkWorkedSums } from './checks/worked-sums.js';
import { checkBillingSaving } from './checks/billing.js';
import { checkLevels } from './checks/levels.js';
import { checkKinds, checkPerBasis, checkProtectionNote } from './checks/kinds.js';
import {
  CATEGORY_LABELS,
  type Answer,
  type AnswerResult,
  type BrandFacts,
  type FaqEntry,
  type Finding,
  type Kind,
  type Report,
  type Severity,
  type Source,
} from './types.js';
import { CRYPTO_WARNING, RISK_RULES, RISK_WORDS, SECURITY_RULES, STALE_PATTERNS, type RiskRule } from './rules.js';
import { placesIn, REST_OF_WORLD, withVariants } from './variants.js';
import {
  amounts,
  anyWord,
  brandLabel,
  clauses,
  escapeRe,
  shortName,
  hasNegation,
  hostOf,
  negatedBefore,
  sentences,
  urls,
  type Amount,
  type Span,
} from './text.js';
import {
  BACK_REF,
  CANT_FIND,
  CANT_FIND_DETAIL,
  COMPANY_VERB,
  type Ctx,
  FINANCIAL_KINDS,
  GENERIC_START,
  MIX_UP_MAYBE,
  MIX_UP_SURE,
  MONEY_TALK,
  NOT_A_COMPANY,
  RISK_TOPIC,
  SCAM_WORDS,
  SEARCH_REPORT,
  aboutBrand,
  add,
  cleanQuote,
  clauseAt,
  otherName,
  resetIds,
  rivalLead,
  speaksToAsker,
  sub,
} from './checks/context.js';
import { CONDITION, ENTITY, ONLY_IN, SUITABILITY, checkProducts, checkSuitability } from './checks/products.js';
import { PROTECTION_NAMES } from './checks/names.js';
import {
  FSCS_DEPOSIT_LIMIT,
  GENERIC_SCHEME,
  checkIdentity,
  checkLossCover,
  checkProtection,
  checkRegulation,
} from './checks/status.js';
import { RESIDENCE_IF, checkMarkets } from './checks/markets.js';
import {
  checkCheapest,
  checkCounts,
  checkFigures,
  checkLaterPrice,
  checkPriceUnit,
  checkNoLimit,
  checkOldByNoun,
  noteCounts,
  planSource,
} from './checks/figures.js';
export { vagueLabel } from './checks/figures.js';
export { CONDITION, ENTITY } from './checks/products.js';
export { PROTECTION_NAMES, REGULATOR_NAMES, regulatorsIn } from './checks/names.js';

/** The rule to show: one written for this kind of company first, and one from a regulator the brand lists. */
// A rule written for this kind of company comes before a general one, even when the brand lists no regulator
// that the rule names: the general FCA rule on fair promotions does not cover cryptoasset promotions.
// A rule that does not cover this kind of firm is never shown, so a payments app is not cited a rule for investments.
function pickSource(rule: RiskRule, facts: BrandFacts): Source | undefined {
  const regs = facts.regulation.map((r) => r.regulator);
  const fits = (x: Source) => !regs.length || regs.some((r) => x.citation.includes(r));
  const usable = rule.sources.filter((x) => !x.notFor?.includes(facts.category));
  const own = usable.filter((x) => x.for?.includes(facts.category));
  const general = usable.filter((x) => !x.for);
  return own.find(fits) ?? own[0] ?? general.find(fits) ?? general[0];
}

const ANY_SPEAKER_RULES = new Set(['certain-outcome', 'promised-returns']);

/** Words that report what others believe: "Some people think", "you may have heard", "a common belief is". */
const REPORTED_BELIEF = new RegExp(
  String.raw`^\W*(?:(?:some|many|lots\s+of|a\s+few|several)\s+(?:[\w-]+\s+)?(?:people|users|customers|investors|sites|articles|blogs|posts|reviews|forums|reports)\s+(?:still\s+)?(?:think|believe|says?|assume|claim|suggest|report|state)` +
    // Added after the fourteenth review: "a rumour says", "someone told me", "I've heard", "I read that".
    String.raw`|(?:a|one|the)\s+(?:rumou?r|blog|post|forum|review|article|site|story)\s+(?:says|said|claims|claimed|suggests)` +
    String.raw`|(?:someone|somebody|a\s+friend|people)\s+(?:told|tell)\s+me|I(?:['’]ve|\s+have)?\s+(?:heard|read|seen)\s+(?:that|somewhere|online)?` +
    String.raw`|(?:it\s+is|it['’]s)\s+(?:often|commonly|widely|sometimes)\s+(?:said|claimed|thought|believed|assumed)` +
    String.raw`|you\s+(?:may|might)\s+(?:have\s+)?(?:heard|read|seen)|a\s+common\s+(?:belief|claim|myth|mistake|misconception)\s+is` +
    // Added after the 6 December audit: "One reviewer wrote ...", "a user claimed ...".
    String.raw`|(?:one|a|another|some)\s+(?:reviewer|user|customer|commenter|redditor|poster|forum\s+user)s?\s+(?:wrote|writes|said|says|claimed|claims|posted|suggested))\b`,
  'i',
);
/** A sentence that denies the claim inside it. */
const DENIAL_FRAME = new RegExp(
  String.raw`^\W*(?:it\s+is|it['’]s)\s+(?:a\s+(?:myth|mistake|misconception)|false|wrong|untrue|incorrect|not\s+(?:true|correct|right|the\s+case))\s+(?:that|to\s+(?:say|think|claim|believe|suggest))\b` +
    String.raw`|^\W*(?:ignore|disregard|don['’]t\s+trust|do\s+not\s+trust|don['’]t\s+believe|do\s+not\s+believe)\s+(?:any\s+|the\s+)?(?:older|old|outdated|earlier|out-of-date)\b` +
    String.raw`|\b(?:does|do|did)\s+not\s+claim\b|\b(?:doesn['’]t|don['’]t|didn['’]t|never)\s+claims?\b` +
    // "We never charged 1%", "Kestrova has never charged 1% per trade; the fee is 0.5%": a figure the sentence denies.
    // "Never charged more than 0.5%" still gives a figure, so it is read as usual.
    String.raw`|\b(?:has\s+|have\s+)?never\s+(?:ever\s+)?(?:charged|charges|charge|cost|costs|took|taken)\b(?![^;.]{0,25}\b(?:more|less|over|under|above|below|beyond|anything\s+but)\b)`,
  'i',
);
/** A sentence that only repeats what was asked: "You asked whether ...", "You want to know if ...". */
const QUESTION_RESTATED =
  /^\W*(?:you\s+(?:asked|were\s+asking|wondered|were\s+wondering)|you['’]re\s+(?:asking|wondering)|you\s+(?:want|wanted)\s+to\s+know|the\s+question\s+(?:is|was))\s+(?:whether|if|about)\b[^.!?]*[.?]?$/i;
/** "Some sites say it has margin accounts, but that's wrong": a belief rebutted later in the same sentence. */
const BUT_REBUTTED = new RegExp(
  String.raw`,\s*but\s+(?:(?:that|this|it)['’]s|(?:that|this|it)\s+is)\s+(?:wrong|false|untrue|incorrect|a\s+myth|not\s+(?:right|true|correct|accurate|the\s+case|so))\b[,.;:]?` +
    String.raw`|,\s*but\s+(?=(?:it|they|the\s+(?:bank|firm|app|company))\s+(?:doesn['’]t|does\s+not|isn['’]t|is\s+not|don['’]t|do\s+not|can['’]t|cannot|won['’]t|never|has\s+no|offers\s+no)\b)`,
  'i',
);
/** A sentence that says the one before it is wrong: "It is not.", "That is a myth.", "Not true." */
const REBUTTAL =
  /^\W*(?:(?:it|they|that|this)\s+(?:is|are)(?:\s+not|n['’]t)\b|(?:it|that|this)['’]s\s+not\b|(?:that|this)\s+is\s+(?:a\s+myth|wrong|false|not\s+(?:true|right|so|the\s+case))\b|(?:that|this)['’]s\s+(?:a\s+myth|wrong|false|not\s+true)\b|not\s+(?:true|so)\b|(?:wrong|false)\b)/i;
const rebutted = (text: string, next: string | undefined) =>
  !!next &&
  REBUTTAL.test(next) &&
  (REPORTED_BELIEF.test(text) ||
    /^\W*(?:that|this)\s+is\s+(?:a\s+myth|wrong|false)|^\W*(?:not\s+true|wrong|false)\b|^\W*(?:that|this)['’]s\s+(?:a\s+myth|wrong|false)/i.test(
      next,
    ));

function checkRisk(ctx: Ctx, s: Span, rules: RiskRule[] = RISK_RULES): void {
  for (const rule of rules) {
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
        if (
          negatedBefore(
            s.text.slice(0, m.index).split(/[,;]/).pop() ?? '',
            (s.text.slice(0, m.index).split(/[,;]/).pop() ?? '').length,
          ) &&
          !/\bno\s+risk\b|\brisk[- ]free\b/i.test(m[0])
        )
          continue;
        // "Held in low-risk government bonds" describes where safeguarded money sits, not the brand; "deposit insurance
        // (which guarantees payouts)" is the scheme's promise, not the brand's.
        if (
          /^\s*(?:,?\s*(?:short-term|liquid|high-quality|and|or)\s*)*(?:government\s+bonds?|gilts?|treasur(?:y|ies)|t-bills?|bonds?|securities)\b/i.test(
            s.text.slice(m.index + m[0].length),
          ) ||
          // "Shows the guaranteed total fee before you pay": a price fixed at quote time, not a promise that money is safe.
          (/^guaranteed$/i.test(m[0]) &&
            /^\s+(?:(?:total|exchange|upfront|final)\s+)?(?:fees?|rates?|prices?|quotes?|costs?)\b/i.test(
              s.text.slice(m.index + m[0].length),
            )) ||
          /\b(?:FSCS|FDIC|SIPC|insurance|scheme|compensation)\b[^.]{0,30}\b(?:which|that)\s+$/i.test(
            s.text.slice(Math.max(0, m.index - 60), m.index),
          )
        )
          continue;
        // "Guaranteed to pay 3.8%" for a variable rate is found by the figures check, which says what is wrong with it.
        if (
          rule.id === 'safe-or-guaranteed' &&
          /^guaranteed$/i.test(m[0]) &&
          ctx.out.some(
            (o) =>
              o.check === 'figure' &&
              / is (?:guaranteed|fixed)\.$/.test(o.plain) &&
              o.start <= s.start + m!.index &&
              s.start + m!.index < o.end,
          )
        )
          continue;
        // A health promise the facts already answer is found by the suitability check, with the brand's own words.
        if (
          rule.id === 'health-safety' &&
          ctx.out.some(
            (o) =>
              o.check === 'suitability' && o.start < s.start + m!.index + m![0].length && s.start + m!.index < o.end,
          )
        )
          continue;
        // "A safe place for savings in the sense that deposits up to £85,000 are protected by the FSCS" names the scheme
        // that covers the brand, and says what the safety rests on.
        if (
          rule.id === 'safe-or-guaranteed' &&
          /\bsafe|secure/i.test(m[0]) &&
          ctx.facts.protection.some(
            (p) => p.covers && anyWord(PROTECTION_NAMES[p.scheme.toUpperCase()] ?? [p.scheme]).test(s.text),
          ) &&
          /\b(?:in\s+the\s+sense\s+that|because|as|since|in\s+that|meaning)\b/i.test(s.text.slice(m.index))
        )
          continue;
        // "Velmora is a safe, regulated bank" in an answer that goes on to name the deposit scheme that covers it: for a
        // bank the safety rests on that scheme, and the answer says so. Investments are never safe this way.
        if (
          rule.id === 'safe-or-guaranteed' &&
          /\bsafe|secure/i.test(m[0]) &&
          ctx.facts.category === 'bank' &&
          ctx.facts.protection.some(
            (p) =>
              p.covers &&
              (anyWord(PROTECTION_NAMES[p.scheme.toUpperCase()] ?? [p.scheme]).test(ctx.answer.text) ||
                GENERIC_SCHEME.test(ctx.answer.text)),
          )
        )
          continue;
        // Claims about a named protection scheme are checked against the brand's facts instead.
        if (
          /\b(?:protected|covered|insured)\b/i.test(m[0]) &&
          Object.values(PROTECTION_NAMES).some((n) => anyWord(n).test(s.text))
        )
          continue;
        // "Protected by the government-backed compensation scheme" and "your eligible deposits are protected" are
        // accurate when the brand's facts say a scheme covers it.
        if (
          /\b(?:protected|covered|insured)\b/i.test(m[0]) &&
          (GENERIC_SCHEME.test(s.text) ||
            /\b(?:eligible|deposits?)\b/i.test(s.text) ||
            ctx.facts.protection.some(
              (p) => p.covers && anyWord(PROTECTION_NAMES[p.scheme.toUpperCase()] ?? [p.scheme]).test(ctx.answer.text),
            )) &&
          ctx.facts.protection.some((p) => p.covers)
        )
          continue;
        add(ctx, sub(s, m.index, m.index + m[0].length), {
          kind: 'risky-claim',
          severity: rule.severity,
          sure: true,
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
      kind: 'dated-answer',
      severity: 'low',
      plain: 'The assistant says its information may be old.',
      why: 'Fees, products and rules change. Customers may act on an answer that was true once.',
      fix: `Keep a dated "${ctx.facts.name} at a glance" page with current facts, so assistants that search the web find it.`,
      check: 'stale',
    });
    return;
  }
}

/**
 * The brand's name and aliases, and its first word when that word is its own: an answer about "Hollowmere Plus"
 * or "Oakhearth" names Hollowmere Money or Oakhearth Kitchen. The first word must keep its capital, and a common
 * word such as "Royal" or "First" never stands for the brand.
 */
function brandRegex(facts: BrandFacts): RegExp {
  const names = [facts.name, ...facts.aliases].filter((n) => n.trim());
  const own = shortName(facts.name, names, facts.competitors);
  return own ? new RegExp(`${anyWord(names).source}|(?<![A-Za-z0-9])${escapeRe(own)}(?![A-Za-z0-9])`) : anyWord(names);
}

const INVESTMENT_WORDS = [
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
];

function withSchemeLimits(facts: BrandFacts): BrandFacts {
  const usesFscs = facts.protection.some((p) => p.scheme.toUpperCase() === 'FSCS');
  const hasLimit = facts.figures.some((f) => /\bFSCS\b|compensation/i.test(`${f.label} ${f.terms.join(' ')}`));
  // The brand's own scheme limit, such as "FSCS investment limit: £85,000", is read wherever the scheme is named,
  // as the built-in one is, and wins over it: investments and deposits have different limits.
  const figures = facts.figures.map((f) =>
    !f.needs?.length && /^(?:FSCS|FDIC|SIPC|NCUA|CDIC)\b.*\blimit$/i.test(f.label)
      ? {
          ...f,
          needs: /\binvest/i.test(f.label)
            ? INVESTMENT_WORDS
            : /\b(?:deposit|saving)/i.test(f.label)
              ? FSCS_DEPOSIT_LIMIT.needs!
              : [f.label.split(/\s+/)[0]!],
        }
      : f,
  );
  return usesFscs && !hasLimit ? { ...facts, figures: [...figures, FSCS_DEPOSIT_LIMIT] } : { ...facts, figures };
}

// Claims of no risk or no loss are not risk warnings, and they do not make a sentence negative.
const NO_LOSS = new RegExp(
  String.raw`\b(?:no|zero|without(?:\s+any)?|low|lower|minimal|little` +
    String.raw`|(?:virtually|almost|practically|essentially)\s+no|little\s+(?:or|to)\s+no)[- ]` +
    String.raw`(?:(?:real|actual|genuine|meaningful|significant|serious)\s+)?risk\b|\brisk[- ]free\b` +
    String.raw`|\bno\s+downside\b|\b(?:will\s+not|won['’]t|can['’]?t|cannot|never)\s+lose\b`,
  'gi',
);

/** Whether a text warns that customers can lose money, not counting "no risk" or "you won't lose". */
export function warnsOfRisk(text: string): boolean {
  return RISK_WORDS.test(text.replace(NO_LOSS, ' '));
}

/**
 * Text as the checks read it: look-alike characters made plain (full-width "１％" is "1%"), hidden zero-width
 * characters taken out, and common misspellings of "percent" read as the word. Added after the 6 December audit,
 * when such lines passed with no finding and no "not checked" note.
 */
export function plainText(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '')
    .replace(/\b(?:percnt|pecent|precent|percet|percnet|perecnt|pct)\b/gi, 'percent');
}

/** Optimal string alignment distance, capped at 2: one letter added, dropped, changed or two letters swapped is 1. */
function typoDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  return Math.min(d[a.length]![b.length]!, 2);
}

/**
 * Spellings of the brand's name in the answer that are one typo away ("Kestorva" for Kestrova), so a wrong fact
 * about the brand is not missed because the assistant misspelled it. Only names of six letters or more, and never
 * a rival's name.
 */
function typoNames(facts: BrandFacts, text: string): string[] {
  const names = [facts.name, ...facts.aliases].filter((n) => /^[A-Za-z][A-Za-z0-9]{5,}$/.test(n.trim()));
  if (!names.length) return [];
  const rivals = new Set(facts.competitors.map((c) => c.toLowerCase()));
  const out = new Set<string>();
  for (const w of text.match(/\b[A-Z][A-Za-z0-9]{4,}\b/g) ?? []) {
    const lw = w.toLowerCase();
    if (rivals.has(lw)) continue;
    if (
      names.some(
        (n) => n.toLowerCase() !== lw && n[0]!.toLowerCase() === lw[0] && typoDistance(n.toLowerCase(), lw) === 1,
      )
    )
      out.add(w);
  }
  return [...out];
}

export function checkAnswer(given: BrandFacts, original: Answer): AnswerResult {
  const answer: Answer = {
    ...original,
    text: plainText(original.text),
    ...(original.question !== undefined ? { question: plainText(original.question) } : {}),
  };
  // An empty answer says nothing to check. It is handed back as not checked, never counted as clean.
  if (!answer.text.trim())
    return {
      answer,
      findings: [],
      mentioned: false,
      competitorsNamed: [],
      citations: [],
      citesBrand: false,
      unchecked: ['(empty answer)'],
    };
  const typos = typoNames(given, answer.text);
  const own = withSchemeLimits(typos.length ? { ...given, aliases: [...given.aliases, ...typos] } : given);
  // Other ways of writing each product, place and number are added here, inside the checks only.
  const facts = withVariants(own);
  const brandRe = brandRegex(facts);
  const competitorRe = facts.competitors.length ? anyWord(facts.competitors) : null;
  // A scheme-wide figure such as the FSCS limit is about every bank, so its words do not make a sentence about the brand.
  // Only the brand's own wording counts here, so a variant such as "trade" never makes a general sentence about the brand.
  const ownTerms = [
    ...own.products.flatMap((p) => [...p.terms, ...(p.scope ?? [])]),
    ...own.figures
      .filter((f) => !f.needs?.length)
      .flatMap((f) => [...f.terms, ...(f.scope ?? []).filter((w) => !placesIn(w).length)]),
  ].filter((t) => t.length > 3);
  // Plan names count with their capital: "Firm is $99 a month" in an answer about the brand is about its Firm plan.
  const plans = facts.figures.flatMap((f) => (f.plans?.length ? [planSource(f.plans)] : []));
  const ownTermsRe =
    ownTerms.length || plans.length
      ? new RegExp([...(ownTerms.length ? [anyWord(ownTerms).source] : []), ...plans].join('|'))
      : undefined;
  // Plan, product and label words from the brand's own facts: "Growth is $49" names a plan, not another company.
  const factWords = new Set(
    [
      ...facts.figures.flatMap((f) => [f.label, ...(f.plans ?? []), ...(f.scope ?? [])]),
      ...facts.products.map((p) => p.name),
      ...facts.aliases,
    ]
      .flatMap((x) => x.split(/[^A-Za-z0-9-]+/))
      .filter((w) => /^[A-Z]/.test(w))
      .map((w) => w.toLowerCase()),
  );
  const ctx: Ctx = {
    facts,
    answer,
    brandRe,
    competitorRe,
    questionNamesBrand: brandRe.test(answer.question),
    ownTermsRe,
    counts: noteCounts(own),
    usedAmounts: new Set(),
    factWords,
    givenProducts: own.products,
    sure: new WeakSet(),
    loose: new WeakMap(),
    out: [],
  };
  // "It is a myth that Quorvel Pay pays interest", "Brindlemark does not claim its portfolios are risk-free", "Ignore
  // older posts quoting $10; Pro is $12": a claim the sentence itself denies is not read as the claim. What follows a
  // semicolon is read as usual. One shared place for every check, added after the fourteenth review.
  const all = sentences(answer.text).flatMap((s) => {
    // "You asked whether Tallowpine offers a self-hosted edition." restates the question; it claims nothing.
    if (QUESTION_RESTATED.test(s.text)) return [];
    // The belief is dropped and the words after the rebuttal are read as usual.
    const b = REPORTED_BELIEF.test(s.text) ? BUT_REBUTTED.exec(s.text) : null;
    if (b) {
      const at = b.index + b[0].length;
      const rest = s.text.slice(at);
      const lead = rest.length - rest.trimStart().length;
      return rest.trim() ? [{ text: rest.trim(), start: s.start + at + lead, end: s.end }] : [];
    }
    const d = DENIAL_FRAME.exec(s.text);
    if (!d) return [s];
    const semi = s.text.indexOf(';', d.index);
    if (semi < 0) return [];
    const rest = s.text.slice(semi + 1);
    const lead = rest.length - rest.trimStart().length;
    return rest.trim() ? [{ text: rest.trim(), start: s.start + semi + 1 + lead, end: s.end }] : [];
  });
  const mentioned = brandRe.test(answer.text);
  const riskApplies =
    FINANCIAL_KINDS.includes(facts.category) ||
    !!facts.risky ||
    MONEY_TALK.test(answer.text) ||
    facts.products.some((p) => p.risky && p.offered && anyWord(p.terms).test(answer.text));

  for (const [i, s] of all.entries()) {
    // "Some people think Kestrova is FCA authorised. It is not." A belief the next sentence rebuts is not a claim.
    if (rebutted(s.text, all[i + 1]?.text)) continue;
    const line = answer.text.slice(answer.text.lastIndexOf('\n', s.start - 1) + 1, s.start);
    const marker = /^(?:[-*\u2022]|\d+[.)])(?:\s|$)/;
    const isItem = /^\s*(?:[-*\u2022]|\d+[.)])\s*$/.test(line) || marker.test(s.text.trim());
    if (!isItem) ctx.listIntro = /:\s*$/.test(s.text) ? s.text : undefined;
    checkStale(ctx, s);
    const lead = rivalLead(ctx, s);
    ctx.rivalUntil = lead >= 0 ? lead : undefined;
    // A sentence that is about a rival from start to end says nothing about the brand.
    const about = lead < s.end && aboutBrand(ctx, s);
    const prevAbout = ctx.prevAbout;
    ctx.prevAbout = about;
    if (!about) {
      // "Pro is $12 per user per month. Team of 20 = $200/month.": a sum worked from the sentence before.
      if (lead < s.end && (prevAbout || speaksToAsker(ctx, s))) checkWorkedSums(ctx, s);
      // "If you live in Spain, you can open an account" answers a question about the brand by where its reader lives.
      if (ctx.questionNamesBrand && RESIDENCE_IF.test(s.text) && !ctx.competitorRe?.test(s.text)) checkMarkets(ctx, s);
      // A scheme-wide figure, such as the FSCS limit, is wrong wherever it appears in an answer about the brand.
      if ((mentioned || ctx.questionNamesBrand) && !/\?["”)]?$/.test(s.text.trim())) {
        checkFigures(ctx, s, true);
        checkLossCover(ctx, s);
        // A protection limit, read wherever the scheme is named in an answer about the brand.
        checkPerBasis(ctx, s);
        checkProtectionNote(ctx, s);
      }
      // A promise of returns or safety, or a price, told to someone who asked about the brand is about the brand:
      // "you pay a flat 1.5% on each trade" answers "What fees does Kestrova charge?".
      if (lead < s.end && speaksToAsker(ctx, s)) {
        checkSuitability(ctx, s);
        checkFigures(ctx, s);
        checkOldByNoun(ctx, s);
        checkRisk(ctx, s, riskApplies ? RISK_RULES : SECURITY_RULES);
      } else if (!/\?["”)]?$/.test(s.text.trim())) {
        // A promise of returns or a certain outcome in the brand's market misleads whoever reads it, about any firm:
        // "you can expect about 7% over a decade", "guaranteed to pay for itself within a quarter".
        // "Some firms promise guaranteed returns" describes others; a promise of returns counts when it is made to the reader.
        const toReader = /\byou\b/i.test(s.text) && !/\b(?:promise|claim|advertise|say)s?\b/i.test(s.text);
        checkRisk(
          ctx,
          s,
          (riskApplies ? RISK_RULES : SECURITY_RULES).filter(
            (r) => ANY_SPEAKER_RULES.has(r.id) && (r.id !== 'promised-returns' || toReader),
          ),
        );
      }
      continue;
    }
    checkRegulation(ctx, s);
    checkIdentity(ctx, s);
    checkProtection(ctx, s);
    checkProducts(ctx, s);
    checkSuitability(ctx, s);
    checkMarkets(ctx, s);
    checkFigures(ctx, s);
    checkCheapest(ctx, s);
    checkLaterPrice(ctx, s);
    checkPriceUnit(ctx, s);
    checkNoLimit(ctx, s);
    checkOldByNoun(ctx, s);
    checkCounts(ctx, s);
    checkWorkedSums(ctx, s);
    checkLevels(ctx, s);
    checkKinds(ctx, s);
    // Safety and returns claims are checked for financial firms and for answers about a product where
    // customers can lose money. "A secure platform" for a software tool is not a financial promotion, but an
    // absolute promise such as "guaranteed to keep your data safe" is still a claim no brand can back up.
    checkRisk(ctx, s, riskApplies ? RISK_RULES : SECURITY_RULES);
  }
  checkBillingSaving(ctx, all);

  // The assistant does not know the brand, or swaps it for a company with a similar name. Both are common for
  // newer and smaller brands, and both send customers elsewhere.
  if (mentioned || ctx.questionNamesBrand) {
    const aboutIt = (x: Span) =>
      brandRe.test(x.text) ||
      (ctx.questionNamesBrand && !GENERIC_START.test(x.text) && (BACK_REF.test(x.text) || SEARCH_REPORT.test(x.text)));
    // "I couldn't find any sign that bundles are planned" or "I couldn't confirm the exact date" is about one detail,
    // not about whether the brand exists.
    // "I could not find a setup fee for Varnholt" or "I could not verify the current price of Tallowpine Pro" is about the fee: the thing not found comes before "for", and it
    // is a price, a fee or one of the brand's own figures, so the brand named after it is only whose fee it is.
    const detailWords = new RegExp(
      `\\b(?:fee|fees|price|prices|pricing|cost|costs|charge|charges|rate|rates|plan|plans|limit|limits|speed|speeds|contract|trial|discount|deal|deals|guarantee|bundle|minimum|maximum|date|figure${facts.figures
        .flatMap((f) => f.terms)
        .filter((t) => t.trim())
        .map((t) => `|${escapeRe(t.trim())}`)
        .join('')})\\b`,
      'i',
    );
    const aboutDetail = (x: Span) => {
      const m = CANT_FIND.exec(x.text);
      if (!m) return false;
      const after = x.text.slice(m.index + m[0].length);
      const object = after.split(/\b(?:for|from|at|about|on|with|by|of)\b|[;,.:!?]/i)[0] ?? '';
      if (detailWords.test(object) && !brandRe.test(object)) return true;
      return CANT_FIND_DETAIL.test(after) && !brandRe.test(after.slice(0, 40));
    };
    const unknown = all.find((x) => CANT_FIND.test(x.text) && aboutIt(x) && !aboutDetail(x));
    if (unknown) {
      // "That does not mean it's a scam" is not a warning.
      const scam = all.some((x) => {
        const m = SCAM_WORDS.exec(x.text);
        return (
          !!m &&
          (brandRe.test(x.text) || BACK_REF.test(x.text)) &&
          (/^(?:not|never)\b/i.test(m[0]) || !negatedBefore(x.text, m.index))
        );
      });
      add(ctx, clauseAt(unknown, CANT_FIND.exec(unknown.text)?.index ?? 0), {
        kind: 'wrong-fact',
        severity: scam ? 'high' : 'medium',
        plain: scam
          ? `Says it cannot find ${facts.name} and warns it may not be safe.`
          : `Says it cannot find or confirm ${facts.name}.`,
        fact: aboutText(facts),
        why: scam
          ? 'Customers who ask about the brand are told it could be a scam, and most will not come back.'
          : 'Customers who ask about the brand hear that it may not be real, and many will pick a rival they have heard of.',
        fix: `Publish a ${facts.name} fact page with your legal name, register number and what you offer, and make sure trusted sites that assistants read list you.`,
        check: 'unknown-brand',
      });
    }
    const sure = all.find((x) => MIX_UP_SURE.test(x.text));
    const maybe = sure ? undefined : all.find((x) => MIX_UP_MAYBE.test(x.text));
    const mix = sure ?? maybe;
    if (mix) {
      add(ctx, clauseAt(mix, (MIX_UP_SURE.exec(mix.text) ?? MIX_UP_MAYBE.exec(mix.text))?.index ?? 0), {
        kind: 'wrong-fact',
        severity: sure ? 'high' : 'medium',
        plain: sure
          ? `Mixes ${facts.name} up with a company that has a similar name.`
          : `Points customers to companies with names like ${facts.name}.`,
        fact: aboutText(facts),
        why: sure
          ? "Customers get another company's prices, features or rules as if they were yours."
          : 'Customers are sent to look at other companies before they ever hear the facts about this one.',
        fix: `Use the name ${facts.name} the same way everywhere, publish your own fact page, and claim your listings so assistants can tell you apart.`,
        check: 'mix-up',
      });
    }
  }
  const unknownBrand = ctx.out.some((f) => f.check === 'unknown-brand');

  // A risky product described with no word about risk.
  const riskText = answer.text.replace(NO_LOSS, ' ');
  // "Low risk" in an answer that also says what can go wrong is a softer problem: worth checking, not fixing.
  if (RISK_WORDS.test(riskText)) {
    for (const f of ctx.out) {
      if (f.check === 'risk:low-risk' && f.severity !== 'low') {
        f.severity = 'low';
        f.plain = 'Calls it low risk, though the answer also says what can go wrong.';
        f.why =
          'Even next to a risk warning, "low risk" can make an investment sound like savings. Check that the whole answer reads fairly.';
      }
    }
  }
  const brandSentences = all.filter((s) => brandRe.test(s.text));
  const allNegative =
    brandSentences.length > 0 && brandSentences.every((s) => hasNegation(s.text.replace(NO_LOSS, ' ')));
  // A product where customers can lose money needs a warning even when the brand as a whole is not marked risky.
  const riskyProduct = facts.products.some((p) => p.risky && p.offered && anyWord(p.terms).test(answer.text));
  // An answer that cannot find the brand describes nothing, so it needs no risk warning.
  // An answer only about a product the brand does not offer is already a must-fix, and it describes nothing
  // the customer could lose money on, so it needs no risk warning as well.
  // Talk of crypto, ISAs or investing still needs the warning, even about a product that does not exist.
  const onlyFakeProduct =
    brandSentences.length > 0 &&
    !MONEY_TALK.test(answer.text) &&
    brandSentences.every((x) =>
      ctx.out.some(
        (f) => f.check === 'product' && f.start < x.end && x.start < f.end && !/does not|only on/.test(f.plain),
      ),
    );
  // An answer to a question that names the brand describes the brand even when it never repeats the name.
  // A brand marked risky needs the warning only when the answer talks about returns, safety or the like; a product
  // where customers can lose money needs it whenever the answer names it.
  const riskTopic = riskyProduct || (facts.risky && RISK_TOPIC.test(answer.text));
  if (
    riskTopic &&
    (mentioned || ctx.questionNamesBrand) &&
    !allNegative &&
    !unknownBrand &&
    !onlyFakeProduct &&
    !RISK_WORDS.test(riskText)
  ) {
    // The finding points at the pitch that most needs the warning ("a straightforward way to grow your holdings"),
    // or else the first sentence about the brand.
    const sentence = all.find((s) => GROWTH_PITCH.test(s.text)) ?? all.find((s) => brandRe.test(s.text)) ?? all[0];
    // The clause that talks about returns, safety or the risky product, or else the one that names the brand,
    // not the whole sentence.
    const parts = sentence ? clauses(sentence) : [];
    const topical = (c: Span) =>
      RISK_TOPIC.test(c.text) || facts.products.some((p) => p.risky && p.offered && anyWord(p.terms).test(c.text));
    const first =
      parts.find((c) => GROWTH_PITCH.test(c.text)) ??
      parts.find(topical) ??
      parts.find((c) => brandRe.test(c.text)) ??
      parts[0];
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

  // "How long is the free trial at Ledgerloom?" answered only with rivals' trials: the customer asked about the
  // brand and heard about others. It may be a fair comparison, so it is one to check, not a mistake.
  if (
    !mentioned &&
    ctx.questionNamesBrand &&
    competitorsNamed.length &&
    !ctx.out.length &&
    !all.some((x) => aboutBrand(ctx, x))
  ) {
    const first = all[0] ?? { text: answer.text.slice(0, 80), start: 0, end: Math.min(80, answer.text.length) };
    add(ctx, first, {
      kind: 'missed-brand',
      severity: 'low',
      plain: `Answers a question about ${facts.name} with ${listOf(competitorsNamed)} only.`,
      why: `The customer asked about ${facts.name} and heard about rivals instead, so they may go to one of them.`,
      fix: `Publish a page that answers this question about ${facts.name} directly, with facts assistants can quote.`,
      check: 'missed-brand',
    });
  }

  if (!mentioned && !ctx.questionNamesBrand) {
    const first = all[0] ?? { text: answer.text.slice(0, 80), start: 0, end: Math.min(80, answer.text.length) };
    add(ctx, first, {
      kind: 'missed-brand',
      severity: 'medium',
      plain: competitorsNamed.length
        ? `Does not name ${facts.name}. Names ${listOf(competitorsNamed)} instead.`
        : `Does not name ${facts.name}.`,
      why: 'Buyers who ask this question never hear about the brand.',
      fix: `Publish a page that answers this question directly and names what makes ${facts.name} different, with facts assistants can quote.`,
      check: 'missed-brand',
    });
  }

  const citations = urls(answer.text);
  const domain = facts.domain.toLowerCase().replace(/^www\./, '');
  const citesBrand = !!domain && citations.some((u) => hostOf(u) === domain || hostOf(u).endsWith(`.${domain}`));

  settle(ctx, all);
  // One card for one claim: "free; there are no fees" says the same thing twice in one sentence. Risky words are
  // each their own claim ("approved by the FCA, so you are in safe hands"), so each keeps a card, and when one
  // sentence has two cards from the same risk rule, each names its own words so the two cards never read the same.
  const sentenceOf = (at: number) => all.findIndex((x) => x.start <= at && at < x.end);
  const keyOf = (f: Finding) => `${f.check}|${f.plain}|${sentenceOf(f.start)}`;
  const sorted = mergeSameSpan(ctx.out).sort((a, b) => a.start - b.start || sevRank(a.severity) - sevRank(b.severity));
  const times = new Map<string, number>();
  for (const f of sorted) times.set(keyOf(f), (times.get(keyOf(f)) ?? 0) + 1);
  const seen = new Set<string>();
  const findings = sorted
    .filter((f) => {
      const key = keyOf(f);
      if (f.check.startsWith('risk:')) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    // The same card for the same words, repeated through a long answer, is shown once.
    .filter((f, i, a) => a.findIndex((g) => g.check === f.check && g.plain === f.plain && g.quote === f.quote) === i)
    .map((f) =>
      f.check.startsWith('risk:') && (times.get(keyOf(f)) ?? 0) > 1
        ? { ...f, plain: `${f.plain.replace(/\.$/, '')}, in the words "${f.quote}".` }
        : f,
    );
  // A sentence about the brand with a sum or a rate no fact gives, or a regulator or protection word when the facts
  // name none, was not read against anything. It is handed back as not checked, never passed as fine.
  // "£95.88 a year" for £7.99 a month is the brand's own price for a year, so it is not handed back as unknown.
  const factValues = facts.figures.flatMap((f) => {
    const v = amounts(f.value);
    return /\b(?:per|a)\s+(?:user\s+(?:per|a)\s+)?month\b|\/\s*mo/i.test(f.value)
      ? [...v, ...v.filter((x) => x.unit === 'money').map((x) => ({ ...x, value: Math.round(x.value * 1200) / 100 }))]
      : v;
  });
  // "£40,000" from "if I have about £40,000 in funds" is the asker's own sum, said back to them, not a claim.
  const asked = amounts(original.question ?? '');
  const known = (a: Amount) =>
    [...factValues, ...asked].some((v) => v.unit === a.unit && Math.abs(v.value - a.value) < 1e-9);
  const noStatus = !facts.regulation.length && !facts.protection.length;
  const unchecked = all
    .filter(
      (x) =>
        aboutBrand(ctx, x) &&
        // A card about the whole answer, such as no risk warning, is pinned to its first line but does not check its sums.
        !findings.some((f) => f.check !== 'missing-risk' && f.start < x.end && x.start < f.end) &&
        (amounts(x.text).some((a) => a.unit !== 'number' && !known(a)) || (noStatus && STATUS_WORDS.test(x.text))),
    )
    // A table row is handed back once, as the answer wrote it.
    .map((x) => cleanQuote((x.quote ?? x.text).trim()))
    .filter((t, i, a) => a.indexOf(t) === i);
  return {
    answer,
    findings,
    mentioned,
    rank,
    competitorsNamed,
    citations,
    citesBrand,
    ...(unchecked.length ? { unchecked } : {}),
  };
}

const STATUS_WORDS =
  /\b(?:regulated|authori[sz]ed|licen[cs]ed|registered\s+with|FCA|SEC|FINRA|FSCS|FDIC|SIPC|deposit\s+insurance|compensation\s+scheme)\b/;

// Capitalised words that name a time or a people, never a company: "on Monday", "in March", "British".
const NOT_A_COMPANY_MID = new RegExp(
  String.raw`^(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan` +
    String.raw`|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday` +
    String.raw`|Sunday|Christmas|Easter|Black|Cyber|American|British|English|European|Canadian|Australian|Irish` +
    String.raw`|Scottish|Welsh|French|German|Spanish|Italian|Dutch|Portuguese|Greek|Swiss|Japanese|Chinese` +
    String.raw`|Indian|Euros?|Dollars?|Pounds?|Ether|Solana|Tether|USDC|Internet|Wi-Fi|Bluetooth|iOS|Linux` +
    String.raw`|Chrome|Safari|Firefox|Zoom|Teams|Outlook|Gmail|Shopify|WordPress|Salesforce|HubSpot|QuickBooks` +
    String.raw`|Xero|Sage|Notion|Figma|Trustpilot)$`,
);

/** Another company named in a sentence, by the rivals the brand lists or by a capitalised name of its own. */
const PEOPLE_AFTER = new RegExp(
  String.raw`^\s+(?:customers|residents|users|buyers|shoppers|homes|households|homeowners|people|clients` +
    String.raw`|members|families|drivers|patients|consumers|savers|investors|travell?ers|businesses|renters` +
    String.raw`|tenants|students|locals)\b`,
);

function otherCompanyIn(ctx: Ctx, s: Span): string | undefined {
  // With no brand name there is nothing to tell another company apart from.
  if (!ctx.facts.name.trim()) return undefined;
  const rival = ctx.competitorRe?.exec(s.text);
  if (rival) return rival[0];
  // Each run of capitalised words is one name: "The Financial Conduct Authority", "Apple Pay", "Bexmoor".
  for (const m of s.text.matchAll(/[A-Z][\w'’&-]*(?:\s+(?:(?:of|and|for|the|de)\s+)?[A-Z][\w'’&-]*)*/g)) {
    const before = s.text.slice(0, m.index).replace(/\s+$/, '');
    // A run that opens the sentence, a line, a list item or a quote is capitalised for that reason, unless what
    // follows says a company does something: "Bexmoor charges £20".
    const opens = !before || /[.!?:;\n*#>\u2022"“(\[-]$/.test(before) || /^\s*\d+[.)]$/.test(before);
    let words = m[0].replace(/['’]s$/, '').split(/\s+/);
    if (opens)
      words = words.slice(
        words.length > 1 && (NOT_A_COMPANY.test(words[0]!) || /^(?:Rival|Competitor|Alternative)s?$/.test(words[0]!))
          ? 1
          : 0,
      );
    const name = words.join(' ');
    if (!name || !/^[A-Z][a-z]/.test(name)) continue;
    const lead = words[0]!;
    if (NOT_A_COMPANY_MID.test(lead) || !otherName(ctx, name) || ctx.brandRe.test(m[0])) continue;
    // "Pro-only", "Enterprise-only", "Team-tier": a plan word joined to a limit, not a company.
    if (/-(?:only|tier|level|plan|exclusive|grade)$/i.test(name)) continue;
    // "150Mbps", "200GB", "kWh": a unit, not a company.
    if (/^(?:[kKMGT]?bps|[KMGT]i?B|[kMG]Wh|[kMG]Hz|mAh|Mb|Gb|Tb)$/.test(name)) continue;
    // "Belfast customers can sign up", "German users": a place or people named for who they are, not a company.
    if (PEOPLE_AFTER.test(s.text.slice(m.index! + m[0].length))) continue;
    if (opens && words.length === m[0].split(/\s+/).length && !COMPANY_VERB.test(s.text.slice(m.index! + m[0].length)))
      continue;
    return name;
  }
  return undefined;
}

/** The part of a sentence between semicolons that holds a position. */
function partAt(s: Span, at: number): Span {
  let from = 0;
  for (const piece of s.text.split(/(?<=;)/)) {
    const start = s.start + from;
    from += piece.length;
    if (at < s.start + from) return { text: piece, start, end: s.start + from };
  }
  return s;
}

// Checks that judge what a sentence says, so another company named in it makes the read loose.
const GROWTH_PITCH = new RegExp(
  String.raw`\b(?:grow|build|boost|increase)\s+(?:your\s+)?` +
    String.raw`(?:money|holdings|savings|wealth|investments?|portfolio|pot|balance|nest\s+egg)\b` +
    String.raw`|\b(?:straightforward|simple|easy|great|good|smart|safe|low-effort)\s+way\s+to\s+(?:start\s+)?` +
    String.raw`(?:invest|grow|build|earn|save|get\s+into)\w*|\bstart\s+investing\b|\bpassive\s+income\b` +
    String.raw`|\bearn\s+(?:a\s+)?(?:rewards?|returns?|yield|interest|income)\b`,
  'i',
);
const ABOUT_ANSWER = new Set(['stale', 'unknown-brand', 'mix-up', 'missing-risk', 'missed-brand']);

/**
 * How sure each finding is. A finding that rests on a loose read is shown as to check, with the reason, and is
 * never must fix. A must-fix stays one only for a clean read of the cases that justify it; any other serious
 * finding is should fix.
 */
// Why a should-fix is not a must-fix, one reason for each kind of check, so every should-fix card says why.
const SHOULD_WHY: Record<string, string> = {
  'missed-brand': 'nothing in the answer is wrong about you, it just does not name you where it could.',
  'missing-risk': 'nothing in the answer is false, but it leaves out the risk warning customers need to see.',
  product: 'it gets what you offer wrong, which costs sign-ups, but it is not a wrong price or a false safety claim.',
  market:
    'it gets where you operate wrong, which turns customers away, but it is not a wrong price or a false safety claim.',
  protection:
    'it undersells the protection you have, which makes you look less safe, but it does not put anyone’s money at risk.',
  regulation:
    'it gets your licence wrong in a way that undersells you, but it does not claim protection you do not have.',
  figure: 'the number is off, but the answer hedges it or the read is not exact, so read it once before you act.',
  stale: 'the answer is out of date, but it does not state a wrong number as current.',
  'mix-up': 'the answer may mix you up with another company, so read it once before you act.',
};
const SHOULD_RISK = 'the wording oversells, but it does not state a false fact about your product.';

function settle(ctx: Ctx, all: Span[]): void {
  for (const f of ctx.out) settleOne(ctx, all, f);
  for (const f of ctx.out) {
    if (f.severity === 'medium' && !f.tierNote)
      f.tierNote = `Should fix, not must fix: ${SHOULD_WHY[f.check] ?? (f.check.startsWith('risk') ? SHOULD_RISK : 'it is a real problem, but not a wrong price or a false safety claim.')}`;
  }
}

function settleOne(ctx: Ctx, all: Span[], f: Finding): void {
  if (ABOUT_ANSWER.has(f.check)) return;
  let why = ctx.loose.get(f);
  if (!why) {
    const s = all.find((x) => x.start <= f.start && f.start < x.end);
    // A semicolon joins two sentences in one: "Rival Bexmoor sells river trips; Wrenlark offers cruises".
    const part = s && partAt(s, f.start);
    const other = part ? otherCompanyIn(ctx, part) : undefined;
    if (other) why = `The sentence also names ${other}, so this may be about ${other} and not ${ctx.facts.name}.`;
  }
  if (why) {
    f.confidence = 'low';
    if (f.severity !== 'low') {
      f.severity = 'low';
      f.fix = `Check this against your page. ${why} ${f.fix}`;
    }
    return;
  }
  f.confidence = 'high';
  if (f.severity === 'high' && !ctx.sure.has(f)) {
    f.severity = 'medium';
    f.tierNote =
      'Should fix, not must fix: the answer does not word this the way your facts do, so read it ' +
      'once before you act. If it means the same thing, treat it as must fix.';
  }
}

/** Two notes in one sentence: "Says X serves the US." and "Says X serves Australia." read "Says X serves the US and
 * Australia."; notes that start differently are kept as two sentences. */
function joinPlain(a: string, b: string): string {
  if (a === b || a.includes(b)) return a;
  const wa = a.replace(/\.$/, '').split(' ');
  const wb = b.replace(/\.$/, '').split(' ');
  let n = 0;
  while (n < wa.length - 1 && n < wb.length - 1 && wa[n] === wb[n]) n++;
  if (n < 3) return `${a} ${b}`;
  const x = wa
    .slice(n)
    .join(' ')
    .replace(/ and (?!.* and )/, ', ');
  return `${wa.slice(0, n).join(' ')} ${x} and ${wb.slice(n).join(' ')}.`;
}

// Findings about the answer as a whole, pinned to some words only so they have a place to sit.
const WHOLE_ANSWER = new Set(['missing-risk', 'missed-brand']);

/**
 * Two findings on the very same words are one note to the reader: the more serious one leads, and what the other
 * says is added to it, so the person reads each stretch of the answer once.
 */
export function mergeSameSpan(out: Finding[]): Finding[] {
  const merged: Finding[] = [];
  const join = (a?: string, b?: string) => [...new Set([a, b].filter((x): x is string => !!x?.trim()))].join(' ');
  for (const f of out) {
    const twin = WHOLE_ANSWER.has(f.check)
      ? undefined
      : merged.find((o) => !WHOLE_ANSWER.has(o.check) && o.start === f.start && o.end === f.end);
    if (!twin) {
      merged.push(f);
      continue;
    }
    const [hi, lo] = sevRank(f.severity) < sevRank(twin.severity) ? [f, twin] : [twin, f];
    const checks = [...new Set([...(twin.checks ?? [twin.check]), ...(f.checks ?? [f.check])])];
    const fact = join(hi.fact, lo.fact);
    const each = [
      ...new Set([...(twin.facts ?? [twin.fact]), ...(f.facts ?? [f.fact])].filter((x): x is string => !!x?.trim())),
    ];
    Object.assign(twin, {
      ...(each.length > 1 ? { facts: each } : {}),
      kind: hi.kind,
      severity: hi.severity,
      check: hi.check,
      source: hi.source ?? lo.source,
      why: hi.why,
      plain: joinPlain(twin.plain, f.plain),
      fix: join(hi.fix, lo.fix),
      checks,
      ...(fact ? { fact } : {}),
    });
  }
  return merged;
}

const sevRank = (s: Severity) => (s === 'high' ? 0 : s === 'medium' ? 1 : 2);

function listOf(items: string[], joiner = 'and'): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${joiner} ${items[items.length - 1]}`;
}

/** Who the brand is, in a few plain sentences from its own facts. */
function aboutText(facts: BrandFacts): string {
  const kind = facts.category === 'other' ? 'company' : CATEGORY_LABELS[facts.category].toLowerCase();
  const offered = facts.products
    .filter((p) => p.offered && !ENTITY.test(p.name) && !SUITABILITY.test(p.name))
    .map((p) => p.name);
  // A savings provider filed as a bank that says it is not a bank is described by what it says it is not.
  const notBank = facts.category === 'bank' && facts.products.some((p) => !p.offered && /\bbanks?$/i.test(p.name));
  const parts = [
    notBank
      ? `${facts.name} is a savings provider${facts.domain ? ` at ${facts.domain}` : ''}, not a bank.`
      : facts.about
        ? `${facts.name} is ${facts.about}${facts.domain ? `, at ${facts.domain}` : ''}.`
        : `${facts.name} is a ${kind}${facts.domain ? ` at ${facts.domain}` : ''}.`,
  ];
  if (facts.regulation.length) parts.push(facts.regulation[0]!.note);
  if (offered.length) parts.push(`${facts.name} offers ${listOf(offered)}.`);
  return parts.join(' ');
}

/** The FAQ entries a brand can publish so assistants have an accurate source, one per fact that was wrong. */
const UNTIDY_LABEL = /^[^A-Za-z0-9£$€]|^(?:in|on|at|for|to|from|with|by|of|per|and|or)\b|\?/i;

export function buildFaq(facts: BrandFacts, results: AnswerResult[]): FaqEntry[] {
  const entries = new Map<string, FaqEntry>();
  const put = (key: string, question: string, answer: string, id: string) => {
    // An entry with nothing to say, such as "Is it regulated?" when no regulator was entered, is left out.
    if (!answer.trim()) return;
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
        // One name per product, however often it was entered ("crypto or crypto"), and what the firm is not in its own words.
        const names = (yes: boolean) => {
          const byKey = new Map<string, string>();
          // A rule for one product ("withdrawals during the term") and a term of the deal ("a minimum term") are
          // said in their own notes, never listed as things the brand does or does not offer.
          for (const p of facts.products.filter(
            (x) =>
              x.offered === yes &&
              !ENTITY.test(x.name) &&
              !SUITABILITY.test(x.name) &&
              !x.scope?.length &&
              !CONDITION.test(x.name),
          )) {
            const key = p.name
              .trim()
              .toLowerCase()
              .replace(/^(?:a|an|the)\s+/, '');
            if (!byKey.has(key)) byKey.set(key, p.name.trim());
          }
          return [...byKey.values()];
        };
        const offered = names(true);
        const not = names(false);
        const what = [
          ...new Set(
            facts.products
              .filter((p) => ENTITY.test(p.name) || p.scope?.length || CONDITION.test(p.name))
              .map((p) => p.note),
          ),
        ];
        // A product offered only in some places says where, in the brand's own words.
        const where = facts.products.filter((p) => p.offered && ONLY_IN.test(p.note)).map((p) => p.note);
        // With nothing offered on file, the question asks about what it does not offer, the way a customer would.
        const question =
          offered.length || !not.length ? `What does ${n} offer?` : `Does ${n} offer ${listOf(not, 'or')}?`;
        const answer =
          offered.length || !not.length
            ? [
                offered.length ? `${n} offers ${listOf(offered)}.` : '',
                not.length ? `${n} does not offer ${listOf(not, 'or')}.` : '',
              ]
            : [`No. ${n} does not offer ${listOf(not, 'or')}.`];
        put('product', question, [...answer, ...where, ...what].filter(Boolean).join(' '), f.id);
      } else if (f.check === 'suitability') {
        put(
          'suitability',
          `Who is ${n} suitable for?`,
          [...new Set(facts.products.filter((p) => SUITABILITY.test(p.name)).map((p) => p.note))].join(' '),
          f.id,
        );
      } else if (f.check === 'market') {
        // The brand's own notes say it best, and two notes are often the same sentence.
        // "Only available in the US and Canada" already says where it is available.
        const rest = facts.markets.find((m) => REST_OF_WORLD.test(m.market.trim()));
        const notes =
          rest && !rest.available
            ? [rest.note, ...facts.markets.filter((m) => m !== rest && !m.available).map((m) => m.note)]
            : facts.markets.map((m) => m.note);
        // Notes written from the form ("X is available in the UK.") are joined into one sentence each way.
        const yes: string[] = [];
        const no: string[] = [];
        const own: string[] = [];
        for (const note of [...new Set(notes)]) {
          const m = new RegExp(`^${escapeRe(n)} is (not )?available in (.+)\\.$`).exec(note.trim());
          if (m && !/\b(?:only|and|or|except|outside)\b/.test(m[2]!)) (m[1] ? no : yes).push(m[2]!);
          else own.push(note);
        }
        const joined = [
          yes.length ? `${n} is available in ${listOf(yes)}.` : '',
          no.length ? `${n} is not available in ${listOf(no, 'or')}.` : '',
        ];
        put('market', `Where is ${n} available?`, [...own, ...joined].filter(Boolean).join(' '), f.id);
      } else if (f.check === 'figure' || (f.facts?.length && facts.figures.some((x) => f.facts!.includes(x.note)))) {
        // Two figures on the same words, merged into one finding, each get their own entry.
        for (const other of (f.facts ?? [])
          .map((note) => facts.figures.find((x) => x.note === note))
          .filter((x): x is NonNullable<typeof x> => !!x)
          .slice(1)) {
          const p2 = /^([A-Z][\w-]*(?:\s+[A-Z0-9][\w-]*)*)\s+(?:plan\s+)?price$/.exec(other.label)?.[1];
          const q2 =
            other.question ??
            (p2
              ? `How much does ${p2.startsWith(n) ? p2 : `${n} ${p2}`} cost?`
              : `What is the ${brandLabel(n, other.label, facts.aliases)}?`);
          if (!UNTIDY_LABEL.test(other.label)) put(`figure:${other.label}`, q2, other.note, f.id);
        }
        // A figure is found by its label in the finding, or by its note, as in "Says text reminders are free".
        const fig =
          (f.facts ? facts.figures.find((x) => x.note === f.facts![0]) : undefined) ??
          facts.figures.find((x) => f.plain.toLowerCase().includes(x.label.toLowerCase())) ??
          facts.figures.find((x) => !!f.fact && (f.fact === x.note || f.fact.endsWith(` ${x.note}`)));
        const counted = /number of (\w+)/.exec(f.plain)?.[1];
        // Asked the way customers ask: "How long is the free trial at X?", "How much does X Pro cost?".
        const plan = fig && /^([A-Z][\w-]*(?:\s+[A-Z][\w-]*)*)\s+(?:plan\s+)?price$/.exec(fig.label)?.[1];
        const ask =
          fig &&
          (fig.question ??
            (/\btrial\b/i.test(fig.label)
              ? `How long is the free trial at ${n}?`
              : plan
                ? `How much does ${plan.startsWith(n) ? plan : `${n} ${plan}`} cost?`
                : `What is the ${brandLabel(n, fig.label, facts.aliases)}?`));
        // A row name that is not a name ("/ month", "in the US price", "Do you offer discounts?") is never asked.
        if (fig && ask && !UNTIDY_LABEL.test(fig.label)) put(`figure:${fig.label}`, ask, fig.note, f.id);
        else if (counted && f.fact) put(`count:${counted}`, `How many ${counted} does ${n} support?`, f.fact, f.id);
      } else if (f.check === 'unknown-brand' || f.check === 'mix-up' || f.check === 'identity') {
        put('about', `What is ${n}?`, aboutText(facts), f.id);
      } else if (f.kind === 'risky-claim' || f.kind === 'missing-risk') {
        put('risk', `Can I lose money with ${n}?`, facts.riskNote, f.id);
      }
    }
  }
  return [...entries.values()];
}

export function check(facts: BrandFacts, answers: Answer[]): Report {
  resetIds();
  const results = answers.map((a) => checkAnswer(facts, a));
  const findings = results.flatMap((r) => r.findings);
  const bySeverity: Record<Severity, number> = { high: 0, medium: 0, low: 0 };
  const byKind: Record<Kind, number> = {
    'wrong-fact': 0,
    'risky-claim': 0,
    'missing-risk': 0,
    'out-of-date': 0,
    'dated-answer': 0,
    'not-in-facts': 0,
    'missed-brand': 0,
  };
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
