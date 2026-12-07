import { expect, it } from "vitest";
import {
  days,
  asOf,
  revisions,
  members,
  calendar,
  capacities,
} from "../src/data/demo";
import { buildBurndowns } from "../src/domain/burndown";
import { capacityFor } from "../src/domain/capacity";
import { dailyCandle } from "../src/domain/candle";
import { dailyMovement } from "../src/domain/movement";

const charts = () =>
  buildBurndowns({
    days,
    asOf,
    revisions,
    members,
    calendar,
    capacities,
    timeZone: "Asia/Tokyo",
  });

it("covers one full fourteen-day Sprint with ten working days", () => {
  expect(days).toHaveLength(14);
  expect(days[0]).toBe("2026-12-07");
  expect(days.at(-1)).toBe("2026-12-20");
  expect(
    days.filter(
      (day) => capacityFor(day, calendar, capacities.get("aki"))! > 0,
    ),
  ).toHaveLength(10);
});
it("shows actuals into the second week and leaves later dates future", () => {
  const aki = charts()[0]!;
  expect(aki.points).toHaveLength(15);
  expect(aki.points.find((point) => point.day === "2026-12-16")).toMatchObject({
    status: "known",
    remaining: 1,
  });
  expect(
    aki.points
      .filter((point) => point.status === "future")
      .map((point) => point.day),
  ).toEqual(["2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
});
it("keeps weekend capacity zero and the ideal flat, reaching zero on the last working day", () => {
  const aki = charts()[0]!;
  const at = (day: string) => aki.points.find((point) => point.day === day)!;
  expect(at("2026-12-12").capacity).toBe(0);
  expect(at("2026-12-13").capacity).toBe(0);
  expect(at("2026-12-11").ideal).toBe(at("2026-12-12").ideal);
  expect(at("2026-12-12").ideal).toBe(at("2026-12-13").ideal);
  for (const day of ["2026-12-18", "2026-12-19", "2026-12-20"])
    expect(at(day).ideal).toBe(0);
});
it("reconciles second-week candles, same-day additions and reductions, and transfers", () => {
  const all = charts();
  const mina = all
    .find((chart) => chart.memberId === "mina")!
    .points.find((point) => point.day === "2026-12-16")!;
  expect(dailyCandle(mina)).toMatchObject({
    open: 14,
    high: 16,
    low: 11,
    close: 11,
  });
  expect(dailyMovement(mina).total).toEqual({ added: 2, reduced: 5, net: -3 });
  const received = all
    .find((chart) => chart.memberId === "mina")!
    .points.find((point) => point.day === "2026-12-15")!;
  expect(received.changes).toContainEqual({
    id: 106,
    kind: "transfer-in",
    delta: 3,
  });
});
it("provides a lower-wick demo without changing the final daily balance", () => {
  const point = charts()
    .find((chart) => chart.memberId === "aki")!
    .points.find((point) => point.day === "2026-12-14")!;
  expect(dailyCandle(point)).toEqual({
    open: 5,
    high: 5,
    low: 1,
    close: 3,
    direction: "decrease",
  });
  expect(dailyMovement(point).total).toEqual({ added: 2, reduced: 4, net: -2 });
});
it("provides both wicks and preserves all intraday increases and reductions", () => {
  const point = charts()
    .find((chart) => chart.memberId === "mina")!
    .points.find((point) => point.day === "2026-12-14")!;
  expect(dailyCandle(point)).toEqual({
    open: 14,
    high: 18,
    low: 10,
    close: 15,
    direction: "increase",
  });
  expect(dailyMovement(point).total).toEqual({ added: 9, reduced: 8, net: 1 });
});
