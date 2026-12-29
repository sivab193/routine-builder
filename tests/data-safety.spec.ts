import { test, expect } from "@playwright/test";
test("corrupt saved data is preserved rather than overwritten by a fresh workspace", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "A little better, every day." }),
  ).toBeVisible();
  await page.evaluate(() =>
    localStorage.setItem("routine-builder:v1", "{recover-me"),
  );
  await page.reload();
  await expect(
    page.getByText("Your saved data could not be opened.", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add 250 ml water", exact: true })
    .click();
  expect(
    await page.evaluate(() => localStorage.getItem("routine-builder:v1")),
  ).toBe("{recover-me");
});
test("a second tab pauses saving instead of overwriting unseen changes", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "A little better, every day." }),
  ).toBeVisible();
  const second = await context.newPage();
  await second.goto("/");
  await expect(
    second.getByRole("heading", { name: "A little better, every day." }),
  ).toBeVisible();
  await second
    .getByRole("button", { name: "Add 250 ml water", exact: true })
    .click();
  await expect(
    page.getByText("Another tab changed this workspace.", { exact: false }),
  ).toBeVisible();
  const before = await second.evaluate(() =>
    localStorage.getItem("routine-builder:v1"),
  );
  await page
    .getByRole("button", { name: "Add 250 ml water", exact: true })
    .click();
  expect(
    await second.evaluate(() => localStorage.getItem("routine-builder:v1")),
  ).toBe(before);
  await second.close();
});
test("dialogs support Escape and return focus to their opener", async ({
  page,
}) => {
  await page.goto("/");
  const opener = page.getByRole("button", { name: "Add a block", exact: true });
  await opener.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(opener).toBeFocused();
});
