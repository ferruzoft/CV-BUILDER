import fixture from '../../../fixtures/cv-fixture.json';
import { migrateToCurrent } from '@core/migrations';
import type { CvDocument, Section } from '@core/model/schema';

/** The fictitious fixture migrated to the current schema (fresh copy on every call). */
export function fixtureDocument(): CvDocument {
  const result = migrateToCurrent(structuredClone(fixture));
  if (!result.ok) throw new Error(`Fixture failed to migrate: ${result.message}`);
  return result.document;
}

export function rawFixture(): Record<string, unknown> {
  return structuredClone(fixture);
}

export function section(doc: CvDocument, id: string): Section {
  const found = doc.sections.find((s) => s.id === id);
  if (!found) throw new Error(`No section ${id}`);
  return found;
}
