import { expect, test } from "@playwright/test";

const upcoming = {
  id: "1", laboratoryId: "1", laboratoryName: "Laboratorio de manufactura",
  activityName: "Mecanizado de prueba", reference: "AL-TEST-01", status: "confirmed", attendees: 2,
  startsAt: "2026-12-09T15:00:00.000Z", endsAt: "2026-12-09T16:00:00.000Z",
  cancellationDeadline: "2026-12-08T15:00:00.000Z", rescheduleDeadline: "2026-12-09T03:00:00.000Z",
  cancellationDeadlinePassed: true, rescheduleDeadlinePassed: true,
};

const past = {
  id: "1", laboratoryId: "2", laboratoryName: "Laboratorio de prototipos",
  activityName: "Impresión de prueba", reference: null, status: "completed", attendees: null,
  startsAt: "2026-12-01T15:00:00.000Z", endsAt: "2026-12-01T16:00:00.000Z",
  cancellationDeadline: null, rescheduleDeadline: null,
  cancellationDeadlinePassed: null, rescheduleDeadlinePassed: null,
};

for (const width of [360, 1366]) {
  test(`shows own reservations and keyboard-accessible details at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route("**/api/catalog/activities", (route) => route.fulfill({ json: [] }));
    await page.route("**/api/me/reservations", (route) => route.fulfill({ json: { upcoming: [upcoming], past: [past] } }));
    await page.goto("/catalog");
    await page.getByRole("link", { name: "Mis reservas" }).press("Enter");
    await expect(page.getByRole("link", { name: "Mis reservas" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("tab", { name: "Próximas (1)" })).toHaveAttribute("aria-selected", "true");
    const upcomingCard = page.getByRole("article");
    for (const text of ["Laboratorio de manufactura", "2 asistentes", "Confirmada", "10:00", "Plazos sin incumplimiento vencidos"]) {
      await expect(upcomingCard).toContainText(text);
    }
    await expect(upcomingCard.getByText("Vencido", { exact: true })).toHaveCount(2);
    await expect(upcomingCard).toContainText("Una reprogramación fuera del plazo se registra como tardía.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    const status = upcomingCard.getByText("Confirmada", { exact: true });
    const contrast = await status.evaluate((element) => {
      function luminance(rgb: string) {
        const [red, green, blue] = rgb.match(/\d+/g)!.map((value) => {
          const component = Number(value) / 255;
          return component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      }
      const style = getComputedStyle(element);
      const [dark, light] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => a - b);
      return (light + 0.05) / (dark + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    const upcomingScreenshot = info.outputPath("upcoming-reservations.png");
    await page.screenshot({ path: upcomingScreenshot, fullPage: true });
    await info.attach("upcoming-reservations", { path: upcomingScreenshot, contentType: "image/png" });

    await page.getByText("¿Qué significa cada estado?", { exact: true }).press("Enter");
    await expect(page.getByText("Su cupo está confirmado.")).toBeVisible();
    await page.getByText("¿Qué significa cada estado?", { exact: true }).press("Enter");
    await page.getByRole("tab", { name: "Próximas (1)" }).press("ArrowRight");
    const pastTab = page.getByRole("tab", { name: "Pasadas (1)" });
    await expect(pastTab).toBeFocused();
    await expect(pastTab).toHaveAttribute("aria-selected", "true");
    expect(await pastTab.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe("solid");
    const pastCard = page.getByRole("article");
    await expect(pastCard).toContainText("Finalizada");
    await expect(pastCard).toContainText("Asistentes sin registrar");
    await pastTab.press("Tab");
    await expect(page.getByRole("tabpanel")).toBeFocused();
    await page.keyboard.press("Tab");
    const details = pastCard.getByText("Ver detalle", { exact: false });
    await expect(details).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(pastCard.getByText("Sin plazo registrado")).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 360) {
      expect(await details.evaluate((element) => (
        element.getBoundingClientRect().bottom <= document.querySelector(".catalog-nav")!.getBoundingClientRect().top
      ))).toBe(true);
    }
    const pastScreenshot = info.outputPath("past-reservations.png");
    await page.screenshot({ path: pastScreenshot, fullPage: true });
    await info.attach("past-reservations", { path: pastScreenshot, contentType: "image/png" });

    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-catalog-high-contrast", "");
    await expect(pastCard.getByText("Finalizada", { exact: true })).toHaveCSS("color", "rgb(255, 255, 255)");
    if (width === 360) {
      const activeIcon = page.getByRole("link", { name: "Mis reservas" }).locator(".catalog-nav-icon");
      await expect(activeIcon).toHaveCSS("background-color", "rgb(0, 0, 0)");
      expect(await activeIcon.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(24);
    }
    await page.getByRole("link", { name: "Catálogo", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-catalog-high-contrast", "");
  });
}

test("recovers from a failed request and shows empty periods", async ({ page }) => {
  let unavailable = true;
  await page.route("**/api/me/reservations", (route) => unavailable
    ? route.fulfill({ status: 500, json: {} })
    : route.fulfill({ json: { upcoming: [], past: [] } }));
  await page.goto("/reservations");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/No pudimos completar la consulta/);
  unavailable = false;
  await page.getByRole("button", { name: "Volver a consultar" }).press("Enter");
  await expect(page.getByText("No tiene reservas próximas.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Consultar el catálogo" })).toBeVisible();
  await page.getByRole("tab", { name: "Pasadas (0)" }).click();
  await expect(page.getByText("No tiene reservas pasadas.")).toBeVisible();
});
