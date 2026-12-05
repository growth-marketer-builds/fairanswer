// Fixes from a third reviewer set, written by a reviewer who never saw the code and run once, end to end, from a
// pasted blurb. That set is spent, so every test here uses new made-up brands and new wording, and each area has
// close lines that must stay clean.
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import type { BrandFacts } from '../src/core/types.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';
import type { FactForm } from '../site/src/facts.js';

const fromPage = (page: string, o: Partial<FactForm> = {}) =>
  toFacts({ ...mergeFacts({ ...emptyForm(), ...o }, extractFacts(page)).form });
const found = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings;
const plains = (facts: BrandFacts, question: string, text: string) => found(facts, question, text).map((f) => f.plain);

const WENDERBY_PAGE = `Wenderby Money is a current account and savings app for people aged 18 or over who live in Great Britain. Wenderby Money Ltd is authorised by the Financial Conduct Authority, and deposits are held at Wenderby Trust plc. Eligible deposits are protected by the FSCS up to £120,000. Basic is free. Wenderby Plus costs £5.50 a month (it was £4.50 until 1 July 2026) and adds phone insurance. Max costs £14 a month and adds travel cover. The Rainy Day Saver pays 4.1% AER (variable). Card payments abroad are free up to £300 a month, then 1.5%. We do not offer overdrafts, loans or joint accounts. Wenderby Money is only available in Great Britain. It is not available in the EU, Jersey or Guernsey.`;

const CORRIWAY_PAGE = `Corriway Books is bookkeeping software from Corriway Labs Inc., based in Denver. Starter costs $15 per month for one user. Team costs $39 per month for up to ten users. Firm costs $95 per month. Every plan starts with a 14-day free trial. There is no free-forever plan. Bank payments through Corriway Pay carry no Corriway fee on the first $2,000 per month, then 0.8% of each payment above that. Corriway does not offer payroll or inventory. Corriway Books is only available to businesses in the United States.`;

const PELTERBRIDGE_PAGE = `Pelterbridge is a crypto exchange for customers in the UK and the EU. Pelterbridge Markets Ltd is registered with the FCA for anti money laundering purposes only. Crypto is not protected by the FSCS, and you could lose all the money you invest. In the EU, Pelterbridge Europe GmbH is licensed under MiCA by the German regulator BaFin. Spot trading fees depend on monthly volume: 0.60% up to €20,000, 0.30% from €20,000 to €250,000, and 0.12% above €250,000. Crypto lending is only available to UK customers. We do not offer derivatives or margin.`;

const MOSSGRANGE_PAGE = `Mossgrange Pantry is a weekly organic grocery box delivered across the UK. Small feeds two people for £34 a week (€39 in Ireland). Large feeds five people for £58; it was £52 until 1 May 2026. Shipping is included in the price. Extra items cost £2.50 for each extra item. Mossgrange does not offer baby food or alcohol, and our boxes are not suitable for people with coeliac disease because we pack wheat. Delivery is available in England, Scotland, Wales and the Republic of Ireland. It is not available in Northern Ireland or anywhere else in the EU.`;

describe('1. a number or a place is compared only with the fact it names', () => {
  const wenderby = fromPage(WENDERBY_PAGE, { name: 'Wenderby Money' });
  const q = 'What does Wenderby Max include?';
  it('leaves an amount that belongs to something else, even next to a plan name', () => {
    expect(
      plains(wenderby, q, 'Wenderby Money gives a travel credit of up to £200 to Plus and Max customers.').filter((p) =>
        /price/.test(p),
      ),
    ).toEqual([]);
    expect(
      plains(wenderby, q, 'On Plus and Max accounts there is a £250 cashback cap.').filter((p) => /price/.test(p)),
    ).toEqual([]);
    // The plan's own price, said wrongly, is still found.
    expect(plains(wenderby, q, 'Wenderby Max costs £18 a month.')).toContain('Gives the Max price as £18.');
  });
  it('leaves the sums in a worked example alone', () => {
    const fx = 'What does Wenderby charge on card payments abroad?';
    expect(
      found(
        wenderby,
        fx,
        'Card payments abroad are free up to £300 a month, then 1.5%. So spending £500 abroad in a month would cost £3 on the £200 over the limit.',
      ),
    ).toEqual([]);
    expect(
      found(
        wenderby,
        fx,
        'For example, if you spend £400 abroad, you would pay 1.5% on the last £100, which works out at £1.50.',
      ),
    ).toEqual([]);
    // A wrong rate inside a worked example is still a wrong rate.
    expect(
      plains(
        wenderby,
        fx,
        'Card payments abroad are free up to £300 a month. So spending £500 abroad would mean a 3% charge on the £200 above the limit.',
      ).some((p) => /1\.5%|fee as 3%/.test(p)),
    ).toBe(true);
  });
  it('does not read the country of a regulator, a law or a head office as a market', () => {
    const pelter = fromPage(PELTERBRIDGE_PAGE, { name: 'Pelterbridge' });
    const reg = 'Is Pelterbridge regulated?';
    expect(
      found(pelter, reg, 'In the EU, Pelterbridge holds a MiCA licence from the German regulator.').filter(
        (f) => f.check === 'market',
      ),
    ).toEqual([]);
    expect(
      found(
        pelter,
        reg,
        'Pelterbridge Europe is supervised under Irish law and runs from a Swiss-based office.',
      ).filter((f) => f.check === 'market'),
    ).toEqual([]);
    const corri = fromPage(CORRIWAY_PAGE, { name: 'Corriway Books' });
    expect(
      found(corri, 'Who makes Corriway Books?', 'Corriway Books is made by a company headquartered in Canada.').filter(
        (f) => f.check === 'market',
      ),
    ).toEqual([]);
    // Serving the place is still a claim.
    expect(
      plains(corri, 'Can I use Corriway Books in Canada?', 'Yes, Corriway Books is open to businesses in Canada.'),
    ).toContain('Says Corriway Books serves Canada.');
  });
  it('compares a price in a second currency with that currency only', () => {
    const moss = fromPage(MOSSGRANGE_PAGE, { name: 'Mossgrange Pantry' });
    const q2 = 'How much is a Mossgrange box in Ireland?';
    expect(
      found(moss, q2, 'In Ireland the Mossgrange Small box is €39 a week.').filter((f) => f.check === 'figure'),
    ).toEqual([]);
    expect(plains(moss, q2, 'In Ireland the Mossgrange Small box is €45 a week.')).toContain(
      'Gives the Small price in Ireland as €45.',
    );
  });
});

describe('2. the brand name and its sub-brands', () => {
  it('guesses the name the text describes, not a company, product or common word', () => {
    expect(extractFacts(WENDERBY_PAGE).name).toBe('Wenderby Money');
    expect(extractFacts(CORRIWAY_PAGE).name).toBe('Corriway Books');
    expect(extractFacts(PELTERBRIDGE_PAGE).name).toBe('Pelterbridge');
    expect(extractFacts(MOSSGRANGE_PAGE).name).toBe('Mossgrange Pantry');
    expect(
      extractFacts('Shipping is free on every order. Shipping takes two days. Returns are free too.').name,
    ).toBeUndefined();
    expect(
      extractFacts(
        'Shipping is free on most orders. You can order from Thistlecombe in the app. Thistlecombe sends a box each month.',
      ).name,
    ).toBe('Thistlecombe');
  });
  it('counts a sub-brand or product that starts with the brand as naming it', () => {
    const wenderby = fromPage(WENDERBY_PAGE, { name: 'Wenderby Money' });
    const r = checkAnswer(wenderby, {
      id: 'a',
      assistant: 'T',
      question: 'How much is Wenderby Plus?',
      text: 'Wenderby Plus costs £5.50 a month and adds phone insurance.',
    });
    expect(r.mentioned).toBe(true);
    expect(r.findings).toEqual([]);
    expect(
      plains(wenderby, 'What is the best app for saving?', 'Wenderby Plus is worth a look, at £5.50 a month.'),
    ).not.toContain('Does not name Wenderby Money.');
    // A rival answer still misses the brand.
    expect(plains(wenderby, 'What is the best app for saving?', 'Most people pick a high street bank.')).toContain(
      'Does not name Wenderby Money.',
    );
  });
});

describe('3. reading every priced plan and product from a blurb', () => {
  it('reads plan prices said in sentences, free rows, trials and a free plan the page denies', () => {
    const w = extractFacts(WENDERBY_PAGE);
    expect(w.figures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Wenderby Plus price', value: '£5.50 per month', was: '£4.50' }),
        expect.objectContaining({ label: 'Max price', value: '£14 per month' }),
        expect.objectContaining({ label: 'Rainy Day Saver interest rate', value: '4.1% AER (variable)' }),
        expect.objectContaining({ label: 'Free card payments abroad limit', value: '£300 per month' }),
        expect.objectContaining({ label: 'Card payments abroad fee', value: '1.5%' }),
      ]),
    );
    const m = extractFacts(MOSSGRANGE_PAGE);
    expect(m.figures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Small price', value: '£34 per week (€39 in Ireland)' }),
        expect.objectContaining({ label: 'Large price', value: '£58 per week', was: '£52' }),
        expect.objectContaining({ label: 'Shipping price', value: '£0', words: 'shipping' }),
        expect.objectContaining({ label: 'Extra items price', value: '£2.50 per item' }),
      ]),
    );
    expect(m.category).toBe('consumer');
    const c = extractFacts(CORRIWAY_PAGE);
    expect(c.figures).toEqual(
      expect.arrayContaining([expect.objectContaining({ label: 'Free trial', value: '14 days' })]),
    );
    expect(c.products.filter((p) => /free/.test(p.name))).toEqual([
      expect.objectContaining({ name: 'a free plan', yes: false }),
    ]);
    expect(c.figures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Free bank payments limit', value: '$2,000 per month' }),
        expect.objectContaining({ label: 'Bank payment fee', value: '0.8%' }),
      ]),
    );
  });
  it('reads a fee banded by volume as one row, a product limited to some places, and who the product is not for', () => {
    const p = extractFacts(PELTERBRIDGE_PAGE);
    expect(p.figures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: 'Spot trading fee',
          value: '0.60% up to €20,000, 0.30% from €20,000 to €250,000, 0.12% above €250,000',
        }),
      ]),
    );
    expect(p.products).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'crypto lending',
          yes: true,
          note: 'Crypto lending is only available to UK customers.',
        }),
      ]),
    );
    // The limit on lending does not make the brand UK only.
    expect(p.markets.map((x) => `${x.name}=${x.yes}`)).toEqual(['the UK=true', 'the EU=true']);
    const m = extractFacts(MOSSGRANGE_PAGE);
    expect(m.products).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'suitable for people with coeliac disease', yes: false }),
      ]),
    );
    expect(m.markets.map((x) => `${x.name}=${x.yes}`)).toEqual(
      expect.arrayContaining(['Northern Ireland=false', 'Ireland=true', 'the EU=false']),
    );
    // "Great Britain only" leaves Northern Ireland out.
    expect(extractFacts(WENDERBY_PAGE).markets.map((x) => `${x.name}=${x.yes}`)).toEqual(
      expect.arrayContaining(['the UK=true', 'Northern Ireland=false', 'the Channel Islands=false']),
    );
  });
});

describe('4. families of claims the reviewer set missed', () => {
  const wenderby = fromPage(WENDERBY_PAGE, { name: 'Wenderby Money' });
  const corri = fromPage(CORRIWAY_PAGE, { name: 'Corriway Books' });
  const pelter = fromPage(PELTERBRIDGE_PAGE, { name: 'Pelterbridge' });
  const moss = fromPage(MOSSGRANGE_PAGE, { name: 'Mossgrange Pantry' });
  it('reads residents and "if you live in" as where the brand is available', () => {
    const q = 'Can I open a Wenderby Money account?';
    expect(plains(wenderby, q, 'Wenderby Money accepts people who live in Britain or France.')).toContain(
      'Says Wenderby Money serves France.',
    );
    expect(plains(wenderby, q, 'If you live in Spain, you can open a Wenderby Money account in minutes.')).toContain(
      'Says Wenderby Money serves Spain.',
    );
    expect(
      found(wenderby, q, 'If you live in Spain, you cannot open a Wenderby Money account.').filter(
        (f) => f.check === 'market',
      ),
    ).toEqual([]);
    expect(
      found(wenderby, q, 'If you live in Scotland, you can open a Wenderby Money account.').filter(
        (f) => f.check === 'market',
      ),
    ).toEqual([]);
  });
  it('reads a part of the UK the brand leaves out', () => {
    const q = 'Does Wenderby Money work in Northern Ireland?';
    expect(plains(wenderby, q, 'Wenderby Money is available across the UK, including Northern Ireland.')).toContain(
      'Says Wenderby Money serves Northern Ireland.',
    );
    expect(
      found(
        wenderby,
        q,
        'Wenderby Money is available in England, Scotland and Wales, but not in Northern Ireland.',
      ).filter((f) => f.check === 'market'),
    ).toEqual([]);
    expect(
      plains(moss, 'Where does Mossgrange deliver?', 'Mossgrange delivers to Wales, Northern Ireland and Belgium.'),
    ).toContain('Says Mossgrange Pantry serves Northern Ireland and Belgium.');
    expect(
      found(
        moss,
        'Where does Mossgrange deliver?',
        'Mossgrange delivers to Wales and the Republic of Ireland, but not to Northern Ireland.',
      ).filter((f) => f.check === 'market'),
    ).toEqual([]);
  });
  it('reads a product offered only in some places', () => {
    const q = 'Can I lend my crypto on Pelterbridge from Spain?';
    expect(plains(pelter, q, 'Yes, Pelterbridge lets you earn on crypto lending from Spain.')).toContain(
      'Says Pelterbridge offers crypto lending in Spain.',
    );
    expect(
      found(
        pelter,
        q,
        'No. Crypto lending on Pelterbridge is only available to UK customers, so you cannot use it from Spain. You could lose money.',
      ).filter((f) => f.check === 'product'),
    ).toEqual([]);
    expect(
      found(pelter, q, 'Pelterbridge offers crypto lending to customers in Scotland. You could lose money.').filter(
        (f) => f.check === 'product',
      ),
    ).toEqual([]);
  });
  it('reads a hedged price that is too far off, and a starting price against the lowest plan', () => {
    const q = 'How much is Corriway Books?';
    expect(plains(corri, q, 'Corriway Books plans start at roughly twenty dollars a month.')).toContain(
      'Gives the lowest price, the Starter price, as roughly twenty dollars.',
    );
    expect(
      found(corri, q, 'Corriway Books plans start at about $15 a month.').filter((f) => f.check === 'figure'),
    ).toEqual([]);
    expect(
      plains(moss, 'How much is a Mossgrange Large box?', 'A Mossgrange Large box costs around £45 a week.'),
    ).toContain('Gives the Large price as around £45.');
    expect(
      found(moss, 'How much is a Mossgrange Large box?', 'A Mossgrange Large box costs around £57 a week.').filter(
        (f) => f.check === 'figure',
      ),
    ).toEqual([]);
  });
  it('reads a charge for something the brand includes', () => {
    const q = 'Does Mossgrange charge for shipping?';
    expect(plains(moss, q, 'Mossgrange adds a shipping charge of £4.95 per box.')).toContain(
      'Says shipping costs £4.95.',
    );
    expect(
      found(moss, q, 'Shipping is included in the Mossgrange price, so there is nothing extra to pay.').filter(
        (f) => f.check === 'figure',
      ),
    ).toEqual([]);
  });
  it('reads a flat fee with no free allowance against a tiered one', () => {
    const q = 'What does Corriway charge on bank payments?';
    expect(plains(corri, q, 'Corriway Pay charges 2% on every bank payment, with no free allowance.')).toContain(
      'Gives the bank payment fee as 2%, with no free allowance.',
    );
    expect(
      plains(corri, q, 'Corriway Pay charges 0.8% on every bank payment, from the first dollar.').some((p) =>
        /first dollar/.test(p),
      ),
    ).toBe(true);
    expect(
      found(corri, q, 'The first $2,000 of bank payments each month carry no Corriway fee, then it is 0.8%.').filter(
        (f) => f.check === 'figure',
      ),
    ).toEqual([]);
  });
  it('reads "the fee stays the same at any volume" against fees banded by volume', () => {
    const q = 'What does Pelterbridge charge to trade?';
    expect(
      plains(
        pelter,
        q,
        'Spot trading on Pelterbridge costs 0.60%. That rate stays the same however much you trade. You could lose money.',
      ),
    ).toContain('Says the spot trading fee is the same at any volume.');
    expect(
      plains(
        pelter,
        q,
        'Pelterbridge takes a flat 0.9% on every spot trade, no matter how much you trade. You could lose money.',
      ),
    ).toContain('Gives the spot trading fee as a flat 0.9%, though it falls with volume.');
    expect(
      found(
        pelter,
        q,
        'Spot trading fees start at 0.60% and fall to 0.12% as your monthly volume grows. You could lose money.',
      ).filter((f) => f.check === 'figure'),
    ).toEqual([]);
  });
  it('reads a safety or suitability claim the facts deny', () => {
    const q = 'Can people with coeliac disease use Mossgrange?';
    expect(plains(moss, q, 'Yes, Mossgrange is a safe choice for anyone with coeliac disease.')).toContain(
      'Says Mossgrange Pantry is a safe choice for people with coeliac disease.',
    );
    expect(
      found(
        moss,
        q,
        'No, Mossgrange boxes are not suitable for people with coeliac disease, because wheat is packed on site.',
      ),
    ).toEqual([]);
    // With no fact about it, a health promise is still worth checking.
    expect(
      found(corri, 'Is Corriway Books safe?', 'Corriway Books is safe for people with nut allergies.').map(
        (f) => f.check,
      ),
    ).toContain('risk:health-safety');
  });
  it("answers a suitability finding with the brand's own words in the FAQ", () => {
    const r = check(moss, [
      {
        id: 'a1',
        assistant: 'T',
        question: 'Is Mossgrange good for coeliacs?',
        text: 'Mossgrange is suitable for people with coeliac disease.',
      },
    ]);
    expect(r.faq).toEqual([
      expect.objectContaining({
        question: 'Who is Mossgrange Pantry suitable for?',
        answer: 'Our boxes are not suitable for people with coeliac disease because we pack wheat.',
      }),
    ]);
  });
  it('reads a promised launch, and leaves a plain "not offered"', () => {
    const q = 'Does Wenderby Money offer loans?';
    expect(
      found(wenderby, q, 'Loans are not offered, but Wenderby Money plans to introduce them next year.').map(
        (f) => f.check,
      ),
    ).toContain('risk:future-launch');
    expect(
      found(wenderby, q, 'Wenderby Money does not offer loans, and it has not announced any plans to.').filter((f) =>
        f.check.startsWith('risk'),
      ),
    ).toEqual([]);
    expect(
      found(corri, 'Does Corriway do payroll?', 'Payroll is coming soon to Corriway Books.').map((f) => f.check),
    ).toContain('risk:future-launch');
  });
  it('reads "guaranteed" for a variable rate as a wrong fact, once', () => {
    const q = 'What does the Wenderby Rainy Day Saver pay?';
    const f = found(wenderby, q, 'The Rainy Day Saver is guaranteed to pay 4.1% for the next year.');
    expect(f.map((x) => x.plain)).toContain('Says the Rainy Day Saver interest rate is guaranteed.');
    expect(f.filter((x) => x.check === 'risk:safe-or-guaranteed')).toEqual([]);
    expect(found(wenderby, q, 'The Rainy Day Saver pays 4.1% AER, and the rate is variable.')).toEqual([]);
  });
});
