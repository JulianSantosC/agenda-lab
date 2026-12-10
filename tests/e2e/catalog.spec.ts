import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixture = process.env.AVAILABILITY_STUDENT_FIXTURE;
const practice = {
  id: "11", laboratoryId: "12", laboratoryName: "Laboratorio de prueba", name: "Impresión 3D",
  description: "Fabricación con filamento", minAttendees: 1, maxAttendees: 3, guided: false, durationMinutes: 180,
  requiresTraining: true, requiresAdminApproval: false, requiresInstructorEndorsement: true,
  providedEquipment: "Impresora FDM\nFilamento PLA", requiredEquipment: "Memoria USB", additionalNote: "Traiga su archivo STL.",
  cancellationNoticeMinutes: 1440, rescheduleNoticeMinutes: 45,
};
const training = { ...practice, id: "13", name: "Capacitación de impresión 3D", isTraining: true,
  requiresTraining: false, requiresAdminApproval: true, requiresInstructorEndorsement: false };

for (const width of [360, 1366]) {
  test(`consults activity rules and opens only its training at ${width}px`, async ({ context, page, baseURL }, info) => {
    test.skip(!fixture, "Set AVAILABILITY_STUDENT_FIXTURE for the authenticated browser journey.");
    const { tokens } = JSON.parse(readFileSync(fixture!, "utf8"));
    await context.addCookies([{ name: "agenda_lab_session", value: tokens[0], url: baseURL! }]);
    await page.setViewportSize({ width, height: 800 });
    let published = true;
    await page.route("**/api/catalog/activities*", (route) => {
      const query = new URL(route.request().url()).searchParams;
      if (!query.has("trainingFor")) return route.fulfill({ json: [practice, { ...practice, id: "14", name: "Corte láser" }] });
      expect(query.get("laboratoryId")).toBe(practice.laboratoryId);
      expect(query.get("trainingFor")).toBe(practice.id);
      return route.fulfill({ json: published ? [training] : [] });
    });
    await page.route("**/api/laboratories/12/activities/11", (route) => route.fulfill({ json: practice }));
    await page.route("**/api/laboratories/12/activities/13", (route) => route.fulfill({ json: training }));
    await page.route("**/api/laboratories/12/activities/11/training-subscription", (route) => {
      expect(route.request().method()).toBe("POST");
      return route.fulfill({ status: 201, json: { status: "subscribed" } });
    });
    await page.goto("/catalog");
    await expect(page.getByRole("heading", { name: "Impresión 3D" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("catalog.png"), fullPage: true });
    const search = page.getByRole("textbox", { name: "Buscar actividad por nombre" });
    await search.fill("soldadura");
    await expect(page.getByText("No encontramos “soldadura”")).toBeVisible();
    await page.screenshot({ path: info.outputPath("catalog-empty.png"), fullPage: true });
    await page.getByRole("button", { name: "Ver todas las actividades" }).press("Enter");
    await expect(search).toBeFocused();
    await search.fill("IMPRESION");
    await expect(page.getByRole("heading", { name: "Corte láser" })).toHaveCount(0);
    const title = await page.getByRole("heading", { name: "Impresión 3D" }).boundingBox();
    expect(title).not.toBeNull();
    await page.mouse.click(title!.x + 8, title!.y + 8);
    await expect(page.getByText("Hasta 24 horas antes")).toBeVisible();
    await expect(page.getByText("Hasta 45 minutos antes")).toBeVisible();
    await expect(page.getByText("Filamento PLA")).toBeVisible();
    await expect(page.getByText("Traiga su archivo STL.")).toBeVisible();
    await page.screenshot({ path: info.outputPath("catalog-detail.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "Alto contraste" }).press("Enter");
    await page.getByRole("link", { name: "Agendar capacitación" }).press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await expect(page.getByRole("article")).toHaveCount(1);
    await page.getByRole("link", { name: /Ver requisitos y franjas de Capacitación/ }).press("Enter");
    await expect(page.getByText("Requiere", { exact: true })).toBeVisible();
    published = false;
    await page.goto("/catalog/12/11");
    await page.getByRole("link", { name: "Agendar capacitación" }).press("Enter");
    await page.getByRole("button", { name: "Avisarme cuando esté disponible" }).press("Enter");
    await expect(page.getByText("Recibirá un aviso en Notificaciones cuando el administrador publique la capacitación.")).toBeVisible();
  });
}
