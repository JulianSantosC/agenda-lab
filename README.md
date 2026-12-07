# AgendaLab

AgendaLab es la plataforma web propuesta para gestionar solicitudes, reservas y asistencia a actividades de laboratorio de la Facultad de Ingeniería de la Universidad Nacional de Colombia. El laboratorio piloto identificado en el reporte RITE es el Laboratorio Integrado de Ingeniería Industrial.

## Entorno local

Se requiere Node.js 22.12 o posterior de la rama 22, o Node.js 24, además de npm 10 o superior y Docker con Compose. Ejecuta los comandos desde la raíz del repositorio.

```powershell
npm ci
Copy-Item .env.example .env
```

Asigna una contraseña de desarrollo a `POSTGRES_PASSWORD` en `.env`. Docker Compose inicia PostgreSQL en el puerto `5432` de la máquina local.

```powershell
docker compose up -d --wait
```

Inicia cada proceso en una terminal separada.

| Proceso | Comando | Comprobación |
| --- | --- | --- |
| Web | `npm run dev:web` | [Inicio](http://localhost:3000) |
| API | `npm run dev:api` | [Salud](http://127.0.0.1:3001/health), [conexión a PostgreSQL](http://127.0.0.1:3001/health/ready) y [OpenAPI](http://127.0.0.1:3001/openapi.json) |
| Worker | `npm run dev:worker` | Registra la disponibilidad de PostgreSQL y procesa el vencimiento de las solicitudes pendientes. |

### Ingreso con Google

Abra la web en `http://localhost:3000` cuando el callback de Google use `localhost`. La web y el callback deben compartir el nombre de host para que el navegador envíe la cookie de inicio de sesión. Mantenga `GOOGLE_REDIRECT_URI` igual a la URI registrada en Google. Si apunta a la API en `http://localhost:3001/auth/google/callback`, configure `AUTH_WEB_ORIGIN=http://localhost:3000` en el entorno de la API. Si apunta a la web, Next reenvía el callback a la API.

Configure `PRIVACY_POLICY_URL` en el entorno del proceso web cuando esté disponible la URL del PDF aprobado.

Detén los procesos con `Ctrl+C`. `docker compose down` detiene PostgreSQL y conserva su volumen. Para ejecutar la compilación, usa `npm run build` y luego `npm run start:web`, `npm run start:api` y `npm run start:worker` en terminales separadas.

Para ejecutar las migraciones, configura `DATABASE_URL` y `LABORATORY_SCHEMA` en `.env`. El esquema de laboratorio debe existir en PostgreSQL. Si reutilizas una base de datos, indica el nombre del esquema existente para conservar sus datos y su historial de migraciones. La plantilla usa `lab_integrated_industrial_engineering` para bases nuevas.

```powershell
npm run migrate:central --workspace @agendalab/backend
npm run migrate:laboratory --workspace @agendalab/backend
```

```powershell
npm test
npm exec -- playwright install chromium
npm run test:e2e
```

La [estructura y el registro de verificación](docs/scaffold.md) describen las decisiones y los puntos pendientes.

## Documentación

| Consulta | Punto de entrada |
| --- | --- |
| Objetivos, actores y alcance | [Producto](docs/product.md) |
| Reservas, avales, listas de espera y asistencia | [Reglas de operación](docs/operations.md) |
| Software, datos, permisos y API | [Arquitectura](docs/architecture.md) |
| Sistema de diseño, componentes y pantallas de Figma | [DESIGN.md](DESIGN.md) |
| Requisitos no funcionales, casos de prueba y evidencia del prototipo | [Validación](docs/validation.md) |
| Diferencias y decisiones abiertas | [Discrepancias de SISINFO](docs/discrepancies.md) |
| Páginas, pizarras y adjuntos de Confluence | [Índice de fuentes](docs/sisinfo/README.md) |
| Trabajo con agentes de IA | [AGENTS.md](AGENTS.md) · [Harness](docs/agent-workflow.md) |

```powershell
npm run verify:sisinfo
node tools/sisinfo.mjs search HU-15 RNF-04 CP-14
```

Los comandos requieren Node.js y consultan la copia local. Las pruebas de producto tienen su propio estado en la [matriz de casos](docs/sisinfo/test-case-matrix.md).
