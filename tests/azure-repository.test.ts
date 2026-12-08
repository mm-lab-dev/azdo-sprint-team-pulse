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
  expect(candidateQuery("P", sprint)).toContain(
    "AND EVER [System.IterationPath] = 'Project\\Sprint'",
  );
  expect(candidateQuery("P", sprint)).toContain(
    "AND EVER [System.WorkItemType] = 'Task'",
  );
});
it("treats blank effort in full revisions as zero and excludes moved/removed Tasks", () => {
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
  ).toBe(0);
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
  options: {
    oversized?: boolean;
    failHistory?: boolean;
    paged?: boolean;
    history?: ReturnType<typeof raw>[];
    capacityMembers?: {
      teamMember: { id: string; displayName: string };
      activities: { capacityPerDay: number }[];
      daysOff: [];
    }[];
  } = {},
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
        const history =
          options.history ??
          (options.paged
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
              ]);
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
          teamMembers: options.capacityMembers ?? [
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
  it("enables time precision for the timestamp-based WIQL candidate query", async () => {
    const { repo, calls } = fixture();
    await repo.load(settings);
    const path = calls.find((value) => value.includes("/_apis/wit/wiql"))!;
    const params = new URL("https://example.test" + path).searchParams;
    expect(params.get("timePrecision")).toBe("true");
    expect(params.get("$top")).toBe("1001");
    expect(candidateQuery("Project", sprint)).toContain(
      "[System.ChangedDate] >= '2026-12-05T12:00:00.000Z'",
    );
  });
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
      ["iteration-out", -8],
    ]);
  });
  it("uses only positive configured Sprint capacities, retaining members even without current Tasks", async () => {
    const entry = (id: string, hours: number[]) => ({
      teamMember: { id, displayName: id },
      activities: hours.map((capacityPerDay) => ({ capacityPerDay })),
      daysOff: [] as [],
    });
    const { repo } = fixture({
      capacityMembers: [
        entry("a", [6]),
        entry("planned", [2, 3]),
        entry("zero", [0]),
        entry("unset", []),
      ],
    });
    const data = await repo.load(settings);
    expect([...data.members.keys()]).toEqual(["a", "planned"]);
    expect(await repo.members("team", "sprint")).toEqual([
      { id: "a", name: "a" },
      { id: "planned", name: "planned" },
    ]);
    const planned = buildBurndowns({
      ...data,
      timeZone: settings.timeZone,
    }).find((chart) => chart.memberId === "planned")!;
    expect(planned.points[0]).toMatchObject({
      remaining: 0,
      remainingCapacity: 45,
      ideal: 36,
    });
  });
  it("replays a Task moved in, out and back from complete API revisions without counting the moves as work", async () => {
    const { repo } = fixture({
      history: [
        raw(1, "2026-12-06T01:00:00Z", 8, {
          "System.IterationPath": "Project\\Previous",
        }),
        raw(2, "2026-12-07T01:00:00Z", 8),
        raw(3, "2026-12-07T02:00:00Z", 6),
        raw(4, "2026-12-07T03:00:00Z", 5, {
          "System.IterationPath": "Project\\Next",
        }),
        raw(5, "2026-12-08T01:00:00Z", 4),
      ],
    });
    const data = await repo.load(settings);
    const chart = buildBurndowns({ ...data, timeZone: settings.timeZone })[0]!;
    expect(chart.points[1]!.changes.map((c) => [c.kind, c.delta])).toEqual([
      ["iteration-in", 8],
      ["remaining-change", -2],
      ["iteration-out", -6],
    ]);
    expect(chart.points[1]!.remaining).toBe(0);
    expect(chart.points[1]!.progress?.reduced).toBe(2);
    expect(chart.points[2]!.changes).toEqual([
      { id: 1, kind: "iteration-in", delta: 4 },
    ]);
    expect(chart.points[2]!.remaining).toBe(4);
  });
  it("does not poison all member totals when a Task has blank Remaining/Completed Work", async () => {
    const { repo } = fixture({
      history: [
        raw(1, "2026-12-06T01:00:00Z", 0, {
          "Microsoft.VSTS.Scheduling.RemainingWork": undefined,
          "Microsoft.VSTS.Scheduling.CompletedWork": null,
        }),
        raw(2, "2026-12-07T01:00:00Z", 3),
      ],
    });
    const data = await repo.load(settings);
    const chart = buildBurndowns({ ...data, timeZone: settings.timeZone })[0]!;
    expect(chart.points[0]).toMatchObject({
      remaining: 0,
      remainingCapacity: 54,
      ideal: 43.2,
      status: "known",
    });
    expect(chart.points[1]).toMatchObject({
      remaining: 3,
      remainingCapacity: 48,
      ideal: 38.4,
      status: "known",
    });
    expect(chart.points[1]!.progress).toMatchObject({
      added: 3,
      incompleteRemainingDelta: false,
      incompleteCompletedDelta: false,
    });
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
