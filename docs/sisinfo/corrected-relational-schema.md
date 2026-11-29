# Corrected Relational Schema

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/45383697/Corrected+Relational+Schema) · ID `45383697` · versión 1 · revisión de edición 2 · 2026-11-18

This schema converts the E-R model into a corrected relational design and explicitly addresses the seven issues identified in the draft.

The prototype keeps a single **USUARIO** table with a role attribute, while preserving the relationships required by the original model through foreign keys and associative tables.

# Relational schema

```
USUARIO(
  id_usuario PK,
  nombre,
  correo,
  telefono,
  rol
)
-- rol ∈ {ESTUDIANTE, DOCENTE_MONITOR, ADMIN_LABORATORIO}

LABORATORIO(
  id_laboratorio PK,
  nombre,
  ubicacion,
  capacidad,
  estado
)

FRANJA(
  id_franja PK,
  fecha,
  hora_inicio,
  hora_fin,
  estado
)

ACTIVIDAD(
  id_actividad PK,
  nombre,
  descripcion,
  participantes_minimo,
  participantes_maximo,
  requisitos_hardware,
  requisitos_software,
  implementos_requeridos,
  implementos_proporcionados
)

RESERVA(
  id_reserva PK,
  id_estudiante FK → USUARIO.id_usuario,
  id_docente_monitor FK → USUARIO.id_usuario,
  id_laboratorio FK → LABORATORIO.id_laboratorio,
  id_franja FK → FRANJA.id_franja,
  id_actividad FK → ACTIVIDAD.id_actividad,
  codigo_qr,
  estado,
  fecha_creacion
)

SOLICITUD(
  id_solicitud PK,
  id_estudiante FK → USUARIO.id_usuario,
  id_laboratorio FK → LABORATORIO.id_laboratorio,
  id_franja FK → FRANJA.id_franja,
  id_actividad FK → ACTIVIDAD.id_actividad,
  estado,
  fecha_solicitud,
  observaciones
)

VALIDACION_SOLICITUD(
  id_validacion PK,
  id_solicitud FK → SOLICITUD.id_solicitud,
  id_docente_monitor FK → USUARIO.id_usuario,
  fecha_validacion,
  resultado,
  comentario
)

NOTIFICACION(
  id_notificacion PK,
  id_usuario FK → USUARIO.id_usuario,
  mensaje,
  tipo,
  fecha_envio,
  leida
)

LOGS(
  id_log PK,
  id_admin_laboratorio FK → USUARIO.id_usuario,
  accion,
  detalle,
  fecha_hora
)

GESTION_LABORATORIO(
  id_gestion PK,
  id_admin_laboratorio FK → USUARIO.id_usuario,
  id_laboratorio FK → LABORATORIO.id_laboratorio,
  fecha_asignacion
)

LISTA_ESPERA(
  id_lista_espera PK,
  id_estudiante FK → USUARIO.id_usuario,
  id_laboratorio FK → LABORATORIO.id_laboratorio,
  id_franja FK → FRANJA.id_franja,
  id_actividad FK → ACTIVIDAD.id_actividad
)
```

# Corrections applied

1. **User roles:** The model keeps one **USUARIO** table with the attribute `rol`, but uses role-specific foreign keys where the E-R model distinguishes Estudiante, Docente/Monitor, and Administrador del laboratorio.
2. **“Hace” relationship:** The three-way relationship is represented in **RESERVA** with both `id_estudiante` and `id_docente_monitor`, linking the reservation to the student who requests it and the teacher/monitor involved.
3. **Código QR:** `codigo_qr` is stored in **RESERVA**, not in **LABORATORIO**.
4. **ACTIVIDAD attributes:** The grouped attributes were unfolded into atomic fields: `participantes_minimo`, `participantes_maximo`, `requisitos_hardware`, and `requisitos_software`. The attributes `implementos_requeridos` and `implementos_proporcionados` were also added.
5. **Duplicate FRANJA key in RESERVA:** The duplicate slot reference was removed. Only `id_franja` remains.
6. **LISTA\_ESPERA:** The invented attributes were removed. To keep the relation meaningful in relational form, only foreign keys that identify the waitlist request were included.
7. **Missing relationships:** The omitted relationships were restored as follows:
    - **Accede** → **LOGS** references the laboratory administrator through `id_admin_laboratorio`.
    - **Gestiona** → associative table **GESTION\_LABORATORIO** links administrator and laboratory.
    - **Valida** → associative table **VALIDACION\_SOLICITUD** links docente/monitor and solicitud.

# Design notes

- **RESERVA** models the operational reservation already created or approved.
- **SOLICITUD** models the request before validation.
- **VALIDACION\_SOLICITUD** records who validated a request and the outcome.
- **LISTA\_ESPERA** is kept minimal because the source model reportedly gives it no descriptive attributes and marks it outside the prototype scope.

# Recommended integrity rules

- Restrict `USUARIO.rol` to valid values only.
- Ensure `RESERVA.id_estudiante` references a user with role `ESTUDIANTE`.
- Ensure `RESERVA.id_docente_monitor` and `VALIDACION_SOLICITUD.id_docente_monitor` reference a user with role `DOCENTE_MONITOR`.
- Ensure `LOGS.id_admin_laboratorio` and `GESTION_LABORATORIO.id_admin_laboratorio` reference a user with role `ADMIN_LABORATORIO`.
- Consider a uniqueness rule on `(id_laboratorio, id_franja)` in **RESERVA** to prevent double reservation.
