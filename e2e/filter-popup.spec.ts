import { expect, test } from "@playwright/test";

test("member popup survives selection redraws and closes on outside clicks or Escape", async ({
  page,
}) => {
  await page.goto("/?lang=en");
  await expect(page.locator(".burndown-card")).toHaveCount(4);
  const menu = page.locator("details.member-filter");
  await menu.locator("summary").click();
  const member = menu.getByRole("checkbox").first();
  const name = await member.getAttribute("aria-label");
  await member.uncheck();
  await expect(menu).toHaveAttribute("open", "");
  await expect(
    menu.getByRole("checkbox", { name: name!, exact: true }),
  ).not.toBeChecked();
  await page.locator("h1").click();
  await expect(menu).not.toHaveAttribute("open");
  await menu.locator("summary").click();
  await expect(
    menu.getByRole("checkbox", { name: name!, exact: true }),
  ).not.toBeChecked();
  await menu.getByRole("button", { name: "Select all", exact: true }).click();
  await expect(menu).toHaveAttribute("open", "");
  await expect(page.locator(".burndown-card")).toHaveCount(4);
  await menu.getByRole("checkbox").first().focus();
  await page.keyboard.press("Escape");
  await expect(menu).not.toHaveAttribute("open");
  await expect(menu.locator("summary")).toBeFocused();
  await menu.locator("summary").click();
  await page.locator("details.display-options summary").click();
  await expect(menu).not.toHaveAttribute("open");
});
