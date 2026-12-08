import { validateDay } from "./capacity";

/** Full revision snapshots, not sparse REST update field bags. */
export interface Revision {
  id: number;
  revision: number;
  changedAt: string;
  assigneeId: string | null;
  inScope: boolean;
  remaining: number | null;
  completed: number | null;
  iterationPath?: string;
}

export interface DailyProgress {
  day: string;
  assigneeId: string | null;
  remaining: number | null;
  missingRemaining: number;
  added: number;
  reduced: number;
  completedDelta: number;
  incompleteRemainingDelta: boolean;
  incompleteCompletedDelta: boolean;
}

const dayFormatters = new Map<string, Intl.DateTimeFormat>();
export function localDay(timestamp: string, timeZone: string): string {
  let formatter = dayFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dayFormatters.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(new Date(timestamp));
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Caller supplies all relevant history, including the state before the period. */
export function summarize(
  revisions: readonly Revision[],
  days: readonly string[],
  timeZone: string,
  asOf?: string,
): DailyProgress[] {
  days.forEach(validateDay);
  const cutoff = asOf === undefined ? Infinity : Date.parse(asOf);
  if (
    asOf !== undefined &&
    (!Number.isFinite(cutoff) || !/(Z|[+-]\d\d:\d\d)$/.test(asOf))
  ) {
    throw new Error("Cutoff timestamp requires an explicit UTC offset");
  }
  const cutoffDay = asOf === undefined ? undefined : localDay(asOf, timeZone);
  if (new Set(days).size !== days.length)
    throw new Error("Duplicate report day");
  const seen = new Set<string>();
  const ordered = [...revisions].sort(
    (a, b) =>
      Date.parse(a.changedAt) - Date.parse(b.changedAt) ||
      a.id - b.id ||
      a.revision - b.revision,
  );
  const lastRevision = new Map<number, number>();
  for (const item of ordered) {
    const key = `${item.id}:${item.revision}`;
    if (seen.has(key)) throw new Error(`Duplicate revision: ${key}`);
    seen.add(key);
    const previousNumber = lastRevision.get(item.id);
    if (
      !Number.isInteger(item.revision) ||
      item.revision < 1 ||
      (previousNumber !== undefined && item.revision !== previousNumber + 1)
    ) {
      throw new Error(`Non-contiguous or out-of-order revision: ${key}`);
    }
    lastRevision.set(item.id, item.revision);
    if (
      !Number.isFinite(Date.parse(item.changedAt)) ||
      !/(Z|[+-]\d\d:\d\d)$/.test(item.changedAt)
    ) {
      throw new Error("Revision timestamp requires an explicit UTC offset");
    }
    for (const value of [item.remaining, item.completed]) {
      if (value !== null && !Number.isFinite(value))
        throw new Error("Invalid effort value");
    }
  }
  const result: DailyProgress[] = [];
  const dated = ordered.map((revision) => ({
    revision,
    day: localDay(revision.changedAt, timeZone),
    instant: Date.parse(revision.changedAt),
  }));
  for (const day of [...days].sort()) {
    if (cutoffDay !== undefined && day > cutoffDay) continue;
    const states = new Map<number, Revision>();
    const rows = new Map<string | null, DailyProgress>();
    const row = (assigneeId: string | null) => {
      let value = rows.get(assigneeId);
      if (!value) {
        value = {
          day,
          assigneeId,
          remaining: null,
          missingRemaining: 0,
          added: 0,
          reduced: 0,
          completedDelta: 0,
          incompleteRemainingDelta: false,
          incompleteCompletedDelta: false,
        };
        rows.set(assigneeId, value);
      }
      return value;
    };
    for (const { revision, day: changedDay, instant } of dated) {
      if (changedDay > day) break;
      if (instant > cutoff) break;
      const previous = states.get(revision.id);
      // Membership/ownership transitions change the stock, not delivered work.
      if (
        changedDay === day &&
        previous?.inScope &&
        revision.inScope &&
        previous.assigneeId === revision.assigneeId
      ) {
        const current = row(revision.assigneeId);
        if (previous.remaining !== null && revision.remaining !== null) {
          const delta = revision.remaining - previous.remaining;
          current.added += Math.max(0, delta);
          current.reduced += Math.max(0, -delta);
        } else current.incompleteRemainingDelta = true;
        if (previous.completed !== null && revision.completed !== null) {
          current.completedDelta += revision.completed - previous.completed;
        } else current.incompleteCompletedDelta = true;
      }
      states.set(revision.id, revision);
    }
    for (const state of states.values()) {
      if (!state.inScope) continue;
      const current = row(state.assigneeId);
      if (state.remaining === null) current.incompleteRemainingDelta = true;
      if (state.completed === null) current.incompleteCompletedDelta = true;
      if (state.remaining === null) current.missingRemaining++;
      else current.remaining = (current.remaining ?? 0) + state.remaining;
    }
    result.push(...rows.values());
  }
  return result;
}
