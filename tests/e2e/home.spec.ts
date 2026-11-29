import { expect, test } from "@playwright/test";

for (const width of [360, 1366]) {
  test(`shows the Spanish home page without horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto("/");

    await expect(page).toHaveTitle("AgendaLab");
    await expect(page.locator("html")).toHaveAttribute("lang", "es-CO");
    await expect(page.getByRole("main").getByRole("heading", { name: "AgendaLab" })).toBeVisible();
    await expect(page.getByRole("main").getByText("Gestión de reservas y asistencia a actividades de laboratorio.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
