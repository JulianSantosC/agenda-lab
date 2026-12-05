import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`
        INSERT INTO public.role_permissions (role_id, permission_id)
        SELECT r.id, p.id
        FROM public.roles r
        CROSS JOIN public.permissions p
        WHERE r.name IN (
        'Estudiante',
        'Docente/Monitor',
        'Administrador del laboratorio'
        )
        AND p.code = 'identity.profile.read'
        ON CONFLICT (role_id, permission_id) DO NOTHING;
    `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`
        DELETE FROM public.role_permissions rp
        USING public.roles r, public.permissions p
        WHERE rp.role_id = r.id
        AND rp.permission_id = p.id
        AND r.name IN (
            'Estudiante',
            'Docente/Monitor',
            'Administrador del laboratorio'
        )
        AND p.code = 'identity.profile.read';
    `);
}
