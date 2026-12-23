import { locale, plural, t } from "../../i18n";
import { PERIODS_PER_YEAR, parts, type Frequency } from "./dates";
import type { Compounding, RepaymentType } from "./engine";
import { fromMinor } from "./money";

export const CURRENCIES: { code: string; label: string }[] = [
  { code: "USD", label: "US dollar" },
  { code: "EUR", label: "Euro" },
  { code: "GBP", label: "Pound sterling" },
  { code: "CAD", label: "Canadian dollar" },
  { code: "AUD", label: "Australian dollar" },
  { code: "NZD", label: "New Zealand dollar" },
  { code: "CHF", label: "Swiss franc" },
  { code: "SEK", label: "Swedish krona" },
  { code: "NOK", label: "Norwegian krone" },
  { code: "DKK", label: "Danish krone" },
  { code: "PLN", label: "Polish zloty" },
  { code: "CZK", label: "Czech koruna" },
  { code: "TRY", label: "Turkish lira" },
  { code: "INR", label: "Indian rupee" },
  { code: "PKR", label: "Pakistani rupee" },
  { code: "JPY", label: "Japanese yen" },
  { code: "CNY", label: "Chinese yuan" },
  { code: "KRW", label: "South Korean won" },
  { code: "SGD", label: "Singapore dollar" },
  { code: "HKD", label: "Hong Kong dollar" },
  { code: "IDR", label: "Indonesian rupiah" },
  { code: "PHP", label: "Philippine peso" },
  { code: "AED", label: "UAE dirham" },
  { code: "SAR", label: "Saudi riyal" },
  { code: "KWD", label: "Kuwaiti dinar" },
  { code: "EGP", label: "Egyptian pound" },
  { code: "MAD", label: "Moroccan dirham" },
  { code: "ZAR", label: "South African rand" },
  { code: "NGN", label: "Nigerian naira" },
  { code: "KES", label: "Kenyan shilling" },
  { code: "BRL", label: "Brazilian real" },
  { code: "MXN", label: "Mexican peso" },
  { code: "NONE", label: "No symbol (2 decimals)" },
];

export const LOCALES: { code: string; label: string; sample: string }[] = [
  { code: "auto", label: "Match app language", sample: "" },
  { code: "browser", label: "Match my browser", sample: "" },
  { code: "en-US", label: "English (US)", sample: "1,234,567.89" },
  { code: "en-GB", label: "English (UK)", sample: "1,234,567.89" },
  { code: "en-IN", label: "English (India)", sample: "12,34,567.89" },
  { code: "de-DE", label: "German", sample: "1.234.567,89" },
  { code: "fr-FR", label: "French", sample: "1 234 567,89" },
  { code: "es-ES", label: "Spanish", sample: "1.234.567,89" },
  { code: "it-IT", label: "Italian", sample: "1.234.567,89" },
  { code: "pt-BR", label: "Portuguese (Brazil)", sample: "1.234.567,89" },
  { code: "nl-NL", label: "Dutch", sample: "1.234.567,89" },
  { code: "sv-SE", label: "Swedish", sample: "1 234 567,89" },
  { code: "pl-PL", label: "Polish", sample: "1 234 567,89" },
  { code: "de-CH", label: "Swiss German", sample: "1’234’567.89" },
  { code: "ja-JP", label: "Japanese", sample: "1,234,567.89" },
];

export interface Formatter {
  currency: string;
  locale: string | undefined;
  /** Decimal places of the currency's minor unit (2 for USD, 0 for JPY, 3 for KWD). */
  digits: number;
  /** The decimal separator this number format uses. */
  decimal: string;
  /** Minor units as a currency string: 119910 becomes "$1,199.10". */
  money: (minor: number) => string;
  /** An amount as it is written into a field: 200000 becomes "200,000", 1199.1 becomes "1,199.10". */
  field: (major: number) => string;
  /** Minor units with no decimals, for chart axes and compact summaries. */
  moneyRounded: (minor: number) => string;
  /** Compact form for chart axes: "$150K". */
  moneyCompact: (minor: number) => string;
  /** A plain number with grouping and up to `max` decimals. */
  number: (value: number, max?: number, min?: number) => string;
  percent: (value: number, max?: number, min?: number) => string;
  date: (iso: string) => string;
  /** "Jan 2057" */
  monthYear: (iso: string) => string;
  /** "January 2057" */
  month: (iso: string) => string;
  /** "January", from 1 to 12. */
  monthName: (month: number) => string;
  symbol: string;
}

function safeLocale(locale: string): string | undefined {
  if (!locale || locale === "auto" || locale === "browser") return undefined;
  try {
    return Intl.NumberFormat.supportedLocalesOf([locale])[0];
  } catch {
    return undefined;
  }
}

/**
 * `locale` decides how numbers are written. The names of the months are words, so they follow the
 * language of the page, `words`, when the two differ.
 */
export function makeFormatter(currency: string, locale: string, words?: string): Formatter {
  const loc = safeLocale(locale);
  const own = new Intl.NumberFormat(loc).resolvedOptions().locale;
  const spoken = !words || own.split("-")[0] === words ? loc : words === "en" ? "en-GB" : words;
  const plain = currency === "NONE";
  let base: Intl.NumberFormat;
  try {
    base = plain
      ? new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : new Intl.NumberFormat(loc, { style: "currency", currency });
  } catch {
    return makeFormatter("USD", locale, words);
  }
  const digits = base.resolvedOptions().maximumFractionDigits ?? 2;
  const style = plain ? {} : ({ style: "currency", currency } as const);
  const rounded = new Intl.NumberFormat(loc, { ...style, minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const compact = new Intl.NumberFormat(loc, { ...style, notation: "compact", maximumFractionDigits: 1 });
  // Only a comma or a point: an Arabic or Persian locale reports "٫", which the number fields cannot read back.
  const decimal = new Intl.NumberFormat(loc).formatToParts(1.5).find((p) => p.type === "decimal")?.value === "," ? "," : ".";
  const symbol = plain ? "" : (base.formatToParts(0).find((p) => p.type === "currency")?.value ?? currency);
  const dateFull = new Intl.DateTimeFormat(spoken, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  const dateMonth = new Intl.DateTimeFormat(spoken, { year: "numeric", month: "short", timeZone: "UTC" });
  const dateLong = new Intl.DateTimeFormat(spoken, { year: "numeric", month: "long", timeZone: "UTC" });
  const dateName = new Intl.DateTimeFormat(spoken, { month: "long", timeZone: "UTC" });
  // Making one of these takes longer than using it a thousand times, and tables need many.
  const made = new Map<string, Intl.NumberFormat>();
  const numbers = (options: Intl.NumberFormatOptions): Intl.NumberFormat => {
    const key = `${options.style ?? ""}${options.minimumFractionDigits}-${options.maximumFractionDigits}`;
    const known = made.get(key) ?? new Intl.NumberFormat(loc, options);
    made.set(key, known);
    return known;
  };
  const toDate = (iso: string) => {
    const { year, month, day } = parts(iso);
    return new Date(Date.UTC(year, month - 1, day));
  };
  return {
    currency,
    locale: loc,
    digits,
    decimal,
    symbol,
    money: (minor) => base.format(fromMinor(minor, digits)),
    moneyRounded: (minor) => rounded.format(fromMinor(minor, digits)),
    moneyCompact: (minor) => compact.format(fromMinor(minor, digits)),
    field: (major) => numbers({ minimumFractionDigits: Number.isInteger(major) ? 0 : digits, maximumFractionDigits: digits }).format(major),
    number: (value, max = 2, min = 0) => numbers({ minimumFractionDigits: min, maximumFractionDigits: max }).format(value),
    percent: (value, max = 3, min = 0) => numbers({ style: "percent", minimumFractionDigits: min, maximumFractionDigits: max }).format(value / 100),
    date: (iso) => dateFull.format(toDate(iso)),
    monthYear: (iso) => dateMonth.format(toDate(iso)),
    month: (iso) => dateLong.format(toDate(iso)),
    monthName: (month) => dateName.format(new Date(Date.UTC(2027, month - 1, 1))),
  };
}

/** What may stand next to a number without changing it: currency signs, codes such as EUR, and short names such as kr. */
const besides = /(?:[A-Z]{1,3}(?=\p{Sc})|[A-Z]{3}(?!\p{L})|kr|zł|Kč|Fr|Rs|Rp|Ft|lei|TL|руб|грн|R)\.?|\p{Script=Arabic}[\p{Script=Arabic}.]*|[円元圆원]|[\p{Sc}%٪]/gu;

/** Digits of any script, such as Arabic-Indic, Bengali or full-width Japanese ones, as their Latin forms, and one form for every kind of space and minus. */
function latin(text: string, decimal: string): string {
  return text
    .normalize("NFKC")
    .replace(/\p{Nd}/gu, (digit) => {
      const code = digit.codePointAt(0) as number;
      let zero = code;
      while (zero > code - 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
      return String(code - zero);
    })
    .replace(/٫/g, decimal)
    .replace(/٬/g, decimal === "," ? "." : ",")
    .replace(/[\u200e\u200f\u061c]/g, "")
    .replace(/[−–]/g, "-")
    .replace(/[\s’']+/g, " ")
    .trim();
}

/**
 * Read a number the way the chosen format writes it. "1.234,56" and "1,234.56" are both
 * understood: of two different marks the last one is the decimal mark. A single one is the decimal
 * mark as well, unless it stands before exactly three digits, as in 200.000 or 200,000: then it
 * parts the thousands. "250k" and "1.2m" are understood too.
 *
 * Thousands have to be parted in threes, or the Indian way as in 12,34,567. "unfinished" means that
 * only the last three are not complete yet. Anything else is no number and gives null: a guess would
 * be a wrong result without a warning.
 */
export function readNumber(text: string, decimal: string, allowGrouping = true, digits = 2): number | "unfinished" | null {
  let s = latin(text, decimal);
  let times = 1;
  const short = allowGrouping ? /\d ?([km])$/i.exec(s) : null;
  if (short) {
    times = short[1].toLowerCase() === "k" ? 1000 : 1_000_000;
    s = s.slice(0, -1);
  }
  s = s.replace(besides, "").replace(/ *([.,]) */g, "$1").trim().replace(/^\+ ?/, "");
  const negative = s.startsWith("-");
  if (negative) s = s.slice(1).trim();
  if (!/^[\d., ]*\d[\d., ]*$/.test(s)) return null;

  const [dots, commas] = [s.split(".").length - 1, s.split(",").length - 1];
  let mark = "";
  if (dots && commas) {
    mark = s.lastIndexOf(".") > s.lastIndexOf(",") ? "." : ",";
    if ((mark === "." ? dots : commas) > 1) return null;
  } else if (dots + commas === 1) {
    mark = dots ? "." : ",";
    const [head, tail] = s.split(mark);
    if (allowGrouping && /^\d{3}$/.test(tail)) {
      // No currency with cents has thousandths, so 200.000 is 200,000 also where the point is the decimal mark.
      if (/^[1-9]\d{0,2}$/.test(head) && (mark !== decimal || (digits < 3 && times === 1))) mark = "";
      // 1234,567 in a format with a decimal point: a thousand and a bit, or more than a million?
      else if (mark !== decimal && digits < 3 && /^[1-9]\d{3,}$/.test(head)) return null;
    } else if (allowGrouping && mark !== decimal && tail.length > 3) return null; // 1,2345 is neither 12,345 nor an amount with cents
  }
  const at = mark ? s.lastIndexOf(mark) : s.length;
  const tail = s.slice(at + 1);
  const groups = s.slice(0, at).split(/[., ]/);
  if (tail.includes(" ")) return null;
  if (groups.length > 1) {
    const [first, ...others] = groups;
    const last = others.pop() as string;
    const inThrees = first.length > 0 && first.length < 4 && others.every((group) => group.length === 3);
    const inTwos = first.length > 0 && first.length < 3 && others.length > 0 && others.every((group) => group.length === 2);
    if (!allowGrouping || (!inThrees && !inTwos) || last.length > 3) return null;
    if (last.length < 3) return mark ? null : "unfinished";
  }
  const value = Number(`${groups.join("")}.${tail}`) * times;
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

/** The number, or null for anything that is none yet. */
export function parseNumber(text: string, decimal: string, allowGrouping = true, digits = 2): number | null {
  const found = readNumber(text, decimal, allowGrouping, digits);
  return found === "unfinished" ? null : found;
}

export const FREQUENCY_LABELS: Record<Frequency, { label: string; noun: string; per: string }> = {
  monthly: { label: "Monthly", noun: "month", per: "per month" },
  semimonthly: { label: "Semi-monthly (24 a year)", noun: "half-month", per: "per half-month" },
  biweekly: { label: "Bi-weekly (every 2 weeks)", noun: "fortnight", per: "every two weeks" },
  weekly: { label: "Weekly", noun: "week", per: "per week" },
  quarterly: { label: "Quarterly", noun: "quarter", per: "per quarter" },
};

export const TYPE_LABELS: Record<RepaymentType, string> = { standard: "Equal payments", interestOnly: "Interest only at first", fixedPrincipal: "Equal repayments" };

export const COMPOUNDING_LABELS: Record<Compounding, string> = {
  same: "Same as payment frequency",
  monthly: "Monthly",
  quarterly: "Quarterly",
  semiannual: "Semi-annual (Canadian mortgages)",
  annual: "Annual",
  daily: "Daily",
};

/** "30 years", "24 years 7 months" or "18 months" for a number of payments. A few weekly payments are "3 weeks". */
export function describePeriods(periods: number, frequency: Frequency): string {
  const weeks = frequency === "weekly" ? periods : frequency === "biweekly" ? periods * 2 : 0;
  if (weeks > 0 && weeks < 13) return plural(weeks, "{count} week", "{count} weeks");
  if (frequency === "semimonthly" && periods === 1) return plural(15, "{count} day", "{count} days");
  const months = Math.round((periods * 12) / PERIODS_PER_YEAR[frequency]);
  return describeMonths(months);
}

export function describeMonths(totalMonths: number): string {
  const months = Math.max(0, Math.round(totalMonths));
  const years = Math.floor(months / 12);
  const rest = months % 12;
  // In Arabic the singular and dual forms express the count themselves.
  const arabicUnit = (value: number, unit: "year" | "month") =>
    new Intl.NumberFormat("ar", { style: "unit", unit, unitDisplay: "long" }).format(value);
  const y = locale() === "ar" ? arabicUnit(years, "year") : plural(years, "{count} year", "{count} years");
  const m = locale() === "ar" ? arabicUnit(rest, "month") : plural(rest, "{count} month", "{count} months");
  if (!years) return m;
  return rest ? t("{years} {months}", { years: y, months: m }) : y;
}

export function paymentCount(count: number): string {
  return plural(count, "{count} payment", "{count} payments");
}

export function fewerPayments(count: number): string {
  return plural(count, "{count} fewer payment", "{count} fewer payments");
}

export function termWithPayments(periods: number, frequency: Frequency): string {
  return t("{duration} ({payments})", { duration: describePeriods(periods, frequency), payments: paymentCount(periods) });
}
