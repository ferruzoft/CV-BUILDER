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
  comentarios. Si la app dice que el archivo no es un JSON válido, pégalo en cualquier validador de JSON en
  línea para encontrar la línea.

## Usar un asistente de IA

Abre `AI-PROMPT.md`, copia el prompt en tu asistente, adjunta tu CV actual y este `cv-example.json`, y guarda
la respuesta como archivo `.json`. Luego impórtalo y **revisa cada fecha y cada dato**: los asistentes se
pueden equivocar.

**Privacidad**: CV Builder no envía nada a ningún lado. Usar un asistente en línea significa enviarle tu CV a
ese servicio; quita lo que no quieras compartir (por ejemplo tu teléfono o tu dirección) antes de adjuntarlo.

## Otros archivos que la app importa

También sirven un proyecto exportado desde CV Builder (JSON) y un archivo [JSON Resume](https://jsonresume.org).
