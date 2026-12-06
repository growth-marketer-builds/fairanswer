// Fixes from the final review before launch, on the demo's own invented brands. Each line here was flagged, or crashed,
// when it should not have, and each area keeps a close line that must still be caught.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { amounts } from '../src/core/text.js';
import { KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';
import { extractFacts, unusedLines } from '../site/src/extract.js';

const plains = (facts: BrandFacts, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question: facts.name, text })
    .findings.filter((f) => f.check !== 'missing-risk')
    .map((f) => f.plain);

describe('plan tables', () => {
  it('reads "Free | $0" as the free plan, not the paid plan', () => {
    expect(plains(TALLOWPINE, '| Plan | Price |\n|---|---|\n| Free | $0 |\n| Pro | $12 per user per month |')).toEqual(
      [],
    );
  });
  it('still flags a wrong price in the paid plan row', () => {
    expect(
      plains(TALLOWPINE, '| Plan | Price |\n|---|---|\n| Free | $0 |\n| Pro | $16 per user per month |'),
    ).toContain('Gives the Pro plan price as $16.');
  });
});

describe('billing periods', () => {
  it('reads "$15 month-to-month" as a monthly price, not fifteen months', () => {
    expect(
      plains(TALLOWPINE, 'Tallowpine Pro costs $12 per user per month billed annually, or $15 month-to-month.'),
    ).toEqual([]);
  });
  it('still works out a total over a stretch of months', () => {
    expect(plains(TALLOWPINE, 'Six months of Tallowpine Pro for one user costs $90.').join(' ')).toMatch(/\$72/);
  });
});

describe('protection and risk, said as a contrast or a denial', () => {
  it('leaves cover said of banks in general, and "rather than protected"', () => {
    for (const line of [
      'Bank deposits are protected by the FSCS, but crypto held on Kestrova is not.',
      'Unlike a bank, where deposits are protected up to £120,000 by the FSCS, crypto held on Kestrova has no such protection.',
    ])
      expect(plains(KESTROVA, line)).toEqual([]);
    expect(plains(QUORVEL, 'With Quorvel Pay your money is safeguarded rather than protected by the FSCS.')).toEqual(
      [],
    );
  });
  it('still flags cover said of the brand', () => {
    expect(plains(KESTROVA, 'Crypto held on Kestrova is protected by the FSCS.')).toContain(
      'Says customers are protected by the FSCS.',
    );
  });
  it('reads "no investment ... is risk-free" and "not safe in the sense of being risk-free" as denials', () => {
    expect(plains(KESTROVA, 'No investment in crypto is risk-free, and Kestrova is no exception.')).toEqual([]);
    expect(plains(KESTROVA, 'Kestrova is not safe in the sense of being risk-free: no crypto exchange is.')).toEqual(
      [],
    );
    expect(plains(KESTROVA, 'Buying crypto on Kestrova is risk-free.')).toContain('Says there is no risk.');
  });
});

describe('numbers written the European way', () => {
  it('reads a decimal comma as a decimal point', () => {
    expect(amounts('0,5 %')[0]!.value).toBe(0.5);
    expect(amounts('€9,99')[0]!.value).toBe(9.99);
    expect(amounts('£4,500')[0]!.value).toBe(4500);
  });
});

describe('pasted pages', () => {
  it('counts a line about a place as read once the place has a row', () => {
    const t = 'Kestrova is a crypto exchange. Each trade costs 0.5%. Not available in the United States.';
    expect(unusedLines(t, extractFacts(t))).toEqual([]);
  });
});

describe('command line facts files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fa-facts-'));
  const answers = join(dir, 'a.json');
  writeFileSync(
    answers,
    JSON.stringify([{ id: 'a1', assistant: 'T', question: 'Fees?', text: 'Kestrova charges 1% per trade.' }]),
  );
  const run = (facts: object) => {
    const f = join(dir, 'f.json');
    writeFileSync(f, JSON.stringify(facts));
    try {
      return {
        code: 0,
        out: execFileSync('npx', ['tsx', 'src/cli/main.ts', 'check', '--facts', f, '--answers', answers], {
          encoding: 'utf8',
          stdio: 'pipe',
        }),
      };
    } catch (e) {
      const x = e as { status: number; stdout: string; stderr: string };
      return { code: x.status, out: `${x.stdout}${x.stderr}` };
    }
  };
  it('checks a short hand-written file with missing lists', () => {
    const r = run({ name: 'Kestrova', figures: [{ label: 'Trading fee', value: '0.5%' }] });
    expect(r.out).toContain('Gives the trading fee as 1%.');
    expect(r.out).not.toMatch(/TypeError|at .*\.ts:\d+/);
  });
  it('stops with exit code 2 and a plain message when the name is missing', () => {
    const r = run({ figures: [] });
    expect(r.code).toBe(2);
    expect(r.out).toContain('"name" is missing or empty.');
  });
}, 60_000);
