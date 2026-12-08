import { expect, test } from "@playwright/test";

test("widget table names identify Azure DevOps fields and distinguish signed work changes", async ({
  page,
}) => {
  await page.goto("/?demo=widget&display=table&lang=en");
  const table = page.locator(".widget table");
  await expect(table.locator("thead th")).toHaveText([
    "Member",
    "Capacity",
    "Remaining Work change",
    "Capacity ratio",
    "Completed Work change",
  ]);
  await expect(table.locator("thead th").nth(2)).toHaveAttribute(
    "title",
    /increases minus decreases/,
  );
  await expect(table.locator("thead th").nth(4)).toHaveAttribute(
    "title",
    /Completed Work/,
  );
  const amounts = await table.locator("tbody tr").allTextContents();
  await page.goto("/?demo=widget&display=table&lang=ja");
  await expect(table.locator("thead th")).toHaveText([
    "メンバー",
    "Capacity",
    "残作業の増減",
    "キャパシティ比",
    "完了作業の増減",
  ]);
  await expect(table.locator("thead th").nth(2)).toHaveAttribute(
    "title",
    /日末の残量ではありません/,
  );
  expect(await table.locator("tbody tr").allTextContents()).toHaveLength(
    amounts.length,
  );
});
test("SDK-free previews follow the system theme and keep charts readable", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/?demo=widget&lang=en");
  await expect(page.locator("html")).not.toHaveAttribute("data-host-theme");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator(".burndown-card").first()).toHaveCSS(
    "background-color",
    "rgb(32, 41, 56)",
  );
  await expect(page.locator(".actual-line").first()).toHaveCSS(
    "stroke",
    "rgb(132, 186, 255)",
  );
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(page.locator(".burndown-card").first()).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
});

test("configuration validates dependent fields and saves bilingual settings without a preview", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?demo=config&lang=en");
  await expect(page.locator(".save-settings")).toBeEnabled();
  await page.locator('[name="teamId"]').selectOption("");
  await expect(page.locator(".save-settings")).toBeDisabled();
  await expect(page.locator('[name="iterationId"]')).toHaveValue("");
  await page.locator('[name="teamId"]').selectOption("demo-team");
  await page.locator('[name="iterationId"]').selectOption("demo-sprint");
  await page.locator('[name="memberId"]').selectOption("aki");
  await expect(
    page.getByRole("button", { name: "Configuration preview", exact: true }),
  ).toHaveCount(0);
  await page.locator('[name="language"]').selectOption("ja");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.locator(".save-settings")).toHaveText("保存");
  await page.locator('[name="display"]').selectOption("table");
  await page.locator(".save-settings").click();
  await expect(page.locator(".member-daily-table")).toHaveCount(1);
  await page.goto("/?lang=ja");
  await expect(page.locator(".member-daily-table")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("English chart, table and hourly details have translated labels", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  await expect(page.locator(".burndown-card")).toHaveCount(4);
  await page
    .locator(".burndown-card")
    .nth(1)
    .locator('[data-day="2026-12-14"]')
    .first()
    .click();
  await expect(page.locator(".intraday-dialog")).toBeVisible();
  await expect(page.locator(".hourly-candle")).not.toHaveCount(0);
  const text = await page.locator(".intraday-dialog").innerText();
  expect(text).toContain("hourly changes");
  expect(text).not.toMatch(/[\u3040-\u30ff\u3400-\u9fff]/);
  await page.keyboard.press("Escape");
  await expect(page.locator('[name="display"]')).toHaveCount(0);
  await expect(page.locator(".member-daily-table")).toHaveCount(4);
  await expect(
    page.locator(".member-daily-table").first().locator("tbody tr"),
  ).toHaveCount(14);
  expect(
    await page.locator(".member-daily-table").first().innerText(),
  ).not.toMatch(/[\u3040-\u30ff\u3400-\u9fff]/);
});

test("dashboard plots grow with the tile and retain the compact header", async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 480 });
  await page.goto("/?demo=widget&lang=en");
  const plot = page.locator(".compact-plot svg").first();
  await expect(plot).toBeVisible();
  const small = await plot.boundingBox();
  await page.setViewportSize({ width: 960, height: 720 });
  await expect
    .poll(async () => (await plot.boundingBox())?.height ?? 0)
    .toBeGreaterThan(small!.height);
  await expect
    .poll(async () => (await plot.boundingBox())?.width ?? 0)
    .toBeGreaterThan(small!.width);
  await expect(page.locator(".widget-header .widget-subtitle")).toBeVisible();
  expect(await page.locator(".widget").innerText()).not.toContain("差引");
});

test("widget gutters stay stable across overflow and ratio badges match the main report", async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 280 });
  await page.goto("/?demo=widget&lang=en&member=aki");
  const content = page.locator(".widget-content");
  await expect(content).toHaveCSS("scrollbar-gutter", "stable");
  const card = page.locator(".burndown-card").first();
  await expect(card).toHaveCSS("border-radius", "10px");
  const width = (await card.boundingBox())!.width;
  expect(
    await content.evaluate((node) => node.scrollHeight > node.clientHeight),
  ).toBe(false);
  await page.goto("/?demo=widget&lang=en");
  await expect(page.locator(".burndown-card")).toHaveCount(4);
  expect(
    await content.evaluate((node) => node.scrollHeight > node.clientHeight),
  ).toBe(true);
  expect((await card.boundingBox())!.width).toBeCloseTo(width, 0);
  const ratios = await page.locator(".capacity-ratio").allTextContents();
  expect(ratios.every((text) => /^\d+\.\d%$/.test(text))).toBe(true);
  await expect(page.locator(".capacity-ratio").first()).toHaveAttribute(
    "title",
    /Remaining Work on 2026-12-16/,
  );
  await page.screenshot({
    path: "artifacts/widget-scroll-gutter.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.goto("/?lang=en");
  await expect(page.locator(".burndown-card")).toHaveCount(4);
  expect(await page.locator(".capacity-ratio").allTextContents()).toEqual(
    ratios,
  );
  const daily = page.locator(".actual-line").first();
  await expect(daily).toHaveCSS("stroke-width", "1.8px");
  await page.locator('.burndown-card [data-day="2026-12-14"]').first().click();
  await expect(page.locator(".intraday-dialog .actual-line")).toHaveCSS(
    "stroke-width",
    "1.8px",
  );
});

test("main, widget and expanded charts include full green capacity and member-specific day-off bands", async ({
  page,
}) => {
  for (const widget of [false, true]) {
    for (const style of ["candle", "combined"]) {
      await page.goto(
        widget ? `/?demo=widget&chartStyle=${style}&lang=en` : "/?lang=en",
      );
      if (!widget)
        await page.locator('[name="chartStyle"]').selectOption(style);
      const cards = page.locator(".burndown-grid > .burndown-card");
      await expect(cards).toHaveCount(4);
      await expect(page.locator(".capacity-line")).toHaveCount(4);
      const first = cards.first();
      await expect(first.locator(".capacity-line")).toHaveCSS(
        "stroke",
        "rgb(33, 134, 90)",
      );
      const paths = await first.evaluate((node) => ({
        capacity: node.querySelector(".capacity-line")!.getAttribute("d")!,
        ideal: node.querySelector(".ideal-line")!.getAttribute("d")!,
      }));
      const firstY = (path: string) =>
        Number(/^M[^,]+,([^ L]+)/.exec(path)![1]);
      expect(firstY(paths.capacity)).toBeLessThan(firstY(paths.ideal));
      expect(firstY(paths.capacity)).toBeGreaterThanOrEqual(0);
      await expect(first.locator(".burndown-plot .day-off-region")).toHaveCount(
        4,
      );
      await expect(first.locator('[data-day-off="2026-12-20"]')).toHaveCount(1);
      await expect(first.locator('[data-day-off="2026-12-08"]')).toHaveCount(0);
      await expect(
        cards.nth(1).locator('[data-day-off="2026-12-08"]'),
      ).toHaveCount(1);
      await expect(
        cards.nth(2).locator('[data-day-off="2026-12-08"]'),
      ).toHaveCount(0);
      await first.locator(".expand-chart").click();
      await expect(page.locator(".chart-dialog .capacity-line")).toHaveCount(1);
      await expect(
        page.locator(".chart-dialog .burndown-plot .day-off-region"),
      ).toHaveCount(4);
      await page.keyboard.press("Escape");
    }
  }
});

test("widget member names, balances and details sit above a full-width plot for one or several members", async ({
  page,
}) => {
  for (const width of [360, 640]) {
    await page.setViewportSize({ width, height: 640 });
    for (const member of ["aki", "all"]) {
      await page.goto(`/?demo=widget&lang=en&member=${member}`);
      const cards = page.locator(".compact-burndowns .burndown-card");
      await expect(cards).toHaveCount(member === "aki" ? 1 : 4);
      for (const card of await cards.all()) {
        const header = card.locator(".chart-header");
        await expect(header.locator("h2")).toBeVisible();
        await expect(header.locator(".compact-value")).toBeVisible();
        const labels = await header
          .locator(".compact-value")
          .evaluate((node) => {
            const range = document.createRange();
            range.selectNodeContents(node.firstChild!);
            const remaining = range.getBoundingClientRect();
            const ideal = node.querySelector("small")!.getBoundingClientRect();
            return {
              remaining: {
                right: remaining.right,
                top: remaining.top,
                bottom: remaining.bottom,
              },
              ideal: { left: ideal.left, top: ideal.top, bottom: ideal.bottom },
            };
          });
        expect(labels.ideal.left).toBeGreaterThan(labels.remaining.right + 3);
        expect(labels.ideal.top).toBeLessThan(labels.remaining.bottom);
        expect(labels.ideal.bottom).toBeGreaterThan(labels.remaining.top);
        await expect(header.locator(".expand-chart")).toBeVisible();
        const drawing = card.locator(".compact-plot svg");
        await expect(drawing).toBeVisible();
        const plotBox = (await drawing.boundingBox())!;
        const headerBox = (await header.boundingBox())!;
        const cardBox = (await card.boundingBox())!;
        expect(plotBox.y).toBeGreaterThanOrEqual(
          headerBox.y + headerBox.height,
        );
        expect(Math.abs(plotBox.x - headerBox.x)).toBeLessThan(1);
        expect(Math.abs(plotBox.width - headerBox.width)).toBeLessThan(1);
        expect(cardBox.height).toBeLessThanOrEqual(160);
      }
      if (width === 640)
        await page.screenshot({
          path: `artifacts/widget-name-above-${member}.png`,
          fullPage: true,
        });
    }
  }
  await page.locator(".expand-chart").first().click();
  await expect(page.locator(".chart-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
});
