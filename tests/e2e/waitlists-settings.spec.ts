import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  waitlistTokens?: string[];
  laboratoryId: string;
  activityId: string;
  from: string;
  administratorToken?: string;
} : undefined;

for (const [index, width] of [360, 1366].entries()) {
  test(`distinguishes bookable and waitlisted slots at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!fixture?.waitlistTokens, "Use the PostgreSQL-backed availability fixture with waitlist accounts.");
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.waitlistTokens![index], url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    const { from, laboratoryId, activityId } = fixture!;
    await page.route("**/api/laboratories/*/availability?*", async (route) => {
      const query = new URL(route.request().url()).searchParams;
      const slots = [
        { id: "801", startsAt: `${from}T19:00:00-05:00`, endsAt: `${from}T20:00:00-05:00`, availableAttendees: 4 },
        { id: "802", startsAt: `${from}T20:00:00-05:00`, endsAt: `${from}T21:00:00-05:00`, availableAttendees: 0, waitlistType: "availability" },
      ];
      const results = query.get("attendees") === "5" ? slots.slice(1) : slots;
      return route.fulfill({ json: { slots: results, nextAvailableDate: null } });
    });
    await page.goto(`/catalog/${laboratoryId}/${activityId}/availability`);
    const count = page.getByRole("spinbutton", { name: "Número de asistentes" });
    const consult = page.getByRole("button", { name: "Consultar cupos" });
    const options = page.getByRole("button", { name: "Ver opciones de lista de espera" });
    await expect(consult).toBeVisible();
    await expect(options).toHaveCount(0);
    await count.fill("5");
    await expect(options).toBeVisible();
    await expect(consult).toHaveCount(0);
    await expect(page.getByText(/Esta semana no hay cupo para 5 asistentes/)).toBeVisible();
    await expect(page.getByRole("region", { name: "Franjas disponibles", exact: true })).toHaveCount(0);
    const dimensions = await options.evaluate((button) => {
      const range = document.createRange();
      range.selectNodeContents(button);
      return { height: button.getBoundingClientRect().height, textLines: range.getClientRects().length };
    });
    expect(dimensions).toEqual({ height: 48, textLines: 1 });
    await options.press("Enter");
    const waiting = page.getByRole("button", { name: /No quedan cupos.*Entrar en lista de espera/ });
    await expect(waiting).toBeVisible();
    await expect(waiting.getByText(/Entrar en lista de espera/)).toHaveCSS("border-top-style", "none");
    await count.fill("2");
    await expect(consult).toBeVisible();
    await consult.press("Enter");
    const available = page.getByRole("button", { name: /Quedan 4 cupos.*Reservar esta franja/ });
    await expect(page.getByText(/Algunas franjas tienen cupo para 2 asistentes/)).toBeVisible();
    await expect(available).toBeVisible();
    await expect(waiting).toBeVisible();
    expect(await waiting.evaluate((button) => getComputedStyle(button).backgroundColor))
      .not.toBe(await available.evaluate((button) => getComputedStyle(button).backgroundColor));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await available.press("Enter");
    await expect(page.getByRole("heading", { name: "Confirme su reserva" })).toBeFocused();
    await page.getByRole("button", { name: "Cambiar franja" }).press("Enter");
    await expect(available).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(waiting).toBeFocused();
    await expect(waiting).toHaveCSS("outline-style", "solid");
    const screenshot = info.outputPath("slot-types.png");
    await page.screenshot({ path: screenshot });
    await info.attach(`slot-types-${width}`, { path: screenshot, contentType: "image/png" });
    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(waiting).toBeVisible();
    await expect(available).toBeVisible();
    await waiting.press("Enter");
    await expect(page.getByRole("heading", { name: "Ingrese a la lista de espera" })).toBeFocused();
  });

  test(`joins and withdraws a waitlist entry at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!fixture?.waitlistTokens, "Use the PostgreSQL-backed availability fixture with waitlist accounts.");
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.waitlistTokens![index], url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    const waitlists = page.getByRole("region", { name: "Listas de espera", exact: true });
    const waitlistPath = "**/api/me/waitlist-entries";
    let finishLoading!: () => void;
    const loading = new Promise<void>((resolve) => { finishLoading = resolve; });
    await page.route(waitlistPath, async (route) => {
      await loading;
      await route.fulfill({ status: 503 });
    });
    await page.goto("/reservations#waitlist-entries");
    await expect(waitlists.getByText("Consultando sus listas de espera…")).toBeVisible();
    finishLoading();
    await expect(waitlists.getByRole("alert")).toBeVisible();
    await page.unroute(waitlistPath);
    await waitlists.getByRole("button", { name: "Volver a consultar" }).press("Enter");
    await expect(waitlists.getByText("No tiene solicitudes en listas de espera.")).toBeVisible();
    await page.goto(`/catalog/${fixture!.laboratoryId}/${fixture!.activityId}/availability`);
    const count = page.getByRole("spinbutton", { name: "Número de asistentes" });
    await count.fill(index === 0 ? "1" : "5");
    if (index === 0) await expect(page.getByText(/El mínimo es de 2 asistentes/)).toBeVisible();
    await page.getByRole("button", { name: "Ver opciones de lista de espera" }).press("Enter");
    const reason = index === 0 ? "Mínimo de asistentes incompleto" : "Falta de cupo";
    const slot = page.getByRole("button", { name: index === 0 ? /Mínimo de asistentes incompleto.*Entrar en lista de espera/ :
      /Solo quedan 4 cupos.*Entrar en lista de espera/ }).first();
    const next = page.getByRole("button", { name: /Ver franjas del/ });
    await expect(slot.or(next).first()).toBeVisible();
    if (await next.isVisible()) await next.press("Enter");
    await slot.press("Enter");
    await expect(page.getByRole("heading", { name: "Ingrese a la lista de espera" })).toBeFocused();
    const join = page.getByRole("button", { name: "Ingresar a la lista de espera" });
    await join.press("Enter");
    const preference = page.getByRole("radio", { name: "Solo esta franja" });
    const alternative = page.getByRole("radio", { name: "Sí, acepto otra franja" });
    await expect(preference).toBeFocused();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Elija una de las dos opciones.");
    await expect(preference).toHaveCSS("width", "20px");
    await expect(alternative).toHaveCSS("height", "20px");
    if (index === 0) await preference.press("ArrowDown");
    else await page.getByText("Solo esta franja", { exact: true }).click();
    await expect(index === 0 ? alternative : preference).toBeChecked();
    const preferenceScreenshot = info.outputPath("slot-preference.png");
    await page.screenshot({ path: preferenceScreenshot });
    await info.attach(`slot-preference-${width}`, { path: preferenceScreenshot, contentType: "image/png" });
    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    if (index === 0) {
      // Lose the response after the real API has committed the entry.
      await page.route("**/api/laboratories/*/waitlist-entries", async (route) => {
        const committed = await route.fetch({ maxRetries: 0 });
        expect(committed.status()).toBe(201);
        await route.abort("failed");
      }, { times: 1 });
    }
    await join.press("Enter");
    if (index === 0) {
      await expect(page.getByRole("main").getByRole("alert")).toContainText("No pudimos confirmar la inscripción");
      await page.getByRole("button", { name: "Reintentar la misma inscripción" }).press("Enter");
    }
    await expect(page.getByRole("heading", { name: "Inscripción en lista de espera confirmada" })).toBeFocused();
    await expect(page.getByText(/Posición actual: \d+/)).toBeVisible();
    await page.getByRole("link", { name: "Ver mis listas de espera" }).press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await expect(waitlists.getByText(reason)).toBeVisible();
    const withdraw = waitlists.getByRole("button", { name: /Retirarme de la lista/ });
    await withdraw.press("Enter");
    const dialog = page.getByRole("dialog", { name: "¿Desea retirarse de la lista de espera?" });
    await expect(dialog.getByRole("button", { name: "Volver" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(withdraw).toBeFocused();
    await expect(withdraw).toHaveCSS("outline-style", "solid");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const waitlistScreenshot = info.outputPath("waitlist.png");
    await page.screenshot({ path: waitlistScreenshot });
    await info.attach(`waitlists-${width}`, { path: waitlistScreenshot, contentType: "image/png" });
    await withdraw.press("Enter");
    await dialog.getByRole("button", { name: "Sí, retirarme" }).press("Enter");
    await expect(waitlists.getByRole("status").filter({ hasText: "Se retiró de la lista de espera" })).toBeFocused();
    await expect(waitlists.getByText("Retirada", { exact: true })).toBeVisible();
    await expect(withdraw).toHaveCount(0);
  });

  test(`configures the daily limit at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!fixture?.administratorToken, "Use the PostgreSQL-backed administrator fixture.");
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.administratorToken!, url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/agenda");
    await page.getByRole("link", { name: "Configuración del laboratorio" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Configuración del laboratorio" })).toBeVisible();
    const limit = page.getByRole("spinbutton", { name: "Límite diario de reservas" });
    await expect(limit).toHaveValue("2");
    const form = page.getByRole("form", { name: "Límite diario de reservas" });
    const save = form.getByRole("button", { name: "Guardar cambios" });
    await limit.fill("0");
    await save.press("Enter");
    await expect(limit).toBeFocused();
    await expect(limit).toHaveAccessibleDescription(/Ingrese un número entero entre 1 y 32.767/);
    await expect(limit).toHaveCSS("outline-style", "solid");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const settingsScreenshot = info.outputPath("daily-limit.png");
    await page.screenshot({ path: settingsScreenshot });
    await info.attach(`daily-limit-${width}`, { path: settingsScreenshot, contentType: "image/png" });
    try {
      await limit.fill("3");
      await save.press("Enter");
      await expect(form.getByRole("status")).toHaveText("Se guardó el límite diario de reservas.");
      await page.reload();
      await expect(limit).toHaveValue("3");
    } finally {
      const response = await page.request.patch(`/api/laboratories/${fixture!.laboratoryId}/daily-reservation-limit`, {
        data: { dailyReservationLimit: 2 }, headers: { Origin: baseURL! },
      });
      expect(response.ok()).toBe(true);
    }
  });
}
