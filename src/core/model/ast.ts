import { createEmptyAvartan, createEmptyBeatCell, createId } from './factory';
import { formatNoteForScript, inferPitchFromText } from './transliterate';
import type {
  AvartanNode,
  BeatCell,
  CrossBeatMeend,
  NoteNode,
  OctaveOffset,
  ScriptMode,
  SectionNode,
  SwaraAlteration,
  SwaraInline,
  SwarlipiDocument,
  TaalRef,
} from './types';

export const UNICODE_UDATTA = '\u0951'; // Devanagari stress sign udatta (tivra)
export const UNICODE_ANUDATTA = '\u0952'; // Devanagari stress sign anudatta (komal)
export const UNICODE_COMBINING_DOT_BELOW = '\u0323';

export { formatNoteForScript, inferPitchFromText };

/** Create a canonical `NoteNode`, automatically inferring `pitch` when possible. */
export function createNoteNode(
  raw: string,
  options: {
    id?: string;
    alteration?: SwaraAlteration;
    octave?: OctaveOffset;
    extraModifiers?: string[];
  } = {},
): NoteNode {
  const pitch = inferPitchFromText(raw);
  const node: NoteNode = {
    kind: 'note',
    raw,
    alteration: options.alteration ?? 'shuddha',
    octave: options.octave ?? 0,
  };
  if (options.id !== undefined) {
    node.id = options.id;
  }
  if (pitch !== undefined) {
    node.pitch = pitch;
  }
  if (options.extraModifiers && options.extraModifiers.length > 0) {
    node.extraModifiers = [...options.extraModifiers];
  }
  return node;
}

/**
 * Toggle a vikrit alteration on a `NoteNode`.
 * - If already set to `alteration`, resets to `'shuddha'`.
 * - Otherwise replaces the current alteration (strict mutual exclusivity: komal <-> tivra).
 */
export function toggleAlteration(
  node: NoteNode,
  alteration: Exclude<SwaraAlteration, 'shuddha'>,
): NoteNode {
  return {
    ...node,
    alteration: node.alteration === alteration ? 'shuddha' : alteration,
  };
}

/**
 * Toggle an octave register on a `NoteNode`.
 * - If already set to `octave`, resets to `0` (madhya).
 * - Otherwise replaces the current register (strict mutual exclusivity across octaves).
 */
export function toggleOctave(node: NoteNode, octave: Exclude<OctaveOffset, 0>): NoteNode {
  return {
    ...node,
    octave: node.octave === octave ? 0 : octave,
  };
}

function replaceNbsp(value: string): string {
  return value.replace(/\u00a0/g, ' ');
}

/** Collapse redundant consecutive spaces while preserving single word separators. */
function cleanInlineSpaces(value: string): string {
  return replaceNbsp(value).replace(/ {2,}/g, ' ');
}

/**
 * Normalize an AST slice:
 * - Converts `\u00a0` to regular spaces `' '` and collapses redundant runs of spaces.
 * - Merges adjacent `TextNode`s.
 * - Drops empty `TextNode`s.
 * - Strips empty container wrappers (`group`, `meend`, `ornament`).
 */
export function normalizeAst(nodes: readonly SwaraInline[]): SwaraInline[] {
  const result: SwaraInline[] = [];

  for (const node of nodes) {
    if (node.kind === 'text') {
      const cleaned = cleanInlineSpaces(node.value);
      if (cleaned.length === 0) {
        continue;
      }
      const prev = result[result.length - 1];
      if (prev && prev.kind === 'text') {
        const merged = cleanInlineSpaces(prev.value + cleaned);
        result[result.length - 1] = { kind: 'text', value: merged };
      } else {
        result.push({ kind: 'text', value: cleaned });
      }
      continue;
    }

    if (node.kind === 'group') {
      const children = normalizeAst(node.children);
      if (children.length === 0) {
        continue;
      }
      result.push({ ...node, children });
      continue;
    }

    if (node.kind === 'meend') {
      const children = normalizeAst(node.children);
      if (children.length === 0) {
        continue;
      }
      result.push({ ...node, children });
      continue;
    }

    if (node.kind === 'ornament') {
      const children = normalizeAst(node.children);
      if (children.length === 0) {
        continue;
      }
      result.push({ ...node, children });
      continue;
    }

    if (node.kind === 'kan') {
      const raw = replaceNbsp(node.note.raw).trim();
      if (!raw) {
        continue;
      }
      const pitch = node.note.pitch ?? inferPitchFromText(raw);
      const cleanNote: NoteNode = {
        ...node.note,
        raw,
      };
      if (pitch !== undefined) {
        cleanNote.pitch = pitch;
      }
      result.push({
        kind: 'kan',
        position: node.position,
        note: cleanNote,
      });
      continue;
    }

    if (node.kind === 'note') {
      const raw = replaceNbsp(node.raw);
      if (raw.trim().length === 0) {
        continue;
      }
      const pitch = node.pitch ?? inferPitchFromText(raw);
      const cleanNote: NoteNode = {
        ...node,
        raw,
      };
      if (pitch !== undefined) {
        cleanNote.pitch = pitch;
      }
      result.push(cleanNote);
      continue;
    }

    // RestNode
    const symbol = replaceNbsp(node.symbol);
    if (symbol.length === 0) {
      continue;
    }
    result.push({ kind: 'rest', symbol });
  }

  return result;
}

/** Extract plain text with no combining modifier marks from an AST node array. */
export function astToPlainText(nodes: readonly SwaraInline[], script?: ScriptMode): string {
  const parts: string[] = [];
  for (const node of nodes) {
    switch (node.kind) {
      case 'note':
        parts.push(script ? formatNoteForScript(node, script) : node.raw);
        break;
      case 'rest':
        parts.push(node.symbol);
        break;
      case 'kan':
        parts.push(script ? formatNoteForScript(node.note, script) : node.note.raw);
        break;
      case 'group':
      case 'meend':
      case 'ornament':
        parts.push(astToPlainText(node.children, script));
        break;
      case 'text':
        parts.push(node.value);
        break;
    }
  }
  return parts.join('');
}

function formatNoteAsUnicode(note: NoteNode, script?: ScriptMode): string {
  let out = script ? formatNoteForScript(note, script) : note.raw;
  if (note.alteration === 'komal') {
    out += UNICODE_ANUDATTA;
  } else if (note.alteration === 'tivra') {
    out += UNICODE_UDATTA;
  }
  if (note.octave === -1) {
    out += UNICODE_COMBINING_DOT_BELOW;
  } else if (note.octave === -2) {
    out += UNICODE_COMBINING_DOT_BELOW + UNICODE_COMBINING_DOT_BELOW;
  } else if (note.octave === 1) {
    out += "'";
  } else if (note.octave === 2) {
    out += "''";
  }
  return out;
}

/**
 * Convert an AST node array to Unicode plain text suitable for clipboard copy
 * or text export, using `U+0952` (Anudatta) for komal and `U+0951` (Udatta) for tivra.
 */
export function astToUnicodeText(nodes: readonly SwaraInline[], script?: ScriptMode): string {
  const parts: string[] = [];
  for (const node of nodes) {
    switch (node.kind) {
      case 'note':
        parts.push(formatNoteAsUnicode(node, script));
        break;
      case 'rest':
        parts.push(node.symbol);
        break;
      case 'kan':
        parts.push(formatNoteAsUnicode(node.note, script));
        break;
      case 'group':
        parts.push(astToUnicodeText(node.children, script));
        break;
      case 'meend':
        parts.push(astToUnicodeText(node.children, script));
        break;
      case 'ornament': {
        const inner = astToUnicodeText(node.children, script);
        if (node.ornamentId === 'khatka' || node.ornamentId === 'murki') {
          parts.push(`(${inner})`);
        } else if (node.ornamentId === 'andolan') {
          parts.push(`${inner}~`);
        } else if (node.ornamentId === 'gamak') {
          parts.push(`${inner}≈`);
        } else {
          parts.push(inner);
        }
        break;
      }
      case 'text':
        parts.push(node.value);
        break;
    }
  }
  return parts.join('');
}

/** True when a beat cell has no swara tokens and no non-whitespace lyric text. */
export function isBeatCellEmpty(cell: BeatCell | undefined): boolean {
  if (!cell) {
    return true;
  }
  if (cell.lyric.trim().length > 0) {
    return false;
  }
  return astToPlainText(cell.swaras).trim().length === 0;
}

export interface TruncationImpact {
  affectedSections: number;
  affectedAvartans: number;
  affectedBeats: number;
  hasContent: boolean;
}

const MAX_TAAL_BEATS = 128;

function validateBeatCount(newBeatCount: number): number {
  if (!Number.isFinite(newBeatCount) || newBeatCount < 1) {
    throw new RangeError(
      `Invalid beat count (${String(newBeatCount)}): expected a finite number between 1 and ${MAX_TAAL_BEATS}.`,
    );
  }
  return Math.min(MAX_TAAL_BEATS, Math.floor(newBeatCount));
}

/**
 * Inspect a document before changing taal length to report exactly how many
 * non-empty beats (and avartans/sections containing them) would be dropped by truncation.
 * Throws `RangeError` for non-finite or `< 1` beat counts and clamps to `128`.
 */
export function countTruncatedBeats(doc: SwarlipiDocument, newBeatCount: number): TruncationImpact {
  const safeBeats = validateBeatCount(newBeatCount);
  let affectedSections = 0;
  let affectedAvartans = 0;
  let affectedBeats = 0;

  for (const section of doc.sections) {
    if (section.mode !== 'metered') {
      continue;
    }
    let sectionAffected = false;
    for (const av of section.avartans) {
      if (av.beats.length <= safeBeats) {
        continue;
      }
      let avAffected = false;
      for (let b = safeBeats; b < av.beats.length; b += 1) {
        if (!isBeatCellEmpty(av.beats[b])) {
          affectedBeats += 1;
          avAffected = true;
          sectionAffected = true;
        }
      }
      if (avAffected) {
        affectedAvartans += 1;
      }
    }
    if (sectionAffected) {
      affectedSections += 1;
    }
  }

  return {
    affectedSections,
    affectedAvartans,
    affectedBeats,
    hasContent: affectedBeats > 0,
  };
}

function cloneBeatCell(cell: BeatCell): BeatCell {
  const cloned: BeatCell = {
    swaras: normalizeAst(structuredCloneSafe(cell.swaras)),
    lyric: cell.lyric,
  };
  if (cell.lyricSpans !== undefined) {
    cloned.lyricSpans = structuredCloneSafe(cell.lyricSpans);
  }
  if (cell.annotations !== undefined) {
    cloned.annotations = structuredCloneSafe(cell.annotations);
  }
  return cloned;
}

function structuredCloneSafe<T>(value: T): T {
  if (typeof globalThis.structuredClone === 'function') {
    return globalThis.structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function resizeMeendSpans(
  spans: readonly CrossBeatMeend[] | undefined,
  maxBeats: number,
): CrossBeatMeend[] | undefined {
  if (!spans || spans.length === 0) {
    return undefined;
  }
  const adjusted: CrossBeatMeend[] = [];
  for (const span of spans) {
    const startBeat = Math.max(0, span.startBeat);
    const endBeat = Math.min(maxBeats - 1, span.endBeat);
    if (startBeat < endBeat && endBeat < maxBeats) {
      adjusted.push({ ...span, startBeat, endBeat });
    }
  }
  return adjusted.length > 0 ? adjusted : undefined;
}

const AVARTAN_SPAN_KEYS = [
  'meendSpans',
  'groupSpans',
  'lyricMeendSpans',
  'lyricGroupSpans',
] as const;

type AvartanSpanKey = (typeof AVARTAN_SPAN_KEYS)[number];

function resizeSectionTruncate(section: SectionNode, newBeats: number): SectionNode {
  if (section.mode !== 'metered') {
    return structuredCloneSafe(section);
  }
  const avartans: AvartanNode[] = section.avartans.map((av) => {
    const beats: BeatCell[] = Array.from({ length: newBeats }, (_, idx) => {
      const existing = av.beats[idx];
      return existing ? cloneBeatCell(existing) : createEmptyBeatCell();
    });
    const nextAv: AvartanNode = { id: av.id, beats };
    for (const key of AVARTAN_SPAN_KEYS) {
      const resized = resizeMeendSpans(av[key], newBeats);
      if (resized) {
        nextAv[key] = resized;
      }
    }
    return nextAv;
  });
  return {
    ...structuredCloneSafe(section),
    avartans,
  };
}

function resizeSectionReflow(section: SectionNode, newBeats: number): SectionNode {
  if (section.mode !== 'metered') {
    return structuredCloneSafe(section);
  }

  // Flatten all beats while tracking global offsets for all cross-beat spans.
  const flatBeats: BeatCell[] = [];
  const flatSpans: Record<AvartanSpanKey, Array<{ id: string; start: number; end: number }>> = {
    meendSpans: [],
    groupSpans: [],
    lyricMeendSpans: [],
    lyricGroupSpans: [],
  };

  for (const av of section.avartans) {
    const baseOffset = flatBeats.length;
    for (const beat of av.beats) {
      flatBeats.push(cloneBeatCell(beat));
    }
    for (const key of AVARTAN_SPAN_KEYS) {
      const spans = av[key];
      if (spans) {
        for (const span of spans) {
          if (span.startBeat < span.endBeat) {
            flatSpans[key].push({
              id: span.id,
              start: baseOffset + span.startBeat,
              end: baseOffset + span.endBeat,
            });
          }
        }
      }
    }
  }

  // Trim only trailing completely empty beats so internal rests and phrasing stay intact.
  let lastNonEmpty = -1;
  for (let i = flatBeats.length - 1; i >= 0; i -= 1) {
    if (!isBeatCellEmpty(flatBeats[i])) {
      lastNonEmpty = i;
      break;
    }
  }

  if (lastNonEmpty === -1) {
    return {
      ...structuredCloneSafe(section),
      avartans: [createEmptyAvartan(newBeats, section.avartans[0]?.id)],
    };
  }

  const trimmed = flatBeats.slice(0, lastNonEmpty + 1);
  const avartanCount = Math.max(1, Math.ceil(trimmed.length / newBeats));
  const avartans: AvartanNode[] = [];

  for (let row = 0; row < avartanCount; row += 1) {
    const rowStart = row * newBeats;
    const rowEnd = rowStart + newBeats;
    const beats: BeatCell[] = Array.from({ length: newBeats }, (_, idx) => {
      const existing = trimmed[rowStart + idx];
      return existing ? existing : createEmptyBeatCell();
    });

    const existingAvId = section.avartans[row]?.id;
    const nextAv: AvartanNode = {
      id: existingAvId ?? createId('av'),
      beats,
    };
    for (const key of AVARTAN_SPAN_KEYS) {
      const rowSpans: CrossBeatMeend[] = [];
      for (const s of flatSpans[key]) {
        if (s.start < rowEnd && s.end >= rowStart) {
          const clippedStart = Math.max(s.start, rowStart) - rowStart;
          const clippedEnd = Math.min(s.end, rowEnd - 1) - rowStart;
          if (clippedStart < clippedEnd) {
            rowSpans.push({
              id: s.id,
              startBeat: clippedStart,
              endBeat: clippedEnd,
            });
          }
        }
      }
      if (rowSpans.length > 0) {
        nextAv[key] = rowSpans;
      }
    }
    avartans.push(nextAv);
  }

  return {
    ...structuredCloneSafe(section),
    avartans,
  };
}

/**
 * Resize all metered sections of a document to `newBeats` per avartan.
 * - `'truncate'`: strictly slices (or pads) each avartan to `newBeats` (undoable via store).
 * - `'reflow'`: repackages beats sequentially into `ceil(len / newBeats)` avartans so zero notes are lost.
 */
export function resizeDocumentTaal(
  doc: SwarlipiDocument,
  newTaalRef: TaalRef,
  newBeats: number,
  mode: 'truncate' | 'reflow',
): SwarlipiDocument {
  const safeBeats = Number.isFinite(newBeats)
    ? Math.min(MAX_TAAL_BEATS, Math.max(1, Math.floor(newBeats)))
    : 1;
  const sections = doc.sections.map((section) =>
    mode === 'reflow'
      ? resizeSectionReflow(section, safeBeats)
      : resizeSectionTruncate(section, safeBeats),
  );

  return {
    ...structuredCloneSafe(doc),
    taal: structuredCloneSafe(newTaalRef),
    sections,
    meta: {
      ...doc.meta,
      updatedAt: new Date().toISOString(),
    },
  };
}
