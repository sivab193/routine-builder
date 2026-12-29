import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "A little better, every day." }),
  ).toBeVisible();
});
test("one-off custom blocks appear today without changing recurring templates", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Add a block", exact: true }).click();
  await page.getByLabel("What would you like to do?").fill("Call home");
  await page.getByRole("button", { name: "Add to today" }).click();
  await expect(
    page.locator(".routine-row").filter({ hasText: "Call home" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Complete Call home" }).click();
  await expect(
    page.getByRole("button", { name: "Undo Call home" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "My routines", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Call home", exact: true }),
  ).toHaveCount(0);
});
test("routine editing preserves the current day snapshot", async ({ page }) => {
  await page.getByRole("button", { name: "My routines", exact: true }).click();
  const row = page
    .locator(".card.list-row")
    .filter({ hasText: "Fuel your morning" });
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  await page
    .getByLabel("What would you like to do?")
    .fill("Three nourishing meals");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("heading", { name: "Three nourishing meals" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(
    page.locator(".routine-info").filter({ hasText: "Fuel your morning" }),
  ).toBeVisible();
});
test("every screen is usable without overflow or runtime exceptions", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const label of [
    "My routines",
    "My trackers",
    "Gym",
    "Meals & water",
    "Groceries",
    "Wardrobe",
    "Events",
    "Finance",
    "Travel",
    "Circles",
    "Weekly review",
    "Settings",
    "Today",
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      label,
    ).toBe(true);
  }
  expect(errors).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/today-${info.project.name}.png`,
    fullPage: true,
  });
});
test("event entry uses explicit timezone and preserves countdown on reload", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Events", exact: true }).click();
  await page.getByRole("button", { name: "Add event", exact: true }).click();
  await page
    .getByLabel("What are you looking forward to?")
    .fill("A future milestone");
  await page
    .getByLabel("When (in the event timezone)")
    .fill("2027-08-10T09:00");
  await page.getByLabel("Event timezone", { exact: true }).fill("Asia/Kolkata");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "A future milestone", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Events", exact: true }).click();
  await expect(page.getByText("Asia/Kolkata · none · Private")).toBeVisible();
});
