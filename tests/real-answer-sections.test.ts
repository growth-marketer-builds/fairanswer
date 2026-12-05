import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import { emptyForm, toFacts } from '../site/src/facts.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';

// Kinds found in a third set of real assistant answers, checked against real firms' own pages on 5 December 2026:
// lines under a plan's heading, yearly sums for monthly prices, prices with VAT added, hours against minutes, counts
// in rows about something else, app store and bundle prices, "No" cells, and ranges. The real names and answers stay
// private; these are fresh wordings with made-up brands, of the same kinds. They prove these lines, not every way of
// saying them.

const fig = (label: string, value: string, words = '', note = '') => ({ label, value, was: '', words, note });
const facts = (name: string, category: string, more: object) =>
  toFacts({ ...emptyForm(), name, category: category as never, risky: false, ...more } as never);

const CARD = facts('Velmora', 'bank', {
  figures: [
    fig('Silver price', '£3.49 a month'),
    fig('Gold price', '£7.99 a month'),
    fig('Onyx price', '£14.99 a month'),
    fig('Gold global data', '1GB a month', 'esim, global data'),
    fig('Onyx global data', '3GB a month', 'esim, global data'),
    fig('Gold transfer fee discount', '20%', 'international transfer'),
    fig('Onyx transfer fee discount', '40%', 'international transfer'),
  ],
  products: [{ name: 'Travel insurance', words: 'travel insurance', yes: true, every: false, note: 'Only on Onyx.' }],
  regulation: [{ regulator: 'PRA', status: 'authorised', note: '' }],
});
const MEET = facts('Quorrel', 'software', {
  figures: [
    fig('Pro price billed annually', '£9.50 per user/month', '', 'Excludes VAT.'),
    fig('Team price billed annually', '£12.50 per user/month', '', 'Excludes VAT.'),
    fig('Lite meeting length', '45 minutes', 'meeting length, minutes'),
    fig('Lite participants', '100', 'participants'),
    fig('Pro participants', '100', 'participants'),
    fig('Team participants', '250', 'participants'),
  ],
});
const SAVER = facts('Brindlemoor', 'bank', {
  figures: [
    fig('Easy Saver bonus balance limit', '£30,000', 'easy saver'),
    fig('Easy Saver maximum deposit', '£1m', 'easy saver'),
  ],
});
const run = (f: ReturnType<typeof facts>, text: string) =>
  checkAnswer(f, { id: 'sections', assistant: 'Test', question: f.name, text }).findings.filter(
    (x) => x.check !== 'missing-risk' && x.check !== 'missed-brand',
  );

describe('plan sections, periods and units in real assistant answers', () => {
  it('stays quiet on right lines', () => {
    const quiet: [ReturnType<typeof facts>, string][] = [
      [
        CARD,
        'Velmora plans\nGold \u2013 £7.99/month\n1GB monthly global eSIM data\nOnyx \u2013 £14.99/month\n3GB monthly global eSIM data',
      ],
      [
        CARD,
        'Velmora plans:\nFeature | Basic | Silver | Gold | Onyx\nAnnual billing | Free | £35/yr | £80/yr | £150/yr',
      ],
      [CARD, 'Velmora plans:\nBenefit | Basic | Silver | Gold | Onyx\nTravel insurance | No | No | No | Yes'],
      [
        CARD,
        'Velmora plans:\nFeature | Basic | Silver | Gold | Onyx\nFee-Free FX | £1,000/mo | £3,000/mo | Unlimited | Unlimited',
      ],
      [
        MEET,
        'Quorrel plans:\nFeature | Lite | Pro | Team\nPrice (inc. 20% VAT) | Free | ~£11.40 /user/mo | ~£15.00 /user/mo',
      ],
      [MEET, 'Quorrel plans:\nFeature | Lite | Pro | Team\nMax meeting length | 45 mins | 30 hours | 30 hours'],
      [
        MEET,
        'Quorrel plans:\nFeature | Lite | Pro | Team\nWhiteboards | 3 boards | 3 boards | Unlimited\nStorage | None | 10 GB | 10 GB',
      ],
      [
        MEET,
        'Quorrel plans:\nPlan | Price\nPro via the Apple App Store | £14.99/month\nPro + Notetaker bundle | £19.99 per user/month',
      ],
      [MEET, 'Large meetings add-on: needed if you want 500 or 1,000 participants on a Pro or Team plan.'],
      [SAVER, 'Brindlemoor Easy Saver | 4% AER | £0 to £1,000,000; bonus on balances up to £30,000'],
    ];
    for (const [f, text] of quiet)
      expect(
        run(f, text).map((x) => x.plain),
        text,
      ).toEqual([]);
  });

  it('catches the wrong lines', () => {
    const wrong: [ReturnType<typeof facts>, string, string][] = [
      [
        CARD,
        'Velmora plans\nOnyx \u2013 £14.99/month\nTravel insurance\n5GB monthly global eSIM data',
        'Gives the Onyx global data as 5GB.',
      ],
      [
        CARD,
        'Velmora plans:\nBenefit | Basic | Silver | Gold | Onyx\nTravel insurance | None | None | Included | Included',
        'Says Travel insurance comes with Gold.',
      ],
      [CARD, 'Velmora Onyx costs £250 a year.', 'Gives the Onyx price as £250.'],
      [MEET, 'Quorrel Lite meetings run up to 30 hours.', 'Gives the Lite meeting length as 30 hours.'],
    ];
    for (const [f, text, plain] of wrong)
      expect(
        run(f, text).map((x) => x.plain),
        text,
      ).toContain(plain);
  });

  it('hands a yearly sum for a monthly plan back unread', () => {
    const r = checkAnswer(CARD, {
      id: 'y',
      assistant: 'Test',
      question: 'Velmora',
      text: 'Velmora Gold costs £80 a year.',
    });
    expect(r.findings.filter((x) => x.check !== 'missing-risk')).toEqual([]);
    expect(r.unchecked).toEqual(['Velmora Gold costs £80 a year.']);
  });

  it('reads a product warning on a bank page as about the product, not the bank', () => {
    const page =
      'Velmora\n\nGold: £7.99/month.\n\nMetals fee: 0.99%. Capital at risk. Metals services are provided by Velmora Ltd and are not regulated by the FCA, and are not covered by the FSCS.\n\nVelmora Bank is authorised by the Prudential Regulation Authority and regulated by the Financial Conduct Authority.';
    const form = { ...emptyForm(), name: 'Velmora', category: 'bank' as never, risky: false };
    const merged = mergeFacts(form as never, extractFacts(page)).form;
    expect(merged.risky).toBe(false);
    expect(merged.products.find((p) => p.name === 'Metals')?.risky).toBe(true);
    expect(merged.regulation.find((r) => r.regulator === 'FCA')?.status).not.toBe('none');
    expect(merged.protection.some((p) => p.scheme === 'FSCS' && !p.covers)).toBe(false);
  });
});
