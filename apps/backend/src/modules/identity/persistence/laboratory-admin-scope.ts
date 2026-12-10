import { sql } from 'kysely';
import { roleNames } from '../domain/entities/managed-user';

export function laboratoryAdministrators(table: string) {
  return sql<string[]>`array(
    select account.id::text from public.users account join public.roles role on role.id = account.role_id
    where account.is_active and role.name in (${roleNames.laboratory_admin}, 'laboratory_admin') and (
      account.id = ${sql.ref(`${table}.admin_id`)} or exists (
        select 1 from public.laboratory_staff staff
        where staff.laboratory_id = ${sql.ref(`${table}.id`)} and staff.user_id = account.id
      )
    )
  )`;
}

export function laboratoryAdminScope(table: string, userId: string) {
  return sql<boolean>`${userId}::text = any(${laboratoryAdministrators(table)})`;
}
