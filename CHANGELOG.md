# Changelog

Releases are tagged on GitHub. This list is written from the tags and the commit history. Dates are 2026.

## Unreleased

Changes on the main branch since v0.2.0, from 4 December to 6 December. Nothing here is in a tagged release yet, so the example workflow and the downloadable kit, which build v0.2.0, do not have it.

- Reads answers by structure: tables cell by cell, plan sections, periods and units, plan cards and FAQ answers.
- Reads more kinds of claim: fees and team totals worked out in money, plan gates, denials, protection limits, places left out, regional prices, promises about the future.
- Reads comparison tables of two plans or styles by the column each figure sits in, total rows only against a published total, and a yearly sum against twelve months of the yearly price. Balances, taxes, add-ons, the next band's rate and app store prices are no longer read as the brand's charge.
- Lines no fact covers are handed back as "Not checked" on the page and in the command line output.
- Fix the source: finds the line on your own page that says something different, drafts a line to put there and re-tests the page before and after.
- Five readers who push back on the report.
- A re-worded run of each test set, for answers where a change is possible, so a rule that only matches one phrasing shows up. Reviewer sets renamed, and the benchmark now gates CI.
- A 30 second before and after at the top of the README, test and licence badges, and a plainer account of what was tested.
- Command line: `--fail-on` accepts only high, medium or low, other bad options stop the run with exit code 2, and checking zero answers exits 2 instead of passing.
- The page has a Clear all data button, a short list of words used, and a "Not read into your facts" list after filling facts from a pasted page.
- README and results: the numbering of test sets and real-answer rounds is one scheme, and the number of re-worded versions is stated as it is.
- Licence field in package.json is now the SPDX id for PolyForm Shield. Contributions now use a Developer Certificate of Origin sign-off.
- Added SECURITY.md, CODE_OF_CONDUCT.md and this file.
- A denied fee ("never charged 1%"), a restated question and a quoted claim that the answer rebuts are no longer read as claims.
- A misspelled brand name, a misspelled "percent", hidden characters and full-width digits no longer hide a wrong fee.
- An empty answer is handed back as not checked, and the same card repeated through a long answer is shown once.
- Asking with your own key now uses gpt-6.1-terra and gemini-3.8-flash by default, since gpt-5-mini shuts down on 11 December and Gemini 2.5 Flash is closed to new users. You can still type any model.

## v0.2.0 (4 December)

The first release under the name FairAnswer. The tool was renamed, with a new logo and colours.

- A headline score and a scorecard image for slides.
- Download an automatic check kit: the facts, the questions and a monthly or weekly GitHub workflow.
- Each brand's checks are kept in the browser, last time's questions can be asked again, and the page shows what changed since the last check.
- Ask each question in ChatGPT, Claude or Perplexity in one click, paste answers back, and split a combined reply.
- Search the web first when asking with your own key.
- Fill the facts in from a pasted pricing page.
- An optional full check that reads for meaning with your own key, and reviews what the quick check flagged.
- Reading settings with an easy-reading font and calm colours.
- A second blind set of 50 answers, and every set reported as it stands.
- Checks on real answers from three assistants, and fixes for the false alarms they showed.
- Many fixes from review rounds on reading prices, markets, regulators, protection limits and risky claims.

## v0.1.0 (3 December)

The first tagged version, then named AnswerProof.

- The checking engine and the benchmark.
- The demo page, the Word report, spreadsheet and FAQ exports, and the command line tool.
- The README, results and contributing guide.
- Fixes from the first four review rounds, the plan restriction checks, and live assistant answers.
