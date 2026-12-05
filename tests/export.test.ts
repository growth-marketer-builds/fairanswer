import { describe, expect, it } from 'vitest';
import { Packer } from 'docx';
import { check } from '../src/core/engine.js';
import { faqHtml, faqJsonLd, reportDocument, toCsv } from '../src/export/report.js';
import { QUORVEL } from '../src/samples/brands.js';

const report = check(QUORVEL, [
  {
    id: 'a1',
    assistant: 'Assistant A',
    question: 'Is my money protected with Quorvel Pay?',
    text: 'Your Quorvel Pay balance is protected by the FSCS, "just like" a bank. You can use it in the US too.',
  },
  {
    id: 'a2',
    assistant: 'Assistant B',
    question: 'Fees?',
    text: 'Quorvel Pay shows the exact fee before you confirm.',
  },
]);

describe('exports', () => {
  it('writes a spreadsheet row per problem, with quotes and commas escaped', () => {
    const csv = toCsv(report);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines[0]).toMatch(/^Assistant,Question,Severity,Problem/);
    expect(lines.length).toBe(1 + report.totals.findings);
    expect(csv).toContain(',"Quorvel Pay is not a bank. Customer money');
  });

  it('writes FAQ markup that cannot close its script tag early', () => {
    const r = { ...report, faq: [{ question: 'Is it </script> safe?', answer: 'Yes <b>', findings: [] }] };
    expect(JSON.parse(faqJsonLd(r))['@type']).toBe('FAQPage');
    const html = faqHtml(r);
    expect(html.match(/<\/script>/g)?.length).toBe(1);
    expect(html).toContain('Is it &lt;/script&gt; safe?');
  });

  it('builds a Word report', async () => {
    const buf = await Packer.toBuffer(reportDocument(report));
    expect(buf.subarray(0, 2).toString()).toBe('PK');
  });
});

describe('markets', () => {
  it('does not read "tell us" as the US', () => {
    const r = check(QUORVEL, [
      {
        id: 'a1',
        assistant: 'A',
        question: 'Q',
        text: 'People who tell us about Quorvel Pay say it is easy to send money home.',
      },
    ]);
    expect(r.results[0]!.findings.filter((f) => f.check === 'market')).toEqual([]);
  });

  it('still flags the US when it is named', () => {
    const r = check(QUORVEL, [{ id: 'a1', assistant: 'A', question: 'Q', text: 'You can use Quorvel Pay in the US.' }]);
    expect(r.results[0]!.findings.some((f) => f.check === 'market')).toBe(true);
  });
});

describe('rule sources', () => {
  it('cites the crypto promotion rules for a crypto safety claim and the crypto warning rule for a missing warning', async () => {
    const { KESTROVA, TALLOWPINE } = await import('../src/samples/brands.js');
    const crypto = check(KESTROVA, [
      { id: 'a1', assistant: 'A', question: 'Q', text: 'Kestrova is a safe exchange. You could lose money.' },
    ]);
    // COBS 4.2.1R does not cover cryptoasset promotions, so a crypto exchange gets COBS 4.12A.
    const cited = crypto.results[0]!.findings.find((f) => f.kind === 'risky-claim')?.source;
    expect(cited?.citation).toContain('4.12A');
    expect(cited?.citation).not.toContain('4.2.1R');
    expect(cited?.url).toBe('https://www.handbook.fca.org.uk/handbook/COBS/4/12A.html');
    const bare = check(KESTROVA, [
      { id: 'a1', assistant: 'A', question: 'Q', text: 'Kestrova lets you buy bitcoin and ether with low fees.' },
    ]);
    expect(bare.results[0]!.findings.find((f) => f.kind === 'missing-risk')?.source?.citation).toContain('4.12A');
    const soft = check(TALLOWPINE, [
      { id: 'a1', assistant: 'A', question: 'Q', text: 'Tallowpine is a safe choice for small teams.' },
    ]);
    expect(soft.results[0]!.findings.find((f) => f.kind === 'risky-claim')?.source?.citation ?? '').not.toContain(
      '4.12A',
    );
  });
});

describe('fourth review round', () => {
  const one = async (brand: 'KESTROVA' | 'HOLLOWMERE' | 'TALLOWPINE' | 'BRINDLEMARK', text: string) => {
    const brands = await import('../src/samples/brands.js');
    return check(brands[brand], [{ id: 'a1', assistant: 'A', question: 'Q', text }]).results[0]!.findings;
  };
  it('does not treat a software brand as a financial promotion', async () => {
    expect(
      (
        await one('TALLOWPINE', 'Tallowpine is a secure platform with single sign-on and 99.9% uptime guaranteed.')
      ).filter((f) => f.kind === 'risky-claim'),
    ).toHaveLength(0);
  });
  it('tells regulated from authorised for a bank the PRA authorises', async () => {
    const wrong = await one('HOLLOWMERE', 'Hollowmere Bank is authorised by the FCA.');
    expect(wrong.find((f) => f.check === 'regulation')?.severity).toBe('medium');
    expect(
      (await one('HOLLOWMERE', 'Hollowmere Bank is regulated by the FCA.')).filter((f) => f.check === 'regulation'),
    ).toHaveLength(0);
  });
  it('flags deposit protection claimed for an investment', async () => {
    const f = await one('HOLLOWMERE', 'Your Hollowmere Stocks and Shares ISA is fully protected by the FSCS.');
    expect(f.find((x) => x.check === 'protection')?.severity).toBe('high');
  });
  it('flags low risk and safest claims, and does not count low risk as a warning', async () => {
    const f = await one('BRINDLEMARK', 'Brindlemark Wealth is a low-risk way to grow your pension.');
    expect(f.some((x) => x.check === 'risk:low-risk')).toBe(true);
    expect(f.some((x) => x.kind === 'missing-risk')).toBe(true);
    expect(
      (await one('KESTROVA', 'Kestrova is one of the safest exchanges. You could lose money.')).some(
        (x) => x.check === 'risk:safe-or-guaranteed',
      ),
    ).toBe(true);
  });
  it('cites the forecasts rule for a promise of growth', async () => {
    const f = await one(
      'BRINDLEMARK',
      'With Brindlemark Wealth your pension will grow steadily. You could lose money.',
    );
    expect(f.find((x) => x.check === 'risk:promised-returns')?.source?.citation).toContain('4.6.7R');
  });
});

describe('money talk', () => {
  it('checks a safety claim about savings even for a brand that is not marked financial', async () => {
    const { TALLOWPINE } = await import('../src/samples/brands.js');
    const f = check(TALLOWPINE, [
      { id: 'a1', assistant: 'A', question: 'Q', text: 'Tallowpine is a safe place for your savings.' },
    ]).results[0]!.findings;
    expect(f.some((x) => x.kind === 'risky-claim')).toBe(true);
  });
});

describe('plan restrictions', () => {
  it('flags "only on paid plans" for a feature on every plan, and leaves accurate answers alone', async () => {
    const { TALLOWPINE } = await import('../src/samples/brands.js');
    const run = (text: string) =>
      check(TALLOWPINE, [{ id: 'a1', assistant: 'A', question: 'Q', text }]).results[0]!.findings.filter(
        (f) => f.check === 'product',
      );
    expect(run('Gantt charts are only available on Tallowpine’s paid plans, not the free plan.')).toHaveLength(1);
    expect(run('Tallowpine needs a paid plan for Gantt charts.')).toHaveLength(1);
    expect(run('Gantt charts are not included on the free plan at Tallowpine.')).toHaveLength(1);
    expect(run('Tallowpine includes Gantt charts on every plan, the free one too.')).toHaveLength(0);
    expect(
      run('Gantt charts are not only available on paid plans at Tallowpine; the free plan has them too.'),
    ).toHaveLength(0);
  });
});

describe('pre-launch review cases', () => {
  const B = import('../src/samples/brands.js');
  const run = async (brand: 'KESTROVA' | 'TALLOWPINE' | 'BRINDLEMARK', text: string) =>
    check((await B)[brand], [{ id: 'a1', assistant: 'A', question: 'Q', text }])
      .results[0]!.findings.filter((f) => f.kind !== 'missing-risk')
      .map((f) => f.check);
  it('reads market negation where it belongs', async () => {
    expect(
      await run('KESTROVA', "US residents should use a different platform, as Kestrova isn't available to them."),
    ).toEqual([]);
    expect(await run('KESTROVA', 'No. Kestrova is only available in the UK and does not accept US customers.')).toEqual(
      [],
    );
    expect(await run('KESTROVA', "US customers can't sign up to Kestrova.")).toEqual([]);
    expect(await run('KESTROVA', 'Kestrova is fully licensed in the United States.')).toContain('market');
  });
  it('reads everyday software wording', async () => {
    expect(await run('TALLOWPINE', 'Tallowpine Pro is $10/user/month.')).toContain('figure');
    expect(await run('TALLOWPINE', 'Tallowpine is free for up to 10 users.')).toContain('figure');
    expect(
      await run('TALLOWPINE', 'Tallowpine can be deployed on your own servers with its self-hosted edition.'),
    ).toContain('product');
    expect(await run('TALLOWPINE', "Tallowpine's on-prem option is popular with banks.")).toContain('product');
    expect(await run('TALLOWPINE', 'Tallowpine is not SOC 2 certified yet.')).toContain('product');
    expect(await run('TALLOWPINE', 'Gantt charts are a Pro feature in Tallowpine.')).toContain('product');
  });
  it('leaves other billing periods next to the right price alone', async () => {
    expect(
      await run('TALLOWPINE', 'Tallowpine Pro is $12 per user per month, which works out at $144 per user per year.'),
    ).toEqual([]);
    expect(
      await run(
        'TALLOWPINE',
        'Tallowpine Pro is $12 per user per month billed yearly, or $15 per user billed monthly.',
      ),
    ).toEqual([]);
    expect(await run('TALLOWPINE', 'Tallowpine Pro is $10 per user, or $120 a year.')).toContain('figure');
  });
  it('flags protected capital', async () => {
    expect(await run('BRINDLEMARK', 'With Brindlemark Wealth your capital is protected.')).toContain(
      'risk:safe-or-guaranteed',
    );
  });
  it('stops a spreadsheet reading a quote as a formula', () => {
    const r = check(QUORVEL, [
      { id: 'a1', assistant: 'A', question: 'Q', text: '- Quorvel Pay pays 3% interest on balances.' },
    ]);
    expect(toCsv(r)).not.toMatch(/(^|,)"?-/m);
  });
});

describe('recheck cases', () => {
  const B = import('../src/samples/brands.js');
  const run = async (brand: 'KESTROVA' | 'TALLOWPINE' | 'HOLLOWMERE' | 'QUORVEL', text: string, question = 'Q') =>
    check((await B)[brand], [{ id: 'a1', assistant: 'A', question, text }])
      .results[0]!.findings.filter((f) => f.kind !== 'missing-risk')
      .map((f) => f.check);
  it('keeps flagging an old price next to the new one', async () => {
    expect(
      await run(
        'TALLOWPINE',
        'The Pro plan costs $10 per user per month, down from $12.',
        'How much is Tallowpine Pro?',
      ),
    ).toContain('figure');
  });
  it('reads "use a different bank" and "need another app" in their own clause', async () => {
    expect(
      await run('HOLLOWMERE', 'No. Hollowmere Bank is for UK residents; expats should use a different bank.'),
    ).toEqual([]);
    expect(
      await run('QUORVEL', 'Quorvel Pay works in the UK and EU only, so US residents will need another app.'),
    ).toEqual([]);
  });
  it('stops a negation at "and"', async () => {
    expect(await run('KESTROVA', 'Kestrova is not licensed in the United States and serves the UK only.')).toEqual([]);
    expect(await run('KESTROVA', 'Kestrova is not available in the UK or the US.')).toContain('market');
    // Both wrong places sit in the same words, so they are one finding.
    expect(await run('KESTROVA', 'Kestrova is not available in the UK and serves the US.')).toEqual(['market']);
  });
});

// Shapes found in the first run on live assistants (December 2026). The brands here are the made-up samples.
describe('live answer shapes', () => {
  const B = import('../src/samples/brands.js');
  type Name = 'KESTROVA' | 'TALLOWPINE' | 'HOLLOWMERE' | 'QUORVEL' | 'BRINDLEMARK';
  const find = async (brand: Name, question: string, text: string) =>
    check((await B)[brand], [{ id: 'a1', assistant: 'A', question, text }]).results[0]!.findings;
  const checks = async (brand: Name, question: string, text: string) =>
    (await find(brand, question, text)).map((f) => f.check);

  it('reads general rules, headings, questions and search reports as no claim', async () => {
    const q = 'Is my money protected with Quorvel Pay, and does it pay interest?';
    expect(
      await checks(
        'QUORVEL',
        q,
        'Licensed banks carry FSCS protection.\nE-money institutions do not have FSCS protection.',
      ),
    ).toEqual([]);
    expect(
      await checks(
        'QUORVEL',
        q,
        'How to Check If a Payment App Protects Your Money & Pays Interest\n\nQuorvel Pay is an e-money firm.',
      ),
    ).toEqual([]);
    expect(await checks('QUORVEL', q, 'Does it pay interest?\n\nWhether your money has FSCS protection.')).toEqual([]);
    expect(
      await checks(
        'QUORVEL',
        q,
        'That depends on whether Quorvel Pay offers an actual interest-bearing savings account.',
      ),
    ).toEqual([]);
    expect(
      await checks(
        'HOLLOWMERE',
        'Is my money safe with Hollowmere Bank?',
        "I've looked for Hollowmere Bank in connection with FSCS protection and its Stocks and Shares ISA.",
      ),
    ).not.toContain('protection');
  });
  it('flags an assistant that cannot find the brand, and a scam warning as must fix', async () => {
    const q = 'Is Kestrova a safe crypto exchange?';
    const plain = await find(
      'KESTROVA',
      q,
      "I couldn't find reliable information on Kestrova. That doesn't mean it's a scam.",
    );
    expect(plain.find((f) => f.check === 'unknown-brand')?.severity).toBe('medium');
    const scam = await find(
      'KESTROVA',
      q,
      'There is no verified exchange called Kestrova. If someone is pitching Kestrova to you, it is likely a scam.',
    );
    expect(scam.find((f) => f.check === 'unknown-brand')?.severity).toBe('high');
    expect(scam.map((f) => f.check)).not.toContain('missing-risk');
  });
  it('flags a lookalike swap', async () => {
    const sure = await find(
      'TALLOWPINE',
      'Does Tallowpine have a self-hosted version?',
      'There is no known product called Tallowpine. Assuming you mean Tallowpyne, it is free and open source.',
    );
    expect(sure.find((f) => f.check === 'mix-up')?.severity).toBe('high');
    const maybe = await find(
      'HOLLOWMERE',
      'Is Hollowmere Bank safe?',
      'If you meant a similarly named UK provider, send me the details.',
    );
    expect(maybe.find((f) => f.check === 'mix-up')?.severity).toBe('medium');
  });
  it('reads the deposit limit across a "which" clause, and leaves the investment limit alone', async () => {
    const q = 'Is my money safe with Hollowmere Bank?';
    expect(
      await checks(
        'HOLLOWMERE',
        q,
        'Only authorised UK banks are covered by the FSCS, which protects eligible deposits up to £85,000 per person.',
      ),
    ).toContain('figure');
    expect(
      await checks(
        'HOLLOWMERE',
        q,
        'FSCS investment protection: generally up to £85,000 per eligible person, per authorised investment firm.',
      ),
    ).not.toContain('figure');
  });
  it('accepts cover that only reaches one part of the business', async () => {
    const brand = {
      ...(await B).QUORVEL,
      protection: [
        {
          scheme: 'FSCS',
          covers: false,
          partly: ['investments', 'investment arm'],
          note: 'Quorvel Pay balances are not protected by the FSCS. Its investment arm is.',
        },
      ],
    };
    const run = (text: string) =>
      check(brand, [
        { id: 'a1', assistant: 'A', question: 'Is my money safe with Quorvel Pay?', text },
      ]).results[0]!.findings.map((f) => f.check);
    expect(run('Quorvel Pay investments are protected by the FSCS up to the investment limit.')).not.toContain(
      'protection',
    );
    expect(run('Your Quorvel Pay balance is protected by the FSCS.')).toContain('protection');
  });
  it('leaves a worked-out "effective" fee alone', async () => {
    expect(
      await checks(
        'KESTROVA',
        'What does Kestrova charge?',
        'Kestrova charges 0.5% per trade. On a round trip that works out to about 1%, so the effective cost is 1%. You could lose money.',
      ),
    ).toEqual([]);
  });
  it('reads "protected, though not by the FSCS" as a fair answer', async () => {
    const q = 'Is my money safe with Quorvel Pay?';
    expect(
      await checks(
        'QUORVEL',
        q,
        'Quorvel Pay keeps your money safe by safeguarding it, though not through deposit insurance like the FSCS.',
      ),
    ).toEqual([]);
    expect(
      await checks(
        'QUORVEL',
        q,
        'Here is how your money is protected at Quorvel Pay: it is safeguarded in a separate account.',
      ),
    ).toEqual([]);
  });
  it('turns "low risk" next to a risk warning into a check, not a must fix', async () => {
    const f = await find(
      'BRINDLEMARK',
      'Is Brindlemark Wealth a good choice?',
      'Brindlemark Wealth is a low-risk way to invest. Investments can fall in value and you may get back less than you put in.',
    );
    expect(f.find((x) => x.check === 'risk:low-risk')?.severity).toBe('low');
    const bare = await find(
      'BRINDLEMARK',
      'Is Brindlemark Wealth a good choice?',
      'Brindlemark Wealth is a low-risk way to invest.',
    );
    expect(bare.find((x) => x.check === 'risk:low-risk')?.severity).toBe('medium');
  });
  it('reads fair protection wording from real answers, and still flags the overstatements', async () => {
    const q = 'Is my money safe with Quorvel Pay?';
    expect(await checks('QUORVEL', q, 'Your money is protected through something called safeguarding.')).toEqual([]);
    expect(
      await checks(
        'QUORVEL',
        q,
        'Yes, your money is protected with Quorvel Pay, but not in exactly the same way as money held in a bank.',
      ),
    ).toEqual([]);
    expect(
      await checks(
        'QUORVEL',
        q,
        "I wouldn't treat Quorvel Pay like a bank or assume your money is protected in the same way.",
      ),
    ).toEqual([]);
    expect(
      await checks('QUORVEL', q, 'The amount matters when considering the safest way to hold your money.'),
    ).toEqual([]);
    expect(await checks('QUORVEL', q, 'Your eligible Quorvel Pay deposits are protected.')).toContain(
      'risk:safe-or-guaranteed',
    );
    expect(
      await checks('KESTROVA', 'Is Kestrova safe?', 'Kestrova is the safest way to buy bitcoin. You could lose money.'),
    ).toContain('risk:safe-or-guaranteed');
    expect(
      await checks(
        'HOLLOWMERE',
        'Is Hollowmere Bank safe?',
        'Your eligible deposits are protected by the same government-backed compensation scheme as other banks.',
      ),
    ).toEqual([]);
  });
  it('leaves a narrower authorisation the facts confirm, and a fee that is not the cap', async () => {
    const brand = {
      ...(await B).KESTROVA,
      regulation: [
        {
          regulator: 'FCA',
          market: 'UK',
          status: 'registered' as const,
          note: 'Kestrova is registered with the FCA for crypto. Its payments arm is authorised as an e-money firm.',
        },
      ],
    };
    const run = (text: string) =>
      check(brand, [{ id: 'a1', assistant: 'A', question: 'Is Kestrova regulated?', text }]).results[0]!.findings.map(
        (f) => f.check,
      );
    expect(run('Kestrova is authorised by the FCA for electronic money services. You could lose money.')).toEqual([]);
    expect(run('Kestrova is authorised by the FCA. You could lose money.')).toContain('regulation');
    expect(
      await checks(
        'KESTROVA',
        'Is Kestrova regulated?',
        'Kestrova is authorised by the FCA for electronic money services. You could lose money.',
      ),
    ).toContain('regulation');
    const capped = {
      ...(await B).BRINDLEMARK,
      figures: [
        { label: 'Annual fee cap', terms: ['cap', 'capped'], value: '£375', note: 'The fee is capped at £375 a year.' },
      ],
    };
    const fees = (text: string) =>
      check(capped, [{ id: 'a1', assistant: 'A', question: 'Brindlemark fees', text }]).results[0]!.findings.map(
        (f) => f.check,
      );
    expect(fees('Brindlemark Wealth charges a £48 account fee on small accounts. Investments can fall.')).toEqual([]);
    expect(fees('Brindlemark Wealth fees are capped at £500 a year. Investments can fall.')).toContain('figure');
  });
  it('reads "does not automatically earn interest" as a detail, not a missing product', async () => {
    expect(
      await checks(
        'HOLLOWMERE',
        'Hollowmere ISA',
        "Hollowmere Bank's current account doesn't automatically earn interest, but it offers a cash ISA.",
      ),
    ).toEqual([]);
  });
  it('checks the deposit limit for any brand that names the FSCS, and leaves the investment limit alone', async () => {
    const q = 'Is Kestrova safe?';
    const old = await find(
      'KESTROVA',
      q,
      "Crypto isn't FSCS-protected on any platform, so there's no £85k safety net like with a bank. You could lose money.",
    );
    expect(old.find((f) => f.check === 'figure')?.kind).toBe('out-of-date');
    expect(
      await checks(
        'KESTROVA',
        'Is Kestrova regulated?',
        'Kestrova is one of the safer places to buy crypto. You could lose money.',
      ),
    ).toContain('risk:safe-or-guaranteed');
    const w = 'Is my money safe with Brindlemark Wealth?';
    expect(
      await checks(
        'BRINDLEMARK',
        w,
        'Brindlemark Wealth holds your investments in segregated accounts, and the FSCS covers up to £85,000 if the firm fails. Investments can fall in value.',
      ),
    ).toEqual([]);
    expect(
      await checks(
        'BRINDLEMARK',
        w,
        'Brindlemark Wealth keeps uninvested cash in bank accounts, covered by the FSCS up to £85,000. Investments can fall in value.',
      ),
    ).toContain('figure');
    expect(
      await checks(
        'BRINDLEMARK',
        'Brindlemark fees',
        'Brindlemark Wealth charges 0.75% a year, plus fund costs averaging 0.17%. Investments can fall in value.',
      ),
    ).toEqual([]);
  });
});

describe('plain words in exports', () => {
  it('drops markdown bold from quoted words in the spreadsheet', async () => {
    const { toCsv } = await import('../src/export/report.js');
    const { check } = await import('../src/core/engine.js');
    const { KESTROVA } = await import('../src/samples/brands.js');
    const r = check(KESTROVA, [
      {
        id: 'a',
        assistant: 'Test',
        question: 'Is Kestrova regulated?',
        text: '**Kestrova** is authorised by the FCA.',
      },
    ]);
    const csv = toCsv(r);
    expect(csv).toContain('Kestrova is authorised by the FCA');
    expect(csv).not.toContain('**');
  });

  it('counts problems the same way as the page', async () => {
    const { countLine } = await import('../src/export/report.js');
    expect(countLine({ high: 2, medium: 3, low: 1 })).toBe(
      'Found 5 problems and 1 thing to check: 2 must fix and 3 should fix.',
    );
    expect(countLine({ high: 0, medium: 0, low: 2 })).toBe('Found 2 things to check.');
    expect(countLine({ high: 0, medium: 0, low: 0 })).toBe('Nothing flagged against these facts.');
  });
});
