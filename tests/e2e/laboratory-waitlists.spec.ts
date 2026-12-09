import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  administratorToken?: string;
  laboratoryId: string;
  tokens: string[];
  teacherTokens?: string[];
} : undefined;

const group = {
  activityId: "2", activityName: "Impresión 3D", timeSlotId: "18", type: "availability",
  startsAt: "2026-12-09T22:00:00.000Z", endsAt: "2026-12-09T23:00:00.000Z",
  requests: [
    { id: "56", applicantName: "Laura Gómez", attendees: 2, acceptsOtherSlot: true, status: "waiting" },
    { id: "57", applicantName: "Miguel Díaz", attendees: 3, acceptsOtherSlot: false, status: "waiting" },
  ],
  metrics: { availableAttendees: 1, pendingRequests: 2 },
};

for (const width of [360, 1366]) {
  test(`consults laboratory waitlists at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!fixture?.administratorToken, "Use the PostgreSQL-backed administrator session.");
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.administratorToken!, url: baseURL!, httpOnly: true }]);
    await page.clock.setFixedTime(new Date("2026-12-10T04:30:00.000Z"));
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/me/review-laboratories", (route) => route.fulfill({ json: [
      { id: "10", name: "Laboratorio de fabricación" }, { id: "11", name: "Laboratorio de materiales" },
    ] }));
    await page.route("**/api/laboratories/10/reviews?status=*", (route) => route.fulfill({ json: [] }));
    let failMinimum = true;
    await page.route("**/api/laboratories/*/waitlist-entries?*", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.includes("/11/")) return route.fulfill({ json: [] });
      if (url.searchParams.get("view") === "resolved") {
        return route.fulfill({ json: url.searchParams.get("date") === "2026-12-09" ? [{ ...group,
          type: "incomplete_minimum", metrics: null, requests: [{ ...group.requests[0], status: "converted" }],
        }] : [] });
      }
      if (url.searchParams.get("type") === "availability") return route.fulfill({ json: [group] });
      if (failMinimum) {
        failMinimum = false;
        return route.fulfill({ status: 503 });
      }
      return route.fulfill({ json: [{ ...group, type: "incomplete_minimum", requests: [group.requests[0]],
        metrics: { accumulatedAttendees: 2, missingAttendees: 1 } }] });
    });

    await page.goto("/reviews");
    await page.getByRole("link", { name: "Listas de espera" }).press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Listas de espera" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Laboratorio" })).toHaveCSS("min-height", "48px");
    await expect(page.getByRole("button", { name: "Activas" })).toHaveAttribute("aria-pressed", "true");
    const requestList = page.getByRole("list", { name: "Solicitudes por orden de llegada" });
    await expect(requestList.getByRole("heading")).toHaveText(["Laura Gómez", "Miguel Díaz"]);
    await expect(requestList.getByText("#56")).toBeVisible();
    await expect(requestList.getByText("Acepta otra franja")).toBeVisible();
    await expect(requestList.getByText("Solo esta franja")).toBeVisible();
    await expect(page.getByText("Cupos disponibles")).toBeVisible();
    await expect(page.getByText("Solicitudes pendientes de asignación")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.getByRole("button", { name: "Falta de cupo" }).focus();
    await page.keyboard.press("Tab");
    const minimum = page.getByRole("button", { name: "Mínimo incompleto" });
    await expect(minimum).toBeFocused();
    await expect(minimum).toHaveCSS("outline-style", "solid");
    const defaultScreenshot = info.outputPath("availability-queue.png");
    await page.screenshot({ path: defaultScreenshot });
    await info.attach(`availability-queue-${width}`, { path: defaultScreenshot, contentType: "image/png" });
    await minimum.press("Enter");
    const results = page.getByRole("region", { name: "Resultados de las listas de espera" });
    await expect(results.getByRole("alert")).toBeVisible();
    await results.getByRole("button", { name: "Volver a consultar" }).press("Enter");
    await expect(results).toBeFocused();
    const demand = page.getByRole("region", { name: "Demanda de la franja" });
    await expect(demand.getByText("Asistentes acumulados")).toBeVisible();
    await expect(demand.getByText("Asistentes faltantes")).toBeVisible();
    await expect(results.getByText("Cupos disponibles")).toHaveCount(0);
    const contrast = page.getByRole("button", { name: "Alto contraste" });
    await contrast.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    const badgeContrast = await requestList.getByText("En espera").evaluate((badge) => {
      function luminance(color: string) {
        const channels = color.match(/[\d.]+/g)!.slice(0, 3).map((channel) => Number(channel) / 255)
          .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      }
      const style = getComputedStyle(badge);
      const values = [luminance(style.color), luminance(style.backgroundColor)];
      return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
    });
    expect(badgeContrast).toBeGreaterThanOrEqual(4.5);
    const minimumScreenshot = info.outputPath("minimum-queue.png");
    await page.screenshot({ path: minimumScreenshot });
    await info.attach(`minimum-queue-${width}`, { path: minimumScreenshot, contentType: "image/png" });

    await page.getByRole("button", { name: "Resueltas" }).press("Enter");
    const date = page.getByLabel("Fecha de la franja");
    await expect(date).toHaveValue("2026-12-09");
    await expect(date).toHaveCSS("min-height", "48px");
    await expect(requestList.getByText("Convertida en reserva")).toBeVisible();
    await expect(demand).toHaveCount(0);
    await date.fill("2026-12-08");
    await expect(results.getByText("No hay solicitudes resueltas para esta fecha.")).toBeVisible();
    await date.fill("");
    await expect(results.getByText("Seleccione la fecha de la franja.")).toBeVisible();
    await page.getByRole("combobox", { name: "Laboratorio" }).selectOption("11");
    await page.getByRole("button", { name: "Activas" }).press("Enter");
    await expect(results.getByText("No hay solicitudes activas en esta lista.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("navigation", { name: "Ruta de navegación" }).getByRole("link", { name: "Solicitudes" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Solicitudes de reserva" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
  });
}

test("protects the laboratory waitlist page and its real API", async ({ page, context, baseURL }) => {
  test.skip(!fixture?.administratorToken || !fixture.teacherTokens?.length, "Use the PostgreSQL-backed staff and student sessions.");
  const path = "/reviews/waitlists";
  const api = `/api/laboratories/${fixture!.laboratoryId}/waitlist-entries`;
  await page.goto(path);
  await expect(page).toHaveURL(`${baseURL}/`);
  const useSession = (value: string) => context.addCookies([{ name: "agenda_lab_session", value, url: baseURL!, httpOnly: true }]);
  await useSession(fixture!.tokens[0]);
  await page.goto(path);
  await expect(page).toHaveURL(`${baseURL}/catalog`);
  expect((await context.request.get(api)).status()).toBe(403);
  await useSession(fixture!.teacherTokens![0]);
  await page.goto(path);
  await expect(page).toHaveURL(`${baseURL}/reviews`);
  await expect(page.getByRole("link", { name: "Listas de espera" })).toHaveCount(0);
  expect((await context.request.get(api)).status()).toBe(403);

  await useSession(fixture!.administratorToken!);
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "Listas de espera" })).toBeVisible();
  await page.getByRole("button", { name: "Resueltas" }).press("Enter");
  await page.getByLabel("Fecha de la franja").fill("2099-01-01");
  await expect(page.getByText("No hay solicitudes resueltas para esta fecha.")).toBeVisible();
  const response = await context.request.get(api);
  expect(response.status()).toBe(200);
  expect(Array.isArray(await response.json())).toBe(true);
});
