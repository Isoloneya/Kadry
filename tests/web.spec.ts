import { test, expect, Page } from "@playwright/test";
import { shift } from "../packages/rules/src/index.js";
async function login(page: Page, role: string) {
  page.on("pageerror", (err) => console.error(err.message));
  await page.goto("/login");
  await page.locator("input[type=email]").fill(role + "@kadry.test");
  await page.locator("input[type=password]").fill("kadry-demo");
  await page.getByText("Увійти", { exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Мої заявки", { timeout: 15000 });
}
async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: (process.env.SCREENSHOTS ? "docs/" : "test-results/") + name + ".png",
    fullPage: true,
  });
}
test("Кабінет, календар і перевірки форми", async ({ page }) => {
  await page.goto("/login");
  await page.locator("form").waitFor();
  await shot(page, "login");
  await login(page, "admin");
  await shot(page, "requests");
  await page.getByText("Нова заявка").click();
  const inputs = page.locator("input[type=date]");
  const today = (await inputs.first().getAttribute("min")) as string;
  await inputs.first().fill(shift(today, 8));
  await inputs.last().fill(shift(today, 11));
  await expect(page.getByRole("alert")).toContainText("Перетин");
  await inputs.last().fill(shift(today, 83));
  await expect(page.getByRole("alert")).toContainText("60");
  await inputs.first().fill(shift(today, 72));
  await inputs.last().fill(shift(today, 78));
  await expect(page.getByText("Подати заявку")).toBeEnabled();
  await page.locator("h1").click();
  await shot(page, "new");
  await page.getByText("Календар", { exact: true }).click();
  await page.locator(".calendar").waitFor();
  if (!(await page.locator(".event").count()))
    await page.getByLabel("Вперед").click();
  await expect(page.locator(".event").first()).toBeVisible();
  await shot(page, "calendar");
  await page.getByText("Погодження", { exact: false }).first().click();
  await page.locator("tbody tr").first().click();
  await shot(page, "approvals");
  await page.getByLabel("Закрити").click();
  await page.getByText("Звіти").click();
  const from = page.locator("input[type=date]").first();
  await page
    .locator("input[type=date]")
    .last()
    .fill(Number((await from.inputValue()).slice(0, 4)) + 1 + "-12-31");
  await page.getByText("Сформувати").click();
  await expect(page.getByText("Завантажити CSV")).toBeEnabled();
  const file = page.waitForEvent("download");
  await page.getByText("Завантажити CSV").click();
  expect((await file).suggestedFilename()).toContain(".csv");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const url of [
    "requests",
    "calendar",
    "employees",
    "admin/holidays",
    "reports",
    "requests/new",
    "approvals",
  ]) {
    await page.goto("/" + url);
    await page.locator("h1").waitFor();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      url,
    ).toBeLessThanOrEqual(390);
    if (url === "calendar")
      expect(await page.locator(".calendar button").count()).toBe(7);
    if (url === "requests") await shot(page, "mobile");
  }
});
test("Працівник подає, керівник погоджує, працівник скасовує", async ({
  page,
  browser,
}) => {
  await login(page, "employee");
  await page.goto("/reports");
  await expect(page).toHaveURL(/\/requests$/);
  await page.getByText("Нова заявка").click();
  const inputs = page.locator("input[type=date]");
  const today = (await inputs.first().getAttribute("min")) as string;
  await inputs.first().fill(shift(today, 100));
  await inputs.last().fill(shift(today, 106));
  await page.locator("textarea").fill("Особисті справи");
  await page.getByText("Подати заявку").click();
  await expect(page.locator("tbody tr").first()).toContainText("На розгляді");
  const manager = await browser.newPage();
  await login(manager, "manager");
  await manager.locator('nav a[href="/approvals"]').click();
  await manager.locator("tbody tr").first().click();
  await expect(manager.getByRole("dialog")).toContainText("Особисті справи");
  await manager.locator("textarea").fill("Підтверджую");
  await manager.getByText("Погодити", { exact: true }).click();
  await expect(manager.getByRole("dialog")).toHaveCount(0);
  await manager.close();
  await page.reload();
  await expect(page.locator("tbody tr").first()).toContainText("Погоджено");
  await page.locator("tbody tr").first().click();
  await expect(page.getByRole("dialog")).toContainText("Підтверджую");
  await page.getByText("Скасувати заявку").click();
  await page.getByText("Підтвердити скасування").click();
  await expect(page.locator("tbody tr").first()).toContainText("Скасовано");
  await page.context().setOffline(true);
  await expect(page.locator(".offline")).toBeVisible();
  await page.context().setOffline(false);
});
test("HR створює запрошення й редагує довідник", async ({ page }) => {
  await login(page, "hr");
  await page.getByText("Працівники", { exact: true }).click();
  await page.getByText("Додати працівника").click();
  await page.locator("[name=name]").fill("Дарина Левченко");
  await page
    .locator("[name=email]")
    .fill("daryna" + Date.now() + "@kadry.test");
  await page.locator("[name=position]").fill("Аналітикиня");
  await page.getByText("Створити запрошення").click();
  await expect(page.getByRole("dialog").locator("input[readonly]")).toHaveValue(
    /login#setup=/,
  );
  await page.getByLabel("Закрити").click();
  await page.getByText("Довідники", { exact: true }).click();
  await page.getByText("Підрозділи", { exact: true }).click();
  await page.getByText("Додати", { exact: true }).click();
  await page.locator("[name=name]").fill("Аналітика");
  await page.getByText("Зберегти", { exact: true }).click();
  await page
    .locator(".list")
    .filter({ hasText: "Аналітика" })
    .getByLabel("Видалити")
    .click();
  await page.getByRole("dialog").getByText("Видалити", { exact: true }).click();
  await expect(
    page.locator(".list").filter({ hasText: "Аналітика" }),
  ).toHaveCount(0);
});
