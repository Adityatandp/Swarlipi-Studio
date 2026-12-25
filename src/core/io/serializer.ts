import {
  MAX_DOCUMENT_BYTES,
  validateV2Document,
  type TaalValidatorLookup,
} from '../model/validate';
import type { SwarlipiDocument, ValidationResult } from '../model/types';
import { createDefaultMigrationRegistry, type MigrationRegistry } from './migrations';

export const CURRENT_SCHEMA_VERSION = 2;

const textEncoder = new TextEncoder();

export function serializeDocument(doc: SwarlipiDocument, pretty = true): string {
  return pretty ? JSON.stringify(doc, null, 2) : JSON.stringify(doc);
}

/**
 * Parse, size-check, migrate (v1 -> v2), and strictly validate a `.swarlipi` JSON string.
 * Returns a discriminated `{ ok: true, doc, warnings } | { ok: false, error }` result
 * so malformed or hostile files never overwrite live state or localStorage.
 */
export function parseDocumentJson(
  raw: string,
  taals: TaalValidatorLookup,
  migrations: MigrationRegistry = createDefaultMigrationRegistry(),
): ValidationResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Project file is empty.' };
  }

  // Fast upper-bound byte check before allocating/scanning via trim() or TextEncoder.
  if (raw.length > MAX_DOCUMENT_BYTES) {
    return {
      ok: false,
      error: `Project file exceeds maximum allowed size (${Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024))} MB).`,
    };
  }

  const byteSize = textEncoder.encode(raw).byteLength;
  if (byteSize > MAX_DOCUMENT_BYTES) {
    return {
      ok: false,
      error: `Project file exceeds maximum allowed size (${Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024))} MB).`,
    };
  }

  if (raw.trim().length === 0) {
    return { ok: false, error: 'Project file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return { ok: false, error: 'Project file is not valid JSON.' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: 'Project file root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  const versionRaw = obj['schemaVersion'];

  if (versionRaw === CURRENT_SCHEMA_VERSION) {
    return validateV2Document(obj, taals);
  }

  if (versionRaw === undefined || versionRaw === 1) {
    if (!Array.isArray(obj['sections'])) {
      return { ok: false, error: 'Project file is missing a valid sections array.' };
    }
    try {
      const migrated = migrations.run(obj, 1, CURRENT_SCHEMA_VERSION, { taals });
      const validated = validateV2Document(migrated.data, taals);
      if (!validated.ok) {
        return validated;
      }
      return {
        ok: true,
        doc: validated.doc,
        warnings: [...migrated.warnings, ...validated.warnings],
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to migrate legacy project file.',
      };
    }
  }

  return {
    ok: false,
    error: `Unsupported project file schemaVersion: ${String(versionRaw)}.`,
  };
}
