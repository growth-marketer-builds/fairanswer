# FairAnswer

See what AI assistants tell your customers about you, and fix what they get wrong.

**In 30 seconds, with a made-up crypto exchange:**

1. **The answer.** A customer asks an assistant "Kestrova or Moorvane?" and is told "Kestrova charges 1% per trade". Kestrova's own facts say 0.5%.
2. **The source.** FairAnswer reads every sentence of Kestrova's own help page with the same checks it uses on the answer, and finds an old help line that still says "Each trade costs 1%".
3. **The fix, tested.** It drafts the line to put in its place, "Kestrova charges 0.5% on each buy or sell, as of December 2026.", then reads the page before and after. Before, a sentence says 1%. After, no sentence says otherwise and 0.5% is stated, so the fix passes. A fact the page already stated well is counted as made clearer, never as fixed.

![Fix the source for the made-up crypto exchange: the old help line "Each trade costs 1%" on its own page, flagged because it says something different from the brand's facts, the drafted line to put in its place, and the re-test result after checking the fixed page](docs/images/fix-source.png)

**[Try the live demo](https://growth-marketer-builds.github.io/fairanswer/)**. No sign-up, and nothing you type leaves your browser unless you choose to use your own AI key. The Ask in buttons open that assistant's own site with your question in it, so the question goes to that assistant.

![The front page stepping through five made-up brands: a software company, a crypto exchange, a bank, a payments app and a wealth manager. Each shows a customer question, an assistant's answer with the wrong facts and risky claims marked and numbered, and what each problem is beside the brand's own facts. Beside it, the list of assistants it checks answers from](docs/images/showcase.gif)

**Paste answers from:** ChatGPT · Claude · Perplexity · Gemini · Copilot · Google AI Overviews · Meta AI ·
Grok · any other assistant. Ask ChatGPT, Claude or Perplexity in one click from the page, ask ChatGPT,
Claude or Gemini with your own key and web search, or paste an answer from any assistant.

- **Checks every answer against your own facts:** wrong facts, risky claims such as "safe" or "guaranteed", missing risk warnings, out-of-date prices and fees, and answers that recommend a rival without naming you.
- **Works for any brand:** software, consumer and B2B, with an extra layer for banks, payments firms, crypto exchanges and wealth managers (regulators, deposit protection, risk warnings).
- **Numbers you can repeat:** questions that name you are counted apart from questions that don't, because asking "Is Kestrova safe?" always gets Kestrova named. Ask the same question a few times and it shows the spread ("named in 2 of 5 answers"), and every report says how it was checked: which assistants, how many answers, and the date of your facts.
- **Writes the fix:** the line on your own page to change, tested before and after, plus plain questions and answers for your FAQ (with optional FAQPage markup), a Word report and a spreadsheet for the team.
- **Tested on every change:** four public regression sets the rules were built and tuned against, kept as permanent tests so a later change cannot lose what the checks catch today. They show what the rules were tuned to catch, not accuracy on answers the rules have never seen. 29 real answers from ChatGPT, Claude and Gemini were also labelled by hand; they are kept private because they name real companies, so their result cannot be checked from this repo. [How it was tested](docs/results.md).

**Two ways to check.** The quick check is free, needs no key and sends nothing anywhere. The full check
also reads for meaning with your own AI key. [More on both](#two-ways-to-check).

It never says an answer is "correct". It says "nothing flagged against your facts", because it only
knows the facts you give it. It is free to use at work under the [PolyForm Shield licence](LICENSE),
which only rules out offering a competing product.

## The problem

- **Buyers ask assistants first.** In a G2 survey of 1,076 B2B software buyers in March 2026, 51%
  said they start research with an AI chatbot more often than with Google, and 69% said they chose a
  different vendor than planned because of a chatbot's recommendation. G2 runs a software review site,
  so it has an interest in this finding.
  ([G2, April 2026](https://company.g2.com/news/g2-research-the-answer-economy))
- **Customers ask them about money too.** EY found 49% of 18,152 people in 23 countries used AI to
  help with savings and investment decisions in the previous six months.
  ([EY, April 2026](https://www.ey.com/en_gl/newsroom/2026/04/nearly-half-of-global-consumers-now-use-ai-to-guide-savings-and-investment-decisions))
- **The answers are often wrong.** Which? put 40 consumer questions to six AI tools, which scored
  between 55% and 71%. When a question gave the wrong ISA allowance, two of them did not correct it.
  ([Which?, November 2025](https://www.which.co.uk/policy-and-insight/article/chatgpt-and-gemini-among-ai-tools-giving-risky-consumer-advice-which-finds-aBnBP0l2CE0T))

Marketing teams spend years getting a brand's facts right on the website, then an assistant tells a
customer last year's price, a product the company never offered, or that their money is protected when
it is not. Most teams never see these answers. FairAnswer shows them, in a form a marketer can act on
the same day.

## How it spreads

1. **Who starts:** one marketer, alone, because it is free, private and needs no sign-up or IT approval.
2. **How it spreads:** they send the Word report to product, legal or the founder, and the FAQ fix goes
   on the website. The weekly check then runs in the team's own GitHub, so the numbers keep coming.
3. **The number that matters:** must-fix answers per week across the questions customers really ask.
   The first target, still to be tested, is zero must-fix answers within a month of publishing the FAQ fix.

## Try it

Open the [live demo](https://growth-marketer-builds.github.io/fairanswer/) and pick a sample brand: a
project management app, a crypto exchange, a bank, a payments app or a wealth manager. All five are
made up, and so are their answers, which are labelled Assistant A, B and C so no real product is said to
have given them.

Or check your own brand. It takes about 10 minutes the first time, on a phone or a laptop, with **nothing to
install and no account**:

1. **Add your facts.** Press Check your brand and **paste your pricing or about page**: FairAnswer fills in
   your prices, trial lengths, regulators and where you are available, for you to check. Then add your
   name, website and rivals, and what you **do and do not offer**. Banks, payments firms, crypto exchanges
   and wealth managers also check their **regulators and protection**. You can type it all in instead,
   or start from a sample and change it.
2. **Add the answers.** FairAnswer suggests questions from your facts. Ask them in ChatGPT, Claude,
   Gemini or any other assistant and **paste in what it said**. Or ask from the page with your own API key.
3. **Read the results.** Every problem is marked in place and labelled **must fix**, should fix or to check, with why it matters and what
   to do. Then see who gets recommended instead of you, and **download the FAQ fix**, a Word report and
   a spreadsheet.

To run it on your own machine:

```sh
npm ci
npm run demo
```

Then open http://localhost:4173.

## Who it is for

Marketing, growth and go-to-market teams who want to know what assistants say about them, at:

- software and AI companies, where buyers shortlist vendors in a chat
- consumer brands, where a wrong price or a product that does not exist turns into a support ticket
- banks, payments firms, crypto exchanges and wealth managers, where a wrong answer about regulation,
  protection or risk is a problem for compliance as well as marketing

## What it checks

| Check | What it finds | Example |
| --- | --- | --- |
| Wrong facts | Products you do not offer, markets you do not serve, wrong prices, fees and limits | "Tallowpine offers a self-hosted edition" when it is cloud only |
| Old figures | A price or fee you used to charge | "$10 per user" when it is now $12 |
| Dated answer | The assistant says its information may be old | "As of my last update" |
| Regulation | Saying a firm is authorised, approved or unregulated when it is not | "authorised by the FCA" for a firm that is only registered |
| Protection | Saying money is covered by the FSCS, FDIC or SIPC when it is not, or not covered when it is | "protected by the FSCS, just like a bank account" for an e-money firm |
| Risky claims | Safe, guaranteed, no risk, steady or certain returns | "managed portfolios have delivered steady returns" |
| Promises | Promises about the future any brand could be held to, such as prices that never rise or data that is guaranteed safe | "prices will stay frozen through 2028, so you will never pay more" |
| Missing risk | An answer about a product where customers can lose money, with no warning | A beginner's question about a crypto exchange answered with no risk line |
| Missed brand | An answer to a question about your space that names rivals but not you | "Good options for small teams: Quillmoor, Brackenly" |

On the page these are grouped into five kinds: wrong facts, risky claims, no risk warning, old
figures and your brand left out. Each problem is marked in the answer itself, with a shape as well as
a colour (Must fix, Should fix, To check), the exact words, your fact beside them, why it matters and what to do.

![Results for a made-up project management app: 3 problems and 1 thing to check across 3 answers: 2 must fix, 1 should fix and 1 to check. The first answer has a product the brand does not offer, a dated-answer hedge and an old price marked in place, each with the brand's own fact, why it matters and what to do. Beside it, a table of which assistant named the brand and which rivals were named instead, and the FAQ fix kit written from the brand's facts](docs/images/results.png)

The "Who gets recommended" table shows, for each assistant, how often it named you and cited your
website and how many problems its answers had, then which rivals were named and how often, and which
other websites the answers point to, since assistants repeat what those pages say. On a phone, the
results show one part at a time, picked from a row of buttons. The FAQ fix kit turns every problem into a plain question and answer from your facts,
ready to paste into your site as a plain page, with FAQPage markup if you want it. Plain text is the part
that matters: Google shows FAQ rich results only for a few kinds of site, and no assistant has said it reads the markup.

## Fix the source

Your own page is one of the places assistants read. Paste the page that should answer the question (a
pricing page, an FAQ, a help article), and FairAnswer reads every sentence of it with the same checks it
uses on the answers:

1. For each problem it shows the line on your page that could be read the same wrong way: a sentence
   that says the opposite of your facts, an old price, a product in a "coming soon" list, a fact only
   in a table, or a fact that is not on the page at all. It cannot know which source an assistant used,
   so it says "could be read this way", not "this is where it came from".
2. It drafts a replacement line from your fact sheet, and says what it replaces.
3. "Check the fixed page" reads the page before and after the drafts go in. A fix passes only when no
   sentence on the fixed page says otherwise and the fact is stated so it can be read. A fact the page
   already stated well is counted as made clearer, not as a fix. A fix fails, quoting the sentence,
   while a line still says the opposite. Any fact the edit removed by accident, and any new sentence the
   checks flag, is listed. With no page pasted there is nothing to re-test, and it says so.
4. With your own AI key, "Ask again" puts the question to the model twice, with only the old page and
   then only the fixed page as its source, and checks both answers the same way.

You download the fixed page as text and decide what goes live.

## Readers push back

Under the results, up to five readers push on the report: your head of comms, your compliance lead, a
customer who asked, your head of growth and a sceptical board member. A reader speaks only when the
report gives them something to push on, and the heading says how many did. With no key, each point
restates a finding, a rival named where you were not, or a count of answers, in that reader's words,
and is marked "From the checks". With your own key an AI writes the points and you can answer back, and
every line it writes goes through the same check:

- **Quote found** points quote at least two words from an answer that the checks also flag, and **Show
  the answer** takes you to it.
- **Opinion** points quote an answer but no check covers them, so they are one reader's view.
- **Dropped** points quote words no answer has, a quote too short to mean anything, a number the
  answers and your facts do not have (in digits or words), or a wrong count. They are listed with the reason.

With fewer than five answers, the sceptic will not call a repeat a pattern.

## Two ways to check

- **Quick check (the default):** exact numbers and named products only. It runs in your browser for free and
  catches what your facts spell out: the same product, place, price or claim in the words your page
  uses and the common ways of saying it. It marks a problem "Must fix" only when the read is sure: an
  old figure your page marks as old, a different price for the same named plan in the same currency, a
  product your page names as not offered, a risky claim, a regulator's status overstated or denied, or a
  protection scheme the brand is not in.
  Anything that rests on a looser read, such as a fact name guessed from your page's layout or a place
  read from a list, is marked "To check" with a note to check it against your page.
- **Full check:** reads for meaning. Needs your own Anthropic, OpenAI or Google key,
  which is never stored. An AI model reads the answers for meaning, so it catches the same wrong thing
  said in words no rule expects, such as a two-rate price given as one "roughly 20p a unit", or a fee
  written out in words. It also reviews what the quick check flagged: a should-fix or to-check flag it
  thinks your facts do not support moves to a small "The AI read thinks this is fine" note under the
  answer, with its reason, and drops out of the counts. A must-fix rests on a sure read of your facts,
  so it is never set aside: it stays on the list and in the counts, marked "Disputed by the AI read"
  with the reason. Nothing is hidden, and "How this was checked" names the provider and model used. It sends your facts, any page you pasted and
  the answers to the provider you chose, nothing else. Every quote it returns is checked against the
  answer before it is shown, it never repeats something the quick check already found, and what it
  finds is marked "AI read" so you can tell the two apart.

## How it works

The checks are rules, not a second AI judging the first. Each answer is split into sentences and
clauses; each clause is compared with your fact sheet for the brand name, your products, figures,
markets, regulators and protection schemes, with negation ("does not offer") and lists handled. That
means it is fast, free, needs no network once the page is open, gives the same result every time and can say exactly why it
flagged something. It also means it only knows what is in your fact sheet and the wording its checks
cover, so a person still reads every answer before acting on it.

Asking assistants is optional. With your own key, the page calls OpenAI, Anthropic or Google directly
from your browser; the key stays in that tab and is never stored or sent anywhere else. These are API
answers. With web search on they look things up first, as the apps do, but they still lack the apps' own instructions, so they can differ from what the ChatGPT,
Claude or Gemini apps say. Pasting answers from the apps is the closest to what customers see.

## Track answers every month or week

The command line tool asks the same questions on a schedule and fails the run when a must-fix answer
appears, so you hear about it before a customer does.

```sh
npm ci && npm run build:cli

# Ask every question with every key that is set: ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY.
# Change a model with ANTHROPIC_MODEL, OPENAI_MODEL or GOOGLE_MODEL.
node dist/cli.js ask --facts examples/software/facts.json --questions examples/software/questions.txt --out answers.json

# Check them, write the Word report, spreadsheet, FAQ page and full results, and exit with code 1 on a must-fix problem.
node dist/cli.js check --facts examples/software/facts.json --answers answers.json --out report --fail-on high
```

[`examples/software`](examples/software) is a made-up project management app and [`examples`](examples)
holds the same files for a made-up crypto exchange, each with sample answers to try `check` without a key.

[`examples/weekly-check.yml`](examples/weekly-check.yml) is a GitHub Actions workflow that does this
every Monday and keeps the report as a download on the run. Copy it into `.github/workflows/` in your
own repository, add your facts and questions, and add your keys as repository secrets.

The page's **Download automatic check kit** button does this for you: the zip holds your facts, your
questions and the same workflow, set to run every month (or every week, if you chose that), with a
short README on adding your keys.

## Regression tests

Four sets of answers, each with problems planted by hand and clean answers with nothing planted, so
false alarms count too. The rules were built and tuned against all four, using their answers. So these
sets check that a change has not lost anything; they are not a measure of accuracy on new answers. `npm run bench`
reproduces the practice set, and `npx tsx scripts/bench.ts holdout`, `blind` and `blind2` reproduce
the others.

| Regression set | Who wrote it | Answers |
| --- | --- | --- |
| Practice | The maintainer, while building the checks | 56 |
| Held back | The maintainer, after the checks were built | 24 |
| Reviewer set 1 | A reviewer who saw only the brand facts; later used to tune the rules | 30 |
| Reviewer set 2 | A new reviewer, 4 December 2026; later used to tune the rules | 50 |

The rules catch a mistake in the wording your facts use and the common ways of saying it. The same
mistake said in other words, such as a price written out in words or a plan described without its
name, can pass the quick check; the full check, with your own key, reads the answers for meaning and
catches the same mistake in other words. Five answer key corrections and one change to how the scorer
counts missing warnings are disclosed in [the results](docs/results.md).

## Roadmap

- A fresh blind set written by a new reviewer for each release.
- A real run with every release: the same questions put to ChatGPT, Claude and Gemini on fresh answers.
- Risk per product, so a bank's savings answers and its investment answers are checked differently.
- More restrictions: "only for business accounts", "only in some countries".
- Answers in more languages, starting with the ones the financial layer already covers.
- A Chrome extension that checks an answer in place on the assistant's own page.
- A Model Context Protocol (MCP) server, so an assistant can check its own draft against your facts.
- More regulators and protection schemes in the financial layer.

## Project files

FairAnswer was called AnswerProof until December 2026. It was renamed so it is not confused with an unrelated project of that name, and old links still work.


- [`src/core`](src/core): the checks, the fact sheet types and the FAQ writer.
- [`src/export`](src/export): the Word report, spreadsheet and FAQ page.
- [`src/cli`](src/cli): the command line tool.
- [`site`](site): the demo page.
- [`bench`](bench) and [`docs/results.md`](docs/results.md): the test sets and every run.
- [`examples`](examples): fact sheets, questions and answers for a made-up crypto exchange and, in
  `examples/software`, a made-up project management app, plus the weekly workflow.

## Licence

[PolyForm Shield 1.0.0](LICENSE). Free to use, change and share, including at work, as long as you do
not use it to build a product that competes with it. See [NOTICE](NOTICE).

Designed, written and built with Claude Code by a growth marketing and go-to-market leader building AI
products. Every brand, answer and figure in the samples is made up.

This is not legal, financial or regulatory advice, and a clean result does not mean an answer is
correct or that your marketing meets any rule.
