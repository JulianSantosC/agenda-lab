# Mapa de API

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/28606474/Mapa+de+API) · ID `28606474` · versión 1 · revisión de edición 1000 · 2026-11-16

Se proponen los siguientes endpoints agrupados por los módulos definidos en [Arquitectura de software](software-architecture.md). Estos endpoints están sujetos a cambios a medida que se desarrolle el código del proyecto.

### Identidad y acceso

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /auth/google` | Botón “Ingresar con cuenta institucional” | Sin sesión |
| `GET /auth/google/callback` | Regreso del inicio de sesión | Retorno OIDC validado |
| `GET /me` | Cargar perfil y navegación permitida | Cualquier usuario autenticado |
| `POST /auth/logout` | Cerrar sesión | Cualquier usuario autenticado |
| `GET /laboratorios/{labId}/usuarios?busqueda=...` | Buscar personal del laboratorio o localizar por correo institucional exacto a una persona candidata a un rol de personal | Administrador del laboratorio |
| `PATCH /laboratorios/{labId}/usuarios/{usuarioId}/rol` | Reasignar rol | Administrador del laboratorio |

### Privacidad

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /privacidad/politica-vigente` | Consultar política antes de aceptar o desde cualquier pantalla | Consulta pública propuesta |
| `POST /me/aceptaciones-politica` | Aceptar explícitamente la política | Cualquier usuario autenticado, incluso sin aceptación previa |
| `GET /me/datos-personales` | Sección / botón ”Mis datos” | Titular |
| `GET /laboratorios/{labId}/solicitudes-datos` | Bandeja administrativa | Administrador del laboratorio |
| `PATCH /laboratorios/{labId}/solicitudes-datos/{solicitudId}` | Tramitar / atender solicitud | Administrador del laboratorio |

### Laboratorio y actividades

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /laboratorios` | Seleccionar laboratorio permitido | Cualquier usuario autenticado |
| `GET /laboratorios/{labId}` | Ver información del laboratorio | Cualquier usuario autenticado autorizado |
| `PATCH /laboratorios/{labId}` | Editar datos y aforo | Administrador del laboratorio |
| `GET /laboratorios/{labId}/actividades?estado=...` | Catálogo / administración de actividades | Cualquier usuario autenticado; catálogo operativo solo activas, otras vistas para Administrador del laboratorio |
| `GET /laboratorios/{labId}/actividades/{actividadId}` | Detalle de actividad | Cualquier usuario autenticado autorizado; inactivas según permiso administrativo |
| `POST /laboratorios/{labId}/actividades` | Crear actividad | Administrador del laboratorio |
| `PATCH /laboratorios/{labId}/actividades/{actividadId}` | Editar o desactivar actividad | Administrador del laboratorio |
| `GET /laboratorios/{labId}/actividades/{actividadId}/reglas` | Formulario de restricciones | Administrador del laboratorio |
| `POST /laboratorios/{labId}/actividades/{actividadId}/versiones-reglas` | Guardar una versión de reglas | Administrador del laboratorio |
| `GET /laboratorios/{labId}/actividades/{actividadId}/capacitaciones` | Consultar capacitaciones exigidas | Cualquier usuario autenticado autorizado |
| `PATCH /laboratorios/{labId}/actividades/{actividadId}/capacitaciones` | Definir capacitación requerida | Administrador del laboratorio |
| `POST /laboratorios/{labId}/impactos` | Previsualizar cambio de aforo, actividad, bloqueo o cancelación | Administrador del laboratorio |

### Agenda

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /laboratorios/{labId}/actividades/{actividadId}/horarios` | Configurar oferta semanal | Administrador del laboratorio |
| `PATCH /laboratorios/{labId}/actividades/{actividadId}/horarios` | Guardar horarios / excepciones | Administrador del laboratorio |
| `POST /laboratorios/{labId}/actividades/{actividadId}/cancelaciones` | Cancelar actividad y reservas afectadas | Administrador del laboratorio |
| `GET /laboratorios/{labId}/agenda?desde=...&hasta=...&actividadId=...` | Calendario diario / semanal del personal | Administrador del laboratorio |
| `GET /laboratorios/{labId}/bloqueos?desde=...&hasta=...` | Consultar bloqueos | Administrador del laboratorio |
| `POST /laboratorios/{labId}/bloqueos` | Confirmar bloqueo por mantenimiento | Administrador del laboratorio |
| `POST /laboratorios/{labId}/bloqueos/{bloqueoId}/levantamientos` | Quitar bloqueo | Administrador del laboratorio |

### Reservas y disponibilidad

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /laboratorios/{labId}/disponibilidad?actividadId=...&desde=...&hasta=...&asistentes=...` | Seleccionar franja | Estudiante o Docente/Monitor según operación habilitada |
| `POST /laboratorios/{labId}/reservas/evaluaciones` | Explicar restricciones / revisar antes de confirmar | Estudiante o Docente/Monitor para una solicitud; propietario o Administrador del laboratorio para cambio permitido |
| `POST /laboratorios/{labId}/reservas` | Confirmar solicitud de actividad o capacitación | Estudiante; Docente/Monitor para reserva de grupo |
| `GET /me/reservas?periodo=...&estado=...` | “Mis reservas” próximas / pasadas | Estudiante o Docente/Monitor, propietario |
| `GET /laboratorios/{labId}/reservas/{reservaId}` | Detalle de reserva | Propietario; Administrador del laboratorio |
| `POST /laboratorios/{labId}/reservas/{reservaId}/cancelaciones` | Confirmar cancelación | Propietario Estudiante o Docente/Monitor |
| `POST /laboratorios/{labId}/reservas/{reservaId}/reprogramaciones` | Cambiar franja | Propietario o Administrador del laboratorio |
| `GET /laboratorios/{labId}/reservas/{reservaId}/capacitaciones-elegibles` | Elegir capacitación previa | Propietario |

### Revisiones y seguimiento

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /laboratorios/{labId}/revisiones?estado=pendiente&tipo=...` | Bandeja de revisiones del Administrador del laboratorio o avales del docente | Administrador del laboratorio para revisión operativa; Docente/Monitor solo avales dirigidos a él |
| `GET /laboratorios/{labId}/revisiones/{revisionId}` | Revisar solicitud asignada | Responsable autorizado de la revisión |
| `POST /laboratorios/{labId}/revisiones/{revisionId}/decisiones` | Aprobar / rechazar | Administrador del laboratorio para su revisión; Docente/Monitor destinatario del aval |
| `GET /me/seguimiento` | Ver mi nota y revisiones restantes | Titular |
| `GET /laboratorios/{labId}/usuarios/{usuarioId}/seguimiento` | Consultar seguimiento durante gestión | Administrador del laboratorio |

### Listas de espera

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `POST /laboratorios/{labId}/listas-espera/solicitudes` | Entrar en espera por cupo o mínimo | Estudiante |
| `GET /me/solicitudes-espera` | Consultar mi posición y resultado | Estudiante propietario |
| `POST /laboratorios/{labId}/listas-espera/solicitudes/{solicitudId}/retiros` | Retirarme de la cola | Estudiante propietario |
| `GET /laboratorios/{labId}/listas-espera?actividadId=...&tipoCola=...` | Revisar colas del laboratorio | Administrador del laboratorio |

### Asistencia

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /laboratorios/{labId}/reservas/{reservaId}/credencial-qr` | Mostrar QR de mi reserva confirmada | Propietario |
| `POST /laboratorios/{labId}/ingresos` | Registrar ingreso mediante escaneo de QR | Administrador del laboratorio |
| `POST /laboratorios/{labId}/reservas/{reservaId}/asistencia` | Registrar asistentes efectivos o usar respaldo manual | Administrador del laboratorio |
| `GET /laboratorios/{labId}/reservas/{reservaId}/asistencia` | Verificación de asistencia | Administrador del laboratorio; propietario Docente/Monitor para sus prácticas |
| `PATCH /laboratorios/{labId}/reservas/{reservaId}/asistencia` | Corregir un registro existente con motivo y trazabilidad | Administrador del laboratorio |
| `POST /laboratorios/{labId}/reservas/{reservaId}/decisiones-realizacion` | Decidir ante asistentes menores al mínimo | Administrador del laboratorio |
| `GET /me/practicas/asistencia?cursoGrupo=...&desde=...&hasta=...` | Consultar asistencia de las reservas de grupo que hice como Docente/Monitor | Docente/Monitor propietario |

### Notificaciones

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /me/notificaciones?leida=...` | Bandeja e indicador de avisos | Cualquier usuario autenticado propietario |
| `PATCH /me/notificaciones/{notificacionId}` | Marcar aviso como leído | Propietario |
| `GET /laboratorios/{labId}/reservas/{reservaId}/calendario.ics` | “Agregar a mi calendario” | Propietario |

### Reportes

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /laboratorios/{labId}/reportes/ocupacion?desde=...&hasta=...&actividadId=...` | Tablero de ocupación | Administrador del laboratorio |
| `GET /laboratorios/{labId}/reportes/asistencia?desde=...&hasta=...` | Asistencia / inasistencia y comparación de periodos | Administrador del laboratorio |
| `GET /laboratorios/{labId}/reportes/demanda?desde=...&hasta=...` | Ranking y horas pico | Administrador del laboratorio |
| `GET /laboratorios/{labId}/reportes/incumplimientos?desde=...&hasta=...` | Cancelaciones tardías y notas | Administrador del laboratorio |
| `GET /laboratorios/{labId}/exportaciones?recurso=...&formato=csv&desde=...&hasta=...` | Exportar reportes o reservas | Administrador del laboratorio |
| `GET /laboratorios/{labId}/reservas/{reservaId}/encuesta` | Abrir encuesta de satisfacción | Estudiante propietario elegible |
| `POST /laboratorios/{labId}/reservas/{reservaId}/respuestas-encuesta` | Enviar encuesta tras la actividad | Estudiante propietario elegible |
| `GET /laboratorios/{labId}/reportes/satisfaccion?desde=...&hasta=...` | Resultados agregados de encuesta | Administrador del laboratorio |

### Auditoría

| Método y ruta | Pantalla / acción | Acceso |
| --- | --- | --- |
| `GET /laboratorios/{labId}/auditoria/eventos?desde=...&hasta=...&modulo=...&accion=...&actorId=...&tipoEntidad=...&entidadId=...&requestId=...&desde=...&hasta=...` | Consultar y filtrar la bitácora de auditoría | Administrador del laboratorio |
| `GET /laboratorios/{labId}/auditoria/eventos/{eventoId}` | Abrir el detalle de un evento de auditoría | Administrador del laboratorio |


### Uso de IA en este documento

Se utilizó ChatGPT, como apoyo para desarrollar y redactar el mapa de API de AgendaLab. La IA generó una propuesta inicial de endpoints REST, agrupaciones funcionales, permisos de acceso y explicaciones sobre el comportamiento esperado.   
La propuesta se revisó de forma iterativa mediante preguntas y observaciones del equipo hacia la IA. A partir de ellas, se reorganizaron los endpoints según los módulos de la arquitectura, se simplificaron las tablas y se escribieron los roles completos. El equipo orientó todos los ajustes y tomó decisiones cuando fue necesario.
