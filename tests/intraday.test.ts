import { expect, it } from "vitest";
import { buildBurndowns } from "../src/domain/burndown";
import {
  buildIntraday,
  hourlyCandles,
  intradayPath,
} from "../src/domain/intraday";
import {
  asOf,
  days,
  revisions,
  members,
  calendar,
  capacities,
} from "../src/data/demo";
import type { Revision } from "../src/domain/progress";

const input = {
  asOf,
  days,
  revisions,
  members,
  calendar,
  capacities,
  timeZone: "Asia/Tokyo",
};
const chart = (id: string) =>
  buildBurndowns(input).find((chart) => chart.memberId === id)!;
const series = (id: string, day: string) => {
  const member = chart(id);
  return buildIntraday(
    member,
    member.points.find((point) => point.day === day)!,
  );
};

it("preserves actual update times and the aggregate intraday balances", () => {
  const result = series("mina", "2026-12-14");
  expect(result.status).toBe("ready");
  expect(result.samples.map((sample) => sample.remaining)).toEqual([
    14, 18, 10, 15, 15,
  ]);
  expect(
    result.samples
      .filter((sample) => sample.kind === "change")
      .map((sample) => new Date(sample.at).toISOString()),
  ).toEqual([
    "2026-12-14T03:00:00.000Z",
    "2026-12-14T06:00:00.000Z",
    "2026-12-14T09:00:00.000Z",
  ]);
  expect(new Date(result.start).toISOString()).toBe("2026-12-13T15:00:00.000Z");
  expect(new Date(result.end).toISOString()).toBe("2026-12-14T15:00:00.000Z");
});
it("keeps lower-wick changes in their correct chronological order", () => {
  expect(
    series("aki", "2026-12-14").samples.map((sample) => sample.remaining),
  ).toEqual([5, 1, 3, 3]);
});
it("tracks aggregate member balances across multiple Tasks and transferred work", () => {
  const result = series("mina", "2026-12-16");
  expect(result.samples.map((sample) => sample.remaining)).toEqual([
    14, 16, 15, 11, 11,
  ]);
  const transfer = series("mina", "2026-12-15").samples.find(
    (sample) => sample.change?.kind === "transfer-in",
  );
  expect(transfer).toMatchObject({
    remaining: 18,
    change: { id: 106, kind: "transfer-in", delta: 3 },
  });
});
it("stops today's observed history at the cutoff while preserving the full date axis", () => {
  const result = series("aki", "2026-12-16");
  expect(new Date(result.observedEnd).toISOString()).toBe(
    "2026-12-16T09:00:00.000Z",
  );
  expect(result.samples.at(-1)!.at).toBe(result.observedEnd);
  expect(result.observedEnd).toBeLessThan(result.end);
});
it("has no actual series for future or unavailable days", () => {
  expect(series("aki", "2026-12-17")).toMatchObject({
    status: "future",
    samples: [],
  });
  const member = buildBurndowns({
    ...input,
    unavailableDays: ["2026-12-14"],
  })[0]!;
  expect(buildIntraday(member, member.points[8]!)).toMatchObject({
    status: "unavailable",
    samples: [],
  });
});
it("uses a flat line for known days without changes instead of confusing them with missing data", () => {
  const result = series("aki", "2026-12-12");
  expect(result.status).toBe("ready");
  expect(result.samples.map((sample) => sample.remaining)).toEqual([5, 5]);
});
it("recovers a known aggregate after unknown values without inventing the earlier interval", () => {
  const member = chart("sora");
  const result = buildIntraday(member, member.points[2]!);
  expect(result.status).toBe("partial");
  expect(result.samples.map((sample) => sample.remaining)).toEqual([
    null,
    6,
    6,
  ]);
  expect(
    intradayPath(
      result.samples,
      (at) => at,
      (value) => value,
    ).match(/M/g),
  ).toHaveLength(1);
});
it("breaks unknown intraday intervals and resumes at the newly known balance", () => {
  const base: Revision = {
    id: 1,
    revision: 1,
    changedAt: "2026-12-06T10:00:00+09:00",
    assigneeId: "aki",
    inScope: true,
    remaining: 10,
    completed: 0,
  };
  const member = buildBurndowns({
    ...input,
    revisions: [
      base,
      {
        ...base,
        revision: 2,
        changedAt: "2026-12-14T10:00:00+09:00",
        remaining: null,
      },
      {
        ...base,
        revision: 3,
        changedAt: "2026-12-14T12:00:00+09:00",
        remaining: 8,
      },
    ],
  })[0]!;
  const result = buildIntraday(member, member.points[8]!);
  expect(result.status).toBe("partial");
  expect(result.samples.map((sample) => sample.remaining)).toEqual([
    10,
    null,
    8,
    8,
  ]);
  expect(
    intradayPath(
      result.samples,
      (at) => at,
      (value) => value,
    ).match(/M/g),
  ).toHaveLength(2);
});
it("holds the previous state until the update instant rather than interpolating", () => {
  expect(
    intradayPath(
      [
        { at: 0, remaining: 10, kind: "opening" },
        { at: 12, remaining: 6, kind: "change" },
        { at: 24, remaining: 6, kind: "closing" },
      ],
      (at) => at,
      (value) => value,
    ),
  ).toBe("M0,10 H12 V6 H24 V6");
});
it("preserves separate revisions recorded at the same instant", () => {
  const base: Revision = {
    id: 1,
    revision: 1,
    changedAt: "2026-12-06T10:00:00+09:00",
    assigneeId: "aki",
    inScope: true,
    remaining: 4,
    completed: 0,
  };
  const member = buildBurndowns({
    ...input,
    revisions: [
      base,
      { ...base, id: 2 },
      {
        ...base,
        revision: 2,
        changedAt: "2026-12-14T12:00:00+09:00",
        remaining: 2,
      },
      {
        ...base,
        id: 2,
        revision: 2,
        changedAt: "2026-12-14T12:00:00+09:00",
        remaining: 1,
      },
    ],
  })[0]!;
  expect(
    buildIntraday(member, member.points[8]!).samples.map(
      (sample) => sample.remaining,
    ),
  ).toEqual([8, 6, 3, 3]);
});
it("uses actual local day boundaries on both DST transitions", () => {
  for (const [day, hours] of [
    ["2026-03-08", 23],
    ["2026-11-01", 25],
  ] as const) {
    const member = buildBurndowns({
      ...input,
      revisions: [],
      days: [day],
      timeZone: "America/New_York",
      asOf: `${day}T23:30:00-05:00`,
    })[0]!;
    const result = buildIntraday(member, member.points[1]!);
    expect((result.end - result.start) / 3_600_000).toBe(hours);
  }
});
it("rejects an observation outside the selected date and inconsistent closing balances", () => {
  const member = chart("aki"),
    point = member.points[8]!;
  expect(() =>
    buildIntraday(member, {
      ...point,
      intraday: [{ ...point.intraday[0]!, at: "2026-12-15T12:00:00+09:00" }],
    }),
  ).toThrow("outside");
  expect(() => buildIntraday(member, { ...point, remaining: 100 })).toThrow(
    "does not reconcile",
  );
});

it("assigns exact-hour updates to the new hourly candle, once", () => {
  const result = series("mina", "2026-12-14"),
    candles = hourlyCandles(result);
  expect(candles).toHaveLength(24);
  expect(candles[11]).toMatchObject({ open: 14, close: 14, direction: "flat" });
  expect(candles[12]).toMatchObject({
    open: 14,
    high: 18,
    low: 14,
    close: 18,
    direction: "increase",
  });
  expect(candles[15]).toMatchObject({
    open: 18,
    high: 18,
    low: 10,
    close: 10,
    direction: "decrease",
  });
  expect(candles[18]).toMatchObject({ open: 10, high: 15, low: 10, close: 15 });
  expect(candles[23]!.close).toBe(result.samples.at(-1)!.remaining);
});
it("captures both wicks when multiple changes occur within the same hour", () => {
  const base: Revision = {
    id: 1,
    revision: 1,
    changedAt: "2026-12-06T10:00:00+09:00",
    assigneeId: "aki",
    inScope: true,
    remaining: 10,
    completed: 0,
  };
  const member = buildBurndowns({
    ...input,
    revisions: [
      base,
      {
        ...base,
        revision: 2,
        changedAt: "2026-12-14T10:15:00+09:00",
        remaining: 16,
      },
      {
        ...base,
        revision: 3,
        changedAt: "2026-12-14T10:30:00+09:00",
        remaining: 6,
      },
      {
        ...base,
        revision: 4,
        changedAt: "2026-12-14T10:45:00+09:00",
        remaining: 12,
      },
    ],
  })[0]!;
  const candles = hourlyCandles(buildIntraday(member, member.points[8]!));
  expect(candles[10]).toMatchObject({
    open: 10,
    high: 16,
    low: 6,
    close: 12,
    known: true,
  });
  expect(candles[11]).toMatchObject({
    open: 12,
    high: 12,
    low: 12,
    close: 12,
    direction: "flat",
  });
});
it("marks the current hour partial without inventing future hours", () => {
  const result = series("mina", "2026-12-16"),
    candles = hourlyCandles(result);
  expect(candles).toHaveLength(19);
  expect(candles.at(-1)).toMatchObject({
    observedEnd: result.observedEnd,
    partial: true,
    open: 15,
    close: 11,
  });
  expect(candles.at(-1)!.start).toBe(result.observedEnd);
  expect(candles.every((candle) => candle.start <= result.observedEnd)).toBe(
    true,
  );
});
it("does not fabricate hourly ranges for unknown values and recovers later known hours", () => {
  const result = series("sora", "2026-12-08"),
    candles = hourlyCandles(result);
  expect(candles[9]).toMatchObject({
    known: false,
    high: null,
    low: null,
    close: null,
  });
  expect(candles[10]).toMatchObject({
    known: false,
    open: null,
    high: null,
    low: null,
    close: 6,
  });
  expect(candles[11]).toMatchObject({
    known: true,
    open: 6,
    high: 6,
    low: 6,
    close: 6,
  });
});
it("renders unchanged hours as doji data and keeps future/unavailable series empty", () => {
  expect(
    hourlyCandles(series("aki", "2026-12-12")).every(
      (candle) =>
        candle.direction === "flat" && candle.open === 5 && candle.close === 5,
    ),
  ).toBe(true);
  expect(hourlyCandles(series("aki", "2026-12-17"))).toEqual([]);
});
it("keeps the actual hour count across DST changes", () => {
  for (const [day, count] of [
    ["2026-03-08", 23],
    ["2026-11-01", 25],
  ] as const) {
    const member = buildBurndowns({
      ...input,
      revisions: [],
      days: [day],
      timeZone: "America/New_York",
      asOf: `${day}T23:59:59-05:00`,
    })[0]!;
    expect(
      hourlyCandles(buildIntraday(member, member.points[1]!)),
    ).toHaveLength(count);
  }
});
