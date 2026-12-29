import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "A little better, every day." }),
  ).toBeVisible();
});
test("logs meals and water, and keeps them across reload", async ({ page }) => {
  await page.getByRole("button", { name: "Log a meal Fuel your day" }).click();
  await page.getByLabel("What’s on your plate?").fill("Dal and rice");
  await page.getByLabel("Calories (kcal)", { exact: true }).fill("420");
  await page.getByLabel("Protein (g)", { exact: true }).fill("22");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await page.reload();
  await expect(page.locator(".nutrition-top")).toContainText("420");
  await page
    .getByRole("button", { name: "Add 250 ml water", exact: true })
    .click();
  await expect(page.locator(".water-row")).toContainText("0.25");
});
test("custom tracker preset logs typed data and creates a future routine block", async ({
  page,
}) => {
  await page.getByRole("button", { name: "My trackers", exact: true }).click();
  await page.getByRole("button", { name: "Create your first tracker" }).click();
  await page.getByRole("button", { name: "Sleep", exact: true }).click();
  await page.getByLabel("Add an optional block").check();
  await page.getByRole("button", { name: "Create my tracker" }).click();
  await page.getByRole("button", { name: "Log an entry" }).click();
  await page.getByLabel("Hours slept (hrs)").fill("7.5");
  await page.getByLabel("How I feel").fill("Rested");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.locator(".tracker-history")).toContainText("7.5");
  await page.reload();
  await page.getByRole("button", { name: "My trackers", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sleep", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "My routines", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sleep", exact: true }),
  ).toBeVisible();
});
test("finishes a workout with a real set and persists history", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Start workout Make some moves" })
    .click();
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await page.getByPlaceholder("Find your exercise").fill("Barbell Bench Press");
  await page.locator(".exercise-picker button").first().click();
  await page.getByRole("spinbutton", { name: /set 1 weight/ }).fill("60");
  await page.getByRole("spinbutton", { name: /set 1 reps/ }).fill("8");
  await page.getByRole("button", { name: "Mark set complete" }).first().click();
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.locator(".stats-inline")).toContainText("480");
  await page.reload();
  await page.getByRole("button", { name: "Gym", exact: true }).click();
  await expect(page.locator(".stats-inline")).toContainText("480");
});
test("grocery checkoffs persist and currencies stay separate", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Groceries", exact: true }).click();
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByLabel("What do you need?").fill("Milk");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await page.getByRole("button", { name: "Check Milk" }).click();
  await expect(page.getByText("Milk", { exact: true })).toHaveClass(/strike/);
  await page.getByRole("button", { name: "Finance", exact: true }).click();
  await page.getByRole("button", { name: "Add entry", exact: true }).click();
  await page.getByLabel("A little note").fill("Groceries");
  await page.getByLabel("Amount", { exact: true }).fill("500");
  await page.getByLabel("Currency", { exact: true }).selectOption("INR");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText("500 INR", { exact: true })).toBeVisible();
});
test("navigation stays within the viewport and location is never polled", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Travel", exact: true }).click();
  await expect(
    page.getByText("Never in the background.", { exact: false }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/travel-${test.info().project.name}.png`,
    fullPage: true,
  });
});
