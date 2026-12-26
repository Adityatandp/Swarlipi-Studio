import type { SwarlipiPlugin } from '../../core';
import type { CellController } from '../../editor/cellController';

export interface BuiltinNotationOptions {
  getCellController: () => CellController | null;
}

/**
 * Registers all canonical Bhatkhande modifiers, ornaments, rests, and editing
 * commands into `SymbolRegistry` and `CommandRegistry`.
 */
export function createBuiltinNotationPlugin(options: BuiltinNotationOptions): SwarlipiPlugin {
  return {
    id: 'builtin-notation',
    version: '2.0.0',
    description: 'Registers Bhatkhande modifiers, ornaments, rests, and notation commands.',
    activate(ctx) {
      const cleanups: Array<() => void> = [];

      const symbols = [
        {
          id: 'komal',
          label: 'Komal',
          category: 'modifier',
          glyph: '_',
          description: 'Flat vikrit mark (horizontal bar below Re, Ga, Dha, Ni).',
        },
        {
          id: 'tivra',
          label: 'Tivra',
          category: 'modifier',
          glyph: '│',
          description: 'Sharp vikrit mark (vertical hairline tick above Ma).',
        },
        {
          id: 'taar',
          label: 'Taar',
          category: 'modifier',
          glyph: '•',
          description: 'Upper octave (single dot above).',
        },
        {
          id: 'mandra',
          label: 'Mandra',
          category: 'modifier',
          glyph: '•',
          description: 'Lower octave (single dot below).',
        },
        {
          id: 'ati-taar',
          label: 'Ati-Taar',
          category: 'modifier',
          glyph: '••',
          description: 'Double upper octave (two dots above).',
        },
        {
          id: 'ati-mandra',
          label: 'Ati-Mandra',
          category: 'modifier',
          glyph: '••',
          description: 'Double lower octave (two dots below).',
        },
        {
          id: 'group',
          label: 'Group',
          category: 'wrap',
          glyph: '◡',
          description: 'Matra Group / Ardhachandra crescent below rapid notes.',
        },
        {
          id: 'meend',
          label: 'Meend',
          category: 'wrap',
          glyph: '⌒',
          description: 'Glissando glide arc above connected notes.',
        },
        {
          id: 'kan',
          label: 'Kan',
          category: 'ornament',
          glyph: 'ᵖ',
          description: 'Leading or trailing superscript grace note (supports modifiers).',
        },
        {
          id: 'khatka',
          label: 'Khatka',
          category: 'ornament',
          glyph: '( )',
          description: 'Brisk ornamented note wrapped in parentheses.',
        },
        {
          id: 'andolan',
          label: 'Andolan',
          category: 'ornament',
          glyph: '~',
          description: 'Gentle slow oscillation mark above the note.',
        },
        {
          id: 'gamak',
          label: 'Gamak',
          category: 'ornament',
          glyph: '≈',
          description: 'Heavy forceful oscillation mark above the note.',
        },
        {
          id: 'avagraha',
          label: 'Avagraha',
          category: 'rest',
          glyph: 'ऽ',
          description: 'Vowel sustain sign in lyrics and tabla thekas.',
        },
        {
          id: 'sustain',
          label: 'Sustain',
          category: 'rest',
          glyph: '-',
          description: 'Extend previous swara across subdivisions or beats.',
        },
      ];

      for (const sym of symbols) {
        cleanups.push(ctx.symbols.register(sym));
      }

      const commands = [
        {
          id: 'notation.komal',
          label: 'Toggle Komal',
          category: 'Notation',
          execute: () => options.getCellController()?.applyAlteration('komal'),
        },
        {
          id: 'notation.tivra',
          label: 'Toggle Tivra',
          category: 'Notation',
          execute: () => options.getCellController()?.applyAlteration('tivra'),
        },
        {
          id: 'notation.taar',
          label: 'Toggle Taar',
          category: 'Notation',
          execute: () => options.getCellController()?.applyOctave(1),
        },
        {
          id: 'notation.mandra',
          label: 'Toggle Mandra',
          category: 'Notation',
          execute: () => options.getCellController()?.applyOctave(-1),
        },
        {
          id: 'notation.ati-taar',
          label: 'Toggle Ati-Taar',
          category: 'Notation',
          execute: () => options.getCellController()?.applyOctave(2),
        },
        {
          id: 'notation.ati-mandra',
          label: 'Toggle Ati-Mandra',
          category: 'Notation',
          execute: () => options.getCellController()?.applyOctave(-2),
        },
        {
          id: 'notation.group',
          label: 'Wrap Matra Group',
          category: 'Notation',
          execute: () =>
            options.getCellController()?.applyWrap('group', ctx.store.getState().script),
        },
        {
          id: 'notation.meend',
          label: 'Wrap Meend',
          category: 'Notation',
          execute: () =>
            options.getCellController()?.applyWrap('meend', ctx.store.getState().script),
        },
        {
          id: 'notation.group-cross-beat',
          label: 'Toggle Cross-Beat Group',
          category: 'Notation',
          execute: () => options.getCellController()?.toggleCrossBeatGroup(),
        },
        {
          id: 'notation.meend-cross-beat',
          label: 'Toggle Cross-Beat Meend',
          category: 'Notation',
          execute: () => options.getCellController()?.toggleCrossBeatMeend(),
        },
        {
          id: 'notation.khatka',
          label: 'Wrap Khatka ( )',
          category: 'Notation',
          execute: () =>
            options.getCellController()?.applyWrap('khatka', ctx.store.getState().script),
        },
        {
          id: 'notation.andolan',
          label: 'Wrap Andolan ~',
          category: 'Notation',
          execute: () =>
            options.getCellController()?.applyWrap('andolan', ctx.store.getState().script),
        },
        {
          id: 'notation.gamak',
          label: 'Wrap Gamak ≈',
          category: 'Notation',
          execute: () =>
            options.getCellController()?.applyWrap('gamak', ctx.store.getState().script),
        },
        {
          id: 'notation.avagraha',
          label: 'Insert Avagraha (ऽ)',
          category: 'Notation',
          execute: () => options.getCellController()?.insertRest('ऽ'),
        },
        {
          id: 'notation.sustain',
          label: 'Insert Sustain (-)',
          category: 'Notation',
          execute: () => options.getCellController()?.insertRest('-'),
        },
        {
          id: 'notation.clear-cell',
          label: 'Clear Active Cell',
          category: 'Notation',
          execute: () => options.getCellController()?.clearActiveCell(),
        },
      ];

      for (const cmd of commands) {
        cleanups.push(ctx.commands.register(cmd));
      }

      return () => {
        for (const fn of cleanups) {
          fn();
        }
      };
    },
  };
}
