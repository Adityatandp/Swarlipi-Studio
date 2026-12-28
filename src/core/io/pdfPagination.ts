/**
 * Pure PDF pagination geometry helpers.
 * No DOM mutation or string slicing; accepts minimal structural interfaces so
 * unit tests can call them directly without a browser.
 */

export interface PdfRectLike {
  top: number;
  bottom: number;
}

export interface PdfElementLike {
  getBoundingClientRect(): PdfRectLike;
}

export interface PdfSectionLike {
  querySelector(selector: string): PdfElementLike | null;
  querySelectorAll(selector: string): ArrayLike<PdfElementLike>;
}

export interface PdfContainerLike {
  getBoundingClientRect(): PdfRectLike;
  querySelectorAll(selector: string): ArrayLike<PdfElementLike | PdfSectionLike>;
}

export interface PdfProtectedArea {
  top: number;
  bottom: number;
}

export interface PdfCanvasSize {
  width: number;
  height: number;
}

export interface PdfPageRange {
  start: number;
  end: number;
}

/**
 * Collect vertical regions (relative to `container` top, in CSS pixels) that
 * should not be split across PDF page breaks:
 * - Any `.pdf-protect` element
 * - Each `.section-block`'s `.section-header` combined with its first `.avartan-wrapper`
 * - Each subsequent `.avartan-wrapper` (or `.freeform-line`)
 */
export function getPdfProtectedAreas(container: PdfContainerLike): PdfProtectedArea[] {
  const containerTop = container.getBoundingClientRect().top;
  const areas: PdfProtectedArea[] = [];

  const toArea = (el: PdfElementLike): PdfProtectedArea => {
    const rect = el.getBoundingClientRect();
    return {
      top: rect.top - containerTop,
      bottom: rect.bottom - containerTop,
    };
  };

  const standalone = container.querySelectorAll('.pdf-protect');
  for (let i = 0; i < standalone.length; i += 1) {
    const el = standalone[i] as PdfElementLike | undefined;
    if (el) {
      areas.push(toArea(el));
    }
  }

  const sections = container.querySelectorAll('.section-block');
  for (let i = 0; i < sections.length; i += 1) {
    const section = sections[i] as PdfSectionLike | undefined;
    if (!section) {
      continue;
    }
    const header = section.querySelector('.section-header');
    const rowNodes = section.querySelectorAll('.avartan-wrapper, .freeform-line');
    const rows: PdfElementLike[] = [];
    for (let r = 0; r < rowNodes.length; r += 1) {
      const row = rowNodes[r];
      if (row) {
        rows.push(row);
      }
    }

    if (header && rows.length > 0) {
      const headerArea = toArea(header);
      const firstRow = rows[0];
      if (firstRow) {
        const firstArea = toArea(firstRow);
        areas.push({
          top: Math.min(headerArea.top, firstArea.top),
          bottom: Math.max(headerArea.bottom, firstArea.bottom),
        });
      }
      for (let r = 1; r < rows.length; r += 1) {
        const row = rows[r];
        if (row) {
          areas.push(toArea(row));
        }
      }
    } else if (header) {
      areas.push(toArea(header));
    } else {
      for (const row of rows) {
        areas.push(toArea(row));
      }
    }
  }

  return areas.sort((a, b) => a.top - b.top);
}

/**
 * Compute non-overlapping vertical canvas pixel slices for multi-page PDF export.
 *
 * Fixes Bug #9: uses exact `canvasSize.width / containerWidth` (never `Math.ceil`),
 * safely returns `[]` on empty/non-positive dimensions, keeps protected rows intact,
 * and rejects protected areas taller than one page instead of silently splitting them.
 */
export function getPdfPageRanges(
  canvasSize: PdfCanvasSize,
  containerWidth: number,
  pageHeightPx: number,
  protectedAreas: readonly PdfProtectedArea[],
  forcedBreaks: readonly number[] = [],
): PdfPageRange[] {
  if (
    !Number.isFinite(canvasSize.width) ||
    !Number.isFinite(canvasSize.height) ||
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(pageHeightPx) ||
    canvasSize.width <= 0 ||
    canvasSize.height <= 0 ||
    containerWidth <= 0 ||
    pageHeightPx <= 0
  ) {
    return [];
  }

  const scale = canvasSize.width / containerWidth;
  const pageHeightCanvas = pageHeightPx * scale;
  const cutGap = 2 * scale;

  const normalizedBreaks = forcedBreaks
    .filter((y) => Number.isFinite(y) && y > 0)
    .map((y) => Math.min(canvasSize.height, y * scale))
    .filter((y) => y > 0 && y < canvasSize.height)
    .sort((a, b) => a - b);

  const normalizedAreas = protectedAreas
    .filter((a) => Number.isFinite(a.top) && Number.isFinite(a.bottom) && a.bottom > a.top)
    .map((a) => ({
      top: Math.max(0, a.top * scale),
      bottom: Math.min(canvasSize.height, a.bottom * scale),
    }))
    .filter((a) => a.bottom > a.top)
    .sort((a, b) => a.top - b.top || a.bottom - b.bottom);

  // Merge overlapping or touching protected intervals so backing up before one
  // protected region can never slice through another overlapping region.
  const mergedAreas: PdfProtectedArea[] = [];
  for (const area of normalizedAreas) {
    const prev = mergedAreas[mergedAreas.length - 1];
    if (prev && area.top <= prev.bottom) {
      prev.bottom = Math.max(prev.bottom, area.bottom);
    } else {
      mergedAreas.push({ top: area.top, bottom: area.bottom });
    }
  }

  for (const area of mergedAreas) {
    if (area.bottom - area.top > pageHeightCanvas) {
      throw new Error(
        `Protected PDF area (${Math.round(area.bottom - area.top)}px) is too tall to fit on a single PDF page (${Math.round(pageHeightCanvas)}px).`,
      );
    }
  }

  const ranges: PdfPageRange[] = [];
  let start = 0;

  while (start < canvasSize.height) {
    let end = Math.min(start + pageHeightCanvas, canvasSize.height);

    // Apply the earliest forced page break that falls strictly within (start, end).
    const nextBreak = normalizedBreaks.find((y) => y > start + cutGap && y < end);
    if (nextBreak !== undefined) {
      end = nextBreak;
    } else if (end < canvasSize.height) {
      for (let i = 0; i < mergedAreas.length; i += 1) {
        const area = mergedAreas[i]!;
        // Cut splits this protected area.
        if (area.top < end && area.bottom > end) {
          let proposed = Math.max(start, area.top - cutGap);
          // Avoid pulling the cut back into a closely preceding protected area.
          const prev = i > 0 ? mergedAreas[i - 1] : undefined;
          if (prev && prev.top < proposed && prev.bottom > proposed) {
            proposed = area.top;
          }
          if (proposed > start) {
            end = proposed;
          } else if (area.top > start) {
            // Near-start straddle (e.g. area.top < cutGap): cut exactly at area.top.
            end = area.top;
          }
          break;
        }
      }
    }

    // Guarantee forward progress even under degenerate rounding.
    if (end <= start) {
      end = Math.min(start + pageHeightCanvas, canvasSize.height);
    }

    ranges.push({ start, end });
    start = end;
  }

  return ranges;
}

export type PdfPaperSize = 'a4' | 'letter' | 'legal';
export type PdfOrientation = 'portrait' | 'landscape';
export type PdfMarginPreset = 'compact' | 'standard' | 'wide';
export type PdfBeatsLayout = 'auto' | 'editor' | 'full';
export type PdfFontScale = 90 | 100 | 110;
export type PdfImageFormat = 'png' | 'jpeg';
export type PdfLanguage = 'en' | 'hi' | 'bilingual';

export interface PdfExportSettings {
  paperSize: PdfPaperSize;
  orientation: PdfOrientation;
  margins: PdfMarginPreset;
  beatsLayout: PdfBeatsLayout;
  fontScale: PdfFontScale;
  showDetails: boolean;
  showLegend: boolean;
  showTheka: boolean;
  showPageNumbers: boolean;
  showRunningHeader: boolean;
  showFooter: boolean;
  footerText: string;
  imageFormat: PdfImageFormat;
  language: PdfLanguage;
  showGridBorders: boolean;
  showAlaap: boolean;
  pageBreakAfterMeta: boolean;
  autoFitNotes: boolean;
}

export const DEFAULT_PDF_SETTINGS: PdfExportSettings = {
  paperSize: 'a4',
  orientation: 'portrait',
  margins: 'standard',
  beatsLayout: 'auto',
  fontScale: 100,
  showDetails: true,
  showLegend: true,
  showTheka: true,
  showPageNumbers: true,
  showRunningHeader: true,
  showFooter: true,
  footerText: 'Swarlipi Studio',
  imageFormat: 'png',
  language: 'en',
  showGridBorders: true,
  showAlaap: true,
  pageBreakAfterMeta: false,
  autoFitNotes: true,
};

const PDF_META_LABELS: Record<string, { en: string; hi: string }> = {
  metaRaga: { en: 'Raga', hi: 'राग' },
  metaTaal: { en: 'Taal', hi: 'ताल' },
  metaLaya: { en: 'Laya / Tempo', hi: 'लय' },
  metaComposer: { en: 'Composer / Artist', hi: 'रचयिता / कलाकार' },
  metaThaat: { en: 'Thaat', hi: 'थाट' },
  metaVadi: { en: 'Vadi', hi: 'वादी' },
  metaSamvadi: { en: 'Samvadi', hi: 'संवादी' },
  metaSamay: { en: 'Samay (Time)', hi: 'समय' },
  metaForm: { en: 'Form / Genre', hi: 'प्रकार' },
  metaKeySa: { en: 'Scale / Sa', hi: 'सप्तक / सा' },
  metaBpm: { en: 'BPM', hi: 'गति (BPM)' },
  metaAaroh: { en: 'Aaroh', hi: 'आरोह' },
  metaAvaroh: { en: 'Avaroh', hi: 'अवरोह' },
  metaPakad: { en: 'Pakad', hi: 'पकड़' },
};

/** Return consistent localized metadata label for PDF export (`en` | `hi` | `bilingual`). */
export function formatPdfMetaLabel(forId: string, lang: PdfLanguage): string | null {
  const entry = PDF_META_LABELS[forId];
  if (!entry) return null;
  if (lang === 'hi') return entry.hi;
  if (lang === 'bilingual') return `${entry.hi} (${entry.en})`;
  return entry.en;
}

const PAPER_SIZES_MM: Record<PdfPaperSize, { width: number; height: number }> = {
  a4: { width: 210, height: 297 },
  letter: { width: 215.9, height: 279.4 },
  legal: { width: 215.9, height: 355.6 },
};

const MARGIN_PRESETS_MM: Record<PdfMarginPreset, number> = {
  compact: 8,
  standard: 12,
  wide: 18,
};

export interface PdfPageGeometry {
  paperSize: PdfPaperSize;
  orientation: PdfOrientation;
  widthMm: number;
  heightMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  headerReserveMm: number;
  footerReserveMm: number;
  contentWidthMm: number;
  contentHeightMm: number;
  stageWidthPx: number;
}

/** Resolve physical page dimensions (mm) and capture stage width (px) for PDF/print export. */
export function resolvePdfPageGeometry(input: Partial<PdfExportSettings> = {}): PdfPageGeometry {
  const s: PdfExportSettings = { ...DEFAULT_PDF_SETTINGS, ...input };
  const base = PAPER_SIZES_MM[s.paperSize] ?? PAPER_SIZES_MM.a4;
  const widthMm = s.orientation === 'landscape' ? base.height : base.width;
  const heightMm = s.orientation === 'landscape' ? base.width : base.height;
  const margin = MARGIN_PRESETS_MM[s.margins] ?? MARGIN_PRESETS_MM.standard;
  const headerReserveMm = s.showRunningHeader ? 7 : 0;
  const footerReserveMm = s.showFooter || s.showPageNumbers ? 6 : 0;
  const marginTopMm = margin;
  const marginBottomMm = margin + footerReserveMm;
  const contentWidthMm = Math.max(40, widthMm - margin * 2);
  const contentHeightMm = Math.max(40, heightMm - marginTopMm - marginBottomMm - headerReserveMm);
  const stageWidthPx = s.orientation === 'landscape' ? 1050 : 794;

  return {
    paperSize: s.paperSize,
    orientation: s.orientation,
    widthMm,
    heightMm,
    marginLeftMm: margin,
    marginRightMm: margin,
    marginTopMm,
    marginBottomMm,
    headerReserveMm,
    footerReserveMm,
    contentWidthMm,
    contentHeightMm,
    stageWidthPx,
  };
}

/**
 * Determine whether a metered avartan should be split into two halves during PDF export:
 * - `true`: force split (for 12+ beat taals)
 * - `false`: force full single row
 * - `null`: preserve the live editor's layout as-is
 */
export function shouldSplitBeatsForPdf(
  settings: Pick<PdfExportSettings, 'beatsLayout' | 'orientation'>,
  beatCount: number,
): boolean | null {
  if (settings.beatsLayout === 'full') {
    return false;
  }
  if (settings.beatsLayout === 'editor') {
    return null;
  }
  return settings.orientation === 'portrait' && beatCount >= 12;
}
