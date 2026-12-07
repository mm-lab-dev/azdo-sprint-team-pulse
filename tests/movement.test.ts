import { describe, expect, it } from "vitest";
import { buildBurndowns } from "../src/domain/burndown";
import {
  dailyMovement,
  movementPair,
  signedNumber,
} from "../src/domain/movement";
import {
  revisions,
  days,
  members,
  calendar,
  capacities,
} from "../src/data/demo";
import type { Revision } from "../src/domain/progress";

const input = {
  revisions,
  days,
  members,
  calendar,
  capacities,
  asOf: "2026-12-09T18:00:00+09:00",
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
const point = (records: Revision[], memberId = "aki") =>
  buildBurndowns({ ...input, revisions: records })
    .find((chart) => chart.memberId === memberId)!
    .points.find((point) => point.day === "2026-12-09")!;

describe("daily additions and reductions", () => {
  it("keeps +6 and -4 visible even though the final change is only +2", () => {
    const result = point([
      base,
      {
        ...base,
        revision: 2,
        changedAt: "2026-12-09T10:00:00+09:00",
        remaining: 16,
      },
      {
        ...base,
        revision: 3,
        changedAt: "2026-12-09T11:00:00+09:00",
        remaining: 12,
      },
    ]);
    expect(result).toMatchObject({ openingRemaining: 10, remaining: 12 });
    expect(dailyMovement(result)).toEqual({
      updates: { added: 6, reduced: 4, net: 2 },
      scope: { added: 0, reduced: 0, net: 0 },
      total: { added: 6, reduced: 4, net: 2 },
    });
  });
  it("does not discard activity when additions and reductions fully cancel", () => {
    const result = point([
      base,
      {
        ...base,
        revision: 2,
        changedAt: "2026-12-09T10:00:00+09:00",
        remaining: 16,
      },
      {
        ...base,
        revision: 3,
        changedAt: "2026-12-09T11:00:00+09:00",
        remaining: 10,
      },
    ]);
    expect(dailyMovement(result).total).toEqual({
      added: 6,
      reduced: 6,
      net: 0,
    });
  });
  it("keeps scope additions separate and counts each event exactly once", () => {
    const result = point([
      base,
      {
        ...base,
        revision: 2,
        changedAt: "2026-12-09T10:00:00+09:00",
        remaining: 8,
      },
      { ...base, id: 2, changedAt: "2026-12-09T11:00:00+09:00", remaining: 4 },
    ]);
    expect(dailyMovement(result)).toEqual({
      updates: { added: 0, reduced: 2, net: -2 },
      scope: { added: 4, reduced: 0, net: 4 },
      total: { added: 4, reduced: 2, net: 2 },
    });
    expect(result.remaining).toBe(12);
  });
  it("labels transferred-out work as scope reduction, not work updates", () => {
    const result = point([
      base,
      {
        ...base,
        revision: 2,
        changedAt: "2026-12-09T10:00:00+09:00",
        assigneeId: "yui",
        remaining: 7,
      },
    ]);
    expect(dailyMovement(result).updates.reduced).toBe(0);
    expect(dailyMovement(result).scope.reduced).toBe(10);
    const received = point(
      [
        base,
        {
          ...base,
          revision: 2,
          changedAt: "2026-12-09T10:00:00+09:00",
          assigneeId: "yui",
          remaining: 7,
        },
      ],
      "yui",
    );
    expect(dailyMovement(received).scope.added).toBe(7);
  });
  it("does not manufacture a zero for unknown or future movements", () => {
    const charts = buildBurndowns(input);
    const sora = charts.find((chart) => chart.memberId === "sora")!;
    expect(dailyMovement(sora.points[0]!).total.net).toBeNull();
    expect(dailyMovement(sora.points[1]!).total.added).toBeNull();
    expect(dailyMovement(sora.points[2]!).total.added).toBeNull();
    expect(dailyMovement(sora.points[4]!).total.reduced).toBeNull();
  });
  it("keeps known zero movement distinct from an unavailable day", () => {
    expect(dailyMovement(point([base])).total).toEqual({
      added: 0,
      reduced: 0,
      net: 0,
    });
    const chart = buildBurndowns({
      ...input,
      unavailableDays: ["2026-12-09"],
    })[0]!;
    expect(dailyMovement(chart.points[3]!).total.net).toBeNull();
  });
  it("does not sum an incomplete known subtotal into an apparently complete total", () => {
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
        remaining: 8,
      },
      { ...base, id: 2, changedAt: "2026-12-09T12:00:00+09:00", remaining: 4 },
    ]);
    expect(dailyMovement(result).updates.net).toBeNull();
    expect(dailyMovement(result).scope.added).toBe(4);
    expect(dailyMovement(result).total.net).toBeNull();
  });
  it("reconciles all complete daily movements with stock balances", () => {
    for (const chart of buildBurndowns(input)) {
      for (const point of chart.points) {
        const movement = dailyMovement(point).total;
        if (
          point.openingRemaining !== null &&
          point.remaining !== null &&
          movement.net !== null
        ) {
          expect(
            point.openingRemaining + movement.added! - movement.reduced!,
          ).toBeCloseTo(point.remaining);
        }
      }
    }
  });
  it("keeps the demo's +4 and -2 separate without changing final values", () => {
    const mina = buildBurndowns(input).find(
      (chart) => chart.memberId === "mina",
    )!.points[3]!;
    expect(dailyMovement(mina).total).toEqual({ added: 4, reduced: 2, net: 2 });
    expect(mina).toMatchObject({ openingRemaining: 16, remaining: 18 });
  });
  it("formats explicit signs and missing values", () => {
    expect(movementPair({ added: 6, reduced: 4, net: 2 })).toBe(
      "＋6.0 ／ −4.0",
    );
    expect(movementPair({ added: null, reduced: null, net: null })).toBe(
      "— ／ —",
    );
    expect(signedNumber(2)).toBe("+2.0");
    expect(signedNumber(-2)).toBe("-2.0");
    expect(signedNumber(0)).toBe("0.0");
  });
});
