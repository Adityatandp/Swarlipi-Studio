import { describe, expect, it } from 'vitest';
import {
  AudioRegistry,
  CommandRegistry,
  DocumentStore,
  EventBus,
  ExporterRegistry,
  ImporterRegistry,
  MigrationRegistry,
  PluginManager,
  SA_KEY_OPTIONS,
  StorageRegistry,
  SymbolRegistry,
  TaalRegistry,
  UIExtensionRegistry,
  createBlankDocument,
  getAlterationHint,
} from '../../src/core';
import {
  BUILTIN_TAALS,
  RUPAK_NOTATION_NOTE,
  builtinTaalsPlugin,
} from '../../src/plugins/builtin-taals';

function createMinimalCtx(taals = new TaalRegistry()) {
  const events = new EventBus();
  return {
    store: new DocumentStore(createBlankDocument(), { events }),
    events,
    commands: new CommandRegistry(),
    symbols: new SymbolRegistry(),
    taals,
    exporters: new ExporterRegistry(),
    importers: new ImporterRegistry(),
    audio: new AudioRegistry(),
    storage: new StorageRegistry(),
    ui: new UIExtensionRegistry(),
    migrations: new MigrationRegistry(),
    toast: () => {},
  };
}

describe('All 14 Built-in Taals & Hindustani Music Rules', () => {
  it('registers all 14 canonical taals with valid vibhags, Sam/Khali symbols, and matching theka lengths', () => {
    const ctx = createMinimalCtx();
    const pm = new PluginManager();
    pm.register(builtinTaalsPlugin);
    pm.activateAll(ctx);

    const expectedIds = [
      'teentaal',
      'ektaal',
      'jhaptaal',
      'rupak',
      'dadra',
      'keherwa',
      'dhamar',
      'chautaal',
      'ada_chautaal',
      'deepchandi',
      'tilwada',
      'sultaal',
      'bhajani',
      'jhoomra',
    ];

    expect(ctx.taals.list()).toHaveLength(14);
    for (const id of expectedIds) {
      const taal = ctx.taals.get(id);
      expect(taal, `Missing taal ${id}`).toBeDefined();
      if (!taal) continue;

      expect(taal.beats).toBeGreaterThan(0);
      expect(taal.vibhags[0]).toBe(0);
      if (taal.divisions) {
        expect(taal.divisions.reduce((a, b) => a + b, 0)).toBe(taal.beats);
      }
      expect(taal.theka).toHaveLength(taal.beats);
      expect(taal.thekaRoman).toHaveLength(taal.beats);

      // Every symbol uses typographic × (never ASCII X) and ASCII 0 (never Devanagari ०).
      for (const sym of Object.values(taal.symbols)) {
        expect(sym).not.toBe('X');
        expect(sym).not.toContain('०');
      }
      // Every vibhag starts with a marker symbol.
      for (const idx of taal.vibhags) {
        expect(typeof taal.symbols[idx]).toBe('string');
      }
    }

    // Verify Rupak Bhatkhande markers and NCERT note explicitly.
    const rupak = ctx.taals.get('rupak');
    expect(rupak?.symbols).toEqual({ 0: '×/0', 3: '2', 5: '3' });
    expect(rupak?.note).toBe(RUPAK_NOTATION_NOTE);
    expect(RUPAK_NOTATION_NOTE).toContain('0 / 1 / 2');

    // Disposing plugin unregisters built-in taals cleanly.
    pm.dispose('builtin-taals', ctx);
    expect(ctx.taals.list()).toHaveLength(0);
    expect(BUILTIN_TAALS).toHaveLength(14);
  });

  it('gives non-blocking musical hints only for non-standard vikrit alterations', () => {
    // Standard Hindustani forms -> null
    expect(getAlterationHint('R', 'komal')).toBeNull();
    expect(getAlterationHint('G', 'komal')).toBeNull();
    expect(getAlterationHint('D', 'komal')).toBeNull();
    expect(getAlterationHint('N', 'komal')).toBeNull();
    expect(getAlterationHint('M', 'tivra')).toBeNull();
    expect(getAlterationHint('S', 'shuddha')).toBeNull();
    expect(getAlterationHint('P', 'shuddha')).toBeNull();
    expect(getAlterationHint(undefined, 'komal')).toBeNull();

    // Non-standard forms -> helpful hint string
    expect(getAlterationHint('S', 'komal')).toMatch(/achal/i);
    expect(getAlterationHint('P', 'komal')).toMatch(/achal/i);
    expect(getAlterationHint('M', 'komal')).toMatch(/shuddha and tivra/i);
    expect(getAlterationHint('S', 'tivra')).toMatch(/only to Ma/i);
    expect(getAlterationHint('R', 'tivra')).toMatch(/only to Ma/i);
    expect(getAlterationHint('G', 'tivra')).toMatch(/only to Ma/i);
    expect(getAlterationHint('P', 'tivra')).toMatch(/only to Ma/i);
    expect(getAlterationHint('D', 'tivra')).toMatch(/only to Ma/i);
    expect(getAlterationHint('N', 'tivra')).toMatch(/only to Ma/i);
  });

  it('exposes all 12 chromatic Sa reference pitches including B at 246.94 Hz', () => {
    expect(SA_KEY_OPTIONS).toHaveLength(12);
    const noteB = SA_KEY_OPTIONS.find((k) => k.key === 'B');
    expect(noteB).toBeDefined();
    expect(noteB?.frequencyHz).toBeCloseTo(246.94, 2);
  });
});
