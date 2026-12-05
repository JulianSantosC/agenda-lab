import "reflect-metadata";
import cookieParser from "cookie-parser";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { ApiModule } from "./api.module";
import { readPort } from "./configuration";

async function bootstrap() {
  const port = readPort("API_PORT", 3001);
  const app = await NestFactory.create(ApiModule);

  // Parse incoming cookies.
  app.use(cookieParser());

  app.enableShutdownHooks();
  app.useGlobalPipes(new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }));

  const options = new DocumentBuilder()
    .setTitle("AgendaLab API")
    .setVersion("0.1.0")
    .addCookieAuth("agenda_lab_session")
    .build();

  SwaggerModule.setup("docs", app, () => SwaggerModule.createDocument(app, options), {
    ui: false,
    raw: ["json"],
    jsonDocumentUrl: "/openapi.json",
  });

  // Read the allowed frontend origins from environment variables.
  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  // CORS validation
  // Allow authorized frontends to send authenticated requests.
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  await app.listen(port, "127.0.0.1");
}

void bootstrap();
