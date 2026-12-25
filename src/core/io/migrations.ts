import { createBlankMeta, createEmptyBeatCell, createId } from '../model/factory';
import type { TaalValidatorLookup } from '../model/validate';
import {
  isForbiddenKey,
  MAX_AVARTANS_PER_SECTION,
  MAX_BEATS_PER_AVARTAN,
  MAX_SECTIONS,
} from '../model/validate';
import type {
  AvartanNode,
  BeatCell,
  ScriptMode,
  SectionNode,
  SwarlipiDocument,
} from '../model/types';
import { sanitizePlainText, v1HtmlToAst } from './v1HtmlToAst';

export interface MigrationContext {
  taals: TaalValidatorLookup;
}

export interface MigrationStepResult {
  data: unknown;
  warnings: string[];
}

export interface SchemaMigration {
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly description?: string;
  migrate(data: unknown, ctx: MigrationContext): MigrationStepResult;
}

const VALID_SCRIPTS = new Set<ScriptMode>(['deva', 'roman', 'roman-compact']);
const FALLBACK_TAAL_ID = 'teentaal';
const FALLBACK_TAAL_BEATS = 16;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Migrate a legacy v1 `.swarlipi` object (raw HTML strings inside `swaras[]`)
 * into a canonical v2 `SwarlipiDocument` via inert DOMParser allowlist parsing.
 */
export function migrateV1ToV2(raw: unknown, ctx: MigrationContext): MigrationStepResult {
  if (!isPlainObject(raw)) {
    throw new Error('Legacy v1 document must be a JSON object.');
  }

  const warnings: string[] = [];

  // Default missing `script` in legacy v1 files to `'deva'` (fixes Bug A5).
  let script: ScriptMode = 'deva';
  if (raw['script'] === undefined || raw['script'] === null || raw['script'] === '') {
    warnings.push("Legacy file did not specify a script; defaulted to Devanagari ('deva').");
  } else if (typeof raw['script'] === 'string' && VALID_SCRIPTS.has(raw['script'] as ScriptMode)) {
    script = raw['script'] as ScriptMode;
  } else {
    warnings.push(`Unrecognized legacy script "${String(raw['script'])}"; defaulted to 'deva'.`);
  }

  // Prototype-safe taal lookup (fixes Bug A3).
  let taalId = FALLBACK_TAAL_ID;
  const rawTaal = raw['taal'];
  if (typeof rawTaal === 'string' && rawTaal.trim()) {
    const candidate = rawTaal.trim();
    if (
      !isForbiddenKey(candidate) &&
      !Object.hasOwn(Object.prototype, candidate) &&
      ctx.taals.has(candidate)
    ) {
      taalId = candidate;
    } else {
      warnings.push(
        `Unknown or invalid legacy taal "${candidate}"; fell back to "${FALLBACK_TAAL_ID}".`,
      );
    }
  } else if (rawTaal !== undefined) {
    warnings.push(`Invalid legacy taal field; fell back to "${FALLBACK_TAAL_ID}".`);
  }
  const taalBeats = ctx.taals.get(taalId)?.beats ?? FALLBACK_TAAL_BEATS;

  const rawSections = raw['sections'];
  if (!Array.isArray(rawSections) || rawSections.length === 0) {
    throw new Error('Legacy v1 document must contain a non-empty sections array.');
  }
  if (rawSections.length > MAX_SECTIONS) {
    throw new Error(`Legacy v1 document exceeds maximum section count (${MAX_SECTIONS}).`);
  }

  const sections: SectionNode[] = [];
  for (let s = 0; s < rawSections.length; s += 1) {
    const rawSec = rawSections[s];
    if (!isPlainObject(rawSec)) {
      throw new Error(`Legacy section at index ${s} must be an object.`);
    }
    const rawTitle = rawSec['title'];
    if (rawTitle !== undefined && typeof rawTitle !== 'string') {
      throw new Error(`Legacy section[${s}].title must be a string.`);
    }
    const rawAvs = rawSec['avartans'];
    if (!Array.isArray(rawAvs) || rawAvs.length === 0) {
      throw new Error(`Legacy section[${s}].avartans must be a non-empty array.`);
    }
    if (rawAvs.length > MAX_AVARTANS_PER_SECTION) {
      throw new Error(
        `Legacy section[${s}].avartans exceeds maximum row count (${MAX_AVARTANS_PER_SECTION}).`,
      );
    }

    const avartans: AvartanNode[] = [];
    for (let a = 0; a < rawAvs.length; a += 1) {
      const rawAv = rawAvs[a];
      if (!isPlainObject(rawAv)) {
        throw new Error(`Legacy section[${s}].avartans[${a}] must be an object.`);
      }
      const rawSwaras = rawAv['swaras'];
      const rawLyrics = rawAv['lyrics'];
      if (!Array.isArray(rawSwaras)) {
        throw new Error(`Legacy section[${s}].avartans[${a}].swaras must be an array.`);
      }
      if (!Array.isArray(rawLyrics)) {
        throw new Error(`Legacy section[${s}].avartans[${a}].lyrics must be an array.`);
      }

      const maxLen = Math.max(rawSwaras.length, rawLyrics.length);
      if (maxLen > MAX_BEATS_PER_AVARTAN) {
        throw new Error(
          `Legacy section[${s}].avartans[${a}].beats exceeds maximum beat count (${MAX_BEATS_PER_AVARTAN}).`,
        );
      }
      const beatCount = Math.max(maxLen, taalBeats);
      const beats: BeatCell[] = [];

      for (let b = 0; b < beatCount; b += 1) {
        const sw = b < rawSwaras.length ? rawSwaras[b] : '';
        const ly = b < rawLyrics.length ? rawLyrics[b] : '';
        if (sw !== undefined && sw !== null && typeof sw !== 'string') {
          throw new Error(
            `Legacy swara at section[${s}].avartans[${a}].swaras[${b}] must be a string.`,
          );
        }
        if (ly !== undefined && ly !== null && typeof ly !== 'string') {
          throw new Error(
            `Legacy lyric at section[${s}].avartans[${a}].lyrics[${b}] must be a string.`,
          );
        }
        if (typeof sw !== 'string' && typeof ly !== 'string') {
          beats.push(createEmptyBeatCell());
          continue;
        }
        beats.push({
          swaras: typeof sw === 'string' ? v1HtmlToAst(sw) : [],
          lyric: typeof ly === 'string' ? sanitizePlainText(ly) : '',
        });
      }

      if (maxLen < taalBeats) {
        warnings.push(
          `Legacy section[${s}].avartans[${a}] had ${maxLen} beats (expected ${taalBeats}); padded with empty beats.`,
        );
      } else if (maxLen > taalBeats) {
        warnings.push(
          `Legacy section[${s}].avartans[${a}] had ${maxLen} beats (more than ${taalBeats}); all beats were preserved.`,
        );
      }

      avartans.push({
        id: createId('av'),
        beats,
      });
    }

    sections.push({
      id: createId('sec'),
      title: sanitizePlainText(typeof rawTitle === 'string' ? rawTitle : ''),
      mode: 'metered',
      avartans,
    });
  }

  for (const field of ['title', 'raga', 'laya', 'composer'] as const) {
    if (raw[field] !== undefined && typeof raw[field] !== 'string') {
      throw new Error(`Legacy document field "${field}" must be a string.`);
    }
  }

  const doc: SwarlipiDocument = {
    schemaVersion: 2,
    id: createId('doc'),
    meta: createBlankMeta({
      title: sanitizePlainText(typeof raw['title'] === 'string' ? raw['title'] : ''),
      raga: sanitizePlainText(typeof raw['raga'] === 'string' ? raw['raga'] : ''),
      laya: sanitizePlainText(typeof raw['laya'] === 'string' ? raw['laya'] : ''),
      composer: sanitizePlainText(typeof raw['composer'] === 'string' ? raw['composer'] : ''),
    }),
    script,
    taal: { id: taalId },
    sections,
    preferences: {
      showThekaRow: false,
      showNotationLegend: true,
    },
  };

  return { data: doc, warnings };
}

export const V1_TO_V2_MIGRATION: SchemaMigration = {
  fromVersion: 1,
  toVersion: 2,
  description: 'Migrate legacy v1 HTML-string .swarlipi format to canonical v2 Swara AST.',
  migrate: migrateV1ToV2,
};

/** Prototype-safe registry of ordered schema migrations (v1 -> v2 -> v3 ...). */
export class MigrationRegistry {
  private readonly migrations = new Map<number, SchemaMigration>();

  register(migration: SchemaMigration): () => void {
    if (migration.toVersion <= migration.fromVersion) {
      throw new Error(
        `Invalid migration ${migration.fromVersion} -> ${migration.toVersion}: toVersion must exceed fromVersion.`,
      );
    }
    this.migrations.set(migration.fromVersion, migration);
    return () => {
      if (this.migrations.get(migration.fromVersion) === migration) {
        this.migrations.delete(migration.fromVersion);
      }
    };
  }

  has(fromVersion: number): boolean {
    return this.migrations.has(fromVersion);
  }

  list(): SchemaMigration[] {
    return Array.from(this.migrations.values()).sort((a, b) => a.fromVersion - b.fromVersion);
  }

  /** Run chained migrations from `fromVersion` until `targetVersion` is reached. */
  run(
    data: unknown,
    fromVersion: number,
    targetVersion: number,
    ctx: MigrationContext,
  ): MigrationStepResult {
    let current = data;
    let version = fromVersion;
    const warnings: string[] = [];

    while (version < targetVersion) {
      const step = this.migrations.get(version);
      if (!step) {
        throw new Error(
          `No schema migration registered from version ${version} toward ${targetVersion}.`,
        );
      }
      const result = step.migrate(current, ctx);
      current = result.data;
      warnings.push(...result.warnings);
      version = step.toVersion;
    }

    return { data: current, warnings };
  }
}

export function createDefaultMigrationRegistry(): MigrationRegistry {
  const registry = new MigrationRegistry();
  registry.register(V1_TO_V2_MIGRATION);
  return registry;
}
