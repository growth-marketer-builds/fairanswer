// Asks assistants a question with the user's own key. In the demo the key goes straight from the
// browser to the company that issued it and is never stored; the command line tool reads it from the
// environment.

export interface Provider {
  id: 'anthropic' | 'openai' | 'google';
  name: string;
  label: string;
  model: string;
  keyHint: string;
}

export const PROVIDERS: Provider[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    label: 'OpenAI (ChatGPT models)',
    model: 'gpt-6.1-terra',
    keyHint: 'Starts with sk-',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    label: 'Anthropic (Claude models)',
    model: 'claude-haiku-5-5',
    keyHint: 'Starts with sk-ant-',
  },
  {
    id: 'google',
    name: 'Google',
    label: 'Google (Gemini models)',
    model: 'gemini-3.8-flash',
    keyHint: 'From Google AI Studio',
  },
];

// The same plain instruction for every assistant, so the answers are comparable: answer as you would a customer.
const SYSTEM = 'Answer the question the way you would answer a customer asking you directly. Be concise.';

// With search on, each assistant looks things up on the web first, as the chat apps do, so the answers
// are closer to what customers see there.
async function askAnthropic(key: string, model: string, question: string, search: boolean): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({
    apiKey: key,
    dangerouslyAllowBrowser: typeof window !== 'undefined',
    timeout: 90000,
    maxRetries: 1,
  });
  type Msg = Parameters<typeof client.messages.create>[0]['messages'][number];
  const messages: Msg[] = [{ role: 'user', content: question }];
  let text = '';
  let stop = '';
  const sources: string[] = [];
  // A long search can pause; sending the turn back lets it carry on where it stopped.
  for (let round = 0; round < 3; round++) {
    // The default Haiku model thinks before it answers, and that thinking counts toward max_tokens,
    // so the limit leaves room for both. Haiku has no server-side fallback, so a decline is reported as is.
    const res = await client.messages.create({
      model,
      max_tokens: 6000,
      system: SYSTEM,
      ...(search ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }] } : {}),
      messages,
      stream: false,
    });
    if (res.stop_reason === 'refusal') throw new Error(DECLINED);
    // Half an answer checked as a whole one would mislead, so a cut-off reply is reported instead.
    if (res.stop_reason === 'max_tokens') throw new Error(CUT_OFF);
    // With search on, Claude often says "I'll look that up" before searching. Only the text after the
    // last search result in each reply is the answer a customer would read; text from earlier rounds stays.
    const blocks = res.content as { type: string; text?: string; citations?: { url?: string }[] | null }[];
    const lastSearch = blocks.map((b) => b.type).lastIndexOf('web_search_tool_result');
    const answer = blocks.slice(lastSearch + 1).filter((b) => b.type === 'text');
    text += answer.map((b) => b.text ?? '').join('');
    for (const b of answer) for (const c of b.citations ?? []) if (c.url) sources.push(c.url);
    stop = res.stop_reason ?? '';
    if (stop !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content } as Msg);
  }
  if (stop === 'pause_turn') throw new Error('The search did not finish, so there was no full answer. Try again.');
  if (!text.trim()) throw new Error(EMPTY);
  return withSources(text, sources);
}

const DECLINED = 'The model declined to answer this question.';
const CUT_OFF = 'The answer was cut off before it finished. Try again, or ask a shorter question.';
const EMPTY = 'The reply had no answer in it. Try again.';

/**
 * The chat apps show their sources under the answer, but over the API Claude and Gemini return them
 * separately. Adding them as a Sources line keeps "was the brand's website cited" true to what the
 * assistant used. Links already in the answer are not repeated.
 */
export function withSources(text: string, sources: string[]): string {
  const body = text.trim();
  const seen = new Set<string>();
  const extra = sources.filter((u) => /^https?:\/\//.test(u) && !body.includes(u) && !seen.has(u) && !!seen.add(u));
  return extra.length ? `${body}\n\nSources: ${extra.join(' ')}` : body;
}

async function askOpenAI(key: string, model: string, question: string, search: boolean): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    // A reply that never comes ends with an error the page can show, so the button never stays stuck.
    signal: AbortSignal.timeout(90000),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      instructions: SYSTEM,
      input: question,
      ...(search ? { tools: [{ type: 'web_search' }] } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  // The status goes in the message, so a server error with no number in its text still reads as "busy".
  if (!res.ok)
    throw new Error(`${data?.error?.message ?? `OpenAI returned an error.`} (OpenAI returned ${res.status}.)`);
  if (data?.status === 'incomplete')
    throw new Error(data?.incomplete_details?.reason === 'content_filter' ? DECLINED : CUT_OFF);
  const out: { type?: string; content?: { type?: string; text?: string; annotations?: { url?: string }[] }[] }[] =
    data?.output ?? [];
  const content = out.filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
  const parts = content.filter((c) => c.type === 'output_text');
  const text = typeof data?.output_text === 'string' ? data.output_text : parts.map((c) => c.text ?? '').join('');
  if (!text.trim()) throw new Error(content.some((c) => c.type === 'refusal') ? DECLINED : EMPTY);
  return withSources(
    text,
    parts.flatMap((c) => (c.annotations ?? []).map((a) => a.url ?? '')),
  );
}

async function askGoogle(key: string, model: string, question: string, search: boolean): Promise<string> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      // A reply that never comes ends with an error the page can show, so the button never stays stuck.
      signal: AbortSignal.timeout(90000),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: question }] }],
        ...(search ? { tools: [{ google_search: {} }] } : {}),
      }),
    },
  );
  const data = await res.json().catch(() => ({}));
  // The status goes in the message, so a server error with no number in its text still reads as "busy".
  if (!res.ok)
    throw new Error(`${data?.error?.message ?? `Google returned an error.`} (Google returned ${res.status}.)`);
  const cand = data?.candidates?.[0];
  if (data?.promptFeedback?.blockReason) throw new Error(DECLINED);
  if (cand?.finishReason === 'MAX_TOKENS') throw new Error(CUT_OFF);
  if (/^(?:SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII|RECITATION|IMAGE_SAFETY)$/.test(cand?.finishReason ?? ''))
    throw new Error(DECLINED);
  const parts: { text?: string; thought?: boolean }[] = cand?.content?.parts ?? [];
  // Gemini names each source by its site (for example "example.com"); the link itself is a Google redirect.
  const chunks: { web?: { uri?: string; title?: string; domain?: string } }[] =
    cand?.groundingMetadata?.groundingChunks ?? [];
  const sites = chunks
    .map((c) => c.web?.domain ?? c.web?.title ?? '')
    .filter((d) => /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(d))
    .map((d) => `https://${d}`);
  const text = parts
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('');
  if (!text.trim()) throw new Error(EMPTY);
  return withSources(text, sites);
}

const once = (p: Provider['id'], key: string, model: string, question: string, search: boolean) =>
  p === 'anthropic'
    ? askAnthropic(key, model, question, search)
    : p === 'openai'
      ? askOpenAI(key, model, question, search)
      : askGoogle(key, model, question, search);

/** Asks one question. If web search is not available on that account or model, it asks again without it. */
export async function ask(
  p: Provider['id'],
  key: string,
  model: string,
  question: string,
  search = true,
): Promise<string> {
  try {
    return await once(p, key, model, question, search);
  } catch (e) {
    const m = (e as Error).message;
    if (
      search &&
      /\b(?:web[_\s-]?search|google[_\s-]?search|tool|tools)\b/i.test(m) &&
      !/\b(?:401|403)\b|api[\s_-]?key|unauthori[sz]ed|authentication/i.test(m)
    )
      return once(p, key, model, question, false);
    throw e;
  }
}
