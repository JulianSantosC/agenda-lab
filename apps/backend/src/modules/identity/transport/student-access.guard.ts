import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException,
} from "@nestjs/common";
import { PolicyAcceptanceRepository } from "../../privacy/persistence/policy-acceptance.repository";
import { SessionRepository } from "../persistence/session.repository";

const sessionCookiePrefix = "agendalab_session=";

@Injectable()
export class StudentAccessGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly policies: PolicyAcceptanceRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { headers, res } = context.switchToHttp().getRequest<{
      headers: { cookie?: string };
      res: { setHeader(name: string, value: string): void };
    }>();
    res.setHeader("Cache-Control", "private, no-store");
    const cookies = headers.cookie?.split(";").map((cookie) => cookie.trim()) ?? [];
    const matches = cookies.filter((cookie) => cookie.startsWith(sessionCookiePrefix));
    const token = matches.length === 1 ? matches[0].slice(sessionCookiePrefix.length) : "";
    const user = /^[A-Za-z0-9_-]{32,256}$/.test(token) ? await this.sessions.refresh(token) : undefined;

    if (!user) throw new UnauthorizedException("Ingrese con su cuenta institucional para continuar.");
    if (user.role !== "student") throw new ForbiddenException("Esta consulta está disponible para estudiantes.");
    if (!await this.policies.acceptedCurrentPolicy(user.userId)) {
      throw new ForbiddenException("Debe aceptar la política vigente de tratamiento de datos para continuar.");
    }
    return true;
  }
}
