import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.renameColumn('users', 'google_id', 'google_sub');
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.renameColumn('users', 'google_sub', 'google_id');
}
