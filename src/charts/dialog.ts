import { t } from "../i18n";

/** The name and close action stay reachable while member/hourly content scrolls. */
export function createChartDialog(title: string, extraClass = "") {
  const dialog = document.createElement("dialog");
  dialog.className = `chart-dialog ${extraClass}`.trim();
  dialog.setAttribute("aria-label", title);
  const header = document.createElement("header");
  header.className = "chart-dialog-header";
  const heading = document.createElement("h2");
  heading.textContent = title;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "close-chart";
  close.textContent = "×";
  close.setAttribute("aria-label", t("閉じる"));
  close.title = t("閉じる");
  close.onclick = () => dialog.close();
  header.append(heading, close);
  const content = document.createElement("div");
  content.className = "chart-dialog-content";
  dialog.append(header, content);
  dialog.addEventListener("scroll", () => {
    dialog.querySelectorAll<HTMLElement>(".chart-tooltip").forEach((popup) => {
      popup.hidden = true;
    });
  });
  return { dialog, content };
}
