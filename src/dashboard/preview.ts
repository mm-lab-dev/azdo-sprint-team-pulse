import { t, language } from "../i18n";
import { defaults } from "./settings";
import { members } from "../data/demo";

export function renderDashboardPreview(): HTMLElement {
  const section = document.createElement("section");
  section.className = "dashboard-preview";
  const title = document.createElement("h1");
  title.textContent = t("ダッシュボード表示のデモ");
  const info = document.createElement("p");
  info.textContent = t(
    "簡略表示をタイル内で確認できます。サイズはデモ用の目安です。実際のAzure DevOps上の寸法は環境により異なります。",
  );
  const controls = document.createElement("div");
  controls.className = "toolbar";
  const frame = document.createElement("iframe");
  frame.title = t("Sprint Team Pulse 簡略表示");
  frame.className = "widget-preview-frame";
  const sizes = new Map([
    ["small", [480, 360]],
    ["medium", [640, 480]],
    ["wide", [960, 480]],
    ["tall", [640, 720]],
  ]);
  const addSelect = (label: string, choices: [string, string][]) => {
    const wrapper = document.createElement("label");
    wrapper.textContent = label;
    const select = document.createElement("select");
    choices.forEach(([value, name]) => select.add(new Option(name, value)));
    wrapper.append(select);
    controls.append(wrapper);
    return select;
  };
  const size = addSelect(t("タイルサイズ"), [
    ["small", t("小：480 × 360")],
    ["medium", t("中：640 × 480")],
    ["wide", t("横長：960 × 480")],
    ["tall", t("縦長：640 × 720")],
  ]);
  const display = addSelect(t("表示"), [
    ["chart", t("バーンダウン")],
    ["table", t("当日サマリー表")],
  ]);
  const member = addSelect(t("メンバー"), [["all", t("全員")], ...members]);
  const chartStyle = addSelect(t("グラフ形式"), [
    ["candle", t("ローソク足＋終値線")],
    ["combined", t("線＋増減の棒")],
  ]);
  const updateSize = () => {
    const [width, height] = sizes.get(size.value)!;
    frame.style.width = `${width}px`;
    frame.style.height = `${height}px`;
  };
  const updateContent = () => {
    const url = new URL(location.href);
    url.search = new URLSearchParams({
      demo: "widget",
      display: display.value,
      member: member.value || defaults.memberId,
      chartStyle: chartStyle.value,
      lang: language(),
    }).toString();
    frame.src = url.href;
  };
  size.addEventListener("change", updateSize);
  display.addEventListener("change", updateContent);
  member.addEventListener("change", updateContent);
  chartStyle.addEventListener("change", updateContent);
  const canvas = document.createElement("div");
  canvas.className = "dashboard-canvas";
  canvas.append(frame);
  const back = document.createElement("a");
  back.href = location.pathname;
  back.textContent = t("通常表示に戻る");
  section.append(title, info, controls, canvas, back);
  updateSize();
  updateContent();
  return section;
}
