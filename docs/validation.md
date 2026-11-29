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

## Evidencia de prototipo

El reporte RITE documenta seis participantes, dos iteraciones y diez tareas observadas en Figma. La tabla de cambios enlaza problemas, decisiones y ajustes. La evaluación de Nielsen, la auditoría WCAG y el documento de diseño responsivo describen la revisión de interfaz. Usa estas páginas para rastrear decisiones de diseño y el estado de la evidencia del prototipo. [RITE](sisinfo/rite-validation.md) · [Cambios del prototipo](sisinfo/prototype-changes.md) · [Nielsen](sisinfo/nielsen-heuristics.md) · [WCAG](sisinfo/wcag-audit.md) · [Diseño responsivo](sisinfo/responsive-design.md) · [Inventario de componentes](sisinfo/component-inventory.md)
