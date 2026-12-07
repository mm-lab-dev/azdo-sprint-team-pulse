import type { BurndownChange, BurndownPoint, MemberBurndown } from "./burndown";
import { localDay } from "./progress";

export interface IntradaySample {
  at: number;
  remaining: number | null;
  kind: "opening" | "change" | "closing";
  change?: BurndownChange;
}
export interface IntradaySeries {
  day: string;
  timeZone: string;
  start: number;
  end: number;
  observedEnd: number;
  status: "ready" | "partial" | "unavailable" | "future";
  samples: IntradaySample[];
}

export interface HourlyCandle {
  start: number;
  end: number;
  observedEnd: number;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  known: boolean;
  partial: boolean;
  direction: "increase" | "decrease" | "flat" | null;
}

/** Hour buckets are [start,end); an update at 12:00 belongs to the 12:00 hour. */
export function hourlyCandles(series: IntradaySeries): HourlyCandle[] {
  if (!series.samples.length) return [];
  const updates = series.samples.filter((sample) => sample.kind !== "opening");
  let index = 0,
    balance = series.samples[0]!.remaining;
  const candles: HourlyCandle[] = [];
  for (
    let start = series.start;
    start < series.end && start <= series.observedEnd;
    start += 3_600_000
  ) {
    const end = Math.min(start + 3_600_000, series.end);
    const observedEnd = Math.min(end, series.observedEnd);
    const open = balance;
    let high = balance,
      low = balance,
      known = balance !== null;
    while (index < updates.length) {
      const sample = updates[index]!;
      const dayEnd =
        sample.kind === "closing" &&
        sample.at === series.end &&
        sample.at === end;
      if (sample.at > series.observedEnd || (sample.at >= end && !dayEnd))
        break;
      balance = sample.remaining;
      if (balance === null) known = false;
      else {
        high = Math.max(high ?? balance, balance);
        low = Math.min(low ?? balance, balance);
      }
      index++;
    }
    const close = balance;
    candles.push({
      start,
      end,
      observedEnd,
      open,
      high: known ? high : null,
      low: known ? low : null,
      close,
      known,
      partial: observedEnd < end,
      direction:
        !known || open === null || close === null
          ? null
          : close > open
            ? "increase"
            : close < open
              ? "decrease"
              : "flat",
    });
  }
  return candles;
}

/** Locate the real local date boundary, including 23/25-hour DST days. */
function startOfDay(day: string, timeZone: string): number {
  const guess = Date.parse(`${day}T00:00:00Z`);
  let low = guess - 36 * 3_600_000,
    high = guess + 36 * 3_600_000;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (localDay(new Date(mid).toISOString(), timeZone) < day) low = mid + 1;
    else high = mid;
  }
  if (localDay(new Date(low).toISOString(), timeZone) !== day)
    throw new Error("Local date does not exist");
  return low;
}

export function buildIntraday(
  chart: MemberBurndown,
  point: BurndownPoint,
): IntradaySeries {
  const nextDay = new Date(Date.parse(`${point.day}T00:00:00Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10);
  const start = startOfDay(point.day, chart.timeZone),
    end = startOfDay(nextDay, chart.timeZone);
  const observedEnd = Math.max(start, Math.min(end, Date.parse(chart.asOf)));
  const result: IntradaySeries = {
    day: point.day,
    timeZone: chart.timeZone,
    start,
    end,
    observedEnd,
    status: point.status === "future" ? "future" : "unavailable",
    samples: [],
  };
  if (point.baseline || point.status === "future" || !point.historyAvailable)
    return result;
  const samples: IntradaySample[] = [
    { at: start, remaining: point.openingRemaining, kind: "opening" },
  ];
  for (const observation of point.intraday) {
    const at = Date.parse(observation.at);
    if (!Number.isFinite(at) || at < start || at >= end || at > observedEnd) {
      throw new Error("Intraday observation is outside the observed local day");
    }
    if (at < samples.at(-1)!.at)
      throw new Error("Intraday observations are out of order");
    samples.push({
      at,
      remaining: observation.remaining,
      kind: "change",
      change: observation.change,
    });
  }
  const last = samples.at(-1)!;
  if (
    last.remaining !== point.remaining &&
    last.remaining !== null &&
    point.remaining !== null &&
    Math.abs(last.remaining - point.remaining) >
      1e-9 * Math.max(1, Math.abs(point.remaining))
  ) {
    throw new Error("Intraday closing balance does not reconcile");
  }
  samples.push({
    at: observedEnd,
    remaining: point.remaining,
    kind: "closing",
  });
  return {
    ...result,
    status: samples.some((sample) => sample.remaining === null)
      ? "partial"
      : "ready",
    samples,
  };
}

/** A recorded value holds until its next revision; unknown intervals stay disconnected. */
export function intradayPath(
  samples: readonly IntradaySample[],
  x: (at: number) => number,
  y: (value: number) => number,
): string {
  let previous: IntradaySample | undefined;
  const commands: string[] = [];
  for (const sample of samples) {
    if (previous?.remaining !== null && previous?.remaining !== undefined) {
      commands.push(`H${x(sample.at)}`);
      if (sample.remaining !== null) commands.push(`V${y(sample.remaining)}`);
    } else if (sample.remaining !== null)
      commands.push(`M${x(sample.at)},${y(sample.remaining)}`);
    previous = sample;
  }
  return commands.join(" ");
}
