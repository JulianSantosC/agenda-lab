# Modelo de Alineación Estratégica (SAM)

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/13598727/Modelo+de+Alineaci+n+Estrat+gica+SAM) · ID `13598727` · versión 1 · revisión de edición 839 · 2026-11-03

## 1. Contextualización del Proyecto y Diagnóstico Estratégico

La Facultad de Ingeniería de la Universidad Nacional de Colombia (Sede Bogotá) alberga una amplia variedad de laboratorios especializados orientados a la docencia, la investigación y la extensión. Sin embargo, la gestión operativa actual de estos espacios presenta ineficiencias críticas derivadas de la dependencia de procesos manuales, atención presencial y comunicación asincrónica mediante correo electrónico. Esta situación genera cuellos de botella caracterizados por tiempos prolongados de respuesta (que pueden tardar días), desplazamientos innecesarios por parte de los estudiantes, conflictos de programación por agendas no centralizadas (como cuadernos o hojas de cálculo aisladas) y una marcada sobrecarga administrativa para los encargados de los laboratorios.

Para resolver esta problemática, surge **AgendaLab**, una plataforma web multi-servicio diseñada bajo una arquitectura modular y escalable que permite la consulta, reserva, reprogramación y gestión de laboratorios en tiempo real mediante autenticación institucional única (SSO). Para asegurar que esta iniciativa de TI no constituya un esfuerzo aislado, sino un habilitador directo del valor académico e institucional, se aplica el **Modelo de Alineación Estratégica (SAM - Strategic Alignment Model)**. El objetivo es articular explícitamente los objetivos estratégicos de la Facultad con la estrategia de TI y la infraestructura operativa del sistema.

## 2. Marco Teórico del Modelo de Alineación Estratégica (SAM)

El marco conceptual SAM sostiene que el rendimiento de las Tecnologías de la Información en una organización depende de la alineación armónica entre cuatro dominios fundamentales interrelacionados:

●       **Estrategia de Negocio / Institucional (Business Strategy):** Define el alcance institucional, las competencias distintivas y la gobernanza organizacional de la Facultad.

●       **Estrategia de TI (IT Strategy):** Define el alcance tecnológico, las competencias sistémicas y la gobernanza de TI requeridas para transformar el servicio.

●       **Infraestructura Organizacional y Procesos (Organizational Infrastructure & Processes):** Incluye la estructura administrativa, los procesos operativos As-Is/To-Be y las habilidades del personal académico-administrativo.

●       **Infraestructura de TI y Procesos (IT Infrastructure & Processes):** Comprende la arquitectura tecnológica de tres capas, los procesos de desarrollo del software (SDLC/Agile) y las habilidades técnicas del equipo de desarrollo.

## 3. Mapeo Sistemático de los Cuatro Dominios para AgendaLab

A continuación se detalla la estructuración de cada uno de los cuatro dominios del modelo SAM aplicados al proyecto AgendaLab:

|  |  |  |  |
| --- | --- | --- | --- |
| Dominio SAM | Componente Clave | Definición Específica para AgendaLab | Impacto / Métricas Institucionales  |
| 1. **Estrategia Institucional (Negocio)** | Alcance Estratégico (Scope) | Optimización del uso de recursos públicos, excelencia operativa en laboratorios y modernización del ecosistema digital universitario. | Incremento del porcentaje de ocupación efectiva de espacios y eliminación de franjas subutilizadas. |
| Competencias Distintivas | Infraestructura de investigación de alta acreditación, oferta académica práctica de vanguardia y equidad en el acceso a recursos públicos. | Garantía de acceso equitativo y transparente para toda la comunidad estudiantil de la Facultad. |  |
| Gobernanza Institucional | Políticas institucionales de asignación de laboratorios, reglamentos de seguridad en prácticas y normatividad de protección de datos personales (Ley 1581 de 2012). | Cumplimiento regulatorio del 100% y mitigación de riesgos legales o disciplinarios. |  |
| 1. **Estrategia de TI** | Alcance Tecnológico (Scope) | Plataforma web de agendamiento de actividades con el modelo Laboratorio → Actividad → Franja disponible → Reserva. El estudiante elige primero la actividad y después una de sus franjas. Desde el inicio admite varios laboratorios con esquemas independientes; el proyecto se prueba inicialmente en un solo laboratorio. | Capacidad de escalabilidad horizontal e interconexión con otros servicios institucionales (bibliotecas, auditorios). |
| Competencias Sistémicas | Procesamiento en tiempo real, gestión estricta de concurrencia, notificaciones automáticas, validación de accesos vía código QR y motor de reglas configurable. | Disminución de tiempo de confirmación de días a segundos y tasa de cruces de reservas del 0%.. |  |
| Gobernanza de TI | Autenticación propuesta con Google mediante OpenID Connect / OAuth 2.0 para cuentas verificadas @unal.edu.co, pendiente de prueba de integración; logs técnicos conservados 12 meses para revisión manual y control de acceso según un único rol por usuario. | Alineación con los acuerdos confirmados de arquitectura y con el marco institucional COBIT/TOGAF. Los controles de autenticación con Google deben verificarse mediante la prueba de integración pendiente. |  |
| 1. **Infraestructura Organizacional y Procesos** | Estructura Administrativa | Coordinación de Laboratorios de la Facultad, encargados/administradores de laboratorios piloto, docentes, monitores y estudiantes. | Reducción significativa de la carga de atención presencial y trámites manuales repetitivo.. |
| Procesos Operativos | Transición del proceso manual As-Is (correos, cuadernos, visitas) al flujo optimizado To-Be (consulta web en tiempo real, reserva automatizada, check-in QR y cancelación/lista de espera). | Reducir la confirmación automática a una media inferior a 10 segundos; medir aparte las revisiones humanas, incluido el aval docente y las aprobaciones del encargado, con vencimiento de 24 horas corridas. Comparar la mejora con la línea base del piloto. |  |
| Habilidades y Cultura | Cultura digital orientada al autoservicio en los estudiantes y capacidad analítica de los administradores basada en datos de ocupación y demanda. | Adopción del sistema por parte de la comunidad universitaria con índices de satisfacción superior a 4.0/5.0. |  |
| 1. **Infraestructura de TI y Procesos** | Arquitectura Tecnológica | Arquitectura web de 3 capas: Frontend React/Vue (responsive), Backend API REST (Node.js/NestJS o Python/Django) y Base de Datos PostgreSQL con restricciones únicas. | Alta disponibilidad, diseño modular y tiempo de respuesta del sistema inferior a 2 segundos en alta concurrencia.. |
| Procesos de TI | Desarrollo bajo metodología ágil (Scrum/MVP), integración continua, gestión de transacciones de concurrencia y respaldos automatizados. | Entregas iterativas garantizadas cumpliendo criterios INVEST y calidad de software. |  |
| Habilidades Técnicas | Competencias de ingeniería en desarrollo Full-Stack, modelado de datos relacionales, seguridad informática y patrones de diseño de software.. | Mantenibilidad del código a largo plazo e independización técnica de dependencias propietarias.. |  |

## 4. Análisis de las Perspectivas de Alineación Estratégica (Henderson & Venkatraman)

El marco SAM establece cuatro perspectivas de alineación. Para el proyecto AgendaLab, las perspectivas más relevantes son:

### 4.1 Perspectiva de Transformación Tecnológica (Technology Transformation)

**Secuencia:** Estrategia Institucional → Estrategia de TI → Infraestructura de TI.

Esta perspectiva es impulsada por la visión estratégica de la Facultad de Ingeniería de lograr la *Transformación Digital* y la *Optimización de Recursos Públicos*. Dicha visión exige la formulación de una Estrategia de TI sólida (AgendaLab como plataforma inteligente multi-servicio). A su vez, esta estrategia orienta las decisiones tecnológicas y arquitectónicas: implementación de un backend robusto con PostgreSQL para control transaccional estricto, frontend responsive para garantizar la inclusión y un motor de reglas altamente configurable.

### 4.2 Perspectiva de Ejecución de la Estrategia (Strategy Execution)

**Secuencia:** Estrategia Institucional → Infraestructura Organizacional → Infraestructura de TI.

El objetivo de reducir tiempos orienta el catálogo de actividades, la agenda centralizada, las validaciones y notificaciones. AgendaLab gestiona el aval docente digital cuando corresponde y mantiene la revisión del encargado para capacitaciones o seguimiento. La cola por falta de cupo reasigna disponibilidad liberada; la cola por mínimo incompleto agrupa solicitudes compatibles. La asistencia se verifica con QR y registro efectivo de quienes llegaron.

### 4.3 Perspectiva de Potencial Competitivo (Competitive Potential)

**Secuencia:** Estrategia de TI → Estrategia Institucional → Infraestructura Organizacional.

El modelo Laboratorio → Actividad → Franja disponible → Reserva y los reportes de ocupación, asistencia, demanda, incumplimientos y satisfacción aportan información para revisar horarios y reglas. La arquitectura admite varios laboratorios con separación de datos mediante esquemas independientes; la validación inicial se realiza en uno solo. La expansión institucional y un eventual modelo SaaS requieren acuerdos posteriores.

## 5. Matriz de Trazabilidad Estratégica: Negocio vs. TI (AgendaLab)

|  |  |  |  |
| --- | --- | --- | --- |
| Pilar Estratégico Institucional | Punto de Dolor Actual (As-Is) | Solución Tecnológica AgendaLab (To-Be) | Métrica de Éxito / KPI  |
| 1. **Optimización del Uso de Recursos Públicos** | Franjas horarias vacías por reservas no aprovechadas, inasistencias sin aviso y falta de visibilidad del aforo real. | Un QR dinámico por reserva confirmada permite verificar la asistencia. Tras 3 incumplimientos acumulados se genera una nota y se revisan las siguientes 3 reservas. Se combinan una cola por falta de cupo, alimentada por disponibilidad liberada, y otra para completar el mínimo de una actividad, respetando aforo y preferencias horarias. | Tasa de inasistencia \< 10 %, calculada sobre reservas confirmadas con franja finalizada y asistencia verificada. Las metas de ocupación temporal y del aforo se definirán a partir de la línea base del piloto; no se fija un objetivo de 85 %. |
| 1. **Reducción de Tiempos de Atención** | Tiempos de respuesta por correo que tardan días, además de desplazamientos en vano del estudiante. | Consulta de disponibilidad inmediata, reserva interactiva en máximo 4 clics y confirmación en tiempo real con notificaciones e integración a calendarios (.ics) | Tiempo medio de confirmación automática en la plataforma \< 10 segundos; tiempo de gestión del estudiante \< 2 minutos. La aprobación humana y el envío de correo (máximo 60 segundos) se miden por separado. |
| 1. **Transformación Digital e Innovación** | Gestión en cuadernos físicos o plantillas dispersas, falta de trazabilidad y ausencia de datos para la toma de decisiones. | Plataforma centralizada; inicio de sesión propuesto con Google y cuentas verificadas @unal.edu.co, pendiente de prueba; reportes diferenciados de ocupación temporal, ocupación del aforo y exportación de datos operativos. | 100% de trazabilidad de operaciones y grado de satisfacción global \> 4.0/5.0. |

## 6. Conclusiones y Viabilidad de la Alineación

El análisis mediante el Modelo de Alineación Estratégica (SAM) demuestra que el desarrollo del proyecto AgendaLab responde de manera directa y justificada a los objetivos de la Facultad de Ingeniería de la Universidad Nacional de Colombia. Lejos de constituir un mero desarrollo de software independiente, AgendaLab actúa como una palanca tecnológica que transforma la gestión operativa de los laboratorios, maximiza el valor público de la infraestructura universitaria y sienta las bases para una gestión eficiente, transparente e inteligente guiada por datos.

| **Dominio SAM** | **Aplicación en AgendaLab** |
| --- | --- |
| Estrategia institucional | Acceso equitativo a actividades, menor carga administrativa y mejor aprovechamiento del laboratorio piloto. |
| Estrategia de TI | Laboratorio → Actividad → Franja disponible → Reserva; reglas configurables, control de concurrencia, notificaciones y datos para decidir. |
| Infraestructura organizacional y procesos | Autoservicio para estudiantes; encargado que revisa solicitudes y verifica la asistencia mediante QR; administrador propio de cada laboratorio. |
| Infraestructura de TI y procesos | Plataforma web adaptable; arquitectura preparada para varios laboratorios con esquemas de datos independientes; validación inicial en un laboratorio. Sesiones de 30 minutos de inactividad, correos en máximo 60 segundos y logs técnicos conservados 12 meses. |

## Adjuntos de la página

- [Hito 1 - AgendaLab_ Planeación BPMN 2.0 As-Is y Mapa de Calor.docx](attachments/13795374.docx)
- [image-20261015-034405.png](attachments/14024744.png)
