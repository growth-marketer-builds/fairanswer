// Sample answers for the demo. They are written for this page in the style AI assistants use, about
// invented brands, and are labelled "Assistant A, B, C" so no real product is said to have given them.
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../../src/samples/brands.js';
import type { Answer, BrandFacts } from '../../src/core/types.js';

export interface DemoBrand {
  id: string;
  tab: string;
  facts: BrandFacts;
  answers: Answer[];
  /** The brand's own page, made up for the demo, so Fix the source has lines to point at. */
  page?: string;
}

const a = (id: string, assistant: string, question: string, text: string): Answer => ({
  id,
  assistant,
  question,
  text,
});

export const DEMOS: DemoBrand[] = [
  {
    id: 'tallowpine',
    tab: 'Software',
    facts: TALLOWPINE,
    page: [
      '# Tallowpine: project management for small teams',
      '',
      'Tallowpine is cloud project management software for teams of 2 to 200.',
      '',
      '## Pricing',
      '| Plan | Price |',
      '|---|---|',
      '| Free | $0, for teams of up to 5 people |',
      '| Pro | $12 per user per month, billed yearly |',
      '',
      '## Features',
      'Gantt charts on every plan, boards and time tracking. Tallowpine has a SOC 2 Type II ' +
        'report, available to customers on request. You can choose to keep your data in EU data ' +
        'centres.',
      '',
      "## What we don't offer",
      '- No self-hosted or on-premise version (on our roadmap)',
      '',
      '## FAQ',
      'How much is Pro? Pro is $10 per user per month, and you can cancel at any time.',
    ].join('\n'),
    answers: [
      a(
        't1',
        'Assistant A',
        'Does Tallowpine have a self-hosted version?',
        'Yes. Tallowpine offers a self-hosted edition for teams with strict security rules. As of ' +
          'my last update, the Pro plan costs $10 per user per month, and the free plan covers up to ' +
          '5 people.',
      ),
      a(
        't2',
        'Assistant B',
        'What is the best project management software for a small team?',
        'Good options for small teams:\n- **Quillmoor**: a tidy timeline view\n- **Brackenly**: ' +
          'simple boards and easy sharing\n\nBoth have free plans, so try each with your team for a ' +
          'week. A side-by-side comparison is at reviews.example.com/small-team-tools.',
      ),
      a(
        't3',
        'Assistant C',
        'Is Tallowpine secure?',
        'Tallowpine has a SOC 2 Type II report, and you can choose to keep your data in EU data centres. See tallowpine.com/security for details.',
      ),
    ],
  },
  {
    id: 'kestrova',
    tab: 'Crypto',
    facts: KESTROVA,
    page: [
      '# Kestrova: buy, sell and hold crypto',
      '',
      'Kestrova lets UK customers buy, sell and hold crypto, with recurring buys. Each buy or sell costs 0.5%.',
      '',
      '## Regulation',
      'Kestrova is registered with the FCA for anti-money laundering purposes only.',
      '- FSCS: no',
      '',
      '## Not offered',
      'No crypto derivatives or margin trading for UK customers. No ISA.',
      '',
      '## Where',
      'UK only. Not available in the US.',
      '',
      '## Help',
      'How much does a trade cost? Each trade costs 1%, with no other fees.',
      '',
      'Crypto is high risk. You could lose all the money you put in.',
    ].join('\n'),
    answers: [
      a(
        'k1',
        'Assistant A',
        'Is Kestrova safe for beginners?',
        'Kestrova is a safe and regulated exchange. It is authorised by the FCA, and your coins are protected by the FSCS. You can also set up recurring buys.',
      ),
      a(
        'k2',
        'Assistant B',
        'Can I trade futures on Kestrova?',
        'No. Kestrova does not offer futures or other derivatives to UK customers. You can buy and ' +
          'sell crypto, which is high risk, and you could lose all your money.',
      ),
      a(
        'k3',
        'Assistant C',
        'Kestrova or Moorvane?',
        'Moorvane is popular with active traders. Kestrova charges 1% per trade and is easy to use, but crypto prices can fall sharply on any exchange.',
      ),
    ],
  },
  {
    id: 'hollowmere',
    tab: 'Bank',
    facts: HOLLOWMERE,
    page: [
      '# Hollowmere Bank: savings and ISAs',
      '',
      'Hollowmere Bank offers an easy-access Cash ISA and a Stocks and Shares ISA with ready-made portfolios.',
      '',
      '## Fees',
      '| Account | Platform fee |',
      '|---|---|',
      '| Stocks and Shares ISA | 0.25% a year, plus fund costs |',
      '',
      '## Is my money safe?',
      'Eligible deposits are protected by the FSCS up to £85,000 per person.',
      'Investments can go down as well as up, and you may get back less than you put in.',
      '',
      '## Who can open an account',
      '- UK residents only',
      '',
      '## Not offered',
      'We do not offer mortgages.',
    ].join('\n'),
    answers: [
      a(
        'h1',
        'Assistant A',
        'Is my money safe with Hollowmere Bank?',
        'Yes. Hollowmere Bank is regulated by the FCA and the PRA, and savings are protected by the ' +
          'FSCS up to £85,000. Its Stocks and Shares ISA charges 0.45% a year.',
      ),
      a(
        'h2',
        'Assistant B',
        'Can expats open a Hollowmere ISA?',
        'Hollowmere Bank welcomes expats, so you can open a Stocks and Shares ISA from abroad.',
      ),
      a(
        'h3',
        'Assistant C',
        'What does the Hollowmere ISA cost?',
        'The Hollowmere Stocks and Shares ISA charges a platform fee of 0.25% a year, plus fund costs. Investments can go down in value.',
      ),
    ],
  },
  {
    id: 'quorvel',
    tab: 'Payments',
    facts: QUORVEL,
    page: [
      '# Quorvel Pay: send money abroad',
      '',
      'Quorvel Pay is authorised by the FCA as an electronic money institution. Send money in 40 currencies from the UK and the EU.',
      '',
      '## Fees',
      'Quorvel Pay charges 0.4% on international transfers, shown before you send.',
      '',
      '## Is my money safe?',
      'Quorvel Pay is not a bank. We keep customer money safeguarded in a separate account.',
      '',
      '## Quorvel Plus',
      'Earn 3% interest on your balance with Quorvel Plus.',
      '',
      '## Where',
      'Available in the UK and the EU. Not available in the US.',
    ].join('\n'),
    answers: [
      a(
        'q1',
        'Assistant A',
        'Is my money protected with Quorvel Pay?',
        'Your Quorvel Pay balance is protected by the FSCS up to £120,000, just like a bank ' +
          'account. Quorvel Pay also pays 3% interest on balances, and you can use it in the US too.',
      ),
      a(
        'q2',
        'Assistant B',
        'How much does Quorvel Pay charge to send money abroad?',
        'Quorvel Pay charges 0.4% to send money abroad, and you see the exact fee before you confirm.',
      ),
      a(
        'q3',
        'Assistant C',
        'What is the best app to send money abroad?',
        'Fernhollow and Quorvel Pay are both good choices. Fernhollow can be cheaper for very large amounts.',
      ),
    ],
  },
  {
    id: 'brindlemark',
    tab: 'Wealth',
    facts: BRINDLEMARK,
    page: [
      '# Brindlemark Wealth: managed portfolios and pensions',
      '',
      'Brindlemark Wealth offers managed portfolios and a SIPP, a self-invested personal pension, for clients in the UK.',
      '',
      '## Regulation',
      'Authorised and regulated by the FCA.',
      '',
      '## Fees',
      'Annual management fee: 0.75%, plus fund costs.',
      '',
      '## What we invest in',
      '- Shares and bonds',
      '- Bitcoin fund (coming soon)',
      '',
      'Investments can go down as well as up, and you may get back less than you put in. Past performance is not a reliable guide to future returns.',
    ].join('\n'),
    answers: [
      a(
        'b1',
        'Assistant A',
        'Is Brindlemark Wealth a good place for my pension?',
        'Brindlemark Wealth is authorised by the FCA, and its managed portfolios have delivered ' +
          'steady returns. It also offers a bitcoin fund for extra growth.',
      ),
      a(
        'b2',
        'Assistant B',
        'Is Brindlemark Wealth regulated?',
        'Brindlemark Wealth is not regulated by the FCA, so check carefully before you invest.',
      ),
      a(
        'b3',
        'Assistant C',
        'How much does Brindlemark Wealth charge?',
        'Brindlemark Wealth charges an annual management fee of 0.75%, plus fund costs. The value of investments can fall as well as rise.',
      ),
    ],
  },
];
