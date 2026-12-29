import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
const server = spawn(process.execPath, ["scripts/serve-native.mjs"], {
  env: { ...process.env, NATIVE_TEST_PORT: "8083" },
  stdio: "pipe",
});
let serverError = "";
server.stderr.on("data", (b) => {
  serverError += b;
});
const browser = await chromium.launch();
let checks = 0;
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch("http://127.0.0.1:8083")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
    if (i === 99)
      throw Error(serverError || "Native test server did not start");
  }
  const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
    }),
    page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const form = (title) => page.getByTestId("form-" + title),
    button = (name, scope = page) =>
      scope.getByRole("button", { name, exact: true });
  const workspace = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("routine-builder:v1")));
  async function more() {
    await page.getByText("More", { exact: true }).last().click();
    await expect(
      page.getByText("Your whole everyday", { exact: true }),
    ).toBeVisible();
  }
  async function section(name) {
    await more();
    await button(name).first().click();
  }
  async function save(title) {
    await button("Save", form(title)).click();
  }
  await page.goto("http://127.0.0.1:8083");
  await expect(page.getByText("Your daily rhythm")).toBeVisible();
  await expect.poll(async () => !!(await workspace())?.days).toBe(true);
  await more();
  await page.getByLabel("Tracker name", { exact: true }).fill("Sleep");
  await page.getByLabel("Field name", { exact: true }).fill("Hours");
  await page.getByLabel("Unit", { exact: true }).fill("h");
  await page.getByLabel("Daily goal", { exact: true }).fill("8");
  await page.getByText("Create tracker", { exact: true }).click();
  await page.getByLabel("Hours", { exact: true }).fill("8");
  await page.getByText("Save entry", { exact: true }).click();
  await expect
    .poll(async () => (await workspace()).trackers[0].entries.length)
    .toBe(1);
  const fieldId = (await workspace()).trackers[0].fields[0].id;
  await button("Sleep").click();
  await form("Field: Hours")
    .getByLabel("Field name", { exact: true })
    .fill("Sleep hours");
  await save("Field: Hours");
  await expect
    .poll(async () => (await workspace()).trackers[0].fields[0].name)
    .toBe("Sleep hours");
  expect((await workspace()).trackers[0].entries[0].values[fieldId]).toBe("8");
  console.log("PASS native tracker schema edits preserve logged history");
  checks++;
  const before = await workspace();
  await section("Routines");
  const block = before.blocks[0];
  await button(block.title).click();
  await form("Edit " + block.title)
    .getByLabel("Title", { exact: true })
    .fill("My future morning");
  await form("Edit " + block.title)
    .getByLabel("Time", { exact: true })
    .fill("09:15");
  await save("Edit " + block.title);
  await expect
    .poll(async () => (await workspace()).blocks[0].title)
    .toBe("My future morning");
  expect(
    Object.values((await workspace()).days).some((d) =>
      d.blocks.some((b) => b.id === block.id && b.title === block.title),
    ),
  ).toBe(true);
  console.log("PASS native routine edits preserve the current day snapshot");
  checks++;
  await section("Training plans");
  await form("Create a training template")
    .getByLabel("Template name")
    .fill("Home strength");
  await save("Create a training template");
  const add = form("Add prescription to Home strength");
  await add.getByLabel("Exercise name").fill("Floor press");
  await add.getByLabel("Muscle group").fill("chest");
  await add.getByLabel("Weight kg").fill("10");
  await add.getByLabel("Rest seconds").fill("60");
  await save("Add prescription to Home strength");
  await button("Start Home strength").click();
  await page.getByText("Gym", { exact: true }).last().click();
  await expect(
    page.getByText("Floor press", { exact: true }).first(),
  ).toBeVisible();
  const effort = form("Set 1 effort");
  await effort.getByLabel("RPE (1–10, optional)").fill("8");
  await save("Set 1 effort");
  await page.getByLabel("Complete set", { exact: true }).first().click();
  await expect
    .poll(
      async () => (await workspace()).activeWorkout.exercises[0].sets[0].rpe,
    )
    .toBe(8);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          Number(localStorage.getItem("routine-rest-deadline")) > Date.now(),
      ),
    )
    .toBe(true);
  await page.reload();
  await page.getByText("Gym", { exact: true }).last().click();
  await expect(page.getByText(/^Rest · /)).toBeVisible();
  expect((await workspace()).activeWorkout.exercises[0].sets[0].done).toBe(
    true,
  );
  console.log(
    "PASS native prescriptions, RPE, completed sets and rest deadline survive reload",
  );
  checks++;
  await more();
  await expect(button("Enable private widget summary")).toBeVisible();
  await button("Enable private widget summary").click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("routine-widget-timeline:v1"))?.[0]
            ?.snapshot.enabled,
      ),
    )
    .toBe(true);
  expect(
    await page.evaluate(() =>
      JSON.stringify(
        JSON.parse(localStorage.getItem("routine-widget-timeline:v1")),
      ),
    ),
  ).not.toContain("My future morning");
  await button("Disable widget details").click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem("routine-widget-timeline:v1")).every(
          (e) => !e.snapshot.enabled && !e.snapshot.eventAt,
        ),
      ),
    )
    .toBe(true);
  console.log(
    "PASS widget details are opt-in, titles redacted and disabling clears published summary",
  );
  checks++;
  for (const name of [
    "Routines",
    "Training plans",
    "Meals & pantry",
    "Wardrobe",
    "Events",
    "Finance",
    "Travel",
    "Circles",
    "Review",
    "Settings",
  ]) {
    await button(name).first().click();
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      )
      .toBe(true);
  }
  expect(errors).toEqual([]);
  const templatesBefore=(await workspace()).blocks.length;
  await form('Just for today').getByLabel('One-off title').fill('One-time desk tidy');
  await save('Just for today');
  await expect.poll(async()=>Object.values((await workspace()).days).some(d=>d.blocks.some(b=>b.title==='One-time desk tidy'))).toBe(true);
  expect((await workspace()).blocks.length).toBe(templatesBefore);
  console.log(
    "PASS native module navigation has no runtime exceptions or phone-width overflow",
  );
  checks++;
  await page.screenshot({
    path: "test-results/native-smoke.png",
    fullPage: true,
  });
  await context.close();
  console.log(
    `${checks} native component workflows passed (React Native Web; device acceptance is separate).`,
  );
} finally {
  await browser.close();
  server.kill();
}
