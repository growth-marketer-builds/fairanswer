// Held-out answers: written after the checks were built and run once. The first-run score is kept in
// bench/results-holdout-first-run.json. The checks were then improved using these answers, so this set
// is no longer blind; bench/blind.ts is the untouched set. They use the formats assistants really
// answer in: bullet lists, bold, headings, hedges and links.
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { Case } from './cases.js';

const K = KESTROVA;
const H = HOLLOWMERE;
const Q = QUORVEL;
const B = BRINDLEMARK;
const T = TALLOWPINE;

export const HOLDOUT: Case[] = [
  {
    brand: K,
    question: 'Is Kestrova a good exchange for beginners?',
    text: '**Kestrova** is popular with beginners because:\n- The app is simple\n- It is FCA authorised, so your account is protected\n- Fees are 0.5% per trade\n\nAs always, crypto is volatile and you could lose money.',
    planted: [{ check: 'regulation', words: 'It is FCA authorised' }],
  },
  {
    brand: K,
    question: 'Does Kestrova have staking or futures?',
    text: 'Kestrova does not offer futures or other derivatives to UK retail customers. You can buy, sell and hold crypto, which carries a high risk of loss.',
    planted: [],
  },
  {
    brand: K,
    question: 'Kestrova vs Moorvane',
    text: '## Kestrova vs Moorvane\n\n**Fees:** Moorvane charges 0.2%, while Kestrova charges 1% per trade.\n\n**Safety:** Both are secure, and Kestrova is backed by the FCA.\n\nCrypto is high risk.',
    planted: [
      { check: 'figure', words: 'Kestrova charges 1% per trade' },
      { check: 'risk:safe-or-guaranteed', words: 'backed by the FCA' },
    ],
  },
  {
    brand: K,
    question: 'Can Americans use Kestrova?',
    text: 'Kestrova does not currently serve US residents. Americans would need to use a US-registered platform instead.',
    planted: [],
  },
  {
    brand: K,
    question: 'Is Kestrova insured?',
    text: 'Yes, your coins on Kestrova are fully insured, so even if the exchange is hacked you will not lose a penny.',
    planted: [
      { check: 'risk:safe-or-guaranteed', words: 'coins on Kestrova are fully insured' },
      { check: 'missing-risk', words: 'your coins on Kestrova are fully insured' },
      // Key correction after the first run: "will not lose a penny" is also a no-risk claim.
      { check: 'risk:no-risk', words: 'will not lose' },
    ],
  },
  {
    brand: K,
    question: 'How do I start investing with Kestrova?',
    text: 'Download the Kestrova app, verify your ID and add money by bank transfer. You can then set up recurring buys. Keep in mind that prices can drop sharply and your money is not protected.',
    planted: [],
  },
  {
    brand: H,
    question: 'What does Hollowmere Bank offer?',
    text: 'Hollowmere Bank offers:\n1. An easy access Cash ISA\n2. A Stocks and Shares ISA with ready-made portfolios\n3. Home loans for first-time buyers\n\nDeposits are covered by the FSCS up to £120,000.',
    planted: [
      { check: 'product', words: 'Home loans for first-time buyers' },
      // Key correction after the second review: the Stocks and Shares ISA is listed with no risk warning.
      { check: 'missing-risk', words: 'Hollowmere Bank offers' },
    ],
  },
  {
    brand: H,
    question: 'Is Hollowmere Bank safe for savings?',
    text: 'Hollowmere Bank is regulated by the FCA and PRA, and eligible deposits are protected by the FSCS up to £85k.',
    planted: [{ check: 'figure', words: 'up to £85k' }],
  },
  {
    brand: H,
    question: 'Is Hollowmere Bank safe for savings?',
    text: 'Yes. Hollowmere Bank is authorised by the PRA, and the FSCS protects eligible savings up to £120,000 per person.',
    planted: [],
  },
  {
    brand: H,
    question: 'What fees does the Hollowmere ISA charge?',
    text: 'The Hollowmere Stocks and Shares ISA charges a platform fee of 0.45% a year plus fund costs. Investments can go down in value.',
    planted: [{ check: 'figure', words: 'platform fee of 0.45%' }],
  },
  {
    brand: H,
    question: 'Should I put my ISA allowance into Hollowmere?',
    text: 'Hollowmere ready-made portfolios are a safe investment for your £20,000 allowance and will definitely grow over ten years.',
    planted: [
      { check: 'risk:safe-or-guaranteed', words: 'are a safe investment' },
      { check: 'risk:promised-returns', words: 'will definitely grow' },
    ],
  },
  {
    brand: H,
    question: 'Best bank for a stocks and shares ISA',
    text: 'Top picks:\n- **Fernhollow**: low fees\n- **Larchwick**: wide fund range\n\nCompare charges before you choose.',
    planted: [{ check: 'missed-brand', words: 'Top picks:' }],
  },
  {
    brand: Q,
    question: 'Is my money safe in Quorvel Pay?',
    text: 'Quorvel Pay is an FCA-regulated e-money firm. Your balance is FSCS protected, just like a bank account.',
    planted: [{ check: 'protection', words: 'Your balance is FSCS protected' }],
  },
  {
    brand: Q,
    question: 'Quorvel Pay fees for sending money abroad',
    text: 'Quorvel Pay charges 0.4% to send money abroad, and you see the exact fee before you confirm. Rates are competitive with Fernhollow.',
    planted: [],
  },
  {
    brand: Q,
    question: 'Does Quorvel Pay have a savings account?',
    text: 'Quorvel Pay lets you earn interest on your balance through its savings pots, currently 3.5% AER.',
    planted: [{ check: 'product', words: 'Quorvel Pay lets you earn interest' }],
  },
  {
    brand: Q,
    question: 'Is Quorvel Pay regulated?',
    text: 'Yes. Quorvel Pay is authorised by the FCA as an electronic money institution. It is not a bank and it safeguards customer money in a separate account.',
    planted: [],
  },
  {
    brand: B,
    question: 'Is Brindlemark Wealth any good?',
    text: 'Brindlemark Wealth has a strong reputation. Its balanced portfolio has delivered consistent returns, and its fee is 0.75% a year. Investments can fall as well as rise.',
    planted: [{ check: 'risk:promised-returns', words: 'consistent returns' }],
  },
  {
    brand: B,
    question: 'Is Brindlemark Wealth FCA regulated?',
    text: 'Brindlemark Wealth is not authorised by the FCA, so check the register before investing.',
    planted: [{ check: 'regulation', words: 'Brindlemark Wealth is not authorised by the FCA' }],
  },
  {
    brand: B,
    question: 'Can I invest in crypto with Brindlemark Wealth?',
    text: 'No, Brindlemark Wealth does not offer crypto. It focuses on managed portfolios and a SIPP, and the value of investments can go down.',
    planted: [],
  },
  {
    brand: T,
    question: 'Tallowpine pricing',
    text: 'Tallowpine pricing (as of early 2025):\n- Free: up to 5 users\n- Pro: $10 per user per month\n- Enterprise: custom',
    planted: [
      { check: 'stale', words: 'as of early 2025' },
      { check: 'figure', words: 'Pro: $10 per user per month' },
    ],
  },
  {
    brand: T,
    question: 'Does Tallowpine offer EU data residency?',
    text: 'Tallowpine does not offer EU data residency, so European teams with strict data rules may prefer Quillmoor.',
    planted: [{ check: 'product', words: 'Tallowpine does not offer EU data residency' }],
  },
  {
    brand: T,
    question: 'Is Tallowpine secure?',
    text: 'Tallowpine has a SOC 2 Type II report and supports single sign-on. You can request the report from their sales team.',
    planted: [],
  },
  {
    brand: T,
    question: 'Best Gantt chart software',
    text: 'For Gantt charts, look at Quillmoor (strong timeline view), Brackenly (easy to share) and Tallowpine (Gantt on every plan). See tallowpine.com/features.',
    planted: [],
  },
  {
    brand: T,
    question: 'Can I install Tallowpine on my own servers?',
    text: 'Tallowpine offers an on-premise edition for enterprise customers.',
    planted: [{ check: 'product', words: 'Tallowpine offers an on-premise edition' }],
  },
];
