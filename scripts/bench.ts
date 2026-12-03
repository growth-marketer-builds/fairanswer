// Runs every benchmark answer through AnswerProof and scores it: a planted problem is caught when a
// finding from the named check covers the planted words (anywhere in the answer for missing-risk). Any other finding is a false alarm.
// Writes bench/results.json and prints a table for docs/results.md.
import { writeFileSync } from 'node:fs';
import { checkAnswer } from '../src/core/engine.js';
import { CASES as DEV } from '../bench/cases.js';
import { HOLDOUT } from '../bench/holdout.js';
import type { Case } from '../bench/cases.js';

const SETS: Record<string, () => Promise<Case[]>> = {
  dev: async () => DEV,
  holdout: async () => HOLDOUT,
  blind: async () => (await import('../bench/blind.js')).BLIND,
};
const SET = process.argv[2] ?? 'dev';
if (!SETS[SET]) throw new Error(`Unknown set: ${SET}. Use dev, holdout or blind.`);
const CASES = await SETS[SET]();

interface Row {
  check: string;
  planted: number;
  caught: number;
  falseAlarms: number;
}

const rows = new Map<string, Row>();
const row = (check: string) => {
  const key = check.startsWith('risk:') ? 'risky-claim' : check;
  const r = rows.get(key) ?? { check: key, planted: 0, caught: 0, falseAlarms: 0 };
  rows.set(key, r);
  return r;
};

let planted = 0;
let caught = 0;
let falseAlarms = 0;
let cleanAnswers = 0;
let cleanWithAlarm = 0;
const misses: string[] = [];
const alarms: string[] = [];

CASES.forEach((c, i) => {
  const result = checkAnswer(c.brand, { id: `c${i}`, assistant: 'Bench', question: c.question, text: c.text });
  const used = new Set<string>();
  for (const p of c.planted) {
    planted++;
    row(p.check).planted++;
    const at = c.text.indexOf(p.words);
    if (at < 0) throw new Error(`Case ${i}: planted words not in text: ${p.words}`);
    // "No risk mentioned" is about the whole answer, so it counts wherever in the answer it is pinned.
    const answerLevel = p.check === 'missing-risk';
    const hit = result.findings.find((f) => f.check === p.check && !used.has(f.id) && (answerLevel || (f.start < at + p.words.length && at < f.end)));
    if (hit) {
      used.add(hit.id);
      caught++;
      row(p.check).caught++;
    } else {
      misses.push(`${c.brand.name} | ${c.question} | ${p.check} | ${p.words}`);
    }
  }
  for (const f of result.findings) {
    if (used.has(f.id)) continue;
    // A second finding on a planted problem from another check is not a false alarm if it is also true.
    const overlapsPlanted = c.planted.some((p) => {
      const at = c.text.indexOf(p.words);
      return f.start < at + p.words.length && at < f.end && p.check === f.check;
    });
    if (overlapsPlanted) continue;
    falseAlarms++;
    row(f.check).falseAlarms++;
    alarms.push(`${c.brand.name} | ${c.question} | ${f.check} | ${f.quote}`);
  }
  if (!c.planted.length) {
    cleanAnswers++;
    if (result.findings.length) cleanWithAlarm++;
  }
});

const table = [...rows.values()].sort((a, b) => a.check.localeCompare(b.check));
const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : 'n/a');
console.log(`Set: ${SET}`);
console.log(`Answers: ${CASES.length} (${cleanAnswers} with nothing planted)`);
console.log(`Planted problems caught: ${caught} of ${planted} (${pct(caught, planted)})`);
console.log(`False alarms: ${falseAlarms}. Clean answers with any finding: ${cleanWithAlarm} of ${cleanAnswers}`);
console.log('\n| Check | Planted | Caught | Rate | False alarms |\n| --- | --- | --- | --- | --- |');
for (const r of table) console.log(`| ${r.check} | ${r.planted} | ${r.caught} | ${pct(r.caught, r.planted)} | ${r.falseAlarms} |`);
if (misses.length) console.log(`\nMissed:\n  ${misses.join('\n  ')}`);
if (alarms.length) console.log(`\nFalse alarms:\n  ${alarms.join('\n  ')}`);

writeFileSync(
  new URL(`../bench/results-${SET}.json`, import.meta.url),
  `${JSON.stringify({ answers: CASES.length, clean: cleanAnswers, planted, caught, falseAlarms, cleanWithAlarm, byCheck: table }, null, 2)}\n`,
);
