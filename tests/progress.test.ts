import { describe, expect, it } from "vitest";
import { localDay, summarize, type Revision } from "../src/domain/progress";

const day = "2026-12-07";
const initial: Revision = {
  id: 1,
  revision: 1,
  changedAt: "2026-12-06T12:00:00Z",
  assigneeId: "a",
  inScope: true,
  remaining: 8,
  completed: 0,
};
const revision = (patch: Partial<Revision>): Revision => ({
  ...initial,
  revision: 2,
  changedAt: "2026-12-07T08:00:00Z",
  ...patch,
});
const report = (values: Revision[]) => summarize(values, [day], "Asia/Tokyo");

describe("daily progress", () => {
  it("carries forward the baseline on days without updates", () => {
    expect(report([initial])[0]).toMatchObject({
      remaining: 8,
      added: 0,
      reduced: 0,
      completedDelta: 0,
    });
  });
  it("keeps end-of-day remaining separate from reductions and completed work", () => {
    expect(
      report([initial, revision({ remaining: 5, completed: 2 })])[0],
    ).toMatchObject({ remaining: 5, reduced: 3, completedDelta: 2 });
  });
  it("retains increases and decreases within the same day", () => {
    expect(
      report([
        initial,
        revision({ remaining: 12 }),
        revision({
          revision: 3,
          changedAt: "2026-12-07T09:00:00Z",
          remaining: 6,
        }),
      ])[0],
    ).toMatchObject({ remaining: 6, added: 4, reduced: 6 });
  });
  it("does not count reassignment as delivered work", () => {
    expect(
      report([
        initial,
        revision({ assigneeId: "b", remaining: 3, completed: 5 }),
      ]),
    ).toEqual([
      expect.objectContaining({
        day,
        assigneeId: "b",
        remaining: 3,
        missingRemaining: 0,
        added: 0,
        reduced: 0,
        completedDelta: 0,
      }),
    ]);
  });
  it("preserves work before a same-day transfer against the previous owner", () => {
    const result = report([
      initial,
      revision({ remaining: 5, completed: 3 }),
      revision({
        revision: 3,
        changedAt: "2026-12-07T09:00:00Z",
        assigneeId: "b",
        remaining: 5,
        completed: 3,
      }),
    ]);
    expect(result.find((row) => row.assigneeId === "a")).toMatchObject({
      remaining: null,
      reduced: 3,
      completedDelta: 3,
    });
    expect(result.find((row) => row.assigneeId === "b")).toMatchObject({
      remaining: 5,
      reduced: 0,
    });
  });
  it("excludes items moved out of scope without creating artificial reductions", () => {
    expect(
      report([initial, revision({ inScope: false, remaining: 0 })]),
    ).toEqual([]);
  });
  it("does not treat newly created items as completed or reduced effort", () => {
    expect(report([revision({ remaining: 4, completed: 2 })])[0]).toMatchObject(
      { remaining: 4, reduced: 0, completedDelta: 0 },
    );
  });
  it("keeps missing values distinct from zero", () => {
    expect(report([{ ...initial, remaining: null }])[0]).toMatchObject({
      remaining: null,
      missingRemaining: 1,
    });
    expect(report([{ ...initial, remaining: 0 }])[0]).toMatchObject({
      remaining: 0,
      missingRemaining: 0,
    });
  });
  it("keeps negative completed-work corrections", () => {
    expect(
      report([{ ...initial, completed: 5 }, revision({ completed: 3 })])[0]
        ?.completedDelta,
    ).toBe(-2);
  });
  it("uses the configured timezone at the day boundary", () => {
    expect(localDay("2026-12-07T15:00:00Z", "Asia/Tokyo")).toBe("2026-12-08");
    expect(
      report([
        initial,
        revision({ changedAt: "2026-12-07T15:00:00Z", remaining: 0 }),
      ])[0]?.remaining,
    ).toBe(8);
  });
  it("ignores future updates and accepts unsorted input", () => {
    expect(
      report([
        revision({ changedAt: "2026-12-08T08:00:00Z", remaining: 0 }),
        initial,
      ])[0]?.remaining,
    ).toBe(8);
  });
  it("rejects duplicate revisions and timestamps without timezone", () => {
    expect(() => report([initial, initial])).toThrow("Duplicate revision");
    expect(() =>
      report([{ ...initial, changedAt: "2026-12-06T12:00:00" }]),
    ).toThrow("UTC offset");
  });
  it("does not carry the last balance into future report days", () => {
    const result = summarize(
      [initial],
      [day, "2026-12-08"],
      "Asia/Tokyo",
      "2026-12-07T12:00:00Z",
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.day).toBe(day);
  });
  it("excludes revisions later than the same-day cutoff", () => {
    const result = summarize(
      [initial, revision({ remaining: 0 })],
      [day],
      "Asia/Tokyo",
      "2026-12-07T07:00:00Z",
    );
    expect(result[0]?.remaining).toBe(8);
  });
  it("marks null-to-value changes as incomplete rather than inventing a delta", () => {
    expect(
      report([
        { ...initial, remaining: null, completed: null },
        revision({ remaining: 5, completed: 3 }),
      ])[0],
    ).toMatchObject({
      incompleteRemainingDelta: true,
      incompleteCompletedDelta: true,
    });
  });
  it("marks partial totals as incomplete", () => {
    const result = report([
      initial,
      { ...initial, id: 2, remaining: null, completed: null },
    ]);
    expect(result[0]).toMatchObject({
      remaining: 8,
      missingRemaining: 1,
      incompleteRemainingDelta: true,
      incompleteCompletedDelta: true,
    });
  });
  it("rejects gaps and reversed revision chronology", () => {
    expect(() => report([initial, revision({ revision: 3 })])).toThrow(
      "Non-contiguous",
    );
    expect(() =>
      report([initial, revision({ changedAt: "2026-12-05T08:00:00Z" })]),
    ).toThrow("out-of-order");
  });
  it("rejects invalid dates, duplicate days and invalid cutoff", () => {
    expect(() => summarize([], ["2026-02-30"], "Asia/Tokyo")).toThrow(
      "Invalid report day",
    );
    expect(() => summarize([], [day, day], "Asia/Tokyo")).toThrow(
      "Duplicate report day",
    );
    expect(() => summarize([], [day], "Asia/Tokyo", "invalid")).toThrow(
      "Cutoff",
    );
  });
});
