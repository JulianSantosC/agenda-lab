import {
  BadRequestException, Body, ConflictException, Controller, Get, Header,
  HttpCode, NotFoundException, Post, Req,
} from "@nestjs/common";
import { Public } from "../../identity/transport/http/decorators/public.decorator";
import type { AuthenticatedRequest } from "../../identity/transport/http/guards/session-auth.guard";
import { PolicyAcceptanceRepository } from "../persistence/policy-acceptance.repository";

@Controller()
export class PolicyController {
  constructor(private readonly policies: PolicyAcceptanceRepository) {}

  @Public()
  @Get("privacidad/politica-vigente")
  @Header("Cache-Control", "no-store")
  async current() {
    const policy = await this.policies.currentPolicy();
    if (!policy) throw new NotFoundException("No hay una política vigente publicada.");
    return policy;
  }

  @Get("me/aceptaciones-politica")
  @Header("Cache-Control", "private, no-store")
  async status(@Req() request: AuthenticatedRequest) {
    return { accepted: await this.policies.acceptedCurrentPolicy(request.auth.userId) };
  }

  @Post("me/aceptaciones-politica")
  @HttpCode(204)
  async accept(@Req() request: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    if (body?.accepted !== true || typeof body.policyId !== "string" ||
        typeof body.version !== "string" || !body.version.trim()) {
      throw new BadRequestException("Confirme la aceptación de la versión consultada.");
    }
    if (!await this.policies.acceptCurrentPolicy(request.auth.userId, body.policyId, body.version)) {
      throw new ConflictException("La política cambió. Consulte la versión vigente antes de aceptar.");
    }
  }
}
