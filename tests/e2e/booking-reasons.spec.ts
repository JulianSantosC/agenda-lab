import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  tokens: string[];
  laboratoryId: string;
  activityId: string;
} : undefined;

for (const width of [360, 1366]) {
  test(`explains booking restrictions and recovers from a stale selection at ${width}px`, async ({ context, page, baseURL }, info) => {
    test.skip(!fixture, "Set AVAILABILITY_STUDENT_FIXTURE for an authenticated browser session.");
    const { tokens, laboratoryId, activityId } = fixture!;
    await context.addCookies([{ name: "agenda_lab_session", value: tokens[0], url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 800 });
    let selectedDate = "";
    let windowClosed = false;
    await page.route("**/api/laboratories/*/availability?*", (route) => {
      const query = new URL(route.request().url()).searchParams;
      expect(query.get("includeBookingReasons")).toBe("true");
      const slotDate = new Date(`${query.get("from")}T00:00:00Z`);
      slotDate.setUTCDate(slotDate.getUTCDate() + 2);
      selectedDate = slotDate.toISOString().slice(0, 10);
      slotDate.setUTCDate(slotDate.getUTCDate() + 1);
      function slot(id: string, start: string, end: string, date = selectedDate) {
        return { id, startsAt: `${date}T${start}:00-05:00`, endsAt: `${date}T${end}:00-05:00`, availableAttendees: 0 };
      }
      return route.fulfill({ json: {
        slots: [
          { ...slot("800", "08:00", "09:00"), unavailableReason: "minimum_notice" },
          { ...slot("802", "10:00", "11:00"), waitlistType: "availability" },
          { ...slot("803", "11:00", "12:00"), ...(windowClosed ? { unavailableReason: "minimum_notice" } : { availableAttendees: 4 }) },
          { ...slot("801", "09:00", "10:00", slotDate.toISOString().slice(0, 10)), unavailableReason: "daily_reservation_limit" },
        ],
        booking: { activityReason: null, dailyLimit: 2, requiresFollowUpReview: true },
        nextAvailableDate: null,
      } });
    });
    await page.route("**/reservations/evaluations", (route) => route.fulfill({ json: {
      activityId, timeSlotId: "803", attendees: 2, activityName: "Mecanizado de prueba", laboratoryName: "Laboratorio ficticio",
      startsAt: `${selectedDate}T11:00:00-05:00`, endsAt: `${selectedDate}T12:00:00-05:00`,
      cancellationDeadline: `${selectedDate}T00:00:00-05:00`, rescheduleDeadline: `${selectedDate}T00:00:00-05:00`,
      reviews: ["admin_approval"], requiresFollowUpReview: true,
    } }));
    await page.route(`**/api/laboratories/${laboratoryId}/reservations`, (route) => {
      windowClosed = true;
      return route.fulfill({ status: 409, json: {
        code: "minimum_notice", message: "Esta franja está fuera de la anticipación mínima para reservar. Elija una franja más tarde.",
      } });
    });

    await page.goto(`/catalog/${laboratoryId}/${activityId}/availability`);
    const slots = page.getByRole("region", { name: "Franjas disponibles", exact: true });
    const dailyLimit = slots.getByText("Ya alcanzó el límite de 2 reservas para este día.");
    const days = page.getByRole("group", { name: "Días de la semana" });
    if (width === 360) await days.getByRole("button", { name: /^jueves/ }).press("Enter");
    await expect(dailyLimit).toBeVisible();
    await expect(page.getByRole("link", { name: "Ir a Mis reservas", exact: true })).toHaveAttribute("href", "/reservations");
    await expect(page.getByText("Su reserva requiere aprobación por seguimiento.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath("booking-reasons.png"), fullPage: true });

    if (width === 360) await days.getByRole("button", { name: /^miércoles/ }).press("Enter");
    const minimumNotice = slots.getByText(/Anticipación mínima vencida/).first();
    await expect(minimumNotice).toBeVisible();
    await expect(slots.getByRole("button")).toHaveCount(2);
    if (width === 360) await page.screenshot({ path: info.outputPath("booking-options.png"), fullPage: true });
    const contrast = async () => minimumNotice.evaluate((element) => {
      const foreground = getComputedStyle(element).color;
      const background = getComputedStyle(element.parentElement!).backgroundColor;
      const luminance = (rgb: string) => {
        const [red, green, blue] = rgb.match(/\d+/g)!.slice(0, 3).map((channel) => {
          const value = Number(channel) / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      };
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    });
    expect(await contrast()).toBeGreaterThanOrEqual(4.5);

    await page.getByRole("button", { name: "Alto contraste" }).press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast");
    expect(await contrast()).toBeGreaterThanOrEqual(4.5);
    const waiting = slots.getByRole("button", { name: /No quedan cupos.*Entrar en lista de espera/ });
    await waiting.press("Enter");
    await expect(page.getByRole("heading", { name: "Ingrese a la lista de espera" })).toBeFocused();
    await expect(page.getByText("Falta de cupo", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Volver a las franjas" }).press("Enter");

    await slots.getByRole("button", { name: /Quedan 4 cupos.*Reservar esta franja/ }).press("Enter");
    await expect(page.getByRole("heading", { name: "Confirme su reserva" })).toBeFocused();
    await page.getByRole("button", { name: "Confirmar reserva", exact: true }).press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Su reserva requiere aprobación por seguimiento.")).toBeVisible();
    await dialog.getByRole("button", { name: "Sí, enviar solicitud" }).press("Enter");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("anticipación mínima");
    await page.getByRole("button", { name: "Cambiar franja" }).press("Enter");
    await expect(slots.getByText(/Anticipación mínima vencida/)).toHaveCount(2);
    await expect(page.getByRole("group", { name: "Semana de consulta" }).getByRole("heading")).toBeFocused();
  });
}

test("explains training and inactive activities on direct student links", async ({ context, page, baseURL }) => {
  test.skip(!fixture, "Set AVAILABILITY_STUDENT_FIXTURE for an authenticated browser session.");
  const { tokens, laboratoryId, activityId } = fixture!;
  await context.addCookies([{ name: "agenda_lab_session", value: tokens[0], url: baseURL!, httpOnly: true }]);
  const activityEndpoint = `**/api/laboratories/${laboratoryId}/activities/${activityId}`;
  await page.route(activityEndpoint, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...await response.json(), requiresTraining: true } });
  });
  await page.goto(`/catalog/${laboratoryId}/${activityId}`);
  await expect(page.getByRole("heading", { name: "Esta actividad requiere capacitación previa" })).toBeVisible();
  await expect(page.getByText(/tenerla aprobada antes del inicio de su práctica/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Agendar capacitación" }))
    .toHaveAttribute("href", `/catalog?laboratoryId=${laboratoryId}&trainingFor=${activityId}`);
  await expect(page.getByRole("link", { name: "Ver franjas disponibles" }))
    .toHaveAttribute("href", `/catalog/${laboratoryId}/${activityId}/availability`);
  await page.unroute(activityEndpoint);
  await page.route(activityEndpoint, (route) => route.fulfill({ status: 404, json: {
    code: "activity_inactive", message: "Esta actividad está inactiva. Consulte otra actividad en el catálogo.",
  } }));
  await page.goto(`/catalog/${laboratoryId}/${activityId}/availability`);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Esta actividad está inactiva");
  await expect(page.getByRole("link", { name: "Volver al catálogo" })).toHaveAttribute("href", "/catalog");
});
