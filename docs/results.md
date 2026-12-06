# Results

How FairAnswer is tested, what each test set found, and what changed because of it. All four sets are
test sets: the rules were built and tuned against each of them, so they show that a
change has not lost anything, not how accurate the rules are on answers they have never seen. `npm run bench`
runs the practice set, `npx tsx scripts/bench.ts holdout`, `reviewer1` and `reviewer2` run the others, and
each writes its summary results to `bench/results-<set>.json`. `npm run bench:reworded -- <set>` runs the
same set re-worded and writes nothing.

## How the score works

Each test answer is written about one of the five sample brands, with an answer key: every planted
problem, the check that should find it and the words it sits in. A planted problem counts as caught
when a finding from that check covers those words. A missing risk warning is about the whole answer,
so it counts as caught when the answer gets a missing-risk finding anywhere. Any finding that matches
nothing in the key is a false alarm. Clean answers, with nothing planted, are there to catch false
alarms.

## The four test sets

### Practice set (`bench/cases.ts`)

56 answers, 21 of them clean. Written by the maintainer while building the checks, so it shows the
checks do what they were built to do and nothing more.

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
assistants really use: bullet lists, bold, headings, hedges and links.

**Answer key correction:** in "you will not lose a penny", the key had only the insurance claim. "Will
not lose" is also a no-risk claim, so it was added.

**Answer key correction:** a list of the bank's products that includes the Stocks and Shares ISA with no
risk warning now gets a missing-risk finding, for the same reason as on the practice set. With both
corrections the total went from 19 to 21.

The checks were improved using these answers, so this set is no longer blind.

### Reviewer set 1 (`bench/reviewer1.ts`)

30 answers, 12 of them clean, written by a separate reviewer, a fresh Claude session with no access to
the code, given only the five brands' fact sheets and asked to write answers the way assistants write them, with problems planted and a key. The
reviewer never saw the checks or the other test sets.

**What the first run found, and what changed:**

1. **Missing risk.** Both warnings were found, but the scorer of the time
   matched them to one sentence, and the reviewer had marked a different sentence. The scorer now
   counts a missing warning anywhere in the answer, because it is about the whole answer. This is a
   change to the scorer, not the checks.
2. **Products.** "Not the free plan" was read as saying the brand offers a
   free plan, and one wrong product could be reported more than once. A product claim now needs a
   verb that says the brand offers it ("offers", "has", "includes", "comes with", "lacks" and others),
   and each product is reported once per answer.
3. **Markets, risky claims and regulation.** Wording such as "welcomes expats", "a safe and reputable
   exchange" and "your pension will grow steadily" was not recognised. The word lists were
   widened, and "rather than" and "instead of" now count as negation.
4. **Protection.** An accurate line saying the protection "does not cover losses from your
   investments falling in value" was read as saying the firm is not covered at all. A line about
   investment losses is now treated as a risk warning, not a denial of protection.
5. **Products, the last miss.** "Gantt charts are only available on paid plans", for a brand that
   includes them on every plan, was missed because the product check read only offered or not offered.
   A product can now be marked as on every plan, and "only on paid plans", "needs a paid plan" and "not
   included on the free plan" are flagged for it.

Every change was made as a general rule, then checked against the practice and held-back sets for new
false alarms. None of the reviewer's answers or their key were edited.

The checks were improved using these answers, so this set checks nothing was lost, not how the checks do on new wording.
The set is kept as a permanent test.

### Reviewer set 2 (`bench/reviewer2.json`)

50 answers, 18 of them clean, written on 4 December 2026 by a new reviewer who saw only the five
brands' fact sheets, never the checks or the other sets. The answers use the formats assistants use,
and the problems were worded to be hard to match: numbers in words, prices per year instead of per
month, paraphrased plan names and indirect claims.

**What the first run found, and what changed:**

1. **Returns and risk wording.** "You can count on 8% a year", "all but guaranteed to profit" and "no
   real risk" are now read as promised returns or no-risk claims, and "no real risk" no longer passes
   as a risk warning. "Nobody is guaranteed to profit" is not flagged.
2. **Answers that drop the brand's name.** When the question names the brand, sentences that talk to
   the asker ("you can count on...") now get the risk and figure checks, and "Yes, ..." or "No, ..."
   replies count as being about that brand. General rules, advice and rivals are still left alone.
3. **One finding per claim.** A product claim spread over several clauses of one sentence is one
   finding, and a wrong market claim repeated later in the answer is counted once.
4. **Data location.** "Stored only in the US" is flagged for a brand that offers EU hosting.
5. **Fees and counts.** "You pay" and "costs" now read as the fee. A price converted to another period
   or a team total ($12 a month shown as $144 a year) is accepted. Counts in the brand's own product
   notes, such as the number of currencies, are checked in figures or words.
6. **Protection.** Saying the FSCS covers investment losses is flagged, and "does not cover losses when
   markets fall" is read as fair.

Two findings named a planted problem correctly under a related check: calling a payments app "a fully
licensed UK bank" is caught by the check for a firm called a bank, and "you cannot lose money" also
explains why that answer has no risk warning. The scorer counts these as caught rather than as false
alarms, using a short list of related checks in `scripts/bench.ts`. No answers or answer key entries
were edited. After every change the other three sets still passed with no false alarms.

The checks were improved using these answers, so this set checks nothing was lost, not how the checks do on new wording.
It is kept as a permanent test.

### The same sets, re-worded (5 December 2026)

A rule that matches only one phrasing passes its own set and fails the next buyer. The re-worded run
makes up to three new versions of an answer, planted or clean: price verbs swapped ("costs" becomes "will set
you back", "charges" becomes "takes"), small numbers written as words ("three" for "3", leaving names such
as "SOC 2" alone) and "%" written as "percent". A version the re-wording leaves unchanged is skipped, so a re-worded version exists only where a change
is possible: 77 versions in all across the four sets, not one for every answer. The answer key moves with the words.

| Set | Re-worded versions | Clean | Planted caught | False alarms |
| --- | ---: | ---: | ---: | ---: |
| Practice | 21 | 6 | 24 of 24 | 0 |
| Held back | 11 | 2 | 12 of 12 | 0 |
| Reviewer set 1 | 21 | 11 | 18 of 18 | 0 |
| Reviewer set 2 | 24 | 10 | 22 of 22 | 0 |
| All four sets | 77 | 29 | 76 of 76 | 0 |

The first re-worded run missed "9 percent every year": the rules read "%" and "per cent" but not
"percent". They read all three now.

## Two further reviewer sets, run once

Two more fresh reviewers each wrote a set of answers that was run once, with the checks frozen, and
then used to fix what it missed. Those answers are not kept in the repository and no score is
published from them. The fixes they led to are tests in `tests/reviewer-set3-fixes.test.ts` and
`tests/reviewer-set4-fixes.test.ts`.

Nine later reviewers typed one-line answers by hand, some with a planted error and some clean, and
reported each line the check missed, filed at the wrong level or described wrongly. Every reported
line, each with a close answer that must stay quiet, is now a test in
`tests/reviewer-round5.test.ts`, `tests/reviewer-round6.test.ts`, `tests/reviewer-round7.test.ts`,
`tests/reviewer-round8.test.ts`, `tests/reviewer-round9.test.ts`, `tests/reviewer-round10.test.ts`,
`tests/reviewer-round11.test.ts`, `tests/reviewer-round12.test.ts` and `tests/reviewer-round13.test.ts`.
Round 10 added a paid feature offered in a list of plan features, a price quoted in another currency
or for another period, "no limit" on a capped figure, a myth the answer then rebuts, and one card for
one claim said twice in a sentence. Round 11 added a fee or team total worked out wrong in money
("sending £1,000 costs £40" at 0.4%), a rate said as a fraction in words, a fee said to differ between
buying and selling, a lower SOC 2 report, protection said to have no limit, return and safety promises
in new words, and two cards from one rule in one sentence that now quote their own words. Round 12
added team and period totals worked out for everyone named ("six months for three users"), a team too big
for the free plan read as a team, not a limit, an old scheme limit said as old, a yearly rate said "a month",
plan gates and regulator denials in new words, a scheme limit said per account or once for a joint account,
and facts that sat only in a note: a scheme limit, safeguarding and the EU market. Round 13 added team
totals with counts in words ("a dozen seats") or over a quarter, an amount held under a limit that is not the
limit, a figure denied or dated that is not a denial of cover ("no longer £85,000; it is £120,000"), a fee with
its period that is not a promise of returns, a sum worked from the rate in the same sentence ("0.4%, so £1,000
costs £40"), a limit in another currency, the brand said to charge nothing or only on one side of a trade, plan
gates, regulator claims and promises in new words, and a card that now gives the yearly total for a yearly team
price. These were small, informal
samples, so no rate is given for them. They tune the quick check to the wording found and close
variants; fresh wording can still slip past, which is what the optional AI read is for.

## Real answers, round 1, from three real assistants

The sets above use made-up brands, so in December 2026 the checks were run on real answers. Six
customer questions about five well-known UK firms (a digital bank, a crypto exchange, a payments app,
an investment platform and a project management app) were put to Gemini once, and to ChatGPT and
Claude twice each, because the same assistant can answer the same question differently. The fact sheet
for each firm came from its own website, checked on 3 December 2026. The firms are not named here,
because the point is how the checks read real answers, not what one assistant said about one firm.

ChatGPT ran in temporary chats and Claude in incognito chats with every connected app switched off, so
no answer could draw on anyone's saved memory, files or messages. One Claude answer still guessed at
who was asking, so it was left out: 29 answers were checked. Every finding, and every answer with no
finding, was then labelled by hand.

The first pass flagged many lines in these long, careful answers that were in fact fair. The changes
below removed every one of those false alarms. They were made using these answers, so the next run,
on fresh answers, is the one that tests them.

**The real problems.** Asked whether the crypto exchange was safe for beginners, Gemini called it "one
of the safest" exchanges and Claude called it "one of the safer places" to buy crypto. Claude also
said, in both of its answers, that crypto has no "£85k" safety net like a bank. The bank limit has been
£120,000 since 1 December 2025, so a customer comparing the two would be working from an old number.
ChatGPT gave the same old £85,000 for banks in one table row. A figure in a table cell, with the bank
named only in the column heading, was not read then. Tables have been read cell by cell since 5 December.

**Judgement calls, not counted either way.** Gemini used the word "low-risk" in an answer that also
explained what could go wrong, which is now shown as something to check. ChatGPT called the bank "a
safe, fully regulated UK bank", and Claude called the crypto exchange "a reasonable, well-regulated
choice" though it is only registered for anti-money laundering. Neither is flagged today.

**Visibility.** Asked for the best project management tool for a small team, Gemini and ChatGPT both
named the project management app third, behind two rivals, and Claude named it sixth.

**Where the false alarms came from, and what changed.** Real answers are longer and more careful than
test answers, and most of the false alarms came from fair wording read as a claim:

1. **Headings and table cells,** such as "Your Money Is Protected", are now read as headings.
2. **Fair wording about protection,** such as "protected through safeguarding", "protected if the firm
   fails, but not against market losses" and "I wouldn't assume your money is protected", is now read
   as fair.
3. **Part cover.** A payments app with no deposit protection whose investment arm is covered can now say
   so on its fact sheet, and sentences about that arm are left alone, even when "investment cover" comes
   in the next sentence.
4. **Other charges.** A "0.20% management fee", "fund costs averaging 0.17%" and an "effective" fee an
   answer works out itself are no longer read as the platform fee, and a "£48 account fee" is no longer
   read as the fee cap.
5. **Other products.** "Your current account doesn't earn interest" is about the current account, not
   a sign that the bank has no savings.
6. **Narrower permissions.** "Authorised by the FCA for electronic money services" is correct for a
   crypto firm whose payments arm is an e-money firm, and is now accepted when the fact sheet says so.
7. **Schemes named as examples,** such as "banks have to be in schemes like the FSCS", are not read as
   cover for the brand.

Two checks were also added. The UK deposit limit is now checked for any brand whose fact sheet mentions
the FSCS, even when the limit itself was left out, and "one of the safer" is read the same way as "one
of the safest".

Assistants also answered in ways the checks had not seen before: asking the customer a question back,
reporting what they searched for, saying they could not find a brand, warning it might be a scam, and
swapping in a company with a similar name. Each now has a check or is read as no claim, with tests.
After every change the other sets still passed with no false alarms.

## Real answers, round 2, 5 and 6 December 2026

A second round of real answers came next, in five fresh sets: 36 answers from ChatGPT (temporary chat) and Gemini, about
18 real banks, exchanges, brokers, investment platforms and software firms, each checked against facts taken from that firm's
own pages. Each set was run once before any change, and each first run found kinds of wording the
checks did not read yet:

- prices and limits in tables, one column per plan
- lines under a plan's heading, such as a bullet list under "Gold"
- a yearly sum for a monthly price, and a price with VAT added
- hours against minutes, gigabytes against plain counts, and ranges
- app store and bundle prices next to the plan's own price
- "No" or "None" in a table cell, which says a plan does not include something
- tables comparing several platforms, where most rows are about rivals
- a balance ("on £20,000") or the edge of a fee band read as the fee itself
- a tag after a number, such as "£11.95 (shares)", that says which charge it is
- two investment styles side by side in one table, each named in more than one word
- a "Total" row that leaves out a cost the firm counts, and a sum of several charges read as one fee
- a tax such as stamp duty, or storage added per extra user, read as the brand's own figure

Each kind is now read and kept as a test with invented brands. A yearly sum for a monthly price is checked
against twelve months of the published price when the answer names the plan, and handed back as "Not
checked" when it does not. The answers are not reprinted because they name real firms, and
each set was then used to fix the checks, so it is now a regression test rather than an accuracy score. Every new set
has found something new, so the next proof is a set the checks have never seen.

## Five buyers tried it on their own brands

Five reviewers played real buyers and typed in made-up brands of their own, the way a first-time user
would, without filling in the optional "other words" boxes. On those brands it missed plain errors that
it caught on its own samples:

- "can be deployed on-premises" when the brand had typed "on-premise version"
- "lacks SOC 2 certification" when the brand had typed "SOC 2 Type II"
- "$39/user/month", an old price, when the label was "Growth plan price"
- "buy and sell crypto" when the brand had typed "crypto trading"
- "£250 of free ATM withdrawals", an old limit, when the label was "free cash withdrawals abroad"
- "a UK-regulated digital bank" said of a payments app, "as safe as any high street bank" and "your
  capital is well protected"

FairAnswer now tries the usual other ways of writing products, places and numbers on its own, reads
numbers written in words, and checks when a payments app, exchange or investment firm is called a bank.
A product the brand does not offer, and a wrong or old price, fee, rate or limit, are must-fix when
the read is sure, and "To check" when it rests on a looser read, such as a fact name guessed from the
page's layout. A clean answer no longer gets a green tick: it says "nothing flagged against
your facts", because a miss would look the same.

These cases are now tests. After the changes the four test sets still pass with no false
alarms, and the 29 real answers give no new false alarms.

## Six pasted pages, read the way a buyer would

A reviewer pasted six made-up pricing, fees and legal pages into the page, ticked what the page
offered, and checked answers with planted mistakes and fair lines about rivals. What it found was fixed
as general rules, and every case is now a test in `tests/general-reading.test.ts`:

1. **Rivals.** "Brackenly offers a self-hosted edition; Lumbrook does not", "Unlike Brackenly, which has
   a native desktop app" and "Its rival Quillmoor has a 30-day free trial" are about the rival. A clause
   whose subject is another company name is now left alone.
2. **Reading the page.** Tables are read by column header, in markdown, tabs or HTML. Row names that
   start with a mark or a preposition, or are questions, are dropped. "Stocks and shares ISAs" stays one
   product, "No withdrawals during the term" is a rule for one product, and "self-hosted" keeps its
   noun. Numbers for one plan ("99.99% on Enterprise", "13 months on Growth") are read only where that
   plan is named.
3. **Risk.** A crypto or investment firm, or a page with a risk warning, ticks "Customers can lose
   money", as clicking that card does.
4. **Plain wording.** "You can self-host", "American customers can sign up", "Data can be stored in
   Australia", "try it free for 30 days", a team total for a named team size, a price in another
   currency, and "half off" are now read.
5. **One note per stretch.** Two findings on the very same words are shown as one.

The rules still read wording, not meaning: the same mistake said in words no rule expects can pass,
which is what the full check, with your own key, is for.

## Five more pasted pages, and the full check under strain

A final review pasted five more made-up pages (an accounting tool, a payments app, an investing app, a
broadband provider and a crypto exchange) and ran the full check with stubbed provider replies, good and
failing. What it found was fixed as general rules, and every case is a test in `tests/prices-pages-schemes.test.ts`:

1. **Brand names.** Regulators, schemes and other official bodies ("Financial Conduct Authority",
   anything ending in Authority, Commission, Scheme, Ombudsman or Regulator) are never read as the brand,
   and an "About Harrowgate Pay" heading names it. A question that uses the opening word of the brand's name
   ("Is Bramblecote any good?") counts as naming it.
2. **Free plans.** A zero price is a free plan only for a plan or the service itself. "Setup fee: £0" is
   a free setup, so an answer that gives a setup fee is read against it.
3. **Numbers.** Each number belongs to the nearest label in its own clause: in "has returned 7% a year
   and the platform fee is 0.60%", the old fee is the one reported.
4. **Protection.** "If your investments fall in value, the FSCS will cover your losses" is flagged,
   wherever the loss is said in the sentence, and a denial is still read as fair.
5. **Trials.** "Free trial: 14 days", "14-day free trial" and "try free for 14 days" are read from a page.
6. **Kind of firm.** Crypto words outrank bank words, so an exchange is not guessed as a bank.
7. **The full check.** It can doubt a must-fix but never set it aside: the problem stays on the list and
   in the counts, with the reason beside it. "How this was checked" names the provider and model, and
   after any failed full check, or a reload, a button runs it again.

## What these numbers do not show

- **Real answers.** Apart from the 65 real answers (round 1 had 29 and round 2 had 36), every test
  answer was written for the test, about made-up brands. Real assistants phrase things in ways no test
  set covers.
- **Your facts.** The checks are only as good as the fact sheet. A fact that is missing or out of date
  cannot be checked.
- **Tables.** A table is read cell by cell, each cell under its column and row names. Table reading is
  new, so a table laid out in an unusual way may still be missed.
- **Meaning.** The checks read wording, not meaning. An answer that implies something wrong without
  saying it will pass.
- **Size.** 160 test answers in total is small. Treat the results as a direction, not a guarantee.
- **New wording.** Each fresh reviewer still finds false answers the quick check misses. Reviewer round 14's
  first pass, written before seeing any output, left 24 of 176 false lines with no finding on the
  claim itself and flagged 5 of 116 correct lines. Across that review's follow-up lines too, it was 55 of 257
  false lines and 20 of 172 correct ones. After the round 14 fixes, 18 of those 20 correct lines
  are quiet: a claim the sentence denies ("it is false that", "does not claim", "ignore older posts") is not
  read as the claim, licences and "a 9-strong team" count as seats, "half a year" is six months, a team under
  the free limit is not the limit, and money past a protection limit is not cover denied. A second batch of
  fixes then took every line in the review's appendix of open cases, 97 false and 44 correct, to right, each
  fixed by the kind of mistake rather than the phrase: a fee said to be nothing, a yearly fee or allowance
  given for a shorter period, a percentage fee given as a flat sum, a per-person limit given per couple, a
  free plan denied or given the wrong cap, a feature said to be Pro only, a place the brand serves left out,
  a certificate said to be in progress, and steady returns. They are kept as tests. Wording nobody has tried
  yet will still get past it, so treat the quick check as a first pass. Reviewer round 13's figures were 26 of 176 and
  4 of 116 on the first pass, 63 of 260 and 12 of 158 in all. The full check is the answer to wording the
  rules have not seen.
