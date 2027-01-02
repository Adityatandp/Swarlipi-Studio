import {
  DEFAULT_PDF_SETTINGS,
  formatPdfMetaLabel,
  getPdfPageRanges,
  getPdfProtectedAreas,
  resolvePdfPageGeometry,
  sanitizeFilename,
  shouldSplitBeatsForPdf,
  type CrossBeatMeend,
  type PdfBeatsLayout,
  type PdfExportSettings,
  type PdfFontScale,
  type PdfImageFormat,
  type PdfLanguage,
  type PdfMarginPreset,
  type PdfOrientation,
  type PdfPageRange,
  type PdfPaperSize,
  type PluginContext,
  type SwarlipiDocument,
  type SwarlipiPlugin,
} from '../../core';
import {
  drawMeendPaths,
  hasAnyOverlaySpans,
  type AvartanOverlaySpans,
} from '../../editor/meendOverlay';
import { el, svg } from '../../ui/dom';
import type { OpenModalOptions } from '../../ui/modal';

const PDF_SETTINGS_KEY = 'swarlipi_pdf_settings';
const DYNAMIC_PAGE_STYLE_ID = 'swarlipi-dynamic-page-style';

function isValidPaperSize(v: unknown): v is PdfPaperSize {
  return v === 'a4' || v === 'letter' || v === 'legal';
}
function isValidOrientation(v: unknown): v is PdfOrientation {
  return v === 'portrait' || v === 'landscape';
}
function isValidMargins(v: unknown): v is PdfMarginPreset {
  return v === 'compact' || v === 'standard' || v === 'wide';
}
function isValidBeatsLayout(v: unknown): v is PdfBeatsLayout {
  return v === 'auto' || v === 'editor' || v === 'full';
}
function isValidFontScale(v: unknown): v is PdfFontScale {
  return v === 90 || v === 100 || v === 110;
}
function isValidImageFormat(v: unknown): v is PdfImageFormat {
  return v === 'png' || v === 'jpeg';
}
function isValidLanguage(v: unknown): v is PdfLanguage {
  return v === 'en' || v === 'hi' || v === 'bilingual';
}

/** Load persisted PDF Page Setup preferences safely from localStorage. */
export function loadPdfSettings(): PdfExportSettings {
  try {
    const raw = localStorage.getItem(PDF_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PDF_SETTINGS };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      paperSize: isValidPaperSize(parsed['paperSize'])
        ? parsed['paperSize']
        : DEFAULT_PDF_SETTINGS.paperSize,
      orientation: isValidOrientation(parsed['orientation'])
        ? parsed['orientation']
        : DEFAULT_PDF_SETTINGS.orientation,
      margins: isValidMargins(parsed['margins']) ? parsed['margins'] : DEFAULT_PDF_SETTINGS.margins,
      beatsLayout: isValidBeatsLayout(parsed['beatsLayout'])
        ? parsed['beatsLayout']
        : DEFAULT_PDF_SETTINGS.beatsLayout,
      fontScale: isValidFontScale(parsed['fontScale'])
        ? parsed['fontScale']
        : DEFAULT_PDF_SETTINGS.fontScale,
      showDetails:
        typeof parsed['showDetails'] === 'boolean'
          ? parsed['showDetails']
          : DEFAULT_PDF_SETTINGS.showDetails,
      showLegend:
        typeof parsed['showLegend'] === 'boolean'
          ? parsed['showLegend']
          : DEFAULT_PDF_SETTINGS.showLegend,
      showTheka:
        typeof parsed['showTheka'] === 'boolean'
          ? parsed['showTheka']
          : DEFAULT_PDF_SETTINGS.showTheka,
      showPageNumbers:
        typeof parsed['showPageNumbers'] === 'boolean'
          ? parsed['showPageNumbers']
          : DEFAULT_PDF_SETTINGS.showPageNumbers,
      showRunningHeader:
        typeof parsed['showRunningHeader'] === 'boolean'
          ? parsed['showRunningHeader']
          : DEFAULT_PDF_SETTINGS.showRunningHeader,
      showFooter:
        typeof parsed['showFooter'] === 'boolean'
          ? parsed['showFooter']
          : DEFAULT_PDF_SETTINGS.showFooter,
      footerText:
        typeof parsed['footerText'] === 'string'
          ? parsed['footerText'].slice(0, 80)
          : DEFAULT_PDF_SETTINGS.footerText,
      imageFormat: isValidImageFormat(parsed['imageFormat'])
        ? parsed['imageFormat']
        : DEFAULT_PDF_SETTINGS.imageFormat,
      language: isValidLanguage(parsed['language'])
        ? parsed['language']
        : DEFAULT_PDF_SETTINGS.language,
      showGridBorders:
        typeof parsed['showGridBorders'] === 'boolean'
          ? parsed['showGridBorders']
          : DEFAULT_PDF_SETTINGS.showGridBorders,
      showAlaap:
        typeof parsed['showAlaap'] === 'boolean'
          ? parsed['showAlaap']
          : DEFAULT_PDF_SETTINGS.showAlaap,
      pageBreakAfterMeta:
        typeof parsed['pageBreakAfterMeta'] === 'boolean'
          ? parsed['pageBreakAfterMeta']
          : DEFAULT_PDF_SETTINGS.pageBreakAfterMeta,
      autoFitNotes:
        typeof parsed['autoFitNotes'] === 'boolean'
          ? parsed['autoFitNotes']
          : DEFAULT_PDF_SETTINGS.autoFitNotes,
    };
  } catch {
    return { ...DEFAULT_PDF_SETTINGS };
  }
}

/** Save PDF Page Setup preferences to localStorage (fails silently if storage is blocked). */
export function savePdfSettings(settings: PdfExportSettings): void {
  try {
    localStorage.setItem(PDF_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota / privacy mode errors.
  }
}

/** Apply dynamic `@page` size and margin rules for native browser Print / Vector PDF. */
export function applyDynamicPrintPageStyle(settings: PdfExportSettings): void {
  if (typeof document === 'undefined') return;
  const geo = resolvePdfPageGeometry(settings);
  const paperKeyword =
    geo.paperSize === 'a4' ? 'A4' : geo.paperSize === 'letter' ? 'letter' : 'legal';
  let styleEl = document.getElementById(DYNAMIC_PAGE_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = DYNAMIC_PAGE_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@page { size: ${paperKeyword} ${geo.orientation}; margin: ${geo.marginTopMm}mm ${geo.marginRightMm}mm ${geo.marginBottomMm}mm ${geo.marginLeftMm}mm; }`;
}

/**
 * Slice a rendered canvas vertically onto a white-backed temporary canvas before
 * encoding as PNG (lossless, default for razor-sharp notation marks) or JPEG.
 */
export function renderPdfSliceToDataUrl(
  sourceCanvas: HTMLCanvasElement,
  range: PdfPageRange,
  format: PdfImageFormat = 'png',
  quality = 0.95,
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

  const dataUrl =
    format === 'jpeg'
      ? sliceCanvas.toDataURL('image/jpeg', quality)
      : sliceCanvas.toDataURL('image/png');
  sliceCanvas.width = 0;
  sliceCanvas.height = 0;
  return dataUrl;
}

function parseOverlaySpans(wrapper: HTMLElement): AvartanOverlaySpans | null {
  const raw = wrapper.dataset['overlaySpans'] ?? wrapper.dataset['meendSpans'];
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return { meendSpans: parsed as CrossBeatMeend[] };
    }
    if (parsed && typeof parsed === 'object') {
      return parsed as AvartanOverlaySpans;
    }
    return null;
  } catch {
    return null;
  }
}

function clipSpanList(
  spans: readonly CrossBeatMeend[] | undefined,
  start: number,
  end: number,
): Array<CrossBeatMeend & { continuesLeft?: boolean; continuesRight?: boolean }> | undefined {
  if (!spans || spans.length === 0) return undefined;
  const clipped = spans
    .filter((s) => s.endBeat >= start && s.startBeat < end)
    .map((s) => {
      const startBeat = Math.max(s.startBeat, start) - start;
      const endBeat = Math.min(s.endBeat, end - 1) - start;
      const continuesLeft = s.startBeat < start;
      const continuesRight = s.endBeat >= end;
      return {
        ...s,
        startBeat,
        endBeat,
        ...(continuesLeft ? { continuesLeft: true } : {}),
        ...(continuesRight ? { continuesRight: true } : {}),
      };
    })
    .filter((s) => s.endBeat > s.startBeat || s.continuesLeft || s.continuesRight);
  return clipped.length > 0 ? clipped : undefined;
}

function clipOverlaySpans(
  spans: AvartanOverlaySpans | null,
  start: number,
  end: number,
): AvartanOverlaySpans | undefined {
  if (!spans) return undefined;
  const out: AvartanOverlaySpans = {};
  const meendSpans = clipSpanList(spans.meendSpans, start, end);
  const groupSpans = clipSpanList(spans.groupSpans, start, end);
  const lyricMeendSpans = clipSpanList(spans.lyricMeendSpans, start, end);
  const lyricGroupSpans = clipSpanList(spans.lyricGroupSpans, start, end);
  if (meendSpans) out.meendSpans = meendSpans;
  if (groupSpans) out.groupSpans = groupSpans;
  if (lyricMeendSpans) out.lyricMeendSpans = lyricMeendSpans;
  if (lyricGroupSpans) out.lyricGroupSpans = lyricGroupSpans;
  return hasAnyOverlaySpans(out) ? out : undefined;
}

function mergeOverlaySpans(
  halves: Array<{ spans: AvartanOverlaySpans | null; offset: number }>,
): AvartanOverlaySpans | undefined {
  const meendSpans: CrossBeatMeend[] = [];
  const groupSpans: CrossBeatMeend[] = [];
  const lyricMeendSpans: CrossBeatMeend[] = [];
  const lyricGroupSpans: CrossBeatMeend[] = [];
  const shift = (
    list: readonly CrossBeatMeend[] | undefined,
    offset: number,
    dst: CrossBeatMeend[],
  ) => {
    if (!list) return;
    for (const s of list) {
      dst.push({ ...s, startBeat: s.startBeat + offset, endBeat: s.endBeat + offset });
    }
  };
  for (const h of halves) {
    if (!h.spans) continue;
    shift(h.spans.meendSpans, h.offset, meendSpans);
    shift(h.spans.groupSpans, h.offset, groupSpans);
    shift(h.spans.lyricMeendSpans, h.offset, lyricMeendSpans);
    shift(h.spans.lyricGroupSpans, h.offset, lyricGroupSpans);
  }
  const out: AvartanOverlaySpans = {};
  if (meendSpans.length > 0) out.meendSpans = meendSpans;
  if (groupSpans.length > 0) out.groupSpans = groupSpans;
  if (lyricMeendSpans.length > 0) out.lyricMeendSpans = lyricMeendSpans;
  if (lyricGroupSpans.length > 0) out.lyricGroupSpans = lyricGroupSpans;
  return hasAnyOverlaySpans(out) ? out : undefined;
}

/**
 * Re-layout a cloned `.avartan-block` into split 2-half grids (e.g., 8+8 for Teentaal)
 * or merge a split avartan back into a single full row for PDF export.
 */
function applyBeatsLayoutToClone(clone: HTMLElement, settings: PdfExportSettings): void {
  if (settings.beatsLayout === 'editor') {
    return;
  }

  const reindexCell = (cell: Element, localIdx: number): void => {
    cell.setAttribute('data-beat-index', String(localIdx));
    cell.querySelectorAll('[data-beat-index]').forEach((child) => {
      child.setAttribute('data-beat-index', String(localIdx));
    });
  };

  const blocks = clone.querySelectorAll<HTMLElement>('.avartan-block');
  blocks.forEach((block) => {
    const splitEl = block.querySelector<HTMLElement>(':scope > .avartan-split');
    const singleWrapper = block.querySelector<HTMLElement>(
      ':scope > .avartan-scroll > .avartan-wrapper',
    );

    if (splitEl) {
      const halves = Array.from(
        splitEl.querySelectorAll<HTMLElement>(':scope > .avartan-scroll > .avartan-wrapper'),
      );
      if (halves.length < 2) return;
      const allCells = halves.flatMap((h) => Array.from(h.querySelectorAll('.beat-cell')));
      const wantSplit = shouldSplitBeatsForPdf(settings, allCells.length);
      if (wantSplit === false) {
        // Merge split halves into a single full row
        const firstScroll = splitEl.querySelector<HTMLElement>(':scope > .avartan-scroll');
        const firstWrapper = halves[0]!;
        const firstGrid = firstWrapper.querySelector<HTMLElement>('.avartan-grid');
        if (!firstScroll || !firstGrid) return;
        let offset = 0;
        const spanParts: Array<{ spans: AvartanOverlaySpans | null; offset: number }> = [];
        halves.forEach((half, idx) => {
          const cells = Array.from(half.querySelectorAll('.beat-cell'));
          spanParts.push({ spans: parseOverlaySpans(half), offset });
          cells.forEach((c, localIdx) => {
            reindexCell(c, offset + localIdx);
            if (idx > 0) {
              firstGrid.appendChild(c);
            }
          });
          offset += cells.length;
        });
        const merged = mergeOverlaySpans(spanParts);
        if (merged) {
          firstWrapper.dataset['overlaySpans'] = JSON.stringify(merged);
        } else {
          delete firstWrapper.dataset['overlaySpans'];
          delete firstWrapper.dataset['meendSpans'];
        }
        splitEl.replaceWith(firstScroll);
      }
      return;
    }

    if (!singleWrapper) return;
    const grid = singleWrapper.querySelector<HTMLElement>('.avartan-grid');
    if (!grid) return;
    const cells = Array.from(grid.querySelectorAll<HTMLElement>(':scope > .beat-cell'));
    const wantSplit = shouldSplitBeatsForPdf(settings, cells.length);
    if (wantSplit !== true) return;

    const firstHalfCount = Math.ceil(cells.length / 2);
    const fullSpans = parseOverlaySpans(singleWrapper);
    const parentScroll = singleWrapper.parentElement;
    if (!parentScroll) return;

    const hasKhandEnd = singleWrapper.classList.contains('has-khand-end');
    const buildHalf = (startIdx: number, endIdx: number, isFinalHalf: boolean): HTMLElement => {
      const halfScroll = el('div', { className: 'avartan-scroll' });
      const halfWrapper = el('div', {
        className: hasKhandEnd && isFinalHalf ? 'avartan-wrapper has-khand-end' : 'avartan-wrapper',
      });
      const halfGrid = el('div', { className: 'avartan-grid' });
      for (let i = startIdx; i < endIdx; i += 1) {
        const cell = cells[i];
        if (cell) {
          reindexCell(cell, i - startIdx);
          halfGrid.appendChild(cell);
        }
      }
      const overlay = svg('svg', {
        class: 'meend-overlay',
        'aria-hidden': 'true',
        focusable: 'false',
      });
      halfWrapper.appendChild(halfGrid);
      halfWrapper.appendChild(overlay);
      const clipped = clipOverlaySpans(fullSpans, startIdx, endIdx);
      if (clipped) {
        halfWrapper.dataset['overlaySpans'] = JSON.stringify(clipped);
      }
      halfScroll.appendChild(halfWrapper);
      return halfScroll;
    };

    const splitWrap = el('div', {
      className: 'avartan-split',
      children: [
        buildHalf(0, firstHalfCount, false),
        buildHalf(firstHalfCount, cells.length, true),
      ],
    });
    parentScroll.replaceWith(splitWrap);
  });
}

/**
 * Safely clone the live `.sheet-paper` element onto an off-screen fixed-width
 * stage using pure DOM `cloneNode(true)` (ZERO `innerHTML`), syncing print-mirror
 * metadata text values and applying the chosen Page Setup options.
 */
export function buildPdfExportStage(
  sourceSheet: HTMLElement,
  settings: PdfExportSettings = DEFAULT_PDF_SETTINGS,
): HTMLElement {
  const geo = resolvePdfPageGeometry(settings);
  const stage = document.createElement('div');
  stage.className = 'pdf-export-stage';
  stage.setAttribute('aria-hidden', 'true');
  stage.style.width = `${geo.stageWidthPx}px`;

  if (!settings.showGridBorders) {
    stage.classList.add('pdf-no-grid-borders');
  }
  if (settings.autoFitNotes) {
    stage.classList.add('pdf-auto-fit');
  }

  const clone = sourceSheet.cloneNode(true) as HTMLElement;

  if (settings.fontScale !== 100) {
    const scaleFactor = settings.fontScale / 100;
    stage.style.setProperty('--pdf-font-scale', String(scaleFactor));
    clone.style.setProperty('--pdf-font-scale', String(scaleFactor));
  }

  // Sync live title values into the cloned print mirrors.
  const liveTitle = sourceSheet.querySelector<HTMLInputElement>('#metaTitle');
  const cloneTitlePrint = clone.querySelector<HTMLElement>('.meta-title-print');
  if (liveTitle && cloneTitlePrint) {
    cloneTitlePrint.textContent = liveTitle.value;
  }
  const liveCompTitle = sourceSheet.querySelector<HTMLInputElement>('#metaCompositionTitle');
  const cloneCompTitlePrint = clone.querySelector<HTMLElement>('.meta-composition-title-print');
  if (liveCompTitle && cloneCompTitlePrint) {
    cloneCompTitlePrint.textContent = liveCompTitle.value;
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

  // Apply visibility options
  if (!settings.showAlaap) {
    clone.querySelectorAll<HTMLElement>('.section-block').forEach((sec) => {
      const titleText =
        sec.querySelector('.section-title-print')?.textContent?.trim().toLowerCase() ?? '';
      const isPalta = /palta|पलटा/.test(titleText);
      const isAlaapTitle = /alaap|आलाप|swar vistar|स्वर विस्तार/.test(titleText);
      if (!isPalta && isAlaapTitle) {
        sec.remove();
      }
    });
  }
  if (!settings.showDetails) {
    clone.querySelectorAll('.meta-details').forEach((n) => n.remove());
  } else {
    clone.querySelectorAll('.meta-details[hidden]').forEach((n) => n.removeAttribute('hidden'));
  }
  if (!settings.showLegend) {
    clone.querySelectorAll('.notation-legend').forEach((n) => n.remove());
  }
  if (!settings.showTheka) {
    clone.querySelectorAll('.cell-theka').forEach((n) => n.remove());
  }

  // Remove interactive chrome and editor affordances inside cloned tree cleanly.
  clone.querySelectorAll('.no-print, .no-pdf').forEach((node) => node.remove());
  clone
    .querySelectorAll('.beat-cell.selected')
    .forEach((node) => node.classList.remove('selected'));
  clone.querySelectorAll('[contenteditable]').forEach((node) => {
    node.setAttribute('contenteditable', 'false');
    node.setAttribute('spellcheck', 'false');
  });

  // Apply consistent language for metadata labels & section mode badges
  clone.querySelectorAll<HTMLLabelElement>('.meta-label').forEach((label) => {
    const forId = label.getAttribute('for') ?? label.id.replace(/Label$/, '');
    if (!forId) return;
    const localized = formatPdfMetaLabel(forId, settings.language);
    if (localized) {
      label.textContent = localized;
    }
  });
  if (settings.language !== 'en') {
    clone.querySelectorAll<HTMLElement>('.section-mode-badge').forEach((badge) => {
      const text = badge.textContent?.trim() ?? '';
      if (/^(\d+)\s*matras$/i.test(text)) {
        const count = text.match(/^(\d+)/)?.[1] ?? '';
        badge.textContent =
          settings.language === 'hi' ? `${count} मात्रा` : `${count} मात्रा (matras)`;
      } else if (/free-time/i.test(text)) {
        badge.textContent = settings.language === 'hi' ? 'अनिबद्ध (आलाप)' : 'अनिबद्ध (Free-time)';
      }
    });
  }

  // Apply Portrait auto-split (8+8) or Full Row override
  applyBeatsLayoutToClone(clone, settings);

  // Show beat numbers (1..16) only once at the top of each section for full-row avartans
  clone.querySelectorAll<HTMLElement>('.section-block').forEach((sec) => {
    let seenBeatCount: number | null = null;
    sec.querySelectorAll<HTMLElement>('.avartan-block').forEach((block) => {
      const isSplit = block.querySelector(':scope > .avartan-split') !== null;
      const cellCount = block.querySelectorAll('.beat-cell').length;
      if (isSplit || cellCount === 0) {
        seenBeatCount = null;
        return;
      }
      if (seenBeatCount === cellCount) {
        block.classList.add('is-repeat-avartan');
      } else {
        seenBeatCount = cellCount;
      }
    });
  });

  // Adaptive vertical padding per avartan-wrapper based on actual marks, groups, meends & nesting
  clone.querySelectorAll<HTMLElement>('.avartan-wrapper').forEach((wrapper) => {
    const spans = parseOverlaySpans(wrapper);
    const swaraCells = wrapper.querySelectorAll('.cell-swara');
    const lyricCells = wrapper.querySelectorAll('.cell-lyric');
    const hasIn = (nodes: NodeListOf<Element>, selector: string) =>
      Array.from(nodes).some((n) => n.querySelector(selector) !== null);

    const hasNestedMeend = hasIn(swaraCells, '.swara-meend .swara-meend');
    const hasTopMeend =
      hasIn(swaraCells, '.swara-meend') || Boolean(spans?.meendSpans && spans.meendSpans.length);
    const hasTopMarks = hasIn(
      swaraCells,
      '.swara-note[data-alteration="tivra"], .swara-note[data-octave="1"], .swara-note[data-octave="2"], .swara-ornament[data-ornament="andolan"], .swara-ornament[data-ornament="gamak"]',
    );

    const hasNestedGroup = hasIn(swaraCells, '.swara-group .swara-group');
    const hasBottomGroup =
      hasIn(swaraCells, '.swara-group') || Boolean(spans?.groupSpans && spans.groupSpans.length);
    const hasBottomMarks = hasIn(
      swaraCells,
      '.swara-note[data-alteration="komal"], .swara-note[data-octave="-1"], .swara-note[data-octave="-2"]',
    );

    const hasLyricNested =
      hasIn(lyricCells, '.swara-group .swara-group') ||
      hasIn(lyricCells, '.swara-meend .swara-meend');
    const hasLyricMeend =
      hasIn(lyricCells, '.swara-meend') ||
      Boolean(spans?.lyricMeendSpans && spans.lyricMeendSpans.length);
    const hasLyricGroup =
      hasIn(lyricCells, '.swara-group') ||
      Boolean(spans?.lyricGroupSpans && spans.lyricGroupSpans.length);

    if (hasNestedMeend) wrapper.classList.add('has-nested-meend');
    else if (hasTopMeend) wrapper.classList.add('has-top-meend');
    else if (hasTopMarks) wrapper.classList.add('has-top-marks');

    if (hasNestedGroup) wrapper.classList.add('has-nested-group');
    else if (hasBottomGroup) wrapper.classList.add('has-bottom-group');
    else if (hasBottomMarks) wrapper.classList.add('has-bottom-marks');

    if (hasLyricNested) wrapper.classList.add('has-lyric-nested');
    if (hasLyricMeend) wrapper.classList.add('has-lyric-meend');
    if (hasLyricGroup) wrapper.classList.add('has-lyric-group');
  });

  stage.appendChild(clone);
  return stage;
}

/**
 * Automatically shrink font-size on dense beat cells inside the PDF stage so notes
 * and lyrics fit horizontally on a single line without wrapping over rows below.
 * Falls back to wrapping ONLY if a cell still overflows at minimum readable size.
 */
function autoFitCellFonts(stage: HTMLElement): void {
  if (!stage.classList.contains('pdf-auto-fit')) return;

  const cells = stage.querySelectorAll<HTMLElement>(
    '.avartan-grid .cell-swara, .avartan-grid .cell-lyric',
  );
  cells.forEach((cell) => {
    if (cell.dataset['autofitDone'] === '1') return;
    const available = cell.clientWidth - 4;
    if (available <= 10) return;
    if (cell.scrollWidth <= available) return;

    const isSwara = cell.classList.contains('cell-swara');
    const minPx = isSwara ? 8.5 : 8;
    const computed = window.getComputedStyle(cell);
    const basePx = parseFloat(computed.fontSize) || (isSwara ? 15.5 : 14);
    const ratio = available / cell.scrollWidth;
    const fittedPx = Math.max(minPx, basePx * ratio * 0.94);

    cell.style.fontSize = `${fittedPx.toFixed(1)}px`;
    cell.style.letterSpacing = fittedPx < 11 ? '-0.02em' : '';
    cell.dataset['autofitDone'] = '1';

    // Last-resort safety: if still overflowing at min readable size, allow wrapping
    if (cell.scrollWidth > available + 2) {
      cell.style.whiteSpace = 'pre-wrap';
      cell.style.overflowWrap = 'break-word';
    }
  });
}

/**
 * Recalculate any cross-beat SVG `.meend-overlay` arcs against the active
 * PDF stage geometry so arcs match cell centers accurately even when exported from a phone.
 */
function reflowStageMeendOverlays(stage: HTMLElement): void {
  const stageWrappers = stage.querySelectorAll<HTMLElement>(
    '.avartan-wrapper[data-overlay-spans], .avartan-wrapper[data-meend-spans]',
  );

  stageWrappers.forEach((wrapper) => {
    const overlay = wrapper.querySelector<SVGSVGElement>(':scope > .meend-overlay');
    const spans = parseOverlaySpans(wrapper);
    if (!overlay || !spans || !hasAnyOverlaySpans(spans)) return;
    drawMeendPaths(wrapper, overlay, spans);
  });
}

/**
 * Render a Unicode string (including Devanagari) onto a tiny crisp canvas strip
 * so jsPDF running headers and footers display Hindi text accurately without garbled boxes.
 */
function renderHeaderFooterStrip(
  text: string,
  widthMm: number,
  align: 'left' | 'right',
  color = '#66564b',
  fontSizePx = 22,
): { dataUrl: string; heightMm: number } | null {
  if (typeof document === 'undefined' || !text.trim()) return null;
  const pxPerMm = 6;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(10, Math.round(widthMm * pxPerMm));
  canvas.height = Math.round(fontSizePx * 1.65);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.font = `500 ${fontSizePx}px "Noto Sans Devanagari", "Inter", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  ctx.fillText(text, align === 'right' ? canvas.width : 0, canvas.height / 2, canvas.width);
  const heightMm = canvas.height / pxPerMm;
  const dataUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return {
    dataUrl,
    heightMm,
  };
}

function buildRunningHeaderText(
  doc: SwarlipiDocument,
  language: PdfLanguage = 'en',
  taalDisplayName?: string,
): string {
  const parts: string[] = [];
  if (doc.meta.title.trim()) parts.push(doc.meta.title.trim());
  if (doc.meta.raga?.trim()) {
    const prefix = language === 'hi' ? 'राग' : language === 'bilingual' ? 'राग / Raga' : 'Raga';
    parts.push(`${prefix} ${doc.meta.raga.trim()}`);
  }
  if (doc.taal?.id?.trim()) {
    const rawName = taalDisplayName?.trim() || doc.taal.id;
    const taalLabel = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    parts.push(taalLabel);
  }
  return parts.join('  •  ');
}

export interface PdfExportDependencies {
  taalDisplayName?: string;
  loadHtml2Canvas?: () => Promise<
    (element: HTMLElement, options?: Record<string, unknown>) => Promise<HTMLCanvasElement>
  >;
  loadJsPdf?: () => Promise<
    new (options: { orientation: PdfOrientation; unit: 'mm'; format: PdfPaperSize }) => {
      internal: { pageSize: { getWidth(): number; getHeight(): number } };
      addPage(): void;
      addImage(
        imageData: string,
        format: string,
        x: number,
        y: number,
        w: number,
        h: number,
        alias?: string,
        compression?: string,
      ): void;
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
 * Render the active `.sheet-paper` to a multi-page PDF file using lazy-loaded
 * `html2canvas-pro` and `jspdf` honoring the selected Page Setup options.
 * Defaults to Portrait A4 with Split 8+8 for 12+ beat taals.
 */
export async function exportSheetToPdf(
  doc: SwarlipiDocument,
  sourceSheet: HTMLElement,
  deps: PdfExportDependencies = {},
  settingsInput: Partial<PdfExportSettings> = {},
): Promise<{ pages: number; filename: string } | { pages: 0; empty: true }> {
  const settings: PdfExportSettings = { ...DEFAULT_PDF_SETTINGS, ...settingsInput };
  const geo = resolvePdfPageGeometry(settings);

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

  const stage = buildPdfExportStage(sourceSheet, settings);
  document.body.appendChild(stage);

  try {
    if (typeof requestAnimationFrame === 'function') {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }

    autoFitCellFonts(stage);
    reflowStageMeendOverlays(stage);

    const getForcedBreaks = (root: HTMLElement): number[] => {
      if (!settings.pageBreakAfterMeta) return [];
      const metaBlock =
        root.querySelector<HTMLElement>('.metadata-composition-panel') ??
        root.querySelector<HTMLElement>('.metadata-raga-panel') ??
        root.querySelector<HTMLElement>('.meta-bar');
      if (!metaBlock) return [];
      const rootTop = root.getBoundingClientRect().top;
      const metaBottom = metaBlock.getBoundingClientRect().bottom - rootTop;
      return metaBottom > 10 ? [metaBottom + 4] : [];
    };

    let containerWidth = stage.getBoundingClientRect().width || geo.stageWidthPx;
    let protectedAreas = getPdfProtectedAreas(stage);
    let forcedBreaks = getForcedBreaks(stage);

    const canvas = await html2canvas(stage, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: geo.stageWidthPx,
      onclone: (clonedDoc: Document) => {
        const clonedStage = clonedDoc.querySelector<HTMLElement>('.pdf-export-stage');
        if (!clonedStage) return;
        autoFitCellFonts(clonedStage);
        reflowStageMeendOverlays(clonedStage);
        const clonedWidth = clonedStage.getBoundingClientRect().width;
        if (clonedWidth > 0) {
          containerWidth = clonedWidth;
        }
        const clonedAreas = getPdfProtectedAreas(clonedStage);
        if (clonedAreas.length > 0) {
          protectedAreas = clonedAreas;
        }
        if (settings.pageBreakAfterMeta) {
          forcedBreaks = getForcedBreaks(clonedStage);
        }
      },
    });

    const pageHeightPx = (geo.contentHeightMm / geo.contentWidthMm) * containerWidth;
    const safeProtectedAreas = protectedAreas.filter((a) => a.bottom - a.top <= pageHeightPx);
    const ranges = getPdfPageRanges(
      { width: canvas.width, height: canvas.height },
      containerWidth,
      pageHeightPx,
      safeProtectedAreas,
      forcedBreaks,
    );

    if (ranges.length === 0) {
      return { pages: 0, empty: true };
    }

    const pdf = new JsPdfCtor({
      orientation: geo.orientation,
      unit: 'mm',
      format: geo.paperSize,
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();
    const hasNonAscii = (s: string) => /[^\x20-\x7E]/.test(s);
    const headerText = settings.showRunningHeader
      ? buildRunningHeaderText(doc, settings.language, deps.taalDisplayName)
      : '';
    const footerLabel = settings.showFooter ? settings.footerText.trim() : '';

    ranges.forEach((range, index) => {
      if (index > 0) {
        pdf.addPage();
      }
      const dataUrl = renderPdfSliceToDataUrl(canvas, range, settings.imageFormat, 0.94);
      const sliceHeightPx = Math.max(1, range.end - range.start);
      const rawHeightMm = (sliceHeightPx / canvas.width) * geo.contentWidthMm;
      const renderedHeightMm = Math.min(geo.contentHeightMm, rawHeightMm);
      const contentTopMm = index > 0 ? geo.marginTopMm + geo.headerReserveMm : geo.marginTopMm;

      // Running header on continuation pages (Page 2+)
      if (index > 0 && settings.showRunningHeader && headerText) {
        if (hasNonAscii(headerText)) {
          const strip = renderHeaderFooterStrip(headerText, geo.contentWidthMm, 'left', '#6e1b28');
          if (strip) {
            pdf.addImage(
              strip.dataUrl,
              'PNG',
              geo.marginLeftMm,
              geo.marginTopMm,
              geo.contentWidthMm,
              Math.min(5.5, strip.heightMm),
            );
          }
        } else {
          pdf.setFontSize(8.5);
          pdf.setTextColor(110, 27, 40);
          pdf.text(headerText, geo.marginLeftMm, geo.marginTopMm + 4, { align: 'left' });
        }
      }

      pdf.addImage(
        dataUrl,
        settings.imageFormat === 'jpeg' ? 'JPEG' : 'PNG',
        geo.marginLeftMm,
        contentTopMm,
        geo.contentWidthMm,
        renderedHeightMm,
        undefined,
        'FAST',
      );

      // Footer stamped safely inside bottom margin
      const footerY = pageHeightMm - Math.max(5, geo.marginBottomMm - geo.footerReserveMm * 0.55);
      if (footerLabel) {
        if (hasNonAscii(footerLabel)) {
          const strip = renderHeaderFooterStrip(
            footerLabel,
            geo.contentWidthMm * 0.65,
            'left',
            '#66564b',
          );
          if (strip) {
            pdf.addImage(
              strip.dataUrl,
              'PNG',
              geo.marginLeftMm,
              footerY - 3.5,
              geo.contentWidthMm * 0.65,
              Math.min(4.8, strip.heightMm),
            );
          }
        } else {
          pdf.setFontSize(8.5);
          pdf.setTextColor(102, 86, 75);
          pdf.text(footerLabel, geo.marginLeftMm, footerY, { align: 'left' });
        }
      }
      if (settings.showPageNumbers) {
        pdf.setFontSize(8.5);
        pdf.setTextColor(102, 86, 75);
        pdf.text(
          `Page ${index + 1} of ${ranges.length}`,
          pageWidthMm - geo.marginRightMm,
          footerY,
          {
            align: 'right',
          },
        );
      }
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
  openModal?: (options: OpenModalOptions) => () => void;
  deps?: PdfExportDependencies;
}

export function createBuiltinPdfPlugin(options: BuiltinPdfPluginOptions = {}): SwarlipiPlugin {
  return {
    id: 'builtin-pdf',
    version: '2.1.0',
    description:
      'Dual PDF export with Page Setup modal (Portrait A4 default): vector @media print and lazy-loaded html2canvas-pro + jsPDF',
    activate(ctx: PluginContext) {
      let exporting = false;
      let exportBtnRef: HTMLButtonElement | null = null;

      const handlePrint = (override?: PdfExportSettings) => {
        options.onBeforeExport?.();
        const active = override ?? loadPdfSettings();
        applyDynamicPrintPageStyle(active);
        const sheet =
          options.getSheetElement?.() ?? document.querySelector<HTMLElement>('.sheet-paper');
        const applied: string[] = [];
        const hiddenDetailsEls: HTMLElement[] = [];
        const hiddenLegendEls: HTMLElement[] = [];
        const hiddenAlaapEls: HTMLElement[] = [];
        if (sheet) {
          if (!active.showGridBorders) {
            sheet.classList.add('pdf-no-grid-borders');
            applied.push('pdf-no-grid-borders');
          }
          if (active.pageBreakAfterMeta) {
            sheet.classList.add('pdf-break-after-meta');
            applied.push('pdf-break-after-meta');
          }
          if (active.autoFitNotes) {
            sheet.classList.add('pdf-auto-fit');
            applied.push('pdf-auto-fit');
          }
          if (!active.showDetails) {
            sheet.classList.add('pdf-hide-details');
            applied.push('pdf-hide-details');
          } else {
            sheet.querySelectorAll<HTMLElement>('.meta-details[hidden]').forEach((el) => {
              el.removeAttribute('hidden');
              hiddenDetailsEls.push(el);
            });
          }
          if (!active.showLegend) {
            sheet.classList.add('pdf-hide-legend');
            applied.push('pdf-hide-legend');
          } else {
            sheet.querySelectorAll<HTMLElement>('.notation-legend[hidden]').forEach((el) => {
              el.removeAttribute('hidden');
              hiddenLegendEls.push(el);
            });
          }
          if (!active.showTheka) {
            sheet.classList.add('pdf-hide-theka');
            applied.push('pdf-hide-theka');
          }
          if (!active.showAlaap) {
            sheet.querySelectorAll<HTMLElement>('.section-block').forEach((sec) => {
              const titleText =
                sec.querySelector('.section-title-print')?.textContent?.trim().toLowerCase() ?? '';
              const isPalta = /palta|पलटा/.test(titleText);
              const isAlaapTitle = /alaap|आलाप|swar vistar|स्वर विस्तार/.test(titleText);
              if (!isPalta && isAlaapTitle) {
                sec.classList.add('pdf-hide-alaap');
                hiddenAlaapEls.push(sec);
              }
            });
          }
        }
        let cleaned = false;
        const cleanup = () => {
          if (cleaned) return;
          cleaned = true;
          if (typeof window !== 'undefined') {
            window.removeEventListener('afterprint', cleanup);
            window.removeEventListener('focus', cleanup);
          }
          if (sheet) {
            applied.forEach((cls) => sheet.classList.remove(cls));
          }
          hiddenDetailsEls.forEach((el) => el.setAttribute('hidden', ''));
          hiddenLegendEls.forEach((el) => el.setAttribute('hidden', ''));
          hiddenAlaapEls.forEach((el) => el.classList.remove('pdf-hide-alaap'));
        };
        if (typeof window !== 'undefined') {
          window.addEventListener('afterprint', cleanup, { once: true });
        }
        try {
          window.print();
        } finally {
          if (typeof window !== 'undefined' && 'onafterprint' in window) {
            window.addEventListener('focus', cleanup, { once: true });
          } else {
            cleanup();
          }
        }
      };

      const runExportPdf = async (settings: PdfExportSettings) => {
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
          const currentDoc = ctx.store.getState();
          const taalDisplayName = ctx.taals.get(currentDoc.taal.id)?.name;
          const outcome = await exportSheetToPdf(
            currentDoc,
            sheet,
            { taalDisplayName, ...options.deps },
            settings,
          );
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

      const openPageSetupModal = () => {
        if (!options.openModal) {
          void runExportPdf(loadPdfSettings());
          return;
        }
        const current = loadPdfSettings();

        const paperSelect = el('select', {
          id: 'pdfPaperSize',
          children: [
            el('option', { value: 'a4', text: 'A4 (210 × 297 mm)' }),
            el('option', { value: 'letter', text: 'Letter (8.5 × 11 in)' }),
            el('option', { value: 'legal', text: 'Legal (8.5 × 14 in)' }),
          ],
        }) as HTMLSelectElement;
        paperSelect.value = current.paperSize;

        const orientSelect = el('select', {
          id: 'pdfOrientation',
          children: [
            el('option', { value: 'portrait', text: 'Portrait (Recommended)' }),
            el('option', { value: 'landscape', text: 'Landscape' }),
          ],
        }) as HTMLSelectElement;
        orientSelect.value = current.orientation;

        const marginSelect = el('select', {
          id: 'pdfMargins',
          children: [
            el('option', { value: 'compact', text: 'Compact (8 mm)' }),
            el('option', { value: 'standard', text: 'Standard (12 mm)' }),
            el('option', { value: 'wide', text: 'Wide (18 mm)' }),
          ],
        }) as HTMLSelectElement;
        marginSelect.value = current.margins;

        const beatsSelect = el('select', {
          id: 'pdfBeatsLayout',
          children: [
            el('option', { value: 'auto', text: 'Auto (Split 8+8 on Portrait)' }),
            el('option', { value: 'editor', text: 'Keep Editor Layout' }),
            el('option', { value: 'full', text: 'Full Row (All beats)' }),
          ],
        }) as HTMLSelectElement;
        beatsSelect.value = current.beatsLayout;

        const scaleSelect = el('select', {
          id: 'pdfFontScale',
          children: [
            el('option', { value: '90', text: '90% (More rows/page)' }),
            el('option', { value: '100', text: '100% (Default)' }),
            el('option', { value: '110', text: '110% (Larger notes)' }),
          ],
        }) as HTMLSelectElement;
        scaleSelect.value = String(current.fontScale);

        const formatSelect = el('select', {
          id: 'pdfImageFormat',
          children: [
            el('option', { value: 'png', text: 'Sharp (PNG — lossless)' }),
            el('option', { value: 'jpeg', text: 'Smaller File (JPEG)' }),
          ],
        }) as HTMLSelectElement;
        formatSelect.value = current.imageFormat;

        const langSelect = el('select', {
          id: 'pdfLanguage',
          children: [
            el('option', { value: 'en', text: 'English (Raga, Taal…)' }),
            el('option', { value: 'hi', text: 'हिन्दी (राग, ताल…)' }),
            el('option', { value: 'bilingual', text: 'Bilingual (राग (Raga)…)' }),
          ],
        }) as HTMLSelectElement;
        langSelect.value = current.language;

        const footerInput = el('input', {
          id: 'pdfFooterText',
          type: 'text',
          value: current.footerText,
          attrs: { maxlength: '80', placeholder: 'Swarlipi Studio' },
        }) as HTMLInputElement;

        const makeCheck = (id: string, label: string, checked: boolean) => {
          const input = el('input', { id, type: 'checkbox' }) as HTMLInputElement;
          input.checked = checked;
          return {
            input,
            node: el('label', {
              className: 'pdf-setup-check',
              attrs: { for: id },
              children: [input, el('span', { text: label })],
            }),
          };
        };

        const chkDetails = makeCheck(
          'pdfShowDetails',
          'Raga & Performance Details',
          current.showDetails,
        );
        const chkAlaap = makeCheck('pdfShowAlaap', 'Include Alaap Section', current.showAlaap);
        const chkGridBorders = makeCheck(
          'pdfShowGridBorders',
          'Grid & Outer Borders',
          current.showGridBorders,
        );
        const chkAutoFit = makeCheck(
          'pdfAutoFitNotes',
          'Auto-Fit Dense Notes',
          current.autoFitNotes,
        );
        const chkPageBreak = makeCheck(
          'pdfPageBreakAfterMeta',
          'Page Break After Details',
          current.pageBreakAfterMeta,
        );
        const chkTheka = makeCheck('pdfShowTheka', 'Theka Row', current.showTheka);
        const chkLegend = makeCheck('pdfShowLegend', 'Notation Legend', current.showLegend);
        const chkHeader = makeCheck(
          'pdfShowRunningHeader',
          'Header on Page 2+',
          current.showRunningHeader,
        );
        const chkPageNums = makeCheck(
          'pdfShowPageNumbers',
          'Page Numbers (X of Y)',
          current.showPageNumbers,
        );
        const chkFooter = makeCheck('pdfShowFooter', 'Show Footer Text', current.showFooter);

        const readSettings = (): PdfExportSettings => ({
          paperSize: isValidPaperSize(paperSelect.value) ? paperSelect.value : 'a4',
          orientation: isValidOrientation(orientSelect.value) ? orientSelect.value : 'portrait',
          margins: isValidMargins(marginSelect.value) ? marginSelect.value : 'standard',
          beatsLayout: isValidBeatsLayout(beatsSelect.value) ? beatsSelect.value : 'auto',
          fontScale: isValidFontScale(Number(scaleSelect.value))
            ? (Number(scaleSelect.value) as PdfFontScale)
            : 100,
          imageFormat: isValidImageFormat(formatSelect.value) ? formatSelect.value : 'png',
          language: isValidLanguage(langSelect.value) ? langSelect.value : 'en',
          showDetails: chkDetails.input.checked,
          showAlaap: chkAlaap.input.checked,
          showGridBorders: chkGridBorders.input.checked,
          autoFitNotes: chkAutoFit.input.checked,
          pageBreakAfterMeta: chkPageBreak.input.checked,
          showTheka: chkTheka.input.checked,
          showLegend: chkLegend.input.checked,
          showRunningHeader: chkHeader.input.checked,
          showPageNumbers: chkPageNums.input.checked,
          showFooter: chkFooter.input.checked,
          footerText: footerInput.value.slice(0, 80),
        });

        const makeField = (labelText: string, control: HTMLElement, full = false) =>
          el('div', {
            className: full ? 'pdf-setup-field pdf-setup-field-full' : 'pdf-setup-field',
            children: [el('label', { attrs: { for: control.id }, text: labelText }), control],
          });

        const form = el('div', {
          className: 'pdf-setup-form',
          children: [
            el('div', {
              className: 'pdf-setup-grid',
              children: [
                makeField('Paper Size', paperSelect),
                makeField('Orientation', orientSelect),
                makeField('Margins', marginSelect),
                makeField('Beats per Row (12+)', beatsSelect),
                makeField('Text Scale', scaleSelect),
                makeField('Quality', formatSelect),
                makeField('Label Language', langSelect, true),
                makeField('Footer Text', footerInput, true),
              ],
            }),
            el('div', {
              className: 'pdf-setup-checks',
              children: [
                chkDetails.node,
                chkAlaap.node,
                chkGridBorders.node,
                chkAutoFit.node,
                chkPageBreak.node,
                chkTheka.node,
                chkLegend.node,
                chkHeader.node,
                chkPageNums.node,
                chkFooter.node,
              ],
            }),
            el('p', {
              className: 'pdf-setup-hint',
              text: 'Tip: "Print / Vector PDF" creates infinitely crisp selectable text via your browser print dialog.',
            }),
          ],
        });

        options.openModal({
          id: 'pdfPageSetupModal',
          title: 'PDF & Page Setup',
          body: form,
          initialFocus: paperSelect,
          actions: [
            { label: 'Cancel', variant: 'ghost' },
            {
              label: 'Print / Vector PDF',
              variant: 'secondary',
              onClick: () => {
                const next = readSettings();
                savePdfSettings(next);
                handlePrint(next);
              },
            },
            {
              label: 'Download PDF',
              variant: 'primary',
              onClick: () => {
                const next = readSettings();
                savePdfSettings(next);
                void runExportPdf(next);
              },
            },
          ],
        });
      };

      const unregPdfExporter = ctx.exporters.register({
        id: 'pdf-client',
        label: 'PDF Document (.pdf)',
        description: 'Client-side A4 Portrait PDF via lazy-loaded html2canvas-pro + jsPDF',
        mimeType: 'application/pdf',
        extension: 'pdf',
        export: async (doc) => {
          const sheet =
            options.getSheetElement?.() ?? document.querySelector<HTMLElement>('.sheet-paper');
          if (!sheet) {
            throw new Error('Notation sheet element not found.');
          }
          return exportSheetToPdf(doc, sheet, options.deps, loadPdfSettings());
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
        label: 'Print notation (vector)',
        keybinding: 'Mod+P',
        category: 'Export',
        execute: () => handlePrint(),
      });

      const unregExportCmd = ctx.commands.register({
        id: 'pdf.export',
        label: 'Export notation as PDF (Page Setup)',
        category: 'Export',
        execute: () => openPageSetupModal(),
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
            title: 'PDF & Page Setup (default: Portrait A4)',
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
              click: () => openPageSetupModal(),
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
