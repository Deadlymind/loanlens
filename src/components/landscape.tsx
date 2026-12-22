"use client";
import { type CSSProperties, type KeyboardEvent, memo, type PointerEvent, type ReactNode, useMemo } from "react";
import { t } from "@/i18n";
import type { Frequency } from "@/lib/loan/dates";
import type { Formatter } from "@/lib/loan/format";
import { sooner } from "@/lib/say";
import { acrossOf, bodyPath, capPath, dayOf, edgePath, facetsOf, foldsOf, type Frame, heightOf, levelsOf, loanOf, marksOf, nearest, type Profile, wholeOf } from "@/lib/loan/mountain";
import { useLocale } from "@/use-locale";
import "./landscape.css";

export const frameOf = (profiles: readonly Profile[]): Frame => ({
  from: Math.min(...profiles.map((one) => one.days[0])),
  to: Math.max(...profiles.map((one) => one.days[one.days.length - 1])),
  top: Math.max(...profiles.map((one) => one.top)),
});

const isoOf = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
export const acrossPercent = (day: number, frame: Frame) => acrossOf(day, frame) / 10;
/** From the ground up. */
export const upPercent = (amount: number, frame: Frame) => 100 - heightOf(amount, frame) / 10;

/** One mountain. With `cap` the interest lies on top of the loan, without it the ridge has one colour. */
export const Rock = memo(function Rock({ profile, frame, frequency, tone, cap = false }: { profile: Profile; frame: Frame; frequency: Frequency; tone: string; cap?: boolean }) {
  const drawn = useMemo(() => {
    const folds = foldsOf(profile, frequency);
    return {
      body: bodyPath(profile, frame, cap ? loanOf : wholeOf),
      rock: facetsOf(profile, folds, frame, cap ? loanOf : wholeOf, null),
      cap: cap ? capPath(profile, frame) : "",
      snow: cap ? facetsOf(profile, folds, frame, wholeOf, loanOf) : null,
      edge: edgePath(profile, frame, wholeOf),
    };
  }, [profile, frame, frequency, cap]);
  return (
    <g className={`rock ${tone}`}>
      <path className="rock-body" d={drawn.body} />
      <path className="rock-lit" d={drawn.rock.lit} />
      <path className="rock-shade" d={drawn.rock.shade} />
      {drawn.snow ? (
        <>
          <path className="cap-body" d={drawn.cap} />
          <path className="cap-lit" d={drawn.snow.lit} />
          <path className="cap-shade" d={drawn.snow.shade} />
        </>
      ) : null}
      <path className="rock-edge" d={drawn.edge} vectorEffect="non-scaling-stroke" />
    </g>
  );
});

/** The drawing is stretched to its box. Everything with words in it stands above it as ordinary text. */
export function Drawing({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg className="drawing" viewBox="0 0 1000 1000" preserveAspectRatio="none" role="img" aria-label={label}>
      {children}
    </svg>
  );
}

/** Somebody on the way down. The pack is the interest still to come. */
export function Walker({ load }: { load: number }) {
  const size = load <= 0 ? 0 : 0.4 + 0.6 * Math.min(1, load);
  return (
    <svg className="walker" viewBox="0 0 44 62" width={44} height={62} aria-hidden="true">
      <path className="walker-pack" d="M3 20h12q3 0 3 3v17H6q-3 0-3-3Z" transform={`translate(18 40) scale(${size}) translate(-18 -40)`} />
      <g className="walker-body">
        <circle cx="25" cy="8" r="6.5" />
        <path d="M18 17h9l1 11 7 4-2 4-10-4-1 6 6 8 2 15h-6l-2-13-7-8-3 10-7 11-4-3 5-9 3-15Z" />
      </g>
      <path className="walker-stick" d="m36 30 4 31" />
    </svg>
  );
}

const Fir = () => (
  <svg viewBox="0 0 16 26" aria-hidden="true">
    <path d="m8 0 5 9h-2.5l4 7h-3l4.5 7H0l4.5-7h-3l4-7H3Z" />
    <path d="M6.5 23h3v3h-3Z" />
  </svg>
);

/** The ground that extra payments free: one tree for each whole year. */
function Freed({ from, to, months, children }: { from: number; to: number; months: number; children: ReactNode }) {
  const trees = Math.min(45, Math.floor(months / 12));
  return (
    <div className="freed" style={{ left: `${from}%`, width: `${Math.max(0, to - from)}%` }}>
      <p>{children}</p>
      <div className="trees" aria-hidden="true">
        {Array.from({ length: trees }, (_, index) => (
          <Fir key={index} />
        ))}
      </div>
    </div>
  );
}

export interface FinishProps {
  /** What the flag stands for, for people who cannot see it. */
  label: string;
  /** Payments until the flag, and the most it can be. */
  count: number;
  most: number;
  onPick: (date: string) => void;
  /** One payment earlier or later. */
  onStep: (by: number) => void;
}

const keys: Record<string, number | undefined> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -12, PageUp: 12 };

/** The flag at the end. It can be dragged: the page then works out what it takes to be there by that day. */
function Finish({ across, date, finish, saved }: { across: number; date: string; finish?: FinishProps; saved: boolean }) {
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const plot = event.currentTarget.parentElement;
    if (!plot || !finish) return;
    const box = plot.getBoundingClientRect();
    const from = Number(plot.dataset.from);
    const to = Number(plot.dataset.to);
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    finish.onPick(isoOf(Math.round(from + share * (to - from))));
  };
  const press = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = keys[event.key];
    if (!by || !finish) return;
    event.preventDefault();
    finish.onStep(by);
  };
  const flag = (
    <svg viewBox="0 0 34 58" width={34} height={58} aria-hidden="true">
      <path className="flag-pole" d="M4 0h4v58H4Z" />
      <path className="flag-cloth" d="M8 3h26l-8 10 8 10H8Z" />
    </svg>
  );
  const shared = { className: "finish", style: { left: `${across}%`, "--across": across / 100 } as CSSProperties, "data-saved": saved ? "" : undefined };
  if (!finish)
    return (
      <div {...shared}>
        {flag}
        <span className="finish-date">{date}</span>
      </div>
    );
  return (
    <div
      {...shared}
      role="slider"
      tabIndex={0}
      aria-label={finish.label}
      aria-valuemin={1}
      aria-valuemax={finish.most}
      aria-valuenow={finish.count}
      aria-valuetext={date}
      title={t("Drag the flag to the day you want to be free of it")}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        event.stopPropagation();
        if (event.currentTarget.hasPointerCapture(event.pointerId)) drag(event);
      }}
      onKeyDown={press}
    >
      {flag}
      <span className="finish-date">{date}</span>
    </div>
  );
}

const noRidges: readonly Ridge[] = [];
const noMarks: readonly { day: number; label: string }[] = [];

export interface Ridge {
  id: string;
  profile: Profile;
  frequency: Frequency;
  tone: string;
  label?: string;
}

interface LandscapeProps {
  front: Profile;
  frequency: Frequency;
  fmt: Formatter;
  /** The same loan without the extra payments. */
  behind?: Profile | null;
  /** More mountains between the two, the farthest first. */
  ridges?: readonly Ridge[];
  /** Where the walker stands, as a day. */
  day: number;
  onDay: (day: number) => void;
  finish?: FinishProps;
  /** What the extra payments save: whole months, and an amount already written out. */
  saved?: { months: number; interest: string } | null;
  /** Names on the rock itself. Off where other mountains stand in front of it. */
  names?: boolean;
  /** Something that stands on the ground, such as today. */
  marks?: readonly { day: number; label: string }[];
  className?: string;
  children?: ReactNode;
}

/** The loan as a landscape: time along the ground, what is still to be paid as height, and somebody walking down. */
export function Landscape({ front, frequency, fmt, behind = null, ridges = noRidges, day, onDay, finish, saved = null, names = true, marks = noMarks, className = "", children }: LandscapeProps) {
  useLocale();
  const frame = useMemo(() => frameOf([front, ...(behind ? [behind] : []), ...ridges.map((ridge) => ridge.profile)]), [front, behind, ridges]);
  const last = front.days.length - 1;
  const at = nearest(front, day);
  const across = acrossPercent(front.days[at], frame);
  const up = upPercent(wholeOf(front, at), frame);
  const end = acrossPercent(front.days[last], frame);
  const start = acrossPercent(front.days[0], frame);
  const interest = front.interest[at];
  const whole = wholeOf(front, at);
  const said = whole <= 0 ? t("Nothing left to pay") : interest > 0 ? t("{amount} to go, {interest} of it interest", { amount: fmt.moneyRounded(whole), interest: fmt.moneyRounded(interest) }) : t("{amount} to go", { amount: fmt.moneyRounded(whole) });
  const date = fmt.monthYear(front.dates[at]);
  const years = useMemo(() => marksOf(isoOf(frame.from), isoOf(frame.to), 8), [frame]);
  const levels = useMemo(() => levelsOf(frame.top, fmt.digits, 3), [frame, fmt.digits]);

  // Each name stands a little way down its ridge, in the middle of the strip that can be seen of it.
  const tags = ridges.flatMap((ridge, place) => {
    if (!ridge.label) return [];
    const { profile } = ridge;
    const index = Math.min(profile.days.length - 1, Math.round(profile.days.length * 0.06));
    const under = ridges[place + 1]?.profile ?? front;
    const high = upPercent(wholeOf(profile, index), frame);
    const low = upPercent(wholeOf(under, nearest(under, profile.days[index])), frame);
    return high - low < 3.4 ? [] : [{ id: ridge.id, label: ridge.label, tone: ridge.tone, left: acrossPercent(profile.days[index], frame), bottom: (high + low) / 2 }];
  });

  const walk = (event: PointerEvent<HTMLDivElement>) => {
    if (event.type === "pointermove" && event.pointerType !== "mouse" && event.buttons === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    onDay(front.days[nearest(front, frame.from + share * (frame.to - frame.from))]);
  };

  return (
    <div className={`land ${className}`}>
      <div className="plot" data-from={frame.from} data-to={frame.to} onPointerDown={walk} onPointerMove={walk}>
        <div className="levels" aria-hidden="true">
          {levels.map((level) => (
            <span key={level} style={{ bottom: `${upPercent(level, frame)}%` }}>
              {fmt.moneyRounded(level)}
            </span>
          ))}
        </div>
        <Drawing label={t("What is still to be paid, from {start} to {end}", { start: fmt.month(front.start), end: fmt.month(front.end) })}>
          {behind ? <Rock profile={behind} frame={frame} frequency={frequency} tone="far" /> : null}
          {ridges.map((ridge) => (
            <Rock key={ridge.id} profile={ridge.profile} frame={frame} frequency={ridge.frequency} tone={ridge.tone} />
          ))}
          <Rock profile={front} frame={frame} frequency={frequency} tone="near" cap />
        </Drawing>
        {tags.map((tag) => (
          <span key={tag.id} className={`ridge-name ${tag.tone}`} style={{ left: `${tag.left}%`, bottom: `${tag.bottom}%` }} aria-hidden="true">
            {tag.label}
          </span>
        ))}
        {names ? (
          <>
            <div className="rock-name of-interest" style={{ left: `${start}%`, bottom: `${upPercent(front.balance[0], frame)}%`, height: `${upPercent(front.interest[0], frame)}%` }}>
              <span>{t("Interest")}</span>
            </div>
            <div className="rock-name of-loan" style={{ left: `${start}%`, bottom: 0, height: `${upPercent(front.balance[0], frame)}%` }}>
              <span>{t("The loan")}</span>
            </div>
          </>
        ) : null}
        {behind && saved ? (
          <>
            <div className="spared" style={{ left: `${start}%`, bottom: `${upPercent(front.top, frame)}%`, height: `${upPercent(behind.top - front.top, frame)}%` }}>
              <span>{t("{amount} less", { amount: saved.interest })}</span>
            </div>
            <Freed from={end} to={acrossPercent(behind.days[behind.days.length - 1], frame)} months={saved.months}>
              {saved.months > 0 ? sooner(saved.months) : null}
            </Freed>
          </>
        ) : null}
        {children}
        <div className="plumb" style={{ left: `${across}%`, height: `${up}%` }} aria-hidden="true" />
        <div className="walks" style={{ left: `${across}%`, bottom: `${up}%` }} aria-hidden="true">
          <Walker load={front.interest[0] > 0 ? interest / front.interest[0] : 0} />
        </div>
        <Finish across={end} date={fmt.monthYear(front.end)} finish={finish} saved={saved !== null} />
      </div>
      <div className="axis">
        <div className="axis-plot">
          {years
            .filter((year) => Math.abs(acrossPercent(dayOf(year.date), frame) - 100) > 7)
            .map((year) => (
              <span key={year.date} className="year" style={{ left: `${acrossPercent(dayOf(year.date), frame)}%` }} aria-hidden="true">
                {year.month ? fmt.monthYear(year.date) : year.date.slice(0, 4)}
              </span>
            ))}
          {marks.map((mark) => (
            <span key={mark.label} className="mark" style={{ left: `${acrossPercent(mark.day, frame)}%` }}>
              {mark.label}
            </span>
          ))}
          <div className="walk" style={{ left: `${start}%`, width: `${Math.max(0, end - start)}%` }}>
            <input type="range" min={0} max={last} step={1} value={at} aria-label={t("Walk along the loan")} aria-valuetext={`${date}: ${said}`} onChange={(event) => onDay(front.days[Number(event.target.value)])} />
          </div>
          <p className="readout" style={{ left: `${across}%`, "--across": `${across}%` } as CSSProperties} aria-hidden="true">
            <strong>{date}</strong> <span>{said}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
