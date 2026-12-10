# Harness para agentes de IA

## 1. Identificar la fuente

| Si la tarea trata de | Lee primero |
| --- | --- |
| Alcance, roles o comportamiento de una historia | [Product Backlog](sisinfo/product-backlog.md) y [Producto](product.md) |
| Cupo, revisiones, colas o asistencia | [To-Be](sisinfo/to-be-diagram.md) y [Reglas de operación](operations.md) |
| Código, API o persistencia | [Arquitectura](architecture.md), [Mapa de API](sisinfo/api-map.md) y [Arquitectura de datos final](sisinfo/final-data-architecture.md) |
| Diseño o accesibilidad | [DESIGN.md](../DESIGN.md), [Inventario](sisinfo/component-inventory.md), [RITE](sisinfo/rite-validation.md), [Cambios del prototipo](sisinfo/prototype-changes.md) y [WCAG](sisinfo/wcag-audit.md) |
| Criterio medible o evidencia | [Matriz RNF](sisinfo/non-functional-requirements.md), [Matriz CP](sisinfo/test-case-matrix.md) y [Validación](validation.md) |

Usa los identificadores que existen en las fuentes. `search` muestra el texto de la entrada y, para un RNF, los CP que lo citan. [Discrepancias](discrepancies.md) documenta las referencias ausentes y las decisiones abiertas.

```powershell
node tools/sisinfo.mjs search HU-23 HU-51 RNF-04 CP-26
```

## 2. Preparar y ejecutar el cambio

1. Identifica la HU, hallazgo o decisión que justifica el cambio, y los criterios que afectan la tarea. Registra la página de SISINFO, su ID y, cuando esté disponible, la versión o revisión.
2. Para una regla de negocio, señala el módulo, el actor autorizado, los estados afectados y las comprobaciones aplicables. Para un cambio de diseño, señala el flujo y los componentes del sistema de diseño. Guarda una versión con nombre antes de un bloque grande en Figma.
3. Implementa el alcance respaldado. Si las fuentes discrepan y la diferencia cambia permisos, contratos o comportamiento, documenta la pregunta para el equipo. Adjunta evidencia de cómo se reproduce un hallazgo del prototipo en el visor o de qué validación de software se ejecutó.
4. Registra el resultado y sus límites. Declara el uso de IA en el entregable, qué generó o modificó y qué se verificó. [Informe técnico sobre el uso de IA](sisinfo/ai-report.md)

### Cambios de interfaz

1. **Ubica el recorrido.** Registra la HU, RNF, CP o hallazgo, el rol y los enlaces de Figma a las pantallas y componentes de referencia. Revisa las variantes de escritorio y celular y los estados pertinentes, como espera, vacío, validación, éxito o error. Si Figma está inaccesible, usa las capturas y decisiones de SISINFO disponibles y anota qué quedó por verificar en el archivo.
2. **Reutiliza el sistema.** En Figma, parte de instancias de «Diseños globales» y guarda una versión con nombre antes de un bloque grande de edición. En la web, busca en `apps/web` el componente o estilo compartido antes de crear otro. Si falta, implementa el patrón en un componente compartido cuando corresponda y registra el vínculo con Figma. Aplica las reglas y permisos del backend según SISINFO. Si una variante o patrón acordado cambia, actualiza la referencia en [DESIGN.md](../DESIGN.md) con su fuente.
3. **Comprueba el resultado.** En Figma, recorre en el visor las conexiones que cambiaste. En la web, prueba las rutas afectadas con datos ficticios a 360 y 1366 píxeles CSS según CP-15. Revisa desbordamiento, controles visibles, teclado, foco, etiquetas, mensajes de error y contraste. Si el cambio toca el alto contraste, comprueba sus estados y que la preferencia se mantenga al navegar. Usa `npm run test:e2e` para los escenarios automatizados disponibles y conserva evidencia manual de lo demás.
4. **Deja evidencia verificable.** Registra versión o enlace a la pantalla, rol, ancho, estado, resultado observado y capturas cuando apliquen. Indica lo pendiente y qué hizo la IA. Si una discrepancia cambia el comportamiento, los permisos o el alcance, regístrala en [Discrepancias](discrepancies.md) y lleva la decisión al equipo.

### Convención de idioma

- Usa inglés para los nombres de archivos y directorios del repositorio, los identificadores y comentarios de código, las configuraciones y comandos, los nombres de pruebas y los diagnósticos técnicos. Sigue las convenciones del stack, como `kebab-case` en nombres de archivos TypeScript, `PascalCase` para clases, `camelCase` para funciones y `snake_case` en PostgreSQL.
- Define en inglés las rutas, parámetros, campos y valores de los contratos técnicos. Usa en español de Colombia los textos que recibe quien usa AgendaLab, incluidas las etiquetas accesibles, los mensajes de validación y las notificaciones. Conserva `es-CO` como idioma del documento web. Las pruebas pueden citar el texto en español que comprueban.
- Conserva el texto, los nombres propios y los identificadores HU, RNF y CP de SISINFO. Usa nombres en inglés para las rutas de la copia local y actualiza sus enlaces e inventario al mover archivos. Antes de renombrar un identificador técnico con consumidores o datos existentes, comprueba cómo se actualizarán sus referencias y configuraciones.

## 3. Verificar el entregable

```powershell
npm run verify:sisinfo
```

La verificación local comprueba el inventario de fuentes, sus huellas de integridad, los enlaces locales y los identificadores HU, RNF y CP. La evidencia de comportamiento del producto se registra aparte, según los escenarios aplicables de la [matriz CP](sisinfo/test-case-matrix.md).

Para cerrar una tarea, registra las fuentes y criterios usados, los archivos o recorridos revisados, el resultado observado, las comprobaciones pendientes y cualquier decisión del equipo que siga abierta. Para actualizar la copia local, recupera de SISINFO la página o adjunto, actualiza sus metadatos y la huella SHA-256 en [el inventario](sisinfo/inventory.json), revisa las guías afectadas y vuelve a ejecutar la verificación.
