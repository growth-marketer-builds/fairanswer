// Sums an answer works out from the brand's own figures: a fee in pounds from a percentage fee ("sending £1,000
// costs £40" when the fee is 0.4%), and a total from a price per user ("a five-person team pays $50 a month" when
// the price is $12 per user per month). Added after the eleventh review on 5 December 2026.
import { amounts, numberFromWords, NUMBER_WORDS_RE, type Amount, type Span } from '../text.js';
import { type Ctx, add, otherFirmRow, sub } from './context.js';
import { teamSizes } from './figure-reading.js';

/** Words that say a sum is a charge: "costs £40", "the fee on £1,000 is £4", "comes to £750". */
const CHARGE_WORD =
  /\b(?:fees?|costs?|charges?|charged|commission|pays?|takes?|comes?\s+to|works?\s+out|equals?|equal\s+to|amounts?\s+to|adds?\s+up\s+to)\b/i;
/** A fixed part of a fee, a minimum or a discount: the sum is not the rate times the amount. */
const NOT_A_RATE =
  /\b(?:minimum|min\.|flat|fixed|plus|at\s+least|capped|discount\w*|off|VAT|tax|rival|whereas|compared)\b/i;
const YEARLY_AFTER =
  /^\s*(?:(?:per|a|each|every)\s+(?:user\s+|seat\s+|person\s+)?(?:per\s+|a\s+)?year\b|\/\s*(?:yr|year)\b|(?:yearly|annually)\b)/i;
const MONTHLY_AFTER =
  /^\s*(?:(?:per|a|each|every)\s+(?:user\s+|seat\s+|person\s+)?(?:per\s+|a\s+)?month\b|\/\s*(?:mo|month)\b|monthly\b)/i;

// "50p" is in pounds and "12 dollars" in dollars, though neither starts with the sign.
const symbolOf = (a: Amount) =>
  /^\d[\d.,]*\s*(?:p|pence)$/i.test(a.raw)
    ? '£'
    : /\bdollars?$/i.test(a.raw)
      ? '$'
      : /\beuros?$/i.test(a.raw)
        ? '€'
        : /\bpounds?$/i.test(a.raw)
          ? '£'
          : /^[^\d]*/.exec(a.raw)![0].trim();
function money(symbol: string, value: number): string {
  const v = Number.isInteger(value) ? value.toLocaleString('en-GB') : value.toFixed(2);
  return symbol ? `${symbol}${v}` : v;
}
const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.01, 0.005 * Math.abs(b));

/** Months named in the sentence: "two years" is 24, "half a year" is 6, "18 months" is 18. */
function monthsSaid(text: string): number[] {
  const out: number[] = [];
  // "$15 month-to-month" is a price paid monthly, not fifteen months, so a sum of money is never a stretch of time.
  for (const m of text.matchAll(
    new RegExp(
      `(?<![£$€¥\\d.,]\\s?)\\b(\\d+|${NUMBER_WORDS_RE})[\\s-]+(month|quarter|year)s?\\b(?![\\s-]*to[\\s-]*month)`,
      'gi',
    ),
  )) {
    const n = /^\d/.test(m[1]!) ? Number(m[1]) : numberFromWords(m[1]!);
    const u = m[2]!.toLowerCase();
    if (n && n > 0) out.push(u === 'year' ? 12 * n : u === 'quarter' ? 3 * n : n);
  }
  // "For a quarter", "over one full quarter": three months. "A quarter of a percent" is a share, not a stretch.
  if (/\b(?:a|one)\s+(?:full\s+|whole\s+)?quarter\b(?!\s+of\b)/i.test(text)) out.push(3);
  if (/\bhalf\s+a\s+year\b/i.test(text)) out.push(6);
  if (/\b(?:a|one)\s+(?:full\s+|whole\s+)?year\b/i.test(text)) out.push(12);
  return out;
}

/** People named for a price per user: "a team of 10", "eight Tallowpine Pro users", "a five-person team". */
function heads(text: string): number[] {
  const out = teamSizes(text);
  const re = new RegExp(
    `\\b(\\d+|${NUMBER_WORDS_RE})(?:[\\s-]+(?:(?!(?:of|percent|per|in|for|than|more|less|out|to|and|or|a|an|the|our|your|their|is|are|was|were|at|on|by|with|from|times)\\b)[A-Za-z][\\w-]*\\s+){0,3}(?:users?|people|seats?|members?|staff)\\b|-(?:person|people|seat|user)\\b)`,
    'gi',
  );
  for (const m of text.matchAll(re)) {
    const n = /^\d/.test(m[1]!) ? Number(m[1]) : numberFromWords(m[1]!);
    if (n && n > 1 && n < 100000 && !out.includes(n)) out.push(n);
  }
  return out;
}

/** A rate tied to one side of a trade: "2% to sell", "1% on sells", "0.5% for buying". */
const SIDE_AFTER = /^\s*(?:to|on|for|when\s+you)\s+(?:buy|sell|buys|sells|buying|selling|purchases?)\b/i;

/** "0.5% to buy and 2% to sell" when the brand charges one rate on each buy or sell. */
function checkSidedRates(ctx: Ctx, s: Span, all: Amount[]): void {
  const pct = all.filter((a) => a.unit === 'percent' && SIDE_AFTER.test(s.text.slice(a.index + a.raw.length)));
  if (pct.length < 2) return;
  for (const f of ctx.facts.figures) {
    const v = amounts(f.value);
    if (v.length !== 1 || v[0]!.unit !== 'percent' || f.needs?.length) continue;
    if (!/\bbuy\b[^.]*\bsell\b|\bsell\b[^.]*\bbuy\b/i.test(f.note) || !/\b(?:fee|charge|commission)\b/i.test(f.label))
      continue;
    const wrong = pct.find((a) => !close(a.value, v[0]!.value));
    if (!wrong || ctx.out.some((o) => o.fact === f.note && o.start < s.end && s.start < o.end)) continue;
    add(ctx, sub(s, wrong.index, wrong.index + wrong.raw.length), {
      kind: 'wrong-fact',
      severity: 'high',
      plain: `Gives the ${f.label.toLowerCase()} on one side of a trade as ${wrong.raw}; ${ctx.facts.name} charges ${f.value} on each buy or sell.`,
      fact: f.note,
      why: 'A fee that looks higher on one side of a trade is the number a customer compares, and it sends them to a rival.',
      fix: `Say on the fees page that the ${f.label.toLowerCase()} is the same ${f.value} to buy and to sell.`,
      check: 'figure',
      sure: true,
    });
    return;
  }
}

/** A fee in basis points: "150 basis points", "25bps". One basis point is a hundredth of a percent. */
const BASIS_POINTS = /\b(\d+(?:\.\d+)?)\s*(?:basis\s+points?|bps|bp)\b/i;
function checkBasisPoints(ctx: Ctx, s: Span): void {
  const m = BASIS_POINTS.exec(s.text);
  if (!m || !/\b(?:fees?|charges?|commission|costs?|takes?|charged)\b/i.test(s.text)) return;
  const pctFees = ctx.facts.figures.filter((f) => {
    const v = amounts(f.value);
    return (
      v.length === 1 && v[0]!.unit === 'percent' && /\b(?:fee|charge|commission)\b/i.test(f.label) && !f.needs?.length
    );
  });
  if (pctFees.length !== 1) return;
  const f = pctFees[0]!;
  const want = amounts(f.value)[0]!.value;
  const said = Number(m[1]) / 100;
  if (Math.abs(said - want) < 1e-9) return;
  if (ctx.out.some((o) => o.start < s.start + m.index + m[0].length && s.start + m.index < o.end)) return;
  add(ctx, sub(s, m.index, m.index + m[0].length), {
    kind: 'wrong-fact',
    severity: 'high',
    plain: `Gives the ${f.label.toLowerCase()} as ${m[0]} (${Number(said.toFixed(4))}%); it is ${f.value}.`,
    fact: f.note,
    why: 'A wrong fee is the number a customer compares. Too high sends them to a rival; too low is a complaint later.',
    fix: `Publish the ${f.label.toLowerCase()} as a percentage and in basis points, side by side.`,
    check: 'figure',
    sure: true,
  });
}

/**
 * "Dropbox Plus (annual) | £95.99/year" when Plus is £7.99 a month billed yearly: a year of a monthly price the brand
 * bills yearly is twelve of them to the penny (£95.88). Added after the fifth real-answer set, 6 December 2026.
 */
function checkYearOfMonthly(ctx: Ctx, s: Span, sums: Amount[]): void {
  const monthly = (f: { value: string }) =>
    /\b(?:per|a)\s+(?:user\s+per\s+|user\s+a\s+)?month\b|\/\s*mo/i.test(f.value);
  const priced = ctx.facts.figures.filter((f) => {
    const v = amounts(f.value);
    return v.length === 1 && v[0]!.unit === 'money' && monthly(f) && !!f.scope?.length;
  });
  // "Pro, annually via the Apple App Store | £164.99/year": a store's own price is not the brand's yearly plan.
  if (/\b(?:app\s+store|apple|google\s+play|play\s+store|in[- ]app|ios|android)\b/i.test(s.text)) return;
  const yearlyBilled = priced.filter((f) =>
    /\bbilled\s+(?:yearly|annually)\b|\bannual(?:ly)?\b|\byearly\b/i.test(f.label),
  );
  if (!yearlyBilled.length) return;
  const named = (w: string) =>
    new RegExp(`(?<![A-Za-z0-9])${w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![A-Za-z0-9+])`).test(s.text);
  const plans = [...new Set(yearlyBilled.flatMap((f) => f.scope!))].filter(named);
  if (plans.length !== 1) return;
  const plan = plans[0]!;
  const fig = yearlyBilled.find((f) => f.scope!.includes(plan))!;
  const price = amounts(fig.value)[0]!;
  const others = priced.filter((f) => f.scope!.includes(plan)).map((f) => amounts(f.value)[0]!.value * 12);
  const known = ctx.facts.figures
    .flatMap((f) => amounts(f.value))
    .filter((v) => v.unit === 'money')
    .map((v) => v.value);
  for (const a of sums) {
    if (symbolOf(a) !== symbolOf(price)) continue;
    const after = s.text.slice(a.index + a.raw.length, a.index + a.raw.length + 30);
    if (!YEARLY_AFTER.test(after) || /^\s*\/?\s*(?:per\s+)?(?:user|seat|person)/i.test(after)) continue;
    if (a.value < price.value * 6 || a.value > price.value * 18) continue;
    const right = price.value * 12;
    if ([right, ...others, ...known].some((v) => Math.abs(a.value - v) < 0.015)) continue;
    add(ctx, sub(s, a.index, a.index + a.raw.length), {
      kind: 'wrong-fact',
      severity: 'medium',
      plain: `Gives a year of the ${plan} plan as ${a.raw}; at ${price.raw} a month billed yearly it comes to ${money(symbolOf(price), right)}.`,
      fact: fig.note,
      why: 'A yearly price that is off by even a little reads as a different offer, and buyers check it against the checkout.',
      fix: `Show the yearly total next to the monthly price on the pricing page, as ${money(symbolOf(price), right)} a year.`,
      check: 'figure',
      sure: true,
    });
    return;
  }
}

export function checkWorkedSums(ctx: Ctx, s: Span): void {
  // A sentence about a rival is the rival's sum. "Team of 20 = $200" opens on a capital that names no company,
  // so only a named rival stands the check aside.
  if (
    (ctx.rivalUntil !== undefined && s.start < ctx.rivalUntil) ||
    (ctx.competitorRe?.test(s.text) && !ctx.brandRe.test(s.text)) ||
    otherFirmRow(ctx, s.row)
  )
    return;
  const all = amounts(s.text);
  checkSidedRates(ctx, s, all);
  checkBasisPoints(ctx, s);
  const sums = all.filter((a) => a.unit === 'money');
  if (!sums.length) return;
  checkYearOfMonthly(ctx, s, sums);
  // "Total known fees | £1 | £5": a table row whose label names a fee holds one fee per column, so none of its sums
  // is the amount the others were worked from.
  const cells = s.text.split('|').map((x) => x.trim());
  const feeRow =
    cells.length >= 3 &&
    /\b(?:fees?|costs?|charges?|commissions?|spread)\b/i.test(cells[0]!) &&
    !amounts(cells[0]!).some((a) => a.unit === 'money');

  // 1. A fee in money from a percentage fee.
  const pctFees = ctx.facts.figures.filter((f) => {
    const v = amounts(f.value);
    return (
      v.length === 1 && v[0]!.unit === 'percent' && /\b(?:fee|charge|commission)\b/i.test(f.label) && !f.needs?.length
    );
  });
  // "£220 to £340 a year in platform and dealing fees", "Estimated Total | £220 to £322": a total of several kinds of
  // charge is never one percentage fee worked out.
  const severalKinds =
    /\btotal\b|\ball[- ]in\b|\bcombined\b|\baltogether\b/i.test(s.row ?? '') ||
    /\b(?:platform|account|custody|dealing|trading|fund|management|admin|service)\s*(?:,|and|&|\+|plus)\s*(?:platform|account|custody|dealing|trading|fund|management|admin|service)\s+(?:fees?|charges?|costs?)\b/i.test(
      s.text,
    ) ||
    /\b(?:estimated|total|overall)\s+(?:annual\s+|yearly\s+)?(?:total|cost|bill)\b/i.test(s.text);
  if (
    pctFees.length &&
    sums.length >= 2 &&
    !feeRow &&
    !severalKinds &&
    CHARGE_WORD.test(s.text) &&
    !NOT_A_RATE.test(s.text)
  ) {
    // A rate said in the sentence is read by the figure check; a sum worked from another rate is not this one.
    // "0.4%, so £1,000 costs £40": a rate said in the sentence is worked through only when it is the brand's own, so
    // the sum is checked against the rate the answer gave. Another rate is the figure check's to read.
    const saidRates = all.filter((a) => a.unit === 'percent');
    const own = pctFees.filter((f) => saidRates.some((r) => close(r.value, amounts(f.value)[0]!.value)));
    const sym = symbolOf(sums[0]!);
    if (
      (!saidRates.length ||
        (own.length && saidRates.every((r) => own.some((f) => close(r.value, amounts(f.value)[0]!.value))))) &&
      sums.every((a) => symbolOf(a) === sym)
    ) {
      const base = sums.reduce((x, y) => (y.value > x.value ? y : x));
      // "£0, and quote-and-deal costs £7.50": the larger sum is one of the brand's own prices, not a sum a fee is
      // worked out on.
      const basePrice = ctx.facts.figures.some(
        (f) =>
          /\b(?:price|fee|charge|cost|deal|trade|service|subscription)s?\b/i.test(f.label) &&
          amounts(f.value).some((v) => v.unit === 'money' && Math.abs(v.value - base.value) < 0.005),
      );
      // "£4 a month under £32,000": a sum after "under" or "from" is where a band starts or ends, not a balance.
      const threshold =
        /(?:<|>|≤|≥|\b(?:under|over|below|above|from|up\s+to|less\s+than|more\s+than|(?:the\s+)?first|next))\s*$/i.test(
          s.text.slice(Math.max(0, base.index - 12), base.index),
        );
      // "£4 a month (£48 a year)" on a £20,000 balance: a flat fee the brand publishes, or a year of it, is not a sum
      // worked from a percentage.
      const flatFee = (a: Amount) =>
        ctx.facts.figures.some(
          (f) =>
            /\b(?:price|fee|charge|cost|subscription)s?\b/i.test(f.label) &&
            amounts(f.value).some(
              (v) =>
                v.unit === 'money' &&
                (Math.abs(v.value - a.value) < 0.005 ||
                  (/\b(?:a|per)\s+month\b|\bmonthly\b/i.test(f.value) && Math.abs(v.value * 12 - a.value) < 0.005)),
            ),
        );
      const fees = basePrice || threshold ? [] : sums.filter((a) => a !== base && a.value < base.value && !flatFee(a));
      const rates = (saidRates.length ? own : pctFees).map((f) => ({ f, rate: amounts(f.value)[0]!.value / 100 }));
      // Any sum in the sentence, or the part past a free allowance ("£3 on the £200 over the limit"), can be the base.
      const bases = sums.flatMap((x) => [
        x.value,
        ...sums.filter((y) => y.value < x.value).map((y) => x.value - y.value),
      ]);
      // A yearly fee over "ten years" or "18 months" is that many years of the fee. Added after the fourteenth review.
      const years = (f: (typeof rates)[number]['f']) =>
        /\b(?:annual|annually|yearly|a\s+year|per\s+year|per\s+annum|each\s+year)\b/i.test(`${f.label} ${f.note}`)
          ? [1, ...monthsSaid(s.text).map((m) => m / 12)]
          : [1];
      const fits = (a: Amount) =>
        rates.some(({ f, rate }) =>
          bases.some(
            (b) =>
              b !== a.value && (years(f).some((k) => close(a.value, b * rate * k)) || close(a.value, b * (1 + rate))),
          ),
        );
      const wrong = fees.find((a) => !fits(a));
      if (fees.length && wrong && !fees.some(fits)) {
        const { f, rate } =
          rates.find(({ f }) => f.terms.some((t) => new RegExp(`\\b${t}\\b`, 'i').test(s.text))) ?? rates[0]!;
        add(ctx, sub(s, wrong.index, wrong.index + wrong.raw.length), {
          kind: 'wrong-fact',
          severity: 'high',
          plain: `Gives the ${f.label.toLowerCase()} on ${base.raw.replace(/[,.;:]+$/, '')} as ${wrong.raw}; at ${f.value} it comes to ${money(sym, base.value * rate)}.`,
          fact: f.note,
          why: 'A wrong fee in money is the number a customer compares. Too high sends them to a rival; too low is a complaint later.',
          fix: `Publish a worked example of the ${f.label.toLowerCase()}, such as the fee on ${money(sym, 1000)}, next to the rate.`,
          check: 'figure',
          sure: true,
        });
      }
    }
  }

  // 2. A total from a price per user.
  const perUser = ctx.facts.figures.filter((f) => {
    const v = amounts(f.value);
    return (
      v.length === 1 && v[0]!.unit === 'money' && /\bper\s+(?:user|seat|person|member)\b/i.test(`${f.note} ${f.value}`)
    );
  });
  if (perUser.length !== 1 || NOT_A_RATE.test(s.text)) return;
  const fig = perUser[0]!;
  const price = amounts(fig.value)[0]!;
  const sym = symbolOf(price);
  const named =
    sums.some((a) => close(a.value, price.value)) ||
    fig.terms.some((t) => new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\b`, 'i').test(ctx.answer.text));
  if (!named) return;
  // "Quillbox Solo (annual) | £83.99/year": a sum for another plan, named in the line, is not this plan's total.
  const said = (w: string) =>
    new RegExp(`(?<![A-Za-z0-9])${w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![A-Za-z0-9+])`).test(s.text);
  const others = ctx.facts.figures.flatMap((g) => g.scope ?? []).filter((w) => !(fig.scope ?? []).includes(w));
  if (fig.scope?.length && !fig.scope.some(said) && others.some(said)) return;
  const figYearly =
    /\b(?:a|per)\s+year\b|\bannual/i.test(fig.value) || /\bper\s+(?:user|seat)\s+per\s+year\b/i.test(fig.note);
  const people = heads(s.text);
  const months = monthsSaid(s.text);
  for (const a of sums) {
    if (symbolOf(a) !== sym || a.value <= price.value || close(a.value, price.value)) continue;
    const after = s.text.slice(a.index + a.raw.length, a.index + a.raw.length + 30);
    const yearly = YEARLY_AFTER.test(after);
    const monthly = MONTHLY_AFTER.test(after);
    // Only a total the sentence ties to people or a period: "$50 a month for five", "$120 per user per year".
    if (!people.length && !yearly && !months.length) continue;
    const ns = [1, ...people];
    const periods = figYearly ? [1, ...months.map((m) => m / 12)] : [1, 12, ...months];
    if (ns.some((n) => periods.some((p) => close(a.value, price.value * n * p)))) continue;
    const n = people[0] ?? 1;
    const p = yearly && !figYearly ? 12 : monthly || !months.length ? 1 : figYearly ? months[0]! / 12 : months[0]!;
    const right = price.value * n * p;
    const who = n > 1 ? `a team of ${n}` : 'one user';
    const span = yearly
      ? 'a year'
      : monthly || !months.length
        ? figYearly
          ? 'a year'
          : 'a month'
        : `${months[0]} months`;
    add(ctx, sub(s, a.index, a.index + a.raw.length), {
      kind: 'wrong-fact',
      severity: 'high',
      plain: `Gives the total for ${who} on the ${fig.label.replace(/\s+(?:price|fee|cost|charge)$/i, '')} as ${a.raw} for ${span}; at the published price it comes to ${money(sym, right)}.`,
      fact: fig.note,
      why: 'A wrong total is the number a buyer puts in a budget. Too low is a surprise at checkout; too high sends them to a rival.',
      fix: `Publish the price per user and a worked team total, such as ${money(sym, price.value * 10)} a month for ten people.`,
      check: 'figure',
      sure: true,
    });
    return;
  }
}
