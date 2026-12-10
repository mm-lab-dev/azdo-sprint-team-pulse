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
    queryIds?: (query: string) => number[];
    historyForId?: (id: number) => ReturnType<typeof raw>[];
    beforeHistory?: (id: number) => Promise<void>;
    capacityMembers?: {
      teamMember: { id: string; displayName: string; uniqueName?: string };
      activities: { capacityPerDay: number }[];
      daysOff: [];
    }[];
  } = {},
) {
  const calls: string[] = [];
  const queries: string[] = [];
  const reader: Reader = {
    async request<T>(path: string, body?: unknown): Promise<T> {
      calls.push(path);
      let result: unknown;
      if (path.includes("/_apis/wit/wiql")) {
        const query = (body as { query: string }).query;
        queries.push(query);
        result = {
          workItems: options.oversized
            ? Array.from({ length: 1001 }, (_, i) => ({ id: i + 1 }))
            : (options.queryIds?.(query) ?? [1]).map((id) => ({ id })),
        };
      } else if (path.includes("/revisions")) {
        const id = Number(path.match(/workitems\/(\d+)/)![1]);
        await options.beforeHistory?.(id);
        if (options.failHistory) throw new Error("403");
        const history =
          options.historyForId?.(id) ??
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
    queries,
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
describe("lazy widget sessions", () => {
  const capacityMembers = ["a", "b"].map((id) => ({
    teamMember: {
      id,
      displayName: "Duplicate Name",
      uniqueName: `${id}@example.test`,
    },
    activities: [{ capacityPerDay: 6 }],
    daysOff: [] as [],
  }));
  it("fetches metadata first and reuses full transfer histories across concurrent and repeated member loads", async () => {
    const { repo, calls, queries } = fixture({
      capacityMembers,
      history: [
        raw(1, "2026-12-06T01:00:00Z", 10),
        raw(2, "2026-12-07T01:00:00Z", 8),
        raw(3, "2026-12-07T02:00:00Z", 8, {
          "System.AssignedTo": { id: "b", displayName: "B" },
        }),
        raw(4, "2026-12-07T03:00:00Z", 5, {
          "System.AssignedTo": { id: "b", displayName: "B" },
        }),
        raw(5, "2026-12-17T01:00:00Z", 0), // beyond the session cutoff
      ],
    });
    const session = await repo.openWidget(settings);
    expect(calls).toHaveLength(6);
    expect(queries).toHaveLength(0);
    const [a, b] = await Promise.all([
      session.loadMember("a"),
      session.loadMember("b"),
    ]);
    expect(queries).toHaveLength(2);
    expect(queries[0]).toContain(
      "AND EVER [System.AssignedTo] = 'a@example.test'",
    );
    expect(queries[1]).toContain(
      "AND EVER [System.AssignedTo] = 'b@example.test'",
    );
    expect(queries.join(" ")).not.toContain("Duplicate Name");
    expect(calls.filter((path) => path.includes("/revisions"))).toHaveLength(1);
    expect(a.revisions).toEqual(b.revisions);
    expect(a.revisions).toHaveLength(4);
    const chart = (data: typeof a) =>
      buildBurndowns({ ...data, timeZone: settings.timeZone })[0]!;
    const first = (data: typeof a) =>
      chart(data).points.find((point) => point.day === sprint.start)!;
    expect(first(a).remaining).toBe(0);
    expect(first(a).progress?.reduced).toBe(2);
    expect(first(b).remaining).toBe(5);
    expect(first(b).progress?.reduced).toBe(3);
    const count = calls.length;
    await session.loadMember("a");
    expect(calls).toHaveLength(count);
    session.dispose();
    expect(() => session.loadMember("b")).toThrow();
  });
  it("uses a shared broad query when an account name is unavailable and retries failed histories", async () => {
    const options = {
      failHistory: true,
      capacityMembers: capacityMembers.map(({ teamMember, ...rest }) => ({
        ...rest,
        teamMember: { id: teamMember.id, displayName: teamMember.displayName },
      })),
    };
    const { repo, queries, calls } = fixture(options);
    const session = await repo.openWidget(settings);
    await expect(session.loadMember("a")).rejects.toThrow("403");
    options.failHistory = false;
    await session.loadMember("a");
    await session.loadMember("b");
    expect(queries).toHaveLength(1);
    expect(queries[0]).not.toContain("EVER [System.AssignedTo]");
    expect(calls.filter((path) => path.includes("/revisions"))).toHaveLength(2);
    session.dispose();
    const fresh = await repo.openWidget(settings);
    await fresh.loadMember("a");
    expect(queries).toHaveLength(2);
    fresh.dispose();
  });
  it("bounds concurrent histories across members and stops queued requests on disposal", async () => {
    const releases: (() => void)[] = [];
    const { repo, calls } = fixture({
      capacityMembers,
      queryIds: () => [1, 2, 3, 4, 5, 6],
      beforeHistory: () =>
        new Promise<void>((resolve) => releases.push(resolve)),
    });
    const session = await repo.openWidget(settings);
    const reads = Promise.allSettled([
      session.loadMember("a"),
      session.loadMember("b"),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(releases).toHaveLength(4);
    session.dispose();
    releases.forEach((release) => release());
    expect((await reads).every((result) => result.status === "rejected")).toBe(
      true,
    );
    expect(calls.filter((path) => path.includes("/revisions"))).toHaveLength(4);
  });
});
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
