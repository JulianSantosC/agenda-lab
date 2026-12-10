import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('follow_up_notes', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: {precedence: 'ALWAYS' } },
        user_id: { type: 'bigint', notNull: true },
        remaining_requests: { type: 'smallint', notNull: true },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('follow_up_notes', 'fk_follow_up_notes_user_id', {
        foreignKeys: [{
        columns: 'user_id',
        references: {
            schema: 'public',
            name: 'users',
        },
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('follow_up_notes', 'ck_follow_up_notes_remaining_requests', {
        check: 'remaining_requests >= 0 AND remaining_requests < 4',
    });

    pgm.createIndex('follow_up_notes', 'user_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('follow_up_notes');
}
