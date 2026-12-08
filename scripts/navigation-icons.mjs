import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

mkdirSync(resolve(".cache/tmp"), { recursive: true });
mkdirSync(resolve("artifacts"), { recursive: true });
process.env.TEMP = process.env.TMP = resolve(".cache/tmp");
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
});
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 180 } });
  const icons = {};
  for (const [theme, color] of [
    ["light", "#24292f"],
    ["dark", "#f0f3f6"],
  ]) {
    const png = await page.evaluate((color) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      const c = canvas.getContext("2d");
      // Draw at the 16px navigation size, exporting at 2x with transparent background.
      c.scale(2, 2);
      c.strokeStyle = color;
      c.lineWidth = 1.35;
      c.lineCap = c.lineJoin = "round";
      c.beginPath();
      c.moveTo(2, 2.5);
      c.lineTo(2, 14);
      c.lineTo(14, 14);
      c.stroke();
      c.beginPath();
      c.moveTo(4.5, 4);
      c.lineTo(7.5, 8);
      c.lineTo(10.5, 6.5);
      c.lineTo(14, 11);
      c.stroke();
      return canvas.toDataURL("image/png").split(",")[1];
    }, color);
    icons[theme] = `data:image/png;base64,${png}`;
    writeFileSync(
      resolve(`resources/hub-icon-${theme}.png`),
      Buffer.from(png, "base64"),
    );
  }
  await page.setContent(`<!doctype html><html><style>
    * { box-sizing:border-box } body { margin:0;display:flex;font:14px system-ui }
    section { width:300px;height:180px;padding:20px;background:#ededed;color:#24292f }
    section.dark { background:#242424;color:#f0f3f6 }
    h2 { margin:0 0 20px;font-size:12px;font-weight:400;opacity:.7 }
    .row { display:flex;align-items:center;gap:14px }
    .row img { width:16px;height:16px } .zoom { width:40px;height:40px;margin:20px 0 0 30px }
    </style><section><h2>Light · 16px</h2><div class="row"><img src="${icons.light}">Sprint Team Pulse</div><img class="zoom" src="${icons.light}"></section>
    <section class="dark"><h2>Dark · 16px</h2><div class="row"><img src="${icons.dark}">Sprint Team Pulse</div><img class="zoom" src="${icons.dark}"></section></html>`);
  await page.screenshot({ path: resolve("artifacts/hub-icon-preview.png") });
  console.log(
    "Generated monochrome light/dark navigation icons and synthetic preview.",
  );
} finally {
  await browser.close();
}
