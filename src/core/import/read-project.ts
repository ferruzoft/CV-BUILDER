/**
 * From the text of a file to a project, or to what is wrong with it (ADR 0040). The same steps for a file being
 * imported, the one inside a project zip, a backup and the app's own file at start.
 */
import type { z } from 'zod';
import {
  fromJsonResume,
  JSON_RESUME_ASIDE,
  jsonResumeLeftOut,
  jsonResumeSchema,
  looksLikeJsonResume,
} from '../export/json-resume';
import { firstIssue, migrateToCurrent } from '../migrations';
import { seedLeftOut, seedV1Schema } from '../migrations/v1-seed';
import { CURRENT_SCHEMA_VERSION, type CvDocument } from '../model/schema';
import { parseDocument } from '../model/validate';
import { isRecord } from '../util/text';
import type { JsonPath } from './json-source';
import { leftOut, type LeftOutList } from './left-out';
import {
  newerVersionProblem,
  notObjectProblem,
  schemaProblems,
  sizeProblem,
  syntaxProblem,
  versionProblem,
  type ImportProblems,
} from './problems';

export type ReadFailure = {
  ok: false;
  reason: 'tooLarge' | 'corrupt' | 'invalid' | 'newerVersion';
  /** Technical, in English: for logs, and for a problem without a message of its own. */
  message: string;
} & ImportProblems;

export type ReadProject =
  | {
      ok: true;
      document: CvDocument;
      /** Source schemaVersion (0 for JSON Resume). */
      fromVersion: number;
      format: 'cvBuilder' | 'jsonResume';
      /** What the file had that is not in the document (ADR 0042). */
      leftOut: LeftOutList;
    }
  | ReadFailure;

/** `jsonResume: false` for the app's own file, which is never one. */
export function readProject(source: string, { jsonResume = true } = {}): ReadProject {
  const text = source.replace(/^\uFEFF/, '');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: 'corrupt', message, ...syntaxProblem(text) };
  }
  if (jsonResume && looksLikeJsonResume(json)) return readJsonResume(json, text);

  const migrated = migrateToCurrent(json);
  if (migrated.ok) {
    const { document, fromVersion } = migrated;
    const seed = json as z.input<typeof seedV1Schema>;
    const format = fromVersion === 1 ? { schema: seedV1Schema, rule: seedLeftOut(seed) } : undefined;
    return { ok: true, document, fromVersion, format: 'cvBuilder', leftOut: leftOut(json, text, format) };
  }
  const { error, message, found } = migrated;
  switch (error) {
    case 'notAnObject':
      return { ok: false, reason: 'invalid', message, ...notObjectProblem(text, json) };
    case 'unknownVersion':
      return { ok: false, reason: 'invalid', message, ...versionProblem(text) };
    case 'newerVersion': {
      const { schemaVersion: version } = json as { schemaVersion: number };
      const problems = newerVersionProblem(text, version, CURRENT_SCHEMA_VERSION);
      return { ok: false, reason: 'newerVersion', message, ...problems };
    }
    case 'tooLarge':
    case 'invalid':
      if (found === undefined)
        return { ok: false, reason: 'invalid', message, problems: [], problemCount: 0 };
      return explain(
        message,
        found,
        found.json,
        text,
        found.sameShape ? undefined : homeIn(json, found.json),
      );
  }
}

const JSON_RESUME = { schema: jsonResumeSchema, rule: jsonResumeLeftOut, aside: JSON_RESUME_ASIDE };

function readJsonResume(json: unknown, text: string): ReadProject {
  const parsed = jsonResumeSchema.safeParse(json);
  if (!parsed.success) {
    const { issues } = parsed.error;
    const problems = schemaProblems(issues, json, text);
    return { ok: false, reason: 'invalid', message: firstIssue(issues), ...problems };
  }
  const document = fromJsonResume(parsed.data);
  const checked = parseDocument(document);
  if (checked.ok) {
    return {
      ok: true,
      document,
      fromVersion: 0,
      format: 'jsonResume',
      leftOut: leftOut(json, text, JSON_RESUME),
    };
  }
  const message = checked.issues[0]?.message ?? 'Not a valid project.';
  return explain(message, checked.found, document, text, homeIn(json, document));
}

/** The keys that a seed and a JSON Resume use for each part of a project, when they are not called the same. */
const FILE_KEYS: Record<string, readonly string[]> = {
  profile: ['person', 'basics'],
  locales: ['locales', 'meta'],
  experience: ['experience', 'work'],
  earlierExperience: ['earlierExperience', 'work'],
  certifications: ['certifications', 'certificates'],
  achievements: ['achievements', 'awards'],
};

/** Where `file` has what is at a path of the project made from it: the key of that part, or nothing. */
function homeIn(file: unknown, project: unknown): (path: JsonPath) => JsonPath {
  return ([part, index]) => {
    const section = part === 'sections' ? (project as CvDocument).sections[Number(index)] : undefined;
    const name = section === undefined ? String(part) : (section.role ?? section.id);
    const keys = FILE_KEYS[name] ?? [name];
    const key = keys.find((k) => isRecord(file) && Object.hasOwn(file, k));
    return key === undefined ? [] : [key];
  };
}

function explain(
  message: string,
  found: Exclude<ReturnType<typeof parseDocument>, { ok: true }>['found'],
  json: unknown,
  text: string,
  home?: (path: JsonPath) => JsonPath,
): ReadFailure {
  if ('size' in found) return { ok: false, reason: 'tooLarge', message, ...sizeProblem(found.size, text) };
  return { ok: false, reason: 'invalid', message, ...schemaProblems(found.schemaIssues, json, text, home) };
}
