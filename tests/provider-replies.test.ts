// Replies shaped exactly as each AI company's API sends them, with web search on. Every brand here is made up.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ask, withSources } from '../src/ask.js';
import { check } from '../src/core/engine.js';
import { toCsv } from '../src/export/report.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

describe('answers from each API', () => {
  it('OpenAI: keeps the answer and its cited link', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        reply({
          output: [
            { type: 'web_search_call', status: 'completed' },
            {
              type: 'message',
              content: [
                {
                  type: 'output_text',
                  text: 'Loomwell Pro is $12 a month ([loomwell.io](https://loomwell.io/pricing)).',
                  annotations: [{ type: 'url_citation', url: 'https://loomwell.io/pricing' }],
                },
              ],
            },
          ],
        }),
      ),
    );
    expect(await ask('openai', 'k', 'gpt-5-mini', 'How much is Loomwell Pro?')).toBe(
      'Loomwell Pro is $12 a month ([loomwell.io](https://loomwell.io/pricing)).',
    );
  });

  it('Anthropic: drops the "let me search" line and adds the cited pages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        reply({
          id: 'msg_1',
          type: 'message',
          role: 'assistant',
          model: 'claude-haiku-5-5',
          stop_reason: 'end_turn',
          usage: { input_tokens: 1, output_tokens: 1 },
          content: [
            { type: 'thinking', thinking: '', signature: 's' },
            { type: 'text', text: "I'll search for Loomwell pricing." },
            { type: 'server_tool_use', id: 't1', name: 'web_search', input: { query: 'Loomwell pricing' } },
            {
              type: 'web_search_tool_result',
              tool_use_id: 't1',
              content: [
                {
                  type: 'web_search_result',
                  url: 'https://reviews.example/loomwell',
                  title: 'Loomwell reviews',
                  encrypted_content: 'x',
                },
              ],
            },
            { type: 'text', text: 'Loomwell Pro is ' },
            {
              type: 'text',
              text: '$12 a month.',
              citations: [
                {
                  type: 'web_search_result_location',
                  url: 'https://reviews.example/loomwell',
                  title: 'Loomwell reviews',
                  cited_text: 'x',
                  encrypted_index: 'y',
                },
              ],
            },
          ],
        }),
      ),
    );
    expect(await ask('anthropic', 'k', 'claude-haiku-5-5', 'q')).toBe(
      'Loomwell Pro is $12 a month.\n\nSources: https://reviews.example/loomwell',
    );
  });

  it('Google: adds the sites it searched, which the API returns apart from the text', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        reply({
          candidates: [
            {
              content: { parts: [{ text: 'Loomwell Pro is $12 a month.' }] },
              finishReason: 'STOP',
              groundingMetadata: {
                groundingChunks: [
                  {
                    web: {
                      uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/x',
                      title: 'loomwell.io',
                    },
                  },
                  { web: { uri: 'https://x', title: 'Loomwell pricing page' } },
                ],
              },
            },
          ],
        }),
      ),
    );
    expect(await ask('google', 'k', 'gemini-2.5-flash', 'q')).toBe(
      'Loomwell Pro is $12 a month.\n\nSources: https://loomwell.io',
    );
  });

  it('Google: a safety stop is reported, not checked as an empty answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply({ candidates: [{ finishReason: 'SAFETY' }] })),
    );
    await expect(ask('google', 'k', 'm', 'q')).rejects.toThrow(/declined/);
  });

  it('a wrong key is not retried without search', async () => {
    const f = vi.fn(async () => reply({ error: { message: 'Incorrect API key provided' } }, 401));
    vi.stubGlobal('fetch', f);
    await expect(ask('openai', 'k', 'm', 'q')).rejects.toThrow(/API key/);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('replies with no full answer are reported, never counted', () => {
  const cases: [string, 'anthropic' | 'openai' | 'google', unknown, RegExp][] = [
    [
      'Claude cut off',
      'anthropic',
      {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'x',
        stop_reason: 'max_tokens',
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [{ type: 'text', text: 'Loomwell costs' }],
      },
      /cut off/,
    ],
    [
      'Claude search never finished',
      'anthropic',
      {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'x',
        stop_reason: 'pause_turn',
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [],
      },
      /did not finish/,
    ],
    [
      'OpenAI incomplete',
      'openai',
      { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [] },
      /cut off/,
    ],
    [
      'OpenAI refusal',
      'openai',
      { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'No.' }] }] },
      /declined/,
    ],
    ['Gemini cut off', 'google', { candidates: [{ finishReason: 'MAX_TOKENS' }] }, /cut off/],
    ['Gemini blocked question', 'google', { promptFeedback: { blockReason: 'SAFETY' } }, /declined/],
    ['Gemini recitation', 'google', { candidates: [{ finishReason: 'RECITATION' }] }, /declined/],
    ['Gemini empty', 'google', { candidates: [{ finishReason: 'STOP', content: { parts: [] } }] }, /no answer/],
  ];
  for (const [name, p, body, msg] of cases) {
    it(name, async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => reply(body)),
      );
      await expect(ask(p, 'k', 'm', 'q', false)).rejects.toThrow(msg);
    });
  }

  it('keeps Claude text from an earlier search round', async () => {
    const msg = (content: unknown[], stop: string) =>
      reply({
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'x',
        stop_reason: stop,
        usage: { input_tokens: 1, output_tokens: 1 },
        content,
      });
    const search = [
      { type: 'server_tool_use', id: 't', name: 'web_search', input: {} },
      { type: 'web_search_tool_result', tool_use_id: 't', content: [] },
    ];
    const f = vi
      .fn()
      .mockResolvedValueOnce(msg([...search, { type: 'text', text: 'Loomwell is a planning app. ' }], 'pause_turn'))
      .mockResolvedValueOnce(msg([...search, { type: 'text', text: 'It costs $5 a month.' }], 'end_turn'));
    vi.stubGlobal('fetch', f);
    expect(await ask('anthropic', 'k', 'm', 'q')).toBe('Loomwell is a planning app. It costs $5 a month.');
  });
});

describe('sources line', () => {
  it('lists each new link once and skips links already in the answer', () => {
    expect(
      withSources('See https://a.io for more.', ['https://a.io', 'https://b.io', 'https://b.io', 'not a link']),
    ).toBe('See https://a.io for more.\n\nSources: https://b.io');
    expect(withSources(' Plain answer. ', [])).toBe('Plain answer.');
  });

  it('counts the brand website as cited when it is only in the sources', () => {
    const facts = toFacts({ ...emptyForm(), name: 'Loomwell', domain: 'loomwell.io', category: 'software' });
    const r = check(facts, [
      {
        id: 'a',
        assistant: 'Gemini',
        question: 'What is Loomwell?',
        text: withSources('Loomwell is a planning app.', ['https://loomwell.io']),
      },
    ]);
    expect(r.results[0]!.citesBrand).toBe(true);
  });
});

describe('quoted words in the spreadsheet', () => {
  it('drops half a bold marker when the quote starts inside bold text', () => {
    const facts = toFacts({
      ...emptyForm(),
      name: 'Loomwell',
      category: 'software',
      figures: [{ label: 'Free trial', value: '14 days', was: '', words: '', note: '' }],
    });
    const r = check(facts, [
      {
        id: 'a',
        assistant: 'ChatGPT',
        question: 'How long is the trial?',
        text: '**How long is the trial?** Loomwell offers a 30-day free trial.',
      },
    ]);
    const csv = toCsv(r);
    expect(csv).toContain('30-day free trial');
    expect(csv).not.toContain('**');
  });

  it('reads a table row from the reply as plain words', () => {
    const facts = toFacts({
      ...emptyForm(),
      name: 'Loomwell',
      category: 'software',
      figures: [{ label: 'Pro price', value: '$15 per user per month', was: '', words: '', note: '' }],
    });
    const r = check(facts, [
      {
        id: 'a',
        assistant: 'ChatGPT',
        question: 'How much is Loomwell Pro?',
        text: '| Plan | Price |\n|---|---|\n| Loomwell Pro | $25 per user per month |',
      },
    ]);
    const words = toCsv(r).split('\r\n').slice(1).join('\n');
    expect(words).not.toMatch(/\| *\$25/);
  });
});
