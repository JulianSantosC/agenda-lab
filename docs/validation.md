# Validación y evidencias

## Requisitos y casos de prueba

La matriz de RNF contiene metas propuestas. La matriz CP registra los casos como **pendientes de ejecución**. Revisa el caso completo antes de implementar y conserva datos de prueba, condiciones de ejecución y resultado al reportar evidencia. [Matriz RNF](sisinfo/non-functional-requirements.md) · [Matriz CP](sisinfo/test-case-matrix.md)

| Área | Evidencia que se debe obtener |
| --- | --- |
| Autorización y privacidad | Pruebas por sesión, rol, pertenencia, propietario o destinatario según corresponda. Los accesos indebidos se rechazan sin exponer datos ni alterar registros. Usar datos ficticios y auditar consultas personales sin copiar su contenido. RNF-03, RNF-08, RNF-10, RNF-11. |
| Capacidad y reintentos | Repetir el escenario del último cupo en 20 ejecuciones independientes con 20 solicitantes simultáneos. Cubrir reenvíos, pérdida de respuesta, cancelación idempotente, rechazo de solapamientos y coherencia del conteo diario. RNF-04, CP-07 y CP-14. |
| Rendimiento y tiempos | CP-16 mide disponibilidad y confirmación automática por separado, con p95 menor de dos segundos y hasta 1 % de fallos técnicos. CP-26 separa el promedio de confirmación en pantalla menor de diez segundos, el correo en máximo 60 segundos y la revisión humana. |
| Accesibilidad y adaptación | Verificar teclado, foco, etiquetas, errores, contraste y comunicación sin depender del color, en el flujo principal y formularios. Evaluar pantallas de 360 y 1366 píxeles CSS. RNF-02, RNF-06, CP-15. |
| Asistencia | Probar QR, respaldo manual, capturas desconocidas, corrección, inasistencias verificadas y seguimiento. CP-27. |
| Recuperación | Restaurar en un entorno separado y verificar consistencia de usuarios, franjas, reservas y auditoría. RNF-07, CP-17. |

El stack de pruebas definido contempla Jest, Vitest, Supertest y Playwright. Los casos CP describen lo que se debe comprobar y el tipo de evidencia que corresponde. [Arquitectura de software](sisinfo/software-architecture.md) · [Gobernanza y BSC](sisinfo/governance-and-bsc.md)

## HU-13 · Consulta interna de disponibilidad

- El módulo de agenda consulta PostgreSQL en una transacción de lectura. Usa la hora de Bogotá, la versión de reglas más reciente para los asistentes y la anticipación, y el límite de reservas de cada franja. Si se omite el tamaño del grupo, usa el mínimo de la actividad. Calcula el mayor aforo simultáneo durante cada franja y descuenta las reservas y retenciones vigentes. Si el periodo consultado está vacío, devuelve la primera fecha posterior que ya está habilitada para reservar. [Product Backlog `11141121` v52, HU-05 a HU-08 y HU-13](sisinfo/product-backlog.md#hu-13--visualización-de-franjas-horarias-disponibles) · [To-Be `13828167` v4](sisinfo/to-be-diagram.md)
- En PostgreSQL 17 aislado, con un laboratorio ficticio de 60 personas, `npm test` pasó seis pruebas, tres de ellas sobre disponibilidad. Se verificaron el límite de usos de la actividad, los solapamientos con otras actividades, los bloqueos y su levantamiento, las retenciones vigentes y vencidas, la actividad inactiva y la siguiente fecha disponible. Esto cubre la consulta de CP-02 y parte de CP-11. También se verificó que la migración conserva una regla existente y le asigna los valores predeterminados de HU-07, cero minutos de anticipación mínima y siete días de máxima. La compilación completa y `npm run verify:sisinfo` pasaron. [Matriz CP `15073281` v1](sisinfo/test-case-matrix.md) · [Matriz RNF `9764865` v13](sisinfo/non-functional-requirements.md)
- Para repetir la integración, usa una base local desechable vacía llamada `availability_fixture`. Aplica las migraciones centrales en `public` y las de laboratorio en `availability_fixture`. Configura `AVAILABILITY_TEST_DATABASE_URL` con la URL de esa base y ejecuta `npm test`. La suite inserta su propio escenario ficticio.
- Quedan pendientes la ruta HTTP protegida por sesión institucional, política vigente y rol de Estudiante, y la pantalla de franjas conectada al catálogo. La consulta no asigna cupos. Falta revalidarlos en la transacción de reserva de HU-15 y ejecutar CP-02 completo, CP-15 y CP-16. Codex leyó SISINFO, implementó la consulta y su migración y ejecutó las pruebas con datos ficticios. [Mapa de API `28606474` v1](sisinfo/api-map.md) · [Franjas en Figma](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2164-3230)

## Evidencia de prototipo

El reporte RITE documenta seis participantes, dos iteraciones y diez tareas observadas en Figma. La tabla de cambios enlaza problemas, decisiones y ajustes. La evaluación de Nielsen, la auditoría WCAG y el documento de diseño responsivo describen la revisión de interfaz. Usa estas páginas para rastrear decisiones de diseño y el estado de la evidencia del prototipo. [RITE](sisinfo/rite-validation.md) · [Cambios del prototipo](sisinfo/prototype-changes.md) · [Nielsen](sisinfo/nielsen-heuristics.md) · [WCAG](sisinfo/wcag-audit.md) · [Diseño responsivo](sisinfo/responsive-design.md) · [Inventario de componentes](sisinfo/component-inventory.md)
