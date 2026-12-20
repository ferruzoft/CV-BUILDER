# Prompt para convertir tu CV con un asistente de IA

1. Copia el texto entre las líneas de abajo en tu asistente de IA.
2. Adjunta tu CV actual (PDF o Word) y el archivo `cv-example.json` de este kit.
3. Guarda la respuesta como `mi-cv.json` e impórtala en CV Builder (**Importar archivo JSON…**).
4. Lee con cuidado el CV importado: revisa cada fecha, nombre y número.

Privacidad: la app no envía nada, pero el asistente recibe lo que adjuntes. Quita antes lo que no quieras
compartir.

---

Adjunto mi CV y un archivo llamado cv-example.json. Reescribe mi CV como JSON con exactamente la misma
estructura que cv-example.json:

- Usa las mismas claves y el mismo anidamiento. No agregues ni renombres claves. Mantén "schemaVersion": 1.
- Escribe mis textos en español, como valores "es"; pon "defaultLocale" en "es" y "locales" en ["es"].
  Si mi CV está en otro idioma, tradúcelo con fidelidad.
- Usa solo información que esté en mi CV. Nunca inventes trabajos, fechas, cifras, habilidades ni
  certificaciones. Si falta algo, omite el campo o usa una lista vacía [].
- Fechas como "AAAA" o "AAAA-MM". Para el trabajo actual, "end": null.
- Cada elemento de una lista necesita un "id": corto, único en su lista, con minúsculas, números y guiones.
- Pon los logros de cada trabajo en "bullets", uno por elemento, empezando con un verbo.
- Habilidades: da "rating" de 0 a 5 en pasos de 0.5 solo si mi CV muestra un nivel; si no, usa 3.
- Certificaciones: "status" es "completed" o "inProgress".
- Responde solo con el JSON, completo y válido, sin comentarios ni explicaciones.

---
