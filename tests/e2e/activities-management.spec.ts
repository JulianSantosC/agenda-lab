import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as { administratorToken?: string } : undefined;

for (const width of [360, 1366]) {
  test(`manages activity equipment and approvals at ${width}px`, async ({ page, context, baseURL }, info) => {
    const token = fixture?.administratorToken;
    test.skip(!token, "Use the administrator fixture to pass the page access guard.");
    await context.addCookies([{ name: "agenda_lab_session", value: token!, url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 900 });

    let saved: Record<string, unknown> | undefined;
    const sample = {
      id: "8", type: "normal", trainingForActivityId: null, name: "Práctica de medición", description: "Uso de instrumentos.", active: true,
      durationMinutes: 61, minAttendees: 1, maxAttendees: 4, revision: 2, ruleVersion: "CA-8",
      providedEquipment: "Regla\nEscuadra", requiredEquipment: "Cuaderno", maxUsesPerSlot: null,
      minBookingNoticeMinutes: 0, maxBookingNoticeMinutes: 10080,
      cancellationNoticeMinutes: 1440, rescheduleNoticeMinutes: 720,
    };
    const createdActivities: Record<string, unknown>[] = [];
    await page.route("**/api/me/review-laboratories", (route) => route.fulfill({ json: [{ id: "1", name: "Laboratorio de prueba" }] }));
    await page.route("**/api/laboratories/1/activities", (route) => route.fulfill({ json: {
      capacity: 20, instructors: [{ id: "3", name: "Docente de prueba" }],
      activities: [sample, { ...sample, id: "9", name: "Práctica de archivo", active: false }, ...createdActivities],
    } }));
    await page.route("**/api/laboratories/1/activities/8", (route) => {
      saved = route.request().postDataJSON();
      return route.fulfill({ json: { status: "saved", activity: { ...sample, ...saved } } });
    });
    await page.goto("/activities");
    const nav = page.getByRole("navigation", { name: "Navegación de administrador" });
    await expect(nav.getByRole("link", { name: "Actividades" })).toHaveAttribute("aria-current", "page");
    const more = nav.getByRole("button", { name: "Más", exact: true });
    const logout = nav.getByRole("button", { name: "Cerrar sesión" });
    if (width === 360) await more.press("Enter");
    await expect(logout).toBeInViewport({ ratio: 1 });
    if (width === 360) await more.press("Escape");
    const list = page.getByRole("table", { name: "Lista de actividades" });
    await expect(list.getByRole("columnheader")).toHaveText(["Actividad", "Duración", "Participantes", "Estado", ""]);
    await expect(list.getByRole("rowheader", { name: "Práctica de archivo" })).toBeVisible();
    await expect(page.getByText("2 actividades · 1 activa")).toBeVisible();
    await page.screenshot({ path: info.outputPath("activities-list.png"), fullPage: true });
    await page.getByRole("combobox", { name: "Estado" }).selectOption("active");
    await expect(list.getByRole("rowheader", { name: "Práctica de archivo" })).toHaveCount(0);
    await page.getByRole("searchbox").fill("sin coincidencias");
    await expect(page.getByText("No encontramos actividades con esos filtros.")).toBeVisible();
    await page.getByRole("searchbox").fill("medición");
    await expect(list.getByRole("rowheader", { name: sample.name })).toBeVisible();
    await expect(list.getByRole("cell", { name: "1 h 1 min" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.getByRole("button", { name: "Editar Práctica de medición" }).press("Enter");
    const form = page.locator("form.activity-form");
    await expect(form.getByRole("heading", { level: 2 })).toHaveText([
      "Información básica", "Requisitos", "Reglas y plazos",
      "Lo que proporciona el laboratorio", "Lo que debe traer el estudiante", "Notas y estado",
    ]);
    const equipment = form.getByRole("region", { name: "Lo que proporciona el laboratorio" });
    const add = equipment.getByRole("button", { name: /Agregar elemento/ });
    await expect(equipment.getByText("Regla", { exact: true })).toBeVisible();
    await expect(equipment.getByText("Escuadra", { exact: true })).toBeVisible();
    await add.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Agregar elemento" });
    const name = dialog.getByRole("textbox", { name: "Nombre del elemento" });
    await expect(name).toBeFocused();
    await expect(dialog).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(name).toHaveCSS("color", "rgb(34, 34, 34)");
    await name.press("Enter");
    await expect(dialog.getByRole("alert")).toHaveText("Ingrese el nombre del elemento.");
    await name.fill("Calibrador");
    await page.screenshot({ path: info.outputPath("activity-equipment-dialog.png") });
    await name.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(add).toBeFocused();
    expect(saved).toBeUndefined();
    await equipment.getByRole("button", { name: "Quitar Regla" }).press("Enter");

    const requiredEquipment = form.getByRole("region", { name: "Lo que debe traer el estudiante" });
    const addRequired = requiredEquipment.getByRole("button", { name: /Agregar elemento/ });
    await page.getByRole("button", { name: "Alto contraste" }).click();
    await addRequired.press("Enter");
    await expect(dialog).toHaveCSS("background-color", "rgb(0, 0, 0)");
    await expect(name).toHaveCSS("color", "rgb(255, 255, 255)");
    await page.keyboard.press("Escape");
    await expect(addRequired).toBeFocused();
    await page.getByRole("button", { name: "Alto contraste" }).click();

    const approval = form.getByRole("group", { name: "¿Requiere aprobación del administrador?" });
    const endorsement = form.getByRole("group", { name: "¿Requiere aval docente?" });
    await approval.getByText("Sí", { exact: true }).click();
    await expect(approval.getByRole("radio", { name: "Sí" })).toBeChecked();
    await endorsement.getByText("Sí", { exact: true }).click();
    await form.getByRole("combobox", { name: "Docente o monitor que revisa el aval" }).selectOption("3");
    await expect(form.getByRole("spinbutton", { name: "Anticipación máxima (horas)" }))
      .toHaveAccessibleDescription(/168 horas/);
    await expect(form.getByRole("spinbutton", { name: "Duración (horas)" })).toHaveValue("1.0167");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath("activities-form.png"), fullPage: true });

    await form.getByRole("button", { name: "Guardar actividad" }).press("Enter");
    await expect(page.getByText("Se guardó la actividad.")).toBeVisible();
    expect(saved).toMatchObject({
      providedEquipment: "Escuadra\nCalibrador", requiredEquipment: "Cuaderno",
      requiresAdminApproval: true, requiresInstructorEndorsement: true, instructorId: "3", revision: 2, durationMinutes: 61,
      minBookingNoticeMinutes: 0, maxBookingNoticeMinutes: 10080, cancellationNoticeMinutes: 1440, rescheduleNoticeMinutes: 720,
    });
    expect(saved).not.toHaveProperty("maxUsesPerSlot");

    let created: Record<string, unknown> | undefined;
    await page.route("**/api/laboratories/1/activities", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      created = route.request().postDataJSON();
      const activity = { ...sample, ...created, id: String(10 + createdActivities.length) };
      createdActivities.push(activity);
      return route.fulfill({ json: { status: "saved", activity } });
    });
    await page.getByRole("button", { name: /Nueva actividad/ }).press("Enter");
    await form.getByRole("textbox", { name: "Nombre de la actividad" }).fill("Práctica de prueba");
    await form.getByRole("textbox", { name: "Descripción" }).fill("Descripción de prueba");
    await form.getByRole("spinbutton", { name: "Duración (horas)" }).fill("0.75");
    await form.getByRole("spinbutton", { name: "Máximo de participantes" }).fill("6");
    await form.getByRole("group", { name: "¿Requiere capacitación previa?" }).getByText("Sí", { exact: true }).click();
    await expect(form.getByRole("status").filter({ hasText: "Capacitación previa requerida" })).toContainText("cuando un estudiante la solicite");
    const maximum = form.getByRole("spinbutton", { name: "Máximo de participantes" });
    await maximum.fill("21");
    await form.getByRole("button", { name: "Guardar actividad" }).press("Enter");
    await expect(form.getByRole("alert")).toContainText("ingrese un valor menor o igual a 20");
    await expect(maximum).toBeFocused();
    expect(created).toBeUndefined();
    await maximum.fill("6");
    await form.getByRole("button", { name: "Guardar actividad" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Nueva capacitación" })).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: "Capacitación pendiente de crear" })).toContainText("como una actividad");
    await expect(form.getByRole("button", { name: "Crear capacitación después" })).toBeVisible();
    await expect(form.getByRole("combobox", { name: "Tipo de actividad" })).toHaveValue("training");
    await expect(form.getByRole("combobox", { name: "Actividad asociada" })).toHaveValue("10");
    await expect(form.getByRole("spinbutton", { name: "Mínimo de participantes" })).toHaveCount(0);
    expect(created).toMatchObject({
      name: "Práctica de prueba", maxUsesPerSlot: 1, durationMinutes: 45,
      minBookingNoticeMinutes: 0, maxBookingNoticeMinutes: 10080, cancellationNoticeMinutes: 1440, rescheduleNoticeMinutes: 720,
      requiresAdminApproval: false, requiresInstructorEndorsement: false,
    });


    await form.getByRole("textbox", { name: "Nombre de la actividad" }).fill("Inducción de prueba");
    await form.getByRole("textbox", { name: "Descripción" }).fill("Uso seguro de los instrumentos.");
    await form.getByRole("spinbutton", { name: "Duración (horas)" }).fill("1");
    await form.getByRole("spinbutton", { name: "Máximo de participantes" }).fill("3");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath("training-activity-form.png"), fullPage: true });
    await form.getByRole("button", { name: "Guardar actividad" }).press("Enter");
    await expect(page.getByText("Se guardó la capacitación.")).toBeVisible();
    expect(created).toMatchObject({ type: "training", trainingForActivityId: "10", minAttendees: 1, maxAttendees: 3,
      requiresAdminApproval: true, requiresTraining: false });
    await page.getByRole("searchbox").clear();
    await expect(list.getByRole("rowheader", { name: /Inducción de prueba.*Capacitación/ })).toBeVisible();

    await page.route("**/api/auth/logout", (route) => route.fulfill({ json: { message: "Sesión cerrada." } }));
    // The last registered route has priority.
    await page.route("**/api/auth/logout", (route) => route.fulfill({ status: 503 }), { times: 1 });
    if (width === 360) await more.press("Enter");
    await logout.press("Enter");
    await expect(nav.getByRole("alert")).toContainText("No pudimos cerrar la sesión");
    await logout.press("Enter");
    await expect(page).toHaveURL("/");
  });
}

