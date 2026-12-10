import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('users', {
        id: { type: 'bigint', primaryKey: true, notNull: true, sequenceGenerated: { precedence: 'ALWAYS' } },
        public_id: { type: 'uuid', notNull: true, unique: true },
        full_name: { type: 'text', notNull: true },
        email: { type: 'varchar(255)', notNull: true, unique: true },
        google_id: { type: 'varchar(255)', notNull: true, unique: true },
        last_login: { type: 'timestamptz' },
        photo_url: { type: 'text' },
        is_active: { type: 'boolean', notNull: true, default: true },
        role_id: { type: 'bigint', notNull: true },
        created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
        updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });

    pgm.addConstraint('users', 'fk_users_role_id', {
        foreignKeys: [{
        columns: 'role_id',
        references: 'roles',
        onDelete: 'RESTRICT',
        }],
    });

    pgm.addConstraint('users', 'ck_users_email_unal', {
        check: "lower(email) ~ '^[a-z0-9._%+-]+@unal\\.edu\\.co$'",
    });

    pgm.createIndex('users', 'role_id', { unique: false });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('users');
}
