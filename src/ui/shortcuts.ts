import type { CommandRegistry } from '../core';
import type { CellController } from '../editor/cellController';
import { el } from './dom';
import type { ModalManager } from './modal';

export interface ShortcutsManagerOptions {
  commands: CommandRegistry;
  cellController: CellController;
  modal: ModalManager;
  onUndo: () => void;
  onRedo: () => void;
}

function eventToChord(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Mod');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  parts.push(key);
  return parts.join('+');
}

function isNativeTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return false;
}

/**
 * Global keyboard shortcut dispatcher bound to `CommandRegistry`:
 * - `Ctrl+Shift+Z` / `Cmd+Shift+Z` and `Ctrl+Y` / `Cmd+Y` ALWAYS trigger app Redo (fixes Bug #3!)
 * - `Ctrl+Z` / `Cmd+Z` inside a dirty editable cell or text input lets native undo handle typing (fixes Bug #3 & A11!)
 * - Dispatches plugin-registered chords (e.g. `Alt+T`, `Mod+S`, etc.) cleanly
 */
export function attachGlobalShortcuts(options: ShortcutsManagerOptions): () => void {
  const handler = (e: KeyboardEvent) => {
    if (options.modal.isOpen()) {
      return;
    }
    const keyLower = e.key.toLowerCase();
    const hasMod = e.ctrlKey || e.metaKey;

    // App Redo: Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y / Cmd+Y
    if (hasMod && ((keyLower === 'z' && e.shiftKey) || (keyLower === 'y' && !e.shiftKey))) {
      if (isNativeTextInput(e.target)) {
        return;
      }
      e.preventDefault();
      options.onRedo();
      return;
    }

    // App Undo: Ctrl+Z / Cmd+Z (without Shift)
    if (hasMod && keyLower === 'z' && !e.shiftKey) {
      if (isNativeTextInput(e.target)) {
        return;
      }
      // Cell-local Undo safety: if user has uncommitted typing inside a focused cell,
      // let native browser undo revert those keystrokes instead of wiping committed edits!
      const activeEl =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const isEditable =
        activeEl !== null &&
        (activeEl.isContentEditable || activeEl.getAttribute('contenteditable') === 'true');
      if (isEditable && options.cellController.isCellDirty(activeEl)) {
        return;
      }
      e.preventDefault();
      options.onUndo();
      return;
    }

    // Dynamic CommandRegistry lookup (e.g. Alt+T for Tanpura, Mod+S for Save, etc.)
    const chord = eventToChord(e);
    const cmd = options.commands.findByKeybinding(chord);
    if (cmd) {
      e.preventDefault();
      options.commands.execute(cmd.id);
      return;
    }

    // Fallback check for Alt+letter using e.code / e.key lowercase
    if (e.altKey && !hasMod && e.key.length === 1) {
      const altChord = `Alt+${e.key.toUpperCase()}`;
      const altCmd = options.commands.findByKeybinding(altChord);
      if (altCmd) {
        e.preventDefault();
        options.commands.execute(altCmd.id);
      }
    }
  };

  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}

/** Open the accurate Keyboard Shortcuts help dialog. */
export function openShortcutsModal(modal: ModalManager, commands: CommandRegistry): void {
  const rows: Array<[string, string]> = [
    [
      'Tab / Shift+Tab',
      'Move beat-to-beat along the same metered row (Swara or Lyric), skipping buttons',
    ],
    ['ArrowLeft / ArrowRight', 'Move to previous / next beat when caret is at cell boundary'],
    ['ArrowUp / ArrowDown', 'Switch cleanly between Swara and Lyric rows of the same beat'],
    ['Enter', 'Blocked in single-line cells to preserve clean Bhatkhande grid alignment'],
    ['Ctrl/Cmd + Z', 'Undo last keystroke inside a dirty cell; otherwise Undo composition history'],
    ['Ctrl/Cmd + Shift + Z', 'Redo composition change'],
    ['Ctrl/Cmd + Y', 'Redo composition change'],
    ['Esc', 'Close active dialog'],
  ];

  for (const cmd of commands.list()) {
    if (cmd.keybinding) {
      const formatted = cmd.keybinding.replace(/^Mod\+/i, 'Ctrl/Cmd + ');
      rows.push([formatted, cmd.label]);
    }
  }

  const listEl = el('div', {
    className: 'shortcuts-list',
    children: rows.flatMap(([chord, desc]) => [
      el('kbd', { className: 'kbd', text: chord }),
      el('span', { text: desc }),
    ]),
  });

  modal.open({
    id: 'shortcutsModal',
    title: 'Keyboard Shortcuts',
    body: listEl,
    actions: [{ label: 'Close', variant: 'primary' }],
  });
}
