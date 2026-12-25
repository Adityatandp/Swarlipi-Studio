import type {
  AvartanNode,
  BeatCell,
  DocumentMeta,
  FreeformLine,
  ScriptMode,
  SectionMode,
  SectionNode,
  SwarlipiDocument,
  TaalRef,
} from './types';

let fallbackCounter = 0;

/** Generate a collision-resistant identifier without relying on Node-only APIs. */
export function createId(prefix = 'id'): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  fallbackCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${fallbackCounter.toString(36)}`;
}

export function createEmptyBeatCell(): BeatCell {
  return { swaras: [], lyric: '' };
}

export function createEmptyAvartan(beatCount: number, id?: string): AvartanNode {
  const safeCount = Math.max(1, Math.floor(beatCount));
  const beats: BeatCell[] = Array.from({ length: safeCount }, () => createEmptyBeatCell());
  return {
    id: id ?? createId('av'),
    beats,
  };
}

export function createEmptyFreeformLine(label?: string, id?: string): FreeformLine {
  const line: FreeformLine = {
    id: id ?? createId('fl'),
    swaras: [],
    lyric: '',
  };
  if (label !== undefined) {
    line.label = label;
  }
  return line;
}

export interface CreateSectionOptions {
  id?: string;
  mode?: SectionMode;
  avartanCount?: number;
  freeformLineCount?: number;
}

export function createSection(
  title: string,
  beatCount: number,
  options: CreateSectionOptions = {},
): SectionNode {
  const mode: SectionMode = options.mode ?? 'metered';
  if (mode === 'freeform') {
    const lineCount = Math.max(1, options.freeformLineCount ?? 1);
    return {
      id: options.id ?? createId('sec'),
      title,
      mode: 'freeform',
      avartans: [],
      freeformLines: Array.from({ length: lineCount }, () => createEmptyFreeformLine()),
    };
  }
  const avartanCount = Math.max(1, options.avartanCount ?? 1);
  return {
    id: options.id ?? createId('sec'),
    title,
    mode: 'metered',
    avartans: Array.from({ length: avartanCount }, () => createEmptyAvartan(beatCount)),
  };
}

export function createBlankMeta(overrides: Partial<DocumentMeta> = {}): DocumentMeta {
  const now = new Date().toISOString();
  return {
    title: '',
    raga: '',
    laya: '',
    composer: '',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export interface CreateBlankDocumentOptions {
  id?: string;
  meta?: Partial<DocumentMeta>;
  script?: ScriptMode;
  taal?: TaalRef;
  beatCount?: number;
  sectionTitle?: string;
}

export function createBlankDocument(options: CreateBlankDocumentOptions = {}): SwarlipiDocument {
  const taal: TaalRef = options.taal ?? { id: 'teentaal' };
  const beatCount = options.beatCount ?? taal.custom?.beats ?? 16;
  const sectionTitle = options.sectionTitle ?? 'स्थायी (Sthayi)';

  return {
    schemaVersion: 2,
    id: options.id ?? createId('doc'),
    meta: createBlankMeta(options.meta),
    script: options.script ?? 'deva',
    taal,
    sections: [createSection(sectionTitle, beatCount, { mode: 'metered', avartanCount: 1 })],
    preferences: {
      showThekaRow: false,
      showNotationLegend: true,
    },
  };
}

/** Deep-clone a document cleanly while remaining safe in environments with or without structuredClone. */
export function cloneDocument<T>(value: T): T {
  if (typeof globalThis.structuredClone === 'function') {
    return globalThis.structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}
