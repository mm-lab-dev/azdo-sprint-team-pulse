import { expect, it } from "vitest";
import { HubPreferences, initialSprint } from "../src/features/hub-preferences";

const scope = { hostId: "host", projectId: "project", userId: "user" };
function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    values,
  };
}
it("isolates preferences by host/project/user/team and retains exclusions when a member leaves the selected Sprint", () => {
  const saved = storage();
  const preferences = new HubPreferences(scope, () => saved);
  const filters = {
    ...preferences.read("a"),
    excludedMembers: ["old-member"],
    display: "table" as const,
    idealCapacityPercent: 65,
  };
  preferences.save("a", filters);
  expect(new HubPreferences(scope, () => saved).read("a")).toEqual(filters);
  expect(preferences.read("b").excludedMembers).toEqual([]);
  for (const change of [
    { hostId: "other" },
    { projectId: "other" },
    { userId: "other" },
  ])
    expect(
      new HubPreferences({ ...scope, ...change }, () => saved).read("a")
        .excludedMembers,
    ).toEqual([]);
  const returned = preferences.read("a");
  returned.excludedMembers.push("mutated");
  expect(preferences.read("a").excludedMembers).toEqual(["old-member"]);
});
it("keeps team preferences in memory when browser storage is blocked", () => {
  const blocked = () => {
    throw new Error("Blocked");
  };
  const preferences = new HubPreferences(scope, blocked);
  preferences.save("a", { ...preferences.read("a"), excludedMembers: ["a"] });
  expect(preferences.read("b").excludedMembers).toEqual([]);
  expect(preferences.read("a").excludedMembers).toEqual(["a"]);
});
it("falls back to defaults for malformed persisted filters and invalid time zones", () => {
  for (const raw of [
    "broken",
    JSON.stringify({ version: 1, excludedMembers: [null] }),
    JSON.stringify({
      version: 1,
      excludedMembers: [],
      timeZone: "invalid-zone",
    }),
  ]) {
    const preferences = new HubPreferences(scope, () => ({
      getItem: () => raw,
      setItem: () => {},
    }));
    expect(preferences.read("a")).toMatchObject({
      excludedMembers: [],
      timeZone: "Asia/Tokyo",
      display: "chart",
    });
  }
});
it("selects the current, next or last Sprint chronologically, independent of API ordering", () => {
  const sprint = (id: string, start: string, finish: string) => ({
    id,
    name: id,
    path: `Project\\${id}`,
    start,
    finish,
  });
  const choices = [
    sprint("next", "2026-12-21", "2027-01-03"),
    sprint("past", "2026-11-23", "2026-12-06"),
    sprint("current", "2026-12-07", "2026-12-20"),
  ];
  expect(initialSprint(choices, "2026-12-10")).toBe("current");
  expect(initialSprint(choices, "2026-11-01")).toBe("past");
  expect(initialSprint(choices, "2027-02-01")).toBe("next");
  expect(initialSprint([], "2026-12-10")).toBe("");
});
