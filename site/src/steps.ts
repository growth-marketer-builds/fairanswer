// Moving between the four steps, and the stepper at the top of the page.
import { h, $ } from './ui.js';
import { STEPS, state, persist, HOME_TITLE } from './state.js';
import { fitShow } from './showcase.js';
import { factsShown, showFacts, validFacts } from './facts-step.js';
import { renderDrafts } from './answers-step.js';
import { renderMyBrands, renderBrandBar } from './brands-view.js';
import { runCheck } from './results.js';
import { nav } from './nav.js';

// ---------- Steps ----------

export function canReach(n: number) {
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

// Other steps call these through nav, so they never import this module back.
nav.goTo = goTo;
nav.renderStepper = renderStepper;
