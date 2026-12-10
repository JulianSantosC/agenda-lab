import type { MigrationBuilder } from 'node-pg-migrate';

export function up(pgm: MigrationBuilder): void {
  pgm.createTable('laboratory_staff', {
    laboratory_id: { type: 'bigint', notNull: true, references: { schema: 'public', name: 'laboratories' }, onDelete: 'CASCADE' },
    user_id: { type: 'bigint', notNull: true, references: { schema: 'public', name: 'users' }, onDelete: 'CASCADE' },
    assigned_at: { type: 'timestamptz', notNull: true, default: pgm.func('clock_timestamp()') },
  });
  pgm.addConstraint('laboratory_staff', 'laboratory_staff_pkey', { primaryKey: ['laboratory_id', 'user_id'] });
  pgm.createIndex('laboratory_staff', 'user_id');
}

export function down(pgm: MigrationBuilder): void {
  pgm.dropTable('laboratory_staff');
}
