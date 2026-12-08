import {
  capacityFor,
  dayOffFor,
  type MemberCapacity,
  type TeamCalendar,
} from "./capacity";
import {
  localDay,
  summarize,
  type DailyProgress,
  type Revision,
} from "./progress";

export type ChangeKind =
  | "created"
  | "scope-in"
  | "scope-out"
  | "iteration-in"
  | "iteration-out"
  | "transfer-in"
  | "transfer-out"
  | "remaining-change";
export interface BurndownChange {
  id: number;
  kind: ChangeKind;
  delta: number | null;
}
export interface BurndownPoint {
  day: string;
  baseline: boolean;
  status: "known" | "missing" | "future";
  remaining: number | null;
  ideal: number | null;
  remainingCapacity: number | null;
  capacity: number | null;
  dayOff: boolean;
  progress?: DailyProgress;
  changes: BurndownChange[];
  openingRemaining: number | null;
  intraday: IntradayObservation[];
  historyAvailable: boolean;
  hasCompletedIncrease: boolean;
}
export interface IntradayObservation {
  at: string;
  remaining: number | null;
  change: BurndownChange;
}
export interface MemberBurndown {
  idealCapacityPercent: number;
  memberId: string | null;
  name: string;
  points: BurndownPoint[];
  idealUnavailable: string | null;
  timeZone: string;
  asOf: string;
}
export interface BurndownInput {
  idealCapacityPercent?: number;
  revisions: readonly Revision[];
  days: readonly string[];
  members: ReadonlyMap<string | null, string>;
  calendar: TeamCalendar;
  capacities: ReadonlyMap<string | null, MemberCapacity>;
  timeZone: string;
  asOf: string;
  /** Caller must mark incompletely fetched days instead of passing an empty result as zero. */
  unavailableDays?: readonly string[];
}

export function buildBurndowns(input: BurndownInput): MemberBurndown[] {
  const idealPercent = input.idealCapacityPercent ?? 80;
  if (!Number.isInteger(idealPercent) || idealPercent < 0 || idealPercent > 100)
    throw new Error("Invalid ideal capacity percentage");
  if (!input.days.length) return [];
  const requested = [...input.days].sort();
  const start = requested[0]!;
  // Validate before doing calendar arithmetic, including revisions and the cutoff.
  summarize(input.revisions, requested, input.timeZone, input.asOf);
  // The table may omit weekends, but the chart must show flat non-working days.
  const days: string[] = [];
  for (
    let date = Date.parse(`${start}T00:00:00Z`);
    date <= Date.parse(`${requested.at(-1)!}T00:00:00Z`);
    date += 86_400_000
  ) {
    days.push(new Date(date).toISOString().slice(0, 10));
  }
  const before = new Date(Date.parse(`${start}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const report = summarize(
    input.revisions,
    [before, ...days],
    input.timeZone,
    input.asOf,
  );
  const byMember = new Map<string | null, Map<string, DailyProgress>>();
  for (const row of report) {
    if (!byMember.has(row.assigneeId)) byMember.set(row.assigneeId, new Map());
    byMember.get(row.assigneeId)!.set(row.day, row);
  }
  const unavailable = new Set(input.unavailableDays);
  const cutoffDay = localDay(input.asOf, input.timeZone);
  const cutoff = Date.parse(input.asOf);
  const changes = new Map<string | null, Map<string, BurndownChange[]>>();
  const observations = new Map<
    string | null,
    Map<string, IntradayObservation[]>
  >();
  const states = new Map<number, Revision>();
  const completedDays = new Map<string | null, Set<string>>();
  const add = (
    memberId: string | null,
    day: string,
    change: BurndownChange,
    at: string,
  ) => {
    if (!changes.has(memberId)) changes.set(memberId, new Map());
    const byDay = changes.get(memberId)!;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day)!.push(change);
    if (!observations.has(memberId)) observations.set(memberId, new Map());
    const timeline = observations.get(memberId)!;
    if (!timeline.has(day)) timeline.set(day, []);
    let balance = 0,
      missing = false;
    for (const state of states.values()) {
      if (!state.inScope || state.assigneeId !== memberId) continue;
      if (state.remaining === null) missing = true;
      else balance += state.remaining;
    }
    timeline
      .get(day)!
      .push({ at, remaining: missing ? null : balance, change });
  };
  const revisions = [...input.revisions].sort(
    (a, b) =>
      Date.parse(a.changedAt) - Date.parse(b.changedAt) ||
      a.id - b.id ||
      a.revision - b.revision,
  );
  for (const next of revisions) {
    if (Date.parse(next.changedAt) > cutoff) break;
    const previous = states.get(next.id);
    states.set(next.id, next);
    const day = localDay(next.changedAt, input.timeZone);
    if (day < start || day > days.at(-1)!) continue;
    if (!previous && next.revision > 1)
      throw new Error(`Missing pre-period baseline for Work Item ${next.id}`);
    const moved =
      previous?.inScope &&
      next.inScope &&
      previous.assigneeId !== next.assigneeId;
    const iterationMoved = Boolean(
      previous?.iterationPath &&
      next.iterationPath &&
      previous.iterationPath.toLowerCase() !== next.iterationPath.toLowerCase(),
    );
    // A positive Completed Work update belongs to the member who owned the
    // Task continuously in scope. Transfers/creation/unknown values are not work.
    if (
      previous?.inScope &&
      next.inScope &&
      !moved &&
      previous.completed !== null &&
      next.completed !== null &&
      next.completed > previous.completed
    ) {
      if (!completedDays.has(next.assigneeId))
        completedDays.set(next.assigneeId, new Set());
      completedDays.get(next.assigneeId)!.add(day);
    }
    if (previous?.inScope && (!next.inScope || moved)) {
      add(
        previous.assigneeId,
        day,
        {
          id: next.id,
          kind: moved
            ? "transfer-out"
            : iterationMoved
              ? "iteration-out"
              : "scope-out",
          delta: previous.remaining === null ? null : -previous.remaining,
        },
        next.changedAt,
      );
    }
    if (next.inScope && (!previous?.inScope || moved)) {
      add(
        next.assigneeId,
        day,
        {
          id: next.id,
          kind: moved
            ? "transfer-in"
            : previous
              ? iterationMoved
                ? "iteration-in"
                : "scope-in"
              : "created",
          delta: next.remaining,
        },
        next.changedAt,
      );
    }
    if (
      previous?.inScope &&
      next.inScope &&
      !moved &&
      previous.remaining !== next.remaining
    ) {
      add(
        next.assigneeId,
        day,
        {
          id: next.id,
          kind: "remaining-change",
          delta:
            previous.remaining === null || next.remaining === null
              ? null
              : next.remaining - previous.remaining,
        },
        next.changedAt,
      );
    }
  }

  return [...input.members].map(([memberId, name]) => {
    const memberRows = byMember.get(memberId);
    const baselineRow = memberRows?.get(before);
    const baselineKnown =
      start <= cutoffDay &&
      !unavailable.has(before) &&
      !baselineRow?.missingRemaining;
    const baseline = baselineKnown ? (baselineRow?.remaining ?? 0) : null;
    const capacities = days.map((day) =>
      capacityFor(day, input.calendar, input.capacities.get(memberId)),
    );
    const total = capacities.reduce<number>(
      (sum, value) => sum + (value ?? 0),
      0,
    );
    const idealUnavailable = capacities.some((value) => value === null)
      ? "キャパシティに未設定あり"
      : null;
    let cumulative = 0;
    const points: BurndownPoint[] = [
      {
        day: before,
        baseline: true,
        status:
          start > cutoffDay ? "future" : baselineKnown ? "known" : "missing",
        remaining: baseline,
        remainingCapacity: idealUnavailable ? null : total,
        ideal: idealUnavailable ? null : (total * idealPercent) / 100,
        capacity: null,
        dayOff: false,
        changes: [],
        openingRemaining: null,
        intraday: [],
        historyAvailable: false,
        hasCompletedIncrease: false,
      },
    ];
    for (const [index, day] of days.entries()) {
      cumulative += capacities[index] ?? 0;
      const row = memberRows?.get(day);
      const status =
        day > cutoffDay
          ? "future"
          : unavailable.has(day) || row?.missingRemaining
            ? "missing"
            : "known";
      points.push({
        day,
        baseline: false,
        status,
        openingRemaining: points.at(-1)!.remaining,
        remaining: status === "known" ? (row?.remaining ?? 0) : null,
        // Planned remaining capacity is independent of actual workload and scope changes.
        remainingCapacity: idealUnavailable
          ? null
          : Math.max(0, total - cumulative),
        ideal: idealUnavailable
          ? null
          : (Math.max(0, total - cumulative) * idealPercent) / 100,
        capacity: capacities[index] ?? null,
        dayOff: dayOffFor(day, input.calendar, input.capacities.get(memberId)),
        progress: status === "known" ? row : undefined,
        changes:
          status === "known" ? (changes.get(memberId)?.get(day) ?? []) : [],
        intraday:
          status === "future" || unavailable.has(day)
            ? []
            : (observations.get(memberId)?.get(day) ?? []),
        historyAvailable: status !== "future" && !unavailable.has(day),
        hasCompletedIncrease: completedDays.get(memberId)?.has(day) ?? false,
      });
    }
    return {
      idealCapacityPercent: idealPercent,
      memberId,
      name,
      points,
      idealUnavailable,
      timeZone: input.timeZone,
      asOf: input.asOf,
    };
  });
}

export function isScopeMarker(change: BurndownChange): boolean {
  return (
    change.kind !== "remaining-change" ||
    change.delta === null ||
    change.delta > 0
  );
}
