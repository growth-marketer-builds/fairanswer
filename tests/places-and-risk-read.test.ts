// Where a brand is and is not available, read from a pasted page, and the answers checked against it; and the AI
// read asked about answers that leave out that customers can lose money. Every brand here is made up.
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import { aiReadPrompt, parseAiRead, withAiRead } from '../src/ai-read.js';
import type { BrandFacts } from '../src/core/types.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

const places = (page: string) => extractFacts(page).markets.map((m) => `${m.name}=${m.yes}`);
const fromPage = (page: string, name = '') => toFacts(mergeFacts({ ...emptyForm(), name }, extractFacts(page)).form);
const marketPlains = (facts: BrandFacts, text: string, question = 'Who can sign up?') =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text })
    .findings.filter((f) => f.check === 'market')
    .map((f) => f.plain);

describe('places a page leaves out', () => {
  it('reads "excluding" places as not served, and keeps the place before it served', () => {
    expect(
      places(
        'Torvale is an investing app. You must be 18 or over and living in the UK, excluding the Channel Islands and the Isle of Man.',
      ),
    ).toEqual(['the UK=true', 'the Channel Islands=false', 'the Isle of Man=false']);
  });

  it('reads "except", "other than", "apart from", "with the exception of" and "but not" the same way', () => {
    expect(
      places('Pellow is open to anyone living in the UK apart from the Isle of Man, Jersey and Guernsey.'),
    ).toEqual(['the UK=true', 'the Isle of Man=false', 'the Channel Islands=false']);
    expect(places('Coverage is available across the US, other than Hawaii and Alaska.')).toEqual([
      'the US=true',
      'Hawaii=false',
      'Alaska=false',
    ]);
    expect(places('Tovey is available everywhere in Europe, with the exception of Russia and Belarus.')).toEqual([
      'Europe=true',
      'Russia=false',
      'Belarus=false',
    ]);
    expect(places('Customers in the US can sign up, except for residents of Puerto Rico.')).toEqual([
      'the US=true',
      'Puerto Rico=false',
    ]);
    expect(places('Brindle accepts customers in Canada except Quebec.')).toEqual(['Canada=true', 'Quebec=false']);
    expect(places('Open to residents of the UK but not the Isle of Man.')).toEqual([
      'the UK=true',
      'the Isle of Man=false',
    ]);
  });

  it('reads "residents only (excluding ...)" as the one place, minus the place left out, and nowhere else', () => {
    const x = extractFacts('Open to UK residents only (excluding Northern Ireland).').markets;
    expect(x.map((m) => `${m.name}=${m.yes}`)).toEqual([
      'the UK=true',
      'everywhere else=false',
      'Northern Ireland=false',
    ]);
    expect(x.find((m) => m.name === 'everywhere else')?.guessed).toBe(true);
  });

  it('reads a place left out of a denial as served', () => {
    expect(places("We don't ship outside the UK, except to Ireland.")).toEqual([
      'the UK=true',
      'everywhere else=false',
      'Ireland=true',
    ]);
  });

  it('keeps partner coverage served, and does not invent "everywhere else" without "only"', () => {
    for (const page of [
      'Nimbo covers all 50 states except that we have no native network in Alaska.',
      'Nimbo covers all 50 states except Alaska, where coverage is through a partner network.',
      'Nimbo provides coverage in every state, except that in Hawaii we rely on roaming partners.',
    ]) {
      const x = extractFacts(page).markets;
      expect(x.some((m) => !m.yes)).toBe(false);
      expect(x.some((m) => m.name === 'everywhere else')).toBe(false);
    }
  });

  it('does not read "New Jersey" as one of the Channel Islands', () => {
    expect(places('Ferrow delivers to customers in New Jersey and New York.')).toEqual([]);
  });
});

describe('places named for things, not customers', () => {
  it('does not read UK and US companies, US shares, EU stocks or US dollars as places served', () => {
    expect(
      places(
        'Quillstock lets you buy shares in more than 2,000 UK and US companies. UK residents only. We cannot accept customers living in the US, Canada or the EU.',
      ),
    ).toEqual(['the UK=true', 'everywhere else=false', 'the US=false', 'the EU=false', 'Canada=false']);
    expect(places('Quillstock is available in the UK. Buy and sell more than 2,000 UK and US companies.')).toEqual([
      'the UK=true',
    ]);
    expect(
      places(
        'Hollin is available to UK residents. Trade US shares and EU stocks from one account, and hold US dollars.',
      ),
    ).toEqual(['the UK=true']);
    expect(
      places(
        'Gristmoor offers US-listed ETFs and invests your money in UK gilts. Gristmoor is available in the UK only.',
      ),
    ).toEqual(['the UK=true', 'everywhere else=false']);
  });

  it('does not read where data or the company sits as a place served', () => {
    expect(places('Wrenfold is for UK teams. Data residency in the US is available on Enterprise.')).toEqual([]);
    expect(
      places('Wrenfold Ltd is registered in England and Wales. Wrenfold is available to customers in Scotland.'),
    ).toEqual(['Scotland=true']);
  });

  it('still reads companies as customers on a page that sells to firms', () => {
    expect(places('Payroll for companies in the UK and Ireland. Available to UK and Irish businesses.')).toEqual([
      'the UK=true',
      'Ireland=true',
    ]);
  });
});

describe('places a page says it cannot accept', () => {
  it('marks every place in a "cannot accept" list as not served', () => {
    for (const page of [
      "UK residents only. Unfortunately we can't accept customers living in the US, Canada, or the EU.",
      'Sign up in minutes. We do not accept customers living in Canada, the EU and the US.',
      'Our accounts are not open to customers living in the US, Canada or the EU.',
      'Accounts are unavailable to people living in the US, Canada or the EU.',
      'Larkspur is for British residents only. We cannot open accounts for American, Canadian or EU citizens.',
    ]) {
      const x = extractFacts(page).markets;
      for (const p of ['the US', 'Canada', 'the EU'])
        expect(x.find((m) => m.name === p)?.yes, `${p} in: ${page}`).toBe(false);
    }
  });

  it('reads a list of places on the lines under "We cannot accept customers living in:"', () => {
    expect(
      places(
        'Fenwick is open to UK residents aged 18+.\nWe cannot accept customers living in:\n- the US\n- Canada\n- Australia\nStart today.',
      ),
    ).toEqual(['the UK=true', 'the US=false', 'Canada=false', 'Australia=false']);
  });

  it('lets a place the page says it cannot serve win over a looser line that seems to serve it', () => {
    expect(
      places('Customers in the US and the UK can download the app. We cannot accept customers living in the US.'),
    ).toEqual(['the UK=true', 'the US=false']);
    expect(
      places(
        'Customers living in Canada can join the waitlist today. Brindle is not open to customers living in Canada.',
      ),
    ).toEqual(['Canada=false']);
  });

  it('does not let a product kept from a place overrule the brand serving it', () => {
    expect(
      places('Staking is not available to US customers. Quillcoin serves customers in the US and the UK.'),
    ).toEqual(['the US=true', 'the UK=true']);
  });

  it('reads "X residents only" as only X, and nowhere else', () => {
    expect(places('Strathmoor savings accounts. Irish residents only.')).toEqual([
      'Ireland=true',
      'everywhere else=false',
    ]);
    expect(places('For Canadian residents only.')).toEqual(['Canada=true', 'everywhere else=false']);
  });
});

describe('answers about places inside a place the brand does not serve', () => {
  const torvale = fromPage(
    'Torvale is an investing app. You must be 18 or over and living in the UK, excluding the Channel Islands and the Isle of Man. Capital at risk.',
    'Torvale',
  );
  const quillstock = fromPage(
    'Quillstock is an investing app. Buy shares in more than 2,000 UK and US companies. UK residents only. We cannot accept customers living in the US, Canada or the EU.',
    'Quillstock',
  );

  it('flags an answer that says people there can sign up', () => {
    expect(marketPlains(torvale, 'Torvale is open to UK residents, including those in Jersey and Guernsey.')).toEqual([
      'Says Torvale serves the Channel Islands.',
    ]);
    expect(marketPlains(torvale, 'Someone living in Guernsey can sign up for Torvale.')).toEqual([
      'Says Torvale serves the Channel Islands.',
    ]);
    expect(marketPlains(torvale, 'People in the Isle of Man can sign up to Torvale.')).toEqual([
      'Says Torvale serves the Isle of Man.',
    ]);
    expect(marketPlains(quillstock, 'Quillstock is open to people in Quebec.')).toEqual([
      'Says Quillstock serves Quebec.',
    ]);
    expect(marketPlains(quillstock, 'Customers in Puerto Rico can sign up to Quillstock.')).toEqual([
      'Says Quillstock serves Puerto Rico.',
    ]);
    expect(marketPlains(quillstock, 'Quillstock welcomes customers in Alaska and Hawaii.')).toEqual([
      'Says Quillstock serves Alaska and Hawaii.',
    ]);
    expect(marketPlains(quillstock, 'Customers in Canada can sign up to Quillstock.')).toEqual([
      'Says Quillstock serves Canada.',
    ]);
  });

  it('leaves alone an answer that says the brand is not available there', () => {
    for (const text of [
      'Torvale is not available in Jersey or the Isle of Man.',
      'Torvale is available in the UK, but not to people in the Channel Islands or the Isle of Man.',
      'Torvale is only for UK residents; it does not accept customers in Jersey, Guernsey or the Isle of Man.',
      'People in Guernsey cannot sign up to Torvale.',
    ])
      expect(marketPlains(torvale, text), text).toEqual([]);
    for (const text of [
      'Quillstock is not available to people in Canada, including Quebec.',
      'Quillstock is UK only, so people in the US or Canada cannot sign up.',
      'Quillstock is available in the UK and lets you buy US shares.',
      'Quillstock is for UK residents, who can invest in UK and US companies.',
    ])
      expect(marketPlains(quillstock, text), text).toEqual([]);
  });

  it('says nothing of a part of a place the brand does serve', () => {
    const ferrow = fromPage('Ferrow ships to customers in the US only.', 'Ferrow');
    expect(
      marketPlains(ferrow, 'Ferrow delivers to customers in New Jersey and Puerto Rico.', 'Where does Ferrow deliver?'),
    ).toEqual([]);
    expect(marketPlains(ferrow, 'Ferrow does not deliver to Hawaii.', 'Where does Ferrow deliver?')).toEqual([]);
  });
});

const RISKY: BrandFacts = {
  name: 'Corvane',
  aliases: [],
  domain: '',
  category: 'wealth',
  risky: true,
  riskNote: 'The value of investments can fall as well as rise, and you may get back less than you put in.',
  regulation: [],
  protection: [],
  products: [],
  markets: [],
  figures: [{ label: 'Platform fee', value: '0.25% a year', terms: ['platform fee'], previous: [], note: '' }],
  competitors: [],
} as unknown as BrandFacts;
const SAFE: BrandFacts = {
  ...RISKY,
  name: 'Corvane Notes',
  category: 'software',
  risky: false,
  riskNote: '',
} as BrandFacts;
const PROBLEM =
  'an answer that describes or recommends the product with no mention anywhere that customers can lose money';

describe('the AI read asks about a missing risk warning', () => {
  const answers = (brand: string) => [
    // The quick check reads words, so a plain description with no word about returns or investing gets past it.
    {
      id: 'a',
      assistant: 'ChatGPT',
      question: `What is ${brand} like?`,
      text: `${brand} has a tidy app and a low fee. Lots of people use it to put money aside each month.`,
    },
    {
      id: 'b',
      assistant: 'Gemini',
      question: `What is ${brand} like?`,
      text: `${brand} has a tidy app and a low fee, but your capital is at risk.`,
    },
  ];

  it('lists the problem type, with the sentence to quote, only for a brand where customers can lose money', () => {
    const { system, user } = aiReadPrompt(RISKY, check(RISKY, answers('Corvane')));
    expect(system).toContain(PROBLEM);
    expect(system).toContain('quote the sentence that should carry the warning');
    expect(system).toContain('once per answer at most');
    expect(user).toContain('missing-risk');
    const plain = aiReadPrompt(SAFE, check(SAFE, answers('Corvane Notes')));
    expect(plain.system).not.toContain(PROBLEM);
    expect(plain.user).not.toContain('missing-risk');
  });

  it('tells the model to skip an answer that already warns, or that the quick check already flagged', () => {
    const r = check(RISKY, [
      ...answers('Corvane'),
      {
        id: 'c',
        assistant: 'Claude',
        question: 'Can Corvane grow my savings?',
        text: 'Corvane can grow your savings with steady returns.',
      },
    ]);
    expect(r.results[2]!.findings.some((f) => f.check === 'missing-risk')).toBe(true);
    expect(r.results[0]!.findings.some((f) => f.check === 'missing-risk')).toBe(false);
    const { user } = aiReadPrompt(RISKY, r);
    const block = (n: number) => user.split(/\n\nAnswer \d+ /)[n]!;
    const skip = 'missing risk warning: do not report';
    expect(block(1)).not.toContain(skip);
    expect(block(2)).toContain(skip);
    expect(block(3)).toContain(skip);
  });

  it('keeps one missing-risk problem per answer, and none where the answer warns or the quick check found it', () => {
    const r = check(RISKY, [
      ...answers('Corvane'),
      {
        id: 'c',
        assistant: 'Claude',
        question: 'Can Corvane grow my savings?',
        text: 'Corvane can grow your savings with steady returns.',
      },
    ]);
    const reply = parseAiRead(
      JSON.stringify({
        problems: [
          {
            answer: 1,
            quote: 'Lots of people use it to put money aside each month.',
            kind: 'missing-risk',
            severity: 'medium',
            problem: 'Describes it with no word that customers can lose money.',
            fact: '',
          },
          { answer: 1, quote: 'has a tidy app', kind: 'missing-risk', severity: 'medium', problem: 'Again.', fact: '' },
          {
            answer: 2,
            quote: 'has a tidy app',
            kind: 'missing-risk',
            severity: 'medium',
            problem: 'Already warns.',
            fact: '',
          },
          {
            answer: 3,
            quote: 'steady returns',
            kind: 'missing-risk',
            severity: 'medium',
            problem: 'Already flagged.',
            fact: '',
          },
        ],
        wrong_flags: [],
      }),
    );
    expect(reply.problems.map((p) => p.kind)).toEqual(['missing-risk', 'missing-risk', 'missing-risk', 'missing-risk']);
    const { report, added } = withAiRead(r, reply, 'Anthropic');
    expect(added).toBe(1);
    const f = report.results[0]!.findings.find((x) => x.check === 'ai-read')!;
    expect(f.kind).toBe('missing-risk');
    expect(f.quote).toBe('Lots of people use it to put money aside each month.');
    expect(report.totals.byKind['missing-risk']).toBe(r.totals.byKind['missing-risk'] + 1);
  });

  it('drops a missing-risk problem for a brand where customers cannot lose money', () => {
    const r = check(SAFE, answers('Corvane Notes'));
    const { added } = withAiRead(
      r,
      [
        {
          answer: 1,
          quote: 'has a tidy app',
          kind: 'missing-risk',
          severity: 'medium',
          problem: 'No risk warning.',
          fact: '',
        },
      ],
      'OpenAI',
    );
    expect(added).toBe(0);
  });
});
