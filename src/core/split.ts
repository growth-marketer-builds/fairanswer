// One reply to many questions, split back into one answer per question. People paste a whole list of
// questions into a chat app, and the app answers them all at once under numbered headings, often
// repeating each question. Checked as one answer, those headings read as claims, so it is split first.

/** Lower case, no markdown or punctuation, single spaces: so "**2. Is X regulated?**" matches "Is X regulated?". */
function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[*_`#>]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface Heading {
  index: number;
  /** Where the answer starts: after the heading line, or after the number when the answer follows on the same line. */
  bodyStart: number;
  /** Which question it belongs to, from 0. */
  q: number;
}

/**
 * Splits a combined reply into answers, one per question, in the order given. A question with no heading
 * found gets an empty answer. Returns null when the reply does not look like a numbered or headed list,
 * so the caller can keep it as one answer.
 */
export function splitReply(reply: string, questions: string[]): string[] | null {
  const text = reply.replace(/\r\n?/g, '\n');
  const lines: { start: number; text: string }[] = [];
  let pos = 0;
  for (const l of text.split('\n')) {
    lines.push({ start: pos, text: l });
    pos += l.length + 1;
  }
  const qs = questions.map(norm);
  const found: Heading[] = [];
  for (const line of lines) {
    const t = line.text.trim();
    if (!t) continue;
    const plain = norm(t);
    // "1. Is X regulated?", "**Q2:** ...", "### 3) ...", "Question 4 - ..."
    const num = /^(?:[#>*_\s]*)(?:q(?:uestion)?\s*)?(\d{1,2})\s*[.):\-\u2013]\s*(.*)$/i.exec(
      t.replace(/^[#>*_\s]+/, ''),
    );
    let q = -1;
    let rest = '';
    // A line that repeats a question, numbered or not, is a heading.
    const byText = qs.findIndex((x) => x.length > 8 && (plain === x || plain.endsWith(x) || plain.startsWith(x)));
    if (byText >= 0) {
      q = byText;
      const after = num ? num[2]! : t;
      // Anything after the repeated question on the same line is the start of the answer.
      const qEnd = after.replace(/[*_]/g, '').toLowerCase().indexOf('?');
      rest =
        qEnd >= 0
          ? after
              .replace(/[*_]/g, '')
              .slice(qEnd + 1)
              .trim()
          : '';
    } else if (num) {
      const n = Number(num[1]) - 1;
      if (n >= 0 && n < questions.length && !found.some((f) => f.q === n)) {
        q = n;
        rest = num[2]!.replace(/^[*_\s]+|[*_\s]+$/g, '');
      }
    }
    if (q < 0 || found.some((f) => f.q === q)) continue;
    const bodyStart = rest ? line.start + line.text.indexOf(rest) : line.start + line.text.length + 1;
    found.push({ index: line.start, bodyStart: Math.min(bodyStart, text.length), q });
  }
  // Two headings at least, in order, or it is one answer.
  if (found.length < 2 || found.some((f, i) => i > 0 && f.q <= found[i - 1]!.q)) return null;
  const out = questions.map(() => '');
  found.forEach((f, i) => {
    const end = found[i + 1]?.index ?? text.length;
    out[f.q] = clean(text.slice(f.bodyStart, end), qs[f.q]!);
  });
  return out;
}

/** Drops bold and italic markers, and the question itself when the app repeated it at the top of the answer. */
function clean(body: string, q: string): string {
  let t = body.replace(/\*\*|__/g, '').trim();
  const first = t.split('\n')[0]!;
  const mark = first.indexOf('?');
  if (q.length > 8 && mark >= 0 && norm(first.slice(0, mark + 1)).endsWith(q)) t = t.slice(mark + 1).trim();
  return t;
}
