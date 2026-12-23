import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import order from "./src/order.json" with { type: "json" };
test("Учебная заявка", async ({ page }) => {
  const matched = order.items.filter((i) => i.status === "matched");
  expect(matched.length).toBe(9);
  for (const i of matched)
    expect(i.quantity * i.unitPriceKopecks!).toBe(i.lineTotalKopecks);
  expect(matched.reduce((sum, i) => sum + i.lineTotalKopecks!, 0)).toBe(
    13178600,
  );
  await page.goto("/");
  await expect(page.locator("tbody tr")).toHaveCount(10);
  await expect(page.locator(".total")).toHaveText("131 786 ₽");
  for (const width of [320, 375, 768, 860, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      String(width),
    ).toBeLessThanOrEqual(width);
  }
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  async function invoice() {
    const download = page.waitForEvent("download", { timeout: 10000 });
    await page.locator(".download").click();
    const file = await download;
    const doc = await getDocument({
      data: new Uint8Array(readFileSync(await file.path())),
    }).promise;
    expect(doc.numPages).toBe(1);
    const content = await (await doc.getPage(1)).getTextContent();
    return content.items
      .map((i) => ("str" in i ? i.str : ""))
      .join("")
      .replace(/\s/g, "");
  }
  const full = await invoice();
  expect(full).toContain("131786₽");
  expect(full).toContain("Sinikon");
  const all = page.getByRole("checkbox", { name: /Все товары с ценой/ });
  await expect(all).toBeChecked();
  await all.click();
  await expect(page.locator("tbody input:checked")).toHaveCount(0);
  await expect(page.locator(".download")).toBeDisabled();
  await expect(page.getByRole("status")).toContainText(
    "выберите хотя бы один товар",
  );
  await expect(page.locator("label select option").last()).toBeDisabled();
  await page.locator("tbody input").first().check();
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.locator("label select option").last()).toBeEnabled();
  await all.click();
  await expect(page.locator("tbody input:checked")).toHaveCount(9);
  await page.locator("tbody input").first().uncheck();
  await expect(all).toHaveJSProperty("indeterminate", true);
  await expect(page.locator(".total")).toHaveText("115 482 ₽");
  const partial = await invoice();
  expect(partial).toContain("115482₽");
  expect(partial).not.toContain("Sinikon");
  await all.click();
  await expect(page.locator(".total")).toHaveText("131 786 ₽");
  const filter = page.locator("#items select");
  await filter.selectOption("pending");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody")).toContainText("DN160/110");
  await filter.selectOption("matched");
  await expect(page.locator("tbody tr")).toHaveCount(9);
  for (const index of [0, 2, 3, 1]) {
    await page.locator("label select").selectOption({ index });
    await expect(page.locator("li[aria-current]")).toHaveText(
      ["Получена", "Подбор", "Согласование", "Подтверждена"][index]!,
    );
    await expect(page.locator(".download")).toHaveCount(index ? 1 : 0);
    await expect(page.locator("tbody tr")).toHaveCount(10);
  }
});

test("Клик вне карточки отменяет редактирование заметки", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const item = page.locator(".product").first();
  const dialog = page.getByRole("dialog");
  const note = dialog.getByRole("textbox");
  await item.click();
  await note.fill("Черновик");
  await dialog.click({ position: { x: 8, y: 80 } });
  await expect(dialog).toBeVisible();
  await page.mouse.click(100, 300);
  await expect(dialog).toBeHidden();
  await item.click();
  await expect(note).toHaveValue("");
  await note.fill("Сохранённая заметка");
  await dialog.getByText("Сохранить", { exact: true }).click();
  await item.click();
  await note.fill("Новая правка");
  await page.mouse.click(100, 300);
  await expect(dialog).toBeHidden();
  await item.click();
  await expect(note).toHaveValue("Сохранённая заметка");
});

test("Карточка, заметка и согласование", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto("/");
  const item = page.locator(".product").first();
  await item.click();
  const note = page.getByRole("textbox");
  await note.fill("Уточнить диаметр");
  await page.getByText("Сохранить", { exact: true }).click();
  await page.reload();
  await expect(item).toContainText("Есть заметка");
  await item.click();
  await expect(note).toHaveValue("Уточнить диаметр");
  await page.getByText("Удалить заметку").click();
  await expect(item).not.toContainText("Есть заметка");
  await page.locator("tbody input").first().uncheck();
  await page.getByText("Проверить предложение", { exact: true }).click();
  await page.getByText("Согласовать в демо").click();
  await expect(page.locator("tbody input").first()).toBeDisabled();
  await expect(page.locator(".total")).toHaveText("115 482 ₽");
  await page.reload();
  await expect(page.locator("li[aria-current]")).toHaveText("Подтверждена");
  await expect(page.locator("tbody input:checked")).toHaveCount(8);
  await expect(page.locator(".total")).toHaveText("115 482 ₽");
  await page.getByText("Изменить состав").click();
  await expect(page.locator("tbody input").first()).toBeEnabled();
});

test("Пустая заявка, сброс и ожидание подбора", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/");
  await page.locator(".selection input").uncheck();
  await page.reload();
  await expect(page.locator(".download")).toBeDisabled();
  await expect(page.locator("tbody input:checked")).toHaveCount(0);
  await page.getByText("Сбросить этап и выбор").click();
  await page.reload();
  await expect(page.locator(".total")).toHaveText("131 786 ₽");
  await page.getByText("К итогу и счёту ↑").click();
  await expect(page.locator(".download")).toBeInViewport();
  await page.getByText("Проверить предложение", { exact: true }).click();
  await page.getByText("Ждать подбора").click();
  await expect(page.locator("li[aria-current]")).toHaveText("Подбор");
  await page.locator(".product").last().click();
  await expect(page.getByRole("dialog")).toContainText(
    "цена и срок уточняются",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
