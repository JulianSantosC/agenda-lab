import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as { administratorToken?: string } : undefined;

for (const width of [360, 1366]) {
  test(`restores general settings alongside daily limits and training at ${width}px`, async ({ page, context, baseURL }, info) => {
    const token = fixture?.administratorToken;
    test.skip(!token, "Use the administrator fixture to pass the page access guard.");
    await context.addCookies([{ name: "agenda_lab_session", value: token!, url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    let laboratory = {
      name: "Laboratorio de prueba", location: "Edificio 1", description: "Prácticas de ingeniería",
      maxCapacity: 60, dailyReservationLimit: 2,
    };
    let history: unknown[] = [];
    const changes: unknown[] = [];
    await page.route("**/api/**", async (route) => {
      const { pathname } = new URL(route.request().url());
      switch (pathname) {
        case "/api/me/review-laboratories":
          return route.fulfill({ json: [
            { id: "1", publicId: "laboratorio-prueba", name: laboratory.name },
            { id: "2", publicId: "segundo-laboratorio", name: "Segundo laboratorio" },
          ] });
        case "/api/laboratories/segundo-laboratorio":
          return route.fulfill({ status: 403 });
        case "/api/laboratories/laboratorio-prueba":
          return route.fulfill({ json: laboratory });
        case "/api/laboratories/laboratorio-prueba/settings":
          const patch = route.request().postDataJSON();
          changes.push(patch);
          if (patch.maxCapacity < 20) return route.fulfill({ status: 409, json: {
            code: "LABORATORY_CAPACITY_CONFLICT",
            affectedSlots: [{ startsAt: "2026-12-10T13:00:00Z", endsAt: "2026-12-10T14:00:00Z", reservedPeople: 20 }],
          } });
          history = [{
            version: "CL-1", changedAt: "2026-12-09T13:00:00Z", changedBy: "Administrador de prueba",
            changes: { maxCapacity: { previous: laboratory.maxCapacity, current: patch.maxCapacity } },
          }];
          laboratory = { ...laboratory, ...patch };
          return route.fulfill({ json: laboratory });
        case "/api/laboratories/laboratorio-prueba/settings/history":
          return route.fulfill({ json: history });
        case "/api/laboratories/1/training-configuration":
          return route.fulfill({ json: { capacity: 60, activities: [{ id: "3", name: "Actividad de prueba" }] } });
        case "/api/laboratories/1/activities/3/training":
          return route.fulfill({ json: { name: "Capacitación de prueba", maxAttendees: 10, slots: [] } });
        default:
          return route.fulfill({ status: 404 });
      }
    });

    await page.goto("/laboratory-settings");
    const form = page.getByRole("form", { name: "Datos generales" });
    const capacity = form.getByLabel("Capacidad máxima de personas");
    const save = form.getByRole("button", { name: "Guardar cambios" });
    const navigation = page.getByRole("navigation", { name: "Navegación de administrador" });
    const settingsLink = navigation.getByRole("link", { name: "Configuración del laboratorio" });
    await expect(settingsLink).toBeInViewport({ ratio: 1 });
    await expect(form.getByLabel("Nombre del laboratorio")).toHaveValue(laboratory.name);
    await expect(form.getByLabel("Ubicación")).toHaveValue(laboratory.location);
    await expect(form.getByLabel("Descripción")).toHaveValue(laboratory.description);
    await expect(capacity).toHaveValue("60");
    await expect(page.getByRole("spinbutton", { name: "Límite diario de reservas" })).toHaveValue("2");
    await expect(page.getByLabel("Cupo máximo por franja")).toHaveValue("10");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath("laboratory-settings.png"), fullPage: true });

    await capacity.fill("2.5");
    await save.press("Enter");
    await expect(capacity).toBeFocused();
    await expect(capacity).toHaveAccessibleDescription(/debe ser un número entero/);
    expect(changes).toHaveLength(0);

    await capacity.fill("10");
    await save.press("Enter");
    const conflict = page.getByRole("dialog", { name: "La nueva capacidad afecta reservas futuras" });
    await expect(conflict.getByText("20 personas reservadas")).toBeVisible();
    await conflict.getByRole("button", { name: "Revisar capacidad" }).press("Enter");
    await expect(capacity).toBeFocused();
    await expect(capacity).toHaveValue("10");

    await capacity.fill("50");
    await save.press("Enter");
    await expect(page.getByText("Cambios guardados", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Ver historial" }).press("Enter");
    await expect(page.getByRole("dialog").getByText("60 → 50")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Ver historial" })).toBeFocused();
    expect(changes).toEqual([{ maxCapacity: 10 }, { maxCapacity: 50 }]);

    await page.getByLabel("Laboratorio", { exact: true }).selectOption("segundo-laboratorio");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("No tiene permisos suficientes");
    await expect(form).toHaveCount(0);
  });
}

