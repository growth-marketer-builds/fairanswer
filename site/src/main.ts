import { check } from '../../src/core/engine.js';
import { CATEGORY_LABELS, DISCLAIMER, KIND_LABELS, RISKY_CATEGORIES } from '../../src/core/types.js';
import type { Answer, AnswerResult, BrandFacts, Category, Finding, Report, Severity } from '../../src/core/types.js';
import { DEMOS } from './demo.js';
import { longDate } from '../../src/core/dates.js';
import { emptyForm, FINANCIAL, REGULATORS, SCHEMES, suggestQuestions, toFacts, toForm, unbranded } from './facts.js';
import type { FactForm } from './facts.js';
import { PROVIDERS } from '../../src/ask.js';
import { splitReply } from '../../src/core/split.js';
import { hostOf, looksEnglish } from '../../src/core/text.js';
import { extractFacts, mergeFacts, unusedLines } from './extract.js';
import { applyFixes, askAgain, fixSource, retest } from './fix-source.js';
import { ROOM, ROOM_SCHEMA, fixedChallenges, parseRoom, replyPrompt, roomPrompt, verifyChallenge } from '../../src/core/room.js';
import type { Challenge, Checked } from '../../src/core/room.js';
import type { SourceFix, SourceStatus } from './fix-source.js';
import { methodLines, methodOf } from '../../src/core/method.js';
import { addRun, CHANGE_LABELS, compareRuns, nextDue, questionKey, reminderIcs, savedQuestions, toRun, trend } from '../../src/core/history.js';
import type { SavedRun } from '../../src/core/history.js';

// ---------- Small DOM helpers. User text is only ever set with textContent, never as HTML. ----------

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string | boolean | ((e: Event) => void)> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false) el.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  // A screen reader user is told before a link opens a new tab.
  // A link that already says so in its own words is not told twice.
  if (tag === 'a' && props.target === '_blank' && !/new tab/i.test(el.textContent ?? '')) el.append(h('span', { class: 'visually-hidden' }, ' (opens in a new tab)'));
  return el;
}
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const SVG = 'http://www.w3.org/2000/svg';
function icon(paths: string[], cls = 'icon', filled = false): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    if (filled) p.setAttribute('fill', 'currentColor');
    svg.append(p);
  }
  return svg;
}
const CHEVRON = ['M9 6l6 6-6 6'];
const CATEGORY_ICON: Record<Category, string[]> = {
  software: ['M3 5h18v12H3z', 'M8 21h8M12 17v4'],
  consumer: ['M5 8h14l-1 12H6z', 'M9 8V6a3 3 0 0 1 6 0v2'],
  'crypto-exchange': ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.5 8h4a2 2 0 0 1 0 4h-4m0 0h4.5a2 2 0 0 1 0 4H9.5zM9.5 8v8M11 6.5V8m0 8v1.5'],
  bank: ['M3 10l9-6 9 6', 'M5 10v8M9.5 10v8M14.5 10v8M19 10v8', 'M3 20h18'],
  payments: ['M3 6h18v12H3z', 'M3 10h18', 'M7 15h4'],
  wealth: ['M4 19h16', 'M5 15l4-4 3 3 7-7', 'M15 7h4v4'],
  other: ['M4 5h16v14H4z', 'M8 9h8M8 13h5'],
};

// Severity has a word, a colour and a shape, so it never relies on colour alone.
const SEV: Record<Severity, { word: string; cls: string; shape: string[] }> = {
  high: { word: 'Must fix', cls: 'must', shape: ['M12 3.5 21.5 20h-19z'] },
  medium: { word: 'Should fix', cls: 'should', shape: ['M12 2.5 21.5 12 12 21.5 2.5 12z'] },
  low: { word: 'To check', cls: 'check', shape: ['M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z'] },
};
const sevIcon = (s: Severity, cls = 'sev-icon') => icon(SEV[s].shape, `${cls} sev-${SEV[s].cls}`, true);
const sevRank = (s: Severity) => (s === 'high' ? 3 : s === 'medium' ? 2 : 1);
/** Which source fix, by its place in the list, covers each finding. */
const sourceOf = new Map<string, number>();
/** Whether that fix points at a line on the page (true) or is a line to add (false). */
const sourceLine = new Map<string, boolean>();
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
// One answer is checked up to this many characters; a longer paste is cut, and the person is told.
const MAX_ANSWER = 20000;
// An answer shorter than this is a word or two, not a reply to check.
const MIN_ANSWER = 20;
// Findings shown on one answer's card before the rest are summed up in a line.
const MAX_SHOWN = 40;
// Nothing larger than this is written to the browser's storage, which holds only a few megabytes in all.
const MAX_SAVED = 1_000_000;

function store<T>(key: string, fallback: T): T {
  try {
    // Saved under the tool's earlier name before the rename, so nobody loses their brands.
    const raw = localStorage.getItem(`fairanswer:${key}`) ?? localStorage.getItem(`answerproof:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    const json = JSON.stringify(value);
    // A huge paste is kept for this visit only, never written to storage.
    if (json.length > MAX_SAVED) return;
    localStorage.setItem(`fairanswer:${key}`, json);
  } catch {
    // Private windows can block storage. The page still works; it just forgets on reload.
  }
}

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyText(text: string, status: HTMLElement, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = done;
  } catch {
    status.textContent = 'Your browser blocked copying. Select the text and copy it by hand.';
  }
}

// ---------- State ----------

interface Draft {
  id: string;
  question: string;
  assistant: string;
  text: string;
  /** A suggested question nobody has changed yet, so it can follow the facts when they change. */
  auto?: boolean;
}
const HOME_TITLE = document.title;
const STEPS: [string, string][] = [
  ['Start', 'Start'],
  ['Facts', 'Facts'],
  ['Answers', 'Answers'],
  ['Results', 'Results'],
];
// Each brand keeps its own facts, its questions and every check it has had, so a team can ask the same
// questions again each month, add new ones, and see what got fixed.
type Every = 'month' | 'week';
interface Brand {
  id: string;
  form: FactForm;
  drafts: Draft[];
  runs: SavedRun[];
  every: Every;
}
const state = {
  step: store<number>('step', 1),
  reached: store<number>('reached', 1),
  form: store<FactForm>('form', emptyForm()),
  drafts: store<Draft[]>('drafts', []),
  // The sample brand on show, remembered so a reload still knows the facts are a sample's.
  demo: store<string>('demo', ''),
  brands: store<Brand[]>('brands', []),
  current: store<string>('current', ''),
};
let report: Report | null = null;
// Reports the full check has read for meaning, and the one it is reading now, so the headline never calls a quick
// check a clean bill.
const fullyRead = new WeakSet<Report>();
let reading: Report | null = null;
/** Keys and models typed for each AI company in this tab, kept in memory only and never saved. */
const keyMemory: Record<string, string> = {};
const modelMemory: Record<string, string> = {};
const providerOf = (id: string) => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0]!;
/** The AI company chosen in step 3, with the key and model typed for it. An empty model is that company's default. */
function aiChoice() {
  const p = providerOf($<HTMLSelectElement>('ai-provider').value);
  return { p, key: $<HTMLInputElement>('ai-key').value.trim(), model: $<HTMLInputElement>('ai-model').value.trim() || p.model };
}
/** How each report was read for meaning: which company and model, and how many quick check flags it set aside. */
const readWith = new WeakMap<Report, { provider: string; model: string; cleared: number; disputed: number; added: number }>();
/** Whether the person chose the full check, which reads the answers for meaning with their own key. */
const fullChosen = () => $<HTMLInputElement>('ai-read').checked;
let draftSeq = Date.now();
const newDraft = (question = '', assistant = '', text = ''): Draft => ({ id: `d${++draftSeq}`, question, assistant, text });
const brand = () => state.brands.find((b) => b.id === state.current);
const persist = () => {
  // A sample given a new name has become someone's own brand.
  const sample = state.demo ? DEMOS.find((d) => d.id === state.demo) : undefined;
  if (sample && state.form.name.trim() && state.form.name.trim() !== sample.facts.name) state.demo = '';
  // A brand is kept as soon as it has a name. Sample brands are never kept.
  if (!state.demo && state.form.name.trim()) {
    let b = brand();
    if (!b) {
      b = { id: `b${Date.now().toString(36)}`, form: state.form, drafts: state.drafts, runs: [], every: 'month' };
      state.brands.push(b);
      state.current = b.id;
    }
    b.form = state.form;
    b.drafts = state.drafts;
  }
  save('form', state.form);
  save('drafts', state.drafts);
  save('demo', state.demo);
  save('brands', state.brands);
  save('current', state.current);
  save('step', state.step);
  save('reached', state.reached);
};
/** Today in the person's own time zone, as YYYY-MM-DD. */
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// ---------- Marked answers ----------

/** Findings about the whole answer have no words to mark. */
const wholeAnswer = (f: Finding) => f.check === 'missing-risk' || f.check === 'missed-brand';
const cls = (f: Finding) => SEV[f.severity].cls;

/** The marked words, trimmed of the spaces and markdown stars around them. */
function span(text: string, f: Finding) {
  let s = f.start;
  let e = f.end;
  while (s < e && /[\s*]/.test(text[s] ?? '')) s++;
  while (e > s && /[\s*.,;:]/.test(text[e - 1] ?? '')) e--;
  return { s, e };
}

interface Marked {
  order: Finding[];
  marks: { f: Finding; s: number; e: number; extra: Finding[] }[];
  whole: Finding[];
}

/** One mark per stretch of words, numbered top to bottom, with whole-answer notes last. */
function markUp(res: AnswerResult): Marked {
  const text = res.answer.text;
  const inline = res.findings.filter((f) => !wholeAnswer(f)).map((f) => ({ f, ...span(text, f) }));
  inline.sort((a, b) => a.s - b.s || b.e - a.e || sevRank(b.f.severity) - sevRank(a.f.severity));
  const marks: Marked['marks'] = [];
  for (const m of inline) {
    const host = marks.find((x) => m.s < x.e && m.e > x.s);
    if (host) {
      host.extra.push(m.f);
      host.e = Math.max(host.e, m.e);
    }
    else marks.push({ ...m, extra: [] });
  }
  const whole = res.findings.filter(wholeAnswer);
  const order = [...marks.flatMap((m) => [m.f, ...m.extra]), ...whole];
  return { order, marks, whole };
}

/** The answer as the assistant wrote it: one line per paragraph or list item, with marks and numbered pins. */
function answerDoc(res: AnswerResult, mk: Marked): HTMLLIElement[] {
  const text = res.answer.text;
  const num = (f: Finding) => mk.order.indexOf(f) + 1;
  const rows: HTMLLIElement[] = [];
  let at = 0;
  let gap = false;
  for (const line of text.split('\n')) {
    const start = at;
    const end = at + line.length;
    at = end + 1;
    if (!line.trim()) {
      gap = true;
      continue;
    }
    const item = /^\s*(?:[-*•]|\d+[.)])\s+/.exec(line);
    const heading = /^\s*#{1,6}\s+/.exec(line);
    const lead = item ?? heading;
    const parts: (string | HTMLElement)[] = [];
    // Markdown stars are dropped from what is shown; the words keep their place.
    const plain = (s: number, e: number) => text.slice(s, e).replace(/\*\*|__/g, '');
    let pos = start + (lead ? lead[0].length : 0);
    for (const m of mk.marks.filter((x) => x.s >= start && x.s < end)) {
      const e = Math.min(m.e, end);
      parts.push(plain(pos, m.s));
      const pins = [m.f, ...m.extra].flatMap((g) => [
        h('span', { class: `pin ${cls(g)}`, 'aria-hidden': 'true' }, String(num(g))),
        h('span', { class: 'visually-hidden' }, ` (problem ${num(g)}, ${SEV[g.severity].word.toLowerCase()})`),
      ]);
      const words = plain(m.s, e);
      const cut = words.search(/\S+$/);
      if (cut > 0) parts.push(h('mark', { class: `${cls(m.f)} lead` }, words.slice(0, cut)));
      parts.push(h('span', { class: 'nw' }, h('mark', { class: cut > 0 ? `${cls(m.f)} end` : cls(m.f) }, words.slice(Math.max(cut, 0)), ...pins)));
      pos = e;
    }
    parts.push(plain(pos, end));
    const li = h('li', { class: [item ? 'item' : '', heading ? 'heading' : '', gap ? 'gap' : ''].filter(Boolean).join(' ') }, ...parts);
    rows.push(li);
    gap = false;
  }
  for (const f of mk.whole) {
    rows.push(
      h(
        'li',
        { class: `missing-line ${cls(f)}` },
        h('span', { class: `pin ${cls(f)} add`, 'aria-hidden': 'true' }, String(num(f))),
        h('span', { class: 'visually-hidden' }, `Problem ${num(f)}, ${SEV[f.severity].word.toLowerCase()}. `),
        h('span', { class: 'missing-label' }, 'Whole answer'),
        h('span', { class: 'missing-text' }, f.plain),
      ),
    );
  }
  return rows;
}

function summary(findings: Finding[]) {
  const toCheck = findings.filter((f) => f.severity === 'low').length;
  const n = findings.length - toCheck;
  if (!findings.length) return 'Nothing flagged';
  return `${plural(n, 'problem', 'problems')} found${toCheck ? `, and ${plural(toCheck, 'thing', 'things')} to check` : ''}`;
}

// ---------- Showcase ----------

// The showcase keeps each fact to its first sentence, so every example fits the same steady height.
const firstSentence = (t: string) => /^.+?[.!?](?=\s|$)/.exec(t)?.[0] ?? t;

const SHOW_MS = 8000;
let showAt = 0;
let showTimer = 0;
// The examples never move on their own: moving content is hard to ignore for many people, ADHD and autistic
// readers above all. The play button starts them.
const narrow = matchMedia('(max-width: 640px)');
let showPaused = true;
let showHeld = false;
let fitShow = () => {};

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
        h('div', {}, h('p', {}, h('span', { class: 'visually-hidden' }, `${n + 1}. `), f.plain), f.fact ? h('p', { class: 'fact' }, h('b', {}, 'Your facts: '), firstSentence(f.fact)) : null),
        h('span', { class: `tag ${cls(f)}` }, SEV[f.severity].word),
      ),
    ),
  );
  $('show-rules').textContent = `${d.facts.name}, a made-up ${CATEGORY_LABELS[d.facts.category].toLowerCase()}. Sample answer written for this demo.`;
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

function setupShow() {
  const tabs = $('show-tabs');
  tabs.replaceChildren(
    ...DEMOS.map((d, i) =>
      h(
        'button',
        { type: 'button', role: 'tab', id: `show-tab-${i}`, 'aria-controls': 'show-panel', class: 'show-tab', onclick: () => renderShow(i) },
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
  $('show-open').addEventListener('click', () => loadDemo(DEMOS[showAt]!.id));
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

// ---------- Steps ----------

function canReach(n: number) {
  if (n <= 2) return true;
  if (!state.form.name.trim()) return false;
  if (n === 3) return true;
  return n <= state.reached;
}

function goTo(step: number, focus = true, keep = false, push = true) {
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

function renderStepper() {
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

// ---------- Facts form ----------

type FieldDef =
  | { key: string; label: string; kind: 'text'; hint?: string; wide?: boolean; placeholder?: string; more?: boolean; optional?: boolean }
  | { key: string; label: string; kind: 'yesno'; yes: string; no: string; more?: boolean }
  | { key: string; label: string; kind: 'select'; options: [string, string][]; hint?: string };

interface RowSet {
  host: string;
  list: () => Record<string, unknown>[];
  blank: () => Record<string, unknown>;
  fields: FieldDef[];
  add: string;
  title: (row: Record<string, unknown>, i: number) => string;
}

const ROWS: RowSet[] = [
  {
    host: 'rows-products',
    list: () => state.form.products as unknown as Record<string, unknown>[],
    blank: () => ({ name: '', words: '', yes: true, note: '' }),
    add: 'Add a product or feature',
    title: (r, i) => String(r.name || `Product or feature ${i + 1}`),
    fields: [
      { key: 'name', label: 'Product or feature', kind: 'text', placeholder: 'Such as: a free plan' },
      { key: 'yes', label: 'Do you offer it?', kind: 'yesno', yes: 'Yes, we offer it', no: 'No, we do not' },
      { key: 'words', label: 'Other words people use', kind: 'text', hint: 'Separate them with commas.', more: true },
      { key: 'every', label: 'Is it on every plan, the free one too?', kind: 'yesno', yes: 'Yes', no: 'No', more: true },
      { key: 'risky', label: 'Can customers lose money with it?', kind: 'yesno', yes: 'Yes', no: 'No', more: true },
      { key: 'note', label: 'How you would say it', kind: 'text', wide: true, hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.', more: true },
    ],
  },
  {
    host: 'rows-figures',
    list: () => state.form.figures as unknown as Record<string, unknown>[],
    blank: () => ({ label: '', value: '', was: '', words: '', note: '' }),
    add: 'Add a number',
    title: (r, i) => String(r.label || `Number ${i + 1}`),
    fields: [
      { key: 'label', label: 'What it is', kind: 'text', placeholder: 'Such as: Pro plan price' },
      { key: 'value', label: 'The number now', kind: 'text', placeholder: 'Such as: $12 or 0.5%' },
      { key: 'was', label: 'Old values', kind: 'text', optional: true, hint: 'Separate them with commas.' },
      { key: 'words', label: 'Other words people use', kind: 'text', hint: 'Such as: per user, monthly price.', more: true },
      { key: 'note', label: 'How you would say it', kind: 'text', wide: true, hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.', more: true },
    ],
  },
  {
    host: 'rows-markets',
    list: () => state.form.markets as unknown as Record<string, unknown>[],
    blank: () => ({ name: '', words: '', yes: true, note: '' }),
    add: 'Add a place',
    title: (r, i) => String(r.name || `Place ${i + 1}`),
    fields: [
      { key: 'name', label: 'Place or group of customers', kind: 'text', placeholder: 'Such as: the US' },
      { key: 'yes', label: 'Are you available there?', kind: 'yesno', yes: 'Yes', no: 'No' },
      { key: 'words', label: 'Other words people use', kind: 'text', hint: 'Such as: USA, United States.', more: true },
      { key: 'note', label: 'How you would say it', kind: 'text', wide: true, hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.', more: true },
    ],
  },
  {
    host: 'rows-regulation',
    list: () => state.form.regulation as unknown as Record<string, unknown>[],
    blank: () => ({ regulator: 'FCA', status: 'authorised', note: '' }),
    add: 'Add a regulator',
    title: (r) => `Regulator: ${String(r.regulator)}`,
    fields: [
      { key: 'regulator', label: 'Regulator', kind: 'select', options: REGULATORS.map((x) => [x, x]) },
      {
        key: 'status',
        label: 'Your status',
        kind: 'select',
        options: [
          ['authorised', 'Authorised or licensed'],
          ['regulated', 'Regulated, but authorised by another'],
          ['registered', 'Registered only'],
          ['none', 'Not regulated by it'],
        ],
        hint: 'Registered only means a narrow registration, such as for anti-money laundering. A UK bank is authorised by the PRA and regulated by the FCA.',
      },
      { key: 'note', label: 'How you would say it', kind: 'text', wide: true, hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.', more: true },
    ],
  },
  {
    host: 'rows-protection',
    list: () => state.form.protection as unknown as Record<string, unknown>[],
    blank: () => ({ scheme: 'FSCS', covers: false, partly: '', note: '' }),
    add: 'Add a protection scheme',
    title: (r) => `Protection: ${String(r.scheme)}`,
    fields: [
      { key: 'scheme', label: 'Scheme', kind: 'select', options: SCHEMES.map((x) => [x, x]) },
      { key: 'covers', label: 'Does it cover your customers?', kind: 'yesno', yes: 'Yes', no: 'No' },
      { key: 'partly', label: 'Covers only one part?', kind: 'text', hint: 'If you said no, but it covers one part, such as your investment arm, name that part here. Separate names with commas.', more: true },
      { key: 'note', label: 'How you would say it', kind: 'text', wide: true, hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.', more: true },
    ],
  },
];

let fieldSeq = 0;
function renderRows(set: RowSet) {
  const rows = set.list();
  const host = $(set.host);
  const items = rows.map((row, i) => {
    const fields = set.fields.map((fd) => {
      const id = `fld-${++fieldSeq}`;
      if (fd.kind === 'text') {
        const hintId = fd.hint ? `${id}-hint` : '';
        const input = h('input', { id, value: String(row[fd.key] ?? ''), placeholder: fd.placeholder ?? '', 'aria-describedby': hintId || false });
        input.addEventListener('input', () => {
          row[fd.key] = input.value;
          // A row the person has changed is theirs, not a guess from the page.
          delete row.guessed;
          persist();
        });
        const label = h('label', { for: id }, fd.label, fd.optional ? h('span', { class: 'optional-tag' }, ' optional') : null);
        return h('div', { class: `field${fd.wide ? ' wide' : ''}` }, label, input, fd.hint ? h('p', { class: 'hint', id: hintId }, fd.hint) : null);
      }
      if (fd.kind === 'select') {
        const selHint = fd.hint ? `${id}-hint` : '';
        const sel = h('select', { id, 'aria-describedby': selHint || false }, ...fd.options.map(([v, l]) => h('option', { value: v, selected: row[fd.key] === v }, l)));
        sel.addEventListener('change', () => {
          row[fd.key] = sel.value;
          delete row.guessed;
          persist();
          if (fd.key === 'regulator' || fd.key === 'scheme') renderRows(set);
        });
        return h('div', { class: 'field' }, h('label', { for: id }, fd.label), sel, fd.hint ? h('p', { class: 'hint', id: selHint }, fd.hint) : null);
      }
      const name = `yn-${id}`;
      const opt = (val: boolean, label: string) => {
        const input = h('input', { type: 'radio', name, value: String(val), checked: row[fd.key] === val });
        input.checked = (row[fd.key] ?? false) === val;
        input.addEventListener('change', () => {
          row[fd.key] = val;
          delete row.guessed;
          persist();
        });
        return h('label', { class: 'pill' }, input, h('span', {}, label));
      };
      return h('fieldset', { class: 'field yesno' }, h('legend', {}, fd.label), h('div', { class: 'pills' }, opt(true, fd.yes), opt(false, fd.no)));
    });
    const remove = h(
      'button',
      {
        type: 'button',
        class: 'button link small remove',
        onclick: () => {
          rows.splice(i, 1);
          persist();
          renderRows(set);
          $(set.host).querySelector<HTMLButtonElement>('.add-row')?.focus();
        },
      },
      'Remove',
      h('span', { class: 'visually-hidden' }, ` ${set.title(row, i)}`),
    );
    // Optional detail sits behind one "More detail" switch, so each row starts as one or two plain questions.
    const main = fields.filter((_, k) => !(set.fields[k] as { more?: boolean }).more);
    const extra = fields.filter((_, k) => (set.fields[k] as { more?: boolean }).more);
    const filled = set.fields.some((fd) => (fd as { more?: boolean }).more && (typeof row[fd.key] === 'boolean' ? row[fd.key] === true : String(row[fd.key] ?? '').trim()));
    const more = extra.length
      ? h('details', { class: 'more-detail' }, h('summary', {}, 'More detail', h('span', { class: 'visually-hidden' }, ` for ${set.title(row, i)}`), h('span', { class: 'optional-tag' }, filled ? ' filled in' : ' optional')), h('div', { class: 'row-grid' }, ...extra))
      : null;
    return h('li', { class: 'row-card' }, h('div', { class: 'row-grid' }, ...main), more, remove);
  });
  const add = h(
    'button',
    {
      type: 'button',
      class: 'button ghost small add-row',
      onclick: () => {
        rows.push(set.blank());
        persist();
        renderRows(set);
        const cards = $(set.host).querySelectorAll('.row-card');
        cards[cards.length - 1]?.querySelector<HTMLElement>('input, select')?.focus();
      },
    },
    icon(['M12 5v14M5 12h14']),
    set.add,
  );
  host.replaceChildren(rows.length ? h('ol', { class: 'row-list' }, ...items) : '', add);
}

function syncForm() {
  const f = state.form;
  const bind = (id: string, key: 'name' | 'aliases' | 'domain' | 'about' | 'rivals' | 'riskNote') => {
    const el = $<HTMLInputElement | HTMLTextAreaElement>(id);
    el.value = f[key] ?? '';
    el.oninput = () => {
      f[key] = el.value;
      if (key === 'name') clearNameError();
      persist();
      renderStepper();
    };
  };
  bind('f-name', 'name');
  // Enter in the brand name moves on to the next box, as people expect after typing a name.
  $('f-name').addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key !== 'Enter' || (e as KeyboardEvent).isComposing) return;
    e.preventDefault();
    if (!state.form.name.trim()) {
      $('f-name-error').textContent = 'Enter your brand name.';
      $('f-name').setAttribute('aria-invalid', 'true');
      return;
    }
    $('f-aliases').focus();
  });
  // Filling the form from a pasted page or a brand file also clears an earlier "Enter your brand name".
  if (f.name.trim()) clearNameError();
  bind('f-aliases', 'aliases');
  bind('f-domain', 'domain');
  bind('f-about', 'about');
  bind('f-rivals', 'rivals');
  bind('f-risk', 'riskNote');
  document.querySelectorAll<HTMLInputElement>('input[name=category]').forEach((r) => (r.checked = r.value === f.category));
  const risky = $<HTMLInputElement>('f-risky');
  risky.checked = f.risky;
  $('f-risk-field').hidden = !f.risky;
  $('money-q').hidden = !FINANCIAL.includes(f.category) && !f.regulation.some((r) => r.regulator.trim()) && !f.protection.some((p) => p.scheme.trim());
  for (const set of ROWS) renderRows(set);
}

function clearNameError() {
  $('f-name-error').textContent = '';
  $('f-name').removeAttribute('aria-invalid');
}

/** Whether the six questions on the facts step are showing, once a new brand pastes a page or types them in. */
let factsShown = false;
function showFacts(on = true) {
  if (on) factsShown = true;
  $('facts').hidden = !on;
  $('by-hand-row').hidden = on;
}

function validFacts(): boolean {
  if (state.form.name.trim()) return true;
  if (state.step !== 2) goTo(2, false);
  showFacts();
  $('f-name-error').textContent = 'Enter your brand name.';
  $('f-name').setAttribute('aria-invalid', 'true');
  $('f-name').focus();
  return false;
}

function setupFacts() {
  $('f-category').replaceChildren(
    ...(Object.keys(CATEGORY_LABELS) as Category[]).map((c) =>
      h(
        'label',
        { class: 'type-card' },
        h('input', {
          type: 'radio',
          name: 'category',
          value: c,
          onchange: () => {
            state.form.category = c;
            // Crypto and investments put customers' money at risk, so the box is ticked for them.
            if (RISKY_CATEGORIES.includes(c)) state.form.risky = true;
            persist();
            syncForm();
          },
        }),
        icon(CATEGORY_ICON[c]),
        h('span', {}, CATEGORY_LABELS[c]),
      ),
    ),
  );
  $<HTMLInputElement>('f-risky').addEventListener('change', (e) => {
    state.form.risky = (e.target as HTMLInputElement).checked;
    $('f-risk-field').hidden = !state.form.risky;
    persist();
  });
  $('by-hand').addEventListener('click', () => {
    showFacts();
    $('f-name').focus();
  });
  $('fill-go').addEventListener('click', () => {
    const status = $('fill-status');
    const text = $<HTMLTextAreaElement>('fill-text').value;
    if (!text.trim()) {
      status.textContent = 'Paste the text from your page first.';
      $('fill-text').focus();
      return;
    }
    // The page is read in English only; another language would fill in little or nothing, with no reason given.
    const foreign = looksEnglish(text) ? '' : ' This text does not look like English. FairAnswer reads English pages only, so check each row by hand.';
    const x = extractFacts(text);
    const wasRisky = state.form.risky;
    const { form, added, guessedCategory } = mergeFacts(state.form, x);
    if (!added && form.domain === state.form.domain) {
      showFacts();
      status.textContent = `FairAnswer found no prices, rates, regulators or places in that text. Fill in the questions below instead.${foreign}`;
      return;
    }
    showFacts();
    if (state.demo) state.demo = '';
    state.form = form;
    persist();
    syncForm();
    const found = [
      x.figures.length && plural(x.figures.length, 'number', 'numbers'),
      x.products.filter((p) => p.yes).length && plural(x.products.filter((p) => p.yes).length, 'plan or product', 'plans or products'),
      x.products.filter((p) => !p.yes).length && plural(x.products.filter((p) => !p.yes).length, 'thing you do not offer', 'things you do not offer'),
      x.regulation.length && plural(x.regulation.length, 'regulator', 'regulators'),
      x.protection.length && plural(x.protection.length, 'protection scheme', 'protection schemes'),
      x.markets.length && plural(x.markets.length, 'place', 'places'),
    ].filter(Boolean) as string[];
    const guess = guessedCategory ? ` Guessed the company type: ${CATEGORY_LABELS[guessedCategory].toLowerCase()}. Please confirm it in question 2.` : '';
    const noName = state.form.name.trim() ? '' : ' FairAnswer could not tell the brand name, so please add it in question 1.';
    const risk = form.risky && !wasRisky ? ' Ticked "Customers can lose money", so answers that leave out a risk warning are flagged. Untick it if that is wrong.' : '';
    const left = unusedLines(text, x);
    const leftOut = left.length ? ` These lines were not turned into rows, so add them by hand if they matter: ${left.map((l) => `"${l.replace(/[.!]$/, '')}"`).join('; ')}.` : '';
    status.textContent = `Filled in ${found.length ? found.join(', ') : 'your website'}. Check each one below, and add anything people often get wrong.${guess}${risk}${noName}${leftOut}${foreign}`;
  });
  const starter = $<HTMLSelectElement>('starter');
  starter.replaceChildren(
    h('option', { value: '' }, 'Choose a starting point'),
    h('option', { value: 'blank' }, 'A blank form'),
    ...DEMOS.map((d) => h('option', { value: d.id }, `Sample: ${d.facts.name}, ${CATEGORY_LABELS[d.facts.category].toLowerCase()}`)),
  );
  starter.addEventListener('change', () => {
    const v = starter.value;
    if (!v) return;
    const d = DEMOS.find((x) => x.id === v);
    // A brand that already has checks is never overwritten: the sample or blank form becomes a new brand.
    const kept = brand()?.runs.length || d ? brand()?.form.name.trim() ?? '' : '';
    if (kept) state.current = '';
    // A sample stays a sample, and is not saved as one of your brands, until you give it your brand's name.
    state.demo = d ? d.id : '';
    if (d) state.current = '';
    state.form = d ? toForm(d.facts) : emptyForm();
    state.drafts = [];
    persist();
    syncForm();
    renderBrandBar();
    showFacts();
    $('starter-status').textContent = `${d ? `Filled in the facts for ${d.facts.name}, a made-up sample. Change the brand name to your own and it is saved as your brand.` : 'Started a blank form.'}${kept ? ` ${kept} is kept in Your brands.` : ''}`;
    starter.value = '';
  });
}

// ---------- Answers ----------

function ensureDrafts() {
  // Suggestions follow the facts (a rival added later brings its questions) until a question is changed or answered.
  const untouched = state.drafts.every((d) => !d.text.trim() && (d.auto || !d.question.trim()));
  if (!untouched) return;
  const facts = toFacts(state.form);
  const next = suggestQuestions(facts);
  if (next.join('\n') === state.drafts.map((d) => d.question).join('\n')) return;
  state.drafts = next.map((q) => ({ ...newDraft(q), auto: true }));
  persist();
}

// The chat apps open with the question filled in. ChatGPT opens a temporary chat, so past chats and memory
// do not change the answer. These links are not official and may stop working.
const ASK_IN: { name: string; url: (q: string) => string }[] = [
  { name: 'ChatGPT', url: (q) => `https://chatgpt.com/?temporary-chat=true&q=${encodeURIComponent(q)}` },
  { name: 'Claude', url: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}` },
  { name: 'Perplexity', url: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}` },
];

function renderDrafts() {
  ensureDrafts();
  const b = brand();
  const last = b && !state.demo ? lastRun(b) : undefined;
  $('check-note').hidden = !last;
  if (b && last) $('check-note').textContent = `${b.form.name.trim()} was last checked on ${longDate(last.date)}. Questions from earlier checks stay here, so you can ask them again and compare. Add new ones at the bottom.`;
  const list = $('answers');
  list.replaceChildren(
    ...state.drafts.map((d, i) => {
      const qId = `q-${d.id}`;
      const aId = `a-${d.id}`;
      const tId = `t-${d.id}`;
      const q = h('input', { id: qId, value: d.question });
      q.addEventListener('input', () => {
        d.question = q.value;
        d.auto = false;
        persist();
      });
      const who = h('input', { id: aId, value: d.assistant, list: 'assistant-names', placeholder: 'Such as: ChatGPT' });
      who.addEventListener('input', () => {
        d.assistant = who.value;
        persist();
      });
      const text = h('textarea', { id: tId, rows: '4', spellcheck: 'false', maxlength: String(MAX_ANSWER) });
      const tooLong = `That answer is very long, so FairAnswer kept its opening ${MAX_ANSWER.toLocaleString('en-GB')} characters. Paste the rest as another answer if it matters.`;
      text.value = d.text;
      text.addEventListener('input', () => {
        if (text.value.length > MAX_ANSWER) {
          text.value = text.value.slice(0, MAX_ANSWER);
          $(`ps-${d.id}`).textContent = tooLong;
        }
        d.text = text.value;
        persist();
      });
      return h(
        'li',
        { class: 'answer-card' },
        h('span', { class: 'q-num', 'aria-hidden': 'true' }, String(i + 1)),
        h(
          'div',
          { class: 'answer-fields' },
          h('div', { class: 'field wide' }, h('label', { for: qId }, `Question ${i + 1}`), q),
          h('div', { class: 'field' }, h('label', { for: aId }, 'Which assistant answered'), who),
          h('div', { class: 'ask-in' }, h('span', { class: 'hint' }, 'Ask in'), ...ASK_IN.map((a) => h('a', {
            class: 'button secondary small',
            href: a.url(d.question.trim()),
            target: '_blank',
            rel: 'noopener noreferrer',
            onclick: (e: Event) => {
              // The question may have been edited since the card was drawn.
              (e.currentTarget as HTMLAnchorElement).href = a.url(d.question.trim());
              if (!d.assistant.trim()) {
                d.assistant = a.name;
                who.value = a.name;
                persist();
              }
            },
          }, a.name, h('span', { class: 'visually-hidden' }, ` (question ${i + 1}, opens in a new tab)`)))),
          h('div', { class: 'field wide' }, h('label', { for: tId }, 'Its answer, pasted in'), text),
          h('div', { class: 'paste-row' },
            h('button', {
              type: 'button',
              class: 'button secondary small',
              onclick: async () => {
                const status = $(`ps-${d.id}`);
                try {
                  const got = (await navigator.clipboard.readText()).trim();
                  if (!got) throw new Error('empty');
                  d.text = got.slice(0, MAX_ANSWER);
                  text.value = d.text;
                  persist();
                  status.textContent = got.length > MAX_ANSWER ? tooLong : 'Pasted.';
                } catch {
                  text.focus();
                  status.textContent = 'Your browser did not allow it. Paste into the box instead.';
                }
              },
            }, 'Paste answer', h('span', { class: 'visually-hidden' }, ` for question ${i + 1}`)),
            h('span', { class: 'status', id: `ps-${d.id}`, role: 'status', 'aria-live': 'polite' }),
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'button link small remove',
              onclick: () => {
                state.drafts.splice(i, 1);
                // The list is now the user's own, so it no longer follows the facts.
                for (const x of state.drafts) x.auto = false;
                persist();
                renderDrafts();
                $('add-answer').focus();
              },
            },
            'Remove',
            h('span', { class: 'visually-hidden' }, ` question ${i + 1}`),
          ),
        ),
      );
    }),
  );
}

function setupAnswers() {
  document.body.append(h('datalist', { id: 'assistant-names' }, ...['ChatGPT', 'Gemini', 'Claude', 'Perplexity', 'Copilot', 'Google AI Overview', 'Meta AI', 'Grok'].map((n) => h('option', { value: n }))));
  $('add-answer').addEventListener('click', () => {
    for (const x of state.drafts) x.auto = false;
    state.drafts.push(newDraft());
    persist();
    renderDrafts();
    const cards = $('answers').querySelectorAll('.answer-card');
    cards[cards.length - 1]?.querySelector<HTMLInputElement>('input')?.focus();
  });
  $('copy-questions').addEventListener('click', () =>
    copyText(
      `Answer each question on its own, under its number.\n\n${state.drafts.map((d) => d.question.trim()).filter(Boolean).map((q, i) => `${i + 1}. ${q}`).join('\n')}`,
      $('copy-status'),
      'Copied. Paste them into an assistant, then paste its whole reply into the box below and FairAnswer splits it.',
    ),
  );
  $('bulk-split').addEventListener('click', () => {
    const status = $('bulk-status');
    const reply = $<HTMLTextAreaElement>('bulk-text').value;
    const who = $<HTMLInputElement>('bulk-who').value.trim();
    const asked = state.drafts.filter((d) => d.question.trim());
    if (!reply.trim()) {
      status.textContent = 'Paste the reply first.';
      $('bulk-text').focus();
      return;
    }
    const parts = splitReply(reply, asked.map((d) => d.question));
    if (!parts) {
      status.textContent = 'FairAnswer could not find the questions in that reply. Paste each answer under its own question instead.';
      return;
    }
    let filled = 0;
    asked.forEach((d, i) => {
      const part = parts[i]!;
      if (!part) return;
      // A second assistant's reply gets its own cards, so the first one's answers are kept.
      const target = !d.text.trim() || d.assistant.trim() === who ? d : null;
      if (target) Object.assign(target, { text: part, assistant: who || target.assistant });
      else state.drafts.push(newDraft(d.question, who, part));
      filled++;
    });
    persist();
    renderDrafts();
    $<HTMLTextAreaElement>('bulk-text').value = '';
    status.textContent = `Split into ${plural(filled, 'answer', 'answers')}. Check each one below.`;
  });

  // Bring your own key: one AI company, one key field and an optional model. The key lives in this tab's memory
  // only and is never saved; switching company swaps in that company's key, so a key never goes to another company.
  const sel = $<HTMLSelectElement>('ai-provider');
  const keyBox = $<HTMLInputElement>('ai-key');
  const modelBox = $<HTMLInputElement>('ai-model');
  sel.replaceChildren(...PROVIDERS.map((p) => h('option', { value: p.id }, p.label)));
  const savedProvider = store<string>('provider', PROVIDERS[0]!.id);
  sel.value = PROVIDERS.some((p) => p.id === savedProvider) ? savedProvider : PROVIDERS[0]!.id;
  let shown = sel.value;
  const showProvider = () => {
    const p = providerOf(sel.value);
    modelBox.placeholder = p.model;
    $('ai-key-hint').textContent = p.keyHint;
    $('ai-model-hint').textContent = `Leave it empty to use ${p.model}.`;
  };
  sel.addEventListener('change', () => {
    keyMemory[shown] = keyBox.value;
    modelMemory[shown] = modelBox.value;
    shown = sel.value;
    keyBox.value = keyMemory[shown] ?? '';
    modelBox.value = modelMemory[shown] ?? '';
    save('provider', shown);
    showProvider();
  });
  showProvider();
  // The quick check is the default, since it needs no key and sends nothing anywhere. The choice is remembered on this
  // device, and the key fields sit with the full check.
  const syncMode = () => {
    $('key-box').hidden = !fullChosen();
  };
  $<HTMLInputElement>(store<string>('mode', 'quick') === 'full' ? 'ai-read' : 'quick-check').checked = true;
  for (const id of ['ai-read', 'quick-check'])
    $(id).addEventListener('change', () => {
      save('mode', fullChosen() ? 'full' : 'quick');
      syncMode();
    });
  syncMode();
  // Run the full check again from the results: straight away when the key is still in this tab, otherwise back in
  // step 3 at the key field, since a key is never kept after a reload.
  $('ai-retry').addEventListener('click', () => {
    if (!fullChosen()) {
      $<HTMLInputElement>('ai-read').checked = true;
      save('mode', 'full');
      syncMode();
    }
    if (aiChoice().key && report) {
      void runAiRead();
      return;
    }
    goTo(3, false);
    keyBox.focus();
  });
  $('ask').addEventListener('click', async () => {
    const status = $('ask-status');
    const choice = aiChoice();
    const chosen = choice.key ? [choice.p] : [];
    const questions = [...new Set(state.drafts.map((d) => d.question.trim()).filter(Boolean))];
    if (!chosen.length) {
      // The key fields sit under Full check, so they are shown before asking for one.
      if (!fullChosen()) {
        $<HTMLInputElement>('ai-read').checked = true;
        save('mode', 'full');
        syncMode();
      }
      status.textContent = `Enter your ${choice.p.name} key under Full check above, then try again.`;
      keyBox.focus();
      return;
    }
    if (!questions.length) {
      status.textContent = 'Add at least one question first.';
      return;
    }
    const mod = await part(() => import('../../src/ask.js'), status);
    if (!mod) return;
    const { ask } = mod;
    const btn = $<HTMLButtonElement>('ask');
    btn.disabled = true;
    let done = 0;
    let got = 0;
    const failed: string[] = [];
    const total = chosen.length * questions.length;
    // Questions with no answer yet are filled in place; the rest get a new card per assistant.
    for (const p of chosen) {
      const label = `${p.name} ${choice.model}`;
      for (const q of questions) {
        status.textContent = `Asking ${p.name}: ${done + 1} of ${total}`;
        done++;
        try {
          const text = await ask(p.id, choice.key, choice.model, q, $<HTMLInputElement>('ask-search').checked);
          // Asking again replaces this assistant's last answer, so a second run never doubles the cards.
          const target = state.drafts.find((d) => d.question.trim() === q && d.assistant.trim() === label) ?? state.drafts.find((d) => d.question.trim() === q && !d.text.trim());
          if (target) Object.assign(target, { assistant: label, text });
          else state.drafts.push(newDraft(q, label, text));
          got++;
        } catch (err) {
          const message = (err as Error).message;
          const stopAsking = () => (done += questions.length - questions.indexOf(q) - 1);
          // Some company accounts block use from a web page. The key is fine, so it is not called wrong.
          if (/\bCORS\b|from (?:a|the) browser|browser access/i.test(message)) {
            failed.push(`Your ${p.name} account does not allow use from a web page. An admin can allow it, or use a personal key.`);
            stopAsking();
            break;
          }
          // A model name the company does not know fails every question the same way too.
          if (/\b404\b|not[_\s-]?found|does not exist|unknown model|model.{0,40}(?:not|invalid)/i.test(message)) {
            failed.push(`${p.name} did not recognise the model name "${choice.model}". Check the Model box.`);
            stopAsking();
            break;
          }
          // A wrong key fails every question the same way, so stop asking this assistant.
          if (/\b(?:401|403)\b|api[\s_-]?key|unauthori[sz]ed|authentication|permission|invalid.{0,20}key/i.test(message)) {
            failed.push(`Your ${p.name} key was not accepted. Check that you copied the whole key.`);
            done += questions.length - questions.indexOf(q) - 1;
            break;
          }
          if (/\b429\b|rate.?limit|quota|credit|billing|insufficient/i.test(message)) {
            // Out of credit or over the limit: the next questions would fail the same way.
            failed.push(`${p.name} said the account has hit its usage limit or has no credit left.`);
            done += questions.length - questions.indexOf(q) - 1;
            break;
          } else if (/timed?\s?out|timeout|aborted/i.test(message)) failed.push(`${p.name} took too long to answer. Try again, or ask fewer questions at once.`);
          else if (/failed to fetch|network|load failed|connection/i.test(message)) failed.push(`Could not reach ${p.name}. Check your connection and try again.`);
          else if (/\b5\d\d\b|overloaded|server error|unavailable|returned 5/i.test(message)) failed.push(`${p.name} is busy right now. Try again in a few minutes.`);
          else failed.push(`${p.name}: ${message}`);
        }
      }
    }
    persist();
    renderDrafts();
    btn.disabled = false;
    const problems = [...new Set(failed)];
    status.textContent = got === total
      ? `Got all ${total} answers. They are in the list above.`
      : `Got ${got} of ${total} answers. ${problems.join(' ')}`;
  });
}

// ---------- Results ----------

/** Shows or hides the button that runs the full check again, under the status line on the results. */
function showRetry(on: boolean) {
  $('ai-retry-row').hidden = !on;
}

/** The optional AI read: the answers read for meaning with the person's own key, after the checks. */
async function runAiRead() {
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
  reading = before;
  renderResults();
  try {
    const { aiRead } = await import('../../src/ai-read.js');
    const { report: next, added, cleared, disputed } = await aiRead(p.id, key, model, before.brand, before, $<HTMLTextAreaElement>('fill-text').value);
    // A newer check replaced this one while the AI was reading.
    if (report !== before) return;
    reading = null;
    report = next;
    fullyRead.add(next);
    readWith.set(next, { provider: p.name, model, cleared, disputed, added });
    renderResults();
    const more = added === 1 ? 'found 1 more problem, marked "AI read"' : added ? `found ${added} more problems, each marked "AI read"` : 'found nothing more';
    const fine = cleared ? ` It thinks ${plural(cleared, 'quick check flag is', 'quick check flags are')} fine: see "The AI read thinks this is fine" under the answer.` : '';
    const doubt = disputed ? ` It doubts ${plural(disputed, 'must-fix problem', 'must-fix problems')}; ${disputed === 1 ? 'it stays' : 'they stay'} on the list, marked "Disputed by the AI read".` : '';
    status.textContent = `The full check ${more}.${fine}${doubt} Check what it says against your page.`;
  } catch (err) {
    if (reading === before) {
      reading = null;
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
  report = check(facts, answers);
  // Every check of a real brand is kept, one per day, so the next one can be compared with it.
  const b = brand();
  if (keep && b && !state.demo) {
    // A second check on the same day replaces that day's check, and the heading says so.
    updatedToday = b.runs.some((x) => x.date === today());
    b.runs = addRun(b.runs, toRun(report, today()));
    persist();
  }
  renderResults();
  renderHistory();
  return true;
}

function loadDemo(id: string) {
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

function tile(value: string, label: string, extra = '') {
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

// ---------- The room ----------

// Five readers push back on the report. Built from the checks, or written by the AI with the visitor's own key.
// Either way every point is checked against the report each time it is shown.
let aiRoom: { report: Report; challenges: Challenge[] } | null = null;
const roomReplies: Record<number, Challenge[]> = {};

function showAnswer(id: string) {
  const card = document.querySelector<HTMLElement>(`.result-card[data-answer="${CSS.escape(id)}"]`);
  if (!card) return;
  card.scrollIntoView({ block: 'start' });
  card.focus({ preventScroll: true });
}

function renderRoom(r: Report) {
  const fromAi = !!aiRoom && aiRoom.report === r;
  // A point built from the checks restates the report by construction, so the check can never drop it.
  const builtPoint = (c: Challenge): Checked => {
    const v = verifyChallenge(c, r);
    return v.status === 'dropped' ? { ...v, status: 'checked', why: 'Built from the checks on these answers.' } : v;
  };
  let checked: Checked[] = fromAi ? aiRoom!.challenges.map((c) => verifyChallenge(c, r)) : fixedChallenges(r).map(builtPoint);
  // Points built from the checks restate the report, so they carry no badge; only an AI point earns "Quote found".
  const fromChecks = new Set<Checked>(fromAi ? [] : checked);
  if (fromAi) {
    // A reader the AI gave nothing that checks out falls back to the point built from the checks.
    const built = fixedChallenges(r).map(builtPoint);
    for (const p of ROOM) {
      if (checked.some((c) => c.persona === p.id && c.status !== 'dropped')) continue;
      const fallback = built.filter((c) => c.persona === p.id).slice(0, 1);
      for (const c of fallback) fromChecks.add(c);
      checked.push(...fallback);
    }
  }
  const order = (c: Checked) => ROOM.findIndex((p) => p.id === c.persona);
  const kept = checked.filter((c) => c.status !== 'dropped').sort((a, b) => order(a) - order(b));
  const dropped = checked.filter((c) => c.status === 'dropped');
  const hasKey = !!aiChoice().key;
  const card = (c: Checked, i: number, reply = false): HTMLElement => {
    const who = ROOM.find((p) => p.id === c.persona)!;
    const named = h('span', { class: 'visually-hidden' }, `: ${who.name}`);
    const actions = h('div', { class: 'item-actions' });
    if (c.answerId && !reply) actions.append(h('button', { type: 'button', class: 'button secondary small', onclick: () => showAnswer(c.answerId!) }, 'Show the answer', named));
    if (hasKey && !reply) actions.append(h('button', { type: 'button', class: 'button ghost small', onclick: (e: Event) => openRoomAnswer(li, r, c, i, e.currentTarget as HTMLButtonElement) }, 'Answer back', named.cloneNode(true)));
    const li = h(
      reply ? 'div' : 'li',
      { class: `room-card ${c.status}${reply ? ' reply' : ''}` },
      h('p', { class: 'room-who' }, h('span', { class: 'room-avatar', 'aria-hidden': 'true' }, who.short), ' ', h('strong', {}, reply ? `${who.name} replies` : who.name), ' ',
        fromChecks.has(c) && !reply ? h('span', { class: 'room-badge built' }, 'From the checks') : h('span', { class: `room-badge ${c.status}` }, c.status === 'checked' ? 'Quote found' : 'Opinion')),
      h('p', { class: 'says' }, c.says),
      c.ask ? h('p', {}, h('strong', {}, 'What would settle it: '), c.ask) : null,
      h('p', { class: 'hint' }, c.why),
      actions.childNodes.length ? actions : null,
      ...(reply ? [] : (roomReplies[i] ?? []).map((x) => card(verifyChallenge(x, r), i, true))),
    );
    return li;
  };
  const voices = new Set(kept.map((c) => c.persona)).size;
  $('room-h').textContent = voices ? `${['No', 'One', 'Two', 'Three', 'Four', 'Five'][voices] ?? voices} ${voices === 1 ? 'reader pushes' : 'readers push'} back` : 'Readers push back';
  $('room-list').replaceChildren(...(kept.length ? kept.map((c, i) => card(c, i)) : [h('li', { class: 'room-card' }, h('p', {}, 'Nobody has anything to push on: no answer has a problem to fix.'))]));
  $('room-dropped').replaceChildren(
    dropped.length
      ? h('details', { class: 'room-drop' }, h('summary', {}, `Dropped (${dropped.length}): points that were not tied to anything real`),
          h('ul', {}, ...dropped.map((c) => h('li', {}, h('strong', {}, `${ROOM.find((p) => p.id === c.persona)?.name ?? 'Someone'}: `), c.says, ' ', h('span', { class: 'hint' }, c.why)))))
      : '',
  );
  $('room-reset').hidden = !fromAi;
}

function openRoomAnswer(li: HTMLElement, r: Report, c: Checked, i: number, button: HTMLButtonElement) {
  if (li.querySelector('.room-answer')) return;
  const id = `room-answer-${i}`;
  const area = h('textarea', { id, rows: '2' });
  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const box = h('div', { class: 'room-answer' },
    h('label', { for: id }, 'Your answer'),
    area,
    h('div', { class: 'item-actions' },
      h('button', { type: 'button', class: 'button primary small', onclick: async (e: Event) => {
        const send = e.currentTarget as HTMLButtonElement;
        if (!area.value.trim()) { area.focus(); return; }
        send.disabled = true;
        status.textContent = 'Waiting for their reply.';
        try {
          const { p, key, model } = aiChoice();
          const { askJson } = await import('../../src/ai-read.js');
          const { system, user } = replyPrompt(r, c, area.value.trim());
          const got = parseRoom(await askJson(p.id, key, model, system, user, ROOM_SCHEMA, 'room')).filter((x) => x.persona === c.persona).slice(0, 1);
          if (!got.length) throw new Error('The AI reply could not be read');
          roomReplies[i] = [...(roomReplies[i] ?? []), ...got];
          renderRoom(r);
        } catch (err) {
          status.textContent = `No reply: ${(err as Error).message}`;
          send.disabled = false;
        }
      } }, 'Send'),
      h('button', { type: 'button', class: 'button ghost small', onclick: () => { box.remove(); button.focus(); } }, 'Cancel')),
    status);
  li.append(box);
  area.focus();
}

function setupRoom() {
  const status = $('room-status');
  $('room-ai').addEventListener('click', async () => {
    const r = report;
    if (!r) return;
    const { p, key, model } = aiChoice();
    if (!key) {
      status.textContent = 'The AI readers use your own key. Add it in step 3, under the full check, then come back.';
      return;
    }
    const btn = $<HTMLButtonElement>('room-ai');
    btn.disabled = true;
    status.textContent = 'Asking the AI readers. Each point is checked against the report before it is shown.';
    try {
      const { askJson } = await import('../../src/ai-read.js');
      const { system, user } = roomPrompt(r);
      aiRoom = { report: r, challenges: parseRoom(await askJson(p.id, key, model, system, user, ROOM_SCHEMA, 'room')) };
      for (const k of Object.keys(roomReplies)) delete roomReplies[Number(k)];
      renderRoom(r);
      const lost = aiRoom.challenges.map((c) => verifyChallenge(c, r)).filter((c) => c.status === 'dropped').length;
      status.textContent = `The AI readers made ${plural(aiRoom.challenges.length, 'point', 'points')}.${lost ? ` ${lost} ${lost === 1 ? 'was' : 'were'} dropped because ${lost === 1 ? 'it was' : 'they were'} not tied to anything real.` : ''}`;
    } catch (e) {
      status.textContent = `The AI readers did not answer: ${(e as Error).message}. The readers built from the checks are still here.`;
    } finally {
      btn.disabled = false;
    }
  });
  $('room-reset').addEventListener('click', () => {
    aiRoom = null;
    for (const k of Object.keys(roomReplies)) delete roomReplies[Number(k)];
    if (report) renderRoom(report);
    status.textContent = 'Showing the readers built from the checks.';
  });
}
setupRoom();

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
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach((el) => el.classList.toggle('off', el.dataset.tab !== view));
  $('view-tabs').replaceChildren(
    ...shown.map(([id, label]) =>
      h('button', { type: 'button', class: 'view-tab', 'data-view': id, 'aria-pressed': String(id === view), onclick: () => showView(id) }, label),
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
    panel.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}
// A link to a part that is out of view on a phone, such as "See the line on your page", shows that part first.
document.addEventListener('click', (e) => {
  const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
  const target = a && document.getElementById(a.getAttribute('href')!.slice(1));
  const part = target?.closest<HTMLElement>('[data-tab].off');
  if (part) showView(part.dataset.tab!);
});

function renderSourceFix(r: Report, fixes?: SourceFix[], checked = false) {
  const page = $<HTMLTextAreaElement>('fill-text').value;
  const list = fixes ?? fixSource(page, r.brand, r);
  sourceFixes = { report: r, page, fixes: list, checked };
  const panel = $('source-fix');
  panel.hidden = !list.length;
  renderViews();
  if (!list.length) return;
  // A page that already states every fact, with nothing on it saying otherwise, is not where the mistakes come from.
  const allStated = !!page.trim() && list.every((f) => f.status === 'stated');
  const sites = [...new Set(r.results.flatMap((x) => x.citations.map(hostOf)).filter((x) => x && !(r.brand.domain && x.endsWith(r.brand.domain.toLowerCase().replace(/^www\./, '')))))];
  $('source-hint').textContent = allStated
    ? `This page states ${list.length === 1 ? 'this fact' : `all ${list.length} facts`}, and nothing on it says otherwise. Check your other pages and the sites that list you next.${sites.length ? ` The answers point to ${sites.slice(0, 3).join(', ')}: start there.` : ' Review and comparison sites are a good place to start.'} The lines below are for your FAQ, to say each fact more plainly.`
    : page.trim()
    ? 'Your own page is one place assistants read. For each mistake, here is the line on your page that could be read the same wrong way, why, and a line to put there instead. The same checks that read the answers read every sentence of your page.'
    : 'Your own page is one place assistants read. Paste your page in step 2 to see the line on it behind each mistake and to re-test the fixes. Until then, these are lines to add.';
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
          f.line ? h('p', { class: 'quote' }, ...quoteWithMark(f.line.text, f.status === 'stated' ? undefined : f.replaces)) : null,
          h('p', {}, f.why),
        ),
        h(
          'div',
          { class: 'src-fix' },
          h('p', {}, h('span', { class: 'label' }, f.status === 'stated' ? 'Add to your FAQ:' : f.replaces ? (f.line && f.replaces !== f.line.text.trim() && f.line.text.includes(f.replaces) ? 'Put this in place of the marked words:' : 'Put this in its place:') : 'Add this line:')),
          h('p', { class: 'draft' }, f.draft),
          checked && f.reason ? h('p', { class: `result ${f.result === 'fixed' ? 'ok' : f.result === 'clearer' ? 'same' : 'no'}` }, f.reason) : null,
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
      status.textContent = 'There is no page to re-test yet. Paste your page in step 2, and the re-test reads it before and after the fixes.';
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
      clearer && !onlyClearer ? `${clearer} ${clearer === 1 ? 'line makes' : 'lines make'} a fact your page already stated clearer, which is not counted as a fix.` : '',
      failed ? `${failed} did not pass.` : '',
      t.added.length ? `The checks now flag a sentence they did not flag before: "${t.added[0]}". Check it before you publish.` : '',
      t.lost.length ? `The fixed page no longer gives: ${t.lost.join('; ')}. Check those lines before you publish.` : '',
      !t.added.length && !t.lost.length ? 'Nothing else on the page changed.' : '',
    ];
    status.textContent = parts.filter(Boolean).join(' ');
  });
  $('source-download').addEventListener('click', () => {
    if (!sourceFixes) return;
    download(`${fileBase()}.fixed-page.md`, applyFixes(sourceFixes.page, sourceFixes.fixes), 'text/markdown;charset=utf-8');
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
      const runs = await askAgain((q) => mod.ask(p.id, key, model, q, false), r.brand, r, fixes, page, applyFixes(page, fixes), check);
      $('source-again').replaceChildren(
        ...runs.map((x) =>
          h(
            'div',
            { class: 'again' },
            h('h3', {}, x.question),
            h(
              'div',
              { class: 'again-pair' },
              h('div', {}, h('p', { class: 'label' }, `With your page now: ${plural(x.before.problems, 'problem', 'problems')}`), h('p', { class: 'quote' }, x.before.text)),
              h('div', {}, h('p', { class: 'label' }, `With the fixed page: ${plural(x.after.problems, 'problem', 'problems')}`), h('p', { class: 'quote' }, x.after.text)),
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


function resultCard(all: AnswerResult): HTMLLIElement {
  // A very long answer can carry hundreds of notes; the most serious are shown, and the rest are counted.
  const hidden = Math.max(0, all.findings.length - MAX_SHOWN);
  const res = hidden ? { ...all, findings: [...all.findings].sort((a, b) => sevRank(b.severity) - sevRank(a.severity)).slice(0, MAX_SHOWN) } : all;
  const mk = markUp(res);
  const ok = !res.findings.length;
  return h(
    'li',
    { class: `result-card${ok ? ' clean' : ''}`, 'data-answer': res.answer.id, tabindex: '-1' },
    h('p', { class: 'ask' }, h('span', { class: 'who' }, 'Question'), res.answer.question),
    h('div', { class: 'reply' }, h('p', { class: 'who' }, res.answer.assistant), h('ol', { class: 'preview-doc answer-doc' }, ...answerDoc(res, mk))),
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
              h('span', { class: `pin ${cls(f)}${wholeAnswer(f) ? ' add' : ''}`, 'aria-hidden': 'true' }, String(i + 1)),
              h(
                'div',
                { class: 'note-body' },
                h('p', { class: 'note-title' }, h('span', { class: 'visually-hidden' }, `${i + 1}. `), f.plain, ' ', h('span', { class: `tag ${cls(f)}` }, sevIcon(f.severity, 'icon'), SEV[f.severity].word), f.check === 'ai-read' ? h('span', { class: 'tag ai' }, 'AI read') : null, f.disputed ? h('span', { class: 'tag ai' }, 'Disputed by the AI read') : null),
                h('p', { class: 'kind' }, KIND_LABELS[f.kind]),
                f.tierNote ? h('p', { class: 'tier-note' }, f.tierNote) : null,
                // A must-fix is a sure read of the facts, so the AI read cannot set it aside; its doubt is shown here.
                f.disputed ? h('p', { class: 'disputed' }, h('b', {}, `The AI read (${f.disputed.by}) thinks this is fine: `), f.disputed.reason, ' It stays on the list because the quick check read your facts plainly here. Check it against your page.') : null,
                f.fact ? h('p', { class: 'fact' }, h('b', {}, 'Your facts: '), f.fact) : null,
                h('p', {}, h('b', {}, 'What to do: '), f.fix),
                sourceOf.has(f.id) ? h('p', {}, h('a', { href: `#source-item-${sourceOf.get(f.id)}`, class: 'source-link' }, sourceLine.get(f.id) === false ? 'Your page does not say this yet: see the line to add' : 'See the line on your page that could be read this way, and its fix')) : null,
                // The reason and the rule sit one tap away, so each card leads with what to do.
                h(
                  'details',
                  { class: 'why' },
                  // Several cards each have one, so a screen reader hears which problem this "Show why" belongs to.
                  h('summary', {}, 'Show why', h('span', { class: 'visually-hidden' }, `: ${f.plain} (${res.answer.assistant}, ${res.answer.question})`)),
                  h('p', {}, f.why),
                  f.source ? h('p', { class: 'source' }, h('b', {}, 'Rule it would break if the brand said it: '), h('a', { href: f.source.url, target: '_blank', rel: 'noopener noreferrer' }, f.source.citation)) : null,
                ),
              ),
            ),
          ),
        ),
    hidden ? h('p', { class: 'hint' }, `${plural(hidden, 'more note is', 'more notes are')} not shown here. The spreadsheet and Word downloads list them all.`) : null,
    // Quick check flags the AI read thinks are fine: out of the problems and the counts, but never hidden.
    all.cleared?.length
      ? h(
          'details',
          { class: 'cleared' },
          h('summary', {}, `The AI read thinks this is fine (${all.cleared.length})`, h('span', { class: 'visually-hidden' }, ` (${res.answer.assistant}, ${res.answer.question})`)),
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

function renderVisibility(r: Report) {
  const n = r.brand.name;
  const byAssistant = new Map<string, AnswerResult[]>();
  for (const res of r.results) byAssistant.set(res.answer.assistant, [...(byAssistant.get(res.answer.assistant) ?? []), res]);
  const rivals = new Map<string, number>();
  for (const res of r.results) for (const c of res.competitorsNamed) rivals.set(c, (rivals.get(c) ?? 0) + 1);
  const named = r.results.filter((x) => x.mentioned);
  const first = named.filter((x) => x.rank === 1).length;
  const table = h(
    'table',
    { class: 'vis-table' },
    h('caption', { class: 'visually-hidden' }, 'How each assistant treats the brand'),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Assistant'), h('th', { scope: 'col' }, `Names ${n}`), h('th', { scope: 'col' }, 'Cites your site'), h('th', { scope: 'col' }, 'Problems'))),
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
    h('p', {}, !named.length ? `No answer names ${n}.` : first === named.length ? `Named first in every answer that names ${n}.` : `Named first in ${first} of the ${named.length} answers that name ${n}.`),
  ];
  if (rivals.size)
    lines.push(
      h('p', {}, 'Rivals named: ', [...rivals.entries()].sort((a, b) => b[1] - a[1]).map(([c, k]) => `${c} (${plural(k, 'answer', 'answers')})`).join(', '), '.'),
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
      h('p', {}, 'Other sites the answers point to: ', [...sites.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([x, k]) => `${x} (${plural(k, 'answer', 'answers')})`).join(', '), '.'),
      h('p', { class: 'hint' }, 'Assistants repeat what these pages say. Read what they say about you, and ask them to correct anything out of date.'),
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
  $('method').replaceChildren(...[...methodLines(m, n, unbranded(r.brand)), ...(how ? [how] : [])].map((l) => h('li', {}, l)));
}

function fileBase() {
  const n = (report?.brand.name ?? 'brand').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${n || 'brand'}-${new Date().toISOString().slice(0, 10)}`;
}

const OFFLINE = 'That part of the page has not loaded yet and could not be fetched, so you may be offline. Reconnect and try again: the checks themselves keep working without a connection.';

/** Loads a part of the page on demand. When it cannot be fetched, as when offline, says so plainly instead of failing silently. */
async function part<T>(get: () => Promise<T>, status: HTMLElement): Promise<T | undefined> {
  try {
    return await get();
  } catch {
    status.textContent = OFFLINE;
    return undefined;
  }
}

function setupExportsAndFixes() {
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
      const mods = await part(() => Promise.all([import('../../src/export/report.js'), import('docx')]), $('kit-status'));
      if (!mods) return;
      const [{ reportDocument }, { Packer }] = mods;
      // A second check of a saved brand carries the comparison with the check before into the report.
      const b = brand();
      const runs = b && !state.demo ? b.runs : [];
      const since = runs.length >= 2 ? { date: runs[runs.length - 2]!.date, changes: compareRuns(runs[runs.length - 2]!, runs[runs.length - 1]!) } : undefined;
      download(`${fileBase()}.fairanswer.docx`, await Packer.toBlob(reportDocument(report, since)), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    } finally {
      btn.disabled = false;
    }
  });
  $('copy-faq').addEventListener('click', async () => {
    if (!report) return;
    const mod = await part(() => import('../../src/export/report.js'), $('faq-status'));
    if (!mod) return;
    const { faqJsonLd } = mod;
    await copyText(`<script type="application/ld+json">\n${faqJsonLd(report)}\n</script>`, $('faq-status'), 'Copied. Paste it into the page that holds these questions and answers.');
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
    download(`${fileBase()}.fairanswer-kit.zip`, await kitZip(toFacts(state.form), questions, every), 'application/zip');
    $('kit-status').textContent = `Downloaded. Open README.txt in the zip for the three steps. It asks your ${questions.length} questions every ${every}.`;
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

// ---------- Brands and their checks over time ----------

function switchBrand(id: string) {
  const b = state.brands.find((x) => x.id === id);
  state.demo = '';
  state.current = b ? b.id : '';
  state.form = b ? b.form : emptyForm();
  state.drafts = b ? b.drafts : [];
  report = null;
  state.reached = b ? 3 : 2;
  syncForm();
  persist();
}

/** This check starts with every question asked before, answers empty, ready to ask again. */
function startCheck(id: string) {
  switchBrand(id);
  const b = brand()!;
  const asked = savedQuestions(b.runs);
  const keys = new Set(asked.map((q) => questionKey(q.question)));
  // Questions added since the last check, not yet answered, are kept too.
  const extra = b.drafts.filter((d) => d.question.trim() && !keys.has(questionKey(d.question))).map((d) => d.question.trim());
  state.drafts = [...asked.map((q) => newDraft(q.question)), ...[...new Set(extra)].map((q) => newDraft(q))];
  persist();
  goTo(3);
}

const lastRun = (b: Brand) => b.runs[b.runs.length - 1];

function dueLine(b: Brand) {
  const last = lastRun(b);
  if (!last) return 'Not checked yet.';
  const due = nextDue(last.date, b.every);
  return `Last checked ${longDate(last.date)}. ${due <= today() ? 'Next check is due now.' : `Next check due ${longDate(due)}.`}`;
}

function renderMyBrands() {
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
        h('div', { class: 'brand-text' }, h('strong', {}, n), h('span', { class: 'hint' }, `${dueLine(b)} ${plural(savedQuestions(b.runs).length, 'saved question', 'saved questions')}.`)),
        h(
          'div',
          { class: 'brand-actions' },
          runs
            ? h('button', { type: 'button', class: 'button primary small', onclick: () => startCheck(b.id) }, 'Start this check', h('span', { class: 'visually-hidden' }, ` for ${n}`))
            : h('button', { type: 'button', class: 'button primary small', onclick: () => { switchBrand(b.id); goTo(3); } }, 'Carry on', h('span', { class: 'visually-hidden' }, ` with ${n}`)),
          h('button', { type: 'button', class: 'button ghost small', onclick: () => { switchBrand(b.id); goTo(2); } }, 'Edit facts', h('span', { class: 'visually-hidden' }, ` for ${n}`)),
        ),
      );
    }),
  );
}

function renderBrandBar() {
  const mine = state.brands.filter((b) => b.form.name.trim());
  $('brand-pick-field').hidden = !mine.length;
  const pick = $<HTMLSelectElement>('brand-pick');
  pick.replaceChildren(
    ...mine.map((b) => h('option', { value: b.id, selected: b.id === state.current && !state.demo }, b.form.name.trim())),
    h('option', { value: '', selected: !brand() || !!state.demo }, 'A new brand'),
  );
  const del = $<HTMLButtonElement>('brand-delete');
  del.hidden = !brand() || !!state.demo;
  del.textContent = 'Delete this brand';
  delete del.dataset.armed;
  $('brand-save').hidden = !brand() || !!state.demo;
}

function brandFile(b: Brand) {
  return JSON.stringify({ fairanswer: 1, saved: today(), brand: { form: b.form, questions: savedQuestions(b.runs), drafts: b.drafts, runs: b.runs, every: b.every } }, null, 2);
}

function saveBrandFile(status: HTMLElement) {
  const b = brand();
  if (!b) return;
  const name = b.form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brand';
  download(`${name}.fairanswer.json`, brandFile(b), 'application/json');
  status.textContent = `Saved ${b.form.name.trim()} with ${plural(b.runs.length, 'check', 'checks')}. Open this file on another computer to carry on there.`;
}

/** A brand file from this or another computer. Checks from both are kept; the file wins on the same day. */
async function openBrandFile(file: File, status: HTMLElement) {
  try {
    const data = JSON.parse(await file.text()) as Record<string, unknown> & { brand?: Partial<Brand> };
    const got = data.brand;
    // Files saved before the rename carry the earlier name as their marker.
    if ((data.fairanswer ?? data.answerproof) !== 1 || !got?.form || typeof got.form.name !== 'string' || !got.form.name.trim()) throw new Error('shape');
    const form: FactForm = { ...emptyForm(), ...got.form };
    const runs = (Array.isArray(got.runs) ? got.runs : []).filter((r): r is SavedRun => typeof r?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Array.isArray(r.answers));
    const drafts = (Array.isArray(got.drafts) ? got.drafts : []).filter((d) => typeof d?.question === 'string').map((d) => newDraft(d.question, String(d.assistant ?? ''), String(d.text ?? '')));
    const same = state.brands.find((b) => b.form.name.trim().toLowerCase() === form.name.trim().toLowerCase());
    if (same) {
      same.form = form;
      same.runs = runs.reduce(addRun, same.runs);
      if (drafts.length) same.drafts = drafts;
      if (got.every === 'week' || got.every === 'month') same.every = got.every;
      switchBrand(same.id);
    } else {
      const b: Brand = { id: `b${Date.now().toString(36)}`, form, drafts, runs: [...runs].sort((x, y) => x.date.localeCompare(y.date)), every: got.every === 'week' ? 'week' : 'month' };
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

function setupBrands() {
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
    $('brand-status').textContent = id ? `Showing the facts for ${brand()!.form.name.trim()}.` : 'Started a new brand. Enter its name below.';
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
    download(`${n.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'brand'}-check-reminder.ics`, reminderIcs(n, nextDue(last.date, b.every), b.every, url), 'text/calendar;charset=utf-8');
    $('history-status').textContent = `Downloaded a reminder for every ${b.every}. Open it to add it to your calendar.`;
  });
}

let updatedToday = false;

function renderHistory() {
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
    $('history-h').textContent = updatedToday ? `Updated today's check for ${n}, saved in this browser` : `Saved in this browser as the first check for ${n}`;
    $('history-body').replaceChildren(
      h('p', {}, `Next time, open FairAnswer and press Start this check next to ${n}. ${savedQuestions(runs).length === 1 ? 'The same question comes' : `The same ${savedQuestions(runs).length} questions come`} back ready to ask again, you can add new ones, and this page shows what got fixed since ${longDate(cur.date)}.`),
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
    h('p', { class: 'history-sum' }, counts.length ? counts.map(([k, l]) => `${k} ${l}`).join(', ') + '.' : 'Nothing changed.'),
    h(
      'ol',
      { class: 'changes' },
      ...changes.map((c) =>
        h(
          'li',
          { class: `change ${c.change}` },
          h('span', { class: `tag change-tag ${c.change}` }, CHANGE_LABELS[c.change]),
          h('span', { class: 'change-q' }, c.question),
          h('span', { class: 'hint change-count' }, `${c.before === null ? plural(c.after, 'problem', 'problems') : `${plural(c.before, 'problem', 'problems')} before, ${c.after} now`}${c.answers > 1 ? `, across ${c.answers} answers` : ''}`),
          c.added.length ? h('ul', { class: 'change-list' }, ...c.added.map((x) => h('li', {}, `New: ${x}`))) : null,
          c.gone.length && c.change !== 'new-question' ? h('ul', { class: 'change-list' }, ...c.gone.map((x) => h('li', {}, `Gone: ${x}`))) : null,
          c.fewer.length ? h('ul', { class: 'change-list' }, ...c.fewer.map((x) => h('li', {}, `Still in ${x.now} of ${plural(c.answers, 'answer', 'answers')}: ${x.problem}`))) : null,
          c.more.length ? h('ul', { class: 'change-list' }, ...c.more.map((x) => h('li', {}, `Now in ${x.now} of ${plural(c.answers, 'answer', 'answers')}: ${x.problem}`))) : null,
        ),
      ),
    ),
    h(
      'table',
      { class: 'vis-table trend' },
      h('caption', {}, `Problems found in each check of ${n}`),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Check'), h('th', { scope: 'col' }, 'Answers'), h('th', { scope: 'col' }, 'Must fix'), h('th', { scope: 'col' }, 'Should fix'))),
      h('tbody', {}, ...tr.map((t) => h('tr', {}, h('th', { scope: 'row' }, longDate(t.date)), h('td', {}, String(t.answers)), h('td', {}, String(t.high)), h('td', {}, String(t.medium))))),
    ),
  );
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
