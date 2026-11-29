# Instrucciones para agentes en AgendaLab

- Usa el espacio de entrega **SISINFO (`S`)** como fuente de producto. Empieza por el [índice de fuentes](docs/sisinfo/README.md) y lee el apartado original de cada HU, RNF o CP antes de modificar código o documentación.
- Usa inglés para el código, los identificadores, los nombres de archivos y directorios y los contratos técnicos. Escribe en español de Colombia todo texto que reciba quien usa la aplicación, incluidos los mensajes de validación y las etiquetas de accesibilidad. Sigue la [convención de idioma](docs/agent-workflow.md#convención-de-idioma).
- Para cada cambio registra la HU, el hallazgo de prueba o la decisión del equipo que lo respalda. Si una fuente está inaccesible o contradice otra, consulta [las discrepancias](docs/discrepancies.md) y describe el impacto sobre tu tarea. Eleva la decisión al equipo si afecta el comportamiento o el alcance acordados.
- Conserva el monolito modular por capas y las responsabilidades de cada módulo. Aplica autorización y reglas de negocio en el backend, protege las transiciones concurrentes y conserva la evidencia con el cambio correspondiente. Consulta [Arquitectura](docs/architecture.md).
- En trabajos de interfaz reutiliza componentes del sistema de diseño y verifica los recorridos en el visor. Para un bloque grande de trabajo en Figma guarda una versión con nombre. Usa datos ficticios en pruebas y evidencias.
- Registra qué comprobaste, qué quedó pendiente y cómo intervino la IA. Consulta [el flujo de trabajo y los comandos del harness](docs/agent-workflow.md).
