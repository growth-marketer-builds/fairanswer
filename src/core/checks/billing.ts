// A plan sold at two prices, one billed yearly and one billed monthly: an answer that quotes the yearly-billed price as
// the plain monthly price, then says yearly billing saves more, leaves customers expecting to pay less than they will.
// Added after a test on real assistant answers, 5 December 2026.
import { amounts, type Span } from '../text.js';
import { type Ctx, add } from './context.js';
import { same } from './figure-reading.js';

const YEARLY =
  /\b(?:billed|paid|pay)\s+(?:yearly|annually)\b|\b(?:annual|yearly)\s+(?:billing|plan|payment|subscription)\b/i;
const MONTHLY = /\b(?:billed|paid|pay)\s+monthly\b|\bmonthly\s+(?:billing|payment|subscription)\b/i;
const BILLING =
  /\s*,?\s*\(?\s*(?:billed|paid)\s+(?:yearly|annually|monthly)\s*\)?|\s*\(?\s*(?:annual|yearly|monthly)\s+billing\s*\)?/gi;
// "Annual billing can offer savings of up to 20%", "save 20% by paying yearly", "cheaper if billed annually".
const SAVES_MORE = new RegExp(
  String.raw`\b(?:annual|yearly)\s+(?:billing|plans?|subscriptions?|payments?)\b[^.]{0,60}\b(?:saves?|savings?|cheaper|discount|less|off)\b` +
    String.raw`|\b(?:save|savings?|discount|cheaper|less)\b[^.]{0,40}\b(?:billed|paid|pay(?:ing)?)\s+(?:annually|yearly)\b` +
    String.raw`|\b(?:billed|paid|pay(?:ing)?)\s+(?:annually|yearly)\b[^.]{0,40}\b(?:saves?|savings?|cheaper|discount|less|off)\b`,
  'i',
);

export function checkBillingSaving(ctx: Ctx, all: Span[]): void {
  if (!all.some((s) => SAVES_MORE.test(s.text))) return;
  const figs = ctx.facts.figures;
  for (const y of figs) {
    if (!YEARLY.test(`${y.label} ${y.note}`)) continue;
    const plan = y.label.replace(BILLING, '').trim();
    const m = figs.find(
      (g) => g !== y && MONTHLY.test(`${g.label} ${g.note}`) && g.label.replace(BILLING, '').trim() === plan,
    );
    const yv = amounts(y.value).find((a) => a.unit === 'money');
    const mv = m && amounts(m.value).find((a) => a.unit === 'money');
    if (!yv || !mv || mv.value <= yv.value) continue;
    const word = plan.split(/\s+/)[0]!;
    const said = all.find(
      (s) =>
        new RegExp(`\\b${word}\\b`, 'i').test(s.text) &&
        amounts(s.text).some((a) => a.unit === 'money' && same(a, yv)) &&
        !amounts(s.text).some((a) => a.unit === 'money' && same(a, mv)) &&
        !/\b(?:annual(?:ly)?|yearly|a\s+year|per\s+year)\b/i.test(s.text),
    );
    if (!said) continue;
    const name = plan.replace(/\s+(?:price|pricing|cost)$/i, '');
    add(ctx, said, {
      kind: 'wrong-fact',
      severity: 'medium',
      plain: `Gives ${yv.raw}, the ${name} price billed yearly, as the monthly price, and says yearly billing saves more. Billed monthly it is ${mv.raw}.`,
      fact: `${y.note || `${y.label}: ${y.value}.`} ${m!.note || `${m!.label}: ${m!.value}.`}`.trim(),
      why: 'Customers who pay monthly expect the lower price and find a higher one at checkout.',
      fix: `Show the ${name} price billed monthly and billed yearly side by side, each labelled, so assistants quote the right one.`,
      check: 'figure',
    });
  }
}
