import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { sql } from 'kysely';
import request from 'supertest';
import { DatabaseService } from '../src/infrastructure/database/database.service';
import { UserIdentityService } from '../src/modules/identity/domain/services/user-identity.service';
import { IdentityModule } from '../src/modules/identity/identity.module';
import { LaboratoryModule } from '../src/modules/laboratory/laboratory.module';
import { ReviewsModule } from '../src/modules/reviews/reviews.module';

const databaseUrl = process.env.ROLE_MANAGEMENT_TEST_DATABASE_URL;
const postgres = databaseUrl ? describe : describe.skip;
const origin = 'http://127.0.0.1:3000';

postgres('Laboratory role management with PostgreSQL', () => {
  let db: DatabaseService;
  let app: INestApplication;
  let lab: string;
  let otherLab: string;
  let primary: Account;
  let outside: Account;
  type Account = { id: string; publicId: string; email: string; cookie: string };

  function migrate(...args: string[]) {
    execFileSync(process.execPath, ['../../node_modules/node-pg-migrate/bin/node-pg-migrate.js', ...args], {
      env: { ...process.env, DATABASE_URL: databaseUrl, LABORATORY_SCHEMA: 'role_management_fixture' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
  }

  async function account(fullName: string, role: string, options: { accepted?: boolean; inactive?: boolean; idle?: boolean } = {}): Promise<Account> {
    const publicId = randomUUID();
    const email = `${publicId}@unal.edu.co`;
    const token = randomBytes(32).toString('base64url');
    const { rows: [{ id }] } = await sql<{ id: string }>`
      insert into public.users (public_id, full_name, email, google_sub, role_id, is_active)
      select ${publicId}, ${fullName}, ${email}, ${publicId}, id, ${!options.inactive} from public.roles where name = ${role}
      returning id::text
    `.execute(db.db);
    if (options.accepted !== false) {
      await sql`insert into public.policy_acceptances (user_id, data_policy_id)
        select ${id}, id from public.data_policies where is_current`.execute(db.db);
    }
    await sql`insert into public.sessions (user_id, token_hash, last_activity_at, expires_at)
      values (${id}, ${createHash('sha256').update(token).digest('hex')}, now() - ${options.idle ? 31 : 0} * interval '1 minute',
        now() + interval '1 hour')`.execute(db.db);
    return { id, publicId, email, cookie: `agenda_lab_session=${token}` };
  }

  beforeAll(async () => {
    const location = new URL(databaseUrl!);
    if (!['127.0.0.1', 'localhost'].includes(location.hostname) || !/^\/hu02_integration(?:_\d+)?$/.test(location.pathname)) {
      throw new Error('Use an empty isolated local HU-02 database.');
    }
    const previousDatabase = process.env.DATABASE_URL;
    process.env.DATABASE_URL = databaseUrl;
    db = new DatabaseService();
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;

    const { rows: [state] } = await sql<{ empty: boolean }>`select to_regclass('public.users') is null as empty`.execute(db.db);
    if (!state.empty) throw new Error('Use an empty isolated local HU-02 database.');
    const count = readdirSync('migrations/central').filter((file) => file.endsWith('.ts')).length;
    const central = ['--migrations-dir', 'migrations/central', '--schema', 'public'];
    migrate('up', String(count - 1), ...central);
    await sql`insert into public.roles (name) values ('Estudiante'), ('Docente/Monitor'), ('Administrador del laboratorio')`.execute(db.db);
    await sql`insert into public.data_policies (name, file_path, hash, version, is_current)
      values ('Fixture', '/fixture', repeat('a', 64), '1', true)`.execute(db.db);
    primary = await account('Administradora inicial', 'Administrador del laboratorio');
    outside = await account('Administrador externo', 'Administrador del laboratorio');

    async function laboratory(owner: Account, schema: string) {
      const publicId = randomUUID();
      await sql`insert into public.laboratories (public_id, code, name, location, admin_id, max_capacity, schema_name)
        values (${publicId}, ${schema}, ${schema}, 'Pruebas', ${owner.id}, 60, ${schema})`.execute(db.db);
      return publicId;
    }
    lab = await laboratory(primary, 'role_management_fixture');
    otherLab = await laboratory(outside, 'role_management_other');
    migrate('up', ...central);
    for (const schema of ['role_management_fixture', 'role_management_other']) {
      migrate('up', '--migrations-dir', 'migrations/laboratory', '--schema', schema, '--create-schema', '--no-check-order');
    }

    const previousOrigins = process.env.ALLOWED_ORIGINS;
    process.env.ALLOWED_ORIGINS = origin;
    const module = await Test.createTestingModule({ imports: [IdentityModule, LaboratoryModule, ReviewsModule] })
      .overrideProvider(DatabaseService).useValue(db).compile().finally(() => {
        if (previousOrigins === undefined) delete process.env.ALLOWED_ORIGINS;
        else process.env.ALLOWED_ORIGINS = previousOrigins;
      });
    app = module.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  }, 60_000);

  afterAll(async () => {
    if (app) await app.close();
    else if (db) await db.onApplicationShutdown();
  });

  const path = () => `/laboratories/${lab}/users`;
  function find(actor: Account, search: string, laboratory = lab) {
    return request(app.getHttpServer()).get(`/laboratories/${laboratory}/users`).query({ search }).set('Cookie', actor.cookie);
  }
  function change(actor: Account, target: Account, role: string, expectedRole: string, email = target.email) {
    return request(app.getHttpServer()).patch(`${path()}/${target.publicId}/role`).set('Origin', origin)
      .set('Cookie', actor.cookie).send({ role, expectedRole, email });
  }

  it('uses a scoped search, preserves existing administrators and rejects unauthorized access', async () => {
    const candidate = await account('Persona candidata', 'Estudiante');
    const inactive = await account('Persona inactiva', 'Estudiante', { inactive: true });
    const idle = await account('Sesión inactiva', 'Administrador del laboratorio', { idle: true });
    const unaccepted = await account('Política pendiente', 'Administrador del laboratorio', { accepted: false });
    const instructor = await account('Docente ficticio', 'Docente/Monitor');
    await request(app.getHttpServer()).get(path()).query({ search: 'Persona' }).expect(401);
    await find(candidate, 'Persona').expect(403);
    await find(instructor, 'Persona').expect(403);
    await find(idle, 'Persona').expect(401);
    await find(unaccepted, 'Persona').expect(403);
    await find(primary, 'Persona', otherLab).expect(404);
    await find(primary, '   ').expect(400);
    await find(primary, 'Administradora').expect(200, [
      { publicId: primary.publicId, fullName: 'Administradora inicial', email: primary.email, role: 'laboratory_admin' },
    ]);
    await find(primary, 'Persona candidata').expect(200, []);
    await find(primary, inactive.email).expect(200, []);
    await find(primary, outside.email).expect(200, []);
    await find(primary, candidate.email.toUpperCase()).expect(200, [
      { publicId: candidate.publicId, fullName: 'Persona candidata', email: candidate.email, role: 'student' },
    ]);
    await change(primary, candidate, 'invalid', 'student').expect(400);
    await change(primary, candidate, 'instructor', 'student', primary.email).expect(404);
    await change(primary, outside, 'student', 'laboratory_admin').expect(404);
    const { rows } = await sql`select detail from role_management_fixture.audit_logs where action = 'user.search'`.execute(db.db);
    expect(rows).toHaveLength(5);
    expect(rows.every((row) => JSON.stringify(row) === '{"detail":{"scope":"laboratory_user_search"}}')).toBe(true);
  });

  it('applies each role to the same session, refuses stale edits and preserves one administrator under concurrency', async () => {
    const registration = await app.get(UserIdentityService).resolveUser({
      sub: randomUUID(), email: 'alta-hu02@unal.edu.co', emailVerified: true, photoUrl: null, fullName: 'Alta ficticia',
    });
    expect(registration.isNewUser).toBe(true);
    const { rows: [role] } = await sql<{ name: string }>`select name from public.roles where id = ${registration.user.role_id}`.execute(db.db);
    expect(role.name).toBe('Estudiante');
    const colleague = await account('Segunda administradora', 'Estudiante');
    const me = (user: Account) => request(app.getHttpServer()).get('/auth/me').set('Cookie', user.cookie);
    await change(primary, primary, 'student', 'laboratory_admin').expect(409);
    await change(primary, colleague, 'laboratory_admin', 'student').expect(200);
    await change(primary, colleague, 'laboratory_admin', 'student').expect(200);
    await change(primary, colleague, 'instructor', 'student').expect(409);
    expect((await me(colleague).expect(200)).body.role).toBe('laboratory_admin');
    await request(app.getHttpServer()).get(`/laboratories/${lab}`).set('Cookie', colleague.cookie).expect(200);
    expect((await request(app.getHttpServer()).get('/me/review-laboratories').set('Cookie', colleague.cookie).expect(200)).body)
      .toEqual([expect.objectContaining({ publicId: lab })]);
    const attempts = await Promise.all([
      change(colleague, colleague, 'student', 'laboratory_admin'),
      change(primary, primary, 'student', 'laboratory_admin'),
    ]);
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409]);
    const remaining = attempts[0].status === 409 ? colleague : primary;
    const demoted = remaining === primary ? colleague : primary;
    expect((await me(demoted).expect(200)).body.role).toBe('student');
    await find(demoted, 'Administradora').expect(403);
    const { rows: [owner] } = await sql<{ id: string }>`select admin_id::text as id from public.laboratories where public_id = ${lab}`.execute(db.db);
    expect(owner.id).toBe(remaining.id);
    const { rows: events } = await sql`select detail from role_management_fixture.audit_logs where action = 'user.role_changed' order by id`.execute(db.db);
    expect(events).toEqual([
      { detail: { previousRole: 'student', newRole: 'laboratory_admin' } },
      { detail: { previousRole: 'laboratory_admin', newRole: 'student' } },
    ]);
    await change(remaining, demoted, 'laboratory_admin', 'student').expect(200);
    await sql`update public.users set is_active = false where id = ${remaining.id}`.execute(db.db);
    try {
      await change(demoted, demoted, 'student', 'laboratory_admin').expect(409);
    } finally {
      await sql`update public.users set is_active = true where id = ${remaining.id}`.execute(db.db);
    }
  });

  it('blocks a responsible instructor and rolls back a role change when audit fails', async () => {
    const instructor = await account('Docente responsable', 'Docente/Monitor');
    await sql`with activity as (
      insert into role_management_fixture.activities (code, name) values ('fixture', 'Actividad ficticia') returning id
    ) insert into role_management_fixture.activity_rules
      (activity_id, version, duration, min_participants, max_participants, requires_instructor_endorsement, instructor_id)
      select id, 1, 60, 1, 10, true, ${instructor.id} from activity`.execute(db.db);
    await find(primary, 'Docente responsable').expect(200, [
      { publicId: instructor.publicId, fullName: 'Docente responsable', email: instructor.email, role: 'instructor' },
    ]);
    await change(primary, instructor, 'student', 'instructor').expect(409);

    const candidate = await account('Prueba de reversión', 'Estudiante');
    await sql`update role_management_fixture.activities set is_active = false where code = 'fixture'`.execute(db.db);
    await sql`with slot as (
      insert into role_management_fixture.time_slots (activity_rule_id, date, start_time, end_time, slot_limit)
      select id, current_date + 2, '10:00', '11:00', 5 from role_management_fixture.activity_rules returning id
    ), reservation as (
      insert into role_management_fixture.reservations (user_id, time_slot_id, status, registered_attendees, approval_expires_at)
      select ${candidate.id}, id, 'pending_approval', 2, now() + interval '1 hour' from slot returning id
    ) insert into role_management_fixture.requests (reservation_id, recipient_id, type)
      select id, ${instructor.id}, 'instructor_endorsement' from reservation`.execute(db.db);
    await change(primary, instructor, 'student', 'instructor').expect(409);
    await sql`update role_management_fixture.reservations set approval_expires_at = now() - interval '1 second'`.execute(db.db);
    await change(primary, instructor, 'student', 'instructor').expect(200);

    await sql`alter table role_management_fixture.audit_logs add constraint reject_test_role_event
      check (action <> 'user.role_changed') not valid`.execute(db.db);
    try {
      await change(primary, candidate, 'instructor', 'student').expect(500);
    } finally {
      await sql`alter table role_management_fixture.audit_logs drop constraint reject_test_role_event`.execute(db.db);
    }
    expect((await request(app.getHttpServer()).get('/auth/me').set('Cookie', candidate.cookie).expect(200)).body.role).toBe('student');
    const { rows } = await sql`select user_id from public.laboratory_staff where user_id = ${candidate.id}`.execute(db.db);
    expect(rows).toHaveLength(0);
  });
});
