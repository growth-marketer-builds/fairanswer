# Contributing

Thank you for helping. The most useful contributions are test answers written by someone other than
the maintainer, and real wording that FairAnswer missed or flagged by mistake.

## Reporting a miss or a false alarm

Open a discussion with the answer, the facts it should be checked against and what you expected. Use
a made-up brand name if the real one is private.

## Adding test answers

Add a case to a file in `bench/` with the brand, the question, the answer and the answer key: every
planted problem, the check that should find it and the words it sits in. Use the five sample brands in
`src/samples/brands.ts`, or add a new made-up one. Clean answers with nothing planted are just as
useful, because they measure false alarms. Never edit the answers in a set to fit the checks; add a new set instead.

## Changing a check

1. Write a test in `tests/` that shows the problem, and one that shows the same words used correctly
   ("does not offer", "is not protected").
2. Make the change as a general rule, not a fix for one sentence.
3. Run `npm run format`, then `npm test`, `npm run lint` and `npm run bench:all`, which runs all four regression sets as
   written and re-worded. `npm run lint` also checks the code is formatted with Prettier. A change that adds a false
   alarm anywhere does not ship.
4. Run `npm run check:demo` if you changed the demo page. It needs Playwright with Chromium.

## House style

Plain, warm and specific. No em dashes, no hype words, and never say an answer is "correct" or
"compliant": FairAnswer says "nothing flagged against your facts". `npm run lint` checks this.

## Before you push

Run `npm run scan`. It blocks keys, tokens, personal emails and phone numbers. Never put real brand
names, real people, contact details or anyone's private information in a sample, a test or an answer.
Sample answers are labelled Assistant A, B and C and never attributed to a real product.

## Licence of contributions

FairAnswer is released under the PolyForm Shield License 1.0.0. Your contribution is under the same licence.
Sign off every commit to say you wrote it or have the right to submit it, under the
[Developer Certificate of Origin](https://developercertificate.org/). Add a line to the commit message:

```
Signed-off-by: Your Name <you@example.com>
```

`git commit -s` adds it for you.
