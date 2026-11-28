# Arquitectura de datos

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/20905987/Arquitectura+de+datos) · ID `20905987` · versión 2 · 2026-11-03

# **Evaluar y decidir**

### Sobre la información:

- Qué información debe conservarse y durante cuánto tiempo.  
**Opción:** Se conservarán los datos operativos y transaccionales del sistema: usuarios, roles, actividades, franjas horarias, reservas, listas de espera, avales, asistencias y reportes. Estos datos se mantendrán durante el ciclo de vida del laboratorio y, como mínimo, durante el período académico activo. Los logs de auditoría y trazabilidad se conservarán mínimo 12 meses para resolver discrepancias y soportar seguimiento institucional. El consentimiento de tratamiento de datos se conservará mientras la cuenta permanezca activa, incluyendo versión aceptada, fecha y hora.
- Quién puede crearla, consultarla, modificarla o eliminarla.  
**Opción:** Se aplicará control de acceso por roles. El estudiante podrá crear y gestionar sus propias reservas, consultar disponibilidad e historial y generar su QR. El docente o monitor podrá consultar reservas relacionadas con sus asignaturas o prácticas, crear reservas académicas grupales y otorgar o denegar avales. El encargado de laboratorio podrá validar asistencias, aprobar o rechazar solicitudes y supervisar la operación diaria. El administrador podrá configurar aforos, actividades, calendarios, bloqueos, roles y reportes. No se realizará borrado físico destructivo de registros transaccionales ni de auditoría; se usará borrado lógico o cambios de estado.
- Quién consulta la trazabilidad  
**Opción:** La trazabilidad operativa será consultada por administradores y encargados de laboratorio para revisar cambios de reservas, avales, asistencias, cancelaciones y acciones administrativas. Los logs técnicos y de seguridad estarán restringidos al equipo técnico autorizado y no estarán expuestos a usuarios finales ni a roles administrativos generales.

### Motor y tecnología de almacenamiento:

- Tipo de base de datos: relacional SQL, documental NoSQL u otra alternativa justificada.  
**Opción:** Relacional SQL, porque el sistema requiere integridad transaccional, relaciones claras entre usuarios, reservas, actividades, franjas y asistencias, además de consultas agregadas para reportes administrativos.
- Motor concreto: el producto que van a utilizar para almacenar y consultar los datos  
**Opción:** PostgreSQL.
- Modelo de almacenamiento: tablas y relaciones, documentos, colecciones u otras estructuras.  
**Opción:** Tablas y relaciones normalizadas, con llaves primarias y foráneas para representar usuarios, roles, actividades, franjas, reservas, listas de espera, asistencias, auditoría y reportes.
- Esquema y migraciones: cómo crearán, modificarán y versionarán la estructura durante los sprints.  
**Opción:** El esquema se gestionará mediante migraciones versionadas en el repositorio del proyecto. Cada cambio estructural de base de datos se asociará al sprint correspondiente y se aplicará de forma controlada en los entornos de desarrollo, pruebas y producción. Se utilizarán migraciones en SQL/TypeScript compatibles con Kysely para crear, modificar y revertir tablas, índices y restricciones.
- Acceso a los datos: cómo se conectará el backend con la base de datos y cómo se ejecutarán las consultas.  
**Opción:** El backend en NestJS se conectará a PostgreSQL mediante variables de entorno para credenciales y configuración de conexión. Las consultas se implementarán con Kysely para tener SQL tipado en TypeScript y se usará un pool de conexiones para optimizar el rendimiento.
- Gestión de transacciones: cómo garantizarán que operaciones relacionadas se completen correctamente.  
**Opción:** Se usarán transacciones ACID a nivel de base de datos y manejo de excepciones con bloques try-catch-rollback. Operaciones como crear una reserva, actualizar cupos y registrar auditoría se ejecutarán como una única unidad transaccional: si una parte falla, todos los cambios se revierten.
- Índices y rendimiento: qué consultas necesitarán optimizar y qué volumen de información esperan manejar.  
**Opción:** Se crearán índices sobre llaves foráneas y campos consultados con frecuencia, como usuario\_id, actividad\_id, franja\_id, fecha, estado y correo institucional. También se usarán índices compuestos para disponibilidad y reportes, por ejemplo (franja\_id, estado) y (fecha, estado). Para el piloto se espera un volumen moderado, con aforos de hasta 60 puestos por franja y alrededor de 20 usuarios concurrentes, manteniendo tiempos de respuesta menores a 2 segundos en operaciones principales.

### Integridad de los datos y reglas de negocio

- Comportamiento ante errores y operaciones incompletas.  
**Opción:** Ante cualquier error en una operación que involucre varias tablas, se hará rollback completo para evitar estados inconsistentes. El backend validará los datos de entrada antes de enviarlos a la base de datos mediante DTOs y reglas de negocio. Si falla una reserva, una asignación de lista de espera o una validación de asistencia, no se modificará el aforo ni se registrará una operación parcial.
- Definir concurrencia y manera de implementarla  
**Opción:** La concurrencia se controlará con transacciones y bloqueos a nivel de fila, especialmente al confirmar reservas sobre una franja horaria. Se podrá usar SELECT ... FOR UPDATE o mecanismos equivalentes para evitar que dos usuarios tomen simultáneamente el último cupo disponible. Además, se definirán restricciones únicas para impedir reservas duplicadas o solapadas de un mismo usuario.

### Historial y trazabilidad

Definir qué evidencia/registros se guardarán, y los datos con los que se guardarán.  
**Opción:** El historial será de tipo append-only: los eventos se insertan como nuevos registros y no se modifican ni eliminan. Cada evento guardará como mínimo id, fecha y hora en UTC, actor\_id, tipo de evento, entidad afectada, id de la entidad y detalle del cambio en formato JSON con valores anteriores y nuevos cuando aplique.

- Historial de cancelaciones y reprogramaciones.  
**Opción:** Se guardará quién realizó la acción, fecha y hora, reserva afectada, motivo, estado anterior, estado nuevo y, en reprogramaciones, franja anterior y franja nueva.
- Cambios de estado y sus motivos.  
**Opción:** Se registrará toda transición de estados, por ejemplo pendiente, aprobada, rechazada, cancelada o completada, junto con el motivo y el usuario o proceso que realizó el cambio.
- Cambios de fechas (nuevas y viejas)  
**Opción:** Se almacenarán fecha/franja anterior, fecha/franja nueva, motivo del cambio, actor responsable y marca de tiempo.
- Aprobaciones y rechazos, incluyendo quién tomó la decisión.  
**Opción:** Se registrará el identificador del docente, monitor, encargado o administrador que aprobó o rechazó la solicitud, junto con observaciones, fecha, hora y estado resultante.
- Registro de asistencia y validaciones de QR.  
**Opción:** Se guardará la hora exacta del escaneo, identificador de la reserva, usuario asistente, encargado que validó, resultado de la validación del QR y, si aplica, motivo de registro manual de contingencia.
- Acciones administrativas relevantes.  
**Opción:** Se registrarán cambios de aforo, creación o edición de actividades, bloqueo o suspensión de franjas, cambios de roles, modificaciones de calendario y ajustes de configuración del laboratorio.
- Intentos de notificación, resultados y errores.  
**Opción:** Se guardará destinatario, tipo de notificación, canal, fecha y hora, estado de envío, número de intento y detalle del error en caso de fallo.
- Historial de modificaciones de reglas, cuando corresponda.  
**Opción:** Se versionarán los cambios en reglas de reserva, requisitos de actividades, sanciones o restricciones. Las reglas nuevas aplicarán a reservas creadas después del cambio, conservando evidencia de la versión usada en reservas anteriores.

### Privacidad, seguridad y ciclo de vida de los datos

- Qué datos personales son estrictamente necesarios.  
**Opción:** Nombre completo, correo institucional, rol, identificador interno de usuario y datos asociados a reservas y asistencias. No se almacenarán datos sensibles, biométricos ni contraseñas locales.
- Qué datos provienen de la autenticación institucional y cuáles administra AgendaLab.  
**Opción:** De la autenticación institucional provienen el nombre, correo institucional y validación de identidad. AgendaLab administra roles internos, reservas, historial de asistencia, sanciones o bloqueos, consentimientos y configuración operativa del laboratorio.
- Cómo se relacionan las cuentas institucionales con los usuarios internos.  
**Opción:** El correo institucional verificado funcionará como identificador federado para vincular la cuenta institucional con el usuario interno. En el primer inicio de sesión se podrá crear automáticamente el perfil con rol inicial de estudiante, sujeto a ajustes por administradores.
- Qué información puede consultar cada rol.  
**Opción:** Los estudiantes solo consultan su información, reservas e historial. Docentes o monitores consultan reservas relacionadas con sus prácticas o asignaturas. Encargados consultan disponibilidad, asistencias y operación del laboratorio. Administradores consultan configuración, reportes, trazabilidad y datos necesarios para gestión institucional.
- Qué datos necesitan protección adicional.  
**Opción:** Tokens de sesión, códigos QR temporales, secretos de integración, credenciales de base de datos, logs de seguridad, datos de auditoría y cualquier información relacionada con permisos o roles.
- Cómo se manejarán el consentimiento, las solicitudes de corrección y los derechos de los titulares, cuando sean aplicables.  
**Opción:** En el primer inicio de sesión se solicitará aceptación de la política de tratamiento de datos, guardando versión, fecha y hora. El usuario podrá consultar sus datos básicos y solicitar corrección o actualización mediante el canal definido por el proyecto o la institución.
- Políticas de conservación, eliminación y anonimización.  
**Opción:** Los datos operativos se conservarán durante el período académico y el tiempo requerido para auditoría. La eliminación será lógica cuando se trate de datos transaccionales. Para análisis históricos, cuando ya no sea necesario identificar personas, se aplicará anonimización o agregación de datos.
- Copias de seguridad y recuperación de información.  
**Opción:** Se realizarán copias de seguridad automáticas, idealmente diarias, con objetivo de pérdida máxima de información de 24 horas y tiempo objetivo de recuperación de hasta 4 horas en un entorno limpio.
- Auditoría de accesos y operaciones sensibles.  
**Opción:** Se registrarán inicios de sesión, cambios de rol, intentos de acceso no autorizado, validaciones de QR, acciones administrativas y operaciones que modifiquen reservas, franjas o aforos.
- Cumplimiento de la Ley 1581 de 2012 y de las políticas institucionales aplicables.  
**Opción:** El tratamiento de datos se alineará con la Ley 1581 de 2012, aplicando principios de finalidad, libertad, veracidad, transparencia, acceso restringido, seguridad y confidencialidad. Además, se atenderán las políticas institucionales de protección de datos y seguridad de la información.

### Datos derivados e informes

Esto sería para la sección de administración y está relacionado directamente con las HU-41 a HU-44 y la HU-39.

- Qué indicadores se necesitan calcular: ocupación, demanda, inasistencias y franjas subutilizadas, entre otros.  
**Opción:** Se calcularán tasa de ocupación, demanda no satisfecha, número de reservas por actividad, tasa de inasistencia, franjas de mayor demanda, franjas subutilizadas, uso por tipo de usuario y asistencia real frente a reservas confirmadas.
- Qué datos de origen requiere cada indicador.  
**Opción:** Los indicadores se construirán a partir de reservas, asistencias, franjas horarias, actividades, aforos, listas de espera, usuarios y estados de solicitudes.
- Cómo se calcularán y actualizarán.  
**Opción:** Inicialmente se calcularán mediante consultas SQL agregadas y vistas de base de datos bajo demanda, filtradas por rango de fechas, actividad, laboratorio o estado. Más adelante se podrán usar vistas materializadas o procesos programados si el volumen aumenta.
- Qué períodos históricos deben conservarse.  
**Opción:** Los consolidados por período académico se conservarán al menos entre 3 y 5 años para soportar planeación, análisis de demanda y toma de decisiones institucionales.
- Quién podrá consultar o exportar los resultados.  
**Opción:** Los reportes podrán ser consultados y exportados por encargados de laboratorio y administradores. La exportación se realizará en formatos tabulares como CSV o Excel, respetando permisos y minimización de datos personales.
- Si basta con consultas sobre los datos operativos o si, más adelante, necesitarán estructuras específicas para analítica.  
**Opción:** Para el MVP y el piloto basta con consultas indexadas sobre la base operativa. Si el sistema crece a varios laboratorios o aumenta el volumen de datos, se recomienda evolucionar hacia una estructura analítica separada, como una réplica de lectura, vistas materializadas o un data mart.
