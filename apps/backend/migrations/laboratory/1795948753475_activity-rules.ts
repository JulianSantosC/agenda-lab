import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('activity_rules', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        activity_id: { type: 'bigint', notNull: true },
        version: { type: 'smallint', notNull: true },
        duration: { type: 'smallint', notNull: true },
        requires_training: { type: 'boolean', notNull: true, default: false },
        provided_equipment: { type: 'text' },
        required_equipment: { type: 'text' },
        min_participants: { type: 'smallint', notNull: true },
        max_participants: { type: 'smallint', notNull: true },
        is_guided: { type: 'boolean', notNull: true, default: false },
        requires_admin_approval: { type: 'boolean', notNull: true, default: false },
        instructor_id: { type: 'bigint' },
        requires_instructor_endorsement: { type: 'boolean', notNull: true, default: false },
        detail: { type: 'text' },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('activity_rules', 'fk_activity_rules_activity_id', {
        foreignKeys: [{
        columns: 'activity_id',
        references: 'activities',
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('activity_rules', 'fk_activity_rules_instructor_id', {
        foreignKeys: [{
        columns: 'instructor_id',
        references: {
            schema: 'public',
            name: 'users',
        },
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('activity_rules', 'uq_activity_rules_activity_version', {
        unique: ['activity_id', 'version'],
    });

    pgm.addConstraint('activity_rules', 'ck_activity_rules_version', {
        check: 'version > 0',
    });

    pgm.addConstraint('activity_rules', 'ck_activity_rules_duration', {
        check: 'duration > 0',
    });

    pgm.addConstraint('activity_rules', 'ck_activity_rules_participants', {
        check: 'min_participants > 0 AND max_participants >= min_participants',
    });

    pgm.createIndex('activity_rules', 'instructor_id', { unique: false });
    pgm.createIndex('activity_rules', 'activity_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('activity_rules');
}
