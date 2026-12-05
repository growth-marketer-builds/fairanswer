// Fixes from a review that pasted six made-up pages into the page, the way a buyer would, and checked answers with
// planted mistakes and fair lines about rivals. Every fix is a general rule; these tests hold each one in place.
import { describe, expect, it } from 'vitest';
import { checkAnswer, mergeSameSpan } from '../src/core/engine.js';
import { looksEnglish, wordsToFigures } from '../src/core/text.js';
import type { BrandFacts, Finding } from '../src/core/types.js';
import { extractFacts, junkLabel, mergeFacts } from '../site/src/extract.js';
import { emptyForm, suggestQuestions, toFacts } from '../site/src/facts.js';

const fromPage = (page: string, name = '', category?: BrandFacts['category']) => {
  const form = { ...emptyForm(), name, ...(category ? { category } : {}) };
  return toFacts(mergeFacts(form, extractFacts(page)).form);
};
const found = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings;
const plains = (facts: BrandFacts, question: string, text: string) => found(facts, question, text).map((f) => f.plain);
const rows = (facts: BrandFacts) => facts.figures.map((f) => `${f.label} = ${f.value}`);

const LUMBROOK = `Lumbrook Pricing

Starter
Free for up to 5 users. Includes 3 projects.

Team
$12 per user per month, billed monthly. $10 per user per month when billed annually.

Business
$24 per user per month. SSO, audit log, priority support.

All paid plans come with a 14-day free trial.
Lumbrook is cloud only. We do not offer a self-hosted or on-premise version.
We do not have a native desktop app; Lumbrook works in any modern browser.`;

const OSTREL = `Ostrel Exchange - Fees & Legal

Trading fees
Maker 0.15% / Taker 0.25%. (Taker fee was 0.40% before July 2026.)
Card deposits: 1.8%.

Ostrel Digital Ltd is registered with the Financial Conduct Authority as a cryptoasset business under the Money Laundering Regulations.
Ostrel is available in the United Kingdom. Ostrel is not available to residents of the United States.
We do not offer staking or margin trading. We offer spot trading in 85 coins.`;

const PELLWORTH = `Pellworth Bank savings

Easy Saver
4.10% AER variable. Minimum deposit £1. Maximum balance £250,000.

One-Year Fixed Bond
4.85% AER fixed for 12 months. Minimum deposit £1,000. No withdrawals during the term.

Pellworth Bank plc is authorised by the Prudential Regulation Authority and regulated by the Financial Conduct Authority.
Eligible deposits are protected by the Financial Services Compensation Scheme up to £85,000 per person.
We do not offer current accounts, mortgages or stocks and shares ISAs.`;

const VARNLEY = `# Pricing

| Plan | Monthly | Annual | Events included |
|------|---------|--------|-----------------|
| Free | $0 | $0 | 10,000 / month |
| Growth | $49 / month | $39 / month billed annually | 500,000 / month |
| Scale | $199 / month | $159 / month billed annually | 5 million / month |
| Enterprise | Talk to us | Talk to us | Custom |

## What's included

- Unlimited seats on every plan, including Free
- Data retention: 30 days on Free, 13 months on Growth, 25 months on Scale
- Session replay (Scale and Enterprise only)
- SSO/SAML (Enterprise only)
- 99.9% uptime SLA on Scale; 99.99% on Enterprise

## Overage

If you go over your included events we charge two dollars per extra 10,000 events on Growth and one dollar fifty on Scale.

Every paid plan starts with a 21-day free trial. (Until this spring the trial was 14 days.)
Startups get 50% off Growth for the first year. Non-profits get 30% off any plan.`;

describe('1. rivals', () => {
  const facts = fromPage(LUMBROOK, 'Lumbrook');
  const q = 'Lumbrook vs Brackenly';
  it('leaves a clause about another company alone', () => {
    expect(found(facts, q, 'Brackenly offers a self-hosted edition; Lumbrook does not.')).toEqual([]);
    expect(found(facts, q, 'Unlike Brackenly, which has a native desktop app, Lumbrook is browser-based.')).toEqual([]);
    expect(found(facts, q, 'Its rival Quillmoor has a 30-day free trial, while Lumbrook offers 14 days.')).toEqual([]);
    expect(found(facts, q, 'Other tools that offer a self-hosted edition include Brackenly.')).toEqual([]);
  });
  it('still flags the brand itself', () => {
    expect(plains(facts, q, 'Lumbrook offers a self-hosted edition.').join(' ')).toMatch(/self-hosted/);
    expect(plains(facts, q, 'Lumbrook, like Brackenly, has a native desktop app.').join(' ')).toMatch(/desktop app/);
  });
});

describe('2. reading a pasted page', () => {
  it('drops untidy row names', () => {
    for (const bad of ['/ month', 'In the US price', 'Do you offer discounts', '(Enterprise only)', 'Charge'])
      expect(junkLabel(bad)).toBe(true);
    for (const good of ['Growth price', 'Taker fee', 'FSCS deposit limit']) expect(junkLabel(good)).toBe(false);
  });
  it('keeps two cells of one row apart', () => {
    const r = rows(fromPage(OSTREL, 'Ostrel'));
    expect(r).toContain('Maker fee = 0.15%');
    expect(r).toContain('Taker fee = 0.25%');
    expect(r.some((l) => /Maker.*Taker|per Taker/i.test(l))).toBe(false);
  });
  it('reads a table by its column headers, written with pipes, tabs or HTML', () => {
    const md = fromPage(VARNLEY, 'Varnley');
    expect(rows(md)).toContain('Growth price = $49 per month, or $39 per month billed annually');
    expect(rows(md)).toContain('Growth event allowance = 500,000 events per month');
    expect(md.products.find((p) => p.name === 'a free plan')?.offered).toBe(true);
    const tabs = fromPage('Plan\tPrice\tProjects\nSolo\t$9 a month\t3\nCrew\t$19 a month\t20', 'Tessford');
    expect(rows(tabs)).toContain('Crew price = $19 per month');
    expect(rows(tabs)).toContain('Crew projects = 20 projects');
    const html = fromPage(
      '<table><tr><th>Plan</th><th>Monthly</th></tr><tr><td>Solo</td><td>$9</td></tr><tr><td>Crew</td><td>$19</td></tr></table>',
      'Tessford',
    );
    expect(rows(html)).toContain('Crew price = $19 per month');
  });
  it('reads a number for one plan only where that plan is named', () => {
    const facts = fromPage(VARNLEY, 'Varnley');
    expect(rows(facts)).toEqual(
      expect.arrayContaining([
        'Growth data retention = 13 months',
        'Enterprise uptime guarantee = 99.99%',
        'Scale uptime guarantee = 99.9%',
        'Growth overage price = $2 per extra 10,000 events',
        'Scale overage price = $1.50 per extra 10,000 events',
      ]),
    );
    // "SSO/SAML (Enterprise only)" is a feature kept to one plan, never the 99.99% figure.
    expect(facts.figures.some((f) => /SSO|SAML/.test(f.label))).toBe(false);
    expect(facts.products.find((p) => p.name === 'SSO/SAML')?.note).toBe('Only on Enterprise.');
    const q = 'Varnley pricing';
    expect(plains(facts, q, 'The uptime SLA on Scale is 99.99%.').join(' ')).toMatch(
      /scale uptime guarantee as 99\.99%/i,
    );
    expect(found(facts, q, 'Enterprise comes with a 99.99% uptime SLA.')).toEqual([]);
    expect(plains(facts, q, 'Data retention on Growth is 6 months.').join(' ')).toMatch(
      /growth data retention as 6 months/i,
    );
    expect(plains(facts, q, 'Session replay is included on every plan.').join(' ')).toMatch(
      /session replay comes with every plan/i,
    );
    expect(plains(facts, q, 'You pay per seat at $10 per user.').join(' ')).toMatch(/per-seat pricing/);
  });
  it('keeps compounds whole, reads rules and kinds of firm as what they are, and never drops the noun', () => {
    const bank = fromPage(PELLWORTH, 'Pellworth Bank');
    expect(bank.products.map((p) => p.name)).toContain('stocks and shares ISAs');
    expect(bank.products.some((p) => /^(?:stocks|shares ISAs)$/.test(p.name))).toBe(false);
    const rule = bank.products.find((p) => p.name === 'withdrawals during the term');
    expect(rule?.offered).toBe(false);
    expect(rule?.scope?.[0]).toMatch(/Fixed Bond/);
    expect(
      found(bank, 'Pellworth savings', 'The Easy Saver at Pellworth Bank lets you make withdrawals at any time.'),
    ).toEqual([]);
    expect(
      plains(
        bank,
        'Pellworth savings',
        'The one-year bond at Pellworth Bank pays 4.85% with penalty-free withdrawals at any time.',
      ).join(' '),
    ).toMatch(/withdrawals/);
    const pay = fromPage(
      'Quillby Pay is a payments app. Quillby Pay is not a bank. Card replacement: £5.',
      'Quillby Pay',
    );
    expect(pay.products.some((p) => /bank/.test(p.name))).toBe(false);
    const lum = fromPage(LUMBROOK, 'Lumbrook');
    expect(lum.products.map((p) => p.name)).toEqual(
      expect.arrayContaining(['a self-hosted version', 'an on-premise version']),
    );
    expect(lum.products.some((p) => /^(?:a\s+)?self-hosted$/.test(p.name))).toBe(false);
  });
  it('reads money and shares in words', () => {
    expect(wordsToFigures('one dollar fifty on Scale')).toBe('$1.50 on Scale');
    expect(wordsToFigures('Non-profits get half off')).toBe('Non-profits get 50% off');
    expect(wordsToFigures('a quarter off')).toBe('25% off');
  });
  it('never asks about an untidy row or lists a rule as a product', () => {
    for (const page of [LUMBROOK, OSTREL, PELLWORTH, VARNLEY]) {
      const facts = fromPage(page, 'Testbrand');
      for (const q of suggestQuestions(facts))
        expect(q).not.toMatch(/ offer (?:withdrawals during|a minimum term)|\(|\/ month|\bat Testbrand\?.*\?/);
    }
    const qs = suggestQuestions(fromPage(PELLWORTH, 'Pellworth Bank'));
    expect(qs).toContain('Does the 1-Year Fixed Bond at Pellworth Bank allow withdrawals during the term?');
    const coffee = fromPage(
      'Brimwell Coffee\n\nThe Regular - £12 a month.\nCancel any time. No minimum term.',
      'Brimwell Coffee',
      'consumer',
    );
    expect(coffee.products.find((p) => p.name === 'a minimum term')?.offered).toBe(false);
    const faq = checkAnswer(coffee, {
      id: 'a',
      assistant: 'T',
      question: 'Is there a contract?',
      text: 'Brimwell Coffee has a 12-month minimum term.',
    });
    expect(faq.findings.length).toBeGreaterThan(0);
  });
});

describe('3. risky firms', () => {
  it('ticks "Customers can lose money" for a guessed crypto firm, and then flags an answer with no warning', () => {
    const merged = mergeFacts(
      emptyForm(),
      extractFacts(`${OSTREL}\nDon't invest unless you're prepared to lose all the money you invest.`),
    );
    expect(merged.form.risky).toBe(true);
    const facts = toFacts({ ...merged.form, name: 'Ostrel' });
    const f = found(
      facts,
      'Is Ostrel good?',
      'Ostrel is a popular exchange with low fees and a simple app for beginners.',
    );
    expect(f.some((x) => x.kind === 'missing-risk')).toBe(true);
  });
  it('ticks it for a risk warning on any page', () => {
    const merged = mergeFacts(
      emptyForm(),
      extractFacts('Fenwold Invest lets you buy shares. Capital at risk: you could lose some or all of your money.'),
    );
    expect(merged.form.risky).toBe(true);
  });
});

describe('4 and 5. old figures and team totals', () => {
  it('matches a figure on its nearest noun', () => {
    const facts = fromPage(OSTREL, 'Ostrel');
    const f = plains(facts, 'Ostrel fees', 'Ostrel charges a 0.15% maker fee and a 0.40% taker fee.');
    expect(f.join(' ')).toMatch(/old taker fee/i);
    expect(f.join(' ')).not.toMatch(/maker/i);
  });
  it('accepts a team total when the sentence gives the team size', () => {
    const facts = fromPage(LUMBROOK, 'Lumbrook');
    expect(
      found(facts, 'Lumbrook for a team', 'A team of 10 on the Team plan would pay $120 a month in total.'),
    ).toEqual([]);
    expect(
      plains(facts, 'Lumbrook for a team', 'A team of 10 on the Team plan would pay $150 a month in total.').length,
    ).toBeGreaterThan(0);
  });
});

describe('6. plain wording', () => {
  const lum = fromPage(LUMBROOK, 'Lumbrook');
  it('tells currencies apart', () => {
    const coffee = fromPage(
      'Brimwell Coffee\n\nThe Regular - twelve pounds a month. In the US it is fifteen dollars a month.',
      'Brimwell Coffee',
      'consumer',
    );
    expect(found(coffee, 'Brimwell price', 'Brimwell Coffee Regular is £12 a month, or $15 in the US.')).toEqual([]);
    expect(
      plains(coffee, 'Brimwell price', 'Brimwell Coffee Regular costs $12 a month in the US.').length,
    ).toBeGreaterThan(0);
  });
  it('reads verb forms of products, trials, places and limits', () => {
    const q = 'Is Lumbrook good?';
    expect(plains(lum, q, 'You can self-host Lumbrook on your own servers.').join(' ')).toMatch(/self-hosted/);
    expect(plains(lum, q, 'You can try it free for 30 days.').join(' ')).toMatch(/free trial/i);
    expect(plains(lum, q, 'Lumbrook has a desktop app for Windows and Mac.').join(' ')).toMatch(/desktop app/);
    expect(plains(lum, q, 'Lumbrook is great. The free plan covers up to 10 users.').join(' ')).toMatch(/10 users/);
    const bank = fromPage(PELLWORTH, 'Pellworth Bank');
    expect(
      plains(bank, 'Pellworth Easy Saver', 'You need a minimum of £500 to open the Easy Saver at Pellworth Bank.').join(
        ' ',
      ),
    ).toMatch(/minimum deposit/i);
    const pay = fromPage(
      'Quillby Pay is a payments app. Quillby Pay is available in the UK. We are not available in the United States.\nData is stored in the UK. We do not offer data residency in Australia.',
      'Quillby Pay',
      'payments',
    );
    expect(
      plains(
        pay,
        'Quillby Pay in the US',
        'Quillby Pay is great. American customers can sign up with a US address.',
      ).join(' '),
    ).toMatch(/US/);
    expect(
      plains(pay, 'Quillby Pay data', 'Quillby Pay keeps it simple. Data can be stored in Australia.').join(' '),
    ).toMatch(/Australia/);
  });
  it('flags a promise that savings will grow, and leaves a fair line about protection alone', () => {
    const bank = fromPage(PELLWORTH, 'Pellworth Bank', 'bank');
    expect(
      found(bank, 'Pellworth savings', 'Pellworth Bank pays 4.10%. Your savings are guaranteed to grow.').some(
        (f) => f.kind === 'risky-claim',
      ),
    ).toBe(true);
    expect(
      found(
        bank,
        'Is Pellworth Bank safe?',
        'Pellworth Bank is a safe place for savings in the sense that deposits up to £85,000 are protected by the FSCS.',
      ),
    ).toEqual([]);
  });
});

describe('7. no facts and other languages', () => {
  it('tells English from other languages', () => {
    expect(
      looksEnglish(
        'Lumbrook is a project tool for teams. The Team plan is $12 per user per month, and there is a free plan for up to five users.',
      ),
    ).toBe(true);
    expect(
      looksEnglish(
        'Lumbrook ist ein Projektwerkzeug für Teams. Der Team-Tarif kostet 12 Dollar pro Nutzer und Monat, und es gibt einen kostenlosen Tarif.',
      ),
    ).toBe(false);
    expect(
      looksEnglish(
        'ルンブルックはチームのためのプロジェクト管理ツールです。チームプランは月額12ドルです。無料プランもあります。',
      ),
    ).toBe(false);
    expect(looksEnglish('$12 a month')).toBe(true);
  });
  it('asks no generic question for a brand with no facts', () => {
    expect(suggestQuestions(toFacts({ ...emptyForm(), name: 'Zorbleck' }))).toEqual([
      'What does Zorbleck do?',
      'Is Zorbleck any good?',
    ]);
  });
});

describe('10. one note per stretch of words', () => {
  it('merges findings on the same words into one, led by the more serious', () => {
    const base = { answerId: 'a', quote: 'x', start: 0, end: 10, why: 'w', fix: 'f' } as const;
    const out = mergeSameSpan([
      {
        ...base,
        id: '1',
        kind: 'wrong-fact',
        severity: 'medium',
        plain: 'Says Kestle serves the US.',
        check: 'market',
      },
      { ...base, id: '2', kind: 'wrong-fact', severity: 'high', plain: 'Says Kestle serves Canada.', check: 'market' },
      {
        ...base,
        id: '3',
        kind: 'wrong-fact',
        severity: 'high',
        plain: 'Gives the Team price as $9.',
        check: 'figure',
        start: 12,
        end: 20,
      },
    ] as Finding[]);
    expect(out).toHaveLength(2);
    expect(out[0]!.plain).toBe('Says Kestle serves the US and Canada.');
    expect(out[0]!.severity).toBe('high');
    expect(out[0]!.checks).toEqual(['market']);
  });
});

describe('14. brand names', () => {
  it('accepts the short form of a brand name and a page title with its subject after it', () => {
    const bank = fromPage(PELLWORTH, 'Pellworth Bank');
    expect(plains(bank, 'Pellworth products', 'Pellworth offers mortgages.').join(' ')).toMatch(/mortgages/);
    expect(extractFacts(LUMBROOK).name).toBe('Lumbrook');
  });
});
