# LoanLens

**Live site: [loanlens.deadlymind.com](https://loanlens.deadlymind.com)**

A free loan and mortgage calculator with a full amortization schedule that runs entirely in the browser. There is no backend, database, authentication, analytics or paid API: every figure is worked out on the user's device, and nothing they type is sent anywhere.

LoanLens describes arithmetic only. Its results are estimates for illustration and are not financial advice, an offer of credit or a lender's quote, and the app makes no recommendation about what to borrow or which product to choose.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/loanlens/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

- **Inputs**: loan amount, or price and down payment (as an amount or a percentage); annual interest rate; term in years and months; start date; payment frequency (monthly, semi-monthly, bi-weekly, weekly, quarterly); compounding (same as the payments, or monthly, quarterly, semi-annual, annual or daily, including the semi-annual convention used for Canadian mortgages).
- **Repayment types**: standard level payments, interest-only for a period and then level payments, or fixed principal with declining payments.
- **Solve for**: the payment from amount, rate and term; the amount a payment repays; the term a payment needs; or the rate from amount, payment and term (found by bisection).
- **Costs**: up-front fees (paid at the start or added to the loan), a recurring loan fee, property tax, insurance and other periodic charges, all shown separately from principal and interest.
- **Effective annual cost**: an estimate of the yearly cost with fees included, with the method explained next to the figure.
- **Extra payments**: an extra amount with every payment, an annual extra in a chosen month, and dated lump sums, with the time and interest saved against the same loan without extras.
- **Rate changes**: a schedule of future rates for adjustable or renewing loans, and a table of what each change does to the payment.
- **Results**: payment, total interest, total cost, payoff date and interest-to-principal ratio.
- **Charts**: balance over time, principal against interest (stacked, by year or by payment) and cumulative interest. Each has a data table view, a hover tooltip and arrow-key access.
- **Amortization schedule**: every payment with date, payment, principal, interest, extra, fees and balance; a yearly roll-up; a virtualised list for long schedules; the last payment adjusted so the balance ends at exactly zero.
- **Compare**: up to four scenarios side by side, with differences from the first scenario shaded and measured, plus a combined balance chart.
- **Currency and number format**: choose a symbol and how numbers are written (display only, no exchange rates). Currencies with no minor unit (yen) or three decimals (Kuwaiti dinar) are handled.
- **Export and sharing**: CSV, Excel (`.xlsx` with schedule, yearly roll-up and summary sheets), a print-friendly report, a share link that carries the scenarios in the URL, and scenarios saved in `localStorage`.
- **Plain-language help**: explanations beside the inputs and a "Terms explained" tab with a glossary and the calculation method.
- **Pages and SEO**: landing page, FAQ (with FAQPage JSON-LD), privacy policy, light and dark mode, Open Graph image, `sitemap.xml`, `robots.txt` and a web manifest.

## How the numbers are worked out

- **Whole minor units.** Every amount is an integer number of minor units (cents, pence, yen). Balances only change by adding and subtracting those integers, so floating-point error cannot build up over a schedule.
- **Rounding rule.** Any result with a fraction of a minor unit (a period's interest, a level payment) is rounded half up to the nearest minor unit.
- **Level payment.** `P × i ÷ (1 − (1 + i)^−n)`, where `i` is the rate per payment period and `n` the number of payments.
- **Rate per period.** With "same as payments" compounding, `i = r ÷ n`. Otherwise `i = (1 + r ÷ m)^(m ÷ n) − 1` for `m` compounding periods and `n` payments a year.
- **Final payment.** Whatever clears the remaining balance exactly, so it is usually a little more or less than the others.
- **Extra payments** reduce the balance on a payment date and never lower the regular payment. When the payment is recalculated (at a rate change, or when an interest-only period ends) it is based on the balance the loan would have had without extras, so extras always shorten the loan.
- **Rate changes** apply from the first payment period that starts on or after their date.
- **Effective annual cost.** The per-period rate `j` at which all payments, extra payments and recurring loan fees are worth exactly the money received (principal minus up-front fees), reported as `(1 + j)^n − 1` and as `j × n`. Periods are treated as equally long; tax, insurance and other charges are excluded. It is an estimate, not a regulated APR.
- **Dates.** The first payment is one period after the start date. Monthly and quarterly dates keep the day of the month where it exists; semi-monthly payments fall on the start day and 15 days later; weekly and bi-weekly payments are 7 and 14 days apart.

### Tests

`npm test` runs the unit tests (Vitest) for the engine, solver, sharing and export code. They check published and hand-worked figures, including:

| Loan | Expected |
| --- | --- |
| 200,000 at 6% over 30 years, monthly | 1,199.10 per month; interest 1,000.00 then 999.00; balance 186,108.80 after 5 years |
| 100,000 at 5% over 15 years, monthly | 790.79 |
| 250,000 at 4.5% and 300,000 at 7% over 30 years | 1,266.71 and 1,995.91 |
| 200,000 at 6% over 30 years, semi-monthly / bi-weekly / weekly / quarterly | 599.28 / 553.17 / 276.53 / 3,603.70 |
| 100,000 at 6% compounded semi-annually over 25 years | 639.81 |
| 200,000 at 6%, interest-only for 5 of 30 years | 1,000.00, then 1,288.60 |
| 120,000 at 6% over 10 years, fixed principal | 1,600.00 falling to 1,005.00; 36,300.00 interest |
| 1,000 at 12% over 3 months | 340.02, 340.02, 340.03 (final payment adjusted) |

Every schedule in the tests is also checked for consistency: each row's interest equals the rounded balance times the period rate, payment equals principal plus interest, and the balance ends at exactly zero.

## Tech stack

Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · Lucide icons · next-themes · Sonner · fflate (for writing `.xlsx` files) · Vitest

The charts are plain SVG and the XLSX writer is a small module in this repository, so there is no charting or spreadsheet dependency.

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000, or go straight to http://localhost:3000/calculator/.

### Scripts

| Script              | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Starts the development server                                        |
| `npm run build`     | Builds the static site into `out/` (then runs `scripts/fix-export.mjs`) |
| `npm start`         | Serves `out/` locally (runs `npx serve`)                             |
| `npm run lint`      | Runs ESLint                                                          |
| `npm run typecheck` | Generates route types and runs `tsc --noEmit`                        |
| `npm test`          | Runs the unit tests                                                  |
| `npm run check`     | Runs lint, type check, tests and build together                      |

`scripts/fix-export.mjs` runs after every build. Next.js 16.5.3 writes the per-segment prefetch files of a static export into nested folders when it is built on Windows, which breaks in-site link navigation; the script renames them to the names the browser asks for. It does nothing on macOS and Linux.

`node scripts/make-assets.mjs` regenerates the Open Graph image (`public/og.png`).

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://loanlens.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/calculator/` maps to `/calculator/index.html`), so no rewrites are needed.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/loanlens`, add `basePath: "/loanlens"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update the absolute asset paths in `src/app/manifest.ts` and the sitemap link in `src/components/site/site-footer.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

## Project structure

```
src/
  app/
    (site)/               Landing page, calculator, FAQ and privacy (shared header and footer)
    layout.tsx            Root layout, metadata, fonts, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    calculator/           Workspace: inputs, overview, charts, schedule, compare, print report
    site/                 Header, footer, logo, theme toggle
    ui/                   shadcn/ui components
  lib/
    loan/
      money.ts            Minor-unit helpers and the rounding rule
      dates.ts            ISO date arithmetic and payment dates for each frequency
      engine.ts           Period rate, level payment, schedule builder, yearly roll-up, effective cost
      solve.ts            Solve for amount, term and rate
      scenario.ts         The form model, validation, summary, share-link encoding
      format.ts           Currency, number and date formatting; number parsing
      export.ts, xlsx.ts  CSV and XLSX export
      *.test.ts           Unit tests
    faq.ts, terms.ts      FAQ and glossary text
scripts/
  fix-export.mjs          Post-build fix for static exports built on Windows
  make-assets.mjs         Generates public/og.png
public/og.png             Open Graph image
```

The engine is pure TypeScript with no DOM access: `resolve(scenario, digits)` turns the form into a `LoanSpec`, `buildSchedule(spec)` returns the rows, totals and rate-change events, and everything on screen, in the exports and in the print report is read from that one result.

## Privacy

Nothing a user enters is sent anywhere. The app is static HTML, CSS and JavaScript. Three things are kept in `localStorage` on the user's device: the light or dark theme preference, the current session (open scenarios, currency and number format) and any scenarios saved with the Save button. A share link holds the scenarios' numbers in the URL itself; nothing is uploaded to create it.

## Limitations

- Results are estimates. Real lenders differ in how they round, count days, date payments and apply extra payments, so figures can be off by small amounts from a lender's own schedule.
- Interest is charged per payment period at a fixed period rate. Daily interest accrual on actual calendar days (and so the effect of a late or early payment within a period) is not modelled.
- The effective annual cost is an estimate that treats periods as equally long. It is not a regulated APR, APRC or comparison rate.
- After a rate change the payment is recalculated from the balance the loan would have had without extra payments. Loans that recast the payment from the actual balance will show a lower payment and a later payoff than LoanLens does.
- Semi-monthly payments are dated on the start day and 15 days later, and bi-weekly loans always have 26 payments a year; "accelerated" bi-weekly plans (half the monthly payment every two weeks) can be modelled by solving for the term with that payment.
- Terms are limited to 60 years and each scenario to 20 lump sums and 20 rate changes.
- No currency conversion: choosing a currency changes the symbol and decimal places only.
