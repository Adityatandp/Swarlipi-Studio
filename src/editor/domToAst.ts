import {
  createNoteNode,
  inferPitchFromText,
  normalizeAst,
  type OctaveOffset,
  type OrnamentId,
  type SwaraAlteration,
  type SwaraInline,
} from '../core';

const DROPPED_SUBTREE_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'SVG',
  'MATH',
  'TEMPLATE',
  'NOSCRIPT',
  'HEAD',
  'LINK',
  'META',
  'IMG',
  'VIDEO',
  'AUDIO',
  'SOURCE',
  'TRACK',
  'CANVAS',
  'FORM',
  'INPUT',
  'BUTTON',
  'TEXTAREA',
  'SELECT',
]);

const REST_TOKENS = new Set(['-', '–', 'ऽ']);

const SWARA_SPLIT_RE = /(\s+|[-–ऽ]+|[^\s\-–ऽ,;:|()[\]{}]+|[,;:|()[\]{}]+)/gu;

function normalizeText(raw: string): string {
  return raw.replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ');
}

/** Sanitize plain-text lyric cell content (no markup, no NBSP, single line). */
export function sanitizeLyricText(raw: string): string {
  return raw.replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ');
}

function parseAlterationAttr(el: HTMLElement): SwaraAlteration {
  const attr = el.dataset['alteration'];
  if (attr === 'komal' || attr === 'tivra') {
    return attr;
  }
  if (el.classList.contains('tivra')) {
    return 'tivra';
  }
  if (el.classList.contains('komal')) {
    return 'komal';
  }
  return 'shuddha';
}

function parseOctaveAttr(el: HTMLElement): OctaveOffset {
  const attr = el.dataset['octave'];
  if (attr === '-2') return -2;
  if (attr === '-1') return -1;
  if (attr === '1') return 1;
  if (attr === '2') return 2;
  if (el.classList.contains('dot-above') || el.classList.contains('taar')) return 1;
  if (el.classList.contains('dot-below') || el.classList.contains('mandra')) return -1;
  return 0;
}

/** Convert plain text into `NoteNode` / `RestNode` / `TextNode` tokens while preserving spacing. */
export function parsePlainTextToAst(raw: string): SwaraInline[] {
  const normalized = normalizeText(raw);
  if (!normalized) {
    return [];
  }
  const tokens = normalized.match(SWARA_SPLIT_RE);
  if (!tokens) {
    return [{ kind: 'text', value: normalized }];
  }

  const out: SwaraInline[] = [];
  for (const token of tokens) {
    if (!token) {
      continue;
    }
    if (/^\s+$/u.test(token)) {
      out.push({ kind: 'text', value: token });
      continue;
    }
    if (REST_TOKENS.has(token)) {
      out.push({ kind: 'rest', symbol: token === '–' ? '-' : token });
      continue;
    }
    if (/^[-–ऽ]+$/u.test(token)) {
      for (const ch of token) {
        out.push({ kind: 'rest', symbol: ch === '–' ? '-' : ch });
      }
      continue;
    }
    const pitch = inferPitchFromText(token);
    if (pitch) {
      out.push(createNoteNode(token));
    } else {
      out.push({ kind: 'text', value: token });
    }
  }
  return out;
}

function extractFlatNoteModifiers(
  el: HTMLElement,
  inheritedAlt: SwaraAlteration,
  inheritedOct: OctaveOffset,
): { alteration: SwaraAlteration; octave: OctaveOffset } {
  const elAlt = parseAlterationAttr(el);
  const elOct = parseOctaveAttr(el);
  return {
    alteration: elAlt !== 'shuddha' ? elAlt : inheritedAlt,
    octave: elOct !== 0 ? elOct : inheritedOct,
  };
}

const MAX_AST_DEPTH = 64;

function parseNoteSpan(
  el: HTMLElement,
  inheritedAlt: SwaraAlteration,
  inheritedOct: OctaveOffset,
  depth: number,
): SwaraInline[] {
  if (depth >= MAX_AST_DEPTH) {
    return [];
  }
  const mods = extractFlatNoteModifiers(el, inheritedAlt, inheritedOct);
  const out: SwaraInline[] = [];

  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const value = normalizeText(child.nodeValue ?? '');
      if (!value) {
        continue;
      }
      // Split off trailing/leading whitespace or punctuation so modifiers never wrap punctuation.
      const parts = value.match(/(\s+|[^\s,;:|()[\]{}\-–ऽ]+|[,;:|()[\]{}\-–ऽ]+)/gu) ?? [value];
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/u.test(part) || /^[,;:|()[\]{}]+$/u.test(part)) {
          out.push({ kind: 'text', value: part });
        } else if (/^[-–ऽ]+$/u.test(part)) {
          for (const ch of part) {
            out.push({ kind: 'rest', symbol: ch === '–' ? '-' : ch });
          }
        } else {
          out.push(
            createNoteNode(part, {
              alteration: mods.alteration,
              octave: mods.octave,
            }),
          );
        }
      }
      continue;
    }

    if (child.nodeType === Node.ELEMENT_NODE) {
      out.push(...parseElementNode(child as HTMLElement, mods.alteration, mods.octave, depth + 1));
    }
  }

  return out;
}

function parseKanSpan(el: HTMLElement, depth: number): SwaraInline[] {
  if (depth >= MAX_AST_DEPTH) {
    return [];
  }
  const pos = el.dataset['kanPos'] === 'post' ? 'post' : 'pre';
  const inner = parseChildNodes(el, 'shuddha', 0, depth + 1);

  // Find the first note token (or fallback to raw trimmed text).
  const firstNote = inner.find((n) => n.kind === 'note');
  if (firstNote && firstNote.kind === 'note') {
    const trimmed = firstNote.raw.trim();
    if (!trimmed) {
      return [];
    }
    return [
      {
        kind: 'kan',
        position: pos,
        note: createNoteNode(trimmed, {
          alteration: firstNote.alteration,
          octave: firstNote.octave,
        }),
      },
    ];
  }

  const raw = normalizeText(el.textContent ?? '').trim();
  if (!raw) {
    return [];
  }
  return [
    {
      kind: 'kan',
      position: pos,
      note: createNoteNode(raw),
    },
  ];
}

function parseElementNode(
  el: HTMLElement,
  inheritedAlt: SwaraAlteration,
  inheritedOct: OctaveOffset,
  depth: number,
): SwaraInline[] {
  if (depth >= MAX_AST_DEPTH) {
    return [];
  }
  const tag = el.tagName.toUpperCase();

  if (DROPPED_SUBTREE_TAGS.has(tag)) {
    return [];
  }
  if (tag === 'BR') {
    return [];
  }

  if (tag === 'SPAN') {
    if (el.classList.contains('swara-kan')) {
      return parseKanSpan(el, depth);
    }
    if (el.classList.contains('swara-group')) {
      const children = parseChildNodes(el, inheritedAlt, inheritedOct, depth + 1);
      if (children.length === 0) return [];
      const divisionAttr = el.dataset['division'];
      const division = divisionAttr ? Number(divisionAttr) : undefined;
      return [
        {
          kind: 'group',
          style: 'ardhachandra',
          ...(division && Number.isFinite(division) && division > 0 ? { division } : {}),
          children,
        },
      ];
    }
    if (el.classList.contains('swara-meend')) {
      const children = parseChildNodes(el, inheritedAlt, inheritedOct, depth + 1);
      if (children.length === 0) return [];
      const spanId = el.dataset['spanId'];
      return [
        {
          kind: 'meend',
          ...(spanId ? { spanId } : {}),
          children,
        },
      ];
    }
    if (el.classList.contains('swara-ornament')) {
      const children = parseChildNodes(el, inheritedAlt, inheritedOct, depth + 1);
      if (children.length === 0) return [];
      const ornamentId = (el.dataset['ornament'] ?? 'khatka') as OrnamentId;
      return [
        {
          kind: 'ornament',
          ornamentId,
          children,
        },
      ];
    }
    if (el.classList.contains('swara-rest')) {
      const sym = normalizeText(el.textContent ?? '').trim();
      return sym ? [{ kind: 'rest', symbol: sym === '–' ? '-' : sym }] : [];
    }
    if (
      el.classList.contains('swara-note') ||
      el.classList.contains('komal') ||
      el.classList.contains('tivra') ||
      el.classList.contains('dot-above') ||
      el.classList.contains('taar') ||
      el.classList.contains('dot-below') ||
      el.classList.contains('mandra')
    ) {
      return parseNoteSpan(el, inheritedAlt, inheritedOct, depth);
    }
  }

  // Unwrap stray <div>, <p>, <b>, etc. keeping only safe text/canonical descendants.
  return parseChildNodes(el, inheritedAlt, inheritedOct, depth + 1);
}

function parseChildNodes(
  parent: Node,
  inheritedAlt: SwaraAlteration,
  inheritedOct: OctaveOffset,
  depth: number,
): SwaraInline[] {
  if (depth >= MAX_AST_DEPTH) {
    return [];
  }
  const nodes: SwaraInline[] = [];
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const raw = child.nodeValue ?? '';
      if (inheritedAlt !== 'shuddha' || inheritedOct !== 0) {
        const cleaned = normalizeText(raw);
        if (cleaned.trim()) {
          nodes.push(createNoteNode(cleaned, { alteration: inheritedAlt, octave: inheritedOct }));
        } else if (cleaned) {
          nodes.push({ kind: 'text', value: cleaned });
        }
      } else {
        nodes.push(...parsePlainTextToAst(raw));
      }
      continue;
    }

    if (child.nodeType === Node.ELEMENT_NODE) {
      nodes.push(...parseElementNode(child as HTMLElement, inheritedAlt, inheritedOct, depth + 1));
    }
  }
  return nodes;
}

/**
 * Parse a live editable swara cell's `childNodes` into a clean, canonical,
 * XSS-free `SwaraInline[]` AST array.
 */
export function domToAst(container: HTMLElement): SwaraInline[] {
  return normalizeAst(parseChildNodes(container, 'shuddha', 0, 0));
}
