import { t } from "../i18n";
import type { MemberBurndown } from "../domain/burndown";
import {
  dailyAssessments,
  type DailyAssessment,
  type DailyStatus,
} from "../domain/daily-assessment";
import { formatNumber } from "../domain/report";
import { signedNumber } from "../domain/movement";
import { responsivePlot } from "./responsive-plot";
import { openIntraday } from "./intraday";

const NS = "http://www.w3.org/2000/svg";
const labels: Record<DailyStatus, string> = {
  met: "到達",
  short: "不足",
  partial: "途中",
  off: "対象外",
  unknown: "不明",
  future: "未集計",
};
function describe(value: DailyAssessment, unit: string) {
  const state = t(labels[value.status]);
  if (value.status === "future") return `${value.point.day} · ${state}`;
  return `${value.point.day} · ${state}\n${t("残作業の減少量 {value} / Capacity {capacity} {unit}", { value: formatNumber(value.reduction), capacity: formatNumber(value.capacity), unit })}\n${t("キャパシティ比 {value}", { value: formatNumber(value.percent, true) })}\n${t("キャパシティとの差 {value} {unit}", { value: signedNumber(value.difference), unit })}`;
}
function svg(
  tag: string,
  attrs: Record<string, number | string>,
  text?: string,
) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs))
    node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}
export function dailyRange(charts: readonly MemberBurndown[]) {
  const values = charts.flatMap((chart) =>
    dailyAssessments(chart).flatMap((v) =>
      v.percent === null ? [] : [v.percent],
    ),
  );
  const min = Math.floor(Math.min(0, ...values) / 50) * 50;
  const max = Math.ceil(Math.max(125, ...values) / 50) * 50;
  return { min, max };
}

export function dailyAssessmentView(
  chart: MemberBurndown,
  unit: string,
  compact = false,
  range = dailyRange([chart]),
): HTMLElement {
  const values = dailyAssessments(chart);
  const section = document.createElement("section");
  section.className = compact ? "daily-strip" : "daily-assessment";
  section.setAttribute(
    "aria-label",
    t("{name}の日別キャパシティ判定", { name: chart.name }),
  );
  if (compact) {
    const symbols: Record<DailyStatus, string> = {
      met: "✓",
      short: "−",
      partial: "·",
      off: "—",
      unknown: "?",
      future: "",
    };
    for (const [i, value] of values.entries()) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `daily-cell daily-${value.status}`;
      button.dataset.day = value.point.day;
      button.dataset.status = value.status;
      button.textContent = symbols[value.status];
      button.title = describe(value, unit);
      button.setAttribute("aria-label", button.title);
      button.disabled = value.status === "future";
      // Same day-cell boundaries as the upper plot; leave its starting baseline empty.
      button.style.left = `calc(10px + (100% - 20px) * ${(i + 0.5) / values.length})`;
      button.style.right = `calc(10px + (100% - 20px) * ${Math.max(0, values.length - i - 1.5) / values.length})`;
      button.onclick = () => openIntraday(chart, value.point, button, unit);
      section.append(button);
    }
    return section;
  }
  const heading = document.createElement("h3");
  heading.textContent = t("日別の残作業減少量とキャパシティ");
  const note = document.createElement("p");
  note.className = "daily-note";
  note.textContent = t(
    "100%＝当日のキャパシティ。日別判定・繰越なし。当日は途中表示。",
  );
  section.append(
    heading,
    note,
    responsivePlot((width, height) => {
      const host = document.createElement("div");
      const drawing = svg("svg", {
        viewBox: `0 0 ${width} ${height}`,
        role: "group",
        "aria-label": heading.textContent!,
      });
      const left = 48,
        right = width - 24,
        top = 24,
        bottom = height - 48;
      const y = (v: number) =>
        bottom - ((v - range.min) / (range.max - range.min)) * (bottom - top);
      const step = (right - left) / Math.max(1, values.length);
      const barWidth = Math.max(1, Math.min(30, step * 0.7));
      const tickStep = Math.max(
        50,
        Math.ceil((range.max - range.min) / 4 / 50) * 50,
      );
      const ticks = new Set([range.min, range.max, 0, 100]);
      for (let tick = range.min; tick <= range.max; tick += tickStep)
        ticks.add(tick);
      for (const tick of [...ticks].sort((a, b) => a - b)) {
        drawing.append(
          svg("line", {
            x1: left,
            x2: right,
            y1: y(tick),
            y2: y(tick),
            class: "chart-gridline",
          }),
        );
        drawing.append(
          svg(
            "text",
            {
              x: left - 6,
              y: y(tick) + 3,
              "text-anchor": "end",
              class: "daily-axis",
            },
            `${tick}%`,
          ),
        );
      }
      drawing.append(
        svg("line", {
          x1: left,
          x2: right,
          y1: y(100),
          y2: y(100),
          class: "daily-target",
          "data-target": "100",
        }),
      );
      const labelIndices = new Set<number>();
      const currentIndex = values.findIndex(
        (value) => value.status === "partial",
      );
      for (const index of [
        currentIndex,
        0,
        values.length - 1,
        ...values.map((_, i) => i),
      ]) {
        if (index < 0) continue;
        if (
          [...labelIndices].every(
            (other) => Math.abs(index - other) * step >= 56,
          )
        )
          labelIndices.add(index);
      }
      for (const [i, value] of values.entries()) {
        const x = left + (i + 1) * step;
        const group = svg("g", {
          class: `daily-column daily-${value.status}`,
          "data-day": value.point.day,
          "data-status": value.status,
          "aria-label": describe(value, unit),
        });
        group.append(svg("title", {}, describe(value, unit)));
        if (value.point.dayOff)
          group.append(
            svg("rect", {
              x: x - step / 2,
              y: top,
              width: Math.min(step, right - x + step / 2),
              height: bottom - top,
              class: "day-off-region",
            }),
          );
        if (
          value.capacity !== null &&
          value.capacity > 0 &&
          value.status !== "future"
        )
          group.append(
            svg("rect", {
              x: x - barWidth / 2,
              y: y(100),
              width: barWidth,
              height: y(0) - y(100),
              class: "daily-capacity-frame",
            }),
          );
        if (value.percent !== null) {
          group.append(
            svg("rect", {
              x: x - barWidth / 2,
              y: Math.min(y(value.percent), y(0)),
              width: barWidth,
              height: Math.max(1, Math.abs(y(value.percent) - y(0))),
              class: "daily-actual",
              "data-percent": value.percent,
            }),
          );
          if (step >= 29) {
            group.append(
              svg(
                "text",
                {
                  x,
                  y: Math.max(12, Math.min(y(value.percent), y(0)) - 5),
                  "text-anchor": "middle",
                  class: "daily-value",
                },
                `${Number(formatNumber(value.reduction))}/${Number(formatNumber(value.capacity))}`,
              ),
            );
          }
        }
        if (value.percent === null && value.status !== "future") {
          group.append(
            svg(
              "text",
              { x, y: y(0) - 6, "text-anchor": "middle", class: "daily-value" },
              value.status === "off" ? "—" : "?",
            ),
          );
        }
        if (value.status !== "future") {
          group.setAttribute("tabindex", "0");
          group.setAttribute("role", "button");
          group.append(
            svg("rect", {
              x: Math.max(left, x - step / 2),
              y: top,
              width: Math.min(step, right - x + step / 2),
              height: bottom - top,
              class: "daily-hit",
            }),
          );
          group.addEventListener("click", () =>
            openIntraday(chart, value.point, group, unit),
          );
          group.addEventListener("keydown", (event) => {
            const key = (event as KeyboardEvent).key;
            if (key === "Enter" || key === " ") {
              event.preventDefault();
              openIntraday(chart, value.point, group, unit);
            }
          });
        }
        if (labelIndices.has(i)) {
          group.append(
            svg(
              "text",
              {
                x,
                y: bottom + 16,
                "text-anchor": "middle",
                class: "daily-axis",
              },
              value.point.day.slice(5).replace("-", "/"),
            ),
          );
          const difference =
            value.status === "partial"
              ? t("途中")
              : value.status === "off"
                ? t("対象外")
                : value.status === "future"
                  ? ""
                  : `${signedNumber(value.difference)} ${unit}`;
          group.append(
            svg(
              "text",
              {
                x,
                y: bottom + 32,
                "text-anchor": "middle",
                class: "daily-axis",
              },
              difference,
            ),
          );
        }
        drawing.append(group);
      }
      host.append(drawing);
      return host;
    }, "daily-plot-host"),
  );
  const key = document.createElement("p");
  key.className = "daily-key";
  for (const status of ["met", "short", "partial"] as const) {
    const entry = document.createElement("span");
    entry.className = `legend-item daily-${status}`;
    const swatch = document.createElement("span");
    swatch.className = "daily-key-swatch";
    swatch.setAttribute("aria-hidden", "true");
    entry.append(swatch, document.createTextNode(t(labels[status])));
    key.append(entry);
  }
  const explanation = document.createElement("p");
  explanation.className = "daily-note";
  explanation.textContent = t(
    "棒＝残作業の減少量／Capacity、日付下＝キャパシティとの差（{unit}）。",
    {
      unit,
    },
  );
  section.append(key, explanation);
  return section;
}
