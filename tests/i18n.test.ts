import { expect, it } from "vitest";
import { resolveLanguage, setLanguage, t } from "../src/i18n";
import {
  parseSettings,
  demoSettings,
  validSettings,
} from "../src/dashboard/settings";
it("resolves host culture and explicit language, including interpolated chart labels", () => {
  expect(resolveLanguage("auto", "ja-JP")).toBe("ja");
  expect(resolveLanguage("auto", "fr-FR")).toBe("en");
  expect(resolveLanguage("en", "ja-JP")).toBe("en");
  setLanguage("en");
  expect(t("理想 {value}", { value: 5 })).toBe("Ideal 5");
  setLanguage("ja");
  expect(t("理想 {value}", { value: 5 })).toBe("理想 5");
});
it("preserves release settings and rejects invalid language/source/unit", () => {
  expect(
    parseSettings(
      JSON.stringify({
        ...demoSettings,
        language: "en",
        followCurrent: true,
        unit: "units",
      }),
    ),
  ).toMatchObject({ language: "en", followCurrent: true, unit: "units" });
  for (const patch of [
    { language: "fr" },
    { source: "other" },
    { unit: "days" },
    { followCurrent: "true" },
  ])
    expect(() =>
      parseSettings(JSON.stringify({ ...demoSettings, ...patch })),
    ).toThrow();
  expect(
    validSettings({ ...demoSettings, iterationId: "", followCurrent: false }),
  ).toBe(false);
  expect(
    validSettings({ ...demoSettings, iterationId: "", followCurrent: true }),
  ).toBe(true);
  expect(
    parseSettings(JSON.stringify({ ...demoSettings, unit: "d" })).unit,
  ).toBe("d");
});
