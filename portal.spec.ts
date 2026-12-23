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
  await expect(page.locator("li[aria-current]")).toHaveText("Заявка получена");
  await expect(page.locator(".download")).toHaveCount(0);
  await expect(page.getByRole("complementary").getByRole("button")).toHaveText(
    "Имитировать подбор 9 из 10 товаров",
  );
  await page.getByText("Имитировать подбор 9 из 10 товаров").click();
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
  expect(full).toContain("Предварительныйсчёт");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  const filter = page.locator("#items select");
  await filter.selectOption("pending");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody")).toContainText("DN160/110");
  await page.getByText("Проверить предложение").click();
  const all = page.getByRole("checkbox", { name: "Все доступные товары" });
  await expect(page.locator("tbody input:checked")).toHaveCount(9);
  await expect(page.locator(".pending-row input")).toHaveCount(0);
  await all.uncheck();
  await expect(page.locator(".download")).toBeDisabled();
  await expect(
    page.getByText("Согласовать поставку", { exact: true }),
  ).toBeDisabled();
  await expect(page.getByRole("status")).toContainText(
    "Выберите хотя бы один товар",
  );
  await all.check();
  await page.locator("tbody input").first().uncheck();
  await expect(all).toHaveJSProperty("indeterminate", true);
  await expect(page.locator(".total")).toHaveText("115 482 ₽");
  const partial = await invoice();
  expect(partial).not.toContain("Sinikon");
  expect(partial).toContain("115482₽");
  await page.getByText("Согласовать поставку").click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.locator("tbody")).toContainText("Не выбрано вами");
  await filter.selectOption("pending");
  await expect(page.locator("tbody")).toContainText("Не включено в поставку");
  await expect(page.locator(".pending-row")).toContainText(
    "Ищем вариант у поставщиков",
  );
  const final = await invoice();
  expect(final).toContain("Итоговыйсчёт");
  expect(final).toContain("115482₽");
  expect(final).not.toContain("Sinikon");
  expect(final).toContain("Включенопозиций:8из10");
  expect(final).not.toContain("DN160/110");
  await filter.selectOption("matched");
  await expect(page.locator("tbody tr")).toHaveCount(9);
  for (const index of [0, 2, 3, 1]) {
    await page.locator("label select").selectOption({ index });
    await expect(page.locator("li[aria-current]")).toHaveText(
      [
        "Заявка получена",
        "Подбор товара",
        "Согласуйте поставку",
        "Поставка согласована",
      ][index]!,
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
  await page.getByText("Имитировать подбор 9 из 10 товаров").click();
  await page.getByText("Проверить предложение").click();
  await expect(page.locator(".bill")).toContainText("Оплата пока не требуется");
  await page.getByText("Согласовать поставку").click();
  await expect(page.locator("li[aria-current]")).toHaveText(
    "Поставка согласована",
  );
  await expect(page.locator(".bill")).toContainText("Ожидается оплата");
  await expect(page.locator(".total")).toHaveText("131 786 ₽");
  await page.reload();
  await expect(page.locator("li[aria-current]")).toHaveText("Заявка получена");
});

test("Ожидание подбора", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/");
  await page.getByText("Имитировать подбор 9 из 10 товаров").click();
  await expect(page.locator(".pending-row")).toHaveCount(1);
  await page.getByText("К итогу и счёту ↑").click();
  await expect(page.locator(".download")).toBeInViewport();
  await page.getByText("Проверить предложение", { exact: true }).click();
  await page.getByText("Ждать подбора").click();
  await expect(page.locator("li[aria-current]")).toHaveText("Подбор товара");
  await page.locator(".product").last().click();
  await expect(page.getByRole("dialog")).toContainText(
    "цена и срок уточняются",
  );
  await expect(page.getByRole("dialog")).toContainText(
    "Ищем вариант у поставщиков",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Другая заявка, раздельные реквизиты и PDF без пересборки", async ({
  page,
}) => {
  const demo = JSON.parse(readFileSync("public/order.json", "utf8"));
  const item = {
    ...demo.items[0],
    clientName: "Запрос клиента",
    supplierName: "Предложение склада",
    quantity: 3,
    unitPriceKopecks: 12300,
    description: "Описание из файла",
    shippingEta: null,
  };
  const json = {
    ...demo,
    number: "TEST-21",
    buyer: { name: "Компания Альфа" },
    payer: { ...demo.payer, name: "Компания Бета" },
    supplier: { name: "Склад Восток" },
    items: [item],
  };
  await page.route("**/order.json", (route) => route.fulfill({ json }));
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("TEST-21");
  await expect(page.locator("#payer")).toContainText("Компания Альфа");
  await expect(page.locator("#payer")).toContainText("Компания Бета");
  await page.getByText("Запрос клиента").click();
  await expect(page.getByRole("dialog")).toContainText("Описание из файла");
  await page.keyboard.press("Escape");
  await page.getByText(/Имитировать подбор/).click();
  await expect(page.locator("li[aria-current]")).toHaveText("Подбор товара");
  await expect(page.locator(".total")).toHaveText("369 ₽");
  await expect(page.locator("tbody")).toContainText("Срок отгрузки уточняется");
  await page.getByText("Проверить предложение").click();
  await expect(page.getByText("Ждать подбора")).toHaveCount(0);
  const file = page.waitForEvent("download");
  await page.locator(".download").click();
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await getDocument({
    data: new Uint8Array(readFileSync(await (await file).path())),
  }).promise;
  const text = (await (await pdf.getPage(1)).getTextContent()).items
    .map((i) => ("str" in i ? i.str : ""))
    .join("")
    .replace(/\s/g, "");
  for (const value of [
    "КомпанияАльфа",
    "КомпанияБета",
    "СкладВосток",
    "Предложениесклада",
    "369₽",
  ])
    expect(text).toContain(value);
});
test("Ошибка загрузки и заявка без предложений", async ({ page }) => {
  const demo = JSON.parse(readFileSync("public/order.json", "utf8"));
  let failed = false;
  await page.route("**/order.json", (route) => {
    if (!failed) {
      failed = true;
      return route.fulfill({ status: 503 });
    }
    return route.fulfill({
      json: {
        ...demo,
        items: demo.items.map((item: any) => ({ ...item, status: "pending" })),
      },
    });
  });
  await page.goto("/");
  await page.getByText("Повторить загрузку").click();
  await page.getByText(/Имитировать подбор/).click();
  await expect(page.locator(".download")).toHaveCount(0);
  await expect(page.locator("li[aria-current]")).toHaveText("Подбор товара");
  await expect(page.getByText("Проверить предложение")).toHaveCount(0);
  await expect(page.locator("tbody")).not.toContainText("Sinikon");
});

test("Навигация по кабинету и прямой адрес заявки", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/#\/account\/orders\/853933$/);
  await page.getByText(/Имитировать подбор/).click();
  await page.getByRole("link", { name: "Личный кабинет" }).click();
  await expect(page.locator(".order-link")).toContainText("Подбор товара");
  await page.locator(".order-link").click();
  await expect(page.locator(".total")).toHaveText("131 786 ₽");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Заявка №853933");
  await page.goto("/#/account/orders/999");
  await expect(page.locator("h1")).toHaveText("Заявка не найдена");
});
test("Двухстраничный счёт", async ({ page }) => {
  const demo = JSON.parse(readFileSync("public/order.json", "utf8"));
  demo.items = Array.from({ length: 28 }, (_, index) => ({
    ...demo.items[0],
    id: index + 1,
  }));
  await page.route("**/order.json", (route) => route.fulfill({ json: demo }));
  await page.goto("/");
  await page.getByText(/Имитировать подбор/).click();
  const file = page.waitForEvent("download");
  await page.locator(".download").click();
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({
    data: new Uint8Array(readFileSync(await (await file).path())),
  }).promise;
  expect(doc.numPages).toBe(2);
  for (const n of [1, 2]) {
    const content = await (await doc.getPage(n)).getTextContent();
    const text = content.items
      .map((i) => ("str" in i ? i.str : ""))
      .join("")
      .replace(/\s/g, "");
    expect(text).toContain("Товарпоставщика");
    expect(text).toContain(n + "/2");
    expect(text.includes("Итого:")).toBe(n === 2);
  }
});
