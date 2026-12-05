// The page's state: the steps, the brands and their answers, and what is saved in this browser.
import { check } from '../../src/core/engine.js';
import { type Report } from '../../src/core/types.js';
import { DEMOS } from './demo.js';
import { emptyForm, type FactForm } from './facts.js';
import { PROVIDERS } from '../../src/ask.js';
import { type SavedRun } from '../../src/core/history.js';
import { $, store, save } from './ui.js';

// ---------- State ----------

interface Draft {
  id: string;
  question: string;
  assistant: string;
  text: string;
  /** A suggested question nobody has changed yet, so it can follow the facts when they change. */
  auto?: boolean;
}
export const HOME_TITLE = document.title;
export const STEPS: [string, string][] = [
  ['Start', 'Start'],
  ['Facts', 'Facts'],
  ['Answers', 'Answers'],
  ['Results', 'Results'],
];
// Each brand keeps its own facts, its questions and every check it has had, so a team can ask the same
// questions again each month, add new ones, and see what got fixed.
type Every = 'month' | 'week';
export interface Brand {
  id: string;
  form: FactForm;
  drafts: Draft[];
  runs: SavedRun[];
  every: Every;
}
export const state = {
  step: store<number>('step', 1),
  reached: store<number>('reached', 1),
  form: store<FactForm>('form', emptyForm()),
  drafts: store<Draft[]>('drafts', []),
  // The sample brand on show, remembered so a reload still knows the facts are a sample's.
  demo: store<string>('demo', ''),
  brands: store<Brand[]>('brands', []),
  current: store<string>('current', ''),
};
export let report: Report | null = null;
/** Sets the current report. Other modules read it live but cannot assign an import. */
export const setReport = (r: Report | null) => {
  report = r;
};
// Reports the full check has read for meaning, and the one it is reading now, so the headline never calls a quick
// check a clean bill.
export const fullyRead = new WeakSet<Report>();
export let reading: Report | null = null;
export const setReading = (r: Report | null) => {
  reading = r;
};
/** Keys and models typed for each AI company in this tab, kept in memory only and never saved. */
export const keyMemory: Record<string, string> = {};
export const modelMemory: Record<string, string> = {};
export const providerOf = (id: string) => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0]!;
/** The AI company chosen in step 3, with the key and model typed for it. An empty model is that company's default. */
export function aiChoice() {
  const p = providerOf($<HTMLSelectElement>('ai-provider').value);
  return { p, key: $<HTMLInputElement>('ai-key').value.trim(), model: $<HTMLInputElement>('ai-model').value.trim() || p.model };
}
/** How each report was read for meaning: which company and model, and how many quick check flags it set aside. */
export const readWith = new WeakMap<Report, { provider: string; model: string; cleared: number; disputed: number; added: number }>();
/** Whether the person chose the full check, which reads the answers for meaning with their own key. */
export const fullChosen = () => $<HTMLInputElement>('ai-read').checked;
let draftSeq = Date.now();
export const newDraft = (question = '', assistant = '', text = ''): Draft => ({ id: `d${++draftSeq}`, question, assistant, text });
export const brand = () => state.brands.find((b) => b.id === state.current);
export const persist = () => {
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
export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
