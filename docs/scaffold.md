# Esqueleto de AgendaLab

## Estructura

| Ruta | Responsabilidad |
| --- | --- |
| `apps/web/src/app` | Aplicación Next.js con React y TypeScript. Incluye la página de arranque adaptable. |
| `apps/backend/src/main.ts` | Entrada HTTP NestJS. Configura la validación global y publica el contrato técnico en `/openapi.json`. |
| `apps/backend/src/worker.ts` | Entrada NestJS sin servidor HTTP. Comprueba la conexión con PostgreSQL al iniciar y cada 30 segundos. |
| `apps/backend/src/modules` | Los once módulos de negocio de SISINFO, registrados en un módulo compartido por API y worker. Cada módulo incorpora `domain`, `transport` y `persistence` cuando se implementan sus operaciones. |
| `apps/backend/src/infrastructure/database` | Conexión compartida por la API y el worker mediante Kysely y node-postgres. Cada proceso administra su propio pool. |
| `compose.yaml` | PostgreSQL 17 en desarrollo, con volumen persistente y comprobación de disponibilidad. |

## Fuentes y decisiones

| Cambio | Fuente |
| --- | --- |
| Monolito modular, procesos separados, conexión PostgreSQL, OpenAPI y validación HTTP | [Arquitectura de software](sisinfo/software-architecture.md), ID `20578305`, revisión 1023. [Mapa de API](sisinfo/api-map.md), ID `28606474`, revisión 1000. [Arquitectura de datos final](sisinfo/final-data-architecture.md), ID `32997377`, revisión 6781. |
| Instalación local con npm Workspaces, archivo de bloqueo, Compose y guía de arranque | RNF-09 y CP-20. [Matriz RNF](sisinfo/non-functional-requirements.md), ID `9764865`. [Matriz CP](sisinfo/test-case-matrix.md), ID `15073281`. |
| Configuración local y respuestas técnicas sin detalles de conexión | RNF-10 y CP-23. Las variables de entorno se guardan en `.env`, excluido del repositorio. Los servicios publicados se enlazan a la interfaz local. |
| Portada mínima con HTML semántico y verificación en Chromium | RNF-02, RNF-06 y CP-15. La portada permite verificar Next.js. La implementación de pantallas de producto parte del [inventario de componentes](sisinfo/component-inventory.md), ID `45514762`. |
| Nombres técnicos en inglés y textos de interfaz en español de Colombia | Solicitud del repositorio del 29 de noviembre de 2026. La [convención de idioma](agent-workflow.md#convención-de-idioma) aplica también a los agentes. |

Las rutas `/health`, `/health/ready` y `/openapi.json`, npm Workspaces, las versiones de ejecución y los puertos locales son decisiones técnicas de este esqueleto. Las comprobaciones de salud usan el campo `status` y las respuestas exitosas incluyen `ok` y `ready`, respectivamente. El mapa de SISINFO sigue siendo la referencia para las acciones y permisos de producto.

## Verificación del esqueleto inicial

- `npm ci` y `npm run build` completados con Node.js 22.23.1 y npm 10.9.8. La auditoría de npm durante la instalación reportó cero alertas. El manifiesto fija versiones corregidas de `glob` y `minimatch` para las dependencias de las pruebas.
- Jest y Supertest pasaron las tres comprobaciones HTTP de salud y disponibilidad. Playwright comprobó el idioma, el encabezado visible y la ausencia de desbordamiento horizontal en la portada a 360 y 1366 píxeles CSS en Chromium.
- En una instancia aislada de PostgreSQL 17 con Compose, se verificaron la conexión del worker y de la API compilados y la publicación de OpenAPI. Tras detener PostgreSQL, la comprobación de vida respondió 200 y la de disponibilidad respondió 503. También se verificó el arranque de `dev:api` y `dev:worker` con PostgreSQL detenido.
- El verificador de SISINFO comprobó 31 fuentes, 43 adjuntos, 50 HU, 12 RNF y 28 CP.

## Verificación de la convención de idioma

- `npm run build` compiló el backend y la web. `npm test` pasó las tres pruebas de salud. Contra la API compilada se verificaron OpenAPI, las respuestas 200 y el 503 de disponibilidad al detener PostgreSQL. El worker compilado arrancó y registró en inglés que PostgreSQL no estaba disponible.
- Playwright comprobó el texto visible de la portada, el idioma `es-CO` y la ausencia de desbordamiento horizontal a 360 y 1366 píxeles CSS en Chromium. Se usó la web compilada en un puerto local temporal.
- En PostgreSQL 17 aislado se ejecutaron las 7 migraciones centrales y las 11 de laboratorio con el nombre nuevo y con el anterior. Una segunda ejecución conservó el historial y un registro ficticio del esquema anterior.
- `npm run verify:sisinfo` validó las huellas y los enlaces de 31 fuentes y 43 adjuntos, y la búsqueda recuperó HU-15, RNF-04 y CP-14. La comparación con Git confirmó que los cambios en las páginas exportadas corresponden a destinos de enlaces locales.

## Pendientes

Quedan pendientes los flujos de producto, la validación del esquema operativo con esos flujos, el outbox transaccional y sus consumidores, y la integración con la identidad institucional. Al implementar reservas se debe resolver el modelado de cupo compartido antes de fijar restricciones de unicidad. El alojamiento, las credenciales del piloto y HTTPS se validarán al preparar ese entorno. Los escenarios completos de CP-15, CP-20 y CP-23 se ejecutarán cuando estén disponibles los flujos y el entorno que requieren. [Discrepancias](discrepancies.md) · [Backlog](sisinfo/product-backlog.md)

## Participación de IA

Codex consultó las fuentes de SISINFO, generó el código y la configuración inicial, preparó la guía y ejecutó las comprobaciones del esqueleto. Las pruebas usan datos ficticios.

Para adoptar la convención de idioma, Codex renombró archivos e identificadores, actualizó las referencias, los contratos técnicos y las instrucciones para agentes, y ejecutó las comprobaciones registradas arriba.
