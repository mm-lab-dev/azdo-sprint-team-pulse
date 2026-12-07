import { t, setLanguage } from "../i18n";
import { validSettings, type Settings } from "./settings";
import type { Choice, Iteration, PulseRepository } from "../data/repository";
import { demoRepository } from "../data/demo-repository";
import { renderWidget } from "./widget";
import { localDay } from "../domain/progress";

export async function resolveSprint(
  repo: PulseRepository,
  settings: Settings,
): Promise<Settings> {
  if (!settings.followCurrent) return settings;
  const today = localDay(new Date().toISOString(), settings.timeZone);
  const current = (await repo.iterations(settings.teamId)).filter(
    (s) => s.start <= today && today <= s.finish,
  );
  if (current.length !== 1)
    throw new Error(
      t("現在のスプリントを一意に特定できません。日付を確認してください。"),
    );
  return { ...settings, iterationId: current[0]!.id };
}
export class ConfigurationPanel {
  readonly element = document.createElement("section");
  settings: Settings;
  valid = false;
  private teams: Choice[] = [];
  private iterations: Iteration[] = [];
  private members: Choice[] = [];
  private generation = 0;
  private message = "";
  private busy = false;
  constructor(
    initial: Settings,
    private live?: PulseRepository,
    private changed: (settings: Settings, valid: boolean) => void = () => {},
  ) {
    this.settings = { ...initial };
    this.element.className = "configuration";
    void this.refresh();
  }
  private repository() {
    return this.settings.source === "demo" ? demoRepository : this.live;
  }
  private notify() {
    const today = localDay(new Date().toISOString(), this.settings.timeZone);
    const currentCount = this.iterations.filter(
      (s) => s.start <= today && today <= s.finish,
    ).length;
    this.valid =
      !this.busy &&
      !this.message &&
      validSettings(this.settings) &&
      this.teams.some((t) => t.id === this.settings.teamId) &&
      (this.settings.followCurrent
        ? currentCount === 1
        : this.iterations.some((s) => s.id === this.settings.iterationId)) &&
      (this.settings.memberId === "all" ||
        this.members.some((m) => m.id === this.settings.memberId));
    this.changed({ ...this.settings }, this.valid);
  }
  private async refresh() {
    const generation = ++this.generation;
    this.busy = true;
    this.message = "";
    this.notify();
    this.render();
    try {
      const repository = this.repository();
      if (!repository)
        throw new Error(t("実データはホスト上でのみ取得できます。"));
      const teams = await repository.teams();
      if (generation !== this.generation) return;
      this.teams = teams;
      if (
        this.settings.teamId &&
        teams.some((t) => t.id === this.settings.teamId)
      ) {
        const [iterations, members] = await Promise.all([
          repository.iterations(this.settings.teamId),
          repository.members(this.settings.teamId),
        ]);
        if (generation !== this.generation) return;
        this.iterations = iterations;
        this.members = members;
      } else {
        this.iterations = [];
        this.members = [];
      }
    } catch (error) {
      if (generation === this.generation)
        this.message = error instanceof Error ? error.message : String(error);
    } finally {
      if (generation === this.generation) {
        this.busy = false;
        this.notify();
        this.render();
      }
    }
  }
  private patch(patch: Partial<Settings>, reload = false) {
    this.settings = { ...this.settings, ...patch };
    setLanguage(this.settings.language);
    if (reload) void this.refresh();
    else {
      this.notify();
      this.render();
    }
  }
  private render() {
    setLanguage(this.settings.language);
    this.element.replaceChildren();
    const heading = document.createElement("h1");
    heading.textContent = `Sprint Team Pulse · ${t("設定")}`;
    this.element.append(heading);
    const form = document.createElement("div");
    form.className = "configuration-fields";
    const choice = (
      key: keyof Settings,
      label: string,
      options: Choice[],
      change: (value: string) => void,
      disabled = false,
    ) => {
      const wrapper = document.createElement("label");
      wrapper.textContent = t(label);
      const control = document.createElement("select");
      control.name = key;
      options.forEach((o) => control.add(new Option(o.name, o.id)));
      control.value = String(this.settings[key]);
      control.disabled = disabled;
      control.onchange = () => change(control.value);
      wrapper.append(control);
      form.append(wrapper);
    };
    const opts = (...values: string[][]) =>
      values.map(([id, name]) => ({ id: id!, name: t(name!) }));
    choice(
      "language",
      "言語",
      opts(["auto", "自動"], ["ja", "日本語"], ["en", "English"]),
      (language) => this.patch({ language: language as Settings["language"] }),
    );
    choice(
      "source",
      "データソース",
      this.live
        ? opts(["azure", "Azure DevOps"], ["demo", "サンプルデータ"])
        : opts(["demo", "サンプルデータ"]),
      (source) =>
        this.patch(
          {
            source: source as Settings["source"],
            teamId: "",
            iterationId: "",
            memberId: "all",
          },
          true,
        ),
    );
    choice(
      "teamId",
      "チーム",
      [{ id: "", name: t("選択してください") }, ...this.teams],
      (teamId) =>
        this.patch({ teamId, iterationId: "", memberId: "all" }, true),
      this.busy,
    );
    const follow = document.createElement("label");
    follow.className = "checkbox-label";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "followCurrent";
    checkbox.checked = this.settings.followCurrent;
    checkbox.disabled = this.busy;
    checkbox.onchange = () => this.patch({ followCurrent: checkbox.checked });
    follow.append(
      checkbox,
      document.createTextNode(t("現在のスプリントを自動選択")),
    );
    form.append(follow);
    choice(
      "iterationId",
      "スプリント",
      [
        { id: "", name: t("選択してください") },
        ...this.iterations.map((s) => ({
          ...s,
          name: `${s.name} (${s.start} – ${s.finish})`,
        })),
      ],
      (iterationId) => this.patch({ iterationId }),
      this.busy || this.settings.followCurrent,
    );
    choice(
      "memberId",
      "メンバー",
      [{ id: "all", name: t("全員") }, ...this.members],
      (memberId) => this.patch({ memberId }),
      this.busy,
    );
    choice(
      "display",
      "表示",
      opts(["chart", "グラフ"], ["table", "表"]),
      (display) => this.patch({ display: display as Settings["display"] }),
    );
    choice(
      "chartStyle",
      "グラフ形式",
      opts(["candle", "ローソク足＋終値線"], ["combined", "線＋増減の棒"]),
      (chartStyle) =>
        this.patch({ chartStyle: chartStyle as Settings["chartStyle"] }),
      this.settings.display !== "chart",
    );
    const zones = [
      ...new Set([
        this.settings.timeZone,
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        "Asia/Tokyo",
        "UTC",
        "America/New_York",
        "Europe/London",
      ]),
    ];
    choice(
      "timeZone",
      "タイムゾーン",
      zones.map((id) => ({ id, name: id })),
      (timeZone) => this.patch({ timeZone }),
    );
    choice("unit", "工数単位", opts(["h", "時間"], ["units", "単位"]), (unit) =>
      this.patch({ unit: unit as Settings["unit"] }),
    );
    const note = document.createElement("p");
    note.className = "muted";
    note.textContent =
      t("稼働日・休暇・キャパシティはAzure DevOpsのチーム設定を使用します。") +
      " " +
      t("工数とキャパシティの単位をそろえてください。");
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = this.busy
      ? t("読み込み中…")
      : this.message ||
        (!this.valid
          ? t("チームとスプリントを選択してください。")
          : t("設定を保存するとウィジェットに反映されます。"));
    const retry = document.createElement("button");
    retry.textContent = t("再読み込み");
    retry.onclick = () => void this.refresh();
    retry.disabled = this.busy;
    const preview = document.createElement("button");
    preview.textContent = t("設定プレビュー");
    preview.disabled = !this.valid;
    const previewBox = document.createElement("div");
    previewBox.className = "configuration-preview";
    preview.onclick = async () => {
      const generation = this.generation,
        snapshot = JSON.stringify(this.settings);
      preview.disabled = true;
      previewBox.textContent = t("読み込み中…");
      try {
        const repo = this.repository()!;
        const resolved = await resolveSprint(repo, this.settings);
        const data = await repo.load(resolved);
        if (
          generation === this.generation &&
          snapshot === JSON.stringify(this.settings)
        )
          previewBox.replaceChildren(renderWidget(resolved, data));
      } catch (error) {
        previewBox.textContent =
          error instanceof Error ? error.message : String(error);
      } finally {
        preview.disabled = !this.valid;
      }
    };
    this.element.append(form, note, status, retry, preview, previewBox);
  }
}
