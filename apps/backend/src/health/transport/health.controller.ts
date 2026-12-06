import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { DatabaseService } from "../../infrastructure/database/database.service";
import { Public } from "../../modules/identity/transport/http/decorators/public.decorator";

@ApiTags("Health")
@Public()
@Controller("health")
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOkResponse({ schema: { example: { status: "ok" } } })
  liveness() {
    return { status: "ok" };
  }

  @Get("ready")
  @ApiOkResponse({ schema: { example: { status: "ready" } } })
  @ApiServiceUnavailableResponse({ description: "PostgreSQL is unavailable." })
  async readiness() {
    try {
      await this.database.checkConnection();
    } catch {
      throw new ServiceUnavailableException("PostgreSQL is unavailable.");
    }
    return { status: "ready" };
  }
}
