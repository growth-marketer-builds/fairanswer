// "Paste your pricing page": pulls the facts a pricing, about or legal page states plainly (prices, trial
// lengths, rates, regulators, protection schemes, where it is available) into the facts form. It only
// suggests: every row it adds is shown for the person to check before anything is compared with it.

import { RISKY_CATEGORIES, type Category } from '../../src/core/types.js';
import { PROTECTION_NAMES, regulatorsIn } from '../../src/core/engine.js';
import { anyWord, wordsToFigures } from '../../src/core/text.js';
import { placeLabel, placeMentions, placesIn, placeVariants } from '../../src/core/variants.js';
import {
  junkLabel,
  REGULATORS,
  SCHEMES,
  type FactForm,
  type FigureRow,
  type MarketRow,
  type ProductRow,
  type ProtRow,
  type RegRow,
} from './facts.js';
import {
  RISK_WARNING,
  MONEY,
  PERCENT,
  PRICE_FOR,
  CHANGE_ANY,
  LAUNCH_AT,
  LATER_CHANGE,
  PREVIOUS,
  UNTIL_DATE,
  SUBJECT_PLAN,
  tidy,
  words,
  withUnit,
} from './extract-text.js';
import {
  MONTHLY_COL,
  ANNUAL_COL,
  type TableRow,
  readTable,
  placeWord,
  placeColumns,
  placeTable,
  placeOnly,
  OLD_LEAD,
  OLD_AFTER,
  isHeading,
  tidyLabel,
  label,
} from './extract-tables.js';
import {
  COUNTRIES,
  countryRe,
  AVAIL,
  ONLY,
  OUTSIDE,
  EVERYWHERE_ELSE,
  CONTRAST,
  WHERE_HEADING,
  DENIED,
  DENIAL_START,
  placeSpans,
  placeRuns,
  marketText,
  exclusions,
} from './extract-places.js';
import {
  PRODUCT_NOT_IN,
  NOT_A_PRODUCT,
  HEDGE_TAIL,
  bareName,
  LIMITISH,
  productHeading,
  scopeNames,
  planScope,
  LOOKALIKE,
  denied,
  guessCategory,
} from './extract-denials.js';
import {
  PERIOD,
  PERIOD_WORD,
  singular,
  tiers,
  volumeTiers,
  FREE_ROW,
  CONTRACT_LENGTH,
  TRIAL_LENGTH,
  PLAN_PRICE,
  NOT_A_PLAN_PRICE,
  SERVICE_THING,
  mainSign,
  ONLY_PLACE,
  SERVICE_SUBJECT,
  NOT_SUITABLE,
  alsoCalled,
  plainText,
  THRESHOLD_LEAD,
  regionalPrices,
  CARD_PRICE,
  FAQ_THING,
  faqNote,
} from './extract-prices.js';
import { GENERIC_WORD, HEADING_PHRASE, brandName } from './extract-brand.js';

// Kept here so the page and the tests import everything from one place.
export { junkLabel };
export { tidyLabel } from './extract-tables.js';
export { guessCategory } from './extract-denials.js';
export { plainText } from './extract-prices.js';
export { brandName, withoutOfficial } from './extract-brand.js';

export interface Extracted {
  figures: FigureRow[];
  products: ProductRow[];
  markets: MarketRow[];
  regulation: RegRow[];
  protection: ProtRow[];
  /**
   * The kind of firm the text suggests, from words it uses about itself, never from what it says it does not do.
   * Only a guess: show it to the person to confirm.
   */
  category?: Category;
  domain?: string;
  /** The brand's name, when the text names it clearly. */
  name?: string;
  /** What the brand says it is, after "is": "invoicing software for freelancers and small agencies". */
  about?: string;
  /** The page warns that customers can lose money, or the firm is a kind where they can: tick "Customers can lose money". */
  risky?: boolean;
  /** The page itself warns that customers of the firm can lose money, rather than about one product. */
  riskWarned?: boolean;
  /** The page's own risk warning, for the risk sentence. */
  riskNote?: string;
  /** Other companies the page names, such as a lookalike it says not to confuse with the brand. */
  rivals?: string[];
}

// A risk warning on the page: "you could lose", "capital at risk", "prepared to lose all the money you invest".
export function extractFacts(text: string): Extracted {
  text = plainText(text);
  const out: Extracted = { figures: [], products: [], markets: [], regulation: [], protection: [] };
  const tradingRows = new Set<string>();
  // Numbers in words are read as figures: "free up to a thousand pounds" is "free up to £1,000".
  // A row copied from a table keeps its cells apart: tabs become pipes before spaces are tidied.
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => (/\S\t+\S/.test(l) ? l.trim().replace(/\t+/g, ' | ') : l).replace(/\s+/g, ' ').trim());
  const lines = rawLines.map((l) => wordsToFigures(l));
  // Plan names the page prices, such as "Growth" and "Scale", so "99.99% on Enterprise" is read as one plan's number.
  const plans = new Set<string>();
  const seen = new Set<string>();
  const rawSeen = new Set<string>();
  const addFigure = (
    lab: string,
    value: string,
    note = '',
    alsoSaid = '',
    scope = '',
    merge = false,
    guessed = false,
  ) => {
    // "Brightwick Fixed 12 tariff price" is the Fixed 12 tariff price: the brand's own name adds nothing.
    for (const b of early ? [early, early.split(/\s+/)[0]!] : [])
      if (b.length >= 4 && lab.toLowerCase().startsWith(`${b.toLowerCase()} `) && words(lab) >= words(b) + 3) {
        lab = lab.slice(b.length).trim();
        break;
      }
    const raw = lab.trim().toLowerCase();
    const firstRaw = !rawSeen.has(raw);
    rawSeen.add(raw);
    lab = tidyLabel(lab);
    // A plan name set in capitals on the page ("PRO", "BUSINESS") reads as "Pro"; real initials stay as they are.
    let l = tidy(lab)
      .replace(/\b([A-Z]{3,12})\b/g, (w) =>
        new RegExp(
          String.raw`^(?:FSCS|FDIC|SIPC|NCUA|CDIC|ISA|ISAS|SSO|API|VAT|ATM|APR|AER|APY|SEPA|ACH|SWIFT|USD|GBP` +
            String.raw`|EUR|SLA|SMS|CRM|SEO|ETF|ETFS|IBAN|BACS|CHAPS|NFT|NFTS|AWS|SAML|SCIM|GDPR|HIPAA|SOC|USDC` +
            String.raw`|USDT|BTC|ETH|UAE|USA|KSA|EEA|GCC|APAC|EMEA|LATAM)$`,
          '',
        ).test(w)
          ? w
          : w.charAt(0) + w.slice(1).toLowerCase(),
      )
      .replace(/^\w/, (c) => c.toUpperCase());
    // "United Kingdom: 99p per transfer" reads as "United Kingdom price": it is the price in the UK.
    const led = /^(.+?)\s+(price|fee|charge)$/i.exec(l);
    const ledPlace = led ? placeWord(led[1]!, false) : undefined;
    if (led && ledPlace && words(led[1]!) <= 4)
      l = `${led[2]!.charAt(0).toUpperCase()}${led[2]!.slice(1).toLowerCase()} in ${ledPlace}`;
    const k = l.toLowerCase();
    // The same name given twice ("Representative APR is 11.9% on larger loans", "smaller loans have a representative
    // APR of 24.9%") keeps both values in one row, so an answer quoting either is not marked wrong.
    const same = seen.has(k) ? out.figures.find((f) => f.label.toLowerCase() === k) : undefined;
    // The same price in another currency ("Growth €45/month" after "Growth $49 / month") or billed another way
    // ("$10 per user per month when billed annually") is kept in the same row, so an answer quoting it is right.
    const sign = (v: string) => /^[£$€]/.exec(v.trim())?.[0] ?? '';
    const otherCurrency = !!same && !!sign(value) && !same.value.includes(sign(value));
    if (same && (firstRaw || merge || otherCurrency) && value && !same.value.includes(value.split(' ')[0]!))
      same.value = `${same.value}, or ${value}`;
    // A label that names a place may run longer: "Fibre 150 price in Yorkshire and the Humber".
    if (!l || seen.has(k) || words(l) > (/\sin\s/.test(l) ? 10 : 7) || junkLabel(l)) return;
    seen.add(k);
    const plan = /^([A-Z][\w-]*)(?:\s+plan)?\s+price$/.exec(l);
    if (plan && !/^(?:Free|Monthly|Annual|Yearly|Minimum|Maximum|Total|Overage|Extra)$/.test(plan[1]!))
      plans.add(plan[1]!);
    // A protection scheme's limit is named by the scheme: "protected by the FSCS up to £85,000".
    const scheme = /^(FSCS|FDIC|SIPC|NCUA|CDIC)\b.*\blimit$/.exec(l);
    const schemeWords = scheme
      ? [scheme[1]!, ...(scheme[1] === 'FSCS' ? ['Financial Services Compensation Scheme'] : [])].join(', ')
      : '';
    out.figures.push({
      label: l,
      value,
      was: '',
      words: [alsoSaid, schemeWords].filter(Boolean).join(', '),
      note,
      ...(scope ? { scope } : {}),
      ...(guessed ? { guessed: true } : {}),
    });
  };

  // One row of a table: "Growth | $49 / month | $39 / month billed annually | 500,000 / month".
  const tableRow = (row: TableRow): string | undefined => {
    const name = tidy(row.name);
    if (!/^[A-Z0-9]/.test(name) || words(name) > 4 || MONEY.test(name)) return undefined;
    const money = (t: string) => new RegExp(MONEY.source, 'i').exec(t);
    const monthly =
      row.cells.find((c) => money(c.text) && MONTHLY_COL.test(c.header) && !ANNUAL_COL.test(c.header)) ??
      row.cells.find((c) => money(c.text) && !ANNUAL_COL.test(c.header) && !ANNUAL_COL.test(c.text));
    const annual = row.cells.find(
      (c) => c !== monthly && money(c.text) && (ANNUAL_COL.test(c.header) || ANNUAL_COL.test(c.text)),
    );
    // A price cell with no period takes the one its header names: "Monthly | $49" is $49 a month.
    const period = (c: { header: string; text: string }) =>
      /\b(?:month|mo|year|yr|annum|week|day)\b/i.test(c.text)
        ? ''
        : /\bmonth/i.test(c.header)
          ? ' per month'
          : ANNUAL_COL.test(c.header)
            ? ' per year'
            : '';
    const main = monthly ?? annual;
    let said: string | undefined;
    if (main) {
      const m = money(main.text)!;
      const cell = `${main.text.slice(0, m.index + m[0].length)}${period(main)}${main.text.slice(m.index + m[0].length)}`;
      // "Yearly | $90" next to "Monthly | $9" is $90 for the year, never $90 a month: a yearly cell is a price per year
      // when it says so, or when it is far more than the monthly price.
      const num = (t: string) => Number(money(t)![0].replace(/[^\d.]/g, ''));
      const perYear =
        !!monthly &&
        !!annual &&
        !/\bmonth|\/\s*mo\b/i.test(annual.text) &&
        (/\b(?:year|yr|annum)\b/i.test(annual.text) || num(annual.text) >= 2 * num(monthly.text));
      const alt =
        monthly && annual ? ` (${money(annual.text)![0].trim()} ${perYear ? 'per year' : 'billed annually'})` : '';
      said = `${name}: ${cell}${alt}`;
    }
    // Every row of a plan table names a plan, even one priced "Talk to us", so "99.99% on Enterprise" is read as Enterprise's.
    if (!/^free$/i.test(name) && words(name) === 1 && /^[A-Z][a-z]/.test(name)) plans.add(name);
    const scope = planScope(name);
    for (const c of row.cells) {
      if (c === monthly || c === annual || !c.header || !/\d/.test(c.text)) continue;
      const header = tidy(c.header);
      // "Events included" is the Growth event allowance; "Setup fee" is the Growth setup fee.
      const noun = header
        .replace(/\b(?:included|includes|per\s+month|a\s+month|monthly|limit|allowance|max(?:imum)?)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      const allowance = noun !== header;
      const label =
        allowance && noun
          ? `${name} ${singular(noun.split(/\s+/).pop()!).toLowerCase()} allowance`
          : `${name} ${header.toLowerCase()}`;
      const amount = new RegExp(`${MONEY.source}|${PERCENT.source}`, 'i').exec(c.text);
      let value: string;
      if (amount) value = withUnit(amount[0], c.text.slice(amount.index + amount[0].length));
      else {
        const n = /\d[\d,]*(?:\.\d+)?(?:\s+(?:million|billion|thousand))?/i.exec(c.text);
        if (!n) continue;
        const rest = c.text
          .slice(n.index + n[0].length)
          .replace(/^\s*\/\s*/, ' per ')
          .trim();
        const hasNoun = /^[a-z]/i.test(rest) && !/^per\b/i.test(rest);
        value = `${n[0]}${!hasNoun && noun ? ` ${noun.toLowerCase()}` : ''}${rest ? ` ${rest}` : ''}`
          .replace(/\s+/g, ' ')
          .trim();
      }
      // A column headed by a place ("UK | Ireland | US") holds that place's price: "Max 100GB price in the US".
      const place = amount && MONEY.test(amount[0]) ? placeLabel(header) : undefined;
      addFigure(place ? `${name} price in ${place}` : label, value, '', '', scope);
    }
    return said;
  };

  // One row of a table whose columns are places: "Max 100GB | £20 | €24 | $27" under "Plan | UK | Ireland | US" is the
  // Max 100GB price in the UK, in Ireland and in the US. A fee or rate row keeps its own name: "the monthly fee in the UAE".
  const placeColumnRow = (row: TableRow, kind = '') => {
    const name = tidy(row.name);
    if (!name || MONEY.test(name)) return;
    if (!/^free$/i.test(name) && words(name) === 1 && /^[A-Z][a-z]/.test(name)) plans.add(name);
    const scope = planScope(name);
    const charge = /\b(?:fees?|charges?|rates?|prices?|costs?|tariffs?|commissions?|limits?|allowances?)\b/i.test(name);
    for (const c of row.cells) {
      const h = c.header.replace(/[*_`]+/g, '').trim();
      const where = placeWord(h);
      if (!where || !/\d/.test(c.text)) continue;
      const amount = new RegExp(`${MONEY.source}|${PERCENT.source}`, 'i').exec(c.text);
      const value =
        amount && MONEY.test(amount[0]) && amount.index === 0
          ? withUnit(amount[0], c.text.slice(amount.index + amount[0].length))
          : tidy(c.text);
      // A row under a "Fee" or "Charge" header is that kind of charge: "Card replacement fee in France".
      const noun = /^(?:fees?|charges?)$/i.test(kind.trim())
        ? ` ${kind.trim().toLowerCase().replace(/s$/, '')}`
        : ' price';
      addFigure(`${name}${charge ? '' : noun} in ${where}`, value, '', '', scope);
    }
  };

  // One row of a table of prices by place: "United Kingdom | £0 | £9.99 | £69.99" under "Region | Free | Plus monthly
  // | Plus yearly" is the Plus monthly price in the UK and the Plus yearly price in the UK. The place is how answers
  // name it ("EU (euro countries)" is the EU), and the words in brackets are a note, never part of a name.
  const placeRow = (row: TableRow) => {
    const where = placeWord(row.name) ?? placeLabel(row.name) ?? tidy(row.name.replace(/\s*\([^()]*\)/g, ' '));
    if (!where || MONEY.test(where)) return;
    for (const c of row.cells) {
      // "Starter per month" is the Starter monthly price, and "Pro per year" the Pro yearly price.
      const header = tidy(c.header.replace(/\s*\([^()]*\)/g, ' '))
        .replace(/\s*(?:\bper|\ba|\/)\s*(?:month|mo)\b/gi, ' monthly')
        .replace(/\s*(?:\bper|\ba|\/)\s*(?:year|yr|annum)\b/gi, ' yearly')
        .replace(/\s+/g, ' ')
        .trim();
      if (!header || !/\d/.test(c.text)) continue;
      const money = new RegExp(MONEY.source, 'i').exec(c.text) ?? /^\s*(\d+(?:\.\d+)?\s?(?:p|¢))(?![\w])/.exec(c.text);
      const zero = !!money && /^[£$€]?\s?0(?:\.0+)?(?:\s?(?:GBP|USD|EUR))?$/i.test(money[0].trim());
      // A free plan priced at nothing in every place is a free plan that is offered, not a price.
      if (zero && /^free\b/i.test(header)) {
        if (!out.products.some((p) => p.name === 'a free plan'))
          out.products.push({ name: 'a free plan', words: 'free tier, free version', yes: true, note: '' });
        continue;
      }
      // "Plus monthly" belongs to the Plus plan, so an answer naming Plus is read against it.
      // "Small parcel" or "Standing charge" names a thing, not a plan: only a lone name or one with a period is a plan.
      const plan =
        /^([A-Z][\w-]*)(?:\s+(?:monthly|yearly|annual|annually|weekly|daily|price|pricing|plan|tier))?$/.exec(
          header,
        )?.[1];
      const planName =
        plan &&
        !/^(?:Monthly|Yearly|Annual|Annually|Weekly|Daily|Price|Prices|Pricing|Cost|Costs|Fee|Fees|Per|Billed|Total|Standard|Free)$/i.test(
          plan,
        )
          ? plan
          : '';
      if (planName) plans.add(planName);
      const scope = planName ? planScope(planName) : '';
      if (!money) {
        addFigure(`${header} in ${where}`, c.text.trim(), '', '', scope);
        continue;
      }
      const rest = c.text.slice(money.index + money[0].length);
      // A cell with no period takes the one its header names: "Plus yearly | $89.99" is $89.99 a year.
      const per = /\b(?:month|mo|year|yr|annum|week|day)\b/i.test(rest)
        ? ''
        : /\bmonth/i.test(header)
          ? ' per month'
          : ANNUAL_COL.test(header)
            ? ' per year'
            : /\bweek/i.test(header)
              ? ' per week'
              : '';
      const value = `${withUnit(money[0], rest)}${per}`;
      // "Per hour" is the price per hour; "Daily pass" is the daily pass price.
      const label = /^per\s/i.test(header)
        ? `Price ${header.toLowerCase()}`
        : /\b(?:price|pricing|fee|cost|charge|rate|tariff)s?\b/i.test(header)
          ? header
          : `${header} price`;
      addFigure(`${label} in ${where}`, value, '', '', scope);
    }
  };

  // The brand, worked out up front so "Ferrowyn is only available to customers in the UK" is read as where the brand
  // is, not as a product called Ferrowyn limited to some places.
  const siteAll =
    /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co\.uk|io|ai|app|co|net|org|uk|eu))\b/i.exec(
      text,
    );
  const early = brandName(text, siteAll?.[1]?.toLowerCase());
  const isBrand = (s: string) => !!early && anyWord([early, early.split(/\s+/)[0]!]).test(s);

  let heading = '';
  // The heading as the page wrote it, before numbers in words became figures: "One-Year Fixed Bond".
  let headingRaw = '';
  // The section a line sits under, kept across bullet lines until the next heading.
  let section = '';
  // A line such as "We cannot accept customers living in:" that the places on the lines below finish.
  let placeLead: { yes: boolean; only: boolean } | undefined;
  // Places only a product was said to be kept from, which a line about the brand itself overrules.
  const softPlaces = new Set<string>();
  // The period of the last plan price, for a sibling plan that leaves it out: "Classic ... a week for £38. Family
  // ... for £62" is £62 a week.
  let planPeriod = '';
  // The plan card a line sits on: "Enterprise" over "Contact sales", "SSO and SCIM", "99.9% uptime SLA". A card
  // ends at the next blank line or the next card.
  let card = '';
  // What a plan card lists: "Slack and Jira integrations", "SSO and SCIM", "Priority email support".
  const cardFeature = (line: string, plan: string) => {
    const l = line.trim().replace(/^[-*\u2022]\s*/, '');
    if (words(l) > 6 || /[.!?]$/.test(l) || /\d/.test(l)) return;
    const add = (name: string, also = '') => {
      if (!out.products.some((p) => bareName(p.name) === bareName(name)))
        out.products.push({
          name,
          words: also,
          yes: true,
          note: `Listed on the ${plan} plan.`,
          scope: planScope(plan),
        });
    };
    const tools = /^((?:[A-Z][\w.]*)(?:(?:\s*,\s*|\s+and\s+|\s*,\s*and\s+)[A-Z][\w.]*)*)\s+integrations?$/.exec(l);
    if (tools) {
      for (const t of tools[1]!.split(/\s*,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean))
        add(`${t} integration`, `integrates with ${t}, connects to ${t}, ${t} integration`);
      return;
    }
    const kit = l.split(/\s*,\s*(?:and\s+)?|\s+and\s+/);
    const known: Record<string, string> = {
      SSO: 'single sign-on, SAML',
      SCIM: 'user provisioning',
      SAML: 'single sign-on, SSO',
      'audit logs': 'audit log',
      'API access': 'API',
      'single sign-on': 'SSO',
    };
    if (kit.every((k) => Object.keys(known).some((n) => n.toLowerCase() === k.toLowerCase()))) {
      for (const k of kit) add(k, known[Object.keys(known).find((n) => n.toLowerCase() === k.toLowerCase())!]!);
      return;
    }
    if (
      new RegExp(
        String.raw`^(?:(?:priority|dedicated|24\/7|phone|email|chat|live\s+chat|community` +
          String.raw`|premium)\s+)+(?:[a-z]+\s+)?(?:support|success\s+manager|account\s+manager)$`,
        'i',
      ).test(l)
    )
      add(l.charAt(0).toLowerCase() + l.slice(1));
  };
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li]!;
    if (!line.trim()) {
      card = '';
      continue;
    }
    const cardName = /^\s*([A-Z][a-z][\w-]*(?:\s+[A-Z][a-z][\w-]*)?)\s*$/.exec(line)?.[1];
    if (
      cardName &&
      !HEADING_PHRASE.test(cardName) &&
      !/^(?:Free|Pricing|Plans?|Features?|Monthly|Annual|Yearly)$/i.test(cardName) &&
      CARD_PRICE.test(lines[li + 1] ?? '')
    ) {
      card = cardName;
      plans.add(cardName);
    } else if (card) cardFeature(line, card);
    // "Is there a mobile app?" answered "Yes, ..." or "No. ..." on the next line: the page says whether it offers it.
    const asked = FAQ_THING.exec(line.trim());
    const answer = (lines[li + 1] ?? '').trim();
    const yesNo = /^(yes|no)\b/i.exec(answer);
    if (
      asked &&
      yesNo &&
      !/\b(?:discounts?|prices?|pricing|costs?|fees?|refunds?|trials?|charges?|free)\b/i.test(asked[2]!) &&
      words(asked[2]!) <= 5
    ) {
      const name = `${asked[1] && /^an?\s/i.test(asked[1]) ? asked[1].toLowerCase() : ''}${asked[2]!.trim()}`;
      if (!out.products.some((p) => bareName(p.name) === bareName(name)))
        out.products.push({ name, words: alsoCalled(name), yes: /^yes$/i.test(yesNo[1]!), note: faqNote(answer) });
    }
    // A table is read by its column headers, row by row, and its lines are not read again as text.
    const table = readTable(lines, li);
    const placeRows =
      !!table && placeTable(table) && !(placeColumns(table) && !table.rows.every((r) => placeWord(r.name, false)));
    if (table && placeRows) {
      // "Region | Free | Plus monthly | Plus yearly": each price is named by its column and its place.
      for (const row of table.rows) placeRow(row);
      lines.splice(li, table.end - li);
      rawLines.splice(li, table.end - li);
      li--;
      continue;
    }
    if (table && placeColumns(table)) {
      // "Plan | UK | Ireland | US": every cell is a price in the place its column names, the leftmost place column too.
      for (const row of table.rows) placeColumnRow(row, table.head[0] ?? '');
      lines.splice(li, table.end - li);
      rawLines.splice(li, table.end - li);
      li--;
      continue;
    }
    if (table) {
      // Prices become a line of their own, "Growth: $49 / month ($39 billed annually)", read like any other price line.
      const said = table.rows.map((row) => tableRow(row)).filter((x): x is string => !!x);
      lines.splice(li, table.end - li, ...said);
      rawLines.splice(li, table.end - li, ...said);
      li--;
      continue;
    }
    // "Withdrawals: free up to £500 a month, then 1%" is two rows: the free limit, and the fee past it.
    const taken = new Set<number>();
    // "From 1 September 2026 Growth rose from $25 to $29": the old value of a plan, kept with it once it is found.
    const changes = [
      ...line.matchAll(
        new RegExp(
          `\\b([A-Z][\\w-]*(?:\\s+[A-Z][\\w-]*)?)\\s+(?:rose|went(?:\\s+up|\\s+down)?|increased|fell|dropped|changed|moved|jumped|climbed)\\s+from\\s+(${MONEY.source})\\s+to\\s+(${MONEY.source})`,
          'g',
        ),
      ),
    ];
    // "Growth went from $39 to $49 a month and Scale from $149 to $199": the second change leaves out its verb.
    if (changes.length)
      changes.push(
        ...line.matchAll(
          new RegExp(
            `\\b(?:and|while)\\s+([A-Z][\\w-]*(?:\\s+[A-Z][\\w-]*)?)\\s+from\\s+(${MONEY.source})\\s+to\\s+(${MONEY.source})`,
            'g',
          ),
        ),
      );
    for (const m of changes) {
      taken.add(m.index! + m[0].indexOf(m[2]!, m[1]!.length));
      taken.add(m.index! + m[0].lastIndexOf(m[3]!));
    }
    for (const m of line.matchAll(CHANGE_ANY)) {
      taken.add(m.index! + m[0].indexOf(m[1]!));
      taken.add(m.index! + m[0].lastIndexOf(m[2]!));
    }
    // "£14.50 a month for contents only, £21 a month for buildings only": the price comes first and what it buys after.
    // "A standing charge of 52p a day for electricity and 29p a day for gas": each is that thing's standing charge.
    let namedCharge: { end: number; name: string } | undefined;
    for (const m of line.matchAll(PRICE_FOR)) {
      const at = m.index!;
      if (taken.has(at)) continue;
      const thing = m[3]!
        .trim()
        .replace(/\s+only$/i, '')
        .replace(/^(?:the|a|an)\s+/i, '');
      if (
        !thing ||
        words(thing) > 5 ||
        /\b(?:each|every|per|first|up\s+to|over|under|example)\b/i.test(thing) ||
        NOT_A_PRODUCT.test(thing.replace(/\b(?:cover|plan)\b/gi, ''))
      )
        continue;
      const pre = line.slice(Math.max(0, at - 40), at);
      const own = new RegExp(
        String.raw`\b((?:standing|daily|monthly|annual|exit|late|service|delivery|booking|admin|set-?up` +
          String.raw`|membership|subscription)\s+(?:charge|fee)|deposit|excess)\s+(?:of\s+|is\s+|at\s+)?$`,
        'i',
      ).exec(pre);
      const carried =
        !own && namedCharge && /^\s*(?:,\s*)?(?:and|or|,)\s*$/.test(line.slice(namedCharge.end, at))
          ? namedCharge.name
          : undefined;
      const charge = own?.[1]?.toLowerCase() ?? carried;
      namedCharge = charge ? { end: at + m[0].length, name: charge } : undefined;
      addFigure(
        charge ? `${thing} ${charge}` : `${thing} price`,
        `${m[1]!.trim()}${m[2] ? ` per ${m[2].toLowerCase()}` : ''}`,
        '',
        `${thing} only`,
      );
      taken.add(at);
    }
    for (const v of volumeTiers(line)) {
      addFigure(v.label, v.value, '', v.words);
      for (const at of v.at) taken.add(at);
    }
    for (const t of tiers(line, heading)) {
      addFigure(t.limitLabel, t.limit);
      addFigure(t.feeLabel, t.fee);
      for (const at of t.at) taken.add(at);
    }
    // "Family plan: $119.99 in the US, £99.99 in the UK, in euro countries €99.99": one price per region, kept in one
    // row for the plan, so a place is never read as a product of its own ("euro countries price").
    for (const r of regionalPrices(line, heading)) {
      addFigure(r.label, r.value);
      for (const at of r.at) taken.add(at);
    }
    // Prices and percentages, each with the words in front of it, or the heading above it, as its name.
    const amounts = [...line.matchAll(new RegExp(`${MONEY.source}|${PERCENT.source}`, 'gi'))];
    // A worked example only adds up the prices already given: "Worked example: 3,000 kWh costs £744 ...", "so two
    // bikes cost £5 a month", "£6 plus seven times £2, which is £20". Its sums are not prices of their own.
    {
      let at = 0;
      for (const sentence of line.split(/(?<=[.!?])\s+/)) {
        const start = line.indexOf(sentence, at);
        at = start + sentence.length;
        const whole = /^(?:a\s+)?(?:worked\s+)?examples?\b|^for\s+(?:example|instance)\b|^e\.g\./i.test(sentence);
        const sum =
          /,?\s+(?:so\s+(?!far\b)|which\s+(?:is|comes\s+to|makes)\b|that['’]s\b|making\b|for\s+a\s+total\b|in\s+total\b)/i.exec(
            sentence,
          );
        const from = whole ? 0 : sum && /\d/.test(sentence.slice(0, sum.index)) ? sum.index : -1;
        if (from < 0) continue;
        for (const a of amounts) if ((a.index ?? 0) >= start + from && (a.index ?? 0) < at) taken.add(a.index ?? 0);
      }
    }
    let from = 0;
    let forBase: { at: number; label: string } | undefined;
    let lastSentAt = -1;
    for (const a of amounts) {
      const at = a.index ?? 0;
      if (taken.has(at)) {
        from = at + a[0].length;
        continue;
      }
      // "(was £3.99)", "previously £300", "raised from $9" or "$9 until August 2026" is the earlier value of the
      // number just before it.
      const last = out.figures[out.figures.length - 1];
      const untilDate =
        UNTIL_DATE.test(line.slice(at + a[0].length)) &&
        !!last &&
        (amounts.indexOf(a) > 0 || /^\s*\(?\s*(?:it\s+)?was\b/i.test(line));
      // "Previously the Everyday Saver paid 2.50%", "Price update: Team was $12 before March": an old value said in a
      // sentence of its own.
      const sentStart = Math.max(
        0,
        ...[...line.slice(0, at).matchAll(/[.!?](?:\s+|$)/g)].map((m) => m.index! + m[0].length),
      );
      const sentLead = line.slice(sentStart, at);
      const pastSentence =
        /^\s*(?:[\w ]{0,20}:\s*)?(?:previously|formerly|originally|until|before|up\s+until|last\s+year)\b/i.test(
          sentLead,
        ) && /\b(?:was|were|paid|cost|charged|used\s+to\s+(?:be|cost|pay))\s*:?\s*$/i.test(sentLead);
      // "The old US monthly price of $14.99 has been retired": an old value, of the row its words name.
      const oldLead = OLD_LEAD.exec(sentLead);
      const oldAfter = OLD_AFTER.test(line.slice(at + a[0].length));
      // "It launched in January 2026 at $2.99 but the price rose in September": a launch price the sentence says has
      // since changed is an old value.
      const sentRest = line.slice(at + a[0].length).split(/[.!?](?:\s|$)/)[0] ?? '';
      const launchOld = LAUNCH_AT.test(sentLead) && LATER_CHANGE.test(sentRest) && out.figures.length > 0;
      if (
        PREVIOUS.test(line.slice(Math.max(0, at - 30), at).replace(/[([]\s*$/, '')) ||
        untilDate ||
        pastSentence ||
        launchOld ||
        ((oldLead || oldAfter) && out.figures.length > 0)
      ) {
        const was = a[0].trim();
        // "US monthly": every word must be in the row's name, and a place must be the row's place.
        const quals = (oldLead?.[1] ?? '')
          .trim()
          .split(/\s+/)
          .filter((w) => w.length >= 2 && !/^(?:the|a|an|our|its|their|your|plan)$/i.test(w));
        const placesOf = (t: string) => placeMentions(t).map((p) => p.index);
        const qualRow = quals.length
          ? out.figures.find(
              (f) =>
                !f.was &&
                (/^[£$€]/.exec(f.value.trim())?.[0] ?? '') === (/^[£$€]/.exec(was)?.[0] ?? '') &&
                quals.every((w) =>
                  placesOf(w).length
                    ? placesOf(f.label).some((i) => placesOf(w).includes(i))
                    : new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(f.label),
                ),
            )
          : undefined;
        // The row the sentence names ("Team was $12") wins over the row said just before it.
        const stem = (l: string) =>
          l.replace(/\s+(?:price|fee|interest\s+rate|rate|limit|charge|cost)$/i, '').toLowerCase();
        const named = out.figures
          .filter(
            (f) =>
              stem(f.label).length >= 3 &&
              new RegExp(`\\b${stem(f.label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(sentLead),
          )
          .sort((x, y) => stem(y.label).length - stem(x.label).length)[0];
        const firstWord = (l: string) => stem(l).split(/\s+/)[0]!;
        const byFirst = named
          ? []
          : out.figures.filter(
              (f) =>
                firstWord(f.label).length >= 4 &&
                new RegExp(`\\b${firstWord(f.label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(sentLead),
            );
        // "It was 27.4p per kWh until March" with no name: the recent row in the same unit whose value is closest.
        const num = (v: string) => Number((/\d[\d,]*(?:\.\d+)?/.exec(v)?.[0] ?? 'NaN').replace(/,/g, ''));
        const unitOf = (v: string) =>
          `${/^[£$€]/.exec(v)?.[0] ?? ''}${/^\S*?(p|%)(?=\s|$)/.exec(v)?.[1] ?? ''}|${
            line
              .slice(at + a[0].length)
              .match(/^\s*(per\s+\w+)/i)?.[1]
              ?.toLowerCase() ?? ''
          }`;
        const wasNum = num(was);
        const near = out.figures
          .slice(-4)
          .filter(
            (f) =>
              !f.was &&
              f.value.split(' ')[0]!.replace(/[\d.,]/g, '') === was.replace(/[\d.,]/g, '') &&
              (!/per\s+\w+/i.test(unitOf(was).split('|')[1]!) ||
                f.value.toLowerCase().includes(unitOf(was).split('|')[1]!)),
          )
          .sort((x, y) => Math.abs(Math.log(num(x.value) / wasNum)) - Math.abs(Math.log(num(y.value) / wasNum)))[0];
        // A launch price goes with the price said just before it in the same passage ("Plus costs $4.99. It launched at $2.99").
        const launchRow = launchOld
          ? [...out.figures].reverse().find((f) => !f.was && line.slice(0, at).includes(f.value.split(' ')[0]!))
          : undefined;
        const row = qualRow ?? named ?? launchRow ?? (byFirst.length === 1 ? byFirst[0] : undefined) ?? near ?? last;
        if (row && was !== row.value.split(' ')[0] && !row.was.split(/,\s*/).includes(was))
          row.was = row.was ? `${row.was}, ${was}` : was;
        from = at + a[0].length;
        continue;
      }
      // "Rainy Day pot | 3.6% AER": a value in the cell after its name takes the name from the cell before.
      // "Family plan (up to six learners): $119.99": the words in brackets are a note on the name before them.
      const seg = line.slice(from, at).replace(/\s*\([^()]*\)\s*(?=:?\s*$)/, ' ');
      const parts = seg.split(/[,;.(|\u00b7]|\s\/\s|\band\b/);
      const tail = parts[parts.length - 1] ?? '';
      const before = !tail.trim() && /\|\s*$/.test(seg) && parts.length >= 2 ? parts[parts.length - 2]! : tail;
      // "In the US it is fifteen dollars a month": the price before it, in another place and currency.
      const inPlace = new RegExp(
        String.raw`(?:^|[.!?]\s+)In\s+((?:the\s+)?[A-Z][\w]*(?:\s+[A-Z][\w]*)?),?\s+(?:it\s+is|it['’]s` +
          String.raw`|it\s+costs|the\s+price\s+is|they\s+are|they\s+cost|that\s+is|this\s+is|you\s+pay)\s*$`,
        '',
      ).exec(line.slice(0, at));
      const lastRow = out.figures[out.figures.length - 1];
      if (inPlace && lastRow && /^[£$€]/.test(a[0].trim()) && !lastRow.value.includes(a[0].trim()[0]!)) {
        lastRow.value = `${lastRow.value} (${withUnit(a[0], line.slice(at + a[0].length))} in ${inPlace[1]})`;
        from = at + a[0].length;
        continue;
      }
      const after = line.slice(at + a[0].length);
      // "Earn 1 point per £10 spent", "£1 per £100": a sum after "per" is what a rate is counted in, not a price.
      if (/\b\d[\d,.]*\s+[a-z]+\s+per\s*$/i.test(line.slice(Math.max(0, at - 30), at))) {
        from = at + a[0].length;
        continue;
      }
      const isPct = PERCENT.test(a[0]) && !MONEY.test(a[0]);
      // The sentence the number sits in, from its start to the number.
      const sentAt = Math.max(
        0,
        ...[...line.slice(0, at).matchAll(/[.!?;](?:\s+|$)/g)].map((m) => m.index! + m[0].length),
      );
      const lead = line.slice(sentAt, at);
      const sentence = lead + line.slice(at).split(/(?<=[.!?])\s+/)[0];
      // A threshold after another sum ("0.40% on the first £50,000", "$6 under $50", "free at $80 or more") and a
      // worked example ("so a £3,000 transfer costs £13") are not prices of their own.
      const prev = [...amounts].reverse().find((b) => b.index! < at && b.index! >= sentAt);
      if (prev) {
        const between = line.slice(prev.index! + prev[0].length, at);
        const threshold = new RegExp(
          String.raw`^\s*(?:(?:a|per)\s+(?:year|month` +
            String.raw`|annum)\s+)?,?\s*(?:and\s+)?(?:free\s+)?(?:on\s+)?(?:the\s+)?(?:first|(?:part|anything` +
            String.raw`|everything|amounts?|orders?|balances?)\s+(?:above|over|under|below|beyond)|above|over` +
            String.raw`|under|below|beyond|from|to|at)\s*$`,
          'i',
        ).test(between);
        const example =
          /(?:^|[,:;]\s*|\s)(?:so|which\s+is|which\s+comes\s+to|that\s+is|that['’]s|for\s+example|for\s+instance|e\.g\.)\s/i.test(
            line.slice(prev.index!, at),
          );
        if (threshold || example) {
          from = at + a[0].length;
          continue;
        }
      }
      // A percentage is a discount, a rate of interest, an uptime promise ("99.9% SLA"), or else a fee.
      const pctKind =
        /^\s*(?:off|discount)\b/i.test(after) || /\bdiscount\s*:?\s*$/i.test(before)
          ? 'discount'
          : /interest|AER|APY|APR|EAR|AIR|savings|yield/.test(sentence) || /interest|savings|yield/i.test(sentence)
            ? 'interest rate'
            : /uptime|availability|\bSLA\b|service\s+level/i.test(sentence) ||
                (/uptime|\bSLA\b/i.test(line) && !before.trim())
              ? 'uptime'
              : 'fee';
      const what = isPct ? pctKind : 'price';
      let lab = pctKind === 'uptime' && isPct ? 'Uptime guarantee' : label(before, heading, what);
      // The protection scheme lines: "Claim up to £85,000 from the FSCS for eligible investments", "protected up to a
      // total of £120,000 by the Financial Services Compensation Scheme", "SIPC protects securities up to $500,000",
      // "of which $250,000 may be cash", "(£240,000 for joint accounts)". Each is that scheme's limit.
      if (!isPct) {
        // SIPC covers cash and securities together, so its limit is never a deposit limit.
        const limitOf = (sc: string, kind: string) => `${sc} ${sc === 'SIPC' && kind === 'deposit ' ? '' : kind}limit`;
        const FULL_SCHEME: Record<string, string> = {
          national: 'NCUA',
          canada: 'CDIC',
          federal: 'FDIC',
          securities: 'SIPC',
          financial: 'FSCS',
        };
        const shortOf = (x: string) =>
          x.length <= 4 ? x.toUpperCase() : FULL_SCHEME[x.split(/\s+/)[0]!.toLowerCase()]!;
        const SCHEME_WORD =
          String.raw`(FSCS|FDIC|SIPC|NCUA|CDIC|National\s+Credit\s+Union\s+Administration` +
          String.raw`|Canada\s+Deposit\s+Insurance\s+Corporation|Federal\s+Deposit\s+Insurance\s+Corporation` +
          String.raw`|Securities\s+Investor\s+Protection\s+Corporation` +
          String.raw`|Financial\s+Services\s+Compensation\s+Scheme)`;
        const upTo = line.slice(sentAt, at);
        const near = after.slice(0, 50).split(/[,.;(]/)[0]!;
        // The words right by the amount say what kind of money it is; the rest of the sentence only says invest or deposit.
        const kindOf = (...texts: string[]) => {
          for (const [i, t0] of texts.entries()) {
            // "Uninvested cash held within your Invest account" is cash: "Invest" there is the account's name.
            const t = t0.replace(/\buninvested\s+cash\b|\bInvest\s+(?:account|ISA)s?\b/g, 'cash');
            if (/\bjoint\s+accounts?\b/i.test(t)) return 'joint account ';
            if (/\binvest/i.test(t)) return 'investment ';
            if (/\b(?:deposit|saving)/i.test(t)) return 'deposit ';
            if (i < 2 && /\bcash\b/i.test(t)) return 'cash ';
          }
          return '';
        };
        const UP_TO =
          /\b(?:up\s+to(?:\s+a\s+(?:total|maximum)\s+of)?|to\s+at\s+least|insured\s+to|protected\s+to|covered\s+to)\s*$/i;
        const schemeAfter = new RegExp(
          String.raw`^[^.;]{0,25}?\b(?:from|by|under|with)\s+(?:the\s+)?${SCHEME_WORD}\b`,
          'i',
        ).exec(after);
        const schemeBefore = new RegExp(String.raw`\b${SCHEME_WORD}\b(?![^.;]*\b${SCHEME_WORD}\b)`, 'i').exec(upTo);
        const pageSchemes = [...new Set([...text.matchAll(new RegExp(SCHEME_WORD, 'gi'))].map((m) => shortOf(m[1]!)))];
        const lastLimit = [...out.figures]
          .reverse()
          .find((f) => / limit$/.test(f.label) && /^(?:FSCS|FDIC|SIPC|NCUA|CDIC)\b/.test(f.label));
        const part =
          /^\s*(?:for|of|may\s+be|can\s+be|is|in)\s+(?:claims\s+for\s+)?(cash|deposits?|investments?|securities)\b/i.exec(
            after,
          );
        if (/\bincluding\s*$|\bof\s+which\s*$/i.test(upTo) && part && (schemeBefore || lastLimit)) {
          // "Including $250,000 for cash", "of which $250,000 may be cash": a part of the limit.
          const sc = schemeBefore ? shortOf(schemeBefore[1]!) : lastLimit!.label.split(' ')[0]!;
          lab = `${sc} ${part[1]!.toLowerCase().replace(/s$/, '')} limit`;
        } else if (/\(\s*$/.test(upTo) && lastLimit && /^\s*for\s+[a-z][a-z ]{2,30}\)/i.test(after)) {
          // "£120,000 per person (£240,000 for joint accounts)": the limit for another kind of account.
          lab = `${lastLimit.label.split(' ')[0]} ${kindOf(near) || 'other '}limit`;
        } else if (schemeAfter && UP_TO.test(before)) {
          lab = limitOf(shortOf(schemeAfter[1]!), kindOf(before, near, sentence));
        } else if (schemeBefore && UP_TO.test(upTo)) {
          lab = limitOf(shortOf(schemeBefore[1]!), kindOf(before, near, sentence));
        } else if (
          UP_TO.test(upTo) &&
          /\b(?:insured|protected|covered)\b/i.test(upTo) &&
          pageSchemes.length === 1 &&
          !/\b(?:warranty|policy|plan|insurance\s+cover)\b/i.test(sentence)
        ) {
          // "Your savings federally insured to at least $250,000", with the scheme named in the next line.
          lab = `${pageSchemes[0]} ${kindOf(before, near, sentence) || (pageSchemes[0] === 'SIPC' ? '' : 'deposit ')}limit`;
        }
      }
      // "Euro countries price" names a place, not what is priced.
      if (lab && placeOnly(lab)) lab = '';
      // A percentage with no word of its own for what it is gets "fee" by default: a guess, so it is marked as one.
      let guessed =
        isPct &&
        pctKind === 'fee' &&
        !/\b(?:fees?|charges?|commissions?|rates?|costs?|prices?|interest|APR|AER|APY|markup|spread|cut)\b/i.test(
          `${before} ${heading}`,
        );
      let scope = '';
      // "Startups ... get 50% off Growth", "Non-profits get 30% off": a discount is named by who gets it.
      // An FAQ answer opens "Yes, registered nonprofits get 30% off": the yes and the "registered" name nobody.
      const getterLead = lead.replace(
        new RegExp(
          String.raw`^(\s*(?:[-*\u2022]\s*)?)(?:(?:yes|no|yep|sure|absolutely|of\s+course` +
            String.raw`|definitely)\b[,.!]?\s*)?(?:(?:registered|eligible|verified|qualifying|qualified` +
            String.raw`|accredited|approved|all)\s+)?`,
          'i',
        ),
        '$1',
      );
      const getter =
        pctKind === 'discount'
          ? new RegExp(
              String.raw`^\s*(?:[-*\u2022]\s*)?([A-Za-z][\w-]*(?:\s+[a-z][\w-]*)?)\b[^.;:]*?\b(?:get|gets|receive` +
                String.raw`|receives|save|saves|enjoy|enjoys|can\s+get|qualify\s+for)\s+(?:an?\s+)?$`,
              '',
            ).exec(getterLead)
          : null;
      let discountWords = '';
      if (
        getter &&
        !/^(?:You|We|They|It|Everyone|Anyone|Customers?|Users?|This|That|These|Those|There)$/i.test(
          getter[1]!.split(' ')[0]!,
        )
      ) {
        const [lead1, second] = getter[1]!.split(/\s+/);
        // "New users get a 25% discount" is the new user discount; "Startups on Growth get 50% off" the startup one.
        const who =
          second &&
          /^(?:users?|customers?|members?|students?|subscribers?|traders?|clients?|accounts?|businesses|savers?|investors?)$/i.test(
            second,
          )
            ? `${lead1} ${singular(second)}`
            : lead1!;
        lab = `${singular(who)} discount`;
        discountWords = [...new Set([who.toLowerCase(), singular(who).toLowerCase()])].join(', ');
      }
      // A label that says nothing ("Charge", "In funding discount") gives way to the heading above it, such as "Overage".
      // A heading that only says the section is about fees ("Fees") does not name a discount or a rate: "Fees discount".
      if (
        (!lab || !tidyLabel(lab)) &&
        heading &&
        tidyLabel(label('', heading, what)) &&
        !(what !== 'fee' && what !== 'price' && /^(?:fees?|pricing|prices?|charges?|costs?)$/i.test(heading.trim()))
      ) {
        lab = label('', heading, what);
        guessed = true;
      }
      // "99.9% uptime SLA on Scale; 99.99% on Enterprise", "$2 per extra 10,000 events on Growth": a number for one plan.
      const onPlan = /^(?:[^.;,]|(?<=\d)[.,](?=\d))*?\bon\s+(?:the\s+)?([A-Z][\w-]*)\b(?!\s+[A-Z])/.exec(
        after.split(new RegExp(`${MONEY.source}|${PERCENT.source}`, 'i'))[0]!,
      );
      if (lab && onPlan && plans.has(onPlan[1]!) && !lab.toLowerCase().includes(onPlan[1]!.toLowerCase())) {
        lab = `${onPlan[1]} ${lab.charAt(0).toLowerCase()}${lab.slice(1)}`;
        scope = planScope(onPlan[1]!);
      }
      // "99.9% uptime SLA" stacked under the "Enterprise" card is that plan's promise, not every plan's.
      if (lab && /\buptime\b/i.test(lab) && card && !scope && !lab.toLowerCase().includes(card.toLowerCase())) {
        lab = `${card} ${lab.charAt(0).toLowerCase()}${lab.slice(1)}`;
        scope = planScope(card);
      }
      // "Minimum deposit £1" under "Easy Saver": a limit for the product the heading names.
      // A protection scheme's limit belongs to the scheme, never to the heading above it.
      if (
        lab &&
        LIMITISH.test(lab) &&
        heading &&
        productHeading(heading) &&
        !lab.toLowerCase().includes(heading.toLowerCase()) &&
        !/^(?:FSCS|FDIC|SIPC|NCUA|CDIC)\b/.test(lab)
      ) {
        lab = `${heading} ${lab.charAt(0).toLowerCase()}${lab.slice(1)}`;
        scope = scopeNames(heading, headingRaw);
      }
      // "US shipping price": a number for one place is read only where an answer names that place.
      const placeLead = lab ? /^(the\s+)?(UK|US|USA|EU|EEA|Canada|Australia|Ireland)\s+(.+)$/i.exec(lab) : null;
      if (placeLead && !scope) {
        scope = placeVariants([placeLead[2]!]).join(', ');
        discountWords = placeLead[3]!.replace(/\s+(?:price|fee|cost|charge)$/i, '').toLowerCase();
      }
      // "- Cash ISA: 3.80% AER variable, up to £20,000 a year": a later amount on a "Name: ..." line belongs to that name.
      const lineName = /^\s*(?:[-*\u2022]\s*)?([A-Z][\w-]*(?:\s+[\w-]+){0,3}):\s/.exec(line);
      if (
        lineName &&
        heading &&
        lab &&
        !lab.toLowerCase().includes(lineName[1]!.toLowerCase()) &&
        lab.toLowerCase().includes(heading.split(/\s+/).pop()!.toLowerCase()) &&
        !GENERIC_WORD.test(lineName[1]!)
      )
        lab = `${lineName[1]} ${/\blimit$/i.test(lab) ? 'limit' : what}`;
      // "Loans of £1,000 to £4,999" or "loans from £1,000 to £25,000" is a band of amounts, not a price. "Seat
      // selection runs from $12 to $40" is a price range, kept whole so an answer quoting either end is right.
      const range = !isPct ? /^\s*(?:to|-|\u2013|and)\s*([£$€]\s?\d[\d,]*(?:\.\d+)?)/.exec(after) : null;
      if (range && /\b(?:from|between|of)\s*$/i.test(line.slice(sentAt, at))) {
        const endAt = at + a[0].length + range[0].indexOf(range[1]!);
        for (const b of amounts) if (b.index === endAt) taken.add(endAt);
        if (
          new RegExp(
            String.raw`\b(?:loans?|borrow(?:ing)?|amounts?|balances?|orders?|deposits?|savings|income|salary` +
              String.raw`|salaries|transfers?)\s+(?:\w+\s+){0,1}(?:from|between|of)\s*$`,
            'i',
          ).test(line.slice(sentAt, at))
        ) {
          from = at + a[0].length;
          continue;
        }
      }
      let value = withUnit(a[0], after);
      if (range && taken.has(at + a[0].length + range[0].indexOf(range[1]!))) value = `${a[0].trim()} to ${range[1]}`;
      // "Delivery is tiered by order total: $6 under $50, $3 from $50 to $79.99, and free at $80 or more" is one row
      // with every band.
      if (!isPct && /^\s*(?:under|below|up\s+to|over|above)\s+[£$€]\s?\d/i.test(after))
        value = line
          .slice(at)
          .split(/(?<=[.!?])\s+/)[0]!
          .replace(/[.!?]+$/, '')
          .trim();
      // "Priced per seat per month, billed annually: Starter at $12" gives each price its unit, and says how it is billed.
      const pricedPer = /\b(?:priced|charged|billed|costs?)\s+((?:per\s+[a-z]+\s*){1,2})/i.exec(lead);
      if (!isPct && pricedPer && value === a[0].trim()) value = `${value} ${pricedPer[1]!.trim()}`;
      const billed = /\bbilled\s+(annually|monthly|yearly|weekly)\b/i.exec(lead);
      const billNote = billed ? `Billed ${billed[1]!.toLowerCase()}.` : '';
      // "Classic serves two people with three recipes a week for £38": a plan named as the subject of its sentence
      // is what the price is for, and a period said before the price ("a week") is its period.
      const subject = !isPct ? SUBJECT_PLAN.exec(lead) : null;
      if (
        subject &&
        !GENERIC_WORD.test(subject[1]!) &&
        !/^(?:It|We|This|That|There|You|They|Our|Your|Every|Each|Any)$/.test(subject[1]!) &&
        (!lab || words(before) > 3)
      ) {
        lab = `${subject[1]} price`;
        guessed = false;
        const per = PERIOD.exec(lead) ?? PERIOD.exec(value.slice(a[0].trim().length));
        const period = per ? (per[1] ?? PERIOD_WORD[per[2]!.toLowerCase()])!.toLowerCase() : planPeriod;
        if (value === a[0].trim() && period) value = `${value} per ${period}`;
        if (period) planPeriod = period;
      }
      // "£0.75 for each extra swap": the thing after "for each" is what the price is for.
      const each = !isPct
        ? /^\s*(?:for|per)\s+(?:each|every|an?|one)\s+((?:extra|additional)\s+)?([a-z]{3,})\b/i.exec(after)
        : null;
      if (each && value === a[0].trim()) {
        lab ||= `${`${each[1] ?? ''}${each[2]}`.replace(/^\w/, (c) => c.toUpperCase())} price`;
        value = `${a[0].trim()} per ${each[2]}`;
      }
      // "$15 per user / month billed annually ($19 billed monthly)": both prices are right, so both go in one row,
      // and an answer quoting either one is not marked wrong.
      const billedAlt = !isPct
        ? /^[^()]{0,60}\(\s*([£$€]\s?\d[\d,]*(?:\.\d+)?)\s+(?:if\s+|when\s+)?(?:billed|paid)\s+(monthly|annually|yearly)\s*\)/i.exec(
            after,
          )
        : null;
      // "$14 per user per month (billed annually), $18 monthly": the second price is the same plan paid monthly.
      const monthlyAlt =
        !isPct && !billedAlt
          ? new RegExp(
              // Also "$12 per user per month, billed yearly. $15 billed monthly."
              String.raw`^[^,;.()]{0,60}(?:\(\s*|,\s*)billed\s+(annually` +
                String.raw`|yearly)\s*\)?\s*[,.]?\s*(?:or\s+)?([£$€]\s?\d[\d,]*(?:\.\d+)?)\s+(?:a\s+month\s+` +
                String.raw`|per\s+month\s+)?(?:monthly|billed\s+monthly|if\s+(?:paid|billed)\s+monthly` +
                String.raw`|month[- ]to[- ]month)\b`,
              'i',
            ).exec(after)
          : null;
      if (monthlyAlt && lab) {
        const unit = value.slice(a[0].trim().length).trim();
        value = `${a[0].trim()}${unit ? ` ${unit}` : ''} billed annually, or ${monthlyAlt[2]}${unit ? ` ${unit}` : ''} billed monthly`;
        const altAt = at + a[0].length + monthlyAlt[0].indexOf(monthlyAlt[2]!);
        for (const b of amounts) if (b.index === altAt) taken.add(altAt);
      }
      if (billedAlt && lab) {
        const unit = value
          .slice(a[0].trim().length)
          .replace(/\s*billed\s+\w+$/i, '')
          .trim();
        const mainBilled = /\bbilled\s+(annually|monthly|yearly)\b/i
          .exec(after.slice(0, after.indexOf('(')))?.[1]
          ?.toLowerCase();
        value = `${value.replace(/\s*billed\s+\w+$/i, '')}${mainBilled ? ` billed ${mainBilled}` : ''}, or ${billedAlt[1]}${unit ? ` ${unit}` : ''} billed ${billedAlt[2]!.toLowerCase()}`;
        const altAt = at + a[0].length + billedAlt[0].indexOf(billedAlt[1]!);
        for (const b of amounts) if (b.index === altAt) taken.add(altAt);
      }
      // "$9 per month ($90 per year)": the price for a whole year, kept with the monthly price.
      const yearAlt =
        !isPct && !billedAlt && !monthlyAlt
          ? /^[^()]{0,60}\(\s*([£$€]\s?\d[\d,]*(?:\.\d+)?)\s+(?:a|per)\s+year\s*\)/i.exec(after)
          : null;
      if (yearAlt && lab) {
        value = `${value}, or ${yearAlt[1]} per year`;
        const altAt = at + a[0].length + yearAlt[0].indexOf(yearAlt[1]!);
        for (const b of amounts) if (b.index === altAt) taken.add(altAt);
      }
      // "£62 (€70 in Ireland)": the same price in a second currency is kept with it, and not read as a price of its own.
      const alt =
        /^[^()£$€\d]{0,40}?\(\s*([£$€]\s?\d[\d,]*(?:\.\d+)?)\s+(?:in|for)\s+((?:the\s+)?[A-Z][\w ]{1,30}?)\s*\)/.exec(
          after,
        );
      if (alt && lab) {
        value = `${value} (${alt[1]} in ${alt[2]})`;
        const altAt = at + a[0].length + alt[0].indexOf(alt[1]!);
        for (const b of amounts) if (b.index === altAt) taken.add(altAt);
      }
      // "Maximum payout is £1,000,000 for buildings and £75,000 for contents": each amount names what it is for, and
      // the second takes the name the first was given.
      const forWhat = !isPct
        ? new RegExp(
            String.raw`^\s*(?:(?:a|per)\s+(?:month|year|day|week|kWh|unit|user|seat|person|bag` +
              String.raw`|employee)\s+)?for\s+((?!each\b|every\b|an?\b|one\b|the\s+first\b|life\b` +
              String.raw`|free\b)[a-z]+(?:\s+[a-z]+)?)\b`,
            'i',
          ).exec(after)
        : null;
      if (
        forWhat &&
        (sentence.match(
          /(?:[£$€]\s?\d[\d,.]*|\b\d+(?:\.\d+)?p)\s+(?:(?:a|per)\s+(?:month|year|day|week|kWh|unit|user|seat|person|bag|employee)\s+)?for\s+[a-z]/gi,
        )?.length ?? 0) >= 2 &&
        !/^\d|\b(?:months?|years?|days?|weeks?)$/i.test(forWhat[1]!)
      ) {
        const base = forBase && forBase.at === sentAt ? forBase.label : lab;
        if (base) {
          forBase = { at: sentAt, label: base };
          const thing = forWhat[1]!.replace(/\s+(?:and|or|only|cover|with)$/i, '');
          const named = /^(.*\b(?:tariff|plan|package|account|bundle|deal))\s+(price|rate|fee|cost)$/i.exec(base);
          if (!base.toLowerCase().includes(thing.toLowerCase()))
            lab = named
              ? `${named[1]} ${thing.toLowerCase()} ${named[2]}`
              : `${thing.charAt(0).toUpperCase()}${thing.slice(1)} ${base.charAt(0).toLowerCase()}${base.slice(1)}`;
        }
      }
      // "Free delivery on orders over $35", "Spend $50 to get a gift": a threshold, never a price. One that says what it
      // unlocks is kept as that threshold; any other is left out.
      if (!isPct && THRESHOLD_LEAD.test(lead) && !LIMITISH.test(lab) && !/\bthreshold\b/i.test(lab)) {
        const unlocks =
          /\bfree\s+([a-z]+(?:\s+(?!on\b|for\b|over\b|when\b|with\b|if\b|above\b)[a-z]+)?)\s+(?:on|for|over|above|when|with|if|once)\b/i.exec(
            lead,
          );
        if (unlocks)
          addFigure(
            `Free ${unlocks[1]!.toLowerCase()} threshold`,
            a[0].trim(),
            '',
            `free ${unlocks[1]!.toLowerCase()}`,
          );
        from = at + a[0].length;
        continue;
      }
      // A price of nothing for a plan or for the service is a free plan, which customers ask about as a plan, not a
      // price. A fee, charge, deposit or delivery line of nothing ("Setup fee: £0") is no plan at all: it is kept as
      // that row's value, so an answer that gives it a price is read against it.
      const zero = !isPct && /^[£$€]?\s?0(?:\.0+)?$/.test(a[0].trim());
      if (zero && !NOT_A_PLAN_PRICE.test(`${lab} ${line.slice(sentAt, at)}`) && (!lab || PLAN_PRICE.test(lab))) {
        if (!out.products.some((p) => p.name === 'a free plan'))
          out.products.push({ name: 'a free plan', words: 'free tier, free version', yes: true, note: '' });
      } else if (zero && !lab) {
        // A zero with nothing to say what it is for says nothing.
      } else if (lab) {
        // "and one dollar fifty on Scale" after "$2 per extra 10,000 events on Growth": the same unit as the one before.
        const prevRow = out.figures[out.figures.length - 1];
        const prevUnit = prevRow && sentAt === lastSentAt ? /^\S+\s+(per\s+.+)$/.exec(prevRow.value)?.[1] : undefined;
        if (
          prevUnit &&
          value === a[0].trim() &&
          /^[£$€]/.test(value) &&
          /\boverage|\bextra\b/i.test(`${prevRow!.label} ${prevRow!.value}`)
        )
          value = `${value} ${prevUnit}`;
        addFigure(lab, value, billNote, discountWords, scope, false, guessed);
        lastSentAt = sentAt;
      }
      from = at + a[0].length;
    }
    for (const m of changes) {
      const plan = m[1]!.toLowerCase();
      const row =
        out.figures.find((f) => f.label.toLowerCase() === `${plan} price`) ??
        out.figures.find((f) => f.label.toLowerCase().startsWith(`${plan} `));
      const was = m[2]!.trim();
      if (row && was !== row.value.split(' ')[0] && !row.was.split(/,\s*/).includes(was))
        row.was = row.was ? `${row.was}, ${was}` : was;
    }
    // "Combined cover rose from £26 to £29 a month", "the unit rate rose from 23.9p to 24.8p": the old value goes
    // with the row that holds the new one, whatever the subject is called.
    for (const m of line.matchAll(CHANGE_ANY)) {
      const [was, now] = [m[1]!.trim(), m[2]!.trim()];
      const row = out.figures.find((f) => f.value.split(' ')[0] === now);
      if (row && !row.was.split(/,\s*/).includes(was)) row.was = row.was ? `${row.was}, ${was}` : was;
    }
    // Trials and other day counts that customers ask about.
    // "14-day free trial", "Free trial: 14 days", "a free trial of 2 weeks", "try it free for 14 days", "14 days free".
    const trial = TRIAL_LENGTH.exec(line);
    if (trial) {
      const n = trial[1] ?? trial[3] ?? trial[5] ?? trial[7]!;
      const unit = (trial[2] ?? trial[4] ?? trial[6] ?? trial[8]!).toLowerCase().replace(/s$/, '');
      addFigure('Free trial', `${n} ${unit}${n === '1' ? '' : 's'}`);
    }
    // "Until this spring the trial was 14 days": the old length goes with the trial.
    const trialWas =
      /\btrial\s+(?:was|used\s+to\s+be|lasted)\s+(\d{1,3})\s+days\b|\b(\d{1,3})[- ]day\s+trial\s+(?:until|before)\b/i.exec(
        line,
      );
    const trialRow = out.figures.find((f) => f.label === 'Free trial');
    if (trialWas && trialRow) {
      const was = `${trialWas[1] ?? trialWas[2]} days`;
      if (was !== trialRow.value && !trialRow.was.split(/,\s*/).includes(was))
        trialRow.was = trialRow.was ? `${trialRow.was}, ${was}` : was;
    }
    // "Contract length: 18 months", "an 18-month contract", "minimum term 18 months": how long a customer is tied in.
    const contract = CONTRACT_LENGTH.exec(line);
    if (contract) {
      const n = contract[1] ?? contract[3]!;
      const unit = (contract[2] ?? contract[4]!).toLowerCase().replace(/s$/, '');
      addFigure('Contract length', `${n} ${unit}${n === '1' ? '' : 's'}`, '', 'contract, minimum term, tied in');
    }
    const refund = /\b(\d{1,3})[- ]day\s+(?:money[- ]back|refund)\s+(?:guarantee|policy|promise)\b/i.exec(line);
    if (refund) addFigure('Money-back guarantee', `${refund[1]} days`);
    // A free plan, read sentence by sentence: "There is no permanent free plan" says there is none, even with words
    // between "no" and "free plan", and is one row with "a free plan" however the page words it.
    for (const sentence of line.split(/(?<=[.!?])\s+/)) {
      const freePlan = /\bfree(?:[\s-]+(?:forever|for[\s-]+life|permanent))?\s+(plan|tier|version|account)\b/i.exec(
        sentence,
      );
      if (!freePlan) continue;
      const none = new RegExp(
        String.raw`\b(?:no|not|never|without)\s+(?:[\w-]+\s+){0,2}free(?:[\s-]+(?:forever|for[\s-]+life` +
          String.raw`|permanent))?\s+(?:plan|tier|version|account)\b|\b(?:do(?:es)?\s+not` +
          String.raw`|do(?:es)?n['’]t)\s+(?:offer|have|provide)\s+(?:a\s+|an\s+` +
          String.raw`|any\s+)?(?:[\w-]+\s+){0,2}free\s+(?:plan|tier|version)\b`,
        'i',
      ).test(sentence);
      const name = none ? 'a free plan' : `a free ${freePlan[1]!.toLowerCase()}`;
      const row = out.products.find(
        (p) => p.name === name || (none && /\bfree(?:[\s-]+[\w-]+)?\s+plan$/i.test(p.name)),
      );
      if (row && none)
        Object.assign(row, {
          name: 'a free plan',
          words: 'free tier, free version, free forever plan, permanent free plan',
          yes: false,
        });
      else if (!row)
        out.products.push({
          name,
          words: none ? 'free tier, free version, free forever plan, permanent free plan' : '',
          yes: !none,
          note: '',
        });
    }

    // "No withdrawals during the term" under "One-Year Fixed Bond": a rule for that product, read only where it is named.
    for (const m of line.matchAll(
      /(?:^|[.;!?]\s+)No\s+([a-z][\w-]*(?:\s+[a-z][\w-]*)?)\s+((?:during|before|until|within)\s+(?:the|its|your)\s+[a-z][\w\s-]{1,30}?)\s*(?=[.;!?]|$)/g,
    )) {
      if (!heading || !productHeading(heading)) continue;
      const thing = m[1]!.trim();
      const name = `${thing} ${m[2]!.trim()}`;
      const stem = thing.replace(/s$/, '');
      const verb = /^withdrawals?$/i.test(thing) ? ', withdraw, withdrawing' : '';
      if (!out.products.some((p) => bareName(p.name) === bareName(name)))
        out.products.push({
          name,
          words: `${thing}, ${stem}${verb}`,
          yes: false,
          note: `No ${name} on the ${heading}.`,
          scope: scopeNames(heading, headingRaw),
        });
    }
    // "Data retention: 30 days on Free, 13 months on Growth, 25 months on Scale": one number for each plan.
    const perPlan = [
      ...line.matchAll(
        new RegExp(
          String.raw`(\d[\d,.]*\s+(?:days?|weeks?|months?|years?|hours?|GB|TB|MB|users?|seats?|projects?` +
            String.raw`|events?|members?|requests?|calls?|contacts?|sites?))\s+(?:on|for|with` +
            String.raw`|in)\s+(?:the\s+)?([A-Z][\w-]*)\b`,
          'g',
        ),
      ),
    ].filter((m) => plans.has(m[2]!) || /^Free$/.test(m[2]!));
    const perLead = /^\s*(?:[-*\u2022]\s*)?([A-Z][A-Za-z\s-]{2,40}?)\s*(?::|\s(?:is|are|lasts?|runs?)\b)\s*/.exec(line);
    if (perPlan.length && perLead && perPlan[0]!.index! === perLead[0].length && !isBrand(perLead[1]!)) {
      const what = perLead[1]!.trim();
      for (const m of perPlan)
        addFigure(`${m[2]} ${what.charAt(0).toLowerCase()}${what.slice(1)}`, m[1]!.trim(), '', '', planScope(m[2]!));
    }
    // "Session replay (Scale and Enterprise only)", "SSO/SAML (Enterprise only)": a feature kept to some plans.
    const planOnlyBullet = new RegExp(
      String.raw`^\s*(?:[-*\u2022]\s*)?([A-Za-z][\w\s/&-]{1,40}?)\s*\(\s*((?:[A-Z][\w-]*)(?:(?:,\s*` +
        String.raw`|\s+and\s+|\s+or\s+)[A-Z][\w-]*)*)\s+(?:plans?\s+)?only\s*\)\s*\.?$`,
      '',
    ).exec(line);
    if (
      planOnlyBullet &&
      planOnlyBullet[2]!.split(/,\s*|\s+and\s+|\s+or\s+/).every((p) => plans.has(p)) &&
      !NOT_A_PRODUCT.test(planOnlyBullet[1]!)
    ) {
      const item = planOnlyBullet[1]!.trim();
      const name =
        /^[A-Z][a-z]/.test(item) && !/^[A-Z][a-z]+\s+[A-Z]/.test(item)
          ? item.charAt(0).toLowerCase() + item.slice(1)
          : item;
      const also = item.includes('/')
        ? item
            .split('/')
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
      if (/\bSSO\b/.test(item)) also.push('single sign-on');
      if (!out.products.some((p) => bareName(p.name) === bareName(name)))
        out.products.push({
          name,
          words: also.join(', '),
          yes: true,
          note: `Only on ${planOnlyBullet[2]!.replace(/\s+or\s+/g, ' and ')}.`,
        });
    }
    // "Unlimited seats on every plan": the brand does not charge per seat.
    const unlimited =
      /\bunlimited\s+(seats|users|members|team\s+members)\b[^.;]*?\b(?:on|with|in)\s+(?:every|all|each|any)\s+(?:of\s+(?:our|the)\s+)?plans?\b/i.exec(
        line,
      );
    if (unlimited && !out.products.some((p) => p.name === 'per-seat pricing')) {
      out.products.push({
        name: 'per-seat pricing',
        words: 'per seat, per user, per-user pricing, per member, per team member, each seat, each user',
        yes: false,
        note: `${unlimited[0].replace(/^\w/, (c) => c.toUpperCase())}.`,
      });
    }
    // "Free for up to 5 users" under "Starter": how many users a plan allows.
    // A plan card stacks its limits one to a line under the plan's name: "Starter / $0 / Up to 3 users".
    const upTo =
      /(?:\b(?:(free)\s+)?for\s+|^\s*(?:[-*\u2022]\s*)?)up\s+to\s+(\d[\d,]*)\s+(users|seats|members|people|editors|agents|projects)\b/i.exec(
        line,
      );
    if (upTo && heading && productHeading(heading)) {
      const noun = singular(upTo[3]!.toLowerCase()).replace(/^people$/, 'person');
      addFigure(
        `${heading} ${noun} limit`,
        `${upTo[2]} ${upTo[3]!.toLowerCase()}`,
        '',
        '',
        [heading, ...(upTo[1] ? ['free plan', 'free tier', 'free version'] : [])].join(', '),
      );
      if (upTo[1] && !out.products.some((p) => p.name === 'a free plan'))
        out.products.push({ name: 'a free plan', words: 'free tier, free version', yes: true, note: '' });
    }
    // Rows read sentence by sentence: things that cost nothing, products only offered in some places, and who the
    // product is not suitable for.
    for (const sentence of line.split(/(?<=[.!?])\s+/)) {
      const free = FREE_ROW.exec(sentence);
      if (
        free &&
        !/^(?:it|this|that|everything|there|you|we|they)$/i.test(free[1]!) &&
        !NOT_A_PRODUCT.test(free[1]!.replace(/\b(?:fees?|charges?|costs?)\b/gi, ''))
      ) {
        const thing = free[1]!;
        const fee = /\b(?:deposits?|withdrawals?|transfers?|payments?|spending|swaps?|exchanges?)$/i.test(thing);
        const label = `${fee ? thing.replace(/s$/i, '') : thing} ${fee ? 'fee' : 'price'}`;
        const k = label.toLowerCase();
        if (!seen.has(k) && words(label) <= 6) {
          seen.add(k);
          const service = SERVICE_THING.test(thing) || /\s/.test(thing);
          out.figures.push({
            label: label.replace(/^\w/, (c) => c.toUpperCase()),
            value: `${mainSign(text) || '£'}0`,
            was: '',
            words: service ? thing.toLowerCase() : '',
            note: sentence.replace(/^\w/, (c) => c.toUpperCase()),
          });
        }
      }
      const only = ONLY_PLACE.exec(sentence);
      if (
        only &&
        !SERVICE_SUBJECT.test(only[1]!) &&
        !isBrand(only[1]!) &&
        COUNTRIES.some((c) => countryRe(c).test(only[2]!))
      ) {
        const name =
          /^[A-Z][a-z]/.test(only[1]!) && !/^[A-Z][a-z]+\s+[A-Z]/.test(only[1]!)
            ? only[1]!.charAt(0).toLowerCase() + only[1]!.slice(1)
            : only[1]!;
        if (!out.products.some((p) => bareName(p.name) === bareName(name)))
          out.products.push({ name, words: '', yes: true, note: sentence.replace(/[.!]?$/, '.') });
      }
      // "Single sign-on and audit logs come only with Scale": features limited to one plan.
      const planOnly = new RegExp(
        String.raw`^(?:The\s+)?([A-Za-z][\w\s,-]{1,60}?)\s+(?:comes?|is|are)\s+(?:only\s+(?:with|on|in)` +
          String.raw`|available\s+only\s+(?:with|on))\s+(?:the\s+)?([A-Z][\w-]*)\b`,
        '',
      ).exec(sentence);
      if (planOnly && !SERVICE_SUBJECT.test(planOnly[1]!) && !COUNTRIES.some((c) => countryRe(c).test(planOnly[2]!))) {
        for (const raw of planOnly[1]!.split(/,\s*(?:and\s+)?|\s+and\s+/)) {
          const item = raw.trim();
          if (!item || words(item) > 4 || NOT_A_PRODUCT.test(item)) continue;
          const name =
            /^[A-Z][a-z]/.test(item) && !/^[A-Z][a-z]+\s+[A-Z]/.test(item)
              ? item.charAt(0).toLowerCase() + item.slice(1)
              : item;
          if (!out.products.some((p) => bareName(p.name) === bareName(name)))
            out.products.push({
              name,
              words: /^single sign-on$/i.test(name) ? 'SSO' : '',
              yes: true,
              note: `Only on ${planOnly[2]}.`,
            });
        }
      }
      const unfit = NOT_SUITABLE.exec(sentence);
      if (unfit) {
        const group = unfit[2]!.trim();
        const name = `suitable for ${group}`;
        const subject = unfit[1]!.replace(/^(?:and|but|so|also)\s+/i, '');
        const clause = sentence.slice(sentence.indexOf(subject, unfit.index)).replace(/[.!]?$/, '.');
        if (!out.products.some((p) => p.name === name))
          out.products.push({
            name,
            words: `safe for ${group}`,
            yes: false,
            note: clause.replace(/^\w/, (c) => c.toUpperCase()),
          });
      }
    }

    // Regulators, by short or full name ("the Financial Conduct Authority"), with the status the page states.
    // "Metals services are provided by Velmora Ltd and are not regulated by the FCA" is about one product, not
    // about the firm, so it gives no status for the firm.
    const sentenceAt = (i: number) => {
      const from = Math.max(line.lastIndexOf('. ', i), line.lastIndexOf('! ', i), line.lastIndexOf('? ', i));
      return line.slice(from < 0 ? 0 : from + 2, i);
    };
    const PRODUCT_SUBJECT =
      /^\s*(?:the\s+|our\s+|these\s+)?(?:[A-Z][\w&-]*\s+){0,3}(?:services?|products?|trading|investments?|plans?)\s+(?:is|are|isn['’]t|aren['’]t|provided|offered)\b/;
    for (const { reg: r, index } of regulatorsIn(line)) {
      const near = line.slice(Math.max(0, index - 90), index);
      if (PRODUCT_SUBJECT.test(sentenceAt(index)) && /\bnot\b/i.test(sentenceAt(index))) continue;
      // "Varnholt Holdings Ltd (trading as Varnholt) is registered with the FCA" names the firm customers deal with, so its status
      // wins over a sister company's line earlier on the page.
      const trading = /\btrading\s+as\b/i.test(near);
      const had = out.regulation.findIndex((x) => x.regulator === r);
      if (!REGULATORS.includes(r) || (had >= 0 && !(trading && !tradingRows.has(r)))) continue;
      if (had >= 0) out.regulation.splice(had, 1);
      if (trading) tradingRows.add(r);
      const status: RegRow['status'] = /\bnot\s+(?:authorised|authorized|regulated)\b/i.test(near)
        ? 'none'
        : /\bregistered\b/i.test(near) && !/\bauthori[sz]ed\b/i.test(near)
          ? 'registered'
          : /\b(?:authori[sz]ed|regulated|licensed)\b/i.test(near)
            ? 'authorised'
            : 'none';
      if (/\b(?:authori[sz]ed|regulated|registered|licensed)\b/i.test(near))
        out.regulation.push({ regulator: r, status, note: '' });
    }
    for (const s of SCHEMES) {
      if (!anyWord(PROTECTION_NAMES[s] ?? [s]).test(line) || out.protection.some((x) => x.scheme === s)) continue;
      const at = anyWord(PROTECTION_NAMES[s] ?? [s]).exec(line)!.index;
      if (PRODUCT_SUBJECT.test(sentenceAt(at)) && /\bnot\b/i.test(sentenceAt(at))) continue;
      const covers = !new RegExp(
        String.raw`\b(?:not|isn't|is not|aren't|are not|no)\b[^.]{0,40}\b(?:protected|covered|insured)\b` +
          String.raw`|\bnot\s+(?:FSCS|FDIC|SIPC)\b|\b(?:FSCS|FDIC|SIPC|protection` +
          String.raw`|cover)\b[^.]{0,40}\b(?:does\s+not|doesn['’]t|do\s+not|don['’]t)\s+apply\b|\b(?:FSCS|FDIC` +
          String.raw`|SIPC|NCUA|CDIC)\s+(?:does\s+not|doesn['’]t|will\s+not|won['’]t)\s+(?:cover|protect` +
          String.raw`|insure)\b|\b(?:FSCS|FDIC|SIPC|NCUA|CDIC)(?:\s+(?:protection|cover` +
          String.raw`|insurance))?\s*:\s*(?:no|none|not\s+(?:covered|protected|insured)|n\/a)\b`,
        'i',
      ).test(line);
      out.protection.push({ scheme: s, covers, note: '' });
    }
    // Where it is and is not available, only when the page says so in as many words. Each sentence is read on its
    // own, and a "but not" part of it apart from the rest: "available in the UK and EEA but not in the US".
    // "Only for UK residents" and "not available outside the US and Canada" name where it is available, and say
    // it is not available anywhere else.
    // guessed: worked out from the places the page names, such as "everywhere else" from "only in the UK".
    // A page that says a place is not served means it, whatever a looser line seems to say: "UK and US companies"
    // or "customers living in the US" in passing gives way to "we cannot accept customers living in the US".
    // A product kept from a place ("Staking is not available in the US") does not overrule the brand being there.
    const addMarket = (name: string, yes: boolean, guessed = false, firm = true) => {
      // "Ships to all 50 states" includes Alaska and Hawaii, which a page may leave out.
      const words =
        !yes && /^(?:Alaska|Hawaii)$/.test(name) && !out.markets.some((m) => /^(?:Alaska|Hawaii)$/.test(m.name))
          ? 'all 50 states, all 50 US states, all fifty states, every US state, every state'
          : '';
      const had = out.markets.find((m) => m.name === name);
      if (!had) {
        out.markets.push({ name, words, yes, ...(guessed ? { guessed: true } : {}), note: '' });
        if (!firm) softPlaces.add(name);
      } else if (softPlaces.has(name) && firm && !guessed) {
        // "Staking is not available to US customers" gives way to "we serve customers in the US".
        had.yes = yes;
        softPlaces.delete(name);
      } else if (had.yes && !yes && !guessed && firm) {
        had.yes = false;
        if (!had.words) had.words = words;
        delete had.guessed;
      }
    };
    // "We cannot accept customers living in:" and a list of places below it, one to a line.
    const item = /^\s*(?:[-*\u2022]|\d+[.)])\s+/.test(line);
    if (item && placeLead) {
      const here = placeRuns(marketText(line)).flatMap((r) => r.places);
      for (const c of here) addMarket(c, placeLead.yes);
      if (here.length && placeLead.only) addMarket(EVERYWHERE_ELSE, false, true);
    } else {
      placeLead =
        /:\s*$/.test(line) && AVAIL.test(line) && !placeSpans(marketText(line)).length
          ? { yes: !DENIED.test(line), only: ONLY.test(line) && !DENIED.test(line) }
          : undefined;
    }
    for (const said of item && placeLead ? [] : line.split(/(?<=[.!?])\s+/)) {
      const sentence = marketText(said);
      // Under a "Where" heading, "England and Wales. Not Scotland or Northern Ireland." names where the brand is.
      const avail = AVAIL.exec(sentence) ?? (WHERE_HEADING.test(section) ? /^/.exec(sentence) : null);
      if (!avail) continue;
      // "Staking is only available to UK customers" limits staking, not the brand.
      const only = ONLY_PLACE.exec(sentence);
      if (only && !SERVICE_SUBJECT.test(only[1]!) && !isBrand(only[1]!)) continue;
      const kept = PRODUCT_NOT_IN.exec(sentence);
      const firm = !(kept && !SERVICE_SUBJECT.test(kept[1]!) && !isBrand(kept[1]!));
      // "Living in the UK, excluding the Channel Islands": the places left out are read apart from the rest.
      const { left, rest } = exclusions(sentence);
      // "You can send from the UK and Ireland to India and Poland": the places sent to are not where customers live.
      // "Except countries under US sanctions" names no place it is or is not in.
      // "Ontario (Canada)" names the province, not the whole country.
      const fromOnly = rest
        .replace(/\s*\((?:Canada|the\s+US|USA|US|United\s+States|Australia|the\s+UK|UK)\)/g, '')
        .replace(/\b(?:US|UK|EU|UN|OFAC)\s+sanctions\b/g, 'sanctions')
        .replace(/(\bsend\s+(?:money\s+)?from\b.*?)\s+to\s+[^.;]*/i, '$1');
      for (const part of fromOnly.split(CONTRAST).flatMap((x) => x.split(DENIAL_START))) {
        const no = DENIED.test(part);
        const outside = OUTSIDE.exec(part);
        // "Any non-UK payroll" names no place the firm is or is not in.
        const here = COUNTRIES.filter((c) => countryRe(c).test(part.replace(/\bnon-[A-Z][\w.]*/g, ' ')));
        if (!here.length) continue;
        if (outside && no) {
          // Places named after "outside" are served; anything before it is read as usual.
          for (const c of here) addMarket(c, countryRe(c).test(part.slice(outside.index)), false, firm);
          addMarket(EVERYWHERE_ELSE, false, true);
        } else if (!no && ONLY.test(part)) {
          for (const c of here) addMarket(c, true);
          addMarket(EVERYWHERE_ELSE, false, true);
          // "Only in Great Britain" leaves Northern Ireland out, though both are in the UK.
          if (/\bGreat\s+Britain\b/i.test(part) && !/\b(?:UK|United\s+Kingdom|Northern\s+Ireland)\b/.test(part))
            addMarket('Northern Ireland', false, true);
        } else if (!outside) for (const c of here) addMarket(c, !no, false, firm);
      }
      for (const x of left) for (const c of x.places) addMarket(c, x.yes, false, firm);
    }
    // "- No cryptocurrency trading" under "What we don't offer": a bullet that names something the brand does not do.
    const noBullet = /^\s*(?:#+\s*)?[-*•]\s*(?:no|not)\s+([A-Za-z][\w '’-]{1,60}?)\s*(?:\([^)]*\))?\s*[.;]?\s*$/i.exec(
      line,
    );
    if (
      noBullet &&
      /\b(?:don['’]?t|do\s+not|not)\s+(?:offer|provide|do|sell|support|include)|\bnot\s+offered\b/i.test(section)
    ) {
      // "No joint accounts or children's pots" is two things.
      for (const piece of noBullet[1]!.split(/\s*,\s*(?:or\s+|and\s+)?|\s+(?:or|and|nor)\s+/)) {
        const item = piece.trim().replace(/^(?:no|any)\s+/i, '');
        if (
          item.length < 3 ||
          item.split(/\s+/).length > 4 ||
          NOT_A_PRODUCT.test(item) ||
          COUNTRIES.some((c) => countryRe(c).test(item))
        )
          continue;
        if (!out.products.some((p) => bareName(p.name) === bareName(item)))
          out.products.push({ name: item, words: alsoCalled(item), yes: false, note: '' });
      }
    }
    // "Overdrafts, invoice finance, merchant cash advances or credit cards." as a sentence under "What we don't offer".
    const listLine =
      /^\s*([A-Z][\w '’-]{2,40}(?:,\s*[\w '’-]{3,40}){1,8},?\s+(?:or|and)\s+[\w '’-]{3,40})\.\s*(?:(?:Just|Only)\s+[^.]{3,40}\.)?\s*$/.exec(
        line,
      );
    if (listLine && /\b(?:don['’]?t|do\s+not)\s+(?:offer|provide|do|sell|support)|\bnot\s+offered\b/i.test(section)) {
      for (const piece of listLine[1]!.split(/\s*,\s*(?:or\s+|and\s+)?|\s+(?:or|and)\s+/)) {
        const raw = piece.trim();
        const item = /^[A-Z][a-z]/.test(raw) ? raw.charAt(0).toLowerCase() + raw.slice(1) : raw;
        if (
          item.length < 3 ||
          item.split(/\s+/).length > 4 ||
          NOT_A_PRODUCT.test(item.replace(/\bcredit\s+cards?\b/i, 'cards'))
        )
          continue;
        if (!out.products.some((p) => bareName(p.name) === bareName(item)))
          out.products.push({ name: item, words: alsoCalled(item), yes: false, note: '' });
      }
    }
    // "Checking your rate uses a soft credit pull; if you accept we run a hard credit pull": the brand does credit checks,
    // so an answer that says there is no credit check at all is wrong.
    const pull = /\b(?:(soft|hard)\s+)?credit\s+(?:pull|check|search|inquiry|enquiry)s?\b/i.exec(line);
    if (
      pull &&
      !/\b(?:no|never|without|don['’]?t|do\s+not|doesn['’]?t|does\s+not|won['’]?t|will\s+not)\b[^.;]{0,25}credit\s+(?:pull|check|search|inquiry|enquiry)/i.test(
        line,
      ) &&
      !out.products.some((p) => p.name === 'a credit check')
    ) {
      out.products.push({
        name: 'a credit check',
        words: 'credit check, credit checks, credit pull, credit search, credit inquiry, credit enquiry',
        yes: true,
        note: line
          .split(/(?<=[.!?])\s+/)
          .filter((x) => /credit\s+(?:pull|check|search|inquiry|enquiry)/i.test(x))
          .join(' '),
      });
    }
    // "Not to be confused with Swiftloop Pay, a different company that sells card terminals to shops": what the lookalike
    // does is not something the brand does, and an answer that says the brand does it has mixed the two up.
    for (const m of line.matchAll(LOOKALIKE)) {
      const other = m[1]!.trim();
      const thing = m[3]!.trim().replace(/^(?:a|an|the)\s+/i, '');
      (out.rivals ??= []).includes(other) || out.rivals.push(other);
      if (
        thing.split(/\s+/).length > 5 ||
        NOT_A_PRODUCT.test(thing) ||
        out.products.some((p) => bareName(p.name) === bareName(thing))
      )
        continue;
      out.products.push({
        name: thing,
        words: alsoCalled(thing),
        yes: false,
        note: `${other}, a different company, ${m[2]!.toLowerCase()} ${thing}. It has no connection to this brand.`,
      });
    }
    // "We do not offer an on-premise version", "we don't pay interest on balances", "there is no mobile app".
    for (const item of denied(line)) {
      if (
        /\bfree(?:[\s-]+[\w-]+)?\s+(?:plan|tier|version)$/i.test(item) &&
        out.products.some((p) => p.name === 'a free plan' && !p.yes)
      )
        continue;
      if (!out.products.some((p) => bareName(p.name) === bareName(item)))
        out.products.push({ name: item, words: alsoCalled(item), yes: false, note: '' });
    }
    // "Starter costs $9 a month. Up to 3 users." and "Pro costs $29 a month for up to 10 users": a plan's limit, said
    // on the line that prices it.
    if (!(upTo && heading && productHeading(heading))) {
      const inline = /\bup\s+to\s+(\d[\d,]*)\s+(users|seats|members|people|editors|agents)\b/i.exec(line);
      const plan = inline
        ? [...plans].find((p) => new RegExp(`(?<![\\w-])${p}(?![\\w-])`).test(line.slice(0, inline.index)))
        : undefined;
      if (inline && plan) {
        const noun = singular(inline[2]!.toLowerCase()).replace(/^people$/, 'person');
        addFigure(`${plan} ${noun} limit`, `${inline[1]} ${inline[2]!.toLowerCase()}`, '', '', plan);
      }
    }
    // "Ledgerloom integrates with Stripe and QuickBooks": each tool it connects to is something it offers.
    const joins = new RegExp(
      String.raw`\b(?:integrates?|connects?|syncs?` +
        String.raw`|works)\s+with\s+((?:[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?)(?:\s*,\s*(?:and\s+)?[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?` +
        String.raw`|\s+(?:and|or)\s+[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?)*)`,
      '',
    ).exec(line);
    if (joins && !/\b(?:not|never|no)\b/i.test(line.slice(0, joins.index))) {
      for (const tool of joins[1]!
        .split(/\s*,\s*(?:and\s+)?|\s+(?:and|or)\s+/)
        .map((t) => t.trim().replace(/\.+$/, ''))
        .filter(Boolean)) {
        if (isBrand(tool) || words(tool) > 2) continue;
        const name = `${tool} integration`;
        if (!out.products.some((p) => bareName(p.name) === bareName(name)))
          out.products.push({
            name,
            words: `integrates with ${tool}, connects to ${tool}, ${tool} integration`,
            yes: true,
            note: '',
          });
      }
    }
    // "SOC 2 Type II certified", "ISO 27001 certified": a certification the brand holds.
    const cert = new RegExp(
      String.raw`\b(SOC\s?2(?:\s+Type\s+(?:II|I|2|1))?|ISO\s?27001|ISO\s?27701|PCI\s?DSS(?:\s+Level\s+1)?` +
        String.raw`|HIPAA|Cyber\s+Essentials(?:\s+Plus)?)\b[^.;]{0,30}?\b(?:certified|certification` +
        String.raw`|compl[i]ant|accredited|audited|report)\b`,
      'i',
    ).exec(line);
    if (cert && !/\b(?:not|never|no|working\s+towards|in\s+progress|pending)\b/i.test(line)) {
      const name = cert[1]!.replace(/\s+/g, ' ');
      if (!out.products.some((p) => bareName(p.name) === bareName(name)))
        out.products.push({ name, words: '', yes: true, note: line.replace(/^\w/, (c) => c.toUpperCase()) });
    }
    const site =
      /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|co\.uk|io|ai|app|co|net|org|uk|eu))\b/i.exec(
        line,
      );
    if (site && !out.domain && !/@/.test(line)) out.domain = site[1]!.toLowerCase();
    if (isHeading(line)) {
      heading = tidy(line);
      headingRaw = tidy(rawLines[li] ?? line);
      if (!/^\s*[-*\u2022]\s/.test(line)) section = heading;
    } else if (!amounts.length) heading = '';
  }

  // "England, Wales and Scotland" but not Northern Ireland: an answer that says "the whole UK" is wrong.
  const ni = out.markets.find((m) => m.name === 'Northern Ireland' && !m.yes);
  if (ni && !ni.words && out.markets.some((m) => /^(?:England|Scotland|Wales)$/.test(m.name) && m.yes))
    ni.words =
      'the whole UK, the whole of the UK, all of the UK, anywhere in the UK, everywhere in the UK, across the UK, UK-wide, nationwide, all four nations';
  // Some EU countries but not others: "open across the whole EU" is wrong, said once for the first place left out.
  const EU_PLACES = /^(?:Ireland|France|Germany|Spain|Italy|the Netherlands|Poland)$/;
  const euNo = out.markets.find((m) => EU_PLACES.test(m.name) && !m.yes);
  if (euNo && !euNo.words && !out.markets.some((m) => /^the (?:EU|EEA)$/.test(m.name) && m.yes))
    euNo.words =
      'the whole EU, the whole of the EU, all of the EU, anywhere in the EU, across the EU, every ' +
      'EU country, all EU countries, EU-wide, the whole of Europe, all of Europe, anywhere in ' +
      'Europe, across Europe';
  const name = brandName(text, out.domain);
  if (name) out.name = name;
  // "Ledgerloom is invoicing software for freelancers and small agencies." says what the brand is, in its words.
  if (name) {
    const said = new RegExp(
      `(?:^|[.!?]\\s+|\\n)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+is\\s+((?:a|an|the)?\\s*[a-z][^.!?\\n]{8,100}?)[.!?\\n]`,
    ).exec(`\n${text}`);
    // Only a phrase that names a kind of thing: "Fernwick is cloud only and hosted on AWS" says how, not what.
    const kindPhrase =
      said &&
      (/^(?:a|an|the)\s/i.test(said[1]!) ||
        new RegExp(
          String.raw`\b(?:software|app|apps|application|platform|tool|tools|service|services|bank|exchange` +
            String.raw`|marketplace|provider|lender|broker|insurer|company|business|firm|network|wallet|card` +
            String.raw`|account|system|suite|api|crm|engine|studio|agency|retailer|store|shop|brand)\b`,
          'i',
        ).test(said[1]!.split(/\s+(?:for|that|which|with|who)\b/i)[0]!));
    if (
      said &&
      kindPhrase &&
      !/\b(?:not|regulated|authori[sz]ed|registered|licensed|licenced|covered|protected|available|free|certified|compliant|SOC|ISO)\b/i.test(
        said[1]!,
      )
    )
      out.about = said[1]!.trim();
  }
  // "No payroll (coming soon)", "no ISA, on our roadmap": the hedge is not part of the product's name, and left in it
  // would stop an answer that says "offers payroll" from matching.
  for (const p of out.products) {
    const clean = p.name.replace(HEDGE_TAIL, '').trim();
    if (clean && clean !== p.name) p.name = clean;
  }

  const kind = guessCategory(text, out.regulation.length > 0 || out.protection.length > 0);
  // "Quendle Pay is not a bank" on a payments, crypto or investment page: the checks already know such a firm is not
  // a bank, so the row would only be a product nobody offers.
  if (kind && ['payments', 'crypto-exchange', 'wealth'].includes(kind))
    out.products = out.products.filter((p) => !(/^(?:an?\s+)?bank$/i.test(p.name.trim()) && !p.yes));
  // A page that warns customers they can lose money, or a crypto or investment firm, puts customers' money at risk.
  const warning = RISK_WARNING.exec(text);
  // "Metals fee: 0.99% ... Capital at risk." warns about one product, not the whole firm: that product is marked
  // as one where customers can lose money. A crypto or investment firm is still risky as a whole.
  const line = warning ? text.slice(text.lastIndexOf('\n', warning.index) + 1, warning.index) : '';
  const product = warning
    ? /^\s*([A-Z][A-Za-z&' -]{2,40}?)(?:\s+(?:fees?|services?|costs?|trading|accounts?|rates?))?\s*:/.exec(line)?.[1]
    : undefined;
  const one =
    product && !/^(?:risk|important|warning|note|notes|disclaimer|key\s+facts)$/i.test(product) ? product : '';
  if (one && !out.products.some((p) => p.name.toLowerCase() === one.toLowerCase()))
    out.products.push({ name: one, words: one.toLowerCase(), yes: true, risky: true, note: '' });
  if (warning && !one) out.riskWarned = true;
  if ((warning && !one) || kind === 'crypto-exchange' || kind === 'wealth') out.risky = true;
  if (warning) {
    const said =
      text
        .slice(0, warning.index)
        .split(/(?<=[.!?])\s+|\n/)
        .pop()! + text.slice(warning.index).split(/(?<=[.!?])\s|\n/)[0]!;
    if (said.trim() && words(said) <= 40) out.riskNote = said.trim();
  }
  if (kind) out.category = kind;
  return out;
}

/**
 * Adds what was found to the form, keeping everything already typed and skipping anything already there.
 * guessedCategory is the kind of firm set from the text, so the page can say "Guessed: Payments app, please
 * confirm". It is empty when nothing was guessed or the person had already chosen a kind. A guessed risky kind of
 * firm, or a risk warning on the page, ticks "Customers can lose money" the same as clicking that card does; the
 * person can untick it.
 */
export function mergeFacts(
  form: FactForm,
  x: Extracted,
): { form: FactForm; added: number; guessedCategory?: Category } {
  const blank = <T extends object>(rows: T[], key: keyof T) => rows.filter((r) => String(r[key] ?? '').trim());
  const has = (rows: { [k: string]: unknown }[], key: string, v: string) =>
    rows.some(
      (r) =>
        String(r[key] ?? '')
          .trim()
          .toLowerCase() === v.toLowerCase(),
    );
  const figures = blank(form.figures, 'label');
  const products = blank(form.products, 'name');
  const markets = blank(form.markets, 'name');
  const regulation = blank(form.regulation, 'regulator');
  const protection = blank(form.protection, 'scheme');
  let added = 0;
  const take = <T>(into: T[], rows: T[], key: string) => {
    for (const r of rows)
      if (!has(into as { [k: string]: unknown }[], key, String((r as { [k: string]: unknown })[key]))) {
        into.push(r);
        added++;
      }
  };
  take(figures, x.figures, 'label');
  take(products, x.products, 'name');
  take(markets, x.markets, 'name');
  take(regulation, x.regulation, 'regulator');
  take(protection, x.protection, 'scheme');
  const next: FactForm = {
    ...form,
    // The brand's name is filled only when the person has not typed one.
    name: form.name.trim() || x.name || form.name,
    domain: form.domain.trim() || x.domain || '',
    about: form.about?.trim() || x.about || '',
    rivals: x.rivals?.length
      ? [
          ...new Set([
            ...form.rivals
              .split(',')
              .map((r) => r.trim())
              .filter(Boolean),
            ...x.rivals,
          ]),
        ].join(', ')
      : form.rivals,
    figures: figures.length ? figures : form.figures,
    products: products.length ? products : form.products,
    markets,
    regulation,
    protection,
  };
  // The kind of company is only guessed when the person has not changed it from the first choice.
  const guessed = x.category && form.category === 'software' && x.category !== 'software' ? x.category : undefined;
  if (guessed) next.category = guessed;
  // A risky kind of firm, or a page that warns customers they can lose money, ticks "Customers can lose money", the
  // same as choosing the crypto or investment card does.
  // A kind the person chose that is not risky, such as a bank, is kept unless the page itself warns about the firm.
  const chosenSafe = !guessed && form.category !== 'software' && !RISKY_CATEGORIES.includes(form.category);
  if ((x.risky && (!chosenSafe || x.riskWarned)) || (guessed && RISKY_CATEGORIES.includes(guessed))) {
    next.risky = true;
    if (!next.riskNote.trim() && x.riskNote) next.riskNote = x.riskNote;
  }
  return guessed ? { form: next, added, guessedCategory: guessed } : { form: next, added };
}

/**
 * Sentences on the page that state something concrete (a number, where data is held, what it works with) but gave
 * no row, so the person can add them by hand: "Customer data is hosted in the US".
 */
export function unusedLines(text: string, x: Extracted, max = 3): string[] {
  const nums = (t: string) => (t.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]+$/, ''));
  const usedNums = new Set(x.figures.flatMap((f) => nums(`${f.value} ${f.label} ${f.was}`)));
  // An FAQ answer read as a yes or a no ("No. Fernwick is cloud only ...") has been used, all of it: its sentence is
  // a product's whole note.
  const bare = (t: string) =>
    t
      .toLowerCase()
      .replace(/[.!?]+$/, '')
      .trim();
  const notes = new Set([...x.products, ...x.markets].map((p) => bare(p.note)));
  const names = [
    ...x.products.map((p) => p.name.replace(/\s+integration$/, '')),
    ...x.markets.map((m) => m.name),
    ...x.regulation.map((r) => r.regulator),
    ...x.protection.map((p) => p.scheme),
  ]
    .map((n) => n.toLowerCase().replace(/^(?:a|an|the)\s+/, ''))
    .filter((n) => n.length > 2);
  const concrete =
    /\d|\b(?:hosted|stored|data\s+(?:is|are|lives|stays)|certified|integrates?|available\s+in|supports?|only\s+(?:on|in|for)|billed|billing|cancel(?:led|lation)?|refunds?)\b/i;
  const out: string[] = [];
  for (const raw of plainText(text).split(/(?<=[.!?])\s+|\n+/)) {
    const s = raw.trim();
    if (s.length < 12 || s.length > 200 || !concrete.test(s) || /^(?:©|\(c\)|copyright)/i.test(s)) continue;
    if (notes.has(bare(s))) continue;
    // A year says when, not what: "until March 2026" is used once its price is.
    const all = nums(s);
    const ns = all.some((n) => !/^(?:19|20)\d\d$/.test(n)) ? all.filter((n) => !/^(?:19|20)\d\d$/.test(n)) : all;
    const usedNum = ns.length > 0 && ns.every((n) => usedNums.has(n));
    // "Not available in the United States" names a place row in other words ("the US"), so the place itself is matched.
    const rowPlaces = new Set(x.markets.flatMap((m) => placesIn(m.name)));
    const usedName = names.some((n) => s.toLowerCase().includes(n)) || placesIn(s).some((i) => rowPlaces.has(i));
    if (usedNum || usedName) continue;
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}
