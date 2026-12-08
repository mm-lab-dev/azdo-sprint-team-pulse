import { t } from "../i18n";

export function memberFilter(
  members: ReadonlyMap<string, string>,
  excluded: readonly string[],
  changed: (excluded: string[]) => void,
  open = false,
): HTMLDetailsElement {
  const panel = document.createElement("details");
  panel.className = "multi-filter member-filter";
  panel.open = open;
  const summary = document.createElement("summary");
  const selected = [...members.keys()].filter((id) => !excluded.includes(id));
  summary.textContent = `${t("メンバー")} · ${selected.length === members.size ? t("全員") : selected.length ? t("{count}件選択", { count: selected.length }) : t("選択なし")}`;
  const fields = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = t("表示するメンバー");
  fields.append(legend);
  const actions = document.createElement("div");
  actions.className = "filter-actions";
  for (const [label, next] of [
    ["全選択", []],
    ["全解除", [...new Set([...excluded, ...members.keys()])]],
  ] as const) {
    const button = document.createElement("button");
    button.textContent = t(label);
    button.onclick = () => changed([...next]);
    actions.append(button);
  }
  fields.append(actions);
  for (const [id, name] of members) {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = !excluded.includes(id);
    checkbox.setAttribute("aria-label", t("メンバー {name}", { name }));
    checkbox.onchange = () =>
      changed(
        checkbox.checked
          ? excluded.filter((value) => value !== id)
          : [...new Set([...excluded, id])],
      );
    label.append(checkbox, name);
    fields.append(label);
  }
  panel.append(summary, fields);
  return panel;
}
