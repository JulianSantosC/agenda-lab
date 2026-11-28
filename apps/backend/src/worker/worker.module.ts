import { Module } from "@nestjs/common";
import { BaseDeDatosModule } from "../infraestructura/base-de-datos/base-de-datos.module";
import { ModulosDeNegocio } from "../modulos/modulos-de-negocio.module";
import { WorkerService } from "./worker.service";

@Module({ imports: [ModulosDeNegocio, BaseDeDatosModule], providers: [WorkerService] })
export class WorkerModule {}
