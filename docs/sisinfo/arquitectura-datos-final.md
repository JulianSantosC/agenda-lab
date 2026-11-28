# Arquitectura de datos final

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/32997377/Arquitectura+de+datos+final) · ID `32997377` · versión 1 · revisión de edición 6781 · 2026-11-16

# **Uso de IA en este documento**

Se utilizaron diferentes herramientas de IA para el desarrollo de este documento (ChatGPT, Claude y Gemini) . Las diferentes herramientas de IA se utilizaron para desarrollar una propuesta inicial en cada uno de los apartados del documento. Entre el equipo se reviso y se compararon las diferentes propuestas de cada herramienta de IA y se fueron identificando las secciones que se consideraron más apropiadas para cada punto y se fueron añadiendo al documento. Posterior a esto, se revisó cada uno de los puntos, y se ajustó (editando, añadiendo o eliminando) contentido según consideramos necesario.

La IA en general, nos dio una estructura básica, y el trabajo en equipo nos permitió depurar esa estructura y complementarla. La IA también se utilizó en este proceso, para realizarle preguntas puntuales sobre secciones específicas, determinar la validez de la estructura y el contenido, y decidir si se cambiaba o no según el criterio del equipo.


# **Tipos de datos**

Los datos que se utilizarán en la plataforma son datos estructurados (definidos previamente). Son datos SQL que se manejarán con PostgreSQL.

# **Volumen de datos se esperado**

Se definen las siguientes estimaciones para los primeros 6 meses de la aplicación

| **Campo** | **Estimación** |
| --- | --- |
| Laboratorios registrados | 1 (máx 2) |
| Estudiantes registrados | 300 - 500 |
| Estudiantes activos mensualmente | 150 - 250 |
| Reservas por día | 8-12 |
| Reservas por 6 meses | 1056 - 1584 |
| Usuarios simultáneos en hora pico en plataforma | 30-50 |
| Administradores, monitores y encargados | 4-10 |

*Importante: este volumen esperado corresponde al uso de la plataforma durante un semestre en curso. Cuando los estudiantes o el personal administrativo están en vacaciones (entre semestres por ejemplo) el uso diario de la plataforma cae considerablemente. Por lo cual es importante implementar escalabilidad vertical: hacia abajo y hacia arriba.*

# **Frecuencia de actualización**

La frecuencia de actualización de datos esperada será la siguiente, según el proceso:

| **Proceso** | **Modo** | **Frecuencia esperada** |
| --- | --- | --- |
| Disponibilidad, reserva, cancelación, reprogramación, bloqueo por mantenimiento | Síncrono | Inmediato *(o menor a 2 segundos)* |
| Registro por QR y registro de asistencia | Síncrono | Inmediato *(menos de 2 segundos)* |
| Liberación a los 15 min sin check-in, reasignación a lista de espera, recordatorios, correos y .ics | Near real time (tareas programadas o cola de trabajo) | Inmediato *(o menor a 2 segundos)* |
| Cálculo de inasistencia y anotación tras 3 faltas. | Near real time (disparado por el evento) | \<= 1 minuto |
| Rerportes administrativos | Síncrono | \<= 1 minutos |
| Proceso de backup | Batch | Al menos cada 24 horas (RNF-07) |

Nota: las transacciones síncronas son OLTP (con postgresql)

# **Tiempo de respuesta**

Los tiempos de respuesta refieren directamente a la velocidad con que el sistema contesta una petición (RNF-05)

| **Proceso** | **Tiempo de respuesta** |
| --- | --- |
| Consulta de disponibilidad | \< 2s (RNF-05) |
| Reserva, cancelación y reprogramación | \< 2s (RNF-05) |
| Check-in por QR y registro de asistencia | \< 2s (RNF-05) |
| Feedback para el usuario al reservar, cancelar, reprograma, hacer checkin y registrar asistencia | \< 10s (KPI 1A) |
| Liberación de franja a los 15 min si no hay asistencia | \< 2s (RNF-05) |
| Vencimiento de solicitudes pendientes sin respuesta después de 24 horas o al inicio de la franja? |  |
| Notificaciones dentro de la plataforma | \< 20s |
| Correos de confirmación | \< 40s |
| Descargar archivo de reportes | \<= 3 minutos (según el volumen) |
| Crear backup | \<= 5 minutos (tiempo esperado para por lo menos los primeros 2 años de funcionamiento) |

# **Consumidor**

Usuarios a través de navegadores como google chrome, especialmente desde dispositivos móviles.

# Qué tan rápido se necesita escalar

La escalabilidad debe ser progresiva, según la demanda de estudiantes y de laboratorios. Aunque el sistema está diseñado y estructurado para manejar varios laboratorios (Bases de Datos por esquemas). Añadir un rol “superadmin” que añada más laboratorios está fuera del alcance de este proyecto, pero se plantea como una de las primeras mejoras o expansiones futuras.   
Nota: añadir nuevos laboratorios, para este proyecto, se contempló, pero debe hacerse manualmente por medio de acceso directo a la BD, y está restringido a los desarrolladores.

El objetivo a largo plazo es involucrar todos los laboratorios de la facultad y después extenderlo a otras facultades, por lo que la escalabilidad implica primero implementar la funcionalidad del “superadmin”. Luego, se espera una escalabilidad progresiva a largo plazo, según la velocidad con la que se implementen estos nuevos laboratorios o facultades.


# Información que se almacenará

AgendaLab almacenará información de diferentes tipos:

- Información operativa: reservas, horarios, disponibilidad, cancelaciones, reprogramaciones y bloqueos.

- Información de usuarios: identificación institucional, roles y datos personales (nombre y correo).

- Información de uso: asistencia, inasistencias, ocupación y demanda de actividades.

- Información administrativa: configuración de laboratorios, actividades, reglas y capacitaciones.


# Quién puede acceder a qué datos

Para el acceso a los datos se determinan las siguientes 5 capas de verificación por cada operación:

1. Sesión válida y política vigente aceptada.
2. Rol del usuario.
3. Alcance del usuario: laboratorio asignado, propietario de la reserva, o destinatario del aval o solicitud.
4. Estado del recurso (actividad inactiva, franja ya iniciada, QR vigente).

Table de acceso a datos para cada uno de los roles

| **Dato** | **Estudiante** | **Docente/Monitor** | **Administrador de laboratorio** |
| --- | --- | --- | --- |
| Catálogo de actividades (con la información completa de la actividad) y disponibilidad | **Ver **actividades activas y sus restricciones y plazos (HU-10) | **Ver **actividades activas y sus restricciones y plazos (HU-10) | **Ver, Crear, Eliminar, Configurar ** y **bloquear **franjas (HU-06 a HU-08 y HU-40) |
| Reservas | **Ver, Reprogramar y Cancelar **Solo las propias (sujeto a restricciones) | **Ver, Reprogramary Cancelar **Solo las propias (sujeto a restricciones) | **Ver **y **Reprogramar** y **Cancelar **todas las de su laboratorio y (HU-19, HU-23, HU-39) |
| Datos personales | **Ver **solo los propios | **Ver** los propios y **Ver **los mínimos del solicitante (nombre y correo) en los avales que le asignen (HU-51) | **Ver** los de los solicitantes en agenda y en colas de espera (HU-29).**Ver y Modificar **roles (HU-02). También tramita solicitudes de datos |
| Asistencia | **Ver **la propiaropia | **Ver **la relacionada a sus reservas (HU-21) | **Ver** todas las del laboratorio y **Ver **tasas de inasistencia y asistencia (HU-39, HU-41 y HU-42). **Registrar y corregir** (HU-36 a HU-38) |
| Agenda del laboratorio | **No tiene acceso** | **No tiene acceso** | **Ver, Reprogramar** y **Cancelar **la de su laboratorio (HU-19, HU-23, HU-39, HU-09) |
| Demanda por actividad | **No tiene acceso** | **No tiene acceso** | **Ver **todas las de su laboratorio (*HU-29*) |
| Nota de seguimiento | **Ver **solo la propia | **No tiene acceso a notas de seguimiento** | **Ver **listado de usuarios con nota de seguimiento (HU-44).**Decidir **sobre las siguientes 3 reservas de un usuario con nota de seguimiento ****(HU-25, HU-26) |
| Avales y aprobaciones | **Ver **el estado  solo de las creadas por él mismo | **Ver y Aprobar **el estado  solo de las dirigidas a él | **Ver** todos los avales de las reservas y su estado (derivado de ver todas las reservas de su laboratorio y la información relacionada) **Aprobar** las dirigidas a él (HU-23). |
| Bloqueos por mantenimiento | **Ver** su efecto en la disponibilidad del laboratorio. **Recibir** notificaciones/correos por reagendamientos o cancelaciones por bloqueos. (HU-31 y HU-32) | **Ver** su efecto en la disponibilidad del laboratorio. **Recibir** notificaciones/correos por reagendamientos o cancelaciones por bloqueos. (HU-31 y HU-32) | **Crear, Ver, Modificar, **y **Eliminar** |
| Configuración (laboratorio, aforo, actividades, reglas, horarios, límite diario) | **No tiene acceso** | **No tiene acceso** | **CRUD completo** |
| Usuarios (nombre, correo) y roles | **Ver **solo los propios | **Ver **los propios. **Ver **los de los estudiantes asociados a sus prácticas (HU-21) | **Ver **todos. **Reasignar** ****roles (HU-02) |
| Auditoría / Logs | No | No | **Ver**, no modificable (HU-52 que incluye los registros de: HU-05,HU-06, HU-24,  HU-36, HU-37 y HU-38 |

# Reportes propuestos

A partir de los datos que se almacenan en la plataforma, se podrán generar reportes para apoyar la toma de decisiones. Cada reporte podrá ser exportado en formato .csv (HU-45).  
Se proponen los siguientes :

| **Reporte** | **Acceso** | **Objetivo y relación** | **Información necesaria** | **Cálculo y reglas** |
| --- | --- | --- | --- | --- |
| 01. Tablero de ocupación | Administrador | Porcentaje de ocupación por franja, día y actividad (*HU-41*).Evidenciar franjas subutilizadas o saturadas (*KPI 2A* y *KPI 2B*) | Capacidad del laboratorio, franjas generadas y bloqueos, reservas confirmadas (con la cantidad de horas) con asistentes registrados/confirmados, asistentes que sí se presentaron, duración de la franja. | Los cálculos y reglas están registrados en: -* KPI 2A* - *KPI 2B* |
| 02. Asistencia / Inasistencia | Administrador | Tasa de inasistencia y asistencia por actividad y periodo (*HU-42*).Evidenciar cuántas reservas no se aprovecharon (*KRI 1*) | Reservas confirmadas, inasistencia a las reservas, asistencia a las reservas, cantidad de personas en la reserva vs cantidad de personas que asistieron | Los cálculos y reglas están registrados en: -* KRI 1* |
| 03. Demanda | Administrador | Demanda por actividad y horas picos (*HU-43, HU-29*) | Reservas por actividad, según su estado (confirmado, sin confirmación, a la espera de confirmación/aprobación). Reservas por día. Reservas por hora. Solicitudes en cola por falta de asistentes en la solicitud(HU-29). Solicitudes en cola por falta de cupo. (HU-29) | Agrupar los siguientes totales:Total de reservas sin importar si se aprobaron/confirmaron o no. Total de reservas con confirmación Total de reservas a la espera de aprobación Total de reservas sin aprobación Total de reservas por actividad Total de solicitudes en cola por falta de asistentes en la solicitud Total de solicitudes en cola por falta de cupo Identificación de horas pico se hace por día y por reserva confirmada (si hay varios horarios con la misma cantidad de reservas confirmadas en el día, se muestran las dos horas pico) |
| 04. Cancelaciones y reagendamientos tardíos | Administrador | Cancelaciones y reagendamientos tardíos donde se visualizan las notas de los usuarios (*HU-44*) | Eventos de incumplimiento, con su nota creada, por cancelaciones y reagendamientos fuera de plazo. Incluye los siguientes datos: - tipo (cancelación/reprogramación) - fecha - id reserva - usuario de la reserva - version de las reglas aplicadas | Se deben mantener las siguientes reglas: - Listado de los registros más recientes a los últimos - Debe contar con filtros para cada uno de los datos (tipo, fecha {rango}, usuarios, versiones de las reglas |
| 05. Asistencia por prácticas de docente | Docente/Monitor | Analizar cumplimiento de grupos (*HU-21*) | Reservas con curso o grupo, actividad, fecha, asistentes declarados vs asistentes registrados, estado | Solo conteos, sin datos particulares de estudiantes |
| 06. Satisfacción (fuera del alcance del proyecto) | Administrador | Evidenciar oportunidades de mejora (*HU-46, HU-47, KPI 03*). | Respuestas a la encuesta de satisfacción con la fecha | Promedio de satisfacción por pregunta. Sin datos personales para no identificar a nadie. |
| 08. Auditoría de datos | Administrador | Realizar auditoría sobre los registros que se guardan para este propósito según las HU correspondientes | Información recolectada en las HU correspondientes. | Reglas definidas en las HU correspondientes |


# Cómo validar los datos

Las validaciones de datos se hacen en 3 etapas diferentes

- Frontend: para detectar errores  básicos antes de enviar información
- Backend: para comprobar las reglas y lógica de negocio. Es importante para validar nuevamente los datos que vienen del frontend, ya que no se puede confiar directamente en ellos porque podrían tener algún tipo de manipulación
- Base de datos: para garantizar la integridad mediante restricciones, permisos, claves y transacciones. Comportamiento ACID en postgreSQL.


# **Retención y ciclo de vida**

Los logs técnicos se conservan 12 meses, pero la retención de datos personales y auditoría está pendiente según la aplicación institucional (RNF-11)

# **Propiedad del dato**

El RACI de la Ley 1581 pone al administrador como responsable y a la Dirección de TI como aprobador.

# **Recuperación**

RQ-07 ya define RPO 24 h y RTO ≤ 4 h; esto va acomñado con Scripts para el backup y la conexión con el proveedor de servicios de BD Neon.

# Buenas prácticas

- Versionar código
- Documentar los pipelines
- Diseñar flujo claros y auditables
