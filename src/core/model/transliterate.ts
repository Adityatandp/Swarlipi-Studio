import { astToUnicodeText } from './ast';
import type {
  AvartanNode,
  BeatCell,
  DocumentMeta,
  FreeformLine,
  MetaSwaraAstKey,
  NoteNode,
  ScriptMode,
  SectionNode,
  SwaraInline,
  SwaraPitch,
  SwarlipiDocument,
} from './types';

export const SWARAS_DEVA: readonly string[] = ['सा', 'रे', 'ग', 'म', 'प', 'ध', 'नि'];
export const SWARAS_ROMAN: readonly string[] = ['Sa', 'Re', 'Ga', 'Ma', 'Pa', 'Dha', 'Ni'];
export const SWARAS_ROMAN_COMPACT: readonly string[] = ['S', 'R', 'G', 'M', 'P', 'D', 'N'];

const PITCH_TO_DEVA = new Map<SwaraPitch, string>([
  ['S', 'सा'],
  ['R', 'रे'],
  ['G', 'ग'],
  ['M', 'म'],
  ['P', 'प'],
  ['D', 'ध'],
  ['N', 'नि'],
]);

const PITCH_TO_ROMAN = new Map<SwaraPitch, string>([
  ['S', 'Sa'],
  ['R', 'Re'],
  ['G', 'Ga'],
  ['M', 'Ma'],
  ['P', 'Pa'],
  ['D', 'Dha'],
  ['N', 'Ni'],
]);

const PITCH_TO_ROMAN_COMPACT = new Map<SwaraPitch, string>([
  ['S', 'S'],
  ['R', 'R'],
  ['G', 'G'],
  ['M', 'M'],
  ['P', 'P'],
  ['D', 'D'],
  ['N', 'N'],
]);

const TOKEN_TO_PITCH = new Map<string, SwaraPitch>([
  // Devanagari full (Kramik Pustak Malika standard)
  ['सा', 'S'],
  ['रे', 'R'],
  ['ग', 'G'],
  ['म', 'M'],
  ['प', 'P'],
  ['ध', 'D'],
  ['नि', 'N'],
  // Devanagari short consonants (used in dense taans)
  ['स', 'S'],
  ['र', 'R'],
  ['न', 'N'],
  // Roman full (case-insensitive lookup via lowercased key)
  ['sa', 'S'],
  ['re', 'R'],
  ['ri', 'R'],
  ['ga', 'G'],
  ['ma', 'M'],
  ['pa', 'P'],
  ['dha', 'D'],
  ['da', 'D'],
  ['ni', 'N'],
  // Roman compact (single letters)
  ['s', 'S'],
  ['r', 'R'],
  ['g', 'G'],
  ['m', 'M'],
  ['p', 'P'],
  ['d', 'D'],
  ['n', 'N'],
]);

/** Combining marks stripped during pitch inference so pre-marked Unicode text resolves cleanly. */
const COMBINING_MARKS_RE = /[\u0951\u0952\u0307\u0323\u093c]+/g;

/**
 * Infer canonical Hindustani pitch (`S`–`N`) from raw note text in Devanagari
 * (full or short), Roman full (`Sa`–`Ni`), or Roman compact (`S`–`N`).
 */
export function inferPitchFromText(raw: string): SwaraPitch | undefined {
  const cleaned = raw.trim().replace(COMBINING_MARKS_RE, '');
  if (!cleaned) {
    return undefined;
  }
  return TOKEN_TO_PITCH.get(cleaned) ?? TOKEN_TO_PITCH.get(cleaned.toLowerCase());
}

/** Return the list of keypad swara labels for a given script mode. */
export function getSwaraLabelsForScript(script: ScriptMode): readonly string[] {
  switch (script) {
    case 'deva':
      return SWARAS_DEVA;
    case 'roman':
      return SWARAS_ROMAN;
    case 'roman-compact':
      return SWARAS_ROMAN_COMPACT;
  }
}

/** Convert a canonical pitch to its display string in the requested script. */
export function formatPitchForScript(pitch: SwaraPitch, script: ScriptMode): string {
  switch (script) {
    case 'deva':
      return PITCH_TO_DEVA.get(pitch) ?? pitch;
    case 'roman':
      return PITCH_TO_ROMAN.get(pitch) ?? pitch;
    case 'roman-compact':
      return PITCH_TO_ROMAN_COMPACT.get(pitch) ?? pitch;
  }
}

/**
 * Format a `NoteNode` for display in `script` while preserving arbitrary
 * non-pitch text verbatim.
 */
export function formatNoteForScript(note: NoteNode, script: ScriptMode): string {
  const pitch = note.pitch ?? inferPitchFromText(note.raw);
  if (!pitch) {
    return note.raw;
  }
  return formatPitchForScript(pitch, script);
}

/**
 * Transliterate standalone swara tokens inside a plain text string without
 * corrupting arbitrary words (e.g. `"Sargam"` or `"Alankar"` stay untouched).
 */
function transliterateTextValue(value: string, script: ScriptMode): string {
  // Split while preserving whitespace and punctuation boundaries.
  const tokens = value.split(/([\s,;|()[\]{}\-–ऽ]+)/u);
  return tokens
    .map((token, idx) => {
      if (idx % 2 === 1 || !token) {
        return token;
      }
      // Avoid converting single lowercase English words like "m" or "r" unless exact swara match.
      // For uppercase/lowercase single ASCII letters, convert only exact S/R/G/M/P/D/N.
      if (token.length === 1 && /[a-z]/i.test(token)) {
        const pitch = TOKEN_TO_PITCH.get(token.toLowerCase());
        return pitch ? formatPitchForScript(pitch, script) : token;
      }
      const pitch = inferPitchFromText(token);
      return pitch ? formatPitchForScript(pitch, script) : token;
    })
    .join('');
}

/** Non-destructively transliterate an array of inline AST nodes to `script`. */
export function transliterateAst(nodes: readonly SwaraInline[], script: ScriptMode): SwaraInline[] {
  return nodes.map((node): SwaraInline => {
    switch (node.kind) {
      case 'note': {
        const pitch = node.pitch ?? inferPitchFromText(node.raw);
        if (!pitch) {
          return { ...node };
        }
        return {
          ...node,
          pitch,
          raw: formatPitchForScript(pitch, script),
        };
      }
      case 'kan': {
        const pitch = node.note.pitch ?? inferPitchFromText(node.note.raw);
        const updatedNote: NoteNode = pitch
          ? { ...node.note, pitch, raw: formatPitchForScript(pitch, script) }
          : { ...node.note };
        return { ...node, note: updatedNote };
      }
      case 'group':
        return { ...node, children: transliterateAst(node.children, script) };
      case 'meend':
        return { ...node, children: transliterateAst(node.children, script) };
      case 'ornament':
        return { ...node, children: transliterateAst(node.children, script) };
      case 'text':
        return { ...node, value: transliterateTextValue(node.value, script) };
      case 'rest':
        return { ...node };
    }
  });
}

function transliterateBeatCell(cell: BeatCell, script: ScriptMode): BeatCell {
  return {
    ...cell,
    swaras: transliterateAst(cell.swaras, script),
  };
}

function transliterateAvartan(av: AvartanNode, script: ScriptMode): AvartanNode {
  return {
    ...av,
    beats: av.beats.map((cell) => transliterateBeatCell(cell, script)),
  };
}

function transliterateFreeformLine(line: FreeformLine, script: ScriptMode): FreeformLine {
  return {
    ...line,
    swaras: transliterateAst(line.swaras, script),
  };
}

function transliterateSection(section: SectionNode, script: ScriptMode): SectionNode {
  const next: SectionNode = {
    ...section,
    avartans: section.avartans.map((av) => transliterateAvartan(av, script)),
  };
  if (section.freeformLines) {
    next.freeformLines = section.freeformLines.map((line) =>
      transliterateFreeformLine(line, script),
    );
  }
  return next;
}

const META_SWARA_FIELD_PAIRS: ReadonlyArray<
  readonly [MetaSwaraAstKey, 'aaroh' | 'avaroh' | 'pakad' | 'vadi' | 'samvadi']
> = [
  ['aarohAst', 'aaroh'],
  ['avarohAst', 'avaroh'],
  ['pakadAst', 'pakad'],
  ['vadiAst', 'vadi'],
  ['samvadiAst', 'samvadi'],
];

function transliterateMeta(meta: DocumentMeta, script: ScriptMode): DocumentMeta {
  const next: DocumentMeta = { ...meta };
  for (const [astKey, textKey] of META_SWARA_FIELD_PAIRS) {
    const ast = meta[astKey];
    if (ast && ast.length > 0) {
      const converted = transliterateAst(ast, script);
      next[astKey] = converted;
      next[textKey] = astToUnicodeText(converted, script);
    }
  }
  return next;
}

/**
 * Non-destructively transliterate an entire `SwarlipiDocument` to `script`,
 * preserving every alteration, octave, kan position, group, meend, ornament, and lyric.
 */
export function transliterateDocument(doc: SwarlipiDocument, script: ScriptMode): SwarlipiDocument {
  return {
    ...doc,
    script,
    meta: transliterateMeta(doc.meta, script),
    sections: doc.sections.map((section) => transliterateSection(section, script)),
  };
}
