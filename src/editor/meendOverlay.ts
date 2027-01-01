import type { CrossBeatMeend } from '../core';
import { clearNode, svg } from '../ui/dom';

export interface OverlaySpan extends CrossBeatMeend {
  continuesLeft?: boolean;
  continuesRight?: boolean;
}

export interface AvartanOverlaySpans {
  meendSpans?: readonly OverlaySpan[];
  groupSpans?: readonly OverlaySpan[];
  lyricMeendSpans?: readonly OverlaySpan[];
  lyricGroupSpans?: readonly OverlaySpan[];
}

export function hasAnyOverlaySpans(spans: AvartanOverlaySpans | undefined): boolean {
  if (!spans) return false;
  return Boolean(
    spans.meendSpans?.length ||
    spans.groupSpans?.length ||
    spans.lyricMeendSpans?.length ||
    spans.lyricGroupSpans?.length,
  );
}

/**
 * Assign vertical stacking lanes to overlapping spans so multiple groups/meends
 * on the same row render as cleanly separated parallel arcs.
 */
function assignLanes(spans: readonly CrossBeatMeend[]): Array<{
  span: CrossBeatMeend;
  lane: number;
}> {
  const sorted = [...spans].sort(
    (a, b) => a.startBeat - b.startBeat || b.endBeat - b.startBeat - (a.endBeat - a.startBeat),
  );
  const laneEnds: number[] = [];
  return sorted.map((span) => {
    let lane = laneEnds.findIndex((endBeat) => endBeat < span.startBeat);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(span.endBeat);
    } else {
      laneEnds[lane] = span.endBeat;
    }
    return { span, lane };
  });
}

/**
 * Renders crisp SVG quadratic Bezier arcs for cross-beat Meend (top) and Group (bottom)
 * spans on both Swara and Lyric rows, with automatic lane stacking for multi-spans.
 */
export function renderMeendOverlay(
  wrapper: HTMLElement,
  spans: readonly CrossBeatMeend[] | AvartanOverlaySpans | undefined,
): SVGSVGElement | null {
  const normalized: AvartanOverlaySpans = Array.isArray(spans)
    ? { meendSpans: spans }
    : ((spans as AvartanOverlaySpans | undefined) ?? {});

  const existing = wrapper.querySelector<SVGSVGElement>(':scope > .meend-overlay');
  if (!hasAnyOverlaySpans(normalized)) {
    existing?.remove();
    return null;
  }

  const overlay =
    existing ??
    svg('svg', {
      class: 'meend-overlay',
      'aria-hidden': 'true',
      focusable: 'false',
    });

  if (!existing) {
    wrapper.appendChild(overlay);
  }

  drawOverlayPaths(wrapper, overlay, normalized);
  return overlay;
}

export function drawMeendPaths(
  wrapper: HTMLElement,
  overlay: SVGSVGElement,
  spans: readonly CrossBeatMeend[] | AvartanOverlaySpans,
): void {
  const normalized: AvartanOverlaySpans = Array.isArray(spans)
    ? { meendSpans: spans }
    : (spans as AvartanOverlaySpans);
  drawOverlayPaths(wrapper, overlay, normalized);
}

function drawOverlayPaths(
  wrapper: HTMLElement,
  overlay: SVGSVGElement,
  allSpans: AvartanOverlaySpans,
): void {
  clearNode(overlay);

  const series: Array<{
    spans: readonly CrossBeatMeend[];
    kind: 'meend' | 'group';
    field: 'swaras' | 'lyric';
  }> = [
    { spans: allSpans.meendSpans ?? [], kind: 'meend', field: 'swaras' },
    { spans: allSpans.groupSpans ?? [], kind: 'group', field: 'swaras' },
    { spans: allSpans.lyricMeendSpans ?? [], kind: 'meend', field: 'lyric' },
    { spans: allSpans.lyricGroupSpans ?? [], kind: 'group', field: 'lyric' },
  ];

  const wrapperRect = wrapper.getBoundingClientRect();
  if (wrapperRect.width <= 0 || wrapperRect.height <= 0) {
    // Emit semantic path elements in headless/jsdom environments so structure is inspectable.
    const count = Math.max(1, wrapper.querySelectorAll('.beat-cell').length);
    overlay.setAttribute('viewBox', `0 0 ${count * 50} 120`);
    for (const group of series) {
      for (const { span, lane } of assignLanes(group.spans)) {
        const x1 = (span.startBeat + 0.3) * 50;
        const x2 = (span.endBeat + 0.7) * 50;
        const midX = (x1 + x2) / 2;
        const laneOffset = lane * 8;
        const baseY =
          group.field === 'lyric'
            ? group.kind === 'meend'
              ? 68
              : 96
            : group.kind === 'meend'
              ? 34
              : 58;
        const y = group.kind === 'meend' ? baseY - laneOffset : baseY + laneOffset;
        const ctrlY = group.kind === 'meend' ? y - 16 : y + 14;
        const path = svg('path', {
          class: group.kind === 'group' ? 'group-arc' : 'meend-arc',
          d: `M ${x1} ${y} Q ${midX} ${ctrlY} ${x2} ${y}`,
          fill: 'none',
          stroke: group.kind === 'meend' ? '#6e1b28' : '#181310',
          'stroke-width': '1.8',
          'stroke-linecap': 'round',
          'data-meend-id': span.id,
          'data-span-kind': group.kind,
          'data-span-field': group.field,
          'data-span-lane': lane,
          'data-start-beat': span.startBeat,
          'data-end-beat': span.endBeat,
        });
        overlay.appendChild(path);
      }
    }
    return;
  }

  const gridEl = wrapper.querySelector<HTMLElement>('.avartan-grid');
  const overlayW = Math.max(wrapperRect.width, gridEl?.scrollWidth ?? 0);
  const overlayH = Math.max(wrapperRect.height, gridEl?.scrollHeight ?? 0);

  overlay.setAttribute('viewBox', `0 0 ${overlayW} ${overlayH}`);
  overlay.setAttribute('width', String(overlayW));
  overlay.setAttribute('height', String(overlayH));
  overlay.style.width = `${overlayW}px`;
  overlay.style.height = `${overlayH}px`;

  for (const group of series) {
    const cellClass = group.field === 'lyric' ? '.cell-lyric' : '.cell-swara';
    const allCells = Array.from(wrapper.querySelectorAll<HTMLElement>(cellClass));
    for (const { span, lane } of assignLanes(group.spans)) {
      const startCell =
        wrapper.querySelector<HTMLElement>(`${cellClass}[data-beat-index="${span.startBeat}"]`) ??
        allCells[span.startBeat] ??
        null;
      const endCell =
        wrapper.querySelector<HTMLElement>(`${cellClass}[data-beat-index="${span.endBeat}"]`) ??
        allCells[span.endBeat] ??
        null;
      if (!startCell || !endCell) {
        continue;
      }

      const startRect = startCell.getBoundingClientRect();
      const endRect = endCell.getBoundingClientRect();
      if (startRect.width === 0 || endRect.width === 0) {
        continue;
      }

      const cellFontSize = parseFloat(window.getComputedStyle(startCell).fontSize) || 16;
      const strokeWidth = Math.max(0.85, Math.min(1.45, cellFontSize * 0.08));
      const overlaySpan = span as OverlaySpan;
      const x1 = overlaySpan.continuesLeft
        ? startRect.left - wrapperRect.left + 2
        : startRect.left - wrapperRect.left + startRect.width * 0.42;
      const x2 = overlaySpan.continuesRight
        ? endRect.right - wrapperRect.left - 2
        : endRect.left - wrapperRect.left + endRect.width * 0.58;
      const midX = (x1 + x2) / 2;
      const laneStep = Math.max(4.5, cellFontSize * 0.38);
      const isSwaraGroup = group.kind === 'group' && group.field === 'swaras';
      const arcHeight = isSwaraGroup
        ? Math.min(cellFontSize * 0.35, Math.max(cellFontSize * 0.18, Math.abs(x2 - x1) * 0.025))
        : Math.min(cellFontSize * 0.9, Math.max(cellFontSize * 0.42, Math.abs(x2 - x1) * 0.055));

      const laneArcHeight = arcHeight * Math.max(0.55, 1 - lane * 0.14);

      let yBase: number;
      let yCtrl: number;
      if (group.kind === 'meend') {
        const padTop = parseFloat(window.getComputedStyle(startCell).paddingTop) || 0;
        const topOffset = group.field === 'lyric' ? 3 : Math.max(6, padTop - 2);
        yBase = Math.max(4, startRect.top - wrapperRect.top + topOffset - lane * laneStep);
        yCtrl = Math.max(1, yBase - laneArcHeight);
      } else {
        const padBottom = parseFloat(window.getComputedStyle(startCell).paddingBottom) || 0;
        const bottomOffset = group.field === 'lyric' ? 3 : Math.max(6, padBottom - 3);
        yBase = Math.min(
          wrapperRect.height - 4,
          startRect.bottom - wrapperRect.top - bottomOffset + lane * laneStep,
        );
        yCtrl = Math.min(wrapperRect.height - 2, yBase + laneArcHeight);
      }

      const path = svg('path', {
        class: group.kind === 'group' ? 'group-arc' : 'meend-arc',
        d: `M ${x1.toFixed(1)} ${yBase.toFixed(1)} Q ${midX.toFixed(1)} ${yCtrl.toFixed(1)} ${x2.toFixed(1)} ${yBase.toFixed(1)}`,
        fill: 'none',
        stroke: group.kind === 'meend' ? '#6e1b28' : '#181310',
        'stroke-width': strokeWidth.toFixed(2),
        'stroke-linecap': 'round',
        'data-meend-id': span.id,
        'data-span-kind': group.kind,
        'data-span-field': group.field,
        'data-span-lane': lane,
        'data-start-beat': span.startBeat,
        'data-end-beat': span.endBeat,
      });
      overlay.appendChild(path);
    }
  }
}

/** Attach a ResizeObserver/window resize listener to keep cross-beat arcs aligned. */
export function observeMeendOverlays(root: HTMLElement): () => void {
  let rafId = 0;
  const runRedraw = () => {
    rafId = 0;
    const wrappers = root.querySelectorAll<HTMLElement>(
      '.avartan-wrapper[data-overlay-spans], .avartan-wrapper[data-meend-spans]',
    );
    for (const wrapper of Array.from(wrappers)) {
      const overlay = wrapper.querySelector<SVGSVGElement>(':scope > .meend-overlay');
      const raw = wrapper.dataset['overlaySpans'] ?? wrapper.dataset['meendSpans'];
      if (!overlay || !raw) {
        continue;
      }
      try {
        const parsed = JSON.parse(raw) as CrossBeatMeend[] | AvartanOverlaySpans;
        drawMeendPaths(wrapper, overlay, parsed);
      } catch {
        // Ignore malformed dataset values defensively.
      }
    }
  };

  const redrawAll = () => {
    if (typeof requestAnimationFrame !== 'function') {
      runRedraw();
      return;
    }
    if (rafId !== 0) {
      return;
    }
    rafId = requestAnimationFrame(runRedraw);
  };

  window.addEventListener('resize', redrawAll);
  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(redrawAll);
    observer.observe(root);
  }

  return () => {
    if (rafId !== 0 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    window.removeEventListener('resize', redrawAll);
    observer?.disconnect();
  };
}
