"use client";
import { useEffect, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import type { Desk } from "@/lib/desk";
import { forgetDesk, keptDesk } from "@/lib/kept";
import { useLocale } from "@/use-locale";

/** Removes the loans from this device, after asking once. */
export function ClearWork() {
  useLocale();
  const [desk, setDesk] = useState<Desk | null | undefined>(undefined);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    let here = true;
    keptDesk().then((found) => {
      if (here) setDesk(found);
    });
    return () => {
      here = false;
    };
  }, []);
  const clear = async () => {
    try {
      await forgetDesk();
      setDesk(null);
      setSure(false);
      toast.success(t("Your loans are gone from this device"));
    } catch {
      toast.error(t("The browser did not let LoanLens remove them. Clear the data of this site in the browser's settings."));
    }
  };
  const found = desk
    ? t("On this device: {open} on the desk and {saved} saved.", { open: plural(desk.loans.length, "{count} loan", "{count} loans"), saved: String(desk.saved.length) })
    : desk === null
      ? t("Nothing of yours is saved on this device.")
      : t("Looking for saved work");
  return (
    <div className="clear-work">
      <p role="status">{found}</p>
      {desk && !sure ? (
        <button type="button" className="button" onClick={() => setSure(true)}>
          {t("Clear saved work")}
        </button>
      ) : null}
      {desk && sure ? (
        <>
          <p>{t("This removes all of them for good. There is no undo.")}</p>
          <p>
            <button type="button" className="button" onClick={() => void clear()}>
              {t("Remove them all")}
            </button>{" "}
            <button type="button" className="quiet" onClick={() => setSure(false)}>
              {t("Keep them")}
            </button>
          </p>
        </>
      ) : null}
    </div>
  );
}
