# Informe técnico sobre el uso de IA para el prototipado

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/46858247/Informe+t+cnico+sobre+el+uso+de+IA+para+el+prototipado) · ID `46858247` · versión 1 · 2026-11-18

|  |
| --- |
|  |


**AGENDALAB **

# 1. Uso de la IA

|  |  |  |  |
| --- | --- | --- | --- |
| **7**ciclos documentados | **11**elementos sin HU revisados por el equipo | **36**hallazgos de usuarios trazados | **1.932**interacciones verificadas |

El prototipo de AgendaLab se construyó en Figma con Claude, el asistente de IA de Anthropic, conectado al archivo de diseño y a Jira. La IA hizo el trabajo de volumen: dibujar pantallas, conectar flujos, aplicar cambios en lote y redactar la documentación. El equipo definió qué construir, revisó cada resultado contra las historias de usuario y las pruebas, y corrigió lo que la IA propuso sin respaldo en el negocio.

Este informe reúne, en un solo lugar, lo que cada documento del hito declaró por separado sobre el uso de IA, y lo ordena con la estructura pedida: qué se le pidió a la IA, qué entregó y qué cambió el equipo.  
El desarrollo de este informe fue redacto con ayuda de la IA también, pero su contenido fue revisado, validado y corregido por los miembros del equipo.

# 2. Herramientas y el por qué de estas


|  |  |  |
| --- | --- | --- |
| **Herramienta** | **Para qué se usó** | **Cómo se conectó** |
| Claude (Anthropic) | Diseñar y editar pantallas, conectar interacciones, auditar enlaces, redactar documentos. | Asistente principal del equipo, en conversaciones con el historial del proyecto. |
| Figma | Archivo «Agenda Lab»: sistema de diseño (página 1), wireframes y prototipo (página 2), inventario de componentes (página 3). | API de complementos de Figma desde el navegador para crear y editar nodos; servidor MCP de Figma para capturas y metadatos. |
| Jira | Historias de usuario, escenarios de aceptación y tareas del hito. La mayoría de los entregables del hito 2 fueron desarrollados en documentos de Confluence. | Servidor MCP de Atlassian: lectura de HU y entregables del hito 2. |
| Word | Algunos entregables editables del hito 2 no fueron desarrollados directamente en documentos/páginas de Confluence, sino que fueron desarrollados, validados y corregidos por fuera, utilizando Word, y luego se importaron a las páginas de Jira. Por esto hay una única versión del documento en Jira. | Generados con ayuda de Claude, revisados y corregidos por completo, por el equipo antes de subirlos. |

**¿Por qué no Galileo AI o Uizard? **Ambas generan pantallas nuevas a partir de una descripción. El equipo ya tenía un sistema de diseño propio con la identidad de la UNAL y de la Facultad, y necesitaba que la IA trabajara dentro de él: reutilizar los componentes, respetar los escenarios de Jira y modificar pantallas existentes después de cada prueba. Un generador de pantallas sueltas habría producido un diseño genérico, justo el nivel insuficiente de la rúbrica.

# 3. Reglas que el equipo fijó para trabajar con la IA

- **El equipo decide, la IA ejecuta. **Las reglas de negocio (unidad de cupo, aprobaciones, roles, excepciones) salieron de discusiones del equipo y de las pruebas, nunca de una propuesta de la IA.
- **Todo cambio tiene un origen. **Cada ajuste se asocia a una HU, a un hallazgo de prueba o a una decisión registrada.
- **Respaldo antes de cada bloque. **Antes de cambios grandes se guardó una versión con nombre en Figma, para poder comparar o volver atrás.
- **Componentes del sistema, no estilos sueltos. **La IA debía usar los botones, campos y alertas de la página de diseños globales.
- **Verificar en el visor, no solo en el lienzo. **Cada flujo se recorrió en el modo presentación y se auditaron por código los enlaces rotos y las pantallas sin salida.
- **Declarar el uso de IA. **Cada entregable incluye su propia sección de uso de IA, sin ocultar lo que hizo la herramienta.

# 4. Cronología

|  |  |  |  |
| --- | --- | --- | --- |
| **Fecha** | **Momento** | **Uso de la IA** | **Evidencia** |
| 2-3 nov | Wireframes del Sprint 2 | Primeras 42 pantallas (HU-01, 05, 06 y 08), sistema de diseño, guía de diseño e informe heurístico. | Figma página 1 y 2; Guía de diseño; SCRUMBAN-74 |
| 4-5 nov | Revisión del docente y nuevas HU | Ajustes de identidad, contraste y menú inferior; flujos de estudiante y laboratorio (HU-10 a 37). | Tareas SCRUMBAN-87 a 110 |
| 7 nov | Control de alcance | Comparación del prototipo contra las HU: 11 elementos sin respaldo directo. | Matriz «Elementos vs HU» |
| 9-13 nov | Pruebas con usuarios | Ninguno: las sesiones las condujo y registró el equipo. | Acta de hallazgos; Reporte RITE |
| 12 nov | Ajustes de la prueba 1 | Integración de las decisiones del equipo y de los hallazgos en Figma. | Versiones «Antes de ajustes post-prueba 1» e «integrados» |
| 17 nov | Roles y docente | Rol único de administrador; 14 pantallas y 4 ventanas del docente o monitor. | Versiones «Roles unificados» y «Rol docente o monitor» |
| 17 nov | Cierre | Auditoría final del prototipo y redacción de los entregables. | Versión «Versión final verificada»; SCRUMBAN-124 a 126 |

# 5. Prompt → resultado → refactorización

*Los prompts de los ciclos 4 a 7 se citan textualmente, con la ortografía normalizada, del historial de la conversación. Los de los ciclos 1 a 3 se presentan como síntesis, porque el registro de esas sesiones conserva los resultados y no siempre la redacción exacta de la solicitud.*

## Ciclo 1 · 2-3 nov · Wireframes del Sprint 2

|  |  |  |
| --- | --- | --- |
| **Prompt** | **Resultado de la IA** | **Refactorización humana** |
| ** SÍNTESIS **Diseñar en Figma los wireframes de HU-01, HU-05, HU-06 y HU-08 para escritorio y celular, a partir de sus escenarios en Jira, aplicando las 10 heurísticas de Nielsen que exige la tarea SCRUMBAN-74 y la identidad visual de la UNAL. | - 42 pantallas (21 de escritorio y 21 de celular). - Sistema de diseño con botones, campos, alertas, chips de día y calendario semanal. - Guía de diseño e informe de evaluación heurística. | - El navy dominaba: el protagonismo pasó a la familia verde de la Facultad. - Chips de días con «X» para miércoles (convención de España): cambiados a Lu, Ma, Mi… - Mensajes de error que no coincidían con los textos de Jira; se agregó el estado «Correo no verificado». - Trato formal de «usted» en todos los textos. |


## Ciclo 2 · 4-5 nov · Observaciones del docente y nuevas HU

|  |  |  |
| --- | --- | --- |
| **Prompt** | **Resultado de la IA** | **Refactorización humana** |
| ** SÍNTESIS **Aplicar las observaciones del docente (identidad institucional, contraste y navegación en celular) y extender el prototipo a las HU-10, 13, 15, 16, 17, 23, 35, 36 y 37. | - Flujos de catálogo, reserva, QR, cancelación, aprobación y asistencia. - Menú inferior fijo en celular y encabezado con escudo. | - El equipo repartió las HU en tareas de Jira (SCRUMBAN-87 a 110) y revisó cada mockup contra sus escenarios. - Contraste de textos y botones ajustado a WCAG 2.1 AA. |


## Ciclo 3 · 7 nov · Control de alcance

|  |  |  |
| --- | --- | --- |
| **Prompt** | **Resultado de la IA** | **Refactorización humana** |
| ** SÍNTESIS **Comparar todo lo que hay en el prototipo con las HU copiadas de Jira e identificar lo que no tiene respaldo. | - Matriz de 11 elementos presentes en el prototipo sin HU directa: 5 funciones nuevas (perfil, ayuda, notificaciones, accesibilidad, reprogramación), 1 contradicción entre HU-16 y HU-17, 3 de identidad y 2 normativos. | - El equipo decidió elemento por elemento: requisitos no funcionales para lo transversal, HU de baja prioridad solo si se van a construir y registro de decisiones para el resto. - Corrección del escenario 4 de la HU-16 en Jira. |


## Ciclo 4 · 12 nov · Hallazgos de la prueba 1

|  |  |  |
| --- | --- | --- |
| **Prompt** | **Resultado de la IA** | **Refactorización humana** |
| ** TEXTUAL ***«Hemos hecho algunos testeos del prototipo y tenemos algunas propuestas de mejora… Quiero que por favor me ayudes a integrarlas en Figma.»*Adjuntos: documento de decisiones y Excel con notas de las pruebas. | - Ventanas de información (cupos, plazos, aprobación, QR, estados). - Reprogramación, rechazo con motivo, confirmación de asistencia y más de 300 conexiones nuevas. - Panel de accesibilidad aplicado a las plantillas. | *«¿Por qué quedan 4 flujos para el encargado? … apenas se agrega la accesibilidad hay botones que no se ven porque estaban escritos con letra negra o oscura.»* - Se reorganizaron los flujos y se rehízo el alto contraste por rol. *«¿Esa pestaña de diseños del sistema es necesaria? ¿No estaba definida para eso la pestaña de los diseños globales?»* - Se eliminó la página duplicada. |


## Ciclo 5 · 17 nov · Unificación de roles

|  |  |  |
| --- | --- | --- |
| **Prompt** | **Resultado de la IA** | **Refactorización humana** |
| ** SÍNTESIS **Unir «Encargado» y «Administrador» en un solo rol, según la decisión del equipo tras la iteración 2, sin perder ninguna función de las HU. | - Rol «Administrador del laboratorio» con un único menú de cinco opciones en escritorio y celular. - Inicio en «Ingreso y asistencia», la tarea diaria. | - La decisión nació de la observación de la administradora del Laboratorio 101 sobre roles que en la práctica ejerce la misma persona, y de la discusión del equipo. - El equipo revisó que las HU del encargado quedaran cubiertas por el nuevo rol. |


*Figura 1. Ciclo 5: del menú de «Encargado · Administración» al rol único «Administrador del laboratorio».*

## Ciclo 6 · 17 nov · Rol docente o monitor

|  |  |  |
| --- | --- | --- |
| **Prompt** | **Resultado de la IA** | **Refactorización humana** |
| ** TEXTUAL ***«¿No faltan las vistas para docente/monitor? … tiene sus tres funcionalidades adicionales (aprobar solicitudes, registrar para todo el grupo y reportes de sus asistentes). Creo que hace falta incorporar eso a Figma; por favor hazlo sin desentonar con lo que has hecho hasta ahora.»* | - 7 pantallas en escritorio y 7 en celular (HU-20, 21 y 51) y 4 ventanas emergentes. - Mismo encabezado, componentes y etiquetas de estado que el resto del prototipo. | - El vacío lo detectó el equipo: la IA no lo había señalado. - En la verificación se corrigieron etiquetas de aval en verde que debían ser ámbar, el orden de las tarjetas y un texto de ventana que no coincidía con la tarjeta elegida. |


*Figura 2. Ciclo 6: avales pendientes del docente, con plazo de respuesta y estado de ambas revisiones.*

## Ciclo 7 · 17 nov · Documentación y presentación

|  |  |  |
| --- | --- | --- |
| **Prompt** | **Resultado de la IA** | **Refactorización humana** |
| ** TEXTUAL ***«Sé claro con el uso de la IA y trata de que se vea lo más responsable posible. Al final solo has ejecutado decisiones a partir de nuestro análisis… herramienta, mas no como un realizador automático de tareas sin criterio.»* | - Borradores de Heurísticas, Reporte RITE y Evidencia de cambios, con capturas tomadas del prototipo final. - Comparador antes/después para la sustentación. | - Documentos menos monótonos, sin frases repetidas y con una sección de IA propia en cada uno. - Se quitaron los pendientes de las modificaciones. *«Quiero que los cambios más importantes sean evidentes.»* - El comparador pasó de pantallas completas a zonas ampliadas con marcas numeradas. |


# 6. Qué corrigió el equipo, por tipo

|  |  |  |
| --- | --- | --- |
| **Tipo de corrección** | **Qué pasaba con el resultado de la IA** | **Ejemplos** |
| Alcance | Agregaba funciones razonables pero sin HU, o pasaba por alto funciones que sí tenían HU. | 11 elementos de la matriz (ciclo 3); vistas del docente (ciclo 6). |
| Reglas de negocio | Necesitaba reglas que solo el equipo y los laboratorios podían definir. | 1 cupo = 1 persona; aval antes de la aprobación; rol único. |
| Accesibilidad | Un cambio global rompía casos particulares. | Textos oscuros invisibles en alto contraste (ciclo 4). |
| Contexto local | Usaba convenciones ajenas al contexto colombiano o institucional. | «X» para miércoles; navy en lugar del verde de la Facultad (ciclo 1). |
| Coherencia interna | Errores de detalle entre pantallas relacionadas. | Colores de etiquetas, orden de tarjetas, nombres en ventanas (ciclo 6). |
| Comunicación | Primeras versiones correctas pero genéricas o difíciles de leer. | Documentos y comparador rehechos (ciclo 7). |

# 7. Límites y riesgos encontrados

- La IA no participó en las pruebas: los resultados de usuario reflejan solo lo que el equipo registró.
- Tiende a completar el diseño con funciones plausibles; por eso se hizo la revisión de alcance del ciclo 3.
- Las limitaciones de Figma en el plan gratuito (sin acciones condicionales ni campos editables) obligaron a documentar algunos estados en pantallas aparte.
- Los cambios en lote pueden introducir regresiones: cada bloque terminó con una auditoría de enlaces y un recorrido en el visor.
- Los nombres de participantes se usan con conocimiento del docente; los datos de ejemplo del prototipo son ficticios.


# 8. Declaración del equipo

|  |
| --- |
| *El Grupo AgendaLab declara que usó Claude como herramienta de diseño y documentación para algunos entregables del hito 2. Las decisiones de alcance, las reglas de negocio, la conducción de las pruebas con usuarios, las revisiones y la aprobación/corrección final de cada pantalla y documento fueron responsabilidad del equipo. Cualquier contenido generado con IA fue revisado y corregido antes de entregarse.* |


|  |  |
| --- | --- |
| **Integrante** | **Participación registrada en Jira durante el hito** |
| Andrés Felipe Martínez | Mockups HU-16, 17 y 23; heurísticas; evidencia de cambios. |
| Carlos Arturo Parra Camelo | Accesibilidad WCAG en los mockups; inventario de componentes. |
| Daniel Felipe Pardo Castillo | Modelado de comportamiento de las HU; auditoría WCAG; diseño responsivo. |
| David Felipe Sanchez Pardo | Asignación de tareas y mapa de APIs. Arquitectura de software (fuera del alcance del hito 2, pero se adelantó) |
| David Fernando Méndez | Mockups HU-35, 36 y 37; ajustes post-prueba; pruebas con usuarios; reporte RITE. |
| Julian Santos Cubides | Revisión de entregables, asignación de tareas, modelo entidad-relación y arquitectura de datos. |
| Maria Camila Suarez Sanchez | Mockups HU-10, 13 y 15; secciones de la presentación. |

*Este informe también se redactó con apoyo de Claude, a partir de las secciones de uso de IA de los entregables anteriores, el historial de versiones de Figma y el historial de la conversación. El equipo verificó cada sección del documento, las fechas, las citas y las cifras antes de entregarlo.*

## Adjuntos de la página

- [att_2_for_46366721.png](attachments/46956561.png)
- [att_1_for_46366721.png](attachments/46956555.png)
- [att_0_for_46366721.jpeg](attachments/46956548.jpeg)
