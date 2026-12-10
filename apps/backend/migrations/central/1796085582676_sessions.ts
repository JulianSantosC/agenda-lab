import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.createTable('sessions', {
        id: {
            type: 'bigint',
            primaryKey: true,
            notNull: true,
            sequenceGenerated: { precedence: 'ALWAYS' },
        },

        user_id: {
            type: 'bigint',
            notNull: true,
            references: 'users',
            onDelete: 'CASCADE',
        },

        // SHA-256 hash of the session identifier.
        token_hash: {
            type: 'varchar(64)',
            notNull: true,
            unique: true,
        },

        // Last time the session was used. (it handles the 30 minutes restriction)
        last_activity_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('now()'),
        },

        // Absolute expiration of the session. (It handles the maximum days restriction)
        expires_at: {
            type: 'timestamptz',
            notNull: true,
        },

        created_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('now()'),
        },

        // Allows session invalidation without deleting its record.
        revoked_at: {
            type: 'timestamptz',
        },
    });

    pgm.addConstraint('sessions', 'ck_sessions_token_hash_sha256', {
        check: "token_hash ~ '^[a-fA-F0-9]{64}$'",
    });

    pgm.createIndex('sessions', 'user_id');

    pgm.createIndex('sessions', 'expires_at', {
        where: 'revoked_at IS NULL',
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropTable('sessions');
}
