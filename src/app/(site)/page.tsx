import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  ChartNoAxesCombined,
  Columns4,
  FileSpreadsheet,
  Globe,
  Landmark,
  Link2,
  Lock,
  Percent,
  Receipt,
  Rows3,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  TrendingUpDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { ExampleCard, ExampleSavings, ReferenceRow } from "@/components/site/loan-examples";
import { defaultScenario, encodeShare, resolve, type Resolved, type Scenario } from "@/lib/loan/scenario";
import { siteConfig } from "@/lib/site";

const features = [
  { icon: Rows3, title: "Full amortization schedule", text: "Every payment with its date, principal, interest, extra, fees and remaining balance, plus a year-by-year roll-up." },
  { icon: Target, title: "Solve for any of four numbers", text: "Find the payment, the amount a payment repays, the term a payment needs, or the rate that links the other three." },
  { icon: CalendarClock, title: "Five payment frequencies", text: "Monthly, semi-monthly, bi-weekly, weekly or quarterly, with compounding to match or stated separately." },
  { icon: Landmark, title: "Three repayment types", text: "Standard level payments, interest-only for a period and then level payments, or fixed principal with declining payments." },
  { icon: CalendarPlus, title: "Extra payments", text: "A recurring extra, an annual extra and dated lump sums, with the time and interest saved against the plain schedule." },
  { icon: TrendingUpDown, title: "Rate changes", text: "Schedule future rates for adjustable or renewing loans and see what each change does to the payment." },
  { icon: Receipt, title: "Fees, tax and insurance", text: "Up-front fees (paid or financed), recurring fees, property tax, insurance and other charges, shown apart from principal and interest." },
  { icon: Percent, title: "Effective annual cost", text: "An estimate of the yearly cost with fees folded in, with the method spelled out next to the figure." },
  { icon: Columns4, title: "Compare four scenarios", text: "Put up to four loans side by side with every difference shaded and measured." },
  { icon: ChartNoAxesCombined, title: "Charts with data tables", text: "Balance over time, principal against interest and cumulative interest, each with a table view and keyboard access." },
  { icon: FileSpreadsheet, title: "CSV, Excel and print", text: "Download the schedule as CSV or an .xlsx workbook, or print a clean report and save it as a PDF." },
  { icon: Globe, title: "Your currency and number format", text: "Pick a symbol and how numbers are written. Display only: no exchange rates are involved." },
];

const steps = [
  { icon: SlidersHorizontal, title: "Enter the loan", text: "Amount (or price and down payment), rate, term, start date and how often you pay." },
  { icon: CalendarPlus, title: "Add what applies", text: "Fees, tax and insurance, extra payments and any future rate changes. Skip what does not." },
  { icon: Rows3, title: "Read the schedule", text: "See the payment, the totals and every period. Copy the scenario to compare a variation." },
];

// The examples on this page are worked out by the calculator's own engine when the site is built.
const START = "2027-01-01";
const solved = (scenario: Scenario): Resolved => {
  const out = resolve(scenario, 2);
  if (!out.ok) throw new Error(out.error);
  return out;
};
const base = solved(defaultScenario("30-year example", START));
const extraScenario: Scenario = { ...defaultScenario("With 100 extra a month", START), extraPeriod: 100 };
const withExtra = solved(extraScenario);
const exampleLink = `/calculator/?s=${encodeShare({ scenarios: [base.scenario, extraScenario], currency: "USD", locale: "auto" })}&labels=01`;

/** Reference loans from the unit tests, recalculated here by the same engine. */
const references = [
  { label: "{amount} at {rate} over {years}, monthly", scenario: defaultScenario("", START) },
  { label: "{amount} at {rate} over {years}, monthly", scenario: { ...defaultScenario("", START), amount: 100000, rate: 5, termYears: 15 } },
  { label: "{amount} at {rate} over {years}, bi-weekly", scenario: { ...defaultScenario("", START), frequency: "biweekly" as const } },
  { label: "{amount} at {rate} over {years}, semi-annual compounding", scenario: { ...defaultScenario("", START), amount: 100000, termYears: 25, compounding: "semiannual" as const } },
  { label: "{amount} at {rate}, interest-only for 5 of 30 years", scenario: { ...defaultScenario("", START), type: "interestOnly" as const } },
].map((r) => ({ label: r.label, result: solved(r.scenario) }));

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Any (web browser)",
  description: siteConfig.description,
  url: siteConfig.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: features.map((f) => f.title),
};

const brandButton = "h-11 bg-brand px-5 text-base text-brand-foreground hover:bg-brand/90";

export default function HomePage() {
  const rows = base.schedule.rows;
  const shown = [rows[0], rows[1], rows[2]];
  const last = rows[rows.length - 1];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="bg-ledger pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black_10%,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-20">
          <div className="space-y-7">
            <div className="inline-flex items-center gap-2 rounded-full border bg-background/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
              <ShieldCheck className="size-3.5 text-brand" /> Free · No sign-up · Nothing leaves your browser
            </div>
            <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-[3.5rem]">
              Every payment of a loan, <em className="text-brand">laid out to the cent.</em>
            </h1>
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              LoanLens is a loan and mortgage calculator with a full amortization schedule. Add extra payments, fees and rate changes, solve for the number you are missing, and
              compare scenarios side by side.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className={brandButton}>
                <Link href="/calculator/">
                  Open the calculator <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
                <Link href={exampleLink}>See a two-scenario example</Link>
              </Button>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Lock className="size-4" /> Runs on your device
              </li>
              <li className="flex items-center gap-1.5">
                <FileSpreadsheet className="size-4" /> CSV and Excel export
              </li>
              <li className="flex items-center gap-1.5">
                <Link2 className="size-4" /> Share by link
              </li>
            </ul>
          </div>

          <ExampleCard summary={base.summary} shown={shown} last={last} />
        </div>
      </section>

      {/* Extra payments example */}
      <ExampleSavings summary={withExtra.summary} extra={withExtra.schedule.totals.extra} />

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Built for the details real loans have</h2>
          <p className="mt-3 text-lg text-muted-foreground">Most calculators stop at one payment figure. LoanLens keeps going until the balance reaches zero.</p>
        </div>
        <div className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="flex gap-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <f.icon className="size-5" />
              </div>
              <div>
                <h3 className="font-sans text-base font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Method */}
      <section id="method" className="scroll-mt-20 border-y bg-paper">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">The maths, in the open</h2>
            <div className="mt-6 space-y-5 text-[15px] leading-relaxed text-muted-foreground">
              <p>
                <strong className="text-foreground">Whole cents, always.</strong> Money is held as whole minor units, never as fractions that drift. Each period&apos;s interest
                is the balance times the period rate, rounded half up to the nearest cent, and the balance only moves by whole cents.
              </p>
              <p>
                <strong className="text-foreground">The level payment</strong> is{" "}
                <span className="figures rounded bg-muted px-1.5 py-0.5 text-[13px] text-foreground">P × i ÷ (1 − (1 + i)^−n)</span>, rounded to the nearest cent. The final payment
                is whatever clears the balance exactly.
              </p>
              <p>
                <strong className="text-foreground">Checked against known figures.</strong> The engine is covered by unit tests built on published and hand-worked numbers for
                every payment frequency, the interest-only and fixed-principal types, extra payments, rate changes and the final-payment adjustment.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <div className="border-b bg-muted/60 px-4 py-2.5 text-xs font-medium text-muted-foreground">Reference loans, calculated by this site&apos;s engine</div>
            <table className="w-full text-sm">
              <thead className="sr-only">
                <tr>
                  <th scope="col">Loan</th>
                  <th scope="col">Payment</th>
                </tr>
              </thead>
              <tbody>
                {references.map((r) => (
                  <ReferenceRow key={r.label + r.result.summary.loanAmount} label={r.label} summary={r.result.summary} termYears={r.result.scenario.termYears} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="rounded-2xl border bg-card p-6">
              <div className="flex items-center gap-3">
                <span className="figures flex size-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-brand-foreground">{i + 1}</span>
                <s.icon className="size-5 text-muted-foreground" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* FAQ teaser */}
      <section className="border-t bg-paper">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Questions</h2>
            <p className="mt-3 text-muted-foreground">The short answers. The FAQ page has the rest.</p>
            <Button asChild variant="outline" className="mt-5">
              <Link href="/faq/">
                Read the full FAQ <ArrowRight />
              </Link>
            </Button>
          </div>
          <dl className="grid gap-6 sm:grid-cols-2">
            {faqs.slice(1, 5).map((f) => (
              <div key={f.q}>
                <dt className="font-medium">{f.q}</dt>
                <dd className="mt-1.5 line-clamp-5 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Closing */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="flex flex-col items-start gap-6 rounded-3xl border bg-card p-8 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Run your own numbers</h2>
            <p className="mt-2 text-muted-foreground">
              Results are estimates for illustration, not financial advice or a lender&apos;s quote. Print or export anything you want to keep.
            </p>
          </div>
          <Button asChild size="lg" className={brandButton}>
            <Link href="/calculator/">
              Open the calculator <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
