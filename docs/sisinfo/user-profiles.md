# Fichas de perfil

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/9928724/Fichas+de+perfil) · ID `9928724` · versión 4 · 2026-10-15

Perfiles de uso de AgendaLab, alineados con Definiciones sobre el flujo esperado de la plataforma. Cada usuario tiene un único rol; el alta asigna Estudiante y el administrador puede reasignar uno de los roles existentes.

## Estudiante

Usuario que solicita actividades de laboratorio, de forma individual o para un grupo mediante una sola reserva.

| Necesidades | Funciones que utiliza | Puntos de dolor |
| --- | --- | --- |
| Consultar disponibilidad sin desplazamientos innecesarios; reservar, cancelar o reprogramar; recibir avisos oportunos y organizar su calendario. | Ingreso con cuenta institucional; catálogo de actividades y sus franjas; reserva con asistentes; capacitación previa cuando se requiere; consulta de reservas y presentación del QR dinámico único de la reserva confirmada. | Demoras por correo, desplazamientos a laboratorios cerrados y falta de claridad sobre requisitos y disponibilidad. |

## Docente / Monitor

Solicita actividades para grupos de cursos y consulta la asistencia de sus reservas, conforme al alcance de HU-20 y HU-21.

| Necesidades | Funciones que utiliza | Puntos de dolor |
| --- | --- | --- |
| Solicitar reservas grupales y consultar la asistencia del grupo. La guía de la práctica se coordina fuera de la plataforma y no afecta el agendamiento. | Ingreso con cuenta institucional; reservas grupales y consulta de sus prácticas; revisión y aprobación o rechazo de avales académicos asignados, con motivo y vencimiento de 24 horas corridas. La coordinación de la guía de prácticas se realiza fuera de AgendaLab. | Conflictos entre grupos, poca visibilidad sobre prerrequisitos y falta de trazabilidad de asistencia. |

## Encargado de laboratorio

Opera la agenda del laboratorio autorizado y atiende sus casos particulares.

| Necesidades | Funciones que utiliza | Puntos de dolor |
| --- | --- | --- |
| Agenda ordenada, revisión de solicitudes y bloqueo de franjas por mantenimiento. | Panel de agenda; aprobación de capacitaciones y solicitudes sujetas a seguimiento; reprogramación y bloqueos; escaneo de QR, asistencia efectiva y respaldo manual; consulta separada de las colas por falta de cupo y por mínimo incompleto. | Carga administrativa por correos repetitivos, registros dispersos e inasistencias que desaprovechan la capacidad. |

## Administrador del sistema de cada laboratorio

Gestiona las actividades y reglas de su propio laboratorio. La arquitectura admite varios laboratorios con esquemas independientes; las pruebas se realizan inicialmente en uno.

| Necesidades | Funciones que utiliza | Puntos de dolor |
| --- | --- | --- |
| Configurar actividades, aforo y reglas; reasignar roles existentes; disponer de reportes confiables y controlar el acceso a los datos. | Catálogo de actividades; horarios, mínimos y máximos; límite diario inicial de 2 actividades por estudiante, configurable; plazos iniciales de cancelación de 24 h y reprogramación de 12 h; activación, desactivación y cancelación de actividades; reasignación de un único rol por usuario; reportes de ocupación, asistencia, demanda, incumplimientos, exportación y satisfacción. | Falta de registros centralizados y riesgos de inconsistencias en periodos de demanda alta. |

**Límites:** el administrador no crea, edita ni elimina roles. Los cambios de reglas se aplican a reservas nuevas y no alteran las existentes. Los logs técnicos se conservan 12 meses para revisión manual. El acuerdo institucional sobre tratamiento de datos permanece pendiente.

## Adjuntos de la página

- [Customer Journey Map-Fichas de perfil-20261013-015800.png](attachments/10059808.png)
- [b815d610-e7f2-40c3-86d1-1875c384531f.png](attachments/9666741.png)
