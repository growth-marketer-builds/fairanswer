import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { DEMOS } from '../site/src/demo.js';
import { applyFixes, askAgain, fixSource, readPage, retest, withPage } from '../site/src/fix-source.js';

// Made-up brands. Fix the source points at the line on the brand's own page behind a wrong answer, drafts a line to
// put there, and re-tests the fixed page with the same reader the tool uses for a pasted page.
const page = [
  'Larkspur Doc books video GP appointments.',
  '',
  '| Option | Price |',
  '|---|---|',
  '| Single video GP appointment | £29 |',
  '',
  'A single appointment used to be £35 until September.',
  '',
  "## What we don't offer",
  '- No therapy (coming soon)',
  '- FSCS: no',
].join('\n');
const facts = readPage(page, 'Larkspur Doc');
const ask = (text: string, question = 'How much is Larkspur Doc?') => check(facts, [{ id: 'a', assistant: 'ChatGPT', question, text }]);

describe('the line behind a mistake', () => {
  it('points at an old price still on the page, and puts the current price first', () => {
    const [fix] = fixSource(page, facts, ask('Larkspur Doc appointments cost £35 each.'));
    expect(fix!.status).toBe('old-value');
    expect(fix!.line!.text).toContain('£35');
    expect(fix!.draft).toMatch(/^The Larkspur Doc single video GP appointment price is £29/);
    expect(fix!.draft).toContain('until September');
  });
  it('calls a denial with "coming soon" in a list item easy to misread, and the draft takes its place', () => {
    const fixes = fixSource(page, facts, ask('Larkspur Doc offers therapy sessions by video.', 'Does Larkspur Doc offer therapy?'));
    const fix = fixes.find((f) => /therapy/.test(f.fact))!;
    expect(fix.status).toBe('unclear');
    expect(applyFixes(page, [fix])).not.toContain('coming soon');
  });
  it('says a fact the page never gives is missing, and adds it', () => {
    const bare = 'Larkspur Doc books video GP appointments.';
    const f = { ...facts, products: [...facts.products, { name: 'a sick note service', terms: ['sick note', 'sick notes'], offered: false, note: 'Larkspur Doc does not issue sick notes.' }] };
    const r = check(f, [{ id: 'a', assistant: 'ChatGPT', question: 'Does Larkspur Doc do sick notes?', text: 'Larkspur Doc offers sick notes.' }]);
    const fix = fixSource(bare, f, r).find((x) => /sick notes/.test(x.fact))!;
    expect(fix.status).toBe('missing');
    expect(applyFixes(bare, [fix])).toContain('Larkspur Doc does not issue sick notes.');
  });
});

describe('the re-test', () => {
  it('passes when the fixed page states each fact, and loses nothing else', () => {
    const r = ask('Larkspur Doc appointments cost £35 each, and therapy is available. Your money is protected by the FSCS.');
    const t = retest(page, facts, fixSource(page, facts, r));
    expect(t.fixes.length).toBeGreaterThan(1);
    expect(t.fixes.every((f) => f.confirmed)).toBe(true);
    expect(t.lost).toEqual([]);
  });
  it('fails a draft that does not state the fact', () => {
    const r = ask('Larkspur Doc appointments cost £35 each.');
    const [fix] = fixSource(page, facts, r);
    const t = retest(page, facts, [{ ...fix!, draft: 'A single appointment costs £35.' }]);
    expect(t.fixes[0]!.confirmed).toBe(false);
  });
  it('passes on every sample page', () => {
    for (const d of DEMOS.filter((x) => x.page)) {
      const t = retest(d.page!, d.facts, fixSource(d.page!, d.facts, check(d.facts, d.answers)));
      expect(t.fixes.length).toBeGreaterThan(0);
      expect(t.fixes.every((f) => f.confirmed)).toBe(true);
      expect(t.lost).toEqual([]);
    }
  });
});

describe('asking again with the fixed page', () => {
  it('asks each question with the page as the only source, before and after, and counts the problems', async () => {
    const r = ask('Larkspur Doc appointments cost £35 each.');
    const fixes = fixSource(page, facts, r);
    const fixed = applyFixes(page, fixes);
    const asked: string[] = [];
    // A stand-in assistant that repeats the first price it reads on the page it is given.
    const stand = async (prompt: string) => {
      asked.push(prompt);
      const price = /£\d+/.exec(prompt.split('<page>')[1]!.replace(/\| Single video GP appointment \| £29 \|/, ''))![0];
      return `Larkspur Doc appointments cost ${price}.`;
    };
    const [run] = await askAgain(stand, facts, r, fixes, page, fixed, check);
    expect(asked[0]).toBe(withPage('Larkspur Doc', page, 'How much is Larkspur Doc?'));
    expect(run!.before.problems).toBe(1);
    expect(run!.after.problems).toBe(0);
  });
});
