# Modelo Relacional de AgendaLab

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/44007455/Modelo+Relacional+de+AgendaLab) · ID `44007455` · versión 1 · revisión de edición 3 · 2026-11-17

Conversión del contenido del whiteboard **Modelo Relacional** a tablas estructuradas de Confluence, manteniendo las entidades, relaciones, claves primarias y claves foráneas identificadas.

Se conservan los atributos y relaciones identificados en el material fuente. No se asignan tipos de datos porque el modelo E-R original no los especifica.

# Resumen del modelo

| Componente | Tipo | Observaciones | Estado de definición |
| --- | --- | --- | --- |
| USUARIO, ESTUDIANTE, DOCENTE\_MONITOR, ADMINISTRADOR\_LAB | Entidades principales y subtipos | Los subtipos heredan de USUARIO y no tienen atributos propios | DEFINIDO |
| LABORATORIO, ACTIVIDAD, FRANJA, RESERVA | Entidades operativas | Modelan la oferta, programación y uso del laboratorio | DEFINIDO |
| HACE, SOLICITUD, NOTIFICACION, LOGS | Relaciones materializadas y entidades de soporte | Incluyen trazabilidad, comunicación y relación ternaria | DEFINIDO |
| VALIDA, GESTIONA | Tablas asociativas 1:1 | Resuelven cardinalidades uno a uno | DEFINIDO |
| LISTA\_DE\_ESPERA | Entidad identificada | No tiene atributos ni relaciones especificadas en el origen | PENDIENTE |

# Tablas del modelo relacional

## USUARIO

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| usuario\_id | PK | — | Identificador principal del usuario |
| nota\_incumplimiento | Atributo | — | Registro de observaciones por incumplimiento |
| nombre\_completo | Atributo | — | Nombre del usuario |
| id\_google | Atributo | — | Identificador asociado a autenticación |
| url\_foto | Atributo | — | Ruta o enlace de foto de perfil |
| ultimo\_login | Atributo | — | Último acceso registrado |
| public\_id | Atributo | — | Identificador público |
| correo\_institucional | Atributo | — | Marcado con asterisco en el modelo fuente |
| esta\_activo | Atributo | — | Marcado con asterisco en el modelo fuente |

## ESTUDIANTE

| Campo | Rol | Referencia |
| --- | --- | --- |
| usuario\_id | PK, FK | USUARIO.usuario\_id |
| Tipo de entidad | Subtipo | USUARIO |

Sin atributos propios.

## DOCENTE\_MONITOR

| Campo | Rol | Referencia |
| --- | --- | --- |
| usuario\_id | PK, FK | USUARIO.usuario\_id |
| Tipo de entidad | Subtipo | USUARIO |

Sin atributos propios.

## ADMINISTRADOR\_LAB

| Campo | Rol | Referencia |
| --- | --- | --- |
| usuario\_id | PK, FK | USUARIO.usuario\_id |
| Tipo de entidad | Subtipo | USUARIO |

Sin atributos propios.

## LABORATORIO

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| laboratorio\_id | PK | — | Identificador principal del laboratorio |
| descripcion | Atributo | — | Descripción del laboratorio |
| aforo\_maximo | Atributo | — | Capacidad máxima |
| ubicacion | Atributo | — | Ubicación física |
| limite\_diario\_usuario | Atributo | — | Límite de uso diario por usuario |

## ACTIVIDAD

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| actividad\_id | PK | — | Identificador principal de la actividad |
| laboratorio\_id | FK | LABORATORIO.laboratorio\_id | Relación 1:N desde LABORATORIO |
| estado | Atributo | — | Estado de la actividad |
| duracion\_minutos | Atributo | — | Duración estimada |
| participantes\_minimo | Atributo | — | Mínimo de participantes |
| participantes\_maximo | Atributo | — | Máximo de participantes |
| descripcion | Atributo | — | Descripción de la actividad |
| requisitos\_guiada | Atributo | — | Condiciones para modalidad guiada |
| requisitos\_capacitacion | Atributo | — | Requisitos de capacitación |
| requisitos\_aval\_docente | Atributo | — | Necesidad de aval docente |
| requisitos\_aprobacion\_admin | Atributo | — | Necesidad de aprobación administrativa |
| implementos\_proporcionados | Atributo | — | Implementos suministrados |
| implementos\_requeridos | Atributo | — | Implementos requeridos al usuario |
| nota\_adicional | Atributo | — | Información complementaria |

## FRANJA

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| franja\_id | PK | — | Identificador principal de la franja |
| actividad\_id | FK | ACTIVIDAD.actividad\_id | Relación 1:N desde ACTIVIDAD |
| hora\_inicio | Atributo | — | Hora de inicio |
| hora\_finalizacion | Atributo | — | Hora de finalización |
| esta\_activa | Atributo | — | Indica disponibilidad de la franja |
| dias | Atributo | — | Días asociados |
| cupos | Atributo | — | Cupos ofrecidos |

## RESERVA

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| reserva\_id | PK | — | Identificador principal de la reserva |
| usuario\_id | FK | USUARIO.usuario\_id | Usuario que realiza o posee la reserva |
| laboratorio\_id | FK | LABORATORIO.laboratorio\_id | Laboratorio asociado |
| franja\_id | FK | FRANJA.franja\_id | Franja reservada |
| estado | Atributo | — | Estado de la reserva |
| hora\_inicio | Atributo | — | Hora efectiva o registrada de inicio |
| tipo | Atributo | — | Tipo de reserva |
| cantidad\_asistentes\_registrados | Atributo | — | Número registrado inicialmente |
| cantidad\_asistentes\_presentados | Atributo | — | Número de asistentes presentes |
| plazo\_cancelar | Atributo | — | Límite para cancelación |
| plazo\_reprogramar | Atributo | — | Límite para reprogramación |
| intentos\_validacion | Atributo | — | Conteo de intentos de validación |

## HACE

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| reserva\_id | PK, FK | RESERVA.reserva\_id | Parte de la clave compuesta |
| estudiante\_id | PK, FK | ESTUDIANTE.usuario\_id | Parte de la clave compuesta |
| docente\_monitor\_id | PK, FK | DOCENTE\_MONITOR.usuario\_id | Parte de la clave compuesta |

Materializa la relación ternaria entre reserva, estudiante y docente monitor.

## SOLICITUD

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| solicitud\_id | PK | — | Identificador principal de la solicitud |
| reserva\_id | FK | RESERVA.reserva\_id | Reserva relacionada |
| destinatario\_usuario\_id | FK | USUARIO.usuario\_id | Usuario destinatario |
| tipo | Atributo | — | Tipo de solicitud |
| estado | Atributo | — | Estado de la solicitud |
| nota\_destinatario | Atributo | — | Comentario del destinatario |
| nota\_estudiante | Atributo | — | Comentario del estudiante |

## NOTIFICACION

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| notificacion\_id | PK | — | Identificador principal de la notificación |
| usuario\_id | FK | USUARIO.usuario\_id | Usuario destinatario o asociado |
| reserva\_id | FK opcional | RESERVA.reserva\_id | Se indica como opcional en la fuente |
| solicitud\_id | FK opcional | SOLICITUD.solicitud\_id | Se indica como opcional en la fuente |
| mensaje | Atributo | — | Contenido de la notificación |
| fecha | Atributo | — | Fecha del evento |
| esta\_leida | Atributo | — | Indicador de lectura |
| tipo | Atributo | — | Clasificación de la notificación |

## LOGS

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| log\_id | PK | — | Identificador principal del registro |
| administrador\_id | FK | ADMINISTRADOR\_LAB.usuario\_id | Administrador responsable de la acción |
| fecha\_hora | Atributo | — | Marca temporal del evento |
| resultado | Atributo | — | Resultado de la acción |
| ip\_origen | Atributo | — | Dirección de origen |
| accion | Atributo | — | Acción ejecutada |
| entidad\_afectada | Atributo | — | Entidad impactada por la acción |

## VALIDA

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| administrador\_id | PK, FK | ADMINISTRADOR\_LAB.usuario\_id | Clave principal de la tabla asociativa |
| docente\_monitor\_id | FK UNIQUE | DOCENTE\_MONITOR.usuario\_id | Resuelve la cardinalidad 1:1 |

## GESTIONA

| Campo | Rol | Referencia | Notas |
| --- | --- | --- | --- |
| laboratorio\_id | PK, FK | LABORATORIO.laboratorio\_id | Clave principal de la tabla asociativa |
| administrador\_id | FK UNIQUE | ADMINISTRADOR\_LAB.usuario\_id | Resuelve la cardinalidad 1:1 |

## LISTA\_DE\_ESPERA

| Aspecto | Detalle | Estado |
| --- | --- | --- |
| Tipo | Entidad identificada en el modelo E-R original | REGISTRADO |
| Atributos | No se especifican atributos en el origen | PENDIENTE |
| Clave primaria | No se inventa una PK por ausencia de definición | PENDIENTE |

# Relaciones y convenciones

| Relación | Cardinalidad | Implementación relacional | Observación |
| --- | --- | --- | --- |
| USUARIO → NOTIFICACION | 1:N | FK usuario\_id en NOTIFICACION | Un usuario puede tener múltiples notificaciones |
| FRANJA → RESERVA | 1:N | FK franja\_id en RESERVA | Una franja puede asociarse a múltiples reservas |
| LABORATORIO → ACTIVIDAD | 1:N | FK laboratorio\_id en ACTIVIDAD | Un laboratorio ofrece múltiples actividades |
| ACTIVIDAD → FRANJA | 1:N | FK actividad\_id en FRANJA | Una actividad puede tener varias franjas |
| RESERVA → SOLICITUD | 1:N | FK reserva\_id en SOLICITUD | Una reserva puede generar varias solicitudes |
| ADMINISTRADOR\_LAB → LOGS | 1:N | FK administrador\_id en LOGS | Un administrador puede registrar múltiples acciones |
| ADMINISTRADOR\_LAB ↔ DOCENTE\_MONITOR | 1:1 | Tabla VALIDA | Se implementa con restricción UNIQUE |
| ADMINISTRADOR\_LAB ↔ LABORATORIO | 1:1 | Tabla GESTIONA | Se implementa con restricción UNIQUE |
