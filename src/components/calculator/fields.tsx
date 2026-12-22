"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { plural } from "@/i18n";
import { CircleHelp } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { parseNumber, type Formatter } from "@/lib/loan/format";
import { cn } from "@/lib/utils";

const box =
  "flex h-9 w-full items-center rounded-lg border border-input bg-background transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30";

/** A small "what is this?" button that opens a plain-language explanation. */
export function Explain({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={`What is ${label}?`}
        className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <CircleHelp className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 text-[13px] leading-relaxed text-muted-foreground">
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function FieldLabel({ htmlFor, children, explain }: { htmlFor?: string; children: ReactNode; explain?: ReactNode }) {
  return (
    <div className="mb-1 flex items-center gap-1">
      <label htmlFor={htmlFor} className="text-[13px] font-medium">
        {children}
      </label>
      {explain}
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-xs leading-snug text-muted-foreground">{children}</p>;
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  fmt: Formatter;
  /** money shows the currency symbol; percent and plain show a suffix. */
  kind?: "money" | "percent" | "plain";
  suffix?: string;
  max?: number;
  /** Decimal places kept when the field is not being edited. */
  decimals?: number;
  hint?: ReactNode;
  explain?: ReactNode;
  hideLabel?: boolean;
  className?: string;
}

/**
 * A number box that accepts what people actually type ("200,000", "1.234,56", "6.5") and shows a
 * tidy grouped number once the field loses focus.
 */
export function NumberField({ label, value, onChange, fmt, kind = "plain", suffix, max = 1e12, decimals, hint, explain, hideLabel, className }: NumberFieldProps) {
  const id = useId();
  const inputDecimal = useRef(fmt.decimal);
  const [draft, setDraft] = useState<string | null>(null);
  const places = decimals ?? (kind === "money" ? fmt.digits : kind === "percent" ? 5 : 0);
  const shown = draft ?? fmt.number(value, places);
  const prefix = kind === "money" ? fmt.symbol : "";
  // The editable field already contains the number. Use the same grammatical
  // unit as the summary while keeping that number editable.
  const timeUnit = suffix === "years" || suffix === "months";
  const tail = timeUnit
    ? (suffix === "years"
        ? plural(value, "{count} year", "{count} years")
        : plural(value, "{count} month", "{count} months")).replace(String(value), "").trim()
    : suffix ?? (kind === "percent" ? "%" : "");
  return (
    <div className={className}>
      {hideLabel ? (
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
      ) : (
        <FieldLabel htmlFor={id} explain={explain}>
          {label}
        </FieldLabel>
      )}
      <div className={box}>
        {prefix && <span className="ps-2.5 text-sm text-muted-foreground select-none">{prefix}</span>}
        <input
          id={id}
          type="text"
          inputMode="decimal"
          dir="ltr"
          autoComplete="off"
          value={shown}
          onFocus={(event) => {
            inputDecimal.current = fmt.decimal;
            setDraft(value === 0 ? "" : String(value).replace(".", fmt.decimal));
            const input = event.currentTarget;
            requestAnimationFrame(() => input.select());
          }}
          onChange={(event) => {
            const text = event.target.value;
            setDraft(text);
            const parsed = parseNumber(text, inputDecimal.current, max >= 1000);
            onChange(parsed === null ? 0 : Math.min(max, Math.max(0, parsed)));
          }}
          onBlur={() => setDraft(null)}
          className="figures h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none"
        />
        {tail && <span translate={timeUnit ? "no" : undefined} className="pe-2.5 text-sm text-muted-foreground select-none">{tail}</span>}
      </div>
      {hint && <Hint>{hint}</Hint>}
    </div>
  );
}

export function TextField({ label, value, onChange, maxLength = 40, className }: { label: string; value: string; onChange: (value: string) => void; maxLength?: number; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className={box}>
        <input id={id} type="text" dir="auto" translate="no" value={value} maxLength={maxLength} onChange={(event) => onChange(event.target.value)} className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none" />
      </div>
    </div>
  );
}

export function DateField({ label, value, onChange, hideLabel, hint, className }: { label: string; value: string; onChange: (value: string) => void; hideLabel?: boolean; hint?: ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      {hideLabel ? (
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
      ) : (
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
      )}
      <div className={box}>
        <input
          id={id}
          type="date"
          dir="ltr"
          value={value}
          min="1900-01-01"
          max="2200-12-31"
          onChange={(event) => onChange(event.target.value)}
          className="figures h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none dark:[color-scheme:dark]"
        />
      </div>
      {hint && <Hint>{hint}</Hint>}
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  hideLabel,
  hint,
  explain,
  className,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  hideLabel?: boolean;
  hint?: ReactNode;
  explain?: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      {hideLabel ? (
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
      ) : (
        <FieldLabel htmlFor={id} explain={explain}>
          {label}
        </FieldLabel>
      )}
      <div className={box}>
        <select id={id} value={value} onChange={(event) => onChange(event.target.value as T)} className="h-full min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm outline-none dark:[color-scheme:dark]">
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {hint && <Hint>{hint}</Hint>}
    </div>
  );
}

/** A row of mutually exclusive choices, built as a radio group so arrow keys move between them. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
  size = "md",
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  className?: string;
  size?: "sm" | "md";
}) {
  const move = (delta: number, from: HTMLElement) => {
    const index = options.findIndex((o) => o.value === value);
    const next = options[(index + delta + options.length) % options.length];
    onChange(next.value);
    const buttons = from.parentElement?.querySelectorAll<HTMLButtonElement>("button");
    buttons?.[options.indexOf(next)]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex w-full rounded-lg bg-muted p-[3px]", className)}>
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                event.preventDefault();
                move(event.key === "ArrowRight" && document.documentElement.dir === "rtl" ? -1 : 1, event.currentTarget);
              } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                event.preventDefault();
                move(event.key === "ArrowLeft" && document.documentElement.dir === "rtl" ? 1 : -1, event.currentTarget);
              }
            }}
            className={cn(
              "min-w-0 flex-1 rounded-md px-2 py-1 font-medium whitespace-normal text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              size === "sm" ? "min-h-7 text-xs" : "min-h-8 text-[13px]",
              checked && "bg-background text-foreground shadow-xs dark:bg-input/60",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
