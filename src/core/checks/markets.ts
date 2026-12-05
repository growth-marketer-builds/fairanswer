import { OUTSIDE_ROW, placeMatch } from '../variants.js';
import { anyWord, clauses, hasNegation, negatedBefore, type Span } from '../text.js';
import { AVAILABLE_WORDS, CANT_FIND, type Ctx, LEFT_MARKET, LOOK_ELSEWHERE, add, rivalOnly } from './context.js';

// Spending or travelling abroad with a card or app, which says nothing about where an account can be opened.
export const SPENDING_ABROAD =
  /\b(?:cards?|spend\w*|paying|payments?|abroad|overseas|travel\w*|holidays?|trips?|ATMs?|cash\s+machines?|roaming)\b/i;
// "for example in the UK", "such as Canada", "including Ireland": places given as examples inside a sentence.
export const ASIDE =
  /^\s*(?:e\.g\.?|for\s+(?:example|instance)|such\s+as|including|like|especially|particularly|notably|say)\b/i;
// "outside the", "outside of the United States and": the places after it are where the brand is.
export const OUTSIDE = /\b(?:outside(?:\s+of)?|beyond|except\s+(?:in|for))\s+(?:[\w.'’]+\s+){0,6}?$/i;

// A place word that says who regulates the firm, what law applies, or where the company is: "the Dutch regulator",
// "Irish law", "a UK-based firm", "its German subsidiary".
export const NOT_A_MARKET_AFTER = new RegExp(
  String.raw`^(?:[\s-]+(?:based|registered|incorporated|headquartered))?[\s-]+` +
    String.raw`(?:financial\s+|central\s+|national\s+|data\s+protection\s+|tax\s+)?` +
    String.raw`(?:regulators?|regulatory\s+(?:body|authority)|authority|authorities|watchdogs?|supervisors?` +
    String.raw`|central\s+bank|law|laws|courts?|government|entity|entities|subsidiary|subsidiaries|parent|arm` +
    String.raw`|registration|register|licen[cs]es?|AFM|BaFin|AMF|CBI|FCA|MiCA|passport|rules?)\b|^[\s-]+based\b` +
    String.raw`|^['’]s\s+(?:regulators?|rules|laws?|central\s+bank)\b`,
  'i',
);
// A place word for things bought or held, not where customers live: "US shares", "UK and US stocks", "US dollars",
// "US-listed funds", and "UK and US companies" on a line about investing.
export const THING_AFTER = new RegExp(
  String.raw`^(?:\s*(?:,|\band\b|\bor\b|&|\/)\s*(?:the\s+)?(?:US|UK|EU|EEA|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?))*` +
    String.raw`(?:[\s-]+(?:listed|traded|domiciled|dollar|denominated))?\s+` +
    String.raw`(?:(?:tech|large|small|blue[\s-]chip|growth|dividend|government|corporate|listed)\s+)?` +
    String.raw`(?:shares?|stocks?|equities|ETFs?|funds?|bonds?|gilts|treasuries|indices|index|stock\s+markets?` +
    String.raw`|stock\s+exchanges?|dollars?|pounds?|euros?|currenc(?:y|ies)|securities|tickers?|listings?)\b`,
);
export const COMPANY_AFTER = new RegExp(
  String.raw`^(?:\s*(?:,|\band\b|\bor\b|&|\/)\s*(?:the\s+)?` +
    String.raw`(?:US|UK|EU|EEA|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?))*\s+(?:(?:tech|large|small|listed)\s+)?` +
    String.raw`(?:companies|firms|businesses)\b`,
);
export const INVESTING =
  /\b(?:shares?|stocks?|invest\w*|trade|trading|equities|ETFs?|portfolios?|funds?|buy\s+and\s+sell)\b/i;
export const NOT_A_MARKET_BEFORE = new RegExp(
  String.raw`\bBank\s+of\s+$|\b(?:headquartered|incorporated|registered\s+as\s+a\s+company|founded)\s+in\s+` +
    String.raw`(?:the\s+)?$|\b(?:company|firm|startup|team|headquarters|HQ|Inc\.?|Ltd\.?|is|are` +
    String.raw`|was)\s*,?\s+based\s+in\s+(?:the\s+)?$` +
    String.raw`|\b(?:regulated|licen[sc]ed|authori[sz]ed|supervised|registered)\s+(?:by|with)\s+(?:the\s+)?$` +
    // "Not regulated by anyone in the UK" says who regulates it there, not whether it serves the UK.
    String.raw`|\b(?:regulated|licen[sc]ed|authori[sz]ed|supervised|registered)\s+(?:by|with)\s+(?:anyone|anybody|any\s+(?:regulator|authority|body)|a\s+regulator|any\s+one)\s+(?:in|from)\s+(?:the\s+)?$`,
  'i',
);

// "Kestrova is a UK exchange", "a US-based payments company": a place in front of what the firm is says where it is
// based, not who it serves.
export const HOME_BEFORE = /\b(?:is|was|as|being)\s+(?:a|an|the)\s+(?:[\w-]+\s+)?$/i;
export const HOME_AFTER = new RegExp(
  String.raw`^(?:[\s-]+based)?\s+(?:[\w-]+\s+){0,2}?(?:exchange|company|firm|bank|business|platform|app|provider|fintech` +
    String.raw`|start-?up|broker(?:age)?|lender|insurer|brand|wallet|neobank|EMI|institution|operator|group)\b`,
  'i',
);

// "If you live in Spain", "if you're based in Ireland", "when you are a resident of France".
export const RESIDENCE_IF = new RegExp(
  String.raw`^\s*(?:if|when|as\s+long\s+as)\s+you(?:['’]re|\s+are)?\s+` +
    String.raw`(?:live|living|based|resident|a\s+resident|reside|located|from)\s+(?:in|of)?\b`,
  'i',
);

// "Should be able to sign up soon", "will start delivering there next spring": a hope about the future, which the
// future-launch check finds, not a claim that the brand serves the place today.
export const DENIED_NOW = /\b(?:not|no\s+longer|never)\b|n['’]t\b/i;
export const FUTURE_MARKET = new RegExp(
  String.raw`\b(?:soon|shortly|next\s+(?:year|month|spring|summer|autumn|fall|winter)|later\s+this\s+year` +
    String.raw`|in\s+(?:the\s+)?future)\b|\bwill\s+(?:soon\s+)?(?:start|begin)\b|\bshould\s+be\s+able\s+to\b`,
  'i',
);

// The words after a list of places that deny every place in it: "Residents of the US, Canada and Australia cannot
// book", "Customers in Portugal and Greece, for example, are not eligible".
export const LIST_DENIAL = new RegExp(
  String.raw`^\s*,?\s*(?:(?:for\s+(?:example|instance)|e\.g\.?|too|also|as\s+well)\s*,?\s*)?` +
    String.raw`(?:(?:all|both)\s+)?(?:(?!(?:and|or|but|so|yet|then|which|who)\b)[\w'’]+\s+){0,2}?` +
    String.raw`(?:cannot|can['’]?t|can\s+not|could\s+not|couldn['’]?t|may\s+not|must\s+not|are\s+not|aren['’]t` +
    String.raw`|is\s+not|isn['’]t|won['’]t|will\s+not|don['’]t|do\s+not|does\s+not|doesn['’]t|are\s+unable` +
    String.raw`|are\s+excluded|are\s+left\s+out|are\s+ineligible|have\s+no|lack|never)\b`,
  'i',
);

/** Whether the places from a point in a sentence on are a list that a later "cannot" or "are not" denies. */
export function deniedAfterList(ctx: Ctx, s: Span, at: number): boolean {
  const terms = ctx.facts.markets.flatMap((m) => m.terms).filter((t) => t.trim());
  let rest = s.text.slice(at);
  if (terms.length) rest = rest.replace(new RegExp(anyWord(terms).source, 'g'), ' X ');
  // The rest of the list: ", Canada and Australia", "or Greece", "and other places".
  rest = rest.replace(
    /^(?:\s*(?:,|\band\b|\bor\b|&|\bplus\b|\bas\s+well\s+as\b)\s*(?:the\s+)?(?:\bX\b|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?|other\s+(?:places|countries|regions)))*/,
    '',
  );
  const head =
    rest.split(/[;.!?]|,(?!\s*(?:for\s+(?:example|instance)|e\.g))|\b(?:but|though|although|while|whereas)\b/i)[0] ??
    '';
  return LIST_DENIAL.test(rest) || LOOK_ELSEWHERE.test(head);
}

export const GUESSED_PLACE =
  'This place was worked out from the other places in your facts, not named in them, so check it.';

// Words that say who is in a place, not that the brand serves it: "customers in Portugal", "residents of Greece".
export const WHO_IN = new RegExp(
  String.raw`^(?:customers|users|clients|businesses|companies|firms|clinics|practices|teams|people|residents` +
    String.raw`|shops|stores|anyone|consumers|patients|freelancers|those)\b`,
  'i',
);

/**
 * "Wrenlark is not available everywhere. Customers in Portugal and Greece will need another option": a sentence that
 * names only places the brand does not serve, with a denial in it or in the sentence before, lists them correctly.
 */
export function deniedNearby(ctx: Ctx, s: Span): boolean {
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
export const EXCEPT_BEFORE = new RegExp(
  String.raw`\b(?:except(?:\s+for)?|excluding|other\s+than|apart\s+from|aside\s+from|but\s+not` +
    String.raw`|with\s+the\s+exception\s+of|not\s+including)\s+` +
    String.raw`(?:(?:those|people|residents|customers|anyone|users|members)\s+)?` +
    String.raw`(?:(?:in|from|living\s+in|based\s+in|of)\s+)?(?:the\s+)?` +
    String.raw`(?:[A-Z][\w.-]*,?\s+(?:(?:and|or)\s+)?){0,4}$`,
);

/**
 * Whether this claim about a place was already found. "Covers homes across the UK, including Northern Ireland": the
 * finding made on "across the UK" grows to take in the clause that names the place, so it points at the plainest words.
 */
export function sameMarketClaim(ctx: Ctx, s: Span, c: Span, mk: { terms: string[] }, plain: string): boolean {
  const old = ctx.out.find((f) => f.check === 'market' && f.plain === plain);
  if (!old) return false;
  const named = placeMatch(c.text, mk.terms.slice(0, 1));
  if (
    named &&
    old.start >= s.start &&
    old.end <= c.start &&
    c.end <= s.end &&
    !placeMatch(old.quote, mk.terms.slice(0, 1))
  ) {
    old.end = c.end;
    old.quote = ctx.answer.text.slice(old.start, old.end);
  }
  return true;
}

const ALL_STATES = /\b(?:all|every\s+one\s+of\s+the)\s+(?:50|fifty)\s+(?:US\s+|U\.S\.\s+|American\s+)?states\b/i;

export function checkMarkets(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    if (FUTURE_MARKET.test(c.text) && !DENIED_NOW.test(c.text)) continue;
    // "International clinics, for example in the UK or Australia, can sign up": places named as an aside take the
    // verb of the sentence they sit in.
    // "For people in the UK, Ireland and France": a clause that is only more places continues the list before it.
    const placeWords = ctx.facts.markets.flatMap((mk) => mk.terms);
    const onlyPlaces =
      placeWords.length > 0 &&
      !/[A-Za-z]/.test(
        c.text
          .replace(new RegExp(anyWord(placeWords).source, 'g'), ' ')
          .replace(
            /\b(?:and|or|the|plus|as\s+well\s+as|too|also|even|only|residents|citizens|to|in|across|throughout)\b/gi,
            ' ',
          ),
      );
    // "If you live in Spain, you can open an account": the place sits in the condition, the claim in the main clause.
    // A list carried on from an earlier clause takes that clause's verb, the last one before it: in "only for UK
    // residents; it does not accept customers in Jersey, Guernsey or the Isle of Man" the list is denied.
    const verbs =
      !AVAILABLE_WORDS.test(c.text) && (ASIDE.test(c.text) || onlyPlaces || RESIDENCE_IF.test(c.text))
        ? [...s.text.matchAll(new RegExp(AVAILABLE_WORDS.source, 'gi'))]
        : [];
    const aside =
      (onlyPlaces && !ASIDE.test(c.text) && !RESIDENCE_IF.test(c.text)
        ? verbs.filter((v) => v.index! < c.start - s.start).pop()
        : undefined) ??
      verbs[0] ??
      null;
    for (const mk of ctx.facts.markets) {
      // The place's own name, when the clause says it, is where the finding points; "the whole UK" only otherwise.
      // "All 50 states" is the whole US.
      const m =
        placeMatch(c.text, mk.terms.slice(0, 1)) ??
        placeMatch(c.text, mk.terms) ??
        (mk.terms.some((t) => /^(?:US|United States)$/i.test(t)) ? ALL_STATES.exec(c.text) : null);
      if (!m) continue;
      // "A MiCA licence from the Dutch regulator", "a UK-based company", "incorporated in Ireland": a place named for
      // who regulates the firm or where it is based is not a place it serves.
      const after = c.text.slice(m.index + m[0].length);
      if (NOT_A_MARKET_AFTER.test(after) || NOT_A_MARKET_BEFORE.test(c.text.slice(0, m.index))) continue;
      if (HOME_BEFORE.test(c.text.slice(0, m.index)) && HOME_AFTER.test(after)) continue;
      if (THING_AFTER.test(after) || (COMPANY_AFTER.test(after) && INVESTING.test(c.text))) continue;
      if (aside) {
        if (CANT_FIND.test(s.text)) continue;
        // "Lending is for England, Scotland and Wales, so it isn't available in Northern Ireland": the verb sits in
        // a later clause about another place, so it says nothing about these.
        const gap = s.text.slice(c.end - s.start, aside.index);
        if (
          aside.index > c.end - s.start &&
          /,\s*(?:so|which|meaning|therefore|and\s+so|but)\b|;|\bso\s+(?:it|they|you)\b/i.test(gap)
        )
          continue;
        let negated = negatedBefore(s.text, aside.index + aside[0].length) || LOOK_ELSEWHERE.test(s.text);
        // "Isn't available in Northern Ireland, only England and Wales": "only" after a denial names where it is.
        if (negated && onlyPlaces && /^\W*(?:but\s+)?(?:only|just|solely)\b/i.test(c.text)) negated = false;
        const plain = !negated
          ? `Says ${ctx.facts.name} serves ${mk.market}.`
          : `Says ${ctx.facts.name} does not serve ${mk.market}.`;
        if (sameMarketClaim(ctx, s, c, mk, plain) || negated === !mk.available) continue;
        // "Open across the EU, including Spain" gives Spain as an example of a claim already found in this sentence:
        // Spain takes the EU's answer, so the two share one fact. Another place with its own fact is its own problem.
        if (
          ctx.out.some(
            (f) =>
              f.check === 'market' &&
              f.start >= s.start &&
              f.end <= s.end &&
              f.plain.includes(' not ') === negated &&
              f.fact === mk.note,
          )
        )
          continue;
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: negated ? 'medium' : 'high',
          shaky: mk.guessed
            ? GUESSED_PLACE
            : 'The place was read from a list or an example in the answer, so the answer may not say this about it.',
          plain,
          fact: mk.note,
          why: negated
            ? `Buyers in ${mk.market} are told to look elsewhere.`
            : 'People in a market the brand does not serve may try to sign up, and marketing into a market without permission is a regulatory problem.',
          fix: negated
            ? 'Publish where the service is available, and keep it current.'
            : 'Publish where the service is and is not available, and keep it current.',
          check: 'market',
        });
        continue;
      }
      const left = LEFT_MARKET.exec(c.text.slice(0, m.index));
      const avail = AVAILABLE_WORDS.exec(c.text) ?? left;
      if (!avail || CANT_FIND.test(c.text)) continue;
      // "The card works in Spain" is about spending abroad, not about who can open an account.
      if (
        /^(?:works?\s+in|use\b|can\s+use)/i.test(avail[0]) &&
        SPENDING_ABROAD.test(c.text.replace(new RegExp(ctx.brandRe.source, 'g'), ' '))
      )
        continue;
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
        negated = /,\s*(?:so|which|meaning|therefore|and\s+so|but)\b|;|\bso\s+(?:it|they|you)\b/i.test(between)
          ? false
          : negatedBefore(c.text, avail.index + avail[0].length);
      }
      // "Has left the UK" denies the market; "has not left the UK" says it is still served.
      if (avail === left) negated = !negated;
      else negated ||= !!left && !hasNegation(c.text.slice(0, left.index));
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
      const plain = !negated
        ? `Says ${ctx.facts.name} serves ${mk.market}.`
        : `Says ${ctx.facts.name} does not serve ${mk.market}.`;
      if (sameMarketClaim(ctx, s, c, mk, plain)) continue;
      if (!negated && !mk.available && WHO_IN.test(avail[0]) && deniedNearby(ctx, s)) continue;
      if (!negated && !mk.available) {
        // "Welcomes expats and overseas customers, so you can open an account from Spain": Spain is one more case of
        // the claim already found in this sentence against the same fact, so it is one problem, not two.
        const outsideSaid = ctx.facts.markets
          .filter((r) => OUTSIDE_ROW.test(r.market.trim()))
          .map((r) => `Says ${ctx.facts.name} serves ${r.market}.`);
        if (
          ctx.out.some(
            (f) =>
              f.check === 'market' &&
              f.start >= s.start &&
              f.end <= s.end &&
              outsideSaid.includes(f.plain) &&
              f.fact === mk.note,
          )
        )
          continue;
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
