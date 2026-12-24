/**
 * Two levels of validation:
 *  - STRUCTURE (`parseDocument`): the document must match the schema, and not be too large, to be loaded or saved.
 *  - CONTENT (`validateContent`): values checked against their field definitions (Zod built at
 *    runtime) plus "required" rules. Reported as issues in the editor; never blocks autosave,
 *    because a CV is often half-written.
 */
import type { z } from 'zod';
import { hasValue, itemValuesSchema } from './field-values';
import { itemValue } from './item-value';
import {
  cvDocumentSchema,
  documentSize,
  MAX_DOCUMENT_BYTES,
  TOO_LARGE_MESSAGE,
  type CvDocument,
} from './schema';

export type IssueSeverity = 'error' | 'warning';
export type IssueCode = 'invalidValue' | 'required' | 'structure' | 'tooLarge';

export interface IssueLocation {
  sectionId?: string;
  itemId?: string;
  fieldId?: string;
  locale?: string;
}

export interface ValidationIssue {
  severity: IssueSeverity;
  code: IssueCode;
  location: IssueLocation;
  /** English technical message (the UI shows a translated text based on `code`). */
  message: string;
  path: (string | number)[];
}

function toPath(path: readonly PropertyKey[]): (string | number)[] {
  return path.map((p) => (typeof p === 'number' ? p : String(p)));
}

export type ParseResult =
  | { ok: true; document: CvDocument }
  | {
      ok: false;
      issues: ValidationIssue[];
      /** The schema's own issues (their kind, not only their text), or the size of a document that is too large. */
      found: { schemaIssues: readonly z.core.$ZodIssue[] } | { size: number };
    };

export function parseDocument(input: unknown): ParseResult {
  const result = cvDocumentSchema.safeParse(input);
  if (result.success) {
    const size = documentSize(result.data);
    if (size <= MAX_DOCUMENT_BYTES) return { ok: true, document: result.data };
    const issue = { severity: 'error', code: 'tooLarge', location: {}, path: [] } as const;
    return { ok: false, issues: [{ ...issue, path: [], message: TOO_LARGE_MESSAGE }], found: { size } };
  }
  return {
    ok: false,
    found: { schemaIssues: result.error.issues },
    issues: result.error.issues.map((issue: z.core.$ZodIssue) => ({
      severity: 'error',
      code: 'structure',
      location: {},
      message: issue.message,
      path: toPath(issue.path),
    })),
  };
}

export function validateContent(doc: CvDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const defaultLocale = doc.locales.default;

  doc.sections.forEach((section, sIndex) => {
    const schema = itemValuesSchema(section.fields);
    section.items.forEach((item, iIndex) => {
      const base = ['sections', sIndex, 'items', iIndex, 'values'];
      // Without a prototype, or a field called `constructor` would never be empty (see `itemValue`).
      const parsed = schema.safeParse(Object.assign(Object.create(null), item.values));
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const fieldId = typeof issue.path[0] === 'string' ? issue.path[0] : undefined;
          issues.push({
            severity: 'error',
            code: 'invalidValue',
            location: { sectionId: section.id, itemId: item.id, ...(fieldId ? { fieldId } : {}) },
            message: issue.message,
            path: [...base, ...toPath(issue.path)],
          });
        }
      }
      for (const field of section.fields) {
        if (!field.required) continue;
        const value = itemValue(item, field.id);
        const locale = field.translatable ? defaultLocale : undefined;
        if (!hasValue(field, value, locale)) {
          issues.push({
            severity: 'warning',
            code: 'required',
            location: {
              sectionId: section.id,
              itemId: item.id,
              fieldId: field.id,
              ...(locale ? { locale } : {}),
            },
            message: `Required field "${field.id}" is empty${locale ? ` in ${locale}` : ''}`,
            path: [...base, field.id],
          });
        }
      }
    });
  });
  return issues;
}
