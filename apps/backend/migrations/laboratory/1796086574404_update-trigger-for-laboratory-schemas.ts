import type { ColumnDefinitions, MigrationBuilder } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
    // Tables in laboratory schema that have an updated_at column.
    const tablesWithUpdatedAt = ['activities', 'time_slots', 'reservations', 'requests', 'waitlist_entries', 'notifications', 'follow_up_notes', 'blocks'];

    pgm.createFunction(
        'set_updated_at',
        [],
        {
            returns: 'trigger',
            language: 'plpgsql',
            replace: true,
        },
        `
        BEGIN
            NEW.updated_at = now(); 
            RETURN NEW;
        END;
        `
    );

    for (const table of tablesWithUpdatedAt) {
        pgm.createTrigger(table, `trg_${table}_updated_at`, {
            when: 'BEFORE',
            operation: 'UPDATE',
            level: 'ROW',
            function: 'set_updated_at',
        });
    }
}

export async function down(pgm: MigrationBuilder): Promise<void> {
    const tablesWithUpdatedAt = ['activities', 'time_slots', 'reservations', 'requests', 'waitlist_entries', 'notifications', 'follow_up_notes', 'blocks'];

    for (const table of tablesWithUpdatedAt) {
        pgm.dropTrigger(table, `trg_${table}_updated_at`);
    }

    pgm.dropFunction('set_updated_at', []); 
}
