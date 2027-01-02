import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createBlankDocument,
  createNoteNode,
  serializeDocument,
  type SwarlipiDocument,
} from '../../src/core';
import { createStudioApp, type StudioApp } from '../../src/main';

function astToDomCheck(cell: HTMLElement): Array<{
  tag: string;
  cls: string;
  alteration: string | null;
  octave: string | null;
  text: string | null;
}> {
  return Array.from(cell.querySelectorAll('.swara-note')).map((node) => ({
    tag: node.tagName,
    cls: node.className,
    alteration: node.getAttribute('data-alteration'),
    octave: node.getAttribute('data-octave'),
    text: node.textContent,
  }));
}

function selectNodeText(node: Node, start = 0, end?: number): Range {
  const range = document.createRange();
  if (node.nodeType === Node.TEXT_NODE) {
    const len = node.nodeValue?.length ?? 0;
    range.setStart(node, start);
    range.setEnd(node, end ?? len);
  } else {
    range.selectNodeContents(node);
  }
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
  return range;
}

function collapseAtEnd(el: HTMLElement): Range {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
  return range;
}

function getBeatSwara(beatIndex: number): HTMLElement {
  const el = document.querySelector<HTMLElement>(
    `.cell-swara[data-beat-index="${beatIndex}"][data-field="swaras"]`,
  );
  if (!el) throw new Error(`Missing swara cell for beat ${beatIndex}`);
  return el;
}

function getBeatLyric(beatIndex: number): HTMLElement {
  const el = document.querySelector<HTMLElement>(
    `.cell-lyric[data-beat-index="${beatIndex}"][data-field="lyric"]`,
  );
  if (!el) throw new Error(`Missing lyric cell for beat ${beatIndex}`);
  return el;
}

function clickButton(selector: string): HTMLButtonElement {
  const btn = document.querySelector<HTMLButtonElement>(selector);
  if (!btn) throw new Error(`Missing button: ${selector}`);
  const pd = new Event('pointerdown', { bubbles: true, cancelable: true });
  btn.dispatchEvent(pd);
  btn.click();
  return btn;
}

function dispatchBeforeInput(
  target: HTMLElement,
  data: string,
  inputType = 'insertText',
): InputEvent {
  const ev = new InputEvent('beforeinput', {
    data,
    inputType,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(ev);
  return ev;
}

describe('Swarlipi Studio M3 — AST-Backed Editor, Modifiers, Accessibility & Storage', () => {
  let root: HTMLElement;
  let app: StudioApp;

  beforeEach(() => {
    window.localStorage.clear();
    root = document.createElement('div');
    document.body.appendChild(root);
    app = createStudioApp(root, { autosaveDebounceMs: 10 });
  });

  afterEach(() => {
    app.dispose();
    root.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('produces identical flat DOM attributes regardless of modifier click order (tivra↔taar, komal↔mandra)', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    beat0.textContent = 'म';
    selectNodeText(beat0.firstChild!);

    // Order A: tivra -> taar
    clickButton('#btnMod_tivra');
    selectNodeText(beat0.firstChild!);
    clickButton('#btnMod_taar');
    const orderA = astToDomCheck(beat0);

    // Order B on beat 1: taar -> tivra
    const beat1 = getBeatSwara(1);
    beat1.focus();
    beat1.textContent = 'म';
    selectNodeText(beat1.firstChild!);
    clickButton('#btnMod_taar');
    selectNodeText(beat1.firstChild!);
    clickButton('#btnMod_tivra');
    const orderB = astToDomCheck(beat1);

    expect(orderA).toEqual(orderB);
    expect(orderA).toEqual([
      { tag: 'SPAN', cls: 'swara-note', alteration: 'tivra', octave: '1', text: 'म' },
    ]);
    expect(beat0.querySelectorAll('.swara-note').length).toBe(1);

    // Komal + Mandra order invariance
    const beat2 = getBeatSwara(2);
    beat2.focus();
    beat2.textContent = 'ग';
    selectNodeText(beat2.firstChild!);
    clickButton('#btnMod_komal');
    selectNodeText(beat2.firstChild!);
    clickButton('#btnMod_mandra');
    const kmOrderA = astToDomCheck(beat2);

    const beat3 = getBeatSwara(3);
    beat3.focus();
    beat3.textContent = 'ग';
    selectNodeText(beat3.firstChild!);
    clickButton('#btnMod_mandra');
    selectNodeText(beat3.firstChild!);
    clickButton('#btnMod_komal');
    const kmOrderB = astToDomCheck(beat3);

    expect(kmOrderA).toEqual(kmOrderB);
    expect(kmOrderA).toEqual([
      { tag: 'SPAN', cls: 'swara-note', alteration: 'komal', octave: '-1', text: 'ग' },
    ]);
  });

  it('toggles modifiers off with zero duplicate wrapping and enforces mutual exclusivity', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    beat0.textContent = 'रे';
    selectNodeText(beat0.firstChild!);

    clickButton('#btnMod_komal');
    expect(beat0.querySelectorAll('.swara-note').length).toBe(1);
    expect(beat0.querySelector('.swara-note')?.getAttribute('data-alteration')).toBe('komal');

    // Toggle tivra replaces komal (mutual exclusivity)
    selectNodeText(beat0.firstChild!);
    clickButton('#btnMod_tivra');
    expect(beat0.querySelectorAll('.swara-note').length).toBe(1);
    expect(beat0.querySelector('.swara-note')?.getAttribute('data-alteration')).toBe('tivra');

    // Toggle tivra again removes modifier completely (plain text, zero nested spans)
    selectNodeText(beat0.firstChild!);
    clickButton('#btnMod_tivra');
    expect(beat0.querySelectorAll('.swara-note').length).toBe(0);
    expect(beat0.textContent).toBe('रे');

    // Octave mutual exclusivity: taar -> mandra -> ati-taar -> ati-mandra -> off
    selectNodeText(beat0.firstChild!);
    clickButton('#btnMod_taar');
    expect(beat0.querySelector('.swara-note')?.getAttribute('data-octave')).toBe('1');
    selectNodeText(beat0.firstChild!);
    clickButton('#btnMod_mandra');
    expect(beat0.querySelector('.swara-note')?.getAttribute('data-octave')).toBe('-1');
    selectNodeText(beat0.firstChild!);
    clickButton('#btnMod_ati-taar');
    expect(beat0.querySelector('.swara-note')?.getAttribute('data-octave')).toBe('2');
    selectNodeText(beat0.firstChild!);
    clickButton('#btnMod_ati-mandra');
    expect(beat0.querySelector('.swara-note')?.getAttribute('data-octave')).toBe('-2');
    selectNodeText(beat0.firstChild!);
    clickButton('#btnMod_ati-mandra');
    expect(beat0.querySelectorAll('.swara-note').length).toBe(0);
  });

  it('keeps caret inside single flat .swara-note span for multi-char Roman typing across both click orders and strips punctuation outside', () => {
    // Switch to Roman script
    clickButton('button[data-script="roman"]');
    const beat0 = getBeatSwara(0);
    beat0.focus();
    collapseAtEnd(beat0);

    // Order 1: komal -> mandra
    clickButton('#btnMod_komal');
    clickButton('#btnMod_mandra');
    expect(app.selection.getPendingModifiers()).toEqual({ alteration: 'komal', octave: -1 });

    dispatchBeforeInput(beat0, 'R');
    const spanR = beat0.querySelector('.swara-note');
    expect(spanR?.getAttribute('data-alteration')).toBe('komal');
    expect(spanR?.getAttribute('data-octave')).toBe('-1');
    // Caret MUST sit strictly inside the single flat span's Text node!
    const sel = window.getSelection();
    expect(sel?.anchorNode?.parentElement).toBe(spanR);

    dispatchBeforeInput(beat0, 'e');
    expect(spanR?.textContent).toBe('Re');

    // Space closes the typing span and inserts OUTSIDE the modifier span
    dispatchBeforeInput(beat0, ' ');
    expect(spanR?.textContent).toBe('Re');
    expect(beat0.textContent).toBe('Re ');

    // Order 2: taar -> komal + trailing punctuation
    clickButton('#btnMod_taar');
    clickButton('#btnMod_komal');
    dispatchBeforeInput(beat0, 'G');
    dispatchBeforeInput(beat0, 'a');
    dispatchBeforeInput(beat0, ',');

    const spans = beat0.querySelectorAll('.swara-note');
    expect(spans.length).toBe(2);
    expect(spans[1]?.textContent).toBe('Ga');
    expect(spans[1]?.getAttribute('data-alteration')).toBe('komal');
    expect(spans[1]?.getAttribute('data-octave')).toBe('1');
    // Comma MUST stay strictly outside the modifier span!
    expect(beat0.textContent).toBe('Re Ga,');
  });

  it('handles Devanagari IME compositionend synchronously and resets composing on compositioncancel', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    collapseAtEnd(beat0);

    clickButton('#btnMod_komal');
    beat0.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    expect(app.selection.isComposing()).toBe(true);

    // Insert simulated IME output text and fire compositionend
    const txt = document.createTextNode('रे');
    beat0.appendChild(txt);
    const range = document.createRange();
    range.setStart(txt, txt.nodeValue?.length ?? 0);
    range.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);

    beat0.dispatchEvent(new CompositionEvent('compositionend', { data: 'रे', bubbles: true }));
    // MUST reset synchronously (no setTimeout(..., 0))
    expect(app.selection.isComposing()).toBe(false);
    const note = beat0.querySelector('.swara-note');
    expect(note?.textContent).toBe('रे');
    expect(note?.getAttribute('data-alteration')).toBe('komal');

    // compositioncancel resets composing immediately
    beat0.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    expect(app.selection.isComposing()).toBe(true);
    beat0.dispatchEvent(new CompositionEvent('compositioncancel', { bubbles: true }));
    expect(app.selection.isComposing()).toBe(false);
  });

  it('supports modifier-aware Pre/Post Kan WITHOUT overwriting selected main swara, plus Group/Meend/Khatka/Andolan/Gamak', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    beat0.textContent = 'प';
    selectNodeText(beat0.firstChild!);

    // Open Kan picker, toggle Pre + Tivra, insert Ma as Kan grace note before Pa
    clickButton('#btnKan');
    const kanBar = document.querySelector<HTMLElement>('#kanPickerBar');
    expect(kanBar?.hidden).toBe(false);

    clickButton('button[data-kan-pos="pre"]');
    clickButton('button[data-kan-mod="tivra"]');
    clickButton('button[data-kan-swara="म"]');

    const kan = beat0.querySelector('.swara-kan');
    expect(kan?.getAttribute('data-kan-pos')).toBe('pre');
    expect(kan?.querySelector('.swara-note')?.getAttribute('data-alteration')).toBe('tivra');
    // Main swara 'प' MUST remain intact (fixes A17)!
    expect(beat0.textContent).toBe('मप');

    // Test Post Kan
    const beat1 = getBeatSwara(1);
    beat1.focus();
    beat1.textContent = 'सा';
    selectNodeText(beat1.firstChild!);
    clickButton('button[data-kan-pos="post"]');
    clickButton('button[data-kan-swara="नि"]');
    const postKan = beat1.querySelector('.swara-kan');
    expect(postKan?.getAttribute('data-kan-pos')).toBe('post');
    expect(beat1.textContent).toBe('सानि');

    // Group, Meend, Khatka, Andolan, Gamak (Group/Meend require real content — no pre-filled placeholders)
    const beat2 = getBeatSwara(2);
    beat2.focus();
    clickButton('button[data-swara="ग"]');
    clickButton('button[data-swara="म"]');
    clickButton('#btnGroup');
    expect(beat2.querySelector('.swara-group')?.textContent).toBe('गम');

    const beat3 = getBeatSwara(3);
    beat3.focus();
    clickButton('button[data-swara="ग"]');
    clickButton('button[data-swara="रे"]');
    clickButton('#btnMeend');
    expect(beat3.querySelector('.swara-meend')?.textContent).toBe('गरे');

    const beat4 = getBeatSwara(4);
    beat4.focus();
    clickButton('#btnKhatka');
    expect(beat4.querySelector('.swara-ornament[data-ornament="khatka"]')).not.toBeNull();

    const beat5 = getBeatSwara(5);
    beat5.focus();
    clickButton('#btnAndolan');
    expect(beat5.querySelector('.swara-ornament[data-ornament="andolan"]')).not.toBeNull();

    const beat6 = getBeatSwara(6);
    beat6.focus();
    clickButton('#btnGamak');
    expect(beat6.querySelector('.swara-ornament[data-ornament="gamak"]')).not.toBeNull();

    // Cross-beat Meend SVG overlay
    beat0.focus();
    clickButton('#btnCrossMeend');
    beat2.focus();
    clickButton('#btnCrossMeend');
    expect(document.querySelector('.meend-overlay .meend-arc')).not.toBeNull();
  });

  it('inserts keypad swaras with NO spurious trailing spaces', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    collapseAtEnd(beat0);
    clickButton('button[data-swara="सा"]');
    expect(beat0.textContent).toBe('सा');

    // Verify caret stays AFTER wrapped Group/Meend spans (never jumps before offset 0)
    const beat7 = getBeatSwara(7);
    beat7.focus();
    collapseAtEnd(beat7);
    clickButton('button[data-swara="सा"]');
    clickButton('#btnGroup');
    clickButton('button[data-swara="रे"]');
    clickButton('#btnGroup');
    clickButton('button[data-swara="ग"]');
    expect(beat7.textContent).toBe('सारेग');

    // (Sa Re(Ma Pa)) via selecting inner notes inside an already-grouped cell
    const beat6 = getBeatSwara(6);
    beat6.focus();
    beat6.textContent = 'सारेमप';
    collapseAtEnd(beat6);
    clickButton('#btnGroup');
    expect(beat6.querySelectorAll('.swara-group')).toHaveLength(1);
    // Clicking Group again with no selection must NOT create a duplicate full-width arc
    clickButton('#btnGroup');
    expect(beat6.querySelectorAll('.swara-group')).toHaveLength(1);
    // Selecting मप inside .swara-group nests an inner group on मप only
    const outerText = beat6.querySelector('.swara-group')!.firstChild as Text;
    const innerRange = document.createRange();
    innerRange.setStart(outerText, 4);
    innerRange.setEnd(outerText, 6);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(innerRange);
    clickButton('#btnGroup');
    const outerGroup = beat6.querySelector(':scope > .swara-group');
    const innerGroup = outerGroup?.querySelector(':scope > .swara-group');
    expect(outerGroup?.textContent).toBe('सारेमप');
    expect(innerGroup?.textContent).toBe('मप');
    expect(beat6.querySelectorAll('.swara-group')).toHaveLength(2);
  });

  it('blocks modifiers, Kan, Group, and Meend inside lyric cells with zero state leak onto next swara', () => {
    const lyric0 = getBeatLyric(0);
    lyric0.focus();
    lyric0.textContent = 'शब्द';
    selectNodeText(lyric0.firstChild!);

    clickButton('#btnMod_komal');
    clickButton('#btnGroup');
    selectNodeText(lyric0);
    clickButton('#btnMeend');
    clickButton('#btnKan');
    clickButton('button[data-kan-swara="प"]');

    expect(lyric0.querySelector('.swara-note, .swara-kan')).toBeNull();
    expect(lyric0.querySelector('.swara-group')).not.toBeNull();
    expect(lyric0.querySelector('.swara-meend')).not.toBeNull();
    expect(lyric0.textContent).toBe('शब्द');
    const savedBeat0 = app.store.getState().sections[0]!.avartans[0]!.beats[0]!;
    expect(savedBeat0.lyric).toBe('शब्द');
    expect(savedBeat0.lyricSpans).toEqual([
      { kind: 'group', start: 0, end: 4 },
      { kind: 'meend', start: 0, end: 4 },
    ]);

    // Nested lyric Group: (सारे(मप)) must render a single continuous outer span wrapping the inner span
    const lyric1 = getBeatLyric(1);
    lyric1.focus();
    lyric1.textContent = 'सारेमप';
    collapseAtEnd(lyric1);
    clickButton('#btnGroup');
    clickButton('#btnGroup');
    expect(lyric1.querySelectorAll('.swara-group')).toHaveLength(1);
    const lyricOuterText = lyric1.querySelector('.swara-group')!.firstChild as Text;
    const lyricInnerRange = document.createRange();
    lyricInnerRange.setStart(lyricOuterText, 4);
    lyricInnerRange.setEnd(lyricOuterText, 6);
    const lyricSel = window.getSelection()!;
    lyricSel.removeAllRanges();
    lyricSel.addRange(lyricInnerRange);
    clickButton('#btnGroup');
    const lyricOuter = lyric1.querySelector(':scope > .swara-group');
    const lyricInner = lyricOuter?.querySelector(':scope > .swara-group');
    expect(lyricOuter?.textContent).toBe('सारेमप');
    expect(lyricInner?.textContent).toBe('मप');
    expect(lyric1.querySelectorAll('.swara-group')).toHaveLength(2);
    expect(document.querySelector('#btnMod_komal')?.getAttribute('aria-pressed')).toBe('false');
    expect(app.selection.hasPending()).toBe(false);

    // Moving to a swara cell must NOT leak any pending modifier
    const beat0 = getBeatSwara(0);
    beat0.focus();
    collapseAtEnd(beat0);
    dispatchBeforeInput(beat0, 'स');
    expect(beat0.querySelector('.swara-note')).toBeNull();

    // Empty cell Group/Meend must NEVER pre-fill "ग म" / "ग रे"
    const emptyBeat = getBeatSwara(2);
    emptyBeat.focus();
    clickButton('#btnGroup');
    clickButton('#btnMeend');
    expect(emptyBeat.textContent).toBe('');

    // Multi-beat X-Group & X-Meend on both swaras and lyrics stack cleanly
    getBeatSwara(0).focus();
    clickButton('#btnCrossGroup');
    getBeatSwara(3).focus();
    clickButton('#btnCrossGroup');
    getBeatSwara(1).focus();
    clickButton('#btnCrossGroup');
    getBeatSwara(3).focus();
    clickButton('#btnCrossGroup');
    const av = app.store.getState().sections[0]!.avartans[0]!;
    expect(av.groupSpans).toHaveLength(2);
    expect(document.querySelectorAll('.group-arc')).toHaveLength(2);
    expect(document.querySelectorAll('.group-arc[data-span-lane="1"]')).toHaveLength(1);
  });

  it('sanitizes pasted HTML to plain text and blocks Enter from creating <br>/<div>', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    collapseAtEnd(beat0);

    const pasteData = {
      getData: (type: string) =>
        type === 'text/plain'
          ? 'सा रे'
          : '<script>alert(1)</script><img src=x onerror=alert(1)><b>सा रे</b>',
    };
    const pasteEv = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteEv, 'clipboardData', { value: pasteData });
    beat0.dispatchEvent(pasteEv);

    expect(pasteEv.defaultPrevented).toBe(true);
    expect(beat0.querySelector('script, img, b')).toBeNull();
    expect(beat0.textContent).toBe('सा रे');

    // Block Enter keydown and beforeinput insertParagraph/insertLineBreak
    const enterEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    beat0.dispatchEvent(enterEv);
    expect(enterEv.defaultPrevented).toBe(true);

    const paraEv = dispatchBeforeInput(beat0, '', 'insertParagraph');
    expect(paraEv.defaultPrevented).toBe(true);
    expect(beat0.querySelector('br, div')).toBeNull();
  });

  it('supports Ctrl+Shift+Z / Ctrl+Y Redo and preserves native Ctrl+Z inside dirty cells', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    clickButton('button[data-swara="सा"]');
    beat0.blur();

    // Commit another edit on beat 1
    const beat1 = getBeatSwara(1);
    beat1.focus();
    clickButton('button[data-swara="रे"]');
    beat1.blur();

    // Undo via Ctrl+Z (cell is not dirty) -> beat 1 cleared
    const undoEv = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(undoEv);
    expect(getBeatSwara(1).textContent).toBe('');

    // Redo via Ctrl+Shift+Z -> beat 1 restored!
    const redoShiftEv = new KeyboardEvent('keydown', {
      key: 'Z',
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(redoShiftEv);
    expect(getBeatSwara(1).textContent).toBe('रे');

    // Undo again then Redo via Ctrl+Y
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }),
    );
    expect(getBeatSwara(1).textContent).toBe('');
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true, cancelable: true }),
    );
    expect(getBeatSwara(1).textContent).toBe('रे');

    // Dirty cell safety: typing uncommitted text inside beat 0, then Ctrl+Z MUST NOT hijack!
    const b0 = getBeatSwara(0);
    b0.focus();
    b0.textContent = 'सा ग';
    b0.dispatchEvent(new Event('input', { bubbles: true }));
    const dirtyUndo = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(dirtyUndo);
    expect(dirtyUndo.defaultPrevented).toBe(false);
    expect(getBeatSwara(0).textContent).toBe('सा ग');
  });

  it('tracks metadata and section title edits inside Undo/Redo history', () => {
    const titleInput = document.querySelector<HTMLInputElement>('#metaTitle')!;
    titleInput.value = 'Yaman Bandish';
    titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    titleInput.dispatchEvent(new Event('blur'));

    const secTitle = document.querySelector<HTMLInputElement>('.section-title-input')!;
    secTitle.value = 'स्थायी — Yaman';
    secTitle.dispatchEvent(new Event('input', { bubbles: true }));
    secTitle.dispatchEvent(new Event('blur'));

    // Edit a cell afterward
    const beat0 = getBeatSwara(0);
    beat0.focus();
    clickButton('button[data-swara="सा"]');
    beat0.blur();

    // Undo the cell edit — metadata & section title MUST persist!
    clickButton('#btnUndo');
    expect(app.store.getState().meta.title).toBe('Yaman Bandish');
    expect(app.store.getState().sections[0]?.title).toBe('स्थायी — Yaman');

    // Undo again reverts section title
    clickButton('#btnUndo');
    expect(app.store.getState().sections[0]?.title).toBe('स्थायी (Sthayi)');
    expect(app.store.getState().meta.title).toBe('Yaman Bandish');
  });

  it('warns before truncating beats on shorter Taal switch (Cancel / Truncate undoable / Reflow)', () => {
    // Fill beat 15 (16th matra) of Teentaal
    const beat15 = getBeatSwara(15);
    beat15.focus();
    clickButton('button[data-swara="नि"]');
    beat15.blur();

    const taalSelect = document.querySelector<HTMLSelectElement>('#metaTaal')!;
    expect(taalSelect.options.length).toBe(14);

    // Try switching to Dadra (6 beats) -> modal opens
    taalSelect.value = 'dadra';
    taalSelect.dispatchEvent(new Event('change', { bubbles: true }));
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');

    // Click Cancel -> all 16 beats preserved
    const cancelBtn = Array.from(dialog!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Cancel'),
    )!;
    cancelBtn.click();
    expect(app.store.getState().taal.id).toBe('teentaal');
    expect(app.store.getState().sections[0]?.avartans[0]?.beats.length).toBe(16);

    // Switch again -> choose Reflow (preserves all notes!)
    taalSelect.value = 'dadra';
    taalSelect.dispatchEvent(new Event('change', { bubbles: true }));
    const reflowBtn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) =>
      b.textContent?.includes('Reflow'),
    ) as HTMLButtonElement;
    reflowBtn.click();
    expect(app.store.getState().taal.id).toBe('dadra');
    // Beat 15 moved into row 3 (index 2) without losing 'नि'
    const avs = app.store.getState().sections[0]?.avartans ?? [];
    expect(avs.length).toBe(3);
    expect(avs[2]?.beats[3]?.swaras[0]).toMatchObject({ raw: 'नि' });

    // Undo back to Teentaal -> choose Truncate (undoable)
    clickButton('#btnUndo');
    expect(app.store.getState().taal.id).toBe('teentaal');
    taalSelect.value = 'dadra';
    taalSelect.dispatchEvent(new Event('change', { bubbles: true }));
    const truncBtn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) =>
      b.textContent?.includes('Truncate'),
    ) as HTMLButtonElement;
    truncBtn.click();
    expect(app.store.getState().taal.id).toBe('dadra');
    expect(app.store.getState().sections[0]?.avartans.length).toBe(1);
    expect(app.store.getState().sections[0]?.avartans[0]?.beats.length).toBe(6);

    // Undo restores beat 16!
    clickButton('#btnUndo');
    expect(app.store.getState().taal.id).toBe('teentaal');
    expect(app.store.getState().sections[0]?.avartans[0]?.beats[15]?.swaras[0]).toMatchObject({
      raw: 'नि',
    });
  });

  it('meets accessibility contracts (ARIA dialogs, Escape/backdrop close, labels, toast timer replacement)', () => {
    // Every metadata <label> has a matching for attribute pointing to an existing control
    const labels = Array.from(document.querySelectorAll('.metadata-panel label'));
    expect(labels.length).toBeGreaterThan(8);
    for (const label of labels) {
      const forId = label.getAttribute('for');
      expect(forId).toBeTruthy();
      expect(document.getElementById(forId!)).not.toBeNull();
    }

    // Icon-only header buttons have aria-label
    expect(document.querySelector('#btnUndo')?.getAttribute('aria-label')).toBe('Undo');
    expect(document.querySelector('#btnRedo')?.getAttribute('aria-label')).toBe('Redo');
    expect(document.querySelector('#btnShortcuts')?.getAttribute('aria-label')).toBe(
      'Keyboard shortcuts',
    );

    // Keypad is role=toolbar
    expect(document.querySelector('#keypadDock')?.getAttribute('role')).toBe('toolbar');

    // Editable cells have role=textbox + beat-specific aria-label
    expect(getBeatSwara(3).getAttribute('role')).toBe('textbox');
    expect(getBeatSwara(3).getAttribute('aria-label')).toContain('beat 4, swara');
    expect(getBeatLyric(3).getAttribute('aria-label')).toContain('beat 4, lyric');

    // Modal Escape & backdrop click close
    clickButton('#btnShortcuts');
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.getAttribute('aria-labelledby')).toBeTruthy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    clickButton('#btnShortcuts');
    const backdrop = document.querySelector<HTMLElement>('.modal-backdrop')!;
    backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    // Toast timer replacement
    vi.useFakeTimers();
    app.toast.show('First toast', { kind: 'info', durationMs: 2000 });
    const firstTimer = app.toast.activeTimerId;
    app.toast.show('Second toast', { kind: 'success', durationMs: 2000 });
    const secondTimer = app.toast.activeTimerId;
    expect(secondTimer).not.toBe(firstTimer);
    expect(document.querySelector('.toast-message')?.textContent).toBe('Second toast');
    vi.advanceTimersByTime(2000);
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('migrates legacy localStorage v3 key non-destructively and shows honest error badge on quota failure', () => {
    vi.useFakeTimers();
    // Test v3 -> v4 non-destructive migration
    const legacyV3 = {
      title: 'Legacy Yaman',
      raga: 'Yaman',
      taal: 'teentaal',
      laya: 'Madhya',
      composer: 'Traditional',
      script: 'deva',
      sections: [
        {
          title: 'स्थायी (Sthayi)',
          avartans: [
            {
              swaras: [
                '<span class="tivra">म</span>',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
              ],
              lyrics: ['ए', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
            },
          ],
        },
      ],
    };

    const mockRoot = document.createElement('div');
    document.body.appendChild(mockRoot);
    window.localStorage.setItem('swarlipi_studio_v3_autosave', JSON.stringify(legacyV3));
    const migratedApp = createStudioApp(mockRoot, { autosaveDebounceMs: 10 });
    expect(migratedApp.store.getState().meta.title).toBe('Legacy Yaman');
    expect(
      migratedApp.store.getState().sections[0]?.avartans[0]?.beats[0]?.swaras[0],
    ).toMatchObject({
      kind: 'note',
      raw: 'म',
      alteration: 'tivra',
    });
    // Legacy key MUST still exist (non-destructive migration)
    expect(window.localStorage.getItem('swarlipi_studio_v3_autosave')).not.toBeNull();
    migratedApp.dispose();
    mockRoot.remove();

    // Test honest quota failure badge
    const failingStorage: Storage = {
      length: 0,
      clear: () => {},
      getItem: () => null,
      key: () => null,
      removeItem: () => {},
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
    };
    const qRoot = document.createElement('div');
    document.body.appendChild(qRoot);
    const quotaApp = createStudioApp(qRoot, { storage: failingStorage, autosaveDebounceMs: 10 });
    quotaApp.store.dispatch(
      (doc) => {
        doc.meta.title = 'Overflow';
        return doc;
      },
      { history: 'push', reason: 'meta:title' },
    );
    vi.advanceTimersByTime(50);
    const badge = qRoot.querySelector('#autoSaveBadge');
    expect(badge?.getAttribute('data-state')).toBe('error');
    expect(badge?.textContent).toBe('Save failed');
    quotaApp.dispose();
    qRoot.remove();
  });

  it('transliterates entire sheet across deva ↔ roman ↔ roman-compact while preserving modifiers', () => {
    const doc: SwarlipiDocument = createBlankDocument({ script: 'deva' });
    doc.sections[0]!.avartans[0]!.beats[0]!.swaras = [
      createNoteNode('रे', { alteration: 'komal', octave: -1 }),
      { kind: 'text', value: ' ' },
      createNoteNode('म', { alteration: 'tivra', octave: 1 }),
    ];
    app.store.reset(doc);

    clickButton('button[data-script="roman"]');
    let notes = getBeatSwara(0).querySelectorAll('.swara-note');
    expect(notes[0]?.textContent).toBe('Re');
    expect(notes[0]?.getAttribute('data-alteration')).toBe('komal');
    expect(notes[0]?.getAttribute('data-octave')).toBe('-1');
    expect(notes[1]?.textContent).toBe('Ma');
    expect(notes[1]?.getAttribute('data-alteration')).toBe('tivra');
    expect(notes[1]?.getAttribute('data-octave')).toBe('1');

    clickButton('button[data-script="roman-compact"]');
    notes = getBeatSwara(0).querySelectorAll('.swara-note');
    expect(notes[0]?.textContent).toBe('R');
    expect(notes[1]?.textContent).toBe('M');
    expect(notes[1]?.getAttribute('data-alteration')).toBe('tivra');

    clickButton('button[data-script="deva"]');
    notes = getBeatSwara(0).querySelectorAll('.swara-note');
    expect(notes[0]?.textContent).toBe('रे');
    expect(notes[1]?.textContent).toBe('म');
    expect(serializeDocument(app.store.getState())).toContain('"tivra"');
  });

  it('supports row-locked Arrow/Tab navigation and non-blocking musical validity hints', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    beat0.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(getBeatSwara(1));

    getBeatSwara(1).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(getBeatSwara(2));

    getBeatSwara(2).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(getBeatLyric(2));

    getBeatLyric(2).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(getBeatSwara(2));

    // Musical hint: applying komal to Sa shows a gentle non-blocking hint toast
    getBeatSwara(0).focus();
    getBeatSwara(0).textContent = 'सा';
    selectNodeText(getBeatSwara(0).firstChild!);
    clickButton('#btnMod_komal');
    expect(document.querySelector('.toast-message')?.textContent).toContain('achal');
  });

  it('commits dirty cell before script switch and before Redo (PR #4)', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    beat0.textContent = 'रे';
    beat0.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));

    // Switching script without blurring commits dirty cell and transliterates it
    clickButton('button[data-script="roman"]');
    expect(app.store.getState().script).toBe('roman');
    expect(app.store.getState().sections[0]?.avartans[0]?.beats[0]?.swaras[0]).toMatchObject({
      raw: 'Re',
    });

    // Undo script switch, then dirty cell again and trigger Redo without blurring
    clickButton('#btnUndo');
    expect(app.store.getState().script).toBe('deva');

    const beat1 = getBeatSwara(1);
    beat1.focus();
    beat1.textContent = 'ग';
    beat1.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));

    clickButton('#btnRedo');
    // Committing dirty cell cleared redo tail and preserved 'ग' instead of resurrecting script switch
    expect(app.store.getState().script).toBe('deva');
    expect(app.store.getState().sections[0]?.avartans[0]?.beats[1]?.swaras[0]).toMatchObject({
      raw: 'ग',
    });
  });

  it('force-syncs focused MetadataBar swara editor (#metaAaroh) on Undo and Redo', () => {
    clickButton('.meta-details-toggle');
    const aaroh = document.querySelector<HTMLElement>('#metaAaroh')!;
    aaroh.focus();
    aaroh.textContent = 'सा रे ग';
    aaroh.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    aaroh.blur();
    expect(app.store.getState().meta.aaroh).toBe('सा रे ग');

    aaroh.focus();
    aaroh.textContent = 'सा रे ग म';
    aaroh.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    aaroh.blur();
    expect(app.store.getState().meta.aaroh).toBe('सा रे ग म');

    // Keep focus inside #metaAaroh while triggering Undo/Redo
    aaroh.focus();
    expect(document.activeElement).toBe(aaroh);
    clickButton('#btnUndo');
    expect(app.store.getState().meta.aaroh).toBe('सा रे ग');
    expect(aaroh.textContent).toBe('सा रे ग');

    clickButton('#btnRedo');
    expect(app.store.getState().meta.aaroh).toBe('सा रे ग म');
    expect(aaroh.textContent).toBe('सा रे ग म');
  });

  it('rebinds active Swar Vistar (pinnedTopElement) cell across GridView.render()', () => {
    const restoreBtn = document.querySelector<HTMLButtonElement>(
      'button[data-restore-preset="swar-vistar"]',
    )!;
    restoreBtn.click();

    const vistarCell = document.querySelector<HTMLElement>(
      '.pinned-swar-vistar-container .freeform-line[data-field="swaras"]',
    )!;
    expect(vistarCell).not.toBeNull();
    vistarCell.focus();
    expect(app.selection.getActiveDescriptor()?.el).toBe(vistarCell);

    // Trigger GridView.render() by adding a new section
    clickButton('button[data-preset-id="antara"]');

    const active = app.selection.getActiveDescriptor();
    expect(active).not.toBeNull();
    expect(active?.mode).toBe('freeform');
    expect(active?.el.isConnected).toBe(true);
    expect(
      document.querySelector('.pinned-swar-vistar-container')?.contains(active?.el ?? null),
    ).toBe(true);
  });

  it('blocks Group/Meend on freeform lyric cells with warning toast without mutating state', () => {
    const restoreBtn = document.querySelector<HTMLButtonElement>(
      'button[data-restore-preset="swar-vistar"]',
    )!;
    restoreBtn.click();

    const vistarLyric = document.querySelector<HTMLElement>(
      '.pinned-swar-vistar-container .cell-lyric[data-field="lyric"]',
    )!;
    vistarLyric.focus();
    vistarLyric.textContent = 'आलाप शब्द';
    vistarLyric.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    selectNodeText(vistarLyric.firstChild!);

    clickButton('#btnGroup');
    expect(document.querySelector('.toast-message')?.textContent).toContain('metered beat cells');
    expect(vistarLyric.querySelector('.swara-group')).toBeNull();
    expect(app.store.getState().sections[0]?.freeformLines?.[0]?.lyric).toBe('आलाप शब्द');
  });

  it('preserves multi-note selection across consecutive modifier clicks (Komal then Mandra)', () => {
    const beat0 = getBeatSwara(0);
    beat0.focus();
    beat0.textContent = 'रे ग';
    selectNodeText(beat0.firstChild!);

    clickButton('#btnMod_komal');
    let notes = beat0.querySelectorAll('.swara-note');
    expect(notes.length).toBe(2);
    expect(notes[0]?.getAttribute('data-alteration')).toBe('komal');
    expect(notes[1]?.getAttribute('data-alteration')).toBe('komal');

    // Without re-selecting manually, click Mandra immediately
    clickButton('#btnMod_mandra');
    notes = beat0.querySelectorAll('.swara-note');
    expect(notes.length).toBe(2);
    expect(notes[0]?.getAttribute('data-alteration')).toBe('komal');
    expect(notes[0]?.getAttribute('data-octave')).toBe('-1');
    expect(notes[1]?.getAttribute('data-alteration')).toBe('komal');
    expect(notes[1]?.getAttribute('data-octave')).toBe('-1');
  });

  it('preserves redo tail when a dirty cell edit is reverted across >=5ms typing gaps before blur', async () => {
    const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const beat0 = getBeatSwara(0);
    beat0.focus();
    beat0.textContent = 'Sa';
    beat0.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    beat0.blur();

    expect(app.store.getHistoryInfo()).toMatchObject({
      index: 1,
      length: 2,
      canUndo: true,
      canRedo: false,
    });

    app.store.undo();
    expect(app.store.getHistoryInfo()).toMatchObject({
      index: 0,
      length: 2,
      canUndo: false,
      canRedo: true,
    });

    await waitMs(5);

    const cell = getBeatSwara(0);
    cell.focus();
    cell.textContent = 'Ga';
    cell.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));

    await waitMs(5);

    cell.textContent = '';
    cell.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }),
    );
    cell.blur();

    expect(app.store.getHistoryInfo()).toMatchObject({
      index: 0,
      length: 2,
      canRedo: true,
    });
  });
});
