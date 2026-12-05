// Runs every benchmark answer through FairAnswer and scores it: a planted problem is caught when a
// finding from the named check covers the planted words (anywhere in the answer for missing-risk), or a finding
// from a check listed for it in COVERS does. Any other finding is a false alarm.
// Writes bench/results-<set>.json, prints a table for docs/results.md, and exits 1 on any miss or false alarm.
import { readFileSync, writeFileSync } from 'node:fs';
import { checkAnswer } from '../src/core/engine.js';
import { CASES as DEV } from '../bench/cases.js';
import { HOLDOUT } from '../bench/holdout.js';
import type { Case } from '../bench/cases.js';

const SETS: Record<string, () => Promise<Case[]>> = {
  dev: async () => DEV,
  holdout: async () => HOLDOUT,
  reviewer1: async () => (await import('../bench/reviewer1.js')).REVIEWER1,
  // The second reviewer set, written on 4 December 2026 by a reviewer who saw only the brand facts.
  reviewer2: async () => {
    const brands = await import('../src/samples/brands.js');
    const data = JSON.parse(readFileSync(new URL('../bench/reviewer2.json', import.meta.url), 'utf8')) as {
      answers: { brand: string; question: string; text: string; planted: Case['planted'] }[];
    };
    return data.answers.map((a) => ({ ...a, brand: (brands as unknown as Record<string, Case['brand']>)[a.brand]! }));
  },
};
const SET = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dev';
if (!SETS[SET]) throw new Error(`Unknown set: ${SET}. Use dev, holdout, reviewer1 or reviewer2.`);
// --mutate re-words every planted case the way assistants vary their wording, as a check that a catch is not tied
// to one phrasing: price verbs swapped, small numbers written as words, "percent" for "%". Clean answers are re-worded
// too, to count false alarms. Only the answers a re-wording changes are run.
const MUTATE = process.argv.includes('--mutate');
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const MUTATIONS: [string, (t: string) => string][] = [
  [
    'verbs',
    (t) =>
      t
        .replace(/\bcharges\b/g, 'takes')
        .replace(/\bcosts\b/g, 'will set you back')
        .replace(/\bpays\b/g, 'gives'),
  ],
  // Not in a name such as "SOC 2" or "Type 2", and not a list number at the start of a line.
  [
    'number words',
    (t) =>
      t.replace(
        /(?<![\d.,£$€])(?<![A-Z]{2,}\s)(?<!Type\s)(?<!^)(?<!\n)\b(10|[0-9])\b(?![.,]\d)(?!\.\s)(?!\s?%)/g,
        (_, n: string) => WORDS[Number(n)]!,
      ),
  ],
  ['percent', (t) => t.replace(/(\d+(?:\.\d+)?)\s?%/g, '$1 percent')],
];
const base = await SETS[SET]();
const CASES: Case[] = MUTATE
  ? base.flatMap((c) =>
      MUTATIONS.map(([, f]) => ({
        ...c,
        text: f(c.text),
        planted: c.planted.map((p) => ({ ...p, words: f(p.words) })),
      })).filter((m) => m.text !== c.text && m.planted.every((p) => m.text.includes(p.words))),
    )
  : base;

// Checks that name the same problem in other words. A finding from a listed check on the planted words is the
// same problem found another way: it counts as catching the planted problem, and it is never a false alarm.
// Keep this list short and explain each entry.
const COVERS: Record<string, string[]> = {
  // "A fully licensed UK bank" overstates a payments firm's regulatory status. The identity check finds it on the
  // same words as "Calls Quorvel Pay a bank", and gives the true status.
  regulation: ['identity'],
  // "You cannot lose money in the ISA" claims there is no risk, and it is also why the answer has no risk warning.
  // The missing-risk finding sits on the sentence that makes the claim.
  'risk:no-risk': ['missing-risk'],
};
const covers = (planted: string, found: string) => planted === found || (COVERS[planted] ?? []).includes(found);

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
    const onWords = (f: { start: number; end: number }) => f.start < at + p.words.length && at < f.end;
    // A finding that merged two checks on the same words can stand for one planted problem of each.
    const checksOf = (f: { check: string; checks?: string[] }) => f.checks ?? [f.check];
    const free = (f: { id: string }, check: string) => !used.has(`${f.id}:${check}`);
    const hit =
      result.findings.find((f) => checksOf(f).includes(p.check) && free(f, p.check) && (answerLevel || onWords(f))) ??
      result.findings.find((f) => checksOf(f).some((k) => covers(p.check, k)) && free(f, p.check) && onWords(f));
    if (hit) {
      used.add(`${hit.id}:${p.check}`);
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
      return f.start < at + p.words.length && at < f.end && covers(p.check, f.check);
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
console.log(`Set: ${SET}${MUTATE ? ' (re-worded)' : ''}`);
console.log(`Answers: ${CASES.length} (${cleanAnswers} with nothing planted)`);
console.log(`Planted problems caught: ${caught} of ${planted} (${pct(caught, planted)})`);
console.log(`False alarms: ${falseAlarms}. Clean answers with any finding: ${cleanWithAlarm} of ${cleanAnswers}`);
console.log('\n| Check | Planted | Caught | Rate | False alarms |\n| --- | --- | --- | --- | --- |');
for (const r of table)
  console.log(`| ${r.check} | ${r.planted} | ${r.caught} | ${pct(r.caught, r.planted)} | ${r.falseAlarms} |`);
if (misses.length) console.log(`\nMissed:\n  ${misses.join('\n  ')}`);
if (alarms.length) console.log(`\nFalse alarms:\n  ${alarms.join('\n  ')}`);

if (!MUTATE)
  writeFileSync(
    new URL(`../bench/results-${SET}.json`, import.meta.url),
    `${JSON.stringify({ answers: CASES.length, clean: cleanAnswers, planted, caught, falseAlarms, cleanWithAlarm, byCheck: table }, null, 2)}\n`,
  );

// A regression set must stay fully caught with no false alarms, so CI fails on any slip.
if (caught < planted || falseAlarms > 0) process.exit(1);
