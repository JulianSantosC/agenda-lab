import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

const policyHash = '66e0ce3710738a67f1b7eea33e7ca50e7595075e6b577eccd4667f60663f2053';

export async function up(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`
        INSERT INTO public.data_policies (
            name,
            version,
            file_path,
            hash,
            is_current
        )
        VALUES (
            'Política de Tratamiento de Datos Personales de prueba',
            '0.1',
            '/policies/data-policy-v01.pdf',
            '${policyHash}',
            true
        )
        ON CONFLICT (name, version) DO NOTHING;
    `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    pgm.sql(`
        DELETE FROM public.data_policies
        WHERE name = 'Política de Tratamiento de Datos Personales de prueba'
          AND version = '0.1'
          AND hash = '${policyHash}';
    `);
}
