# Producto y alcance

## Problema y objetivo

AgendaLab digitaliza la coordinación del uso de laboratorios. El proceso manual se apoya en correos, consultas, validaciones y registros dispersos. La propuesta organiza el catálogo, la disponibilidad, las solicitudes y la verificación de asistencia en un flujo trazable. Consulta el [SAM](sisinfo/sam.md), el [diagnóstico As-Is](sisinfo/diagrama-as-is.md) y el [Opportunity Solution Tree](sisinfo/opportunity-solution-tree.md).

## Roles

| Rol | Responsabilidades en la plataforma |
| --- | --- |
| Estudiante | Consulta actividades y requisitos, solicita una franja, consulta sus reservas y presenta el QR de una reserva confirmada. |
| Docente/Monitor | Gestiona los avales que se le asignan, reserva prácticas para un curso o grupo y consulta la asistencia de sus prácticas, según las HU correspondientes. |
| Administrador de laboratorio | Gestiona oferta, aforo, agenda y bloqueos de su laboratorio. Decide revisiones operativas y verifica asistencia. Puede reasignar roles entre los tres perfiles existentes. |

Cada usuario tiene un solo rol. Los nuevos usuarios ingresan como Estudiante. El inicio de sesión prevé Google OpenID Connect con una cuenta institucional verificada `@unal.edu.co`. Las historias de acceso y privacidad describen la aceptación de la política vigente y los límites para consultar datos personales. [Fichas de perfil](sisinfo/fichas-de-perfil.md) · [Product Backlog, HU-01 a HU-03](sisinfo/product-backlog.md)

## Alcance de entrega

- Se agenda una actividad en una franja de laboratorio. Una persona solicita por el grupo e indica cuántas personas asistirán. Los elementos de una actividad se describen en texto. El diseño contempla varios laboratorios con esquemas separados y plantea pruebas en uno solo, con un aforo de referencia de 60 personas.
- El recorrido que estructura el backlog es HU-01 → HU-05 → HU-06 → HU-08 → HU-10 → HU-13 → HU-15 → HU-35 → HU-36. Va del ingreso institucional a la verificación del acceso al laboratorio. Consulta en cada historia su alcance y sus criterios de aceptación.
- El backlog deja fuera de esta versión el rol superadmin, la integración con sistemas académicos y una aplicación móvil nativa (HU-48 a HU-50). La web adaptable y la app móvil nativa tienen alcances distintos.
- El Customer Journey Map describe la experiencia actual y la propuesta. Los objetivos de confirmación, ocupación, inasistencia y protección de datos se consultan en el Balanced Scorecard y se interpretan según sus fichas de cálculo.

[Product Backlog](sisinfo/product-backlog.md) · [Customer Journey Map](sisinfo/customer-journey-map.md) · [Gobernanza y Balanced Scorecard](sisinfo/gobernanza-y-bsc.md)
