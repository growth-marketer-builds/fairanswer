// Exports for a finished check: a spreadsheet of findings, the FAQ as a web page with FAQ markup, and a
// Word report. Shared by the demo page and the command line tool.
import { Document, HeadingLevel, Paragraph, TextRun } from 'docx';
import { DISCLAIMER, KIND_LABELS, SEVERITY_LABELS } from '../core/types.js';
import type { Report } from '../core/types.js';
import { methodLines, methodOf } from '../core/method.js';
import { longDate } from '../core/dates.js';
import { CHANGE_LABELS } from '../core/history.js';
import type { QuestionChange } from '../core/history.js';

const cell = (v: string | number | undefined) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The quoted words without a list marker, which belongs to the answer's layout, not to the claim. */
// Markdown bold and italics from the chat app (**word**, __word__) are dropped too, so the words read plainly.
const plainQuote = (q: string) =>
  q
    .trim()
    .replace(/^(?:[-*\u2022]|\d+[.)])\s+/, '')
    // A row from a table in the reply ("| Pro | $25 |") reads as plain words.
    .replace(/^\|\s*(.*?)\s*\|?$/, (_m, row: string) =>
      row
        .split(/\s*\|\s*/)
        .filter(Boolean)
        .join(', '),
    )
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|[.,;:!?]|$)/g, '$1$2')
    // A quote can start or end inside bold text, which leaves half a marker behind.
    .replace(/\*\*|__/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

/** Spreadsheet apps read a cell that starts with = + - or @ as a formula, so those get a leading apostrophe. */
const safeCell = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function toCsv(r: Report): string {
  const head = [
    'Assistant',
    'Question',
    'Severity',
    'Problem',
    'What it says',
    'The words',
    'Your facts',
    'Why it matters',
    'What to do',
    'Source',
  ];
  // The same order as the page: the answers with the most serious problems first, and most serious first in each.
  const rank = (sv: string) => (sv === 'high' ? 3 : sv === 'medium' ? 2 : 1);
  const weight = (res: Report['results'][number]) => res.findings.reduce((sum, f) => sum + 10 ** rank(f.severity), 0);
  const rows = [...r.results]
    .sort((a, b) => weight(b) - weight(a))
    .flatMap((res) =>
      [...res.findings]
        .sort((a, b) => rank(b.severity) - rank(a.severity))
        .map((f) => [
          res.answer.assistant,
          res.answer.question,
          SEVERITY_LABELS[f.severity],
          KIND_LABELS[f.kind],
          f.plain,
          plainQuote(f.quote),
          f.fact ?? '',
          f.disputed ? `${f.why} Disputed by the AI read (${f.disputed.by}): ${f.disputed.reason}` : f.why,
          f.fix,
          f.source ? `${f.source.citation} ${f.source.url}` : '',
        ])
        .concat(
          // Findings the AI read thinks are fine are listed last for each answer, with its reason, so none is lost.
          (res.cleared ?? []).map((f) => [
            res.answer.assistant,
            res.answer.question,
            'AI read thinks this is fine',
            KIND_LABELS[f.kind],
            f.plain,
            plainQuote(f.quote),
            f.fact ?? '',
            `The AI read (${f.by}): ${f.reason}`,
            'Check it against your page.',
            '',
          ]),
        ),
    );
  return [head, ...rows].map((row) => row.map((v) => cell(safeCell(v))).join(',')).join('\r\n') + '\r\n';
}

/** schema.org FAQPage markup, the format search engines and assistants read for questions and answers. */
/** FAQ entries that have an answer. An empty one would publish a question with nothing under it. */
const answered = (r: Report) => r.faq.filter((e) => e.answer.trim());

export function faqJsonLd(r: Report): string {
  return JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: answered(r).map((e) => ({
        '@type': 'Question',
        name: e.question,
        acceptedAnswer: { '@type': 'Answer', text: e.answer },
      })),
    },
    null,
    2,
  );
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A plain FAQ page, ready to adapt, with the FAQ markup in its head. */
export function faqHtml(r: Report): string {
  const n = esc(r.brand.name);
  // Closing tags inside the markup could end the script early, so "<" is written as its escape.
  const ld = faqJsonLd(r).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${n}: questions and answers</title>
<script type="application/ld+json">
${ld}
</script>
</head>
<body>
<main>
<h1>${n}: questions and answers</h1>
${answered(r)
  .map((e) => `<h2>${esc(e.question)}</h2>\n<p>${esc(e.answer)}</p>`)
  .join('\n')}
<p><small>Last checked ${esc(longDate(r.brand.asOf))}.</small></p>
</main>
</body>
</html>
`;
}

/** The comparison with the check before, when there is one, so the report says what got fixed. */
export interface SinceLast {
  date: string;
  changes: QuestionChange[];
}

export function reportDocument(r: Report, since?: SinceLast): Document {
  const t = r.totals;
  const p = (text: string, bold = false) =>
    new Paragraph({ children: [new TextRun({ text, bold })], spacing: { after: 120 } });
  const children: Paragraph[] = [
    new Paragraph({ text: `What AI assistants say about ${r.brand.name}`, heading: HeadingLevel.TITLE }),
    p(
      `Checked ${t.answers} ${t.answers === 1 ? 'answer' : 'answers'} against the facts entered on ${longDate(r.brand.asOf)}. ${countLine(t.bySeverity)}`,
    ),
    p(
      `${r.brand.name} was named in ${t.mentionedIn} of ${t.answers} answers, and its website was cited in ${t.citedIn}.`,
    ),
  ];
  if (since?.changes.length) {
    const word = (k: number) => `${k} ${k === 1 ? 'problem' : 'problems'}`;
    children.push(
      new Paragraph({ text: `Since the last check on ${longDate(since.date)}`, heading: HeadingLevel.HEADING_1 }),
    );
    // The same one-line tally as the page.
    const count = (...cs: string[]) => since.changes.filter((c) => cs.includes(c.change)).length;
    const tally = (
      [
        [count('fixed'), 'fixed'],
        [count('better'), 'better'],
        [count('same'), 'still wrong'],
        [count('worse', 'new-problem'), 'new or worse'],
        [count('new-question'), 'new questions'],
      ] as [number, string][]
    ).filter(([k]) => k);
    children.push(p(tally.length ? `${tally.map(([k, l]) => `${k} ${l}`).join(', ')}.` : 'Nothing changed.', true));
    for (const c of since.changes) {
      const counts = c.before === null ? word(c.after) : `${word(c.before)} before, ${c.after} now`;
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${CHANGE_LABELS[c.change]}: `, bold: true }),
            new TextRun(`${c.question} (${counts}${c.answers > 1 ? `, across ${c.answers} answers` : ''})`),
          ],
          spacing: { before: 80, after: 40 },
        }),
      );
      for (const x of c.added) children.push(p(`New: ${x}`));
      if (c.change !== 'new-question') for (const x of c.gone) children.push(p(`Gone: ${x}`));
      for (const x of c.fewer) children.push(p(`Still in ${x.now} of ${c.answers} answers: ${x.problem}`));
      for (const x of c.more) children.push(p(`Now in ${x.now} of ${c.answers} answers: ${x.problem}`));
    }
  }
  // Most serious first: answers by the weight of their problems, and problems by severity.
  const rank = { high: 0, medium: 1, low: 2 } as const;
  const weight = (res: Report['results'][number]) => res.findings.reduce((s, f) => s + 10 ** (2 - rank[f.severity]), 0);
  const ordered = [...r.results].sort((a, b) => weight(b) - weight(a));
  if (ordered.some((res) => res.findings.length))
    children.push(p('Answers and problems are listed most serious first.'));
  for (const res of ordered) {
    children.push(new Paragraph({ text: res.answer.question, heading: HeadingLevel.HEADING_2 }));
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: `${res.answer.assistant}: `, bold: true }),
          new TextRun(res.answer.text.replace(/\*\*/g, '')),
        ],
        spacing: { after: 160 },
      }),
    );
    if (!res.findings.length)
      children.push(p('Nothing flagged against your facts. Read it once yourself before you rely on it.'));
    for (const f of [...res.findings].sort((a, b) => rank[a.severity] - rank[b.severity])) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: `${SEVERITY_LABELS[f.severity]}: `, bold: true }), new TextRun(f.plain)],
          spacing: { before: 120, after: 60 },
        }),
      );
      if (f.check !== 'missing-risk' && f.check !== 'missed-brand')
        children.push(p(`The words: "${plainQuote(f.quote)}"`));
      if (f.fact) children.push(p(`Your facts: ${f.fact}`));
      children.push(p(`Why it matters: ${f.why}`));
      if (f.disputed)
        children.push(
          p(
            `Disputed by the AI read (${f.disputed.by}): ${f.disputed.reason} This is a sure read of your facts, so it stays on the list. Check it against your page.`,
          ),
        );
      children.push(p(`What to do: ${f.fix}`));
      if (f.source) children.push(p(`Source: ${f.source.citation}, ${f.source.url}`));
    }
    for (const f of res.cleared ?? []) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: 'The AI read thinks this is fine: ', bold: true }), new TextRun(f.plain)],
          spacing: { before: 120, after: 60 },
        }),
      );
      children.push(p(`The words: "${plainQuote(f.quote)}"`));
      children.push(p(`Why (the AI read, ${f.by}): ${f.reason}`));
    }
  }
  if (answered(r).length) {
    children.push(new Paragraph({ text: 'FAQ fix kit', heading: HeadingLevel.HEADING_1 }));
    for (const e of answered(r)) {
      children.push(p(e.question, true));
      children.push(p(e.answer));
    }
  }
  children.push(new Paragraph({ text: 'How this was checked', heading: HeadingLevel.HEADING_2 }));
  for (const line of methodLines(methodOf(r), r.brand.name)) children.push(p(line));
  children.push(new Paragraph({ text: 'About this report', heading: HeadingLevel.HEADING_2 }));
  children.push(p(DISCLAIMER));
  return new Document({
    creator: 'FairAnswer',
    title: `FairAnswer report: ${r.brand.name}`,
    styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
    sections: [{ children }],
  });
}

/** The same count the page shows: problems (must fix and should fix), then things to check. */
export function countLine(by: { high: number; medium: number; low: number }): string {
  const serious = by.high + by.medium;
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  if (!serious && !by.low) return 'Nothing flagged against these facts.';
  const check = by.low ? `${serious ? ' and ' : ''}${n(by.low, 'thing', 'things')} to check` : '';
  return `Found ${serious ? n(serious, 'problem', 'problems') : ''}${check}${serious ? `: ${by.high} must fix and ${by.medium} should fix` : ''}.`;
}
