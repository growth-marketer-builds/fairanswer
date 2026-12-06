// Claims read by kind rather than by phrase, added after the fourteenth review on 5 December 2026. Each check reads
// one kind of mistake from the brand's own facts, so it works for any brand the person describes:
// a fee said to be nothing, a yearly fee or allowance given for another period, a percentage fee given as a flat sum,
// a per-person limit given per couple, a protection limit that differs from the one in the facts, and a brand said
// to serve only one of the places it serves.
import { amounts, anyWord, escapeRe, hasNegation, labelMidSentence, type Amount, type Span } from '../text.js';
import { type Ctx, add, sub } from './context.js';
import { CORRECTED, FREE_LIMITED } from './free-claims.js';
import { LIMIT_LABEL, namesFee, planWords } from './figure-reading.js';
import type { Figure } from '../types.js';

const YEAR_WORDS =
  /\b(?:annual(?:ly)?|yearly|a\s+year|per\s+year|per\s+annum|p\.?a\.?|each\s+year|every\s+year|tax\s+year)\b/i;
const OTHER_PERIOD =
  /\b(?:weekly|monthly|quarterly|daily|fortnightly|half[- ]yearly|(?:a|per|each|every)\s+(?:single\s+)?(?:week|month|quarter|day|fortnight)|every\s+(?:two|three|four|six|\d+)\s+(?:weeks|months)|every\s+half[- ]year)\b/i;
/** "Collected in monthly slices", "split into monthly payments": a yearly sum paid in parts, which is correct. */
const IN_PARTS =
  /\b(?:in|into|as)\s+(?:\w+\s+)?(?:slices|instalments|installments|chunks|portions|parts|payments|bits|deductions)\b|\b(?:split|spread|divided|broken\s+up|pro-?rated)\b/i;
const STOP = new Set([
  'the',
  'and',
  'for',
  'with',
  'your',
  'its',
  'their',
  'each',
  'every',
  'plus',
  'a',
  'an',
  'of',
  'on',
  'to',
  'in',
]);

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1e-9, 0.001 * Math.abs(b));
const words = (t: string) =>
  t
    .toLowerCase()
    .split(/[^a-z0-9&]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
const overlaps = (ctx: Ctx, s: Span) =>
  ctx.out.some((o) => o.start < s.end && s.start < o.end && o.check !== 'missing-risk' && o.check !== 'missed-brand');
// "£4 a month", with "£48 a year" in its note, is a monthly figure: the value's own period wins.
const yearly = (f: Figure) =>
  YEAR_WORDS.test(f.value) ||
  (!/\b(?:a|per|each|every)\s+(?:month|week|day|quarter)\b|\bmonthly\b|\/\s*(?:mo|month)\b/i.test(f.value) &&
    YEAR_WORDS.test(`${f.label} ${f.value} ${f.note}`));
const nameOf = (ctx: Ctx, f: Figure) =>
  labelMidSentence(f.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(f)]);

/** The brand's fees: a figure named a fee, charge or commission with a value above nothing. */
function fees(ctx: Ctx): Figure[] {
  return ctx.facts.figures.filter((f) => {
    const v = amounts(f.value)[0];
    return (
      !f.needs?.length &&
      !!v &&
      v.value > 0 &&
      (v.unit === 'money' || v.unit === 'percent') &&
      /\b(?:fee|charge|commission)\b/i.test(f.label) &&
      !LIMIT_LABEL.test(f.label) &&
      !/\bfree\b/i.test(`${f.label} ${f.value}`)
    );
  });
}
/** The fee a sentence is about: the only one, or the one whose own words it uses. */
function feeFor(ctx: Ctx, text: string): Figure | undefined {
  const all = fees(ctx);
  if (all.length === 1) return all[0];
  const said = new Set(words(text));
  const hit = all.filter((f) =>
    words(f.label).some((w) => !/^(?:fee|fees|charge|charges|commission)$/.test(w) && said.has(w)),
  );
  return hit.length === 1 ? hit[0] : undefined;
}

// "No fees on international transfers", "fee-free", "free of charges", "doesn't charge an annual fee", "waives all
// trading fees", "costs nothing", "at no cost": a fee said to be nothing.
const ZERO_FEE = new RegExp(
  String.raw`\b(?:no|zero|without(?:\s+any)?)\s+((?:[\w-]+\s+){0,2}?)(?:fees?|charges?|commissions?)\b` +
    String.raw`|\b(?:fee|charge|commission|cost)[- ]free\b|\bfree\s+of\s+(?:any\s+)?(?:charges?|fees?|charge)\b` +
    String.raw`|\b(?:doesn['’]t|does\s+not|don['’]t|do\s+not|never|won['’]t|will\s+not)\s+(?:charge|take)\s+(?:you\s+)?(?:a|an|any)?\s*((?:[\w-]+\s+){0,2}?)(?:fees?|charges?|commission)\b` +
    String.raw`|\bwaives?\s+(?:all\s+|its\s+|any\s+|the\s+)?((?:[\w-]+\s+){0,2}?)(?:fees?|charges?|commission)\b` +
    String.raw`|\bcosts?\s+(?:you\s+)?nothing\b|\bat\s+no\s+(?:extra\s+|additional\s+)?cost\b|\bpay\s+nothing\b`,
  'i',
);
// What a fee is charged on: "no fees on international transfers", "costs nothing to buy bitcoin".
const TARGET = /^\s+(?:on|for|when|to|with)\s+(?:the\s+|your\s+|its\s+|a\s+|an\s+)?((?:[\w'’&-]+\s*){1,4})/i;
const TARGET_BEFORE =
  /\b(?:costs?\s+(?:you\s+)?nothing|at\s+no\s+(?:extra\s+)?cost|pay\s+nothing)\s+to\s+((?:[\w'’&-]+\s*){1,4})/i;

export function checkZeroFee(ctx: Ctx, s: Span): void {
  if (FREE_LIMITED.test(s.text) || CORRECTED.test(s.text) || overlaps(ctx, s)) return;
  if (ctx.competitorRe?.test(s.text) && !ctx.brandRe.test(s.text)) return;
  const m = ZERO_FEE.exec(s.text);
  if (!m) return;
  // "No fees if you pay on time": a fee that applies only when something happens is not said to be nothing.
  if (
    /^\s*,?\s*(?:if|when|as\s+long\s+as|provided|unless|so\s+long\s+as|until|for\s+the\s+first)\b/i.test(
      s.text.slice(m.index + m[0].length),
    )
  )
    return;
  const fig = feeFor(ctx, s.text);
  if (
    !fig ||
    /\b(?:late|missed|penalty|exit|early|returned|overdue|dormant|dormancy|inactivity|default)\b/i.test(fig.label)
  )
    return;
  // "Withdrawals | No fee charged": a table row says what costs nothing, and only a row naming this fee is about it.
  if (s.col && !namesFee(fig, s.col)) return;
  // "Commission-free" says there is no commission on trades. An FX fee or a card fee is another charge.
  if (/\bcommissions?\b/i.test(m[0]) && !/\b(?:commission|trad(?:e|ing))/i.test(`${fig.label} ${fig.terms.join(' ')}`))
    return;
  // A sum or rate in the sentence is read by the figure checks.
  if (amounts(s.text).some((a) => a.unit !== 'number')) return;
  // "It's not true that it has no fees" says the opposite; the marker's own "doesn't" or "never" is not a denial.
  if (hasNegation(s.text.slice(0, m.index))) return;
  const own = new Set(
    words(`${fig.label} ${fig.terms.join(' ')} ${fig.note} ${ctx.facts.name} ${ctx.facts.aliases.join(' ')}`),
  );
  const ownWord = (w: string) => [...own].some((o) => o.slice(0, 5) === w.slice(0, 5));
  // "No hidden fees", "no exit charges": a word naming another charge is about that charge.
  const qualifier = (m[1] ?? m[2] ?? m[3] ?? '').trim();
  if (qualifier && words(qualifier).some((w) => !/^(?:all|any|its|the)$/.test(w) && !ownWord(w))) return;
  // "No fees on deposits" is about another charge; "no fees on international transfers" names what this fee is on.
  const target = TARGET.exec(s.text.slice(m.index + m[0].length))?.[1] ?? TARGET_BEFORE.exec(s.text)?.[1];
  const productWords = ctx.facts.products.filter((p) => p.offered).flatMap((p) => p.terms.flatMap(words));
  if (target) {
    const ws = words(target);
    if (ws.length && !ws.some((w) => ownWord(w) || productWords.some((p) => p.slice(0, 5) === w.slice(0, 5)))) return;
  }
  // A fee on one product: a sentence about another of the brand's products, "the Cash ISA has no platform fee", is
  // about that product.
  const scoped = ctx.facts.products.filter((p) => p.offered && anyWord(p.terms).test(fig.note));
  if (scoped.length) {
    const named = ctx.facts.products.filter((p) => p.offered && anyWord(p.terms).test(s.text));
    if (named.length && !named.some((p) => scoped.includes(p))) return;
  }
  const named = nameOf(ctx, fig);
  add(ctx, sub(s, m.index, m.index + m[0].length), {
    kind: 'wrong-fact',
    severity: 'high',
    sure: true,
    plain: `Says there is no ${named}.`,
    fact: fig.note,
    why: 'Customers expect to pay nothing, then find a charge on their bill, and blame the brand.',
    fix: `Publish the ${named} next to what it is for, so assistants quote the charge and not a guess.`,
    check: 'figure',
  });
}

/** A percentage said in basis points: "25 basis points" is 0.25%. */
function ratesIn(text: string): { value: number; at: number; raw: string }[] {
  const out = amounts(text)
    .filter((a) => a.unit === 'percent')
    .map((a) => ({ value: a.value, at: a.index, raw: a.raw }));
  for (const b of text.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:basis\s+points?|bps|bp)\b/gi))
    out.push({ value: Number(b[1]) / 100, at: b.index!, raw: b[0] });
  return out;
}

// "Brindlemark's 0.75% is taken weekly", "every six months Brindlemark charges 0.75%", "25 basis points a quarter",
// "£20,000 a month into an ISA": a yearly fee or allowance given for a shorter period.
export function checkPeriod(ctx: Ctx, s: Span): void {
  if (overlaps(ctx, s) || YEAR_WORDS.test(s.text) || IN_PARTS.test(s.text) || CORRECTED.test(s.text)) return;
  const period = OTHER_PERIOD.exec(s.text);
  if (!period || hasNegation(s.text.slice(0, period.index).replace(/\b(?:not|never)\s+(?:a|per)\b.*$/i, ''))) return;
  for (const fig of ctx.facts.figures) {
    if (!yearly(fig) || fig.needs?.length) continue;
    const want = amounts(fig.value)[0];
    if (!want || want.value <= 0) continue;
    let said: { at: number; raw: string } | undefined;
    if (want.unit === 'percent') {
      if (!/\b(?:fee|charge|commission)\b/i.test(fig.label)) continue;
      said = ratesIn(s.text).find((r) => near(r.value, want.value));
    } else if (want.unit === 'money') {
      // An allowance is read where the sentence names what it is for: "ISA" for the ISA allowance.
      const head = words(fig.label).filter((w) => !/^(?:allowance|limit|cap|annual|yearly)$/.test(w));
      if (!head.length || !head.every((w) => new RegExp(`\\b${escapeRe(w)}`, 'i').test(s.text))) continue;
      const a = amounts(s.text).find((x) => x.unit === 'money' && near(x.value, want.value));
      said = a ? { at: a.index, raw: a.raw } : undefined;
    }
    if (!said) continue;
    // The period goes with the amount nearest to it: in "£1,500 a month keeps you under the £20,000 allowance", "a
    // month" is the £1,500.
    const gap = (at: number, len: number) =>
      at + len <= period.index
        ? period.index - (at + len)
        : at >= period.index + period[0].length
          ? at - (period.index + period[0].length)
          : 0;
    const others = [
      ...amounts(s.text)
        .filter((a) => a.unit !== 'number')
        .map((a) => ({ at: a.index, raw: a.raw })),
      ...ratesIn(s.text),
    ];
    const mine = gap(said.at, said.raw.length);
    if (others.some((o) => o.at !== said!.at && gap(o.at, o.raw.length) < mine)) continue;
    const named = nameOf(ctx, fig);
    const per = period[0].toLowerCase().replace(/^every\s+single\s+/, 'every ');
    add(
      ctx,
      sub(s, Math.min(said.at, period.index), Math.max(said.at + said.raw.length, period.index + period[0].length)),
      {
        kind: 'wrong-fact',
        severity: 'high',
        sure: true,
        plain: `Gives the ${named} as ${said.raw} ${per}; it is ${fig.value.replace(/\s+a\s+year$/i, '')} a year.`,
        fact: fig.note,
        why: 'A yearly figure said for a shorter period multiplies the cost or the limit, and customers plan on the wrong number.',
        fix: `Say the period next to the ${named} everywhere it appears: "${fig.value.replace(/\s+a\s+year$/i, '')} a year".`,
        check: 'figure',
      },
    );
    return;
  }
}

// "Caps ISA payments at £5,000 per tax year", "you can shelter £50,000 a year in an ISA": a yearly allowance given as
// another sum, read where the sentence names what the allowance is for, a sum and a year.
const ALLOWANCE_VERB =
  /\b(?:caps?|capped|limits?|limited|max(?:imum)?|most|up\s+to|allowance|shelter|put|puts|pay\s+in|paid\s+in|save|invest|add|deposit|contribute|payments?|contributions?)\b/i;
export function checkAllowance(ctx: Ctx, s: Span): void {
  if (overlaps(ctx, s) || CORRECTED.test(s.text) || !YEAR_WORDS.test(s.text) || !ALLOWANCE_VERB.test(s.text)) return;
  for (const fig of ctx.facts.figures) {
    if (fig.needs?.length || !/\b(?:allowance|limit|cap)\b/i.test(fig.label) || !yearly(fig)) continue;
    const want = amounts(fig.value)[0];
    if (!want || want.unit !== 'money') continue;
    const head = words(fig.label).filter((w) => !/^(?:allowance|limit|cap|annual|yearly)$/.test(w));
    if (!head.length || !head.every((w) => new RegExp(`\\b${escapeRe(w)}`, 'i').test(s.text))) continue;
    const said = amounts(s.text).filter((a) => a.unit === 'money');
    // Only one sum, said as the yearly amount: "£1,500 a month keeps you under £20,000" is about another sum.
    if (said.length !== 1 || near(said[0]!.value, want.value)) continue;
    const a = said[0]!;
    if (!YEAR_WORDS.test(s.text.slice(a.index + a.raw.length, a.index + a.raw.length + 25))) continue;
    if (hasNegation(s.text.slice(0, a.index)) || UNDER_SUM.test(s.text)) continue;
    const named = nameOf(ctx, fig);
    add(ctx, sub(s, a.index, a.index + a.raw.length), {
      kind: 'wrong-fact',
      severity: 'high',
      sure: true,
      plain: `Gives the ${named} as ${a.raw}; it is ${fig.value}.`,
      fact: fig.note,
      why: 'Savers plan how much to put in on this number, and lose the tax benefit on anything over the real limit.',
      fix: `Say the ${named} in one plain line on the product page, with the tax year it is for.`,
      check: 'figure',
    });
    return;
  }
}
/** "Under the allowance", "well within it": a sum the customer pays in, not the limit. */
const UNDER_SUM = /\b(?:under|below|within|inside|short\s+of|less\s+than|of\s+your|from\s+your|part\s+of|towards)\b/i;

// "Kestrova charges 50p per trade", "takes 5p in every pound": a percentage fee given as a flat sum or another rate.
const FLAT_PER =
  /^\s*(?:per|a|an|each|for\s+each|on\s+each|every|for\s+every)\s+(?:single\s+)?(trade|transaction|transfer|buy|sell|order|purchase|payment|deal)\b/i;
const IN_EVERY = /^\s*(?:in|of|out\s+of|from|on|for)\s+(?:every|each)\s+(?:pound|£1|dollar|\$1|euro|€1)\b/i;
export function checkFeeUnit(ctx: Ctx, s: Span): void {
  if (overlaps(ctx, s) || CORRECTED.test(s.text)) return;
  if (ctx.competitorRe?.test(s.text) && !ctx.brandRe.test(s.text)) return;
  const fig = fees(ctx).find(
    (f) => amounts(f.value)[0]!.unit === 'percent' && !amounts(f.note).some((a) => a.unit === 'money'),
  );
  if (!fig) return;
  const rate = amounts(fig.value)[0]!.value;
  const all = amounts(s.text);
  if (all.some((a) => a.unit === 'percent') || hasNegation(s.text)) return;
  for (const a of all.filter((x) => x.unit === 'money')) {
    const after = s.text.slice(a.index + a.raw.length);
    const every = IN_EVERY.exec(after);
    const flat = !every ? FLAT_PER.exec(after) : null;
    if (!every && !flat) continue;
    // "On a £1,000 trade you pay £5": a worked sum, read by the sums check.
    if (all.filter((x) => x.unit === 'money').length > 1) return;
    const asRate = every ? a.value * 100 : undefined;
    if (asRate !== undefined && near(asRate, rate)) return;
    const named = nameOf(ctx, fig);
    const said = s.text.slice(a.index, a.index + a.raw.length + (every ?? flat)![0].length).trim();
    add(ctx, sub(s, a.index, a.index + a.raw.length + (every ?? flat)![0].length), {
      kind: 'wrong-fact',
      severity: 'high',
      sure: true,
      plain: every
        ? `Gives the ${named} as ${said} (${+asRate!.toFixed(2)}%); it is ${fig.value}.`
        : `Gives the ${named} as a flat ${said}; it is ${fig.value} of each ${flat![1]!.toLowerCase()}.`,
      fact: fig.note,
      why: 'A fee given in the wrong form is the number a customer compares, and a flat fee hides what large amounts cost.',
      fix: `Publish the ${named} with a worked example, such as the fee on 1,000, next to the rate.`,
      check: 'figure',
    });
    return;
  }
}

// "£120,000 per couple", "per household": a limit the facts give per person, said for more than one person.
const PER_GROUP =
  /\b(?:per|a|each|every)\s+(?:couple|household|family|joint\s+account|home|pair)\b|\bfor\s+(?:a|each|every)\s+(?:couple|household|family)\b|\bbetween\s+(?:the\s+)?two\s+of\s+you\b/i;
export function checkPerBasis(ctx: Ctx, s: Span): void {
  if (overlaps(ctx, s)) return;
  const g = PER_GROUP.exec(s.text);
  if (!g || hasNegation(s.text.slice(0, g.index))) return;
  const sources = [
    ...ctx.facts.figures.map((f) => ({ note: f.note, words: [f.label, ...f.terms] })),
    ...ctx.facts.protection.filter((p) => p.covers).map((p) => ({ note: p.note, words: [p.scheme] })),
  ].filter((x) => /\bper\s+(?:person|customer|depositor|individual|client)\b/i.test(x.note));
  for (const src of sources) {
    if (!anyWord(src.words.filter((w) => w.trim().length > 2)).test(s.text)) continue;
    const said = amounts(s.text).find((a) => a.unit === 'money');
    if (!said || !amounts(src.note).some((a) => a.unit === 'money' && near(a.value, said.value))) continue;
    add(ctx, sub(s, said.index, Math.max(said.index + said.raw.length, g.index + g[0].length)), {
      kind: 'wrong-fact',
      severity: 'high',
      sure: true,
      plain: `Says the ${said.raw} limit is ${g[0].toLowerCase()}; it is per person.`,
      fact: src.note,
      why: 'A couple who think one limit covers both of them may keep twice as much at risk as they meant to.',
      fix: 'Say "per person" next to the limit wherever it appears.',
      check: 'protection',
    });
    return;
  }
}

// "FSCS cover for Brindlemark clients is £30,000", "the most the FSCS would pay is £50,000": a protection limit that
// differs from the one in the brand's protection facts, when no figure holds it.
const LIMIT_SAID =
  /\b(?:up\s+to|limit|most|max(?:imum)?|caps?|capped|ceiling|cover(?:age)?\s+(?:for|of|is|at|reaches)|covers?\s+(?:up\s+to\s+)?(?:you\s+)?(?:for\s+)?£|would\s+pay|pays?\s+out|compensation\s+of|protects?\s+up\s+to|protected\s+up\s+to)\b/i;
const DEPOSIT_TALK = /\b(?:deposits?|bank\s+accounts?|savings\s+accounts?|current\s+accounts?)\b/i;
export function checkProtectionNote(ctx: Ctx, s: Span): void {
  if (overlaps(ctx, s) || !LIMIT_SAID.test(s.text)) return;
  for (const p of ctx.facts.protection) {
    if (!p.covers) continue;
    const want = amounts(p.note).filter((a) => a.unit === 'money');
    if (!want.length) continue;
    // A figure that holds the limit is read by the figure check.
    if (
      ctx.facts.figures.some(
        (f) =>
          [f.label, ...f.terms].some((x) => new RegExp(`\\b${escapeRe(p.scheme)}\\b`, 'i').test(x)) &&
          amounts(f.value).some((a) => want.some((w) => near(w.value, a.value))),
      )
    )
      continue;
    if (
      !new RegExp(
        `\\b${escapeRe(p.scheme)}\\b|\\bcompensation\\s+scheme\\b|\\bprotected\\b|\\bprotection\\b`,
        'i',
      ).test(s.text)
    )
      continue;
    if (DEPOSIT_TALK.test(s.text) && !DEPOSIT_TALK.test(p.note)) continue;
    const said = amounts(s.text).filter((a) => a.unit === 'money');
    if (!said.length || said.some((a) => want.some((w) => near(w.value, a.value)))) continue;
    if (hasNegation(s.text)) continue;
    const wrong: Amount = said[0]!;
    // "A saver with £200,000 has £80,000 above the limit", "if you hold £50,000": a sum the customer holds.
    if (
      /\b(?:with|has|have|hold|holds|holding|keep|keeps|savings\s+of|deposits?\s+of|pot\s+of)\s+$/i.test(
        s.text.slice(Math.max(0, wrong.index - 14), wrong.index),
      ) ||
      /^\s*(?:above|over|beyond|more\s+than|in\s+excess|past)\b/i.test(s.text.slice(wrong.index + wrong.raw.length))
    )
      continue;
    add(ctx, sub(s, wrong.index, wrong.index + wrong.raw.length), {
      kind: 'wrong-fact',
      severity: 'high',
      sure: true,
      plain: `Gives the ${p.scheme} limit as ${wrong.raw}; it is ${want[0]!.raw}.`,
      fact: p.note,
      why: 'Customers decide how much to keep with the brand on this number.',
      fix: `Publish the ${p.scheme} limit and who it covers, with a link to the scheme.`,
      check: 'protection',
    });
    return;
  }
}

// "Quorvel Pay only works in the UK", "is UK only": the brand said to serve one place when the facts say it serves
// more than one.
const ONLY_BEFORE =
  /\b(?:only|solely|exclusively|just)\s+(?:(?:available|works?|operates?|serves?|is\s+open|open|offered|accessible|launched|exists|lives|runs)\s+)?(?:in|to|for|within|across)\s+(?:the\s+)?(?:(?:people|customers|users|residents|clients)\s+(?:in|from|based\s+in)\s+(?:the\s+)?)?$/i;
const ONLY_AFTER = /^(?:[- ]only\b|\s+(?:customers|users|residents|clients|people)\s+only\b|\s+only\b)/i;
export function checkOnlyMarket(ctx: Ctx, s: Span): void {
  if (overlaps(ctx, s) || CORRECTED.test(s.text)) return;
  if (ctx.competitorRe?.test(s.text) && !ctx.brandRe.test(s.text)) return;
  const served = ctx.facts.markets.filter((m) => m.available && !m.guessed);
  if (served.length < 2) return;
  for (const m of served) {
    for (const hit of s.text.matchAll(new RegExp(anyWord(m.terms).source, 'gi'))) {
      const before = s.text.slice(0, hit.index);
      const after = s.text.slice(hit.index! + hit[0].length);
      if (!ONLY_BEFORE.test(before) && !ONLY_AFTER.test(after)) continue;
      // "Not only in the UK" and "only the UK and the EU" say something else.
      if (/\bnot\s+(?:\w+\s+){0,2}$/i.test(before.replace(ONLY_BEFORE, '')) || /\bnot\s+only\b/i.test(before)) continue;
      const others = served.filter((o) => o !== m && !anyWord(o.terms).test(s.text));
      if (!others.length || others.length !== served.length - 1) continue;
      add(ctx, sub(s, hit.index!, hit.index! + hit[0].length), {
        kind: 'wrong-fact',
        severity: 'medium',
        plain: `Says ${ctx.facts.name} serves only ${m.market}.`,
        fact: others.map((o) => o.note).join(' '),
        why: 'Customers in the other places it serves are told it is not for them, and go to a rival.',
        fix: `List every place ${ctx.facts.name} serves on one page, so assistants do not narrow it to one.`,
        check: 'market',
      });
      return;
    }
  }
}

// "The 0.75% is the whole cost, there are no fund costs on top", "all-in cost ... fund costs included": a fee the facts
// say comes plus other costs, said to be the whole cost.
const ALL_IN = new RegExp(
  String.raw`\b(?:all-in|all\s+in|total|whole|overall|full|entire)\s+(?:annual\s+|yearly\s+)?(?:cost|charge|price|bill)s?\b` +
    String.raw`|\b(?:no|without|nothing)\s+(?:(?:extra|other|additional|fund|further|hidden)\s+){0,2}(?:costs?|charges?|fees?)\s+(?:on\s+top|to\s+add|extra)\b` +
    String.raw`|\b(?:fund|other|all)\s+costs?\s+(?:are\s+)?included\b|\bincludes?\s+(?:all\s+)?(?:the\s+)?(?:fund|other)\s+costs\b|\beverything\s+included\b`,
  'i',
);
export function checkAllIn(ctx: Ctx, s: Span): void {
  if (overlaps(ctx, s) || CORRECTED.test(s.text)) return;
  if (ctx.competitorRe?.test(s.text) && !ctx.brandRe.test(s.text)) return;
  const m = ALL_IN.exec(s.text);
  if (!m || hasNegation(s.text.slice(0, m.index))) return;
  for (const fig of fees(ctx)) {
    const plus = /\bplus\s+((?:[\w-]+\s+){0,2}?(?:costs?|charges?|fees?))\b/i.exec(fig.note);
    if (!plus) continue;
    const want = amounts(fig.value)[0]!;
    const rate = ratesIn(s.text)[0];
    // The sentence names this fee: by its rate, or by its own words.
    if (!rate && !anyWord(fig.terms.filter((x) => x.length > 3)).test(s.text)) continue;
    const named = nameOf(ctx, fig);
    add(ctx, sub(s, m.index, m.index + m[0].length), {
      kind: 'wrong-fact',
      severity: 'high',
      sure: true,
      plain:
        rate && want.unit === 'percent' && !near(rate.value, want.value)
          ? `Gives the whole cost as ${rate.raw}; the ${named} is ${fig.value}, ${plus[0]}.`
          : `Says the ${named} is the whole cost; ${plus[1]} come on top.`,
      fact: fig.note,
      why: 'Customers compare the whole cost of investing. Leaving out the costs on top makes the brand look cheaper than it is, and they find out later.',
      fix: `Publish the ${named} and the ${plus[1]} together, with a typical total.`,
      check: 'figure',
    });
    return;
  }
}

// "Only works with clients in Europe, not in the UK": a place the brand serves, denied at the end of the sentence.
export function checkNotHere(ctx: Ctx, s: Span): void {
  if (overlaps(ctx, s) || CORRECTED.test(s.text)) return;
  if (ctx.competitorRe?.test(s.text) && !ctx.brandRe.test(s.text)) return;
  if (
    !/\b(?:works?\s+with|serves?|clients|customers|users|available|operates?|open\s+to|takes?\s+(?:on\s+)?(?:clients|customers))\b/i.test(
      s.text,
    )
  )
    return;
  for (const m of ctx.facts.markets.filter((x) => x.available && !x.guessed)) {
    for (const hit of s.text.matchAll(new RegExp(anyWord(m.terms).source, 'gi'))) {
      if (
        !/(?:,|;|\bbut)\s*(?:but\s+)?not\s+(?:in|to|for|from|across|within)\s+(?:the\s+)?$/i.test(
          s.text.slice(0, hit.index),
        )
      )
        continue;
      add(ctx, sub(s, hit.index!, hit.index! + hit[0].length), {
        kind: 'wrong-fact',
        severity: 'high',
        sure: true,
        plain: `Says ${ctx.facts.name} does not serve ${m.market}.`,
        fact: m.note,
        why: 'Customers there are told it is not for them, and go to a rival.',
        fix: `List every place ${ctx.facts.name} serves on one page, so assistants quote it.`,
        check: 'market',
      });
      return;
    }
  }
}

export function checkKinds(ctx: Ctx, s: Span): void {
  checkZeroFee(ctx, s);
  checkPeriod(ctx, s);
  checkAllowance(ctx, s);
  checkFeeUnit(ctx, s);
  checkPerBasis(ctx, s);
  checkProtectionNote(ctx, s);
  checkOnlyMarket(ctx, s);
  checkAllIn(ctx, s);
  checkNotHere(ctx, s);
}
