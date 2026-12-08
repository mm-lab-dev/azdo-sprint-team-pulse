import type { BurndownPoint, MemberBurndown } from "./burndown";
import { dailyMovement } from "./movement";
import { localDay } from "./progress";

export type DailyStatus =
  "met" | "short" | "partial" | "off" | "unknown" | "future";
export interface DailyAssessment {
  point: BurndownPoint;
  status: DailyStatus;
  reduction: number | null;
  capacity: number | null;
  percent: number | null;
  difference: number | null;
}

/** Each day stands alone. Scope movements/creation are excluded and no surplus
 * is carried forward. The upper ideal-line setting never enters this calculation.
 */
export function dailyAssessments(chart: MemberBurndown): DailyAssessment[] {
  const today = localDay(chart.asOf, chart.timeZone);
  return chart.points
    .filter((point) => !point.baseline)
    .map((point) => {
      const result: DailyAssessment = {
        point,
        status: "unknown",
        reduction: null,
        capacity: point.capacity,
        percent: null,
        difference: null,
      };
      if (point.day > today || point.status === "future")
        return { ...result, status: "future" };
      const net = point.historyAvailable
        ? dailyMovement(point).updates.net
        : null;
      const reduction = net === null ? null : -net;
      if (point.dayOff || point.capacity === 0)
        return { ...result, reduction, status: "off" };
      if (reduction === null || point.capacity === null || point.capacity <= 0)
        return result;
      const percent = (reduction / point.capacity) * 100;
      if (!Number.isFinite(percent)) return result;
      return {
        ...result,
        reduction,
        percent,
        difference: reduction - point.capacity,
        status:
          point.day === today
            ? "partial"
            : percent >= 100 - 1e-9
              ? "met"
              : "short",
      };
    });
}
