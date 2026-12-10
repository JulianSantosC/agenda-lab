# Diseño de AgendaLab

AgendaLab usa la identidad de la Universidad Nacional de Colombia y de su Facultad de Ingeniería para consultar actividades, reservar franjas y gestionar el ingreso al laboratorio. Cada pantalla destaca su tarea principal y muestra la información que la persona necesita antes de decidir. [Evaluación de Nielsen](docs/sisinfo/nielsen-heuristics.md) · [Validación RITE](docs/sisinfo/rite-validation.md)

## Fuentes

| Para decidir | Consulta |
| --- | --- |
| Colores, tipografía y componentes maestros | [Diseños globales en Figma](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=0-1) · [Fundamentos](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=11-517) |
| Composición, estados visuales y ejemplos por rol | [Wireframes en Figma](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2002-340) · [Inventario de componentes en Figma](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2261-8589) |
| Alcance, permisos, plazos y validaciones | [Product Backlog](docs/sisinfo/product-backlog.md) · [To-Be](docs/sisinfo/to-be-diagram.md) · [Discrepancias](docs/discrepancies.md) |
| Adaptación, accesibilidad y decisiones de las pruebas | [Diseño responsivo](docs/sisinfo/responsive-design.md) · [Cambios del prototipo](docs/sisinfo/prototype-changes.md) · [Auditoría WCAG](docs/sisinfo/wcag-audit.md) · [RNF](docs/sisinfo/non-functional-requirements.md) · [Casos de prueba](docs/sisinfo/test-case-matrix.md) |

Lee los criterios de aceptación de la HU antes de usar el wireframe. Si el comportamiento ilustrado difiere de SISINFO, registra la diferencia y consulta al equipo si afecta el alcance, los permisos o una transición. [Flujo de trabajo](docs/agent-workflow.md#cambios-de-interfaz)

## Fundamentos visuales

### Color e identidad

| Uso | Valor y aplicación |
| --- | --- |
| Identidad, enlaces y navegación activa | Verde azulado oscuro `#066B60`. Encabezado y pie con texto blanco. Usa el verde oscuro para enlaces sobre blanco o gris claro. |
| Acción principal | Fondo `#088577` con texto blanco (4,53:1 según la auditoría). En `hover`, usa `#066B60`. Para la acción secundaria, usa borde y texto `#066B60` sobre blanco. |
| Selección | `#E6F2F0` como fondo claro, acompañado de borde, texto o indicador de selección. |
| Texto y superficies | Texto principal `#222222`, secundario `#5C6170`, fondo general `#F1F1F1` y superficies `#FFFFFF`. Usa `#747775` para bordes de campo y `#D9D9D9` para divisores o fondos deshabilitados. |
| Información, foco y franja | Azul oscuro `#192950` para información y anillo de foco. Franja decorativa verde azulado, lima `#AFC931` y azul oscuro. El lima se reserva para elementos decorativos. |
| Éxito | `#1B6B3A` sobre `#E6F4EA`. |
| Aviso | `#8A6100` sobre `#FFF6DB`. |
| Error | `#A61B30` sobre `#FDECEE`. |
| Información | `#192950` sobre `#E8EEF7`. |
| Alto contraste | Fondo negro `#000000`, texto y bordes blancos `#FFFFFF`. Acción destacada en amarillo `#FFE14D`, con texto negro sobre rellenos amarillos. |

Usa el escudo oficial en verde sobre el medallón blanco, el logo AgendaLab y el pie verde institucional. Conserva los íconos del sistema y la franja tricolor bajo la introducción cuando la pantalla de referencia la use. Para el destino del escudo, consulta la diferencia registrada. [Encabezado](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=10-33) · [Pie](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=10-42) · [Auditoría WCAG](docs/sisinfo/wcag-audit.md) · [Discrepancias](docs/discrepancies.md)

### Tipografía

**Ancizar Sans** es la familia institucional del archivo. Usa la jerarquía siguiente como referencia visual y conserva la lectura al ampliar el texto. Para contenido necesario para completar la tarea, usa como base `16/24` y revisa los estilos compactos y los interlineados señalados por la auditoría antes de trasladarlos a la web. Los avisos destacados usan título de 18 px y descripción de 16 px. [Fundamentos](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=11-517) · [Auditoría WCAG](docs/sisinfo/wcag-audit.md) · [Cambios del prototipo, hallazgo 7](docs/sisinfo/prototype-changes.md#31-identidad-estructura-y-accesibilidad)

| Estilo en Figma | Tamaño / interlineado (px) | Peso |
| --- | --- | --- |
| Display | 32 / 40 | 700 |
| H1 escritorio | 24 / 32 | 700 |
| H1 celular | 22 / 28 | 700 |
| H2 | 20 / 28 | 600 |
| Body / Body-strong | 16 / 24 | 400 / 600 |
| Small | 14 / 20 | 400 |
| Caption | 12 / 16 | 400 |

### Composición y adaptación

- En el catálogo de escritorio, el encabezado mide 80 px, el contenido tiene 64 px de margen lateral y la cuadrícula tiene tres columnas separadas por 24 px. La navegación de estudiante es horizontal bajo el encabezado. Administración usa una barra lateral. [Catálogo de escritorio](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2164-2383) · [Administración de escritorio](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2169-11519)
- A 360 px, el catálogo usa un encabezado de 64 px, márgenes laterales de 16 px, una columna y separación de 16 px entre tarjetas. La barra inferior de los roles permanece fija y combina íconos con etiquetas cortas. Al final del contenido, reserva espacio para la barra y el área segura del dispositivo. Mantén nombres accesibles en los controles del encabezado que muestran solo el ícono. [Catálogo de celular](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2164-2628) · [Barra inferior](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2169-3203)
- En celular, apila las franjas del día seleccionado, los campos de administración y el detalle de reserva. Deja espacio para los botones de la reserva y conserva el tamaño legible y escaneable del QR. Los anchos de 360 y 1366 px son puntos de verificación de RNF-02 y CP-15. Ajusta las composiciones de forma fluida entre ambos. [Franjas en celular](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2164-3230) · [Detalle con QR en celular](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2169-5644) · [Diseño responsivo](docs/sisinfo/responsive-design.md)

## Componentes y estados

Usa los componentes maestros de «Diseños globales» y las composiciones del inventario. En React, reutiliza las implementaciones compartidas disponibles y compón sobre ellas las tarjetas y vistas de dominio. Al introducir un componente compartido, usa nombres técnicos en inglés y centraliza los valores semánticos de tema en los estilos compartidos. El frontend actual tiene una página inicial y estilos de arranque. Los nombres de la tabla orientan la implementación. [Inventario de componentes](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2261-8589) · [Estilos actuales](apps/web/src/app/globals.css)

| Patrón | Aplicación |
| --- | --- |
| `Button`, `IconButton`, ingreso institucional | Variantes primaria, secundaria y de texto. Revisa reposo, `hover`, foco, deshabilitado y carga según corresponda. El botón base usa 48 px de alto, radio de 4 px y separación de 8 px entre ícono y texto. Mantén 48 × 48 px de área táctil como objetivo del diseño. El ingreso usa «Ingresar con cuenta institucional». [Botón](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=9-62) |
| `Card`, `Badge`, `Chip` | Tarjetas blancas con radio de 4 px y sombra `0 2px 8px` en negro al 8 % en la tarjeta base. Usa etiquetas de estado con texto y apoyo visual. Los chips seleccionables de días distinguen reposo, selección y deshabilitado. [Tarjeta](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=10-47) · [Etiqueta](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2085-704) · [Chip de día](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2085-718) |
| Campos y selectores | Etiqueta visible, ayuda con el formato o límite, control y mensaje asociado cuando haya error. Conserva el valor ingresado al corregir. Usa las variantes de línea, multilínea y selector, la opción Sí/No y el selector numérico donde correspondan. [Campo](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2085-682) · [Selector numérico](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2210-16391) |
| Alertas, espera y diálogo | Usa alertas de éxito, información, aviso y error con título, texto y el siguiente paso pertinente. Muestra errores de formulario al inicio y junto al campo cuando corresponda. Da retroalimentación durante el envío y muestra el resultado cuando el servidor lo confirme. En acciones con consecuencias, presenta un resumen y una confirmación explícita. [Alerta](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=9-107) · [Confirmar reserva](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2305-9402) |
| Navegación y panel de accesibilidad | Comparte encabezado, pie y navegación según el rol. Mantén el indicador de ubicación visible y disponible para tecnologías de asistencia. «Alto contraste» tiene acceso directo en el encabezado y aparece primero en el panel. Verifica la preferencia al navegar y volver a abrir la aplicación en el mismo dispositivo. [Panel de accesibilidad](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2190-14916) · [Alto contraste en administración](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2309-9946) |

## Recorridos de referencia

| Recorrido | Qué conservar |
| --- | --- |
| Ingreso institucional · HU-01 | Acción de Google, validación en curso y mensajes diferenciados para dominio no permitido, correo sin verificar o error de ingreso. [Ingreso en escritorio](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2002-341) · [Ingreso en celular](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2002-399) |
| Estudiante · HU-10, HU-13, HU-15 | Expón capacitación y tipo de aprobación antes de reservar. Separa «Lo que proporciona el laboratorio» de «Lo que debe traer usted». Explica «1 cupo = 1 persona». Distingue la confirmación con referencia de la solicitud pendiente y ofrece el siguiente paso si no hay franjas. [Detalle de actividad](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2164-2769) · [Reserva confirmada](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2164-3970) · [Solicitud pendiente](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2164-4209) |
| Franjas para estudiantes · HU-27 | En actividades con lista de espera, explica junto a la cantidad si falta completar el mínimo o si el grupo supera el cupo de esa semana. Mantén la acción de consulta en el mismo lugar al cambiar su texto. Cada franja abre el formulario correspondiente y muestra su acción, el motivo de espera o los cupos que quedan. [Franjas de referencia](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2164-3230) · [Hallazgo y pruebas](docs/validation.md#hu-24-y-hu-27--límite-diario-y-listas-de-espera) |
| Mis reservas · HU-16, HU-17, HU-18, HU-35 | Distingue próximas y pasadas, muestra estado y plazos, y avisa antes de confirmar una cancelación tardía. Explica para qué sirve la referencia. Muestra un QR por reserva confirmada y explica su reemplazo al reprogramar. Consulta HU-18 para el caso tardío. [Mis reservas](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2169-4506) · [Cancelación tardía](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2169-7642) · [Detalle con QR](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2169-5334) |
| Administración · HU-05, HU-06, HU-08, HU-23, HU-36, HU-37 | «Ingreso y asistencia» abre en «Asistencia de la franja», con acceso al escáner y al registro manual. Presenta el motivo de un rechazo y confirma la decisión tomada. En horarios, explica días → bloque horario → franjas y permite editar los bloques antes de la vista previa. [Asistencia](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2169-11519) · [Registro manual confirmado](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2296-10874) · [Horarios](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2087-3036) · [Rechazo](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2296-11386) |
| Solicitudes · HU-26 | Identifica las solicitudes asignadas con «Revisión por seguimiento» y muestra las revisiones pendientes. En «Resueltas», indica el efecto de la revisión y abre la nota del ciclo correspondiente. Reutiliza la etiqueta de estado y el diálogo de nota. [Solicitudes en Figma](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2169-9371) · [HU-26](docs/sisinfo/product-backlog.md#hu-26--revisar-las-siguientes-tres-reservas-de-un-usuario-con-nota) |
| Agenda · HU-19 | Agrupa las reservas por franja. Destaca «Reprogramar» y deja la cancelación como acción secundaria. Presenta ambas franjas y la causa antes de confirmar una reprogramación. En la cancelación, pide el motivo y explica que se le comunicará a la persona responsable. [Agenda diaria](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2621-14523) · [Reprogramar desde la agenda](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2621-15587) |
| Docente o monitor · HU-20, HU-21, HU-51 | «Avales» muestra las solicitudes dirigidas a la persona y el estado de cada revisión. Verifica en la HU el vencimiento y quién puede resolver. En la reserva de grupo, muestra el curso o grupo. «Prácticas» muestra sus reservas y la asistencia registrada según el alcance de HU-21. [Avales](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2482-11236) · [Reserva de grupo](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2482-10678) · [Mis prácticas](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2482-10464) |

## Accesibilidad y lenguaje

- Cumple RNF-06 en el recorrido y los formularios afectados. Asegura contraste de texto de al menos 4,5:1, o 3:1 para texto grande. Usa texto junto a íconos, bordes y colores para comunicar el estado. Revisa los pares de color de cada variante y tema, incluidos foco, selección y errores.
- Usa un orden de teclado que siga la lectura y un enlace «Saltar al contenido principal». Mantén el foco visible y fuera de la zona cubierta por la navegación fija. El diseño usa un anillo de 2 px separado 2 px, con un color legible sobre la superficie. En un diálogo modal, lleva el foco al contenido, mantenlo dentro mientras esté abierto y devuélvelo al control de origen al cerrar.
- Usa etiquetas visibles y asociadas, errores que indiquen cómo corregir el problema y nombres accesibles para controles de ícono. Anuncia resultados de acciones y cambios de estado relevantes. Mantén la referencia de la reserva como texto junto al QR y da al QR un nombre accesible que explique su propósito.
- Escribe en español de Colombia con trato de «usted», conserva `lang="es-CO"` y usa el vocabulario del producto, como «franja», «cupo», «aval» e «ingreso y asistencia». Mantén fechas y horas en formato colombiano, por ejemplo «2:00 – 4:00 p. m.».

[Lineamientos en Figma](https://www.figma.com/design/jXXN6GK7GMo4L1f9k3VLZi/Agenda-Lab?node-id=2190-15449) · [RNF-06](docs/sisinfo/non-functional-requirements.md) · [CP-15](docs/sisinfo/test-case-matrix.md) · [Convención de idioma](docs/agent-workflow.md#convención-de-idioma)

## Registro de revisión

El 29 de noviembre de 2026, Codex revisó las tres páginas de Figma, leyó los estilos y las conexiones de prototipo de una muestra de recorridos y comparó siete capturas con SISINFO. La revisión se apoyó en el inventario `45514762`, el diseño responsivo `43745281`, RITE `45678609`, los cambios `45645835` y la auditoría `38993955` v3. Codex redactó la guía y las instrucciones de trabajo, y comprobó los enlaces locales y los nodos citados. La ejecución interactiva completa de los recorridos y CP-15 quedan por verificar. El ajuste del prototipo para la reprogramación tardía y la decisión sobre el destino del escudo siguen abiertos. [Índice de SISINFO](docs/sisinfo/README.md) · [Discrepancias](docs/discrepancies.md)
