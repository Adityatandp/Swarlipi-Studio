import type { MetaSwaraKey, OctaveOffset, SelectionService, SwaraAlteration } from '../core';

export interface ActiveCellDescriptor {
  sectionId: string;
  rowId: string;
  beatIndex: number;
  field: 'swaras' | 'lyric';
  mode: 'metered' | 'freeform' | 'meta';
  metaKey?: MetaSwaraKey;
  el: HTMLElement;
}

export interface PendingModifiers {
  alteration: SwaraAlteration;
  octave: OctaveOffset;
}

export function createEmptyPendingModifiers(): PendingModifiers {
  return { alteration: 'shuddha', octave: 0 };
}

export function hasPendingModifiers(mods: PendingModifiers): boolean {
  return mods.alteration !== 'shuddha' || mods.octave !== 0;
}

/**
 * Centralized, safe Selection & Pending-Modifier service.
 * - Verifies `el.isConnected` before every DOM mutation.
 * - Enforces full Range containment (BOTH `startContainer` AND `endContainer`) — fixes Bug #5.
 * - Clears `typingModifierSpan` on `selectionchange`, `focus`, `blur`, and `render()` — fixes Bug #2 & A10.
 * - Clears pending modifiers whenever focus leaves swara cells (prevents leak from lyric cells — fixes A4).
 * - Preserves saved selection across keypad `pointerdown` events — fixes A9.
 */
export class EditorSelectionService implements SelectionService {
  private activeCell: ActiveCellDescriptor | null = null;
  private savedRange: Range | null = null;
  private pending: PendingModifiers = createEmptyPendingModifiers();
  private typingSpan: HTMLSpanElement | null = null;
  private composing = false;
  private readonly listeners = new Set<() => void>();
  private readonly handleSelectionChangeBound: () => void;

  constructor() {
    this.handleSelectionChangeBound = () => this.onSelectionChange();
    document.addEventListener('selectionchange', this.handleSelectionChangeBound);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(): void {
    for (const listener of Array.from(this.listeners)) {
      listener();
    }
  }

  getActiveCell(): {
    sectionId: string;
    rowId: string;
    beatIndex: number;
    field: 'swaras' | 'lyric';
  } | null {
    if (!this.activeCell || !this.activeCell.el.isConnected) {
      return null;
    }
    return {
      sectionId: this.activeCell.sectionId,
      rowId: this.activeCell.rowId,
      beatIndex: this.activeCell.beatIndex,
      field: this.activeCell.field,
    };
  }

  getActiveDescriptor(): ActiveCellDescriptor | null {
    if (!this.activeCell || !this.activeCell.el.isConnected) {
      return null;
    }
    return this.activeCell;
  }

  getStoredActiveDescriptor(): ActiveCellDescriptor | null {
    return this.activeCell;
  }

  getActiveSwaraElement(): HTMLElement | null {
    const desc = this.getActiveDescriptor();
    if (!desc || desc.field !== 'swaras') {
      return null;
    }
    return desc.el;
  }

  setActiveCell(cell: ActiveCellDescriptor | null): void {
    const prevEl = this.activeCell?.el;
    this.activeCell = cell;

    if (!cell || cell.el !== prevEl) {
      this.typingSpan = null;
      this.composing = false;
      this.savedRange = null;
    }

    // Switching away from a swara cell clears pending modifiers so they can never leak (fixes A4).
    if (!cell || cell.field !== 'swaras') {
      this.pending = createEmptyPendingModifiers();
    }

    this.emitChange();
  }

  clearSelection(): void {
    this.activeCell = null;
    this.savedRange = null;
    this.typingSpan = null;
    this.composing = false;
    this.pending = createEmptyPendingModifiers();
    this.emitChange();
  }

  /** Reset transient DOM pointers across full grid re-renders (fixes Bug #2 & A10). */
  resetForRender(): void {
    this.typingSpan = null;
    this.composing = false;
    this.savedRange = null;
  }

  rebindActiveElement(el: HTMLElement | null): void {
    if (!this.activeCell) {
      return;
    }
    if (!el) {
      this.activeCell = null;
      this.savedRange = null;
      this.typingSpan = null;
      return;
    }
    this.activeCell = { ...this.activeCell, el };
  }

  getPendingModifiers(): PendingModifiers {
    return { ...this.pending };
  }

  hasPending(): boolean {
    return hasPendingModifiers(this.pending);
  }

  clearPendingModifiers(): void {
    if (hasPendingModifiers(this.pending)) {
      this.pending = createEmptyPendingModifiers();
      this.typingSpan = null;
      this.emitChange();
    }
  }

  togglePendingAlteration(alteration: Exclude<SwaraAlteration, 'shuddha'>): boolean {
    if (!this.getActiveSwaraElement()) {
      this.clearPendingModifiers();
      return false;
    }
    this.pending = {
      ...this.pending,
      alteration: this.pending.alteration === alteration ? 'shuddha' : alteration,
    };
    this.typingSpan = null;
    this.emitChange();
    return true;
  }

  togglePendingOctave(octave: Exclude<OctaveOffset, 0>): boolean {
    if (!this.getActiveSwaraElement()) {
      this.clearPendingModifiers();
      return false;
    }
    this.pending = {
      ...this.pending,
      octave: this.pending.octave === octave ? 0 : octave,
    };
    this.typingSpan = null;
    this.emitChange();
    return true;
  }

  getTypingModifierSpan(): HTMLSpanElement | null {
    if (this.typingSpan && !this.typingSpan.isConnected) {
      this.typingSpan = null;
    }
    return this.typingSpan;
  }

  setTypingModifierSpan(span: HTMLSpanElement | null): void {
    this.typingSpan = span;
  }

  isComposing(): boolean {
    return this.composing;
  }

  setComposing(value: boolean): void {
    this.composing = value;
  }

  /**
   * Return the active `Range` ONLY if BOTH `startContainer` AND `endContainer`
   * reside inside `container` (fixes Bug #5).
   */
  getContainedRange(container: HTMLElement): Range | null {
    if (!container.isConnected) {
      return null;
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      return null;
    }
    const range = sel.getRangeAt(0);
    if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) {
      return null;
    }
    return range;
  }

  /** Save current caret/selection range on keypad `pointerdown` before focus moves (fixes A9). */
  rememberSwaraSelection(): void {
    const swaraEl = this.getActiveSwaraElement();
    if (!swaraEl) {
      this.savedRange = null;
      return;
    }
    const range = this.getContainedRange(swaraEl);
    this.savedRange = range ? range.cloneRange() : null;
  }

  /** Restore a saved selection inside the active swara cell (or return null if stale). */
  restoreSwaraSelection(): Range | null {
    const swaraEl = this.getActiveSwaraElement();
    if (!swaraEl) {
      return null;
    }
    const live = this.getContainedRange(swaraEl);
    if (live) {
      return live;
    }
    if (
      this.savedRange &&
      swaraEl.contains(this.savedRange.startContainer) &&
      swaraEl.contains(this.savedRange.endContainer)
    ) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(this.savedRange);
        return this.savedRange;
      }
    }
    return null;
  }

  getSavedRange(): Range | null {
    return this.savedRange;
  }

  clearSavedRange(): void {
    this.savedRange = null;
  }

  /** Place caret strictly at the end of a node's innermost text node (fixes Bug #2). */
  placeCaretAtEnd(node: Node): void {
    const sel = window.getSelection();
    if (!sel) {
      return;
    }
    const range = document.createRange();
    if (node.nodeType === Node.TEXT_NODE) {
      const len = node.nodeValue?.length ?? 0;
      range.setStart(node, len);
      range.collapse(true);
    } else if (
      node.firstChild &&
      node.firstChild.nodeType === Node.TEXT_NODE &&
      node.childNodes.length === 1
    ) {
      const textNode = node.firstChild;
      const len = textNode.nodeValue?.length ?? 0;
      range.setStart(textNode, len);
      range.collapse(true);
    } else {
      range.selectNodeContents(node);
      range.collapse(false);
    }
    sel.removeAllRanges();
    sel.addRange(range);
  }

  placeCaretAfter(node: Node): void {
    const sel = window.getSelection();
    if (!sel || !node.parentNode) {
      return;
    }
    const range = document.createRange();
    if (node.nextSibling && node.nextSibling.nodeType === Node.TEXT_NODE) {
      range.setStart(node.nextSibling, 0);
      range.collapse(true);
    } else {
      range.setStartAfter(node);
      range.collapse(true);
    }
    sel.removeAllRanges();
    sel.addRange(range);
  }

  focusCell(sectionId: string, rowId: string, beatIndex: number, field: 'swaras' | 'lyric'): void {
    const selector = `[data-section-id="${CSS.escape(sectionId)}"][data-row-id="${CSS.escape(rowId)}"][data-beat-index="${beatIndex}"][data-field="${field}"]`;
    const target = document.querySelector<HTMLElement>(selector);
    if (target) {
      target.focus();
    }
  }

  dispose(): void {
    document.removeEventListener('selectionchange', this.handleSelectionChangeBound);
    this.listeners.clear();
  }

  private onSelectionChange(): void {
    if (!this.typingSpan) {
      return;
    }
    if (!this.typingSpan.isConnected) {
      this.typingSpan = null;
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      this.typingSpan = null;
      return;
    }
    const range = sel.getRangeAt(0);
    if (
      !this.typingSpan.contains(range.startContainer) ||
      !this.typingSpan.contains(range.endContainer)
    ) {
      this.typingSpan = null;
    }
  }
}
