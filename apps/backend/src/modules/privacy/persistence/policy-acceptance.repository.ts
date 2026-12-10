import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";

@Injectable()
export class PolicyAcceptanceRepository {
  constructor(private readonly database: DatabaseService) {}

  async currentPolicy() {
    const { rows } = await sql<{ id: string; name: string; version: string; documentPath: string }>`
      select id::text, name, version, file_path as "documentPath"
      from public.data_policies where is_current
    `.execute(this.database.db);
    return rows[0];
  }

  async acceptCurrentPolicy(userId: string, policyId: string, version: string): Promise<boolean> {
    return this.database.db.transaction().execute(async (transaction) => {
      // Serialize retries by this user and hold the displayed policy current until commit.
      await sql`select pg_advisory_xact_lock(${userId}::bigint)`.execute(transaction);
      const { rows } = await sql`
        select id from public.data_policies
        where id::text = ${policyId} and version = ${version} and is_current for share
      `.execute(transaction);
      if (!rows.length) return false;
      await sql`
        insert into public.policy_acceptances (user_id, data_policy_id)
        select ${userId}::bigint, ${policyId}::bigint
        where not exists (
          select 1 from public.policy_acceptances
          where user_id = ${userId} and data_policy_id = ${policyId}
        )
      `.execute(transaction);
      return true;
    });
  }

  async acceptedCurrentPolicy(userId: string): Promise<boolean> {
    const { rows: [result] } = await sql<{ accepted: boolean }>`
      select exists (
        select 1
        from public.data_policies policy
        join public.policy_acceptances acceptance on acceptance.data_policy_id = policy.id
        where policy.is_current and acceptance.user_id = ${userId}
      ) as accepted
    `.execute(this.database.db);
    return result.accepted;
  }
}
