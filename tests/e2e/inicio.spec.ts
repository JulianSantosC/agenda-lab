import { expect, test } from "@playwright/test";

for (const width of [360, 1366]) {
  test(`muestra el inicio sin desbordamiento horizontal a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto("/");

    await expect(page).toHaveTitle("AgendaLab");
    await expect(page.locator("html")).toHaveAttribute("lang", "es-CO");
    await expect(page.getByRole("main").getByRole("heading", { name: "AgendaLab" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
