# Product Backlog

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/11141121/Product+Backlog) · ID `11141121` · versión 52 · 2026-11-17

**Qué contiene:** historias de usuario con criterios de aceptación, priorización MoSCoW y puntos pendientes de estimación y validación INVEST.  
**Plantilla de cada historia:** título · Como/Quiero/Para · Detalle adicional · Criterios de aceptación.  
Nota de Plantilla de cada historia: el campo “Detalle adicional”, en este documente base, se puso como parte de las Historias de Usuario. Sin embargo, en las Historias de Usuario manejadas en Jira, solo se colocará como un adicional en la sección de “Detalles”, para no ensuciar el contenido de cada Historias de Usuario.

---

## 1. Alcance y supuestos de diseño (según las Definiciones sobre el flujo esperado de la plataforma)

- **Qué se agenda:** *actividades* dentro de una lista. Cada actividad se reserva en una *franja horaria* del laboratorio.
- **Laboratorio y aforo:** la capacidad máxima del laboratorio es de **60 personas**. El aforo se valida solo con ese límite y con el máximo de cada actividad (la suma de asistentes en una franja no supera 60).
- **Quién reserva:** una sola persona hace la reserva e indica cuántas personas asistirán.
- **Roles fijos:** Estudiante, Docente/Monitor y Administrador de laboratorio. Cada usuario tiene un solo rol. El administrador de laboratorio puede **reasignar** roles; todo usuario nuevo entra como Estudiante. El rol superadmin no se implementará en esta versión (HU-48).
- **Un administrador de laboratorio en cada laboratorio:** gestiona las actividades y reglas de su laboratorio.
- **Arquitectura multi-laboratorio:** se diseña para varios laboratorios, cada uno en un esquema separado. **Las pruebas se hacen en un único laboratorio.**
- **Sin inventario:** cada actividad tiene una lista de elementos en texto, editable e independiente del número de asistentes.
- **Inicio de sesión propuesto:** Google mediante OpenID Connect / OAuth 2.0, limitado a cuentas verificadas @unal.edu.co. La integración está pendiente de prueba; no se afirma que ya funcione ni que su configuración esté exenta de requisitos institucionales.

**Estados de la reserva y de otros objetos** (la matriz de RNF pide definir estados antes de desarrollar):

| **Objeto** | **Estados** |
| --- | --- |
| Reserva | Pendiente (de aprobación) → Confirmada → *(tras la franja)* Asistió · No asistió · Sin registrar · No realizada. Salidas: Cancelada por el usuario (oportuna o tardía) · Cancelada por el laboratorio · Rechazada · Expirada. |
| Lista de espera | En espera → Añadida a la actividad · Expirada · Retirada |
| Nota de usuario | Nota de seguimiento por 3 incumplimientos acumulados: cancelación tardía, reprogramación tardía o inasistencia. |
| Actividad | Activa · Inactiva · Cancelada |

---

## 2. Distribución general de HU

**Distribución:** 51 historias: **23 Must**, **18 Should**, **7 Could** y **3 Won't (esta versión)**.

**Historias de Usuario que dan el esqueleto:** HU-01 → HU-05 → HU-06 → HU-08 → HU-10 → HU-13 → HU-15 → HU-35 → HU-36. Permite demostrar el flujo (ingresar, ver franjas, reservar, validar ingreso).

---

## 3. Resumen del backlog

| **Épica** | **Historias** |
| --- | --- |
| **EP-01** Autenticación, roles y privacidad | HU-01 a HU-03 |
| **EP-02** Catálogo de actividades y configuración del laboratorio | HU-05 a HU-12 |
| **EP-03** Disponibilidad y reservas | HU-13 a HU-22 |
| **EP-04** Aprobaciones, reglas de comportamiento y lista de espera | HU-23 a HU-29 y HU-51 |
| **EP-05** Notificaciones | HU-30 a HU-34 |
| **EP-06** Control de asistencia | HU-35 a HU-38 |
| **EP-07** Administración, reportes y trazabilidad | HU-39 a HU-47 |

| **ID** | **Historia** | **Actor** | **MoSCoW** |
| --- | --- | --- | --- |
| HU-01 | Autenticación con cuenta institucional | Todos | **Must** |
| HU-02 | Reasignar el rol de un usuario | Administrador de laboratorio | **Must** |
| HU-03 | Aceptación de la política de tratamiento de datos personales | Todos | **Must** |
| HU-05 | Configuración de datos y aforo del laboratorio | Administrador de laboratorio | **Must** |
| HU-06 | Registro y gestión de actividades del laboratorio | Administrador de laboratorio | **Must** |
| HU-07 | Configuración de reglas y restricciones por actividad | Administrador de laboratorio | **Must** |
| HU-08 | Definición de horarios y disponibilidad semanal por actividad | Administrador de laboratorio | **Must** |
| HU-09 | Cancelar una actividad que ya está reservada | Administrador de laboratorio | Should |
| HU-10 | Consultar el catálogo de actividades y sus requisitos | Estudiante | **Must** |
| HU-11 | Definir las capacitaciones de una actividad | Administrador de laboratorio | Must |
| HU-12 | Agendar la capacitación que exige una actividad | Estudiante | Must |
| HU-13 | Visualización de franjas horarias disponibles | Estudiante | **Must** |
| HU-14 | Entender por qué no se puede reservar | Estudiante | Should |
| HU-15 | Creación de reserva con número de asistentes | Estudiante | **Must** |
| HU-16 | Consultar reservas hechas | Estudiante | **Must** |
| HU-17 | Cancelar reserva | Estudiante | **Must** |
| HU-18 | Reprogramar una reserva hecha | Estudiante | Should |
| HU-19 | Reprogramar cualquier reserva del laboratorio | Administrador de laboratorio | Should |
| HU-20 | Reservar una actividad para un grupo | Docente/Monitor | Should |
| HU-21 | Consultar la asistencia de mis prácticas | Docente/Monitor | Could |
| HU-22 | Decidir si una práctica se realiza cuando no se completa el mínimo | Administrador de laboratorio | Should |
| HU-23 | Aprobar o rechazar solicitudes de reserva | Administrador de laboratorio | Must |
| HU-24 | Limitar las reservas diarias por estudiante | Administrador de laboratorio | Should |
| HU-25 | Registrar una nota cuando un usuario acumula tres incumplimientos | Administrador de laboratorio | Should |
| HU-26 | Revisar las siguientes tres reservas de un usuario con nota | Administrador de laboratorio | Should |
| HU-27 | Ingresar a la lista de espera por cupo o mínimo incompleto | Estudiante | Should |
| HU-28 | Asignar cupo o agrupar solicitudes desde listas de espera | Estudiante | Should |
| HU-29 | Ver las listas de espera de mi laboratorio | Administrador de laboratorio | Could |
| HU-30 | Recibir confirmación por correo de mis reservas y cancelaciones | Estudiante | **Must** |
| HU-31 | Ver mis notificaciones en la plataforma | Todos | Should |
| HU-32 | Ser avisado de cambios hechos por el laboratorio | Estudiante | **Must** |
| HU-33 | Recibir un recordatorio antes de mi reserva | Estudiante | Should |
| HU-34 | Agregar mi reserva a mi calendario | Estudiante | Should |
| HU-35 | Generación de código QR para ingreso | Estudiante | **Must** |
| HU-36 | Validación de ingreso mediante escaneo de QR | Administrador de laboratorio | **Must** |
| HU-37 | Registrar la asistencia de una reserva | Administrador de laboratorio | **Must** |
| HU-38 | Corregir un registro de asistencia | Administrador de laboratorio | Should |
| HU-39 | Ver la agenda de mi laboratorio | Administrador de laboratorio | **Must** |
| HU-40 | Bloquear franjas por mantenimiento | Administrador de laboratorio | **Must** |
| HU-41 | Ver el tablero de ocupación del laboratorio | Administrador de laboratorio | Should |
| HU-42 | Ver la asistencia y la inasistencia | Administrador de laboratorio | Should |
| HU-43 | Ver la demanda por actividad y las horas pico | Administrador de laboratorio | Could |
| HU-44 | Ver cancelaciones tardías y usuarios con nota | Administrador de laboratorio | Could |
| HU-45 | Exportar datos | Administrador de laboratorio | Could |
| HU-46 | Responder la encuesta de satisfacción | Estudiante | Could |
| HU-47 | Consultar el reporte de satisfacción | Administrador de laboratorio | Could |
| HU-48 | Gestionar laboratorios con el rol superadmin | Equipo de desarrollo | **Won't** |
| HU-49 | Integrar AgendaLab con sistemas académicos | Equipo de desarrollo | **Won't** |
| HU-50 | Usar una aplicación móvil nativa | Usuario | **Won't** |
| HU-51 | Solicitar y resolver el aval docente digital | Docente/Monitor | Must |

---

## 4. Historias de usuario

---

# EP-01 · Autenticación, roles y privacidad

### HU-01 · Autenticación con cuenta institucional

**MoSCoW:** Must

**Como** usuario de la Facultad (estudiante, docente/monitor o administrador de laboratorio)
**quiero** ingresar con mi cuenta institucional @unal.edu.co
**para** acceder de forma confiable sin necesidad de gestionar una nueva contraseña.

**Detalle adicional:** La autenticación usa el inicio de sesión con Google. AgendaLab no guarda contraseñas. Todo usuario nuevo queda con rol Estudiante (ver HU-02).

**Criterios de aceptación**

- El botón "Ingresar con cuenta institucional" lleva al inicio de sesión de Google y regresa con la sesión iniciada.
- Solo se aceptan cuentas del dominio @unal.edu.co con correo verificado; las demás reciben un mensaje de rechazo y no se crea usuario. La validación se hace en el servidor, no solo en la pantalla. El inicio de sesión con cuentas @unal.edu.co fue probado y funciona.
- En el primer ingreso se crea el perfil con los datos mínimos (nombre y correo) y rol Estudiante.
- La plataforma no almacena contraseñas.
- Si Google no responde o rechaza el acceso, se muestra un mensaje claro y el evento queda registrado.

---

### HU-02 · Reasignar el rol de un usuario

**MoSCoW:** Must

**Como** administrador de laboratorio
**quiero** reasignar el rol de un usuario entre los roles existentes
**para** que cada persona tenga únicamente las funciones que le corresponden en la plataforma.

**Detalle adicional:** Roles fijos: Estudiante, Docente/Monitor y Administrador de laboratorio. El administrador de laboratorio solo puede reasignar roles; no puede crearlos, editarlos ni eliminarlos. Todo usuario nuevo entra como Estudiante y el administrador de laboratorio lo reasigna si pertenece a otro rol.

**Criterios de aceptación:**

- Se puede buscar un usuario registrado por nombre o correo y cambiar su rol a uno de los cuatro existentes.
- El nuevo rol se aplica de inmediato a las operaciones siguientes del usuario.
- Cada cambio queda registrado (quién, a quién, cuándo, rol anterior y nuevo).
- Un administrador de laboratorio no puede quitarse a sí mismo el rol si es el único administrador de laboratorio de su laboratorio.

---

### HU-03 · Aceptación de la política de tratamiento de datos personales

**MoSCoW:** Must

**Como** usuario de la plataforma,  
**quiero** consultar y autorizar explícitamente el tratamiento de mis datos personales según la Ley 1581 de 2012,  
**para** tener control sobre mi información y conocer las finalidades de su uso antes de ingresar al sistema.

**Detalle adicional:** La política debe estar validada según los lineamientos de protección de datos de la Universidad e incluir responsable, finalidad, canal de contacto y derechos del titular.  
No se solicitarán ni tratarán datos de carácter sensible (biométricos, salud, etc.).

**Criterios de aceptación:**

- En el primer acceso a la plataforma, el sistema despliega la Política de Tratamiento de Datos Personales y bloquea el acceso a otras funciones hasta que el usuario la acepte.
- Al aceptar, el sistema guarda el registro de la autorización almacenando el ID del usuario, la fecha/hora exacta y la versión del texto aceptado.
- Si la política cambia de versión, se solicita de nuevo.
- La política se puede consultar desde cualquier pantalla.
- Cada campo que se recolecta tiene finalidad y acceso documentados; no se solicitan datos sensibles (salud, biometría u otros).
- Si se publica una nueva versión de la política, el sistema vuelve a solicitar la aceptación obligatoria al siguiente inicio de sesión del usuario.

---

# EP-02 · Catálogo de actividades y configuración del laboratorio

### HU-05 · Configuración de datos y aforo del laboratorio

**MoSCoW:** Must

**Como** Administrador de laboratorio,  
**quiero** registrar y actualizar la información general de mi laboratorio y su aforo máximo,  
**para** que la plataforma aplique el límite correcto de capacidad en la gestión de reservas.

**Detalle adicional:** El aforo máximo debe definirse como un valor numérico entero positivo (ej. 60 personas para el laboratorio de prueba).  
La plataforma se diseña para varios laboratorios con datos separados (esquema propio), cada uno con su administrador de laboratorio; en este proyecto se prueba con uno solo.

**Criterios de aceptación:**

- El Administrador de laboratorio puede consultar y modificar el nombre, ubicación, descripción y capacidad máxima de personas de su laboratorio.
- El campo de capacidad máxima exige un valor numérico entero mayor que cero. Si se ingresa un valor no válido, el sistema impide guardar y muestra un mensaje explicativo.
- El sistema guarda un registro de auditoría con el usuario, la fecha/hora, los valores modificados en la configuración del laboratorio y la versión de las reglas (la versión es un identificador autoincremental con iniciales “CL-” asignado por el sistema.

---

### HU-06 · Registro y gestión de actividades del laboratorio

**MoSCoW:** Must

**Como** administrador de laboratorio
**quiero** registrar las actividades que ofrece mi laboratorio, con sus datos y requisitos
**para** que los estudiantes sepan exactamente qué pueden reservar y qué necesitan.

**Detalle adicional:** cada actividad define nombre, descripción, duración, mínimo/máximo, elementos (en formato texto), capacitación requerida, práctica guiada informativa, estado y notas. También indica si requiere aval docente y el docente/monitor destinatario de esa revisión. La guía de la práctica se coordina fuera de la plataforma; el aval digital sí se gestiona en AgendaLab (HU-51).  
una actividad no deshabilita las demás actividades del laboratorio. La coordinación de una práctica guiada por docente o monitor es externa a AgendaLab y no interviene en la disponibilidad ni en la aprobación de reservas.

**Criterios de aceptación:**

- Se puede crear y editar una actividad con los campos anteriores. Obligatorios: nombre, descripción y máximo; el mínimo es mayor o igual a 1 y no supera el máximo.
- El máximo de la actividad no puede superar la capacidad del laboratorio.
- La lista de elementos admite varios ítems de texto y no controla existencias.
- Los indicadores de práctica guiada y de capacitación se guardan como sí/no.
- Una actividad inactiva no aparece en el catálogo ni admite reservas nuevas; las reservas ya hechas no se alteran.
- Si un cambio (por ejemplo, bajar el máximo) afecta reservas futuras, el sistema lo advierte y las lista.
- Solo el administrador de laboratorio puede crear o editar; cada cambio queda registrado.

---

### HU-07 · Configuración de reglas y restricciones por actividad

**MoSCoW:** Must

**Como** administrador de laboratorio
**quiero** configurar por actividad sus plazos y reglas (anticipación mínima, plazos de cancelación y reprogramación, límite por franja y aprobación)
**para** que cada actividad se ajuste a la preparación que necesita el laboratorio sin depender de programadores.

**Detalle adicional:** anticipación mínima 0, máxima 7 días, cancelación 24 h y reprogramación 12 h, configurables por actividad. Se configuran límites por franja, aprobación del administrador de laboratorio y aval docente. Las revisiones de capacitación, seguimiento y aval deben completarse antes de confirmar. El plazo de aprobación es 24 horas corridas desde su solicitud; el inicio de la franja limita siempre la confirmación.

**Criterios de aceptación:**

- Cada actividad tiene: anticipación mínima (por defecto 0), anticipación máxima (por defecto 7 días), plazo de cancelación (24 h), plazo de reprogramación (12 h), límite de veces por franja y "requiere aprobación" (no por defecto); todos editables.
- Se valida que los valores sean números mayores o iguales a 0 y que el límite por franja sea al menos 1.
- Los cambios aplican solo a reservas nuevas. Antes de guardar un cambio de regla, se advierte al administrador de laboratorio que no afectará las reservas ya hechas.
- Una solicitud que incumple las reglas de la actividad se rechaza con un mensaje claro
- Reservar exactamente en el límite de una franja horaria se acepta, si la actividad no tiene otros requisitos de tiempo.
- El sistema guarda un registro de auditoría con el usuario, la fecha/hora, los valores modificados en las reglas y restricciones por actividad, y la versión de las reglas (la versión de las reglas es un identificador autoincremental asignado por el sistema con iniciales “CA-“.

---

### HU-08 · Definición de horarios y disponibilidad semanal por actividad

**MoSCoW:** Must

**Como** administrador de laboratorio
**quiero** definir los días y horas en que se ofrece cada actividad
**para** que el sistema genere las franjas reservables y no haya agendas dispersas ni cruces.

**Detalle adicional:** Los horarios se definen por actividad, e incluyen el horario en el que se pueden solicitar reservas. El administrador de laboratorio configura ese horario, la duración de la actividad y las excepciones por fecha (festivos, recesos). 

**Criterios de aceptación:**

- Se define por actividad un horario semanal (días, hora de inicio y hora de fin) en el que se pueden solicitar reservas, y excepciones por fecha.
- La duración configurada para la actividad determina la duración de cada franja generada.
- El sistema genera las franjas a partir del horario.
- No se permiten franjas superpuestas de la misma actividad.
- Los cambios de horarios o duración se aplican a nuevas reservas y no alteran las existentes.

---

### HU-09 · Cancelar una actividad que ya está reservada

**MoSCoW:** Should

**Como** administrador de laboratorio
**quiero** cancelar definitivamente una actividad aunque tenga reservas futuras
**para** retirarla de la oferta sin dejar estudiantes con reservas imposibles de atender.

**Detalle adicional:** Las Definiciones permiten al administrador de laboratorio activar, desactivar o cancelar actividades. Desactivar y activar se resuelve en HU-06; esta historia cubre la cancelación con reservas existentes.

**Criterios de aceptación:**

- Cancelar exige confirmación y un motivo obligatorio.
- La actividad deja de aparecer en el catálogo y no admite reservas nuevas.
- Se listan las reservas futuras afectadas, que pasan a "Cancelada por el laboratorio" (no cuentan como cancelación tardía ni inasistencia).
- Una actividad cancelada no se puede reactivar; para volver a ofrecerla se debe crear una actividad nueva.

---

### HU-10 · Consultar el catálogo de actividades y sus requisitos

**MoSCoW:** Must

**Como** estudiante
**quiero** ver las actividades del laboratorio con su descripción, requisitos y reglas
**para** elegir la actividad correcta sin escribir un correo ni ir a preguntar.

**Detalle adicional:** Un punto de acceso claro y reglas visibles antes de reservar.

**Criterios de aceptación:**

- Se listan las actividades activas, con búsqueda por nombre.
- Cada actividad muestra descripción, mínimo y máximo de asistentes, lista de elementos, si es guiada y notas.
- Se muestran los plazos de cancelación y reprogramación y si requiere aprobación.
- Si requiere capacitación, se indica de forma visible antes de reservar.
- Las actividades inactivas o canceladas no aparecen.

---

### HU-11 · Definir las capacitaciones de una actividad

**MoSCoW:** Must

**Como** administrador de laboratorio
**quiero** ofrecer capacitaciones (horarios y cupo máximo) para las actividades que las requieren
**para** que los estudiantes puedan habilitarse antes de su práctica.

**Detalle adicional:** La capacitación se solicita como cualquier otra actividad, debe agendarse antes de la práctica y requiere aprobación del administrador de laboratorio del laboratorio, quien verifica personalmente y fuera del sistema la disponibilidad horaria. No tiene mínimo de estudiantes (puede ir uno solo); el máximo es modificable por el administrador de laboratorio y ocupa aforo.

**Criterios de aceptación:**

- Para una actividad marcada con "requiere capacitación" se definen las franjas de capacitación y su cupo máximo (mayor o igual a 1); no hay mínimo.
- Cambiar el cupo máximo no afecta a los ya inscritos

---

### HU-12 · Agendar la capacitación que exige una actividad

**MoSCoW:** Must

**Como** estudiante
**quiero** agendar la capacitación requerida por la actividad que voy a reservar
**para** poder hacer la práctica de forma segura y habilitada.

**Detalle adicional:** Si se requiere capacitación, se le debe indicar al estudiante y permitirle agendarla como cualquier otra actividad en un horario disponible, siempre antes de la hora de inicio de la actividad reservada. La solicitud requiere aprobación del administrador de laboratorio del laboratorio, quien verifica personalmente y fuera del sistema si el horario es viable.

**Criterios de aceptación:**

- Al reservar una actividad que requiere capacitación, el sistema lo indica y ofrece agendarla.
- Solo ofrece franjas de capacitación que terminan antes del inicio de la actividad reservada.
- La capacitación no exige mínimo de asistentes y se rechaza si supera el cupo máximo.
- La capacitación queda pendiente de aprobación del administrador de laboratorio y aparece en "mis reservas" con ese estado.
- La capacitación cuenta para el límite diario de reservas del estudiante.
- Si se confirma la cancelación de la capacitación, también se cancela la reserva de la práctica.
- La capacitación respeta las reglas generales (por ejemplo, no solaparse con otra reserva del mismo estudiante).

---

# EP-03 · Disponibilidad y reservas

### HU-13 · Visualización de franjas horarias disponibles

**MoSCoW:** Must

**Como** estudiante
**quiero** consultar únicamente las franjas horarias disponibles para la actividad seleccionada
**para** agendar mi actividad sin desplazarme y asegurar el agendamiento.

**Detalle adicional:** Disponibilidad en tiempo real filtrada por las reglas: cupo restante de la actividad (límite de veces por franja), aforo del laboratorio (60), anticipación mínima, bloqueos y estado de la actividad.

**Criterios de aceptación:**

- Muestra solo franjas con cupo suficiente (aforo del laboratorio y límite de veces de la actividad por franja).
- Excluye franjas que incumplen la anticipación mínima o están bloqueadas.
- Si no hay franjas, indica la próxima fecha con disponibilidad.

---

### HU-14 · Entender por qué no se puede reservar

**MoSCoW:** Should

**Como** estudiante
**quiero** que el sistema me explique la razón cuando no puedo reservar una actividad o franja
**para** saber qué hacer en lugar de quedarme con un calendario vacío o un error confuso.

**Detalle adicional:** Responde a la falta de claridad en las reglas de disponibilidad.

**Criterios de aceptación:**

- Cuando no se puede reservar, se indica el motivo (sin cupo, fuera de la anticipación mínima, límite de dos actividades al día, actividad inactiva, requiere capacitación, requiere aprobación por tener una nota).
- Para cada motivo se sugiere qué hacer (otra franja, cancelar una reserva, capacitarse, lista de espera).
- No revelar datos de otros usuarios.

---

### HU-15 · Creación de reserva con número de asistentes

**MoSCoW:** Must

**Como** estudiante
**quiero** reservar una actividad en una franja indicando cuántas personas irán conmigo
**para** asegurar el espacio de trabajo para mí o para mi grupo con una sola reserva.

**Detalle adicional:** una persona solicita la reserva para sus asistentes.

**Criterios de aceptación:**

- Se elige actividad, franja y número de asistentes (mayor o igual al mínimo y menor o igual al máximo) y se confirma.
- Se valida el aforo: la suma de asistentes de la franja no supera la capacidad del laboratorio y se respeta el límite de veces de la actividad por franja.
- El sistema impide que un estudiante cree una nueva reserva en una franja horaria donde ya cuenta con otra reserva activa
- Un estudiante no puede tener dos reservas que se solapen en el tiempo.
- La reserva guarda usuario, actividad, franja, número de asistentes y el instante de solicitud y de confirmación.
- Muestra una confirmación en pantalla con código de referencia. Si requiere aprobación, la reserva queda "Pendiente" y se aclara que esto no equivale a aprobación.

---

### HU-16 · Consultar reservas hechas

**MoSCoW:** Must

**Como** estudiante
**quiero** ver mis reservas próximas y pasadas con su estado
**para** saber qué tengo agendado y qué debo hacer.

**Criterios de aceptación:**

- Se listan las reservas próximas y pasadas con actividad, franja, número de asistentes y estado.
- Cada reserva muestra los plazos para cancelar y reprogramar y si ya vencieron.
- El estudiante solo ve sus propias reservas.

---

### HU-17 · Cancelar reserva

**MoSCoW:** Must

**Como** estudiante
**quiero** cancelar una reserva que ya no voy a usar
**para** liberar el cupo para otros y evitar quedar como inasistente.

**Detalle adicional:** Plazo de cancelación por defecto: 24 h antes del inicio (ajustable por actividad). Fuera del plazo se permite cancelar, se registra como tardía y se notifica al usuario.

**Criterios de aceptación:**

- Se puede cancelar una reserva futura con confirmación explícita.
- El sistema indica si la cancelación es oportuna o tardía antes de confirmar.
- Fuera de plazo, la cancelación se guarda como tardía y se notifica al usuario que la hizo.
- Se registra el tipo (oportuna o tardía), el actor y el instante.
- No se puede cancelar una reserva cuya franja ya inició.
- Cada cancelación queda registrada (actor, instante, acción y entidad).

---

### HU-18 · Reprogramar una reserva hecha

**MoSCoW:** Should

**Como** estudiante
**quiero** Reprogramar una reserva hecha a otra franja disponible
**para** no perder mi práctica cuando mi plan cambia.

**Detalle adicional:** El estudiante puede reprogramar sus propias reservas. El plazo por defecto es de 12 h antes del inicio y es ajustable por actividad.

**Criterios de aceptación:**

- Se elige una nueva franja entre las disponibles (HU-13) y se confirma el reagendamiento.
- Se validan el aforo, la disponibilidad y las reglas de la actividad.
- Si se reprograma fuera del plazo, se registra como "reagendamiento tardío" y se notifica al estudiante.
- Cada reagendamiento queda registrado.

---

### HU-19 · Reprogramar y cancelar cualquier reserva del laboratorio

**MoSCoW:** Should

**Como** administrador de laboratorio
**quiero** Reprogramar cualquier reserva del laboratorio a otra franja disponible
**para** resolver cambios por petición del estudiante o por necesidades del laboratorio sin que se pierda la práctica.

**Detalle adicional:** El administrador de laboratorio puede reprogramar todas las reservas de su laboratorio cuando sea necesario.  
Aunque el objetivo de esta HU-19 es permitir la reprogramación para evitar cancelar reservas a los estudiantes. El administrador de laboratorio también puede cancelarlas bajo su criterio.

**Criterios de aceptación:**

- Desde la agenda, el administrador de laboratorio elige una nueva franja con cupo, respetando aforo, mínimos y reglas.
- Si el reagendamiento lo inicia el estudiante fuera del plazo, se registra como tardío; si la causa es del laboratorio, no cuenta como tardío.
- Desde la agenda, el administrador de laboratorio del laboratorio puede cancelar la reserva, como última opción, si lo considera necesario.
- El estudiante recibe una notificación por la plataforma y por correo (HU-32, HU-31).
- Queda registrado quién, cuándo, franja anterior y franja nueva.

---

### HU-20 · Reservar una actividad para un grupo

**MoSCoW:** Should

**Como** docente o monitor
**quiero** Reservar una actividad para un grupo indicando cuántos estudiantes asistirán
**para** garantizar el espacio de una práctica de mi asignatura sin cruzarla con otros grupos.

**Detalle adicional:** Usa el mismo mecanismo de HU-15 (una persona reserva e indica asistentes). Aporta la identificación del curso o grupo, para luego consultar su asistencia (HU-21).

**Criterios de aceptación:**

- Solo usuarios con rol Docente/Monitor pueden crear estas reservas.
- Se aplican las mismas validaciones de aforo, mínimo/máximo y concurrencia que en HU-15.
- La reserva incluye el curso o grupo.
- Si otro grupo ya ocupa el aforo en esa franja, el docente recibe aviso de que no hay cupo.
- El docente ve y puede cancelar sus reservas.

---

### HU-21 · Consultar la asistencia de mis prácticas

**MoSCoW:** Could

**Como** docente o monitor
**quiero** ver la asistencia registrada de las prácticas que reservé, por curso o práctica
**para** saber si mis grupos cumplieron con la práctica.

**Criterios de aceptación:**

- Se listan mis reservas con curso o grupo, actividad, fecha, asistentes declarados y asistentes registrados, y estado.
- Se puede filtrar por curso o grupo, actividad y fechas.
- Solo veo mis reservas.

---

### HU-22 · Decidir si una práctica se realiza cuando no se completa el mínimo

**MoSCoW:** Should

**Como** administrador de laboratorio
**quiero** decidir si una práctica se realiza cuando llegan menos asistentes que el mínimo
**para** no desperdiciar la franja ni obligar a hacer prácticas inviables.

**Detalle adicional:** Definiciones: si algún estudiante falta y no se completa el mínimo, el administrador de laboratorio decide si la práctica se permite o no.

**Criterios de aceptación:**

- Si los asistentes registrados son menos que el mínimo de la actividad, el sistema avisa al administrador de laboratorio.
- El administrador de laboratorio marca "Se realiza" o "No se realiza" con un motivo.
- La decisión queda registrada y visible en el estado de la reserva.

---

# EP-04 · Aprobaciones, reglas de comportamiento y lista de espera

### HU-23 · Aprobar o rechazar solicitudes de reserva

**MoSCoW:** Must

**Como** administrador de laboratorio
**quiero** aprobar o rechazar las reservas que requieren mi autorización
**para** controlar los casos especiales sin perder trazabilidad ni responder correos.

**Detalle adicional:** el administrador de laboratorio revisa las actividades configuradas para su autorización, capacitaciones y reservas de usuarios con nota. El aval académico lo decide el docente o monitor mediante HU-51. La solicitud muestra qué aprobación falta y solo se confirma tras completar las necesarias.

**Criterios de aceptación:**

- Hay una cola de pendientes ordenada por fecha de la franja, que muestra solicitante, actividad, asistentes y, si existe, la nota del usuario.
- Rechazar exige un motivo y notifica al solicitante.
- Una solicitud pendiente retiene el cupo hasta 24 horas corridas desde el envío de la revisión o hasta comenzar la franja, si ocurre antes. Sin aprobación oportuna, se cancela, libera cupo una sola vez y notifica el motivo. No genera QR ni habilita ingreso.
- La revisión debe resolverse dentro de las 24 horas corridas, sin superar el inicio de la franja. Este vencimiento sustituye las 48 horas hábiles anteriores para pendientes; la corrección de asistencia mantiene 48 horas hábiles. Si se requieren aval y revisión del administrador de laboratorio, comparten un vencimiento único de 24 horas desde el envío a aprobación, sin reiniciar el plazo entre revisiones. Se registra el tipo de revisión y su responsable.
- Se registra el instante de solicitud y de decisión para medir el tiempo humano de aprobación por separado.
- Toda decisión queda registrada (actor e instante).
- Solo el administrador de laboratorio de ese laboratorio puede decidir.

---

### HU-51 · Solicitar y resolver el aval docente digital

**MoSCoW:** Must

**Como** docente o monitor responsable del aval  
**quiero** recibir y aprobar o rechazar las solicitudes que requieren mi aval académico  
**para** autorizar la práctica y comunicar oportunamente la decisión al estudiante.

**Detalle adicional:** el aval se activa según la actividad y se solicita al docente o monitor destinatario. Es una revisión académica diferente de las aprobaciones del administrador de laboratorio por capacitación o seguimiento.

**Criterios de aceptación:**

- Al solicitar una actividad que requiere aval, se registra el docente/monitor responsable y se le notifica; el estudiante ve que la revisión está pendiente.
- Solo el docente o monitor destinatario puede resolver su aval. La vista muestra los datos necesarios de la solicitud sin acceso general al historial de otros estudiantes.
- Aprobar registra actor, instante y resultado. La reserva continúa hacia confirmación solo cuando todas sus revisiones requeridas son favorables.
- Rechazar exige motivo, comunica el resultado y finaliza la solicitud sin QR de ingreso.
- Si transcurren 24 horas corridas desde la solicitud del aval sin decisión, se cancela por vencimiento y se notifica. Si la franja inicia antes, no se confirma ni habilita ingreso; el cupo retenido se libera una sola vez.
- El docente y el estudiante reciben el estado actualizado;

---

### HU-24 · Limitar las reservas diarias por estudiante

**MoSCoW:** Should

**Como** administrador de laboratorio
**quiero** configurar el máximo de reservas que puede hacer cada estudiante por día
**para** repartir equitativamente el acceso a los laboratorios.

**Detalle adicional:** el valor inicial es 2 actividades por estudiante al día, configurable. El conteo incluye reservas de actividades, capacitaciones y solicitudes activas en lista de espera; excluye las reservas canceladas. La cancelación conserva su registro y la validación independiente de si fue oportuna o tardía.

**Criterios de aceptación:**

- Se rechaza una nueva solicitud si el estudiante ya alcanzó el límite diario configurado, con un mensaje claro.
- El conteo diario incluye actividades, capacitaciones y solicitudes activas en lista de espera. Cuando una solicitud en espera se convierte en reserva se cuenta una sola vez, sin duplicar la solicitud y la reserva resultante.
- Las reservas canceladas dejan de contar para el límite diario. Se conserva el historial de cancelación y, si fue tardía, el incumplimiento correspondiente (HU-17 y HU-25).
- El administrador de laboratorio puede editar el límite diario.
- Dos solicitudes simultáneas del mismo estudiante para el mismo día no superan el límite.

---

### HU-25 · Registrar una nota cuando un usuario acumula tres incumplimientos

**MoSCoW:** Should

**Como** administrador de laboratorio  
**quiero** que el sistema genere una nota de seguimiento al acumular un usuario 3 incumplimientos, sumando cancelaciones tardías, reprogramaciones tardías e inasistencias  
**para** revisar sus siguientes 3 reservas y decidir su aceptación o rechazo.

**Detalle adicional:** la nota de seguimiento conserva los eventos que la originaron y el número de reservas pendientes de revisión. El umbral es de 3 incumplimientos acumulados entre los tres tipos.

**Criterios de aceptación:**

- El sistema suma por usuario las cancelaciones tardías, las reprogramaciones tardías y las inasistencias registradas.
- Al acumular 3 incumplimientos de cualquiera de los tres tipos, genera la nota de seguimiento, registra la fecha y los eventos de origen y notifica al usuario.
- Las siguientes 3 reservas quedan sujetas a revisión y aceptación o rechazo del administrador de laboratorio; esta condición no termina por el mero transcurso de un mes.
- La nota es visible para el administrador de laboratorio y el propio usuario puede verla.
- Al finalizar la franja, la ausencia de validación permite identificar una posible inasistencia conforme a las reglas establecidas. Se contrasta con la asistencia efectivamente registrada, incluido el respaldo manual, antes de atribuir un incumplimiento.

---

### HU-26 · Revisar las siguientes tres reservas de un usuario con nota

**MoSCoW:** Should

**Como** administrador de laboratorio
**quiero** revisar las siguientes tres reservas de un usuario con nota, pudiendo aceptarlas o rechazarlas
**para** decidir con criterio si las acepto.

**Detalle adicional:** Las siguientes tres reservas del usuario requieren revisión del administrador de laboratorio, que ve la nota y decide.

**Criterios de aceptación:**

- Mientras la nota esté vigente, las siguientes 3 reservas quedan "Pendientes" aunque la actividad no requiera aprobación.
- El usuario ve la nota, su duración y que cualquiera de esas reservas puede ser rechazada por el administrador de laboratorio.
- La condición se completa cuando el administrador de laboratorio ha revisado las siguientes 3 reservas. Se conserva el historial de incumplimientos y decisiones para seguimiento.
- La aplicación de la regla queda registrada.

---

### HU-27 · Ingresar a la lista de espera por cupo o mínimo incompleto

**MoSCoW:** Should

**Como** estudiante  
**quiero** ingresar a la lista por falta de cupo o a la lista de agrupación por mínimo incompleto, según mi solicitud  
**para** acceder a una alternativa compatible o completar los participantes necesarios.

**Detalle adicional:** hay dos colas diferenciadas por actividad y franja: disponibilidad insuficiente y mínimo incompleto. El estudiante conoce el motivo y elige si acepta otra franja. Pasar entre colas o convertirse en reserva no duplica solicitudes ni el conteo diario.

**Criterios de aceptación:**

- Si el aforo o cupo no permite reservar, se ofrece la cola por disponibilidad. Si el grupo no alcanza el mínimo, se ofrece la cola para agrupar solicitudes compatibles de la misma actividad. Se identifica el tipo de cola y se recoge la aceptación de otra franja.
- Cada lista agrupa solicitudes de la misma actividad y funciona como cola por orden de llegada, respetando compatibilidad de franja, requisitos y capacidad.
- Al entrar, el estudiante indica si acepta otra franja o solo la franja elegida.
- El estudiante ve su posición y estado, y puede retirarse.
- Cada alta y baja queda registrada.

---

### HU-28 · Asignar cupo o agrupar solicitudes desde listas de espera

**MoSCoW:** Should

**Como** estudiante en lista de espera  
**quiero** recibir un cupo liberado o completar el mínimo con solicitudes compatibles, según la cola en la que estoy  
**para** obtener una reserva sin coordinar manualmente la disponibilidad o el grupo.

**Detalle adicional:** la cola por falta de cupo recibe disponibilidad liberada; la cola por mínimo reúne solicitudes compatibles para una sola actividad. Cada solicitud conserva una reserva y un QR propios al confirmarse. Se notifica a cada solicitante y se completan las aprobaciones que correspondan.

**Criterios de aceptación:**

- En la cola por disponibilidad se consideran cupos liberados por cancelación o reprogramación, respetando la preferencia de franja. En la cola por mínimo se agrupan solicitudes compatibles cuando alcanzan el mínimo sin superar máximo ni aforo. Se revalidan reglas y aprobaciones, incluido el aval docente cuando aplica, antes de confirmar.
- Cada solicitud admitida desde cualquiera de las dos colas se convierte en una reserva confirmada independiente con su propio QR, en la actividad y franja asignadas. En una agrupación, los solicitantes pueden llegar por separado. Si una reserva incluye varios asistentes, conserva un solo QR para su propio grupo.
- Se respeta el orden de la cola; quienes no caben siguen esperando.
- Se respetan las reglas vigentes: a quien las incumpla no se le añade y se le informa.

---

### HU-29 · Ver las listas de espera de mi laboratorio

**MoSCoW:** Could

**Como** administrador de laboratorio  
**quiero** consultar por separado las colas por falta de cupo y por mínimo incompleto  
**para** gestionar disponibilidad y anticipar la formación de grupos.

**Criterios de aceptación:**

- Se listan por actividad, franja y tipo de cola las solicitudes, su preferencia horaria y estado. En la cola por mínimo se muestran asistentes acumulados y faltantes; en la de cupo, la disponibilidad y solicitudes pendientes de asignación.
- Solo se ven las listas de mi laboratorio.

---

# EP-05 · Notificaciones

### HU-30 · Recibir confirmación por correo de mis reservas y cancelaciones

**MoSCoW:** Must

**Como** estudiante
**quiero** recibir de inmediato un correo con la confirmación de cada reserva y cancelación
**para** tener comprobante sin entrar a la plataforma.

**Detalle adicional:** Es la "confirmación inmediata" que cierra el flujo del estudiante.

**Criterios de aceptación:**

- Contiene actividad, laboratorio, fecha, hora, número de asistentes, código de referencia, plazos de cancelación y reprogramación, y el enlace a la reserva.
- Para una solicitud pendiente, el correo indica qué revisión falta. La aprobación, el rechazo o el vencimiento del aval docente o de la revisión del administrador de laboratorio generan una notificación con el resultado; una pendiente no recibe QR de ingreso.
- Incluye solo los datos necesarios.

---

### HU-31 · Ver mis notificaciones en la plataforma

**MoSCoW:** Should

**Como** usuario de la plataforma
**quiero** ver dentro de la plataforma los avisos que me llegan
**para** enterarme de cambios aunque no revise mi correo.

**Detalle adicional:** Las Definiciones piden notificación por la plataforma y por correo cuando el administrador de laboratorio reagenda.

**Criterios de aceptación:**

- Se listan mis notificaciones con fecha y estado leída o no leída.
- Hay un indicador de notificaciones sin leer.
- Solo veo mis notificaciones.

---

### HU-32 · Ser avisado de cambios hechos por el laboratorio

**MoSCoW:** Must

**Como** estudiante o docente (responsable de una reserva)

**quiero** recibir aviso inmediato si el laboratorio bloquea, reprograma o cancela mi franja
**para** no desplazarme inútilmente.

**Detalle adicional:** El aviso se envía por correo y queda registrado como notificación en la plataforma (se ve desde HU-31).

**Criterios de aceptación:**

- Se avisa cuando una reserva queda "Cancelada por el laboratorio" por un bloqueo (HU-40).
- El aviso indica el motivo y, si aplica, la nueva franja.
- La reserva afectada no cuenta como cancelación tardía ni como inasistencia.

---

### HU-33 · Recibir un recordatorio antes de mi reserva

**MoSCoW:** Should

**Como** estudiante
**quiero** recibir un recordatorio antes de mi reserva, con opción de cancelar
**para** no olvidarla y evitar convertirla en una inasistencia.

**Detalle adicional:** Se envía 48 horas antes de la reserva. Si la reserva se crea dentro de esa ventana, se envía de inmediato siempre que el plazo de cancelación siga abierto.

**Criterios de aceptación:**

- El recordatorio se envía 48 horas antes de la reserva; si se crea dentro de esa ventana, se envía de inmediato solo si aún está abierto el plazo de cancelación.
- No se envía si la reserva ya está cancelada o si el plazo ya venció al momento de hacerla.

---

### HU-34 · Agregar mi reserva a mi calendario

**MoSCoW:** Should

**Como** estudiante
**quiero** agregar mi reserva a Google Calendar u Outlook con un clic
**para** tenerla en mi agenda personal y recordarla.

**Criterios de aceptación:**

- El correo de confirmación incluye un archivo de calendario (.ics).
- El evento tiene título, lugar, inicio y fin en hora de Colombia y el código de referencia.
- Al reprogramar o cancelar, se actualiza o cancela el mismo evento.

---

# EP-06 · Control de asistencia

### HU-35 · Generación de código QR para ingreso

**MoSCoW:** Must

**Como** estudiante que realizó la reserva  
**quiero** tener un código QR de mi reserva
**para** ingresar al laboratorio con solo o con mi grupo sin listas en papel.

**Detalle adicional:** el sistema genera un único QR por reserva confirmada, independientemente del número de asistentes. El QR no expone datos personales de forma legible.

**Criterios de aceptación:**

- El código QR se genera al confirmarse la reserva. Las solicitudes pendientes, rechazadas o canceladas no habilitan un QR de ingreso.
- El código QR es único e irrepetible en el sistema.
- El estudiante puede visualizar el QR desde el detalle de su reserva confirmada y presentarlo al administrador de laboratorio.
- Se utiliza un único QR asociado a la reserva confirmada para el grupo; no se genera uno por estudiante.
- Cancelar o reprogramar la reserva invalida el QR; al reprogramar se genera uno nuevo.
- El QR es válido hasta finalizar la franja reservada; la validación de ingreso verifica la reserva confirmada y la franja correspondiente.

---

### HU-36 · Validación de ingreso mediante escaneo de QR

**MoSCoW:** Must

**Como** administrador de laboratorio
**quiero** escanear el código QR de la reserva presentada por el estudiante  
**para** verificar instantáneamente la validez del acceso y registrar el ingreso del estudiante o grupo al laboratorio.

**Detalle adicional:** El administrador de laboratorio verifica cuántos asistentes llegaron y registra su asistencia efectiva

**Criterios de aceptación:**

- El sistema marca como “Válido” el código QR y registra automáticamente la fecha y hora de ingreso si: la reserva corresponde al laboratorio, está en estado “Confirmada”, pertenence a la franja horario actual y no ha sido marcada como ingresada.
- El sistema rechaza el acceso e indica explícitamente el motivo del fallo si el QR:
    - Pertenece a un laboratorio diferente.
    - Se presenta fuera de la franja horaria correspondiente.
    - Corresponde a una reserva cancelada, rechazada o pendiente de aprobación.
    - Intenta duplicar un registro de asistencia ya realizado. El QR de la reserva conserva su validez hasta finalizar la franja y no duplica registros.
- El sistema guarda un registro de cada intento de validación (exitoso o fallido), almacenando el administrador de laboratorio que escaneó, el identificador de la reserva, la fecha/hora y el resultado obtenido.

---

### HU-37 · Registrar la asistencia de una reserva

**MoSCoW:** Must

**Como** administrador de laboratorio
**quiero** registrar si una reserva asistió y cuántas personas llegaron
**para** tener datos reales de uso y de inasistencia y saber si se cumple el mínimo de estudiantes.

**Detalle adicional:** el administrador de laboratorio escanea el QR único de la reserva y verifica cuáles asistentes llegaron. El registro manual es un respaldo y debe conservar la misma trazabilidad de la asistencia efectiva.

**Criterios de aceptación:**

- Para cada reserva se verifica cuáles asistentes efectivamente llegaron y se registra su asistencia, junto con la cantidad total. No se atribuye asistencia a todo el grupo a partir de un único escaneo.
- No se puede registrar antes del inicio de la franja.
- El número de asistentes no supera el máximo de la actividad.
- Cada registro guarda el responsable y el instante.
- No se registra hora de salida.
- Al finalizar la franja, la falta de validación permite identificar una posible inasistencia. Se comprueban los registros de asistencia y las omisiones antes de generar un incumplimiento; un registro manual válido evita atribuir una inasistencia por falta de escaneo.

---

### HU-38 · Corregir un registro de asistencia

**MoSCoW:** Should

**Como** administrador de laboratorio
**quiero** corregir un registro de asistencia mal capturado u omitido
**para** que los datos de uso y las notas de los usuarios sean correctos.

**Criterios de aceptación:**

- Se conservan el valor anterior y el nuevo en los registros para auditoría.
- Se recalculan las notas de usuario (HU-25) cuando aplica.

---

# EP-07 · Administración, reportes y trazabilidad

### HU-39 · Ver la agenda de mi laboratorio

**MoSCoW:** Must

**Como** administrador de laboratorio  
**quiero** ver la agenda diaria y semanal con reservas, responsables, asistentes, estado y bloqueos  
**para** organizar mi trabajo sin revisar correos, cuadernos ni hojas de cálculo.

**Detalle adicional:** Entrega la "agenda ordenada, anticipada y libre de cruces".

**Criterios de aceptación:**

- Hay vistas diaria y semanal, con filtro por actividad.
- Cada reserva muestra responsable, actividad, asistentes, estado y, si aplica, que el usuario tiene nota.
- Muestra la ocupación frente a la capacidad (60) de cada franja.
- Los bloqueos se distinguen visualmente de las reservas.

---

### HU-40 · Bloquear franjas por mantenimiento

**MoSCoW:** Must

**Como** administrador de laboratorio
**quiero** bloquear franjas por mantenimiento de equipos o espacios
**para** evitar reservas sobre lo que no podré atender.

**Criterios de aceptación:**

- Se puede bloquear un rango de fechas y horas, para todo el laboratorio o para una actividad, con un motivo.
- Las franjas bloqueadas desaparecen de la disponibilidad de inmediato.
- Si hay reservas en el rango, se listan y se exige confirmación; al confirmar pasan a "Cancelada por el laboratorio" (o pueden reprogramarse antes).
- Se puede quitar un bloqueo y las franjas vuelven a estar disponibles.

---

### HU-41 · Ver el tablero de ocupación del laboratorio

**MoSCoW:** Should

**Como** administrador de laboratorio
**quiero** ver el porcentaje de ocupación por franja, día y actividad
**para** identificar franjas subutilizadas o saturadas.

**Detalle adicional:** se distinguen tres medidas: ocupación temporal verificada = horas de uso verificadas ÷ horas disponibles × 100; ocupación del aforo reservada por franja = asistentes con reserva confirmada ÷ capacidad × 100; ocupación del aforo verificada por franja = asistentes efectivamente registrados ÷ capacidad × 100. El registro de asistencia acredita presencia, no por sí solo el tiempo exacto de permanencia. Si se usa la duración completa de una franja con asistencia como aproximación temporal, se identifica como tal y no se duplican intervalos solapados. Las metas de ocupación se fijarán a partir de la línea base del piloto. Se mantienen HU-41 a HU-45 y el reporte de satisfacción HU-47.

**Criterios de aceptación:**

- Se puede filtrar por actividad y rango de fechas.
- Muestra por separado la ocupación temporal verificada, la ocupación del aforo reservada y la ocupación del aforo verificada, con fórmula, unidad, periodo y fuente. Si falta evidencia de una medida, muestra “Sin datos”; no mezcla porcentajes temporales con porcentajes de aforo.
- Los valores coinciden con los datos fuente en una muestra de al menos 10 franjas.
- Muestra "Sin datos" (y no 0) cuando no se registró asistencia.

---

### HU-42 · Ver la asistencia y la inasistencia

**MoSCoW:** Should

**Como** administrador de laboratorio
**quiero** ver la tasa de inasistencia y la asistencia real por actividad y periodo
**para** medir cuántas reservas no se aprovechan.

**Criterios de aceptación:**

- Tasa de inasistencia = reservas con estado “No asistió” ÷ reservas confirmadas cuya franja terminó y cuya asistencia se verificó (“Asistió” + “No asistió”) × 100. Excluye canceladas, pendientes y registros sin verificar; si el denominador es cero, muestra “Sin datos”.
- Muestra cuántas reservas están "Sin registrar".
- Se puede filtrar por actividad y periodo y comparar dos periodos.
- Las cifras coinciden con los registros de asistencia.

---

### HU-43 · Ver la demanda por actividad y las horas pico

**MoSCoW:** Could

**Como** administrador de laboratorio
**quiero** ver las actividades más solicitadas, las horas pico y las actividades con poca demanda o que no alcanzaron el mínimo
**para** planear horarios, personal y compras.

**Criterios de aceptación:**

- Ranking de actividades por número de reservas.
- Mapa de calor por día y hora.
- Se distinguen solicitudes en espera por falta de cupo de las que no alcanzaron el mínimo; no se suman como una misma causa de demanda no atendida.
- Filtros por actividad y periodo.

---

### HU-44 · Ver cancelaciones tardías y usuarios con nota

**MoSCoW:** Could

**Como** administrador de laboratorio
**quiero** ver las cancelaciones y reagendamientos tardíos y los usuarios con nota de seguimiento

**para** evaluar si las reglas de plazos funcionan.

**Criterios de aceptación:**

- Listado por periodo con tipo de incumplimiento.
- Listado de usuarios con nota y su estado.
- Acceso restringido y consultas de datos personales registradas.

---

### HU-45 · Exportar datos

**MoSCoW:** Could

**Como** administrador de laboratorio
**quiero** exportar reservas y reportes a CSV o Excel
**para** analizarlos con mis herramientas y presentar informes.

**Criterios de aceptación:**

- La exportación respeta los filtros aplicados.
- Solo está disponible para personal autorizado; la exportación con datos personales queda registrada.
- Las columnas están documentadas.

---

### HU-46 · Responder la encuesta de satisfacción

**MoSCoW:** Could

**Como** estudiante que realizó una actividad
**quiero** responder una encuesta de satisfacción dentro de la plataforma
**para** compartir mi experiencia y ayudar a mejorar las actividades del laboratorio.

**Criterios de aceptación:**

- Después de la actividad, el estudiante puede responder la encuesta desde la plataforma.
- La encuesta queda asociada a la actividad y a la reserva correspondiente.
- El sistema registra las respuestas y evita registrar dos veces la misma respuesta para una reserva.
- La encuesta no impide consultar ni completar otras reservas.
- Solo personal autorizado puede consultar resultados identificables.

---

### HU-47 · Consultar el reporte de satisfacción

**MoSCoW:** Could

**Como** administrador de laboratorio
**quiero** consultar un reporte con los resultados de las encuestas de satisfacción
**para** identificar oportunidades de mejora en las actividades del laboratorio.

**Criterios de aceptación:**

- El reporte resume las respuestas recibidas y permite filtrar por actividad y periodo.
- Se muestran los resultados agregados de cada pregunta y el número de respuestas recibidas.
- Cuando no hay respuestas, se muestra "Sin datos" y no una puntuación de cero.
- Los resultados coinciden con las respuestas almacenadas.
- Solo el personal autorizado puede consultar el reporte; los datos personales no se exponen innecesariamente.

---

# Won't Have · Fuera del alcance de esta versión

### HU-48 · Gestionar laboratorios con el rol superadmin

**MoSCoW:** Won't (esta versión)

**Como** administrador de la plataforma
**quiero** contar en una versión futura con un rol superadmin que permita gestionar los laboratorios
**para** facilitar la administración centralizada de los recursos sin intervención del equipo de desarrollo.

**Detalle adicional:** Esta funcionalidad no se implementará en la versión actual. Durante el piloto, la configuración inicial de los laboratorios se realizará mediante procedimientos internos del equipo de desarrollo, fuera de la plataforma.

**Criterios de aceptación:**

- No se implementa ni se habilita un rol superadmin en la versión actual.
- La creación y configuración inicial de los laboratorios piloto se realiza fuera de la plataforma.
- La gestión de laboratorios mediante un rol superadmin queda fuera del alcance del MVP.

---

### HU-49 · Integrar AgendaLab con sistemas académicos

**MoSCoW:** Won't (esta versión)

**Como** estudiante o docente/monitor  
**quiero** que AgendaLab se integre en una versión futura con los sistemas académicos de la Universidad  
**para** facilitar la verificación de cursos, grupos y afiliación académica a la facultad al gestionar reservas.

**Detalle adicional:** En esta versión no se consultará información de los sistemas académicos. El curso o grupo asociado a una reserva se registrará manualmente. La autenticación institucional, definida en HU-01, no implica verificar la afiliación académica del usuario.

**Criterios de aceptación:**

- No se implementan consultas ni sincronizaciones con los sistemas académicos de la Universidad en esta versión.
- El curso o grupo asociado a la reserva se registra manualmente, sin verificar automáticamente la afiliación académica.
- La autenticación se limita al mecanismo definido en HU-01 y no se amplía para validar información académica.

---

### HU-50 · Usar una aplicación móvil nativa

**MoSCoW:** Won't (esta versión)

**Como** usuario de AgendaLab  
**quiero** disponer en una versión futura de una aplicación móvil nativa  
**para** gestionar mis reservas desde una aplicación instalada en mi dispositivo.

**Detalle adicional:** En esta versión se desarrolla una plataforma web adaptable a celulares y computadores. No se contempla desarrollar ni publicar una aplicación móvil nativa.

**Criterios de aceptación:**

- No se desarrolla ni se publica una aplicación móvil nativa como parte de esta versión.
- Las funcionalidades incluidas en el MVP se ofrecen mediante la plataforma web desde un navegador.
- La adaptación de la interfaz web a dispositivos móviles no implica la entrega de una aplicación nativa.

---

---

## 6. Puntos por verificar

**Tipo:** **D** = duda dentro de las Definiciones sobre el flujo esperado de la plataforma · **C** = contradicción entre documentos · **S** = supuesto mío o vacío de definición.

| **ID** | **Tipo** | **Qué verificar / estado** | **Historias** |
| --- | --- | --- | --- |
| V-20 | S | Pendiente de validación jurídica: texto de la política, autorización o excepción aplicable, plazo de conservación y si se ofrece supresión de datos. | HU-03, 04 |

---
