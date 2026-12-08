import { t } from "../i18n";
import type { GraphStyle } from "../domain/candle";
const NS = "http://www.w3.org/2000/svg";
export function chartLegend(
  style: GraphStyle,
  idealPercent: number,
): HTMLElement {
  const legend = document.createElement("p");
  legend.className = "chart-legend";
  const items = [
    ["capacity", "残りキャパシティ", "line"],
    ["actual", "残作業（Remaining Work）", "line"],
    ["ideal", t("理想線（{percent}%）", { percent: idealPercent }), "line"],
    ["added", "残作業の増加", style === "candle" ? "candle" : "bar-up"],
    ["reduced", "残作業の減少", style === "candle" ? "candle" : "bar-down"],
    ...(style === "combined" ? [["scope", "追加・移管等", "scope"]] : []),
    ["day-off", "非稼働日", "band"],
  ];
  for (const [kind, label, shape] of items) {
    const item = document.createElement("span");
    item.className = `legend-item legend-${kind}`;
    const sample = document.createElementNS(NS, "svg");
    sample.setAttribute("viewBox", "0 0 28 16");
    sample.setAttribute("class", "legend-symbol");
    sample.setAttribute("aria-hidden", "true");
    const draw = (tag: string, attrs: Record<string, string | number>) => {
      const node = document.createElementNS(NS, tag);
      for (const [key, value] of Object.entries(attrs))
        node.setAttribute(key, String(value));
      sample.append(node);
    };
    if (shape === "line")
      draw("line", { x1: 1, x2: 27, y1: 8, y2: 8, class: "legend-stroke" });
    else if (shape === "candle") {
      draw("line", { x1: 14, x2: 14, y1: 1, y2: 15, class: "legend-wick" });
      draw("rect", { x: 9, y: 4, width: 10, height: 8, class: "legend-body" });
    } else if (shape === "band")
      draw("rect", { x: 1, y: 2, width: 26, height: 12, class: "legend-band" });
    else {
      draw("line", { x1: 1, x2: 27, y1: 8, y2: 8, class: "legend-zero" });
      draw("rect", {
        x: 10,
        y: shape === "bar-down" ? 8 : 1,
        width: 8,
        height: 7,
        class: shape === "scope" ? "legend-scope-bar" : "legend-body",
      });
    }
    item.append(sample, document.createTextNode(t(label!)));
    legend.append(item);
  }
  return legend;
}
