import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";

@Injectable()
export class PolicyAcceptanceRepository {
  constructor(private readonly database: DatabaseService) {}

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
