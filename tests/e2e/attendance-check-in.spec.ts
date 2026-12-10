import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import QRCode from "qrcode";

const fixturePath = process.env.CHECK_IN_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  adminToken: string;
  reservations: Record<string, { qr: string; qrReference: string; manualReference: string }>;
} : undefined;

for (const width of [360, 1366]) {
  test(`validates QR and records verified attendance at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!fixture, "Use the PostgreSQL-backed check-in fixture.");
    const { qr, qrReference, manualReference } = fixture!.reservations[width];
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.adminToken, url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/attendance");
    await page.getByRole("button", { name: "Próximas" }).press("Enter");
    await expect(page.getByText("Aún no puede registrar asistencia")).toBeVisible();
    await page.getByRole("button", { name: "Finalizadas" }).press("Enter");
    await expect(page.getByText("Franjas cerradas")).toBeVisible();
    await page.getByRole("button", { name: "En curso" }).press("Enter");
    await page.getByRole("button", { name: "Escanear código QR", exact: true }).press("Enter");
    await expect(page.getByRole("heading", { name: "Validar ingreso" })).toBeFocused();

    const malformed = { name: "unknown.png", mimeType: "image/png", buffer: await QRCode.toBuffer("unknown") };
    await page.locator('input[type="file"]').setInputFiles(malformed);
    await expect(page.getByRole("heading", { name: "No válido", exact: true })).toBeFocused();
    await expect(page.getByText("El código no corresponde a una credencial de AgendaLab.")).toBeVisible();
    await page.screenshot({ path: info.outputPath("check-in-rejected.png"), fullPage: true });
    await page.getByRole("button", { name: "Escanear otro código" }).press("Enter");

    const image = { name: "reservation.png", mimeType: "image/png", buffer: await QRCode.toBuffer(qr) };
    await page.locator('input[type="file"]').setInputFiles(image);
    const valid = page.getByRole("region", { name: "Válido" });
    await expect(valid.getByRole("heading")).toBeFocused();
    await valid.getByRole("button", { name: "Registrar ingreso" }).press("Enter");
    await expect(valid.getByRole("alert")).toContainText("Seleccione un total válido");
    await valid.getByRole("checkbox", { name: "Persona responsable" }).check();
    await expect(valid.getByText(/1 asistente\./)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath("check-in-valid.png"), fullPage: true });
    await valid.getByRole("button", { name: "Registrar ingreso" }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Ingreso registrado por QR" })).toBeFocused();
    const qrRow = page.getByRole("listitem").filter({ hasText: qrReference });
    await expect(qrRow).toContainText("Asistieron 1 de 3");

    await page.getByRole("button", { name: "Escanear código QR", exact: true }).press("Enter");
    await page.locator('input[type="file"]').setInputFiles(image);
    await expect(page.getByRole("heading", { name: "Ingreso ya registrado" })).toBeFocused();
    await expect(page.getByText(/El QR conserva su validez/)).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: qrReference }).getByText("Válido · 1 asistente")).toBeVisible();
    await page.getByRole("button", { name: "Buscar reserva manualmente" }).press("Enter");

    const search = page.getByRole("searchbox", { name: "Buscar reserva" });
    await expect(search).toBeFocused();
    await search.fill(manualReference);
    await expect(qrRow).toHaveCount(0);
    const manualRow = page.getByRole("listitem").filter({ hasText: manualReference });
    const manualButton = manualRow.getByRole("button", { name: "Registrar manualmente" });
    await page.getByRole("button", { name: "Alto contraste" }).click();
    await manualButton.press("Enter");
    const manual = page.getByRole("dialog", { name: "Registrar asistencia manual" });
    await expect(manual.getByRole("heading")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(manualButton).toBeFocused();
    await manualButton.press("Enter");
    await manual.getByRole("checkbox", { name: "Asistente 2" }).check();
    await page.screenshot({ path: info.outputPath("check-in-manual.png") });
    await manual.getByRole("button", { name: "Registrar asistencia", exact: true }).press("Enter");
    await expect(manualRow).toContainText("Registro manual");
    await expect(manualRow).toContainText("Asistieron 1 de 3");
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
