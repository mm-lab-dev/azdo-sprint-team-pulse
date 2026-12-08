import type { GraphStyle } from "../domain/candle";
import { t, validLanguage, type LanguagePreference } from "../i18n";

export interface Settings {
  schemaVersion: 1;
  teamId: string;
  iterationId: string;
  memberId: string;
  display: "table" | "chart";
  timeZone: string;
  chartStyle: GraphStyle;
  language: LanguagePreference;
  source: "azure" | "demo";
  followCurrent: boolean;
  unit: "h" | "d" | "units";
  idealCapacityPercent: number;
}

export const defaults: Settings = {
  schemaVersion: 1,
  teamId: "",
  iterationId: "",
  memberId: "all",
  display: "chart",
  timeZone: "Asia/Tokyo",
  chartStyle: "candle",
  language: "auto",
  source: "azure",
  followCurrent: false,
  unit: "h",
  idealCapacityPercent: 80,
};
export const demoSettings: Settings = {
  ...defaults,
  teamId: "demo-team",
  iterationId: "demo-sprint",
  source: "demo",
};

export function parseSettings(raw: string): Settings {
  if (!raw) return { ...defaults };
  const value = JSON.parse(raw) as Partial<Settings>;
  if (
    !value ||
    value.schemaVersion !== 1 ||
    typeof value.teamId !== "string" ||
    typeof value.iterationId !== "string" ||
    typeof value.memberId !== "string" ||
    !["table", "chart"].includes(value.display ?? "") ||
    typeof value.timeZone !== "string" ||
    (value.chartStyle !== undefined &&
      !["candle", "combined"].includes(value.chartStyle)) ||
    (value.source !== undefined && !["azure", "demo"].includes(value.source)) ||
    (value.language !== undefined &&
      !["auto", "ja", "en"].includes(value.language)) ||
    (value.followCurrent !== undefined &&
      typeof value.followCurrent !== "boolean") ||
    (value.unit !== undefined && !["h", "d", "units"].includes(value.unit)) ||
    (value.idealCapacityPercent !== undefined &&
      (!Number.isInteger(value.idealCapacityPercent) ||
        value.idealCapacityPercent < 0 ||
        value.idealCapacityPercent > 100))
  ) {
    throw new Error(t("設定形式が不正です。設定画面で保存し直してください。"));
  }
  new Intl.DateTimeFormat("ja", { timeZone: value.timeZone });
  return {
    ...defaults,
    ...value,
    chartStyle: value.chartStyle ?? defaults.chartStyle,
    language: validLanguage(value.language),
    source: value.source ?? (value.teamId === "demo-team" ? "demo" : "azure"),
  } as Settings;
}

export function validSettings(value: Settings): boolean {
  return Boolean(value.teamId && (value.followCurrent || value.iterationId));
}
