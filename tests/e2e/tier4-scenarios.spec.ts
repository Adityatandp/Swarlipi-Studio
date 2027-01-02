import { expect, test } from '@playwright/test';
import {
  SECTION_PRESET_PATTERNS,
  TAAL_SPECS,
  attachErrorMonitor,
  buildLegacyV1HtmlDoc,
  buildMalformedOrXssDoc,
  expectFilenameSafe,
  expectTaalSymbols,
  focusCell,
  getModifierStyleSignature,
  installAudioProbe,
  openApp,
  pickKanNote,
  readAudioProbe,
  readDownloadBuffer,
  readDownloadText,
  selectAllInCell,
  selectOptionByPattern,
  selectTaal,
  uploadSwarlipiFile,
} from './helpers.ts';

test.describe('Tier 4 — Real-World Musician Acceptance Scenarios', () => {
  test('Scenario 1: Raga Yaman (Teentaal 16, × 2 0 3, Tivra, Mandra, Taar, stacked म॑ं, Kan, Meend, Chaugun, Tanpura C#, PDF)', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // Metadata
    await app.titleInput.fill('राग यमन — छोटा ख्याल (सैंपल)');
    await app.layaInput.fill('मध्य लय (Madhya, 120 BPM)');

    const teentaal = TAAL_SPECS.find((t) => t.id === 'teentaal')!;
    await selectTaal(app, teentaal);
    await expectTaalSymbols(app, 0, 0, teentaal);

    await app.extendedMetaToggle.click();
    await app.ragaInput.fill('Yaman (कल्याण थाट)');
    await app.aarohInput.fill('नि़ रे ग म॑ ध नि सां');
    await app.avarohInput.fill('सां नि ध प म॑ ग रे सा');

    // Tanpura: C# with Sa–Pa
    await selectOptionByPattern(app.tanpuraKeySelect, /^C#(\b|\s|\/|\()/i);
    await selectOptionByPattern(app.tanpuraTuningSelect, /sa[\s–-]*pa/i);
    await app.tanpuraToggle.click();
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'true');

    // Sthayi Line 1 (sample authentic Yaman phrase)
    await focusCell(app.swaraCell(0, 0, 1));
    await app.swaraButton('प').click();
    await focusCell(app.swaraCell(0, 0, 2));
    await app.sustainButton.click();
    await focusCell(app.swaraCell(0, 0, 3));
    await app.tivraButton.click();
    await app.swaraButton('म').click();
    await focusCell(app.swaraCell(0, 0, 9));
    await app.mandraButton.click();
    await app.swaraButton('नि').click();

    await focusCell(app.lyricCell(0, 0, 1));
    await page.keyboard.type('सा');
    await focusCell(app.lyricCell(0, 0, 2));
    await app.avagrahaButton.click();
    await focusCell(app.lyricCell(0, 0, 9));
    await page.keyboard.type('ए');

    // Sthayi Line 2: Kan, Dugun Group, Meend, Mandra, Chaugun Group
    await app.addLineButton(0).click();
    await focusCell(app.swaraCell(0, 1, 1));
    await app.mandraButton.click();
    await pickKanNote(page, app, 'नि');
    await app.swaraButton('सा').click();

    await focusCell(app.swaraCell(0, 1, 2));
    await app.mandraButton.click();
    await app.swaraButton('नि').click();
    await page.keyboard.type(' ');
    await app.swaraButton('रे').click();
    await selectAllInCell(page, app.swaraCell(0, 1, 2));
    await app.groupButton.click();

    await focusCell(app.swaraCell(0, 1, 3));
    await app.swaraButton('ग').click();
    await page.keyboard.type(' ');
    await app.tivraButton.click();
    await app.swaraButton('म').click();
    await selectAllInCell(page, app.swaraCell(0, 1, 3));
    await app.meendButton.click();

    await focusCell(app.swaraCell(0, 1, 8));
    await app.mandraButton.click();
    await app.swaraButton('ध').click();

    const chaugun = app.swaraCell(0, 1, 9);
    await focusCell(chaugun);
    await app.mandraButton.click();
    await app.swaraButton('नि').click();
    await page.keyboard.type(' ');
    await app.swaraButton('रे').click();
    await page.keyboard.type(' ');
    await app.swaraButton('ग').click();
    await page.keyboard.type(' ');
    await app.tivraButton.click();
    await app.swaraButton('म').click();
    await selectAllInCell(page, chaugun);
    await app.groupButton.click();

    // Antara section with Taar and click-order-invariant stacked Tivra+Taar (म॑ं)
    await app.sectionPresetButton(SECTION_PRESET_PATTERNS.antara).click();
    await focusCell(app.swaraCell(1, 0, 3));
    await app.taarButton.click();
    await app.swaraButton('सा').click();

    // Beat 13: Taar then Tivra
    const stacked1 = app.swaraCell(1, 0, 13);
    await focusCell(stacked1);
    await app.taarButton.click();
    await app.tivraButton.click();
    await app.swaraButton('म').click();

    // Beat 14: Tivra then Taar
    const stacked2 = app.swaraCell(1, 0, 14);
    await focusCell(stacked2);
    await app.tivraButton.click();
    await app.taarButton.click();
    await app.swaraButton('म').click();

    const sig1 = await getModifierStyleSignature(stacked1.locator('.swara-note').first());
    const sig2 = await getModifierStyleSignature(stacked2.locator('.swara-note').first());
    expect(sig1).toEqual(sig2);

    // Beat 15: Taar ग, Beat 16: Taar रे
    await focusCell(app.swaraCell(1, 0, 15));
    await app.taarButton.click();
    await app.swaraButton('ग').click();
    await focusCell(app.swaraCell(1, 0, 16));
    await app.taarButton.click();
    await app.swaraButton('रे').click();

    // Verify no clipping on Chaugun or stacked Tivra+Taar beats
    for (const cell of [chaugun, stacked1, stacked2]) {
      const dims = await cell.evaluate((el) => ({
        scrollH: el.scrollHeight,
        clientH: el.clientHeight,
      }));
      expect(dims.scrollH).toBeLessThanOrEqual(dims.clientH + 4);
    }

    // Export PDF opens Page Setup modal (default Portrait A4) and Download PDF produces valid PDF bytes
    await app.exportPdfButton.click();
    const pdfModal = page.locator('#pdfPageSetupModal');
    await expect(pdfModal).toBeVisible();
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 20_000 }),
      pdfModal.getByRole('button', { name: 'Download PDF' }).click(),
    ]);
    expectFilenameSafe(pdfDownload.suggestedFilename(), '.pdf');
    const pdfBuf = await readDownloadBuffer(pdfDownload);
    expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    await app.tanpuraToggle.click();
    monitor.assertClean();
  });

  test('Scenario 2: Raga Bhairavi (Rupak 7, ×/0 2 3, Komal + Mandra, Tanpura B 246.94 Hz + rapid toggle, validity hint)', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    await installAudioProbe(page);
    const app = await openApp(page);

    await app.titleInput.fill('राग भैरवी — रूपक बंदिश');
    await app.extendedMetaToggle.click();
    await app.ragaInput.fill('Bhairavi (भैरवी थाट)');
    await app.layaInput.fill('विलंबित-मध्य (84 BPM)');

    const rupak = TAAL_SPECS.find((t) => t.id === 'rupak')!;
    await selectTaal(app, rupak);
    await expectTaalSymbols(app, 0, 0, rupak);

    // Tanpura scale B (246.94 Hz) + rapid OFF/ON toggle within 100ms
    await selectOptionByPattern(app.tanpuraKeySelect, /^B(\b|\s|\/|\()/i);
    await app.tanpuraToggle.click();
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(60);
    await app.tanpuraToggle.click();
    await page.waitForTimeout(40);
    await app.tanpuraToggle.click();
    await page.waitForTimeout(450);
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'true');
    const probe = await readAudioProbe(page);
    expect(probe.oscStarted).toBeGreaterThan(0);

    // Line 1: ग॒ म ध॒ प म ग॒ रे॒
    const b1 = app.swaraCell(0, 0, 1);
    await focusCell(b1);
    await app.komalButton.click();
    await app.swaraButton('ग').click();

    await focusCell(app.swaraCell(0, 0, 2));
    await app.swaraButton('म').click();

    await focusCell(app.swaraCell(0, 0, 3));
    await app.komalButton.click();
    await app.swaraButton('ध').click();

    await focusCell(app.swaraCell(0, 0, 7));
    await app.komalButton.click();
    await app.swaraButton('रे').click();

    // Line 2: Komal+Mandra click-order invariance on नि़॒ and ध़॒
    await app.addLineButton(0).click();
    const niMandra = app.swaraCell(0, 1, 2);
    await focusCell(niMandra);
    await app.mandraButton.click();
    await app.komalButton.click();
    await app.swaraButton('नि').click();

    const dhaMandra = app.swaraCell(0, 1, 3);
    await focusCell(dhaMandra);
    await app.komalButton.click();
    await app.mandraButton.click();
    await app.swaraButton('ध').click();

    const sigNi = await getModifierStyleSignature(niMandra.locator('.swara-note').first());
    const sigDha = await getModifierStyleSignature(dhaMandra.locator('.swara-note').first());
    expect(sigNi.alteration).toBe('komal');
    expect(sigNi.octave).toBe('-1');
    expect(sigDha.alteration).toBe('komal');
    expect(sigDha.octave).toBe('-1');
    expect(sigNi.after.content).toBe(sigDha.after.content);
    expect(sigNi.after.backgroundSize).toBe(sigDha.after.backgroundSize);
    expect(sigNi.after.top).toBe(sigDha.after.top);
    expect(sigNi.after.bottom).toBe(sigDha.after.bottom);

    // Re-clicking Komal on selected ग॒ toggles it off (no duplicate span)
    await selectAllInCell(page, b1);
    await app.komalButton.click();
    const toggledNote = b1.locator('.swara-note');
    if ((await toggledNote.count()) > 0) {
      const toggledAlt = await toggledNote.first().getAttribute('data-alteration');
      expect(toggledAlt === null || toggledAlt === 'shuddha').toBe(true);
    } else {
      await expect(b1).toContainText('ग');
    }
    await expect(b1.locator('.swara-note .swara-note')).toHaveCount(0);

    // Applying Komal to सा emits non-blocking musical validity warning
    const saCell = app.swaraCell(0, 1, 1);
    await focusCell(saCell);
    await app.swaraButton('सा').click();
    await selectAllInCell(page, saCell);
    await app.komalButton.click();
    await expect(app.toastItems.first()).toBeVisible();

    await app.tanpuraToggle.click();
    monitor.assertClean();
  });

  test('Scenario 3: Raga Bhairav (Ektaal 12) + Puriya Dhanashri line + Roman typing + Undo/Redo + Taal Cancel + Save/Open + malformed reject', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await app.titleInput.fill('Raga Bhairav — Ektaal Bandish: Morning/1');
    await app.extendedMetaToggle.click();
    await app.ragaInput.fill('Bhairav (भैरव थाट)');

    const ektaal = TAAL_SPECS.find((t) => t.id === 'ektaal')!;
    await selectTaal(app, ektaal);
    await expectTaalSymbols(app, 0, 0, ektaal);

    // Switch to Roman mode and type multi-char 'Re' with Komal + Mandra
    await app.scriptRomanButton.click();
    const beat2 = app.swaraCell(0, 0, 2);
    await focusCell(beat2);
    await app.komalButton.click();
    await app.mandraButton.click();
    for (const ch of 'Re Ga') {
      await page.keyboard.type(ch);
    }
    const reNote = beat2.locator('.swara-note[data-alteration="komal"][data-octave="-1"]');
    await expect(reNote).toHaveCount(1);
    await expect(reNote).toHaveText('Re');

    // Fill beat 10 with Komal + Andolan, beat 12 with sustain
    await focusCell(app.swaraCell(0, 0, 1));
    await app.swaraButton('Sa').click();
    await focusCell(app.swaraCell(0, 0, 10));
    await app.komalButton.click();
    await app.swaraButton('Re').click();
    await selectAllInCell(page, app.swaraCell(0, 0, 10));
    await app.andolanButton.click();
    await focusCell(app.swaraCell(0, 0, 12));
    await app.sustainButton.click();

    // Stress Line 2: Raga Puriya Dhanashri (Komal + Tivra + Tivra-Taar in one genuine raga)
    await app.addLineButton(0).click();
    await focusCell(app.swaraCell(0, 1, 2));
    await app.komalButton.click();
    await app.swaraButton('Re').click();
    await focusCell(app.swaraCell(0, 1, 4));
    await app.tivraButton.click();
    await app.swaraButton('Ma').click();
    await focusCell(app.swaraCell(0, 1, 6));
    await app.komalButton.click();
    await app.swaraButton('Dha').click();
    await focusCell(app.swaraCell(0, 1, 11));
    await app.tivraButton.click();
    await app.taarButton.click();
    await app.swaraButton('Ma').click();

    // Live Roman -> Devanagari transliteration preserves all marks
    await app.scriptDevaButton.click();
    await expect(app.swaraCell(0, 0, 1)).toContainText('सा');
    await expect(
      app.swaraCell(0, 0, 2).locator('.swara-note[data-alteration="komal"][data-octave="-1"]'),
    ).toHaveText('रे');
    await expect(
      app.swaraCell(0, 0, 10).locator('.swara-ornament[data-ornament="andolan"]'),
    ).toHaveCount(1);
    await expect(
      app.swaraCell(0, 1, 11).locator('.swara-note[data-alteration="tivra"][data-octave="1"]'),
    ).toHaveText('म');

    // Add Taan section & exercise Undo/Redo
    await app.sectionPresetButton(SECTION_PRESET_PATTERNS.taan).click();
    await expect(app.sectionBlocks).toHaveCount(2);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(app.sectionBlocks).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(app.sectionBlocks).toHaveCount(2);

    // Taal switch Ektaal (12) -> Rupak (7) -> Cancel keeps all 12 beats
    const rupak = TAAL_SPECS.find((t) => t.id === 'rupak')!;
    await selectTaal(app, rupak);
    await expect(app.dialog).toBeVisible();
    await expect(app.dialog).toContainText(/8|12|beat|matra/i);
    await app.dialog.getByRole('button', { name: /^cancel$/i }).click();
    await expect(app.beatCells(0, 0)).toHaveCount(12);

    // Save .swarlipi -> filename sanitizes ':' and '/'
    const [download] = await Promise.all([page.waitForEvent('download'), app.saveButton.click()]);
    const filename = download.suggestedFilename();
    expectFilenameSafe(filename, '.swarlipi');
    expect(filename).not.toMatch(/[:/]/);
    const savedJson = await readDownloadText(download);

    // Reject malformed upload without disturbing composition
    await uploadSwarlipiFile(app, 'broken.swarlipi', buildMalformedOrXssDoc('invalid-json'));
    await expect(app.toastRegion).toBeVisible();
    await expect(app.titleInput).toHaveValue('Raga Bhairav — Ektaal Bandish: Morning/1');

    // Re-open saved file cleanly after reset
    await app.newButton.click();
    await app.dialog.getByRole('button', { name: /new|confirm|clear|reset|yes/i }).click();
    await uploadSwarlipiFile(app, filename, savedJson);
    if (await app.dialog.isVisible({ timeout: 500 }).catch(() => false)) {
      await app.dialog.getByRole('button', { name: /open|replace|confirm|yes/i }).click();
    }
    await expect(app.titleInput).toHaveValue('Raga Bhairav — Ektaal Bandish: Morning/1');
    await expect(app.sectionBlocks).toHaveCount(2);
    await expect(app.beatCells(0, 0)).toHaveCount(12);

    monitor.assertClean();
  });

  test('Scenario 4: Unmetered Free-Time Alaap + Theka reference row + Mobile (390×844) responsive workflow', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const app = await openApp(page);

    // Enable Theka reference row on metered Sthayi
    await selectTaal(
      app,
      TAAL_SPECS.find((t) => t.id === 'keherwa')!,
    );
    await app.thekaToggle.click();
    await expect(app.thekaCells(0, 0)).toHaveCount(8);

    // Enter note & verify delete button reachable on mobile without hover
    await focusCell(app.swaraCell(0, 0, 1));
    await app.swaraButton('सा').click();
    await expect(app.deleteLineButton(0, 0)).toBeVisible();

    // Add unmetered free-time Palta section
    await app.sectionPresetButton(SECTION_PRESET_PATTERNS.palta).click();
    const alaap = app.freeformLine(1, 0);
    await expect(alaap).toBeVisible();
    await focusCell(alaap);
    await app.mandraButton.click();
    await app.swaraButton('नि').click();
    await page.keyboard.type(' ');
    await app.swaraButton('रे').click();
    await page.keyboard.type(' ');
    await app.swaraButton('ग').click();

    await expect(alaap.locator('.swara-note[data-octave="-1"]')).toHaveCount(1);
    await expect(app.symbolCells(1, 0)).toHaveCount(0);

    // Confirm mobile viewport has no fatal body overflow
    const bodyOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(bodyOverflow).toBe(false);

    monitor.assertClean();
  });

  test('Scenario 5: Legacy v1 .swarlipi upgrade -> edit -> save v2 -> reopen -> print media check', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // Open legacy v1 HTML file
    const legacy = buildLegacyV1HtmlDoc({
      title: 'Old School Yaman v1',
      raga: 'Yaman',
      taal: 'dadra',
      swaras: [
        '<span class="tivra"><span class="taar">म</span></span>',
        'ग',
        'रे',
        'सा',
        '<span class="mandra">नि</span>',
        'सा',
      ],
      lyrics: ['पि', 'या', 'रे', 'मो', 'हे', 'ना'],
    });

    await uploadSwarlipiFile(app, 'old_yaman.swarlipi', legacy);
    if (await app.dialog.isVisible({ timeout: 500 }).catch(() => false)) {
      await app.dialog.getByRole('button', { name: /open|replace|confirm|yes/i }).click();
    }

    await expect(app.titleInput).toHaveValue('Old School Yaman v1');
    await expect(
      app.swaraCell(0, 0, 1).locator('.swara-note[data-alteration="tivra"][data-octave="1"]'),
    ).toHaveCount(1);

    // Edit title & add a new note in beat 6
    await app.titleInput.fill('Upgraded Yaman v2');
    await focusCell(app.swaraCell(0, 0, 6));
    await app.clearCellButton.click();
    await app.taarButton.click();
    await app.swaraButton('सा').click();
    await app.swaraCell(0, 0, 6).blur();

    // Save as v2 .swarlipi and inspect schemaVersion + absence of raw HTML tags in strings
    const [download] = await Promise.all([page.waitForEvent('download'), app.saveButton.click()]);
    const v2Json = await readDownloadText(download);
    const parsed = JSON.parse(v2Json) as Record<string, unknown>;
    expect(parsed.schemaVersion).toBe(2);
    expect(v2Json).not.toContain('<span');

    // Reopen v2 file cleanly after reset
    await app.newButton.click();
    await app.dialog.getByRole('button', { name: /new|confirm|clear|reset|yes/i }).click();
    await uploadSwarlipiFile(app, download.suggestedFilename(), v2Json);
    if (await app.dialog.isVisible({ timeout: 500 }).catch(() => false)) {
      await app.dialog.getByRole('button', { name: /open|replace|confirm|yes/i }).click();
    }

    await expect(app.titleInput).toHaveValue('Upgraded Yaman v2');
    await expect(
      app.swaraCell(0, 0, 1).locator('.swara-note[data-alteration="tivra"][data-octave="1"]'),
    ).toHaveCount(1);
    await expect(app.swaraCell(0, 0, 6).locator('.swara-note[data-octave="1"]')).toHaveCount(1);

    // Print media check
    await page.emulateMedia({ media: 'print' });
    await expect(app.header).toBeHidden();
    await expect(app.keypad).toBeHidden();
    const sheetBg = await page.evaluate(() => {
      const sheet = document.querySelector('.sheet-paper');
      return sheet ? window.getComputedStyle(sheet).backgroundColor : '';
    });
    expect(sheetBg).toMatch(/rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)/);
    await page.emulateMedia({ media: 'screen' });

    monitor.assertClean();
  });
});
