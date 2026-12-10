import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.createTable("reservation_entry_credentials", {
    fingerprint: { type: "varchar(64)", primaryKey: true },
    laboratory_id: { type: "bigint", notNull: true, references: "laboratories", onDelete: "RESTRICT" },
    reservation_id: { type: "bigint", notNull: true },
    revision: { type: "integer", notNull: true },
  });
  pgm.createIndex("reservation_entry_credentials", ["laboratory_id", "reservation_id"]);
  pgm.sql(`do $$
    declare lab record;
    begin
      for lab in select id, schema_name from laboratories loop
        if to_regclass(format('%I.reservations', lab.schema_name)) is not null then
          execute format('insert into reservation_entry_credentials (fingerprint, laboratory_id, reservation_id, revision)
            select qr_code_hash, $1, id, revision from %I.reservations where qr_code_hash is not null
            on conflict (fingerprint) do nothing', lab.schema_name) using lab.id;
        end if;
      end loop;
    end $$`);
}

export function down(pgm: MigrationBuilder): void {
  pgm.dropTable("reservation_entry_credentials");
}
