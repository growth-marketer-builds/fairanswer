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
  { id: 'openai', name: 'OpenAI', label: 'OpenAI (ChatGPT models)', model: 'gpt-5-mini', keyHint: 'Starts with sk-' },
  { id: 'anthropic', name: 'Anthropic', label: 'Anthropic (Claude models)', model: 'claude-haiku-5-5', keyHint: 'Starts with sk-ant-' },
  { id: 'google', name: 'Google', label: 'Google (Gemini models)', model: 'gemini-2.5-flash', keyHint: 'From Google AI Studio' },
];

// The same plain instruction for every assistant, so the answers are comparable: answer as you would a customer.
const SYSTEM = 'Answer the question the way you would answer a customer asking you directly. Be concise.';

// With search on, each assistant looks things up on the web first, as the chat apps do, so the answers
// are closer to what customers see there.
async function askAnthropic(key: string, model: string, question: string, search: boolean): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: typeof window !== 'undefined' });
  type Msg = Parameters<typeof client.beta.messages.create>[0]['messages'][number];
  const messages: Msg[] = [{ role: 'user', content: question }];
  let text = '';
  // A long search can pause; sending the turn back lets it carry on where it stopped.
  for (let round = 0; round < 3; round++) {
    // If the model declines, the API answers with another model in the same call.
    const res = await client.beta.messages.create({
      model,
      max_tokens: 2000,
      system: SYSTEM,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      ...(search ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }] } : {}),
      messages,
    });
    if (res.stop_reason === 'refusal') throw new Error('The model declined to answer this question.');
    text += res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    if (res.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content } as Msg);
  }
  return text.trim();
}

async function askOpenAI(key: string, model: string, question: string, search: boolean): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, instructions: SYSTEM, input: question, ...(search ? { tools: [{ type: 'web_search' }] } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? `OpenAI returned ${res.status}.`);
  if (typeof data?.output_text === 'string') return data.output_text.trim();
  const out: { type?: string; content?: { type?: string; text?: string }[] }[] = data?.output ?? [];
  return out
    .filter((o) => o.type === 'message')
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === 'output_text')
    .map((c) => c.text ?? '')
    .join('')
    .trim();
}

async function askGoogle(key: string, model: string, question: string, search: boolean): Promise<string> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: question }] }], ...(search ? { tools: [{ google_search: {} }] } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? `Google returned ${res.status}.`);
  const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? [];
  return parts.map((p) => p.text ?? '').join('').trim();
}

const once = (p: Provider['id'], key: string, model: string, question: string, search: boolean) =>
  p === 'anthropic' ? askAnthropic(key, model, question, search) : p === 'openai' ? askOpenAI(key, model, question, search) : askGoogle(key, model, question, search);

/** Asks one question. If web search is not available on that account or model, it asks again without it. */
export async function ask(p: Provider['id'], key: string, model: string, question: string, search = true): Promise<string> {
  try {
    return await once(p, key, model, question, search);
  } catch (e) {
    const m = (e as Error).message;
    if (search && /\b(?:web[_\s-]?search|google[_\s-]?search|tool|tools)\b/i.test(m) && !/\b(?:401|403)\b|api[\s_-]?key|unauthori[sz]ed|authentication/i.test(m)) return once(p, key, model, question, false);
    throw e;
  }
}
