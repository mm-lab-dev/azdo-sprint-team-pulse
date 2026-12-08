import { t, locale } from "../i18n";
import type { BurndownPoint, MemberBurndown } from "../domain/burndown";
import {
  buildIntraday,
  hourlyCandles,
  type HourlyCandle,
} from "../domain/intraday";
import { formatNumber } from "../domain/report";
import { signedNumber } from "../domain/movement";
import { changeNames } from "./change-labels";

const NS = "http://www.w3.org/2000/svg";
function svg(
  tag: string,
  attributes: Record<string, string | number>,
  text?: string,
) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

export function openIntraday(
  chart: MemberBurndown,
  point: BurndownPoint,
  trigger: SVGElement | HTMLElement,
  unit: string,
) {
  const series = buildIntraday(chart, point);
  const dialog = document.createElement("dialog");
  dialog.className = "chart-dialog intraday-dialog";
  dialog.setAttribute(
    "aria-label",
    t("{name} {day}の時間別変化", { name: chart.name, day: point.day }),
  );
  const heading = document.createElement("h2");
  heading.textContent = t("{name} {day}の時間別変化", {
    name: chart.name,
    day: point.day,
  });
  const close = document.createElement("button");
  close.className = "close-chart";
  close.textContent = t("閉じる");
  close.type = "button";
  close.addEventListener("click", () => dialog.close());
  const note = document.createElement("p");
  note.className = "muted";
  note.textContent = t(
    "{zone} · 1時間足：胴体は開始→最終、ヒゲは時間内の最大・最小。橙は残量増加、青緑は減少、青線は時間帯ごとの最終残量です。",
    { zone: chart.timeZone },
  );
  dialog.append(heading, close, note);
  if (!series.samples.length) {
    const empty = document.createElement("p");
    empty.textContent =
      series.status === "future"
        ? t("未来日のため実績はありません。")
        : t("この日の日中履歴を取得できていません。");
    dialog.append(empty);
  } else {
    if (series.status === "partial") {
      const partial = document.createElement("p");
      partial.textContent = t(
        "範囲が不明な時間帯はローソク足を描かず、最終残量が分かる場合だけ点と線を表示します。",
      );
      dialog.append(partial);
    }
    if (
      series.status === "ready" &&
      !series.samples.some((sample) => sample.kind === "change")
    ) {
      const idle = document.createElement("p");
      idle.textContent = t("この日の残作業量の更新はありません。");
      dialog.append(idle);
    }
    const timeFormatter = new Intl.DateTimeFormat(locale(), {
      timeZone: chart.timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const offsetFormatter = new Intl.DateTimeFormat(locale(), {
      timeZone: chart.timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZoneName: "shortOffset",
    });
    const time = (at: number) =>
      at === series.end ? "24:00" : timeFormatter.format(at);
    const candles = hourlyCandles(series);
    const candleLabel = (candle: HourlyCandle) =>
      t(
        "{range}{partial} · 開始 {open} / 最大 {high} / 最小 {low} / 最終 {close} {unit}",
        {
          range: `${time(candle.start)}–${time(candle.end)}`,
          partial: candle.partial
            ? t("（{time}時点）", { time: time(candle.observedEnd) })
            : "",
          open: formatNumber(candle.open),
          high: formatNumber(candle.high),
          low: formatNumber(candle.low),
          close: formatNumber(candle.close),
          unit,
        },
      );
    const values = series.samples.flatMap((sample) =>
      sample.remaining === null ? [] : [sample.remaining],
    );
    const min = Math.floor(Math.min(0, ...values) / 5) * 5;
    const max = Math.ceil(Math.max(1, ...values) / 5) * 5;
    const left = 52,
      right = 688,
      top = 26,
      bottom = 240;
    const x = (at: number) =>
      left +
      ((at - series.start) / (series.end - series.start)) * (right - left);
    const y = (value: number) =>
      bottom - ((value - min) / (max - min)) * (bottom - top);
    const drawing = svg("svg", {
      viewBox: "0 0 720 280",
      class: "intraday-svg",
      role: "group",
      "aria-label": t("{day}の時間別残作業、1時間足、{unit}", {
        day: point.day,
        unit,
      }),
    });
    drawing.append(
      svg(
        "text",
        { x: left, y: 16, class: "axis-label" },
        `${t("残作業")} (${unit})`,
      ),
    );
    for (let index = 0; index <= 4; index++) {
      const value = min + ((max - min) * index) / 4;
      drawing.append(
        svg("line", {
          x1: left,
          x2: right,
          y1: y(value),
          y2: y(value),
          class: "chart-gridline",
        }),
      );
      drawing.append(
        svg(
          "text",
          {
            x: left - 8,
            y: y(value) + 4,
            "text-anchor": "end",
            class: "axis-label",
          },
          formatNumber(value),
        ),
      );
    }
    for (let at = series.start; at < series.end; at += 4 * 3_600_000) {
      if (series.end - at < 2 * 3_600_000) continue;
      drawing.append(
        svg(
          "text",
          {
            x: x(at),
            y: bottom + 22,
            "text-anchor": "middle",
            class: "axis-label",
          },
          time(at),
        ),
      );
    }
    drawing.append(
      svg(
        "text",
        {
          x: right,
          y: bottom + 22,
          "text-anchor": "middle",
          class: "axis-label",
        },
        "24:00",
      ),
    );
    if (series.observedEnd < series.end)
      drawing.append(
        svg("rect", {
          x: x(series.observedEnd),
          y: top,
          width: right - x(series.observedEnd),
          height: bottom - top,
          class: "future-region",
        }),
      );
    const selected = document.createElement("p");
    selected.className = "intraday-selection";
    selected.setAttribute("role", "status");
    selected.textContent = candleLabel(candles.at(-1)!);
    let closePath = "",
      connected = false;
    for (const candle of candles) {
      const center = x((candle.start + candle.observedEnd) / 2);
      if (candle.close === null) connected = false;
      else {
        closePath += `${connected ? "L" : "M"}${center},${y(candle.close)} `;
        connected = true;
      }
      if (candle.close === null && !candle.known) continue;
      const width = Math.min(
        18,
        ((right - left) / ((series.end - series.start) / 3_600_000)) * 0.55,
      );
      const group = svg("g", {
        class: `intraday-point hourly-candle candle-${candle.direction ?? "flat"}`,
        tabindex: 0,
        role: "button",
        "data-start": new Date(candle.start).toISOString(),
        "data-partial": String(candle.partial),
        "data-open": candle.open ?? "",
        "data-high": candle.high ?? "",
        "data-low": candle.low ?? "",
        "data-close": candle.close ?? "",
        "aria-label": candleLabel(candle),
      });
      group.append(
        svg(
          "title",
          {},
          `${candleLabel(candle)} / ${offsetFormatter.format(candle.start)}`,
        ),
      );
      if (candle.known) {
        group.append(
          svg("rect", {
            x: center - width / 2 - 4,
            y: y(candle.high!) - 6,
            width: width + 8,
            height: y(candle.low!) - y(candle.high!) + 12,
            class: "point-hit",
          }),
        );
        group.append(
          svg("line", {
            x1: center,
            x2: center,
            y1: y(candle.high!),
            y2: y(candle.low!),
            class: "candle-wick",
          }),
        );
        if (candle.direction === "flat")
          group.append(
            svg("line", {
              x1: center - width / 2,
              x2: center + width / 2,
              y1: y(candle.close!),
              y2: y(candle.close!),
              class: "candle-doji",
            }),
          );
        else
          group.append(
            svg("rect", {
              x: center - width / 2,
              y: y(Math.max(candle.open!, candle.close!)),
              width,
              height: Math.abs(y(candle.open!) - y(candle.close!)),
              class: "candle-body",
            }),
          );
      } else
        group.append(
          svg("circle", {
            cx: center,
            cy: y(candle.close!),
            r: 10,
            class: "point-hit",
          }),
        );
      group.append(
        svg("circle", {
          cx: center,
          cy: y(candle.close!),
          r: 2.5,
          class: "actual-point",
        }),
      );
      const show = () => {
        selected.textContent = candleLabel(candle);
      };
      group.addEventListener("focus", show);
      group.addEventListener("mouseenter", show);
      group.addEventListener("click", show);
      group.addEventListener("keydown", (event) => {
        const key = (event as KeyboardEvent).key;
        if (key === "Enter" || key === " ") {
          event.preventDefault();
          show();
        }
      });
      drawing.append(group);
    }
    drawing.append(
      svg("path", {
        d: closePath.trim(),
        class: "actual-line",
        "data-series": "intraday",
      }),
    );
    const scroll = document.createElement("div");
    scroll.className = "intraday-table";
    const table = document.createElement("table");
    table.createCaption().textContent = t("記録された時刻と変化");
    const header = table.createTHead().insertRow();
    for (const label of [
      t("時刻"),
      t("変化の理由"),
      t("増減"),
      `${t("残作業")} (${unit})`,
    ]) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = label;
      header.append(th);
    }
    const body = table.createTBody();
    for (const sample of series.samples) {
      const row = body.insertRow();
      const reason =
        sample.kind === "opening"
          ? t("開始残量")
          : sample.kind === "closing"
            ? series.observedEnd < series.end
              ? t("集計時点")
              : t("日末残量")
            : `#${sample.change!.id} ${t(changeNames[sample.change!.kind])}`;
      for (const value of [
        time(sample.at),
        reason,
        sample.change ? signedNumber(sample.change.delta) : "—",
        formatNumber(sample.remaining),
      ]) {
        row.insertCell().textContent = value;
      }
    }
    scroll.append(table);
    dialog.append(drawing, selected, scroll);
  }
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (trigger.isConnected) trigger.focus();
  });
  document.body.append(dialog);
  dialog.showModal();
}
