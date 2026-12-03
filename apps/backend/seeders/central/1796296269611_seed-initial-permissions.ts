import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`
        INSERT INTO public.permissions (code, name, description)
        VALUES
        (
            'identity.profile.read',
            'Consultar perfil',
            'Permite consultar la información del perfil del usuario autenticado.'
        ),
        ON CONFLICT (code) DO NOTHING;
    `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`
        DELETE FROM public.permissions
        WHERE code IN (
        'identity.profile.read',
        );
    `);
}
