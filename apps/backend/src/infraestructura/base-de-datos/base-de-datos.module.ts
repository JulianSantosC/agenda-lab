import { Module } from "@nestjs/common";
import { BaseDeDatos } from "./base-de-datos.service";

@Module({ providers: [BaseDeDatos], exports: [BaseDeDatos] })
export class BaseDeDatosModule {}
