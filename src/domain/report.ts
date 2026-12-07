import { reductionRatio } from "./capacity";
import type { DailyProgress } from "./progress";

export function dailyCell(
  row: DailyProgress | undefined,
  capacity: number | null,
  future: boolean,
) {
  const netChange =
    future || row?.incompleteRemainingDelta
      ? null
      : row
        ? row.added - row.reduced
        : 0;
  return {
    capacity,
    netChange,
    ratio: reductionRatio(netChange, capacity),
    completed:
      future || row?.incompleteCompletedDelta
        ? null
        : (row?.completedDelta ?? 0),
  };
}

export function formatNumber(value: number | null, percent = false): string {
  if (value === null) return "—";
  // Round only for display; do not let binary noise produce a displayed -0.0.
  const rounded = Math.round(value * 10) / 10;
  return `${(Object.is(rounded, -0) ? 0 : rounded).toFixed(1)}${percent ? "%" : ""}`;
}
