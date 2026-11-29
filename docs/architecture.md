# Arquitectura

## Software y ejecución

La decisión de SISINFO plantea un frontend Next.js con React y TypeScript y un backend NestJS como monolito modular. La API REST y el worker son procesos separados que comparten módulos y reglas de negocio. El worker procesa notificaciones, recordatorios y vencimientos con un outbox transaccional en PostgreSQL.

Dentro de cada módulo, `domain` contiene las reglas y coordina operaciones y transacciones. `transport` valida la entrada y entrega respuestas. `persistence` ejecuta las consultas y escrituras con Kysely y node-postgres. El contrato previsto es OpenAPI. El borde HTTP utiliza DTO, ValidationPipe, class-validator y class-transformer. El stack incluye FullCalendar, bibliotecas web de QR y Docker Compose.

Identidad, privacidad, catálogo, agenda, reservas, revisiones, listas de espera, asistencia, notificaciones, reportes y auditoría tienen responsabilidades diferenciadas. Consulta la matriz de módulos antes de decidir dónde ubicar un cambio. [Arquitectura de software](sisinfo/software-architecture.md) · [Diagrama de arquitectura](sisinfo/diagrams/software-architecture.svg)

## API, datos y autorización

- El mapa de API agrupa rutas propuestas por módulo, con acción y actor autorizado. Al implementar cada contrato, usa la [convención de idioma](agent-workflow.md#convención-de-idioma) para nombrar sus rutas y campos. Para permisos, lee la historia y la matriz de acceso además de la ruta.
- En operaciones protegidas, comprueba sesión, política vigente aceptada cuando corresponda, rol, alcance sobre el laboratorio o recurso, y estado del recurso. Para los avales comprueba el destinatario. Concede a cada actor los datos que requiere su operación.
- Las validaciones se aplican en interfaz, backend y base de datos. Mantén restricciones relacionales, integridad transaccional y referencias de negocio. Una transacción relacionada con una reserva debe poder preservar capacidad, estado y auditoría ante reintentos y solicitudes simultáneas.
- El esquema relacional corregido documenta la persistencia ligera del prototipo. Mantiene una tabla `USUARIO` con atributo de rol, separa `SOLICITUD` y `RESERVA` y asocia la credencial QR con `RESERVA`. El diseño operativo debe respetar las reglas de capacidad y la autorización del backlog. Consulta las [discrepancias del modelo](discrepancies.md).

[Mapa de API](sisinfo/api-map.md) · [Arquitectura de datos final](sisinfo/final-data-architecture.md) · [Modelo relacional](sisinfo/relational-model.md) · [Esquema relacional corregido](sisinfo/corrected-relational-schema.md)

## Operación y recuperación

SISINFO registra alternativas de alojamiento y preguntas sobre ambientes, automatización y mantenimiento. Para uso real, RNF-07 propone respaldo al menos cada 24 horas, RPO de 24 horas y RTO de hasta cuatro horas. RNF-11 fija 12 meses de retención para logs técnicos. La retención de datos personales y auditoría requiere validación institucional. [Infraestructura y Operación](sisinfo/infrastructure-and-operations.md) · [Matriz RNF](sisinfo/non-functional-requirements.md)
