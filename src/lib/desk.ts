import { isIsoDate } from "./loan/dates";
import { CURRENCIES, LOCALES } from "./loan/format";
import { decodeShare, defaultScenario, encodeShare, MAX_NAME, MAX_SCENARIOS, MAX_TERM_YEARS, newId, sanitizeScenario, type Scenario } from "./loan/scenario";

/** A loan that was put aside under a name. */
export interface SavedLoan {
  id: string;
  name: string;
  /** ISO date and time, or empty when it is not known. */
  savedAt: string;
  currency: string;
  scenario: Scenario;
}

/** What somebody tries out with the loan in front. It changes nothing about the loan. Empty dates and null follow the loan. */
export interface Plans {
  /** "I want to be free of it by…" */
  by: string;
  /** "I can pay…" */
  pay: number | null;
  /** The day the rate goes up, and what stays then: the end or the payment. */
  riseFrom: string;
  riseKeeps: "end" | "payment";
  /** A new loan for the rest: from when, at which rate, for how long and at what cost. */
  swapFrom: string;
  swapRate: number | null;
  swapYears: number | null;
  swapCosts: number;
  swapAdds: boolean;
}

/** Everything somebody works on: up to four loans side by side, the saved ones, and how amounts are written. */
export interface Desk {
  loans: Scenario[];
  active: number;
  plans: Plans;
  currency: string;
  /** "auto" follows the language of the app, "browser" the one of the browser. Otherwise a code such as de-DE. */
  format: string;
  saved: SavedLoan[];
}

/** As many as somebody can save by hand. What arrives in another way is never cut off without a word. */
export const MAX_SAVED = 200;
const MOST_READ = 2000;
export const LETTERS = "ABCD";
export const SAMPLE_NAME = "The old lighthouse";
/** A fixed day, so that the page looks the same when it is built and when it is opened. */
export const SAMPLE_START = "2027-01-01";

export const sampleLoan = (): Scenario => ({ ...defaultScenario(SAMPLE_NAME, SAMPLE_START), id: "sample", extraPeriod: 200 });
export const noPlans: Plans = { by: "", pay: null, riseFrom: "", riseKeeps: "end", swapFrom: "", swapRate: null, swapYears: null, swapCosts: 0, swapAdds: false };
export const sampleDesk = (): Desk => ({ loans: [sampleLoan()], active: 0, plans: noPlans, currency: "NONE", format: "auto", saved: [] });

/** The places of the calculator. On a wide screen the loan itself is always there, on a phone it is one of them. */
export const TOOLS = ["loan", "figures", "schedule", "extra", "rates", "swap", "counts", "compare"] as const;
export type Tool = (typeof TOOLS)[number];
export const readTool = (value: unknown): Tool => TOOLS.find((tool) => isRecord(value) && value.tool === tool) ?? "loan";

/** A loan without the marks that every visit gives it anew, its parts in a fixed order: this changes only when somebody changes the loan. */
function plainLoan({ id: _id, extraEarlier, lumps, rateChanges, ...rest }: Scenario) {
  const dated = (list: Scenario["lumps"]) => list.map(({ date, amount }) => [date, amount]);
  return [Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)), dated(extraEarlier), dated(lumps), rateChanges.map(({ date, rate }) => [date, rate])] as const;
}

/** The same loan, whatever it is called. */
export const sameLoan = (one: Scenario, other: Scenario): boolean => JSON.stringify(plainLoan({ ...one, name: "", slot: 0 })) === JSON.stringify(plainLoan({ ...other, name: "", slot: 0 }));

/** Only the untouched example is on the desk: opening something may take its place. */
export const isSample = (desk: Desk): boolean => desk.loans.length === 1 && desk.loans[0].name === SAMPLE_NAME && sameLoan(desk.loans[0], sampleLoan());

const knownCurrency = (value: unknown, fallback = "NONE") => (CURRENCIES.some((one) => one.code === value) ? (value as string) : fallback);
const knownFormat = (value: unknown) => (value === "browser" || LOCALES.some((one) => one.code === value) ? (value as string) : "auto");
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function readPlans(value: unknown): Plans {
  if (!isRecord(value)) return noPlans;
  const day = (one: unknown) => (isIsoDate(one) ? one : "");
  const within = (one: unknown, max: number) => (typeof one === "number" && one >= 0 && one <= max ? one : null);
  return {
    by: day(value.by),
    pay: within(value.pay, 1e12),
    riseFrom: day(value.riseFrom),
    riseKeeps: value.riseKeeps === "payment" ? "payment" : "end",
    swapFrom: day(value.swapFrom),
    swapRate: within(value.swapRate, 100),
    swapYears: within(value.swapYears, MAX_TERM_YEARS),
    swapCosts: within(value.swapCosts, 1e12) ?? 0,
    swapAdds: value.swapAdds === true,
  };
}

function readSaved(value: unknown): SavedLoan[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.name === "string")
    .slice(0, MOST_READ)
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
    plans: readPlans(value.plans),
    currency: knownCurrency(value.currency),
    format: knownFormat(value.format),
    saved: readSaved(value.saved),
  };
}

/*
  The classic design of LoanLens keeps its own work at the same address, in localStorage under these names. It belongs
  to that design. Here it is read and copied, and never changed, moved or deleted.
*/
export const CLASSIC_KEYS = { session: "loanlens:session:v1", names: "loanlens:automatic-names:v1", saved: "loanlens:saved:v1", format: "loanlens:match-browser-format" } as const;
type Read = (key: string) => string | null;
/** What stands on a desk, without what was saved or tried out. */
export type Open = Pick<Desk, "loans" | "active" | "currency" | "format">;

const jsonAt = (read: Read, key: string): unknown => {
  try {
    return JSON.parse(read(key) ?? "null");
  } catch {
    return null;
  }
};

/** An untouched name of the classic design, "Scenario B", becomes the letter it stands for. */
function letterOf(name: string): number | null {
  const found = /^Scenario ([A-D])$/.exec(name);
  return found ? LETTERS.indexOf(found[1]) : null;
}

/** The loans that are open in the classic design. Null when there are none, or only the example it begins with. */
export function classicOpen(read: Read): Open | null {
  const session = jsonAt(read, CLASSIC_KEYS.session);
  const names = jsonAt(read, CLASSIC_KEYS.names);
  if (!isRecord(session) || !Array.isArray(session.scenarios) || session.scenarios.length === 0) return null;
  const loans = (session.scenarios as unknown[]).slice(0, MAX_SCENARIOS).map((raw, index) => {
    const loan = sanitizeScenario(raw, "", index);
    const letter = letterOf(loan.name);
    const untouched = letter !== null && (!Array.isArray(names) || names[index] === loan.name);
    return untouched ? { ...loan, name: "", slot: letter } : loan;
  });
  const found: Open = {
    loans,
    active: Math.min(loans.length - 1, Math.max(0, Math.round(Number(session.active)) || 0)),
    currency: knownCurrency(session.currency, "USD"),
    format: session.locale === "auto" && jsonAt(read, CLASSIC_KEYS.format) === true ? "browser" : knownFormat(session.locale),
  };
  // It writes its example down on the first visit, with the day of that visit as the start.
  const [only] = loans;
  const example = loans.length === 1 && only.name === "" && sameLoan(only, defaultScenario("", only.startDate)) && found.currency === "USD" && found.format === "auto";
  return example ? null : found;
}

/** The loans that were saved in the classic design. */
export const classicSaved = (read: Read): SavedLoan[] => readSaved(jsonAt(read, CLASSIC_KEYS.saved));

/** The loans on a desk as text. Which of them is in front is no change of the work. */
export const textOfOpen = ({ loans, currency, format }: Open): string => JSON.stringify([loans.map(plainLoan), currency, format]);
export const textOfSaved = ({ name, savedAt, currency, scenario }: SavedLoan): string => JSON.stringify([name, savedAt, currency, plainLoan(scenario)]);

/** Puts other loans on the desk, in place of the ones there. What was saved stays. */
export const putOn = (desk: Desk, open: Open): Desk => ({ ...open, plans: noPlans, saved: desk.saved });

/** A name that no saved loan has yet: "Boat", or else "Boat (2)". */
export function freeName(name: string, saved: readonly SavedLoan[]): string {
  let free = name;
  for (let count = 2; saved.some((one) => one.name === free); count++) free = `${name} (${count})`;
  return free;
}

/**
 * Adds saved loans of the classic design to the ones here. Two loans of one name both stay, the second one with a
 * number. One that is here already is not added again.
 */
export function takeOver(desk: Desk, news: readonly SavedLoan[]): Desk {
  const saved = [...desk.saved];
  for (const item of news) {
    if (saved.some((one) => one.currency === item.currency && one.name === item.name && sameLoan(one.scenario, item.scenario))) continue;
    saved.push({ ...item, id: newId(), name: freeName(item.name, saved) });
  }
  // The newest stands first, wherever it was saved.
  return { ...desk, saved: saved.sort((a, b) => b.savedAt.localeCompare(a.savedAt)) };
}

/** The loans in an address, "none" without any, "broken" when they cannot be read. Links of this design keep them behind the #, those of the classic one in ?s=. */
export function readLink(address: string): Pick<Desk, "loans" | "currency" | "format"> | "none" | "broken" {
  const url = new URL(address);
  const found = /^#s=(.*)$/.exec(url.hash)?.[1] ?? url.searchParams.get("s");
  if (found === null) return "none";
  const shared = decodeShare(found);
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

const packed = (desk: Pick<Desk, "loans" | "currency" | "format">): string => `#s=${encodeShare({ scenarios: desk.loans, currency: desk.currency, locale: desk.format })}`;
/** The way to the calculator with these loans on the desk, inside this design. */
export const wayTo = (desk: Pick<Desk, "loans" | "currency" | "format">): string => `/calculator/${packed(desk)}`;
/** A link for other people. It asks for this design, because the classic one cannot read it. */
export const linkTo = (origin: string, desk: Pick<Desk, "loans" | "currency" | "format">): string => `${origin}/calculator/?look=new${packed(desk)}`;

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
    extraEarlier: loan.extraEarlier.map((one) => ({ ...one, id: newId() })),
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
  return { ...editLoan(desk, { name: called }), saved: [item, ...desk.saved.filter((one) => one.name !== called)] };
}

/**
 * Opens a saved loan in place of the one in front or, `beside`, next to the others while there is room.
 * The currency belongs to the whole desk: it follows a loan that is alone on it.
 */
export function openSaved(desk: Desk, id: string, beside: boolean): Desk {
  const item = desk.saved.find((one) => one.id === id);
  if (!item) return desk;
  const loan: Scenario = { ...item.scenario, id: newId(), name: item.name };
  if (isSample(desk) || (desk.loans.length === 1 && !beside)) return { ...desk, loans: [loan], active: 0, currency: item.currency };
  if (beside && desk.loans.length < MAX_SCENARIOS) return { ...desk, loans: [...desk.loans, loan], active: desk.loans.length };
  return { ...desk, loans: desk.loans.map((one, index) => (index === desk.active ? loan : one)) };
}

/** How the loans of a link came onto the desk: alone, found there already, next to the others, or in their place. */
export type Opened = "alone" | "there" | "beside" | "instead";

/**
 * Opens the loans of a link without losing any. They join the ones on the desk when there is room.
 * Otherwise they take their place, and what was there goes to the saved loans. `called` names a loan without a name.
 */
export function openLink(desk: Desk, link: Pick<Desk, "loans" | "currency" | "format">, untouched: boolean, now: string, called: (loan: Scenario) => string): { desk: Desk; how: Opened } {
  if (untouched || isSample(desk)) return { desk: { ...desk, loans: link.loans, active: 0, plans: noPlans, currency: link.currency, format: link.format }, how: "alone" };
  const found = link.loans.map((loan) => desk.loans.findIndex((one) => sameLoan(one, loan)));
  // A link without a currency says nothing about it, so it goes with any.
  const fits = link.currency === "NONE" || link.currency === desk.currency;
  if (fits && found.every((index) => index >= 0)) return { desk: { ...desk, active: found[0] }, how: "there" };
  if (fits && desk.loans.length + link.loans.length <= MAX_SCENARIOS) {
    let loans = desk.loans;
    for (const loan of link.loans) loans = [...loans, loan.name ? loan : { ...loan, slot: freeSlot(loans) }];
    return { desk: { ...desk, loans, active: desk.loans.length }, how: "beside" };
  }
  const aside: SavedLoan[] = desk.loans
    .filter((loan) => !desk.saved.some((one) => sameLoan(one.scenario, loan)))
    .map((loan) => ({ id: newId(), name: called(loan), savedAt: now, currency: desk.currency, scenario: loan }));
  return { desk: { ...desk, loans: link.loans, active: 0, plans: noPlans, currency: link.currency, format: link.format, saved: [...aside, ...desk.saved] }, how: "instead" };
}

export const deleteSaved = (desk: Desk, id: string): Desk => ({ ...desk, saved: desk.saved.filter((one) => one.id !== id) });
