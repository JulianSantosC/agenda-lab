import { Injectable } from '@nestjs/common';

import { laboratoryAdminScope } from "../../identity/persistence/laboratory-admin-scope";
import { sql } from 'kysely';
import type { Transaction } from 'kysely';

import { DatabaseService } from '../../../infrastructure/database/database.service';
import type { Laboratory } from '../domain/entities/laboratory.entity';
import { LaboratoryRepository } from '../domain/repositories/laboratory.repository';

import type {
  LaboratorySettingsChange,
  LaboratoryChanges,
  UpdateLaboratoryResult,
  CapacityConflict,
} from '../domain/repositories/laboratory.repository';

import {
  approvalHoldActive,
  laboratoryTimeZone,
} from '../../scheduling/persistence/availability.repository';

// Internal database fields required for transactional operations.
// These fields are never exposed through the API.
interface LaboratoryRecord extends Laboratory {
  id: string;
  schemaName: string;
}

type LabTransaction = Transaction<Record<never, never>>;

@Injectable()
export class KyselyLaboratoryRepository implements LaboratoryRepository {
  constructor(private readonly database: DatabaseService) {}

  async findByLaboratoryAndAdmin(laboratoryPublicId: string, adminUserId: string): Promise<Laboratory | null> {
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
        AND ${laboratoryAdminScope("laboratories", adminUserId)}
    `.execute(this.database.db);

    return result.rows[0] ?? null;
  }

  async findSettingsHistory(laboratoryPublicId: string, adminUserId: string): Promise<LaboratorySettingsChange[] | null> {
    const { rows: [lab] } = await sql<{ schemaName: string }>`
      SELECT schema_name AS "schemaName"
      FROM public.laboratories
      WHERE public_id = ${laboratoryPublicId} AND ${laboratoryAdminScope("laboratories", adminUserId)}
    `.execute(this.database.db);
    if (!lab) return null;

    const { rows } = await sql<LaboratorySettingsChange>`
      SELECT 'CL-' || log.id::text AS version,
             log.created_at AS "changedAt", actor.full_name AS "changedBy", log.detail AS changes
      FROM ${sql.table(`${lab.schemaName}.audit_logs`)} log
      JOIN public.laboratories laboratory ON laboratory.id = log.entity_id
      LEFT JOIN public.users actor ON actor.id = log.user_id
      WHERE laboratory.public_id = ${laboratoryPublicId}
        AND ${laboratoryAdminScope("laboratory", adminUserId)}
        AND log.entity = 'laboratory'
        AND log.action = 'laboratory.updated'
        AND log.result = 'success'
      ORDER BY log.created_at DESC, log.id DESC
      LIMIT 25
    `.execute(this.database.db);
    return rows;
  }

    // Updates laboratory information and records the audit entry
    // within the same database transaction.
    async updateSettings(laboratoryPublicId: string, adminUserId: string, changes: LaboratoryChanges): Promise<UpdateLaboratoryResult> {
        return this.database.db.transaction().execute(
            async (transaction): Promise<UpdateLaboratoryResult> => {
                // FOR NO KEY UPDATE: Locks the laboratory row to prevent concurrent updates by other transactions.
            const result = await sql<LaboratoryRecord>`
                SELECT
                id::text AS id,
                public_id AS "publicId",
                schema_name AS "schemaName",
                name,
                location,
                description,
                max_capacity AS "maxCapacity",
                daily_reservation_limit AS "dailyReservationLimit"
                FROM public.laboratories
                WHERE public_id = ${laboratoryPublicId}
                AND ${laboratoryAdminScope("laboratories", adminUserId)}
                FOR NO KEY UPDATE
            `.execute(transaction);

            const lab = result.rows[0];

            if (!lab) {
                return { status: 'not_found' };
            }

            // Check future occupancy only when capacity decreases.
            if (
                changes.maxCapacity !== undefined &&
                changes.maxCapacity < lab.maxCapacity
            ) {
                const affectedSlots = await this.findCapacityConflicts(
                transaction,
                lab.schemaName,
                lab.maxCapacity,
                changes.maxCapacity,
                );

                if (affectedSlots.length > 0) {
                return {
                    status: 'capacity_conflict',
                    affectedSlots,
                };
                }
            }

            // Keep existing values for omitted PATCH fields.
            const updatedLab: Laboratory = {
                publicId: lab.publicId,
                name: changes.name ?? lab.name,
                location: changes.location ?? lab.location,
                description: changes.description ?? lab.description,
                maxCapacity: changes.maxCapacity ?? lab.maxCapacity,
                dailyReservationLimit: lab.dailyReservationLimit,
            };

            const previous = {
                name: lab.name,
                location: lab.location,
                description: lab.description,
                maxCapacity: lab.maxCapacity,
            };

            const current = {
                name: updatedLab.name,
                location: updatedLab.location,
                description: updatedLab.description,
                maxCapacity: updatedLab.maxCapacity,
            };

            // Avoid unnecessary updates and duplicate audit entries.
            const modifiedFields = (
                Object.keys(previous) as Array<keyof typeof previous>
            ).filter((key) => previous[key] !== current[key]);

            if (modifiedFields.length === 0) {
                return { status: 'saved', laboratory: updatedLab };
            }

            await sql`
                UPDATE public.laboratories
                SET
                name = ${updatedLab.name},
                location = ${updatedLab.location},
                description = ${updatedLab.description},
                max_capacity = ${updatedLab.maxCapacity}
                WHERE id = ${lab.id}
                AND ${laboratoryAdminScope("laboratories", adminUserId)}
            `.execute(transaction);

            // Store only the fields that actually changed.
            const auditDetail = Object.fromEntries(
                modifiedFields.map((key) => [
                key,
                {
                    previous: previous[key],
                    current: current[key],
                },
                ]),
            );

            await sql`
                INSERT INTO ${sql.table(`${lab.schemaName}.audit_logs`)}
                (user_id, action, entity, entity_id, result, detail)
                VALUES (
                ${adminUserId},
                'laboratory.updated',
                'laboratory',
                ${lab.id},
                'success',
                ${JSON.stringify(auditDetail)}::jsonb
                )
            `.execute(transaction);

            return {
                status: 'saved',
                laboratory: updatedLab,
            };
            },
        );
    }

    // Finds future reservation windows where simultaneous occupancy
    // exceeds the proposed laboratory capacity.
    private async findCapacityConflicts(
        transaction: LabTransaction,
        schemaName: string,
        currentCapacity: number,
        proposedCapacity: number,
    ): Promise<CapacityConflict[]> {
    const asOf = new Date();

    const reservations = sql.table(`${schemaName}.reservations`);
    const timeSlots = sql.table(`${schemaName}.time_slots`);

    // TODO: validate this query because it can be slow with many reservations and slots. Consider using a materialized view or caching.
    const result = await sql<{
        startsAt: Date;
        endsAt: Date;
        reservedPeople: number;
    }>`
        WITH occupied AS (
        SELECT
            (
            slot.date + slot.start_time
            ) AT TIME ZONE ${laboratoryTimeZone} AS starts_at,

            (
            slot.date + slot.end_time
            ) AT TIME ZONE ${laboratoryTimeZone} AS ends_at,

            COALESCE(
            reservation.registered_attendees,
            ${currentCapacity}::integer
            ) AS people

        FROM ${reservations} reservation

        INNER JOIN ${timeSlots} slot
            ON slot.id = reservation.time_slot_id

        WHERE (
            slot.date + slot.end_time
        ) AT TIME ZONE ${laboratoryTimeZone} > ${asOf}

        AND (
            reservation.status IN ('confirmed', 'in_progress')
            OR (${approvalHoldActive(schemaName, asOf)})
        )
        ),

        -- Each start increases occupancy and each end decreases it.
        events AS (
        SELECT starts_at AS event_time, people AS delta
        FROM occupied

        UNION ALL

        SELECT ends_at AS event_time, -people AS delta
        FROM occupied
        ),

        -- Combine simultaneous arrivals and departures.
        grouped_events AS (
        SELECT
            event_time,
            SUM(delta) AS change
        FROM events
        GROUP BY event_time
        ),

        -- Calculate occupancy between consecutive events.
        occupancy AS (
        SELECT
            event_time AS starts_at,

            LEAD(event_time) OVER (
            ORDER BY event_time
            ) AS ends_at,

            SUM(change) OVER (
            ORDER BY event_time
            ) AS reserved_people

        FROM grouped_events
        )

        SELECT
        starts_at AS "startsAt",
        ends_at AS "endsAt",
        reserved_people::integer AS "reservedPeople"

        FROM occupancy

        WHERE reserved_people > ${proposedCapacity}
        AND ends_at IS NOT NULL
        AND ends_at > ${asOf}

        ORDER BY starts_at
    `.execute(transaction);

    // Convert PostgreSQL timestamps into ISO 8601 strings.
    return result.rows.map((slot) => ({
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        reservedPeople: slot.reservedPeople,
    }));
    }

}
