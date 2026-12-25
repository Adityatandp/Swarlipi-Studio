import type { CrossBeatMeend } from '../core';
import { clearNode, svg } from '../ui/dom';

/**
 * Renders crisp SVG quadratic Bezier glide arcs for cross-beat `AvartanNode.meendSpans`
 * above the swara row, automatically recalculating on resize.
 */
export function renderMeendOverlay(
  wrapper: HTMLElement,
  spans: readonly CrossBeatMeend[] | undefined,
): SVGSVGElement | null {
  const existing = wrapper.querySelector<SVGSVGElement>(':scope > .meend-overlay');
  if (!spans || spans.length === 0) {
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

  drawMeendPaths(wrapper, overlay, spans);
  return overlay;
}

export function drawMeendPaths(
  wrapper: HTMLElement,
  overlay: SVGSVGElement,
  spans: readonly CrossBeatMeend[],
): void {
  clearNode(overlay);

  const wrapperRect = wrapper.getBoundingClientRect();
  if (wrapperRect.width <= 0 || wrapperRect.height <= 0) {
    // Still emit semantic path elements in headless/jsdom environments so structure is inspectable.
    const count = Math.max(1, wrapper.querySelectorAll('.beat-cell').length);
    overlay.setAttribute('viewBox', `0 0 ${count * 50} 100`);
    for (const span of spans) {
      const x1 = (span.startBeat + 0.3) * 50;
      const x2 = (span.endBeat + 0.7) * 50;
      const midX = (x1 + x2) / 2;
      const path = svg('path', {
        class: 'meend-arc',
        d: `M ${x1} 34 Q ${midX} 14 ${x2} 34`,
        'data-meend-id': span.id,
        'data-start-beat': span.startBeat,
        'data-end-beat': span.endBeat,
      });
      overlay.appendChild(path);
    }
    return;
  }

  overlay.setAttribute('viewBox', `0 0 ${wrapperRect.width} ${wrapperRect.height}`);
  overlay.setAttribute('width', String(wrapperRect.width));
  overlay.setAttribute('height', String(wrapperRect.height));

  for (const span of spans) {
    const startCell = wrapper.querySelector<HTMLElement>(
      `.cell-swara[data-beat-index="${span.startBeat}"]`,
    );
    const endCell = wrapper.querySelector<HTMLElement>(
      `.cell-swara[data-beat-index="${span.endBeat}"]`,
    );
    if (!startCell || !endCell) {
      continue;
    }

    const startRect = startCell.getBoundingClientRect();
    const endRect = endCell.getBoundingClientRect();
    if (startRect.width === 0 || endRect.width === 0) {
      continue;
    }

    const x1 = startRect.left - wrapperRect.left + startRect.width * 0.45;
    const x2 = endRect.left - wrapperRect.left + endRect.width * 0.55;
    const yBase = Math.max(14, startRect.top - wrapperRect.top + 14);
    const arcHeight = Math.min(20, Math.max(10, Math.abs(x2 - x1) * 0.08));
    const yCtrl = Math.max(2, yBase - arcHeight);
    const midX = (x1 + x2) / 2;

    const path = svg('path', {
      class: 'meend-arc',
      d: `M ${x1.toFixed(1)} ${yBase.toFixed(1)} Q ${midX.toFixed(1)} ${yCtrl.toFixed(1)} ${x2.toFixed(1)} ${yBase.toFixed(1)}`,
      'data-meend-id': span.id,
      'data-start-beat': span.startBeat,
      'data-end-beat': span.endBeat,
    });
    overlay.appendChild(path);
  }
}

/** Attach a ResizeObserver/window resize listener to keep cross-beat Meend arcs aligned. */
export function observeMeendOverlays(root: HTMLElement): () => void {
  const redrawAll = () => {
    const wrappers = root.querySelectorAll<HTMLElement>('.avartan-wrapper[data-meend-spans]');
    for (const wrapper of Array.from(wrappers)) {
      const overlay = wrapper.querySelector<SVGSVGElement>(':scope > .meend-overlay');
      const raw = wrapper.dataset['meendSpans'];
      if (!overlay || !raw) {
        continue;
      }
      try {
        const spans = JSON.parse(raw) as CrossBeatMeend[];
        if (Array.isArray(spans) && spans.length > 0) {
          drawMeendPaths(wrapper, overlay, spans);
        }
      } catch {
        // Ignore malformed dataset values defensively.
      }
    }
  };

  window.addEventListener('resize', redrawAll);
  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(redrawAll);
    observer.observe(root);
  }

  return () => {
    window.removeEventListener('resize', redrawAll);
    observer?.disconnect();
  };
}
