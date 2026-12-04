# Results

How AnswerProof is tested, what each test set found, and what changed because of it. `npm run bench`
runs the practice set, `npx tsx scripts/bench.ts holdout`, `blind` and `blind2` run the others, and
each writes its summary results to `bench/results-<set>.json`.

## How the score works

Each test answer is written about one of the five sample brands, with an answer key: every planted
problem, the check that should find it and the words it sits in. A planted problem counts as caught
when a finding from that check covers those words. A missing risk warning is about the whole answer,
so it counts as caught when the answer gets a missing-risk finding anywhere. Any finding that matches
nothing in the key is a false alarm. Clean answers, with nothing planted, are there to catch false
alarms.

## The four sets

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

| Caught | False alarms | Clean answers with any finding |
| --- | --- | --- |
| 21 of 21 | 0 | 0 of 9 |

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

| Caught | False alarms | Clean answers with any finding |
| --- | --- | --- |
| 26 of 26 | 0 | 0 of 12 |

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
false alarms. None of the blind answers or their key were edited.

Because the checks were improved using the blind answers, this score is no longer a blind number. The
set is kept as a permanent test.

### Second blind set (`bench/blind2.json`)

50 answers, 18 of them clean, written on 4 December 2026 by a new reviewer who saw only the five
brands' fact sheets, never the checks or the other sets. The answers use the formats assistants use,
and the problems were worded to be hard to match: numbers in words, prices per year instead of per
month, paraphrased plan names and indirect claims.

| Caught | False alarms | Clean answers with any finding |
| --- | --- | --- |
| 45 of 45 | 0 | 0 of 18 |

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
were edited. After every change the other three sets still scored 100% with no false alarms.

The checks were improved using these answers, so this set is no longer blind either. It is kept as a
permanent test.

## Real answers from three real assistants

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
named only in the column heading, is not read yet, so tables are worth a look by hand.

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
After every change the other sets still scored 100% with no false alarms.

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

AnswerProof now tries the usual other ways of writing products, places and numbers on its own, reads
numbers written in words, and checks when a payments app, exchange or investment firm is called a bank.
A product the brand does not offer, and a wrong or old price, fee, rate or limit, are now must-fix
rather than should-fix. A clean answer no longer gets a green tick: it says "nothing flagged against
your facts", because a miss would look the same.

These cases are now tests, so they are no longer blind. After the changes the practice, held-back and
blind sets still score 100% with no false alarms, and the 29 real answers give no new false alarms.

## What these numbers do not show

- **Real answers.** Apart from the 29 real answers above, every test answer was written for the test,
  about made-up brands. Real assistants phrase things in ways no test set covers.
- **Your facts.** The checks are only as good as the fact sheet. A fact that is missing or out of date
  cannot be checked.
- **Tables.** A figure in a table cell, with the brand named only in a heading, is not read yet.
- **Meaning.** The checks read wording, not meaning. An answer that implies something wrong without
  saying it will pass.
- **Size.** 160 answers in total is small. Treat the percentages as a direction, not a guarantee.
