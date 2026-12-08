import { expect, it } from "vitest";
import { combinedScale } from "../src/charts/scale";
import { buildBurndowns } from "../src/domain/burndown";
import {
  revisions,
  days,
  members,
  calendar,
  capacities,
  asOf,
} from "../src/data/demo";

const input = {
  revisions,
  days,
  members,
  calendar,
  capacities,
  asOf,
  timeZone: "Asia/Tokyo",
};
it("keeps full remaining capacity visible even with a zero-percent ideal and no workload", () => {
  const charts = buildBurndowns({
    ...input,
    revisions: [],
    idealCapacityPercent: 0,
  });
  const fullCapacity = Math.max(
    ...charts.flatMap((chart) =>
      chart.points.map((p) => p.remainingCapacity ?? 0),
    ),
  );
  expect(fullCapacity).toBeGreaterThan(0);
  for (const style of ["candle", "combined"] as const)
    expect(combinedScale(charts, style).max).toBeGreaterThanOrEqual(
      fullCapacity,
    );
});

it("fits remaining work and negative daily reductions on a single axis including zero", () => {
  const scale = combinedScale(buildBurndowns(input));
  expect(scale.min).toBeLessThanOrEqual(-4);
  expect(scale.max).toBeGreaterThanOrEqual(20);
  expect(scale.ticks).toContain(0);
});

it("does not clip large additions and reductions that cancel on the same day", () => {
  const base = {
    id: 1,
    revision: 1,
    changedAt: "2026-12-06T10:00:00+09:00",
    assigneeId: "aki",
    inScope: true,
    remaining: 10,
    completed: 0,
  };
  const charts = buildBurndowns({
    ...input,
    revisions: [
      base,
      {
        ...base,
        revision: 2,
        changedAt: "2026-12-09T10:00:00+09:00",
        remaining: 110,
      },
      {
        ...base,
        revision: 3,
        changedAt: "2026-12-09T11:00:00+09:00",
        remaining: 10,
      },
    ],
  });
  const scale = combinedScale(charts);
  expect(scale.min).toBeLessThanOrEqual(-100);
  expect(scale.max).toBeGreaterThanOrEqual(100);
  expect(scale.ticks).toContain(0);
});

it("retains negative recorded remaining values", () => {
  const charts = buildBurndowns({
    ...input,
    revisions: [
      {
        id: 1,
        revision: 1,
        changedAt: "2026-12-06T10:00:00+09:00",
        assigneeId: "aki",
        inScope: true,
        remaining: -8,
        completed: 0,
      },
    ],
  });
  expect(combinedScale(charts).min).toBeLessThanOrEqual(-8);
});

it("provides a finite nonzero range for empty or entirely unknown data", () => {
  const scale = combinedScale([]);
  expect(Number.isFinite(scale.min)).toBe(true);
  expect(Number.isFinite(scale.max)).toBe(true);
  expect(scale.max).toBeGreaterThan(scale.min);
  expect(scale.ticks).toContain(0);
});
