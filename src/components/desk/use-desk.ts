"use client";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { t } from "@/i18n";
import { type Draft, type History, toast, useClassicWork, useDraft, useHistory } from "@/kit";
import { copyLoan, type Desk, editLoan, isSample, openLink, type Plans, putOn, readLink, readTool, sampleDesk, sanitizeDesk, takeOver, textOfOpen, type Tool, withoutLink } from "@/lib/desk";
import { CLASSIC_OPEN, DRAFT, DRAFT_VERSION, isKnownOpen, knowOpen, newInClassic, openInClassic } from "@/lib/kept";
import type { Scenario } from "@/lib/loan/scenario";
import { nameOf } from "@/lib/say";

export interface DeskState {
  desk: Desk;
  /** The loan in front. */
  loan: Scenario;
  tool: Tool;
  setTool: (tool: Tool) => void;
  /** Every change of the desk is one step to undo. Changes with the same label within a moment are one step. */
  change: History<Desk>["set"];
  /** Changes the loan in front. */
  edit: (patch: Partial<Scenario>, label?: string) => void;
  /** Puts a copy of the loan in front beside it, with something changed. */
  addCopy: (patch?: Partial<Scenario>) => void;
  /** Changes what is tried out with it. */
  plan: (patch: Partial<Plans>) => void;
  /** Brings a loan to the front. That is no change of the work. */
  show: (index: number) => void;
  history: History<Desk>;
  draft: Draft;
  undoable: (text: string) => void;
}

export function useDesk(): DeskState {
  const [first] = useState(sampleDesk);
  const history = useHistory<Desk>(first);
  const [tool, setTool] = useState<Tool>("loan");
  const desk = history.value;
  // The untouched example is nothing to keep. Once somebody has changed it every step counts, also the one back.
  const untouched = desk === first && !history.canUndo && !history.canRedo;
  const kept = useMemo(() => (untouched ? null : { ...desk, tool }), [untouched, desk, tool]);
  const draft = useDraft<unknown>(
    DRAFT,
    kept,
    (value) => {
      const found = sanitizeDesk(value);
      if (!found) return;
      history.reset(found);
      setTool(readTool(value));
    },
    DRAFT_VERSION,
  );

  const undoable = (text: string) => {
    toast(text, { action: { label: t("Undo"), onClick: history.undo } });
  };

  /** Opens the loans of the address, if there are any in it. */
  const openAddress = useEffectEvent((now: Desk, fresh: boolean): boolean => {
    const link = readLink(window.location.href);
    if (link === "none") return false;
    // The figures leave the address at once: a reload then keeps later changes.
    window.history.replaceState(null, "", withoutLink(window.location.href));
    if (link === "broken") {
      toast.error(t("This link cannot be read. A part of it may be missing."), { id: "link" });
      return false;
    }
    const { desk: next, how } = openLink(now, link, fresh, new Date().toISOString(), nameOf);
    if (how === "there") {
      history.amend(next);
      return true;
    }
    history.set(next);
    if (how === "beside") undoable(t("The link is open, beside what you had"));
    if (how === "instead") undoable(t("The link is open. What you had is under “Saved loans”."));
    return true;
  });

  /** What this visit began with, once that is known. */
  const [begunWith, setBegunWith] = useState<"desk" | "link" | null>(null);
  const begin = useEffectEvent(() => {
    // Loans saved in the classic design since the last visit join the list here. It keeps its own.
    const { news, taken } = newInClassic();
    const now = news.length ? takeOver(desk, news) : desk;
    if (news.length) {
      // They are noted as known only when they are part of the draft: a page may go away at any moment.
      flushSync(() => history.amend(now));
      taken();
    }
    setBegunWith(openAddress(now, untouched) ? "link" : "desk");
  });
  // The loans that are open in the classic design open here as well while nothing of one's own is on the desk.
  // Otherwise a message offers them when they have changed there.
  useClassicWork(CLASSIC_OPEN, {
    ready: begunWith !== null,
    empty: begunWith === "desk" && (isSample(desk) || isKnownOpen(desk)),
    read: () => {
      const there = openInClassic();
      if (!there) return null;
      if (textOfOpen(there) !== textOfOpen(desk)) return textOfOpen(there);
      knowOpen(there);
      return null;
    },
    open: () => {
      const there = openInClassic();
      if (!there) return;
      if (isSample(desk)) flushSync(() => history.amend((now) => putOn(now, there)));
      else {
        flushSync(() => history.set((now) => putOn(now, there)));
        undoable(t("The loans from the classic design are open"));
      }
    },
  });
  const again = useEffectEvent(() => void openAddress(desk, untouched));
  const begun = useRef(false);
  const { ready } = draft;
  useEffect(() => {
    if (!ready) return;
    if (!begun.current) {
      begun.current = true;
      // Not in the middle of drawing the page.
      void Promise.resolve().then(() => begin());
    }
    const listen = () => again();
    window.addEventListener("hashchange", listen);
    return () => window.removeEventListener("hashchange", listen);
  }, [ready]);

  return {
    desk,
    loan: desk.loans[desk.active],
    tool,
    setTool,
    change: history.set,
    edit: (patch, label) => history.set((now) => editLoan(now, patch), label ?? `${desk.active} ${Object.keys(patch).join()}`),
    addCopy: (patch = {}) => {
      history.set((now) => {
        const more = copyLoan(now);
        return more === now ? now : editLoan(more, patch);
      });
      undoable(t("A loan was added"));
    },
    plan: (patch) => history.set((now) => ({ ...now, plans: { ...now.plans, ...patch } }), `plan ${Object.keys(patch).join()}`),
    show: (index) => history.amend((now) => ({ ...now, active: index })),
    history,
    draft,
    undoable,
  };
}
