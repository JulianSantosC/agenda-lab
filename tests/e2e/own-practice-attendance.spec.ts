import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const teacherToken = fixturePath
  ? (JSON.parse(readFileSync(fixturePath, "utf8")) as { teacherTokens?: string[] }).teacherTokens?.[0]
  : undefined;

const group = {
  id: "1", laboratoryId: "1", laboratoryName: "Laboratorio de manufactura", activityId: "1",
  activityName: "Mecanizado de prueba", courseGroup: "Diseño de máquinas · Grupo 1",
  startsAt: "2026-12-03T03:00:00.000Z", endsAt: "2026-12-03T04:00:00.000Z", status: "completed",
  attendees: 5, actualAttendees: 5, revision: 0, canCancel: false, cancellationType: null, outcomeReason: null,
};

const practices = {
  upcoming: [{ ...group, id: "6", courseGroup: "Diseño de máquinas · Grupo 3", status: "confirmed",
    startsAt: "2099-12-04T13:00:00.000Z", endsAt: "2099-12-04T14:00:00.000Z", actualAttendees: null, canCancel: true }],
  past: [group,
    { ...group, laboratoryId: "2", laboratoryName: "Laboratorio de procesos", actualAttendees: 2 },
    { ...group, id: "2", courseGroup: "Diseño de máquinas · Grupo 2", actualAttendees: 0,
      startsAt: "2026-12-01T15:00:00.000Z", endsAt: "2026-12-01T16:00:00.000Z", status: "confirmed" },
    { ...group, id: "3", courseGroup: null, actualAttendees: null,
      startsAt: "2026-12-01T14:00:00.000Z", endsAt: "2026-12-01T15:00:00.000Z" },
    { ...group, id: "4", courseGroup: "Diseño de máquinas · Grupo 2", actualAttendees: 0, status: "no_show",
      startsAt: "2026-11-30T15:00:00.000Z", endsAt: "2026-11-30T16:00:00.000Z" },
  ],
};

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!teacherToken, "Set AVAILABILITY_STUDENT_FIXTURE for an authenticated instructor browser session.");
  await context.addCookies([{ name: "agenda_lab_session", value: teacherToken!, url: baseURL!, httpOnly: true }]);
});

for (const width of [360, 1366]) {
  test(`filters own practice attendance by group, activity and Bogota dates at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route("**/api/me/group-reservations", (route) => route.fulfill({ json: practices }));
    await page.goto("/practices?laboratoryId=1&reservationId=1");
    const table = page.getByRole("table", { name: "Reservas de grupo" });
    const rows = table.getByRole("row").filter({ has: page.getByRole("cell") });
    const complete = rows.filter({ hasText: "Asistencia completa" });
    await expect(complete).toBeFocused();
    await expect(rows).toHaveCount(6);
    await expect(table.getByRole("columnheader", { name: "Asistentes registrados" })).toBeAttached();
    await expect(complete.getByRole("cell").nth(4)).toHaveText(/5$/);
    await expect(rows.filter({ hasText: "Asistencia parcial" }).getByRole("cell").nth(4)).toHaveText(/2$/);
    const zero = rows.filter({ hasText: "Grupo 2" }).filter({ hasText: "Confirmada" });
    await expect(zero.getByRole("cell").nth(4)).toHaveText(/0$/);
    await expect(zero).not.toContainText("Inasistencia");
    await expect(rows.filter({ hasText: "Sin curso registrado" }).getByRole("cell").nth(4)).toHaveText(/Sin registro$/);
    await expect(rows.filter({ hasText: "Grupo 3" }).getByRole("cell").nth(4)).toHaveText(/Sin registro$/);
    await expect(rows.filter({ hasText: "Inasistencia" })).toHaveCount(1);
    await expect(table.getByRole("button", { name: /Ver código QR/ })).toBeVisible();
    await expect(table.getByRole("button", { name: /Cancelar práctica/ })).toBeVisible();

    const course = page.getByRole("combobox", { name: "Curso o grupo", exact: true });
    const activity = page.getByRole("combobox", { name: "Actividad", exact: true });
    const from = page.getByLabel("Desde", { exact: true });
    const to = page.getByLabel("Hasta", { exact: true });
    const clear = page.getByRole("button", { name: "Limpiar filtros" });
    await course.selectOption(group.courseGroup);
    await expect(rows).toHaveCount(2);
    await course.press("Tab");
    await expect(activity).toBeFocused();
    await expect(activity.getByRole("option", { name: /Mecanizado de prueba/ })).toHaveCount(2);
    await activity.selectOption("1:1");
    await expect(rows).toHaveCount(1);
    await from.fill("2026-12-02");
    await to.fill("2026-12-02");
    await expect(complete).toBeVisible();

    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await course.press("Tab");
    await expect(activity).toBeFocused();
    await expect(activity).toHaveCSS("outline-style", "solid");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const filtersScreenshot = info.outputPath(`practice-attendance-filters-${width}.png`);
    await page.screenshot({ path: filtersScreenshot });
    await info.attach("Filtros de prácticas", { path: filtersScreenshot, contentType: "image/png" });

    await to.fill("2026-12-01");
    await expect(to).toHaveAccessibleDescription("La fecha final debe ser igual o posterior a la inicial.");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("La fecha final debe ser igual o posterior a la inicial.");
    await expect(table).toBeHidden();
    await to.fill("2026-12-03");
    await from.fill("2026-12-03");
    await expect(page.getByRole("status").filter({ hasText: "No hay prácticas que coincidan" })).toBeVisible();
    await clear.press("Enter");
    await expect(clear).toBeFocused();
    await expect(rows).toHaveCount(6);

    await to.fill("2026-12-01");
    await expect(rows).toHaveCount(3);
    await clear.press("Enter");
    await from.fill("2026-12-02");
    await expect(rows).toHaveCount(3);
    await complete.scrollIntoViewIfNeeded();
    const countsScreenshot = info.outputPath(`practice-attendance-counts-${width}.png`);
    await page.screenshot({ path: countsScreenshot });
    await info.attach("Conteos de asistencia", { path: countsScreenshot, contentType: "image/png" });
  });
}

test("recovers the practice list from a query error and distinguishes an empty history", async ({ page }) => {
  let fail = true;
  let respond!: () => void;
  const loading = new Promise<void>((resolve) => { respond = resolve; });
  await page.route("**/api/me/group-reservations", async (route) => {
    await loading;
    await route.fulfill(fail ? { status: 503 } : { json: { upcoming: [], past: [] } });
  });
  await page.goto("/practices");
  try {
    await expect(page.getByRole("status").filter({ hasText: "Consultando sus prácticas" })).toBeVisible();
  } finally {
    respond();
  }
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("No pudimos completar la consulta. Inténtelo de nuevo.");
  fail = false;
  await page.getByRole("button", { name: "Volver a consultar" }).press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Todavía no tiene reservas de grupo." })).toBeVisible();
  await expect(page.getByRole("group", { name: "Filtrar prácticas" })).toHaveCount(0);
});
