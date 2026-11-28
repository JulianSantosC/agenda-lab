# Análisis de gobernanza y balanced scorecard

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/12025861/An+lisis+de+gobernanza+y+balanced+scorecard) · ID `12025861` · versión 1 · revisión de edición 1 · 2026-10-15

# **Gobernanza de TI y Balanced Scorecard (BSC)**

Análisis de Gobernanza:

Mapear los stakeholders clave (Estudiantes, Docentes/Monitores, Encargados de laboratorio, Administradores del sistema y Dirección de TI UNAL) y definir el marco de decisión (ej. COBIT/TOGAF) bajo el cual operará el sistema.

## Mapa de stakeholders

Para cada grupo se indica qué espera del sistema, cuánto poder tiene (qué tanto puede ayudar o frenar el proyecto) y cuánto interés tiene (qué tanto le importa).

|  |  |  |  |  |
| --- | --- | --- | --- | --- |
| **Stakeholders** | **¿Qué necesita del sistema?** | **Poder** | **Interés / Expectativa** | **Cómo gestionarlo** |
| **Estudiantes** | Reservar rápido, ver horarios reales y no perder viajes. | Medio (si no lo usan, el sistema fracasa) | Alto (Proceso rápido y transparente) | Mantener involucrados: prototipos con 5 o 6 estudiantes y encuestas. |
| **Docentes / monitores** | Reservar prácticas grupales y consultar asistencia. | Medio (Claves para el uso del sistema) | Medio-alto (Garantizar que las prácticas programadas cuenten con el espacio y cupos necesarios.) | Mantener informados y pedir retroalimentación sobre reservas grupales. |
| **Encargados de laboratorio** | Menos correos repetitivos, agenda ordenada y control del acceso. | Alto (conocen las reglas reales y pueden abandonar el sistema) | Alto (Reducir la carga de responder correos repetitivos y disponer de registros de uso centralizados.) | Gestionar de cerca: son socios del diseño, no solo usuarios. |
| **Administrador del sistema** | Configurar las actividades, reglas y reportes de su laboratorio y reasignar a cada usuario un único rol existente. | Alto (responsables de la operación y soporte técnico.) | Alto (Mantener la alta disponibilidad, consistencia en BD (sin cruces) y trazabilidad del sistema.) | Gestionar de cerca: responsable de la administración de su laboratorio; coordina soporte técnico con el equipo de desarrollo. |
| **Dirección de TI UNAL** | Seguridad, cumplimiento y encaje con su infraestructura. | Muy alto (Habilitador técnico y normativo institucional.) | Medio (Garantizar la alineación con las políticas de ciberseguridad,) | Gestionar de cerca desde el inicio: es el riesgo n.º 1 de la propuesta. |

## Roles de decisión (matriz RACI)

|  |  |  |  |  |  |
| --- | --- | --- | --- | --- | --- |
| **Decisión** | **Estudiante** | **Doc.** | **Encargado laboratorio** | **Admin del sistema** | **Direc. TI UNAL** |
| Reglas de cada laboratorio (anticipación, cupos) | C | C | C | A/R (configura las reglas de su laboratorio) | I |
| Límites diarios y reglas de seguimiento del laboratorio | C | C | C | A/R | I |
| Acceso, inicio de sesión institucional y seguridad | I | I | I | R | A |
| Cambios y mejoras al sistema | C | C | C | A/R | C |
| Tratamiento de datos personales (Ley 1581) | I | I | C | R | A |
| Revisión de indicadores y reportes | I | I | C | A/R | I |
| Expansión a otros laboratorios o facultades | I | C | C | R | A |

La matriz RACI distingue R (Responsable), A (Aprobador), C (Consultado) e I (Informado), con un único aprobador por decisión. El docente/monitor decide el aval académico asignado; el encargado decide las revisiones operativas. Cuando una solicitud exige ambas, se registran como decisiones distintas. Cada laboratorio tiene su administrador para actividades, reglas y reasignación de roles existentes. El límite inicial es de 2 actividades por estudiante al día, configurable. La aplicación de acuerdos institucionales de seguridad, protección de datos y expansión debe confirmarse con las instancias competentes.

## Marco de decisión

**COBIT** se utilizó como marco de referencia para identificar qué aspectos del sistema deben gobernarse (riesgo, seguridad, requisitos, desempeño y cumplimiento normativo), pero no prescribe tecnologías ni soluciones específicas. Los controles concretos son decisiones tomadas por AgendaLab para dar cumplimiento a los objetivos de COBIT seleccionados.

- **EDM03** (Asegurar la optimización del riesgo): define cuánto riesgo es aceptable en el sistema. Se usa para vigilar los tres KRI: cruces de horario, reservas fantasma e incumplimiento de la protección de datos.
- **EDM05** (Asegurar la participación de los stakeholders): garantiza que las partes interesadas estén informadas y se comuniquen bien. Se usa para consultar a estudiantes, docentes y encargados, y para reportarles los resultados del piloto.
- **APO01** (Gestionar el marco de gestión de TI): establece roles, responsabilidades y políticas. Se usa en la matriz RACI.
- **APO12 **(Gestionar el riesgo): Gestión de riesgos críticos identificados como fallas de concurrencia, suplantación y falta de acceso al inicio de sesión unico.
- **BAI02** (Gestionar la definición de requisitos): asegura que se entienda bien lo que se necesita antes de construir. Se usa en el levantamiento de requisitos con encargados y estudiantes.
- **DSS05 **(Gestionar los servicios de seguridad): Opera los controles de seguridad día a día. Se usa en el control de acceso, la protección de datos y el registro de acciones.
- **MEA01** (Monitorear el desempeño y la conformidad): mide si el sistema cumple sus metas. Se usa en el Balanced Scorecard, con sus KPI y KRI.


Para el marco de decisión de AgendaLab se adoptaron COBIT y la matriz RACI, porque responden dos preguntas distintas que el proyecto necesita resolver. COBIT, como marco internacional de gobierno y gestión de la TI, define qué se debe controlar: los riesgos, la seguridad, el cumplimiento normativo y el desempeño del sistema, con lo cual respalda directamente los KPI y KRI del Balanced Scorecard y la matriz RACI define quién responde por cada decisión, asignando a cada uno de los cinco stakeholders un papel de responsable, aprobador, consultado o informado, con un único aprobador por decisión.

Se eligieron por ser adecuados al alcance de un piloto, ya que no exigen implementar un marco completo y permiten justificar la gobernanza con estándares reconocidos y trazabilidad entre decisiones, riesgos e indicadores.

# Balanced Scorecard (BSC) con KPI-KRI:

## Matriz del Balanced Scorecard

|  |  |  |  |  |  |
| --- | --- | --- | --- | --- | --- |
| **Perspectiva** | **Objetivo estratégico** | **Indicador** | **Tipo** | **Meta** | **Fuente de datos** |
| **Usuarios** | Respuesta inmediata | KPI 1A · Tiempo medio de confirmación automática en la plataforma | KPI | Segundos (\< 10 s) | Registros del sistema |
| **Usuarios ** | Respuesta oportuna en solicitudes con aprobación | Tiempo de resolución de solicitudes que requieren aprobación | KPI | Decisión antes de 24 horas corridas; cancelación por vencimiento si no hay respuesta, sin superar el inicio de la franja | Registros del sistema (hora de solicitud y hora de decisión) |
| **Usuarios** | Usuarios contentos | Satisfacción de usuarios | KPI | \> 4/5 | Encuesta a estudiantes y encargados |
| **Procesos internos** | Aprovechar los laboratorios | KPI 2A · Ocupación temporal verificada (%) | KPI | Subir frente a la línea base (definir tras el piloto) | Tablero del sistema (reservas y asistencia registrada) |
| **Procesos internos** | Agenda confiable | Número de conflictos de reserva (cruces de horario) | KRI | 0 | Registros y base de datos |
| **Procesos internos** | Reservas que se usan | Tasa de inasistencia / reservas fantasmas | KRI | \< 10 % | Registro de asistencia final (QR o registro manual) |
| **Aprendizaje y crecimiento** | Datos para decidir | Decisiones apoyadas en los reportes (opcional) | KPI | Por definir | Actas del Comité Operativo |
| Procesos internos | Aprovechar la capacidad disponible | KPI 2B · Ocupación del aforo por franja (%) | KPI | Definir meta a partir de la línea base del piloto, por separado de la ocupación temporal | Asistentes reservados y verificados; capacidad de la franja |

## **Ficha de cada indicador:**

**KPI 1A. Tiempo medio de confirmación automática**

- **Qué mide:** el tiempo desde que el estudiante envía una solicitud que no requiere intervención humana hasta que la plataforma muestra su confirmación. No incluye la espera humana ni el tiempo de entrega del correo.
- **Fórmula:** suma de (hora de confirmación − hora de solicitud) ÷ número de reservas confirmadas automáticamente.
- **Meta acordada:** tiempo medio de confirmación automática menor de 10 segundos, desde el envío de la solicitud hasta mostrar la confirmación en la plataforma. El envío de correo tiene su propio máximo de 60 segundos y se mide aparte.
- **Frecuencia:** mensual.

**KPI 1B. Tiempo de resolución de solicitudes que requieren aprobación**

- **Qué mide:** cuánto tarda el docente o monitor en resolver un aval académico y cuánto tarda el encargado en aceptar o rechazar una revisión operativa. Se reportan por tipo de aprobación, separadas de la confirmación automática.
- **Fórmula:** suma de (hora de decisión − hora de solicitud) ÷ número de solicitudes resueltas. Se recomienda reportar también la mediana, porque unos pocos casos muy demorados distorsionan el promedio.
- **Meta acordada:** resolver antes de 24 horas corridas desde la solicitud de revisión, sin superar el inicio de la franja. Sin decisión oportuna, se cancela por vencimiento y se notifica. Se distingue el aval académico del docente/monitor de las revisiones operativas del encargado; el máximo anterior de 48 horas hábiles para pendientes queda sustituido.
- **Frecuencia:** mensual.

**KPI 2A. Ocupación temporal verificada del laboratorio**

- **Qué mide: **qué parte del tiempo disponible de los laboratorios está realmente en uso.

- **Fórmula:** horas de uso verificadas ÷ horas disponibles del periodo × 100, sin duplicar intervalos superpuestos. Se documentan la fuente y el método para verificar las horas de uso.

- **Medición:** el QR y el respaldo manual verifican presencia, pero no acreditan por sí solos la duración exacta de permanencia. Si se usa toda la duración de una franja con asistencia como aproximación, se informa como “ocupación temporal estimada por franjas con asistencia”; si no hay evidencia suficiente, se muestra “Sin datos”. Esta medida se distingue de la proporción de asistentes respecto al aforo.

- **Meta: **no es 100 %. Un laboratorio sin margen para mantenimiento o imprevistos no es sano. Se definirá un rango objetivo con los encargados durante el piloto.

- **Frecuencia: **semanal durante el piloto y mensual después.

  **KPI 2B. Ocupación del aforo por franja**

  **Qué mide:** la proporción de la capacidad de personas comprometida o utilizada en cada franja, no el porcentaje de tiempo de uso del laboratorio.

  **Fórmulas:** aforo reservado = asistentes de reservas confirmadas ÷ capacidad × 100; aforo verificado = asistentes efectivamente registrados ÷ capacidad × 100. La capacidad del laboratorio piloto es 60. Se muestran por separado el dato reservado y el verificado.

  **Meta:** se define a partir de la línea base del piloto para esta medida específica. Los datos de asistencia sin verificar se muestran como “Sin datos”, sin sustituirlos por cero.

  **Frecuencia:** por franja, con resúmenes semanales durante el piloto y mensuales después.

**KPI 3. Satisfacción de usuarios (\> 4/5)**

- **Qué mide: **qué tan contentos están estudiantes, docentes y encargados.

- **Cómo: **encuesta corta (3 a 5 preguntas, escala de 1 a 5): facilidad de uso, rapidez y confianza en que el horario es real.

- **Fórmula: **promedio de las respuestas.

- **Meta: **Mayor que 4/5

- **Frecuencia: **al inicio (línea base), al final del piloto y cada semestre.

**KRI 1. Tasa de inasistencia / reservas fantasmas (\< 10 %)**

- **Qué mide: **reservas que se hicieron, pero nadie usó.

- **Fórmula:** reservas con estado “No asistió” ÷ reservas confirmadas cuya franja terminó y cuya asistencia fue verificada (“Asistió” + “No asistió”) × 100. Se excluyen canceladas, pendientes y registros sin verificar. Si el denominador es cero, se informa “Sin datos”.

- **Por qué es un riesgo: **una franja ocupada por una reserva fantasma es una franja que otro estudiante no pudo usar.

- **Cómo se controla:** QR dinámico por reserva confirmada, válido hasta finalizar la franja; verificación de asistencia efectiva y recordatorios. Tras 3 incumplimientos acumulados entre cancelaciones tardías, reprogramaciones tardías e inasistencias, se genera una nota y las siguientes 3 reservas requieren revisión y aceptación o rechazo del encargado. 

- **Semáforo sugerido: **verde \< 10 %; amarillo de 10 a 15 %; rojo \> 15 %.

**KRI 2. Número de cruces de horario (meta 0)**

- **Qué mide:** confirmaciones que violan aforo, límites de la actividad o las reglas de solapamiento de un mismo estudiante. Varias reservas en una misma franja son válidas cuando cumplen esas reglas y la suma de asistentes no supera 60.

- **Fórmula: **conteo de cruces detectados en el periodo.

- **Por qué es un riesgo: **destruye la confianza en el sistema; es el problema que AgendaLab promete eliminar.

- **Cómo se controla:** transacciones y validaciones de concurrencia sobre aforo total y cupos de cada actividad, prevención de duplicados y pruebas de solapamiento. No se impone exclusividad de toda la franja a una única reserva.

- **Semáforo: **verde = 0. Cualquier valor mayor a 0 es rojo y obliga a una revisión inmediata.
