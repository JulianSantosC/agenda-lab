import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  tokens: string[];
  from: string;
  nextAvailableDate: string;
} : undefined;

for (const width of [360, 1366]) {
  test(`consults real student availability with the keyboard at ${width}px`, async ({ context, page, baseURL }, info) => {
    test.skip(!fixture, "Set AVAILABILITY_STUDENT_FIXTURE for the PostgreSQL-backed journey.");
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.tokens[0], url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/catalog");
    await expect(page.getByRole("heading", { name: "Catálogo de actividades" })).toBeVisible();

    const skip = page.getByRole("link", { name: "Saltar al contenido principal" });
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();

    await page.getByRole("link", { name: "Ver requisitos y franjas de Mecanizado de prueba" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Mecanizado de prueba" })).toBeVisible();
    await page.getByRole("link", { name: "Ver franjas disponibles" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Elija una franja" })).toBeVisible();

    const formatDate = (date: string) => new Intl.DateTimeFormat("es-CO", {
      dateStyle: "full", timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`));
    const currentWeek = new Date(`${new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date())}T00:00:00Z`);
    currentWeek.setUTCDate(currentWeek.getUTCDate() + (7 - ((currentWeek.getUTCDay() + 6) % 7)));
    if (fixture!.from >= currentWeek.toISOString().slice(0, 10)) {
      await page.getByRole("button", { name: /Ver franjas del/ }).press("Enter");
    }

    const slots = page.getByRole("region", { name: "Franjas disponibles", exact: true });
    await expect(slots.getByRole("button")).toHaveCount(1);
    const open = slots.getByRole("button", { name: /Quedan 4 cupos/ });
    const attendeeInput = page.getByRole("spinbutton", { name: "Número de asistentes" });
    await expect(attendeeInput).toHaveValue("2");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await open.press("Enter");
    await expect(open).toHaveAttribute("aria-pressed", "true");
    await expect(open).toBeFocused();
    const focus = await open.evaluate((button) => {
      const style = getComputedStyle(button);
      const bottomBar = document.querySelector(".catalog-nav")!.getBoundingClientRect();
      return {
        outline: style.outlineStyle,
        unobscured: window.innerWidth > 650 || button.getBoundingClientRect().bottom < bottomBar.top,
      };
    });
    expect(focus).toEqual({ outline: "solid", unobscured: true });
    const slotsScreenshot = info.outputPath("available.png");
    await page.screenshot({ path: slotsScreenshot, fullPage: true });
    await info.attach(`slots-${width}`, { path: slotsScreenshot, contentType: "image/png" });

    await attendeeInput.fill("1");
    await page.getByRole("button", { name: "Consultar cupos" }).press("Enter");
    await expect(attendeeInput).toBeFocused();
    await expect(attendeeInput).toHaveAccessibleDescription("Ingrese un número entero entre 2 y 6.");
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();

    await attendeeInput.fill("5");
    await page.getByRole("button", { name: "Consultar cupos" }).press("Enter");
    await expect(page.getByRole("heading", { name: "No hay franjas disponibles esta semana" })).toBeVisible();
    await expect(page.getByText(formatDate(fixture!.nextAvailableDate))).toBeVisible();
    const emptyScreenshot = info.outputPath("empty.png");
    await page.screenshot({ path: emptyScreenshot, fullPage: true });
    await info.attach(`empty-${width}`, { path: emptyScreenshot, contentType: "image/png" });
    const next = page.getByRole("button", { name: /Ver franjas del/ });
    const ratio = await next.evaluate((button) => {
      const { color, backgroundColor } = getComputedStyle(button);
      const luminance = (rgb: string) => {
        const channels = rgb.match(/\d+/g)!.slice(0, 3).map((channel) => {
          const value = Number(channel) / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      };
      const values = [luminance(color), luminance(backgroundColor)].sort((x, y) => y - x);
      return (values[0] + 0.05) / (values[1] + 0.05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    await next.press("Enter");
    await expect(slots.getByRole("button", { name: /Quedan 6 cupos/ })).toBeVisible();
    await page.getByRole("button", { name: "Semana siguiente" }).press("Enter");
    await expect(page.getByText("Por ahora no hay una próxima fecha habilitada para reservar.")).toBeVisible();

    await page.getByRole("button", { name: "Alto contraste" }).press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-catalog-high-contrast");
    await page.reload();
    await expect(page.getByRole("button", { name: "Alto contraste" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".catalog-shell")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  });
}

test("does not render activities without an institutional session", async ({ page }) => {
  test.skip(!fixture, "Set AVAILABILITY_STUDENT_FIXTURE for the PostgreSQL-backed journey.");
  await page.goto("/catalog");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Ingrese con su cuenta institucional para continuar.");
  await expect(page.getByRole("article")).toHaveCount(0);
});
