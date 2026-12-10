import { t } from "../i18n";
import { buildBurndowns } from "../domain/burndown";
import { renderBurndowns } from "../charts/burndown";
import { capacityFor } from "../domain/capacity";
import { localDay, summarize } from "../domain/progress";
import { dailyCell, formatNumber } from "../domain/report";
import type { PulseData } from "../data/repository";
import { demoData } from "../data/demo-repository";
import type { Settings } from "./settings";
import { appendMovementBreakdown } from "../charts/movement-cell";

/** Shared by the real host entry and the SDK-free local dashboard preview. */
export function renderWidget(
  settings: Settings,
  data: PulseData = demoData(),
  refresh?: () => unknown | Promise<unknown>,
  deferMembers = false,
): HTMLElement {
  const { asOf, calendar, capacities, days, members, revisions } = data;
  const widget = document.createElement("section");
  widget.className = "widget";
  widget.setAttribute(
    "aria-label",
    t("Sprint Team Pulse ダッシュボードウィジェット"),
  );
  const header = document.createElement("header");
  header.className = "widget-header";
  const title = document.createElement("h1");
  title.textContent = "Sprint Team Pulse";
  const badge = document.createElement("span");
  badge.className = "demo-badge";
  badge.textContent = "DEMO";
  const selected = [...members].filter(
    ([id]) =>
      settings.memberId === "all" ||
      !members.has(settings.memberId) ||
      settings.memberId === id,
  );
  const charts = deferMembers
    ? []
    : buildBurndowns({
        idealCapacityPercent: settings.idealCapacityPercent,
        revisions,
        days,
        members,
        calendar,
        capacities,
        asOf,
        timeZone: settings.timeZone,
      });
  for (const chart of charts)
    if (chart.memberId === "unassigned") chart.name = t("未割当");
  const subtitle = document.createElement("span");
  subtitle.className = "widget-subtitle";
  subtitle.textContent = t("{name} · {count}名 · {range} · {date} 時点", {
    name: data.teamName,
    count: selected.length,
    range: `${days[0]!.slice(5).replace("-", "/")}–${days.at(-1)!.slice(5).replace("-", "/")}`,
    date: localDay(asOf, settings.timeZone).slice(5).replace("-", "/"),
  });
  subtitle.title = `${subtitle.textContent} / ${data.demo ? t("サンプルデータ") : t("閲覧可能な未削除Work Itemの履歴を表示しています。")} / ${settings.timeZone}`;
  header.append(title, subtitle);
  if (data.demo) header.append(badge);
  if (refresh) {
    const button = document.createElement("button");
    button.className = "widget-refresh";
    button.textContent = "↻";
    button.title = t("再読み込み");
    button.setAttribute("aria-label", t("再読み込み"));
    button.onclick = async () => {
      button.disabled = true;
      try {
        await refresh();
      } finally {
        button.disabled = false;
      }
    };
    header.append(button);
  }
  const content = document.createElement("div");
  content.className = "widget-content";
  if (deferMembers) {
    widget.append(header, content);
    return widget;
  }
  if (!members.size) {
    content.textContent = t(
      "このSprintには日あたりのCapacityが設定されたメンバーがいません。",
    );
    widget.append(header, content);
    return widget;
  }
  if (settings.display === "chart") {
    content.append(
      renderBurndowns(
        charts.filter((chart) =>
          selected.some(([id]) => id === chart.memberId),
        ),
        settings.unit,
        true,
        settings.chartStyle,
      ),
    );
  } else {
    const current = localDay(asOf, settings.timeZone);
    const day =
      current < days[0]!
        ? days[0]!
        : current > days.at(-1)!
          ? days.at(-1)!
          : current;
    const rows = summarize(revisions, [day], settings.timeZone, asOf);
    const table = document.createElement("table");
    const caption = table.createCaption();
    caption.textContent = `${day} · ${t("当日サマリー（{unit}）", { unit: settings.unit })}`;
    const tr = table.createTHead().insertRow();
    for (const [label, description] of [
      [t("メンバー"), ""],
      [
        "Capacity",
        t("当日の稼働可能工数。チームの稼働日・休暇・活動別設定を反映。"),
      ],
      [
        t("残作業の増減"),
        t(
          "当日の残作業増減（増加 − 減少）。負数は残作業の減少。日末の残量ではありません。",
        ),
      ],
      [
        t("キャパシティ比"),
        t(
          "−残作業の増減 ÷ Capacity × 100。正数は減少、負数は増加。Capacityが0・不明なら計算しません。",
        ),
      ],
      [
        t("完了作業の増減"),
        t("当日のCompleted Work増分。訂正による負数も保持します。"),
      ],
    ]) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = label!;
      th.title = description!;
      tr.append(th);
    }
    const body = table.createTBody();
    for (const [id, name] of selected) {
      const row = body.insertRow();
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = id === "unassigned" ? t("未割当") : name;
      row.append(heading);
      const progress = rows.find((value) => value.assigneeId === id);
      const cell = dailyCell(
        progress,
        capacityFor(day, calendar, capacities.get(id)),
        day > current,
      );
      for (const [index, value] of [
        cell.capacity,
        cell.netChange,
        cell.ratio,
        cell.completed,
      ].entries()) {
        const td = row.insertCell();
        td.textContent = formatNumber(value, index === 2);
        if (index === 1)
          appendMovementBreakdown(
            td,
            progress,
            day > current,
            charts
              .find((chart) => chart.memberId === id)
              ?.points.find((point) => point.day === day),
          );
      }
    }
    const help = document.createElement("p");
    help.className = "compact-axis";
    help.textContent = t(
      "残作業の増減＝増加−減少 · 追加・担当変更は別計上 · 比率＝減少量÷Capacity×100",
    );
    content.append(table, help);
  }
  widget.append(header, content);
  return widget;
}
