/** Match Timeline's host-theme detection. Host theme wins over OS preference;
 * CSS handles OS preference only for SDK-free previews. Theme changes update
 * colors in place, without rebuilding charts or fetching report data.
 */
export function applyHostTheme() {
  const background = getComputedStyle(document.body)
    .getPropertyValue("--background-color")
    .trim();
  const sample = document.createElement("span");
  sample.style.color =
    background && CSS.supports("color", background) ? background : "#ffffff";
  sample.style.display = "none";
  document.body.append(sample);
  const rgb = getComputedStyle(sample)
    .color.match(/[\d.]+/g)
    ?.slice(0, 3)
    .map(Number);
  sample.remove();
  document.documentElement.dataset.hostTheme =
    rgb && rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722 < 128
      ? "dark"
      : "light";
}

export function watchHostTheme() {
  window.addEventListener("themeApplied", applyHostTheme);
}
