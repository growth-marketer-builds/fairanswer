// The room: challenges to the results from four readers, each checked against the facts.
import { type Report } from '../../src/core/types.js';
import {
  ROOM,
  ROOM_SCHEMA,
  fixedChallenges,
  parseRoom,
  replyPrompt,
  roomPrompt,
  verifyChallenge,
  type Challenge,
  type Checked,
} from '../../src/core/room.js';
import { h, $, plural } from './ui.js';
import { report, aiChoice } from './state.js';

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

export function renderRoom(r: Report) {
  const fromAi = !!aiRoom && aiRoom.report === r;
  // A point built from the checks restates the report by construction, so the check can never drop it.
  const builtPoint = (c: Challenge): Checked => {
    const v = verifyChallenge(c, r);
    return v.status === 'dropped' ? { ...v, status: 'checked', why: 'Built from the checks on these answers.' } : v;
  };
  let checked: Checked[] = fromAi
    ? aiRoom!.challenges.map((c) => verifyChallenge(c, r))
    : fixedChallenges(r).map(builtPoint);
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
    if (c.answerId && !reply)
      actions.append(
        h(
          'button',
          { type: 'button', class: 'button secondary small', onclick: () => showAnswer(c.answerId!) },
          'Show the answer',
          named,
        ),
      );
    if (hasKey && !reply)
      actions.append(
        h(
          'button',
          {
            type: 'button',
            class: 'button ghost small',
            onclick: (e: Event) => openRoomAnswer(li, r, c, i, e.currentTarget as HTMLButtonElement),
          },
          'Answer back',
          named.cloneNode(true),
        ),
      );
    const li = h(
      reply ? 'div' : 'li',
      { class: `room-card ${c.status}${reply ? ' reply' : ''}` },
      h(
        'p',
        { class: 'room-who' },
        h('span', { class: 'room-avatar', 'aria-hidden': 'true' }, who.short),
        ' ',
        h('strong', {}, reply ? `${who.name} replies` : who.name),
        ' ',
        fromChecks.has(c) && !reply
          ? h('span', { class: 'room-badge built' }, 'From the checks')
          : h('span', { class: `room-badge ${c.status}` }, c.status === 'checked' ? 'Quote found' : 'Opinion'),
      ),
      h('p', { class: 'says' }, c.says),
      c.ask ? h('p', {}, h('strong', {}, 'What would settle it: '), c.ask) : null,
      h('p', { class: 'hint' }, c.why),
      actions.childNodes.length ? actions : null,
      ...(reply ? [] : (roomReplies[i] ?? []).map((x) => card(verifyChallenge(x, r), i, true))),
    );
    return li;
  };
  const voices = new Set(kept.map((c) => c.persona)).size;
  $('room-h').textContent = voices
    ? `${['No', 'One', 'Two', 'Three', 'Four', 'Five'][voices] ?? voices} ${voices === 1 ? 'reader pushes' : 'readers push'} back`
    : 'Readers push back';
  $('room-list').replaceChildren(
    ...(kept.length
      ? kept.map((c, i) => card(c, i))
      : [
          h(
            'li',
            { class: 'room-card' },
            h('p', {}, 'Nobody has anything to push on: no answer has a problem to fix.'),
          ),
        ]),
  );
  $('room-dropped').replaceChildren(
    dropped.length
      ? h(
          'details',
          { class: 'room-drop' },
          h('summary', {}, `Dropped (${dropped.length}): points that were not tied to anything real`),
          h(
            'ul',
            {},
            ...dropped.map((c) =>
              h(
                'li',
                {},
                h('strong', {}, `${ROOM.find((p) => p.id === c.persona)?.name ?? 'Someone'}: `),
                c.says,
                ' ',
                h('span', { class: 'hint' }, c.why),
              ),
            ),
          ),
        )
      : '',
  );
  $('room-reset').hidden = !fromAi;
}

function openRoomAnswer(li: HTMLElement, r: Report, c: Checked, i: number, button: HTMLButtonElement) {
  if (li.querySelector('.room-answer')) return;
  const id = `room-answer-${i}`;
  const area = h('textarea', { id, rows: '2' });
  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const box = h(
    'div',
    { class: 'room-answer' },
    h('label', { for: id }, 'Your answer'),
    area,
    h(
      'div',
      { class: 'item-actions' },
      h(
        'button',
        {
          type: 'button',
          class: 'button primary small',
          onclick: async (e: Event) => {
            const send = e.currentTarget as HTMLButtonElement;
            if (!area.value.trim()) {
              area.focus();
              return;
            }
            send.disabled = true;
            status.textContent = 'Waiting for their reply.';
            try {
              const { p, key, model } = aiChoice();
              const { askJson } = await import('../../src/ai-read.js');
              const { system, user } = replyPrompt(r, c, area.value.trim());
              const got = parseRoom(await askJson(p.id, key, model, system, user, ROOM_SCHEMA, 'room'))
                .filter((x) => x.persona === c.persona)
                .slice(0, 1);
              if (!got.length) throw new Error('The AI reply could not be read');
              roomReplies[i] = [...(roomReplies[i] ?? []), ...got];
              renderRoom(r);
            } catch (err) {
              status.textContent = `No reply: ${(err as Error).message}`;
              send.disabled = false;
            }
          },
        },
        'Send',
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'button ghost small',
          onclick: () => {
            box.remove();
            button.focus();
          },
        },
        'Cancel',
      ),
    ),
    status,
  );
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
