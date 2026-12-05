// Fixing the source page, the results on a phone, the cards and the exports.
import { check } from '../../src/core/engine.js';
import { KIND_LABELS, type AnswerResult, type Report } from '../../src/core/types.js';
import { longDate } from '../../src/core/dates.js';
import { toFacts, unbranded } from './facts.js';
import { hostOf } from '../../src/core/text.js';
import { applyFixes, askAgain, fixSource, retest, type SourceFix, type SourceStatus } from './fix-source.js';
import { methodLines, methodOf } from '../../src/core/method.js';
import { compareRuns, trend } from '../../src/core/history.js';
import {
  h,
  $,
  SEV,
  sevIcon,
  sevRank,
  sourceOf,
  sourceLine,
  plural,
  MAX_SHOWN,
  download,
  copyText,
  tile,
} from './ui.js';
import { state, report, fullyRead, reading, aiChoice, readWith, brand, today } from './state.js';
import { wholeAnswer, cls, markUp, answerDoc, summary } from './marks.js';

// ---------- Fix the source ----------

const SOURCE_TAGS: Record<SourceStatus, [string, string]> = {
  contradicts: ['Your page says otherwise', 'must'],
  'old-value': ['Old figure on your page', 'must'],
  unclear: ['Easy to misread', 'should'],
  'table-only': ['Only in a table', 'should'],
  missing: ['Not on your page', 'should'],
  stated: ['Already on your page', 'check'],
};
/** The fixes shown for the current report, with the re-test results once it has run. */
let sourceFixes: { report: Report; page: string; fixes: SourceFix[]; checked: boolean } | null = null;

/** A page line with the words a fix replaces marked, so it is plain which part goes. */
function quoteWithMark(text: string, part?: string): (string | HTMLElement)[] {
  const at = part ? text.indexOf(part) : -1;
  if (!part || at < 0 || part === text) return [text.length > 320 ? `${text.slice(0, 320)}…` : text];
  return [text.slice(0, at), h('mark', {}, part), text.slice(at + part.length)];
}

// ---------- Results on a phone: one part at a time ----------
// On a narrow screen the results page runs to many screens, so a row of buttons shows one part at a time.
// On a wide screen the buttons are hidden and every part shows, side by side.
const VIEWS: [string, string][] = [
  ['fix', 'Fix these'],
  ['source', 'Fix the source'],
  ['vis', 'Who gets recommended'],
  ['faq', 'FAQ fix kit'],
  ['room', 'Readers push back'],
];
let view = 'fix';
function renderViews() {
  const shown = VIEWS.filter(([id]) => id !== 'source' || !$('source-fix').hidden);
  if (!shown.some(([id]) => id === view)) view = 'fix';
  document
    .querySelectorAll<HTMLElement>('[data-tab]')
    .forEach((el) => el.classList.toggle('off', el.dataset.tab !== view));
  $('view-tabs').replaceChildren(
    ...shown.map(([id, label]) =>
      h(
        'button',
        {
          type: 'button',
          class: 'view-tab',
          'data-view': id,
          'aria-pressed': String(id === view),
          onclick: () => showView(id),
        },
        label,
      ),
    ),
  );
}
function showView(id: string, focus = false) {
  view = id;
  renderViews();
  const panel = document.querySelector<HTMLElement>(`[data-tab="${id}"]:not(.off)`);
  if (focus) panel?.querySelector<HTMLElement>('h2')?.focus();
  // The buttons are drawn again, so keep the focus on the one just pressed.
  else document.querySelector<HTMLElement>(`.view-tab[data-view="${id}"]`)?.focus();
  // On a phone the part may start below the fold, so a tap would seem to do nothing: bring its top into view.
  const tabs = $('view-tabs');
  if (!focus && panel && tabs.offsetParent && panel.getBoundingClientRect().top > window.innerHeight * 0.6) {
    panel.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }
}
// A link to a part that is out of view on a phone, such as "See the line on your page", shows that part first.
document.addEventListener('click', (e) => {
  const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
  const target = a && document.getElementById(a.getAttribute('href')!.slice(1));
  const part = target?.closest<HTMLElement>('[data-tab].off');
  if (part) showView(part.dataset.tab!);
});

export function renderSourceFix(r: Report, fixes?: SourceFix[], checked = false) {
  const page = $<HTMLTextAreaElement>('fill-text').value;
  const list = fixes ?? fixSource(page, r.brand, r);
  sourceFixes = { report: r, page, fixes: list, checked };
  const panel = $('source-fix');
  panel.hidden = !list.length;
  renderViews();
  if (!list.length) return;
  // A page that already states every fact, with nothing on it saying otherwise, is not where the mistakes come from.
  const allStated = !!page.trim() && list.every((f) => f.status === 'stated');
  const sites = [
    ...new Set(
      r.results
        .flatMap((x) => x.citations.map(hostOf))
        .filter((x) => x && !(r.brand.domain && x.endsWith(r.brand.domain.toLowerCase().replace(/^www\./, '')))),
    ),
  ];
  $('source-hint').textContent = allStated
    ? `This page states ${list.length === 1 ? 'this fact' : `all ${list.length} facts`}, and nothing on it says otherwise. Check your other pages and the sites that list you next.${sites.length ? ` The answers point to ${sites.slice(0, 3).join(', ')}: start there.` : ' Review and comparison sites are a good place to start.'} The lines below are for your FAQ, to say each fact more plainly.`
    : page.trim()
      ? 'Your own page is one place assistants read. For each mistake, here is the line on your ' +
        'page that could be read the same wrong way, why, and a line to put there instead. The same ' +
        'checks that read the answers read every sentence of your page.'
      : 'Your own page is one place assistants read. Paste your page in step 2 to see the line on ' +
        'it behind each mistake and to re-test the fixes. Until then, these are lines to add.';
  $<HTMLButtonElement>('source-check').disabled = !page.trim();
  $<HTMLButtonElement>('source-download').disabled = !page.trim();
  $('source-list').replaceChildren(
    ...list.map((f, i) => {
      const [tagText, tagClass] = SOURCE_TAGS[f.status];
      const copy = h('button', { type: 'button', class: 'button link small' }, 'Copy this line');
      copy.addEventListener('click', () => copyText(f.draft, $('source-status'), 'Copied. Paste it into your page.'));
      return h(
        'li',
        { id: `source-item-${i}`, tabindex: '-1' },
        h('h3', {}, h('span', { class: `tag ${tagClass}` }, tagText), f.fact),
        // What is on the page now, then the line to put there: side by side on a wide screen, one under the other on a phone.
        h(
          'div',
          { class: 'src-now' },
          h('p', {}, `Related to ${plural(f.findings.length, 'problem', 'problems')} in the answers.`),
          f.line ? h('p', {}, h('span', { class: 'label' }, 'On your page:')) : null,
          f.line
            ? h('p', { class: 'quote' }, ...quoteWithMark(f.line.text, f.status === 'stated' ? undefined : f.replaces))
            : null,
          h('p', {}, f.why),
        ),
        h(
          'div',
          { class: 'src-fix' },
          h(
            'p',
            {},
            h(
              'span',
              { class: 'label' },
              f.status === 'stated'
                ? 'Add to your FAQ:'
                : f.replaces
                  ? f.line && f.replaces !== f.line.text.trim() && f.line.text.includes(f.replaces)
                    ? 'Put this in place of the marked words:'
                    : 'Put this in its place:'
                  : 'Add this line:',
            ),
          ),
          h('p', { class: 'draft' }, f.draft),
          checked && f.reason
            ? h(
                'p',
                { class: `result ${f.result === 'fixed' ? 'ok' : f.result === 'clearer' ? 'same' : 'no'}` },
                f.reason,
              )
            : null,
          h('p', {}, copy),
        ),
      );
    }),
  );
}

function setupSourceFix() {
  const status = $('source-status');
  $('source-check').addEventListener('click', () => {
    if (!sourceFixes) return;
    const { report: r, page, fixes } = sourceFixes;
    if (!page.trim()) {
      status.textContent =
        'There is no page to re-test yet. Paste your page in step 2, and the re-test reads it before and after the fixes.';
      return;
    }
    const t = retest(page, r.brand, fixes);
    renderSourceFix(r, t.fixes, true);
    const count = (x: string) => t.fixes.filter((f) => f.result === x).length;
    const [fixed, clearer, failed] = [count('fixed'), count('clearer'), count('failed')];
    const onlyClearer = !fixed && !failed && clearer > 0;
    const parts = [
      onlyClearer
        ? `Your page already stated ${clearer === 1 ? 'this fact' : `all ${clearer} facts`}, and the new lines say ${clearer === 1 ? 'it' : 'them'} more plainly. Nothing on it needed fixing.`
        : `${plural(fixed, 'fix', 'fixes')} ${fixed === 1 ? 'passes' : 'pass'}: no sentence on the fixed page says otherwise, and it states the fact.`,
      clearer && !onlyClearer
        ? `${clearer} ${clearer === 1 ? 'line makes' : 'lines make'} a fact your page already stated clearer, which is not counted as a fix.`
        : '',
      failed ? `${failed} did not pass.` : '',
      t.added.length
        ? `The checks now flag a sentence they did not flag before: "${t.added[0]}". Check it before you publish.`
        : '',
      t.lost.length
        ? `The fixed page no longer gives: ${t.lost.join('; ')}. Check those lines before you publish.`
        : '',
      !t.added.length && !t.lost.length ? 'Nothing else on the page changed.' : '',
    ];
    status.textContent = parts.filter(Boolean).join(' ');
  });
  $('source-download').addEventListener('click', () => {
    if (!sourceFixes) return;
    download(
      `${fileBase()}.fixed-page.md`,
      applyFixes(sourceFixes.page, sourceFixes.fixes),
      'text/markdown;charset=utf-8',
    );
    status.textContent = 'Downloaded your page with the fixes in it. Read it through before you publish.';
  });
  $('source-ask').addEventListener('click', async () => {
    if (!sourceFixes) return;
    const { p, key, model } = aiChoice();
    if (!sourceFixes.page.trim()) {
      status.textContent = 'Paste your page in step 2 first, so there is a page to ask about.';
      return;
    }
    if (!key) {
      status.textContent = `This asks ${p.name} with your own key. Add it under Full check in step 3, then try again.`;
      return;
    }
    const mod = await part(() => import('../../src/ask.js'), status);
    if (!mod) return;
    const btn = $<HTMLButtonElement>('source-ask');
    btn.disabled = true;
    status.textContent = `Asking ${p.name} the same questions with your page as the only source, before and after the fixes. This takes up to a minute.`;
    try {
      const { report: r, page, fixes } = sourceFixes;
      const runs = await askAgain(
        (q) => mod.ask(p.id, key, model, q, false),
        r.brand,
        r,
        fixes,
        page,
        applyFixes(page, fixes),
        check,
      );
      $('source-again').replaceChildren(
        ...runs.map((x) =>
          h(
            'div',
            { class: 'again' },
            h('h3', {}, x.question),
            h(
              'div',
              { class: 'again-pair' },
              h(
                'div',
                {},
                h('p', { class: 'label' }, `With your page now: ${plural(x.before.problems, 'problem', 'problems')}`),
                h('p', { class: 'quote' }, x.before.text),
              ),
              h(
                'div',
                {},
                h('p', { class: 'label' }, `With the fixed page: ${plural(x.after.problems, 'problem', 'problems')}`),
                h('p', { class: 'quote' }, x.after.text),
              ),
            ),
          ),
        ),
      );
      const was = runs.reduce((n, x) => n + x.before.problems, 0);
      const now = runs.reduce((n, x) => n + x.after.problems, 0);
      status.textContent = `${p.name} read your page alone: ${plural(was, 'problem', 'problems')} before the fixes, ${plural(now, 'problem', 'problems')} after. This shows what your page teaches; live assistants also read other sites.`;
    } catch (e) {
      status.textContent = e instanceof Error ? e.message : 'Asking again did not work. Try again.';
    } finally {
      btn.disabled = false;
    }
  });
}

export function resultCard(all: AnswerResult): HTMLLIElement {
  // A very long answer can carry hundreds of notes; the most serious are shown, and the rest are counted.
  const hidden = Math.max(0, all.findings.length - MAX_SHOWN);
  const res = hidden
    ? {
        ...all,
        findings: [...all.findings].sort((a, b) => sevRank(b.severity) - sevRank(a.severity)).slice(0, MAX_SHOWN),
      }
    : all;
  const mk = markUp(res);
  const ok = !res.findings.length;
  return h(
    'li',
    { class: `result-card${ok ? ' clean' : ''}`, 'data-answer': res.answer.id, tabindex: '-1' },
    h('p', { class: 'ask' }, h('span', { class: 'who' }, 'Question'), res.answer.question),
    h(
      'div',
      { class: 'reply' },
      h('p', { class: 'who' }, res.answer.assistant),
      h('ol', { class: 'preview-doc answer-doc' }, ...answerDoc(res, mk)),
    ),
    // No tick and no green: FairAnswer only knows the facts it was given, so nothing flagged is not the same as correct.
    // A clean card whose quick check flags the AI read set aside says so, so the note below is not read as a clean bill.
    h(
      'p',
      { class: 'review-sum' },
      ok
        ? h(
            'span',
            { class: 'all-clear' },
            all.cleared?.length
              ? `The quick check flagged ${all.cleared.length} here; the AI read thinks ${all.cleared.length === 1 ? 'it is' : 'they are'} fine. Read the note below and check it against your page.`
              : all.unchecked?.length
                ? 'Nothing flagged, but some lines were not checked: see below.'
                : report && !fullyRead.has(report)
                  ? 'Nothing flagged by the quick check. Read it once yourself before you rely on it.'
                  : 'Nothing flagged against your facts. Read it once yourself before you rely on it.',
          )
        : summary(res.findings),
    ),
    ok
      ? null
      : h(
          'ol',
          { class: 'notes' },
          ...mk.order.map((f, i) =>
            h(
              'li',
              { class: `note-item ${cls(f)}` },
              h(
                'span',
                { class: `pin ${cls(f)}${wholeAnswer(f) ? ' add' : ''}`, 'aria-hidden': 'true' },
                String(i + 1),
              ),
              h(
                'div',
                { class: 'note-body' },
                h(
                  'p',
                  { class: 'note-title' },
                  h('span', { class: 'visually-hidden' }, `${i + 1}. `),
                  f.plain,
                  ' ',
                  h('span', { class: `tag ${cls(f)}` }, sevIcon(f.severity, 'icon'), SEV[f.severity].word),
                  f.check === 'ai-read' ? h('span', { class: 'tag ai' }, 'AI read') : null,
                  f.disputed ? h('span', { class: 'tag ai' }, 'Disputed by the AI read') : null,
                ),
                h('p', { class: 'kind' }, KIND_LABELS[f.kind]),
                f.tierNote ? h('p', { class: 'tier-note' }, f.tierNote) : null,
                // A must-fix is a sure read of the facts, so the AI read cannot set it aside; its doubt is shown here.
                f.disputed
                  ? h(
                      'p',
                      { class: 'disputed' },
                      h('b', {}, `The AI read (${f.disputed.by}) thinks this is fine: `),
                      f.disputed.reason,
                      ' It stays on the list because the quick check read your facts plainly here. Check it against your page.',
                    )
                  : null,
                f.fact ? h('p', { class: 'fact' }, h('b', {}, 'Your facts: '), f.fact) : null,
                h('p', {}, h('b', {}, 'What to do: '), f.fix),
                sourceOf.has(f.id)
                  ? h(
                      'p',
                      {},
                      h(
                        'a',
                        { href: `#source-item-${sourceOf.get(f.id)}`, class: 'source-link' },
                        sourceLine.get(f.id) === false
                          ? 'Your page does not say this yet: see the line to add'
                          : 'See the line on your page that could be read this way, and its fix',
                      ),
                    )
                  : null,
                // The reason and the rule sit one tap away, so each card leads with what to do.
                h(
                  'details',
                  { class: 'why' },
                  // Several cards each have one, so a screen reader hears which problem this "Show why" belongs to.
                  h(
                    'summary',
                    {},
                    'Show why',
                    h(
                      'span',
                      { class: 'visually-hidden' },
                      `: ${f.plain} (${res.answer.assistant}, ${res.answer.question})`,
                    ),
                  ),
                  h('p', {}, f.why),
                  f.source
                    ? h(
                        'p',
                        { class: 'source' },
                        h('b', {}, 'Rule it would break if the brand said it: '),
                        h('a', { href: f.source.url, target: '_blank', rel: 'noopener noreferrer' }, f.source.citation),
                      )
                    : null,
                ),
              ),
            ),
          ),
        ),
    hidden
      ? h(
          'p',
          { class: 'hint' },
          `${plural(hidden, 'more note is', 'more notes are')} not shown here. The spreadsheet and Word downloads list them all.`,
        )
      : null,
    // Lines with a figure or a status no fact covers: the quick check could not read them, so they are named here and
    // never passed as fine.
    all.unchecked?.length
      ? h(
          'div',
          { class: 'unchecked' },
          h('p', { class: 'note-title' }, `Not checked (${all.unchecked.length})`),
          h(
            'p',
            {},
            'These lines give a figure or a status that none of your facts covers, so the quick check could not read them. Check them against your page, add the fact, or run the full check.',
          ),
          h('ul', {}, ...all.unchecked.map((t) => h('li', {}, `"${t}"`))),
        )
      : null,
    // Quick check flags the AI read thinks are fine: out of the problems and the counts, but never hidden.
    all.cleared?.length
      ? h(
          'details',
          { class: 'cleared' },
          h(
            'summary',
            {},
            `The AI read thinks this is fine (${all.cleared.length})`,
            h('span', { class: 'visually-hidden' }, ` (${res.answer.assistant}, ${res.answer.question})`),
          ),
          h(
            'ul',
            {},
            ...all.cleared.map((f) =>
              h(
                'li',
                {},
                h('p', {}, f.plain, ' ', h('span', { class: 'tag check' }, sevIcon('low', 'icon'), SEV.low.word)),
                h('p', {}, h('b', {}, 'The words: '), `"${f.quote}"`),
                h('p', {}, h('b', {}, `Why the AI read (${f.by}) thinks it is fine: `), f.reason),
              ),
            ),
          ),
        )
      : null,
  );
}

export function renderVisibility(r: Report) {
  const n = r.brand.name;
  const byAssistant = new Map<string, AnswerResult[]>();
  for (const res of r.results)
    byAssistant.set(res.answer.assistant, [...(byAssistant.get(res.answer.assistant) ?? []), res]);
  const rivals = new Map<string, number>();
  for (const res of r.results) for (const c of res.competitorsNamed) rivals.set(c, (rivals.get(c) ?? 0) + 1);
  const named = r.results.filter((x) => x.mentioned);
  const first = named.filter((x) => x.rank === 1).length;
  const table = h(
    'table',
    { class: 'vis-table' },
    h('caption', { class: 'visually-hidden' }, 'How each assistant treats the brand'),
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('th', { scope: 'col' }, 'Assistant'),
        h('th', { scope: 'col' }, `Names ${n}`),
        h('th', { scope: 'col' }, 'Cites your site'),
        h('th', { scope: 'col' }, 'Problems'),
      ),
    ),
    h(
      'tbody',
      {},
      ...[...byAssistant.entries()].map(([who, list]) =>
        h(
          'tr',
          {},
          h('th', { scope: 'row' }, who),
          h('td', {}, `${list.filter((x) => x.mentioned).length} of ${list.length}`),
          h('td', {}, `${list.filter((x) => x.citesBrand).length} of ${list.length}`),
          h('td', {}, String(list.reduce((s, x) => s + x.findings.filter((f) => f.severity !== 'low').length, 0))),
        ),
      ),
    ),
  );
  const lines: HTMLElement[] = [
    h(
      'p',
      {},
      !named.length
        ? `No answer names ${n}.`
        : first === named.length
          ? `Named first in every answer that names ${n}.`
          : `Named first in ${first} of the ${named.length} answers that name ${n}.`,
    ),
  ];
  if (rivals.size)
    lines.push(
      h(
        'p',
        {},
        'Rivals named: ',
        [...rivals.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([c, k]) => `${c} (${plural(k, 'answer', 'answers')})`)
          .join(', '),
        '.',
      ),
    );
  else if (r.brand.competitors.length) lines.push(h('p', {}, 'No rivals named.'));
  // Other websites the answers point to. Assistants often repeat what these pages say, so they are worth checking.
  const own = (r.brand.domain ?? '').toLowerCase().replace(/^www\./, '');
  const sites = new Map<string, number>();
  for (const res of r.results) {
    const hosts = new Set(res.citations.map(hostOf).filter((x) => x && !(own && (x === own || x.endsWith(`.${own}`)))));
    for (const x of hosts) sites.set(x, (sites.get(x) ?? 0) + 1);
  }
  if (sites.size)
    lines.push(
      h(
        'p',
        {},
        'Other sites the answers point to: ',
        [...sites.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([x, k]) => `${x} (${plural(k, 'answer', 'answers')})`)
          .join(', '),
        '.',
      ),
      h(
        'p',
        { class: 'hint' },
        'Assistants repeat what these pages say. Read what they say about you, and ask them to correct anything out of date.',
      ),
    );
  const m = methodOf(r);
  // Questions that name the brand always get it named, so those are counted apart from the fair test.
  if (m.named.answers && m.open.answers)
    lines.unshift(
      h(
        'ul',
        { class: 'tiles split' },
        tile(`${m.open.mentioned} of ${m.open.answers}`, `answers that name ${n} when the question did not`),
        tile(String(m.named.answers), `answers to questions that name ${n}`),
      ),
    );
  $('visibility').replaceChildren(table, ...lines);
  // Which company and model read the answers for meaning, and how many quick check flags it set aside.
  const read = readWith.get(r);
  const how = read
    ? `Full check: read for meaning with ${read.provider}, model ${read.model}. It set aside ${plural(read.cleared, 'quick check flag', 'quick check flags')} as fine${read.disputed ? ` and doubted ${plural(read.disputed, 'must-fix problem', 'must-fix problems')}, which ${read.disputed === 1 ? 'stays' : 'stay'} on the list` : ''}, and added ${plural(read.added, 'problem', 'problems')} of its own.`
    : fullyRead.has(r) || state.demo || reading === r
      ? ''
      : 'Quick check only: exact numbers and named products, not read for meaning.';
  $('method').replaceChildren(
    ...[...methodLines(m, n, unbranded(r.brand)), ...(how ? [how] : [])].map((l) => h('li', {}, l)),
  );
}

function fileBase() {
  const n = (report?.brand.name ?? 'brand')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${n || 'brand'}-${new Date().toISOString().slice(0, 10)}`;
}

const OFFLINE =
  'That part of the page has not loaded yet and could not be fetched, so you may be offline. ' +
  'Reconnect and try again: the checks themselves keep working without a connection.';

/** Loads a part of the page on demand. When it cannot be fetched, as when offline, says so plainly instead of failing silently. */
export async function part<T>(get: () => Promise<T>, status: HTMLElement): Promise<T | undefined> {
  try {
    return await get();
  } catch {
    status.textContent = OFFLINE;
    return undefined;
  }
}

export function setupExportsAndFixes() {
  setupSourceFix();
  setupExports();
}

function setupExports() {
  $('export-csv').addEventListener('click', async () => {
    $('kit-status').textContent = '';
    if (!report) return;
    const mod = await part(() => import('../../src/export/report.js'), $('kit-status'));
    if (!mod) return;
    const { toCsv } = mod;
    download(`${fileBase()}.fairanswer.csv`, `﻿${toCsv(report)}`, 'text/csv;charset=utf-8');
  });
  $('export-docx').addEventListener('click', async () => {
    $('kit-status').textContent = '';
    if (!report) return;
    const btn = $<HTMLButtonElement>('export-docx');
    btn.disabled = true;
    try {
      const mods = await part(
        () => Promise.all([import('../../src/export/report.js'), import('docx')]),
        $('kit-status'),
      );
      if (!mods) return;
      const [{ reportDocument }, { Packer }] = mods;
      // A second check of a saved brand carries the comparison with the check before into the report.
      const b = brand();
      const runs = b && !state.demo ? b.runs : [];
      const since =
        runs.length >= 2
          ? { date: runs[runs.length - 2]!.date, changes: compareRuns(runs[runs.length - 2]!, runs[runs.length - 1]!) }
          : undefined;
      download(
        `${fileBase()}.fairanswer.docx`,
        await Packer.toBlob(reportDocument(report, since)),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      );
    } finally {
      btn.disabled = false;
    }
  });
  $('copy-faq').addEventListener('click', async () => {
    if (!report) return;
    const mod = await part(() => import('../../src/export/report.js'), $('faq-status'));
    if (!mod) return;
    const { faqJsonLd } = mod;
    await copyText(
      `<script type="application/ld+json">\n${faqJsonLd(report)}\n</script>`,
      $('faq-status'),
      'Copied. Paste it into the page that holds these questions and answers.',
    );
  });
  $('export-png').addEventListener('click', async () => {
    $('kit-status').textContent = '';
    if (!report) return;
    const mod = await part(() => import('./scorecard.js'), $('kit-status'));
    if (!mod) return;
    const { scorecardPng } = mod;
    const b = brand();
    const runs = b && !state.demo ? b.runs : [];
    const points = trend(runs).map((x) => ({ date: x.date, high: x.high, medium: x.medium }));
    download(`${fileBase()}.scorecard.png`, await scorecardPng(report, points, longDate(today())), 'image/png');
  });
  $('export-kit').addEventListener('click', async () => {
    if (!report) return;
    $('kit-status').textContent = '';
    const mod = await part(() => import('./kit.js'), $('kit-status'));
    if (!mod) return;
    const { kitZip } = mod;
    const questions = [...new Set(state.drafts.map((d) => d.question.trim()).filter(Boolean))];
    const every = (!state.demo && brand()?.every) || 'month';
    download(
      `${fileBase()}.fairanswer-kit.zip`,
      await kitZip(toFacts(state.form), questions, every),
      'application/zip',
    );
    $('kit-status').textContent =
      `Downloaded. Open README.txt in the zip for the three steps. It asks your ${questions.length} questions every ${every}.`;
  });
  $('download-faq').addEventListener('click', async () => {
    if (!report) return;
    const mod = await part(() => import('../../src/export/report.js'), $('faq-status'));
    if (!mod) return;
    const { faqHtml } = mod;
    download(`${fileBase()}.faq.html`, faqHtml(report), 'text/html;charset=utf-8');
    $('faq-status').textContent = 'Downloaded a plain FAQ page with the markup in it.';
  });
}
