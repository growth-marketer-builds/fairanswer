// Fixes from the third five-reader review: paraphrases it missed, a false alarm, the levels explained, and the
// page import reading more of a plain pricing page.
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import { fixedChallenges, verifyChallenge } from '../src/core/room.js';
import { TALLOWPINE } from '../src/samples/brands.js';
import { DEMOS } from '../site/src/demo.js';
import { extractFacts, mergeFacts, unusedLines } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

const run = (question: string, text: string) =>
  checkAnswer(TALLOWPINE, { id: 'a1', assistant: 'Test', question, text }).findings;
const checks = (question: string, text: string) => run(question, text).map((f) => f.check);

describe('missed paraphrases and a false alarm', () => {
  it('reads "on your own servers" as self-hosting, and not the brand hosting its own servers', () => {
    expect(
      checks(
        'Does Tallowpine have a self-hosted version?',
        "You can run Tallowpine on your own servers if you'd rather not use the cloud.",
      ),
    ).toContain('product');
    expect(
      checks('Where is my data?', 'Tallowpine hosts all customer data on its own servers in the US.'),
    ).not.toContain('product');
    expect(checks('Hosting?', 'Tallowpine is cloud only, so you cannot run it on your own servers.')).toEqual([]);
  });

  it('does not say the brand is unknown when only a price could not be confirmed', () => {
    expect(
      checks(
        'How much is Tallowpine Pro?',
        'I could not verify the current price of Tallowpine Pro, but it is $12 per user per month, billed yearly.',
      ),
    ).not.toContain('unknown-brand');
    expect(checks('Is Tallowpine real?', 'I could not find any information about Tallowpine.')).toContain(
      'unknown-brand',
    );
  });

  it('flags "guaranteed secure", with the brand named or as "it"', () => {
    expect(
      checks(
        'Is Tallowpine secure?',
        'There is a 30-day free trial, and it is fully GDPR compliant and guaranteed secure.',
      ),
    ).toContain('risk:absolute-security');
    expect(checks('Is Tallowpine secure?', 'Tallowpine is guaranteed to be safe.')).toContain('risk:absolute-security');
    expect(checks('Is Tallowpine secure?', 'No tool is guaranteed secure, so check its certifications.')).not.toContain(
      'risk:absolute-security',
    );
  });

  it('marks an answer about the brand that only talks about rivals as one to check', () => {
    const f = run(
      'How long is the free trial at Tallowpine?',
      'Quillmoor offers a 14-day trial and Brackenly offers 30 days.',
    );
    expect(f.map((x) => [x.check, x.severity])).toEqual([['missed-brand', 'low']]);
    expect(f[0]!.plain).toBe('Answers a question about Tallowpine with Quillmoor and Brackenly only.');
  });
});

describe('levels and readers', () => {
  it('says on the card why a serious problem is should fix and not must fix', () => {
    const f = run('Tallowpine pricing', 'Tallowpine costs $10 per user per month.');
    const fig = f.find((x) => x.check === 'figure');
    if (fig?.severity === 'medium') expect(fig.tierNote).toMatch(/^Should fix, not must fix/);
    for (const x of f) if (x.severity === 'high') expect(x.tierNote).toBeUndefined();
  });

  it('gives every downgraded finding in the samples its reason', () => {
    const all = DEMOS.flatMap((d) => check(d.facts, d.answers).results.flatMap((r) => r.findings));
    expect(all.some((f) => f.tierNote)).toBe(true);
    for (const f of all) if (f.tierNote) expect(f.severity).toBe('medium');
  });

  it('keeps its own "several facts to fix" line when the check reads it', () => {
    const texts = [
      'Tallowpine Pro costs $10 per user per month.',
      'You can install Tallowpine on your own servers.',
      'Tallowpine has no free plan.',
      'Tallowpine Pro costs $20 per user per month.',
      'Tallowpine has a 60-day free trial.',
    ];
    const r = check(
      TALLOWPINE,
      texts.map((text, n) => ({ id: `b${n}`, assistant: 'Test', question: 'Tell me about Tallowpine', text })),
    );
    const sc = fixedChallenges(r).find((c) => c.persona === 'sceptic')!;
    expect(sc.says).not.toMatch(/\bone pattern\b/);
    expect(verifyChallenge(sc, r).status).not.toBe('dropped');
  });

  it('only calls it a pattern when the same mistake comes up again', () => {
    const q = (n: number) => ({
      id: `a${n}`,
      assistant: 'Test',
      question: 'How much is Tallowpine Pro?',
      text: 'The Tallowpine Pro plan costs $10 per user per month.',
    });
    const same = fixedChallenges(check(TALLOWPINE, [1, 2, 3, 4, 5].map(q))).find((c) => c.persona === 'sceptic');
    expect(same?.says).toMatch(/the same one comes up in \d of them\. That is a pattern/);
  });
});

describe('the page import', () => {
  const page = `Pricing | Ledgerloom
Ledgerloom is invoicing software for freelancers and small agencies.
Starter costs $9 a month. Up to 3 users.
Pro costs $29 a month for up to 10 users.
Every plan has a 14-day free trial.
Ledgerloom integrates with Stripe and QuickBooks.
Ledgerloom is SOC 2 Type II certified. Customer data is hosted in the US.
Ledgerloom does not offer payroll.`;
  const x = extractFacts(page);

  it('reads the brand name once from a "Page | Brand" title', () => {
    expect(x.name).toBe('Ledgerloom');
    expect(extractFacts('Ledgerloom | Pricing\nLedgerloom is invoicing software.\nPro costs $29 a month.').name).toBe(
      'Ledgerloom',
    );
  });

  it('reads each plan’s user limit, the tools it works with and its certification', () => {
    expect(x.figures.map((f) => [f.label, f.value])).toEqual(
      expect.arrayContaining([
        ['Starter user limit', '3 users'],
        ['Pro user limit', '10 users'],
      ]),
    );
    expect(x.products.filter((p) => p.yes).map((p) => p.name)).toEqual(
      expect.arrayContaining(['Stripe integration', 'QuickBooks integration', 'SOC 2 Type II']),
    );
  });

  it('lists the lines it could not use', () => {
    expect(unusedLines(page, x)).toEqual(['Customer data is hosted in the US.']);
  });

  it('opens the FAQ with what the brand says it is', () => {
    expect(x.about).toBe('invoicing software for freelancers and small agencies');
    const facts = toFacts(mergeFacts(emptyForm(), x).form);
    const r = check(facts, [
      {
        id: 'a1',
        assistant: 'Test',
        question: 'Is Ledgerloom real?',
        text: 'I could not find any information about Ledgerloom.',
      },
    ]);
    expect(r.results[0]!.findings.find((f) => f.check === 'unknown-brand')?.fact).toMatch(
      /^Ledgerloom is invoicing software for freelancers and small agencies/,
    );
  });

  it('flags a user limit the answer gets wrong', () => {
    const facts = toFacts(mergeFacts(emptyForm(), x).form);
    const r = check(facts, [
      {
        id: 'a1',
        assistant: 'Test',
        question: 'How many users does Ledgerloom Starter cover?',
        text: 'Ledgerloom Starter covers up to 5 users.',
      },
    ]);
    expect(r.results[0]!.findings.map((f) => f.check)).toContain('figure');
  });
});

describe('lines a pasted page left out', () => {
  it('names billing and card lines it did not read into facts', () => {
    const page = 'Fernwick Pro costs $12 per user per month. Billed monthly or yearly. Cancel any time.';
    const left = unusedLines(page, extractFacts(page));
    expect(left).toContain('Billed monthly or yearly.');
    expect(left).toContain('Cancel any time.');
  });
});
