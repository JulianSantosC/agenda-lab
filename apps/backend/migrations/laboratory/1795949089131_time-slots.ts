import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('time_slots', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        activity_rule_id: { type: 'bigint', notNull: true },
        date: { type: 'date', notNull: true },
        start_time: { type: 'time', notNull: true },
        end_time: { type: 'time', notNull: true },
        slot_limit: { type: 'smallint', notNull: true },
        is_active: { type: 'boolean', notNull: true, default: true },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('time_slots', 'fk_time_slots_activity_rule_id', {
        foreignKeys: [{
        columns: 'activity_rule_id',
        references: 'activity_rules',
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('time_slots', 'uq_time_slots_date_start_rule', {
        unique: ['date', 'start_time', 'activity_rule_id'],
    });

    pgm.addConstraint('time_slots', 'ck_time_slots_times', {
        check: 'end_time > start_time',
    });

    pgm.addConstraint('time_slots', 'ck_time_slots_slot_limit', {
        check: 'slot_limit > 0',
    });

    pgm.createIndex('time_slots', 'activity_rule_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('time_slots');
}
