import { describe, expect, it } from 'vitest';
import { renderFilename, safeFileName, sanitizeSegment } from '@core/export/filename';
import { fromJsonResume, jsonResumeSchema, toJsonResume, toPartialDate } from '@core/export/json-resume';
import { escapeMarkdown, renderMarkdown, renderPlainText } from '@core/export/text-formats';
import { parseDocument } from '@core/model/validate';
import { resolveCv } from '@core/resolver/resolve';
import { defaultVariant, DEFAULT_FILENAME_TEMPLATE } from '@core/variants/schema';
import { fixtureDocument } from './helpers';

const cv = (locale = 'en', ratingStyle?: 'text') =>
  resolveCv(fixtureDocument(), defaultVariant(locale), ratingStyle ? { themeRatingStyle: ratingStyle } : {});

describe('renderFilename', () => {
  const ctx = {
    name: 'Ana Lucía Ejemplo Núñez',
    variant: 'default',
    locale: 'es',
    theme: 'minimal-ats',
    ext: 'pdf',
  };

  it('fills the default template with ASCII-safe values', () => {
    expect(renderFilename(DEFAULT_FILENAME_TEMPLATE, ctx)).toBe('CV_Ana_Lucia_Ejemplo_Nunez_default_es.pdf');
  });

  it('supports Spanish and English placeholders, dates and keeps Unicode when asked', () => {
    const date = new Date('2026-12-18T10:00:00Z');
    expect(renderFilename('{name}-{lang}-{fecha}.{ext}', { ...ctx, date })).toBe(
      'Ana_Lucia_Ejemplo_Nunez-es-2026-12-18.pdf',
    );
    expect(renderFilename('CV {nombre}.{ext}', ctx, { ascii: false })).toBe('CV_Ana_Lucía_Ejemplo_Núñez.pdf');
  });

  it('removes characters invalid on Windows and never ends in a dot or space', () => {
    expect(renderFilename('CV: {nombre}? <{variante}>|*. ', { ...ctx, variant: 'a/b\\c' })).toBe(
      'CV_Ana_Lucia_Ejemplo_Nunez_abc.pdf',
    );
  });

  it('avoids reserved device names, unknown placeholders and empty names', () => {
    expect(renderFilename('CON.{ext}', ctx)).toBe('_CON.pdf');
    expect(renderFilename('{unknown}.{ext}', ctx)).toBe('CV.pdf');
    expect(renderFilename('', ctx)).toBe('CV.pdf');
  });

  it('always ends with the extension and respects the maximum length', () => {
    expect(renderFilename('CV_{nombre}', ctx)).toBe('CV_Ana_Lucia_Ejemplo_Nunez.pdf');
    const long = renderFilename('{nombre}'.repeat(20) + '.{ext}', ctx, { maxLength: 60 });
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith('.pdf')).toBe(true);
  });

  it('sanitizeSegment collapses whitespace', () => {
    expect(sanitizeSegment('  a   b\tc ')).toBe('a_b_c');
  });
});

describe('safeFileName (names proposed by the UI)', () => {
  it('drops any directory part, so the renderer cannot choose the folder', () => {
    expect(safeFileName('../../Windows/System32/evil.pdf', 'pdf')).toBe('evil.pdf');
    expect(safeFileName('C:\\Users\\x\\cv.pdf', 'pdf')).toBe('cv.pdf');
  });

  it('forces the extension of the format and keeps Unicode names', () => {
    expect(safeFileName('CV_Núñez.exe', 'pdf')).toBe('CV_Núñez.pdf');
    expect(safeFileName('', 'md')).toBe('CV.md');
    expect(safeFileName('nul.txt', 'txt')).toBe('_nul.txt');
  });
});

describe('Markdown', () => {
  it('renders headings, contact links, entries and bullets', () => {
    const md = renderMarkdown(cv('es'));
    expect(
      md.startsWith('# Ana Lucía Ejemplo Núñez\n\n**Senior QA Engineer · Automatización de pruebas (QA)**'),
    ).toBe(true);
    expect(md).toContain('[ana.ejemplo@example.com](mailto:ana.ejemplo@example.com)');
    expect(md).toContain('## Experiencia profesional');
    expect(md).toContain('### Northwind Logistics — Senior QA Engineer');
    expect(md).toContain('*Remoto, Perú · mar 2024 – actualidad*');
    expect(md).toContain('**Stack:** Cypress, Python, pytest, GitLab CI, GCP');
  });

  it('groups ratings by text level with the text style', () => {
    expect(renderMarkdown(cv('en', 'text'))).toContain('- **Expert:** Cypress, Python / pytest');
  });

  it('escapes Markdown syntax in user text', () => {
    expect(escapeMarkdown('C# *bold* [x](y) _u_')).toBe('C# \\*bold\\* \\[x\\](y) \\_u\\_');
    expect(escapeMarkdown('# not a heading')).toBe('\\# not a heading');
  });
});

describe('ATS plain text', () => {
  const text = renderPlainText(cv('en'));

  it('uses standard uppercase headings and one fact per line', () => {
    expect(text.split('\n').slice(0, 3)).toEqual([
      'Ana Lucía Ejemplo Núñez',
      'Senior QA Engineer · Test Automation (QA)',
      'Cusco, Peru | +1 555 0100 | ana.ejemplo@example.com | example.com/in/ana-ejemplo | example.org/ana-ejemplo',
    ]);
    expect(text).toContain(
      '\nPROFESSIONAL EXPERIENCE\nSenior QA Engineer\nNorthwind Logistics | Remote, Peru\nMar 2024 – Present\n- ',
    );
  });

  it('writes skill levels as words, never symbols', () => {
    expect(text).toContain('Expert: Cypress, Python / pytest');
    expect(text).not.toMatch(/[★☆●•]/);
  });
});

describe('JSON Resume', () => {
  it('exports the resolved CV in JSON Resume shape (no endDate = current)', () => {
    const json = toJsonResume(cv('en')) as {
      basics: { name: string; profiles: { network: string; username: string }[] };
      work: { name: string; startDate?: string; endDate?: string; highlights: string[] }[];
      education: { institution: string; startDate: string }[];
      certificates: { name: string; date?: string }[];
      meta: { language: string };
    };
    expect(json.basics.name).toBe('Ana Lucía Ejemplo Núñez');
    expect(json.basics.profiles[0]).toEqual({
      network: 'LinkedIn',
      url: 'https://www.example.com/in/ana-ejemplo',
      username: 'ana-ejemplo',
    });
    expect(json.work).toHaveLength(8);
    expect(json.work[0]).toMatchObject({ name: 'Northwind Logistics', startDate: '2024-03' });
    expect(json.work[0]?.endDate).toBeUndefined();
    expect(json.education[0]).toMatchObject({
      institution: 'Universidad Ficticia del Sur (UFS)',
      startDate: '2013',
    });
    expect(json.certificates.find((c) => c.name.startsWith('ISTQB'))?.date).toBe('2019');
    expect(json.meta.language).toBe('en');
    expect(jsonResumeSchema.safeParse(json).success).toBe(true);
  });

  it('imports a JSON Resume into a valid document without inventing ratings', () => {
    const input = jsonResumeSchema.parse({
      basics: {
        name: 'Rui Exemplo',
        label: 'QA Engineer',
        email: 'rui@example.org',
        location: { city: 'Porto', countryCode: 'PT' },
        profiles: [{ network: 'GitHub', url: 'https://example.org/rui' }],
        summary: 'Resumo.',
      },
      work: [{ name: 'Fictícia Lda', position: 'QA', startDate: '2021-02-15', highlights: ['Testes'] }],
      education: [
        {
          institution: 'Universidade Exemplo',
          area: 'Informática',
          studyType: 'Licenciatura',
          startDate: '2015',
          endDate: '2019',
        },
      ],
      skills: [
        { name: 'Cypress', level: 'Advanced' },
        { name: 'Gatling', level: 'Ninja' },
      ],
      languages: [{ language: 'Português', fluency: 'Nativo' }],
      volunteer: [{ organization: 'Associação X', position: 'Mentor' }],
      interests: [{ name: 'Xadrez' }],
      meta: { language: 'pt' },
    });
    const { document, skipped } = fromJsonResume(input);
    expect(parseDocument(document).ok).toBe(true);
    expect(document.locales).toEqual({ available: ['pt'], default: 'pt' });
    expect(document.profile.location).toEqual({ pt: 'Porto, PT' });
    const exp = document.sections.find((s) => s.id === 'experience')?.items[0];
    expect(exp?.values.period).toEqual({ start: '2021-02', end: null });
    const skills = document.sections.find((s) => s.id === 'skills')?.items;
    expect(skills?.map((s) => s.values.rating)).toEqual([4, undefined]);
    expect(document.sections.some((s) => s.id === 'volunteer')).toBe(true);
    expect(skipped).toEqual(['interests']);
  });

  it('normalizes dates', () => {
    expect(toPartialDate('2014-06-01')).toBe('2014-06');
    expect(toPartialDate('2014')).toBe('2014');
    expect(toPartialDate('June 2014')).toBeNull();
  });
});
