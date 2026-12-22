"use client";

import { plural } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Plus, Trash2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { addMonths, type Frequency } from "@/lib/loan/dates";
import type { Compounding, RepaymentType } from "@/lib/loan/engine";
import { FREQUENCY_LABELS, termWithPayments, type Formatter } from "@/lib/loan/format";
import { newId, type Resolved, type Scenario, type SolveFor, type Unresolved } from "@/lib/loan/scenario";
import { DateField, Explain, FieldLabel, Hint, NumberField, Segmented, SelectField, TextField } from "./fields";

const FREQUENCY_OPTIONS = (Object.keys(FREQUENCY_LABELS) as Frequency[]).map((value) => ({ value, label: FREQUENCY_LABELS[value].label }));

const COMPOUNDING_OPTIONS: { value: Compounding; label: string }[] = [
  { value: "same", label: "Same as payment frequency" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "semiannual", label: "Semi-annual (Canadian mortgages)" },
  { value: "annual", label: "Annual" },
  { value: "daily", label: "Daily" },
];

const TYPE_OPTIONS: { value: RepaymentType; label: string }[] = [
  { value: "standard", label: "Standard (level payments)" },
  { value: "interestOnly", label: "Interest-only, then level payments" },
  { value: "fixedPrincipal", label: "Fixed principal (declining payments)" },
];

const SOLVE_OPTIONS: { value: SolveFor; label: string }[] = [
  { value: "payment", label: "Payment" },
  { value: "amount", label: "Amount" },
  { value: "term", label: "Term" },
  { value: "rate", label: "Rate" },
];

const SOLVE_HELP: Record<SolveFor, string> = {
  payment: "Enter the amount, rate and term to find the payment.",
  amount: "Enter a payment, rate and term to find how much that payment repays.",
  term: "Enter the amount, rate and a payment to find how long repayment takes.",
  rate: "Enter the amount, term and a payment to find the interest rate that links them.",
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((label, index) => ({
  value: String(index + 1),
  label,
}));

function Count({ n, changes = false }: { n: number; changes?: boolean }) {
  if (n === 0) return null;
  return (
    <span translate="no" className="ms-2 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand">
      {changes ? plural(n, "{count} change", "{count} changes") : plural(n, "{count} entry", "{count} entries")}
    </span>
  );
}

export function InputsPanel({
  scenario: s,
  resolved,
  fmt,
  onChange,
}: {
  scenario: Scenario;
  resolved: Resolved | Unresolved;
  fmt: Formatter;
  onChange: (patch: Partial<Scenario>) => void;
}) {
  useLocale();
  const perPayment = FREQUENCY_LABELS[s.frequency].per;
  const targetLabel =
    s.type === "fixedPrincipal" ? "First payment (the largest)" : s.type === "interestOnly" ? "Payment after the interest-only period" : "Payment (principal and interest)";
  const feeCount = [s.upfrontFee, s.periodFee, s.taxYear, s.insuranceYear, s.otherMonth].filter((v) => v > 0).length;
  const extraCount = (s.extraPeriod > 0 ? 1 : 0) + (s.extraAnnual > 0 ? 1 : 0) + s.lumps.filter((l) => l.amount > 0).length;
  const summary = resolved.ok ? resolved.summary : null;

  return (
    <form className="rounded-2xl border bg-card" onSubmit={(event) => event.preventDefault()} aria-label="Loan details">
      <Accordion type="multiple" defaultValue={["loan"]} className="px-4 sm:px-5">
        <AccordionItem value="loan">
          <AccordionTrigger className="py-3.5 text-[15px] font-semibold hover:no-underline">Loan</AccordionTrigger>
          <AccordionContent className="space-y-4 pb-5">
            <TextField label="Scenario name" value={s.name} onChange={(name) => onChange({ name })} />

            <div>
              <FieldLabel
                explain={
                  <Explain label="solve for">
                    A loan links four numbers: the amount, the rate, the term and the payment. Give any three and the fourth can be worked out. Pick the one you want
                    calculated.
                  </Explain>
                }
              >
                Solve for
              </FieldLabel>
              <Segmented label="Solve for" value={s.solve} onChange={(solve) => onChange({ solve })} options={SOLVE_OPTIONS} />
              <Hint>{SOLVE_HELP[s.solve]}</Hint>
            </div>

            <div className="space-y-3">
              <Segmented
                label="How to enter the amount"
                size="sm"
                value={s.amountMode}
                onChange={(amountMode) => onChange({ amountMode })}
                options={[
                  { value: "loan", label: "Loan amount" },
                  { value: "price", label: "Price and down payment" },
                ]}
              />
              {s.amountMode === "loan" ? (
                s.solve !== "amount" && <NumberField label="Loan amount" kind="money" fmt={fmt} value={s.amount} onChange={(amount) => onChange({ amount })} />
              ) : (
                <>
                  {s.solve !== "amount" && <NumberField label="Price" kind="money" fmt={fmt} value={s.price} onChange={(price) => onChange({ price })} />}
                  <div>
                    <FieldLabel
                      explain={
                        <Explain label="a down payment">The part of the price you pay yourself at the start. The loan covers the rest: price minus down payment.</Explain>
                      }
                    >
                      Down payment
                    </FieldLabel>
                    <div className="flex gap-2">
                      <NumberField
                        hideLabel
                        label="Down payment"
                        className="flex-1"
                        kind={s.downMode === "percent" ? "percent" : "money"}
                        max={s.downMode === "percent" ? 100 : 1e12}
                        fmt={fmt}
                        value={s.down}
                        onChange={(down) => onChange({ down })}
                      />
                      <Segmented
                        label="Down payment unit"
                        className="w-28"
                        value={s.downMode}
                        onChange={(downMode) =>
                          // Keep the same down payment when the unit changes: 20% of 250,000 becomes 50,000, not 20.
                          onChange({
                            downMode,
                            down:
                              downMode === s.downMode
                                ? s.down
                                : downMode === "percent"
                                  ? s.price > 0
                                    ? Math.min(100, Math.round((s.down / s.price) * 1e7) / 1e5)
                                    : 0
                                  : Math.round(s.price * Math.min(100, s.down)) / 100,
                          })
                        }
                        options={[
                          { value: "percent", label: "%" },
                          { value: "amount", label: fmt.symbol || "Amount" },
                        ]}
                      />
                    </div>
                    {summary && s.solve !== "amount" && (
                      <Hint>
                        Loan amount: <span className="figures text-foreground">{fmt.money(summary.loanAmount)}</span>
                      </Hint>
                    )}
                  </div>
                </>
              )}
            </div>

            {s.solve !== "payment" && (
              <NumberField
                label={targetLabel}
                kind="money"
                fmt={fmt}
                value={s.targetPayment}
                onChange={(targetPayment) => onChange({ targetPayment })}
                hint={`The amount paid ${perPayment}, before fees and other charges.`}
              />
            )}

            {s.solve !== "rate" && (
              <NumberField
                label="Annual interest rate"
                kind="percent"
                max={100}
                fmt={fmt}
                value={s.rate}
                onChange={(rate) => onChange({ rate })}
                explain={
                  <Explain label="the annual interest rate">
                    The yearly price of borrowing, as a percentage of what you still owe. This is the stated (nominal) rate on the loan, before any fees.
                  </Explain>
                }
              />
            )}

            {s.solve !== "term" && (
              <div>
                <FieldLabel
                  explain={
                    <Explain label="the term">How long the loan is scheduled to run. For a mortgage that renews, enter the full repayment period (the amortization), not the renewal period.</Explain>
                  }
                >
                  Term
                </FieldLabel>
                <div className="grid grid-cols-2 gap-2">
                  <NumberField hideLabel label="Term, years" suffix="years" max={60} fmt={fmt} value={s.termYears} onChange={(termYears) => onChange({ termYears: Math.round(termYears) })} />
                  <NumberField hideLabel label="Term, extra months" suffix="months" max={11} fmt={fmt} value={s.termMonths} onChange={(termMonths) => onChange({ termMonths: Math.round(termMonths) })} />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <DateField label="Start date" value={s.startDate} onChange={(startDate) => onChange({ startDate })} />
              <SelectField label="Payment frequency" value={s.frequency} onChange={(frequency) => onChange({ frequency })} options={FREQUENCY_OPTIONS} />
            </div>
            <Hint>The first payment falls one period after the start date.</Hint>

            <SelectField
              label="Interest compounds"
              value={s.compounding}
              onChange={(compounding) => onChange({ compounding })}
              options={COMPOUNDING_OPTIONS}
              explain={
                <Explain label="compounding">
                  How often interest is added to the balance when the rate is quoted. Most loans compound each time a payment is due. Some markets quote rates
                  differently: Canadian fixed-rate mortgages, for example, compound twice a year, which makes each monthly payment slightly lower than the same rate
                  compounded monthly.
                </Explain>
              }
            />

            <SelectField
              label="Repayment type"
              value={s.type}
              onChange={(type) => onChange({ type })}
              options={TYPE_OPTIONS}
              explain={
                <Explain label="the repayment type">
                  <strong className="text-foreground">Standard</strong>: the same payment every period; early payments are mostly interest.{" "}
                  <strong className="text-foreground">Interest-only</strong>: you pay only interest for a set time, then level payments over what is left of the term.{" "}
                  <strong className="text-foreground">Fixed principal</strong>: the same amount comes off the balance every period, so payments start higher and fall.
                </Explain>
              }
            />
            {s.type === "interestOnly" && (
              <div>
                <FieldLabel>Interest-only period</FieldLabel>
                <div className="grid grid-cols-2 gap-2">
                  <NumberField hideLabel label="Interest-only period, years" suffix="years" max={60} fmt={fmt} value={s.ioYears} onChange={(ioYears) => onChange({ ioYears: Math.round(ioYears) })} />
                  <NumberField hideLabel label="Interest-only period, extra months" suffix="months" max={11} fmt={fmt} value={s.ioMonths} onChange={(ioMonths) => onChange({ ioMonths: Math.round(ioMonths) })} />
                </div>
              </div>
            )}
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="fees">
          <AccordionTrigger className="py-3.5 text-[15px] font-semibold hover:no-underline">
            <span>
              Fees and charges
              <Count n={feeCount} />
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-4 pb-5">
            <div>
              <NumberField
                label="Up-front fees"
                kind="money"
                fmt={fmt}
                value={s.upfrontFee}
                onChange={(upfrontFee) => onChange({ upfrontFee })}
                explain={<Explain label="an up-front fee">One-off costs charged when the loan starts, such as arrangement, origination or application fees.</Explain>}
              />
              <label className="mt-2 flex items-center gap-2 text-[13px]">
                <Switch checked={s.financeFee} onCheckedChange={(financeFee) => onChange({ financeFee })} />
                Add the fees to the loan instead of paying them at the start
              </label>
            </div>
            <NumberField label="Recurring loan fee" kind="money" fmt={fmt} value={s.periodFee} onChange={(periodFee) => onChange({ periodFee })} hint={`Charged with every payment (${perPayment}), such as an account fee.`} />
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="Property tax" kind="money" suffix="/ year" fmt={fmt} value={s.taxYear} onChange={(taxYear) => onChange({ taxYear })} />
              <NumberField label="Insurance" kind="money" suffix="/ year" fmt={fmt} value={s.insuranceYear} onChange={(insuranceYear) => onChange({ insuranceYear })} />
            </div>
            <NumberField
              label="Other charges"
              kind="money"
              suffix="/ month"
              fmt={fmt}
              value={s.otherMonth}
              onChange={(otherMonth) => onChange({ otherMonth })}
              hint="Anything else paid alongside the loan, such as service charges. Tax, insurance and other charges are spread across the payments and shown separately from principal and interest."
            />
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="extra">
          <AccordionTrigger className="py-3.5 text-[15px] font-semibold hover:no-underline">
            <span>
              Extra payments
              <Count n={extraCount} />
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-4 pb-5">
            <p className="text-[13px] leading-snug text-muted-foreground">Extra payments go straight to the balance on a payment date. The regular payment stays the same, so the loan ends sooner.</p>
            <NumberField label="Extra with every payment" kind="money" fmt={fmt} value={s.extraPeriod} onChange={(extraPeriod) => onChange({ extraPeriod })} hint={`Added ${perPayment}.`} />
            <div className="grid grid-cols-[1fr_9.5rem] gap-2">
              <NumberField label="Extra once a year" kind="money" fmt={fmt} value={s.extraAnnual} onChange={(extraAnnual) => onChange({ extraAnnual })} />
              <SelectField label="Paid in" value={String(s.extraAnnualMonth)} onChange={(month) => onChange({ extraAnnualMonth: Number(month) })} options={MONTHS} />
            </div>
            <fieldset>
              <legend className="mb-1 text-[13px] font-medium">One-off lump sums</legend>
              {s.lumps.length === 0 && <p className="text-xs text-muted-foreground">None yet.</p>}
              <ul className="space-y-2">
                {s.lumps.map((lump, index) => (
                  <li key={lump.id} className="flex items-end gap-2">
                    <DateField hideLabel label={`Lump sum ${index + 1} date`} className="w-[9.5rem]" value={lump.date} onChange={(date) => onChange({ lumps: s.lumps.map((l) => (l.id === lump.id ? { ...l, date } : l)) })} />
                    <NumberField hideLabel label={`Lump sum ${index + 1} amount`} className="flex-1" kind="money" fmt={fmt} value={lump.amount} onChange={(amount) => onChange({ lumps: s.lumps.map((l) => (l.id === lump.id ? { ...l, amount } : l)) })} />
                    <Button type="button" variant="ghost" size="icon-lg" aria-label={`Remove lump sum ${index + 1}`} onClick={() => onChange({ lumps: s.lumps.filter((l) => l.id !== lump.id) })}>
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                disabled={s.lumps.length >= 20}
                onClick={() => onChange({ lumps: [...s.lumps, { id: newId(), date: addMonths(s.lumps[s.lumps.length - 1]?.date ?? s.startDate, 12), amount: 0 }] })}
              >
                <Plus /> Add a lump sum
              </Button>
              <Hint>A lump sum is applied on the first payment date on or after the date you give.</Hint>
            </fieldset>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="rates">
          <AccordionTrigger className="py-3.5 text-[15px] font-semibold hover:no-underline">
            <span>
              Rate changes
              <Count n={s.rateChanges.length} changes />
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-3 pb-5">
            <p className="text-[13px] leading-snug text-muted-foreground">
              For adjustable loans or mortgages that renew at a new rate. From each date the new rate applies and, for level-payment loans, the payment is recalculated to
              clear the scheduled balance over the payments still to come. Extra payments never lower it: they shorten the loan instead.
            </p>
            {s.rateChanges.length === 0 && <p className="text-xs text-muted-foreground">None yet. The rate stays the same for the whole loan.</p>}
            <ul className="space-y-2">
              {s.rateChanges.map((change, index) => (
                <li key={change.id} className="flex items-end gap-2">
                  <DateField hideLabel label={`Rate change ${index + 1} date`} className="w-[9.5rem]" value={change.date} onChange={(date) => onChange({ rateChanges: s.rateChanges.map((c) => (c.id === change.id ? { ...c, date } : c)) })} />
                  <NumberField hideLabel label={`Rate change ${index + 1} new rate`} className="flex-1" kind="percent" max={100} fmt={fmt} value={change.rate} onChange={(rate) => onChange({ rateChanges: s.rateChanges.map((c) => (c.id === change.id ? { ...c, rate } : c)) })} />
                  <Button type="button" variant="ghost" size="icon-lg" aria-label={`Remove rate change ${index + 1}`} onClick={() => onChange({ rateChanges: s.rateChanges.filter((c) => c.id !== change.id) })}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={s.rateChanges.length >= 20}
              onClick={() => {
                const last = s.rateChanges[s.rateChanges.length - 1];
                onChange({ rateChanges: [...s.rateChanges, { id: newId(), date: addMonths(last?.date ?? s.startDate, last ? 12 : 60), rate: last?.rate ?? s.rate }] });
              }}
            >
              <Plus /> Add a rate change
            </Button>
            <Hint>A change takes effect from the first payment period that starts on or after its date.</Hint>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
      {summary && s.solve === "term" && (
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">
          Term worked out: <span translate="no" className="text-foreground">{termWithPayments(summary.scheduledPeriods, s.frequency)}</span>.
        </p>
      )}
    </form>
  );
}
