import { days, asOf, members, capacities, calendar, revisions } from "./demo";
import type { PulseData, PulseRepository } from "./repository";
import { hasPlannedCapacity } from "../domain/capacity";

export function demoData(): PulseData {
  return {
    days,
    asOf,
    members: new Map(
      [...members].filter(([id]) => hasPlannedCapacity(capacities.get(id))),
    ),
    capacities,
    calendar,
    revisions: revisions.map((revision) => ({
      ...revision,
      remaining: revision.remaining ?? 0,
      completed: revision.completed ?? 0,
    })),
    teamName: "Demo Team",
    sprintName: "Sprint 24",
    demo: true,
  };
}
export const demoRepository: PulseRepository = {
  teams: async () => [{ id: "demo-team", name: "Demo Team" }],
  iterations: async () => [
    {
      id: "demo-sprint",
      name: "Sprint 24",
      path: "Demo\\Sprint 24",
      start: days[0]!,
      finish: days.at(-1)!,
    },
  ],
  members: async () =>
    [...demoData().members].map(([id, name]) => ({ id, name })),
  load: async () => demoData(),
};
