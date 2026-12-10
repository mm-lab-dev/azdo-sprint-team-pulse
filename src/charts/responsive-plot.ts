/** Observe the allocated chart cell; disconnect automatically when its widget is removed. */
class ResponsivePlot extends HTMLElement {
  renderSize?: (width: number, height: number) => void;
  private observer?: ResizeObserver;
  private previousSize = "";

  connectedCallback() {
    this.observer?.disconnect();
    this.previousSize = "";
    this.observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const width = entry.contentRect.width,
        height = entry.contentRect.height;
      const size = `${width}:${height}`;
      if (width <= 20 || height <= 16 || size === this.previousSize) return;
      this.previousSize = size;
      this.renderSize?.(width, height);
    });
    this.observer.observe(this);
  }

  disconnectedCallback() {
    this.observer?.disconnect();
  }
}

if (!customElements.get("sprint-team-pulse-plot"))
  customElements.define("sprint-team-pulse-plot", ResponsivePlot);

export function responsivePlot(
  render: (width: number, height: number) => HTMLElement,
  className = "compact-plot-host",
): HTMLElement {
  const host = document.createElement(
    "sprint-team-pulse-plot",
  ) as ResponsivePlot;
  host.className = className;
  host.renderSize = (width, height) =>
    host.replaceChildren(render(width, height));
  host.addEventListener("pulse-redraw", () => {
    const { width, height } = host.getBoundingClientRect();
    if (host.isConnected && width > 20 && height > 16)
      host.renderSize?.(width, height);
  });
  return host;
}
