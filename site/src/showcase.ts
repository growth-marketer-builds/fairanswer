// The showcase on the front page: sample answers with their problems marked, one after another.
import { check } from '../../src/core/engine.js';
import { CATEGORY_LABELS } from '../../src/core/types.js';
import { DEMOS } from './demo.js';
import { h, $, icon, CHEVRON, SEV } from './ui.js';
import { wholeAnswer, cls, markUp, answerDoc, summary } from './marks.js';
import { nav } from './nav.js';

// ---------- Showcase ----------

// The showcase keeps each fact to its first sentence, so every example fits the same steady height.
const firstSentence = (t: string) => /^.+?[.!?](?=\s|$)/.exec(t)?.[0] ?? t;

const SHOW_MS = 8000;
let showAt = 0;
let showTimer = 0;
// The examples never move on their own: moving content is hard to ignore for many people, ADHD and autistic
// readers above all. The play button starts them.
export const narrow = matchMedia('(max-width: 640px)');
let showPaused = true;
let showHeld = false;
export let fitShow = () => {};

function renderShow(i: number, focusTab = false) {
  showAt = (i + DEMOS.length) % DEMOS.length;
  const d = DEMOS[showAt]!;
  const res = check(d.facts, [d.answers[0]!]).results[0]!;
  const mk = markUp(res);
  document.querySelectorAll<HTMLButtonElement>('#show-tabs [role=tab]').forEach((t, n) => {
    const on = n === showAt;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    if (on && focusTab) t.focus();
  });
  $('show-panel').setAttribute('aria-labelledby', `show-tab-${showAt}`);
  $('show-q').textContent = res.answer.question;
  $('show-who').textContent = `${res.answer.assistant} answers`;
  $('show-doc').replaceChildren(...answerDoc(res, mk));
  $('show-sum').textContent = summary(res.findings);
  $('show-notes').replaceChildren(
    ...mk.order.map((f, n) =>
      h(
        'li',
        {},
        h('span', { class: `pin ${cls(f)}${wholeAnswer(f) ? ' add' : ''}`, 'aria-hidden': 'true' }, String(n + 1)),
        h(
          'div',
          {},
          h('p', {}, h('span', { class: 'visually-hidden' }, `${n + 1}. `), f.plain),
          f.fact ? h('p', { class: 'fact' }, h('b', {}, 'Your facts: '), firstSentence(f.fact)) : null,
        ),
        h('span', { class: `tag ${cls(f)}` }, SEV[f.severity].word),
      ),
    ),
  );
  $('show-rules').textContent =
    `${d.facts.name}, an example ${CATEGORY_LABELS[d.facts.category].toLowerCase()} invented for the demo, with a sample answer.`;
  $('show-open').replaceChildren(`See all of ${d.facts.name}'s results`, icon(CHEVRON, 'icon chevron'));
  const panel = $('show-panel');
  panel.classList.remove('swap');
  void panel.offsetWidth;
  panel.classList.add('swap');
  armShow();
}

function armShow() {
  clearTimeout(showTimer);
  const bar = $('show-tabs');
  bar.classList.toggle('running', !showPaused && !showHeld);
  bar.style.setProperty('--show-ms', `${SHOW_MS}ms`);
  bar.querySelectorAll('.tab-fill').forEach((f) => {
    const el = f as HTMLElement;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  });
  if (!showPaused && !showHeld) showTimer = window.setTimeout(() => renderShow(showAt + 1), SHOW_MS);
}

export function setupShow() {
  const tabs = $('show-tabs');
  tabs.replaceChildren(
    ...DEMOS.map((d, i) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          id: `show-tab-${i}`,
          'aria-controls': 'show-panel',
          class: 'show-tab',
          onclick: () => renderShow(i),
        },
        d.tab,
        h('span', { class: 'tab-fill', 'aria-hidden': 'true' }),
      ),
    ),
  );
  tabs.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    const step = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
    if (k === 'Home' || k === 'End') {
      e.preventDefault();
      renderShow(k === 'Home' ? 0 : DEMOS.length - 1, true);
    } else if (step) {
      e.preventDefault();
      renderShow(showAt + step, true);
    }
  });
  const pause = $('show-pause');
  const setPaused = (on: boolean) => {
    showPaused = on;
    pause.setAttribute('aria-pressed', String(on));
    pause.title = on ? 'Paused. Press to play the examples' : 'Pause the examples';
    armShow();
  };
  pause.addEventListener('click', () => setPaused(!showPaused));
  // Hovering or tabbing into the examples holds them still, so nothing moves while someone reads.
  const area = pause.closest('.showcase') as HTMLElement;
  const hold = (on: boolean) => {
    showHeld = on;
    armShow();
  };
  area.addEventListener('mouseenter', () => hold(true));
  area.addEventListener('mouseleave', () => hold(false));
  area.addEventListener('focusin', () => hold(true));
  area.addEventListener('focusout', (e) => {
    if (!area.contains((e as FocusEvent).relatedTarget as Node)) hold(false);
  });
  document.addEventListener('visibilitychange', () => hold(document.hidden));
  $('show-open').addEventListener('click', () => nav.loadDemo(DEMOS[showAt]!.id));
  // On wider screens the showcase keeps the height of its tallest example, so the tabs and the page never jump
  // as they change. The sheet itself hugs its content, so a short example has no empty block inside it.
  const sheet = $('show-panel');
  const box = sheet.closest<HTMLElement>('.showcase')!;
  fitShow = () => {
    if (!sheet.offsetParent) return;
    const keep = showAt;
    box.style.minHeight = '';
    // On a phone a fixed height leaves a large empty space under the shorter examples.
    if (narrow.matches) return;
    let tallest = 0;
    for (let i = 0; i < DEMOS.length; i++) {
      renderShow(i);
      tallest = Math.max(tallest, box.offsetHeight);
    }
    box.style.minHeight = `${tallest}px`;
    renderShow(keep);
  };
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(fitShow, 150);
  });
  setPaused(showPaused);
  renderShow(0);
  void document.fonts.ready.then(fitShow);
}
