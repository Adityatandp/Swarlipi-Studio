import { describe, expect, it } from 'vitest';
import {
  UNICODE_ANUDATTA,
  UNICODE_UDATTA,
  astToPlainText,
  astToUnicodeText,
  countTruncatedBeats,
  createBlankDocument,
  createNoteNode,
  formatNoteForScript,
  inferPitchFromText,
  normalizeAst,
  resizeDocumentTaal,
  toggleAlteration,
  toggleOctave,
  transliterateAst,
  transliterateDocument,
} from '../../src/core';
import type { SwaraInline } from '../../src/core';

describe('Swara AST, Transliteration & Taal Resize', () => {
  it('infers canonical pitch across Devanagari (full/short) and Roman (full/compact)', () => {
    expect(inferPitchFromText('सा')).toBe('S');
    expect(inferPitchFromText('स')).toBe('S');
    expect(inferPitchFromText('रे')).toBe('R');
    expect(inferPitchFromText('र')).toBe('R');
    expect(inferPitchFromText('ग')).toBe('G');
    expect(inferPitchFromText('म॑')).toBe('M');
    expect(inferPitchFromText('प')).toBe('P');
    expect(inferPitchFromText('ध')).toBe('D');
    expect(inferPitchFromText('नि')).toBe('N');
    expect(inferPitchFromText('न')).toBe('N');

    expect(inferPitchFromText('Sa')).toBe('S');
    expect(inferPitchFromText('re')).toBe('R');
    expect(inferPitchFromText('GA')).toBe('G');
    expect(inferPitchFromText('Ma')).toBe('M');
    expect(inferPitchFromText('Pa')).toBe('P');
    expect(inferPitchFromText('dha')).toBe('D');
    expect(inferPitchFromText('Ni')).toBe('N');

    expect(inferPitchFromText('S')).toBe('S');
    expect(inferPitchFromText('r')).toBe('R');
    expect(inferPitchFromText('g')).toBe('G');
    expect(inferPitchFromText('m')).toBe('M');
    expect(inferPitchFromText('P')).toBe('P');
    expect(inferPitchFromText('d')).toBe('D');
    expect(inferPitchFromText('n')).toBe('N');

    expect(inferPitchFromText('  ')).toBeUndefined();
    expect(inferPitchFromText('xyz')).toBeUndefined();
  });

  it('toggles alteration and octave with strict mutual exclusivity', () => {
    const base = createNoteNode('म');
    expect(base.alteration).toBe('shuddha');
    expect(base.octave).toBe(0);

    const tivra = toggleAlteration(base, 'tivra');
    expect(tivra.alteration).toBe('tivra');

    // Toggling same alteration turns it back off to shuddha.
    expect(toggleAlteration(tivra, 'tivra').alteration).toBe('shuddha');

    // Applying opposite alteration replaces it cleanly (never stacks).
    const komal = toggleAlteration(tivra, 'komal');
    expect(komal.alteration).toBe('komal');

    const taar = toggleOctave(base, 1);
    expect(taar.octave).toBe(1);
    expect(toggleOctave(taar, 1).octave).toBe(0);

    const atiTaar = toggleOctave(taar, 2);
    expect(atiTaar.octave).toBe(2);

    const mandra = toggleOctave(atiTaar, -1);
    expect(mandra.octave).toBe(-1);

    const atiMandra = toggleOctave(mandra, -2);
    expect(atiMandra.octave).toBe(-2);
  });

  it('formats notes across scripts and transliterates documents non-destructively', () => {
    const note = createNoteNode('म', { alteration: 'tivra', octave: 1 });
    expect(formatNoteForScript(note, 'deva')).toBe('म');
    expect(formatNoteForScript(note, 'roman')).toBe('Ma');
    expect(formatNoteForScript(note, 'roman-compact')).toBe('M');

    const unknown = createNoteNode('ओम्');
    expect(formatNoteForScript(unknown, 'roman')).toBe('ओम्');

    const doc = createBlankDocument({ script: 'deva', beatCount: 4 });
    const cell = doc.sections[0]!.avartans[0]!.beats[0]!;
    cell.swaras = [
      { kind: 'kan', position: 'pre', note: createNoteNode('नि', { octave: -1 }) },
      createNoteNode('सा'),
      { kind: 'text', value: ' रे ' },
      {
        kind: 'group',
        style: 'ardhachandra',
        children: [
          createNoteNode('ग', { alteration: 'komal' }),
          { kind: 'text', value: ' ' },
          createNoteNode('म', { alteration: 'tivra', octave: 1 }),
        ],
      },
      {
        kind: 'meend',
        children: [createNoteNode('प'), { kind: 'rest', symbol: '-' }, createNoteNode('ध')],
      },
      {
        kind: 'ornament',
        ornamentId: 'andolan',
        children: [createNoteNode('नि', { alteration: 'komal' })],
      },
    ];
    cell.lyric = 'सा रे गा म'; // Lyrics must stay untouched by script transliteration.

    const roman = transliterateDocument(doc, 'roman');
    expect(roman.script).toBe('roman');
    const rSwaras = roman.sections[0]!.avartans[0]!.beats[0]!.swaras;
    expect(astToPlainText(rSwaras)).toBe('NiSa Re Ga MaPa-DhaNi');
    expect(roman.sections[0]!.avartans[0]!.beats[0]!.lyric).toBe('सा रे गा म');

    const compact = transliterateDocument(roman, 'roman-compact');
    expect(compact.script).toBe('roman-compact');
    expect(astToPlainText(compact.sections[0]!.avartans[0]!.beats[0]!.swaras)).toBe('NS R G MP-DN');

    // Roundtrip back to Devanagari preserves modifiers & kan position.
    const backToDeva = transliterateDocument(compact, 'deva');
    const dSwaras = backToDeva.sections[0]!.avartans[0]!.beats[0]!.swaras;
    expect(dSwaras[0]).toMatchObject({
      kind: 'kan',
      position: 'pre',
      note: { raw: 'नि', octave: -1 },
    });
    expect(dSwaras[3]).toMatchObject({
      kind: 'group',
      children: [
        { kind: 'note', raw: 'ग', alteration: 'komal' },
        { kind: 'text', value: ' ' },
        { kind: 'note', raw: 'म', alteration: 'tivra', octave: 1 },
      ],
    });

    // Non-swara English words inside TextNode must not be corrupted.
    const textOnly = transliterateAst([{ kind: 'text', value: 'Sargam सा Alankar' }], 'roman');
    expect(astToPlainText(textOnly)).toBe('Sargam Sa Alankar');
  });

  it('normalizes AST by replacing nbsp, merging adjacent text nodes, and dropping empty wrappers', () => {
    const raw: SwaraInline[] = [
      { kind: 'text', value: '' },
      { kind: 'text', value: 'सा\u00a0\u00a0' },
      { kind: 'text', value: ' रे' },
      { kind: 'group', style: 'ardhachandra', children: [{ kind: 'text', value: '' }] },
      { kind: 'meend', children: [] },
      { kind: 'ornament', ornamentId: 'gamak', children: [] },
      createNoteNode('म', { alteration: 'tivra' }),
    ];

    const normalized = normalizeAst(raw);
    expect(normalized).toHaveLength(2);
    expect(normalized[0]).toEqual({ kind: 'text', value: 'सा रे' });
    expect(normalized[1]).toMatchObject({
      kind: 'note',
      raw: 'म',
      pitch: 'M',
      alteration: 'tivra',
    });
  });

  it('exports Unicode text with U+0952 (Anudatta) for komal and U+0951 (Udatta) for tivra', () => {
    const nodes: SwaraInline[] = [
      createNoteNode('रे', { alteration: 'komal' }),
      { kind: 'text', value: ' ' },
      createNoteNode('म', { alteration: 'tivra', octave: 1 }),
      { kind: 'text', value: ' ' },
      { kind: 'ornament', ornamentId: 'khatka', children: [createNoteNode('प')] },
      { kind: 'text', value: ' ' },
      {
        kind: 'ornament',
        ornamentId: 'andolan',
        children: [createNoteNode('ध', { alteration: 'komal' })],
      },
      { kind: 'text', value: ' ' },
      { kind: 'ornament', ornamentId: 'gamak', children: [createNoteNode('सा', { octave: -1 })] },
    ];

    const unicode = astToUnicodeText(nodes);
    expect(unicode).toContain(`रे${UNICODE_ANUDATTA}`);
    expect(unicode).toContain(`म${UNICODE_UDATTA}'`);
    expect(unicode).toContain('(प)');
    expect(unicode).toContain(`ध${UNICODE_ANUDATTA}~`);
    expect(unicode).toContain('सा\u0323≈');
  });

  it('reports exact truncated beat counts and supports truncate vs reflow taal resize', () => {
    const doc = createBlankDocument({ beatCount: 16, taal: { id: 'teentaal' } });
    const av = doc.sections[0]!.avartans[0]!;
    av.beats[0]!.swaras = [createNoteNode('सा')];
    av.beats[7]!.swaras = [createNoteNode('प')];
    av.beats[15]!.swaras = [createNoteNode('नि')];
    av.beats[15]!.lyric = 'री';
    av.meendSpans = [{ id: 'm1', startBeat: 1, endBeat: 10 }];

    const impact = countTruncatedBeats(doc, 6);
    expect(impact).toEqual({
      affectedSections: 1,
      affectedAvartans: 1,
      affectedBeats: 2,
      hasContent: true,
    });

    const noImpact = countTruncatedBeats(doc, 16);
    expect(noImpact.hasContent).toBe(false);

    // Truncate slices strictly to 6 beats and clamps meend spans cleanly.
    const truncated = resizeDocumentTaal(doc, { id: 'dadra' }, 6, 'truncate');
    expect(truncated.taal.id).toBe('dadra');
    expect(truncated.sections[0]!.avartans).toHaveLength(1);
    expect(truncated.sections[0]!.avartans[0]!.beats).toHaveLength(6);
    expect(astToPlainText(truncated.sections[0]!.avartans[0]!.beats[0]!.swaras)).toBe('सा');
    expect(truncated.sections[0]!.avartans[0]!.meendSpans).toEqual([
      { id: 'm1', startBeat: 1, endBeat: 5 },
    ]);

    // Reflow preserves every single note across ceil(16 / 6) = 3 avartans.
    const reflowed = resizeDocumentTaal(doc, { id: 'dadra' }, 6, 'reflow');
    expect(reflowed.sections[0]!.avartans).toHaveLength(3);
    expect(reflowed.sections[0]!.avartans.every((a) => a.beats.length === 6)).toBe(true);
    expect(astToPlainText(reflowed.sections[0]!.avartans[0]!.beats[0]!.swaras)).toBe('सा');
    expect(astToPlainText(reflowed.sections[0]!.avartans[1]!.beats[1]!.swaras)).toBe('प');
    expect(astToPlainText(reflowed.sections[0]!.avartans[2]!.beats[3]!.swaras)).toBe('नि');
    expect(reflowed.sections[0]!.avartans[2]!.beats[3]!.lyric).toBe('री');
  });
});
