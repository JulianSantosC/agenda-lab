import { Injectable } from '@nestjs/common';
import { sql, type Transaction } from 'kysely';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import { approvalHoldActive } from '../../scheduling/persistence/booking-times';
import { roleNames, type ManagedRole } from '../domain/entities/managed-user';
import { laboratoryAdministrators } from './laboratory-admin-scope';

type Tx = Transaction<Record<never, never>>;
type Laboratory = { id: string; adminId: string; schema: string; administratorIds: string[] };
type Account = { id: string; publicId: string; fullName: string; email: string; roleName: string };
const accountFields = sql`account.id::text, account.public_id as "publicId", account.full_name as "fullName",
  account.email, role.name as "roleName"`;

@Injectable()
export class ManagedUsersRepository {
  constructor(private readonly database: DatabaseService) {}

  transaction<T>(work: (tx: Tx) => Promise<T>, read = false) {
    return this.database.db.transaction().setIsolationLevel(read ? 'repeatable read' : 'read committed').execute(work);
  }

  async lockAccounts(tx: Tx, actor: string, target: string) {
    await sql`select id from public.users where id = ${actor} or public_id = ${target}
      order by id for no key update`.execute(tx);
  }

  async laboratories(tx: Tx, publicId: string, lock: 'none' | 'local' | 'all') {
    if (lock !== 'none') {
      await sql`select id from public.laboratories
        ${lock === 'local' ? sql`where public_id = ${publicId}` : sql``}
        order by id for no key update`.execute(tx);
    }
    const { rows } = await sql<Laboratory & { publicId: string }>`
      select id::text, public_id as "publicId", admin_id::text as "adminId", schema_name as schema,
        ${laboratoryAdministrators('laboratories')} as "administratorIds"
      from public.laboratories order by id
    `.execute(tx);
    return { all: rows, selected: rows.find((lab) => lab.publicId === publicId) };
  }

  async account(tx: Tx, publicId: string) {
    const { rows: [account] } = await sql<Account>`select ${accountFields} from public.users account
      join public.roles role on role.id = account.role_id where account.public_id = ${publicId} and account.is_active
    `.execute(tx);
    return account;
  }

  async search(tx: Tx, search: string) {
    const { rows } = await sql<Account>`select ${accountFields} from public.users account
      join public.roles role on role.id = account.role_id
      where account.is_active and (
        strpos(lower(account.full_name), lower(${search})) > 0 or strpos(lower(account.email), lower(${search})) > 0
      ) order by lower(account.full_name), account.id
    `.execute(tx);
    return rows;
  }

  async affiliations(tx: Tx, labs: Laboratory[], accounts: Account[]) {
    const assigned = new Map<string, Set<string>>();
    function add(userId: string, laboratoryId: string) {
      const ids = assigned.get(userId) ?? new Set<string>();
      ids.add(laboratoryId);
      assigned.set(userId, ids);
    }
    if (accounts.length === 0) return { assigned, dependentInstructors: new Set<string>() };
    const ids = accounts.map(({ id }) => id);
    const { rows } = await sql<{ userId: string; laboratoryId: string }>`
      select user_id::text as "userId", laboratory_id::text as "laboratoryId" from public.laboratory_staff
      where user_id = any(${ids}::bigint[])
    `.execute(tx);
    for (const row of rows) add(row.userId, row.laboratoryId);
    const accountIds = new Set(ids);
    for (const lab of labs) if (accountIds.has(lab.adminId)) add(lab.adminId, lab.id);

    const instructors = accounts.filter(({ roleName }) => roleName === roleNames.instructor).map(({ id }) => id);
    const dependentInstructors = new Set<string>();
    if (instructors.length === 0) return { assigned, dependentInstructors };
    const { rows: [{ now }] } = await sql<{ now: Date }>`select clock_timestamp() as now`.execute(tx);
    for (const lab of labs) {
      const { rows: responsible } = await sql<{ id: string }>`
        select rule.instructor_id::text as id from ${sql.table(`${lab.schema}.activities`)} activity
        join lateral (
          select instructor_id, requires_instructor_endorsement from ${sql.table(`${lab.schema}.activity_rules`)}
          where activity_id = activity.id order by version desc limit 1
        ) rule on true
        where activity.is_active and rule.requires_instructor_endorsement and rule.instructor_id = any(${instructors}::bigint[])
        union
        select review.recipient_id::text from ${sql.table(`${lab.schema}.requests`)} review
        join ${sql.table(`${lab.schema}.reservations`)} reservation
          on reservation.id = review.reservation_id and reservation.revision = review.reservation_revision
        join ${sql.table(`${lab.schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
        where review.type = 'instructor_endorsement' and review.status = 'on_hold'
          and review.recipient_id = any(${instructors}::bigint[]) and (${approvalHoldActive(lab.schema, now)})
      `.execute(tx);
      for (const { id } of responsible) {
        add(id, lab.id);
        dependentInstructors.add(id);
      }
    }
    return { assigned, dependentInstructors };
  }

  async replacement(tx: Tx, lab: Laboratory, excluded: string) {
    const { rows: [row] } = await sql<{ id: string }>`
      select account.id::text from public.laboratory_staff staff
      join public.users account on account.id = staff.user_id
      join public.roles role on role.id = account.role_id
      where staff.laboratory_id = ${lab.id} and account.id <> ${excluded} and account.is_active
        and role.name in (${roleNames.laboratory_admin}, 'laboratory_admin')
      order by staff.assigned_at, account.id limit 1
    `.execute(tx);
    return row?.id;
  }

  async replacePrimary(tx: Tx, laboratoryId: string, replacement: string) {
    await sql`update public.laboratories set admin_id = ${replacement} where id = ${laboratoryId}`.execute(tx);
  }

  async updateRole(tx: Tx, lab: Laboratory, userId: string, role: ManagedRole) {
    const name = roleNames[role];
    const { numAffectedRows } = await sql`
      update public.users set role_id = configured.id from (
        select id from public.roles where name = ${name}
          or (${role} = 'laboratory_admin' and name = 'laboratory_admin')
        order by (name = ${name}) desc limit 1
      ) configured where users.id = ${userId}
    `.execute(tx);
    if (!numAffectedRows) return false;
    if (role === 'student') {
      await sql`delete from public.laboratory_staff where laboratory_id = ${lab.id} and user_id = ${userId}`.execute(tx);
    } else {
      await sql`insert into public.laboratory_staff (laboratory_id, user_id) values (${lab.id}, ${userId})
        on conflict do nothing`.execute(tx);
    }
    return true;
  }

  async audit(tx: Tx, lab: Laboratory, actor: string, change?: { target: string; previous: ManagedRole; current: ManagedRole }) {
    const detail = change ? { previousRole: change.previous, newRole: change.current } : { scope: 'laboratory_user_search' };
    await sql`
      insert into ${sql.table(`${lab.schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${actor}, ${change ? 'user.role_changed' : 'user.search'}, ${change ? 'user' : 'laboratory'},
        ${change?.target ?? lab.id}, 'success', ${JSON.stringify(detail)}::jsonb, clock_timestamp())
    `.execute(tx);
  }
}
