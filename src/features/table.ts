import { t } from "../i18n";
import type { PulseData } from "../data/repository";
import type { Settings } from "../dashboard/settings";
import { buildBurndowns } from "../domain/burndown";
import { localDay, summarize } from "../domain/progress";
import { capacityFor } from "../domain/capacity";
import { dailyCell, formatNumber } from "../domain/report";
import { appendMovementBreakdown } from "../charts/movement-cell";

export function renderDailyTable(
  data: PulseData,
  settings: Settings,
): HTMLElement {
  const { revisions, days, members, capacities, calendar, asOf } = data;
  const charts = buildBurndowns({ ...data, timeZone: settings.timeZone });
  const rows = summarize(revisions, days, settings.timeZone, asOf);
  const container = document.createElement("div");
  container.className = "table-scroll";
  const table = document.createElement("table");
  table.createCaption().textContent = t("日別進捗（{unit} / {zone}）", {
    unit: settings.unit,
    zone: settings.timeZone,
  });
  const selected = [...members].filter(
    ([id]) => settings.memberId === "all" || settings.memberId === id,
  );
  const first = document.createElement("colgroup");
  first.span = 1;
  table.append(first);
  for (const _member of selected) {
    const group = document.createElement("colgroup");
    group.span = 4;
    table.append(group);
  }
  const head = table.createTHead(),
    memberHeader = head.insertRow(),
    metricHeader = head.insertRow();
  const dateHeader = document.createElement("th");
  dateHeader.rowSpan = 2;
  dateHeader.scope = "col";
  dateHeader.className = "date-cell";
  dateHeader.textContent = t("日付");
  memberHeader.append(dateHeader);
  const labels = [
    ["Cap", "当日の稼働可能工数。チームの稼働日・休暇・活動別設定を反映。"],
    [
      t("残余"),
      "当日の残作業増減（増加 − 減少）。負数は残作業の減少。日末の残量ではありません。",
    ],
    [
      t("差分"),
      "−残余 ÷ Cap × 100。正数は減少、負数は増加。Capが0・不明なら計算しません。",
    ],
    [t("消費"), "当日のCompleted Work増分。訂正による負数も保持します。"],
  ];
  for (const [id, name] of selected) {
    const th = document.createElement("th");
    th.scope = "colgroup";
    th.colSpan = 4;
    th.className = "member-header group-start";
    th.textContent = id === "unassigned" ? t("未割当") : name;
    memberHeader.append(th);
    for (const [index, [label, help]] of labels.entries()) {
      const metric = document.createElement("th");
      metric.scope = "col";
      metric.textContent = label!;
      metric.title = t(help!);
      if (index === 0) metric.className = "group-start";
      metricHeader.append(metric);
    }
  }
  const body = table.createTBody();
  for (const day of days) {
    const tr = body.insertRow(),
      future = day > localDay(asOf, settings.timeZone);
    if (future) tr.className = "future";
    const date = document.createElement("th");
    date.scope = "row";
    date.className = "date-cell";
    date.textContent = day;
    tr.append(date);
    for (const [id] of selected) {
      const row = rows.find(
        (value) => value.day === day && value.assigneeId === id,
      );
      const cell = dailyCell(
        row,
        capacityFor(day, calendar, capacities.get(id)),
        future,
      );
      for (const [index, value] of [
        cell.capacity,
        cell.netChange,
        cell.ratio,
        cell.completed,
      ].entries()) {
        const td = tr.insertCell();
        td.textContent = formatNumber(value, index === 2);
        if (index === 0) {
          td.classList.add("group-start");
          td.title = t("当日の予定キャパシティ");
        }
        if (value === null) td.classList.add("unavailable");
        if (index === 1) {
          appendMovementBreakdown(
            td,
            row,
            future,
            charts
              .find((chart) => chart.memberId === id)
              ?.points.find((point) => point.day === day),
          );
          if (value !== null)
            td.classList.add(value > 0 ? "increase" : "decrease");
          td.title = row
            ? t("増加: {added} / 減少: {reduced} / {when}残量: {remaining}", {
                added: formatNumber(row.added),
                reduced: formatNumber(row.reduced),
                when: t(
                  day === localDay(asOf, settings.timeZone)
                    ? "集計時点"
                    : "日末",
                ),
                remaining: formatNumber(row.remaining),
              }) +
              (row.missingRemaining
                ? t("（未入力{count}件を除く）", {
                    count: row.missingRemaining,
                  })
                : "")
            : t("対象Taskなし。取得済み範囲での増減は0です。");
        }
        if (future && index !== 0)
          td.title = t("集計時点より後の日付のため、実績は表示しません。");
      }
    }
  }
  container.append(table);
  return container;
}
