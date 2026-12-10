import { createHash, randomBytes, randomUUID } from "node:crypto";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { sql } from "kysely";
import request from "supertest";
import { DatabaseService } from "../src/infrastructure/database/database.service";
import { CatalogModule } from "../src/modules/catalog/catalog.module";
import { AvailabilityService } from "../src/modules/scheduling/domain/availability.service";
import { AvailabilityRepository } from "../src/modules/scheduling/persistence/availability.repository";
import { AttendanceModule } from "../src/modules/attendance/attendance.module";
import { ScheduleManagementModule } from "../src/modules/scheduling/schedule-management.module";
import { SchedulingModule } from "../src/modules/scheduling/scheduling.module";
import { ReservationsModule } from "../src/modules/reservations/reservations.module";
import { ReservationService } from "../src/modules/reservations/domain/reservation.service";
import { ReservationRepository } from "../src/modules/reservations/persistence/reservation.repository";
import { findEntryReservation, issueReservationCredential } from "../src/modules/reservations/persistence/reservation-credentials";
import { ReviewsModule } from "../src/modules/reviews/reviews.module";
import { EnqueueReservationEmailUseCase } from "../src/modules/notifications/domain/use-cases/enqueue-reservation-email.use-case";
import { renderReservationEmail } from "../src/modules/notifications/domain/reservation-email-renderer";
import type { ReservationEmailPayload } from "../src/modules/notifications/domain/reservation-email";
import { WaitlistsModule } from "../src/modules/waitlists/waitlists.module";
import { WaitlistService } from "../src/modules/waitlists/domain/waitlist.service";

const connectionString = process.env.AVAILABILITY_TEST_DATABASE_URL;
const describeWithPostgres = connectionString ? describe : describe.skip;
const webOrigin = "http://127.0.0.1:3000";

describeWithPostgres("Availability with PostgreSQL", () => {
  let database: DatabaseService;
  let app: INestApplication;
  let availability: AvailabilityService;
  let laboratoryId: string;
  let date: string;
  let nextDate: string;
  let outOfWindowDate: string;
  let selectedRuleId: string;
  let otherRuleId: string;
  let selectedActivityId: string;
  let otherActivityId: string;
  let userId: string;
  let openSlotId: string;
  let laterSlotId: string;
  let studentId: string;

  async function sessionCookie(accountId: string, idleMinutes = 0, lifetimeMinutes = 60, revoked = false) {
    const token = randomBytes(32).toString("base64url");
    const hash = createHash("sha256").update(token).digest("hex");
    await sql`
      insert into public.sessions (user_id, token_hash, last_activity_at, expires_at, revoked_at)
      values (
        ${accountId}, ${hash}, now() - ${idleMinutes} * interval '1 minute',
        now() + ${lifetimeMinutes} * interval '1 minute', case when ${revoked} then now() end
      )
    `.execute(database.db);
    return `agenda_lab_session=${token}`;
  }
  let blockedSlotId: string;

  const at = (day: string, time: string) => new Date(`${day}T${time}:00-05:00`);

  async function createSlot(ruleId: string, day: string, start: string, end: string, limit = 3) {
    const { rows: [slot] } = await sql<{ id: string }>`
      insert into availability_fixture.time_slots (activity_rule_id, date, start_time, end_time, slot_limit)
      values (${ruleId}, ${day}, ${start}, ${end}, ${limit}) returning id
    `.execute(database.db);
    return slot.id;
  }

  async function createReservation(slotId: string, people: number | null, status: string, age = "0 hours") {
    const { rows: [reservation] } = await sql<{ id: string }>`
      insert into availability_fixture.reservations (user_id, time_slot_id, status, registered_attendees, created_at)
      values (${userId}, ${slotId}, ${status}, ${people}, now() - ${age}::interval) returning id
    `.execute(database.db);
    return reservation.id;
  }

  beforeAll(async () => {
    const url = new URL(connectionString!);
    const supported = ["/availability_fixture", "/hu14_integration", "/hu15_integration", "/hu23_integration", "/hu23_upgrade", "/hu23_final", "/hu18_integration", "/hu18_final", "/hu19_integration", "/hu08_integration"];
    if ((!supported.includes(url.pathname) && !/^\/(?:hu24_hu27|hu28|hu29)_integration(?:_\d+)?$/.test(url.pathname)) ||
        !["127.0.0.1", "localhost"].includes(url.hostname)) {
      throw new Error("Use an isolated local database for reservation integration tests.");
    }
    const previousUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = url.href;
    try {
      database = new DatabaseService();
    } finally {
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
    const previousOrigins = process.env.ALLOWED_ORIGINS;
    process.env.ALLOWED_ORIGINS = webOrigin;
    const module = await Test.createTestingModule({ imports: [SchedulingModule, ScheduleManagementModule, CatalogModule, ReservationsModule, ReviewsModule, WaitlistsModule, AttendanceModule] })
      .overrideProvider(DatabaseService).useValue(database).compile().finally(() => {
        if (previousOrigins === undefined) delete process.env.ALLOWED_ORIGINS;
        else process.env.ALLOWED_ORIGINS = previousOrigins;
      });
    availability = module.get(AvailabilityService);
    app = module.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();

    await sql`insert into public.roles (name) values ('Administrador del laboratorio') on conflict (name) do nothing`
      .execute(database.db);
    const { rows: [fixture] } = await sql<{
      id: string;
      user_id: string;
      date: string;
      next_date: string;
      out_of_window_date: string;
    }>`
      with account as (
        insert into public.users (public_id, full_name, email, google_sub, role_id)
        select gen_random_uuid(), 'Availability Fixture', 'availability.fixture@unal.edu.co', 'fixture', id
        from public.roles where name = 'Administrador del laboratorio' returning id
      ), laboratory as (
        insert into public.laboratories
          (code, name, location, admin_id, max_capacity, daily_reservation_limit, schema_name)
        select 'fixture', 'Availability Fixture', 'Fixture', id, 60, 2, 'availability_fixture' from account
        returning id, admin_id
      )
      select id, admin_id as user_id,
        to_char((now() at time zone 'America/Bogota')::date + 2, 'YYYY-MM-DD') as date,
        to_char((now() at time zone 'America/Bogota')::date + 4, 'YYYY-MM-DD') as next_date,
        to_char((now() at time zone 'America/Bogota')::date + 6, 'YYYY-MM-DD') as out_of_window_date
      from laboratory
    `.execute(database.db);
    ({ id: laboratoryId, user_id: userId, date, next_date: nextDate, out_of_window_date: outOfWindowDate } = fixture);

    await sql`insert into public.roles (name) values ('Estudiante') on conflict (name) do nothing`
      .execute(database.db);
    const { rows: [student] } = await sql<{ id: string }>`
      insert into public.users (public_id, full_name, email, google_sub, role_id)
      select gen_random_uuid(), 'Availability Student', 'availability.student@unal.edu.co', 'fixture-student', id
      from public.roles where name = 'Estudiante' returning id
    `.execute(database.db);
    studentId = student.id;

    const { rows } = await sql<{ id: string; activity_id: string; code: string }>`
      with activities as (
        insert into availability_fixture.activities (code, name) values ('selected', 'Selected'), ('other', 'Other')
        returning id, code
      ), rules as (
        insert into availability_fixture.activity_rules (activity_id, version, duration, min_participants, max_participants)
        select id, 1, 60, 2, 12 from activities returning id, activity_id
      )
      select rules.id, rules.activity_id, activities.code from rules join activities on activities.id = rules.activity_id
    `.execute(database.db);
    const selected = rows.find(({ code }) => code === "selected")!;
    const other = rows.find(({ code }) => code === "other")!;
    ({ id: selectedRuleId, activity_id: selectedActivityId } = selected);
    ({ id: otherRuleId, activity_id: otherActivityId } = other);

    blockedSlotId = await createSlot(selectedRuleId, date, "08:00", "09:00");
    await createSlot(selectedRuleId, date, "09:00", "10:00");
    const limitedSlot = await createSlot(selectedRuleId, date, "10:00", "11:00", 1);
    openSlotId = await createSlot(selectedRuleId, date, "11:00", "12:00");
    await createSlot(selectedRuleId, date, "12:00", "13:00");
    laterSlotId = await createSlot(selectedRuleId, date, "13:00", "14:00");
    await createSlot(selectedRuleId, date, "14:00", "15:00");
    await createSlot(selectedRuleId, date, "15:00", "16:00");
    const inactiveSlotId = await createSlot(selectedRuleId, date, "16:00", "17:00");
    await createSlot(selectedRuleId, nextDate, "08:00", "09:00");
    await createSlot(selectedRuleId, outOfWindowDate, "08:00", "09:00");

    await sql`
      update availability_fixture.time_slots set is_active = false where id = ${inactiveSlotId}
    `.execute(database.db);

    await sql`
      insert into availability_fixture.blocks (activity_id, start_date, end_date, reason, status)
      values (${selectedActivityId}, ${at(date, "08:00")}, ${at(date, "09:00")}, 'Maintenance', 'scheduled'),
             (${otherActivityId}, ${at(date, "11:00")}, ${at(date, "12:00")}, 'Other activity', 'in_progress'),
             (null, ${at(date, "13:00")}, ${at(date, "14:00")}, 'Lifted', 'cancelled'),
             (null, ${at(date, "14:05")}, ${at(date, "14:15")}, 'Maintenance', 'in_progress')
    `.execute(database.db);
    await createReservation(limitedSlot, 2, "confirmed");
    await createReservation(await createSlot(otherRuleId, date, "09:15", "09:45"), 60, "confirmed");
    await createReservation(await createSlot(otherRuleId, date, "11:00", "11:30"), 55, "confirmed");
    await createReservation(await createSlot(otherRuleId, date, "11:30", "12:00"), 55, "confirmed");
    const heldSlot = await createSlot(otherRuleId, date, "12:00", "13:00");
    const holdId = await createReservation(heldSlot, 58, "pending_training_approval", "25 hours");
    await sql`
      insert into availability_fixture.requests (reservation_id, type, created_at)
      values (${holdId}, 'instructor_endorsement', now() - interval '23 hours')
    `.execute(database.db);
    const releasedSlot = await createSlot(otherRuleId, date, "13:00", "14:00");
    await createReservation(releasedSlot, 60, "pending_training_approval", "25 hours");
    await createReservation(releasedSlot, 60, "pending_spot_availability");
    await createReservation(releasedSlot, 60, "cancelled_by_user");
    await createReservation(await createSlot(otherRuleId, date, "15:00", "16:00"), null, "confirmed");
  });

  afterAll(async () => {
    if (app) await app.close();
    else await database?.onApplicationShutdown();
  });

  it("protects the public HTTP contract and lists only bookable slots", async () => {
    const endpoint = `/laboratories/${laboratoryId}/availability`;
    const query = {
      activityId: selectedActivityId,
      from: date,
      to: nextDate,
    };
    const http = request(app.getHttpServer());

    await http.get(endpoint).query(query).expect(401);
    await http.get(endpoint).query(query).set("Cookie", await sessionCookie(studentId, 30)).expect(401);
    await http.get(endpoint).query(query).set("Cookie", await sessionCookie(studentId, 0, -1)).expect(401);
    await http.get(endpoint).query(query).set("Cookie", await sessionCookie(studentId, 0, 60, true)).expect(401);
    await http.get(endpoint).query(query).set("Cookie", await sessionCookie(userId)).expect(403);
    const cookie = await sessionCookie(studentId, 25);
    await http.get(endpoint).query(query).set("Cookie", cookie).expect(403);

    await sql`
      with policies as (
        insert into public.data_policies (name, file_path, hash, version, is_current)
        values ('Fixture policy', 'fixture', repeat('0', 64), '1', false),
          ('Fixture policy', 'fixture', repeat('1', 64), '2', true)
        returning id, is_current
      )
      insert into public.policy_acceptances (user_id, data_policy_id)
      select ${studentId}, id from policies where not is_current
    `.execute(database.db);
    await http.get(endpoint).query(query).set("Cookie", cookie).expect(403);
    await sql`
      insert into public.policy_acceptances (user_id, data_policy_id)
      select ${studentId}, id from public.data_policies where is_current
    `.execute(database.db);

    await http.get(endpoint).query({ ...query, from: "2026-02-30" }).set("Cookie", cookie).expect(400);
    await http.get(endpoint).query({ ...query, attendees: 32768 }).set("Cookie", cookie).expect(400);
    await http.get(endpoint).query({ ...query, to: date }).set("Cookie", cookie).expect(400);
    await http.get("/catalog/activities").set("Cookie", cookie).expect(200).expect(({ body }) => {
      expect(body).toEqual(expect.arrayContaining([expect.objectContaining({
        laboratoryId, id: selectedActivityId, minAttendees: 2, maxAttendees: 12,
      })]));
    });
    await http.get(`/laboratories/${laboratoryId}/activities/${selectedActivityId}`)
      .set("Cookie", cookie).expect(200);
    await http.get(`/laboratories/900/activities/${selectedActivityId}`).set("Cookie", cookie).expect(404);

    await http.get(endpoint).query(query).set("Cookie", cookie)
      .expect("Cache-Control", "private, no-store").expect(200).expect(({ body }) => {
        expect(body.slots).toHaveLength(3);
        expect(body.slots[0]).toMatchObject({ id: openSlotId, availableAttendees: 5 });
        expect(body.slots[1].availableAttendees).toBe(2);
        expect(body.slots[2].id).toBe(laterSlotId);
        expect(body.nextAvailableDate).toBeNull();
      });
    await http.get(endpoint).query({ ...query, attendees: 6 }).set("Cookie", cookie)
      .expect(200).expect(({ body }) => {
        expect(body.slots.map(({ id }: { id: string }) => id)).toEqual([laterSlotId]);
      });
    await http.get(endpoint).query({ ...query, from: nextDate, to: outOfWindowDate, attendees: 13 })
      .set("Cookie", cookie).expect(200, { slots: [], nextAvailableDate: null });
  });

  it("filters physical occupancy, activity limits, maintenance and approval holds", async () => {
    const result = await availability.list({
      laboratoryId, activityId: selectedActivityId, from: at(date, "08:00"), to: at(date, "17:00"), attendees: 5,
    });
    expect(result).toEqual({
      slots: [
        { id: openSlotId, startsAt: at(date, "11:00"), endsAt: at(date, "12:00"), availableAttendees: 5 },
        { id: laterSlotId, startsAt: at(date, "13:00"), endsAt: at(date, "14:00"), availableAttendees: 12 },
      ],
      nextAvailableDate: null,
    });
  });

  it("returns the next Bogotá calendar date when the range has no room for the group", async () => {
    expect(await availability.list({
      laboratoryId, activityId: selectedActivityId, from: at(date, "14:00"), to: at(nextDate, "00:00"), attendees: 6,
    })).toEqual({ slots: [], nextAvailableDate: nextDate });
  });

  it("uses the latest booking notice and exposes a lifted block on the next read", async () => {
    const query = { laboratoryId, activityId: selectedActivityId, from: at(date, "08:00"), to: at(date, "09:00") };
    const farQuery = { ...query, from: at(outOfWindowDate, "08:00"), to: at(outOfWindowDate, "09:00") };
    expect((await availability.list(farQuery)).slots).toHaveLength(1);
    await sql`
      update availability_fixture.blocks set status = 'cancelled'
      where activity_id = ${selectedActivityId} and start_date = ${at(date, "08:00")}
    `.execute(database.db);
    expect((await availability.list(query)).slots.map(({ id }) => id)).toEqual([blockedSlotId]);

    await sql`
      insert into availability_fixture.activity_rules (
        activity_id, version, duration, min_participants, max_participants,
        min_booking_notice_minutes, max_booking_notice_minutes
      )
      values (${selectedActivityId}, 2, 60, 2, 12, 3 * 24 * 60, 5 * 24 * 60)
    `.execute(database.db);
    expect(await availability.list(query)).toEqual({ slots: [], nextAvailableDate: nextDate });
    expect(await availability.list(farQuery)).toEqual({ slots: [], nextAvailableDate: null });
    expect(await availability.list({ ...query, studentId })).toMatchObject({
      slots: [{ id: blockedSlotId, unavailableReason: "minimum_notice" }], nextAvailableDate: nextDate,
    });
    expect(await availability.list({ ...farQuery, studentId })).toMatchObject({
      slots: [{ unavailableReason: "maximum_notice" }], nextAvailableDate: null,
    });
    const cookie = await sessionCookie(studentId);
    await reserve(cookie, selectedActivityId, blockedSlotId).expect(409)
      .expect(({ body }) => expect(body.code).toBe("minimum_notice"));

    await sql`
      update availability_fixture.activities set is_active = false where id = ${selectedActivityId}
    `.execute(database.db);
    expect(await availability.list(query)).toEqual({ slots: [], nextAvailableDate: null });
    expect(await availability.list({ ...query, studentId })).toMatchObject({
      slots: [], booking: { activityReason: "activity_inactive" },
    });
    await request(app.getHttpServer()).get(`/laboratories/${laboratoryId}/activities/${selectedActivityId}`)
      .set("Cookie", cookie).expect(404).expect(({ body }) => {
        expect(body).toEqual({ code: "activity_inactive", message: expect.stringContaining("inactiva") });
      });
    await reserve(cookie, selectedActivityId, blockedSlotId).expect(409)
      .expect(({ body }) => expect(body.code).toBe("activity_inactive"));
  });

  function reserve(cookie: string, activityId: string, timeSlotId: string, key = randomUUID(), attendees = 2) {
    return request(app.getHttpServer()).post(`/laboratories/${laboratoryId}/reservations`)
      .set("Origin", webOrigin).set("Cookie", cookie).set("Idempotency-Key", key).send({ activityId, timeSlotId, attendees });
  }

  it("replays one creation, recovers the receipt, and protects subsequent reads", async () => {
    const root = `/laboratories/${laboratoryId}/reservations`;
    const cookie = await sessionCookie(studentId);
    await sql`
      insert into public.policy_acceptances (user_id, data_policy_id)
      select ${userId}, id from public.data_policies where is_current
    `.execute(database.db);
    const adminCookie = await sessionCookie(userId);
    const http = request(app.getHttpServer());
    const key = randomUUID();
    const slotId = await createSlot(otherRuleId, nextDate, "16:00", "17:00");
    const input = { activityId: otherActivityId, timeSlotId: slotId, attendees: 2 };
    await http.post(root).set("Cookie", cookie).set("Idempotency-Key", key).send(input).expect(403);
    await http.post(root).set("Origin", webOrigin).set("Idempotency-Key", key).send(input).expect(401);
    await sql`update availability_fixture.time_slots set is_active = false where id = ${blockedSlotId}`.execute(database.db);
    await reserve(cookie, selectedActivityId, blockedSlotId).expect(409);
    await reserve(cookie, otherActivityId, slotId, randomUUID(), 1).expect(400);
    const submissions = await Promise.all(Array.from({ length: 11 }, () => reserve(cookie, otherActivityId, slotId, key)));
    expect(submissions.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(submissions.filter(({ status }) => status === 200)).toHaveLength(10);
    const { body } = await http.get(`${root}/by-operation/${key}`).set("Cookie", cookie).expect(200);
    expect(body).toMatchObject({ status: "confirmed", attendees: 2, timeSlotId: slotId });
    expect(body.reference).toMatch(/^AL-/);
    expect(body.requestedAt).toBe(body.confirmedAt);
    expect(submissions.every(({ body: replay }) => replay.id === body.id && replay.reference === body.reference)).toBe(true);
    await http.get(`${root}/${body.id}`).set("Cookie", adminCookie).expect(200)
      .expect(({ body: administrativeReceipt }) => expect(administrativeReceipt).toMatchObject({
        id: body.id, reference: body.reference, status: "confirmed", timeSlotId: slotId, attendees: 2,
      }));
    await http.get(`${root}/${body.id}`).expect(401);
    await reserve(cookie, otherActivityId, slotId, key, 3).expect(409);
    await reserve(cookie, otherActivityId, slotId).expect(409);
    const { rows } = await sql`
      select id from availability_fixture.audit_logs where entity_id = ${body.id} and action = 'reservation.created'
    `.execute(database.db);
    expect(rows).toHaveLength(1);
    const { rows: emails } = await sql<{ payload: ReservationEmailPayload }>`
      select payload from availability_fixture.email_outbox where reservation_id = ${body.id}
    `.execute(database.db);
    expect(emails).toEqual([{ payload: expect.objectContaining({
      event: "confirmed", recipient: expect.objectContaining({ email: "availability.student@unal.edu.co" }),
      reservation: expect.objectContaining({
        referenceCode: body.reference, attendees: 2, cancellationDeadline: body.cancellationDeadline,
        rescheduleDeadline: body.rescheduleDeadline,
        url: expect.stringContaining(`/reservations?laboratoryId=${laboratoryId}&reservationId=${body.id}`),
      }),
    }) }]);
    const message = renderReservationEmail(emails[0].payload, { organizerEmail: "laboratorio@example.test", now: new Date() });
    expect(message.subject).toContain("Reserva confirmada");
    expect(message.calendar?.content).toContain(body.reference);
    await sql`update availability_fixture.reservations set status = 'cancelled_by_user' where id = ${body.id}`.execute(database.db);
  });

  it("holds capacity while both assigned reviews are pending and expires the hold once", async () => {
    const cookie = await sessionCookie(studentId);
    const instructor = await addBookingAccount("joint-review-instructor", "Docente/Monitor");
    const start = "10:00";
    const slot = await createSlot(otherRuleId, nextDate, start, "11:00");
    await sql`
      update availability_fixture.activity_rules
      set requires_admin_approval = true, requires_instructor_endorsement = true, instructor_id = ${instructor.id}
      where id = ${otherRuleId}
    `.execute(database.db);
    try {
      const operationId = randomUUID();
      const email = jest.spyOn(app.get(EnqueueReservationEmailUseCase), "execute")
        .mockRejectedValueOnce(new Error("Initial email could not be queued"));
      try {
        await reserve(cookie, otherActivityId, slot, operationId).expect(500);
      } finally {
        email.mockRestore();
      }
      const { body } = await reserve(cookie, otherActivityId, slot, operationId).expect(201);
      expect(body).toMatchObject({ status: "pending_approval", confirmedAt: null, reviews: ["admin_approval", "instructor_endorsement"] });
      await reserve(cookie, otherActivityId, slot, operationId).expect(200);
      const { rows: emails } = await sql<{ payload: ReservationEmailPayload }>`
        select payload from availability_fixture.email_outbox where reservation_id = ${body.id}
      `.execute(database.db);
      expect(emails).toHaveLength(1);
      expect(emails[0].payload).toMatchObject({
        event: "booking_pending", pendingReviews: ["aprobación del laboratorio", "aval docente"],
        reservation: { referenceCode: body.reference, attendees: 2 },
      });
      const message = renderReservationEmail(emails[0].payload, { organizerEmail: "laboratorio@example.test", now: new Date() });
      expect(message.text).toContain("La reserva requiere aprobación del laboratorio y aval docente.");
      expect(message.text).toContain("Plazo para cancelar");
      expect(message.text).toContain("Plazo para reprogramar");
      expect(message.calendar).toBeUndefined();
      expect(Date.parse(body.approvalExpiresAt) - Date.parse(body.requestedAt)).toBe(24 * 60 * 60 * 1000);
      await sql`
        update availability_fixture.reservations set approval_expires_at = now() - interval '1 second' where id = ${body.id}
      `.execute(database.db);
      const reservations = app.get(ReservationService);
      await Promise.all([reservations.expirePending(), reservations.expirePending()]);
      const { rows } = await sql`
        select id from availability_fixture.audit_logs where entity_id = ${body.id} and action = 'reservation.expired'
      `.execute(database.db);
      expect(rows).toHaveLength(1);
      await request(app.getHttpServer()).get(`/laboratories/${laboratoryId}/reservations/${body.id}`)
        .set("Cookie", cookie).expect(200).expect(({ body }) => expect(body.status).toBe("expired"));

      const { rows: [near] } = await sql<{ date: string; start: string; end: string }>`
        with clock as (
          select date_trunc('minute', (now() + interval '10 minutes') at time zone 'America/Bogota') as candidate
        ), time_window as (
          select case when candidate::time >= time '23:59' then date_trunc('day', candidate) + interval '1 day'
            else candidate end as begins from clock
        )
        select to_char(begins, 'YYYY-MM-DD') as date, to_char(begins, 'HH24:MI') as start,
          to_char(begins + interval '1 minute', 'HH24:MI') as "end" from time_window
      `.execute(database.db);
      const nearSlot = await createSlot(otherRuleId, near.date, near.start, near.end);
      const { body: shorterHold } = await reserve(cookie, otherActivityId, nearSlot).expect(201);
      expect(shorterHold.approvalExpiresAt).toBe(shorterHold.startsAt);
    } finally {
      await sql`
        update availability_fixture.activity_rules
        set requires_admin_approval = false, requires_instructor_endorsement = false, instructor_id = null
        where id = ${otherRuleId}
      `.execute(database.db);
    }
  });

  it("admits exactly one of twenty students to the last place across twenty independent rounds", async () => {
    const { rows: students } = await sql<{ id: string }>`
      insert into public.users (public_id, full_name, email, google_sub, role_id)
      select gen_random_uuid(), 'Concurrency fixture', 'concurrent-' || n || '@unal.edu.co',
        'concurrent-' || n, role.id
      from generate_series(1, 20) n cross join public.roles role where role.name = 'Estudiante'
      returning id::text as id
    `.execute(database.db);
    for (const { id } of students) {
      await sql`
        insert into public.policy_acceptances (user_id, data_policy_id)
        select ${id}, id from public.data_policies where is_current
      `.execute(database.db);
    }
    const cookies = await Promise.all(students.map(({ id }) => sessionCookie(id)));
    const slot = await createSlot(otherRuleId, nextDate, "18:00", "19:00", 20);
    await createReservation(slot, 59, "confirmed");
    await sql`
      update availability_fixture.activity_rules set min_participants = 1 where id = ${otherRuleId}
    `.execute(database.db);
    try {
      for (let round = 0; round < 20; round++) {
        const responses = await Promise.all(cookies.map((cookie) => reserve(cookie, otherActivityId, slot, undefined, 1)));
        const winners = responses.filter(({ status }) => status === 201);
        expect(winners).toHaveLength(1);
        expect(responses.filter(({ status }) => status === 409)).toHaveLength(19);
        const { rows: [occupancy] } = await sql<{ attendees: number }>`
          select sum(registered_attendees)::integer as attendees from availability_fixture.reservations
          where time_slot_id = ${slot} and status = 'confirmed'
        `.execute(database.db);
        expect(occupancy.attendees).toBe(60);
        await sql`
          update availability_fixture.reservations set status = 'cancelled_by_user' where id = ${winners[0].body.id}
        `.execute(database.db);
      }
    } finally {
      await sql`update availability_fixture.activity_rules set min_participants = 2 where id = ${otherRuleId}`.execute(database.db);
    }
  }, 30_000);

  it("serializes overlapping submissions from the same student", async () => {
    const cookie = await sessionCookie(studentId);
    const first = await createSlot(otherRuleId, nextDate, "19:00", "20:00");
    const second = await createSlot(otherRuleId, nextDate, "19:30", "20:30");
    const responses = await Promise.all([reserve(cookie, otherActivityId, first), reserve(cookie, otherActivityId, second)]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(responses.find(({ status }) => status === 409)?.body.message).toMatch(/se cruza/);
  });

  it("rejects an already started slot and rolls back a creation when its audit fails", async () => {
    const cookie = await sessionCookie(studentId);
    const previousDate = new Date(Date.parse(`${date}T00:00:00Z`) - 3 * 24 * 60 * 60 * 1000)
      .toISOString().slice(0, 10);
    const previousSlot = await createSlot(otherRuleId, previousDate, "08:00", "09:00");
    await reserve(cookie, otherActivityId, previousSlot).expect(409);

    const slot = await createSlot(otherRuleId, nextDate, "21:00", "22:00");
    const key = randomUUID();
    const audit = jest.spyOn(app.get(ReservationRepository), "audit").mockRejectedValueOnce(new Error("Fixture audit failure"));
    try {
      await reserve(cookie, otherActivityId, slot, key).expect(500);
      await request(app.getHttpServer()).get(`/laboratories/${laboratoryId}/reservations/by-operation/${key}`)
        .set("Cookie", cookie).expect(404);
    } finally {
      audit.mockRestore();
    }
    await reserve(cookie, otherActivityId, slot, key).expect(201);
  });

  it("accepts adjacent intervals but enforces the daily limit under concurrency", async () => {
    const cookie = await sessionCookie(studentId);
    const first = await createSlot(otherRuleId, outOfWindowDate, "17:00", "18:00");
    const second = await createSlot(otherRuleId, outOfWindowDate, "18:00", "19:00");
    const third = await createSlot(otherRuleId, outOfWindowDate, "19:00", "20:00");
    const responses = await Promise.all([first, second, third].map((slot) => reserve(cookie, otherActivityId, slot)));
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 201, 409]);
    expect(responses.find(({ status }) => status === 409)?.body.message).toMatch(/límite de reservas/);
  });

  it("blocks a practice whose required training cannot be verified", async () => {
    const cookie = await sessionCookie(studentId);
    const slot = await createSlot(otherRuleId, outOfWindowDate, "20:00", "21:00");
    await sql`update availability_fixture.activity_rules set requires_training = true where id = ${otherRuleId}`.execute(database.db);
    await reserve(cookie, otherActivityId, slot).expect(409).expect(({ body }) => {
      expect(body.message).toMatch(/requiere una capacitación previa/);
      expect(body.code).toBe("training_required");
    });
    expect(await availability.list({ laboratoryId, activityId: otherActivityId, studentId,
      from: at(outOfWindowDate, "00:00"), to: at(outOfWindowDate, "23:00") })).toMatchObject({
      slots: [], booking: { activityReason: "training_required" },
    });
  });

  it("lists only the student's reservations across laboratories and audits the read scope", async () => {
    const endpoint = "/me/reservations";
    const http = request(app.getHttpServer());
    const secondSchema = "own_reservations_fixture";
    await sql`create schema ${sql.id(secondSchema)}`.execute(database.db);
    for (const table of ["activities", "activity_rules", "time_slots", "reservations", "requests", "audit_logs", "notifications", "email_outbox", "waitlist_entries", "waitlist_releases", "practice_decisions"]) {
      await sql`
        create table ${sql.table(`${secondSchema}.${table}`)}
        (like ${sql.table(`availability_fixture.${table}`)} including all)
      `.execute(database.db);
    }
    const { rows: [secondLab] } = await sql<{ id: string }>`
      insert into public.laboratories
        (code, name, location, admin_id, max_capacity, schema_name, status)
      values ('archived-fixture', 'Archived Fixture', 'Fixture', ${userId}, 60, ${secondSchema}, 'inactive')
      returning id
    `.execute(database.db);
    const { rows: [owner, other, empty] } = await sql<{ id: string }>`
      insert into public.users (public_id, full_name, email, google_sub, role_id)
      select gen_random_uuid(), 'Own Reservations Student', fixture.name || '@unal.edu.co', fixture.name, roles.id
      from unnest(array['own-reservations-owner', 'own-reservations-other', 'own-reservations-empty']) as fixture(name)
      cross join public.roles where roles.name = 'Estudiante'
      returning id
    `.execute(database.db);
    await sql`
      insert into public.policy_acceptances (user_id, data_policy_id)
      select account.id, policy.id from public.data_policies policy
      cross join unnest(array[${owner.id}::bigint, ${other.id}::bigint]) as account(id)
      where policy.is_current
    `.execute(database.db);
    const asOf = at(date, "12:00");
    const justBefore = new Date(asOf.getTime() - 1);
    const { rows: [pastSlot] } = await sql<{ id: string }>`
      with activity as (
        insert into own_reservations_fixture.activities (code, name)
        values ('archived-activity', 'Archived Activity') returning id
      ), rule as (
        insert into own_reservations_fixture.activity_rules (activity_id, version, duration, min_participants, max_participants)
        select id, 1, 60, 1, 8 from activity returning id
      )
      insert into own_reservations_fixture.time_slots (activity_rule_id, date, start_time, end_time, slot_limit)
      select id, ${date}, '09:00', '10:00', 8 from rule returning id
    `.execute(database.db);
    await sql`
      insert into own_reservations_fixture.reservations (user_id, time_slot_id, status)
      values (${owner.id}, ${pastSlot.id}, 'completed')
    `.execute(database.db);
    await sql`
      insert into availability_fixture.reservations
        (user_id, time_slot_id, status, registered_attendees, cancellation_deadline, reschedule_deadline, approval_expires_at, reference)
      values
        (${owner.id}, ${openSlotId}, 'in_progress', 2, ${justBefore}, ${asOf}, null, 'OWN-ENDING'),
        (${owner.id}, ${laterSlotId}, 'pending_approval', 3, ${asOf}, null, ${asOf}, 'OWN-PENDING'),
        (${other.id}, ${openSlotId}, 'confirmed', 4, null, null, null, 'OTHER-ONLY')
    `.execute(database.db);

    const ownerCookie = await sessionCookie(owner.id);
    const otherCookie = await sessionCookie(other.id);
    const emptyCookie = await sessionCookie(empty.id);
    await http.get(endpoint).expect(401);
    await http.get(endpoint).set("Cookie", await sessionCookie(owner.id, 30)).expect(401);
    await http.get(endpoint).set("Cookie", await sessionCookie(userId)).expect(403);
    await http.get(endpoint).set("Cookie", emptyCookie).expect(403);
    await sql`
      insert into public.policy_acceptances (user_id, data_policy_id)
      select ${empty.id}, id from public.data_policies where is_current
    `.execute(database.db);

    const clock = jest.spyOn(app.get(ReservationRepository), "clock").mockResolvedValue(asOf).mockResolvedValueOnce(justBefore);
    try {
      const before = await http.get(endpoint).set("Cookie", ownerCookie).expect(200);
      expect(before.body.upcoming).toMatchObject([
        { reference: "OWN-ENDING", cancellationDeadlinePassed: false },
        { reference: "OWN-PENDING", status: "pending_approval" },
      ]);
      const { body } = await http.get(endpoint).set("Cookie", ownerCookie)
        .expect("Cache-Control", "private, no-store").expect(200);
      expect(body.upcoming).toHaveLength(1);
      expect(body.upcoming[0]).toMatchObject({
        reference: "OWN-PENDING", status: "expired", attendees: 3,
        cancellationDeadline: asOf.toISOString(), cancellationDeadlinePassed: false,
        rescheduleDeadline: null, rescheduleDeadlinePassed: null,
      });
      expect(body.past).toHaveLength(2);
      expect(body.past).toMatchObject([
        {
          reference: "OWN-ENDING", status: "in_progress", endsAt: asOf.toISOString(),
          cancellationDeadlinePassed: true, rescheduleDeadlinePassed: false,
        },
        {
          laboratoryId: secondLab.id, laboratoryName: "Archived Fixture", activityName: "Archived Activity",
          status: "completed", attendees: null, reference: null, cancellationDeadline: null, rescheduleDeadline: null,
        },
      ]);
      const otherRead = await http.get(endpoint).set("Cookie", otherCookie).query({ userId: owner.id }).expect(200);
      expect(otherRead.body.upcoming).toEqual([]);
      expect(otherRead.body.past).toHaveLength(1);
      expect(otherRead.body.past[0]).toMatchObject({ reference: "OTHER-ONLY" });
      await http.get(endpoint).set("Cookie", emptyCookie).expect(200, { upcoming: [], past: [] });
    } finally {
      clock.mockRestore();
    }
    const { rows: [pending] } = await sql<{ status: string }>`
      select status from availability_fixture.reservations where reference = 'OWN-PENDING'
    `.execute(database.db);
    expect(pending.status).toBe("pending_approval");
    for (const schema of ["availability_fixture", secondSchema]) {
      const { rows } = await sql`
        select user_id, entity_id, detail, created_at from ${sql.table(`${schema}.audit_logs`)}
        where action = 'reservation.list_read' order by id
      `.execute(database.db);
      expect(rows).toEqual([
        { user_id: owner.id, entity_id: null, detail: { scope: "own_reservations" }, created_at: justBefore },
        ...[owner, other, empty].map((account) => ({
          user_id: account.id, entity_id: null, detail: { scope: "own_reservations" }, created_at: asOf,
        })),
      ]);
    }
  });
  it("records operational decisions atomically and exposes outcomes only to the applicant", async () => {
    const http = request(app.getHttpServer());
    const admin = await sessionCookie(userId);
    const student = await sessionCookie(studentId);
    const root = `/laboratories/${laboratoryId}/reviews`;
    const lateSlot = await createSlot(otherRuleId, outOfWindowDate, "21:30", "22:00");
    const earlySlot = await createSlot(otherRuleId, outOfWindowDate, "21:00", "21:30");
    const middleSlot = await createSlot(otherRuleId, outOfWindowDate, "21:15", "22:00");
    const records: { id: string; reviewId: string }[] = [];
    for (const [index, slot] of [lateSlot, earlySlot, middleSlot].entries()) {
      const { rows: [row] } = await sql<{ id: string; reviewId: string }>`
        with reservation as (
          insert into availability_fixture.reservations
            (user_id, time_slot_id, registered_attendees, status, approval_expires_at, reference)
          values (${studentId}, ${slot}, 3, 'pending_approval', now() + interval '23 hours', ${`HU23-${index}`})
          returning id
        ), review as (
          insert into availability_fixture.requests (reservation_id, type, recipient_id)
          select id, 'admin_approval', ${userId} from reservation returning id, reservation_id
        )
        select reservation_id::text as id, id::text as "reviewId" from review
      `.execute(database.db);
      records.push(row);
    }
    const [rejected, pending, confirmed] = records;
    await sql`insert into availability_fixture.requests (reservation_id, type, recipient_id)
      values (${pending.id}, 'instructor_endorsement', ${userId})`.execute(database.db);
    await http.get(root).expect(401);
    await http.get(root).set("Cookie", student).expect(403);
    await http.get("/laboratories/900000/reviews").set("Cookie", admin).expect(404);
    const { rows: [otherLab] } = await sql<{ id: string }>`
      update public.laboratories set admin_id = ${studentId} where code = 'archived-fixture' returning id::text
    `.execute(database.db);
    await http.get(`/laboratories/${otherLab.id}/reviews`).set("Cookie", admin).expect(404);
    const queue = await http.get(root).set("Cookie", admin).expect(200);
    expect(queue.body.filter((item: { id: string }) => records.some(({ reviewId }) => reviewId === item.id))
      .map((item: { id: string }) => item.id)).toEqual([pending.reviewId, confirmed.reviewId, rejected.reviewId]);

    const decide = (id: string, decision: string, reason?: string) => http.post(`${root}/${id}/decisions`)
      .set("Cookie", admin).set("Origin", webOrigin).send({ decision, ...(reason === undefined ? {} : { reason }) });
    await decide(rejected.reviewId, "reject", "  ").expect(400);
    const email = jest.spyOn(app.get(EnqueueReservationEmailUseCase), "execute")
      .mockRejectedValueOnce(new Error("Fixture outbox failure"));
    try {
      await decide(rejected.reviewId, "reject", "Mantenimiento").expect(500);
    } finally {
      email.mockRestore();
    }
    await http.get(`${root}/${rejected.reviewId}`).set("Cookie", admin).expect(200)
      .expect(({ body }) => expect(body.status).toBe("on_hold"));
    await decide(pending.reviewId, "approve").expect(200, { status: "approved", reservationStatus: "pending_approval" });
    await decide(confirmed.reviewId, "approve").expect(200, { status: "approved", reservationStatus: "confirmed" });
    await Promise.all(
      Array.from({ length: 3 }, () => decide(rejected.reviewId, "reject", "Mantenimiento").expect(200,
        { status: "rejected", reservationStatus: "rejected" })),
    );
    await decide(rejected.reviewId, "approve").expect(409);
    const { rows: emails } = await sql<{ event: string; payload: { reason: string | null; reservation: { url: string } } }>`
      select event, payload from availability_fixture.email_outbox
      where reservation_id in (${pending.id}, ${confirmed.id}, ${rejected.id}) order by id
    `.execute(database.db);
    expect(emails.map(({ event }) => event)).toEqual(["admin_approved", "confirmed", "rejected"]);
    expect(emails[2].payload.reason).toBe("Mantenimiento");
    expect(emails[2].payload.reservation.url).toContain(`/reservations?laboratoryId=${laboratoryId}&reservationId=${rejected.id}`);
    const studentMessages = await http.get("/me/notifications").set("Cookie", student).expect(200);
    expect(studentMessages.body.items.filter((item: { reservationId: string }) => item.reservationId === rejected.id)).toEqual([
      expect.objectContaining({ isGroup: false, read: false }),
    ]);
    const adminMessages = await http.get("/me/notifications").set("Cookie", admin).expect(200);
    expect(adminMessages.body.items.some((item: { reservationId: string }) => item.reservationId === rejected.id)).toBe(false);

    const { rows: [late] } = await sql<{ id: string; reviewId: string }>`
      with reservation as (
        insert into availability_fixture.reservations
          (user_id, time_slot_id, registered_attendees, status, approval_expires_at)
        values (${studentId}, ${lateSlot}, 3, 'pending_approval', now() - interval '1 second')
        returning id
      ), review as (
        insert into availability_fixture.requests (reservation_id, type, recipient_id)
        select id, 'admin_approval', ${userId} from reservation returning id, reservation_id
      )
      select reservation_id::text as id, id::text as "reviewId" from review
    `.execute(database.db);
    const reservations = app.get(ReservationService);
    await Promise.all([decide(late.reviewId, "approve").expect(409), reservations.expirePending(), reservations.expirePending()]);
    const { rows: expiry } = await sql`
      select event from availability_fixture.email_outbox where reservation_id = ${late.id}
    `.execute(database.db);
    expect(expiry).toEqual([{ event: "expired" }]);
  });
  it("cancels an owned reservation exactly once and requires new consent after the deadline", async () => {
    const slot = await createSlot(otherRuleId, nextDate, "17:00", "18:00", 1);
    const startsAt = at(nextDate, "17:00");
    const deadline = new Date(startsAt.getTime() - 24 * 60 * 60_000);
    const { rows: [reservation] } = await sql<{ id: string }>`
      insert into availability_fixture.reservations
        (user_id, time_slot_id, status, registered_attendees, cancellation_deadline, qr_code_hash)
      values (${studentId}, ${slot}, 'confirmed', 60, ${deadline}, repeat('a', 64))
      returning id::text
    `.execute(database.db);
    const cookie = await sessionCookie(studentId);
    const http = request(app.getHttpServer());
    const path = `/laboratories/${laboratoryId}/reservations/${reservation.id}/cancellations`;
    const cancel = (expectedCancellationType: string) => http.post(path).set("Cookie", cookie).set("Origin", webOrigin)
      .send({ expectedCancellationType });
    const preview = () => http.get(`${path}/preview`).set("Cookie", cookie);
    const repository = app.get(ReservationRepository);
    const before = new Date(deadline.getTime() - 1);
    const after = new Date(deadline.getTime() + 1);
    const clock = jest.spyOn(repository, "clock").mockResolvedValue(before);
    const count = () => repository.transaction((transaction) =>
      repository.dailyCount(transaction, "availability_fixture", studentId, nextDate, before));
    const slots = () => availability.list({
      laboratoryId, activityId: otherActivityId, from: startsAt,
      to: at(nextDate, "18:00"), attendees: 2,
    });
    try {
      await http.get(`${path}/preview`).expect(401);
      await http.get(`${path}/preview`).set("Cookie", await sessionCookie(userId)).expect(403);
      const foreign = await createReservation(slot, 2, "cancelled_by_user");
      await http.post(`/laboratories/${laboratoryId}/reservations/${foreign}/cancellations`)
        .set("Cookie", cookie).set("Origin", webOrigin).send({ expectedCancellationType: "late" }).expect(404);
      await http.get(`/laboratories/900000/reservations/${reservation.id}/cancellations/preview`)
        .set("Cookie", cookie).expect(404);
      await http.post(path).set("Cookie", cookie).send({ expectedCancellationType: "on_time" }).expect(403);
      await preview().expect(200, { cancellationDeadline: deadline.toISOString(), cancellationType: "on_time", revision: 0 });
      clock.mockResolvedValue(deadline);
      await preview().expect(200, { cancellationDeadline: deadline.toISOString(), cancellationType: "on_time", revision: 0 });
      clock.mockResolvedValue(startsAt);
      await cancel("late").expect(409);
      clock.mockResolvedValue(after);
      const stale = await cancel("on_time").expect(409);
      expect(stale.body).toMatchObject({ code: "cancellation_type_changed", cancellationType: "late" });
      const reservedCount = await count();
      expect((await slots()).slots).toEqual([]);
      const enqueue = jest.spyOn(app.get(EnqueueReservationEmailUseCase), "execute")
        .mockRejectedValueOnce(new Error("Test transaction rollback"));
      try {
        await cancel("late").expect(500);
      } finally {
        enqueue.mockRestore();
      }
      expect(await count()).toBe(reservedCount);
      expect((await slots()).slots).toEqual([]);
      const receipt = { id: reservation.id, status: "cancelled_by_user", cancellationType: "late", cancelledAt: after.toISOString() };
      await cancel("late").expect(200, receipt);
      clock.mockResolvedValue(startsAt);
      await Promise.all(Array.from({ length: 10 }, () => cancel("on_time").expect(200, receipt)));
      expect(await count()).toBe(reservedCount - 1);
      expect((await slots()).slots).toEqual([expect.objectContaining({ id: slot })]);
      const { rows: [effects] } = await sql`
        select qr_code_hash,
          (select count(*)::int from availability_fixture.audit_logs where entity_id = reservation.id
            and action = 'reservation.cancelled_by_user' and user_id = ${studentId}
            and created_at = ${after} and detail->>'cancellationType' = 'late') as audit,
          (select count(*)::int from availability_fixture.infractions where reservation_id = reservation.id
            and type = 'late_cancellation') as infractions,
          (select count(*)::int from availability_fixture.notifications where reservation_id = reservation.id) as notices,
          (select count(*)::int from availability_fixture.email_outbox where reservation_id = reservation.id
            and payload->'cancellation' = '{"type":"late","includeCalendar":true}'::jsonb) as emails
        from availability_fixture.reservations reservation where id = ${reservation.id}
      `.execute(database.db);
      expect(effects).toEqual({ qr_code_hash: null, audit: 1, infractions: 1, notices: 1, emails: 1 });
    } finally {
      clock.mockRestore();
    }
  });

  it("cancels a pending hold and serializes cancellation with approval and expiration", async () => {
    const startsAt = at(nextDate, "20:30");
    const slot = await createSlot(otherRuleId, nextDate, "20:30", "21:30");
    const cookie = await sessionCookie(studentId);
    const admin = await sessionCookie(userId);
    const http = request(app.getHttpServer());
    const service = app.get(ReservationService);

    for (const scenario of ["cancel", "approve", "expire"]) {
      const expiring = scenario === "expire";
      const expires = expiring ? new Date(Date.now() - 60_000) : startsAt;
      const { rows: [row] } = await sql<{ id: string; reviewId: string }>`
        with reservation as (
          insert into availability_fixture.reservations
            (user_id, time_slot_id, status, registered_attendees, approval_expires_at)
          values (${studentId}, ${slot}, 'pending_approval', 2, ${expires}) returning id
        ), review as (
          insert into availability_fixture.requests (reservation_id, type, recipient_id)
          select id, 'admin_approval', ${userId} from reservation returning id, reservation_id
        )
        select reservation_id::text as id, id::text as "reviewId" from review
      `.execute(database.db);
      const path = `/laboratories/${laboratoryId}/reservations/${row.id}/cancellations`;
      const cancel = () => http.post(path).set("Cookie", cookie).set("Origin", webOrigin)
        .send({ expectedCancellationType: "on_time" });
      if (expiring) {
        await Promise.all([cancel().expect(409), service.expirePending()]);
      } else if (scenario === "approve") {
        const [cancelled, reviewed] = await Promise.all([
          cancel().expect(200),
          http.post(`/laboratories/${laboratoryId}/reviews/${row.reviewId}/decisions`)
            .set("Cookie", admin).set("Origin", webOrigin).send({ decision: "approve" }),
        ]);
        expect([200, 409]).toContain(reviewed.status);
        expect(cancelled.body).toMatchObject({ status: "cancelled_by_user", cancellationType: "on_time" });
      } else {
        await cancel().expect(200).expect(({ body }) => {
          expect(body).toMatchObject({ status: "cancelled_by_user", cancellationType: "on_time" });
        });
      }
      const { rows: [effect] } = await sql<{ reviewStatus: string; includeCalendar: string | null }>`
        select reservation.status, review.status as "reviewStatus",
          (select count(*)::int from availability_fixture.infractions where reservation_id = ${row.id}) as infractions,
          (select payload->'cancellation'->>'includeCalendar' from availability_fixture.email_outbox
            where reservation_id = ${row.id} and event = 'cancelled_by_user') as "includeCalendar"
        from availability_fixture.reservations reservation
        join availability_fixture.requests review on review.reservation_id = reservation.id
        where reservation.id = ${row.id}
      `.execute(database.db);
      expect(effect).toMatchObject({ status: expiring ? "expired" : "cancelled_by_user", infractions: 0 });
      expect(["completed", "approved"]).toContain(effect.reviewStatus);
      expect(effect.includeCalendar).toBe(expiring ? null : String(effect.reviewStatus === "approved"));
    }
  });

  it("moves a reservation once, rechecks rules and starts a distinct review round", async () => {
    const { rows: [fixture] } = await sql<{ activityId: string; ruleId: string; student: string }>`
      with activity as (
        insert into availability_fixture.activities (code, name) values ('hu18-move', 'Rescheduling fixture') returning id
      ), rule as (
        insert into availability_fixture.activity_rules
          (activity_id, version, duration, min_participants, max_participants, reschedule_notice_minutes)
        select id, 1, 60, 1, 4, 180 from activity returning id, activity_id
      ), student as (
        insert into public.users (public_id, full_name, email, google_sub, role_id)
        select gen_random_uuid(), 'Rescheduling Student', 'hu18-student@unal.edu.co', 'hu18-student', id
        from public.roles where name = 'Estudiante' returning id
      ), acceptance as (
        insert into public.policy_acceptances (user_id, data_policy_id)
        select student.id, policy.id from student, public.data_policies policy where policy.is_current
      )
      select activity_id::text as "activityId", rule.id::text as "ruleId", student.id::text as student from rule, student
    `.execute(database.db);
    const from = await createSlot(fixture.ruleId, nextDate, "21:00", "22:00");
    const target = await createSlot(fixture.ruleId, nextDate, "21:30", "22:30", 1);
    const cookie = await sessionCookie(fixture.student);
    const { body: original } = await reserve(cookie, fixture.activityId, from, randomUUID(), 1).expect(201);
    const { rows: [prior] } = await sql<{ id: string }>`
      insert into availability_fixture.requests (reservation_id, recipient_id, type, status)
      values (${original.id}, ${userId}, 'admin_approval', 'approved') returning id
    `.execute(database.db);
    await sql`update availability_fixture.reservations set reschedule_deadline = null,
      qr_code_hash = ${"a".repeat(64)} where id = ${original.id}`.execute(database.db);
    await sql`update availability_fixture.activity_rules set requires_admin_approval = true where id = ${fixture.ruleId}`.execute(database.db);
    const http = request(app.getHttpServer());
    const reservationPath = `/laboratories/${laboratoryId}/reservations/${original.id}`;
    const path = `${reservationPath}/reschedulings`;
    const preview = (slot: string) => http.post(`${path}/preview`).set("Cookie", cookie).set("Origin", webOrigin)
      .send({ timeSlotId: slot });
    const post = (previewToken: string, key: string) => http.post(path).set("Cookie", cookie).set("Origin", webOrigin)
      .set("Idempotency-Key", key).send({ timeSlotId: target, previewToken });
    const deadline = at(nextDate, "09:00");
    const clock = jest.spyOn(app.get(ReservationRepository), "clock").mockResolvedValue(deadline);
    try {
      await http.get(`${path}/availability`).query({ from: date, to: outOfWindowDate }).expect(401);
      await http.get(`${path}/availability`).set("Cookie", await sessionCookie(studentId))
        .query({ from: date, to: outOfWindowDate }).expect(404);
      const { body: available } = await http.get(`${path}/availability`).set("Cookie", cookie)
        .query({ from: date, to: outOfWindowDate }).expect(200);
      expect(available.slots.map(({ id }: { id: string }) => id)).toEqual([target]);
      await preview(from).expect(409);
      const { body: onTime } = await preview(target).expect(200);
      expect(onTime).toMatchObject({ rescheduleType: "on_time", rescheduleDeadline: deadline.toISOString() });
      clock.mockResolvedValue(new Date(deadline.getTime() + 1));
      await post(onTime.previewToken, randomUUID()).expect(409);
      const { body: late } = await preview(target).expect(200);
      const key = randomUUID();
      const outbox = jest.spyOn(app.get(EnqueueReservationEmailUseCase), "execute").mockRejectedValueOnce(new Error("Fixture outbox failure"));
      try { await post(late.previewToken, key).expect(500); } finally { outbox.mockRestore(); }
      await http.get(`${reservationPath}`).set("Cookie", cookie).expect(({ body }) => {
        expect(body).toMatchObject({ status: "confirmed", timeSlotId: from });
      });
      const { body: moved } = await post(late.previewToken, key).expect(200);
      expect(moved).toMatchObject({ id: original.id, reference: original.reference, timeSlotId: target, rescheduleType: "late",
        revision: 1, status: "pending_approval", approvalExpiresAt: at(nextDate, "21:30").toISOString(),
        rescheduleDeadline: at(nextDate, "18:30").toISOString() });
      await Promise.all(Array.from({ length: 10 }, () => post(late.previewToken, key).expect(200, moved)));
      await http.get(`${path}/by-operation/${key}`).set("Cookie", cookie).expect(200, moved);
      await http.post(`${reservationPath}/cancellations`).set("Cookie", cookie).set("Origin", webOrigin)
        .send({ expectedCancellationType: "on_time", expectedRevision: 0 }).expect(409);
      const { rows: [effects] } = await sql`
        select reservation.qr_code_hash,
          (select count(*)::int from availability_fixture.infractions where reservation_id = reservation.id and type = 'late_reschedule') as infractions,
          (select count(*)::int from availability_fixture.notifications where reservation_id = reservation.id and user_id = ${fixture.student}) as notices,
          (select count(*)::int from availability_fixture.reservation_reschedulings where reservation_id = reservation.id) as moves
        from availability_fixture.reservations reservation where id = ${original.id}
      `.execute(database.db);
      expect(effects).toEqual({ qr_code_hash: null, infractions: 1, notices: 1, moves: 1 });
      const admin = await sessionCookie(userId);
      const { rows: [review] } = await sql<{ id: string }>`
        select id from availability_fixture.requests where reservation_id = ${original.id} and reservation_revision = 1
      `.execute(database.db);
      const decide = (id: string) => http.post(`/laboratories/${laboratoryId}/reviews/${id}/decisions`)
        .set("Cookie", admin).set("Origin", webOrigin).send({ decision: "approve" });
      await decide(prior.id).expect(409);
      await decide(review.id).expect(200, { status: "approved", reservationStatus: "confirmed" });
    } finally {
      clock.mockRestore();
    }
  });

  it("moves at most one of two reservations competing for the last use of a destination", async () => {
    const { rows: [rule] } = await sql<{ id: string }>`
      with activity as (
        insert into availability_fixture.activities (code, name) values ('hu18-race', 'Rescheduling race') returning id
      )
      insert into availability_fixture.activity_rules
        (activity_id, version, duration, min_participants, max_participants)
      select id, 1, 60, 1, 4 from activity returning id
    `.execute(database.db);
    const { rows: students } = await sql<{ id: string }>`
      insert into public.users (public_id, full_name, email, google_sub, role_id)
      select gen_random_uuid(), 'Race Student', 'hu18-race-' || n || '@unal.edu.co', 'hu18-race-' || n, role.id
      from generate_series(1, 2) n cross join public.roles role where role.name = 'Estudiante' returning id
    `.execute(database.db);
    await sql`insert into public.policy_acceptances (user_id, data_policy_id)
      select student.id, policy.id from unnest(array[${students[0].id}::bigint, ${students[1].id}::bigint]) as student(id)
      cross join public.data_policies policy where policy.is_current`.execute(database.db);
    const original = await createSlot(rule.id, date, "19:00", "20:00");
    const target = await createSlot(rule.id, nextDate, "19:00", "20:00", 1);
    const http = request(app.getHttpServer());
    const clock = jest.spyOn(app.get(ReservationRepository), "clock").mockResolvedValue(at(date, "06:00"));
    try {
      const moves = await Promise.all(students.map(async ({ id }) => {
        const { rows: [reservation] } = await sql<{ id: string }>`
          insert into availability_fixture.reservations (user_id, time_slot_id, registered_attendees, status)
          values (${id}, ${original}, 2, 'confirmed') returning id
        `.execute(database.db);
        const cookie = await sessionCookie(id);
        const path = `/laboratories/${laboratoryId}/reservations/${reservation.id}/reschedulings`;
        const { body } = await http.post(`${path}/preview`).set("Cookie", cookie).set("Origin", webOrigin)
          .send({ timeSlotId: target }).expect(200);
        return { path, cookie, token: body.previewToken };
      }));
      const results = await Promise.all(moves.map(({ path, cookie, token }) =>
        http.post(path).set("Cookie", cookie).set("Origin", webOrigin).set("Idempotency-Key", randomUUID())
          .send({ timeSlotId: target, previewToken: token })));
      expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
      const { rows } = await sql<{ slot: string }>`
        select time_slot_id::text as slot from availability_fixture.reservations
        where time_slot_id in (${original}, ${target}) order by time_slot_id
      `.execute(database.db);
      expect(rows).toEqual([{ slot: original }, { slot: target }]);
    } finally {
      clock.mockRestore();
    }
  });

  it("snapshots the activity cancellation notice when creating a reservation", async () => {
    const { rows: [fixture] } = await sql<{ activityId: string; ruleId: string; date: string }>`
      with activity as (
        insert into availability_fixture.activities (code, name) values ('hu17-notice', 'Cancellation notice') returning id
      ), rule as (
        insert into availability_fixture.activity_rules
          (activity_id, version, duration, min_participants, max_participants, cancellation_notice_minutes)
        select id, 1, 60, 1, 4, 360 from activity returning id, activity_id
      )
      select activity_id::text as "activityId", id::text as "ruleId",
        to_char((now() at time zone 'America/Bogota')::date + 1, 'YYYY-MM-DD') as date from rule
    `.execute(database.db);
    const slot = await createSlot(fixture.ruleId, fixture.date, "22:00", "23:00");
    const cookie = await sessionCookie(studentId);
    const expected = at(fixture.date, "16:00").toISOString();
    const { body } = await reserve(cookie, fixture.activityId, slot, randomUUID(), 1).expect(201);
    expect(body.cancellationDeadline).toBe(expected);
    await sql`
      insert into availability_fixture.activity_rules
        (activity_id, version, duration, min_participants, max_participants, cancellation_notice_minutes)
      values (${fixture.activityId}, 2, 60, 1, 4, 120)
    `.execute(database.db);
    await request(app.getHttpServer())
      .get(`/laboratories/${laboratoryId}/reservations/${body.id}/cancellations/preview`)
      .set("Cookie", cookie).expect(200, { cancellationDeadline: expected, cancellationType: "on_time", revision: 0 });
  });

  async function addBookingAccount(label: string, role: "Estudiante" | "Docente/Monitor" | "Administrador del laboratorio") {
    await sql`insert into public.roles (name) values (${role}) on conflict (name) do nothing`.execute(database.db);
    const { rows: [owner] } = await sql<{ id: string }>`
      with account as (
        insert into public.users (public_id, full_name, email, google_sub, role_id)
        select gen_random_uuid(), ${label}, ${label}::text || '@unal.edu.co', ${label}, id from public.roles where name = ${role}
        returning id
      ), acceptance as (
        insert into public.policy_acceptances (user_id, data_policy_id)
        select account.id, policy.id from account, public.data_policies policy where policy.is_current
      )
      select id::text from account
    `.execute(database.db);
    return { id: owner.id, cookie: await sessionCookie(owner.id) };
  }

  async function groupActivity(code: string, pending: boolean, endorsement: boolean) {
    const { rows: [activity] } = await sql<{ id: string; rule: string }>`
      with activity as (
        insert into availability_fixture.activities (code, name) values (${code}, ${code}) returning id
      ), rule as (
        insert into availability_fixture.activity_rules (activity_id, version, duration, min_participants, max_participants,
          requires_admin_approval, requires_instructor_endorsement)
        select id, 1, 60, 2, 6, ${pending}, ${endorsement} from activity returning id, activity_id
      )
      select activity_id::text as id, id::text as rule from rule
    `.execute(database.db);
    return activity;
  }

  it("books groups only for instructors and releases a cancelled practice with its late infraction", async () => {
    const teacher = await addBookingAccount("hu20-teacher", "Docente/Monitor");
    const otherTeacher = await addBookingAccount("hu20-other", "Docente/Monitor");
    const activity = await groupActivity("hu20", false, true);
    const first = await createSlot(activity.rule, outOfWindowDate, "07:00", "08:00", 1);
    const second = await createSlot(activity.rule, outOfWindowDate, "08:00", "09:00");
    const third = await createSlot(activity.rule, outOfWindowDate, "09:00", "10:00");
    const overlap = await createSlot(activity.rule, outOfWindowDate, "07:30", "08:30");
    const http = request(app.getHttpServer());
    const path = `/laboratories/${laboratoryId}/reservations`;
    const book = (cookie: string, timeSlotId: string, courseGroup: string, key = randomUUID(), attendees = 3) =>
      http.post(path).set("Origin", webOrigin).set("Cookie", cookie).set("Idempotency-Key", key)
        .send({ activityId: activity.id, timeSlotId, attendees, courseGroup });
    const clock = jest.spyOn(app.get(ReservationRepository), "clock").mockResolvedValue(at(outOfWindowDate, "06:00"));
    try {
      await book(await sessionCookie(studentId), first, "Grupo 1").expect(403);
      await book(teacher.cookie, first, " ").expect(400);
      await book(teacher.cookie, first, "Grupo 1", undefined, 1).expect(400);
      const key = randomUUID();
      const { body: practice } = await book(teacher.cookie, first, "  Grupo 1  ", key).expect(201);
      expect(practice).toMatchObject({ courseGroup: "Grupo 1", status: "confirmed", reviews: [], attendees: 3 });
      await book(teacher.cookie, first, "Grupo 1", key).expect(200, practice);
      await book(teacher.cookie, first, "Grupo distinto", key).expect(409);
      await book(otherTeacher.cookie, first, "Grupo 2").expect(409).expect(({ body }) => {
        expect(body.code).toBe("group_capacity_unavailable");
      });
      await book(teacher.cookie, overlap, "Grupo 1").expect(409).expect(({ body }) => expect(body.message).toMatch(/se cruza/));
      await book(teacher.cookie, second, "Grupo 2").expect(201);
      await book(teacher.cookie, third, "Grupo 3").expect(201);
      await http.get("/me/group-reservations").set("Cookie", otherTeacher.cookie).expect(200, { upcoming: [], past: [] });
      await http.get("/me/reservations").set("Cookie", teacher.cookie).expect(403);
      const cancel = `${path}/${practice.id}/cancellations`;
      await http.get(`${cancel}/preview`).set("Cookie", otherTeacher.cookie).expect(404);
      const { body: preview } = await http.get(`${cancel}/preview`).set("Cookie", teacher.cookie).expect(200);
      expect(preview.cancellationType).toBe("late");
      await http.post(cancel).set("Origin", webOrigin).set("Cookie", teacher.cookie)
        .send({ expectedCancellationType: "late", expectedRevision: preview.revision }).expect(200);
      await book(otherTeacher.cookie, first, "Grupo 4").expect(201);
      const { body: own } = await http.get("/me/group-reservations").set("Cookie", teacher.cookie).expect(200);
      expect(own.upcoming).toHaveLength(3);
      expect(own.upcoming[0]).toMatchObject({ id: practice.id, courseGroup: "Grupo 1", status: "cancelled_by_user", canCancel: false });
      const { rows: [event] } = await sql<{ infractions: number; url: string }>`
        select (select count(*)::int from availability_fixture.infractions where reservation_id = ${practice.id}) as infractions,
          payload->'reservation'->>'url' as url from availability_fixture.email_outbox where reservation_id = ${practice.id}
      `.execute(database.db);
      expect(event.infractions).toBe(1);
      expect(event.url).toContain("/practices?");
    } finally {
      clock.mockRestore();
    }
  });

  it("manages a pending booking from the assigned agenda without extending its hold", async () => {
    const owner = await addBookingAccount("hu19-owner", "Estudiante");
    const outsider = await addBookingAccount("hu19-outsider", "Administrador del laboratorio");
    await sql`insert into public.policy_acceptances (user_id, data_policy_id)
      select ${userId}, id from public.data_policies where is_current on conflict do nothing`.execute(database.db);
    const admin = await sessionCookie(userId);
    const activity = await groupActivity("hu19", true, false);
    const from = await createSlot(activity.rule, outOfWindowDate, "18:00", "19:00");
    const destination = await createSlot(activity.rule, outOfWindowDate, "19:00", "20:00");
    const finalSlot = await createSlot(activity.rule, outOfWindowDate, "20:00", "21:00", 1);
    const http = request(app.getHttpServer());
    const clock = jest.spyOn(app.get(ReservationRepository), "clock").mockResolvedValue(at(outOfWindowDate, "17:00"));
    try {
      const { body: entry } = await reserve(owner.cookie, activity.id, from, randomUUID(), 3).expect(201);
      const agenda = `/laboratories/${laboratoryId}/agenda`;
      await http.get(agenda).query({ date: outOfWindowDate }).set("Cookie", owner.cookie).expect(403);
      await http.get(agenda).query({ date: outOfWindowDate }).set("Cookie", outsider.cookie).expect(404);
      await http.get(agenda).query({ date: outOfWindowDate }).set("Cookie", admin).expect(200).expect(({ body }) => {
        expect(body).toContainEqual(expect.objectContaining({ id: entry.id, responsibleName: "hu19-owner", canCancel: true, canReschedule: true }));
      });
      const path = `/laboratories/${laboratoryId}/reservations/${entry.id}`;
      const post = (resource: string, body: object, cookie = admin, key?: string) => {
        const submission = http.post(`${path}/${resource}`).set("Cookie", cookie).set("Origin", webOrigin);
        if (key) submission.set("Idempotency-Key", key);
        return submission.send(body);
      };
      await post("reschedulings/preview", { timeSlotId: destination }).expect(400);
      await post("reschedulings/preview", { timeSlotId: destination, cause: "laboratory" }, outsider.cookie).expect(404);
      const { body: preview } = await post("reschedulings/preview", { timeSlotId: destination, cause: "laboratory" }).expect(200);
      expect(preview.rescheduleType).toBe("on_time");
      const move = { timeSlotId: destination, previewToken: preview.previewToken, cause: "laboratory" };
      const moveKey = randomUUID();
      const { body: moved } = await post("reschedulings", move, admin, moveKey).expect(200);
      expect(moved).toMatchObject({ id: entry.id, reference: entry.reference, status: "pending_approval", revision: 1,
        approvalExpiresAt: entry.approvalExpiresAt, cause: "laboratory" });
      await post("reschedulings", move, admin, moveKey).expect(200, moved);
      clock.mockResolvedValue(at(outOfWindowDate, "17:15"));
      const nextMove = { timeSlotId: finalSlot, cause: "requester" };
      const { body: late } = await post("reschedulings/preview", nextMove).expect(200);
      expect(late.rescheduleType).toBe("late");
      await post("reschedulings", { ...nextMove, previewToken: late.previewToken }, admin, randomUUID()).expect(200);
      const cancellation = { expectedRevision: 2, reason: " Mantenimiento del equipo " };
      await post("administrative-cancellations", { ...cancellation, expectedRevision: 1 }).expect(409);
      await post("administrative-cancellations", { ...cancellation, reason: " " }).expect(400);
      await post("administrative-cancellations", cancellation, owner.cookie).expect(403);
      const outbox = jest.spyOn(app.get(EnqueueReservationEmailUseCase), "execute").mockRejectedValueOnce(new Error("Fixture outbox failure"));
      try { await post("administrative-cancellations", cancellation).expect(500); } finally { outbox.mockRestore(); }
      await http.get(path).set("Cookie", owner.cookie).expect(200).expect(({ body }) => expect(body.status).toBe("pending_approval"));
      const { body: cancelled } = await post("administrative-cancellations", cancellation).expect(200);
      expect(cancelled).toMatchObject({ status: "cancelled_by_lab", reason: "Mantenimiento del equipo" });
      await Promise.all(Array.from({ length: 10 }, () => post("administrative-cancellations", cancellation).expect(200, cancelled)));
      await http.get(path).set("Cookie", owner.cookie).expect(200).expect(({ body }) => {
        expect(body).toMatchObject({ status: "cancelled_by_lab", outcomeReason: cancelled.reason });
        expect(body).not.toHaveProperty("ownerId");
      });
      const { rows: [record] } = await sql`
        select
          (select count(*)::int from availability_fixture.requests where reservation_id = ${entry.id} and status = 'completed') as reviews,
          (select count(*)::int from availability_fixture.notifications where reservation_id = ${entry.id} and user_id = ${owner.id}) as notices,
          (select count(*)::int from availability_fixture.infractions where reservation_id = ${entry.id} and user_id = ${owner.id}) as infractions,
          (select count(*)::int from availability_fixture.audit_logs where entity_id = ${entry.id}
            and action = 'reservation.cancelled_by_lab' and user_id = ${userId}) as cancellations,
          (select count(*)::int from availability_fixture.email_outbox where reservation_id = ${entry.id}
            and event = 'cancelled_by_lab' and payload->>'reason' = ${cancelled.reason}) as emails
      `.execute(database.db);
      expect(record).toEqual({ reviews: 3, notices: 3, infractions: 1, cancellations: 1, emails: 1 });
      const { rows: messages } = await sql<{ payload: ReservationEmailPayload }>`
        select payload from availability_fixture.email_outbox where reservation_id = ${entry.id}
          and event in ('rescheduled', 'cancelled_by_lab')
          order by id
      `.execute(database.db);
      const [firstMove, secondMove, cancellationEmail] = messages.map(({ payload }) =>
        renderReservationEmail(payload, { organizerEmail: "laboratorio@example.test", now: at(outOfWindowDate, "17:15") }));
      expect(firstMove.text).toContain("Motivo: Necesidad del laboratorio");
      expect(firstMove.text).toContain("7:00");
      expect(secondMove.text).toContain("reprogramación fue tardía");
      expect(cancellationEmail.text).toContain("Motivo: Mantenimiento del equipo");
      expect(cancellationEmail.calendar).toBeUndefined();
      await reserve(owner.cookie, activity.id, finalSlot, randomUUID(), 3).expect(201);
    } finally {
      clock.mockRestore();
    }
  });

  it("configures training, reviews it, and cancels its dependent practice", async () => {
    const http = request(app.getHttpServer());
    const admin = await sessionCookie(userId);
    await sql`insert into public.policy_acceptances (user_id, data_policy_id)
      select ${userId}, id from public.data_policies where is_current on conflict do nothing`.execute(database.db);
    const owner = await addBookingAccount("training-owner", "Estudiante");
    const other = await addBookingAccount("training-other", "Estudiante");
    const outsider = await addBookingAccount("training-outside-admin", "Administrador del laboratorio");
    const practice = await groupActivity("Training practice fixture", false, false);
    await sql`update availability_fixture.activity_rules set requires_training = true where id = ${practice.rule}`.execute(database.db);
    const practiceSlot = await createSlot(practice.rule, nextDate, "04:00", "05:00");
    const root = `/laboratories/${laboratoryId}`;
    const settings = {
      name: "Training activity fixture", description: "Training activity", durationMinutes: 60,
      type: "training", trainingForActivityId: practice.id, maxAttendees: 1, minAttendees: 2,
      guided: false, requiresTraining: true, requiresAdminApproval: false, requiresInstructorEndorsement: false, active: true,
    };
    const create = (cookie: string, changes = {}) => http.post(`${root}/activities`)
      .set("Cookie", cookie).set("Origin", webOrigin).send({ ...settings, ...changes });
    await create(owner.cookie).expect(403);
    await create(outsider.cookie).expect(404);
    await create(admin, { maxAttendees: 0 }).expect(400);
    await create(admin, { trainingForActivityId: null }).expect(400);
    const catalog = (trainingFor: string) => http.get("/catalog/activities").query({ laboratoryId, trainingFor }).set("Cookie", owner.cookie);
    const subscribe = () => http.post(`${root}/activities/${practice.id}/training-subscription`)
      .set("Cookie", owner.cookie).set("Origin", webOrigin);
    await catalog(practice.id).expect(200, []);
    await subscribe().expect(201, { status: "subscribed" });
    await subscribe().expect(201, { status: "subscribed" });
    const { body: { activity: training } } = await create(admin).expect(201);
    await catalog(practice.id).expect(200).expect(({ body }) => {
      expect(body).toEqual([expect.objectContaining({ id: training.id, isTraining: true, requiresAdminApproval: true })]);
    });
    await catalog(training.id).expect(200, []);
    await http.get("/catalog/activities").set("Cookie", owner.cookie).expect(200).expect(({ body }) => {
      expect(body).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: training.id })]));
    });
    await http.get(`${root}/activities/${practice.id}`).set("Cookie", owner.cookie).expect(200).expect(({ body }) => {
      expect(body).toMatchObject({ cancellationNoticeMinutes: expect.any(Number), rescheduleNoticeMinutes: expect.any(Number) });
    });
    await subscribe().expect(201, { status: "published" });
    const { rows: notices } = await sql`
      select id from availability_fixture.notifications where user_id = ${owner.id}
        and message like 'Ya puede consultar %'
    `.execute(database.db);
    expect(notices).toHaveLength(1);
    expect(training).toMatchObject({
      type: "training", trainingForActivityId: practice.id, minAttendees: 1,
      requiresAdminApproval: true, requiresTraining: false,
    });
    await create(admin, { name: "Duplicate training" }).expect(409);
    await create(admin, { trainingForActivityId: training.id }).expect(400);
    const edit = (changes: object) => http.patch(`${root}/activities/${training.id}`)
      .set("Cookie", admin).set("Origin", webOrigin).send({ ...settings, revision: training.revision, ...changes });
    await edit({ trainingForActivityId: null }).expect(409);
    const ruleId = training.ruleVersion.slice(3);
    await createSlot(ruleId, nextDate, "00:00", "01:00");
    const invalidSlot = await createSlot(ruleId, nextDate, "03:00", "04:00");
    await http.post(`${root}/reservations`).set("Cookie", other.cookie).set("Origin", webOrigin)
      .set("Idempotency-Key", randomUUID()).send({ activityId: training.id, timeSlotId: invalidSlot, attendees: 1 })
      .expect(201).expect(({ body }) => expect(body.status).toBe("pending_approval"));
    const { body: choices } = await http.get(`${root}/reservations/eligible-training`)
      .query({ activityId: practice.id, timeSlotId: practiceSlot }).set("Cookie", owner.cookie).expect(200);
    expect(choices.slots).toHaveLength(1);
    const payload = { activityId: practice.id, timeSlotId: practiceSlot, attendees: 2, trainingSlotId: choices.slots[0].id };
    const book = (cookie: string, key = randomUUID(), trainingSlotId = payload.trainingSlotId) =>
      http.post(`${root}/reservations`).set("Cookie", cookie).set("Origin", webOrigin)
        .set("Idempotency-Key", key).send({ ...payload, trainingSlotId });
    await book(owner.cookie, randomUUID(), invalidSlot).expect(409);
    await sql`update public.laboratories set daily_reservation_limit = 1 where id = ${laboratoryId}`.execute(database.db);
    try {
      await book(owner.cookie).expect(409).expect(({ body }) => expect(body.code).toBe("daily_reservation_limit"));
    } finally {
      await sql`update public.laboratories set daily_reservation_limit = 2 where id = ${laboratoryId}`.execute(database.db);
    }
    const key = randomUUID();
    const { body: receipt } = await book(owner.cookie, key).expect(201);
    expect(receipt).toMatchObject({ status: "pending_approval", trainingPending: true });
    await book(owner.cookie, key).expect(200).expect(({ body }) => expect(body.id).toBe(receipt.id));
    await book(other.cookie).expect(409);

    const { rows: [linked] } = await sql<{ id: string; requestId: string }>`
      select training.id::text, request.id::text as "requestId"
      from availability_fixture.reservations practice
      join availability_fixture.reservations training on training.id = practice.training_reservation_id
      join availability_fixture.requests request on request.reservation_id = training.id
      where practice.id = ${receipt.id} and training.type = 'training' and training.registered_attendees = 1
        and request.type = 'admin_approval'
    `.execute(database.db);
    await edit({ maxAttendees: 2 }).expect(200);
    await http.get("/me/reservations").set("Cookie", owner.cookie).expect(200).expect(({ body }) => {
      expect(body.upcoming).toEqual(expect.arrayContaining([expect.objectContaining({
        id: linked.id, status: "pending_approval", attendees: 1,
      })]));
    });
    await http.post(`${root}/reviews/${linked.requestId}/decisions`).set("Cookie", admin).set("Origin", webOrigin)
      .send({ decision: "approve" }).expect(200);
    await http.get(`${root}/reservations/${receipt.id}`).set("Cookie", owner.cookie).expect(200)
      .expect(({ body }) => expect(body.status).toBe("confirmed"));
    await http.get(`${root}/reservations/${linked.id}/cancellations/preview`).set("Cookie", owner.cookie).expect(200)
      .expect(({ body }) => expect(body.training).toBe(true));
    await http.post(`${root}/reservations/${linked.id}/cancellations`).set("Cookie", owner.cookie).set("Origin", webOrigin)
      .send({ expectedCancellationType: "on_time" }).expect(200);
    await http.get(`${root}/reservations/${receipt.id}`).set("Cookie", owner.cookie).expect(200)
      .expect(({ body }) => expect(body.status).toBe("cancelled_by_lab"));
  });

  it("defaults new laboratories to two and audits effective edits by the assigned administrator", async () => {
    const http = request(app.getHttpServer());
    const admin = await sessionCookie(userId);
    const outsider = await addBookingAccount("hu24-other-admin", "Administrador del laboratorio");
    const path = `/laboratories/${laboratoryId}/daily-reservation-limit`;
    const edit = (cookie: string, dailyReservationLimit: number) => http.patch(path).set("Cookie", cookie)
      .set("Origin", webOrigin).send({ dailyReservationLimit });
    const { rows: [archived] } = await sql<{ daily_reservation_limit: number }>`
      select daily_reservation_limit from public.laboratories where code = 'archived-fixture'
    `.execute(database.db);
    expect(archived.daily_reservation_limit).toBe(2);
    await http.get(path).set("Cookie", admin).expect(200, { dailyReservationLimit: 2 });
    await http.get(path).expect(401);
    await http.get(path).set("Cookie", outsider.cookie).expect(404);
    await edit(await sessionCookie(studentId), 4).expect(403);
    await edit(outsider.cookie, 4).expect(404);
    for (const invalid of [0, 1.5, 32768]) await edit(admin, invalid).expect(400);
    await edit(admin, 3).expect(200, { dailyReservationLimit: 3 });
    await edit(admin, 3).expect(200, { dailyReservationLimit: 3 });
    const { rows } = await sql`
      select user_id, detail from availability_fixture.audit_logs where action = 'laboratory.daily_reservation_limit_updated'
    `.execute(database.db);
    expect(rows).toEqual([{ user_id: userId, detail: { previous: 2, current: 3 } }]);
    await edit(admin, 2).expect(200);
  });

  it("admits both queues, prioritizes lack of capacity, and protects queue order, ownership and retries", async () => {
    const first = await addBookingAccount("hu27-first", "Estudiante");
    const second = await addBookingAccount("hu27-second", "Estudiante");
    const teacher = await addBookingAccount("hu27-instructor", "Docente/Monitor");
    const activity = await groupActivity("hu27-queues", false, false);
    const full = await createSlot(activity.rule, nextDate, "01:00", "02:00", 1);
    const open = await createSlot(activity.rule, nextDate, "02:00", "03:00");
    const closed = await createSlot(activity.rule, nextDate, "03:00", "04:00");
    const blockingReservation = await createReservation(full, 2, "confirmed");
    await sql`update availability_fixture.time_slots set is_active = false where id = ${closed}`.execute(database.db);
    const http = request(app.getHttpServer());
    const path = `/laboratories/${laboratoryId}/waitlist-entries`;
    const payload = { activityId: activity.id, timeSlotId: full, attendees: 1, type: "availability", acceptsOtherSlot: true };
    const join = (cookie: string, body: object, key = randomUUID()) => http.post(path).set("Cookie", cookie)
      .set("Origin", webOrigin).set("Idempotency-Key", key).send(body);
    const mine = (cookie: string) => http.get("/me/waitlist-entries").set("Cookie", cookie);
    const options = { activityId: activity.id, from: nextDate, to: outOfWindowDate, attendees: "1", includeWaitlist: "true" };
    await http.get(`/laboratories/${laboratoryId}/availability`).query(options).set("Cookie", first.cookie).expect(200)
      .expect(({ body }) => expect(body.slots.map(({ id, waitlistType }: { id: string; waitlistType: string }) => [id, waitlistType]))
        .toEqual([[full, "availability"], [open, "incomplete_minimum"]]));
    await mine(teacher.cookie).expect(403);
    await join(teacher.cookie, payload).expect(403);
    await join(first.cookie, { ...payload, type: "incomplete_minimum" }).expect(409);
    await join(first.cookie, { ...payload, timeSlotId: open, attendees: 2 }).expect(409);
    await join(first.cookie, { ...payload, timeSlotId: closed }).expect(409);
    const key = randomUUID();
    const replays = await Promise.all(Array.from({ length: 11 }, () => join(first.cookie, payload, key)));
    expect(replays.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(replays.filter(({ status }) => status === 200)).toHaveLength(10);
    const firstEntry = replays[0].body;
    expect(replays.every(({ body }) => body.id === firstEntry.id && body.position === 1)).toBe(true);
    await join(first.cookie, { ...payload, acceptsOtherSlot: false }, key).expect(409);
    await join(first.cookie, payload).expect(409);
    const { body: secondEntry } = await join(second.cookie, { ...payload, acceptsOtherSlot: false }).expect(201);
    expect(secondEntry.position).toBe(2);
    const { body: byMinimum } = await join(first.cookie, { ...payload, timeSlotId: open, type: "incomplete_minimum" }).expect(201);
    expect(byMinimum.position).toBe(1);
    await mine(second.cookie).expect(200, [secondEntry]);
    const withdraw = (cookie: string) => http.post(`${path}/${firstEntry.id}/withdrawals`).set("Cookie", cookie).set("Origin", webOrigin);
    await withdraw(second.cookie).expect(404);
    await Promise.all(Array.from({ length: 10 }, () => withdraw(first.cookie).expect(200)));
    await mine(second.cookie).expect(200, [{ ...secondEntry, position: 1 }]);
    const { rows: [record] } = await sql`
      select
        (select count(*)::integer from availability_fixture.audit_logs where entity_id = ${firstEntry.id} and action = 'waitlist.joined') as joins,
        (select count(*)::integer from availability_fixture.audit_logs where entity_id = ${firstEntry.id} and action = 'waitlist.withdrawn') as withdrawals,
        (select count(*)::integer from availability_fixture.reservations where time_slot_id = ${full}) as reservations
    `.execute(database.db);
    expect(record).toEqual({ joins: 1, withdrawals: 1, reservations: 1 });
    await sql`update availability_fixture.reservations set status = 'cancelled_by_user' where id = ${blockingReservation}`.execute(database.db);
    await expect(reserve(second.cookie, activity.id, full).expect(409)).resolves.toMatchObject({ body: { code: "active_waitlist_entry" } });
  });

  it("explains capacity, daily usage and follow-up using only the authenticated student's booking context", async () => {
    const owner = await addBookingAccount("hu14-owner", "Estudiante");
    const other = await addBookingAccount("hu14-other", "Estudiante");
    const teacher = await addBookingAccount("hu14-teacher", "Docente/Monitor");
    const activity = await groupActivity("hu14-reasons", false, false);
    const first = await createSlot(activity.rule, nextDate, "02:00", "03:00", 1);
    const second = await createSlot(activity.rule, nextDate, "03:00", "04:00", 1);
    const full = await createSlot(activity.rule, nextDate, "04:00", "05:00", 1);
    const open = await createSlot(activity.rule, nextDate, "05:00", "06:00");
    await createSlot(activity.rule, outOfWindowDate, "05:00", "06:00");
    await createReservation(full, 2, "confirmed");
    await reserve(owner.cookie, activity.id, first).expect(201);
    const http = request(app.getHttpServer());
    const root = `/laboratories/${laboratoryId}`;
    const joins = await http.post(`${root}/waitlist-entries`).set("Cookie", owner.cookie)
      .set("Origin", webOrigin).set("Idempotency-Key", randomUUID())
      .send({ activityId: activity.id, timeSlotId: second, attendees: 1, type: "incomplete_minimum", acceptsOtherSlot: true }).expect(201);
    await sql`insert into availability_fixture.follow_up_notes (user_id, remaining_requests) values (${owner.id}, 3)`
      .execute(database.db);

    const options = (cookie: string) => http.get(`${root}/availability`).set("Cookie", cookie).query({
      activityId: activity.id, from: nextDate, to: outOfWindowDate, attendees: 2,
      includeBookingReasons: "true", includeWaitlist: "true",
    });
    await options(teacher.cookie).expect(403);
    await options(owner.cookie).expect(200).expect(({ body }) => {
      expect(body.booking).toEqual({ activityReason: null, dailyLimit: 2, requiresFollowUpReview: true });
      expect(body.nextAvailableDate).toBe(outOfWindowDate);
      expect(body.slots).toHaveLength(4);
      for (const slot of body.slots) expect(slot).toMatchObject({ unavailableReason: "daily_reservation_limit", waitlistType: null });
    });
    await options(other.cookie).expect(200).expect(({ body }) => {
      expect(body.booking).toEqual({ activityReason: null, dailyLimit: 2, requiresFollowUpReview: false });
      expect(body.slots.find((slot: { id: string }) => slot.id === full)).toMatchObject({ waitlistType: "availability" });
      expect(body.slots.find((slot: { id: string }) => slot.id === open)).not.toHaveProperty("unavailableReason");
    });
    await reserve(owner.cookie, activity.id, open).expect(409)
      .expect(({ body }) => expect(body.code).toBe("daily_reservation_limit"));
    await http.post(`${root}/waitlist-entries/${joins.body.id}/withdrawals`).set("Cookie", owner.cookie)
      .set("Origin", webOrigin).expect(200);
    await http.post(`${root}/reservations/evaluations`).set("Cookie", owner.cookie).set("Origin", webOrigin)
      .send({ activityId: activity.id, timeSlotId: open, attendees: 2 }).expect(200).expect(({ body }) => {
        expect(body).toMatchObject({ reviews: ["admin_approval"], requiresFollowUpReview: true });
        expect(body).not.toHaveProperty("followUpNoteId");
      });
    await reserve(owner.cookie, activity.id, open).expect(201)
      .expect(({ body }) => expect(body.status).toBe("pending_approval"));
    const { rows: reads } = await sql`
      select action, entity_id, detail from availability_fixture.audit_logs
      where user_id = ${owner.id} and action in ('availability.booking_context_read', 'follow_up.booking_context_read')
      order by id
    `.execute(database.db);
    expect(reads).toEqual([
      { action: "availability.booking_context_read", entity_id: activity.id, detail: { scope: "own" } },
      { action: "follow_up.booking_context_read", entity_id: null, detail: { scope: "own" } },
    ]);
  });

  it("counts training and legacy links once, protects mixed concurrent submissions, and expires at the selected start", async () => {
    const owner = await addBookingAccount("hu24-mixed", "Estudiante");
    const activity = await groupActivity("hu24-mixed", false, false);
    const trainingSlot = await createSlot(activity.rule, nextDate, "04:00", "05:00");
    const bookedSlot = await createSlot(activity.rule, nextDate, "05:00", "06:00");
    const waitingSlot = await createSlot(activity.rule, nextDate, "06:00", "07:00");
    const laterSlot = await createSlot(activity.rule, nextDate, "07:00", "08:00");
    const { rows: [training] } = await sql<{ id: string }>`
      insert into availability_fixture.reservations (user_id, time_slot_id, status, type, registered_attendees)
      values (${owner.id}, ${trainingSlot}, 'confirmed', 'training', 1) returning id
    `.execute(database.db);
    await sql`
      insert into availability_fixture.waitlist_entries (student_id, reservation_id, type, status)
      values (${owner.id}, ${training.id}, 'availability', 'accepted')
    `.execute(database.db);
    const repository = app.get(ReservationRepository);
    const clock = jest.spyOn(repository, "clock").mockResolvedValue(at(nextDate, "03:00"));
    const count = () => repository.transaction(async (transaction) => repository.dailyCount(
      transaction, "availability_fixture", owner.id, nextDate, await repository.clock(transaction),
    ));
    const http = request(app.getHttpServer());
    const path = `/laboratories/${laboratoryId}/waitlist-entries`;
    const join = (slot: string, key = randomUUID()) => http.post(path).set("Cookie", owner.cookie).set("Origin", webOrigin)
      .set("Idempotency-Key", key).send({ activityId: activity.id, timeSlotId: slot, attendees: 1, type: "incomplete_minimum", acceptsOtherSlot: true });
    try {
      await expect(count()).resolves.toBe(1);
      await sql`alter table availability_fixture.audit_logs add constraint fixture_fail_waitlist_audit check (action <> 'waitlist.joined') not valid`.execute(database.db);
      const failedKey = randomUUID();
      try { await join(waitingSlot, failedKey).expect(500); } finally {
        await sql`alter table availability_fixture.audit_logs drop constraint fixture_fail_waitlist_audit`.execute(database.db);
      }
      await expect(count()).resolves.toBe(1);
      const race = await Promise.all([reserve(owner.cookie, activity.id, bookedSlot), join(waitingSlot, failedKey)]);
      expect(race.map(({ status }) => status).sort()).toEqual([201, 409]);
      expect(race.find(({ status }) => status === 409)?.body.code).toBe("daily_reservation_limit");
      await expect(count()).resolves.toBe(2);
      if (race[0].status === 201) {
        await sql`update availability_fixture.reservations set status = 'cancelled_by_user' where id = ${race[0].body.id}`.execute(database.db);
      }
      const { body: entry } = await join(waitingSlot, failedKey).expect(race[0].status === 201 ? 201 : 200);
      await join(laterSlot).expect(409);
      clock.mockResolvedValue(at(nextDate, "06:00"));
      await expect(count()).resolves.toBe(1);
      const mine = () => http.get("/me/waitlist-entries").set("Cookie", owner.cookie).expect(200);
      await mine().expect(({ body }) => expect(body).toContainEqual(expect.objectContaining({ id: entry.id, status: "expired", position: null })));
      await Promise.all([app.get(WaitlistService).expire(), app.get(WaitlistService).expire()]);
      const { rows: [event] } = await sql`
        select status, (select count(*)::int from availability_fixture.audit_logs where entity_id = ${entry.id} and action = 'waitlist.expired') as events
        from availability_fixture.waitlist_entries where id = ${entry.id}
      `.execute(database.db);
      expect(event).toEqual({ status: "expired", events: 1 });
      await join(laterSlot).expect(201);
    } finally {
      clock.mockRestore();
    }
  });

  it("prioritizes the oldest fitting waitlist request through concurrent allocation, retries and rollback", async () => {
    const first = await addBookingAccount("hu28-first", "Estudiante");
    const second = await addBookingAccount("hu28-second", "Estudiante");
    const direct = await addBookingAccount("hu28-direct", "Estudiante");
    const activity = await groupActivity("hu28-release", false, false);
    const slot = await createSlot(activity.rule, nextDate, "00:00", "01:00", 1);
    const blocker = await createReservation(slot, 2, "confirmed");
    const http = request(app.getHttpServer());
    const root = `/laboratories/${laboratoryId}`;
    const admin = await sessionCookie(userId);
    const ownerEntries = (cookie: string) => http.get("/me/waitlist-entries").set("Cookie", cookie).expect(200);
    for (const { cookie } of [first, second]) {
      await http.post(`${root}/waitlist-entries`).set("Cookie", cookie).set("Origin", webOrigin)
        .set("Idempotency-Key", randomUUID()).send({
          activityId: activity.id, timeSlotId: slot, attendees: 2, type: "availability", acceptsOtherSlot: false,
        }).expect(201);
    }
    const cancel = () => http.post(`${root}/reservations/${blocker}/administrative-cancellations`)
      .set("Cookie", admin).set("Origin", webOrigin).send({ expectedRevision: 0, reason: "Franja liberada para la prueba." }).expect(200);
    await Promise.all([cancel(), cancel()]);
    await reserve(direct.cookie, activity.id, slot).expect(409).expect(({ body }) => {
      expect(body.code).toBe("waitlist_allocation_pending");
    });
    const waitlists = app.get(WaitlistService);
    const failedEmail = jest.spyOn(app.get(EnqueueReservationEmailUseCase), "execute").mockRejectedValueOnce(new Error("Fixture outbox failure"));
    try { await expect(waitlists.allocate()).rejects.toThrow("Fixture outbox failure"); } finally { failedEmail.mockRestore(); }
    await ownerEntries(first.cookie).expect(({ body }) => expect(body[0]).toMatchObject({ status: "waiting", position: 1, assignment: null }));
    await Promise.all([waitlists.allocate(), waitlists.allocate(), reserve(direct.cookie, activity.id, slot).expect(409)]);
    const { body: [accepted] } = await ownerEntries(first.cookie);
    expect(accepted).toMatchObject({ status: "converted", assignment: { status: "confirmed", timeSlotId: slot } });
    await ownerEntries(second.cookie).expect(({ body }) => expect(body[0]).toMatchObject({ status: "waiting", position: 1, assignment: null }));
    const { rows: [result] } = await sql`
      select (select count(*)::int from availability_fixture.email_outbox where reservation_id = ${accepted.assignment.reservationId}) as emails,
        (select count(*)::int from availability_fixture.audit_logs where entity_id = ${accepted.id} and action = 'waitlist.converted') as conversions,
        (select count(*)::int from availability_fixture.reservations where time_slot_id = ${slot} and status = 'confirmed') as active
    `.execute(database.db);
    expect(result).toEqual({ emails: 1, conversions: 1, active: 1 });
    const repository = app.get(ReservationRepository);
    await expect(repository.transaction(async (transaction) => repository.dailyCount(
      transaction, "availability_fixture", first.id, nextDate, await repository.clock(transaction),
    ))).resolves.toBe(1);
  });

  it("transfers a request to minimum grouping and preserves independent reviews and credentials", async () => {
    const first = await addBookingAccount("hu28-group-first", "Estudiante");
    const second = await addBookingAccount("hu28-group-second", "Estudiante");
    const third = await addBookingAccount("hu28-group-third", "Estudiante");
    const teacher = await addBookingAccount("hu28-group-teacher", "Docente/Monitor");
    const activity = await groupActivity("hu28-group", true, true);
    await sql`update availability_fixture.activity_rules set instructor_id = ${teacher.id}, min_participants = 3
      where id = ${activity.rule}`.execute(database.db);
    const slot = await createSlot(activity.rule, nextDate, "10:00", "11:00", 1);
    const blocker = await createReservation(slot, 2, "confirmed");
    const root = `/laboratories/${laboratoryId}`;
    const http = request(app.getHttpServer());
    const admin = await sessionCookie(userId);
    const adminWaitlists = (type: string, view = "active") => http.get(`${root}/waitlist-entries`).set("Cookie", admin)
      .query({ activityId: activity.id, type, view, ...(view === "resolved" && { date: nextDate }) });
    const join = (cookie: string, type: string, key: string) => http.post(`${root}/waitlist-entries`)
      .set("Cookie", cookie).set("Origin", webOrigin).set("Idempotency-Key", key)
      .send({ activityId: activity.id, timeSlotId: slot, attendees: 1, type, acceptsOtherSlot: false });
    const key = randomUUID();
    const { body: original } = await join(first.cookie, "availability", key).expect(201);
    await http.post(`${root}/reservations/${blocker}/administrative-cancellations`)
      .set("Cookie", admin).set("Origin", webOrigin).send({ expectedRevision: 0, reason: "Franja liberada para agrupar." }).expect(200);
    const waitlists = app.get(WaitlistService);
    await waitlists.allocate();
    await join(first.cookie, "availability", key).expect(200).expect(({ body }) => {
      expect(body).toMatchObject({ id: original.id, requestedAt: original.requestedAt, position: 1,
        type: "incomplete_minimum", requestedType: "availability" });
    });
    await adminWaitlists("availability").expect(200, []);
    await adminWaitlists("incomplete_minimum").expect(200).expect(({ body }) => {
      expect(body[0]).toMatchObject({ metrics: { accumulatedAttendees: 1, missingAttendees: 2 },
        requests: [expect.objectContaining({ id: original.id, requestedAt: original.requestedAt })] });
    });
    await join(second.cookie, "incomplete_minimum", randomUUID()).expect(201);
    await join(third.cookie, "incomplete_minimum", randomUUID()).expect(201);
    await Promise.all([waitlists.allocate(), waitlists.allocate()]);
    await adminWaitlists("incomplete_minimum").expect(200, []);
    await adminWaitlists("incomplete_minimum", "resolved").expect(200).expect(({ body }) => {
      expect(body[0].metrics).toBeNull();
      expect(body[0].requests.map(({ status }: { status: string }) => status)).toEqual(["converted", "converted", "converted"]);
    });
    const { rows } = await sql<{ id: string; userId: string; groupId: string; status: string; hash: string | null }>`
      select id::text, user_id::text as "userId", waitlist_group_id::text as "groupId", status, qr_code_hash as hash
      from availability_fixture.reservations where time_slot_id = ${slot} and status = 'pending_approval'
      order by id`.execute(database.db);
    expect(rows).toHaveLength(3);
    expect(rows.map(({ userId, hash }) => [userId, hash])).toEqual([[first.id, null], [second.id, null], [third.id, null]]);
    expect(rows[0].groupId).toBeTruthy();
    expect(rows[1].groupId).toBe(rows[0].groupId);
    const qr = (id: string, cookie: string) => http.get(`${root}/reservations/${id}/qr-credential`).set("Cookie", cookie);
    await qr(rows[0].id, first.cookie).expect(409);
    const { rows: reviews } = await sql<{ id: string; type: string; reservationId: string }>`
      select id::text, type, reservation_id::text as "reservationId"
      from availability_fixture.requests where reservation_id in (${rows[0].id}, ${rows[1].id}, ${rows[2].id})`.execute(database.db);
    const decide = (reservationId: string, type: string, cookie: string, decision = "approve") => {
      const review = reviews.find((row) => row.reservationId === reservationId && row.type === type)!;
      return http.post(`${root}/reviews/${review.id}/decisions`).set("Cookie", cookie).set("Origin", webOrigin)
        .send(decision === "approve" ? { decision } : { decision, reason: "Aval no concedido." });
    };
    await decide(rows[0].id, "admin_approval", admin).expect(200);
    await qr(rows[0].id, first.cookie).expect(409);
    await decide(rows[0].id, "instructor_endorsement", teacher.cookie).expect(200);
    await decide(rows[1].id, "instructor_endorsement", teacher.cookie).expect(200);
    await decide(rows[1].id, "admin_approval", admin).expect(200);
    await decide(rows[2].id, "instructor_endorsement", teacher.cookie, "reject").expect(200);
    await qr(rows[0].id, second.cookie).expect(404);
    await qr(rows[2].id, third.cookie).expect(409);
    const { body: firstQr } = await qr(rows[0].id, first.cookie).expect("Cache-Control", "private, no-store").expect(200).expect(({ body }) => {
      expect(body.image).toMatch(/^data:image\/png;base64,/);
    });
    const { body: secondQr } = await qr(rows[1].id, second.cookie).expect(200);
    expect(secondQr.image).not.toBe(firstQr.image);
    const clock = jest.spyOn(app.get(ReservationRepository), "clock").mockResolvedValue(at(nextDate, "10:05"));
    try {
      const practice = `${root}/reservations/${rows[0].id}`;
      await http.post(`${practice}/attendance`).set("Cookie", admin).set("Origin", webOrigin)
        .send({ expectedRevision: 0, expectedActualAttendees: null, actualAttendees: 1 })
        .expect(200, { actualAttendees: 1, minimumAttendees: 3, groupAttendees: 1 });
      await http.post(`${practice}/practice-decisions`).set("Cookie", admin).set("Origin", webOrigin)
        .send({ expectedRevision: 0, expectedActualAttendees: 1, expectedMinimumAttendees: 3,
          result: "proceed", reason: "El laboratorio autoriza la práctica con el mínimo incompleto." }).expect(200);
      const laterArrival = () => http.post(`${root}/reservations/${rows[1].id}/attendance`).set("Cookie", admin).set("Origin", webOrigin)
        .send({ expectedRevision: 0, expectedActualAttendees: null, actualAttendees: 1 })
        .expect(200, { actualAttendees: 1, minimumAttendees: 3, groupAttendees: 2 });
      await laterArrival();
      await laterArrival();
    } finally {
      clock.mockRestore();
    }
  });

  it("allocates a rescheduling release only to the flexible applicant and reuses its legacy reservation", async () => {
    const strict = await addBookingAccount("hu28-strict-slot", "Estudiante");
    const flexible = await addBookingAccount("hu28-flexible-slot", "Estudiante");
    const moving = await addBookingAccount("hu28-moving-origin", "Estudiante");
    const activity = await groupActivity("hu28-alternative", false, false);
    const preferred = await createSlot(activity.rule, nextDate, "14:00", "15:00", 1);
    const alternate = await createSlot(activity.rule, nextDate, "15:00", "16:00", 1);
    const destination = await createSlot(activity.rule, nextDate, "17:00", "18:00", 1);
    await createReservation(preferred, 2, "confirmed");
    const { body: source } = await reserve(moving.cookie, activity.id, alternate).expect(201);
    const http = request(app.getHttpServer());
    const root = `/laboratories/${laboratoryId}`;
    await http.post(`${root}/waitlist-entries`).set("Cookie", strict.cookie).set("Origin", webOrigin)
      .set("Idempotency-Key", randomUUID()).send({
        activityId: activity.id, timeSlotId: preferred, attendees: 2, type: "availability", acceptsOtherSlot: false,
      }).expect(201);
    const { rows: [legacy] } = await sql<{ id: string }>`
      with booking as (
        insert into availability_fixture.reservations (user_id, time_slot_id, registered_attendees, status)
        values (${flexible.id}, ${preferred}, 2, 'pending_spot_availability') returning id
      )
      insert into availability_fixture.waitlist_entries (student_id, reservation_id, type, accepts_other_slot)
      select ${flexible.id}, id, 'availability', true from booking returning reservation_id::text as id
    `.execute(database.db);
    const moves = `${root}/reservations/${source.id}/reschedulings`;
    const { body: preview } = await http.post(`${moves}/preview`).set("Cookie", moving.cookie).set("Origin", webOrigin)
      .send({ timeSlotId: destination }).expect(200);
    await http.post(moves).set("Cookie", moving.cookie).set("Origin", webOrigin).set("Idempotency-Key", randomUUID())
      .send({ timeSlotId: destination, previewToken: preview.previewToken }).expect(200);
    await app.get(WaitlistService).allocate();
    await http.get("/me/waitlist-entries").set("Cookie", strict.cookie).expect(200).expect(({ body }) => {
      expect(body[0]).toMatchObject({ status: "waiting", timeSlotId: preferred, position: 1 });
    });
    await http.get("/me/waitlist-entries").set("Cookie", flexible.cookie).expect(200).expect(({ body }) => {
      expect(body[0]).toMatchObject({ status: "converted", timeSlotId: preferred,
        assignment: { timeSlotId: alternate, reservationId: legacy.id, status: "confirmed" } });
    });
  });

  it("scopes QR validity to the reservation revision, laboratory and active time window", async () => {
    const owner = await addBookingAccount("hu35-owner", "Estudiante");
    const activity = await groupActivity("hu35-revision", false, false);
    const from = await createSlot(activity.rule, nextDate, "21:00", "22:00");
    const to = await createSlot(activity.rule, nextDate, "22:00", "23:00");
    const repository = app.get(ReservationRepository);
    const http = request(app.getHttpServer());
    const { body: original } = await reserve(owner.cookie, activity.id, from).expect(201);
    const root = `/laboratories/${laboratoryId}/reservations/${original.id}`;
    const token = (revision: number) => repository.transaction((transaction) =>
      issueReservationCredential(transaction, "availability_fixture", original.id, revision));
    const check = (value: string, time: string, schema = "availability_fixture") => repository.transaction((transaction) =>
      findEntryReservation(transaction, schema, value, at(nextDate, time)));
    const initialToken = await token(0);
    await expect(check(initialToken, "20:59")).resolves.toBeUndefined();
    await expect(check(initialToken, "21:00")).resolves.toEqual({ id: original.id, revision: 0 });
    await expect(check(initialToken, "21:00", "own_reservations_fixture")).resolves.toBeUndefined();
    await expect(check(initialToken, "22:00")).resolves.toBeUndefined();
    const { body: preview } = await http.post(`${root}/reschedulings/preview`).set("Origin", webOrigin).set("Cookie", owner.cookie)
      .send({ timeSlotId: to }).expect(200);
    await http.post(`${root}/reschedulings`).set("Origin", webOrigin).set("Cookie", owner.cookie).set("Idempotency-Key", randomUUID())
      .send({ timeSlotId: to, previewToken: preview.previewToken }).expect(200);
    const revised = await token(1);
    expect(revised).not.toBe(initialToken);
    await expect(check(initialToken, "22:00")).resolves.toBeUndefined();
    await expect(check(revised, "22:00")).resolves.toEqual({ id: original.id, revision: 1 });
    const { body: cancellation } = await http.get(`${root}/cancellations/preview`).set("Cookie", owner.cookie).expect(200);
    await http.post(`${root}/cancellations`).set("Origin", webOrigin).set("Cookie", owner.cookie)
      .send({ expectedRevision: 1, expectedCancellationType: cancellation.cancellationType }).expect(200);
    await expect(check(revised, "22:00")).resolves.toBeUndefined();
  });

  it("keeps same-day moves available after lowering the limit and checks active waits on the destination date", async () => {
    const owner = await addBookingAccount("hu24-rescheduling", "Estudiante");
    const activity = await groupActivity("hu24-rescheduling", false, false);
    const source = await createSlot(activity.rule, nextDate, "08:00", "09:00");
    const sameDay = await createSlot(activity.rule, nextDate, "09:00", "10:00");
    const waitingSlot = await createSlot(activity.rule, nextDate, "10:00", "11:00");
    const otherDay = await createSlot(activity.rule, outOfWindowDate, "10:00", "11:00");
    const otherWait = await createSlot(activity.rule, outOfWindowDate, "11:00", "12:00");
    const http = request(app.getHttpServer());
    const admin = await sessionCookie(userId);
    const root = `/laboratories/${laboratoryId}`;
    const clock = jest.spyOn(app.get(ReservationRepository), "clock").mockResolvedValue(at(nextDate, "07:00"));
    const limit = (dailyReservationLimit: number) => http.patch(`${root}/daily-reservation-limit`).set("Cookie", admin)
      .set("Origin", webOrigin).send({ dailyReservationLimit }).expect(200);
    try {
      const { body: reservation } = await reserve(owner.cookie, activity.id, source).expect(201);
      for (const timeSlotId of [waitingSlot, otherWait]) {
        await http.post(`${root}/waitlist-entries`).set("Cookie", owner.cookie).set("Origin", webOrigin)
          .set("Idempotency-Key", randomUUID()).send({ activityId: activity.id, timeSlotId, attendees: 1,
            type: "incomplete_minimum", acceptsOtherSlot: false }).expect(201);
      }
      await limit(1);
      const moves = `${root}/reservations/${reservation.id}/reschedulings`;
      const preview = (timeSlotId: string) => http.post(`${moves}/preview`).set("Origin", webOrigin)
        .set("Cookie", owner.cookie).send({ timeSlotId });
      await preview(otherDay).expect(409).expect(({ body }) => expect(body.code).toBe("daily_reservation_limit"));
      const { body: { previewToken } } = await preview(sameDay).expect(200);
      await http.post(moves).set("Origin", webOrigin).set("Cookie", owner.cookie).set("Idempotency-Key", randomUUID())
        .send({ timeSlotId: sameDay, previewToken }).expect(200);
    } finally {
      clock.mockRestore();
      await limit(2);
    }
  });

  it("restricts administrative waitlist reads and audits an empty result with its scope", async () => {
    const admin = await sessionCookie(userId);
    const teacher = await addBookingAccount("hu29-teacher", "Docente/Monitor");
    const outsideAdmin = await addBookingAccount("hu29-other-admin", "Administrador del laboratorio");
    const unaccepted = await addBookingAccount("hu29-unaccepted", "Administrador del laboratorio");
    await sql`delete from public.policy_acceptances where user_id = ${unaccepted.id}`.execute(database.db);
    const http = request(app.getHttpServer());
    const path = `/laboratories/${laboratoryId}/waitlist-entries`;
    await http.get(path).expect(401);
    await http.get(path).set("Cookie", await sessionCookie(userId, 31)).expect(401);
    for (const cookie of [await sessionCookie(studentId), teacher.cookie, unaccepted.cookie]) {
      await http.get(path).set("Cookie", cookie).expect(403);
    }
    await http.get(path).set("Cookie", outsideAdmin.cookie).expect(404);
    await http.get("/laboratories/9223372036854775807/waitlist-entries").set("Cookie", admin).expect(404);
    for (const query of [{ view: "resolved" }, { view: "resolved", date: "2026-02-30" }, { type: "other" },
      { view: "other" }, { activityId: "9223372036854775808" }]) {
      await http.get(path).set("Cookie", admin).query(query).expect(400);
    }
    const filter = { view: "resolved", date: "2099-01-01", activityId: selectedActivityId, type: "availability" };
    await http.get(path).set("Cookie", admin).query(filter).expect("Cache-Control", "private, no-store").expect(200, []);
    const { rows } = await sql`
      select user_id::text as actor, entity_id::text as laboratory, detail, created_at is not null as timestamped
      from availability_fixture.audit_logs
      where action = 'waitlist.laboratory_list_read' and detail->>'date' = ${filter.date}
    `.execute(database.db);
    expect(rows).toEqual([{ actor: userId, laboratory: laboratoryId, detail: filter, timestamped: true }]);
    const spec = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    const operations = spec.paths["/laboratories/{laboratoryId}/waitlist-entries"];
    expect(operations.post).toBeDefined();
    expect(operations.get?.parameters).toEqual(expect.arrayContaining(["laboratoryId", "view", "date", "activityId", "type"]
      .map((name) => expect.objectContaining({ name }))));
  });

  it("lists both queues by requested slot and measures current capacity and minimum demand", async () => {
    const activity = await groupActivity("hu29-metrics", false, false);
    const [legacy, late, flexible, strict] = await Promise.all(["legacy", "late", "flexible", "strict"]
      .map((label) => addBookingAccount(`hu29-${label}`, "Estudiante")));
    const slot = await createSlot(activity.rule, nextDate, "20:00", "21:00", 1);
    const laterSlot = await createSlot(activity.rule, nextDate, "21:00", "22:00");
    await sql`insert into availability_fixture.activity_rules
      (activity_id, version, duration, min_participants, max_participants) values (${activity.id}, 2, 60, 4, 6)`.execute(database.db);
    await sql`insert into availability_fixture.reservations (user_id, time_slot_id, status, registered_attendees, approval_expires_at)
      values (${userId}, ${slot}, 'pending_approval', 2, ${at(nextDate, "19:55")})`.execute(database.db);
    const { rows: [old] } = await sql<{ id: string }>`
      with booking as (
        insert into availability_fixture.reservations (user_id, time_slot_id, registered_attendees, status)
        values (${legacy.id}, ${slot}, 2, 'pending_spot_availability') returning id
      )
      insert into availability_fixture.waitlist_entries (student_id, reservation_id, type, status, created_at, accepts_other_slot)
      select ${legacy.id}, id, 'availability', 'accepted', now() - interval '2 hours', true from booking returning id::text
    `.execute(database.db);
    const { rows: [lateEntry, flexibleEntry, strictEntry, laterEntry] } = await sql<{ id: string }>`
      insert into availability_fixture.waitlist_entries (student_id, time_slot_id, attendees, type, operation_id, accepts_other_slot)
      values (${late.id}, ${slot}, 4, 'availability', ${randomUUID()}, false),
        (${flexible.id}, ${slot}, 1, 'incomplete_minimum', ${randomUUID()}, true),
        (${strict.id}, ${slot}, 2, 'incomplete_minimum', ${randomUUID()}, false),
        (${flexible.id}, ${laterSlot}, 4, 'incomplete_minimum', ${randomUUID()}, true)
      returning id::text
    `.execute(database.db);
    const admin = await sessionCookie(userId);
    const http = request(app.getHttpServer());
    const path = `/laboratories/${laboratoryId}/waitlist-entries`;
    const list = (query = {}) => http.get(path).set("Cookie", admin).query({ activityId: activity.id, ...query }).expect(200);
    const clock = jest.spyOn(app.get(ReservationRepository), "clock").mockResolvedValue(at(nextDate, "19:00"));
    try {
      const { body } = await list();
      expect(body).toHaveLength(3);
      expect(body[0]).toMatchObject({ type: "availability", timeSlotId: slot, metrics: { availableAttendees: 0, pendingRequests: 2 } });
      expect(body[0].requests).toEqual([
        { id: old.id, applicantName: "hu29-legacy", attendees: 2, status: "waiting", acceptsOtherSlot: true, requestedAt: expect.any(String) },
        { id: lateEntry.id, applicantName: "hu29-late", attendees: 4, status: "waiting", acceptsOtherSlot: false, requestedAt: expect.any(String) },
      ]);
      expect(body[1]).toMatchObject({ type: "incomplete_minimum", timeSlotId: slot, metrics: { accumulatedAttendees: 3, missingAttendees: 1 },
        requests: [{ id: flexibleEntry.id }, { id: strictEntry.id }] });
      expect(body[2]).toMatchObject({ timeSlotId: laterSlot, metrics: { accumulatedAttendees: 4, missingAttendees: 0 },
        requests: [{ id: laterEntry.id }] });
      await list({ activityId: otherActivityId }).expect(200, []);
      await http.post(`${path}/${strictEntry.id}/withdrawals`).set("Origin", webOrigin).set("Cookie", strict.cookie).expect(200);
      await list({ type: "incomplete_minimum" }).expect(({ body: [first] }) => {
        expect(first.metrics).toEqual({ accumulatedAttendees: 1, missingAttendees: 3 });
      });
      clock.mockResolvedValue(at(nextDate, "19:56"));
      await list({ type: "availability" }).expect(({ body: [group] }) => expect(group.metrics).toEqual({ availableAttendees: 6, pendingRequests: 2 }));
      await sql`insert into availability_fixture.blocks (activity_id, start_date, end_date, reason, status)
        values (${activity.id}, ${at(nextDate, "20:15")}, ${at(nextDate, "20:30")}, 'HU-29 fixture', 'scheduled')`
        .execute(database.db);
      await list({ type: "availability" }).expect(({ body: [group] }) => expect(group.metrics.availableAttendees).toBe(0));
      clock.mockResolvedValue(at(nextDate, "20:00"));
      await list({ type: "availability" }).expect(200, []);
      await list({ view: "resolved", date: nextDate }).expect(({ body: history }) => {
        expect(history).toHaveLength(2);
        expect(history[0]).toMatchObject({ timeSlotId: slot, metrics: null, requests: [{ status: "expired" }, { status: "expired" }] });
        expect(history[1]).toMatchObject({ metrics: null, requests: [{ status: "expired" }, { status: "withdrawn" }] });
      });
      const { rows: [entry] } = await sql<{ status: string }>`select status from availability_fixture.waitlist_entries where id = ${lateEntry.id}`.execute(database.db);
      expect(entry.status).toBe("waiting");
    } finally {
      clock.mockRestore();
    }
  });

  it("reads waitlist requests and capacity from one snapshot during worker allocation", async () => {
    const owner = await addBookingAccount("hu29-race", "Estudiante");
    const activity = await groupActivity("hu29-snapshot", false, false);
    const slot = await createSlot(activity.rule, outOfWindowDate, "13:00", "14:00", 1);
    const blocker = await createReservation(slot, 2, "confirmed");
    const http = request(app.getHttpServer());
    const admin = await sessionCookie(userId);
    const root = `/laboratories/${laboratoryId}`;
    const path = `${root}/waitlist-entries`;
    const { body: entry } = await http.post(path).set("Cookie", owner.cookie).set("Origin", webOrigin)
      .set("Idempotency-Key", randomUUID()).send({ activityId: activity.id, timeSlotId: slot, attendees: 2,
        type: "availability", acceptsOtherSlot: false }).expect(201);
    await http.post(`${root}/reservations/${blocker}/administrative-cancellations`).set("Cookie", admin).set("Origin", webOrigin)
      .send({ expectedRevision: 0, reason: "Libera cupo para la prueba." }).expect(200);

    let reachedCapacity!: () => void;
    let resumeRead!: () => void;
    const atCapacity = new Promise<void>((resolve) => { reachedCapacity = resolve; });
    const paused = new Promise<void>((resolve) => { resumeRead = resolve; });
    const availabilityRepository = app.get(AvailabilityRepository);
    const findSlots = availabilityRepository.findSlots.bind(availabilityRepository);
    const capacity = jest.spyOn(availabilityRepository, "findSlots").mockImplementationOnce(async (...args) => {
      reachedCapacity();
      await paused;
      return findSlots(...args);
    });
    const list = (query = {}) => http.get(path).set("Cookie", admin).query({ activityId: activity.id, ...query }).expect(200);
    const before = list().then(({ body }) => body);
    try {
      await Promise.race([atCapacity, before.then(() => { throw new Error("The read finished before capacity was evaluated."); })]);
      await app.get(WaitlistService).allocate();
    } finally {
      resumeRead();
      capacity.mockRestore();
    }
    await expect(before).resolves.toMatchObject([{ metrics: { availableAttendees: 6, pendingRequests: 1 },
      requests: [expect.objectContaining({ id: entry.id, status: "waiting" })] }]);
    await list().expect(200, []);
    await list({ view: "resolved", date: outOfWindowDate }).expect(({ body }) => {
      expect(body).toMatchObject([{ metrics: null, requests: [{ id: entry.id, status: "converted" }] }]);
    });
  });
  it("previews and permanently cancels an activity and its future reservations", async () => {
    const activity = await groupActivity("permanent-cancellation", false, false);
    const slot = await createSlot(activity.rule, nextDate, "20:00", "21:00");
    const owner = await addBookingAccount("permanent-cancellation-owner", "Estudiante");
    const { body: booking } = await reserve(owner.cookie, activity.id, slot).expect(201);
    const api = request(app.getHttpServer());
    const url = `/laboratories/${laboratoryId}/activities/${activity.id}/cancellations`;
    const adminCookie = await sessionCookie(userId);
    const submit = (body: object, account = adminCookie) => api.post(url).set("Origin", webOrigin).set("Cookie", account).send(body);
    const reason = "El laboratorio retiró el equipo de la actividad.";
    await submit({ reason }, owner.cookie).expect(403);
    const { body: preview } = await submit({ reason }).expect(200);
    expect(preview).toMatchObject({ status: "confirmation_required", affected: [{ id: booking.id }] });
    await api.get(`/laboratories/${laboratoryId}/reservations/${booking.id}`).set("Cookie", owner.cookie).expect(200)
      .expect(({ body }) => expect(body.status).toBe("confirmed"));
    await submit({ reason, confirmation: preview.confirmation }).expect(200, { status: "cancelled", cancelledCount: 1 });
    await submit({ reason, confirmation: preview.confirmation }).expect(200, { status: "cancelled", cancelledCount: 0 });
    const { rows: [state] } = await sql<{ active: boolean; status: string; infractions: number; events: number }>`
      select activity.is_active as active, reservation.status,
        (select count(*)::int from availability_fixture.infractions where reservation_id = reservation.id) as infractions,
        (select count(*)::int from availability_fixture.audit_logs where action = 'activity.cancelled' and entity_id = activity.id) as events
      from availability_fixture.activities activity cross join availability_fixture.reservations reservation
      where activity.id = ${activity.id} and reservation.id = ${booking.id}`.execute(database.db);
    expect(state).toEqual({ active: false, status: "cancelled_by_lab", infractions: 0, events: 1 });
  });

  it("generates exact weekly slots, preserves bookings and applies force majeure with its reason", async () => {
    const owner = await addBookingAccount("hu08-student", "Estudiante");
    const activity = await groupActivity("hu08-schedule", false, false);
    const http = request(app.getHttpServer());
    const admin = await sessionCookie(userId);
    await sql`insert into public.policy_acceptances (user_id, data_policy_id)
      select ${userId}, id from public.data_policies where is_current on conflict do nothing`.execute(database.db);
    const path = `/laboratories/${laboratoryId}/activities/${activity.id}/schedule`;
    const update = (settings: object) => http.patch(path).set("Cookie", admin).set("Origin", webOrigin).send(settings);
    const day = new Date(date + "T12:00:00Z").getUTCDay() || 7;
    const weekly = { days: [day], start: 1020, end: 1170 };
    const initial = { revision: 0, ruleRevision: 1, durationMinutes: 60, blocks: [weekly], exceptions: [] };
    await http.get(path).set("Cookie", owner.cookie).expect(403);
    await update({ ...initial, blocks: [{ ...weekly, end: 1020 }] }).expect(400);
    await update({ ...initial, durationMinutes: 151 }).expect(400);
    await update({ ...initial, blocks: [weekly, { ...weekly, start: 1080 }] }).expect(400);
    const { body: created } = await update(initial).expect(200);
    expect(created.schedule).toMatchObject({ revision: 1, ruleRevision: 2, blocks: [weekly] });
    await update(initial).expect(409);
    const range = (from: Date, to: Date) => availability.list({ laboratoryId, activityId: activity.id, from, to });
    const { slots } = await range(at(date, "17:00"), at(date, "20:00"));
    expect(slots.map(({ startsAt, endsAt }) => [startsAt, endsAt])).toEqual([
      [at(date, "17:00"), at(date, "18:00")], [at(date, "18:00"), at(date, "19:00")],
    ]);
    const reservePath = `/laboratories/${laboratoryId}/reservations`;
    const { body: booking } = await http.post(reservePath).set("Cookie", owner.cookie).set("Origin", webOrigin)
      .set("Idempotency-Key", randomUUID()).send({ activityId: activity.id, timeSlotId: slots[0].id, attendees: 2 }).expect(201);
    const except = { ...created.schedule, exceptions: [{ date, reason: "Receso" }] };
    const { body: preview } = await update(except).expect(200);
    expect(preview).toMatchObject({ status: "confirmation_required", affected: [{ id: booking.id }] });
    const { body: ordinary } = await update({ ...except, confirmation: preview.confirmation }).expect(200);
    expect(ordinary.cancelled).toBe(0);
    expect((await range(at(date, "17:00"), at(date, "20:00"))).slots).toEqual([]);
    const { rows: [stillBooked] } = await sql`select status, time_slot_id from availability_fixture.reservations
      where id = ${booking.id}`.execute(database.db);
    expect(stillBooked).toMatchObject({ status: "confirmed", time_slot_id: slots[0].id });

    const force = { ...ordinary.schedule, durationMinutes: 75, exceptions: [{ date, reason: "Emergencia" }],
      forceMajeureReason: "Cierre de emergencia" };
    const { body: impact } = await update(force).expect(200);
    expect(impact.affected).toHaveLength(1);
    await update({ ...force, confirmation: impact.confirmation }).expect(200).expect(({ body }) => expect(body.cancelled).toBe(1));
    const { rows: [cancelled] } = await sql`
      select reservation.status, reservation.time_slot_id, reservation.cancellation_reason,
        notification.message, email.event
      from availability_fixture.reservations reservation
      join availability_fixture.notifications notification on notification.reservation_id = reservation.id
      join availability_fixture.email_outbox email on email.reservation_id = reservation.id and email.event = 'cancelled_by_lab'
      where reservation.id = ${booking.id}
    `.execute(database.db);
    expect(cancelled).toMatchObject({ status: "cancelled_by_lab", time_slot_id: slots[0].id,
      cancellation_reason: "Excepción de causa mayor: Cierre de emergencia", event: "cancelled_by_lab",
      message: expect.stringContaining("Cierre de emergencia") });
    const followingWeek = new Date(at(date, "17:00").getTime() + 7 * 86_400_000);
    await sql`update availability_fixture.activity_rules set max_booking_notice_minutes = 20160 where activity_id = ${activity.id}`.execute(database.db);
    const { slots: following } = await range(followingWeek, new Date(followingWeek.getTime() + 3 * 3_600_000));
    expect(following.map(({ startsAt, endsAt }) => endsAt.getTime() - startsAt.getTime())).toEqual([4_500_000, 4_500_000]);
  });

});
