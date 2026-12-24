# CV Builder — empezar desde un archivo JSON

Este kit trae tres archivos:

- `cv-example.json`: un CV de ejemplo completo (persona y empresas ficticias). Cópialo y cambia los datos por
  los tuyos.
- `README.md`: esta guía, con qué significa cada campo y cómo importar el archivo.
- `AI-PROMPT.md`: un prompt listo para pegar y convertir, con un asistente de IA, el CV que ya tienes (PDF o
  Word) a este formato.

## Importar el archivo

En la pantalla de bienvenida elige **Importar archivo JSON…** (con un CV ya abierto: **Inicio → Empezar con
otro CV → Importar archivo JSON…**). La app revisa el archivo antes de usarlo y, si algo está mal, te dice
qué; antes se guarda una copia de tu CV actual. Después de importar, todo se puede editar en la app.

## Textos en varios idiomas

Los textos que cambian con el idioma se escriben una vez por idioma:

```json
"headline": { "es": "Coordinadora de proyectos", "en": "Project Coordinator" }
```

`locales` lista los idiomas de tu CV y `defaultLocale` es el principal (se usa cuando falta una
traducción). Nombres, correo, teléfono, enlaces, fechas, calificaciones, `id`, `issuer` y `stack` no van por
idioma.

## Campo por campo

| Campo                 | Qué es                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| `schemaVersion`       | Siempre `1` en este formato.                                                                      |
| `person`              | `name`, `headline` (tu título), `location`, `phone`, `email`, `links` (`label` y `url`).          |
| `summary`             | Tu resumen profesional, un párrafo corto.                                                         |
| `skills`              | `name`, `rating` de 0 a 5 en pasos de 0.5 (4.5 = cuatro estrellas y media), `max` (5), `visible`. |
| `skillsExtra`         | Una línea con otras habilidades, que se muestra después de las calificadas.                       |
| `languages`           | `name`, `level` (por ejemplo "Avanzado (C1)") y una `rating` opcional de 0 a 5.                   |
| `experience`          | Tus trabajos: `company`, `role`, `location`, `start`, `end`, `bullets` (logros), `stack`.         |
| `earlierExperience`   | Trabajos anteriores, en una sección más breve. Mismos campos que `experience`.                    |
| `education`           | `institution`, `degree`, `location`, `start`, `end`.                                              |
| `certifications`      | `title`, `shortTitle` opcional, `issuer`, una `date` (o `start`/`end`) y `status`.                |
| `achievements`        | Premios o actividades: un `text` cada uno.                                                        |
| `metadata` (opcional) | Lo que se escribe dentro de los archivos exportados: `title`, `subject`, `author`, `keywords`…    |

## Reglas para evitar errores

- **Fechas**: `"2024"` o `"2024-03"` (año y mes). Un `end` en `null` significa "a la fecha".
- **`status`** de una certificación: `"completed"` (terminada) o `"inProgress"` (en curso).
- **`id`**: un nombre corto y único en su lista (`"trabajo-1"`, `"ingles"`); letras, números y guiones.
- Quita lo que no tengas: una lista vacía `[]` está bien, y también omitir la sección.
- JSON es estricto: textos entre comillas dobles, comas entre elementos, sin coma después del último y sin
  comentarios. Un editor de texto que marque los errores de JSON te muestra la línea (ver _Sin IA_ abajo) — mejor
  que un validador en línea, que recibiría tu CV.

## Sin IA

**Lo más fácil — sin JSON.** En la app elige **Empezar con un CV vacío** y escribe tu CV en el editor, sección
por sección; la app se encarga del formato.

**O llena este ejemplo a mano:**

1. Instala un editor gratuito que marque los errores de JSON mientras escribes, como
   [Visual Studio Code](https://code.visualstudio.com) (Windows, macOS y Linux). El Bloc de notas de Windows también sirve, pero no marca
   nada; evita los procesadores de texto y TextEdit de macOS, que cambian las comillas y el formato del archivo.
2. Haz una copia de `cv-example.json` (conserva el original para comparar) y abre la copia en el editor.
3. Recórrelo de arriba abajo cambiando los valores que van después de cada `:` y dentro de cada lista: textos
   entre comillas, números (`"rating": 4.5`), `true`/`false` y `null` (un empleo que terminó: cambia `null` por
   una fecha entre comillas, `"2024-03"`). Deja igual los nombres de los campos, las comillas de los textos, las
   comas, los corchetes `[ ]` y las llaves `{ }`.
4. Para quitar un elemento, borra su bloque `{ … }` completo y una coma junto a él — la de después, o la de antes
   si es el último. Para agregar uno, copia un bloque junto con su coma (`{ … },`), pégalo justo antes de otro
   bloque y ponle un `id` nuevo.
5. ¿Un solo idioma? Pon ese código en `locales` y `defaultLocale` (por ejemplo `["es"]` y `"es"`), llena ese
   idioma en cada texto y borra la línea del otro idioma (la segunda, por ejemplo `"en": "…"`) y la coma al final de
   la línea de arriba; si no, los textos del ejemplo se quedan en tu proyecto.
6. Guárdalo (el editor guarda en UTF-8, que conserva los acentos) e impórtalo con **Importar archivo JSON…**.

Los cinco errores más comunes:

- Falta una coma entre dos campos o dos elementos.
- Una coma después del último elemento de una lista o del último campo de un bloque.
- Comillas dobles rectas dentro de un texto: escribe `\"` o usa comillas tipográficas (“ ”).
- Una fecha escrita de otra forma: solo `"2024"` o `"2024-03"`, nunca `"03/2024"`.
- Un `status` de certificación que no es `"completed"` ni `"inProgress"`.

Si la app dice **El archivo no es un JSON válido.** o **El archivo no tiene el formato esperado.**, te muestra qué
corregir: la línea y la columna, el lugar (`experience → elemento 1 → start` es la fecha de inicio de tu primer
empleo) y qué va ahí. Corrígelo, guarda el archivo y vuelve a importarlo; tu CV en la app queda como estaba.

Si el archivo se importa pero la app no usó algo de él (el nombre de un campo mal escrito, un bloque pegado dos veces), la
app también lo lista. Puedes dejar notas tuyas: ponles un nombre que empiece con `$` o `_`, como `"_nota"`.

## Usar un asistente de IA

Abre `AI-PROMPT.md`, copia el prompt en tu asistente, adjunta tu CV actual y este `cv-example.json`, y guarda
la respuesta como archivo `.json`. Luego impórtalo y **revisa cada fecha y cada dato**: los asistentes se
pueden equivocar. Si la app rechaza el archivo, **Copiar detalles** copia qué corregir, listo para pegárselo al
asistente.

**Privacidad**: CV Builder no envía nada a ningún lado. Usar un asistente en línea significa enviarle tu CV a
ese servicio; quita lo que no quieras compartir (por ejemplo tu teléfono o tu dirección) antes de adjuntarlo.

## Otros archivos que la app importa

También sirven un proyecto exportado desde CV Builder (JSON) y un archivo [JSON Resume](https://jsonresume.org).
