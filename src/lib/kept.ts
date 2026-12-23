import { fromClassic, readKey, removeKey } from "@/kit";
import { CLASSIC_KEYS, classicOpen, classicSaved, type Desk, type Open, type SavedLoan, sanitizeDesk, textOfOpen, textOfSaved } from "./desk";

/** The name of the desk in the kit's store, and the version of its shape. */
export const DRAFT = "loanlens.desk";
export const DRAFT_VERSION = 1;

/** Under these names this design notes what it has seen of the classic one. */
export const CLASSIC_OPEN = "loanlens.open";
const CLASSIC_SAVED = "loanlens.saved";

const classicValue = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** The loans that are open in the classic design, and the ones saved there. */
export const openInClassic = (): Open | null => classicOpen(classicValue);
const savedInClassic = (): SavedLoan[] => classicSaved(classicValue);
/** What was saved there since this design last took something over. */
export const newInClassic = () => fromClassic(CLASSIC_SAVED, savedInClassic(), textOfSaved);
/** From now on these loans of the classic design are known here. */
export const knowOpen = (open: Open): void => fromClassic(CLASSIC_OPEN, [textOfOpen(open)], String).taken();
/** The loans on the desk came from the classic design, and nobody has changed them here. */
export const isKnownOpen = (desk: Desk): boolean => !fromClassic(CLASSIC_OPEN, [textOfOpen(desk)], String).news.length;

/** Everything LoanLens keeps on this device: the desk of this design, and what lies in the classic one. */
export async function keptWork(): Promise<{ desk: Desk | null; classic: { open: number; saved: number } }> {
  const kept = await readKey<{ value?: unknown }>(DRAFT).catch(() => undefined);
  return { desk: sanitizeDesk(kept?.value), classic: { open: openInClassic()?.loans.length ?? 0, saved: savedInClassic().length } };
}

/** For the button on the privacy page, and only for it: it says that it takes away the work of both designs. */
export async function forgetWork(): Promise<void> {
  await removeKey(DRAFT);
  for (const key of Object.values(CLASSIC_KEYS)) window.localStorage.removeItem(key);
  for (const name of [CLASSIC_OPEN, CLASSIC_SAVED]) fromClassic(name, []).taken();
}
