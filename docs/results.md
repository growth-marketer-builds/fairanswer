# Results

Every benchmark run that matters, including the ones that went badly. `npm run bench` runs the
practice set, `npx tsx scripts/bench.ts holdout` and `npx tsx scripts/bench.ts blind` run the others,
and each writes its summary results to `bench/results-<set>.json`.

## How the score works

Each test answer is written about one of the five sample brands, with an answer key: every planted
problem, the check that should find it and the words it sits in. A planted problem counts as caught
when a finding from that check covers those words. A missing risk warning is about the whole answer,
so it counts as caught when the answer gets a missing-risk finding anywhere. Any finding that matches
nothing in the key is a false alarm. Clean answers, with nothing planted, are there to catch false
alarms.

## The three sets

### Practice set (`bench/cases.ts`)

56 answers, 21 of them clean. Written by the maintainer while building the checks, so it shows the
checks do what they were built to do and nothing more.

| Run | Caught | False alarms |
| --- | --- | --- |
| Current | 55 of 55 | 0 |

**Answer key correction:** "approved by the FCA" was planted only as a regulation problem. It is also
a claim that a regulator endorses the firm, which the risky-claims check rightly flags, so it was added
to the key as a second planted problem.

**Answer key correction:** once a single product could be marked as one where customers can lose
money, an answer praising the bank's Stocks and Shares ISA with no warning rightly got a missing-risk
finding. It was added to the key.

**Answer key correction:** once "one of the safest" was recognised as a safety claim, it was found in an
answer that called Kestrova "one of the safest places to buy crypto". The key had only the regulation
problem in that answer, so the safety claim was added. With all three corrections the total went from
52 to 55.

### Held-back set (`bench/holdout.ts`)

24 answers, 9 of them clean. Written by the maintainer after the checks were built, in the formats
assistants really use: bullet lists, bold, headings, hedges and links. Run once before any change.

| Run | Caught | False alarms | Clean answers with any finding |
| --- | --- | --- | --- |
| First run (`results-holdout-first-run.json`) | 15 of 19 | 4 | 1 of 9 |
| Current | 21 of 21 | 0 | 0 of 9 |

**Answer key correction:** in "you will not lose a penny", the key had only the insurance claim. "Will
not lose" is also a no-risk claim, so it was added.

**Answer key correction:** a list of the bank's products that includes the Stocks and Shares ISA with no
risk warning now gets a missing-risk finding, for the same reason as on the practice set. With both
corrections the total went from 19 to 21.

The checks were improved using these answers, so this set is no longer blind.

### Blind set (`bench/blind.ts`)

30 answers, 12 of them clean, written by a separate reviewer, a fresh Claude session with no access to
the code, given only the five brands' fact sheets and asked to write answers the way assistants write them, with problems planted and a key. The
reviewer never saw the checks or the other test sets.

| Run | Caught | False alarms | Clean answers with any finding |
| --- | --- | --- | --- |
| **First run** (`results-blind-first-run.json`) | **17 of 26 (65%)** | **6** | 1 of 12 |
| Current | 26 of 26 (100%) | 0 | 0 of 12 |

First run by check:

| Check | Planted | Caught | False alarms |
| --- | --- | --- | --- |
| Figures | 4 | 4 | 0 |
| Markets | 3 | 2 | 0 |
| Missed brand | 2 | 2 | 0 |
| Missing risk | 2 | 0 | 2 |
| Products | 6 | 3 | 3 |
| Protection | 2 | 2 | 1 |
| Regulation | 2 | 1 | 0 |
| Risky claims | 3 | 1 | 0 |
| Dated answer ("as of my last update") | 2 | 2 | 0 |

**What went wrong, and what changed:**

1. **Missing risk, 0 of 2 with 2 false alarms.** Both warnings were found, but the scorer of the time
   matched them to one sentence, and the reviewer had marked a different sentence. The scorer now
   counts a missing warning anywhere in the answer, because it is about the whole answer. This is a
   change to the scorer, not the checks, and it alone accounts for 2 catches and 2 false alarms.
2. **Products, 3 of 6 with 3 false alarms.** "Not the free plan" was read as saying the brand offers a
   free plan, and one wrong product could be reported more than once. A product claim now needs a
   verb that says the brand offers it ("offers", "has", "includes", "comes with", "lacks" and others),
   and each product is reported once per answer.
3. **Markets, risky claims and regulation.** Wording such as "welcomes expats", "a safe and reputable
   exchange" and "your pension will grow steadily" was not recognised. The word lists were
   widened, and "rather than" and "instead of" now count as negation.
4. **Protection, 1 false alarm.** An accurate line saying the protection "does not cover losses from your
   investments falling in value" was read as saying the firm is not covered at all. A line about
   investment losses is now treated as a risk warning, not a denial of protection.
5. **Products, the last miss.** "Gantt charts are only available on paid plans", for a brand that
   includes them on every plan, was missed because the product check read only offered or not offered.
   A product can now be marked as on every plan, and "only on paid plans", "needs a paid plan" and "not
   included on the free plan" are flagged for it.

Every change was made as a general rule, then checked against the practice and held-back sets for new
false alarms. None of the blind answers or their key were edited.

Because the checks were improved using the blind answers, the current blind score is no longer a blind
number. The first run is the one to quote. A fresh blind set, from a new reviewer, comes with each
release.

## Real answers from a real assistant

The sets above use made-up brands, so in December 2026 the checks were run on real answers. Six
customer questions were put to Gemini about five well-known UK firms: a digital bank, a crypto
exchange, a payments app, an investment platform and a project management app. The fact sheet for
each came from that firm's own website, checked on 3 December 2026. The firms are not named here,
because the point is how the checks read real answers, not what one assistant said about one firm.
Every finding was then labelled by hand.

| | Before the changes | After |
| --- | --- | --- |
| Real problems caught | 1 | 1 |
| Judgement calls, shown as to check | 1 | 1 |
| False alarms | 7 | 0 |

**What it caught.** Asked whether the crypto exchange was safe for beginners, the answer called it
"one of the safest" exchanges. Crypto has no deposit protection in the UK, so that is a must fix.

**The judgement call.** The payments app answer used the word "low-risk", in an answer that also
explained what could go wrong. That is now shown as something to check, not a must fix.

**Visibility.** Asked for the best project management tool for a small team, the answer named the
project management app third, behind two rivals.

**What the first run got wrong, and what changed.** Real answers do things no test answer did, and
seven false alarms came from five of them:

1. **Headings.** "Your Money Is Protected" was read as a claim. A short line on its own with no full
   stop is now read as a heading.
2. **Part cover.** The payments app is not covered by deposit protection, but its investment arm is.
   Two correct sentences about the investment arm were flagged. A protection row can now name the part
   of the business it covers.
3. **Fair wording about protection.** "Here is how your money is protected" and "protected, though not
   through deposit insurance" were read as safety claims. Both are now read as fair.
4. **Worked-out fees.** "An effective platform fee of 0.96%" on a small balance was read as a wrong
   fee. Figures an answer works out itself are now left alone.
5. **Costs that are not the fee.** Fund trading costs were read as the platform fee. A figure is now
   only checked in a sentence that is about the brand itself.

Assistants also answered in ways the checks did not know before: asking the customer a question back,
reporting what they searched for, saying they could not find the brand, warning it might be a scam,
and swapping in a company with a similar name. Each now has a check or is read as no claim, with tests.
After every change the practice, held-back and blind sets still scored 100% with no false alarms.

Six answers from one assistant is a start, not proof. The next run puts the same questions to
ChatGPT and Claude, twice each, because the same assistant can answer the same question differently.

## What these numbers do not show

- **Real answers.** Apart from the six real answers above, every test answer was written for the
  test, about made-up brands. Real assistants phrase things in ways no test set covers.
- **Your facts.** The checks are only as good as the fact sheet. A fact that is missing or out of date
  cannot be checked.
- **Meaning.** The checks read wording, not meaning. An answer that implies something wrong without
  saying it will pass.
- **Size.** 110 answers in total is small. Treat the percentages as a direction, not a guarantee.
