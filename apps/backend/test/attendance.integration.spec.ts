import { createHash, randomBytes } from "node:crypto";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { sql } from "kysely";
import request from "supertest";
import { DatabaseService } from "../src/infrastructure/database/database.service";
import { AttendanceModule } from "../src/modules/attendance/attendance.module";
import { ReservationRepository } from "../src/modules/reservations/persistence/reservation.repository";
import { issueReservationCredential } from "../src/modules/reservations/persistence/reservation-credentials";

const connectionString = process.env.ATTENDANCE_TEST_DATABASE_URL;
const describeWithPostgres = connectionString ? describe : describe.skip;
const origin = "http://127.0.0.1:3000";
const date = "2099-12-02";
const startsAt = new Date(`${date}T10:00:00-05:00`);
const endsAt = new Date(`${date}T11:00:00-05:00`);

describeWithPostgres("HU-22 practice attendance with PostgreSQL", () => {
  let app: INestApplication;
  let database: DatabaseService;
  let lab: string;
  let slot: string;
  let now: Date;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  async function reserve(attendees: number | null = 5, owner = "student", status = "confirmed", type = "normal") {
    const { rows: [row] } = await sql<{ id: string }>`
      insert into attendance_fixture.reservations (user_id, time_slot_id, registered_attendees, status, type)
      values (${ids[owner]}, ${slot}, ${attendees}, ${status}, ${type}) returning id
    `.execute(database.db);
    return row.id;
  }

  function post(id: string, path: string, body: object, user = "administrator") {
    const action = request(app.getHttpServer()).post(`/laboratories/${lab}/reservations/${id}/${path}`).set("Origin", origin);
    return user ? action.set("Cookie", cookies[user]).send(body) : action.send(body);
  }

  const capture = (id: string, count: number, previous: number | null = null, user?: string, revision = 0) => post(id,
    "attendance", { expectedRevision: revision, expectedActualAttendees: previous, actualAttendees: count }, user);

  const decide = (id: string, result: string, reason = "Se revisó la práctica con el grupo.", count = 1) => post(id,
    "practice-decisions", { expectedRevision: 0, expectedActualAttendees: count, expectedMinimumAttendees: 3, result, reason });

  const agenda = () => request(app.getHttpServer()).get(`/laboratories/${lab}/agenda`).query({ date }).set("Cookie", cookies.administrator);

  function correction(id: string, input: object, user = "administrator") {
    return request(app.getHttpServer()).patch(`/laboratories/${lab}/reservations/${id}/attendance`)
      .set("Origin", origin).set("Cookie", cookies[user]).send(input);
  }

  beforeAll(async () => {
    const url = new URL(connectionString!);
    if (!/^\/hu22_integration(?:_\d+)?$/.test(url.pathname) || !["127.0.0.1", "localhost"].includes(url.hostname)) {
      throw new Error("Use an isolated local PostgreSQL database for attendance integration tests.");
    }
    const previousUrl = process.env.DATABASE_URL;
    const previousOrigin = process.env.ALLOWED_ORIGINS;
    process.env.DATABASE_URL = url.href;
    process.env.ALLOWED_ORIGINS = origin;
    try {
      database = new DatabaseService();
      const module = await Test.createTestingModule({ imports: [AttendanceModule] })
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
      values ('HU-22 Fixture', 'fixture', repeat('8', 64), 'fixture', true)`.execute(database.db);
    for (const [name, role] of Object.entries({ administrator: "Administrador del laboratorio", outsider: "Administrador del laboratorio",
      student: "Estudiante", otherStudent: "Estudiante", teacher: "Docente/Monitor", otherTeacher: "Docente/Monitor",
      withoutPolicy: "Administrador del laboratorio", withoutPolicyTeacher: "Docente/Monitor" })) {
      const { rows: [user] } = await sql<{ id: string }>`
        insert into public.users (public_id, full_name, email, google_sub, role_id)
        select gen_random_uuid(), ${name}, ${name.toLowerCase() + "@unal.edu.co"}, ${name}, id from public.roles where name = ${role}
        returning id
      `.execute(database.db);
      ids[name] = user.id;
      if (!name.startsWith("withoutPolicy")) await sql`insert into public.policy_acceptances (user_id, data_policy_id)
        select ${user.id}, id from public.data_policies where is_current`.execute(database.db);
      const token = randomBytes(32).toString("base64url");
      await sql`insert into public.sessions (user_id, token_hash, last_activity_at, expires_at)
        values (${user.id}, ${createHash("sha256").update(token).digest("hex")}, now(), now() + interval '1 hour')`.execute(database.db);
      cookies[name] = `agenda_lab_session=${token}`;
    }
    const { rows: [laboratory] } = await sql<{ id: string }>`
      insert into public.laboratories (code, name, location, admin_id, max_capacity, schema_name)
      values ('attendance', 'Attendance fixture', 'Fixture', ${ids.administrator}, 60, 'attendance_fixture') returning id
    `.execute(database.db);
    lab = laboratory.id;
    const { rows: [timeSlot] } = await sql<{ id: string }>`
      with activity as (
        insert into attendance_fixture.activities (code, name) values ('practice', 'Practice fixture') returning id
      ), rule as (
        insert into attendance_fixture.activity_rules (activity_id, version, duration, min_participants, max_participants)
        select id, 1, 60, 3, 6 from activity returning id
      ) insert into attendance_fixture.time_slots (activity_rule_id, date, start_time, end_time, slot_limit)
      select id, ${date}, '10:00', '11:00', 30 from rule returning id
    `.execute(database.db);
    slot = timeSlot.id;
  });

  beforeEach(() => { now = new Date(startsAt.getTime() + 60_000); });

  afterAll(async () => {
    if (app) await app.close();
    else await database?.onApplicationShutdown();
  });

  it("audits QR checks and only registers entry when the verified attendees are saved", async () => {
    const id = await reserve();
    const token = await database.db.transaction().execute((tx) => issueReservationCredential(tx, "attendance_fixture", id, 0));
    const path = `/laboratories/${lab}/attendance/entries`;
    const entry = (value: string, user = "administrator") => request(app.getHttpServer())
      .post(path).set("Origin", origin).set("Cookie", cookies[user]).send({ token: value });
    await entry(token, "student").expect(403);
    await entry(token, "outsider").expect(404);
    await entry("invalid").expect(200).expect(({ body }) => expect(body.result).toBe("unknown"));
    now = new Date(startsAt.getTime() - 1);
    await entry(token).expect(200).expect(({ body }) => expect(body.result).toBe("outside_slot"));
    now = startsAt;
    const scans = await Promise.all([entry(token).expect(200), entry(token).expect(200)]);
    expect(scans.map(({ body }) => body.result)).toEqual(["ready", "ready"]);
    await agenda().expect(200).expect(({ body }) => {
      expect(body.find((row: { id: string }) => row.id === id).attendance).toMatchObject({ actualAttendees: null, entryAt: null });
    });
    const attendance = { expectedRevision: 0, expectedActualAttendees: null, actualAttendees: 2, attendancePlaces: [1, 3] };
    const confirmations = await Promise.all(scans.map(({ body }) => post(id, "attendance/check-in",
      { ...attendance, entryAttemptId: body.attemptId })));
    expect(confirmations.map(({ status }) => status).sort()).toEqual([200, 409]);
    const saved = scans[confirmations.findIndex(({ status }) => status === 200)].body;
    await post(id, "attendance/check-in", { ...attendance, entryAttemptId: saved.attemptId }).expect(200);
    await agenda().expect(200).expect(({ body }) => {
      expect(body.find((row: { id: string }) => row.id === id).attendance).toMatchObject({
        actualAttendees: 2, entryAt: expect.any(String), attendancePlaces: [1, 3],
        attendanceRecord: { source: "qr", registeredBy: "administrator@unal.edu.co" },
      });
    });
    await entry(token).expect(200).expect(({ body }) => expect(body.result).toBe("duplicate"));
    now = endsAt;
    await entry(token).expect(200).expect(({ body }) => expect(body.result).toBe("outside_slot"));
    await sql`update attendance_fixture.reservations set status = 'cancelled_by_user', qr_code_hash = null where id = ${id}`.execute(database.db);
    await entry(token).expect(200).expect(({ body }) => expect(body.result).toBe("not_confirmed"));
    await request(app.getHttpServer()).get(path).set("Cookie", cookies.administrator).expect(200).expect(({ body }) => {
      expect(body).toEqual(expect.arrayContaining([expect.objectContaining({ id: saved.attemptId, result: "valid", actualAttendees: 2 })]));
      expect(JSON.stringify(body)).not.toContain(token);
    });
    const { rows } = await sql<{ user_id: string; result: string; detail: object }>`select user_id, result, detail from attendance_fixture.audit_logs
      where entity_id = ${id} and action = 'attendance.entry_validated'`.execute(database.db);
    expect(rows.map(({ result }) => result).sort()).toEqual(["failure", "failure", "failure", "failure", "success", "success"]);
    expect(rows.every(({ user_id }) => user_id === ids.administrator)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("enforces the slot and activity maximum for manual check-in and protects attendance at closure", async () => {
    const id = await reserve(2);
    const attendance = { expectedRevision: 0, expectedActualAttendees: null, actualAttendees: 3, attendancePlaces: [1, 2, 3] };
    now = new Date(startsAt.getTime() - 1);
    await post(id, "attendance/check-in", attendance).expect(409).expect(({ body }) => {
      expect(body.message).toBe("No es posible registrar asistencia antes del inicio de la franja horaria");
    });
    now = startsAt;
    await post(id, "attendance/check-in", { ...attendance, actualAttendees: 7, attendancePlaces: [1, 2, 3, 4, 5, 6, 7] }).expect(400);
    await post(id, "attendance/check-in", { ...attendance, entryAttemptId: "99999" }).expect(409);
    await post(id, "attendance/check-in", attendance).expect(200);
    now = endsAt;
    await post(id, "no-show-confirmations", { expectedRevision: 0, expectedActualAttendees: 3, attendanceChecked: true }).expect(409);
    await agenda().expect(200).expect(({ body }) => {
      expect(body.find((row: { id: string }) => row.id === id)).toMatchObject({
        canConfirmNoShow: false, attendance: { actualAttendees: 3, entryAt: null, attendanceRecord: { source: "manual" } },
      });
    });
  });

  it("corrects attendance and retains both sets of verified places and the reason", async () => {
    const id = await reserve();
    await post(id, "attendance", { expectedRevision: 0, expectedActualAttendees: null, actualAttendees: 3, attendancePlaces: [3, 1, 2] }).expect(200);
    now = endsAt;
    const input = { expectedRevision: 0, expectedActualAttendees: 3, expectedAttendancePlaces: [1, 2, 3],
      actualAttendees: 2, attendancePlaces: [3, 2], reason: "Un acompañante fue contado por error." };
    await correction(id, input, "student").expect(403);
    await correction(id, input, "outsider").expect(404);
    const { attendancePlaces: _, ...countOnly } = input;
    await correction(id, countOnly).expect(400);
    const responses = await Promise.all([
      correction(id, input),
      correction(id, { ...input, actualAttendees: 1, attendancePlaces: [2] }),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    const accepted = responses[0].status === 200 ? input : { ...input, actualAttendees: 1, attendancePlaces: [2] };
    await correction(id, accepted).expect(200);
    const { rows } = await sql<{ detail: object }>`select detail from attendance_fixture.audit_logs
      where entity_id = ${id} and action = 'attendance.corrected'`.execute(database.db);
    expect(rows).toHaveLength(1);
    const acceptedPlaces = [...accepted.attendancePlaces].sort();
    expect(rows[0].detail).toMatchObject({ previousActualAttendees: 3, actualAttendees: accepted.actualAttendees,
      previousAttendancePlaces: [1, 2, 3], attendancePlaces: acceptedPlaces, reason: input.reason });
    const nextCorrection = { ...input, expectedActualAttendees: accepted.actualAttendees, expectedAttendancePlaces: acceptedPlaces,
      actualAttendees: 1, attendancePlaces: [1], reason: "Se volvió a comprobar la lista." };
    now = new Date(endsAt.getTime() + 48 * 3_600_000 + 1);
    await correction(id, nextCorrection).expect(409);
    now = new Date(endsAt.getTime() + 48 * 3_600_000);
    await correction(id, nextCorrection).expect(200);
  });

  it("withdraws an active follow-up note when a corrected absence leaves fewer than three infractions", async () => {
    const id = await reserve(5, "otherStudent");
    const first = await reserve(5, "otherStudent", "cancelled_by_user");
    const second = await reserve(5, "otherStudent", "cancelled_by_user");
    await sql`insert into attendance_fixture.infractions (user_id, reservation_id, type, created_at)
      values (${ids.otherStudent}, ${first}, 'late_cancellation', ${startsAt}),
        (${ids.otherStudent}, ${second}, 'late_cancellation', ${startsAt})`.execute(database.db);
    now = endsAt;
    await post(id, "no-show-confirmations", { expectedRevision: 0, expectedActualAttendees: null, attendanceChecked: true }).expect(200);
    await correction(id, { expectedRevision: 0, expectedActualAttendees: null, expectedAttendancePlaces: null,
      actualAttendees: 1, attendancePlaces: [1], reason: "Se verificó el registro manual." }).expect(200);
    const { rows: [state] } = await sql<{ status: string; valid: number; remaining: number }>`select status,
      (select count(*)::int from attendance_fixture.infractions where user_id = ${ids.otherStudent} and voided_at is null) as valid,
      (select sum(remaining_requests)::int from attendance_fixture.follow_up_notes where user_id = ${ids.otherStudent}) as remaining
      from attendance_fixture.reservations where id = ${id}`.execute(database.db);
    expect(state).toEqual({ status: "completed", valid: 2, remaining: 0 });

    await post(id, "no-show-confirmations", { expectedRevision: 0, expectedActualAttendees: null, attendanceChecked: true }).expect(409);
    await correction(id, { expectedRevision: 0, expectedActualAttendees: 1, expectedAttendancePlaces: [1],
      actualAttendees: 0, attendancePlaces: [], reason: "El registro manual correspondía a otra reserva." }).expect(200);
    await agenda().expect(200).expect(({ body }) => {
      expect(body.find((row: { id: string }) => row.id === id)).toMatchObject({
        status: "completed", canConfirmNoShow: true, attendance: { actualAttendees: 0, attendanceRecord: { source: "correction" } },
      });
    });
    const confirm = { expectedRevision: 0, expectedActualAttendees: 0, attendanceChecked: true };
    await post(id, "no-show-confirmations", confirm).expect(200);
    await post(id, "no-show-confirmations", confirm).expect(200);
    const { rows: [reconfirmed] } = await sql<{ unvoided: number; active: number }>`
      select count(*) filter (where voided_at is null)::int as unvoided,
        (select sum(remaining_requests)::int from attendance_fixture.follow_up_notes where user_id = ${ids.otherStudent}) as active
      from attendance_fixture.infractions where reservation_id = ${id}
    `.execute(database.db);
    expect(reconfirmed).toEqual({ unvoided: 1, active: 3 });
  });

  it("requires an assigned administrator and a confirmed practice in the time slot", async () => {
    const id = await reserve();
    await capture(id, 1, null, "").expect(401);
    await capture(id, 1, null, "student").expect(403);
    await capture(id, 1, null, "teacher").expect(403);
    await capture(id, 1, null, "withoutPolicy").expect(403);
    await capture(id, 1, null, "outsider").expect(404);
    await capture(id, 1, null, "administrator", 1).expect(409);
    await capture(await reserve(5, "student", "cancelled_by_user"), 1).expect(409);
    await capture(await reserve(5, "student", "pending_training_approval"), 1).expect(409);
    await capture(await reserve(5, "student", "confirmed", "training"), 1).expect(409);
    now = new Date(startsAt.getTime() - 1);
    await capture(id, 1).expect(409);
    now = startsAt;
    await capture(id, 1).expect(200);
    now = endsAt;
    await capture(id, 2, 1).expect(409);
    await decide(id, "proceed").expect(409);
    await agenda().expect(200).expect(({ body }) => {
      expect(body.find((row: { id: string }) => row.id === id).attendance).toMatchObject({
        canRecordAttendance: false, canDecidePractice: false, closedWithoutDecision: true,
      });
    });
  });

  it("keeps missing attendance distinct from zero and closes the alert at the exact minimum", async () => {
    const id = await reserve();
    async function expectAttendance(fields: object) {
      await agenda().expect(200).expect(({ body }) => {
        expect(body.find((row: { id: string }) => row.id === id).attendance).toMatchObject(fields);
      });
    }
    await expectAttendance({ actualAttendees: null, minimumAttendees: 3, canRecordAttendance: true, canDecidePractice: false });
    await decide(id, "proceed").expect(409);
    await capture(id, 0).expect(200, { actualAttendees: 0, minimumAttendees: 3 });
    await expectAttendance({ actualAttendees: 0, canDecidePractice: true });
    await capture(id, 3, 0).expect(200, { actualAttendees: 3, minimumAttendees: 3 });
    await capture(id, 0).expect(200, { actualAttendees: 0, minimumAttendees: 3 });
    await expectAttendance({ actualAttendees: 3, canDecidePractice: false, canRecordAttendance: false });
    await capture(id, 4, 3).expect(409);
    await decide(id, "proceed", "Motivo.", 3).expect(409);
    await capture(await reserve(), 4).expect(200, { actualAttendees: 4, minimumAttendees: 3 });
  });

  it("bounds the count, tolerates historical null declarations and checks stale inputs", async () => {
    const id = await reserve(4);
    await capture(id, -1).expect(400);
    await capture(id, 1.5).expect(400);
    await post(id, "attendance", { expectedRevision: 0, actualAttendees: 1 }).expect(400);
    await capture(id, 5).expect(400);
    await capture(await reserve(null), 7).expect(400);
    await capture(await reserve(null), 6).expect(200);
    await capture(id, 1).expect(200);
    await capture(id, 0, 1).expect(400);
    await capture(id, 2, 0).expect(409);
    await capture(id, 2, 1).expect(200);
    await decide(id, "proceed").expect(409);
    await post(id, "practice-decisions", { expectedRevision: 0, expectedActualAttendees: 2,
      expectedMinimumAttendees: 4, result: "proceed", reason: "Cambió el mínimo." }).expect(409);
  });

  it("lists recorded counts by group reservation with owner access, an audit and a dedicated schema", async () => {
    const attended = await reserve(5, "teacher", "confirmed", "teaching_practice");
    const zero = await reserve(5, "teacher", "confirmed", "teaching_practice");
    const unknown = await reserve(5, "teacher", "confirmed", "teaching_practice");
    const other = await reserve(5, "otherTeacher", "confirmed", "teaching_practice");
    const individual = await reserve(5, "student");
    await sql`with shared_practice as (select gen_random_uuid() as id)
      update attendance_fixture.reservations set waitlist_group_id = shared_practice.id, course_group = 'Diseño · Grupo 1'
      from shared_practice where reservations.id in (${sql.join([attended, zero, unknown, other])})`.execute(database.db);
    await capture(attended, 2).expect(200);
    await capture(zero, 0).expect(200);
    await capture(other, 4).expect(200);
    await capture(attended, 3, 2).expect(200);
    await capture(individual, 1).expect(200);

    now = new Date(endsAt.getTime() + 1);
    const list = () => request(app.getHttpServer()).get("/me/group-reservations");
    await list().expect(401);
    await list().set("Cookie", cookies.student).expect(403);
    await list().set("Cookie", cookies.administrator).expect(403);
    await list().set("Cookie", cookies.withoutPolicyTeacher).expect(403).expect(({ body }) => {
      expect(body.code).toBe("POLICY_ACCEPTANCE_REQUIRED");
    });
    const { rows: [activity] } = await sql<{ id: string }>`select id from attendance_fixture.activities`.execute(database.db);
    await list().set("Cookie", cookies.teacher).expect(200).expect("Cache-Control", "private, no-store").expect(({ body }) => {
      expect(body.upcoming).toEqual([]);
      expect(body.past.filter((row: { id: string }) => [attended, zero, unknown].includes(row.id))).toEqual(
        [[attended, 3], [zero, 0], [unknown, null]].map(([id, actualAttendees]) => expect.objectContaining({
          id, activityId: activity.id, courseGroup: "Diseño · Grupo 1", attendees: 5, actualAttendees,
        })),
      );
      expect(body.past.some((row: { id: string }) => row.id === other)).toBe(false);
    });
    await list().set("Cookie", cookies.otherTeacher).expect(200).expect(({ body }) => {
      expect(body.past).toEqual([expect.objectContaining({ id: other, actualAttendees: 4 })]);
    });
    const { rows: audits } = await sql`select user_id, entity_id, detail from attendance_fixture.audit_logs
      where action = 'reservation.list_read' and created_at = ${now} order by id`.execute(database.db);
    expect(audits).toEqual([ids.teacher, ids.otherTeacher].map((user_id) => ({
      user_id, entity_id: null, detail: { scope: "own_group_reservations" },
    })));

    await request(app.getHttpServer()).get("/me/reservations").set("Cookie", cookies.student).expect(200).expect(({ body }) => {
      const row = body.past.find(({ id }: { id: string }) => id === individual);
      expect(row).toBeDefined();
      expect(row).not.toHaveProperty("actualAttendees");
      expect(row).not.toHaveProperty("activityId");
    });
    const spec = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    expect(spec.paths["/me/group-reservations"].get?.responses["200"]).toMatchObject({
      content: { "application/json": { schema: { $ref: "#/components/schemas/OwnGroupReservationsResponse" } } },
    });
    expect(spec.components?.schemas?.OwnGroupReservationsResponse).toMatchObject({ properties: {
      upcoming: { items: { $ref: "#/components/schemas/OwnGroupReservationResponse" } },
      past: { items: { $ref: "#/components/schemas/OwnGroupReservationResponse" } },
    } });
    expect(spec.components?.schemas?.OwnGroupReservationResponse).toMatchObject({ properties: {
      activityId: { type: "string" }, actualAttendees: { type: "number", nullable: true },
    } });
  });

  it.each([["proceed", "student", "normal", "/me/reservations"],
    ["do_not_proceed", "teacher", "teaching_practice", "/me/group-reservations"]])(
    "persists %s once and exposes it to the owner",
    async (result, owner, type, ownPath) => {
      const id = await reserve(5, owner, "confirmed", type);
      await capture(id, 1).expect(200);
      await decide(id, result, "   ").expect(400);
      await decide(id, result, "a".repeat(501)).expect(400);
      const first = await decide(id, result, "  Motivo registrado.  ").expect(200);
      now = endsAt;
      await decide(id, result, "Motivo registrado.").expect(200, first.body);
      await decide(id, result, "Motivo distinto.").expect(409);
      await capture(id, 2, 1).expect(409);
      await agenda().expect(200).expect(({ body }) => {
        expect(body.find((row: { id: string }) => row.id === id).practiceDecision).toEqual(first.body);
      });
      await request(app.getHttpServer()).get(ownPath).set("Cookie", cookies[owner]).expect(200).expect(({ body }) => {
        expect(body.past.find((row: { id: string }) => row.id === id)).toMatchObject({ status: "confirmed", practiceDecision: first.body });
      });
      await request(app.getHttpServer()).get(`/laboratories/${lab}/reservations/${id}`)
        .set("Cookie", cookies.otherStudent).expect(404);
      const { rows } = await sql`select result, reason, decided_by, actual_attendees, minimum_attendees
        from attendance_fixture.practice_decisions where reservation_id = ${id}`.execute(database.db);
      expect(rows).toEqual([{ result, reason: "Motivo registrado.", decided_by: ids.administrator, actual_attendees: 1, minimum_attendees: 3 }]);
    });

  it("serializes competing decisions and leaves occupancy and waitlists intact", async () => {
    const id = await reserve();
    const results = await Promise.all([capture(id, 1), capture(id, 1)]);
    expect(results.map(({ status }) => status)).toEqual([200, 200]);
    const decisions = await Promise.all([decide(id, "proceed"), decide(id, "do_not_proceed")]);
    expect(decisions.map(({ status }) => status).sort()).toEqual([200, 409]);
    const { rows: [state] } = await sql`select status, registered_attendees, actual_attendees,
      (select count(*)::int from attendance_fixture.audit_logs where entity_id = ${id} and action = 'attendance.recorded') as captures,
      (select count(*)::int from attendance_fixture.audit_logs where entity_id = ${id} and action = 'attendance.practice_decided') as decisions,
      (select count(*)::int from attendance_fixture.waitlist_entries where reservation_id = ${id}) as waitlists
      from attendance_fixture.reservations where id = ${id}`.execute(database.db);
    expect(state).toEqual({ status: "confirmed", registered_attendees: 5, actual_attendees: 1, captures: 1, decisions: 1, waitlists: 0 });
  });

  it("rolls back a count or decision when its audit event fails", async () => {
    const id = await reserve();
    const failAudit = (action: string) => sql`alter table attendance_fixture.audit_logs add constraint test_audit_failure
      check (action <> ${sql.lit(action)}) not valid`.execute(database.db);
    const restoreAudit = () => sql`alter table attendance_fixture.audit_logs drop constraint test_audit_failure`.execute(database.db);

    await failAudit("attendance.recorded");
    try { await capture(id, 1).expect(500); }
    finally { await restoreAudit(); }
    await capture(id, 1).expect(200);

    await failAudit("attendance.practice_decided");
    try { await decide(id, "proceed").expect(500); }
    finally { await restoreAudit(); }
    await decide(id, "do_not_proceed").expect(200);
  });
  it("rejects a QR from another laboratory and retains its reservation identifier", async () => {
    const token = randomBytes(32).toString("base64url");
    await sql`create schema attendance_foreign`.execute(database.db);
    await sql`create table attendance_foreign.reservations (id bigint primary key, reference text)`.execute(database.db);
    await sql`insert into attendance_foreign.reservations values (42, 'FOREIGN-42')`.execute(database.db);
    const { rows: [foreign] } = await sql<{ id: string }>`
      insert into public.laboratories (code, name, location, admin_id, max_capacity, schema_name)
      values ('attendance-foreign', 'Foreign laboratory', 'Fixture', ${ids.outsider}, 60, 'attendance_foreign') returning id
    `.execute(database.db);
    await sql`insert into public.reservation_entry_credentials (fingerprint, laboratory_id, reservation_id, revision)
      values (${createHash("sha256").update(token).digest("hex")}, ${foreign.id}, 42, 0)`.execute(database.db);
    const { body } = await request(app.getHttpServer()).post(`/laboratories/${lab}/attendance/entries`)
      .set("Origin", origin).set("Cookie", cookies.administrator).send({ token }).expect(200);
    expect(body).toMatchObject({ result: "wrong_laboratory", reference: "FOREIGN-42", laboratoryName: "Foreign laboratory" });
    expect(body.reservation).toBeUndefined();
    const { rows: [event] } = await sql<{ entity_id: string | null; detail: object }>`
      select entity_id, detail from attendance_fixture.audit_logs where id = ${body.attemptId}
    `.execute(database.db);
    expect(event).toMatchObject({ entity_id: null, detail: { laboratoryId: foreign.id, reservationId: "42" } });
  });

});
