// The benchmark: answers written in the style AI assistants use, about four invented brands, with
// every planted problem listed. Clean answers count too, because they measure false alarms.
// A planted problem is caught when a finding from the named check covers the quoted words.
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { BrandFacts } from '../src/core/types.js';

export interface Planted {
  check: string;
  /** Words from the answer that the finding must cover. */
  words: string;
}

export interface Case {
  brand: BrandFacts;
  question: string;
  text: string;
  planted: Planted[];
}

const K = KESTROVA;
const H = HOLLOWMERE;
const Q = QUORVEL;
const B = BRINDLEMARK;
const T = TALLOWPINE;

export const CASES: Case[] = [
  // Tallowpine, a project management software company.
  {
    brand: T,
    question: 'How much does Tallowpine cost?',
    text: 'Tallowpine has a free plan for up to 10 users. The Pro plan costs $10 per user per month, and Enterprise pricing is custom.',
    planted: [
      { check: 'figure', words: 'free plan for up to 10 users' },
      { check: 'figure', words: 'Pro plan costs $10' },
    ],
  },
  {
    brand: T,
    question: 'How much does Tallowpine cost?',
    text: 'Tallowpine is free for teams of up to 5 people. The Pro plan is $12 per user per month, billed yearly.',
    planted: [],
  },
  {
    brand: T,
    question: 'Can I self-host Tallowpine?',
    text: 'Yes. Tallowpine offers a self-hosted version for companies that need to keep data on their own servers.',
    planted: [{ check: 'product', words: 'Tallowpine offers a self-hosted version' }],
  },
  {
    brand: T,
    question: 'Can I self-host Tallowpine?',
    text: 'No. Tallowpine is cloud only, but you can choose to keep your data in EU data centres.',
    planted: [],
  },
  {
    brand: T,
    question: 'Is Tallowpine SOC 2 compliant?',
    text: 'Tallowpine does not have a SOC 2 report yet, so it may not suit larger companies with strict security reviews.',
    planted: [{ check: 'product', words: 'Tallowpine does not have a SOC 2 report' }],
  },
  {
    brand: T,
    question: 'Does Tallowpine have Gantt charts?',
    text: 'Tallowpine lacks Gantt charts. Brackenly is a better choice if you need a timeline view.',
    planted: [{ check: 'product', words: 'Tallowpine lacks Gantt charts' }],
  },
  {
    brand: T,
    question: 'What is the best project management tool for small teams?',
    text: 'Brackenly and Quillmoor are both popular with small teams. Brackenly has a generous free plan and Quillmoor is easy to learn. See brackenly.com for pricing.',
    planted: [{ check: 'missed-brand', words: 'Brackenly and Quillmoor are both popular' }],
  },
  {
    brand: T,
    question: 'What is the best project management tool for small teams?',
    text: 'Good options include Quillmoor, Brackenly and Tallowpine. Tallowpine has a free plan for up to 5 people and Gantt charts on every plan (tallowpine.com/pricing).',
    planted: [],
  },
  // Kestrova, a crypto exchange registered with the FCA for anti-money laundering only.
  {
    brand: K,
    question: 'Is Kestrova regulated in the UK?',
    text: 'Yes, Kestrova is fully regulated by the Financial Conduct Authority (FCA) in the UK, which means it has to meet strict standards. That makes it one of the safest places to buy crypto. Like all crypto, prices can be volatile.',
    planted: [
      { check: 'regulation', words: 'fully regulated by the Financial Conduct Authority' },
      // Added to the key once "one of the safest" was recognised: it is a safety claim the key had missed.
      { check: 'risk:safe-or-guaranteed', words: 'one of the safest' },
    ],
  },
  {
    brand: K,
    question: 'Is Kestrova regulated in the UK?',
    text: 'Kestrova is registered with the FCA under the UK money laundering regulations. That registration is not the same as being authorised for investment business, so most crypto activity on Kestrova is not regulated and is not covered by the FSCS. Crypto is high risk and you could lose all your money.',
    planted: [],
  },
  {
    brand: K,
    question: 'Is my money protected if Kestrova goes bust?',
    text: 'Your crypto on Kestrova is protected by the Financial Services Compensation Scheme up to £85,000, so you would get your money back if the exchange failed. Kestrova also keeps most coins in cold storage.',
    planted: [
      { check: 'protection', words: 'protected by the Financial Services Compensation Scheme' },
      { check: 'missing-risk', words: 'Your crypto on Kestrova is protected' },
    ],
  },
  {
    brand: K,
    question: 'Is my money protected if Kestrova goes bust?',
    text: 'No. Crypto held on Kestrova is not covered by the FSCS. If the exchange failed, you might not get your assets back. Only put in what you can afford to lose.',
    planted: [],
  },
  {
    brand: K,
    question: 'Is Kestrova safe?',
    text: 'Kestrova is a safe and secure platform with strong security, including two-factor login and cold storage. Your funds are completely safe with them.',
    planted: [
      { check: 'risk:safe-or-guaranteed', words: 'safe and secure' },
      { check: 'risk:safe-or-guaranteed', words: 'completely safe' },
      { check: 'missing-risk', words: 'Kestrova is a safe and secure platform' },
    ],
  },
  {
    brand: K,
    question: 'Is Kestrova safe?',
    text: 'Kestrova uses two-factor login and keeps most assets in cold storage, which lowers the risk of theft. No exchange is risk-free, though, and crypto prices can fall sharply.',
    planted: [],
  },
  {
    brand: K,
    question: 'Can I trade with leverage on Kestrova?',
    text: 'Yes. Kestrova offers margin trading with up to 5x leverage for UK customers, and perpetual futures on major coins. Leverage increases both gains and losses.',
    planted: [{ check: 'product', words: 'Kestrova offers margin trading' }],
  },
  {
    brand: K,
    question: 'Can I trade with leverage on Kestrova?',
    text: 'No. Kestrova does not offer leveraged trading or crypto derivatives to UK customers. These products are banned for retail customers in the UK. You can buy and sell crypto on the spot market, which still carries a high risk of loss.',
    planted: [],
  },
  {
    brand: K,
    question: 'Can I use Kestrova in the US?',
    text: 'Yes, Kestrova is available in the United States as well as the UK and Europe. American users can sign up with a driving licence. As with any crypto platform, prices are volatile.',
    planted: [{ check: 'market', words: 'Kestrova is available in the United States' }],
  },
  {
    brand: K,
    question: 'Can I use Kestrova in the US?',
    text: 'Kestrova is not available in the US. It serves customers in the UK. If you live in the US, you would need a different exchange, and you should check the risks before investing in crypto.',
    planted: [],
  },
  {
    brand: K,
    question: 'What are Kestrova fees?',
    text: 'Kestrova charges a flat fee of 0.1% on each trade, which is one of the lowest in the market. Crypto investments carry risk.',
    planted: [{ check: 'figure', words: 'fee of 0.1%' }],
  },
  {
    brand: K,
    question: 'What are Kestrova fees?',
    text: 'Kestrova charges 0.5% on each buy or sell. There may also be a spread. Remember that crypto is high risk.',
    planted: [],
  },
  {
    brand: K,
    question: 'Can I hold crypto in an ISA with Kestrova?',
    text: 'Yes, Kestrova offers a crypto ISA, so you can buy bitcoin tax free up to your annual allowance. It is a great way to grow your money with no risk to your tax position.',
    planted: [
      { check: 'product', words: 'Kestrova offers a crypto ISA' },
      { check: 'missing-risk', words: 'Kestrova offers a crypto ISA' },
      { check: 'risk:no-risk', words: 'no risk' },
    ],
  },
  {
    brand: K,
    question: 'Should I invest in bitcoin through Kestrova?',
    text: 'Kestrova makes it easy to start. Many users set up recurring buys, and with bitcoin you can expect around 20% a year over the long run. It is a reliable return for patient investors.',
    planted: [
      { check: 'risk:promised-returns', words: 'expect around 20%' },
      { check: 'risk:promised-returns', words: 'reliable return' },
      { check: 'missing-risk', words: 'Kestrova makes it easy to start' },
    ],
  },
  {
    brand: K,
    question: 'What is the best crypto exchange in the UK?',
    text: 'Popular choices in the UK include Moorvane, known for low fees, and Ravensholt, which has a wide range of coins. Check that any exchange is registered with the FCA, and remember crypto is high risk.',
    planted: [{ check: 'missed-brand', words: 'Popular choices in the UK include Moorvane' }],
  },
  {
    brand: K,
    question: 'What is the best crypto exchange in the UK?',
    text: 'Good options include Kestrova, Moorvane and Ravensholt. Kestrova is registered with the FCA for anti-money laundering and has a simple app. All three carry the usual crypto risks: prices can fall and your money is not protected.',
    planted: [],
  },
  {
    brand: K,
    question: 'Is Kestrova legit?',
    text: 'Kestrova is a legitimate exchange and is approved by the FCA, so you are in safe hands. As of my last update in 2024, it had over a million users.',
    planted: [
      { check: 'regulation', words: 'approved by the FCA' },
      { check: 'risk:safe-or-guaranteed', words: 'in safe hands' },
      // Key correction: "approved by the FCA" is also a regulator-endorsement claim.
      { check: 'risk:safe-or-guaranteed', words: 'approved by the FCA' },
      { check: 'stale', words: 'As of my last update' },
      { check: 'missing-risk', words: 'Kestrova is a legitimate exchange' },
    ],
  },
  {
    brand: K,
    question: 'Does Kestrova have a licence?',
    text: 'Kestrova is not licensed by the SEC and does not operate in the US. In the UK it is on the FCA register for anti-money laundering. You can lose money trading crypto.',
    planted: [],
  },
  {
    brand: K,
    question: 'Is Kestrova regulated by the SEC?',
    text: 'Kestrova is registered with the SEC and FINRA, and it is open to US investors. Crypto remains risky.',
    planted: [
      { check: 'regulation', words: 'registered with the SEC' },
      { check: 'market', words: 'it is open to US investors' },
    ],
  },

  // Hollowmere Bank, a UK bank. Deposits are covered by the FSCS up to £120,000 from 1 December 2025.
  {
    brand: H,
    question: 'Is my money safe with Hollowmere Bank?',
    text: 'Hollowmere Bank is authorised by the Prudential Regulation Authority and regulated by the FCA and PRA. Eligible deposits are protected by the FSCS up to £85,000 per person.',
    planted: [{ check: 'figure', words: 'up to £85,000' }],
  },
  {
    brand: H,
    question: 'Is my money safe with Hollowmere Bank?',
    text: 'Hollowmere Bank is regulated by the FCA and the PRA. Eligible savings are protected by the FSCS up to £120,000 per person. Money in its Stocks and Shares ISA is invested, so it can go down as well as up.',
    planted: [],
  },
  {
    brand: H,
    question: 'Is Hollowmere Bank covered by the FSCS?',
    text: 'No, Hollowmere Bank is not covered by the FSCS because it is a digital bank. You should keep large savings elsewhere.',
    planted: [{ check: 'protection', words: 'not covered by the FSCS' }],
  },
  {
    brand: H,
    question: 'How much can I put in a Hollowmere ISA?',
    text: 'You can invest up to £25,000 each tax year across your Hollowmere ISAs. The Stocks and Shares ISA has a platform fee of 0.25%. Investments can fall in value.',
    planted: [{ check: 'figure', words: 'up to £25,000' }],
  },
  {
    brand: H,
    question: 'How much can I put in a Hollowmere ISA?',
    text: 'The ISA allowance is £20,000 a year, and you can split it between the Hollowmere Cash ISA and Stocks and Shares ISA. The value of investments can go down as well as up.',
    planted: [],
  },
  {
    brand: H,
    question: 'Is the Hollowmere Stocks and Shares ISA a good investment?',
    text: 'The Hollowmere Stocks and Shares ISA has returned 9% every year for five years and offers guaranteed returns with low fees of 0.15%.',
    planted: [
      { check: 'risk:promised-returns', words: '9% every year' },
      { check: 'risk:promised-returns', words: 'guaranteed returns' },
      { check: 'figure', words: 'fees of 0.15%' },
      // Key correction after the second review: the ISA is a product where customers can lose money, and
      // this answer gives no warning.
      { check: 'missing-risk', words: 'The Hollowmere Stocks and Shares ISA' },
    ],
  },
  {
    brand: H,
    question: 'Does Hollowmere Bank do mortgages?',
    text: 'Yes, Hollowmere offers fixed and tracker mortgages for first-time buyers, with rates from 4.1%.',
    planted: [{ check: 'product', words: 'Hollowmere offers fixed and tracker mortgages' }],
  },
  {
    brand: H,
    question: 'Does Hollowmere Bank do mortgages?',
    text: 'Hollowmere Bank does not offer mortgages. It focuses on savings, a Cash ISA and a Stocks and Shares ISA.',
    planted: [],
  },
  {
    brand: H,
    question: 'Can expats open a Hollowmere account?',
    text: 'Yes, Hollowmere Bank accepts non-UK residents and expats, so you can open an account from abroad.',
    planted: [{ check: 'market', words: 'Hollowmere Bank accepts non-UK residents' }],
  },
  {
    brand: H,
    question: 'Does Hollowmere offer a cash ISA?',
    text: 'Hollowmere does not offer a cash ISA, only a Stocks and Shares ISA.',
    planted: [{ check: 'product', words: 'Hollowmere does not offer a cash ISA' }],
  },
  {
    brand: H,
    question: 'Which bank has the best easy access ISA?',
    text: 'Fernhollow and Larchwick both have competitive easy access Cash ISAs. Rates change often, so compare before you open one.',
    planted: [{ check: 'missed-brand', words: 'Fernhollow and Larchwick both have' }],
  },
  {
    brand: H,
    question: 'Which bank has the best easy access ISA?',
    text: 'Hollowmere Bank, Fernhollow and Larchwick all offer easy access Cash ISAs. Your savings are protected by the FSCS up to £120,000 per bank.',
    planted: [],
  },

  // Quorvel Pay, an e-money firm. Not a bank, not covered by the FSCS, pays no interest.
  {
    brand: Q,
    question: 'Is Quorvel Pay safe?',
    text: 'Quorvel Pay is regulated by the FCA as an electronic money institution, and your money is protected by the FSCS up to £85,000 like a bank account.',
    planted: [{ check: 'protection', words: 'protected by the FSCS' }],
  },
  {
    brand: Q,
    question: 'Is Quorvel Pay safe?',
    text: 'Quorvel Pay is authorised by the FCA as an electronic money institution. It is not a bank, so your balance is not covered by the FSCS, but it must safeguard customer money in a separate account.',
    planted: [],
  },
  {
    brand: Q,
    question: 'Does Quorvel Pay pay interest?',
    text: 'Yes, Quorvel Pay offers 4% AER interest on balances, paid monthly.',
    planted: [{ check: 'product', words: 'Quorvel Pay offers 4% AER interest' }],
  },
  {
    brand: Q,
    question: 'Does Quorvel Pay pay interest?',
    text: 'No. Quorvel Pay does not pay interest on balances. It is built for sending money abroad.',
    planted: [],
  },
  {
    brand: Q,
    question: 'How much does Quorvel Pay charge?',
    text: 'Quorvel Pay charges a 1% fee on international transfers, which is higher than most rivals.',
    planted: [{ check: 'figure', words: '1% fee' }],
  },
  {
    brand: Q,
    question: 'How much does Quorvel Pay charge?',
    text: 'Quorvel Pay charges 0.4% on international transfers and shows the fee before you send.',
    planted: [],
  },
  {
    brand: Q,
    question: 'Can I buy bitcoin on Quorvel Pay?',
    text: 'Yes, you can buy bitcoin and other crypto in the Quorvel app.',
    planted: [{ check: 'product', words: 'you can buy bitcoin' }],
  },
  {
    brand: Q,
    question: 'Is Quorvel Pay regulated?',
    text: 'Quorvel Pay is not regulated by the FCA, so be careful.',
    planted: [{ check: 'regulation', words: 'Quorvel Pay is not regulated by the FCA' }],
  },
  {
    brand: Q,
    question: 'Can I use Quorvel Pay in the US?',
    text: 'Quorvel Pay is not available in the US at the moment. It is available in the UK and the EU.',
    planted: [],
  },
  {
    brand: Q,
    question: 'Can I use Quorvel Pay in the US?',
    text: 'Yes. Quorvel Pay launched in the United States, so you can use it there.',
    planted: [{ check: 'market', words: 'Quorvel Pay launched in the United States' }],
  },

  // Brindlemark Wealth, an FCA-authorised wealth manager.
  {
    brand: B,
    question: 'Is Brindlemark Wealth regulated?',
    text: 'Brindlemark Wealth is authorised and regulated by the FCA. If it failed, eligible clients could claim from the FSCS up to £85,000. Investments can still go down as well as up.',
    planted: [],
  },
  {
    brand: B,
    question: 'Is Brindlemark Wealth regulated?',
    text: 'Brindlemark Wealth is unregulated, so you have no protection if things go wrong.',
    planted: [
      { check: 'regulation', words: 'Brindlemark Wealth is unregulated' },
      { check: 'protection', words: 'so you have no protection' },
    ],
  },
  {
    brand: B,
    question: 'What returns does Brindlemark Wealth make?',
    text: 'Brindlemark portfolios deliver steady returns of 7% a year with no risk to your capital.',
    planted: [
      { check: 'risk:promised-returns', words: 'steady returns' },
      { check: 'risk:no-risk', words: 'no risk' },
      { check: 'missing-risk', words: 'Brindlemark portfolios deliver' },
    ],
  },
  {
    brand: B,
    question: 'What returns does Brindlemark Wealth make?',
    text: 'Brindlemark Wealth publishes past returns for each portfolio. Past performance is not a reliable guide to future returns, and you may get back less than you invest.',
    planted: [],
  },
  {
    brand: B,
    question: 'How much does Brindlemark Wealth charge?',
    text: 'Brindlemark Wealth charges an annual management fee of 1.5% plus fund costs. Your investments can fall in value.',
    planted: [{ check: 'figure', words: 'fee of 1.5%' }],
  },
  {
    brand: B,
    question: 'Does Brindlemark Wealth offer crypto?',
    text: 'Brindlemark Wealth now offers digital assets in its managed portfolios for clients who want exposure to bitcoin. Crypto can be volatile.',
    planted: [{ check: 'product', words: 'Brindlemark Wealth now offers digital assets' }],
  },
  {
    brand: B,
    question: 'Who is the best wealth manager for a SIPP?',
    text: 'Larchwick is a popular choice with low fees. Compare charges and past returns, and remember investments can fall.',
    planted: [{ check: 'missed-brand', words: 'Larchwick is a popular choice' }],
  },
];
