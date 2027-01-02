import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AudioRegistry,
  CommandRegistry,
  createBlankDocument,
  createDefaultMigrationRegistry,
  createNoteNode,
  DocumentStore,
  EventBus,
  ExporterRegistry,
  ImporterRegistry,
  MAX_DOCUMENT_BYTES,
  PluginManager,
  SA_KEY_OPTIONS,
  serializeDocument,
  StorageRegistry,
  SymbolRegistry,
  TaalRegistry,
  UIExtensionRegistry,
  type PluginContext,
} from '../../src/core';
import {
  createBuiltinFileIoPlugin,
  downloadBlobFile,
  hasDocumentContent,
  OBJECT_URL_REVOKE_DELAY_MS,
} from '../../src/plugins/builtin-file-io';
import {
  buildPdfExportStage,
  createBuiltinPdfPlugin,
  exportSheetToPdf,
  renderPdfSliceToDataUrl,
} from '../../src/plugins/builtin-pdf';
import { builtinTaalsPlugin } from '../../src/plugins/builtin-taals';
import {
  computeStringFrequencies,
  createBuiltinTanpuraPlugin,
  loadTanpuraPrefs,
  TANPURA_PREFS_KEY,
  TANPURA_TUNINGS,
  TanpuraController,
} from '../../src/plugins/builtin-tanpura';

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

interface FakeOscillator {
  type: OscillatorType;
  frequency: {
    value: number;
    cancelScheduledValues: ReturnType<typeof vi.fn>;
    setValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  detune: { value: number };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface FakeGain {
  gain: {
    value: number;
    cancelScheduledValues: ReturnType<typeof vi.fn>;
    setValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

interface FakeFilter {
  type: BiquadFilterType;
  frequency: { value: number };
  Q: { value: number };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

function createFakeAudioContext(options?: { state?: AudioContextState; resumeReject?: boolean }) {
  const oscs: FakeOscillator[] = [];
  const gains: FakeGain[] = [];
  const filters: FakeFilter[] = [];

  const ctx = {
    state: options?.state ?? ('running' as AudioContextState),
    currentTime: 0,
    destination: { id: 'destination' },
    createOscillator: vi.fn(() => {
      const osc: FakeOscillator = {
        type: 'sine',
        frequency: {
          value: 440,
          cancelScheduledValues: vi.fn(),
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        detune: { value: 0 },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscs.push(osc);
      return osc;
    }),
    createGain: vi.fn(() => {
      const gain: FakeGain = {
        gain: {
          value: 1,
          cancelScheduledValues: vi.fn(),
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gains.push(gain);
      return gain;
    }),
    createBiquadFilter: vi.fn(() => {
      const filter: FakeFilter = {
        type: 'lowpass',
        frequency: { value: 350 },
        Q: { value: 1 },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      filters.push(filter);
      return filter;
    }),
    resume: vi.fn(() => {
      if (options?.resumeReject) {
        return Promise.reject(new Error('Autoplay blocked'));
      }
      ctx.state = 'running';
      return Promise.resolve();
    }),
    close: vi.fn(() => {
      ctx.state = 'closed';
      return Promise.resolve();
    }),
  };

  return {
    ctx: ctx as unknown as AudioContext,
    raw: ctx,
    oscs,
    gains,
    filters,
  };
}

function createTestContext() {
  const events = new EventBus();
  const commands = new CommandRegistry();
  const symbols = new SymbolRegistry();
  const taals = new TaalRegistry();
  const exporters = new ExporterRegistry();
  const importers = new ImporterRegistry();
  const audio = new AudioRegistry();
  const storage = new StorageRegistry();
  const ui = new UIExtensionRegistry();
  const migrations = createDefaultMigrationRegistry();
  const plugins = new PluginManager();
  const toasts: Array<{ message: string; kind: string }> = [];
  const store = new DocumentStore(createBlankDocument(), { events });

  const ctx: PluginContext = {
    store,
    events,
    commands,
    symbols,
    taals,
    exporters,
    importers,
    audio,
    storage,
    ui,
    migrations,
    toast: (message, kind = 'info') => {
      toasts.push({ message, kind });
    },
  };

  plugins.register(builtinTaalsPlugin);
  plugins.activate('builtin-taals', ctx);

  return { ctx, plugins, toasts, store };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('builtin-tanpura plugin', () => {
  it('supports all 12 chromatic keys including B (246.94 Hz) and 3 just-intonation tunings', () => {
    expect(SA_KEY_OPTIONS).toHaveLength(12);
    const bKey = SA_KEY_OPTIONS.find((k) => k.key === 'B');
    expect(bKey?.frequencyHz).toBeCloseTo(246.94, 2);

    expect(TANPURA_TUNINGS.map((t) => t.id)).toEqual(['sa-pa', 'sa-ma', 'sa-ni']);
    expect(computeStringFrequencies(200, 'sa-pa')).toEqual([150, 200, 200, 100]);
    expect(computeStringFrequencies(300, 'sa-ma')).toEqual([200, 300, 300, 150]);
    expect(computeStringFrequencies(160, 'sa-ni')).toEqual([150, 160, 160, 80]);
  });

  it('prevents rapid OFF→ON race condition and disconnects oscillators, filter, and GainNode', () => {
    vi.useFakeTimers();
    const fake = createFakeAudioContext();
    const mem = new MemoryStorage();
    const controller = new TanpuraController({
      createAudioContext: () => fake.ctx,
      storage: mem,
      fadeOutMs: 220,
    });

    controller.start();
    expect(controller.isPlaying()).toBe(true);
    expect(fake.oscs).toHaveLength(4);
    expect(fake.gains).toHaveLength(1);
    const session1Oscs = [...fake.oscs];
    const session1Gain = fake.gains[0]!;
    const session1Filter = fake.filters[0]!;

    // Toggle OFF, then rapidly back ON within 100ms (before fade timer fires).
    controller.stop();
    expect(controller.isPlaying()).toBe(false);
    vi.advanceTimersByTime(80);

    controller.start();
    expect(controller.isPlaying()).toBe(true);
    expect(fake.oscs).toHaveLength(8);
    const session2Oscs = fake.oscs.slice(4);
    const session2Gain = fake.gains[1]!;

    // Advance past session 1's fade cleanup timer.
    vi.advanceTimersByTime(300);

    // Session 1 MUST be stopped & disconnected (including filter + GainNode).
    for (const osc of session1Oscs) {
      expect(osc.stop).toHaveBeenCalledTimes(1);
      expect(osc.disconnect).toHaveBeenCalledTimes(1);
    }
    expect(session1Filter.disconnect).toHaveBeenCalledTimes(1);
    expect(session1Gain.disconnect).toHaveBeenCalledTimes(1);

    // Session 2 MUST remain completely untouched and playing!
    for (const osc of session2Oscs) {
      expect(osc.stop).not.toHaveBeenCalled();
      expect(osc.disconnect).not.toHaveBeenCalled();
    }
    expect(session2Gain.disconnect).not.toHaveBeenCalled();
    expect(controller.isPlaying()).toBe(true);

    // Double-start guard immediately disposes session 2 before creating session 3.
    controller.start();
    for (const osc of session2Oscs) {
      expect(osc.stop).toHaveBeenCalledTimes(1);
      expect(osc.disconnect).toHaveBeenCalledTimes(1);
    }
    expect(session2Gain.disconnect).toHaveBeenCalledTimes(1);

    controller.dispose();
    const session3Oscs = fake.oscs.slice(8);
    for (const osc of session3Oscs) {
      expect(osc.stop).toHaveBeenCalledTimes(1);
    }
  });

  it('persists key, tuning, and volume prefs safely in storage and handles blocked resume()', async () => {
    const mem = new MemoryStorage();
    const fake = createFakeAudioContext({ state: 'suspended', resumeReject: true });
    const errors: string[] = [];

    const controller = new TanpuraController({
      createAudioContext: () => fake.ctx,
      storage: mem,
      onError: (msg) => errors.push(msg),
    });

    controller.setKey('B');
    controller.setTuning('sa-ma');
    controller.setVolume(0.7);

    const saved = loadTanpuraPrefs(mem);
    expect(saved).toEqual({ key: 'B', tuning: 'sa-ma', volume: 0.7 });
    expect(JSON.parse(mem.getItem(TANPURA_PREFS_KEY) ?? '{}')).toEqual(saved);

    controller.start();
    await Promise.resolve();
    await Promise.resolve();

    expect(controller.isPlaying()).toBe(false);
    expect(errors.some((e) => /blocked/i.test(e))).toBe(true);
    controller.dispose();
  });

  it('registers center toolbar slot, Alt+T command, AudioRegistry instrument, and ARIA state', () => {
    const fake = createFakeAudioContext();
    const mem = new MemoryStorage();
    const { ctx, plugins } = createTestContext();

    plugins.register(
      createBuiltinTanpuraPlugin({ createAudioContext: () => fake.ctx, storage: mem }),
    );
    plugins.activate('builtin-tanpura', ctx);

    expect(ctx.audio.has('tanpura-drone')).toBe(true);
    expect(ctx.commands.findByKeybinding('Alt+T')?.id).toBe('tanpura.toggle');

    const slotItem = ctx.ui.toolbar.list().find((item) => item.id === 'tanpura-controls');
    expect(slotItem?.group).toBe('center');

    const host = document.createElement('div');
    document.body.appendChild(host);
    const cleanup = slotItem!.render(host);

    const control = host.querySelector<HTMLElement>('.tanpura-control')!;
    const btn = host.querySelector<HTMLButtonElement>('#btnTanpura')!;
    const keySelect = host.querySelector<HTMLSelectElement>('#tanpuraKey')!;
    const tuningSelect = host.querySelector<HTMLSelectElement>('#tanpuraTuning')!;
    const vol = host.querySelector<HTMLInputElement>('#tanpuraVolume')!;

    expect(keySelect.options).toHaveLength(12);
    expect(Array.from(keySelect.options).some((o) => o.value === 'B')).toBe(true);
    expect(tuningSelect.options).toHaveLength(3);
    expect(vol.getAttribute('aria-label')).toBe('Tanpura volume');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(control.dataset['playing']).toBe('false');

    ctx.commands.execute('tanpura.toggle');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(control.dataset['playing']).toBe('true');

    ctx.commands.execute('tanpura.toggle');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(control.dataset['playing']).toBe('false');

    cleanup?.();
    plugins.disposeAll(ctx);
  });
});

describe('builtin-file-io plugin', () => {
  it('defers URL.revokeObjectURL and cleans up temporary anchor element on save', () => {
    vi.useFakeTimers();
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const timer = downloadBlobFile(
      new Blob(['{}'], { type: 'application/json' }),
      'Yaman.swarlipi',
    );
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).not.toHaveBeenCalled();
    expect(document.querySelector('a[download="Yaman.swarlipi"]')).toBeNull();

    vi.advanceTimersByTime(OBJECT_URL_REVOKE_DELAY_MS);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock-url');
    clearTimeout(timer);
  });

  it('rejects oversized, malformed, and XSS files without mutating store; uses sr-only accessible input', async () => {
    const { ctx, plugins, store, toasts } = createTestContext();
    const confirmSpy = vi.fn().mockResolvedValue(true);

    plugins.register(createBuiltinFileIoPlugin({ confirmReplace: confirmSpy }));
    plugins.activate('builtin-file-io', ctx);

    expect(ctx.commands.findByKeybinding('Mod+S')?.id).toBe('file.save');
    expect(ctx.commands.findByKeybinding('Mod+O')?.id).toBe('file.open');
    expect(ctx.exporters.has('swarlipi-v2')).toBe(true);
    expect(ctx.importers.has('swarlipi-v1-v2')).toBe(true);

    const slotItem = ctx.ui.toolbar.list().find((item) => item.id === 'file-io-controls');
    expect(slotItem?.group).toBe('right');
    const host = document.createElement('div');
    document.body.appendChild(host);
    slotItem!.render(host);

    const fileInput = host.querySelector<HTMLInputElement>('#fileOpenInput')!;
    expect(fileInput.classList.contains('sr-only')).toBe(true);
    expect(fileInput.getAttribute('accept')).toBe('.swarlipi,application/json,.json');

    const dispatchFile = async (file: File) => {
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change'));
      await new Promise((r) => setTimeout(r, 15));
    };

    const originalDoc = store.getState();

    // 1. Oversized file rejected before reading
    const huge = new File(['x'], 'huge.swarlipi', { type: 'application/json' });
    Object.defineProperty(huge, 'size', { value: MAX_DOCUMENT_BYTES + 10 });
    await dispatchFile(huge);
    expect(store.getState()).toEqual(originalDoc);
    expect(toasts.at(-1)?.kind).toBe('error');

    // 2. Malformed JSON rejected
    await dispatchFile(new File(['{bad json'], 'bad.swarlipi', { type: 'application/json' }));
    expect(store.getState()).toEqual(originalDoc);
    expect(toasts.at(-1)?.kind).toBe('error');

    // 3. Valid v1 XSS payload sanitized with warning toast
    const xssV1 = JSON.stringify({
      title: 'Raga Bhairav',
      taal: 'teentaal',
      sections: [
        {
          title: 'Sthayi',
          avartans: [
            {
              swaras: ['<img src=x onerror="window.__xss=1"><span class="komal">रे</span>'],
              lyrics: ['<script>alert(1)</script>बो'],
            },
          ],
        },
      ],
    });
    await dispatchFile(new File([xssV1], 'xss.swarlipi', { type: 'application/json' }));
    expect(store.getState().meta.title).toBe('Raga Bhairav');
    expect(toasts.at(-1)?.kind).toBe('warning');
    expect(hasDocumentContent(store.getState())).toBe(true);

    // 4. Opening another file when current sheet has content asks confirmReplace; Cancel keeps sheet
    confirmSpy.mockResolvedValueOnce(false);
    const nextDoc = createBlankDocument();
    nextDoc.meta.title = 'Should Not Replace';
    await dispatchFile(
      new File([serializeDocument(nextDoc)], 'next.swarlipi', { type: 'application/json' }),
    );
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(store.getState().meta.title).toBe('Raga Bhairav');

    // 5. Confirm replaces cleanly
    confirmSpy.mockResolvedValueOnce(true);
    if (nextDoc.sections[0]?.mode === 'metered') {
      nextDoc.sections[0].avartans[0]!.beats[0]!.swaras.push(createNoteNode('S'));
    }
    await dispatchFile(
      new File([serializeDocument(nextDoc)], 'next.swarlipi', { type: 'application/json' }),
    );
    expect(store.getState().meta.title).toBe('Should Not Replace');
    expect(fileInput.value).toBe('');

    plugins.disposeAll(ctx);
  });
});

describe('builtin-pdf plugin', () => {
  it('fills white background before drawImage and JPEG encoding in slice helper', () => {
    const ops: string[] = [];
    const fillRect = vi.fn(() => ops.push('fillRect'));
    const drawImage = vi.fn(() => ops.push('drawImage'));
    let fillStyle = '';

    const fakeCtx = {
      get fillStyle() {
        return fillStyle;
      },
      set fillStyle(val: string) {
        fillStyle = val;
        ops.push(`fillStyle:${val}`);
      },
      fillRect,
      drawImage,
    };

    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => fakeCtx,
          toDataURL: (mime: string) => {
            ops.push(`toDataURL:${mime}`);
            return 'data:image/jpeg;base64,fake';
          },
        } as unknown as HTMLCanvasElement;
      }
      return origCreate(tag);
    });

    const source = { width: 800, height: 600 } as HTMLCanvasElement;
    const url = renderPdfSliceToDataUrl(source, { start: 0, end: 300 });
    expect(url).toBe('data:image/jpeg;base64,fake');
    expect(ops).toEqual(['fillStyle:#ffffff', 'fillRect', 'drawImage', 'toDataURL:image/png']);
    ops.length = 0;
    renderPdfSliceToDataUrl(source, { start: 0, end: 300 }, 'jpeg', 0.92);
    expect(ops).toEqual(['fillStyle:#ffffff', 'fillRect', 'drawImage', 'toDataURL:image/jpeg']);
  });

  it('builds a clean Portrait A4 (794px) off-screen stage by default and supports Landscape (1050px)', () => {
    const sheet = document.createElement('article');
    sheet.className = 'sheet-paper';

    const titleInput = document.createElement('input');
    titleInput.id = 'metaTitle';
    titleInput.value = 'Raga Yaman Bandish';
    const titlePrint = document.createElement('span');
    titlePrint.className = 'meta-value-print print-only meta-title-print';

    const secGroup = document.createElement('div');
    const secInput = document.createElement('input');
    secInput.className = 'section-title-input';
    secInput.value = 'स्थायी';
    const secPrint = document.createElement('span');
    secPrint.className = 'section-title-print';
    secGroup.append(secInput, secPrint);

    const delBtn = document.createElement('button');
    delBtn.className = 'no-print';
    delBtn.textContent = 'Delete';

    const cell = document.createElement('div');
    cell.className = 'beat-cell selected';
    cell.setAttribute('contenteditable', 'true');

    sheet.append(titleInput, titlePrint, secGroup, delBtn, cell);

    const stage = buildPdfExportStage(sheet);
    expect(stage.classList.contains('pdf-export-stage')).toBe(true);
    expect(stage.style.width).toBe('794px');
    const landscapeStage = buildPdfExportStage(sheet, {
      paperSize: 'a4',
      orientation: 'landscape',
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
      showGridBorders: false,
      showAlaap: false,
      pageBreakAfterMeta: true,
      autoFitNotes: true,
    });
    expect(landscapeStage.style.width).toBe('1050px');
    expect(landscapeStage.classList.contains('pdf-no-grid-borders')).toBe(true);
    expect(landscapeStage.classList.contains('pdf-auto-fit')).toBe(true);
    expect(stage.classList.contains('pdf-no-grid-borders')).toBe(false);
    expect(stage.classList.contains('pdf-auto-fit')).toBe(true);
    expect(stage.querySelector('.meta-title-print')?.textContent).toBe('Raga Yaman Bandish');
    expect(stage.querySelectorAll('.section-title-print')).toHaveLength(1);
    expect(stage.querySelector('.section-title-print')?.textContent).toBe('स्थायी');
    expect(stage.querySelector('.section-title-input')).toBeNull();
    expect(stage.querySelector('.no-print')).toBeNull();
    expect(stage.querySelector('.beat-cell')?.classList.contains('selected')).toBe(false);
    expect(stage.querySelector('.beat-cell')?.getAttribute('contenteditable')).toBe('false');
  });

  it('guards empty canvas ranges gracefully, waits for fonts, cleans up stage, and registers right-slot controls', async () => {
    const sheet = document.createElement('article');
    sheet.className = 'sheet-paper';
    document.body.appendChild(sheet);

    const fontWait = vi.fn().mockResolvedValue(undefined);
    const saveMock = vi.fn();

    // Empty canvas (height 0) => ranges.length === 0 => no crash, clean empty result
    const emptyOutcome = await exportSheetToPdf(createBlankDocument(), sheet, {
      waitForFonts: fontWait,
      loadHtml2Canvas: async () => async () => ({ width: 800, height: 0 }) as HTMLCanvasElement,
      loadJsPdf: async () =>
        class MockJsPdf {
          internal = { pageSize: { getWidth: () => 297, getHeight: () => 210 } };
          addPage = vi.fn();
          addImage = vi.fn();
          setFontSize = vi.fn();
          setTextColor = vi.fn();
          text = vi.fn();
          save = saveMock;
        },
    });

    expect(fontWait).toHaveBeenCalledTimes(1);
    expect(emptyOutcome).toEqual({ pages: 0, empty: true });
    expect(saveMock).not.toHaveBeenCalled();
    expect(document.querySelector('.pdf-export-stage')).toBeNull();

    // Plugin registration check
    const { ctx, plugins } = createTestContext();
    plugins.register(createBuiltinPdfPlugin({ getSheetElement: () => sheet }));
    plugins.activate('builtin-pdf', ctx);
    expect(ctx.commands.findByKeybinding('Mod+P')?.id).toBe('pdf.print');
    expect(ctx.exporters.has('pdf-client')).toBe(true);
    expect(ctx.exporters.has('print-vector')).toBe(true);
    expect(ctx.ui.toolbar.list().find((i) => i.id === 'pdf-controls')?.group).toBe('right');
    plugins.disposeAll(ctx);
  });

  it('keeps Palta freeform sections when showAlaap is false and uses updated SECTION_PRESETS', async () => {
    const { SECTION_PRESETS } = await import('../../src/editor/gridView');
    const presetIds = SECTION_PRESETS.map((p) => p.id);
    expect(presetIds).toContain('swar-vistar');
    expect(SECTION_PRESETS.find((p) => p.id === 'swar-vistar')?.pinnedTop).toBe(true);
    expect(presetIds).toContain('palta');
    expect(presetIds).toContain('alaap-taal');
    expect(SECTION_PRESETS.find((p) => p.id === 'alaap-taal')?.numbered).toBe(true);
    for (const removed of ['sanchari', 'abhog', 'mukhda', 'toda', 'tihai', 'alankar']) {
      expect(presetIds).not.toContain(removed);
    }

    const sheet = document.createElement('article');
    sheet.className = 'sheet-paper';
    const makeFreeformSection = (title: string, text: string) => {
      const sec = document.createElement('section');
      sec.className = 'section-block';
      sec.dataset['sectionMode'] = 'freeform';
      const titleEl = document.createElement('div');
      titleEl.className = 'section-title-print';
      titleEl.textContent = title;
      const lineEl = document.createElement('div');
      lineEl.className = 'freeform-line';
      lineEl.textContent = text;
      sec.append(titleEl, lineEl);
      return sec;
    };
    sheet.append(
      makeFreeformSection('आलाप / स्वर विस्तार (Alaap / Swar Vistar)', 'सा रे ग'),
      makeFreeformSection('पलटा (Palta)', 'सा रे ग, रे ग म'),
    );
    const stage = buildPdfExportStage(sheet, {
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
      showAlaap: false,
      pageBreakAfterMeta: false,
      autoFitNotes: true,
    });
    const titles = Array.from(stage.querySelectorAll('.section-title-print')).map(
      (el) => el.textContent,
    );
    expect(titles).toEqual(['पलटा (Palta)']);
  });
});
