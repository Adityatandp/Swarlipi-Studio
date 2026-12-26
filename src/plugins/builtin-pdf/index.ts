import {
  getPdfPageRanges,
  getPdfProtectedAreas,
  sanitizeFilename,
  type PdfPageRange,
  type PluginContext,
  type SwarlipiDocument,
  type SwarlipiPlugin,
} from '../../core';
import { drawMeendPaths } from '../../editor/meendOverlay';
import { el, svg } from '../../ui/dom';

const PDF_STAGE_WIDTH_PX = 1050;
const A4_LANDSCAPE_WIDTH_MM = 297;
const A4_LANDSCAPE_HEIGHT_MM = 210;
const MARGIN_LEFT_MM = 10;
const MARGIN_RIGHT_MM = 10;
const MARGIN_TOP_MM = 10;
const MARGIN_BOTTOM_MM = 14;
const CONTENT_WIDTH_MM = A4_LANDSCAPE_WIDTH_MM - MARGIN_LEFT_MM - MARGIN_RIGHT_MM;
const CONTENT_HEIGHT_MM = A4_LANDSCAPE_HEIGHT_MM - MARGIN_TOP_MM - MARGIN_BOTTOM_MM;

/**
 * Slice a rendered canvas vertically onto a white-backed temporary canvas before
 * JPEG encoding so transparent regions never turn dark/black (fixes Bug #9).
 */
export function renderPdfSliceToDataUrl(
  sourceCanvas: HTMLCanvasElement,
  range: PdfPageRange,
  quality = 0.96,
): string {
  const startY = Math.max(0, Math.floor(range.start));
  const sliceHeight = Math.max(1, Math.round(range.end - startY));
  const sliceCanvas = document.createElement('canvas');
  sliceCanvas.width = Math.max(1, sourceCanvas.width);
  sliceCanvas.height = sliceHeight;

  const ctx = sliceCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
    ctx.drawImage(
      sourceCanvas,
      0,
      startY,
      sourceCanvas.width,
      Math.min(sliceHeight, sourceCanvas.height - startY),
      0,
      0,
      sourceCanvas.width,
      Math.min(sliceHeight, sourceCanvas.height - startY),
    );
  }

  return sliceCanvas.toDataURL('image/jpeg', quality);
}

/**
 * Safely clone the live `.sheet-paper` element onto an off-screen `1050px` fixed-width
 * stage using pure DOM `cloneNode(true)` (ZERO `innerHTML`), syncing print-mirror
 * metadata text values so long inputs wrap cleanly without horizontal truncation (fixes Bug #9 & A8).
 */
export function buildPdfExportStage(sourceSheet: HTMLElement): HTMLElement {
  const stage = document.createElement('div');
  stage.className = 'pdf-export-stage';
  stage.setAttribute('aria-hidden', 'true');
  stage.style.width = `${PDF_STAGE_WIDTH_PX}px`;

  const clone = sourceSheet.cloneNode(true) as HTMLElement;

  // Sync live title value into the cloned `.meta-title-print` mirror.
  const liveTitle = sourceSheet.querySelector<HTMLInputElement>('#metaTitle');
  const cloneTitlePrint = clone.querySelector<HTMLElement>('.meta-title-print');
  if (liveTitle && cloneTitlePrint) {
    cloneTitlePrint.textContent = liveTitle.value;
  }

  // Sync section title mirrors cleanly without duplicating `.section-title-print`.
  const liveSectionTitles = sourceSheet.querySelectorAll<HTMLInputElement>('.section-title-input');
  const cloneSectionTitles = clone.querySelectorAll<HTMLInputElement>('.section-title-input');
  cloneSectionTitles.forEach((input, idx) => {
    const liveVal = liveSectionTitles[idx]?.value ?? input.value;
    const siblingPrint = input.parentElement?.querySelector<HTMLElement>('.section-title-print');
    if (siblingPrint) {
      siblingPrint.textContent = liveVal;
      input.remove();
    } else {
      const heading = el('div', {
        className: 'section-title-print',
        lang: input.lang || 'hi',
        text: liveVal,
        style: {
          fontWeight: '700',
          fontSize: '1.05rem',
          color: '#6e1b28',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
        },
      });
      input.replaceWith(heading);
    }
  });

  // Remove interactive chrome and editor affordances inside cloned tree cleanly.
  clone.querySelectorAll('.no-print, .no-pdf').forEach((node) => node.remove());
  clone
    .querySelectorAll('.beat-cell.selected')
    .forEach((node) => node.classList.remove('selected'));
  clone.querySelectorAll('[contenteditable]').forEach((node) => {
    node.setAttribute('contenteditable', 'false');
    node.setAttribute('spellcheck', 'false');
  });

  stage.appendChild(clone);
  return stage;
}

/**
 * Recalculate any cross-beat SVG `.meend-overlay` arcs against the fixed `1050px`
 * PDF stage geometry so arcs match cell centers accurately even when exported from a phone.
 */
function reflowStageMeendOverlays(sourceSheet: HTMLElement, stage: HTMLElement): void {
  const selector = '.avartan-wrapper[data-overlay-spans], .avartan-wrapper[data-meend-spans]';
  const sourceWrappers = sourceSheet.querySelectorAll<HTMLElement>(selector);
  const stageWrappers = stage.querySelectorAll<HTMLElement>(selector);

  stageWrappers.forEach((wrapper, index) => {
    const overlay = wrapper.querySelector<SVGSVGElement>(':scope > .meend-overlay');
    const raw =
      sourceWrappers[index]?.dataset['overlaySpans'] ??
      sourceWrappers[index]?.dataset['meendSpans'] ??
      wrapper.dataset['overlaySpans'] ??
      wrapper.dataset['meendSpans'];
    if (!overlay || !raw) return;
    try {
      const spans = JSON.parse(raw) as Parameters<typeof drawMeendPaths>[2];
      drawMeendPaths(wrapper, overlay, spans);
    } catch {
      // Keep cloned overlay if span metadata cannot be parsed.
    }
  });
}

export interface PdfExportDependencies {
  loadHtml2Canvas?: () => Promise<
    (element: HTMLElement, options?: Record<string, unknown>) => Promise<HTMLCanvasElement>
  >;
  loadJsPdf?: () => Promise<
    new (options: { orientation: 'landscape'; unit: 'mm'; format: 'a4' }) => {
      internal: { pageSize: { getWidth(): number; getHeight(): number } };
      addPage(): void;
      addImage(imageData: string, format: string, x: number, y: number, w: number, h: number): void;
      setFontSize(size: number): void;
      setTextColor(r: number, g: number, b: number): void;
      text(
        text: string,
        x: number,
        y: number,
        options?: { align?: 'left' | 'center' | 'right' },
      ): void;
      save(filename: string): void;
    }
  >;
  waitForFonts?: () => Promise<unknown>;
}

/**
 * Render the active `.sheet-paper` to a multi-page A4 landscape PDF file using
 * lazy-loaded `html2canvas-pro` and `jspdf`.
 */
export async function exportSheetToPdf(
  doc: SwarlipiDocument,
  sourceSheet: HTMLElement,
  deps: PdfExportDependencies = {},
): Promise<{ pages: number; filename: string } | { pages: 0; empty: true }> {
  const loadHtml2Canvas =
    deps.loadHtml2Canvas ??
    (async () => {
      const mod = await import('html2canvas-pro');
      return mod.default as (
        element: HTMLElement,
        options?: Record<string, unknown>,
      ) => Promise<HTMLCanvasElement>;
    });

  const loadJsPdf =
    deps.loadJsPdf ??
    (async () => {
      const mod = await import('jspdf');
      return mod.jsPDF;
    });

  const [html2canvas, JsPdfCtor] = await Promise.all([loadHtml2Canvas(), loadJsPdf()]);

  if (deps.waitForFonts) {
    await deps.waitForFonts();
  } else if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const stage = buildPdfExportStage(sourceSheet);
  document.body.appendChild(stage);

  try {
    if (typeof requestAnimationFrame === 'function') {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }

    reflowStageMeendOverlays(sourceSheet, stage);

    const containerWidth = stage.getBoundingClientRect().width || PDF_STAGE_WIDTH_PX;
    const protectedAreas = getPdfProtectedAreas(stage);

    const canvas = await html2canvas(stage, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: PDF_STAGE_WIDTH_PX,
    });

    const pageHeightPx = (CONTENT_HEIGHT_MM / CONTENT_WIDTH_MM) * containerWidth;
    const ranges = getPdfPageRanges(
      { width: canvas.width, height: canvas.height },
      containerWidth,
      pageHeightPx,
      protectedAreas,
    );

    if (ranges.length === 0) {
      return { pages: 0, empty: true };
    }

    const pdf = new JsPdfCtor({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();

    ranges.forEach((range, index) => {
      if (index > 0) {
        pdf.addPage();
      }
      const dataUrl = renderPdfSliceToDataUrl(canvas, range, 0.96);
      const sliceHeightPx = Math.max(1, range.end - range.start);
      const rawHeightMm = (sliceHeightPx / canvas.width) * CONTENT_WIDTH_MM;
      const renderedHeightMm = Math.min(CONTENT_HEIGHT_MM, rawHeightMm);

      pdf.addImage(
        dataUrl,
        'JPEG',
        MARGIN_LEFT_MM,
        MARGIN_TOP_MM,
        CONTENT_WIDTH_MM,
        renderedHeightMm,
      );

      // Footer stamped safely inside bottom margin (never collides with notation slice).
      pdf.setFontSize(8.5);
      pdf.setTextColor(102, 86, 75);
      pdf.text('Swarlipi Studio', MARGIN_LEFT_MM, pageHeightMm - 6, { align: 'left' });
      pdf.text(
        `Page ${index + 1} of ${ranges.length}`,
        pageWidthMm - MARGIN_RIGHT_MM,
        pageHeightMm - 6,
        { align: 'right' },
      );
    });

    const filename = `${sanitizeFilename(doc.meta.title)}.pdf`;
    pdf.save(filename);
    return { pages: ranges.length, filename };
  } finally {
    stage.remove();
  }
}

export interface BuiltinPdfPluginOptions {
  onBeforeExport?: () => void;
  getSheetElement?: () => HTMLElement | null;
  deps?: PdfExportDependencies;
}

export function createBuiltinPdfPlugin(options: BuiltinPdfPluginOptions = {}): SwarlipiPlugin {
  return {
    id: 'builtin-pdf',
    version: '2.0.0',
    description:
      'Dual PDF export: vector @media print and lazy-loaded html2canvas-pro + jsPDF download',
    activate(ctx: PluginContext) {
      let exporting = false;
      let exportBtnRef: HTMLButtonElement | null = null;

      const handlePrint = () => {
        options.onBeforeExport?.();
        window.print();
      };

      const handleExportPdf = async () => {
        if (exporting) return;
        options.onBeforeExport?.();

        const sheet =
          options.getSheetElement?.() ?? document.querySelector<HTMLElement>('.sheet-paper');
        if (!sheet) {
          ctx.toast('Could not find the notation sheet to export.', 'error');
          return;
        }

        exporting = true;
        if (exportBtnRef) {
          exportBtnRef.disabled = true;
          exportBtnRef.dataset['busy'] = 'true';
        }
        ctx.toast('Generating PDF…', 'info');

        try {
          const outcome = await exportSheetToPdf(ctx.store.getState(), sheet, options.deps);
          if ('empty' in outcome && outcome.empty) {
            ctx.toast('Nothing to export — composition sheet is empty.', 'warning');
          } else if ('filename' in outcome) {
            ctx.toast(`Exported "${outcome.filename}" (${outcome.pages} page(s)).`, 'success');
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'PDF export failed.';
          ctx.toast(`PDF export failed: ${msg}`, 'error');
        } finally {
          exporting = false;
          if (exportBtnRef) {
            exportBtnRef.disabled = false;
            delete exportBtnRef.dataset['busy'];
          }
        }
      };

      const unregPdfExporter = ctx.exporters.register({
        id: 'pdf-client',
        label: 'PDF Document (.pdf)',
        description: 'Client-side A4 landscape PDF via lazy-loaded html2canvas-pro + jsPDF',
        mimeType: 'application/pdf',
        extension: 'pdf',
        export: async (doc) => {
          const sheet =
            options.getSheetElement?.() ?? document.querySelector<HTMLElement>('.sheet-paper');
          if (!sheet) {
            throw new Error('Notation sheet element not found.');
          }
          return exportSheetToPdf(doc, sheet, options.deps);
        },
      });

      const unregPrintExporter = ctx.exporters.register({
        id: 'print-vector',
        label: 'Vector Print / Save as PDF',
        description: 'Crisp native browser vector print using @media print rules',
        export: () => handlePrint(),
      });

      const unregPrintCmd = ctx.commands.register({
        id: 'pdf.print',
        label: 'Print notation (vector A4 landscape)',
        keybinding: 'Mod+P',
        category: 'Export',
        execute: () => handlePrint(),
      });

      const unregExportCmd = ctx.commands.register({
        id: 'pdf.export',
        label: 'Export notation as PDF',
        category: 'Export',
        execute: () => {
          void handleExportPdf();
        },
      });

      const unregToolbar = ctx.ui.toolbar.register({
        id: 'pdf-controls',
        group: 'right',
        order: 20,
        render(container) {
          const printBtn = el('button', {
            id: 'btnPrint',
            type: 'button',
            className: 'btn btn-header',
            title: 'Print notation (Ctrl+P)',
            attrs: { 'aria-label': 'Print notation' },
            children: [
              svg(
                'svg',
                {
                  viewBox: '0 0 24 24',
                  width: 15,
                  height: 15,
                  fill: 'none',
                  stroke: 'currentColor',
                  'stroke-width': 2,
                  'stroke-linecap': 'round',
                  'stroke-linejoin': 'round',
                  'aria-hidden': 'true',
                  focusable: 'false',
                },
                [
                  svg('polyline', { points: '6 9 6 2 18 2 18 9' }),
                  svg('path', {
                    d: 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2',
                  }),
                  svg('rect', { x: 6, y: 14, width: 12, height: 8 }),
                ],
              ),
              'Print',
            ],
            on: {
              click: () => handlePrint(),
            },
          });

          const exportBtn = el('button', {
            id: 'btnExportPdf',
            type: 'button',
            className: 'btn btn-header-accent',
            title: 'Download landscape A4 PDF',
            attrs: { 'aria-label': 'Export PDF' },
            children: [
              svg(
                'svg',
                {
                  viewBox: '0 0 24 24',
                  width: 15,
                  height: 15,
                  fill: 'none',
                  stroke: 'currentColor',
                  'stroke-width': 2,
                  'stroke-linecap': 'round',
                  'stroke-linejoin': 'round',
                  'aria-hidden': 'true',
                  focusable: 'false',
                },
                [
                  svg('path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z' }),
                  svg('path', { d: 'M14 2v6h6M12 18v-6M9 15l3 3 3-3' }),
                ],
              ),
              'Export PDF',
            ],
            on: {
              click: () => {
                void handleExportPdf();
              },
            },
          });
          exportBtnRef = exportBtn;

          const wrap = el('div', {
            className: 'header-group',
            children: [printBtn, exportBtn],
          });
          container.appendChild(wrap);

          return () => {
            if (exportBtnRef === exportBtn) {
              exportBtnRef = null;
            }
            wrap.remove();
          };
        },
      });

      return () => {
        unregToolbar();
        unregExportCmd();
        unregPrintCmd();
        unregPrintExporter();
        unregPdfExporter();
      };
    },
  };
}

export const builtinPdfPlugin: SwarlipiPlugin = createBuiltinPdfPlugin();
