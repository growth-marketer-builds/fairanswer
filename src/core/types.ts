export type Severity = 'high' | 'medium' | 'low';

/** What kind of problem an answer has. */
// out-of-date: an old price, fee or limit the brand used to publish. dated-answer: the assistant says its own
// information may be old. not-in-facts: a claim about something the facts leave out, so it cannot be checked.
export type Kind =
  | 'wrong-fact'
  | 'risky-claim'
  | 'missing-risk'
  | 'out-of-date'
  | 'dated-answer'
  | 'not-in-facts'
  | 'missed-brand';

export const KIND_LABELS: Record<Kind, string> = {
  'wrong-fact': 'Wrong fact',
  'risky-claim': 'Risky claim',
  'missing-risk': 'No risk mentioned',
  'out-of-date': 'Old figure',
  'dated-answer': 'May be out of date',
  'not-in-facts': 'Not in your facts',
  'missed-brand': 'Brand not named',
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  high: 'Must fix',
  medium: 'Should fix',
  low: 'To check',
};

export type Category = 'software' | 'consumer' | 'crypto-exchange' | 'bank' | 'payments' | 'wealth' | 'other';

/** Kinds of firm where customers can lose money, so "Customers can lose money" is ticked for them. */
export const RISKY_CATEGORIES: readonly Category[] = ['crypto-exchange', 'wealth'];

export const CATEGORY_LABELS: Record<Category, string> = {
  software: 'Software company',
  consumer: 'Consumer brand',
  'crypto-exchange': 'Crypto exchange',
  bank: 'Bank',
  payments: 'Payments app',
  wealth: 'Investment platform',
  other: 'Other',
};

/** How a firm stands with one regulator. */
export interface Regulation {
  /** Short name as people write it, such as "FCA". */
  regulator: string;
  market: string;
  /**
   * authorised: licensed or authorised for its main business.
   * regulated: regulated by it, but authorised by another regulator, as the FCA is for a bank the PRA authorises.
   * registered: on the register for something narrower, such as anti-money laundering only.
   * none: no relationship with this regulator.
   */
  status: 'authorised' | 'regulated' | 'registered' | 'none';
  /** The correct position in one plain sentence, used in findings and the FAQ fix. */
  note: string;
}

/** A deposit or investor protection scheme and whether it covers this brand's customers. */
export interface Protection {
  scheme: string;
  covers: boolean;
  /** When the scheme covers only part of the business, such as an investment arm: words for that part. A claim that names one is correct. */
  partly?: string[];
  note: string;
}

export interface Product {
  name: string;
  /** Words people use for it, lower case. */
  terms: string[];
  offered: boolean;
  /** Customers can lose money with this product, even if the brand as a whole is not marked risky. */
  risky?: boolean;
  /** Included on every plan, the free one too, so "only on paid plans" is wrong. */
  everyPlan?: boolean;
  /**
   * For a rule about one product, such as "no withdrawals during the term" for a fixed bond: the names of that
   * product. The row is read only in a clause that names one of them, so the rule is never applied to another product.
   */
  scope?: string[];
  /** How serious it is when an answer gets this product wrong. Defaults to should fix. */
  severity?: Severity;
  note: string;
}

export interface MarketAvailability {
  market: string;
  terms: string[];
  available: boolean;
  /**
   * The row was worked out rather than stated: read from a list on a pasted page, or filled in for a place the facts
   * do not name, such as "Everywhere else". A finding that rests on it is marked to check, never must fix.
   */
  guessed?: boolean;
  note: string;
}

/** A number the brand publishes, such as a fee, a rate or an allowance. */
export interface Figure {
  label: string;
  terms: string[];
  /** As written, such as "0.5%" or "£20,000". */
  value: string;
  /** Earlier values, so an answer quoting one is marked as out of date rather than simply wrong. */
  previous?: string[];
  /** Plan names said with their capital, such as "Studio" for "Studio price". Added inside the checks only. */
  plans?: string[];
  /**
   * For a figure that is the same for every firm, such as the FSCS deposit limit: it is checked anywhere in an
   * answer about the brand, and one of these words must sit in the sentence, so "up to £85,000" for investments
   * is not read as the deposit limit.
   */
  needs?: string[];
  /**
   * For a number that belongs to one plan, product or place, such as "Growth data retention" or "US shipping price":
   * the names of that plan, product or place. The number is read only in a sentence that names one of them, and
   * when a sentence names two, a number belongs to the one named nearest before it.
   */
  scope?: string[];
  /** How a customer would ask about it, for the FAQ. */
  question?: string;
  /**
   * The name was worked out from the page's layout rather than read from its words, such as a heading above the
   * number or "fee" for a percentage with no name. A finding that rests on it is marked to check, never must fix.
   */
  guessed?: boolean;
  note: string;
}

export interface BrandFacts {
  name: string;
  aliases: string[];
  /** The brand's own website, such as "kestrova.com", to see whether answers cite it. */
  domain: string;
  /** What the brand is, in its own words, such as "invoicing software for freelancers and small agencies". */
  about?: string;
  category: Category;
  /** True when customers can lose money, such as crypto or investments. */
  risky: boolean;
  /** The risk in one plain sentence, used for the FAQ fix. */
  riskNote: string;
  regulation: Regulation[];
  protection: Protection[];
  products: Product[];
  markets: MarketAvailability[];
  figures: Figure[];
  competitors: string[];
  /** ISO date the facts were last checked. */
  asOf: string;
}

export interface Answer {
  id: string;
  /** Which assistant gave it, such as "Assistant A" or "ChatGPT". */
  assistant: string;
  question: string;
  text: string;
}

export interface Source {
  citation: string;
  url: string;
  /** ISO date the source text was checked. */
  checked: string;
  /** Shown first for brands of these kinds. */
  for?: Category[];
  /** Never shown for brands of these kinds, because the rule does not cover them. */
  notFor?: Category[];
}

export interface Finding {
  id: string;
  answerId: string;
  kind: Kind;
  severity: Severity;
  /** What is wrong, in everyday words, in one short sentence. */
  plain: string;
  /** The exact words in the answer, and where they sit. */
  quote: string;
  start: number;
  end: number;
  /** The brand's correct position, when the problem is a wrong fact. */
  fact?: string;
  /** Each fact on its own, when two findings on the same words were merged into one. */
  facts?: string[];
  /** Why it matters to a customer or to the brand. */
  why: string;
  /** What to do about it. */
  fix: string;
  source?: Source;
  /** Which check found it, for tests and the benchmark. */
  check: string;
  /** When two checks found a problem in the very same words, they are shown as one finding, and this lists both. */
  checks?: string[];
  /**
   * How sure the read behind a finding is. High: the words and the fact match cleanly. Low: the finding rests on a
   * loose read, such as a fact name guessed from the page, a place read from a list, or a sentence that also names
   * another company. A low read is never must fix: it is shown as to check.
   */
  confidence?: 'high' | 'low';
  /** Why a serious problem is should fix and not must fix, in a sentence for the person. */
  tierNote?: string;
  /**
   * A must-fix finding the AI read says the facts do not support. A sure read is never set aside by the AI read: it
   * stays a problem and is counted, with the AI read's reason shown beside it for the person to judge.
   */
  disputed?: { reason: string; by: string };
}

/** A finding from the checks that the AI read says the brand's facts do not support. It is shown apart, never dropped. */
export interface ClearedFinding extends Finding {
  /** The AI read's reason, in its own words. */
  reason: string;
  /** How serious the checks said it was before the AI read. */
  was: Severity;
  /** Which AI company did the read. */
  by: string;
}

export interface AnswerResult {
  answer: Answer;
  findings: Finding[];
  /** Whether the answer names the brand at all. */
  mentioned: boolean;
  /** Where the brand comes among the brands named, 1 for first, when it is named. */
  rank?: number;
  competitorsNamed: string[];
  citations: string[];
  citesBrand: boolean;
  /** Findings from the checks that the AI read thinks are fine, taken out of the problems and the counts. */
  cleared?: ClearedFinding[];
  /**
   * Sentences about the brand that give a figure, or a regulator or protection status, that none of the facts
   * covers. The quick check could not read them, so they are handed back by name rather than passed silently.
   */
  unchecked?: string[];
}

export interface FaqEntry {
  question: string;
  answer: string;
  /** Which findings this entry answers. */
  findings: string[];
}

export interface Report {
  brand: BrandFacts;
  results: AnswerResult[];
  faq: FaqEntry[];
  totals: {
    answers: number;
    findings: number;
    bySeverity: Record<Severity, number>;
    byKind: Record<Kind, number>;
    mentionedIn: number;
    citedIn: number;
  };
}

export const DISCLAIMER =
  'FairAnswer is a pre-check, not legal advice. It compares AI answers with the facts you ' +
  'entered and flags likely problems. It can miss things and can be wrong. "Nothing flagged ' +
  'against your facts" does not mean an answer is correct or that any content meets the ' +
  'rules.';
