import { readKey, removeKey } from "@/kit";
import { OLD_KEYS, readOldDesk, sanitizeDesk, type Desk } from "./desk";

/** The name of the desk in the kit's store, and the version of its shape. */
export const DRAFT = "loanlens.desk";
export const DRAFT_VERSION = 1;

const oldValue = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** What the version before this one left in localStorage. */
export const oldDesk = (): Desk | null => readOldDesk(oldValue);

/** Everything LoanLens keeps on this device: the desk, or what is left of the old version. */
export async function keptDesk(): Promise<Desk | null> {
  const kept = await readKey<{ value?: unknown }>(DRAFT).catch(() => undefined);
  return sanitizeDesk(kept?.value) ?? oldDesk();
}

export async function forgetDesk(): Promise<void> {
  await removeKey(DRAFT);
  for (const key of OLD_KEYS) window.localStorage.removeItem(key);
}
