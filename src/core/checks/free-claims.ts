// A price or fee said to be free, and the words that take a figure back.
import { amounts, escapeRe, hasNegation, labelMidSentence, type Span } from '../text.js';
import { type Ctx, add, claimSpan, pieces, rivalOnly } from './context.js';
import { priceClauses } from './price-clauses.js';
import { figureShaky, ownRe, planWords, scopeRe, LIMIT_LABEL, tieredLimit } from './figure-reading.js';

// "Text reminders are free", "cost nothing", "come at no extra cost", "are included free of charge", "won't cost
// you a penny": something said to be free. Read after the thing's own words.
export const FREE_AFTER = new RegExp(
  String.raw`^\s*(?:(?:on|in|with|for)\s+(?:every|all|each|any|the|your)\s+(?:\w+\s+)?` +
    String.raw`(?:plans?|tiers?|accounts?)\s+` +
    String.raw`|(?:with|at|through|via|from|on)\s+[A-Z][\w-]*(?:['’]s)?(?:\s+[A-Z][\w-]*)?\s+` +
    String.raw`|(?:also|always|still|now|currently|generally|usually|actually|themselves|itself)\s+)?` +
    String.raw`(?:(?:is|are|comes?|come|it['’]s|they['’]re|remains?|stays?)\s+` +
    String.raw`(?:completely\s+|totally\s+|entirely\s+|always\s+|also\s+|still\s+|100%\s+|actually\s+)?` +
    String.raw`(?:(?:commission|fee|charge|cost)[- ]free\b` +
    String.raw`|free(?!\s+to\s+(?:download|install|sign|join|try|start|set\s+up))(?:\s+of\s+charge)?` +
    String.raw`|at\s+no\s+(?:extra\s+|additional\s+)?(?:cost|charge)|on\s+the\s+house|complimentary` +
    String.raw`|included\s+(?:at\s+no\s+(?:extra\s+|additional\s+)?(?:cost|charge)|for\s+free` +
    String.raw`|free(?:\s+of\s+charge)?))|costs?\s+(?:you\s+)?(?:nothing|zero|\$0|£0|€0)` +
    String.raw`|(?:won['’]t|doesn['’]t|don['’]t|do\s+not|does\s+not|will\s+not|shouldn['’]t)\s+cost\s+` +
    String.raw`(?:you\s+)?(?:anything|a\s+(?:penny|cent|thing|dime)|extra)` +
    String.raw`|(?:for\s+free|free\s+of\s+charge|at\s+no\s+(?:extra\s+|additional\s+)?(?:cost|charge)))` +
    String.raw`(?![\w-])`,
  'i',
);
// "Free text reminders", "no charge for text reminders", "you don't pay anything for text reminders": the same
// said before the thing's own words.
export const FREE_BEFORE = new RegExp(
  String.raw`(?:\b(?:free|unlimited\s+free|complimentary)` +
    String.raw`|\bno\s+(?:extra\s+)?(?:charge|fee|cost)\s+(?:for|on)` +
    String.raw`|\b(?:don['’]t|do\s+not|won['’]t|never)\s+pay\s+(?:anything\s+|extra\s+)?(?:for|on)` +
    // "You will not pay a penny in fees", "you pay nothing in fees".
    String.raw`|\b(?:don['’]t|do\s+not|won['’]t|will\s+not|never)\s+pay\s+(?:a\s+(?:single\s+)?(?:penny|cent|dime|thing)|anything|a\s+fee)\s+(?:in|for|on)` +
    String.raw`|\bpay\s+(?:nothing|zero|not\s+a\s+(?:single\s+)?(?:penny|cent))\s+(?:in|for|on)` +
    String.raw`|\bwithout\s+paying\s+(?:anything\s+|extra\s+)?for)\s+(?:(?:the|your|its|any|all|their)\s+)?$`,
  'i',
);
// A free claim with a limit or a period is about something else: a trial, a first amount, an allowance.
export const FREE_LIMITED = new RegExp(
  String.raw`\b(?:up\s+to|first|trial|until|during|below|under|introductory|promo\w*|discount\w*|students?` +
    String.raw`|non-?profits?|charities|allowance|in-?network|partner|out\s+of\s+network` +
    String.raw`|own\s+(?:ATMs?|branches|network)` +
    String.raw`|for\s+(?:the\s+)?(?:first\s+)?(?:\w+\s+)?(?:days?|weeks?|months?))\b`,
  'i',
);

// Words that take back what was just said: "no, it is", "sorry, I mean", "actually", "correction", "make that".
export const CORRECTED = new RegExp(
  String.raw`(?:^|\.{2,}|…|,|;|:|-)\s*(?:no|sorry|actually|correction|wait|oops|rather|I\s+mean|make\s+that` +
    String.raw`|scratch\s+that|I\s+stand\s+corrected)\b`,
  'i',
);

/** "Text reminders are free" when the brand charges for them: a price or fee said to be nothing. */
export function checkFreeClaims(ctx: Ctx, s: Span): void {
  for (const c of priceClauses(s)) {
    if (rivalOnly(ctx, c) || FREE_LIMITED.test(c.text)) continue;
    for (const fig of ctx.facts.figures) {
      const want = amounts(fig.value)[0];
      // "$6 under $50 ... free at $80 or more": a price that is free in one of its bands can be called free.
      if (
        fig.needs?.length ||
        !want ||
        want.value <= 0 ||
        (want.unit !== 'money' && want.unit !== 'percent') ||
        LIMIT_LABEL.test(fig.label) ||
        /\bfree\b/i.test(fig.label) ||
        /\bfree\b/i.test(fig.value)
      )
        continue;
      if (fig.scope?.length && !scopeRe(fig).test(s.text)) continue;
      if (!/\b(?:price|pricing|cost|fee|charge|commission|subscription)\b/i.test(fig.label)) continue;
      // "Trading on Kestrova is free", "trades are free", "transfers are free": a fee is named by what it is charged on, too.
      const feeThing = /^(.+?)\s+(?:fee|commission|charge)$/i.exec(fig.label)?.[1];
      // Other ways to name what the fee is charged on: "sending money abroad" is a transfer, "buying and selling" is trading.
      const THING_SAID: Record<string, string> = {
        transfer: 'sending\\s+money(?:\\s+(?:abroad|overseas|internationally))?|money\\s+transfers?',
        trad: 'buying\\s+(?:and|or)\\s+selling',
      };
      const thingKey = feeThing?.toLowerCase().replace(/ing$/, '');
      const thingSrc =
        feeThing && !/^(?:monthly|annual|yearly|account|service|platform|setup|set-up|late|exit|entry)$/i.test(feeThing)
          ? `|\\b${escapeRe(thingKey!)}(?:e|es|s|ing)?\\b${THING_SAID[thingKey!] ? `|\\b(?:${THING_SAID[thingKey!]})\\b` : ''}`
          : '';
      for (const m of c.text.matchAll(new RegExp(`${ownRe(fig).source}${thingSrc}`, 'gi'))) {
        const [from, to] = pieces(c).find(([a, b]) => m.index! >= a && m.index! < b) ?? [0, c.text.length];
        const piece = c.text.slice(from, to);
        // A number in the same part of the clause is read by the figures check.
        if (amounts(piece).some((x) => x.unit !== 'number')) continue;
        // "Sending money" may be found inside "Sending money abroad": the rest of the label's words go with it.
        let endAt = m.index! + m[0].length;
        for (
          let w;
          (w = new RegExp(`^\\s+(?:${fig.label.toLowerCase().split(/\s+/).map(escapeRe).join('|')})\\b`, 'i').exec(
            c.text.slice(endAt, to),
          ));

        )
          endAt += w[0].length;
        const after = FREE_AFTER.exec(c.text.slice(endAt, to));
        // "Zero trading fees", "no fees": nothing charged, with only the fee's own words between. "No hidden fees" and
        // "no fees on deposits" are about other charges.
        const ownWords = fig.label
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => !/^(?:fee|fees|charge|charges|commission)$/.test(w))
          .map(escapeRe);
        const zero = new RegExp(`\\b(?:zero|no)\\s+(?:(?:${[...ownWords, 'any'].join('|')})\\s+)?$`, 'i').exec(
          c.text.slice(from, m.index!),
        );
        // "No fees on deposits" is about another charge; "no platform fee on the Hollowmere ISA" names the brand or what
        // the fee is for, so it is this fee.
        const elsewhere = /^\s+(?:on|for|when|to)\s+(?:the\s+|your\s+|a\s+|an\s+|its\s+)?([a-z]+)/i.exec(
          c.text.slice(endAt, to),
        );
        const aboutThis = (w: string) =>
          ownWords.some((o) => w.toLowerCase().startsWith(o.slice(0, 5))) ||
          new RegExp(ctx.brandRe.source, 'i').test(w) ||
          (fig.scope ?? []).some((x) => x.toLowerCase().startsWith(w.toLowerCase()));
        const before =
          FREE_BEFORE.exec(c.text.slice(from, m.index!)) ??
          (zero &&
          /^(?:[\w-]+\s+)?(?:fees?|charges?|commissions?)$/i.test(m[0]) &&
          !(elsewhere && !aboutThis(elsewhere[1]!))
            ? zero
            : null);
        if (!after && !before) continue;
        // "One free out-of-network withdrawal a month" or "the first two transfers free" is an allowance, not a claim
        // that the thing is always free.
        if (
          before &&
          /\b(?:one|two|three|four|five|\d+|first|a\s+few|several)\s+(?:\w+\s+){0,2}$/i.test(
            c.text.slice(from, from + before.index) + ' ',
          )
        )
          continue;
        if (before && /\b(?:one|two|three|four|five|\d+|first)\s+free\b/i.test(c.text.slice(from, m.index!))) continue;
        // "Text reminders aren't free" says the opposite. "Won't cost you a penny" holds a "won't" of its own.
        const lead = c.text.slice(from, before ? from + before.index : m.index!);
        if (
          hasNegation(lead) ||
          (after &&
            /\b(?:not|never)\b|n['’]t\b/i.test(
              after[0].replace(
                /(?:won['’]t|doesn['’]t|don['’]t|do\s+not|does\s+not|will\s+not|shouldn['’]t)\s+cost\b.*$/i,
                '',
              ),
            ))
        )
          continue;
        const at = before ? [from + before.index, endAt - 1] : [m.index!, endAt + after!.index + after![0].length - 1];
        const named = labelMidSentence(fig.label, [ctx.facts.name, ...ctx.facts.aliases, ...planWords(fig)]);
        const thing = named.replace(/\s+(?:price|pricing|cost|subscription)$/i, '');
        const fee = /\b(?:fee|charge|commission)$/i.test(named);
        const limit = tieredLimit(ctx, fig, true);
        add(ctx, claimSpan(c, at), {
          kind: 'wrong-fact',
          severity: 'high',
          ...(figureShaky(fig) ? { shaky: figureShaky(fig) } : {}),
          plain: fee
            ? `Says there is no ${named}.`
            : `Says ${thing} ${/s$/i.test(thing) && !/ss$/i.test(thing) ? 'are' : 'is'} free.`,
          fact: limit ? `${limit.note} ${fig.note}` : fig.note,
          why: 'Customers expect to pay nothing, then find a charge on their bill, and blame the brand.',
          fix: `Publish the ${named} next to what it is for, so assistants quote the charge and not a guess.`,
          check: 'figure',
        });
        break;
      }
    }
  }
}
