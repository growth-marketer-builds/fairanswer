import { CATEGORY_LABELS, type Figure, type Protection } from '../types.js';
import { amounts, anyWord, clauses, hasNegation, negatedBefore, type Span } from '../text.js';
import { PROTECTION_NAMES, regulatorsIn } from './names.js';
import { type Ctx, FINANCIAL_KINDS, type NewFinding, add, claimSpan, rivalOnly } from './context.js';

// Every form of the verb, so "the FCA doesn't regulate it" and "isn't overseen by the FCA" are read as well as "regulated by".
export const AUTHORISED = new RegExp(
  String.raw`\b(?:regulat(?:ed|es?)|authori[sz](?:ed|es?)|licen[sc](?:ed|es)|approved|supervis(?:ed|es?)` +
    String.raw`|overseen|oversees?|holds?\s+(?:a|an|full)\s+(?:\w+\s+)?licen[sc]e` +
    // "Has a licence from the FCA": a licence said to come from a named regulator.
    String.raw`|(?:has|have)\s+(?:a|an|full|its)\s+(?:\w+\s+)?licen[sc]e\s+(?=(?:from|issued\s+by|granted\s+by)\b)` +
    String.raw`|(?:holds?|has|have|with|enjoys?)\s+(?:a\s+|an\s+)?(?:full|complete|proper)\s+(?:\w+\s+)?` +
    String.raw`(?:authori[sz]ation|licen[sc]e|approval)` +
    // "Given the green light by the FCA", "cleared by the SEC", "operates under an FCA licence".
    String.raw`|(?:given|got|received|has|have|won)\s+(?:the\s+)?(?:green\s+light|go-ahead|all-clear|nod|sign-off|seal\s+of\s+approval)` +
    String.raw`|green[- ]lit|cleared|signed\s+off` +
    String.raw`|(?:operates?|operating|works?|trades?|trading|runs?)\s+under\s+(?:a|an|the|its|their|full)\s+(?:[\w-]+\s+){0,2}?` +
    String.raw`(?:licen[sc]e|authori[sz]ation|permissions?)` +
    // Added after the thirteenth review: "carries the FCA's full stamp of approval", "holds full FCA permission for
    // investment services".
    String.raw`|(?:carries|carry|has|have|holds?|bears?|wears?)\s+(?:the\s+|a\s+|an\s+)?(?:[\w'’-]+\s+){0,2}?(?:full\s+|official\s+)?(?:stamp|seal|badge|mark)\s+of\s+approval` +
    String.raw`|(?:holds?|has|have|with)\s+(?:a\s+|an\s+)?full\s+(?:[\w'’-]+\s+){0,2}?permissions?)\b`,
  'i',
);
// The nouns, read only when denied: "lacks FCA authorisation", "has no FCA licence". "Has FCA authorisation for
// investment services" is often about one part of the business, so a noun alone never claims full authorisation.
export const AUTH_NOUN = /\b(?:authori[sz]ation|licen[cs]e|regulation)\b/i;
// "Isn't regulated", "is not authorised by anyone", "has never been licensed": a denial with no regulator named.
export const NOT_REGULATED = new RegExp(
  String.raw`(?:\bnot|n['’]t|\bnever)\s+(?:(?:appear|seem)\s+to\s+(?:be\s+|have\s+been\s+)?|been\s+` +
    String.raw`|currently\s+|properly\s+|actually\s+)?` +
    String.raw`(?:regulated|authori[sz]ed|licen[sc]ed|overseen|supervised)\b` +
    String.raw`|\b(?:lacks?|without|has\s+no|holds\s+no)\s+(?:any\s+|a\s+)?(?:banking\s+)?` +
    String.raw`(?:regulat(?:ion|ory\s+(?:approval|licen[cs]e|status))|authori[sz]ation|licen[cs]e)\b` +
    // "Is not a licensed bank", "isn't an authorised bank".
    String.raw`|(?:\bnot|n['’]t)\s+(?:a|an)\s+(?:licen[sc]ed|authori[sz]ed|regulated)\s+(?:bank|firm|lender|broker)\b` +
    // "Has no regulator", "operates without any regulator".
    String.raw`|\b(?:has\s+no|holds\s+no|without(?:\s+any)?|lacks?\s+(?:a|any)|answers\s+to\s+no)\s+(?:\w+\s+)?regulators?\b`,
  'i',
);

/** "regulate", "regulates" or "regulated" as it reads after "is": "regulated". */
export function participle(verb: string): string {
  const v = verb.toLowerCase();
  if (/(?:stamp|seal|badge|mark)\s+of\s+approval$/.test(v)) return 'approved';
  if (/permissions?$/.test(v)) return 'authorised';
  if (/^(?:holds?|has|have|with|enjoys?)\b.*authori[sz]ation/.test(v)) return 'authorised';
  if (/^(?:holds?|has|have|with|enjoys?)\b.*approval/.test(v)) return 'approved';
  if (/^(?:operat|works?|trad|runs?)\w*\s+under\b.*licen[cs]e/.test(v)) return 'licensed';
  if (
    /^(?:operat|works?|trad|runs?|given|got|received|won|green|cleared|signed|has|have)\b/.test(v) &&
    !/licen[cs]e/.test(v)
  )
    return 'authorised';
  if (/^holds?|^has\b|^have\b|^with\b|^enjoys?\b|^licen[cs]e$/.test(v)) return 'licensed';
  if (/ation$/.test(v)) return v.replace(/ation$/, 'ed');
  if (/^overse/.test(v)) return 'overseen';
  if (/ed$/.test(v) || v === 'approved') return v;
  return v.replace(/s$/, '').replace(/e$/, '') + 'ed';
}
// "Registered with the FCA", and "appears on the FCA register" or "is listed on the register", which say the same.
export const REGISTERED = new RegExp(
  String.raw`\bregistered\b|\b(?:appears?|appearing|listed|shows?\s+up|features?|is|are|isn['’]t` +
    String.raw`|aren['’]t)\s+(?:\w+\s+)?(?:on|in)\s+(?:the\s+)?(?:[\w'’-]+\s+){0,2}register\b`,
  'i',
);
// "Not registered with any regulator", "isn't on any register": a denial with no regulator named.
export const NOT_REGISTERED_ANY = new RegExp(
  String.raw`(?:\bnot|n['’]t|\bnever)\s+(?:been\s+)?(?:registered|listed|on)\s+(?:with|on|by)?\s*` +
    String.raw`(?:any|a\s+single)\s+(?:[\w-]+\s+){0,2}?` +
    String.raw`(?:regulators?|registers?|authorit(?:y|ies)|watchdogs?)\b`,
  'i',
);
export const UNREGULATED = /\b(?:unregulated|unlicen[sc]ed|unauthori[sz]ed)\b/i;
// "No ties to the FCA", "nothing to do with the SEC", "not linked to the FCA": the words just before a regulator's name.
export const NO_TIES = new RegExp(
  String.raw`(?:\b(?:no|without(?:\s+any)?|zero)\s+(?:ties|links?|connections?|relationship|affiliation)` +
    String.raw`|\bnothing\s+to\s+do|(?:\bnot|n['’]t)\s+(?:in\s+any\s+way\s+)?(?:linked|tied|connected|affiliated|associated))` +
    String.raw`\s+(?:to|with)\s+(?:the\s+)?$`,
  'i',
);
// "Only registered with the FCA", "registered with the FCA, but not authorised": registration offered as the whole story.
export const ONLY_REGISTERED =
  /\bonly\s+(?:\w+\s+)?registered\b|\bregistered\b[^.?!]*?(?:,\s*|\s+)(?:but\s+|and\s+)?not\s+(?:\w+\s+)?(?:authori[sz]ed|regulated|licen[sc]ed)\b/i;

// "Protected up to £85,000", "insured to $250,000": the cover a deposit scheme gives, with or without its name.
/** Money back from a scheme, or money back if the firm fails: "get your money back from the compensation scheme". */
/** A denial that lands on a figure, not on the cover: "no longer £85,000", "not £85,000 any more". */
const DENIED_FIGURE =
  /\b(?:no\s+longer|not|isn['’]t|is\s+not)\s+(?:just\s+|only\s+|limited\s+to\s+|capped\s+at\s+)?(?:[£$€]\s?\d|\d[\d,.]*\s*(?:pounds|euros|dollars)\b)/i;
/** "It is not true that Hollowmere lacks FSCS cover": a denial of a denial. */
const DENIED_DENIAL =
  /\b(?:it\s+is\s+not|it['’]s\s+not|that\s+is\s+not|that['’]s\s+not|it\s+isn['’]t|that\s+isn['’]t)\s+(?:true|right|correct|the\s+case)\s+that\b/i;
const FAILS = String.raw`(?:fails?|failed|collapses?|collapsed|goes\s+bust|went\s+bust|go\s+(?:bust|under)|goes\s+under|went\s+under|goes\s+bankrupt|went\s+bankrupt|folds?|folded)`;
export const MONEY_BACK_SENTENCE = new RegExp(
  String.raw`\b(?:the\s+)?(?:(?:government|deposit|investor|customer|financial)\s+)?(?:compensation|protection|guarantee|insurance)\s+(?:scheme|fund)\s+(?:will|would|should|is\s+going\s+to)\s+(?:make\s+you\s+whole|pay\s+you(?:\s+back)?|cover\s+you|refund\s+you|step\s+in)\b` +
    String.raw`|\b(?:if|should|when|in\s+case)\b[^.;]{0,40}?\b${FAILS}\b[^.]{0,40}?\byou(?:['’]ll|\s+will|\s+would|['’]d|\s+get)?\s+(?:be\s+)?(?:compensated|refunded|repaid|paid\s+back|made\s+whole|reimbursed)(?:\s+in\s+full)?\b` +
    String.raw`|\b(?:is|are)\s+(?:fully\s+)?(?:covered|protected|insured)\s+by\s+(?:a\s+|the\s+)?(?:government\s+)?(?:deposit\s+(?:insurance|protection|guarantee)|compensation\s+scheme)\b`,
  'i',
);
export const ALL_LOST_IF_FAILS = new RegExp(
  String.raw`\b(?:if|should|when|in\s+case)\b[^.;]{0,40}?\b${FAILS}\b[^.]{0,40}?\b(?:(?:you|savers|customers|depositors)\s+(?:would\s+|will\s+|['’]d\s+|['’]ll\s+)?(?:get\s+nothing(?:\s+back)?|(?:not|never)\s+(?:see|get)\s+(?:a\s+(?:single\s+)?(?:penny|cent|pound)|anything)(?:\s+(?:of|back))?|lose\s+(?:everything|it\s+all|all\s+(?:of\s+)?(?:your|their)\s+(?:money|savings|deposits?)))|(?:your|their)\s+(?:savings|money|deposits?)\s+(?:are|is|would\s+be|will\s+be)\s+(?:gone|lost))\b` +
    String.raw`|\b(?:you|savers|customers|depositors)\s+(?:would|will|could)\s+(?:get\s+nothing(?:\s+back)?|lose\s+(?:everything|it\s+all|all\s+(?:of\s+)?(?:your|their)\s+(?:money|savings|deposits?)))\b[^.]{0,30}?\bif\b[^.]{0,30}?\b${FAILS}\b`,
  'i',
);
export const MONEY_BACK_IF_FAILS = new RegExp(
  String.raw`\b(?:get|gets|getting|receive|be\s+paid|be\s+refunded|be\s+compensated)\s+` +
    String.raw`(?:(?:all|every\s+penny|every\s+cent)\s+(?:of\s+)?)?` +
    String.raw`(?:(?:your|their|the|customers['’]?)\s+` +
    String.raw`(?:money|cash|funds|deposits?|savings|crypto|coins|assets|balance)\s+)?` +
    String.raw`(?:back|in\s+full|refunded)?\b[^.;]{0,50}?\b(?:from|by|through|via|under)\s+(?:a|an|the)\s+` +
    String.raw`(?:(?:government|deposit|investor|customer|financial)\s+)?` +
    String.raw`(?:compensation|protection|guarantee|insurance)\s+(?:scheme|fund|programme|program)\b` +
    String.raw`|\b(?:if|should|when|in\s+case)\b[^.;]{0,40}?\b(?:went|goes|go|gone)\s+` +
    String.raw`(?:bust|under)\b[^.;]{0,40}?\b(?:get|gets|receive)\s+(?:all\s+(?:of\s+)?)?(?:your|their)\s+` +
    String.raw`(?:money|cash|funds|crypto|coins|savings|deposits?|assets)\s+back\b`,
  'i',
);
export const PROTECTED_UP_TO = new RegExp(
  String.raw`\b(?:protected|covered|insured|guaranteed)\s+(?:up\s+to|to)\s+` +
    String.raw`([£$€]\s?\d[\d,]*(?:\.\d+)?(?:k|m)?|\d[\d,]*(?:\.\d+)?\s*(?:pounds|dollars|euros))`,
  'i',
);
export const GENERIC_SCHEME =
  /\b(?:(?:government|state)[- ]backed|(?:deposit\s+)?compensation\s+scheme|deposit\s+(?:protection|guarantee|insurance)\s+scheme|(?:government|state)\s+(?:compensation|insurance|guarantee|protection|scheme)|(?:insured|guaranteed|protected|backed|covered)\s+(?:in\s+full\s+)?by\s+the\s+(?:government|state))\b/i;
export const PROTECTED_WORDS = new RegExp(
  String.raw`\b(?:protect\w*|cover\w*|insur\w*|backed|eligible|guarantee\w*|reimburs\w*|refund\w*` +
    String.raw`|compensat\w*|recourse|get\s+(?:it\s+)?(?:all\s+)?back\b|get\s+(?:all\s+)?(?:your|their)\s+money\s+back|claim\s+(?:from|on|against)|up\s+to\s+[£$€]\s?\d|pays?\s+(?:you\s+)?back|make[s]?\s+(?:up|good)|pays?\s+out|steps?\s+in` +
    String.raw`|returns?\s+(?:all\s+(?:of\s+)?)?(?:your|the|their|customers['’]?)\s+(?:money|balance|balances|funds|savings|deposits?))`,
  'i',
);

// "Will cover any investment losses", "protected if markets fall": a scheme said to pay for an investment losing value.
export const LOSS_COVER = new RegExp(
  String.raw`\b(?:investment|market|trading|portfolio)\s+(?:losses|falls?|drops?|downturns?)\b` +
    String.raw`|\b(?:any|all|your)\s+losses\b` +
    String.raw`|\blosses\s+(?:on|from|in)\s+(?:your\s+)?` +
    String.raw`(?:investments?|portfolios?|shares|funds|the\s+market)\b` +
    String.raw`|\b(?:fall|falls|falling|drop|drops)\s+in\s+(?:value|price)\b` +
    String.raw`|\b(?:when|if)\s+(?:the\s+)?(?:markets?|prices?|investments?|shares|funds)\s+` +
    String.raw`(?:fall|falls|drop|drops|crash|crashes|go\s+down|goes\s+down)\b|\blos(?:e|es|ing)\s+value\b` +
    String.raw`|\b(?:value|price)s?\s+of\s+(?:your\s+|the\s+|its\s+)?` +
    String.raw`(?:investments?|shares|stocks|funds|portfolios?|holdings|assets|ISA|pension)\s+` +
    String.raw`(?:falls?|drops?|declines?|goes\s+down|go\s+down)\b` +
    String.raw`|\b(?:investments?|shares|stocks|funds|portfolios?|holdings)\s+` +
    String.raw`(?:fall|falls|drop|drops|decline|declines|crash|crashes|go\s+down|goes\s+down|lose\s+money)\b` +
    String.raw`|\bif\s+you\s+lose\s+money\b`,
  'i',
);

// "If your investments fall in value": a condition about an investment losing value, said in a clause of its own.
export const LOSS_CONDITION = /^\s*(?:(?:and|but|so)\s+)?(?:if|when|whenever|should|even\s+if|in\s+case)\b/i;
// What a protection scheme is said to do: pay for, cover or refund something.
export const COVER_VERB = new RegExp(
  String.raw`\b(?:cover(?:s|ed|ing)?|protect(?:s|ed|ing)?|compensat\w*|refund\w*|reimburs\w*|insur\w*` +
    String.raw`|pays?\s+(?:you\s+)?back|get\s+(?:(?:it|them|your\s+money|that)\s+)?back|pays?\s+out|step\s+in` +
    String.raw`|makes?\s+(?:up|good)|returns?\s+(?:all\s+(?:of\s+)?)?(?:your|the|their|customers['’]?)\s+(?:money|balance|balances|funds|savings|deposits?))\b`,
  'i',
);
// "As safe as money in a high street bank", "just as safe with us as it would be in a bank".
const AS_SAFE_AS_BANK =
  /\b(?:as|just\s+as)\s+(?:safe|secure|protected)\b[^.;]{0,60}?\bas\b[^.;]{0,40}?\b(?:in|at|with)\s+(?:a|any|your)\s+(?:(?:high[\s-]street|regular|normal|traditional|UK)\s+)?bank\b/i;
// The failure of the firm itself, which is what a scheme does cover: "covers you if the firm fails".
export const FIRM_FAILS = new RegExp(
  String.raw`\b(?:fails?|failed|failing|goes\s+(?:bust|under)|went\s+(?:bust|under)|collapses?|collapsed` +
    String.raw`|insolven\w*|bankrupt\w*|stops?\s+trading|ceases?\s+trading|defaults?)\b`,
  'i',
);

/**
 * Whether a clause that names a protection scheme says it pays for an investment losing value: in its own words
 * ("covers investment losses"), or with the loss said in an "if" or "when" clause of the same sentence ("If your
 * investments fall in value, the FSCS will cover your losses"). A denial on either side, or cover tied to the firm
 * failing, is not such a claim.
 */
export function lossSaidCovered(s: Span, c: Span): boolean {
  if (hasNegation(c.text)) return false;
  if (LOSS_COVER.test(c.text)) return true;
  if (!COVER_VERB.test(c.text) || FIRM_FAILS.test(c.text)) return false;
  return clauses(s).some(
    (x) => x.start !== c.start && LOSS_CONDITION.test(x.text) && LOSS_COVER.test(x.text) && !hasNegation(x.text),
  );
}
/** "Covered by the FSCS, so investment losses are covered" or "..., which covers investment losses": the next clause says it. */
export const FOLLOW_ON = /^\s*(?:(?:and\s+)?so|which|that|meaning|so\s+that|and)\b/i;
export function lossSaidCoveredNext(s: Span, c: Span): boolean {
  return clauses(s).some(
    (x) =>
      x.start > c.start &&
      FOLLOW_ON.test(x.text) &&
      COVER_VERB.test(x.text) &&
      LOSS_COVER.test(x.text) &&
      !hasNegation(x.text) &&
      !FIRM_FAILS.test(x.text),
  );
}

/**
 * The facts line for a scheme said to cover investment losses, in plain words: what the scheme protects, and that it
 * does not pay for investments losing value. A note the brand wrote itself is kept, with the part about losses added.
 */
export function lossFact(ctx: Ctx, scheme: string, fact: Protection | undefined): string {
  const name = ctx.facts.name;
  const note = fact?.note.trim() ?? '';
  const own =
    note &&
    !/^(?:Eligible\s+.+\s+customers\s+are\s+protected\s+by|Money\s+held\s+with\s+.+\s+is\s+not\s+protected\s+by)\s+the\s+/i.test(
      note,
    );
  if (
    own &&
    /\b(?:invest\w*\s+loss\w*|los(?:e|ses|ing)\s+(?:value|money)|fall\w*\s+in\s+value|market\s+(?:falls?|losses))\b/i.test(
      note,
    )
  )
    return note;
  if (own) return `${note.replace(/[.\s]+$/, '')}, and the ${scheme} does not cover investment losses.`;
  if (fact && !fact.covers)
    return `Money held with ${name} is not protected by the ${scheme}, and no protection scheme covers investment losses.`;
  const schemeLimits = ctx.facts.figures.filter(
    (f) =>
      f.needs?.length && anyWord([scheme, ...(PROTECTION_NAMES[scheme] ?? [])]).test(`${f.label} ${f.needs.join(' ')}`),
  );
  // A deposit limit first; an investment firm's "FSCS investment limit" when that is the only one the page gives.
  const investFirm = ctx.facts.category === 'wealth' || /\binvest/i.test(`${fact?.note ?? ''}`);
  // An investment firm prefers its own investment limit; a bank prefers its deposit limit. The built-in deposit limit is
  // never given for an investment firm, whose cover is different.
  const limit = investFirm
    ? (schemeLimits.find((f) => /\binvest/i.test(f.label)) ??
      schemeLimits.find((f) => f !== FSCS_DEPOSIT_LIMIT && !/\bdeposit/i.test(f.label)))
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
export function checkLossCover(ctx: Ctx, s: Span): void {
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
export /** Money said to sit past the scheme's limit, or the limit itself said: not a denial that the scheme covers anything. */
const PAST_LIMIT = new RegExp(
  String.raw`\b(?:anything|any\s+amount|any\s+money|money|savings|sums?|balances?|deposits?|the\s+rest|amounts?)\s+(?:you\s+(?:hold|keep|have)\s+)?(?:over|above|beyond|more\s+than|in\s+excess\s+of|past)\s+(?:the\s+|that\s+|this\s+)?(?:[£$€]\s?\d|limit|cap|threshold|first)` +
    String.raw`|\bno\s+more\s+than\s+[£$€]\s?\d|\b(?:above|over|beyond|past|in\s+excess\s+of)\s+(?:the|its|this|that)\s+(?:[A-Z]{2,}\s+)?(?:limit|cap|ceiling|threshold)\b` +
    String.raw`|\bunlimited\b[^.;]{0,40}\b(?:protection|cover)\b[^.]{0,40}\b(?:limit|cap|up\s+to)\b`,
  'i',
);
const INVESTMENT_LOSS =
  /\b(?:invested|investments?|falls?\s+in\s+(?:value|the\s+market|prices?)|go\s+down|stocks\s+and\s+shares|market\s+(?:falls?|drops?|crash(?:es)?|downturns?)|losses\s+from)\b/i;

// "Not available unless you upgrade", "can't use it without paying": a denial that only holds on the free plan.
export const UNLESS_PAID =
  /\bunless\s+(?:you\s+)?(?:upgrade|pay|are\s+on\s+(?:a\s+|the\s+)?(?:paid|pro|premium|business|higher))\b|\bwithout\s+(?:upgrading|paying|a\s+paid\s+(?:plan|tier|subscription))\b/i;
// "Only on paid plans" and the like: a restriction on a product the brand includes on every plan.
export const PAID_ONLY = [
  new RegExp(
    String.raw`\bonly\s+(?:(?:be\s+)?(?:available|included|offered|comes?)\s+)?(?:on|in|with|for|to)\s+` +
      String.raw`(?:[\w'’]+\s+){0,3}?(?:paid|premium|pro|business|enterprise|higher|upper|top|more\s+expensive)\b` +
      String.raw`(?:[\s-]+(?:tier|level))?\s*(?:plans?|tiers?|subscriptions?|versions?|accounts?|customers|users` +
      String.raw`|subscribers)\b`,
    'i',
  ),
  /\b(?:requires?|needs?|need)\s+(?:a\s+|an\s+)?(?:paid|premium|pro|business|enterprise|upgraded)\s+(?:plan|tier|subscription|account|version)\b/i,
  /\bnot\s+(?:available|included|offered)\s+(?:on|in|with)\s+(?:the\s+)?free\s+(?:plan|tier|version)\b/i,
  new RegExp(
    String.raw`\b(?:upgrade|pay)\s+(?:to\s+(?:a\s+|an\s+|the\s+)?` +
      String.raw`(?:paid|premium|pro|business|enterprise|plus|team|higher)` +
      String.raw`(?:\s+(?:plan|tier|subscription|version))?\s+)?to\s+(?:get|use|un-?lock|access|enable)\b`,
    'i',
  ),
  /\b(?:paid|premium|pro|business|enterprise|team|plus)[- ](?:plan[- ]|tier[- ])?only\b/i,
  // "A paid add-on", "cost extra", "a paid extra", "an extra charge": a feature sold on top of the plan.
  /\b(?:(?:a|an)\s+)?paid[- ](?:add[- ]?ons?|extras?|upgrades?)\b|\bcosts?\s+extra\b|\b(?:at\s+)?(?:an\s+)?extra\s+(?:cost|charge)\b|\bcharged\s+(?:separately|extra)\b/i,
  // "You need the Pro plan to get Gantt charts", "you have to be on Pro to use it".
  /\b(?:need|needs|must\s+(?:be\s+on|have|buy)|have\s+to\s+(?:be\s+on|buy|pay\s+for))\s+(?:the\s+|a\s+|an\s+)?(?:Pro|paid|premium|business|enterprise|higher|plus|team)\s+(?:plan|tier|subscription|version)?\s*(?:or\s+(?:above|higher)\s+)?to\s+(?:get|use|access|un-?lock|have|see)\b/i,
  // "Free users don't get Gantt charts", "the free plan can't use them".
  /\bfree\s+(?:plan\s+)?(?:users|accounts?|plan|tier|version|members|customers)\b(?:\s+of\s+[\w'’]+)?\s+(?:don['’]t|do\s+not|doesn['’]t|does\s+not|can['’]t|cannot|won['’]t)\s+(?:get|have|use|access|include|see|come\s+with)\b/i,
  /\b(?:is|are)\s+(?:a\s+|an\s+)?(?:Pro|paid|premium|business|enterprise)[- ](?:plan\s+|tier\s+)?(?:only\s+)?features?\b/i,
  /\b(?:have|has|need|needs)\s+to\s+be\s+on\s+(?:a\s+|the\s+)?(?:Pro|paid|premium|business|enterprise|higher)\b/i,
  // "Locked behind the Pro tier", "reserved for paid plans", "behind a paywall".
  new RegExp(
    String.raw`\b(?:locked|gated|hidden|kept|stuck)\s+behind\s+(?:a\s+|an\s+|the\s+)?(?:[\w'’]+\s+){0,2}?` +
      String.raw`(?:paid|premium|pro|business|enterprise|higher|upgrade|paywall)\b` +
      String.raw`|\b(?:reserved|exclusive)\s+(?:for|to)\s+(?:the\s+)?(?:[\w'’]+\s+){0,2}?` +
      String.raw`(?:paid|premium|pro|business|enterprise|higher)\s+` +
      String.raw`(?:plans?|tiers?|subscribers?|users|customers|accounts?)\b|\bbehind\s+a\s+paywall\b` +
      String.raw`|\bpaywalled\b`,
    'i',
  ),
  // Added after the twelfth review: "locked to the Pro plan", "reserved for paying customers", "you need the paid tier
  // of Tallowpine to see it".
  /\b(?:locked|limited|restricted|confined|tied)\s+to\s+(?:the\s+)?(?:[\w'’]+\s+){0,2}?(?:paid|premium|pro|business|enterprise|higher)\b(?:[\s-]+(?:plans?|tiers?|subscriptions?|users|customers|accounts?))?/i,
  /\b(?:reserved|exclusive|kept)\s+(?:for|to)\s+(?:the\s+)?(?:paying|paid[- ]up|subscribed|upgraded)\s+(?:[\w'’]+\s+){0,2}?(?:customers|users|subscribers|members|accounts|teams)\b/i,
  /\b(?:need|needs|must\s+have|have\s+to\s+(?:buy|have|be\s+on))\s+(?:the\s+|a\s+|an\s+)?(?:Pro|paid|premium|business|enterprise|higher|plus|team)\s+(?:plan|tier|subscription|version)\s+(?:of\s+[\w'’]+\s+)?(?:or\s+(?:above|higher)\s+)?to\s+(?:get|use|access|un-?lock|have|see|open)\b/i,
  // Added after the thirteenth review: "the free plan leaves out Gantt charts", "missing from the free tier", "only
  // unlocks once you pay", "you have to upgrade to Pro".
  /\bfree\s+(?:plan|tier|version|account)\b[^.;]{0,15}?\b(?:leaves?\s+out|lacks?|is\s+missing|omits?|drops?|excludes?|skips?|is\s+without)\b/i,
  /\b(?:missing|absent|left\s+out|excluded|dropped|stripped\s+out)\s+from\s+(?:the\s+)?(?:[\w'’]+\s+){0,2}?free\s+(?:plan|tier|version)\b/i,
  /\bonly\s+(?:unlocks?|opens?\s+up|becomes?\s+available|turns?\s+on|switches\s+on)\s+(?:once|when|after|if)\s+you\s+(?:pay|upgrade|subscribe|go\s+(?:paid|Pro))\b/i,
  /\b(?:have|has|need|needs)\s+to\s+(?:upgrade|pay\s+(?:up|for\s+(?:a|the)\s+(?:paid|Pro|premium|higher))|subscribe|go\s+(?:paid|Pro|premium))\b/i,
  // "Unless you upgrade" restricts on its own; "without paying" restricts only after a denial, so "you get it without
  // paying" says it is free. That case is read in the product check.
  /\bunless\s+(?:you\s+)?(?:upgrade|pay|are\s+on\s+(?:a\s+|the\s+)?(?:paid|pro|premium|business|higher))\b/i,
  // Added after the fourteenth review: "Only Tallowpine Pro includes the timeline view", "sits on the Pro plan, not the
  // free one", "free Tallowpine accounts miss out on Gantt charts".
  /\bonly\s+(?:[A-Z][\w'’]*\s+)?(?:Pro|paid|premium|business|enterprise|plus|team)\b(?:\s+(?:plan|tier|users|customers|accounts?|subscribers))?\s+(?:includes?|gets?|has|have|offers?|comes?\s+with|unlocks?)\b/i,
  /\b(?:sits?|lives?)\s+(?:only\s+)?(?:on|in)\s+(?:the\s+)?(?:Pro|paid|premium|business|enterprise|plus|team)\s+(?:plan|tier|version)\b(?![^.;]*\b(?:and|as\s+well\s+as|plus|too)\s+(?:on\s+)?(?:the\s+)?free\b)/i,
  /\bfree\s+(?:[A-Z][\w'’]*\s+)?(?:users|accounts?|plans?|tiers?|members|customers)\s+(?:miss\s+out\s+on|go\s+without|lose\s+out\s+on|lack)\b/i,
];

// "Doesn't seem to be regulated", "may be authorised": a status the answer only guesses at is should fix.
export const HEDGED_STATUS = new RegExp(
  String.raw`\b(?:seems?|seemingly|appears?` +
    String.raw`(?!\s+(?:\w+\s+)?(?:on|in)\s+(?:the\s+)?(?:[\w'’-]+\s+){0,2}register\b)|apparently|may|might` +
    String.raw`|probably|possibly|likely|reportedly|I\s+(?:think|believe))\b`,
  'i',
);

export function checkRegulation(ctx: Ctx, s: Span): void {
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    const named = regulatorsIn(c.text);
    const anyRegulator = named.length > 0;
    const unregAlone = UNREGULATED.exec(c.text) ?? NOT_REGULATED.exec(c.text);
    const authorisedBy = ctx.facts.regulation.filter((r) => r.status === 'authorised');
    // The clause names the brand or points back to it: "Elmsworth isn't regulated", "it is not authorised".
    const aboutIt =
      ctx.brandRe.test(c.text) ||
      /\b(?:it|they)\s+(?:is|are|has|have|isn['’]t|aren['’]t|hasn['’]t|haven['’]t)\b/i.test(c.text);
    // "Brindlemark isn't unregulated" says it is regulated.
    const doubleNot =
      !!unregAlone &&
      UNREGULATED.test(unregAlone[0]) &&
      /\b(?:not|never|isn['’]t|aren['’]t|far\s+from|hardly|by\s+no\s+means)\s+(?:\w+\s+)?$/i.test(
        c.text.slice(0, unregAlone.index),
      );
    if (!anyRegulator && unregAlone && !doubleNot && authorisedBy.length && aboutIt) {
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
    const notAny = NOT_REGISTERED_ANY.exec(c.text);
    const onRecord = ctx.facts.regulation.filter((r) => r.status !== 'none');
    if (!anyRegulator && notAny && onRecord.length && aboutIt && !HEDGED_STATUS.test(c.text)) {
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'high',
        sure: true,
        plain: `Says ${ctx.facts.name} is not registered with any regulator.`,
        fact: onRecord[0]!.note,
        why: 'Customers may think the firm is outside every rule and avoid it, or think they have no way to complain.',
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
      const auth =
        AUTHORISED.exec(c.text) ??
        (noun &&
        /\b(?:no|lacks?|lacking|without|(?:not|n['’]t)\s+(?:have|hold|got))\s+(?:[\w-]+\s+){0,3}$/i.test(
          c.text.slice(0, noun.index),
        )
          ? noun
          : null);
      const regd = REGISTERED.exec(c.text);
      const unreg = UNREGULATED.exec(c.text);
      const negAuth = auth ? negatedBefore(c.text, auth.index) : false;
      // "Isn't on the FCA register at all" and "is not on the FCA register" carry their own "not".
      const negReg = regd
        ? negatedBefore(c.text, regd.index) || /^(?:isn['’]t|aren['’]t|(?:is|are)\s+(?:not|never)\b)/i.test(regd[0])
        : false;
      // "Has no FCA registration", "lacks an FCA registration": the noun, denied.
      const noRegistration =
        /\b(?:has\s+no|holds\s+no|without(?:\s+an?|\s+any)?|lacks?\s+(?:an?|any))\s+(?:[\w-]+\s+){0,2}registration\b/i.test(
          c.text,
        ) ||
        // Added after the thirteenth review: "is unregistered with the FCA", "is not on any FCA list".
        /\bunregistered\b|(?:\bnot|n['’]t)\s+(?:have|has|list|show|hold|keep|include)\s+(?:[\w'’-]+\s+){1,3}?(?:on|in)\s+(?:its|the|their)\s+(?:register|list|records?)\b|(?:\bnot|n['’]t|\bnever)\s+(?:been\s+)?(?:on|in)\s+(?:any|a\s+single)\s+(?:[\w'’-]+\s+){0,2}?(?:lists?|registers?|records?)\b/i.test(
          c.text,
        );
      // "Regulated only by the FCA, with no PRA oversight": this regulator named only to deny it.
      const noOversight =
        // "Sits outside FCA regulation", "falls beyond the FCA's oversight".
        (/\b(?:outside|beyond)\s+(?:of\s+)?(?:the\s+)?$/i.test(c.text.slice(0, m.index)) &&
          /^(?:['’]s)?\s*(?:regulation|oversight|supervision|rules|perimeter|remit)\b/i.test(
            c.text.slice(m.index + m[0].length),
          )) ||
        (/\b(?:no|without(?:\s+any)?|zero|lacks?)\s+$/i.test(c.text.slice(0, m.index)) &&
          /^\s*(?:oversight|supervision|regulation|authori[sz]ation|licen[cs]e|approval|permissions?)\b/i.test(
            c.text.slice(m.index + m[0].length),
          ));
      const noTies = NO_TIES.test(c.text.slice(0, m.index));
      let claim: 'authorised' | 'registered' | 'not-authorised' | 'not-registered' | null = null;
      if (noTies || noRegistration) claim = 'not-registered';
      else if (noOversight) claim = 'not-authorised';
      // "Authorised by the SEC, not the FCA": the verb carries over to the regulator it denies.
      else if (
        /(?:^|,|;|\band)\s*(?:but\s+)?not\s+(?:by\s+|with\s+)?(?:the\s+)?$/i.test(c.text.slice(0, m.index)) &&
        (auth ?? AUTHORISED.exec(s.text.slice(0, Math.max(0, c.start - s.start + m.index))))
      )
        claim = 'not-authorised';
      else if (unreg) claim = 'not-authorised';
      else if (auth && !negAuth) claim = 'authorised';
      else if (auth && negAuth) claim = 'not-authorised';
      else if (regd && !negReg) claim = 'registered';
      else if (regd && negReg) claim = 'not-registered';
      if (!claim) continue;
      // "Only registered with the FCA, not authorised" about an authorised firm undersells it, as a denial does.
      if (claim === 'registered' && status === 'authorised' && ONLY_REGISTERED.test(s.text)) {
        add(ctx, claimSpan(c, [m.index, m.index + m[0].length - 1, regd!.index]), {
          sure: !HEDGED_STATUS.test(c.text),
          kind: 'wrong-fact',
          severity: 'high',
          plain: `Says ${ctx.facts.name} is only registered with the ${reg}, not authorised.`,
          fact: correct,
          why: 'Customers may avoid a properly regulated firm, or think they have no right to complain or to compensation if something goes wrong.',
          fix: 'Publish the exact regulatory status, with the register entry, on a page assistants can find, and use the same words everywhere.',
          check: 'regulation',
        });
        continue;
      }
      // "Registered with the FCA for anti-money laundering" is a correct description of a registration.
      if (
        claim === 'authorised' &&
        status === 'registered' &&
        /\b(?:anti[- ]money[- ]laundering|AML|money[- ]laundering)\b/i.test(s.text) &&
        !/\bfully\b/i.test(c.text)
      )
        continue;
      // "Authorised for electronic money services" is correct for a crypto firm whose payments arm is an e-money firm.
      const scope = /\bauthori[sz]ed\b[^.]{0,30}\bfor\s+(?:its\s+)?(e-money|electronic\s+money|payments?)\b/i.exec(
        c.text,
      );
      if (
        claim === 'authorised' &&
        scope &&
        (/^pay/i.test(scope[1]!) ? /\bpayments?\b/i : /\be-money|\belectronic\s+money/i).test(fact?.note ?? '')
      )
        continue;
      // A regulator that regulates the brand but did not authorise it, such as the FCA for a bank the PRA
      // authorises: "regulated by the FCA" is accurate, "authorised by the FCA" is not.
      // The verb that governs this regulator is the last one before its name: in "authorised by the PRA and
      // regulated by the FCA", the FCA is only said to regulate.
      const verbs = [...c.text.slice(0, m.index).matchAll(new RegExp(AUTHORISED.source, 'gi'))];
      const verb = verbs.length ? verbs[verbs.length - 1]![0] : (auth?.[0] ?? '');
      const saysAuthorised =
        /^(?:authori[sz]|licen[sc]|approved|holds?|has|have|with|enjoys?|given|got|received|won|green|cleared|signed|operat|works?|trad|runs?|carr|bears?|wears?)/i.test(
          verb,
        );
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
              : noTies
                ? `not tied to the ${reg} at all`
                : `not registered with the ${reg}`;
      const overstates = (claim === 'authorised' || claim === 'registered') && !mixUp;
      const where = claimSpan(c, [
        m.index,
        m.index + m[0].length - 1,
        ...[auth, regd, unreg].filter((x): x is RegExpExecArray => !!x).map((x) => x.index),
      ]);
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
      const denies =
        (claim === 'not-authorised' && (status === 'authorised' || (status === 'regulated' && !saysAuthorised))) ||
        (claim === 'not-registered' && status !== 'none');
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
            ? 'Customers read regulation as protection. Overstating it can lead them to trust the brand ' +
              'with money on a false basis. If the brand said this itself, falsely claiming to be ' +
              'authorised is an offence under section 24 of the Financial Services and Markets Act 2000.'
            : 'Customers read regulation as protection. Overstating it can lead them to trust the brand ' +
              'with money on a false basis, and regulators treat false claims about regulatory status ' +
              'seriously.'
          : denies
            ? 'Customers may avoid a properly regulated firm, or think they have no right to complain or to compensation if something goes wrong.'
            : 'Customers may avoid a properly regulated firm, or doubt the brand, because of a wrong answer.',
        fix: 'Publish the exact regulatory status, with the register entry, on a page assistants can find, and use the same words everywhere.',
        check: 'regulation',
      });
    }
  }
}

/**
 * A scheme's limit said wrong: "Hollowmere's FSCS cover is £1 million", "Brindlemark's FSCS protection runs to
 * £500,000". The limit is read from a limit figure, or from the protection note ("up to £85,000"), so a limit kept
 * only in the note is checked too. Added after the twelfth review.
 */
function checkProtectionLimit(ctx: Ctx, s: Span): void {
  for (const p of ctx.facts.protection) {
    if (!p.covers || !p.scheme.trim()) continue;
    const names = PROTECTION_NAMES[p.scheme.toUpperCase()] ?? [p.scheme];
    const fig = ctx.facts.figures.find(
      (f) => /\blimit\b/i.test(f.label) && f.terms.some((t) => names.some((n) => t.toLowerCase() === n.toLowerCase())),
    );
    // The brand's own note wins: an investment firm's FSCS limit is not the deposit limit.
    const limitRaw = /\bup\s+to\s+([£$€]\s?\d[\d,]*(?:\.\d+)?\s*(?:million|m|k)?)/i.exec(p.note)?.[1] ?? fig?.value;
    const limit = limitRaw ? amounts(limitRaw).find((x) => x.unit === 'money') : undefined;
    if (!limit) continue;
    const said = new RegExp(
      String.raw`\b(?:${names.map((n) => n.replace(/\s+/g, '\\s+')).join('|')})\b[^.;]{0,30}?\b(?:protection|cover|coverage|limit|compensation|guarantee)\b[^.;]{0,15}?\b(?:is|runs\s+to|of|stands\s+at|reaches|goes\s+up\s+to|tops\s+out\s+at|up\s+to|extends\s+to|caps?\s+out\s+at|(?:rose|increased|went\s+up|was\s+raised|changed)\s+(?:from\s+(?:[£$€]\s?)?\d[\d,]*(?:\s*pounds)?\s+)?to)\s+(?:now\s+|currently\s+|still\s+)?(?:about\s+|around\s+)?([£$€]\s?\d[\d,]*(?:\.\d+)?\s*(?:million|m|k)?)`,
      'i',
    ).exec(s.text);
    // "Covered by the FSCS up to £1 million": the scheme named after the verb.
    // Only for a limit kept in the note: the brand's own limit figure is read by the figure checks.
    const saidBy =
      said || (fig && fig !== FSCS_DEPOSIT_LIMIT)
        ? null
        : new RegExp(
            String.raw`\b(?:covered|protected|insured|guaranteed)\s+(?:by|under)\s+(?:the\s+)?(?:${names.map((n) => n.replace(/\s+/g, '\\s+')).join('|')})\b\s+(?:for\s+|to\s+the\s+tune\s+of\s+)?(?:up\s+to|to)\s+(?:about\s+|around\s+)?([£$€]\s?\d[\d,]*(?:\.\d+)?\s*(?:million|m|k)?)`,
            'i',
          ).exec(s.text);
    // "The FSCS covers Brindlemark clients up to £250,000", "clients are FSCS covered up to £120,000", "can claim up
    // to £150,000 from the FSCS", "protected up to 120,000 euros": the limit said with the scheme as the one paying.
    // Added after the thirteenth review.
    const schemeRe = names.map((n) => n.replace(/\s+/g, '\\s+')).join('|');
    const moneyRe = String.raw`([£$€]\s?\d[\d,]*(?:\.\d+)?\s*(?:million|m|k)?|\d[\d,]*(?:\.\d+)?\s*(?:million\s+)?(?:pounds|euros|dollars)\b)`;
    const saidVerb =
      said || saidBy
        ? null
        : (new RegExp(
            String.raw`\b(?:${schemeRe})\b\s+(?:covers?|protects?|insures?|guarantees?|pays?\s+out|refunds?|compensates?)\b[^.;]{0,40}?\bup\s+to\s+(?:about\s+|around\s+)?${moneyRe}` +
              String.raw`|\b(?:${schemeRe})[\s-]+(?:covered|protected|insured|guaranteed)\s+(?:for\s+)?up\s+to\s+(?:about\s+|around\s+)?${moneyRe}` +
              String.raw`|\bclaim\s+(?:back\s+)?up\s+to\s+${moneyRe}\s+(?:back\s+)?from\s+(?:the\s+)?(?:${schemeRe})\b`,
            'i',
          ).exec(s.text) as RegExpExecArray | null);
    if (saidVerb) saidVerb[1] = saidVerb[1] ?? saidVerb[2] ?? saidVerb[3] ?? '';
    // The limit is per person: "per account" or "a joint account ... £120,000 in total" gets who it covers wrong.
    const perPerson = /\bper\s+(?:person|depositor|customer|eligible\s+(?:person|depositor))\b/i.test(p.note);
    const sumSaid = amounts(s.text).find((x) => x.unit === 'money' && Math.abs(x.value - limit.value) < 1e-6);
    if (
      perPerson &&
      sumSaid &&
      names.some((n) => new RegExp(`\\b${n}\\b`, 'i').test(s.text) || /\b(?:covered|protected|cover)\b/i.test(s.text))
    ) {
      const perAccount =
        /\bper\s+account\b|\beach\s+(?:\w+\s+){0,2}account\b[^.]{0,40}\b(?:its\s+own|separate)\b|\bfor\s+(?:every|each)\s+(?:[\w'’]+\s+){0,2}account\b/i.exec(
          s.text,
        );
      const jointOnce =
        /\bjoint\b|\bcouples?\b/i.test(s.text) &&
        /\bin\s+total\b|\bbetween\s+(?:both|the\s+two|them|you)\b|\bshared\b|\bcombined\b|\baltogether\b/i.exec(s.text);
      const hit = perAccount && !/\bnot\s+per\s+account\b/i.test(s.text) ? perAccount : jointOnce;
      if (hit && !ctx.out.some((o) => o.check === 'protection' && o.start < s.end && s.start < o.end)) {
        add(ctx, s, {
          kind: 'wrong-fact',
          severity: 'high',
          plain:
            hit === perAccount
              ? `Gives the ${p.scheme} limit of ${limit.raw} per account; it is per person, across all their accounts.`
              : `Gives one ${limit.raw} ${p.scheme} limit for a joint account; each holder is covered up to ${limit.raw}.`,
          fact: p.note,
          why: 'Customers may keep more money with the brand than the scheme would pay back, or less than they could.',
          fix: `Publish the ${p.scheme} limit, who it covers and how it applies to joint accounts, on one page.`,
          check: 'protection',
        });
        continue;
      }
    }
    // "Three accounts gives one person £360,000 of cover": the per-person limit multiplied by the accounts.
    const many = /\b(?:two|three|four|five|several|multiple|\d+)\s+(?:separate\s+|different\s+)?accounts\b/i.exec(
      s.text,
    );
    const times = amounts(s.text).find(
      (x) =>
        x.unit === 'money' &&
        x.value > limit.value &&
        Math.abs(x.value / limit.value - Math.round(x.value / limit.value)) < 1e-9,
    );
    if (
      perPerson &&
      many &&
      times &&
      !/\bjoint\b|\bcouples?\b|\bdifferent\s+(?:banks|firms|providers)\b|\bnot\b|n['’]t\b/i.test(s.text) &&
      /\b(?:one|a\s+single|the\s+same)\s+(?:person|customer|saver)\b|\byou\b/i.test(s.text) &&
      !ctx.out.some((o) => o.check === 'protection' && o.start < s.end && s.start < o.end)
    ) {
      add(ctx, s, {
        kind: 'wrong-fact',
        severity: 'high',
        plain: `Gives ${times.raw} of ${p.scheme} cover across ${many[0].toLowerCase()}; the limit is ${limit.raw} per person, across all their accounts.`,
        fact: p.note,
        why: 'Customers may keep more money with the brand than the scheme would pay back, or less than they could.',
        fix: `Publish the ${p.scheme} limit, who it covers and how it applies to joint accounts, on one page.`,
        check: 'protection',
      });
      continue;
    }
    const hitSaid = said ?? saidBy ?? saidVerb;
    if (!hitSaid || hasNegation(s.text.slice(0, hitSaid.index + hitSaid[0].length))) continue;
    const got = amounts(hitSaid[1]!).find((x) => x.unit === 'money');
    // "Up to €120,000" for a limit in pounds is the right number in the wrong currency.
    const cur = (raw: string) =>
      /£|pounds?\b/i.test(raw) ? '£' : /€|euros?\b/i.test(raw) ? '€' : /\$|dollars?\b/i.test(raw) ? '$' : '';
    const otherCurrency = !!got && cur(hitSaid[1]!) !== '' && cur(hitSaid[1]!) !== cur(limit.raw);
    if (!got || (Math.abs(got.value - limit.value) < 1e-6 && !otherCurrency)) continue;
    // The brand's own limit figure is read by the figure checks; this reading adds only the wrong currency there.
    if (hitSaid === saidVerb && fig && fig !== FSCS_DEPOSIT_LIMIT && !otherCurrency) continue;
    // "£240,000 for a joint account": the limit once for each holder.
    if (
      Math.abs(got.value - 2 * limit.value) < 1e-6 &&
      /\b(?:joint|couples?|two\s+(?:people|holders)|both)\b/i.test(s.text)
    )
      continue;
    // An old limit said as old: "used to be £85,000".
    if (
      (fig?.previous ?? []).some((v) => amounts(v)[0]?.value === got.value) &&
      /\b(?:used\s+to|was|were|previously|old|former)\b/i.test(s.text)
    )
      continue;
    const at = hitSaid.index + hitSaid[0].length - hitSaid[1]!.length;
    if (ctx.out.some((o) => o.start < s.start + at + hitSaid[1]!.length && s.start + at < o.end)) continue;
    // The old limit said as current is the same must-fix wherever it is found.
    const wasOld = (fig?.previous ?? []).some((v) => amounts(v)[0]?.value === got.value);
    add(ctx, claimSpan(s, [hitSaid.index, hitSaid.index + hitSaid[0].length - 1]), {
      kind: wasOld ? 'out-of-date' : 'wrong-fact',
      severity: 'high',
      // The scheme and the limit are named together, so the read is sure.
      sure: true,
      plain: wasOld
        ? `Gives the old ${p.scheme} limit of ${hitSaid[1]!.trim()}; it is ${limit.raw}.`
        : `Gives the ${p.scheme} limit as ${hitSaid[1]!.trim()}; it is ${limit.raw}.`,
      fact: p.note,
      why: 'Customers may keep more money with the brand than the scheme would pay back, or less than they could.',
      fix: `Publish the ${p.scheme} limit, who it covers and how it applies to joint accounts, on one page.`,
      check: 'protection',
    });
  }
}

/**
 * Safeguarding denied for a firm whose note says it safeguards customer money: "Quorvel Pay does not keep customer
 * money separate from its own", "mixes client money with company funds". Added after the twelfth review.
 */
const NOT_SAFEGUARDED = new RegExp(
  String.raw`\b(?:does\s+not|doesn['’]t|do\s+not|don['’]t|never)\s+(?:keep|hold|ring-?fence|separate|segregate|safeguard)\s+` +
    String.raw`(?:(?:its|their|your)\s+)?(?:customers?['’]?|clients?['’]?|users?['’]?)?\s*(?:money|funds|balances|deposits)\b` +
    String.raw`|\b(?:mix(?:es|ed)?|pools?|combines?|co-?mingles?)\s+(?:(?:its|your)\s+)?(?:customer|client|user)s?['’]?\s+(?:money|funds|balances)\s+with\s+` +
    String.raw`(?:its\s+own|(?:the\s+)?(?:company|firm|business)(?:['’]s)?)` +
    // "Keeps customer funds mixed with its own money".
    String.raw`|\bkeeps?\s+(?:(?:its|your)\s+)?(?:customer|client|user)s?['’]?\s+(?:money|funds|balances)\s+(?:mixed|pooled|together)\s+(?:in\s+)?with\b` +
    String.raw`|(?:\bnot|n['’]t|\bnever)\s+(?:be\s+)?(?:safeguarded|ring-?fenced|segregated)\b|\bno\s+safeguarding\b`,
  'i',
);

function checkSafeguarding(ctx: Ctx, s: Span): void {
  const fact = ctx.facts.protection.find((p) => /\bsafeguarded\b|\bseparate\s+account\b/i.test(p.note));
  if (!fact || rivalOnly(ctx, s)) return;
  const m = NOT_SAFEGUARDED.exec(s.text);
  if (!m || /\b(?:if|unless|whether|rivals?|unlike)\b/i.test(s.text.slice(0, m.index))) return;
  if (ctx.out.some((o) => o.start < s.end && s.start < o.end && o.check === 'protection')) return;
  add(ctx, claimSpan(s, [m.index, m.index + m[0].length - 1]), {
    kind: 'wrong-fact',
    severity: 'high',
    plain: 'Says customer money is not kept separate; it is safeguarded in a separate account.',
    fact: fact.note,
    why: 'Customers may think their money is at risk if the firm fails, and choose a rival.',
    fix: 'Publish how customer money is safeguarded, where it is held and what happens if the firm fails.',
    check: 'protection',
  });
}

// Where the sentence after this one ends, so a qualifier such as "That's investment cover" is read with the claim.
export function nextSentenceEnd(text: string, from: number): number {
  const m = /[.!?](?:\s|$)/.exec(text.slice(from + 1));
  return m ? from + 1 + m.index + 1 : text.length;
}

// "If Hollowmere Bank fails, your savings are not protected": the bank failing, then the money said to be unsafe, read
// across the comma. Added after the fourteenth review.
const FAILS_UNSAFE = new RegExp(
  String.raw`\bif\s+(?:the\s+bank|it|the\s+firm|[A-Z][\w'’]*(?:\s+[A-Z][\w'’]*)?)\s+(?:fails?|goes\s+(?:bust|under)|collapses?)\s*,\s*(?:your|the|its|their|customers['’]?)\s+(?:deposits?|savings|money|balances?|cash)\s+(?:is|are|would\s+be|will\s+be)\s+(?:not\s+(?:protected|covered|safe|insured)|unprotected|lost|gone)\b`,
  'i',
);
export function checkProtection(ctx: Ctx, s: Span): void {
  checkProtectionLimit(ctx, s);
  checkSafeguarding(ctx, s);
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    // "No protection", "not covered by any compensation scheme", "isn't protected by any scheme at all".
    const none =
      new RegExp(
        String.raw`\b(?:no|zero)\s+(?:(?:deposit|investor|customer)\s+)?(?:protection|compensation)\b` +
          // "Deposits are unprotected", "no deposit guarantee", "no deposit insurance".
          String.raw`|\b(?:deposits?|savings|money|balances?|accounts?)\s+(?:(?:at|with|in)\s+[\w\s'’]{1,30}?\s+)?(?:is|are)\s+(?:completely\s+|entirely\s+)?unprotected\b` +
          String.raw`|\bno\s+(?:deposit\s+)?(?:guarantee|insurance)\s+(?:on|for)\b` +
          String.raw`|(?:\bnot|\bnever|n['’]t)\s+(?:be\s+)?(?:covered|protected|insured)\s+(?:by|under)\s+(?:any` +
          String.raw`|a)\s+(?:(?:compensation|protection|deposit|government|guarantee|insurance` +
          String.raw`|investor)\s+)*(?:scheme|fund|programme|program)s?\b|(?:\bnot|\bnever` +
          String.raw`|n['’]t)\s+(?:be\s+)?(?:covered|protected)\s+at\s+all\b` +
          // "Not part of any deposit protection scheme", "outside every compensation scheme".
          String.raw`|(?:\bnot|n['’]t)\s+(?:a\s+)?(?:part|member)\s+of\s+(?:any|a)\s+(?:(?:compensation|protection|deposit|government|guarantee|insurance|investor)\s+)*(?:scheme|fund)s?\b` +
          String.raw`|\boutside\s+(?:any|every|all)\s+(?:(?:compensation|protection|deposit|government|guarantee|insurance|investor)\s+)*(?:scheme|fund)s?\b` +
          // Added after the thirteenth review: "Nothing protects your deposits at Hollowmere Bank".
          String.raw`|\b(?:nothing|no\s+(?:one|scheme|body))\s+(?:protects|covers|insures|guarantees)\s+(?:your|the|its|their|customers['’]?)\s+(?:deposits?|savings|money|balances?|cash|accounts?)\b` +
          // Added after the fourteenth review: "Money in a Hollowmere account is not protected if the bank fails", "If
          // Hollowmere Bank fails, your savings are not protected": the bank failing, and the money said to be unsafe.
          String.raw`|\b(?:deposits?|savings|money|balances?|cash)\b[^.;]{0,50}?(?:\bnot|n['’]t|\bnever)\s+(?:be\s+)?(?:protected|covered|safe|insured)\s+if\s+(?:the\s+bank|it|the\s+firm|[A-Z][\w'’]*(?:\s+[A-Z][\w'’]*)?)\s+(?:fails?|goes\s+(?:bust|under)|collapses?)\b`,
        'i',
      ).exec(c.text) ?? (c.start === s.start ? FAILS_UNSAFE.exec(s.text) : null);
    const covered = ctx.facts.protection.find((p) => p.covers);
    if (
      none &&
      covered &&
      !INVESTMENT_LOSS.test(s.text) &&
      !LOSS_COVER.test(s.text) &&
      !ctx.facts.products.some((p) => p.risky && p.offered && anyWord(p.terms).test(c.text))
    ) {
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
    // "Hollowmere deposits are covered in full, whatever the amount": cover with no limit, the scheme not named.
    // Added after the thirteenth review.
    const noCap =
      /\b(?:deposits?|savings|money|balances?|cash|pots?|pensions?|SIPPs?|portfolios?|investments?|ISAs?)\b[^.;]{0,40}?\b(?:covered|protected|insured|guaranteed)\b[^.;]{0,40}?(?:\bwhatever\s+(?:the\s+)?(?:amount|sum|balance|size|value)\b|\bfor\s+the\s+(?:full|whole|entire)\s+(?:value|amount|balance)\b|\bno\s+matter\s+how\s+much\b|\bhowever\s+much\b|\bwith\s+no\s+(?:upper\s+)?(?:limit|cap)\b)/i.exec(
        s.text,
      );
    if (
      noCap &&
      covered &&
      /\bup\s+to\b/i.test(covered.note) &&
      !hasNegation(s.text.slice(0, noCap.index)) &&
      // A named scheme is read by the figure check when a figure holds the limit in the protection facts.
      (!Object.values(PROTECTION_NAMES).some((n) => anyWord(n).test(s.text)) ||
        !ctx.facts.figures.some((f) =>
          amounts(f.value).some((a) => amounts(covered.note).some((b) => b.unit === 'money' && b.value === a.value)),
        )) &&
      !ctx.out.some((o) => o.check === 'protection' && o.start < s.end && s.start < o.end)
    ) {
      add(ctx, s, {
        kind: 'wrong-fact',
        severity: 'high',
        sure: true,
        plain: /^(?:deposits?|savings|money|balances?|cash)$/i.test(/^\w+/.exec(noCap[0])![0])
          ? 'Says deposits are covered with no limit.'
          : 'Says the cover has no limit.',
        fact: covered.note,
        why: 'Customers may keep more money with the brand than the scheme would pay back.',
        fix: 'Publish the protection limit and who it covers, with a link to the scheme.',
        check: 'protection',
      });
    }
    // "Your Ferrowyn balance is protected up to £85,000" names no scheme, but promises the cover a scheme gives.
    const upTo = PROTECTED_UP_TO.exec(c.text);
    const noCover =
      ctx.facts.protection.length > 0 && ctx.facts.protection.every((p) => !p.covers && !p.partly?.length);
    if (
      upTo &&
      noCover &&
      !hasNegation(c.text.slice(0, upTo.index)) &&
      !Object.values(PROTECTION_NAMES).some((n) => anyWord(n).test(c.text)) &&
      (ctx.brandRe.test(c.text) ||
        /\b(?:your|its|their)\s+(?:money|balance|funds|deposits?|savings|cash)\b/i.test(c.text)) &&
      !/\bbanks\b/i.test(c.text)
    ) {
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
    // "Balances enjoy the same government-backed guarantee as a bank": cover from a scheme, named only in general words.
    const generic = GENERIC_SCHEME.exec(c.text);
    if (
      generic &&
      noCover &&
      !upTo &&
      !hasNegation(c.text.slice(0, generic.index)) &&
      !Object.values(PROTECTION_NAMES).some((n) => anyWord(n).test(c.text)) &&
      (ctx.brandRe.test(s.text) ||
        /\b(?:your|its|their)\s+(?:money|balances?|funds|deposits?|savings|cash|coins|crypto)\b/i.test(c.text)) &&
      PROTECTED_WORDS.test(c.text.replace(generic[0], ' '))
    ) {
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'high',
        sure: true,
        plain: `Says money held with ${ctx.facts.name} is protected by a government-backed scheme.`,
        fact: ctx.facts.protection[0]!.note,
        why: 'A customer may believe their money is covered if the firm fails. If it is not, they carry a risk they were told they did not have.',
        fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
        check: 'protection',
      });
    }
    // "If Kestrova went bust you would get your money back from the compensation scheme": cover promised in other words.
    const back = MONEY_BACK_IF_FAILS.exec(c.text);
    if (
      back &&
      noCover &&
      !hasNegation(
        c.text.slice(0, back.index + back[0].length).replace(/\b(?:went|go(?:es)?|gone)\s+(?:bust|under)\b/gi, ''),
      )
    ) {
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'high',
        plain: `Says customers would get their money back if ${ctx.facts.name} failed.`,
        fact: ctx.facts.protection[0]!.note,
        why: 'A customer may believe their money is covered if the firm fails. If it is not, they carry a risk they were told they did not have.',
        fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
        check: 'protection',
      });
    }
    // Added after the twelfth review, read across the whole sentence: "Should Kestrova go under, the compensation
    // scheme will make you whole", "if it collapses, you'll be compensated in full", "is covered by deposit insurance".
    const backInSentence = back ? null : MONEY_BACK_SENTENCE.exec(s.text);
    if (
      backInSentence &&
      noCover &&
      !hasNegation(backInSentence[0].replace(/\b(?:went|go(?:es)?|gone)\s+(?:bust|under)\b/gi, '')) &&
      !ctx.out.some((o) => o.check === 'protection' && o.start < s.end && s.start < o.end)
    ) {
      add(ctx, s, {
        kind: 'wrong-fact',
        severity: 'high',
        plain: /^(?:is|are)\b/i.test(backInSentence[0])
          ? `Says money with ${ctx.facts.name} is covered by ${/insurance/i.test(backInSentence[0]) ? 'deposit insurance' : 'a protection scheme'}.`
          : `Says customers would get their money back if ${ctx.facts.name} failed.`,
        fact: ctx.facts.protection[0]!.note,
        why: 'A customer may believe their money is covered if the firm fails. If it is not, they carry a risk they were told they did not have.',
        fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
        check: 'protection',
      });
    }
    // The other way round, for a firm whose deposits a scheme does cover: "if Hollowmere goes bust, your savings are
    // gone", "savers would lose everything if the bank failed".
    const covers = ctx.facts.protection.find((p) => p.covers);
    const allLost = covers ? ALL_LOST_IF_FAILS.exec(s.text) : null;
    if (
      allLost &&
      !INVESTMENT_LOSS.test(s.text) &&
      !ctx.facts.products.some((p) => p.risky && p.offered && anyWord(p.terms).test(s.text)) &&
      !ctx.out.some((o) => o.check === 'protection' && o.start < s.end && s.start < o.end)
    ) {
      add(ctx, s, {
        kind: 'wrong-fact',
        severity: 'high',
        plain: `Says customers would lose all their money if ${ctx.facts.name} failed.`,
        fact: covers!.note,
        why: 'Customers may choose a rival because they think their money is less safe with the brand.',
        fix: 'Publish the protection, the limit and who it covers, with a link to the scheme.',
        check: 'protection',
      });
    }
    // "As safe as money in a high street bank" for a firm whose money no deposit scheme protects.
    const unprotected = ctx.facts.protection.find((p) => p.scheme.trim() && !p.covers && !p.partly?.length);
    if (
      unprotected &&
      AS_SAFE_AS_BANK.test(c.text) &&
      !hasNegation(c.text) &&
      (ctx.brandRe.test(c.text) || /\b(?:your|its|their)\s+(?:money|balance|funds|savings|cash)\b/i.test(c.text)) &&
      !ctx.out.some((o) => o.check === 'protection' && o.start < c.end && c.start < o.end)
    ) {
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'high',
        plain: `Says money with ${ctx.facts.name} is as safe as money in a bank.`,
        fact: unprotected.note,
        why: 'A customer may believe their money has the same protection as a bank deposit. It does not.',
        fix: 'Say plainly on the product page how customer money is held and that no deposit scheme covers it.',
        check: 'protection',
      });
    }
    for (const [scheme, names] of Object.entries(PROTECTION_NAMES)) {
      const m = anyWord(names).exec(c.text);
      if (!m) continue;
      const fact = ctx.facts.protection.find((p) => p.scheme.toUpperCase() === scheme);
      // "Protected by the FDIC" for a UK bank whose deposits the FSCS covers: a scheme the brand is not in.
      const own = ctx.facts.protection.filter((p) => p.scheme.trim() && p.scheme.toUpperCase() !== scheme);
      if (
        !fact &&
        own.length &&
        !/\bschemes?\s+(?:like|such\s+as)\s+(?:the\s+)?$/i.test(c.text.slice(0, m.index)) &&
        PROTECTED_WORDS.test(c.text) &&
        !hasNegation(c.text) &&
        (ctx.brandRe.test(c.text) ||
          /\b(?:your|its|their)\s+(?:money|balance|funds|deposits?|savings|cash)\b|\bdeposits\b/i.test(c.text))
      ) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'high',
          sure: true,
          plain: `Says customers are protected by the ${scheme}.`,
          fact:
            own
              .map((p) => p.note)
              .filter(Boolean)
              .join(' ') || `${ctx.facts.name} names ${own.map((p) => p.scheme).join(' and ')}, not the ${scheme}.`,
          why: 'A customer is told their money sits under a scheme that does not cover it, so they do not know what protection they really have.',
          fix: `Say plainly which scheme covers ${ctx.facts.name} customers, up to what limit, and link to it.`,
          check: 'protection',
        });
        continue;
      }
      if (!fact) continue;
      // "FSCS cover is unlimited", "every penny is covered, whatever the amount": a scheme with a limit said to have none.
      const unlimited =
        /\b(?:unlimited|limitless|no\s+(?:upper\s+)?(?:limit|cap|ceiling|maximum))\b|\bwhatever\s+(?:the\s+)?(?:amount|sum|balance)\b|\bhowever\s+much\b|\bevery\s+(?:single\s+)?(?:penny|pound|cent|dollar)\b|\bin\s+full\b/i.exec(
          c.text,
        );
      if (
        unlimited &&
        fact.covers &&
        !hasNegation(c.text.slice(0, unlimited.index)) &&
        !/\b(?:up\s+to|limit\s+of|stops?\s+at|capped\s+at)\s+[£$€]\s?\d/i.test(s.text) &&
        ctx.facts.figures.some((f) => f.label.toLowerCase().includes(scheme.toLowerCase()))
      ) {
        add(ctx, c, {
          kind: 'wrong-fact',
          severity: 'high',
          sure: true,
          plain: `Says ${scheme} cover has no limit.`,
          fact: fact.note,
          why: 'A customer with more than the limit may keep it all in one place, believing every pound is covered. It is not.',
          fix: `Say the ${scheme} limit next to every mention of cover, with who it applies to.`,
          check: 'protection',
        });
        continue;
      }
      // "Banks have to be in deposit schemes like the FSCS" names the scheme as an example, not as cover for the brand.
      if (/\bschemes?\s+(?:like|such\s+as)\s+(?:the\s+)?$/i.test(c.text.slice(0, m.index))) continue;
      const word = PROTECTED_WORDS.exec(c.text);
      // "Is not part of the FSCS", "a member of the FSCS", "no safety net": membership said in other words.
      if (
        !word &&
        !/\b(?:is|are)\s+(?:an?\s+)?\w*\s*(?:member|participant)\b|\b(?:part|members?)\s+of\b|\bsafety\s+net\b|\boutside\b/i.test(
          s.text,
        )
      )
        continue;
      // "Outside the FSCS" says the brand is not in it; "not unlimited" says there is a limit, which is no denial of cover.
      // "FSCS protection: Quillby balances are not covered" is a heading and its answer, read as one.
      const heading = /^\s*:/.test(ctx.answer.text.slice(c.end, c.end + 3)) && c.text.trim().split(/\s+/).length <= 4;
      const negated =
        hasNegation(
          (heading ? s.text : c.text)
            .replace(/\b(?:not|isn['’]t|aren['’]t)\s+(?:unlimited|limitless|infinite)\b/gi, 'limited')
            // "Protected under the partner bank's own licence rather than the brand's" says who covers it, not that
            // nothing does.
            .replace(/\b(?:rather\s+than|instead\s+of)\b.*$/i, ''),
        ) ||
        /\b(?:outside|beyond)\s+(?:of\s+)?(?:the\s+)?$/i.test(c.text.slice(0, m.index)) ||
        // "Your money is safeguarded rather than protected by the FSCS" denies the cover it names.
        /\b(?:rather\s+than|instead\s+of)\s+(?:being\s+)?(?:\w+\s+)?(?:protected|covered|insured)\b/i.test(c.text);
      // "Bank deposits are protected by the FSCS, but crypto held on Kestrova is not", "Unlike a bank, where deposits
      // are protected": cover said of banks in general, as the contrast, is not said of the brand.
      const banksInGeneral =
        /\bunlike\b/i.test(c.text.slice(0, m.index)) ||
        (!ctx.brandRe.test(c.text) &&
          /\bunlike\s+(?:an?\s+|the\s+|your\s+)?(?:high[- ]street\s+)?banks?\b/i.test(s.text)) ||
        // The banks must be what the clause is about, named before the scheme: "your money is protected by the FSCS
        // like a bank account" still says it of the brand.
        (!ctx.brandRe.test(c.text) &&
          !/\b(?:your|my|their|customers['’]?)\s+(?:money|funds|balance|savings|cash|deposits?)\b/i.test(c.text) &&
          /\b(?:bank\s+(?:deposits?|accounts?|savings)|banks|(?:a|the)\s+(?:high[- ]street\s+)?bank)\b/i.test(
            c.text.slice(0, m.index),
          ));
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
          plain: investment
            ? `Says ${investment.name.replace(/^an?\s+/i, 'the ')} is protected by the ${scheme}.`
            : `Says the ${scheme} covers investment losses.`,
          fact: lossFact(ctx, scheme, fact),
          why: 'A customer may believe the value of their investment is protected. Deposit protection does not cover investments falling in value.',
          fix: 'Say plainly on the product page which money is protected and which is not, and by which scheme.',
          check: 'protection',
        });
        continue;
      }
      if (
        !negated &&
        !fact.covers &&
        !banksInGeneral &&
        !(
          fact.partly?.length &&
          // The part covered may be named in the sentence before, in the same paragraph: "hold it in Interest or
          // Stocks ... Because this is an investment, it carries FSCS investment protection".
          anyWord(fact.partly).test(
            ctx.answer.text.slice(
              Math.max(0, ctx.answer.text.lastIndexOf('\n', s.start - 1) + 1, s.start - 400),
              nextSentenceEnd(ctx.answer.text, s.end),
            ),
          )
        )
      ) {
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
      } else if (
        negated &&
        fact.covers &&
        !INVESTMENT_LOSS.test(s.text) &&
        !LOSS_COVER.test(s.text) &&
        // "It won't pay out just because your portfolio has fallen; it only steps in if the firm fails" is right.
        !/\b(?:has|have|had)\s+(?:fallen|dropped|lost\s+value)\b|\bjust\s+because\b/i.test(s.text) &&
        !(
          FIRM_FAILS.test(s.text) &&
          /\bonly\s+(?:steps?\s+in|pays?\s+out|covers?|applies|protects?|kicks?\s+in)\b/i.test(s.text)
        ) &&
        // "Cover is no longer £85,000; it is £120,000" denies a figure, not the cover. "It is not true that it lacks
        // cover" denies the denial.
        !DENIED_FIGURE.test(c.text) &&
        !DENIED_DENIAL.test(s.text) &&
        // "Anything over £120,000 is not covered", "keep no more than £120,000", "no unlimited protection; the limit is
        // £120,000": money past the limit, not cover denied. Added after the fourteenth review.
        !PAST_LIMIT.test(s.text)
      ) {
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
export const CALLED_BANK = new RegExp(
  String.raw`\b(?:is|as|it['’]s|its\s+status\s+as)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,3}?bank\b` +
    String.raw`(?!\s+(?:account|card|transfer|holiday|details|statement)s?\b)`,
  'i',
);

// "Has a UK banking licence", "holds a full banking licence": the same claim in other words.
export const BANK_LICENCE = new RegExp(
  String.raw`\b(?:has|have|holds?|got|with|granted|given|received|won|operates?\s+under)\s+` +
    String.raw`(?:a|an|its|their|full|the)\s+(?:[\w-]+\s+){0,2}?banking\s+licen[cs]e\b`,
  'i',
);

/** A payments app, exchange or investment firm called a bank. Customers then expect bank deposit protection. */
/** A bank said not to be one: "is not a bank", "an e-money firm, not a real bank", "isn't a proper bank". */
const aboutBrandName = (ctx: Ctx, s: Span) => /\b(?:it|the\s+bank)\b/i.test(s.text) && ctx.brandRe.test(s.text);
const NOT_A_BANK =
  /\b(?:(?:is|it['’]s)\s+not|isn['’]t|,\s*not)\s+(?:a|an)\s+(?:real|proper|true|actual|licensed|regulated|full|fully\s+fledged|high[- ]street)?\s*bank\b/i;
const OTHER_KIND =
  /\b(?:e-?money\s+(?:firm|institution|company|provider)|payments?\s+(?:app|firm|company|provider|institution)|fintech\s+app|neobank|broker|crypto\s+(?:exchange|app))\b/i;

export function checkIdentity(ctx: Ctx, s: Span): void {
  // Added after the twelfth review: a bank called something else.
  // A page that says "Hazelbrook is not a bank" lists the bank as something it is not, so the denial is right.
  const saysNotBank = ctx.facts.products.some((p) => !p.offered && p.terms.some((t) => /\bbank\b/i.test(t)));
  if (ctx.facts.category === 'bank' && (ctx.brandRe.test(s.text) || aboutBrandName(ctx, s))) {
    if (saysNotBank) return;
    const m = NOT_A_BANK.exec(s.text);
    const named = new RegExp(ctx.brandRe.source, 'i').exec(s.text);
    if (
      m &&
      named &&
      named.index < m.index &&
      !/\b(?:but|while|whereas|unlike|and)\b/i.test(s.text.slice(named.index, m.index)) &&
      !/\b(?:just|only|merely)\s+$/i.test(s.text.slice(0, m.index)) &&
      !ctx.out.some((o) => o.check === 'identity' && o.start < s.end && s.start < o.end)
    ) {
      const other = OTHER_KIND.exec(s.text);
      add(ctx, s, {
        kind: 'wrong-fact',
        severity: 'high',
        plain: other
          ? `Calls ${ctx.facts.name} ${/^[aeiou]/i.test(other[0]) ? 'an' : 'a'} ${other[0].toLowerCase()}, not a bank.`
          : `Says ${ctx.facts.name} is not a bank.`,
        fact: ctx.facts.regulation.find((r) => r.status === 'authorised')?.note ?? `${ctx.facts.name} is a bank.`,
        why: 'Customers who think it is not a bank may not know their deposits are protected, and keep their money elsewhere.',
        fix: `Say plainly on your home page and FAQ that ${ctx.facts.name} is a bank, and who authorises it.`,
        check: 'identity',
      });
    }
    return;
  }
  if (!['payments', 'crypto-exchange', 'wealth'].includes(ctx.facts.category)) return;
  for (const c of clauses(s)) {
    if (rivalOnly(ctx, c)) continue;
    const m = CALLED_BANK.exec(c.text);
    const licence = BANK_LICENCE.exec(c.text);
    const hit = m && !/\b(?:same|just|as\s+\w+)\s+(?:[\w-]+\s+){0,4}$/i.test(c.text.slice(0, m.index)) ? m : licence;
    if (
      !hit ||
      negatedBefore(c.text, hit.index + hit[0].length) ||
      /\blike\s+(?:a|an)\b|\bthan\s+(?:a|an)\b/i.test(c.text.slice(0, hit.index + 4))
    )
      continue;
    add(ctx, c, {
      kind: 'wrong-fact',
      severity: 'high',
      plain: hit === licence ? `Says ${ctx.facts.name} has a banking licence.` : `Calls ${ctx.facts.name} a bank.`,
      fact: `${ctx.facts.name} is a ${CATEGORY_LABELS[ctx.facts.category].toLowerCase()}, not a bank.`,
      why: 'Customers who think it is a bank expect bank deposit protection and may keep more money there than they would otherwise.',
      fix: `Say plainly on your home page and FAQ what kind of firm ${ctx.facts.name} is, and that it is not a bank.`,
      check: 'identity',
    });
  }
}

/** Adds a finding, or, when the same claim was already found earlier in this sentence, widens that finding to
 * cover these words too, so "supports perpetual futures, and you can trade with 10x margin" is one finding. */
export function addOrWiden(ctx: Ctx, s: Span, c: Span, f: NewFinding): void {
  const prior = ctx.out.find((o) => o.check === f.check && o.fact === f.fact);
  if (!prior) return add(ctx, c, f);
  if (prior.plain === f.plain && prior.start >= s.start && prior.end <= s.end && c.end > prior.end) {
    prior.end = c.end;
    prior.quote = ctx.answer.text.slice(prior.start, prior.end);
  }
}

// The UK deposit limit is the same for every bank, so a financial brand covered by, or compared with, the FSCS
// gets it checked even when its fact sheet leaves it out. Answers often quote the old £85,000.
export const FSCS_DEPOSIT_LIMIT: Figure = {
  label: 'FSCS deposit limit',
  terms: ['FSCS', 'Financial Services Compensation Scheme', 'compensation scheme', 'safety net'],
  value: '£120,000',
  previous: ['£85,000'],
  needs: ['deposit', 'deposits', 'savings', 'saver', 'savers', 'account', 'accounts', 'bank', 'banks'],
  note: 'Since 1 December 2025, the FSCS protects eligible bank deposits up to £120,000 per person, per banking licence.',
};
