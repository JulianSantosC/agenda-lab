import { Module } from "@nestjs/common";
import { BaseDeDatosModule } from "./infraestructura/base-de-datos/base-de-datos.module";
import { ModulosDeNegocio } from "./modulos/modulos-de-negocio.module";
import { SaludController } from "./salud/transporte/salud.controller";

@Module({
  imports: [ModulosDeNegocio, BaseDeDatosModule],
  controllers: [SaludController],
})
export class ApiModule {}
