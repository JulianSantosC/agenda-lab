import { Module } from "@nestjs/common";
import { IdentidadModule } from "./identidad/identidad.module";
import { PrivacidadModule } from "./privacidad/privacidad.module";
import { CatalogoModule } from "./catalogo/catalogo.module";
import { AgendaModule } from "./agenda/agenda.module";
import { ReservasModule } from "./reservas/reservas.module";
import { RevisionesModule } from "./revisiones/revisiones.module";
import { ListasDeEsperaModule } from "./listas-de-espera/listas-de-espera.module";
import { AsistenciaModule } from "./asistencia/asistencia.module";
import { NotificacionesModule } from "./notificaciones/notificaciones.module";
import { ReportesModule } from "./reportes/reportes.module";
import { AuditoriaModule } from "./auditoria/auditoria.module";

@Module({
  imports: [
    IdentidadModule,
    PrivacidadModule,
    CatalogoModule,
    AgendaModule,
    ReservasModule,
    RevisionesModule,
    ListasDeEsperaModule,
    AsistenciaModule,
    NotificacionesModule,
    ReportesModule,
    AuditoriaModule,
  ],
})
export class ModulosDeNegocio {}
