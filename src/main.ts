import "./style.css";
import {
  t,
  setLanguage,
  validLanguage,
  savedLanguage,
  saveLanguage,
} from "./i18n";
import {
  defaults,
  demoSettings,
  parseSettings,
  type Settings,
} from "./dashboard/settings";
import { demoData } from "./data/demo-repository";
import type { PulseData, PulseRepository } from "./data/repository";
import { renderWidget } from "./dashboard/widget";
import { renderDashboardPreview } from "./dashboard/preview";
import { ConfigurationPanel, resolveSprint } from "./dashboard/configuration";
import { renderDailyTable } from "./features/table";
import { buildBurndowns } from "./domain/burndown";
import { renderBurndowns } from "./charts/burndown";

const app = document.querySelector<HTMLElement>("#app")!;
const params = new URLSearchParams(location.search);
let settings: Settings = {
  ...demoSettings,
  language: params.has("lang")
    ? validLanguage(params.get("lang"))
    : savedLanguage(),
};
setLanguage(settings.language);
let data: PulseData = demoData();
let live: PulseRepository | undefined;
function select(
  label: string,
  choices: [string, string][],
  value: string,
  change: (value: string) => void,
) {
  const wrapper = document.createElement("label");
  wrapper.textContent = t(label);
  const control = document.createElement("select");
  control.name = label;
  choices.forEach(([id, name]) => control.add(new Option(name, id)));
  control.value = value;
  control.onchange = () => change(control.value);
  wrapper.append(control);
  return wrapper;
}
function render() {
  setLanguage(settings.language);
  app.replaceChildren();
  const title = document.createElement("h1");
  title.textContent = "Sprint Team Pulse";
  const notice = document.createElement("p");
  notice.className = "notice";
  notice.textContent = data.demo
    ? t("サンプルデータ · {date}時点", { date: data.asOf })
    : t("閲覧可能な未削除Work Itemの履歴を表示しています。");
  const toolbar = document.createElement("div");
  toolbar.className = "toolbar";
  const patch = (values: Partial<Settings>) => {
    settings = { ...settings, ...values };
    render();
  };
  toolbar.append(
    select(
      "メンバー",
      [
        ["all", t("全員")],
        ...[...data.members].map(([id, name]): [string, string] => [
          id,
          id === "unassigned" ? t("未割当") : name,
        ]),
      ],
      settings.memberId,
      (memberId) => patch({ memberId }),
    ),
    select(
      "表示",
      [
        ["chart", t("グラフ")],
        ["table", t("表")],
      ],
      settings.display,
      (display) => patch({ display: display as Settings["display"] }),
    ),
    select(
      "グラフ形式",
      [
        ["candle", t("ローソク足＋終値線")],
        ["combined", t("線＋増減の棒")],
      ],
      settings.chartStyle,
      (chartStyle) =>
        patch({ chartStyle: chartStyle as Settings["chartStyle"] }),
    ),
    select(
      "言語",
      [
        ["auto", t("自動")],
        ["ja", "日本語"],
        ["en", "English"],
      ],
      settings.language,
      (language) => {
        saveLanguage(validLanguage(language));
        patch({ language: validLanguage(language) });
      },
    ),
  );
  const config = document.createElement("button");
  config.textContent = t("設定");
  config.onclick = () => showConfiguration();
  toolbar.append(config);
  if (data.demo) {
    const preview = document.createElement("a");
    preview.href = `?demo=dashboard&lang=${settings.language}`;
    preview.textContent = t("ダッシュボード表示のデモ");
    toolbar.append(preview);
  } else {
    const refresh = document.createElement("button");
    refresh.textContent = t("再読み込み");
    refresh.onclick = () => void load();
    toolbar.append(refresh);
  }
  const subtitle = document.createElement("p");
  subtitle.textContent = `${data.teamName} · ${data.sprintName} · ${data.days[0]} – ${data.days.at(-1)}`;
  app.append(title, notice, toolbar, subtitle);
  if (settings.display === "table")
    app.append(renderDailyTable(data, settings));
  else {
    const charts = buildBurndowns({ ...data, timeZone: settings.timeZone });
    for (const chart of charts)
      if (chart.memberId === "unassigned") chart.name = t("未割当");
    app.append(
      renderBurndowns(
        charts.filter(
          (c) =>
            settings.memberId === "all" || c.memberId === settings.memberId,
        ),
        settings.unit,
        false,
        settings.chartStyle,
      ),
    );
  }
  const note = document.createElement("p");
  note.className = "muted";
  note.textContent = t(
    "残作業の減少は記録上の変化です。実作業時間や個人の生産性を示すものではありません。",
  );
  app.append(note);
}
async function load() {
  app.textContent = t("読み込み中…");
  try {
    if (settings.source === "demo") data = demoData();
    else {
      settings = await resolveSprint(live!, settings);
      data = await live!.load(settings);
    }
    render();
  } catch (error) {
    app.textContent = t("読み込めませんでした。{message}", {
      message: error instanceof Error ? error.message : String(error),
    });
    const retry = document.createElement("button");
    retry.textContent = t("設定");
    retry.onclick = showConfiguration;
    app.append(retry);
  }
}
function showConfiguration() {
  const save = document.createElement("button");
  save.className = "save-settings";
  const back = document.createElement("button");
  const panel = new ConfigurationPanel(settings, live, (_next, valid) => {
    save.disabled = !valid;
    save.textContent = t("保存");
    back.textContent = t("キャンセル");
  });
  app.replaceChildren(panel.element);
  save.onclick = () => {
    if (!panel.valid) return;
    settings = { ...panel.settings };
    saveLanguage(settings.language);
    if (!live) {
      try {
        localStorage.setItem(
          "azdo-sprint-team-pulse.demo-settings",
          JSON.stringify(settings),
        );
      } catch {}
    }
    void load();
  };
  back.onclick = render;
  app.append(save, back);
}
async function start() {
  if (params.has("view")) {
    app.textContent = t("Azure DevOpsに接続しています…");
    const bridge = await import("./dashboard/bridge");
    if (params.get("view") === "hub") {
      live = await bridge.initializeHost();
      settings = { ...defaults };
      showConfiguration();
      const sdk = await import("azure-devops-extension-sdk");
      await sdk.notifyLoadSucceeded();
    } else {
      document.body.classList.add(
        params.get("view") === "widget" ? "widget-page" : "configuration-page",
      );
      await bridge.connect(params.get("view") === "widget-config", app);
    }
  } else if (params.get("demo") === "dashboard")
    app.append(renderDashboardPreview());
  else if (params.get("demo") === "widget") {
    document.body.classList.add("widget-page");
    settings.display = params.get("display") === "table" ? "table" : "chart";
    settings.chartStyle =
      params.get("chartStyle") === "combined" ? "combined" : "candle";
    settings.memberId = data.members.has(params.get("member") ?? "")
      ? params.get("member")!
      : "all";
    app.append(renderWidget(settings, data));
  } else {
    try {
      const saved = localStorage.getItem(
        "azdo-sprint-team-pulse.demo-settings",
      );
      if (saved)
        settings = {
          ...parseSettings(saved),
          language: settings.language,
          source: "demo",
        };
    } catch {}
    if (params.get("demo") === "config") showConfiguration();
    else render();
  }
}
void start().catch((error) => {
  app.textContent = t("読み込めませんでした。{message}", {
    message: error instanceof Error ? error.message : String(error),
  });
});
