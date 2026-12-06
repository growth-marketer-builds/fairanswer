// Saved brands and their checks over time.
import { longDate, sensibleDate } from '../../src/core/dates.js';
import { emptyForm, type FactForm } from './facts.js';
import {
  addRun,
  CHANGE_LABELS,
  compareRuns,
  nextDue,
  questionKey,
  reminderIcs,
  savedQuestions,
  trend,
  type SavedRun,
} from '../../src/core/history.js';
import { h, $, plural, download } from './ui.js';
import { Brand, state, newDraft, brand, persist, today, setReport } from './state.js';
import { nav } from './nav.js';

// ---------- Brands and their checks over time ----------

function switchBrand(id: string) {
  const b = state.brands.find((x) => x.id === id);
  state.demo = '';
  state.current = b ? b.id : '';
  state.form = b ? b.form : emptyForm();
  state.drafts = b ? b.drafts : [];
  setReport(null);
  state.reached = b ? 3 : 2;
  nav.syncForm();
  persist();
}

/** This check starts with every question asked before, answers empty, ready to ask again. */
function startCheck(id: string) {
  switchBrand(id);
  const b = brand()!;
  const asked = savedQuestions(b.runs);
  const keys = new Set(asked.map((q) => questionKey(q.question)));
  // Questions added since the last check, not yet answered, are kept too.
  const extra = b.drafts
    .filter((d) => d.question.trim() && !keys.has(questionKey(d.question)))
    .map((d) => d.question.trim());
  state.drafts = [...asked.map((q) => newDraft(q.question)), ...[...new Set(extra)].map((q) => newDraft(q))];
  persist();
  nav.goTo(3);
}

export const lastRun = (b: Brand) => b.runs[b.runs.length - 1];

function dueLine(b: Brand) {
  const last = lastRun(b);
  if (!last) return 'Not checked yet.';
  const due = nextDue(last.date, b.every);
  return `Last checked ${longDate(last.date)}. ${due <= today() ? 'Next check is due now.' : `Next check due ${longDate(due)}.`}`;
}

export function renderMyBrands() {
  const mine = state.brands.filter((b) => b.form.name.trim());
  $('my-brands').hidden = !mine.length;
  $('start-own').textContent = mine.length ? 'Check a new brand' : 'Check your brand';
  $('brand-list').replaceChildren(
    ...mine.map((b) => {
      const n = b.form.name.trim();
      const runs = lastRun(b);
      return h(
        'li',
        { class: 'brand-item' },
        h(
          'div',
          { class: 'brand-text' },
          h('strong', {}, n),
          h(
            'span',
            { class: 'hint' },
            `${dueLine(b)} ${plural(savedQuestions(b.runs).length, 'saved question', 'saved questions')}.`,
          ),
        ),
        h(
          'div',
          { class: 'brand-actions' },
          runs
            ? h(
                'button',
                { type: 'button', class: 'button primary small', onclick: () => startCheck(b.id) },
                'Start this check',
                h('span', { class: 'visually-hidden' }, ` for ${n}`),
              )
            : h(
                'button',
                {
                  type: 'button',
                  class: 'button primary small',
                  onclick: () => {
                    switchBrand(b.id);
                    nav.goTo(3);
                  },
                },
                'Carry on',
                h('span', { class: 'visually-hidden' }, ` with ${n}`),
              ),
          h(
            'button',
            {
              type: 'button',
              class: 'button ghost small',
              onclick: () => {
                switchBrand(b.id);
                nav.goTo(2);
              },
            },
            'Edit facts',
            h('span', { class: 'visually-hidden' }, ` for ${n}`),
          ),
        ),
      );
    }),
  );
}

export function renderBrandBar() {
  const mine = state.brands.filter((b) => b.form.name.trim());
  $('brand-pick-field').hidden = !mine.length;
  const pick = $<HTMLSelectElement>('brand-pick');
  pick.replaceChildren(
    ...mine.map((b) =>
      h('option', { value: b.id, selected: b.id === state.current && !state.demo }, b.form.name.trim()),
    ),
    h('option', { value: '', selected: !brand() || !!state.demo }, 'A new brand'),
  );
  const del = $<HTMLButtonElement>('brand-delete');
  del.hidden = !brand() || !!state.demo;
  del.textContent = 'Delete this brand';
  delete del.dataset.armed;
  $('brand-save').hidden = !brand() || !!state.demo;
}

function brandFile(b: Brand) {
  return JSON.stringify(
    {
      fairanswer: 1,
      saved: today(),
      brand: { form: b.form, questions: savedQuestions(b.runs), drafts: b.drafts, runs: b.runs, every: b.every },
    },
    null,
    2,
  );
}

function saveBrandFile(status: HTMLElement) {
  const b = brand();
  if (!b) return;
  const name =
    b.form.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'brand';
  download(`${name}.fairanswer.json`, brandFile(b), 'application/json');
  status.textContent = `Saved ${b.form.name.trim()} with ${plural(b.runs.length, 'check', 'checks')}. Open this file on another computer to carry on there.`;
}

/** A brand file from this or another computer. Checks from both are kept; the file wins on the same day. */
async function openBrandFile(file: File, status: HTMLElement) {
  try {
    const data = JSON.parse(await file.text()) as Record<string, unknown> & { brand?: Partial<Brand> };
    const got = data.brand;
    // Files saved before the rename carry the earlier name as their marker.
    if (
      (data.fairanswer ?? data.answerproof) !== 1 ||
      !got?.form ||
      typeof got.form.name !== 'string' ||
      !got.form.name.trim()
    )
      throw new Error('shape');
    const form: FactForm = { ...emptyForm(), ...got.form };
    const runs = (Array.isArray(got.runs) ? got.runs : []).filter(
      (r): r is SavedRun =>
        typeof r?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Array.isArray(r.answers),
    );
    const badDate = runs.find((r) => !sensibleDate(r.date));
    if (badDate) {
      status.textContent = `That file has a check dated ${badDate.date}, which cannot be right. Dates must be real days from 2000 to next year, so nothing was opened.`;
      return;
    }
    const drafts = (Array.isArray(got.drafts) ? got.drafts : [])
      .filter((d) => typeof d?.question === 'string')
      .map((d) => newDraft(d.question, String(d.assistant ?? ''), String(d.text ?? '')));
    const same = state.brands.find((b) => b.form.name.trim().toLowerCase() === form.name.trim().toLowerCase());
    if (same) {
      same.form = form;
      same.runs = runs.reduce(addRun, same.runs);
      if (drafts.length) same.drafts = drafts;
      if (got.every === 'week' || got.every === 'month') same.every = got.every;
      switchBrand(same.id);
    } else {
      const b: Brand = {
        id: `b${Date.now().toString(36)}`,
        form,
        drafts,
        runs: [...runs].sort((x, y) => x.date.localeCompare(y.date)),
        every: got.every === 'week' ? 'week' : 'month',
      };
      state.brands.push(b);
      switchBrand(b.id);
    }
    renderMyBrands();
    renderBrandBar();
    status.textContent = `Opened ${form.name.trim()} with ${plural(brand()!.runs.length, 'check', 'checks')}.`;
  } catch {
    status.textContent = 'That file is not a FairAnswer brand file. Save one from FairAnswer first.';
  }
}

export function setupBrands() {
  const fileIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'brand-file' });
  document.body.append(fileIn);
  let fileStatus = $('brand-status');
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    fileIn.value = '';
    if (f) await openBrandFile(f, fileStatus);
  });
  const openFile = (status: HTMLElement) => {
    fileStatus = status;
    fileIn.click();
  };
  $('open-brand').addEventListener('click', () => openFile($('mine-status')));
  $('brand-open').addEventListener('click', () => openFile($('brand-status')));
  $('brand-save').addEventListener('click', () => saveBrandFile($('brand-status')));
  $('history-save').addEventListener('click', () => saveBrandFile($('history-status')));
  $<HTMLSelectElement>('brand-pick').addEventListener('change', (e) => {
    const id = (e.target as HTMLSelectElement).value;
    switchBrand(id);
    renderBrandBar();
    $('brand-status').textContent = id
      ? `Showing the facts for ${brand()!.form.name.trim()}.`
      : 'Started a new brand. Enter its name below.';
  });
  // Deleting needs a second press, so a slip never loses a brand's history.
  const del = $<HTMLButtonElement>('brand-delete');
  del.addEventListener('click', () => {
    const b = brand();
    if (!b) return;
    if (del.dataset.armed !== 'true') {
      del.dataset.armed = 'true';
      del.textContent = `Press again to delete ${b.form.name.trim()} and its ${plural(b.runs.length, 'check', 'checks')}`;
      return;
    }
    const n = b.form.name.trim();
    state.brands = state.brands.filter((x) => x.id !== b.id);
    switchBrand('');
    renderBrandBar();
    $('brand-status').textContent = `Deleted ${n} from this browser.`;
    $('f-name').focus();
  });
  del.addEventListener('blur', () => {
    if (del.dataset.armed === 'true') renderBrandBar();
  });
  $<HTMLSelectElement>('history-every').addEventListener('change', (e) => {
    const b = brand();
    if (!b) return;
    b.every = (e.target as HTMLSelectElement).value === 'week' ? 'week' : 'month';
    persist();
    renderHistory();
  });
  $('history-ics').addEventListener('click', () => {
    const b = brand();
    const last = b && lastRun(b);
    if (!b || !last) return;
    const n = b.form.name.trim();
    const url = location.href.split('#')[0]!.split('?')[0]!;
    download(
      `${n.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'brand'}-check-reminder.ics`,
      reminderIcs(n, nextDue(last.date, b.every), b.every, url),
      'text/calendar;charset=utf-8',
    );
    $('history-status').textContent = `Downloaded a reminder for every ${b.every}. Open it to add it to your calendar.`;
  });
}

export let updatedToday = false;
export const setUpdatedToday = (on: boolean) => {
  updatedToday = on;
};

export function renderHistory() {
  const b = brand();
  const box = $('history');
  const runs = b?.runs ?? [];
  const cur = runs[runs.length - 1];
  box.hidden = !b || !!state.demo || !cur;
  if (box.hidden || !b || !cur) return;
  const n = b.form.name.trim();
  const prev = runs[runs.length - 2];
  $<HTMLSelectElement>('history-every').value = b.every;
  $('history-due').textContent = `Next check due ${longDate(nextDue(cur.date, b.every))}.`;
  if (!prev) {
    $('history-h').textContent = updatedToday
      ? `Updated today's check for ${n}, saved in this browser`
      : `Saved in this browser as the first check for ${n}`;
    $('history-body').replaceChildren(
      h(
        'p',
        {},
        `Next time, open FairAnswer and press Start this check next to ${n}. ${savedQuestions(runs).length === 1 ? 'The same question comes' : `The same ${savedQuestions(runs).length} questions come`} back ready to ask again, you can add new ones, and this page shows what got fixed since ${longDate(cur.date)}.`,
      ),
    );
    return;
  }
  const changes = compareRuns(prev, cur);
  const count = (c: string) => changes.filter((x) => x.change === c).length;
  $('history-h').textContent = `Since the last check on ${longDate(prev.date)}`;
  const counts = [
    [count('fixed'), 'fixed'],
    [count('better'), 'better'],
    [count('same'), 'still wrong'],
    [count('worse') + count('new-problem'), 'new or worse'],
    [count('new-question'), 'new questions'],
  ].filter(([k]) => k) as [number, string][];
  const tr = trend(runs).slice(-6);
  $('history-body').replaceChildren(
    h(
      'p',
      { class: 'history-sum' },
      counts.length ? counts.map(([k, l]) => `${k} ${l}`).join(', ') + '.' : 'Nothing changed.',
    ),
    h(
      'ol',
      { class: 'changes' },
      ...changes.map((c) =>
        h(
          'li',
          { class: `change ${c.change}` },
          h('span', { class: `tag change-tag ${c.change}` }, CHANGE_LABELS[c.change]),
          h('span', { class: 'change-q' }, c.question),
          h(
            'span',
            { class: 'hint change-count' },
            `${c.before === null ? plural(c.after, 'problem', 'problems') : `${plural(c.before, 'problem', 'problems')} before, ${c.after} now`}${c.answers > 1 ? `, across ${c.answers} answers` : ''}`,
          ),
          c.added.length ? h('ul', { class: 'change-list' }, ...c.added.map((x) => h('li', {}, `New: ${x}`))) : null,
          c.gone.length && c.change !== 'new-question'
            ? h('ul', { class: 'change-list' }, ...c.gone.map((x) => h('li', {}, `Gone: ${x}`)))
            : null,
          c.fewer.length
            ? h(
                'ul',
                { class: 'change-list' },
                ...c.fewer.map((x) =>
                  h('li', {}, `Still in ${x.now} of ${plural(c.answers, 'answer', 'answers')}: ${x.problem}`),
                ),
              )
            : null,
          c.more.length
            ? h(
                'ul',
                { class: 'change-list' },
                ...c.more.map((x) =>
                  h('li', {}, `Now in ${x.now} of ${plural(c.answers, 'answer', 'answers')}: ${x.problem}`),
                ),
              )
            : null,
        ),
      ),
    ),
    h(
      'table',
      { class: 'vis-table trend' },
      h('caption', {}, `Problems found in each check of ${n}`),
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', { scope: 'col' }, 'Check'),
          h('th', { scope: 'col' }, 'Answers'),
          h('th', { scope: 'col' }, 'Must fix'),
          h('th', { scope: 'col' }, 'Should fix'),
        ),
      ),
      h(
        'tbody',
        {},
        ...tr.map((t) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row' }, longDate(t.date)),
            h('td', {}, String(t.answers)),
            h('td', {}, String(t.high)),
            h('td', {}, String(t.medium)),
          ),
        ),
      ),
    ),
  );
}
