let nextId = 0;
export function chartTooltip(container: HTMLElement) {
  const popup = document.createElement("div");
  popup.className = "chart-tooltip";
  popup.id = `pulse-chart-tooltip-${nextId++}`;
  popup.setAttribute("role", "tooltip");
  popup.hidden = true;
  container.append(popup);
  const hide = () => {
    popup.hidden = true;
  };
  container.addEventListener("wheel", hide, { passive: true });
  const bind = (target: SVGElement, text: string) => {
    const show = (event?: MouseEvent) => {
      popup.textContent = text;
      // Measure at a neutral position rather than inheriting a narrow edge placement.
      popup.style.left = "8px";
      popup.style.top = "8px";
      popup.hidden = false;
      const anchor = target.getBoundingClientRect();
      const box = popup.getBoundingClientRect();
      const x = event ? event.clientX + 12 : anchor.right + 12;
      const y = event ? event.clientY + 12 : anchor.top;
      popup.style.left = `${Math.max(8, Math.min(x, innerWidth - box.width - 8))}px`;
      popup.style.top = `${Math.max(8, Math.min(y, innerHeight - box.height - 8))}px`;
    };
    target.addEventListener("mouseenter", (event) => show(event as MouseEvent));
    target.addEventListener("mouseleave", hide);
    target.addEventListener("focus", () => show());
    target.addEventListener("blur", hide);
    target.addEventListener("click", hide);
    target.addEventListener("keydown", (event) => {
      if ((event as KeyboardEvent).key === "Escape" && !popup.hidden) {
        event.preventDefault();
        event.stopPropagation();
        hide();
      } else if (["Enter", " "].includes((event as KeyboardEvent).key)) hide();
    });
    target.setAttribute("aria-describedby", popup.id);
  };
  return { bind };
}
