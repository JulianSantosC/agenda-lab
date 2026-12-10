import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('notifications', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        user_id: { type: 'bigint', notNull: true },
        message: { type: 'text', notNull: true },
        is_read: { type: 'boolean', notNull: true, default: false },
        request_id: { type: 'bigint' },
        reservation_id: { type: 'bigint' },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('notifications', 'fk_notifications_user_id', {
        foreignKeys: [{
        columns: 'user_id',
        references: {
            schema: 'public',
            name: 'users',
        },
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('notifications', 'fk_notifications_request_id', {
        foreignKeys: [{
        columns: 'request_id',
        references: 'requests',
        onDelete: 'SET NULL',
        }],
    });

    pgm.addConstraint('notifications', 'fk_notifications_reservation_id', {
        foreignKeys: [{
        columns: 'reservation_id',
        references: 'reservations',
        onDelete: 'SET NULL',
        }],
    });

    pgm.createIndex('notifications', 'user_id', { unique: false });
    pgm.createIndex('notifications', 'request_id', { unique: false });
    pgm.createIndex('notifications', 'reservation_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('notifications');
}
