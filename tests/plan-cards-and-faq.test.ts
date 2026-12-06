// A made-up pricing page laid out the way many are: plan cards stacked one line at a time, an FAQ with yes and no
// answers, and an old price. The importer reads it, the checks catch the answers that get it wrong, and Fix the
// source never calls an old price on the page "already stated".
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import { urls } from '../src/core/text.js';
import { KESTROVA, HOLLOWMERE } from '../src/samples/brands.js';
import { extractFacts, mergeFacts, unusedLines } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';
import { fixSource, retest } from '../site/src/fix-source.js';

const page = `Pricing | Fernwick

Simple pricing for growing teams

Starter
$0
Up to 3 users
1 project
Community support

Team
$18 per user per month, billed annually ($22 billed monthly)
Up to 50 users
Unlimited projects
Chatterly and Ticketwise integrations
Priority email support

Enterprise
Contact sales
Unlimited users
SSO and SCIM
Dedicated success manager
99.9% uptime SLA

All paid plans come with a 21-day free trial. No credit card required.

Frequently asked questions

Do you offer a self-hosted version?
No. Fernwick is cloud only and hosted on AWS in the US and EU.

Is there a mobile app?
Yes, Fernwick has apps for iOS and Android.

Do you offer discounts for nonprofits?
Yes, registered nonprofits get 30% off the Team plan.

Where is Fernwick available?
Fernwick is available in the United States, Canada, the United Kingdom and the EU. We do not currently serve customers in Australia.

Team used to cost $15 per user per month until March 2026.

© 2026 Fernwick Inc. Privacy Terms Cookie settings`;

const x = extractFacts(page);
const facts = toFacts(mergeFacts({ ...emptyForm(), name: 'Fernwick' } as never, x).form);
const run = (text: string, f = facts) =>
  checkAnswer(f, { id: 'a', assistant: 'Test', question: 'Tell me about Fernwick', text }).findings;

describe('reading a page of stacked plan cards and an FAQ', () => {
  it('names a discount by who gets it, never by the "Yes" that opens the answer', () => {
    expect(x.figures.find((f) => /discount/i.test(f.label))?.label).toBe('Nonprofit discount');
  });
  it('gives each plan card its own user limit and uptime promise', () => {
    const rows = x.figures.map((f) => [f.label, f.value]);
    expect(rows).toEqual(
      expect.arrayContaining([
        ['Starter user limit', '3 users'],
        ['Team user limit', '50 users'],
        ['Enterprise uptime guarantee', '99.9%'],
      ]),
    );
  });
  it('reads FAQ yes and no answers, integrations and SSO as products', () => {
    const p = Object.fromEntries(x.products.map((r) => [r.name, r.yes]));
    expect(p).toMatchObject({
      'a self-hosted version': false,
      'a mobile app': true,
      'Chatterly integration': true,
      'Ticketwise integration': true,
      SSO: true,
      SCIM: true,
    });
  });
  it('leaves "what you are" blank when the page only says how it is hosted', () => {
    expect(x.about).toBeUndefined();
  });
  it('uses every line it can, and skips the footer', () => {
    expect(unusedLines(page, x)).toEqual([]);
  });
});

describe('answers about that page', () => {
  it('catches the self-hosted claim, the wrong user limit, the mobile app denial and the old price', () => {
    expect(run('You can also run Fernwick on your own infrastructure.').map((f) => f.check)).toContain('product');
    expect(run('Fernwick supports up to 100 users on Team.').map((f) => f.plain)).toContain(
      'Gives the Team user limit as 100 users.',
    );
    expect(run('Fernwick has no mobile app.').map((f) => f.check)).toContain('product');
    expect(run('Fernwick Team costs $15 per user per month.').map((f) => f.plain)).toContain(
      'Gives the old Team price of $15.',
    );
  });
  it('reads an uptime promise by its head noun, and "every plan" as a claim for each plan', () => {
    expect(run('Fernwick Enterprise has a 99.5% uptime SLA.').map((f) => f.plain)).toContain(
      'Gives the Enterprise uptime guarantee as 99.5%.',
    );
    expect(run('Fernwick guarantees 99.99% uptime on every plan.').length).toBeGreaterThan(0);
    expect(run('Fernwick Enterprise has a 99.9% uptime SLA.')).toEqual([]);
  });
});

describe('fee and protection wording', () => {
  const k = (text: string) =>
    checkAnswer(KESTROVA, { id: 'a', assistant: 'Test', question: 'Kestrova fees?', text }).findings;
  it('reads a fee the brand "takes", and a trading fee said to be zero or free', () => {
    expect(k('Kestrova takes 1% per trade, and crypto can fall sharply.').map((f) => f.plain)).toContain(
      'Gives the trading fee as 1%.',
    );
    expect(k('Kestrova has zero trading fees, though crypto can fall sharply.').map((f) => f.plain)).toContain(
      'Says there is no trading fee.',
    );
    expect(k('Trading on Kestrova is free, though crypto can fall sharply.').map((f) => f.plain)).toContain(
      'Says there is no trading fee.',
    );
    expect(k('Kestrova has no hidden fees, though crypto can fall sharply.')).toEqual([]);
  });
  it('makes a flat wrong percentage fee on the named brand a must fix', () => {
    expect(
      k('Kestrova charges 1% per trade, and crypto can fall sharply.').find((f) => f.check === 'figure')?.severity,
    ).toBe('high');
  });
  it('reads "not covered by any compensation scheme" as a denial of the protection the bank has', () => {
    const f = checkAnswer(HOLLOWMERE, {
      id: 'a',
      assistant: 'Test',
      question: 'Safe?',
      text: 'Hollowmere Bank is not covered by any compensation scheme.',
    }).findings;
    expect(f.map((x) => x.check)).toContain('protection');
  });
  it('gives every should-fix its reason', () => {
    const all = [
      ...k('Kestrova has zero trading fees, though crypto can fall sharply.'),
      ...run('Fernwick has no mobile app.'),
    ];
    for (const f of all) if (f.severity === 'medium') expect(f.tierNote).toMatch(/^Should fix, not must fix: /);
  });
});

describe('sites an answer points to', () => {
  it('counts a link or a cited address, never a brand name that ends in .com', () => {
    expect(urls('Teams like taskdeck.com and Plannly are popular.')).toEqual([]);
    expect(urls('According to fernwick.com, Team costs $18.')).toEqual(['fernwick.com']);
    expect(urls('See https://www.fernwick.com/pricing for details.')).toEqual(['https://www.fernwick.com/pricing']);
  });
});

describe('Fix the source on a page with an old price', () => {
  it('never calls an old price or a missing fact "already stated" after the re-test', () => {
    const r = check(facts, [
      {
        id: 'a',
        assistant: 'Test',
        question: 'How much is Fernwick Team?',
        text: 'Fernwick Team costs $15 per user per month, and you can run it on your own servers.',
      },
    ]);
    const fixes = fixSource(page, facts, r);
    const t = retest(page, facts, fixes);
    for (const f of t.fixes)
      if (f.status === 'old-value' || f.status === 'missing' || f.status === 'contradicts')
        expect(f.result, f.fact).not.toBe('clearer');
  });
  it('finds a fact the FAQ answers, and never says the page leaves it out', () => {
    const r = check(facts, [
      {
        id: 'a',
        assistant: 'Test',
        question: 'Can I host Fernwick myself?',
        text: 'Yes, Fernwick offers a self-hosted version for larger teams.',
      },
    ]);
    const fix = fixSource(page, facts, r).find((f) => /cloud only/i.test(f.fact));
    expect(fix?.status).toBe('unclear');
    expect(fix?.line?.text).toMatch(/^No\. Fernwick is cloud only/);
    expect(fix?.draft).toBe(
      'Does Fernwick offer a self-hosted version? No. Fernwick is cloud only and hosted on AWS in the US and EU.',
    );
  });
});
