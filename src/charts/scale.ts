import type { MemberBurndown } from "../domain/burndown";
import { dailyMovement } from "../domain/movement";
import { dailyCandle, type GraphStyle } from "../domain/candle";

export interface ChartScale {
  min: number;
  max: number;
  ticks: number[];
}

/** One effort axis for remaining stock and positive/negative daily movements. */
export function combinedScale(
  charts: readonly MemberBurndown[],
  style: GraphStyle = "combined",
): ChartScale {
  const values = charts.flatMap((chart) =>
    chart.points.flatMap((point) => {
      const movement = dailyMovement(point).total;
      const candle = style === "candle" ? dailyCandle(point) : null;
      return [
        point.remaining,
        point.ideal,
        point.remainingCapacity,
        ...(style === "candle"
          ? [candle?.high ?? null, candle?.low ?? null, candle?.open ?? null]
          : [
              movement.added,
              movement.reduced === null ? null : -movement.reduced,
            ]),
      ].filter((value): value is number => value !== null);
    }),
  );
  const low = Math.min(0, ...values),
    high = Math.max(1, ...values);
  const target = (high - low) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step =
    [1, 2, 5, 10].find((value) => value * magnitude >= target)! * magnitude;
  const min = Math.floor(low / step) * step,
    max = Math.ceil(high / step) * step;
  const ticks = Array.from(
    { length: Math.round((max - min) / step) + 1 },
    (_, index) => Number((min + index * step).toPrecision(12)),
  );
  return { min, max, ticks };
}
