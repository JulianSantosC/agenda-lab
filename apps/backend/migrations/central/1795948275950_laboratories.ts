import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('laboratories', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        code: { type: 'text', notNull: true, unique: true },
        name: { type: 'text', notNull: true, unique: true },
        description: { type: 'text' },
        location: { type: 'text', notNull: true },
        admin_id: { type: 'bigint', notNull: true },
        max_capacity: { type: 'integer', notNull: true },
        daily_reservation_limit: { type: 'smallint', notNull: true },
        status: { type: 'varchar(30)', notNull: true, default: 'active' },
        schema_name: { type: 'varchar(63)', notNull: true, unique: true },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('laboratories', 'fk_laboratories_admin_id', {
        foreignKeys: [{
        columns: 'admin_id',
        references: 'users',
        onDelete: 'RESTRICT',
        }],
    });

    // TODO: Validate with David
    /*pgm.addConstraint('laboratories', 'ck_laboratories_max_capacity', {
        check: 'max_capacity > 0 AND max_capacity < 100',
    });

    pgm.addConstraint('laboratories', 'ck_laboratories_daily_reservation_limit', {
        check: 'daily_reservation_limit > 0 AND daily_reservation_limit < 10',
    });*/

    pgm.addConstraint('laboratories', 'ck_laboratories_status', {
        check: "status IN ('active', 'maintenance', 'inactive')",
    });

    pgm.addConstraint('laboratories', 'ck_laboratories_schema_name', {
        check: "schema_name ~ '^[a-z][a-z0-9_]{0,62}$'",
    });

    pgm.createIndex('laboratories', 'admin_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('laboratories');
}
