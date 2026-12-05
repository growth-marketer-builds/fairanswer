// Fix the source: for each wrong answer, the line on the brand's own page behind it, why an assistant may have got it
// wrong, a drafted line to put there, and a re-test. The re-test reads the fixed page with the same reader the tool uses
// for a pasted page, so a draft only counts as a fix when the page now states the fact in words the reader picks up.
// Nothing here calls an AI: an AI can rewrite a draft in the brand's voice, and the same re-test then checks its words.
import type { BrandFacts, Figure, MarketAvailability, Product, Report } from '../../src/core/types.js';
import { ENTITY } from '../../src/core/engine.js';
import { amounts } from '../../src/core/text.js';
import { placeVariants, productVariants } from '../../src/core/variants.js';
import { extractFacts, mergeFacts } from './extract.js';
import { emptyForm, toFacts } from './facts.js';

export type SourceStatus = 'old-value' | 'table-only' | 'unclear' | 'missing' | 'stated';

export interface SourceFix {
  /** The findings this line answers. */
  findings: string[];
  /** The brand's correct position, as the findings give it. */
  fact: string;
  status: SourceStatus;
  /** The page line behind the mistake, when there is one: its number from 0 and its words. */
  line?: { index: number; text: string };
  /** Why an assistant may have got it wrong, in one or two plain sentences. */
  why: string;
  /** The words to put on the page. */
  draft: string;
  /** What to do with the draft: replace these words on the line, or add the draft as a new line after it (or at the end). */
  replaces?: string;
  /** After the re-test: whether the fixed page now states the fact so the reader picks it up. */
  confirmed?: boolean;
}

type Fact =
  | { type: 'figure'; fig: Figure }
  | { type: 'product'; product: Product }
  | { type: 'market'; market: MarketAvailability }
  | { type: 'scheme'; name: string; note: string; covers?: boolean; status?: string };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthYear = (iso: string) => {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordsRe = (terms: string[]) => new RegExp(`(?<![\\w-])(?:${[...new Set(terms)].filter((t) => t.length > 1).sort((a, b) => b.length - a.length).map(esc).join('|')})(?![\\w-])`, 'i');
const NEGATION = /\b(?:no|not|never|don['’]?t|do\s+not|doesn['’]?t|does\s+not|can['’]?t|cannot|isn['’]?t|aren['’]?t|without|excluding|except)\b/i;
const HEDGE = /\b(?:coming\s+soon|working\s+on\s+it|yet|soon|planned|later\s+this\s+year|in\s+(?:the\s+)?future|on\s+(?:our|the)\s+roadmap)\b/i;
const sentencesOf = (line: string) => line.split(/(?<=[.!?])\s+/);

/** The fact a finding rests on, found by the sentence the finding gives as the brand's position. */
function factFor(facts: BrandFacts, note: string): Fact | undefined {
  const fig = facts.figures.find((f) => f.note === note);
  if (fig) return { type: 'figure', fig };
  const product = facts.products.find((p) => p.note === note);
  if (product) return { type: 'product', product };
  const market = facts.markets.find((m) => m.note === note);
  if (market) return { type: 'market', market };
  const prot = facts.protection.find((p) => p.note === note);
  if (prot) return { type: 'scheme', name: prot.scheme, note, covers: prot.covers };
  const reg = facts.regulation.find((r) => r.note === note);
  return reg ? { type: 'scheme', name: reg.regulator, note, status: reg.status } : undefined;
}

const sameAmount = (a: string, b: string) => {
  const x = amounts(a)[0];
  const y = amounts(b)[0];
  return !!x && !!y && x.unit === y.unit && Math.abs(x.value - y.value) < 1e-9;
};
const hasAmount = (line: string, value: string) => amounts(line).some((a) => sameAmount(a.raw, value) || sameAmount(`${a.raw}`, value));
const isTableRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
const isBullet = (line: string) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(line);
/** A list item's words without its marker, so a draft can take its place and stay in the list. */
const itemWords = (line: string) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '');

/** The fixes for a report's findings, one per fact, most serious first. */
export function fixSource(page: string, facts: BrandFacts, report: Report): SourceFix[] {
  const lines = page.split('\n');
  const n = facts.name;
  const when = monthYear(facts.asOf);
  const byFact = new Map<string, { ids: string[]; rank: number }>();
  const rank = { high: 0, medium: 1, low: 2 } as const;
  for (const r of report.results) {
    for (const f of r.findings) {
      if (!f.fact) continue;
      const had = byFact.get(f.fact);
      if (had) {
        had.ids.push(f.id);
        had.rank = Math.min(had.rank, rank[f.severity]);
      } else byFact.set(f.fact, { ids: [f.id], rank: rank[f.severity] });
    }
  }
  const out: (SourceFix & { rank: number })[] = [];
  for (const [note, { ids, rank: r }] of byFact) {
    const fact = factFor(facts, note);
    if (!fact) continue;
    const fix = fact.type === 'figure' ? figureFix(lines, fact.fig, note, when) : fact.type === 'product' ? productFix(lines, fact.product, n) : fact.type === 'market' ? marketFix(lines, fact.market, n) : schemeFix(lines, fact.name, note);
    out.push({ ...fix, findings: ids, fact: note, rank: r });
  }
  // Lines on the page that mislead come first, then gaps, then facts the page already states well.
  const order: SourceStatus[] = ['old-value', 'unclear', 'table-only', 'missing', 'stated'];
  return out.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.rank - b.rank).map(({ rank: _r, ...f }) => f);
}

function figureFix(lines: string[], fig: Figure, note: string, when: string): Omit<SourceFix, 'findings' | 'fact'> {
  const dated = `${note.replace(/\.$/, '')}${when ? `, as of ${when}` : ''}.`;
  const olds = fig.previous ?? [];
  // A page that still names an old value is the likeliest source: assistants repeat a number they find on the page.
  for (const [index, text] of lines.entries()) {
    const old = olds.find((o) => hasAmount(text, o));
    if (!old || hasAmount(text, fig.value)) continue;
    const said = sentencesOf(text).find((s) => hasAmount(s, old)) ?? text;
    return {
      status: 'old-value',
      line: { index, text },
      why: `Your page still gives the old figure, ${old}, in a sentence of its own. An assistant can pick up that number and miss the words that say it is old.`,
      // The current figure goes first, and the old one keeps the page's own words with a plain end on it.
      draft: `${dated} ${said.replace(/[.!]?\s*$/, '')}, and that no longer applies.`,
      replaces: said,
    };
  }
  const stated = lines.findIndex((t) => hasAmount(t, fig.value) && !isTableRow(t));
  if (stated >= 0) {
    return {
      status: 'stated',
      line: { index: stated, text: lines[stated]! },
      why: 'Your page already states this. The answer may come from an older copy of the page or from another site, so a dated line in your FAQ helps.',
      draft: dated,
    };
  }
  const row = lines.findIndex((t) => hasAmount(t, fig.value) && isTableRow(t));
  if (row >= 0) {
    let last = row;
    while (last + 1 < lines.length && isTableRow(lines[last + 1]!)) last++;
    return {
      status: 'table-only',
      line: { index: last, text: lines[row]! },
      why: 'The figure is only in a table. A plain sentence that names it is easier for an assistant to quote.',
      draft: dated,
    };
  }
  return { status: 'missing', why: 'Your page does not give this figure, so assistants fill the gap from elsewhere.', draft: dated };
}

function productFix(lines: string[], p: Product, brand: string): Omit<SourceFix, 'findings' | 'fact'> {
  const re = wordsRe(p.terms.flatMap(productVariants));
  const name = p.name.replace(/^(?:a|an)\s+/i, (m) => m.toLowerCase());
  const plain = p.note;
  const ask = ENTITY.test(p.name) ? `Is ${brand} ${/^(?:a|an)\s/i.test(name) ? name : `a ${name}`}?` : `Does ${brand} offer ${name}?`;
  const index = lines.findIndex((t) => re.test(t) && (p.offered ? !NEGATION.test(t) : NEGATION.test(t)));
  if (index < 0) {
    return { status: 'missing', why: `Your page never says this in words, so assistants guess.`, draft: plain };
  }
  const text = lines[index]!;
  // A bullet under a heading, or a denial with "coming soon", leans on words around it that an assistant may not keep.
  if (isBullet(text) || isTableRow(text) || (!p.offered && HEDGE.test(text))) {
    return {
      status: 'unclear',
      line: { index, text },
      why: isBullet(text) || isTableRow(text)
        ? 'The page says this only in a list item, which depends on the heading above it. A full sentence that names the brand stands on its own.'
        : 'The page hints that it is on the way, which an assistant can read as available now.',
      draft: plain,
      ...(isBullet(text) ? { replaces: itemWords(text) } : {}),
    };
  }
  return {
    status: 'stated',
    line: { index, text },
    why: 'Your page already says this in a sentence. Repeat it plainly in your FAQ, so an assistant that skims finds it twice.',
    draft: `${ask} ${p.offered ? 'Yes' : 'No'}. ${plain}`,
  };
}

function marketFix(lines: string[], m: MarketAvailability, brand: string): Omit<SourceFix, 'findings' | 'fact'> {
  const place = m.market;
  const re = wordsRe(placeVariants([...m.terms, place.replace(/^the\s+/i, '')]));
  const plain = m.available ? `${brand} is available in ${place}.` : `${brand} is not available in ${place}.`;
  const index = lines.findIndex((t) => re.test(t) && (m.available ? !NEGATION.test(t) : NEGATION.test(t)));
  if (index < 0) return { status: 'missing', why: 'Your page never names this place, so assistants guess.', draft: plain };
  const text = lines[index]!;
  if (isBullet(text) || isTableRow(text) || !/\b(?:we|it|our|[A-Z][\w-]+)\b/.test(text.replace(re, ''))) {
    return {
      status: 'unclear',
      line: { index, text },
      why: 'The page names the place without saying in the same sentence who is or is not there. A sentence that names the brand stands on its own.',
      draft: plain,
      ...(isBullet(text) ? { replaces: itemWords(text) } : {}),
    };
  }
  return { status: 'stated', line: { index, text }, why: 'Your page already says this in a sentence. Repeat it in your FAQ, so an assistant that skims finds it twice.', draft: plain };
}

function schemeFix(lines: string[], scheme: string, note: string): Omit<SourceFix, 'findings' | 'fact'> {
  const index = lines.findIndex((t) => new RegExp(`\\b${esc(scheme)}\\b`).test(t));
  if (index < 0) return { status: 'missing', why: `Your page never mentions the ${scheme}, so assistants guess.`, draft: note };
  if (isBullet(lines[index]!) || isTableRow(lines[index]!)) {
    return { status: 'unclear', line: { index, text: lines[index]! }, why: 'The page says this only in a list item. A full sentence that names the brand and the scheme stands on its own.', draft: note, ...(isBullet(lines[index]!) ? { replaces: itemWords(lines[index]!) } : {}) };
  }
  return { status: 'stated', line: { index, text: lines[index]! }, why: 'Your page mentions this. A plain sentence with the brand name, the scheme and what it does and does not cover is hardest to misread.', draft: note };
}

// "An on-premise version" and "on-premise" name the same thing: one holds the other as whole words, articles aside.
const bareThing = (t: string) => t.toLowerCase().replace(/^(?:a|an|the)\s+/, '').trim();
function sameThing(a: string, b: string): boolean {
  const x = bareThing(a);
  const y = bareThing(b);
  if (!x || !y) return false;
  const within = (big: string, small: string) => new RegExp(`(?<![\\w-])${esc(small)}(?![\\w-])`).test(big);
  return x === y || within(x, y) || within(y, x);
}

/** The page with every draft put in: a replaced sentence in place, a new line after the line it belongs to, or at the end. */
export function applyFixes(page: string, fixes: SourceFix[]): string {
  const lines = page.split('\n');
  const after = new Map<number, string[]>();
  const end: string[] = [];
  const faq: string[] = [];
  for (const f of fixes) {
    if (f.status === 'stated') faq.push(f.draft);
    else if (f.line && f.replaces && lines[f.line.index]?.includes(f.replaces)) {
      lines[f.line.index] = lines[f.line.index]!.replace(f.replaces, f.draft);
    } else if (f.line) {
      after.set(f.line.index, [...(after.get(f.line.index) ?? []), f.draft]);
    } else end.push(f.draft);
  }
  const out = lines.flatMap((t, i) => (after.has(i) ? [t, '', ...after.get(i)!] : [t]));
  // Facts the page already states well get a plain question-and-answer block at the end, for an FAQ.
  return [...out, ...(end.length ? ['', ...end] : []), ...(faq.length ? ['', '## Questions people ask', ...faq.flatMap((x) => ['', x])] : [])].join('\n');
}

/** Reads a page the way the tool reads a pasted page. */
export function readPage(page: string, name: string): BrandFacts {
  return toFacts({ ...mergeFacts(emptyForm(), extractFacts(page)).form, name });
}

/**
 * Puts the drafts in and reads the fixed page again. A fix is confirmed when the fixed page now states its fact in
 * words the reader picks up. Facts the original page gave and the fixed page lost or changed are listed, so a draft
 * never quietly breaks something else.
 */
export function retest(page: string, facts: BrandFacts, fixes: SourceFix[]): { page: string; fixes: SourceFix[]; lost: string[] } {
  const fixed = applyFixes(page, fixes);
  const before = readPage(page, facts.name);
  const after = readPage(fixed, facts.name);
  const checked = fixes.map((f) => ({ ...f, confirmed: confirms(after, factFor(facts, f.fact)) }));
  const lost = [
    ...before.figures.filter((x) => !after.figures.some((y) => sameAmount(x.value, y.value))).map((x) => `${x.label}: ${x.value}`),
    ...before.products.filter((x) => !after.products.some((y) => y.offered === x.offered && sameThing(y.name, x.name))).map((x) => x.name),
    ...before.markets.filter((x) => !after.markets.some((y) => y.market === x.market && y.available === x.available)).map((x) => x.market),
  ];
  return { page: fixed, fixes: checked, lost };
}

function confirms(read: BrandFacts, fact: Fact | undefined): boolean {
  if (!fact) return false;
  if (fact.type === 'figure') {
    const old = fact.fig.previous ?? [];
    return read.figures.some((x) => sameAmount(x.value, fact.fig.value)) && !read.figures.some((x) => old.some((o) => sameAmount(x.value, o)));
  }
  if (fact.type === 'product') {
    const want = [...new Set(fact.product.terms.flatMap(productVariants))];
    return read.products.some((x) => x.offered === fact.product.offered && [x.name, ...x.terms].some((t) => want.some((w) => sameThing(t, w))));
  }
  if (fact.type === 'market') {
    const want = new Set(placeVariants([fact.market.market.replace(/^the\s+/i, ''), ...fact.market.terms]).map((t) => t.toLowerCase()));
    return read.markets.some((x) => x.available === fact.market.available && placeVariants([x.market.replace(/^the\s+/i, ''), ...x.terms]).some((t) => want.has(t.toLowerCase())));
  }
  // A scheme counts only with the same answer: covered or not, and the same standing with the regulator.
  if (fact.covers !== undefined) return read.protection.some((p) => p.scheme === fact.name && p.covers === fact.covers);
  return read.regulation.some((r) => r.regulator === fact.name && r.status === fact.status);
}

/** One question asked again with the page as the only source, before and after the fixes. */
export interface AskAgain {
  question: string;
  before: { text: string; problems: number };
  after: { text: string; problems: number };
}

/** The question with the brand's page as the only thing to go on, so the answer shows what the page itself teaches. */
export function withPage(brand: string, page: string, question: string): string {
  return `Use only the page below, from ${brand}'s own website, to answer. If the page does not say, say you do not know.\n\n<page>\n${page}\n</page>\n\n${question}`;
}

/**
 * Asks the questions behind the fixes again, once with the original page and once with the fixed page as the only
 * source, and checks both answers against the facts. The ask function is passed in, so it can be any assistant.
 */
export async function askAgain(
  ask: (prompt: string) => Promise<string>,
  facts: BrandFacts,
  report: Report,
  fixes: SourceFix[],
  page: string,
  fixedPage: string,
  check: (facts: BrandFacts, answers: { id: string; assistant: string; question: string; text: string }[]) => Report,
  limit = 4,
): Promise<AskAgain[]> {
  const ids = new Set(fixes.flatMap((f) => f.findings));
  const questions = [...new Set(report.results.filter((r) => r.findings.some((f) => ids.has(f.id))).map((r) => r.answer.question))].slice(0, limit);
  const out: AskAgain[] = [];
  for (const question of questions) {
    const [before, after] = await Promise.all([ask(withPage(facts.name, page, question)), ask(withPage(facts.name, fixedPage, question))]);
    const count = (text: string) => check(facts, [{ id: 'a', assistant: 'AI', question, text }]).results[0]!.findings.filter((f) => f.severity !== 'low').length;
    out.push({ question, before: { text: before, problems: count(before) }, after: { text: after, problems: count(after) } });
  }
  return out;
}
