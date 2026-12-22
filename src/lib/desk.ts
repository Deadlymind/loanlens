import { newId, sanitizeScenario, decodeShare, defaultScenario, encodeShare, MAX_NAME, MAX_SCENARIOS, type Scenario } from "./loan/scenario";
import { CURRENCIES, LOCALES } from "./loan/format";

/** A loan that was put aside under a name. */
export interface SavedLoan {
  id: string;
  name: string;
  /** ISO date and time, or empty when it is not known. */
  savedAt: string;
  currency: string;
  scenario: Scenario;
}

/** Everything somebody works on: up to four loans side by side, the saved ones, and how amounts are written. */
export interface Desk {
  loans: Scenario[];
  active: number;
  currency: string;
  /** "auto" follows the language of the app, "browser" the one of the browser. Otherwise a code such as de-DE. */
  format: string;
  saved: SavedLoan[];
}

export const MAX_SAVED = 100;
export const LETTERS = "ABCD";
export const SAMPLE_NAME = "The old lighthouse";
/** A fixed day, so that the page looks the same when it is built and when it is opened. */
export const SAMPLE_START = "2027-01-01";

export const sampleLoan = (): Scenario => ({ ...defaultScenario(SAMPLE_NAME, SAMPLE_START), id: "sample", extraPeriod: 200 });
export const sampleDesk = (): Desk => ({ loans: [sampleLoan()], active: 0, currency: "NONE", format: "auto", saved: [] });

/** Only the untouched example is on the desk: opening something may take its place. */
export const isSample = (desk: Desk): boolean => desk.loans.length === 1 && desk.loans[0].id === "sample" && desk.loans[0].name === SAMPLE_NAME;

const knownCurrency = (value: unknown, fallback = "NONE") => (CURRENCIES.some((one) => one.code === value) ? (value as string) : fallback);
const knownFormat = (value: unknown) => (value === "browser" || LOCALES.some((one) => one.code === value) ? (value as string) : "auto");
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function readSaved(value: unknown): SavedLoan[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.name === "string")
    .slice(0, MAX_SAVED)
    .map((item) => {
      const name = [...(item.name as string).trim()].slice(0, MAX_NAME).join("");
      return {
        id: typeof item.id === "string" ? item.id : newId(),
        name,
        savedAt: typeof item.savedAt === "string" && !Number.isNaN(Date.parse(item.savedAt)) ? item.savedAt : "",
        currency: knownCurrency(item.currency, "USD"),
        scenario: sanitizeScenario(item.scenario, name),
      };
    });
}

/** A desk from storage: only what is valid is kept, and there is always at least one loan. */
export function sanitizeDesk(value: unknown): Desk | null {
  if (!isRecord(value) || !Array.isArray(value.loans) || value.loans.length === 0) return null;
  const loans = value.loans.slice(0, MAX_SCENARIOS).map((raw, index) => ({ ...sanitizeScenario(raw, "", index), id: isRecord(raw) && typeof raw.id === "string" && raw.id ? raw.id : newId() }));
  return {
    loans,
    active: Math.min(loans.length - 1, Math.max(0, Math.round(Number(value.active)) || 0)),
    currency: knownCurrency(value.currency),
    format: knownFormat(value.format),
    saved: readSaved(value.saved),
  };
}

/* The keys of the version before this one, in localStorage. */
export const OLD_KEYS = ["loanlens:session:v1", "loanlens:automatic-names:v1", "loanlens:saved:v1", "loanlens:match-browser-format"] as const;

/** An untouched name of the old version, "Scenario B", becomes the letter it stands for. */
function letterOf(name: string): number | null {
  const found = /^Scenario ([A-D])$/.exec(name);
  return found ? LETTERS.indexOf(found[1]) : null;
}

/** What the old version left on this device, or null when there is nothing. */
export function readOldDesk(read: (key: string) => string | null): Desk | null {
  const json = (key: string): unknown => {
    try {
      return JSON.parse(read(key) ?? "null");
    } catch {
      return null;
    }
  };
  const session = json(OLD_KEYS[0]);
  const automatic = json(OLD_KEYS[1]);
  const saved = readSaved(json(OLD_KEYS[2]));
  const hasLoans = isRecord(session) && Array.isArray(session.scenarios) && session.scenarios.length > 0;
  if (!hasLoans && saved.length === 0) return null;
  if (!hasLoans) return { ...sampleDesk(), saved };

  const loans = (session.scenarios as unknown[]).slice(0, MAX_SCENARIOS).map((raw, index) => {
    const loan = sanitizeScenario(raw, "", index);
    const letter = letterOf(loan.name);
    const untouched = letter !== null && (!Array.isArray(automatic) || automatic[index] === loan.name);
    return untouched ? { ...loan, name: "", slot: letter } : loan;
  });
  return {
    loans,
    active: Math.min(loans.length - 1, Math.max(0, Math.round(Number(session.active)) || 0)),
    currency: knownCurrency(session.currency, "USD"),
    format: session.locale === "auto" && json(OLD_KEYS[3]) === true ? "browser" : knownFormat(session.locale),
    saved,
  };
}

/** The loans in an address, "none" without any, "broken" when they cannot be read. New links keep them behind the #, old ones had ?s=. */
export function readLink(address: string): Pick<Desk, "loans" | "currency" | "format"> | "none" | "broken" {
  const url = new URL(address);
  const behind = /^#s=(.*)$/.exec(url.hash)?.[1];
  const packed = behind ?? url.searchParams.get("s");
  if (packed === null || packed === undefined) return "none";
  const shared = decodeShare(packed);
  if (!shared) return "broken";
  const labels = url.searchParams.get("labels") ?? "";
  const loans = shared.scenarios.map((loan, index) => {
    const letter = letterOf(loan.name);
    return letter !== null && labels.includes(String(index)) ? { ...loan, name: "", slot: letter } : loan;
  });
  return { loans, currency: knownCurrency(shared.currency, "USD"), format: knownFormat(shared.locale) };
}

/** The address without the loans in it, so that a reload keeps later changes. */
export function withoutLink(address: string): string {
  const url = new URL(address);
  url.searchParams.delete("s");
  url.searchParams.delete("labels");
  if (url.hash.startsWith("#s=")) url.hash = "";
  return url.pathname + url.search + url.hash;
}

export const linkTo = (origin: string, desk: Pick<Desk, "loans" | "currency" | "format">): string =>
  `${origin}/calculator/#s=${encodeShare({ scenarios: desk.loans, currency: desk.currency, locale: desk.format })}`;

const freeSlot = (loans: readonly Scenario[]): number => {
  const taken = loans.map((loan) => (loan.name ? -1 : loan.slot));
  const free = [0, 1, 2, 3].find((slot) => !taken.includes(slot));
  return free ?? 0;
};

export const editLoan = (desk: Desk, patch: Partial<Scenario>): Desk => ({ ...desk, loans: desk.loans.map((loan, index) => (index === desk.active ? { ...loan, ...patch } : loan)) });

/** A copy of the loan in front, next to it: one thing can then be changed at a time. */
export function copyLoan(desk: Desk): Desk {
  if (desk.loans.length >= MAX_SCENARIOS) return desk;
  const loan = desk.loans[desk.active];
  const copy: Scenario = {
    ...loan,
    id: newId(),
    name: "",
    slot: freeSlot(desk.loans),
    lumps: loan.lumps.map((lump) => ({ ...lump, id: newId() })),
    rateChanges: loan.rateChanges.map((change) => ({ ...change, id: newId() })),
  };
  return { ...desk, loans: [...desk.loans, copy], active: desk.loans.length };
}

export function removeLoan(desk: Desk, index: number): Desk {
  if (desk.loans.length < 2) return desk;
  const loans = desk.loans.filter((_, at) => at !== index);
  const active = index < desk.active ? desk.active - 1 : desk.active;
  return { ...desk, loans, active: Math.min(loans.length - 1, active) };
}

/** Puts the loan in front aside under a name. A saved loan of that name is replaced. */
export function saveLoan(desk: Desk, name: string, now: string): Desk {
  const called = [...name.trim()].slice(0, MAX_NAME).join("");
  const item: SavedLoan = { id: newId(), name: called, savedAt: now, currency: desk.currency, scenario: { ...desk.loans[desk.active], name: called } };
  return { ...editLoan(desk, { name: called }), saved: [item, ...desk.saved.filter((one) => one.name !== called)].slice(0, MAX_SAVED) };
}

/** Opens a saved loan next to the others. It takes the place of the untouched example, and of the loan in front when all four places are taken. */
export function openSaved(desk: Desk, id: string): Desk {
  const item = desk.saved.find((one) => one.id === id);
  if (!item) return desk;
  const loan: Scenario = { ...item.scenario, id: newId(), name: item.name };
  if (isSample(desk)) return { ...desk, loans: [loan], active: 0, currency: item.currency };
  if (desk.loans.length < MAX_SCENARIOS) return { ...desk, loans: [...desk.loans, loan], active: desk.loans.length };
  return { ...desk, loans: desk.loans.map((one, index) => (index === desk.active ? loan : one)) };
}

export const deleteSaved = (desk: Desk, id: string): Desk => ({ ...desk, saved: desk.saved.filter((one) => one.id !== id) });
