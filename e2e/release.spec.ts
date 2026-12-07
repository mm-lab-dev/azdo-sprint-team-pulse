import { expect, test } from "@playwright/test";

test("configuration validates dependent fields, previews and saves bilingual settings", async ({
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
  await page
    .getByRole("button", { name: "Configuration preview", exact: true })
    .click();
  await expect(
    page.locator(".configuration-preview .burndown-card"),
  ).toHaveCount(1);
  await page.locator('[name="language"]').selectOption("ja");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.locator(".save-settings")).toHaveText("保存");
  await page.locator('[name="display"]').selectOption("table");
  await page.locator(".save-settings").click();
  await expect(page.locator(".member-header")).toHaveCount(1);
  await page.goto("/?lang=ja");
  await expect(page.locator(".member-header")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("English chart, table and hourly details have translated labels", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  await expect(page.locator(".burndown-card")).toHaveCount(5);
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
  await page.locator(".toolbar select").nth(1).selectOption("table");
  await expect(page.locator("tbody tr")).toHaveCount(14);
  expect(await page.locator("table").innerText()).not.toMatch(
    /[\u3040-\u30ff\u3400-\u9fff]/,
  );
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
