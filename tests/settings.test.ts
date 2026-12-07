import { expect, it } from "vitest";
import { defaults, parseSettings } from "../src/dashboard/settings";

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
