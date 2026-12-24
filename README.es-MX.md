# CV Builder

[English](README.md) · **Español (México)** · [Português (Brasil)](README.pt-BR.md)

Aplicación de escritorio (Electron) que funciona sin conexión para guardar un CV como **datos estructurados y
en varios idiomas**, y exportarlo con distintos diseños, formatos e idiomas, adaptado a cada postulación
mediante **variantes**.

Sin cuentas, sin servidores, sin telemetría: todo se queda en tu computadora.

> Estado: **MVP terminado**; hay mejoras en curso, consulta el [backlog](docs/BACKLOG.md) (en inglés).

## Qué hace

- **Un CV, muchos idiomas**: cada texto por idioma (es / pt / en para empezar, puedes agregar otros), con un
  panel de traducciones pendientes.
- **Tu propia estructura**: las secciones y los campos son datos — créalos, cámbiales el tipo, reordénalos u
  ocúltalos desde el editor; cambiar un tipo nunca pierde valores; deshacer y rehacer para todo. Eliminar o exportar
  pregunta antes, y un aviso dice cuando terminó (con Deshacer).
- **Vista previa en vivo** del PDF real con zoom y lupa, también en una ventana propia (otra pantalla) que sigue
  tus cambios y se ajusta a su ancho.
- **Variantes**: versiones del CV para cada tipo de postulación (secciones, elementos, límites, otro resumen,
  idioma, tema, nombre de archivo), comparadas lado a lado.
- **Tres diseños** (Navy Executive, Teal Sidebar, Minimal ATS) y un editor de temas; los temas nuevos son
  carpetas. Tus propias fuentes, y tu propio ícono de calificación (una muela para un dentista…) en lugar de
  estrellas. Un tema compartido que cargue algo de internet, o que use los trucos habituales para ocultar o
  agregar texto, se rechaza.
- **Exportaciones**: PDF etiquetado, Word nativo (fuentes incluidas, calificaciones como imágenes con texto
  alternativo), HTML autocontenido, Markdown, texto plano para ATS, JSON y JSON Resume — uno por uno o por
  lotes.
- **Metadatos del archivo** editados antes de exportar y **verificados después**; revisión ATS, "lo que ve el
  parser" y comparación local con una oferta de empleo.
- **Preparación del CV**: una cifra de 0 a 100 % en Inicio y en el editor, con los siguientes pasos primero (cuánto
  suma cada uno y un botón que te lleva ahí) y un aviso breve al 50, 80 y 100 %. Los criterios y sus pesos están en
  el [manual](docs/manual/es/02-editor.md).
- **Datos seguros**: JSON legible, copias de seguridad automáticas, el proyecto completo como zip. Los
  archivos que importas se revisan: uno dañado, o hecho para causar daño, se rechaza con el motivo (en un
  archivo JSON, la línea que hay que corregir y cómo escribirla), y de uno aceptado se dice qué no se importó. Los
  exportados no llevan scripts, macros ni enlaces peligrosos.
- **Tu interfaz**: español, portugués o inglés (menús incluidos); apariencia clara, oscura o la del sistema;
  una pantalla de Inicio y un recorrido guiado corto, que puedes repetir desde Ayuda → Tutorial.
- **Inicio fácil**: un kit de inicio (JSON de ejemplo, guía y un prompt de IA para convertir un CV en PDF o
  Word) y una explicación "?" junto a cada término técnico.

## Limitaciones y advertencias

Lee esto antes de confiar en la app para una postulación importante.

- **Probada solo en Windows 10 (x64).** Cada cambio pasa ahí las pruebas unitarias y las de la interfaz; la app
  empaquetada se prueba al final de cada paquete de trabajo, y antes de cada versión se prueba instalar, actualizar
  y desinstalar. Windows 11 y el instalador arm64 no se han ejecutado. **macOS nunca se ha compilado ni probado**: la
  configuración existe, pero nadie ha ejecutado la app en una Mac todavía — espera problemas y, por favor,
  repórtalos. **Linux es experimental**: las mismas pruebas (menos la comparación con los diseños aprobados) se
  ejecutan en Ubuntu 24.04, y sus paquetes se instalan y se abren en un Ubuntu y un Fedora limpios, pero todo dentro
  de Docker; nadie ha usado la app todavía en un escritorio Linux real.
- **Instaladores sin firmar, sin actualizaciones automáticas.** Windows SmartScreen (y Gatekeeper en macOS)
  muestran una advertencia la primera vez; las versiones nuevas se instalan a mano. Se publican los
  instaladores de Windows y los paquetes experimentales de Linux (en Releases); los de macOS se generan localmente.
- **Los archivos de Word se revisaron solo en Microsoft Word 365 para Windows.** LibreOffice, Google Docs,
  Pages y versiones anteriores de Word no se probaron y pueden acomodar el CV de otra forma (columnas laterales,
  espaciado). El PDF es la referencia.
- **La revisión ATS y la preparación del CV son una guía, no una garantía.** Revisan lo que suele confundir a
  los sistemas de seguimiento de candidatos; nadie puede asegurar cómo leerá un CV el sistema de una empresa en
  particular.
- **Accesibilidad**: el uso con teclado y las etiquetas para lectores de pantalla siguen las prácticas
  habituales, pero la app no se ha probado con un lector de pantalla real (NVDA, Narrador, VoiceOver).
- **Tus copias son tu responsabilidad.** Todo se queda en esta computadora, también las copias de seguridad
  (en la misma carpeta). Guarda una copia en otro lugar con _Proyecto completo (zip)_ en Ajustes. Desinstalar
  la app no borra tus datos.
- **El prompt de IA del kit de inicio**: la app no envía nada a ningún lado, pero un asistente de IA en línea
  recibe todo lo que le pegues o adjuntes.
- **Las fuentes y los íconos que agregues** se usan bajo sus propias licencias, que te toca respetar; una
  fuente debe permitir incrustarse en documentos. Los íconos de calificación deben ser SVG de un solo color con
  formas rellenas (los contornos, el texto y `use` no se dibujan).
- **Los textos ya listos existen en español, portugués e inglés** (títulos de sección, "actualidad", niveles de
  habilidad). Tu CV puede estar en cualquier idioma, pero en otros tendrás que escribir esos textos tú; los
  nombres de los meses vienen de los datos regionales incluidos en la app.

## Fuentes, íconos y temas para importar

Dónde encontrar material que CV Builder puede importar. Revisa la licencia de cada uno antes de usarlo.

- **Fuentes**: archivos TrueType (`.ttf`) cuya licencia permita incrustarlos en documentos y que tengan los acentos
  del español y el portugués — por ejemplo [Google Fonts](https://fonts.google.com) (descarga la familia y usa los archivos de su
  carpeta `static`), [Font Squirrel](https://www.fontsquirrel.com) y [The League of Moveable Type](https://www.theleagueofmoveabletype.com), casi todas con la licencia SIL
  Open Font License.
- **Íconos de calificación**: SVG de un solo color con formas rellenas — [Material Symbols](https://fonts.google.com/icons) (activa _Fill_;
  Apache 2.0), [Tabler Icons](https://tabler.io/icons) (el juego relleno; MIT), [Phosphor Icons](https://phosphoricons.com) (el estilo _Fill_; MIT) y
  [Bootstrap Icons](https://icons.getbootstrap.com) (los íconos que terminan en `-fill`; MIT).
- **Temas**: un tema de CV Builder es un `.cvtheme.zip` hecho con la app, así que todavía no hay un catálogo
  externo: importa uno que otra persona exportó, o parte de un tema incluido y guarda el tuyo
  ([Crear un tema](docs/CREATING_THEMES.md), en inglés).

## Requisitos del sistema

La app instalada no necesita nada más: trae su propio entorno de ejecución (no hay que instalar Node.js, Java ni
.NET ni configurar variables de entorno), funciona sin internet y, en Windows, se instala para tu usuario sin
permisos de administrador.

- **Windows** 10 u 11, de 64 bits (x64 o ARM64). En un Windows anterior el instalador se detiene con un mensaje y
  un enlace para [actualizar Windows](https://www.microsoft.com/software-download/windows11).
- **macOS** 13 Ventura o posterior, Intel o Apple silicon (todavía sin probar). Un macOS anterior se niega a abrir
  la app: [cómo actualizar macOS](https://support.apple.com/en-us/108382).
- **Linux** de 64 bits (x64; los paquetes ARM64 se compilan en una máquina ARM64): un Ubuntu, Debian o Fedora con
  soporte vigente. El paquete declara las pocas bibliotecas del sistema que usa la app, y al instalarlo se agrega
  la que falte (eso sí necesita internet).
- **Disco**: unos 400 MB para la app (el portable necesita unos 500 MB libres en la carpeta temporal cada vez
  que se abre) y unos 100 MB libres para tu CV, sus copias de seguridad y tus exportaciones. Al arrancar, la app
  revisa que pueda guardar en su carpeta de datos, que haya espacio libre y que sus archivos estén completos; si
  no, te dice qué hacer, en tu idioma.
- **Para compilarla desde el código** (solo desarrolladores): Node.js 22.12 o posterior y npm 10 o posterior
  ([descargar Node.js](https://nodejs.org/en/download); cómo instalarlo, en video:
  [Windows, macOS y Linux, en inglés](https://www.youtube.com/watch?v=zgG1wG2APBY),
  [Windows 11, en español](https://www.youtube.com/watch?v=9_coxUjgp5w)). `npm run dev` los revisa antes de arrancar y `npm ci` al terminar de instalar; los dos dicen qué falta.

## Instalación

Descarga el archivo de tu sistema desde [Releases](../../releases/latest). Los instaladores de macOS no se publican:
genéralos tú, consulta [Empaquetado](#empaquetado).

- **Windows**: `CV-Builder-<version>-setup-x64.exe` (o `-arm64`) se instala para el usuario actual; o ejecuta
  `CV-Builder-<version>-portable-x64.exe` sin instalar (se descomprime cada vez: unos segundos, con una barra en
  movimiento). No están firmados: SmartScreen pregunta una vez (_Más información → Ejecutar de todas formas_).
  Para actualizar, ejecuta el instalador nuevo: dice qué versión reemplaza, y tus CV, temas, fuentes y copias de
  seguridad se conservan.
- **macOS** (todavía sin probar, ver arriba): abre el `.dmg` y arrastra la app a Aplicaciones. macOS bloquea las
  apps sin firmar la primera vez: permite abrirla en Configuración del Sistema → Privacidad y seguridad (en
  versiones anteriores, clic derecho → _Abrir_).
- **Linux** (experimental, ver arriba): en la carpeta del archivo, `sudo apt install ./CV-Builder-<version>-amd64.deb`
  en Ubuntu y Debian, o `sudo dnf install ./CV-Builder-<version>-x86_64.rpm` en Fedora. Para actualizar, haz lo mismo con
  el archivo nuevo; tus CV, temas, fuentes y copias de seguridad se conservan.

Cómo usarla: el **[manual de usuario](docs/manual/es/README.md)**, con imágenes — también dentro de la app (Ayuda →
Manual de usuario, F1).

### Dónde se guardan tus datos

| Sistema | Carpeta                                          |
| ------- | ------------------------------------------------ |
| Windows | `%APPDATA%\CV Builder\data\`                     |
| macOS   | `~/Library/Application Support/CV Builder/data/` |
| Linux   | `~/.config/CV Builder/data/`                     |

`cv.json` es el proyecto (JSON legible); `backups/` contiene las copias automáticas; tus propios temas, fuentes
e íconos de calificación están junto a la carpeta de datos, en `CV Builder/themes/`, `fonts/` e `icons/`.
Ajustes → _Abrir carpeta de datos_ abre la carpeta de datos. Desinstalar la app no borra estas carpetas.

## Documentación

| Documento                                                            | Para                                                                     |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Manual de usuario](docs/manual/es/README.md)                        | Usar la app, paso a paso y con imágenes                                  |
| [Crear un tema](docs/CREATING_THEMES.md)                             | Diseños nuevos sin código                                                |
| [Extender el esquema](docs/EXTENDING_THE_SCHEMA.md)                  | Secciones y campos nuevos (interfaz), tipos de campo nuevos, migraciones |
| [Empaquetado](docs/PACKAGING.md)                                     | Instaladores por sistema, firma, pruebas de la app instalada             |
| [Compatibilidad](docs/COMPATIBILITY.md)                              | Versiones fijadas y por qué                                              |
| [Seguridad](SECURITY.md) · [Cómo se revisa](docs/security/README.md) | Reportar un problema en privado; auditorías y revisión de pull requests  |
| [Backlog](docs/BACKLOG.md) · [Decisiones (ADR)](docs/adr)            | Mejoras previstas y las razones del diseño                               |

Estos documentos están en inglés, salvo este README y el manual de usuario.

## Desarrollo

Requisitos: Node.js **≥ 22.12** (se desarrolla con 24.x) y npm 10+; Windows 10/11 (principal), macOS o Linux.

```bash
npm ci
npm run dev          # app with hot reload
npm run verify       # the full local gate (there is no remote CI)
```

Tu CV real queda fuera de git: impórtalo una vez con _Importar archivo JSON…_ y vivirá en la carpeta de datos
de la app. Las pruebas y los ejemplos usan `fixtures/cv-fixture.json` (datos ficticios). `npm run check:privacy`
(parte de `verify` y de un hook de pre-commit) compara cada archivo versionado con tus datos reales y falla si
aparece algún valor; `npm run check:privacy -- --history` hace lo mismo con todo el historial de git.

| Script                  | Qué hace                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | Ejecuta la app en modo desarrollo                                                                                 |
| `npm run build`         | Compilación de producción en `out/`                                                                               |
| `npm start`             | Ejecuta la compilación de producción                                                                              |
| `npm run verify`        | **Revisión local completa**: privacidad, formato, lint, tipos, pruebas unitarias + cobertura, build, E2E + visual |
| `npm test`              | Pruebas unitarias (Vitest) con cobertura                                                                          |
| `npm run test:e2e`      | Pruebas E2E y visuales (Playwright + Electron) sobre `out/` (antes, `npm run build`)                              |
| `npm run check:compat`  | Versiones de herramientas, soporte de Electron, `npm outdated`, `npm audit`, licencias de lo que se distribuye    |
| `npm run check:update`  | Windows: instala, actualiza y desinstala una copia de prueba y revisa que los datos se conserven                  |
| `npm run check:linux`   | Con Docker, en cualquier sistema: las pruebas en Ubuntu, y los paquetes en un Ubuntu y un Fedora limpios          |
| `npm run security:scan` | Señales de alerta en la rama de otra persona, antes de ejecutar algo de ella                                      |
| `npm run notices`       | Regenera `THIRD_PARTY_NOTICES.md` (`verify` falla si está desactualizado)                                         |
| `npm run dist:win`      | Instaladores de Windows (NSIS x64 + arm64) y `.exe` portable                                                      |
| `npm run dist:mac`      | `dmg` + `zip` de macOS, universal (en macOS)                                                                      |
| `npm run dist:linux`    | `.deb` y `.rpm` de Linux (en Linux o WSL2)                                                                        |

Arquitectura:

- `src/core` — lógica pura e independiente de la plataforma (esquema, migraciones, resolver, renderizadores,
  ATS, comparación con ofertas), con pruebas unitarias completas.
- `src/main` — proceso principal de Electron: ventanas, seguridad, persistencia, copias de seguridad,
  exportación, impresión.
- `src/preload` — puente mínimo y tipado (`window.cvApi`); cada llamada se valida con Zod en el proceso
  principal.
- `src/renderer` — interfaz en React, traducida a es / pt / en.

Línea base de seguridad: [ADR 0005](docs/adr/0005-electron-security-baseline.md). Trabajar en el repositorio con
Claude Code: `CLAUDE.md`, las skills de `.claude/skills/` y las protecciones de `.claude/settings.json`
([ADR 0011](docs/adr/0011-claude-code-skills-and-guards.md)).

## Empaquetado

| Script               | Genera                                                 | Compílalo desde                                                                                               |
| -------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `npm run dist:win`   | Instaladores NSIS (x64, arm64) + `.exe` portable (x64) | Windows 10/11                                                                                                 |
| `npm run dist:mac`   | `dmg` + `zip`, universal                               | Solo macOS                                                                                                    |
| `npm run dist:linux` | `.deb`, `.rpm`                                         | Linux o WSL2 (`.rpm` necesita `rpmbuild`); con Docker, cualquier sistema: `npm run check:linux -- --packages` |

El resultado queda en `release/<version>/` (ignorado por git). Detalles, firma, notarización y cómo se probó la
app instalada: [docs/PACKAGING.md](docs/PACKAGING.md).

## Verificar en macOS y Linux (manual, sin CI)

El código no depende de nada exclusivo de Windows (rutas, nombres de archivo y atajos se manejan según el
sistema), pero solo Windows se verifica de principio a fin en cada cambio. Para Linux, `npm run check:linux` ejecuta
las pruebas unitarias y de la interfaz y prueba los paquetes dentro de Docker, desde cualquier sistema. En una Mac,
una máquina con Linux o WSL2:

1. Instala Node.js ≥ 22.12 y git. En Linux/WSL2, también las bibliotecas que Electron necesita y una pantalla
   virtual; por ejemplo, en Ubuntu: `sudo apt install libnss3 libatk-bridge2.0-0 libgtk-3-0 libgbm1 libasound2t64 xvfb`
   (más `binutils` para el `.deb` y `rpm` para el `.rpm`).
2. Clona el repositorio y ejecuta `npm ci`.
3. Ejecuta `npm run verify` (en una sesión de Linux/WSL2 sin pantalla: `xvfb-run -a npm run verify`). Ubuntu 24.04 y
   posteriores restringen la caja de seguridad (_sandbox_) de Chromium: si la app no abre ahí, haz lo que su mensaje
   indica con `chrome-sandbox`. Las capturas de referencia visuales son de Windows y se omiten en otros sistemas;
   `CV_BUILDER_VISUAL=1` crea y compara el conjunto propio de ese sistema en `tests/visual/<platform>/`.
4. Genera los instaladores (`npm run dist:mac` / `npm run dist:linux`) y ejecuta las pruebas E2E sobre la app
   empaquetada (ver docs/PACKAGING.md).

## Licencia

[MIT](LICENSE) © 2026 CV Builder contributors. La app incluye software y fuentes de terceros con sus propias
licencias permisivas (MIT, Apache-2.0, SIL OFL…), listadas con sus textos en
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) y en Ajustes → Acerca de.
