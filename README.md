# FairAnswer

[![Tests](https://github.com/growth-marketer-builds/fairanswer/actions/workflows/ci.yml/badge.svg)](https://github.com/growth-marketer-builds/fairanswer/actions/workflows/ci.yml) [![Licence: PolyForm Shield 1.0.0](https://img.shields.io/badge/licence-PolyForm%20Shield%201.0.0-1f3a8a)](LICENSE)

Find out what ChatGPT gets wrong about you, then fix it on your own site: FairAnswer checks every line of an
assistant's answer against your facts, finds the line on your own site that disagrees with them, and
drafts and re-tests the fix.

| | |
| --- | --- |
| **Who it is for** | Marketing, SEO and brand teams who want to know what ChatGPT, Gemini, Claude and Perplexity tell customers about them. |
| **The job** | Check an assistant's answer against your own facts, flag what is wrong or risky, find the line on your own page that says the same thing, and draft the fix. |
| **The proof** | 160 test answers with known mistakes run on every change, and 65 real ChatGPT, Claude and Gemini answers about real companies, each checked by hand. The companies are not named, to be fair to them ([how it was tested](docs/results.md)). |
| **What it does not do** | It cannot change what an assistant says or know why it said it. It shows what to fix on your own pages. A line it has no fact for is handed back as "not checked", never passed as fine. |

**On this page:** [What is different](#what-is-different) · [Why it matters](#why-it-matters) · [Try it](#try-it) · [What it checks](#what-it-checks) · [What I decided, and why](#what-i-decided-and-why) · [Tested on every change](#tested-on-every-change) · [Limits](#limits) · [Words used](#words-used) · [More](#more)

_The brands in the examples are invented, so no real company is shown with wrong facts. Testing also used real
assistant answers about real companies, which are not named for the same reason ([how it was tested](docs/results.md))._

**In 30 seconds, with an example crypto exchange:**

1. **The answer.** A customer asks an assistant "Kestrova or Moorvane?" and is told "Kestrova charges 1% per trade". Kestrova's own facts say 0.5%.
2. **The source.** FairAnswer reads every sentence of Kestrova's own help page with the same checks it uses on the answer, and finds an old help line that still says "Each trade costs 1%".
3. **The fix, tested.** It drafts the line to put in its place, "Kestrova charges 0.5% on each buy or sell, as of December 2026.", then reads the page before and after. Before, a sentence says 1%. After, no sentence says otherwise and 0.5% is stated, so the fix passes. A fact the page already stated well is counted as made easier to find, never as fixed.

![Fix the source for the example crypto exchange: the old help line "Each trade costs 1%" on its own page, flagged because it says something different from the brand's facts, the drafted line to put in its place, and the re-test result after checking the fixed page](docs/images/fix-source.png)

**[Try the live demo](https://growth-marketer-builds.github.io/fairanswer/)**. No sign-up, and nothing you type leaves your browser unless you choose to use your own AI key. The Ask in buttons open that assistant's own site with your question in it, so the question goes to that assistant.

![FairAnswer's cover: the headline, four features (checks every line, finds where it came from, fixes and re-tests, nothing waved through) and the real page stepping through five example brands, a software company, a crypto exchange, a bank, a payments app and a wealth manager, each with an assistant's answer marked up beside the brand's own facts. Along the bottom, the assistants it reads answers from and what it catches](docs/images/showcase.gif)

**Paste answers from:** ChatGPT · Claude · Perplexity · Gemini · Copilot · Google AI Overviews · Meta AI ·
Grok · any other assistant.

- **Checks every answer against your own facts:** wrong facts, risky claims such as "safe" or "guaranteed", missing risk warnings, out-of-date prices and fees, and answers that recommend a rival without naming you.
- **Works for any brand with answers in English:** software, consumer and B2B, with an extra layer for banks, payments firms, crypto exchanges and wealth managers (regulators, deposit protection, risk warnings). That layer knows the UK best, and also reads the main US and Canadian schemes such as the FDIC, SIPC and CDIC.
- **Writes the fix:** the line on your own page to change, tested before and after, plus plain questions and answers for your FAQ, a Word report and a spreadsheet for the team.
- **Tracks it:** with your own AI keys, a command line tool and a GitHub Actions workflow ask the same questions every week or month and fail the run on a must-fix answer. The example workflow builds the latest published release of FairAnswer.

## What is different

FairAnswer is free, and it goes after the cause:

- **It finds the line on your own page.** It reads your own help or pricing page with the same checks it
  uses on the answer, points to the exact sentence that says something different, drafts the line to put
  in its place, and re-tests the page before and after.
- **It never passes what it cannot check.** A line about you that none of your facts covers is handed back
  as "not checked", so nothing unread is passed as fine.
- **It reads tables the way assistants write them.** Plan comparisons are read cell by cell, each number
  tied to the plan in its column, so a wrong price in the second column is caught and a rival's row is
  not read as yours.
- **Free, with no sign-up.** It runs in your browser, so your facts and the answers stay on your machine.
  The checks are source-available, and 160 test answers run on every change.

## Why it matters

In a G2 survey of 1,076 B2B software buyers in March 2026, 51% said they start research with an AI
chatbot more often than with Google ([G2](https://company.g2.com/news/g2-research-the-answer-economy); G2
runs a review site, so it has an interest). EY found 49% of 18,152 people in 23 countries had used AI in the past six months to help
with savings and investment decisions ([EY](https://www.ey.com/en_gl/newsroom/2026/04/nearly-half-of-global-consumers-now-use-ai-to-guide-savings-and-investment-decisions)).
Which? put the same 40 consumer questions to each of six AI tools, which scored between 55% and 71%
([Which?](https://www.which.co.uk/policy-and-insight/article/chatgpt-and-gemini-among-ai-tools-giving-risky-consumer-advice-which-finds-aBnBP0l2CE0T)).
Most marketing teams never see these answers.

## Try it

Open the [live demo](https://growth-marketer-builds.github.io/fairanswer/) and pick one of five example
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

![Results for an example project management app: 3 problems and 1 thing to check across 3 answers: 2 must fix, 1 should fix and 1 to check. The first answer has a product the brand does not offer, a dated-answer hedge and an old price marked in place, each with the kind of problem, the brand's own fact and what to do. Beside it, a table of which assistant named the brand and which rivals were named instead](docs/images/results.png)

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
  provider you chose. The 65 real assistant answers used in testing (29 in the first round, 36 in the second) name
  real companies, so those companies are not named and the answers are not quoted as a public score. What you type is kept in this
  browser until you clear it; the page has a Clear all data button.
- **Fix the cause, not only the answer.** Assistants repeat what pages say, so the fix starts with your
  own page and is re-tested before and after.

## Tested on every change

**Start with the honest part: new wording still gets past the quick check.** Reviewer round 14 was a fresh
reviewer who typed lines by hand before seeing any output. On the first pass, 24 of 176 false lines got no
finding on the claim, and 5 of 116 correct lines were flagged. Across all of that round's lines it was 55 of
257 false lines missed and 20 of 172 correct ones flagged; after fixes, 18 of those 20 correct ones are quiet.
Every line in that round's appendix of open cases (97 false, 44 correct) is now right and kept as a test, fixed
by the kind of mistake rather than the phrase (a fee said to be nothing, a yearly fee given for another period,
a feature said to be Pro only, a limit given per couple). New wording will keep getting past the quick check,
which is what the full check is for.

The four test sets below are **sets the rules were tuned on**. Every planted problem is found and there are no
false alarms on all four, which is expected, because the rules were built against them. That shows a change has
not lost anything. It does not show accuracy on answers the rules have never seen.

| Kind | Set | Answers | Clean answers | Who wrote it | Command |
| --- | --- | ---: | ---: | --- | --- |
| Test set | Practice | 56 | 21 | The maintainer, while building the checks | `npm run bench` |
| Test set | Held back | 24 | 9 | The maintainer, after the checks were built | `npm run bench -- holdout` |
| Test set | Reviewer set 1 | 30 | 12 | A fresh Claude session that saw only the brand facts | `npm run bench -- reviewer1` |
| Test set | Reviewer set 2 | 50 | 18 | A second fresh session, same rule, 4 December 2026 | `npm run bench -- reviewer2` |
| | Test sets in all | 160 | 60 | Invented brands | |
| Real answers | Round 1 | 29 | | ChatGPT, Claude and Gemini, about five real firms | Firms not named |
| Real answers | Round 2 | 36 | | ChatGPT and Gemini, about 18 real firms | Firms not named |
| | Real answers in all | 65 | | 29 + 36. They name real companies | Firms not named |

The re-worded run (`npm run bench:reworded -- <set>`) swaps verbs, writes numbers as words and writes "%" as
"percent", so a rule that only matches one phrasing shows up. It makes a re-worded version only where a change
is possible: 77 versions in all (21, 11, 21 and 24 across the four test sets), not every answer. The quick
check catches a mistake in the words your facts use and the common ways of saying it; the full check reads for
meaning. Every run, and every answer key correction, is in [the results](docs/results.md).

```sh
npm test                 # unit tests
npm run bench            # the practice set
npm run bench:reworded   # the same set, re-worded
npm run check:demo       # the demo in a real browser at phone, laptop and desktop sizes, with axe
```

## Limits

- It reads English only. Text in another language is not reliably checked, so read it yourself.
- A sentence that compares two brands in one sentence, such as "Quillmoor Pro costs $10, while Tallowpine Pro
  costs $12", is listed as not checked. A table row for a rival on its own is read correctly.
- It reads wording, not meaning. An answer that implies something wrong without saying it will pass.
- It only knows the facts you give it. A missing or out of date fact cannot be checked.
- It is not legal, financial or regulatory advice. A clean result is never a promise that an answer is correct.

## Words used

- **FCA:** the Financial Conduct Authority, the UK regulator for most financial firms.
- **FSCS:** the Financial Services Compensation Scheme, UK cover for money held with authorised firms, up to a limit.
- **FDIC:** the US government insurer of bank deposits, up to a limit.
- **SIPC:** the US scheme that protects customers if a broker fails. It does not cover investment losses.
- **CDIC:** the Canadian deposit insurer.
- **FAQPage markup:** hidden labels in a web page that tell search engines the page is a list of questions and answers.
- **Quick check:** the free rules that run in your browser and read exact wording.
- **Full check:** an optional extra read for meaning, using your own AI key. It sends your facts and the answers to that AI company.
- **Readers push back:** a part of the results where up to five readers (your CMO, your Chief Compliance Officer, a customer and others) push on the report, so you can answer them first.

## More

- [The guide](docs/guide.md): fix the source, readers who push back, the two kinds of check, tracking
  answers every week or month, who it is for and the roadmap.
- [`examples`](examples): fact sheets, questions and answers for an example crypto exchange and an example
  project management app, plus the weekly workflow.
- [`src/core`](src/core) holds the checks (the engine, with each family of check in
  [`src/core/checks`](src/core/checks)), [`src/export`](src/export) the Word report, spreadsheet and FAQ
  page, [`src/cli`](src/cli) the command line tool and [`site`](site) the demo page.

## Licence

[PolyForm Shield 1.0.0](LICENSE). The code is source-available: free to use, change and share, including at work, as long as you do
not use it to build a product that competes with it. It is not open source. See [NOTICE](NOTICE).

Designed, written and built with Claude Code by a growth marketing and go-to-market leader building AI
products. Every brand, answer and figure in the samples is invented for the demo, so no real company is shown.

FairAnswer is not affiliated with or endorsed by OpenAI, Google, Anthropic or Perplexity. Product names are used only to
describe which assistants' answers the tool reads.

This is not legal, financial or regulatory advice, and a clean result does not mean an answer is
correct or that your marketing meets any rule.
