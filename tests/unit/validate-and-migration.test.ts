import { describe, expect, it } from 'vitest';
import {
  MAX_DOCUMENT_BYTES,
  MigrationRegistry,
  TaalRegistry,
  V1_TO_V2_MIGRATION,
  astToPlainText,
  createBlankDocument,
  parseDocumentJson,
  sanitizePlainText,
  serializeDocument,
  v1HtmlToAst,
} from '../../src/core';
import { BUILTIN_TAALS } from '../../src/plugins/builtin-taals';

function createTestTaalRegistry(): TaalRegistry {
  const registry = new TaalRegistry();
  for (const taal of BUILTIN_TAALS) {
    registry.register(taal);
  }
  return registry;
}

describe('v1 HTML->AST Sanitizer, Strict Validator & Schema Migrations', () => {
  it('neutralizes XSS payloads in v1 swara HTML and lyric strings without executing scripts', () => {
    const payloads = [
      '<script>window.__xss=true</script>सा',
      '<img src=x onerror="window.__xss=true">रे',
      '<svg onload="window.__xss=true"><text>evil</text></svg>ग',
      '<iframe srcdoc="<script>alert(1)</script>"></iframe>म',
      '<style>body{display:none}</style>प',
      '<object data="javascript:alert(1)"></object>ध',
      '<math><mtext>evil</mtext></math>नि',
      '<template><script>alert(1)</script></template>सा',
      '<form><input value="x"><button onclick="alert(1)">go</button></form>रे',
      '<a href="javascript:alert(1)" onclick="alert(2)">ग</a>',
      '<span class="komal evil-class" style="position:fixed" onclick="alert(1)">ध</span>',
    ];

    for (const payload of payloads) {
      const ast = v1HtmlToAst(payload);
      const serialized = JSON.stringify(ast);
      expect(serialized).not.toMatch(/script|onerror|onload|iframe|javascript:|style|onclick/i);
      expect(astToPlainText(ast).trim().length).toBeGreaterThan(0);
    }

    expect(sanitizePlainText('<script>alert(1)</script>बोल<img src=x onerror=alert(2)>')).toBe(
      'बोल',
    );
    expect(sanitizePlainText('रा\u00a0म<br>श्याम')).toBe('रा म श्याम');
  });

  it('collapses nested v1 modifier spans (including legacy .taar/.mandra) into single flat NoteNodes', () => {
    const tivraThenTaar = v1HtmlToAst(
      '<span class="tivra"><span class="dot-above">म</span></span>',
    );
    const taarThenTivra = v1HtmlToAst('<span class="taar"><span class="tivra">म</span></span>');
    const expected = [{ kind: 'note', pitch: 'M', raw: 'म', alteration: 'tivra', octave: 1 }];

    expect(tivraThenTaar).toEqual(expected);
    expect(taarThenTivra).toEqual(expected);

    const komalMandra = v1HtmlToAst('<span class="mandra"><span class="komal">ग</span></span>');
    expect(komalMandra).toEqual([
      { kind: 'note', pitch: 'G', raw: 'ग', alteration: 'komal', octave: -1 },
    ]);

    const kanGroupMeend = v1HtmlToAst(
      '<span class="swara-meend"><span class="swara-group"><span class="swara-kan">प</span><span class="komal">रे</span>&nbsp;ग</span></span>',
    );
    expect(kanGroupMeend[0]).toMatchObject({
      kind: 'meend',
      children: [
        {
          kind: 'group',
          style: 'ardhachandra',
          children: [
            { kind: 'kan', position: 'pre', note: { raw: 'प', pitch: 'P' } },
            { kind: 'note', raw: 'रे', pitch: 'R', alteration: 'komal', octave: 0 },
            { kind: 'text', value: ' ग' },
          ],
        },
      ],
    });
  });

  it('migrates legacy v1 files safely: defaults missing script to deva and guards prototype taal keys', () => {
    const taals = createTestTaalRegistry();
    const legacy = {
      title: '<b>राग यमन</b><script>alert(1)</script>',
      raga: 'Yaman',
      taal: 'toString', // Prototype key attack (Bug A3)!
      laya: 'Madhya',
      composer: 'Traditional',
      // script intentionally omitted (Bug A5)!
      sections: [
        {
          title: 'स्थायी',
          avartans: [
            {
              swaras: ['<span class="tivra"><span class="dot-above">म</span></span>', 'नि'],
              lyrics: ['<img src=x onerror=alert(1)>ए', 'री'],
            },
          ],
        },
      ],
    };

    const res = parseDocumentJson(JSON.stringify(legacy), taals);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.doc.schemaVersion).toBe(2);
    expect(res.doc.script).toBe('deva');
    expect(res.doc.taal.id).toBe('teentaal');
    expect(res.doc.meta.title).toBe('राग यमन');
    expect(res.doc.sections[0]!.avartans[0]!.beats).toHaveLength(16);
    expect(res.doc.sections[0]!.avartans[0]!.beats[0]!.swaras).toEqual([
      { kind: 'note', pitch: 'M', raw: 'म', alteration: 'tivra', octave: 1 },
    ]);
    expect(res.doc.sections[0]!.avartans[0]!.beats[0]!.lyric).toBe('ए');
    expect(res.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects malformed, oversized, empty-section, and prototype-polluting JSON documents', () => {
    const taals = createTestTaalRegistry();

    expect(parseDocumentJson('', taals).ok).toBe(false);
    expect(parseDocumentJson('{not-json', taals).ok).toBe(false);
    expect(parseDocumentJson('[]', taals).ok).toBe(false);
    expect(parseDocumentJson('null', taals).ok).toBe(false);

    // File size cap (5 MiB)
    const oversized = ' '.repeat(MAX_DOCUMENT_BYTES + 16);
    const sizeRes = parseDocumentJson(oversized, taals);
    expect(sizeRes.ok).toBe(false);
    if (!sizeRes.ok) {
      expect(sizeRes.error).toMatch(/maximum allowed size/i);
    }

    // Empty sections rejected in both v1 and v2
    expect(parseDocumentJson(JSON.stringify({ sections: [] }), taals).ok).toBe(false);

    const v2EmptySections = { ...createBlankDocument(), sections: [] };
    expect(parseDocumentJson(JSON.stringify(v2EmptySections), taals).ok).toBe(false);

    // Missing/empty avartans in metered section
    const v2EmptyAv = createBlankDocument();
    v2EmptyAv.sections[0]!.avartans = [];
    expect(parseDocumentJson(JSON.stringify(v2EmptyAv), taals).ok).toBe(false);

    // Unknown taal without custom definition rejected in v2
    const v2UnknownTaal = createBlankDocument({ taal: { id: 'nonexistent_taal' } });
    expect(parseDocumentJson(JSON.stringify(v2UnknownTaal), taals).ok).toBe(false);

    // Prototype key rejected in v2
    const protoTaal = createBlankDocument({ taal: { id: '__proto__' } });
    expect(parseDocumentJson(JSON.stringify(protoTaal), taals).ok).toBe(false);

    // Non-string metadata/lyric rejected
    const badMeta = createBlankDocument();
    (badMeta.meta as unknown as Record<string, unknown>)['title'] = 42;
    expect(parseDocumentJson(JSON.stringify(badMeta), taals).ok).toBe(false);

    const badLyric = createBlankDocument();
    (badLyric.sections[0]!.avartans[0]!.beats[0] as unknown as Record<string, unknown>)['lyric'] = {
      nested: true,
    };
    expect(parseDocumentJson(JSON.stringify(badLyric), taals).ok).toBe(false);

    // Valid custom taal embedded in v2 is accepted cleanly
    const customDoc = createBlankDocument({
      taal: {
        id: 'my_custom_5',
        custom: {
          id: 'my_custom_5',
          name: 'Custom 5',
          beats: 5,
          vibhags: [0, 3],
          symbols: { 0: '×', 3: '2' },
        },
      },
      beatCount: 5,
    });
    const roundtrip = parseDocumentJson(serializeDocument(customDoc), taals);
    expect(roundtrip.ok).toBe(true);
    if (roundtrip.ok) {
      expect(roundtrip.doc.taal.custom?.beats).toBe(5);
    }
  });

  it('supports chained migrations via MigrationRegistry', () => {
    const taals = createTestTaalRegistry();
    const registry = new MigrationRegistry();
    registry.register(V1_TO_V2_MIGRATION);
    registry.register({
      fromVersion: 2,
      toVersion: 3,
      migrate: (data) => ({
        data: { ...(data as Record<string, unknown>), schemaVersion: 3, upgraded: true },
        warnings: ['Upgraded to v3'],
      }),
    });

    const result = registry.run(
      {
        sections: [{ title: 'Sthayi', avartans: [{ swaras: ['सा'], lyrics: [''] }] }],
      },
      1,
      3,
      { taals },
    );

    expect((result.data as Record<string, unknown>)['schemaVersion']).toBe(3);
    expect((result.data as Record<string, unknown>)['upgraded']).toBe(true);
    expect(result.warnings).toContain('Upgraded to v3');
  });

  it('validates optional companion *Ast metadata swara arrays while keeping legacy strings intact', () => {
    const taals = createTestTaalRegistry();
    const doc = createBlankDocument();
    doc.meta.aaroh = 'नि़ रे ग म॑ ध नि सां';
    doc.meta.aarohAst = [
      { kind: 'note', pitch: 'N', raw: 'नि', alteration: 'shuddha', octave: -1 },
      { kind: 'text', value: ' ' },
      { kind: 'note', pitch: 'M', raw: 'म', alteration: 'tivra', octave: 0 },
    ];
    doc.meta.vadiAst = [{ kind: 'note', pitch: 'G', raw: 'ग', alteration: 'shuddha', octave: 0 }];
    doc.meta.keySa = 'C#'; // Deprecated UI field stays valid for legacy files

    const validRes = parseDocumentJson(serializeDocument(doc), taals);
    expect(validRes.ok).toBe(true);
    if (validRes.ok) {
      expect(validRes.doc.meta.aarohAst).toHaveLength(3);
      expect(validRes.doc.meta.vadiAst).toHaveLength(1);
      expect(validRes.doc.meta.keySa).toBe('C#');
    }

    // Invalid *Ast array should fail validation cleanly
    const badAst = createBlankDocument();
    (badAst.meta as unknown as Record<string, unknown>)['pakadAst'] = 'not-an-array';
    expect(parseDocumentJson(JSON.stringify(badAst), taals).ok).toBe(false);
  });
});
