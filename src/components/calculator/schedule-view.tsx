"use client";

import { useMemo, useRef, useState } from "react";
import { FileSpreadsheet, FileText, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rollupByYear } from "@/lib/loan/engine";
import { rowTotalPaid } from "@/lib/loan/export";
import { t as translate } from "@/i18n";
import { useLocale } from "@/use-locale";
import { paymentCount, type Formatter } from "@/lib/loan/format";
import type { Resolved } from "@/lib/loan/scenario";
import { cn } from "@/lib/utils";
import { Segmented, SelectField } from "./fields";

const ROW = 36;
const VIEWPORT = 540;
const OVERSCAN = 8;

const cell = "flex items-center justify-end px-3 whitespace-nowrap";
const head = "flex items-center justify-end px-3 text-xs font-medium text-muted-foreground py-1 text-end [overflow-wrap:anywhere]";

export function ScheduleView({
  resolved,
  fmt,
  onCsv,
  onXlsx,
  onPrint,
}: {
  resolved: Resolved;
  fmt: Formatter;
  onCsv: () => void;
  onXlsx: () => void;
  onPrint: () => void;
}) {
  const lang = useLocale();
  const { schedule } = resolved;
  const rows = schedule.rows;
  const [view, setView] = useState<"period" | "year">("period");
  const [scrollTop, setScrollTop] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const showRate = schedule.rateEvents.length > 0;
  const years = useMemo(() => rollupByYear(rows), [rows]);
  const firstRowOfYear = useMemo(() => {
    const map = new Map<number, number>();
    rows.forEach((row, index) => {
      const year = Number(row.date.slice(0, 4));
      if (!map.has(year)) map.set(year, index);
    });
    return map;
  }, [rows]);

  const t = schedule.totals;
  const charges = (r: { fee: number; tax: number; insurance: number; other: number }) => r.fee + r.tax + r.insurance + r.other;
  // Columns with nothing in them are left out so the balance stays in view on narrow screens.
  const showExtra = t.extra > 0;
  const showCharges = charges(t) > 0;
  const moneyColumns = 4 + (showExtra ? 1 : 0) + (showCharges ? 1 : 0);
  const [indexWidth, dateWidth, rateWidth, amountWidth] = lang === "en" ? [3.25, 7.25, 5, 6.5] : [5, 10, 6, 8];
  const columns = `${indexWidth}rem ${dateWidth}rem ${showRate ? rateWidth + "rem " : ""}repeat(${moneyColumns}, minmax(${amountWidth}rem, 1fr))`;
  const minWidth = `${indexWidth + dateWidth + (showRate ? rateWidth : 0) + moneyColumns * amountWidth}rem`;
  const start = Math.max(0, Math.floor(scrollTop / ROW) - OVERSCAN);
  const end = Math.min(rows.length, Math.ceil((scrollTop + VIEWPORT) / ROW) + OVERSCAN);
  const currentYear = rows.length ? Number(rows[Math.min(rows.length - 1, Math.floor(scrollTop / ROW))].date.slice(0, 4)) : 0;

  return (
    <section className="rounded-2xl border bg-card" aria-label="Amortization schedule">
      <div className="flex flex-wrap items-center gap-2 border-b p-3 sm:px-4">
        <Segmented
          label="Schedule view"
          size="sm"
          className="w-auto"
          value={view}
          onChange={(next) => {
            // The list is rebuilt at the top: without this the old offset drew the rows far below the view.
            setView(next);
            setScrollTop(0);
          }}
          options={[
            { value: "period", label: "Every payment" },
            { value: "year", label: "By year" },
          ]}
        />
        {view === "period" && years.length > 1 && (
          <SelectField
            hideLabel
            label="Jump to year"
            className="w-28 [&>div]:h-8"
            value={String(currentYear)}
            onChange={(year) => {
              const index = firstRowOfYear.get(Number(year)) ?? 0;
              if (scroller.current) scroller.current.scrollTop = index * ROW;
            }}
            options={years.map((y) => ({ value: String(y.year), label: String(y.year) }))}
          />
        )}
        <div className="ms-auto flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onCsv}>
            <FileText /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={onXlsx}>
            <FileSpreadsheet /> Excel
          </Button>
          <Button variant="outline" size="sm" onClick={onPrint}>
            <Printer /> Print
          </Button>
        </div>
      </div>

      {view === "period" ? (
        <div
          ref={scroller}
          role="table"
          aria-label={translate("Amortization schedule, {payments}", { payments: paymentCount(rows.length) })}
          aria-rowcount={rows.length + 2}
          tabIndex={0}
          onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
          className="overflow-auto rounded-b-2xl text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          style={{ maxHeight: VIEWPORT }}
        >
          <div style={{ minWidth }}>
            <div role="row" aria-rowindex={1} className="sticky top-0 z-10 grid min-h-9 border-b bg-muted" style={{ gridTemplateColumns: columns }}>
              <div role="columnheader" className={cn(head, "justify-start")}>#</div>
              <div role="columnheader" className={cn(head, "justify-start")}>Date</div>
              {showRate && <div role="columnheader" className={head}>Rate</div>}
              <div role="columnheader" className={head}>Payment</div>
              <div role="columnheader" className={head}>Principal</div>
              <div role="columnheader" className={head}>Interest</div>
              {showExtra && <div role="columnheader" className={head}>Extra</div>}
              {showCharges && <div role="columnheader" className={head}>Fees and charges</div>}
              <div role="columnheader" className={head}>Balance</div>
            </div>
            <div role="rowgroup" className="relative" style={{ height: rows.length * ROW }}>
              {rows.slice(start, end).map((row) => (
                <div
                  key={row.n}
                  role="row"
                  aria-rowindex={row.n + 1}
                  className={cn("figures absolute inset-x-0 grid border-b border-border/60", row.n % 2 === 0 && "bg-muted/30")}
                  style={{ gridTemplateColumns: columns, height: ROW, top: (row.n - 1) * ROW }}
                >
                  <div role="cell" className={cn(cell, "justify-start text-muted-foreground")}>{row.n}</div>
                  <div role="cell" className={cn(cell, "justify-start font-sans")}>{fmt.date(row.date)}</div>
                  {showRate && <div role="cell" className={cell}>{fmt.percent(row.rate)}</div>}
                  <div role="cell" className={cell}>{fmt.money(row.payment)}</div>
                  <div role="cell" className={cell}>{fmt.money(row.principal)}</div>
                  <div role="cell" className={cell}>{fmt.money(row.interest)}</div>
                  {showExtra && <div role="cell" className={cn(cell, row.extra === 0 && "text-muted-foreground/60")}>{fmt.money(row.extra)}</div>}
                  {showCharges && <div role="cell" className={cell}>{fmt.money(charges(row))}</div>}
                  <div role="cell" className={cn(cell, "font-medium")}>{fmt.money(row.balance)}</div>
                </div>
              ))}
            </div>
            <div role="row" aria-rowindex={rows.length + 2} className="figures sticky bottom-0 z-10 grid h-10 border-t bg-muted font-medium" style={{ gridTemplateColumns: columns }} data-testid="schedule-totals">
              <div role="cell" className={cn(cell, "justify-start font-sans")}>Total</div>
              <div role="cell" className={cn(cell, "justify-start font-sans text-xs font-normal text-muted-foreground")}><span translate="no">{paymentCount(rows.length)}</span></div>
              {showRate && <div role="cell" className={cell} />}
              <div role="cell" className={cell}>{fmt.money(t.payments)}</div>
              <div role="cell" className={cell}>{fmt.money(t.principal)}</div>
              <div role="cell" className={cell}>{fmt.money(t.interest)}</div>
              {showExtra && <div role="cell" className={cell}>{fmt.money(t.extra)}</div>}
              {showCharges && <div role="cell" className={cell}>{fmt.money(charges(t))}</div>}
              <div role="cell" className={cell}>{fmt.money(0)}</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-b-2xl">
          <table className="w-full min-w-[52rem] text-sm">
            <caption className="sr-only">Schedule rolled up by calendar year</caption>
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                {["Year", "Payments", "Payment", "Principal", "Interest", "Extra", "Fees and charges", "Total paid", "Balance at year end"].map((label, i) => (
                  <th key={label} scope="col" className={cn("h-9 px-3 font-medium whitespace-nowrap", i === 0 ? "text-left" : "text-right")}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="figures">
              {years.map((y) => (
                <tr key={y.year} className="border-t border-border/60">
                  <th scope="row" className="h-9 px-3 text-left font-normal">{y.year}</th>
                  <td className="px-3 text-right text-muted-foreground">{y.count}</td>
                  <td className="px-3 text-right">{fmt.money(y.payments)}</td>
                  <td className="px-3 text-right">{fmt.money(y.principal)}</td>
                  <td className="px-3 text-right">{fmt.money(y.interest)}</td>
                  <td className="px-3 text-right">{fmt.money(y.extra)}</td>
                  <td className="px-3 text-right">{fmt.money(charges(y))}</td>
                  <td className="px-3 text-right">{fmt.money(rowTotalPaid({ ...y, payment: y.payments }))}</td>
                  <td className="px-3 text-right font-medium">{fmt.money(y.balance)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="figures bg-muted font-medium">
              <tr className="border-t">
                <th scope="row" className="h-10 px-3 text-left font-sans">Total</th>
                <td className="px-3 text-right">{rows.length}</td>
                <td className="px-3 text-right">{fmt.money(t.payments)}</td>
                <td className="px-3 text-right">{fmt.money(t.principal)}</td>
                <td className="px-3 text-right">{fmt.money(t.interest)}</td>
                <td className="px-3 text-right">{fmt.money(t.extra)}</td>
                <td className="px-3 text-right">{fmt.money(charges(t))}</td>
                <td className="px-3 text-right">{fmt.money(rowTotalPaid({ ...t, payment: t.payments }))}</td>
                <td className="px-3 text-right">{fmt.money(0)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
