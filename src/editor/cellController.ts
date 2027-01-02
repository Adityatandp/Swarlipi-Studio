import {
  astToUnicodeText,
  createId,
  createNoteNode,
  getAlterationHint,
  inferPitchFromText,
  normalizeAst,
  toggleAlteration,
  toggleOctave,
  type AvartanNode,
  type CrossBeatMeend,
  type DocumentStore,
  type LyricInlineSpan,
  type MetaSwaraAstKey,
  type OctaveOffset,
  type OrnamentId,
  type ScriptMode,
  type SwaraAlteration,
  type SwaraInline,
  type SwarlipiDocument,
  type ToastKind,
} from '../core';
import { createNoteElement, renderAstFragment, renderAstToContainer } from './astRenderer';
import { domToAst, sanitizeLyricText } from './domToAst';
import { parseLyricDom, renderLyricToContainer } from './lyricInline';
import type { ActiveCellDescriptor, EditorSelectionService, PendingModifiers } from './selection';

export interface CellControllerDeps {
  store: DocumentStore;
  selection: EditorSelectionService;
  toast: (message: string, kind?: ToastKind) => void;
  getRoot: () => HTMLElement | null;
}

const PUNCT_OR_SPACE_RE = /^[\s,;:|()[\]{}\-–ऽ]+$/u;
const LEADING_TOKEN_SPLIT_RE = /^([^\s,;:|()[\]{}\-–ऽ]+)([\s\S]*)$/u;

function isEditableCharBoundaryAtStart(el: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return true;
  const range = sel.getRangeAt(0);
  if (!range.collapsed) return false;
  if (!el.contains(range.startContainer)) return true;

  const pre = document.createRange();
  pre.selectNodeContents(el);
  pre.setEnd(range.startContainer, range.startOffset);
  return pre.toString().length === 0;
}

function isEditableCharBoundaryAtEnd(el: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return true;
  const range = sel.getRangeAt(0);
  if (!range.collapsed) return false;
  if (!el.contains(range.endContainer)) return true;

  const post = document.createRange();
  post.selectNodeContents(el);
  post.setStart(range.endContainer, range.endOffset);
  return post.toString().length === 0;
}

function placeCaretAtNodeOffset(node: Node, offset: number): void {
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.setStart(node, Math.max(0, offset));
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

/**
 * Editing engine for all swara, lyric, and freeform Alaap editable cells.
 * Handles modifier application, multi-char Roman typing, synchronous IME composition,
 * paste sanitization, Enter blocking, row-locked navigation, and cell-local undo safety.
 */
export class CellController {
  private readonly store: DocumentStore;
  private readonly selection: EditorSelectionService;
  private readonly toast: (message: string, kind?: ToastKind) => void;
  private readonly getRoot: () => HTMLElement | null;

  private dirtyCell: ActiveCellDescriptor | null = null;
  private pendingMeendStart: {
    sectionId: string;
    rowId: string;
    beatIndex: number;
    field: 'swaras' | 'lyric';
  } | null = null;
  private pendingGroupStart: {
    sectionId: string;
    rowId: string;
    beatIndex: number;
    field: 'swaras' | 'lyric';
  } | null = null;

  private readonly crossBeatListeners = new Set<() => void>();

  constructor(deps: CellControllerDeps) {
    this.store = deps.store;
    this.selection = deps.selection;
    this.toast = deps.toast;
    this.getRoot = deps.getRoot;
  }

  onCrossBeatChange(listener: () => void): () => void {
    this.crossBeatListeners.add(listener);
    return () => {
      this.crossBeatListeners.delete(listener);
    };
  }

  private notifyCrossBeatChange(): void {
    for (const listener of this.crossBeatListeners) {
      listener();
    }
  }

  isCellDirty(el?: HTMLElement | null): boolean {
    if (!this.dirtyCell || !this.dirtyCell.el.isConnected) {
      return false;
    }
    if (!el) {
      return true;
    }
    return this.dirtyCell.el === el;
  }

  isCrossGroupArmed(): boolean {
    return this.pendingGroupStart !== null;
  }

  isCrossMeendArmed(): boolean {
    return this.pendingMeendStart !== null;
  }

  resetTransientState(): void {
    this.dirtyCell = null;
    const hadPending = this.pendingMeendStart !== null || this.pendingGroupStart !== null;
    this.pendingMeendStart = null;
    this.pendingGroupStart = null;
    this.selection.resetForRender();
    if (hadPending) {
      this.notifyCrossBeatChange();
    }
  }

  /** Reattach activeCell.el after a grid DOM rebuild, or clear it if the cell was removed. */
  rebindActiveCell(root?: HTMLElement | null): void {
    const active = this.selection.getStoredActiveDescriptor();
    if (!active || active.mode === 'meta' || active.el.isConnected) {
      return;
    }
    const scope = root ?? this.getRoot() ?? document;
    const selector = `[data-section-id="${CSS.escape(active.sectionId)}"][data-row-id="${CSS.escape(active.rowId)}"][data-beat-index="${active.beatIndex}"][data-field="${active.field}"]`;
    const match = scope.querySelector<HTMLElement>(selector);
    this.selection.rebindActiveElement(match);
  }

  getPendingMeendStart(): { sectionId: string; rowId: string; beatIndex: number } | null {
    return this.pendingMeendStart;
  }

  clearPendingMeendStart(): void {
    if (this.pendingMeendStart !== null) {
      this.pendingMeendStart = null;
      this.notifyCrossBeatChange();
    }
  }

  /** Attach all editing & navigation listeners to a contentEditable cell. */
  bindCell(cellEl: HTMLElement, desc: Omit<ActiveCellDescriptor, 'el'>): void {
    const fullDesc: ActiveCellDescriptor = { ...desc, el: cellEl };

    cellEl.addEventListener('focus', () => {
      this.selection.setComposing(false);
      this.selection.setTypingModifierSpan(null);
      this.selection.setActiveCell(fullDesc);
      cellEl.closest('.beat-cell')?.classList.add('selected');
      if (fullDesc.mode === 'freeform' || fullDesc.mode === 'meta') {
        cellEl.classList.add('selected');
      }
    });

    cellEl.addEventListener('blur', () => {
      this.selection.setComposing(false);
      this.selection.setTypingModifierSpan(null);
      cellEl.closest('.beat-cell')?.classList.remove('selected');
      if (fullDesc.mode === 'freeform' || fullDesc.mode === 'meta') {
        cellEl.classList.remove('selected');
      }
      this.commitCell(fullDesc, 'push');
    });

    cellEl.addEventListener('keydown', (e) => this.handleKeydown(e, fullDesc));

    cellEl.addEventListener('beforeinput', (e) => this.handleBeforeInput(e, fullDesc));

    cellEl.addEventListener('compositionstart', () => {
      this.selection.setComposing(true);
      this.selection.setTypingModifierSpan(null);
    });

    cellEl.addEventListener('compositionend', (e) => this.handleCompositionEnd(e, fullDesc));

    cellEl.addEventListener('compositioncancel', () => {
      // Always reset composing immediately so input is never permanently locked (fixes A10).
      this.selection.setComposing(false);
      this.selection.setTypingModifierSpan(null);
    });

    cellEl.addEventListener('paste', (e) => this.handlePaste(e, fullDesc));

    cellEl.addEventListener('input', () => {
      this.dirtyCell = fullDesc;
      this.syncCellToStore(fullDesc, 'none');
    });
  }

  /** Commit any currently dirty editable cell to Undo history (e.g. before toolbar Undo). */
  commitDirtyCell(): boolean {
    if (!this.dirtyCell || !this.dirtyCell.el.isConnected) {
      this.dirtyCell = null;
      return false;
    }
    const target = this.dirtyCell;
    this.dirtyCell = null;
    this.commitCell(target, 'push');
    return true;
  }

  private commitCell(desc: ActiveCellDescriptor, history: 'push' | 'none'): void {
    if (!desc.el.isConnected) {
      return;
    }
    if (this.dirtyCell && this.dirtyCell.el === desc.el) {
      this.dirtyCell = null;
    }
    this.syncCellToStore(desc, history);
  }

  private syncCellToStore(desc: ActiveCellDescriptor, history: 'push' | 'none'): void {
    if (!desc.el.isConnected) {
      return;
    }

    if (desc.field === 'lyric') {
      if (desc.mode === 'metered') {
        const parsed = parseLyricDom(desc.el);
        const sanitized = sanitizeLyricText(parsed.lyric);
        const nextSpans =
          parsed.lyricSpans && sanitized.length === parsed.lyric.length
            ? parsed.lyricSpans
            : undefined;
        this.store.dispatch(
          (doc) =>
            this.updateCellInDoc(doc, desc, (cell) => ({
              ...cell,
              lyric: sanitized,
              lyricSpans: nextSpans,
            })),
          { history, reason: history === 'push' ? 'cell:commit' : 'cell:input' },
        );
        return;
      }
      const sanitized = sanitizeLyricText(desc.el.textContent ?? '');
      this.store.dispatch(
        (doc) => this.updateCellInDoc(doc, desc, (cell) => ({ ...cell, lyric: sanitized })),
        { history, reason: history === 'push' ? 'cell:commit' : 'cell:input' },
      );
      return;
    }

    const ast = domToAst(desc.el);
    this.store.dispatch(
      (doc) => this.updateCellInDoc(doc, desc, (cell) => ({ ...cell, swaras: ast })),
      { history, reason: history === 'push' ? 'cell:commit' : 'cell:input' },
    );
  }

  private updateCellInDoc(
    doc: SwarlipiDocument,
    desc: ActiveCellDescriptor,
    updater: (cell: { swaras: SwaraInline[]; lyric: string; lyricSpans?: LyricInlineSpan[] }) => {
      swaras: SwaraInline[];
      lyric: string;
      lyricSpans?: LyricInlineSpan[];
    },
  ): SwarlipiDocument {
    if (desc.mode === 'meta' && desc.metaKey) {
      const astKey = `${desc.metaKey}Ast` as MetaSwaraAstKey;
      const currentAst = doc.meta[astKey] ?? [];
      const currentText = doc.meta[desc.metaKey] ?? '';
      const updated = updater({ swaras: currentAst, lyric: currentText });
      const plainText = (
        updated.swaras.length > 0
          ? astToUnicodeText(updated.swaras, doc.script)
          : (desc.el.textContent ?? '')
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (
        JSON.stringify(updated.swaras) === JSON.stringify(currentAst) &&
        plainText === currentText
      ) {
        return doc;
      }
      if (updated.swaras.length > 0) {
        doc.meta[astKey] = updated.swaras;
      } else {
        delete doc.meta[astKey];
      }
      doc.meta[desc.metaKey] = plainText;
      doc.meta.updatedAt = new Date().toISOString();
      return doc;
    }

    const section = doc.sections.find((s) => s.id === desc.sectionId);
    if (!section) return doc;

    if (desc.mode === 'freeform') {
      const line = section.freeformLines?.find((l) => l.id === desc.rowId);
      if (!line) return doc;
      const updated = updater({ swaras: line.swaras, lyric: line.lyric });
      if (
        updated.lyric === line.lyric &&
        JSON.stringify(updated.swaras) === JSON.stringify(line.swaras)
      ) {
        return doc;
      }
      line.swaras = updated.swaras;
      line.lyric = updated.lyric;
      doc.meta.updatedAt = new Date().toISOString();
      return doc;
    }

    const av = section.avartans.find((a) => a.id === desc.rowId);
    const beat = av?.beats[desc.beatIndex];
    if (!beat) return doc;
    const updated = updater({
      swaras: beat.swaras,
      lyric: beat.lyric,
      lyricSpans: beat.lyricSpans,
    });
    if (
      updated.lyric === beat.lyric &&
      JSON.stringify(updated.lyricSpans ?? null) === JSON.stringify(beat.lyricSpans ?? null) &&
      JSON.stringify(updated.swaras) === JSON.stringify(beat.swaras)
    ) {
      return doc;
    }
    beat.swaras = updated.swaras;
    beat.lyric = updated.lyric;
    if (updated.lyricSpans && updated.lyricSpans.length > 0) {
      beat.lyricSpans = updated.lyricSpans;
    } else {
      delete beat.lyricSpans;
    }
    doc.meta.updatedAt = new Date().toISOString();
    return doc;
  }

  private handleKeydown(e: KeyboardEvent, desc: ActiveCellDescriptor): void {
    // Block Enter in single-line cells so browsers never inject <div>/<br> (fixes A11).
    if (e.key === 'Enter') {
      e.preventDefault();
      return;
    }

    if (desc.mode === 'freeform' || desc.mode === 'meta') {
      return;
    }

    // Row-locked ArrowUp / ArrowDown: hop between Swara and Lyric of the same beat.
    if (e.key === 'ArrowDown' && desc.field === 'swaras') {
      const target = this.findBeatCell(desc.sectionId, desc.rowId, desc.beatIndex, 'lyric');
      if (target) {
        e.preventDefault();
        target.focus();
      }
      return;
    }
    if (e.key === 'ArrowUp' && desc.field === 'lyric') {
      const target = this.findBeatCell(desc.sectionId, desc.rowId, desc.beatIndex, 'swaras');
      if (target) {
        e.preventDefault();
        target.focus();
      }
      return;
    }

    // Row-locked ArrowLeft / ArrowRight when at boundary (or empty cell).
    if (e.key === 'ArrowRight' && isEditableCharBoundaryAtEnd(desc.el)) {
      const next = this.findAdjacentInSameRow(desc, 1);
      if (next) {
        e.preventDefault();
        next.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft' && isEditableCharBoundaryAtStart(desc.el)) {
      const prev = this.findAdjacentInSameRow(desc, -1);
      if (prev) {
        e.preventDefault();
        prev.focus();
      }
      return;
    }

    // Clean Tab / Shift+Tab navigation along the SAME row (skips delete/action buttons).
    if (e.key === 'Tab') {
      const dir = e.shiftKey ? -1 : 1;
      const target = this.findAdjacentInSameRow(desc, dir);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    }
  }

  private findBeatCell(
    sectionId: string,
    rowId: string,
    beatIndex: number,
    field: 'swaras' | 'lyric',
  ): HTMLElement | null {
    const scope = this.getRoot() ?? document;
    const selector = `[data-section-id="${CSS.escape(sectionId)}"][data-row-id="${CSS.escape(rowId)}"][data-beat-index="${beatIndex}"][data-field="${field}"]`;
    return scope.querySelector<HTMLElement>(selector);
  }

  private findAdjacentInSameRow(desc: ActiveCellDescriptor, delta: 1 | -1): HTMLElement | null {
    const scope = this.getRoot() ?? document;
    const selector = `[data-section-id="${CSS.escape(desc.sectionId)}"][data-row-id="${CSS.escape(desc.rowId)}"][data-field="${desc.field}"][contenteditable="true"]`;
    const all = Array.from(scope.querySelectorAll<HTMLElement>(selector)).filter((el) => {
      if (el.closest('.freeform-line')) return false;
      if (desc.mode === 'metered' && !el.closest('.avartan-grid')) return false;
      return true;
    });
    const idx = all.indexOf(desc.el);
    if (idx === -1) return null;
    return all[idx + delta] ?? null;
  }

  private handleBeforeInput(e: InputEvent, desc: ActiveCellDescriptor): void {
    // Block paragraph/line breaks at beforeinput level too (fixes A11).
    if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
      e.preventDefault();
      return;
    }

    if (this.selection.isComposing() || e.isComposing) {
      return;
    }

    if (e.inputType !== 'insertText' || !e.data) {
      return;
    }

    const activeTypingSpan = this.selection.getTypingModifierSpan();
    const pending = this.selection.getPendingModifiers();
    const hasPending =
      desc.field === 'swaras' && (pending.alteration !== 'shuddha' || pending.octave !== 0);

    // Prevent Chromium from pulling keyboard text typed directly before/after a span
    // (like .swara-group or .swara-meend) back inside the span in BOTH swara and lyric cells.
    if (!hasPending && !(activeTypingSpan && desc.el.contains(activeTypingSpan))) {
      const boundaryRange = this.selection.getContainedRange(desc.el);
      if (boundaryRange && boundaryRange.collapsed && boundaryRange.startContainer === desc.el) {
        const beforeNode =
          boundaryRange.startOffset > 0
            ? (desc.el.childNodes[boundaryRange.startOffset - 1] ?? null)
            : null;
        const afterNode = desc.el.childNodes[boundaryRange.startOffset] ?? null;
        const isWrapSpan = (node: Node | null | undefined): boolean =>
          node instanceof HTMLSpanElement &&
          (node.classList.contains('swara-group') ||
            node.classList.contains('swara-meend') ||
            node.classList.contains('swara-ornament') ||
            node.classList.contains('swara-note') ||
            node.classList.contains('swara-kan') ||
            node.classList.contains('swara-rest'));
        if (isWrapSpan(beforeNode) || isWrapSpan(afterNode)) {
          e.preventDefault();
          const textNode = document.createTextNode(e.data.replace(/\u00a0/g, ' '));
          desc.el.insertBefore(textNode, afterNode);
          placeCaretAtNodeOffset(textNode, textNode.nodeValue?.length ?? 0);
          this.markDirtyAndSync(desc);
          return;
        }
      }
    }

    if (desc.field !== 'swaras') {
      return;
    }

    // Continuing multi-character Roman swara typing inside a single flat modifier span (fixes Bug #2).
    if (activeTypingSpan && desc.el.contains(activeTypingSpan)) {
      if (PUNCT_OR_SPACE_RE.test(e.data)) {
        e.preventDefault();
        this.selection.setTypingModifierSpan(null);
        this.selection.clearPendingModifiers();
        const textNode = document.createTextNode(e.data.replace(/\u00a0/g, ' '));
        activeTypingSpan.parentNode?.insertBefore(textNode, activeTypingSpan.nextSibling);
        placeCaretAtNodeOffset(textNode, textNode.nodeValue?.length ?? 0);
        this.markDirtyAndSync(desc);
        return;
      }

      const match = LEADING_TOKEN_SPLIT_RE.exec(e.data);
      const tokenPart = match?.[1] ?? '';
      const trailingPart = match?.[2] ?? '';

      if (tokenPart) {
        e.preventDefault();
        const singleText = this.ensureSingleTextNode(activeTypingSpan);
        singleText.nodeValue = (singleText.nodeValue ?? '') + tokenPart;
        if (trailingPart) {
          this.selection.setTypingModifierSpan(null);
          this.selection.clearPendingModifiers();
          const trailNode = document.createTextNode(trailingPart.replace(/\u00a0/g, ' '));
          activeTypingSpan.parentNode?.insertBefore(trailNode, activeTypingSpan.nextSibling);
          placeCaretAtNodeOffset(trailNode, trailNode.nodeValue?.length ?? 0);
        } else {
          this.selection.placeCaretAtEnd(singleText);
        }
        this.maybeWarnAlteration(
          singleText.nodeValue ?? '',
          (activeTypingSpan.dataset['alteration'] as SwaraAlteration | undefined) ?? 'shuddha',
        );
        this.markDirtyAndSync(desc);
      }
      return;
    }

    // Starting a brand-new note with pending modifiers.
    if (!hasPending) {
      return;
    }

    if (PUNCT_OR_SPACE_RE.test(e.data)) {
      // Do not wrap standalone punctuation or whitespace in a modifier span (fixes A18).
      return;
    }

    const range = this.selection.getContainedRange(desc.el);
    if (!range) {
      return;
    }

    const match = LEADING_TOKEN_SPLIT_RE.exec(e.data);
    const tokenPart = match?.[1] ?? e.data;
    const trailingPart = match?.[2] ?? '';

    e.preventDefault();
    range.deleteContents();

    const span = createNoteElement(tokenPart, pending.alteration, pending.octave);
    const frag = document.createDocumentFragment();
    frag.appendChild(span);

    let trailNode: Text | null = null;
    if (trailingPart) {
      trailNode = document.createTextNode(trailingPart.replace(/\u00a0/g, ' '));
      frag.appendChild(trailNode);
    }

    range.insertNode(frag);

    if (trailNode) {
      this.selection.clearPendingModifiers();
      this.selection.setTypingModifierSpan(null);
      placeCaretAtNodeOffset(trailNode, trailNode.nodeValue?.length ?? 0);
    } else {
      // Clear pending BEFORE storing typingSpan (clearPendingModifiers resets typingSpan).
      // Keeps caret strictly inside the single flat span's Text node so multi-char Roman never splits!
      this.selection.clearPendingModifiers();
      this.selection.setTypingModifierSpan(span);
      const singleText = this.ensureSingleTextNode(span);
      this.selection.placeCaretAtEnd(singleText);
    }

    this.maybeWarnAlteration(tokenPart, pending.alteration);
    this.markDirtyAndSync(desc);
  }

  /**
   * Synchronous `compositionend` handler (NO `setTimeout(..., 0)` — fixes A10!).
   * Immediately clears composing state and wraps composed text if pending modifiers were active.
   */
  private handleCompositionEnd(e: CompositionEvent, desc: ActiveCellDescriptor): void {
    this.selection.setComposing(false);

    if (desc.field !== 'swaras') {
      this.markDirtyAndSync(desc);
      return;
    }

    const pending = this.selection.getPendingModifiers();
    const hasPending = pending.alteration !== 'shuddha' || pending.octave !== 0;
    const composed = (e.data ?? '').replace(/\u00a0/g, ' ');

    if (!hasPending || !composed || PUNCT_OR_SPACE_RE.test(composed)) {
      this.selection.setTypingModifierSpan(null);
      this.markDirtyAndSync(desc);
      return;
    }

    const range = this.selection.getContainedRange(desc.el);
    if (!range) {
      this.selection.clearPendingModifiers();
      this.markDirtyAndSync(desc);
      return;
    }

    const match = LEADING_TOKEN_SPLIT_RE.exec(composed);
    const tokenPart = match?.[1] ?? composed;
    const trailingPart = match?.[2] ?? '';

    // Remove the just-inserted composed plain text immediately before the caret if present.
    if (
      range.collapsed &&
      range.startContainer.nodeType === Node.TEXT_NODE &&
      range.startOffset >= composed.length
    ) {
      const txt = range.startContainer as Text;
      const before = (txt.nodeValue ?? '')
        .slice(range.startOffset - composed.length, range.startOffset)
        .replace(/\u00a0/g, ' ');
      if (before === composed) {
        const delRange = document.createRange();
        delRange.setStart(txt, range.startOffset - composed.length);
        delRange.setEnd(txt, range.startOffset);
        delRange.deleteContents();
      }
    }

    const span = createNoteElement(tokenPart, pending.alteration, pending.octave);
    const frag = document.createDocumentFragment();
    frag.appendChild(span);

    let trailNode: Text | null = null;
    if (trailingPart) {
      trailNode = document.createTextNode(trailingPart);
      frag.appendChild(trailNode);
    }

    const liveRange = this.selection.getContainedRange(desc.el) ?? range;
    liveRange.insertNode(frag);

    this.selection.clearPendingModifiers();
    this.selection.setTypingModifierSpan(null);

    if (trailNode) {
      placeCaretAtNodeOffset(trailNode, trailNode.nodeValue?.length ?? 0);
    } else {
      this.selection.placeCaretAfter(span);
    }

    this.maybeWarnAlteration(tokenPart, pending.alteration);
    this.markDirtyAndSync(desc);
  }

  /** Strictly sanitize paste as plain text only (fixes Bug #8). */
  private handlePaste(e: ClipboardEvent, desc: ActiveCellDescriptor): void {
    e.preventDefault();
    const rawText = e.clipboardData?.getData('text/plain') ?? '';
    const sanitized = rawText.replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ');
    if (!sanitized) {
      return;
    }

    const range = this.selection.getContainedRange(desc.el);
    const textNode = document.createTextNode(sanitized);

    if (range) {
      range.deleteContents();
      range.insertNode(textNode);
      placeCaretAtNodeOffset(textNode, textNode.nodeValue?.length ?? 0);
    } else {
      desc.el.appendChild(textNode);
      placeCaretAtNodeOffset(textNode, textNode.nodeValue?.length ?? 0);
    }

    this.markDirtyAndSync(desc);
  }

  private ensureSingleTextNode(span: HTMLSpanElement): Text {
    if (span.childNodes.length === 1 && span.firstChild?.nodeType === Node.TEXT_NODE) {
      return span.firstChild as Text;
    }
    const existing = span.textContent ?? '';
    while (span.firstChild) {
      span.removeChild(span.firstChild);
    }
    const textNode = document.createTextNode(existing);
    span.appendChild(textNode);
    return textNode;
  }

  private markDirtyAndSync(desc: ActiveCellDescriptor): void {
    this.dirtyCell = desc;
    this.syncCellToStore(desc, 'none');
  }

  private maybeWarnAlteration(rawToken: string, alteration: SwaraAlteration): void {
    if (alteration === 'shuddha') return;
    const pitch = inferPitchFromText(rawToken);
    const hint = getAlterationHint(pitch, alteration);
    if (hint) {
      this.toast(hint, 'info');
    }
  }

  private requireActiveSwara(): ActiveCellDescriptor | null {
    const desc = this.selection.getActiveDescriptor();
    if (!desc || !desc.el.isConnected || desc.field !== 'swaras') {
      this.selection.clearPendingModifiers();
      this.toast('Select a swara cell first to apply notation.', 'warning');
      return null;
    }
    return desc;
  }

  /** Insert a swara syllable with NO spurious trailing space. */
  insertSwara(label: string): boolean {
    const desc = this.requireActiveSwara();
    if (!desc) return false;

    const pending = this.selection.getPendingModifiers();
    const hasPending = pending.alteration !== 'shuddha' || pending.octave !== 0;
    const node: Node = hasPending
      ? createNoteElement(label, pending.alteration, pending.octave)
      : document.createTextNode(label);

    this.insertNodeAtSelection(desc, node);
    if (hasPending) {
      this.maybeWarnAlteration(label, pending.alteration);
      this.selection.clearPendingModifiers();
    }
    this.selection.setTypingModifierSpan(null);
    this.commitCell(desc, 'push');
    return true;
  }

  /** Toggle vikrit alteration (`komal` / `tivra`) on selected notes or pending state. */
  applyAlteration(alteration: Exclude<SwaraAlteration, 'shuddha'>): boolean {
    const desc = this.requireActiveSwara();
    if (!desc) return false;

    const range = this.selection.restoreSwaraSelection();
    if (range && !range.collapsed) {
      this.applyModifierToSelection(desc, range, (node) => toggleAlteration(node, alteration));
      return true;
    }

    return this.selection.togglePendingAlteration(alteration);
  }

  /** Toggle octave register (`-2 | -1 | 1 | 2`) on selected notes or pending state. */
  applyOctave(octave: Exclude<OctaveOffset, 0>): boolean {
    const desc = this.requireActiveSwara();
    if (!desc) return false;

    const range = this.selection.restoreSwaraSelection();
    if (range && !range.collapsed) {
      this.applyModifierToSelection(desc, range, (node) => toggleOctave(node, octave));
      return true;
    }

    return this.selection.togglePendingOctave(octave);
  }

  private applyModifierToSelection(
    desc: ActiveCellDescriptor,
    range: Range,
    transform: (node: ReturnType<typeof createNoteNode>) => ReturnType<typeof createNoteNode>,
  ): void {
    // Capture selected text safely and convert into canonical flat NoteNodes (fixes Bug #6).
    const selectedText = range.toString().replace(/\u00a0/g, ' ');
    if (!selectedText.trim()) {
      return;
    }

    // Check if the selection maps cleanly onto a single existing .swara-note element.
    const existingSpan = this.findEnclosingSingleNoteSpan(desc.el, range);
    if (existingSpan) {
      const currentAlt =
        (existingSpan.dataset['alteration'] as SwaraAlteration | undefined) ?? 'shuddha';
      const currentOctRaw = Number(existingSpan.dataset['octave'] ?? '0');
      const currentOct: OctaveOffset =
        currentOctRaw === -2 || currentOctRaw === -1 || currentOctRaw === 1 || currentOctRaw === 2
          ? currentOctRaw
          : 0;
      const baseText = (existingSpan.textContent ?? '').replace(/\u00a0/g, ' ');
      const updated = transform(
        createNoteNode(baseText, { alteration: currentAlt, octave: currentOct }),
      );

      this.maybeWarnAlteration(baseText, updated.alteration);

      if (updated.alteration === 'shuddha' && updated.octave === 0) {
        const plain = document.createTextNode(baseText);
        existingSpan.replaceWith(plain);
        const sel = window.getSelection();
        if (sel) {
          const nextRange = document.createRange();
          nextRange.selectNodeContents(plain);
          sel.removeAllRanges();
          sel.addRange(nextRange);
        }
      } else {
        const nextSpan = createNoteElement(baseText, updated.alteration, updated.octave);
        existingSpan.replaceWith(nextSpan);
        const sel = window.getSelection();
        if (sel) {
          const nextRange = document.createRange();
          nextRange.selectNodeContents(nextSpan);
          sel.removeAllRanges();
          sel.addRange(nextRange);
        }
      }
      this.normalizeAndCommitCell(desc);
      return;
    }

    const preStart = document.createRange();
    preStart.selectNodeContents(desc.el);
    preStart.setEnd(range.startContainer, range.startOffset);
    const startOffset = preStart.toString().length;

    const preEnd = document.createRange();
    preEnd.selectNodeContents(desc.el);
    preEnd.setEnd(range.endContainer, range.endOffset);
    const endOffset = preEnd.toString().length;

    const fragment = range.extractContents();
    const temp = document.createElement('div');
    temp.appendChild(fragment);
    const parsed = domToAst(temp);

    const transformed = this.mapNotesDeep(parsed, (note) => {
      const next = transform(note);
      this.maybeWarnAlteration(next.raw, next.alteration);
      return next;
    });

    const rendered = renderAstFragment(normalizeAst(transformed));
    range.insertNode(rendered);
    this.normalizeAndCommitCell(desc);
    this.restoreSelectionRange(desc.el, startOffset, endOffset);
  }

  private mapNotesDeep(
    nodes: readonly SwaraInline[],
    fn: (note: ReturnType<typeof createNoteNode>) => ReturnType<typeof createNoteNode>,
  ): SwaraInline[] {
    return nodes.map((node): SwaraInline => {
      if (node.kind === 'note') {
        return fn(node);
      }
      if (node.kind === 'group') {
        return { ...node, children: this.mapNotesDeep(node.children, fn) };
      }
      if (node.kind === 'meend') {
        return { ...node, children: this.mapNotesDeep(node.children, fn) };
      }
      if (node.kind === 'ornament') {
        return { ...node, children: this.mapNotesDeep(node.children, fn) };
      }
      return node;
    });
  }

  private findEnclosingSingleNoteSpan(
    container: HTMLElement,
    range: Range,
  ): HTMLSpanElement | null {
    const startEl =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? (range.startContainer as Element)
        : range.startContainer.parentElement;
    const endEl =
      range.endContainer.nodeType === Node.ELEMENT_NODE
        ? (range.endContainer as Element)
        : range.endContainer.parentElement;
    if (!startEl || !endEl) return null;

    const startNote = startEl.closest('.swara-note');
    const endNote = endEl.closest('.swara-note');
    if (
      startNote instanceof HTMLSpanElement &&
      startNote === endNote &&
      container.contains(startNote) &&
      startNote.textContent?.trim() === range.toString().trim()
    ) {
      return startNote;
    }

    // Also handle selecting across the span node itself from parent container.
    if (range.startContainer === range.endContainer && range.endOffset - range.startOffset === 1) {
      const child = range.startContainer.childNodes[range.startOffset];
      if (child instanceof HTMLSpanElement && child.classList.contains('swara-note')) {
        return child;
      }
    }

    return null;
  }

  /**
   * Insert a modifier-aware leading (`pre`) or trailing (`post`) Kan grace note.
   * NEVER overwrites the selected main swara (fixes A17!).
   */
  insertKanNote(
    label: string,
    position: 'pre' | 'post' = 'pre',
    modifiers?: PendingModifiers,
  ): boolean {
    const desc = this.requireActiveSwara();
    if (!desc) return false;

    const alt = modifiers?.alteration ?? 'shuddha';
    const oct = modifiers?.octave ?? 0;

    const kanSpan = document.createElement('span');
    kanSpan.className = 'swara-kan';
    kanSpan.dataset['kanPos'] = position;

    if (alt !== 'shuddha' || oct !== 0) {
      kanSpan.appendChild(createNoteElement(label, alt, oct));
      this.maybeWarnAlteration(label, alt);
    } else {
      kanSpan.appendChild(document.createTextNode(label));
    }

    const range = this.selection.restoreSwaraSelection();
    if (range) {
      // Collapse strictly to start (for pre) or end (for post) so main swara is preserved!
      const insertRange = range.cloneRange();
      insertRange.collapse(position === 'pre');
      insertRange.insertNode(kanSpan);
      this.selection.placeCaretAfter(kanSpan);
    } else {
      desc.el.appendChild(kanSpan);
      this.selection.placeCaretAfter(kanSpan);
    }

    this.selection.clearSavedRange();
    this.commitCell(desc, 'push');
    return true;
  }

  /**
   * Direct wrapping process matching the initial commit:
   * - If text/notes are selected: wrap the selected range in `group` or `meend`.
   * - If nothing is selected and the cell has content: wrap the entire cell content.
   * - If the cell is empty: do NOT pre-fill `ग म` / `ग रे`; show a short toast.
   * - Works on BOTH swara and lyric cells (supports nested & multiple wraps).
   * - Ornaments (`khatka`, `murki`, `andolan`, `gamak`) remain swara-only.
   */
  applyWrap(kind: 'group' | 'meend' | OrnamentId, script: ScriptMode): boolean {
    const isGroupOrMeend = kind === 'group' || kind === 'meend';
    let desc: ActiveCellDescriptor | null;

    if (isGroupOrMeend) {
      const active = this.selection.getActiveDescriptor();
      if (!active || !active.el.isConnected) {
        this.toast('Select a swara or lyric cell first.', 'warning');
        return false;
      }
      if (active.field === 'lyric' && active.mode === 'freeform') {
        const label = kind === 'group' ? 'Group' : 'Meend';
        this.toast(
          `${label} on lyrics is only supported in metered beat cells, not freeform lines.`,
          'warning',
        );
        return false;
      }
      desc = active;
    } else {
      desc = this.requireActiveSwara();
      if (!desc) return false;
    }

    const range =
      desc.field === 'swaras'
        ? this.selection.restoreSwaraSelection()
        : this.selection.getContainedRange(desc.el);

    const wrapper = document.createElement('span');
    if (kind === 'group') {
      wrapper.className = 'swara-group';
      if (desc.field === 'lyric') {
        wrapper.dataset['lyricSpan'] = 'group';
      }
    } else if (kind === 'meend') {
      wrapper.className = 'swara-meend';
      if (desc.field === 'lyric') {
        wrapper.dataset['lyricSpan'] = 'meend';
      }
    } else {
      wrapper.className = 'swara-ornament';
      wrapper.dataset['ornament'] = kind;
    }

    if (range && !range.collapsed) {
      wrapper.appendChild(range.extractContents());
      range.insertNode(wrapper);
      this.selection.placeCaretAfter(wrapper);
    } else if (isGroupOrMeend) {
      const hasContent = (desc.el.textContent ?? '').trim().length > 0;
      if (!hasContent) {
        const label = kind === 'group' ? 'Group' : 'Meend';
        const target = desc.field === 'lyric' ? 'lyrics' : 'notes';
        this.toast(`Type or select ${target} first, then apply ${label}.`, 'info');
        return false;
      }
      const targetClass = kind === 'group' ? 'swara-group' : 'swara-meend';
      const onlyChild = desc.el.childNodes.length === 1 ? desc.el.firstChild : null;
      if (onlyChild instanceof HTMLSpanElement && onlyChild.classList.contains(targetClass)) {
        const label = kind === 'group' ? 'Group' : 'Meend';
        const target = desc.field === 'lyric' ? 'lyrics' : 'notes';
        this.toast(
          `Already wrapped in ${label}. Select specific ${target} inside to add an inner ${label}.`,
          'info',
        );
        return false;
      }
      while (desc.el.firstChild) {
        wrapper.appendChild(desc.el.firstChild);
      }
      desc.el.appendChild(wrapper);
      this.selection.placeCaretAfter(wrapper);
    } else {
      const placeholder = this.getOrnamentPlaceholder(kind, script);
      wrapper.appendChild(document.createTextNode(placeholder));
      if (range) {
        range.insertNode(wrapper);
      } else {
        desc.el.appendChild(wrapper);
      }
      this.selection.placeCaretAfter(wrapper);
    }

    this.selection.clearSavedRange();
    if (desc.field === 'lyric') {
      const caretOffset = this.getCaretCharOffset(desc.el);
      const parsed = parseLyricDom(desc.el);
      const sanitized = sanitizeLyricText(parsed.lyric);
      if (desc.mode === 'metered') {
        renderLyricToContainer(desc.el, sanitized, parsed.lyricSpans);
      }
      this.restoreCaretCharOffset(desc.el, caretOffset);
      this.store.dispatch(
        (doc) =>
          this.updateCellInDoc(doc, desc, (cell) => ({
            ...cell,
            lyric: sanitized,
            lyricSpans: parsed.lyricSpans,
          })),
        { history: 'push', reason: 'cell:modify' },
      );
      return true;
    }

    this.normalizeAndCommitCell(desc);
    return true;
  }

  /** Two-click workflow to add/remove cross-beat Meend arcs on swaras or lyrics. */
  toggleCrossBeatMeend(): boolean {
    return this.toggleCrossBeatSpan('meend');
  }

  /** Two-click workflow to add/remove cross-beat Group arcs on swaras or lyrics. */
  toggleCrossBeatGroup(): boolean {
    return this.toggleCrossBeatSpan('group');
  }

  private toggleCrossBeatSpan(kind: 'meend' | 'group'): boolean {
    const desc = this.selection.getActiveDescriptor();
    if (!desc || !desc.el.isConnected) {
      this.toast('Select a swara or lyric beat cell first.', 'warning');
      return false;
    }
    const label = kind === 'group' ? 'Group' : 'Meend';
    if (desc.mode !== 'metered') {
      this.toast(
        `Cross-beat ${label} applies to metered taal beats. Use ${label} wrap here.`,
        'info',
      );
      return false;
    }

    const pending = kind === 'group' ? this.pendingGroupStart : this.pendingMeendStart;
    if (!pending) {
      const startRef = {
        sectionId: desc.sectionId,
        rowId: desc.rowId,
        beatIndex: desc.beatIndex,
        field: desc.field,
      };
      if (kind === 'group') {
        this.pendingGroupStart = startRef;
      } else {
        this.pendingMeendStart = startRef;
      }
      this.notifyCrossBeatChange();
      const rowKind = desc.field === 'lyric' ? 'lyric' : 'swara';
      this.toast(
        `${label} start marked at ${rowKind} beat ${desc.beatIndex + 1}. Select another beat and click X-${label} again.`,
        'info',
      );
      return true;
    }

    if (kind === 'group') {
      this.pendingGroupStart = null;
    } else {
      this.pendingMeendStart = null;
    }
    this.notifyCrossBeatChange();

    if (
      pending.sectionId !== desc.sectionId ||
      pending.rowId !== desc.rowId ||
      pending.field !== desc.field
    ) {
      this.toast(
        `Cross-beat ${label} must start and end in the same ${pending.field === 'lyric' ? 'lyric' : 'swara'} row.`,
        'warning',
      );
      return false;
    }
    if (pending.beatIndex === desc.beatIndex) {
      this.toast(`Cancelled cross-beat ${label} selection.`, 'info');
      return true;
    }

    const startBeat = Math.min(pending.beatIndex, desc.beatIndex);
    const endBeat = Math.max(pending.beatIndex, desc.beatIndex);
    const spanKey =
      desc.field === 'lyric'
        ? kind === 'group'
          ? 'lyricGroupSpans'
          : 'lyricMeendSpans'
        : kind === 'group'
          ? 'groupSpans'
          : 'meendSpans';

    let removed = false;
    this.store.dispatch(
      (doc) => {
        const sec = doc.sections.find((s) => s.id === desc.sectionId);
        const av: AvartanNode | undefined = sec?.avartans.find((a) => a.id === desc.rowId);
        if (!av) return doc;
        const existing = [...(av[spanKey] ?? [])];
        const matchIdx = existing.findIndex(
          (span) => span.startBeat === startBeat && span.endBeat === endBeat,
        );
        if (matchIdx >= 0) {
          existing.splice(matchIdx, 1);
          av[spanKey] = existing.length > 0 ? existing : undefined;
          removed = true;
        } else {
          const nextSpan: CrossBeatMeend = {
            id: createId(kind),
            startBeat,
            endBeat,
          };
          av[spanKey] = [...existing, nextSpan];
        }
        return doc;
      },
      { history: 'push', reason: kind === 'group' ? 'group:cross-beat' : 'meend:cross-beat' },
    );

    const rowWord = desc.field === 'lyric' ? 'lyric ' : '';
    this.toast(
      removed
        ? `Removed cross-beat ${rowWord}${label} (${startBeat + 1}–${endBeat + 1}).`
        : `Added cross-beat ${rowWord}${label} (${startBeat + 1}–${endBeat + 1}).`,
      'success',
    );
    return true;
  }

  /** Insert sustain dash (`-`) or avagraha (`ऽ`). */
  insertRest(symbol: '-' | 'ऽ'): boolean {
    const desc = this.selection.getActiveDescriptor();
    if (!desc || !desc.el.isConnected) {
      this.toast('Select a cell first.', 'warning');
      return false;
    }

    if (desc.field === 'lyric') {
      if (symbol !== 'ऽ') {
        this.toast('Sustain dash (-) is for swara cells; use ऽ for lyric holds.', 'info');
        return false;
      }
      this.insertNodeAtSelection(desc, document.createTextNode('ऽ'));
      this.commitCell(desc, 'push');
      return true;
    }

    const span = document.createElement('span');
    span.className = 'swara-rest';
    span.textContent = symbol;
    this.insertNodeAtSelection(desc, span);
    this.commitCell(desc, 'push');
    return true;
  }

  /** Clear active cell contents cleanly. */
  clearActiveCell(): boolean {
    const desc = this.selection.getActiveDescriptor();
    if (!desc || !desc.el.isConnected) {
      this.toast('Select a cell first to clear.', 'warning');
      return false;
    }
    while (desc.el.firstChild) {
      desc.el.removeChild(desc.el.firstChild);
    }
    this.selection.clearPendingModifiers();
    this.selection.setTypingModifierSpan(null);
    this.commitCell(desc, 'push');
    return true;
  }

  private getOrnamentPlaceholder(kind: OrnamentId, script: ScriptMode): string {
    if (kind === 'khatka' || kind === 'murki') {
      return script === 'deva' ? 'प' : script === 'roman-compact' ? 'P' : 'Pa';
    }
    return script === 'deva' ? 'ग' : script === 'roman-compact' ? 'G' : 'Ga';
  }

  private insertNodeAtSelection(desc: ActiveCellDescriptor, node: Node): void {
    const range =
      desc.field === 'swaras'
        ? this.selection.restoreSwaraSelection()
        : this.selection.getContainedRange(desc.el);

    if (range) {
      range.deleteContents();
      if (desc.field === 'swaras' && range.collapsed) {
        const containerEl =
          range.startContainer.nodeType === Node.ELEMENT_NODE
            ? (range.startContainer as HTMLElement)
            : range.startContainer.parentElement;
        const enclosingNote = containerEl?.closest('.swara-note');
        if (enclosingNote && desc.el.contains(enclosingNote) && enclosingNote !== desc.el) {
          // If the user typed trailing whitespace inside the note span (common in Chromium),
          // pull that whitespace out into a sibling text node so spacing stays outside the span.
          const containerNode = range.startContainer;
          if (containerNode.nodeType === Node.TEXT_NODE) {
            const text = containerNode.nodeValue ?? '';
            const offset = range.startOffset;
            const before = text.slice(0, offset);
            const after = text.slice(offset);
            const trimmedBefore = before.replace(/[\s\u00a0]+$/u, '');
            const trailingWs = before.slice(trimmedBefore.length);
            if (trailingWs.length > 0 && after.length === 0) {
              containerNode.nodeValue = trimmedBefore;
              const wsNode = document.createTextNode(trailingWs.replace(/\u00a0/g, ' '));
              enclosingNote.parentNode?.insertBefore(wsNode, enclosingNote.nextSibling);
              range.setStartAfter(wsNode);
              range.collapse(true);
            } else {
              range.setStartAfter(enclosingNote);
              range.collapse(true);
            }
          } else {
            range.setStartAfter(enclosingNote);
            range.collapse(true);
          }
        }
      }
      range.insertNode(node);
      this.selection.placeCaretAfter(node);
    } else {
      desc.el.appendChild(node);
      this.selection.placeCaretAfter(node);
    }
    this.selection.clearSavedRange();
  }

  private getCaretCharOffset(container: HTMLElement): number {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      return (container.textContent ?? '').length;
    }
    const range = sel.getRangeAt(0);
    if (!container.contains(range.endContainer)) {
      return (container.textContent ?? '').length;
    }
    const pre = document.createRange();
    pre.selectNodeContents(container);
    pre.setEnd(range.endContainer, range.endOffset);
    return pre.toString().length;
  }

  private restoreCaretCharOffset(container: HTMLElement, targetOffset: number): void {
    const sel = window.getSelection();
    if (!sel) {
      return;
    }
    const totalLen = (container.textContent ?? '').length;
    const clamped = Math.max(0, Math.min(totalLen, targetOffset));
    const range = document.createRange();

    if (clamped >= totalLen) {
      // Place caret strictly at the end of container (outside any trailing span).
      range.selectNodeContents(container);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let remaining = clamped;
    let node = walker.nextNode();
    while (node) {
      const len = node.nodeValue?.length ?? 0;
      if (remaining <= len) {
        range.setStart(node, remaining);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      remaining -= len;
      node = walker.nextNode();
    }

    range.selectNodeContents(container);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  private restoreSelectionRange(
    container: HTMLElement,
    startOffset: number,
    endOffset: number,
  ): void {
    const sel = window.getSelection();
    if (!sel) {
      return;
    }
    const totalLen = (container.textContent ?? '').length;
    const clampedStart = Math.max(0, Math.min(totalLen, startOffset));
    const clampedEnd = Math.max(clampedStart, Math.min(totalLen, endOffset));

    const locate = (target: number): { node: Node; offset: number } => {
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      let remaining = target;
      let node = walker.nextNode();
      while (node) {
        const len = node.nodeValue?.length ?? 0;
        if (remaining <= len) {
          return { node, offset: remaining };
        }
        remaining -= len;
        node = walker.nextNode();
      }
      return { node: container, offset: container.childNodes.length };
    };

    const startPos = locate(clampedStart);
    const endPos = locate(clampedEnd);
    const range = document.createRange();
    range.setStart(startPos.node, startPos.offset);
    range.setEnd(endPos.node, endPos.offset);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  private normalizeAndCommitCell(desc: ActiveCellDescriptor): void {
    const caretOffset = this.getCaretCharOffset(desc.el);
    const ast = domToAst(desc.el);
    renderAstToContainer(desc.el, ast);
    this.restoreCaretCharOffset(desc.el, caretOffset);
    this.store.dispatch(
      (doc) => this.updateCellInDoc(doc, desc, (cell) => ({ ...cell, swaras: ast })),
      { history: 'push', reason: 'cell:modify' },
    );
  }
}
