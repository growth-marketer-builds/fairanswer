// Step 2: the facts form, filled by hand or from a pasted page.
import { CATEGORY_LABELS, RISKY_CATEGORIES, type Category } from '../../src/core/types.js';
import { DEMOS } from './demo.js';
import { emptyForm, FINANCIAL, REGULATORS, SCHEMES, toForm } from './facts.js';
import { looksEnglish } from '../../src/core/text.js';
import { extractFacts, mergeFacts, unusedLines } from './extract.js';
import { h, $, icon, CATEGORY_ICON, plural } from './ui.js';
import { state, brand, persist } from './state.js';
import { renderBrandBar } from './brands-view.js';
import { nav } from './nav.js';

// ---------- Facts form ----------

type FieldDef =
  | {
      key: string;
      label: string;
      kind: 'text';
      hint?: string;
      wide?: boolean;
      placeholder?: string;
      more?: boolean;
      optional?: boolean;
    }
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
      {
        key: 'every',
        label: 'Is it on every plan, the free one too?',
        kind: 'yesno',
        yes: 'Yes',
        no: 'No',
        more: true,
      },
      { key: 'risky', label: 'Can customers lose money with it?', kind: 'yesno', yes: 'Yes', no: 'No', more: true },
      {
        key: 'note',
        label: 'How you would say it',
        kind: 'text',
        wide: true,
        hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.',
        more: true,
      },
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
      {
        key: 'words',
        label: 'Other words people use',
        kind: 'text',
        hint: 'Such as: per user, monthly price.',
        more: true,
      },
      {
        key: 'note',
        label: 'How you would say it',
        kind: 'text',
        wide: true,
        hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.',
        more: true,
      },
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
      {
        key: 'note',
        label: 'How you would say it',
        kind: 'text',
        wide: true,
        hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.',
        more: true,
      },
    ],
  },
  {
    host: 'rows-regulation',
    list: () => state.form.regulation as unknown as Record<string, unknown>[],
    blank: () => ({ regulator: 'FCA', status: 'authorised', note: '' }),
    add: 'Add a regulator',
    title: (r) => `Regulator: ${String(r.regulator)}`,
    fields: [
      {
        key: 'regulator',
        label: 'Regulator',
        kind: 'select',
        options: REGULATORS.map((x) => [x, x]),
        hint: 'FCA is the UK Financial Conduct Authority, the regulator for most UK financial firms.',
      },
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
      {
        key: 'note',
        label: 'How you would say it',
        kind: 'text',
        wide: true,
        hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.',
        more: true,
      },
    ],
  },
  {
    host: 'rows-protection',
    list: () => state.form.protection as unknown as Record<string, unknown>[],
    blank: () => ({ scheme: 'FSCS', covers: false, partly: '', note: '' }),
    add: 'Add a protection scheme',
    title: (r) => `Protection: ${String(r.scheme)}`,
    fields: [
      {
        key: 'scheme',
        label: 'Scheme',
        kind: 'select',
        options: SCHEMES.map((x) => [x, x]),
        hint: 'FSCS is UK cover for money with authorised firms, FDIC is US bank deposit insurance, SIPC protects US broker customers if the broker fails, CDIC is Canadian deposit insurance.',
      },
      { key: 'covers', label: 'Does it cover your customers?', kind: 'yesno', yes: 'Yes', no: 'No' },
      {
        key: 'partly',
        label: 'Covers only one part?',
        kind: 'text',
        hint: 'If you said no, but it covers one part, such as your investment arm, name that part here. Separate names with commas.',
        more: true,
      },
      {
        key: 'note',
        label: 'How you would say it',
        kind: 'text',
        wide: true,
        hint: 'Used in the FAQ fix kit. Leave empty and FairAnswer writes a plain sentence.',
        more: true,
      },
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
        const input = h('input', {
          id,
          value: String(row[fd.key] ?? ''),
          placeholder: fd.placeholder ?? '',
          'aria-describedby': hintId || false,
        });
        input.addEventListener('input', () => {
          row[fd.key] = input.value;
          // A row the person has changed is theirs, not a guess from the page.
          delete row.guessed;
          persist();
        });
        const label = h(
          'label',
          { for: id },
          fd.label,
          fd.optional ? h('span', { class: 'optional-tag' }, ' optional') : null,
        );
        return h(
          'div',
          { class: `field${fd.wide ? ' wide' : ''}` },
          label,
          input,
          fd.hint ? h('p', { class: 'hint', id: hintId }, fd.hint) : null,
        );
      }
      if (fd.kind === 'select') {
        const selHint = fd.hint ? `${id}-hint` : '';
        const sel = h(
          'select',
          { id, 'aria-describedby': selHint || false },
          ...fd.options.map(([v, l]) => h('option', { value: v, selected: row[fd.key] === v }, l)),
        );
        sel.addEventListener('change', () => {
          row[fd.key] = sel.value;
          delete row.guessed;
          persist();
          if (fd.key === 'regulator' || fd.key === 'scheme') renderRows(set);
        });
        return h(
          'div',
          { class: 'field' },
          h('label', { for: id }, fd.label),
          sel,
          fd.hint ? h('p', { class: 'hint', id: selHint }, fd.hint) : null,
        );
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
      return h(
        'fieldset',
        { class: 'field yesno' },
        h('legend', {}, fd.label),
        h('div', { class: 'pills' }, opt(true, fd.yes), opt(false, fd.no)),
      );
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
    const filled = set.fields.some(
      (fd) =>
        (fd as { more?: boolean }).more &&
        (typeof row[fd.key] === 'boolean' ? row[fd.key] === true : String(row[fd.key] ?? '').trim()),
    );
    const more = extra.length
      ? h(
          'details',
          { class: 'more-detail' },
          h(
            'summary',
            {},
            'More detail',
            h('span', { class: 'visually-hidden' }, ` for ${set.title(row, i)}`),
            h('span', { class: 'optional-tag' }, filled ? ' filled in' : ' optional'),
          ),
          h('div', { class: 'row-grid' }, ...extra),
        )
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

export function syncForm() {
  const f = state.form;
  const bind = (id: string, key: 'name' | 'aliases' | 'domain' | 'about' | 'rivals' | 'riskNote') => {
    const el = $<HTMLInputElement | HTMLTextAreaElement>(id);
    el.value = f[key] ?? '';
    el.oninput = () => {
      f[key] = el.value;
      if (key === 'name') clearNameError();
      persist();
      nav.renderStepper();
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
  document
    .querySelectorAll<HTMLInputElement>('input[name=category]')
    .forEach((r) => (r.checked = r.value === f.category));
  const risky = $<HTMLInputElement>('f-risky');
  risky.checked = f.risky;
  $('f-risk-field').hidden = !f.risky;
  $('money-q').hidden =
    !FINANCIAL.includes(f.category) &&
    !f.regulation.some((r) => r.regulator.trim()) &&
    !f.protection.some((p) => p.scheme.trim());
  for (const set of ROWS) renderRows(set);
}

function clearNameError() {
  $('f-name-error').textContent = '';
  $('f-name').removeAttribute('aria-invalid');
}

/** Whether the six questions on the facts step are showing, once a new brand pastes a page or types them in. */
export let factsShown = false;
export function showFacts(on = true) {
  if (on) factsShown = true;
  $('facts').hidden = !on;
  $('by-hand-row').hidden = on;
}

export function validFacts(): boolean {
  if (state.form.name.trim()) return true;
  if (state.step !== 2) nav.goTo(2, false);
  showFacts();
  $('f-name-error').textContent = 'Enter your brand name.';
  $('f-name').setAttribute('aria-invalid', 'true');
  $('f-name').focus();
  return false;
}

export function setupFacts() {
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
    const foreign = looksEnglish(text)
      ? ''
      : ' This text does not look like English. FairAnswer reads English pages only, so check each row by hand.';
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
      x.products.filter((p) => p.yes).length &&
        plural(x.products.filter((p) => p.yes).length, 'plan or product', 'plans or products'),
      x.products.filter((p) => !p.yes).length &&
        plural(x.products.filter((p) => !p.yes).length, 'thing you do not offer', 'things you do not offer'),
      x.regulation.length && plural(x.regulation.length, 'regulator', 'regulators'),
      x.protection.length && plural(x.protection.length, 'protection scheme', 'protection schemes'),
      x.markets.length && plural(x.markets.length, 'place', 'places'),
    ].filter(Boolean) as string[];
    const guess = guessedCategory
      ? ` Guessed the company type: ${CATEGORY_LABELS[guessedCategory].toLowerCase()}. Please confirm it in question 2.`
      : '';
    const noName = state.form.name.trim()
      ? ''
      : ' FairAnswer could not tell the brand name, so please add it in question 1.';
    const risk =
      form.risky && !wasRisky
        ? ' Ticked "Customers can lose money", so answers that leave out a risk warning are flagged. Untick it if that is wrong.'
        : '';
    const left = unusedLines(text, x);
    const leftOut = left.length
      ? ` Not read into your facts, so add them by hand if they matter: ${left.map((l) => `"${l.replace(/[.!]$/, '')}"`).join('; ')}.`
      : '';
    status.textContent = `Filled in ${found.length ? found.join(', ') : 'your website'}. Check each one below, and add anything people often get wrong.${guess}${risk}${noName}${leftOut}${foreign}`;
  });
  const starter = $<HTMLSelectElement>('starter');
  starter.replaceChildren(
    h('option', { value: '' }, 'Choose a starting point'),
    h('option', { value: 'blank' }, 'A blank form'),
    ...DEMOS.map((d) =>
      h('option', { value: d.id }, `Sample: ${d.facts.name}, ${CATEGORY_LABELS[d.facts.category].toLowerCase()}`),
    ),
  );
  starter.addEventListener('change', () => {
    const v = starter.value;
    if (!v) return;
    const d = DEMOS.find((x) => x.id === v);
    // A brand that already has checks is never overwritten: the sample or blank form becomes a new brand.
    const kept = brand()?.runs.length || d ? (brand()?.form.name.trim() ?? '') : '';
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
    $('starter-status').textContent =
      `${d ? `Filled in the facts for ${d.facts.name}, an example brand invented for the demo. Change the brand name to your own and it is saved as your brand.` : 'Started a blank form.'}${kept ? ` ${kept} is kept in Your brands.` : ''}`;
    starter.value = '';
  });
}

// Other steps call these through nav, so they never import this module back.
nav.syncForm = syncForm;
