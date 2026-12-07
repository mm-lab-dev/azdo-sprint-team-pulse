import type { BurndownPoint } from "./burndown";

export type GraphStyle = "candle" | "combined";
export interface DailyCandle {
  open: number;
  high: number;
  low: number;
  close: number;
  direction: "increase" | "decrease" | "flat";
}

/** Replay the member's aggregate balance, never the highs/lows of individual Tasks. */
export function dailyCandle(point: BurndownPoint): DailyCandle | null {
  if (
    point.baseline ||
    point.status !== "known" ||
    point.openingRemaining === null ||
    point.remaining === null ||
    point.progress?.incompleteRemainingDelta ||
    point.changes.some((change) => change.delta === null)
  )
    return null;
  const open = point.openingRemaining,
    close = point.remaining;
  let balance = open,
    high = open,
    low = open;
  for (const change of point.changes) {
    balance += change.delta!;
    high = Math.max(high, balance);
    low = Math.min(low, balance);
  }
  if (
    Math.abs(balance - close) >
    1e-9 * Math.max(1, Math.abs(balance), Math.abs(close))
  ) {
    throw new Error(`Daily candle does not reconcile on ${point.day}`);
  }
  return {
    open,
    high: Math.max(high, close),
    low: Math.min(low, close),
    close,
    direction: close > open ? "increase" : close < open ? "decrease" : "flat",
  };
}
