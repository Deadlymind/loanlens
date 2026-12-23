"use client";
import Link from "next/link";
import { useState } from "react";
import { t } from "@/i18n";
import { wayTo } from "@/lib/desk";
import { type Basics, loanFrom, longerThan } from "@/lib/home";
import type { Formatter } from "@/lib/loan/format";
import type { Resolved } from "@/lib/loan/scenario";
import { siteConfig } from "@/lib/site";
import { useLocale } from "@/use-locale";

/** The schedule, and one line of it worked out in the open. */
export function Cents({ basics, resolved, fmt }: { basics: Basics; resolved: Resolved; fmt: Formatter }) {
  useLocale();
  const { rows } = resolved.schedule;
  const last = rows.length - 1;
  const shown = [...new Set([0, 1, 2, 3, 4, 5, last])].filter((index) => index <= last);
  const [picked, setPicked] = useState(0);
  const at = shown.includes(picked) ? picked : 0;
  const row = rows[at];
  const before = at ? rows[at - 1].balance : resolved.summary.principal;
  const minus = "−";
  return (
    <section className="cents" id="method" data-long={longerThan(13, fmt.money(resolved.summary.principal)) ? "" : undefined}>
      <div className="cents-words">
        <h2>Every line can be checked by hand</h2>
        <p>Amounts are counted in whole cents, and a fraction of a cent is rounded half up. Pick a line, and here is how it comes about.</p>
        <div className="sum" role="group" aria-label={t("Payment {number} worked out", { number: row.n })}>
          <p>
            <span>{t("Interest")}</span>
            <span dir="ltr">
              {fmt.money(before)} × {fmt.percent(row.rate)} ÷ 12
            </span>
            <strong className="is-interest">{fmt.money(row.interest)}</strong>
          </p>
          <p>
            <span>{t("Repaid")}</span>
            <span dir="ltr">
              {fmt.money(row.payment)} {minus} {fmt.money(row.interest)}
            </span>
            <strong>{fmt.money(row.principal)}</strong>
          </p>
          {row.extra > 0 ? (
            <p>
              <span>{t("Extra")}</span>
              <span />
              <strong className="is-saved">{fmt.money(row.extra)}</strong>
            </p>
          ) : null}
          <p className="sum-line">
            <span>{t("Still owed")}</span>
            <span dir="ltr">
              {fmt.money(before)} {minus} {fmt.money(row.principal + row.extra)}
            </span>
            <strong>{fmt.money(row.balance)}</strong>
          </p>
        </div>
      </div>
      <div className="cents-table">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("Date")}</th>
              <th scope="col">{t("Payment")}</th>
              <th scope="col">{t("Interest")}</th>
              <th scope="col">{t("Repaid")}</th>
              <th scope="col">{t("Still owed")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((index) => {
              const one = rows[index];
              return (
                <tr key={index} data-picked={index === at ? "" : undefined} data-gap={index === last && last > 6 ? "" : undefined}>
                  <th scope="row">
                    <button type="button" aria-pressed={index === at} onClick={() => setPicked(index)}>
                      {fmt.monthYear(one.date)}
                    </button>
                  </th>
                  <td>{fmt.money(one.payment + one.extra)}</td>
                  <td>{fmt.money(one.interest)}</td>
                  <td>{fmt.money(one.principal + one.extra)}</td>
                  <td>{fmt.money(one.balance)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="cents-end">
        <div>
          <p>LoanLens does arithmetic. It does not know your contract and gives no advice. Its tests work the same loans out a second time, in another way.</p>
          <p className="cents-links">
            <Link className="linklike" href="/faq/">
              How it is worked out
            </Link>
            <a className="linklike" href={`${siteConfig.source}/tree/new-design/src/lib/loan`} target="_blank" rel="noreferrer">
              View source
            </a>
          </p>
        </div>
        <Link className="button" href={wayTo({ loans: [loanFrom(basics)], currency: fmt.currency, format: "auto" })}>
          Open this loan in the calculator
        </Link>
      </div>
    </section>
  );
}
