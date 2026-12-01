import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";

interface SessionUser {
  userId: string;
  role: string;
}

@Injectable()
export class SessionRepository {
  constructor(private readonly database: DatabaseService) {}

  async refresh(token: string): Promise<SessionUser | undefined> {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const { rows: [user] } = await sql<SessionUser>`
      update public.sessions session
      set last_activity_at = greatest(session.last_activity_at, statement_timestamp())
      from public.users account
      join public.roles role on role.id = account.role_id
      where session.user_id = account.id and account.is_active
        and session.token_hash = ${tokenHash} and session.revoked_at is null
        and session.expires_at > statement_timestamp()
        and session.last_activity_at > statement_timestamp() - interval '30 minutes'
      returning account.id::text as "userId", role.name as role
    `.execute(this.database.db);
    return user;
  }
}
