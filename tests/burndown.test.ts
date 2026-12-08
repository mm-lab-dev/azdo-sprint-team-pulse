import { describe, expect, it } from "vitest";
import {
  buildBurndowns,
  isScopeMarker,
  type BurndownInput,
} from "../src/domain/burndown";
import { revisions, members, calendar, capacities } from "../src/data/demo";
import type { Revision } from "../src/domain/progress";

// Keep the original five-day hand-calculated cases independent of demo length.
const input: BurndownInput = {
  // Preserve the original full-capacity hand calculations; defaults/80% are tested separately.
  idealCapacityPercent: 100,
  revisions,
  days: ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"],
  members,
  calendar,
  capacities,
  asOf: "2026-12-09T18:00:00+09:00",
  timeZone: "Asia/Tokyo",
};
const member = (id: string, patch: Partial<BurndownInput> = {}) =>
  buildBurndowns({ ...input, ...patch }).find(
    (chart) => chart.memberId === id,
  )!;
const base: Revision = {
  id: 1,
  revision: 1,
  changedAt: "2026-12-06T10:00:00+09:00",
  assigneeId: "aki",
  inScope: true,
  remaining: 10,
  completed: 0,
};

describe("member burndowns", () => {
  it("uses the pre-Sprint baseline and daily remaining stock, not daily deltas", () => {
    const aki = member("aki");
    expect(aki.points.map((point) => point.remaining)).toEqual([
      16,
      13,
      10,
      7,
      null,
      null,
    ]);
    const ideal = aki.points.map((point) => point.ideal);
    for (const [i, expected] of [30, 24, 18, 12, 6, 0].entries())
      expect(ideal[i]).toBeCloseTo(expected);
  });
  it("keeps the ideal flat on leave, even if work records change on that day", () => {
    const mina = member("mina");
    expect(mina.points.map((point) => point.ideal)).toEqual([
      20, 15, 15, 10, 5, 0,
    ]);
    expect(mina.points[2]).toMatchObject({ capacity: 0, remaining: 16 });
  });
  it("includes omitted weekend dates so the ideal does not slope across days off", () => {
    const chart = member("aki", {
      days: ["2026-12-11", "2026-12-14"],
      revisions: [{ ...base, changedAt: "2026-12-10T10:00:00+09:00" }],
      asOf: "2026-12-14T18:00:00+09:00",
    });
    expect(chart.points.map((point) => point.day)).toEqual([
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
    ]);
    expect(chart.points.map((point) => point.ideal)).toEqual([12, 6, 6, 6, 0]);
  });
  it("does not revise the original ideal upward when work increases", () => {
    const yui = member("yui");
    expect(yui.points[3]).toMatchObject({ remaining: 12, ideal: 12 });
    expect(yui.points[3]!.changes).toContainEqual({
      id: 105,
      kind: "transfer-in",
      delta: 4,
    });
  });
  it("marks transfer-out separately from actual work reduction", () => {
    const ren = member("ren");
    expect(ren.points.map((point) => point.remaining)).toEqual([
      0,
      0,
      4,
      0,
      null,
      null,
    ]);
    expect(ren.points[3]!.changes).toContainEqual({
      id: 105,
      kind: "transfer-out",
      delta: -4,
    });
    expect(ren.points[3]!.progress?.reduced ?? 0).toBe(0);
  });
  it("adds new work as a scope event and does not count initial values as delivered work", () => {
    expect(member("ren").points[2]!.changes).toContainEqual({
      id: 105,
      kind: "created",
      delta: 4,
    });
  });
  it("distinguishes unknown initial estimates from an empty workload", () => {
    const sora = member("sora");
    expect(sora.points.map((point) => point.remaining)).toEqual([
      null,
      null,
      6,
      4,
      null,
      null,
    ]);
    expect(sora.points.map((point) => point.ideal)).toEqual([
      25, 20, 15, 10, 5, 0,
    ]);
    expect(sora.idealUnavailable).toBeNull();
    expect(member("ren").points[0]!.remaining).toBe(0);
  });
  it("shows zero planned capacity as zero and leaves unconfigured capacity unknown", () => {
    expect(member("ren").points.every((point) => point.ideal === 0)).toBe(true);
    const missingCapacity = member("aki", { capacities: new Map() });
    expect(missingCapacity.idealUnavailable).toBe("キャパシティに未設定あり");
    expect(missingCapacity.points.every((point) => point.ideal === null)).toBe(
      true,
    );
  });
  it("marks unavailable dates as gaps without changing the original ideal", () => {
    const aki = member("aki", { unavailableDays: ["2026-12-08"] });
    expect(aki.points[2]).toMatchObject({ remaining: null, status: "missing" });
    expect(aki.points[2]!.ideal).toBe(18);
    expect(aki.points[3]!.remaining).toBe(7);
    expect(
      member("aki", { unavailableDays: ["2026-12-06"] }).points[0]!.remaining,
    ).toBeNull();
  });
  it("does not draw future actuals or events", () => {
    const aki = member("aki", { asOf: "2026-12-07T16:00:00+09:00" });
    expect(aki.points[1]!.remaining).toBe(16);
    expect(aki.points[1]!.changes).toEqual([]);
    expect(aki.points[2]).toMatchObject({
      remaining: null,
      status: "future",
      changes: [],
    });
  });
  it("does not draw a known baseline before a future Sprint has started", () => {
    expect(
      member("aki", { asOf: "2026-12-06T18:00:00+09:00" }).points[0],
    ).toMatchObject({ remaining: null, ideal: 30, status: "future" });
  });
  it("reconciles each known stock movement with its revision events", () => {
    for (const chart of buildBurndowns(input)) {
      for (let i = 1; i < chart.points.length; i++) {
        const previous = chart.points[i - 1]!,
          next = chart.points[i]!;
        if (previous.remaining === null || next.remaining === null) continue;
        expect(next.remaining - previous.remaining).toBeCloseTo(
          next.changes.reduce((sum, change) => sum + (change.delta ?? 0), 0),
        );
      }
    }
  });
  it("accounts for entering and leaving the Sprint scope, including simultaneous estimate changes", () => {
    const chart = member("aki", {
      revisions: [
        base,
        {
          ...base,
          revision: 2,
          changedAt: "2026-12-07T10:00:00+09:00",
          inScope: false,
          remaining: 3,
        },
        {
          ...base,
          revision: 3,
          changedAt: "2026-12-08T10:00:00+09:00",
          remaining: 7,
        },
      ],
    });
    expect(chart.points[1]!.changes).toEqual([
      { id: 1, kind: "scope-out", delta: -10 },
    ]);
    expect(chart.points[2]!.changes).toEqual([
      { id: 1, kind: "scope-in", delta: 7 },
    ]);
    expect(chart.points.map((point) => point.remaining)).toEqual([
      10,
      0,
      7,
      7,
      null,
      null,
    ]);
  });
  it("keeps null estimates unknown and does not plot a known subtotal as the whole workload", () => {
    const aki = member("aki", {
      revisions: [base, { ...base, id: 2, remaining: null }],
    });
    expect(aki.points[0]!.remaining).toBeNull();
    expect(aki.points[1]!.remaining).toBeNull();
  });
  it("uses configured local dates for scope events", () => {
    const task = { ...base, changedAt: "2026-12-07T15:00:00Z" };
    expect(
      member("aki", { revisions: [task] }).points[2]!.changes,
    ).toContainEqual({ id: 1, kind: "created", delta: 10 });
  });
  it("rejects missing pre-period history instead of manufacturing an empty baseline", () => {
    expect(() =>
      member("aki", {
        revisions: [
          { ...base, revision: 3, changedAt: "2026-12-07T10:00:00Z" },
        ],
      }),
    ).toThrow("Missing pre-period baseline");
  });
  it("supports no days and flags only scope changes, unknown changes and increases as special markers", () => {
    expect(buildBurndowns({ ...input, days: [] })).toEqual([]);
    expect(isScopeMarker({ id: 1, kind: "remaining-change", delta: -2 })).toBe(
      false,
    );
    expect(isScopeMarker({ id: 1, kind: "remaining-change", delta: 2 })).toBe(
      true,
    );
    expect(isScopeMarker({ id: 1, kind: "transfer-out", delta: -2 })).toBe(
      true,
    );
  });
});
