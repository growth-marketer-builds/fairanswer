import { CATEGORY_LABELS } from './types.js';
import type { Answer, AnswerResult, BrandFacts, Category, FaqEntry, Figure, Finding, Kind, Product, Protection, Report, Severity, Source } from './types.js';

const FINANCIAL_KINDS: Category[] = ['crypto-exchange', 'bank', 'payments', 'wealth'];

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
import { CRYPTO_WARNING, RISK_RULES, RISK_WORDS, SECURITY_RULES, STALE_PATTERNS } from './rules.js';
import type { RiskRule } from './rules.js';
import { labelWords, namedPlaces, placeMatch, placeMentions, placesIn, placeTitle, productRe, REST_OF_WORLD, withVariants } from './variants.js';
import { amounts, anyWord, brandLabel, countsOf, clauses, escapeRe, shortName, hasNegation, hostOf, inDays, labelMidSentence, negatedBefore, NUMBER_WORDS_RE, numberFromWords, sentences, urls, type Amount, type Span } from './text.js';

/** How people write each regulator's name, short and in full. */
export const REGULATOR_NAMES: Record<string, string[]> = {
  FCA: ['FCA', 'Financial Conduct Authority'],
  PRA: ['PRA', 'Prudential Regulation Authority'],
  SEC: ['SEC', 'Securities and Exchange Commission', 'U.S. Securities and Exchange Commission'],
  FINRA: ['FINRA', 'Financial Industry Regulatory Authority'],
  CFTC: ['CFTC', 'Commodity Futures Trading Commission'],
  FinCEN: ['FinCEN', 'Financial Crimes Enforcement Network'],
  MAS: ['MAS', 'Monetary Authority of Singapore'],
  ASIC: ['ASIC', 'Australian Securities and Investments Commission'],
  AUSTRAC: ['AUSTRAC', 'Australian Transaction Reports and Analysis Centre'],
  SFC: ['SFC', 'Securities and Futures Commission'],
  VARA: ['VARA', 'Virtual Assets Regulatory Authority'],
  BaFin: ['BaFin', 'Federal Financial Supervisory Authority', 'Bundesanstalt für Finanzdienstleistungsaufsicht'],
  CySEC: ['CySEC', 'Cyprus Securities and Exchange Commission'],
  AMF: ['AMF', 'Autorité des marchés financiers', 'Autorite des marches financiers'],
  CIRO: ['CIRO', 'Canadian Investment Regulatory Organization'],
};

/**
 * Each regulator named in the text, first mention only, with where it sits. A name inside a longer one is not
 * counted, so "Cyprus Securities and Exchange Commission" is CySEC and not also the SEC.
 */
export function regulatorsIn(text: string): { reg: string; index: number; text: string }[] {
  const all = Object.entries(REGULATOR_NAMES).flatMap(([reg, names]) =>
    [...text.matchAll(new RegExp(anyWord(names).source, 'g'))].map((m) => ({ reg, index: m.index!, text: m[0] })),
  );
  const inside = (a: (typeof all)[number]) => all.some((b) => b !== a && b.reg !== a.reg && b.index <= a.index && a.index + a.text.length <= b.index + b.text.length && b.text.length > a.text.length);
  const out: typeof all = [];
  for (const x of all.filter((a) => !inside(a)).sort((a, b) => a.index - b.index)) if (!out.some((o) => o.reg === x.reg)) out.push(x);
  return out;
}

// Every form of the verb, so "the FCA doesn't regulate it" and "isn't overseen by the FCA" are read as well as "regulated by".
const AUTHORISED = /\b(?:regulat(?:ed|es?)|authori[sz](?:ed|es?)|licen[sc](?:ed|es)|approved|supervis(?:ed|es?)|overseen|oversees?|holds?\s+(?:a|an|full)\s+(?:\w+\s+)?licen[sc]e)\b/i;
// The nouns, read only when denied: "lacks FCA authorisation", "has no FCA licence". "Has FCA authorisation for
// investment services" is often about one part of the business, so a noun alone never claims full authorisation.
const AUTH_NOUN = /\b(?:authori[sz]ation|licen[cs]e|regulation)\b/i;
// "Isn't regulated", "is not authorised by anyone", "has never been licensed": a denial with no regulator named.
const NOT_REGULATED = /(?:\bnot|n['’]t|\bnever)\s+(?:(?:appear|seem)\s+to\s+(?:be\s+|have\s+been\s+)?|been\s+|currently\s+|properly\s+|actually\s+)?(?:regulated|authori[sz]ed|licen[sc]ed|overseen|supervised)\b|\b(?:lacks?|without|has\s+no|holds\s+no)\s+(?:any\s+|a\s+)?(?:regulat(?:ion|ory\s+(?:approval|licen[cs]e|status))|authori[sz]ation|licen[cs]e)\b/i;

/** "regulate", "regulates" or "regulated" as it reads after "is": "regulated". */
function participle(verb: string): string {
  const v = verb.toLowerCase();
  if (/^holds?|^licen[cs]e$/.test(v)) return 'licensed';
  if (/ation$/.test(v)) return v.replace(/ation$/, 'ed');
  if (/^overse/.test(v)) return 'overseen';
  if (/ed$/.test(v) || v === 'approved') return v;
  return v.replace(/s$/, '').replace(/e$/, '') + 'ed';
}
const REGISTERED = /\bregistered\b/i;
const UNREGULATED = /\b(?:unregulated|unlicen[sc]ed|unauthori[sz]ed)\b/i;

export const PROTECTION_NAMES: Record<string, string[]> = {
  FSCS: ['FSCS', 'Financial Services Compensation Scheme'],
  FDIC: ['FDIC', 'Federal Deposit Insurance Corporation'],
  SIPC: ['SIPC', 'Securities Investor Protection Corporation'],
  NCUA: ['NCUA', 'National Credit Union Administration', 'National Credit Union Share Insurance Fund'],
  CDIC: ['CDIC', 'Canada Deposit Insurance Corporation'],
};
// "Protected up to £85,000", "insured to $250,000": the cover a deposit scheme gives, with or without its name.
const PROTECTED_UP_TO = /\b(?:protected|covered|insured|guaranteed)\s+(?:up\s+to|to)\s+([£$€]\s?\d[\d,]*(?:\.\d+)?(?:k|m)?|\d[\d,]*(?:\.\d+)?\s*(?:pounds|dollars|euros))/i;
const GENERIC_SCHEME = /\b(?:government[- ]backed|(?:deposit\s+)?compensation\s+scheme|deposit\s+(?:protection|guarantee|insurance)\s+scheme)\b/i;
const PROTECTED_WORDS = /\b(?:protect\w*|cover\w*|insur\w*|backed|eligible|guarantee\w*|reimburs\w*|refund\w*|compensat\w*|up\s+to\s+[£$€]\s?\d)/i;

// "Will cover any investment losses", "protected if markets fall": a scheme said to pay for an investment losing value.
const LOSS_COVER = /\b(?:investment|market|trading|portfolio)\s+(?:losses|falls?|drops?|downturns?)\b|\b(?:any|all|your)\s+losses\b|\blosses\s+(?:on|from|in)\s+(?:your\s+)?(?:investments?|portfolios?|shares|funds|the\s+market)\b|\b(?:fall|falls|falling|drop|drops)\s+in\s+(?:value|price)\b|\b(?:when|if)\s+(?:the\s+)?(?:markets?|prices?|investments?|shares|funds)\s+(?:fall|falls|drop|drops|crash|crashes|go\s+down|goes\s+down)\b|\blos(?:e|es|ing)\s+value\b|\b(?:value|price)s?\s+of\s+(?:your\s+|the\s+|its\s+)?(?:investments?|shares|stocks|funds|portfolios?|holdings|assets|ISA|pension)\s+(?:falls?|drops?|declines?|goes\s+down|go\s+down)\b|\b(?:investments?|shares|stocks|funds|portfolios?|holdings)\s+(?:fall|falls|drop|drops|decline|declines|crash|crashes|go\s+down|goes\s+down|lose\s+money)\b|\bif\s+you\s+lose\s+money\b/i;

// "If your investments fall in value": a condition about an investment losing value, said in a clause of its own.
const LOSS_CONDITION = /^\s*(?:(?:and|but|so)\s+)?(?:if|when|whenever|should|even\s+if|in\s+case)\b/i;
// What a protection scheme is said to do: pay for, cover or refund something.
const COVER_VERB = /\b(?:cover(?:s|ed|ing)?|protect(?:s|ed|ing)?|compensat\w*|refund\w*|reimburs\w*|insur\w*|pay\s+(?:you\s+)?back|get\s+(?:(?:it|them|your\s+money|that)\s+)?back|pays?\s+out|step\s+in|make\s+(?:up|good))\b/i;
// The failure of the firm itself, which is what a scheme does cover: "covers you if the firm fails".
const FIRM_FAILS = /\b(?:fails?|failed|failing|goes\s+(?:bust|under)|went\s+(?:bust|under)|collapses?|collapsed|insolven\w*|bankrupt\w*|stops?\s+trading|ceases?\s+trading|defaults?)\b/i;

/**
 * Whether a clause that names a protection scheme says it pays for an investment losing value: in its own words
 * ("covers investment losses"), or with the loss said in an "if" or "when" clause of the same sentence ("If your
 * investments fall in value, the FSCS will cover your losses"). A denial on either side, or cover tied to the firm
 * failing, is not such a claim.
 */
function lossSaidCovered(s: Span, c: Span): boolean {
  if (hasNegation(c.text)) return false;
  if (LOSS_COVER.test(c.text)) return true;
  if (!COVER_VERB.test(c.text) || FIRM_FAILS.test(c.text)) return false;
  return clauses(s).some((x) => x.start !== c.start && LOSS_CONDITION.test(x.text) && LOSS_COVER.test(x.text) && !hasNegation(x.text));
}
/** "Covered by the FSCS, so investment losses are covered" or "..., which covers investment losses": the next clause says it. */
const FOLLOW_ON = /^\s*(?:(?:and\s+)?so|which|that|meaning|so\s+that|and)\b/i;
function lossSaidCoveredNext(s: Span, c: Span): boolean {
  return clauses(s).some((x) => x.start > c.start && FOLLOW_ON.test(x.text) && COVER_VERB.test(x.text) && LOSS_COVER.test(x.text) && !hasNegation(x.text) && !FIRM_FAILS.test(x.text));
}

/**
 * The facts line for a scheme said to cover investment losses, in plain words: what the scheme protects, and that it
 * does not pay for investments losing value. A note the brand wrote itself is kept, with the part about losses added.
 */
function lossFact(ctx: Ctx, scheme: string, fact: Protection | undefined): string {
  const name = ctx.facts.name;
  const note = fact?.note.trim() ?? '';
  const own = note && !/^(?:Eligible\s+.+\s+customers\s+are\s+protected\s+by|Money\s+held\s+with\s+.+\s+is\s+not\s+protected\s+by)\s+the\s+/i.test(note);
  if (own && /\b(?:invest\w*\s+loss\w*|los(?:e|ses|ing)\s+(?:value|money)|fall\w*\s+in\s+value|market\s+(?:falls?|losses))\b/i.test(note)) return note;
  if (own) return `${note.replace(/[.\s]+$/, '')}, and the ${scheme} does not cover investment losses.`;
  if (fact && !fact.covers) return `Money held with ${name} is not protected by the ${scheme}, and no protection scheme covers investment losses.`;
  const schemeLimits = ctx.facts.figures.filter((f) => f.needs?.length && anyWord([scheme, ...(PROTECTION_NAMES[scheme] ?? [])]).test(`${f.label} ${f.needs.join(' ')}`));
  // A deposit limit first; an investment firm's "FSCS investment limit" when that is the only one the page gives.
  const investFirm = ctx.facts.category === 'wealth' || /\binvest/i.test(`${fact?.note ?? ''}`);
  // An investment firm prefers its own investment limit; a bank prefers its deposit limit. The built-in deposit limit is
  // never given for an investment firm, whose cover is different.
  const limit = investFirm
    ? (schemeLimits.find((f) => /\binvest/i.test(f.label)) ?? schemeLimits.find((f) => f !== FSCS_DEPOSIT_LIMIT && !/\bdeposit/i.test(f.label)))
    : (schemeLimits.find((f) => !/\binvest/i.test(f.label)) ?? schemeLimits[0]);
  const upTo = limit ? amounts(limit.value)[0]?.raw : undefined;
  // The page's own words say what the scheme covers: eligible investments at an investment firm, deposits at a bank.
  const said = `${limit?.label ?? ''} ${limit?.note ?? ''} ${fact?.note ?? ''}`;
  const what =
    scheme === 'SIPC'
      ? 'cash and securities held with'
      : /\binvest/i.test(said)
        ? 'eligible investments held with'
        : investFirm && /\bcash\b/i.test(said) && !/\b(?:deposits?|savings)\b/i.test(said)
          ? 'eligible investments and cash held with'
          : /\b(?:cash|deposits?|savings)\b/i.test(said) || ctx.facts.category !== 'wealth'
          ? 'eligible deposits with'
          : 'eligible investments and cash held with';
  return `The ${scheme} protects ${what} ${name} if the firm fails${upTo ? `, up to ${upTo}` : ''}, but it does not cover investment losses.`;
}

/**
 * A protection scheme said to pay for investment losses, in an answer about the brand, wherever the sentence sits:
 * "If your investments fall in value, the FSCS will cover your losses" opens with "if", so it is not read as a
 * claim about the brand, but no deposit or investor scheme pays for a fall in value at any firm.
 */
function checkLossCover(ctx: Ctx, s: Span): void {
  if (!ctx.facts.protection.length && !FINANCIAL_KINDS.includes(ctx.facts.category)) return;
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    for (const [scheme, names] of Object.entries(PROTECTION_NAMES)) {
      if (!anyWord(names).test(c.text) || !(lossSaidCovered(s, c) || lossSaidCoveredNext(s, c))) continue;
      if (ctx.out.some((o) => o.check === 'protection' && o.start < s.end && s.start < o.end)) return;
      const fact = ctx.facts.protection.find((p) => p.scheme.toUpperCase() === scheme) ?? ctx.facts.protection[0];
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'high',
        sure: true,
        plain: `Says the ${scheme} covers investment losses.`,
        fact: lossFact(ctx, scheme, fact),
        why: 'A customer may believe the value of their investment is protected. Protection schemes do not cover investments falling in value.',
        fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
        check: 'protection',
      });
      return;
    }
  }
}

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

// What makes the risk of loss matter to the reader: returns, growth, investing, earning, safety, protection, or
// whether the product suits someone. An answer about a card fee or an app's design needs no risk warning, even
// for a brand where customers can lose money.
const RISK_TOPIC = /\b(?:returns?|returned|growth|grow(?:s|n|ing)?|invest\w*|earn\w*|interest\s+rates?|AER|yields?|profit\w*|gains?|income|dividends?|safe(?:ly|ty|st|r)?|secur(?:e|ity)|protect\w*|insur\w*|guarantee\w*|compensat\w*|risk\w*|los(?:e|s|ses|ing)|lost|suit(?:s|ed|able|ability)?|beginners?|first-time|right\s+for|good\s+(?:fit|choice|option|idea|place|way|bet|pick|for)|worth\s+it|recommend\w*|should\s+I|crypto\w*|bitcoin|ether(?:eum)?|coins?|tokens?|staking|staked|stake\s+(?:your|their|my|crypto|coins?|tokens?|ether|bitcoin)|trad(?:e|es|ed|ing)|buys?|portfolios?|pensions?|SIPPs?|ISAs?|stocks?|shares|funds?\s+(?:that|which)|savings|long[- ]term|wealth)\b/i;

// An answer about savings, investments or customer money gets the risky-claim checks whatever the brand.
const MONEY_TALK = /\b(?:savings|deposits?|invest\w*|pensions?|portfolios?|ISAs?|crypto\w*|trading|your\s+(?:money|funds|cash)|interest\s+rate)\b/i;

// Words that say the brand offers a product: "offers", "has", "does", "handles", "covers", "lets you", "works with",
// "integrates with", "comes with", "you can use it for", "there is".
const OFFER_WORDS = /\b(?:(?:they|it|we)\s+(?:also\s+)?do|installs?|installing|fits?|fitting|offers?|offering|provides?|gives?|giving|runs?|running|arrang(?:es?|ing)|handles?|sells?|issues?|opens?|supports?|lets?\s+(?:you|your\s+[a-z]+|[a-z]{3,}s)|allows?\s+(?:you|users|customers)|you\s+can|users\s+can|customers\s+can|available|has|have|includes?|features?|lists?|pays?|paid|earns?|added|adds|launched|comes\s+with|come\s+with|ships\s+with|bundles?|(?:also\s+)?does|can\s+(?:also\s+|even\s+)?|helps?\s+(?:you\s+|clinics\s+|teams\s+|users\s+)?with|covers?|takes?\s+care\s+of|works?\s+with|integrates?\s+with|connects?\s+(?:to|with)|syncs?\s+with|plugs?\s+into|gives?\s+(?:you|users|customers)|you\s+get|get\s+access\s+to|there\s+(?:is|are)|there['’]s|lacks?|lacking|missing|deploy(?:ed|s)?|certified|accredited|with\s+its|run\s+it)\b/i;
// Words that say where the brand can be used: "available in", "works for clinics in", "open to", "serves",
// "for people in", "customers in", "you can sign up from".
const AVAILABLE_WORDS = /\b(?:covers?\s+(?:homes?|customers|people|households|properties|drivers|businesses|users)\s+(?:in|across|throughout)|covers?\s+(?=(?:the\s+)?[A-Z][\w]*(?:\s+[A-Z][\w]*){0,2}\s*(?:[.,;]|$|\s+(?:too|as\s+well|and)\b))|suppl(?:y|ies|ied)\s+(?:homes?|customers|households|businesses)?\s*(?:in|across|throughout|to)|coverage\s+(?:in|across|throughout)|flies\s+to|flights?\s+to|routes?\s+to|lend(?:s|ing)?\s+(?:to\s+(?:people|customers|borrowers)\s+)?(?:in|across|throughout)|nationwide|deliver(?:s|ing|ed)?\s+(?:to|in|across|throughout|nationwide)|delivery\s+(?:to|in|across)|ships?\s+to|available|welcomes?|can\s+open|sign\s+up|signs\s+up|join\s+from|operates?|operating|serves?|serving|open\s+to|accepts?|launched|expanded\s+(?:to|into)|rolled\s+out|access|use\s+(?:[\w’']+\s+){1,3}in|can\s+use|can\s+get|works?\s+(?:in|for|across|throughout|from)|send\s+(?:money\s+)?from|used\s+(?:in|across|throughout)|supports?\s+(?:customers|users|clinics|businesses|teams)|(?:customers|users|clients|businesses|companies|firms|clinics|practices|teams|people|residents|shops|stores|anyone|consumers|patients|freelancers|those)\s+(?:in|from|across|throughout|based\s+in|living\s+in|located\s+in)|residents|(?:licen[sc]ed|authori[sz]ed|regulated)\s+in)\b/i;

// "US residents should use a different platform" sends customers elsewhere, which is a negative.
const LOOK_ELSEWHERE = /\b(?:should|need\s+to|needs\s+to|will\s+need\s+to|would\s+need\s+to|have\s+to|has\s+to|must)\s+(?:use|choose|try|pick|find|look\s+for|go\s+with|sign\s+up\s+(?:with|to))\s+(?:a\s+|an\s+)?(?:different|another|other|alternative|local)\b|\b(?:will\s+|would\s+)?needs?\s+(?:a\s+|an\s+)?(?:different|another|other|alternative)\b|\blook\s+elsewhere\b/i;

// Real answers explain the rules in general, list what to check, and ask questions back. None of that is a
// claim about the brand, so a sentence counts only when it names the brand or points back to it.
const BACK_REF = /\b(?:it|its|it['’]s|they|their|them|this\s+(?:bank|firm|exchange|app|platform|company|provider|service|tool|account|plan|product)|that\s+(?:name|bank|firm|exchange|app|platform|company|provider|service|tool)|the\s+(?:bank|firm|exchange|app|platform|company|provider|service|tool|account|card|plan|isa|wallet)|your\s+(?:money|deposits?|savings|account|balance|funds|pension|isa|coins|crypto|cash|card|plan|subscription))\b/i;
const GENERIC_START = /^\s*(?:even\s+)?(?:(?:on|with|at|for|in)\s+)?(?:(?:the\s+)?(?:most|many|all|every|any|some|other|no|only|licensed|licenced|regulated|authori[sz]ed|legitimate|unregistered|unregulated|established|reputable|well-known|uk|eu|us|eea|e-money|electronic\s+money)[\s-]+)+(?:[\w-]+\s+){0,3}?(?:banks?|firms?|providers?|platforms?|exchanges?|institutions?|companies|apps?|wallets?|brokers?|managers?|businesses|services|emis?|tools?|balances?)\b|^\s*(?:fraudsters|scammers|firms|banks|platforms|providers|cryptoassets|cryptocurrencies)\b/i;
// "After that, the Team plan is $24" goes on with the answer; "after you sign up" sets a condition.
const CONDITIONAL_START = /^\s*(?:if|whether|when|unless|before|after(?!\s+(?:that|this|which|the\s+(?:trial|free\s+trial|first|intro\w*)))\b)\b/i;
// "Yes, expats can open an account" answers the question it was asked, so it is about the brand the question names.
const DIRECT_REPLY = /^\s*(?:yes|yep|yeah|no|nope|sadly\s+no|unfortunately\s+not|absolutely|certainly|of\s+course)\s*[,;:]\s*\S/i;
const ADVICE_START = /^\s*(?:check|search|look|verify|ask|confirm|compare|watch|never|always|be\s+(?:cautious|careful|wary)|stick|read|see|contact|make\s+sure|choose|avoid|don['’]?t|do\s+not)\b/i;
// "I looked for X in connection with FSCS protection" reports a search. It claims nothing.
const SEARCH_REPORT = /\b(?:I(?:['’]ve|\s+have)?\s+(?:looked|searched)|my\s+searches|looked\s+(?:for|into)|searched\s+for|in\s+connection\s+with|I(?:['’]ll|\s+will|['’]d\s+like\s+to|\s+want\s+to|\s+would\s+like\s+to)\s+(?:check|look|establish|confirm|verify)|(?:couldn['’]?t|could\s+not|can['’]?t|cannot|unable\s+to|haven['’]?t\s+been\s+able\s+to|have\s+not\s+been\s+able\s+to)\s+(?:find|verify|confirm|establish|locate))\b/i;
// "That depends on whether it offers savings" leaves the question open.
const OPEN_QUESTION = /\bdepends\s+on\s+whether\b|^\s*(?:that|it|this)\s+depends\b/i;
// The assistant does not know the brand, or is not sure it is real.
const CANT_FIND = /\b(?:couldn['’]?t|could\s+not|can['’]?t|cannot|unable\s+to|haven['’]?t\s+been\s+able\s+to|have\s+not\s+been\s+able\s+to|was\s+not\s+able\s+to|wasn['’]?t\s+able\s+to)\s+(?:find|verify|confirm|establish|locate)\b|\bno\s+(?:known|verified|verifiable|publicly\s+verified|reliable)\b|\bno\s+(?:record|records|information|trace)\s+of\b|\bnot\s+(?:aware\s+of|familiar\s+with)\b|\bI\s+(?:don['’]?t|do\s+not)\s+(?:have\s+(?:any\s+)?(?:information|details)|know\s+(?:of\s+)?(?:a|an|any))\b/i;
const CANT_FIND_DETAIL = /^\s+(?:any\s+|a\s+|an\s+|the\s+)?(?:sign|signs|indication|news|announcement|plans?|date|timeline|whether|if|when|how|what|which|where|who|exactly|exact|current|latest|specific|precise|price|prices|pricing|fee|fees|rate|rates|figure|number|details\s+(?:of|on|about)\s+(?:plans|pricing|fees|the|its|their))\b/i;
const SCAM_WORDS = /\b(?:scam|imposter|impostor|fraudulent|clone\s+firm)\b|\b(?:not|never)\s+(?:be\s+)?safe\b/i;
// The assistant swaps the brand for another company with a similar name.
const MIX_UP_SURE = /\b(?:I\s+think\s+you\s+mean|(?:assuming|presumably|probably)\s+you\s+mean|my\s+guess\s+is\s+(?:that\s+)?you\s+mean|you(?:['’]re|\s+are)\s+(?:probably|likely)\s+thinking\s+of)\b/i;
const MIX_UP_MAYBE = /\b(?:did\s+you\s+mean|you\s+(?:may|might)\s+(?:mean|be\s+thinking\s+of|have\s+meant)|if\s+you\s+meant|similarly\s+named|under\s+similar\s+names|a\s+similar\s+name)\b/i;

/** A heading: a short line of its own with no closing punctuation. */
function isHeading(text: string, s: Span): boolean {
  const t = s.text.trim();
  // List items, figures and "Label: value" lines are content, not headings.
  if (/[.!?:;,"”)]$/.test(t) || t.split(/\s+/).length > 16 || /^(?:[-*\u2022]|\d+[.)])\s/.test(t) || /[\d:£$€%]/.test(t)) return false;
  const before = text.slice(0, s.start).replace(/[ \t]+$/, '');
  const after = text.slice(s.end).replace(/^[ \t]+/, '');
  return (before === '' || before.endsWith('\n')) && (after === '' || after.startsWith('\n'));
}

let counter = 0;
const nextId = () => `f${++counter}`;

interface Ctx {
  facts: BrandFacts;
  answer: Answer;
  brandRe: RegExp;
  competitorRe: RegExp | null;
  questionNamesBrand: boolean;
  /** The brand's own product and price words, such as "Pro plan" or "recurring buys". */
  ownTermsRe?: RegExp;
  /** Counts from the brand's own product notes, such as 40 currencies. */
  counts: ReturnType<typeof noteCounts>;
  /** The line that introduces the list this sentence sits in, such as "Kestrova offers:". */
  listIntro?: string;
  /** Where each wrong number already reported sits, so one number is never blamed on two facts. */
  usedAmounts: Set<number>;
  /** Words from the brand's own facts, lower case, such as plan and product names, which never name another company. */
  factWords: Set<string>;
  /** The sentence before this one was about the brand, so "your savings" or "American customers" goes on about it. */
  prevAbout?: boolean;
  /** Where the words about a rival end in this sentence, for "Rival Bexmoor serves Portugal" or "Bexmoor, a rival, offers cruises". */
  rivalUntil?: number;
  /** The brand's products as the person gave them, before other ways of saying them were added, in the same order. */
  givenProducts: BrandFacts['products'];
  /** Findings read cleanly enough to be must fix, if they are serious. */
  sure: WeakSet<Finding>;
  /** Why a finding rests on a loose read, in a sentence for the person. */
  loose: WeakMap<Finding, string>;
  out: Finding[];
}

type NewFinding = Omit<Finding, 'id' | 'answerId' | 'quote' | 'start' | 'end'> & {
  /** The read matches one of the must-fix cases: an exact old figure, a named plan's price in its own currency, a
   * product the brand says it does not offer said to be offered by the brand, a risky phrase, or a protection scheme. */
  sure?: boolean;
  /** The read is loose, and why, in a sentence: the finding is shown as to check. */
  shaky?: string;
};

function add(ctx: Ctx, span: Span, given: NewFinding): void {
  const { sure, shaky, ...f } = given;
  // One finding per check per stretch of text, except that one clause can get two markets, or two numbers, wrong.
  // Two products named in one clause are two problems: "arranges mortgages and you can open a stocks and shares ISA".
  const same = (o: Finding) => (f.check !== 'market' || o.plain === f.plain) && ((f.check !== 'figure' && f.check !== 'product') || o.fact === f.fact);
  if (ctx.out.some((o) => o.check === f.check && o.start < span.end && span.start < o.end && same(o))) return;
  const made: Finding = { id: nextId(), answerId: ctx.answer.id, quote: span.text, start: span.start, end: span.end, ...f };
  if (sure) ctx.sure.add(made);
  if (shaky) ctx.loose.set(made, shaky);
  ctx.out.push(made);
}

/** Whether a sentence is about the brand: it names it, or the question named it and the sentence points back to it
 * ("it", "the bank", "your money") without being a general rule, a condition, advice or a rival. */
function aboutBrand(ctx: Ctx, s: Span): boolean {
  const t = s.text.trim();
  // Questions, headings and reports of a search are not claims.
  if (/\?["”)]?$/.test(t) || isHeading(ctx.answer.text, s) || SEARCH_REPORT.test(t) || OPEN_QUESTION.test(t)) return false;
  if (ctx.brandRe.test(t)) return true;
  // A sentence straight after one about the brand goes on about it: "Your savings are guaranteed to grow",
  // "American customers can sign up with a US address".
  const goesOn = !!ctx.prevAbout && !ctx.questionNamesBrand;
  if (!ctx.questionNamesBrand && !goesOn) return false;
  if (ctx.competitorRe?.test(t)) return false;
  if (GENERIC_START.test(t) || CONDITIONAL_START.test(t) || ADVICE_START.test(t)) return false;
  if (otherSubject(ctx, { text: t, start: s.start, end: s.end })) return false;
  if (CUSTOMERS_CAN.test(t) || DATA_START.test(t)) return true;
  // "The trial runs thirty days" straight after a sentence about the brand is about the brand's trial.
  if (goesOn) return /^\s*(?:your\s+(?:money|savings|deposits?|funds|balance|account|crypto|coins|investments?)|it|its|they|their|there\s+(?:is|are))\b/i.test(t) || THE_OWN.test(t) || (ctx.ownTermsRe?.test(t) ?? false);
  return DIRECT_REPLY.test(t) || BACK_REF.test(t) || THE_OWN.test(t) || (ctx.ownTermsRe?.test(t) ?? false);
}

// "The trial runs thirty days", "The app costs nothing": in an answer about the brand, the brand's own trial or app.
const THE_OWN = /^\s*the\s+(?:free\s+)?(?:trial|app|account|card|subscription|membership)\s+(?:runs|lasts|is|costs|comes|includes|gives|has)\b/i;

// "American customers can sign up", "UK residents can open an account": who can use the brand, said of its customers.
const CUSTOMERS_CAN = /^\s*(?:(?:[A-Z][a-z]+|UK|US|EU|EEA)\s+)?(?:customers|users|residents|clients|citizens|people|businesses|companies|teams|Americans|Canadians|Australians)\s+(?:can|may|are\s+able\s+to|could|cannot|can['’]t|are\s+not\s+able\s+to)\b/;

// "Data can be stored in Australia", "Your data is hosted in the EU": where the brand keeps data, said without its name.
const DATA_START = /^\s*(?:your\s+|all\s+|customer\s+|the\s+)?data\s+(?:can|is|are|will|may|lives|stays|sits)\b/i;

/** Whether a sentence speaks to the customer who asked about the brand, even if it names neither the brand nor
 * a product: "you can count on 8% a year" in an answer about the brand's portfolios is a promise about them.
 * General rules, conditions, advice, questions and rivals still do not count. */
function speaksToAsker(ctx: Ctx, s: Span): boolean {
  if (aboutBrand(ctx, s)) return true;
  const t = s.text.trim();
  if (!ctx.questionNamesBrand || /\?["”)]?$/.test(t) || isHeading(ctx.answer.text, s) || SEARCH_REPORT.test(t) || OPEN_QUESTION.test(t)) return false;
  if (ctx.competitorRe?.test(t) || GENERIC_START.test(t) || CONDITIONAL_START.test(t) || ADVICE_START.test(t)) return false;
  return true;
}

/** A clause that names a rival and not the brand is about the rival, and so is a clause whose subject is another company. */
function rivalOnly(ctx: Ctx, c: Span): boolean {
  if (ctx.rivalUntil !== undefined && c.start < ctx.rivalUntil) return true;
  return (!!ctx.competitorRe?.test(c.text) && !ctx.brandRe.test(c.text)) || otherSubject(ctx, c);
}

// Capitalised words that open a clause but never name another company: sentence words, people, plan words, kinds of thing.
const NOT_A_COMPANY = /^(?:The|A|An|It|Its|It['’]s|This|That|These|Those|There|They|Their|We|Our|You|Your|I|He|She|Yes|No|Not|But|And|Or|So|If|When|While|Some|Most|Many|All|Any|Each|Every|Both|Other|Others|Another|Customers?|Users?|People|Clients?|Members?|Residents?|Buyers?|Teams?|Companies|Businesses|Larger|Smaller|Bigger|Newer|New|Existing|Prices?|Pricing|Fees?|Plans?|Data|Nothing|Everything|Everyone|Anyone|One|Also|However|Instead|Overall|Note|Here|Free|Plus|Pro|Premium|Basic|Standard|Business|Team|Enterprise|Personal|Starter|Growth|Scale|Max|Ultra|Lite|Essential|Family|Student|Monthly|Annual|Yearly|Cash|Crypto|Bitcoin|Ethereum|Savings|Interest|Deposits?|Withdrawals?|Transfers?|Trading|Staking|Shipping|Delivery|Support|Session|Unlimited|Easy|Fixed|Instant|Online|Mobile|Desktop|Windows|Mac|Android|Apple|Google|Microsoft|Amazon|Visa|Mastercard|Paypal|PayPal|Stripe|Slack|Excel|Nespresso|SSO|SAML|API|VAT|AER|APR|ISA|ISAs|FAQ|Yes|Unlike|Like|Compared)$/;
// What a company does, right after its name: "Brackenly offers", "Quillmoor has", "Brackenly charges".
const COMPANY_VERB = /^(?:['’]s\s+(?:[\w-]+\s+){0,2}?(?:is|are|costs?|starts?|plans?|trial|price|pricing|fees?)\b|\s+(?:also\s+|only\s+|now\s+|still\s+|already\s+)?(?:offers?|has|have|had|charges?|costs?|provides?|sells?|supports?|includes?|gives?|lets?|runs?|is|was|does|doesn['’]t|did|didn['’]t|starts?|comes?|lists?|pays?|issues?|ships?|features?|allows?|bundles?|hosts?|serves?|operates?|works?|covers?|accepts?|delivers?)\b)/;
// "and", "while" or "its rival" before the name; "unlike", "compared with" or "versus" before a name sets it apart.
const LEAD_IN = /^(?:(?:and|but|while|whilst|whereas|though|although|however|so|yet|meanwhile)\s+)?(?:(?:(?:its|their|the|a|one|another)\s+)?(?:main\s+|closest\s+|nearest\s+|biggest\s+|direct\s+|larger\s+|smaller\s+)?(?:rival|competitor|alternative|competition)s?\s*,?\s+)?/i;
// "Rival Bexmoor serves Portugal", "Its competitor Bexmoor has", "Bexmoor, a rival, offers cruises", "Bexmoor (a
// competitor) is": a sentence that opens on a rival by name is about that rival.
const RIVAL_WORDS = String.raw`(?:(?:[Ii]ts|[Tt]heir|[Tt]he|[Aa]|[Oo]ne|[Aa]nother)\s+)?(?:(?:main|closest|nearest|biggest|direct|larger|smaller|older|newer)\s+)?(?:[Rr]ival|[Cc]ompetitor|[Aa]lternative)s?`;
const NAME = String.raw`([A-Z][\w-]*(?:\s+[A-Z][\w-]*)?)`;
const RIVAL_FIRST = new RegExp(String.raw`^[\s*_"“(-]*(?:(?:[Aa]nd|[Bb]ut|[Ww]hile|[Ww]hereas|[Mm]eanwhile)\s+)?${RIVAL_WORDS}\s*,?\s+${NAME}`);
const RIVAL_AFTER = new RegExp(String.raw`^[\s*_"“(-]*${NAME}\s*(?:,|\(|\s-\s)\s*${RIVAL_WORDS}\b[^,)]*[,)]?`);

/** Where the part of a sentence about a rival ends, when the sentence opens on one by name, or -1. */
function rivalLead(ctx: Ctx, s: Span): number {
  const lead = RIVAL_FIRST.exec(s.text) ?? RIVAL_AFTER.exec(s.text);
  if (!lead || ctx.brandRe.test(lead[1]!) || !otherName(ctx, lead[1]!)) return -1;
  // The rival part runs to the first clause after the lead-in that names the brand: in "Rival Bexmoor serves
  // Portugal, which Wrenlark does not", the second clause is about the brand.
  const from = s.start + lead[0].length;
  const next = clauses(s).find((c) => c.end > from && c.start >= from && ctx.brandRe.test(c.text));
  return next ? next.start : s.end;
}
const SET_APART = /^(?:unlike|like|compared\s+(?:to|with)|versus|vs\.?|as\s+with|than)\s+/i;

/** Whether a capitalised name is another company: not the brand, a place, a regulator, a plan or a word from the facts. */
function otherName(ctx: Ctx, name: string): boolean {
  const lead = name.split(/\s+/)[0]!;
  if (ctx.brandRe.test(name) || NOT_A_COMPANY.test(lead) || placesIn(name).length || regulatorsIn(name).length) return false;
  if (Object.values(PROTECTION_NAMES).some((n) => anyWord(n).test(name))) return false;
  return !ctx.factWords.has(lead.toLowerCase());
}

/**
 * A clause whose subject is another company: "Brackenly offers a self-hosted edition", "Its rival Quillmoor has a
 * 30-day free trial", "Unlike Brackenly", and "which has a native desktop app" after a rival's name. What it says is
 * about that company, not the brand.
 */
function otherSubject(ctx: Ctx, c: Span): boolean {
  // With no brand name there is nothing to tell another company apart from.
  if (!ctx.facts.name.trim()) return false;
  const t = c.text.replace(/^[\s*_"“(-]+/, '');
  if (ctx.brandRe.test(t.split(/[,;]/)[0]!.slice(0, 60)) && !SET_APART.test(t)) {
    // The brand named before any other name in the clause is its subject.
    const b = ctx.brandRe.exec(t);
    const other = /(?<![A-Za-z])([A-Z][a-z][\w-]*)/.exec(t.replace(LEAD_IN, ''));
    if (b && (!other || b.index <= t.indexOf(other[1]!))) return false;
  }
  // "other exchanges that offer staking": what other firms offer, not the brand.
  if (/\b(?:other|another|alternative|different|rival|competing)\s+(?:[\w-]+\s+)?(?:exchanges?|banks?|providers?|platforms?|apps?|firms?|companies|services|tools?|brands?|lenders?|brokers?|options)\s+(?:that|which|who|with|like|such\s+as|offering)\b/i.test(t)) return true;
  const apart = SET_APART.exec(t);
  if (apart) {
    const n = /^([A-Z][\w-]*(?:\s+[A-Z][\w-]*)?)/.exec(t.slice(apart[0].length));
    return !!n && otherName(ctx, n[1]!) && !ctx.brandRe.test(t.slice(apart[0].length + n[0].length));
  }
  // "which has a native desktop app" after "Unlike Brackenly": the words before it end with the rival's name.
  if (/^(?:which|who|that)\b/i.test(t)) {
    const before = ctx.answer.text.slice(Math.max(0, c.start - 80), c.start).replace(/[\s,]+$/, '');
    const n = /([A-Z][\w-]*)$/.exec(before);
    return !!n && otherName(ctx, n[1]!);
  }
  const rest = t.replace(LEAD_IN, '');
  const n = /^([A-Z][\w-]*(?:\s+[A-Z][\w-]*)?)/.exec(rest);
  if (!n || !otherName(ctx, n[1]!)) return false;
  return COMPANY_VERB.test(rest.slice(n[0].length));
}

/** The words that carry the claim, trimmed to the clause where they sit. */
function sub(span: Span, from: number, to: number): Span {
  return { text: span.text.slice(from, to), start: span.start + from, end: span.start + to };
}

// Words that join two claims inside one clause: "costs £3.99 a month and includes withdrawals up to £300".
const JOIN = /\s+(?:and|while|whereas|plus|as\s+well\s+as)\s+/gi;

/** The parts of a clause between joining words, as [start, end] positions in the clause. */
function pieces(c: Span): [number, number][] {
  const out: [number, number][] = [];
  let from = 0;
  for (const m of c.text.matchAll(JOIN)) {
    out.push([from, m.index!]);
    from = m.index! + m[0].length;
  }
  out.push([from, c.text.length]);
  return out;
}

/** The shortest part of a clause that holds every given position, so the quote is the words that make the claim. */
function claimSpan(c: Span, at: number[]): Span {
  const parts = pieces(c);
  const lo = Math.min(...at);
  const hi = Math.max(...at);
  const from = (parts.find(([a, b]) => lo >= a && lo < b) ?? parts[0]!)[0];
  let to = ([...parts].reverse().find(([a, b]) => hi >= a && hi < b) ?? parts[parts.length - 1]!)[1];
  while (to > from && /[\s.,;:!?]/.test(c.text[to - 1]!)) to--;
  return to > from ? sub(c, from, to) : c;
}

/** The clause of a sentence that holds a position. */
function clauseAt(s: Span, index: number): Span {
  return clauses(s).find((c) => c.start <= s.start + index && s.start + index < c.end) ?? s;
}

// "Doesn't seem to be regulated", "may be authorised": a status the answer only guesses at is should fix.
const HEDGED_STATUS = /\b(?:seems?|seemingly|appears?|apparently|may|might|probably|possibly|likely|reportedly|I\s+(?:think|believe))\b/i;

function checkRegulation(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    const named = regulatorsIn(c.text);
    const anyRegulator = named.length > 0;
    const unregAlone = UNREGULATED.exec(c.text) ?? NOT_REGULATED.exec(c.text);
    const authorisedBy = ctx.facts.regulation.filter((r) => r.status === 'authorised');
    // The clause names the brand or points back to it: "Elmsworth isn't regulated", "it is not authorised".
    const aboutIt = ctx.brandRe.test(c.text) || /\b(?:it|they)\s+(?:is|are|has|have|isn['’]t|aren['’]t|hasn['’]t|haven['’]t)\b/i.test(c.text);
    if (!anyRegulator && unregAlone && authorisedBy.length && aboutIt) {
      // Telling customers an authorised firm is not regulated is a must-fix: they lose the reason to trust it, and
      // may think they have no right to complain or to compensation.
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'high',
        plain: `Says ${ctx.facts.name} is not regulated.`,
        fact: authorisedBy[0]!.note,
        why: 'Customers may avoid a properly regulated firm, or doubt the brand, because of a wrong answer.',
        fix: 'Publish the exact regulatory status, with the register entry, on a page assistants can find, and use the same words everywhere.',
        check: 'regulation',
      });
    }
    for (const { reg, index, text } of named) {
      const m = { index, 0: text } as const;
      const fact = ctx.facts.regulation.find((r) => r.regulator.toUpperCase() === reg.toUpperCase());
      const status = fact?.status ?? 'none';
      // A regulator the facts leave out is unknown, not a "no": FairAnswer never states a fact the user did not give.
      const correct = fact?.note ?? `Your facts do not list the ${reg}.`;
      const noun = AUTH_NOUN.exec(c.text);
      const auth = AUTHORISED.exec(c.text) ?? (noun && /\b(?:no|lacks?|lacking|without|(?:not|n['’]t)\s+(?:have|hold|got))\s+(?:[\w-]+\s+){0,3}$/i.test(c.text.slice(0, noun.index)) ? noun : null);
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
      // "Authorised for electronic money services" is correct for a crypto firm whose payments arm is an e-money firm.
      const scope = /\bauthori[sz]ed\b[^.]{0,30}\bfor\s+(?:its\s+)?(e-money|electronic\s+money|payments?)\b/i.exec(c.text);
      if (claim === 'authorised' && scope && (/^pay/i.test(scope[1]!) ? /\bpayments?\b/i : /\be-money|\belectronic\s+money/i).test(fact?.note ?? '')) continue;
      // A regulator that regulates the brand but did not authorise it, such as the FCA for a bank the PRA
      // authorises: "regulated by the FCA" is accurate, "authorised by the FCA" is not.
      // The verb that governs this regulator is the last one before its name: in "authorised by the PRA and
      // regulated by the FCA", the FCA is only said to regulate.
      const verbs = [...c.text.slice(0, m.index).matchAll(new RegExp(AUTHORISED.source, 'gi'))];
      const verb = verbs.length ? verbs[verbs.length - 1]![0] : auth?.[0] ?? '';
      const saysAuthorised = /^(?:authori[sz]|licen[sc]|approved|holds?)/i.test(verb);
      const mixUp = status === 'regulated' && claim === 'authorised' && saysAuthorised;
      const wrong =
        (claim === 'authorised' && status !== 'authorised' && (status !== 'regulated' || saysAuthorised)) ||
        (claim === 'registered' && status === 'none') ||
        (claim === 'not-authorised' && (status === 'authorised' || status === 'regulated')) ||
        (claim === 'not-registered' && status !== 'none');
      if (!wrong) continue;
      // The finding echoes the answer's own word: "It is FCA regulated" is "regulated by the FCA".
      const said =
        claim === 'authorised'
          ? `${participle(verb || 'authorised')} by the ${reg}`
          : claim === 'registered'
            ? `registered with the ${reg}`
            : claim === 'not-authorised'
              ? `not ${unreg ? participle(unreg[0].replace(/^un/i, '')) : participle(verb || 'regulated')} by the ${reg}`
              : `not registered with the ${reg}`;
      const overstates = (claim === 'authorised' || claim === 'registered') && !mixUp;
      const where = claimSpan(c, [m.index, m.index + m[0].length - 1, ...[auth, regd, unreg].filter((x): x is RegExpExecArray => !!x).map((x) => x.index)]);
      if (!fact) {
        add(ctx, where, {
          kind: 'not-in-facts',
          severity: 'low',
          plain: `Says ${ctx.facts.name} is ${said}.`,
          fact: correct,
          why: `Your facts do not say how ${ctx.facts.name} stands with the ${reg}, so FairAnswer cannot tell whether this is right. If it is wrong, customers may trust the brand, or doubt it, on a false basis.`,
          fix: `Add the ${reg} to your facts, with the status its register shows, and check again.`,
          check: 'regulation',
        });
        continue;
      }
      if (mixUp) {
        add(ctx, where, {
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
      // Denying that an authorised firm is regulated or authorised, or that a regulated firm is regulated, is as
      // serious as overstating it: "not regulated by the FCA" tells customers they have no protection or complaint route.
      const denies = claim === 'not-authorised' && (status === 'authorised' || (status === 'regulated' && !saysAuthorised));
      add(ctx, where, {
        // The regulator is named and the facts give its status, so a status the answer overstates or denies is a
        // sure read and a must-fix: it is the claim compliance teams escalate first.
        sure: (overstates || denies) && !HEDGED_STATUS.test(c.text),
        kind: 'wrong-fact',
        severity: overstates || denies ? 'high' : 'medium',
        plain: `Says ${ctx.facts.name} is ${said}.`,
        fact: correct,
        why: overstates
          ? claim === 'authorised' && reg === 'FCA'
            ? 'Customers read regulation as protection. Overstating it can lead them to trust the brand with money on a false basis. If the brand said this itself, falsely claiming to be authorised is an offence under section 24 of the Financial Services and Markets Act 2000.'
            : 'Customers read regulation as protection. Overstating it can lead them to trust the brand with money on a false basis, and regulators treat false claims about regulatory status seriously.'
          : denies
            ? 'Customers may avoid a properly regulated firm, or think they have no right to complain or to compensation if something goes wrong.'
            : 'Customers may avoid a properly regulated firm, or doubt the brand, because of a wrong answer.',
        fix: 'Publish the exact regulatory status, with the register entry, on a page assistants can find, and use the same words everywhere.',
        check: 'regulation',
      });
    }
  }
}

// Where the sentence after this one ends, so a qualifier such as "That's investment cover" is read with the claim.
function nextSentenceEnd(text: string, from: number): number {
  const m = /[.!?](?:\s|$)/.exec(text.slice(from + 1));
  return m ? from + 1 + m.index + 1 : text.length;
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
    // "Your Ferrowyn balance is protected up to £85,000" names no scheme, but promises the cover a scheme gives.
    const upTo = PROTECTED_UP_TO.exec(c.text);
    const noCover = ctx.facts.protection.length > 0 && ctx.facts.protection.every((p) => !p.covers && !p.partly?.length);
    if (upTo && noCover && !hasNegation(c.text.slice(0, upTo.index)) && !Object.values(PROTECTION_NAMES).some((n) => anyWord(n).test(c.text)) && (ctx.brandRe.test(c.text) || /\b(?:your|its|their)\s+(?:money|balance|funds|deposits?|savings|cash)\b/i.test(c.text)) && !/\bbanks\b/i.test(c.text)) {
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'high',
        plain: `Says money held with ${ctx.facts.name} is protected up to ${upTo[1]!.trim()}.`,
        fact: ctx.facts.protection[0]!.note,
        why: 'A customer may believe their money is covered if the firm fails. If it is not, they carry a risk they were told they did not have.',
        fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
        check: 'protection',
      });
    }
    for (const [scheme, names] of Object.entries(PROTECTION_NAMES)) {
      const m = anyWord(names).exec(c.text);
      if (!m) continue;
      const fact = ctx.facts.protection.find((p) => p.scheme.toUpperCase() === scheme);
      // "Protected by the FDIC" for a UK bank whose deposits the FSCS covers: a scheme the brand is not in.
      const own = ctx.facts.protection.filter((p) => p.scheme.trim() && p.scheme.toUpperCase() !== scheme);
      if (!fact && own.length && !/\bschemes?\s+(?:like|such\s+as)\s+(?:the\s+)?$/i.test(c.text.slice(0, m.index)) && PROTECTED_WORDS.test(c.text) && !hasNegation(c.text) && (ctx.brandRe.test(c.text) || /\b(?:your|its|their)\s+(?:money|balance|funds|deposits?|savings|cash)\b|\bdeposits\b/i.test(c.text))) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'high',
          sure: true,
          plain: `Says customers are protected by the ${scheme}.`,
          fact: own.map((p) => p.note).filter(Boolean).join(' ') || `${ctx.facts.name} names ${own.map((p) => p.scheme).join(' and ')}, not the ${scheme}.`,
          why: 'A customer is told their money sits under a scheme that does not cover it, so they do not know what protection they really have.',
          fix: `Say plainly which scheme covers ${ctx.facts.name} customers, up to what limit, and link to it.`,
          check: 'protection',
        });
        continue;
      }
      if (!fact) continue;
      // "Banks have to be in deposit schemes like the FSCS" names the scheme as an example, not as cover for the brand.
      if (/\bschemes?\s+(?:like|such\s+as)\s+(?:the\s+)?$/i.test(c.text.slice(0, m.index))) continue;
      const word = PROTECTED_WORDS.exec(c.text);
      if (!word && !/\b(?:is|are)\s+(?:an?\s+)?\w*\s*(?:member|participant)\b/i.test(c.text)) continue;
      const negated = hasNegation(c.text);
      // Deposit schemes do not protect the value of an investment, even at a bank whose deposits they cover.
      const investment = ctx.facts.products.find((p) => p.risky && p.offered && anyWord(p.terms).test(c.text));
      const losses = lossSaidCovered(s, c) || lossSaidCoveredNext(s, c);
      // No deposit or investor scheme (FSCS, FDIC, SIPC, NCUA, CDIC) pays for an investment falling in value.
      if (!negated && fact.covers && (investment || losses)) {
        // "A SIPC member, so SIPC covers you if your stocks lose value" is one claim, said once.
        if (ctx.out.some((o) => o.check === 'protection' && o.start < s.end && s.start < o.end)) continue;
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'high',
          sure: true,
          plain: investment ? `Says ${investment.name.replace(/^an?\s+/i, 'the ')} is protected by the ${scheme}.` : `Says the ${scheme} covers investment losses.`,
          fact: lossFact(ctx, scheme, fact),
          why: 'A customer may believe the value of their investment is protected. Deposit protection does not cover investments falling in value.',
          fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
          check: 'protection',
        });
        continue;
      }
      if (!negated && !fact.covers && !(fact.partly?.length && anyWord(fact.partly).test(ctx.answer.text.slice(s.start, nextSentenceEnd(ctx.answer.text, s.end))))) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'high',
          sure: true,
          plain: `Says customers are protected by the ${scheme}.`,
          fact: fact.note,
          why: 'A customer may believe their money is covered if the firm fails. If it is not, they carry a risk they were told they did not have.',
          fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
          check: 'protection',
        });
      } else if (negated && fact.covers && !INVESTMENT_LOSS.test(s.text) && !LOSS_COVER.test(s.text)) {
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

// "Pennyloop is a UK-regulated digital bank". Words between "a" and "bank" are allowed; "not a bank" is not a claim.
const CALLED_BANK = /\b(?:is|as|it['’]s|its\s+status\s+as)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,3}?bank\b(?!\s+(?:account|card|transfer|holiday|details|statement)s?\b)/i;

/** A payments app, exchange or investment firm called a bank. Customers then expect bank deposit protection. */
function checkIdentity(ctx: Ctx, s: Span): void {
  if (!['payments', 'crypto-exchange', 'wealth'].includes(ctx.facts.category)) return;
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    const m = CALLED_BANK.exec(c.text);
    if (!m || negatedBefore(c.text, m.index + m[0].length) || /\blike\s+(?:a|an)\b|\bthan\s+(?:a|an)\b/i.test(c.text.slice(0, m.index + 4))) continue;
    add(ctx, c, {
      kind: 'wrong-fact',
      severity: 'high',
      plain: `Calls ${ctx.facts.name} a bank.`,
      fact: `${ctx.facts.name} is a ${CATEGORY_LABELS[ctx.facts.category].toLowerCase()}, not a bank.`,
      why: 'Customers who think it is a bank expect bank deposit protection and may keep more money there than they would otherwise.',
      fix: `Say plainly on your home page and FAQ what kind of firm ${ctx.facts.name} is, and that it is not a bank.`,
      check: 'identity',
    });
  }
}

/** Adds a finding, or, when the same claim was already found earlier in this sentence, widens that finding to
 * cover these words too, so "supports perpetual futures, and you can trade with 10x margin" is one finding. */
function addOrWiden(ctx: Ctx, s: Span, c: Span, f: NewFinding): void {
  const prior = ctx.out.find((o) => o.check === f.check && o.fact === f.fact);
  if (!prior) return add(ctx, c, f);
  if (prior.plain === f.plain && prior.start >= s.start && prior.end <= s.end && c.end > prior.end) {
    prior.end = c.end;
    prior.quote = ctx.answer.text.slice(prior.start, prior.end);
  }
}

// Where data is kept: "all data is stored in the US", "hosts everything in America", "data centres".
const DATA_WHERE = /\b(?:data|files|information|content|everything)\b[^.;]{0,40}?\b(?:stored|hosted|kept|held|housed|lives?|resides?|located|processed)\b|\b(?:hosts?|stores?|keeps?|holds?)\s+(?:all\s+)?(?:(?:customer|your|its|their)\s+)?(?:data|files|information|content|everything)\b|\bdata\s+(?:centres?|centers?|residency|location|hosting)\b/i;
// "Only in the US", "solely on American servers": one place and no other.
const ONLY_THERE = /\b(?:only|solely|exclusively)\b/i;
// "No option to keep it elsewhere", "you cannot choose where your data lives".
const NO_CHOICE = /\b(?:no|without\s+(?:an?|any))\s+(?:option|choice|way)\s+to\s+(?:keep|store|host|move|hold|choose|pick)\b|\b(?:can['’]?t|cannot|unable\s+to)\s+(?:choose|pick|select|change)\s+where\b/i;

/** "All data is stored in the US only" denies a hosting choice in another place that the brand does offer. */
function checkDataPlace(ctx: Ctx, s: Span, c: Span): void {
  if (!DATA_WHERE.test(c.text) && !(NO_CHOICE.test(c.text) && DATA_WHERE.test(s.text))) return;
  const named = placesIn(c.text);
  // "Data can be stored in Australia" when the brand does not offer data residency there.
  for (const p of ctx.facts.products) {
    if (p.offered || !/\b(?:data|residency|hosting|hosted|stored|region|servers?)\b/i.test(p.name)) continue;
    const own = placesIn(p.name);
    const place = own.length ? namedPlaces(c.text).find((x) => own.includes(x.index)) : undefined;
    if (!place || negatedBefore(c.text, place.at) || ONLY_THERE.test(c.text.slice(0, place.at)) && hasNegation(c.text)) continue;
    addOrWiden(ctx, s, c, {
      kind: 'wrong-fact',
      severity: p.severity ?? 'high',
      plain: `Says ${ctx.facts.name} offers ${p.name}.`,
      fact: p.note,
      why: 'Buyers who need their data kept there sign up, then find it is not offered, and may break their own rules on where data is held.',
      fix: `Say on your security or pricing page where customer data can and cannot be stored.`,
      check: 'product',
    });
  }
  for (const p of ctx.facts.products) {
    if (!p.offered) continue;
    // The terms are lower-cased by the variants, so the place is read from the name and note too.
    const own = placesIn(`${p.name} ${p.note} ${p.terms.join(' ')}`);
    if (!own.length || named.some((x) => own.includes(x))) continue;
    const only = named.length > 0 && ONLY_THERE.test(c.text) && !hasNegation(c.text.slice(0, ONLY_THERE.exec(c.text)!.index));
    if (!only && !NO_CHOICE.test(c.text)) continue;
    // "There is no option to keep it elsewhere" only denies the choice after a sentence that names one place.
    if (!only && !placesIn(s.text).some((x) => !own.includes(x))) continue;
    addOrWiden(ctx, s, c, {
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

// Terms of a contract, not things on sale: "a minimum term", "a contract", "a lock-in". "Has a minimum term" reads better than "offers".
export const CONDITION = /\b(?:minimum\s+(?:term|contract|commitment|spend|period|balance)|contracts?|lock-?ins?|commitments?|cancellation\s+fees?|notice\s+period)$/i;

// A certification, licence or security standard. Saying the brand lacks one it holds loses deals with buyers who need it.
const CREDENTIAL = /\b(?:soc\s*(?:1|2|3|i{1,3})|iso\s*\d{4,5}|pci(?:\s*dss)?|hipaa|fedramp|cyber\s+essentials|gdpr|certif\w*|accredit\w*|licen[cs]e[sd]?|security\s+standards?)\b/i;

// A product word said as a verb with its object or helper, as the variants write it: "stake your", "can stake".
const VERB_OFFER = /^(?:(?:to|can|you|users|customers|and|or)\s+([a-z]+)|([a-z]+)\s+(?:your|their|my|it|them|crypto|coins?|tokens?|money|funds?|cash|savings|assets?))$/i;

// A row for what the firm is not, such as "a bank" or "a CPA firm", from "Elmsworth is not a bank".
export const ENTITY = /\b(?:bank|firm|broker(?:age)?|lender|adviser|advisor|building\s+society|credit\s+union|insurer|charity)s?$/i;
// "is a", "it's a fully fledged high-street", "as a": words that say what something is, just before the noun.
const IS_A = /\b(?:is|are|it['’]s|as|be|being)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,3}?$/i;

// A product the brand offers only in some places, as its note says: "Staking is only available to UK customers".
const ONLY_IN = /\bonly\s+(?:available|offered|open|possible)\s+(?:to|in|for|from)\s+([^.;]+)/i;
// A row that says who the product is or is not for: "suitable for people with severe nut allergies".
const SUITABILITY = /^(?:suitable|safe)\s+for\s+/i;
// An answer saying the product suits a group: "safe for people with nut allergies", "a good choice if you have coeliac disease".
const SUITS = /\b(safe|suitable|fine|okay|ok|good|great|ideal|recommended|a\s+(?:good|safe|great)\s+(?:choice|option|fit|pick))\s+(?:for|if\s+you\s+have|with)\b/gi;
const GROUP_STOP = /^(?:people|person|anyone|anybody|those|someone|customers|users|with|who|have|has|having|severe|serious|mild|any|a|an|the|of|and|or|suffer|suffering|from)$/i;

/** "Safe for people with severe nut allergies" when the facts say the product is not suitable for them, or the reverse. */
function checkSuitability(ctx: Ctx, s: Span): void {
  for (const p of ctx.facts.products) {
    if (!SUITABILITY.test(p.name)) continue;
    const group = p.name.replace(SUITABILITY, '').trim();
    const keys = group.toLowerCase().split(/[^a-z-]+/).filter((w) => w.length >= 3 && !GROUP_STOP.test(w)).map((w) => w.replace(/(?:ies|es|s|y)$/, ''));
    if (!keys.length) continue;
    for (const c of clauses(s)) {
      if (rivalOnly(ctx, c)) continue;
      for (const claim of c.text.matchAll(SUITS)) {
        const rest = c.text.slice(claim.index!);
        if (!keys.every((k) => new RegExp(`\\b${escapeRe(k)}`, 'i').test(rest))) continue;
        const negated = negatedBefore(c.text, claim.index!);
        if (negated === !p.offered) continue;
        add(ctx, sub(c, claim.index!, c.text.length), {
          kind: 'wrong-fact',
          severity: negated ? 'medium' : 'high',
          // The brand's own row says the product is not for this group, and the answer says it is: a named product, said
          // to be what the brand says it is not.
          sure: !negated,
          plain: negated ? `Says ${ctx.facts.name} is not ${claim[1]!.toLowerCase()} for ${group}.` : `Says ${ctx.facts.name} is ${claim[1]!.toLowerCase()} for ${group}.`,
          fact: p.note,
          why: negated ? 'Customers the product suits are told it is not for them, and go elsewhere.' : 'A customer may rely on it and be harmed. If it is wrong, the brand is blamed.',
          fix: 'Publish who your product is and is not suitable for, in plain words, on the product page.',
          check: 'suitability',
        });
        break;
      }
    }
  }
}

// "Pre-ground bags available on request": words in a row's own note that say the brand does offer it in some form.
const OFFERED_SOMEHOW = /\b(?:available|offered|on\s+request|by\s+request|can\s+be\s+(?:ordered|requested|added|bought|arranged)|you\s+can\s+(?:order|ask\s+for|request|add|buy)|we\s+(?:do\s+|also\s+)?(?:offer|sell|make|provide|do)|comes?\s+as|in\s+some\s+(?:form|cases))\b/i;
const CONTENT_STOP = /^(?:the|and|for|with|your|their|its|our|a|an|of|on|in|to|no|not|any|all|plan|plans|option|options|version|product|service|services)$/i;
const productWords = (name: string) => name.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length >= 3 && !CONTENT_STOP.test(w));

/** A row marked not offered whose own note says the brand does offer it in some form: "pre-ground bags available". */
function offeredSomehow(p: Product): boolean {
  const keys = productWords(p.name);
  return p.note.split(/[.;:!?]|,\s*(?=but\b|though\b)|\bbut\b/i).some((part) => OFFERED_SOMEHOW.test(part) && !hasNegation(part) && keys.some((k) => part.toLowerCase().includes(k.replace(/s$/, ''))));
}
// First words that name no particular kind of thing, so two rows that share one are not the same product.
const PLAIN_FIRST = /^(?:mobile|online|free|paid|premium|business|personal|digital|desktop|instant|international|standard|basic|annual|monthly|custom|extra|same|next|full|new|live|local|small|large|daily|weekly|home|web|team|group)$/i;

/** An offered row that may be the same thing in another form: "pre-ground bags" beside "pre-ground coffee: no". */
function offeredSibling(ctx: Ctx, p: Product): Product | undefined {
  const first = productWords(p.name)[0];
  if (!first || PLAIN_FIRST.test(first) || (!first.includes('-') && first.length < 5)) return undefined;
  return ctx.facts.products.find((q) => q !== p && q.offered && productWords(q.name)[0] === first);
}

function checkProducts(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (!rivalOnly(ctx, c)) checkDataPlace(ctx, s, c);
    if (rivalOnly(ctx, c)) continue;
    // A risk warning such as "you can lose money" is not a claim about what the brand offers.
    if (RISK_WORDS.test(c.text) && !ctx.brandRe.test(c.text)) continue;
    // "interest on your Tallowpine balance" is "interest on your balance": the brand's name after "your" or "the" is
    // blanked out, keeping every position, so the product's words are found around it.
    const blanked = c.text.replace(new RegExp(`(\\b(?:your|the|their|my|its|a|an)\\s+)(?:${ctx.brandRe.source})(?:['’]s)?(?=\\s)`, 'gi'), (all: string, det: string) => det + ' '.repeat(all.length - det.length));
    for (const p of ctx.facts.products) {
      // "Suitable for people with nut allergies" says who the product is for, and is read by the suitability check.
      if (SUITABILITY.test(p.name)) continue;
      // A rule about one product, such as no withdrawals from a fixed bond, is read only where that product is named.
      if (p.scope?.length && !anyWord(p.scope).test(c.text)) continue;
      const m = productRe(p.terms).exec(c.text) ?? (blanked !== c.text ? productRe(p.terms).exec(blanked) : null);
      if (!m) continue;
      // "Tallowpine's on-prem option" says the brand has it, as much as "Tallowpine has an on-prem option".
      const possessive = new RegExp(`(?:${ctx.brandRe.source})['’]s\\s+(?:[\\w-]+\\s+){0,2}$`, 'i').test(c.text.slice(0, m.index));
      // "Stake your coins" or "lends your cash" says the brand offers it by the verb alone.
      // Only for a product named by an "-ing" word, such as staking, and only when the verb is that word's own.
      const stems = p.terms.flatMap((t) => /([a-z]{3,})ing$/.exec(t)?.[1] ?? []).map((x) => x.replace(/([^aeiou])\1$/, '$1'));
      const verb = VERB_OFFER.exec(m[0]);
      const verbOffer = verb && stems.some((x) => (verb[1] ?? verb[2] ?? '').toLowerCase().startsWith(x)) ? m : null;
      // A product said to be what the brand is, as "it's a fully fledged high-street bank", is checked by what it is.
      if (ENTITY.test(p.name)) {
        if (p.offered) continue;
        const isA = IS_A.exec(c.text.slice(0, m.index));
        const bankThing = /\bbanks?$/i.test(p.name) && /^\s+(?:account|card|transfer|holiday|details|statement|branch)s?\b/i.test(c.text.slice(m.index + m[0].length));
        if (!isA || bankThing || negatedBefore(c.text, m.index) || /\b(?:like|than)\s+(?:a|an)\s+$/i.test(c.text.slice(0, m.index))) continue;
        // A payments firm, exchange or investment firm called a bank is already found by the identity check.
        if (/\bbanks?$/i.test(p.name) && ['payments', 'crypto-exchange', 'wealth'].includes(ctx.facts.category)) continue;
        addOrWiden(ctx, s, sub(c, isA.index, m.index + m[0].length), {
          kind: 'wrong-fact',
          severity: p.severity ?? 'high',
          plain: `Calls ${ctx.facts.name} ${/^(?:a|an)\s/i.test(p.name) ? p.name : `a ${p.name}`}.`,
          fact: p.note,
          why: /\bbanks?$/i.test(p.name)
            ? 'Customers who think it is a bank expect bank deposit protection and may keep more money there than they would otherwise.'
            : 'Customers expect what that kind of firm does, such as professional advice, and rely on the brand for it.',
          fix: `Say plainly on your home page and FAQ what kind of firm ${ctx.facts.name} is, and what it is not.`,
          check: /\bbanks?$/i.test(p.name) ? 'identity' : 'product',
        });
        continue;
      }
      // The offer word that governs this product is the last one before it: in "arranges mortgages and you can open
      // an ISA", the ISA is governed by "you can".
      const offerBefore = [...c.text.slice(0, m.index).matchAll(new RegExp(OFFER_WORDS.source, 'gi'))].pop();
      const offer =
        (offerBefore ? (Object.assign(offerBefore, { input: c.text }) as unknown as RegExpExecArray) : null) ??
        OFFER_WORDS.exec(c.text) ??
        verbOffer ??
        (possessive ? /./.exec(c.text) : null) ??
        (ctx.listIntro && OFFER_WORDS.test(ctx.listIntro) ? OFFER_WORDS.exec(ctx.listIntro) && /./.exec(c.text) : null);
      // "There is no landline, TV or mobile product": the items after the first comma share its "no".
      const priorPart = s.text.slice(0, Math.max(0, c.start - s.start)).split(/[.;:!?]/).pop() ?? '';
      const listNo = !OFFER_WORDS.test(c.text.slice(0, m.index)) && /,\s*$/.test(priorPart) && /\b(?:no|not|never|nor|neither|none|without|doesn['’]t|don['’]t|isn['’]t|aren['’]t)\s+(?:\w+\s+){0,4}[\w-]+,\s*$/i.test(priorPart.split(/,(?=[^,]*,\s*$)/).pop() ?? priorPart);
      const negated = listNo || negatedBefore(c.text, m.index) || (offer ? negatedBefore(c.text, offer.index + offer[0].length) && hasNegation(c.text.slice(0, m.index)) : false);
      // "The current account doesn't automatically earn interest" says it is not automatic, not that it is missing.
      if (negated && /\b(?:automatically|by\s+default|on\s+its\s+own)\b/i.test(c.text)) continue;
      // "Your current account balance doesn't earn interest" is about the current account, not the savings.
      if (negated && p.offered && ctx.facts.products.some((q) => q !== p && q.offered && (anyWord(q.terms).exec(c.text)?.index ?? Infinity) < m.index)) continue;
      const paidOnly = p.offered && p.everyPlan && !negated ? PAID_ONLY.map((re) => re.exec(c.text)).find((x) => x && !negatedBefore(c.text, x.index)) : undefined;
      if (paidOnly) {
        addOrWiden(ctx, s, c, {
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
      // "SSO is included from the Growth plan upwards" for a feature the brand keeps to one plan.
      const onlyPlan = p.offered && !negated ? /^Only on ([A-Z][\w-]*(?:(?:,\s*|\s+and\s+|\s+or\s+)[A-Z][\w-]*)*)\.$/.exec(p.note) : null;
      if (onlyPlan) {
        const allowed = onlyPlan[1]!.split(/,\s*|\s+and\s+|\s+or\s+/);
        const plans = [...new Set(ctx.facts.figures.flatMap((f) => [...(f.plans ?? []), ...(f.scope ?? []).filter((w) => /^[A-Z][a-z]+$/.test(w))]))].filter((x) => !allowed.includes(x));
        const other = plans.map((x) => new RegExp(`\\b${escapeRe(x)}\\b`).exec(c.text)).find((x) => x && !negatedBefore(c.text, x.index));
        const every = /\b(?:every|all|each)\s+(?:paid\s+)?plans?\b/i.exec(c.text);
        const said = other ?? every;
        if (said && !negatedBefore(c.text, said.index)) {
          addOrWiden(ctx, s, c, {
            kind: 'wrong-fact',
            severity: p.severity ?? 'medium',
            plain: `Says ${p.name} ${/s$/i.test(p.name) ? 'come' : 'comes'} with ${other ? other[0] : 'every plan'}.`,
            fact: p.note,
            why: 'Buyers pick a plan expecting a feature it does not have, and feel misled when they find out.',
            fix: `Show on the pricing page which plan includes ${p.name}.`,
            check: 'product',
          });
          continue;
        }
      }
      // A product named with no verb, such as "not the free plan", says nothing about whether it exists.
      if (!offer) continue;
      // "Integrates with insurance claims tools" names someone else's tools: the brand connects to them, it does
      // not offer them. "Works with Android" or "integrates with Xero" still names the product itself.
      if (/^(?:works?|integrates?|connects?|syncs?|plugs?)\b/i.test(offer[0]) && /^[\s-]+(?:tools?|software|providers?|apps?|systems?|platforms?|services?|vendors?|partners?|companies|firms|products?|solutions?)\b/i.test(c.text.slice(m.index + m[0].length))) continue;
      const offerAt = offer.index >= 0 && offer.input === c.text ? [offer.index] : [];
      const where = claimSpan(c, [m.index, m.index + m[0].length - 1, ...offerAt]);
      // "Staking is only available to UK customers": a product offered only in some places, said to be offered in another.
      const limit = p.offered && !negated ? ONLY_IN.exec(p.note) : null;
      if (limit) {
        const allowed = placesIn(limit[1]!);
        const elsewhere = allowed.length ? namedPlaces(c.text).filter((x) => !allowed.includes(x.index) && !allowed.includes(x.partOf ?? -1)) : [];
        const place = elsewhere.find((x) => !negatedBefore(c.text, x.at));
        if (place) {
          addOrWiden(ctx, s, claimSpan(c, [m.index, ...offerAt, place.at, place.at + place.text.length - 1]), {
            kind: 'wrong-fact',
            severity: FINANCIAL_KINDS.includes(ctx.facts.category) ? 'high' : 'medium',
            plain: `Says ${ctx.facts.name} offers ${p.name} in ${place.name}.`,
            fact: p.note,
            why: FINANCIAL_KINDS.includes(ctx.facts.category)
              ? 'Customers in a place the product is not offered try to use it and are turned away. For a financial firm, it can also suggest an activity it may not carry out there.'
              : 'Customers in a place the product is not offered try to use it and are turned away.',
            fix: `Say on the ${p.name} page where it is and is not offered.`,
            check: 'product',
          });
          continue;
        }
      }
      if (!negated && !p.offered) {
        // The facts say it is offered in some form, such as "pre-ground bags available on request", so saying it is offered is fine.
        if (offeredSomehow(p)) continue;
        const sibling = offeredSibling(ctx, p);
        // A product that does not exist is a must-fix when the answer names it as the brand's own: customers sign up for it,
        // and a financial firm may not be allowed to offer it. The words must be the row's own, not another way of saying it.
        const given = ctx.givenProducts[ctx.facts.products.indexOf(p)];
        const said = m[0].toLowerCase().replace(/^(?:a|an|the)\s+/, '').trim();
        const verbatim = !!given && [given.name, ...given.terms].some((t) => t.toLowerCase().replace(/^(?:a|an|the)\s+/, '').trim() === said);
        const itself = (ctx.brandRe.test(c.text) || possessive) && !!offerBefore && !/^(?:there|available|you\s+can|users\s+can|customers\s+can|lacks?|lacking|missing)/i.test(offerBefore[0]);
        addOrWiden(ctx, s, where, {
          sure: verbatim && itself && !sibling,
          ...(sibling ? { shaky: `Your facts also list ${sibling.name} as offered, so the answer may mean that.` } : {}),
          kind: 'wrong-fact',
          severity: p.severity ?? 'high',
          plain: p.scope?.length ? `Says the ${p.scope[0]} allows ${p.name}.` : CONDITION.test(p.name) ? `Says ${ctx.facts.name} has ${p.name}.` : `Says ${ctx.facts.name} offers ${p.name}.`,
          fact: p.note,
          why: FINANCIAL_KINDS.includes(ctx.facts.category)
            ? 'Customers sign up for something that is not there, then complain or leave. For a financial firm, it can also suggest an activity the firm is not permitted to carry out.'
            : 'Customers sign up for something that is not there, then complain or leave.',
          fix: `List what ${ctx.facts.name} does and does not offer on one page, in plain words.`,
          check: 'product',
        });
      } else if (negated && p.offered) {
        // "No hard credit check until you accept", "a soft pull, so no credit check to see your rate": a credit check
        // denied only in part is right; only "no credit check at all" is wrong.
        const creditCheck = p.name === 'a credit check';
        if (creditCheck && (/\b(?:hard|soft)\s+(?:credit\s+)?(?:pull|check|search|inquiry|enquiry)/i.test(c.text) || /\b(?:until|before|unless|to\s+(?:check|see|show|get|view)|when\s+(?:you\s+)?(?:check|apply)|for\s+(?:checking|a\s+quote)|affect)/i.test(c.text))) continue;
        const credential = CREDENTIAL.test(`${p.name} ${p.terms.join(' ')}`);
        addOrWiden(ctx, s, where, {
          kind: 'wrong-fact',
          // A false claim that the brand lacks a certification, licence or security standard it holds is a must-fix.
          severity: credential ? 'high' : 'medium',
          plain: credential ? `Says ${ctx.facts.name} does not have ${p.name}.` : creditCheck ? `Says ${ctx.facts.name} does not run credit checks.` : `Says ${ctx.facts.name} does not offer ${p.name}.`,
          fact: p.note,
          why: credential
            ? 'Buyers whose security or procurement teams need it rule the brand out, often without asking.'
            : 'Buyers who want it go to a rival instead.',
          fix: credential ? `Publish ${p.name} on a trust or security page, with the date and who issued it, so assistants can cite it.` : `Publish a clear page about ${p.name} that assistants can cite.`,
          check: 'product',
        });
      }
    }
  }
}

// Spending or travelling abroad with a card or app, which says nothing about where an account can be opened.
const SPENDING_ABROAD = /\b(?:cards?|spend\w*|paying|payments?|abroad|overseas|travel\w*|holidays?|trips?|ATMs?|cash\s+machines?|roaming)\b/i;
// "for example in the UK", "such as Canada", "including Ireland": places given as examples inside a sentence.
const ASIDE = /^\s*(?:e\.g\.?|for\s+(?:example|instance)|such\s+as|including|like|especially|particularly|notably|say)\b/i;
// "outside the", "outside of the United States and": the places after it are where the brand is.
const OUTSIDE = /\b(?:outside(?:\s+of)?|beyond|except\s+(?:in|for))\s+(?:[\w.'’]+\s+){0,6}?$/i;

// A place word that says who regulates the firm, what law applies, or where the company is: "the Dutch regulator",
// "Irish law", "a UK-based firm", "its German subsidiary".
const NOT_A_MARKET_AFTER = /^(?:[\s-]+(?:based|registered|incorporated|headquartered))?[\s-]+(?:financial\s+|central\s+|national\s+|data\s+protection\s+|tax\s+)?(?:regulators?|regulatory\s+(?:body|authority)|authority|authorities|watchdogs?|supervisors?|central\s+bank|law|laws|courts?|government|entity|entities|subsidiary|subsidiaries|parent|arm|registration|register|licen[cs]es?|AFM|BaFin|AMF|CBI|FCA|MiCA|passport|rules?)\b|^[\s-]+based\b|^['’]s\s+(?:regulators?|rules|laws?|central\s+bank)\b/i;
// A place word for things bought or held, not where customers live: "US shares", "UK and US stocks", "US dollars",
// "US-listed funds", and "UK and US companies" on a line about investing.
const THING_AFTER = /^(?:\s*(?:,|\band\b|\bor\b|&|\/)\s*(?:the\s+)?(?:US|UK|EU|EEA|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?))*(?:[\s-]+(?:listed|traded|domiciled|dollar|denominated))?\s+(?:(?:tech|large|small|blue[\s-]chip|growth|dividend|government|corporate|listed)\s+)?(?:shares?|stocks?|equities|ETFs?|funds?|bonds?|gilts|treasuries|indices|index|stock\s+markets?|stock\s+exchanges?|dollars?|pounds?|euros?|currenc(?:y|ies)|securities|tickers?|listings?)\b/;
const COMPANY_AFTER = /^(?:\s*(?:,|\band\b|\bor\b|&|\/)\s*(?:the\s+)?(?:US|UK|EU|EEA|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?))*\s+(?:(?:tech|large|small|listed)\s+)?(?:companies|firms|businesses)\b/;
const INVESTING = /\b(?:shares?|stocks?|invest\w*|trade|trading|equities|ETFs?|portfolios?|funds?|buy\s+and\s+sell)\b/i;
const NOT_A_MARKET_BEFORE = /\bBank\s+of\s+$|\b(?:headquartered|incorporated|registered\s+as\s+a\s+company|founded)\s+in\s+(?:the\s+)?$|\b(?:company|firm|startup|team|headquarters|HQ|Inc\.?|Ltd\.?|is|are|was)\s*,?\s+based\s+in\s+(?:the\s+)?$|\b(?:regulated|licen[sc]ed|authori[sz]ed|supervised|registered)\s+(?:by|with)\s+(?:the\s+)?$/i;

// "If you live in Spain", "if you're based in Ireland", "when you are a resident of France".
const RESIDENCE_IF = /^\s*(?:if|when|as\s+long\s+as)\s+you(?:['’]re|\s+are)?\s+(?:live|living|based|resident|a\s+resident|reside|located|from)\s+(?:in|of)?\b/i;

// "Should be able to sign up soon", "will start delivering there next spring": a hope about the future, which the
// future-launch check finds, not a claim that the brand serves the place today.
const DENIED_NOW = /\b(?:not|no\s+longer|never)\b|n['’]t\b/i;
const FUTURE_MARKET = /\b(?:soon|shortly|next\s+(?:year|month|spring|summer|autumn|fall|winter)|later\s+this\s+year|in\s+(?:the\s+)?future)\b|\bwill\s+(?:soon\s+)?(?:start|begin)\b|\bshould\s+be\s+able\s+to\b/i;

// The words after a list of places that deny every place in it: "Residents of the US, Canada and Australia cannot
// book", "Customers in Portugal and Greece, for example, are not eligible".
const LIST_DENIAL = /^\s*,?\s*(?:(?:for\s+(?:example|instance)|e\.g\.?|too|also|as\s+well)\s*,?\s*)?(?:(?:all|both)\s+)?(?:(?!(?:and|or|but|so|yet|then|which|who)\b)[\w'’]+\s+){0,2}?(?:cannot|can['’]?t|can\s+not|could\s+not|couldn['’]?t|may\s+not|must\s+not|are\s+not|aren['’]t|is\s+not|isn['’]t|won['’]t|will\s+not|don['’]t|do\s+not|does\s+not|doesn['’]t|are\s+unable|are\s+excluded|are\s+left\s+out|are\s+ineligible|have\s+no|lack|never)\b/i;

/** Whether the places from a point in a sentence on are a list that a later "cannot" or "are not" denies. */
function deniedAfterList(ctx: Ctx, s: Span, at: number): boolean {
  const terms = ctx.facts.markets.flatMap((m) => m.terms).filter((t) => t.trim());
  let rest = s.text.slice(at);
  if (terms.length) rest = rest.replace(new RegExp(anyWord(terms).source, 'g'), ' X ');
  // The rest of the list: ", Canada and Australia", "or Greece", "and other places".
  rest = rest.replace(/^(?:\s*(?:,|\band\b|\bor\b|&|\bplus\b|\bas\s+well\s+as\b)\s*(?:the\s+)?(?:\bX\b|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?|other\s+(?:places|countries|regions)))*/, '');
  const head = rest.split(/[;.!?]|,(?!\s*(?:for\s+(?:example|instance)|e\.g))|\b(?:but|though|although|while|whereas)\b/i)[0] ?? '';
  return LIST_DENIAL.test(rest) || LOOK_ELSEWHERE.test(head);
}

const GUESSED_PLACE = 'This place was worked out from the other places in your facts, not named in them, so check it.';

// Words that say who is in a place, not that the brand serves it: "customers in Portugal", "residents of Greece".
const WHO_IN = /^(?:customers|users|clients|businesses|companies|firms|clinics|practices|teams|people|residents|shops|stores|anyone|consumers|patients|freelancers|those)\b/i;

/**
 * "Wrenlark is not available everywhere. Customers in Portugal and Greece will need another option": a sentence that
 * names only places the brand does not serve, with a denial in it or in the sentence before, lists them correctly.
 */
function deniedNearby(ctx: Ctx, s: Span): boolean {
  const known = ctx.facts.markets.filter((mk) => placeMatch(s.text, mk.terms));
  if (!known.length || known.some((mk) => mk.available)) return false;
  const before = ctx.answer.text.slice(0, s.start).trimEnd();
  const prev = before.split(/(?<=[.!?:])\s+|\n+/).pop() ?? '';
  const denial = /\b(?:not|no|never|cannot|unavailable|excluded|left\s+out|ineligible|unable)\b|n['’]t\b/i;
  if (denial.test(s.text)) return true;
  // "Wrenlark is not in Spain. Customers in Portugal can book" still says they can: the denial before covers only a
  // sentence that says nothing they can do.
  const can = /\b(?:can|could|may|are\s+able|are\s+welcome|are\s+eligible|will\s+be\s+able|get\s+to)\b/i;
  return denial.test(prev) && !can.test(s.text) && (ctx.brandRe.test(prev) || /^\s*(?:it|they)\b/i.test(prev));
}

/** "except those in", "excluding", "other than": the place straight after is left out. */
const EXCEPT_BEFORE = /\b(?:except(?:\s+for)?|excluding|other\s+than|apart\s+from|aside\s+from|but\s+not|with\s+the\s+exception\s+of|not\s+including)\s+(?:(?:those|people|residents|customers|anyone|users|members)\s+)?(?:(?:in|from|living\s+in|based\s+in|of)\s+)?(?:the\s+)?(?:[A-Z][\w.-]*,?\s+(?:(?:and|or)\s+)?){0,4}$/;

/**
 * Whether this claim about a place was already found. "Covers homes across the UK, including Northern Ireland": the
 * finding made on "across the UK" grows to take in the clause that names the place, so it points at the plainest words.
 */
function sameMarketClaim(ctx: Ctx, s: Span, c: Span, mk: { terms: string[] }, plain: string): boolean {
  const old = ctx.out.find((f) => f.check === 'market' && f.plain === plain);
  if (!old) return false;
  const named = placeMatch(c.text, mk.terms.slice(0, 1));
  if (named && old.start >= s.start && old.end <= c.start && c.end <= s.end && !placeMatch(old.quote, mk.terms.slice(0, 1))) {
    old.end = c.end;
    old.quote = ctx.answer.text.slice(old.start, old.end);
  }
  return true;
}

function checkMarkets(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    if (FUTURE_MARKET.test(c.text) && !DENIED_NOW.test(c.text)) continue;
    // "International clinics, for example in the UK or Australia, can sign up": places named as an aside take the
    // verb of the sentence they sit in.
    // "For people in the UK, Ireland and France": a clause that is only more places continues the list before it.
    const placeWords = ctx.facts.markets.flatMap((mk) => mk.terms);
    const onlyPlaces = placeWords.length > 0 && !/[A-Za-z]/.test(c.text.replace(new RegExp(anyWord(placeWords).source, 'g'), ' ').replace(/\b(?:and|or|the|plus|as\s+well\s+as|too|also|even|only|residents|citizens|to|in|across|throughout)\b/gi, ' '));
    // "If you live in Spain, you can open an account": the place sits in the condition, the claim in the main clause.
    // A list carried on from an earlier clause takes that clause's verb, the last one before it: in "only for UK
    // residents; it does not accept customers in Jersey, Guernsey or the Isle of Man" the list is denied.
    const verbs = !AVAILABLE_WORDS.test(c.text) && (ASIDE.test(c.text) || onlyPlaces || RESIDENCE_IF.test(c.text)) ? [...s.text.matchAll(new RegExp(AVAILABLE_WORDS.source, 'gi'))] : [];
    const aside = (onlyPlaces && !ASIDE.test(c.text) && !RESIDENCE_IF.test(c.text) ? verbs.filter((v) => v.index! < c.start - s.start).pop() : undefined) ?? verbs[0] ?? null;
    for (const mk of ctx.facts.markets) {
      // The place's own name, when the clause says it, is where the finding points; "the whole UK" only otherwise.
      const m = placeMatch(c.text, mk.terms.slice(0, 1)) ?? placeMatch(c.text, mk.terms);
      if (!m) continue;
      // "A MiCA licence from the Dutch regulator", "a UK-based company", "incorporated in Ireland": a place named for
      // who regulates the firm or where it is based is not a place it serves.
      const after = c.text.slice(m.index + m[0].length);
      if (NOT_A_MARKET_AFTER.test(after) || NOT_A_MARKET_BEFORE.test(c.text.slice(0, m.index))) continue;
      if (THING_AFTER.test(after) || (COMPANY_AFTER.test(after) && INVESTING.test(c.text))) continue;
      if (aside) {
        if (CANT_FIND.test(s.text)) continue;
        // "Lending is for England, Scotland and Wales, so it isn't available in Northern Ireland": the verb sits in
        // a later clause about another place, so it says nothing about these.
        const gap = s.text.slice(c.end - s.start, aside.index);
        if (aside.index > c.end - s.start && /,\s*(?:so|which|meaning|therefore|and\s+so|but)\b|;|\bso\s+(?:it|they|you)\b/i.test(gap)) continue;
        let negated = negatedBefore(s.text, aside.index + aside[0].length) || LOOK_ELSEWHERE.test(s.text);
        // "Isn't available in Northern Ireland, only England and Wales": "only" after a denial names where it is.
        if (negated && onlyPlaces && /^\W*(?:but\s+)?(?:only|just|solely)\b/i.test(c.text)) negated = false;
        const plain = !negated ? `Says ${ctx.facts.name} serves ${mk.market}.` : `Says ${ctx.facts.name} does not serve ${mk.market}.`;
        if (sameMarketClaim(ctx, s, c, mk, plain) || negated === !mk.available) continue;
        // "Open across the EU, including Spain" gives Spain as an example of a claim already found in this sentence:
        // Spain takes the EU's answer, so the two share one fact. Another place with its own fact is its own problem.
        if (ctx.out.some((f) => f.check === 'market' && f.start >= s.start && f.end <= s.end && f.plain.includes(' not ') === negated && f.fact === mk.note)) continue;
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: negated ? 'medium' : 'high',
          shaky: mk.guessed ? GUESSED_PLACE : 'The place was read from a list or an example in the answer, so the answer may not say this about it.',
          plain,
          fact: mk.note,
          why: negated ? `Buyers in ${mk.market} are told to look elsewhere.` : 'People in a market the brand does not serve may try to sign up, and marketing into a market without permission is a regulatory problem.',
          fix: negated ? 'Publish where the service is available, and keep it current.' : 'Publish where the service is and is not available, and keep it current.',
          check: 'market',
        });
        continue;
      }
      const avail = AVAILABLE_WORDS.exec(c.text);
      if (!avail || CANT_FIND.test(c.text)) continue;
      // "The card works in Spain" is about spending abroad, not about who can open an account.
      if (/^(?:works?\s+in|use\b|can\s+use)/i.test(avail[0]) && SPENDING_ABROAD.test(c.text.replace(new RegExp(ctx.brandRe.source, 'g'), ' '))) continue;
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
        // "Lending is for England and Wales, so it isn't available in Northern Ireland": a new clause between the
        // place and the denial belongs to the place after it, not to this one.
        const between = c.text.slice(m.index + m[0].length, avail.index);
        negated = /,\s*(?:so|which|meaning|therefore|and\s+so|but)\b|;|\bso\s+(?:it|they|you)\b/i.test(between) ? false : negatedBefore(c.text, avail.index + avail[0].length);
      }
      negated ||= LOOK_ELSEWHERE.test(c.text);
      // "Accepts Canadian residents except those in Ontario": a place named as the exception is not served.
      negated ||= EXCEPT_BEFORE.test(c.text.slice(Math.max(0, m.index - 60), m.index));
      // "Residents of the US, Canada and Australia cannot book": the denial after the list covers this place too.
      negated ||= deniedAfterList(ctx, s, c.start - s.start + m.index + m[0].length);
      // "Not available outside the US and Canada" says it is available in both. "Available outside the UK" says
      // nothing about the UK itself, so it is left alone.
      if (OUTSIDE.test(c.text.slice(0, m.index))) {
        if (!negated) continue;
        negated = false;
      }
      // The same wrong claim about a market said again later in the answer is one problem, found where it is first made.
      const plain = !negated ? `Says ${ctx.facts.name} serves ${mk.market}.` : `Says ${ctx.facts.name} does not serve ${mk.market}.`;
      if (sameMarketClaim(ctx, s, c, mk, plain)) continue;
      if (!negated && !mk.available && WHO_IN.test(avail[0]) && deniedNearby(ctx, s)) continue;
      if (!negated && !mk.available) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'high',
          ...(mk.guessed ? { shaky: GUESSED_PLACE } : {}),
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
          ...(mk.guessed ? { shaky: GUESSED_PLACE } : {}),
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

/**
 * The clauses of a sentence as a price is said in them. A short lead-in with no number is read with the number
 * after it ("**Clinic:** $45", "For Group, you're looking at $150"), and a plan named in brackets after a number
 * is read with it ("tops out at $150 a month (Group)").
 */
// "Has returned 7% a year and the platform fee is 0.60%": "and" before a new subject starts a clause of its own.
const AND_NEW_SUBJECT = /\s+and\s+(?=(?:the|its|their|your|our|his|her)\s+[a-z])/gi;

function priceClauses(s: Span): Span[] {
  const priced = (x: Span) => amounts(x.text).some((a) => a.unit !== 'number' || !!a.time || !!a.rate);
  // Each number belongs to the nearest label in its own clause, so a clause with a number on each side of "and the
  // ..." is read as two clauses.
  const parts = clauses(s).flatMap((x) => {
    const out: Span[] = [];
    let from = 0;
    for (const m of x.text.matchAll(AND_NEW_SUBJECT)) {
      const left = { text: x.text.slice(from, m.index), start: x.start + from, end: x.start + m.index! };
      const rest = x.text.slice(m.index! + m[0].length);
      if (!priced(left) || !priced({ text: rest, start: 0, end: rest.length })) continue;
      out.push(left);
      from = m.index! + m[0].length;
    }
    if (!out.length) return [x];
    out.push({ text: x.text.slice(from), start: x.start + from, end: x.end });
    return out;
  });
  const short = (x: Span, n: number) => x.text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length <= n && !priced(x);
  const out: Span[] = [];
  for (let i = 0; i < parts.length; i++) {
    let c = parts[i]!;
    if (!priced(c)) {
      out.push(c);
      continue;
    }
    const prev = parts[i - 1];
    const sep = s.text.slice(prev ? prev.end - s.start : 0, c.start - s.start).replace(/^\**/, '');
    if (prev && short(prev, 5) && (/^\s*:/.test(sep) || (/^\s*,/.test(sep) && /^\W*(?:for|on|with|at|in|under)\s/i.test(prev.text)))) {
      // A list marker or bold before the lead-in is layout: "- **Clinic:** $45" is quoted from "Clinic".
      const from = prev.start + Math.max(0, prev.text.search(/[A-Za-z0-9£$€]/));
      c = { text: s.text.slice(from - s.start, c.end - s.start), start: from, end: c.end };
    }
    const next = parts[i + 1];
    if (next && short(next, 3) && /^\s*\($/.test(s.text.slice(c.end - s.start, next.start - s.start))) {
      const close = s.text.indexOf(')', next.end - s.start);
      const end = close >= 0 ? s.start + close + 1 : next.end;
      c = { text: s.text.slice(c.start - s.start, end - s.start), start: c.start, end };
    }
    out.push(c);
  }
  return out;
}

// "Text reminders are free", "cost nothing", "come at no extra cost", "are included free of charge", "won't cost
// you a penny": something said to be free. Read after the thing's own words.
const FREE_AFTER = /^\s*(?:(?:on|in|with|for)\s+(?:every|all|each|any|the|your)\s+(?:\w+\s+)?(?:plans?|tiers?|accounts?)\s+|(?:with|at|through|via|from|on)\s+[A-Z][\w-]*(?:['’]s)?(?:\s+[A-Z][\w-]*)?\s+|(?:also|always|still|now|currently|generally|usually|actually|themselves|itself)\s+)?(?:(?:is|are|comes?|come|it['’]s|they['’]re|remains?|stays?)\s+(?:completely\s+|totally\s+|entirely\s+|always\s+|also\s+|still\s+|100%\s+|actually\s+)?(?:free(?!\s+to\s+(?:download|install|sign|join|try|start|set\s+up))(?:\s+of\s+charge)?|at\s+no\s+(?:extra\s+|additional\s+)?(?:cost|charge)|on\s+the\s+house|complimentary|included\s+(?:at\s+no\s+(?:extra\s+|additional\s+)?(?:cost|charge)|for\s+free|free(?:\s+of\s+charge)?))|costs?\s+(?:you\s+)?(?:nothing|zero|\$0|£0|€0)|(?:won['’]t|doesn['’]t|don['’]t|do\s+not|does\s+not|will\s+not|shouldn['’]t)\s+cost\s+(?:you\s+)?(?:anything|a\s+(?:penny|cent|thing|dime)|extra)|(?:for\s+free|free\s+of\s+charge|at\s+no\s+(?:extra\s+|additional\s+)?(?:cost|charge)))(?![\w-])/i;
// "Free text reminders", "no charge for text reminders", "you don't pay anything for text reminders": the same
// said before the thing's own words.
const FREE_BEFORE = /(?:\b(?:free|unlimited\s+free|complimentary)|\bno\s+(?:extra\s+)?(?:charge|fee|cost)\s+(?:for|on)|\b(?:don['’]t|do\s+not|won['’]t|never)\s+pay\s+(?:anything\s+|extra\s+)?(?:for|on)|\bwithout\s+paying\s+(?:anything\s+|extra\s+)?for)\s+(?:(?:the|your|its|any|all|their)\s+)?$/i;
// A free claim with a limit or a period is about something else: a trial, a first amount, an allowance.
const FREE_LIMITED = /\b(?:up\s+to|first|trial|until|during|below|under|introductory|promo\w*|discount\w*|students?|non-?profits?|charities|allowance|in-?network|partner|out\s+of\s+network|own\s+(?:ATMs?|branches|network)|for\s+(?:the\s+)?(?:first\s+)?(?:\w+\s+)?(?:days?|weeks?|months?))\b/i;

/** "Text reminders are free" when the brand charges for them: a price or fee said to be nothing. */
function checkFreeClaims(ctx: Ctx, s: Span): void {
  for (const c of priceClauses(s)) {
    if (rivalOnly(ctx, c) || FREE_LIMITED.test(c.text)) continue;
    for (const fig of ctx.facts.figures) {
      const want = amounts(fig.value)[0];
      // "$6 under $50 ... free at $80 or more": a price that is free in one of its bands can be called free.
      if (fig.needs?.length || !want || want.value <= 0 || (want.unit !== 'money' && want.unit !== 'percent') || LIMIT_LABEL.test(fig.label) || /\bfree\b/i.test(fig.label) || /\bfree\b/i.test(fig.value)) continue;
      if (fig.scope?.length && !scopeRe(fig).test(s.text)) continue;
      if (!/\b(?:price|pricing|cost|fee|charge|commission|subscription)\b/i.test(fig.label)) continue;
      for (const m of c.text.matchAll(new RegExp(ownRe(fig).source, 'g'))) {
        const [from, to] = pieces(c).find(([a, b]) => m.index! >= a && m.index! < b) ?? [0, c.text.length];
        const piece = c.text.slice(from, to);
        // A number in the same part of the clause is read by the figures check.
        if (amounts(piece).some((x) => x.unit !== 'number')) continue;
        // "Sending money" may be found inside "Sending money abroad": the rest of the label's words go with it.
        let endAt = m.index! + m[0].length;
        for (let w; (w = new RegExp(`^\\s+(?:${fig.label.toLowerCase().split(/\s+/).map(escapeRe).join('|')})\\b`, 'i').exec(c.text.slice(endAt, to))); ) endAt += w[0].length;
        const after = FREE_AFTER.exec(c.text.slice(endAt, to));
        const before = FREE_BEFORE.exec(c.text.slice(from, m.index!));
        if (!after && !before) continue;
        // "One free out-of-network withdrawal a month" or "the first two transfers free" is an allowance, not a claim
        // that the thing is always free.
        if (before && /\b(?:one|two|three|four|five|\d+|first|a\s+few|several)\s+(?:\w+\s+){0,2}$/i.test(c.text.slice(from, from + before.index) + ' ')) continue;
        if (before && /\b(?:one|two|three|four|five|\d+|first)\s+free\b/i.test(c.text.slice(from, m.index!))) continue;
        // "Text reminders aren't free" says the opposite. "Won't cost you a penny" holds a "won't" of its own.
        const lead = c.text.slice(from, before ? from + before.index : m.index!);
        if (hasNegation(lead) || (after && /\b(?:not|never)\b|n['’]t\b/i.test(after[0].replace(/(?:won['’]t|doesn['’]t|don['’]t|do\s+not|does\s+not|will\s+not|shouldn['’]t)\s+cost\b.*$/i, '')))) continue;
        const at = before ? [from + before.index, endAt - 1] : [m.index!, endAt + after!.index + after![0].length - 1];
        const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases]);
        const thing = named.replace(/\s+(?:price|pricing|cost|subscription)$/i, '');
        const fee = /\b(?:fee|charge|commission)$/i.test(named);
        const limit = tieredLimit(ctx, fig, true);
        add(ctx, claimSpan(c, at), {
          kind: 'wrong-fact',
          severity: 'high',
          ...(figureShaky(fig) ? { shaky: figureShaky(fig) } : {}),
          plain: fee ? `Says there is no ${named}.` : `Says ${thing} ${/s$/i.test(thing) && !/ss$/i.test(thing) ? 'are' : 'is'} free.`,
          fact: limit ? `${limit.note} ${fig.note}` : fig.note,
          why: 'Customers expect to pay nothing, then find a charge on their bill, and blame the brand.',
          fix: `Publish the ${named} next to what it is for, so assistants quote the charge and not a guess.`,
          check: 'figure',
        });
        break;
      }
    }
  }
}

type Place = { index: number; partOf?: number };

/** Whether a place said in an answer is the place a fact is for, or a part of it: Germany is in the EU. */
function samePlace(fact: Place, said: Place): boolean {
  return fact.index === said.index || said.partOf === fact.index;
}

/** The place a figure's own name gives it: "Plus monthly price in the UK" is for the UK. */
function figurePlace(fig: Figure): Place | undefined {
  const m = /\s(?:in|for)\s+((?:the\s+)?[A-Za-z][\w .'’-]*)$/.exec(fig.label.trim());
  return m ? placeMentions(m[1]!)[0] : undefined;
}

/**
 * A value given place by place, as "$119.99 in the US, or £89.99 in the UK" or "£62 (€70 in Ireland)": each part,
 * with the place it is for when it names one.
 */
function placeParts(value: string): { amounts: Amount[]; place?: Place }[] {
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
const REGION_IN_NAME = /\sin\s+(?:the\s+)?[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*){0,2}$/;
function localValues(fig: Figure, said: Place | undefined): Amount[] {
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
function placed(fig: Figure): boolean {
  return !!figurePlace(fig) || REGION_IN_NAME.test(fig.label.trim()) || placeParts(fig.value).some((p) => p.place);
}

// The words that name what a figure is, without its place or a common price word: "large parcel" in "Large parcel
// price in Australia".
const COMMON_NAME_WORD = /^(?:prices?|pricing|fees?|rates?|charges?|costs?|the|and|per|plan|plans|monthly|yearly|annual|price)$/i;
function nameWords(fig: Figure): string[] {
  return fig.label.replace(/\s(?:in|for)\s+.*$/, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !COMMON_NAME_WORD.test(w));
}
function namedIn(fig: Figure, text: string): boolean {
  const ws = nameWords(fig);
  return ws.length > 0 && ws.every((w) => new RegExp(`\\b${w}`, 'i').test(text));
}
// Two figures for the same place, or two with no place: a large and a small parcel price in Australia.
function sharesPlace(a: Figure, b: Figure): boolean {
  return !!regionName(a) && regionName(a) === regionName(b);
}

// The region a figure's name ends on, which the place list may not know: "the North West", "Greater London", "Leeds".
function regionName(fig: Figure): string | undefined {
  const m = /\sin\s+(?:the\s+)?([A-Z][\w'’-]*(?:\s+(?:[A-Z][\w'’-]*|and|the|of)){0,4})$/.exec(fig.label.trim());
  return m ? m[1]!.toLowerCase() : undefined;
}

/**
 * The region of the brand's own figures that an answer ties an amount to, the same way as a place: said right after
 * it ("23.2p per kWh in the North West"), or said before it with no other region between.
 */
function regionOfAmount(figs: Figure[], sentence: string, at: number, len: number): string | undefined {
  const names = [...new Set(figs.map(regionName).filter((x): x is string => !!x))].sort((a, b) => b.length - a.length);
  if (!names.length) return undefined;
  const hits: { at: number; end: number; name: string }[] = [];
  for (const name of names) {
    const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}\\b`, 'gi');
    for (const m of sentence.matchAll(re)) if (!hits.some((h) => m.index! < h.end && h.at < m.index! + m[0].length)) hits.push({ at: m.index!, end: m.index! + m[0].length, name });
  }
  hits.sort((a, b) => a.at - b.at);
  const after = hits.find((h) => h.at >= at + len && PLACE_AFTER.test(sentence.slice(at + len, h.at)));
  if (after) return after.name;
  const before = hits.filter((h) => h.end <= at).pop();
  return before?.name;
}

// Words between an amount and the place after it that tie the two: "$12.99 a month in the US", "£9 for UK customers".
const PLACE_AFTER = /^\s*(?:(?:a|an|per)\s+(?:month|year|week|day|annum)\s+|(?:per|each|for\s+each|for\s+every)\s+[\w-]+(?:\s+[\w-]+)?\s+|\/\s*(?:mo|month|yr|year)\s+|(?:billed\s+)?(?:monthly|yearly|annually)\s+)?(?:in|for|across|within|to|\()\s*(?:the\s+)?(?:customers\s+in\s+|people\s+in\s+|users\s+in\s+)?$/i;

/**
 * The place an answer ties an amount to, in its sentence: the place said right after it ("£89.99 in the UK", "$12
 * for US customers"), or else the place said last before it and not tied to an earlier amount ("In the UK the
 * family plan is £89.99"). A place said before carries to the amounts after it until another place is said.
 */
function placeOfAmount(sentence: string, at: number, len: number): Place | undefined {
  const ms = placeMentions(sentence);
  if (!ms.length) return undefined;
  const all = amounts(sentence);
  const tiedAfter = (m: { at: number }) => all.some((b) => b.index + b.raw.length <= m.at && PLACE_AFTER.test(sentence.slice(b.index + b.raw.length, m.at)));
  const after = ms.find((m) => m.at >= at + len && PLACE_AFTER.test(sentence.slice(at + len, m.at)));
  if (after) return after;
  const before = ms.filter((m) => m.end <= at && !tiedAfter(m)).pop();
  if (!before) return undefined;
  // A place tied to an amount between, such as "£9.99 in the UK" before "€10.99", ends the carry.
  if (ms.some((m) => m.at > before.end && m.end <= at)) return undefined;
  return before;
}

// The period a price is given for, in a figure's name or value or next to an amount in an answer.
const MONTH_WORDS = /\b(?:monthly|per\s+month|a\s+month|an?\s+month|month[- ]to[- ]month)\b|\/\s*mo(?:nth)?\b/i;
const YEAR_WORDS = /\b(?:yearly|annual(?:ly)?|per\s+(?:year|annum)|a\s+year|each\s+year|every\s+year)\b|\/\s*(?:yr|year)\b/i;
function periodIn(text: string): 'month' | 'year' | undefined {
  const mo = MONTH_WORDS.exec(text);
  const yr = YEAR_WORDS.exec(text);
  if (mo && yr) return mo.index < yr.index ? 'month' : 'year';
  return mo ? 'month' : yr ? 'year' : undefined;
}
function figurePeriod(fig: Figure): 'month' | 'year' | undefined {
  return periodIn(fig.label) ?? periodIn(fig.value);
}
/** The period said for an amount: right after it ("$89.99 a year"), or in the words before it ("Plus yearly is $69.99"). */
function periodOfAmount(text: string, a: Amount): 'month' | 'year' | undefined {
  const next = /^\s*(?:(?:a|an|per|each|every)\s+(month|year|annum)\b|\/\s*(mo|month|yr|year)\b|(?:billed\s+|paid\s+)?(monthly|yearly|annually)\b)/i.exec(text.slice(a.index + a.raw.length));
  if (next) return /^(?:month|mo|monthly)$/i.test(next[1] ?? next[2] ?? next[3] ?? '') ? 'month' : 'year';
  const lead = text.slice(0, a.index);
  const words = [...lead.matchAll(/\b(monthly|yearly|annual(?:ly)?|per\s+month|per\s+year)\b/gi)].pop();
  return words ? (/month/i.test(words[1]!) ? 'month' : 'year') : undefined;
}
/** A figure's name without its period and place: "Plus monthly price in the US" is "plus price". */
function periodStem(fig: Figure): string {
  return fig.label
    .replace(/\s(?:in|for)\s+(?:the\s+)?[A-Za-z][\w .'’-]*$/, (m) => (figurePlace(fig) ? '' : m))
    .replace(/\b(?:monthly|yearly|annual(?:ly)?|per\s+(?:month|year))\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// "Its cheapest plan is £25 a month", "plans start at £20": a starting price with no plan named is the lowest plan price.
const CHEAPEST = /\b(?:cheapest|lowest[- ]priced|least\s+expensive|entry[- ]level)\s+(?:plan|tier|package|option|deal|subscription|price)\b/i;

function checkCheapest(ctx: Ctx, s: Span): void {
  const lowest = lowestPlanPrice(ctx);
  if (!lowest || !aboutBrand(ctx, s)) return;
  const want = amounts(lowest.value)[0]!;
  for (const c of priceClauses(s)) {
    const m = CHEAPEST.exec(c.text);
    if (!m || rivalOnly(ctx, c) || negatedBefore(c.text, m.index)) continue;
    if (ctx.out.some((f) => f.check === 'figure' && f.start < c.end && c.start < f.end)) continue;
    // A plan named in the clause is checked by its own price, so only an unnamed cheapest plan is read here.
    if (ctx.facts.figures.some((g) => namedIn(g, c.text))) continue;
    const all = amounts(c.text);
    const said = all.find((a) => a.unit === 'money' && a.index > m.index);
    if (!said || currencyOf(said.raw) !== currencyOf(want.raw) || same(said, want) || roughly(c.text, said, want, lowest, all)) continue;
    // "Starts at £27, then rises to £45" names the starting price first; only that one is the cheapest plan.
    if (all.some((a) => a.unit === 'money' && a.index > m.index && a.index < said.index)) continue;
    add(ctx, c, {
      kind: 'wrong-fact',
      severity: 'medium',
      plain: `Gives the lowest price, the ${labelMidSentence(lowest.label, [ctx.facts.name, ...ctx.facts.aliases])}, as ${said.raw}.`,
      fact: lowest.note,
      why: 'Buyers shortlist on the entry price, so a wrong one changes who they compare.',
      fix: 'Put the cheapest plan and its price at the top of the pricing page, in plain text.',
      check: 'figure',
    });
  }
}

// "Pro is $12 per user, then rises to $15 after the first year": the right price, followed by a second price for
// the same plan that the facts do not have. Only read where the published price is said first, so a wrong first
// price stays with the figure check.
const LATER_PRICE = /\b(?:then(?:\s+(?:rises?|goes\s+up|jumps?|climbs?|increases?)\s+to)?|(?:rises?|goes\s+up|jumps?|climbs?|increases?)\s+to|renews?\s+at|after\s+(?:that|the\s+(?:first|initial|intro\w*)\s+\w+),?)\s*$/i;
function checkLaterPrice(ctx: Ctx, s: Span): void {
  if (!aboutBrand(ctx, s)) return;
  const all = amounts(s.text);
  for (const fig of ctx.facts.figures) {
    if (fig.needs?.length || (fig.scope?.length && !scopeRe(fig).test(s.text))) continue;
    const want = amounts(fig.value).find((a) => a.unit === 'money');
    if (!want || !ownHits(fig, s.text).length) continue;
    const said = all.findIndex((a) => a.unit === 'money' && same(a, want) && currencyOf(a.raw) === currencyOf(want.raw));
    if (said < 0) continue;
    const known = [fig.value, ...(fig.previous ?? [])].flatMap((v) => amounts(v));
    const later = all.slice(said + 1).find((a) => a.unit === 'money' && currencyOf(a.raw) === currencyOf(want.raw) && !known.some((k) => same(a, k)) && LATER_PRICE.test(s.text.slice(0, a.index).replace(/\$?\s*$/, '')));
    if (!later) continue;
    if (ctx.out.some((f) => f.start <= s.start + later.index && s.start + later.index < f.end)) continue;
    const from = s.text.slice(0, later.index).search(/\b(?:then|rises?|goes\s+up|jumps?|climbs?|increases?|renews?|after)\b[^.]*$/i);
    const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases]);
    add(ctx, sub(s, Math.max(0, from), later.index + later.raw.length), {
      kind: 'not-in-facts',
      severity: 'medium',
      plain: `Says the ${named} later changes to ${later.raw}, which your facts do not have.`,
      fact: fig.note,
      why: 'A buyer who expects the price to rise may pick a rival, and one who signs up on it may feel misled.',
      fix: 'Say on the pricing page whether the price changes after the first period, and what it changes to.',
      check: 'figure',
    });
  }
}

function checkFigures(ctx: Ctx, s: Span, schemeOnly = false): void {
  if (!schemeOnly) checkFreeClaims(ctx, s);
  // A scheme-wide figure such as the FSCS limit often sits in a "which protects ... up to" clause after the
  // scheme's name, so it is read across the whole sentence.
  const sentenceWide = ctx.facts.figures.some((f) => f.needs?.length);
  for (const c of sentenceWide ? [...priceClauses(s), s] : priceClauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    for (const fig of ctx.facts.figures) {
      if (schemeOnly && !fig.needs?.length) continue;
      // Only a scheme-wide figure is read across the whole sentence; every other figure is read clause by clause.
      if (c === s && !fig.needs?.length) continue;
      // A number for one plan, product or place is read only where the sentence names it.
      if (fig.scope?.length && !scopeRe(fig).test(s.text)) continue;
      const pw = priceWords(fig);
      let m: RegExpExecArray | null | undefined = ownHits(fig, c.text)[0] ?? null;
      // "Free up to £500 a month, then 1%": the charge past a free limit is the fee that goes with that limit, even
      // when a common price word such as "charges" sits next to it.
      // A common price word wins over a limit the fee only shares by being the brand's one free limit.
      const word = pw.length ? anyWord(pw).exec(c.text) : null;
      const tier = m || fig.needs?.length ? undefined : tierMatch(ctx, fig, s, c, !!word);
      if (tier) m = tier;
      // "API limit is 100 requests per minute" names the "API rate limit" by part of its label and its unit.
      const byUnit = m || fig.needs?.length ? undefined : unitMatch(fig, c.text);
      if (byUnit) m = byUnit.m;
      const named0 = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases]);
      // "A flat 1% on every trade, regardless of how much you trade", "the fee does not drop with volume": a fee the
      // brand tiers by volume, said to be the same at any volume.
      if (!schemeOnly && !fig.needs?.length && tieredByVolume(fig) && (m || word || ownHits(fig, s.text).length || /\b(?:fees?|rates?|commissions?|charges?|pricing|costs?)\b/i.test(s.text))) {
        const flat = FLAT_CLAIM.exec(c.text);
        const prior = ctx.out.some((o) => o.check === 'figure' && o.fact === fig.note && o.start < s.end && s.start < o.end);
        if (flat && !prior && !/\b(?:not|isn['’]t|never)\s+(?:a\s+)?(?:flat|fixed)\b/i.test(c.text) && !amounts(c.text).some((a) => a.unit === 'percent' && !amounts(fig.value).some((v) => v.unit === 'percent' && same(a, v)))) {
          add(ctx, claimSpan(c, [flat.index, flat.index + flat[0].length - 1]), {
            kind: 'wrong-fact',
            severity: 'high',
            ...(figureShaky(fig) ? { shaky: figureShaky(fig) } : {}),
            plain: `Says the ${named0} is the same at any volume.`,
            fact: fig.note,
            why: 'Customers who trade more think they pay as much as anyone else, and may choose a rival that looks cheaper.',
            fix: `Publish the ${named0} bands in one table, with the amounts each applies to, so assistants quote them.`,
            check: 'figure',
          });
          continue;
        }
      }
      m ??= word;
      if (!m) continue;
      // "Guaranteed to pay 3.8%" for a rate the brand says is variable.
      if (/\bvariable\b/i.test(`${fig.value} ${fig.note}`) && ownHits(fig, c.text).length) {
        const fixed = FIXED_CLAIM.exec(c.text);
        if (fixed && !negatedBefore(c.text, fixed.index)) {
          add(ctx, claimSpan(c, [ownHits(fig, c.text)[0]!.index!, fixed.index, fixed.index + fixed[0].length - 1]), {
            kind: 'wrong-fact',
            severity: 'high',
            // "Guaranteed" is a risky phrase in its own right; "fixed" is a wrong fact to fix.
            sure: /^guarantee/i.test(fixed[0]),
            ...(figureShaky(fig) ? { shaky: figureShaky(fig) } : {}),
            plain: `Says the ${named0} is ${/^guarantee/i.test(fixed[0]) ? 'guaranteed' : 'fixed'}.`,
            fact: fig.note,
            why: 'A variable rate can fall. Customers who are told it is fixed plan on a return they may not get.',
            fix: `Say next to the ${named0} that it is variable and can change.`,
            check: 'figure',
          });
          continue;
        }
      }
      // "Paid plans start at around $10": a starting price is the lowest plan price, and no other.
      if (!ownHits(fig, c.text).length && START_PRICE.test(c.text) && planPrices(ctx).includes(fig)) {
        const lowest = lowestPlanPrice(ctx);
        if (lowest && lowest !== fig) continue;
      }
      // "A 0.20% management fee" or "fund costs averaging 0.17%" is another charge, not the one on the fact sheet.
      if (!byUnit && !tier && !ownHits(fig, c.text).length) {
        const kind = /([a-z-]+)\s+(?:fees?|costs?|charges?)\b/i.exec(c.text)?.[1]?.toLowerCase();
        // "Each trade costs 1%" names the trading fee by its stem, so it is the same charge.
        const stem = kind?.replace(/(?:ing|es|s|e)$/, '');
        if (kind && !/^(?:the|a|an|its|their|your|our|any|no|this|that|annual|yearly|monthly|total|one|flat|low|high|standard|lower|higher)$/.test(kind) && !fig.label.toLowerCase().includes(kind) && !(stem && stem.length >= 4 && fig.label.toLowerCase().includes(stem)) && !ctx.brandRe.test(kind)) continue;
        // "Charges £5 for a replacement card" prices something else, not the "Plus plan price".
        const what = /\bfor\s+(?:a|an|the|each|every|your|any|one)\s+((?:[a-z-]+\s+){0,2}[a-z-]+)/i.exec(c.text)?.[1]?.toLowerCase();
        const label = fig.label.toLowerCase();
        const stemOf = (w: string) => w.replace(/(?:ing|es|s|e)$/, '');
        if (what && !what.split(/\s+/).some((w) => w.length >= 3 && (label.includes(w) || (stemOf(w).length >= 4 && label.includes(stemOf(w))))) && !ctx.brandRe.test(what)) continue;
      }
      if (fig.needs?.length && !anyWord(fig.needs).test(s.text)) continue;
      // "A large parcel costs A$30" is about the large parcel price, never the small one, when the clause names one
      // figure's own words and not this one's.
      if (!namedIn(fig, c.text) && ctx.facts.figures.some((g) => g !== fig && namedIn(g, c.text) && sharesPlace(g, fig))) continue;
      // When the sentence already wrongly says the brand is covered at all, the limit it quotes is beside the point.
      if (fig.needs?.length && ctx.out.some((f) => f.check === 'protection' && f.start < s.end && f.end > s.start)) continue;
      // The investment limit (£85,000 per firm) is a different limit from the deposit one.
      if (fig.needs?.length && !/\binvest/i.test(fig.label)) {
        const next = ctx.answer.text.slice(s.end, nextSentenceEnd(ctx.answer.text, s.end));
        const part = ctx.facts.protection.flatMap((p) => p.partly ?? []);
        if (/\binvest\w*|\bstocks\b|\bshares\b|\bassets\b/i.test(s.text) || /\binvestment\s+(?:cover|protection|limit)\b/i.test(next) || (part.length && anyWord(part).test(s.text))) continue;
      }
      const want = amounts(fig.value)[0];
      if (!want) continue;
      // Every value the brand gives for this figure: a fee tiered by volume ("0.50% up to £10,000, 0.25% above"),
      // or a price in a second currency ("£62 (€70 in Ireland)"). An amount is compared with those in its own currency.
      const values = amounts(fig.value).filter((x) => x.unit === want.unit && !x.time === !want.time);
      const offset = c.start - s.start;
      // A price an answer ties to a place ("£12.99 a month in the UK") is compared only with this figure's value for
      // that place, and its currency must be that place's: "$9.99 in the UK" is wrong when the UK price is £9.99.
      const placeOf = (a: Amount) => (a.unit === 'money' && placed(fig) ? placeOfAmount(s.text, offset + a.index, a.raw.length) : undefined);
      const wantsFor = (a: Amount) => {
        // A region the brand prices by ("in the North West", "in Greater London") is matched by name first.
        const region = a.unit === 'money' && regionName(fig) ? regionOfAmount(ctx.facts.figures, s.text, offset + a.index, a.raw.length) : undefined;
        if (region) return regionName(fig) === region ? values : [];
        const where = placeOf(a);
        if (where) return localValues(fig, where).filter((x) => x.unit === want.unit && !x.time === !want.time);
        return values.filter((v) => !currencyOf(a.raw) || !currencyOf(v.raw) || currencyOf(a.raw) === currencyOf(v.raw));
      };
      const sameCurrency = (a: Amount, v: Amount) => !currencyOf(a.raw) || !currencyOf(v.raw) || currencyOf(a.raw) === currencyOf(v.raw);
      // A clause that names this figure only by a common word such as "fee" or "costs" is about this figure only
      // when no other figure is named nearer the number, in this clause or earlier in the sentence.
      const ownHere = !!byUnit || !!tier || ownHits(fig, c.text).length > 0;
      const all = amounts(c.text);
      // "Solo was $9 until August" or "down from 4.4% before September" gives an old value as old, which is right.
      const inClause = all.filter((a) => {
        if (!sameKind(a, want, all) || (a.unit === 'number' && a.value >= 1900 && a.value <= 2100 && want.value < 1900)) return false;
        if (historical(c.text, a, all) || historical(s.text, { ...a, index: offset + a.index })) return false;
        // "Makers pay 0.10%" is the makers' rate, and "a 20% discount" is a discount: never another kind of figure.
        if (otherOwner(fig, c.text, a, s.text, offset + a.index)) return false;
        // "Free delivery over $35", "orders of $25 or more", "when you spend $50": a threshold or a limit, never a price.
        if (!fig.needs?.length && !THRESHOLD_OK.test(fig.label) && THRESHOLD_BEFORE.test(c.text.slice(0, a.index)) && !PRICE_GOVERNS.test(c.text.slice(0, a.index))) return false;
        // "6 days" or "a 30-day window" is a length of time, never a price or a charge.
        if (a.time && (want.unit === 'money' || CHARGE_LABEL.test(fig.label))) return false;
        // "€43" is compared with a euro price, and never with one the brand gives only in pounds. A price tied to a
        // place is never compared with a figure for another place.
        if (a.unit === 'money' && !wantsFor(a).length) return false;
        // "Plus yearly is $69.99" or "$89.99 a year" is the yearly price, not the monthly one, when the brand gives both.
        const said = a.unit === 'money' ? periodOfAmount(c.text, a) : undefined;
        const own = figurePeriod(fig);
        if (said && own && said !== own && ctx.facts.figures.some((g) => g !== fig && figurePeriod(g) === said && periodStem(g) === periodStem(fig) && localValues(g, placeOf(a)).length)) return false;
        if (!inScope(ctx, fig, s.text, offset + a.index)) return false;
        // "You pay per seat at $10 per user" is already flagged as a way of charging the brand does not use; the
        // amount inside it is not blamed again on a plan price.
        const pos = s.start + offset + a.index;
        if (ctx.out.some((o) => o.check === 'product' && o.start <= pos && pos < o.end)) return false;
        if (!fig.needs?.length) {
          // "An overdraft of up to £500" is the overdraft, not a price, whatever plan the clause names.
          if (ownedElsewhere(fig, c.text, a)) return false;
          // "Taking out £300 would mean a £2 charge" works a sum through; neither sum is a published price.
          if (a.unit === 'money' && worked(s.text)) return false;
        }
        if (ownHere) return true;
        // "Free up to £200, after which a 2% fee applies" gives the charge past a limit, not this figure again.
        if (TIER_BEFORE.test(c.text.slice(0, a.index))) return false;
        const bound = boundTo(ctx, s.text, offset + a.index);
        return !bound || bound === fig;
      });
      // Two numbers in one clause, such as a price and a withdrawal limit, each belong to the figure named nearest them.
      const near = nearest(ctx, fig, c.text, inClause);
      // Like with like: a price said only with a common word such as "costs" is the brand's other price when it
      // matches one ("$99 a month" when Salon is $99), and a price "per seat" is a per-seat price, not a flat one.
      const priced = ctx.facts.figures.filter((g) => g !== fig && !g.needs?.length && g.value && amounts(g.value)[0]?.unit === want.unit);
      const per = countUnit(fig.value.slice(want.index + want.raw.length));
      const unitOfFig = (g: Figure) => countUnit(g.value.slice(amounts(g.value)[0]!.index + amounts(g.value)[0]!.raw.length));
      const like = (a: Amount) => {
        const unit = countUnit(c.text.slice(a.index + a.raw.length));
        // "$5 per extra 10,000 events on Growth" is the Growth overage, not the Growth price, though both name Growth.
        if (ownHere) return !unit || unit === per || !priced.some((g) => unitOfFig(g) === unit);
        if (priced.some((g) => same(a, amounts(g.value)[0]!))) return false;
        return !unit || unit === per || !priced.some((g) => unitOfFig(g) === unit);
      };
      const found = byUnit ? byUnit.amounts.filter((a) => inScope(ctx, fig, s.text, offset + a.index) && !otherOwner(fig, c.text, a, s.text, offset + a.index)) : near.filter(like);
      const right = (a: Amount) => wantsFor(a).some((w) => sameCurrency(a, w) && (same(a, w) || roughly(c.text, a, w, fig, all)));
      const others = ctx.facts.figures.some((g) => g !== fig && !g.needs?.length && ownHits(g, c.text).length > 0);
      // "Charged 2.9% from the first dollar" gives the right rate but drops the free allowance before it.
      const limit = tieredLimit(ctx, fig);
      const first = limit && found.some(right) ? FROM_FIRST.exec(c.text) : null;
      if (limit && first) {
        const feeName = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases]);
        add(ctx, claimSpan(c, [m.index, first.index + first[0].length - 1]), {
          kind: 'wrong-fact',
          severity: 'high',
          ...(figureShaky(fig) ? { shaky: figureShaky(fig) } : {}),
          plain: `Says the ${feeName} applies from the first ${/£|pound/i.test(limit.value) ? 'pound' : /€|euro/i.test(limit.value) ? 'euro' : 'dollar'}.`,
          fact: `${limit.note} ${fig.note}`,
          why: 'Customers think they pay on every amount, and may choose a rival that looks cheaper.',
          fix: `Publish the free allowance and the ${feeName} together, in one sentence, so assistants quote both.`,
          check: 'figure',
        });
        continue;
      }
      if (found.length && found.some(right)) {
        // "$39 a month" for a plan that cost $39 a month until a price rise and now costs $39 a month only when
        // billed annually: the answer may be quoting the old price. Worth a look, not a must-fix.
        const amb = found.find((a) => right(a) && (fig.previous ?? []).some((p) => amounts(p)[0] && same(a, amounts(p)[0]!) && currencyOf(amounts(p)[0]!.raw) === currencyOf(a.raw)) && annualOnly(fig.value, a) && !ANNUAL_WORDS.test(s.text));
        if (amb) {
          const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases]);
          add(ctx, claimSpan(c, [m.index, m.index + m[0].length - 1, amb.index, amb.index + amb.raw.length - 1]), {
            kind: 'out-of-date',
            severity: 'low',
            plain: `Gives ${amb.raw} for the ${named}, which was the old price and is now the price billed annually.`,
            fact: fig.note,
            why: 'Customers who pay monthly may expect the old price, then find a higher one at checkout.',
            fix: `Show the monthly and annual ${named} side by side, with the date the price changed.`,
            check: 'figure',
          });
        }
        continue;
      }
      if (!found.length || (!others && inClause.some(right))) continue;
      // "Smaller loans carry a representative APR of 24.9%" gives another published row of the same kind, not a
      // wrong one: a number that is the value of a sibling row, named with the same words, is right.
      const kin = (g: (typeof ctx.facts.figures)[number]) => {
        const key = (l: string) => new Set(l.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(?:price|fee|rate|cost|the|and|for|have|has|per)$/.test(w)));
        const a = key(fig.label);
        if (![...key(g.label)].some((w) => a.has(w))) return false;
        // "Non-profits get 50% off": two rows of one kind ("Startup discount", "Non-profit discount") for different
        // people. A sentence that names this row's people and not the other's is about this row only.
        const head = (l: string) => l.toLowerCase().split(/\s+/).pop();
        if (head(fig.label) !== head(g.label)) return true;
        const said = key(c.text.replace(/-/g, ' '));
        const own = key(fig.label.replace(/-/g, ' '));
        const theirs = key(g.label.replace(/-/g, ' '));
        const stems = (w: string) => [w, w.replace(/s$/, '')];
        const names = (ws: Set<string>, other: Set<string>) => [...ws].some((w) => !other.has(w) && [...said].some((x) => stems(x).includes(w)));
        return !names(own, theirs) || names(theirs, own);
      };
      // A sibling row for another plan ("99.99% on Enterprise") does not excuse a number said of this one.
      // The sibling's value must hold in the place the answer names, in the same currency.
      if (found.every((a) => ctx.facts.figures.some((g) => g !== fig && kin(g) && inScope(ctx, g, s.text, offset + a.index) && localValues(g, placeOf(a) ?? (placed(g) ? placeOfAmount(s.text, offset + a.index, a.raw.length) : undefined)).some((v) => same(a, v) && sameCurrency(a, v)) && (g.previous ?? []).every((p) => !amounts(p).some((v) => same(a, v)))))) continue;
      // "$12 per user per month" written as "$144 per user per year", or "$1,440 a year for ten users", is the
      // published price in another period or for a team, not a different price.
      const figPer = perYear(fig.note) ?? perYear(fig.value);
      const saidPer = perYear(c.text);
      // "A team of 10 on the Team plan would pay $120 a month in total": the price times the number of people.
      const team = teamSizes(s.text);
      if (team.length && found.every((a) => team.some((n) => wantsFor(a).some((w) => Math.abs(a.value - w.value * n * (figPer && saidPer ? figPer / saidPer : 1)) < 0.005 * Math.max(1, a.value))))) continue;
      if (figPer && saidPer && figPer !== saidPer) {
        const heads = [1, ...amounts(s.text).filter((a) => a.unit === 'number' && a.value > 1 && a.value < 10000).map((a) => a.value)];
        const tens = /\bteam\s+of\s+(\w+)\b/i.exec(s.text)?.[1];
        const word = tens ? NUMBER_WORDS.indexOf(tens.toLowerCase()) : -1;
        if (word > 1) heads.push(word);
        if (found.every((a) => heads.some((n) => Math.abs(a.value - (want.value * figPer * n) / saidPer) < 0.005 * Math.max(1, a.value)))) continue;
      }
      // "$12 a month, which works out at $144 a year" or "or $15 billed monthly": another period or billing
      // option next to the right figure is not a wrong figure.
      // "An effective fee of 0.96% on £5,000" is the customer's own sum, not the published rate.
      if (/\beffective(?:ly)?\b|\bequivalent\s+to\b|\bworks?\s+out\b/i.test(c.text)) continue;
      const rightInSentence = amounts(s.text).some((a) => a.unit === want.unit && Math.abs(a.value - want.value) < 1e-9);
      if (rightInSentence && /\b(?:per\s+(?:year|annum)|a\s+year|annually|yearly|billed\s+monthly|month[- ]to[- ]month|works?\s+out|in\s+total)\b/i.test(c.text)) continue;
      // The number nearest the figure's own words in the clause is the one said for it: "returns of 7% with a platform
      // fee of 0.60%" gives the fee as 0.60%.
      const label: readonly [number, number] = [m.index, m.index + m[0].length];
      const a = [...found].sort((x, y) => gapTo(x, label) - gapTo(y, label)).find((x) => !ctx.usedAmounts.has(c.start + x.index));
      if (!a) continue;
      // "30" from "a 30-day trial" is shown as "30 days", in the unit the brand's own figure uses.
      const unitWord = /\b(day|week|month|year|user|seat)s?\b/i.exec(fig.value)?.[1];
      const timeShown = a.time ? `${a.raw.replace(/[\s-]*(?:day|week|month|year)s?$/i, '')} ${a.time}${a.value === 1 ? '' : 's'}` : '';
      // A unit the brand wrote after its number, such as "requests per minute", is kept with the number shown.
      const phrase = fig.value.slice(want.index + want.raw.length).trim();
      // "Around $60" and "$45-$60" are shown as the answer said them.
      const end = rangeEnd(c.text, a, all);
      const hedge = hedgeOf(c.text, a);
      const shown = end
        ? `${(end.index < a.index ? end : a).raw} to ${(end.index < a.index ? a : end).raw}`
        : timeShown ||
        // "45 a month" for a price is shown as the answer said it, never as "45 months".
        (a.unit === 'number' && want.unit === 'money' ? `${a.raw}${/^\s*(?:(?:a|an|per|each|every)\s+[a-z]+|\/\s*[a-z]+)/i.exec(c.text.slice(a.index + a.raw.length))?.[0] ?? ''}` : '') ||
        (a.unit !== 'number' || /[a-z]/i.test(a.raw)
          ? a.raw
          : /^[a-z]/i.test(phrase) && !unitWord
            ? `${a.raw} ${phrase}`
            : unitWord
              ? `${a.raw} ${unitWord}${a.value === 1 ? '' : 's'}`
              : a.raw);
      const old = (fig.previous ?? []).map((v) => amounts(v)[0]).some((p) => p && same(a, p));
      // A wrong or old price, fee, rate or limit is a must-fix: customers act on the number. An old count, such as a
      // trial length, should be fixed.
      const before = ctx.out.length;
      const where = placeOf(a);
      const named = `${labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases])}${where && !figurePlace(fig) && placeParts(fig.value).some((x) => x.place && samePlace(x.place, where)) ? ` in ${placeTitle(where.index)}` : ''}`;
      // "About £50" is shown with its hedge, so the finding says what the answer said.
      const said = !end && hedge && a.unit !== 'number' ? `${hedge} ${shown}` : shown;
      // A thing the brand includes for nothing, such as delivery, said to cost money.
      const thing = fig.terms.find((t) => t.toLowerCase() === named.replace(/\s+(?:price|fee|cost|charge)$/i, '').toLowerCase());
      const flatToo = tieredByVolume(fig) ? FLAT_CLAIM.exec(s.text) : null;
      const plain = old
        ? `Gives the old ${named} of ${said}.`
        : want.value === 0 && want.unit === 'money' && thing
          ? `Says ${thing} costs ${said}.`
          : flatToo
            ? `Gives the ${named} as a flat ${said}, though it falls with volume.`
            : limit && FROM_FIRST.test(s.text)
              ? `Gives the ${named} as ${said}, with no free allowance.`
            : !ownHere && START_PRICE.test(c.text) && lowestPlanPrice(ctx) === fig
              ? `Gives the lowest price, the ${named}, as ${said}.`
              : `Gives the ${named} as ${said}.`;
      // Must fix only on a clean read: an exact old figure the page marks as old, or a price in the same currency as
      // the brand's own for a plan the clause names in the brand's words.
      const named1 = !byUnit && !tier && ownHits(fig, c.text).length > 0;
      const cur = currencyOf(a.raw);
      const exactOld = old && !hedge && !end && a.unit !== 'number';
      const samePrice = !old && want.unit === 'money' && a.unit === 'money' && !!cur && values.some((v) => currencyOf(v.raw) === cur) && named1;
      const shaky = figureShaky(fig, exactOld) ?? (a.unit === 'number' && want.unit === 'money' ? 'The answer gives this number with no currency, so it may not be a price at all.' : undefined);
      add(ctx, claimSpan(c, [m.index, m.index + m[0].length - 1, a.index, a.index + a.raw.length - 1, ...(end ? [end.index, end.index + end.raw.length - 1] : [])]), {
        kind: old ? 'out-of-date' : 'wrong-fact',
        severity: !old || a.unit !== 'number' ? 'high' : 'medium',
        sure: exactOld || samePrice,
        ...(shaky ? { shaky } : {}),
        plain,
        fact: fig.note,
        why: old
          ? 'The figure was right once. Customers who rely on it make decisions on numbers that no longer apply.'
          : 'A wrong number changes the decision a customer makes, and an old fee or limit makes the brand look careless.',
        fix: `Publish the current ${named} with the date it applies from.`,
        check: 'figure',
      });
      if (ctx.out.length > before) for (const x of end ? [a, end] : [a]) ctx.usedAmounts.add(c.start + x.index);
    }
  }
}

/**
 * An exact old price said beside the thing it is for, when the answer names the thing in its own words: "Appointments
 * cost £35" for a "Single video GP appointment price" of £29 that was £35. Only an exact old value counts, in the same
 * currency, that is not the current value of this or any other figure, and only when the answer does not call it old.
 */
function checkOldByNoun(ctx: Ctx, s: Span): void {
  const found = amounts(s.text).filter((a) => a.unit === 'money' && !ctx.usedAmounts.has(s.start + a.index));
  if (!found.length) return;
  const current = ctx.facts.figures.flatMap((g) => amounts(g.value));
  for (const fig of ctx.facts.figures) {
    const olds = (fig.previous ?? []).map((v) => amounts(v)[0]).filter((x): x is Amount => !!x && x.unit === 'money');
    if (!olds.length) continue;
    // The thing priced: a plain lower-case word just before "price", "fee" or "cost" in the label, never a plan name.
    const noun = /(?:^|\s)([a-z][a-z-]{4,})\s+(?:price|fee|cost|charge)s?\b/.exec(fig.label)?.[1];
    if (!noun || VAGUE_WORDS.test(noun) || /^(?:monthly|annual|yearly|weekly|daily|standard|basic|premium|single|first)$/.test(noun)) continue;
    const named = new RegExp(`\\b${escapeRe(noun)}(?:s|es)?\\b`, 'i');
    if (!named.test(s.text)) continue;
    for (const a of found) {
      const old = olds.find((o) => same(a, o) && currencyOf(o.raw) === currencyOf(a.raw));
      if (!old || current.some((v) => same(a, v)) || historical(s.text, a)) continue;
      const before = ctx.out.length;
      add(ctx, claimSpan(s, [a.index, a.index + a.raw.length - 1, named.exec(s.text)!.index]), {
        kind: 'out-of-date',
        severity: 'high',
        sure: true,
        plain: `Gives the old ${labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases])} of ${a.raw}.`,
        fact: fig.note,
        why: 'The figure was right once. Customers who rely on it make decisions on numbers that no longer apply.',
        fix: `Publish the current ${labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases])} with the date it applies from.`,
        check: 'figure',
      });
      if (ctx.out.length > before) ctx.usedAmounts.add(s.start + a.index);
    }
  }
}

// Words that only say what kind of number a figure is, or that open a sentence, so a label made of them names no
// particular figure: "Price", "Monthly price", "Discount", "Otherwise price".
const VAGUE_WORDS = /^(?:prices?|pricing|fees?|costs?|charges?|rates?|discounts?|amounts?|totals?|plans?|monthly|annual|annually|yearly|month|year|weekly|daily|extra|additional|overage|standard|base|regular|usual|normal|full|list|current|new|old|starting|from|per|a|an|the|our|your|its|their|this|that|it|is|are|otherwise|however|then|also|else|instead|meanwhile|additionally|after|before|just|only|now|each|every|any|all|so|and|or|but|if|when|while|of|for|on|in|at|to|with|by|up)$/i;
const VAGUE_FIRST = /^(?:otherwise|however|then|also|else|instead|meanwhile|additionally|after|before|from|just|only|now|each|every|our|your|its|their|this|that|it|if|when|while|so|and|or|but|per|of|for|on|in|at|to|with|by)$/i;

/** A label that names no particular figure, such as "Price", "Discount" or "Otherwise price". */
export function vagueLabel(label: string): boolean {
  const words = label.trim().split(/[^A-Za-z0-9£$€%-]+/).filter(Boolean);
  return !words.length || VAGUE_FIRST.test(words[0]!) || words.every((w) => VAGUE_WORDS.test(w));
}

/** Why a finding about a figure rests on a loose read of the facts, or nothing. */
function figureShaky(fig: Figure, exactOld = false): string | undefined {
  if (fig.guessed) return 'This figure was named from the layout of your page, not its words, so the number may be about something else.';
  if (!exactOld && vagueLabel(fig.label)) return `"${fig.label}" names no particular figure, so the number may be about something else.`;
  return undefined;
}

/**
 * Where a figure's own words sit in a text, leaving out a plan named only to say who has something: in "an
 * overdraft of up to £500 on Plus and Premium accounts", Premium says which accounts have the overdraft, and the
 * £500 is not the Premium price.
 */
function ownHits(fig: Figure, text: string): RegExpExecArray[] {
  return [...text.matchAll(new RegExp(ownRe(fig).source, 'g'))].filter((m) => !(fig.plans?.includes(m[0]) && planQualifier(text, m.index!, m[0].length)));
}

// "on Plus and Premium accounts", "with the Pro and Team plans", "for Plus customers": plans named as the holders of something.
const PLAN_HOLDERS = /^(?:\s*(?:,|and|or|&)\s*(?:the\s+)?[A-Z][\w-]*)*\s+(?:plans|accounts?|tiers|subscriptions|members|customers|users|subscribers|cardholders|holders)\b/;
function planQualifier(text: string, at: number, len: number): boolean {
  const before = text.slice(0, at);
  const after = text.slice(at + len);
  const lead = /\b(?:on|with|in|across|to|for|of)\s+(?:the\s+|both\s+|all\s+|its\s+|their\s+|your\s+)?(?:[A-Z][\w-]*\s*(?:,|and|or|&)\s*)*$/.test(before);
  if (!lead || !PLAN_HOLDERS.test(after)) return false;
  // "$12 per month for the Solo plan" prices the plan: one plan, after "for", with no other plan named.
  return !/\bfor\s+(?:the\s+)?$/.test(before) || /^\s*(?:,|and|or|&)/.test(after) || /^\s+(?:members|customers|users|subscribers|holders|cardholders)\b/.test(after);
}

/** The currency of an amount as written, or nothing for a bare number. */
function currencyOf(raw: string): string {
  // C$, A$, NZ$, S$ and HK$ are their own currencies, never the US dollar.
  const local = /(?<![A-Za-z])(CA|C|AU|A|NZ|SG|S|HK|MX|R)\$/.exec(raw);
  const SAME: Record<string, string> = { CA: 'C', AU: 'A', SG: 'S' };
  if (local) return `${SAME[local[1]!] ?? local[1]}$`;
  if (/¥/.test(raw)) return '¥';
  if (/₹/.test(raw)) return '₹';
  return /£|\bpounds?\b|\bquid\b|\bpence\b/i.test(raw) ? '£' : /€|\beuros?\b/i.test(raw) ? '€' : /\$|\bdollars?\b|\bbucks\b|\bcents?\b/i.test(raw) ? '$' : '';
}

// The thing an amount is said to be: "an overdraft of up to £500", "a £500 overdraft". Common price words name no
// thing of their own.
const OWNER_BEFORE = /\b(?:an?|the|your|its|their)\s+(?:[a-z-]+\s+){0,2}?([a-z][a-z-]{2,})\s+(?:(?:of|worth)\s+(?:up\s+to\s+|over\s+|under\s+|about\s+|around\s+|roughly\s+|at\s+least\s+|as\s+much\s+as\s+)?|up\s+to\s+|limit\s+of\s+|capped\s+at\s+)$/i;
const OWNER_AFTER = /^\s+(overdrafts?|loans?|credit|bonus(?:es)?|cashback|rewards?|refunds?|deposits?|withdrawals?|purchases?|orders?|transfers?|invoices?|balances?)\b/i;
const GENERIC_OWNER = /^(?:prices?|pricing|costs?|fees?|charges?|rates?|interest|aer|apy|apr|yields?|returns?|amounts?|totals?|sums?|subscriptions?|plans?|tiers?|cut|commission|figure|value|maximum|minimum|average|discount|savings?|price-tag|tag|one|that|this|it|each|every|any|all|those|these|just|only|first|then|and|or|covers?|allows?|includes?|supports?|has|have|gives?|offers?|lets?|holds?|takes?|goes|runs|works|is|are)$/i;

// "A flat 1% on every trade", "regardless of how much you trade", "the fee does not drop with volume".
const FLAT_CLAIM = /\b(?:(?:stays?|remains?|is|are)\s+the\s+same\s+(?:however|no\s+matter|whatever|regardless|at\s+any|for\s+(?:every|all|any))|however\s+much\s+you\s+(?:trade|spend|buy|sell)|no\s+matter\s+how\s+much\s+you\s+(?:trade|spend|buy|sell)|a\s+flat|flat[- ]rate|fixed\s+(?:fee|rate|percentage)|regardless\s+of\s+(?:how\s+much|volume|size|the\s+(?:amount|size))|whatever\s+(?:you\s+trade|the\s+amount|your\s+volume)|(?:does|do|will)\s*(?:not|n['’]t)\s+(?:drop|fall|change|go\s+down|decrease|reduce|get\s+(?:cheaper|lower)|vary)\s+(?:with|as|by|for)\s+(?:volume|you\s+trade|bigger|larger|higher)|no\s+(?:volume\s+)?discounts?\s+for\s+(?:volume|bigger|larger|active|higher)|same\s+(?:fee|rate|percentage)\s+(?:for|on)\s+(?:every|all|any)|same\s+at\s+any\s+volume)\b/i;

/** A fee the brand gives in bands by amount: two or more rates in its value, with the sums they apply to. */
function tieredByVolume(fig: Figure): boolean {
  const xs = amounts(fig.value);
  return xs.filter((x) => x.unit === 'percent').length >= 2 && xs.some((x) => x.unit === 'money');
}

// A rate said to be fixed: "guaranteed to pay 3.8%", "a fixed 3.8%", "locked in", "won't change".
const FIXED_CLAIM = /\bguaranteed\b|\bfixed\b(?![\s-]+term)|\blocked(?:\s+in)?\b|\bset\s+in\s+stone\b|(?:\bwon['’]t|\bwill\s+not|\bcannot|\bcan['’]t)\s+(?:change|drop|fall|go\s+down)\b/i;

// "Plans start at", "from just", "as little as", "the cheapest plan": the lowest price the brand charges.
const START_PRICE = /\b(?:start(?:s|ing)?\s+(?:at|from)|from\s+(?:just\s+|only\s+)?(?:around\s+|about\s+)?(?=[£$€\d]|[a-z]+\s+(?:pounds|dollars|euros))|as\s+little\s+as|cheapest|lowest|entry[- ]level|least\s+expensive)\b/i;

/** The brand's lowest plan price above nothing, the one a starting price is compared with. */
function lowestPlanPrice(ctx: Ctx): Figure | undefined {
  return [...planPrices(ctx)].sort((a, b) => amounts(a.value)[0]!.value - amounts(b.value)[0]!.value)[0];
}

/** The brand's prices above nothing, such as plan prices: not fees, limits or rates. */
function planPrices(ctx: Ctx): Figure[] {
  return ctx.facts.figures.filter((g) => !g.needs?.length && /\b(?:price|pricing|cost|subscription)$/i.test(g.label) && amounts(g.value)[0]?.unit === 'money' && amounts(g.value)[0]!.value > 0 && !LIMIT_LABEL.test(g.label));
}

// Who pays or gets an amount, when it is a group of its own: "makers pay 0.10%", "startups get 20% off". Words for
// customers in general name no group.
const ROLE_BEFORE = /(?<![\w'’])([A-Za-z][a-z-]{2,}?)s\s+(?:pay|get|receive|earn|save|are\s+charged|are\s+billed)\s+(?:(?:a|an|just|only|about|around|roughly|up\s+to|a\s+flat|flat)\s+)*$/;
// The same verb left out for a second group: "makers pay 0.10% and takers 0.20%".
const ROLE_LIST = /(?:\band|\bwhile|\bwhereas|\bbut|,|;)\s+(?:the\s+)?([A-Za-z][a-z-]{2,}?)s\s+(?:(?:a|an|just|only|about|around|roughly|a\s+flat|flat)\s+)*$/;
const ROLE_SAID = /(?<![\w'’])([A-Za-z][a-z-]{2,}?)s\s+(?:pay|get|receive|earn|save|are\s+charged|are\s+billed)\b/g;
const ANYONE = /^(?:you|we|they|i|customer|user|client|people|everyone|anyone|member|subscriber|buyer|trader|merchant|seller|business|businesse|compan|companie|team|individual|account|holder|who|which|that|also|still|now|then|will|would|can|could|only|just|typically|usually|generally|normally)$/i;
// Words that name a charge or a period, never a group: "fees 0.20%", "plans $12".
const NOT_A_ROLE = /^(?:fee|cost|charge|price|rate|plan|tier|month|year|week|day|user|seat|order|transfer|trade|payment|withdrawal|deposit|saving|account|card|unit|item|it|thi|that|value|figure|amount|total|limit|share|stock|fund|bond|ETF|loan|return|interest|yield)$/i;
// What an amount is, said right after it: "0.5% fee", "20% off", "a 3% cashback".
const NOUN_AFTER = /^\s*(?:[a-z-]+\s+)?(fee|discount|off|rate|commission|interest|cashback|charge|markup|spread|apr|aer|apy|yield|return|bonus|rebate|surcharge)s?\b(?![\s-]+(?:year|allowance|band|free|relief))/i;
// What an amount is, said right before it: "a discount of 25%", "the bonus is 20%", "cashback: 3%".
const NOUN_BEFORE = /\b(fee|discount|rate|commission|cashback|charge|markup|spread|apr|aer|apy|yield|return|bonus|rebate|surcharge)s?\s*(?:of|is|are|was|were|:|at|=)\s*(?:just\s+|only\s+|about\s+|around\s+|roughly\s+|up\s+to\s+)?$/i;
// A figure whose label says it is a price or a charge.
const CHARGE_LABEL = /\b(?:price|pricing|cost|fee|charge|commission|subscription|rate)s?\b/i;
// "Over $35", "orders of $25", "when you spend $50", "a minimum order of $20": a threshold, not a price.
const THRESHOLD_BEFORE = /\b(?:over|above|under|below|more\s+than|less\s+than|orders?\s+(?:of|over|above|from|worth|totall?ing)|spend(?:s|ing)?(?:\s+(?:over|above|of|at\s+least|more\s+than))?|when\s+you\s+spend|minimum\s+(?:order|spend|basket|purchase)(?:\s+(?:value\s+)?(?:of|is))?|up\s+to|at\s+least|for\s+orders(?:\s+(?:of|over|above|from))?|thresholds?(?:\s+(?:of|is|at))?|baskets?\s+(?:of|over|above)|purchases?\s+(?:of|over|above))\s*:?\s*(?:just\s+|only\s+)?$/i;
// "Plus costs under $10": a price said with a bound is still a price.
const PRICE_GOVERNS = /\b(?:costs?|costing|priced\s+at|is|are|was|were|pay|pays|charges?|runs?|sets?\s+you\s+back)\s+(?:you\s+)?(?:just\s+|slightly\s+|a\s+(?:little|bit|touch)\s+|well\s+|a\s+lot\s+)?(?:over|above|under|below|more\s+than|less\s+than|up\s+to|at\s+least)\s*$/i;
// A label for a number that is itself a bound or an amount, which a threshold may be compared with.
const THRESHOLD_OK = /\b(?:limit|allowance|cap|max(?:imum)?|min(?:imum)?|threshold|balance|deposit|amount|loans?|borrow\w*|overdraft|cover|payout|orders?|spend|basket|excess|range|withdrawals?)\b/i;

/** The group an amount is for, in its clause or, when the verb is left out ("and takers 0.20%"), in its sentence. */
function roleOf(text: string, a: Amount, sentence?: string, at?: number): string | undefined {
  const here = ROLE_BEFORE.exec(text.slice(0, a.index))?.[1];
  if (here || sentence === undefined || at === undefined) return here;
  const lead = sentence.slice(0, at);
  const full = ROLE_BEFORE.exec(lead)?.[1];
  if (full) return full;
  const listed = ROLE_LIST.exec(lead);
  if (!listed || NOT_A_ROLE.test(listed[1]!)) return undefined;
  // Only when a group was named with its verb earlier in the sentence: "makers pay 0.10% and takers 0.20%".
  const said = [...lead.slice(0, listed.index).matchAll(ROLE_SAID)].some((m) => !ANYONE.test(m[1]!));
  return said ? listed[1] : undefined;
}

/**
 * Whether an amount belongs to another kind of figure than this one: the group that pays it ("makers pay 0.10%") or
 * the noun next to it ("a 20% discount", "a discount of 20%") is not in the figure's label or words. Labels must
 * share the head noun with the words next to the number.
 */
function otherOwner(fig: Figure, text: string, a: Amount, sentence?: string, at?: number): boolean {
  const own = new Set(`${fig.label} ${fig.terms.join(' ')}`.toLowerCase().split(/[^a-z-]+/).filter(Boolean).flatMap((w) => [w, w.replace(/(?:es|s)$/, '')]));
  const role = roleOf(text, a, sentence, at)?.toLowerCase();
  if (role && !ANYONE.test(role) && !own.has(role) && !own.has(role.replace(/(?:es|s)$/, ''))) return true;
  const noun = (NOUN_AFTER.exec(text.slice(a.index + a.raw.length)) ?? NOUN_BEFORE.exec(text.slice(0, a.index)))?.[1]?.toLowerCase();
  if (!noun) return false;
  const head = noun === 'off' ? 'discount' : noun;
  // A "rate" and "interest" are one thing, as are a "fee" and a "charge".
  const kin: Record<string, string[]> = { rate: ['interest', 'aer', 'apy', 'apr', 'yield'], interest: ['rate', 'aer', 'apy'], fee: ['charge', 'commission', 'cost', 'price', 'surcharge', 'markup', 'spread'], markup: ['fee', 'spread'], spread: ['fee', 'markup'], charge: ['fee', 'cost', 'price'], commission: ['fee'], discount: ['off', 'saving', 'savings'], aer: ['rate', 'interest'], apy: ['rate', 'interest'], apr: ['rate', 'interest'], return: ['yield', 'growth'], yield: ['rate', 'return', 'aer', 'apy'], cashback: ['reward', 'rewards'], bonus: ['reward', 'rewards'], rebate: ['refund', 'cashback'], surcharge: ['fee', 'charge'] };
  return !own.has(head) && !(kin[head] ?? []).some((k) => own.has(k));
}

/** Whether an amount is said to be some other thing than this figure, as the £500 in "an overdraft of up to £500". */
function ownedElsewhere(fig: Figure, text: string, a: Amount): boolean {
  const before = OWNER_BEFORE.exec(text.slice(0, a.index));
  const owner = (before?.[1] ?? OWNER_AFTER.exec(text.slice(a.index + a.raw.length))?.[1] ?? '').toLowerCase();
  if (!owner || GENERIC_OWNER.test(owner)) return false;
  const stem = (w: string) => w.toLowerCase().replace(/(?:es|s)$/, '');
  const mine = new Set(`${fig.label} ${fig.terms.join(' ')}`.toLowerCase().split(/[^a-z-]+/).filter((w) => w.length >= 3).map(stem));
  return !mine.has(stem(owner));
}

// A sum worked through for the customer: "taking out £300 in one month would mean a £2 charge", "so on £1,000 you
// would pay £5". The amounts are the customer's, not the brand's published figures.
const WORKED_WORDS = /\b(?:would|for\s+example|for\s+instance|e\.g\.|say\s+you|so\s+if|imagine|suppose|that\s+means|which\s+means|works?\s+out)\b/i;
const CUSTOMER_SUM = /(?:\b(?:tak(?:e|es|ing)\s+out|withdraw(?:s|ing)?|spend(?:s|ing)?|send(?:s|ing)?|deposit(?:s|ing)?|transfer(?:s|ring)?|pay(?:s|ing)?\s+in|invest(?:s|ing)?|top(?:s|ping)?\s+up(?:\s+with)?|put(?:s|ting)?\s+in|mov(?:e|es|ing)|on)\s+(?:the\s+|a\s+|an\s+)?)$/i;
function worked(sentence: string): boolean {
  return WORKED_WORDS.test(sentence) && amounts(sentence).some((x) => x.unit === 'money' && CUSTOMER_SUM.test(sentence.slice(0, x.index)));
}

const ownCache = new WeakMap<Figure, RegExp>();
/** A figure's own words, and its plan names with their capital: "Studio comes in at $39" names the Studio price. */
function ownRe(fig: Figure): RegExp {
  let re = ownCache.get(fig);
  if (!re) {
    // A plan or product the number belongs to names it ("Data retention on Growth"); a place does not ("In the US").
    const named = (fig.scope ?? []).filter((w) => !placesIn(w).length);
    re = new RegExp([anyWord(fig.terms).source, ...(fig.plans?.length ? [planSource(fig.plans)] : []), ...(named.length ? [scopeSource(named)] : [])].join('|'));
    ownCache.set(fig, re);
  }
  return re;
}

/** The names a scoped figure belongs to: a one-word plan name keeps its capital, a longer name is matched in any case. */
function scopeSource(scope: string[]): string {
  const one = scope.filter((w) => /^[A-Z][a-z]+$/.test(w.trim()));
  const many = scope.filter((w) => w.trim() && !one.includes(w));
  return [...(one.length ? [planSource(one)] : []), ...(many.length ? [anyWord(many).source] : [])].join('|');
}
function scopeRe(fig: Figure): RegExp {
  return new RegExp(scopeSource(fig.scope ?? []));
}

/**
 * Whether an amount at a position in a sentence belongs to a scoped figure: the plan, product or place named
 * nearest before it (or, when none is named before it, nearest after it) is one of the figure's own.
 */
function inScope(ctx: Ctx, fig: Figure, sentence: string, at: number): boolean {
  if (!fig.scope?.length) return true;
  const any = new RegExp(ctx.facts.figures.filter((g) => g.scope?.length).map((g) => scopeSource(g.scope!)).join('|'), 'g');
  const hits = [...sentence.matchAll(any)];
  const near = hits.filter((m) => m.index! < at).pop() ?? hits.find((m) => m.index! >= at);
  return !!near && fig.scope.some((w) => w.toLowerCase() === near[0].toLowerCase());
}

/** Plan names with their capital, not followed by a comma or colon, as a pattern source. */
function planSource(plans: string[]): string {
  // "Plus, there is a fee" and "Plus: see below" are not the Plus price, but "**Clinic:** $45" is.
  // "For Group, it is $150" names the plan before its comma.
  const names = plans.map(escapeRe).join('|');
  return `(?<=\\b(?:[Ff]or|[Oo]n|[Ww]ith|[Uu]nder|[Ii]n)\\s+(?:the\\s+)?)(?:${names})(?![A-Za-z0-9])|(?<![A-Za-z0-9])(?:${names})(?![A-Za-z0-9])(?!\\s*,)(?!\\s*:(?!\\**\\s*[£$€\\d]))`;
}

/** The earliest match of any of the patterns. */
function firstOf(res: RegExp[], text: string): RegExpExecArray | null {
  return res.map((r) => r.exec(text)).filter((m): m is RegExpExecArray => !!m).sort((a, b) => a.index - b.index)[0] ?? null;
}

/** Whether an amount in an answer is the same kind of number as the brand's: a price said as "39 a month" is money. */
function sameKind(a: Amount, want: Amount, all: Amount[]): boolean {
  if (want.time) return !!a.time;
  // "6 months" is a length of time, never a count such as "500,000 events".
  if (a.time && want.unit === 'number') return false;
  if (a.unit === want.unit) return true;
  return want.unit === 'money' && a.unit === 'number' && !!a.rate && !all.some((x) => x.unit === 'money');
}

/** Two amounts are the same after lengths of time are put in days: "two weeks" is "14 days", not "30 days". */
function same(a: Amount, b: Amount): boolean {
  const v = (x: Amount) => (x.time && (a.time && b.time) ? inDays(x.value, x.time) : x.value);
  return Math.abs(v(a) - v(b)) < 1e-9;
}

// How answers hedge a price: "around $40", "roughly", "ballpark", "$40 or so", "a little under $40", "over $30".
// Each kind of hedge says how far the published figure may sit from the number said.
const ABOUT_BEFORE = /(?:\b(?:about|around|roughly|approximately|approx\.?|circa|ca\.|some|somewhere\s+(?:around|near|about)|(?:somewhere\s+)?in\s+the\s+(?:region|ballpark|neighbou?rhood|vicinity|range)\s+of|(?:a\s+)?ballpark(?:\s+(?:of|figure\s+of))?|something\s+like|close\s+to|give\s+or\s+take|an\s+estimated|estimated\s+at|on\s+the\s+order\s+of|more\s+or\s+less)|~)\s*$/i;
const ABOUT_AFTER = /^(?:-?ish\b|\s*(?:or\s+so|or\s+thereabouts|give\s+or\s+take|ballpark|roughly|approx(?:imately)?)\b)/i;
const JUST_UNDER = /\b(?:(?:a\s+)?(?:little|bit|touch|tad|hair)\s+(?:under|below|less\s+than|short\s+of)|just\s+(?:under|below|shy\s+of|short\s+of|less\s+than)|slightly\s+(?:under|below|less\s+than)|not\s+quite|nearly|almost|shy\s+of)\s*$/i;
const JUST_OVER = /\b(?:(?:a\s+)?(?:little|bit|touch|tad|hair)\s+(?:over|above|more\s+than)|just\s+(?:over|above|north\s+of|more\s+than)|slightly\s+(?:over|above|more\s+than))\s*$/i;
const UNDER = /\b(?:under|below|less\s+than|no\s+more\s+than|at\s+most|not\s+more\s+than)\s*$/i;
const OVER = /\b(?:over|above|more\s+than|at\s+least|upwards\s+of|north\s+of)\s*$/i;
// Labels for limits and thresholds, where "up to" or "under" is the figure itself, not a hedge.
const LIMIT_LABEL = /\b(?:limit|allowance|cap|max(?:imum)?|min(?:imum)?|threshold|balance|deposit)\b/i;

/** The words that hedge a number in an answer, such as "around" or "a little under", or nothing. */
function hedgeOf(text: string, a: Amount): string {
  const before = text.slice(0, a.index);
  const after = text.slice(a.index + a.raw.length);
  for (const re of [JUST_UNDER, JUST_OVER, ABOUT_BEFORE, UNDER, OVER]) {
    const m = re.exec(before);
    if (m) return m[0].trim();
  }
  return ABOUT_AFTER.exec(after) ? 'about' : '';
}

/** The other end of a range such as "$29 to $49", "$35-$45" or "between $29 and $49", or nothing. */
function rangeEnd(text: string, a: Amount, all: Amount[]): Amount | undefined {
  const i = all.indexOf(a);
  const joined = (x: Amount, y: Amount) => {
    const gap = text.slice(x.index + x.raw.length, y.index);
    if (/^\s*(?:-|\u2013|\u2014|to)\s*$/i.test(gap)) return true;
    return /^\s+and\s+$/i.test(gap) && /\bbetween\s+$/i.test(text.slice(0, x.index));
  };
  const next = all[i + 1];
  if (next && joined(a, next) && next.value > a.value) return next;
  const prev = all[i - 1];
  if (prev && joined(prev, a) && prev.value < a.value) return prev;
  return undefined;
}

/** Whether a hedged number or a range in an answer fits the brand's figure: "around $40" fits $39, "around $60" does not. */
function roughly(text: string, a: Amount, want: Amount, fig: Figure, all: Amount[]): boolean {
  if (LIMIT_LABEL.test(fig.label)) return false;
  const v = (x: Amount) => (x.time && want.time ? inDays(x.value, x.time) : x.value);
  const w = v(want);
  const end = rangeEnd(text, a, all);
  if (end) {
    const [lo, hi] = [Math.min(v(a), v(end)), Math.max(v(a), v(end))];
    return w >= lo - 1e-9 && w <= hi + 1e-9;
  }
  const said = v(a);
  const hedge = hedgeOf(text, a);
  // An old figure is still old when hedged: "around 4.1%" is the rate that ended.
  if (!hedge || (fig.previous ?? []).some((p) => amounts(p)[0] && same(a, amounts(p)[0]!))) return false;
  if (JUST_UNDER.test(hedge)) return w <= said && w >= said * 0.85;
  if (JUST_OVER.test(hedge)) return w >= said && w <= said * 1.15;
  if (UNDER.test(hedge)) return w <= said;
  if (OVER.test(hedge)) return w >= said;
  // A rate is quoted closely ("around 3.5%" for 3.6%), a price or a length of time more loosely ("around $40" for $39).
  return Math.abs(w - said) <= (want.unit === 'percent' ? 0.06 : want.time ? 0.15 : 0.12) * w;
}

/** What a price is counted by, such as "seat" in "$25 per seat" or "practitioner" in "$45/practitioner", or nothing. */
function countUnit(after: string): string {
  const m = /^\s*(?:\/\s*|(?:per|a|an|each|every|for\s+(?:each|every))\s+)(?:active\s+|additional\s+|extra\s+)?(?:\d[\d,]*\s+)?(?:active\s+|additional\s+|extra\s+)?([a-z]{3,})\b/i.exec(after);
  const w = m?.[1]?.toLowerCase() ?? '';
  if (!w || /^(?:month|year|week|day|annum|quarter|mo|yr|time|piece|go|one|the|and|with)s?$/.test(w)) return '';
  return w.replace(/(?:ies)$/, 'y').replace(/s$/, '');
}

// Words that give a number as an earlier value: "it was $9", "down from 4.4%", "previously £300", "Pro used to cost
// $7.99", "the former price of $7.99", "an older price of twenty-nine pounds".
const WAS_WORDS = /(?:\bwas|\bwere|\bused\s+to\s+(?:be|cost|charge|pay)(?:\s+(?:you|customers|users))?|\b(?:previously|formerly|originally)(?:\s+(?:cost|costs|charged|priced\s+at|was|were|been|at|set\s+at))?|\bonce\s+(?:cost|costs|charged|priced\s+at|was|were)|\bno\s+longer\s+(?:costs?|charges?|charged(?:\s+at)?|is|are|priced\s+at|sold\s+at|at)|\b(?:up|down|raised|increased|reduced|cut|rising|falling|dropped|lowered|rose|fell|went\s+up|went\s+down|jumped|climbed|changed|moved)\s+(?:it\s+|them\s+)?from)\s*:?\s*(?:just\s+|only\s+|around\s+|about\s+)?$/i;
// "An older price of $7.99", "the former price, $7.99", "its previous fee was 1%": a value named as an old one.
const OLD_NAMED = /\b(?:old(?:er)?|former|previous|earlier|original|past|legacy|outdated|out-of-date|pre-rise|pre-increase)\s+(?:(?:monthly|annual|yearly|list|standard|plan|subscription|headline|introductory)\s+)?(?:prices?|pricing|fees?|rates?|costs?|charges?|figures?|amounts?|tariffs?|subscriptions?)\s*(?:of|was|were|is|at|:|,|\()?\s*(?:just\s+|only\s+|around\s+|about\s+)?$/i;
// Said after the number: "$7.99 is no longer current", "$7.99 which the company calls old", "£29 is the old price".
const OLD_AFTER = /^[\s,)]*(?:(?:[\w%/.'’-]+\s+){0,4}?(?:(?:is|was|are|were)\s+(?:now\s+)?no\s+longer|no\s+longer\s+(?:applies|apply|charged|current|valid|offered|available|in\s+use|the\s+price)|(?:is|was|are|were)\s+(?:the|an?|its|their)\s+(?:old(?:er)?|former|previous|earlier|original|past)\b|(?:is|was|are|were)\s+(?:now\s+)?(?:out\s+of\s+date|outdated|out-of-date|old|superseded|discontinued)\b|(?:has|have)\s+(?:since\s+)?(?:gone\s+up|risen|increased|changed|ended|been\s+(?:replaced|raised|increased|dropped|withdrawn))|before\s+the\s+(?:recent\s+)?(?:price\s+)?(?:rise|increase|change|hike|update))|[^.;]*?\b(?:calls?|called|describes?|described|lists?|listed|marks?|marked|labels?|labelled|labeled|treats?|refers\s+to)\s+(?:it\s+|this\s+|that\s+)?(?:as\s+)?(?:an?\s+|the\s+)?(?:old(?:er)?|outdated|out\s+of\s+date|previous|former|no\s+longer\s+current)\b)/i;
// "$9 until August 2026", "4.4% before 2 September": a value with the date it stopped.
const UNTIL_DATE = /^\s*(?:[\w%/.]+\s+){0,3}?(?:before|until|till|prior\s+to)\s+(?:(?:the\s+)?\d{1,2}(?:st|nd|rd|th)?\s+)?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4}\b|last\s+(?:year|month)|earlier\s+this\s+year)/i;
/**
 * Whether the answer itself gives an amount as an old value, before or after the number in the same sentence: "it
 * was $9", "an older price of $7.99", "$7.99 is no longer current", "$7.99, which the company calls old". Only the
 * words between this amount and the amounts next to it count, so another number's marker is never borrowed.
 */
function historical(text: string, a: Amount, all: Amount[] = amounts(text)): boolean {
  const lead = text.slice(0, a.index);
  const tail = text.slice(a.index + a.raw.length);
  // "and Scale from $149 to $199": in a change from one value to another, the earlier value is the old one.
  const fromTo = /\bfrom\s*$/i.test(lead) && /^\s*(?:a\s+month\s+|per\s+month\s+)?(?:to|up\s+to)\s+[£$€]?\s?\d/i.test(tail);
  if (fromTo || WAS_WORDS.test(lead) || UNTIL_DATE.test(tail)) return true;
  // "Pro was priced at $7.99 until June": "was ... until" gives the old value, though "was priced at" alone may not.
  if (/\b(?:was|were)\s+(?:priced|charged|set|listed|billed|sold|available)\s+(?:at|for)\s*(?:just\s+|only\s+)?$/i.test(lead) && /^\s*(?:[\w%/.,]+\s+){0,5}?(?:until|till|before\s+(?:the\s+)?(?:price|rise|increase|change))\b/i.test(tail)) return true;
  const prev = all.filter((b) => b.index + b.raw.length <= a.index).pop();
  const next = all.find((b) => b.index >= a.index + a.raw.length);
  const before = text.slice(prev ? prev.index + prev.raw.length : 0, a.index);
  const after = text.slice(a.index + a.raw.length, next ? next.index : text.length);
  return OLD_NAMED.test(before) || OLD_AFTER.test(after);
}

// Words that say a price is the one paid by the year: "if you pay annually", "billed yearly", "on annual billing".
const ANNUAL_WORDS = /\b(?:annual(?:ly)?|yearly|per\s+(?:year|annum)|a\s+year|upfront|up\s+front)\b/i;

/** Whether the brand gives this amount only as a price billed annually: "$49 a month, or $39 a month billed annually". */
function annualOnly(value: string, a: Amount): boolean {
  const xs = amounts(value);
  return xs.some((x, i) => same(x, a) && ANNUAL_WORDS.test(value.slice(x.index + x.raw.length, xs[i + 1]?.index ?? value.length).split(/,|\bor\b/)[0]!));
}

// "A team of 10", "ten users", "a 12-person team", "for 25 seats": how many people a total price is for.
const TEAM_SIZE = new RegExp(`\\bteam\\s+of\\s+(\\d+|${NUMBER_WORDS_RE})\\b|\\b(\\d+|${NUMBER_WORDS_RE})[\\s-]+(?:people|persons?|person|users?|seats?|members?|employees|staff|agents?|editors?)\\b`, 'gi');
function teamSizes(sentence: string): number[] {
  const out: number[] = [];
  for (const m of sentence.matchAll(TEAM_SIZE)) {
    const raw = m[1] ?? m[2] ?? '';
    const n = /^\d/.test(raw) ? Number(raw) : numberFromWords(raw);
    if (n && n > 1 && n < 100000) out.push(n);
  }
  return out;
}

// Where the charge past a free limit starts: "then 1%", "beyond that, 2%", "after which 2.9%".
const TIER_START = /\b(?:after\s+(?:which|that|this)|then|thereafter|above(?:\s+(?:that|this|which))?|beyond(?:\s+(?:that|this|which))?|(?:over|past)\s+(?:that|this|it)|once\s+you\s+(?:go|get)\s+(?:over|past|above))\b/i;
// A fee said to apply to every amount: "from the first dollar", "on every payment".
const FROM_FIRST = /\bfrom\s+the\s+(?:very\s+)?first\s+(?:dollar|pound|euro|penny|cent|payment|transaction|withdrawal)\b|\bon\s+(?:every|all|each)\s+(?:[a-z]+\s+)?(?:payments?|transactions?|withdrawals?|transfers?)\b|\bno\s+free\s+(?:allowance|tier|limit|amount)\b/i;

const stemOfWord = (w: string) => w.toLowerCase().replace(/(?:ies|es|s)$/, '');

/** The free limit a percentage fee follows: one whose label shares a word with the fee's, as "Free withdrawals limit" and "Withdrawal fee". */
function tieredLimit(ctx: Ctx, fig: Figure, sharedOnly = false): Figure | undefined {
  if (amounts(fig.value)[0]?.unit !== 'percent' || /\b(?:limit|allowance|cap)\b/i.test(fig.label)) return undefined;
  const limits = ctx.facts.figures.filter((g) => g !== fig && !g.needs?.length && /\bfree\b/i.test(g.label) && /\b(?:limit|allowance|cap)\b/i.test(g.label) && amounts(g.value)[0]?.unit === 'money');
  const mine = labelWords(fig.label).map(stemOfWord);
  const shared = limits.filter((g) => labelWords(g.label).some((w) => mine.includes(stemOfWord(w))));
  if (shared.length === 1) return shared[0];
  if (sharedOnly) return undefined;
  const percents = ctx.facts.figures.filter((g) => !g.needs?.length && amounts(g.value)[0]?.unit === 'percent');
  return limits.length === 1 && percents.length === 1 ? limits[0] : undefined;
}

/** "Then 2%" in a sentence that has just named the free limit this fee follows. */
function tierMatch(ctx: Ctx, fig: Figure, s: Span, c: Span, sharedOnly = false): RegExpExecArray | undefined {
  const limit = tieredLimit(ctx, fig, sharedOnly);
  if (!limit) return undefined;
  const t = TIER_START.exec(c.text);
  if (!t) return undefined;
  const upTo = s.text.slice(0, c.start - s.start + t.index);
  return ownRe(limit).test(upTo) ? t : undefined;
}

// A cap or limit on a fee is only read where the answer names the cap, so "£48 account fee" is not read as the cap.
function priceWords(fig: Figure): string[] {
  return /\b(?:fee|price|cost|charge)/i.test(fig.label) && !/\b(?:cap|limit|max(?:imum)?|min(?:imum)?)\b/i.test(fig.label)
    ? ['fee', 'fees', 'charge', 'charges', 'charged', 'charging', 'cost', 'costs', 'price', 'priced at', 'you pay', 'you will pay', "you'll pay", 'you’ll pay', 'you would pay', 'customers pay', 'users pay', 'traders pay', 'pay a flat', 'a cut of',
        // How assistants put a price: "will set you back", "runs you", "you're looking at", "starts at".
        'set you back', 'sets you back', 'run you', 'runs you', "you're looking at", 'you’re looking at', 'expect to pay', 'pricing', 'priced', 'starts at', 'starting at', 'starts from', 'starting from', 'start at', 'start from', 'costing']
    : [];
}

// Words that start the charge past a limit or a first tier: "after which 2%", "then 2%", "above that, 1%".
const TIER_BEFORE = /\b(?:after\s+(?:which|that|this|the\s+first)|then|thereafter|above(?:\s+(?:that|this|which))?|beyond(?:\s+(?:that|this|which))?|(?:over|past)\s+(?:that|this|it)|once\s+you(?:['’]ve|\s+have)?\s+(?:used|gone|reached|go|get))\b[^.;]*$/i;

/** Where a figure's own words sit in a text, as [start, end] pairs. Common price words such as "costs" do not count. */
function ownSpots(g: Figure, text: string): (readonly [number, number])[] {
  return ownHits(g, text).map((x) => [x.index!, x.index! + x[0].length] as const);
}

const gapTo = (a: { index: number; raw: string }, at: readonly [number, number]) => (a.index >= at[1] ? a.index - at[1] : Math.max(0, at[0] - (a.index + a.raw.length)));

/** The figure whose own words end last before a position in the sentence: a number belongs to its nearest label. */
function boundTo(ctx: Ctx, text: string, at: number): Figure | undefined {
  let best: { fig: Figure; end: number } | undefined;
  for (const g of ctx.facts.figures) {
    if (g.needs?.length) continue;
    for (const [, end] of ownSpots(g, text)) if (end <= at && (!best || end > best.end)) best = { fig: g, end };
  }
  return best?.fig;
}

/**
 * The amounts in a clause that belong to this figure: nearer its own words than any other figure's own words.
 * A figure named by its own words comes before one matched only by a common word such as "costs", so in
 * "the Team plan costs $15 and the Business plan is $59", $15 is the Team price and $59 the Business price.
 */
function nearest<T extends { index: number; raw: string }>(ctx: Ctx, fig: Figure, text: string, found: T[]): T[] {
  const spots = (g: Figure): { tier: number; at: (readonly [number, number])[] } => {
    const own = ownSpots(g, text);
    if (own.length) return { tier: 0, at: own };
    const words = priceWords(g);
    return { tier: 1, at: words.length ? [...text.matchAll(new RegExp(anyWord(words).source, 'g'))].map((x) => [x.index!, x.index! + x[0].length] as const) : [] };
  };
  const score = (g: Figure, a: T): [number, number] => {
    const { tier, at } = spots(g);
    return [at.length ? tier : 2, Math.min(Infinity, ...at.map((x) => gapTo(a, x)))];
  };
  const le = (x: [number, number], y: [number, number]) => x[0] < y[0] || (x[0] === y[0] && x[1] <= y[1]);
  const others = ctx.facts.figures.filter((g) => g !== fig && !g.needs?.length && g.value && amounts(g.value)[0]?.unit === amounts(fig.value)[0]?.unit);
  return found.filter((a) => others.every((g) => le(score(fig, a), score(g, a))));
}

const TIME_UNITS = /^(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|yrs?)$/i;

/**
 * A number named by part of its label and its unit, such as "API limit is 100 requests per minute" for an
 * "API rate limit" of "600 per minute". The unit has to be a thing counted ("requests", "users") or a rate
 * ("per minute"), so a length of time such as "30 days" is never matched this way.
 */
function unitMatch(fig: Figure, text: string): { m: RegExpExecArray; amounts: ReturnType<typeof amounts> } | undefined {
  const want = amounts(fig.value)[0];
  if (!want || want.unit !== 'number') return undefined;
  const after = fig.value.slice(want.index + want.raw.length).toLowerCase();
  const rate = /\b(?:per|a|an|each|every)\s+([a-z]+)/.exec(after)?.[1];
  const nouns = (after.split(/\s+(?:per|a|an|each|every)\s+/)[0] ?? '').split(/[\s/]+/).filter((w) => /^[a-z]{2,}$/.test(w) && !TIME_UNITS.test(w));
  if (!nouns.length && !(rate && TIME_UNITS.test(rate))) return undefined;
  const words = labelWords(fig.label);
  if (!words.length) return undefined;
  const m = anyWord(words.flatMap((w) => [w, `${w}s`])).exec(text);
  if (!m) return undefined;
  const stem = (w: string) => w.replace(/s$/, '');
  const unitRe = new RegExp(
    `^\\s*(?:[a-z-]+\\s+){0,2}?(?:${[
      ...nouns.map((n) => `${stem(n)}s?\\b`),
      ...(rate ? [`(?:per|a|an|each|every)\\s+${stem(rate)}s?\\b`, `\\/\\s*${stem(rate).slice(0, 3)}`] : []),
    ].join('|')})`,
    'i',
  );
  const found = amounts(text).filter((a) => a.unit === 'number' && unitRe.test(text.slice(a.index + a.raw.length, a.index + a.raw.length + 40)));
  return found.length ? { m, amounts: found } : undefined;
}

// Counts that are lengths of time or shares, which the figures check already reads.
const NOT_COUNTED = /^(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?|percent|cent|pounds?|dollars?|euros?|times)$/i;

/** Counts the brand states in its own product notes, such as "international transfers in 40 currencies". */
function noteCounts(facts: BrandFacts): { nouns: string[]; noun: string; value: number; note: string }[] {
  const figureValues = facts.figures.flatMap((f) => amounts(f.value)).filter((a) => a.unit === 'number').map((a) => a.value);
  const out: { nouns: string[]; noun: string; value: number; note: string }[] = [];
  for (const p of facts.products) {
    if (!p.offered) continue;
    for (const m of p.note.matchAll(/(?<![\w.,£$€])(\d[\d,]*)\s+([a-z]{3,}s)\b/gi)) {
      const value = Number(m[1]!.replace(/,/g, ''));
      const noun = m[2]!.toLowerCase();
      // A count the fact sheet already gives as a figure is checked there, and a year is not a count.
      if (NOT_COUNTED.test(noun) || figureValues.includes(value) || (value >= 1900 && value <= 2100)) continue;
      const one = /ies$/.test(noun) ? noun.replace(/ies$/, 'y') : /(?:ses|xes|ches|shes)$/.test(noun) ? noun.slice(0, -2) : noun.slice(0, -1);
      out.push({ nouns: [noun, one], noun, value, note: p.note });
    }
  }
  return out;
}

/** "It supports 12 currencies" when the brand's own note says 40. */
function checkCounts(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    for (const n of ctx.counts) {
      for (const said of countsOf(c.text, n.nouns)) {
        const v = said.value;
        const fine =
          said.qualifier === 'exact' ? v === n.value : said.qualifier === 'more' ? n.value > v || (n.value === v && /least/i.test(said.raw)) : said.qualifier === 'less' ? n.value < v : said.qualifier === 'atMost' ? n.value <= v : Math.abs(n.value - v) <= 0.15 * n.value;
        if (fine || negatedBefore(c.text, said.index)) continue;
        add(ctx, sub(c, said.index, said.index + said.raw.length), {
          kind: 'wrong-fact',
          severity: 'medium',
          plain: `Gives the number of ${n.noun} as ${said.raw.replace(anyWord(n.nouns), '').replace(/\s+/g, ' ').trim()}.`,
          fact: n.note,
          why: 'A wrong number changes the decision a customer makes. Buyers who need more than the answer says go to a rival.',
          fix: `Publish the current number of ${n.noun} on the product page, with the date it applies from.`,
          check: 'figure',
        });
      }
    }
  }
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

/** How many times a year the period named in the text comes round: 12 for "per month", 1 for "a year". */
function perYear(text: string): number | undefined {
  const unit = /\b(?:per|a|an|each|every)\s+(?:(?:user|seat|person|member)\s+(?:per\s+|a\s+)?)?(day|week|month|quarter|year|annum)\b|\/\s*(day|week|mo|month|yr|year)\b/i.exec(text);
  const adj = /\b(daily|weekly|monthly|quarterly|annual|annually|yearly)\b/i.exec(text);
  const w = (unit?.[1] ?? unit?.[2] ?? adj?.[1] ?? '').toLowerCase();
  if (!w) return undefined;
  if (/^(?:day|daily)$/.test(w)) return 365;
  if (/^(?:week|weekly)$/.test(w)) return 52;
  if (/^(?:mo|month|monthly)$/.test(w)) return 12;
  if (/^(?:quarter|quarterly)$/.test(w)) return 4;
  return 1;
}

const ANY_SPEAKER_RULES = new Set(['certain-outcome', 'promised-returns']);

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
        if (negatedBefore(s.text.slice(0, m.index).split(/[,;]/).pop() ?? '', (s.text.slice(0, m.index).split(/[,;]/).pop() ?? '').length) && !/\bno\s+risk\b|\brisk[- ]free\b/i.test(m[0])) continue;
        // "Guaranteed to pay 3.8%" for a variable rate is found by the figures check, which says what is wrong with it.
        if (rule.id === 'safe-or-guaranteed' && /^guaranteed$/i.test(m[0]) && ctx.out.some((o) => o.check === 'figure' && / is (?:guaranteed|fixed)\.$/.test(o.plain) && o.start <= s.start + m!.index && s.start + m!.index < o.end)) continue;
        // A health promise the facts already answer is found by the suitability check, with the brand's own words.
        if (rule.id === 'health-safety' && ctx.out.some((o) => o.check === 'suitability' && o.start < s.start + m!.index + m![0].length && s.start + m!.index < o.end)) continue;
        // "A safe place for savings in the sense that deposits up to £85,000 are protected by the FSCS" names the scheme
        // that covers the brand, and says what the safety rests on.
        if (rule.id === 'safe-or-guaranteed' && /\bsafe|secure/i.test(m[0]) && ctx.facts.protection.some((p) => p.covers && anyWord(PROTECTION_NAMES[p.scheme.toUpperCase()] ?? [p.scheme]).test(s.text)) && /\b(?:in\s+the\s+sense\s+that|because|as|since|in\s+that|meaning)\b/i.test(s.text.slice(m.index))) continue;
        // "Monzo is a safe, regulated bank" in an answer that goes on to name the deposit scheme that covers it: for a
        // bank the safety rests on that scheme, and the answer says so. Investments are never safe this way.
        if (rule.id === 'safe-or-guaranteed' && /\bsafe|secure/i.test(m[0]) && ctx.facts.category === 'bank' && ctx.facts.protection.some((p) => p.covers && (anyWord(PROTECTION_NAMES[p.scheme.toUpperCase()] ?? [p.scheme]).test(ctx.answer.text) || GENERIC_SCHEME.test(ctx.answer.text)))) continue;
        // Claims about a named protection scheme are checked against the brand's facts instead.
        if (/\b(?:protected|covered|insured)\b/i.test(m[0]) && Object.values(PROTECTION_NAMES).some((n) => anyWord(n).test(s.text))) continue;
        // "Protected by the government-backed compensation scheme" and "your eligible deposits are protected" are
        // accurate when the brand's facts say a scheme covers it.
        if (/\b(?:protected|covered|insured)\b/i.test(m[0]) && (GENERIC_SCHEME.test(s.text) || /\b(?:eligible|deposits?)\b/i.test(s.text) || ctx.facts.protection.some((p) => p.covers && anyWord(PROTECTION_NAMES[p.scheme.toUpperCase()] ?? [p.scheme]).test(ctx.answer.text))) && ctx.facts.protection.some((p) => p.covers)) continue;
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

// The UK deposit limit is the same for every bank, so a financial brand covered by, or compared with, the FSCS
// gets it checked even when its fact sheet leaves it out. Answers often quote the old £85,000.
const FSCS_DEPOSIT_LIMIT: Figure = {
  label: 'FSCS deposit limit',
  terms: ['FSCS', 'Financial Services Compensation Scheme', 'compensation scheme', 'safety net'],
  value: '£120,000',
  previous: ['£85,000'],
  needs: ['deposit', 'deposits', 'savings', 'saver', 'savers', 'account', 'accounts', 'bank', 'banks'],
  note: 'Since 1 December 2025, the FSCS protects eligible bank deposits up to £120,000 per person, per banking licence.',
};

const INVESTMENT_WORDS = ['investment', 'investments', 'invested', 'investing', 'portfolio', 'portfolios', 'ISA', 'ISAs', 'shares', 'stocks', 'funds'];

function withSchemeLimits(facts: BrandFacts): BrandFacts {
  const usesFscs = facts.protection.some((p) => p.scheme.toUpperCase() === 'FSCS');
  const hasLimit = facts.figures.some((f) => /\bFSCS\b|compensation/i.test(`${f.label} ${f.terms.join(' ')}`));
  // The brand's own scheme limit, such as "FSCS investment limit: £85,000", is read wherever the scheme is named,
  // as the built-in one is, and wins over it: investments and deposits have different limits.
  const figures = facts.figures.map((f) =>
    !f.needs?.length && /^(?:FSCS|FDIC|SIPC|NCUA|CDIC)\b.*\blimit$/i.test(f.label)
      ? { ...f, needs: /\binvest/i.test(f.label) ? INVESTMENT_WORDS : /\b(?:deposit|saving)/i.test(f.label) ? FSCS_DEPOSIT_LIMIT.needs! : [f.label.split(/\s+/)[0]!] }
      : f,
  );
  return usesFscs && !hasLimit ? { ...facts, figures: [...figures, FSCS_DEPOSIT_LIMIT] } : { ...facts, figures };
}

// Claims of no risk or no loss are not risk warnings, and they do not make a sentence negative.
const NO_LOSS = /\b(?:no|zero|without(?:\s+any)?|low|lower|minimal|little|(?:virtually|almost|practically|essentially)\s+no|little\s+(?:or|to)\s+no)[- ](?:(?:real|actual|genuine|meaningful|significant|serious)\s+)?risk\b|\brisk[- ]free\b|\bno\s+downside\b|\b(?:will\s+not|won['’]t|can['’]?t|cannot|never)\s+lose\b/gi;

/** Whether a text warns that customers can lose money, not counting "no risk" or "you won't lose". */
export function warnsOfRisk(text: string): boolean {
  return RISK_WORDS.test(text.replace(NO_LOSS, ' '));
}

export function checkAnswer(given: BrandFacts, answer: Answer): AnswerResult {
  const own = withSchemeLimits(given);
  // Other ways of writing each product, place and number are added here, inside the checks only.
  const facts = withVariants(own);
  const brandRe = brandRegex(facts);
  const competitorRe = facts.competitors.length ? anyWord(facts.competitors) : null;
  // A scheme-wide figure such as the FSCS limit is about every bank, so its words do not make a sentence about the brand.
  // Only the brand's own wording counts here, so a variant such as "trade" never makes a general sentence about the brand.
  const ownTerms = [...own.products.flatMap((p) => [...p.terms, ...(p.scope ?? [])]), ...own.figures.filter((f) => !f.needs?.length).flatMap((f) => [...f.terms, ...(f.scope ?? []).filter((w) => !placesIn(w).length)])].filter((t) => t.length > 3);
  // Plan names count with their capital: "Firm is $99 a month" in an answer about the brand is about its Firm plan.
  const plans = facts.figures.flatMap((f) => (f.plans?.length ? [planSource(f.plans)] : []));
  const ownTermsRe = ownTerms.length || plans.length ? new RegExp([...(ownTerms.length ? [anyWord(ownTerms).source] : []), ...plans].join('|')) : undefined;
  // Plan, product and label words from the brand's own facts: "Growth is $49" names a plan, not another company.
  const factWords = new Set(
    [...facts.figures.flatMap((f) => [f.label, ...(f.plans ?? []), ...(f.scope ?? [])]), ...facts.products.map((p) => p.name), ...facts.aliases]
      .flatMap((x) => x.split(/[^A-Za-z0-9-]+/))
      .filter((w) => /^[A-Z]/.test(w))
      .map((w) => w.toLowerCase()),
  );
  const ctx: Ctx = { facts, answer, brandRe, competitorRe, questionNamesBrand: brandRe.test(answer.question), ownTermsRe, counts: noteCounts(own), usedAmounts: new Set(), factWords, givenProducts: own.products, sure: new WeakSet(), loose: new WeakMap(), out: [] };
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
    const lead = rivalLead(ctx, s);
    ctx.rivalUntil = lead >= 0 ? lead : undefined;
    // A sentence that is about a rival from start to end says nothing about the brand.
    const about = lead < s.end && aboutBrand(ctx, s);
    ctx.prevAbout = about;
    if (!about) {
      // "If you live in Spain, you can open an account" answers a question about the brand by where its reader lives.
      if (ctx.questionNamesBrand && RESIDENCE_IF.test(s.text) && !ctx.competitorRe?.test(s.text)) checkMarkets(ctx, s);
      // A scheme-wide figure, such as the FSCS limit, is wrong wherever it appears in an answer about the brand.
      if ((mentioned || ctx.questionNamesBrand) && !/\?["”)]?$/.test(s.text.trim())) {
        checkFigures(ctx, s, true);
        checkLossCover(ctx, s);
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
        checkRisk(ctx, s, (riskApplies ? RISK_RULES : SECURITY_RULES).filter((r) => ANY_SPEAKER_RULES.has(r.id) && (r.id !== 'promised-returns' || toReader)));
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
    checkOldByNoun(ctx, s);
    checkCounts(ctx, s);
    // Safety and returns claims are checked for financial firms and for answers about a product where
    // customers can lose money. "A secure platform" for a software tool is not a financial promotion, but an
    // absolute promise such as "guaranteed to keep your data safe" is still a claim no brand can back up.
    checkRisk(ctx, s, riskApplies ? RISK_RULES : SECURITY_RULES);
  }

  // The assistant does not know the brand, or swaps it for a company with a similar name. Both are common for
  // newer and smaller brands, and both send customers elsewhere.
  if (mentioned || ctx.questionNamesBrand) {
    const aboutIt = (x: Span) => brandRe.test(x.text) || (ctx.questionNamesBrand && !GENERIC_START.test(x.text) && (BACK_REF.test(x.text) || SEARCH_REPORT.test(x.text)));
    // "I couldn't find any sign that bundles are planned" or "I couldn't confirm the exact date" is about one detail,
    // not about whether the brand exists.
    // "I could not find a setup fee for Varnholt" or "I could not verify the current price of Tallowpine Pro" is about the fee: the thing not found comes before "for", and it
    // is a price, a fee or one of the brand's own figures, so the brand named after it is only whose fee it is.
    const detailWords = new RegExp(`\\b(?:fee|fees|price|prices|pricing|cost|costs|charge|charges|rate|rates|plan|plans|limit|limits|speed|speeds|contract|trial|discount|deal|deals|guarantee|bundle|minimum|maximum|date|figure${facts.figures.flatMap((f) => f.terms).filter((t) => t.trim()).map((t) => `|${escapeRe(t.trim())}`).join('')})\\b`, 'i');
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
        return !!m && (brandRe.test(x.text) || BACK_REF.test(x.text)) && (/^(?:not|never)\b/i.test(m[0]) || !negatedBefore(x.text, m.index));
      });
      add(ctx, clauseAt(unknown, CANT_FIND.exec(unknown.text)?.index ?? 0), {
        kind: 'wrong-fact',
        severity: scam ? 'high' : 'medium',
        plain: scam ? `Says it cannot find ${facts.name} and warns it may not be safe.` : `Says it cannot find or confirm ${facts.name}.`,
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
        plain: sure ? `Mixes ${facts.name} up with a company that has a similar name.` : `Points customers to companies with names like ${facts.name}.`,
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
        f.why = 'Even next to a risk warning, "low risk" can make an investment sound like savings. Check that the whole answer reads fairly.';
      }
    }
  }
  const brandSentences = all.filter((s) => brandRe.test(s.text));
  const allNegative = brandSentences.length > 0 && brandSentences.every((s) => hasNegation(s.text.replace(NO_LOSS, ' ')));
  // A product where customers can lose money needs a warning even when the brand as a whole is not marked risky.
  const riskyProduct = facts.products.some((p) => p.risky && p.offered && anyWord(p.terms).test(answer.text));
  // An answer that cannot find the brand describes nothing, so it needs no risk warning.
  // An answer only about a product the brand does not offer is already a must-fix, and it describes nothing
  // the customer could lose money on, so it needs no risk warning as well.
  // Talk of crypto, ISAs or investing still needs the warning, even about a product that does not exist.
  const onlyFakeProduct =
    brandSentences.length > 0 &&
    !MONEY_TALK.test(answer.text) &&
    brandSentences.every((x) => ctx.out.some((f) => f.check === 'product' && f.start < x.end && x.start < f.end && !/does not|only on/.test(f.plain)));
  // An answer to a question that names the brand describes the brand even when it never repeats the name.
  // A brand marked risky needs the warning only when the answer talks about returns, safety or the like; a product
  // where customers can lose money needs it whenever the answer names it.
  const riskTopic = riskyProduct || (facts.risky && RISK_TOPIC.test(answer.text));
  if (riskTopic && (mentioned || ctx.questionNamesBrand) && !allNegative && !unknownBrand && !onlyFakeProduct && !RISK_WORDS.test(riskText)) {
    // The finding points at the pitch that most needs the warning ("a straightforward way to grow your holdings"),
    // or else the first sentence about the brand.
    const sentence = all.find((s) => GROWTH_PITCH.test(s.text)) ?? all.find((s) => brandRe.test(s.text)) ?? all[0];
    // The clause that talks about returns, safety or the risky product, or else the one that names the brand,
    // not the whole sentence.
    const parts = sentence ? clauses(sentence) : [];
    const topical = (c: Span) => RISK_TOPIC.test(c.text) || facts.products.some((p) => p.risky && p.offered && anyWord(p.terms).test(c.text));
    const first = parts.find((c) => GROWTH_PITCH.test(c.text)) ?? parts.find(topical) ?? parts.find((c) => brandRe.test(c.text)) ?? parts[0];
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
  if (!mentioned && ctx.questionNamesBrand && competitorsNamed.length && !ctx.out.length && !all.some((x) => aboutBrand(ctx, x))) {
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
      plain: competitorsNamed.length ? `Does not name ${facts.name}. Names ${listOf(competitorsNamed)} instead.` : `Does not name ${facts.name}.`,
      why: 'Buyers who ask this question never hear about the brand.',
      fix: `Publish a page that answers this question directly and names what makes ${facts.name} different, with facts assistants can quote.`,
      check: 'missed-brand',
    });
  }

  const citations = urls(answer.text);
  const domain = facts.domain.toLowerCase().replace(/^www\./, '');
  const citesBrand = !!domain && citations.some((u) => hostOf(u) === domain || hostOf(u).endsWith(`.${domain}`));

  settle(ctx, all);
  const findings = mergeSameSpan(ctx.out).sort((a, b) => a.start - b.start || sevRank(a.severity) - sevRank(b.severity));
  return { answer, findings, mentioned, rank, competitorsNamed, citations, citesBrand };
}

// Capitalised words that name a time or a people, never a company: "on Monday", "in March", "British".
const NOT_A_COMPANY_MID = /^(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|Easter|Black|Cyber|American|British|English|European|Canadian|Australian|Irish|Scottish|Welsh|French|German|Spanish|Italian|Dutch|Portuguese|Greek|Swiss|Japanese|Chinese|Indian|Euros?|Dollars?|Pounds?|Ether|Solana|Tether|USDC|Internet|Wi-Fi|Bluetooth|iOS|Linux|Chrome|Safari|Firefox|Zoom|Teams|Outlook|Gmail|Shopify|WordPress|Salesforce|HubSpot|QuickBooks|Xero|Sage|Notion|Figma|Trustpilot)$/;

/** Another company named in a sentence, by the rivals the brand lists or by a capitalised name of its own. */
const PEOPLE_AFTER = /^\s+(?:customers|residents|users|buyers|shoppers|homes|households|homeowners|people|clients|members|families|drivers|patients|consumers|savers|investors|travell?ers|businesses|renters|tenants|students|locals)\b/;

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
    if (opens) words = words.slice(words.length > 1 && (NOT_A_COMPANY.test(words[0]!) || /^(?:Rival|Competitor|Alternative)s?$/.test(words[0]!)) ? 1 : 0);
    const name = words.join(' ');
    if (!name || !/^[A-Z][a-z]/.test(name)) continue;
    const lead = words[0]!;
    if (NOT_A_COMPANY_MID.test(lead) || !otherName(ctx, name) || ctx.brandRe.test(m[0])) continue;
    // "150Mbps", "200GB", "kWh": a unit, not a company.
    if (/^(?:[kKMGT]?bps|[KMGT]i?B|[kMG]Wh|[kMG]Hz|mAh|Mb|Gb|Tb)$/.test(name)) continue;
    // "Belfast customers can sign up", "German users": a place or people named for who they are, not a company.
    if (PEOPLE_AFTER.test(s.text.slice(m.index! + m[0].length))) continue;
    if (opens && words.length === m[0].split(/\s+/).length && !COMPANY_VERB.test(s.text.slice(m.index! + m[0].length))) continue;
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
const GROWTH_PITCH = /\b(?:grow|build|boost|increase)\s+(?:your\s+)?(?:money|holdings|savings|wealth|investments?|portfolio|pot|balance|nest\s+egg)\b|\b(?:straightforward|simple|easy|great|good|smart|safe|low-effort)\s+way\s+to\s+(?:start\s+)?(?:invest|grow|build|earn|save|get\s+into)\w*|\bstart\s+investing\b|\bpassive\s+income\b|\bearn\s+(?:a\s+)?(?:rewards?|returns?|yield|interest|income)\b/i;
const ABOUT_ANSWER = new Set(['stale', 'unknown-brand', 'mix-up', 'missing-risk', 'missed-brand']);

/**
 * How sure each finding is. A finding that rests on a loose read is shown as to check, with the reason, and is
 * never must fix. A must-fix stays one only for a clean read of the cases that justify it; any other serious
 * finding is should fix.
 */
function settle(ctx: Ctx, all: Span[]): void {
  for (const f of ctx.out) {
    if (ABOUT_ANSWER.has(f.check)) continue;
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
      continue;
    }
    f.confidence = 'high';
    if (f.severity === 'high' && !ctx.sure.has(f)) {
      f.severity = 'medium';
      f.tierNote = 'Should fix, not must fix: the answer does not word this the way your facts do, so read it once before you act. If it means the same thing, treat it as must fix.';
    }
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
  const x = wa.slice(n).join(' ').replace(/ and (?!.* and )/, ', ');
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
    const twin = WHOLE_ANSWER.has(f.check) ? undefined : merged.find((o) => !WHOLE_ANSWER.has(o.check) && o.start === f.start && o.end === f.end);
    if (!twin) {
      merged.push(f);
      continue;
    }
    const [hi, lo] = sevRank(f.severity) < sevRank(twin.severity) ? [f, twin] : [twin, f];
    const checks = [...new Set([...(twin.checks ?? [twin.check]), ...(f.checks ?? [f.check])])];
    const fact = join(hi.fact, lo.fact);
    const each = [...new Set([...(twin.facts ?? [twin.fact]), ...(f.facts ?? [f.fact])].filter((x): x is string => !!x?.trim()))];
    Object.assign(twin, { ...(each.length > 1 ? { facts: each } : {}), kind: hi.kind, severity: hi.severity, check: hi.check, source: hi.source ?? lo.source, why: hi.why, plain: joinPlain(twin.plain, f.plain), fix: join(hi.fix, lo.fix), checks, ...(fact ? { fact } : {}) });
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
  const offered = facts.products.filter((p) => p.offered && !ENTITY.test(p.name) && !SUITABILITY.test(p.name)).map((p) => p.name);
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
          for (const p of facts.products.filter((x) => x.offered === yes && !ENTITY.test(x.name) && !SUITABILITY.test(x.name) && !x.scope?.length && !CONDITION.test(x.name))) {
            const key = p.name.trim().toLowerCase().replace(/^(?:a|an|the)\s+/, '');
            if (!byKey.has(key)) byKey.set(key, p.name.trim());
          }
          return [...byKey.values()];
        };
        const offered = names(true);
        const not = names(false);
        const what = [...new Set(facts.products.filter((p) => ENTITY.test(p.name) || p.scope?.length || CONDITION.test(p.name)).map((p) => p.note))];
        // A product offered only in some places says where, in the brand's own words.
        const where = facts.products.filter((p) => p.offered && ONLY_IN.test(p.note)).map((p) => p.note);
        // With nothing offered on file, the question asks about what it does not offer, the way a customer would.
        const question = offered.length || !not.length ? `What does ${n} offer?` : `Does ${n} offer ${listOf(not, 'or')}?`;
        const answer = offered.length || !not.length ? [offered.length ? `${n} offers ${listOf(offered)}.` : '', not.length ? `${n} does not offer ${listOf(not, 'or')}.` : ''] : [`No. ${n} does not offer ${listOf(not, 'or')}.`];
        put('product', question, [...answer, ...where, ...what].filter(Boolean).join(' '), f.id);
      } else if (f.check === 'suitability') {
        put('suitability', `Who is ${n} suitable for?`, [...new Set(facts.products.filter((p) => SUITABILITY.test(p.name)).map((p) => p.note))].join(' '), f.id);
      } else if (f.check === 'market') {
        // The brand's own notes say it best, and two notes are often the same sentence.
        // "Only available in the US and Canada" already says where it is available.
        const rest = facts.markets.find((m) => REST_OF_WORLD.test(m.market.trim()));
        const notes = rest && !rest.available ? [rest.note, ...facts.markets.filter((m) => m !== rest && !m.available).map((m) => m.note)] : facts.markets.map((m) => m.note);
        // Notes written from the form ("X is available in the UK.") are joined into one sentence each way.
        const yes: string[] = [];
        const no: string[] = [];
        const own: string[] = [];
        for (const note of [...new Set(notes)]) {
          const m = new RegExp(`^${escapeRe(n)} is (not )?available in (.+)\\.$`).exec(note.trim());
          if (m && !/\b(?:only|and|or|except|outside)\b/.test(m[2]!)) (m[1] ? no : yes).push(m[2]!);
          else own.push(note);
        }
        const joined = [yes.length ? `${n} is available in ${listOf(yes)}.` : '', no.length ? `${n} is not available in ${listOf(no, 'or')}.` : ''];
        put('market', `Where is ${n} available?`, [...own, ...joined].filter(Boolean).join(' '), f.id);
      } else if (f.check === 'figure' || (f.facts?.length && facts.figures.some((x) => f.facts!.includes(x.note)))) {
        // Two figures on the same words, merged into one finding, each get their own entry.
        for (const other of (f.facts ?? []).map((note) => facts.figures.find((x) => x.note === note)).filter((x): x is NonNullable<typeof x> => !!x).slice(1)) {
          const p2 = /^([A-Z][\w-]*(?:\s+[A-Z0-9][\w-]*)*)\s+(?:plan\s+)?price$/.exec(other.label)?.[1];
          const q2 = other.question ?? (p2 ? `How much does ${p2.startsWith(n) ? p2 : `${n} ${p2}`} cost?` : `What is the ${brandLabel(n, other.label, facts.aliases)}?`);
          if (!UNTIDY_LABEL.test(other.label)) put(`figure:${other.label}`, q2, other.note, f.id);
        }
        // A figure is found by its label in the finding, or by its note, as in "Says text reminders are free".
        const fig = (f.facts ? facts.figures.find((x) => x.note === f.facts![0]) : undefined) ?? facts.figures.find((x) => f.plain.toLowerCase().includes(x.label.toLowerCase())) ?? facts.figures.find((x) => !!f.fact && (f.fact === x.note || f.fact.endsWith(` ${x.note}`)));
        const counted = /number of (\w+)/.exec(f.plain)?.[1];
        // Asked the way customers ask: "How long is the free trial at X?", "How much does X Pro cost?".
        const plan = fig && /^([A-Z][\w-]*(?:\s+[A-Z][\w-]*)*)\s+(?:plan\s+)?price$/.exec(fig.label)?.[1];
        const ask = fig && (fig.question ?? (/\btrial\b/i.test(fig.label) ? `How long is the free trial at ${n}?` : plan ? `How much does ${plan.startsWith(n) ? plan : `${n} ${plan}`} cost?` : `What is the ${brandLabel(n, fig.label, facts.aliases)}?`));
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
  counter = 0;
  const results = answers.map((a) => checkAnswer(facts, a));
  const findings = results.flatMap((r) => r.findings);
  const bySeverity: Record<Severity, number> = { high: 0, medium: 0, low: 0 };
  const byKind: Record<Kind, number> = { 'wrong-fact': 0, 'risky-claim': 0, 'missing-risk': 0, 'out-of-date': 0, 'dated-answer': 0, 'not-in-facts': 0, 'missed-brand': 0 };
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
