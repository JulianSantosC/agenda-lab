import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';

import { DatabaseService } from '../../../infrastructure/database/database.service';
import type { Laboratory } from '../domain/entities/laboratory.entity';
import { LaboratoryRepository } from '../domain/repositories/laboratory.repository';

@Injectable()
export class KyselyLaboratoryRepository implements LaboratoryRepository {
  constructor(private readonly database: DatabaseService) {}

  async findByLaboratoryAndAdmin(
    laboratoryPublicId: string,
    adminUserId: string,
  ): Promise<Laboratory | null> {
    const result = await sql<Laboratory>`
      SELECT
        public_id AS "publicId",
        name,
        location,
        description,
        max_capacity AS "maxCapacity",
        daily_reservation_limit AS "dailyReservationLimit"
      FROM public.laboratories
      WHERE public_id = ${laboratoryPublicId}
        AND admin_id = ${adminUserId}
    `.execute(this.database.db);

    return result.rows[0] ?? null;
  }
}