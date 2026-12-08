import { t } from "../i18n";
import {
  isScopeMarker,
  type BurndownPoint,
  type MemberBurndown,
} from "../domain/burndown";
import { formatNumber } from "../domain/report";
import { dailyMovement, movementPair, signedNumber } from "../domain/movement";
import { combinedScale, type ChartScale } from "./scale";
import { dailyCandle, type GraphStyle } from "../domain/candle";
import { responsivePlot } from "./responsive-plot";
import { openIntraday } from "./intraday";
import { changeNames as names } from "./change-labels";
import { capacityComparison } from "../domain/capacity-comparison";
import { dailyAssessmentView, dailyRange } from "./daily-assessment";

const NS = "http://www.w3.org/2000/svg";
function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  text?: string,
) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs))
    node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}
function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text?: string,
) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function describe(point: BurndownPoint, unit: string): string {
  const title = point.baseline ? t("開始時（初日より前の状態）") : point.day;
  if (point.status === "future")
    return `${title}\n${t("未来日のため実績はありません。")}\nCap: ${formatNumber(point.capacity)} ${unit}\n${t("理想残作業: {value} {unit}", { value: formatNumber(point.ideal), unit })}`;
  if (point.status === "missing")
    return `${title}\n${t("未入力・未取得を含むため残作業を確定できません。")}`;
  const lines = [
    title,
    t("残作業: {value} {unit}", { value: formatNumber(point.remaining), unit }),
    t("理想残作業: {value} {unit}", { value: formatNumber(point.ideal), unit }),
  ];
  if (!point.baseline) {
    const movement = dailyMovement(point);
    lines.push(
      t("前日残作業: {value} {unit}", {
        value: formatNumber(point.openingRemaining),
        unit,
      }),
    );
    const candle = dailyCandle(point);
    lines.push(
      candle
        ? t("日中最大: {high} / 日中最小: {low} {unit}", {
            high: formatNumber(candle.high),
            low: formatNumber(candle.low),
            unit,
          })
        : t("開始値・日中範囲が不明（最終残量のみ表示）"),
    );
    lines.push(
      t("全増減: {pair}（差引 {net}）{unit}", {
        pair: movementPair(movement.total),
        net: signedNumber(movement.total.net),
        unit,
      }),
    );
    lines.push(
      t("内訳・残作業更新: {pair}", { pair: movementPair(movement.updates) }),
    );
    lines.push(
      t("内訳・追加／移管等: {pair}", { pair: movementPair(movement.scope) }),
    );
    lines.push(`Cap: ${formatNumber(point.capacity)} ${unit}`);
  }
  for (const change of point.changes) {
    lines.push(
      `#${change.id} ${t(names[change.kind])}: ${change.delta === null ? t("不明") : (change.delta > 0 ? "+" : "") + formatNumber(change.delta)} ${unit}`,
    );
  }
  return lines.join("\n");
}

function plot(
  chart: MemberBurndown,
  scale: ChartScale,
  unit: string,
  compact: boolean,
  style: GraphStyle,
): HTMLElement {
  return responsivePlot(
    (width, height) =>
      drawPlot(chart, scale, unit, compact, style, {
        width,
        height: compact ? height : height - 140,
      }),
    compact ? "compact-plot-host" : "full-plot-host",
  );
}

function drawPlot(
  chart: MemberBurndown,
  scale: ChartScale,
  unit: string,
  compact: boolean,
  style: GraphStyle,
  size = { width: 440, height: 280 },
): HTMLElement {
  const { min, max } = scale;
  const container = element(
    "div",
    compact ? "burndown-plot compact-plot" : "burndown-plot",
  );
  const drawing = svg("svg", {
    viewBox: `0 0 ${size.width} ${size.height}`,
    role: "group",
    "aria-label": t("{name}の残作業と日別増減を重ねたグラフ（{unit}）", {
      name: chart.name,
      unit,
    }),
  });
  drawing.append(
    svg(
      "title",
      {},
      `${chart.name}: ${style === "candle" ? t("胴体：前日→最終 / ヒゲ：日中最大・最小 / 青線：最終残量 / 破線：理想線。＋／−合計は内訳に表示。") : t("実線：残作業 / 破線：理想線 / 棒：0からの増加・減少（追加・移管等は淡色・点線）。同じ工数目盛で表示。")}`,
    ),
  );
  const left = compact ? 10 : 48,
    right = size.width - (compact ? 10 : 24),
    top = compact ? 4 : 28,
    bottom = size.height - (compact ? 4 : 42);
  const firstDate = Date.parse(`${chart.points[0]!.day}T00:00:00Z`);
  const lastDate = Date.parse(`${chart.points.at(-1)!.day}T00:00:00Z`);
  const x = (point: BurndownPoint) =>
    left +
    ((Date.parse(`${point.day}T00:00:00Z`) - firstDate) /
      Math.max(1, lastDate - firstDate)) *
      (right - left);
  const y = (value: number) =>
    bottom - ((value - min) / (max - min)) * (bottom - top);
  const firstFuture = chart.points.findIndex(
    (point) => point.status === "future",
  );
  if (firstFuture >= 0) {
    const boundary =
      firstFuture === 0
        ? left
        : (x(chart.points[firstFuture - 1]!) + x(chart.points[firstFuture]!)) /
          2;
    drawing.append(
      svg("rect", {
        x: boundary,
        y: top,
        width: right - boundary,
        height: bottom - top,
        class: "future-region",
      }),
    );
  }
  if (!compact)
    drawing.append(
      svg(
        "text",
        { x: left, y: 17, class: "axis-label" },
        `${style === "candle" ? t("残作業") : t("残作業・当日増減")} (${unit})`,
      ),
    );
  for (const [index, point] of chart.points.entries()) {
    if (!point.dayOff || point.baseline) continue;
    const from =
      index === 0 ? left : (x(chart.points[index - 1]!) + x(point)) / 2;
    const to =
      index === chart.points.length - 1
        ? right
        : (x(point) + x(chart.points[index + 1]!)) / 2;
    const region = svg("rect", {
      x: from,
      y: top,
      width: to - from,
      height: bottom - top,
      class: "day-off-region",
      "data-day-off": point.day,
    });
    region.append(svg("title", {}, t("{day}：Day Off", { day: point.day })));
    drawing.append(region);
  }
  for (const value of scale.ticks) {
    drawing.append(
      svg("line", {
        x1: left,
        x2: right,
        y1: y(value),
        y2: y(value),
        class: "chart-gridline",
      }),
    );
    if (!compact)
      drawing.append(
        svg(
          "text",
          {
            x: left - 8,
            y: y(value) + 4,
            "text-anchor": "end",
            class: "axis-label",
          },
          String(Math.round(value * 10) / 10),
        ),
      );
  }
  let lastLabelX = -Infinity;
  for (const [index, point] of chart.points.entries()) {
    if (
      !compact &&
      (index === 0 ||
        index === chart.points.length - 1 ||
        (x(point) - lastLabelX >= 56 && right - x(point) >= 56))
    ) {
      lastLabelX = x(point);
      drawing.append(
        svg(
          "text",
          {
            x: x(point),
            y: bottom + 24,
            "text-anchor": "middle",
            class: "axis-label",
            "data-axis": "date",
          },
          point.baseline ? t("開始") : point.day.slice(5).replace("-", "/"),
        ),
      );
    }
  }
  const path = (key: "ideal" | "remaining" | "remainingCapacity") => {
    let connected = false;
    return chart.points
      .map((point) => {
        const value = point[key];
        if (value === null) {
          connected = false;
          return "";
        }
        const command = `${connected ? "L" : "M"}${x(point)},${y(value)}`;
        connected = true;
        return command;
      })
      .join(" ");
  };
  drawing.append(
    svg("path", {
      d: path("remainingCapacity"),
      class: "capacity-line",
      "data-series": "capacity",
      "aria-label": t("Remaining Capacity（残りキャパシティ）"),
    }),
    svg("path", {
      d: path("ideal"),
      class: "ideal-line",
      "data-series": "ideal",
    }),
  );
  const actualLine = svg("path", {
    d: path("remaining"),
    class: "actual-line",
    "data-series": "actual",
  });
  const details = element("div", "chart-detail");
  details.setAttribute("role", "status");
  const latest =
    [...chart.points].reverse().find((point) => point.status !== "future") ??
    chart.points[0]!;
  details.textContent = describe(latest, unit);
  for (const point of chart.points) {
    const candle = style === "candle" ? dailyCandle(point) : null;
    const marker = point.changes.some(isScopeMarker);
    const pointY = point.remaining === null ? bottom : y(point.remaining);
    const group = svg("g", {
      tabindex: 0,
      role: "button",
      "aria-label": describe(point, unit),
      "data-day": point.day,
      "data-status": point.status,
      class: "chart-point",
    });
    group.append(svg("title", {}, describe(point, unit)));
    if (point.baseline || point.status === "future") {
      group.removeAttribute("tabindex");
      group.setAttribute("role", "img");
    }
    if (candle) {
      const width = Math.min(24, ((right - left) / chart.points.length) * 0.5);
      group.classList.add("candle-point", `candle-${candle.direction}`);
      for (const [key, value] of Object.entries(candle))
        group.setAttribute(`data-${key}`, String(value));
      group.append(
        svg("rect", {
          x: x(point) - width / 2 - 5,
          y: y(candle.high) - 6,
          width: width + 10,
          height: y(candle.low) - y(candle.high) + 12,
          class: "point-hit",
        }),
      );
      group.append(
        svg("line", {
          x1: x(point),
          x2: x(point),
          y1: y(candle.high),
          y2: y(candle.low),
          class: "candle-wick",
        }),
      );
      if (candle.direction === "flat") {
        group.append(
          svg("line", {
            x1: x(point) - width / 2,
            x2: x(point) + width / 2,
            y1: y(candle.close),
            y2: y(candle.close),
            class: "candle-doji",
          }),
        );
      } else {
        group.append(
          svg("rect", {
            x: x(point) - width / 2,
            y: y(Math.max(candle.open, candle.close)),
            width,
            height: Math.abs(y(candle.open) - y(candle.close)),
            class: "candle-body",
          }),
        );
      }
      group.append(
        svg("circle", {
          cx: x(point),
          cy: y(candle.close),
          r: compact ? 2.5 : 3,
          class: "actual-point candle-close",
          "data-close": candle.close,
        }),
      );
    } else {
      group.append(
        svg("circle", { cx: x(point), cy: pointY, r: 12, class: "point-hit" }),
      );
    }
    if (!candle && point.remaining !== null) {
      group.append(
        svg("circle", {
          cx: x(point),
          cy: pointY,
          r: marker ? 6 : 4,
          class: marker ? "scope-point" : "actual-point",
        }),
      );
    } else if (!candle && point.status === "missing") {
      group.append(
        svg(
          "text",
          {
            x: x(point),
            y: bottom - 4,
            "text-anchor": "middle",
            class: "missing-label",
          },
          "?",
        ),
      );
    }
    const show = () => {
      details.textContent = describe(point, unit);
    };
    const activate = () => {
      show();
      if (!point.baseline && point.status !== "future")
        openIntraday(chart, point, group, unit);
    };
    group.addEventListener("mouseenter", show);
    group.addEventListener("focus", show);
    group.addEventListener("click", activate);
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
    drawing.append(group);
  }
  // Keep the closing line visible over the translucent candle bodies.
  drawing.append(actualLine);
  if (style === "combined") {
    const zero = y(0);
    const layer = svg("g", { class: "movement-layer", "data-zero-y": zero });
    // Bars share the line's axes and sit behind it, including in the widget.
    drawing.insertBefore(
      layer,
      drawing.querySelector('[data-series="capacity"]'),
    );
    layer.append(
      svg("line", {
        x1: left,
        x2: right,
        y1: zero,
        y2: zero,
        class: "movement-zero",
      }),
    );
    if (!compact)
      drawing.append(
        svg(
          "text",
          { x: left, y: 270, class: "axis-label movement-key" },
          t("棒 ＋増加／−減少 · 淡色・点線：追加・移管等"),
        ),
      );
    const width = Math.min(24, ((right - left) / chart.points.length) * 0.55);
    for (const point of chart.points) {
      if (point.baseline) continue;
      if (point.status === "future") continue;
      const movement = dailyMovement(point);
      const group = svg("g", {
        class: "movement-point",
        tabindex: 0,
        role: "button",
        "data-day": point.day,
        "aria-label": describe(point, unit),
      });
      group.append(svg("title", {}, describe(point, unit)));
      group.append(
        svg("rect", {
          x: x(point) - width / 2 - 4,
          y: top,
          width: width + 8,
          height: bottom - top,
          class: "point-hit",
        }),
      );
      if (movement.total.added === null || movement.total.reduced === null) {
        if (point.status !== "missing")
          group.append(
            svg(
              "text",
              {
                x: x(point),
                y: zero - 4,
                "text-anchor": "middle",
                class: "missing-label",
              },
              "?",
            ),
          );
      } else {
        for (const direction of ["added", "reduced"] as const) {
          let offset = 0;
          for (const kind of ["updates", "scope"] as const) {
            const value = movement[kind][direction]!;
            const height = (value / (max - min)) * (bottom - top);
            if (value > 0)
              group.append(
                svg("rect", {
                  x: x(point) - width / 2,
                  y:
                    direction === "added"
                      ? zero - offset - height
                      : zero + offset,
                  width,
                  height,
                  class: `movement-bar movement-${direction} movement-${kind}`,
                  "data-value": value,
                  "data-kind": kind,
                  "data-direction": direction,
                }),
              );
            offset += height;
          }
          const value = movement.total[direction]!;
          if (value > 0 && !compact)
            group.append(
              svg(
                "text",
                {
                  x: x(point),
                  y:
                    direction === "added"
                      ? zero - offset - 5
                      : zero + offset + 12,
                  "text-anchor": "middle",
                  class: "movement-number",
                },
                `${direction === "added" ? "+" : "−"}${formatNumber(value)}`,
              ),
            );
        }
        if (movement.total.added === 0 && movement.total.reduced === 0)
          group.append(
            svg("circle", {
              cx: x(point),
              cy: zero,
              r: 2.5,
              class: "zero-point",
            }),
          );
      }
      const show = () => {
        details.textContent = describe(point, unit);
      };
      const activate = () => {
        show();
        openIntraday(chart, point, group, unit);
      };
      group.addEventListener("mouseenter", show);
      group.addEventListener("focus", show);
      group.addEventListener("click", activate);
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activate();
        }
      });
      layer.append(group);
    }
  }
  container.append(drawing, details);
  return container;
}

export function renderBurndowns(
  charts: MemberBurndown[],
  unit: string,
  compact = false,
  style: GraphStyle = "candle",
): HTMLElement {
  const section = element(
    "section",
    compact ? "burndowns compact-burndowns" : "burndowns",
  );
  section.setAttribute("aria-label", t("メンバー別バーンダウン"));
  const legend = element("p", "chart-legend");
  legend.append(
    element("span", "legend-capacity", t("緑破線：Remaining Capacity")),
    element(
      "span",
      "legend-actual",
      style === "candle" ? t("青線：最終残量") : t("実線：残作業"),
    ),
    element(
      "span",
      "legend-ideal",
      t("破線：理想線（キャパシティの{percent}%）", {
        percent: charts[0]?.idealCapacityPercent ?? 80,
      }),
    ),
    element(
      "span",
      "legend-added",
      style === "candle" ? t("橙：残量増加") : t("橙の棒：＋増加"),
    ),
    element(
      "span",
      "legend-reduced",
      style === "candle" ? t("青緑：残量減少") : t("青緑の棒：−減少"),
    ),
  );
  legend.append(element("span", "legend-day-off", t("グレー帯：Day Off")));
  section.append(legend);
  if (!compact) {
    const help = element("details", "chart-help");
    help.append(element("summary", "", t("グラフの見方")));
    help.append(
      element(
        "p",
        "chart-interaction-hint",
        t(
          "日付の点・ローソク足・増減の棒をクリックすると、その日の時間別変化を表示します。",
        ),
      ),
    );
    help.append(
      element(
        "p",
        "muted",
        style === "candle"
          ? t(
              "胴体は前日→当日最終、ヒゲは日中の最大・最小残量。青線は各日の最終残量を結びます。増加・減少の合計は内訳に表示。履歴が不明ならローソク足を描かず、最終残量が分かる場合は青線と点で表示します。未来日の実績は描きません。",
            )
          : t(
              "線と棒は同じ日付・工数目盛で表示。全員共通の目盛です。当日は集計時点、過去日は日末の残作業です。点や棒を選ぶと内訳を確認できます。未来日は実績を描かず、未入力・未取得日は線を途切れさせます。",
            ),
      ),
    );
    section.append(help);
  }
  const grid = element("div", "burndown-grid");
  if (compact)
    grid.style.setProperty(
      "--member-count",
      String(Math.max(1, charts.length)),
    );
  const scale = combinedScale(charts, style);
  const assessmentRange = dailyRange(charts);
  for (const chart of charts) {
    const card = element("article", "burndown-card");
    const header = element("div", "chart-header");
    const heading = element("h2", "", chart.name);
    const expand = element(
      "button",
      "expand-chart",
      compact ? t("詳細") : t("拡大"),
    );
    expand.type = "button";
    expand.setAttribute(
      "aria-label",
      t("{name}のグラフを拡大", { name: chart.name }),
    );
    expand.addEventListener("click", () => {
      const dialog = element("dialog", "chart-dialog");
      dialog.setAttribute(
        "aria-label",
        t("{name}のバーンダウン詳細", { name: chart.name }),
      );
      const close = element("button", "close-chart", t("閉じる"));
      close.type = "button";
      close.addEventListener("click", () => dialog.close());
      dialog.append(
        element("h2", "", chart.name),
        close,
        element(
          "p",
          "muted",
          style === "candle"
            ? t(
                "胴体：前日→最終 / ヒゲ：日中最大・最小 / 青線：最終残量 / 破線：理想線。＋／−合計は内訳に表示。",
              )
            : t(
                "実線：残作業 / 破線：理想線 / 棒：0からの増加・減少（追加・移管等は淡色・点線）。同じ工数目盛で表示。",
              ),
        ),
        plot(chart, scale, unit, false, style),
        dailyAssessmentView(chart, unit, false, assessmentRange),
      );
      if (chart.idealUnavailable)
        dialog.append(
          element(
            "p",
            "muted",
            t("理想線なし：{reason}", { reason: t(chart.idealUnavailable) }),
          ),
        );
      dialog.addEventListener("close", () => {
        dialog.remove();
        expand.focus();
      });
      section.append(dialog);
      dialog.showModal();
    });
    header.append(heading, expand);
    card.append(header, plot(chart, scale, unit, compact, style));
    card.append(dailyAssessmentView(chart, unit, compact, assessmentRange));
    {
      const comparison = capacityComparison(chart);
      const value = element(
        "div",
        compact ? "chart-value compact-value" : "chart-value",
        `${formatNumber(comparison.remaining)} ${unit}`,
      );
      value.title = comparison.point
        ? describe(comparison.point, unit)
        : t("実績なし");
      const ratio = element(
        "small",
        "capacity-ratio",
        comparison.percent === null
          ? "—"
          : `${formatNumber(comparison.percent)}%`,
      );
      const basis =
        comparison.referenceDay && comparison.capacity !== null
          ? t(
              "基準：{day}の残作業と日末の残りキャパシティ {value} {unit}。残作業 ÷ 残りキャパシティ × 100。100%で同量です。",
              {
                day: comparison.referenceDay,
                value: formatNumber(comparison.capacity),
                unit,
              },
            )
          : t("キャパシティ比を計算できる基準値がありません。");
      ratio.title =
        comparison.capacity === 0
          ? t("残りキャパシティが0のため、比率を計算できません。") +
            "\n" +
            basis
          : basis;
      ratio.setAttribute(
        "aria-label",
        t("残りキャパシティに対する残作業：{value}", {
          value: ratio.textContent ?? "—",
        }) +
          " " +
          ratio.title,
      );
      value.title += "\n" + ratio.title;
      const label =
        comparison.basis === "today"
          ? t("今日")
          : comparison.basis === "previous"
            ? t("前日末")
            : comparison.basis === "period-end"
              ? t("終了時点")
              : comparison.basis === "before-start"
                ? t("開始前")
                : t("判定不可");
      const basisLabel = element("span", "comparison-basis", label);
      basisLabel.dataset.basis = comparison.basis;
      basisLabel.title =
        comparison.basis === "unavailable"
          ? t("Completed Workの履歴が不完全なため、表示時点を判定できません。")
          : t(
              "当日のCompleted Workの増加があれば今日、なければ前日末の残作業とキャパシティを表示します。",
            );
      value.append(ratio, basisLabel);
      if (chart.idealUnavailable)
        value.title += `\n${t("理想線なし：{reason}", { reason: t(chart.idealUnavailable) })}`;
      header.insertBefore(value, expand);
    }
    if (!compact && chart.idealUnavailable)
      card.append(
        element(
          "p",
          "muted ideal-unavailable",
          t("理想線なし：{reason}", { reason: t(chart.idealUnavailable) }),
        ),
      );
    grid.append(card);
  }
  section.append(grid);
  if (compact && charts.length)
    section.append(
      element(
        "p",
        "compact-axis",
        `${charts[0]!.points[1]?.day.slice(5).replace("-", "/")} – ${charts[0]!.points.at(-1)!.day.slice(5).replace("-", "/")} · ${t("共通目盛 {min}–{max} {unit}", { min: scale.min, max: scale.max, unit })} · ${style === "candle" ? t("ヒゲ＝日中最大・最小") : t("淡色・点線＝追加・移管等")} · ${t("下段：日別判定（100%）")}`,
      ),
    );
  return section;
}
