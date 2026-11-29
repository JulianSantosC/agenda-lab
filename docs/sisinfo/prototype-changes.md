# Tabla de "Problema detectado" vs. "Cambio aplicado en el prototipo"

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/45645835/Tabla+de+Problema+detectado+vs.+Cambio+aplicado+en+el+prototipo) · ID `45645835` · versión 1 · 2026-11-18

|  |
| --- |
|  |


**AGENDALAB · ENTREGABLE DE PROTOTIPO**

**Evidencia de cambios derivados del prototipo**

Registro de lo que se corrigió en Figma entre el 4 y el 17 de noviembre de 2026

|  |
| --- |
| **Pregunta que responde este documento: ***¿Qué problema motivó cada cambio del prototipo y dónde puede verse?* |


|  |  |
| --- | --- |
| **Tarea en Jira** | SCRUMBAN-126 · Responsable: Andrés Felipe Martínez |
| **Prototipo** | Versión final del 17 de noviembre de 2026 · Figma «Agenda Lab» |
| **Laboratorio piloto** | Laboratorio Integrado de Ingeniería Industrial |
| **Autoría** | Grupo AgendaLab · Sistemas de Información · Facultad de Ingeniería · Universidad Nacional de Colombia, sede Bogotá |

  

# 1. En síntesis

|  |  |  |  |
| --- | --- | --- | --- |
| **35**hallazgos atendidos | **32**visibles en el prototipo | **5**fuentes de hallazgos | **141**pantallas en la versión final |

Cada fila de este registro une un problema observado con el cambio que lo resolvió y la pantalla de Figma donde se puede comprobar. Así, quien revise el prototipo puede ir del hallazgo a la evidencia sin depender de la memoria del equipo.

# 2. De dónde vienen los problemas

|  |  |  |  |
| --- | --- | --- | --- |
| **Código** | **Cuándo** | **Fuente** | **Tipo de hallazgo** |
| D | 4 nov | Revisión con el docente | Identidad institucional, contraste, botones y ergonomía en celular. |
| P1 | 9 al 13 nov | Pedro y Diego | Comprensión de requisitos, cupos, plazos, horarios y retroalimentación. |
| P2 | 9 al 13 nov | Personal de cuatro laboratorios | Roles, disponibilidad de equipos y viabilidad. |
| R | Continuo | Revisión interna (heurísticas y HU) | Controles sin acción, contradicciones con Jira, consistencia. |
| E | 12 y 17 nov | Decisiones del equipo | Reglas de negocio que respondieron preguntas de las pruebas. |

El detalle de participantes, tareas y resultados está en el Reporte de validación RITE (SCRUMBAN-125).

# 3. Problema detectado vs. cambio aplicado

Las pantallas se identifican con el código usado en Figma (por ejemplo, 10-02 = HU-10, pantalla 2). Estado: Aplicado = visible en el prototipo final; Documentado = regla registrada, sin pantalla propia.

## 3.1 Identidad, estructura y accesibilidad

|  |  |  |  |  |
| --- | --- | --- | --- | --- |
| **#** | **Problema detectado** | **Fuente** | **Cambio aplicado en el prototipo** | **Pantallas · HU** |
| 1 | Textos informativos en recuadros muy oscuros y títulos con poco contraste. | D | Paleta ajustada a la identidad UNAL (familia verde azulado, azul oscuro limitado). Contraste de texto ≥ 4,5:1 verificado. | Todas · RNF accesibilidad |
| 2 | Botones que no parecían botones o estaban muy juntos. | D | Botones con relleno o borde visible, altura de 48 px y separación mínima entre acciones. | Componente Botón |
| 3 | El encabezado no transmitía la identidad institucional. | D | Encabezado con escudo en medallón y pie de página verde, siguiendo los portales de la Universidad. | Todas |
| 4 | En celular, la navegación quedaba lejos del pulgar. | D | Menú inferior fijo en todas las pantallas de celular. | Versiones celular |
| 5 | Alto contraste difícil de encontrar. | P1 | Botón «Alto contraste» en el encabezado de todas las pantallas; en el panel de accesibilidad aparece primero y resaltado. | Encabezado, A11-01 |
| 6 | Duda sobre si el contraste se mantenía al navegar; botones oscuros invisibles en ese modo. | P1, R | Vista de alto contraste por rol con regla de color única (fondo negro, texto blanco, acciones en amarillo). Se documenta que la preferencia se conserva en el dispositivo. | A11-02, A11-03 |
| 7 | Textos y avisos importantes demasiado pequeños. | P1 | Texto secundario mínimo de 14 px; alertas con título de 18 px y texto de 16 px. | Todas |
| 8 | Redirecciones inesperadas y opciones del menú que desaparecían. | P1 | Menús revisados: cada opción lleva a su sección y el escudo lleva al inicio de cada rol. | Navegación general |
| 9 | Enlaces y controles sin acción (p. ej., «¿Problemas para ingresar?», interruptores). | R | Pantalla de Ayuda y soporte; interruptores, selector de tamaño y contador funcionales; más de 300 conexiones nuevas. | 01b, A11-01, 36-02 |

## 3.2 Catálogo de actividades y reservas (rol estudiante)

|  |  |  |  |  |
| --- | --- | --- | --- | --- |
| **#** | **Problema detectado** | **Fuente** | **Cambio aplicado en el prototipo** | **Pantallas · HU** |
| 10 | Ambos participantes pasaron por alto que la actividad requería capacitación. | P1 | Etiqueta «Requiere capacitación previa» en ámbar con borde y aviso destacado en el detalle. | 10-01, 10-02 · HU-10 |
| 11 | No se sabía quién aprueba una solicitud. | P1, E | Se indica «Confirmación inmediata» o «Aprueba el administrador». Ventana «¿Quién aprueba su solicitud?»: aval del docente o monitor y aprobación del administrador. | 10-01, 10-02, 15-04 · HU-23 |
| 12 | No era claro si los elementos los da el laboratorio o los lleva el estudiante. | P1, E | Dos listas: «Lo que proporciona el laboratorio» y «Lo que debe traer usted». El formulario del administrador también las separa. | 10-02, 06-02 · HU-06, HU-10 |
| 13 | No se entendía «cancelar o reprogramar sin incumplimiento». | P1 | Íconos de información que abren la ventana «Plazos e incumplimientos». | 10-02, 16-01 · HU-16, HU-17 |
| 14 | Los cupos se interpretaron como máquinas y no como personas. | P1, E | Regla «1 cupo = 1 persona» visible en franjas y detalle, con ventana explicativa. | 13-01, 10-02 · HU-13, HU-15 |
| 15 | El resumen de confirmación pasaba desapercibido. | P1 | Ventana «¿Confirma esta reserva?» con el resumen antes de crear la reserva. | 15-01 · HU-15 |
| 16 | No se sabía para qué sirve el código de referencia. | P1 | Ícono de información junto al código: soporte e ingreso manual si falla el QR. | 15-03, 35-01 · HU-15 |
| 17 | Duda sobre si el QR es individual o compartido. | P1 | Ventana «¿Cómo funciona el código QR?»: uno por reserva, lo presenta quien reservó. | 15-03, 35-01 · HU-35 |
| 18 | Avisos amarillos de penalización pequeños. | P1 | Alerta de ancho completo «Plazos sin incumplimiento vencidos» y advertencia de incumplimiento en la cancelación tardía. | 16-01, 17-02 · HU-16, HU-17 |
| 19 | Diferencia poco clara entre los estados de la reserva. | P1 | Enlace «¿Qué significa cada estado?» con Pendiente, Confirmada, Finalizada, Cancelada, Inasistencia y Vencido. | 16-01 · HU-16 |
| 20 | No se sabía qué pasa con el QR al reprogramar. | P1, E | Flujo de reprogramación: ventana con franjas disponibles y confirmación que indica que se genera un QR nuevo y el anterior se elimina. | 18-01 · HU-18, HU-35 |
| 21 | No era claro por qué canal llegan las notificaciones. | P1 | Se indica que los avisos llegan a la plataforma y al correo institucional. | 30-01, 15-03 · HU-30, HU-31 |
| 22 | La confirmación en dos pasos al cancelar fue valorada positivamente. | P1 | Se conserva sin cambios. | 17-01, 17-02 · HU-17 |

## 3.3 Panel de gestión del laboratorio (rol administrador)

|  |  |  |  |  |
| --- | --- | --- | --- | --- |
| **#** | **Problema detectado** | **Fuente** | **Cambio aplicado en el prototipo** | **Pantallas · HU** |
| 23 | Al registrar asistencia manual no se sabía si la acción se completó. | P1 | Pantalla de confirmación con alerta de éxito, responsable y hora; la fila cambia a «Asistieron 5 de 5 · manual». | 37-05 · HU-37 |
| 24 | El error por superar el máximo de asistentes no se veía. | P1 | Alerta roja en la parte superior del formulario, control en rojo y botón deshabilitado. | 37-06 · HU-37 |
| 25 | El rechazo de solicitudes no se podía completar. | P1 | Motivo del rechazo visible y pantalla «Rechazo registrado» (antes llevaba por error a «Solicitud aprobada»). | 23-02, 23-04 · HU-23 |
| 26 | «Ingreso y asistencia» abría directamente el escáner. | E | Abre en «Asistencia de la franja», con botón «Escanear código QR». | 37-01, 36-01 · HU-36, HU-37 |
| 27 | No se entendía la relación entre días, bloques y franjas. | P1 | Explicación en tres pasos (Días → Bloque horario → Franjas) con ejemplo; los bloques se editan antes de la vista previa; botón «Eliminar bloque» con texto. | 08-01 · HU-08 |
| 28 | No se reflejaban los horarios reales del laboratorio. | P1 | Horario de funcionamiento visible y domingos marcados como «Laboratorio cerrado». | 08-01 |
| 29 | Riesgo de perder cambios al salir de un formulario. | P1 | Ventana «¿Salir sin guardar los cambios?» en laboratorio, actividades y horarios. | 05, 06, 08 |
| 30 | No se sabía qué pasa con las reservas ante una suspensión. | P1, E | Al agregar una excepción por fecha, una ventana advierte que se cancelarán las reservas del día y se notificará a los usuarios. | 08-03, 08-05 · HU-08 |
| 31 | Posibles actividades duplicadas. | P1, E | Error de validación «Ya existe una actividad con este nombre». | 06-03 · HU-06 |
| 32 | No había forma de marcar qué actividades requieren aprobación. | R | Opción «¿Requiere aprobación del administrador?» en el formulario de actividad. | 06-02 · HU-06, HU-23 |

## 3.4 Cambios derivados de la iteración 2

|  |  |  |  |  |
| --- | --- | --- | --- | --- |
| **#** | **Problema detectado** | **Fuente** | **Cambio aplicado en el prototipo** | **Pantallas · HU** |
| 33 | No era clara la diferencia entre encargado y administrador; en muchos laboratorios es la misma persona. | P2, E | Rol único «Administrador del laboratorio» con un solo menú (Ingreso y asistencia, Solicitudes, Laboratorio, Actividades y Horarios), igual en escritorio y celular. Puede asignarse a varias personas. | Todas las pantallas del rol |
| 34 | Duda sobre la disponibilidad de equipos, sobre todo en prácticas libres. | P2, E | Regla: si un equipo falla, el administrador desactiva la práctica y deja de mostrarse. Estado visible en el catálogo: pendiente de decisión según las HU. | Documentado · HU-06, HU-10 |
| 35 | Solicitudes de personalización para un laboratorio específico. | P2 | Registradas; fuera del alcance de esta versión. | Documentado |

# 4. Evidencia visual de la versión final

*Figura 1. Rol unificado «Administrador del laboratorio»: menú único e inicio en Asistencia de la franja (cambios 26 y 33).*

*Figura 2. Detalle de actividad: capacitación destacada, listas separadas y reglas con íconos de información (cambios 10 a 14).*

*Figura 3. Horarios: explicación en tres pasos y bloques editables antes de la vista previa (cambios 27 y 28).*

*Figura 4. Confirmación visible del registro manual de asistencia (cambio 23).*

# 5. Decisiones del equipo que originaron cambios

|  |  |
| --- | --- |
| **Decisión** | **Regla adoptada** |
| Unidad de cupo | 1 cupo = 1 persona. Si alguien no asiste, la práctica se realiza si está el mínimo de personas y quien hizo la reserva. |
| Aprobación | El docente o monitor da el aval cuando la actividad lo requiere; el administrador aprueba cuando la actividad requiere aprobación; si no, la reserva se confirma de inmediato. |
| QR al reprogramar | Se genera un QR nuevo y el anterior se elimina de la base de datos. |
| Excepción por fecha | Cancela todas las reservas de esa fecha y notifica a los usuarios. Los festivos no se bloquean solos: el administrador debe registrarlos. |
| Actividades duplicadas | El sistema impide crear actividades con el mismo nombre (pendiente validar con el funcionamiento del laboratorio). |
| Roles | Encargado y administrador se unen en «Administrador del laboratorio». |

# 6. Uso de la IA en este documento

El equipo trabajó con Claude, el asistente de IA de Anthropic, conectado al archivo de Figma y a Jira. Como Claude aplicó los cambios que el equipo decidía y conservaba su historial en la memoria de las sesiones, se le encargó redactar este registro.

|  |  |  |
| --- | --- | --- |
| **Paso** | **Aporte de Claude (IA)** | **Criterio del equipo** |
| Historial | Conservó la secuencia de ajustes aplicados en Figma desde el 4 de noviembre. | Indicó cada cambio y lo revisó en el prototipo antes de darlo por bueno. |
| Trazabilidad | Asoció cada cambio con su hallazgo de origen y con la HU correspondiente. | Definió las fuentes, aprobó la clasificación y tomó las decisiones del capítulo 5. |
| Evidencia | Tomó las capturas directamente del prototipo final. | Comprobó que cada pantalla citada corresponda a la versión entregada. |

*El historial de versiones de Figma conserva un punto de restauración antes de cada bloque de cambios, por lo que este registro puede contrastarse con el propio archivo.*

## Adjuntos de la página

- [att_4_for_45645835.png](attachments/45645859.png)
- [att_2_for_45645835.png](attachments/45645855.png)
- [att_3_for_45645835.png](attachments/45645851.png)
- [att_0_for_45645835.jpeg](attachments/45645847.jpeg)
- [att_1_for_45645835.png](attachments/45645843.png)
