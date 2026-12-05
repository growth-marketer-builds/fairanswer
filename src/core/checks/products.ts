import { teamSizes } from './figure-reading.js';
import type { Product } from '../types.js';
import { RISK_WORDS } from '../rules.js';
import { namedPlaces, placesIn, productRe } from '../variants.js';
import { NO_CELL, anyWord, cellValue, clauses, escapeRe, hasNegation, negatedBefore, type Span } from '../text.js';
import { type Ctx, FINANCIAL_KINDS, OFFER_WORDS, add, claimSpan, rivalOnly, sub, aboutBrand } from './context.js';
import { PAID_ONLY, UNLESS_PAID, addOrWiden } from './status.js';

/** "Dropped its free plan", "scrapped the SIPP": the product said to be gone, with no "not" in sight. */
const DROPPED = new RegExp(
  String.raw`\b(?:dropped|scrapped|discontinued|axed|retired|withdrew|withdrawn|pulled|got\s+rid\s+of` +
    String.raw`|killed\s+off|shut\s+down|stopped\s+offering|phased\s+out)\s+(?:(?:its|their|the|a|an` +
    String.raw`|our)\s+)?(?:[\w-]+\s+){0,2}$`,
  'i',
);

/** Verbs after a "not" that say something about a product other than whether it is offered. */
const OTHER_VERB = new RegExp(
  String.raw`^\s+(?:(?:even|always|automatically|ever)\s+)?(?:charge[sd]?|limit(?:s|ed)?|cap(?:s|ped)?` +
    String.raw`|hide[sd]?|delay(?:s|ed)?|guarantee[sd]?|restrict(?:s|ed)?|require[sd]?|expire[sd]?|pay` +
    String.raw`|lose|apply|need|ask|block|throttle|close|lock|tax|penali[sz]e[sd]?|drop(?:s|ped)?` +
    String.raw`|remove[sd]?|discontinue[sd]?|scrap(?:s|ped)?|end(?:s|ed)?|withdraw(?:n|s)?|cut|axe[sd]?` +
    String.raw`|kill(?:s|ed)?|stop(?:s|ped)?\s+offering|change[sd]?|raise[sd]?` +
    // "You do not have to upgrade to use Gantt charts": the "not" is on the upgrade. Added after the thirteenth review.
    String.raw`|have\s+to\s+(?:upgrade|pay|subscribe|buy)|need\s+to\s+(?:upgrade|pay|subscribe|buy))\b`,
  'i',
);

// Where data is kept: "all data is stored in the US", "hosts everything in America", "data centres".
export const DATA_WHERE = new RegExp(
  String.raw`\b(?:data|files|information|content|everything)\b[^.;]{0,40}?\b` +
    String.raw`(?:stored|hosted|kept|held|housed|lives?|resides?|located|processed)\b` +
    String.raw`|\b(?:hosts?|stores?|keeps?|holds?)\s+(?:all\s+)?(?:(?:customer|your|its|their)\s+)?` +
    String.raw`(?:data|files|information|content|everything)\b` +
    String.raw`|\bdata\s+(?:centres?|centers?|residency|location|hosting)\b`,
  'i',
);
// "Only in the US", "solely on American servers": one place and no other.
export const ONLY_THERE = /\b(?:only|solely|exclusively)\b/i;
// "No option to keep it elsewhere", "you cannot choose where your data lives".
export const NO_CHOICE = new RegExp(
  String.raw`\b(?:no|without\s+(?:an?|any))\s+(?:option|choice|way)\s+to\s+` +
    String.raw`(?:keep|store|host|move|hold|choose|pick)\b` +
    String.raw`|\b(?:no|without\s+(?:an?|any))\s+(?:[\w-]+\s+){0,2}` +
    String.raw`(?:option|choice|alternative|region|hosting)\b` +
    String.raw`|\b(?:can['’]?t|cannot|unable\s+to)\s+(?:choose|pick|select|change)\s+where\b` +
    // "Cannot keep data in Europe", "won't let you store files in the EU".
    String.raw`|\b(?:can['’]?t|cannot|unable\s+to|(?:does|do|will)(?:\s+not|n['’]t)(?:\s+let\s+you)?|won['’]t(?:\s+let\s+you)?)\s+` +
    String.raw`(?:keep|store|host|hold|put|move)\s+(?:your\s+|any\s+|customer\s+|its\s+)?(?:data|files|information|it|them)\s+(?:in|on)\b`,
  'i',
);

// "A pension provider", "a mortgage lender": the product said through the kind of firm that provides it.
export const PROVIDER_AFTER =
  /^[\s-]+(?:providers?|provision|compan(?:y|ies)|firms?|platforms?|lenders?|brokers?|specialists?|business(?:es)?|houses?)\b/i;
export const IS_A_BEFORE = /\b(?:is|are|isn['’]t|aren['’]t|as)\s+(?:not\s+|never\s+)?(?:a|an)\s+(?:[\w-]+\s+){0,2}$/i;

/** "All data is stored in the US only" denies a hosting choice in another place that the brand does offer. */
export function checkDataPlace(ctx: Ctx, s: Span, c: Span): void {
  if (!DATA_WHERE.test(c.text) && !(NO_CHOICE.test(c.text) && DATA_WHERE.test(s.text))) return;
  const named = placesIn(c.text);
  // "Data can be stored in Australia" when the brand does not offer data residency there.
  for (const p of ctx.facts.products) {
    if (p.offered || !/\b(?:data|residency|hosting|hosted|stored|region|servers?)\b/i.test(p.name)) continue;
    const own = placesIn(p.name);
    const place = own.length ? namedPlaces(c.text).find((x) => own.includes(x.index)) : undefined;
    if (
      !place ||
      negatedBefore(c.text, place.at) ||
      (ONLY_THERE.test(c.text.slice(0, place.at)) && hasNegation(c.text))
    )
      continue;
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
    // "With no European option" names Europe only to deny it.
    const said = namedPlaces(c.text)
      .filter((x) => !negatedBefore(c.text, x.at))
      .flatMap((x) => [x.index, ...(x.partOf !== undefined ? [x.partOf] : [])]);
    if (!own.length) continue;
    // "Cannot keep your data in the EU" denies the very place the brand offers.
    const deniedOwn =
      NO_CHOICE.test(c.text) &&
      namedPlaces(c.text).some(
        (x) => negatedBefore(c.text, x.at) && (own.includes(x.index) || own.includes(x.partOf ?? -1)),
      );
    if (!deniedOwn) {
      if (said.some((x) => own.includes(x))) continue;
      const only =
        named.length > 0 && ONLY_THERE.test(c.text) && !hasNegation(c.text.slice(0, ONLY_THERE.exec(c.text)!.index));
      if (!only && !NO_CHOICE.test(c.text)) continue;
      // "There is no option to keep it elsewhere" only denies the choice after a sentence that names one place.
      if (!only && !placesIn(s.text).some((x) => !own.includes(x))) continue;
    }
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
export const CONDITION = new RegExp(
  String.raw`\b(?:minimum\s+(?:term|contract|commitment|spend|period|balance)|contracts?|lock-?ins?` +
    String.raw`|commitments?|cancellation\s+fees?|notice\s+period)$`,
  'i',
);

// A certification, licence or security standard. Saying the brand lacks one it holds loses deals with buyers who need it.
export const CREDENTIAL = new RegExp(
  String.raw`\b(?:soc\s*(?:1|2|3|i{1,3})|iso\s*\d{4,5}|pci(?:\s*dss)?|hipaa|fedramp|cyber\s+essentials|gdpr` +
    String.raw`|certif\w*|accredit\w*|licen[cs]e[sd]?|security\s+standards?)\b`,
  'i',
);

// A product word said as a verb with its object or helper, as the variants write it: "stake your", "can stake".
export const VERB_OFFER = new RegExp(
  String.raw`^(?:(?:to|can|you|users|customers|and|or)\s+([a-z]+)` +
    String.raw`|([a-z]+)\s+(?:your|their|my|it|them|crypto|coins?|tokens?|money|funds?|cash|savings|assets?))$`,
  'i',
);

// A row for what the firm is not, such as "a bank" or "a CPA firm", from "Elmsworth is not a bank".
export const ENTITY =
  /\b(?:bank|firm|broker(?:age)?|lender|adviser|advisor|building\s+society|credit\s+union|insurer|charity)s?$/i;
// "is a", "it's a fully fledged high-street", "as a": words that say what something is, just before the noun.
export const IS_A = /\b(?:is|are|it['’]s|as|be|being)\s+(?:a|an|the)\s+(?:[\w-]+\s+){0,3}?$/i;

// A product the brand offers only in some places, as its note says: "Staking is only available to UK customers".
export const ONLY_IN = /\bonly\s+(?:available|offered|open|possible)\s+(?:to|in|for|from)\s+([^.;]+)/i;
// A row that says who the product is or is not for: "suitable for people with severe nut allergies".
export const SUITABILITY = /^(?:suitable|safe)\s+for\s+/i;
// An answer saying the product suits a group: "safe for people with nut allergies", "a good choice if you have coeliac disease".
export const SUITS = new RegExp(
  String.raw`\b(safe|suitable|fine|okay|ok|good|great|ideal|recommended` +
    String.raw`|a\s+(?:good|safe|great)\s+(?:choice|option|fit|pick))\s+(?:for|if\s+you\s+have|with)\b`,
  'gi',
);
export const GROUP_STOP = new RegExp(
  String.raw`^(?:people|person|anyone|anybody|those|someone|customers|users|with|who|have|has|having|severe` +
    String.raw`|serious|mild|any|a|an|the|of|and|or|suffer|suffering|from)$`,
  'i',
);

/** "Safe for people with severe nut allergies" when the facts say the product is not suitable for them, or the reverse. */
export function checkSuitability(ctx: Ctx, s: Span): void {
  for (const p of ctx.facts.products) {
    if (!SUITABILITY.test(p.name)) continue;
    const group = p.name.replace(SUITABILITY, '').trim();
    const keys = group
      .toLowerCase()
      .split(/[^a-z-]+/)
      .filter((w) => w.length >= 3 && !GROUP_STOP.test(w))
      .map((w) => w.replace(/(?:ies|es|s|y)$/, ''));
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
          plain: negated
            ? `Says ${ctx.facts.name} is not ${claim[1]!.toLowerCase()} for ${group}.`
            : `Says ${ctx.facts.name} is ${claim[1]!.toLowerCase()} for ${group}.`,
          fact: p.note,
          why: negated
            ? 'Customers the product suits are told it is not for them, and go elsewhere.'
            : 'A customer may rely on it and be harmed. If it is wrong, the brand is blamed.',
          fix: 'Publish who your product is and is not suitable for, in plain words, on the product page.',
          check: 'suitability',
        });
        break;
      }
    }
  }
}

// "Pre-ground bags available on request": words in a row's own note that say the brand does offer it in some form.
export const OFFERED_SOMEHOW = new RegExp(
  String.raw`\b(?:available|offered|on\s+request|by\s+request` +
    String.raw`|can\s+be\s+(?:ordered|requested|added|bought|arranged)` +
    String.raw`|you\s+can\s+(?:order|ask\s+for|request|add|buy)` +
    String.raw`|we\s+(?:do\s+|also\s+)?(?:offer|sell|make|provide|do)|comes?\s+as|in\s+some\s+(?:form|cases))\b`,
  'i',
);
export const CONTENT_STOP = new RegExp(
  String.raw`^(?:the|and|for|with|your|their|its|our|a|an|of|on|in|to|no|not|any|all|plan|plans|option` +
    String.raw`|options|version|product|service|services)$`,
  'i',
);
export const productWords = (name: string) =>
  name
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .filter((w) => w.length >= 3 && !CONTENT_STOP.test(w));

/** A row marked not offered whose own note says the brand does offer it in some form: "pre-ground bags available". */
export function offeredSomehow(p: Product): boolean {
  const keys = productWords(p.name);
  return p.note
    .split(/[.;:!?]|,\s*(?=but\b|though\b)|\bbut\b/i)
    .some(
      (part) =>
        OFFERED_SOMEHOW.test(part) &&
        !hasNegation(part) &&
        keys.some((k) => part.toLowerCase().includes(k.replace(/s$/, ''))),
    );
}
// First words that name no particular kind of thing, so two rows that share one are not the same product.
export const PLAIN_FIRST = new RegExp(
  String.raw`^(?:mobile|online|free|paid|premium|business|personal|digital|desktop|instant|international` +
    String.raw`|standard|basic|annual|monthly|custom|extra|same|next|full|new|live|local|small|large|daily` +
    String.raw`|weekly|home|web|team|group)$`,
  'i',
);

/** An offered row that may be the same thing in another form: "pre-ground bags" beside "pre-ground coffee: no". */
export function offeredSibling(ctx: Ctx, p: Product): Product | undefined {
  const first = productWords(p.name)[0];
  if (!first || PLAIN_FIRST.test(first) || (!first.includes('-') && first.length < 5)) return undefined;
  return ctx.facts.products.find((q) => q !== p && q.offered && productWords(q.name)[0] === first);
}

/** A free plan denied in other words: "every plan is paid", "no way to use it without paying", "nothing is free". */
const NO_FREE =
  /\b(?:every|all|each)\s+(?:of\s+)?(?:(?:the|its|their)\s+)?(?:[\w'’-]+\s+)?plans?\s+(?:is|are)\s+paid\b|\bno\s+way\s+to\s+use\b[^.;]{0,40}\bwithout\s+paying\b|\b(?:there\s+is|there['’]s)\s+nothing\s+free\b|\bcan(?:not|['’]t)\s+(?:be\s+)?use[d]?\b[^.;]{0,30}\bfor\s+free\b|\b(?:there\s+(?:is|isn['’]t|is\s+not)|there['’]s|has|offers?|with|without)\s+(?:no\s+|not\s+a\s+|a\s+)?free\s+(?:plan|tier|version|option|edition|account)\b(?<=(?:isn['’]t|is\s+not|no|without)\s+(?:a\s+)?free\s+\w+)|\bpaid[- ]only\s+(?:product|tool|service|app|platform|software)\b|\bevery\s+(?:account|seat|user)\s+(?:is|must\s+be)\s+(?:a\s+)?paid\b|\bcharges?\s+(?:you\s+)?(?:from|for)\s+(?:the\s+)?(?:very\s+)?first\s+(?:user|seat|person|member)\b/i;
// "No free plan for teams over five" is about a bigger team, which the free plan does not cover.
const PAST_THE_LIMIT =
  /\b(?:over|more\s+than|beyond|above|past|bigger\s+than|larger\s+than|after)\s+(?:\w+\s+)?(?:\d|one|two|three|four|five|six|seven|eight|nine|ten)\b/i;

/** A product denied after it is named: "Gantt charts are not available in Tallowpine", "aren't part of it". */
const DENIED_AFTER =
  /^\s*(?:[\w-]+\s+)?(?:(?:has|have|must|needs?)\s+to\s+be\s+(?:done|made|placed|handled|arranged)\s+(?:through|on|via|with|at|by|using)\s+(?:another|a\s+different|a\s+separate|a\s+third[- ]party|an\s+outside|other|some\s+other)\b|(?:(?:is|are)\s+(?:not|never)|isn['’]t|aren['’]t)\s+(?:(?:yet|currently|actually)\s+)?(?:available|offered|included|supported|on\s+offer|an\s+option|part\s+of|provided|possible|something\s+(?:[\w'’]+\s+){0,2}(?:supports?|offers?|provides?|has|does|includes?))\b)/i;
/** How a certificate is held: "has completed", "hasn't passed", "never obtained". */
const CREDENTIAL_VERB =
  /\b(?:has|have|had|hasn['’]t|haven['’]t|has\s+not|have\s+not|never|not\s+yet)\s+(?:yet\s+|ever\s+)?(?:completed|passed|achieved|obtained|got|gotten|earned|received|done|had|undergone|carried\s+out|been\s+through|been\s+(?:granted|issued|awarded))\s+(?:an?\s+|its\s+|the\s+|any\s+)?(?:[\w-]+\s+)?$/i;

/** A certificate denied without a verb of holding: "holds no SOC 2 report", "has yet to complete a SOC 2 audit". */
const CREDENTIAL_NONE =
  /\b(?:holds?|has|have|with)\s+no\s+$|\b(?:has|have|is|are)\s+(?:still\s+)?yet\s+to\s+(?:complete|pass|achieve|obtain|get|earn|receive|finish)\s+(?:an?\s+|its\s+|the\s+|any\s+)?(?:[\w-]+\s+)?$/i;
/** "Isn't ISO 27001 certified", "not SOC 2 audited": a certificate said as an adjective. */
const CREDENTIAL_ADJ_AFTER = /^\s*(?:Type\s+(?:I{1,2}|1|2)\s+)?(?:compl\w*|certified|accredited|audited|attested)\b/i;
/** A certificate not held yet: "working towards SOC 2", "SOC 2 in progress", "no report yet". Added after the fourteenth review. */
const CREDENTIAL_PENDING_BEFORE =
  /\b(?:still\s+)?(?:working|heading|moving|on\s+track)\s+(?:towards?|to)\s+(?:an?\s+|its\s+|the\s+)?(?:[\w-]+\s+)?$/i;
const CREDENTIAL_PENDING_AFTER =
  /^\s*(?:Type\s+(?:I{1,2}|1|2)\s+)?(?:(?:audit|report|certification|attestation)\s+)?(?:(?:is|are)\s+)?(?:still\s+)?(?:in\s+progress|pending|underway|under\s+way|on\s+the\s+way|coming\s+soon|not\s+(?:yet\s+)?(?:done|finished|complete|completed|issued))\b/i;

export function checkProducts(ctx: Ctx, s: Span): void {
  // "Every plan is paid", "there's no way to use it without paying": a free plan denied without naming it.
  const free = ctx.facts.products.find(
    (p) => p.offered && p.terms.some((t) => /^free\s+(?:plan|tier|version)$/i.test(t)),
  );
  const noFree =
    free && (ctx.brandRe.test(s.text) || aboutBrand(ctx, s)) && !PAST_THE_LIMIT.test(s.text)
      ? NO_FREE.exec(s.text)
      : null;
  if (free && noFree && !ctx.out.some((o) => o.check === 'product' && o.start < s.end && s.start < o.end)) {
    addOrWiden(ctx, s, sub(s, noFree.index, noFree.index + noFree[0].length), {
      kind: 'wrong-fact',
      severity: free.severity ?? 'medium',
      plain: `Says ${ctx.facts.name} does not offer ${free.name}.`,
      fact: free.note,
      why: 'Buyers who want it go to a rival instead.',
      fix: `Publish a clear page about ${free.name} that assistants can cite.`,
      check: 'product',
    });
  }
  for (const c of clauses(s)) {
    if (!rivalOnly(ctx, c)) checkDataPlace(ctx, s, c);
    if (rivalOnly(ctx, c)) continue;
    // A risk warning such as "you can lose money" is not a claim about what the brand offers.
    if (RISK_WORDS.test(c.text) && !ctx.brandRe.test(c.text)) continue;
    // "interest on your Tallowpine balance" is "interest on your balance": the brand's name after "your" or "the" is
    // blanked out, keeping every position, so the product's words are found around it.
    const blanked = c.text.replace(
      new RegExp(`(\\b(?:your|the|their|my|its|a|an)\\s+)(?:${ctx.brandRe.source})(?:['’]s)?(?=\\s)`, 'gi'),
      (all: string, det: string) => det + ' '.repeat(all.length - det.length),
    );
    for (const p of ctx.facts.products) {
      // "Suitable for people with nut allergies" says who the product is for, and is read by the suitability check.
      if (SUITABILITY.test(p.name)) continue;
      // A rule about one product, such as no withdrawals from a fixed bond, is read only where that product is named.
      if (p.scope?.length && !anyWord(p.scope).test(c.text)) continue;
      const m = productRe(p.terms).exec(c.text) ?? (blanked !== c.text ? productRe(p.terms).exec(blanked) : null);
      if (!m) continue;
      // "Tallowpine's on-prem option" says the brand has it, as much as "Tallowpine has an on-prem option".
      const possessive = new RegExp(`(?:${ctx.brandRe.source})['’]s\\s+(?:[\\w-]+\\s+){0,2}$`, 'i').test(
        c.text.slice(0, m.index),
      );
      // "Stake your coins" or "lends your cash" says the brand offers it by the verb alone.
      // Only for a product named by an "-ing" word, such as staking, and only when the verb is that word's own.
      const stems = p.terms
        .flatMap((t) => /([a-z]{3,})ing$/.exec(t)?.[1] ?? [])
        .map((x) => x.replace(/([^aeiou])\1$/, '$1'));
      const verb = VERB_OFFER.exec(m[0]);
      const verbOffer = verb && stems.some((x) => (verb[1] ?? verb[2] ?? '').toLowerCase().startsWith(x)) ? m : null;
      // A product said to be what the brand is, as "it's a fully fledged high-street bank", is checked by what it is.
      if (ENTITY.test(p.name)) {
        if (p.offered) continue;
        const isA = IS_A.exec(c.text.slice(0, m.index));
        const bankThing =
          /\bbanks?$/i.test(p.name) &&
          /^\s+(?:account|card|transfer|holiday|details|statement|branch)s?\b/i.test(
            c.text.slice(m.index + m[0].length),
          );
        if (
          !isA ||
          bankThing ||
          negatedBefore(c.text, m.index) ||
          /\b(?:like|than)\s+(?:a|an)\s+$/i.test(c.text.slice(0, m.index))
        )
          continue;
        // A payments firm, exchange or investment firm called a bank is already found by the identity check.
        if (/\bbanks?$/i.test(p.name) && ['payments', 'crypto-exchange', 'wealth'].includes(ctx.facts.category))
          continue;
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
      const listed = !OFFER_WORDS.test(c.text.slice(0, m.index)) && listOffer(ctx, s, c, m.index);
      // The offer word that governs this product is the last one before it: in "arranges mortgages and you can open
      // an ISA", the ISA is governed by "you can".
      const offerBefore = [...c.text.slice(0, m.index).matchAll(new RegExp(OFFER_WORDS.source, 'gi'))].pop();
      // "Tallowpine dropped its free plan" needs no offer word: the verb says the brand had it and took it away.
      const dropped = DROPPED.exec(c.text.slice(0, m.index));
      const offer =
        (dropped ? (Object.assign(dropped, { input: c.text }) as unknown as RegExpExecArray) : null) ??
        (offerBefore ? (Object.assign(offerBefore, { input: c.text }) as unknown as RegExpExecArray) : null) ??
        OFFER_WORDS.exec(c.text) ??
        verbOffer ??
        (possessive ? /./.exec(c.text) : null) ??
        // "Is not a pension provider", "is a mortgage lender": what the firm is, said by the product it provides.
        (PROVIDER_AFTER.test(c.text.slice(m.index + m[0].length)) && IS_A_BEFORE.test(c.text.slice(0, m.index))
          ? /./.exec(c.text)
          : null) ??
        // "Doesn't do pensions".
        (/\b(?:does|do|did)(?:\s+not|n['’]t)\s+(?:even\s+)?do\s+(?:[\w-]+\s+){0,2}$/i.test(c.text.slice(0, m.index))
          ? /./.exec(c.text)
          : null) ??
        // "Doesn't actually manage portfolios": a product named by its own verb, denied right before it. Added after the
        // fourteenth review.
        (/^(?:manages?|runs?|offers?|provides?|handles?|sells?|lends?|issues?|pays?|hosts?|stores?|supports?)\b/i.test(
          m[0],
        ) &&
        /\b(?:doesn['’]t|does\s+not|don['’]t|do\s+not|never|no\s+longer)\s+(?:actually\s+|really\s+|even\s+|currently\s+)?$/i.test(
          c.text.slice(0, m.index),
        )
          ? /./.exec(c.text)
          : null) ??
        // "Only sells individual plans, with no family plan": "with no" after the brand's offer denies the product.
        (/^\W*(?:but\s+|and\s+)?with\s+no\s+(?:[\w-]+\s+){0,2}$/i.test(c.text.slice(0, m.index)) &&
        OFFER_WORDS.test(priorOf(s, c))
          ? /./.exec(c.text)
          : null) ??
        // "Gantt charts aren't part of Tallowpine": the denial comes after the product.
        (DENIED_AFTER.test(c.text.slice(m.index + m[0].length)) ? /./.exec(c.text) : null) ??
        // "Hasn't completed a SOC 2 audit": a certificate is held, passed or completed.
        (CREDENTIAL.test(`${p.name} ${p.terms.join(' ')}`) &&
        (CREDENTIAL_VERB.test(c.text.slice(0, m.index)) ||
          CREDENTIAL_NONE.test(c.text.slice(0, m.index)) ||
          CREDENTIAL_PENDING_BEFORE.test(c.text.slice(0, m.index)) ||
          CREDENTIAL_PENDING_AFTER.test(c.text.slice(m.index + m[0].length)) ||
          CREDENTIAL_ADJ_AFTER.test(c.text.slice(m.index + m[0].length)))
          ? /./.exec(c.text)
          : null) ??
        (ctx.listIntro && OFFER_WORDS.test(ctx.listIntro)
          ? OFFER_WORDS.exec(ctx.listIntro) && /./.exec(c.text)
          : null) ??
        // "Offers spot trading, recurring buys and futures": the later items of a list share the first item's offer word.
        (listed ? /./.exec(c.text) : null);
      // "There is no landline, TV or mobile product": the items after the first comma share its "no".
      const priorPart = priorOf(s, c);
      const listNo =
        !OFFER_WORDS.test(c.text.slice(0, m.index)) &&
        /,\s*$/.test(priorPart) &&
        /\b(?:no|not|never|nor|neither|none|without|doesn['’]t|don['’]t|isn['’]t|aren['’]t)\s+(?:\w+\s+){0,4}[\w-]+,\s*$/i.test(
          priorPart.split(/,(?=[^,]*,\s*$)/).pop() ?? priorPart,
        );
      const negated =
        listNo ||
        DENIED_AFTER.test(c.text.slice(m.index + m[0].length)) ||
        (CREDENTIAL.test(`${p.name} ${p.terms.join(' ')}`) &&
          (/n['’]t|\bnot\b|\bnever\b/i.test(CREDENTIAL_VERB.exec(c.text.slice(0, m.index))?.[0] ?? '') ||
            CREDENTIAL_NONE.test(c.text.slice(0, m.index)) ||
            CREDENTIAL_PENDING_BEFORE.test(c.text.slice(0, m.index)) ||
            CREDENTIAL_PENDING_AFTER.test(c.text.slice(m.index + m[0].length)))) ||
        negatedBefore(c.text, m.index) ||
        DROPPED.test(c.text.slice(0, m.index)) ||
        (offer ? negatedBefore(c.text, offer.index + offer[0].length) && hasNegation(c.text.slice(0, m.index)) : false);
      // "Does not charge a fee to open a cash ISA", "does not cap transfers", "has not dropped its free plan": the "not"
      // governs another verb, so the product is not denied. Only an offering verb ("offer", "have", "do") denies it.
      if (negated) {
        const before = c.text.slice(0, m.index);
        const neg = [...before.matchAll(/\b(?:not|never|no\s+longer)\b|n['’]t\b/gi)].pop();
        if (neg && OTHER_VERB.test(before.slice(neg.index! + neg[0].length))) continue;
      }
      // "The FSCS does not cover a fall in the value of the ISA": a scheme said not to cover the product, which is about
      // the scheme, not a denial that the brand offers it.
      if (
        negated &&
        /\b(?:FSCS|FDIC|compensation\s+scheme|deposit\s+(?:protection|guarantee|insurance)|protection|the\s+scheme)\b[^.;]*?\b(?:not|never|n['’]t)\b[^.;]*?\bcover/i.test(
          c.text.slice(0, m.index),
        )
      )
        continue;
      // "The current account doesn't automatically earn interest" says it is not automatic, not that it is missing.
      if (negated && /\b(?:automatically|by\s+default|on\s+its\s+own)\b/i.test(c.text)) continue;
      // "No free plan for teams over five" is about a team past the free plan's limit, not a denial of the free plan.
      if (negated && p.terms.some((x) => /^free\s+(?:plan|tier|version)$/i.test(x)) && PAST_THE_LIMIT.test(c.text))
        continue;
      // "No platform fee on the Stocks and Shares ISA" denies a fee on the product, not the product itself.
      if (
        negated &&
        new RegExp(
          String.raw`\b(?:no|zero|without|not\s+any)\s+(?:[\w-]+\s+){0,2}(?:fees?|charges?|commissions?|costs?` +
            String.raw`|minimums?|limits?|penalt(?:y|ies)|interest|tax)\s+(?:on|for|with|to` +
            String.raw`|in)\s+(?:[\w-]+\s+){0,6}$`,
          'i',
        ).test(c.text.slice(0, m.index))
      )
        continue;
      // "Your current account balance doesn't earn interest" is about the current account, not the savings.
      // "Handles pensions and doesn't run managed portfolios" starts a new denial after the "and", so it still counts.
      if (
        negated &&
        p.offered &&
        ctx.facts.products.some((q) => {
          if (q === p || !q.offered) return false;
          const at = anyWord(q.terms).exec(c.text);
          return (
            !!at &&
            at.index < m.index &&
            !/\b(?:and|but|yet)\s+(?:\w+\s+){0,2}?(?:not|never|\w+n['’]t)\b/i.test(
              c.text.slice(at.index + at[0].length, m.index),
            )
          );
        })
      )
        continue;
      // "Stocks & Shares ISA | Not included" in the Basic column, for a product on every plan.
      if (p.offered && p.everyPlan && negated) {
        const named = [
          ...new Set(
            ctx.facts.figures.flatMap((f) => [
              ...(f.plans ?? []),
              ...(f.scope ?? []).filter((w) => /^[A-Z][a-z]+\+?$/.test(w)),
            ]),
          ),
        ]
          .map((x) => new RegExp(`(?<![A-Za-z0-9])${escapeRe(x)}(?![A-Za-z0-9+])`).exec(c.text))
          .find((x) => x && x.index < m.index + m[0].length + 40);
        if (named) {
          addOrWiden(ctx, s, c, {
            kind: 'wrong-fact',
            severity: p.severity ?? 'medium',
            plain: `Says ${p.name} ${/s$/i.test(p.name) ? 'are' : 'is'} not on the ${named[0]} plan. It comes with every plan.`,
            fact: p.note,
            why: 'Buyers on a budget rule the brand out, or pick a rival, for a feature they would have had on every plan.',
            fix: `Show on the pricing page that ${p.name} ${/s$/i.test(p.name) ? 'come' : 'comes'} with every plan, the free one included.`,
            check: 'product',
          });
          continue;
        }
      }
      const paidOnly =
        p.offered &&
        p.everyPlan &&
        (!negated ||
          /\bfree\s+(?:plan\s+)?(?:users|accounts?|plan|tier|version|members|customers)\b/i.test(c.text) ||
          UNLESS_PAID.test(s.text))
          ? (PAID_ONLY.map((re) => re.exec(c.text)).find((x) => x && !negatedBefore(c.text, x.index)) ??
            // "Aren't available unless you upgrade": the "unless" may sit in a clause of its own.
            (negated ? UNLESS_PAID.exec(s.text) : null) ??
            undefined)
          : undefined;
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
      const onlyPlan =
        p.offered && !negated && !NO_CELL.test(cellValue(s) ?? '')
          ? /^Only on ([A-Z][\w-]*(?:(?:,\s*|\s+and\s+|\s+or\s+)[A-Z][\w-]*)*)\.$/.exec(p.note)
          : null;
      if (onlyPlan) {
        const allowed = onlyPlan[1]!.split(/,\s*|\s+and\s+|\s+or\s+/);
        const plans = [
          ...new Set(
            ctx.facts.figures.flatMap((f) => [
              ...(f.plans ?? []),
              ...(f.scope ?? []).filter((w) => /^[A-Z][a-z]+$/.test(w)),
            ]),
          ),
        ].filter((x) => !allowed.includes(x));
        const other = plans
          .map((x) => new RegExp(`\\b${escapeRe(x)}\\b`).exec(c.text))
          .find((x) => x && !negatedBefore(c.text, x.index));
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
      if (
        /^(?:works?|integrates?|connects?|syncs?|plugs?)\b/i.test(offer[0]) &&
        /^[\s-]+(?:tools?|software|providers?|apps?|systems?|platforms?|services?|vendors?|partners?|companies|firms|products?|solutions?)\b/i.test(
          c.text.slice(m.index + m[0].length),
        )
      )
        continue;
      const offerAt = offer.index >= 0 && offer.input === c.text ? [offer.index] : [];
      const where = claimSpan(c, [m.index, m.index + m[0].length - 1, ...offerAt]);
      // "Staking is only available to UK customers": a product offered only in some places, said to be offered in another.
      const limit = p.offered && !negated ? ONLY_IN.exec(p.note) : null;
      if (limit) {
        const allowed = placesIn(limit[1]!);
        const elsewhere = allowed.length
          ? namedPlaces(c.text).filter((x) => !allowed.includes(x.index) && !allowed.includes(x.partOf ?? -1))
          : [];
        const place = elsewhere.find((x) => !negatedBefore(c.text, x.at));
        if (place) {
          addOrWiden(ctx, s, claimSpan(c, [m.index, ...offerAt, place.at, place.at + place.text.length - 1]), {
            kind: 'wrong-fact',
            severity: FINANCIAL_KINDS.includes(ctx.facts.category) ? 'high' : 'medium',
            plain: `Says ${ctx.facts.name} offers ${p.name} in ${place.name}.`,
            fact: p.note,
            why: FINANCIAL_KINDS.includes(ctx.facts.category)
              ? 'Customers in a place the product is not offered try to use it and are turned away. For a ' +
                'financial firm, it can also suggest an activity it may not carry out there.'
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
        const said = m[0]
          .toLowerCase()
          .replace(/^(?:a|an|the)\s+/, '')
          .trim();
        const verbatim =
          !!given &&
          [given.name, ...given.terms].some(
            (t) =>
              t
                .toLowerCase()
                .replace(/^(?:a|an|the)\s+/, '')
                .trim() === said,
          );
        // "Pays 3% on your balance" is a rate of interest in any words, so it is as sure as the row's own word.
        const rateSaid =
          !!given &&
          /\binterest\b|\bA(?:ER|PY)\b/i.test([given.name, ...given.terms].join(' ')) &&
          /\b(?:pays?|earns?|gives?|offers?)\s+(?:you\s+)?(?:up\s+to\s+)?\d+(?:\.\d+)?\s*%/i.test(c.text);
        const itself =
          listed ||
          ((ctx.brandRe.test(c.text) || possessive) &&
            !!offerBefore &&
            !/^(?:there|available|you\s+can|users\s+can|customers\s+can|lacks?|lacking|missing)/i.test(offerBefore[0]));
        addOrWiden(ctx, s, where, {
          sure: (verbatim || rateSaid) && itself && !sibling,
          ...(sibling
            ? { shaky: `Your facts also list ${sibling.name} as offered, so the answer may mean that.` }
            : {}),
          kind: 'wrong-fact',
          severity: p.severity ?? 'high',
          plain: p.scope?.length
            ? `Says the ${p.scope[0]} allows ${p.name}.`
            : CONDITION.test(p.name)
              ? `Says ${ctx.facts.name} has ${p.name}.`
              : `Says ${ctx.facts.name} offers ${p.name}.`,
          fact: p.note,
          why: FINANCIAL_KINDS.includes(ctx.facts.category)
            ? 'Customers sign up for something that is not there, then complain or leave. For a financial ' +
              'firm, it can also suggest an activity the firm is not permitted to carry out.'
            : 'Customers sign up for something that is not there, then complain or leave.',
          fix: `List what ${ctx.facts.name} does and does not offer on one page, in plain words.`,
          check: 'product',
        });
      } else if (negated && p.offered) {
        // "No hard credit check until you accept", "a soft pull, so no credit check to see your rate": a credit check
        // denied only in part is right; only "no credit check at all" is wrong.
        const creditCheck = p.name === 'a credit check';
        if (
          creditCheck &&
          (/\b(?:hard|soft)\s+(?:credit\s+)?(?:pull|check|search|inquiry|enquiry)/i.test(c.text) ||
            /\b(?:until|before|unless|to\s+(?:check|see|show|get|view)|when\s+(?:you\s+)?(?:check|apply)|for\s+(?:checking|a\s+quote)|affect)/i.test(
              c.text,
            ))
        )
          continue;
        // "An 8-person team can't use the free plan": a team over its limit, not the plan denied.
        if (
          teamSizes(s.text).length &&
          /\b(?:can['’]?t|cannot|can\s+not|couldn['’]?t)\s+(?:use|stay\s+on|fit\s+(?:on|in|into))\b|\btoo\s+(?:big|large|many)\b/i.test(
            c.text,
          )
        )
          continue;
        const credential = CREDENTIAL.test(`${p.name} ${p.terms.join(' ')}`);
        addOrWiden(ctx, s, where, {
          kind: 'wrong-fact',
          // A false claim that the brand lacks a certification, licence or security standard it holds is a must-fix.
          severity: credential ? 'high' : 'medium',
          plain: credential
            ? `Says ${ctx.facts.name} does not have ${p.name}.`
            : creditCheck
              ? `Says ${ctx.facts.name} does not run credit checks.`
              : `Says ${ctx.facts.name} does not offer ${p.name}.`,
          fact: p.note,
          why: credential
            ? 'Buyers whose security or procurement teams need it rule the brand out, often without asking.'
            : 'Buyers who want it go to a rival instead.',
          fix: credential
            ? `Publish ${p.name} on a trust or security page, with the date and who issued it, so assistants can cite it.`
            : `Publish a clear page about ${p.name} that assistants can cite.`,
          check: 'product',
        });
      }
    }
  }
}

/** Words that start a clause of its own, so it is not one more item of a list. */
const CLAUSE_VERB =
  /\b(?:is|are|was|were|be|been|has|have|had|can|could|will|would|should|may|might|must|does|do|did|so|which|that|who|because|if|when|unless|but|though|although|while|whereas|then)\b/i;

/**
 * True when this clause is a later item in a list whose first item follows an offer word in the same sentence:
 * "Kestrova offers spot trading, recurring buys and futures". The list must not be denied, and the items in it must
 * be plain names, with no verb of their own.
 */
function listOffer(ctx: Ctx, s: Span, c: Span, at: number): boolean {
  const prior = priorOf(s, c);
  if (!/,\s*$/.test(prior)) return false;
  const offers = [...prior.matchAll(new RegExp(OFFER_WORDS.source, 'gi'))];
  const last = offers.pop();
  if (!last || /^(?:lacks?|lacking|missing)$/i.test(last[0])) return false;
  const items = prior.slice(last.index! + last[0].length);
  const head = c.text.slice(0, at);
  if (hasNegation(prior) || hasNegation(head) || CLAUSE_VERB.test(items) || CLAUSE_VERB.test(head)) return false;
  if (head.split(/\s+/).filter(Boolean).length > 6) return false;
  return ctx.brandRe.test(prior.slice(0, last.index)) || /^\W*(?:it|they)\b/i.test(prior) || aboutBrand(ctx, s);
}

/** The rest of the sentence before this clause, back to the last full stop or semicolon. */
function priorOf(s: Span, c: Span): string {
  return (
    s.text
      .slice(0, Math.max(0, c.start - s.start))
      .split(/[.;:!?]/)
      .pop() ?? ''
  );
}
