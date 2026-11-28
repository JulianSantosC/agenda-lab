import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { BaseDeDatos } from "../infraestructura/base-de-datos/base-de-datos.service";

@Injectable()
export class WorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerService.name);
  private timer?: NodeJS.Timeout;
  private conectado?: boolean;

  constructor(private readonly baseDeDatos: BaseDeDatos) {}

  onModuleInit(): void {
    void this.comprobarConexion();
    this.timer = setInterval(() => void this.comprobarConexion(), 30_000);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async comprobarConexion(): Promise<void> {
    let conectado: boolean;
    try {
      await this.baseDeDatos.comprobarConexion();
      conectado = true;
    } catch {
      conectado = false;
    }

    if (this.conectado === conectado) return;

    this.conectado = conectado;
    if (conectado) {
      this.logger.log("Conexión con PostgreSQL disponible.");
    } else {
      this.logger.warn("PostgreSQL no está disponible.");
    }
  }
}
