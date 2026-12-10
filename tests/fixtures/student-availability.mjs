import { createHash, randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { Client } from "pg";

const output = process.argv[2];
const connectionString = process.env.AVAILABILITY_TEST_DATABASE_URL;
if (!output || !connectionString) {
  throw new Error("Set AVAILABILITY_TEST_DATABASE_URL and pass the output JSON path.");
}
const url = new URL(connectionString);
const fixtureDatabases = ["/availability_browser_fixture", "/availability_journey_fixture", "/waitlist_browser_fixture"];
if ((!fixtureDatabases.includes(url.pathname) && !/^\/hu28_browser_fixture(?:_\d+)?$/.test(url.pathname)) ||
    !["localhost", "127.0.0.1"].includes(url.hostname)) {
  throw new Error("Use a supported local availability or waitlist fixture database.");
}

const client = new Client({ connectionString });
await client.connect();
try {
  await client.query("begin");
  await client.query("insert into public.roles (name) values ('Estudiante') on conflict (name) do nothing");
  const { rows: accounts } = await client.query(`
    insert into public.users (public_id, full_name, email, google_sub, role_id)
    select gen_random_uuid(), 'Fixture student ' || number, 'fixture' || number || '@unal.edu.co',
      'fixture-' || number, roles.id
    from public.roles cross join generate_series(1, 105) number
    where roles.name = 'Estudiante'
    returning id
  `);
  const accountIds = accounts.map(({ id }) => id);
  await client.query("insert into public.roles (name) values ('Docente/Monitor'), ('Administrador del laboratorio') on conflict (name) do nothing");
  const { rows: staff } = await client.query(`
    insert into public.users (public_id, full_name, email, google_sub, role_id)
    select gen_random_uuid(), label, label || '@unal.edu.co', label, roles.id
    from (values ('docente-360', 'Docente/Monitor'), ('docente-1366', 'Docente/Monitor'),
      ('administrador', 'Administrador del laboratorio')) as accounts(label, name)
    join public.roles on roles.name = accounts.name
    returning id, google_sub
  `);
  const teacherIds = ["docente-360", "docente-1366"].map((name) => staff.find(({ google_sub }) => google_sub === name).id);
  const administratorId = staff.find(({ google_sub }) => google_sub === "administrador").id;
  const teacherTokens = teacherIds.map(() => randomBytes(32).toString("base64url"));
  const administratorToken = randomBytes(32).toString("base64url");
  const tokens = accountIds.slice(0, 20).map(() => randomBytes(32).toString("base64url"));
  const reservationTokens = accountIds.slice(96, 100).map(() => randomBytes(32).toString("base64url"));
  const waitlistTokens = accountIds.slice(100, 102).map(() => randomBytes(32).toString("base64url"));
  const acceptanceTokens = accountIds.slice(102).map(() => randomBytes(32).toString("base64url"));
  const hashes = [...tokens, ...reservationTokens, ...waitlistTokens, ...acceptanceTokens, ...teacherTokens, administratorToken]
    .map((token) => createHash("sha256").update(token).digest("hex"));
  await client.query(`
    insert into public.sessions (user_id, token_hash, expires_at)
    select id, hash, now() + interval '2 hours'
    from unnest($1::bigint[], $2::text[]) as session (id, hash)
  `, [accountIds.slice(0, 20).concat(accountIds.slice(96), teacherIds, administratorId), hashes]);
  await client.query(`
    with policy as (
      insert into public.data_policies (name, version, file_path, hash, is_current)
      values ('Fixture policy', '1', 'fixture', repeat('f', 64), true)
      returning id
    )
    insert into public.policy_acceptances (user_id, data_policy_id)
    select account, policy.id from policy cross join unnest($1::bigint[]) as account
  `, [accountIds.concat(teacherIds, administratorId)]);
  const { rows: [laboratory] } = await client.query(`
    insert into public.laboratories
      (code, name, location, admin_id, max_capacity, daily_reservation_limit, schema_name)
    values ('fixture', 'Laboratorio ficticio', 'Bogotá', $1, 60, 2, 'availability_fixture')
    returning id
  `, [administratorId]);
  const { rows: rules } = await client.query(`
    with activities as (
      insert into availability_fixture.activities (code, name, description)
      values ('machining', 'Mecanizado de prueba', 'Practique el mecanizado de piezas.'),
        ('cutting', 'Corte de prueba', 'Actividad que comparte el laboratorio.'),
        ('pending', 'Práctica con aprobación', 'Actividad ficticia que requiere aprobación.'),
        ('load', 'Actividad de carga', 'Actividad para medir la disponibilidad.'),
        ('group', 'Práctica de grupo de prueba', 'Actividad ficticia para docentes y monitores.'),
        ('acceptance', 'Reserva de prueba', 'Actividad para verificar la confirmación de reservas.')
      returning id, code
    ), rules as (
      insert into availability_fixture.activity_rules
        (activity_id, version, duration, min_participants, max_participants, max_booking_notice_minutes, requires_admin_approval)
      select id, 1, case when code = 'load' then 30 else 60 end, 2,
        case when code = 'cutting' then 60 else 6 end, 20160, code = 'pending'
      from activities
      returning id, activity_id
    )
    select rules.id, activity_id, code
    from rules join activities on activities.id = rules.activity_id
  `);
  const machining = rules.find(({ code }) => code === "machining");
  const cutting = rules.find(({ code }) => code === "cutting");
  const load = rules.find(({ code }) => code === "load");
  const pending = rules.find(({ code }) => code === "pending");
  const group = rules.find(({ code }) => code === "group");
  const acceptance = rules.find(({ code }) => code === "acceptance");
  const { rows: [dates] } = await client.query(`
    select tomorrow::text as first, (date_trunc('week', tomorrow)::date + 7)::text as next,
      (tomorrow + 7)::text as end
    from (select (now() at time zone 'America/Bogota')::date + 1 as tomorrow) clock
  `);
  await client.query(`
    insert into availability_fixture.time_slots (activity_rule_id, date, start_time, end_time, slot_limit)
    values ($1, $3, '21:00', '22:00', 3), ($1, $3, '22:00', '23:00', 3),
      ($1, $4, '21:00', '22:00', 3), ($2, $3, '21:00', '22:00', 3), ($5, $3, '20:00', '21:00', 3)
  `, [machining.id, cutting.id, dates.first, dates.next, pending.id]);
  await client.query(`
    insert into availability_fixture.time_slots (activity_rule_id, date, start_time, end_time, slot_limit)
    values ($1, $2, '19:00', '20:00', 4), ($1, $2, '20:00', '21:00', 4),
      ($1, $3, '19:00', '20:00', 4)
  `, [group.id, dates.first, dates.next]);
  await client.query(`
    insert into availability_fixture.time_slots (activity_rule_id, date, start_time, end_time, slot_limit)
    values ($1, $2, '18:00', '19:00', 3)
  `, [acceptance.id, dates.first]);
  await client.query(`
    insert into availability_fixture.blocks (activity_id, start_date, end_date, reason, status)
    values ($1, ($2::date + time '22:00') at time zone 'America/Bogota',
      ($2::date + time '23:00') at time zone 'America/Bogota', 'Mantenimiento ficticio', 'scheduled')
  `, [machining.activity_id, dates.first]);
  await client.query(`
    insert into availability_fixture.reservations (user_id, time_slot_id, status, registered_attendees)
    select $1, id, 'confirmed', 56
    from availability_fixture.time_slots where activity_rule_id = $2
  `, [accountIds[0], cutting.id]);
  await client.query(`
    with slots as (
      insert into availability_fixture.time_slots (activity_rule_id, date, start_time, end_time, slot_limit)
      select $1, $2::date + (n / 28), time '06:00' + (n % 28) * interval '30 minutes',
        time '06:30' + (n % 28) * interval '30 minutes', 10
      from generate_series(0, 194) n
      returning id
    ), numbered as (
      select id, row_number() over (order by id) as position from slots
    )
    insert into availability_fixture.reservations (user_id, time_slot_id, status, registered_attendees)
    select ($3::bigint[])[(reservation % 96) + 1], numbered.id, 'confirmed', 2
    from generate_series(0, 998) reservation
    join numbered on numbered.position = (reservation % 195) + 1
  `, [load.id, dates.first, accountIds]);
  await client.query("commit");
  await writeFile(output, JSON.stringify({
    laboratoryId: laboratory.id,
    activityId: machining.activity_id,
    pendingActivityId: pending.activity_id,
    groupActivityId: group.activity_id,
    loadActivityId: load.activity_id,
    from: dates.first,
    to: dates.end,
    nextAvailableDate: dates.next,
    tokens,
    reservationTokens,
    waitlistTokens,
    acceptanceTokens,
    acceptanceActivityId: acceptance.activity_id,
    teacherTokens,
    administratorToken,
  }, null, 2), { flag: "wx" });
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
