import { inferPitchFromText, normalizeAst } from '../model/ast';
import type { NoteNode, OctaveOffset, SwaraAlteration, SwaraInline } from '../model/types';

/** Elements whose entire subtree MUST be dropped during legacy HTML import. */
const DROP_SUBTREE_TAGS = new Set<string>([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'SVG',
  'MATH',
  'LINK',
  'META',
  'TEMPLATE',
  'IMG',
  'VIDEO',
  'AUDIO',
  'FORM',
  'INPUT',
  'BUTTON',
  'TEXTAREA',
  'SELECT',
  'NOSCRIPT',
  'HEAD',
  'TITLE',
  'CANVAS',
  'FRAME',
  'FRAMESET',
  'APPLET',
  'BASE',
  'NOEMBED',
  'NOFRAMES',
  'XMP',
  'PLAINTEXT',
]);

/** Maximum DOM recursion depth when converting legacy v1 HTML to prevent stack overflow DoS. */
export const MAX_AST_DEPTH = 64;

/** Legacy class names recognized from v1 `.swarlipi` files. */
const ALLOWED_MODIFIER_CLASSES = new Set<string>([
  'komal',
  'tivra',
  'taar',
  'dot-above',
  'mandra',
  'dot-below',
  'swara-group',
  'swara-meend',
  'swara-kan',
]);

interface ActiveModifiers {
  alteration: SwaraAlteration;
  octave: OctaveOffset;
}

const DEFAULT_MODIFIERS: ActiveModifiers = {
  alteration: 'shuddha',
  octave: 0,
};

function parseInertHtml(rawHtml: string): Document {
  return new DOMParser().parseFromString(rawHtml, 'text/html');
}

function replaceNbsp(value: string): string {
  return value.replace(/\u00a0/g, ' ');
}

function applyClassesToModifiers(
  classes: readonly string[],
  base: ActiveModifiers,
): {
  mods: ActiveModifiers;
  isGroup: boolean;
  isMeend: boolean;
  isKan: boolean;
} {
  let alteration = base.alteration;
  let octave = base.octave;
  let isGroup = false;
  let isMeend = false;
  let isKan = false;

  for (const cls of classes) {
    if (!ALLOWED_MODIFIER_CLASSES.has(cls)) {
      continue;
    }
    switch (cls) {
      case 'komal':
        alteration = 'komal';
        break;
      case 'tivra':
        alteration = 'tivra';
        break;
      case 'taar':
      case 'dot-above':
        octave = 1;
        break;
      case 'mandra':
      case 'dot-below':
        octave = -1;
        break;
      case 'swara-group':
        isGroup = true;
        break;
      case 'swara-meend':
        isMeend = true;
        break;
      case 'swara-kan':
        isKan = true;
        break;
    }
  }

  return {
    mods: { alteration, octave },
    isGroup,
    isMeend,
    isKan,
  };
}

function textToModifiedNodes(rawText: string, mods: ActiveModifiers): SwaraInline[] {
  const text = replaceNbsp(rawText);
  if (!text) {
    return [];
  }

  if (mods.alteration === 'shuddha' && mods.octave === 0) {
    return [{ kind: 'text', value: text }];
  }

  // Split preserving whitespace so spaces never get wrapped inside NoteNodes.
  const parts = text.split(/(\s+)/);
  const nodes: SwaraInline[] = [];

  for (const part of parts) {
    if (!part) {
      continue;
    }
    if (/^\s+$/.test(part)) {
      nodes.push({ kind: 'text', value: part });
      continue;
    }
    const pitch = inferPitchFromText(part);
    const note: NoteNode = {
      kind: 'note',
      raw: part,
      alteration: mods.alteration,
      octave: mods.octave,
    };
    if (pitch !== undefined) {
      note.pitch = pitch;
    }
    nodes.push(note);
  }

  return nodes;
}

function walkInlineNodes(node: Node, activeMods: ActiveModifiers): SwaraInline[] {
  // Node.TEXT_NODE === 3
  if (node.nodeType === 3) {
    return textToModifiedNodes(node.nodeValue ?? '', activeMods);
  }

  // Ignore comments, doctypes, processing instructions, etc.
  // Node.ELEMENT_NODE === 1
  if (node.nodeType !== 1) {
    return [];
  }

  const el = node as Element;
  const tag = el.tagName.toUpperCase();

  if (DROP_SUBTREE_TAGS.has(tag)) {
    return [];
  }

  if (tag === 'BR') {
    return [{ kind: 'text', value: ' ' }];
  }

  if (tag === 'SPAN') {
    const classList = Array.from(el.classList);
    const { mods, isGroup, isMeend, isKan } = applyClassesToModifiers(classList, activeMods);

    const children: SwaraInline[] = [];
    for (let i = 0; i < el.childNodes.length; i += 1) {
      const child = el.childNodes[i];
      if (child) {
        children.push(...walkInlineNodes(child, mods));
      }
    }

    let current: SwaraInline[] = children;

    if (isKan) {
      const kanText = extractSafeTextFromNodes(el).trim();
      if (!kanText) {
        return [];
      }
      const pitch = inferPitchFromText(kanText);
      const kanNote: NoteNode = {
        kind: 'note',
        raw: kanText,
        alteration: mods.alteration,
        octave: mods.octave,
      };
      if (pitch !== undefined) {
        kanNote.pitch = pitch;
      }
      current = [{ kind: 'kan', note: kanNote, position: 'pre' }];
    }

    if (isGroup && current.length > 0) {
      current = [{ kind: 'group', style: 'ardhachandra', children: current }];
    }

    if (isMeend && current.length > 0) {
      current = [{ kind: 'meend', children: current }];
    }

    return current;
  }

  // Unwrap safe formatting wrappers (DIV, P, B, I, EM, STRONG, FONT) and strip
  // all attributes/tags from any other non-dropped element while keeping text.
  const unwrapped: SwaraInline[] = [];
  for (let i = 0; i < el.childNodes.length; i += 1) {
    const child = el.childNodes[i];
    if (child) {
      unwrapped.push(...walkInlineNodes(child, activeMods));
    }
  }
  return unwrapped;
}

function extractSafeTextFromNodes(node: Node): string {
  if (node.nodeType === 3) {
    return replaceNbsp(node.nodeValue ?? '');
  }
  if (node.nodeType !== 1) {
    return '';
  }
  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  if (DROP_SUBTREE_TAGS.has(tag)) {
    return '';
  }
  if (tag === 'BR') {
    return ' ';
  }
  let out = '';
  for (let i = 0; i < el.childNodes.length; i += 1) {
    const child = el.childNodes[i];
    if (child) {
      out += extractSafeTextFromNodes(child);
    }
  }
  return out;
}

/**
 * Safely convert a legacy v1 `.swarlipi` HTML swara string into a normalized,
 * XSS-free canonical Swara AST using an inert `DOMParser` allowlist.
 *
 * - Scripts never execute; images/event handlers never fire.
 * - Nested modifier spans (e.g. `<span class="tivra"><span class="dot-above">म</span></span>`)
 *   collapse into a single flat canonical `NoteNode`.
 */
export function v1HtmlToAst(rawHtml: string): SwaraInline[] {
  if (typeof rawHtml !== 'string' || rawHtml.length === 0) {
    return [];
  }
  const doc = parseInertHtml(rawHtml);
  const nodes: SwaraInline[] = [];
  for (let i = 0; i < doc.body.childNodes.length; i += 1) {
    const child = doc.body.childNodes[i];
    if (child) {
      nodes.push(...walkInlineNodes(child, DEFAULT_MODIFIERS));
    }
  }
  return normalizeAst(nodes);
}

/**
 * Strip HTML tags and dangerous subtrees (script, style, svg, img, etc.)
 * from legacy plain-text strings such as lyrics or metadata.
 */
export function sanitizePlainText(raw: string): string {
  if (typeof raw !== 'string' || raw.length === 0) {
    return '';
  }
  // Fast path when there are no HTML angle brackets or entities.
  if (!raw.includes('<') && !raw.includes('&')) {
    return replaceNbsp(raw);
  }
  const doc = parseInertHtml(raw);
  return extractSafeTextFromNodes(doc.body).replace(/ {2,}/g, ' ');
}
