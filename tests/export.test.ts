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
