# FairAnswer guide

The detail behind the [README](../README.md): who it is for, what each part of the page does, and what is
planned next.

## The problem

- **Buyers ask assistants first.** In a G2 survey of 1,076 B2B software buyers in March 2026, 51%
  said they start research with an AI chatbot more often than with Google, and 69% said they chose a
  different vendor than planned because of a chatbot's recommendation. G2 runs a software review site,
  so it has an interest in this finding.
  ([G2, April 2026](https://company.g2.com/news/g2-research-the-answer-economy))
- **Customers ask them about money too.** EY found 49% of 18,152 people in 23 countries used AI to
  help with savings and investment decisions in the previous six months.
  ([EY, April 2026](https://www.ey.com/en_gl/newsroom/2026/04/nearly-half-of-global-consumers-now-use-ai-to-guide-savings-and-investment-decisions))
- **The answers are often wrong.** Which? put the same 40 consumer questions to each of six AI tools, which scored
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

## Who it is for

Marketing, growth and go-to-market teams who want to know what assistants say about them, at:

- software and AI companies, where buyers shortlist vendors in a chat
- consumer brands, where a wrong price or a product that does not exist turns into a support ticket
- banks, payments firms, crypto exchanges and wealth managers, where a wrong answer about regulation,
  protection or risk is a problem for compliance as well as marketing


## Who gets recommended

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
   already stated well is counted as made easier to find, not as a fix. A fix fails, quoting the sentence,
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
  uses and the common ways of saying it. It marks a problem "Must fix" only when the read is sure, which means
  the answer names the fact in your page's words or a set phrase for it. For example: an old figure your
  page marks as old, a different figure for a fee or plan the answer names, a fee your page lists said to
  be nothing, a product your page names as not offered, a risky claim, a regulator's status overstated or
  denied, a protection scheme the brand is not in, or the scheme's limit given wrong.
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

[`examples/software`](../examples/software) is a made-up project management app and [`examples`](../examples)
holds the same files for a made-up crypto exchange, each with sample answers to try `check` without a key.

[`examples/weekly-check.yml`](../examples/weekly-check.yml) is a GitHub Actions workflow that does this
every Monday and keeps the report as a download on the run. Copy it into `.github/workflows/` in your
own repository, add your facts and questions, and add your keys as repository secrets.

The page's **Download automatic check kit** button does this for you: the zip holds your facts, your
questions and the same workflow, set to run every month (or every week, if you chose that), with a
short README on adding your keys.

## Roadmap

- A fresh blind set written by a new reviewer for each release.
- A real run with every release: the same questions put to ChatGPT, Claude and Gemini on fresh answers.
- Risk per product, so a bank's savings answers and its investment answers are checked differently.
- More restrictions: "only for business accounts", "only in some countries".
- Answers in more languages, starting with the ones the financial layer already covers.
- A Chrome extension that checks an answer in place on the assistant's own page.
- A Model Context Protocol (MCP) server, so an assistant can check its own draft against your facts.
- More regulators and protection schemes in the financial layer.
