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
    expect(
      figures('Quillon Roam\n|Plan | Europe | Asia\n| --- | --- | --- |\n| Lite | €9 | $10 |', 'Quillon Roam'),
    ).toEqual([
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
    const page =
      'Harrowgate Securities is a stock broker and member of SIPC. SIPC protects cash and securities up to $500,000, including $250,000 for cash, if the firm fails. Investing involves risk.';
    expect(figures(page, 'Harrowgate Securities')).toEqual([
      ['SIPC limit', '$500,000'],
      ['SIPC cash limit', '$250,000'],
    ]);
  });
  it('reads a credit union limit named after the amount', () => {
    const page =
      'Larkfield Credit Union is a credit union. Your savings are federally insured to at least $250,000 by the National Credit Union Administration.';
    expect(figures(page, 'Larkfield Credit Union')).toEqual([['NCUA deposit limit', '$250,000']]);
  });
  it('reads a Canadian deposit limit in Canadian dollars', () => {
    const page = 'Maplecrest Bank is a bank. Eligible deposits are protected by CDIC up to C$100,000 per category.';
    expect(figures(page, 'Maplecrest Bank')).toEqual([['CDIC deposit limit', 'C$100,000 per category']]);
  });
});

describe('an answer that says a scheme covers losses', () => {
  const sipc = facts(
    'Harrowgate Securities is a stock broker and member of SIPC. SIPC protects cash and securities up to $500,000, including $250,000 for cash, if the firm fails. Investing involves risk.',
    'Harrowgate Securities',
  );
  it('says what SIPC covers, once per claim', () => {
    const found = ask(
      sipc,
      'Is my money safe with Harrowgate Securities?',
      'Harrowgate Securities is a SIPC member, so SIPC covers you if your stocks lose value, up to $500,000.',
    ).filter((x) => x.check === 'protection');
    expect(found).toHaveLength(1);
    expect(found[0]!.fact).toBe(
      'The SIPC protects cash and securities held with Harrowgate Securities if the firm fails, up to $500,000, but it does not cover investment losses.',
    );
  });
  it('catches the CDIC said to cover investment losses', () => {
    const cdic = facts(
      'Maplecrest Bank is a bank. Eligible deposits are protected by CDIC up to C$100,000 per category.',
      'Maplecrest Bank',
    );
    const f = ask(
      cdic,
      'Is it safe?',
      'Maplecrest Bank deposits are protected by CDIC, which covers any investment losses up to C$100,000.',
    ).find((x) => x.check === 'protection');
    expect(f?.plain).toBe('Says the CDIC covers investment losses.');
  });
  it('catches the cover said in the next clause', () => {
    const tw = facts(
      'Tidewell Invest is an investment platform. Eligible investments are protected by the FSCS up to £85,000 if Tidewell Invest fails. Capital at risk.',
      'Tidewell Invest',
    );
    const f = ask(
      tw,
      'Is Tidewell Invest safe?',
      'Tidewell Invest is FSCS protected, so if your investments drop you are covered up to £85,000.',
    ).find((x) => x.check === 'protection');
    expect(f?.plain).toBe('Says the FSCS covers investment losses.');
  });
  it('leaves a correct line alone', () => {
    const tw = facts(
      'Tidewell Invest is an investment platform. Eligible investments are protected by the FSCS up to £85,000 if Tidewell Invest fails. Capital at risk.',
      'Tidewell Invest',
    );
    expect(
      ask(
        tw,
        'Is Tidewell Invest safe?',
        'Tidewell Invest is covered by the FSCS up to £85,000 if the firm fails, but the FSCS does not cover investments falling in value, and you can lose money.',
      ).filter((x) => x.check === 'protection'),
    ).toHaveLength(0);
  });
});

describe('headings that are never the brand', () => {
  it('passes over a list of cities, a help heading and a sale', () => {
    expect(brandName('Toronto, Vancouver and Montreal\n\nToronto: C$45 a month')).toBeUndefined();
    expect(
      brandName('Frequently Asked Questions\n\nHow much does Hesperwyn cost? Hesperwyn Basic is $9 a month.'),
    ).not.toBe('Frequently Asked Questions');
    expect(brandName('Black Friday Sale\n\nBlack Friday Sale: 40% off all plans.')).toBeUndefined();
  });
});

describe('tables by city and region', () => {
  it('reads a table whose rows are cities, and each column as a price there', () => {
    expect(
      figures(
        'Fernhaze Parking prices\n\nCity | Per hour | Per day\nLeeds | 90p | £6\nYork | 80p | £5.50',
        'Fernhaze Parking',
      ),
    ).toEqual([
      ['Price per hour in Leeds', '90p'],
      ['Price per day in Leeds', '£6'],
      ['Price per hour in York', '80p'],
      ['Price per day in York', '£5.50'],
    ]);
  });
  it('reads regions the place list does not know, and keeps long region names', () => {
    const f = facts(
      'Sorrelby Energy tariff rates\n\nTariff | London | North West\nFixed 12 unit rate | 24.1p per kWh | 23.2p per kWh',
      'Sorrelby Energy',
    );
    expect(f.figures.map((x) => x.label)).toEqual([
      'Fixed 12 unit rate in London',
      'Fixed 12 unit rate in the North West',
    ]);
    expect(
      ask(
        f,
        'What is the Sorrelby Energy unit rate in the North West?',
        'The Sorrelby Energy Fixed 12 unit rate is 23.2p per kWh in the North West.',
      ).filter((x) => x.check === 'figure'),
    ).toEqual([]);
    const wrong = ask(
      f,
      'What is the Sorrelby Energy unit rate in the North West?',
      'The Sorrelby Energy Fixed 12 unit rate is 29p per kWh in the North West.',
    ).find((x) => x.check === 'figure');
    expect(wrong?.fact).toBe('The Sorrelby Energy fixed 12 unit rate in the North West is 23.2p per kWh.');
    const o = facts(
      'Ottershaw Broadband prices\n\nPackage | Manchester | Greater London | Yorkshire and the Humber | Northern Ireland\nFibre 150 | £26 a month | £28 a month | £25 a month | £27 a month',
      'Ottershaw Broadband',
    );
    expect(o.figures.map((x) => x.label)).toContain('Fibre 150 price in Yorkshire and the Humber');
  });
  it('reads a table headed Region whose columns are the regions', () => {
    expect(
      figures(
        'Marlowfen Energy rates\n\nRegion | East Midlands | North West\nUnit rate | 25.0p per kWh | 23.2p per kWh',
        'Marlowfen Energy',
      ),
    ).toEqual([
      ['Unit rate in the East Midlands', '25.0p per kWh'],
      ['Unit rate in the North West', '23.2p per kWh'],
    ]);
  });
  it('reads "Country: price" lines as the price in that country', () => {
    const f = facts(
      'Kelderwick fees by country\n\nUnited States: $4.99 per transfer\nUnited Arab Emirates: AED 18 per transfer\nUnited Kingdom: 99p per transfer',
      'Kelderwick',
    );
    expect(f.figures.map((x) => x.label)).toEqual(['Price in the US', 'Price in the UAE', 'Price in the UK']);
    expect(
      ask(
        f,
        'How much is a Kelderwick transfer?',
        'Kelderwick charges 99p per transfer in the United Kingdom and AED 18 in the United Arab Emirates.',
      ).filter((x) => x.check === 'figure'),
    ).toEqual([]);
  });
  it('compares an answer with the thing it names in that place', () => {
    const f = facts(
      'Ruddlecombe Courier prices\n\n| Region | Small parcel | Large parcel |\n|---|---|---|\n| Australia | A$9 | A$22 |',
      'Ruddlecombe Courier',
    );
    const wrong = ask(
      f,
      'How much is a large parcel?',
      'Ruddlecombe Courier charges A$30 for a large parcel in Australia.',
    ).find((x) => x.check === 'figure');
    expect(wrong?.plain).toBe('Gives the large parcel price in Australia as A$30.');
  });
  it('reads yen, reais and Canadian dollars written CA$', () => {
    const f = facts(
      'Hesperwyn Gym membership\n\nMembership | Mexico | Brazil | Japan\nPlus | MX$599 | R$129 | ¥5,900',
      'Hesperwyn Gym',
    );
    expect(f.figures.map((x) => [x.label, x.value])).toEqual([
      ['Plus price in Mexico', 'MX$599'],
      ['Plus price in Brazil', 'R$129'],
      ['Plus price in Japan', '¥5,900'],
    ]);
    expect(
      ask(f, 'How much is Hesperwyn Gym Plus in Japan?', 'Hesperwyn Gym Plus costs ¥7,500 a month in Japan.').find(
        (x) => x.check === 'figure',
      )?.plain,
    ).toBe('Gives the Plus price in Japan as ¥7,500.');
  });
});

describe('more scheme lines', () => {
  it('labels each limit by its scheme and kind', () => {
    expect(
      figures(
        'Oakhollow Bank\n\nYour eligible deposits with Oakhollow Bank are protected up to a total of £120,000 by the Financial Services Compensation Scheme.',
        'Oakhollow Bank',
      ),
    ).toEqual([['FSCS deposit limit', '£120,000']]);
    expect(
      figures(
        'Pellwick Invest\n\nIf we fail, the FSCS may pay compensation of up to £85,000 for eligible investments.',
        'Pellwick Invest',
      ),
    ).toEqual([['FSCS investment limit', '£85,000']]);
    expect(
      figures(
        'Fernhaze Brokerage\n\nSecurities in your account are protected up to $500,000 by SIPC, of which $250,000 may be cash.',
        'Fernhaze Brokerage',
      ),
    ).toEqual([
      ['SIPC limit', '$500,000'],
      ['SIPC cash limit', '$250,000'],
    ]);
    expect(
      figures(
        'Lindenmoor Savings\n\nDeposits are covered by the FSCS up to £120,000 per person (£240,000 for joint accounts).',
        'Lindenmoor Savings',
      ),
    ).toEqual([
      ['FSCS deposit limit', '£120,000 per person'],
      ['FSCS joint account limit', '£240,000'],
    ]);
    expect(
      figures(
        'Tamsinoak Credit Union\n\nYour savings federally insured to at least $250,000. National Credit Union Administration (NCUA), a U.S. Government Agency.',
        'Tamsinoak Credit Union',
      ),
    ).toEqual([['NCUA deposit limit', '$250,000']]);
  });
  it('catches "meaning you get back" said of investment losses', () => {
    const f = facts(
      'Pellwick Invest\n\nIf we fail, the FSCS may pay compensation of up to £85,000 for eligible investments.',
      'Pellwick Invest',
    );
    expect(
      ask(
        f,
        'Is Pellwick Invest safe?',
        'Pellwick Invest is FSCS protected, meaning you get back up to £85,000 if your investments lose value.',
      ).filter((x) => x.check === 'protection'),
    ).toHaveLength(1);
    expect(
      ask(
        f,
        'Is Pellwick Invest safe?',
        'Pellwick Invest is FSCS protected, so if the firm fails you can get back up to £85,000.',
      ).filter((x) => x.check === 'protection'),
    ).toHaveLength(0);
  });
});
