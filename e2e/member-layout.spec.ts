import { expect, test } from "@playwright/test";

test("two selected member cards stay adjacent across wide and narrow viewports", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  await expect(page.locator(".burndown-grid > .burndown-card")).toHaveCount(4);
  const filter = page.locator("details.member-filter");
  await filter.locator("summary").click();
  for (const name of ["Sora", "Yui"])
    await filter
      .getByRole("checkbox", { name: `Member ${name}`, exact: true })
      .uncheck();
  await page.locator("h1").click();
  const cards = page.locator(".burndown-grid > .burndown-card");
  await expect(cards).toHaveCount(2);
  for (const width of [1400, 1920, 2100, 760, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(async () => {
        const first = (await cards.nth(0).boundingBox())!;
        const second = (await cards.nth(1).boundingBox())!;
        return Math.abs(first.y - second.y) < 1
          ? second.x - first.x - first.width
          : second.y - first.y - first.height;
      })
      .toBeCloseTo(18, 0);
    const first = (await cards.nth(0).boundingBox())!;
    const second = (await cards.nth(1).boundingBox())!;
    expect(first.width).toBeLessThanOrEqual(560);
    if (width >= 1400) expect(second.y).toBeCloseTo(first.y, 0);
    if (width === 390) expect(second.x).toBeCloseTo(first.x, 0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.screenshot({
    path: "artifacts/two-member-layout.png",
    fullPage: true,
  });
});
