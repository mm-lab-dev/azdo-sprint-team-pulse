export interface DaysOff {
  start: string;
  end: string;
}
export interface TeamCalendar {
  /** ISO weekdays: Monday=1, Sunday=7. */
  workingWeekdays: readonly number[];
  daysOff: readonly DaysOff[];
}
export interface MemberCapacity {
  activities: readonly number[];
  daysOff: readonly DaysOff[];
}

/** A configured positive daily capacity defines the Sprint's display roster. */
export function hasPlannedCapacity(member?: MemberCapacity): boolean {
  return Boolean(member?.activities.some((value) => value > 0));
}

export function validateDay(day: string): void {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(Date.parse(`${day}T00:00:00Z`)) ||
    new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day
  ) {
    throw new Error(`Invalid report day: ${day}`);
  }
}

function isOff(day: string, ranges: readonly DaysOff[]): boolean {
  return ranges.some((range) => {
    validateDay(range.start);
    validateDay(range.end);
    if (range.start > range.end) throw new Error("Invalid days-off range");
    return range.start <= day && day <= range.end;
  });
}

/** Calendar/member leave, independent of numeric capacity or missing activities. */
export function dayOffFor(
  day: string,
  calendar: TeamCalendar,
  member?: MemberCapacity,
): boolean {
  validateDay(day);
  if (
    calendar.workingWeekdays.some(
      (value) => !Number.isInteger(value) || value < 1 || value > 7,
    )
  ) {
    throw new Error("Invalid working weekday");
  }
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
  return (
    !calendar.workingWeekdays.includes(weekday) ||
    isOff(day, calendar.daysOff) ||
    (member !== undefined && isOff(day, member.daysOff))
  );
}

/** A missing profile is unknown, not a zero-capacity member. */
export function capacityFor(
  day: string,
  calendar: TeamCalendar,
  member?: MemberCapacity,
): number | null {
  if (dayOffFor(day, calendar, member)) return 0;
  if (!member) return null;
  if (!member.activities.length) return null;
  if (member.activities.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error("Invalid daily capacity");
  }
  return member.activities.reduce((sum, value) => sum + value, 0);
}

/** Remaining-work reductions produce a positive capacity ratio. */
export function reductionRatio(
  netRemainingChange: number | null,
  capacity: number | null,
): number | null {
  if (netRemainingChange === null || capacity === null) return null;
  if (!Number.isFinite(netRemainingChange) || !Number.isFinite(capacity))
    throw new Error("Invalid ratio input");
  if (capacity < 0) throw new Error("Invalid ratio capacity");
  if (capacity === 0) return null;
  return (-netRemainingChange / capacity) * 100;
}
