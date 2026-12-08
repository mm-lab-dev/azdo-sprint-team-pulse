import { defaults, parseSettings, type Settings } from "../dashboard/settings";
import type { Iteration } from "../data/repository";

export interface PreferenceScope {
  hostId: string;
  projectId: string;
  userId: string;
}
export interface HubFilters {
  excludedMembers: string[];
  display: Settings["display"];
  chartStyle: Settings["chartStyle"];
  timeZone: string;
  unit: Settings["unit"];
  idealCapacityPercent: number;
}
const initial = (): HubFilters => ({
  excludedMembers: [],
  display: defaults.display,
  chartStyle: defaults.chartStyle,
  timeZone: defaults.timeZone,
  unit: defaults.unit,
  idealCapacityPercent: defaults.idealCapacityPercent,
});

/** Same scoping and memory fallback as Timeline; store preferences only, never reports. */
export class HubPreferences {
  private memory = new Map<string, HubFilters>();
  constructor(
    private scope: PreferenceScope,
    private storage: () => Pick<Storage, "getItem" | "setItem"> = () =>
      localStorage,
  ) {}
  private key(team: string) {
    return (
      "azdo-sprint-team-pulse.filters.v1:" +
      JSON.stringify([
        this.scope.hostId,
        this.scope.projectId,
        this.scope.userId,
        team,
      ])
    );
  }
  read(team: string): HubFilters {
    const key = this.key(team);
    if (this.memory.has(key)) return structuredClone(this.memory.get(key)!);
    let filters = initial();
    try {
      const value = JSON.parse(this.storage().getItem(key) ?? "null");
      if (
        value?.version === 1 &&
        Array.isArray(value.excludedMembers) &&
        value.excludedMembers.every(
          (id: unknown) => typeof id === "string" && id.length,
        )
      ) {
        const settings = parseSettings(
          JSON.stringify({ ...defaults, ...value }),
        );
        filters = {
          excludedMembers: [...new Set<string>(value.excludedMembers)],
          display: settings.display,
          chartStyle: settings.chartStyle,
          timeZone: settings.timeZone,
          unit: settings.unit,
          idealCapacityPercent: settings.idealCapacityPercent,
        };
      }
    } catch {
      /* Blocked or malformed storage uses defaults. */
    }
    this.memory.set(key, filters);
    return structuredClone(filters);
  }
  save(team: string, filters: HubFilters) {
    this.memory.set(this.key(team), structuredClone(filters));
    try {
      this.storage().setItem(
        this.key(team),
        JSON.stringify({ version: 1, ...filters }),
      );
    } catch {
      /* Keep in memory when storage is blocked. */
    }
  }
}

/** Timeline ordering/fallback: current, next, then last completed Sprint. */
export function initialSprint(
  iterations: readonly Iteration[],
  today: string,
): string {
  const sorted = [...iterations].sort(
    (a, b) =>
      a.start.localeCompare(b.start) ||
      a.finish.localeCompare(b.finish) ||
      a.path.localeCompare(b.path) ||
      a.id.localeCompare(b.id),
  );
  return (
    (
      sorted.find((s) => s.start <= today && today <= s.finish) ??
      sorted.find((s) => s.start > today) ??
      sorted.at(-1)
    )?.id ?? ""
  );
}
