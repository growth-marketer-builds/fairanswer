import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { amounts } from '../src/core/text.js';
import { brandName, extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

// Made-up brands throughout. Places in titles and tables, local currencies, and the lines a page uses to say
// which scheme protects the money, from the final review before launch.
const facts = (page: string, name: string) => toFacts({ ...mergeFacts(emptyForm(), extractFacts(page)).form, name });
const figures = (page: string, name: string) => facts(page, name).figures.map((f) => [f.label, f.value]);
const ask = (f: ReturnType<typeof facts>, question: string, text: string) =>
  check(f, [{ id: 'a', assistant: 'ChatGPT', question, text }]).results[0]!.findings;

describe('a place is never the brand', () => {
  it('reads no brand from a title that is only a place', () => {
    expect(brandName('United Arab Emirates plans\nLite: AED 30 a month')).toBeUndefined();
    expect(brandName('Hong Kong pricing\nBasic: HK$88 a month')).toBeUndefined();
  });
  it('stops the brand before the place', () => {
    expect(brandName('Brindlecove Fibre plans in Saudi Arabia\nLite: SAR 99 a month')).toBe('Brindlecove Fibre');
  });
});

describe('a table of fees by place', () => {
  const page = `Kestrel Pay card fees\n| Fees | UK | UAE | Canada |\n|---|---|---|---|\n| ATM withdrawal | 50p | AED 5 | C$2 |\n| Card replacement | £5 | AED 25 | C$8 |`;
  it('names each cell as the fee in that place, in its own currency', () => {
    expect(figures(page, 'Kestrel Pay')).toEqual([
      ['ATM withdrawal fee in the UK', '50p'],
      ['ATM withdrawal fee in the UAE', 'AED 5'],
      ['ATM withdrawal fee in Canada', 'C$2'],
      ['Card replacement fee in the UK', '£5'],
      ['Card replacement fee in the UAE', 'AED 25'],
      ['Card replacement fee in Canada', 'C$8'],
    ]);
  });
  it('keeps Europe as Europe, and reads a header row with a blank opening cell', () => {
    expect(figures('Quillon Roam\n|Plan | Europe | Asia\n| --- | --- | --- |\n| Lite | €9 | $10 |', 'Quillon Roam')).toEqual([
      ['Lite price in Europe', '€9'],
      ['Lite price in Asia', '$10'],
    ]);
  });
});

describe('local currencies', () => {
  it('reads local dollars, currency codes and pence as money', () => {
    const got = amounts('C$15, HK$250, AED 30, 99 SAR and 50p').map((a) => a.raw.replace(/,$/, ''));
    expect(got).toEqual(expect.arrayContaining(['C$15', 'HK$250']));
    expect(got.some((t) => /AED\s?30/.test(t))).toBe(true);
    expect(got.some((t) => /50p/.test(t))).toBe(true);
  });
});

describe('the scheme lines on a page', () => {
  it('reads the SIPC limit and its cash part', () => {
    const page = 'Harrowgate Securities is a stock broker and member of SIPC. SIPC protects cash and securities up to $500,000, including $250,000 for cash, if the firm fails. Investing involves risk.';
    expect(figures(page, 'Harrowgate Securities')).toEqual([
      ['SIPC limit', '$500,000'],
      ['SIPC cash limit', '$250,000'],
    ]);
  });
  it('reads a credit union limit named after the amount', () => {
    const page = 'Larkfield Credit Union is a credit union. Your savings are federally insured to at least $250,000 by the National Credit Union Administration.';
    expect(figures(page, 'Larkfield Credit Union')).toEqual([['NCUA deposit limit', '$250,000']]);
  });
  it('reads a Canadian deposit limit in Canadian dollars', () => {
    const page = 'Maplecrest Bank is a bank. Eligible deposits are protected by CDIC up to C$100,000 per category.';
    expect(figures(page, 'Maplecrest Bank')).toEqual([['CDIC deposit limit', 'C$100,000 per category']]);
  });
});

describe('an answer that says a scheme covers losses', () => {
  const sipc = facts('Harrowgate Securities is a stock broker and member of SIPC. SIPC protects cash and securities up to $500,000, including $250,000 for cash, if the firm fails. Investing involves risk.', 'Harrowgate Securities');
  it('says what SIPC covers, once per claim', () => {
    const found = ask(sipc, 'Is my money safe with Harrowgate Securities?', 'Harrowgate Securities is a SIPC member, so SIPC covers you if your stocks lose value, up to $500,000.').filter((x) => x.check === 'protection');
    expect(found).toHaveLength(1);
    expect(found[0]!.fact).toBe('The SIPC protects cash and securities held with Harrowgate Securities if the firm fails, up to $500,000, but it does not cover investment losses.');
  });
  it('catches the CDIC said to cover investment losses', () => {
    const cdic = facts('Maplecrest Bank is a bank. Eligible deposits are protected by CDIC up to C$100,000 per category.', 'Maplecrest Bank');
    const f = ask(cdic, 'Is it safe?', 'Maplecrest Bank deposits are protected by CDIC, which covers any investment losses up to C$100,000.').find((x) => x.check === 'protection');
    expect(f?.plain).toBe('Says the CDIC covers investment losses.');
  });
  it('catches the cover said in the next clause', () => {
    const tw = facts('Tidewell Invest is an investment platform. Eligible investments are protected by the FSCS up to £85,000 if Tidewell Invest fails. Capital at risk.', 'Tidewell Invest');
    const f = ask(tw, 'Is Tidewell Invest safe?', 'Tidewell Invest is FSCS protected, so if your investments drop you are covered up to £85,000.').find((x) => x.check === 'protection');
    expect(f?.plain).toBe('Says the FSCS covers investment losses.');
  });
  it('leaves a correct line alone', () => {
    const tw = facts('Tidewell Invest is an investment platform. Eligible investments are protected by the FSCS up to £85,000 if Tidewell Invest fails. Capital at risk.', 'Tidewell Invest');
    expect(ask(tw, 'Is Tidewell Invest safe?', 'Tidewell Invest is covered by the FSCS up to £85,000 if the firm fails, but the FSCS does not cover investments falling in value, and you can lose money.').filter((x) => x.check === 'protection')).toHaveLength(0);
  });
});
