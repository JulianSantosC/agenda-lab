import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`
        INSERT INTO public.roles (name, description)
        VALUES
        (
            'Estudiante',
            'Usuario que consulta actividades y realiza reservas individuales o para grupos.'
        ),
        (
            'Docente/Monitor',
            'Usuario que realiza reservas grupales y gestiona los avales académicos asignados.'
        ),
        (
            'Administrador del laboratorio',
            'Usuario que administra las actividades, horarios, reservas y operación de su laboratorio autorizado.'
        )
        ON CONFLICT (name) DO NOTHING;
    `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`
        DELETE FROM public.roles
        WHERE name IN (
        'Estudiante',
        'Docente/Monitor',
        'Administrador del laboratorio'
        );
    `);
}
