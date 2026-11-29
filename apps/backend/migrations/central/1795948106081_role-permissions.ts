import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('role_permissions', {
        role_id: { type: 'bigint', notNull: true },
        permission_id: { type: 'bigint', notNull: true },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('role_permissions', 'pk_role_permissions', {
        primaryKey: ['role_id', 'permission_id'],
    });

    pgm.addConstraint('role_permissions', 'fk_role_permissions_role_id', {
        foreignKeys: [{
            columns: 'role_id',
            references: 'roles',
            onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('role_permissions', 'fk_role_permissions_permission_id', {
        foreignKeys: [{
            columns: 'permission_id',
            references: 'permissions',
            onDelete: 'RESTRICT',
        }],
    });

    pgm.createIndex('role_permissions', 'permission_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('role_permissions');
}
