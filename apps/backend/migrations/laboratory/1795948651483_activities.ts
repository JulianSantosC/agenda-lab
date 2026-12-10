import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('activities', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        code: { type: 'text', notNull: true, unique: true },
        name: { type: 'text', notNull: true, unique: true },
        description: { type: 'text' },
        additional_note: { type: 'text' },
        type: { type: 'varchar(30)', notNull: true, default: 'normal' },
        is_active: { type: 'boolean', notNull: true, default: true },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('activities', 'ck_activities_type', {
        check: "type IN ('normal', 'training')",
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('activities');
}
