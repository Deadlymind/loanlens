"use client";
import { ChevronDown } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import { t } from "@/i18n";
import { isIsoDate } from "@/lib/loan/dates";
import { type Formatter, readNumber } from "@/lib/loan/format";

type NumberKind = "money" | "percent" | "count";

export interface NumberProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  fmt: Formatter;
  kind: NumberKind;
  min?: number;
  max?: number;
  /** How far the arrow keys go. Left out: a sensible step for the size of the number. */
  step?: number;
  /** No fractions: there is another field for the rest, such as months beside years. */
  whole?: boolean;
  /** An empty field means none. Otherwise the last number stays until there is a new one. */
  optional?: boolean;
  describedBy?: string;
  id?: string;
}

const tidy = (value: number) => Math.round(value * 1e6) / 1e6;
const stepOf = (kind: NumberKind, value: number) => (kind === "percent" ? 0.1 : kind === "count" ? 1 : 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, value))) - 2));

/** So long the page waits before it says that 1,000,0 is no number: the last digits may still come. */
const PATIENCE = 900;

/**
 * A field for a number, written the way the visitor writes numbers. What cannot be read is said at
 * once and never replaced by a guess: the last number counts until there is a new one.
 */
export function useNumber({ label, value, onChange, fmt, kind, min = 0, max = 1e12, step, whole = false, optional = false, describedBy, id }: NumberProps) {
  const own = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [wrong, setWrong] = useState("");
  // Somebody left the field with half a number in it: what counted then. It stays there with its message until something changes.
  const [left, setLeft] = useState<number | null>(null);
  const later = useRef({ timer: 0, text: "" });
  const written = kind === "money" ? fmt.field(value) : fmt.number(value, 5);
  const stale = left !== null && left !== value;
  const shown = typed === null || stale ? written : typed;

  const wait = (text: string) => {
    window.clearTimeout(later.current.timer);
    later.current = { timer: text ? window.setTimeout(() => setWrong(text), PATIENCE) : 0, text };
  };
  const clear = () => {
    wait("");
    setTyped(null);
    setWrong("");
    setLeft(null);
  };
  const read = (text: string) => {
    setTyped(text);
    setLeft(null);
    wait("");
    if (!text.trim()) {
      if (optional) onChange(min);
      setWrong(optional ? "" : t("Without a number here, {value} still counts.", { value: written }));
      return;
    }
    const number = readNumber(text, fmt.decimal, kind === "money", fmt.digits);
    const none = t("“{text}” is not a number. {value} still counts.", { text: text.trim().slice(0, 24), value: written });
    if (number === null) setWrong(none);
    else if (number === "unfinished") {
      setWrong("");
      wait(none);
    } else if (number < min || number > max) setWrong(t("Between {min} and {max}. {value} still counts.", { min: fmt.number(min), max: fmt.number(max), value: written }));
    else if (whole && !Number.isInteger(number)) setWrong(t("Whole numbers only. {value} still counts.", { value: written }));
    else {
      setWrong("");
      onChange(kind === "money" ? Math.round(number * 10 ** fmt.digits) / 10 ** fmt.digits : tidy(number));
    }
  };
  const press = (event: KeyboardEvent<HTMLInputElement>) => {
    const way = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
    if (way && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const by = (step ?? stepOf(kind, value)) * (event.shiftKey ? 10 : 1);
      clear();
      onChange(Math.min(max, Math.max(min, tidy(value + way * by))));
    }
    if (event.key === "Enter") {
      clear();
      event.currentTarget.select();
    }
  };
  const said = stale ? "" : wrong;
  return {
    shown,
    wrong: said,
    message: `${own}-wrong`,
    input: {
      id: id ?? own,
      type: "text",
      inputMode: "decimal" as const,
      autoComplete: "off",
      enterKeyHint: "done" as const,
      role: "spinbutton",
      "aria-label": label,
      "aria-valuenow": value,
      "aria-valuemin": min,
      "aria-valuemax": max,
      "aria-valuetext": written,
      "aria-invalid": said ? true : undefined,
      "aria-describedby": [describedBy, said ? `${own}-wrong` : ""].filter(Boolean).join(" ") || undefined,
      value: shown,
      onChange: (event: { target: { value: string } }) => read(event.target.value),
      onKeyDown: press,
      onBlur: () => {
        const { timer, text } = later.current;
        const unsaid = timer !== 0 && text !== wrong;
        if (!unsaid) return clear();
        window.clearTimeout(timer);
        later.current = { timer: 0, text: "" };
        setWrong(text);
        setLeft(value);
      },
    },
  };
}

export const Wrong = ({ id, text }: { id: string; text: string }) =>
  text ? (
    <span id={id} className="wrong" role="alert" translate="no">
      {text}
    </span>
  ) : null;

/** A number under its name, for forms. */
export function NumberField({ name, unit, ...props }: NumberProps & { name?: ReactNode; unit?: ReactNode }) {
  const { input, wrong, message } = useNumber(props);
  return (
    <div className="field">
      <label className="name" htmlFor={input.id}>
        {name ?? props.label}
      </label>
      <div className="box" data-wrong={wrong ? "" : undefined}>
        <input {...input} aria-label={undefined} />
        {unit ? <span className="unit">{unit}</span> : null}
        <Wrong id={message} text={wrong} />
      </div>
    </div>
  );
}

/** A number inside a sentence, as wide as what stands in it. */
export function NumberInText({ unit, ...props }: NumberProps & { unit?: ReactNode }) {
  const { input, wrong, message, shown } = useNumber(props);
  return (
    <span className="in-text" data-wrong={wrong ? "" : undefined}>
      <input {...input} style={{ "--size": Math.max(1, [...shown].length) } as React.CSSProperties} />
      {unit}
      <Wrong id={message} text={wrong} />
    </span>
  );
}

const oldest = "1950-01-01";
const latest = "2150-12-31";

/** A date. Half-typed years such as 0002 wait until they are whole. */
export function useDate(value: string, onChange: (value: string) => void, optional = false) {
  const [typed, setTyped] = useState<string | null>(null);
  return {
    type: "date",
    min: oldest,
    max: latest,
    value: typed ?? value,
    onChange: (event: { target: { value: string } }) => {
      const next = event.target.value;
      setTyped(next);
      if ((isIsoDate(next) && next >= oldest && next <= latest) || (optional && !next)) onChange(next);
    },
    onBlur: () => setTyped(null),
  };
}

export function DateField({ label, value, onChange, optional, describedBy }: { label: string; value: string; onChange: (value: string) => void; optional?: boolean; describedBy?: string }) {
  const id = useId();
  const input = useDate(value, onChange, optional);
  return (
    <div className="field">
      <label className="name" htmlFor={id}>
        {label}
      </label>
      <div className="box">
        <input {...input} id={id} aria-describedby={describedBy} />
      </div>
    </div>
  );
}

export function DateInText({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const input = useDate(value, onChange);
  return (
    <span className="in-text">
      <input {...input} aria-label={label} />
    </span>
  );
}

export function SelectInText<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (value: T) => void; options: readonly { value: T; label: string }[] }) {
  return (
    <span className="in-text">
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}

export function SelectField<T extends string>({ label, value, onChange, options, describedBy }: { label: string; value: T; onChange: (value: T) => void; options: readonly { value: T; label: string }[]; describedBy?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label className="name" htmlFor={id}>
        {label}
      </label>
      <div className="box">
        <select id={id} value={value} aria-describedby={describedBy} onChange={(event) => onChange(event.target.value as T)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown size={18} aria-hidden="true" />
      </div>
    </div>
  );
}

/** One of a few, as native radio buttons: the arrow keys work by themselves. */
export function Choice<T extends string>({ label, value, onChange, options, hideLabel = false }: { label: string; value: T; onChange: (value: T) => void; options: readonly { value: T; label: ReactNode }[]; hideLabel?: boolean }) {
  const name = useId();
  return (
    <fieldset className="field">
      <legend className={hideLabel ? "sr-only" : "name"}>{label}</legend>
      <div className="choice">
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The slider that is a slope. Always goes with a number field beside it. */
export function Wedge({ label, value, max, step, onChange, says }: { label: string; value: number; max: number; step: number; onChange: (value: number) => void; says: string }) {
  const top = Math.max(max, value);
  return (
    <div className="wedge" style={{ "--share": `${top > 0 ? (Math.min(top, value) / top) * 100 : 0}%` } as React.CSSProperties}>
      <input type="range" min={0} max={top} step={step} value={value} aria-label={label} aria-valuetext={says} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}
