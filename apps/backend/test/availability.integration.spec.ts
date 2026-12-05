import { createHash, randomBytes } from "node:crypto";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { sql } from "kysely";
import request from "supertest";
import { DatabaseService } from "../src/infrastructure/database/database.service";
import { CatalogModule } from "../src/modules/catalog/catalog.module";
import { AvailabilityService } from "../src/modules/scheduling/domain/availability.service";
import { SchedulingModule } from "../src/modules/scheduling/scheduling.module";

const connectionString = process.env.AVAILABILITY_TEST_DATABASE_URL;
const describeWithPostgres = connectionString ? describe : describe.skip;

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
    if (url.pathname !== "/availability_fixture" || !["127.0.0.1", "localhost"].includes(url.hostname)) {
      throw new Error("Use an isolated local database named availability_fixture.");
    }
    const previousUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = url.href;
    try {
      database = new DatabaseService();
    } finally {
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
    const module = await Test.createTestingModule({ imports: [SchedulingModule, CatalogModule] })
      .overrideProvider(DatabaseService).useValue(database).compile();
    availability = module.get(AvailabilityService);
    app = module.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();

    const { rows: [fixture] } = await sql<{
      id: string;
      user_id: string;
      date: string;
      next_date: string;
      out_of_window_date: string;
    }>`
      with role as (
        insert into public.roles (name) values ('availability_fixture') returning id
      ), account as (
        insert into public.users (public_id, full_name, email, google_sub, role_id)
        select gen_random_uuid(), 'Availability Fixture', 'availability.fixture@unal.edu.co', 'fixture', id
        from role returning id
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

    await sql`
      update availability_fixture.activities set is_active = false where id = ${selectedActivityId}
    `.execute(database.db);
    expect(await availability.list(query)).toEqual({ slots: [], nextAvailableDate: null });
  });
});
