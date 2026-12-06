import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { optionError } from '../src/cli/options.js';

const dir = mkdtempSync(join(tmpdir(), 'fa-cli-'));
const facts = join(dir, 'facts.json');
const none = join(dir, 'none.json');
const one = join(dir, 'one.json');
writeFileSync(facts, readFileSync('examples/software/facts.json'));
writeFileSync(none, '[]');
writeFileSync(
  one,
  JSON.stringify([{ assistant: 'A', question: 'q', text: 'Tallowpine has a free plan for teams of up to 5 people.' }]),
);

function run(...args: string[]) {
  const r = spawnSync('npx', ['tsx', 'src/cli/main.ts', ...args], { encoding: 'utf8', cwd: process.cwd() });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe('command line options', () => {
  it('accepts the three real levels and nothing else', () => {
    for (const v of ['high', 'medium', 'low']) expect(optionError('check', { 'fail-on': v })).toBeNull();
    for (const v of ['High', 'hgih', 'true', '', 'critical'])
      expect(optionError('check', { 'fail-on': v })).toMatch(/--fail-on/);
  });
  it('rejects unknown flags and flags with no value', () => {
    expect(optionError('check', { fail: 'high' })).toMatch(/Unknown option --fail/);
    expect(optionError('ask', { 'fail-on': 'high' })).toMatch(/Unknown option/);
    expect(optionError('check', { facts: 'true' })).toMatch(/needs a value/);
  });
});

describe('fairanswer check', () => {
  it('exits 2 on an unknown --fail-on before any report', () => {
    const r = run('check', '--facts', facts, '--answers', one, '--fail-on', 'High');
    expect(r.code).toBe(2);
    expect(r.out).not.toMatch(/answers checked/);
    expect(r.err).toMatch(/--fail-on must be one of/);
  });
  it('exits 2 when there are no answers, and says so', () => {
    const r = run('check', '--facts', facts, '--answers', none, '--fail-on', 'high');
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/No answers to check/);
    expect(r.out).not.toMatch(/0 answers checked/);
  });
  it('still exits 0 on a clean answer', () => {
    const r = run('check', '--facts', facts, '--answers', one, '--fail-on', 'high');
    expect(r.code).toBe(0);
  });
});
