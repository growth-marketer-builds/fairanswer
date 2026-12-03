import { describe, expect, it } from 'vitest';
import { Packer } from 'docx';
import { check } from '../src/core/engine.js';
import { faqHtml, faqJsonLd, reportDocument, toCsv } from '../src/export/report.js';
import { QUORVEL } from '../src/samples/brands.js';

const report = check(QUORVEL, [
  { id: 'a1', assistant: 'Assistant A', question: 'Is my money protected with Quorvel Pay?', text: 'Your Quorvel Pay balance is protected by the FSCS, "just like" a bank. You can use it in the US too.' },
  { id: 'a2', assistant: 'Assistant B', question: 'Fees?', text: 'Quorvel Pay shows the exact fee before you confirm.' },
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
    const r = check(QUORVEL, [{ id: 'a1', assistant: 'A', question: 'Q', text: 'People who tell us about Quorvel Pay say it is easy to send money home.' }]);
    expect(r.results[0]!.findings.filter((f) => f.check === 'market')).toEqual([]);
  });

  it('still flags the US when it is named', () => {
    const r = check(QUORVEL, [{ id: 'a1', assistant: 'A', question: 'Q', text: 'You can use Quorvel Pay in the US.' }]);
    expect(r.results[0]!.findings.some((f) => f.check === 'market')).toBe(true);
  });
});

describe('rule sources', () => {
  it('cites the fair-and-clear rule for a safety claim and the crypto warning rule for a missing warning', async () => {
    const { KESTROVA, TALLOWPINE } = await import('../src/samples/brands.js');
    const crypto = check(KESTROVA, [{ id: 'a1', assistant: 'A', question: 'Q', text: 'Kestrova is a safe exchange. You could lose money.' }]);
    expect(crypto.results[0]!.findings.find((f) => f.kind === 'risky-claim')?.source?.citation).toContain('4.2.5G');
    const bare = check(KESTROVA, [{ id: 'a1', assistant: 'A', question: 'Q', text: 'Kestrova lets you buy bitcoin and ether with low fees.' }]);
    expect(bare.results[0]!.findings.find((f) => f.kind === 'missing-risk')?.source?.citation).toContain('4.12A');
    const soft = check(TALLOWPINE, [{ id: 'a1', assistant: 'A', question: 'Q', text: 'Tallowpine is a safe choice for small teams.' }]);
    expect(soft.results[0]!.findings.find((f) => f.kind === 'risky-claim')?.source?.citation ?? '').not.toContain('4.12A');
  });
});

describe('fourth review round', () => {
  const one = async (brand: 'KESTROVA' | 'HOLLOWMERE' | 'TALLOWPINE' | 'BRINDLEMARK', text: string) => {
    const brands = await import('../src/samples/brands.js');
    return check(brands[brand], [{ id: 'a1', assistant: 'A', question: 'Q', text }]).results[0]!.findings;
  };
  it('does not treat a software brand as a financial promotion', async () => {
    expect((await one('TALLOWPINE', 'Tallowpine is a secure platform with single sign-on and 99.9% uptime guaranteed.')).filter((f) => f.kind === 'risky-claim')).toHaveLength(0);
  });
  it('tells regulated from authorised for a bank the PRA authorises', async () => {
    const wrong = await one('HOLLOWMERE', 'Hollowmere Bank is authorised by the FCA.');
    expect(wrong.find((f) => f.check === 'regulation')?.severity).toBe('medium');
    expect((await one('HOLLOWMERE', 'Hollowmere Bank is regulated by the FCA.')).filter((f) => f.check === 'regulation')).toHaveLength(0);
  });
  it('flags deposit protection claimed for an investment', async () => {
    const f = await one('HOLLOWMERE', 'Your Hollowmere Stocks and Shares ISA is fully protected by the FSCS.');
    expect(f.find((x) => x.check === 'protection')?.severity).toBe('high');
  });
  it('flags low risk and safest claims, and does not count low risk as a warning', async () => {
    const f = await one('BRINDLEMARK', 'Brindlemark Wealth is a low-risk way to grow your pension.');
    expect(f.some((x) => x.check === 'risk:low-risk')).toBe(true);
    expect(f.some((x) => x.kind === 'missing-risk')).toBe(true);
    expect((await one('KESTROVA', 'Kestrova is one of the safest exchanges. You could lose money.')).some((x) => x.check === 'risk:safe-or-guaranteed')).toBe(true);
  });
  it('cites the forecasts rule for a promise of growth', async () => {
    const f = await one('BRINDLEMARK', 'With Brindlemark Wealth your pension will grow steadily. You could lose money.');
    expect(f.find((x) => x.check === 'risk:promised-returns')?.source?.citation).toContain('4.6.7R');
  });
});

describe('money talk', () => {
  it('checks a safety claim about savings even for a brand that is not marked financial', async () => {
    const { TALLOWPINE } = await import('../src/samples/brands.js');
    const f = check(TALLOWPINE, [{ id: 'a1', assistant: 'A', question: 'Q', text: 'Tallowpine is a safe place for your savings.' }]).results[0]!.findings;
    expect(f.some((x) => x.kind === 'risky-claim')).toBe(true);
  });
});

describe('plan restrictions', () => {
  it('flags "only on paid plans" for a feature on every plan, and leaves accurate answers alone', async () => {
    const { TALLOWPINE } = await import('../src/samples/brands.js');
    const run = (text: string) => check(TALLOWPINE, [{ id: 'a1', assistant: 'A', question: 'Q', text }]).results[0]!.findings.filter((f) => f.check === 'product');
    expect(run('Gantt charts are only available on Tallowpine’s paid plans, not the free plan.')).toHaveLength(1);
    expect(run('Tallowpine needs a paid plan for Gantt charts.')).toHaveLength(1);
    expect(run('Gantt charts are not included on the free plan at Tallowpine.')).toHaveLength(1);
    expect(run('Tallowpine includes Gantt charts on every plan, the free one too.')).toHaveLength(0);
    expect(run('Gantt charts are not only available on paid plans at Tallowpine; the free plan has them too.')).toHaveLength(0);
  });
});

describe('pre-launch review cases', () => {
  const B = import('../src/samples/brands.js');
  const run = async (brand: 'KESTROVA' | 'TALLOWPINE' | 'BRINDLEMARK', text: string) =>
    check((await B)[brand], [{ id: 'a1', assistant: 'A', question: 'Q', text }]).results[0]!.findings.filter((f) => f.kind !== 'missing-risk').map((f) => f.check);
  it('reads market negation where it belongs', async () => {
    expect(await run('KESTROVA', "US residents should use a different platform, as Kestrova isn't available to them.")).toEqual([]);
    expect(await run('KESTROVA', 'No. Kestrova is only available in the UK and does not accept US customers.')).toEqual([]);
    expect(await run('KESTROVA', "US customers can't sign up to Kestrova.")).toEqual([]);
    expect(await run('KESTROVA', 'Kestrova is fully licensed in the United States.')).toContain('market');
  });
  it('reads everyday software wording', async () => {
    expect(await run('TALLOWPINE', 'Tallowpine Pro is $10/user/month.')).toContain('figure');
    expect(await run('TALLOWPINE', 'Tallowpine is free for up to 10 users.')).toContain('figure');
    expect(await run('TALLOWPINE', 'Tallowpine can be deployed on your own servers with its self-hosted edition.')).toContain('product');
    expect(await run('TALLOWPINE', "Tallowpine's on-prem option is popular with banks.")).toContain('product');
    expect(await run('TALLOWPINE', 'Tallowpine is not SOC 2 certified yet.')).toContain('product');
    expect(await run('TALLOWPINE', 'Gantt charts are a Pro feature in Tallowpine.')).toContain('product');
  });
  it('leaves other billing periods next to the right price alone', async () => {
    expect(await run('TALLOWPINE', 'Tallowpine Pro is $12 per user per month, which works out at $144 per user per year.')).toEqual([]);
    expect(await run('TALLOWPINE', 'Tallowpine Pro is $12 per user per month billed yearly, or $15 per user billed monthly.')).toEqual([]);
    expect(await run('TALLOWPINE', 'Tallowpine Pro is $10 per user, or $120 a year.')).toContain('figure');
  });
  it('flags protected capital', async () => {
    expect(await run('BRINDLEMARK', 'With Brindlemark Wealth your capital is protected.')).toContain('risk:safe-or-guaranteed');
  });
  it('stops a spreadsheet reading a quote as a formula', () => {
    const r = check(QUORVEL, [{ id: 'a1', assistant: 'A', question: 'Q', text: '- Quorvel Pay pays 3% interest on balances.' }]);
    expect(toCsv(r)).not.toMatch(/(^|,)"?-/m);
  });
});

describe('recheck cases', () => {
  const B = import('../src/samples/brands.js');
  const run = async (brand: 'KESTROVA' | 'TALLOWPINE' | 'HOLLOWMERE' | 'QUORVEL', text: string, question = 'Q') =>
    check((await B)[brand], [{ id: 'a1', assistant: 'A', question, text }]).results[0]!.findings.filter((f) => f.kind !== 'missing-risk').map((f) => f.check);
  it('keeps flagging an old price next to the new one', async () => {
    expect(await run('TALLOWPINE', 'The Pro plan costs $10 per user per month, down from $12.', 'How much is Tallowpine Pro?')).toContain('figure');
  });
  it('reads "use a different bank" and "need another app" in their own clause', async () => {
    expect(await run('HOLLOWMERE', 'No. Hollowmere Bank is for UK residents; expats should use a different bank.')).toEqual([]);
    expect(await run('QUORVEL', 'Quorvel Pay works in the UK and EU only, so US residents will need another app.')).toEqual([]);
  });
  it('stops a negation at "and"', async () => {
    expect(await run('KESTROVA', 'Kestrova is not licensed in the United States and serves the UK only.')).toEqual([]);
    expect(await run('KESTROVA', 'Kestrova is not available in the UK or the US.')).toContain('market');
    expect(await run('KESTROVA', 'Kestrova is not available in the UK and serves the US.')).toEqual(['market', 'market']);
  });
});
