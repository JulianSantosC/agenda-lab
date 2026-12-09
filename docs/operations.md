# Reglas de operación

## Disponibilidad y solicitud

1. Consulta oferta y restricciones de la actividad, incluidas capacitaciones. La solicitud parte de una franja y un número de asistentes declarados.
2. Valida en servidor el máximo de la actividad, el aforo total, la vigencia de la franja, los bloqueos y las demás restricciones aplicables. Pueden coexistir actividades en la franja si la suma de asistentes cumple el aforo. La confirmación y la retención dejan evidencia y protegen contra sobreasignaciones y reintentos.
3. El límite diario parte de dos por estudiante y es configurable. Cuenta las actividades, capacitaciones y solicitudes activas en espera. Excluye las reservas canceladas. Al pasar de espera a reserva, cuenta la misma solicitud una sola vez.
4. La capacitación es una actividad reservable previa a la práctica. Puede admitir a una persona, consume aforo y una unidad del límite diario y requiere revisión del administrador. Una acreditación existente evita repetirla. El acompañamiento de una práctica guiada se coordina fuera de la plataforma.

[Product Backlog, HU-05 a HU-15 y HU-24](sisinfo/product-backlog.md) · [To-Be](sisinfo/to-be-diagram.md) · [RNF-04](sisinfo/non-functional-requirements.md)

## Aprobaciones y espera

- El aval académico responde al Docente/Monitor destinatario. El Administrador de laboratorio resuelve la revisión operativa, incluida capacitación y seguimiento. Si se requieren ambas revisiones, las dos deben ser favorables para confirmar.
- El vencimiento es el primero entre las **24 horas corridas desde el envío a aprobación** y el inicio de la franja. Todas las revisiones comparten el plazo. Un rechazo guarda el motivo, el vencimiento guarda la falta de respuesta, ambos notifican y liberan una sola vez el cupo retenido. El QR se habilita al confirmar.
- La cola **por falta de cupo** considera capacidad liberada por cancelación o reprogramación. La cola **por mínimo incompleto** agrupa solicitudes compatibles de la misma actividad y franja sin exceder sus límites. Ambas manejan orden de llegada, aceptación de alternativas y revalidación de requisitos y aprobaciones. Cada solicitud convertida genera su propia reserva y credencial.
- El worker procesa las asignaciones cada cinco segundos. Ante una liberación pendiente de procesar, la reserva directa o la reprogramación que compite por el cupo recibe `409 waitlist_allocation_pending`. Al reconsultar, la oferta refleja las reservas y retenciones asignadas. Las solicitudes que aún carecen de asistentes pasan a agrupación con su fecha de ingreso original.

[Product Backlog, HU-23, HU-27 a HU-29 y HU-51](sisinfo/product-backlog.md) · [To-Be](sisinfo/to-be-diagram.md) · [CP-26 y CP-28](sisinfo/test-case-matrix.md)

## Cambios, ingreso y seguimiento

- Los plazos predeterminados son 24 horas para cancelar y 12 horas para reprogramar, configurables por actividad. Los cambios tardíos atribuibles al titular de una reserva individual o de grupo se registran como incumplimientos. La reprogramación vuelve a evaluar la nueva franja y sus requisitos. La causa atribuible al laboratorio se registra como tal.
- La reserva confirmada tiene un QR dinámico único, incluso si incluye varios asistentes. Tiene validez hasta el fin de la franja. Cancelar o reprogramar invalida la credencial anterior. El administrador verifica los asistentes efectivos y cuenta con registro manual de respaldo.
- Para desplegar HU-28 y HU-35, aplica las migraciones de laboratorio antes de iniciar la API y el worker. Configura en ambos procesos la misma clave persistente `RESERVATION_QR_SIGNING_KEY` de 32 bytes aleatorios en hexadecimal. Guarda la clave con los secretos del ambiente. Cada titular consulta su QR en «Mis reservas» o «Mis prácticas».
- Al cierre se concilia la asistencia. La tasa de inasistencia usa reservas finalizadas con asistencia verificada. La corrección conserva ambos valores y contempla 48 horas hábiles, contando las 24 horas completas de cada día hábil.
- Al cierre de una reserva confirmada, la agenda permite confirmar la inasistencia tras comprobar los registros y el respaldo manual. Un conteo positivo impide confirmarla.
- Tres incumplimientos del mismo usuario en el mismo laboratorio generan una nota y un aviso en AgendaLab. Cada aprobación o rechazo administrativo de una reserva asignada descuenta una revisión. Si la reserva se cancela, vence o recibe un rechazo académico antes de esa decisión, la asignación pasa a la próxima reserva nueva. El seguimiento se completa con la tercera decisión. [Decisiones de HU-25](discrepancies.md)

[Product Backlog, HU-17 a HU-19, HU-25 a HU-26 y HU-35 a HU-38](sisinfo/product-backlog.md) · [To-Be](sisinfo/to-be-diagram.md) · [CP-27](sisinfo/test-case-matrix.md)
