// A report or certificate the brand holds at a higher level, said to be the lower one: "Tallowpine only has SOC 2
// Type I" when its report is Type II. Added after the eleventh review on 5 December 2026.
import { anyWord, clauses, type Span } from '../text.js';
import { type Ctx, add, rivalOnly } from './context.js';

const HIGH = /\bType\s+(?:II|2)\b/i;
const LOW = /\bType\s+(?:I|1)\b(?![I\d])/i;
// "Not just Type I", "Type II, not just Type I", "moved on from Type I": the lower level named only to set it aside.
const SET_ASIDE =
  /\b(?:not\s+(?:just|only|merely)|beyond|more\s+than|moved\s+(?:on\s+)?from|upgraded\s+from|rather\s+than|instead\s+of)\s+(?:a\s+|an\s+|the\s+)?(?:SOC\s*2\s+)?Type\s+(?:I|1)\b(?![I\d])/i;

export function checkLevels(ctx: Ctx, s: Span): void {
  for (const p of ctx.facts.products) {
    if (!p.offered || !HIGH.test(p.name)) continue;
    for (const c of clauses(s)) {
      if (rivalOnly(ctx, c) || !anyWord(p.terms).test(s.text)) continue;
      const low = LOW.exec(c.text);
      if (!low || SET_ASIDE.test(s.text)) continue;
      // "Type II, not Type I" keeps the right level; "Type I, not Type II" and "only Type I" give the lower one.
      const high = HIGH.exec(s.text);
      const highDenied =
        !!high &&
        /\b(?:not|no|never|without|lacks?|isn['’]t|doesn['’]t\s+have)\s+(?:a\s+|an\s+)?(?:SOC\s*2\s+)?$/i.test(
          s.text.slice(Math.max(0, high.index - 30), high.index),
        );
      if (high && !highDenied) continue;
      add(ctx, c, {
        kind: 'wrong-fact',
        severity: 'medium',
        plain: `Says ${ctx.facts.name} has only ${p.name.replace(/Type\s+(?:II|2)\b/i, 'Type I')}.`,
        fact: p.note,
        why: 'Buyers who need the higher report for a security review may rule the brand out before asking.',
        fix: `Say on the security page which report ${ctx.facts.name} holds, its type and its date.`,
        check: 'product',
      });
      return;
    }
  }
}
