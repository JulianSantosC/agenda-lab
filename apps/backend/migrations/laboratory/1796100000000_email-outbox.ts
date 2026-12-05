import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

// Transactional outbox for emails.
export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('email_outbox', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        dedupe_key: { type: 'varchar(200)', notNull: true, unique: true },
        event: { type: 'varchar(50)', notNull: true },
        reservation_id: { type: 'bigint' },
        payload: { type: 'jsonb', notNull: true },
        status: { type: 'varchar(20)', notNull: true, default: 'pending' },
        attempts: { type: 'smallint', notNull: true, default: 0 },
        next_attempt_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        locked_until: { type: 'timestamptz' },
        last_error: { type: 'text' },
        sent_at: { type: 'timestamptz' },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('email_outbox', 'fk_email_outbox_reservation_id', {
        foreignKeys: [{
        columns: 'reservation_id',
        references: 'reservations',
        onDelete: 'SET NULL',
        }],
    });

    pgm.addConstraint('email_outbox', 'ck_email_outbox_event', {
        check: "event IN ('confirmed', 'cancelled_by_user', 'cancelled_by_lab')",
    });

    pgm.addConstraint('email_outbox', 'ck_email_outbox_status', {
        check: "status IN ('pending', 'sending', 'sent', 'failed')",
    });

    pgm.createIndex('email_outbox', ['status', 'next_attempt_at'], { unique: false });
    pgm.createIndex('email_outbox', 'reservation_id', { unique: false });

    // set_updated_at() la crea la migración "update-trigger-for-laboratory-schemas".
    pgm.createTrigger('email_outbox', 'trg_email_outbox_updated_at', {
        when: 'BEFORE',
        operation: 'UPDATE',
        level: 'ROW',
        function: 'set_updated_at',
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('email_outbox');
}