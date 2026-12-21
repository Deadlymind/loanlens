"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Segmented } from "./fields";

/* ---------------------------------------------------------------------------------------------
 * Shared pieces
 * ------------------------------------------------------------------------------------------- */

export interface ChartSeries {
  key: string;
  label: string;
  scenarioName?: boolean;
  /** A CSS colour, normally one of the --series-N variables. */
  color: string;
  values: (number | null)[];
  /** A comparison line: dashed, in the secondary text colour. */
  reference?: boolean;
}

export interface XTick {
  index: number;
  label: string;
}

const MARGIN = { top: 14, right: 18, bottom: 26, left: 60 };

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Round axis steps: 0, 50K, 100K, 150K rather than 0, 43,217, 86,434. */
export function niceTicks(max: number, target = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const rough = max / target;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  const ticks: number[] = [];
  for (let value = 0; value < max + step * 0.999; value += step) ticks.push(value);
  return ticks;
}

/** Keep only as many x labels as fit, spread evenly. */
function fitTicks(ticks: XTick[], plotWidth: number): XTick[] {
  const room = Math.max(2, Math.floor(plotWidth / 64));
  if (ticks.length <= room) return ticks;
  const step = Math.ceil(ticks.length / room);
  return ticks.filter((_, i) => i % step === 0);
}

function Legend({ series }: { series: ChartSeries[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          {s.reference ? (
            <svg width="16" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="16" y2="4" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="5 3" />
            </svg>
          ) : (
            <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} />
          )}
          {s.scenarioName ? <bdi translate="no">{s.label}</bdi> : s.label}
        </li>
      ))}
    </ul>
  );
}

function Tooltip({ x, width, title, rows }: { x: number; width: number; title: string; rows: { label: string; value: string; color?: string; reference?: boolean; scenarioName?: boolean }[] }) {
  const flip = x > width / 2;
  return (
    <div
      className="pointer-events-none absolute top-1 z-10 min-w-36 rounded-lg border bg-popover px-2.5 py-2 text-xs shadow-md"
      style={flip ? { right: width - x + 12 } : { left: x + 12 }}
      role="status"
    >
      <div className="mb-1 font-medium">{title}</div>
      {rows.map((row, index) => (
        <div key={index} className="flex items-center justify-between gap-4 py-px">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            {row.color && <span className={cn("size-2 rounded-[2px]", row.reference && "opacity-60")} style={{ background: row.color }} />}
            {row.scenarioName ? <bdi translate="no">{row.label}</bdi> : row.label}
          </span>
          <span className="figures text-foreground">{row.value}</span>
        </div>
      ))}
    </div>
  );
}

function useCursor(count: number) {
  const [index, setIndex] = useState<number | null>(null);
  const onKeyDown = (event: KeyboardEvent) => {
    const jump = event.shiftKey ? Math.max(1, Math.round(count / 12)) : 1;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = Math.min(count - 1, (index ?? -1) + jump);
    else if (event.key === "ArrowLeft") next = Math.max(0, (index ?? count) - jump);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else if (event.key === "Escape") {
      setIndex(null);
      return;
    } else return;
    event.preventDefault();
    setIndex(next);
  };
  return { index: index !== null && index < count ? index : null, setIndex, onKeyDown };
}

interface FrameProps {
  width: number;
  height: number;
  yTicks: number[];
  yMax: number;
  formatAxis: (value: number) => string;
  xTicks: { x: number; label: string }[];
  children: ReactNode;
}

function Frame({ width, height, yTicks, yMax, formatAxis, xTicks, children }: FrameProps) {
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  const y = (value: number) => MARGIN.top + plotHeight - (value / yMax) * plotHeight;
  return (
    <svg width={width} height={height} direction="ltr" className="block" aria-hidden="true">
      {yTicks.map((tick) => (
        <g key={tick}>
          <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke="var(--border)" strokeWidth="1" />
          <text x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular">
            {formatAxis(tick)}
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <text key={`${tick.x}-${tick.label}`} x={tick.x} y={height - 8} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular">
          {tick.label}
        </text>
      ))}
      {children}
    </svg>
  );
}

/* ---------------------------------------------------------------------------------------------
 * Line chart
 * ------------------------------------------------------------------------------------------- */

export function LineChart({
  label,
  series,
  pointLabels,
  xTicks,
  format,
  formatAxis,
  height = 264,
}: {
  /** Read by screen readers in place of the picture. */
  label: string;
  series: ChartSeries[];
  /** One label per point, shown in the tooltip. */
  pointLabels: string[];
  xTicks: XTick[];
  format: (value: number) => string;
  formatAxis: (value: number) => string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const count = pointLabels.length;
  const cursor = useCursor(count);
  const clip = useId();

  const plotWidth = Math.max(10, width - MARGIN.left - MARGIN.right);
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  let max = 0;
  for (const s of series) for (const v of s.values) if (v !== null && v > max) max = v;
  const yTicks = niceTicks(max);
  const yMax = yTicks[yTicks.length - 1];
  const x = (index: number) => MARGIN.left + (count > 1 ? (index / (count - 1)) * plotWidth : plotWidth / 2);
  const y = (value: number) => MARGIN.top + plotHeight - (value / yMax) * plotHeight;

  const path = (values: (number | null)[]) => {
    let d = "";
    let pen = false;
    values.forEach((value, index) => {
      if (value === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const lastIndex = (values: (number | null)[]) => {
    for (let i = values.length - 1; i >= 0; i--) if (values[i] !== null) return i;
    return -1;
  };
  const main = series.filter((s) => !s.reference);
  const active = cursor.index;

  return (
    <div>
      <Legend series={series} />
      <div
        ref={ref}
        className="relative rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        tabIndex={0}
        role="group"
        aria-label={`${label}. Use the left and right arrow keys to read values.`}
        onKeyDown={cursor.onKeyDown}
        onBlur={() => cursor.setIndex(null)}
        style={{ height }}
      >
        {width > 0 && (
          <Frame width={width} height={height} yTicks={yTicks} yMax={yMax} formatAxis={formatAxis} xTicks={fitTicks(xTicks, plotWidth).map((t) => ({ x: x(t.index), label: t.label }))}>
            <defs>
              <clipPath id={clip}>
                <rect x={MARGIN.left} y={MARGIN.top - 4} width={plotWidth + 6} height={plotHeight + 5} />
              </clipPath>
            </defs>
            <g clipPath={`url(#${clip})`}>
              {main.slice(0, 1).map((s) => {
                const end = lastIndex(s.values);
                if (end < 1) return null;
                return <path key={s.key} d={`${path(s.values)}L${x(end).toFixed(1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={s.color} opacity="0.1" />;
              })}
              {series
                .filter((s) => s.reference)
                .map((s) => (
                  <path key={s.key} d={path(s.values)} fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="6 4" strokeLinecap="round" />
                ))}
              {main.map((s) => (
                <path key={s.key} d={path(s.values)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              ))}
            </g>
            {active === null &&
              main.map((s) => {
                const end = lastIndex(s.values);
                if (end < 0) return null;
                return <circle key={s.key} cx={x(end)} cy={y(s.values[end] as number)} r="4" fill={s.color} stroke="var(--card)" strokeWidth="2" />;
              })}
            {active !== null && (
              <g>
                <line x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={MARGIN.top + plotHeight} stroke="var(--muted-foreground)" strokeWidth="1" />
                {series.map((s) => {
                  const value = s.values[active];
                  if (value === null || value === undefined) return null;
                  return <circle key={s.key} cx={x(active)} cy={y(value)} r="4" fill={s.reference ? "var(--muted-foreground)" : s.color} stroke="var(--card)" strokeWidth="2" />;
                })}
              </g>
            )}
            <rect
              x={MARGIN.left}
              y={MARGIN.top}
              width={plotWidth}
              height={plotHeight}
              fill="transparent"
              onPointerMove={(event) => {
                const bounds = event.currentTarget.getBoundingClientRect();
                const ratio = (event.clientX - bounds.left) / bounds.width;
                cursor.setIndex(Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1)))));
              }}
              onPointerLeave={() => cursor.setIndex(null)}
            />
          </Frame>
        )}
        {active !== null && width > 0 && (
          <Tooltip
            x={x(active)}
            width={width}
            title={pointLabels[active]}
            rows={series
              .filter((s) => s.values[active] !== null && s.values[active] !== undefined)
              .map((s) => ({ label: s.label, scenarioName: s.scenarioName, value: format(s.values[active] as number), color: s.reference ? "var(--muted-foreground)" : s.color, reference: s.reference }))}
          />
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------
 * Stacked bars
 * ------------------------------------------------------------------------------------------- */

export function StackedBars({
  label,
  series,
  pointLabels,
  xTicks,
  format,
  formatAxis,
  height = 264,
}: {
  label: string;
  /** Bottom of the stack first. */
  series: ChartSeries[];
  pointLabels: string[];
  xTicks: XTick[];
  format: (value: number) => string;
  formatAxis: (value: number) => string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const count = pointLabels.length;
  const cursor = useCursor(count);

  const plotWidth = Math.max(10, width - MARGIN.left - MARGIN.right);
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  const totals = pointLabels.map((_, i) => series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0));
  const yTicks = niceTicks(Math.max(0, ...totals));
  const yMax = yTicks[yTicks.length - 1];
  const band = plotWidth / Math.max(1, count);
  // Thin bars with air between them; when there are hundreds, let them touch.
  const barWidth = band >= 6 ? Math.min(24, band - 2) : band;
  const gap = barWidth >= 6 ? 2 : 0;
  const center = (index: number) => MARGIN.left + band * (index + 0.5);
  const scale = (value: number) => (value / yMax) * plotHeight;
  const baseline = MARGIN.top + plotHeight;
  const active = cursor.index;

  return (
    <div>
      <Legend series={series} />
      <div
        ref={ref}
        className="relative rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        tabIndex={0}
        role="group"
        aria-label={`${label}. Use the left and right arrow keys to read values.`}
        onKeyDown={cursor.onKeyDown}
        onBlur={() => cursor.setIndex(null)}
        style={{ height }}
      >
        {width > 0 && (
          <Frame width={width} height={height} yTicks={yTicks} yMax={yMax} formatAxis={formatAxis} xTicks={fitTicks(xTicks, plotWidth).map((t) => ({ x: center(t.index), label: t.label }))}>
            {active !== null && <rect x={center(active) - band / 2} y={MARGIN.top} width={band} height={plotHeight} fill="var(--muted)" />}
            {pointLabels.map((_, index) => {
              let offset = 0;
              const present = series.filter((s) => (s.values[index] ?? 0) > 0);
              return (
                <g key={index}>
                  {present.map((s, level) => {
                    const full = scale(s.values[index] ?? 0);
                    const top = baseline - offset - full;
                    offset += full;
                    const isTop = level === present.length - 1;
                    // A 2px gap in the surface colour separates segments.
                    const drawn = Math.max(0.5, full - (isTop || full < 3 ? 0 : gap));
                    const left = center(index) - barWidth / 2;
                    const radius = isTop && barWidth >= 8 ? Math.min(4, barWidth / 2, drawn) : 0;
                    const yTop = baseline - offset + (full - drawn);
                    if (radius === 0) return <rect key={s.key} x={left} y={top + (full - drawn)} width={barWidth} height={drawn} fill={s.color} />;
                    return (
                      <path
                        key={s.key}
                        d={`M${left} ${yTop + drawn}V${yTop + radius}a${radius} ${radius} 0 0 1 ${radius} ${-radius}h${barWidth - 2 * radius}a${radius} ${radius} 0 0 1 ${radius} ${radius}V${yTop + drawn}Z`}
                        fill={s.color}
                      />
                    );
                  })}
                </g>
              );
            })}
            <rect
              x={MARGIN.left}
              y={MARGIN.top}
              width={plotWidth}
              height={plotHeight}
              fill="transparent"
              onPointerMove={(event) => {
                const bounds = event.currentTarget.getBoundingClientRect();
                const ratio = (event.clientX - bounds.left) / bounds.width;
                cursor.setIndex(Math.min(count - 1, Math.max(0, Math.floor(ratio * count))));
              }}
              onPointerLeave={() => cursor.setIndex(null)}
            />
          </Frame>
        )}
        {active !== null && width > 0 && (
          <Tooltip
            x={center(active)}
            width={width}
            title={pointLabels[active]}
            rows={[
              ...[...series].reverse().map((s) => ({ label: s.label, value: format(s.values[active] ?? 0), color: s.color })),
              ...(series.length > 1 ? [{ label: "Total", value: format(totals[active]) }] : []),
            ]}
          />
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------
 * Card with a chart / table switch
 * ------------------------------------------------------------------------------------------- */

export function DataTable({ caption, headers, rows, scenarioColumns }: { caption: string; headers: string[]; rows: string[][]; scenarioColumns?: boolean }) {
  return (
    <div className="max-h-72 overflow-auto rounded-lg border" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
          <tr>
            {headers.map((header, i) => (
              <th key={i} scope="col" className={cn("px-3 py-2 font-medium whitespace-nowrap", i === 0 ? "text-left" : "text-right")}>
                {scenarioColumns && i > 0 ? <bdi translate="no">{header}</bdi> : header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-t">
              {row.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className="px-3 py-1.5 text-left font-normal whitespace-nowrap">
                    {cell}
                  </th>
                ) : (
                  <td key={i} className="figures px-3 py-1.5 text-right whitespace-nowrap">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ChartCard({
  title,
  description,
  controls,
  chart,
  table,
}: {
  title: string;
  description: string;
  controls?: ReactNode;
  chart: ReactNode;
  table: ReactNode;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <section className="rounded-2xl border bg-card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{title}</h3>
          <p className="text-[13px] text-muted-foreground">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          {controls}
          <Segmented
            label={`${title}: show as`}
            size="sm"
            className="w-auto"
            value={view}
            onChange={setView}
            options={[
              { value: "chart", label: "Chart" },
              { value: "table", label: "Table" },
            ]}
          />
        </div>
      </div>
      {view === "chart" ? chart : table}
    </section>
  );
}
