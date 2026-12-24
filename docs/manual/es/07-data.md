# Ajustes, copias y mudanza

Tu CV vive en esta computadora, en archivos legibles, con copias automáticas.

![Idioma de la interfaz (1), el proyecto completo como zip (2) y las copias de seguridad (3)](../images/es/settings.webp)

1. **Idioma de la interfaz** y **Apariencia** cambian solo la app; tu CV conserva los colores de su tema.
2. **Proyecto completo (zip)**: tus datos en todos los idiomas, tus temas, fuentes e íconos en un solo archivo.
   **Exportar proyecto (.zip)…** para llevarlo a otra computadora o guardar una copia en otro lugar; **Importar
   proyecto (.zip)…** reemplaza el proyecto actual (antes se guarda una copia).
3. **Copias de seguridad**: una copia cada día que usas la app (las últimas 20) y antes de importar o restaurar.
   **Hacer copia ahora** crea una; **Restaurar** recupera una. Importar y restaurar preguntan antes.

## Si un archivo se rechaza

![Qué corregir: el lugar en el archivo (1), la línea (2) y la lista para copiar (3)](../images/es/import-problems.webp)

Cuando un archivo JSON no se puede importar, la app dice qué corregir, y tu CV queda como estaba:

1. La línea y la columna, y el lugar en el CV, con el nombre del elemento.
2. Qué está mal, qué va ahí, y esa línea del archivo.
3. **Copiar detalles** copia la lista, para corregir el archivo en un editor de texto o enviarla a quien lo hizo.
   Contiene partes de tu archivo.

Corrígelo, guarda el archivo y vuelve a importarlo. Una coma o una comilla fuera de lugar oculta lo demás, así que esos
errores salen de uno en uno. Si el archivo es demasiado grande, la app dice qué parte ocupa más.

## Si algo no se importó

![El aviso después de importar (1) y lo que tenía el archivo y no está en tu CV (2)](../images/es/left-out.webp)

Un archivo se puede importar y aun así tener algo que la app no usó: un nombre mal escrito (`experiencia` en lugar de
`experience`), una parte escrita dos veces, una fecha que no puede leer. El aviso lo lista, con su línea y, si hay un
nombre parecido, ese nombre. Corrige el archivo y vuelve a importarlo, o agrega lo que falta en el editor.

Tus propias notas no aparecen en la lista: cualquier nombre que empiece con `$`, `_` o `//`.

## Dónde se guardan tus datos

**Abrir carpeta de datos** la muestra. En Windows es `%APPDATA%\CV Builder\data\`, en macOS
`~/Library/Application Support/CV Builder/data/` y en Linux `~/.config/CV Builder/data/`. Actualizar o
desinstalar la app no la toca.

> Las copias de seguridad se quedan en esta computadora: guarda también el zip del proyecto en otro lugar.
