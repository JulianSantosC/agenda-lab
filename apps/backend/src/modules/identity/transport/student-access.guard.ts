import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException,
} from "@nestjs/common";
import type { Response } from "express";
import { PolicyAcceptanceRepository } from "../../privacy/persistence/policy-acceptance.repository";
import { RolesRepository } from "../domain/repositories/roles.repository";
import { STUDENT_ROLE_NAME, UserIdentityService } from "../domain/services/user-identity.service";
import type { AuthenticatedRequest } from "./http/guards/session-auth.guard";

@Injectable()
export class StudentAccessGuard implements CanActivate {
  constructor(
    private readonly users: UserIdentityService,
    private readonly roles: RolesRepository,
    private readonly policies: PolicyAcceptanceRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const { auth } = http.getRequest<AuthenticatedRequest>();
    http.getResponse<Response>().setHeader("Cache-Control", "private, no-store");

    if (!auth) throw new UnauthorizedException("Ingrese con su cuenta institucional para continuar.");
    const [user, studentRole] = await Promise.all([
      this.users.getUserById(auth.userId),
      this.roles.findByName(STUDENT_ROLE_NAME),
    ]);
    if (!studentRole || user.role_id !== studentRole.id) {
      throw new ForbiddenException("Esta consulta está disponible para estudiantes.");
    }
    if (!await this.policies.acceptedCurrentPolicy(auth.userId)) {
      throw new ForbiddenException("Debe aceptar la política vigente de tratamiento de datos para continuar.");
    }
    return true;
  }
}
