/**
 * Standard sections, used by the seed migration, the empty project and "Add section".
 * Titles and labels are UI defaults (editable, translatable), not CV content.
 * Default titles follow reference design A; variants can override them (Phase 5).
 */
import type { LocalizedText } from '../i18n/locales';
import type { FieldDefinition, Section, SectionType } from './schema';

type FieldInit = Omit<FieldDefinition, 'visible' | 'required' | 'translatable'> &
  Partial<Pick<FieldDefinition, 'visible' | 'required' | 'translatable'>>;

export function field(init: FieldInit): FieldDefinition {
  return { visible: true, required: false, translatable: false, ...init };
}

const L = (en: string, es: string, pt: string): LocalizedText => ({ en, es, pt });

// ---------------------------------------------------------------- reusable fields

export const fields = {
  text: () =>
    field({
      id: 'text',
      label: L('Text', 'Texto', 'Texto'),
      type: 'longText',
      translatable: true,
      required: true,
      role: 'body',
    }),
  name: () =>
    field({
      id: 'name',
      label: L('Name', 'Nombre', 'Nome'),
      type: 'text',
      translatable: true,
      required: true,
      role: 'title',
    }),
  rating: () =>
    field({ id: 'rating', label: L('Level', 'Nivel', 'Nível'), type: 'rating', max: 5, role: 'rating' }),
  level: () =>
    field({
      id: 'level',
      label: L('Level (text)', 'Nivel (texto)', 'Nível (texto)'),
      type: 'text',
      translatable: true,
      role: 'level',
    }),
  company: () =>
    field({
      id: 'company',
      label: L('Company', 'Empresa', 'Empresa'),
      type: 'text',
      translatable: true,
      required: true,
      role: 'organization',
    }),
  position: () =>
    field({
      id: 'role',
      label: L('Role', 'Cargo', 'Cargo'),
      type: 'text',
      translatable: true,
      required: true,
      role: 'title',
    }),
  location: () =>
    field({
      id: 'location',
      label: L('Location', 'Ubicación', 'Localização'),
      type: 'text',
      translatable: true,
      role: 'location',
    }),
  period: () =>
    field({ id: 'period', label: L('Period', 'Periodo', 'Período'), type: 'dateRange', role: 'period' }),
  date: () => field({ id: 'date', label: L('Date', 'Fecha', 'Data'), type: 'date', role: 'date' }),
  bullets: () =>
    field({
      id: 'bullets',
      label: L('Highlights', 'Logros y tareas', 'Destaques'),
      type: 'list',
      translatable: true,
      role: 'bullets',
    }),
  stack: () => field({ id: 'stack', label: L('Stack', 'Stack', 'Stack'), type: 'tags', role: 'tags' }),
  institution: () =>
    field({
      id: 'institution',
      label: L('Institution', 'Institución', 'Instituição'),
      type: 'text',
      translatable: true,
      required: true,
      role: 'organization',
    }),
  degree: () =>
    field({
      id: 'degree',
      label: L('Degree', 'Título', 'Título'),
      type: 'text',
      translatable: true,
      role: 'title',
    }),
  certTitle: () =>
    field({
      id: 'title',
      label: L('Title', 'Título', 'Título'),
      type: 'text',
      translatable: true,
      required: true,
      role: 'title',
    }),
  shortTitle: () =>
    field({
      id: 'short-title',
      label: L('Short title', 'Título corto', 'Título curto'),
      type: 'text',
      translatable: true,
      role: 'shortTitle',
    }),
  issuer: () =>
    field({ id: 'issuer', label: L('Issuer', 'Emisor', 'Emissor'), type: 'text', role: 'organization' }),
  status: () =>
    field({
      id: 'status',
      label: L('Status', 'Estado', 'Status'),
      type: 'select',
      role: 'status',
      defaultValue: 'completed',
      options: [
        { id: 'completed', label: L('Completed', 'Completado', 'Concluído') },
        { id: 'in-progress', label: L('In progress', 'En curso', 'Em andamento') },
      ],
    }),
  url: () => field({ id: 'url', label: L('URL', 'URL', 'URL'), type: 'url', required: true, role: 'url' }),
  label: () =>
    field({
      id: 'label',
      label: L('Label', 'Etiqueta', 'Rótulo'),
      type: 'text',
      translatable: true,
      required: true,
      role: 'label',
    }),
  key: () =>
    field({
      id: 'key',
      label: L('Key', 'Clave', 'Chave'),
      type: 'text',
      translatable: true,
      required: true,
      role: 'label',
    }),
  value: () =>
    field({
      id: 'value',
      label: L('Value', 'Valor', 'Valor'),
      type: 'text',
      translatable: true,
      role: 'detail',
    }),
  tag: () =>
    field({
      id: 'tag',
      label: L('Tag', 'Etiqueta', 'Etiqueta'),
      type: 'text',
      translatable: true,
      required: true,
      role: 'title',
    }),
};

// ---------------------------------------------------------------- default fields per section TYPE

/** Minimum fields a section of each type starts with (user can add/rename/remove later). */
export function defaultFieldsForType(type: SectionType): FieldDefinition[] {
  switch (type) {
    case 'text':
    case 'list':
      return [fields.text()];
    case 'entries':
      return [fields.certTitle(), fields.location(), fields.period(), fields.bullets()];
    case 'ratedList':
      return [fields.name(), fields.rating()];
    case 'tags':
      return [fields.tag()];
    case 'keyValue':
      return [fields.key(), fields.value()];
    case 'links':
      return [fields.label(), fields.url()];
  }
}

// ---------------------------------------------------------------- standard sections

interface PresetInit {
  id: string;
  role: string;
  type: SectionType;
  title: LocalizedText;
  fields: FieldDefinition[];
  sortMode?: Section['sortMode'];
}

function preset(init: PresetInit): Section {
  return {
    id: init.id,
    title: init.title,
    type: init.type,
    role: init.role,
    visible: true,
    sortMode: init.sortMode ?? 'manual',
    fields: init.fields,
    items: [],
  };
}

export const sectionPresets = {
  summary: () =>
    preset({
      id: 'summary',
      role: 'summary',
      type: 'text',
      title: L('Professional Summary', 'Resumen profesional', 'Resumo profissional'),
      fields: [fields.text()],
    }),
  skills: () =>
    preset({
      id: 'skills',
      role: 'skills',
      type: 'ratedList',
      title: L('Technical Skills', 'Habilidades técnicas', 'Competências técnicas'),
      fields: [fields.name(), fields.rating()],
    }),
  languages: () =>
    preset({
      id: 'languages',
      role: 'languages',
      type: 'ratedList',
      title: L('Languages', 'Idiomas', 'Idiomas'),
      fields: [fields.name(), fields.level(), fields.rating()],
    }),
  experience: () =>
    preset({
      id: 'experience',
      role: 'experience',
      type: 'entries',
      sortMode: 'auto',
      title: L('Professional Experience', 'Experiencia profesional', 'Experiência profissional'),
      fields: [
        fields.company(),
        fields.position(),
        fields.location(),
        fields.period(),
        fields.bullets(),
        fields.stack(),
      ],
    }),
  earlierExperience: () =>
    preset({
      id: 'earlier-experience',
      role: 'earlierExperience',
      type: 'entries',
      sortMode: 'auto',
      title: L('Earlier Experience', 'Experiencia previa', 'Experiência anterior'),
      fields: [
        fields.company(),
        fields.position(),
        fields.location(),
        fields.period(),
        fields.bullets(),
        fields.stack(),
      ],
    }),
  education: () =>
    preset({
      id: 'education',
      role: 'education',
      type: 'entries',
      sortMode: 'auto',
      title: L('Education', 'Formación académica', 'Formação acadêmica'),
      fields: [fields.institution(), fields.degree(), fields.location(), fields.period()],
    }),
  certifications: () =>
    preset({
      id: 'certifications',
      role: 'certifications',
      type: 'entries',
      title: L('Certifications & Programs', 'Certificaciones y programas', 'Certificações e programas'),
      fields: [
        fields.certTitle(),
        fields.shortTitle(),
        fields.issuer(),
        fields.date(),
        fields.period(),
        fields.status(),
      ],
    }),
  achievements: () =>
    preset({
      id: 'achievements',
      role: 'achievements',
      type: 'list',
      title: L('Achievements & Activities', 'Logros y actividades', 'Conquistas e atividades'),
      fields: [fields.text()],
    }),
};

export type SectionPresetId = keyof typeof sectionPresets;

/** Order of the standard sections in a new or migrated document. */
export const STANDARD_SECTION_ORDER: readonly SectionPresetId[] = [
  'summary',
  'skills',
  'languages',
  'experience',
  'earlierExperience',
  'education',
  'certifications',
  'achievements',
];

/** Default (preset) title of each standard role. Themes may replace a title only while it is still this default. */
export function presetTitleForRole(role: string | undefined): LocalizedText | undefined {
  if (role === undefined) return undefined;
  const id = STANDARD_SECTION_ORDER.find((presetId) => sectionPresets[presetId]().role === role);
  return id === undefined ? undefined : sectionPresets[id]().title;
}
