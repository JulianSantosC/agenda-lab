import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import QRCode from "qrcode";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  administratorToken: string; teacherTokens: string[];
} : undefined;

for (const width of [360, 1366]) {
  test(`keeps the attendance entry usable and the footer focus visible at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!fixture, "Use the isolated browser fixture.");
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.administratorToken, url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/attendance");
    const scan = page.getByRole("button", { name: "Escanear código QR", exact: true });
    await expect(page.getByRole("heading", { name: "Asistencia de la franja" })).toBeVisible();
    await expect(page.getByText("Filtros de asistencia", { exact: true })).toBeVisible();
    await expect(scan).toHaveCSS("background-color", "rgb(8, 133, 119)");
    await expect(scan).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(scan).toHaveCSS("border-radius", "4px");
    expect((await scan.boundingBox())?.height).toBeGreaterThanOrEqual(48);
    expect((await page.getByRole("banner").boundingBox())?.height).toBe(width === 360 ? 64 : 80);
    await page.screenshot({ path: info.outputPath("attendance.png"), style: "nextjs-portal { display: none; }" });

    const code = "a".repeat(43);
    await page.route("**/attendance/entries", (route) => {
      expect(route.request().postDataJSON()).toEqual({ token: code });
      return route.fulfill({ json: { result: "unknown", message: "El código no corresponde a una credencial de AgendaLab." } });
    });
    await scan.press("Enter");
    const scanner = page.getByRole("dialog", { name: "Escanear código QR" });
    await expect(scanner.getByRole("heading")).toBeFocused();
    await expect(scanner.getByRole("button", { name: "Seleccionar imagen del código QR" })).toBeVisible();
    await scanner.getByLabel("Imagen del código QR").setInputFiles({ name: "fixture.png", mimeType: "image/png",
      buffer: await QRCode.toBuffer(code) });
    await expect(scanner.getByRole("status")).toHaveText("El código no corresponde a una credencial de AgendaLab.");
    await page.screenshot({ path: info.outputPath("scanner.png"), style: "nextjs-portal { display: none; }" });
    await page.keyboard.press("Escape");
    await expect(scan).toBeFocused();

    const footer = page.getByRole("link", { name: "Tratamiento de datos personales" });
    await page.getByRole("link", { name: "¿Necesita ayuda?" }).press("Tab");
    await expect(footer).toBeFocused();
    expect(await footer.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
    await page.screenshot({ path: info.outputPath("footer-focus.png"), style: "nextjs-portal { display: none; }" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.locator(".catalog-accessibility summary").press("Enter");
    const panelContrast = page.locator(".catalog-accessibility").getByRole("button", { name: "Alto contraste" });
    await panelContrast.press("Enter");
    await expect(scan).toHaveCSS("background-color", "rgb(255, 225, 77)");
    await expect(scan).toHaveCSS("color", "rgb(0, 0, 0)");
    await page.screenshot({ path: info.outputPath("high-contrast.png"), style: "nextjs-portal { display: none; }" });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await expect(scan).toHaveCSS("background-color", "rgb(255, 225, 77)");

    if (width === 360) await page.getByRole("button", { name: "Más", exact: true }).click();
    await page.getByRole("link", { name: "Notificaciones", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Notificaciones" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navegación de administrador" })).toBeVisible();
  });

  test(`reaches assigned reviews from the instructor navigation at ${width}px`, async ({ page, context, baseURL }) => {
    test.skip(!fixture, "Use the isolated browser fixture.");
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.teacherTokens[0], url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/practices");
    const navigation = page.getByRole("navigation", { name: "Navegación de docente o monitor" });
    await navigation.getByRole("link", { name: "Avales" }).click();
    await expect(page.getByRole("heading", { name: "Avales" })).toBeVisible();
    await expect(navigation.getByRole("link", { name: "Avales" })).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
