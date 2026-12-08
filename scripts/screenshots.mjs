import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const root = resolve(".");
mkdirSync(resolve(".cache/tmp"), { recursive: true });
process.env.TEMP = process.env.TMP = resolve(".cache/tmp");
mkdirSync(resolve("resources/readme"), { recursive: true });
const base = process.env.DEMO_URL || "http://127.0.0.1:5175";
const widgetOnly = process.argv.includes("--widget-only");
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw new Error("Screenshots must use the local synthetic demo");
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
    deviceScaleFactor: 1,
    colorScheme: "light",
  });
  if (!widgetOnly) {
    await page.goto(`${base}/?lang=en`);
    await page.locator(".burndown-card").last().waitFor();
    await page.screenshot({
      path: resolve("resources/readme/overview.png"),
      fullPage: true,
    });
    await page
      .locator(".burndown-card")
      .nth(1)
      .locator('[data-day="2026-12-14"]')
      .first()
      .click();
    await page
      .locator(".intraday-dialog")
      .screenshot({ path: resolve("resources/readme/hourly.png") });
  }
  // Only listing captures use these synthetic daily capacities. Preserve days
  // off and all revision history so charts and assessment colors stay consistent.
  const widgetDemoRoute = "**/src/data/demo.ts*";
  await page.route(widgetDemoRoute, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        `\n
        for (const [id, daily] of [["aki", 3], ["mina", 2], ["sora", 2], ["yui", 3]]) {
          capacities.set(id, { ...capacities.get(id), activities: [daily] });
        }
      `,
    });
  });
  const checkWidgetAssessments = async () => {
    await page.locator(".burndown-card").last().waitFor();
    for (const status of ["met", "short", "partial", "off"])
      if (!(await page.locator(`.daily-cell[data-status="${status}"]`).count()))
        throw new Error(`Widget screenshot is missing assessment: ${status}`);
  };
  await page.setViewportSize({ width: 960, height: 640 });
  await page.goto(`${base}/?demo=widget&lang=en`);
  await checkWidgetAssessments();
  await page.screenshot({ path: resolve("resources/readme/dashboard.png") });
  await page.setViewportSize({ width: 640, height: 480 });
  await page.goto(`${base}/?demo=widget&lang=en`);
  await checkWidgetAssessments();
  await page.screenshot({ path: resolve("resources/dashboard-preview.png") });
  await page.unroute(widgetDemoRoute);
  if (!widgetOnly) {
    await page.setViewportSize({ width: 780, height: 1000 });
    await page.goto(`${base}/?demo=config&lang=en`);
    await page.locator(".save-settings:not(:disabled)").waitFor();
    await page
      .locator("#app")
      .screenshot({ path: resolve("resources/readme/configuration.png") });
    await page.setContent(
      '<canvas id="icon" width="128" height="128"></canvas>',
    );
    const icon = await page.evaluate(() => {
      const canvas = document.querySelector("canvas");
      const c = canvas.getContext("2d");
      c.fillStyle = "#19283f";
      c.beginPath();
      c.roundRect(0, 0, 128, 128, 24);
      c.fill();
      c.strokeStyle = "#8495af";
      c.lineWidth = 3;
      c.setLineDash([5, 5]);
      c.beginPath();
      c.moveTo(22, 30);
      c.lineTo(106, 102);
      c.stroke();
      c.setLineDash([]);
      [
        [30, 35, 53, 22, 67, "#f2ae48"],
        [62, 55, 38, 28, 76, "#5bd0c4"],
        [94, 40, 83, 29, 99, "#5bd0c4"],
      ].forEach(([x, open, close, high, low, color]) => {
        c.strokeStyle = color;
        c.fillStyle = color;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(x, high);
        c.lineTo(x, low);
        c.stroke();
        c.globalAlpha = 0.85;
        c.fillRect(x - 7, Math.min(open, close), 14, Math.abs(open - close));
        c.globalAlpha = 1;
      });
      c.strokeStyle = "#84baff";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(22, 72);
      c.lineTo(47, 57);
      c.lineTo(71, 67);
      c.lineTo(106, 92);
      c.stroke();
      return canvas.toDataURL("image/png").split(",")[1];
    });
    writeFileSync(
      resolve(root, "resources/icon.png"),
      Buffer.from(icon, "base64"),
    );
  }
  console.log(
    widgetOnly
      ? "Generated synthetic widget screenshots with mixed assessments."
      : "Generated synthetic README screenshots, dashboard preview and icon.",
  );
} finally {
  await browser.close();
}
