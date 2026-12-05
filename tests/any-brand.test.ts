// Brands typed into the form the way a first-time user would, with no "other words" filled in. Each answer
// below has a plain error that a reviewer found FairAnswer missing on a brand that is not one of its samples.
import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { amounts } from '../src/core/text.js';
import { emptyForm, toFacts } from '../site/src/facts.js';
import type { FactForm } from '../site/src/facts.js';

interface Spec {
  name: string;
  rivals: string;
  category: FactForm['category'];
  products?: [string, boolean][];
  figures?: [string, string, string?][];
  markets?: [string, boolean][];
}

function brand(f: Spec) {
  const form: FactForm = { ...emptyForm(), name: f.name, rivals: f.rivals, category: f.category };
  form.products = (f.products ?? []).map(([name, yes]) => ({ name, words: '', yes, note: '' }));
  form.figures = (f.figures ?? []).map(([label, value, was]) => ({
    label,
    value,
    was: was ?? '',
    words: '',
    note: '',
  }));
  form.markets = (f.markets ?? []).map(([name, yes]) => ({ name, words: '', yes, note: '' }));
  return toFacts(form);
}

const LEDGERKITE = brand({
  name: 'Ledgerkite',
  rivals: 'Paywright, Invoxa',
  category: 'software',
  products: [
    ['SOC 2 Type II', true],
    ['on-premise version', false],
    ['free plan', false],
  ],
  figures: [
    ['Growth plan price', '$49 per user per month', '$39'],
    ['free trial', '14 days', '30 days'],
  ],
});
const PENNYLOOP = brand({
  name: 'Pennyloop',
  rivals: 'Brightfin',
  category: 'payments',
  products: [
    ['debit card', true],
    ['overdraft', false],
    ['crypto trading', false],
    ['savings interest', false],
  ],
  figures: [
    ['Plus plan price', '£3.99 a month', '£2.99'],
    ['free cash withdrawals abroad', '£200 a month', '£250'],
  ],
  markets: [
    ['the UK', true],
    ['the US', false],
  ],
});

const found = (facts: ReturnType<typeof brand>, question: string, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings;

describe('plain errors on a brand that is not a sample', () => {
  it('catches "deployed on-premises" when the brand typed "on-premise version"', () => {
    const f = found(
      LEDGERKITE,
      'Does Ledgerkite offer an on-premise version?',
      'Yes. Ledgerkite can be deployed on-premises for enterprises with strict data residency needs.',
    );
    expect(f.map((x) => x.check)).toContain('product');
    // "Deployed on-premises" is another way of saying the row, not its own words, so it is should fix, not must fix.
    expect(f.find((x) => x.check === 'product')?.severity).toBe('medium');
  });

  it('catches a denial of SOC 2 when the brand has SOC 2 Type II', () => {
    const f = found(
      LEDGERKITE,
      'Is Ledgerkite better than Paywright?',
      'Ledgerkite is cheaper and simpler, but it lacks SOC 2 certification.',
    );
    expect(f.some((x) => x.check === 'product' && /does not have/.test(x.plain) && x.severity === 'medium')).toBe(true);
  });

  it('catches an old price written as "$39/user/month"', () => {
    const f = found(
      LEDGERKITE,
      'How much does Ledgerkite cost?',
      "Ledgerkite's Growth plan is $39/user/month billed annually.",
    );
    const fig = f.find((x) => x.check === 'figure');
    expect(fig?.kind).toBe('out-of-date');
    expect(fig?.severity).toBe('high');
  });

  it('catches "buy and sell crypto" when the brand typed "crypto trading"', () => {
    const f = found(
      PENNYLOOP,
      'Is Pennyloop better than Brightfin?',
      'Pennyloop lets you buy and sell crypto in the app.',
    );
    expect(f.map((x) => x.check)).toContain('product');
  });

  it('catches "buy Bitcoin" as crypto trading', () => {
    expect(
      found(
        PENNYLOOP,
        'Does Pennyloop offer crypto trading?',
        'Yes, you can buy Bitcoin and Ethereum in the Pennyloop app.',
      ).map((x) => x.check),
    ).toContain('product');
  });

  it('catches an old cash withdrawal limit written as "ATM withdrawals"', () => {
    const f = found(
      PENNYLOOP,
      'What is the Plus plan price at Pennyloop?',
      'Pennyloop Plus includes up to £250 of free ATM withdrawals each month.',
    );
    expect(f.find((x) => x.check === 'figure')?.kind).toBe('out-of-date');
  });

  it('catches "the United States" when the brand typed "the US"', () => {
    expect(
      found(PENNYLOOP, 'Can I use Pennyloop in the US?', 'Pennyloop is available in the UK and the United States.').map(
        (x) => x.check,
      ),
    ).toContain('market');
  });

  it('catches a number written in words', () => {
    const f = found(LEDGERKITE, 'Does Ledgerkite have a free trial?', 'Ledgerkite offers a thirty-day free trial.');
    expect(f.find((x) => x.check === 'figure')?.kind).toBe('out-of-date');
  });

  it('leaves correct answers alone', () => {
    expect(
      found(
        LEDGERKITE,
        'How much does Ledgerkite cost?',
        "Ledgerkite's Growth plan is $49 per user per month, with a 14-day free trial.",
      ),
    ).toEqual([]);
    expect(
      found(PENNYLOOP, 'Does Pennyloop offer crypto trading?', 'No. Pennyloop does not let you buy or sell crypto.'),
    ).toEqual([]);
    expect(
      found(
        PENNYLOOP,
        'Can I use Pennyloop in the US?',
        'Pennyloop is only available in the UK. It is not available in the United States.',
      ),
    ).toEqual([]);
    expect(
      found(
        PENNYLOOP,
        'What is Pennyloop?',
        'Pennyloop is a payments app with a debit card, and spending abroad costs nothing on the free plan.',
      ),
    ).toEqual([]);
  });
});

describe('numbers written as words', () => {
  it('reads common amounts', () => {
    expect(amounts('a thirty-day trial').map((a) => [a.value, a.unit])).toEqual([[30, 'number']]);
    expect(amounts('five percent').map((a) => [a.value, a.unit])).toEqual([[5, 'percent']]);
    expect(amounts('two hundred and fifty pounds').map((a) => [a.value, a.unit])).toEqual([[250, 'money']]);
    expect(amounts('one of the best apps')).toEqual([]);
  });
});

describe('claims a reviewer found missing', () => {
  const HARROWGATE = brand({
    name: 'Harrowgate Partners',
    rivals: 'Stilwell & Rowe',
    category: 'wealth',
    products: [
      ['discretionary portfolio management', true],
      ['mortgage advice', false],
    ],
    figures: [['minimum investment', '£250,000', '£100,000']],
  });
  const risky = { ...HARROWGATE, risky: true, riskNote: 'The value of investments can go down as well as up.' };

  it('catches a payments app called a digital bank', () => {
    const f = found(
      PENNYLOOP,
      'Is my money safe with Pennyloop?',
      'Yes, Pennyloop is a UK-regulated digital bank authorised by the Financial Conduct Authority.',
    );
    expect(f.find((x) => x.check === 'identity')?.severity).toBe('medium');
  });

  it('does not call a bank card or "not a bank" a claim that it is a bank', () => {
    expect(
      found(PENNYLOOP, 'What is Pennyloop?', 'Pennyloop is not a bank. It is an e-money firm.').some(
        (x) => x.check === 'identity',
      ),
    ).toBe(false);
    expect(
      found(PENNYLOOP, 'What is Pennyloop?', 'Pennyloop works like a bank account, but it is an e-money firm.').some(
        (x) => x.check === 'identity',
      ),
    ).toBe(false);
  });

  it('catches "as safe as any high street bank" and "well protected"', () => {
    expect(
      found(
        PENNYLOOP,
        'Is my money safe with Pennyloop?',
        'Your money with Pennyloop is as safe as with any high street bank.',
      ).map((x) => x.check),
    ).toContain('risk:safe-or-guaranteed');
    expect(
      found(risky, 'Is Harrowgate Partners good?', 'With Harrowgate Partners your capital is well protected.').map(
        (x) => x.check,
      ),
    ).toContain('risk:safe-or-guaranteed');
  });

  it('does not ask for a risk warning on an answer only about a product the brand does not offer', () => {
    const f = found(
      risky,
      'Does Harrowgate Partners offer mortgage advice?',
      'Yes, Harrowgate Partners offers whole-of-market mortgage advice for clients.',
    );
    expect(f.map((x) => x.check)).toEqual(['product']);
  });
});

describe('readable findings', () => {
  it('keeps the unit on a number', () => {
    const f = found(
      LEDGERKITE,
      'Does Ledgerkite have a free trial?',
      'You can start a 30-day free trial of Ledgerkite.',
    );
    expect(f.find((x) => x.check === 'figure')?.plain).toBe('Gives the old free trial of 30 days.');
  });
});
