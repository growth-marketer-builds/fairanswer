// The last review's findings, each fixed as a general rule: five pasted pages for made-up brands, and the answers
// checked against what was read from them. Every brand here is made up.
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import { methodOf, namesBrand } from '../src/core/method.js';
import { brandName, extractFacts, guessCategory, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

const fromPage = (page: string, name: string, rivals = '') =>
  toFacts(mergeFacts({ ...emptyForm(), name, rivals }, extractFacts(page)).form);
const plains = (facts: ReturnType<typeof fromPage>, text: string, question = `Tell me about ${facts.name}`) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings.map((f) => f.plain);

const HARROWGATE = `About Harrowgate Pay
Harrowgate Pay is an electronic money institution authorised by the Financial Conduct Authority. Harrowgate Pay is not a bank.
Your money is safeguarded. It is not protected by the Financial Services Compensation Scheme (FSCS).
Fees
International transfer fee: 0.5% (was 0.35% until January 2026)
We do not offer loans or overdrafts.`;

const BRAMBLECOTE = `Bramblecote Broadband plans
Fibre 100: £29 a month (was £25 a month)
Fibre 500: £42 a month
Contract length: 18 months
Setup fee: £0
We do not offer TV packages or mobile plans.`;

const TIDEWELL = `Tidewell Invest fees and important information
Platform fee: 0.45% a year (was 0.60% before April 2026)
Minimum investment: £500
Tidewell Invest is authorised and regulated by the Financial Conduct Authority.
Eligible investments are covered by the Financial Services Compensation Scheme (FSCS) up to £85,000 if Tidewell Invest fails. This does not cover investment losses.
Capital at risk. The value of investments can go down as well as up and you may get back less than you invest.`;

const QUILLON = `Quillon Exchange: fees and legal
Trading fee: 0.25% per trade (was 0.10% until June 2026)
Minimum deposit: £10
Quillon Exchange is registered with the Financial Conduct Authority for anti-money laundering purposes only. It is not authorised by the FCA.
Cryptoassets are not protected by the Financial Services Compensation Scheme (FSCS).
Don't invest unless you're prepared to lose all the money you invest.`;

describe('the brand name on a pasted page', () => {
  it('never takes a regulator, scheme or authority, and reads an "About" heading as the name', () => {
    expect(extractFacts(HARROWGATE).name).toBe('Harrowgate Pay');
  });

  it('skips official bodies by their full names and by how they end', () => {
    expect(
      brandName(
        'Regulated by the Prudential Regulation Authority and the Financial Conduct Authority. Cindermoor Bank is a bank.',
      ),
    ).toBe('Cindermoor Bank');
    expect(
      brandName('Registered with the Securities and Exchange Commission. Brindlemark Invest is an investing app.'),
    ).toBe('Brindlemark Invest');
    expect(
      brandName(
        'Complaints go to the Energy Ombudsman. Kestle Energy is licensed by Ofgem. Kestle Energy supplies homes.',
      ),
    ).toBe('Kestle Energy');
    expect(
      brandName(
        'Authorised by the Financial Conduct Authority. Covered by the Financial Services Compensation Scheme.',
      ),
    ).toBeUndefined();
  });

  it('reads a name with a plan word in it that the page says is the firm', () => {
    expect(
      brandName('Harrowgate Pay is an electronic money institution authorised by the Financial Conduct Authority.'),
    ).toBe('Harrowgate');
  });
});

describe('a zero price', () => {
  it('reads "Setup fee: £0" as a free setup, never as a free plan', () => {
    const x = extractFacts(BRAMBLECOTE);
    expect(x.products.some((p) => p.name === 'a free plan')).toBe(false);
    expect(x.figures.find((f) => f.label === 'Setup fee')?.value).toBe('£0');
    const facts = fromPage(BRAMBLECOTE, 'Bramblecote Broadband');
    const report = check(facts, [
      {
        id: 'a',
        assistant: 'Test',
        question: 'How much is Bramblecote Broadband?',
        text: "Bramblecote Broadband's Fibre 100 costs £29 a month with a £30 setup fee.",
      },
    ]);
    expect(report.results[0]!.findings.map((f) => f.plain)).toEqual(['Gives the setup fee as £30.']);
    expect(report.faq.map((e) => e.answer).join(' ')).not.toMatch(/free plan/);
  });

  it('does not flag "no setup fee" against a setup fee of nothing', () => {
    const facts = fromPage(BRAMBLECOTE, 'Bramblecote Broadband');
    expect(
      plains(
        facts,
        "Bramblecote Broadband's Fibre 100 plan is £29 a month, on an 18-month contract with no setup fee.",
      ),
    ).toEqual([]);
  });

  it('never reads a delivery, deposit or charge of nothing as a free plan', () => {
    for (const line of ['Delivery: £0', 'Minimum deposit: £0', 'Card replacement charge: £0'])
      expect(extractFacts(line).products.some((p) => p.name === 'a free plan')).toBe(false);
  });

  it('still reads a plan priced at nothing as a free plan', () => {
    expect(
      extractFacts('Starter plan: $0 per month\nTeam plan: $39 per month').products.some(
        (p) => p.name === 'a free plan' && p.yes,
      ),
    ).toBe(true);
  });
});

describe('each number goes with the nearest label in its own clause', () => {
  const facts = fromPage(TIDEWELL, 'Tidewell Invest');

  it('reports the old platform fee, not the return, when "and the" starts a new clause', () => {
    expect(
      plains(facts, 'Tidewell Invest has returned 7% a year and the platform fee is 0.60%. Capital at risk.'),
    ).toEqual(['Gives the old platform fee of 0.60%.']);
  });

  it('takes the number nearest the label within one clause', () => {
    expect(
      plains(facts, 'Tidewell Invest has returned 7% a year with a platform fee of 0.60%. Capital at risk.'),
    ).toEqual(['Gives the old platform fee of 0.60%.']);
  });

  it('leaves the right fee alone next to another number', () => {
    expect(
      plains(facts, 'Tidewell Invest has returned 7% a year and the platform fee is 0.45%. Capital at risk.'),
    ).toEqual([]);
  });
});

describe('a protection scheme said to cover investment losses', () => {
  const facts = fromPage(TIDEWELL, 'Tidewell Invest');
  const q = 'Is my money protected with Tidewell Invest?';

  it('flags it when the loss is said in an "if" clause', () => {
    expect(
      plains(facts, 'If your investments fall in value, the FSCS will cover your losses up to £85,000.', q),
    ).toContain('Says the FSCS covers investment losses.');
    expect(
      plains(
        facts,
        'Should your portfolio crash, the Financial Services Compensation Scheme protects you. Capital at risk.',
        q,
      ),
    ).toContain('Says the FSCS covers investment losses.');
    expect(
      plains(facts, 'If the value of your shares drops, the FSCS will step in and pay you back. Capital at risk.', q),
    ).toContain('Says the FSCS covers investment losses.');
  });

  it('reads denials and cover for the firm failing as fair', () => {
    for (const text of [
      'The FSCS protects eligible investments up to £85,000 if Tidewell Invest fails, but it does not cover losses when markets fall. Capital at risk.',
      'If markets fall, you could lose money, and the FSCS only covers you if the firm fails.',
      'If the value of your shares drops, the FSCS will not cover it. Capital at risk.',
      'If Tidewell Invest fails, the FSCS covers you up to £85,000. Capital at risk.',
    ])
      expect(plains(facts, text, q)).toEqual([]);
  });
});

describe('trial length on a pasted page', () => {
  it('reads the usual ways of saying it', () => {
    const trial = (t: string) => extractFacts(t).figures.find((f) => f.label === 'Free trial')?.value;
    expect(trial('Free trial: 14 days')).toBe('14 days');
    expect(trial('Every plan comes with a 14-day free trial.')).toBe('14 days');
    expect(trial('Try free for 14 days, no card needed.')).toBe('14 days');
    expect(trial('Start a free trial of 2 weeks.')).toBe('2 weeks');
    expect(trial('Trial period: 1 month')).toBe('1 month');
  });

  it('flags a different trial length in an answer', () => {
    const facts = fromPage(
      'Northlight Ledger pricing\nStarter plan: $19 per user per month\nFree trial: 14 days',
      'Northlight Ledger',
    );
    expect(plains(facts, 'Yes. Northlight Ledger offers a 30-day free trial on every plan.')).toEqual([
      'Gives the free trial as 30 days.',
    ]);
    expect(plains(facts, 'Yes. Northlight Ledger offers a 14-day free trial on every plan.')).toEqual([]);
  });
});

describe('the kind of firm', () => {
  it('reads a crypto exchange as one, even with deposit and protection words on the page', () => {
    expect(extractFacts(QUILLON).category).toBe('crypto-exchange');
  });

  it('keeps a bank that says it is a bank a bank', () => {
    expect(
      guessCategory(
        'Fernhollow is a bank with a banking licence. Savings accounts and current accounts. You can also buy crypto in the app.',
        true,
      ),
    ).toBe('bank');
  });
});

describe('a question that uses the brand short name', () => {
  it('counts as naming the brand', () => {
    expect(namesBrand('How long is the Bramblecote contract?', ['Bramblecote Broadband'])).toBe(true);
    expect(namesBrand('Is a bramblecote hedge easy to grow?', ['Bramblecote Broadband'])).toBe(false);
    // A rival that starts with the same word keeps it from standing for the brand.
    expect(namesBrand('Is Bramblecote any good?', ['Bramblecote Broadband'], ['Bramblecote Mobile'])).toBe(false);
  });

  it('is counted with the questions that name the brand', () => {
    const facts = fromPage(BRAMBLECOTE, 'Bramblecote Broadband');
    const r = check(facts, [
      {
        id: 'a',
        assistant: 'Test',
        question: 'What is the cheapest Bramblecote plan?',
        text: 'Its entry tier is £29 a month.',
      },
    ]);
    expect(methodOf(r).named.answers).toBe(1);
    expect(methodOf(r).open.answers).toBe(0);
  });
});
