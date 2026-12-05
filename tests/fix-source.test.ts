import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { DEMOS } from '../site/src/demo.js';
import { applyFixes, askAgain, fixSource, readPage, retest, withPage } from '../site/src/fix-source.js';
import type { BrandFacts } from '../src/core/types.js';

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
const ask = (text: string, question = 'How much is Larkspur Doc?') =>
  check(facts, [{ id: 'a', assistant: 'ChatGPT', question, text }]);

describe('the line behind a mistake', () => {
  it('points at an old price still on the page, and puts the current price first', () => {
    const [fix] = fixSource(page, facts, ask('Larkspur Doc appointments cost £35 each.'));
    expect(fix!.status).toBe('old-value');
    expect(fix!.line!.text).toContain('£35');
    expect(fix!.draft).toMatch(/^The Larkspur Doc single video GP appointment price is £29/);
    expect(fix!.draft).toContain('until September');
  });
  it('calls a denial with "coming soon" in a list item easy to misread, and the draft takes its place', () => {
    const fixes = fixSource(
      page,
      facts,
      ask('Larkspur Doc offers therapy sessions by video.', 'Does Larkspur Doc offer therapy?'),
    );
    const fix = fixes.find((f) => /therapy/.test(f.fact))!;
    expect(fix.status).toBe('unclear');
    expect(applyFixes(page, [fix])).not.toContain('coming soon');
  });
  it('says a fact the page never gives is missing, and adds it', () => {
    const bare = 'Larkspur Doc books video GP appointments.';
    const f = {
      ...facts,
      products: [
        ...facts.products,
        {
          name: 'a sick note service',
          terms: ['sick note', 'sick notes'],
          offered: false,
          note: 'Larkspur Doc does not issue sick notes.',
        },
      ],
    };
    const r = check(f, [
      {
        id: 'a',
        assistant: 'ChatGPT',
        question: 'Does Larkspur Doc do sick notes?',
        text: 'Larkspur Doc offers sick notes.',
      },
    ]);
    const fix = fixSource(bare, f, r).find((x) => /sick notes/.test(x.fact))!;
    expect(fix.status).toBe('missing');
    expect(applyFixes(bare, [fix])).toContain('Larkspur Doc does not issue sick notes.');
  });
});

describe('the re-test', () => {
  it('passes when the fixed page states each fact, and loses nothing else', () => {
    const r = ask(
      'Larkspur Doc appointments cost £35 each, and therapy is available. Your money is protected by the FSCS.',
    );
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
  it('on every sample page, fixes at least one fact for real, fails none and loses nothing', () => {
    for (const d of DEMOS) {
      expect(d.page, d.id).toBeTruthy();
      const t = retest(d.page!, d.facts, fixSource(d.page!, d.facts, check(d.facts, d.answers)));
      expect(
        t.fixes.some((f) => f.result === 'fixed'),
        d.id,
      ).toBe(true);
      expect(
        t.fixes.filter((f) => f.result === 'failed'),
        d.id,
      ).toEqual([]);
      expect(t.lost, d.id).toEqual([]);
      expect(t.added, d.id).toEqual([]);
    }
  });
  it('counts a fact the page already stated as made clearer, never as fixed', () => {
    const r = ask('Larkspur Doc offers therapy sessions by video.', 'Does Larkspur Doc offer therapy?');
    const t = retest(
      page,
      facts,
      fixSource(page, facts, r).filter((f) => /therapy/.test(f.fact)),
    );
    expect(t.fixes[0]!.result).toBe('clearer');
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

// Facts written by hand, not read from the page under test, so the page reader cannot agree with itself.
const base: BrandFacts = {
  name: 'Kestrova',
  aliases: [],
  domain: 'kestrova.example',
  category: 'crypto-exchange',
  risky: true,
  riskNote: 'Crypto is high risk. You could lose all the money you put in.',
  regulation: [
    {
      regulator: 'FCA',
      market: 'the UK',
      status: 'registered',
      note: 'Kestrova is registered with the FCA for anti-money laundering purposes only.',
    },
  ],
  protection: [{ scheme: 'FSCS', covers: false, note: 'Crypto held with Kestrova is not protected by the FSCS.' }],
  products: [
    { name: 'staking', terms: ['staking', 'stake'], offered: false, note: 'Kestrova does not offer staking.' },
  ],
  markets: [
    {
      market: 'the US',
      terms: ['US', 'United States', 'USA', 'America'],
      available: false,
      note: 'Kestrova is not available in the US.',
    },
  ],
  figures: [
    {
      label: 'Trading fee',
      terms: ['trading fee', 'fee per trade'],
      value: '0.5%',
      note: 'Kestrova charges 0.5% on each buy or sell.',
    },
  ],
  competitors: [],
  asOf: '2026-12-01',
};
const answer = (text: string, question = 'Tell me about Kestrova.') =>
  check(base, [{ id: 'a', assistant: 'Assistant A', question, text }]);
const run = (pg: string, text: string, question?: string) => {
  const fixes = fixSource(pg, base, answer(text, question));
  return { fixes, t: retest(pg, base, fixes) };
};

describe('hostile pages', () => {
  it('a page that states the wrong fee: points at it, replaces it, and the fixed page says 0.5% only', () => {
    const pg = 'Kestrova fees\nEach trade costs 1%.';
    const { fixes, t } = run(pg, 'Kestrova charges 1% per trade.');
    expect(fixes[0]!.status).toBe('contradicts');
    expect(fixes[0]!.line!.text).toBe('Each trade costs 1%.');
    expect(t.page).not.toContain('1%');
    expect(t.fixes[0]!.result).toBe('fixed');
  });
  it('fails the re-test while a sentence still says the opposite', () => {
    const pg = 'Kestrova fees\nEach trade costs 1%.';
    const { fixes } = run(pg, 'Kestrova charges 1% per trade.');
    const t = retest(pg, base, [{ ...fixes[0]!, status: 'missing', replaces: undefined, line: undefined }]);
    expect(t.fixes[0]!.result).toBe('failed');
    expect(t.fixes[0]!.reason).toContain('Each trade costs 1%.');
  });
  it('a page that claims FSCS cover is "says otherwise", not "already on your page"', () => {
    const pg = 'Your coins are protected by the FSCS up to £85,000.';
    const { fixes, t } = run(pg, 'Your coins are protected by the FSCS.', 'Is my crypto protected with Kestrova?');
    expect(fixes[0]!.status).toBe('contradicts');
    expect(t.page).not.toMatch(/protected by the FSCS up to/);
    expect(t.fixes[0]!.result).toBe('fixed');
  });
  it('a page that offers staking the brand does not offer', () => {
    const pg = 'Stake your coins with Kestrova and earn rewards every week.';
    const { fixes, t } = run(pg, 'Kestrova offers staking with weekly rewards.', 'Does Kestrova offer staking?');
    expect(fixes[0]!.status).toBe('contradicts');
    expect(t.fixes[0]!.result).toBe('fixed');
  });
  it('a page that says it is open in the US', () => {
    const pg = 'Kestrova is available in the UK and the US.';
    const { fixes, t } = run(pg, 'Yes, Kestrova is available in the US.', 'Can I use Kestrova in the US?');
    expect(fixes[0]!.status).toBe('contradicts');
    expect(t.fixes[0]!.result).toBe('fixed');
  });
  it('a page that never gives the fee: missing, then fixed by the added line', () => {
    const { fixes, t } = run('Kestrova lets you buy and sell crypto.', 'Kestrova charges 1% per trade.');
    expect(fixes[0]!.status).toBe('missing');
    expect(t.fixes[0]!.result).toBe('fixed');
  });
  it('a page line with "$&" in it is replaced word for word, not expanded', () => {
    const pg = 'Promo: save $& more. Each trade costs 1%.';
    const { t } = run(pg, 'Kestrova charges 1% per trade.');
    expect(t.page).toContain('Promo: save $& more.');
    expect(t.page.match(/save/g)!.length).toBe(1);
  });
  it('a draft that keeps the wrong figure fails', () => {
    const pg = 'Each trade costs 1%.';
    const { fixes } = run(pg, 'Kestrova charges 1% per trade.');
    const t = retest(pg, base, [{ ...fixes[0]!, draft: 'Each trade costs 1% plus spread.' }]);
    expect(t.fixes[0]!.result).toBe('failed');
  });
  it('an empty page fixes nothing it can claim was wrong on the page', () => {
    const { fixes } = run('', 'Kestrova charges 1% per trade.');
    expect(fixes.every((f) => f.status === 'missing')).toBe(true);
  });
  it('flags a sentence the fixes add that the checks did not flag before', () => {
    const pg = 'Each trade costs 1%.';
    const { fixes } = run(pg, 'Kestrova charges 1% per trade.');
    const t = retest(pg, base, [
      { ...fixes[0]!, draft: 'Kestrova charges 0.5% on each buy or sell, and your coins are protected by the FSCS.' },
    ]);
    expect(t.added.join(' ')).toMatch(/FSCS/);
  });
});

describe('reading a pasted page', () => {
  const pg =
    'Starter is £9 per month. Starter was £7 per month until May.\nWe do not offer payroll (coming soon).\nAvailable in the UK only.';
  const f = readPage(pg, 'Fennick Ledger');
  it('keeps "coming soon" out of a product name, so "offers payroll" is caught', () => {
    expect(f.products.map((p) => p.name)).toContain('payroll');
    const r = check(f, [
      { id: 'a', assistant: 'A', question: 'Does Fennick Ledger do payroll?', text: 'Fennick Ledger offers payroll.' },
    ]);
    expect(r.results[0]!.findings.length).toBeGreaterThan(0);
  });
  it('never drafts "not available in everywhere else"', () => {
    const r = check(f, [
      {
        id: 'a',
        assistant: 'A',
        question: 'Can I use Fennick Ledger in France?',
        text: 'Yes, Fennick Ledger is available in France.',
      },
    ]);
    const drafts = fixSource(pg, f, r)
      .map((x) => x.draft)
      .join(' ');
    expect(drafts).not.toMatch(/everywhere else/);
  });
});
