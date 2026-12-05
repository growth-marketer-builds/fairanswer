// The room: every point is tied to something in the report, or it is dropped.
import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { DEMOS } from '../site/src/demo.js';
import {
  answersWith,
  fixedChallenges,
  parseRoom,
  rivalsInstead,
  roomPrompt,
  verifyChallenge,
} from '../src/core/room.js';

describe('the room', () => {
  for (const d of DEMOS) {
    it(`builds points from the ${d.facts.name} report alone, and every one checks out`, () => {
      const r = check(d.facts, d.answers);
      const c = fixedChallenges(r);
      expect(c.length).toBeGreaterThan(1);
      const v = c.map((x) => verifyChallenge(x, r));
      expect(v.filter((x) => x.status !== 'checked').map((x) => `${x.persona}: ${x.why}`)).toEqual([]);
      const dash = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
      expect(c.every((x) => !dash.test(x.says + x.ask))).toBe(true);
    });
  }

  const d = DEMOS[0]!;
  const r = check(d.facts, d.answers);
  const f = r.results.flatMap((x) => x.findings).find((x) => x.quote.trim())!;

  it('drops made-up quotes, numbers, rivals, counts and readers', () => {
    expect(
      verifyChallenge(
        { persona: 'comms', says: 'x', ask: '', evidence: { kind: 'finding', quote: 'a sentence nobody wrote' } },
        r,
      ).status,
    ).toBe('dropped');
    expect(
      verifyChallenge(
        {
          persona: 'comms',
          says: 'This costs us 8,431 sign-ups a month.',
          ask: '',
          evidence: { kind: 'finding', quote: f.quote },
        },
        r,
      ).why,
    ).toMatch(/8431/);
    expect(
      verifyChallenge({ persona: 'growth', says: 'x', ask: '', evidence: { kind: 'rival', name: 'Nobodyco' } }, r)
        .status,
    ).toBe('dropped');
    const k = f.kind;
    expect(
      verifyChallenge(
        {
          persona: 'sceptic',
          says: 'x',
          ask: '',
          evidence: { kind: 'pattern', problem: k, count: answersWith(r, k) + 1 },
        },
        r,
      ).why,
    ).toMatch(/wrong count/);
    expect(verifyChallenge({ persona: 'ceo' as never, says: 'x', ask: '' }, r).status).toBe('dropped');
  });

  it('checks a real finding and points at its answer', () => {
    const v = verifyChallenge(
      {
        persona: 'customer',
        says: 'That is not what I was told.',
        ask: '',
        evidence: { kind: 'finding', quote: f.quote },
      },
      r,
    );
    expect(v.status).toBe('checked');
    expect(v.finding?.id).toBe(f.id);
    expect(v.answerId).toBe(f.answerId);
  });

  it('marks words with no check behind them as one reader’s view', () => {
    const words = r.results[0]!.answer.text.split(/\s+/).slice(0, 3).join(' ');
    expect(
      verifyChallenge({ persona: 'comms', says: 'Odd tone.', ask: '', evidence: { kind: 'quote', quote: words } }, r)
        .status,
    ).toBe('opinion');
  });

  it('counts rivals only where the brand was left out', () => {
    for (const x of rivalsInstead(r))
      expect(r.results.filter((y) => !y.mentioned && y.competitorsNamed.includes(x.name)).length).toBe(x.count);
  });

  it('sends the evidence list and reads the reply back', () => {
    const { user } = roomPrompt(r);
    expect(user).toContain(f.quote);
    const got = parseRoom(
      '{"challenges":[{"persona":"growth","says":"We are missing.","ask":"Fix it.","kind":"rival","quote":"","name":"Quillmoor","problem":"","count":0},{"persona":"sceptic","says":"Hm","ask":"","kind":"pattern","quote":"","name":"","problem":"nonsense","count":2}]}',
    );
    expect(got[0]!.evidence).toEqual({ kind: 'rival', name: 'Quillmoor' });
    expect(got[1]!.evidence).toBeUndefined();
    expect(() => parseRoom('nope')).toThrow('could not be read');
  });
});

describe('what the room will not let through', () => {
  const d = DEMOS.find((x) => x.id === 'kestrova')!;
  const r = check(d.facts, d.answers);
  const f = r.results.flatMap((x) => x.findings).find((x) => x.quote.trim().split(/\s+/).length >= 3)!;
  it('drops a number written in words that nothing in the report has', () => {
    expect(
      verifyChallenge(
        {
          persona: 'growth',
          says: 'We lost thirty deals to this last quarter.',
          ask: '',
          evidence: { kind: 'finding', quote: f.quote },
        },
        r,
      ).status,
    ).toBe('dropped');
    expect(
      verifyChallenge(
        {
          persona: 'growth',
          says: 'We lost three deals to this.',
          ask: '',
          evidence: { kind: 'finding', quote: f.quote },
        },
        r,
      ).status,
    ).toBe('dropped');
  });
  it('keeps a count of the answers, written either way', () => {
    expect(
      verifyChallenge(
        {
          persona: 'sceptic',
          says: 'Two of three answers get this wrong.',
          ask: 'Ask two or three more times.',
          evidence: { kind: 'finding', quote: f.quote },
        },
        r,
      ).status,
    ).not.toBe('dropped');
  });
  it('drops a quote too short to point at anything', () => {
    expect(
      verifyChallenge(
        { persona: 'comms', says: 'Look at this.', ask: '', evidence: { kind: 'finding', quote: 'is' } },
        r,
      ).status,
    ).toBe('dropped');
    expect(
      verifyChallenge(
        { persona: 'comms', says: 'Look at this.', ask: '', evidence: { kind: 'quote', quote: 'coins' } },
        r,
      ).status,
    ).toBe('dropped');
  });
  it('does not call a repeat a pattern with fewer than five answers', () => {
    const says = fixedChallenges(r)
      .map((c) => c.says)
      .join(' ');
    expect(says).not.toMatch(/a pattern, not a slip/);
  });
});
