// Step 3: the questions and the answers pasted from each assistant.
import { longDate } from '../../src/core/dates.js';
import { suggestQuestions, toFacts } from './facts.js';
import { PROVIDERS } from '../../src/ask.js';
import { splitReply } from '../../src/core/split.js';
import { h, $, plural, MAX_ANSWER, store, save, copyText } from './ui.js';
import {
  state,
  report,
  keyMemory,
  modelMemory,
  providerOf,
  aiChoice,
  fullChosen,
  newDraft,
  brand,
  persist,
} from './state.js';
import { part } from './results-panels.js';
import { lastRun } from './brands-view.js';
import { nav } from './nav.js';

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

export function renderDrafts() {
  ensureDrafts();
  const b = brand();
  const last = b && !state.demo ? lastRun(b) : undefined;
  $('check-note').hidden = !last;
  if (b && last)
    $('check-note').textContent =
      `${b.form.name.trim()} was last checked on ${longDate(last.date)}. Questions from earlier checks stay here, so you can ask them again and compare. Add new ones at the bottom.`;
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
          h(
            'div',
            { class: 'ask-in' },
            h('span', { class: 'hint' }, 'Ask in'),
            ...ASK_IN.map((a) =>
              h(
                'a',
                {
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
                },
                a.name,
                h('span', { class: 'visually-hidden' }, ` (question ${i + 1}, opens in a new tab)`),
              ),
            ),
          ),
          h('div', { class: 'field wide' }, h('label', { for: tId }, 'Its answer, pasted in'), text),
          h(
            'div',
            { class: 'paste-row' },
            h(
              'button',
              {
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
              },
              'Paste answer',
              h('span', { class: 'visually-hidden' }, ` for question ${i + 1}`),
            ),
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

export function setupAnswers() {
  document.body.append(
    h(
      'datalist',
      { id: 'assistant-names' },
      ...['ChatGPT', 'Gemini', 'Claude', 'Perplexity', 'Copilot', 'Google AI Overview', 'Meta AI', 'Grok'].map((n) =>
        h('option', { value: n }),
      ),
    ),
  );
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
      `Answer each question on its own, under its number.\n\n${state.drafts
        .map((d) => d.question.trim())
        .filter(Boolean)
        .map((q, i) => `${i + 1}. ${q}`)
        .join('\n')}`,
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
    const parts = splitReply(
      reply,
      asked.map((d) => d.question),
    );
    if (!parts) {
      status.textContent =
        'FairAnswer could not find the questions in that reply. Paste each answer under its own question instead.';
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
      void nav.runAiRead();
      return;
    }
    nav.goTo(3, false);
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
          const target =
            state.drafts.find((d) => d.question.trim() === q && d.assistant.trim() === label) ??
            state.drafts.find((d) => d.question.trim() === q && !d.text.trim());
          if (target) Object.assign(target, { assistant: label, text });
          else state.drafts.push(newDraft(q, label, text));
          got++;
        } catch (err) {
          const message = (err as Error).message;
          const stopAsking = () => (done += questions.length - questions.indexOf(q) - 1);
          // Some company accounts block use from a web page. The key is fine, so it is not called wrong.
          if (/\bCORS\b|from (?:a|the) browser|browser access/i.test(message)) {
            failed.push(
              `Your ${p.name} account does not allow use from a web page. An admin can allow it, or use a personal key.`,
            );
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
          if (
            /\b(?:401|403)\b|api[\s_-]?key|unauthori[sz]ed|authentication|permission|invalid.{0,20}key/i.test(message)
          ) {
            failed.push(`Your ${p.name} key was not accepted. Check that you copied the whole key.`);
            done += questions.length - questions.indexOf(q) - 1;
            break;
          }
          if (/\b429\b|rate.?limit|quota|credit|billing|insufficient/i.test(message)) {
            // Out of credit or over the limit: the next questions would fail the same way.
            failed.push(`${p.name} said the account has hit its usage limit or has no credit left.`);
            done += questions.length - questions.indexOf(q) - 1;
            break;
          } else if (/timed?\s?out|timeout|aborted/i.test(message))
            failed.push(`${p.name} took too long to answer. Try again, or ask fewer questions at once.`);
          else if (/failed to fetch|network|load failed|connection/i.test(message))
            failed.push(`Could not reach ${p.name}. Check your connection and try again.`);
          else if (/\b5\d\d\b|overloaded|server error|unavailable|returned 5/i.test(message))
            failed.push(`${p.name} is busy right now. Try again in a few minutes.`);
          else failed.push(`${p.name}: ${message}`);
        }
      }
    }
    persist();
    renderDrafts();
    btn.disabled = false;
    const problems = [...new Set(failed)];
    status.textContent =
      got === total
        ? `Got all ${total} answers. They are in the list above.`
        : `Got ${got} of ${total} answers. ${problems.join(' ')}`;
  });
}
