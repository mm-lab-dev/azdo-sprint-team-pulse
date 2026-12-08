import { expect, it } from "vitest";
import { hostTimeZone } from "../src/features/host-settings";
import { localDay } from "../src/domain/progress";
import { windowsTimeZones } from "../src/data/windows-timezones";

it("uses the host user's IANA or Windows time zone ahead of the browser", () => {
  expect(hostTimeZone("Asia/Tokyo", "UTC")).toBe("Asia/Tokyo");
  expect(hostTimeZone("Tokyo Standard Time", "UTC")).toBe("Asia/Tokyo");
  expect(hostTimeZone("Pacific Standard Time", "Asia/Tokyo")).toBe(
    "America/Los_Angeles",
  );
  expect(hostTimeZone("Eastern Standard Time", "UTC")).toBe("America/New_York");
});
it("preserves DST and local report-date boundaries instead of using a fixed current offset", () => {
  const zone = hostTimeZone("Eastern Standard Time", "UTC");
  expect(localDay("2026-01-10T04:30:00Z", zone)).toBe("2026-01-09");
  expect(localDay("2026-07-10T04:30:00Z", zone)).toBe("2026-07-10");
});
it("falls back to the browser zone or UTC for missing/invalid settings", () => {
  expect(hostTimeZone(undefined, "Europe/London")).toBe("Europe/London");
  expect(hostTimeZone("unknown-zone", "Asia/Tokyo")).toBe("Asia/Tokyo");
  expect(hostTimeZone(null, "unknown-zone")).toBe("UTC");
});
it("ships usable CLDR mappings rather than guessing zones by UTC offset", () => {
  expect(Object.keys(windowsTimeZones).length).toBe(139);
  for (const [windows, iana] of Object.entries(windowsTimeZones))
    expect(hostTimeZone(windows, "UTC")).toBe(
      new Intl.DateTimeFormat("en", { timeZone: iana }).resolvedOptions()
        .timeZone,
    );
});
