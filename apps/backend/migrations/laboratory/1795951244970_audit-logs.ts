import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('audit_logs', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        user_id: { type: 'bigint' },
        source_ip: { type: 'inet' },
        action: { type: 'varchar(100)', notNull: true },
        entity: { type: 'varchar(100)', notNull: true },
        entity_id: { type: 'bigint' },
        result: { type: 'varchar(20)', notNull: true },
        detail: { type: 'jsonb' },
        description: { type: 'text' },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('audit_logs', 'fk_audit_logs_user_id', {
        foreignKeys: [{
        columns: 'user_id',
        references: {
            schema: 'public',
            name: 'users',
        },
        onDelete: 'SET NULL',
        }],
    });

    pgm.addConstraint('audit_logs', 'ck_audit_logs_result', {
        check: "result IN ('success', 'failure')",
    });

    pgm.createIndex('audit_logs', 'user_id', { unique: false });
    pgm.createIndex('audit_logs', 'created_at', { unique: false });
    pgm.createIndex('audit_logs', 'entity', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('audit_logs');
}
