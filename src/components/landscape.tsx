"use client";
import { type CSSProperties, type KeyboardEvent, memo, type PointerEvent, type ReactNode, type RefObject, useLayoutEffect, useMemo, useRef } from "react";
import { t } from "@/i18n";
import type { Frequency } from "@/lib/loan/dates";
import type { Formatter } from "@/lib/loan/format";
import { acrossOf, bodyPath, capPath, dayOf, edgePath, facetsOf, foldsOf, type Frame, heightOf, isoOf, levelsOf, loanOf, marksOf, nearest, type Profile, skyFor, wholeOf } from "@/lib/loan/mountain";
import { sooner } from "@/lib/say";
import { useLocale } from "@/use-locale";
import "./landscape.css";

export const frameOf = (profiles: readonly Profile[]): Frame => ({
  from: Math.min(...profiles.map((one) => one.days[0])),
  to: Math.max(...profiles.map((one) => one.days[one.days.length - 1])),
  top: Math.max(...profiles.map((one) => one.top)),
});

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
      <path className="walker-pack" d="M1 18h14q3 0 3 3v20H4q-3 0-3-3Z" transform={`translate(18 41) scale(${size}) translate(-18 -41)`} />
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
function Freed({ from, to, months }: { from: number; to: number; months: number }) {
  const trees = Math.min(45, Math.floor(months / 12));
  return (
    <div className="freed" style={{ left: `${from}%`, width: `${Math.max(0, to - from)}%` }} aria-hidden="true">
      {Array.from({ length: trees }, (_, index) => (
        <Fir key={index} />
      ))}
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
function Finish({ across, date, finish, saved }: { across: number; date: string; finish?: FinishProps; saved: string }) {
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
  const inside = (
    <>
      <svg viewBox="0 0 34 58" width={34} height={58} aria-hidden="true">
        <path className="flag-pole" d="M4 0h4v58H4Z" />
        <path className="flag-cloth" d="M8 3h26l-8 10 8 10H8Z" />
      </svg>
      <span className="finish-words" dir="auto">
        <strong>{date}</strong>
        {saved ? <span>{saved}</span> : null}
      </span>
    </>
  );
  // Close to the right edge the flag blows to the left, where there is room.
  const shared = { className: "finish", style: { left: `${across}%`, "--across": across / 100 } as CSSProperties, "data-saved": saved ? "" : undefined, "data-back": across > 93 ? "" : undefined };
  if (!finish) return <div {...shared}>{inside}</div>;
  return (
    <div
      {...shared}
      role="slider"
      tabIndex={0}
      aria-label={finish.label}
      aria-valuemin={1}
      aria-valuemax={finish.most}
      aria-valuenow={finish.count}
      aria-valuetext={saved ? `${date}, ${saved}` : date}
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
      {inside}
    </div>
  );
}

export interface Ridge {
  id: string;
  profile: Profile;
  frequency: Frequency;
  tone: string;
  cap?: boolean;
  /** A name that stands where this mountain ends. */
  name?: string;
  /** The name was typed by the visitor. */
  own?: boolean;
  /** A smaller mountain that stands in front of the walker's one. */
  inFront?: boolean;
}

const noRidges: readonly Ridge[] = [];
const endOf = (profile: Profile): number => profile.days[profile.days.length - 1];

interface End {
  id: string;
  name: string;
  own: boolean;
  day: number;
  date: string;
  /** The loan somebody walks along. */
  front?: boolean;
}

/**
 * Where several mountains have names, each has a sign on a pole where it ends, in place of the flag. They stand one
 * above the other, the first end at the bottom, so that no name lies on another and no pole runs through one.
 */
function Ends({ ends, frame, fmt }: { ends: readonly End[]; frame: Frame; fmt: Formatter }) {
  const rows = [...ends].sort((a, b) => a.day - b.day);
  // The lowest is drawn last, in front of the poles of the others.
  return rows.map((_, index) => rows.length - 1 - index).map((row) => {
    const { id, name, own, day, date, front } = rows[row];
    const across = acrossPercent(day, frame);
    return (
      <p key={id} className={front ? "end is-front" : "end"} dir="auto" style={{ left: `${across}%`, "--across": across / 100, "--row": row } as CSSProperties}>
        <strong data-user-content={own ? "" : undefined}>{name}</strong> <span>{fmt.monthYear(date)}</span>
      </p>
    );
  });
}

/** Words that stand in the sky push the summit down where somebody would walk behind them. */
function useSky(words: RefObject<HTMLElement | null> | undefined, front: Profile, frame: Frame) {
  const plot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [here, above] = [plot.current, words?.current];
    const [land, walker] = [here?.parentElement, here?.querySelector(".walker")];
    if (!here || !above || !land || !walker) return;
    const make = () => {
      const [box, text, person] = [here, above.lastElementChild ?? above, walker].map((one) => one.getBoundingClientRect());
      const { top } = land.getBoundingClientRect();
      const inTheSky = box.width > 0 && getComputedStyle(above).position === "absolute";
      const share = (text.left - person.width / 2 - box.left) / box.width;
      land.style.setProperty("--sky-room", inTheSky ? `${skyFor(front, frame, { share, words: text.bottom - top, tall: person.height, ground: box.bottom - top })}px` : "0px");
    };
    make();
    const watch = new ResizeObserver(make);
    watch.observe(land);
    watch.observe(above);
    return () => watch.disconnect();
  }, [words, front, frame]);
  return plot;
}

interface LandscapeProps {
  /** The loan somebody walks along. */
  front: Profile;
  /** What it is called, where other mountains have names as well. */
  name?: string;
  own?: boolean;
  frequency: Frequency;
  fmt: Formatter;
  /** The same loan without the extra payments. */
  behind?: Profile | null;
  /** More mountains, the farthest first. */
  ridges?: readonly Ridge[];
  /** Where the walker stands, as a day. */
  day: number;
  onDay: (day: number) => void;
  finish?: FinishProps;
  /** What the extra payments save: whole months, and an amount already written out. */
  saved?: { months: number; interest: string } | null;
  /** What stands in the sky on the right. */
  words?: RefObject<HTMLElement | null>;
  /** Names on the rock itself. Off where other mountains stand in front of it. */
  names?: boolean;
  /** Today, where the loan is already running. */
  today?: string;
  className?: string;
  children?: ReactNode;
}

/** The loan as a landscape: time along the ground, what is still to be paid as height, and somebody walking down. */
export function Landscape({ front, name = "", own = false, frequency, fmt, behind = null, ridges = noRidges, day, onDay, finish, saved = null, words, names = true, today = "", className = "", children }: LandscapeProps) {
  useLocale();
  const frame = useMemo(() => frameOf([front, ...(behind ? [behind] : []), ...ridges.map((ridge) => ridge.profile)]), [front, behind, ridges]);
  const plot = useSky(words, front, frame);
  const last = front.days.length - 1;
  const at = nearest(front, day);
  const across = acrossPercent(front.days[at], frame);
  const up = upPercent(wholeOf(front, at), frame);
  const end = acrossPercent(front.days[last], frame);
  const start = acrossPercent(front.days[0], frame);
  const interest = front.interest[at];
  // The names stand on the rock, never beside a mountain that is over after a few payments.
  const nameWidth = `${Math.min(26, end - start)}%`;
  const sayAt = (index: number) => {
    const [whole, inIt] = [wholeOf(front, index), front.interest[index]];
    if (whole <= 0) return t("Nothing left to pay");
    return inIt > 0 ? t("{amount} to go, {interest} of it interest", { amount: fmt.moneyRounded(whole), interest: fmt.moneyRounded(inIt) }) : t("{amount} to go", { amount: fmt.moneyRounded(whole) });
  };
  const said = sayAt(at);
  const date = fmt.monthYear(front.dates[at]);
  const named = ridges.flatMap(({ id, name: called, own: typed = false, profile }) => (called ? [{ id, name: called, own: typed, day: endOf(profile), date: profile.end }] : []));
  const years = useMemo(() => marksOf(isoOf(frame.from), isoOf(frame.to), 8), [frame]);
  const levels = useMemo(() => {
    const found = levelsOf(frame.top, fmt.digits, 3);
    // The margin has room for nine characters. Longer amounts are written short, such as 40B.
    const write = found.some((level) => fmt.moneyRounded(level).length > 9) ? fmt.moneyCompact : fmt.moneyRounded;
    return found.map((level) => ({ level, words: write(level) }));
  }, [frame, fmt]);
  const [behindIt, before] = [ridges.filter((ridge) => !ridge.inFront), ridges.filter((ridge) => ridge.inFront)];
  const now = today && today > isoOf(frame.from) && today < isoOf(frame.to) ? acrossPercent(dayOf(today), frame) : null;

  const walk = (event: PointerEvent<HTMLDivElement>) => {
    if (event.type === "pointermove" && event.pointerType !== "mouse" && event.buttons === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    onDay(front.days[nearest(front, frame.from + share * (frame.to - frame.from))]);
  };
  const rock = (ridge: Ridge) => <Rock key={ridge.id} profile={ridge.profile} frame={frame} frequency={ridge.frequency} tone={ridge.tone} cap={ridge.cap} />;

  return (
    <div className={`land ${className}`}>
      <div className="plot" ref={plot} data-from={frame.from} data-to={frame.to} onPointerDown={walk} onPointerMove={walk}>
        <div className="levels" aria-hidden="true">
          {levels.map(({ level, words }) => (
            <span key={level} style={{ bottom: `${upPercent(level, frame)}%` }}>
              {words}
            </span>
          ))}
        </div>
        <Drawing label={t("What is still to be paid, from {start} to {end}", { start: fmt.month(front.start), end: fmt.month(front.end) })}>
          {behind ? <Rock profile={behind} frame={frame} frequency={frequency} tone="far" /> : null}
          {behindIt.map(rock)}
          <Rock profile={front} frame={frame} frequency={frequency} tone="near" cap />
          {before.map(rock)}
          {before.length ? <path className="path-again" d={edgePath(front, frame, wholeOf)} vectorEffect="non-scaling-stroke" /> : null}
        </Drawing>
        {names ? (
          <>
            <div className="rock-name of-interest" style={{ left: `${start}%`, width: nameWidth, bottom: `${upPercent(front.balance[0], frame)}%`, height: `${upPercent(front.interest[0], frame)}%` }}>
              <span>{t("Interest")}</span>
            </div>
            <div className="rock-name of-loan" style={{ left: `${start}%`, width: nameWidth, bottom: 0, height: `${upPercent(front.balance[0], frame)}%` }}>
              <span>{t("The loan")}</span>
            </div>
          </>
        ) : null}
        {behind && saved ? (
          <>
            <div className="spared" style={{ left: `${start}%`, bottom: `${upPercent(front.top, frame)}%`, height: `${upPercent(behind.top - front.top, frame)}%` }}>
              {across - start > 19 ? <span>{t("{amount} less", { amount: saved.interest })}</span> : null}
            </div>
            <Freed from={end} to={acrossPercent(behind.days[behind.days.length - 1], frame)} months={saved.months} />
          </>
        ) : null}
        {children}
        <div className="plumb" style={{ left: `${across}%`, height: `${up}%` }} aria-hidden="true" />
        <div className="walks" style={{ left: `${across}%`, bottom: `${up}%` }} aria-hidden="true">
          <Walker load={front.interest[0] > 0 ? interest / front.interest[0] : 0} />
        </div>
        {named.length ? (
          <Ends ends={[{ id: "front", name, own, day: front.days[last], date: front.end, front: true }, ...named]} frame={frame} fmt={fmt} />
        ) : (
          <Finish across={end} date={fmt.monthYear(front.end)} finish={finish} saved={saved && saved.months > 0 ? sooner(saved.months) : ""} />
        )}
      </div>
      <div className="axis">
        <div className="axis-plot">
          {years.map(({ date: from, month }) => {
            const x = acrossPercent(dayOf(from), frame);
            return (
              <span key={from} className="year" style={{ left: `${x}%`, "--across": x / 100 } as CSSProperties} aria-hidden="true">
                {month ? fmt.monthYear(from) : from.slice(0, 4)}
              </span>
            );
          })}
          {now === null ? null : <span className="today" style={{ left: `${now}%` }} title={t("Today")} />}
          <div className="walk" style={{ left: `${start}%`, width: `${Math.max(0, end - start)}%` }}>
            <input type="range" min={0} max={last} step={1} value={at} aria-label={t("Walk along the loan")} aria-valuetext={`${date}: ${said}`} onChange={(event) => onDay(front.days[Number(event.target.value)])} />
          </div>
          <p className="readout" dir="auto" style={{ left: `${across}%`, "--across": `${across}%` } as CSSProperties} aria-hidden="true">
            <strong>{date}</strong> <span>{said}</span>
          </p>
          {/* The longest one, unseen: it keeps the room, so that nothing jumps where one position needs a second line. */}
          <p className="readout is-room" dir="auto" aria-hidden="true">
            <strong>{date}</strong> <span>{sayAt(0)}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
