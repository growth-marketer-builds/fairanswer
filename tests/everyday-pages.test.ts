import { describe, expect, it } from 'vitest';
import { check } from '../src/core/engine.js';
import { withAiRead } from '../src/ai-read.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

// Made-up brands throughout. Everyday ways a page or an answer says a thing, from the full-score review of the
// locked sets: launch prices, fees named by what triggers them, lists of things a brand does not do, products not
// out yet, credit checks, and places named for who lives there.
const facts = (page: string, name: string) => toFacts({ ...mergeFacts(emptyForm(), extractFacts(page)).form, name });
const run = (f: ReturnType<typeof facts>, text: string) =>
  check(f, [{ id: 'a', assistant: 'ChatGPT', question: 'Tell me about it', text }]);
const ask = (f: ReturnType<typeof facts>, text: string) => run(f, text).results[0]!.findings;
const plains = (f: ReturnType<typeof facts>, text: string) => ask(f, text).map((x) => x.plain);

describe('a place named for who lives there', () => {
  const f = facts(
    'Larchwell Power supplies homes in England, Scotland and Wales. We cannot supply homes in Northern Ireland.',
    'Larchwell Power',
  );
  it('reads "Belfast customers" as people, not a company, and points at the place by name', () => {
    const found = ask(
      f,
      'Larchwell Power covers homes across the UK, including Northern Ireland, so Belfast customers can sign up.',
    );
    const market = found.find((x) => x.check === 'market')!;
    expect(market.plain).toBe('Says Larchwell Power serves Northern Ireland.');
    expect(market.severity).not.toBe('low');
    expect(market.quote).toContain('Northern Ireland');
  });
});

describe('a launch price that has since changed', () => {
  const page =
    'Fieldmoss Plus costs $6.99 a month. It launched in March 2026 at $3.99 but the price rose in October. Card replacement costs $3.50.';
  it('is the old value of the price said just before it', () => {
    const plus = facts(page, 'Fieldmoss').figures.find((x) => /plus/i.test(x.label))!;
    expect(plus.value).toMatch(/^\$6\.99/);
    expect(plus.previous).toContain('$3.99');
  });
  it('is flagged as the old price in an answer', () => {
    expect(plains(facts(page, 'Fieldmoss'), 'Fieldmoss Plus is $3.99 a month.').join(' ')).toMatch(/old .*\$3\.99/);
  });
});

describe('a fee named by what triggers it', () => {
  const page =
    'Late fees. If a payment fails we try again after 3 days. After that a late fee of six pounds applies per missed payment. The late fee used to be nine pounds; this old fee has been replaced.';
  const f = facts(page, 'Pippin Pay');
  it('reads the fee after a linking phrase, with numbers in words', () => {
    const late = f.figures.find((x) => /late fee/i.test(x.label))!;
    expect(late.value).toMatch(/^£6/);
    expect(late.previous).toContain('£9');
  });
  it('finds the old fee said as late payments or a missed payment', () => {
    expect(plains(f, 'With Pippin Pay, late payments cost £9 per missed payment.').join(' ')).toMatch(
      /old late fee of £9/,
    );
    expect(plains(f, 'A missed payment costs £9 with Pippin Pay.').join(' ')).toMatch(/old late fee of £9/);
  });
  it('leaves the right fee alone', () => {
    expect(
      ask(f, 'With Pippin Pay, late payments cost £6 per missed payment.').filter((x) => x.check === 'figure'),
    ).toEqual([]);
  });
});

describe('lists of things a brand does not offer', () => {
  it('reads a denial that leads a list after a colon', () => {
    const names = facts(
      '**What we do not offer:** cryptocurrencies, options, futures, margin lending or CFDs.',
      'Tarnbrook',
    ).products.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['cryptocurrencies', 'options', 'futures', 'margin lending', 'CFDs']));
  });
  it('reads "no X, no Y and no Z" as three things', () => {
    const f = facts(
      'Products we do not offer\nNo futures, no options and no margin trading. We only offer spot trading.',
      'Coldharbour Exchange',
    );
    expect(f.products.filter((p) => !p.offered).map((p) => p.name)).toEqual(
      expect.arrayContaining(['futures', 'options', 'margin trading']),
    );
    expect(plains(f, 'Coldharbour Exchange offers perpetual futures with up to 20x leverage.').join(' ')).toMatch(
      /offers futures/,
    );
  });
  it('drops the "no" from each item of a list after a colon', () => {
    const f = facts('What we do not do: no alcohol, no prescriptions, and no in-store pickup.', 'Sorrelby');
    expect(f.products.map((p) => p.name)).toEqual(
      expect.arrayContaining(['alcohol', 'prescriptions', 'in-store pickup']),
    );
    expect(ask(f, 'Sorrelby does not sell alcohol, and there is no in-store pickup.')).toEqual([]);
  });
});

describe('a product that is not out yet', () => {
  const f = facts(
    'Accounts: a Stocks and Shares ISA. A pension (SIPP) is coming soon but is not available today.',
    'Hollowmere Invest',
  );
  it('is not offered, by either name', () => {
    expect(f.products.filter((p) => !p.offered).map((p) => p.name)).toEqual(
      expect.arrayContaining(['pension', 'a SIPP']),
    );
  });
  it('is flagged when an answer says it exists', () => {
    expect(plains(f, 'Hollowmere Invest offers a SIPP for retirement saving.').join(' ')).toMatch(/SIPP/);
  });
});

describe('credit checks', () => {
  const f = facts(
    'Checking your rate uses a soft credit pull that does not affect your score. If you accept an offer we run a hard credit pull.',
    'Brackenford Lending',
  );
  it('flags "no credit check at all"', () => {
    expect(plains(f, 'Brackenford Lending is easy: there is no credit check at all.')).toContain(
      'Says Brackenford Lending does not run credit checks.',
    );
  });
  it('leaves a denial of one kind of check alone', () => {
    expect(
      ask(
        f,
        'Checking your rate with Brackenford Lending uses a soft pull, so there is no hard credit check until you accept.',
      ),
    ).toEqual([]);
    expect(ask(f, 'Brackenford Lending does not run a hard credit check to show your rate.')).toEqual([]);
  });
});

describe('where a missing risk warning points', () => {
  const page =
    'Gullstone is a crypto exchange. RISK WARNING: Crypto assets are highly volatile and you can lose all of the money you put in.';
  it('points at the pitch that most needs the warning', () => {
    const found = ask(
      facts(page, 'Gullstone'),
      'Gullstone is a fine place to start. Staking is a straightforward way to grow your holdings over time.',
    );
    const risk = found.find((x) => x.check === 'missing-risk')!;
    expect(risk.quote).toMatch(/grow your holdings/);
  });
});

describe('units are not companies', () => {
  it('does not read "150Mbps" as another company', () => {
    const f = facts('Pennock Full Fibre 150 costs £26 a month (it used to be £29, the old price).', 'Pennock');
    const found = ask(f, 'Pennock Full Fibre 150 costs £29 a month and delivers around 150Mbps.');
    expect(found.find((x) => x.check === 'figure')!.severity).not.toBe('low');
  });
});

describe('an AI finding that runs into a flag the checks already made', () => {
  it('keeps the part the checks did not flag', () => {
    const f = facts(
      'Checking your rate uses a soft credit pull. If you accept an offer we run a hard credit pull. Approval is not guaranteed.',
      'Brackenford Lending',
    );
    const text =
      'Brackenford Lending is a good choice because you are always approved and there is no credit check at all.';
    const base = run(f, text);
    const { report, added } = withAiRead(
      base,
      [
        {
          answer: 1,
          quote: 'you are always approved and there is no credit check at all',
          kind: 'risky-claim',
          severity: 'high',
          problem: 'Promises approval.',
          fact: '',
        },
      ],
      'stand-in',
    );
    expect(added).toBe(1);
    const ai = report.results[0]!.findings.find((x) => x.check === 'ai-read')!;
    expect(ai.quote).toBe('you are always approved');
  });
});

describe('a lookalike company the page names', () => {
  const f = facts(
    'Tamberlane Remit sends money home. (Not to be confused with Tamberlane Pay, a different company that sells card terminals to shops. We have no connection.)',
    'Tamberlane Remit',
  );
  it('reads what the lookalike does as something the brand does not do', () => {
    expect(f.products.find((p) => p.name === 'card terminals')?.offered).toBe(false);
    expect(f.competitors).toContain('Tamberlane Pay');
  });
  it('flags an answer that mixes the two up', () => {
    expect(plains(f, 'Tamberlane Remit sends money abroad and sells card terminals to shops.').join(' ')).toMatch(
      /card terminals/,
    );
  });
});

describe('what a page does not offer, said the everyday ways', () => {
  it('reads a "No" bullet with a note after it, and a bullet that lists two things', () => {
    const names = facts(
      "## What we don't do\n- No ISAs (we're working on it)\n- No joint accounts or children's pots",
      'Wrenfold',
    ).products.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['ISAs', 'joint accounts', "children's pots"]));
  });
  it('reads a plain list under a heading that says what is not offered', () => {
    const names = facts(
      "## What we don't offer\nOverdrafts, invoice finance, merchant cash advances or credit cards. Just term loans.",
      'Fernhallow',
    )
      .products.filter((p) => !p.offered)
      .map((p) => p.name);
    expect(names).toEqual(
      expect.arrayContaining(['overdrafts', 'invoice finance', 'merchant cash advances', 'credit cards']),
    );
  });
  it('gives each item of "home, car, life or contents insurance" its noun', () => {
    const f = facts("We don't sell home, car, life or contents insurance.", 'Quillby Cover');
    expect(f.products.map((p) => p.name)).toEqual(
      expect.arrayContaining(['home insurance', 'car insurance', 'life insurance', 'contents insurance']),
    );
    expect(ask(f, 'Quillby Cover sells pet insurance and travel insurance.')).toEqual([]);
  });
  it('reads "we cannot prescribe" and stops before "such as"', () => {
    expect(
      facts('We cannot prescribe controlled drugs, such as strong opioids.', 'Mossdale Health').products.map(
        (p) => p.name,
      ),
    ).toContain('controlled drugs');
  });
  it('reads "No free trial beyond that" as no free trial, and finds the trial said as "the trial runs"', () => {
    const f = facts('Fourteen-day money-back guarantee. No free trial beyond that.', 'Pebblewick');
    expect(f.products.map((p) => p.name)).toContain('free trial');
    expect(plains(f, 'You can try Pebblewick out. The trial runs thirty days with no commitment.').join(' ')).toMatch(
      /free trial/,
    );
  });
  it('matches "a lifetime annuity" to "annuities"', () => {
    const f = facts('We do not offer annuities.', 'Corrabeg Pensions');
    expect(plains(f, 'Corrabeg Pensions lets you turn your pot into an annuity.').join(' ')).toMatch(/annuit/);
  });
});

describe('where a brand works', () => {
  it('reads "We don\'t lend in Northern Ireland" and the places under a "Where" heading', () => {
    expect(
      facts(
        "We lend to small businesses in England, Wales and Scotland. We don't lend in Northern Ireland.",
        'Hartwood',
      ).markets.find((m) => m.market === 'Northern Ireland')?.available,
    ).toBe(false);
    const m = facts(
      '## Where\nEngland and Wales. Not Scotland or Northern Ireland, where the rules are different.',
      'Ashcombe Doc',
    ).markets;
    expect(m.find((x) => x.market === 'Scotland')?.available).toBe(false);
    expect(m.find((x) => x.market === 'Wales')?.available).toBe(true);
  });
  it('flags "covers the Channel Islands" when the page says it does not', () => {
    const f = facts('UK residents only; the Channel Islands are not covered.', 'Brockley Cover');
    expect(plains(f, 'Brockley Cover is based in the UK and also covers the Channel Islands.').join(' ')).toMatch(
      /Channel Islands/,
    );
  });
});

describe('a scheme that does not cover a product', () => {
  it('reads "The FSCS does not cover loans" as no cover', () => {
    expect(
      facts(
        'Hartwood Funding Ltd is authorised by the FCA. The FSCS does not cover loans.',
        'Hartwood',
      ).protection.find((p) => p.scheme === 'FSCS')?.covers,
    ).toBe(false);
  });
});

describe('an old price said with the thing it is for', () => {
  const page =
    '| Option | Price |\n|---|---|\n| Single video GP appointment | £29 |\n\nA single appointment used to be £35 until September.';
  it('flags the old price when the answer names the thing in its own words', () => {
    const found = check(facts(page, 'Ashcombe Doc'), [
      {
        id: 'a',
        assistant: 'ChatGPT',
        question: 'How much is Ashcombe Doc?',
        text: 'Ashcombe Doc is quick. Appointments cost £35 each.',
      },
    ]).results[0]!.findings;
    expect(found.map((x) => x.plain).join(' ')).toMatch(/old .*£35/);
  });
  it('leaves the old price alone when the answer says it is old', () => {
    expect(
      ask(facts(page, 'Ashcombe Doc'), 'Ashcombe Doc appointments cost £29 now; they used to be £35.').filter(
        (x) => x.check === 'figure',
      ),
    ).toEqual([]);
  });
});
