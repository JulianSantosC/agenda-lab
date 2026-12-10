import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('blocks', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        activity_id: { type: 'bigint' },
        start_date: { type: 'timestamptz', notNull: true },
        end_date: { type: 'timestamptz', notNull: true },
        reason: { type: 'text', notNull: true },
        status: { type: 'varchar(30)', notNull: true, default: 'scheduled' },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('blocks', 'fk_blocks_activity_id', {
        foreignKeys: [{
        columns: 'activity_id',
        references: 'activities',
        onDelete: 'SET NULL',
        }],
    });

    pgm.addConstraint('blocks', 'ck_blocks_status', {
        check: "status IN ('scheduled', 'in_progress', 'completed', 'cancelled')",
    });

    pgm.addConstraint('blocks', 'ck_blocks_dates', {
        check: 'end_date > start_date',
    });

    pgm.createIndex('blocks', 'activity_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('blocks');
}
