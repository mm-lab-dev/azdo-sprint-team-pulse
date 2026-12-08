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
import type {
  Choice,
  Iteration,
  PulseData,
  PulseRepository,
} from "./data/repository";
import { localDay } from "./domain/progress";
import { renderWidget } from "./dashboard/widget";
import { renderDashboardPreview } from "./dashboard/preview";
import { ConfigurationPanel, resolveSprint } from "./dashboard/configuration";
import { renderDailyTable } from "./features/table";
import { buildBurndowns } from "./domain/burndown";
import { renderBurndowns } from "./charts/burndown";
import { memberFilter } from "./features/member-filter";
import { HubPreferences, initialSprint } from "./features/hub-preferences";

const app = document.querySelector<HTMLElement>("#app")!;
document.addEventListener("click", (event) => {
  // Selection redraws the menu before this listener runs. The original event
  // path still identifies clicks inside the removed menu.
  const insideMenu = event
    .composedPath()
    .some(
      (target) =>
        target instanceof Element && target.matches("details.member-filter"),
    );
  if (insideMenu) return;
  const menu = app.querySelector<HTMLDetailsElement>(
    "details.member-filter[open]",
  );
  if (menu) menu.open = false;
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const menu = app.querySelector<HTMLDetailsElement>(
    "details.member-filter[open]",
  );
  if (!menu) return;
  const restoreFocus = menu.contains(document.activeElement);
  menu.open = false;
  if (restoreFocus) menu.querySelector("summary")?.focus();
});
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
let teams: Choice[] = [];
let iterations: Iteration[] = [];
let reportReady = false;
let busy = false;
let message = "";
let generation = 0;
let excludedMembers: string[] = [];
let preferences: HubPreferences | undefined;
let automaticTimeZone = defaults.timeZone;
function saveFilters() {
  preferences?.save(settings.teamId, {
    excludedMembers,
    display: settings.display,
    chartStyle: settings.chartStyle,
    timeZone: settings.timeZone,
    unit: settings.unit,
    idealCapacityPercent: settings.idealCapacityPercent,
  });
}
function select(
  label: string,
  choices: [string, string][],
  value: string,
  change: (value: string) => void,
  name = label,
  disabled = false,
) {
  const wrapper = document.createElement("label");
  wrapper.textContent = t(label);
  const control = document.createElement("select");
  control.name = name;
  control.setAttribute("aria-label", t(label));
  control.disabled = disabled;
  choices.forEach(([id, name]) => control.add(new Option(name, id)));
  control.value = value;
  control.onchange = () => change(control.value);
  wrapper.append(control);
  return wrapper;
}
function render() {
  setLanguage(settings.language);
  const filterOpen = Boolean(app.querySelector("details.member-filter[open]"));
  const optionsOpen = Boolean(
    app.querySelector("details.display-options[open]"),
  );
  app.replaceChildren();
  const title = document.createElement("h1");
  title.textContent = "Sprint Team Pulse";
  app.classList.add("hub-page");
  const header = document.createElement("header");
  header.className = "page-heading";
  const identity = document.createElement("div");
  identity.className = "heading-identity";
  const mark = document.createElement("span");
  mark.className = "app-mark";
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = "<i></i><i></i><i></i>";
  const heading = document.createElement("div");
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = "AZURE BOARDS / SPRINTS";
  const description = document.createElement("p");
  description.className = "page-description";
  description.textContent = t("メンバーごとの残作業とキャパシティ");
  heading.append(eyebrow, title, description);
  identity.append(mark, heading);
  const headerActions = document.createElement("div");
  headerActions.className = "header-actions";
  const notice = document.createElement("p");
  notice.className = "notice";
  notice.textContent = t("サンプルデータ · {date}時点", { date: data.asOf });
  const toolbar = document.createElement("div");
  toolbar.className = "toolbar";
  toolbar.setAttribute("aria-label", t("チームとスプリント"));
  const filterbar = document.createElement("div");
  filterbar.className = "filterbar toolbar";
  filterbar.setAttribute("aria-label", t("表示設定"));
  const patch = (values: Partial<Settings>) => {
    settings = { ...settings, ...values };
    saveFilters();
    render();
  };
  if (live) {
    toolbar.append(
      select(
        "チーム",
        [
          ...(!teams.length
            ? [["", t("選択してください")] as [string, string]]
            : []),
          ...teams.map((v): [string, string] => [v.id, v.name]),
        ],
        settings.teamId,
        (teamId) => void chooseTeam(teamId),
        "teamId",
        busy && !teams.length,
      ),
      select(
        "スプリント",
        [
          ...(!iterations.length
            ? [["", t("選択してください")] as [string, string]]
            : []),
          ...iterations.map((v): [string, string] => [
            v.id,
            `${v.name} (${v.start} – ${v.finish})`,
          ]),
        ],
        settings.iterationId,
        (iterationId) => {
          settings = { ...settings, iterationId, memberId: "all" };
          void load();
        },
        "iterationId",
        !iterations.length,
      ),
    );
  }
  filterbar.append(
    memberFilter(
      !live || reportReady ? data.members : new Map(),
      excludedMembers,
      (excluded) => {
        excludedMembers = excluded;
        saveFilters();
        render();
      },
      filterOpen,
    ),
    select(
      "表示",
      [
        ["chart", t("グラフ")],
        ["table", t("表")],
      ],
      settings.display,
      (display) => patch({ display: display as Settings["display"] }),
      "display",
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
      "chartStyle",
    ),
  );
  headerActions.append(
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
      "language",
    ),
  );
  header.append(identity, headerActions);
  if (!live) {
    toolbar.append(
      select(
        "チーム",
        [[settings.teamId || "demo-team", data.teamName]],
        settings.teamId || "demo-team",
        () => {},
        "teamId",
        true,
      ),
      select(
        "スプリント",
        [
          [
            settings.iterationId || "demo-sprint",
            `${data.sprintName} (${data.days[0]} – ${data.days.at(-1)})`,
          ],
        ],
        settings.iterationId || "demo-sprint",
        () => {},
        "iterationId",
        true,
      ),
    );
  }
  const options = document.createElement("details");
  options.className = "display-options";
  options.open = optionsOpen;
  const optionsTitle = document.createElement("summary");
  optionsTitle.textContent = t("表示オプション");
  const unitOption = select(
    "工数単位",
    [
      ["h", t("時間")],
      ["d", t("日")],
      ["units", t("単位")],
    ],
    settings.unit,
    (unit) => patch({ unit: unit as Settings["unit"] }),
    "unit",
  );
  const zoneContext = document.createElement("p");
  zoneContext.className = "setting-context";
  zoneContext.textContent = t("タイムゾーン: {zone}", {
    zone: settings.timeZone,
  });
  const idealOption = select(
    "理想線（キャパシティ比）",
    Array.from({ length: 101 }, (_, n): [string, string] => [
      String(n),
      `${n}%`,
    ]),
    String(settings.idealCapacityPercent),
    (value) => patch({ idealCapacityPercent: Number(value) }),
    "idealCapacityPercent",
  );
  options.append(optionsTitle, unitOption, idealOption, zoneContext);
  filterbar.append(options);
  if (!live && data.demo) {
    const preview = document.createElement("a");
    preview.href = `?demo=dashboard&lang=${settings.language}`;
    preview.textContent = t("ダッシュボード表示のデモ");
    toolbar.append(preview);
  } else {
    const refresh = document.createElement("button");
    refresh.className = "primary refresh-report";
    refresh.textContent = t("再読み込み");
    refresh.onclick = () => {
      if (!teams.length) void initializeHub();
      else if (!settings.iterationId) void chooseTeam(settings.teamId);
      else void load();
    };
    refresh.disabled = busy || (teams.length > 0 && !settings.teamId);
    toolbar.append(refresh);
  }
  const controls = document.createElement("section");
  controls.className = "control-panel";
  controls.append(toolbar, filterbar);
  app.append(header);
  if (!live && data.demo) app.append(notice);
  app.append(controls);
  if (live && (busy || message || !reportReady)) {
    const status = document.createElement("p");
    status.setAttribute("role", message ? "alert" : "status");
    status.textContent = busy
      ? t("読み込み中…")
      : message || t("チームとスプリントを選択してください。");
    app.append(status);
    return;
  }
  const displayMembers = new Map(
    [...data.members].filter(
      ([id]) =>
        !excludedMembers.includes(id) &&
        (settings.memberId === "all" || settings.memberId === id),
    ),
  );
  if (!displayMembers.size) {
    const empty = document.createElement("p");
    empty.setAttribute("role", "status");
    empty.textContent = data.members.size
      ? t("表示対象がありません。メンバーの選択を確認してください。")
      : t("このSprintには日あたりのCapacityが設定されたメンバーがいません。");
    app.append(empty);
    return;
  }
  const visibleData = { ...data, members: displayMembers };
  if (settings.display === "table")
    app.append(renderDailyTable(visibleData, settings));
  else {
    const charts = buildBurndowns({
      idealCapacityPercent: settings.idealCapacityPercent,
      ...visibleData,
      timeZone: settings.timeZone,
    });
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
  const effortNote = document.createElement("p");
  effortNote.className = "muted effort-policy";
  effortNote.textContent = t(
    "未入力の工数は0として集計します。履歴の取得失敗は0にせずエラーにします。理想線は予定Capacityの残量です。",
  );
  const notes = document.createElement("details");
  notes.className = "report-notes";
  const notesTitle = document.createElement("summary");
  notesTitle.textContent = t("集計について");
  notes.append(notesTitle, note, effortNote);
  app.append(notes);
}
async function load() {
  const current = ++generation;
  if (live) {
    reportReady = false;
    message = "";
    busy = Boolean(settings.teamId && settings.iterationId);
    render();
    if (!busy) return;
  } else app.textContent = t("読み込み中…");
  try {
    if (settings.source === "demo") data = demoData();
    else {
      const resolved = await resolveSprint(live!, { ...settings });
      const loaded = await live!.load(resolved);
      if (current !== generation) return;
      settings = {
        ...settings,
        teamId: resolved.teamId,
        iterationId: resolved.iterationId,
      };
      data = loaded;
    }
    if (current !== generation) return;
    reportReady = true;
    busy = false;
    render();
  } catch (error) {
    if (current !== generation) return;
    if (live) {
      busy = false;
      message = t("読み込めませんでした。{message}", {
        message: error instanceof Error ? error.message : String(error),
      });
      render();
      return;
    }
    app.textContent = t("読み込めませんでした。{message}", {
      message: error instanceof Error ? error.message : String(error),
    });
    const retry = document.createElement("button");
    retry.textContent = t("設定");
    retry.onclick = showConfiguration;
    app.append(retry);
  }
}
async function chooseTeam(teamId: string) {
  const current = ++generation;
  settings = { ...settings, teamId, iterationId: "", memberId: "all" };
  if (preferences) {
    const { excludedMembers: excluded, ...view } = preferences.read(teamId);
    excludedMembers = excluded;
    settings = { ...settings, ...view, timeZone: automaticTimeZone };
  }
  iterations = [];
  reportReady = false;
  message = "";
  busy = Boolean(teamId);
  render();
  if (!teamId) return;
  try {
    const choices = await live!.iterations(teamId);
    if (current !== generation) return;
    iterations = choices;
    const today = localDay(new Date().toISOString(), settings.timeZone);
    settings.iterationId = initialSprint(choices, today);
    busy = false;
    await load();
  } catch (error) {
    if (current !== generation) return;
    busy = false;
    message = t("読み込めませんでした。{message}", {
      message: error instanceof Error ? error.message : String(error),
    });
    render();
  }
}
async function initializeHub() {
  busy = true;
  message = "";
  render();
  try {
    teams = await live!.teams();
    const sdk = await import("azure-devops-extension-sdk");
    const contextTeam = sdk.getTeamContext()?.id;
    await chooseTeam(
      teams.find((v) => v.id === contextTeam)?.id ?? teams[0]?.id ?? "",
    );
  } catch (error) {
    busy = false;
    message = t("読み込めませんでした。{message}", {
      message: error instanceof Error ? error.message : String(error),
    });
    render();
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
  if (!import.meta.env.DEV && !params.has("view")) {
    app.textContent = t("Azure DevOpsから開いてください。");
    return;
  }
  if (params.has("view")) {
    app.textContent = t("Azure DevOpsに接続しています…");
    const bridge = await import("./dashboard/bridge");
    if (params.get("view") === "hub") {
      live = await bridge.initializeHost();
      automaticTimeZone = bridge.automaticTimeZone;
      preferences = new HubPreferences(bridge.preferenceScope);
      settings = {
        ...defaults,
        language: savedLanguage(),
        timeZone: automaticTimeZone,
      };
      const sdk = await import("azure-devops-extension-sdk");
      await initializeHub();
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
