import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { BaseDeDatos } from "../../infraestructura/base-de-datos/base-de-datos.service";

@ApiTags("Salud")
@Controller("salud")
export class SaludController {
  constructor(private readonly baseDeDatos: BaseDeDatos) {}

  @Get()
  @ApiOkResponse({ schema: { example: { estado: "ok" } } })
  estado() {
    return { estado: "ok" };
  }

  @Get("listo")
  @ApiOkResponse({ schema: { example: { estado: "listo" } } })
  @ApiServiceUnavailableResponse({ description: "PostgreSQL no está disponible." })
  async listo() {
    try {
      await this.baseDeDatos.comprobarConexion();
    } catch {
      throw new ServiceUnavailableException("PostgreSQL no está disponible.");
    }
    return { estado: "listo" };
  }
}
