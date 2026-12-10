import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.addColumn("follow_up_notes", {
    has_recorded_origins: { type: "boolean", notNull: true, default: false },
  });
  pgm.createIndex("follow_up_notes", "user_id", {
    name: "uq_managed_active_follow_up_note", unique: true,
    where: "has_recorded_origins and remaining_requests > 0",
  });
  pgm.createTable("follow_up_note_infractions", {
    infraction_id: { type: "bigint", primaryKey: true, references: "infractions", onDelete: "RESTRICT" },
    note_id: { type: "bigint", notNull: true, references: "follow_up_notes", onDelete: "RESTRICT" },
  });
  pgm.createIndex("follow_up_note_infractions", "note_id");
  pgm.createIndex("infractions", ["user_id", "created_at", "id"], { name: "ix_infractions_user_chronology" });

  pgm.createTable("follow_up_reservations", {
    reservation_id: { type: "bigint", primaryKey: true, references: "reservations", onDelete: "RESTRICT" },
    note_id: { type: "bigint", notNull: true, references: "follow_up_notes", onDelete: "RESTRICT" },
    decided_request_id: { type: "bigint", unique: true, references: "requests", onDelete: "RESTRICT" },
  });
  pgm.createIndex("follow_up_reservations", "note_id");

  pgm.createTable("no_show_confirmations", {
    reservation_id: { type: "bigint", primaryKey: true, references: "reservations", onDelete: "RESTRICT" },
    infraction_id: { type: "bigint", notNull: true, unique: true, references: "infractions", onDelete: "RESTRICT" },
    revision: { type: "integer", notNull: true, check: "revision >= 0" },
    actual_attendees: { type: "smallint", check: "actual_attendees = 0" },
    confirmed_by: { type: "bigint", notNull: true, references: { schema: "public", name: "users" }, onDelete: "RESTRICT" },
    confirmed_at: { type: "timestamptz", notNull: true },
  });

  // The caller holds the booking owner's lock. Use the same activation logic for the backfill.
  pgm.sql(`
    create function activate_follow_up_note(owner_id bigint, activated_at timestamptz, actor_id bigint)
    returns void language sql set search_path from current as $$
      with origins as materialized (
        select infraction.id
        from infractions infraction
        where infraction.user_id = owner_id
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
    $$;

    select activate_follow_up_note(candidate.user_id, statement_timestamp(), null)
    from (select user_id from infractions group by user_id having count(*) >= 3) candidate;
  `);
}

export function down(pgm: MigrationBuilder): void {
  pgm.sql("drop function activate_follow_up_note(bigint, timestamptz, bigint)");
  pgm.dropTable("no_show_confirmations");
  pgm.dropTable("follow_up_reservations");
  pgm.dropIndex("infractions", ["user_id", "created_at", "id"], { name: "ix_infractions_user_chronology" });
  pgm.dropTable("follow_up_note_infractions");
  pgm.dropIndex("follow_up_notes", "user_id", { name: "uq_managed_active_follow_up_note" });
  pgm.dropColumn("follow_up_notes", "has_recorded_origins");
}
