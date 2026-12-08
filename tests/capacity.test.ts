import { describe, expect, it } from "vitest";
import {
  capacityFor,
  dayOffFor,
  reductionRatio,
  type TeamCalendar,
  type MemberCapacity,
} from "../src/domain/capacity";
import { dailyCell, formatNumber } from "../src/domain/report";
import { summarize } from "../src/domain/progress";
import {
  asOf,
  capacities,
  calendar as demoCalendar,
  days,
  revisions,
} from "../src/data/demo";

const calendar: TeamCalendar = {
  workingWeekdays: [1, 2, 3, 4, 5],
  daysOff: [],
};
const member: MemberCapacity = { activities: [4, 2], daysOff: [] };

describe("capacity", () => {
  it("marks calendar/member leave separately from zero or missing capacity", () => {
    expect(dayOffFor("2026-12-12", calendar, member)).toBe(true);
    expect(
      dayOffFor("2026-12-12", { ...calendar, workingWeekdays: [6] }, member),
    ).toBe(false);
    expect(
      dayOffFor("2026-12-07", calendar, { ...member, activities: [0] }),
    ).toBe(false);
    expect(dayOffFor("2026-12-07", calendar)).toBe(false);
    expect(
      dayOffFor(
        "2026-12-07",
        { ...calendar, daysOff: [{ start: "2026-12-07", end: "2026-12-07" }] },
        member,
      ),
    ).toBe(true);
    expect(
      dayOffFor("2026-12-08", calendar, {
        ...member,
        daysOff: [{ start: "2026-12-07", end: "2026-12-08" }],
      }),
    ).toBe(true);
    expect(
      dayOffFor("2026-12-09", calendar, {
        ...member,
        daysOff: [{ start: "2026-12-07", end: "2026-12-08" }],
      }),
    ).toBe(false);
  });
  it("sums activities without rounding the source values", () => {
    expect(capacityFor("2026-12-07", calendar, member)).toBe(6);
    expect(
      capacityFor("2026-12-07", calendar, {
        ...member,
        activities: [0.24, 0.24],
      }),
    ).toBe(0.48);
  });
  it("uses the team's actual working weekdays including custom weekends", () => {
    expect(capacityFor("2026-12-06", calendar, member)).toBe(0);
    expect(
      capacityFor("2026-12-06", { ...calendar, workingWeekdays: [7] }, member),
    ).toBe(6);
  });
  it("applies inclusive member leave and team days off", () => {
    const absent = {
      ...member,
      daysOff: [{ start: "2026-12-07", end: "2026-12-08" }],
    };
    expect(capacityFor("2026-12-07", calendar, absent)).toBe(0);
    expect(capacityFor("2026-12-08", calendar, absent)).toBe(0);
    expect(capacityFor("2026-12-09", calendar, absent)).toBe(6);
    expect(
      capacityFor(
        "2026-12-07",
        { ...calendar, daysOff: absent.daysOff },
        member,
      ),
    ).toBe(0);
  });
  it("distinguishes zero capacity from absent configuration", () => {
    expect(
      capacityFor("2026-12-07", calendar, { ...member, activities: [0] }),
    ).toBe(0);
    expect(capacityFor("2026-12-07", calendar)).toBeNull();
    expect(
      capacityFor("2026-12-07", calendar, { ...member, activities: [] }),
    ).toBeNull();
  });
  it("rejects invalid values and invalid leave ranges", () => {
    for (const value of [-1, NaN, Infinity]) {
      expect(() =>
        capacityFor("2026-12-07", calendar, { ...member, activities: [value] }),
      ).toThrow();
    }
    expect(() =>
      capacityFor("2026-12-07", calendar, {
        ...member,
        daysOff: [{ start: "2026-12-08", end: "2026-12-07" }],
      }),
    ).toThrow();
  });
});

describe("original report semantics", () => {
  it("matches the example's sign and rounding: +13 remaining / 6 Cap = -216.7%", () => {
    expect(formatNumber(reductionRatio(13, 6), true)).toBe("-216.7%");
    expect(formatNumber(reductionRatio(-3, 6), true)).toBe("50.0%");
  });
  it("renders zero as 0.0% instead of a bare percent sign", () => {
    expect(formatNumber(reductionRatio(0, 6), true)).toBe("0.0%");
    expect(formatNumber(reductionRatio(0, 0), true)).toBe("—");
    expect(formatNumber(reductionRatio(3, null), true)).toBe("—");
    expect(formatNumber(-0.00001)).toBe("0.0");
  });
  it("keeps over-100% values and negative corrections", () => {
    expect(reductionRatio(-12, 6)).toBe(200);
    expect(() => reductionRatio(1, Infinity)).toThrow();
  });
  it("leaves future actuals blank while retaining planned Cap", () => {
    expect(dailyCell(undefined, 6, true)).toEqual({
      capacity: 6,
      netChange: null,
      ratio: null,
      completed: null,
    });
    expect(dailyCell(undefined, 0, false)).toEqual({
      capacity: 0,
      netChange: 0,
      ratio: null,
      completed: 0,
    });
  });
  it("checks hand-calculated demo results with leave and unknown fields", () => {
    const report = summarize(revisions, days, "Asia/Tokyo", asOf);
    const aki = report.find(
      (row) => row.day === "2026-12-07" && row.assigneeId === "aki",
    );
    expect(dailyCell(aki, 6, false)).toEqual({
      capacity: 6,
      netChange: -3,
      ratio: 50,
      completed: 3,
    });
    const mina = report.find(
      (row) => row.day === "2026-12-09" && row.assigneeId === "mina",
    );
    expect(dailyCell(mina, 5, false)).toEqual({
      capacity: 5,
      netChange: 2,
      ratio: -40,
      completed: 2,
    });
    expect(
      capacityFor("2026-12-08", demoCalendar, capacities.get("mina")),
    ).toBe(0);
    const sora = report.find(
      (row) => row.day === "2026-12-07" && row.assigneeId === "sora",
    );
    expect(dailyCell(sora, 5, false)).toEqual({
      capacity: 5,
      netChange: null,
      ratio: null,
      completed: null,
    });
  });
});
