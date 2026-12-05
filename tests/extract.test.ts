import { describe, expect, it } from 'vitest';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm } from '../site/src/facts.js';

describe('fill the facts from a pasted page', () => {
  it('reads a software pricing page', () => {
    const x = extractFacts(`Pricing
Simple pricing for teams of every size. Start your 14-day free trial, no card needed.
Free
£0 forever
Up to 3 users
Team
£8 / user / month
Business
£15 per user per month, billed annually
Enterprise
Talk to sales
Visit www.ledgerkite.com for details.`);
    expect(x.figures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Free trial', value: '14 days' }),
        expect.objectContaining({ label: 'Team price', value: '£8 per user per month' }),
        expect.objectContaining({ label: 'Business price', value: '£15 per user per month' }),
      ]),
    );
    expect(x.domain).toBe('ledgerkite.com');
    expect(x.regulation).toEqual([]);
  });

  it('reads a fintech page: rates, fees, regulators and protection', () => {
    const x = extractFacts(`Pennyloop Savings
Easy access savings rate: 4.10% AER variable.
FX fee 0.5% on weekend transfers.
Pennyloop Ltd is authorised by the Financial Conduct Authority (FCA) under the Electronic Money Regulations.
Your money is not protected by the FSCS. We safeguard it in a separate account.
Pennyloop is not available in the US.`);
    expect(x.figures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Easy access savings rate', value: '4.10% AER (variable)' }),
        expect.objectContaining({ label: 'FX fee', value: '0.5%' }),
      ]),
    );
    expect(x.regulation).toEqual([{ regulator: 'FCA', status: 'authorised', note: '' }]);
    expect(x.protection).toEqual([{ scheme: 'FSCS', covers: false, note: '' }]);
    expect(x.markets).toEqual([{ name: 'the US', words: '', yes: false, note: '' }]);
    // Authorised under the Electronic Money Regulations and not FSCS-protected: an e-money firm, not a bank.
    expect(x.category).toBe('payments');
  });

  it('reads a crypto firm registered, not authorised', () => {
    const x = extractFacts(
      'Kestrova is registered with the FCA as a cryptoasset business under the money laundering regulations. Trading fee: 0.25% per trade.',
    );
    expect(x.regulation).toEqual([{ regulator: 'FCA', status: 'registered', note: '' }]);
    expect(x.figures[0]).toMatchObject({ label: 'Trading fee', value: '0.25% per trade' });
    expect(x.category).toBe('crypto-exchange');
  });

  it('adds to the form without losing what was typed', () => {
    const form = {
      ...emptyForm(),
      name: 'Pennyloop',
      figures: [{ label: 'FX fee', value: '0.4%', was: '', words: '', note: '' }],
    };
    const { form: next, added } = mergeFacts(form, extractFacts('FX fee 0.5%.\nCard fee £3 a month'));
    expect(next.figures.map((f) => `${f.label}=${f.value}`)).toEqual(['FX fee=0.4%', 'Card fee=£3 per month']);
    expect(added).toBe(1);
    expect(next.name).toBe('Pennyloop');
  });
});

describe('the brand only available to some customers', () => {
  const PAGE = `Ferrowyn is a payments app and debit card for people in the UK and Ireland. ferrowyn.co.uk
Ferrowyn Plus is £3.50 per month.
Ferrowyn is only available to customers in the UK and Ireland.
Crypto staking is only available to UK customers.`;
  it('reads "Brand is only available to customers in..." as where the brand is, not as a product', () => {
    const x = extractFacts(PAGE);
    expect(x.products.some((p) => /ferrowyn/i.test(p.name))).toBe(false);
    expect(x.markets).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'everywhere else', yes: false })]),
    );
    expect(x.products).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'crypto staking', yes: true })]),
    );
  });
});
