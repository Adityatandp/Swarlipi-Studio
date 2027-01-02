import {
  getSwaraLabelsForScript,
  type OctaveOffset,
  type ScriptMode,
  type SwaraAlteration,
  type UIExtensionRegistry,
} from '../core';
import type { CellController } from '../editor/cellController';
import type { EditorSelectionService, PendingModifiers } from '../editor/selection';
import { clearNode, el } from './dom';
import { icon } from './icons';

export interface KeypadOptions {
  selection: EditorSelectionService;
  cellController: CellController;
  ui: UIExtensionRegistry;
  getScript: () => ScriptMode;
}

/**
 * Floating bottom `role="toolbar"` dock:
 * - Swara buttons matching active script (`deva` / `roman` / `roman-compact`), NO trailing spaces
 * - Canonical modifiers: `Komal`, `Tivra`, `Taar`, `Mandra`, `Ati-Taar`, `Ati-Mandra`
 * - Articulations: `Group`, `Meend`, `X-Meend`, collapsible `Kan` picker (Pre/Post + modifiers!),
 *   `Khatka ( )`, `Andolan ~`, `Gamak ≈`, `ऽ`, `-`, `Clear Cell`
 * - EVERY button preserves selection on `pointerdown` with `preventDefault` (fixes A9!)
 */
export class KeypadDock {
  readonly element: HTMLElement;
  private readonly swaraGroup: HTMLElement;
  private readonly kanPickerBar: HTMLElement;
  private readonly kanNotesGroup: HTMLElement;
  private readonly kanToggleBtn: HTMLButtonElement;
  private readonly pluginSlot: HTMLElement;

  private readonly modButtons = new Map<string, HTMLButtonElement>();
  private readonly kanModButtons = new Map<string, HTMLButtonElement>();
  private readonly kanPosPreBtn: HTMLButtonElement;
  private readonly kanPosPostBtn: HTMLButtonElement;

  private readonly selection: EditorSelectionService;
  private readonly cellController: CellController;
  private readonly ui: UIExtensionRegistry;
  private readonly getScript: () => ScriptMode;

  private kanOpen = false;
  private kanPos: 'pre' | 'post' = 'pre';
  private kanMods: PendingModifiers = { alteration: 'shuddha', octave: 0 };
  private slotCleanups: Array<() => void> = [];
  private readonly unsubscribeSelection: () => void;

  constructor(options: KeypadOptions) {
    this.selection = options.selection;
    this.cellController = options.cellController;
    this.ui = options.ui;
    this.getScript = options.getScript;

    this.swaraGroup = el('div', {
      className: 'keypad-group',
      attrs: { role: 'group', 'aria-label': 'Swaras' },
    });

    // Modifier buttons
    const komalBtn = this.makeModButton('komal', 'Komal', 'Komal (flat — bar below)', () =>
      this.cellController.applyAlteration('komal'),
    );
    const tivraBtn = this.makeModButton('tivra', 'Tivra', 'Tivra (sharp — tick above)', () =>
      this.cellController.applyAlteration('tivra'),
    );
    const taarBtn = this.makeModButton('taar', 'Taar', 'Taar (upper octave dot)', () =>
      this.cellController.applyOctave(1),
    );
    const mandraBtn = this.makeModButton('mandra', 'Mandra', 'Mandra (lower octave dot)', () =>
      this.cellController.applyOctave(-1),
    );
    const atiTaarBtn = this.makeModButton(
      'ati-taar',
      'Ati-Taar',
      'Ati-Taar (double dot above)',
      () => this.cellController.applyOctave(2),
    );
    const atiMandraBtn = this.makeModButton(
      'ati-mandra',
      'Ati-Mandra',
      'Ati-Mandra (double dot below)',
      () => this.cellController.applyOctave(-2),
    );

    const modGroup = el('div', {
      className: 'keypad-group',
      attrs: { role: 'group', 'aria-label': 'Swara modifiers' },
      children: [komalBtn, tivraBtn, taarBtn, mandraBtn, atiTaarBtn, atiMandraBtn],
    });

    // Articulation & Ornament buttons
    this.kanToggleBtn = this.makeActionButton('btnKan', 'Kan', 'Toggle Kan grace note picker', () =>
      this.toggleKanPicker(),
    );
    this.kanToggleBtn.setAttribute('aria-expanded', 'false');
    this.kanToggleBtn.setAttribute('aria-controls', 'kanPickerBar');

    const groupBtn = this.makeActionButton(
      'btnGroup',
      'Group',
      'Group (bottom crescent arc on selected notes or lyrics)',
      () => this.cellController.applyWrap('group', this.getScript()),
    );
    const meendBtn = this.makeActionButton(
      'btnMeend',
      'Meend',
      'Meend (top glide arc on selected notes or lyrics)',
      () => this.cellController.applyWrap('meend', this.getScript()),
    );
    const crossGroupBtn = this.makeActionButton(
      'btnCrossGroup',
      'X-Group',
      'Cross-beat Group arc on swaras or lyrics (select start beat, then end beat)',
      () => {
        this.cellController.toggleCrossBeatGroup();
      },
    );
    crossGroupBtn.setAttribute('aria-pressed', String(this.cellController.isCrossGroupArmed()));
    const crossMeendBtn = this.makeActionButton(
      'btnCrossMeend',
      'X-Meend',
      'Cross-beat Meend arc on swaras or lyrics (select start beat, then end beat)',
      () => {
        this.cellController.toggleCrossBeatMeend();
      },
    );
    crossMeendBtn.setAttribute('aria-pressed', String(this.cellController.isCrossMeendArmed()));
    this.cellController.onCrossBeatChange(() => {
      crossGroupBtn.setAttribute('aria-pressed', String(this.cellController.isCrossGroupArmed()));
      crossMeendBtn.setAttribute('aria-pressed', String(this.cellController.isCrossMeendArmed()));
    });
    const khatkaBtn = this.makeActionButton('btnKhatka', '( )', 'Khatka ornament parentheses', () =>
      this.cellController.applyWrap('khatka', this.getScript()),
    );
    const andolanBtn = this.makeActionButton('btnAndolan', '~', 'Andolan slow oscillation', () =>
      this.cellController.applyWrap('andolan', this.getScript()),
    );
    const gamakBtn = this.makeActionButton('btnGamak', '≈', 'Gamak forceful oscillation', () =>
      this.cellController.applyWrap('gamak', this.getScript()),
    );

    const avagrahaBtn = this.makeActionButton('btnAvagraha', 'ऽ', 'Avagraha sustain sign', () =>
      this.cellController.insertRest('ऽ'),
    );
    const sustainBtn = this.makeActionButton('btnSustain', '-', 'Sustain / rest dash', () =>
      this.cellController.insertRest('-'),
    );
    const clearBtn = this.makeActionButton('btnClearCell', 'Clear', 'Clear active cell', () =>
      this.cellController.clearActiveCell(),
    );
    clearBtn.prepend(icon('clear', { size: 13 }));

    const ornamentGroup = el('div', {
      className: 'keypad-group',
      attrs: { role: 'group', 'aria-label': 'Articulations and ornaments' },
      children: [
        groupBtn,
        meendBtn,
        crossGroupBtn,
        crossMeendBtn,
        this.kanToggleBtn,
        khatkaBtn,
        andolanBtn,
        gamakBtn,
      ],
    });

    const restGroup = el('div', {
      className: 'keypad-group',
      attrs: { role: 'group', 'aria-label': 'Rests and clear' },
      children: [avagrahaBtn, sustainBtn, clearBtn],
    });

    // Collapsible modifier-aware Kan picker bar with Pre/Post toggle
    this.kanPosPreBtn = this.makeKanPosButton('pre', 'Pre (Leading)');
    this.kanPosPostBtn = this.makeKanPosButton('post', 'Post (Trailing)');
    this.kanNotesGroup = el('div', { className: 'keypad-group' });

    const kanModGroup = el('div', {
      className: 'keypad-group',
      attrs: { role: 'group', 'aria-label': 'Kan note modifiers' },
      children: [
        this.makeKanModButton('komal', 'Komal', () => this.toggleKanAlt('komal')),
        this.makeKanModButton('tivra', 'Tivra', () => this.toggleKanAlt('tivra')),
        this.makeKanModButton('taar', 'Taar', () => this.toggleKanOct(1)),
        this.makeKanModButton('mandra', 'Mandra', () => this.toggleKanOct(-1)),
      ],
    });

    const kanCloseBtn = this.makeActionButton('btnCloseKan', '', 'Close Kan picker', () =>
      this.setKanOpen(false),
    );
    kanCloseBtn.appendChild(icon('close', { size: 13 }));

    this.kanPickerBar = el('div', {
      id: 'kanPickerBar',
      className: 'keypad-row kan-picker-bar',
      hidden: true,
      attrs: { role: 'group', 'aria-label': 'Kan grace note picker' },
      children: [
        el('span', { className: 'keypad-label', text: 'Kan:' }),
        this.kanPosPreBtn,
        this.kanPosPostBtn,
        el('span', { className: 'keypad-sep', attrs: { 'aria-hidden': 'true' } }),
        kanModGroup,
        el('span', { className: 'keypad-sep', attrs: { 'aria-hidden': 'true' } }),
        this.kanNotesGroup,
        kanCloseBtn,
      ],
    });

    this.pluginSlot = el('div', { className: 'keypad-group', dataset: { slot: 'keypad' } });

    const row1 = el('div', {
      className: 'keypad-row',
      children: [
        this.swaraGroup,
        el('span', { className: 'keypad-sep', attrs: { 'aria-hidden': 'true' } }),
        modGroup,
      ],
    });

    const row2 = el('div', {
      className: 'keypad-row',
      children: [
        ornamentGroup,
        el('span', { className: 'keypad-sep', attrs: { 'aria-hidden': 'true' } }),
        restGroup,
        this.pluginSlot,
      ],
    });

    this.element = el('aside', {
      id: 'keypadDock',
      className: 'keypad-dock no-print',
      attrs: { role: 'toolbar', 'aria-label': 'Swara notation keypad' },
      children: [
        el('div', {
          className: 'keypad-dock-inner',
          children: [this.kanPickerBar, row1, row2],
        }),
      ],
    });

    this.renderSwaras(this.getScript());
    this.updateKanPosButtons();
    this.syncModifierStates();

    this.unsubscribeSelection = this.selection.subscribe(() => this.syncModifierStates());
  }

  /** Render swara buttons for the active script with NO trailing spaces. */
  renderSwaras(script: ScriptMode): void {
    const labels = getSwaraLabelsForScript(script);
    clearNode(this.swaraGroup);
    clearNode(this.kanNotesGroup);

    for (const label of labels) {
      const btn = el('button', {
        type: 'button',
        className: 'keypad-btn keypad-btn-swara',
        lang: script === 'deva' ? 'hi' : 'en',
        text: label,
        dataset: { swara: label },
        attrs: { 'aria-label': `Insert ${label}` },
        on: {
          pointerdown: (e) => {
            e.preventDefault();
            this.selection.rememberSwaraSelection();
          },
          click: () => this.cellController.insertSwara(label),
        },
      });
      this.swaraGroup.appendChild(btn);

      const kanBtn = el('button', {
        type: 'button',
        className: 'keypad-btn keypad-btn-mod',
        lang: script === 'deva' ? 'hi' : 'en',
        text: label,
        dataset: { kanSwara: label },
        attrs: { 'aria-label': `Insert ${label} as Kan grace note` },
        on: {
          pointerdown: (e) => {
            e.preventDefault();
            this.selection.rememberSwaraSelection();
          },
          click: () => {
            this.cellController.insertKanNote(label, this.kanPos, this.kanMods);
          },
        },
      });
      this.kanNotesGroup.appendChild(kanBtn);
    }
  }

  mountPluginSlots(): void {
    for (const cleanup of this.slotCleanups) {
      cleanup();
    }
    this.slotCleanups = [];
    clearNode(this.pluginSlot);
    for (const item of this.ui.keypad.list()) {
      const box = el('div', { className: 'keypad-group', dataset: { slotItemId: item.id } });
      this.pluginSlot.appendChild(box);
      const cleanup = item.render(box);
      if (typeof cleanup === 'function') {
        this.slotCleanups.push(cleanup);
      }
    }
  }

  private makeModButton(
    id: string,
    label: string,
    ariaLabel: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const btn = el('button', {
      id: `btnMod_${id}`,
      type: 'button',
      className: 'keypad-btn keypad-btn-mod',
      text: label,
      dataset: { modifier: id },
      attrs: { 'aria-label': ariaLabel, 'aria-pressed': 'false' },
      on: {
        pointerdown: (e) => {
          e.preventDefault();
          this.selection.rememberSwaraSelection();
        },
        click: onClick,
      },
    });
    this.modButtons.set(id, btn);
    return btn;
  }

  private makeActionButton(
    id: string,
    label: string,
    ariaLabel: string,
    onClick: () => void,
  ): HTMLButtonElement {
    return el('button', {
      id,
      type: 'button',
      className: 'keypad-btn keypad-btn-mod',
      text: label,
      title: ariaLabel,
      attrs: { 'aria-label': ariaLabel },
      on: {
        pointerdown: (e) => {
          e.preventDefault();
          this.selection.rememberSwaraSelection();
        },
        click: onClick,
      },
    });
  }

  private makeKanPosButton(pos: 'pre' | 'post', label: string): HTMLButtonElement {
    return el('button', {
      type: 'button',
      className: 'keypad-btn keypad-btn-mod',
      text: label,
      dataset: { kanPos: pos },
      attrs: { 'aria-pressed': pos === this.kanPos ? 'true' : 'false' },
      on: {
        pointerdown: (e) => {
          e.preventDefault();
          this.selection.rememberSwaraSelection();
        },
        click: () => {
          this.kanPos = pos;
          this.updateKanPosButtons();
        },
      },
    });
  }

  private makeKanModButton(id: string, label: string, onClick: () => void): HTMLButtonElement {
    const btn = el('button', {
      type: 'button',
      className: 'keypad-btn keypad-btn-mod',
      text: label,
      dataset: { kanMod: id },
      attrs: { 'aria-pressed': 'false', 'aria-label': `Kan modifier: ${label}` },
      on: {
        pointerdown: (e) => {
          e.preventDefault();
          this.selection.rememberSwaraSelection();
        },
        click: onClick,
      },
    });
    this.kanModButtons.set(id, btn);
    return btn;
  }

  private toggleKanPicker(): void {
    this.setKanOpen(!this.kanOpen);
  }

  private setKanOpen(open: boolean): void {
    this.kanOpen = open;
    this.kanPickerBar.hidden = !open;
    this.kanToggleBtn.setAttribute('aria-expanded', String(open));
  }

  private toggleKanAlt(alt: Exclude<SwaraAlteration, 'shuddha'>): void {
    this.kanMods = {
      ...this.kanMods,
      alteration: this.kanMods.alteration === alt ? 'shuddha' : alt,
    };
    this.updateKanModButtons();
  }

  private toggleKanOct(oct: Exclude<OctaveOffset, 0>): void {
    this.kanMods = {
      ...this.kanMods,
      octave: this.kanMods.octave === oct ? 0 : oct,
    };
    this.updateKanModButtons();
  }

  private updateKanPosButtons(): void {
    this.kanPosPreBtn.setAttribute('aria-pressed', String(this.kanPos === 'pre'));
    this.kanPosPostBtn.setAttribute('aria-pressed', String(this.kanPos === 'post'));
  }

  private updateKanModButtons(): void {
    this.kanModButtons
      .get('komal')
      ?.setAttribute('aria-pressed', String(this.kanMods.alteration === 'komal'));
    this.kanModButtons
      .get('tivra')
      ?.setAttribute('aria-pressed', String(this.kanMods.alteration === 'tivra'));
    this.kanModButtons.get('taar')?.setAttribute('aria-pressed', String(this.kanMods.octave === 1));
    this.kanModButtons
      .get('mandra')
      ?.setAttribute('aria-pressed', String(this.kanMods.octave === -1));
  }

  private syncModifierStates(): void {
    const pending = this.selection.getPendingModifiers();
    this.modButtons
      .get('komal')
      ?.setAttribute('aria-pressed', String(pending.alteration === 'komal'));
    this.modButtons
      .get('tivra')
      ?.setAttribute('aria-pressed', String(pending.alteration === 'tivra'));
    this.modButtons.get('taar')?.setAttribute('aria-pressed', String(pending.octave === 1));
    this.modButtons.get('mandra')?.setAttribute('aria-pressed', String(pending.octave === -1));
    this.modButtons.get('ati-taar')?.setAttribute('aria-pressed', String(pending.octave === 2));
    this.modButtons.get('ati-mandra')?.setAttribute('aria-pressed', String(pending.octave === -2));
  }

  dispose(): void {
    this.unsubscribeSelection();
    for (const cleanup of this.slotCleanups) {
      cleanup();
    }
    this.slotCleanups = [];
  }
}
