/**
 * The user manual's pictures (ADR 0027): for each one, how to reach the screen in the real app and what to
 * point at. `scripts/manual/capture.mjs` runs them with the fictitious fixture in every interface language and
 * writes `docs/manual/images/<lang>/<id>.webp`. Targets are `data-testid`s (`testid:…`) or CSS selectors, so a
 * changed screen shows up here as a target that is no longer found.
 *
 * Annotations: `frame` draws a coloured box with a number (the steps in the text use the same numbers);
 * `arrow` points at a control from the side given (`from`: left, right, above, below).
 */

/** Opens a section of the editor and the first item card in it. */
async function openFirstItem(page, sectionId) {
  await page.getByTestId(`tree-${sectionId}`).click();
  const card = page.locator(`[data-testid^="item-"]`).first();
  if ((await card.locator('details').getAttribute('open')) === null) await card.locator('summary').click();
}

/** A fictitious job offer in each language (the offer-matching picture). */
const OFFER = {
  en: 'QA Automation Engineer. We are looking for an engineer with Cypress, Playwright, API testing (REST), CI/CD and SQL. Accessibility testing and mentoring are a plus. English C1.',
  es: 'Ingeniera o ingeniero de automatización QA. Buscamos experiencia con Cypress, Playwright, pruebas de API (REST), CI/CD y SQL. Se valoran pruebas de accesibilidad y mentoría. Inglés C1.',
  pt: 'Engenheiro(a) de automação de QA. Procuramos experiência com Cypress, Playwright, testes de API (REST), CI/CD e SQL. Testes de acessibilidade e mentoria são um diferencial. Inglês C1.',
};

/** @type {{ id: string, chapter: string, project?: boolean, steps: (ctx: { page: import('@playwright/test').Page, lang: string }) => Promise<void>, annotate: { kind: 'frame' | 'arrow', target: string, from?: 'left' | 'right' | 'above' | 'below' }[] }[]} */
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

/** The manual's videos, played inside the manual window (ADR 0030): `npm run manual:videos` records them. */
export const VIDEOS = [
  {
    id: 'first-steps',
    chapter: '01-first-steps',
    project: false,
    script: async ({ page, point }) => {
      await point('testid:welcome-import-file');
      await page.getByTestId('nav-editor').waitFor();
      await point('testid:locale-es');
      await point('testid:tree-summary');
      await point('testid:nav-home');
    },
  },
  {
    id: 'compare-variants',
    chapter: '04-variants',
    script: async ({ point }) => {
      await point('testid:nav-variants');
      await point('testid:variant-duplicate');
      await point('testid:variant-tab-compare');
      await point('testid:compare-with');
    },
  },
  {
    id: 'export-pdf',
    chapter: '06-export',
    script: async ({ point }) => {
      await point('testid:nav-export');
      await point('testid:export-mode-single');
      await point('testid:export-format-pdf');
      await point('testid:export-tab-ats');
      await point('testid:export-run');
    },
  },
];
