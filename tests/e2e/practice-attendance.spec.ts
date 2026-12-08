import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.PRACTICE_ATTENDANCE_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  date: string;
  administratorToken: string;
  studentToken: string;
  teacherToken: string;
  individualReference: string;
  groupReference: string;
  groupName: string;
} : undefined;

for (const width of [360, 1366]) {
  test(`records attendance and shows the practice decision to the owner at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!fixture, "Use the PostgreSQL-backed practice attendance fixture.");
    const { date, administratorToken, studentToken, teacherToken, individualReference, groupReference, groupName } = fixture!;
    const individual = width === 360;
    const decisionLabel = individual ? "Se realiza" : "No se realiza";
    const reason = individual ? "La práctica se puede adaptar al grupo." : "La práctica requiere el mínimo de asistentes.";

    async function authenticate(value: string) {
      await context.addCookies([{ name: "agenda_lab_session", value, url: baseURL!, httpOnly: true }]);
    }

    await page.setViewportSize({ width, height: 850 });
    await authenticate(administratorToken);
    await page.goto("/agenda");
    await page.getByLabel("Fecha", { exact: true }).fill(date);
    const reservation = page.getByRole("listitem").filter({ hasText: individual ? individualReference : groupReference });
    await expect(reservation).toContainText("Asistentes registrados: Sin registro");
    const register = reservation.getByRole("button", { name: /Registrar asistencia/ });
    await register.press("Enter");
    const attendance = page.getByRole("dialog", { name: "Registrar asistencia" });
    await expect(attendance.getByRole("heading")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(register).toBeFocused();
    await register.press("Enter");
    await attendance.getByRole("button", { name: "Guardar asistencia" }).press("Enter");
    await expect(attendance.getByRole("alert")).toContainText("Ingrese un número entero");
    const count = attendance.getByRole("spinbutton", { name: "Asistentes que llegaron" });
    await expect(count).toBeFocused();
    await count.fill(individual ? "0" : "1");
    if (individual) {
      await page.route("**/attendance", async (route) => {
        expect((await route.fetch()).status()).toBe(200);
        await route.abort();
      }, { times: 1 });
    }
    await attendance.getByRole("button", { name: "Guardar asistencia" }).press("Enter");
    if (individual) {
      await expect(attendance.getByRole("alert")).toContainText("No pudimos comprobar el resultado");
      await attendance.getByRole("button", { name: "Guardar de nuevo" }).press("Enter");
    }
    await expect(page.getByRole("status").filter({ hasText: "Asistencia registrada manualmente" })).toBeFocused();
    await expect(reservation).toContainText("Asistencia por debajo del mínimo · Decisión pendiente");
    if (individual) {
      await reservation.getByRole("button", { name: /Actualizar asistencia/ }).press("Enter");
      const recount = page.getByRole("dialog", { name: "Actualizar asistencia" });
      await recount.getByRole("spinbutton").fill("1");
      await recount.getByRole("button", { name: "Guardar asistencia" }).press("Enter");
      await expect(reservation).toContainText("Asistentes registrados: 1");
    }

    await reservation.scrollIntoViewIfNeeded();
    const warningScreenshot = info.outputPath("practice-decision-warning.png");
    await page.screenshot({ path: warningScreenshot });
    await info.attach("practice-decision-warning", { path: warningScreenshot, contentType: "image/png" });

    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await reservation.getByRole("button", { name: /Decidir si se realiza/ }).press("Enter");
    const decision = page.getByRole("dialog", { name: "Decidir si se realiza la práctica" });
    await expect(decision.getByRole("heading")).toBeFocused();
    await decision.getByRole("button", { name: "Guardar decisión" }).press("Enter");
    await expect(decision.getByRole("alert")).toHaveText("Seleccione si la práctica se realiza.");
    await expect(decision.getByRole("radio", { name: "Se realiza", exact: true })).toBeFocused();
    const choice = decision.getByRole("radio", { name: decisionLabel, exact: true });
    expect((await choice.boundingBox())?.width).toBe(20);
    await choice.check();
    await decision.getByRole("button", { name: "Guardar decisión" }).press("Enter");
    await expect(decision.getByRole("alert")).toHaveText("Escriba el motivo de la decisión.");
    const reasonInput = decision.getByRole("textbox", { name: "Motivo de la decisión" });
    await expect(reasonInput).toBeFocused();
    await reasonInput.fill(reason);
    const dialogScreenshot = info.outputPath("practice-decision-dialog.png");
    await page.screenshot({ path: dialogScreenshot });
    await info.attach("practice-decision-dialog", { path: dialogScreenshot, contentType: "image/png" });
    await decision.getByRole("button", { name: "Guardar decisión" }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Decisión guardada" })).toBeFocused();
    await expect(reservation.getByText(decisionLabel, { exact: true })).toBeVisible();
    await expect(reservation.getByText(`Motivo de la decisión: ${reason}`)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await authenticate(individual ? studentToken : teacherToken);
    await page.goto(individual ? "/reservations" : "/practices");
    const ownerView = individual ? page.getByRole("article").filter({ hasText: individualReference })
      : page.getByRole("row").filter({ hasText: groupName });
    await expect(ownerView.getByText(`Motivo de la decisión: ${reason}`)).toBeVisible();
    await page.reload();
    await expect(ownerView.getByText(decisionLabel, { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await ownerView.getByText(decisionLabel, { exact: true }).scrollIntoViewIfNeeded();
    const ownerScreenshot = info.outputPath("practice-decision-owner.png");
    await page.screenshot({ path: ownerScreenshot });
    await info.attach("practice-decision-owner", { path: ownerScreenshot, contentType: "image/png" });
  });
}
