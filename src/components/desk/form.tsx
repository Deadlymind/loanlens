"use client";
import { Plus, RotateCcw, X } from "lucide-react";
import { type ReactNode, useId } from "react";
import { plural, t } from "@/i18n";
import { sampleLoan } from "@/lib/desk";
import { reach } from "@/lib/home";
import { addMonths } from "@/lib/loan/dates";
import { changedExtra } from "@/lib/loan/extra";
import { COMPOUNDING_LABELS, CURRENCIES, type Formatter, LOCALES, TYPE_LABELS } from "@/lib/loan/format";
import { fromMinor } from "@/lib/loan/money";
import { defaultScenario, MAX_DATED, MAX_NAME, MAX_TERM_YEARS, newId, type Resolved, type Scenario, type SolveFor, type Unresolved } from "@/lib/loan/scenario";
import { around, nameOf, noteText, often } from "@/lib/say";
import { Choice, DateField, DateInText, NumberField, NumberInText, SelectField, SelectInText, Wedge } from "../fields";
import { once } from "../once";
import { Rich } from "../rich";
import type { DeskState } from "./use-desk";

/** What is worked out, and the sentence that says what is known. Whole sentences: every language orders them its own way. */
function sentenceOf(solve: SolveFor): string {
  switch (solve) {
    case "payment":
      return t("I borrow {amount} at {rate} a year for {years} and {months}. It starts on {start}, and I pay {often}.");
    case "amount":
      return t("I can pay {payment} {often}, at {rate} a year for {years} and {months}, starting on {start}. How much can I borrow?");
    case "term":
      return t("I borrow {amount} at {rate} a year. It starts on {start}, and I pay {payment} {often}. How long does it take?");
    case "rate":
      return t("I borrow {amount} for {years} and {months}. It starts on {start}, and I pay {payment} {often}. What is the rate?");
  }
}

/** The loan follows from the price and the deposit, which are set further down. */
function openPrice(): void {
  const box = document.getElementById("price");
  if (!(box instanceof HTMLDetailsElement)) return;
  box.open = true;
  box.querySelector<HTMLInputElement>("input[type=text]")?.focus();
}

function Sentence({ state, resolved, fmt }: { state: DeskState; resolved: Resolved | null; fmt: Formatter }) {
  const { loan, edit } = state;
  const [beforeYears, afterYears] = around(plural(loan.termYears, "{count} year", "{count} years"), loan.termYears);
  const [beforeMonths, afterMonths] = around(plural(loan.termMonths, "{count} month", "{count} months"), loan.termMonths);
  const parts: Record<string, ReactNode> = {
    amount:
      loan.amountMode === "loan" ? (
        <NumberInText label={t("Loan amount")} value={loan.amount} onChange={(amount) => edit({ amount })} fmt={fmt} kind="money" min={fromMinor(1, fmt.digits)} />
      ) : (
        <button type="button" className="linklike" onClick={openPrice}>
          {resolved ? fmt.money(resolved.summary.loanAmount) : t("the price less the deposit")}
        </button>
      ),
    rate: <NumberInText label={t("Annual interest rate")} value={loan.rate} onChange={(rate) => edit({ rate })} fmt={fmt} kind="percent" max={100} unit="%" />,
    years: (
      <>
        {beforeYears}
        <NumberInText label={t("Term, years")} value={loan.termYears} onChange={(termYears) => edit({ termYears })} whole fmt={fmt} kind="count" max={MAX_TERM_YEARS} optional />
        {afterYears}
      </>
    ),
    months: (
      <>
        {beforeMonths}
        <NumberInText label={t("Term, extra months")} value={loan.termMonths} onChange={(termMonths) => edit({ termMonths })} whole fmt={fmt} kind="count" max={11} optional />
        {afterMonths}
      </>
    ),
    start: <DateInText label={t("Start date")} value={loan.startDate} onChange={(startDate) => edit({ startDate })} />,
    often: <SelectInText label={t("Payment frequency")} value={loan.frequency} onChange={(frequency) => edit({ frequency })} options={often()} />,
    payment: <NumberInText label={t("Payment (principal and interest)")} value={loan.targetPayment} onChange={(targetPayment) => edit({ targetPayment })} fmt={fmt} kind="money" min={fromMinor(1, fmt.digits)} />,
  };
  return (
    <p className="sentence">
      <Rich text={sentenceOf(loan.solve)} parts={parts} />
    </p>
  );
}

function Extra({ state, resolved, next, fmt }: { state: DeskState; resolved: Resolved | null; next: string; fmt: Formatter }) {
  const { loan, edit } = state;
  const { max, step } = reach(resolved ? fromMinor(resolved.base.rows[0].payment, fmt.digits) : 1000);
  const change = (extraPeriod: number) => edit(changedExtra(loan, extraPeriod, next), "extra");
  // With a new loan the extra counts from the first payment. Where payments were made already, or a day was set, it matters since when.
  const first = resolved?.base.rows[0].date ?? "";
  const since = loan.extraFrom > first ? loan.extraFrom : next ? first : "";
  return (
    <div className="extra-line">
      <p className="sentence is-short">
        <Rich
          text={since ? t("On top of each payment I pay {extra} extra, from {from} on.") : t("On top of each payment I pay {extra} extra.")}
          parts={{
            extra: <NumberInText label={t("Extra with every payment")} value={loan.extraPeriod} onChange={change} fmt={fmt} kind="money" step={step} optional />,
            from: <DateInText label={t("Day from which the extra is paid")} value={since} onChange={(extraFrom) => edit({ extraFrom })} />,
          }}
        />
      </p>
      <Wedge label={t("Extra with every payment")} value={loan.extraPeriod} max={max} step={step} onChange={change} says={fmt.field(loan.extraPeriod)} />
    </div>
  );
}

/** What is set behind the sentence, one quiet line each. The line says what is in it before it is opened. */
function More({ id, title, now, set = false, children }: { id?: string; title: string; now: string; set?: boolean; children: ReactNode }) {
  return (
    <details className="more" id={id}>
      <summary>
        <span>{title}</span>
        <span className="more-now" data-set={set ? "" : undefined}>
          {now}
        </span>
      </summary>
      <div className="more-in">{children}</div>
    </details>
  );
}

const Aside = ({ children, id }: { children: ReactNode; id?: string }) => (
  <p className="aside" id={id}>
    {children}
  </p>
);

/** Dates with something to them: one-off sums and rate changes. */
function Dated<T extends { id: string; date: string }>({ items, empty, add, addLabel, onRemove, onDate, full, children }: { items: readonly T[]; empty: string; add: () => void; addLabel: string; onRemove: (item: T) => void; onDate: (item: T, date: string) => void; full: string; children: (item: T) => ReactNode }) {
  const why = useId();
  const isFull = items.length >= MAX_DATED;
  return (
    <div className="dated">
      {items.length ? null : <Aside>{empty}</Aside>}
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <DateField label={t("Date")} value={item.date} onChange={(date) => onDate(item, date)} />
            {children(item)}
            <button type="button" className="icon-button" aria-label={t("Remove")} title={t("Remove")} onClick={once(() => onRemove(item))}>
              <X size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="quiet" onClick={once(add)} disabled={isFull} aria-describedby={isFull ? why : undefined}>
        <Plus size={18} aria-hidden="true" />
        {addLabel}
      </button>
      {isFull ? <Aside id={why}>{full}</Aside> : null}
    </div>
  );
}

const monthNames = (fmt: Formatter) => Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: fmt.monthName(index + 1) }));

/** The first digit of a number and zeros behind it: a round sum to start from. */
function roundly(value: number): number {
  const size = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  return Math.max(1, Math.floor(value / size) * size);
}

const choicesOf = <T extends string>(labels: Record<T, string>) => (Object.keys(labels) as T[]).map((value) => ({ value, label: t(labels[value]) }));

function Details({ state, resolved, fmt }: { state: DeskState; resolved: Resolved | null; fmt: Formatter }) {
  const { desk, loan, edit, change, undoable } = state;
  const none = t("None");
  const amount = (value: number) => fmt.field(value);
  const later = (months: number) => addMonths(loan.startDate, months);
  const fees = [loan.upfrontFee, loan.periodFee, loan.taxYear, loan.insuranceYear, loan.otherMonth].filter((fee) => fee > 0).length;
  // What was paid extra before counts only where the present extra begins later.
  const begins = loan.extraFrom > (resolved?.base.rows[0].date ?? loan.startDate);
  const extras = (loan.extraAnnual > 0 ? 1 : 0) + loan.lumps.length + (begins ? 1 + loan.extraEarlier.length : 0);

  /** The deposit keeps its worth when its unit changes. */
  const deposit = (downMode: Scenario["downMode"]) => {
    if (downMode === loan.downMode) return;
    // With the amount asked for, the price is part of the answer.
    const price = loan.solve === "amount" ? fromMinor(resolved?.solved.price ?? 0, fmt.digits) : loan.price;
    const unit = 10 ** fmt.digits;
    const down = downMode === "amount" ? Math.round(((price * loan.down) / 100) * unit) / unit : price > 0 ? Math.min(100, Math.round((loan.down / price) * 1e6) / 1e4) : 0;
    edit({ downMode, down });
  };

  return (
    <div className="mores">
      <More id="price" title={t("Price and deposit")} set={loan.amountMode === "price"} now={loan.amountMode === "price" ? t("{price} less {deposit}", { price: amount(loan.price), deposit: loan.downMode === "percent" ? fmt.percent(loan.down) : amount(loan.down) }) : t("Not used")}>
        <Choice
          label={t("I know")}
          value={loan.amountMode}
          onChange={(amountMode) => edit({ amountMode })}
          options={[
            { value: "loan", label: t("The loan amount") },
            { value: "price", label: t("The price") },
          ]}
        />
        {loan.amountMode === "price" ? (
          <>
            <div className="row">
              {loan.solve === "amount" ? null : <NumberField label={t("Price")} value={loan.price} onChange={(price) => edit({ price })} fmt={fmt} kind="money" min={fromMinor(1, fmt.digits)} />}
              <NumberField label={t("Down payment")} value={loan.down} onChange={(down) => edit({ down })} fmt={fmt} kind={loan.downMode === "percent" ? "percent" : "money"} max={loan.downMode === "percent" ? 100 : undefined} unit={loan.downMode === "percent" ? "%" : undefined} optional />
            </div>
            <Choice
              label={t("Down payment in")}
              value={loan.downMode}
              onChange={deposit}
              options={[
                { value: "percent", label: t("Percent") },
                { value: "amount", label: t("Money") },
              ]}
            />
            <Aside>{t("The part of the price you pay yourself at the start. The loan covers the rest: price minus down payment.")}</Aside>
            {resolved?.solved.price ? <p>{t("With this deposit the price can be up to {price}.", { price: fmt.money(resolved.solved.price) })}</p> : null}
          </>
        ) : null}
      </More>

      <More title={t("Fees and charges")} set={fees > 0} now={fees ? plural(fees, "{count} entry", "{count} entries") : none}>
        <NumberField label={t("Fees at the start")} value={loan.upfrontFee} onChange={(upfrontFee) => edit({ upfrontFee })} fmt={fmt} kind="money" optional />
        <Choice
          label={t("These are")}
          value={loan.financeFee ? "loan" : "day"}
          onChange={(how) => edit({ financeFee: how === "loan" })}
          options={[
            { value: "day", label: t("Paid on the first day") },
            { value: "loan", label: t("Added to the loan") },
          ]}
        />
        <NumberField label={t("Fee with each payment")} value={loan.periodFee} onChange={(periodFee) => edit({ periodFee })} fmt={fmt} kind="money" optional />
        <div className="row">
          <NumberField label={t("Property tax a year")} value={loan.taxYear} onChange={(taxYear) => edit({ taxYear })} fmt={fmt} kind="money" optional />
          <NumberField label={t("Insurance a year")} value={loan.insuranceYear} onChange={(insuranceYear) => edit({ insuranceYear })} fmt={fmt} kind="money" optional />
        </div>
        <NumberField label={t("Other charges a month")} value={loan.otherMonth} onChange={(otherMonth) => edit({ otherMonth })} fmt={fmt} kind="money" optional />
        <Aside>{t("Fees count towards the cost of the loan. Tax, insurance and other charges are spread over the payments and shown apart, because they are no cost of borrowing.")}</Aside>
      </More>

      <More title={t("How it is repaid")} set={loan.type !== "standard" || loan.compounding !== "same"} now={t(TYPE_LABELS[loan.type])}>
        <Choice label={t("Repayment type")} hideLabel value={loan.type} onChange={(type) => edit({ type })} options={choicesOf(TYPE_LABELS)} />
        <Aside>
          {loan.type === "standard"
            ? t("The payment stays the same. At first it is mostly interest, later mostly repayment.")
            : loan.type === "interestOnly"
              ? t("For a while only the interest is paid and the loan stays as it is. After that the payments are higher.")
              : t("The same amount is repaid each time. The interest shrinks, so the payments get smaller.")}
        </Aside>
        {loan.type === "interestOnly" ? (
          <div className="row">
            <NumberField label={t("Interest only, years")} value={loan.ioYears} onChange={(ioYears) => edit({ ioYears })} whole fmt={fmt} kind="count" max={MAX_TERM_YEARS} optional />
            <NumberField label={t("and months")} value={loan.ioMonths} onChange={(ioMonths) => edit({ ioMonths })} whole fmt={fmt} kind="count" max={11} optional />
          </div>
        ) : null}
        <SelectField label={t("Interest compounds")} value={loan.compounding} onChange={(compounding) => edit({ compounding })} options={choicesOf(COMPOUNDING_LABELS)} />
      </More>

      <More title={t("Rate changes")} set={loan.rateChanges.length > 0} now={loan.rateChanges.length ? String(fmt.number(loan.rateChanges.length)) : none}>
        <Dated
          items={loan.rateChanges}
          empty={t("None yet. The rate stays the same for the whole loan.")}
          addLabel={t("Add a rate change")}
          full={t("There is room for {count}.", { count: MAX_DATED })}
          add={() => {
            const last = loan.rateChanges.at(-1);
            edit({ rateChanges: [...loan.rateChanges, { id: newId(), date: last ? addMonths(last.date, 12) : later(60), rate: Math.min(100, (last?.rate ?? loan.rate) + 1) }] }, `change ${loan.rateChanges.length}`);
          }}
          onRemove={(item) => {
            edit({ rateChanges: loan.rateChanges.filter((one) => one.id !== item.id) }, `gone ${item.id}`);
            undoable(t("Rate change removed"));
          }}
          onDate={(item, date) => edit({ rateChanges: loan.rateChanges.map((one) => (one.id === item.id ? { ...one, date } : one)) }, `date ${item.id}`)}
        >
          {(item) => <NumberField label={t("New rate")} value={item.rate} onChange={(rate) => edit({ rateChanges: loan.rateChanges.map((one) => (one.id === item.id ? { ...one, rate } : one)) }, `rate ${item.id}`)} fmt={fmt} kind="percent" max={100} unit="%" />}
        </Dated>
        <Choice
          label={t("When the rate changes")}
          value={loan.onRateChange}
          onChange={(onRateChange) => edit({ onRateChange })}
          options={[
            { value: "payment", label: t("The payment changes") },
            { value: "end", label: t("The end moves") },
          ]}
        />
        <Aside>{t("A change takes effect from the first payment period that starts on or after its date.")}</Aside>
      </More>

      <More title={t("More extra payments")} set={extras > 0} now={extras ? plural(extras, "{count} entry", "{count} entries") : none}>
        <div className="row">
          <NumberField label={t("Extra once a year")} value={loan.extraAnnual} onChange={(extraAnnual) => edit({ extraAnnual })} fmt={fmt} kind="money" optional />
          <SelectField label={t("Paid in")} value={String(loan.extraAnnualMonth)} onChange={(month) => edit({ extraAnnualMonth: Number(month) })} options={monthNames(fmt)} />
        </div>
        <div className="from-when">
          <DateField label={t("Regular extras begin on")} value={loan.extraFrom} onChange={(extraFrom) => edit({ extraFrom })} optional describedBy="from-when" />
          <Aside id="from-when">{loan.extraFrom ? t("Clear the date to begin with the first payment.") : t("Without a date they begin with the first payment.")}</Aside>
        </div>
        {begins ? (
          <>
            <h3>{t("Paid extra before that day")}</h3>
            <Dated
              items={loan.extraEarlier}
              empty={t("Nothing. If you paid extra before, enter it here, with the day from which you paid it.")}
              addLabel={t("Add an earlier extra")}
              full={t("There is room for {count}.", { count: MAX_DATED })}
              add={() => {
                const last = loan.extraEarlier.at(-1);
                edit({ extraEarlier: [...loan.extraEarlier, { id: newId(), date: last ? addMonths(last.date, 12) : loan.startDate, amount: last?.amount || loan.extraPeriod }] }, `earlier ${loan.extraEarlier.length}`);
              }}
              onRemove={(item) => {
                edit({ extraEarlier: loan.extraEarlier.filter((one) => one.id !== item.id) }, `gone ${item.id}`);
                undoable(t("Earlier extra removed"));
              }}
              onDate={(item, date) => edit({ extraEarlier: loan.extraEarlier.map((one) => (one.id === item.id ? { ...one, date } : one)) }, `date ${item.id}`)}
            >
              {(item) => <NumberField label={t("With each payment")} value={item.amount} onChange={(amount) => edit({ extraEarlier: loan.extraEarlier.map((one) => (one.id === item.id ? { ...one, amount } : one)) }, `sum ${item.id}`)} fmt={fmt} kind="money" optional />}
            </Dated>
          </>
        ) : null}
        <h3>{t("One-off sums")}</h3>
        <Dated
          items={loan.lumps}
          empty={t("None yet.")}
          addLabel={t("Add a one-off sum")}
          full={t("There is room for {count}.", { count: MAX_DATED })}
          add={() => {
            const last = loan.lumps.at(-1);
            edit({ lumps: [...loan.lumps, { id: newId(), date: last ? addMonths(last.date, 12) : later(12), amount: last?.amount || roundly(resolved ? fromMinor(resolved.summary.payment, fmt.digits) : 1000) }] }, `lump ${loan.lumps.length}`);
          }}
          onRemove={(item) => {
            edit({ lumps: loan.lumps.filter((one) => one.id !== item.id) }, `gone ${item.id}`);
            undoable(t("One-off sum removed"));
          }}
          onDate={(item, date) => edit({ lumps: loan.lumps.map((one) => (one.id === item.id ? { ...one, date } : one)) }, `date ${item.id}`)}
        >
          {(item) => <NumberField label={t("Amount")} value={item.amount} onChange={(sum) => edit({ lumps: loan.lumps.map((one) => (one.id === item.id ? { ...one, amount: sum } : one)) }, `sum ${item.id}`)} fmt={fmt} kind="money" optional />}
        </Dated>
        <Aside>{t("Extra payments go straight to the balance on a payment date. The regular payment stays the same, so the loan ends sooner.")}</Aside>
      </More>

      <More title={t("Currency and numbers")} now={fmt.money(123456)}>
        <SelectField label={t("Currency")} value={desk.currency} onChange={(currency) => change((now) => ({ ...now, currency }), "currency")} options={CURRENCIES.map(({ code, label }) => ({ value: code, label: code === "NONE" ? t(label) : `${code}, ${t(label)}` }))} />
        <SelectField label={t("Numbers are written")} value={desk.format} onChange={(format) => change((now) => ({ ...now, format }), "format")} options={LOCALES.map(({ code, label, sample }) => ({ value: code, label: sample ? `${sample} (${t(label)})` : t(label) }))} />
        <Aside>{t("This changes how amounts look, for all loans on the desk. Nothing is converted.")}</Aside>
      </More>
    </div>
  );
}

/** The loan, said as a sentence. What most loans do not need is folded away behind it. */
export function Form({ state, result, shown, next, fmt }: { state: DeskState; result: Resolved | Unresolved; shown: Resolved | null; next: string; fmt: Formatter }) {
  const { loan, edit, change, undoable } = state;
  const resolved = result.ok ? result : shown;
  return (
    <section className="form" aria-label={t("The loan")}>
      <input
        className="loan-name"
        value={loan.name === sampleLoan().name ? nameOf(loan) : loan.name}
        placeholder={nameOf({ name: "", slot: loan.slot })}
        maxLength={MAX_NAME}
        aria-label={t("Name of this loan")}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => edit({ name: event.target.value })}
      />
      <Choice
        label={t("Work out")}
        value={loan.solve}
        onChange={(solve) => {
          // The question starts from the answer so far, so that nothing jumps.
          const patch: Partial<Scenario> = { solve };
          if (loan.solve === "payment" && result.ok && loan.type !== "interestOnly") patch.targetPayment = fromMinor(result.summary.payment, fmt.digits);
          if (loan.solve === "amount" && result.ok && loan.amountMode === "loan") patch.amount = fromMinor(result.summary.loanAmount, fmt.digits);
          edit(patch);
        }}
        options={[
          { value: "payment", label: t("Payment") },
          { value: "amount", label: t("Amount") },
          { value: "term", label: t("Time") },
          { value: "rate", label: t("Rate %") },
        ]}
      />
      <Sentence state={state} resolved={resolved} fmt={fmt} />
      <Extra state={state} resolved={resolved} next={next} fmt={fmt} />
      {result.ok
        ? result.notes.map((note, index) => (
            <p key={`${note.kind}${index}`} className="note">
              {noteText(note, fmt)}
            </p>
          ))
        : null}
      <Details state={state} resolved={resolved} fmt={fmt} />
      <button
        type="button"
        className="quiet"
        onClick={() => {
          change((now) => ({ ...now, loans: now.loans.map((one, index) => (index === now.active ? { ...defaultScenario("", one.startDate), id: one.id, slot: one.slot } : one)) }));
          undoable(t("This loan starts afresh"));
        }}
      >
        <RotateCcw size={18} aria-hidden="true" />
        {t("Start this loan afresh")}
      </button>
    </section>
  );
}
