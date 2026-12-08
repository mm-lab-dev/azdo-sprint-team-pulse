import type { MemberBurndown } from "./burndown";
import { localDay } from "./progress";

/** Keep balance and capacity on the same day. Today's first positive Completed
 * update switches this member to today, even if a later correction nets it out.
 * Use only the report's asOf and already retrieved history; never the browser clock.
 */
export function capacityComparison(chart: MemberBurndown) {
  const today = localDay(chart.asOf, chart.timeZone);
  const current = chart.points.find((p) => p.day === today && !p.baseline);
  const previous = [...chart.points]
    .reverse()
    .find((p) => p.day < today && p.status !== "future");
  const uncertain =
    current &&
    !current.hasCompletedIncrease &&
    (!current.historyAvailable || current.progress?.incompleteCompletedDelta);
  const basis = uncertain
    ? "unavailable"
    : current?.hasCompletedIncrease
      ? "today"
      : !current && previous
        ? "period-end"
        : !previous && !current
          ? "before-start"
          : "previous";
  const reference = uncertain
    ? undefined
    : basis === "today"
      ? current
      : previous;
  const remaining = reference?.remaining ?? null;
  const capacity = chart.idealUnavailable
    ? null
    : (reference?.remainingCapacity ?? null);
  const percent =
    remaining !== null && capacity !== null && capacity > 0
      ? (remaining / capacity) * 100
      : null;
  return {
    basis,
    point: reference,
    remaining,
    capacity,
    referenceDay: reference?.day ?? null,
    percent: percent !== null && Number.isFinite(percent) ? percent : null,
  };
}
