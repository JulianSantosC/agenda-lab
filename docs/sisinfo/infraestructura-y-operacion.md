# Infraestructura y Operación

[Original en SISINFO](https://unal-team-x5hf0g24.atlassian.net/wiki/spaces/S/pages/21364740/Infraestructura+y+Operaci+n) · ID `21364740` · versión 1 · revisión de edición 195 · 2026-10-23

# Revisar y definir los siguientes aspectos

- Infraestructura: servidor, proveedor de alojamiento, entorno de ejecución y dominio.  
- Para BD: NEON (un opción gratuita y buena)  
- Para back: Render (opción gratuita, aunque tiene problemas cuando no se usa el back en 15 mins se duerme, y ahí que esperar 30 segundos a que despierte cuando le llegue otra llamada)  
- para front: Vercel (opción gratuita. También se “duerme” al no recibir llamadas, pero se despierta en segundos, así que no creo que no habría problema). Aquí el dominio que le pongamos, quedaría como https://midominio.vercel.app, para tenerlo en cuenta.  
- alojamiento: ¿Alojaremos archivos como imágenes, quizás para las imágenes de avatar? Porque tocaría quizar mirar entonces un data lake.
- Despliegue: ambientes de desarrollo, pruebas y producción; automatización y estrategia de publicación.
- Operación: copias de seguridad, recuperación, monitoreo, actualizaciones y mantenimiento.  
- ¿Habíamos hablado de hacer backups?
