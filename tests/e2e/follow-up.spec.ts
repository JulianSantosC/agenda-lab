import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test, type Locator } from "@playwright/test";
import { Client } from "pg";

const connectionString = process.env.FOLLOW_UP_BROWSER_DATABASE_URL;

async function seed(width: number) {
  const url = new URL(connectionString!);
  if (!/^\/hu25_browser(?:_\d+)?$/.test(url.pathname) || !["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error("Use an isolated local PostgreSQL database for the follow-up browser test.");
  }
  const schema = `follow_up_browser_${width}`;
  const db = new Client({ connectionString });
  await db.connect();
  try {
    await db.query("begin");
    await db.query("insert into public.roles (name) values ('Administrador del laboratorio'), ('Estudiante') on conflict (name) do nothing");
    await db.query("select pg_advisory_xact_lock(2525)");
    await db.query(`insert into public.data_policies (name, file_path, hash, version, is_current)
      select 'CP-27 Fixture', 'fixture', repeat('7', 64), 'fixture', true
      where not exists (select 1 from public.data_policies where is_current)`);
    async function account(name: string, role: string) {
      const { rows: [{ id }] } = await db.query(`insert into public.users (public_id, full_name, email, google_sub, role_id)
        select gen_random_uuid(), $1, $2, $3, id from public.roles where name = $4 returning id::text`,
      [name, `fixture-${randomUUID()}@unal.edu.co`, randomUUID(), role]);
      const token = randomBytes(32).toString("base64url");
      await db.query(`insert into public.sessions (user_id, token_hash, last_activity_at, expires_at)
        values ($1, $2, now(), now() + interval '1 hour')`,
      [id, createHash("sha256").update(token).digest("hex")]);
      await db.query(`insert into public.policy_acceptances (user_id, data_policy_id)
        select $1, id from public.data_policies where is_current`, [id]);
      return { id, token };
    }
    const suffix = randomUUID().slice(0, 8);
    const studentName = `Iván Estudiante ${suffix}`;
    const admin = await account("Julia Admin", "Administrador del laboratorio");
    const student = await account(studentName, "Estudiante");
    const labName = `Laboratorio de pruebas ${width}`;
    const { rows: [{ id: laboratoryId }] } = await db.query(`insert into public.laboratories
      (code, name, location, admin_id, max_capacity, daily_reservation_limit, schema_name)
      values ($1::text, $2, 'Fixture', $3, 60, 6, $1::text)
      on conflict (schema_name) do update set admin_id = excluded.admin_id returning id::text`, [schema, labName, admin.id]);
    async function activity(name: string, requiresApproval: boolean) {
      const { rows: [{ id }] } = await db.query(`insert into ${schema}.activities (code, name)
        values ($1, $2) returning id::text`, [randomUUID(), name]);
      const { rows: [{ id: rule }] } = await db.query(`insert into ${schema}.activity_rules
        (activity_id, version, duration, min_participants, max_participants, requires_admin_approval)
        values ($1, 1, 60, 1, 10, $2) returning id::text`, [id, requiresApproval]);
      return { id, rule, name };
    }
    const standard = await activity(`Práctica de seguimiento ${suffix}`, false);
    const routine = await activity(`Práctica con aprobación habitual ${suffix}`, true);
    const { rows: [{ closedDate, futureDate }] } = await db.query(`select
      to_char((now() at time zone 'America/Bogota')::date - 1, 'YYYY-MM-DD') as "closedDate",
      to_char((now() at time zone 'America/Bogota')::date + 1, 'YYYY-MM-DD') as "futureDate"`);
    async function slot(day: string, hour: number, rule = standard.rule) {
      const { rows: [{ id }] } = await db.query(`insert into ${schema}.time_slots
        (activity_rule_id, date, start_time, end_time, slot_limit)
        values ($1, $2, make_time($3, 0, 0), make_time($3 + 1, 0, 0), 10) returning id::text`, [rule, day, hour]);
      return id;
    }
    async function reservation(timeSlotId: string, reference: string, status = "confirmed", count: number | null = null) {
      const { rows: [{ id }] } = await db.query(`insert into ${schema}.reservations
        (user_id, time_slot_id, registered_attendees, status, actual_attendees, reference)
        values ($1, $2, 2, $3, $4, $5) returning id::text`, [student.id, timeSlotId, status, count, reference]);
      return id;
    }
    const absentRef = `AUSENTE-${suffix}`;
    const manualRef = `MANUAL-${suffix}`;
    const cancelledRef = `CANCELADA-${suffix}`;
    const futureRef = `FUTURA-${suffix}`;
    const absent = await reservation(await slot(closedDate, 8), absentRef);
    await reservation(await slot(closedDate, 9), manualRef, "confirmed", 1);
    const cancelled = await reservation(await slot(closedDate, 10), cancelledRef, "cancelled_by_user");
    await reservation(await slot(futureDate, 10), futureRef);
    const slots = [];
    for (const hour of [14, 15, 16, 17]) slots.push(await slot(futureDate, hour));
    const routineSlot = await slot(futureDate, 18, routine.rule);
    await db.query(`insert into ${schema}.infractions (user_id, reservation_id, type, created_at)
      values ($1, $2, 'late_cancellation', now() - interval '2 days'), ($1, $3, 'late_reschedule', now() - interval '1 day')`,
    [student.id, cancelled, absent]);
    await db.query("commit");
    return { admin, student, studentName, laboratoryId, labName, closedDate, futureDate, absentRef, manualRef, cancelledRef, futureRef,
      activityId: standard.id, slots, routineActivityId: routine.id, routineActivityName: routine.name, routineSlot };
  } finally {
    await db.end();
  }
}

async function expectReadableText(text: Locator, backgroundSelector = ".catalog-alert") {
  const ratio = await text.evaluate((element, selector) => {
    const content = getComputedStyle(element).color;
    const background = element.closest(selector);
    if (!background) throw new Error("Could not find the background for the text");
    const color = getComputedStyle(background).backgroundColor;
    function luminance(value: string) {
      const [red, green, blue] = value.match(/[\d.]+/g)!.slice(0, 3).map((channel) => {
        const intensity = Number(channel) / 255;
        return intensity <= 0.04045 ? intensity / 12.92 : ((intensity + 0.055) / 1.055) ** 2.4;
      });
      return red * 0.2126 + green * 0.7152 + blue * 0.0722;
    }
    const [dark, light] = [luminance(content), luminance(color)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
  }, backgroundSelector);
  expect(ratio).toBeGreaterThanOrEqual(4.5);
}

for (const width of [360, 1366]) {
  test(`confirms and reviews a follow-up note with the owner and administrator at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!connectionString, "Set FOLLOW_UP_BROWSER_DATABASE_URL for the PostgreSQL-backed follow-up test.");
    const fixture = await seed(width);
    const login = (value: string) => context.addCookies([{ name: "agenda_lab_session", value, url: baseURL!, httpOnly: true }]);
    async function expectNoOverflow() {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await page.setViewportSize({ width, height: 850 });
    await login(fixture.admin.token);
    await page.goto("/agenda");
    const date = page.getByLabel("Fecha", { exact: true });
    const reservation = (reference: string) => page.getByRole("listitem").filter({ hasText: reference });
    const confirm = (row: Locator) => row.getByRole("button", { name: /Confirmar inasistencia/ });
    await date.fill(fixture.futureDate);
    await expect(reservation(fixture.futureRef)).toBeVisible();
    await expect(confirm(reservation(fixture.futureRef))).toHaveCount(0);
    await date.fill(fixture.closedDate);

    const absent = reservation(fixture.absentRef);
    const action = confirm(absent);
    await expect(reservation(fixture.manualRef)).toContainText("Asistentes registrados: 1");
    await expect(confirm(reservation(fixture.manualRef))).toHaveCount(0);
    await expect(reservation(fixture.cancelledRef)).toBeVisible();
    await expect(confirm(reservation(fixture.cancelledRef))).toHaveCount(0);
    await action.press("Enter");
    const confirmation = page.getByRole("dialog", { name: "Confirmar inasistencia" });
    await expect(confirmation.getByRole("heading")).toBeFocused();
    await expect(confirmation).toContainText("Asistentes registrados: Sin registro");
    await page.keyboard.press("Escape");
    await expect(action).toBeFocused();
    await action.press("Enter");
    const save = confirmation.getByRole("button", { name: "Confirmar inasistencia" });
    await expect(save).toBeDisabled();
    const check = confirmation.getByRole("checkbox", { name: /Verifiqué los registros/ });
    expect(await confirmation.evaluate((dialog) =>
      dialog.scrollWidth <= dialog.clientWidth && dialog.scrollHeight <= dialog.clientHeight,
    )).toBe(true);
    expect((await check.boundingBox())?.width).toBe(20);
    await expect(save).toBeInViewport();
    await page.keyboard.press("Tab");
    await expect(check).toBeFocused();
    await check.press("Space");
    await expect(save).toBeEnabled();
    const confirmationScreenshot = info.outputPath("no-show-confirmation.png");
    await confirmation.screenshot({ path: confirmationScreenshot });
    await info.attach("no-show-confirmation", { path: confirmationScreenshot, contentType: "image/png" });
    await save.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Inasistencia confirmada. Se registró el incumplimiento." })).toBeFocused();
    await expect(absent).toContainText("Con nota de seguimiento");
    const agendaNote = absent.getByRole("button", { name: /Ver nota de seguimiento/ });
    await agendaNote.press("Enter");
    const note = page.getByRole("dialog", { name: "Nota de seguimiento" });
    await expect(note).toContainText("3 revisiones pendientes");
    await expect(note).toContainText("Inasistencia confirmada");
    await expectNoOverflow();
    const adminScreenshot = info.outputPath("administrator-follow-up.png");
    await note.screenshot({ path: adminScreenshot });
    await info.attach("administrator-follow-up", { path: adminScreenshot, contentType: "image/png" });
    await page.keyboard.press("Escape");
    await expect(agendaNote).toBeFocused();

    await login(fixture.student.token);
    await page.goto("/reservations");
    const ownNote = page.getByRole("region", { name: "Nota de seguimiento" });
    await expect(ownNote).toContainText(fixture.labName);
    await expect(ownNote).toContainText("Cancelación tardía");
    await expect(ownNote).toContainText("Reprogramación tardía");
    await expect(ownNote).toContainText("Inasistencia confirmada");
    await expectReadableText(ownNote.getByRole("heading"));
    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await expectReadableText(ownNote.getByRole("heading"));
    await expectNoOverflow();
    const screenshot = info.outputPath("owner-follow-up.png");
    await ownNote.screenshot({ path: screenshot });
    await info.attach("owner-follow-up", { path: screenshot, contentType: "image/png" });

    const currentNote = await page.request.get("/api/me/follow-up");
    expect(currentNote.ok()).toBe(true);
    const [{ id: noteId }] = await currentNote.json();
    async function book(activityId: string, timeSlotId: string) {
      const booking = await page.request.post(`/api/laboratories/${fixture.laboratoryId}/reservations`, {
        headers: { "Idempotency-Key": randomUUID(), Origin: baseURL! },
        data: { activityId, timeSlotId, attendees: 2 },
      });
      expect(booking.status()).toBe(201);
      return booking.json();
    }
    for (const slot of fixture.slots.slice(0, 3)) {
      expect(await book(fixture.activityId, slot)).toMatchObject({ status: "pending_approval", reviews: ["admin_approval"] });
    }
    expect(await book(fixture.activityId, fixture.slots[3])).toMatchObject({ status: "confirmed", reviews: [] });
    expect(await book(fixture.routineActivityId, fixture.routineSlot)).toMatchObject({ status: "pending_approval", reviews: ["admin_approval"] });

    await login(fixture.admin.token);
    await page.goto("/reviews");
    const cards = page.getByRole("article").filter({ hasText: fixture.studentName });
    const followUpLabel = page.getByText("Revisión por seguimiento", { exact: true });
    const assigned = cards.filter({ has: followUpLabel });
    const routine = cards.filter({ has: page.getByRole("heading", { name: fixture.routineActivityName }) });
    await expect(assigned).toHaveCount(3);
    await expect(routine).toBeVisible();
    await expect(routine.getByText("Revisión por seguimiento")).toHaveCount(0);
    const first = assigned.first();
    await expect(first).toContainText("3 revisiones pendientes");
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await expectReadableText(first.getByText("Revisión por seguimiento", { exact: true }), ".badge");
    await expectNoOverflow();
    const reviewScreenshot = info.outputPath("assigned-review.png");
    await first.screenshot({ path: reviewScreenshot });
    await info.attach("assigned-review", { path: reviewScreenshot, contentType: "image/png" });
    const viewNote = first.getByRole("button", { name: /Ver nota de seguimiento/ });
    await viewNote.press("Enter");
    await expect(note).toContainText("Incumplimientos que originaron la nota");
    await note.getByRole("button", { name: "Cerrar" }).press("Enter");
    await expect(viewNote).toBeFocused();

    async function approveFirst() {
      await assigned.first().getByRole("button", { name: /Aprobar solicitud/ }).press("Enter");
      await page.getByRole("dialog", { name: "Aprobar solicitud" }).getByRole("button", { name: "Aprobar solicitud" }).press("Enter");
      await expect(page.getByRole("status").filter({ hasText: "Solicitud aprobada. La reserva quedó confirmada." })).toBeVisible();
    }
    await approveFirst();
    await expect(assigned).toHaveCount(2);
    await expect(assigned.first()).toContainText("2 revisiones pendientes");
    await assigned.first().getByRole("button", { name: /Rechazar solicitud/ }).press("Enter");
    const rejection = page.getByRole("dialog", { name: "Rechazar solicitud" });
    const reason = rejection.getByRole("textbox", { name: /Motivo del rechazo/ });
    await expect(reason).toBeFocused();
    const rejectionReason = "Se requiere ajustar el alcance de la práctica.";
    await reason.fill(rejectionReason);
    await rejection.getByRole("button", { name: "Rechazar solicitud" }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Rechazo registrado" })).toBeVisible();
    await expect(assigned).toHaveCount(1);
    await expect(assigned.first()).toContainText("1 revisión pendiente");
    await approveFirst();
    await expect(assigned).toHaveCount(0);
    await expect(routine).toBeVisible();

    await page.getByRole("button", { name: "Resueltas" }).press("Enter");
    await expect(assigned).toHaveCount(3);
    const rejected = assigned.filter({ hasText: rejectionReason });
    await expect(rejected).toContainText("La decisión contó para el seguimiento.");
    const archived = rejected.getByRole("button", { name: /Ver nota de seguimiento/ });
    const historicalRequest = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname.endsWith("/follow-up") && url.searchParams.get("noteId") === noteId;
    });
    await archived.press("Enter");
    await historicalRequest;
    await expect(note).toContainText("Seguimiento completado");
    await expect(note).toContainText("Inasistencia confirmada");
    await page.keyboard.press("Escape");
    await expect(archived).toBeFocused();
    await login(fixture.student.token);
    await page.goto("/reservations");
    await expect(ownNote).toContainText("Seguimiento completado");
    await expect(ownNote).toContainText("Inasistencia confirmada");
    await expectNoOverflow();
    const closedScreenshot = info.outputPath("completed-follow-up.png");
    await ownNote.screenshot({ path: closedScreenshot });
    await info.attach("completed-follow-up", { path: closedScreenshot, contentType: "image/png" });
  });
}
