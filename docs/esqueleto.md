# Esqueleto de AgendaLab

## Estructura

| Ruta | Responsabilidad |
| --- | --- |
| `apps/web/src/app` | Aplicación Next.js con React y TypeScript. Incluye la página de arranque adaptable. |
| `apps/backend/src/main.ts` | Entrada HTTP NestJS. Configura la validación global y publica el contrato técnico en `/openapi.json`. |
| `apps/backend/src/worker.ts` | Entrada NestJS sin servidor HTTP. Comprueba la conexión con PostgreSQL al iniciar y cada 30 segundos. |
| `apps/backend/src/modulos` | Los once módulos de negocio de SISINFO, registrados en un módulo compartido por API y worker. Cada módulo incorpora `dominio`, `transporte` y `persistencia` cuando se implementan sus operaciones. |
| `apps/backend/src/infraestructura/base-de-datos` | Conexión compartida por la API y el worker mediante Kysely y node-postgres. Cada proceso administra su propio pool. |
| `compose.yaml` | PostgreSQL 17 en desarrollo, con volumen persistente y comprobación de disponibilidad. |

## Fuentes y decisiones

| Cambio | Fuente |
| --- | --- |
| Monolito modular, procesos separados, conexión PostgreSQL, OpenAPI y validación HTTP | [Arquitectura de software](sisinfo/arquitectura-software.md), ID `20578305`, revisión 1023. [Mapa de API](sisinfo/mapa-api.md), ID `28606474`, revisión 1000. [Arquitectura de datos final](sisinfo/arquitectura-datos-final.md), ID `32997377`, revisión 6781. |
| Instalación local con npm Workspaces, archivo de bloqueo, Compose y guía de arranque | RNF-09 y CP-20. [Matriz RNF](sisinfo/matriz-rnf.md), ID `9764865`. [Matriz CP](sisinfo/matriz-casos-prueba.md), ID `15073281`. |
| Configuración local y respuestas técnicas sin detalles de conexión | RNF-10 y CP-23. Las variables de entorno se guardan en `.env`, excluido del repositorio. Los servicios publicados se enlazan a la interfaz local. |
| Portada mínima con HTML semántico y verificación en Chromium | RNF-02, RNF-06 y CP-15. La portada permite verificar Next.js. La implementación de pantallas de producto parte del [inventario de componentes](sisinfo/inventario-componentes.md), ID `45514762`. |

Las rutas `/salud`, `/salud/listo` y `/openapi.json`, npm Workspaces, las versiones de ejecución y los puertos locales son decisiones técnicas de este esqueleto. El mapa de SISINFO sigue siendo la referencia para los contratos de producto.

## Verificación local

- `npm ci` y `npm run build` completados con Node.js 22.23.1 y npm 10.9.8. La auditoría de npm durante la instalación reportó cero alertas. El manifiesto fija versiones corregidas de `glob` y `minimatch` para las dependencias de las pruebas.
- Jest y Supertest pasaron las tres comprobaciones HTTP de salud y disponibilidad. Playwright comprobó el idioma, el encabezado visible y la ausencia de desbordamiento horizontal en la portada a 360 y 1366 píxeles CSS en Chromium.
- En una instancia aislada de PostgreSQL 17 con Compose, se verificaron la conexión del worker y de la API compilados y la publicación de OpenAPI. Tras detener PostgreSQL, `/salud` respondió 200 y `/salud/listo` respondió 503. También se verificó el arranque de `dev:api` y `dev:worker` con PostgreSQL detenido.
- `npm run verificar:sisinfo` comprobó 31 fuentes, 43 adjuntos, 50 HU, 12 RNF y 28 CP.

## Pendientes

Quedan pendientes los flujos de producto, el esquema operativo y las migraciones, el outbox transaccional y sus consumidores, y la integración con la identidad institucional. Al implementar reservas se debe resolver el modelado de cupo compartido antes de fijar restricciones de unicidad. El alojamiento, las credenciales del piloto y HTTPS se validarán al preparar ese entorno. Los escenarios completos de CP-15, CP-20 y CP-23 se ejecutarán cuando estén disponibles los flujos y el entorno que requieren. [Discrepancias](discrepancias.md) · [Backlog](sisinfo/product-backlog.md)

## Participación de IA

Codex consultó las fuentes de SISINFO, generó el código y la configuración inicial, preparó la guía y ejecutó las comprobaciones del esqueleto. Las pruebas usan datos ficticios.
