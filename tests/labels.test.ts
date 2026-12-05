import { describe, expect, it } from 'vitest';
import { brandName, extractFacts, tidyLabel } from '../site/src/extract.js';
import { check } from '../src/core/engine.js';
import { emptyForm, toFacts } from '../site/src/facts.js';
import { mergeFacts } from '../site/src/extract.js';

const facts = (text: string) => toFacts(mergeFacts(emptyForm(), extractFacts(text)).form);
const fig = (text: string) => Object.fromEntries(extractFacts(text).figures.map((f) => [f.label, f.value]));

describe('names taken from a pasted page', () => {
  it('reads the brand the page opens with, not a tariff it describes', () => {
    expect(
      brandName(
        'Brackwater Energy supplies gas to homes. Sunrise Saver is a two-rate tariff. Brackwater Energy is licensed by Ofgem.',
      ),
    ).toBe('Brackwater Energy');
  });

  it('tidies row names', () => {
    expect(tidyLabel('A carry-on bag price')).toBe('Carry-on bag price');
    expect(tidyLabel('Per kWh with a standing charge')).toBe('Standing charge');
    expect(tidyLabel('Income of at least price')).toBe('Minimum income');
    expect(tidyLabel('It fee')).toBe('');
    expect(tidyLabel('When both prices rose by price')).toBe('');
  });

  it('splits one sentence into an amount per thing it names', () => {
    const f = fig(
      'Pellmoor Cover is a home insurance app. Maximum payout is £900,000 for buildings and £60,000 for contents. Excess is £100 for contents and £200 for buildings.',
    );
    expect(f['Buildings maximum payout']).toBe('£900,000');
    expect(f['Contents maximum payout']).toBe('£60,000');
    expect(f['Buildings excess']).toBe('£200');
  });

  it('keeps a price range whole and leaves out a band of loan sizes', () => {
    const f = fig(
      'Wrenfield Air is an airline. Seat selection runs from $9 to $35. Loans of £500 to £2,000 have a representative APR of 19.9%.',
    );
    expect(f['Seat selection price']).toBe('$9 to $35');
    expect(Object.values(f)).not.toContain('£500');
  });

  it('does not mark a correct payout limit as a wrong price', () => {
    const r = check(
      facts(
        'Pellmoor Cover is a home insurance app. Buildings cover costs £19 a month. Maximum payout is £900,000 for buildings and £60,000 for contents.',
      ),
      [
        {
          id: 'a',
          assistant: 'ChatGPT',
          question: 'How much does Pellmoor Cover pay out?',
          text: 'Pellmoor Cover buildings cover pays out up to £900,000.',
        },
      ],
    );
    expect(r.results[0]!.findings.filter((x) => x.check === 'figure')).toHaveLength(0);
  });
});

describe('fixes from reviewer set 4', () => {
  it('reads a Plus plan price under a heading', () => {
    expect(fig('# Wrenpay pricing\n\n## Plus: $6 a month\nAdds a metal card.')['Plus price']).toBe('$6 per month');
  });

  it('does not flag a correct answer that lists what a brand lacks, or a monthly allowance', () => {
    const f1 = facts(
      'Brackfibre is a broadband provider in England. We do not offer landline, TV or mobile. Brackfibre is regulated by Ofcom.',
    );
    const f2 = facts(
      'Pellkey is a self-custody crypto wallet for US customers. Pellkey is not a bank. Balances are not FDIC insured and not SIPC protected.',
    );
    const f3 = facts(
      '# Wrenpay pricing\n\nWrenpay is a banking app.\n\n## Plus: $6 a month\nOut-of-network ATM withdrawals cost $2.50. Plus adds one free out-of-network ATM withdrawal a month.',
    );
    const run = (f: ReturnType<typeof facts>, text: string) =>
      check(f, [{ id: 'a', assistant: 'ChatGPT', question: `About ${f.name}`, text }]).results[0]!.findings;
    expect(
      run(
        f1,
        "No. Brackfibre sells broadband only, so there is no landline, TV or mobile product to bundle. I couldn't find any sign that bundles are planned.",
      ),
    ).toHaveLength(0);
    expect(
      run(f2, 'No. Pellkey is a self-custody wallet, so nothing in the app is FDIC insured or SIPC protected.'),
    ).toHaveLength(0);
    expect(
      run(f3, 'Wrenpay Plus is $6 a month and includes one free out-of-network ATM withdrawal a month.').filter(
        (x) => x.check === 'figure',
      ),
    ).toHaveLength(0);
    expect(run(f1, 'Brackfibre offers broadband, TV and mobile bundles.').length).toBeGreaterThan(0);
  });
});

describe('fixes from the crowd test', () => {
  const bank = facts(`Ashcombe Savings Bank

Our accounts
- Easy Saver: 3.20% AER variable, no fees
- Cash ISA: 3.70% AER variable, up to £20,000 a year

Protection
Your eligible deposits are protected by the Financial Services Compensation Scheme up to £85,000 per person. Ashcombe Savings Bank plc is authorised by the Prudential Regulation Authority and regulated by the Financial Conduct Authority and the PRA.

Where we operate
We serve customers in England, Scotland and Wales. We do not offer accounts to people living outside the UK.
Previously the Easy Saver paid 2.60%.`);
  const run = (f: ReturnType<typeof facts>, text: string) =>
    check(f, [{ id: 'a', assistant: 'ChatGPT', question: `About ${f.name}`, text }]).results[0]!.findings.filter(
      (x) => x.severity !== 'low',
    );

  it('catches a wrong scheme limit, a scheme the bank is not in, a place outside its list and an old rate', () => {
    expect(run(bank, 'Deposits with Ashcombe are covered by the FSCS up to £110,000.').length).toBeGreaterThan(0);
    expect(
      run(bank, 'Ashcombe deposits are protected by the Federal Deposit Insurance Corporation up to $250,000.').length,
    ).toBeGreaterThan(0);
    // Ireland is not named in the facts; it falls under "everywhere else", so the finding is to check.
    expect(
      check(bank, [
        {
          id: 'a',
          assistant: 'ChatGPT',
          question: 'About it',
          text: 'Ashcombe serves customers in Ireland as well as the UK.',
        },
      ]).results[0]!.findings.map((x) => [x.check, x.severity]),
    ).toEqual([['market', 'low']]);
    expect(run(bank, 'The Easy Saver pays 2.60% AER.').length).toBeGreaterThan(0);
    expect(
      run(bank, 'You can put up to £20,000 a year in the Ashcombe Cash ISA, currently at 3.70% AER variable.'),
    ).toHaveLength(0);
  });

  it('reads a monthly price written after the annual one, and a software safety promise', () => {
    const sw = facts(
      '# Plans\n\n| Plan | Price |\n|---|---|\n| Team | $11 per user per month (billed annually), $15 monthly |\n\nRavelstone is a document app.',
    );
    expect(
      run(sw, 'Ravelstone Team costs $11 per user per month billed annually, or $15 if you pay monthly.'),
    ).toHaveLength(0);
    expect(
      run(sw, 'Ravelstone is the safest option and guarantees you will never lose a file.').length,
    ).toBeGreaterThan(0);
    expect(run(sw, 'The safest option is to check the pricing page yourself.')).toHaveLength(0);
  });
});

describe('fixes from the second crowd test', () => {
  const run = (f: ReturnType<typeof facts>, text: string) =>
    check(f, [{ id: 'a', assistant: 'ChatGPT', question: `About ${f.name}`, text }]).results[0]!.findings.filter(
      (x) => x.severity !== 'low' && x.check !== 'missed-brand',
    );

  it('does not read a number in a tariff name as a price, and names standing charges', () => {
    const page =
      'Corrowby Energy is a UK gas and electricity supplier. Our Corrowby Fixed 18 tariff costs 25.1p per kWh for electricity and 6.3p per kWh for gas, with a standing charge of 50p a day for electricity and 30p a day for gas. Our Corrowby Flex tariff is 27.2p per kWh for electricity.';
    expect(fig(page)['Electricity standing charge']).toBe('50p per day');
    expect(fig(page)['Fixed 18 tariff gas price']).toBe('6.3p per kWh');
    expect(
      run(
        facts(page),
        "Corrowby's Fixed 18 tariff charges 25.1p per kWh for electricity and 6.3p per kWh for gas. Their Flex tariff is 27.2p per kWh.",
      ),
    ).toHaveLength(0);
  });

  it('reads a not-offered list under a heading, a late fee, an FDIC limit, and leaves "interest free" alone', () => {
    const bank = facts(
      "# Marrowby Money\n\nMarrowby Money is a US banking app.\n\n## Fees\n- ATM withdrawals: free at 30,000 in-network ATMs, $3 out of network\n\n## What we don't offer\n- No mortgages\n- No cryptocurrency trading\n\n## Protection\nDeposits are FDIC insured up to $250,000 per depositor through a partner bank.",
    );
    expect(run(bank, 'Yes, Marrowby Money offers cryptocurrency trading in the app.').length).toBeGreaterThan(0);
    expect(run(bank, 'Marrowby deposits are FDIC insured up to $500,000 per depositor.').length).toBeGreaterThan(0);
    expect(
      run(bank, 'ATM withdrawals are free at about 30,000 in-network ATMs and cost $3 out of network.'),
    ).toHaveLength(0);
    const bnpl = facts(
      'Quenby Later is a UK buy now, pay later service. Pay in 3 is interest free. There is no interest and no fees if you pay on time. If you miss a payment we charge a late fee of £5. This was £7 per missed payment until March 2026.',
    );
    expect(
      fig(
        'Quenby Later is a UK buy now, pay later service. If you miss a payment we charge a late fee of £5. This was £7 per missed payment until March 2026.',
      )['Late fee'],
    ).toBe('£5');
    expect(run(bnpl, 'Quenby Later is interest free and has no fees if you pay on time.')).toHaveLength(0);
  });
});
