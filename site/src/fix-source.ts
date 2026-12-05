// Fix the source: for each wrong answer, the line on the brand's own page that could be read the same wrong way, why,
// a drafted line to put there, and a re-test. The page is read twice, with the checks that read an assistant's answer
// (so a sentence on the page that says the opposite of a fact is caught) and with the reader the tool uses for a pasted
// page (so the fact is stated in words that can be picked up). The re-test does both before and after the fixes: a fix
// passes only when no sentence on the fixed page says otherwise and the fact can be read, and a fact the page already
// stated well is counted as made clearer, not as fixed.
// Nothing here calls an AI: an AI can rewrite a draft in the brand's voice, and the same re-test then checks its words.
import type { BrandFacts, Figure, MarketAvailability, Product, Report } from '../../src/core/types.js';
import { check, ENTITY } from '../../src/core/engine.js';
import { amounts } from '../../src/core/text.js';
import { placeVariants, productVariants, REST_OF_WORLD } from '../../src/core/variants.js';
import { extractFacts, mergeFacts } from './extract.js';
import { emptyForm, toFacts } from './facts.js';

export type SourceStatus = 'contradicts' | 'old-value' | 'table-only' | 'unclear' | 'missing' | 'stated';
/** fixed: the page did not state the fact, or a sentence said otherwise, and now it is right. clearer: the page already
 * stated it, and the new line says it more plainly. failed: the fixed page still does not state it, or still says otherwise. */
export type RetestResult = 'fixed' | 'clearer' | 'failed';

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
  /** After the re-test: whether the fixed page states the fact so it can be read, with no sentence saying otherwise. */
  confirmed?: boolean;
  /** After the re-test: what changed. Only "fixed" counts as a fix. */
  result?: RetestResult;
  /** After the re-test: one plain sentence on the result, quoting the page when a sentence still says otherwise. */
  reason?: string;
}

/** A sentence on the page that the checks flag against a fact, the way they would flag it in an assistant's answer. */
interface Flag {
  note: string;
  index: number;
  text: string;
  sentence: string;
}
const PAGE_KINDS = new Set(['wrong-fact', 'risky-claim', 'out-of-date']);

/** Every sentence on the page that says the opposite of a fact, read by the same checks that read the answers. */
export function pageFlags(page: string, facts: BrandFacts): Flag[] {
  const lines = page.split('\n');
  const spots: { index: number; text: string; sentence: string }[] = [];
  for (const [index, text] of lines.entries()) {
    if (!text.trim() || /^\s*#/.test(text) || /^\s*\|?[\s:|-]+\|?\s*$/.test(text)) continue;
    for (const sentence of sentencesOf(isBullet(text) ? itemWords(text) : text))
      if (sentence.trim()) spots.push({ index, text, sentence });
  }
  if (!spots.length) return [];
  const question = `What does ${facts.name} offer, and what does it cost?`;
  const report = check(
    facts,
    spots.map((x, i) => ({ id: `p${i}`, assistant: 'Your page', question, text: x.sentence })),
  );
  const out: Flag[] = [];
  report.results.forEach((r, i) => {
    for (const f of r.findings) {
      if (!f.fact || f.severity === 'low' || !PAGE_KINDS.has(f.kind) || !factFor(facts, f.fact)) continue;
      if (!out.some((x) => x.note === f.fact && x.index === spots[i]!.index && x.sentence === spots[i]!.sentence))
        out.push({ note: f.fact, ...spots[i]! });
    }
  });
  return out;
}

type Fact =
  | { type: 'figure'; fig: Figure }
  | { type: 'product'; product: Product }
  | { type: 'market'; market: MarketAvailability }
  | { type: 'scheme'; name: string; note: string; covers?: boolean; status?: string };

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const monthYear = (iso: string) => {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordsRe = (terms: string[]) =>
  new RegExp(
    `(?<![\\w-])(?:${[...new Set(terms)]
      .filter((t) => t.length > 1)
      .sort((a, b) => b.length - a.length)
      .map(esc)
      .join('|')})(?![\\w-])`,
    'i',
  );
const NEGATION =
  /\b(?:no|not|never|don['’]?t|do\s+not|doesn['’]?t|does\s+not|can['’]?t|cannot|isn['’]?t|aren['’]?t|without|excluding|except)\b/i;
const HEDGE =
  /\b(?:coming\s+soon|working\s+on\s+it|yet|soon|planned|later\s+this\s+year|in\s+(?:the\s+)?future|on\s+(?:our|the)\s+roadmap)\b/i;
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
const hasAmount = (line: string, value: string) =>
  amounts(line).some((a) => sameAmount(a.raw, value) || sameAmount(`${a.raw}`, value));
const isTableRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
const isBullet = (line: string) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(line);
/** A list item's words without its marker, so a draft can take its place and stay in the list. */
const itemWords = (line: string) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '');

/** The fixes for a report's findings, one per fact, most serious first. */
export function fixSource(page: string, facts: BrandFacts, report: Report): SourceFix[] {
  const lines = page.split('\n');
  const n = facts.name;
  const when = monthYear(facts.asOf);
  const byFact = new Map<string, { ids: string[]; rank: number; quotes: string[] }>();
  const rank = { high: 0, medium: 1, low: 2 } as const;
  for (const r of report.results) {
    for (const f of r.findings) {
      // Two findings merged on the same words keep a fix for each of their facts.
      for (const fact of f.facts ?? (f.fact ? [f.fact] : [])) {
        const had = byFact.get(fact);
        if (had) {
          had.ids.push(f.id);
          had.quotes.push(f.quote);
          had.rank = Math.min(had.rank, rank[f.severity]);
        } else byFact.set(fact, { ids: [f.id], rank: rank[f.severity], quotes: [f.quote] });
      }
    }
  }
  const out: (SourceFix & { rank: number })[] = [];
  const flags = pageFlags(page, facts);
  for (const [note, { ids, rank: r, quotes }] of byFact) {
    const fact = factFor(facts, note);
    if (!fact) continue;
    const bad = flags.find((x) => x.note === note);
    const fix = bad
      ? contradictFix(bad, fact, note, when)
      : fact.type === 'figure'
        ? figureFix(lines, fact.fig, note, when, quotes)
        : fact.type === 'product'
          ? productFix(lines, fact.product, n)
          : fact.type === 'market'
            ? marketFix(lines, fact.market, n)
            : schemeFix(lines, fact, note);
    out.push({ ...fix, findings: ids, fact: note, rank: r });
  }
  // Sentences that say the opposite come first, then lines that mislead, then gaps, then facts the page states well.
  const order: SourceStatus[] = ['contradicts', 'old-value', 'unclear', 'table-only', 'missing', 'stated'];
  return out
    .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.rank - b.rank)
    .map(({ rank: _r, ...f }) => f);
}

/** The fact with the date the facts were checked, unless it already gives a date of its own. */
const datedNote = (note: string, when: string) =>
  when && !/\b(?:since|from|as\s+of|until|in)\s+(?:\d{1,2}\s+)?(?:[a-z]+\s+)?\d{4}\b/i.test(note)
    ? `${note.replace(/\.$/, '')}, as of ${when}.`
    : note;

function contradictFix(bad: Flag, fact: Fact, note: string, when: string): Omit<SourceFix, 'findings' | 'fact'> {
  return {
    status: 'contradicts',
    line: { index: bad.index, text: bad.text },
    why:
      'This sentence on your page says something different from your facts. The same checks that ' +
      'read the assistants flag it here, and an assistant that reads it can repeat it.',
    draft: fact.type === 'figure' ? datedNote(note, when) : note,
    replaces: bad.sentence,
  };
}

function figureFix(
  lines: string[],
  fig: Figure,
  note: string,
  when: string,
  quotes: string[] = [],
): Omit<SourceFix, 'findings' | 'fact'> {
  const dated = datedNote(note, when);
  // An old value on the page is behind the mistake only when an answer repeated it: "was £32 until March" is fair
  // history when the answers said £39.
  const olds = (fig.previous ?? []).filter((o) => quotes.some((q) => hasAmount(q, o)));
  // A page that still names an old value is the likeliest source: assistants repeat a number they find on the page.
  for (const [index, text] of lines.entries()) {
    const old = olds.find((o) => hasAmount(text, o));
    if (!old || hasAmount(text, fig.value)) continue;
    const said = sentencesOf(text).find((s) => hasAmount(s, old)) ?? text;
    return {
      status: 'old-value',
      line: { index, text },
      why: `Your page still gives the old figure, ${old}. An assistant can pick up that number and miss the words that say it is old.`,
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
      why:
        'Your page already states this, so the answer may come from an older copy of the page or ' +
        'from another site. A dated line in your FAQ gives assistants a second, plain place to find ' +
        'it.',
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
  return {
    status: 'missing',
    why: 'Your page does not give this figure, so assistants fill the gap from elsewhere.',
    draft: dated,
  };
}

function productFix(lines: string[], p: Product, brand: string): Omit<SourceFix, 'findings' | 'fact'> {
  const re = wordsRe(p.terms.flatMap(productVariants));
  const name = p.name.replace(/^(?:a|an)\s+/i, (m) => m.toLowerCase());
  const plain = p.note;
  const ask = ENTITY.test(p.name)
    ? `Is ${brand} ${/^(?:a|an)\s/i.test(name) ? name : `a ${name}`}?`
    : `Does ${brand} offer ${name}?`;
  let index = lines.findIndex((t) => re.test(t) && (p.offered ? !NEGATION.test(t) : NEGATION.test(t)));
  // "Bitcoin fund (coming soon)" in a list of what the brand offers: not a denial, and easy to read as a yes.
  if (index < 0 && !p.offered) index = lines.findIndex((t) => re.test(t) && HEDGE.test(t));
  // An FAQ answer ("No. We are cloud only.") states the fact without the product's name, under a question that names it.
  if (index < 0) {
    const flat = (t: string) =>
      t
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    const note = flat(plain);
    const answer = lines.findIndex((t, i) => {
      if (!/^\s*(?:yes|no)\b/i.test(t)) return false;
      const prev = lines.slice(Math.max(0, i - 2), i).find((x) => x.trim());
      return (note.length > 10 && flat(t).includes(note)) || (!!prev && /\?\s*$/.test(prev) && re.test(prev));
    });
    if (answer >= 0) {
      return {
        status: 'unclear',
        line: { index: answer, text: lines[answer]! },
        why:
          'The page answers this only under an FAQ question, and the answer line never names it. A ' +
          'full sentence that names the brand and the thing stands on its own.',
        draft: `${ask} ${p.offered ? 'Yes' : 'No'}. ${plain}`,
      };
    }
    return { status: 'missing', why: `Your page never says this in words, so assistants guess.`, draft: plain };
  }
  const text = lines[index]!;
  // A bullet under a heading, or a denial with "coming soon", leans on words around it that an assistant may not keep.
  if (isBullet(text) || isTableRow(text) || (!p.offered && HEDGE.test(text))) {
    return {
      status: 'unclear',
      line: { index, text },
      why:
        isBullet(text) || isTableRow(text)
          ? 'The page says this only in a list item, which depends on the heading above it. A full sentence that names the brand stands on its own.'
          : 'The page hints that it is on the way, which an assistant can read as available now.',
      draft: plain,
      replaces: isBullet(text)
        ? itemWords(text)
        : isTableRow(text)
          ? undefined
          : sentencesOf(text).find((x) => HEDGE.test(x) && re.test(x)),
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
  // "Everywhere else: no" comes from a line such as "UK only". The draft is the fact as the page gave it, never
  // "not available in everywhere else".
  if (REST_OF_WORLD.test(place.trim())) {
    const index = lines.findIndex((t) => /\bonly\b|\bexclusively\b|\boutside\b/i.test(t) && !/^\s*#/.test(t));
    if (index < 0)
      return {
        status: 'missing',
        why: 'Your page does not say where it is not available, so assistants guess.',
        draft: m.note,
      };
    const text = lines[index]!;
    if (isBullet(text) || isTableRow(text) || !new RegExp(`\\b${esc(brand)}\\b|\\bwe\\b`, 'i').test(text)) {
      return {
        status: 'unclear',
        line: { index, text },
        why: 'The page says where it is available without naming the brand in the same sentence. A sentence that names the brand stands on its own.',
        draft: m.note,
        ...(isTableRow(text)
          ? {}
          : {
              replaces: isBullet(text)
                ? itemWords(text)
                : (sentencesOf(text).find((x) => /\bonly\b|\bexclusively\b|\boutside\b/i.test(x)) ?? text),
            }),
      };
    }
    return {
      status: 'stated',
      line: { index, text },
      why: 'Your page already says this in a sentence. Repeat it in your FAQ, so an assistant that skims finds it twice.',
      draft: m.note,
    };
  }
  const re = wordsRe(placeVariants([...m.terms, place.replace(/^the\s+/i, '')]));
  const plain =
    m.note && new RegExp(`\\b${esc(brand)}\\b`, 'i').test(m.note)
      ? m.note
      : m.available
        ? `${brand} is available in ${place}.`
        : `${brand} is not available in ${place}.`;
  const index = lines.findIndex((t) => re.test(t) && (m.available ? !NEGATION.test(t) : NEGATION.test(t)));
  if (index < 0)
    return { status: 'missing', why: 'Your page never names this place, so assistants guess.', draft: plain };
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
  return {
    status: 'stated',
    line: { index, text },
    why: 'Your page already says this in a sentence. Repeat it in your FAQ, so an assistant that skims finds it twice.',
    draft: plain,
  };
}

function schemeFix(
  lines: string[],
  fact: Extract<Fact, { type: 'scheme' }>,
  note: string,
): Omit<SourceFix, 'findings' | 'fact'> {
  const scheme = fact.name;
  const reg = fact.covers === undefined;
  const index = lines.findIndex((t) => new RegExp(`\\b${esc(scheme)}\\b`).test(t));
  if (index < 0)
    return { status: 'missing', why: `Your page never mentions the ${scheme}, so assistants guess.`, draft: note };
  if (isBullet(lines[index]!) || isTableRow(lines[index]!)) {
    return {
      status: 'unclear',
      line: { index, text: lines[index]! },
      why: `The page says this only in a list item. A full sentence that names the brand and the ${reg ? 'regulator' : 'scheme'} stands on its own.`,
      draft: note,
      ...(isBullet(lines[index]!) ? { replaces: itemWords(lines[index]!) } : {}),
    };
  }
  return {
    status: 'stated',
    line: { index, text: lines[index]! },
    why: reg
      ? 'Your page mentions this. A plain sentence with the brand name, the regulator and what the firm is and is not authorised to do is hardest to misread.'
      : 'Your page mentions this. A plain sentence with the brand name, the scheme and what it does and does not cover is hardest to misread.',
    draft: note,
  };
}

// "An on-premise version" and "on-premise" name the same thing: one holds the other as whole words, articles aside.
const bareThing = (t: string) =>
  t
    .toLowerCase()
    .replace(/^(?:a|an|the)\s+/, '')
    .trim();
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
      lines[f.line.index] = lines[f.line.index]!.replace(f.replaces, () => f.draft);
    } else if (f.line) {
      after.set(f.line.index, [...(after.get(f.line.index) ?? []), f.draft]);
    } else end.push(f.draft);
  }
  const out = lines.flatMap((t, i) => (after.has(i) ? [t, '', ...after.get(i)!] : [t]));
  // Facts the page already states well get a plain question-and-answer block at the end, for an FAQ.
  return [
    ...out,
    ...(end.length ? ['', ...end] : []),
    ...(faq.length ? ['', '## Questions people ask', ...faq.flatMap((x) => ['', x])] : []),
  ].join('\n');
}

/** Reads a page the way the tool reads a pasted page. */
export function readPage(page: string, name: string): BrandFacts {
  return toFacts({ ...mergeFacts(emptyForm(), extractFacts(page)).form, name });
}

/**
 * Puts the drafts in and reads the page before and after. A fix passes only when the fixed page states its fact so it
 * can be read and no sentence on it says otherwise. A fact the original page already stated, with nothing against it,
 * is counted as made clearer, not fixed. Facts the original page gave and the fixed page lost, and sentences the checks
 * flag on the fixed page that they did not flag before, are listed, so a draft never quietly breaks something else.
 */
export function retest(
  page: string,
  facts: BrandFacts,
  fixes: SourceFix[],
): { page: string; fixes: SourceFix[]; lost: string[]; added: string[] } {
  const fixed = applyFixes(page, fixes);
  const before = readPage(page, facts.name);
  const after = readPage(fixed, facts.name);
  const badBefore = pageFlags(page, facts);
  const badAfter = pageFlags(fixed, facts);
  const checked = fixes.map((f): SourceFix => {
    const fact = factFor(facts, f.fact);
    // A fact the page was found to leave out, state wrongly or state with an old figure was never "already stated",
    // whatever the importer read from the rest of the page, so fixing it always counts as a fix.
    const was =
      (f.status === 'stated' || f.status === 'unclear' || f.status === 'table-only') &&
      confirms(before, fact) &&
      !badBefore.some((x) => x.note === f.fact);
    const still = badAfter.find((x) => x.note === f.fact);
    const now = confirms(after, fact) && !still;
    const result: RetestResult = !now ? 'failed' : was ? 'clearer' : 'fixed';
    const reason = still
      ? `Re-test did not pass: your page still says "${still.sentence.trim()}". Change or remove that sentence.`
      : !now
        ? 'Re-test did not pass: the fixed page still does not state this so it can be read. Reword the line in your own words and check again.'
        : was
          ? 'Made clearer: your page already stated this, and the new line says it more plainly. Not counted as a fix.'
          : f.status === 'contradicts' || f.status === 'old-value'
            ? 'Fixed: the sentence that said otherwise is gone, and the page now states this.'
            : f.replaces
              ? 'Fixed: the line that could be read the wrong way is replaced, and the page now states this.'
              : 'Fixed: the page did not state this before, and now it does.';
    return { ...f, confirmed: now, result, reason };
  });
  // What the replaced sentences said is meant to go: "Each trade costs 1%" is removed on purpose.
  const goneText = fixes
    .filter((f) => f.replaces && f.status !== 'stated')
    .map((f) => f.replaces)
    .join('\n');
  const gone = readPage(goneText, facts.name);
  const lost = [
    ...before.figures
      .filter(
        (x) =>
          !after.figures.some((y) => sameAmount(x.value, y.value)) &&
          !goneText.split('\n').some((t) => hasAmount(t, x.value)),
      )
      .map((x) => `${x.label}: ${x.value}`),
    ...before.products
      .filter(
        (x) =>
          !after.products.some((y) => y.offered === x.offered && sameThing(y.name, x.name)) &&
          !gone.products.some((y) => sameThing(y.name, x.name)),
      )
      .map((x) => x.name),
    ...before.markets
      .filter(
        (x) =>
          !after.markets.some((y) => y.market === x.market && y.available === x.available) &&
          !gone.markets.some((y) => y.market === x.market),
      )
      .map((x) => x.market),
  ];
  const added = [
    ...new Set(
      badAfter
        .filter((x) => !badBefore.some((y) => y.note === x.note && y.sentence === x.sentence))
        .map((x) => x.sentence.trim()),
    ),
  ];
  return { page: fixed, fixes: checked, lost, added };
}

function confirms(read: BrandFacts, fact: Fact | undefined): boolean {
  if (!fact) return false;
  if (fact.type === 'figure') {
    const old = fact.fig.previous ?? [];
    return (
      read.figures.some((x) => sameAmount(x.value, fact.fig.value)) &&
      !read.figures.some((x) => old.some((o) => sameAmount(x.value, o)))
    );
  }
  if (fact.type === 'product') {
    const want = [...new Set(fact.product.terms.flatMap(productVariants))];
    return read.products.some(
      (x) => x.offered === fact.product.offered && [x.name, ...x.terms].some((t) => want.some((w) => sameThing(t, w))),
    );
  }
  if (fact.type === 'market') {
    const want = new Set(
      placeVariants([fact.market.market.replace(/^the\s+/i, ''), ...fact.market.terms]).map((t) => t.toLowerCase()),
    );
    return read.markets.some(
      (x) =>
        x.available === fact.market.available &&
        placeVariants([x.market.replace(/^the\s+/i, ''), ...x.terms]).some((t) => want.has(t.toLowerCase())),
    );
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
  const questions = [
    ...new Set(report.results.filter((r) => r.findings.some((f) => ids.has(f.id))).map((r) => r.answer.question)),
  ].slice(0, limit);
  const out: AskAgain[] = [];
  for (const question of questions) {
    const [before, after] = await Promise.all([
      ask(withPage(facts.name, page, question)),
      ask(withPage(facts.name, fixedPage, question)),
    ]);
    const count = (text: string) =>
      check(facts, [{ id: 'a', assistant: 'AI', question, text }]).results[0]!.findings.filter(
        (f) => f.severity !== 'low',
      ).length;
    out.push({
      question,
      before: { text: before, problems: count(before) },
      after: { text: after, problems: count(after) },
    });
  }
  return out;
}
