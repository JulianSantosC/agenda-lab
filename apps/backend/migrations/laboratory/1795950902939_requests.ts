import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('requests', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        reservation_id: { type: 'bigint', notNull: true },
        recipient_id: { type: 'bigint' },
        type: { type: 'varchar(50)', notNull: true },
        status: { type: 'varchar(30)', notNull: true, default: 'on_hold' },
        recipient_note: { type: 'text' },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('requests', 'fk_requests_reservation_id', {
        foreignKeys: [{
        columns: 'reservation_id',
        references: 'reservations',
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('requests', 'fk_requests_recipient_id', {
        foreignKeys: [{
        columns: 'recipient_id',
        references: {
            schema: 'public',
            name: 'users',
        },
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('requests', 'ck_requests_type', {
        check: "type IN ('no_show', 'instructor_endorsement', 'admin_approval')",
    });

    pgm.addConstraint('requests', 'ck_requests_status', {
        check: "status IN ('approved', 'on_hold', 'completed')",
    });

    pgm.createIndex('requests', 'reservation_id', { unique: false });
    pgm.createIndex('requests', 'recipient_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('requests');
}
