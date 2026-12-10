import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("training_publication_subscriptions", {
    activity_id: { type: "bigint", notNull: true, references: "activities", onDelete: "CASCADE" },
    user_id: { type: "bigint", notNull: true },
  }, { constraints: { primaryKey: ["activity_id", "user_id"] } });
  pgm.addConstraint("training_publication_subscriptions", "fk_training_publication_subscriptions_user", {
    foreignKeys: { columns: "user_id", references: { schema: "public", name: "users" }, onDelete: "CASCADE" },
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("training_publication_subscriptions");
}
