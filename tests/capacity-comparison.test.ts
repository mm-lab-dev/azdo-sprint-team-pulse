import { expect, it } from "vitest";
import { buildBurndowns, type BurndownInput } from "../src/domain/burndown";
import { capacityComparison } from "../src/domain/capacity-comparison";
import type { Revision } from "../src/domain/progress";

function chart(asOf: string, patch: Partial<BurndownInput> = {}) {
  return buildBurndowns({
    days: ["2026-12-07", "2026-12-20"],
    timeZone: "Asia/Tokyo",
    asOf,
    members: new Map([["a", "A"]]),
    capacities: new Map([["a", { activities: [6], daysOff: [] }]]),
    calendar: { workingWeekdays: [1, 2, 3, 4, 5], daysOff: [] },
    revisions: [
      {
        id: 1,
        revision: 1,
        changedAt: "2026-12-05T00:00:00Z",
        assigneeId: "a",
        inScope: true,
        remaining: 6,
        completed: 0,
      },
    ],
    ...patch,
  })[0]!;
}
it("scales the ideal line independently of full remaining capacity, including a zero target", () => {
  for (const target of [0, 50, 80, 100]) {
    const result = chart("2026-12-08T03:00:00Z", {
      idealCapacityPercent: target,
    });
    expect(result.points[0]).toMatchObject({
      remainingCapacity: 60,
      ideal: (60 * target) / 100,
    });
    expect(result.points[2]).toMatchObject({
      remainingCapacity: 48,
      ideal: (48 * target) / 100,
    });
    expect(capacityComparison(result)).toMatchObject({
      capacity: 54,
      remaining: 6,
    });
    expect(capacityComparison(result).percent).toBeCloseTo((6 / 54) * 100);
  }
  expect(chart("2026-12-08T03:00:00Z").points[0]!.ideal).toBe(48);
  for (const target of [-1, 101, 80.5, NaN])
    expect(() =>
      chart("2026-12-08T03:00:00Z", { idealCapacityPercent: target }),
    ).toThrow();
});
it("switches yesterday's snapshot at local midnight when there is no Completed Work increase", () => {
  const before = capacityComparison(chart("2026-12-08T14:59:59Z"));
  const after = capacityComparison(chart("2026-12-08T15:00:00Z"));
  expect(before).toMatchObject({
    referenceDay: "2026-12-07",
    capacity: 54,
    remaining: 6,
  });
  expect(after).toMatchObject({
    referenceDay: "2026-12-08",
    capacity: 48,
    remaining: 6,
  });
  expect(before.percent).toBeCloseTo((6 / 54) * 100);
  expect(after.percent).toBe(12.5);
  expect(
    capacityComparison(
      chart("2026-12-08T15:00:00Z", { timeZone: "America/New_York" }),
    ).referenceDay,
  ).toBe("2026-12-07");
});
const revision = (
  revision: number,
  changedAt: string,
  remaining: number,
  completed: number | null,
  patch: Partial<Revision> = {},
): Revision => ({
  id: 1,
  revision,
  changedAt,
  remaining,
  completed,
  assigneeId: "a",
  inScope: true,
  ...patch,
});
const baseline = revision(1, "2026-12-06T00:00:00Z", 12, 0);
it("uses yesterday's balance and capacity until the member records a positive Completed Work update", () => {
  const revisions = [
    baseline,
    revision(2, "2026-12-08T01:00:00Z", 10, 0),
    revision(3, "2026-12-08T02:00:00Z", 9, 2),
  ];
  const before = capacityComparison(
    chart("2026-12-08T01:30:00Z", { revisions }),
  );
  expect(before).toMatchObject({
    basis: "previous",
    remaining: 12,
    capacity: 54,
    referenceDay: "2026-12-07",
  });
  const after = capacityComparison(
    chart("2026-12-08T03:00:00Z", { revisions }),
  );
  expect(after).toMatchObject({
    basis: "today",
    remaining: 9,
    capacity: 48,
    referenceDay: "2026-12-08",
    percent: 18.75,
  });
});
it("stays on today after a correction nets Completed Work back to zero, then resets the next local day", () => {
  const revisions = [
    baseline,
    revision(2, "2026-12-08T01:00:00Z", 9, 2),
    revision(3, "2026-12-08T02:00:00Z", 10, 0),
  ];
  const sameDay = chart("2026-12-08T03:00:00Z", { revisions });
  expect(sameDay.points[2]!.progress!.completedDelta).toBe(0);
  expect(capacityComparison(sameDay)).toMatchObject({
    basis: "today",
    remaining: 10,
    capacity: 48,
  });
  expect(
    capacityComparison(chart("2026-12-08T15:00:00Z", { revisions })),
  ).toMatchObject({ basis: "previous", remaining: 10, capacity: 48 });
});
it("does not switch for corrections, scope changes, transfers or initial Completed values", () => {
  for (const revisions of [
    [
      revision(1, baseline.changedAt, 12, 4),
      revision(2, "2026-12-08T01:00:00Z", 10, 2),
    ],
    [baseline, revision(2, "2026-12-08T01:00:00Z", 10, 2, { assigneeId: "b" })],
    [baseline, revision(2, "2026-12-08T01:00:00Z", 10, 2, { inScope: false })],
    [baseline, revision(1, "2026-12-08T01:00:00Z", 10, 4, { id: 2 })],
  ]) {
    expect(
      capacityComparison(chart("2026-12-08T03:00:00Z", { revisions })),
    ).toMatchObject({ basis: "previous", remaining: 12, capacity: 54 });
  }
});
it("switches independently per member and uses the report time zone and cutoff", () => {
  const revisions = [
    baseline,
    revision(1, baseline.changedAt, 15, 0, { id: 2, assigneeId: "b" }),
    revision(2, "2026-12-08T15:00:00Z", 9, 2),
  ];
  const a = chart("2026-12-08T16:00:00Z", { revisions });
  const b = chart("2026-12-08T16:00:00Z", {
    revisions,
    members: new Map([["b", "B"]]),
  });
  expect(capacityComparison(a)).toMatchObject({
    basis: "today",
    referenceDay: "2026-12-09",
  });
  expect(capacityComparison(b)).toMatchObject({
    basis: "previous",
    remaining: 15,
    referenceDay: "2026-12-08",
  });
  expect(
    capacityComparison(chart("2026-12-08T14:59:59Z", { revisions })).basis,
  ).toBe("previous");
});
it("shows unavailable instead of guessing a basis from incomplete Completed Work history", () => {
  expect(
    capacityComparison(
      chart("2026-12-08T03:00:00Z", {
        revisions: [
          revision(1, baseline.changedAt, 12, null),
          revision(2, "2026-12-08T01:00:00Z", 10, 2),
        ],
      }),
    ),
  ).toMatchObject({ basis: "unavailable", percent: null, remaining: null });
});
it("uses full capacity on the first day and keeps the reference flat over weekends", () => {
  expect(capacityComparison(chart("2026-12-07T03:00:00Z"))).toMatchObject({
    referenceDay: "2026-12-06",
    capacity: 60,
    percent: 10,
  });
  expect(capacityComparison(chart("2026-12-12T03:00:00Z")).percent).toBe(20);
  expect(capacityComparison(chart("2026-12-13T03:00:00Z")).percent).toBe(20);
});
it("does not invent ratios before the Sprint, after ideal reaches zero or for missing data", () => {
  expect(capacityComparison(chart("2026-12-06T03:00:00Z")).percent).toBeNull();
  const ended = chart("2026-12-21T03:00:00Z");
  expect(capacityComparison(ended)).toMatchObject({
    referenceDay: "2026-12-20",
    capacity: 0,
    percent: null,
  });
  expect(
    capacityComparison({
      ...ended,
      points: ended.points.map((p) => ({ ...p, remaining: 0 })),
    }).percent,
  ).toBeNull();
  expect(
    capacityComparison(
      chart("2026-12-08T03:00:00Z", { unavailableDays: ["2026-12-08"] }),
    ).percent,
  ).toBeNull();
  expect(
    capacityComparison({
      ...ended,
      idealUnavailable: "キャパシティに未設定あり",
    }).percent,
  ).toBeNull();
});
