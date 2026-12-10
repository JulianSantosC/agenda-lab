import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.addColumn("reservations", { attendance_places: { type: "smallint[]" } });
  pgm.addColumn("infractions", { voided_at: { type: "timestamptz" } });
  pgm.addColumn("follow_up_notes", { voided_at: { type: "timestamptz" } });
  pgm.createIndex("audit_logs", ["entity_id", "created_at"], {
    name: "ix_reservation_entry_audit", where: "action = 'attendance.entry_validated' and result = 'success'",
  });
  pgm.sql(`create or replace function activate_follow_up_note(owner_id bigint, activated_at timestamptz, actor_id bigint)
    returns void language sql set search_path from current as $$
      with origins as materialized (
        select infraction.id
        from infractions infraction
        where infraction.user_id = owner_id and infraction.voided_at is null
          and not exists (select 1 from follow_up_notes note
            where note.user_id = owner_id and note.remaining_requests > 0)
          and infraction.created_at > coalesce((select max(note.created_at) from follow_up_notes note
            where note.user_id = owner_id and not note.has_recorded_origins), '-infinity'::timestamptz)
          and not exists (select 1 from follow_up_note_infractions link where link.infraction_id = infraction.id)
        order by infraction.created_at, infraction.id
        limit 3
      ), created as (
        insert into follow_up_notes (user_id, remaining_requests, created_at, updated_at, has_recorded_origins)
        select owner_id, 3, activated_at, activated_at, true
        where (select count(*) from origins) = 3
        returning id
      ), linked as (
        insert into follow_up_note_infractions (note_id, infraction_id)
        select created.id, origins.id from created cross join origins
      ), notified as (
        insert into notifications (user_id, message, created_at)
        select owner_id, 'Se generó una nota de seguimiento por tres incumplimientos. El laboratorio debe revisar tres de sus reservas. Consulte la nota en sus reservas o prácticas.', activated_at
        from created
      )
      insert into audit_logs (user_id, action, entity, entity_id, result, created_at)
      select actor_id, 'follow_up.created', 'follow_up_note', id, 'success', activated_at
      from created;
    $$`);
}

export const down = false;
