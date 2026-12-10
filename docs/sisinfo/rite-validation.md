# Reporte de Validacion RITE

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/45678609/Reporte+de+Validacion+RITE) · ID `45678609` · versión 1 · 2026-11-18

|  |
| --- |
|  |


**Reporte de validación RITE**

Pruebas iterativas del prototipo con estudiantes y administradores de laboratorio

|  |
| --- |
| **Pregunta que responde este documento: ***¿Los usuarios reales logran completar sus tareas en AgendaLab y qué cambió el prototipo entre una prueba y otra?* |


|  |  |
| --- | --- |
| **Tarea en Jira** | SCRUMBAN-125 · Responsable: David Fernando Méndez |
| **Prototipo** | Versión final del 17 de noviembre de 2026 · Figma «Agenda Lab» |
| **Laboratorio piloto** | Laboratorio Integrado de Ingeniería Industrial |
| **Autoría** | Grupo AgendaLab · Sistemas de Información · Facultad de Ingeniería · Universidad Nacional de Colombia, sede Bogotá |

  

# 1. Objetivo

|  |  |  |  |
| --- | --- | --- | --- |
| **6**participantes reales | **2**iteraciones con usuarios | **10**tareas observadas | **7 de 10**preguntas de negocio resueltas |

Validar que el prototipo permite completar las tareas principales de cada rol, identificar qué impide comprender la información y corregir el diseño entre iteraciones, con el método RITE (Rapid Iterative Testing and Evaluation).

# 2. Método

**Enfoque RITE. **En lugar de acumular hallazgos hasta el final, después de cada iteración el equipo analizó lo observado, tomó decisiones y ajustó el prototipo antes de la siguiente. Así, la iteración 2 evaluó una versión que ya incorporaba las correcciones de la iteración 1.

|  |  |
| --- | --- |
| **Elemento** | **Definición** |
| Prototipo | Prototipo navegable de Figma «Agenda Lab» (versiones de escritorio y celular). |
| Modalidad | Sesiones guiadas: el participante explora y realiza tareas mientras expresa en voz alta lo que entiende; el equipo observa y anota. |
| Dispositivo | Computador en todas las sesiones de la iteración 2. |
| Registro | Acta de hallazgos (iteración 1) y mensajes con los laboratorios (iteración 2). |
| Criterio de éxito | El participante completa la tarea sin ayuda y explica correctamente la información que necesitó. |
| Severidad | Alta: impide o confunde una tarea central. Media: genera dudas, pero la tarea se completa. Baja: preferencia o detalle. |

## Ciclo de pruebas y ajustes

|  |  |  |  |  |
| --- | --- | --- | --- | --- |
| **Iteración 0**4 novRevisión del docente: identidad, contraste y menú inferior en celular. | **Iteración 1**9-13 novPedro y Diego: flujos fáciles, información difícil de interpretar. | **Ajuste 1**12 novDecisiones del equipo y ajustes en Figma. | **Iteración 2**9-13 novCuatro laboratorios: validación y dudas sobre roles. | **Ajuste 2**17 novRol único y cierre de la versión final. |

# 3. Participantes

|  |  |  |  |  |
| --- | --- | --- | --- | --- |
| **Cód.** | **Participante** | **Perfil** | **Rol evaluado** | **Iteración** |
| D | Docente del curso | Revisión experta del diseño | Todos | 0 |
| P1 | Pedro | Usuario potencial | Estudiante y encargado | 1 |
| P2 | Diego | Usuario potencial | Estudiante y encargado | 1 |
| P3 | Deyanit Novoa Rivas | Administradora del Laboratorio 101, UNAL | Administración | 2 |
| P4 | Wenceslao Torres | Administrador de laboratorio | Administración | 2 |
| P5 | Ricardo Perdomo | Asesor en laboratorios con prácticas libres y prácticas asignadas por el SIA | Administración | 2 |
| P6 | Personal del Laboratorio de Eléctrica | Administración del laboratorio | Administración | 2 |

Con seis sesiones con usuarios reales se supera el mínimo de dos que exige la tarea. Los nombres se incluyen porque el docente conoce a los participantes.

# 4. Tareas evaluadas

|  |  |
| --- | --- |
| **Rol** | **Tareas** |
| Estudiante | Encontrar una actividad e identificar sus requisitos · Elegir una franja y reservar · Interpretar cupos, código de referencia y QR · Consultar, cancelar y reprogramar una reserva · Activar el alto contraste. |
| Encargado / administrador | Registrar asistencia manual · Aprobar y rechazar solicitudes · Configurar laboratorio, actividades y horarios · Registrar excepciones por fecha. |

# 5. Iteración 1: Pedro y Diego

**Percepción general: **ambos consideraron sencillas las operaciones principales. El problema no fue la complejidad de los flujos, sino la facilidad para identificar e interpretar la información necesaria para realizarlos.

|  |  |  |  |
| --- | --- | --- | --- |
| **Tarea / módulo** | **Resultado** | **Observación principal** | **Severidad** |
| Encontrar alto contraste | Con dificultad | P1 no encontró la opción; surgió la duda de si el ajuste se mantenía al navegar. | Alta |
| Identificar requisitos de la actividad | Con dudas | Ninguno notó que la actividad requería capacitación. P2 no sabía quién aprueba ni si los elementos los da el laboratorio. | Alta |
| Elegir franja y reservar | Completada | Los cupos se interpretaron como máquinas; el resumen de confirmación pasaba desapercibido. | Media |
| Interpretar código y QR | Con dudas | No era claro para qué sirve el código ni si el QR es individual o compartido. | Media |
| Cancelar una reserva | Completada | P2 calificó la dificultad con 1 sobre 10 y valoró la confirmación en dos pasos. Los avisos amarillos se vieron pequeños. | Baja |
| Reprogramar | Con dudas | Duda sobre qué pasa con el QR al reprogramar. | Media |
| Registrar asistencia manual | Completada | Fácil, pero sin confirmación visible; el error por superar el máximo no se alcanzó a ver. | Alta |
| Rechazar una solicitud | No completada | La interfaz se entendió, pero el flujo no llevaba al resultado correcto. | Alta |
| Configurar horarios | Con dificultad | P2 no entendió la relación entre días, bloques y franjas ni cómo agregar o eliminar bloques. Fue la parte menos clara. | Alta |
| Gestionar excepciones y actividades | Con dudas | Preguntas sobre reservas afectadas por suspensiones, actividades duplicadas, inactivas y cambios sin guardar. | Media |

## Preguntas de negocio surgidas

Además de hallazgos de usabilidad, la iteración 1 dejó diez preguntas de negocio (RN-01 a RN-10), cuyo estado se resume en el capítulo 9.

# 6. Cambios aplicados antes de la iteración 2

El 12 de noviembre el equipo tomó decisiones sobre cupos, aprobación, QR y excepciones, y ajustó el prototipo. Los cambios más relevantes fueron:

- Botón «Alto contraste» en todas las pantallas y textos de al menos 14 px.
- Capacitación destacada, aprobador visible, listas de elementos separadas y regla «1 cupo = 1 persona».
- Íconos de información para plazos, cupos, código de referencia, QR y estados.
- Ventana de confirmación antes de reservar y flujo de reprogramación con QR nuevo.
- Confirmación visible del registro manual, error de máximo destacado y flujo de rechazo completo.
- Horarios explicados en tres pasos, horario real del laboratorio, aviso de cambios sin guardar y excepciones que cancelan y notifican.

El detalle de los 35 cambios está en el documento «Evidencia de cambios derivados del prototipo» (SCRUMBAN-126).

*Figura 1. Mis reservas después de la iteración 1: estados explicados, plazos con ayuda y aviso de plazos vencidos.*

# 7. Iteración 2: personal de laboratorios

Todos los participantes usaron el prototipo en computador, exploraron todas las funciones disponibles y preguntaron por su funcionamiento sin encontrar vacíos en los flujos.

|  |  |  |
| --- | --- | --- |
| **Part.** | **Observación** | **Respuesta del equipo** |
| P3 | «Me gusta la herramienta, creo que es muy útil.» El diseño respeta los lineamientos de imagen institucional y resulta familiar frente a otras aplicaciones de la Universidad. | Se mantiene la identidad visual, que busca uniformidad con las plataformas de la UNAL. |
| P3 | No es clara la diferencia entre encargado y administrador; en algunos casos el docente tiene los dos roles. | Se unifican los roles y el nuevo rol puede asignarse a más de una persona. |
| P3 | No es claro si se verá la disponibilidad de los equipos de cada sesión, sobre todo en prácticas libres. | La disponibilidad es por práctica: si falla un equipo, el administrador la desactiva y no se muestra el detalle. Pendiente decidir un estado visible. |
| P4, P6 | Valoraron la funcionalidad y el diseño; solo sugirieron personalizaciones puntuales para su laboratorio. | Registradas; fuera del alcance de esta versión. |
| P5 | Los laboratorios con prácticas asignadas por el SIA ya tienen herramientas que funcionan bien para préstamo de equipos y uso de espacios. | La viabilidad de AgendaLab se enfoca en laboratorios con prácticas libres. |

# 8. Cambios aplicados después de la iteración 2

**Unificación de roles (17 de noviembre). **El equipo decidió reemplazar «Encargado de laboratorio» y «Administrador» por un solo rol, «Administrador del laboratorio», porque comparten prácticamente todas sus funciones y esto se ajusta mejor a la estructura real de los laboratorios. En el prototipo el rol tiene un único menú: Ingreso y asistencia (inicio), Solicitudes, Laboratorio, Actividades y Horarios.

*Figura 2. Versión final: rol unificado «Administrador del laboratorio».*

# 9. Estado de las preguntas de negocio

|  |  |  |  |
| --- | --- | --- | --- |
| **ID** | **Pregunta** | **Estado** | **Resolución** |
| RN-01 | ¿Cómo se gestionan actividades que necesitan más de una franja? | Pendiente | Requiere definir con el laboratorio el uso continuo de equipos. |
| RN-02 | ¿Qué da el laboratorio y qué lleva el estudiante? | Resuelta | Dos listas en la ficha de la actividad. |
| RN-03 | ¿Quién aprueba y bajo qué condiciones? | Resuelta | Aval del docente o monitor; aprobación del administrador. |
| RN-04 | ¿Cómo se controla el número de asistentes? | Resuelta | 1 cupo = 1 persona; validación de mínimo, máximo y aforo. |
| RN-05 | ¿Qué pasa con las reservas ante una excepción? | Resuelta | Se cancelan y se notifica a los usuarios. |
| RN-06 | ¿Qué política aplica a las actividades inactivas? | Pospuesta | Aviso al administrador a los 6 meses; fuera de la entrega del semestre. |
| RN-07 | ¿Cómo se gestionan actividades duplicadas? | Resuelta | El sistema impide nombres repetidos. |
| RN-08 | ¿Cómo se evita que los horarios se superpongan? | Resuelta | Validación de cruces (HU-08, escenario 4). |
| RN-09 | ¿Qué pasa con el QR al reprogramar? | Resuelta | QR nuevo; el anterior se elimina. |
| RN-10 | ¿Qué guarda el historial administrativo? | Pendiente | A evaluar según la decisión del equipo. |

# 10. Conclusiones y siguiente iteración

- Los flujos principales son intuitivos desde la primera iteración; los problemas estaban en la comunicación de la información, y se corrigieron con jerarquía visual y ayuda contextual sin cambiar la estructura.
- La iteración 2 validó el diseño institucional y la utilidad de la herramienta con quienes administran laboratorios, y llevó a simplificar los roles.
- El aporte de AgendaLab es mayor en laboratorios con prácticas libres; las prácticas asignadas por el SIA ya tienen soluciones operativas.

**En una siguiente prueba conviene validar que: **

- Los estudiantes identifiquen sin ayuda los requisitos de capacitación.
- Se entiendan los cupos, los bloques horarios y las franjas.
- El administrador configure la disponibilidad semanal sin confundir los controles.
- Los mensajes de error y confirmación se perciban con facilidad.
- Los flujos de cancelación, reprogramación y validación por QR se entiendan de principio a fin.

# 11. Uso de IA en el análisis de las pruebas

Las sesiones con usuarios las condujo y registró el equipo. Claude intervino después, para ordenar ese material y conectarlo con el prototipo.

|  |  |  |
| --- | --- | --- |
| **Paso** | **Aporte de Claude (IA)** | **Criterio del equipo** |
| Material de entrada | Leyó el acta de hallazgos y los mensajes intercambiados con los laboratorios. | Realizó las sesiones, redactó el acta y respondió a los participantes. |
| Análisis | Organizó los hallazgos por tarea, propuso la escala de severidad y el estado de cada pregunta de negocio. | Validó la clasificación y definió las reglas que resolvieron cada pregunta. |
| Iteración | Aplicó en Figma los ajustes que el equipo decidió entre una prueba y otra, incluida la unificación de roles. | Decidió qué cambiar después de cada iteración. |

*Claude no estuvo presente en las pruebas; los resultados reflejan únicamente lo que el equipo registró.*

## Adjuntos de la página

- [att_0_for_45678609.jpeg](attachments/45678617.jpeg)
- [att_2_for_45678609.png](attachments/45678625.png)
- [att_1_for_45678609.png](attachments/45678621.png)
