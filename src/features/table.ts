import { t } from "../i18n";
import type { MemberBurndown } from "../domain/burndown";
import { dailyAssessments } from "../domain/daily-assessment";
import { dailyMovement, movementPair } from "../domain/movement";
import { formatNumber } from "../domain/report";

/** Reuse the member's already-built history; no second report calculation or API call. */
export function memberDailyTable(
  chart: MemberBurndown,
  unit: string,
): HTMLElement {
  const container = document.createElement("div");
  container.className = "member-table-scroll";
  const table = document.createElement("table");
  table.className = "member-daily-table";
  table.createCaption().textContent = t("日別実績（{unit}）", { unit });
  table.caption!.title = chart.timeZone;
  table.setAttribute("aria-label", t("{name}の日別実績", { name: chart.name }));
  const head = table.createTHead().insertRow();
  for (const [label, help] of [
    ["日付", "日付"],
    [
      "残作業の減少量",
      "Remaining Work更新の減少分から増加分を引いた値。増えた日はマイナスです。追加・担当移管等は含めません。",
    ],
    [
      "キャパシティ比",
      "残作業の減少量 ÷ 当日のキャパシティ × 100。Capacityが0・不明なら計算しません。",
    ],
    [
      "完了作業の増減",
      "当日のCompleted Work増分。訂正による負数も保持します。",
    ],
  ]) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = t(label!);
    th.title = t(help!);
    head.append(th);
  }
  const body = table.createTBody();
  for (const assessment of dailyAssessments(chart)) {
    const { point } = assessment;
    const future = assessment.status === "future";
    const known = !future && point.status === "known" && point.historyAvailable;
    const updates = known
      ? dailyMovement(point).updates
      : { added: null, reduced: null, net: null };
    const net = updates.net;
    const reduction = net === null ? null : -net;
    const completed =
      !known || point.progress?.incompleteCompletedDelta
        ? null
        : (point.progress?.completedDelta ?? 0);
    const row = body.insertRow();
    row.dataset.day = point.day;
    if (future) row.classList.add("future");
    if (point.dayOff) row.classList.add("member-day-off");
    const date = document.createElement("th");
    date.scope = "row";
    date.textContent = point.day.slice(5).replace("-", "/");
    date.title = point.day;
    row.append(date);
    for (const [index, value] of [
      reduction,
      assessment.percent,
      completed,
    ].entries()) {
      const cell = row.insertCell();
      cell.textContent = formatNumber(value, index === 1);
      if (index === 0) {
        cell.classList.add("work-reduction-cell");
        const amount = document.createElement("span");
        amount.className = "work-reduction-value";
        amount.textContent = cell.textContent;
        cell.replaceChildren(amount);
        if (!future) {
          const detail = document.createElement("small");
          detail.className = "cell-movement";
          detail.textContent = t("更新 {pair}", {
            pair: movementPair(updates),
          });
          detail.title = t(
            "Remaining Work更新の減少分から増加分を引いた値。増えた日はマイナスです。追加・担当移管等は含めません。",
          );
          cell.append(" ", detail);
        }
      }
      if (value === null) cell.classList.add("unavailable");
      if (index === 0 && value !== null && value !== 0)
        cell.classList.add(value < 0 ? "increase" : "decrease");
      if (index === 1)
        cell.title = t(
          "当日のキャパシティ：{value} {unit}。残作業の減少量 ÷ キャパシティ × 100。",
          { value: formatNumber(point.capacity), unit },
        );
      if (index === 2)
        cell.title = t(
          "当日のCompleted Work増分。訂正による負数も保持します。",
        );
    }
  }
  container.append(table);
  return container;
}
