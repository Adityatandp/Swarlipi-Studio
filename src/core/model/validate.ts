import { createEmptyBeatCell } from './factory';
import { inferPitchFromText, normalizeAst } from './ast';
import type {
  AvartanNode,
  BeatCell,
  CrossBeatMeend,
  DocumentMeta,
  DocumentPreferences,
  FreeformLine,
  LyricInlineSpan,
  NoteNode,
  OctaveOffset,
  ScriptMode,
  SectionNode,
  SwaraAlteration,
  SwaraInline,
  SwarlipiDocument,
  TaalDefinition,
  TaalRef,
  ValidationResult,
} from './types';

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MiB
const MAX_AST_DEPTH = 12;
export const MAX_SECTIONS = 200;
export const MAX_AVARTANS_PER_SECTION = 1000;
export const MAX_BEATS_PER_AVARTAN = 128;
export const MAX_FREEFORM_LINES = 1000;

const FORBIDDEN_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);
const VALID_SCRIPTS = new Set<ScriptMode>(['deva', 'roman', 'roman-compact']);
const VALID_ALTERATIONS = new Set<SwaraAlteration>(['shuddha', 'komal', 'tivra']);
const VALID_OCTAVES = new Set<number>([-2, -1, 0, 1, 2]);
const VALID_PITCHES = new Set<string>(['S', 'R', 'G', 'M', 'P', 'D', 'N']);

/** Minimal lookup interface matching `TaalRegistry` without circular imports. */
export interface TaalValidatorLookup {
  has(id: string): boolean;
  get(id: string): { beats: number } | undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_KEYS.has(key);
}

function copySafeRecord(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!isForbiddenKey(key)) {
      out[key] = value;
    }
  }
  return out;
}

function isOptionalString(obj: Record<string, unknown>, key: string): boolean {
  if (!Object.hasOwn(obj, key) || obj[key] === undefined) {
    return true;
  }
  return typeof obj[key] === 'string';
}

export function validateTaalDefinition(
  raw: unknown,
): { ok: true; taal: TaalDefinition } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Custom taal definition must be an object.' };
  }
  const { id, name, beats, vibhags, symbols } = raw;
  if (typeof id !== 'string' || !id.trim() || isForbiddenKey(id)) {
    return { ok: false, error: 'Custom taal id must be a valid non-empty string.' };
  }
  if (typeof name !== 'string' || !name.trim()) {
    return { ok: false, error: 'Custom taal name must be a non-empty string.' };
  }
  if (
    typeof beats !== 'number' ||
    !Number.isInteger(beats) ||
    beats < 1 ||
    beats > MAX_BEATS_PER_AVARTAN
  ) {
    return {
      ok: false,
      error: `Custom taal beats must be an integer between 1 and ${MAX_BEATS_PER_AVARTAN}.`,
    };
  }
  if (!Array.isArray(vibhags) || vibhags.length === 0) {
    return { ok: false, error: 'Custom taal vibhags must be a non-empty array of beat indices.' };
  }
  const cleanVibhags: number[] = [];
  for (const v of vibhags) {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= beats) {
      return { ok: false, error: 'Custom taal vibhag index is out of range.' };
    }
    cleanVibhags.push(v);
  }
  if (!isPlainObject(symbols)) {
    return { ok: false, error: 'Custom taal symbols must be an object.' };
  }
  const cleanSymbols: Record<number, string> = {};
  for (const [k, v] of Object.entries(symbols)) {
    if (isForbiddenKey(k)) {
      continue;
    }
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx >= beats || typeof v !== 'string') {
      return {
        ok: false,
        error: 'Custom taal symbol entries must map valid beat indices to strings.',
      };
    }
    cleanSymbols[idx] = v;
  }

  const def: TaalDefinition = {
    id: id.trim(),
    name: name.trim(),
    beats,
    vibhags: cleanVibhags,
    symbols: cleanSymbols,
    builtin: false,
  };

  if (typeof raw['nativeName'] === 'string') {
    def.nativeName = raw['nativeName'];
  }
  if (Array.isArray(raw['divisions']) && raw['divisions'].every((d) => typeof d === 'number')) {
    def.divisions = [...(raw['divisions'] as number[])];
  }
  if (Array.isArray(raw['theka']) && raw['theka'].every((t) => typeof t === 'string')) {
    def.theka = [...(raw['theka'] as string[])];
  }
  if (Array.isArray(raw['thekaRoman']) && raw['thekaRoman'].every((t) => typeof t === 'string')) {
    def.thekaRoman = [...(raw['thekaRoman'] as string[])];
  }
  if (typeof raw['use'] === 'string') {
    def.use = raw['use'];
  }
  if (typeof raw['drum'] === 'string') {
    def.drum = raw['drum'];
  }
  if (typeof raw['note'] === 'string') {
    def.note = raw['note'];
  }

  return { ok: true, taal: def };
}

function validateNoteNode(
  raw: Record<string, unknown>,
  path: string,
): { ok: true; node: NoteNode } | { ok: false; error: string } {
  if (typeof raw['raw'] !== 'string') {
    return { ok: false, error: `${path}.raw must be a string.` };
  }
  const alteration = raw['alteration'];
  if (typeof alteration !== 'string' || !VALID_ALTERATIONS.has(alteration as SwaraAlteration)) {
    return { ok: false, error: `${path}.alteration must be 'shuddha', 'komal', or 'tivra'.` };
  }
  const octave = raw['octave'];
  if (typeof octave !== 'number' || !VALID_OCTAVES.has(octave)) {
    return { ok: false, error: `${path}.octave must be one of -2, -1, 0, 1, 2.` };
  }
  if (raw['pitch'] !== undefined) {
    if (typeof raw['pitch'] !== 'string' || !VALID_PITCHES.has(raw['pitch'])) {
      return { ok: false, error: `${path}.pitch must be one of S, R, G, M, P, D, N.` };
    }
  }
  if (raw['id'] !== undefined && typeof raw['id'] !== 'string') {
    return { ok: false, error: `${path}.id must be a string.` };
  }
  if (
    raw['extraModifiers'] !== undefined &&
    (!Array.isArray(raw['extraModifiers']) ||
      !raw['extraModifiers'].every((m) => typeof m === 'string'))
  ) {
    return { ok: false, error: `${path}.extraModifiers must be an array of strings.` };
  }

  const node: NoteNode = {
    kind: 'note',
    raw: raw['raw'],
    alteration: alteration as SwaraAlteration,
    octave: octave as OctaveOffset,
  };
  if (typeof raw['id'] === 'string') {
    node.id = raw['id'];
  }
  const pitch =
    typeof raw['pitch'] === 'string'
      ? (raw['pitch'] as NoteNode['pitch'])
      : inferPitchFromText(node.raw);
  if (pitch !== undefined) {
    node.pitch = pitch;
  }
  if (Array.isArray(raw['extraModifiers']) && raw['extraModifiers'].length > 0) {
    node.extraModifiers = [...(raw['extraModifiers'] as string[])];
  }
  return { ok: true, node };
}

function validateInlineArray(
  raw: unknown,
  path: string,
  depth: number,
): { ok: true; nodes: SwaraInline[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: `${path} must be an array.` };
  }
  if (depth > MAX_AST_DEPTH) {
    return { ok: false, error: `${path} exceeds maximum AST nesting depth (${MAX_AST_DEPTH}).` };
  }

  const nodes: SwaraInline[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    const itemPath = `${path}[${i}]`;
    if (!isPlainObject(item)) {
      return { ok: false, error: `${itemPath} must be an object.` };
    }
    const kind = item['kind'];
    if (typeof kind !== 'string') {
      return { ok: false, error: `${itemPath}.kind must be a string.` };
    }

    switch (kind) {
      case 'note': {
        const res = validateNoteNode(item, itemPath);
        if (!res.ok) return res;
        nodes.push(res.node);
        break;
      }
      case 'rest': {
        if (typeof item['symbol'] !== 'string') {
          return { ok: false, error: `${itemPath}.symbol must be a string.` };
        }
        nodes.push({ kind: 'rest', symbol: item['symbol'] });
        break;
      }
      case 'text': {
        if (typeof item['value'] !== 'string') {
          return { ok: false, error: `${itemPath}.value must be a string.` };
        }
        nodes.push({ kind: 'text', value: item['value'] });
        break;
      }
      case 'kan': {
        if (!isPlainObject(item['note']) || item['note']['kind'] !== 'note') {
          return { ok: false, error: `${itemPath}.note must be a valid NoteNode.` };
        }
        const noteRes = validateNoteNode(item['note'], `${itemPath}.note`);
        if (!noteRes.ok) return noteRes;
        const position = item['position'] === 'post' ? 'post' : 'pre';
        if (
          item['position'] !== undefined &&
          item['position'] !== 'pre' &&
          item['position'] !== 'post'
        ) {
          return { ok: false, error: `${itemPath}.position must be 'pre' or 'post'.` };
        }
        nodes.push({ kind: 'kan', note: noteRes.node, position });
        break;
      }
      case 'group': {
        const style = item['style'];
        if (style !== 'ardhachandra' && style !== 'tuple') {
          return { ok: false, error: `${itemPath}.style must be 'ardhachandra' or 'tuple'.` };
        }
        if (
          item['division'] !== undefined &&
          (typeof item['division'] !== 'number' ||
            !Number.isInteger(item['division']) ||
            item['division'] < 1)
        ) {
          return { ok: false, error: `${itemPath}.division must be a positive integer.` };
        }
        const childRes = validateInlineArray(item['children'], `${itemPath}.children`, depth + 1);
        if (!childRes.ok) return childRes;
        const group: SwaraInline =
          typeof item['division'] === 'number'
            ? { kind: 'group', style, division: item['division'], children: childRes.nodes }
            : { kind: 'group', style, children: childRes.nodes };
        nodes.push(group);
        break;
      }
      case 'meend': {
        if (item['spanId'] !== undefined && typeof item['spanId'] !== 'string') {
          return { ok: false, error: `${itemPath}.spanId must be a string.` };
        }
        const childRes = validateInlineArray(item['children'], `${itemPath}.children`, depth + 1);
        if (!childRes.ok) return childRes;
        const meend: SwaraInline =
          typeof item['spanId'] === 'string'
            ? { kind: 'meend', spanId: item['spanId'], children: childRes.nodes }
            : { kind: 'meend', children: childRes.nodes };
        nodes.push(meend);
        break;
      }
      case 'ornament': {
        if (typeof item['ornamentId'] !== 'string' || !item['ornamentId'].trim()) {
          return { ok: false, error: `${itemPath}.ornamentId must be a non-empty string.` };
        }
        if (item['params'] !== undefined && !isPlainObject(item['params'])) {
          return { ok: false, error: `${itemPath}.params must be an object.` };
        }
        const childRes = validateInlineArray(item['children'], `${itemPath}.children`, depth + 1);
        if (!childRes.ok) return childRes;
        const ornament: SwaraInline = {
          kind: 'ornament',
          ornamentId: item['ornamentId'],
          children: childRes.nodes,
        };
        if (isPlainObject(item['params'])) {
          ornament.params = { ...item['params'] };
        }
        nodes.push(ornament);
        break;
      }
      default:
        return { ok: false, error: `${itemPath}.kind "${kind}" is not recognized.` };
    }
  }

  return { ok: true, nodes: normalizeAst(nodes) };
}

function validateLyricSpans(
  raw: unknown,
  lyricLength: number,
  path: string,
): { ok: true; spans: LyricInlineSpan[] | undefined } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, spans: undefined };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: `${path} must be an array.` };
  }
  const spans: LyricInlineSpan[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    const itemPath = `${path}[${i}]`;
    if (!isPlainObject(item)) {
      return { ok: false, error: `${itemPath} must be an object.` };
    }
    const kind = item['kind'];
    if (kind !== 'group' && kind !== 'meend') {
      return { ok: false, error: `${itemPath}.kind must be "group" or "meend".` };
    }
    const start = item['start'];
    const end = item['end'];
    if (
      typeof start !== 'number' ||
      typeof end !== 'number' ||
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end <= start ||
      end > lyricLength
    ) {
      return {
        ok: false,
        error: `${itemPath} has invalid offsets for lyric length ${lyricLength}.`,
      };
    }
    spans.push({ kind, start, end });
  }
  return { ok: true, spans: spans.length > 0 ? spans : undefined };
}

function validateBeatCell(
  raw: unknown,
  path: string,
): { ok: true; cell: BeatCell } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: `${path} must be an object.` };
  }
  const swarasRes = validateInlineArray(raw['swaras'], `${path}.swaras`, 0);
  if (!swarasRes.ok) {
    return swarasRes;
  }
  if (typeof raw['lyric'] !== 'string') {
    return { ok: false, error: `${path}.lyric must be a string.` };
  }
  const cell: BeatCell = {
    swaras: swarasRes.nodes,
    lyric: raw['lyric'],
  };
  const lyricSpansRes = validateLyricSpans(
    raw['lyricSpans'],
    cell.lyric.length,
    `${path}.lyricSpans`,
  );
  if (!lyricSpansRes.ok) {
    return lyricSpansRes;
  }
  if (lyricSpansRes.spans) {
    cell.lyricSpans = lyricSpansRes.spans;
  }
  if (isPlainObject(raw['annotations'])) {
    cell.annotations = copySafeRecord(raw['annotations']);
  } else if (raw['annotations'] !== undefined) {
    return { ok: false, error: `${path}.annotations must be an object.` };
  }
  return { ok: true, cell };
}

function validateMeendSpans(
  raw: unknown,
  beatCount: number,
  path: string,
): { ok: true; spans: CrossBeatMeend[] | undefined } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, spans: undefined };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: `${path} must be an array.` };
  }
  const spans: CrossBeatMeend[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const s = raw[i];
    if (!isPlainObject(s)) {
      return { ok: false, error: `${path}[${i}] must be an object.` };
    }
    const { id, startBeat, endBeat } = s;
    if (typeof id !== 'string' || !id.trim()) {
      return { ok: false, error: `${path}[${i}].id must be a non-empty string.` };
    }
    if (
      typeof startBeat !== 'number' ||
      !Number.isInteger(startBeat) ||
      typeof endBeat !== 'number' ||
      !Number.isInteger(endBeat) ||
      startBeat < 0 ||
      endBeat >= beatCount ||
      startBeat >= endBeat
    ) {
      return {
        ok: false,
        error: `${path}[${i}] must satisfy 0 <= startBeat < endBeat < ${beatCount}.`,
      };
    }
    spans.push({ id, startBeat, endBeat });
  }
  return { ok: true, spans: spans.length > 0 ? spans : undefined };
}

function validateMeta(
  raw: unknown,
): { ok: true; meta: DocumentMeta } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Document meta must be an object.' };
  }
  for (const key of ['title', 'raga', 'laya', 'composer'] as const) {
    if (typeof raw[key] !== 'string') {
      return { ok: false, error: `Document meta.${key} must be a string.` };
    }
  }
  const optionalStringKeys = [
    'compositionTitle',
    'thaat',
    'aaroh',
    'avaroh',
    'pakad',
    'vadi',
    'samvadi',
    'samay',
    'form',
    'keySa',
    'notes',
    'createdAt',
    'updatedAt',
  ] as const;

  for (const key of optionalStringKeys) {
    if (!isOptionalString(raw, key)) {
      return { ok: false, error: `Document meta.${key} must be a string.` };
    }
  }

  if (
    raw['tempoBpm'] !== undefined &&
    (typeof raw['tempoBpm'] !== 'number' ||
      !Number.isFinite(raw['tempoBpm']) ||
      raw['tempoBpm'] <= 0)
  ) {
    return { ok: false, error: 'Document meta.tempoBpm must be a positive finite number.' };
  }

  const meta: DocumentMeta = {
    title: raw['title'] as string,
    raga: raw['raga'] as string,
    laya: raw['laya'] as string,
    composer: raw['composer'] as string,
  };
  for (const key of optionalStringKeys) {
    const val = raw[key];
    if (typeof val === 'string') {
      meta[key] = val;
    }
  }
  const optionalAstKeys = ['aarohAst', 'avarohAst', 'pakadAst', 'vadiAst', 'samvadiAst'] as const;
  for (const key of optionalAstKeys) {
    if (raw[key] !== undefined) {
      const res = validateInlineArray(raw[key], `Document meta.${key}`, 0);
      if (!res.ok) {
        return res;
      }
      meta[key] = res.nodes;
    }
  }
  if (typeof raw['tempoBpm'] === 'number') {
    meta.tempoBpm = raw['tempoBpm'];
  }
  return { ok: true, meta };
}

/**
 * Strictly validate an unknown parsed JSON object against the v2 `SwarlipiDocument` schema.
 * Uses `TaalRegistry.has` / `Map` semantics (never plain-object bracket indexing).
 */
export function validateV2Document(raw: unknown, taals: TaalValidatorLookup): ValidationResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Document root must be a JSON object.' };
  }
  if (raw['schemaVersion'] !== 2) {
    return { ok: false, error: 'Unsupported document schema version (expected 2).' };
  }
  if (typeof raw['id'] !== 'string' || !raw['id'].trim()) {
    return { ok: false, error: 'Document id must be a non-empty string.' };
  }

  const warnings: string[] = [];

  const scriptRaw = raw['script'];
  if (typeof scriptRaw !== 'string' || !VALID_SCRIPTS.has(scriptRaw as ScriptMode)) {
    return { ok: false, error: "Document script must be 'deva', 'roman', or 'roman-compact'." };
  }
  const script = scriptRaw as ScriptMode;

  const metaRes = validateMeta(raw['meta']);
  if (!metaRes.ok) {
    return metaRes;
  }

  const rawTaal = raw['taal'];
  if (!isPlainObject(rawTaal) || typeof rawTaal['id'] !== 'string' || !rawTaal['id'].trim()) {
    return { ok: false, error: 'Document taal.id must be a non-empty string.' };
  }
  const taalId = rawTaal['id'].trim();
  if (isForbiddenKey(taalId)) {
    return { ok: false, error: `Invalid taal id "${taalId}".` };
  }

  let customTaal: TaalDefinition | undefined;
  if (rawTaal['custom'] !== undefined) {
    const customRes = validateTaalDefinition(rawTaal['custom']);
    if (!customRes.ok) {
      return customRes;
    }
    customTaal = customRes.taal;
  }

  const knownTaal = taals.has(taalId) ? taals.get(taalId) : undefined;
  if (!knownTaal && !customTaal) {
    return {
      ok: false,
      error: `Unknown taal "${taalId}" and no valid custom taal definition was provided.`,
    };
  }
  const expectedBeats = customTaal?.beats ?? knownTaal?.beats ?? 16;

  const taalRef: TaalRef = customTaal ? { id: taalId, custom: customTaal } : { id: taalId };

  const rawSections = raw['sections'];
  if (!Array.isArray(rawSections) || rawSections.length === 0) {
    return { ok: false, error: 'Document must contain at least one section.' };
  }
  if (rawSections.length > MAX_SECTIONS) {
    return { ok: false, error: `Document exceeds maximum section count (${MAX_SECTIONS}).` };
  }

  const sections: SectionNode[] = [];
  for (let s = 0; s < rawSections.length; s += 1) {
    const rawSec = rawSections[s];
    const secPath = `sections[${s}]`;
    if (!isPlainObject(rawSec)) {
      return { ok: false, error: `${secPath} must be an object.` };
    }
    if (typeof rawSec['id'] !== 'string' || !rawSec['id'].trim()) {
      return { ok: false, error: `${secPath}.id must be a non-empty string.` };
    }
    if (typeof rawSec['title'] !== 'string') {
      return { ok: false, error: `${secPath}.title must be a string.` };
    }
    const mode = rawSec['mode'];
    if (mode !== 'metered' && mode !== 'freeform') {
      return { ok: false, error: `${secPath}.mode must be 'metered' or 'freeform'.` };
    }

    if (mode === 'metered') {
      const rawAvs = rawSec['avartans'];
      if (!Array.isArray(rawAvs) || rawAvs.length === 0) {
        return { ok: false, error: `${secPath}.avartans must be a non-empty array.` };
      }
      if (rawAvs.length > MAX_AVARTANS_PER_SECTION) {
        return {
          ok: false,
          error: `${secPath}.avartans exceeds maximum row count (${MAX_AVARTANS_PER_SECTION}).`,
        };
      }
      const avartans: AvartanNode[] = [];
      for (let a = 0; a < rawAvs.length; a += 1) {
        const rawAv = rawAvs[a];
        const avPath = `${secPath}.avartans[${a}]`;
        if (!isPlainObject(rawAv)) {
          return { ok: false, error: `${avPath} must be an object.` };
        }
        if (typeof rawAv['id'] !== 'string' || !rawAv['id'].trim()) {
          return { ok: false, error: `${avPath}.id must be a non-empty string.` };
        }
        const rawBeats = rawAv['beats'];
        if (!Array.isArray(rawBeats) || rawBeats.length === 0) {
          return { ok: false, error: `${avPath}.beats must be a non-empty array.` };
        }
        if (rawBeats.length > MAX_BEATS_PER_AVARTAN) {
          return {
            ok: false,
            error: `${avPath}.beats exceeds maximum beat count (${MAX_BEATS_PER_AVARTAN}).`,
          };
        }
        const beats: BeatCell[] = [];
        for (let b = 0; b < rawBeats.length; b += 1) {
          const cellRes = validateBeatCell(rawBeats[b], `${avPath}.beats[${b}]`);
          if (!cellRes.ok) {
            return cellRes;
          }
          beats.push(cellRes.cell);
        }
        if (beats.length < expectedBeats) {
          warnings.push(
            `${avPath} had ${beats.length} beats (expected ${expectedBeats}); padded with empty beats.`,
          );
          while (beats.length < expectedBeats) {
            beats.push(createEmptyBeatCell());
          }
        } else if (beats.length > expectedBeats) {
          warnings.push(
            `${avPath} had ${beats.length} beats (expected ${expectedBeats}); keeping extra beats.`,
          );
        }
        const avartan: AvartanNode = {
          id: rawAv['id'],
          beats,
        };
        const spanKeys = [
          'meendSpans',
          'groupSpans',
          'lyricMeendSpans',
          'lyricGroupSpans',
        ] as const;
        for (const key of spanKeys) {
          const spansRes = validateMeendSpans(rawAv[key], beats.length, `${avPath}.${key}`);
          if (!spansRes.ok) {
            return spansRes;
          }
          if (spansRes.spans) {
            avartan[key] = spansRes.spans;
          }
        }
        avartans.push(avartan);
      }

      const section: SectionNode = {
        id: rawSec['id'],
        title: rawSec['title'],
        mode: 'metered',
        avartans,
      };
      if (isPlainObject(rawSec['meta'])) {
        section.meta = copySafeRecord(rawSec['meta']);
      }
      sections.push(section);
    } else {
      const rawLines = rawSec['freeformLines'];
      if (!Array.isArray(rawLines) || rawLines.length === 0) {
        return {
          ok: false,
          error: `${secPath}.freeformLines must be a non-empty array for freeform sections.`,
        };
      }
      if (rawLines.length > MAX_FREEFORM_LINES) {
        return {
          ok: false,
          error: `${secPath}.freeformLines exceeds maximum line count (${MAX_FREEFORM_LINES}).`,
        };
      }
      const freeformLines: FreeformLine[] = [];
      for (let l = 0; l < rawLines.length; l += 1) {
        const rawLine = rawLines[l];
        const linePath = `${secPath}.freeformLines[${l}]`;
        if (!isPlainObject(rawLine)) {
          return { ok: false, error: `${linePath} must be an object.` };
        }
        if (typeof rawLine['id'] !== 'string' || !rawLine['id'].trim()) {
          return { ok: false, error: `${linePath}.id must be a non-empty string.` };
        }
        const swarasRes = validateInlineArray(rawLine['swaras'], `${linePath}.swaras`, 0);
        if (!swarasRes.ok) {
          return swarasRes;
        }
        if (typeof rawLine['lyric'] !== 'string') {
          return { ok: false, error: `${linePath}.lyric must be a string.` };
        }
        if (rawLine['label'] !== undefined && typeof rawLine['label'] !== 'string') {
          return { ok: false, error: `${linePath}.label must be a string.` };
        }
        const line: FreeformLine = {
          id: rawLine['id'],
          swaras: swarasRes.nodes,
          lyric: rawLine['lyric'],
        };
        if (typeof rawLine['label'] === 'string') {
          line.label = rawLine['label'];
        }
        freeformLines.push(line);
      }
      const section: SectionNode = {
        id: rawSec['id'],
        title: rawSec['title'],
        mode: 'freeform',
        avartans: [],
        freeformLines,
      };
      if (isPlainObject(rawSec['meta'])) {
        section.meta = copySafeRecord(rawSec['meta']);
      }
      sections.push(section);
    }
  }

  const doc: SwarlipiDocument = {
    schemaVersion: 2,
    id: raw['id'],
    meta: metaRes.meta,
    script,
    taal: taalRef,
    sections,
  };

  if (isPlainObject(raw['preferences'])) {
    const safePrefs = copySafeRecord(raw['preferences']);
    const boolKeys = [
      'showThekaRow',
      'compactSplit16',
      'showNotationLegend',
      'split16View',
      'showLegend',
    ] as const;
    for (const key of boolKeys) {
      if (key in safePrefs && typeof safePrefs[key] !== 'boolean') {
        delete safePrefs[key];
      }
    }
    doc.preferences = safePrefs as DocumentPreferences;
  }
  if (isPlainObject(raw['extensions'])) {
    doc.extensions = copySafeRecord(raw['extensions']);
  }

  return { ok: true, doc, warnings };
}
