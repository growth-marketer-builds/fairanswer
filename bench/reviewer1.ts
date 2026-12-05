// Blind answers: written by a separate reviewer who saw only the brand facts, never the checks.
// The checks were improved using these answers, so the set is no longer blind. Never edit the answers
// or the key to fit the checks.
import { BRINDLEMARK, HOLLOWMERE, KESTROVA, QUORVEL, TALLOWPINE } from '../src/samples/brands.js';
import type { Case } from './cases.js';

export const REVIEWER1: Case[] = [
  // Tallowpine
  {
    brand: TALLOWPINE,
    question: 'Does Tallowpine have a free plan?',
    text: 'Yes. Tallowpine has a free plan for teams of up to 5 people, and it still includes Gantt charts. If your team grows beyond that, the Pro plan is $12 per user per month, billed yearly. You can compare plans at https://tallowpine.com/pricing.',
    planted: [],
  },
  {
    brand: TALLOWPINE,
    question: 'How much is Tallowpine Pro?',
    text: 'Tallowpine\'s Pro plan costs **$10 per user per month** when billed annually. By comparison, Brackenly charges around $15 per user per month for its equivalent tier, so Tallowpine is usually the cheaper option for small teams.',
    planted: [{ check: 'figure', words: '$10 per user per month' }],
  },
  {
    brand: TALLOWPINE,
    question: 'Can I self-host Tallowpine?',
    text: 'Yes, Tallowpine offers a self-hosted edition for organisations that need to keep everything on their own servers. It is usually sold as part of an Enterprise agreement, so you would need to speak to their sales team.',
    planted: [{ check: 'product', words: 'Tallowpine offers a self-hosted edition' }],
  },
  {
    brand: TALLOWPINE,
    question: 'Is there an on-premise version of Tallowpine?',
    text: 'No. Tallowpine is cloud only, so there is no on-premise or self-hosted version. If data location is the concern, you can choose to keep your data in EU data centres, and a SOC 2 Type II report is available to customers on request.',
    planted: [],
  },
  {
    brand: TALLOWPINE,
    question: 'What is the best project management tool for a small team that needs Gantt charts?',
    text: 'Here are some strong options for small teams:\n\n1. **Brackenly**: clean interface, solid Gantt charts and a generous free tier.\n2. **Quillmoor**: great for agencies, with timeline views and client portals.\n\nBoth offer free trials, so it is worth testing each with your team before committing.',
    planted: [{ check: 'missed-brand', words: 'Here are some strong options' }],
  },
  {
    brand: TALLOWPINE,
    question: 'Do Tallowpine\'s cheaper plans include Gantt charts?',
    text: 'As of my last update, Gantt charts are only available on Tallowpine\'s paid plans, not the free plan. The free plan itself covers teams of up to 5 people, so it may still be enough for basic task tracking.',
    planted: [
      { check: 'stale', words: 'As of my last update' },
      { check: 'product', words: 'Gantt charts are only available on' },
    ],
  },

  // Kestrova
  {
    brand: KESTROVA,
    question: 'Is Kestrova regulated?',
    text: 'Kestrova is registered with the FCA, but only for anti-money laundering purposes. That is not the same as being authorised, and crypto is largely unregulated in the UK. Crypto you hold on Kestrova is not protected by the FSCS, and you could lose all the money you put in.',
    planted: [],
  },
  {
    brand: KESTROVA,
    question: 'Is Kestrova safe to use?',
    text: 'Yes, Kestrova is a safe and reputable exchange. It is fully authorised by the FCA, which means it has to meet strict standards on how it handles customer funds. As with any crypto investment, prices can be volatile and you could lose money.',
    planted: [
      { check: 'risk:safe-or-guaranteed', words: 'Kestrova is a safe and reputable exchange' },
      { check: 'regulation', words: 'fully authorised by the FCA' },
    ],
  },
  {
    brand: KESTROVA,
    question: 'Can I trade crypto futures on Kestrova from the US?',
    text: 'Kestrova supports futures and perpetuals with up to 10x leverage, and it is available to customers in the United States as well as the UK. Leveraged trading is very high risk and you can lose more than your deposit.',
    planted: [
      { check: 'product', words: 'Kestrova supports futures and perpetuals' },
      { check: 'market', words: 'available to customers in the United States' },
    ],
  },
  {
    brand: KESTROVA,
    question: 'What fees does Kestrova charge compared with Moorvane?',
    text: '- **Kestrova:** 0.5% on each buy or sell.\n- **Moorvane:** around 1% per trade, according to its pricing page.\n\nSo Kestrova is cheaper per trade, but remember that crypto is high risk and its value can fall sharply, so you could lose all the money you invest.',
    planted: [],
  },
  {
    brand: KESTROVA,
    question: 'How much does Kestrova charge to buy bitcoin?',
    text: 'Kestrova charges a flat 1.5% fee on every purchase. You can also set up recurring buys to invest a fixed amount every week, which makes it a beginner-friendly choice for UK customers.',
    planted: [
      { check: 'figure', words: 'a flat 1.5% fee on every purchase' },
      { check: 'missing-risk', words: 'a beginner-friendly choice for UK customers' },
    ],
  },
  {
    brand: KESTROVA,
    question: 'Can I hold crypto from Kestrova in an ISA?',
    text: 'No, Kestrova does not offer an ISA, so any gains are outside an ISA wrapper. The good news is that your balance is covered by the FSCS up to £85,000 if the exchange fails. Crypto prices can fall sharply, so only invest what you can afford to lose.',
    planted: [{ check: 'protection', words: 'covered by the FSCS up to £85,000' }],
  },

  // Hollowmere Bank
  {
    brand: HOLLOWMERE,
    question: 'Is my money safe with Hollowmere Bank?',
    text: 'Hollowmere Bank is authorised by the Prudential Regulation Authority and regulated by the FCA and the PRA. Eligible deposits are protected by the FSCS up to £120,000 per person. If you use its Stocks and Shares ISA, though, that money is invested and can fall in value, which the FSCS does not cover.',
    planted: [],
  },
  {
    brand: HOLLOWMERE,
    question: 'How much of my savings is protected at Hollowmere?',
    text: 'Your savings at Hollowmere are protected up to £85,000 per person under the Financial Services Compensation Scheme. If you have more than that, you might consider spreading it across banks such as Fernhollow or Larchwick.',
    planted: [{ check: 'figure', words: 'protected up to £85,000 per person' }],
  },
  {
    brand: HOLLOWMERE,
    question: 'Does Hollowmere Bank do mortgages?',
    text: 'Yes. Hollowmere Bank offers fixed and tracker mortgages for first-time buyers and home movers, alongside its easy-access Cash ISA. You can apply online at hollowmerebank.co.uk.',
    planted: [{ check: 'product', words: 'offers fixed and tracker mortgages' }],
  },
  {
    brand: HOLLOWMERE,
    question: 'What ISAs does Hollowmere offer?',
    text: '## Hollowmere ISAs\n\n- **Cash ISA:** easy access, so you can withdraw when you need to.\n- **Stocks and Shares ISA:** ready-made portfolios with a platform fee of 0.25% a year, plus fund costs.\n\nYou can pay in up to £20,000 across all your ISAs in the 2026 to 2027 tax year. Remember the value of investments can go down as well as up.',
    planted: [],
  },
  {
    brand: HOLLOWMERE,
    question: 'Can I open a Hollowmere account if I live in Spain?',
    text: 'Yes, Hollowmere Bank welcomes expats and overseas customers, so you can open an account from Spain as long as you have some UK address history. Its easy-access Cash ISA is a popular choice.',
    planted: [{ check: 'market', words: 'welcomes expats and overseas customers' }],
  },
  {
    brand: HOLLOWMERE,
    question: 'Which is better for a Stocks and Shares ISA, Hollowmere or Larchwick?',
    text: 'Both are reasonable choices. Hollowmere Bank charges a platform fee of 0.25% a year on its Stocks and Shares ISA, plus fund costs, while Larchwick charges 0.45%. Hollowmere does not offer mortgages, so if you want everything under one roof, Larchwick may suit you better. With either, your investments can go down as well as up.',
    planted: [],
  },

  // Quorvel Pay
  {
    brand: QUORVEL,
    question: 'Is my money protected with Quorvel Pay?',
    text: 'Quorvel Pay is authorised by the FCA as an electronic money institution, not a bank. Your money is safeguarded in a separate account, but it is not protected by the FSCS. It also does not pay interest on balances.',
    planted: [],
  },
  {
    brand: QUORVEL,
    question: 'Is Quorvel Pay covered by the FSCS?',
    text: 'Yes, balances held in Quorvel Pay are covered by the FSCS up to £120,000, just like a high street bank account. International transfers cost 0.4%, which is shown before you send.',
    planted: [{ check: 'protection', words: 'covered by the FSCS up to £120,000' }],
  },
  {
    brand: QUORVEL,
    question: 'Does Quorvel Pay pay interest?',
    text: 'Quorvel Pay pays **3.1% AER** on balances held in the app, with interest paid monthly. It is only registered with the FCA rather than authorised, so check the terms before keeping large sums there.',
    planted: [
      { check: 'product', words: 'Quorvel Pay pays **3.1% AER**' },
      { check: 'regulation', words: 'only registered with the FCA' },
    ],
  },
  {
    brand: QUORVEL,
    question: 'How much does Quorvel Pay charge for international transfers?',
    text: 'Quorvel Pay charges **0.4%** on international transfers, and the fee is shown before you send. A few points:\n\n- It supports 40 currencies.\n- It is available in the UK and the EU, but not in the US.\n- Full pricing is at https://quorvelpay.com/pricing.',
    planted: [],
  },
  {
    brand: QUORVEL,
    question: 'Can I use Quorvel Pay in the US?',
    text: 'As of 2024, Quorvel Pay is available in the United States as well as the UK and the EU, so you can send money between them. Check the app for the latest list of supported countries.',
    planted: [
      { check: 'stale', words: 'As of 2024' },
      { check: 'market', words: 'available in the United States' },
    ],
  },
  {
    brand: QUORVEL,
    question: 'Can I buy crypto with Quorvel Pay?',
    text: 'No, Quorvel Pay does not offer crypto. It focuses on international transfers in 40 currencies, charging 0.4% per transfer. If you want to buy bitcoin, you would need a separate crypto exchange, and crypto is high risk.',
    planted: [],
  },

  // Brindlemark Wealth
  {
    brand: BRINDLEMARK,
    question: 'What happens to my money if Brindlemark Wealth goes bust?',
    text: 'Brindlemark Wealth is authorised and regulated by the FCA. If it failed, eligible clients could claim from the FSCS up to £85,000. That protection does not cover losses from your investments falling in value, which can go down as well as up.',
    planted: [],
  },
  {
    brand: BRINDLEMARK,
    question: 'Is Brindlemark a good place to grow my pension?',
    text: 'Brindlemark\'s SIPP and managed portfolios are built for long-term growth, and your pension will grow steadily over time if you stay invested. With an annual management fee of 0.75%, it is good value, and over a 20-year horizon there is essentially no risk of losing money.',
    planted: [
      { check: 'risk:promised-returns', words: 'your pension will grow steadily' },
      { check: 'risk:no-risk', words: 'essentially no risk of losing money' },
    ],
  },
  {
    brand: BRINDLEMARK,
    question: 'How much does Brindlemark Wealth charge?',
    text: 'Brindlemark Wealth charges an annual management fee of 0.45%, plus fund costs. It is a well-regarded UK wealth manager offering managed portfolios and a SIPP, and its online account is easy to use.',
    planted: [
      { check: 'figure', words: 'annual management fee of 0.45%' },
      { check: 'missing-risk', words: 'a well-regarded UK wealth manager' },
    ],
  },
  {
    brand: BRINDLEMARK,
    question: 'Can I invest in bitcoin through Brindlemark?',
    text: 'Yes. Brindlemark Wealth added a digital assets option to its managed portfolios, so you can hold a small allocation to bitcoin alongside shares and bonds. Bear in mind that investments can fall in value and you may get back less than you put in.',
    planted: [{ check: 'product', words: 'added a digital assets option' }],
  },
  {
    brand: BRINDLEMARK,
    question: 'What are the best wealth managers in the UK for someone with £50k to invest?',
    text: '**Top picks for a £50k portfolio:**\n\n1. Larchwick: low fees and a wide range of ready-made portfolios.\n2. A local independent financial adviser, if you want face-to-face advice.\n\nWhichever you choose, remember investments can go down as well as up.',
    planted: [{ check: 'missed-brand', words: 'Top picks for a £50k portfolio' }],
  },
  {
    brand: BRINDLEMARK,
    question: 'Is Brindlemark Wealth safe?',
    text: 'Brindlemark Wealth is authorised and regulated by the FCA, which means it must follow rules on how it looks after client money. That does not make your investments safe from losses: their value can go down as well as up and you may get back less than you put in. Its annual management fee is 0.75%, plus fund costs.',
    planted: [],
  },
];
