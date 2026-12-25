import type {
  GroupNode,
  KanNode,
  MeendNode,
  NoteNode,
  OctaveOffset,
  OrnamentNode,
  RestNode,
  SwaraAlteration,
  SwaraInline,
} from '../core';
import { clearNode, el } from '../ui/dom';

/** Apply canonical flat `data-*` modifier attributes onto a `.swara-note` element. */
export function applyNoteAttributes(
  node: HTMLElement,
  alteration: SwaraAlteration,
  octave: OctaveOffset,
): void {
  if (alteration === 'komal' || alteration === 'tivra') {
    node.dataset['alteration'] = alteration;
  } else {
    delete node.dataset['alteration'];
  }

  if (octave === -2 || octave === -1 || octave === 1 || octave === 2) {
    node.dataset['octave'] = String(octave);
  } else {
    delete node.dataset['octave'];
  }
}

/** Build a single flat canonical `<span class="swara-note">` element. */
export function createNoteElement(
  raw: string,
  alteration: SwaraAlteration = 'shuddha',
  octave: OctaveOffset = 0,
): HTMLSpanElement {
  const span = el('span', { className: 'swara-note' });
  applyNoteAttributes(span, alteration, octave);
  span.appendChild(document.createTextNode(raw));
  return span;
}

export function renderNoteNode(note: NoteNode): Node {
  // Always wrap notes with alterations or octave shifts in canonical flat .swara-note.
  // Plain shuddha madhya notes render as plain text so inline typing & editing stay fluid.
  if (note.alteration === 'shuddha' && note.octave === 0) {
    return document.createTextNode(note.raw);
  }
  return createNoteElement(note.raw, note.alteration, note.octave);
}

export function renderKanNode(node: KanNode): HTMLSpanElement {
  const span = el('span', {
    className: 'swara-kan',
    dataset: { kanPos: node.position },
  });
  span.appendChild(renderNoteNode(node.note));
  return span;
}

export function renderGroupNode(node: GroupNode): HTMLSpanElement {
  const span = el('span', { className: 'swara-group' });
  if (node.division !== undefined) {
    span.dataset['division'] = String(node.division);
  }
  span.appendChild(renderAstFragment(node.children));
  return span;
}

export function renderMeendNode(node: MeendNode): HTMLSpanElement {
  const span = el('span', { className: 'swara-meend' });
  if (node.spanId) {
    span.dataset['spanId'] = node.spanId;
  }
  span.appendChild(renderAstFragment(node.children));
  return span;
}

export function renderOrnamentNode(node: OrnamentNode): HTMLSpanElement {
  const span = el('span', {
    className: 'swara-ornament',
    dataset: { ornament: node.ornamentId },
  });
  span.appendChild(renderAstFragment(node.children));
  return span;
}

export function renderRestNode(node: RestNode): HTMLSpanElement {
  return el('span', {
    className: 'swara-rest',
    text: node.symbol,
  });
}

/** Render a single `SwaraInline` AST node into a safe DOM Node. */
export function renderSwaraInline(node: SwaraInline): Node {
  switch (node.kind) {
    case 'note':
      return renderNoteNode(node);
    case 'kan':
      return renderKanNode(node);
    case 'group':
      return renderGroupNode(node);
    case 'meend':
      return renderMeendNode(node);
    case 'ornament':
      return renderOrnamentNode(node);
    case 'rest':
      return renderRestNode(node);
    case 'text':
      return document.createTextNode(node.value);
  }
}

/** Render an AST slice into a `DocumentFragment` without touching `innerHTML`. */
export function renderAstFragment(nodes: readonly SwaraInline[]): DocumentFragment {
  const frag = document.createDocumentFragment();
  for (const node of nodes) {
    frag.appendChild(renderSwaraInline(node));
  }
  return frag;
}

/** Replace container contents safely with rendered AST DOM nodes. */
export function renderAstToContainer(container: HTMLElement, nodes: readonly SwaraInline[]): void {
  clearNode(container);
  container.appendChild(renderAstFragment(nodes));
}
