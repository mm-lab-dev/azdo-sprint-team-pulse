import { expect, it } from "vitest";
import { buildBurndowns, type BurndownInput } from "../src/domain/burndown";
import { dailyAssessments } from "../src/domain/daily-assessment";
import type { Revision } from "../src/domain/progress";

const baseline: Revision = {
  id: 1,
  revision: 1,
  changedAt: "2026-12-06T00:00:00Z",
  assigneeId: "a",
  inScope: true,
  remaining: 30,
  completed: 0,
};
function result(patch: Partial<BurndownInput> = {}) {
  return dailyAssessments(
    buildBurndowns({
      days: ["2026-12-07", "2026-12-13"],
      asOf: "2026-12-10T03:00:00Z",
      timeZone: "Asia/Tokyo",
      members: new Map([["a", "A"]]),
      capacities: new Map([["a", { activities: [6], daysOff: [] }]]),
      calendar: { workingWeekdays: [1, 2, 3, 4, 5], daysOff: [] },
      revisions: [
        baseline,
        {
          ...baseline,
          revision: 2,
          changedAt: "2026-12-07T01:00:00Z",
          remaining: 18,
        },
        {
          ...baseline,
          revision: 3,
          changedAt: "2026-12-08T01:00:00Z",
          remaining: 16,
        },
        {
          ...baseline,
          revision: 4,
          changedAt: "2026-12-09T01:00:00Z",
          remaining: 18,
        },
        {
          ...baseline,
          revision: 5,
          changedAt: "2026-12-10T01:00:00Z",
          remaining: 12,
        },
      ],
      ...patch,
    })[0]!,
  );
}
it("judges each day against 100% without carrying yesterday's surplus into a shortfall", () => {
  const values = result();
  expect(values[0]).toMatchObject({
    status: "met",
    reduction: 12,
    capacity: 6,
    percent: 200,
    difference: 6,
  });
  expect(values[1]).toMatchObject({
    status: "short",
    reduction: 2,
    difference: -4,
  });
  expect(values[2]).toMatchObject({
    status: "short",
    reduction: -2,
    difference: -8,
  });
  expect(values[3]).toMatchObject({
    status: "partial",
    reduction: 6,
    percent: 100,
    difference: 0,
  });
  expect(values[1]!.percent).toBeCloseTo(100 / 3);
  expect(values[2]!.percent).toBeCloseTo(-100 / 3);
  expect(values[4]).toMatchObject({ status: "future", percent: null });
});
it("does not use the upper ideal-line percentage as the daily target", () => {
  const revisions = [
    baseline,
    {
      ...baseline,
      revision: 2,
      changedAt: "2026-12-07T01:00:00Z",
      remaining: 25.2,
    },
  ];
  for (const idealCapacityPercent of [0, 50, 80, 100]) {
    const first = result({ revisions, idealCapacityPercent })[0]!;
    expect(first.status).toBe("short");
    expect(first.percent).toBeCloseTo(80);
  }
});
it("excludes creation and scope/assignee movements while retaining real work updates", () => {
  const revisions = [
    baseline,
    {
      ...baseline,
      revision: 2,
      changedAt: "2026-12-07T01:00:00Z",
      remaining: 24,
    },
    {
      ...baseline,
      revision: 3,
      changedAt: "2026-12-07T02:00:00Z",
      remaining: 24,
      assigneeId: "b",
    },
    {
      ...baseline,
      revision: 1,
      id: 2,
      changedAt: "2026-12-07T03:00:00Z",
      remaining: 50,
    },
    {
      ...baseline,
      revision: 2,
      id: 2,
      changedAt: "2026-12-07T04:00:00Z",
      remaining: 50,
      inScope: false,
    },
  ];
  expect(result({ revisions })[0]).toMatchObject({
    reduction: 6,
    percent: 100,
    status: "met",
  });
});
it("does not sum gross reductions when remaining work was also increased", () => {
  const revisions = [
    baseline,
    {
      ...baseline,
      revision: 2,
      changedAt: "2026-12-07T01:00:00Z",
      remaining: 35,
    },
    {
      ...baseline,
      revision: 3,
      changedAt: "2026-12-07T02:00:00Z",
      remaining: 29,
    },
  ];
  expect(result({ revisions })[0]).toMatchObject({
    reduction: 1,
    difference: -5,
    status: "short",
  });
});
it("distinguishes leave, zero capacity, unknown history and unreported future days", () => {
  expect(result({ asOf: "2026-12-14T00:00:00Z" })[5]).toMatchObject({
    status: "off",
    capacity: 0,
    percent: null,
  });
  expect(
    result({
      capacities: new Map([
        [
          "a",
          {
            activities: [6],
            daysOff: [{ start: "2026-12-08", end: "2026-12-08" }],
          },
        ],
      ]),
    })[1]!.status,
  ).toBe("off");
  expect(
    result({
      capacities: new Map([["a", { activities: [0], daysOff: [] }]]),
    })[0],
  ).toMatchObject({ status: "off", percent: null });
  expect(result({ capacities: new Map() })[0]).toMatchObject({
    status: "unknown",
    percent: null,
  });
  expect(result({ unavailableDays: ["2026-12-08"] })[1]).toMatchObject({
    status: "unknown",
    percent: null,
  });
  expect(result()[5]).toMatchObject({ status: "future", percent: null });
});
it("does not invent a reduction across missing effort values and honors local midnight", () => {
  const revisions = [
    baseline,
    {
      ...baseline,
      revision: 2,
      changedAt: "2026-12-07T01:00:00Z",
      remaining: null,
    },
    {
      ...baseline,
      revision: 3,
      changedAt: "2026-12-07T02:00:00Z",
      remaining: 10,
    },
  ];
  expect(result({ revisions })[0]).toMatchObject({
    status: "unknown",
    percent: null,
  });
  expect(result({ asOf: "2026-12-10T15:00:00Z" })[3]!.status).toBe("met");
  expect(
    result({ asOf: "2026-12-10T15:00:00Z", timeZone: "America/New_York" })[3]!
      .status,
  ).toBe("partial");
});
