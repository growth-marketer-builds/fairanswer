// Small DOM helpers, icons, limits and local storage for the demo page.
import { type Category, type Finding, type Severity } from '../../src/core/types.js';

// ---------- Small DOM helpers. User text is only ever set with textContent, never as HTML. ----------

type Child = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(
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
  if (tag === 'a' && props.target === '_blank' && !/new tab/i.test(el.textContent ?? ''))
    el.append(h('span', { class: 'visually-hidden' }, ' (opens in a new tab)'));
  return el;
}
export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const SVG = 'http://www.w3.org/2000/svg';
export function icon(paths: string[], cls = 'icon', filled = false): SVGSVGElement {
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
export const CHEVRON = ['M9 6l6 6-6 6'];
export const CATEGORY_ICON: Record<Category, string[]> = {
  software: ['M3 5h18v12H3z', 'M8 21h8M12 17v4'],
  consumer: ['M5 8h14l-1 12H6z', 'M9 8V6a3 3 0 0 1 6 0v2'],
  'crypto-exchange': [
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    'M9.5 8h4a2 2 0 0 1 0 4h-4m0 0h4.5a2 2 0 0 1 0 4H9.5zM9.5 8v8M11 6.5V8m0 8v1.5',
  ],
  bank: ['M3 10l9-6 9 6', 'M5 10v8M9.5 10v8M14.5 10v8M19 10v8', 'M3 20h18'],
  payments: ['M3 6h18v12H3z', 'M3 10h18', 'M7 15h4'],
  wealth: ['M4 19h16', 'M5 15l4-4 3 3 7-7', 'M15 7h4v4'],
  other: ['M4 5h16v14H4z', 'M8 9h8M8 13h5'],
};

// Severity has a word, a colour and a shape, so it never relies on colour alone.
export const SEV: Record<Severity, { word: string; cls: string; shape: string[] }> = {
  high: { word: 'Must fix', cls: 'must', shape: ['M12 3.5 21.5 20h-19z'] },
  medium: { word: 'Should fix', cls: 'should', shape: ['M12 2.5 21.5 12 12 21.5 2.5 12z'] },
  low: { word: 'To check', cls: 'check', shape: ['M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z'] },
};
export const sevIcon = (s: Severity, cls = 'sev-icon') => icon(SEV[s].shape, `${cls} sev-${SEV[s].cls}`, true);

/** The class for a finding's severity. */
export const cls = (f: Finding) => SEV[f.severity].cls;

/** The marked words, trimmed of the spaces and markdown stars around them. */
export function span(text: string, f: Finding) {
  let s = f.start;
  let e = f.end;
  while (s < e && /[\s*]/.test(text[s] ?? '')) s++;
  while (e > s && /[\s*.,;:]/.test(text[e - 1] ?? '')) e--;
  return { s, e };
}
export const sevRank = (s: Severity) => (s === 'high' ? 3 : s === 'medium' ? 2 : 1);
/** Which source fix, by its place in the list, covers each finding. */
export const sourceOf = new Map<string, number>();
/** Whether that fix points at a line on the page (true) or is a line to add (false). */
export const sourceLine = new Map<string, boolean>();
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
// One answer is checked up to this many characters; a longer paste is cut, and the person is told.
export const MAX_ANSWER = 20000;
// An answer shorter than this is a word or two, not a reply to check.
export const MIN_ANSWER = 20;
// Findings shown on one answer's card before the rest are summed up in a line.
export const MAX_SHOWN = 40;
// Nothing larger than this is written to the browser's storage, which holds only a few megabytes in all.
const MAX_SAVED = 1_000_000;

export function store<T>(key: string, fallback: T): T {
  try {
    // Saved under the tool's earlier name before the rename, so nobody loses their brands.
    const raw = localStorage.getItem(`fairanswer:${key}`) ?? localStorage.getItem(`answerproof:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    const json = JSON.stringify(value);
    // A huge paste is kept for this visit only, never written to storage.
    if (json.length > MAX_SAVED) return;
    localStorage.setItem(`fairanswer:${key}`, json);
  } catch {
    // Private windows can block storage. The page still works; it just forgets on reload.
  }
}

const KEY_PREFIXES = ['fairanswer:', 'answerproof:'];

/** Removes only the keys this tool saved (under its own names, old and new), never anything else in the browser. Returns how many. */
export function clearAllData(storage: Storage = localStorage): number {
  const mine: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && KEY_PREFIXES.some((p) => k.startsWith(p))) mine.push(k);
  }
  for (const k of mine) storage.removeItem(k);
  return mine.length;
}

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string, status: HTMLElement, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = done;
  } catch {
    status.textContent = 'Your browser blocked copying. Select the text and copy it by hand.';
  }
}

/** A figure with its label, for the rows of totals. */
export function tile(value: string, label: string, extra = '') {
  return h('li', { class: `tile ${extra}` }, h('b', {}, value), h('span', {}, label));
}
