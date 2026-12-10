import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const session = fixturePath ? (JSON.parse(readFileSync(fixturePath, "utf8")) as { tokens: string[] }).tokens[0] : undefined;

for (const width of [360, 1366]) {
  test(`shows the institutional sign-in and recovery states at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 768 });
    await page.goto("/");

    await expect(page).toHaveTitle("AgendaLab");
    await expect(page.locator("html")).toHaveAttribute("lang", "es-CO");
    await page.screenshot({ path: testInfo.outputPath("sign-in.png"), fullPage: true, style: "nextjs-portal { display: none; }" });
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Saltar al contenido principal" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await expect(page.getByRole("heading", { name: "Agende su práctica de laboratorio" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ingresar con cuenta institucional" })).toBeVisible();

    for (const [error, title] of [
      ["invalid-domain", "Acceso denegado"],
      ["unverified-email", "Su correo institucional requiere verificación"],
      ["google-error", "No fue posible conectar con el servicio de autenticación de Google"],
    ]) {
      await page.goto(`/?error=${error}`);
      await expect(page.getByRole("main").getByRole("alert")).toContainText(title);
      await page.screenshot({ path: testInfo.outputPath(error + ".png"), fullPage: true, style: "nextjs-portal { display: none; }" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }

    await page.getByRole("link", { name: "Volver al inicio" }).click();
    await expect(page.getByRole("link", { name: "Ingresar con cuenta institucional" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.route("**/auth/google", async (route) => {
      await route.fulfill({ status: 302, headers: { location: "/?error=google-error" } });
    });
    await page.getByRole("link", { name: "Ingresar con cuenta institucional" }).click();
    await expect(page.getByRole("link", { name: "Reintentar" })).toBeVisible();
  });

  test(`validates the session and shows the new profile at ${width}px`, async ({ context, page, baseURL }, testInfo) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 768 });
    await page.route("**/api/auth/me", async (route) => {
      await expect(page.getByRole("status")).toHaveText("Verificando su cuenta institucional…");
      await page.screenshot({ path: testInfo.outputPath("validation.png"), fullPage: true, style: "nextjs-portal { display: none; }", animations: "disabled" });
      await route.fulfill({ json: { fullName: "Ana Prueba", email: "ana.prueba@unal.edu.co" } });
    });
    await page.goto("/sign-in/complete");
    await expect(page.getByRole("heading", { name: "¡Bienvenido/a, Ana Prueba!" })).toBeVisible();
    await expect(page.getByText("ana.prueba@unal.edu.co")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("first-sign-in.png"), fullPage: true, style: "nextjs-portal { display: none; }" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.getByRole("button", { name: "Alto contraste" }).click();
    if (!session) return;
    await context.addCookies([{ name: "agenda_lab_session", value: session, url: baseURL!, httpOnly: true }]);
    await page.unroute("**/api/auth/me");
    await page.route("**/api/catalog/activities", (route) => route.fulfill({ json: [] }));
    await page.getByRole("link", { name: "Continuar" }).click();
    await expect(page).toHaveURL(/\/catalog$/);
    await expect(page.getByRole("button", { name: "Alto contraste" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("banner")).toHaveCount(1);
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
  });
}

test("keeps the profile private when the session is unavailable", async ({ page }) => {
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 401 }));
  await page.goto("/sign-in/complete");
  await expect(page.getByRole("heading", { name: "No pudimos consultar su perfil" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Volver al inicio" })).toBeVisible();
});
