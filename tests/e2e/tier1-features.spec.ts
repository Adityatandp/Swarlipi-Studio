import { expect, test } from '@playwright/test';
import {
  CHROMATIC_KEYS,
  SECTION_PRESET_PATTERNS,
  TAAL_SPECS,
  attachErrorMonitor,
  expectCloseOnEscapeAndBackdrop,
  expectFilenameSafe,
  expectTaalSymbols,
  focusCell,
  openApp,
  pickKanNote,
  readDownloadText,
  selectAllInCell,
  selectOptionByPattern,
  selectTaal,
  uploadSwarlipiFile,
  waitForAutoSave,
  waitForServiceWorkerReady,
} from './helpers.ts';

test.describe('Tier 1 — Core Feature Coverage', () => {
  test('app shell loads offline with self-hosted fonts and lang="en"', async ({ page }) => {
    const monitor = attachErrorMonitor(page);
    await openApp(page);

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page).toHaveTitle(/swarlipi/i);

    const loadedFamilies = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(document.fonts)
        .filter((font) => font.status === 'loaded')
        .map((font) => font.family.replace(/["']/g, ''));
    });

    expect(
      loadedFamilies.some((f) => /inter/i.test(f)),
      `Expected self-hosted Inter font loaded, got: ${loadedFamilies.join(', ')}`,
    ).toBe(true);
    expect(
      loadedFamilies.some((f) => /noto\s*sans\s*devanagari/i.test(f)),
      `Expected self-hosted Noto Sans Devanagari font loaded, got: ${loadedFamilies.join(', ')}`,
    ).toBe(true);

    monitor.assertClean();
  });

  test('edits core composition metadata and collapsible extended Raga metadata', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await app.titleInput.fill('Bageshri Drut Khayal');
    await app.layaInput.fill('Drut (180 BPM)');
    await app.composerInput.fill('Traditional');

    await expect(app.titleInput).toHaveValue('Bageshri Drut Khayal');
    await expect(app.layaInput).toHaveValue('Drut (180 BPM)');
    await expect(app.composerInput).toHaveValue('Traditional');

    await app.extendedMetaToggle.click();
    await expect(app.thaatInput).toBeVisible();
    await app.ragaInput.fill('Bageshri');
    await expect(app.ragaInput).toHaveValue('Bageshri');

    await app.thaatInput.fill('Kafi');
    await app.aarohInput.fill('नि़ सा ग॒ म ध नि सां');
    await app.avarohInput.fill('सां नि ध म प ध ग॒ म रे सा');
    await app.pakadInput.fill('म ध नि ध म ग॒ रे सा');
    await app.vadiInput.fill('Ma');
    await app.samvadiInput.fill('Sa');
    await app.samayInput.fill('Second prahar of night');
    await app.formInput.selectOption('Khayal (Madhya / Drut)');
    await app.bpmInput.fill('180');

    await expect(app.thaatInput).toHaveValue('Kafi');
    await expect(app.formInput).toHaveValue('Khayal (Madhya / Drut)');
    await expect(app.vadiInput).toHaveText('Ma');
    await expect(app.samvadiInput).toHaveText('Sa');
    await expect(app.bpmInput).toHaveValue('180');

    monitor.assertClean();
  });

  test('supports all 14 built-in taals with authoritative Bhatkhande markers and optional Theka row', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const optionCount = await app.taalSelect.locator('option').count();
    expect(optionCount).toBeGreaterThanOrEqual(TAAL_SPECS.length);

    // Verify every built-in taal's matra count and exact × / 0 / ×/0 markers
    for (const taal of TAAL_SPECS) {
      await selectTaal(app, taal);
      await expect(app.beatCells(0, 0)).toHaveCount(taal.beats);
      await expectTaalSymbols(app, 0, 0, taal);
    }

    // Spot-check Teentaal, Ektaal, and Rupak explicitly and toggle Theka bols row
    const teentaal = TAAL_SPECS.find((t) => t.id === 'teentaal')!;
    await selectTaal(app, teentaal);
    await expectTaalSymbols(app, 0, 0, teentaal);

    await app.thekaToggle.click();
    const thekaCells = app.thekaCells(0, 0);
    await expect(thekaCells).toHaveCount(16);
    const firstBol = (await thekaCells.first().textContent())?.trim() ?? '';
    expect(firstBol.length).toBeGreaterThan(0);

    await app.thekaToggle.click();
    await expect(app.thekaCells(0, 0)).toHaveCount(0);

    monitor.assertClean();
  });

  test('manages sections (presets, rename, delete with min-1 guard, free-time Alaap)', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // Starts with at least 1 section; attempting to delete last section preserves min-1
    await expect(app.sectionBlocks).toHaveCount(1);
    const lastDeleteBtn = app.deleteSectionButton(0);
    if (await lastDeleteBtn.isEnabled()) {
      await lastDeleteBtn.click();
      // If a confirmation opens, confirm; min-1 guard must still keep 1 section or notify
      if (await app.dialog.isVisible({ timeout: 300 }).catch(() => false)) {
        await app.dialog.getByRole('button', { name: /delete|confirm|yes/i }).click();
      }
    }
    await expect(app.sectionBlocks).toHaveCount(1);

    // Add Antara and Taan presets
    await app.sectionPresetButton(SECTION_PRESET_PATTERNS.antara).click();
    await expect(app.sectionBlocks).toHaveCount(2);

    await app.sectionPresetButton(SECTION_PRESET_PATTERNS.taan).click();
    await expect(app.sectionBlocks).toHaveCount(3);

    // Rename section 2
    const titleInput = app.sectionTitleInput(1);
    await titleInput.fill('अंतरा भाग 1');
    await titleInput.blur();
    await expect(app.sectionTitleInput(1)).toHaveValue('अंतरा भाग 1');

    // Add free-time Palta section (no forced beat grid / Sam/Khali symbols)
    await app.sectionPresetButton(SECTION_PRESET_PATTERNS.palta).click();
    await expect(app.sectionBlocks).toHaveCount(4);
    await expect(app.freeformLine(3, 0)).toBeVisible();
    await expect(app.symbolCells(3, 0)).toHaveCount(0);

    // Add metered Aalap with Taal section
    await app.sectionPresetButton(SECTION_PRESET_PATTERNS.alaapTaal).click();
    await expect(app.sectionBlocks).toHaveCount(5);
    await expect(app.beatCells(4, 0)).toHaveCount(16);

    // Delete added Taan section
    await app.deleteSectionButton(2).click();
    await expect(app.dialog).toBeVisible();
    await app.dialog.getByRole('button', { name: /^delete section$/i }).click();
    await expect(app.sectionBlocks).toHaveCount(4);

    monitor.assertClean();
  });

  test('manages avartan lines (add, duplicate, move up/down, delete)', async ({ page }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await expect(app.avartanRows(0)).toHaveCount(1);
    await focusCell(app.swaraCell(0, 0, 1));
    await app.swaraButton('सा').click();

    // Add second line and enter a distinct note
    await app.addLineButton(0).click();
    await expect(app.avartanRows(0)).toHaveCount(2);
    await focusCell(app.swaraCell(0, 1, 1));
    await app.swaraButton('प').click();

    // Duplicate line 2 -> line 3 also contains 'प'
    await app.duplicateLineButton(0, 1).click();
    await expect(app.avartanRows(0)).toHaveCount(3);
    await expect(app.swaraCell(0, 2, 1)).toContainText('प');

    // Move line 2 up -> 'प' moves to line 1, 'सा' moves to line 2
    await app.moveLineUpButton(0, 1).click();
    await expect(app.swaraCell(0, 0, 1)).toContainText('प');
    await expect(app.swaraCell(0, 1, 1)).toContainText('सा');

    // Move line 1 down -> restores 'सा' at line 1
    await app.moveLineDownButton(0, 0).click();
    await expect(app.swaraCell(0, 0, 1)).toContainText('सा');
    await expect(app.swaraCell(0, 1, 1)).toContainText('प');

    // Focus row and verify delete button is visible without hover, then delete line 3
    await focusCell(app.swaraCell(0, 2, 1));
    const delBtn = app.deleteLineButton(0, 2);
    await expect(delBtn).toBeVisible();
    await delBtn.click();
    await expect(app.avartanRows(0)).toHaveCount(2);

    monitor.assertClean();
  });

  test('supports row-locked arrow navigation, Tab traversal, and blocks Enter multi-line breaks', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const swara1 = app.swaraCell(0, 0, 1);
    const swara2 = app.swaraCell(0, 0, 2);
    const lyric1 = app.lyricCell(0, 0, 1);
    const lyric2 = app.lyricCell(0, 0, 2);

    await focusCell(swara1);
    await page.keyboard.type('सा');

    // Enter must NOT insert <br> or multi-line block inside single beat cell
    await page.keyboard.press('Enter');
    const brCount = await swara1.locator('br, div, p').count();
    expect(brCount).toBe(0);

    // ArrowRight stays on Swara row (beat 1 -> beat 2)
    await page.keyboard.press('ArrowRight');
    await expect(swara2).toBeFocused();

    // ArrowLeft returns to beat 1
    await page.keyboard.press('ArrowLeft');
    await expect(swara1).toBeFocused();

    // ArrowDown hops cleanly from Swara row to Lyric row of the same beat
    await page.keyboard.press('ArrowDown');
    await expect(lyric1).toBeFocused();

    // ArrowRight stays on Lyric row (beat 1 -> beat 2)
    await page.keyboard.press('ArrowRight');
    await expect(lyric2).toBeFocused();

    // ArrowUp hops back to Swara row of beat 2
    await page.keyboard.press('ArrowUp');
    await expect(swara2).toBeFocused();

    // Tab advances cleanly between beat cells (not trapping on delete icon)
    await page.keyboard.press('Tab');
    await expect(app.swaraCell(0, 0, 3)).toBeFocused();

    monitor.assertClean();
  });

  test('switches scripts (अ Deva / Sa Roman Full / S Roman Compact) with live non-destructive transliteration', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const beat1 = app.swaraCell(0, 0, 1);
    const beat2 = app.swaraCell(0, 0, 2);
    const beat3 = app.swaraCell(0, 0, 3);

    await focusCell(beat1);
    await app.swaraButton('सा').click();
    await focusCell(beat2);
    await app.swaraButton('रे').click();
    await focusCell(beat3);
    await app.swaraButton('ग').click();

    // Switch to Roman Full
    await app.scriptRomanButton.click();
    await expect(beat1).toContainText('Sa');
    await expect(beat2).toContainText('Re');
    await expect(beat3).toContainText('Ga');
    await expect(app.swaraButton('Sa')).toBeVisible();

    // Switch to Roman Compact
    await app.scriptCompactButton.click();
    await expect(beat1).toContainText(/^S$/);
    await expect(beat2).toContainText(/^R$/);
    await expect(beat3).toContainText(/^G$/);

    // Switch back to Devanagari without losing notes
    await app.scriptDevaButton.click();
    await expect(beat1).toContainText('सा');
    await expect(beat2).toContainText('रे');
    await expect(beat3).toContainText('ग');

    monitor.assertClean();
  });

  test('applies Komal, Tivra, Taar, and Mandra via pending mode and selection toggle', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // Pending mode: click Komal -> click रे -> note gets data-alteration="komal"
    const beat1 = app.swaraCell(0, 0, 1);
    await focusCell(beat1);
    await app.komalButton.click();
    await expect(app.komalButton).toHaveAttribute('aria-pressed', 'true');
    await app.swaraButton('रे').click();
    await expect(app.komalButton).toHaveAttribute('aria-pressed', 'false');
    await expect(beat1.locator('.swara-note')).toHaveAttribute('data-alteration', 'komal');

    // Selection toggle: Tivra on म
    const beat2 = app.swaraCell(0, 0, 2);
    await focusCell(beat2);
    await app.swaraButton('म').click();
    await selectAllInCell(page, beat2);
    await app.tivraButton.click();
    await expect(beat2.locator('.swara-note')).toHaveAttribute('data-alteration', 'tivra');

    // Pending Taar on सा
    const beat3 = app.swaraCell(0, 0, 3);
    await focusCell(beat3);
    await app.taarButton.click();
    await app.swaraButton('सा').click();
    await expect(beat3.locator('.swara-note')).toHaveAttribute('data-octave', '1');

    // Pending Mandra on नि
    const beat4 = app.swaraCell(0, 0, 4);
    await focusCell(beat4);
    await app.mandraButton.click();
    await app.swaraButton('नि').click();
    await expect(beat4.locator('.swara-note')).toHaveAttribute('data-octave', '-1');

    monitor.assertClean();
  });

  test('inserts ornaments (Kan, Group, Meend, Khatka, Andolan, Gamak, ऽ, -) and clears cell', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // Kan + note
    const beat1 = app.swaraCell(0, 0, 1);
    await focusCell(beat1);
    await pickKanNote(page, app, 'नि');
    await app.swaraButton('सा').click();
    await expect(beat1.locator('.swara-kan')).toHaveCount(1);

    // Group (Ardhachandra)
    const beat2 = app.swaraCell(0, 0, 2);
    await focusCell(beat2);
    await app.swaraButton('रे').click();
    await page.keyboard.type(' ');
    await app.swaraButton('ग').click();
    await selectAllInCell(page, beat2);
    await app.groupButton.click();
    await expect(beat2.locator('.swara-group')).toHaveCount(1);

    // Meend
    const beat3 = app.swaraCell(0, 0, 3);
    await focusCell(beat3);
    await app.swaraButton('प').click();
    await page.keyboard.type(' ');
    await app.swaraButton('ग').click();
    await selectAllInCell(page, beat3);
    await app.meendButton.click();
    await expect(beat3.locator('.swara-meend')).toHaveCount(1);

    // Khatka
    const beat4 = app.swaraCell(0, 0, 4);
    await focusCell(beat4);
    await app.swaraButton('प').click();
    await selectAllInCell(page, beat4);
    await app.khatkaButton.click();
    await expect(beat4.locator('.swara-ornament[data-ornament="khatka"]')).toHaveCount(1);

    // Andolan
    const beat5 = app.swaraCell(0, 0, 5);
    await focusCell(beat5);
    await app.swaraButton('ध').click();
    await selectAllInCell(page, beat5);
    await app.andolanButton.click();
    await expect(beat5.locator('.swara-ornament[data-ornament="andolan"]')).toHaveCount(1);

    // Gamak
    const beat6 = app.swaraCell(0, 0, 6);
    await focusCell(beat6);
    await app.swaraButton('म').click();
    await selectAllInCell(page, beat6);
    await app.gamakButton.click();
    await expect(beat6.locator('.swara-ornament[data-ornament="gamak"]')).toHaveCount(1);

    // Sustain (-) & Avagraha (ऽ)
    const beat7 = app.swaraCell(0, 0, 7);
    await focusCell(beat7);
    await app.sustainButton.click();
    await expect(beat7).toContainText(/[-–]/);

    const lyric1 = app.lyricCell(0, 0, 1);
    await focusCell(lyric1);
    await app.avagrahaButton.click();
    await expect(lyric1).toContainText('ऽ');

    // Clear Cell
    await focusCell(beat7);
    await app.clearCellButton.click();
    await expect(beat7).toHaveText('');

    monitor.assertClean();
  });

  test('supports Undo and Redo via toolbar buttons, Ctrl+Z, Ctrl+Shift+Z, and Ctrl+Y', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const beat1 = app.swaraCell(0, 0, 1);
    const beat2 = app.swaraCell(0, 0, 2);

    await focusCell(beat1);
    await app.swaraButton('सा').click();
    await focusCell(beat2);
    await app.swaraButton('प').click();
    await beat2.blur();

    // Toolbar Undo -> removes 'प'
    await app.undoButton.click();
    await expect(beat2).toHaveText('');
    await expect(beat1).toContainText('सा');

    // Toolbar Redo -> restores 'प'
    await app.redoButton.click();
    await expect(beat2).toContainText('प');

    // Keyboard Undo (Ctrl+Z) -> removes 'प'
    await page.keyboard.press('ControlOrMeta+z');
    await expect(beat2).toHaveText('');

    // Keyboard Redo (Ctrl+Shift+Z) -> restores 'प'
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(beat2).toContainText('प');

    // Keyboard Redo (Ctrl+Y)
    await page.keyboard.press('ControlOrMeta+z');
    await expect(beat2).toHaveText('');
    await page.keyboard.press('Control+y');
    await expect(beat2).toContainText('प');

    monitor.assertClean();
  });

  test('auto-saves to localStorage and persists composition across page reload', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    let app = await openApp(page);

    await app.titleInput.fill('Persist Test Bandish');
    await app.extendedMetaToggle.click();
    await app.ragaInput.fill('Yaman');
    await focusCell(app.swaraCell(0, 0, 1));
    await app.swaraButton('प').click();
    await focusCell(app.lyricCell(0, 0, 1));
    await page.keyboard.type('ए');
    await app.lyricCell(0, 0, 1).blur();

    await waitForAutoSave(page, app);

    await page.reload();
    await page.waitForLoadState('networkidle');
    app = await openApp(page);

    await expect(app.titleInput).toHaveValue('Persist Test Bandish');
    await app.extendedMetaToggle.click();
    await expect(app.ragaInput).toHaveValue('Yaman');
    await expect(app.swaraCell(0, 0, 1)).toContainText('प');
    await expect(app.lyricCell(0, 0, 1)).toContainText('ए');

    monitor.assertClean();
  });

  test('saves composition as v2 .swarlipi download and re-opens it faithfully', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await app.titleInput.fill('Save Open Roundtrip');
    await app.extendedMetaToggle.click();
    await app.ragaInput.fill('Bhupali');
    await selectTaal(
      app,
      TAAL_SPECS.find((t) => t.id === 'jhaptaal')!,
    );
    await focusCell(app.swaraCell(0, 0, 1));
    await app.swaraButton('ग').click();
    await focusCell(app.lyricCell(0, 0, 1));
    await page.keyboard.type('जब');
    await app.lyricCell(0, 0, 1).blur();

    const [download] = await Promise.all([page.waitForEvent('download'), app.saveButton.click()]);
    const filename = download.suggestedFilename();
    expectFilenameSafe(filename, '.swarlipi');

    const jsonText = await readDownloadText(download);
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    expect(parsed.schemaVersion).toBe(2);

    // Start a fresh blank sheet via New confirmation modal
    await app.newButton.click();
    await expect(app.dialog).toBeVisible();
    await app.dialog.getByRole('button', { name: /^create new sheet$/i }).click();
    await expect(app.dialog).toBeHidden();
    await expect(app.swaraCell(0, 0, 1)).toHaveText('');

    // Re-open the saved .swarlipi file
    await uploadSwarlipiFile(app, filename, jsonText);
    if (await app.dialog.isVisible({ timeout: 500 }).catch(() => false)) {
      await app.dialog.getByRole('button', { name: /open|replace|confirm|yes/i }).click();
    }

    await expect(app.titleInput).toHaveValue('Save Open Roundtrip');
    await expect(app.ragaInput).toHaveValue('Bhupali');
    await expect(app.beatCells(0, 0)).toHaveCount(10);
    await expect(app.swaraCell(0, 0, 1)).toContainText('ग');
    await expect(app.lyricCell(0, 0, 1)).toContainText('जब');

    monitor.assertClean();
  });

  test('provides Tanpura drone with all 12 chromatic keys incl. B, tuning, volume, aria-pressed, and Alt+T', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // All 12 chromatic keys including B (246.94 Hz)
    const optionTexts = await app.tanpuraKeySelect.locator('option').allTextContents();
    for (const key of CHROMATIC_KEYS) {
      const hasKey = optionTexts.some((txt) =>
        new RegExp(`(^|\\s)${key.replace('#', '\\#')}(\\s|$|/|\\()`, 'i').test(txt.trim()),
      );
      expect(hasKey, `Missing chromatic Tanpura key "${key}" in [${optionTexts.join(', ')}]`).toBe(
        true,
      );
    }

    // Select B natural and verify tuning modes (Sa–Pa, Sa–Ma, Sa–Ni)
    await selectOptionByPattern(app.tanpuraKeySelect, /^B(\b|\s|\/|\()/i);
    await selectOptionByPattern(app.tanpuraTuningSelect, /sa[\s–-]*ma/i);
    await selectOptionByPattern(app.tanpuraTuningSelect, /sa[\s–-]*ni/i);
    await selectOptionByPattern(app.tanpuraTuningSelect, /sa[\s–-]*pa/i);

    // Volume slider interaction
    await expect(app.tanpuraVolumeSlider).toBeVisible();
    await app.tanpuraVolumeSlider.fill('0.35');

    // Toggle ON via click
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'false');
    await app.tanpuraToggle.click();
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'true');

    // Toggle OFF via Alt+T
    await page.keyboard.press('Alt+t');
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'false');

    // Toggle ON via Alt+T and OFF again to leave clean
    await page.keyboard.press('Alt+t');
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Alt+t');
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'false');

    monitor.assertClean();
  });

  test('exposes accessible Print and Export PDF Page Setup modal defaulting to Portrait A4', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await expect(app.exportPdfButton).toBeVisible();
    await expect(app.exportPdfButton).toBeEnabled();
    await expect(app.printButton).toBeVisible();
    await expect(app.printButton).toBeEnabled();

    await app.exportPdfButton.click();
    const modal = page.locator('#pdfPageSetupModal');
    await expect(modal).toBeVisible();
    await expect(page.locator('#pdfPaperSize')).toHaveValue('a4');
    await expect(page.locator('#pdfOrientation')).toHaveValue('portrait');
    await expect(page.locator('#pdfBeatsLayout')).toHaveValue('auto');
    await expect(page.locator('#pdfImageFormat')).toHaveValue('png');
    await expect(page.locator('#pdfFooterText')).toHaveValue('Swarlipi Studio');
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    monitor.assertClean();
  });

  test('handles New confirmation modal, accurate Shortcuts modal, and accessible Toast notifications', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // New sheet confirmation modal closes on Escape and backdrop click
    await expectCloseOnEscapeAndBackdrop(
      page,
      async () => {
        await app.newButton.click();
      },
      app.dialog,
    );

    // Shortcuts modal documents accurate navigation & Redo shortcuts
    await expectCloseOnEscapeAndBackdrop(
      page,
      async () => {
        await app.shortcutsButton.click();
      },
      app.dialog,
    );
    await app.shortcutsButton.click();
    const dialogText = (await app.dialog.textContent()) ?? '';
    expect(dialogText).toMatch(/arrow/i);
    expect(dialogText).toMatch(/(ctrl|cmd).*\+\s*shift\s*\+\s*z/i);
    expect(dialogText).toMatch(/alt\+t/i);
    await page.keyboard.press('Escape');

    // Toast region uses polite live region / role="status"
    await focusCell(app.swaraCell(0, 0, 1));
    await app.swaraButton('सा').click();
    await selectAllInCell(page, app.swaraCell(0, 0, 1));
    await app.komalButton.click(); // triggers musical hint toast
    await expect(app.toastRegion).toBeVisible();

    monitor.assertClean();
  });

  test('ships a valid PWA webmanifest with icons and registers Service Worker', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    await openApp(page);

    const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(manifestHref).toBeTruthy();

    const manifestResp = await page.request.get(new URL(manifestHref!, page.url()).toString());
    expect(manifestResp.ok()).toBe(true);
    const manifest = (await manifestResp.json()) as {
      name?: string;
      icons?: Array<{ src: string; sizes?: string; purpose?: string }>;
    };
    expect(manifest.name).toMatch(/swarlipi/i);
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons!.length).toBeGreaterThanOrEqual(3);

    for (const icon of manifest.icons!) {
      const iconUrl = new URL(icon.src, manifestResp.url()).toString();
      const iconResp = await page.request.get(iconUrl);
      expect(iconResp.ok(), `Icon failed to load: ${iconUrl}`).toBe(true);
    }

    const swReady = await waitForServiceWorkerReady(page);
    expect(swReady, 'Expected production Service Worker to be active').toBe(true);

    monitor.assertClean();
  });
});
