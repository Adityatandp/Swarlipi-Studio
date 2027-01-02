/**
 * Core v2 document schema and canonical Swara AST types for Swarlipi Studio.
 *
 * Design invariants:
 * - Zero raw HTML strings anywhere in state.
 * - Single canonical `alteration` and `octave` slot per `NoteNode` eliminates
 *   duplicate modifier wrapping and click-order-dependent mark flipping.
 * - `BeatCell.lyric` is strictly plain text.
 */

export type ScriptMode = 'deva' | 'roman' | 'roman-compact';

export type SwaraPitch = 'S' | 'R' | 'G' | 'M' | 'P' | 'D' | 'N';

export type SwaraAlteration = 'shuddha' | 'komal' | 'tivra';

export type OctaveOffset = -2 | -1 | 0 | 1 | 2;

export type OrnamentId = 'khatka' | 'murki' | 'andolan' | 'gamak' | (string & {});

export interface NoteNode {
  kind: 'note';
  id?: string;
  pitch?: SwaraPitch;
  raw: string;
  alteration: SwaraAlteration;
  octave: OctaveOffset;
  extraModifiers?: string[];
}

export interface RestNode {
  kind: 'rest';
  symbol: '-' | 'ऽ' | string;
}

export interface KanNode {
  kind: 'kan';
  note: NoteNode;
  position: 'pre' | 'post';
}

export interface GroupNode {
  kind: 'group';
  style: 'ardhachandra' | 'tuple';
  division?: number;
  children: SwaraInline[];
}

export interface MeendNode {
  kind: 'meend';
  spanId?: string;
  children: SwaraInline[];
}

export interface OrnamentNode {
  kind: 'ornament';
  ornamentId: OrnamentId;
  params?: Record<string, unknown>;
  children: SwaraInline[];
}

export interface TextNode {
  kind: 'text';
  value: string;
}

export type SwaraInline =
  NoteNode | RestNode | KanNode | GroupNode | MeendNode | OrnamentNode | TextNode;

export interface CrossBeatMeend {
  id: string;
  startBeat: number;
  endBeat: number;
}

export interface LyricInlineSpan {
  kind: 'group' | 'meend';
  start: number;
  end: number;
}

export interface BeatCell {
  swaras: SwaraInline[];
  lyric: string;
  lyricSpans?: LyricInlineSpan[];
  annotations?: Record<string, unknown>;
}

export interface AvartanNode {
  id: string;
  beats: BeatCell[];
  meendSpans?: CrossBeatMeend[];
  groupSpans?: CrossBeatMeend[];
  lyricMeendSpans?: CrossBeatMeend[];
  lyricGroupSpans?: CrossBeatMeend[];
}

export interface FreeformLine {
  id: string;
  swaras: SwaraInline[];
  lyric: string;
  label?: string;
}

export type SectionMode = 'metered' | 'freeform';

export interface SectionNode {
  id: string;
  title: string;
  mode: SectionMode;
  avartans: AvartanNode[];
  freeformLines?: FreeformLine[];
  meta?: Record<string, unknown>;
}

export type MetaSwaraKey = 'aaroh' | 'avaroh' | 'pakad' | 'vadi' | 'samvadi';
export type MetaSwaraAstKey = 'aarohAst' | 'avarohAst' | 'pakadAst' | 'vadiAst' | 'samvadiAst';

export interface DocumentMeta {
  title: string;
  compositionTitle?: string;
  raga: string;
  laya: string;
  composer: string;
  thaat?: string;
  aaroh?: string;
  avaroh?: string;
  pakad?: string;
  vadi?: string;
  samvadi?: string;
  aarohAst?: SwaraInline[];
  avarohAst?: SwaraInline[];
  pakadAst?: SwaraInline[];
  vadiAst?: SwaraInline[];
  samvadiAst?: SwaraInline[];
  samay?: string;
  form?: string;
  tempoBpm?: number;
  keySa?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DocumentPreferences {
  showThekaRow?: boolean;
  showNotationLegend?: boolean;
  compactSplit16?: boolean;
  [key: string]: unknown;
}

export interface TaalDefinition {
  id: string;
  name: string;
  nativeName?: string;
  beats: number;
  divisions?: number[];
  vibhags: number[];
  symbols: Record<number, string>;
  theka?: string[];
  thekaRoman?: string[];
  use?: string;
  drum?: string;
  note?: string;
  builtin?: boolean;
}

export interface TaalRef {
  id: string;
  custom?: TaalDefinition;
}

export interface SwarlipiDocument {
  schemaVersion: 2;
  id: string;
  meta: DocumentMeta;
  script: ScriptMode;
  taal: TaalRef;
  sections: SectionNode[];
  preferences?: DocumentPreferences;
  extensions?: Record<string, unknown>;
}

export type ValidationResult =
  { ok: true; doc: SwarlipiDocument; warnings: string[] } | { ok: false; error: string };
