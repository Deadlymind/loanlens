"use client";
import { CalendarDays, Download, FileSpreadsheet, FileText, FolderOpen, Link2, Plus, Printer, Redo2, Undo2, X } from "lucide-react";
import { t } from "@/i18n";
import { SendMenu } from "@/kit";
import { copyLoan, removeLoan } from "@/lib/desk";
import { MAX_SCENARIOS, type Resolved } from "@/lib/loan/scenario";
import { nameOf } from "@/lib/say";
import { Menu, MenuItem } from "../menu";
import { once } from "../once";
import { download, fileOf } from "./files";
import type { DeskState } from "./use-desk";

/** The loans on the desk, one tab each. */
export function Tabs({ state }: { state: DeskState }) {
  const { desk, change, show, undoable } = state;
  return (
    <div className="loans" role="group" aria-label={t("Loans on the desk")}>
      {desk.loans.map((loan, index) => {
        const front = index === desk.active;
        return (
          // A short name stays whole, the longer ones give way.
          <span key={loan.id} className="loan-tab" data-front={front ? "" : undefined} data-short={[...nameOf(loan)].length < 12 ? "" : undefined}>
            <button type="button" aria-pressed={front} data-user-content={loan.name ? "" : undefined} onClick={() => show(index)}>
              {nameOf(loan)}
            </button>
            {front && desk.loans.length > 1 ? (
              <button
                type="button"
                className="loan-off"
                aria-label={t("Remove {name}", { name: nameOf(loan) })}
                title={t("Remove {name}", { name: nameOf(loan) })}
                onClick={() => {
                  change((now) => removeLoan(now, index), "remove");
                  undoable(t("{name} was removed", { name: nameOf(loan) }));
                }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            ) : null}
          </span>
        );
      })}
      {desk.loans.length < MAX_SCENARIOS ? (
        <button
          type="button"
          className="icon-button"
          aria-label={t("Add a copy of this loan")}
          title={t("Add a copy of this loan")}
          onClick={once(() => {
            change(copyLoan, "copy");
            undoable(t("A loan was added"));
          })}
        >
          <Plus size={20} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

interface ActionsProps {
  state: DeskState;
  /** The loan as it stands, or null while it does not work out: then there is nothing to download. */
  resolved: Resolved | null;
  onSaved: () => void;
  onShare: () => void;
  onCalendar: () => void;
}

/** What can be done with the work, always in the same place. */
export function Actions({ state, resolved, onSaved, onShare, onCalendar }: ActionsProps) {
  const { history } = state;
  return (
    <div className="actions">
      <button type="button" className="icon-button" aria-label={t("Undo")} title={t("Undo")} disabled={!history.canUndo} onClick={history.undo}>
        <Undo2 size={20} aria-hidden="true" className="turns" />
      </button>
      <button type="button" className="icon-button" aria-label={t("Redo")} title={t("Redo")} disabled={!history.canRedo} onClick={history.redo}>
        <Redo2 size={20} aria-hidden="true" className="turns" />
      </button>
      <span className="actions-gap" />
      <button type="button" className="quiet" aria-label={t("Saved loans")} title={t("Saved loans")} onClick={onSaved}>
        <FolderOpen size={19} aria-hidden="true" />
        <span className="menu-label">{t("Saved loans")}</span>
      </button>
      <button type="button" className="quiet" aria-label={t("Share")} title={t("Share")} onClick={onShare}>
        <Link2 size={19} aria-hidden="true" />
        <span className="menu-label">{t("Share")}</span>
      </button>
      <Menu label={t("Download")} icon={<Download size={19} aria-hidden="true" />} className="button is-small">
        {resolved ? (
          <>
            <MenuItem title={t("Excel")} note={t("Schedule, years and summary")} icon={<FileSpreadsheet size={20} aria-hidden="true" />} onClick={() => void download("xlsx", () => fileOf("xlsx", resolved))} />
            <MenuItem title={t("CSV")} note={t("Every payment, for any spreadsheet")} icon={<FileText size={20} aria-hidden="true" />} onClick={() => void download("csv", () => fileOf("csv", resolved))} />
            <MenuItem title={t("Payment dates")} note={t("For your calendar")} icon={<CalendarDays size={20} aria-hidden="true" />} onClick={onCalendar} />
            <MenuItem title={t("Print or save as PDF")} note={t("A report with every payment")} icon={<Printer size={20} aria-hidden="true" />} onClick={() => window.print()} />
            <SendMenu like={{ name: "loan.csv", type: "text/csv" }} make={async () => [await fileOf("csv", resolved)]} iconSize={20} />
          </>
        ) : (
          <p>{t("The loan does not work out yet, so there is nothing to download.")}</p>
        )}
      </Menu>
    </div>
  );
}
