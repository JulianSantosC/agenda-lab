import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('data_policies', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        name: { type: 'varchar(100)', notNull: true },
        file_path: { type: 'text', notNull: true },
        hash: { type: 'varchar(64)', notNull: true, unique: true },
        details: { type: 'text' },
        version: { type: 'text', notNull: true },
        is_current: { type: 'boolean', notNull: true, default: false },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('data_policies', 'ck_data_policies_hash_sha256', {
        check: "hash ~ '^[a-fA-F0-9]{64}$'",
    });

    pgm.addConstraint('data_policies', 'uq_data_policies_name_version', {
        unique: ['name', 'version'],
    });

    pgm.createIndex('data_policies', 'is_current', {
        unique: true,
        where: 'is_current = true',
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('data_policies');
}
