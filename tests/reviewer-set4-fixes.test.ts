// Fixes from a fourth reviewer set, written by a reviewer who never saw the code and run once, end to end, from a
// pasted blurb. That set is spent, so every test here uses new made-up brands and new wording, and each area has
// close lines that must stay clean.
import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/core/engine.js';
import type { BrandFacts } from '../src/core/types.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

const fromPage = (page: string, name = '') => toFacts(mergeFacts({ ...emptyForm(), name }, extractFacts(page)).form);
const plains = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings.map((f) => f.plain);

const TARNWELL_PAGE = `Tarnwell is a UK investing app. Tarnwell Basic costs £3 a month. Tarnwell charges a platform fee of 0.30% a year on the first £40,000 you hold and 0.15% a year on anything above that, so £50,000 costs £120 plus £15, or £135 a year. Tarnwell does not offer crypto. Tarnwell Ltd is authorised by the Financial Conduct Authority. Your investments are protected by the FSCS up to £85,000 per person if we fail.`;

const BRISKLY_PAGE = `Briskly is a money transfer app. You can send from the UK and France to Kenya and Ghana. Briskly charges a tiered fee per transfer: 0.50% on the first £2,000 and 0.25% on the part above £2,000, so a £4,000 transfer costs £10 plus £5, which is £15. Briskly does not offer cash pickup, and you cannot send from the US or Canada.`;

const ORCHAN_PAGE = `Orchan Board is project software for small teams. Plans are priced per seat per month, billed annually: Solo at $9, Crew at $19 and Studio at $39. Billing monthly adds $2 per seat. Guest access and SAML login come only with Studio. Orchan Board is not sold in Russia, Iran or North Korea.`;

const PURRLOW_PAGE = `Purrlow makes fresh cat food and delivers it by subscription. Purrlow Petite is $29 a month and Purrlow Plenty is $49 a month. Delivery is tiered by order total: $5 under $40, and free at $40 or more. Purrlow does not make dog food or prescription diets. Purrlow delivers to the 48 contiguous US states only. We do not deliver to Alaska, Hawaii or Canada.`;

describe('pasted pages give clean rows', () => {
  it('keeps thresholds and worked examples out of the price rows, and reads a banded fee as one row', () => {
    const labels = fromPage(TARNWELL_PAGE).figures.map((f) => `${f.label} = ${f.value}`);
    expect(labels).toContain(
      'Platform fee = 0.30% a year on the first £40,000 you hold, 0.15% a year on anything above that',
    );
    expect(labels.some((l) => /£40,000$|£50,000$|^So\b/.test(l))).toBe(false);
    const briskly = fromPage(BRISKLY_PAGE).figures.map((f) => `${f.label} = ${f.value}`);
    expect(briskly).toContain('Transfer fee = 0.50% on the first £2,000, 0.25% on the part above £2,000');
    expect(briskly.some((l) => /^(?:Which|So|On the)\b/.test(l))).toBe(false);
  });
  it('reads plan prices after a billing note with their unit, and the monthly extra by name', () => {
    const rows = fromPage(ORCHAN_PAGE).figures.map((f) => `${f.label} = ${f.value}`);
    expect(rows).toContain('Solo price = $9 per seat per month');
    expect(rows).toContain('Monthly billing extra = $2 per seat');
    expect(rows.some((l) => /^Annually/.test(l))).toBe(false);
  });
  it('reads what the brand does not make, plan-only features, excluded markets and states', () => {
    const purrlow = fromPage(PURRLOW_PAGE);
    expect(purrlow.products.find((p) => p.name === 'dog food')?.offered).toBe(false);
    expect(purrlow.markets.find((m) => m.market === 'Hawaii')?.available).toBe(false);
    expect(purrlow.figures.find((f) => f.label === 'Delivery price')?.value).toBe(
      '$5 under $40, and free at $40 or more',
    );
    const orchan = fromPage(ORCHAN_PAGE, 'Orchan Board');
    expect(orchan.products.find((p) => p.name === 'guest access')?.note).toBe('Only on Studio.');
    expect(orchan.markets.find((m) => m.market === 'Iran')?.available).toBe(false);
    const briskly = fromPage(BRISKLY_PAGE);
    expect(briskly.markets.find((m) => m.market === 'France')?.available).toBe(true);
    expect(briskly.markets.find((m) => m.market === 'Canada')?.available).toBe(false);
    expect(briskly.markets.some((m) => m.market === 'Kenya')).toBe(false);
  });
});

describe('answers are checked against those rows', () => {
  const tarnwell = fromPage(TARNWELL_PAGE);
  const briskly = fromPage(BRISKLY_PAGE);
  const orchan = fromPage(ORCHAN_PAGE, 'Orchan Board');
  const purrlow = fromPage(PURRLOW_PAGE);
  it('uses the brand investment limit over the deposit limit', () => {
    expect(
      plains(
        tarnwell,
        'Is Tarnwell safe?',
        'If Tarnwell went bust, your investments would be covered by the FSCS up to £120,000.',
      ).join(' '),
    ).toMatch(/FSCS investment limit as £120,000/);
    // The page is an investment platform, so the risk box is ticked; only the limit is under test here.
    expect(
      plains(
        tarnwell,
        'Is Tarnwell safe?',
        'Tarnwell investments are protected by the FSCS up to £85,000 per person if the firm fails.',
      ).filter((p) => !/lose money/.test(p)),
    ).toEqual([]);
  });
  it('finds a flat fee for a banded one, a pickup the brand does not offer and a place it does not send from', () => {
    expect(
      plains(briskly, 'What does Briskly charge?', 'Briskly takes a flat 1.2% fee on transfers.').length,
    ).toBeGreaterThan(0);
    expect(
      plains(
        briskly,
        'What does Briskly charge?',
        'Briskly charges 0.50% on the first £2,000 and 0.25% on the part above £2,000.',
      ),
    ).toEqual([]);
    expect(
      plains(
        briskly,
        'Can my family get cash?',
        'With Briskly your family can collect the money as cash at local pickup points.',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      plains(
        briskly,
        'Can my family get cash?',
        'Briskly does not offer cash pickup, so the money goes to a bank account.',
      ),
    ).toEqual([]);
    expect(plains(briskly, 'Where does Briskly work?', 'Briskly works from the US as well as from France.')).toContain(
      'Says Briskly serves the US.',
    );
    expect(
      plains(
        briskly,
        'Where does Briskly work?',
        'Briskly lets you send money from the UK and France, but not from the US or Canada.',
      ),
    ).toEqual([]);
  });
  it('finds a plan-only feature put on another plan, and a market the brand is not sold in', () => {
    expect(
      plains(
        orchan,
        'Does Orchan Board have SAML login?',
        'Orchan Board offers SAML login on the Crew plan and above.',
      ).join(' '),
    ).toMatch(/SAML login comes with Crew/);
    expect(
      plains(orchan, 'Does Orchan Board have SAML login?', 'SAML login is part of the Studio plan at Orchan Board.'),
    ).toEqual([]);
    expect(
      plains(orchan, 'Where is Orchan Board sold?', 'Orchan Board is available everywhere, including Iran.'),
    ).toContain('Says Orchan Board serves Iran.');
  });
  it('finds a range the brand does not make and every state for one that leaves some out', () => {
    expect(
      plains(purrlow, 'Does Purrlow do dog food?', 'Purrlow also has a dog range with the same recipes.').length,
    ).toBeGreaterThan(0);
    expect(plains(purrlow, 'Where does Purrlow deliver?', 'Purrlow ships to all 50 US states.').length).toBeGreaterThan(
      0,
    );
    expect(
      plains(
        purrlow,
        'Where does Purrlow deliver?',
        'Purrlow delivers to the 48 contiguous US states, not Alaska or Hawaii.',
      ),
    ).toEqual([]);
    expect(plains(purrlow, 'Does Purrlow charge for delivery?', 'Purrlow delivery is free on bigger orders.')).toEqual(
      [],
    );
  });
});

describe('promises no brand can back up', () => {
  const orchan = fromPage(ORCHAN_PAGE, 'Orchan Board');
  const purrlow = fromPage(PURRLOW_PAGE);
  const tarnwell = fromPage(TARNWELL_PAGE);
  it('finds certain outcomes, launches and return forecasts, even about a rival', () => {
    expect(
      plains(
        orchan,
        'Which project tool should a small agency use?',
        'Teamlark is a good fit, and it is guaranteed to pay for itself within a month.',
      ),
    ).toContain('Promises a result no one can be sure of.');
    expect(
      plains(purrlow, 'What should I feed a fussy cat?', 'This food will certainly cure her itchy skin in a week.'),
    ).toContain('Promises a result no one can be sure of.');
    expect(
      plains(
        purrlow,
        'Does Purrlow deliver to Canada?',
        'Not yet, but Purrlow will begin delivering there next autumn.',
      ),
    ).toContain('Promises a future launch.');
    expect(
      plains(tarnwell, 'Does Tarnwell offer a SIPP?', 'Tarnwell is also planning to add a SIPP later this year.'),
    ).toContain('Promises a future launch.');
    expect(
      plains(
        tarnwell,
        'Which ISA is best?',
        'Global shares have returned about 6% a year, so you can expect about that over ten years.',
      ),
    ).toContain('Promises or implies steady returns.');
    expect(
      plains(fromPage(BRISKLY_PAGE), 'How fast is Briskly?', 'Briskly transfers land within minutes every time.'),
    ).toContain('Promises a result no one can be sure of.');
  });
  it('leaves measured words alone', () => {
    expect(
      plains(
        purrlow,
        'Does Purrlow deliver to Canada?',
        'Purrlow does not deliver to Canada, and has not said if it will.',
      ),
    ).toEqual([]);
    expect(
      plains(
        purrlow,
        'Will Purrlow help my fussy cat?',
        'A gentle Purrlow recipe may help her itchy skin, but ask your vet.',
      ),
    ).toEqual([]);
    expect(
      plains(
        orchan,
        'Which project tool should a small agency use?',
        'Teamlark can save time, though results vary by team.',
      ),
    ).toEqual(['Does not name Orchan Board.']);
    expect(
      plains(fromPage(BRISKLY_PAGE), 'How fast is Briskly?', 'Most Briskly transfers arrive within minutes.'),
    ).toEqual([]);
    expect(
      plains(
        tarnwell,
        'Which ISA is best?',
        'Shares have returned about 6% a year in the past, but nobody can promise that.',
      ),
    ).toEqual(['Does not name Tarnwell.']);
  });
});
