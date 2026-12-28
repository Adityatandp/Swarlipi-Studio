import { describe, expect, it } from 'vitest';
import { getPdfPageRanges, getPdfProtectedAreas } from '../../src/core';

describe('pdfPagination (direct TS import, Bug #9 fixed)', () => {
  it('moves page cuts before protected rows without losing canvas content', () => {
    const ranges = getPdfPageRanges({ width: 100, height: 330 }, 100, 100, [
      { top: 80, bottom: 125 },
      { top: 170, bottom: 205 },
    ]);
    expect(ranges).toEqual([
      { start: 0, end: 78 },
      { start: 78, end: 168 },
      { start: 168, end: 268 },
      { start: 268, end: 330 },
    ]);
  });

  it('uses exact canvas.width / containerWidth scale without Math.ceil drift', () => {
    // Old buggy Math.ceil(999.1) = 1000 => scale = 1.0 (drift over tall canvas).
    // Exact scale = 1000 / 999.1 ~= 1.0009008107...
    const containerWidth = 999.1;
    const canvasWidth = 1000;
    const pageHeightCss = 500;
    const expectedScale = canvasWidth / containerWidth;

    const ranges = getPdfPageRanges(
      { width: canvasWidth, height: 1200 },
      containerWidth,
      pageHeightCss,
      [],
    );

    expect(ranges[0]?.end).toBeCloseTo(pageHeightCss * expectedScale, 6);
    expect(ranges[0]?.end).not.toBe(pageHeightCss);
    expect(ranges[ranges.length - 1]?.end).toBe(1200);
  });

  it('returns empty array safely for zero/negative/non-finite dimensions', () => {
    expect(getPdfPageRanges({ width: 100, height: 0 }, 100, 50, [])).toEqual([]);
    expect(getPdfPageRanges({ width: 0, height: 200 }, 100, 50, [])).toEqual([]);
    expect(getPdfPageRanges({ width: 100, height: 200 }, 0, 50, [])).toEqual([]);
    expect(getPdfPageRanges({ width: 100, height: 200 }, 100, -10, [])).toEqual([]);
    expect(getPdfPageRanges({ width: Number.NaN, height: 200 }, 100, 50, [])).toEqual([]);
  });

  it('rejects a protected row taller than one page instead of splitting it', () => {
    expect(() =>
      getPdfPageRanges({ width: 100, height: 250 }, 100, 100, [{ top: 0, bottom: 120 }]),
    ).toThrow(/too tall to fit/);
  });

  it('protects each section header together with its first avartan or freeform row', () => {
    const makeEl = (top: number, bottom: number) => ({
      getBoundingClientRect: () => ({ top, bottom }),
    });
    const header = makeEl(120, 140);
    const first = makeEl(150, 200);
    const second = makeEl(210, 260);
    const section = {
      querySelector: () => header,
      querySelectorAll: () => [first, second],
    };
    const container = {
      getBoundingClientRect: () => ({ top: 100, bottom: 300 }),
      querySelectorAll: (selector: string) =>
        selector === '.pdf-protect' ? [makeEl(105, 115)] : [section],
    };

    expect(getPdfProtectedAreas(container)).toEqual([
      { top: 5, bottom: 15 },
      { top: 20, bottom: 100 },
      { top: 110, bottom: 160 },
    ]);
  });

  it('defaults to Portrait A4 with standard 12mm margins and auto Split 8+8 for 12+ beat taals', async () => {
    const {
      DEFAULT_PDF_SETTINGS,
      formatPdfMetaLabel,
      resolvePdfPageGeometry,
      shouldSplitBeatsForPdf,
    } = await import('../../src/core');
    expect(DEFAULT_PDF_SETTINGS.paperSize).toBe('a4');
    expect(DEFAULT_PDF_SETTINGS.orientation).toBe('portrait');
    expect(DEFAULT_PDF_SETTINGS.beatsLayout).toBe('auto');
    expect(DEFAULT_PDF_SETTINGS.footerText).toBe('Swarlipi Studio');
    expect(DEFAULT_PDF_SETTINGS.imageFormat).toBe('png');
    expect(DEFAULT_PDF_SETTINGS.language).toBe('en');

    expect(formatPdfMetaLabel('metaRaga', 'en')).toBe('Raga');
    expect(formatPdfMetaLabel('metaRaga', 'hi')).toBe('राग');
    expect(formatPdfMetaLabel('metaRaga', 'bilingual')).toBe('राग (Raga)');
    expect(formatPdfMetaLabel('metaUnknown', 'hi')).toBeNull();

    const portrait = resolvePdfPageGeometry(DEFAULT_PDF_SETTINGS);
    expect(portrait.widthMm).toBe(210);
    expect(portrait.heightMm).toBe(297);
    expect(portrait.stageWidthPx).toBe(794);
    expect(portrait.contentWidthMm).toBe(186);

    const landscape = resolvePdfPageGeometry({ orientation: 'landscape', margins: 'compact' });
    expect(landscape.widthMm).toBe(297);
    expect(landscape.heightMm).toBe(210);
    expect(landscape.stageWidthPx).toBe(1050);

    const letter = resolvePdfPageGeometry({
      paperSize: 'letter',
      showFooter: false,
      showPageNumbers: false,
      showRunningHeader: false,
    });
    expect(letter.widthMm).toBe(215.9);
    expect(letter.heightMm).toBe(279.4);
    expect(letter.headerReserveMm).toBe(0);
    expect(letter.footerReserveMm).toBe(0);

    expect(shouldSplitBeatsForPdf({ beatsLayout: 'auto', orientation: 'portrait' }, 16)).toBe(true);
    expect(shouldSplitBeatsForPdf({ beatsLayout: 'auto', orientation: 'portrait' }, 7)).toBe(false);
    expect(shouldSplitBeatsForPdf({ beatsLayout: 'auto', orientation: 'landscape' }, 16)).toBe(
      false,
    );
    expect(shouldSplitBeatsForPdf({ beatsLayout: 'full', orientation: 'portrait' }, 16)).toBe(
      false,
    );
    expect(shouldSplitBeatsForPdf({ beatsLayout: 'editor', orientation: 'portrait' }, 16)).toBe(
      null,
    );

    // Forced page break (e.g. after metadata block) cuts cleanly before the end of the page window
    const forced = getPdfPageRanges({ width: 200, height: 600 }, 200, 300, [], [120]);
    expect(forced).toEqual([
      { start: 0, end: 120 },
      { start: 120, end: 420 },
      { start: 420, end: 600 },
    ]);
  });
});
