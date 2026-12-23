"use client";
import { ArrowLeftRight, Flag, Mountain, SlidersHorizontal, Table2 } from "lucide-react";
import { type KeyboardEvent, useDeferredValue, useMemo, useRef, useState } from "react";
import { rtl, t } from "@/i18n";
import { type Draft, useCommands } from "@/kit";
import type { Tool } from "@/lib/desk";
import { nextPayment } from "@/lib/loan/extra";
import { MAX_SCENARIOS, resolve, type Resolved, type Scenario, type Unresolved } from "@/lib/loan/scenario";
import { useLocale } from "@/use-locale";
import { useFormat } from "../use-format";
import { useToday } from "../use-today";
import { Actions, Tabs } from "./bar";
import { Compare } from "./compare";
import { Dialogs, type Sheet } from "./dialogs";
import { Figures } from "./figures";
import { download, fileOf } from "./files";
import { Form } from "./form";
import { PayExtra, Rates, Refinancing, refinanceOf, risesOf, WhatCounts } from "./plans";
import { Report } from "./report";
import { type By, Schedule } from "./schedule";
import { useDesk } from "./use-desk";
import { Answer, mountainOf, View } from "./view";
import "./desk.css";

/** A loan that did not change is not worked out again. */
const known = new WeakMap<Scenario, { digits: number; result: Resolved | Unresolved }>();
function worked(loan: Scenario, digits: number): Resolved | Unresolved {
  const before = known.get(loan);
  if (before?.digits === digits) return before.result;
  const result = resolve(loan, digits);
  known.set(loan, { digits, result });
  return result;
}

const tools = (): { id: Exclude<Tool, "loan">; title: string }[] => [
  { id: "figures", title: t("Figures") },
  { id: "schedule", title: t("Schedule") },
  { id: "extra", title: t("Pay extra") },
  { id: "rates", title: t("If rates rise") },
  { id: "swap", title: t("Refinance") },
  { id: "counts", title: t("What counts") },
  { id: "compare", title: t("Compare") },
];

/** On a phone one thing is open at a time: five places, some with more than one tool. */
const places = (): { title: string; tools: readonly Tool[]; icon: typeof Flag }[] => [
  { title: t("Loan"), tools: ["loan"], icon: SlidersHorizontal },
  { title: t("Figures"), tools: ["figures", "schedule"], icon: Table2 },
  { title: t("Extra"), tools: ["extra"], icon: Flag },
  { title: t("What if"), tools: ["rates", "swap", "counts"], icon: Mountain },
  { title: t("Compare"), tools: ["compare"], icon: ArrowLeftRight },
];

function Status({ draft }: { draft: Draft }) {
  const text = draft.refused ? t("This browser keeps nothing between visits. Download or share what you need.") : draft.pending ? t("Saving") : draft.savedAt ? t("Saved on this device") : "";
  return (
    <p className="status" role="status">
      {text}
    </p>
  );
}

export function Workspace() {
  useLocale();
  const state = useDesk();
  const { desk, loan, tool, setTool, edit, history, draft } = state;
  const fmt = useFormat(desk.currency, desk.format);
  const today = useToday();
  const root = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const [day, setDay] = useState<number | null>(null);
  const [by, setBy] = useState<By>("year");
  const [open, setOpen] = useState<Sheet>(null);

  const results = useMemo(() => desk.loans.map((one) => worked(one, fmt.digits)), [desk.loans, fmt.digits]);
  const result = results[desk.active];
  // While something half typed does not work out, the last mountain stays, with the reason beside it.
  const [last, setLast] = useState<Resolved | null>(null);
  if (result.ok && result !== last) setLast(result);
  const shown = result.ok ? result : last?.scenario.id === loan.id ? last : null;
  const error = result.ok ? "" : result.error;
  const upcoming = useMemo(() => (shown ? nextPayment(shown.base.rows, today) : ""), [shown, today]);

  // The mountain follows the hand at once, the tables a moment later.
  const calm = useDeferredValue(shown);
  const front = useMemo(() => (calm ? mountainOf(calm) : null), [calm]);
  const panel = tool === "loan" ? "figures" : tool;
  const others = useMemo(() => (panel === "compare" ? results.filter((one, index): one is Resolved => one.ok && index !== desk.active) : []), [panel, results, desk.active]);
  const rises = useMemo(() => (panel === "rates" && shown ? risesOf(desk.plans, shown, today) : []), [panel, shown, desk.plans, today]);
  const swap = useMemo(() => (panel === "swap" && shown ? refinanceOf(desk.plans, shown, today) : null), [panel, shown, desk.plans, today]);

  const all = tools();
  const place = places().find((one) => one.tools.includes(tool)) ?? places()[0];
  const go = (next: Tool) => {
    setTool(next);
    // On a phone the new tool begins below the mountain, wherever the last one was scrolled to.
    const top = root.current?.offsetTop ?? 0;
    if (window.scrollY > top) window.scrollTo({ top });
  };
  const turn = (event: KeyboardEvent<HTMLDivElement>) => {
    // On a phone only the tabs of the open place are there.
    const near = all.filter((one) => document.getElementById(`tab-${one.id}`)?.offsetParent);
    const onward = (event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0) * (rtl() ? -1 : 1);
    const at = near.findIndex((one) => one.id === panel);
    const next = event.key === "Home" ? near[0] : event.key === "End" ? near.at(-1) : onward ? near[(at + onward + near.length) % near.length] : undefined;
    if (!next) return;
    event.preventDefault();
    go(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  useCommands([
    { id: "undo", title: t("Undo"), group: t("Loan"), keys: "mod+z", when: history.canUndo, run: history.undo },
    { id: "redo", title: t("Redo"), group: t("Loan"), keys: ["mod+shift+z", "mod+y"], when: history.canRedo, run: history.redo },
    { id: "excel", title: t("Download Excel file"), group: t("Loan"), keys: "mod+s", when: result.ok, also: "xlsx save export", run: () => void (result.ok ? download("xlsx", () => fileOf("xlsx", result)) : undefined) },
    { id: "csv", title: t("Download CSV file"), when: result.ok, also: "export", run: () => void (result.ok ? download("csv", () => fileOf("csv", result)) : undefined) },
    { id: "dates", title: t("Payment dates for your calendar"), when: result.ok, also: "ics calendar reminder", run: () => setOpen("dates") },
    { id: "print", title: t("Print or save as PDF"), when: result.ok, also: "report", run: () => window.print() },
    { id: "saved", title: t("Saved loans"), group: t("Loan"), keys: "mod+o", also: "open", run: () => setOpen("saved") },
    { id: "share", title: t("Share"), also: "link copy", run: () => setOpen("share") },
    { id: "copy-loan", title: t("Add a copy of this loan"), group: t("Loan"), keys: "n", when: desk.loans.length < MAX_SCENARIOS, also: "compare scenario", run: () => state.addCopy() },
    ...all.map((one, index) => ({ id: `tool-${one.id}`, title: one.title, group: t("Tools"), keys: String(index + 1), run: () => go(one.id) })),
  ]);

  return (
    <div className="desk" ref={root} data-place={tool === "loan" ? "loan" : "tool"} data-many={desk.loans.length > 1 ? "" : undefined}>
      <h1 className="sr-only">Loan and mortgage calculator</h1>
      <div className="desk-top">
        <div className="desk-bar">
          <Tabs state={state} />
          <Actions state={state} resolved={result.ok ? result : null} onSaved={() => setOpen("saved")} onShare={() => setOpen("share")} onCalendar={() => setOpen("dates")} />
        </div>
        <div className="view" data-old={error ? "" : undefined}>
          {shown ? (
            <>
              <Answer words={words} resolved={shown} error={error} fmt={fmt} />
              <View words={words} tool={panel} resolved={shown} error={error} others={others} rises={rises} swap={swap} day={day} onDay={setDay} next={upcoming} onExtra={(extra) => edit(extra, "flag")} fmt={fmt} />
            </>
          ) : (
            <p className="answer-more is-stuck" role="alert">
              {t(error)}
            </p>
          )}
        </div>
      </div>
      <div className="form-pane">
        <Form state={state} result={result} shown={shown} next={upcoming} fmt={fmt} />
        <Status draft={draft} />
      </div>
      <div className="tool">
        <div className="tool-tabs" role="tablist" aria-label={t("Tools")} data-single={place.tools.length < 2 ? "" : undefined} onKeyDown={turn}>
          {all.map((one) => (
            <button key={one.id} type="button" role="tab" id={`tab-${one.id}`} aria-selected={one.id === panel} aria-controls="tool-panel" tabIndex={one.id === panel ? 0 : -1} data-far={place.tools.includes(one.id) ? undefined : ""} onClick={() => go(one.id)}>
              {one.title}
            </button>
          ))}
        </div>
        <div className="tool-panel" role="tabpanel" id="tool-panel" aria-labelledby={`tab-${panel}`} data-tool={panel} key={panel}>
          {calm && front ? (
            <>
              {panel === "figures" ? <Figures resolved={calm} front={front} next={upcoming} day={day} onDay={setDay} fmt={fmt} /> : null}
              {panel === "schedule" ? <Schedule resolved={calm} front={front} next={upcoming} day={day} onDay={setDay} by={by} setBy={setBy} fmt={fmt} /> : null}
              {panel === "extra" ? <PayExtra state={state} resolved={calm} next={upcoming} fmt={fmt} /> : null}
              {panel === "rates" ? <Rates state={state} resolved={calm} rises={rises} today={today} fmt={fmt} /> : null}
              {panel === "swap" ? <Refinancing state={state} resolved={calm} found={swap} today={today} fmt={fmt} /> : null}
              {panel === "counts" ? <WhatCounts state={state} resolved={calm} fmt={fmt} /> : null}
              {panel === "compare" ? <Compare state={state} results={results} resolved={calm} fmt={fmt} /> : null}
            </>
          ) : (
            <p className="tool-lead">{t("Here is something to see as soon as the loan works out.")}</p>
          )}
        </div>
      </div>
      <nav className="places" aria-label={t("Parts of the calculator")}>
        {places().map((one) => {
          const here = one.tools.includes(tool);
          return (
            <button key={one.tools[0]} type="button" aria-current={here ? "true" : undefined} onClick={() => go(here ? tool : one.tools[0])}>
              <one.icon size={21} aria-hidden="true" />
              {one.title}
            </button>
          );
        })}
      </nav>
      <Dialogs sheet={open} onClose={() => setOpen(null)} state={state} resolved={result.ok ? result : null} today={today} fmt={fmt} />
      {shown ? <Report resolved={shown} fmt={fmt} /> : null}
    </div>
  );
}
