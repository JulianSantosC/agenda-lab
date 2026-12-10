import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as { administratorToken?: string } : undefined;

for (const width of [360, 1366]) {
  test(`edits a weekly schedule and previews exceptions at ${width}px`, async ({ page, context, baseURL }, info) => {
    const token = fixture?.administratorToken;
    test.skip(!token, "Use the administrator fixture to pass the page access guard.");
    await context.addCookies([{ name: "agenda_lab_session", value: token!, url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 900 });
    const activity = { id: "8", name: "Práctica de ruido", maxAttendees: 12, active: true };
    const initial = { revision: 2, ruleRevision: 1, durationMinutes: 120,
      blocks: [{ days: [1, 3], start: 480, end: 720 }, { days: [4], start: 840, end: 1080 }], exceptions: [] };
    await page.route("**/api/me/review-laboratories", (route) => route.fulfill({ json: [{ id: "1", name: "Laboratorio Integrado de Ingeniería Industrial" }] }));
    await page.route("**/api/laboratories/1/activities", (route) => route.fulfill({ json: { activities: [activity] } }));
    await page.route("**/api/laboratories/1/activities/8/schedule", (route) => {
      if (route.request().method() === "GET") return route.fulfill({ json: initial });
      const input = route.request().postDataJSON();
      return route.fulfill({ json: input.confirmation ? { status: "saved", schedule: { ...input, revision: 3 }, cancelled: 0 }
        : { status: "confirmation_required", confirmation: "fixture", affected: [{ id: "1", startsAt: new Date().toISOString() }] } });
    });
    await page.goto("/schedules");
    await expect(page.getByRole("heading", { name: "Horarios de reserva" })).toBeVisible();
    await expect(page.getByText("Ver ejemplo")).toHaveCount(0);
    await page.getByRole("button", { name: "Cambiar duración" }).press("Enter");
    const duration = page.getByRole("spinbutton", { name: "Duración en minutos" });
    const applyDuration = page.getByRole("button", { name: "Aplicar duración" });
    await duration.fill("0");
    await applyDuration.press("Enter");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Ingrese una duración en minutos como un número entero entre 1 y 1440.");
    await expect(duration).toBeFocused();
    await duration.fill("120");
    await applyDuration.press("Enter");
    await expect(duration).toHaveCount(0);
    const save = page.getByRole("button", { name: "Guardar cambios" });
    const first = page.getByRole("group", { name: "Bloque 1" });
    const end = first.getByRole("combobox", { name: "Hora de fin" });
    await expect(end).toHaveValue("720");
    await page.screenshot({ path: info.outputPath("weekly.png"), fullPage: true });
    await end.selectOption("420");
    await save.press("Enter");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("No se guardó el horario");
    await expect(end).toHaveAccessibleDescription(/posterior a la de inicio/);
    await end.selectOption("720");
    await page.getByRole("button", { name: "Agregar bloque" }).click();
    const third = page.getByRole("group", { name: "Bloque 3" });
    await third.getByRole("button", { name: "Jueves" }).click();
    await third.getByRole("combobox", { name: "Hora de fin" }).selectOption("1020");
    await third.getByRole("combobox", { name: "Hora de inicio" }).selectOption("900");
    await save.press("Enter");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Existe un cruce");
    await expect(page.getByRole("heading", { name: "Vista del problema en el calendario" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("conflict.png"), fullPage: true });
    await third.getByRole("button", { name: "Eliminar bloque 3" }).click();

    await page.getByRole("button", { name: "Excepciones por fecha" }).press("Enter");
    await page.getByLabel("Fecha", { exact: true }).fill("2026-11-16");
    await page.getByLabel("Motivo", { exact: true }).fill("Festivo");
    await page.getByRole("button", { name: "Agregar", exact: true }).click();
    const exception = page.getByRole("region", { name: /lunes,? 16 de noviembre de 2026/i });
    await expect(exception.getByText("Festivo")).toBeVisible();
    await page.getByRole("button", { name: /Eliminar excepción/ }).click();
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(exception.getByText("Festivo")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "Alto contraste" }).press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await page.getByRole("button", { name: "Alto contraste" }).press("Enter");
    await page.screenshot({ path: info.outputPath("exceptions.png"), fullPage: true });
    await save.press("Enter");
    const confirm = page.getByRole("dialog", { name: "Guardar el nuevo horario" });
    await expect(confirm.getByText("Las reservas ya hechas se mantienen")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(save).toBeFocused();
    await save.press("Enter");
    await confirm.getByRole("button", { name: "Guardar nuevo horario" }).click();
    await expect(page.getByRole("status")).toContainText("Horario guardado");
  });
}
