# FairAnswer

[![Tests](https://github.com/growth-marketer-builds/fairanswer/actions/workflows/ci.yml/badge.svg)](https://github.com/growth-marketer-builds/fairanswer/actions/workflows/ci.yml) [![Licence: PolyForm Shield 1.0.0](https://img.shields.io/badge/licence-PolyForm%20Shield%201.0.0-1f3a8a)](LICENSE)

See what AI assistants tell your customers about you, and fix what they get wrong.

**On this page:** [Why it matters](#why-it-matters) · [Try it](#try-it) · [What it checks](#what-it-checks) · [What I decided, and why](#what-i-decided-and-why) · [Tested on every change](#tested-on-every-change) · [More](#more)

**In 30 seconds, with a made-up crypto exchange:**

1. **The answer.** A customer asks an assistant "Kestrova or Moorvane?" and is told "Kestrova charges 1% per trade". Kestrova's own facts say 0.5%.
2. **The source.** FairAnswer reads every sentence of Kestrova's own help page with the same checks it uses on the answer, and finds an old help line that still says "Each trade costs 1%".
3. **The fix, tested.** It drafts the line to put in its place, "Kestrova charges 0.5% on each buy or sell, as of December 2026.", then reads the page before and after. Before, a sentence says 1%. After, no sentence says otherwise and 0.5% is stated, so the fix passes. A fact the page already stated well is counted as made easier to find, never as fixed.

![Fix the source for the made-up crypto exchange: the old help line "Each trade costs 1%" on its own page, flagged because it says something different from the brand's facts, the drafted line to put in its place, and the re-test result after checking the fixed page](docs/images/fix-source.png)

**[Try the live demo](https://growth-marketer-builds.github.io/fairanswer/)**. No sign-up, and nothing you type leaves your browser unless you choose to use your own AI key. The Ask in buttons open that assistant's own site with your question in it, so the question goes to that assistant.

**Why it is different.** The paid tools that check what AI says about a brand, about ten of them from roughly $25 to $499 a month in December 2026, mostly need an account and stop at a score or a list of wrong answers. FairAnswer goes back to the source: it finds the line on your own page that says the same wrong thing, drafts the fix and re-tests the page before and after. It reads numbers inside tables, including comparison tables where a rival's row sits next to yours, and hands back by name every line it did not check. Free, no sign-up, in your browser.

![The front page stepping through five made-up brands: a software company, a crypto exchange, a bank, a payments app and a wealth manager. Each shows a customer question, an assistant's answer with the wrong facts and risky claims marked and numbered, and what each problem is beside the brand's own facts. Beside it, the list of assistants it checks answers from](docs/images/showcase.gif)

**Paste answers from:** ChatGPT · Claude · Perplexity · Gemini · Copilot · Google AI Overviews · Meta AI ·
Grok · any other assistant.

- **Checks every answer against your own facts:** wrong facts, risky claims such as "safe" or "guaranteed", missing risk warnings, out-of-date prices and fees, and answers that recommend a rival without naming you.
- **Works for any brand with answers in English:** software, consumer and B2B, with an extra layer for banks, payments firms, crypto exchanges and wealth managers (regulators, deposit protection, risk warnings). That layer knows the UK best, and also reads the main US and Canadian schemes such as the FDIC, SIPC and CDIC.
- **Writes the fix:** the line on your own page to change, tested before and after, plus plain questions and answers for your FAQ, a Word report and a spreadsheet for the team.
- **Tracks it:** with your own AI keys, a command line tool and a GitHub Actions workflow ask the same questions every week or month and fail the run on a must-fix answer.

## Why it matters

In a G2 survey of 1,076 B2B software buyers in March 2026, 51% said they start research with an AI
chatbot more often than with Google ([G2](https://company.g2.com/news/g2-research-the-answer-economy); G2
runs a review site, so it has an interest). EY found 49% of 18,152 people in 23 countries used AI to help
with savings and investment decisions ([EY](https://www.ey.com/en_gl/newsroom/2026/04/nearly-half-of-global-consumers-now-use-ai-to-guide-savings-and-investment-decisions)).
Which? put 40 consumer questions to six AI tools, which scored between 55% and 71%
([Which?](https://www.which.co.uk/policy-and-insight/article/chatgpt-and-gemini-among-ai-tools-giving-risky-consumer-advice-which-finds-aBnBP0l2CE0T)).
Most marketing teams never see these answers.

## Try it

Open the [live demo](https://growth-marketer-builds.github.io/fairanswer/) and pick one of five made-up
brands, or check your own with nothing to install:

1. **Add your facts.** Paste your pricing or about page and FairAnswer fills in your prices, plans,
   regulators and markets for you to check.
2. **Add the answers.** Ask the suggested questions in any assistant and paste what it said, or ask
   from the page with your own API key.
3. **Read the results.** Every problem is marked in place as must fix, should fix or to check, with your
   fact beside it, why it matters and what to do. Then fix the source page, download the FAQ fix, a Word
   report and a spreadsheet.

To run it locally: `npm ci && npm run demo`, then open http://localhost:4173.

## What it checks

| Check | What it finds | Example |
| --- | --- | --- |
| Wrong facts | Products you do not offer, markets you do not serve, wrong prices, fees and limits, and sums worked out wrong from your own rates | "Tallowpine offers a self-hosted edition" when it is cloud only |
| Old figures | A price or fee you used to charge | "$10 per user" when it is now $12 |
| Dated answer | The assistant says its information may be old | "As of my last update" |
| Regulation | Saying a firm is authorised, approved or unregulated when it is not | "authorised by the FCA" for a firm that is only registered |
| Protection | Saying money is covered by the FSCS, FDIC or SIPC when it is not, or not covered when it is, or getting the limit or who it covers wrong | "protected by the FSCS, just like a bank account" for an e-money firm |
| Risky claims | Safe, guaranteed, no risk, steady or certain returns | "managed portfolios have delivered steady returns" |
| Promises | Promises about the future any brand could be held to, such as prices that never rise or data that is guaranteed safe | "prices will stay frozen through 2028, so you will never pay more" |
| Missing risk | An answer about a product where customers can lose money, with no warning | A beginner's question about a crypto exchange answered with no risk line |
| Missed brand | An answer that does not name you, to a question about your space (rivals named or not), or one about you answered with rivals only | "Good options for small teams: Quillmoor, Brackenly" |

On the page these are grouped into five kinds: wrong facts, risky claims, no risk warning, old
figures and your brand left out. Each problem is marked in the answer itself, with a shape as well as
a colour (Must fix, Should fix, To check), the exact words, your fact beside them, why it matters and what to do.

![Results for a made-up project management app: 3 problems and 1 thing to check across 3 answers: 2 must fix, 1 should fix and 1 to check. The first answer has a product the brand does not offer, a dated-answer hedge and an old price marked in place, each with the brand's own fact, why it matters and what to do. Beside it, a table of which assistant named the brand and which rivals were named instead, and the FAQ fix kit written from the brand's facts](docs/images/results.png)

## What I decided, and why

- **Rules first, not a second AI judging the first.** The quick check is free, private, gives the same
  result every time and can say exactly why it flagged something. An AI read is optional, with your own
  key, and it can never set aside a must-fix: it can only mark it disputed, with its reason.
- **Nothing unread passes as fine.** A line about you with a figure or a status none of your facts covers
  is listed under "Not checked" on the card and in the command line output, so you can check it, add the
  fact, or run the full check.
- **Tables are read cell by cell.** Assistants often answer with a plan table. Each cell is read with
  its row and column names, so a rate in the Standard column is checked against the Standard rate, and
  the finding quotes the row as written.
- **Three levels, and each says why.** Must fix is a serious problem on a sure read: a different price
  for the plan the answer names in your words, a product your facts say you do not offer, an overstated
  regulator status. Should fix is the same kind of problem where the answer words it differently from
  your facts, and the card says so. To check is a loose read, such as a sentence that also names a rival,
  with the reason shown.
- **Never "correct".** It says "nothing flagged against your facts", because it only knows the facts you
  give it. A person still reads every answer before acting on it.
- **Private by default.** Nothing leaves the browser unless you use your own key, and then only to the
  provider you chose. The 59 real assistant answers used in testing name real companies, so they stay
  private and are not claimed as a public result.
- **Fix the cause, not only the answer.** Assistants repeat what pages say, so the fix starts with your
  own page and is re-tested before and after.

## Tested on every change

Four test sets with mistakes planted by hand, plus correct answers so false alarms count: 160 answers
in all. The rules were built and tuned against all four, so they show a change has not lost anything,
not accuracy on answers the rules have never seen.

| Set | Answers | Clean answers | Who wrote it | Command |
| --- | ---: | ---: | --- | --- |
| Practice | 56 | 21 | The maintainer, while building the checks | `npm run bench` |
| Held back | 24 | 9 | The maintainer, after the checks were built | `npm run bench -- holdout` |
| Reviewer set 1 | 30 | 12 | A fresh Claude session that saw only the brand facts | `npm run bench -- reviewer1` |
| Reviewer set 2 | 50 | 18 | A second fresh session, same rule, 4 December 2026 | `npm run bench -- reviewer2` |

Every set also runs re-worded (`npm run bench:reworded -- <set>`): verbs swapped, numbers written as
words and "%" written as "percent", so a rule that only matches one phrasing shows up. The quick check
catches a mistake in the words your facts use and the common ways of saying it; the full check reads for
meaning. Every run, and every answer key correction, is in [the results](docs/results.md).

Fresh reviewers who write their own answers still find gaps. The latest one's first pass left 24 of 176 false
answers with no finding on the claim, and flagged 5 of 116 correct ones. Across all of that review's lines it
was 55 of 257 false answers missed and 20 of 172 correct ones flagged; after fixes, 18 of those 20 correct ones are
quiet. Every line in that review's appendix of open cases (97 false, 44 correct) is now right and kept as a test, fixed by the kind of mistake rather than the phrase (a fee said to be
nothing, a yearly fee given for another period, a feature said to be Pro only, a limit given per couple). New
wording will keep getting past the quick check, which is what the full check is for.

```sh
npm test                 # unit tests
npm run bench            # the practice set
npm run bench:reworded   # the same set, re-worded
npm run check:demo       # the demo in a real browser at phone, laptop and desktop sizes, with axe
```

## More

- [The guide](docs/guide.md): fix the source, readers who push back, the two kinds of check, tracking
  answers every week or month, who it is for and the roadmap.
- [`examples`](examples): fact sheets, questions and answers for a made-up crypto exchange and a made-up
  project management app, plus the weekly workflow.
- [`src/core`](src/core) holds the checks (the engine, with each family of check in
  [`src/core/checks`](src/core/checks)), [`src/export`](src/export) the Word report, spreadsheet and FAQ
  page, [`src/cli`](src/cli) the command line tool and [`site`](site) the demo page.

## Licence

[PolyForm Shield 1.0.0](LICENSE). Free to use, change and share, including at work, as long as you do
not use it to build a product that competes with it. See [NOTICE](NOTICE).

Designed, written and built with Claude Code by a growth marketing and go-to-market leader building AI
products. Every brand, answer and figure in the samples is made up.

This is not legal, financial or regulatory advice, and a clean result does not mean an answer is
correct or that your marketing meets any rule.
