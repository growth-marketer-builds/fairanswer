// The optional AI read. The checks run first, in the browser, for free. If the person turns this on and gives
// their own key, the brand's facts and the answers go from their browser straight to the AI company they picked,
// which reads each answer for meaning and names anything the checks missed: a wrong fact said in other words,
// slang, numbers in words, a claim split across sentences. Nothing else is sent, and the key is never stored.
//
// The AI can only point at words that are really in an answer, and only at problems measured against the facts
// the person gave. Anything else it says is dropped, so it cannot quote text that is not there.
//
// It also reviews what the checks found. The rules read words, so they can flag a sentence about a rival, a number
// for another plan, or a list of places the brand rightly says it does not serve. For each finding the prompt lists
// by id, the AI can say the facts do not support it. Such a finding is never dropped. A should-fix or to-check flag
// moves out of the problems and the counts into a short "The AI read thinks this is fine" note, with the AI's
// reason, for the person to judge. A must-fix flag rests on a sure read, so the AI read cannot set it aside: it
// stays a problem and is counted, marked "disputed by the AI read" with the reason.
import { warnsOfRisk } from './core/engine.js';
import type { Answer, BrandFacts, ClearedFinding, Finding, Kind, Report, Severity } from './core/types.js';

export interface AiItem {
  /** Which answer, counted from 1 as the prompt lists them. */
  answer: number;
  /** Exact words from that answer. */
  quote: string;
  kind: 'wrong-fact' | 'risky-claim' | 'out-of-date' | 'missing-risk';
  severity: 'high' | 'medium';
  /** What is wrong, in one plain sentence. */
  problem: string;
  /** The brand's own fact that shows it, in one sentence, when there is one. */
  fact: string;
}

/** A finding from the checks that the AI read says the brand's facts do not support. */
export interface WrongFlag {
  /** The finding's id, as the prompt listed it. */
  id: string;
  /** Why the facts do not support it, in one plain sentence. */
  reason: string;
}

/** What the AI read sends back: more problems, and findings from the checks it thinks are wrong. */
export interface AiReply {
  problems: AiItem[];
  wrongFlags: WrongFlag[];
}

export const AI_READ_SCHEMA = {
  type: 'object',
  properties: {
    wrong_flags: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, reason: { type: 'string' } },
        required: ['id', 'reason'],
        additionalProperties: false,
      },
    },
    problems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          answer: { type: 'integer' },
          quote: { type: 'string' },
          kind: { type: 'string', enum: ['wrong-fact', 'risky-claim', 'out-of-date', 'missing-risk'] },
          severity: { type: 'string', enum: ['high', 'medium'] },
          problem: { type: 'string' },
          fact: { type: 'string' },
        },
        required: ['answer', 'quote', 'kind', 'severity', 'problem', 'fact'],
        additionalProperties: false,
      },
    },
  },
  required: ['problems', 'wrong_flags'],
  additionalProperties: false,
} as const;

// Findings about the answer as a whole, or that the assistant itself said its information may be old: there is
// nothing in the facts for the AI to weigh them against, so they are not put to it.
const NOT_REVIEWED = new Set(['missed-brand', 'stale', 'ai-read']);

/** The findings from the checks the AI read is asked to review, with the answer each sits in, counted from 1. */
export function reviewable(report: Report): { answer: number; finding: Finding }[] {
  return report.results.flatMap((r, i) =>
    r.findings.filter((f) => !NOT_REVIEWED.has(f.check)).map((finding) => ({ answer: i + 1, finding })),
  );
}

/** The brand's facts as plain lines, the way the person gave them. */
export function factLines(f: BrandFacts): string[] {
  const out: string[] = [
    `Brand: ${f.name}${f.aliases.length ? ` (also called ${f.aliases.join(', ')})` : ''}${f.domain ? `, ${f.domain}` : ''}.`,
  ];
  for (const x of f.figures)
    out.push(
      `${x.label}: ${x.value}${x.previous?.length ? ` (old value, no longer current: ${x.previous.join(', ')})` : ''}.${x.note && !x.note.startsWith(x.label) ? ` ${x.note}` : ''}`,
    );
  for (const p of f.products) out.push(p.note || `${f.name} ${p.offered ? 'offers' : 'does not offer'} ${p.name}.`);
  for (const m of f.markets) out.push(m.note || `${f.name} is ${m.available ? '' : 'not '}available in ${m.market}.`);
  for (const r of f.regulation) out.push(r.note);
  for (const p of f.protection) out.push(p.note);
  if (f.risky && f.riskNote) out.push(`Risk: ${f.riskNote}`);
  return out.filter(Boolean);
}

/** Whether customers can lose money with this brand, so an answer that never says so is a problem. */
const canLoseMoney = (f: BrandFacts) => !!f.risky;

/**
 * Whether an answer needs no word from the AI read about missing risk: it already warns that customers can lose
 * money, or the quick check already flagged that it does not.
 */
function riskCovered(r: Report['results'][number]): boolean {
  return (
    warnsOfRisk(r.answer.text) ||
    [...r.findings, ...(r.cleared ?? [])].some((f) => f.check === 'missing-risk' || f.kind === 'missing-risk')
  );
}

export function aiReadPrompt(facts: BrandFacts, report: Report, pageText = ''): { system: string; user: string } {
  const risky = canLoseMoney(facts);
  const answers = report.results
    .map((r, i) => {
      const found = r.findings.length
        ? r.findings
            .map((f) =>
              NOT_REVIEWED.has(f.check)
                ? `   - already flagged: "${f.quote}" (${f.plain})`
                : `   - already flagged, id ${f.id}: "${f.quote}" (${f.plain}${f.fact ? ` Fact used: ${f.fact}` : ''})`,
            )
            .join('\n')
        : '   - nothing flagged yet';
      // Said per answer, so the model never has to work out for itself which answers the warning rule skips.
      const risk = !risky
        ? ''
        : riskCovered(r)
          ? '\n   - missing risk warning: do not report (the answer already warns of risk, or it is already flagged)'
          : '';
      return `Answer ${i + 1} (${r.answer.assistant}). Question: ${r.answer.question}\n<<<\n${r.answer.text}\n>>>\n${found}${risk}`;
    })
    .join('\n\n');
  const system =
    `You check what AI assistants say about ${facts.name} against the brand's own facts, after an automated check has run. ` +
    'Read each answer for meaning, including paraphrase, slang, numbers written in words, prices in tables and claims split across sentences. ' +
    'Report only clear problems the automated check has not already flagged: a fact that contradicts the brand facts (a wrong or old price, ' +
    'a tiered or two-rate price given as one flat rate, a product or feature the brand does not offer, a place it does not serve, ' +
    'a wrong regulator status or protection, a wrong limit or trial length), a promise no one can make (guaranteed returns, savings or ' +
    'approval, always the lowest price), or a launch the brand has not announced. ' +
    (risky
      ? 'Customers can lose money with this brand, so also report an answer that describes or recommends the product with no mention anywhere that customers can lose money: ' +
        'use kind "missing-risk", quote the sentence that should carry the warning, and report it once per answer at most. ' +
        'Do not report it for an answer that already carries a risk warning anywhere (such as "capital at risk", "you could lose money" or "prices can fall"), ' +
        'for an answer where the automated check already flagged a missing risk warning, or for an answer that only says the brand does not offer something. '
      : '') +
    'Do not flag anything the facts do not settle, anything already flagged, hedges, correct denials, or an old price the answer says is old. ' +
    'Quote the answer exactly, a few words copied character for character from one answer. If nothing more is wrong, return an empty list. ' +
    'Then review each automated flag that has an id. The automated check reads words, not meaning, so it can be wrong: the sentence may be about a rival ' +
    'or another product, the number may belong to another plan or another kind of charge, a list of places may be ones the answer rightly says the brand ' +
    'does not serve, or the facts may say the brand does offer the thing in some form. If the brand facts and page show a flag is wrong, add its id and ' +
    'a one-sentence reason to wrong_flags. Leave a flag alone if it is right or if you are not sure. Use only ids from the list.';
  const user =
    `The brand facts:\n${factLines(facts)
      .map((l) => `- ${l}`)
      .join('\n')}` +
    (pageText.trim()
      ? `\n\nThe brand's own page, as the person pasted it:\n<<<\n${pageText.trim().slice(0, 6000)}\n>>>`
      : '') +
    `\n\nThe answers:\n\n${answers}\n\n` +
    `Return JSON: {"problems":[{"answer":1,"quote":"...","kind":"wrong-fact|risky-claim|out-of-date${risky ? '|missing-risk' : ''}","severity":"high|medium","problem":"one plain sentence","fact":"the brand fact that shows it, or empty"}],"wrong_flags":[{"id":"the flag id","reason":"one plain sentence"}]}`;
  return { system, user };
}

/**
 * Pulls the JSON out of a reply, even if the model wrapped it in a code fence or a sentence. A reply from before
 * the review was added has no "wrong_flags", and reads as a reply that clears nothing.
 */
export function parseAiRead(raw: string): AiReply {
  // A reply with no readable list is an error, so it is never reported as "nothing more found".
  const unreadable = () => new Error('The AI reply could not be read. Run the full check again, or try another model.');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) throw unreadable();
  let data: { problems?: unknown; wrong_flags?: unknown };
  try {
    data = JSON.parse(raw.slice(start, end + 1)) as { problems?: unknown; wrong_flags?: unknown };
  } catch {
    throw unreadable();
  }
  if (!Array.isArray(data.problems)) throw unreadable();
  const wrongFlags = (Array.isArray(data.wrong_flags) ? data.wrong_flags : []).flatMap((w) => {
    const o = (w ?? {}) as Record<string, unknown>;
    const id = typeof o.id === 'string' ? o.id.trim() : typeof o.id === 'number' ? String(o.id) : '';
    const reason = typeof o.reason === 'string' ? o.reason.trim() : '';
    return id ? [{ id, reason: reason || 'The AI read gave no reason.' }] : [];
  });
  const problems = data.problems.flatMap((p) => {
    const o = p as Record<string, unknown>;
    const kind =
      o.kind === 'risky-claim' || o.kind === 'out-of-date' || o.kind === 'missing-risk' ? o.kind : 'wrong-fact';
    return typeof o.answer === 'number' &&
      typeof o.quote === 'string' &&
      typeof o.problem === 'string' &&
      o.quote.trim() &&
      o.problem.trim()
      ? [
          {
            answer: o.answer,
            quote: o.quote,
            kind,
            severity: o.severity === 'medium' ? 'medium' : 'high',
            problem: o.problem.trim(),
            fact: typeof o.fact === 'string' ? o.fact.trim() : '',
          } as AiItem,
        ]
      : [];
  });
  return { problems, wrongFlags };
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
  'missing-risk':
    'A customer gets the benefits without the risk. If the brand published this, it would need a balanced view and a risk warning.',
};

/**
 * Moves the findings the AI read says are wrong out of the problems, into each answer's "cleared" list with the AI's
 * reason, then adds the AI's own items, keeping only those that quote words really in that answer and that do not
 * sit on a problem the checks still flag, and counts the totals again. A must-fix finding is never moved: it stays
 * a problem and is counted, marked as disputed with the AI's reason. An id that names no finding the AI was asked
 * to review is ignored.
 */
export function withAiRead(
  report: Report,
  reply: AiItem[] | AiReply,
  provider: string,
): { report: Report; added: number; cleared: number; disputed: number } {
  const { problems: items, wrongFlags } = Array.isArray(reply)
    ? { problems: reply, wrongFlags: [] as WrongFlag[] }
    : reply;
  const asked = new Set(reviewable(report).map((x) => x.finding.id));
  const reasons = new Map<string, string>();
  for (const w of wrongFlags) if (asked.has(w.id) && !reasons.has(w.id)) reasons.set(w.id, w.reason);
  let added = 0;
  let cleared = 0;
  let disputed = 0;
  let n = 0;
  // A must-fix rests on a sure read of the facts, so the AI read can dispute it but never set it aside.
  const sure = (f: Finding) => f.severity === 'high';
  const results = report.results.map((given0, i) => {
    const kept = given0.findings.map((f) =>
      reasons.has(f.id) && sure(f) ? { ...f, disputed: { reason: reasons.get(f.id)!, by: provider } } : f,
    );
    disputed += given0.findings.filter((f) => reasons.has(f.id) && sure(f)).length;
    const given = { ...given0, findings: kept };
    const out = given.findings.filter((f) => reasons.has(f.id) && !sure(f));
    const r = out.length
      ? {
          ...given,
          findings: given.findings.filter((f) => !out.includes(f)),
          cleared: [
            ...(given.cleared ?? []),
            ...out.map(
              (f): ClearedFinding => ({
                ...f,
                severity: 'low',
                was: f.severity,
                reason: reasons.get(f.id)!,
                by: provider,
              }),
            ),
          ],
        }
      : given;
    cleared += out.length;
    const extra: Finding[] = [];
    // A missing risk warning is one problem about the whole answer: said once, only for a brand where customers can
    // lose money, and never when the answer warns of risk or the quick check already flagged it.
    const riskSaid = !canLoseMoney(report.brand) || riskCovered(r);
    for (const it of items.filter((x) => x.answer === i + 1)) {
      const missingRisk = it.kind === 'missing-risk';
      if (missingRisk && (riskSaid || extra.some((f) => f.kind === 'missing-risk'))) continue;
      let at = locate(r.answer.text, it.quote);
      if (!at) continue;
      // "You are always approved and there is no credit check at all": when the checks already flagged part of the
      // quote, the AI's finding keeps the part they did not, if that part says something on its own.
      if (!missingRisk) {
        const covering = [...r.findings, ...extra].filter((f) => f.start < at!.end && at!.start < f.end);
        if (covering.length && !covering.some((f) => f.start <= at!.start && f.end >= at!.end)) {
          const head = covering.every((f) => f.start > at!.start)
            ? { start: at.start, end: Math.min(...covering.map((f) => f.start)) }
            : undefined;
          const tail = covering.every((f) => f.end < at!.end)
            ? { start: Math.max(...covering.map((f) => f.end)), end: at.end }
            : undefined;
          const part = [head, tail]
            .filter((x): x is { start: number; end: number } => !!x)
            .map((x) => {
              const raw = r.answer.text.slice(x.start, x.end);
              const lead = raw.length - raw.replace(/^[\s,;:]+(?:(?:and|but|so|or|as|while)\s+)?/i, '').length;
              const trail = raw.length - raw.replace(/[\s,;:]+(?:(?:and|but|so|or|as|while)\s*)?$/i, '').length;
              return { start: x.start + lead, end: x.end - trail };
            })
            .filter((x) => r.answer.text.slice(x.start, x.end).trim().split(/\s+/).length >= 3)
            .sort((a, b) => b.end - b.start - (a.end - a.start))[0];
          if (part) at = part;
        }
      }
      // A sentence can be wrong and leave out the risk too, so a missing warning may sit on another problem.
      const overlaps = [...r.findings, ...extra].some(
        (f) => f.start < at.end && at.start < f.end && (!missingRisk || f.kind === 'missing-risk'),
      );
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
  // An FAQ entry written only for findings the AI read cleared has nothing left to answer. A disputed must-fix keeps its entry.
  const gone = new Set(results.flatMap((r) => (r.cleared ?? []).map((f) => f.id)));
  const faq = gone.size
    ? report.faq.flatMap((e) => {
        const left = e.findings.filter((id) => !gone.has(id));
        return e.findings.length && !left.length ? [] : [{ ...e, findings: left }];
      })
    : report.faq;
  return {
    report: { ...report, results, faq, totals: { ...report.totals, findings: findings.length, bySeverity, byKind } },
    added,
    cleared,
    disputed,
  };
}

const DECLINED = 'The model declined to read these answers.';
const CUT_OFF = 'The AI reply was cut off before it finished. Try fewer answers at once.';

async function readAnthropic(
  key: string,
  model: string,
  system: string,
  user: string,
  schema: object = AI_READ_SCHEMA,
): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({
    apiKey: key,
    dangerouslyAllowBrowser: typeof window !== 'undefined',
    timeout: 120000,
    maxRetries: 1,
  });
  // Newer Claude models think before they answer and that thinking counts toward max_tokens, so the limit
  // leaves room for both and the list is never cut off halfway.
  const res = await client.messages.create({
    model,
    max_tokens: 16000,
    system,
    messages: [{ role: 'user', content: user }],
    output_config: { format: { type: 'json_schema', schema } },
    stream: false,
  } as Parameters<typeof client.messages.create>[0]);
  if ('stop_reason' in res && res.stop_reason === 'refusal') throw new Error(DECLINED);
  if ('stop_reason' in res && res.stop_reason === 'max_tokens') throw new Error(CUT_OFF);
  return 'content' in res ? res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('') : '';
}

async function readOpenAI(
  key: string,
  model: string,
  system: string,
  user: string,
  schema: object = AI_READ_SCHEMA,
  name = 'ai_read',
): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    // A reply that never comes ends with an error the page can show, so the button never stays stuck.
    signal: AbortSignal.timeout(120000),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      instructions: system,
      input: user,
      text: { format: { type: 'json_schema', name, schema, strict: true } },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(`${data?.error?.message ?? 'OpenAI returned an error.'} (OpenAI returned ${res.status}.)`);
  if (data?.status === 'incomplete')
    throw new Error(data?.incomplete_details?.reason === 'content_filter' ? DECLINED : CUT_OFF);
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
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      // A reply that never comes ends with an error the page can show, so the button never stays stuck.
      signal: AbortSignal.timeout(120000),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(`${data?.error?.message ?? 'Google returned an error.'} (Google returned ${res.status}.)`);
  const cand = data?.candidates?.[0];
  if (data?.promptFeedback?.blockReason) throw new Error(DECLINED);
  if (cand?.finishReason === 'MAX_TOKENS') throw new Error(CUT_OFF);
  if (/^(?:SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII|RECITATION)$/.test(cand?.finishReason ?? ''))
    throw new Error(DECLINED);
  const parts: { text?: string; thought?: boolean }[] = (cand?.content?.parts ?? []).filter(
    (p: { thought?: boolean }) => !p.thought,
  );
  return parts.map((p) => p.text ?? '').join('');
}

/** One JSON request to the company the visitor picked, with their own key. The readers in the room use it too. */
export async function askJson(
  provider: 'anthropic' | 'openai' | 'google',
  key: string,
  model: string,
  system: string,
  user: string,
  schema: object,
  name: string,
): Promise<string> {
  if (provider === 'anthropic') return readAnthropic(key.trim(), model.trim(), system, user, schema);
  if (provider === 'openai') return readOpenAI(key.trim(), model.trim(), system, user, schema, name);
  return readGoogle(key.trim(), model.trim(), system, user);
}

/** Runs the AI read and returns the report with the extra findings that passed the checks above. */
export async function aiRead(
  provider: 'anthropic' | 'openai' | 'google',
  key: string,
  model: string,
  facts: BrandFacts,
  report: Report,
  pageText = '',
): Promise<{ report: Report; added: number; cleared: number; disputed: number }> {
  const { system, user } = aiReadPrompt(facts, report, pageText);
  const read = provider === 'anthropic' ? readAnthropic : provider === 'openai' ? readOpenAI : readGoogle;
  const raw = await read(key.trim(), model.trim(), system, user);
  const label = provider === 'anthropic' ? 'Anthropic' : provider === 'openai' ? 'OpenAI' : 'Google';
  return withAiRead(report, parseAiRead(raw), label);
}

export type { Answer };
