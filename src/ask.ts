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
  { id: 'anthropic', name: 'Anthropic', label: 'Anthropic (Claude models)', model: 'claude-opus-5-5', keyHint: 'Starts with sk-ant-' },
  { id: 'google', name: 'Google', label: 'Google (Gemini models)', model: 'gemini-2.5-flash', keyHint: 'From Google AI Studio' },
];

// The same plain instruction for every assistant, so the answers are comparable: answer as you would a customer.
const SYSTEM = 'Answer the question the way you would answer a customer asking you directly. Be concise.';

async function askAnthropic(key: string, model: string, question: string): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: typeof window !== 'undefined' });
  // If the model declines, the API answers with another model in the same call.
  const res = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    system: SYSTEM,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content: question }],
  });
  if (res.stop_reason === 'refusal') throw new Error('The model declined to answer this question.');
  return res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
}

async function askOpenAI(key: string, model: string, question: string): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: question }] }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? `OpenAI returned ${res.status}.`);
  return String(data?.choices?.[0]?.message?.content ?? '').trim();
}

async function askGoogle(key: string, model: string, question: string): Promise<string> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: question }] }] }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? `Google returned ${res.status}.`);
  const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? [];
  return parts.map((p) => p.text ?? '').join('').trim();
}

export async function ask(p: Provider['id'], key: string, model: string, question: string): Promise<string> {
  if (p === 'anthropic') return askAnthropic(key, model, question);
  if (p === 'openai') return askOpenAI(key, model, question);
  return askGoogle(key, model, question);
}
