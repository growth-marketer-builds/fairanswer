// FairAnswer on the command line, for checking answers on a schedule.
//
//   fairanswer ask   --facts facts.json --questions questions.txt --out answers.json
//   fairanswer check --facts facts.json --answers answers.json [--out report-folder] [--fail-on high]
//
// "ask" reads API keys from ANTHROPIC_API_KEY, OPENAI_API_KEY and GEMINI_API_KEY, and asks every
// question with every key it finds. "check" prints a summary and, with --out, writes the Word report,
// a spreadsheet, the FAQ page and the full results as JSON.
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { check, plainText } from '../core/engine.js';
import { DISCLAIMER, SEVERITY_LABELS } from '../core/types.js';
import type { Answer, BrandFacts, Severity } from '../core/types.js';
import { ask, PROVIDERS } from '../ask.js';
import { optionError } from './options.js';

const HELP = `FairAnswer: see what AI assistants tell your customers about you.

Usage:
  fairanswer ask   --facts facts.json --questions questions.txt --out answers.json
  fairanswer check --facts facts.json --answers answers.json [--out folder] [--fail-on high|medium|low]

facts.json      Your brand facts. See examples/facts.json.
questions.txt   One question per line.
answers.json    A list of { "assistant", "question", "text" }.

ask uses whichever of ANTHROPIC_API_KEY, OPENAI_API_KEY and GEMINI_API_KEY are set.
--fail-on       Exit with code 1 when a problem this serious or worse is found, for CI.
Exit codes: 0 fine, 1 a problem at the --fail-on level or worse, 2 bad options, a missing or unreadable file, or no answers to check.
`;

function args(argv: string[]) {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('--')) out[a.slice(2)] = argv[i + 1] && !argv[i + 1]!.startsWith('--') ? argv[++i]! : 'true';
  }
  return out;
}

function need(opts: Record<string, string>, key: string): string {
  const v = opts[key];
  if (!v) {
    console.error(`Missing --${key}.\n\n${HELP}`);
    process.exit(2);
  }
  return v;
}

/** The biggest file and the longest single answer the command line will read. Bigger input can take minutes. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ANSWER_CHARS = 200_000;

/** Reads a file, or stops with a plain message instead of a stack trace. */
function readText(path: string): string {
  try {
    if (statSync(path).size > MAX_FILE_BYTES) {
      console.error(`${path} is larger than 5 MB. Split it into smaller files and check them one at a time.`);
      process.exit(2);
    }
    return readFileSync(path, 'utf8');
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    console.error(code === 'ENOENT' ? `Cannot find ${path}.` : `Cannot read ${path}: ${(e as Error).message}`);
    process.exit(2);
  }
}

function badAnswers(msg: string): never {
  console.error(`The answers file has a problem: ${msg}`);
  process.exit(2);
}

function readJson<T>(path: string): T {
  const text = readText(path);
  try {
    return JSON.parse(text) as T;
  } catch (e) {
    console.error(`${path} is not valid JSON: ${(e as Error).message}`);
    process.exit(2);
  }
}

/**
 * A facts file written by hand may leave out lists and words. Missing lists are empty and missing words come from
 * the name or label, so a short file still checks; a file with no brand name, or a fact with no label or value,
 * stops with exit code 2 and says why, rather than a stack trace that a weekly run would read as a finding.
 */
function readFacts(path: string): BrandFacts {
  const raw = readJson<Record<string, unknown>>(path);
  const bad = (why: string): never => {
    console.error(`${path} is not a facts file FairAnswer can use: ${why}`);
    process.exit(2);
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) bad('it should be one JSON object.');
  if (typeof raw.name !== 'string' || !raw.name.trim()) bad('"name" is missing or empty.');
  const list = (k: string): Record<string, unknown>[] => {
    const v = raw[k] ?? [];
    if (!Array.isArray(v)) bad(`"${k}" should be a list.`);
    return (v as unknown[]).map((x, i) =>
      x && typeof x === 'object' && !Array.isArray(x)
        ? (x as Record<string, unknown>)
        : bad(`item ${i + 1} of "${k}" should be an object.`),
    );
  };
  const words = (v: unknown, fallback: string): string[] =>
    Array.isArray(v) ? v.filter((w): w is string => typeof w === 'string' && !!w.trim()) : [fallback];
  const text = (v: unknown): string => (typeof v === 'string' ? v : '');
  const figures = list('figures').map((f, i) => {
    if (!text(f.label).trim() || !text(f.value).trim()) bad(`figure ${i + 1} needs a "label" and a "value".`);
    const label = text(f.label);
    return { ...f, label, value: text(f.value), note: text(f.note), terms: words(f.terms, label.toLowerCase()) };
  });
  const strings = (k: string): string[] => {
    const v = raw[k] ?? [];
    if (!Array.isArray(v)) bad(`"${k}" should be a list.`);
    return (v as unknown[]).filter((w): w is string => typeof w === 'string');
  };
  return {
    ...(raw as object),
    name: (raw.name as string).trim(),
    aliases: strings('aliases'),
    domain: text(raw.domain),
    category: (text(raw.category) || 'other') as BrandFacts['category'],
    risky: raw.risky === true,
    riskNote: text(raw.riskNote),
    regulation: list('regulation').map((r) => ({
      ...r,
      regulator: text(r.regulator),
      market: text(r.market),
      note: text(r.note),
    })) as BrandFacts['regulation'],
    protection: list('protection').map((p) => ({
      ...p,
      scheme: text(p.scheme),
      covers: p.covers === true,
      note: text(p.note),
    })) as BrandFacts['protection'],
    products: list('products').map((p) => ({
      ...p,
      name: text(p.name),
      terms: words(p.terms, text(p.name).toLowerCase()),
      offered: p.offered !== false,
      note: text(p.note),
    })) as BrandFacts['products'],
    markets: list('markets').map((m) => ({
      ...m,
      market: text(m.market),
      terms: words(m.terms, text(m.market)),
      available: m.available !== false,
      note: text(m.note),
    })) as BrandFacts['markets'],
    figures: figures as BrandFacts['figures'],
    competitors: strings('competitors'),
    asOf: text(raw.asOf),
  } as BrandFacts;
}

const ENV: Record<string, string> = {
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  google: 'GEMINI_API_KEY',
};

async function runAsk(opts: Record<string, string>) {
  const facts = readFacts(need(opts, 'facts'));
  const questions = readText(need(opts, 'questions'))
    .split(/\r?\n/)
    .map((q) => q.trim())
    .filter(Boolean);
  const providers = PROVIDERS.filter((p) => process.env[ENV[p.id]!]);
  if (!providers.length) {
    console.error('Set at least one of ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY.');
    process.exit(2);
  }
  const answers: Answer[] = [];
  for (const p of providers) {
    const model = process.env[`${p.id.toUpperCase()}_MODEL`] ?? p.model;
    for (const q of questions) {
      try {
        const text = await ask(p.id, process.env[ENV[p.id]!]!, model, q);
        answers.push({ id: `a${answers.length + 1}`, assistant: `${p.name} ${model}`, question: q, text });
        console.log(`${p.name}: ${q}`);
      } catch (e) {
        console.error(`${p.name} could not answer "${q}": ${(e as Error).message}`);
      }
    }
  }
  writeFileSync(need(opts, 'out'), `${JSON.stringify(answers, null, 2)}\n`);
  console.log(`Saved ${answers.length} answers about ${facts.name}.`);
}

async function runCheck(opts: Record<string, string>) {
  const facts = readFacts(need(opts, 'facts'));
  const raw = readJson<Partial<Answer>[]>(need(opts, 'answers'));
  if (!Array.isArray(raw) || raw.length === 0) {
    // Nothing to check must never look like a pass, or a weekly run goes green when asking failed.
    console.error(`No answers to check in ${opts.answers}. Nothing was checked, so this is not a pass.`);
    process.exit(2);
  }
  const answers: Answer[] = raw.map((a, i) => {
    const n = i + 1;
    if (!a || typeof a !== 'object' || Array.isArray(a))
      badAnswers(`entry ${n} is not an answer. Each entry needs "assistant", "question" and "text".`);
    for (const key of ['id', 'assistant', 'question', 'text'] as const)
      if (a[key] !== undefined && typeof a[key] !== 'string') badAnswers(`entry ${n} has a "${key}" that is not text.`);
    if ((a.text ?? '').length > MAX_ANSWER_CHARS)
      badAnswers(`entry ${n} is longer than 200,000 characters. Shorten the answer and try again.`);
    return {
      id: a.id ?? `a${n}`,
      assistant: a.assistant ?? `Assistant ${n}`,
      question: a.question ?? '',
      text: a.text ?? '',
    };
  });
  const blank = answers.filter((a) => !plainText(a.text).trim()).length;
  if (blank === answers.length) {
    console.error(`Every answer in ${opts.answers} is empty. Nothing was checked, so this is not a pass.`);
    process.exit(2);
  }
  const r = check(facts, answers);
  const t = r.totals;
  console.log(
    `${facts.name}: ${t.answers - blank} ${t.answers - blank === 1 ? 'answer' : 'answers'} checked${blank ? `, ${blank} empty and not checked` : ''}, named in ${t.mentionedIn}, website cited in ${t.citedIn}.`,
  );
  console.log(`${t.bySeverity.high} must fix, ${t.bySeverity.medium} should fix, ${t.bySeverity.low} to check.\n`);
  // Most serious first, the same order as the Word report.
  const rank = { high: 0, medium: 1, low: 2 } as const;
  const all = r.results.flatMap((res) => res.findings.map((f) => ({ res, f })));
  all.sort((a, b) => rank[a.f.severity] - rank[b.f.severity]);
  for (const { res, f } of all) {
    console.log(
      `[${SEVERITY_LABELS[f.severity]}] ${res.answer.assistant} | ${res.answer.question}\n  ${f.plain}${f.fact ? `\n  Your facts: ${f.fact}` : ''}${f.fix ? `\n  Fix: ${f.fix}` : ''}\n`,
    );
  }
  // Lines no fact covers are named, never passed as fine.
  for (const res of r.results)
    for (const t of res.unchecked ?? [])
      if (t === '(empty answer)')
        console.log(`[Not checked] ${res.answer.assistant} | ${res.answer.question}\n  The answer is empty.\n`);
      else
        console.log(
          `[Not checked] ${res.answer.assistant} | ${res.answer.question}\n  No fact covers this line: ${t}\n`,
        );
  if (opts.out) {
    const dir = opts.out;
    mkdirSync(dir, { recursive: true });
    const { toCsv, faqHtml, reportDocument } = await import('../export/report.js');
    const { Packer } = await import('docx');
    writeFileSync(join(dir, 'results.json'), `${JSON.stringify(r, null, 2)}\n`);
    writeFileSync(join(dir, 'findings.csv'), `﻿${toCsv(r)}`);
    writeFileSync(join(dir, 'faq.html'), faqHtml(r));
    writeFileSync(join(dir, 'report.docx'), await Packer.toBuffer(reportDocument(r)));
    console.log(`Wrote results.json, findings.csv, faq.html and report.docx to ${dir}.`);
  }
  console.log(`\n${DISCLAIMER}`);
  const order: Severity[] = ['low', 'medium', 'high'];
  const fail = opts['fail-on'] as Severity | undefined;
  if (fail) {
    const worst = r.results.flatMap((x) => x.findings).some((f) => order.indexOf(f.severity) >= order.indexOf(fail));
    if (worst) process.exit(1);
  }
}

const [cmd, ...rest] = process.argv.slice(2);
const opts = args(rest);
const bad = optionError(cmd ?? '', opts);
if (bad) {
  console.error(`${bad}\n\n${HELP}`);
  process.exit(2);
}
if (cmd === 'ask') await runAsk(opts);
else if (cmd === 'check') await runCheck(opts);
else {
  console.log(HELP);
  process.exit(cmd ? 2 : 0);
}
