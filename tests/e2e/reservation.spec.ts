import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  reservationTokens: string[]; laboratoryId: string; activityId: string; pendingActivityId: string;
  acceptanceTokens?: string[]; acceptanceActivityId?: string; administratorToken: string;
} : undefined;

test("shows automatic confirmations promptly and returns the same reservation to the student and administrator", async ({ browser, baseURL }, info) => {
  test.skip(!fixture?.acceptanceTokens || !fixture.acceptanceActivityId, "Generate a fresh student availability fixture for the acceptance journey.");
  const { acceptanceTokens, acceptanceActivityId, administratorToken, laboratoryId } = fixture!;
  const administrator = await browser.newContext();
  const elapsed: number[] = [];
  try {
    await administrator.addCookies([{ name: "agenda_lab_session", value: administratorToken, url: baseURL!, httpOnly: true }]);
    for (const [index, width] of [360, 1366, 1366].entries()) {
      const student = await browser.newContext({ viewport: { width, height: 800 } });
      try {
        await student.addCookies([{ name: "agenda_lab_session", value: acceptanceTokens![index], url: baseURL!, httpOnly: true }]);
        const page = await student.newPage();
        await page.goto(`${baseURL}/catalog/${laboratoryId}/${acceptanceActivityId}/availability`);
        const next = page.getByRole("button", { name: /Ver franjas del/ });
        const slots = page.getByRole("region", { name: "Franjas disponibles", exact: true });
        await expect(next.or(slots)).toBeVisible();
        if (await next.isVisible()) await next.click();
        await slots.getByRole("button", { name: /Queda[n]? \d cupo/ }).first().click();
        await page.getByRole("spinbutton", { name: "Número de asistentes (incluido usted)" }).fill("2");
        await page.getByRole("button", { name: "Confirmar reserva", exact: true }).click();
        const endpoint = `${baseURL}/api/laboratories/${laboratoryId}/reservations`;
        const created = page.waitForResponse((response) =>
          response.url() === endpoint && response.request().method() === "POST");
        const startedAt = performance.now();
        await page.getByRole("button", { name: "Sí, confirmar reserva" }).click();
        await expect(page.getByRole("heading", { name: "Reserva confirmada" })).toBeVisible({ timeout: 15_000 });
        elapsed.push(performance.now() - startedAt);
        const response = await created;
        expect(response.status()).toBe(201);
        const { id, reference } = await response.json();
        await expect(page.locator(".reservation-reference")).toHaveText(reference);
        for (const actor of [student, administrator]) {
          const receipt = await actor.request.get(`${endpoint}/${id}`);
          expect(receipt.ok()).toBe(true);
          expect(await receipt.json()).toMatchObject({ id, reference, status: "confirmed", attendees: 2 });
        }
      } finally {
        await student.close();
      }
    }
    const meanMs = elapsed.reduce((sum, sample) => sum + sample) / elapsed.length;
    await info.attach("confirmation-timing", {
      body: JSON.stringify({ samplesMs: elapsed, meanMs }), contentType: "application/json",
    });
    expect(meanMs).toBeLessThan(10_000);
  } finally {
    await administrator.close();
  }
});

for (const [index, width] of [360, 1366].entries()) {
  test(`confirms a real reservation at ${width}px and recovers after reload`, async ({ context, page, baseURL }, info) => {
    test.skip(!fixture, "Set AVAILABILITY_STUDENT_FIXTURE for the PostgreSQL-backed journey.");
    const { reservationTokens, laboratoryId, activityId } = fixture!;
    await context.addCookies([{ name: "agenda_lab_session", value: reservationTokens[index], url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/catalog/${laboratoryId}/${activityId}/availability`);
    const next = page.getByRole("button", { name: /Ver franjas del/ });
    const slots = page.getByRole("region", { name: "Franjas disponibles", exact: true });
    await expect(next.or(slots)).toBeVisible();
    if (await next.isVisible()) await next.press("Enter");
    await slots.getByRole("button", { name: /Queda[n]? \d cupo/ }).first().press("Enter");
    const heading = page.getByRole("heading", { name: "Confirme su reserva" });
    await expect(heading).toBeFocused();
    const input = page.getByRole("spinbutton", { name: "Número de asistentes (incluido usted)" });
    await input.fill("1");
    const confirm = page.getByRole("button", { name: "Confirmar reserva", exact: true });
    await confirm.press("Enter");
    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toContainText("entre 2 y 6");
    await expect(input).toHaveAccessibleDescription(/entre 2 y 6 asistentes/);
    await expect(input).toBeFocused();
    await input.fill("2");
    await confirm.press("Enter");
    const dialog = page.getByRole("dialog", { name: "¿Confirma esta reserva?" });
    await expect(dialog.getByRole("button", { name: "Volver y editar" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeFocused();
    await confirm.press("Enter");
    await expect(dialog).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const dialogScreenshot = info.outputPath("confirm-dialog.png");
    await page.screenshot({ path: dialogScreenshot, fullPage: true });
    await info.attach("confirm-dialog", { path: dialogScreenshot, contentType: "image/png" });
    if (width === 360) {
      await page.route(`**/api/laboratories/${laboratoryId}/reservations`, async (route) => {
        const response = await route.fetch();
        expect(response.status()).toBe(201);
        await route.abort();
      }, { times: 1 });
    }
    await dialog.getByRole("button", { name: "Sí, confirmar reserva" }).press("Enter");
    if (width === 360) {
      await expect(alert).toContainText("sin confirmación");
      await expect(page.getByRole("heading", { name: "Reserva confirmada" })).toHaveCount(0);
    } else {
      await expect(page.getByRole("heading", { name: "Reserva confirmada" })).toBeVisible();
    }
    await page.reload();
    await expect(page.getByRole("heading", { name: "Reserva confirmada" })).toBeVisible();
    await expect(page.locator(".reservation-reference")).toHaveText(/^AL-/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const receiptScreenshot = info.outputPath("reservation-receipt.png");
    await page.screenshot({ path: receiptScreenshot, fullPage: true });
    await info.attach("reservation-receipt", { path: receiptScreenshot, contentType: "image/png" });
    const reference = await page.locator(".reservation-reference").innerText();
    await page.getByRole("link", { name: "Ir a mis reservas" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Mis reservas" })).toBeVisible();
    const saved = page.getByRole("article").filter({ hasText: reference });
    await expect(saved).toContainText("Confirmada");
    await expect(saved).toContainText("2 asistentes");
    const originalStart = await saved.locator(".reservation-slot time").getAttribute("datetime");
    await saved.getByRole("button", { name: /Reprogramar reserva de/ }).press("Enter");
    const move = page.getByRole("dialog", { name: "Reprogramar reserva" });
    const empty = move.getByText("No hay franjas disponibles");
    const alternative = move.getByRole("region", { name: "Franjas disponibles", exact: true }).getByRole("button").first();
    for (let week = 0; week < 3; week += 1) {
      await expect(empty.or(alternative)).toBeVisible();
      if (await alternative.isVisible()) break;
      await move.getByRole("button", { name: "Semana siguiente" }).click();
      await expect(empty).toBeHidden();
    }
    await alternative.press("Enter");
    await move.getByRole("button", { name: "Continuar" }).press("Enter");
    if (width === 360) {
      await page.route("**/reschedulings", async (route) => {
        expect((await route.fetch()).status()).toBe(200);
        await route.abort();
      }, { times: 1 });
    }
    await move.getByRole("button", { name: "Confirmar reprogramación" }).press("Enter");
    if (width === 360) {
      await expect(move.getByRole("alert")).toContainText("No pudimos comprobar el resultado");
      await page.reload();
    }
    await expect(page.getByRole("status").filter({ hasText: "Su reserva quedó reprogramada" })).toBeVisible();
    await expect(saved).toContainText("Confirmada");
    await expect(saved.locator(".reservation-slot time")).not.toHaveAttribute("datetime", originalStart!);

    await saved.getByRole("button", { name: /Cancelar reserva de/ }).press("Enter");
    const cancellation = page.getByRole("dialog", { name: "¿Cancelar su reserva?" });
    const cancel = cancellation.getByRole("button", { name: /Sí, cancelar reserva|Cancelar de todos modos/ });
    await expect(cancel).toBeVisible();
    const late = await cancel.textContent() === "Cancelar de todos modos";
    if (width === 360) {
      await page.route("**/cancellations", async (route) => {
        expect((await route.fetch()).status()).toBe(200);
        await route.abort();
      }, { times: 1 });
    }
    await cancel.press("Enter");
    if (width === 360) {
      await expect(cancellation.getByRole("alert")).toContainText("No pudimos comprobar el resultado");
      await cancel.press("Enter");
    }
    const cancelledStatus = late ? "Cancelada · Tardía" : "Cancelada · Oportuna";
    await expect(saved).toContainText(cancelledStatus);
    await page.reload();
    await expect(saved).toContainText(cancelledStatus);
    await expect(saved.getByRole("button", { name: /Cancelar reserva de/ })).toHaveCount(0);
  });

  test(`shows the actual pending review and deadline at ${width}px`, async ({ context, page, baseURL }, info) => {
    test.skip(!fixture, "Set AVAILABILITY_STUDENT_FIXTURE for the PostgreSQL-backed journey.");
    const { reservationTokens, laboratoryId, pendingActivityId } = fixture!;
    await context.addCookies([{ name: "agenda_lab_session", value: reservationTokens[2 + index], url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/catalog/${laboratoryId}/${pendingActivityId}/availability`);
    const next = page.getByRole("button", { name: /Ver franjas del/ });
    const slots = page.getByRole("region", { name: "Franjas disponibles", exact: true });
    await expect(next.or(slots)).toBeVisible();
    if (await next.isVisible()) await next.press("Enter");
    await slots.getByRole("button").first().press("Enter");
    await page.getByRole("button", { name: "Confirmar reserva", exact: true }).press("Enter");
    const created = page.waitForResponse((response) =>
      response.url().endsWith(`/api/laboratories/${laboratoryId}/reservations`) && response.request().method() === "POST");
    await page.getByRole("dialog").getByRole("button", { name: "Sí, enviar solicitud" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Solicitud enviada" })).toBeVisible();
    await expect(page.getByText("Esto aún no es una reserva confirmada.")).toBeVisible();
    await expect(page.getByText(/La solicitud vence el/)).toBeVisible();
    await expect(page.getByText("Aprobación del administrador del laboratorio")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const pendingScreenshot = info.outputPath("pending-reservation.png");
    await page.screenshot({ path: pendingScreenshot, fullPage: true });
    await info.attach("pending-reservation", { path: pendingScreenshot, contentType: "image/png" });
    const back = page.getByRole("link", { name: "Volver al catálogo" });
    await page.getByRole("heading", { name: "Solicitud enviada" }).press("Tab");
    await expect(back).toBeFocused();
    if (width === 360) {
      expect(await back.evaluate((link) => {
        const navigation = document.querySelector(".catalog-nav")!;
        return link.getBoundingClientRect().bottom <= navigation.getBoundingClientRect().top;
      })).toBe(true);
    }
    const response = await created;
    expect(response.status()).toBe(201);
    const { id, reference } = await response.json();
    await page.goto(`/reservations?laboratoryId=${laboratoryId}&reservationId=${id}`);
    const saved = page.getByRole("article").filter({ hasText: reference });
    await expect(saved).toContainText("Pendiente");
    await expect(saved.getByRole("button", { name: /ver código qr/i })).toHaveCount(0);
  });
}
