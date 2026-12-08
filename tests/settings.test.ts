import { expect, it } from "vitest";
import { defaults, parseSettings } from "../src/dashboard/settings";
it("defaults old settings to an 80% ideal line and validates capacity percentages", () => {
  const { idealCapacityPercent: _percent, ...legacy } = defaults;
  expect(parseSettings(JSON.stringify(legacy)).idealCapacityPercent).toBe(80);
  for (const value of [0, 50, 80, 100])
    expect(
      parseSettings(
        JSON.stringify({ ...defaults, idealCapacityPercent: value }),
      ).idealCapacityPercent,
    ).toBe(value);
  for (const value of [-1, 101, 80.5, "80", null])
    expect(() =>
      parseSettings(
        JSON.stringify({ ...defaults, idealCapacityPercent: value }),
      ),
    ).toThrow();
});

it("round trips versioned settings and applies defaults to a new widget", () => {
  expect(parseSettings("")).toEqual(defaults);
  expect(
    parseSettings(JSON.stringify({ ...defaults, display: "chart" })).display,
  ).toBe("chart");
});
it("rejects broken settings, future schemas, and invalid timezones", () => {
  for (const raw of [
    "{",
    "null",
    "{}",
    JSON.stringify({ ...defaults, schemaVersion: 2 }),
    JSON.stringify({ ...defaults, timeZone: "invalid" }),
  ]) {
    expect(() => parseSettings(raw)).toThrow();
  }
});
it("upgrades old settings and preserves an explicitly selected graph style", () => {
  const { chartStyle: _style, ...legacy } = defaults;
  expect(parseSettings(JSON.stringify(legacy)).chartStyle).toBe("candle");
  expect(
    parseSettings(JSON.stringify({ ...defaults, chartStyle: "combined" }))
      .chartStyle,
  ).toBe("combined");
  expect(() =>
    parseSettings(JSON.stringify({ ...defaults, chartStyle: "invalid" })),
  ).toThrow();
});
