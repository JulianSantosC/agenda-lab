# Harness para agentes de IA

## 1. Identificar la fuente

| Si la tarea trata de | Lee primero |
| --- | --- |
| Alcance, roles o comportamiento de una historia | [Product Backlog](sisinfo/product-backlog.md) y [Producto](producto.md) |
| Cupo, revisiones, colas o asistencia | [To-Be](sisinfo/diagrama-to-be.md) y [Reglas de operación](operacion.md) |
| Código, API o persistencia | [Arquitectura](arquitectura.md), [Mapa de API](sisinfo/mapa-api.md) y [Arquitectura de datos final](sisinfo/arquitectura-datos-final.md) |
| Diseño o accesibilidad | [Inventario](sisinfo/inventario-componentes.md), [RITE](sisinfo/validacion-rite.md), [Cambios del prototipo](sisinfo/cambios-prototipo.md) y [WCAG](sisinfo/auditoria-wcag.md) |
| Criterio medible o evidencia | [Matriz RNF](sisinfo/matriz-rnf.md), [Matriz CP](sisinfo/matriz-casos-prueba.md) y [Validación](validacion.md) |

Usa los identificadores que existen en las fuentes. `buscar` muestra el texto de la entrada y, para un RNF, los CP que lo citan. [Discrepancias](discrepancias.md) documenta las referencias ausentes y las decisiones abiertas.

```powershell
node tools/sisinfo.mjs buscar HU-23 HU-51 RNF-04 CP-26
```

## 2. Preparar y ejecutar el cambio

1. Identifica la HU, hallazgo o decisión que justifica el cambio, y los criterios que afectan la tarea. Registra la página de SISINFO, su ID y, cuando esté disponible, la versión o revisión.
2. Para una regla de negocio, señala el módulo, el actor autorizado, los estados afectados y las comprobaciones aplicables. Para un cambio de diseño, señala el flujo y los componentes del sistema de diseño. Guarda una versión con nombre antes de un bloque grande en Figma.
3. Implementa el alcance respaldado. Si las fuentes discrepan y la diferencia cambia permisos, contratos o comportamiento, documenta la pregunta para el equipo. Adjunta evidencia de cómo se reproduce un hallazgo del prototipo en el visor o de qué validación de software se ejecutó.
4. Registra el resultado y sus límites. Declara el uso de IA en el entregable, qué generó o modificó y qué se verificó. [Informe técnico sobre el uso de IA](sisinfo/informe-ia.md)

## 3. Verificar el entregable

```powershell
node tools/sisinfo.mjs verificar
```

La verificación local comprueba el inventario de fuentes, sus huellas de integridad, los enlaces locales y los identificadores HU, RNF y CP. La evidencia de comportamiento del producto se registra aparte, según los escenarios aplicables de la [matriz CP](sisinfo/matriz-casos-prueba.md).

Para cerrar una tarea, registra las fuentes y criterios usados, los archivos o recorridos revisados, el resultado observado, las comprobaciones pendientes y cualquier decisión del equipo que siga abierta. Para actualizar la copia local, recupera de SISINFO la página o adjunto, actualiza sus metadatos y la huella SHA-256 en [el inventario](sisinfo/inventario.json), revisa las guías afectadas y vuelve a ejecutar la verificación.
