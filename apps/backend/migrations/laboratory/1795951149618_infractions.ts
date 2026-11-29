import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('infractions', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        reservation_id: { type: 'bigint', notNull: true },
        user_id: { type: 'bigint', notNull: true },
        type: { type: 'varchar(50)', notNull: true },
        description: { type: 'text' },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('infractions', 'fk_infractions_reservation_id', {
        foreignKeys: [{
        columns: 'reservation_id',
        references: 'reservations',
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('infractions', 'fk_infractions_user_id', {
        foreignKeys: [{
        columns: 'user_id',
        references: {
            schema: 'public',
            name: 'users',
        },
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('infractions', 'ck_infractions_type', {
        check: "type IN ('late_cancellation', 'late_reschedule', 'no_show')",
    });

    pgm.createIndex('infractions', 'reservation_id', { unique: false });
    pgm.createIndex('infractions', 'user_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('infractions');
}
