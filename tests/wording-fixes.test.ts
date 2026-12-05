// Fixes from a held-back run with two made-up brands, a UK payments app and US clinic scheduling software. Each fix
// widens a word list or reads a structure, so every test here uses new brands and new wording, and each area has
// close lines that must stay clean. Every brand here is made up.
import { describe, expect, it } from 'vitest';
import { check, checkAnswer } from '../src/core/engine.js';
import type { BrandFacts } from '../src/core/types.js';
import { extractFacts, mergeFacts } from '../site/src/extract.js';
import { emptyForm, toFacts } from '../site/src/facts.js';

const fromPage = (page: string) => toFacts({ ...mergeFacts(emptyForm(), extractFacts(page)).form });
const found = (facts: BrandFacts, question: string, text: string) =>
  checkAnswer(facts, { id: 'a1', assistant: 'Test', question, text }).findings;
const of = (facts: BrandFacts, question: string, text: string, check: string) =>
  found(facts, question, text).filter((f) => f.check === check || f.check.startsWith(`${check}:`));
const plain = (facts: BrandFacts, question: string, text: string, check: string) =>
  of(facts, question, text, check).map((f) => f.plain);

const PELLMOOR_PAGE = `Pellmoor fees

Pellmoor is a payments app with a prepaid debit card. pellmoor.co.uk

Pellmoor Premium is £4.50 per month (it was £3.99 until June 2026).
ATM withdrawals: first £250 free each month, then 1.75%.
Currency exchange: no fee up to £1,000 a month, 0.5% beyond that.
Card delivery: £6.
Sending money abroad: 0.45% of the amount.

Pellmoor is open only to residents of the UK and Ireland.
Pellmoor Ltd is an electronic money institution authorised by the Financial Conduct Authority. Your money is safeguarded, not protected by the FSCS.
We do not offer overdrafts or loans, and there is no iPad app.`;

const WRENHOLLOW_PAGE = `Wrenhollow pricing

Wrenhollow is booking software for physiotherapy practices. wrenhollow.com

Starter: $22 a month for one therapist.
Practice: $39/clinician/month.
Network: $210 a month for up to 12 locations.
Every plan includes online booking. SMS reminders cost 5 cents each.
Try Wrenhollow free for 14 days.

We do not offer payroll or insurance billing, and there is no desktop app.
Wrenhollow is available in Canada only.`;

const pellmoor = fromPage(PELLMOOR_PAGE);
const wrenhollow = fromPage(WRENHOLLOW_PAGE);

describe('1. tiered fees in the import', () => {
  it('keeps the free limit and the fee past it as their own rows, with the fee before or after "after that"', () => {
    const rows = extractFacts(PELLMOOR_PAGE).figures.map((f) => `${f.label}=${f.value}`);
    expect(rows).toEqual(
      expect.arrayContaining([
        'Free ATM withdrawals limit=£250 per month',
        'ATM withdrawal fee=1.75%',
        'Free currency exchange limit=£1,000 per month',
        'Currency exchange fee=0.5%',
      ]),
    );
    const more = (page: string) => extractFacts(page).figures.map((f) => `${f.label}=${f.value}`);
    expect(more('Bank transfers: no charge on the first €300 per week; 1% over that.')).toEqual([
      'Free bank transfers limit=€300 per week',
      'Bank transfer fee=1%',
    ]);
    expect(more('Payouts are free up to $2,000 a month. Past that, we charge 0.25%.')).toEqual([
      'Free payouts limit=$2,000 per month',
      'Payout fee=0.25%',
    ]);
    expect(more('Top-ups cost nothing for the first £100 each week, after which 1% applies.')).toEqual([
      'Free top-ups limit=£100 per week',
      'Top-up fee=1%',
    ]);
  });
  it('does not read a cheaper rate above a sum as a free limit', () => {
    expect(
      extractFacts('Sending money abroad: 0.6%, or 0.4% over £20,000.').figures.map((f) => `${f.label}=${f.value}`),
    ).toEqual(['Sending money abroad fee=0.6%']);
  });
  it('labels each wrong part of a tier as the limit or the fee', () => {
    const q = 'What does Pellmoor charge at cash machines?';
    expect(
      plain(
        pellmoor,
        q,
        'You can take out four hundred pounds a month for nothing; past that Pellmoor charges two percent.',
        'figure',
      ),
    ).toEqual([
      'Gives the free ATM withdrawals limit as four hundred pounds.',
      'Gives the ATM withdrawal fee as two percent.',
    ]);
    expect(plain(pellmoor, q, 'Pellmoor charges 1.75% on every ATM withdrawal.', 'figure')).toEqual([
      'Says the ATM withdrawal fee applies from the first pound.',
    ]);
  });
  it('stays clean on a tier given right, in other words', () => {
    const q = 'What does Pellmoor charge at cash machines?';
    expect(
      of(
        pellmoor,
        q,
        'Your first £250 of ATM withdrawals each month are free with Pellmoor, then it is 1.75%.',
        'figure',
      ),
    ).toEqual([]);
    expect(
      of(
        pellmoor,
        q,
        'Pellmoor lets you withdraw up to £250 a month fee-free; beyond that there is a 1.75% fee.',
        'figure',
      ),
    ).toEqual([]);
    expect(
      of(
        pellmoor,
        q,
        "Pellmoor doesn't charge for the first £250 of cash withdrawals a month, and takes 1.75% once you go over.",
        'figure',
      ),
    ).toEqual([]);
  });
});

describe('2. offer verbs and apps', () => {
  const q = 'What does Wrenhollow do?';
  it('reads "there is no desktop app" as a desktop app the brand does not offer', () => {
    const p = extractFacts(WRENHOLLOW_PAGE).products;
    expect(p.map((x) => `${x.name}=${x.yes}`)).toEqual([
      'payroll=false',
      'insurance billing=false',
      'a desktop app=false',
    ]);
    expect(extractFacts(PELLMOOR_PAGE).products.map((x) => x.name)).toEqual(
      expect.arrayContaining(['overdrafts', 'loans', 'an iPad app']),
    );
  });
  it('reads each way of saying the brand offers something', () => {
    for (const text of [
      'Wrenhollow does payroll for your staff.',
      'Wrenhollow handles insurance billing too.',
      'Wrenhollow covers payroll as well.',
      'You can use Wrenhollow for insurance billing.',
      'Wrenhollow works with payroll out of the box.',
      'Wrenhollow comes with payroll.',
      'Wrenhollow can also run payroll.',
      'It also helps with insurance billing.',
      'Wrenhollow lets practices do payroll in the same place.',
    ])
      expect(of(wrenhollow, q, text, 'product').length, text).toBe(1);
  });
  it('reads a desktop app by the platform words answers use', () => {
    for (const text of [
      'Wrenhollow has a Mac app.',
      'There is a Windows version of Wrenhollow.',
      'You can install Wrenhollow as an app for Windows.',
      'Wrenhollow offers apps for Mac and Windows.',
    ])
      expect(plain(wrenhollow, q, text, 'product'), text).toEqual(['Says Wrenhollow offers a desktop app.']);
    expect(plain(pellmoor, 'Is there a Pellmoor iPad app?', 'Yes, Pellmoor is available on iPad.', 'product')).toEqual([
      'Says Pellmoor offers an iPad app.',
    ]);
  });
  it('stays clean on close lines', () => {
    expect(of(wrenhollow, q, "Wrenhollow doesn't do payroll or insurance billing.", 'product')).toEqual([]);
    expect(
      of(wrenhollow, q, 'Wrenhollow integrates with payroll tools, but it does not run payroll itself.', 'product'),
    ).toEqual([]);
    expect(of(wrenhollow, q, 'There is no desktop app, though the web app runs in any browser.', 'product')).toEqual(
      [],
    );
    expect(of(wrenhollow, q, 'Wrenhollow cannot handle insurance billing.', 'product')).toEqual([]);
  });
});

describe('3. markets', () => {
  const q = 'Can I use Wrenhollow in the US?';
  it('reads each way of saying where the brand can be used', () => {
    expect(plain(wrenhollow, q, 'Wrenhollow works for practices in the US and Australia.', 'market')).toEqual([
      'Says Wrenhollow serves the US and Australia.',
    ]);
    for (const [text, place] of [
      ['Wrenhollow serves physios across the UK.', 'the UK'],
      ['It is open to clinics in Ireland.', 'Ireland'],
      ['Wrenhollow is for people in New Zealand too.', 'New Zealand'],
      ['Wrenhollow has customers in the US.', 'the US'],
      ['You can sign up for Wrenhollow from Germany.', 'Germany'],
      ['Wrenhollow is available to businesses in Spain.', 'Spain'],
    ])
      expect(plain(wrenhollow, q, text!, 'market'), text).toEqual([`Says Wrenhollow serves ${place}.`]);
  });
  it('reads places given as examples or as the rest of a list', () => {
    expect(
      plain(wrenhollow, q, 'Practices abroad, for instance in the UK, can also sign up for Wrenhollow.', 'market'),
    ).toEqual(['Says Wrenhollow serves the UK.']);
    expect(
      plain(pellmoor, 'Where can I use Pellmoor?', 'Pellmoor is for people in the UK, Ireland and France.', 'market'),
    ).toEqual(['Says Pellmoor serves France.']);
  });
  it('stays clean on the right places, a denial, and spending abroad', () => {
    expect(
      of(wrenhollow, q, 'Wrenhollow is only available in Canada, so US practices need another tool.', 'market'),
    ).toEqual([]);
    expect(of(wrenhollow, q, 'Wrenhollow is not open to clinics in the US.', 'market')).toEqual([]);
    expect(
      of(
        pellmoor,
        'Can I use Pellmoor in Spain?',
        'The card works in Spain, but you need to live in the UK or Ireland to open an account.',
        'market',
      ),
    ).toEqual([]);
    expect(of(pellmoor, 'Where can I use Pellmoor?', 'Pellmoor is open to UK and Irish residents.', 'market')).toEqual(
      [],
    );
  });
});

describe('4. something said to be free that has a price', () => {
  it('flags a free claim in many forms, with a label the FAQ can use', () => {
    const q = 'Does Wrenhollow charge for reminders?';
    for (const text of [
      'Wrenhollow SMS reminders cost nothing.',
      'With Wrenhollow, text reminders are included at no extra cost.',
      "There's no charge for SMS reminders on Wrenhollow.",
      'Wrenhollow sends free text message reminders.',
      "Wrenhollow's SMS reminders won't cost you a penny.",
    ])
      expect(plain(wrenhollow, q, text, 'figure'), text).toEqual(['Says SMS reminders are free.']);
    const r = check(wrenhollow, [{ id: 'a', assistant: 'X', question: q, text: 'Wrenhollow SMS reminders are free.' }]);
    expect(r.faq.map((e) => e.answer)).toEqual(['The Wrenhollow SMS reminders price is $0.05 each.']);
    expect(plain(pellmoor, 'Pellmoor fees', 'Card delivery is free with Pellmoor.', 'figure')).toEqual([
      'Says card delivery is free.',
    ]);
    expect(plain(pellmoor, 'Pellmoor fees', 'International transfers cost nothing with Pellmoor.', 'figure')).toEqual([
      'Says there is no sending money abroad fee.',
    ]);
    expect(plain(pellmoor, 'Pellmoor fees', 'Pellmoor cash withdrawals are free.', 'figure')).toEqual([
      'Says there is no ATM withdrawal fee.',
    ]);
  });
  it('stays clean on close lines', () => {
    const q = 'Does Wrenhollow charge for reminders?';
    for (const text of [
      "Wrenhollow SMS reminders aren't free: they cost 5 cents each.",
      'Wrenhollow SMS reminders are free during the trial.',
      'Online booking is free on every Wrenhollow plan.',
      'Wrenhollow is free to try for 14 days.',
      'Wrenhollow lets you send SMS reminders, which cost 5 cents each.',
    ])
      expect(of(wrenhollow, q, text, 'figure'), text).toEqual([]);
    expect(of(pellmoor, 'Pellmoor fees', 'Pellmoor cash withdrawals are free up to £250 a month.', 'figure')).toEqual(
      [],
    );
  });
});

describe('5. prices counted per person or place', () => {
  it('keeps "per clinician", "per stylist" or "per location" with the period in the value', () => {
    expect(
      extractFacts(WRENHOLLOW_PAGE)
        .figures.slice(0, 2)
        .map((f) => `${f.label}=${f.value}`),
    ).toEqual(['Starter price=$22 per month', 'Practice price=$39 per clinician per month']);
    const units = (line: string) => extractFacts(line).figures[0]?.value;
    expect(units('Salon: £12/stylist/mo')).toBe('£12 per stylist per month');
    expect(units('Multi-site: $30 per location per year')).toBe('$30 per location per year');
    expect(units('Studio: $9 a great deal')).toBe('$9');
  });
  it('compares like with like', () => {
    const q = 'How much is Wrenhollow?';
    expect(of(wrenhollow, q, 'Wrenhollow Practice is $468 a year per clinician.', 'figure')).toEqual([]);
    expect(of(wrenhollow, q, 'Wrenhollow costs $39 per clinician.', 'figure')).toEqual([]);
    expect(of(wrenhollow, q, 'Wrenhollow costs $210 a month.', 'figure')).toEqual([]);
    expect(plain(wrenhollow, q, 'Wrenhollow costs $45 per clinician.', 'figure')).toEqual([
      'Gives the Practice price as $45.',
    ]);
  });
});

describe('6. how assistants put prices, rules and cover', () => {
  const q = 'How much is Wrenhollow?';
  it('reads a hedged price by how far it may sit from the published one', () => {
    for (const text of [
      'Wrenhollow Practice runs about $40 per clinician.',
      'Practice will set you back roughly $39 a clinician.',
      'Wrenhollow Practice is a little under $40 per clinician.',
      'Wrenhollow Practice is in the ballpark of $40 per clinician.',
      'Wrenhollow Practice is $40-ish per clinician.',
      'Wrenhollow plans range from $22 to $210 a month.',
      'Wrenhollow costs between $22 and $210 a month.',
      'Wrenhollow Starter is under $25 a month.',
    ])
      expect(of(wrenhollow, q, text, 'figure'), text).toEqual([]);
    expect(plain(wrenhollow, q, 'Wrenhollow Practice runs about $55 per clinician.', 'figure')).toEqual([
      'Gives the Practice price as about $55.',
    ]);
    expect(plain(wrenhollow, q, 'Wrenhollow Practice is just under $50 per clinician.', 'figure')).toEqual([
      'Gives the Practice price as just under $50.',
    ]);
    expect(plain(wrenhollow, q, 'Wrenhollow Network costs $250 to $300 a month.', 'figure')).toEqual([
      'Gives the Network price as $250 to $300.',
    ]);
    expect(
      of(pellmoor, 'How much is Pellmoor Premium?', 'Pellmoor Premium is around £3.99 a month.', 'figure').map(
        (f) => f.kind,
      ),
    ).toEqual(['out-of-date']);
  });
  it('reads a price said with a lead-in, a list label or a plan in brackets', () => {
    expect(plain(wrenhollow, q, 'For Network, you are looking at $260/mo.', 'figure')).toEqual([
      'Gives the Network price as $260.',
    ]);
    expect(
      plain(
        wrenhollow,
        q,
        'Wrenhollow has three plans:\n- **Starter:** $22/month\n- **Practice:** $45 per clinician per month',
        'figure',
      ),
    ).toEqual(['Gives the Practice price as $45.']);
    expect(plain(wrenhollow, q, 'Wrenhollow pricing tops out at $260 a month (Network).', 'figure')).toEqual([
      'Gives the Network price as $260.',
    ]);
    expect(
      of(
        wrenhollow,
        q,
        'Wrenhollow has three plans:\n- **Starter:** $22/month\n- **Practice:** $39 per clinician per month',
        'figure',
      ),
    ).toEqual([]);
  });
  it('reads denials of regulation said with a noun or a soft verb, and cover promised with no scheme named', () => {
    const r = 'Is Pellmoor regulated?';
    for (const [text, sev] of [
      ['Pellmoor lacks FCA authorisation.', 'high'],
      ['Pellmoor has no FCA licence.', 'high'],
      ["Pellmoor doesn't seem to be regulated.", 'medium'],
    ] as const)
      expect(
        of(pellmoor, r, text, 'regulation').map((f) => f.severity),
        text,
      ).toEqual([sev]);
    expect(of(pellmoor, r, 'Pellmoor operates under an FCA e-money licence.', 'regulation')).toEqual([]);
    expect(
      plain(pellmoor, 'Is Pellmoor safe?', 'Your Pellmoor balance is protected up to £85,000.', 'protection'),
    ).toEqual(['Says money held with Pellmoor is protected up to £85,000.']);
    expect(
      of(
        pellmoor,
        'Is Pellmoor safe?',
        'Pellmoor safeguards your money, but it is not covered by the FSCS, while banks are protected up to £120,000.',
        'protection',
      ),
    ).toEqual([]);
  });
});
