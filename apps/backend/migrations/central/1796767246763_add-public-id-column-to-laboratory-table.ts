import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.addColumn('laboratories', {
        public_id: {
            type: 'uuid',
            notNull: true,
            unique: true,
            default: pgm.func('gen_random_uuid()'),
        },
    });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.dropColumn('laboratories', 'public_id');
}
