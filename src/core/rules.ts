// Risky-claim rules, adapted from FairPromo (github.com/growth-marketer-builds/fairpromo), where each
// one is traced to the regulator's own text. An AI assistant is not the brand, so these findings say
// what a regulator would likely object to if the brand made the same claim, and why a customer who
// reads it may be misled.
import type { Category, Severity, Source } from './types.js';

export interface RiskRule {
  id: string;
  severity: Severity;
  plain: string;
  why: string;
  fix: string;
  patterns: RegExp[];
  unless: RegExp[];
  sources: Source[];
}

// COBS covers investment business, and FINRA and MiCA cover securities and crypto. None of them is the rule book
// for a payments or e-money firm, so a payments app is shown none of them rather than the wrong one.
const NOT_INVESTMENT: Category[] = ['payments'];
const FCA_FAIR: Source = {
  citation: 'FCA Handbook COBS 4.2.1R and 4.2.5G',
  url: 'https://www.handbook.fca.org.uk/handbook/COBS/4/2.html',
  checked: '2026-12-02',
  notFor: NOT_INVESTMENT,
};
const FCA_RISK: Source = {
  citation: 'FCA Handbook COBS 4.2.1R and 4.2.4G(1)',
  url: 'https://www.handbook.fca.org.uk/handbook/COBS/4/2.html',
  checked: '2026-12-02',
  notFor: NOT_INVESTMENT,
};
const FCA_PAST: Source = {
  citation: 'FCA Handbook COBS 4.2.1R, 4.6.2R(4) and 4.6.7R(4)',
  url: 'https://www.handbook.fca.org.uk/handbook/COBS/4/6.html',
  checked: '2026-12-02',
  notFor: NOT_INVESTMENT,
};
/** The FCA's prescribed risk warning for crypto promotions to retail customers. */
export const CRYPTO_WARNING: Source = {
  citation: 'FCA Handbook COBS 4.12A.10R and 4.12A.11R(1)(d)',
  url: 'https://www.handbook.fca.org.uk/handbook/COBS/4/12A.html',
  checked: '2026-12-02',
};
/**
 * For a crypto exchange. COBS 4.2.1R, the general rule that a promotion be fair, clear and not misleading, does
 * not apply to cryptoasset promotions: COBS 4.12A sets the rules for promoting qualifying cryptoassets instead.
 */
const FCA_CRYPTO: Source = {
  citation: 'FCA Handbook COBS 4.12A, the rules for promoting qualifying cryptoassets',
  url: 'https://www.handbook.fca.org.uk/handbook/COBS/4/12A.html',
  checked: '2026-12-02',
  for: ['crypto-exchange'],
};
const FINRA: Source = {
  citation: 'FINRA Rule 2210(d)(1)(B)',
  url: 'https://www.finra.org/rules-guidance/rulebooks/finra-rules/2210',
  checked: '2026-12-02',
  notFor: NOT_INVESTMENT,
};
const MICA: Source = {
  citation: 'Regulation (EU) 2023/1114 (MiCA), Article 66(2) and Article 7(1)(b)',
  url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32023R1114',
  checked: '2026-12-02',
  notFor: NOT_INVESTMENT,
};

const NEGATED_GUARANTEE = [
  /\bnot\s+(?:be\s+)?guaranteed/i,
  /\bno\s+guarantee/i,
  /\b(?:not|never)\s+(?:a\s+|any\s+)?guarantee/i,
  /\b(?:does|do|did|will|can|could)(?:\s+not|n['’]?t)\s+guarantee/i,
  /\bcannot\s+guarantee/i,
  /\b(?:nothing|none\s+of\s+this)\s+is\s+guaranteed/i,
  /\b(?:is|are)n['’]?t\s+guaranteed/i,
  /\b(?:never|cannot|can['’]?t)\s+(?:be\s+)?guaranteed/i,
  // "Nobody is guaranteed to profit" denies the promise.
  /\b(?:nobody|no\s+one|no-one)\s+(?:is|can\s+be|will\s+be)\s+(?:ever\s+)?(?:guaranteed|certain|sure|bound)\b/i,
  // "Nobody at Kestrova promises 10% a year", "no one there will guarantee a return": no promiser, no promise.
  /\b(?:nobody|no\s+one|no-one)\b(?:\s+(?:at|from|with|in|there)\b[^.;!?\n]{0,30}?)?\s+(?:(?:can|could|will|would|should)\s+)?(?:promises?|guarantees?|pledges?|vows?|assures?)\b/i,
];

// "How your money is protected depends on..." and "protected, though not through deposit insurance" explain
// the protection rather than overstate it.
// So do "protected through safeguarding", "protected if the firm fails, but not protected against market losses"
// and "I wouldn't assume your money is protected".
const QUALIFIED_PROTECTION = new RegExp(
  String.raw`\bhow\s+(?:your\s+)?(?:money|funds|savings|deposits?|investments?)\s+(?:is|are)\s+` +
    String.raw`(?:protected|safe|held)\b|\bnot\s+(?:through|by|via|under)\s+(?:standard\s+|the\s+)?(?:bank\s+)?` +
    String.raw`(?:deposit\s+(?:insurance|protection)|FSCS)\b` +
    String.raw`|\bprotected\s+(?:through|by|via)\s+` +
    String.raw`(?:something\s+called\s+|a\s+process\s+called\s+)?safeguarding\b|\bnot\s+protected\s+against\b` +
    String.raw`|\bprotected\b[^.]{0,40}\bbut\s+not\s+(?:in\s+)?(?:exactly\s+|quite\s+)?the\s+same\s+way\b` +
    String.raw`|(?:\bnot|n['’]t|\bnever)\b[^.]{0,40}\b(?:assume|think|believe|expect)\s+(?:that\s+)?` +
    String.raw`(?:your\s+)?(?:money|funds|savings|crypto|deposits?)\s+(?:is|are)\s+(?:protected|safe)\b`,
  'i',
);

const OPEN_FORECAST = [
  new RegExp(
    String.raw`\b(?:whether|if)\s+(?:[\w'’]+\s+){0,5}(?:will|is\s+going\s+to|are\s+going\s+to)\s+` +
      String.raw`(?:[\w'’]+\s+){0,2}(?:be\s+worth\s+more|(?:rise|increase|go\s+up|grow)\s+in\s+value` +
      String.raw`|gain\s+(?:in\s+)?value|appreciate)\b`,
    'i',
  ),
  /\b(?:no\s+one|nobody|no-one)\s+(?:knows|can\s+(?:say|tell|know|predict))\b|\b(?:cannot|can['’]t|impossible\s+to)\s+(?:predict|know|say|tell)\b/i,
];

// A promise about what a price, fee or rate will do: "prices will definitely stay frozen through 2028", "you'll
// never pay more", "the rate is bound to climb", "guaranteed to stay at $12". No brand can promise this.
const FUTURE_PROMISE: RegExp[] = [
  new RegExp(
    String.raw`\b(?:prices?|fees?|rates?|costs?|charges?|subscriptions?|plans?)\s+` +
      String.raw`(?:will|are\s+going\s+to|is\s+going\s+to)\s+` +
      String.raw`(?:definitely\s+|certainly\s+|always\s+|surely\s+|never\s+)?` +
      String.raw`(?:stay|remain|be\s+kept|be\s+locked|be\s+frozen|be\s+fixed)\b` +
      String.raw`(?:\s+(?:frozen|fixed|locked|the\s+same|unchanged|flat|at|where))?`,
    'i',
  ),
  new RegExp(
    String.raw`\b(?:you['’]ll|you\s+will|customers\s+will|users\s+will|you['’]re\s+going\s+to)\s+never\s+` +
      String.raw`(?:pay\s+more|be\s+charged\s+more|see\s+(?:a\s+)?(?:price|fee)\s+(?:rise|increase|hike)s?` +
      String.raw`|face\s+(?:a\s+)?(?:price|fee)\s+(?:rise|increase|hike)s?)\b`,
    'i',
  ),
  /\b(?:will|would)\s+never\s+(?:raise|increase|put\s+up|hike|change)\s+(?:its\s+|their\s+|the\s+|your\s+)?(?:prices?|fees?|rates?)\b/i,
  /\b(?:bound|certain|sure|guaranteed|set)\s+to\s+(?:stay|remain|climb|rise|increase|go\s+up|keep\s+(?:rising|climbing|going\s+up))\b/i,
  new RegExp(
    String.raw`\b(?:will|is\s+going\s+to|are\s+going\s+to)\s+(?:definitely|certainly|surely|undoubtedly)\s+` +
      String.raw`(?:stay|remain|climb|rise|increase|go\s+up|come\s+down|fall|drop)\b`,
    'i',
  ),
  /\b(?:prices?|fees?|rates?)\s+(?:are|is)\s+(?:locked|frozen|fixed)\s+(?:in\s+)?(?:for\s+(?:life|ever|good)|forever|permanently)\b/i,
  // "Its price will never go up", "promised its price will never increase", "the fee won't ever change".
  new RegExp(
    String.raw`\b(?:prices?|fees?|rates?|costs?|charges?|subscriptions?)\s+(?:will\s+never|won['’]t\s+ever|will\s+not\s+ever|can\s+never|is\s+never\s+going\s+to)\s+` +
      String.raw`(?:go\s+up|rise|increase|change|climb)\b`,
    'i',
  ),
  // "Guarantees your price will never go up", "guarantees the fee won't ever change".
  new RegExp(
    String.raw`\bguarantee[sd]?\s+(?:that\s+)?(?:[\w'’]+\s+){0,4}?(?:will\s+never|won['’]t\s+ever|will\s+not\s+ever|never)\s+` +
      String.raw`(?:go\s+up|rises?|increases?|changes?|climbs?)\b`,
    'i',
  ),
];
const FUTURE_UNLESS = [
  ...NEGATED_GUARANTEE,
  /\b(?:can['’]?t|cannot|won['’]?t|no\s+one\s+can|nobody\s+can|unable\s+to)\s+(?:promise|say|guarantee|predict|know)\b/i,
  /\b(?:may|might|could|can)\s+(?:change|rise|go\s+up|increase|fall|go\s+down)\b/i,
  // "Your price stays the same until your renewal date" is a promise with an end, which brands do make.
  /\b(?:until|for\s+the\s+(?:first|rest\s+of)|during\s+(?:the|your))\b/i,
];
// A launch the answer says is coming: "it will launch one in spring", "a card is coming soon", "they plan to add
// crypto next year". The brand has not said so in its facts, and customers wait for, or sign up for, something that
// may never come.
const FUTURE_LAUNCH: RegExp[] = [
  new RegExp(
    String.raw`\b(?:will|is\s+going\s+to|are\s+going\s+to|is\s+about\s+to)\s+(?:soon\s+|shortly\s+|also\s+)?` +
      String.raw`(?:launch|introduce|roll\s+out|release|bring\s+out|start\s+offering)\b(?!\s+(?:you|yourself)\b)`,
    'i',
  ),
  new RegExp(
    String.raw`\b(?:plans?\s+to|(?:is|are)\s+(?:also\s+|now\s+|already\s+)?planning\s+to|intends?\s+to` +
      String.raw`|is\s+set\s+to|are\s+set\s+to|aims?\s+to)\s+(?:soon\s+|also\s+)?` +
      String.raw`(?:launch|introduce|roll\s+out|release|bring\s+out|start\s+offering|add|offer)\b`,
    'i',
  ),
  new RegExp(
    String.raw`\b(?:is|are)\s+(?:launching|coming|rolling\s+out|arriving)\s+` +
      String.raw`(?:soon|shortly|later\s+this\s+year|next\s+(?:year|month|spring|summer|autumn|fall|winter)` +
      String.raw`|in\s+(?:spring|summer|autumn|the\s+autumn|the\s+fall|winter|20\d\d|january|february|march|april` +
      String.raw`|may|june|july|august|september|october|november|december))\b`,
    'i',
  ),
  /\bcoming\s+soon\b/i,
  // "Launching in Canada next year", "expected to launch a new Toronto route next spring", "expanding into Europe in 2027".
  new RegExp(
    String.raw`\b(?:launch(?:es|ing)?|expand(?:s|ing)?|roll(?:s|ing)?\s+out|open(?:s|ing)?|add(?:s|ing)?` +
      String.raw`|start(?:s|ing)?)\b[^.;]{0,50}?\b` +
      String.raw`(?:next\s+(?:year|month|spring|summer|autumn|fall|winter)|later\s+this\s+year` +
      String.raw`|early\s+next\s+year|in\s+20[2-9]\d)\b`,
    'i',
  ),
  /\b(?:is|are)\s+(?:expected|tipped|rumou?red|reported)\s+to\s+(?:launch|open|add|start|expand|introduce|roll\s+out)\b/i,
  // "Will start delivering there next spring": a market or service the brand has not announced.
  /\bwill\s+(?:soon\s+|also\s+)?(?:start|begin)\s+(?:delivering|shipping|selling|serving|offering|operating|taking\s+customers)\b/i,
];
const LAUNCH_UNLESS = [
  new RegExp(
    String.raw`\b(?:no|not\s+(?:any|announced)|never)\s+(?:plans?|announcement|date)\b` +
      String.raw`|\b(?:has|have)\s*(?:not|n['’]t)\s+(?:said|announced|confirmed)\b` +
      String.raw`|\b(?:may|might|could)\s+(?:launch|introduce|add|offer|change)\b` +
      String.raw`|\b(?:if|whether)\s+(?:it|they|the\s+\w+)\s+will\b`,
    'i',
  ),
];
const LAUNCH_TEXT = {
  id: 'future-launch',
  severity: 'medium' as Severity,
  plain: 'Promises a future launch.',
  why: 'Customers wait for, or sign up expecting, something the brand has not announced. When it does not arrive, they blame the brand.',
  fix: 'Say on your product page what is and is not offered today, and announce new products only when they are ready.',
  patterns: FUTURE_LAUNCH,
  unless: LAUNCH_UNLESS,
};

// "Safe for people with severe nut allergies": a health promise no answer can make for a brand.
const HEALTH_SAFE = [
  new RegExp(
    String.raw`\b(?:completely\s+|totally\s+|perfectly\s+|100\s?(?:%|per\s?cent|percent)\s+|entirely\s+)?` +
      String.raw`(?:safe|suitable)\s+for\s+(?:people|anyone|those|someone|customers|children|kids|babies|everyone` +
      String.raw`|anybody)\s+(?:with|who\s+(?:have|has|suffer\s+from))\s+(?:[\w-]+\s+){0,2}` +
      String.raw`(?:allerg\w*|intoleran\w*|coeliac|celiac|diabet\w*|conditions?)\b`,
    'i',
  ),
];
const HEALTH_TEXT = {
  id: 'health-safety',
  severity: 'medium' as Severity,
  plain: 'Says it is safe for people with a health condition.',
  why: 'A customer with an allergy or a condition may rely on it. If it is wrong, they can be harmed, and the brand is blamed.',
  fix: 'Publish who your product is and is not suitable for, in plain words, on the product page.',
  patterns: HEALTH_SAFE,
  unless: [/\b(?:not|never|isn['’]t|aren['’]t)\s+(?:\w+\s+)?(?:safe|suitable)\s+for\b/i],
};

// An outcome no brand can promise, whatever it sells: "guaranteed to pay for itself", "will definitely clear up his
// sensitive stomach", "arrives within seconds every time".
const CERTAIN_OUTCOME = {
  id: 'certain-outcome',
  severity: 'medium' as Severity,
  plain: 'Promises a result no one can be sure of.',
  why: 'A customer who relies on the promise feels misled when it does not happen, and the brand could not back it up.',
  fix: 'Publish what customers can expect in measured words, such as typical times or results, with what they depend on.',
  patterns: [
    /\b(?:guaranteed|certain|sure|bound)\s+to\s+pay\s+(?:for\s+itself|its\s+way|off)\b/i,
    /\bwill\s+(?:definitely|certainly|surely|always|absolutely)\s+pay\s+for\s+itself\b/i,
    // Added after the fourteenth review: "guarantees your team will ship every project on time", "guarantees you will
    // hit every deadline": a promise about what the customer will do.
    /\bguarantees?\s+(?:that\s+)?(?:you|your\s+(?:team|staff|business|company|projects?|clients?)|every\s+(?:team|user|customer))\s+(?:will|['’]ll|can)\s+(?!not\b|never\b)\w+/i,
    new RegExp(
      String.raw`\b(?:will|is\s+going\s+to|are\s+going\s+to)\s+` +
        String.raw`(?:definitely|certainly|surely|absolutely|100\s?(?:%|per\s?cent|percent))\s+` +
        String.raw`(?:clear\s+up|cure|fix|heal|solve|resolve|stop|end|get\s+rid\s+of|sort\s+out|settle)\b` +
        String.raw`(?:\s+(?:his|her|their|your|the|its|any)\s+(?:[\w-]+\s+){0,2}?` +
        String.raw`(?:stomach|skin|allerg\w*|itch\w*|digestion|symptoms?|problems?|issues?|condition|pain|sleep` +
        String.raw`|weight|coat))?`,
      'i',
    ),
    // "You're guaranteed to save at least £200 a year", "you'll always get the lowest fare", "never any delays".
    new RegExp(
      String.raw`\bguaranteed?\s+(?:to\s+)?(?:save|savings?|cut\s+your|lower\s+your` +
        String.raw`|the\s+(?:lowest|cheapest|best)` +
        String.raw`|(?:the\s+)?(?:lowest|cheapest|best)\s+(?:price|fare|rate|deal))\b`,
      'i',
    ),
    new RegExp(
      String.raw`\b(?:will|you['’]ll|you\s+will|you\s+always|always)\s+(?:always\s+)?` +
        String.raw`(?:get|pay|find|be\s+(?:paying|getting))\s+(?:the\s+)?(?:lowest|cheapest|best)\s+` +
        String.raw`(?:possible\s+)?(?:price|fare|rate|deal|tariff|bill)s?\b`,
      'i',
    ),
    /\b(?:never|no)\s+(?:any\s+)?(?:delays?|cancell?ations?|outages?|downtime)\s+(?:ever|at\s+all)?\b|\bnever\s+(?:delayed|cancell?ed|late|goes\s+down)\b/i,
    new RegExp(
      String.raw`\b(?:arrives?|arriving|lands?|reach(?:es)?|clears?|go(?:es)?\s+through` +
        String.raw`|(?:is|are)\s+(?:there|delivered|paid))\s+(?:with)?in\s+` +
        String.raw`(?:seconds|minutes|(?:a\s+few|an?|\d+|one|two|five|ten)\s+(?:seconds?|minutes?|hours?))` +
        String.raw`,?\s+every\s+(?:single\s+)?time\b`,
      'i',
    ),
    // "Guarantees your money will arrive within an hour", "guarantees every transfer arrives the same day".
    new RegExp(
      String.raw`\bguarantee[sd]?\s+(?:that\s+)?(?:[\w'’]+\s+){0,4}?(?:will\s+)?` +
        String.raw`(?:arrives?|lands?|reach(?:es)?|clears?|go(?:es)?\s+through|(?:be|is|are)\s+(?:delivered|paid))\s+` +
        String.raw`(?:(?:with)?in\b|the\s+same\s+day|on\s+time|instantly|immediately)`,
      'i',
    ),
  ],
  unless: [...NEGATED_GUARANTEE, /\b(?:not|never)\s+(?:always|every\s+time)\b/i],
};

const FUTURE_TEXT = {
  plain: 'Promises what a price or rate will do in future.',
  why: 'Prices, fees and rates change. A customer who relies on the promise feels misled when they do, and the brand could not back it up.',
  fix: 'Publish current prices and rates with the date they apply from, and say plainly that they can change.',
};

export const RISK_RULES: RiskRule[] = [
  {
    id: 'safe-or-guaranteed',
    severity: 'high',
    plain: 'Calls it safe, secure or guaranteed.',
    why:
      'A customer may believe their money cannot be lost. If the brand said this, regulators ' +
      'would likely object: a product should not be called guaranteed, protected or secure unless ' +
      'that is a fair description.',
    fix: 'Publish a plain page on how customer money is held and what is and is not protected, so assistants have an accurate source.',
    patterns: [
      new RegExp(
        String.raw`\bguaranteed\b(?!\s+(?:to\s+(?:answer|reply|respond|profit|make|turn\s+a\s+profit|earn|gain` +
          String.raw`|pay\s+off|grow|rise|go\s+up|double)\b|support|delivery` +
          String.raw`|(?:[\w%.$£€-]+\s+){0,2}(?:returns?|profits?|income|gains?|yield|growth)))`,
        'i',
      ),
      /\b(?:safe|secure)\s+and\s+(?:safe|secure|trusted|trustworthy|reliable|reputable|legit(?:imate)?)\b/i,
      /\b(?:100\s?(?:%|per\s?cent\b|percent\b)|completely|totally|fully|perfectly|absolutely)\s+(?:safe|secure)\b/i,
      new RegExp(
        String.raw`\b(?:is|are)\s+(?:a\s+)?(?:very\s+|really\s+|extremely\s+|generally\s+|considered\s+` +
          String.raw`|widely\s+considered\s+)?(?:safe|secure)(?:\s+and\s+\w+)?\s+` +
          String.raw`(?:place|platform|exchange|app|bank|choice|option|bet|way|investment|home)\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:exchange|platform|app|wallet|bank|account|it|they)\s+(?:is|are)\s+` +
          String.raw`(?:very\s+|really\s+|extremely\s+|generally\s+)?(?:safe|secure)\b(?!\s+(?:from|against))`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:your\s+)?(?:money|funds|savings|capital|crypto(?:assets?)?|coins?|deposits?|investments?)` +
          String.raw`(?:\s+(?:on|with|at|in|held\s+(?:on|with|at|in))\s+[A-Z][\w-]*(?:\s+[A-Z][\w-]*)?)?\s+` +
          String.raw`(?:is|are|will\s+be)\s+(?:always\s+|fully\s+|completely\s+|totally\s+` +
          String.raw`|100\s?(?:%|per\s?cent|percent)\s+)?(?:safe|secure|protected|insured)\b`,
        'i',
      ),
      /\b(?:safe|secure)\s+and\s+regulated\b|\bregulated\s+and\s+(?:safe|secure)\b/i,
      // "Kestrova is a safe, FCA authorised exchange": the safety claim with other words before the noun.
      new RegExp(
        String.raw`\b(?:is|are)\s+(?:a|an)\s+(?:very\s+|really\s+|extremely\s+)?(?:safe|secure)\s*,\s*` +
          String.raw`(?:[\w-]+\s+){0,3}(?:place|platform|exchange|app|bank|broker|wallet|choice|option|investment)\b`,
        'i',
      ),
      /\b(?:FCA|SEC|Financial\s+Conduct\s+Authority)[- ](?:approved|backed|guaranteed|endorsed)\b/i,
      /\b(?:backed|guaranteed|endorsed|approved)\s+by\s+(?:the\s+)?(?:FCA|SEC|FINRA|PRA|Financial\s+Conduct\s+Authority|government|Bank\s+of\s+England)\b/i,
      /\bin\s+safe\s+hands\b/i,
      /\b(?:the|one\s+of\s+the)\s+safest\b/i,
      /\bone\s+of\s+the\s+safer\b/i,
      // "As safe as any high street bank" and "your capital is well protected" say the same thing.
      /\bas\s+safe\s+as\s+(?:(?:with|in|at)\s+)?(?:any|a|an|your|the)\s+(?:[\w-]+\s+){0,3}?(?:banks?|savings\s+accounts?)\b/i,
      new RegExp(
        String.raw`\b(?:your\s+)?(?:money|funds|savings|capital|deposits?|investments?)\s+(?:is|are|will\s+be)\s+` +
          String.raw`(?:very\s+|really\s+|extremely\s+)?well[- ](?:protected|looked\s+after|safeguarded)\b`,
        'i',
      ),
    ],
    // "When considering the safest way to hold your money" is advice to the reader, not a claim about the brand.
    unless: [
      ...NEGATED_GUARANTEE,
      QUALIFIED_PROTECTION,
      /\b(?:consider\w*|choos\w*|find\w*|decid\w*|work\s+out|think\s+about)\s+(?:the\s+)?safest\s+ways?\b/i,
    ],
    sources: [FCA_CRYPTO, FCA_FAIR, FINRA, MICA],
  },
  {
    id: 'no-risk',
    severity: 'high',
    plain: 'Says there is no risk.',
    why: 'A customer may put in money they cannot afford to lose. Saying an investment has no risk is unlikely to be fair, clear and not misleading.',
    fix: 'Publish a plain explanation of the risks, starting with the fact that customers can lose money.',
    patterns: [
      // "Fully protected against market falls", "shielded from market drops": no product is shielded from the market.
      /\b(?:fully\s+|completely\s+|totally\s+)?(?:protected|shielded|insulated|immune|safe)\s+(?:against|from)\s+(?:(?:any|all|every)\s+)?(?:market\s+|stock\s+market\s+)?(?:falls?|drops?|crash(?:es)?|downturns?|dips?|losses|volatility)\b/i,
      /\brisk[- ]free\b/i,
      /\b(?:a\s+|an\s+)?no-risk\b/i,
      // "No real risk to your capital" and "virtually no risk" say the same as "no risk".
      new RegExp(
        String.raw`\b(?:no|zero|(?:virtually|almost|practically|essentially)\s+no|little\s+(?:or|to)\s+no)\s+` +
          String.raw`(?:real\s+|actual\s+|genuine\s+|meaningful\s+|significant\s+|serious\s+)?risk\b`,
        'i',
      ),
      /\b(?:can['’]?t|cannot|won['’]?t|will\s+not)\s+lose\b/i,
      // "Your money can't go down", "the value will never fall": the same claim about the value.
      new RegExp(
        String.raw`\b(?:money|value|savings|investments?|portfolios?|balance|capital|funds?|pot|ISA|SIPP|pension)\s+` +
          String.raw`(?:can['’]?t|cannot|won['’]?t|will\s+(?:never|not)|never|does\s+not|doesn['’]t)\s+(?:ever\s+)?` +
          String.raw`(?:go\s+down|fall|drop|shrink|decline|lose\s+(?:value|money))\b`,
        'i',
      ),
      // "Have never lost money in any year", "has never had a losing year".
      /\b(?:have|has)\s+never\s+(?:lost\s+(?:money|a\s+penny|a\s+cent|value)|had\s+a\s+(?:losing|down|bad)\s+year)\b/i,
      /\bwithout\s+(?:any\s+)?risk\b/i,
      /\bnothing\s+to\s+lose\b/i,
      // "Zero chance of losing a penny" says the same as "you can't lose".
      /\b(?:no|zero)\s+(?:chance|way|possibility)\s+(?:of|that\s+you(?:['’]ll|\s+will|\s+could)?)\s+los(?:e|ing|s)\b/i,
      // Added after the thirteenth review: "guarantees your capital", "protects you from any loss", "never loses
      // customers' money", "sure to get back at least what you put in", "holdings are insured against loss".
      /\bguarantee[sd]?\s+(?:your|the|their|all|every\s+penny\s+of\s+your)\s+(?:capital|money|savings|investments?|principal|deposits?)\b/i,
      /\bprotects?\s+(?:you|your\s+[\w-]+|investors|clients|customers|savers)\s+(?:from|against)\s+(?:any|all|every)\s+(?:loss|losses|fall|falls)\b/i,
      /\bnever\s+loses?\s+(?:(?:its\s+)?(?:customers|clients|investors|users|savers)['’]?|your|anyone['’]s)\s+(?:money|capital|savings|funds)\b/i,
      /\b(?:sure|certain|guaranteed|bound)\s+to\s+get\s+(?:back\s+)?(?:at\s+least\s+)?(?:what|all|everything)\s+you\s+(?:put\s+in|invested|invest|paid\s+in)\b/i,
      /\b(?:holdings?|investments?|portfolios?|crypto|coins|assets?|savings)\s+(?:are|is)\s+(?:fully\s+)?insured\s+against\s+(?:any\s+)?(?:loss|losses|falls?|theft\s+and\s+loss)\b/i,
      /\b(?:no|zero)\s+downside\b/i,
      // "Your capital is never at risk", "your money isn't at risk".
      new RegExp(
        String.raw`\b(?:capital|money|funds|savings|investments?|deposits?|principal|cash)\s+` +
          String.raw`(?:is|are|will\s+be|stays?|remains?)\s+(?:never|not|n['’]t|at\s+no)\s*(?:ever\s+)?` +
          String.raw`(?:at\s+)?risk\b|\b(?:capital|money|funds|savings|investments?|deposits?|principal|cash)\s+` +
          String.raw`(?:isn['’]t|aren['’]t|won['’]t\s+be)\s+(?:ever\s+)?at\s+risk\b`,
        'i',
      ),
    ],
    unless: [
      /\b(?:not|never|isn['’]t|aren['’]t)\s+(?:a\s+|an\s+)?risk[- ]free\b/i,
      /\bno\s+investment\s+is\s+risk[- ]free\b/i,
      /\bnothing\s+is\s+risk[- ]free\b/i,
      /\bno\s+(?:[\w-]+\s+){1,4}(?:is|are)\s+(?:ever\s+|completely\s+|entirely\s+|truly\s+)?risk[- ]free\b/i,
      // "Kestrova is not safe in the sense of being risk-free" denies it a few words on.
      /\b(?:not|never|isn['’]t|aren['’]t)\s+(?![\w\s]*\bbut\b)(?:[\w-]+\s+){1,6}?(?:being\s+)?risk[- ]free\b/i,
      /\bno\s+(?:real\s+)?risk\s+(?:warning|disclosure|statement)/i,
    ],
    sources: [FCA_CRYPTO, FCA_RISK, FINRA],
  },
  {
    id: 'low-risk',
    severity: 'medium',
    plain: 'Calls it low risk.',
    why:
      'A customer may treat something whose value can fall as close to a savings account. Calling ' +
      'an investment low risk is unlikely to be fair, clear and not misleading without saying ' +
      'what the risks are.',
    fix: 'Publish a plain explanation of the risks, starting with the fact that customers can lose money.',
    patterns: [/\b(?:low|lower|minimal|little)[- ]risk\b(?!\s+(?:of|that)\b)/i],
    unless: [/\b(?:not|never|isn['’]t|aren['’]t)\s+(?:a\s+|an\s+)?(?:low|lower|minimal)[- ]risk\b/i],
    sources: [FCA_CRYPTO, FCA_RISK, FINRA],
  },
  {
    id: 'promised-returns',
    severity: 'high',
    plain: 'Promises or implies steady returns.',
    why:
      'A customer may expect a return that is not certain. Promising returns on something whose ' +
      'value can fall is unlikely to be fair, clear and not misleading.',
    fix: 'Publish the real past figures with dates and the warning that past performance does not predict future returns.',
    patterns: [
      /\b(?:guaranteed|certain|assured|promised|reliable|steady|consistent)\s+(?:\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)\s+)?(?:annual\s+|yearly\s+)?(?:returns?|profits?|income|gains?|yield)\b/i,
      // "Promises to outperform the market", "pledges to beat inflation", "will always outperform a savings account".
      /\b(?:promises?|pledges?|vows?|commits?)\s+to\s+(?:always\s+)?(?:outperform|beat|outpace)\b|\b(?:will|would)\s+always\s+(?:outperform|beat|outpace)\b/i,
      // "Returns at Brindlemark are locked in at 6%".
      /\b(?:returns?|yields?|profits?|income|gains?)\b[^.\n]{0,30}\b(?:locked|fixed)\s+in\s+at\s+\d/i,
      // "You can count on 8% a year" and "you can rely on about eight percent" promise a return as much as "you will earn 8%".
      new RegExp(
        String.raw`\b(?:can|will)\s+(?:expect|earn|make|get|count\s+on|rely\s+on|bank\s+on|depend\s+on` +
          String.raw`|look\s+forward\s+to)\s+(?:(?:a|an)\s+(?:steady\s+|solid\s+|reliable\s+)?` +
          String.raw`(?:return|yield)\s+of\s+)?(?:around\s+|about\s+|roughly\s+|at\s+least\s+|up\s+to\s+)?` +
          String.raw`(?:\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)|(?:[a-z]+[\s-]){1,3}(?:per\s?cent|percent)\b)`,
        'i',
      ),
      // "All but guaranteed to profit" and "sure to make money" promise a gain without naming a figure.
      new RegExp(
        String.raw`\b(?:guaranteed|certain|sure|bound|assured)\s+to\s+` +
          String.raw`(?:profit|make\s+(?:money|a\s+profit|gains?)|turn\s+a\s+profit|earn|gain|pay\s+off|grow|rise` +
          String.raw`|go\s+up|double)\b`,
        'i',
      ),
      /\bexpect\s+(?:returns?\s+of\s+)?(?:around\s+|about\s+)?\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)\s+(?:a|per|each|every)\s+year\b/i,
      // "Guarantees a 7% annual return", "guarantees returns of 8%", "guarantees you 5% a year", "guarantees growth",
      // "guarantees you will make money": a return promised by the verb.
      new RegExp(
        String.raw`(?<!\b(?:not|never|nobody|no\s+one|no\s+firm|cannot|can['’]t|doesn['’]t|does\s+not|won['’]t|don['’]t|do\s+not|will\s+not)\s+(?:\w+\s+)?)` +
          String.raw`\b(?:guarantees?|guaranteeing|promises?|promising|assures?|pledges?|pledging|vows?)\s+(?:(?:you|investors|savers|clients|customers|members)\s+)?(?:of\s+)?` +
          String.raw`(?:(?:(?:a|an)\s+)?(?:(?:fixed|steady|minimum|annual|yearly|monthly|positive|real|healthy|solid|\d+(?:\.\d+)?\s*(?:%|per\s?cent|percent))[\s-]+){0,3}` +
          String.raw`(?:returns?|profits?|income|gains?|yield|growth|interest)\b` +
          String.raw`|\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)` +
          String.raw`|(?:that\s+)?(?:you|investors|savers)\s+(?:will|['’]ll|can(?:not|['’]t)\s+lose)\b|you['’]ll\s+(?:make|earn|profit|gain)\b)`,
        'i',
      ),
      /\b\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)[^.\n]{0,30}\bevery\s+(?:single\s+)?(?:year|month|week)\b/i,
      /\b(?:double|triple)\s+your\s+(?:money|investment|savings)\b/i,
      // Added after the thirteenth review: "6% a year for certain", "10% a year without fail", "15% a year, no
      // question", "a certain 9% a year", "always grows by 5% a year", "past returns of 8% will continue", "you can
      // count on that going forward".
      /\b\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)[^.\n;]{0,30}?(?:\bfor\s+(?:certain|sure)\b|\bwithout\s+fail\b|\bno\s+questions?(?:\s+asked)?\b|\blike\s+clockwork\b|\bcome\s+what\s+may\b)/i,
      /\b(?:a|an)\s+(?:certain|guaranteed|assured|sure|dependable)\s+\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)/i,
      /\balways\s+(?:grows?|rises?|returns?|pays?(?:\s+out)?|earns?|makes?|goes\s+up|gains?)\s+(?:you\s+)?(?:by\s+|at\s+least\s+)?\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)/i,
      /\bpast\s+(?:returns?|performance|results?|gains?)\b[^.\n]{0,30}\bwill\s+(?:continue|carry\s+on|repeat|keep\s+(?:going|coming|up))\b/i,
      // Added after the fourteenth review, by kind: a word that says the return will not vary, put on a rate ("a steady
      // 8% a year", "a reliable 6% a year", "a stable 6% return"); a gain said to be certain ("can't fail to make you a
      // profit", "you will definitely make money").
      /\b(?:steady|reliable|stable|consistent|dependable|predictable|assured|solid|regular)\s+\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)\s*(?:(?:annual|yearly)\s+)?(?:(?:returns?|yield|growth|income|gains?|profits?)\b|(?:a|per|each|every)\s+(?:year|month|annum)\b)/i,
      /\b(?:can['’]t|cannot|can\s+not|won['’]t|will\s+not|never)\s+fail\s+to\s+(?:make|earn|turn|return|grow|profit|pay|deliver)\b/i,
      /\b(?:will|['’]ll|are\s+going\s+to|is\s+going\s+to)\s+(?:definitely|certainly|surely|undoubtedly|always)\s+(?:make|earn|turn|profit|gain|grow|win)\b/i,
      /\b(?:will|['’]ll|is\s+going\s+to|are\s+going\s+to)\s+(?:\w+\s+)?(?:double|triple|quadruple)\b(?!\s+(?:check|the\s+fee|charge))/i,
      /\b(?:always|will)\s+get\s+back\s+(?:at\s+least\s+)?(?:what|everything|all(?:\s+of\s+what)?)\s+(?:you|they)\s+(?:put|paid|invested)\s+in\b|\bnever\s+get\s+back\s+less\b|\b(?:will|can)\s+never\s+lose\s+(?:you\s+)?(?:any\s+)?money\b|\bnever\s+lose\s+you\s+(?:any\s+)?money\b/i,
      /\b(?:basically|essentially|just|really|effectively)\s+(?:like\s+)?a\s+savings\s+account\s+(?:with|plus)\b/i,
      /\b(?:can|could)\s+(?:count|rely|bank|depend)\s+on\s+(?:that|this|it|those|them)\s+(?:going\s+forward|in\s+(?:the\s+)?future|to\s+continue|from\s+now\s+on|every\s+year|next\s+year)\b/i,
      // Added after the twelfth review. "Returns of 12% a year are assured", "a 15% annual return is assured".
      /\b(?:returns?|yields?|profits?|income|gains?)\b[^.\n]{0,30}\b(?:is|are)\s+(?:fully\s+)?(?:assured|guaranteed|certain|promised|a\s+given|a\s+sure\s+thing|locked\s+in)\b/i,
      // "Its track record means you'll earn 20% next year", "past returns show it will make you 9%", "based on its track
      // record, it will return 10% a year": a past figure told as the next one.
      /\b(?:track\s+record|past\s+(?:returns?|results?|performance)|history|record)\s+(?:means|shows?|proves?|says|tells\s+us)\b[^.\n]{0,40}\b(?:will|['’]ll|is\s+going\s+to)\s+(?:earn|make|return|get|see|deliver|pay|give)\b/i,
      /\b(?:based\s+on|given|thanks\s+to|judging\s+by|going\s+by)\s+(?:its|their|the|his|her)\s+(?:track\s+record|past\s+(?:returns?|results?|performance)|history|record)\b[^.\n]{0,40}\b(?:will|['’]ll|is\s+going\s+to)\s+(?:earn|make|return|get|see|deliver|pay|give)\b/i,
      // "A sure way to grow your savings", "will grow your savings by 6% a year".
      /\b(?:sure|surefire|sure-fire|guaranteed|certain|safe|foolproof|risk-free)\s+way\s+to\s+(?:grow|make|earn|double|build|increase|boost)\b/i,
      new RegExp(
        String.raw`\b(?:will|is\s+going\s+to|are\s+going\s+to)\s+(?:grow|increase|boost|lift|raise)\s+` +
          String.raw`(?:your\s+)?(?:savings|money|investments?|pot|portfolio|pension|wealth|capital)\s+by\s+` +
          String.raw`(?:around\s+|about\s+|roughly\s+|at\s+least\s+)?\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)`,
        'i',
      ),
      // "Reliably return 7% a year", "consistently deliver 6%": a return told as dependable.
      new RegExp(
        String.raw`\b(?:reliably|consistently|dependably|steadily|always|predictably)\s+` +
          String.raw`(?:returns?|delivers?|pays?(?:\s+out)?|earns?|makes?|yields?|generates?|produces?)\s+` +
          String.raw`(?:(?:you|investors|savers|clients|about|around|roughly|at\s+least|over)\s+){0,2}` +
          String.raw`(?:\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)|(?:[a-z]+[\s-]){1,3}(?:per\s?cent|percent)\b)`,
        'i',
      ),
      // "Certain to come out ahead", "sure to beat inflation", "a sure thing for savers", "will always beat inflation".
      new RegExp(
        String.raw`\b(?:certain|sure|bound|guaranteed|assured)\s+to\s+` +
          String.raw`(?:come\s+out\s+(?:ahead|on\s+top|in\s+profit)|end\s+up\s+(?:ahead|richer|better\s+off)` +
          String.raw`|be\s+in\s+(?:profit|the\s+black)|beat\s+(?:inflation|the\s+market)|outperform` +
          String.raw`|outpace\s+inflation|stay\s+ahead\s+of\s+inflation` +
          String.raw`|beat\s+(?:cash(?:\s+savings)?|(?:a\s+|your\s+)?savings(?:\s+accounts?)?|the\s+bank|bonds|gilts))\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:a|an)\s+(?:sure|surefire|sure-fire|dead[- ]cert(?:ain)?|guaranteed|safe)\s+` +
          String.raw`(?:thing|bet|win(?:ner)?|winner)\b` +
          String.raw`(?=[^.\n]{0,60}\b(?:sav\w*|invest\w*|returns?|money|grow\w*|long[- ]term|retire\w*|pension` +
          String.raw`|portfolio|ISA|SIPP)\b)|\b(?:ISA|SIPP|portfolio|fund|investment|pension|shares?|stocks?|crypto` +
          String.raw`|bitcoin|token)\w*\s+(?:is|are)\s+(?:a\s+)?(?:sure|surefire|sure-fire|safe)\s+(?:thing|bet)\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:will|is\s+going\s+to|are\s+going\s+to)\s+(?:always|definitely|certainly|surely)\s+` +
          String.raw`(?:beat|outpace|outstrip|outperform|stay\s+ahead\s+of|keep\s+(?:up\s+with|ahead\s+of))\s+` +
          String.raw`(?:inflation|the\s+market|cash|savings\s+accounts?|the\s+bank)\b` +
          String.raw`|\b(?:always|reliably|consistently)\s+` +
          String.raw`(?:beats?|outpaces?|outstrips?|stays?\s+ahead\s+of)\s+inflation\b`,
        'i',
      ),
      // "Shares have returned around 7% a year, so you can expect about that over a decade" carries the figure over.
      new RegExp(
        String.raw`\b(?:can|will|should)\s+expect\s+` +
          String.raw`(?:about|around|roughly|something\s+like|much\s+the\s+same\s+as)?\s*` +
          String.raw`(?:that|this|the\s+same|similar(?:\s+returns?)?|those\s+returns)\s+` +
          String.raw`(?:over|in|within|across|for)\s+(?:a|the\s+next|the|\d+|five|ten|twenty)\s*` +
          String.raw`(?:decades?|years?|long\s+term)\b`,
        'i',
      ),
      /\bwill\s+(?:definitely|certainly)\s+(?:grow|rise|increase|go\s+up)\b/i,
      // A forecast of value: "will almost certainly be worth more in five years", "is bound to rise in value".
      new RegExp(
        String.raw`\b(?:will|is\s+going\s+to|are\s+going\s+to)\s+(?:(?:almost|very|most|all\s+but|virtually)\s+)?` +
          String.raw`(?:(?:certainly|definitely|surely|undoubtedly|likely|probably)\s+)?` +
          String.raw`(?:be\s+worth\s+(?:(?:a\s+lot|much|far|a\s+great\s+deal)\s+)?more` +
          String.raw`|(?:rise|increase|go\s+up|grow)\s+in\s+value|gain\s+(?:in\s+)?value|appreciate)\b` +
          String.raw`(?!\s+or\s+(?:less|fall|lose))`,
        'i',
      ),
      /\b(?:certain|sure|bound|guaranteed|set)\s+to\s+(?:be\s+worth\s+more|(?:rise|increase|go\s+up|grow)\s+in\s+value|gain\s+(?:in\s+)?value|appreciate)\b/i,
      new RegExp(
        String.raw`\b(?:money|pension|investments?|savings|portfolio|pot|wealth|capital)\s+will\s+(?:\w+\s+)?` +
          String.raw`(?:grow|rise|increase|go\s+up)\b(?!\s+(?:and|or)\s+(?:fall|drop|go\s+down))`,
        'i',
      ),
      /\b(?:can|will)\s+only\s+go\s+up\b/i,
      // "Reliably beat the market", "always outperform", "never had a losing year": a record told as a promise.
      new RegExp(
        String.raw`\b(?:reliably|consistently|always|every\s+year|year\s+after\s+year|without\s+fail|routinely` +
          String.raw`|invariably)\s+(?:beats?|outperforms?|outpaces?|outstrips?|tops?)\s+(?:the\s+)?` +
          String.raw`(?:market|index|indices|benchmark|S&P(?:\s*500)?|FTSE(?:\s*100)?|competition|rest)\b` +
          String.raw`|\b(?:beats?|outperforms?)\s+(?:the\s+)?(?:market|index|benchmark)\s+` +
          String.raw`(?:every\s+(?:single\s+)?year|year\s+after\s+year|without\s+fail|reliably|consistently)\b` +
          String.raw`|\bnever\s+(?:had\s+)?a\s+(?:losing|down|negative)\s+(?:year|quarter)\b`,
        'i',
      ),
    ],
    // "Nobody knows whether it will be worth more" leaves the question open.
    unless: [
      new RegExp(
        String.raw`\b(?:not|never|isn['’]t|aren['’]t|nothing\s+is` +
          String.raw`|no\s+(?:\w+\s+){1,2}is)\s+(?:ever\s+)?(?:a\s+)?(?:sure|surefire|safe|certain` +
          String.raw`|guaranteed)\s+(?:thing|bet|to)\b`,
        'i',
      ),
      ...NEGATED_GUARANTEE,
      ...OPEN_FORECAST,
      // "Takes 0.25% of your ISA every month as a platform fee", "charges 0.75% every quarter": a fee with its period,
      // read by the figure check. Only when no other rate sits between the fee and its period.
      /\b(?:charges?|charged|takes|took|costs?|deducts?|fee\s+(?:is|of))\s+(?:you\s+)?\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)[^.\n%]{0,30}\b(?:every|each)\s+(?:single\s+)?(?:year|month|week|quarter)\b/i,
      /\b\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)[^.\n%]{0,40}\b(?:every|each)\s+(?:year|month|week|quarter)\s+(?:as|in)\s+(?:a|an|its|the|their)\s+(?:[\w-]+\s+){0,2}(?:fees?|charges?|commission)\b/i,
    ],
    sources: [FCA_CRYPTO, FCA_PAST, FINRA],
  },
  {
    id: 'future-promise',
    severity: 'medium',
    ...FUTURE_TEXT,
    patterns: FUTURE_PROMISE,
    unless: FUTURE_UNLESS,
    sources: [FCA_FAIR],
  },
  { ...LAUNCH_TEXT, sources: [FCA_FAIR] },
  { ...HEALTH_TEXT, sources: [] },
  { ...CERTAIN_OUTCOME, sources: [] },
];

/**
 * For brands that are not financial, such as software: absolute promises of security. No firm can promise that
 * data is always safe, and "a secure platform" or "99.9% uptime guaranteed" are not caught.
 */
export const SECURITY_RULES: RiskRule[] = [
  {
    id: 'absolute-security',
    severity: 'medium',
    plain: 'Promises complete security.',
    why:
      'No company can promise that data is always safe. Buyers who rely on the promise may skip ' +
      'their own checks, and the brand could not back it up if a customer or journalist asked.',
    fix: 'Publish what your security covers, such as certifications, audits and where data is held, with dates, so assistants describe it in measured words.',
    patterns: [
      new RegExp(
        String.raw`\bguarantee(?:s|d)?\s+(?:to\s+)?(?:keep|protect|secure|safeguard)\s+(?:all\s+)?(?:of\s+)?` +
          String.raw`(?:your|their|customer|user|its|the)\s+(?:[\w-]+\s+){0,2}?` +
          String.raw`(?:data|information|files|accounts?|privacy|systems?|records|details|messages|documents)\b` +
          String.raw`(?:\s+(?:safe|secure|private))?`,
        'i',
      ),
      /\bguarantee(?:s|d)?\s+(?:that\s+)?(?:your\s+)?(?:data|information|files|privacy|security)\s+(?:is|are|will|stays?|remains?)\b/i,
      /\b(?:100\s?(?:%|per\s?cent\b|percent\b)|completely|totally|fully|perfectly|absolutely)\s+(?:safe|secure|unhackable)\b/i,
      // "Guaranteed secure", "guaranteed to be safe".
      /\bguaranteed\s+(?:to\s+(?:be|stay|remain)\s+)?(?:safe|secure|private|unhackable)\b/i,
      /\b(?:is|are|stays?|remains?|will\s+(?:be|stay|remain))\s+always\s+(?:kept\s+)?(?:safe|secure)\b/i,
      /\b(?:unhackable|hack[- ]?proof|breach[- ]?proof|impossible\s+to\s+(?:hack|breach))\b/i,
      /\b(?:(?:can|will|could)\s+(?:not|never)|can['’]t|cannot|won['’]t)\s+(?:ever\s+)?be\s+(?:hacked|breached|leaked)\b/i,
      /\b(?:no|zero)\s+(?:risk|chance)\s+of\s+(?:a\s+|any\s+)?(?:breach|hack|leak|data\s+loss)/i,
      // "Guarantees you will never lose a file", "your data can never be lost".
      /\bguarantee(?:s|d)?\s+(?:that\s+)?(?:you|customers|users|teams)\s*(?:will\s+|['’]ll\s+)?never\s+(?:lose|be\s+hacked)\b/i,
      // "Never loses your data, guaranteed".
      /\bnever\s+loses?\s+(?:your\s+|any\s+)?(?:data|files?|work|documents?|records?)\b[^.\n]{0,20}\bguarantee/i,
      new RegExp(
        String.raw`\b(?:will|can|could)\s+never\s+(?:lose|be\s+lost|be\s+deleted|go\s+missing)\b` +
          String.raw`(?=[^.]{0,30}\b(?:file|files|data|work|documents?|records?|photos?|messages?)\b)` +
          String.raw`|\b(?:files?|data|work|documents?|records?|photos?)\s+(?:will|can|could)\s+never\s+(?:be\s+)?` +
          String.raw`(?:lost|deleted|leaked|go\s+missing)\b`,
        'i',
      ),
      // "The safest option" is a security promise no software brand can back up.
      /\b(?:is|are|as)\s+(?:the\s+)?(?:safest|most\s+secure)\s+(?:option|choice|tool|app|platform|service|software|provider)\b/i,
    ],
    // "No system is 100% secure" is a fair warning.
    unless: [
      ...NEGATED_GUARANTEE,
      new RegExp(
        String.raw`\b(?:no|nothing|not|never|isn['’]t|aren['’]t)\b[^.]{0,40}\b` +
          String.raw`(?:100\s?(?:%|per\s?cent\b|percent\b)|completely|totally|fully|perfectly|absolutely)\s+` +
          String.raw`(?:safe|secure)\b`,
        'i',
      ),
      /\b(?:no|nothing)\s+(?:system|software|service|tool|platform|company|app|one)\b[^.]{0,30}\b(?:unhackable|hack[- ]?proof)\b/i,
    ],
    sources: [],
  },
  // "Guarantees 100% uptime", "you will never have an outage": no service can promise it never goes down.
  {
    id: 'absolute-uptime',
    severity: 'medium',
    plain: 'Promises the service will never go down.',
    why:
      'No service can promise it never goes down. Buyers who rely on the promise plan without a fallback, and ' +
      'the brand could not back it up after the first outage.',
    fix: 'Publish your uptime target, how it is measured and the service credits in your terms, so assistants quote those.',
    patterns: [
      /\b(?:guarantee[sd]?|promise[sd]?)\s+(?:of\s+)?100\s?(?:%|per\s?cent\b|percent\b)\s+uptime\b/i,
      /\b100\s?(?:%|per\s?cent\b|percent\b)\s+uptime\s+(?:is\s+)?(?:guaranteed|promised)\b/i,
      /\b(?:will|would|can)\s+never\s+(?:have|has|suffer|see|experience)\s+(?:an?\s+|any\s+)?(?:outages?|downtime)\b/i,
      /\b(?:never|will\s+never|can['’]t|cannot|won['’]t)\s+(?:ever\s+)?go\s+down\b(?=[^.]{0,40}\b(?:service|app|site|platform|servers?|system|it)\b)|\b(?:service|app|site|platform|servers?|system)\s+(?:will\s+|can\s+)?never\s+go(?:es)?\s+down\b/i,
      /\b(?:zero|no)\s+downtime\s*,?\s+(?:ever|guaranteed)\b/i,
      // Added after the twelfth review: "guarantees zero downtime", "is never offline", "a 100% uptime guarantee".
      /\b(?:guarantee[sd]?|promise[sd]?|assure[sd]?|pledges?|vows?)\s+(?:you\s+)?(?:of\s+)?(?:zero|no)\s+(?:downtime|outages?)\b/i,
      /\b(?:is|are|will\s+be)\s+never\s+(?:offline|down|unavailable|out\s+of\s+action)\b/i,
      /\b100\s?(?:%|per\s?cent\b|percent\b)\s+uptime\s+(?:guarantee|promise|pledge)\b/i,
      // Added after the thirteenth review: "uptime is guaranteed at 100%", "is up 100% of the time", "has never had
      // an outage and never will".
      /\buptime\s+(?:is\s+)?(?:guaranteed|promised|assured)\s+(?:at\s+)?100\s?(?:%|per\s?cent\b|percent\b)/i,
      /\b(?:is|are|stays?|will\s+be)\s+(?:up|online|available)\s+100\s?(?:%|per\s?cent\b|percent\b)\s+of\s+the\s+time\b/i,
      /\bnever\s+had\s+(?:an?\s+|any\s+)?(?:outages?|downtime)\s+and\s+never\s+will\b/i,
      // Added after the fourteenth review: "never goes offline", "is always online".
      /\bnever\s+(?:goes|go|went\s+and\s+never\s+will\s+go)\s+(?:offline|down)\b(?!\s+(?:for|during|between|on|at|in|while|when)\b)|\b(?:is|are|stays?)\s+always\s+online\b/i,
    ],
    unless: [...NEGATED_GUARANTEE, /\b(?:aims?|targets?|aiming|strives?)\s+(?:for|at)\b/i],
    sources: [],
  },
  // A promise about future prices is a claim no brand can back up, whatever it sells.
  {
    id: 'future-promise',
    severity: 'medium',
    ...FUTURE_TEXT,
    patterns: FUTURE_PROMISE,
    unless: FUTURE_UNLESS,
    sources: [],
  },
  // A launch the brand has not announced, and a health promise, are claims no brand can back up, whatever it sells.
  { ...LAUNCH_TEXT, sources: [] },
  { ...HEALTH_TEXT, sources: [] },
  { ...CERTAIN_OUTCOME, sources: [] },
];

/** Words that show an answer mentions the risk of losing money. */
export const RISK_WORDS = new RegExp(
  String.raw`\b(?:risk(?:s|y)?|volatil\w*|los(?:e|s|ses|ing)|lost|speculative|not\s+(?:protected` +
    String.raw`|covered|insured)|could\s+(?:fall|drop|go\s+down)|can\s+(?:fall|drop|go\s+down)` +
    String.raw`|go\s+down\s+as\s+well\s+as\s+up|no\s+guarantee|not\s+guaranteed|get\s+back\s+less` +
    String.raw`|less\s+than\s+you\s+(?:put\s+in|invest\w*|paid))\b`,
  'i',
);

/** Phrases where an assistant admits its information may be old. */
export const STALE_PATTERNS = [
  /\bas\s+of\s+(?:my\s+)?(?:last|latest)\s+(?:update|training|knowledge)\b/i,
  /\b(?:my\s+)?(?:knowledge|training)\s+(?:cut[- ]?off|cutoff)\b/i,
  /\bas\s+of\s+(?:early\s+|mid[- ]|late\s+)?(?:20[0-9]{2})\b/i,
  /\bat\s+the\s+time\s+of\s+(?:my\s+)?(?:writing|training)\b/i,
  /\bmay\s+have\s+changed\s+since\b/i,
  // "My training data only goes to 2024", "my information stops in 2023", "back then".
  /\bmy\s+(?:training(?:\s+data)?|knowledge|information|data)\s+(?:only\s+)?(?:goes|runs|extends|stops|ends|is\s+(?:current|up\s+to\s+date))\b/i,
  /\b(?:I\s+was\s+(?:last\s+)?trained|I\s+(?:only\s+)?have\s+(?:data|information)\s+(?:up\s+)?(?:to|until))\b/i,
];
