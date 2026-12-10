import { t } from "../i18n";
import type { WidgetSession } from "../data/repository";
import { buildBurndowns, type MemberBurndown } from "../domain/burndown";
import { chartLegend } from "../charts/legend";
import { combinedScale } from "../charts/scale";
import { dailyRange } from "../charts/daily-assessment";
import { renderBurndowns } from "../charts/burndown";
import { renderWidget } from "./widget";
import type { Settings } from "./settings";

/** Keep slots stable: scrolling back neither re-fetches nor replaces an open dialog. */
export function renderLazyWidget(
  settings: Settings,
  session: WidgetSession,
  refresh: () => unknown | Promise<unknown>,
): HTMLElement {
  const { data, signal } = session;
  const widget = renderWidget(settings, data, refresh, true);
  const content = widget.querySelector<HTMLElement>(".widget-content")!;
  const selected = [...data.members].filter(
    ([id]) =>
      settings.memberId === "all" ||
      !data.members.has(settings.memberId) ||
      settings.memberId === id,
  );
  if (!selected.length) {
    content.textContent = t(
      "このSprintには日あたりのCapacityが設定されたメンバーがいません。",
    );
    return widget;
  }
  const section = document.createElement("section");
  section.className = "burndowns compact-burndowns lazy-burndowns";
  section.setAttribute("aria-label", t("メンバー別バーンダウン"));
  const grid = document.createElement("div");
  grid.className = "burndown-grid";
  grid.style.setProperty("--member-count", String(selected.length));
  const footer = document.createElement("p");
  footer.className = "compact-axis";
  section.append(
    chartLegend(settings.chartStyle, settings.idealCapacityPercent),
    grid,
    footer,
  );
  content.append(section);
  // Capacity-only charts set the initial shared scale; never display their zero actuals.
  const baseline = buildBurndowns({
    ...data,
    members: new Map(selected),
    timeZone: settings.timeZone,
    idealCapacityPercent: settings.idealCapacityPercent,
  });
  const scale = combinedScale(baseline, settings.chartStyle);
  const assessmentRange = dailyRange([]);
  const loaded = new Map<string, MemberBurndown>();
  const updateScale = () => {
    const charts = [...loaded.values()];
    const next = combinedScale([...baseline, ...charts], settings.chartStyle);
    const nextRange = dailyRange(charts);
    const changed =
      JSON.stringify([scale, assessmentRange]) !==
      JSON.stringify([next, nextRange]);
    Object.assign(scale, next);
    Object.assign(assessmentRange, nextRange);
    footer.textContent = `${data.days[0]!.slice(5).replace("-", "/")} – ${data.days.at(-1)!.slice(5).replace("-", "/")} · ${t("共通目盛 {min}–{max} {unit}", { min: scale.min, max: scale.max, unit: settings.unit })} · ${t("下段：日別判定（100%）")}`;
    if (changed)
      widget
        .querySelectorAll("sprint-team-pulse-plot")
        .forEach((plot) => plot.dispatchEvent(new Event("pulse-redraw")));
  };
  updateScale();
  const jobs = new Map<Element, () => void>();
  for (const [id, name] of selected) {
    const slot = document.createElement("div");
    slot.className = "lazy-member-slot";
    slot.dataset.memberId = id;
    const placeholder = document.createElement("article");
    placeholder.className = "burndown-card member-placeholder";
    const heading = document.createElement("h2");
    heading.textContent = name;
    const status = document.createElement("p");
    status.className = "muted";
    status.textContent = t("表示時に読み込みます。");
    placeholder.append(heading, status);
    slot.append(placeholder);
    grid.append(slot);
    let running = false;
    const load = async () => {
      if (running || loaded.has(id) || signal.aborted || !widget.isConnected)
        return;
      running = true;
      slot.setAttribute("aria-busy", "true");
      status.removeAttribute("role");
      status.textContent = t("読み込み中…");
      try {
        const member = await session.loadMember(id);
        if (signal.aborted || !widget.isConnected) return;
        const [chart] = buildBurndowns({
          ...member,
          timeZone: settings.timeZone,
          idealCapacityPercent: settings.idealCapacityPercent,
        });
        if (!chart) throw new Error("Capacity member is unavailable");
        loaded.set(id, chart);
        updateScale();
        slot.replaceChildren(
          renderBurndowns([chart], settings.unit, true, settings.chartStyle, {
            scale,
            assessmentRange,
          }),
        );
      } catch (error) {
        if (signal.aborted || !widget.isConnected) return;
        status.setAttribute("role", "alert");
        status.textContent = t("読み込めませんでした。{message}", {
          message: error instanceof Error ? error.message : String(error),
        });
        const retry = document.createElement("button");
        retry.type = "button";
        retry.textContent = t("再読み込み");
        retry.onclick = () => {
          retry.remove();
          void load();
        };
        placeholder.append(retry);
      } finally {
        running = false;
        slot.removeAttribute("aria-busy");
      }
    };
    jobs.set(slot, () => void load());
  }
  let observer: IntersectionObserver | undefined;
  const frame = requestAnimationFrame(() => {
    if (signal.aborted || !widget.isConnected) return;
    if (typeof IntersectionObserver === "undefined") {
      jobs.forEach((load) => load());
      return;
    }
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            observer!.unobserve(entry.target);
            jobs.get(entry.target)?.();
          }
      },
      { root: content, rootMargin: "0px 0px 120px 0px" },
    );
    jobs.forEach((_load, slot) => observer!.observe(slot));
  });
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    },
    { once: true },
  );
  return widget;
}
