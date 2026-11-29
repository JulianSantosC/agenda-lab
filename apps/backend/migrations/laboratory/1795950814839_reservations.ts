import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('reservations', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        user_id: { type: 'bigint', notNull: true },
        time_slot_id: { type: 'bigint', notNull: true },
        type: { type: 'varchar(30)', notNull: true, default: 'normal' },
        status: { type: 'varchar(50)', notNull: true },
        qr_code_hash: { type: 'varchar(64)', unique: true },
        registered_attendees: { type: 'smallint' },
        actual_attendees: { type: 'smallint' },
        cancellation_deadline: { type: 'timestamptz' },
        reschedule_deadline: { type: 'timestamptz' },
        course_group: { type: 'text' },
        training_reservation_id: { type: 'bigint' },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('reservations', 'fk_reservations_user_id', {
        foreignKeys: [{
        columns: 'user_id',
        references: {
            schema: 'public',
            name: 'users',
        },
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('reservations', 'fk_reservations_time_slot_id', {
        foreignKeys: [{
        columns: 'time_slot_id',
        references: 'time_slots',
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('reservations', 'fk_reservations_training_reservation_id', {
        foreignKeys: [{
        columns: 'training_reservation_id',
        references: 'reservations',
        onDelete: 'SET NULL',
        }],
    });

    pgm.addConstraint('reservations', 'ck_reservations_type', {
        check: "type IN ('normal', 'training', 'teaching_practice')",
    });

    pgm.addConstraint('reservations', 'ck_reservations_status', {
        check: "status IN ('pending_training_approval', 'pending_spot_availability', 'cancelled_by_user', 'cancelled_by_lab', 'rejected', 'confirmed', 'in_progress', 'no_show', 'completed')",
    });

    pgm.addConstraint('reservations', 'ck_reservations_qr_code_hash', {
        check: "qr_code_hash IS NULL OR qr_code_hash ~ '^[a-fA-F0-9]{64}$'",
    });

    pgm.addConstraint('reservations', 'ck_reservations_registered_attendees', {
        check: 'registered_attendees IS NULL OR registered_attendees > 0',
    });

    pgm.addConstraint('reservations', 'ck_reservations_actual_attendees', {
        check: 'actual_attendees IS NULL OR actual_attendees >= 0',
    });

    pgm.addConstraint('reservations', 'ck_reservations_actual_vs_registered', {
        check: 'actual_attendees IS NULL OR registered_attendees IS NULL OR actual_attendees <= registered_attendees',
    });

    pgm.createIndex('reservations', 'user_id', { unique: false });
    pgm.createIndex('reservations', 'time_slot_id', { unique: false });
    pgm.createIndex('reservations', 'training_reservation_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('reservations');
}
