import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException,
} from "@nestjs/common";
import type { Response } from "express";
import { PolicyAcceptanceRepository } from "../../privacy/persistence/policy-acceptance.repository";
import { RolesRepository } from "../domain/repositories/roles.repository";
import { INSTRUCTOR_ROLE_NAME, STUDENT_ROLE_NAME, UserIdentityService, type InstitutionalActor } from "../domain/services/user-identity.service";
import type { AuthenticatedRequest } from "./http/guards/session-auth.guard";

export type InstitutionalRequest = AuthenticatedRequest & {
  actor: InstitutionalActor;
};

@Injectable()
export class InstitutionalAccessGuard implements CanActivate {
  constructor(
    private readonly users: UserIdentityService,
    private readonly roles: RolesRepository,
    private readonly policies: PolicyAcceptanceRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<InstitutionalRequest>();
    http.getResponse<Response>().setHeader("Cache-Control", "private, no-store");

    if (!request.auth) throw new UnauthorizedException("Ingrese con su cuenta institucional para continuar.");
    const { userId } = request.auth;
    const user = await this.users.getUserById(userId);
    const role = await this.roles.findById(user.role_id);
    if (!role) throw new ForbiddenException("Su cuenta no tiene un rol válido.");
    this.validateRole(role.name);
    if (!await this.policies.acceptedCurrentPolicy(userId)) {
      throw new ForbiddenException({
        code: "POLICY_ACCEPTANCE_REQUIRED",
        message: "Debe aceptar la política vigente de tratamiento de datos para continuar.",
      });
    }
    request.actor = { userId, role: role.name };
    return true;
  }

  protected validateRole(_role: string): void {}
}

@Injectable()
export class StudentAccessGuard extends InstitutionalAccessGuard {
  protected override validateRole(role: string): void {
    if (role !== STUDENT_ROLE_NAME) {
      throw new ForbiddenException("Esta operación está disponible para estudiantes.");
    }
  }
}

@Injectable()
export class BookingAccessGuard extends InstitutionalAccessGuard {
  protected override validateRole(role: string): void {
    if (role !== STUDENT_ROLE_NAME && role !== INSTRUCTOR_ROLE_NAME) {
      throw new ForbiddenException("Esta operación está disponible para estudiantes, docentes y monitores.");
    }
  }
}

@Injectable()
export class InstructorAccessGuard extends InstitutionalAccessGuard {
  protected override validateRole(role: string): void {
    if (role !== INSTRUCTOR_ROLE_NAME) {
      throw new ForbiddenException("Esta operación está disponible para docentes y monitores.");
    }
  }
}
