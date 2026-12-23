![The LoanLens calculator: a loan said as a sentence on the left, and on the right the mountain it makes, with somebody walking down and a flag on the day it is paid off](.github/screenshot.jpg)

# LoanLens

A loan as a mountain you walk down. Say what you borrow in one sentence, and see how high the interest lies on top of it, what a little extra does to the whole mountain, and on which day you are done.

[Open LoanLens](https://loanlens.deadlymind.com) or look at [the other free tools](https://deadlymind.com/en/loadout).

LoanLens does arithmetic. Its results are no financial advice, no offer of credit and no lender's quote, and it does not recommend what to borrow.

## What it does

- **The mountain is the chart.** Time runs along the ground and the height is what is still to be paid, the loan in blue and the interest in coral on top. Walk along it with the mouse, a finger or the arrow keys to look into any payment.
- **Aim for a day.** Drag the flag at the end, or say when you want to be free of the loan: LoanLens finds the smallest extra payment that does it, to the cent. On a loan you are paying back already, it counts from the next payment. Or say what you can pay, and read off the time, the interest saved, or how large a loan it repays.
- **Four questions.** Payment, amount, time or rate: give three, get the fourth.
- **If rates rise.** One, two and three points more from the day you choose, as a fan of mountains, with the payment or the end giving way.
- **Refinancing.** Whether a new loan pays for its costs, from which payment on, and whether it falls behind again later.
- **What counts.** What one step of each input does to the interest, the largest first.
- **Up to four loans side by side**, in a table and as mountains one behind the other, and as many saved under a name as you like to keep.
- **The details of real loans.** Price and deposit, fees paid or borrowed, tax and insurance, five payment frequencies, six ways to compound (also the Canadian one), interest only at first, equal repayments, rate changes, extras per payment, per year or once.
- **Files.** Excel with every payment, the years and a summary, CSV, payment dates for a calendar with reminders, a report for paper or PDF, and a link that opens the loans somewhere else.
- **Nothing lost.** Work stays on the device, with undo and redo and a key for almost everything (press `?`).

The interface speaks 20 languages, also from right to left, and writes numbers the way you do.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/loanlens/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works.

Loans that are open or saved in the classic design open here as well, as a copy. The classic design keeps its own.

## How the numbers are worked out

- **Whole cents.** Every amount is a whole number of the smallest unit (cents, pence, yen), and balances only change by adding and subtracting those. No floating-point error can build up.
- **Rounding.** Every result with a fraction of a cent, such as the interest of a period or a level payment, is rounded half up to the nearest cent.
- **Level payment.** `P × i ÷ (1 − (1 + i)^−n)`, where `i` is the rate per payment period and `n` the number of payments.
- **Rate per period.** `i = r ÷ n` when interest compounds with the payments. Otherwise `i = (1 + r ÷ m)^(m ÷ n) − 1` for `m` compounding periods and `n` payments a year.
- **Last payment.** Whatever clears the balance exactly, so it is usually a little more or less than the others.
- **Extra payments** reduce the balance on a payment date and never lower the regular payment. When a payment is worked out anew, at a rate change or when an interest-only period ends, it is based on the balance the loan would have had without extras, so extras always end the loan sooner.
- **Rate changes** apply from the first payment period that starts on or after their date. Either the payment is worked out anew or the end moves.
- **Aims.** The extra payment for a certain day is found by halving, to the cent: with one cent less the loan would end later.
- **Refinancing.** Both loans run from the day of the switch. After each payment the interest and fees paid since then are compared, less the cost of the switch.
- **Effective annual cost.** The rate per period at which all payments, extras and recurring fees are worth exactly the money received, compounded over a year. It is an estimate and no regulated APR.
- **Left out.** Every period counts as equally long, no days are counted. Penalties for paying early, taxes, exchange rates and inflation are not in the figures, and tax, insurance and other charges are shown apart from the cost of the loan.

### Checked by another road

The unit tests compare with published figures, with values worked out by hand and with a second way of calculating that shares no code with the app: whole numbers of any length, one plain loop. Loans of every kind, drawn by lot, go through both, payment by payment (`src/lib/loan/random.test.ts`). Among the fixed ones:

| Loan | Expected |
| --- | --- |
| 200,000 at 6% over 30 years, monthly | 1,199.10 a month, 1,200.14 at the end, 231,677.04 interest |
| the same with 200 extra each month | 252 payments, 702.08 at the end, 79,800.86 less interest |
| the same, to be done in 20 years | 233.77 extra; 233.76 would take a month longer |
| 18,500 at 7.9% over 6 years, running since April 2025, to be done by April 2029 | 233.69 extra from January 2027 on, 556.96 at the end, 1,220.11 less interest |
| 200,000 at 6% over 30 years, 7% from the third year on, and what if one point more comes in the fifth while the payment stays | 1,324.81 stays, 521 payments instead of 360, 212,643.97 more interest |
| 200,000 at 6% over 30 years, semi-monthly / bi-weekly / weekly / quarterly | 599.28 / 553.17 / 276.53 / 3,603.70 |
| 100,000 at 6% compounded semi-annually over 25 years | 639.81 |
| 200,000 at 6%, interest only for 5 of 30 years | 1,000.00, then 1,288.60 |
| 120,000 at 6% over 10 years, equal repayments | 1,600.00 falling to 1,005.00, 36,300.00 interest |
| 1,000 at 12% over 3 months | 340.02, 340.02, 340.03 |
| 200,000 without interest over 30 years | 555.56, and 553.96 at the end |

Every schedule is checked as a whole too: each line's interest is the rounded balance times the rate, payment equals interest plus repayment, and the balance ends at exactly zero.

## How it is built

A static Next.js site without a server. The interesting parts have no framework in them:

| Folder | What is in it |
| --- | --- |
| `src/lib/loan/engine.ts`, `solve.ts`, `scenario.ts` | The schedule of a loan, the four questions, and a loan as people describe it |
| `src/lib/loan/aim.ts`, `extra.ts`, `rise.ts`, `refinance.ts`, `sensitivity.ts` | What it takes to be done by a day, extras on a loan that is running, higher rates, a switch, and what counts most |
| `src/lib/loan/mountain.ts` | Turns a schedule into the shape of a mountain, its folds and the scale beside it |
| `src/lib/loan/export.ts`, `xlsx.ts`, `calendar.ts` | The files |
| `src/lib/desk.ts` | The loans on the desk, saved loans, links, and what the classic design has saved |
| `src/components/landscape.tsx` | The mountain on the page, with walker and flag |
| `src/components/desk` | The calculator |
| `src/kit` | Undo, drafts, shortcuts and file handling shared with the other tools |

The digits of Kumbh Sans have different widths, so the figures of a table would not stand below each other. `node scripts/figures.mjs` makes `src/app/figures.woff2` from the font of the last build: its own ten digits, all of one width. Kumbh Sans is under the SIL Open Font License, and so is that file.

## Working on it

Use Node.js 26 and npm 11 or newer.

```sh
npm ci
npm run dev      # http://localhost:3000
npm run check    # lint, types, unit tests and the static build
npm run e2e      # the built site in a browser
```

`npm run build` writes the site to `out/`. Serve that folder at the root of a domain. A push to `main` builds both designs, tries them in a browser and publishes them.

## Privacy

Everything is worked out in the browser. There is no upload, no account and no analytics. Current work and saved loans are kept in the browser's storage and can be cleared on the privacy page. A shared link carries the figures behind the `#`, which browsers do not send to a server. The one cookie there is remembers the design if you change it.
