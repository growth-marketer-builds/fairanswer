// The optional AI read. The checks run first, in the browser, for free. If the person turns this on and gives
// their own key, the brand's facts and the answers go from their browser straight to the AI company they picked,
// which reads each answer for meaning and names anything the checks missed: a wrong fact said in other words,
// slang, numbers in words, a claim split across sentences. Nothing else is sent, and the key is never stored.
//
// The AI can only point at words that are really in an answer, and only at problems measured against the facts
// the person gave. Anything else it says is dropped, so it cannot quote text that is not there.
import type { Answer, BrandFacts, Finding, Kind, Report, Severity } from './core/types.js';

export interface AiItem {
  /** Which answer, counted from 1 as the prompt lists them. */
  answer: number;
  /** Exact words from that answer. */
  quote: string;
  kind: 'wrong-fact' | 'risky-claim' | 'out-of-date';
  severity: 'high' | 'medium';
  /** What is wrong, in one plain sentence. */
  problem: string;
  /** The brand's own fact that shows it, in one sentence, when there is one. */
  fact: string;
}

export const AI_READ_SCHEMA = {
  type: 'object',
  properties: {
    problems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          answer: { type: 'integer' },
          quote: { type: 'string' },
          kind: { type: 'string', enum: ['wrong-fact', 'risky-claim', 'out-of-date'] },
          severity: { type: 'string', enum: ['high', 'medium'] },
          problem: { type: 'string' },
          fact: { type: 'string' },
        },
        required: ['answer', 'quote', 'kind', 'severity', 'problem', 'fact'],
        additionalProperties: false,
      },
    },
  },
  required: ['problems'],
  additionalProperties: false,
} as const;

/** The brand's facts as plain lines, the way the person gave them. */
export function factLines(f: BrandFacts): string[] {
  const out: string[] = [`Brand: ${f.name}${f.aliases.length ? ` (also called ${f.aliases.join(', ')})` : ''}${f.domain ? `, ${f.domain}` : ''}.`];
  for (const x of f.figures) out.push(`${x.label}: ${x.value}${x.previous?.length ? ` (old value, no longer current: ${x.previous.join(', ')})` : ''}.${x.note && !x.note.startsWith(x.label) ? ` ${x.note}` : ''}`);
  for (const p of f.products) out.push(p.note || `${f.name} ${p.offered ? 'offers' : 'does not offer'} ${p.name}.`);
  for (const m of f.markets) out.push(m.note || `${f.name} is ${m.available ? '' : 'not '}available in ${m.market}.`);
  for (const r of f.regulation) out.push(r.note);
  for (const p of f.protection) out.push(p.note);
  if (f.risky && f.riskNote) out.push(`Risk: ${f.riskNote}`);
  return out.filter(Boolean);
}

export function aiReadPrompt(facts: BrandFacts, report: Report, pageText = ''): { system: string; user: string } {
  const answers = report.results
    .map((r, i) => {
      const found = r.findings.length ? r.findings.map((f) => `   - already flagged: "${f.quote}" (${f.plain})`).join('\n') : '   - nothing flagged yet';
      return `Answer ${i + 1} (${r.answer.assistant}). Question: ${r.answer.question}\n<<<\n${r.answer.text}\n>>>\n${found}`;
    })
    .join('\n\n');
  const system =
    `You check what AI assistants say about ${facts.name} against the brand's own facts, after an automated check has run. ` +
    'Read each answer for meaning, including paraphrase, slang, numbers written in words, prices in tables and claims split across sentences. ' +
    'Report only clear problems the automated check has not already flagged: a fact that contradicts the brand facts (a wrong or old price, ' +
    'a tiered or two-rate price given as one flat rate, a product or feature the brand does not offer, a place it does not serve, ' +
    'a wrong regulator status or protection, a wrong limit or trial length), a promise no one can make (guaranteed returns, savings or ' +
    'approval, always the lowest price), or a launch the brand has not announced. ' +
    'Do not flag anything the facts do not settle, anything already flagged, hedges, correct denials, or an old price the answer says is old. ' +
    'Quote the answer exactly, a few words copied character for character from one answer. If nothing more is wrong, return an empty list.';
  const user =
    `The brand facts:\n${factLines(facts).map((l) => `- ${l}`).join('\n')}` +
    (pageText.trim() ? `\n\nThe brand's own page, as the person pasted it:\n<<<\n${pageText.trim().slice(0, 6000)}\n>>>` : '') +
    `\n\nThe answers:\n\n${answers}\n\n` +
    'Return JSON: {"problems":[{"answer":1,"quote":"...","kind":"wrong-fact|risky-claim|out-of-date","severity":"high|medium","problem":"one plain sentence","fact":"the brand fact that shows it, or empty"}]}';
  return { system, user };
}

/** Pulls the JSON out of a reply, even if the model wrapped it in a code fence or a sentence. */
export function parseAiRead(raw: string): AiItem[] {
  // A reply with no readable list is an error, so it is never reported as "nothing more found".
  const unreadable = () => new Error('The AI reply could not be read.');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) throw unreadable();
  let data: { problems?: unknown };
  try {
    data = JSON.parse(raw.slice(start, end + 1)) as { problems?: unknown };
  } catch {
    throw unreadable();
  }
  if (!Array.isArray(data.problems)) throw unreadable();
  return data.problems.flatMap((p) => {
    const o = p as Record<string, unknown>;
    const kind = o.kind === 'risky-claim' || o.kind === 'out-of-date' ? o.kind : 'wrong-fact';
    return typeof o.answer === 'number' && typeof o.quote === 'string' && typeof o.problem === 'string' && o.quote.trim() && o.problem.trim()
      ? [{ answer: o.answer, quote: o.quote, kind, severity: o.severity === 'medium' ? 'medium' : 'high', problem: o.problem.trim(), fact: typeof o.fact === 'string' ? o.fact.trim() : '' } as AiItem]
      : [];
  });
}

const squash = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').toLowerCase();

/** Where a quote sits in an answer, matched loosely on quotes and spaces, or -1. */
function locate(text: string, quote: string): { start: number; end: number } | null {
  const flat = squash(text);
  const q = squash(quote.trim().replace(/^["“']|["”']$/g, ''));
  if (q.length < 3) return null;
  const at = flat.indexOf(q);
  if (at < 0) return null;
  // Map the squashed position back: walk the text, counting characters the way squash does.
  let i = 0;
  let k = 0;
  const map: number[] = [];
  while (i < text.length) {
    const ws = /\s/.test(text[i]!);
    if (ws) {
      let j = i;
      while (j < text.length && /\s/.test(text[j]!)) j++;
      map[k++] = i;
      i = j;
    } else {
      map[k++] = i++;
    }
  }
  map[k] = text.length;
  return { start: map[at]!, end: map[at + q.length] ?? text.length };
}

const KIND_WHY: Record<AiItem['kind'], string> = {
  'wrong-fact': 'Customers act on what the assistant says, then feel misled when the brand says otherwise.',
  'risky-claim': 'It promises something no one can promise, and the brand gets the blame when it does not happen.',
  'out-of-date': 'Customers expect a price or rule that no longer applies.',
};

/**
 * Adds the AI's items to the report, keeping only those that quote words really in that answer and that do not
 * sit on a problem the checks already found, and counts the totals again.
 */
export function withAiRead(report: Report, items: AiItem[], provider: string): { report: Report; added: number } {
  let added = 0;
  let n = 0;
  const results = report.results.map((r, i) => {
    const extra: Finding[] = [];
    for (const it of items.filter((x) => x.answer === i + 1)) {
      const at = locate(r.answer.text, it.quote);
      if (!at) continue;
      const overlaps = [...r.findings, ...extra].some((f) => f.start < at.end && at.start < f.end);
      if (overlaps) continue;
      extra.push({
        id: `ai${++n}`,
        answerId: r.answer.id,
        kind: it.kind as Kind,
        severity: it.severity as Severity,
        plain: it.problem,
        quote: r.answer.text.slice(at.start, at.end),
        start: at.start,
        end: at.end,
        ...(it.fact ? { fact: it.fact } : {}),
        why: KIND_WHY[it.kind],
        fix: `Check this against your own page, and publish the right fact plainly so assistants can quote it. Found by the AI read (${provider}).`,
        check: 'ai-read',
      });
    }
    added += extra.length;
    return extra.length ? { ...r, findings: [...r.findings, ...extra].sort((a, b) => a.start - b.start) } : r;
  });
  const findings = results.flatMap((r) => r.findings);
  const bySeverity: Record<Severity, number> = { high: 0, medium: 0, low: 0 };
  const byKind = Object.fromEntries(Object.keys(report.totals.byKind).map((k) => [k, 0])) as Record<Kind, number>;
  for (const f of findings) {
    bySeverity[f.severity]++;
    byKind[f.kind]++;
  }
  return { report: { ...report, results, totals: { ...report.totals, findings: findings.length, bySeverity, byKind } }, added };
}

const DECLINED = 'The model declined to read these answers.';
const CUT_OFF = 'The AI reply was cut off before it finished. Try fewer answers at once.';

async function readAnthropic(key: string, model: string, system: string, user: string): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: typeof window !== 'undefined', timeout: 120000, maxRetries: 1 });
  // Newer Claude models think before they answer and that thinking counts toward max_tokens, so the limit
  // leaves room for both and the list is never cut off halfway.
  const res = await client.messages.create({
    model,
    max_tokens: 16000,
    system,
    messages: [{ role: 'user', content: user }],
    output_config: { format: { type: 'json_schema', schema: AI_READ_SCHEMA } },
    stream: false,
  } as Parameters<typeof client.messages.create>[0]);
  if ('stop_reason' in res && res.stop_reason === 'refusal') throw new Error(DECLINED);
  if ('stop_reason' in res && res.stop_reason === 'max_tokens') throw new Error(CUT_OFF);
  return 'content' in res ? res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('') : '';
}

async function readOpenAI(key: string, model: string, system: string, user: string): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    // A reply that never comes ends with an error the page can show, so the button never stays stuck.
    signal: AbortSignal.timeout(120000),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, instructions: system, input: user, text: { format: { type: 'json_schema', name: 'ai_read', schema: AI_READ_SCHEMA, strict: true } } }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${data?.error?.message ?? 'OpenAI returned an error.'} (OpenAI returned ${res.status}.)`);
  if (data?.status === 'incomplete') throw new Error(data?.incomplete_details?.reason === 'content_filter' ? DECLINED : CUT_OFF);
  const out: { type?: string; content?: { type?: string; text?: string }[] }[] = data?.output ?? [];
  if (out.some((o) => (o.content ?? []).some((c) => c.type === 'refusal'))) throw new Error(DECLINED);
  if (typeof data?.output_text === 'string') return data.output_text;
  return out
    .filter((o) => o.type === 'message')
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === 'output_text')
    .map((c) => c.text ?? '')
    .join('');
}

async function readGoogle(key: string, model: string, system: string, user: string): Promise<string> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    // A reply that never comes ends with an error the page can show, so the button never stays stuck.
    signal: AbortSignal.timeout(120000),
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { responseMimeType: 'application/json' } }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${data?.error?.message ?? 'Google returned an error.'} (Google returned ${res.status}.)`);
  const cand = data?.candidates?.[0];
  if (data?.promptFeedback?.blockReason) throw new Error(DECLINED);
  if (cand?.finishReason === 'MAX_TOKENS') throw new Error(CUT_OFF);
  if (/^(?:SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII|RECITATION)$/.test(cand?.finishReason ?? '')) throw new Error(DECLINED);
  const parts: { text?: string; thought?: boolean }[] = (cand?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought);
  return parts.map((p) => p.text ?? '').join('');
}

/** Runs the AI read and returns the report with the extra findings that passed the checks above. */
export async function aiRead(
  provider: 'anthropic' | 'openai' | 'google',
  key: string,
  model: string,
  facts: BrandFacts,
  report: Report,
  pageText = '',
): Promise<{ report: Report; added: number }> {
  const { system, user } = aiReadPrompt(facts, report, pageText);
  const read = provider === 'anthropic' ? readAnthropic : provider === 'openai' ? readOpenAI : readGoogle;
  const raw = await read(key.trim(), model.trim(), system, user);
  const label = provider === 'anthropic' ? 'Anthropic' : provider === 'openai' ? 'OpenAI' : 'Google';
  return withAiRead(report, parseAiRead(raw), label);
}

export type { Answer };
