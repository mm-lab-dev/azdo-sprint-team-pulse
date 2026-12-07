import { describe, expect, it } from "vitest";
import {
  AzureRepository,
  candidateQuery,
  inArea,
  mapRevision,
  type Reader,
} from "../src/data/azure-repository";
import { demoSettings } from "../src/dashboard/settings";
import { buildBurndowns } from "../src/domain/burndown";

const sprint = {
  id: "sprint",
  name: "Sprint",
  path: "Project\\Sprint",
  start: "2026-12-07",
  finish: "2026-12-20",
};
const areas = [{ value: "Project\\Team", includeChildren: true }];
const raw = (rev: number, at: string, remaining: number, extra = {}) => ({
  id: 1,
  rev,
  fields: {
    "System.ChangedDate": at,
    "System.WorkItemType": "Task",
    "System.AreaPath": "Project\\Team",
    "System.IterationPath": sprint.path,
    "System.AssignedTo": { id: "a", displayName: "A" },
    "Microsoft.VSTS.Scheduling.RemainingWork": remaining,
    "Microsoft.VSTS.Scheduling.CompletedWork": 0,
    ...extra,
  },
});
it("matches Area children at path boundaries and escapes WIQL literals", () => {
  expect(inArea("project\\team\\child", areas)).toBe(true);
  expect(inArea("Project\\TeamOther", areas)).toBe(false);
  expect(
    inArea("Project\\Team\\Child", [{ ...areas[0]!, includeChildren: false }]),
  ).toBe(false);
  expect(candidateQuery("P'Q", sprint)).toContain("'P''Q'");
  expect(candidateQuery("P", sprint)).toContain("OR [System.ChangedDate]");
});
it("retains missing effort and excludes moved/removed Tasks", () => {
  const names = new Map<string, string>();
  expect(
    mapRevision(
      raw(1, "2026-12-07T01:00:00Z", 5, {
        "Microsoft.VSTS.Scheduling.CompletedWork": undefined,
      }),
      sprint,
      areas,
      names,
    ).completed,
  ).toBeNull();
  for (const extra of [
    { "System.State": "Removed" },
    { "System.IterationPath": "Other" },
    { "System.WorkItemType": "Bug" },
  ]) {
    expect(
      mapRevision(
        raw(1, "2026-12-07T01:00:00Z", 5, extra),
        sprint,
        areas,
        names,
      ).inScope,
    ).toBe(false);
  }
  expect(
    mapRevision(
      raw(1, "2026-12-07T01:00:00Z", 5, { "System.AssignedTo": undefined }),
      sprint,
      areas,
      names,
    ).assigneeId,
  ).toBe("unassigned");
  expect(() =>
    mapRevision(raw(1, "invalid", 5), sprint, areas, names),
  ).toThrow();
});
function fixture(
  options: { oversized?: boolean; failHistory?: boolean; paged?: boolean } = {},
) {
  const calls: string[] = [];
  const reader: Reader = {
    async request<T>(path: string): Promise<T> {
      calls.push(path);
      let result: unknown;
      if (path.includes("/_apis/wit/wiql"))
        result = {
          workItems: options.oversized
            ? Array.from({ length: 1001 }, (_, i) => ({ id: i + 1 }))
            : [{ id: 1 }],
        };
      else if (path.includes("/revisions")) {
        if (options.failHistory) throw new Error("403");
        const history = options.paged
          ? Array.from({ length: 201 }, (_, i) =>
              raw(
                i + 1,
                `2026-12-06T${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}:00Z`,
                10,
              ),
            )
          : [
              raw(1, "2026-12-06T01:00:00Z", 10),
              raw(2, "2026-12-07T01:00:00Z", 8),
              raw(3, "2026-12-07T03:00:00Z", 8, {
                "System.IterationPath": "Other",
              }),
            ];
        const skip = Number(
          new URL("https://example.test" + path).searchParams.get("$skip"),
        );
        result = { value: history.slice(skip, skip + 200) };
      } else if (path.endsWith("/teamfieldvalues"))
        result = { field: { referenceName: "System.AreaPath" }, values: areas };
      else if (path.endsWith("/teamdaysoff"))
        result = {
          daysOff: [
            { start: "2026-12-08T00:00:00Z", end: "2026-12-08T00:00:00Z" },
          ],
        };
      else if (path.endsWith("/capacities"))
        result = {
          teamMembers: [
            {
              teamMember: { id: "a", displayName: "A" },
              activities: [{ capacityPerDay: 6 }],
              daysOff: [],
            },
          ],
        };
      else if (path.endsWith("/teamsettings"))
        result = {
          workingDays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
        };
      else if (path.endsWith("/iterations"))
        result = {
          value: [
            {
              ...sprint,
              attributes: {
                startDate: sprint.start + "T00:00:00Z",
                finishDate: sprint.finish + "T00:00:00Z",
              },
            },
          ],
        };
      else if (path.includes("/members?"))
        result = { value: [{ identity: { id: "a", displayName: "A" } }] };
      else if (path.includes("/teams?"))
        result = { value: [{ id: "team", name: "Team" }] };
      else throw new Error("Unexpected path: " + path);
      return result as T;
    },
  };
  return {
    calls,
    repo: new AzureRepository(
      reader,
      { id: "project", name: "Project" },
      () => "2026-12-16T09:00:00Z",
    ),
  };
}
const settings = {
  ...demoSettings,
  source: "azure" as const,
  teamId: "team",
  iterationId: "sprint",
};
describe("read-only report retrieval", () => {
  it("reconstructs Tasks moved out of the Sprint, including scope and work updates", async () => {
    const { repo } = fixture();
    const data = await repo.load(settings);
    expect(data.demo).toBe(false);
    expect(data.days).toHaveLength(14);
    expect(data.calendar.daysOff).toEqual([
      { start: "2026-12-08", end: "2026-12-08" },
    ]);
    const chart = buildBurndowns({ ...data, timeZone: settings.timeZone })[0]!;
    const first = chart.points.find((p) => p.day === "2026-12-07")!;
    expect(first.openingRemaining).toBe(10);
    expect(first.remaining).toBe(0);
    expect(first.changes.map((c) => [c.kind, c.delta])).toEqual([
      ["remaining-change", -2],
      ["scope-out", -8],
    ]);
  });
  it("paginates revision history before selecting the baseline", async () => {
    const { repo, calls } = fixture({ paged: true });
    const data = await repo.load(settings);
    expect(calls.some((c) => c.includes("$skip=200"))).toBe(true);
    expect(data.revisions).toHaveLength(1);
    expect(data.revisions[0]!.revision).toBe(201);
  });
  it("rejects oversized reports or a failed history fetch instead of showing partial totals", async () => {
    await expect(
      fixture({ oversized: true }).repo.load(settings),
    ).rejects.toThrow("1000");
    await expect(
      fixture({ failHistory: true }).repo.load(settings),
    ).rejects.toThrow("403");
  });
});
