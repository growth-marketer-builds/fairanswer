import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { sensibleDate } from '../src/core/dates.js';
import type { BrandFacts } from '../src/core/types.js';

const dir = mkdtempSync(join(tmpdir(), 'fa-limits-'));
const facts = join(dir, 'facts.json');
writeFileSync(facts, readFileSync('examples/software/facts.json'));
const good = { assistant: 'B', question: 'q2', text: 'Tallowpine has a free plan for teams of up to 5 people.' };

function file(name: string, data: unknown): string {
  const p = join(dir, name);
  writeFileSync(p, typeof data === 'string' ? data : JSON.stringify(data));
  return p;
}
function run(answers: string) {
  const r = spawnSync('npx', ['tsx', 'src/cli/main.ts', 'check', '--facts', facts, '--answers', answers], {
    encoding: 'utf8',
    cwd: process.cwd(),
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe('blank answers on the command line', () => {
  it('hands a blank answer back as not checked and does not count it', () => {
    const r = run(file('blank.json', [{ assistant: 'A', question: 'q', text: '  ​ ' }, good]));
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/1 answer checked, 1 empty and not checked/);
    expect(r.out).toMatch(/\[Not checked\] A \| q\n {2}The answer is empty/);
  });
  it('exits 2 when every answer is blank', () => {
    const r = run(file('allblank.json', [{ assistant: 'A', question: 'q', text: '   ' }]));
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/Every answer .* is empty/);
    expect(r.out).not.toMatch(/answers? checked/);
  });
});

describe('bad entries and big input on the command line', () => {
  it('gives a one-line error and exit 2 for a null entry or a wrong type', () => {
    for (const data of [[null, good], ['str'], [{ ...good, text: { a: 1 } }], [{ ...good, question: null }]]) {
      const r = run(file('bad.json', data));
      expect(r.code).toBe(2);
      expect(r.err).toMatch(/^The answers file has a problem: entry \d/);
      expect(r.err.trim().split('\n')).toHaveLength(1);
    }
  });
  it('refuses one answer over 200,000 characters', () => {
    const r = run(file('long.json', [{ ...good, text: 'a '.repeat(100_001) }]));
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/longer than 200,000 characters/);
  });
  it('refuses a file over 5 MB', () => {
    const r = run(file('huge.json', ' '.repeat(5 * 1024 * 1024 + 1)));
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/larger than 5 MB/);
  });
});

describe('check dates in a brand file', () => {
  it('accepts real days from 2000 to next year only', () => {
    const now = new Date('2026-12-06T10:00:00Z');
    for (const d of ['2000-01-01', '2026-12-06', '2027-12-31']) expect(sensibleDate(d, now)).toBe(true);
    for (const d of ['9999-12-31', '0001-01-01', '1999-12-31', '2028-01-01', '2026-02-30', 'tomorrow'])
      expect(sensibleDate(d, now)).toBe(false);
  });
});

describe('quotes', () => {
  it('never start with a stray "> "', () => {
    const f = JSON.parse(readFileSync('examples/software/facts.json', 'utf8')) as BrandFacts;
    const r = check(f, [
      {
        id: 'a1',
        assistant: 'A',
        question: 'q',
        text: 'Intro.\n> Tallowpine has a free plan for teams of up to 50 people.',
      },
    ]);
    const quotes = r.results.flatMap((x) => [...x.findings.map((y) => y.quote), ...(x.unchecked ?? [])]);
    expect(quotes.length).toBeGreaterThan(0);
    for (const q of quotes) expect(q).not.toMatch(/^\s*>/);
  });
});
