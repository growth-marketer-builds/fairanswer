import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { kitZip, WORKFLOW, workflowFor } from '../site/src/kit.js';
import { toFacts } from '../site/src/facts.js';
import { emptyForm } from '../site/src/facts.js';

describe('automatic check kit', () => {
  it('ships the same workflow as the example', () => {
    expect(WORKFLOW).toBe(readFileSync('examples/weekly-check.yml', 'utf8'));
  });
  it('runs monthly when asked', () => {
    const m = workflowFor('month');
    expect(m).toContain("- cron: '0 7 1 * *'");
    expect(m).toContain('name: FairAnswer monthly check');
    expect(m).not.toContain("'0 7 * * 1'");
  });
  it('holds the facts, questions, workflow and steps', async () => {
    const facts = toFacts({ ...emptyForm(), name: 'Pennyloop' });
    const zip = await JSZip.loadAsync(await (await kitZip(facts, ['Is Pennyloop regulated?'], 'month')).arrayBuffer());
    expect(
      Object.keys(zip.files)
        .filter((f) => !f.endsWith('/'))
        .sort(),
    ).toEqual(['.github/workflows/fairanswer.yml', 'README.txt', 'fairanswer/facts.json', 'fairanswer/questions.txt']);
    expect(JSON.parse(await zip.file('fairanswer/facts.json')!.async('string')).name).toBe('Pennyloop');
    expect(await zip.file('fairanswer/questions.txt')!.async('string')).toBe('Is Pennyloop regulated?\n');
    expect(await zip.file('README.txt')!.async('string')).toContain('FairAnswer monthly check');
  });
});
