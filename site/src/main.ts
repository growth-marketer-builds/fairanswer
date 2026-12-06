// The demo page's start-up: wiring the buttons and bringing back saved work. Each step and panel has its own
// module beside this one (steps, results, facts-step, answers-step, room-view, results-panels, brands-view and
// more), and none of them imports from this file.

import { CATEGORY_LABELS, DISCLAIMER } from '../../src/core/types.js';
import { DEMOS } from './demo.js';
import { emptyForm } from './facts.js';
import { h, $, icon, CHEVRON, CATEGORY_ICON, store, save, clearAllData } from './ui.js';
import { state, report, fullChosen, persist } from './state.js';
import { fitShow, setupShow } from './showcase.js';
import { syncForm, setupFacts } from './facts-step.js';
import { setupAnswers } from './answers-step.js';
import { setupExportsAndFixes } from './results-panels.js';
import { setupBrands } from './brands-view.js';
import { canReach, goTo } from './steps.js';
import { showRetry, runAiRead, loadDemo } from './results.js';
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
          h(
            'span',
            { class: 'example-text' },
            h('strong', {}, d.facts.name),
            h('span', {}, `Example ${CATEGORY_LABELS[d.facts.category].toLowerCase()}`),
          ),
          icon(CHEVRON, 'icon chevron'),
        ),
      ),
    ),
  );
  document
    .querySelectorAll<HTMLButtonElement>('[data-go]')
    .forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.go))));
  $('to-3').addEventListener('click', () => goTo(3));
  $('to-4').addEventListener('click', () => {
    state.demo = state.demo && state.drafts.length ? state.demo : '';
    showRetry(false);
    goTo(4, true, true);
    // Without the full check, say once what the quick check cannot see, so a clean result is not read as a pass.
    $('ai-status').textContent =
      state.demo || fullChosen()
        ? ''
        : 'This was the quick check: it reads exact numbers and named products, so an assistant can ' +
          'say the same wrong thing in other words and pass. Choose Full check in step 3 and add your ' +
          'own AI key to read for meaning.';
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
  for (const [id, cls, key] of [
    ['theme', 'dark', 'dark'],
    ['dys-font', 'dys-font', 'dysFont'],
    ['calm', 'calm', 'calm'],
  ] as const) {
    const box = $<HTMLInputElement>(id);
    const set = (on: boolean) => {
      document.documentElement.classList.toggle(cls, on);
      box.checked = on;
      save(key, on);
      fitShow();
    };
    // Dark follows the device's setting until the visitor picks one here.
    set(
      store(
        key,
        key === 'dark' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches,
      ),
    );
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

// One click only asks: clearing deletes every saved brand and past check, and cannot be undone.
$('clear-data').addEventListener('click', () => {
  $('clear-data').hidden = true;
  $('clear-confirm').hidden = false;
  $('clear-no').focus();
});
$('clear-no').addEventListener('click', () => {
  $('clear-confirm').hidden = true;
  $('clear-data').hidden = false;
  $('clear-data').focus();
});
$('clear-yes').addEventListener('click', () => {
  try {
    clearAllData();
    $('clear-status').textContent = 'Cleared. Starting again.';
    setTimeout(() => location.reload(), 400);
  } catch {
    $('clear-status').textContent = 'Your browser blocked this. Clear the site data in its settings.';
  }
});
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
