"use client";
import { Copy, Search, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { plural, t } from "@/i18n";
import { copy } from "@/kit";
import { deleteSaved, freeName, isSample, linkTo, MAX_SAVED, openSaved, type SavedLoan, saveLoan } from "@/lib/desk";
import { addMonths } from "@/lib/loan/dates";
import { upcoming } from "@/lib/loan/calendar";
import { describeMonths, type Formatter, makeFormatter } from "@/lib/loan/format";
import { MAX_NAME, MAX_SCENARIOS, type Resolved } from "@/lib/loan/scenario";
import { nameOf } from "@/lib/say";
import { Dialog } from "../dialog";
import { Choice, DateField, SelectField } from "../fields";
import { once, single } from "../once";
import { calendarOf, download } from "./files";
import type { DeskState } from "./use-desk";

/* ---------- Saved loans ---------- */

function SavedItem({ item, state, onClose, fmt }: { item: SavedLoan; state: DeskState; onClose: () => void; fmt: Formatter }) {
  const { desk, change, setTool, undoable } = state;
  const own = makeFormatter(item.currency, fmt.locale ?? "auto");
  const { scenario } = item;
  const amount = scenario.amountMode === "price" ? scenario.price : scenario.amount;
  const what = [scenario.solve === "amount" ? "" : own.field(amount), scenario.solve === "rate" ? "" : own.percent(scenario.rate), scenario.solve === "term" ? "" : describeMonths(scenario.termYears * 12 + scenario.termMonths)].filter(Boolean).join(", ");
  const open = (beside: boolean) => {
    change((now) => openSaved(now, item.id, beside));
    if (beside) setTool("compare");
    onClose();
    const alone = desk.loans.length === 1 && !beside;
    // The figures of two currencies cannot stand on one desk without a word.
    undoable(!alone && item.currency !== desk.currency ? t("{name} is open. It was saved in {currency}, and the desk counts in another one.", { name: item.name, currency: item.currency === "NONE" ? t("No symbol (2 decimals)") : item.currency }) : t("{name} is open", { name: item.name }));
  };
  return (
    <li>
      <p>
        <strong data-user-content="" dir="auto">{item.name}</strong>
        <small>{item.savedAt ? t("{what}. Saved on {date}", { what: `${what}${item.currency === "NONE" ? "" : ` ${item.currency}`}`, date: fmt.date(item.savedAt.slice(0, 10)) }) : what}</small>
      </p>
      <button type="button" className="quiet is-take" aria-label={t("Open {name}", { name: item.name })} onClick={() => open(false)}>
        {t("Open")}
      </button>
      {desk.loans.length < MAX_SCENARIOS && !isSample(desk) ? (
        <button type="button" className="quiet is-take" aria-label={t("Compare {name}", { name: item.name })} onClick={() => open(true)}>
          {t("Compare")}
        </button>
      ) : null}
      <button
        type="button"
        className="icon-button"
        aria-label={t("Delete {name}", { name: item.name })}
        title={t("Delete {name}", { name: item.name })}
        onClick={once(() => {
          change((now) => deleteSaved(now, item.id));
          undoable(t("{name} was deleted", { name: item.name }));
        })}
      >
        <Trash2 size={18} aria-hidden="true" />
      </button>
    </li>
  );
}

function Saved({ state, onClose, fmt }: { state: DeskState; onClose: () => void; fmt: Formatter }) {
  const { desk, loan, change, undoable } = state;
  // "Loan A" may be the name of another one by now. Only a name somebody gave is saved again under the same name.
  const [name, setName] = useState(() => (loan.name ? nameOf(loan) : freeName(nameOf(loan), desk.saved)));
  const [search, setSearch] = useState("");
  const called = name.trim();
  const there = desk.saved.some((one) => one.name === called);
  const full = desk.saved.length >= MAX_SAVED && !there;
  const wanted = search.trim().toLowerCase();
  const found = desk.saved.filter((one) => one.name.toLowerCase().includes(wanted));
  return (
    <>
      <form
        className="save-as"
        onSubmit={(event) => {
          event.preventDefault();
          if (!called || full) return;
          change((now) => saveLoan(now, called, new Date().toISOString()));
          undoable(there ? t("{name} was replaced", { name: called }) : t("{name} is saved", { name: called }));
        }}
      >
        <div className="field">
          <label className="name" htmlFor="save-name">
            {t("Save the loan in front as")}
          </label>
          <div className="box">
            <input id="save-name" value={name} maxLength={MAX_NAME} autoComplete="off" spellCheck={false} aria-describedby="save-why" onChange={(event) => setName(event.target.value)} />
          </div>
        </div>
        <button type="submit" className="button" disabled={!called || full} onClick={single}>
          {there ? t("Replace") : t("Save")}
        </button>
        <p id="save-why" className="aside">
          {full ? t("There is room for {count} saved loans. Delete one to make room.", { count: MAX_SAVED }) : there ? t("There is a saved loan of this name. It will be replaced.") : called ? t("It stays on this device.") : t("Give it a name first.")}
        </p>
      </form>
      {desk.saved.length > 7 ? (
        <div className="field">
          <label className="name" htmlFor="save-search">
            {t("Find a saved loan")}
          </label>
          <div className="box">
            <input id="save-search" type="search" value={search} data-search-field="" onChange={(event) => setSearch(event.target.value)} />
            <Search size={18} aria-hidden="true" />
          </div>
        </div>
      ) : null}
      {desk.saved.length === 0 ? (
        <p className="nothing">{t("Nothing is saved yet. Saved loans stay here until you delete them, also when you start another one.")}</p>
      ) : found.length === 0 ? (
        <p className="nothing">{t("No saved loan has “{search}” in its name.", { search: search.trim() })}</p>
      ) : (
        <ul className="saved">
          {found.map((item) => (
            <SavedItem key={item.id} item={item} state={state} onClose={onClose} fmt={fmt} />
          ))}
        </ul>
      )}
    </>
  );
}

/* ---------- Share ---------- */

function Share({ state }: { state: DeskState }) {
  const { desk } = state;
  const link = linkTo(window.location.origin, desk);
  return (
    <>
      <p>{plural(desk.loans.length, "This link opens the loan on your desk.", "This link opens the {count} loans on your desk.")}</p>
      <div className="share-link">
        <div className="box">
          <input readOnly value={link} aria-label={t("Link")} data-user-content="" dir="ltr" onFocus={(event) => event.target.select()} />
        </div>
        <button type="button" className="button" onClick={() => void copy(link, t("Link copied"))}>
          <Copy size={18} aria-hidden="true" />
          {t("Copy")}
        </button>
        {"share" in navigator ? (
          <button
            type="button"
            className="quiet is-take"
            onClick={() => {
              // Somebody who closes the sheet again has decided: nothing went wrong.
              navigator.share({ url: link, title: nameOf(state.loan) }).catch(() => undefined);
            }}
          >
            <Share2 size={18} aria-hidden="true" />
            {t("Send it with another app")}
          </button>
        ) : null}
      </div>
      <p className="aside">{t("The names and figures are in the link itself, so whoever has it can read them. No server gets to see them. Later changes do not reach a link that is already out.")}</p>
    </>
  );
}

/* ---------- Payment dates ---------- */

type Count = "12" | "36" | "all";
type Remind = "none" | "0" | "1" | "3" | "7";

function Calendar({ resolved, today, onClose, fmt }: { resolved: Resolved; today: string; onClose: () => void; fmt: Formatter }) {
  const { rows } = resolved.schedule;
  const last = rows[rows.length - 1].date;
  const [from, setFrom] = useState(today > resolved.scenario.startDate && today <= last ? today : addMonths(resolved.scenario.startDate, 0));
  const [count, setCount] = useState<Count>("12");
  const [remind, setRemind] = useState<Remind>("1");
  const [amounts, setAmounts] = useState<"yes" | "no">("yes");
  const entries = upcoming(rows, from, count === "all" ? null : Number(count));
  return (
    <form
      className="dates"
      onSubmit={(event) => {
        event.preventDefault();
        if (!entries.length) return;
        void download("ics", () => calendarOf(resolved, { from, count: count === "all" ? null : Number(count), remindDays: remind === "none" ? null : Number(remind), amounts: amounts === "yes" }, fmt));
        onClose();
      }}
    >
      <div className="row">
        <DateField label={t("From")} value={from} onChange={setFrom} />
        <SelectField
          label={t("Reminder")}
          value={remind}
          onChange={setRemind}
          options={[
            { value: "none", label: t("None") },
            { value: "0", label: t("On the day") },
            { value: "1", label: plural(1, "{count} day before", "{count} days before") },
            { value: "3", label: plural(3, "{count} day before", "{count} days before") },
            { value: "7", label: plural(7, "{count} day before", "{count} days before") },
          ]}
        />
      </div>
      <Choice
        label={t("Payments")}
        value={count}
        onChange={setCount}
        options={[
          { value: "12", label: t("The next {count}", { count: 12 }) },
          { value: "36", label: t("The next {count}", { count: 36 }) },
          { value: "all", label: t("All") },
        ]}
      />
      <Choice
        label={t("Amounts in the calendar")}
        value={amounts}
        onChange={setAmounts}
        options={[
          { value: "yes", label: t("With amounts") },
          { value: "no", label: t("Dates only") },
        ]}
      />
      <p id="dates-what" role="status">
        {entries.length ? `${plural(entries.length, "{count} entry", "{count} entries")}: ${fmt.date(entries[0].date)} – ${fmt.date(entries[entries.length - 1].date)}` : t("No payment is due from that day on.")}
      </p>
      <button type="submit" className="button" disabled={!entries.length} aria-describedby="dates-what">
        {t("Download the calendar file")}
      </button>
      <p className="aside">{t("Open the file to add the dates to your calendar. A new file for the same loan replaces them instead of adding them twice.")}</p>
    </form>
  );
}

export type Sheet = "saved" | "share" | "dates" | null;

export function Dialogs({ sheet, onClose, state, resolved, today, fmt }: { sheet: Sheet; onClose: () => void; state: DeskState; resolved: Resolved | null; today: string; fmt: Formatter }) {
  return (
    <>
      <Dialog open={sheet === "saved"} title={t("Saved loans")} onClose={onClose}>
        <Saved state={state} onClose={onClose} fmt={fmt} />
      </Dialog>
      <Dialog open={sheet === "share"} title={t("Share")} onClose={onClose}>
        <Share state={state} />
      </Dialog>
      <Dialog open={sheet === "dates" && resolved !== null} title={t("Payment dates")} onClose={onClose}>
        {resolved ? <Calendar resolved={resolved} today={today} onClose={onClose} fmt={fmt} /> : null}
      </Dialog>
    </>
  );
}
