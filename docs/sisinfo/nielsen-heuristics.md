# Cumplimiento Heurísticas de Nielsen

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/45547521/Cumplimiento+Heur+sticas+de+Nielsen) · ID `45547521` · versión 1 · 2026-11-18

|  |
| --- |
|  |


**Heurísticas del prototipo**

Evaluación de la versión final frente a las 10 heurísticas de usabilidad de Nielsen

|  |  |
| --- | --- |
| **Proyecto** | AgendaLab: sistema de reservas de laboratorios |
| **Laboratorio piloto** | Laboratorio Integrado de Ingeniería Industrial |
| **Asignatura** | Sistemas de Información · Facultad de Ingeniería · Universidad Nacional de Colombia, sede Bogotá |
| **Autoría** | Grupo AgendaLab |
| **Tarea en Jira** | SCRUMBAN-124 · Responsable: Andrés Felipe Martínez |
| **Versión del prototipo** | Final · 17 de noviembre de 2026 (Figma: «Agenda Lab», página 2. Wireframes) |

  

# 1. Objetivo y alcance

Documentar cómo la versión final del prototipo de AgendaLab (17 de noviembre de 2026) cumple las 10 heurísticas de usabilidad de Nielsen. La tarea exige al menos cinco; se evalúan las diez para mostrar el estado completo del diseño.

**Objeto evaluado: **141 pantallas (escritorio y celular) y 26 ventanas emergentes del archivo de Figma «Agenda Lab», para los roles Estudiante y Administrador del laboratorio, con más de 1.700 interacciones conectadas.

**Método: **inspección heurística de cada flujo en el prototipo navegable, contrastada con los hallazgos de las pruebas con usuarios (Reporte RITE) y con los cambios registrados en el documento de evidencias. Escala: Cumple, Cumple parcialmente o No cumple.

# 2. Resumen de resultados

|  |  |  |
| --- | --- | --- |
| **Heurística** | **Valoración** | **Evidencia principal en la versión final** |
| 1. Visibilidad del estado del sistema | Cumple | Confirmaciones de éxito, estados de reserva, menú activo, migas de pan. |
| 2. Relación con el mundo real | Cumple | Lenguaje del laboratorio, «1 cupo = 1 persona», calendario semanal, formato colombiano. |
| 3. Control y libertad del usuario | Cumple | Volver y editar, Seguir editando, Mantener reserva, reprogramar sin perder la reserva. |
| 4. Consistencia y estándares | Cumple | Un solo rol administrativo con menú único; componentes y ubicación de acciones constantes. |
| 5. Prevención de errores | Cumple | Confirmaciones antes de reservar, cancelar tarde, salir sin guardar o crear excepciones. |
| 6. Reconocer antes que recordar | Cumple | Plazos, cupos y requisitos visibles donde se necesitan. |
| 7. Flexibilidad y eficiencia de uso | Cumple parcialmente | Accesos directos y personalización de accesibilidad; faltan atajos de teclado en el prototipo. |
| 8. Diseño estético y minimalista | Cumple | Identidad UNAL sobria, una tarea por pantalla, color reservado para acciones y estados. |
| 9. Reconocer y recuperarse de errores | Cumple | Mensajes con causa y solución, señalados con color, ícono y texto. |
| 10. Ayuda y documentación | Cumple | Íconos de información con ventanas breves, textos de ayuda y pantalla de soporte. |

Resultado: nueve heurísticas se cumplen y una se cumple parcialmente. Frente a la evaluación anterior (wireframes del 5 de noviembre), las heurísticas 1, 5, 9 y 10 se fortalecieron con los hallazgos de las pruebas.

# 3. Análisis por heurística

## 3.1 Visibilidad del estado del sistema

*El sistema informa siempre qué está ocurriendo mediante retroalimentación oportuna.*

- Cada acción importante termina en una confirmación: reserva confirmada (15-03), reprogramación (18-01), rechazo registrado (23-04), excepción agregada (08-05) y asistencia registrada (37-05).
- Las reservas muestran su estado con etiqueta de color y texto (Confirmada, Pendiente de aprobación, Vencido).
- El menú marca la sección activa y las migas de pan indican la ubicación.

**Relación con las pruebas: **Pedro no sabía si el registro manual de asistencia se había guardado; ahora se muestra una alerta de éxito con responsable y hora.

*Figura 1. Confirmación visible después de registrar asistencia manual.*

## 3.2 Relación entre el sistema y el mundo real

*Se usan palabras y conceptos familiares para el usuario, en un orden natural.*

- Vocabulario del laboratorio: franjas, práctica guiada, capacitación, aval docente, aforo.
- Los cupos se expresan en personas («Quedan 4 cupos» = 4 personas más) y los asistentes como «personas por reserva».
- Los elementos se separan en «Lo que proporciona el laboratorio» y «Lo que debe traer usted».
- Horarios en formato colombiano (2:00 – 4:00 p. m.) y calendario semanal.

**Relación con las pruebas: **Diego interpretó los cupos como máquinas y dudó sobre los elementos; ambos conceptos se reescribieron.

## 3.3 Control y libertad del usuario

*El usuario puede salir de una acción no deseada sin consecuencias.*

- Las ventanas de confirmación ofrecen siempre una salida: «Volver y editar», «Seguir editando», «Mantener reserva» o «Volver».
- Reprogramar permite cambiar de franja sin cancelar la reserva.
- El escudo lleva al inicio de cada rol desde cualquier pantalla.

## 3.4 Consistencia y estándares

*Las mismas palabras, acciones y componentes significan lo mismo en todo el sistema.*

- Un único rol administrativo con el mismo menú de cinco opciones en escritorio (lateral) y celular (barra inferior).
- Componentes del sistema de diseño reutilizados en todas las pantallas (botón, campo, alerta, etiqueta de estado).
- Acción principal siempre a la derecha y en verde; acciones secundarias con borde.
- Trato formal de «usted» en todos los textos e identidad visual alineada con los portales de la Universidad.

**Relación con las pruebas: **La administradora del Laboratorio 101 percibió familiaridad con otras aplicaciones de la UNAL. Su comentario sobre los roles llevó a unificarlos.

*Figura 2. Menú inferior del administrador en celular, con las mismas opciones que en escritorio.*

## 3.5 Prevención de errores

*Es mejor evitar el error que tener que corregirlo.*

- Ventana «¿Confirma esta reserva?» con el resumen antes de crearla.
- La cancelación tardía advierte que cuenta como incumplimiento; se conserva la confirmación en dos pasos.
- Avisos antes de salir con cambios sin guardar y antes de agregar una excepción que cancelará reservas.
- Controles que limitan los valores posibles: selector de asistentes con − y +, selectores de hora y chips de días.

**Relación con las pruebas: **Diego valoró los dos pasos para cancelar porque evitan errores accidentales.

*Figura 3. Advertencia de cancelación tardía con salida «Mantener reserva».*

## 3.6 Reconocer antes que recordar

*La información necesaria está visible y no depende de la memoria del usuario.*

- Cada reserva muestra sus plazos para cancelar y reprogramar sin incumplimiento.
- La duración, los cupos y los requisitos de la actividad aparecen donde se toma la decisión.
- Los horarios muestran una vista previa de las franjas que verán los estudiantes.

## 3.7 Flexibilidad y eficiencia de uso

*El sistema sirve tanto a usuarios nuevos como a usuarios frecuentes.*

- El administrador entra directamente a «Asistencia de la franja», su tarea diaria, con acceso inmediato al escáner QR.
- Panel de accesibilidad con tamaño de texto, alto contraste, subrayado de enlaces, espaciado y pausa de animaciones; el alto contraste se activa en un clic desde el encabezado.
- Pendiente: los atajos de teclado están documentados en el panel, pero no se pueden simular en Figma.

**Relación con las pruebas: **Pedro no encontraba el alto contraste; ahora está en el encabezado de todas las pantallas.

*Figura 4. Panel de herramientas de accesibilidad.*

## 3.8 Diseño estético y minimalista

*Cada elemento compite por la atención: solo debe aparecer lo relevante.*

- Identidad institucional sobria: verde azulado UNAL, blanco y un solo color de acento.
- Una tarea principal por pantalla; la información secundaria se mueve a ventanas de información en lugar de llenar la pantalla.
- El color se reserva para acciones y estados (verde, ámbar, rojo).

**Relación con las pruebas: **Los participantes de la iteración 2 calificaron el diseño como bonito y acorde con los lineamientos gráficos.

## 3.9 Ayudar a reconocer, diagnosticar y recuperarse de errores

*Los mensajes de error explican el problema y cómo resolverlo, en lenguaje claro.*

- Los errores se muestran arriba del formulario y junto al campo, con borde rojo, ícono y texto.
- Cada mensaje dice la causa y la solución (por ejemplo, «Indicó 7 asistentes y el máximo es 6. Corrija el número para continuar»).
- La acción que no se puede completar queda deshabilitada.

**Relación con las pruebas: **Pedro no alcanzó a ver el error por superar el máximo de asistentes; ahora es lo primero que se ve.

*Figura 5. Error por superar el máximo de asistentes.*

## 3.10 Ayuda y documentación

*La ayuda debe ser fácil de encontrar, enfocada en la tarea y breve.*

- Íconos «i» junto a cupos, plazos, aprobación, código de referencia, QR y estados; abren una ventana breve que se cierra con «Entendido».
- Explicación en tres pasos de cómo se generan las franjas en la configuración de horarios.
- Textos de ayuda en los campos y pantalla de Ayuda y soporte accesible desde el pie de página.

**Relación con las pruebas: **La mayoría de los hallazgos de la iteración 1 eran dudas de interpretación; se resolvieron con ayuda contextual, sin cambiar los flujos.

*Figura 6. Ventana de información sobre el significado de un cupo.*

# 4. Limitaciones y mejoras pendientes

- Atajos de teclado y persistencia real del alto contraste: se documentan, pero el prototipo de Figma no los simula.
- Algunas ventanas solo se cierran con su botón y no al hacer clic fuera, por una limitación del editor.
- El prototipo no permite escribir en los campos; los errores de validación se muestran en pantallas de documentación.
- Pendiente decidir si el catálogo mostrará el estado «Temporalmente no disponible» para prácticas con equipos fuera de servicio.

# 5. Declaración de uso de inteligencia artificial

El Grupo AgendaLab utilizó Claude, el asistente de inteligencia artificial de Anthropic, como herramienta de apoyo durante el diseño y la validación del prototipo. Se usó en sesiones de trabajo con memoria de la conversación y con conectores autorizados por el equipo hacia Figma (archivo del prototipo), Jira (historias de usuario y tareas) y el navegador integrado para revisar el prototipo.

|  |  |
| --- | --- |
| **Responsabilidad** | **Quién la asumió** |
| Definir alcance, historias de usuario y criterios de aceptación | Equipo AgendaLab (Jira) |
| Realizar las pruebas con usuarios y registrar los hallazgos | Equipo AgendaLab (acta de hallazgos, mensajes con los laboratorios) |
| Tomar las decisiones de funcionamiento (roles, QR, excepciones, aprobación, cupos) | Equipo AgendaLab |
| Proponer alternativas de diseño y señalar contradicciones con las HU | Claude, a solicitud del equipo; cada propuesta fue aceptada, ajustada o descartada por el equipo |
| Aplicar en Figma los cambios decididos y conectar los flujos | Claude, mediante el conector de Figma, con revisión del equipo en el prototipo |
| Redactar y organizar este documento a partir de las fuentes del equipo | Claude; revisión, corrección y aprobación final del equipo |

**Uso de la IA en este documento**  
Claude realizó la inspección heurística sobre la versión final del prototipo a partir del informe heurístico anterior, que el equipo ya había revisado, y la relacionó con los hallazgos de las pruebas. Tomó las capturas directamente de Figma. La valoración de cada heurística fue revisada por el equipo antes de la entrega.

**Controles aplicados. **

- Las decisiones de funcionamiento se tomaron en el equipo antes de pedir su ejecución; cuando una propuesta contradecía una HU (por ejemplo, HU-08 y HU-16), se consultó antes de aplicarla.
- Antes de cada bloque de cambios se guardó una versión en el historial de Figma para poder revertirlo.
- Los datos que aparecen en las pantallas son ficticios. Los nombres de los participantes se incluyen porque el docente los conoce; no se compartió otra información personal.
- El contenido generado puede contener errores: el equipo verificó los datos, las fechas y las afirmaciones antes de entregar.

# 6. Referencias

- [Nielsen Norman Group. 10 Usability Heuristics for User Interface Design.](https://www.nngroup.com/articles/ten-usability-heuristics/)
- [W3C. Web Content Accessibility Guidelines (WCAG) 2.1.](https://www.w3.org/TR/WCAG21/)
- [Universidad Nacional de Colombia. Guía web de identidad institucional.](https://identidad.unal.edu.co/guia-web/)

## Adjuntos de la página

- [att_5_for_45547521.png](attachments/45547549.png)
- [att_4_for_45547521.png](attachments/45547545.png)
- [att_3_for_45547521.png](attachments/45547541.png)
- [att_2_for_45547521.png](attachments/45547537.png)
- [att_0_for_45547521.jpeg](attachments/45547533.jpeg)
- [att_1_for_45547521.png](attachments/45547529.png)
- [att_6_for_45547521.png](attachments/45547560.png)
