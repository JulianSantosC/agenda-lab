# Auditoría de Accesibilidad (WCAG)

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/38993955/Auditor+a+de+Accesibilidad+WCAG) · ID `38993955` · versión 3 · 2026-11-17

**Aplicación:** AgendaLab

**Versión del Prototipo:** v1.0 - Figma

**Análisis de Contraste de Color**

**Criterio WCAG 2.1 AA:** Relación mínima de 4.5:1 para texto normal y 3:1 para texto grande (≥ 18pt) o componentes de interfaz.

Se uso WebAIM Contrast Checker para verificar los contrastes

|  |  |  |  |  |
| --- | --- | --- | --- | --- |
| **Elemento Evaluado** | **Color Texto (HEX)** | **Color Fondo (HEX)** | **Ratio Obtenido** | **Estado (WCAG AA)** |
| Textos encabezado y pie de pagina | #FFFFFF | #066B60 | 6.40:1 | **Cumple** |
| Logo Agendalab | #066B60 | #FFFFFF | 6.40:1 | **Cumple** |
| Título y Textos negros     | #222222 | #FFFFFF | 15.91:1 | **Cumple** |
| Textos grises | #5C6170 | #FFFFFF | 6.18:1 | **Cumple** |
| Botones fondo verde | #FFFFFF | #088577 | 4.53:1 | **Cumple** |
| Botones fondo blanco | #066B60 | #FFFFFF | 6.40:1 | **Cumple** |
| Alerta error Titulos y acciones | #A61B30 | #FDECEE | 6.53:1 | **Cumple** |
| Alerta error Descripcion | #222222 | #FDECEE | 13.95:1 | **Cumple** |
| Alerta aviso Titulos y acciones | #8A6100 | #FFF6DB | 5.13:1 | **Cumple** |
| Alerta aviso Descripcion | #222222 | #FFF6DB | 14.74:1 | **Cumple** |
| Alerta info Titulos y acciones | #192950 | #E8EEF7 | 12.21:1 | **Cumple** |
| Alerta info Descripcion | #222222 | #E8EEF7 | 13.64:1 | **Cumple** |
| Alerta exito Titulos y acciones | #1B6B3A | #E6F4EA | 5.76:1 | **Cumple** |
| Alerta éxito Descripcion | #222222 | #E6F4EA | 14.01:1 | **Cumple** |

** **

**Tamaños de Fuente, Legibilidad y Áreas Táctiles**

**Criterio:** Cuerpo de texto mínimo de 16px, interlineado ≥ 1.5x y áreas táctiles mínimas de 48x48 dp.

|  |  |  |  |
| --- | --- | --- | --- |
| **Elemento** | **Tamaño Fuente** | **Área Táctil (dp)** | **Estado** |
| Textos descriptivos | 16px (Interlineado 24px) | N/A | **Cumple** |
| Textos pequeños | 14px (Interlineado 20x) | N/A | **No Cumple          **mínimo de 16px    interlineado ≥ 1.5x |
| Textos muy pequeños | 12px (Interlineado 16x) | N/A | **No Cumple         **mínimo de 16px    interlineado ≥ 1.5x |
| Titulos (escritorio) | 24px (Interlineado 32 px) | N/A | **No Cumple **interlineado ≥ 1.5x |
| Titulos (telefono) | 22px (Interlineado 28px) | N/A | **No Cumple **interlineado ≥ 1.5x |
| subtitulos | 20px (Interlineado 28 px) | N/A | **No Cumple **interlineado ≥ 1.5x |
| Botones de confirmación | 16px | 48x100+ dp | **Cumple** |
| Boton de accesibilidad (escritorio) | 14px | 41x134 dp | **No Cumple             **áreas táctiles mínimas de 48x48 dp |
| Boton de accesibilidad (telefono) | N/A | 44x44 dp | **No Cumple             **áreas táctiles mínimas de 48x48 dp |
| Botones navegación estudiante (escritorio) | 16px | 53x56+ dp | **Cumple** |
| Botones navegación estudiante (telefono) | 12px | 64x88 dp | **No Cumple**        mínimo de 16px |
| Botones navegación encargado y administrador (escritorio) | 16px | 48x239 dp | **Cumple** |
| Botones navegación encargado y administrador (telefono) | 12px | 64x70 dp | **No Cumple**        mínimo de 16px |
| Logo AgendaLab | 20px | 48x143 dp | **Cumple** |
| Botón Perfil (escritorio) | 14px (Interlineado 20x) | 36x109 | **No Cumple         **mínimo de 16px    interlineado ≥ 1.5x áreas táctiles mínimas de 48x48 dp |

**Plan de Mejoras y Acciones Correctivas**

1. **Ajuste de Áreas Táctiles:** Incrementar el tamaño de los contenedores de algunos botones principalmente en la versión para teléfono ya que no cumplen con los estándares.
2. **Ajuste tamaños de fuente:** ajustar los tamaños de fuente para mejorar la visibilidad de los textos, aunque se alcancen a leer bien en una pantalla grande en un teléfono siguen siendo muy pequeños como para leerlos fácilmente


**Uso de IA en este documento**

únicamente para la consulta de los criterios que deben cumplir los elementos
