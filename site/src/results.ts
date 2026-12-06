// Running the check, the optional full read, the samples and the results step.
import { check } from '../../src/core/engine.js';
import { type Answer, type AnswerResult } from '../../src/core/types.js';
import { DEMOS } from './demo.js';
import { toFacts, toForm } from './facts.js';
import { looksEnglish } from '../../src/core/text.js';
import { fixSource } from './fix-source.js';
import { addRun, toRun } from '../../src/core/history.js';
import { h, $, sevRank, sourceOf, sourceLine, plural, MAX_ANSWER, MIN_ANSWER, tile } from './ui.js';
import {
  state,
  report,
  fullyRead,
  reading,
  aiChoice,
  readWith,
  newDraft,
  brand,
  persist,
  today,
  setReport,
  setReading,
} from './state.js';
import { syncForm, validFacts } from './facts-step.js';
import { renderRoom } from './room-view.js';
import { renderSourceFix, resultCard, renderVisibility } from './results-panels.js';
import { renderHistory, setUpdatedToday } from './brands-view.js';
import { nav } from './nav.js';

// ---------- Results ----------

/** Shows or hides the button that runs the full check again, under the status line on the results. */
export function showRetry(on: boolean) {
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
    const {
      report: next,
      added,
      cleared,
      disputed,
    } = await aiRead(p.id, key, model, before.brand, before, $<HTMLTextAreaElement>('fill-text').value);
    // A newer check replaced this one while the AI was reading.
    if (report !== before) return;
    setReading(null);
    setReport(next);
    fullyRead.add(next);
    readWith.set(next, { provider: p.name, model, cleared, disputed, added });
    renderResults();
    const more =
      added === 1
        ? 'found 1 more problem, marked "AI read"'
        : added
          ? `found ${added} more problems, each marked "AI read"`
          : 'found nothing more';
    const fine = cleared
      ? ` It thinks ${plural(cleared, 'quick check flag is', 'quick check flags are')} fine: see "The AI read thinks this is fine" under the answer.`
      : '';
    const doubt = disputed
      ? ` It doubts ${plural(disputed, 'must-fix problem', 'must-fix problems')}; ${disputed === 1 ? 'it stays' : 'they stay'} on the list, marked "Disputed by the AI read".`
      : '';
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

export function runCheck(keep = false): boolean {
  if (!validFacts()) return false;
  const facts = toFacts(state.form);
  const answers: Answer[] = state.drafts
    .filter((d) => d.text.trim())
    .map((d, i) => ({
      id: d.id,
      assistant: d.assistant.trim() || `Assistant ${String.fromCharCode(65 + (i % 26))}`,
      question: d.question.trim() || 'No question given',
      text: d.text,
    }));
  if (!answers.length) {
    if (state.step !== 3) nav.goTo(3, false);
    $('answers-error').textContent = 'Paste at least one answer, or use your own key to ask for them.';
    $('answers').querySelector<HTMLTextAreaElement>('textarea')?.focus();
    return false;
  }
  // A word or two is not an answer: the checks would find nothing and look like a clean bill.
  const short = answers.findIndex((a) => a.text.trim().length < MIN_ANSWER);
  if (short >= 0) {
    if (state.step !== 3) nav.goTo(3, false);
    const at = state.drafts.findIndex((d) => d.id === answers[short]!.id);
    $('answers-error').textContent =
      `Answer ${at + 1} is only a few words. Paste the assistant's whole reply, so there is something to check.`;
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
  nav.goTo(4);
}

function renderResults() {
  if (!report) return;
  const r = report;
  const t = r.totals;
  const n = r.brand.name;
  const serious = t.bySeverity.high + t.bySeverity.medium;
  const toCheck = t.bySeverity.low
    ? `${serious ? ' and ' : ''}${plural(t.bySeverity.low, 'thing', 'things')} to check`
    : '';
  // With no prices and no products there was nothing to hold the answers to, which is not a clean bill.
  const noFacts = !r.brand.figures.length && !r.brand.products.length;
  // The quick check reads exact wording only, so with nothing flagged it never reads as a clean bill. The samples are
  // made-up answers written for the rules, so they are not called a quick check.
  const quick = !fullyRead.has(r);
  $('s4-h').textContent =
    serious || toCheck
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
      ? `Your facts have no prices, plans or products, so most mistakes cannot be found. Add them ` +
        `in step 2, or paste your pricing page there, then check again.`
      : `${t.answers === 1 ? `The answer ${clean ? 'has' : 'has something'} ${clean ? 'nothing to fix' : 'to fix'}` : `${clean ? clean : 'None'} of the ${t.answers} answers ${clean === 1 ? 'has' : 'have'} nothing to fix`}.${demo ? ' These sample answers were written for this demo.' : t.answers < 5 ? ' With this few, ask each question two or three times before trusting the counts.' : ''}`,
    english
      ? ''
      : 'Some answers do not look like English. FairAnswer reads English only, so it may miss mistakes in them.',
  ]
    .filter(Boolean)
    .join(' ');
  $('tiles').replaceChildren(
    tile(`${t.mentionedIn} of ${t.answers}`, `answers name ${n}`),
    r.brand.domain
      ? tile(`${t.citedIn} of ${t.answers}`, 'cite your website')
      : tile('Not set', 'add your website in step 2 to count citations'),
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
  if ($<HTMLTextAreaElement>('fill-text').value.trim())
    fixesNow.forEach((f, i) => {
      for (const id of f.findings) {
        sourceOf.set(id, i);
        sourceLine.set(id, !!f.line);
      }
    });
  $('result-answers').replaceChildren(...ordered.map(resultCard));
  renderVisibility(r);
  $('faq').replaceChildren(
    ...(r.faq.length
      ? r.faq.map((e) => h('li', {}, h('h3', {}, e.question), h('p', {}, e.answer)))
      : [
          h(
            'li',
            { class: 'empty' },
            h(
              'p',
              {},
              r.totals.bySeverity.high + r.totals.bySeverity.medium + r.totals.bySeverity.low
                ? 'The download and copy buttons are off because none of the problems found can be written as a FAQ answer from your facts yet. Add the matching facts in step 2, then check again.'
                : 'Nothing to fix, so nothing to add yet.',
            ),
          ),
        ]),
  );
  $<HTMLButtonElement>('copy-faq').disabled = !r.faq.length;
  $<HTMLButtonElement>('download-faq').disabled = !r.faq.length;
  renderSourceFix(r, fixesNow);
  renderRoom(r);
}

// Other steps call these through nav, so they never import this module back.
nav.runAiRead = runAiRead;
nav.loadDemo = loadDemo;
