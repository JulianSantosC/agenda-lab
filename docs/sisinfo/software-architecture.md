# Arquitectura de software

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/20578305/Arquitectura+de+software) · ID `20578305` · versión 1 · revisión de edición 1023 · 2026-11-17

### **Decisión arquitectónica**

AgendaLab se construirá como una plataforma web con un backend monolítico modular con frontend desacoplado. Cada módulo encapsulará una capacidad funcional y aplicará arquitectura por capas para separar dominio, transporte y persistencia. El backend incorpora tanto la API como un worker. El worker será un proceso encargado de ejecutar tareas en segundo plano, como enviar notificaciones, gestionar vencimientos de solicitudes y procesar recordatorios. Se ejecutará por separado de la API y reutilizará los mismos módulos y reglas de negocio. Esto permitirá atender las solicitudes de los usuarios sin esperar a que terminen esas tareas.

### Justificación

Se eligió una esta arquitectura porque permite organizar AgendaLab por funcionalidades y separar responsabilidades con una complejidad adecuada para un equipo pequeño, de cuatro desarrolladores, y tiempo limitado. Esta estructura facilita implementar, probar e integrar las historias de usuario, manteniendo las reglas de negocio en servicios y el acceso a PostgreSQL en repositorios. Además, establece convenciones claras para orientar el código generado con apoyo de agentes de inteligencia artificial y facilitar su revisión por el equipo. Al mantener las operaciones relacionadas dentro de un mismo backend, es posible ejecutar varias acciones como una sola transacción. Esto ayuda a garantizar que las reservas no queden en un estado inconsistente si alguna operación falla. Se descartaron otros patrones de arquitectura como el hexagonal o clean architecture ya que añaden complejidad y separación inecesarias que el equipo no podría desarrollar en el tiempo establecido ni con el rigor necesario. 

### **Alcance funcional**

La solución cubrirá identidad institucional, roles y privacidad, catálogo de actividades, horarios y bloqueos, disponibilidad y reservas, aprobaciones, listas de espera, notificaciones, asistencia mediante QR y respaldo manual, reportes y trazabilidad.

### **Stack tecnológico**

|  |  |
| --- | --- |
| **Ámbito** | **Tecnologías y uso previsto** |
| Interfaz web | Next.js, React y TypeScript para páginas, componentes, formularios y navegación adaptable. |
| Calendario y QR | FullCalendar para vistas diaria y semanal. Bibliotecas web de generación y escaneo de QR; la autorización y la validación corresponden al backend. |
| Backend | NestJS y TypeScript para API REST, composición de módulos, validación de entrada y ejecución del worker. |
| Persistencia | PostgreSQL como base relacional. Kysely para consultas SQL tipadas y migraciones; node-postgres para conexiones y pool. |
| Contratos y validación | OpenAPI para documentar REST. DTO tipados con ValidationPipe de NestJS, class-validator y class-transformer en el borde HTTP. |
| Identidad | Google OpenID Connect sobre OAuth 2.0 para cuentas institucionales verificadas. AgendaLab administra sus propios permisos y sesiones. |
| Pruebas | Jest para backend; Vitest para frontend; Supertest para HTTP; Playwright para recorridos completos en navegador. |
| Entorno y tareas | Docker y Docker Compose para entornos reproducibles. Worker NestJS y transactional outbox persistido en PostgreSQL. |

### **Relación entre componentes**

Navegador → interfaz Next.js → API REST NestJS → casos de uso → adaptadores Kysely y node-postgres → PostgreSQL. La integración de identidad conecta el backend con Google. El worker consulta en PostgreSQL las tareas pendientes y ejecuta casos de uso que ya existen en los módulos.

### **Módulos y responsabilidades**

|  |  |  |
| --- | --- | --- |
| **Módulo** | **Responsabilidad** | **Trazabilidad** |
| Identidad y acceso | Vínculo con identidad institucional, usuarios, rol único, pertenencia al laboratorio y sesiones. | HU-01–02 |
| Privacidad | Versiones de política, y aceptación. | HU-03 |
| Laboratorio y actividades | Datos y aforo, catálogo, requisitos, reglas versionadas y configuración de capacitación. | HU-05–07, 10–11 |
| Agenda | Horarios semanales, excepciones, franjas, bloqueos y cambios que afectan la oferta. | HU-08–09, 39–40 |
| Reservas y disponibilidad | Solicitud, cálculo de cupo, retención, confirmación, cancelación y reprogramación; vínculos capacitación–práctica. | HU-12–20, 24 |
| Revisiones y seguimiento | Aval docente, revisión operativa, decisiones, vencimiento compartido, incumplimientos y nota. | HU-23, 25–26, 51 |
| Listas de espera | Colas por cupo y por mínimo, orden, compatibilidad y conversión sin duplicar solicitudes. | HU-27–29 |
| Asistencia | Credencial QR, intentos de validación, ingreso, asistentes efectivos, decisión por mínimo y correcciones. | HU-21–22, 35–38 |
| Notificaciones | Avisos internos, correo, recordatorios y archivo de calendario con identidad estable del evento. | HU-30–34 |
| Reportes | Consultas e indicadores autorizados, exportaciones y satisfacción según prioridad del backlog. | HU-41–47 |
| Auditoría | Registro de cambios y consultas sensibles; evidencia inmutable y correlación de operaciones. | RNF-11 |

### **Arquitectura por capas**

Dentro de cada módulo, el código se organizará en tres partes siguiendo la convención de la arquitectura por capas: **dominio**, que contiene reglas de negocio y coordina operaciones y transacciones; **transporte**, que recibe solicitudes, valida su formato y devuelve respuestas; y **persistencia**, que ejecuta consultas y escrituras en la base de datos. Esta separación permite mantener las reglas de negocio independientes de las tecnologías utilizadas.

### Diagrama de la arquitectura

[Diagrama arquitectura de software](diagrams/software-architecture.svg)


### Uso de IA en este documento

Se utilizó ChatGPT para evaluar las opciones de la arquitectura backend y del stack tecnológico, para relacionar los módulos con las HU involucradas en la tabla de “Módulos y responsabilidades” y para la redacción en general del documento. Todo lo que generó la IA se revisó exhaustivamente y se corrigió iterativamente con preguntas y observaciones del equipo hacia la IA.

## Adjuntos de la página

- [Untitled diagram-2026-11-02-222551.png](attachments/29163525.png)
