"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { forgetWork, keptWork } from "@/lib/kept";
import { useLocale } from "@/use-locale";

type Kept = Awaited<ReturnType<typeof keptWork>>;

/** Removes the loans of both designs from this device, after asking once. */
export function ClearWork() {
  useLocale();
  const [kept, setKept] = useState<Kept | null>(null);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    let here = true;
    keptWork().then((found) => {
      if (here) setKept(found);
    });
    return () => {
      here = false;
    };
  }, []);
  const clear = async () => {
    try {
      await forgetWork();
      setKept(await keptWork());
      setSure(false);
      toast.success(t("Your loans are gone from this device"));
    } catch {
      toast.error(t("The browser did not let LoanLens remove them. Clear the data of this site in the browser's settings."));
    }
  };
  const classic = kept !== null && kept.classic.open + kept.classic.saved > 0;
  const any = kept !== null && (kept.desk !== null || classic);
  return (
    <div className="clear-work">
      <div role="status">
        {kept === null ? <p>{t("Looking for saved work")}</p> : null}
        {kept && !any ? <p>{t("Nothing of yours is saved on this device.")}</p> : null}
        {kept?.desk ? <p>{t("Loans in this design: {open} on the desk, {saved} saved.", { open: kept.desk.loans.length, saved: kept.desk.saved.length })}</p> : null}
        {kept && classic ? <p>{t("Loans in the classic design: {open} open, {saved} saved.", { open: kept.classic.open, saved: kept.classic.saved })}</p> : null}
      </div>
      {any && !sure ? (
        <button type="button" className="button" onClick={() => setSure(true)}>
          {t("Clear saved work")}
        </button>
      ) : null}
      {any && sure ? (
        <>
          <p>{t("This removes the loans of both designs for good. There is no undo.")}</p>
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
