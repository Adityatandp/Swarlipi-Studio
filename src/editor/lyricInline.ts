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

  // Build a proper DOM nesting tree so outer arcs span continuously across inner spans
  // (fixes ((ab) cd), (ab (cd)), and nested group+meend rendering on lyrics).
  const appendTree = (
    parent: Node,
    rangeStart: number,
    rangeEnd: number,
    pool: readonly LyricInlineSpan[],
  ): void => {
    const ordered = [...pool].sort((a, b) => a.start - b.start || b.end - a.end);
    let pos = rangeStart;
    let idx = 0;

    while (idx < ordered.length) {
      const current = ordered[idx]!;
      idx += 1;

      const sStart = Math.max(current.start, pos);
      const sEnd = Math.min(current.end, rangeEnd);
      if (sEnd <= sStart) {
        continue;
      }

      if (sStart > pos) {
        parent.appendChild(document.createTextNode(lyric.slice(pos, sStart)));
      }

      // Collect spans that belong inside [sStart, sEnd]; split any rare crossing span.
      const inner: LyricInlineSpan[] = [];
      const remainder: LyricInlineSpan[] = [];
      while (idx < ordered.length) {
        const next = ordered[idx]!;
        if (next.start >= sEnd) {
          break;
        }
        idx += 1;
        const nStart = Math.max(next.start, sStart);
        if (next.end <= sEnd) {
          if (next.end > nStart) {
            inner.push({ kind: next.kind, start: nStart, end: next.end });
          }
        } else {
          if (sEnd > nStart) {
            inner.push({ kind: next.kind, start: nStart, end: sEnd });
          }
          remainder.push({ kind: next.kind, start: sEnd, end: next.end });
        }
      }

      const span = document.createElement('span');
      span.className = current.kind === 'group' ? 'swara-group' : 'swara-meend';
      span.dataset['lyricSpan'] = current.kind;
      appendTree(span, sStart, sEnd, inner);
      parent.appendChild(span);

      pos = sEnd;
      if (remainder.length > 0) {
        const rest = [...remainder, ...ordered.slice(idx)];
        appendTree(parent, pos, rangeEnd, rest);
        return;
      }
    }

    if (pos < rangeEnd) {
      parent.appendChild(document.createTextNode(lyric.slice(pos, rangeEnd)));
    }
  };

  appendTree(container, 0, lyric.length, valid);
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
