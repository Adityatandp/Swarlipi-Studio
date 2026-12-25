import type { ScriptMode, UIExtensionRegistry } from '../core';
import { clearNode, el } from './dom';
import { icon } from './icons';

export interface StudioHeaderOptions {
  ui: UIExtensionRegistry;
  onScriptChange: (script: ScriptMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onNewSheet: () => void;
  onOpenShortcuts: () => void;
}

const SCRIPT_OPTIONS: ReadonlyArray<{ mode: ScriptMode; label: string; ariaLabel: string }> = [
  { mode: 'deva', label: 'अ', ariaLabel: 'Devanagari script (सा रे ग म प ध नि)' },
  { mode: 'roman', label: 'Sa', ariaLabel: 'Roman full script (Sa Re Ga Ma Pa Dha Ni)' },
  { mode: 'roman-compact', label: 'S', ariaLabel: 'Roman compact script (S R G M P D N)' },
];

/**
 * Top studio header with Brand, Auto-save badge, active Segmented Script Toggle,
 * accessible Undo/Redo/Shortcuts/New controls, and plugin toolbar slots for M4:
 * - `#header-slot-left` (`group: 'left'`)
 * - `#header-slot-center` (`group: 'center'`, e.g. `builtin-tanpura`)
 * - `#header-slot-right` (`group: 'right'`, e.g. `builtin-file-io`, `builtin-pdf`)
 */
export class StudioHeader {
  readonly element: HTMLElement;
  readonly slotLeft: HTMLElement;
  readonly slotCenter: HTMLElement;
  readonly slotRight: HTMLElement;

  private readonly statusBadge: HTMLElement;
  private readonly statusText: HTMLElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly scriptButtons = new Map<ScriptMode, HTMLButtonElement>();
  private readonly ui: UIExtensionRegistry;
  private slotCleanups: Array<() => void> = [];

  constructor(options: StudioHeaderOptions) {
    this.ui = options.ui;

    const brand = el('div', {
      className: 'brand',
      children: [
        el('div', {
          className: 'brand-mark',
          lang: 'hi',
          text: 'सा',
          attrs: { 'aria-hidden': 'true' },
        }),
        el('div', {
          className: 'brand-text',
          children: [
            el('span', { className: 'brand-title', text: 'Swarlipi Studio' }),
            el('span', { className: 'brand-subtitle', text: 'Bhatkhande Notation Studio' }),
          ],
        }),
      ],
    });

    this.statusText = el('span', { text: 'Auto-saved' });
    this.statusBadge = el('span', {
      id: 'autoSaveBadge',
      className: 'status-badge',
      dataset: { state: 'saved' },
      attrs: { role: 'status', 'aria-live': 'polite' },
      children: [this.statusText],
    });

    this.slotLeft = el('div', {
      id: 'header-slot-left',
      className: 'header-group',
      dataset: { slot: 'toolbar-left' },
    });

    this.slotCenter = el('div', {
      id: 'header-slot-center',
      className: 'header-group',
      dataset: { slot: 'toolbar-center' },
    });

    this.slotRight = el('div', {
      id: 'header-slot-right',
      className: 'header-group',
      dataset: { slot: 'toolbar-right' },
    });

    const scriptToggle = el('div', {
      id: 'scriptToggle',
      className: 'segmented-control',
      attrs: { role: 'group', 'aria-label': 'Notation script' },
    });

    for (const opt of SCRIPT_OPTIONS) {
      const btn = el('button', {
        type: 'button',
        text: opt.label,
        lang: opt.mode === 'deva' ? 'hi' : 'en',
        dataset: { script: opt.mode },
        attrs: {
          'aria-label': opt.ariaLabel,
          'aria-pressed': opt.mode === 'deva' ? 'true' : 'false',
        },
        on: { click: () => options.onScriptChange(opt.mode) },
      });
      this.scriptButtons.set(opt.mode, btn);
      scriptToggle.appendChild(btn);
    }

    this.undoBtn = el('button', {
      id: 'btnUndo',
      type: 'button',
      className: 'btn btn-header btn-icon',
      title: 'Undo (Ctrl+Z)',
      disabled: true,
      attrs: { 'aria-label': 'Undo' },
      on: { click: () => options.onUndo() },
      children: [icon('undo', { size: 16 })],
    });

    this.redoBtn = el('button', {
      id: 'btnRedo',
      type: 'button',
      className: 'btn btn-header btn-icon',
      title: 'Redo (Ctrl+Shift+Z / Ctrl+Y)',
      disabled: true,
      attrs: { 'aria-label': 'Redo' },
      on: { click: () => options.onRedo() },
      children: [icon('redo', { size: 16 })],
    });

    const shortcutsBtn = el('button', {
      id: 'btnShortcuts',
      type: 'button',
      className: 'btn btn-header btn-icon',
      title: 'Keyboard shortcuts',
      attrs: { 'aria-label': 'Keyboard shortcuts' },
      on: { click: () => options.onOpenShortcuts() },
      children: [icon('keyboard', { size: 16 })],
    });

    const newBtn = el('button', {
      id: 'btnNew',
      type: 'button',
      className: 'btn btn-header',
      title: 'Create new blank composition',
      attrs: { 'aria-label': 'New composition' },
      on: { click: () => options.onNewSheet() },
      children: [icon('docNew', { size: 15 }), 'New'],
    });

    const inner = el('div', {
      className: 'studio-header-inner',
      children: [
        el('div', {
          className: 'header-group',
          children: [brand, this.statusBadge, this.slotLeft],
        }),
        el('div', {
          className: 'header-group',
          children: [
            scriptToggle,
            this.slotCenter,
            el('span', { className: 'header-divider', attrs: { 'aria-hidden': 'true' } }),
            this.undoBtn,
            this.redoBtn,
            shortcutsBtn,
            newBtn,
            this.slotRight,
          ],
        }),
      ],
    });

    this.element = el('header', {
      className: 'studio-header no-print',
      children: [inner],
    });
  }

  setScript(active: ScriptMode): void {
    for (const [mode, btn] of this.scriptButtons.entries()) {
      const isSelected = mode === active;
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.classList.toggle('active', isSelected);
    }
  }

  setHistoryState(canUndo: boolean, canRedo: boolean): void {
    this.undoBtn.disabled = !canUndo;
    this.redoBtn.disabled = !canRedo;
  }

  setStatus(state: 'saved' | 'saving' | 'error' | 'idle', label: string, detail?: string): void {
    const normalizedState = state === 'idle' ? 'saved' : state;
    this.statusBadge.dataset['state'] = normalizedState;
    this.statusText.textContent = label;
    if (detail) {
      this.statusBadge.title = detail;
    } else {
      this.statusBadge.removeAttribute('title');
    }
  }

  /** Mount all registered `ui.toolbar` plugin extensions into their matching group slots. */
  mountPluginSlots(): void {
    this.clearPluginSlots();
    const items = this.ui.toolbar.list();
    for (const item of items) {
      const target =
        item.group === 'left'
          ? this.slotLeft
          : item.group === 'center'
            ? this.slotCenter
            : this.slotRight;
      const mountBox = el('div', {
        className: 'toolbar-slot-item',
        dataset: { slotItemId: item.id },
      });
      target.appendChild(mountBox);
      const cleanup = item.render(mountBox);
      if (typeof cleanup === 'function') {
        this.slotCleanups.push(cleanup);
      }
    }
  }

  private clearPluginSlots(): void {
    for (const cleanup of this.slotCleanups) {
      cleanup();
    }
    this.slotCleanups = [];
    clearNode(this.slotLeft);
    clearNode(this.slotCenter);
    clearNode(this.slotRight);
  }

  dispose(): void {
    this.clearPluginSlots();
  }
}
