import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('oidc_transactions', {
        // the hash are saved to keep the original values secret (for security purposes), since they are used to validate the authorization response.
        id: {
            type: 'bigserial',
            primaryKey: true,
        },
        state_hash: {
            type: 'varchar(64)',
            notNull: true,
            unique: true,
        },
        nonce: {
            type: 'varchar(255)',
            notNull: true,
        },
        code_verifier: {
            type: 'varchar(128)',
            notNull: true,
        },
        browser_binding_hash: {
            type: 'varchar(64)',
            notNull: true,
        },
        expires_at: {
            type: 'timestamptz',
            notNull: true,
        },
        consumed_at: {
            type: 'timestamptz',
        },
        created_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('now()'),
        },
    });

    pgm.addConstraint(
        'oidc_transactions',
        'ck_oidc_transactions_state_hash_sha256',
        {
            check: "state_hash ~ '^[a-fA-F0-9]{64}$'",
        },
    );

    pgm.addConstraint(
        'oidc_transactions',
        'ck_oidc_transactions_browser_hash_sha256',
        {
            check: "browser_binding_hash ~ '^[a-fA-F0-9]{64}$'",
        },
    );

    pgm.createIndex('oidc_transactions', 'expires_at');
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('oidc_transactions');
}
