import { expect, it } from "vitest";
import { dailyCandle } from "../src/domain/candle";
import { dailyMovement } from "../src/domain/movement";
import { buildBurndowns } from "../src/domain/burndown";
import { combinedScale } from "../src/charts/scale";
import {
  revisions,
  days,
  members,
  calendar,
  capacities,
} from "../src/data/demo";
import type { Revision } from "../src/domain/progress";

const asOf = "2026-12-09T18:00:00+09:00";
const input = {
  revisions,
  days,
  members,
  calendar,
  capacities,
  asOf,
  timeZone: "Asia/Tokyo",
};
const base: Revision = {
  id: 1,
  revision: 1,
  changedAt: "2026-12-06T10:00:00+09:00",
  assigneeId: "aki",
  inScope: true,
  remaining: 10,
  completed: 0,
};
const point = (records: Revision[], cutoff = asOf) =>
  buildBurndowns({ ...input, revisions: records, asOf: cutoff })[0]!.points[3]!;
const series = (values: number[]): Revision[] => [
  base,
  ...values.map((remaining, index) => ({
    ...base,
    revision: index + 2,
    changedAt: `2026-12-09T${10 + index}:00:00+09:00`,
    remaining,
  })),
];

it("represents 10 +6 -4 =12 as open10/high16/low10/close12", () => {
  expect(dailyCandle(point(series([16, 12])))).toEqual({
    open: 10,
    high: 16,
    low: 10,
    close: 12,
    direction: "increase",
  });
});
it("captures a lower wick and a decreasing body", () => {
  expect(dailyCandle(point(series([3, 8])))).toEqual({
    open: 10,
    high: 10,
    low: 3,
    close: 8,
    direction: "decrease",
  });
});
it("keeps a wick when open and close are equal", () => {
  expect(dailyCandle(point(series([16, 10])))).toEqual({
    open: 10,
    high: 16,
    low: 10,
    close: 10,
    direction: "flat",
  });
});
it("keeps movement totals separate when identical candles hide repeated intraday changes", () => {
  const simple = point(series([16, 12]));
  const churn = point(series([16, 10, 16, 12]));
  expect(dailyCandle(simple)).toEqual(dailyCandle(churn));
  expect(dailyMovement(simple).total).toEqual({ added: 6, reduced: 4, net: 2 });
  expect(dailyMovement(churn).total).toEqual({
    added: 12,
    reduced: 10,
    net: 2,
  });
});
it("uses aggregate member balances rather than adding individual Task highs", () => {
  const result = point([
    { ...base, remaining: 8 },
    { ...base, id: 2, remaining: 2 },
    {
      ...base,
      revision: 2,
      changedAt: "2026-12-09T10:00:00+09:00",
      remaining: 0,
    },
    {
      ...base,
      id: 2,
      revision: 2,
      changedAt: "2026-12-09T11:00:00+09:00",
      remaining: 10,
    },
  ]);
  expect(dailyCandle(result)).toMatchObject({
    open: 10,
    high: 10,
    low: 2,
    close: 10,
  });
});
it("includes transferred work in remaining balances without calling it work completion", () => {
  const ren = buildBurndowns(input).find((chart) => chart.memberId === "ren")!
    .points[3]!;
  expect(dailyCandle(ren)).toMatchObject({
    open: 4,
    high: 4,
    low: 0,
    close: 0,
  });
  expect(dailyMovement(ren).updates.reduced).toBe(0);
  expect(dailyMovement(ren).scope.reduced).toBe(4);
});
it("does not invent candles for future days, missing days or an unknown opening", () => {
  const sora = buildBurndowns(input).find(
    (chart) => chart.memberId === "sora",
  )!;
  expect(dailyCandle(sora.points[0]!)).toBeNull();
  expect(dailyCandle(sora.points[1]!)).toBeNull();
  expect(dailyCandle(sora.points[2]!)).toBeNull();
  expect(dailyCandle(sora.points[4]!)).toBeNull();
});
it("does not invent a daily range when estimates are temporarily missing", () => {
  const result = point([
    base,
    {
      ...base,
      revision: 2,
      changedAt: "2026-12-09T10:00:00+09:00",
      remaining: null,
    },
    {
      ...base,
      revision: 3,
      changedAt: "2026-12-09T11:00:00+09:00",
      remaining: 12,
    },
  ]);
  expect(result.remaining).toBe(12);
  expect(dailyCandle(result)).toBeNull();
});
it("excludes revisions after the current-day cutoff", () => {
  expect(
    dailyCandle(point(series([16, 12]), "2026-12-09T10:30:00+09:00")),
  ).toMatchObject({ open: 10, high: 16, low: 10, close: 16 });
});
it("includes transient intraday peaks in the candle scale without a negative movement band", () => {
  const charts = buildBurndowns({ ...input, revisions: series([110, 10]) });
  const scale = combinedScale(charts, "candle");
  expect(scale.max).toBeGreaterThanOrEqual(110);
  expect(scale.min).toBe(0);
});
it("rejects inconsistent closing balances instead of drawing a false candle", () => {
  const result = point(series([16, 12]));
  expect(() => dailyCandle({ ...result, remaining: 100 })).toThrow(
    "does not reconcile",
  );
});
