import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('waitlist_entries', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        reservation_id: { type: 'bigint', notNull: true },
        student_id: { type: 'bigint', notNull: true },
        status: { type: 'varchar(50)', notNull: true, default: 'waiting' },
        type: { type: 'varchar(50)', notNull: true },
        accepts_other_slot: { type: 'boolean', notNull: true, default: false },
        notified_at: { type: 'timestamptz' },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('waitlist_entries', 'fk_waitlist_entries_reservation_id', {
        foreignKeys: [{
        columns: 'reservation_id',
        references: 'reservations',
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('waitlist_entries', 'fk_waitlist_entries_student_id', {
        foreignKeys: [{
        columns: 'student_id',
        references: {
            schema: 'public',
            name: 'users',
        },
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('waitlist_entries', 'ck_waitlist_entries_status', {
        check: "status IN ('waiting', 'notified', 'accepted', 'rejected', 'expired', 'cancelled')",
    });

    pgm.addConstraint('waitlist_entries', 'ck_waitlist_entries_type', {
        check: "type IN ('availability', 'incomplete_minimum')",
    });

    pgm.addConstraint('waitlist_entries', 'ck_waitlist_entries_notified_at', {
        check: 'notified_at IS NULL OR notified_at > created_at',
    });

    pgm.createIndex('waitlist_entries', 'reservation_id', { unique: false });
    pgm.createIndex('waitlist_entries', 'student_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('waitlist_entries');
}
