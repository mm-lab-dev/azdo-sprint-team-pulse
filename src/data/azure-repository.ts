import type { Settings } from "../dashboard/settings";
import {
  hasPlannedCapacity,
  validateDay,
  type DaysOff,
} from "../domain/capacity";
import { localDay, type Revision } from "../domain/progress";
import type {
  Choice,
  Iteration,
  PulseData,
  PulseRepository,
  WidgetSession,
} from "./repository";

export interface Reader {
  request<T>(path: string, body?: unknown): Promise<T>;
}
interface RawRevision {
  id: number;
  rev: number;
  fields: Record<string, unknown>;
}
interface Area {
  value: string;
  includeChildren: boolean;
}
interface RawCapacities {
  teamMembers: {
    teamMember: { id: string; displayName: string; uniqueName?: string };
    activities: { capacityPerDay: number }[];
    daysOff: { start: string; end: string }[];
  }[];
}
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const normalized = (value: unknown) => String(value ?? "").toLowerCase();

export function inArea(path: string, areas: readonly Area[]): boolean {
  return areas.some(
    (area) =>
      normalized(path) === normalized(area.value) ||
      (area.includeChildren &&
        normalized(path).startsWith(normalized(area.value) + "\\")),
  );
}
export function candidateQuery(
  project: string,
  sprint: Iteration,
  identity?: string,
): string {
  // EVER preserves items moved out of this Sprint/type without scanning every
  // recently changed item in the project. Do not filter by current Area/assignee.
  const since = new Date(
    Date.parse(`${sprint.start}T00:00:00Z`) - 36 * 3_600_000,
  ).toISOString();
  return `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = ${literal(project)} AND EVER [System.WorkItemType] = 'Task' AND EVER [System.IterationPath] = ${literal(sprint.path)} AND ([System.IterationPath] = ${literal(sprint.path)} OR [System.ChangedDate] >= ${literal(since)})${identity ? ` AND EVER [System.AssignedTo] = ${literal(identity)}` : ""} ORDER BY [System.Id]`;
}
export function mapRevision(
  raw: RawRevision,
  sprint: Iteration,
  areas: readonly Area[],
  names: Map<string, string>,
): Revision {
  const f = raw.fields;
  const person = f["System.AssignedTo"] as
    { id?: string; displayName?: string } | string | undefined;
  const id =
    typeof person === "object" && person?.id
      ? person.id
      : typeof person === "string" && person
        ? `legacy:${person}`
        : "unassigned";
  names.set(
    id,
    id === "unassigned"
      ? "Unassigned"
      : typeof person === "object"
        ? person.displayName || id
        : String(person),
  );
  const changedAt = String(f["System.ChangedDate"]);
  if (
    !Number.isSafeInteger(raw.id) ||
    raw.id < 1 ||
    !Number.isInteger(raw.rev) ||
    raw.rev < 1 ||
    !Number.isFinite(Date.parse(changedAt)) ||
    !/(Z|[+-]\d\d:\d\d)$/.test(changedAt)
  )
    throw new Error("Invalid work item revision");
  const effort = (key: string) => {
    const value = f[key];
    // Blank numeric fields in a successfully retrieved full revision mean no entered work.
    // Missing/unreadable revision history is rejected at retrieval, never converted to zero.
    if (value === undefined || value === null) return 0;
    if (typeof value !== "number" || !Number.isFinite(value))
      throw new Error("Invalid work item effort value");
    return value;
  };
  return {
    id: raw.id,
    revision: raw.rev,
    changedAt,
    assigneeId: id,
    inScope:
      f["System.WorkItemType"] === "Task" &&
      normalized(f["System.IterationPath"]) === normalized(sprint.path) &&
      inArea(String(f["System.AreaPath"] || ""), areas) &&
      normalized(f["System.State"]) !== "removed",
    remaining: effort("Microsoft.VSTS.Scheduling.RemainingWork"),
    completed: effort("Microsoft.VSTS.Scheduling.CompletedWork"),
    iterationPath: String(f["System.IterationPath"] ?? ""),
  };
}
function ranges(values: { start: string; end: string }[] = []): DaysOff[] {
  return values.map((value) => {
    const start = value.start.slice(0, 10),
      end = value.end.slice(0, 10);
    validateDay(start);
    validateDay(end);
    if (start > end) throw new Error("Invalid days-off range");
    return { start, end };
  });
}

export class AzureRepository implements PulseRepository {
  constructor(
    private http: Reader,
    private project: Choice,
    private now = () => new Date().toISOString(),
  ) {}
  private teamPath(teamId: string) {
    return `/${encodeURIComponent(this.project.id)}/${encodeURIComponent(teamId)}/_apis/work/teamsettings`;
  }
  async teams(): Promise<Choice[]> {
    const result: Choice[] = [];
    for (let skip = 0; skip < 10_000; skip += 100) {
      const page = await this.http.request<{ value: Choice[] }>(
        `/_apis/projects/${encodeURIComponent(this.project.id)}/teams?$top=100&$skip=${skip}`,
      );
      result.push(...page.value);
      if (page.value.length < 100) return result;
    }
    throw new Error("Team pagination limit reached");
  }
  async iterations(teamId: string): Promise<Iteration[]> {
    const page = await this.http.request<{
      value: {
        id: string;
        name: string;
        path: string;
        attributes?: { startDate?: string; finishDate?: string };
      }[];
    }>(this.teamPath(teamId) + "/iterations");
    return page.value
      .filter(
        (value) => value.attributes?.startDate && value.attributes?.finishDate,
      )
      .map((value) => ({
        id: value.id,
        name: value.name,
        path: value.path,
        start: value.attributes!.startDate!.slice(0, 10),
        finish: value.attributes!.finishDate!.slice(0, 10),
      }))
      .sort((a, b) => a.start.localeCompare(b.start));
  }
  async members(teamId: string, iterationId?: string): Promise<Choice[]> {
    if (iterationId) {
      const capacity = await this.http.request<RawCapacities>(
        `${this.teamPath(teamId)}/iterations/${encodeURIComponent(iterationId)}/capacities`,
      );
      return capacity.teamMembers
        .filter((value) =>
          hasPlannedCapacity({
            activities: value.activities.map(
              (activity) => activity.capacityPerDay,
            ),
            daysOff: [],
          }),
        )
        .map((value) => ({
          id: value.teamMember.id,
          name: value.teamMember.displayName,
        }));
    }
    const result: Choice[] = [];
    for (let skip = 0; skip < 10_000; skip += 100) {
      const page = await this.http.request<{
        value: { identity: { id: string; displayName: string } }[];
      }>(
        `/_apis/projects/${encodeURIComponent(this.project.id)}/teams/${encodeURIComponent(teamId)}/members?$top=100&$skip=${skip}`,
      );
      result.push(
        ...page.value.map((value) => ({
          id: value.identity.id,
          name: value.identity.displayName,
        })),
      );
      if (page.value.length < 100) return result;
    }
    throw new Error("Member pagination limit reached");
  }
  async load(settings: Settings): Promise<PulseData> {
    const session = await this.prepare(settings);
    try {
      return await session.loadAll();
    } finally {
      session.dispose();
    }
  }
  async openWidget(settings: Settings): Promise<WidgetSession> {
    return this.prepare(settings);
  }
  private async prepare(settings: Settings) {
    const asOf = this.now();
    const sprint = (await this.iterations(settings.teamId)).find(
      (value) => value.id === settings.iterationId,
    );
    if (!sprint) throw new Error("Select a valid Sprint");
    validateDay(sprint.start);
    validateDay(sprint.finish);
    const length =
      Math.round(
        (Date.parse(sprint.finish) - Date.parse(sprint.start)) / 86_400_000,
      ) + 1;
    if (length < 1 || length > 93)
      throw new Error("Sprint must be between 1 and 93 days");
    const days = Array.from({ length }, (_, index) =>
      new Date(Date.parse(`${sprint.start}T00:00:00Z`) + index * 86_400_000)
        .toISOString()
        .slice(0, 10),
    );
    const path = this.teamPath(settings.teamId);
    const [teams, fields, teamSettings, teamOff, capacity] = await Promise.all([
      this.teams(),
      this.http.request<{ field: { referenceName: string }; values: Area[] }>(
        path + "/teamfieldvalues",
      ),
      this.http.request<{ workingDays: string[] }>(path),
      this.http.request<{ daysOff: { start: string; end: string }[] }>(
        `${path}/iterations/${encodeURIComponent(sprint.id)}/teamdaysoff`,
      ),
      this.http.request<RawCapacities>(
        `${path}/iterations/${encodeURIComponent(sprint.id)}/capacities`,
      ),
    ]);
    if (
      fields.field.referenceName !== "System.AreaPath" ||
      !fields.values.length
    )
      throw new Error("Team Areas are not configured");
    const weekdays = [
      "",
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
    ];
    if (
      !Array.isArray(teamSettings.workingDays) ||
      teamSettings.workingDays.some(
        (value) => !weekdays.includes(value.toLowerCase()),
      )
    )
      throw new Error("Invalid team working days");
    const names = new Map<string, string>();
    const capacities: PulseData["capacities"] = new Map();
    for (const member of capacity.teamMembers) {
      names.set(member.teamMember.id, member.teamMember.displayName);
      if (
        member.activities.some(
          (value) =>
            !Number.isFinite(value.capacityPerDay) || value.capacityPerDay < 0,
        )
      )
        throw new Error("Invalid daily capacity");
      capacities.set(member.teamMember.id, {
        activities: member.activities.map((value) => value.capacityPerDay),
        daysOff: ranges(member.daysOff),
      });
    }
    // The Sprint capacity roster is authoritative, regardless of current team membership
    // or assignees found in historical Tasks. Keep all revisions for scope replay.
    const members = new Map(
      capacity.teamMembers
        .filter((value) =>
          hasPlannedCapacity(capacities.get(value.teamMember.id)),
        )
        .map((value): [string, string] => [
          value.teamMember.id,
          value.teamMember.displayName,
        ]),
    );
    const data: PulseData = {
      teamName:
        teams.find((value) => value.id === settings.teamId)?.name ||
        settings.teamId,
      sprintName: sprint.name,
      days,
      asOf,
      members,
      capacities,
      revisions: [],
      calendar: {
        workingWeekdays: teamSettings.workingDays.map((value) =>
          weekdays.indexOf(value.toLowerCase()),
        ),
        daysOff: ranges(teamOff.daysOff),
      },
      demo: false,
    };

    const controller = new AbortController();
    const { signal } = controller;
    const check = () => signal.throwIfAborted();
    const histories = new Map<number, Promise<Revision[]>>();
    const candidates = new Set<number>();
    const queries = new Map<string, Promise<number[]>>();
    const memberLoads = new Map<string, Promise<PulseData>>();
    let fetched = 0,
      active = 0;
    const waiting: (() => void)[] = [];
    // One pool for the whole session, including overlapping member loads.
    const limited = async <T>(read: () => Promise<T>): Promise<T> => {
      if (active >= 4)
        await new Promise<void>((resolve) => waiting.push(resolve));
      else active++;
      try {
        check();
        return await read();
      } finally {
        const next = waiting.shift();
        if (next) next();
        else active--;
      }
    };
    const readHistory = (id: number): Promise<Revision[]> => {
      const cached = histories.get(id);
      if (cached) return cached;
      const promise = limited(async () => {
        const history: Revision[] = [];
        for (let skip = 0; ; skip += 200) {
          check();
          if (skip >= 10_000)
            throw new Error("Work item revision limit reached");
          const page = await this.http.request<{ value: RawRevision[] }>(
            "/" +
              encodeURIComponent(this.project.id) +
              "/_apis/wit/workitems/" +
              id +
              "/revisions?$top=200&$skip=" +
              skip,
          );
          check();
          if (!page.value.length && skip === 0)
            throw new Error("Work item history is unavailable");
          fetched += page.value.length;
          if (fetched > 50_000)
            throw new Error("Report revision limit reached");
          history.push(
            ...page.value.map((value) =>
              mapRevision({ ...value, id }, sprint, fields.values, names),
            ),
          );
          if (page.value.length < 200) break;
        }
        const visible = history.filter(
          (value) => Date.parse(value.changedAt) <= Date.parse(asOf),
        );
        if (!visible.some((value) => value.inScope)) return [];
        const before = visible
          .filter(
            (value) =>
              localDay(value.changedAt, settings.timeZone) < sprint.start,
          )
          .at(-1);
        return [
          ...(before ? [before] : []),
          ...visible.filter(
            (value) =>
              localDay(value.changedAt, settings.timeZone) >= sprint.start,
          ),
        ];
      });
      histories.set(id, promise);
      void promise.catch(() => {
        if (histories.get(id) === promise) histories.delete(id);
      });
      return promise;
    };
    const readCandidates = (identity?: string): Promise<number[]> => {
      const key = identity ?? "";
      const cached = queries.get(key);
      if (cached) return cached;
      const promise = limited(async () => {
        const query = await this.http.request<{ workItems: { id: number }[] }>(
          "/" +
            encodeURIComponent(this.project.id) +
            "/_apis/wit/wiql?$top=1001&timePrecision=true",
          { query: candidateQuery(this.project.name, sprint, identity) },
        );
        check();
        const ids = [...new Set(query.workItems.map((value) => value.id))];
        for (const id of ids) candidates.add(id);
        if (query.workItems.length > 1000 || candidates.size > 1000)
          throw new Error(
            "Too many work items. The report is limited to 1000 candidates; no partial totals are shown.",
          );
        return ids;
      });
      queries.set(key, promise);
      void promise.catch(() => {
        if (queries.get(key) === promise) queries.delete(key);
      });
      return promise;
    };
    const loadRevisions = async (identity?: string) => {
      check();
      const ids = await readCandidates(identity);
      const pages: Revision[][] = [];
      let next = 0,
        failed = false;
      // Queue only a small window per member so a large first member cannot
      // put hundreds of histories ahead of another visible member's requests.
      const worker = async () => {
        while (next < ids.length && !failed) {
          check();
          const index = next++;
          try {
            pages[index] = await readHistory(ids[index]!);
          } catch (error) {
            failed = true;
            throw error;
          }
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(4, ids.length) }, worker),
      );
      check();
      return pages.flat();
    };
    return {
      data,
      signal,
      dispose: () => controller.abort(),
      loadAll: async (): Promise<PulseData> => ({
        ...data,
        revisions: await loadRevisions(),
      }),
      loadMember: (id: string): Promise<PulseData> => {
        check();
        if (!members.has(id))
          return Promise.reject(new Error("Invalid capacity member"));
        const cached = memberLoads.get(id);
        if (cached) return cached;
        // Never query an ambiguous display name. Older hosts lacking uniqueName
        // retain the broad candidate query and share the resulting histories.
        const identity = capacity.teamMembers.find(
          (member) => member.teamMember.id === id,
        )?.teamMember.uniqueName;
        const promise = loadRevisions(identity).then((revisions) => ({
          ...data,
          members: new Map([[id, members.get(id)!]]),
          revisions,
        }));
        memberLoads.set(id, promise);
        void promise.catch(() => {
          if (memberLoads.get(id) === promise) memberLoads.delete(id);
        });
        return promise;
      },
    };
  }
}
