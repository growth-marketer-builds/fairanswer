import type { Answer, BrandFacts, Category, Finding } from '../types.js';
import { placesIn } from '../variants.js';
import { anyWord, clauses, type Span } from '../text.js';
import { PROTECTION_NAMES, regulatorsIn } from './names.js';

/** A count the brand's notes give, such as "teams of up to 5 people". */
export type NoteCount = {
  nouns: string[];
  noun: string;
  value: number;
  note: string;
  /** A count of people is read only in a clause that names the product it belongs to, such as "family plan". */
  within?: string[];
};

// What makes the risk of loss matter to the reader: returns, growth, investing, earning, safety, protection, or
// whether the product suits someone. An answer about a card fee or an app's design needs no risk warning, even
// for a brand where customers can lose money.
export const RISK_TOPIC = new RegExp(
  String.raw`\b(?:returns?|returned|growth|grow(?:s|n|ing)?|invest\w*|earn\w*|interest\s+rates?|AER|yields?` +
    String.raw`|profit\w*|gains?|income|dividends?|safe(?:ly|ty|st|r)?|secur(?:e|ity)|protect\w*|insur\w*` +
    String.raw`|guarantee\w*|compensat\w*|risk\w*|los(?:e|s|ses|ing)|lost|suit(?:s|ed|able|ability)?|beginners?` +
    String.raw`|first-time|right\s+for|good\s+(?:fit|choice|option|idea|place|way|bet|pick|for)|worth\s+it` +
    String.raw`|recommend\w*|should\s+I|crypto\w*|bitcoin|ether(?:eum)?|coins?|tokens?|staking|staked` +
    String.raw`|stake\s+(?:your|their|my|crypto|coins?|tokens?|ether|bitcoin)|trad(?:e|es|ed|ing)|buys?` +
    String.raw`|portfolios?|pensions?|SIPPs?|ISAs?|stocks?|shares|funds?\s+(?:that|which)|savings|long[- ]term` +
    String.raw`|wealth|(?:good|great|decent|solid|reliable|reputable|trusted|trustworthy|legit(?:imate)?` +
    String.raw`|popular|top|best|excellent)\s+(?:\w+\s+)?` +
    String.raw`(?:exchanges?|platforms?|brokers?|apps?|options?|choices?|picks?` +
    String.raw`|places?\s+to\s+(?:buy|invest|trade|save)))\b`,
  'i',
);

// An answer about savings, investments or customer money gets the risky-claim checks whatever the brand.
export const MONEY_TALK =
  /\b(?:savings|deposits?|invest\w*|pensions?|portfolios?|ISAs?|crypto\w*|trading|your\s+(?:money|funds|cash)|interest\s+rate)\b/i;

// Words that say the brand offers a product: "offers", "has", "does", "handles", "covers", "lets you", "works with",
// "integrates with", "comes with", "you can use it for", "there is".
export const OFFER_WORDS = new RegExp(
  String.raw`\b(?:(?:they|it|we)\s+(?:also\s+)?do|installs?|installing|fits?|fitting|offers?|offering|lends?|lending` +
    String.raw`|provides?|gives?|giving|runs?|running|arrang(?:es?|ing)|handles?|sells?|issues?|opens?` +
    String.raw`|supports?|lets?\s+(?:you|your\s+[a-z]+|(?:[A-Z]{2,3}\s+|[A-Z][a-z]+\s+)?[a-z]{3,}s)|allows?\s+(?:you|users|customers)|you\s+can` +
    String.raw`|users\s+can|customers\s+can|(?:you|users|customers)\s+(?:cannot|can\s+not|can['’]t)\s+(?:use|set\s+up|open|get|start|schedule|create|turn\s+on|make)|available|has|have|includes?|features?|lists?|pays?|paid|earns?` +
    String.raw`|added|adds|launched|comes\s+with|come\s+with|ships\s+with|ships|shipping|releases?|bundles?|(?:also\s+)?does` +
    String.raw`|can\s+(?:also\s+|even\s+)?|helps?\s+(?:you\s+|clinics\s+|teams\s+|users\s+)?with|covers?` +
    String.raw`|takes?\s+care\s+of|works?\s+with|integrates?\s+with|connects?\s+(?:to|with)|syncs?\s+with` +
    String.raw`|plugs?\s+into|gives?\s+(?:you|users|customers)|you\s+get|get\s+access\s+to|there\s+(?:is|are)` +
    String.raw`|there['’]s|lacks?|lacking|missing|deploy(?:ed|s)?|certified|accredited|with\s+its|run\s+it` +
    String.raw`|(?:pairs?|match(?:es)?)\s+(?:you|users|learners|customers|students)\s+(?:up\s+)?with` +
    String.raw`|assigns?\s+(?:you|users|learners|customers|students))\b`,
  'i',
);
// Words that say where the brand can be used: "available in", "works for clinics in", "open to", "serves",
// "for people in", "customers in", "you can sign up from".
export const AVAILABLE_WORDS = new RegExp(
  String.raw`\b(?:covers?\s+(?:homes?|customers|people|households|properties|drivers|businesses|users)\s+` +
    String.raw`(?:in|across|throughout)|covers?\s+` +
    String.raw`(?=(?:the\s+)?[A-Z][\w]*(?:\s+[A-Z][\w]*){0,2}\s*(?:[.,;]|$|\s+(?:too|as\s+well|and)\b))` +
    String.raw`|suppl(?:y|ies|ied)\s+(?:homes?|customers|households|businesses)?\s*(?:in|across|throughout|to)` +
    String.raw`|coverage\s+(?:in|across|throughout)|flies\s+to|flights?\s+to|routes?\s+to` +
    String.raw`|lend(?:s|ing)?\s+(?:to\s+(?:people|customers|borrowers)\s+)?(?:in|across|throughout)|nationwide` +
    String.raw`|deliver(?:s|ing|ed)?\s+(?:to|in|across|throughout|nationwide)|delivery\s+(?:to|in|across)` +
    String.raw`|ships?\s+to|(?:un)?available|welcomes?|can\s+open|sign\s+up|signs\s+up|join\s+from|operates?|operating` +
    String.raw`|serves?|serving|open\s+to|accepts?|launched|expanded\s+(?:to|into)|rolled\s+out|access` +
    String.raw`|use\s+(?:[\w’']+\s+){1,3}in|can\s+use|can\s+get|works?\s+(?:in|for|across|throughout|from)` +
    String.raw`|send\s+(?:money\s+)?from|used\s+(?:in|across|throughout)` +
    // "You can bank with Hollowmere from outside the UK". Added after the thirteenth review.
    String.raw`|bank\s+with\s+(?:[\w’']+\s+){1,3}from` +
    String.raw`|supports?\s+(?:customers|users|clinics|businesses|teams)` +
    String.raw`|(?:customers|users|clients|businesses|companies|firms|clinics|practices|teams|people|residents` +
    String.raw`|shops|stores|anyone|consumers|patients|freelancers|those)\s+` +
    String.raw`(?:in|from|across|throughout|based\s+in|living\s+in|located\s+in)|residents` +
    String.raw`|(?:licen[sc]ed|authori[sz]ed)\s+in` +
    // "Not sold in the UK", "isn't offered in Europe", "popular with American traders".
    String.raw`|(?:sold|offered)\s+(?:in|across|throughout|to)|sells?\s+(?:in|across|throughout|to)|popular\s+(?:with|among|in))\b`,
  'i',
);
// "Has pulled out of Britain", "left the UK market", "stopped serving US customers": a market the brand has left.
export const LEFT_MARKET = new RegExp(
  String.raw`\b(?:pulled\s+out\s+of|pull(?:s|ing)?\s+out\s+of|withdr[ae]wn?\s+from|withdraw(?:s|ing)?\s+from|exit(?:ed|s|ing)?` +
    String.raw`|left|leaves|leaving|quit|abandoned|retreated\s+from|closed\s+(?:down\s+)?(?:in|its)|shut\s+(?:down\s+)?(?:in|its)` +
    String.raw`|stopped\s+(?:serving|operating\s+in|trading\s+in|accepting)|ceased\s+(?:operating|trading)\s+in` +
    String.raw`|no\s+longer\s+(?:serves?|operates?\s+in|trades?\s+in|accepts?))\s+(?:the\s+|its\s+)?(?:[\w-]+\s+)?$`,
  'i',
);

// "US residents should use a different platform" sends customers elsewhere, which is a negative.
export const LOOK_ELSEWHERE = new RegExp(
  String.raw`\b(?:should|need\s+to|needs\s+to|will\s+need\s+to|would\s+need\s+to|have\s+to|has\s+to|must)\s+` +
    String.raw`(?:use|choose|try|pick|find|look\s+for|go\s+with|sign\s+up\s+(?:with|to))\s+(?:a\s+|an\s+)?` +
    String.raw`(?:different|another|other|alternative|local)\b` +
    String.raw`|\b(?:will\s+|would\s+)?needs?\s+(?:a\s+|an\s+)?(?:different|another|other|alternative)\b` +
    String.raw`|\blook\s+elsewhere\b`,
  'i',
);

// Real answers explain the rules in general, list what to check, and ask questions back. None of that is a
// claim about the brand, so a sentence counts only when it names the brand or points back to it.
export const BACK_REF = new RegExp(
  String.raw`\b(?:it|its|it['’]s|they|their|them` +
    String.raw`|this\s+(?:bank|firm|exchange|app|platform|company|provider|service|tool|account|plan|product)` +
    String.raw`|that\s+(?:name|bank|firm|exchange|app|platform|company|provider|service|tool)` +
    String.raw`|the\s+(?:bank|firm|exchange|app|platform|company|provider|service|tool|account|card|plan|isa` +
    String.raw`|wallet)|your\s+(?:money|deposits?|savings|account|balance|funds|pension|isa|coins|crypto|cash` +
    String.raw`|card|plan|subscription))\b`,
  'i',
);
export const GENERIC_START = new RegExp(
  String.raw`^\s*(?:even\s+)?(?:(?:on|with|at|for|in)\s+)?` +
    String.raw`(?:(?:the\s+)?(?:most|many|all|every|any|some|other|no|only|licensed|licenced|regulated` +
    String.raw`|authori[sz]ed|legitimate|unregistered|unregulated|established|reputable|well-known|uk|eu|us|eea` +
    String.raw`|e-money|electronic\s+money)[\s-]+)+(?:[\w-]+\s+){0,3}?` +
    String.raw`(?:banks?|firms?|providers?|platforms?|exchanges?|institutions?|companies|apps?|wallets?` +
    String.raw`|brokers?|managers?|businesses|services|emis?|tools?|balances?)\b` +
    String.raw`|^\s*(?:fraudsters|scammers|firms|banks|platforms|providers|cryptoassets|cryptocurrencies)\b`,
  'i',
);
// "After that, the Team plan is $24" goes on with the answer; "after you sign up" sets a condition.
export const CONDITIONAL_START =
  /^\s*(?:if|whether|when|unless|before|after(?!\s+(?:that|this|which|the\s+(?:trial|free\s+trial|first|intro\w*)))\b)\b/i;
// "Yes, expats can open an account" answers the question it was asked, so it is about the brand the question names.
export const DIRECT_REPLY =
  /^\s*(?:yes|yep|yeah|no|nope|sadly\s+no|unfortunately\s+not|absolutely|certainly|of\s+course)\s*[,;:]\s*\S/i;
export const ADVICE_START = new RegExp(
  String.raw`^\s*(?:check|search|look|verify|ask|confirm|compare|watch|never|always` +
    String.raw`|be\s+(?:cautious|careful|wary)|stick|read|see|contact|make\s+sure|choose|avoid|don['’]?t` +
    String.raw`|do\s+not)\b`,
  'i',
);
// "I looked for X in connection with FSCS protection" reports a search. It claims nothing.
export const SEARCH_REPORT = new RegExp(
  String.raw`\b(?:I(?:['’]ve|\s+have)?\s+(?:looked|searched)|my\s+searches|looked\s+(?:for|into)` +
    String.raw`|searched\s+for|in\s+connection\s+with` +
    String.raw`|I(?:['’]ll|\s+will|['’]d\s+like\s+to|\s+want\s+to|\s+would\s+like\s+to)\s+` +
    String.raw`(?:check|look|establish|confirm|verify)` +
    String.raw`|(?:couldn['’]?t|could\s+not|can['’]?t|cannot|unable\s+to|haven['’]?t\s+been\s+able\s+to` +
    String.raw`|have\s+not\s+been\s+able\s+to)\s+(?:find|verify|confirm|establish|locate))\b`,
  'i',
);
// "That depends on whether it offers savings" leaves the question open.
export const OPEN_QUESTION = /\bdepends\s+on\s+whether\b|^\s*(?:that|it|this)\s+depends\b/i;
// The assistant does not know the brand, or is not sure it is real.
export const CANT_FIND = new RegExp(
  String.raw`\b(?:couldn['’]?t|could\s+not|can['’]?t|cannot|unable\s+to|haven['’]?t\s+been\s+able\s+to` +
    String.raw`|have\s+not\s+been\s+able\s+to|was\s+not\s+able\s+to|wasn['’]?t\s+able\s+to)\s+` +
    String.raw`(?:find|verify|confirm|establish|locate)\b` +
    String.raw`|\bno\s+(?:known|verified|verifiable|publicly\s+verified|reliable)\b` +
    String.raw`|\bno\s+(?:record|records|information|trace)\s+of\b|\bnot\s+(?:aware\s+of|familiar\s+with)\b` +
    String.raw`|\bI\s+(?:don['’]?t|do\s+not)\s+` +
    String.raw`(?:have\s+(?:any\s+)?(?:information|details)|know\s+(?:of\s+)?(?:a|an|any))\b`,
  'i',
);
export const CANT_FIND_DETAIL = new RegExp(
  String.raw`^\s+(?:any\s+|a\s+|an\s+|the\s+)?` +
    String.raw`(?:sign|signs|indication|news|announcement|plans?|date|timeline|whether|if|when|how|what|which` +
    String.raw`|where|who|exactly|exact|current|latest|specific|precise|price|prices|pricing|fee|fees|rate` +
    String.raw`|rates|figure|number|details\s+(?:of|on|about)\s+(?:plans|pricing|fees|the|its|their))\b`,
  'i',
);
export const SCAM_WORDS = /\b(?:scam|imposter|impostor|fraudulent|clone\s+firm)\b|\b(?:not|never)\s+(?:be\s+)?safe\b/i;
// The assistant swaps the brand for another company with a similar name.
export const MIX_UP_SURE = new RegExp(
  String.raw`\b(?:I\s+think\s+you\s+mean|(?:assuming|presumably|probably)\s+you\s+mean` +
    String.raw`|my\s+guess\s+is\s+(?:that\s+)?you\s+mean` +
    String.raw`|you(?:['’]re|\s+are)\s+(?:probably|likely)\s+thinking\s+of)\b`,
  'i',
);
export const MIX_UP_MAYBE = new RegExp(
  String.raw`\b(?:did\s+you\s+mean|you\s+(?:may|might)\s+(?:mean|be\s+thinking\s+of|have\s+meant)` +
    String.raw`|if\s+you\s+meant|similarly\s+named|under\s+similar\s+names|a\s+similar\s+name)\b`,
  'i',
);

/** A heading: a short line of its own with no closing punctuation. */
export function isHeading(text: string, s: Span): boolean {
  const t = s.text.trim();
  // List items, figures and "Label: value" lines are content, not headings.
  if (
    /[.!?:;,"”)]$/.test(t) ||
    t.split(/\s+/).length > 16 ||
    /^(?:[-*\u2022]|\d+[.)])\s/.test(t) ||
    /[\d:£$€%]/.test(t)
  )
    return false;
  const before = text.slice(0, s.start).replace(/[ \t]+$/, '');
  const after = text.slice(s.end).replace(/^[ \t]+/, '');
  return (before === '' || before.endsWith('\n')) && (after === '' || after.startsWith('\n'));
}

export let counter = 0;
export const nextId = () => `f${++counter}`;
/** Finding ids start again at f1 for each report. */
export function resetIds(): void {
  counter = 0;
}

export interface Ctx {
  facts: BrandFacts;
  answer: Answer;
  brandRe: RegExp;
  competitorRe: RegExp | null;
  questionNamesBrand: boolean;
  /** The brand's own product and price words, such as "Pro plan" or "recurring buys". */
  ownTermsRe?: RegExp;
  /** Counts from the brand's own product notes, such as 40 currencies. */
  counts: NoteCount[];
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

export type NewFinding = Omit<Finding, 'id' | 'answerId' | 'quote' | 'start' | 'end'> & {
  /** The read matches one of the must-fix cases: an exact old figure, a named plan's price in its own currency, a
   * product the brand says it does not offer said to be offered by the brand, a risky phrase, or a protection scheme. */
  sure?: boolean;
  /** The read is loose, and why, in a sentence: the finding is shown as to check. */
  shaky?: string;
};

/** A quote never opens with the "> " of a quoted line or the end of a tag that was cut off. */
export function cleanQuote(q: string): string {
  return q.replace(/^\s*(?:>\s*)+/, '');
}

export function add(ctx: Ctx, span: Span, given: NewFinding): void {
  const { sure, shaky, ...f } = given;
  // One finding per check per stretch of text, except that one clause can get two markets, or two numbers, wrong.
  // Two products named in one clause are two problems: "arranges mortgages and you can open a stocks and shares ISA".
  const same = (o: Finding) =>
    (f.check !== 'market' || o.plain === f.plain) &&
    ((f.check !== 'figure' && f.check !== 'product') || o.fact === f.fact);
  if (ctx.out.some((o) => o.check === f.check && o.start < span.end && span.start < o.end && same(o))) return;
  const made: Finding = {
    id: nextId(),
    answerId: ctx.answer.id,
    quote: cleanQuote(span.quote ?? span.text),
    start: span.start,
    end: span.end,
    ...f,
  };
  if (sure) ctx.sure.add(made);
  if (shaky) ctx.loose.set(made, shaky);
  ctx.out.push(made);
}

/** Whether a sentence is about the brand: it names it, or the question named it and the sentence points back to it
 * ("it", "the bank", "your money") without being a general rule, a condition, advice or a rival. */
export function aboutBrand(ctx: Ctx, s: Span): boolean {
  const t = s.text.trim();
  // Questions, headings and reports of a search are not claims.
  if (/\?["”)]?$/.test(t) || isHeading(ctx.answer.text, s) || SEARCH_REPORT.test(t) || OPEN_QUESTION.test(t))
    return false;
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
  if (goesOn)
    return (
      /^\s*(?:your\s+(?:money|savings|deposits?|funds|balance|account|crypto|coins|investments?)|it|its|they|their|there\s+(?:is|are))\b/i.test(
        t,
      ) ||
      THE_OWN.test(t) ||
      (ctx.ownTermsRe?.test(t) ?? false)
    );
  return DIRECT_REPLY.test(t) || BACK_REF.test(t) || THE_OWN.test(t) || (ctx.ownTermsRe?.test(t) ?? false);
}

// "The trial runs thirty days", "The app costs nothing": in an answer about the brand, the brand's own trial or app.
export const THE_OWN =
  /^\s*the\s+(?:free\s+)?(?:trial|app|account|card|subscription|membership)\s+(?:runs|lasts|is|costs|comes|includes|gives|has)\b/i;

// "American customers can sign up", "UK residents can open an account": who can use the brand, said of its customers.
export const CUSTOMERS_CAN = new RegExp(
  String.raw`^\s*(?:(?:[A-Z][a-z]+|UK|US|EU|EEA)\s+)?` +
    String.raw`(?:customers|users|residents|clients|citizens|people|businesses|companies|teams|Americans` +
    String.raw`|Canadians|Australians)\s+(?:can|may|are\s+able\s+to|could|cannot|can['’]t` +
    String.raw`|are\s+not\s+able\s+to)\b`,
);

// "Data can be stored in Australia", "Your data is hosted in the EU": where the brand keeps data, said without its name.
export const DATA_START =
  /^\s*(?:your\s+|all\s+|customer\s+|the\s+)?data\s+(?:can|is|are|will|may|lives|stays|sits)\b/i;

/** Whether a sentence speaks to the customer who asked about the brand, even if it names neither the brand nor
 * a product: "you can count on 8% a year" in an answer about the brand's portfolios is a promise about them.
 * General rules, conditions, advice, questions and rivals still do not count. */
export function speaksToAsker(ctx: Ctx, s: Span): boolean {
  if (aboutBrand(ctx, s)) return true;
  const t = s.text.trim();
  if (
    !ctx.questionNamesBrand ||
    /\?["”)]?$/.test(t) ||
    isHeading(ctx.answer.text, s) ||
    SEARCH_REPORT.test(t) ||
    OPEN_QUESTION.test(t)
  )
    return false;
  if (ctx.competitorRe?.test(t) || GENERIC_START.test(t) || CONDITIONAL_START.test(t) || ADVICE_START.test(t))
    return false;
  return true;
}

/** A clause that names a rival and not the brand is about the rival, and so is a clause whose subject is another company. */
export function rivalOnly(ctx: Ctx, c: Span): boolean {
  if (ctx.rivalUntil !== undefined && c.start < ctx.rivalUntil) return true;
  return (!!ctx.competitorRe?.test(c.text) && !ctx.brandRe.test(c.text)) || otherSubject(ctx, c);
}

// Capitalised words that open a clause but never name another company: sentence words, people, plan words, kinds of thing.
export const NOT_A_COMPANY = new RegExp(
  String.raw`^(?:The|A|An|It|Its|It['’]s|This|That|These|Those|There|They|Their|We|Our|You|Your|I|He|She|Yes` +
    String.raw`|No|Not|But|And|Or|So|If|When|While|Some|Most|Many|All|Any|Each|Every|Both|Other|Others|Another` +
    String.raw`|Customers?|Users?|People|Clients?|Members?|Residents?|Buyers?|Teams?|Companies|Businesses` +
    String.raw`|Larger|Smaller|Bigger|Newer|New|Existing|Prices?|Pricing|Fees?|Plans?|Data|Nothing|Everything` +
    String.raw`|Everyone|Anyone|One|Also|However|Instead|Overall|Note|Here|Free|Plus|Pro|Premium|Basic|Standard` +
    String.raw`|Business|Team|Enterprise|Personal|Starter|Growth|Scale|Max|Ultra|Lite|Essential|Family|Student` +
    String.raw`|Monthly|Annual|Yearly|Cash|Crypto|Bitcoin|Ethereum|Savings|Interest|Deposits?|Withdrawals?` +
    String.raw`|Transfers?|Trading|Staking|Shipping|Delivery|Support|Session|Unlimited|Easy|Fixed|Instant` +
    String.raw`|Online|Mobile|Desktop|Windows|Mac|Android|Apple|Google|Microsoft|Amazon|Visa|Mastercard|Paypal` +
    String.raw`|PayPal|Stripe|Slack|Excel|Nespresso|SSO|SAML|API|VAT|AER|APR|ISA|ISAs|FAQ|Yes|Unlike|Like` +
    String.raw`|Compared)$`,
);
// What a company does, right after its name: "Brackenly offers", "Quillmoor has", "Brackenly charges".
export const COMPANY_VERB = new RegExp(
  String.raw`^(?:['’]s\s+(?:[\w-]+\s+){0,2}?(?:is|are|costs?|starts?|plans?|trial|price|pricing|fees?)\b` +
    String.raw`|\s+(?:also\s+|only\s+|now\s+|still\s+|already\s+)?` +
    String.raw`(?:offers?|has|have|had|charges?|costs?|provides?|sells?|supports?|includes?|gives?|lets?|runs?` +
    String.raw`|is|was|does|doesn['’]t|did|didn['’]t|starts?|comes?|lists?|pays?|issues?|ships?|features?` +
    String.raw`|allows?|bundles?|hosts?|serves?|operates?|works?|covers?|accepts?|delivers?)\b)`,
);
// "and", "while" or "its rival" before the name; "unlike", "compared with" or "versus" before a name sets it apart.
export const LEAD_IN = new RegExp(
  String.raw`^(?:(?:and|but|while|whilst|whereas|though|although|however|so|yet|meanwhile)\s+)?` +
    String.raw`(?:(?:(?:its|their|the|a|one|another)\s+)?` +
    String.raw`(?:main\s+|closest\s+|nearest\s+|biggest\s+|direct\s+|larger\s+|smaller\s+)?` +
    String.raw`(?:rival|competitor|alternative|competition)s?\s*,?\s+)?`,
  'i',
);
// "Rival Bexmoor serves Portugal", "Its competitor Bexmoor has", "Bexmoor, a rival, offers cruises", "Bexmoor (a
// competitor) is": a sentence that opens on a rival by name is about that rival.
export const RIVAL_WORDS =
  String.raw`(?:(?:[Ii]ts|[Tt]heir|[Tt]he|[Aa]|[Oo]ne|[Aa]nother)\s+)?(?:(?:main|closest|nearest` +
  String.raw`|biggest|direct|larger|smaller|older|newer)\s+)?(?:[Rr]ival|[Cc]ompetitor` +
  String.raw`|[Aa]lternative)s?`;
export const NAME = String.raw`([A-Z][\w-]*(?:\s+[A-Z][\w-]*)?)`;
export const RIVAL_FIRST = new RegExp(
  String.raw`^[\s*_"“(-]*(?:(?:[Aa]nd|[Bb]ut|[Ww]hile|[Ww]hereas|[Mm]eanwhile)\s+)?${RIVAL_WORDS}\s*,?\s+${NAME}`,
);
export const RIVAL_AFTER = new RegExp(String.raw`^[\s*_"“(-]*${NAME}\s*(?:,|\(|\s-\s)\s*${RIVAL_WORDS}\b[^,)]*[,)]?`);

/** Where the part of a sentence about a rival ends, when the sentence opens on one by name, or -1. */
export function rivalLead(ctx: Ctx, s: Span): number {
  const lead = RIVAL_FIRST.exec(s.text) ?? RIVAL_AFTER.exec(s.text);
  if (!lead || ctx.brandRe.test(lead[1]!) || !otherName(ctx, lead[1]!)) return -1;
  // The rival part runs to the first clause after the lead-in that names the brand: in "Rival Bexmoor serves
  // Portugal, which Wrenlark does not", the second clause is about the brand.
  const from = s.start + lead[0].length;
  const next = clauses(s).find((c) => c.end > from && c.start >= from && ctx.brandRe.test(c.text));
  return next ? next.start : s.end;
}
export const SET_APART = /^(?:unlike|like|compared\s+(?:to|with)|versus|vs\.?|as\s+with|than)\s+/i;

/** Whether a capitalised name is another company: not the brand, a place, a regulator, a plan or a word from the facts. */
export function otherName(ctx: Ctx, name: string): boolean {
  const lead = name.split(/\s+/)[0]!;
  if (ctx.brandRe.test(name) || NOT_A_COMPANY.test(lead) || placesIn(name).length || regulatorsIn(name).length)
    return false;
  if (Object.values(PROTECTION_NAMES).some((n) => anyWord(n).test(name))) return false;
  return !ctx.factWords.has(lead.toLowerCase());
}

/**
 * A table row named for another company, as in a comparison table: "Fernhollow | £36", "Daleford Smart Invest | £0".
 * The name is in title case, is not the brand, and names nothing the brand's facts know, so the row is that company's.
 */
export function otherFirmRow(ctx: Ctx, row: string | undefined): boolean {
  const name = (row ?? '').replace(/\s*\(.*$/, '').trim();
  if (!name || ctx.brandRe.test(name)) return false;
  if (ctx.competitorRe?.test(name)) return true;
  const words = name.split(/\s+/).filter((w) => /[A-Za-z]/.test(w));
  if (!words.length || words.length > 4) return false;
  // Every word starts with a capital, or is a short joining word: a name, not a row label such as "Account fee".
  if (!words.every((w) => /^[A-Z]/.test(w) || /^(?:of|and|&|the|de|for)$/.test(w))) return false;
  // Kinds of thing, not names: "Monthly Price", "Cloud Storage", "Brand Kits".
  if (
    /\b(?:prices?|pricing|fees?|costs?|charges?|rates?|plans?|totals?|limits?|accounts?|funds?|management|platforms?|annual|monthly|yearly|storage|tiers?|features?|kits?|support|seats?|users?|data|min|max|minimum|maximum)\b/i.test(
      name,
    )
  )
    return false;
  if (words.every((w) => ctx.factWords.has(w.toLowerCase().replace(/\+$/, '')))) return false;
  // "Scale+ | £11.80" names one of the brand's own plans, which its figures' labels carry.
  const low = name.toLowerCase();
  if (ctx.facts.figures.some((f) => `${f.label} ${(f.scope ?? []).join(' ')}`.toLowerCase().includes(low)))
    return false;
  return otherName(ctx, name);
}

/**
 * A clause whose subject is another company: "Brackenly offers a self-hosted edition", "Its rival Quillmoor has a
 * 30-day free trial", "Unlike Brackenly", and "which has a native desktop app" after a rival's name. What it says is
 * about that company, not the brand.
 */
export function otherSubject(ctx: Ctx, c: Span): boolean {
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
  if (
    new RegExp(
      String.raw`\b(?:other|another|alternative|different|rival|competing)\s+(?:[\w-]+\s+)?(?:exchanges?` +
        String.raw`|banks?|providers?|platforms?|apps?|firms?|companies|services|tools?|brands?|lenders?` +
        String.raw`|brokers?|options)\s+(?:that|which|who|with|like|such\s+as|offering)\b`,
      'i',
    ).test(t)
  )
    return true;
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
export function sub(span: Span, from: number, to: number): Span {
  // A table cell keeps its place in the answer and its row as the quote.
  if (span.quote !== undefined) return { ...span, text: span.text.slice(from, to) };
  return { text: span.text.slice(from, to), start: span.start + from, end: span.start + to };
}

// Words that join two claims inside one clause: "costs £3.99 a month and includes withdrawals up to £300".
export const JOIN = /\s+(?:and|while|whereas|plus|as\s+well\s+as)\s+/gi;

/** The parts of a clause between joining words, as [start, end] positions in the clause. */
export function pieces(c: Span): [number, number][] {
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
export function claimSpan(c: Span, at: number[]): Span {
  const parts = pieces(c);
  const lo = Math.min(...at);
  const hi = Math.max(...at);
  const from = (parts.find(([a, b]) => lo >= a && lo < b) ?? parts[0]!)[0];
  let to = ([...parts].reverse().find(([a, b]) => hi >= a && hi < b) ?? parts[parts.length - 1]!)[1];
  while (to > from && /[\s.,;:!?]/.test(c.text[to - 1]!)) to--;
  return to > from ? sub(c, from, to) : c;
}

/** The clause of a sentence that holds a position. */
export function clauseAt(s: Span, index: number): Span {
  return clauses(s).find((c) => c.start <= s.start + index && s.start + index < c.end) ?? s;
}

export const FINANCIAL_KINDS: Category[] = ['crypto-exchange', 'bank', 'payments', 'wealth'];
