"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { flushSync } from "react-dom";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, BookmarkPlus, Check, ChevronDown, Copy, Download, FileSpreadsheet, FileText, FolderOpen, Globe, Plus, Printer, RotateCcw, Share2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fileStem, scheduleCsv, scheduleXlsx } from "@/lib/loan/export";
import { CURRENCIES, FREQUENCY_LABELS, LOCALES, makeFormatter } from "@/lib/loan/format";
import { MAX_SCENARIOS, decodeShare, defaultScenario, encodeShare, newId, resolve, sanitizeScenario, type Scenario } from "@/lib/loan/scenario";
import { methodNotes, terms } from "@/lib/terms";
import { cn } from "@/lib/utils";
import { CompareView } from "./compare-view";
import { SelectField, TextField } from "./fields";
import { InputsPanel } from "./inputs";
import { Overview } from "./overview";
import { PrintReport } from "./print-report";
import { ScheduleView } from "./schedule-view";

const SESSION_KEY = "loanlens:session:v1";
const SAVED_KEY = "loanlens:saved:v1";
const LETTERS = "ABCD";
const BROWSER_FORMAT_KEY = "loanlens:match-browser-format";
const AUTO_NAMES_KEY = "loanlens:automatic-names:v1";

// Only the app's untouched defaults are localized. Keep names in saved loans
// and the v1 share payload literal, even when they match a UI dictionary key.
function displayName(name: string, automatic: boolean) {
  if (!automatic) return name;
  if (/^Scenario [A-D1-4]$/.test(name)) return t("Scenario {letter}", { letter: name.slice(-1) });
  if (name === "30-year example" || name === "With 100 extra a month") return t(name);
  return name;
}

function NameNotice({ message, name, automatic = false }: { message: string; name: string; automatic?: boolean }) {
  useLocale();
  return <span translate="no">{t(message, { name: displayName(name, automatic) })}</span>;
}

interface Session {
  scenarios: Scenario[];
  automatic: boolean[];
  active: number;
  currency: string;
  locale: string;
}

interface SavedItem {
  id: string;
  name: string;
  savedAt: string;
  currency: string;
  scenario: Scenario;
}

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function loadSession(shared: string | null, labels: string): { session: Session; fromLink: "ok" | "bad" | null } {
  if (shared) {
    const decoded = decodeShare(shared);
    if (decoded) {
      const automatic = decoded.scenarios.map((_, i) => labels.includes(String(i)));
      return { session: { ...decoded, automatic, active: 0 }, fromLink: "ok" };
    }
  }
  const stored = readJson(SESSION_KEY) as Partial<Session> | null;
  if (stored && Array.isArray(stored.scenarios) && stored.scenarios.length > 0) {
    const scenarios = stored.scenarios.slice(0, MAX_SCENARIOS).map((raw, index) => sanitizeScenario(raw, `Scenario ${LETTERS[index]}`));
    const remembered = readJson(AUTO_NAMES_KEY);
    const automatic = scenarios.map((item, i) =>
      Array.isArray(remembered) ? remembered[i] === item.name : item.name === `Scenario ${LETTERS[i]}`,
    );
    return {
      session: {
        scenarios,
        automatic,
        active: Math.min(scenarios.length - 1, Math.max(0, Number(stored.active) || 0)),
        currency: typeof stored.currency === "string" ? stored.currency : "USD",
        locale: typeof stored.locale === "string" ? stored.locale : "auto",
      },
      fromLink: shared ? "bad" : null,
    };
  }
  return { session: { scenarios: [defaultScenario()], automatic: [true], active: 0, currency: "USD", locale: "auto" }, fromLink: shared ? "bad" : null };
}

function loadSaved(): SavedItem[] {
  const stored = readJson(SAVED_KEY);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((item): item is SavedItem => !!item && typeof item === "object" && typeof (item as SavedItem).name === "string")
    .slice(0, 100)
    .map((item) => ({
      id: typeof item.id === "string" ? item.id : newId(),
      name: item.name.slice(0, 40),
      savedAt: typeof item.savedAt === "string" ? item.savedAt : "",
      currency: typeof item.currency === "string" ? item.currency : "USD",
      scenario: sanitizeScenario(item.scenario, item.name),
    }));
}

function download(data: string | Uint8Array, name: string, type: string) {
  const blob = new Blob([data as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const subscribe = () => () => {};

/** The calculator needs the browser (saved state, number formats), so it renders after hydration. */
export function Calculator() {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const params = useSearchParams();
  if (!mounted) return <CalculatorSkeleton />;
  return <Workspace shared={params.get("s")} labels={params.get("labels") ?? ""} />;
}

export function CalculatorSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6" aria-busy="true">
      <div className="h-9 w-72 animate-pulse rounded-lg bg-muted" />
      <div className="mt-5 grid gap-6 lg:grid-cols-[23.5rem_1fr]">
        <div className="h-[36rem] animate-pulse rounded-2xl bg-muted" />
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-2xl bg-muted" />
          <div className="h-72 animate-pulse rounded-2xl bg-muted" />
        </div>
      </div>
      <p className="sr-only">Loading the calculator…</p>
    </div>
  );
}

function Workspace({ shared, labels }: { shared: string | null; labels: string }) {
  const lang = useLocale();
  const [initial] = useState(() => loadSession(shared, labels));
  const [session, setSession] = useState<Session>(initial.session);
  const [saved, setSaved] = useState<SavedItem[]>(loadSaved);
  const [tab, setTab] = useState("overview");
  const [dialog, setDialog] = useState<null | "save" | "saved" | "share">(null);
  const [saveName, setSaveName] = useState<string | null>(null);
  const [shareLink, setShareLink] = useState("");
  const [copiedLink, setCopiedLink] = useState("");
  const shareUrl = lang === "en" ? shareLink : `${shareLink}&lang=${lang}`;
  const copied = copiedLink === shareUrl;
  const [printedOn, setPrintedOn] = useState<string | null>(null);

  // Keep the v1 number-format setting and any explicitly selected locale intact.
  // In automatic mode, use the interface language unless the user chose the browser.
  const [matchBrowser, setMatchBrowser] = useState(() => readJson(BROWSER_FORMAT_KEY) === true);
  const followLanguage = session.locale === "auto" && lang !== "en" && !matchBrowser;
  const numberLocale = followLanguage ? lang : session.locale;
  const fmt = useMemo(() => makeFormatter(session.currency, numberLocale), [session.currency, numberLocale]);
  const resolved = useMemo(() => session.scenarios.map((scenario, index) => {
    const name = lang === "en" ? scenario.name : displayName(scenario.name, session.automatic[index]);
    return resolve({ ...scenario, name }, fmt.digits);
  }), [session.scenarios, session.automatic, fmt.digits, lang]);
  const active = Math.min(session.active, session.scenarios.length - 1);
  const current = resolved[active];
  const scenario = current.scenario;

  useEffect(() => {
    const { automatic, ...stored } = session;
    writeJson(SESSION_KEY, stored);
    writeJson(AUTO_NAMES_KEY, stored.scenarios.map((item, i) => automatic[i] ? item.name : null));
  }, [session]);

  useEffect(() => {
    writeJson(SAVED_KEY, saved);
  }, [saved]);

  // A shared link is read once, then removed from the address bar so a reload keeps later edits.
  useEffect(() => {
    if (!initial.fromLink) return;
    const address = new URL(window.location.href);
    address.searchParams.delete("s");
    address.searchParams.delete("labels");
    window.history.replaceState(window.history.state, "", address);
    if (initial.fromLink === "ok") toast.success("Opened the shared scenario");
    else toast.error("That link could not be read, so your last session was opened instead");
  }, [initial.fromLink]);

  // Ctrl+P and the browser's own Print menu get the report too.
  useEffect(() => {
    const before = () => flushSync(() => setPrintedOn(new Date().toLocaleDateString(fmt.locale)));
    const after = () => setPrintedOn(null);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, [fmt.locale]);

  const update = (patch: Partial<Scenario>, keepName = false) =>
    setSession((s) => {
      const editing = Math.min(s.active, s.scenarios.length - 1);
      return {
        ...s,
        automatic: patch.name === undefined || keepName ? s.automatic : s.automatic.map((auto, i) => i === editing ? false : auto),
        scenarios: s.scenarios.map((item, i) => i === editing ? { ...item, ...patch } : item),
      };
    });

  const nextName = (scenarios: Scenario[]) => {
    const letter = [...LETTERS].find((l) => !scenarios.some((s) => s.name === `Scenario ${l}` || s.name === t("Scenario {letter}", { letter: l }))) ?? String(scenarios.length + 1);
    return `Scenario ${letter}`;
  };

  const addScenario = (from?: Scenario) => {
    if (session.scenarios.length >= MAX_SCENARIOS) {
      toast.error(`You can compare up to ${MAX_SCENARIOS} scenarios. Remove one first.`);
      return;
    }
    setSession((s) => {
      const source = from ?? s.scenarios[Math.min(s.active, s.scenarios.length - 1)];
      const copy: Scenario = {
        ...source,
        id: newId(),
        name: from ? from.name : nextName(s.scenarios),
        lumps: source.lumps.map((l) => ({ ...l, id: newId() })),
        rateChanges: source.rateChanges.map((c) => ({ ...c, id: newId() })),
      };
      return { ...s, scenarios: [...s.scenarios, copy], automatic: [...s.automatic, !from], active: s.scenarios.length };
    });
  };

  const removeScenario = (index: number) => {
    const removed = session.scenarios[index];
    const before = session;
    setSession((s) => {
      const scenarios = s.scenarios.filter((_, i) => i !== index);
      return { ...s, scenarios, automatic: s.automatic.filter((_, i) => i !== index), active: Math.min(scenarios.length - 1, s.active > index ? s.active - 1 : s.active) };
    });
    toast(<NameNotice message="Removed {name}" name={removed.name} automatic={before.automatic[index]} />, { action: { label: "Undo", onClick: () => setSession(before) } });
  };

  const reset = () => {
    const before = session;
    update({ ...defaultScenario(session.scenarios[active].name), id: scenario.id }, true);
    toast("Scenario reset to the starting example", { action: { label: "Undo", onClick: () => setSession(before) } });
  };

  const exportCsv = () => {
    if (!current.ok) return;
    // The byte order mark makes Excel read the file as UTF-8.
    download(`\ufeff${scheduleCsv(current)}`, `${fileStem(session.scenarios[active].name)}.csv`, "text/csv;charset=utf-8");
    toast.success("Schedule saved as CSV");
  };
  const exportXlsx = () => {
    if (!current.ok) return;
    download(scheduleXlsx(current), `${fileStem(session.scenarios[active].name)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    toast.success("Schedule saved as an Excel workbook");
  };
  const print = () => {
    if (!current.ok) return;
    flushSync(() => setPrintedOn(new Date().toLocaleDateString(fmt.locale)));
    window.print();
  };

  const openShare = () => {
    const encoded = encodeShare({ scenarios: session.scenarios, currency: session.currency, locale: session.locale });
    const defaults = session.automatic.map((auto, i) => auto ? String(i) : "").join("");
    setShareLink(`${window.location.origin}${window.location.pathname}?s=${encoded}${defaults ? "&labels=" + defaults : ""}`);
    setCopiedLink("");
    setDialog("share");
  };
  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(shareUrl);
      toast.success("Link copied");
    } catch {
      toast.error("Copying was blocked. Select the link and copy it by hand.");
    }
  };

  const saveScenario = () => {
    const name = saveName?.trim() || scenario.name;
    const item: SavedItem = { id: newId(), name, savedAt: new Date().toISOString(), currency: session.currency, scenario: { ...scenario, name } };
    setSaved((list) => [item, ...list.filter((existing) => existing.name !== name)].slice(0, 100));
    setDialog(null);
    toast.success(<NameNotice message="Saved “{name}” in this browser" name={name} />);
  };

  const openSaved = (item: SavedItem, asNew: boolean) => {
    if (asNew) addScenario(item.scenario);
    else update({ ...item.scenario, id: scenario.id });
    setDialog(null);
    toast.success(<NameNotice message="Opened “{name}”" name={item.name} />);
  };

  const perPeriod = FREQUENCY_LABELS[scenario.frequency].per;

  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pt-5 pb-10 sm:px-6 lg:pb-12 print:hidden">
        <h1 className="sr-only">Loan and mortgage calculator</h1>

        {/* Scenario tabs and actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Scenarios">
            {session.scenarios.map((item, index) => (
              <div key={item.id} className={cn("flex h-9 items-center rounded-lg border text-sm", index === active ? "border-brand bg-brand-soft/70" : "bg-card")}>
                <button
                  type="button"
                  aria-pressed={index === active}
                  onClick={() => setSession((s) => ({ ...s, active: index }))}
                  className={cn("h-full max-w-44 truncate rounded-lg px-3 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50", index !== active && "text-muted-foreground hover:text-foreground")}
                >
                  <bdi translate="no">{resolved[index].scenario.name || t("Untitled")}</bdi>
                </button>
                {session.scenarios.length > 1 && (
                  <button
                    type="button"
                    translate="no"
                    aria-label={t("Remove {name}", { name: resolved[index].scenario.name || t("Untitled") })}
                    onClick={() => removeScenario(index)}
                    className="mr-1 flex size-6 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            ))}
            {session.scenarios.length < MAX_SCENARIOS && (
              <Button variant="ghost" size="lg" onClick={() => addScenario()} title="Copy this scenario into a new one to compare">
                <Plus /> Add scenario
              </Button>
            )}
          </div>

          <div className="ms-auto flex flex-wrap items-center gap-1.5">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="lg">
                  <Globe /> {session.currency === "NONE" ? "No symbol" : session.currency}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 space-y-3">
                <SelectField
                  label="Currency"
                  value={session.currency}
                  onChange={(currency) => setSession((s) => ({ ...s, currency }))}
                  options={CURRENCIES.map((c) => ({ value: c.code, label: c.code === "NONE" ? c.label : `${c.code} · ${c.label}` }))}
                />
                <SelectField
                  label="Number format"
                  value={followLanguage ? "language" : session.locale}
                  onChange={(choice) => {
                    setMatchBrowser(choice === "auto");
                    writeJson(BROWSER_FORMAT_KEY, choice === "auto");
                    const locale = choice === "language" ? "auto" : choice;
                    setSession((s) => ({ ...s, locale }));
                  }}
                  options={[
                    ...(lang === "en" ? [] : [{ value: "language", label: "Match app language" }]),
                    ...LOCALES.map((l) => ({ value: l.code, label: l.sample ? `${l.label} · ${l.sample}` : l.label })),
                  ]}
                />
                <p className="text-xs leading-snug text-muted-foreground">
                  This changes the symbol and how numbers and dates are written. Amounts are not converted between currencies.
                </p>
              </PopoverContent>
            </Popover>
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                setSaveName(null);
                setDialog("save");
              }}
            >
              <BookmarkPlus /> Save
            </Button>
            <Button variant="outline" size="lg" onClick={() => setDialog("saved")}>
              <FolderOpen /> Saved{saved.length > 0 && <span className="figures text-xs text-muted-foreground">{saved.length}</span>}
            </Button>
            <Button variant="outline" size="lg" onClick={openShare}>
              <Share2 /> Share
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="lg" disabled={!current.ok}>
                  <Download /> Export <ChevronDown className="text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={exportCsv}>
                  <FileText /> Schedule as CSV
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={exportXlsx}>
                  <FileSpreadsheet /> Schedule as Excel (.xlsx)
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setTimeout(print, 50)}>
                  <Printer /> Print report
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-[13px] leading-snug" role="note">
          <AlertTriangle className="mt-px size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong className="font-semibold">Estimates for illustration.</strong> These figures are not financial advice, an offer of credit or a lender&apos;s quote. LoanLens
            shows the arithmetic only and does not recommend what to borrow or which product to choose.
          </span>
        </p>

        <div className="mt-5 grid grid-cols-1 items-start gap-6 lg:grid-cols-[23.5rem_minmax(0,1fr)]">
          <div className="space-y-3 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:pr-1">
            <InputsPanel key={scenario.id} scenario={scenario} resolved={current} fmt={fmt} onChange={update} />
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={reset}>
              <RotateCcw /> Reset this scenario
            </Button>
          </div>

          <div id="results" className="min-w-0 scroll-mt-20">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="mb-3 h-auto min-h-9 w-full max-w-full justify-start overflow-x-auto overflow-y-hidden sm:w-fit">
                <TabsTrigger value="overview" className="px-3">Overview</TabsTrigger>
                <TabsTrigger value="schedule" className="px-3">Schedule</TabsTrigger>
                <TabsTrigger value="compare" className="px-3">
                  Compare{session.scenarios.length > 1 && <span className="figures ml-1 text-xs text-muted-foreground">{session.scenarios.length}</span>}
                </TabsTrigger>
                <TabsTrigger value="terms" className="px-3">Terms explained</TabsTrigger>
              </TabsList>

              <TabsContent value="overview">
                {current.ok ? <Overview resolved={current} fmt={fmt} /> : <Problem message={current.error} />}
              </TabsContent>
              <TabsContent value="schedule">
                {current.ok ? <ScheduleView key={scenario.id} resolved={current} fmt={fmt} onCsv={exportCsv} onXlsx={exportXlsx} onPrint={print} /> : <Problem message={current.error} />}
              </TabsContent>
              <TabsContent value="compare">
                <CompareView
                  items={resolved}
                  fmt={fmt}
                  active={active}
                  onSelect={(index) => setSession((s) => ({ ...s, active: index }))}
                  onAdd={() => addScenario()}
                />
              </TabsContent>
              <TabsContent value="terms">
                <TermsView />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>

      {/* Keeps the answer in view while typing on a phone. */}
      <div className="sticky bottom-0 z-30 border-t bg-background/95 px-4 py-2.5 backdrop-blur lg:hidden print:hidden">
        <a href="#results" className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">{current.ok ? `Payment ${perPeriod}` : "Check the loan details"}</span>
          <span className="figures text-base font-semibold text-brand">{current.ok ? fmt.money(current.summary.payment) : "–"}</span>
        </a>
      </div>

      {printedOn !== null && current.ok && <PrintReport resolved={current} fmt={fmt} printedOn={printedOn} />}

      <Dialog open={dialog === "save"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Save this scenario</DialogTitle>
            <DialogDescription>Saved scenarios are kept in this browser only. Saving under an existing name replaces it.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              saveScenario();
            }}
          >
            <TextField label="Name" value={saveName ?? scenario.name} onChange={setSaveName} />
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-brand text-brand-foreground hover:bg-brand/90">
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "saved"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Saved scenarios</DialogTitle>
            <DialogDescription>Stored in this browser. Clearing your browser data removes them.</DialogDescription>
          </DialogHeader>
          {saved.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing saved yet. Use Save to keep a scenario for later.</p>
          ) : (
            <ul className="max-h-80 space-y-2 overflow-y-auto">
              {saved.map((item) => {
                const itemFmt = item.currency === session.currency ? fmt : makeFormatter(item.currency, numberLocale);
                const result = resolve(item.scenario, itemFmt.digits);
                return (
                  <li key={item.id} className="flex items-center gap-2 rounded-xl border p-3">
                    <div className="min-w-0 flex-1">
                      <p translate="no" dir="auto" className="truncate font-medium">{item.name}</p>
                      <p className="figures truncate text-xs text-muted-foreground">
                        {result.ok ? `${itemFmt.money(result.summary.loanAmount)} · ${itemFmt.percent(result.summary.rate, 3)} · ${itemFmt.money(result.summary.payment)}` : "Incomplete"}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => openSaved(item, false)} title="Replace the scenario you are editing">
                      Open
                    </Button>
                    <Button size="sm" variant="outline" disabled={session.scenarios.length >= MAX_SCENARIOS} onClick={() => openSaved(item, true)} title="Add as another scenario to compare">
                      <Plus /> Compare
                    </Button>
                    <Button size="icon-sm" variant="ghost" translate="no" aria-label={t("Delete {name}", { name: item.name })} onClick={() => setSaved((list) => list.filter((existing) => existing.id !== item.id))}>
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "share"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{session.scenarios.length > 1 ? "Share these scenarios" : "Share this scenario"}</DialogTitle>
            <DialogDescription>
              The link includes scenario names, loan details and display settings. Anyone with the link can see them.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <label htmlFor="share-link" className="sr-only">
              Link
            </label>
            <input
              id="share-link"
              dir="ltr"
              readOnly
              value={shareUrl}
              onFocus={(event) => event.currentTarget.select()}
              className="figures h-9 min-w-0 flex-1 rounded-lg border border-input bg-muted/40 px-2.5 text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <Button onClick={copyShare} className="h-9 bg-brand text-brand-foreground hover:bg-brand/90">
              {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Problem({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-dashed bg-card p-6" role="alert">
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
      <div>
        <p className="font-medium">This loan cannot be worked out yet</p>
        <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}

function TermsView() {
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border bg-card p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Terms in plain language</h2>
        <dl className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-2">
          {terms.map((item) => (
            <div key={item.term}>
              <dt className="font-medium">{item.term}</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{item.text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="rounded-2xl border bg-card p-5 sm:p-6">
        <h2 className="text-lg font-semibold">How the numbers are worked out</h2>
        <dl className="mt-4 space-y-4">
          {methodNotes.map((note) => (
            <div key={note.title}>
              <dt className="font-medium">{note.title}</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{note.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
