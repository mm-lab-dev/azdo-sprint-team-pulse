import { windowsTimeZones } from "../data/windows-timezones";

/** The host supplies the current user's zone, not a project setting or a fixed offset. */
export function hostTimeZone(
  id: unknown,
  browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
): string {
  const candidates =
    typeof id === "string"
      ? [id, windowsTimeZones[id], browserZone, "UTC"]
      : [browserZone, "UTC"];
  for (const timeZone of candidates) {
    if (!timeZone) continue;
    try {
      return new Intl.DateTimeFormat("en", { timeZone }).resolvedOptions()
        .timeZone;
    } catch {
      /* Unknown host zones fall back to the browser's full DST-aware zone. */
    }
  }
  return "UTC";
}
