import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath
  ? JSON.parse(readFileSync(fixturePath, "utf8")) as { administratorToken?: string; tokens: string[] }
  : undefined;

for (const width of [360, 1366]) {
  test(`records a rejection and opens the owner's reservation at ${width}px`, async ({ context, page, baseURL }, testInfo) => {
    test.skip(!fixture?.administratorToken, "Use the PostgreSQL-backed administrator session.");
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.administratorToken!, url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 900 });
    const review = {
      id: "1", reservationId: "4", activity: "Impresión 3D", applicant: "Laura Gómez", attendees: 2,
      startsAt: "2026-12-09T14:00:00.000Z", endsAt: "2026-12-09T15:00:00.000Z",
      deadline: "2026-12-08T15:00:00.000Z", followUpRemaining: 2, status: "on_hold",
      reservationStatus: "pending_approval", reviews: [{ type: "admin_approval", status: "on_hold" }],
    };
    let rejected = false;
    await page.route("**/api/me/review-laboratories", (route) => route.fulfill({ json: [{ id: "2", name: "Laboratorio de pruebas" }] }));
    await page.route("**/api/laboratories/2/reviews?status=*", (route) => route.fulfill({
      json: route.request().url().endsWith("pending") ? rejected ? [] : [review]
        : [{ ...review, reservationStatus: "rejected", status: "rejected", reason: "Equipo en mantenimiento." }],
    }));
    await page.route("**/api/laboratories/2/reviews/1/decisions", async (route) => {
      expect(route.request().postDataJSON()).toEqual({ decision: "reject", reason: "Equipo en mantenimiento." });
      rejected = true;
      await route.fulfill({ json: { status: "rejected", reservationStatus: "rejected" } });
    });
    await page.route("**/api/me/notifications?limit=100", (route) => route.fulfill({
      json: {
        items: [{ id: "2-1", laboratoryId: "2", reservationId: "4", isGroup: false, read: false,
          createdAt: review.deadline, message: "Equipo en mantenimiento." }],
        unreadCount: 1,
      },
    }));
    await page.route("**/api/me/reservations", (route) => route.fulfill({
      json: { upcoming: [], past: [{
        ...review, id: "4", activityName: review.activity, laboratoryId: "2", laboratoryName: "Laboratorio de pruebas",
        reference: "AL-TEST", status: "rejected", reviews: [], outcomeReason: "Equipo en mantenimiento.",
        cancellationDeadline: null, rescheduleDeadline: null,
      }] },
    }));

    await page.goto("/reviews");
    const reject = page.getByRole("button", { name: /Rechazar solicitud de Laura/ });
    await expect(reject).toBeVisible();
    const queueScreenshot = testInfo.outputPath("review-queue.png");
    await page.screenshot({ path: queueScreenshot });
    await testInfo.attach("review-queue", { path: queueScreenshot, contentType: "image/png" });
    await reject.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    const input = dialog.getByRole("textbox", { name: /Motivo del rechazo/ });
    await expect(input).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(reject).toBeFocused();
    await reject.click();
    await dialog.getByRole("button", { name: "Rechazar solicitud" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Ingrese el motivo del rechazo.");
    await input.fill("Equipo en mantenimiento.");
    const dialogScreenshot = testInfo.outputPath("review-dialog.png");
    await page.screenshot({ path: dialogScreenshot });
    await testInfo.attach("review-dialog", { path: dialogScreenshot, contentType: "image/png" });
    await dialog.getByRole("button", { name: "Rechazar solicitud" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Rechazo registrado" })).toBeVisible();
    await expect(page.getByText("No hay solicitudes pendientes.")).toBeVisible();
    await page.getByRole("button", { name: "Resueltas" }).click();
    await expect(page.getByText("Motivo: Equipo en mantenimiento.")).toBeVisible();
    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.tokens[0], url: baseURL!, httpOnly: true }]);
    await page.goto("/notifications");
    await page.getByRole("link", { name: "Ver en Mis reservas" }).click();
    await expect(page.getByRole("tab", { name: "Pasadas (1)" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("listitem").filter({ hasText: "AL-TEST" })).toBeFocused();
    await expect(page.getByText("Motivo: Equipo en mantenimiento.")).toBeVisible();
  });
}
