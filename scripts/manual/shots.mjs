/**
 * The user manual's pictures (ADR 0027): for each one, how to reach the screen in the real app and what to
 * point at. `scripts/manual/capture.mjs` runs them with the fictitious fixture in every interface language and
 * writes `docs/manual/images/<lang>/<id>.webp`. Targets are `data-testid`s (`testid:…`) or CSS selectors, so a
 * changed screen shows up here as a target that is no longer found.
 *
 * Annotations: `frame` draws a coloured box with a number (the steps in the text use the same numbers), on its left
 * corner or, with `from: 'right'`, on its right one;
 * `arrow` points at a control from the side given (`from`: left, right, above, below).
 */

/** Opens a section of the editor and the first item card in it. */
async function openFirstItem(page, sectionId) {
  await page.getByTestId(`tree-${sectionId}`).click();
  const card = page.locator(`[data-testid^="item-"]`).first();
  if ((await card.locator('details').getAttribute('open')) === null) await card.locator('summary').click();
}

/** The PDF the single-file export wrote into the capture's export folder (the fixture, in that language). */
async function exportedPdf(page, exportDir) {
  await page.getByTestId('export-result').waitFor();
  const { readdirSync } = await import('node:fs');
  const { join } = await import('node:path');
  const pdf = readdirSync(exportDir).find((f) => f.endsWith('.pdf'));
  if (!pdf) throw new Error('No PDF was exported.');
  return join(exportDir, pdf);
}

/** Export → Single file, with step 3 (the file properties) unfolded. */
async function openProperties(page) {
  await page.getByTestId('nav-export').click();
  await page.getByTestId('export-mode-single').click();
  await page.getByTestId('export-format-pdf').check();
  const toggle = page.getByTestId('meta-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

/** The fixture with mistakes people make by hand: a date the other way round and a rating written as a text. */
function withMistakes(text) {
  const damaged = text
    .replace(/"start": "(\d{4})-(\d{2})"/, '"start": "$2/$1"')
    .replace(/"rating": (\d(?:\.\d)?)/, '"rating": "$1"');
  if (!/"start": "\d{2}\//.test(damaged) || !/"rating": "\d/.test(damaged))
    throw new Error('The fixture no longer has the texts to damage.');
  return damaged;
}

/** The fixture with a part of the CV under a name that the format does not have, and one written in one entry. */
function withOwnNames(text) {
  const renamed = text
    .replace('"certifications":', '"certificaciones":')
    .replace(/("start": "\d{4}-\d{2}",)/, '$1\n      "salary": "1000",');
  if (!renamed.includes('"certificaciones"') || !renamed.includes('"salary"'))
    throw new Error('The fixture no longer has the texts to rename.');
  return renamed;
}

/** A title made of placeholders, the same in every language. */
const TITLE_WITH_PLACEHOLDERS = '{nombre} · {titular}';

/** A fictitious job offer in each language (the offer-matching picture). */
const OFFER = {
  en: 'QA Automation Engineer. We are looking for an engineer with Cypress, Playwright, API testing (REST), CI/CD and SQL. Accessibility testing and mentoring are a plus. English C1.',
  es: 'Ingeniera o ingeniero de automatización QA. Buscamos experiencia con Cypress, Playwright, pruebas de API (REST), CI/CD y SQL. Se valoran pruebas de accesibilidad y mentoría. Inglés C1.',
  pt: 'Engenheiro(a) de automação de QA. Procuramos experiência com Cypress, Playwright, testes de API (REST), CI/CD e SQL. Testes de acessibilidade e mentoria são um diferencial. Inglês C1.',
};

/** @type {{ id: string, chapter: string, project?: boolean, mistakes?: (fixture: string) => string, steps: (ctx: { page: import('@playwright/test').Page, lang: string }) => Promise<void>, annotate: { kind: 'frame' | 'arrow', target: string, from?: 'left' | 'right' | 'above' | 'below' }[] }[]} */
export const SHOTS = [
  {
    id: 'welcome',
    chapter: '01-first-steps',
    project: false,
    steps: () => Promise.resolve(),
    annotate: [
      { kind: 'frame', target: 'testid:welcome-import-file' },
      { kind: 'frame', target: 'testid:starter-kit' },
      { kind: 'arrow', target: 'testid:welcome-manual', from: 'right' },
    ],
  },
  {
    id: 'home',
    chapter: '01-first-steps',
    steps: async ({ page }) => {
      await page.getByTestId('nav-home').click();
    },
    annotate: [
      { kind: 'frame', target: 'testid:home-continue' },
      { kind: 'frame', target: 'testid:home-import' },
      { kind: 'arrow', target: 'testid:home-manual', from: 'right' },
    ],
  },
  {
    id: 'editor',
    chapter: '02-editor',
    steps: async ({ page }) => {
      await page.getByTestId('nav-editor').click();
    },
    annotate: [
      { kind: 'frame', target: '.locale-bar' },
      { kind: 'frame', target: '.section-tree' },
      { kind: 'frame', target: '.editor__form' },
      { kind: 'frame', target: '.editor__aside' },
    ],
  },
  {
    id: 'editor-item',
    chapter: '02-editor',
    steps: async ({ page }) => {
      await page.getByTestId('nav-editor').click();
      await openFirstItem(page, 'experience');
    },
    annotate: [
      { kind: 'frame', target: 'testid:tree-experience' },
      { kind: 'frame', target: '[data-testid^="item-"] >> nth=0' },
    ],
  },
  {
    id: 'readiness',
    chapter: '02-editor',
    steps: async ({ page }) => {
      await page.getByTestId('nav-editor').click();
      await page.getByTestId('readiness-open').click();
      await page.getByTestId('readiness-dialog').waitFor();
    },
    annotate: [
      { kind: 'frame', target: 'testid:readiness-next' },
      { kind: 'frame', target: 'testid:readiness-done' },
      { kind: 'arrow', target: 'testid:readiness-how', from: 'below' },
    ],
  },
  {
    id: 'preview',
    chapter: '03-preview',
    steps: async ({ page }) => {
      await page.getByTestId('nav-editor').click();
    },
    annotate: [
      { kind: 'frame', target: '.editor__aside .preview__zoom' },
      { kind: 'arrow', target: 'testid:preview-open-window', from: 'below' },
    ],
  },
  {
    id: 'variants',
    chapter: '04-variants',
    steps: async ({ page }) => {
      await page.getByTestId('nav-variants').click();
      await page.getByTestId('variant-tab-settings').click();
    },
    annotate: [
      { kind: 'frame', target: 'testid:variants-list' },
      { kind: 'frame', target: '.variants__body' },
      { kind: 'frame', target: '.variants__preview' },
    ],
  },
  {
    id: 'compare',
    chapter: '04-variants',
    steps: async ({ page }) => {
      await page.getByTestId('nav-variants').click();
      await page.getByTestId('variant-tab-settings').click();
      await page.getByTestId('variant-duplicate').click();
      await page.getByTestId('variant-tab-compare').click();
    },
    annotate: [
      { kind: 'frame', target: 'testid:compare-with' },
      { kind: 'frame', target: '.variant-compare__panes' },
    ],
  },
  {
    id: 'offer',
    chapter: '04-variants',
    steps: async ({ page, lang }) => {
      await page.getByTestId('nav-variants').click();
      await page.getByTestId('variant-tab-offer').click();
      await page.getByTestId('offer-text').fill(OFFER[lang] ?? OFFER.en);
      await page.getByTestId('offer-result').waitFor();
    },
    annotate: [
      { kind: 'arrow', target: 'testid:variant-tab-offer', from: 'below' },
      { kind: 'frame', target: 'testid:offer-text' },
      { kind: 'frame', target: 'testid:offer-result' },
    ],
  },
  {
    id: 'themes',
    chapter: '05-themes',
    steps: async ({ page }) => {
      await page.getByTestId('nav-themes').click();
    },
    annotate: [
      { kind: 'frame', target: '.themes__list' },
      { kind: 'frame', target: 'testid:theme-editor' },
      { kind: 'arrow', target: 'testid:theme-rating-style', from: 'right' },
    ],
  },
  {
    id: 'export',
    chapter: '06-export',
    steps: async ({ page }) => {
      await page.getByTestId('nav-export').click();
      await page.getByTestId('export-mode-single').click();
      await page.getByTestId('export-tab-preview').click();
    },
    annotate: [
      { kind: 'frame', target: 'testid:export-variant' },
      { kind: 'frame', target: 'fieldset:has([data-testid="export-format-pdf"])' },
      { kind: 'arrow', target: 'testid:export-run', from: 'right' },
    ],
  },
  {
    id: 'properties',
    chapter: '06-export',
    steps: async ({ page }) => {
      await openProperties(page);
      await page.getByTestId('meta-title').fill(TITLE_WITH_PLACEHOLDERS);
      await page.getByTestId('meta-title').scrollIntoViewIfNeeded();
    },
    annotate: [
      { kind: 'frame', target: '.meta-field:has([data-testid="meta-title"])' },
      { kind: 'frame', target: '.meta-field:has([data-testid="meta-subject"])' },
      { kind: 'arrow', target: 'testid:meta-reset-title', from: 'right' },
    ],
  },
  {
    id: 'inspect',
    chapter: '06-export',
    steps: async ({ page, exportDir }) => {
      await openProperties(page);
      await page.getByTestId('export-run').click();
      await page.getByTestId('confirm-ok').click();
      const pdf = await exportedPdf(page, exportDir);
      await page.getByTestId('action-notice-close').click(); // the export's own notice is not the subject
      await page.getByTestId('export-mode-inspect').click();
      await page.getByTestId('inspect-input').setInputFiles(pdf);
      await page.getByTestId('inspect-result').waitFor();
    },
    annotate: [
      { kind: 'frame', target: 'testid:inspect-choose' },
      { kind: 'frame', target: 'testid:inspect-result' },
    ],
  },
  {
    id: 'ats',
    chapter: '06-export',
    steps: async ({ page }) => {
      await page.getByTestId('nav-export').click();
      await page.getByTestId('export-mode-single').click();
      await page.getByTestId('export-tab-ats').click();
      await page.getByTestId('ats-panel').waitFor();
    },
    annotate: [
      { kind: 'frame', target: 'testid:export-tab-parser' },
      { kind: 'frame', target: 'testid:ats-panel' },
    ],
  },
  {
    id: 'batch',
    chapter: '06-export',
    steps: async ({ page }) => {
      await page.getByTestId('nav-export').click();
      await page.getByTestId('export-mode-batch').click();
    },
    annotate: [
      { kind: 'frame', target: 'testid:export-batch' },
      { kind: 'arrow', target: 'testid:batch-run', from: 'right' },
    ],
  },
  {
    id: 'settings',
    chapter: '07-data',
    steps: async ({ page }) => {
      await page.getByTestId('nav-settings').click();
    },
    annotate: [
      { kind: 'frame', target: 'testid:ui-language' },
      { kind: 'frame', target: 'testid:project-zip' },
      { kind: 'frame', target: 'testid:backups' },
    ],
  },
  {
    id: 'import-problems',
    chapter: '07-data',
    project: false,
    mistakes: withMistakes,
    steps: async ({ page }) => {
      await page.getByTestId('welcome-import-file').click();
      await page.getByTestId('import-problems').waitFor();
    },
    annotate: [
      { kind: 'frame', target: '[data-testid="import-problem"] .import-problems__place', from: 'right' },
      { kind: 'frame', target: '[data-testid="import-problem"] code', from: 'right' },
      { kind: 'frame', target: 'testid:import-problems-copy' },
    ],
  },
  {
    id: 'left-out',
    chapter: '07-data',
    project: false,
    mistakes: withOwnNames,
    steps: async ({ page }) => {
      await page.getByTestId('welcome-import-file').click();
      await page.getByTestId('left-out').waitFor();
    },
    annotate: [
      { kind: 'frame', target: 'testid:notice' },
      { kind: 'frame', target: 'testid:left-out' },
    ],
  },
  {
    id: 'metadata',
    chapter: '08-privacy',
    steps: async ({ page }) => {
      await page.getByTestId('nav-export').click();
      await page.getByTestId('export-mode-single').click();
      const toggle = page.getByTestId('meta-toggle');
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
      await page.getByTestId('meta-privacy-notice').scrollIntoViewIfNeeded();
    },
    annotate: [
      { kind: 'frame', target: 'label:has([data-testid="meta-omit-generator"])' },
      { kind: 'frame', target: 'testid:meta-privacy-notice' },
    ],
  },
];

/**
 * The manual's videos, played inside the manual window (ADR 0030, 0032): `npm run manual:videos` records them, with a
 * female voice reading `lines` in the video's language (ADR 0033) and the same lines as captions. `say(key)` speaks a
 * line and waits for it to end; `point()` then acts. Lines name buttons as the app does, in each language.
 */
export const VIDEOS = [
  {
    id: 'first-steps',
    chapter: '01-first-steps',
    project: false,
    lines: {
      welcome: {
        en: 'Welcome to CV Builder. Let’s open a CV.',
        es: 'Te damos la bienvenida a CV Builder. Abramos un CV.',
        pt: 'Boas-vindas ao CV Builder. Vamos abrir um currículo.',
      },
      import: {
        en: 'Import JSON file opens your CV, or the example from the starter kit.',
        es: 'Importar archivo JSON abre tu CV, o el ejemplo del kit de inicio.',
        pt: 'Importar arquivo JSON abre o seu currículo, ou o exemplo do kit inicial.',
      },
      language: {
        en: 'Content language: these tabs choose the language you are writing in.',
        es: 'Idioma del contenido: estas pestañas eligen el idioma en el que escribes.',
        pt: 'Idioma do conteúdo: estas abas escolhem o idioma em que você escreve.',
      },
      sections: {
        en: 'On the left are your sections. Click one to edit it.',
        es: 'A la izquierda están tus secciones. Haz clic en una para editarla.',
        pt: 'À esquerda ficam as suas seções. Clique em uma para editá-la.',
      },
      home: {
        en: 'Home brings you back to the start whenever you want.',
        es: 'Inicio te regresa al principio cuando quieras.',
        pt: 'Início leva você de volta ao começo quando quiser.',
      },
    },
    script: async ({ page, point, say }) => {
      await say('welcome');
      await say('import');
      await point('testid:welcome-import-file');
      await page.getByTestId('nav-editor').waitFor();
      await say('language');
      await point('testid:locale-es');
      await say('sections');
      await point('testid:tree-summary');
      await say('home');
      await point('testid:nav-home');
    },
  },
  {
    id: 'compare-variants',
    chapter: '04-variants',
    lines: {
      variants: {
        en: 'Variants are versions of your CV for each kind of application.',
        es: 'Las variantes son versiones de tu CV para cada tipo de postulación.',
        pt: 'As variantes são versões do seu currículo para cada tipo de candidatura.',
      },
      duplicate: {
        en: 'Duplicate makes a copy you can change without touching the original.',
        es: 'Duplicar hace una copia que puedes cambiar sin tocar la original.',
        pt: 'Duplicar faz uma cópia que você pode mudar sem mexer na original.',
      },
      compare: {
        en: 'Compare shows two variants side by side.',
        es: 'Comparar muestra dos variantes lado a lado.',
        pt: 'Comparar mostra duas variantes lado a lado.',
      },
      with: {
        en: 'Choose here the variant to compare with.',
        es: 'Aquí eliges con qué variante comparar.',
        pt: 'Aqui você escolhe com qual variante comparar.',
      },
    },
    script: async ({ point, say }) => {
      await say('variants');
      await point('testid:nav-variants');
      await say('duplicate');
      await point('testid:variant-duplicate');
      await say('compare');
      await point('testid:variant-tab-compare');
      await say('with');
      await point('testid:compare-with');
    },
  },
  {
    id: 'export-pdf',
    chapter: '06-export',
    lines: {
      export: {
        en: 'Export turns a variant into a file. Here we choose PDF.',
        es: 'Exportar convierte una variante en un archivo. Aquí elegimos PDF.',
        pt: 'Exportar transforma uma variante em um arquivo. Aqui escolhemos PDF.',
      },
      metadata: {
        en: 'In step three, File metadata, you decide what is written inside the file.',
        es: 'En el paso tres, Metadatos del archivo, decides qué se escribe dentro del archivo.',
        pt: 'No passo três, Metadados do arquivo, você decide o que é gravado dentro do arquivo.',
      },
      title: {
        en: 'Type a title. Placeholders, such as your name and headline, are filled in for you.',
        es: 'Escribe un título. Los marcadores, como tu nombre y tu titular, se completan solos.',
        pt: 'Digite um título. Os marcadores, como o seu nome e o seu título profissional, são preenchidos sozinhos.',
      },
      result: {
        en: 'In the file: shows exactly what will be written.',
        es: 'En el archivo: muestra exactamente lo que se escribirá.',
        pt: 'No arquivo: mostra exatamente o que será gravado.',
      },
      ats: {
        en: 'Before you send it, the ATS review checks what recruiting systems read.',
        es: 'Antes de enviarlo, la revisión ATS comprueba lo que leen los sistemas de reclutamiento.',
        pt: 'Antes de enviar, a revisão ATS confere o que os sistemas de recrutamento leem.',
      },
      run: {
        en: 'Export PDF saves the file, then reads it back to check it.',
        es: 'Exportar PDF guarda el archivo y después lo vuelve a leer para verificarlo.',
        pt: 'Exportar PDF salva o arquivo e depois o lê de novo para verificá-lo.',
      },
      confirm: {
        en: 'It asks first, saying which file it will write.',
        es: 'Primero pregunta, diciendo qué archivo va a escribir.',
        pt: 'Primeiro pergunta, dizendo qual arquivo vai gravar.',
      },
      done: {
        en: 'When it is done, a notice says so, with a button to show the file in its folder.',
        es: 'Al terminar, un aviso lo dice, con un botón para mostrar el archivo en su carpeta.',
        pt: 'Ao terminar, um aviso diz isso, com um botão para mostrar o arquivo na pasta.',
      },
    },
    script: async ({ page, point, say }) => {
      await say('export');
      await point('testid:nav-export');
      await point('testid:export-mode-single');
      await point('testid:export-format-pdf');
      await say('metadata');
      // Step 3 opens by itself when something needs attention: click it only when it is closed.
      const open = (await page.getByTestId('meta-toggle').getAttribute('aria-expanded')) === 'true';
      await point('testid:meta-toggle', { click: !open });
      await say('title');
      await point('testid:meta-title');
      await page.getByTestId('meta-title').pressSequentially(TITLE_WITH_PLACEHOLDERS, { delay: 60 });
      await page.waitForTimeout(600);
      await say('result');
      await point('testid:meta-final-title', { click: false });
      await say('ats');
      await point('testid:export-tab-ats');
      await say('run');
      await point('testid:export-run');
      await say('confirm');
      await point('testid:confirm-ok');
      await page.getByTestId('action-notice').waitFor();
      await say('done');
      await point('testid:action-notice', { click: false });
    },
  },
  {
    id: 'export-batch',
    chapter: '06-export',
    lines: {
      batch: {
        en: 'Batch writes many files at once.',
        es: 'Por lotes escribe muchos archivos a la vez.',
        pt: 'Em lote grava muitos arquivos de uma vez.',
      },
      choose: {
        en: 'Tick the variants, languages and formats you need.',
        es: 'Marca las variantes, los idiomas y los formatos que necesitas.',
        pt: 'Marque as variantes, os idiomas e os formatos de que você precisa.',
      },
      before: {
        en: 'Before exporting shows what still needs attention.',
        es: 'Antes de exportar muestra lo que todavía necesita atención.',
        pt: 'Antes de exportar mostra o que ainda precisa de atenção.',
      },
      run: {
        en: 'Export files writes them into one folder, and checks every one.',
        es: 'Exportar archivos los escribe en una carpeta y verifica cada uno.',
        pt: 'Exportar arquivos grava todos em uma pasta e verifica cada um.',
      },
      confirm: {
        en: 'It asks first, saying how many files it will write.',
        es: 'Primero pregunta, diciendo cuántos archivos va a escribir.',
        pt: 'Primeiro pergunta, dizendo quantos arquivos vai gravar.',
      },
    },
    script: async ({ page, point, say }) => {
      await say('batch');
      await point('testid:nav-export');
      await point('testid:export-mode-batch');
      await say('choose');
      await point('testid:batch-locale-es');
      await point('testid:batch-format-html');
      await say('before');
      await point('testid:batch-preflight', { click: false });
      await say('run');
      await point('testid:batch-run');
      await say('confirm');
      await point('testid:confirm-ok');
      await page.getByTestId('batch-results').waitFor();
      await point('testid:batch-results', { click: false });
    },
  },
  {
    id: 'inspect-file',
    chapter: '06-export',
    lines: {
      export: {
        en: 'First, we export a PDF.',
        es: 'Primero, exportamos un PDF.',
        pt: 'Primeiro, exportamos um PDF.',
      },
      inspect: {
        en: 'Inspect a file opens any PDF or Word file, made here or anywhere else.',
        es: 'Inspeccionar un archivo abre cualquier PDF o Word, hecho aquí o en otro lado.',
        pt: 'Inspecionar um arquivo abre qualquer PDF ou Word, feito aqui ou em outro lugar.',
      },
      result: {
        en: 'You read the properties it carries, as other programs see them. The file is not changed.',
        es: 'Lees las propiedades que lleva, como las ven otros programas. El archivo no se modifica.',
        pt: 'Você lê as propriedades que ele carrega, como outros programas as veem. O arquivo não é alterado.',
      },
    },
    script: async ({ page, point, say, exportDir }) => {
      await say('export');
      await point('testid:nav-export');
      await point('testid:export-mode-single');
      await point('testid:export-format-pdf');
      await point('testid:export-run');
      await point('testid:confirm-ok');
      const pdf = await exportedPdf(page, exportDir);
      await say('inspect');
      await point('testid:export-mode-inspect');
      // Pointing, not clicking: a click would open the system's file dialog in the recording; the exported PDF is
      // given to the picker directly.
      await point('testid:inspect-choose', { click: false });
      await page.getByTestId('inspect-input').setInputFiles(pdf);
      await page.getByTestId('inspect-result').waitFor();
      await say('result');
      await point('testid:inspect-result', { click: false });
    },
  },
];
