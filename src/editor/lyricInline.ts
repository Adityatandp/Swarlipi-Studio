import type { LyricInlineSpan } from '../core';

/**
 * Render plain-text lyric content with optional inline `group` / `meend`
 * wrap spans using pure DOM nodes (zero `innerHTML`).
 * Supports multiple spans and nested group+meend spans cleanly.
 */
export function renderLyricToContainer(
  container: HTMLElement,
  lyric: string,
  spans?: readonly LyricInlineSpan[],
): void {
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
  if (!lyric) {
    return;
  }

  const valid = (spans ?? [])
    .filter(
      (s) =>
        (s.kind === 'group' || s.kind === 'meend') &&
        Number.isInteger(s.start) &&
        Number.isInteger(s.end) &&
        s.start >= 0 &&
        s.end > s.start &&
        s.end <= lyric.length,
    )
    .sort((a, b) => a.start - b.start || b.end - a.end);

  if (valid.length === 0) {
    container.appendChild(document.createTextNode(lyric));
    return;
  }

  // Sweep-line event tree for clean nesting of overlapping/nested spans.
  const boundaries = new Set<number>([0, lyric.length]);
  for (const s of valid) {
    boundaries.add(s.start);
    boundaries.add(s.end);
  }
  const points = Array.from(boundaries).sort((a, b) => a - b);

  // Track active spans from outer to inner.
  for (let i = 0; i < points.length - 1; i += 1) {
    const segStart = points[i]!;
    const segEnd = points[i + 1]!;
    if (segEnd <= segStart) continue;
    const text = lyric.slice(segStart, segEnd);
    const active = valid.filter((s) => s.start <= segStart && s.end >= segEnd);

    let node: Node = document.createTextNode(text);
    // Wrap innermost -> outermost so longer spans stay outside.
    for (let j = active.length - 1; j >= 0; j -= 1) {
      const span = document.createElement('span');
      span.className = active[j]!.kind === 'group' ? 'swara-group' : 'swara-meend';
      span.dataset['lyricSpan'] = active[j]!.kind;
      span.appendChild(node);
      node = span;
    }
    container.appendChild(node);
  }
}

/**
 * Parse a lyric cell DOM back into plain text + optional `lyricSpans`.
 * Preserves multiple groups/meends and nested group+meend spans safely.
 */
export function parseLyricDom(container: HTMLElement): {
  lyric: string;
  lyricSpans?: LyricInlineSpan[];
} {
  let lyric = '';
  const spans: LyricInlineSpan[] = [];

  const walk = (node: Node, depth: number): void => {
    if (depth > 32) return;
    if (node.nodeType === Node.TEXT_NODE) {
      lyric += (node.nodeValue ?? '').replace(/\u00a0/g, ' ');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }
    const el = node as HTMLElement;
    const isGroup = el.classList.contains('swara-group');
    const isMeend = el.classList.contains('swara-meend');
    const start = lyric.length;

    for (const child of Array.from(el.childNodes)) {
      walk(child, depth + 1);
    }

    const end = lyric.length;
    if (end > start) {
      if (isGroup) {
        spans.push({ kind: 'group', start, end });
      }
      if (isMeend) {
        spans.push({ kind: 'meend', start, end });
      }
    }
  };

  for (const child of Array.from(container.childNodes)) {
    walk(child, 0);
  }

  // Normalize contiguous identical spans emitted by the sweep-line renderer.
  spans.sort((a, b) => a.start - b.start || a.end - b.end || a.kind.localeCompare(b.kind));
  const merged: LyricInlineSpan[] = [];
  for (const span of spans) {
    let prev: LyricInlineSpan | undefined;
    for (let i = merged.length - 1; i >= 0; i -= 1) {
      const candidate = merged[i]!;
      if (candidate.kind === span.kind && candidate.end === span.start) {
        prev = candidate;
        break;
      }
    }
    if (prev) {
      prev.end = span.end;
    } else {
      merged.push({ ...span });
    }
  }

  return merged.length > 0 ? { lyric, lyricSpans: merged } : { lyric };
}
