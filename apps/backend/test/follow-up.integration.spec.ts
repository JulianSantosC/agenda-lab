import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { sql } from "kysely";
import request from "supertest";
import { DatabaseService } from "../src/infrastructure/database/database.service";
import { BusinessModule } from "../src/modules/business.module";
import { ReservationRepository } from "../src/modules/reservations/persistence/reservation.repository";

const connectionString = process.env.FOLLOW_UP_TEST_DATABASE_URL;
const describeWithPostgres = connectionString ? describe : describe.skip;
const origin = "http://127.0.0.1:3000";
const main = "follow_up_fixture";
const other = "follow_up_other_fixture";
const at = (day: string, time: string) => new Date(`${day}T${time}:00-05:00`);
const table = (schema: string, name: string) => sql.id(schema, name);

describeWithPostgres("HU-25 follow-up with PostgreSQL", () => {
  let app: INestApplication;
  let database: DatabaseService;
  let now = at("2099-12-02", "09:00");
  const labs: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  function migrate(schema: string, baseline = false) {
    execFileSync(process.execPath, [
      resolve(__dirname, "../../../node_modules/node-pg-migrate/bin/node-pg-migrate.js"), "up",
      ...(baseline ? ["1796700000000", "--timestamp"] : []),
      "--migrations-dir", "migrations/laboratory", "--schema", schema, "--create-schema", "--no-verbose",
    ], {
      env: { ...process.env, DATABASE_URL: connectionString }, cwd: resolve(__dirname, ".."),
    });
  }

  async function createSlot(day: string, time: number, schema = main, code = "standard") {
    const { rows: [row] } = await sql<{ id: string; activityId: string }>`
      insert into ${table(schema, "time_slots")} (activity_rule_id, date, start_time, end_time, slot_limit)
      select rule.id, ${day}::date, make_time(${time}, 0, 0), make_time(${time + 1}, 0, 0), 10
      from ${table(schema, "activity_rules")} rule join ${table(schema, "activities")} activity on activity.id = rule.activity_id
      where activity.code = ${code} returning id::text, (select id::text from ${table(schema, "activities")} where code = ${code}) as "activityId"
    `.execute(database.db);
    return row;
  }

  async function seedReservation(slotId: string, owner: string, schema = main, status = "confirmed") {
    const { rows: [row] } = await sql<{ id: string }>`
      insert into ${table(schema, "reservations")} (user_id, time_slot_id, registered_attendees, status, reference)
      values (${ids[owner]}, ${slotId}, 2, ${status}, ${randomUUID()}) returning id::text
    `.execute(database.db);
    return row.id;
  }

  async function historicalInfractions(owner: string, reservation: string, schema: string,
    types = ["late_cancellation", "late_reschedule", "no_show"], start = new Date("2026-10-01T12:00:00Z")) {
    for (const [index, type] of types.entries()) {
      await sql`insert into ${table(schema, "infractions")} (user_id, reservation_id, type, created_at)
        values (${ids[owner]}, ${reservation}, ${type}, ${new Date(start.getTime() + index * 60_000)})`.execute(database.db);
    }
  }

  const url = (schema = main) => `/laboratories/${labs[schema]}`;
  const post = (path: string, actor: string) => request(app.getHttpServer()).post(path).set("Origin", origin).set("Cookie", cookies[actor]);
  const get = (path: string, actor: string) => request(app.getHttpServer()).get(path).set("Cookie", cookies[actor]);
  const ownNotes = (actor = "student") => get("/me/follow-up", actor);
  const create = (slot: { id: string; activityId: string }, schema = main, actor = "student", key = randomUUID()) =>
    post(`${url(schema)}/reservations`, actor).set("Idempotency-Key", key).send({
      activityId: slot.activityId, timeSlotId: slot.id, attendees: 2, ...(actor === "teacher" && { courseGroup: "Grupo 1" }),
    });
  const cancel = (id: string, type: "late" | "on_time", actor = "student", revision = 0) =>
    post(`${url()}/reservations/${id}/cancellations`, actor).send({ expectedCancellationType: type, expectedRevision: revision });
  const noShow = (id: string, actor = "admin", changes: object = {}) =>
    post(`${url()}/reservations/${id}/no-show-confirmations`, actor)
      .send({ expectedRevision: 0, expectedActualAttendees: null, attendanceChecked: true, ...changes });
  const reviews = (actor = "admin") => get(`${url()}/reviews`, actor);
  const decide = (id: string, decision: "approve" | "reject", actor = "admin") =>
    post(`${url()}/reviews/${id}/decisions`, actor).send({ decision, ...(decision === "reject" && { reason: "Motivo de prueba." }) });

  beforeAll(async () => {
    const connection = new URL(connectionString!);
    if (!/^\/hu25_integration(?:_\d+)?$/.test(connection.pathname) || !["127.0.0.1", "localhost"].includes(connection.hostname)) {
      throw new Error("Use an isolated local PostgreSQL database for follow-up integration tests.");
    }
    const previousUrl = process.env.DATABASE_URL;
    const previousOrigin = process.env.ALLOWED_ORIGINS;
    process.env.DATABASE_URL = connection.href;
    process.env.ALLOWED_ORIGINS = origin;
    try {
      database = new DatabaseService();
      const module = await Test.createTestingModule({ imports: [BusinessModule] })
        .overrideProvider(DatabaseService).useValue(database).compile();
      jest.spyOn(module.get(ReservationRepository), "clock").mockImplementation(async () => now);
      app = module.createNestApplication({ logger: false });
      app.use(cookieParser());
      app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
      await app.init();
    } finally {
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
      if (previousOrigin === undefined) delete process.env.ALLOWED_ORIGINS;
      else process.env.ALLOWED_ORIGINS = previousOrigin;
    }

    await sql`insert into public.roles (name) values ('Administrador del laboratorio'), ('Estudiante'), ('Docente/Monitor')
      on conflict (name) do nothing`.execute(database.db);
    await sql`insert into public.data_policies (name, file_path, hash, version, is_current)
      values ('HU-25 Fixture', 'fixture', repeat('5', 64), 'fixture', true)`.execute(database.db);
    for (const [name, role] of Object.entries({
      admin: "Administrador del laboratorio", otherAdmin: "Administrador del laboratorio", student: "Estudiante",
      historical: "Estudiante", legacy: "Estudiante", teacher: "Docente/Monitor", unaccepted: "Estudiante", rollback: "Estudiante",
    })) {
      const { rows: [user] } = await sql<{ id: string }>`
        insert into public.users (public_id, full_name, email, google_sub, role_id)
        select gen_random_uuid(), ${name}, ${name.toLowerCase() + "@unal.edu.co"}, ${name}, id from public.roles where name = ${role}
        returning id::text
      `.execute(database.db);
      ids[name] = user.id;
      if (name !== "unaccepted") await sql`insert into public.policy_acceptances (user_id, data_policy_id)
        select ${user.id}, id from public.data_policies where is_current`.execute(database.db);
      const token = randomBytes(32).toString("base64url");
      await sql`insert into public.sessions (user_id, token_hash, last_activity_at, expires_at)
        values (${user.id}, ${createHash("sha256").update(token).digest("hex")}, now(), now() + interval '1 hour')`.execute(database.db);
      cookies[name] = `agenda_lab_session=${token}`;
    }

    migrate(main, true);
    migrate(other);
    for (const [schema, admin] of [[main, "admin"], [other, "otherAdmin"]]) {
      const { rows: [lab] } = await sql<{ id: string }>`
        insert into public.laboratories (code, name, location, admin_id, max_capacity, daily_reservation_limit, schema_name)
        values (${schema}, ${schema}, 'Fixture', ${ids[admin]}, 60, 15, ${schema}) returning id::text
      `.execute(database.db);
      labs[schema] = lab.id;
      await sql`
        with activities as (
          insert into ${table(schema, "activities")} (code, name)
          values ('standard', 'Standard'), ('endorsement', 'Endorsement'), ('administrative', 'Administrative')
          returning id, code
        )
        insert into ${table(schema, "activity_rules")}
          (activity_id, version, duration, min_participants, max_participants, requires_instructor_endorsement, instructor_id, requires_admin_approval)
        select id, 1, 60, 1, 10, code = 'endorsement', ${ids.teacher}, code = 'administrative' from activities
      `.execute(database.db);
    }

    const past = await createSlot("2026-10-01", 8);
    await historicalInfractions("historical", await seedReservation(past.id, "historical"), main,
      ["late_reschedule", "late_cancellation", "no_show", "late_cancellation"]);
    await historicalInfractions("legacy", await seedReservation(past.id, "legacy"), main);
    await sql`insert into follow_up_fixture.follow_up_notes (user_id, remaining_requests, created_at)
      values (${ids.legacy}, 1, '2026-10-02')`.execute(database.db);
    const otherPast = await createSlot("2026-10-01", 8, other);
    await historicalInfractions("historical", await seedReservation(otherPast.id, "historical", other), other, ["late_reschedule"]);
    migrate(main);
  }, 25_000);

  afterAll(async () => {
    if (app) await app.close();
    else if (database) await database.onApplicationShutdown();
  });

  it("backfills chronological origins and one notice, preserves legacy notes and scopes reads", async () => {
    const { body: notes } = await ownNotes("historical").expect(200);
    expect(notes).toEqual([expect.objectContaining({ laboratoryId: labs[main], remainingReviews: 3 })]);
    expect(notes[0].origins.map(({ type }: { type: string }) => type)).toEqual(["late_reschedule", "late_cancellation", "no_show"]);
    const { body: legacy } = await ownNotes("legacy").expect(200);
    expect(legacy).toEqual([expect.objectContaining({ remainingReviews: 1, origins: [] })]);
    await get(`${url()}/users/${ids.historical}/follow-up`, "admin").expect(200, { note: notes[0] });
    await get(`${url()}/users/${ids.historical}/follow-up`, "otherAdmin").expect(404);
    await get(`${url()}/users/${ids.historical}/follow-up`, "teacher").expect(403);
    await ownNotes("unaccepted").expect(403);
    const { body: notices } = await get("/me/notifications", "historical").expect(200);
    expect(notices.items).toHaveLength(1);
    const { rows: [audit] } = await sql<{ readCount: number }>`
      select count(*)::int as "readCount" from follow_up_fixture.audit_logs where action = 'follow_up.read' and entity_id = ${notes[0].id}
    `.execute(database.db);
    expect(audit.readCount).toBe(2);
  });

  it("requires verified attendance after closing and records one infraction across repeated confirmations", async () => {
    const closed = await createSlot("2099-12-02", 8);
    const future = await createSlot("2099-12-02", 10);
    const absent = await seedReservation(closed.id, "student");
    const present = await seedReservation(closed.id, "legacy");
    now = at("2099-12-02", "08:30");
    await post(`${url()}/reservations/${present}/attendance`, "admin")
      .send({ expectedRevision: 0, expectedActualAttendees: null, actualAttendees: 1 }).expect(200);
    await noShow(absent).expect(409);
    now = at("2099-12-02", "09:00");
    await noShow(await seedReservation(future.id, "legacy")).expect(409);
    await noShow(await seedReservation(closed.id, "legacy", main, "cancelled_by_lab")).expect(409);
    await noShow(present, "admin", { expectedActualAttendees: 1 }).expect(409);
    await noShow(absent, "admin", { expectedRevision: 1 }).expect(409);
    await noShow(absent, "admin", { attendanceChecked: false }).expect(400);
    await noShow(absent, "otherAdmin").expect(404);
    await noShow(absent, "student").expect(403);
    const [first, second] = await Promise.all([noShow(absent).expect(200), noShow(absent).expect(200)]);
    expect(first.body).toEqual(second.body);
    expect(first.body.status).toBe("no_show");
    const { rows: [stored] } = await sql<{ count: number }>`
      select count(*)::int from follow_up_fixture.infractions where reservation_id = ${absent} and type = 'no_show'
    `.execute(database.db);
    expect(stored.count).toBe(1);
    await ownNotes().expect(200, []);
  });

  it("rolls back the infraction and note when their audit cannot be recorded", async () => {
    const slot = await createSlot("2099-12-02", 7);
    const reservation = await seedReservation(slot.id, "rollback");
    await historicalInfractions("rollback", reservation, main, ["late_cancellation", "late_reschedule"]);
    await sql`alter table follow_up_fixture.audit_logs add constraint fail_follow_up_audit
      check (action <> 'follow_up.created') not valid`.execute(database.db);
    try {
      await noShow(reservation).expect(500);
    } finally {
      await sql`alter table follow_up_fixture.audit_logs drop constraint fail_follow_up_audit`.execute(database.db);
    }
    const { rows: [actual] } = await sql<{ status: string; infractions: number }>`
      select status, (select count(*)::int from follow_up_fixture.infractions where reservation_id = ${reservation}) as infractions
      from follow_up_fixture.reservations where id = ${reservation}
    `.execute(database.db);
    expect(actual).toEqual({ status: "confirmed", infractions: 2 });
    await ownNotes("rollback").expect(200, []);
    const { body: notices } = await get("/me/notifications", "rollback").expect(200);
    expect(notices.items).toHaveLength(0);
    await noShow(reservation).expect(200);
    expect((await ownNotes("rollback").expect(200)).body).toHaveLength(1);
  });

  it("opens a mixed note and applies exactly three concurrent assignments, with replacement and repeat cycles", async () => {
    const source = await createSlot("2099-12-02", 11);
    const original = await createSlot("2099-12-02", 12);
    const target = await createSlot("2099-12-02", 16);
    const cancelled = await seedReservation(source.id, "student");
    await cancel(cancelled, "late").expect(200);
    await ownNotes().expect(200, []);
    const moved = await seedReservation(original.id, "student");
    const move = `${url()}/reservations/${moved}/reschedulings`;
    const { body: preview } = await post(`${move}/preview`, "student").send({ timeSlotId: target.id }).expect(200);
    expect(preview.rescheduleType).toBe("late");
    const moveKey = randomUUID();
    const body = { timeSlotId: target.id, previewToken: preview.previewToken };
    await post(move, "student").set("Idempotency-Key", moveKey).send(body).expect(200);
    await post(move, "student").set("Idempotency-Key", moveKey).send(body).expect(200);
    const { body: [note] } = await ownNotes().expect(200);
    expect(note.remainingReviews).toBe(3);
    expect(note.origins.map(({ type }: { type: string }) => type)).toEqual(["no_show", "late_cancellation", "late_reschedule"]);

    const elsewhere = await createSlot("2099-12-03", 8, other);
    expect((await create(elsewhere, other).expect(201)).body.status).toBe("confirmed");
    const combined = await createSlot("2099-12-03", 10, main, "endorsement");
    const { body: combinedBooking } = await create(combined).expect(201);
    expect(combinedBooking.reviews).toEqual(["admin_approval", "instructor_endorsement"]);
    const slots = await Promise.all([11, 12, 13].map((hour) => createSlot("2099-12-03", hour)));
    const operations = slots.map(() => randomUUID());
    const concurrent = await Promise.all(slots.map((slot, i) => create(slot, main, "student", operations[i]).expect(201)));
    expect(concurrent.map(({ body: booking }) => booking.status).sort()).toEqual(["confirmed", "pending_approval", "pending_approval"]);
    await create(slots[0], main, "student", operations[0]).expect(200);
    const { body: [endorsement] } = await reviews("teacher").expect(200);
    expect(endorsement.followUpRemaining).toBeNull();
    expect(endorsement.followUpUserId).toBeUndefined();
    expect(endorsement.followUp).toBeUndefined();
    const ordinarySlot = await createSlot("2099-12-03", 19, main, "administrative");
    const { body: ordinary } = await create(ordinarySlot).expect(201);
    const { body: byReservation } = await reviews().expect(200);
    const ordinaryReview = byReservation.find(({ reservationId }: { reservationId: string }) => reservationId === ordinary.id);
    expect(ordinaryReview).toMatchObject({ followUpRemaining: 3, followUpUserId: ids.student });
    expect(ordinaryReview.followUp).toBeUndefined();
    await decide(ordinaryReview.id, "approve").expect(200);
    expect((await ownNotes().expect(200)).body[0].remainingReviews).toBe(3);
    await decide(endorsement.id, "reject", "teacher").expect(200);
    const replacement = await createSlot("2099-12-03", 14);
    const { body: replacementBooking } = await create(replacement).expect(201);
    expect(replacementBooking.status).toBe("pending_approval");
    await cancel(replacementBooking.id, "on_time").expect(200);
    const expiredSlot = await createSlot("2099-12-03", 15);
    const { body: expiring } = await create(expiredSlot).expect(201);
    expect(expiring.status).toBe("pending_approval");
    await sql`update follow_up_fixture.reservations set approval_expires_at = ${now} where id = ${expiring.id}`.execute(database.db);
    const afterExpiry = await createSlot("2099-12-03", 17, main, "endorsement");
    const { body: pending } = await create(afterExpiry).expect(201);
    expect(pending.status).toBe("pending_approval");

    const destination = await createSlot("2099-12-04", 13, main, "endorsement");
    const change = `${url()}/reservations/${pending.id}/reschedulings`;
    const changeInput = { timeSlotId: destination.id, cause: "laboratory" };
    const { body: movePreview } = await post(`${change}/preview`, "admin").send(changeInput).expect(200);
    const { body: movedPending } = await post(change, "admin").set("Idempotency-Key", randomUUID())
      .send({ ...changeInput, previewToken: movePreview.previewToken }).expect(200);
    expect(movedPending).toMatchObject({ status: "pending_approval", revision: 1 });

    await historicalInfractions("student", moved, main, undefined, now);
    const { body: queue } = await reviews().expect(200);
    expect(queue).toHaveLength(3);
    for (const review of queue) {
      expect(review.followUp).toEqual({ noteId: note.id, remainingReviews: 3, state: "pending" });
    }
    await Promise.all([decide(queue[0].id, "approve").expect(200), decide(queue[0].id, "approve").expect(200)]);
    await decide(queue[1].id, "reject").expect(200);
    expect((await ownNotes().expect(200)).body[0].remainingReviews).toBe(1);
    await decide(queue[2].id, "approve").expect(200, { status: "approved", reservationStatus: "pending_approval" });
    const { body: [nextNote] } = await ownNotes().expect(200);
    expect(nextNote.id).not.toBe(note.id);
    expect(nextNote.remainingReviews).toBe(3);
    const { body: resolved } = await get(`${url()}/reviews?status=resolved`, "admin").expect(200);
    const counted = resolved.filter(({ followUp }: { followUp?: { state: string } }) => followUp?.state === "counted");
    expect(counted).toHaveLength(3);
    for (const review of counted) {
      expect(review.followUp).toEqual({ noteId: note.id, remainingReviews: 0, state: "counted" });
    }
    expect(resolved).toContainEqual(expect.objectContaining({ reservationId: pending.id,
      followUp: { noteId: note.id, remainingReviews: 0, state: "closed" } }));
    expect(resolved.find(({ id }: { id: string }) => id === ordinaryReview.id).followUp).toBeUndefined();
    const assignedNote = `${url()}/users/${ids.student}/follow-up`;
    await get(assignedNote, "admin").expect(200, { note: nextNote });
    await get(`${assignedNote}?noteId=${note.id}`, "admin").expect(200, { note: { ...note, remainingReviews: 0 } });
    await get(`${assignedNote}?noteId=${note.id}`, "otherAdmin").expect(404);
    await get(`${assignedNote}?noteId=${note.id}`, "teacher").expect(403);
    await get(`${assignedNote}?noteId=bad`, "admin").expect(400);
    await get(`${url()}/users/${ids.historical}/follow-up?noteId=${note.id}`, "admin").expect(404);
    const { body: [lastEndorsement] } = await reviews("teacher").expect(200);
    await decide(lastEndorsement.id, "approve", "teacher").expect(200, { status: "approved", reservationStatus: "confirmed" });

    // A later administrative review of the same reservation follows the activity's requirements.
    await sql`update follow_up_fixture.activity_rules rule set requires_admin_approval = true
      from follow_up_fixture.activities activity where activity.id = rule.activity_id and activity.code = 'endorsement'`.execute(database.db);
    const nextDestination = await createSlot("2099-12-04", 14, main, "endorsement");
    const nextMove = { timeSlotId: nextDestination.id, cause: "laboratory" };
    const { body: nextPreview } = await post(`${change}/preview`, "admin").send(nextMove).expect(200);
    await post(change, "admin").set("Idempotency-Key", randomUUID())
      .send({ ...nextMove, previewToken: nextPreview.previewToken }).expect(200);
    const { body: [laterReview] } = await reviews().expect(200);
    expect(laterReview.reservationId).toBe(pending.id);
    expect(laterReview.followUp).toBeUndefined();
    const { rows: archived } = await sql<{ remaining_requests: number }>`
      select remaining_requests from follow_up_fixture.follow_up_notes where user_id = ${ids.student} order by id
    `.execute(database.db);
    expect(archived.map(({ remaining_requests }) => remaining_requests)).toEqual([0, 3]);
  });

  it("keeps a teacher's note beyond a month and assigns the next group reservation", async () => {
    now = at("2099-12-05", "09:00");
    const slot = await createSlot("2099-12-05", 10);
    const target = await createSlot("2099-12-05", 11);
    const source = await seedReservation(slot.id, "teacher", main, "cancelled_by_user");
    await historicalInfractions("teacher", source, main, ["no_show"]);
    const { body: group } = await create(slot, main, "teacher").expect(201);
    const path = `${url()}/reservations/${group.id}/reschedulings`;
    const input = { timeSlotId: target.id, cause: "requester" };
    const { body: preview } = await post(`${path}/preview`, "admin").send(input).expect(200);
    expect(preview.rescheduleType).toBe("late");
    await post(path, "admin").set("Idempotency-Key", randomUUID()).send({ ...input, previewToken: preview.previewToken }).expect(200);
    await cancel(group.id, "late", "teacher", 1).expect(200);
    now = at("2100-01-08", "09:00");
    const { body: [note] } = await ownNotes("teacher").expect(200);
    expect(note).toMatchObject({ remainingReviews: 3, laboratoryId: labs[main] });
    const nextSlot = await createSlot("2100-01-09", 11);
    const { body: nextGroup } = await create(nextSlot, main, "teacher").expect(201);
    expect(nextGroup).toMatchObject({ status: "pending_approval", reviews: ["admin_approval"], courseGroup: "Grupo 1" });
  });
});
