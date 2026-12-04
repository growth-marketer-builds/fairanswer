// Replies shaped exactly as each AI company's API sends them, with web search on. Every brand here is made up.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ask, withSources } from '../src/ask.js';
import { check } from '../src/core/engine.js';
import { toCsv } from '../src/export/report.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

describe('answers from each API', () => {
  it('OpenAI: keeps the answer and its cited link', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply({
      output: [
        { type: 'web_search_call', status: 'completed' },
        { type: 'message', content: [{ type: 'output_text', text: 'Loomwell Pro is $12 a month ([loomwell.io](https://loomwell.io/pricing)).', annotations: [{ type: 'url_citation', url: 'https://loomwell.io/pricing' }] }] },
      ],
    })));
    expect(await ask('openai', 'k', 'gpt-5-mini', 'How much is Loomwell Pro?')).toBe('Loomwell Pro is $12 a month ([loomwell.io](https://loomwell.io/pricing)).');
  });

  it('Anthropic: drops the "let me search" line and adds the cited pages', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply({
      id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 },
      content: [
        { type: 'thinking', thinking: '', signature: 's' },
        { type: 'text', text: "I'll search for Loomwell pricing." },
        { type: 'server_tool_use', id: 't1', name: 'web_search', input: { query: 'Loomwell pricing' } },
        { type: 'web_search_tool_result', tool_use_id: 't1', content: [{ type: 'web_search_result', url: 'https://reviews.example/loomwell', title: 'Loomwell reviews', encrypted_content: 'x' }] },
        { type: 'text', text: 'Loomwell Pro is ' },
        { type: 'text', text: '$12 a month.', citations: [{ type: 'web_search_result_location', url: 'https://reviews.example/loomwell', title: 'Loomwell reviews', cited_text: 'x', encrypted_index: 'y' }] },
      ],
    })));
    expect(await ask('anthropic', 'k', 'claude-haiku-5-5', 'q')).toBe('Loomwell Pro is $12 a month.\n\nSources: https://reviews.example/loomwell');
  });

  it('Google: adds the sites it searched, which the API returns apart from the text', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply({
      candidates: [{ content: { parts: [{ text: 'Loomwell Pro is $12 a month.' }] }, finishReason: 'STOP', groundingMetadata: { groundingChunks: [{ web: { uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/x', title: 'loomwell.io' } }, { web: { uri: 'https://x', title: 'Loomwell pricing page' } }] } }],
    })));
    expect(await ask('google', 'k', 'gemini-2.5-flash', 'q')).toBe('Loomwell Pro is $12 a month.\n\nSources: https://loomwell.io');
  });

  it('Google: a safety stop is reported, not checked as an empty answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply({ candidates: [{ finishReason: 'SAFETY' }] })));
    await expect(ask('google', 'k', 'm', 'q')).rejects.toThrow(/declined/);
  });

  it('a wrong key is not retried without search', async () => {
    const f = vi.fn(async () => reply({ error: { message: 'Incorrect API key provided' } }, 401));
    vi.stubGlobal('fetch', f);
    await expect(ask('openai', 'k', 'm', 'q')).rejects.toThrow(/API key/);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('sources line', () => {
  it('lists each new link once and skips links already in the answer', () => {
    expect(withSources('See https://a.io for more.', ['https://a.io', 'https://b.io', 'https://b.io', 'not a link'])).toBe('See https://a.io for more.\n\nSources: https://b.io');
    expect(withSources(' Plain answer. ', [])).toBe('Plain answer.');
  });

  it('counts the brand website as cited when it is only in the sources', () => {
    const facts = toFacts({ ...emptyForm(), name: 'Loomwell', domain: 'loomwell.io', category: 'software' });
    const r = check(facts, [{ id: 'a', assistant: 'Gemini', question: 'What is Loomwell?', text: withSources('Loomwell is a planning app.', ['https://loomwell.io']) }]);
    expect(r.results[0]!.citesBrand).toBe(true);
  });
});

describe('quoted words in the spreadsheet', () => {
  it('drops half a bold marker when the quote starts inside bold text', () => {
    const facts = toFacts({ ...emptyForm(), name: 'Loomwell', category: 'software', figures: [{ label: 'Free trial', value: '14 days', was: '', words: '', note: '' }] });
    const r = check(facts, [{ id: 'a', assistant: 'ChatGPT', question: 'How long is the trial?', text: '**How long is the trial?** Loomwell offers a 30-day free trial.' }]);
    const csv = toCsv(r);
    expect(csv).toContain('30-day free trial');
    expect(csv).not.toContain('**');
  });
});
