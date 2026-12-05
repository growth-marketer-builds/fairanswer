// The demo page: moving between the four steps, running the check, the results, and the start-up. Each step and
// panel has its own module beside this one.

import { check } from '../../src/core/engine.js';
import { CATEGORY_LABELS, DISCLAIMER, type Answer, type AnswerResult } from '../../src/core/types.js';
import { DEMOS } from './demo.js';
import { emptyForm, toFacts, toForm } from './facts.js';
import { looksEnglish } from '../../src/core/text.js';
import { fixSource } from './fix-source.js';
import { addRun, toRun } from '../../src/core/history.js';
import { h, $, icon, CHEVRON, CATEGORY_ICON, sevRank, sourceOf, sourceLine, plural, MAX_ANSWER, MIN_ANSWER, store, save, download } from './ui.js';
import { STEPS, state, report, fullyRead, reading, aiChoice, readWith, fullChosen, newDraft, brand, persist, today, setReport, setReading, HOME_TITLE } from './state.js';
import { cls, span, summary } from './marks.js';
import { fitShow, setupShow } from './showcase.js';
import { syncForm, factsShown, showFacts, validFacts, setupFacts } from './facts-step.js';
import { renderDrafts, setupAnswers } from './answers-step.js';
import { renderRoom } from './room-view.js';
import { renderSourceFix, resultCard, renderVisibility, setupExportsAndFixes } from './results-panels.js';
import { renderMyBrands, renderBrandBar, setupBrands, updatedToday, renderHistory, setUpdatedToday } from './brands-view.js';
// ---------- Steps ----------

function canReach(n: number) {
  if (n <= 2) return true;
  if (!state.form.name.trim()) return false;
  if (n === 3) return true;
  return n <= state.reached;
}

export function goTo(step: number, focus = true, keep = false, push = true) {
  if (step === 3 && !validFacts()) return;
  if (step === 4 && !runCheck(keep)) return;
  if (step === 3) renderDrafts();
  // The browser's own Back button moves between steps instead of leaving the page.
  if (push && history.state?.step !== step) history.pushState({ step }, '');
  state.step = step;
  state.reached = Math.max(state.reached, step);
  persist();
  if (step === 1) renderMyBrands();
  if (step === 2) {
    renderBrandBar();
    // Open for a new brand, where it saves the most typing. A new brand sees the paste box first, and the
    // six questions only once it pastes a page or chooses to type them in.
    const fresh = !state.form.name.trim() && !state.form.figures.some((f) => f.label.trim()) && !state.demo;
    $<HTMLDetailsElement>('fill').open = !state.form.figures.some((f) => f.label.trim()) && !state.demo;
    showFacts(!fresh || factsShown);
  }
  document.querySelectorAll<HTMLElement>('section.step').forEach((s) => (s.hidden = Number(s.dataset.step) !== step));
  if (step === 1) fitShow();
  // A screen reader reads the page title on each change, so it names the step the visitor is on.
  document.title = step === 1 ? HOME_TITLE : `${STEPS[step - 1]![1]}, step ${step} of 4: FairAnswer`;
  renderStepper();
  if (focus) {
    window.scrollTo({ top: 0 });
    $(`s${step}-h`).focus();
  }
}

export function renderStepper() {
  // A first-time visitor sees the pitch, not an app halfway through. The steps appear once they start.
  document.querySelector<HTMLElement>('.steps')!.hidden = state.step === 1 && state.reached <= 1;
  $('stepper').replaceChildren(
    ...STEPS.map(([short, long], i) => {
      const n = i + 1;
      const current = n === state.step;
      return h(
        'li',
        { class: n <= state.reached && !current ? 'done' : '' },
        h(
          'button',
          { type: 'button', 'aria-current': current ? 'step' : false, disabled: !canReach(n), onclick: () => goTo(n) },
          h('span', { class: 'num', 'aria-hidden': 'true' }, String(n)),
          h('span', { class: 'visually-hidden' }, `Step ${n}: `),
          h('span', { class: 'label-long' }, current ? long : short),
        ),
      );
    }),
  );
}

// ---------- Results ----------

/** Shows or hides the button that runs the full check again, under the status line on the results. */
function showRetry(on: boolean) {
  $('ai-retry-row').hidden = !on;
}

/** The optional AI read: the answers read for meaning with the person's own key, after the checks. */
export async function runAiRead() {
  const status = $('ai-status');
  showRetry(false);
  $('ai-retry').textContent = 'Run the full check again';
  const { p, key, model } = aiChoice();
  if (!key) {
    status.textContent = `The full check needs your own ${p.name} key. Add it under Full check in step 3, then check again.`;
    showRetry(true);
    return;
  }
  const before = report;
  if (!before) return;
  status.textContent = `The full check is reading the answers for meaning with ${p.name}. This takes up to a minute.`;
  setReading(before);
  renderResults();
  try {
    const { aiRead } = await import('../../src/ai-read.js');
    const { report: next, added, cleared, disputed } = await aiRead(p.id, key, model, before.brand, before, $<HTMLTextAreaElement>('fill-text').value);
    // A newer check replaced this one while the AI was reading.
    if (report !== before) return;
    setReading(null);
    setReport(next);
    fullyRead.add(next);
    readWith.set(next, { provider: p.name, model, cleared, disputed, added });
    renderResults();
    const more = added === 1 ? 'found 1 more problem, marked "AI read"' : added ? `found ${added} more problems, each marked "AI read"` : 'found nothing more';
    const fine = cleared ? ` It thinks ${plural(cleared, 'quick check flag is', 'quick check flags are')} fine: see "The AI read thinks this is fine" under the answer.` : '';
    const doubt = disputed ? ` It doubts ${plural(disputed, 'must-fix problem', 'must-fix problems')}; ${disputed === 1 ? 'it stays' : 'they stay'} on the list, marked "Disputed by the AI read".` : '';
    status.textContent = `The full check ${more}.${fine}${doubt} Check what it says against your page.`;
  } catch (err) {
    if (reading === before) {
      setReading(null);
      renderResults();
    }
    const m = (err as Error).message;
    status.textContent = /\bCORS\b|from (?:a|the) browser|browser access/i.test(m)
      ? `The full check did not run: your ${p.name} account does not allow use from a web page. An admin can allow it, or use a personal key.`
      : /\b404\b|not[_\s-]?found|does not exist|unknown model/i.test(m)
        ? `The full check did not run: ${p.name} did not recognise the model name "${model}".`
        : /\b(?:401|403)\b|api[\s_-]?key|unauthori[sz]ed|authentication|invalid.{0,20}key/i.test(m)
          ? `The full check did not run: your ${p.name} key was not accepted. Check that you copied the whole key.`
          : /\b429\b|rate.?limit|quota|credit|billing|insufficient/i.test(m)
            ? `The full check did not run: your ${p.name} account is out of credit or over its limit.`
            : /timed?\s?out|timeout|aborted/i.test(m)
              ? `The full check did not run: ${p.name} took too long to reply. The quick check above still stands. Try again in a minute.`
              : /Failed to fetch|NetworkError|network|connection/i.test(m)
                ? 'The full check did not run: the connection failed. Check your internet and try again.'
                : /\b5\d\d\b|overloaded|server error|unavailable/i.test(m)
                  ? `The full check did not run: ${p.name} had a problem on its side. The quick check above still stands. Try again in a few minutes.`
                  : /could not be read|cut off|declined/i.test(m)
                    ? `The full check did not run: ${m}`
                    : `The full check did not run: ${p.name} returned an error. The quick check above still stands. Try again in a few minutes.`;
    showRetry(true);
  }
}

function runCheck(keep = false): boolean {
  if (!validFacts()) return false;
  const facts = toFacts(state.form);
  const answers: Answer[] = state.drafts
    .filter((d) => d.text.trim())
    .map((d, i) => ({ id: d.id, assistant: d.assistant.trim() || `Assistant ${String.fromCharCode(65 + (i % 26))}`, question: d.question.trim() || 'No question given', text: d.text }));
  if (!answers.length) {
    if (state.step !== 3) goTo(3, false);
    $('answers-error').textContent = 'Paste at least one answer, or use your own key to ask for them.';
    $('answers').querySelector<HTMLTextAreaElement>('textarea')?.focus();
    return false;
  }
  // A word or two is not an answer: the checks would find nothing and look like a clean bill.
  const short = answers.findIndex((a) => a.text.trim().length < MIN_ANSWER);
  if (short >= 0) {
    if (state.step !== 3) goTo(3, false);
    const at = state.drafts.findIndex((d) => d.id === answers[short]!.id);
    $('answers-error').textContent = `Answer ${at + 1} is only a few words. Paste the assistant's whole reply, so there is something to check.`;
    document.getElementById(`t-${answers[short]!.id}`)?.focus();
    return false;
  }
  for (const a of answers) a.text = a.text.slice(0, MAX_ANSWER);
  $('answers-error').textContent = '';
  const made = check(facts, answers);
  setReport(made);
  // Every check of a real brand is kept, one per day, so the next one can be compared with it.
  const b = brand();
  if (keep && b && !state.demo) {
    // A second check on the same day replaces that day's check, and the heading says so.
    setUpdatedToday(b.runs.some((x) => x.date === today()));
    b.runs = addRun(b.runs, toRun(made, today()));
    persist();
  }
  renderResults();
  renderHistory();
  return true;
}

export function loadDemo(id: string) {
  const d = DEMOS.find((x) => x.id === id);
  if (!d) return;
  state.demo = id;
  state.current = '';
  state.form = toForm(d.facts);
  state.drafts = d.answers.map((a) => newDraft(a.question, a.assistant, a.text));
  // The sample's own page, so Fix the source can point at its lines.
  $<HTMLTextAreaElement>('fill-text').value = d.page ?? '';
  persist();
  syncForm();
  state.reached = 4;
  goTo(4);
}

export function tile(value: string, label: string, extra = '') {
  return h('li', { class: `tile ${extra}` }, h('b', {}, value), h('span', {}, label));
}

function renderResults() {
  if (!report) return;
  const r = report;
  const t = r.totals;
  const n = r.brand.name;
  const serious = t.bySeverity.high + t.bySeverity.medium;
  const toCheck = t.bySeverity.low ? `${serious ? ' and ' : ''}${plural(t.bySeverity.low, 'thing', 'things')} to check` : '';
  // With no prices and no products there was nothing to hold the answers to, which is not a clean bill.
  const noFacts = !r.brand.figures.length && !r.brand.products.length;
  // The quick check reads exact wording only, so with nothing flagged it never reads as a clean bill. The samples are
  // made-up answers written for the rules, so they are not called a quick check.
  const quick = !fullyRead.has(r);
  $('s4-h').textContent = serious || toCheck
    ? `${serious ? plural(serious, 'problem', 'problems') : ''}${toCheck} in what assistants say about ${n}`
    : noFacts
      ? `No facts to check the answers against for ${n}`
      : quick
        ? reading === r
          ? 'Nothing flagged by the quick check yet. The full check is reading the answers for meaning.'
          : 'Nothing flagged by the quick check. It reads exact wording; turn on the full check to read for meaning.'
        : `Nothing flagged in what assistants say about ${n}`;
  const demo = DEMOS.find((d) => d.facts.name === n && state.demo === d.id);
  const clean = r.results.filter((x) => !x.findings.some((f) => f.severity !== 'low')).length;
  const english = r.results.every((x) => looksEnglish(x.answer.text));
  $('result-sub').textContent = [
    noFacts
      ? `Your facts have no prices, plans or products, so most mistakes cannot be found. Add them in step 2, or paste your pricing page there, then check again.`
      : `${t.answers === 1 ? `The answer ${clean ? 'has' : 'has something'} ${clean ? 'nothing to fix' : 'to fix'}` : `${clean ? clean : 'None'} of the ${t.answers} answers ${clean === 1 ? 'has' : 'have'} nothing to fix`}.${demo ? ' These sample answers were written for this demo.' : t.answers < 5 ? ' With this few, ask each question two or three times before trusting the counts.' : ''}`,
    english ? '' : 'Some answers do not look like English. FairAnswer reads English only, so it may miss mistakes in them.',
  ].filter(Boolean).join(' ');
  $('tiles').replaceChildren(
    tile(`${t.mentionedIn} of ${t.answers}`, `answers name ${n}`),
    r.brand.domain ? tile(`${t.citedIn} of ${t.answers}`, 'cite your website') : tile('Not set', 'add your website in step 2 to count citations'),
    tile(String(t.bySeverity.high), 'must fix', 'must'),
    tile(String(t.bySeverity.medium), 'should fix', 'should'),
    tile(String(t.bySeverity.low), 'to check', 'check'),
  );

  const weight = (res: AnswerResult) => res.findings.reduce((s, f) => s + 10 ** sevRank(f.severity), 0);
  const ordered = [...r.results].sort((a, b) => weight(b) - weight(a));
  // Each finding with a line on the pasted page behind it links straight to that line's fix.
  const fixesNow = fixSource($<HTMLTextAreaElement>('fill-text').value, r.brand, r);
  sourceOf.clear();
  // A fact the page never states links to the line to add, so every finding Fix the source covers has a way there.
  sourceLine.clear();
  if ($<HTMLTextAreaElement>('fill-text').value.trim()) fixesNow.forEach((f, i) => { for (const id of f.findings) { sourceOf.set(id, i); sourceLine.set(id, !!f.line); } });
  $('result-answers').replaceChildren(...ordered.map(resultCard));
  renderVisibility(r);
  $('faq').replaceChildren(
    ...(r.faq.length
      ? r.faq.map((e) => h('li', {}, h('h3', {}, e.question), h('p', {}, e.answer)))
      : [h('li', { class: 'empty' }, h('p', {}, 'Nothing to fix, so nothing to add yet.'))]),
  );
  $<HTMLButtonElement>('copy-faq').disabled = !r.faq.length;
  $<HTMLButtonElement>('download-faq').disabled = !r.faq.length;
  renderSourceFix(r, fixesNow);
  renderRoom(r);
}

// ---------- Start ----------

function setupStatic() {
  $('disclaimer').textContent = DISCLAIMER;
  setupShow();
  $('start-own').addEventListener('click', () => {
    // After looking at a sample, starting your own brand begins with an empty form, not the sample's facts.
    if (state.demo) {
      state.form = emptyForm();
      state.drafts = [];
      syncForm();
    }
    state.demo = '';
    persist();
    state.reached = Math.max(state.reached, 2);
    goTo(2);
  });
  // "See a sample result" opens the top sample on its results; without scripts it still jumps to the list.
  $('see-sample').addEventListener('click', (e) => {
    e.preventDefault();
    loadDemo(DEMOS[0]!.id);
  });
  $('examples').replaceChildren(
    ...DEMOS.map((d) =>
      h(
        'li',
        {},
        h(
          'button',
          { type: 'button', class: 'example', 'data-id': d.id, onclick: () => loadDemo(d.id) },
          icon(CATEGORY_ICON[d.facts.category]),
          h('span', { class: 'example-text' }, h('strong', {}, d.facts.name), h('span', {}, `Made-up ${CATEGORY_LABELS[d.facts.category].toLowerCase()}`)),
          icon(CHEVRON, 'icon chevron'),
        ),
      ),
    ),
  );
  document.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.go))));
  $('to-3').addEventListener('click', () => goTo(3));
  $('to-4').addEventListener('click', () => {
    state.demo = state.demo && state.drafts.length ? state.demo : '';
    showRetry(false);
    goTo(4, true, true);
    // Without the full check, say once what the quick check cannot see, so a clean result is not read as a pass.
    $('ai-status').textContent = state.demo || fullChosen()
      ? ''
      : 'This was the quick check: it reads exact numbers and named products, so an assistant can say the same wrong thing in other words and pass. Choose Full check in step 3 and add your own AI key to read for meaning.';
    if (fullChosen() && state.step === 4 && report) void runAiRead();
  });

  const comfort = $('comfort');
  const setComfort = (on: boolean) => {
    document.documentElement.classList.toggle('easy-read', on);
    fitShow();
    comfort.setAttribute('aria-pressed', String(on));
    save('comfort', on);
  };
  setComfort(store('comfort', false));
  comfort.addEventListener('click', () => setComfort(comfort.getAttribute('aria-pressed') !== 'true'));
  // Reading settings: a dark background, an easy-reading font and calm colours, each remembered on this device.
  for (const [id, cls, key] of [['theme', 'dark', 'dark'], ['dys-font', 'dys-font', 'dysFont'], ['calm', 'calm', 'calm']] as const) {
    const box = $<HTMLInputElement>(id);
    const set = (on: boolean) => {
      document.documentElement.classList.toggle(cls, on);
      box.checked = on;
      save(key, on);
      fitShow();
    };
    // Dark follows the device's setting until the visitor picks one here.
    set(store(key, key === 'dark' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches));
    box.addEventListener('change', () => set(box.checked));
  }
  // The panel closes with Escape or a click elsewhere, and focus goes back to its button.
  const reading = $<HTMLDetailsElement>('reading');
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && reading.open) {
      reading.open = false;
      reading.querySelector('summary')!.focus();
    }
  });
  document.addEventListener('click', (e) => {
    if (reading.open && !reading.contains(e.target as Node)) reading.open = false;
  });
}

setupStatic();
setupFacts();
setupAnswers();
setupExportsAndFixes();
syncForm();
setupBrands();
// Back where they were after a reload. Results are worked out again from the saved answers, without saving a new check.
// A sample opened to look around is not where anyone expects to land on the next visit: that starts on the front page.
goTo(!state.demo && canReach(state.step) ? state.step : 1, false, false, false);
// A result brought back after a reload is worked out again by the quick check only: the key was never kept, so the
// full check has to be run again to read for meaning.
if (state.step === 4 && report && !state.demo) {
  $('ai-status').textContent = 'Quick check only. Run the full check to read for meaning.';
  $('ai-retry').textContent = 'Run the full check';
  showRetry(true);
}
// Rebuild the steps behind this one, so Back still walks through them after a reload.
history.replaceState({ step: 1 }, '');
for (let s = 2; s <= state.step; s++) history.pushState({ step: s }, '');
// The logo goes to the start of this page instead of reloading back into the same step.
document.querySelector<HTMLAnchorElement>('.topbar .brand')!.addEventListener('click', (e) => {
  e.preventDefault();
  goTo(1);
});
$('new-check').addEventListener('click', () => goTo(1));
window.addEventListener('popstate', (e) => {
  const step = Number((e.state as { step?: number } | null)?.step) || 1;
  goTo(canReach(step) ? step : 1, true, false, false);
});
