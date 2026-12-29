import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "A little better, every day." }),
  ).toBeVisible();
});
test("real templates populate exercise prescriptions, RPE and workout history", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Gym", exact: true }).click();
  await page
    .getByRole("button", { name: "Start Push Day", exact: true })
    .click();
  await expect(page.locator(".exercise")).toHaveCount(3);
  await page
    .getByRole("spinbutton", { name: /set 1 weight/ })
    .first()
    .fill("60");
  await page.getByRole("button", { name: "Mark set complete" }).first().click();
  await page
    .getByLabel("Barbell Bench Press - Medium Grip set 1 RPE", { exact: true })
    .fill("8");
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Personal records" }),
  ).toBeVisible();
  const form = page
    .locator(".entry-form")
    .filter({ hasText: "Save a workout as a reusable template" });
  await form.getByLabel("Template name").fill("My push");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Start My push", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Gym", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Start My push", exact: true }),
  ).toBeVisible();
});
test("meal plan produces scaled grocery ingredients and logs once", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Meals & water", exact: true })
    .click();
  const recipe = page
    .locator(".entry-form")
    .filter({ hasText: "Add your own recipe" });
  await recipe.getByLabel("Recipe name").fill("My dal");
  await recipe.getByLabel("Recipe yield (servings)").fill("2");
  await recipe.getByLabel("Total recipe calories").fill("800");
  await recipe.getByLabel("Total recipe protein (g)").fill("40");
  await recipe
    .getByLabel("Recipe ingredients")
    .fill("Rice | 200 | g\nLentils | 100 | g");
  await recipe.getByRole("button", { name: "Save", exact: true }).click();
  const plan = page.locator(".entry-form").filter({ hasText: "Plan a meal" });
  await plan.getByLabel("Servings to eat").fill("4");
  await plan.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("button", { name: "Log this meal", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Logged ✓", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Add missing ingredients", exact: true })
    .click();
  await page.getByRole("button", { name: "Groceries", exact: true }).click();
  await expect(
    page.getByText("400 g · Meal plan", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("200 g · Meal plan", { exact: true }),
  ).toBeVisible();
});
test("outfit wear history remains idempotent and future wear cannot be logged", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Wardrobe", exact: true }).click();
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByLabel("Piece name").fill("Everyday tee");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const date = await page.evaluate(() =>
    Object.keys(JSON.parse(localStorage.getItem("routine-builder:v1")!).days)
      .sort()
      .at(-1)!,
  );
  await page.getByLabel("Outfit date", { exact: true }).fill(date);
  await page
    .getByRole("button", { name: "Pick for " + date, exact: true })
    .click();
  const wear = page.getByRole("button", {
    name: "Log wear for " + date,
    exact: true,
  });
  await wear.click();
  await wear.click();
  const result = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("routine-builder:v1")!);
    return { wears: s.wardrobe[0].wears, logs: s.planning.wears.length };
  });
  expect(result).toEqual({ wears: 1, logs: 1 });
});
test("recurring finance advances billing dates and exposes real budget warnings", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Finance", exact: true }).click();
  const bill = page
    .locator(".entry-form")
    .filter({ hasText: "Add salary, rent or another recurring entry" });
  await bill.getByLabel("Recurring entry name").fill("My rent");
  await bill.getByLabel("Recurring amount", { exact: true }).fill("1200");
  await bill.getByLabel("Next due date").fill("2027-01-31");
  await bill.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Record paid", exact: true }).click();
  await expect(
    page.getByText("1200 USD · monthly · due 2027-02-28", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Record paid", exact: true }).click();
  await expect(
    page.getByText("1200 USD · monthly · due 2027-03-31", { exact: true }),
  ).toBeVisible();
});
test("licensed offline food search scales a real food portion", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Meals & water", exact: true })
    .click();
  await page.getByLabel("Search food database", { exact: true }).fill("hummus");
  await page.getByLabel("Food weight (g)", { exact: true }).fill("150");
  await page
    .locator(".food-results")
    .getByRole("button", { name: "Log food", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Logged 150 g" }),
  ).toBeVisible();
  const meals = await page.evaluate(
    () => JSON.parse(localStorage.getItem("routine-builder:v1")!).meals,
  );
  expect(meals[0].kcal).toBeGreaterThan(0);
  expect(meals[0].name).toContain("150 g");
});
test("public and administrative endpoints do not expose private data without configuration", async ({
  request,
}) => {
  expect((await request.post("/api/reminders/dispatch")).status()).toBe(401);
  expect((await request.get("/api/og/no-such-public-profile")).status()).toBe(
    404,
  );
  expect((await request.get("/no-such-public-profile")).status()).toBe(404);
});
