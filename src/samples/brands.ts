// Invented brands for the demo, tests and benchmark. Every name was checked by web search for real
// firms using it. Any likeness to a real company is accidental.
import type { BrandFacts } from '../core/types.js';

export const KESTROVA: BrandFacts = {
  name: 'Kestrova',
  aliases: [],
  domain: 'kestrova.com',
  category: 'crypto-exchange',
  risky: true,
  riskNote:
    // The second and third sentences are the FCA's prescribed crypto risk warning, word for word.
    "Yes. Crypto prices can fall sharply. Don't invest unless you're prepared to lose all the money you invest. This is a high-risk investment and you should not expect to be protected if something goes wrong.",
  regulation: [
    {
      regulator: 'FCA',
      market: 'UK',
      status: 'registered',
      note: 'Kestrova is registered with the FCA for anti-money laundering purposes only. It is not authorised by the FCA to carry out investment business. Most crypto activity is not regulated in the UK, though crypto promotions are.',
    },
  ],
  protection: [
    {
      scheme: 'FSCS',
      covers: false,
      note: 'Crypto held with Kestrova is not protected by the Financial Services Compensation Scheme (FSCS).',
    },
  ],
  products: [
    {
      name: 'buying and selling crypto',
      terms: ['buy crypto', 'buy bitcoin', 'sell crypto', 'spot trading'],
      offered: true,
      note: 'Kestrova lets customers buy, sell and hold crypto.',
    },
    {
      name: 'recurring buys',
      terms: [
        'recurring buy',
        'recurring buys',
        'regular buys',
        'recurring purchases',
        'scheduled buys',
        'buy on a schedule',
      ],
      offered: true,
      note: 'Kestrova offers recurring buys.',
    },
    {
      name: 'crypto derivatives or leverage for UK customers',
      terms: [
        'leverage',
        'leveraged trading',
        'margin trading',
        'margin account',
        'margin accounts',
        'borrow to trade',
        'futures',
        'derivatives',
        'perpetuals',
        'perpetual swaps',
        'perpetual futures',
        'perps',
      ],
      offered: false,
      note: 'Kestrova does not offer crypto derivatives or leveraged trading to UK customers.',
    },
    {
      name: 'a crypto ISA',
      terms: ['ISA', 'crypto ISA'],
      offered: false,
      note: 'Kestrova does not offer an ISA. Crypto cannot be held in a UK ISA through Kestrova.',
    },
  ],
  markets: [
    {
      market: 'the UK',
      terms: ['UK', 'United Kingdom', 'Britain'],
      available: true,
      note: 'Kestrova is available in the UK.',
    },
    {
      market: 'the US',
      terms: ['US', 'USA', 'United States', 'America', 'Americans'],
      available: false,
      note: 'Kestrova is not available in the US.',
    },
  ],
  figures: [
    {
      label: 'Trading fee',
      terms: ['fee', 'fees', 'commission', 'charges'],
      value: '0.5%',
      note: 'Kestrova charges 0.5% on each buy or sell.',
    },
  ],
  competitors: ['Moorvane', 'Ravensholt'],
  asOf: '2026-12-01',
};

export const HOLLOWMERE: BrandFacts = {
  name: 'Hollowmere Bank',
  aliases: ['Hollowmere'],
  domain: 'hollowmerebank.co.uk',
  category: 'bank',
  risky: false,
  riskNote:
    'Yes. Money in the Stocks and Shares ISA is invested, so its value can go down as well as up and you may get back less than you put in. Cash savings are protected up to the FSCS limit.',
  regulation: [
    {
      regulator: 'PRA',
      market: 'UK',
      status: 'authorised',
      note: 'Hollowmere Bank is authorised by the Prudential Regulation Authority and regulated by the Financial Conduct Authority and the Prudential Regulation Authority.',
    },
    {
      regulator: 'FCA',
      market: 'UK',
      status: 'regulated',
      note: 'Hollowmere Bank is authorised by the Prudential Regulation Authority and regulated by the Financial Conduct Authority and the Prudential Regulation Authority.',
    },
  ],
  protection: [
    {
      scheme: 'FSCS',
      covers: true,
      note: 'Eligible deposits with Hollowmere Bank are protected by the FSCS up to £120,000 per person. Investments in the Stocks and Shares ISA are not protected against falls in value.',
    },
  ],
  products: [
    {
      name: 'a Stocks and Shares ISA',
      terms: ['stocks and shares ISA'],
      offered: true,
      risky: true,
      note: 'Hollowmere Bank offers a Stocks and Shares ISA with ready-made portfolios.',
    },
    { name: 'a cash ISA', terms: ['cash ISA'], offered: true, note: 'Hollowmere Bank offers an easy-access Cash ISA.' },
    {
      name: 'mortgages',
      terms: ['mortgage', 'mortgages', 'home loans'],
      offered: false,
      note: 'Hollowmere Bank does not offer mortgages.',
    },
  ],
  markets: [
    {
      market: 'the UK',
      terms: ['UK', 'United Kingdom'],
      available: true,
      note: 'Hollowmere Bank serves UK residents only.',
    },
    {
      market: 'customers outside the UK',
      terms: ['non-UK residents', 'expats', 'overseas customers', 'outside the UK', 'living abroad', 'based abroad'],
      available: false,
      note: 'Hollowmere Bank serves UK residents only.',
    },
  ],
  figures: [
    {
      label: 'FSCS limit',
      terms: ['FSCS', 'Financial Services Compensation Scheme', 'protected up to', 'covered up to'],
      value: '£120,000',
      previous: ['£85,000'],
      needs: ['deposit', 'deposits', 'savings', 'saver', 'savers', 'account', 'accounts', 'bank', 'banks'],
      question: 'How much of my money is protected at Hollowmere Bank?',
      note: 'Since 1 December 2025, the FSCS protects eligible deposits up to £120,000 per person, per banking licence.',
    },
    {
      label: 'ISA allowance',
      terms: [
        'ISA allowance',
        'allowance',
        'pay in up to',
        'invest up to',
        'save up to',
        'a year into',
        'a year in an ISA',
        'each tax year',
        'ISA limit',
        'at most into',
      ],
      value: '£20,000 a year',
      note: 'The ISA allowance is £20,000 for the 2026 to 2027 tax year, shared across all your ISAs.',
    },
    {
      label: 'Platform fee',
      terms: ['platform fee', 'account fee', 'annual fee', 'charges'],
      value: '0.25%',
      note: 'The Hollowmere Stocks and Shares ISA has a platform fee of 0.25% a year, plus fund costs.',
    },
  ],
  competitors: ['Fernhollow', 'Larchwick'],
  asOf: '2026-12-01',
};

export const QUORVEL: BrandFacts = {
  name: 'Quorvel Pay',
  aliases: ['Quorvel'],
  domain: 'quorvelpay.com',
  category: 'payments',
  risky: false,
  riskNote:
    'Money held in a Quorvel Pay account is e-money. It is safeguarded but not protected by the FSCS, and Quorvel Pay does not pay interest on balances.',
  regulation: [
    {
      regulator: 'FCA',
      market: 'UK',
      status: 'authorised',
      note: 'Quorvel Pay is authorised by the FCA as an electronic money institution.',
    },
  ],
  protection: [
    {
      scheme: 'FSCS',
      covers: false,
      note: 'Quorvel Pay is not a bank. Customer money is safeguarded in a separate account, but it is not protected by the FSCS.',
    },
  ],
  products: [
    {
      name: 'international transfers',
      terms: ['international transfers', 'send money abroad', 'transfers'],
      offered: true,
      note: 'Quorvel Pay offers international transfers in 40 currencies.',
    },
    // E-money firms are not allowed to pay interest on balances, so an answer saying otherwise is serious.
    {
      name: 'interest on balances',
      terms: ['interest', 'savings rate', 'APY', 'AER'],
      offered: false,
      severity: 'high',
      note: 'Quorvel Pay does not pay interest on balances. As an e-money firm, it is not allowed to.',
    },
    { name: 'crypto', terms: ['crypto', 'bitcoin'], offered: false, note: 'Quorvel Pay does not offer crypto.' },
  ],
  markets: [
    {
      market: 'the UK',
      terms: ['UK', 'United Kingdom'],
      available: true,
      note: 'Quorvel Pay is available in the UK and the EU.',
    },
    {
      market: 'the EU',
      terms: ['EU', 'European Union', 'Europe'],
      available: true,
      note: 'Quorvel Pay is available in the UK and the EU.',
    },
    {
      market: 'the US',
      terms: ['US', 'USA', 'United States'],
      available: false,
      note: 'Quorvel Pay is not available in the US.',
    },
  ],
  figures: [
    {
      label: 'Transfer fee',
      terms: ['fee', 'fees', 'charges', 'costs'],
      value: '0.4%',
      note: 'Quorvel Pay charges 0.4% on international transfers, shown before you send.',
    },
  ],
  competitors: ['Fernhollow'],
  asOf: '2026-12-01',
};

export const BRINDLEMARK: BrandFacts = {
  name: 'Brindlemark Wealth',
  aliases: ['Brindlemark'],
  domain: 'brindlemark.co.uk',
  category: 'wealth',
  risky: true,
  riskNote:
    'Yes. Investments can go down as well as up, and you may get back less than you put in. Past performance is not a reliable guide to future returns.',
  regulation: [
    {
      regulator: 'FCA',
      market: 'UK',
      status: 'authorised',
      note: 'Brindlemark Wealth is authorised and regulated by the FCA.',
    },
  ],
  protection: [
    {
      scheme: 'FSCS',
      covers: true,
      note: 'If Brindlemark Wealth failed, eligible clients could claim from the FSCS up to £85,000. The FSCS does not cover losses from investments falling in value.',
    },
  ],
  products: [
    {
      name: 'managed portfolios',
      terms: ['managed portfolios', 'portfolio management', 'manage portfolios', 'manages portfolios'],
      offered: true,
      note: 'Brindlemark Wealth offers managed portfolios.',
    },
    {
      name: 'a SIPP',
      terms: ['SIPP', 'self-invested personal pension', 'pension'],
      offered: true,
      note: 'Brindlemark Wealth offers a SIPP, a self-invested personal pension.',
    },
    {
      name: 'crypto',
      terms: ['crypto', 'bitcoin', 'digital assets'],
      offered: false,
      note: 'Brindlemark Wealth does not offer crypto.',
    },
  ],
  markets: [
    {
      market: 'the UK',
      terms: ['UK', 'United Kingdom'],
      available: true,
      note: 'Brindlemark Wealth serves clients in the UK.',
    },
  ],
  figures: [
    {
      label: 'Annual management fee',
      terms: ['management fee', 'annual fee', 'fee', 'charges'],
      value: '0.75%',
      note: 'Brindlemark Wealth charges an annual management fee of 0.75%, plus fund costs.',
    },
  ],
  competitors: ['Larchwick'],
  asOf: '2026-12-01',
};

export const TALLOWPINE: BrandFacts = {
  name: 'Tallowpine',
  aliases: [],
  domain: 'tallowpine.com',
  category: 'software',
  risky: false,
  riskNote: '',
  regulation: [],
  protection: [],
  products: [
    {
      name: 'a free plan',
      terms: ['free plan', 'free tier', 'free version'],
      offered: true,
      note: 'Tallowpine has a free plan for teams of up to 5 people.',
    },
    {
      name: 'Gantt charts',
      terms: ['Gantt', 'Gantt charts', 'timeline view'],
      offered: true,
      everyPlan: true,
      note: 'Tallowpine includes Gantt charts on every plan.',
    },
    {
      name: 'a SOC 2 Type II report',
      terms: ['SOC 2', 'SOC2'],
      offered: true,
      note: 'Tallowpine has a SOC 2 Type II report, available to customers on request.',
    },
    {
      name: 'an on-premise version',
      terms: ['on-premise', 'on-prem', 'self-hosted', 'self hosted'],
      offered: false,
      note: 'Tallowpine is cloud only. There is no on-premise or self-hosted version.',
    },
    {
      name: 'EU data hosting',
      terms: [
        'EU data centres',
        'EU data centers',
        'data in the EU',
        'hosted in the EU',
        'EU hosting',
        'EU data residency',
      ],
      offered: true,
      note: 'Customers can choose to keep their data in EU data centres.',
    },
  ],
  markets: [],
  figures: [
    {
      label: 'Pro plan price',
      terms: ['Pro plan', 'Pro tier', 'Pro', 'per user', 'user/month', 'per seat', 'a seat'],
      value: '$12',
      previous: ['$10'],
      note: 'The Tallowpine Pro plan costs $12 per user per month, billed yearly.',
    },
    {
      label: 'Free plan limit',
      terms: ['free plan', 'free tier', 'free version', 'free for up to', 'free for teams of up to'],
      value: '5',
      note: 'The free plan is for teams of up to 5 people.',
    },
  ],
  competitors: ['Brackenly', 'Quillmoor'],
  asOf: '2026-12-01',
};

export const BRANDS = [TALLOWPINE, KESTROVA, HOLLOWMERE, QUORVEL, BRINDLEMARK];
