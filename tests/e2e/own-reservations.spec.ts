import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { toDataURL } from "qrcode";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const session = fixturePath
  ? (JSON.parse(readFileSync(fixturePath, "utf8")) as { tokens: string[] }).tokens[0]
  : undefined;

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!session, "Set AVAILABILITY_STUDENT_FIXTURE for an authenticated browser session.");
  await context.addCookies([{ name: "agenda_lab_session", value: session!, url: baseURL!, httpOnly: true }]);
});

const upcoming = {
  id: "1", laboratoryId: "1", laboratoryName: "Laboratorio de manufactura",
  activityName: "Mecanizado de prueba", reference: "AL-TEST-01", status: "confirmed", attendees: 2,
  startsAt: "2026-12-09T15:00:00.000Z", endsAt: "2026-12-09T16:00:00.000Z",
  cancellationDeadline: "2026-12-08T15:00:00.000Z", rescheduleDeadline: "2026-12-09T03:00:00.000Z",
  cancellationDeadlinePassed: true, rescheduleDeadlinePassed: true,
};

for (const width of [360, 1366]) {
  test(`opens the QR from an allocated waitlist entry at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 800 });
    await page.clock.setFixedTime(new Date("2026-12-08T14:00:00Z"));
    const allocated = { ...upcoming, revision: 0 };
    const pending = { ...upcoming, id: "2", activityName: "Práctica por aprobar", status: "pending_approval" };
    await page.route("**/api/me/reservations", (route) => route.fulfill({ json: { upcoming: [allocated, pending], past: [] } }));
    await page.route("**/api/me/waitlist-entries", (route) => route.fulfill({ json: [{
      id: "30", laboratoryId: allocated.laboratoryId, laboratoryName: allocated.laboratoryName, activityName: allocated.activityName,
      startsAt: "2026-12-09T13:00:00.000Z", endsAt: "2026-12-09T14:00:00.000Z",
      attendees: allocated.attendees, acceptsOtherSlot: true, type: "availability", status: "converted", position: null,
      assignment: { reservationId: allocated.id, startsAt: allocated.startsAt, endsAt: allocated.endsAt, status: "confirmed" },
    }] }));
    const image = await toDataURL("fixture-entry-code");
    await page.route("**/api/laboratories/1/reservations/1/qr-credential",
      (route) => route.fulfill({ json: { image, reference: allocated.reference, endsAt: allocated.endsAt } }));
    await page.goto("/reservations#waitlist-entries");
    const waitlist = page.getByRole("region", { name: "Listas de espera" });
    await expect(waitlist.getByText(/Franja asignada/)).toBeVisible();
    await waitlist.getByRole("link", { name: "Ver reserva de Mecanizado de prueba" }).press("Enter");
    await expect(page).toHaveURL(/laboratoryId=1&reservationId=1/);
    await expect(page.getByRole("button", { name: /Ver código QR de Práctica por aprobar/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Alto contraste" }).click();
    const trigger = page.getByRole("button", { name: "Ver código QR de Mecanizado de prueba" });
    await trigger.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Código QR de ingreso" });
    await expect(dialog.getByRole("img", { name: /Código QR de ingreso para su grupo/ })).toBeVisible();
    await expect(dialog.getByText(allocated.reference)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cerrar" })).toBeFocused();
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    const screenshot = info.outputPath(`qr-ingreso-${width}.png`);
    await page.screenshot({ path: screenshot });
    await info.attach(`qr-ingreso-${width}`, { path: screenshot, contentType: "image/png" });
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  });

  test(`reschedules an own reservation at ${width}px and recovers the committed result`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 800 });
    await page.clock.setFixedTime(new Date("2026-12-07T14:00:00Z"));
    const target = { id: "2", startsAt: "2026-12-10T15:00:00.000Z", endsAt: "2026-12-10T16:00:00.000Z", availableAttendees: 2 };
    const earlier = { id: "3", startsAt: "2026-12-09T15:00:00.000Z", endsAt: "2026-12-09T16:00:00.000Z", availableAttendees: 4 };
    const pending = width === 360;
    const result = { ...target, id: upcoming.id, revision: 1, status: pending ? "pending_approval" : "confirmed",
      reviews: pending ? ["admin_approval"] : [], timeSlotId: target.id, rescheduleType: pending ? "late" : "on_time" };
    let committed = false;
    let key = "";
    await page.route("**/api/me/reservations", (route) => route.fulfill({ json: {
      upcoming: [committed ? { ...upcoming, ...result, canReschedule: !pending } : { ...upcoming, canReschedule: true }],
      past: [],
    } }));
    await page.route("**/reschedulings/availability?*", (route) => route.fulfill({ json: { slots: [earlier, target] } }));
    await page.route("**/reschedulings/preview", (route) => route.fulfill({ json: {
      previous: upcoming, summary: result, rescheduleType: result.rescheduleType, previewToken: "a".repeat(64),
    } }));
    await page.route("**/reschedulings", (route) => {
      expect(route.request().postDataJSON()).toEqual({ timeSlotId: target.id, previewToken: "a".repeat(64) });
      key = route.request().headers()["idempotency-key"];
      expect(key).toBeTruthy();
      committed = true;
      return pending ? route.abort("failed") : route.fulfill({ json: result });
    });
    await page.route("**/reschedulings/by-operation/*", (route) => {
      expect(route.request().url()).toContain(key);
      return route.fulfill({ json: result });
    });
    await page.goto("/reservations");
    const trigger = page.getByRole("button", { name: /Reprogramar reserva de/ });
    await trigger.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Reprogramar reserva" });
    await expect(dialog.getByRole("heading", { name: "Reprogramar reserva" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.getByRole("button", { name: "Alto contraste" }).click();
    await trigger.press("Enter");
    const days = dialog.getByRole("group", { name: "Días de la semana" });
    const earlierDay = days.getByRole("button", { name: "miércoles, 9 de diciembre de 2026" });
    const targetDay = days.getByRole("button", { name: "jueves, 10 de diciembre de 2026" });
    await expect(earlierDay).toHaveAttribute("aria-pressed", "true");
    await expect(days.getByRole("button", { name: "viernes, 11 de diciembre de 2026" })).toBeDisabled();
    const slots = dialog.getByRole("region", { name: "Franjas disponibles", exact: true });
    await slots.getByRole("button", { name: /Quedan 4 cupos/ }).press("Space");
    await expect(dialog.getByRole("button", { name: "Continuar" })).toBeVisible();
    await targetDay.press("Enter");
    await expect(targetDay).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByRole("button", { name: "Continuar" })).toHaveCount(0);
    await expect(slots.getByRole("button", { name: /Quedan 4 cupos/ })).toHaveCount(0);
    const pickerScreenshot = info.outputPath("rescheduling-picker-" + width + ".png");
    await page.screenshot({ path: pickerScreenshot });
    await info.attach("rescheduling-picker", { path: pickerScreenshot, contentType: "image/png" });
    await slots.getByRole("button", { name: /Quedan 2 cupos/ }).press("Space");
    await expect(dialog.getByText("Franja seleccionada")).toBeVisible();
    await dialog.getByRole("button", { name: "Continuar" }).press("Enter");
    await expect(dialog.getByRole("heading", { name: "Revise el cambio" })).toBeFocused();
    await expect(dialog.getByText("Franja actual", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Nueva franja", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Si tiene un código QR", { exact: false })).toBeVisible();
    if (pending) {
      await expect(dialog.getByText("cuenta como incumplimiento", { exact: false })).toBeVisible();
      await expect(dialog.getByText("perderá el cupo", { exact: false })).toBeVisible();
    }
    expect(await dialog.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(dialog.getByRole("button", { name: "Confirmar reprogramación" })).toBeInViewport({ ratio: 1 });
    const screenshot = info.outputPath(`rescheduling-${width}.png`);
    await page.screenshot({ path: screenshot });
    await info.attach("rescheduling-dialog", { path: screenshot, contentType: "image/png" });
    await dialog.getByRole("button", { name: "Confirmar reprogramación" }).press("Enter");
    if (pending) {
      await expect(dialog.getByRole("alert")).toContainText("No pudimos comprobar");
      await page.reload();
    }
    const notice = page.getByRole("status").filter({
      hasText: pending ? "La nueva franja quedó pendiente" : "Su reserva quedó reprogramada",
    });
    await expect(notice).toBeFocused();
    await expect(page.locator(`time[datetime="${target.startsAt}"]`)).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });
}

test("explains an empty week and lets students choose again when a destination fills", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-07T14:00:00Z"));
  const target = { id: "2", startsAt: "2026-12-17T15:00:00Z", endsAt: "2026-12-17T16:00:00Z", availableAttendees: 2 };
  let destinationAvailable = false;
  await page.route("**/api/me/reservations", (route) => route.fulfill({
    json: { upcoming: [{ ...upcoming, canReschedule: true }], past: [] },
  }));
  await page.route("**/reschedulings/availability?*", (route) =>
    route.fulfill({ json: { slots: destinationAvailable ? [target] : [] } }));
  await page.route("**/reschedulings/preview", (route) => route.fulfill({ json: {
    previous: upcoming, summary: { ...target, timeSlotId: target.id, reviews: [] },
    rescheduleType: "on_time", previewToken: "a".repeat(64),
  } }));
  await page.route("**/reschedulings", (route) => {
    destinationAvailable = false;
    return route.fulfill({ status: 409, json: { message: "La franja ya no está disponible. Elija otra franja." } });
  });
  await page.goto("/reservations");
  await page.getByRole("button", { name: /Reprogramar reserva de/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("No hay franjas disponibles")).toBeVisible();
  destinationAvailable = true;
  await dialog.getByRole("button", { name: "Semana siguiente" }).click();
  await dialog.getByRole("region", { name: "Franjas disponibles", exact: true })
    .getByRole("button", { name: /Quedan 2 cupos/ }).click();
  await dialog.getByRole("button", { name: "Continuar" }).click();
  await dialog.getByRole("button", { name: "Confirmar reprogramación" }).click();
  await expect(dialog.getByRole("alert")).toContainText("La franja ya no está disponible");
  await dialog.getByRole("button", { name: "Volver a consultar franjas" }).click();
  await expect(dialog.getByText("No hay franjas disponibles")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Continuar" })).toHaveCount(0);
});

const past = {
  id: "1", laboratoryId: "2", laboratoryName: "Laboratorio de prototipos",
  activityName: "Impresión de prueba", reference: null, status: "completed", attendees: null,
  startsAt: "2026-12-01T15:00:00.000Z", endsAt: "2026-12-01T16:00:00.000Z",
  cancellationDeadline: null, rescheduleDeadline: null,
  cancellationDeadlinePassed: null, rescheduleDeadlinePassed: null,
};

for (const width of [360, 1366]) {
  for (const cancellationType of ["on_time", "late"] as const) {
    test(`confirms a ${cancellationType} cancellation at ${width}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 800 });
      await page.route("**/api/me/reservations", (route) => route.fulfill({
        json: { upcoming: [{
          ...upcoming, canCancel: true, cancellationDeadlinePassed: cancellationType === "late", rescheduleDeadlinePassed: false,
        }], past: [past] },
      }));
      await page.route("**/api/laboratories/1/reservations/1/cancellations/preview", (route) =>
        route.fulfill({ json: { cancellationType, cancellationDeadline: upcoming.cancellationDeadline } }));
      let confirmations = 0;
      await page.route("**/api/laboratories/1/reservations/1/cancellations", (route) => {
        confirmations += 1;
        expect(route.request().postDataJSON()).toEqual({ expectedCancellationType: cancellationType });
        return route.fulfill({ json: { status: "cancelled_by_user", cancellationType, cancelledAt: upcoming.cancellationDeadline } });
      });

      await page.goto("/reservations");
      const trigger = page.getByRole("button", { name: /Cancelar reserva de/ });
      await trigger.press("Enter");
      const dialog = page.getByRole("dialog", { name: "¿Cancelar su reserva?" });
      await expect(dialog.getByRole("button", { name: "Mantener reserva" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      expect(confirmations).toBe(0);

      await trigger.press("Enter");
      const alert = dialog.getByRole("status").filter({
        hasText: cancellationType === "late" ? "cuenta como incumplimiento" : "El cupo quedará disponible",
      });
      await expect(alert).toBeVisible();
      const screenshot = info.outputPath(`cancellation-${cancellationType}-${width}.png`);
      await page.screenshot({ path: screenshot });
      await info.attach("cancellation-dialog", { path: screenshot, contentType: "image/png" });
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Alto contraste" }).click();
      await trigger.press("Enter");
      await expect(alert).toHaveCSS("background-color", "rgb(0, 0, 0)");
      expect(await dialog.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(width);
      await dialog.getByRole("button", { name: cancellationType === "late" ? "Cancelar de todos modos" : "Sí, cancelar reserva" }).press("Enter");
      await expect(page.getByText(cancellationType === "late" ? "Cancelada · Tardía" : "Cancelada · Oportuna")).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: "Canceló su reserva" })).toBeFocused();
      await expect(trigger).toHaveCount(0);
      expect(confirmations).toBe(1);
    });
  }
}

test("requires new confirmation after a deadline change and retries a lost response", async ({ page }) => {
  await page.route("**/api/me/reservations", (route) =>
    route.fulfill({ json: { upcoming: [{ ...upcoming, canCancel: true }], past: [] } }));
  await page.route("**/api/laboratories/1/reservations/1/cancellations/preview", (route) =>
    route.fulfill({ json: { cancellationType: "on_time", cancellationDeadline: upcoming.cancellationDeadline } }));
  const attempts: string[] = [];
  await page.route("**/api/laboratories/1/reservations/1/cancellations", (route) => {
    attempts.push(route.request().postDataJSON().expectedCancellationType);
    if (attempts.length === 1) return route.fulfill({ status: 409, json: {
      code: "cancellation_type_changed", message: "Cambió el tipo de cancelación.",
      cancellationType: "late", cancellationDeadline: upcoming.cancellationDeadline,
    } });
    if (attempts.length === 2) return route.abort("failed");
    return route.fulfill({ json: { status: "cancelled_by_user", cancellationType: "late", cancelledAt: upcoming.cancellationDeadline } });
  });

  await page.goto("/reservations");
  await page.getByRole("button", { name: /Cancelar reserva de/ }).click();
  await page.getByRole("button", { name: "Sí, cancelar reserva" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Cambió el tipo de cancelación." })).toBeVisible();
  expect(attempts).toEqual(["on_time"]);
  await expect(page.getByRole("button", { name: "Mantener reserva" })).toBeFocused();
  const confirm = page.getByRole("button", { name: "Cancelar de todos modos" });
  await confirm.click();
  await expect(page.getByRole("alert").filter({ hasText: "No pudimos comprobar el resultado" })).toBeVisible();
  await expect(page.getByText("Cancelada · Tardía")).toHaveCount(0);
  await confirm.click();
  await expect(page.getByText("Cancelada · Tardía")).toBeVisible();
  expect(attempts).toEqual(["on_time", "late", "late"]);
});

for (const width of [360, 1366]) {
  test(`shows own reservations and keyboard-accessible details at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route("**/api/catalog/activities", (route) => route.fulfill({ json: [] }));
    await page.route("**/api/me/reservations", (route) => route.fulfill({ json: { upcoming: [upcoming], past: [past] } }));
    await page.goto("/catalog");
    await page.getByRole("link", { name: "Mis reservas" }).press("Enter");
    await expect(page.getByRole("link", { name: "Mis reservas" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("tab", { name: "Próximas (1)" })).toHaveAttribute("aria-selected", "true");
    const upcomingCard = page.getByRole("article");
    for (const text of ["Laboratorio de manufactura", "2 asistentes", "Confirmada", "10:00", "Plazos sin incumplimiento vencidos"]) {
      await expect(upcomingCard).toContainText(text);
    }
    await expect(upcomingCard.getByText("Vencido", { exact: true })).toHaveCount(2);
    await expect(upcomingCard).toContainText("Una reprogramación fuera del plazo se registra como tardía.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    const status = upcomingCard.getByText("Confirmada", { exact: true });
    const contrast = await status.evaluate((element) => {
      function luminance(rgb: string) {
        const [red, green, blue] = rgb.match(/\d+/g)!.map((value) => {
          const component = Number(value) / 255;
          return component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      }
      const style = getComputedStyle(element);
      const [dark, light] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => a - b);
      return (light + 0.05) / (dark + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    const upcomingScreenshot = info.outputPath("upcoming-reservations.png");
    await page.screenshot({ path: upcomingScreenshot, fullPage: true });
    await info.attach("upcoming-reservations", { path: upcomingScreenshot, contentType: "image/png" });

    await page.getByText("¿Qué significa cada estado?", { exact: true }).press("Enter");
    await expect(page.getByText("Su cupo está confirmado.")).toBeVisible();
    await page.getByText("¿Qué significa cada estado?", { exact: true }).press("Enter");
    await page.getByRole("tab", { name: "Próximas (1)" }).press("ArrowRight");
    const pastTab = page.getByRole("tab", { name: "Pasadas (1)" });
    await expect(pastTab).toBeFocused();
    await expect(pastTab).toHaveAttribute("aria-selected", "true");
    expect(await pastTab.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe("solid");
    const pastCard = page.getByRole("article");
    await expect(pastCard).toContainText("Finalizada");
    await expect(pastCard).toContainText("Asistentes sin registrar");
    await pastTab.press("Tab");
    await expect(page.getByRole("tabpanel")).toBeFocused();
    await page.keyboard.press("Tab");
    const details = pastCard.getByText("Ver detalle", { exact: false });
    await expect(details).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(pastCard.getByText("Sin plazo registrado")).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 360) {
      expect(await details.evaluate((element) => (
        element.getBoundingClientRect().bottom <= document.querySelector(".catalog-nav")!.getBoundingClientRect().top
      ))).toBe(true);
    }
    const pastScreenshot = info.outputPath("past-reservations.png");
    await page.screenshot({ path: pastScreenshot, fullPage: true });
    await info.attach("past-reservations", { path: pastScreenshot, contentType: "image/png" });

    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await expect(pastCard.getByText("Finalizada", { exact: true })).toHaveCSS("color", "rgb(255, 255, 255)");
    if (width === 360) {
      const activeIcon = page.getByRole("link", { name: "Mis reservas" }).locator(".catalog-nav-icon");
      await expect(activeIcon).toHaveCSS("background-color", "rgb(0, 0, 0)");
      expect(await activeIcon.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(24);
    }
    await page.getByRole("link", { name: "Catálogo", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
  });
}

test("recovers from a failed request and shows empty periods", async ({ page }) => {
  let unavailable = true;
  await page.route("**/api/me/reservations", (route) => unavailable
    ? route.fulfill({ status: 500, json: {} })
    : route.fulfill({ json: { upcoming: [], past: [] } }));
  await page.goto("/reservations");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/No pudimos completar la consulta/);
  unavailable = false;
  await page.getByRole("button", { name: "Volver a consultar" }).press("Enter");
  await expect(page.getByText("No tiene reservas próximas.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Consultar el catálogo" })).toBeVisible();
  await page.getByRole("tab", { name: "Pasadas (0)" }).click();
  await expect(page.getByText("No tiene reservas pasadas.")).toBeVisible();
});
