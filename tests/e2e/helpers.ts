import { expect, type Download, type Locator, type Page } from '@playwright/test';

export interface TaalSpec {
  readonly id: string;
  readonly labelPattern: RegExp;
  readonly beats: number;
  readonly vibhags: readonly number[];
  readonly symbols: Readonly<Record<number, string>>;
}

/**
 * Authoritative Bhatkhande taal reference table matching
 * `spec_miner_musician_1/handoff.md` §3.1 and `PROJECT.md`.
 * Marker keys are 0-indexed matra positions.
 */
export const TAAL_SPECS: readonly TaalSpec[] = [
  {
    id: 'teentaal',
    labelPattern: /teentaal|तीनताल/i,
    beats: 16,
    vibhags: [0, 4, 8, 12],
    symbols: { 0: '×', 4: '2', 8: '0', 12: '3' },
  },
  {
    id: 'ektaal',
    labelPattern: /ektaal|एकताल/i,
    beats: 12,
    vibhags: [0, 2, 4, 6, 8, 10],
    symbols: { 0: '×', 2: '0', 4: '2', 6: '0', 8: '3', 10: '4' },
  },
  {
    id: 'jhaptaal',
    labelPattern: /jhaptaal|झपताल/i,
    beats: 10,
    vibhags: [0, 2, 5, 7],
    symbols: { 0: '×', 2: '2', 5: '0', 7: '3' },
  },
  {
    id: 'rupak',
    labelPattern: /rupak|रूपक/i,
    beats: 7,
    vibhags: [0, 3, 5],
    symbols: { 0: '×/0', 3: '2', 5: '3' },
  },
  {
    id: 'dadra',
    labelPattern: /dadra|दादरा/i,
    beats: 6,
    vibhags: [0, 3],
    symbols: { 0: '×', 3: '0' },
  },
  {
    id: 'keherwa',
    labelPattern: /keherwa|कहरवा/i,
    beats: 8,
    vibhags: [0, 4],
    symbols: { 0: '×', 4: '0' },
  },
  {
    id: 'dhamar',
    labelPattern: /dhamar|धमार/i,
    beats: 14,
    vibhags: [0, 5, 7, 10],
    symbols: { 0: '×', 5: '2', 7: '0', 10: '3' },
  },
  {
    id: 'chautaal',
    labelPattern: /(^|\s|\()chautaal|चौताल/i,
    beats: 12,
    vibhags: [0, 2, 4, 6, 8, 10],
    symbols: { 0: '×', 2: '0', 4: '2', 6: '0', 8: '3', 10: '4' },
  },
  {
    id: 'ada_chautaal',
    labelPattern: /ada[\s_-]*chautaal|आड़ा चौताल/i,
    beats: 14,
    vibhags: [0, 2, 4, 6, 8, 10, 12],
    symbols: { 0: '×', 2: '2', 4: '0', 6: '3', 8: '0', 10: '4', 12: '0' },
  },
  {
    id: 'deepchandi',
    labelPattern: /deepchandi|दीपचंदी/i,
    beats: 14,
    vibhags: [0, 3, 7, 10],
    symbols: { 0: '×', 3: '2', 7: '0', 10: '3' },
  },
  {
    id: 'tilwada',
    labelPattern: /tilwada|तिलवाड़ा/i,
    beats: 16,
    vibhags: [0, 4, 8, 12],
    symbols: { 0: '×', 4: '2', 8: '0', 12: '3' },
  },
  {
    id: 'sultaal',
    labelPattern: /sultaal|sooltaal|सूलताल/i,
    beats: 10,
    vibhags: [0, 2, 4, 6, 8],
    symbols: { 0: '×', 2: '0', 4: '2', 6: '3', 8: '0' },
  },
  {
    id: 'bhajani',
    labelPattern: /bhajani|भजनी/i,
    beats: 8,
    vibhags: [0, 4],
    symbols: { 0: '×', 4: '0' },
  },
  {
    id: 'jhoomra',
    labelPattern: /jhoomra|झूमरा/i,
    beats: 14,
    vibhags: [0, 3, 7, 10],
    symbols: { 0: '×', 3: '2', 7: '0', 10: '3' },
  },
];

export const CHROMATIC_KEYS = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export const SECTION_PRESET_PATTERNS = {
  swarVistar: /swar\s*vistar|स्वर\s*विस्तार/i,
  palta: /palta|पलटा/i,
  sthayi: /sthayi|स्थायी/i,
  antara: /antara|अंतरा/i,
  sanchari: /sanchari|संचारी/i,
  abhog: /abhog|आभोग/i,
  alaap: /alaap|आलाप/i,
  alaapTaal: /alaap.*taal|आलाप.*तालबद्ध/i,
  taan: /taan|तान/i,
  toda: /toda|तोड़ा/i,
  tihai: /tihai|तिहाई/i,
  alankar: /alankar|palta|अलंकार|पलटा/i,
} as const;

export const SWARA_DEVA = ['सा', 'रे', 'ग', 'म', 'प', 'ध', 'नि'] as const;
export const SWARA_ROMAN = ['Sa', 'Re', 'Ga', 'Ma', 'Pa', 'Dha', 'Ni'] as const;
export const SWARA_COMPACT = ['S', 'R', 'G', 'M', 'P', 'D', 'N'] as const;

/**
 * Centralized resilient locators for Swarlipi Studio.
 * Uses accessible ARIA roles, labels, and visible bilingual copy.
 * If exact wording changes in M3/M4 UX review, adjust only this file.
 */
export function createAppLocators(page: Page) {
  const header = page.locator('.studio-header, header').first();
  const sheet = page.locator('.sheet-paper, main').first();
  const keypad = page.locator('.keypad-dock, [aria-label*="keypad" i]').first();
  const sectionsContainer = page.locator('.sections-container, main').first();

  const sectionBlock = (index: number): Locator => page.locator('.section-block').nth(index);
  const avartanRow = (sectionIndex: number, lineIndex: number): Locator =>
    sectionBlock(sectionIndex).locator('.line-row').nth(lineIndex);

  return {
    header,
    sheet,
    keypad,
    sectionsContainer,

    // Status & History
    statusBadge: page.locator('.status-badge').first(),
    undoButton: page.getByRole('button', { name: /undo/i }).first(),
    redoButton: page.getByRole('button', { name: /redo/i }).first(),
    shortcutsButton: page.getByRole('button', { name: /shortcut|keyboard/i }).first(),

    // File & Export Actions
    newButton: page.getByRole('button', { name: /^new(\s+sheet|\s+composition)?$/i }).first(),
    saveButton: page
      .getByRole('button', { name: /^save(\s+file|\s+project(\s+file)?|\.swarlipi)?$/i })
      .first(),
    openButton: page
      .getByRole('button', { name: /^open(\s+file|\s+project(\s+file)?|\.swarlipi)?$/i })
      .first(),
    openFileInput: page.locator('input[type="file"][accept*="swarlipi" i]').first(),
    exportPdfButton: page.getByRole('button', { name: /export\s*pdf|download\s*pdf/i }).first(),
    printButton: page.getByRole('button', { name: /^print(\s*notation|\s*\/\s*pdf)?$/i }).first(),

    // Script Segmented Control (अ / Sa / S)
    scriptGroup: page.getByRole('group', { name: /script/i }).first(),
    scriptDevaButton: page
      .getByRole('button', { name: /^(अ$|devanagari|deva)/i })
      .or(page.getByRole('radio', { name: /^(अ$|devanagari|deva)/i }))
      .first(),
    scriptRomanButton: page
      .getByRole('button', { name: /^(Sa$|roman(\s+full(\s+script)?)?(\s*\(|$))/i })
      .or(page.getByRole('radio', { name: /^(Sa$|roman(\s+full(\s+script)?)?(\s*\(|$))/i }))
      .first(),
    scriptCompactButton: page
      .getByRole('button', { name: /^(S$|roman\s+compact|compact)/i })
      .or(page.getByRole('radio', { name: /^(S$|roman\s+compact|compact)/i }))
      .first(),

    // Tanpura Controls
    tanpuraToggle: page.getByRole('button', { name: /tanpura|shruti|drone/i }).first(),
    tanpuraKeySelect: page.getByLabel(/tanpura\s*(key|scale|pitch|sa)|shruti\s*key/i).first(),
    tanpuraTuningSelect: page.getByLabel(/tanpura\s*tuning|drone\s*tuning|tuning/i).first(),
    tanpuraVolumeSlider: page.getByLabel(/tanpura\s*volume|volume/i).first(),

    // Core Metadata Fields
    titleInput: page.getByLabel(/^(raga\s+name\s*\/\s*sheet\s+|composition\s+)?title$/i).first(),
    ragaInput: page.getByRole('textbox', { name: /^raga$|^राग$/i }).first(),
    taalSelect: page.getByLabel(/^taal\b|^ताल/i).first(),
    layaInput: page.getByLabel(/^laya\b|^लय|^tempo/i).first(),
    composerInput: page.getByLabel(/^composer\b|^रचयिता|^bandish\s*by/i).first(),
    thekaToggle: page
      .getByLabel(/theka|bols/i)
      .or(page.getByRole('button', { name: /theka|bols/i }))
      .first(),

    // Extended Collapsible Raga Metadata
    extendedMetaToggle: page
      .getByRole('button', { name: /raga\s*details|more\s*metadata|extended|details/i })
      .first(),
    thaatInput: page.getByLabel(/thaat|थाट/i).first(),
    aarohInput: page.getByLabel(/aaroh|आरोह/i).first(),
    avarohInput: page.getByLabel(/avaroh|अवरोह/i).first(),
    pakadInput: page.getByLabel(/pakad|पकड़/i).first(),
    vadiInput: page.getByLabel(/^vadi\b|वादी/i).first(),
    samvadiInput: page.getByLabel(/samvadi|संवादी/i).first(),
    samayInput: page.getByLabel(/samay|time\s*of\s*day|समय/i).first(),
    formInput: page.getByLabel(/^form\b|genre|style/i).first(),
    bpmInput: page.getByLabel(/\bbpm\b/i).first(),

    // Notation Legend toggle (optional)
    legendToggle: page
      .getByLabel(/legend|notation\s*key/i)
      .or(page.getByRole('button', { name: /legend|notation\s*key/i }))
      .first(),
    legend: page.locator('.notation-legend').first(),

    // Sections & Lines
    sectionBlocks: page.locator('.section-block'),
    sectionBlock,
    sectionTitleInput: (sectionIndex: number): Locator =>
      sectionBlock(sectionIndex)
        .locator('.section-title-input')
        .or(sectionBlock(sectionIndex).getByRole('textbox', { name: /section\s*title/i }))
        .first(),
    addLineButton: (sectionIndex: number): Locator =>
      sectionBlock(sectionIndex)
        .getByRole('button', { name: /add\s*(line|avartan|phrase)/i })
        .first(),
    deleteSectionButton: (sectionIndex: number): Locator =>
      sectionBlock(sectionIndex)
        .getByRole('button', { name: /(delete|remove).*section/i })
        .first(),
    sectionPresetButton: (pattern: RegExp): Locator =>
      page.locator('.add-section-bar').getByRole('button', { name: pattern }).first(),
    avartanRows: (sectionIndex: number): Locator => sectionBlock(sectionIndex).locator('.line-row'),
    avartanRow,
    duplicateLineButton: (sectionIndex: number, lineIndex: number): Locator =>
      avartanRow(sectionIndex, lineIndex)
        .getByRole('button', { name: /duplicate/i })
        .first(),
    moveLineUpButton: (sectionIndex: number, lineIndex: number): Locator =>
      avartanRow(sectionIndex, lineIndex)
        .getByRole('button', { name: /move.*\bup\b/i })
        .first(),
    moveLineDownButton: (sectionIndex: number, lineIndex: number): Locator =>
      avartanRow(sectionIndex, lineIndex)
        .getByRole('button', { name: /move.*\bdown\b/i })
        .first(),
    deleteLineButton: (sectionIndex: number, lineIndex: number): Locator =>
      avartanRow(sectionIndex, lineIndex)
        .getByRole('button', { name: /delete\s*(line|avartan|row)|remove\s*(line|avartan|row)/i })
        .first(),

    // Free-time / Alaap editable line
    freeformLine: (sectionIndex: number, lineIndex = 0): Locator =>
      sectionBlock(sectionIndex).locator('.freeform-line').nth(lineIndex),

    // Beat Grid Cells (accessible role="textbox" + beat-specific aria-label)
    beatCells: (sectionIndex: number, lineIndex: number): Locator =>
      avartanRow(sectionIndex, lineIndex).locator('.beat-cell'),
    swaraCell: (sectionIndex: number, lineIndex: number, beat1Based: number): Locator =>
      avartanRow(sectionIndex, lineIndex)
        .getByRole('textbox', {
          name: new RegExp(
            `swara.*(?:beat|matra)\\s*${beat1Based}\\b|(?:beat|matra)\\s*${beat1Based}\\b.*swara`,
            'i',
          ),
        })
        .first(),
    lyricCell: (sectionIndex: number, lineIndex: number, beat1Based: number): Locator =>
      avartanRow(sectionIndex, lineIndex)
        .getByRole('textbox', {
          name: new RegExp(
            `lyric.*(?:beat|matra)\\s*${beat1Based}\\b|(?:beat|matra)\\s*${beat1Based}\\b.*lyric`,
            'i',
          ),
        })
        .first(),
    symbolCells: (sectionIndex: number, lineIndex: number): Locator =>
      avartanRow(sectionIndex, lineIndex).locator('.cell-symbol'),
    thekaCells: (sectionIndex: number, lineIndex: number): Locator =>
      avartanRow(sectionIndex, lineIndex).locator('.cell-theka'),
    matraNumCells: (sectionIndex: number, lineIndex: number): Locator =>
      avartanRow(sectionIndex, lineIndex).locator('.cell-num'),

    // Virtual Keypad — Swaras
    swaraButton: (label: string): Locator =>
      keypad
        .locator('.keypad-btn-swara')
        .filter({ hasText: new RegExp(`^\\s*${escapeRegExp(label)}\\s*$`) })
        .first(),

    // Virtual Keypad — Modifiers
    komalButton: keypad.getByRole('button', { name: /komal|कोमल/i }).first(),
    tivraButton: keypad.getByRole('button', { name: /tivra|तीव्र/i }).first(),
    taarButton: keypad.getByRole('button', { name: /^(?!.*ati).*taar|^(?!.*अति).*तार/i }).first(),
    mandraButton: keypad
      .getByRole('button', { name: /^(?!.*ati).*mandra|^(?!.*अति).*मंद्र/i })
      .first(),
    atiTaarButton: keypad.getByRole('button', { name: /ati[\s-]*taar|अति[\s-]*तार/i }).first(),
    atiMandraButton: keypad.getByRole('button', { name: /ati[\s-]*mandra|अति[\s-]*मंद्र/i }).first(),

    // Virtual Keypad — Ornaments & Symbols
    kanButton: keypad.getByRole('button', { name: /\bkan\b|कण/i }).first(),
    groupButton: keypad.getByRole('button', { name: /group|ardhachandra|समूह/i }).first(),
    meendButton: keypad.getByRole('button', { name: /meend|मींड/i }).first(),
    khatkaButton: keypad.getByRole('button', { name: /khatka|खटका/i }).first(),
    andolanButton: keypad.getByRole('button', { name: /andolan|आंदोलन/i }).first(),
    gamakButton: keypad.getByRole('button', { name: /gamak|गमक/i }).first(),
    avagrahaButton: keypad.getByRole('button', { name: /avagraha|ऽ/i }).first(),
    sustainButton: keypad.locator('#btnSustain').first(),
    clearCellButton: keypad.getByRole('button', { name: /clear(\s*cell)?/i }).first(),

    // Dialogs & Toasts
    dialog: page.getByRole('dialog').first(),
    toastRegion: page.locator('.toast-container').first(),
    toastItems: page.locator('.toast'),
  };
}

export type AppLocators = ReturnType<typeof createAppLocators>;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isExternalRequest(url: string, baseURL: string): boolean {
  if (
    url.startsWith('data:') ||
    url.startsWith('blob:') ||
    url.startsWith('about:') ||
    url.startsWith('chrome-extension:')
  ) {
    return false;
  }
  try {
    const reqUrl = new URL(url);
    const originUrl = new URL(baseURL);
    return reqUrl.origin !== originUrl.origin;
  } catch {
    return false;
  }
}

export interface ErrorMonitor {
  readonly pageErrors: string[];
  readonly consoleErrors: string[];
  readonly externalRequests: string[];
  readonly xssTriggered: () => Promise<boolean>;
  readonly assertClean: (opts?: { allowConsoleErrors?: boolean }) => void;
}

export function attachErrorMonitor(page: Page, baseURL = 'http://127.0.0.1:4173'): ErrorMonitor {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const externalRequests: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('request', (req) => {
    const url = req.url();
    if (isExternalRequest(url, baseURL)) {
      externalRequests.push(url);
    }
  });

  return {
    pageErrors,
    consoleErrors,
    externalRequests,
    async xssTriggered(): Promise<boolean> {
      return page.evaluate(() => {
        const w = window as unknown as Record<string, unknown>;
        return Boolean(w.__swarlipiXss || w.__xss);
      });
    },
    assertClean(opts?: { allowConsoleErrors?: boolean }): void {
      expect(
        externalRequests,
        `Unexpected external requests: ${externalRequests.join(', ')}`,
      ).toEqual([]);
      expect(pageErrors, `Unexpected page errors: ${pageErrors.join(' | ')}`).toEqual([]);
      if (!opts?.allowConsoleErrors) {
        expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join(' | ')}`).toEqual(
          [],
        );
      }
    },
  };
}

/**
 * Installs a lightweight Web Audio API lifecycle probe on the browser window
 * so tests can observe OscillatorNode start/stop and GainNode disconnect calls
 * without touching application source internals.
 */
export async function installAudioProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    interface AudioProbe {
      oscCreated: number;
      oscStarted: number;
      oscStopped: number;
      gainCreated: number;
      gainDisconnected: number;
      activeOscIds: number[];
      stoppedOscIds: number[];
    }

    const probe: AudioProbe = {
      oscCreated: 0,
      oscStarted: 0,
      oscStopped: 0,
      gainCreated: 0,
      gainDisconnected: 0,
      activeOscIds: [],
      stoppedOscIds: [],
    };
    (window as unknown as Record<string, unknown>).__audioProbe = probe;

    const OrigCtx = window.AudioContext;
    if (!OrigCtx) return;

    const proto = OrigCtx.prototype;
    const origCreateOsc = proto.createOscillator;
    const origCreateGain = proto.createGain;

    proto.createOscillator = function (this: AudioContext): OscillatorNode {
      const osc = origCreateOsc.call(this);
      const id = ++probe.oscCreated;
      const origStart = osc.start.bind(osc);
      const origStop = osc.stop.bind(osc);
      osc.start = (when?: number) => {
        probe.oscStarted += 1;
        probe.activeOscIds.push(id);
        return origStart(when);
      };
      osc.stop = (when?: number) => {
        probe.oscStopped += 1;
        probe.stoppedOscIds.push(id);
        return origStop(when);
      };
      return osc;
    };

    proto.createGain = function (this: AudioContext): GainNode {
      const gain = origCreateGain.call(this);
      probe.gainCreated += 1;
      const origDisconnect = gain.disconnect.bind(gain);
      gain.disconnect = ((...args: unknown[]) => {
        probe.gainDisconnected += 1;
        return (origDisconnect as (...a: unknown[]) => void)(...args);
      }) as typeof gain.disconnect;
      return gain;
    };
  });
}

export interface AudioProbeSnapshot {
  oscCreated: number;
  oscStarted: number;
  oscStopped: number;
  gainCreated: number;
  gainDisconnected: number;
  activeOscIds: number[];
  stoppedOscIds: number[];
}

export async function readAudioProbe(page: Page): Promise<AudioProbeSnapshot> {
  return page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    return w.__audioProbe as AudioProbeSnapshot;
  });
}

export async function openApp(page: Page): Promise<AppLocators> {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  return createAppLocators(page);
}

export async function focusCell(cell: Locator): Promise<void> {
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  await expect(cell).toBeFocused();
}

export async function selectAllInCell(page: Page, cell: Locator): Promise<void> {
  await focusCell(cell);
  await cell.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
}

export async function pasteIntoCell(
  page: Page,
  cell: Locator,
  html: string,
  plainText: string,
): Promise<void> {
  await focusCell(cell);
  await cell.evaluate(
    (el, payload) => {
      const dt = new DataTransfer();
      dt.setData('text/html', payload.html);
      dt.setData('text/plain', payload.plainText);
      const evt = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });
      el.dispatchEvent(evt);
    },
    { html, plainText },
  );
  // Allow DOM & store sync microtask
  await page.waitForTimeout(50);
}

export async function uploadSwarlipiFile(
  locators: AppLocators,
  filename: string,
  content: string,
  mimeType = 'application/json',
): Promise<void> {
  await locators.openFileInput.setInputFiles({
    name: filename,
    mimeType,
    buffer: Buffer.from(content, 'utf-8'),
  });
}

export async function selectTaal(locators: AppLocators, taal: TaalSpec): Promise<void> {
  const optionValue = await locators.taalSelect.evaluate((el, patternSource) => {
    const select = el as HTMLSelectElement;
    const re = new RegExp(patternSource, 'i');
    for (const opt of Array.from(select.options)) {
      if (re.test(opt.value) || re.test(opt.textContent ?? '')) {
        return opt.value;
      }
    }
    return null;
  }, taal.labelPattern.source);
  expect(optionValue, `Taal option matching ${taal.labelPattern} not found`).not.toBeNull();
  await locators.taalSelect.selectOption(optionValue as string);
}

export async function selectOptionByPattern(select: Locator, pattern: RegExp): Promise<void> {
  const optionValue = await select.evaluate((el, patternSource) => {
    const htmlSelect = el as HTMLSelectElement;
    const re = new RegExp(patternSource, 'i');
    for (const opt of Array.from(htmlSelect.options)) {
      if (re.test(opt.value) || re.test(opt.textContent ?? '')) {
        return opt.value;
      }
    }
    return null;
  }, pattern.source);
  expect(optionValue, `Option matching ${pattern} not found`).not.toBeNull();
  await select.selectOption(optionValue as string);
}

export async function readDownloadText(download: Download): Promise<string> {
  const stream = await download.createReadStream();
  expect(stream, 'Expected readable download stream').not.toBeNull();
  const chunks: Buffer[] = [];
  for await (const chunk of stream as AsyncIterable<Buffer | string>) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf-8') : chunk);
  }
  return Buffer.concat(chunks).toString('utf-8');
}

export async function readDownloadBuffer(download: Download): Promise<Buffer> {
  const stream = await download.createReadStream();
  expect(stream, 'Expected readable download stream').not.toBeNull();
  const chunks: Buffer[] = [];
  for await (const chunk of stream as AsyncIterable<Buffer | string>) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf-8') : chunk);
  }
  return Buffer.concat(chunks);
}

export function expectFilenameSafe(
  filename: string,
  expectedExtension: '.swarlipi' | '.pdf',
): void {
  expect(
    filename.endsWith(expectedExtension),
    `Expected ${filename} to end with ${expectedExtension}`,
  ).toBe(true);
  const stem = filename.slice(0, -expectedExtension.length);
  expect(stem.trim().length, `Expected non-empty stem for ${filename}`).toBeGreaterThan(0);
  // Windows/macOS forbidden characters and ASCII control chars
  const forbidden = /[/\\:*?"<>|]/;
  const hasControlChar = Array.from(stem).some((ch) => ch.charCodeAt(0) < 0x20);
  expect(forbidden.test(stem) || hasControlChar, `Forbidden filename characters in "${stem}"`).toBe(
    false,
  );
}

export async function expectTaalSymbols(
  locators: AppLocators,
  sectionIndex: number,
  lineIndex: number,
  taal: TaalSpec,
): Promise<void> {
  const cells = locators.symbolCells(sectionIndex, lineIndex);
  await expect(cells).toHaveCount(taal.beats);
  for (let idx = 0; idx < taal.beats; idx += 1) {
    const expected = taal.symbols[idx] ?? '';
    await expect(cells.nth(idx)).toHaveText(expected);
  }
}

export interface ModifierStyleSignature {
  alteration: string | null;
  octave: string | null;
  before: {
    content: string;
    bottom: string;
    top: string;
    width: string;
    height: string;
    backgroundImage: string;
    backgroundPosition: string;
    backgroundSize: string;
  };
  after: {
    content: string;
    bottom: string;
    top: string;
    width: string;
    height: string;
    backgroundImage: string;
    backgroundPosition: string;
    backgroundSize: string;
  };
}

export async function getModifierStyleSignature(note: Locator): Promise<ModifierStyleSignature> {
  return note.evaluate((el) => {
    const before = window.getComputedStyle(el, '::before');
    const after = window.getComputedStyle(el, '::after');
    return {
      alteration: el.getAttribute('data-alteration'),
      octave: el.getAttribute('data-octave'),
      before: {
        content: before.content,
        bottom: before.bottom,
        top: before.top,
        width: before.width,
        height: before.height,
        backgroundImage: before.backgroundImage,
        backgroundPosition: before.backgroundPosition,
        backgroundSize: before.backgroundSize,
      },
      after: {
        content: after.content,
        bottom: after.bottom,
        top: after.top,
        width: after.width,
        height: after.height,
        backgroundImage: after.backgroundImage,
        backgroundPosition: after.backgroundPosition,
        backgroundSize: after.backgroundSize,
      },
    };
  });
}

export async function waitForAutoSave(page: Page, locators: AppLocators): Promise<void> {
  await expect(locators.statusBadge).toContainText(/saved/i, { timeout: 5_000 });
  await page.waitForTimeout(100);
}

/**
 * Picks a Kan grace note from the Kan picker if a popover/dialog opens,
 * or handles direct insertion if the UI uses an inline picker.
 */
export async function pickKanNote(
  page: Page,
  locators: AppLocators,
  noteLabel: string,
): Promise<void> {
  await locators.kanButton.click();
  const picker = page
    .locator('.kan-picker-bar, .kan-picker, [role="dialog"], [role="menu"], [role="listbox"]')
    .filter({ hasText: noteLabel })
    .first();
  if (await picker.isVisible({ timeout: 1_500 }).catch(() => false)) {
    const labelRe = new RegExp(
      `(^\\s*${escapeRegExp(noteLabel)}\\s*$|Insert\\s+${escapeRegExp(noteLabel)}\\s+as\\s+Kan)`,
      'i',
    );
    const option = picker
      .getByRole('button', { name: labelRe })
      .or(picker.getByRole('menuitem', { name: labelRe }))
      .or(picker.getByRole('option', { name: labelRe }))
      .first();
    await option.click();
    const closeKan = page.locator('#btnCloseKan');
    if (await closeKan.isVisible().catch(() => false)) {
      await closeKan.click();
    }
  }
}

export function buildLegacyV1HtmlDoc(options?: {
  title?: string;
  raga?: string;
  taal?: string;
  laya?: string;
  composer?: string;
  script?: 'deva' | 'roman';
  swaras?: string[];
  lyrics?: string[];
}): string {
  const taal = options?.taal ?? 'teentaal';
  const defaultSwaras = [
    '<span class="tivra"><span class="dot-above">म</span></span>',
    '<span class="komal"><span class="mandra">ध</span></span>',
    '<span class="taar">सा</span>',
    '<span class="swara-kan">नि</span>सा',
    '<span class="swara-group"><span class="komal">रे</span> <span class="komal">ग</span></span>',
    '<span class="swara-meend">प <span class="tivra">म</span></span>',
    'ग',
    '-',
    'सा',
    'रे',
    'ग',
    'म',
    'प',
    'ध',
    'नि',
    '<span class="dot-above">सा</span>',
  ];
  const defaultLyrics = [
    'सा',
    'रे',
    'ग',
    'म',
    'प',
    'ध',
    'नि',
    'सा',
    'आ',
    'ऽ',
    'री',
    'ऽ',
    'पि',
    'या',
    'ब',
    'ना',
  ];

  return JSON.stringify({
    title: options?.title ?? 'Legacy Yaman v1',
    raga: options?.raga ?? 'Yaman',
    taal,
    laya: options?.laya ?? 'Madhya',
    composer: options?.composer ?? 'Traditional',
    script: options?.script ?? 'deva',
    sections: [
      {
        id: 'sec_legacy_1',
        title: 'स्थायी (Sthayi)',
        avartans: [
          {
            swaras: options?.swaras ?? defaultSwaras,
            lyrics: options?.lyrics ?? defaultLyrics,
          },
        ],
      },
    ],
  });
}

export type MalformedVector =
  | 'invalid-json'
  | 'xss-img-onerror'
  | 'xss-script-tag'
  | 'missing-avartans'
  | 'empty-sections'
  | 'proto-taal'
  | 'unknown-taal'
  | 'missing-lyrics';

export function buildMalformedOrXssDoc(vector: MalformedVector): string {
  switch (vector) {
    case 'invalid-json':
      return '{ this is not valid JSON ';
    case 'xss-img-onerror':
      return JSON.stringify({
        title: 'XSS Probe',
        taal: 'teentaal',
        sections: [
          {
            id: 's1',
            title: 'Sthayi',
            avartans: [
              {
                swaras: ['<img src=x onerror="window.__swarlipiXss=1">ग'],
                lyrics: ['<img src=x onerror="window.__swarlipiXss=1">'],
              },
            ],
          },
        ],
      });
    case 'xss-script-tag':
      return JSON.stringify({
        title: '<script>window.__swarlipiXss=1</script>Safe',
        taal: 'teentaal',
        sections: [
          {
            id: 's1',
            title: 'Sthayi',
            avartans: [
              {
                swaras: ['<script>window.__swarlipiXss=1</script>सा'],
                lyrics: ['सा'],
              },
            ],
          },
        ],
      });
    case 'missing-avartans':
      return JSON.stringify({
        title: 'No Avartans',
        taal: 'teentaal',
        sections: [{ id: 's1', title: 'Sthayi' }],
      });
    case 'empty-sections':
      return JSON.stringify({
        title: 'Empty Sections',
        taal: 'teentaal',
        sections: [],
      });
    case 'proto-taal':
      return JSON.stringify({
        title: 'Proto Taal',
        taal: '__proto__',
        sections: [
          {
            id: 's1',
            title: 'Sthayi',
            avartans: [{ swaras: ['सा'], lyrics: [''] }],
          },
        ],
      });
    case 'unknown-taal':
      return JSON.stringify({
        title: 'Unknown Taal',
        taal: 'nonexistent_taal_xyz',
        sections: [
          {
            id: 's1',
            title: 'Sthayi',
            avartans: [{ swaras: ['सा'], lyrics: [''] }],
          },
        ],
      });
    case 'missing-lyrics':
      return JSON.stringify({
        title: 'Missing Lyrics Array',
        taal: 'dadra',
        sections: [
          {
            id: 's1',
            title: 'Sthayi',
            avartans: [{ swaras: ['सा', 'रे', 'ग', 'म', 'प', 'ध'] }],
          },
        ],
      });
  }
}

export async function waitForServiceWorkerReady(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false;
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 5_000)),
      ]);
      return Boolean(reg && reg.active);
    } catch {
      return false;
    }
  });
}

export async function expectCloseOnEscapeAndBackdrop(
  page: Page,
  openDialog: () => Promise<void>,
  dialog: Locator,
): Promise<void> {
  await openDialog();
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await openDialog();
  await expect(dialog).toBeVisible();
  const backdrop = page.locator('.modal-backdrop').first();
  if (await backdrop.isVisible()) {
    await backdrop.click({ position: { x: 4, y: 4 } });
    await expect(dialog).toBeHidden();
  }
}
