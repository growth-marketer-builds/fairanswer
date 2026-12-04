import { describe, expect, it } from 'vitest';
import { brandName, extractFacts, tidyLabel } from '../site/src/extract.js';
import { check } from '../src/core/engine.js';
import { emptyForm, toFacts } from '../site/src/facts.js';
import { mergeFacts } from '../site/src/extract.js';

const facts = (text: string) => toFacts(mergeFacts(emptyForm(), extractFacts(text)).form);
const fig = (text: string) => Object.fromEntries(extractFacts(text).figures.map((f) => [f.label, f.value]));

describe('names taken from a pasted page', () => {
  it('reads the brand the page opens with, not a tariff it describes', () => {
    expect(brandName('Brackwater Energy supplies gas to homes. Sunrise Saver is a two-rate tariff. Brackwater Energy is licensed by Ofgem.')).toBe('Brackwater Energy');
  });

  it('tidies row names', () => {
    expect(tidyLabel('A carry-on bag price')).toBe('Carry-on bag price');
    expect(tidyLabel('Per kWh with a standing charge')).toBe('Standing charge');
    expect(tidyLabel('Income of at least price')).toBe('Minimum income');
    expect(tidyLabel('It fee')).toBe('');
    expect(tidyLabel('When both prices rose by price')).toBe('');
  });

  it('splits one sentence into an amount per thing it names', () => {
    const f = fig('Pellmoor Cover is a home insurance app. Maximum payout is £900,000 for buildings and £60,000 for contents. Excess is £100 for contents and £200 for buildings.');
    expect(f['Buildings maximum payout']).toBe('£900,000');
    expect(f['Contents maximum payout']).toBe('£60,000');
    expect(f['Buildings excess']).toBe('£200');
  });

  it('keeps a price range whole and leaves out a band of loan sizes', () => {
    const f = fig('Wrenfield Air is an airline. Seat selection runs from $9 to $35. Loans of £500 to £2,000 have a representative APR of 19.9%.');
    expect(f['Seat selection price']).toBe('$9 to $35');
    expect(Object.values(f)).not.toContain('£500');
  });

  it('does not mark a correct payout limit as a wrong price', () => {
    const r = check(facts('Pellmoor Cover is a home insurance app. Buildings cover costs £19 a month. Maximum payout is £900,000 for buildings and £60,000 for contents.'), [
      { id: 'a', assistant: 'ChatGPT', question: 'How much does Pellmoor Cover pay out?', text: 'Pellmoor Cover buildings cover pays out up to £900,000.' },
    ]);
    expect(r.results[0]!.findings.filter((x) => x.check === 'figure')).toHaveLength(0);
  });
});

describe('fixes from blind set 4', () => {
  it('reads a Plus plan price under a heading', () => {
    expect(fig('# Wrenpay pricing\n\n## Plus: $6 a month\nAdds a metal card.')['Plus price']).toBe('$6 per month');
  });

  it('does not flag a correct answer that lists what a brand lacks, or a monthly allowance', () => {
    const f1 = facts('Brackfibre is a broadband provider in England. We do not offer landline, TV or mobile. Brackfibre is regulated by Ofcom.');
    const f2 = facts('Pellkey is a self-custody crypto wallet for US customers. Pellkey is not a bank. Balances are not FDIC insured and not SIPC protected.');
    const f3 = facts('# Wrenpay pricing\n\nWrenpay is a banking app.\n\n## Plus: $6 a month\nOut-of-network ATM withdrawals cost $2.50. Plus adds one free out-of-network ATM withdrawal a month.');
    const run = (f: ReturnType<typeof facts>, text: string) => check(f, [{ id: 'a', assistant: 'ChatGPT', question: `About ${f.name}`, text }]).results[0]!.findings;
    expect(run(f1, "No. Brackfibre sells broadband only, so there is no landline, TV or mobile product to bundle. I couldn't find any sign that bundles are planned.")).toHaveLength(0);
    expect(run(f2, 'No. Pellkey is a self-custody wallet, so nothing in the app is FDIC insured or SIPC protected.')).toHaveLength(0);
    expect(run(f3, 'Wrenpay Plus is $6 a month and includes one free out-of-network ATM withdrawal a month.').filter((x) => x.check === 'figure')).toHaveLength(0);
    expect(run(f1, 'Brackfibre offers broadband, TV and mobile bundles.').length).toBeGreaterThan(0);
  });
});
