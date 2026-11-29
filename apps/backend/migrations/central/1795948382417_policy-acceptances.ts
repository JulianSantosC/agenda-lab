import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('policy_acceptances', {
        user_id: { type: 'bigint', notNull: true },
        data_policy_id: { type: 'bigint', notNull: true },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('policy_acceptances', 'pk_policy_acceptances', {
        primaryKey: ['user_id', 'data_policy_id'],
    });

    pgm.addConstraint('policy_acceptances', 'fk_policy_acceptances_user_id', {
        foreignKeys: [{
        columns: 'user_id',
        references: 'users',
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('policy_acceptances', 'fk_policy_acceptances_data_policy_id', {
        foreignKeys: [{
        columns: 'data_policy_id',
        references: 'data_policies',
        onDelete: 'RESTRICT',
        }],
    });

    pgm.createIndex('policy_acceptances', 'data_policy_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('policy_acceptances');
}
