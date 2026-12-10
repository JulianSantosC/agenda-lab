import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as { administratorToken?: string } : undefined;
const token = process.env.ROLE_MANAGEMENT_BROWSER_TOKEN ?? fixture?.administratorToken;

for (const width of [360, 1366]) {
  test(`searches and reassigns a laboratory role at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!token, "Use a test session that passes the settings page access guard.");
    const duplicateKeys: string[] = [];
    page.on("console", (message) => {
      if (/two children with the same key/i.test(message.text())) duplicateKeys.push(message.text());
    });
    await page.setViewportSize({ width, height: 800 });
    await context.addCookies([{ name: "agenda_lab_session", value: token!, url: baseURL!, httpOnly: true }]);
    const email = "candidata@unal.edu.co";
    let candidate = { publicId: "candidate", fullName: "Ana de prueba", email, role: "student" };
    let rejectChange = true;
    await page.route("**/api/**", async (route) => {
      const { pathname, searchParams } = new URL(route.request().url());
      switch (pathname) {
        case "/api/auth/me":
          return route.fulfill({ json: { publicId: "administrator", role: "laboratory_admin" } });
        case "/api/me/review-laboratories":
          return route.fulfill({ json: [{ id: "1", publicId: "fixture", name: "Laboratorio de prueba" }] });
        case "/api/laboratories/fixture":
          return route.fulfill({ json: { name: "Laboratorio de prueba", location: "Edificio 1", maxCapacity: 60, dailyReservationLimit: 2 } });
        case "/api/laboratories/fixture/settings/history":
          return route.fulfill({ json: [] });
        case "/api/laboratories/fixture/users":
          return route.fulfill({ json: searchParams.get("search") === email ? [candidate] : [] });
        case "/api/laboratories/fixture/users/candidate/role": {
          expect(route.request().postDataJSON()).toEqual({ role: "instructor", expectedRole: "student", email });
          if (rejectChange) return route.fulfill({ status: 409, json: { message: "El rol cambió. Vuelva a buscar la cuenta." } });
          candidate = { ...candidate, role: "instructor" };
          return route.fulfill({ json: candidate });
        }
        default:
          return route.fulfill({ status: 404, json: {} });
      }
    });
    await page.goto("/laboratory-settings");
    await page.getByRole("link", { name: "Usuarios y roles" }).click();
    const section = page.getByRole("region", { name: "Usuarios y roles" });
    const search = section.getByRole("searchbox", { name: "Nombre o correo institucional" });
    await expect(search).toHaveAccessibleDescription(/correo institucional completo/);
    await search.fill("Ana");
    await search.press("Enter");
    await expect(section.getByRole("status").filter({ hasText: "No encontramos usuarios" })).toBeVisible();
    await search.fill(email);
    await search.press("Enter");
    const edit = section.getByRole("button", { name: "Cambiar rol de Ana de prueba" });
    await edit.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Cambiar rol" });
    await expect(dialog.getByRole("heading")).toBeFocused();
    await expect(dialog.getByText("Estudiante", { exact: true }).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(edit).toBeFocused();
    await edit.press("Enter");
    await dialog.getByLabel("Nuevo rol").selectOption("instructor");
    await dialog.getByRole("button", { name: "Confirmar cambio" }).press("Enter");
    await expect(dialog.getByRole("alert")).toContainText("El rol cambió");
    await page.screenshot({ path: info.outputPath("role-conflict.png") });
    await page.keyboard.press("Escape");
    await expect(search).toBeFocused();
    rejectChange = false;
    await edit.press("Enter");
    await dialog.getByLabel("Nuevo rol").selectOption("instructor");
    await dialog.getByRole("button", { name: "Confirmar cambio" }).press("Enter");
    await expect(section.getByRole("status").filter({ hasText: "Se cambió el rol de Ana de prueba a Docente/Monitor" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath("role-changed.png") });
    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(page.getByRole("button", { name: "Alto contraste" })).toHaveAttribute("aria-pressed", "true");
    await expect(search).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(section.getByRole("button", { name: "Buscar usuarios" })).toHaveCSS("background-color", "rgb(255, 225, 77)");
    expect(duplicateKeys).toEqual([]);
  });
}
